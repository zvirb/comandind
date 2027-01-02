/**
 * Shows the state of every building in a running match (C17, B03, EC06, DS14):
 * the stages of going up and being sold, scorched and burning looks with smoke
 * and fire on top, and the rubble that stays for a while.
 *
 * It only reads the simulation and runs on match time. Nothing here is saved:
 * a loaded match gets its smoke and rubble back from the components.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { BuildingComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { groundLiftOf } from "../ecs/air/flightHeight.js";
import { FarmComponent, HarvesterComponent } from "../ecs/ResourceComponents.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { ContainerQuayComponent, coastalFacingToSpriteHeading } from "../ecs/building/containerQuay.js";
import { TrainComponent } from "../ecs/economy/TransportSystem.js";
import { AIR_STATES, AircraftComponent } from "../ecs/air/AirUnits.js";
import { BuildingFireComponent } from "../ecs/combat/BuildingFireSystem.js";
import { OilFireComponent } from "../ecs/combat/OilFireSystem.js";
import { RubbleComponent } from "../ecs/combat/BuildingDamageSystem.js";
import { coveredIdOf, matchSpriteIds } from "../data/gameData.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { headingOfFacing } from "./atlasManifest.js";
import { resolveAnimation } from "./atlasManifest.js";
import { buildingPicture, damageEffects } from "./effectLooks.js";
import { WALL_SHAPES } from "../data/wallShapes.js";
import { isGateDef } from "../ecs/building/gates.js";
import { showGate } from "./gateLook.js";
import { wallGridOf, wallPieceOf } from "../ecs/building/wallLinks.js";
import { isSmokelessStoryBuilding } from "../campaign/campaignSetpieces.js";
import { SteppedValue } from "./steppedValue.js";
import { cameraViewBounds, isPointInView } from "./vehicleMotion.js";
import { windFlagPoints, windSmokeLean } from "../map/wind.js";

/** Rubble fades over the end of its time. */
const RUBBLE_FADE_MS = 3000;
/** Map `coastalPlacement.js` water facing (0=N, 1=E, 2=S, 3=W) to 3D sprite facing index (0=S, 1=E, 2=N, 3=W). */
const SPRITE_FACING_FOR_COAST = [2, 1, 0, 3];
/** Over the lines on the ground (-1), under everything that stands (0). */
const RUBBLE_Z = -0.5;
/** How wide the drawn heap of the shared rubble picture is, in px. */
const RUBBLE_ART_WIDTH = 80;
/** A placeholder shape has no building stages, so it turns solid instead. */
const PLACEHOLDER_ALPHA = 0.3;
/** Share of the width that burning oil hurts in which flames are drawn. */
const FIRE_SPREAD = 0.7;
/** Match steps between two looks at how the walls join; one that is added or falls is seen at once. */
const WALL_LOOK_TICKS = 8;
const FLAG_BUILDINGS = new Set(["hq", "barracks", "airfield", "radar"]);
const CIVILIAN_FLAG_BUILDINGS = new Set([
    "n-1950-town-hall",
    "n-1950-village-hall",
    "n-1950-village-hall-snow",
    "n-1950-parliament"
]);

export function hasRoofFlag(buildingType) {
    if (typeof buildingType !== "string") return false;
    return FLAG_BUILDINGS.has(buildingType)
        || CIVILIAN_FLAG_BUILDINGS.has(buildingType)
        || buildingType.startsWith("town-")
        || buildingType.startsWith("civilian-");
}

const isBurnableUnit = (entity) => entity.hasComponent(UnitComponent) && entity.hasComponent(BuildingFireComponent);
/** What `damageEffects` needs to know to draw the flames of a parked plane. */
const PLANE_ON_FIRE = Object.freeze({ damageState: "critical", footprintWidth: 52, footprintHeight: 44 });

