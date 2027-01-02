/**
 * Arcing base defences, rocket salvos, Mortar Nest open crews, ground-spot
 * bombardment, friendly/town auto-fire safety, and unseen-annulus helpers (`C29`).
 *
 * Pure deterministic module: zero PIXI, DOM, wall-clock timers, or Math.random().
 * Zero circular imports (must not import `System.js`, `ProjectileSystem.js`,
 * `CommandSystem.js`, or `BaseControls.js`).
 */

import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    UnitComponent
} from "../Component.js";
import { areSidesEnemies, isFlameStreamWeapon, sideOf } from "./targeting.js";
import { TRAJECTORIES, weaponTrajectory } from "./weapons.js";
import { isAirEntity } from "./lineOfFire.js";

/** Defence building IDs whose open crew takes elevated splash/flame/air damage and leaves an empty pit. */
export const OPEN_CREW_DEFENCE_IDS = Object.freeze(new Set(["mortar-nest"]));

/** Shell modes supported by mortar pits (smoke unlocked by AB04, light by AB18). */
export const SHELL_MODES = Object.freeze(["explosive", "smoke", "light"]);

/** Default open crew HP pool for Mortar Nest pits. */
export const DEFAULT_OPEN_CREW_HEALTH = 90;

/** Crew vulnerability multiplier vs splash/fire/air vs direct small-arms/AP. */
export const OPEN_CREW_EXPOSED_MULT = 2.5;
export const OPEN_CREW_COVERED_MULT = 0.6;
export const OPEN_CREW_PIT_STRUCTURE_MULT = 0.5;

/** Default Rocket Barrage Battery salvo spec (24 rockets in 4 s over 5 tiles, 45 s reload). */
export const DEFAULT_BARRAGE_SALVO = Object.freeze({
    shots: 24,
    intervalSeconds: 0.1667,
    spreadTiles: 5,
    reloadSeconds: 45,
    minGroupEnemies: 3,
    orAnyVehicle: true
});

/** True iff `entity` is a defensive building whose weapon fires in a ballistic arc. */
export function isIndirectDefenceBuilding(entity) {
    if (!entity?.hasComponent?.(BuildingComponent)) return false;
    const combat = entity.getComponent?.(CombatComponent);
    if (!combat?.weapon) return false;
    return weaponTrajectory(combat.weapon) === TRAJECTORIES.BALLISTIC
        || combat.weapon.requiresSpotter === true;
}

/** True iff a building definition/id is an open-crew pit (e.g. Mortar Nest). */
export function isOpenCrewDefence(buildingDef, buildingId = buildingDef?.id) {
    if (OPEN_CREW_DEFENCE_IDS.has(buildingId)) return true;
    return Boolean(
        buildingDef?.effects?.openCrewPit === true
        || Number.isFinite(buildingDef?.effects?.openCrewHealth)
    );
}

/** Resolve salvo configuration from a weapon definition, or `null` for single-shot weapons. */
export function getWeaponSalvo(weapon) {
    const s = weapon?.salvo;
    if (!s || typeof s !== "object") return null;
    const shots = Math.max(1, Math.trunc(Number(s.shots) || 1));
    if (shots <= 1) return null;
    return {
        shots,
        intervalSeconds: Math.max(0, Number(s.intervalSeconds) || 0),
        spreadTiles: Math.max(0, Number(s.spreadTiles) || 0),
        reloadSeconds: Math.max(0.5, Number(s.reloadSeconds) || Number(weapon.reload) || 10),
        minGroupEnemies: Math.max(1, Math.trunc(Number(s.minGroupEnemies) || 1)),
        orAnyVehicle: Boolean(s.orAnyVehicle)
    };
}

/** Compute the auto-fire safety patch radius in pixels for an indirect defence shot. */
export function indirectSafetyRadiusPx(weapon, tileSize = 48) {
    const splashPx = Math.max(0, Number(weapon?.splash?.radius) || 0) * tileSize;
    const salvoPx = ((Math.max(0, Number(weapon?.salvo?.spreadTiles) || 0) * tileSize) / 2);
    return Math.max(splashPx, salvoPx, tileSize * 0.75);
}

