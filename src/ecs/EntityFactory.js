import * as PIXI from "pixi.js";
import { 
    TransformComponent, 
    VelocityComponent, 
    SpriteComponent, 
    HealthComponent,
    UnitComponent,
    BuildingComponent,
    MovementComponent,
    CombatComponent,
    AIComponent,
    SelectableComponent,
    CommandComponent
} from "./Component.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { attachSplitTrainCarMask, resolveTrainCarSprite } from "../rendering/trainCarArt.js";
import { STANDING_LAYER } from "../rendering/StandingLayerSystem.js";
import {
    FACTION_IDS,
    RESOURCE_IDS,
    definitionForFaction,
    dropoffTypesForFaction,
    economyComponentKind,
    findBuildingForFaction,
    hasBuildingCapability,
    hasUnitCapability,
    headquartersIdForFaction,
    matchSpriteIds,
    otherSideSpriteIds,
    wantsPlainPlaceholders,
    resolveForFaction,
    standInTint,
    handlingOf,
    turretHandlingOf,
    movementClassOf,
    airshipSizeOf,
    navWidthOf
} from "../data/gameData.js";
import { colorOfSide, factionOfSide, resolvePlayer } from "../game/players.js";
import { sideOf } from "./combat/targeting.js";
import { resolveDefenceTargeting } from "./building/baseDefences.js";
import { COAST_FACINGS, isCoastalBuilding, orientedFootprint } from "./building/coastalPlacement.js";
import { ContainerQuayComponent, coastalFacingToSpriteHeading } from "./building/containerQuay.js";
import { gateFootprint, isGateDef } from "./building/gates.js";
import { DEFAULT_OPEN_CREW_HEALTH, isOpenCrewDefence } from "./combat/indirectDefences.js";
import { buildStratosphericWeapon, getStratosphericGunSpec } from "./combat/stratosphericGun.js";
import {
    getStorySetpieceBuildingInfo,
    getStorySetpieceUnitInfo,
    isSmokelessStoryBuilding,
    resolvePaintVariantSpriteId
} from "../campaign/campaignSetpieces.js";
import { toFixed } from "../core/fixedPoint.js";
import {
    ResourceNodeComponent,
    FarmComponent,
    HarvesterComponent,
    AnimalComponent
} from "./ResourceComponents.js";
import { MobileMineComponent } from "./economy/MobileMineSystem.js";
import { MetalTruckComponent } from "./economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "./economy/FoodHarvesterSystem.js";
import { FuelComponent, SupplySourceComponent } from "./supply/fuel.js";
import { CrystalBatteryComponent, shouldCarryCrystalBattery } from "./supply/crystalBattery.js";
import { TrainCarComponent, TrainComponent } from "./economy/TransportSystem.js";
import { TransportComponent } from "./transport/UnitTransportSystem.js";
import { CarrierDismountSystem } from "./transport/CarrierDismountSystem.js";
import { VolatileComponent } from "./combat/volatility.js";
import { EmotionComponent } from "./emotion/EmotionComponent.js";
import { doesUnitFeel } from "./emotion/emotionDefaults.js";
import { SPECIES, YOUNG_SIZE, animalSpriteId, grownShare } from "../game/livestock.js";
import { log } from "../utils/logger.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { guardPost } from "./combat/stances.js";
import { resolveGecLightArmourStats } from "./combat/rangefinderFireControl.js";
import { hydrateHeroCombatDefaults } from "./combat/specialistsAndHeroes.js";
import { CIVILIAN_BUILDING_CATALOG } from "../mapgen/civilianBuildingCatalog.js";
import { headingOfFacing } from "../rendering/atlasManifest.js";

function getCivilianBuildingDef(id) {
    const def = typeof id === "string" ? CIVILIAN_BUILDING_CATALOG[id] : null;
    if (!def) return null;
    return {
        id,
        width: def.sizeTiles?.[0] ?? 2,
        height: def.sizeTiles?.[1] ?? 2,
        health: def.health || 250,
        armour: "wood",
        isCivilian: true,
        civilianRole: def.role || "home",
        flat: false,
        blocksGround: true
    };
}

/** Pixels a second for each point of `speed` in units.json, when rules.json has no `unitSpeedScale`. */
const DEFAULT_SPEED_SCALE = 2.8;
const UNOWNED_COLOR = 0x8d959e;

/** What makes an economy vehicle do its work, wherever it is made. */
const ECONOMY_COMPONENTS = {
    "harvester": HarvesterComponent,
    "food-harvester": FoodHarvesterComponent,
    "mobile-mine": MobileMineComponent,
    "mine-truck": MetalTruckComponent,
    "oil-rig": MobileMineComponent,
    "oil-tanker": MetalTruckComponent
};

/**
 * Entity Factory - Creates common entity types with appropriate components.
 * Units and buildings use the atlas art for their sprite id (e.g.
 * `a-main-tank`) tinted with the faction colour, or a coloured placeholder
 * shape labelled with their id until their graphics row lands.
 */
export class EntityFactory {
    constructor(world, gameData, textureAtlasManager = null, options = {}) {
        this.world = world;
        this.gameData = gameData;
        this.textureAtlasManager = textureAtlasManager;
        this.options = options;
        this.plainPlaceholders = options.plainPlaceholders ?? wantsPlainPlaceholders();
        this.headless = Boolean(options.headless || (!textureAtlasManager && typeof gameData?.getPlaceholderTexture !== "function"));
    }

