/**
 * Everything that earns resources in a running match: crystal fields, mobile
 * mines, metal trucks, harvesters, farms and herds, and the headquarters that takes their cargo.
 *
 * GameScene makes one per match. It adds the systems in a fixed order, puts the
 * map's crystals into the world, and keeps the drawn map and the systems on the
 * same strip mines, also after the map grows.
 */

import { nearWords } from "../../game/placeWords.js";
import { TERRAIN } from "../../map/TileMap.js";
import { getSmogTier } from "../../game/resources.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../Component.js";
import { HarvesterComponent, ResourceNodeComponent } from "../ResourceComponents.js";
import { HerdSystem } from "./HerdSystem.js";
import { HarvesterAISystem } from "../HarvesterAISystem.js";
import { VehicleClearanceSystem } from "../VehicleClearanceSystem.js";
import { OilFireSystem } from "../combat/OilFireSystem.js";
import { DEPLOY_REASONS, McvDeploySystem, isConstructionYardEntity, isMcvEntity } from "../deploy/McvDeploySystem.js";
import { MOBILE_MINE_REASONS, MobileMineSystem, isMobileMineEntity } from "./MobileMineSystem.js";
import { MineDepthSystem } from "./MineDepthSystem.js";
import { MineRecoverySystem } from "./MineRecoverySystem.js";
import { MetalTruckComponent, MetalTruckSystem } from "./MetalTruckSystem.js";
import { WorkDangerSystem } from "./WorkDangerSystem.js";
import { scaleUnloadDurationMs } from "./cargoSteps.js";
import { FoodHarvesterComponent, FoodHarvesterSystem } from "./FoodHarvesterSystem.js";
import { BlossomTreeComponent, CRYSTAL_VARIANTS, ResourceFieldSystem } from "./ResourceFieldSystem.js";
import { seedInitialCrystalGround } from "../../map/crystalGround.js";
import { CrystalHazardSystem } from "./CrystalHazardSystem.js";
import { CrystalSicknessSystem } from "./CrystalSicknessSystem.js";
import { ChemicalResidueSystem } from "./ChemicalResidueSystem.js";
import { WreckSalvageSystem } from "./WreckSalvageSystem.js";
import { HaulageCrateSystem } from "./HaulageCrateSystem.js";
import { VehicleConversionSystem } from "./VehicleConversionSystem.js";

/** What the player reads when a vehicle can't do as it was told. */
export const REFUSAL_MESSAGES = Object.freeze({
    [MOBILE_MINE_REASONS.NOT_A_SEAM]: "Drive the mine onto a seam of steel, copper or concrete first.",
    [MOBILE_MINE_REASONS.SEAM_OCCUPIED]: "Another mine already works this patch.",
    [MOBILE_MINE_REASONS.OIL_SEEP_FORBIDDEN]: "A mine can't dig oil. An oil rig fits here.",
    [MOBILE_MINE_REASONS.NOT_A_SEEP]: "Drive the oil rig onto an oil seep first.",
    [MOBILE_MINE_REASONS.SEAM_FORBIDDEN]: "An oil rig can't dig metal or stone. A mobile mine fits here.",
    [MOBILE_MINE_REASONS.SEEP_OCCUPIED]: "Another oil rig already works this seep.",
    [MOBILE_MINE_REASONS.RIG_ALREADY_UNPACKED]: "This oil rig is unpacked and stays here.",
    [MOBILE_MINE_REASONS.RIG_STAYS_UNPACKED]: "An unpacked oil rig can't move again.",
    [MOBILE_MINE_REASONS.UNSUPPORTED_RESOURCE]: "A mine can't dig this.",
    [MOBILE_MINE_REASONS.ALREADY_UNPACKED]: "This mine is unpacked and stays here.",
    [MOBILE_MINE_REASONS.STAYS_UNPACKED]: "An unpacked mine can't move again.",
    [DEPLOY_REASONS.INVALID_GROUND]: "There is no ground to build on here.",
    [DEPLOY_REASONS.OUT_OF_BOUNDS]: "Too close to the edge of the map.",
    [DEPLOY_REASONS.BLOCKED_TERRAIN]: "The headquarters needs 5 x 5 tiles of clear ground.",
    [DEPLOY_REASONS.ELEVATION_MISMATCH]: "The headquarters needs level ground.",
    [DEPLOY_REASONS.PIT_FLOOR]: "Pit floors are for mobile mines; unpack on flat ground or a plateau.",
    [DEPLOY_REASONS.CLIFF_RIM]: "Too close to the cliff edge: leave a tile of flat ground before the drop.",
    [DEPLOY_REASONS.OCCUPIED_BUILDING]: "A building is in the way.",
    [DEPLOY_REASONS.OCCUPIED_UNIT]: "Another unit is in the way.",
    [DEPLOY_REASONS.OCCUPIED_SITE]: "Something is about to be built here.",
    [DEPLOY_REASONS.OCCUPIED_DOCK]: "Leave the refinery dock clear for harvesters and trucks.",
    [DEPLOY_REASONS.PRODUCTION_IN_PROGRESS]: "The headquarters is still building something."
});

