import { Component } from "../Component.js";
import { System } from "../System.js";
import { BuildingComponent, TransformComponent } from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { applyCrystalSpreadWarning } from "../../map/crystalGround.js";
import { builtTiles, tileUnder } from "./builtTiles.js";
import { getWorldEntityPools } from "../worldPools.js";

/** 12 visual density stages (matching GT05), plus 0 when depleted. */
export const RESOURCE_STAGE_COUNT = 12;

/**
 * Cherenkovite / crystal field variants (EC01 / Q07 / Q08).
 * Green fields regrow (and are seeded by Blossom Trees); rich blue deposits do not.
 */
export const CRYSTAL_VARIANTS = Object.freeze({
    green: Object.freeze({
        variant: "green",
        rich: false,
        regrows: true,
        maxAmount: 200,
        harvestRate: 25,
        regrowPerSecond: 2
    }),
    blue: Object.freeze({
        variant: "blue",
        rich: true,
        regrows: false,
        maxAmount: 400,
        harvestRate: 50,
        regrowPerSecond: 0
    })
});

/**
 * Compute discrete depletion/density stage in `[0, stageCount]`.
 * Returns `0` only when completely depleted (`currentAmount <= 0`).
 */
export function computeResourceStage(currentAmount, maxAmount, stageCount = RESOURCE_STAGE_COUNT) {
    if (!Number.isFinite(currentAmount) || !Number.isFinite(maxAmount) || maxAmount <= 0 || currentAmount <= 0) {
        return 0;
    }
    return Math.min(stageCount, Math.max(1, Math.ceil((currentAmount / maxAmount) * stageCount)));
}

/**
 * Blossom Tree Component - seeds and boosts regrowth of adjacent green crystal tiles.
 * Never creates or regrows rich blue crystal deposits (Q08).
 */
export class BlossomTreeComponent extends Component {
    constructor({
        seedIntervalMs = 5000,
        seedAmount = 25,
        regrowBoostPerSecond = 3,
        radiusTiles = 2,
        tileSize = DEFAULT_TILE_SIZE
    } = {}) {
        super();
        this.seedIntervalMs = seedIntervalMs;
        this.seedAmount = seedAmount;
        this.regrowBoostPerSecond = regrowBoostPerSecond;
        this.radiusTiles = radiusTiles;
        this.tileSize = tileSize;
        this.elapsedMs = 0;
        this.pulses = 0;
    }
}

/** Deterministic ring-1 then ring-2 candidate offsets around a Blossom Tree. */
function buildSpreadOffsets(radiusTiles) {
    const offsets = [];
    for (let ring = 1; ring <= radiusTiles; ring++) {
        for (let dy = -ring; dy <= ring; dy++) {
            for (let dx = -ring; dx <= ring; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) {
                    offsets.push({ dx, dy });
                }
            }
        }
    }
    return offsets;
}

/**
 * Deterministic ECS system for resource field depletion stages, natural
 * crystal regrowth, and Blossom Tree seeding/regrowth pulses (EC01 / Q07 / Q08).
 *
 * Uses only simulation `deltaTime` (seconds); zero wall-clock or Math.random calls.
 */
export class ResourceFieldSystem extends System {
    constructor(world, {
        tileMap = null,
        tileSize = DEFAULT_TILE_SIZE,
        getRegrowthMultiplier = null,
        onSeedCrystal = null,
        onClearCrystal = null,
        onDepletedChange = null,
        onStageChange = null,
        startingPositions = [],
        startClearRadiusTiles = 10
    } = {}) {
        super(world);
        this.tileMap = tileMap;
        this.tileSize = tileSize;
        this.getRegrowthMultiplier = getRegrowthMultiplier;
        this.onSeedCrystal = onSeedCrystal;
        this.onClearCrystal = onClearCrystal;
        this.groundTaken = false; // something was built since the last step
        this.onDepletedChange = onDepletedChange;
        this.onStageChange = onStageChange;
        this.startingPositions = Array.isArray(startingPositions) ? startingPositions.map((p) => ({ x: p.x, y: p.y })) : [];
        this.startClearRadiusTiles = Number.isFinite(startClearRadiusTiles) ? Math.max(0, startClearRadiusTiles) : 10;
        this.knownDepleted = new Set();
        this.knownStages = new Map();
        this.warnedSpreadTiles = new Map();
        this.nodeEntries = new Map();
        this.regrowingCrystalEntries = new Map();
        this.treeEntries = new Map();
        this._pulseVersion = 0;
        this._spreadCandidateCache = new Map();
        this._spreadCacheSig = null;
        this.priority = 35;
        if (world) {
            world.resourceFieldSystem = this;
        }
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && (entity.hasComponent(ResourceNodeComponent) || entity.hasComponent(BlossomTreeComponent)
                || entity.hasComponent(BuildingComponent));
    }