    /** Resolve a player id or faction id into `{ playerId, faction, team, colorIndex, teamColor }`. */
    resolveOwner(sideOrFaction) {
        const player = this.options?.getPlayer?.(sideOrFaction) ?? resolvePlayer(this.world, sideOrFaction);
        const playerId = player?.id ?? sideOrFaction ?? FACTION_IDS[0];
        const faction = player?.faction ?? factionOfSide(this.world, sideOrFaction);
        const team = player?.team ?? null;
        const colorIndex = Number.isInteger(player?.colorIndex) ? player.colorIndex : null;
        const teamColor = colorIndex !== null
            ? colorOfSide(this.world, playerId, this.gameData, colorIndex)
            : this.gameData.getFactionColor(faction);
        return { playerId, faction, team, colorIndex, teamColor };
    }

    createDisplayObject(kind, id, faction, teamColorOverride = null, paintVariant = null) {
        // The 1950s drawing if there is one, else the drawing that was made first, which belongs to 2050.
        const def = kind === "unit"
            ? (this.gameData.getUnitInfo?.(id) ?? getStorySetpieceUnitInfo(id))
            : (this.gameData.getBuildingInfo?.(id) ?? getStorySetpieceBuildingInfo(id) ?? getCivilianBuildingDef(id));
        const variantSpriteId = kind === "unit" ? resolvePaintVariantSpriteId(id, faction, paintVariant) : null;
        const spriteId = (variantSpriteId && this.textureAtlasManager?.getSpriteConfig?.(variantSpriteId))
            ? variantSpriteId
            : [...matchSpriteIds(faction, id, def), ...otherSideSpriteIds(faction, id)]
                .find((candidate) => this.textureAtlasManager?.getSpriteConfig?.(candidate));
        const usingVariantSheet = Boolean(variantSpriteId && spriteId === variantSpriteId);
        const teamColor = Number.isFinite(teamColorOverride)
            ? teamColorOverride
            : this.gameData.getFactionColor(faction);
        if (spriteId) {
            const animated = this.textureAtlasManager.createAnimatedSprite(
                spriteId,
                "idle",
                { teamColor }
            );
            if (animated) {
                animated.borrowedTint = usingVariantSheet ? 0xffffff : standInTint(faction, def, spriteId);
                if (animated instanceof AtlasSprite) {
                    animated.gotoAndStop(0);
                    if (kind === "building" && typeof id === "string" && id.startsWith("n-1950-") && animated.spriteDef?.facings > 1) {
                        animated.setFacingIndex(0);
                    }
                }
                if (kind === "unit" && animated instanceof AtlasSprite && !usingVariantSheet) {
                    const factionDef = def ? definitionForFaction(def, faction) : null;
                    const mounts = Array.isArray(factionDef?.turrets) && factionDef.turrets.length > 0 ? factionDef.turrets : null;
                    if (mounts) {
                        const turretSprites = [];
                        for (const mount of mounts) {
                            const tId = mount.spriteId || `${spriteId}-turret`;
                            if (!this.textureAtlasManager?.getSpriteConfig?.(tId)) continue;
                            const turretChild = this.textureAtlasManager.createAnimatedSprite(tId, "idle", { teamColor });
                            if (!turretChild) continue;
                            if (turretChild instanceof AtlasSprite) turretChild.gotoAndStop(0);
                            turretChild.turretMountTiles = { offsetX: mount.offsetX || 0, offsetY: mount.offsetY || 0 };
                            animated.allowChildren = true;
                            animated.addChild(turretChild);
                            turretSprites.push(turretChild);
                        }
                        if (turretSprites.length > 0) animated.turretSprites = turretSprites;
                    } else if (this.textureAtlasManager?.getSpriteConfig?.(`${spriteId}-turret`)) {
                        const turretChild = this.textureAtlasManager.createAnimatedSprite(`${spriteId}-turret`, "idle", { teamColor });
                        if (turretChild) {
                            if (turretChild instanceof AtlasSprite) turretChild.gotoAndStop(0);
                            animated.allowChildren = true;
                            animated.addChild(turretChild);
                            animated.turretSprites = [turretChild];
                        }
                    }
                }
                return animated;
            }
        }
        return new PIXI.Sprite({ texture: this.placeholderTexture(kind, id, faction, teamColor, def), roundPixels: true });
    }

    /**
     * Nothing drawn for it yet: a stand-in in its size and kind (B31). The debug pages keep the
     * plain square with the name on it, and so do data loaders that have no stand-ins.
     */
    placeholderTexture(kind, id, faction, teamColor, def = null) {
        if ((kind === "unit" || kind === "building") && !this.plainPlaceholders && typeof this.gameData.getStandInTexture === "function") {
            return this.gameData.getStandInTexture(kind, id, faction, teamColor, def);
        }
        return this.gameData.getPlaceholderTexture(kind, id, faction, teamColor);
    }

    /** Build a locomotive or carriage sprite, resolving dedicated split art first and falling back to split-half masking on legacy combined train sheets (EC77). */
    createTrainCarDisplayObject(unitId, faction, { carRole = "engine", wagonKind = "freight", teamColorOverride = null } = {}) {
        const def = this.gameData.getUnitInfo?.(unitId);
        const teamColor = Number.isFinite(teamColorOverride)
            ? teamColorOverride
            : this.gameData.getFactionColor(faction);
        const resolved = resolveTrainCarSprite(
            faction,
            carRole,
            wagonKind,
            (candidate) => Boolean(this.textureAtlasManager?.getSpriteConfig?.(candidate)),
            def
        );
        if (resolved.spriteId) {
            const animated = this.textureAtlasManager.createAnimatedSprite(resolved.spriteId, "idle", { teamColor });
            if (animated) {
                animated.borrowedTint = standInTint(faction, def, resolved.spriteId);
                if (animated instanceof AtlasSprite) {
                    animated.gotoAndStop(0);
                    if (resolved.mode === "split-half" && resolved.half) {
                        attachSplitTrainCarMask(animated, resolved.half, resolved.spriteId);
                    }
                }
                return animated;
            }
        }
        return this.createDisplayObject("unit", unitId, faction, teamColorOverride);
    }

