/**
 * Cherenkovite infantry hazard (EC09 / Q08).
 *
 * Unprotected infantry taking a path across live Cherenkovite (`crystal`)
 * tiles take deterministic toxin damage per crystal tile entered. Vehicles,
 * aircraft, ships, embarked soldiers and sealed-suit infantry (in the 1950s
 * Geneva's Alpine Hazmat Trooper, or any unit marked `crystalImmune`) take
 * zero toxin damage. Nobody heals while standing inside a live crystal field.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { markCrystalGround } from "./crystalGroundCost.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { getWorldEntityPools } from "../worldPools.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

export const DEFAULT_CRYSTAL_HAZARD_RULES = Object.freeze({
    damagePerTile: 1,
    richDamagePerTile: 2,
    maxStepTiles: 16,
    sicknessPerToxinDamage: 1,
    maxSicknessFraction: 0.6,
    sealedUnitIds: Object.freeze(["hazmat-trooper"])
});

function lookupUnitDef(unitDefs, unitType) {
    if (!unitDefs || !unitType) return null;
    if (unitDefs instanceof Map) return unitDefs.get(unitType) ?? null;
    return unitDefs[unitType] ?? null;
}

/** True if `entity` is infantry vulnerable to ground-level Cherenkovite contact. */
export function isInfantryUnit(entity, unitDefs = null) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return false;
    if (unit.unitClass) return unit.unitClass === "infantry";
    const def = lookupUnitDef(unitDefs, unit.unitType);
    if (def?.class) return def.class === "infantry";
    const movement = entity.getComponent?.(MovementComponent);
    return movement?.movementClass === "infantry";
}

/** True if `entity` takes zero Cherenkovite toxin damage (non-infantry or sealed suit). */
export function isCrystalImmune(entity, unitDefs = null, rules = DEFAULT_CRYSTAL_HAZARD_RULES) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return true;
    if (!isInfantryUnit(entity, unitDefs)) return true;
    if (unit.crystalImmune === true) return true;
    const def = lookupUnitDef(unitDefs, unit.unitType);
    if (def?.crystalImmune === true || def?.abilities?.crystalImmune === true) return true;
    return Array.isArray(rules?.sealedUnitIds) && rules.sealedUnitIds.includes(unit.unitType);
}

/**
 * Tile key encoding for fast integer-only lookup inside a fixed map grid.
 * Uses string keys so maps of any size work without 16-bit overflow.
 */
function tileKey(tx, ty) {
    return `${tx},${ty}`;
}

/**
 * Integer Bresenham line tiles from `(x0, y0)` to `(x1, y1)`, excluding the
 * starting tile `(x0, y0)` and including the destination tile `(x1, y1)`.
 */
function bresenhamSteps(x0, y0, x1, y1) {
    const steps = [];
    let cx = x0;
    let cy = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (cx !== x1 || cy !== y1) {
        const e2 = 2 * err;
        if (e2 > -dy) {
            err -= dy;
            cx += sx;
        }
        if (e2 < dx) {
            err += dx;
            cy += sy;
        }
        steps.push([cx, cy]);
    }
    return steps;
}

/**
 * Build a map of `tileKey -> { rich: boolean }` for every active, non-depleted
 * Cherenkovite (`crystal`) `ResourceNodeComponent` in `world`.
 */
export function indexLiveCrystalTiles(world, tileSize = DEFAULT_TILE_SIZE) {
    const live = new Map();
    const candidates = getWorldEntityPools(world)?.resourceNodes
        ?? (world?.getEntitiesWith ? world.getEntitiesWith(ResourceNodeComponent, TransformComponent) : null);
    if (!candidates) return live;
    const size = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    for (const entity of candidates) {
        if (!entity?.active || entity.destroyed) continue;
        const node = entity.getComponent(ResourceNodeComponent);
        if (!node || node.resourceType !== "crystal" || node.depleted || node.currentAmount <= 0) continue;
        const pos = entity.getComponent(TransformComponent);
        if (!pos) continue;
        const key = tileKey(Math.floor(pos.x / size), Math.floor(pos.y / size));
        const prev = live.get(key);
        if (!prev || (node.rich && !prev.rich)) {
            live.set(key, { rich: Boolean(node.rich) });
        }
    }
    return live;
}

/**
 * Look up live Cherenkovite hazard info at world coordinates `(x, y)`.
 * Returns `{ rich: boolean }` or `null` if the tile has no live crystal.
 */
export function crystalHazardAt(x, y, crystalTiles, tileSize = DEFAULT_TILE_SIZE) {
    if (!crystalTiles || crystalTiles.size === 0) return null;
    const size = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    return crystalTiles.get(tileKey(Math.floor(x / size), Math.floor(y / size))) ?? null;
}

/**
 * Pure helper: true if `entity` is standing in live Cherenkovite.
 */
export function isEntityOnCrystal(entity, world, { tileSize = DEFAULT_TILE_SIZE, crystalTiles = null } = {}) {
    const pos = entity?.getComponent?.(TransformComponent);
    if (!pos) return false;
    const index = crystalTiles ?? indexLiveCrystalTiles(world, tileSize);
    return crystalHazardAt(pos.x, pos.y, index, tileSize) !== null;
}

/**
 * Pure helper: true if `entity` is currently permitted to heal (blocked inside crystal).
 */
export function canHealUnit(entity) {
    const unit = entity?.getComponent?.(UnitComponent);
    return !unit?.inCrystalHazard;
}

/**
 * Pure helper: apply Cherenkovite toxin sickness ceiling to an unprotected soldier (AB20).
 * Vehicles, aircraft, ships, embarked troops and sealed-suit infantry always return 0.
 */
