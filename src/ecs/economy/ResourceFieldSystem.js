import { Component } from "../Component.js";
import { System } from "../System.js";
import { TransformComponent } from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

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

function getEntityPosition(entity) {
    const transform = entity.getComponent(TransformComponent);
    if (!transform) return null;
    return { x: transform.x, y: transform.y };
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
        onDepletedChange = null
    } = {}) {
        super(world);
        this.tileMap = tileMap;
        this.tileSize = tileSize;
        this.getRegrowthMultiplier = getRegrowthMultiplier;
        this.onSeedCrystal = onSeedCrystal;
        this.onDepletedChange = onDepletedChange;
        this.knownDepleted = new Set();
        this.priority = 35;
    }

    /** The map grew and is drawn again, so every used-up node has to be reported again. */
    shiftPosition() {
        this.knownDepleted.clear();
    }

    /** Tell the renderer which nodes ran out or came back since the last step. */
    reportDepleted(nodeEntries) {
        if (!this.onDepletedChange) return;
        for (const { node, pos } of nodeEntries) {
            if (!pos || node.depleted === this.knownDepleted.has(node)) continue;
            if (node.depleted) this.knownDepleted.add(node);
            else this.knownDepleted.delete(node);
            this.onDepletedChange(pos, node.depleted);
        }
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;

        const multiplier = this.getRegrowthMultiplier ? Math.max(0, this.getRegrowthMultiplier()) : 1;
        const nodeEntries = this._collectResourceNodes();

        // 1. Natural continuous regrowth on partially harvested regrowing nodes (Q08).
        // Depleted tiles at 0 do not self-revive without a Blossom Tree seed pulse.
        if (multiplier > 0) {
            for (const { node } of nodeEntries) {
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

        this.reportDepleted(nodeEntries);

        // 2. Blossom Tree regrowth boost and periodic seeding pulses.
        const trees = this.world.getEntitiesWith(BlossomTreeComponent, TransformComponent);
        if (!trees || trees.length === 0) return;

        for (const treeEntity of trees) {
            if (!treeEntity.active) continue;
            const tree = treeEntity.getComponent(BlossomTreeComponent);
            const treePos = getEntityPosition(treeEntity);
            if (!tree || !treePos) continue;

            const effectiveTileSize = tree.tileSize || this.tileSize;
            const maxDist = tree.radiusTiles * effectiveTileSize;

            // Boost nearby active regrowing crystal nodes continuously.
            if (multiplier > 0 && tree.regrowBoostPerSecond > 0) {
                for (const entry of nodeEntries) {
                    if (!this._isEligibleCrystalTarget(entry, treePos, maxDist)) continue;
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
                this._applySeedPulse(tree, treePos, maxDist, effectiveTileSize, seedAmount, nodeEntries);
            }
        }
    }

    _collectResourceNodes() {
        const entities = this.world.getEntitiesWith(ResourceNodeComponent);
        const entries = [];
        for (const entity of entities) {
            if (!entity.active) continue;
            const node = entity.getComponent(ResourceNodeComponent);
            if (!node) continue;
            entries.push({
                entity,
                node,
                pos: getEntityPosition(entity)
            });
        }
        return entries;
    }

    _isEligibleCrystalTarget(entry, treePos, maxDist) {
        const { node, pos } = entry;
        if (!pos || node.resourceType !== "crystal" || !node.regrows || node.rich) return false;
        const dist = Math.hypot(pos.x - treePos.x, pos.y - treePos.y);
        return dist <= maxDist + 1e-6;
    }

    _applySeedPulse(tree, treePos, maxDist, effectiveTileSize, seedAmount, nodeEntries) {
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

        const baseTx = Math.floor(treePos.x / effectiveTileSize);
        const baseTy = Math.floor(treePos.y / effectiveTileSize);
        const occupiedTiles = new Set();
        for (const entry of nodeEntries) {
            if (!entry.pos || entry.node.resourceType !== "crystal") continue;
            const tx = Math.floor(entry.pos.x / effectiveTileSize);
            const ty = Math.floor(entry.pos.y / effectiveTileSize);
            occupiedTiles.add(`${tx},${ty}`);
        }

        for (const { dx, dy } of buildSpreadOffsets(tree.radiusTiles)) {
            const tx = baseTx + dx;
            const ty = baseTy + dy;
            const key = `${tx},${ty}`;
            if (occupiedTiles.has(key)) continue;

            if (this.tileMap) {
                if (!this.tileMap.inBounds(tx, ty)) continue;
                if (!this.tileMap.isBuildable(tx, ty, 1, 1)) continue;
            }

            this.onSeedCrystal({
                tx,
                ty,
                x: (tx + 0.5) * effectiveTileSize,
                y: (ty + 0.5) * effectiveTileSize,
                amount: Math.round(seedAmount)
            });
            return;
        }
    }
}