    /** Spawn a unit entity configured for an articulated train locomotive or carriage (EC77). */
    createTrainCar(unitId, x = 0, y = 0, sideOrFaction = FACTION_IDS[0], { carRole = "engine", wagonKind = "freight" } = {}) {
        const entity = this.createUnit(unitId, x, y, sideOrFaction);
        if (!entity || this.headless) return entity;
        const { faction, teamColor } = this.resolveOwner(sideOrFaction);
        const spriteComp = entity.getComponent(SpriteComponent);
        if (!spriteComp) return entity;
        const oldSprite = spriteComp.sprite ?? spriteComp.texture;
        const parent = oldSprite?.parent || null;
        const idx = parent ? parent.children.indexOf(oldSprite) : -1;
        const nextSprite = this.createTrainCarDisplayObject(unitId, faction, {
            carRole,
            wagonKind,
            teamColorOverride: teamColor
        });
        if (parent) {
            if (oldSprite && oldSprite !== nextSprite) parent.removeChild(oldSprite);
            if (idx >= 0) parent.addChildAt(nextSprite, idx);
            else parent.addChild(nextSprite);
            spriteComp.sprite = nextSprite;
        } else {
            spriteComp.sprite = null;
        }
        spriteComp.texture = nextSprite;
        if (oldSprite && oldSprite !== nextSprite) {
            oldSprite.destroy?.({ children: true, texture: false });
        }
        const anchor = this.anchorFor(nextSprite);
        spriteComp.anchor.x = anchor.x;
        spriteComp.anchor.y = anchor.y;
        spriteComp.tint = spriteComp.baseTint = nextSprite.borrowedTint ?? 0xffffff;
        return entity;
    }

    /** Atlas art sets its own anchor in sprite.json; placeholders are centred. */
    anchorFor(sprite) {
        return sprite instanceof AtlasSprite ? { x: sprite.anchor.x, y: sprite.anchor.y } : { x: 0.5, y: 0.5 };
    }

    spriteComponentOf(sprite, layer) {
        const component = new SpriteComponent(sprite, this.anchorFor(sprite), layer);
        component.tint = component.baseTint = sprite.borrowedTint ?? 0xffffff;
        return component;
    }

    /** Combat component for a unit or building definition. Data ranges are in tiles, the component's in pixels. */
    createCombat({ damage, range, attackSpeed, weaponInfo }) {
        const tile = this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE;
        return new CombatComponent(damage, range * tile, attackSpeed || 1, weaponInfo, (weaponInfo?.minRange ?? 0) * tile);
    }

    /** Fill missing capability flags on a unit or building restored from an older save. */
    hydrateCapabilities(entity) {
        const unit = entity.getComponent(UnitComponent);
        if (unit) {
            const info = this.gameData.getUnitInfo?.(unit.unitType) ?? { id: unit.unitType };
            if (unit.unitClass === undefined && info.class) unit.unitClass = info.class;
            if (unit.isBuilder === undefined) unit.isBuilder = hasUnitCapability(info, "builder");
            if (unit.isEngineer === undefined) unit.isEngineer = hasUnitCapability(info, "engineer");
            if (unit.isHeavy === undefined) unit.isHeavy = hasUnitCapability(info, "heavy");
            if (unit.flankArmour === undefined) unit.flankArmour = info.flankArmour ?? null;
            if (unit.abilities == null && info.abilities) unit.abilities = JSON.parse(JSON.stringify(info.abilities));
            if (unit.deploysTo === undefined && unit.isBuilder) {
                unit.deploysTo = info.deploysTo || headquartersIdForFaction(this.gameData.buildings, unit.faction);
            }
            if (!entity.hasComponent(EmotionComponent) && doesUnitFeel(info, this.gameData.emotions)) {
                entity.addComponent(new EmotionComponent({
                    unitId: entity.id,
                    simTimeMs: this.world.simTimeMs,
                    rules: this.gameData.emotions
                }));
            }
            if (!entity.hasComponent(CrystalBatteryComponent) && shouldCarryCrystalBattery(unit.unitType, unit.faction, info)) {
                entity.addComponent(new CrystalBatteryComponent(this.gameData.rules?.genevaFieldTech?.crystalBattery));
            }
            if (this.gameData.rules?.genevaFieldTech && !this.world.genevaFieldTech) {
                this.world.genevaFieldTech = this.gameData.rules.genevaFieldTech;
            }
            hydrateHeroCombatDefaults(entity, this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE);
        }
        const building = entity.getComponent(BuildingComponent);
        if (building) {
            const info = this.gameData.getBuildingInfo?.(building.buildingType) ?? getCivilianBuildingDef(building.buildingType) ?? { id: building.buildingType };
            if (building.isHeadquarters === undefined) building.isHeadquarters = hasBuildingCapability(info, "headquarters");
            if (building.isDropoff === undefined) building.isDropoff = hasBuildingCapability(info, "dropoff");
            if (building.isRepairBay === undefined) building.isRepairBay = hasBuildingCapability(info, "repair");
            if (building.isRadar === undefined) building.isRadar = hasBuildingCapability(info, "radar");
            if (building.isWall === undefined) building.isWall = hasBuildingCapability(info, "wall");
            if (building.isAirDrop === undefined) {
                building.isAirDrop = hasBuildingCapability(info, "air-drop") && !building.isHeadquarters;
            }
            const stratSpec = getStratosphericGunSpec(info);
            if (stratSpec) {
                building.stratosphericSiegeGun = stratSpec;
                const tileSize = this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE;
                const combat = entity.getComponent(CombatComponent);
                if (combat) {
                    const stratWeapon = buildStratosphericWeapon(info.weaponInfo, stratSpec);
                    combat.damage = stratWeapon.damage;
                    combat.range = stratSpec.maxRangeTiles * tileSize;
                    combat.minRange = stratSpec.minRangeTiles * tileSize;
                    combat.attackSpeed = 1 / stratSpec.reloadSeconds;
                    combat.weapon = stratWeapon;
                    combat.canAttackGround = true;
                    combat.canAttackAir = false;
                    combat.hasTurret = true;
                    combat.turretTraverseRate = stratSpec.turretTraverseRate;
                    combat.fireArcDeg = info.fireArcDeg ?? 360;
                }
            }
        }
    }

