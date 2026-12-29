/**
 * Cherenkovite infantry hazard (EC09 / Q08).
 *
 * Unprotected infantry traversing or standing on live Cherenkovite (`crystal`)
 * tiles take deterministic toxin damage. Vehicles, aircraft, ships, and
 * sealed-suit infantry (in the 1950s Geneva's Alpine Hazmat Trooper, or any
 * unit marked `crystalImmune`) take zero toxin damage. Nobody heals while
 * standing inside a live crystal field.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

export const DEFAULT_CRYSTAL_HAZARD_RULES = Object.freeze({
    damagePerSecond: 6,
    richDamagePerSecond: 10,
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
 * Build a map of `tileKey -> { rich: boolean }` for every active, non-depleted
 * Cherenkovite (`crystal`) `ResourceNodeComponent` in `world`.
 */
export function indexLiveCrystalTiles(world, tileSize = DEFAULT_TILE_SIZE) {
    const live = new Map();
    if (!world?.getEntitiesWith) return live;
    const size = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    for (const entity of world.getEntitiesWith(ResourceNodeComponent, TransformComponent)) {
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
 * Pure helper: true if `entity` is standing in live Cherenkovite (`null` if not).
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
 * Deterministic ECS system applying Cherenkovite toxin damage to unprotected
 * infantry and suppressing healing for everyone standing inside live crystal.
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
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const dtMs = Math.max(0, Math.round(deltaTime * 1000));
        if (dtMs <= 0) return;

        const crystalTiles = indexLiveCrystalTiles(this.world, this.tileSize);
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
                unit.crystalHazardCarryMilli = 0;
                continue;
            }

            const hazard = crystalHazardAt(pos.x, pos.y, crystalTiles, this.tileSize);
            if (!hazard) {
                unit.inCrystalHazard = false;
                unit.crystalHazardCarryMilli = 0;
                continue;
            }

            // Nobody heals inside live Cherenkovite (including sealed suits).
            unit.inCrystalHazard = true;

            if (isCrystalImmune(entity, this.unitDefs, this.rules)) {
                unit.crystalHazardCarryMilli = 0;
                continue;
            }

            const dps = hazard.rich ? this.rules.richDamagePerSecond : this.rules.damagePerSecond;
            if (!Number.isFinite(dps) || dps <= 0) continue;

            unit.crystalHazardCarryMilli = Math.max(0, Math.trunc(Number(unit.crystalHazardCarryMilli) || 0))
                + Math.round(dps * dtMs);
            const wholeDamage = Math.trunc(unit.crystalHazardCarryMilli / 1000);
            if (wholeDamage > 0) {
                unit.crystalHazardCarryMilli -= wholeDamage * 1000;
                const applied = health.takeDamage(wholeDamage, null, "crystal-toxin");
                if (applied > 0 && this.onDamage) {
                    this.onDamage({ entity, amount: applied, rich: hazard.rich });
                }
            }
        }
    }
}