/** True for whatever answers the unpack order. */
export function canTakeDeployOrder(entity) {
    return isMcvEntity(entity) || isConstructionYardEntity(entity) || isMobileMineEntity(entity);
}

export class MatchEconomy {
    /**
     * @param {object} options
     * @param {object} options.terrain - ChunkedTerrainRenderer; its grid holds the match's own mines and seeps
     * @param {PathfindingSystem} [options.pathfinding] - tells which side of a drop-off vehicles can drive up to
     * @param {(faction: string, message: string) => void} [options.onRefused]
     * @param {(faction: string, message: string, place: {x: number, y: number}) => void} [options.onHeldUp] a vehicle can't go on
     * @param {(entityId: number) => void} [options.onDeployed] something has unpacked, or packed up
     */
    constructor({ world, match, tileMap, terrain, entityFactory, pathfinding = null, onRefused = null, onHeldUp = null, onDeployed = null }) {
        this.world = world;
        this.tileMap = tileMap;
        this.terrain = terrain;
        this.onRefused = onRefused;
        this.onHeldUp = onHeldUp;
        this.onDeployed = onDeployed;
        const { tileSize } = tileMap;
        const onEvent = (event) => this.handleEvent(event);
        const { stripMines, dieselSeeps } = terrain.grid;
        const miningRules = entityFactory?.gameData?.rules?.mining || null;

        this.deploySystem = new McvDeploySystem(world, { tileMap, entityFactory, pathfinding, match, onEvent });
        this.mineSystem = new MobileMineSystem(world, {
            stripMines,
            dieselSeeps,
            tileSize,
            rules: miningRules,
            onEvent,
            onFiniteTileDepleted: (tx, ty) => this.terrain.invalidateTile(tx, ty)
        });
        this.depthSystem = new MineDepthSystem(world, {
            tileMap,
            stripMines,
            dieselSeeps,
            rules: miningRules ?? {},
            onEvent,
            onGroundChanged: (tx, ty) => this.terrain.invalidateTile(tx, ty)
        });
        this.recoverySystem = new MineRecoverySystem(world, {
            match,
            tileMap,
            stripMines,
            rules: miningRules ?? {},
            unitDefs: entityFactory?.gameData?.units ?? null,
            seed: terrain.grid.seed ?? 1,
            onEvent,
            onGroundChanged: (tx, ty) => this.groundChanged(tx, ty)
        });
        this.fireSystem = new OilFireSystem(world, { tileSize, versus: entityFactory?.gameData?.warheads?.get("fire")?.versus ?? null });
        this.dangerSystem = new WorkDangerSystem(world, { match, tileMap, pathfinding, rules: entityFactory?.gameData?.rules ?? null });
        this.harvesterSystem = new HarvesterAISystem(world, null, tileMap, {
            matchState: match,
            pathfinding,
            crystalFieldUnits: miningRules?.crystalFieldUnits
        });
        this.herds = new HerdSystem(world, { match, tileMap, entityFactory, selfDeliver: false });
        this.foodHarvesterSystem = new FoodHarvesterSystem(world, {
            matchState: match,
            harvesterAISystem: this.harvesterSystem,
            pathfinding,
            herds: this.herds,
            tileMap,
            tileSize,
            onEvent
        });
        this.truckSystem = new MetalTruckSystem(world, {
            matchState: match,
            harvesterAISystem: this.harvesterSystem,
            pathfinding,
            tileSize,
            rules: miningRules,
            defaultUnloadDurationMs: miningRules?.truck?.unloadMs
        });
        this.clearanceSystem = new VehicleClearanceSystem(world, {
            tileMap,
            pathfinding,
            harvesterAISystem: this.harvesterSystem,
            onNotice: (side, message, place) => this.onHeldUp?.(side, message, place),
            whereWords: (side, x, y) => nearWords(world, side, x, y, { buildingDefs: entityFactory?.gameData?.buildings ?? null, tileSize: tileMap.tileSize })
        });
        const minDim = Math.min(tileMap.width || 0, tileMap.height || 0);
        const startClearRadiusTiles = minDim >= 96
            ? 10
            : Math.min(10, Math.max(4, Math.floor(minDim * 0.1)));
        this.crystalNodesByTile = new Map();
        this.fieldSystem = new ResourceFieldSystem(world, {
            tileMap,
            tileSize,
            startingPositions: terrain.grid.startingPositions || [],
            startClearRadiusTiles,
            getRegrowthMultiplier: () => getSmogTier(match.pollution || 0).regrowthMultiplier * (world.getWeather?.().effects.crystalGrowth ?? 1),
            onSeedCrystal: ({ tx, ty, amount }) => {
                this.addCrystal(tx, ty, { amount });
                this.drawCrystal(tx, ty, false);
            },
            onClearCrystal: ({ x, y }) => this.clearCrystal(x, y),
            onDepletedChange: ({ x, y }, depleted) => this.setCrystalDepleted(x, y, depleted),
            onStageChange: () => this.terrain.invalidateCrystal?.()
        });
        this.crystalHazardSystem = new CrystalHazardSystem(world, {
            tileSize,
            unitDefs: entityFactory?.gameData?.units ?? null,
            rules: entityFactory?.gameData?.rules?.crystalSickness ?? null
        });
        this.crystalSicknessSystem = new CrystalSicknessSystem(world, {
            match,
            tileSize,
            unitDefs: entityFactory?.gameData?.units ?? null,
            buildingDefs: entityFactory?.gameData?.buildings ?? null,
            rules: entityFactory?.gameData?.rules?.crystalSickness ?? null
        });
        this.chemicalResidueSystem = new ChemicalResidueSystem(world, {
            tileMap,
            tileSize,
            match,
            unitDefs: entityFactory?.gameData?.units ?? null,
            sprayerRules: entityFactory?.gameData?.rules?.cherenkoviteSprayer ?? null,
            onSpawnResidue: ({ tx, ty, amount, maxAmount }) => {
                const entity = this.addCrystal(tx, ty, { amount, maxAmount, regrowRate: 0 });
                const node = entity?.getComponent?.(ResourceNodeComponent);
                if (node) {
                    node.currentAmount = amount;
                    node.ephemeralResidue = true;
                }
                this.drawCrystal(tx, ty, false);
                return entity;
            },
            onSpawnCrystal: ({ tx, ty, amount, maxAmount }) => {
                const entity = this.addCrystal(tx, ty, { amount, maxAmount, regrowRate: CRYSTAL_VARIANTS.green.regrowPerSecond });
                this.drawCrystal(tx, ty, false);
                return entity;
            },
            onDrawCrystal: (tx, ty, rich) => this.drawCrystal(tx, ty, rich),
            onClearCrystal: ({ x, y }) => this.clearCrystal(x, y),
            onDepletedChange: ({ x, y }, depleted) => this.setCrystalDepleted(x, y, depleted)
        });
        this.wreckSalvageSystem = new WreckSalvageSystem(world, {
            match,
            tileSize,
            unitDefs: entityFactory?.gameData?.units ?? null,
            onRebuildUnit: ({ unitType, x, y, faction, playerId }) => (
                entityFactory?.createUnit?.(unitType, x, y, playerId ?? faction) ?? null
            )
        });
        this.haulageCrateSystem = new HaulageCrateSystem(world, {
            match,
            tileMap,
            tileSize,
            unitDefs: entityFactory?.gameData?.units ?? null,
            rules: entityFactory?.gameData?.rules?.convoyRaiding ?? null
        });
        this.vehicleConversionSystem = new VehicleConversionSystem(world, {
            match,
            tileMap,
            tileSize,
            weapons: entityFactory?.gameData?.weapons ?? null,
            wreckSalvage: this.wreckSalvageSystem,
            onSpawnBailout: ({ unitType, x, y, faction, playerId }) => (
                entityFactory?.createUnit?.(unitType, x, y, playerId ?? faction) ?? null
            )
        });
        for (const system of [
            this.dangerSystem,
            this.deploySystem,
            this.mineSystem,
            this.depthSystem,
            this.recoverySystem,
            this.fireSystem,
            this.harvesterSystem,
            this.foodHarvesterSystem,
            this.truckSystem,
            this.clearanceSystem,
            this.fieldSystem,
            this.crystalHazardSystem,
            this.crystalSicknessSystem,
            this.chemicalResidueSystem,
            this.wreckSalvageSystem,
            this.haulageCrateSystem,
            this.vehicleConversionSystem,
            this.herds
        ]) world.addSystem(system);
    }