    /** What stands up shares a layer with the units (M28); what units stand on (`flat` in buildings.json, and rails and pipes) lies below them. */
    layerOf(buildingId) {
        const { flat = false, blocksGround = true } = this.gameData.getBuildingInfo(buildingId) || getCivilianBuildingDef(buildingId) || {};
        return flat || !blocksGround ? "buildings" : STANDING_LAYER;
    }

    /** The picture of a building that may be gone, as `BuildingMemory` last saw it (FW03). */
    createRememberedSprite({ type, art, side, isOwned, colorIndex }) {
        const color = isOwned ? colorOfSide(this.world, side, this.gameData, colorIndex) : UNOWNED_COLOR;
        return this.spriteComponentOf(this.createDisplayObject("building", type, art, color), this.layerOf(type));
    }

    /** The picture of an aircraft that falls from the sky (C27), in the colour of its side. */
    createFallingSprite({ unitType, faction, playerId, colorIndex }) {
        const color = playerId ? colorOfSide(this.world, playerId, this.gameData, colorIndex) : UNOWNED_COLOR;
        return this.createDisplayObject("unit", unitType, faction, color);
    }

    /** Give a unit, building or animal that has no picture, such as one from a saved match, its sprite. */
    addSprite(entity) {
        this.hydrateCapabilities(entity);
        if (this.headless) return this.world.refreshEntity(entity);
        const animal = entity.getComponent(AnimalComponent);
        if (animal && !entity.hasComponent(SpriteComponent)) {
            const picture = this.createAnimalSprite(animal.species);
            entity.addComponent(new SpriteComponent(picture, this.anchorFor(picture), "units"));
            return this.world.refreshEntity(entity);
        }
        const unit = entity.getComponent(UnitComponent);
        const owner = unit || entity.getComponent(BuildingComponent);
        if (!owner || entity.hasComponent(SpriteComponent)) return entity;
        const ownerSide = sideOf(entity);
        const artFaction = owner.formerFaction || owner.faction;
        const ownerColor = ownerSide
            ? colorOfSide(
                this.world,
                ownerSide,
                this.gameData,
                Number.isInteger(owner.colorIndex) ? owner.colorIndex : null
            )
            : UNOWNED_COLOR;
        const trainMeta = entity.getComponent(TrainCarComponent) ?? entity.getComponent(TrainComponent);
        const sprite = (unit && trainMeta)
            ? this.createTrainCarDisplayObject(unit.unitType, artFaction, {
                carRole: trainMeta.carRole || (entity.hasComponent(TrainCarComponent) ? "carriage" : "engine"),
                wagonKind: trainMeta.wagonKind || "freight",
                teamColorOverride: ownerColor
            })
            : this.createDisplayObject(unit ? "unit" : "building", unit?.unitType ?? owner.buildingType, artFaction, ownerColor, unit?.paintVariant ?? null);
        const spriteComp = this.spriteComponentOf(sprite, unit ? STANDING_LAYER : this.layerOf(owner.buildingType));
        if (!unit && typeof owner.buildingType === "string" && owner.buildingType.startsWith("n-1950-") && sprite instanceof AtlasSprite && sprite.spriteDef?.facings > 1) {
            spriteComp.heading = headingOfFacing(0, sprite.spriteDef.facings);
            sprite.setFacingIndex(0);
        }
        entity.addComponent(spriteComp);
        return this.world.refreshEntity(entity);
    }