export class BuildingLookSystem extends System {
    constructor(world, {
        application,
        textures,
        camera = null,
        base = null,
        economy = null,
        repairs = null,
        buildingDefs = null,
        teamColor = () => 0xffffff,
        tileSize = 48,
        getWind = () => world?.getWind?.() ?? null,
        reducedMotion = false,
        lookOf = (entity) => entity.getComponent(BuildingComponent),
        showsRubble = () => true,
        isPlaceSeen = () => true,
        gone = null
    }) {
        super(world);
        this.priority = 9.5; // before RenderingSystem, which applies tint and alpha
        Object.assign(this, { application, textures, camera, base, economy, repairs, buildingDefs, teamColor, tileSize, getWind, reducedMotion });
        // What the fog leaves of other sides' buildings (FW03)
        Object.assign(this, { lookOf, showsRubble, isPlaceSeen, gone });
        this.smoke = new Map(); // entity to { key, parts: [{ sprite, id, animation, x, y, baseScale }] }
        this.flags = new Map(); // entity to PIXI.Graphics pennant
        this.quayStacks = new Map(); // entity to PIXI.Graphics container stacks (NV17)
        this.rubble = new Map(); // entity to its picture
        this.rising = new Map(); // entity to { progress, sprite, next, before } while it goes up or down
        this.refiningUntil = new Map(); // refinery entityId -> simTimeMs when refining linger ends
        this.wallShapes = new Map(); // entity id -> place in WALL_SHAPES, which is the facing of its picture
        this.fallenWalls = new Map(); // "x,y" in px -> the shape that stood there last, for its rubble
        this.nextWallLook = 0; // match step
        this.stepMs = 0;
        this.stats = { rendered: 0, culledOffScreen: 0 };
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        application.addToLayer(this.container, "effects");
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && (entity.hasComponent(RubbleComponent) || entity.hasComponent(OilFireComponent) || isBurnableUnit(entity) || (entity.hasComponent(BuildingComponent) && entity.hasComponent(SpriteComponent)));
    }

    onEntityAdded(entity) {
        if (entity.getComponent(BuildingComponent)) this.nextWallLook = 0;
    }

    onEntityRemoved(entity) {
        this.nextWallLook = 0;
        this.wallShapes.delete(entity.id);
        this.clearSmoke(entity);
        this.clearFlag(entity);
        this.clearQuayStacks(entity);
        this.clearRising(entity);
        this.refiningUntil.delete(entity.id);
        this.rubble.get(entity)?.destroy({ children: true });
        this.rubble.delete(entity);
    }

    clearFlag(entity) {
        const flag = this.flags.get(entity);
        if (flag) {
            if (flag.parent) flag.parent.removeChild(flag);
            flag.destroy();
            this.flags.delete(entity);
        }
    }

    clearQuayStacks(entity) {
        const g = this.quayStacks.get(entity);
        if (g) {
            if (g.parent) g.parent.removeChild(g);
            g.destroy();
            this.quayStacks.delete(entity);
        }
    }

    clearSmoke(entity) {
        for (const { sprite } of this.smoke.get(entity)?.parts ?? []) sprite.destroy();
        this.smoke.delete(entity);
    }

    clearRising(entity) {
        this.dropStages(this.rising.get(entity));
        this.rising.delete(entity);
    }

    dropStages({ next, before } = {}) {
        for (const sprite of [next, before]) if (sprite && !sprite.destroyed) sprite.destroy({ children: true });
    }

    update(deltaTime) {
        this.stepMs = deltaTime * 1000;
    }