    onEntityAdded(entity) {
        const pos = entity.getComponent(TransformComponent);
        if (!pos) return;
        if (entity.hasComponent(BuildingComponent)) this.groundTaken = true;
        const node = entity.getComponent(ResourceNodeComponent);
        if (node) {
            const entry = { entity, node, pos };
            this.nodeEntries.set(entity.id, entry);
            if (node.regrows && !node.rich && node.regenerationRate > 0) {
                this.regrowingCrystalEntries.set(entity.id, entry);
            }
        }
        const tree = entity.getComponent(BlossomTreeComponent);
        if (tree) this.treeEntries.set(entity.id, { entity, tree, pos });
    }

    onEntityRemoved(entity) {
        const entry = this.nodeEntries.get(entity.id);
        if (entry?.node) this.knownStages.delete(entry.node);
        this.nodeEntries.delete(entity.id);
        this.regrowingCrystalEntries.delete(entity.id);
        this.treeEntries.delete(entity.id);
    }

    /** The map grew and is drawn again, so every used-up node has to be reported again. */
    shiftPosition(shift) {
        this.knownDepleted.clear();
        this.knownStages.clear();
        this._spreadCandidateCache.clear();
        this._spreadCacheSig = null;
        if (shift && this.startingPositions.length > 0) {
            this.startingPositions = this.startingPositions.map((pos) => (
                typeof shift.tile === "function"
                    ? shift.tile(pos)
                    : { x: pos.x + (shift.dx || 0), y: pos.y + (shift.dy || 0) }
            ));
        }
    }

    /** Crystals under a building, a track or an unpacked mine are gone for good. */
    clearTakenGround() {
        this.groundTaken = false;
        const taken = builtTiles(this.world, this.tileMap);
        for (const { entity, node, pos } of [...this.nodeEntries.values()]) {
            if (!entity.active || node.resourceType !== "crystal" || !taken.has(tileUnder(this.tileMap, pos))) continue;
            this.knownDepleted.delete(node);
            this.nodeEntries.delete(entity.id);
            this.regrowingCrystalEntries.delete(entity.id);
            this._pulseVersion++;
            entity.active = false;
            this.onClearCrystal?.(pos);
        }
    }