/**
 * True iff any own/allied unit or any neutral town building stands within
 * `patchRadiusPx` of `(targetX, targetY)`. Auto-fire refuses these patches;
 * explicit player orders override.
 */
export function hasFriendlyOrNeutralTownInPatch(attacker, targetX, targetY, patchRadiusPx, targetGrid, world = null) {
    if (!targetGrid || !(patchRadiusPx > 0)) return false;
    const attackerSide = sideOf(attacker);
    for (const { entity, x, y, halfW, halfH } of targetGrid.within(targetX, targetY, patchRadiusPx)) {
        if (!entity?.active || entity.destroyed || entity === attacker) continue;
        const dx = Math.max(0, Math.abs(x - targetX) - halfW);
        const dy = Math.max(0, Math.abs(y - targetY) - halfH);
        if (Math.hypot(dx, dy) > patchRadiusPx) continue;

        const building = entity.getComponent?.(BuildingComponent);
        if (building?.townId != null && building.townId !== "") {
            return true;
        }
        const entitySide = sideOf(entity);
        if (
            entity.hasComponent?.(UnitComponent)
            && entitySide !== null
            && attackerSide !== null
            && !areSidesEnemies(entitySide, attackerSide, world)
        ) {
            return true;
        }
    }
    return false;
}

/**
 * True iff the salvo patch around `(targetX, targetY)` contains enough enemy
 * targets (or at least one enemy vehicle when `orAnyVehicle` is true).
 */
export function meetsSalvoGroupThreshold(attacker, targetX, targetY, salvo, targetGrid, tileSize = 48, world = null) {
    if (!salvo) return true;
    const needEnemies = Math.max(1, salvo.minGroupEnemies || 1);
    if (needEnemies <= 1 && !salvo.orAnyVehicle) return true;
    if (!targetGrid) return true;
    const attackerSide = sideOf(attacker);
    if (!attackerSide) return true;
    const radiusPx = Math.max(tileSize, (salvo.spreadTiles * tileSize) / 2);

    let enemyCount = 0;
    for (const { entity, x, y, halfW, halfH } of targetGrid.within(targetX, targetY, radiusPx)) {
        if (!entity?.active || entity.destroyed || entity === attacker) continue;
        const health = entity.getComponent?.(HealthComponent);
        if (!health || health.isDead) continue;
        const entitySide = sideOf(entity);
        if (!entitySide || !areSidesEnemies(entitySide, attackerSide, world)) continue;
        const dx = Math.max(0, Math.abs(x - targetX) - halfW);
        const dy = Math.max(0, Math.abs(y - targetY) - halfH);
        if (Math.hypot(dx, dy) > radiusPx) continue;

        const unit = entity.getComponent?.(UnitComponent);
        if (salvo.orAnyVehicle && unit && (unit.unitClass === "vehicle" || health.armorType === "light" || health.armorType === "heavy")) {
            return true;
        }
        enemyCount++;
        if (enemyCount >= needEnemies) return true;
    }
    return false;
}

/**
 * Apply incoming hit damage against an open-crew pit (e.g. Mortar Nest).
 * Splash, fire/flamethrower, and aircraft hits hurt the exposed crew far more
 * than the pit structure itself; losing the crew leaves an empty pit behind.
 *
 * Returns `{ pitDamage, crewDamage, becameEmpty }`.
 */