    /** Rebuild an entity's sprite/tint after ownership changes (e.g. beaten leftovers or engineer capture). */
    refreshEntityOwnerVisual(entity) {
        if (this.headless || !entity) return entity;
        const unit = entity.getComponent(UnitComponent);
        const owner = unit || entity.getComponent(BuildingComponent);
        const spriteComp = entity.getComponent(SpriteComponent);
        if (!owner || !spriteComp) return entity;
        const oldSprite = spriteComp.sprite;
        const parent = oldSprite?.parent || null;
        const idx = parent ? parent.children.indexOf(oldSprite) : -1;
        const ownerSide = sideOf(entity);
        const artFaction = owner.formerFaction || owner.faction;
        const ownerColor = ownerSide
            ? colorOfSide(
                this.world,
                ownerSide,
                this.gameData,
                Number.isInteger(owner.colorIndex) ? owner.colorIndex : null
            )
            : UNOWNED_COLOR;
        const nextSprite = this.createDisplayObject(unit ? "unit" : "building", unit?.unitType ?? owner.buildingType, artFaction, ownerColor, unit?.paintVariant ?? null);
        if (oldSprite) {
            nextSprite.x = oldSprite.x;
            nextSprite.y = oldSprite.y;
            nextSprite.rotation = oldSprite.rotation;
            nextSprite.scale?.set?.(oldSprite.scale?.x ?? 1, oldSprite.scale?.y ?? 1);
            nextSprite.visible = oldSprite.visible;
            nextSprite.alpha = oldSprite.alpha;
            if (parent) {
                parent.removeChild(oldSprite);
                if (idx >= 0) parent.addChildAt(nextSprite, idx);
                else parent.addChild(nextSprite);
            }
            oldSprite.destroy?.({ children: true });
        }
        spriteComp.sprite = nextSprite;
        const anchor = this.anchorFor(nextSprite);
        spriteComp.anchorX = anchor.x;
        spriteComp.anchorY = anchor.y;
        return entity;
    }

    /**
     * Create a unit entity from its role id (e.g. `main-tank`).
     */
    createUnit(unitId, x = 0, y = 0, sideOrFaction = FACTION_IDS[0], options = {}) {
        const rawUnitInfo = this.gameData.getUnitInfo(unitId) ?? getStorySetpieceUnitInfo(unitId);
        if (!rawUnitInfo) {
            log.warn(`Unit type '${unitId}' not found`);
            return null;
        }
        const paintVariant = options?.paintVariant ?? null;
        const { playerId, faction, team, colorIndex, teamColor } = this.resolveOwner(sideOrFaction);
        const unitInfo = definitionForFaction(rawUnitInfo, faction);
        const { health: resolvedHealth, flankArmour: resolvedFlankArmour } = resolveGecLightArmourStats(unitId, faction, rawUnitInfo, unitInfo);

        const sprite = this.headless ? null : this.createDisplayObject("unit", unitId, faction, teamColor, paintVariant);
        const entity = this.world.createEntity();
        const movement = new MovementComponent();
        movement.movementClass = movementClassOf(unitInfo);
        movement.navWidth = navWidthOf(unitInfo);
        Object.assign(movement, handlingOf(unitInfo, faction, this.gameData.rules));
        if (unitInfo.speed !== undefined) movement.speed = unitInfo.speed * (this.gameData.rules?.unitSpeedScale ?? DEFAULT_SPEED_SCALE);

        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent(0, 0, movement.speed));
        // Units render above terrain but below UI.
        if (sprite) entity.addComponent(this.spriteComponentOf(sprite, "units"));
        entity.addComponent(new HealthComponent(resolvedHealth, unitInfo.armour));
        const unitComp = new UnitComponent(unitId, faction, unitInfo.cost || 0, playerId, team, colorIndex);
        if (paintVariant) unitComp.paintVariant = paintVariant;
        if (unitInfo.costs) unitComp.costs = { ...unitInfo.costs };
        unitComp.unitClass = unitInfo.class;
        unitComp.isBuilder = hasUnitCapability(unitInfo, "builder");
        unitComp.isEngineer = hasUnitCapability(unitInfo, "engineer");
        unitComp.isHeavy = hasUnitCapability(unitInfo, "heavy");
        unitComp.hatches = unitInfo.hatches === true;
        unitComp.flankArmour = resolvedFlankArmour;
        if (unitInfo.abilities) unitComp.abilities = JSON.parse(JSON.stringify(unitInfo.abilities));
        if (Number.isFinite(unitInfo.sight) && unitInfo.sight > 0) unitComp.sight = unitInfo.sight;
        if (unitInfo.deploysTo) unitComp.deploysTo = unitInfo.deploysTo;
        else if (unitComp.isBuilder) unitComp.deploysTo = headquartersIdForFaction(this.gameData.buildings, faction);
        entity.addComponent(unitComp);
        entity.addComponent(movement);
        const selectable = new SelectableComponent(10); // Units have higher selection priority
        if (unitInfo.size) selectable.setSize(unitInfo.size.length * DEFAULT_TILE_SIZE, unitInfo.size.width * DEFAULT_TILE_SIZE);
        const airship = airshipSizeOf(unitInfo, faction);
        if (airship) {
            unitComp.isAirship = true;
            selectable.setSize(airship.length * DEFAULT_TILE_SIZE, airship.width * DEFAULT_TILE_SIZE);
            movement.bodyRadius = airship.width * DEFAULT_TILE_SIZE * 0.75; // they keep apart in the air
        }
        entity.addComponent(selectable);
        entity.addComponent(new CommandComponent());