    /** Put the map's crystals, Blossom Trees and wild herds into a new match. `fields` are the map data's lists of nodes. */
    populate(fields = [], biome = "temperate") {
        this.herds.populate([
            ...(this.terrain.grid.wildHerds || []),
            ...(this.terrain.grid.roamingHerds || [])
        ], biome);
        const { tileSize } = this.tileMap;
        const nodes = new Map();
        for (const node of fields.flat()) {
            if (node) nodes.set(this.tileMap.index(Math.trunc(node.x), Math.trunc(node.y)), node);
        }
        this.addCrystals(nodes);
        seedInitialCrystalGround(this.tileMap, this.world);
        for (const tree of this.terrain.grid.blossomTrees || []) {
            const entity = this.world.createEntity();
            entity.addComponent(new TransformComponent((tree.x + 0.5) * tileSize, (tree.y + 0.5) * tileSize));
            entity.addComponent(new BlossomTreeComponent({ ...tree, tileSize }));
            this.world.refreshEntity(entity);
        }
    }

    /** A crystal node on every crystal tile that `skip` leaves; `nodes` has the amounts the map gives. */
    addCrystals(nodes = new Map(), skip = () => false) {
        const { terrain, width } = this.tileMap;
        const { richMask } = this.terrain.grid;
        for (let i = 0; i < terrain.length; i++) {
            if (terrain[i] !== TERRAIN.CRYSTAL) continue;
            const tx = i % width;
            const ty = Math.floor(i / width);
            if (skip(tx, ty)) continue;
            const { amount, maxAmount, regrowRate } = nodes.get(i) || {};
            this.addCrystal(tx, ty, { amount, maxAmount, regrowRate, rich: richMask?.[i] === 1 });
        }
    }