export function resolveOpenCrewHit(shot, target, rawDamage) {
    const building = target?.getComponent?.(BuildingComponent);
    if (!building || !(building.crewMaxHealth > 0) || building.crewEmpty || !(rawDamage > 0)) {
        return { pitDamage: rawDamage, crewDamage: 0, becameEmpty: false };
    }
    const exposed = Boolean(
        shot?.weapon?.splash
        || isFlameStreamWeapon(shot?.weapon)
        || shot?.weapon?.warhead === "fire"
        || isAirEntity(shot?.attacker)
    );
    const crewDamage = Math.max(1, Math.round(rawDamage * (exposed ? OPEN_CREW_EXPOSED_MULT : OPEN_CREW_COVERED_MULT)));
    const pitDamage = exposed
        ? Math.max(1, Math.round(rawDamage * OPEN_CREW_PIT_STRUCTURE_MULT))
        : rawDamage;
    return { pitDamage, crewDamage, becameEmpty: false };
}

/**
 * Compute the quarter-price re-manning cost for an empty open-crew pit.
 * Uses recipe `costs` when present (each positive resource rounded up to >= 1),
 * plus `credits` fallback equal to 25% of `building.cost`.
 */
export function remanCostOf(building, buildingDef = null) {
    const sourceCosts = buildingDef?.costs ?? building?.costs ?? null;
    const recipe = {};
    if (sourceCosts && typeof sourceCosts === "object") {
        for (const [k, v] of Object.entries(sourceCosts)) {
            const n = Number(v) || 0;
            if (n > 0) recipe[k] = Math.max(1, Math.round(n * 0.25));
        }
    }
    const baseCredits = Number(buildingDef?.cost ?? building?.cost) || 0;
    return {
        credits: baseCredits > 0 ? Math.max(1, Math.round(baseCredits * 0.25)) : 0,
        costs: recipe
    };
}

/** True iff `shellMode` is currently unlocked and selectable for a mortar pit. */
export function isShellModeUnlocked(shellMode, building = null, rules = null) {
    if (shellMode === "explosive") return true;
    if (shellMode === "smoke") {
        return Boolean(building?.smokeUnlocked || rules?.smokeShellsEnabled || rules?.features?.smokeShells);
    }
    if (shellMode === "light") {
        return Boolean(building?.lightUnlocked || rules?.starShellsEnabled || rules?.features?.starShells);
    }
    return false;
}

/**
 * Compute tiles lying inside `[minRangeTiles, maxRangeTiles]` around
 * `(centerX, centerY)` that are NOT currently seen by the owning side,
 * for shading the unseen ground between the inner and outer rings (`C29`).
 */
export function computeIndirectAnnulusUnseenTiles({
    centerX,
    centerY,
    minRangeTiles = 0,
    maxRangeTiles = 0,
    tileSize = 48,
    mapWidth = Infinity,
    mapHeight = Infinity,
    isTileSeen = () => true
}) {
    const out = [];
    if (!(maxRangeTiles > 0) || !(tileSize > 0)) return out;
    const minR = Math.max(0, minRangeTiles) * tileSize;
    const maxR = maxRangeTiles * tileSize;
    const minR2 = minR * minR;
    const maxR2 = maxR * maxR;
    const startTx = Math.max(0, Math.floor((centerX - maxR) / tileSize));
    const endTx = Math.min(Number.isFinite(mapWidth) ? mapWidth - 1 : Infinity, Math.floor((centerX + maxR) / tileSize));
    const startTy = Math.max(0, Math.floor((centerY - maxR) / tileSize));
    const endTy = Math.min(Number.isFinite(mapHeight) ? mapHeight - 1 : Infinity, Math.floor((centerY + maxR) / tileSize));

    for (let ty = startTy; ty <= endTy; ty++) {
        const wy = (ty + 0.5) * tileSize;
        const dy = wy - centerY;
        const dy2 = dy * dy;
        for (let tx = startTx; tx <= endTx; tx++) {
            const wx = (tx + 0.5) * tileSize;
            const dx = wx - centerX;
            const d2 = dx * dx + dy2;
            if (d2 >= minR2 && d2 <= maxR2 && !isTileSeen(tx, ty)) {
                out.push({ tx, ty });
            }
        }
    }
    return out;
}