    /** Tell the renderer which nodes ran out, came back, or changed growth stage since the last step. */
    reportDepleted(nodeEntries) {
        if (!this.onDepletedChange && !this.onStageChange) return;
        for (const { entity, node, pos } of nodeEntries) {
            if (!entity.active || !pos) continue;
            if (this.onDepletedChange && node.depleted !== this.knownDepleted.has(node)) {
                if (node.depleted) this.knownDepleted.add(node);
                else this.knownDepleted.delete(node);
                this.onDepletedChange(pos, node.depleted);
            }
            if (this.onStageChange && node.stage !== this.knownStages.get(node)) {
                this.knownStages.set(node, node.stage);
                this.onStageChange(pos, node.stage);
            }
        }
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        if (this.groundTaken && this.tileMap) this.clearTakenGround();

        const multiplier = this.getRegrowthMultiplier ? Math.max(0, this.getRegrowthMultiplier()) : 1;

        // 1. Natural continuous regrowth on partially harvested regrowing nodes (Q08).
        // Depleted tiles at 0 do not self-revive without a Blossom Tree seed pulse.
        if (multiplier > 0 && this.regrowingCrystalEntries.size > 0) {
            for (const { entity, node } of this.regrowingCrystalEntries.values()) {
                if (!entity.active) continue;
                if (
                    node.regrows
                    && !node.rich
                    && node.regenerationRate > 0
                    && node.currentAmount > 0
                    && node.currentAmount < node.maxAmount
                ) {
                    node.addAmount(node.regenerationRate * multiplier * deltaTime);
                }
            }
        }

        if (this.onDepletedChange || this.onStageChange) this.reportDepleted(this.nodeEntries.values());

        // 2. Blossom Tree regrowth boost and periodic seeding pulses.
        this.warnedSpreadTiles.clear();
        if (this.treeEntries.size === 0) return;

        let sharedSpreadCtx = null;
        const getSpreadCtx = () => {
            if (!sharedSpreadCtx) {
                sharedSpreadCtx = {
                    entries: this._collectResourceNodes(),
                    taken: this.tileMap ? builtTiles(this.world, this.tileMap) : null,
                    occupiedByTileSize: new Map()
                };
            }
            return sharedSpreadCtx;
        };

        const computeSpreadSig = () => {
            let unpacked = 0;
            const pools = getWorldEntityPools(this.world);
            if (pools) {
                for (let i = 0; i < pools.zoneOwners.length; i++) {
                    const z = pools.zoneOwners[i];
                    if (z.active && z.getComponent("MobileMineComponent")?.unpacked) unpacked++;
                }
            }
            return `${this.world?._entityVersion ?? 0}|${this.tileMap?._terrainVersion ?? 0}|${this._pulseVersion}|${unpacked}`;
        };
        let frameSpreadSig = null;

        for (const { entity: treeEntity, tree, pos: treePos } of this.treeEntries.values()) {
            if (!treeEntity.active || !tree || !treePos) continue;

            const effectiveTileSize = tree.tileSize || this.tileSize;
            const maxDist = tree.radiusTiles * effectiveTileSize;

            // Boost nearby active regrowing crystal nodes continuously.
            if (multiplier > 0 && tree.regrowBoostPerSecond > 0 && this.regrowingCrystalEntries.size > 0) {
                for (const entry of this.regrowingCrystalEntries.values()) {
                    if (!entry.entity.active || !this._isEligibleCrystalTarget(entry, treePos, maxDist)) continue;
                    if (entry.node.currentAmount > 0 && entry.node.currentAmount < entry.node.maxAmount) {
                        entry.node.addAmount(tree.regrowBoostPerSecond * multiplier * deltaTime);
                    }
                }
            }

            // Periodic Blossom Tree spore/seed pulse.
            tree.elapsedMs += deltaTime * 1000;
            while (tree.elapsedMs >= tree.seedIntervalMs) {
                tree.elapsedMs -= tree.seedIntervalMs;
                tree.pulses += 1;
                if (multiplier <= 0) continue;

                const seedAmount = tree.seedAmount * multiplier;
                const spreadCtx = getSpreadCtx();
                this._applySeedPulse(tree, treePos, maxDist, effectiveTileSize, seedAmount, spreadCtx.entries, spreadCtx);
                this._pulseVersion++;
                frameSpreadSig = null;
            }

            // Pre-spread warning: ground turns grey and brittle before crystal sprouts onto the next tile (M22).
            if (multiplier > 0 && this.onSeedCrystal && tree.seedIntervalMs > 0 && tree.elapsedMs > 0) {
                if (frameSpreadSig === null) {
                    frameSpreadSig = computeSpreadSig();
                    if (frameSpreadSig !== this._spreadCacheSig) {
                        this._spreadCandidateCache.clear();
                        this._spreadCacheSig = frameSpreadSig;
                    }
                }
                const treeCacheKey = `${treeEntity.id}:${treePos.fx},${treePos.fy}:${effectiveTileSize}:${tree.radiusTiles}`;
                let candidate;
                if (this._spreadCandidateCache.has(treeCacheKey)) {
                    candidate = this._spreadCandidateCache.get(treeCacheKey);
                } else {
                    const spreadCtx = getSpreadCtx();
                    candidate = this.findNextSpreadCandidate(tree, treePos, effectiveTileSize, spreadCtx.entries, spreadCtx);
                    this._spreadCandidateCache.set(treeCacheKey, candidate);
                }
                if (candidate) {
                    const progress = Math.min(1, tree.elapsedMs / tree.seedIntervalMs);
                    if (this.tileMap?.ground) {
                        applyCrystalSpreadWarning(this.tileMap, candidate.tx, candidate.ty, { progress });
                        const idx = candidate.ty * this.tileMap.width + candidate.tx;
                        const targetVal = Math.round(Math.min(76, Math.max(12, progress * 76)));
                        const prev = this.warnedSpreadTiles.get(idx) || 0;
                        if (targetVal > prev) this.warnedSpreadTiles.set(idx, targetVal);
                    }
                }
            }
        }
    }

    destroy() {
        if (this.world?.resourceFieldSystem === this) {
            delete this.world.resourceFieldSystem;
        }
        this.warnedSpreadTiles.clear();
        super.destroy();
    }