export function applyCrystalToxinSickness(entity, toxinDamage, {
    unitDefs = null,
    hazardRules = DEFAULT_CRYSTAL_HAZARD_RULES,
    sicknessPerToxinDamage = hazardRules?.sicknessPerToxinDamage ?? 1,
    maxSicknessFraction = hazardRules?.maxSicknessFraction ?? 0.6
} = {}) {
    const unit = entity?.getComponent?.(UnitComponent);
    const health = entity?.getComponent?.(HealthComponent);
    if (!unit || !health || health.isDead) return 0;
    if (unit.embarkedInId !== null && unit.embarkedInId !== undefined) return 0;
    if (isCrystalImmune(entity, unitDefs, hazardRules)) return 0;
    const dmg = Math.max(0, Number(toxinDamage) || 0);
    const scale = Math.max(0, Number(sicknessPerToxinDamage) || 0);
    if (dmg <= 0 || scale <= 0) return 0;
    return health.addCrystalSickness(dmg * scale, maxSicknessFraction);
}

/**
 * Deterministic ECS system applying Cherenkovite toxin damage to unprotected
 * infantry crossing live crystal tiles and suppressing healing for everyone
 * standing inside live crystal.
 */
export class CrystalHazardSystem extends System {
    constructor(world, {
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        rules = null,
        onDamage = null
    } = {}) {
        super(world);
        this.requiredComponents = [UnitComponent, HealthComponent, TransformComponent];
        this.priority = 3.55; // after projectiles (3.5), before RepairSystem (3.6) & VeterancySystem
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.rules = {
            ...DEFAULT_CRYSTAL_HAZARD_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        if (rules?.sealedUnitIds) {
            this.rules.sealedUnitIds = [...rules.sealedUnitIds];
        }
        this.onDamage = typeof onDamage === "function" ? onDamage : null;
        this._liveCrystalMap = new Map();
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0 || this.entities.size === 0) return;

        const crystalMap = this._liveCrystalMap;
        crystalMap.clear();
        const size = this.tileSize > 0 ? this.tileSize : DEFAULT_TILE_SIZE;
        const candidates = getWorldEntityPools(this.world)?.resourceNodes
            ?? (this.world?.getEntitiesWith ? this.world.getEntitiesWith(ResourceNodeComponent, TransformComponent) : []);
        for (const nodeEntity of candidates) {
            if (!nodeEntity?.active || nodeEntity.destroyed) continue;
            const node = nodeEntity.getComponent(ResourceNodeComponent);
            if (!node || node.resourceType !== "crystal" || node.depleted || node.currentAmount <= 0) continue;
            const pos = nodeEntity.getComponent(TransformComponent);
            if (!pos) continue;
            const key = Math.floor(pos.y / size) * 65536 + Math.floor(pos.x / size);
            const prev = crystalMap.get(key) ?? 0;
            const code = node.rich ? 2 : 1;
            if (code > prev) crystalMap.set(key, code);
        }

        markCrystalGround(this.world.pathfindingSystem?.nav, crystalMap);

        const ordered = [...this.entities]
            .filter((entity) => entity?.active && !entity.destroyed)
            .sort((a, b) => a.id - b.id);

        for (const entity of ordered) {
            const unit = entity.getComponent(UnitComponent);
            const health = entity.getComponent(HealthComponent);
            const pos = entity.getComponent(TransformComponent);
            if (!unit || !health || !pos || health.isDead) continue;

            // Embarked soldiers inside a transport are shielded from ground crystal.
            if (unit.embarkedInId !== null && unit.embarkedInId !== undefined) {
                unit.inCrystalHazard = false;
                unit.crystalLastTileX = null;
                unit.crystalLastTileY = null;
                continue;
            }

            const tx = Math.floor(pos.x / size);
            const ty = Math.floor(pos.y / size);
            const hazardCode = crystalMap.size > 0 ? (crystalMap.get(ty * 65536 + tx) ?? 0) : 0;

            // Nobody heals inside live Cherenkovite (even when stationary or in sealed suits).
            unit.inCrystalHazard = hazardCode > 0;

            if (unit.crystalLastTileX === null || unit.crystalLastTileY === null
                || unit.crystalLastTileX === undefined || unit.crystalLastTileY === undefined) {
                unit.crystalLastTileX = tx;
                unit.crystalLastTileY = ty;
                continue;
            }

            if (tx !== unit.crystalLastTileX || ty !== unit.crystalLastTileY) {
                const dist = Math.hypot(tx - unit.crystalLastTileX, ty - unit.crystalLastTileY);
                if (crystalMap.size > 0 && dist <= this.rules.maxStepTiles
                    && !isCrystalImmune(entity, this.unitDefs, this.rules)) {
                    const steps = bresenhamSteps(unit.crystalLastTileX, unit.crystalLastTileY, tx, ty);
                    for (const [sx, sy] of steps) {
                        if (health.isDead) break;
                        const stepCode = crystalMap.get(sy * 65536 + sx) ?? 0;
                        if (stepCode === 0) continue;
                        const isRich = stepCode === 2;
                        const dmg = isRich ? this.rules.richDamagePerTile : this.rules.damagePerTile;
                        if (!Number.isFinite(dmg) || dmg <= 0) continue;
                        const applied = health.takeDamage(dmg, null, "crystal-toxin");
                        if (applied > 0 && !health.isDead) {
                            applyCrystalToxinSickness(entity, applied, {
                                unitDefs: this.unitDefs,
                                hazardRules: this.rules
                            });
                        }
                        if (applied > 0 && this.onDamage) {
                            this.onDamage({ entity, amount: applied, rich: isRich, tx: sx, ty: sy });
                        }
                    }
                }
                unit.crystalLastTileX = tx;
                unit.crystalLastTileY = ty;
            }
        }
    }
}