    /** Gather ids of buildings currently making, researching, refining, or taking in cargo (U34). */
    _collectWorkingBuildingIds(now) {
        const workingIds = new Set();

        if (this.base?.match?.construction) {
            const match = this.base.match;
            for (const faction of Object.keys(match.construction)) {
                if (!match.construction[faction]) continue;
                const yard = this.base.yardOf(faction);
                const yards = this.base.yardsOf(faction);
                const yardLines = yard.queue.linesOf(yards.map((e) => e.id));
                let researching = false;
                for (const [yardId, line] of yardLines.entries()) {
                    if (line.length > 0 && !line[0].paused) {
                        workingIds.add(yardId);
                        if (line[0].category === "upgrade") researching = true;
                    }
                }
                if (researching) {
                    for (const entity of this.entities) {
                        if (!entity.active || entity.destroyed || entity.hasComponent(RubbleComponent)) continue;
                        const b = entity.getComponent(BuildingComponent);
                        if (!b || (b.playerId ?? b.faction) !== faction || b.constructing) continue;
                        const def = this.buildingDefs?.get?.(b.buildingType) ?? null;
                        if (b.buildingType === "tech" || (def && coveredIdOf(def, b.faction) === "tech")) {
                            workingIds.add(entity.id);
                        }
                    }
                }
                for (const [cap, uq] of Object.entries(yard.unitQueues || {})) {
                    const producers = this.base.producersOf(faction, cap);
                    const pLines = uq.linesOf(producers.map((e) => e.id));
                    for (const [pid, line] of pLines.entries()) {
                        if (line.length > 0 && !line[0].paused) workingIds.add(pid);
                    }
                }
            }
        }
        if (this.base?.match?.tierResearch) {
            for (const side of Object.keys(this.base.match.tierResearch)) {
                const tierResearch = this.base.researchOf?.(side);
                if (tierResearch?.hqId && !tierResearch.paused) workingIds.add(tierResearch.hqId);
            }
        }

        if (this.world?.entities) {
            for (const entity of this.world.entities) {
                if (!entity || !entity.active || entity.destroyed) continue;
                const harvester = entity.getComponent(HarvesterComponent);
                if (harvester?.state === "unloading" && harvester.homeRefineryId) {
                    workingIds.add(harvester.homeRefineryId);
                    this.refiningUntil.set(harvester.homeRefineryId, now + 4000);
                }
                const truck = entity.getComponent(MetalTruckComponent);
                if (truck?.state === "unloading" && truck.homeRefineryId) {
                    workingIds.add(truck.homeRefineryId);
                    this.refiningUntil.set(truck.homeRefineryId, now + 4000);
                }
                const foodHarv = entity.getComponent(FoodHarvesterComponent);
                if (foodHarv) {
                    if (foodHarv.state === "unloading" && foodHarv.homeRefineryId) {
                        workingIds.add(foodHarv.homeRefineryId);
                        this.refiningUntil.set(foodHarv.homeRefineryId, now + 4000);
                    }
                    if (foodHarv.state === "harvesting" && foodHarv.targetFarmId) {
                        workingIds.add(foodHarv.targetFarmId);
                    }
                }
                const train = entity.getComponent(TrainComponent);
                if (train && !train.moving && train.wait > 1.05) {
                    const stationId = train.heading > 0 ? train.from : train.to;
                    if (stationId) workingIds.add(stationId);
                }
                const air = entity.getComponent(AircraftComponent);
                if (air && air.state === AIR_STATES.REARMING && air.homePadId) {
                    workingIds.add(air.homePadId);
                }
            }
        }

        for (const [refId, until] of this.refiningUntil) {
            if (until > now) workingIds.add(refId);
            else this.refiningUntil.delete(refId);
        }

        return workingIds;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const wind = this.getWind?.() ?? null;
        const now = (this.world?.simTimeMs ?? 0) + (interpolation - 1) * this.stepMs;
        const view = cameraViewBounds(this.camera);
        const workingIds = this._collectWorkingBuildingIds(now);
        let rendered = 0;
        let culledOffScreen = 0;
        const sunlight = this.world?.dayNight?.lighting?.clock?.sunlight ?? 1;
        if (this.buildingDefs && this.world.tick >= this.nextWallLook) this.joinWalls();
        for (const entity of this.entities) {
            const rubble = entity.getComponent(RubbleComponent);
            if (rubble) {
                this.showRubble(entity, rubble);
                continue;
            }
            const oilFire = entity.getComponent(OilFireComponent);
            if (oilFire) {
                if (!this.isPlaceSeen(entity)) {
                    this.clearSmoke(entity);
                    continue;
                }
                // Burning oil looks like a burning building of the same size, without the building
                const size = oilFire.radius * 2 * this.tileSize * FIRE_SPREAD;
                this.showSmoke(entity, { damageState: "critical", footprintWidth: size, footprintHeight: size }, wind);
                continue;
            }
            if (isBurnableUnit(entity)) { // a plane that burns where it is parked (B21)
                if (entity.getComponent(BuildingFireComponent).onFire && entity.active && this.isPlaceSeen(entity)) this.showSmoke(entity, PLANE_ON_FIRE, wind);
                else this.clearSmoke(entity);
                continue;
            }
            const building = entity.getComponent(BuildingComponent);
            const transform = entity.getComponent(TransformComponent);
            const pad = Math.max(building.footprintWidth || 0, building.footprintHeight || 0);
            if (!isPointInView(view, transform.x, transform.y, pad)) {
                culledOffScreen++;
                if (!building.constructing) this.clearRising(entity);
                continue;
            }
            const known = this.lookOf(entity);
            if (known !== building) {
                this.showRemembered(entity, known, interpolation);
                continue;
            }
            rendered++;
            const farmActiveDay = entity.hasComponent(FarmComponent)
                && !building.constructing
                && !building.selling
                && building.powered !== false
                && sunlight > 0.35;
            const quay = entity.getComponent(ContainerQuayComponent);
            const quayWorking = Boolean(quay?.cranes?.some((c) => c.busy));
            const working = Boolean(
                building.working
                || building.isProducing
                || building.refining
                || building.researching
                || building.receivingCargo
                || quayWorking
                || farmActiveDay
                || workingIds.has(entity.id)
            );
            if (Number.isInteger(building.coastalFacing)) {
                const sc = entity.getComponent(SpriteComponent);
                if (sc?.sprite?.spriteDef?.facings > 1) {
                    const heading = coastalFacingToSpriteHeading(building.coastalFacing);
                    sc.heading = heading;
                    sc.sprite.setHeading?.(heading);
                }
            }
            this.showStage(entity, building, interpolation, { working, now });
            this.showSmoke(entity, building, wind);
            this.showFlag(entity, building, wind);
            if (quay) this.showQuayStacks(entity, building, quay);
            else this.clearQuayStacks(entity);
        }
        this.gone?.render(this);
        this.stats.rendered = rendered;
        this.stats.culledOffScreen = culledOffScreen;
    }