        const economyKind = economyComponentKind(unitInfo);
        const Economy = ECONOMY_COMPONENTS[economyKind] ?? ECONOMY_COMPONENTS[unitId];
        if (Economy) {
            const dropoffTypes = this.gameData.buildings?.size
                ? dropoffTypesForFaction(this.gameData.buildings, faction)
                : undefined;
            if (economyKind === "harvester" || (!economyKind && Economy === HarvesterComponent)) {
                entity.addComponent(new HarvesterComponent(undefined, undefined, dropoffTypes ? { dropoffTypes } : {}));
            } else if (economyKind === "food-harvester" || (!economyKind && Economy === FoodHarvesterComponent)) {
                entity.addComponent(new FoodHarvesterComponent({ unitType: unitId, ...(dropoffTypes ? { dropoffTypes } : {}) }));
            } else if (Economy === MetalTruckComponent) {
                entity.addComponent(new MetalTruckComponent({ unitType: economyKind ?? unitId, ...(dropoffTypes ? { dropoffTypes } : {}) }));
            } else {
                entity.addComponent(new Economy({ unitType: economyKind ?? unitId }));
            }
        }
        if (unitInfo.fuel) {
            const efficiency = this.gameData.rules?.supply?.fuelEfficiency?.[faction] ?? 1;
            entity.addComponent(new FuelComponent({
                ...unitInfo.fuel,
                flightMode: movementClassOf(unitInfo) === "air" ? unitInfo.flightMode ?? "runway" : null,
                burnScale: 1 / Math.max(0.1, efficiency)
            }));
        }
        if (this.gameData.rules?.genevaFieldTech && !this.world.genevaFieldTech) {
            this.world.genevaFieldTech = this.gameData.rules.genevaFieldTech;
        }
        if (shouldCarryCrystalBattery(unitId, faction, unitInfo)) {
            entity.addComponent(new CrystalBatteryComponent(this.gameData.rules?.genevaFieldTech?.crystalBattery));
        }
        if (unitInfo.supply) entity.addComponent(new SupplySourceComponent({ ...unitInfo.supply, stock: unitInfo.supply.capacity }));
        if (unitInfo.transport) entity.addComponent(new TransportComponent(unitInfo.transport));
        if (unitInfo.volatility && (!unitInfo.volatility.factions || unitInfo.volatility.factions.includes(faction))) {
            entity.addComponent(new VolatileComponent(unitInfo.volatility));
        }
        if (doesUnitFeel(unitInfo, this.gameData.emotions)) {
            entity.addComponent(new EmotionComponent({
                unitId: entity.id,
                simTimeMs: this.world.simTimeMs,
                rules: this.gameData.emotions
            }));
        }

        // Only a unit that can shoot guards a post: the leash would pull a truck back from its work
        if (unitInfo.damage && unitInfo.damage > 0) {
            const combat = this.createCombat(unitInfo);
            const handling = turretHandlingOf(unitInfo, faction, this.gameData.rules);
            const transform = entity.getComponent(TransformComponent);
            combat.hasTurret = handling.hasTurret;
            combat.turretTraverseRate = handling.turretTraverseRate;
            combat.fireArcDeg = handling.fireArcDeg;
            combat.stationaryFire = handling.stationaryFire;
            combat.turretRotation = transform.rotation;
            if (Array.isArray(handling.turrets) && handling.turrets.length > 0) {
                combat.turrets = handling.turrets.map((mount) => {
                    const restAngleRad = ((mount.restAngleDeg || 0) * Math.PI) / 180;
                    return {
                        id: mount.id,
                        traverseRate: mount.traverseRate,
                        fireArcDeg: mount.fireArcDeg,
                        restAngleRad,
                        offsetX: mount.offsetX || 0,
                        offsetY: mount.offsetY || 0,
                        spriteId: mount.spriteId || null,
                        fRotation: toFixed(transform.rotation + restAngleRad),
                        lastAttackTime: 0
                    };
                });
            }
            entity.addComponent(combat);
            entity.addComponent(guardPost(x, y, this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE));
        } else if (CarrierDismountSystem.isCarrier(entity)) {
            // A truck for soldiers can go on patrol and escort too
            entity.addComponent(guardPost(x, y, this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE));
        }
        hydrateHeroCombatDefaults(entity, this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE);

