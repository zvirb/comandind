/**
 * Deterministic accuracy falloff, miss scatter, and plain-English tooltip helpers (C22).
 *
 * Pure simulation logic: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { CombatComponent, TransformComponent } from "../Component.js";
import { halfSize } from "./targeting.js";
import { isEntityMoving } from "./turretAndFlank.js";
import { TRAJECTORIES, weaponTrajectory } from "./weapons.js";
import {
    flashBlindAccuracyMultiplier,
    soldierAccuracyBonus
} from "./soldierTactics.js";
import { smokeAccuracyMultiplier } from "./smoke.js";

export const DEFAULT_ACCURACY_RULES = Object.freeze({
    accuracyEnabled: true,
    farAccuracy: 0.64,
    minDistanceAccuracy: 0.35,
    shooterMoveAccuracy: 0.74,
    targetMoveAccuracy: 0.76,
    treeBlockChance: 0.22,
    strayBulletHitRadiusPx: 16,
    missedShellBlastRadiusTiles: 0.55
});

const TWO_PI = Math.PI * 2;

/** Effective accurate range in tiles (stationary vs stationary keeps full accuracy). */
export function weaponAccurateRange(weapon, combat = null, tileSize = DEFAULT_TILE_SIZE) {
    if (Number.isFinite(weapon?.accurateRange) && weapon.accurateRange > 0) {
        return weapon.accurateRange;
    }
    if (Number.isFinite(weapon?.range) && weapon.range > 0) {
        return Math.max(0.5, Math.round(weapon.range * 0.75 * 2) / 2);
    }
    if (Number.isFinite(combat?.range) && combat.range > 0) {
        const ts = tileSize || DEFAULT_TILE_SIZE;
        return Math.max(0.5, Math.round(((combat.range / ts) * 0.75) * 2) / 2);
    }
    return 3;
}

/** The share of shots that hit from so far away, while nobody moves. */
export function accuracyAt(distancePx, { combat = null, weapon = combat?.weapon ?? null, tileSize = DEFAULT_TILE_SIZE, rules = DEFAULT_ACCURACY_RULES } = {}) {
    const distTiles = Math.max(0, distancePx) / tileSize;
    const accTiles = weaponAccurateRange(weapon, combat, tileSize);
    const maxTiles = Math.max(
        accTiles + 0.5,
        weapon?.range ?? ((combat?.range || accTiles * tileSize) / tileSize)
    );
    if (distTiles <= accTiles) return 1;
    const over = (distTiles - accTiles) / Math.max(0.5, maxTiles - accTiles);
    return Math.max(rules.minDistanceAccuracy, 1 - (1 - rules.farAccuracy) * over);
}

/**
 * Deterministic hit probability in `[0.05, 1]`.
 *
 * Stationary shots at stationary targets inside `accurateRange` always hit (1.0),
 * falling smoothly beyond that range and dropping further when either the
 * shooter or target is moving.
 */
export function computeHitChance({
    attacker = null,
    target = null,
    combat = null,
    weapon = combat?.weapon ?? null,
    distancePx = 0,
    tileSize = DEFAULT_TILE_SIZE,
    combatRules = null
} = {}) {
    const rules = combatRules ? { ...DEFAULT_ACCURACY_RULES, ...combatRules } : DEFAULT_ACCURACY_RULES;
    if (rules.accuracyEnabled === false) return 1;

    const ts = tileSize || DEFAULT_TILE_SIZE;
    let chance = accuracyAt(distancePx, { combat, weapon, tileSize: ts, rules });

    const speedThresholdPx = combatRules?.movingSpeedThresholdPx ?? 2;
    const attackerMoving = Boolean(attacker && isEntityMoving(attacker, speedThresholdPx));
    if (attackerMoving) {
        chance *= combat?.stationaryFire?.movingAccuracyMultiplier ?? rules.shooterMoveAccuracy;
    }
    if (target && isEntityMoving(target, speedThresholdPx)) {
        chance *= rules.targetMoveAccuracy;
    }
    if (attacker) {
        const world = attacker.world ?? target?.world ?? null;
        const nowMs = world?.simTimeMs ?? 0;
        chance += soldierAccuracyBonus(attacker, target, {
            world,
            tileMap: world?.tileMap ?? null,
            tileSize: ts,
            nowMs,
            isMovingNow: attackerMoving
        });
        chance *= flashBlindAccuracyMultiplier(attacker, nowMs);
        if (target && world && weaponTrajectory(weapon) !== TRAJECTORIES.BALLISTIC) {
            const aPos = attacker.getComponent?.(TransformComponent);
            const tPos = target.getComponent?.(TransformComponent);
            if (aPos && tPos) {
                chance *= smokeAccuracyMultiplier(aPos, tPos, world, nowMs);
            }
        }
    }

    return Math.max(0.05, Math.min(1, chance));
}