    addCrystal(tx, ty, { amount, maxAmount, regrowRate, rich = false }) {
        const { tileSize } = this.tileMap;
        const kind = rich ? CRYSTAL_VARIANTS.blue : CRYSTAL_VARIANTS.green;
        const full = Math.max(maxAmount ?? kind.maxAmount, amount ?? 0);
        const node = new ResourceNodeComponent("crystal", full, kind.harvestRate, {
            variant: kind.variant,
            regenerationRate: kind.regrows ? regrowRate ?? kind.regrowPerSecond : 0
        });
        node.addAmount((amount ?? full) - full);
        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * tileSize, (ty + 0.5) * tileSize));
        entity.addComponent(node);
        this.crystalNodesByTile.set(ty * this.tileMap.width + tx, node);
        return this.world.refreshEntity(entity);
    }

    /** Current growth stage `0..11` for a crystal tile (or `-1` if depleted, `null` if unknown). */
    getCrystalStage(tx, ty) {
        const node = this.crystalNodesByTile.get(ty * this.tileMap.width + tx);
        if (!node) return null;
        if (node.depleted || node.stage <= 0) return -1;
        return Math.max(0, Math.min(11, node.stage - 1));
    }

    /** Show every crystal in the world, including those that Blossom Trees seeded after the map was made. */
    drawCrystals() {
        const { tileSize } = this.tileMap;
        for (const entity of this.world.getEntitiesWith(ResourceNodeComponent, TransformComponent)) {
            const { x, y } = entity.getComponent(TransformComponent);
            const { rich } = entity.getComponent(ResourceNodeComponent);
            this.drawCrystal(Math.floor(x / tileSize), Math.floor(y / tileSize), rich);
        }
    }

    /** The ground of a tile is another one now. The picture has its own copy, with the crystals on it. */
    groundChanged(tx, ty) {
        const { grid } = this.terrain;
        const index = ty * grid.width + tx;
        if (grid.tiles && grid.tiles[index] !== TERRAIN.CRYSTAL) grid.tiles[index] = this.tileMap.getTerrain(tx, ty);
        this.terrain.invalidateTile(tx, ty);
    }

    drawCrystal(tx, ty, rich) {
        const { grid } = this.terrain;
        const index = ty * grid.width + tx;
        if (grid.tiles[index] === TERRAIN.CRYSTAL) return;
        grid.tiles[index] = TERRAIN.CRYSTAL;
        grid.richMask[index] = rich ? 1 : 0;
        this.terrain.invalidateTile(tx, ty);
    }

    /** Something was built here: the plain ground shows again. */
    clearCrystal(x, y) {
        const { grid } = this.terrain;
        const tx = Math.floor(x / grid.tileSize);
        const ty = Math.floor(y / grid.tileSize);
        const index = ty * grid.width + tx;
        if (this.tileMap.getTerrain(tx, ty) === TERRAIN.CRYSTAL) this.tileMap.setTerrain(tx, ty, TERRAIN.GROUND);
        grid.tiles[index] = this.tileMap.getTerrain(tx, ty);
        if (grid.richMask) grid.richMask[index] = 0;
        grid.depletedCrystals?.delete(index);
        this.crystalNodesByTile.delete(index);
        this.terrain.invalidateTile(tx, ty);
    }

    setCrystalDepleted(x, y, depleted) {
        const { grid } = this.terrain;
        const tx = Math.floor(x / grid.tileSize);
        const ty = Math.floor(y / grid.tileSize);
        if (!grid.depletedCrystals) grid.depletedCrystals = new Set();
        if (depleted) grid.depletedCrystals.add(ty * grid.width + tx);
        else grid.depletedCrystals.delete(ty * grid.width + tx);
        this.terrain.invalidateTile(tx, ty);
    }

    /** The map grew by `shift` and the renderer already has its new grid: use the moved mines and the new crystals. */
    grow(shift) {
        const { dx, dy, oldWidth, oldHeight, newFeatures = null } = shift;
        const { stripMines, dieselSeeps } = this.terrain.grid;
        this.mineSystem.setSites(stripMines, dieselSeeps);
        this.depthSystem.setSites(stripMines, dieselSeeps);
        this.recoverySystem.setSites(stripMines);
        this.haulageCrateSystem?.shiftPosition?.(shift);
        this.crystalNodesByTile.clear();
        for (const entity of this.world.getEntitiesWith(ResourceNodeComponent, TransformComponent)) {
            const pos = entity.getComponent(TransformComponent);
            const node = entity.getComponent(ResourceNodeComponent);
            const tx = Math.floor(pos.x / this.tileMap.tileSize);
            const ty = Math.floor(pos.y / this.tileMap.tileSize);
            this.crystalNodesByTile.set(ty * this.tileMap.width + tx, node);
        }
        this.drawCrystals();
        this.addCrystals(undefined, (tx, ty) => tx >= dx && tx < dx + oldWidth && ty >= dy && ty < dy + oldHeight);
        seedInitialCrystalGround(this.tileMap, this.world);
        if (newFeatures?.wildHerds?.length) {
            this.herds.populate(newFeatures.wildHerds, this.tileMap.biome || "temperate");
        }
        if (newFeatures?.blossomTrees?.length) {
            const { tileSize } = this.tileMap;
            for (const tree of newFeatures.blossomTrees) {
                const entity = this.world.createEntity();
                entity.addComponent(new TransformComponent((tree.x + 0.5) * tileSize, (tree.y + 0.5) * tileSize));
                entity.addComponent(new BlossomTreeComponent({ ...tree, tileSize }));
                this.world.refreshEntity(entity);
            }
        }
    }

    /** After a saved match was put back into the world: the ground its buildings stand on, and its crystals. */
    restore() {
        const { tileSize } = this.tileMap;
        for (const entity of this.world.getEntitiesWith(BuildingComponent, TransformComponent)) {
            const { x, y } = entity.getComponent(TransformComponent);
            const { footprintWidth, footprintHeight, blocksGround } = entity.getComponent(BuildingComponent);
            if (!blocksGround) continue;
            // Rebuilding the index must preserve crystal spread and other ground changes since construction.
            this.tileMap.setBuildingOccupancy(
                entity.id,
                Math.round((x - footprintWidth / 2) / tileSize),
                Math.round((y - footprintHeight / 2) / tileSize),
                Math.max(1, Math.round(footprintWidth / tileSize)),
                Math.max(1, Math.round(footprintHeight / tileSize)),
                { clearGround: false }
            );
        }
        this.drawCrystals();
        this.restoreDockQueues();
    }

    /** Rebuild shared RefineryDockQueue state for vehicles saved mid-unload or queued for a dock. */
    restoreDockQueues() {
        const now = this.world.simTimeMs || 0;
        const unloading = [];
        const queued = [];
        for (const entity of this.world.entities) {
            if (!entity?.active || entity.destroyed) continue;
            const comp = entity.getComponent(MetalTruckComponent)
                || entity.getComponent(FoodHarvesterComponent)
                || entity.getComponent(HarvesterComponent);
            if (!comp || !comp.homeRefineryId) continue;
            if (comp.state === "unloading") unloading.push({ entity, comp });
            else if (comp.state === "queued_for_dock") queued.push({ entity, comp });
        }
        const queueOf = (refineryId) => {
            const refinery = this.world.getEntityById(refineryId);
            if (!refinery) return null;
            return this.harvesterSystem.getDockQueue?.(refinery.id)
                ?? this.truckSystem._getDockQueue(refinery);
        };
        for (const { entity, comp } of unloading.sort((a, b) => a.entity.id - b.entity.id)) {
            const queue = queueOf(comp.homeRefineryId);
            if (!queue) continue;
            const startTime = Number.isFinite(comp.unloadStartTime) ? comp.unloadStartTime : now;
            const durationMs = comp.cargoState
                ? scaleUnloadDurationMs(comp.unloadTime, comp.cargoState.unloadInitialLoad || comp.currentLoad, comp.maxCapacity)
                : comp.unloadTime;
            const req = queue.requestDock(entity.id, comp.carriedResourceType || "crystal", startTime, {
                durationMs
            });
            if (req.status === "docked" && queue.active) {
                queue.active.progress = comp.unloadProgress ?? queue.active.progress;
                queue.active.phase = comp.unloadPhase ?? queue.active.phase;
            }
        }
        for (const { entity, comp } of queued.sort((a, b) => (a.comp.dockQueueSlot ?? 0) - (b.comp.dockQueueSlot ?? 0) || a.entity.id - b.entity.id)) {
            const queue = queueOf(comp.homeRefineryId);
            if (!queue) continue;
            const durationMs = comp.cargoState
                ? scaleUnloadDurationMs(comp.unloadTime, comp.cargoState.unloadInitialLoad || comp.currentLoad, comp.maxCapacity)
                : comp.unloadTime;
            queue.requestDock(entity.id, comp.carriedResourceType || "crystal", now, {
                durationMs
            });
        }
    }

    handleEvent(event) {
        if (event.type === "mobile-mine:unpacked") this.fieldSystem.groundTaken = true;
        if (["mcv:deployed", "yard:packed", "mobile-mine:unpacked"].includes(event.type)) this.onDeployed?.(event.entityId, event);
        const message = event.message ?? (event.reason && REFUSAL_MESSAGES[event.reason]);
        if (!message || !this.onRefused) return;
        const entity = this.world.getEntityById(event.entityId);
        const owner = entity?.getComponent(UnitComponent) || entity?.getComponent(BuildingComponent);
        if (owner) this.onRefused(owner.playerId ?? owner.faction, message);
    }
}