    /** Turn every wall to the picture that joins what stands beside it. What the player doesn't know of is left out. */
    joinWalls() {
        this.nextWallLook = this.world.tick + WALL_LOOK_TICKS;
        const grids = new Map(); // side -> WallGrid
        for (const entity of this.entities) {
            const spriteComponent = entity.getComponent(SpriteComponent);
            const building = entity.getComponent(BuildingComponent);
            const { sprite } = spriteComponent ?? {};
            if (!building || sprite?.spriteDef?.facings !== WALL_SHAPES.length || this.isGate(building)) continue;
            const known = this.lookOf(entity);
            if (!known || (known !== building && this.wallShapes.has(entity.id))) continue; // out of sight it stays as it was seen
            const side = sideOf(entity);
            if (!grids.has(side)) {
                grids.set(side, wallGridOf([...this.entities].filter((other) => other.hasComponent(BuildingComponent) && this.lookOf(other)), {
                    side, faction: building.faction, buildingDefs: this.buildingDefs, tileSize: this.tileSize
                }));
            }
            const { x, y } = entity.getComponent(TransformComponent);
            const { family } = wallPieceOf(building.buildingType, building.faction, this.buildingDefs) ?? {};
            const shape = grids.get(side).shapeAt(family, Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
            this.wallShapes.set(entity.id, shape);
            this.fallenWalls.set(`${x},${y}`, shape);
            sprite.setFacingIndex(shape);
            spriteComponent.heading = headingOfFacing(shape, WALL_SHAPES.length);
        }
    }

    /** Out of sight it stands still as it was last seen, without smoke, flag or work. Nothing at all if nobody has seen it. */
    showRemembered(entity, known, interpolation) {
        this.clearSmoke(entity);
        this.clearFlag(entity);
        this.clearQuayStacks(entity);
        if (known) this.showStage(entity, known, interpolation);
        else this.clearRising(entity);
    }

    /** Progress between two match steps, so a building rises at the speed of the screen. */
    progressOf(entity, building, interpolation) {
        if (!building.constructing) {
            this.clearRising(entity);
            return building.constructionProgress;
        }
        if (!this.rising.has(entity)) this.rising.set(entity, { progress: new SteppedValue() });
        return this.rising.get(entity).progress.at(building.constructionProgress, this.world.tick, interpolation);
    }

    isGate({ buildingType }) {
        return isGateDef(this.buildingDefs?.get(buildingType));
    }

    /** The right frames of the building's own sheet. */
    showStage(entity, building, interpolation, { working = false, now = 0 } = {}) {
        const spriteComponent = entity.getComponent(SpriteComponent);
        const { sprite } = spriteComponent;
        if (!sprite) return;
        if (sprite instanceof AtlasSprite && Number.isInteger(building.coastFacing)) {
            const spriteFacing = SPRITE_FACING_FOR_COAST[building.coastFacing] ?? 0;
            sprite.setFacingIndex(spriteFacing);
            spriteComponent.heading = headingOfFacing(spriteFacing, sprite.spriteDef?.facings || 4);
        }
        const stages = sprite.spriteDef?.animations.build?.frames[0].length ?? 0;
        const constructionProgress = this.progressOf(entity, building, interpolation);
        const { animation, frame, blend } = buildingPicture({
            constructing: building.constructing, constructionProgress, damageState: building.damageState, powered: building.powered, working
        }, stages || undefined);
        if (this.isGate(building) && showGate(spriteComponent, building, { constructionProgress, tileSize: this.tileSize })) return;
        const isPlaceholder = stages === 0;
        if (building.constructing && isPlaceholder) {
            spriteComponent.alpha = PLACEHOLDER_ALPHA + (1 - PLACEHOLDER_ALPHA) * Math.max(0, constructionProgress);
        } else if (sprite.shownStage === "build" && isPlaceholder) {
            spriteComponent.alpha = 1;
        }
        if (frame !== null && !isPlaceholder) {
            if (sprite.shownStage !== animation) {
                if (sprite.shownStage !== undefined || animation !== "idle") sprite.setAnimation?.(animation);
                sprite.shownStage = animation;
            }
            sprite.gotoAndStop(frame);
            if (sprite instanceof AtlasSprite) this.blendStages(entity, spriteComponent, { frame, blend, stages });
            return;
        }
        if (sprite instanceof AtlasSprite) {
            const anims = sprite.spriteDef?.animations || {};
            const isCivilianSheet = !anims.idle && Boolean(anims.lit || anims.dark || anims.ruined);
            let preferred = !building.constructing && building.setpieceAnimation
                ? building.setpieceAnimation
                : animation;
            if (isCivilianSheet && !building.constructing && !building.setpieceAnimation) {
                if (building.damageState === "critical" || building.damageState === "destroyed") {
                    preferred = anims.ruined ? "ruined" : (anims.damaged ? "damaged" : preferred);
                } else if (building.damageState === "damaged") {
                    preferred = anims.damaged ? "damaged" : preferred;
                } else if (building.lit === false || building.powered === false) {
                    preferred = anims.dark ? "dark" : (anims.unpowered ? "unpowered" : preferred);
                } else {
                    preferred = anims.lit ? "lit" : preferred;
                }
            }
            const anim = sprite.frameCount(preferred) > 0
                ? preferred
                : resolveAnimation(sprite.spriteDef, preferred);
            const count = sprite.frameCount(anim);
            const fps = sprite.spriteDef?.animations?.[anim]?.fps || 6;
            const f = count > 1 ? (Math.floor(now * fps / 1000) + entity.id) % count : 0;
            sprite.showFrame(anim, f);
            sprite.shownStage = anim;
            return;
        }
        if (sprite.shownStage !== animation) {
            // A sprite starts out idle, so it is left alone until something happens to it
            if (sprite.shownStage !== undefined || animation !== "idle") sprite.setAnimation?.(animation);
            sprite.shownStage = animation;
        }
    }

    /**
     * Fades one building stage into the next. The stage itself stays solid, the
     * next one fades in on top, and the one before fades out underneath, so the
     * ground never shines through and no part of a stage vanishes at once.
     */
    blendStages(entity, spriteComponent, { frame, blend, stages }) {
        const { sprite } = spriteComponent;
        const shown = this.rising.get(entity);
        if (shown.sprite !== sprite) {
            this.dropStages(shown);
            const copy = () => new AtlasSprite(sprite.spriteDef, sprite.frameTextures, { animation: "build", teamColor: sprite.teamColor });
            const next = copy();
            next.scale.set(1); // a child already has the building's own scale
            sprite.allowChildren = true;
            sprite.addChild(next);
            const before = copy();
            before.eventMode = next.eventMode = "none";
            Object.assign(shown, { sprite, next, before });
        }
        const { next, before } = shown;
        if (Number.isInteger(sprite.facing)) {
            next.setFacingIndex(sprite.facing);
            before.setFacingIndex(sprite.facing);
        }
        next.visible = frame + 1 < stages;
        if (next.visible) next.showFrame("build", frame + 1);
        next.alpha = blend;
        if (sprite.parent && before.parent !== sprite.parent) sprite.parent.addChildAt(before, sprite.parent.getChildIndex(sprite));
        before.visible = frame > 0 && spriteComponent.visible;
        if (!before.visible) return;
        before.showFrame("build", frame - 1);
        before.alpha = spriteComponent.alpha * (1 - blend);
        before.tint = spriteComponent.tint;
        before.zIndex = sprite.zIndex;
        const { x, y, scaleX, scaleY } = entity.getComponent(TransformComponent);
        before.position.set(x, y);
        before.scale.set(scaleX * sprite.displayScale, scaleY * sprite.displayScale);
    }

    showSmoke(entity, building, wind = null) {
        if (building?.neverSmokes || isSmokelessStoryBuilding(building?.buildingType)) {
            this.clearSmoke(entity);
            return;
        }
        const key = building.constructing ? "" : building.damageState;
        const shown = this.smoke.get(entity);
        if (!shown || shown.key !== key) {
            this.clearSmoke(entity);
            const { footprintWidth, footprintHeight } = building;
            const parts = damageEffects(entity.id, building, footprintWidth, footprintHeight, this.tileSize)
                .filter(({ id }) => this.textures?.getSpriteConfig(id))
                .map((part) => {
                    const sprite = this.container.addChild(new PIXI.Sprite());
                    const { anchor: [ax, ay], displayScale = 1 } = this.textures.getSpriteConfig(part.id);
                    const baseScale = part.scale * displayScale;
                    sprite.anchor.set(ax, ay);
                    sprite.scale.set(baseScale);
                    return { ...part, sprite, baseScale };
                });
            this.smoke.set(entity, { key, parts });
        }
        const { x, y: groundY } = entity.getComponent(TransformComponent);
        const y = groundY - groundLiftOf(entity); // on a plateau the building is shown higher (M69)
        const lean = wind ? windSmokeLean(wind) : { skewX: 0, offsetX: 0, offsetY: 0, scaleY: 1 };
        const factor = wind?.factor ?? 0;
        const simTimeMs = this.world.simTimeMs ?? 0;
        this.smoke.get(entity).parts.forEach(({ sprite, id, animation, x: dx, y: dy, baseScale }, i) => {
            const { frames, fps } = this.textures.getSpriteConfig(id).animations[animation];
            // Each plume is at its own point of the loop, so they don't puff together
            const frame = (Math.floor(simTimeMs * fps / 1000) + entity.id + i * 3) % frames[0].length;
            sprite.texture = this.textures.getFrameTexture(id, animation, frame);
            if (id === "fx-damage-smoke") {
                const gust = !this.reducedMotion && factor > 0
                    ? Math.sin(simTimeMs * 0.004 + entity.id + i) * 0.035 * factor
                    : 0;
                sprite.skew?.set?.(lean.skewX + gust, 0);
                sprite.scale?.set?.(baseScale, baseScale * lean.scaleY);
                sprite.position.set(x + dx + lean.offsetX, y + dy + lean.offsetY);
            } else {
                sprite.skew?.set?.(lean.skewX * 0.42, 0);
                sprite.scale?.set?.(baseScale, baseScale);
                sprite.position.set(x + dx + lean.offsetX * 0.3, y + dy + lean.offsetY * 0.3);
            }
        });
    }

    /** Draw a team-coloured rooftop pennant that droops in calm air and streams downwind. */
    showFlag(entity, building, wind = null) {
        if (!building || building.constructing || !hasRoofFlag(building.buildingType)) {
            this.clearFlag(entity);
            return;
        }
        let flag = this.flags.get(entity);
        if (!flag) {
            flag = new PIXI.Graphics();
            flag.eventMode = "none";
            this.container.addChild(flag);
            this.flags.set(entity, flag);
        }
        const { x, y } = entity.getComponent(TransformComponent);
        const fw = building.footprintWidth || this.tileSize;
        const fh = building.footprintHeight || this.tileSize;
        const pts = windFlagPoints(wind, this.world.simTimeMs ?? 0, entity.id, this.reducedMotion);
        flag.position.set(x + fw * 0.24, y - fh * 0.32);
        flag.clear();
        if (typeof flag.moveTo === "function" && typeof flag.lineTo === "function") {
            flag.moveTo(0, 0).lineTo(0, -pts.mastHeight).stroke({ width: 2, color: 0x334155 });
        }
        if (typeof flag.poly === "function") {
            const topY = -pts.mastHeight;
            flag.poly([
                pts.upperX, topY + pts.upperY,
                pts.tipX, topY + pts.tipY,
                pts.lowerX, topY + pts.lowerY
            ]).fill({ color: this.teamColor(sideOf(entity) ?? building.faction) }).stroke({ width: 1, color: 0x0f172a, alpha: 0.65 });
        }
        if (typeof flag.circle === "function") {
            flag.circle(0, -pts.mastHeight, 2).fill({ color: 0xe2e8f0 });
        }
    }

    /** Draw stacked sea containers on the landward bays of a container quay (NV17). */
    showQuayStacks(entity, building, quay) {
        if (!quay || building.constructing || !Array.isArray(quay.stacks) || quay.stacks.length === 0) {
            this.clearQuayStacks(entity);
            return;
        }
        let g = this.quayStacks.get(entity);
        if (!g) {
            g = new PIXI.Graphics();
            g.eventMode = "none";
            this.container.addChild(g);
            this.quayStacks.set(entity, g);
        }
        const { x, y } = entity.getComponent(TransformComponent);
        const facing = Number.isInteger(building.coastalFacing) ? building.coastalFacing : 2;
        // Align stack boxes strictly inside the rendered quay sprite's marked apron bays.
        const boxColor = {
            "open-box": 0x6f7e8a,
            "closed-box": 0x9b8e78,
            "tank-frame": 0xc86b24,
            "bottle-frame": 0x4fb8c8,
            "shielded-box": 0x3b8ed6,
            "cooled-box": 0xdbe3e8,
            "slatted-box": 0x8d6338
        };
        g.position.set(x, y);
        g.clear();
        const maxDraw = Math.min(quay.stacks.length, 24);
        const vertical = facing === 1 || facing === 3;
        const apronLen = vertical ? 74 : 108;
        const bayStep = apronLen / 6;
        const bw = vertical ? 9 : 14;
        const bh = vertical ? 10 : 10;
        // Place boxes tightly on the landward band behind the crane rails.
        const landShift = vertical
            ? (facing === 1 ? -14 : 14)
            : (facing === 2 ? -18 : 10);
        for (let i = 0; i < maxDraw; i++) {
            const stack = quay.stacks[i];
            const bay = i % 6;
            const tier = Math.floor(i / 6);
            const spread = (bay - 2.5) * bayStep;
            const px = vertical ? landShift - bw / 2 : spread - bw / 2;
            const py = (vertical ? spread - bh / 2 : landShift - bh / 2) - tier * 3;
            const fill = boxColor[stack.boxKind] ?? 0x808890;
            g.rect(px, py, bw, bh).fill({ color: fill }).stroke({ width: 1, color: 0x1e242a, alpha: 0.9 });
            if (stack.boxKind === "tank-frame") {
                g.rect(px + 2, py + 2, bw - 4, bh - 4).fill({ color: 0xe39440, alpha: 0.75 });
            } else if (stack.boxKind === "shielded-box") {
                g.rect(px + 2, py + 2, bw - 4, bh - 4).fill({ color: 0x7ad4ff, alpha: 0.9 });
            } else if (stack.boxKind === "bottle-frame") {
                g.rect(px + 2, py + 2, bw - 4, bh - 4).fill({ color: 0x99f2ff, alpha: 0.8 });
            }
        }
    }

    /** The building's own ruin (or ruined civilian picture), or the shared heap when it has none. */
    ruinOf({ buildingType, faction, playerId, footprintWidth }) {
        const def = wallPieceOf(buildingType, faction, this.buildingDefs) ? this.buildingDefs.get(buildingType) : null;
        const candidates = [...new Set([...matchSpriteIds(faction, buildingType, def), buildingType].filter(Boolean))];
        for (const id of candidates) {
            const anims = this.textures?.getSpriteConfig?.(id)?.animations;
            const animName = anims?.destroyed ? "destroyed" : (anims?.ruined ? "ruined" : null);
            if (!animName) continue;
            const ruin = this.textures.createAnimatedSprite(id, animName, { teamColor: this.teamColor(playerId ?? faction) });
            ruin?.stop?.();
            return ruin;
        }
        const texture = this.textures?.getFrameTexture("fx-building-damage", "rubble");
        if (!texture) return null;
        const heap = new PIXI.Sprite(texture);
        heap.anchor.set(...this.textures.getSpriteConfig("fx-building-damage").anchor);
        heap.scale.set(footprintWidth / RUBBLE_ART_WIDTH);
        return heap;
    }

    showRubble(entity, rubble) {
        if (!this.rubble.has(entity)) {
            const ruin = this.ruinOf(rubble);
            if (ruin) {
                ruin.zIndex = RUBBLE_Z;
                const at = entity.getComponent(TransformComponent);
                ruin.setFacingIndex?.(this.fallenWalls.get(`${at.x},${at.y}`) ?? 0);
                ruin.eventMode = "none";
                this.application.addToLayer(ruin, "buildings");
            }
            this.rubble.set(entity, ruin);
        }
        const ruin = this.rubble.get(entity);
        if (!ruin) return;
        ruin.visible = this.showsRubble(entity, rubble);
        const { x, y } = entity.getComponent(TransformComponent);
        ruin.position.set(x, y);
        const left = rubble.createdAtMs + rubble.durationMs - this.world.simTimeMs;
        ruin.alpha = rubble.durationMs > 0 ? Math.min(1, Math.max(0, left / RUBBLE_FADE_MS)) : 1;
    }

    destroy() {
        for (const entity of [...this.entities]) this.onEntityRemoved(entity);
        this.gone?.destroy(this);
        super.destroy();
        this.container.destroy({ children: true });
    }
}