/**
 * Roll hit/miss against a match-seeded `rng` and compute miss scatter offset in px.
 * When `hitChance >= 1`, consumes zero RNG draws.
 */
export function rollShotScatter({
    hitChance = 1,
    rng,
    target = null,
    projectileType = "instant",
    distancePx = 0,
    accurateRangeTiles = 3,
    tileSize = DEFAULT_TILE_SIZE,
    scatterScale = 1
} = {}) {
    if (hitChance >= 1) return { missed: false, dx: 0, dy: 0 };
    if (rng() < hitChance) return { missed: false, dx: 0, dy: 0 };

    const ts = tileSize || DEFAULT_TILE_SIZE;
    const theta = rng() * TWO_PI;
    const { halfW, halfH } = target ? halfSize(target) : { halfW: 0, halfH: 0 };
    const clearPad = projectileType === "instant" ? 16 : 22;
    const minClearPx = Math.hypot(halfW, halfH) + clearPad;
    const distTiles = Math.max(0, distancePx) / ts;
    const spanPx = (0.3 + 0.55 * Math.min(1.5, distTiles / Math.max(1, accurateRangeTiles))) * ts;
    const offsetPx = (minClearPx + rng() * spanPx) * scatterScale;

    return {
        missed: true,
        dx: Math.cos(theta) * offsetPx,
        dy: Math.sin(theta) * offsetPx
    };
}

/** Format tile distance cleanly without trailing `.0`. */
export function formatTileCount(tiles) {
    return Number.isInteger(tiles) ? String(tiles) : String(Number(tiles.toFixed(1)));
}

/** Plain-English accuracy tooltip with no percentages, e.g. `"Accurate up to 4 tiles"`. */
export function formatWeaponAccuracyTooltip(weapon, combat = null, tileSize = DEFAULT_TILE_SIZE) {
    const tiles = weaponAccurateRange(weapon, combat, tileSize);
    const label = formatTileCount(tiles);
    return `Accurate up to ${label} ${tiles === 1 ? "tile" : "tiles"}`;
}

/** Tooltip text for a unit/building definition card in the build menu. */
export function formatCombatItemTooltip(def) {
    if (!def?.weaponInfo) return def?.text || def?.description || "";
    const acc = formatWeaponAccuracyTooltip(def.weaponInfo);
    if (def.description) {
        return `${def.description.replace(/\.?\s*$/, ".")} ${acc}.`;
    }
    const rangeTiles = def.weaponInfo.range;
    return `${def.weaponInfo.name} (range ${formatTileCount(rangeTiles)} ${rangeTiles === 1 ? "tile" : "tiles"}). ${acc}.`;
}

/** Hover tooltip text for an armed ECS entity on the battlefield. */
export function formatEntityAccuracyTooltip(entity, tileSize = DEFAULT_TILE_SIZE) {
    const combat = entity?.getComponent?.(CombatComponent);
    if (!combat || (!combat.weapon && !(combat.range > 0))) return "";
    const acc = formatWeaponAccuracyTooltip(combat.weapon, combat, tileSize);
    return combat.weapon?.name ? `${combat.weapon.name} — ${acc}` : acc;
}