    _collectResourceNodes() {
        const entries = [];
        for (const entry of this.nodeEntries.values()) {
            if (entry.entity.active) entries.push(entry);
        }
        return entries;
    }

    _isEligibleCrystalTarget(entry, treePos, maxDist) {
        const { node, pos } = entry;
        if (!pos || node.resourceType !== "crystal" || !node.regrows || node.rich) return false;
        const limit = maxDist + 1e-6;
        if (Math.abs(pos.x - treePos.x) > limit || Math.abs(pos.y - treePos.y) > limit) return false;
        const dist = Math.hypot(pos.x - treePos.x, pos.y - treePos.y);
        return dist <= limit;
    }

    _getOccupiedCrystalTiles(entries, effectiveTileSize, spreadCtx = null) {
        if (spreadCtx?.occupiedByTileSize?.has(effectiveTileSize)) {
            return spreadCtx.occupiedByTileSize.get(effectiveTileSize);
        }
        const occupiedTiles = new Set();
        for (const entry of entries) {
            if (!entry.pos || entry.node.resourceType !== "crystal") continue;
            const tx = Math.floor(entry.pos.x / effectiveTileSize);
            const ty = Math.floor(entry.pos.y / effectiveTileSize);
            occupiedTiles.add(`${tx},${ty}`);
        }
        if (spreadCtx?.occupiedByTileSize) {
            spreadCtx.occupiedByTileSize.set(effectiveTileSize, occupiedTiles);
        }
        return occupiedTiles;
    }

    findNextSpreadCandidate(tree, treePos, effectiveTileSize, nodeEntries = null, spreadCtx = null) {
        const entries = nodeEntries ?? spreadCtx?.entries ?? this._collectResourceNodes();
        const baseTx = Math.floor(treePos.x / effectiveTileSize);
        const baseTy = Math.floor(treePos.y / effectiveTileSize);
        const taken = spreadCtx ? spreadCtx.taken : (this.tileMap ? builtTiles(this.world, this.tileMap) : null);
        const occupiedTiles = this._getOccupiedCrystalTiles(entries, effectiveTileSize, spreadCtx);

        for (const { dx, dy } of buildSpreadOffsets(tree.radiusTiles)) {
            const tx = baseTx + dx;
            const ty = baseTy + dy;
            const key = `${tx},${ty}`;
            if (occupiedTiles.has(key)) continue;
            if (
                this.startClearRadiusTiles > 0
                && this.startingPositions.some((pos) => Math.hypot(tx - pos.x, ty - pos.y) < this.startClearRadiusTiles)
            ) {
                continue;
            }
            if (this.tileMap) {
                if (!this.tileMap.inBounds(tx, ty)) continue;
                if (!this.tileMap.isBuildable(tx, ty, 1, 1) || taken.has(this.tileMap.index(tx, ty))) continue;
            }
            return { tx, ty };
        }
        return null;
    }

    _applySeedPulse(tree, treePos, maxDist, effectiveTileSize, seedAmount, nodeEntries, spreadCtx = null) {
        // First revive/top-up the nearest depleted or damaged green crystal node in range.
        const candidates = [];
        for (const entry of nodeEntries) {
            if (!this._isEligibleCrystalTarget(entry, treePos, maxDist)) continue;
            if (entry.node.currentAmount < entry.node.maxAmount) {
                const dist = Math.hypot(entry.pos.x - treePos.x, entry.pos.y - treePos.y);
                candidates.push({ entry, dist });
            }
        }
        candidates.sort((a, b) => (a.dist - b.dist) || (a.entry.pos.y - b.entry.pos.y) || (a.entry.pos.x - b.entry.pos.x));

        if (candidates.length > 0) {
            candidates[0].entry.node.addAmount(seedAmount);
        }

        // Additionally spread into one unoccupied passable ground tile around the tree.
        if (!this.onSeedCrystal) return;

        const target = this.findNextSpreadCandidate(tree, treePos, effectiveTileSize, nodeEntries, spreadCtx);
        if (!target) return;
        this.onSeedCrystal({
            tx: target.tx,
            ty: target.ty,
            x: (target.tx + 0.5) * effectiveTileSize,
            y: (target.ty + 0.5) * effectiveTileSize,
            amount: Math.round(seedAmount)
        });
        if (spreadCtx?.occupiedByTileSize) {
            const key = `${target.tx},${target.ty}`;
            const occ = spreadCtx.occupiedByTileSize.get(effectiveTileSize);
            if (occ) occ.add(key);
        }
    }
}