        return this.world.refreshEntity(entity);
    }

    /**
     * Create a building entity from its role id (e.g. `hq`).
     */
    createBuilding(buildingId, x = 0, y = 0, sideOrFaction = FACTION_IDS[0], options = {}) {
        const buildingInfo = this.gameData.getBuildingInfo(buildingId) ?? getStorySetpieceBuildingInfo(buildingId) ?? getCivilianBuildingDef(buildingId);
        if (!buildingInfo) {
            log.warn(`Building type '${buildingId}' not found`);
            return null;
        }
        const { playerId, faction, team, colorIndex, teamColor } = this.resolveOwner(sideOrFaction);
        const rawFacing = options && Number.isInteger(options.facing) ? options.facing : null;
        const coastalFacing = isCoastalBuilding(buildingInfo) && rawFacing !== null
            ? COAST_FACINGS[((rawFacing % 4) + 4) % 4]
            : null;
        const fp = coastalFacing !== null
            ? orientedFootprint(buildingInfo.width || 1, buildingInfo.height || 1, coastalFacing, buildingInfo)
            : isGateDef(buildingInfo) ? gateFootprint(buildingInfo, rawFacing ?? 0)
                : { width: buildingInfo.width || 1, height: buildingInfo.height || 1 };

        const sprite = this.headless ? null : this.createDisplayObject("building", buildingId, faction, teamColor);
        const entity = this.world.createEntity();

        const isCiv1950 = typeof buildingId === "string" && buildingId.startsWith("n-1950-");
        const heading = coastalFacing !== null
            ? coastalFacingToSpriteHeading(coastalFacing)
            : (isCiv1950 && sprite instanceof AtlasSprite && sprite.spriteDef?.facings > 1
                ? headingOfFacing(0, sprite.spriteDef.facings)
                : 0);
        entity.addComponent(new TransformComponent(x, y, heading));
        if (sprite) {
            const spriteComp = new SpriteComponent(sprite, this.anchorFor(sprite), this.layerOf(buildingId));
            if (coastalFacing !== null && sprite.spriteDef?.facings > 1) {
                spriteComp.heading = heading;
                sprite.setHeading?.(heading);
            } else if (isCiv1950 && sprite instanceof AtlasSprite && sprite.spriteDef?.facings > 1) {
                spriteComp.heading = heading;
                sprite.setFacingIndex(0);
            }
            entity.addComponent(spriteComp);
        }
        entity.addComponent(new HealthComponent(buildingInfo.health || 200, buildingInfo.armour));
        const buildingComp = new BuildingComponent(buildingId, faction, buildingInfo.cost || 0, playerId, team, colorIndex);
        if (buildingInfo.costs) buildingComp.costs = { ...buildingInfo.costs };
        buildingComp.isHeadquarters = hasBuildingCapability(buildingInfo, "headquarters");
        buildingComp.isDropoff = hasBuildingCapability(buildingInfo, "dropoff");
        buildingComp.isRepairBay = hasBuildingCapability(buildingInfo, "repair");
        buildingComp.isRadar = hasBuildingCapability(buildingInfo, "radar");
        buildingComp.isWall = hasBuildingCapability(buildingInfo, "wall");
        buildingComp.isAirDrop = hasBuildingCapability(buildingInfo, "air-drop") && !buildingComp.isHeadquarters;
        if (buildingInfo.neverSmokes === true || isSmokelessStoryBuilding(buildingId)) buildingComp.neverSmokes = true;
        if (options?.setpieceAnimation || buildingInfo.setpieceAnimation) {
            buildingComp.setpieceAnimation = options?.setpieceAnimation ?? buildingInfo.setpieceAnimation;
        }
        const tileSize = this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE;
        buildingComp.footprintWidth = fp.width * tileSize;
        buildingComp.footprintHeight = fp.height * tileSize;
        buildingComp.coastalFacing = coastalFacing;
        buildingComp.flat = Boolean(buildingInfo.flat);
        buildingComp.blocksGround = buildingInfo.blocksGround !== false;
        if (buildingId === "container-quay" || buildingInfo.effects?.containerBerth) {
            const fx = buildingInfo.effects ?? {};
            entity.addComponent(new ContainerQuayComponent({
                lastOwnerSide: playerId,
                craneCount: fx.containerCranes ?? 2,
                craneBoxSeconds: fx.craneBoxSeconds ?? 3,
                unpoweredSpeedMultiplier: fx.unpoweredSpeedMultiplier ?? (1 / 3),
                maxUnits: fx.stackCapacity ?? 120,
                boxUnits: fx.boxUnits ?? 2
            }));
        }
        if (isOpenCrewDefence(buildingInfo, buildingId)) {
            buildingComp.crewMaxHealth = Math.max(1, Math.trunc(Number(buildingInfo.effects?.openCrewHealth) || DEFAULT_OPEN_CREW_HEALTH));
            buildingComp.crewHealth = buildingComp.crewMaxHealth;
            buildingComp.crewEmpty = false;
        }
        if (Number.isFinite(buildingInfo.sight) && buildingInfo.sight > 0) buildingComp.sight = buildingInfo.sight;
        entity.addComponent(buildingComp);
        entity.addComponent(new SelectableComponent(5)); // Buildings have lower selection priority
        entity.addComponent(new CommandComponent());

        const supply = this.gameData.rules?.supply;
        if (supply?.baseBuildings?.includes(buildingId) || (supply && hasBuildingCapability(buildingInfo, "supply"))) {
            entity.addComponent(new SupplySourceComponent({
                fromStockpile: true, radius: supply.baseRadius, fillSeconds: supply.fillSeconds
            }));
        }

        if (hasBuildingCapability(buildingInfo, "farm")) {
            const { width, height } = buildingInfo;
            entity.addComponent(new FarmComponent(Math.round(x / tileSize - width / 2), Math.round(y / tileSize - height / 2), width, height));
        }
        if (buildingInfo.volatility) {
            entity.addComponent(new VolatileComponent(buildingInfo.volatility));
        }

        const stratSpec = getStratosphericGunSpec(buildingInfo);
        if (stratSpec) {
            buildingComp.stratosphericSiegeGun = stratSpec;
        }
        if (stratSpec || (buildingInfo.damage && buildingInfo.damage > 0)) {
            let combat;
            if (stratSpec) {
                const stratWeapon = buildStratosphericWeapon(buildingInfo.weaponInfo, stratSpec);
                combat = new CombatComponent(
                    stratWeapon.damage,
                    stratSpec.maxRangeTiles * tileSize,
                    1 / stratSpec.reloadSeconds,
                    stratWeapon,
                    stratSpec.minRangeTiles * tileSize
                );
                combat.canAttackGround = true;
                combat.canAttackAir = false;
                combat.hasTurret = true;
                combat.turretTraverseRate = stratSpec.turretTraverseRate;
                combat.fireArcDeg = buildingInfo.fireArcDeg ?? 360;
            } else {
                combat = this.createCombat(buildingInfo);
                const targeting = resolveDefenceTargeting(buildingInfo);
                combat.canAttackGround = targeting.canAttackGround;
                combat.canAttackAir = targeting.canAttackAir;
                combat.hasTurret = targeting.hasTurret;
                combat.turretTraverseRate = targeting.turretTraverseRate;
                combat.fireArcDeg = targeting.fireArcDeg;
            }
            entity.addComponent(combat);
            const ai = new AIComponent("guard");
            ai.spawnX = x;
            ai.spawnY = y;
            ai.alertRadius = combat.range;
            entity.addComponent(ai);
        }

        return this.world.refreshEntity(entity);
    }

    /** Create a unit of the player at this computer. Without an order it does what its stance says, like everyone's (U07). */
    createPlayerUnit(unitId, x = 0, y = 0, sideOrFaction = FACTION_IDS[0]) {
        const entity = this.createUnit(unitId, x, y, sideOrFaction);
        if (entity) {
            const unitComp = entity.getComponent(UnitComponent);
            if (unitComp) {
                unitComp.playerControlled = true;
            }
            this.world.refreshEntity(entity);
        }
        return entity;
    }

    /**
     * Create a harvestable resource patch of a given resource type (default `"crystal"`).
     */
    createResource(x = 0, y = 0, resourceType = "crystal") {
        const type = RESOURCE_IDS.includes(resourceType) ? resourceType : "crystal";
        const info = this.gameData.getResourceInfo ? this.gameData.getResourceInfo(type) : {};
        const sprite = this.headless ? null : new PIXI.Sprite({ texture: this.gameData.getPlaceholderTexture("resource", type), roundPixels: true });
        const entity = this.world.createEntity();

        entity.addComponent(new TransformComponent(x, y));
        if (sprite) entity.addComponent(new SpriteComponent(sprite, { x: 0.5, y: 0.5 }, "terrain"));
        entity.addComponent(new HealthComponent(1)); // Can be depleted
        entity.addComponent(new ResourceNodeComponent(type, info.fieldAmount || 200, info.valuePerLoad || 5));
        return this.world.refreshEntity(entity);
    }

    /** A picture for an animal. It has no side, so no colour of one. */
    createAnimalSprite(species) {
        return this.textureAtlasManager?.createAnimatedSprite(animalSpriteId(species), "graze")
            ?? this.textureAtlasManager?.createAnimatedSprite("livestock", `${species}-graze`)
            ?? new PIXI.Sprite({ texture: this.gameData.getPlaceholderTexture("resource", "food"), roundPixels: true });
    }

    /** One animal, on a farm or in the wild; `options` are those of AnimalComponent. */
    createAnimal(species, x, y, options = {}) {
        const { health } = SPECIES[species];
        const animal = new AnimalComponent(species, options);
        const size = YOUNG_SIZE + (1 - YOUNG_SIZE) * grownShare(animal.age);
        const heading = ((((animal.seed | 0) * 2654435761) >>> 0) / 4294967296 * 2 - 1) * Math.PI;
        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent(x, y, heading, size, size));
        entity.addComponent(new HealthComponent(health));
        entity.addComponent(new SelectableComponent(8)); // so that a hunter can be sent after it
        entity.addComponent(animal);
        return this.addSprite(entity);
    }

    /**
     * Create a projectile entity
     */
    createProjectile(x, y, targetX, targetY, damage = 10, speed = 200) {
        const entity = this.world.createEntity();
        
        // Calculate direction
        const dx = targetX - x;
        const dy = targetY - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const vx = (dx / distance) * speed;
        const vy = (dy / distance) * speed;
        
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent(vx, vy, speed));
        
        // Create simple projectile texture (small red dot)
        const projectileTexture = this.createProjectileTexture();
        entity.addComponent(new SpriteComponent(projectileTexture));
        
        // Add projectile component (we'll create this later)
        // entity.addComponent(new ProjectileComponent(damage, targetX, targetY));
        
        return entity;
    }
    
    /**
     * Create simple projectile texture
     */
    createProjectileTexture() {
        const canvas = document.createElement("canvas");
        canvas.width = 4;
        canvas.height = 4;
        const ctx = canvas.getContext("2d");
        
        ctx.fillStyle = "#ffff00";
        ctx.fillRect(0, 0, 4, 4);
        
        return PIXI.Texture.from(canvas, true);
    }
    
    /**
     * Create a group of units in formation
     */
    createUnitSquad(unitId, centerX, centerY, count = 4, faction = FACTION_IDS[0], spacing = 40) {
        const units = [];
        const gridSize = Math.ceil(Math.sqrt(count));

        for (let i = 0; i < count; i++) {
            const row = Math.floor(i / gridSize);
            const col = i % gridSize;
            const x = centerX + (col - gridSize / 2) * spacing;
            const y = centerY + (row - gridSize / 2) * spacing;
            const unit = this.createUnit(unitId, x, y, faction);
            if (unit) units.push(unit);
        }
        return units;
    }

    /**
     * Create a starter base: headquarters, power plant and barracks.
     */
    createBase(centerX, centerY, faction = FACTION_IDS[0]) {
        const tile = this.gameData.getTileSize ? this.gameData.getTileSize() : DEFAULT_TILE_SIZE;
        const hqId = headquartersIdForFaction(this.gameData.buildings, faction);
        const powerId = resolveForFaction("power", "buildings", faction, this.gameData.buildings) || "power";
        const barracksId = findBuildingForFaction(this.gameData.buildings, faction, "build-infantry")?.id ?? "barracks";
        const layout = [
            [hqId, 0, 0],
            [powerId, 4 * tile, 0],
            [barracksId, 0, 4 * tile]
        ];
        const buildings = [];
        for (const [id, dx, dy] of layout) {
            const building = this.createBuilding(id, centerX + dx, centerY + dy, faction);
            if (building) buildings.push(building);
        }
        return buildings;
    }
}
