/**
 * GEC Tier 3 weapon mechanics for squash-head (HESH) shells and wire-guided
 * anti-tank missiles (`AB13`).
 *
 * Pure deterministic ECS logic: zero PIXI, DOM, wall-clock timers, or
 * Math.random(). Zero circular imports (must not import `System.js`,
 * `ProjectileSystem.js`, or `targeting.js`).
 */

import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { isAirEntity, traceDirectFireObstacle } from "./lineOfFire.js";
import { isEntityMoving } from "./turretAndFlank.js";

/** Weapon IDs implementing squash-head plastic-explosive spall rules. */
export const SQUASH_HEAD_WEAPON_IDS = Object.freeze(new Set(["squash-head-shell"]));

/** Weapon IDs implementing wire-guided anti-tank missile rules. */
export const WIRE_GUIDED_WEAPON_IDS = Object.freeze(new Set(["wire-atgm"]));

/** GEC units and buildings that fire wire-guided missiles along a spool wire. */
export const WIRE_GUIDED_SHOOTER_IDS = Object.freeze(new Set([
    "wire-missile-operator",
    "missile-carrier",
    "wire-guided-post"
]));

/** Extra splash dampening applied to bystander soldiers beside a squash-head target. */
export const SQUASH_HEAD_BYSTANDER_SOLDIER_MULT = 0.35;

/** Minimum bonus multiplier when a squash-head shell directly strikes an armoured building/bunker. */
export const SQUASH_HEAD_BUILDING_MIN_VS_ARMOUR_MULT = 1.35;

/** Max pixel drift from launch coordinates before a shooter snaps its guidance wire. */
export const WIRE_MAX_ANCHOR_DRIFT_PX = 4;

/** Extra spool slack in tiles beyond nominal weapon range before the wire runs out. */
export const WIRE_SPOOL_SLACK_TILES = 1.5;

/** True iff `weapon` is a plastic-explosive squash-head (HESH) shell. */
export function isSquashHeadWeapon(weapon) {
    if (!weapon) return false;
    return weapon.squashHead === true || SQUASH_HEAD_WEAPON_IDS.has(weapon.id);
}

/**
 * True iff `weapon` (optionally fired by `attacker`) is a wire-guided missile
 * steered one at a time along a spool wire.
 */
export function isWireGuidedWeapon(weapon, attacker = null) {
    if (!weapon) return false;
    if (weapon.wireGuided === true || WIRE_GUIDED_WEAPON_IDS.has(weapon.id)) {
        return true;
    }
    if (weapon.projectile?.type === "homing" && attacker?.getComponent) {
        const unit = attacker.getComponent(UnitComponent);
        if (unit && (WIRE_GUIDED_SHOOTER_IDS.has(unit.unitType) || unit.abilities?.wireGuidedStationary === true)) {
            return true;
        }
        const building = attacker.getComponent(BuildingComponent);
        if (building && WIRE_GUIDED_SHOOTER_IDS.has(building.buildingType)) {
            return true;
        }
    }
    return false;
}

/** True iff `entity` is a non-building soldier / infantry unit. */
export function isSoldierEntity(entity) {
    if (!entity || !entity.getComponent) return false;
    if (entity.hasComponent?.(BuildingComponent)) return false;
    const unit = entity.getComponent(UnitComponent);
    if (!unit) return false;
    if (unit.unitClass === "infantry") return true;
    if (entity.getComponent(MovementComponent)?.movementClass === "infantry") return true;
    return entity.getComponent(HealthComponent)?.armorType === "none";
}

/**
 * Adjust squash-head splash/direct damage so fortifications and armoured
 * buildings take heavy spall damage while bystander soldiers standing beside
 * the target take very little.
 */
export function adjustSquashHeadSplashDamage(shot, target, baseDamage, directTarget = null) {
    if (!isSquashHeadWeapon(shot?.weapon) || !(baseDamage > 0)) {
        return baseDamage;
    }
    if (directTarget && target !== directTarget && isSoldierEntity(target)) {
        return Math.max(1, Math.round(baseDamage * SQUASH_HEAD_BYSTANDER_SOLDIER_MULT));
    }
    if (target === directTarget && target?.hasComponent?.(BuildingComponent)) {
        const armor = target.getComponent?.(HealthComponent)?.armorType;
        if (armor === "light" || armor === "heavy") {
            return Math.round(baseDamage * SQUASH_HEAD_BUILDING_MIN_VS_ARMOUR_MULT);
        }
    }
    return baseDamage;
}

/** True iff `attackerId` currently has a wire-guided missile in flight. */
export function hasActiveWireMissile(projectileSystem, attackerId) {
    if (!projectileSystem || attackerId == null) return false;
    const active = typeof projectileSystem.getActiveProjectiles === "function"
        ? projectileSystem.getActiveProjectiles()
        : projectileSystem.activeProjectiles;
    if (!Array.isArray(active)) return false;
    for (let i = 0; i < active.length; i++) {
        const p = active[i];
        if (p && p.active && p.wireGuided && p.attackerId === attackerId) {
            return true;
        }
    }
    return false;
}

/**
 * True iff `attacker` may launch a wire-guided missile right now: must not
 * already have a missile in the air and must stand still to launch.
 */
export function canLaunchWireMissileNow(attacker, combat, projectileSystem, speedThresholdPx = 2) {
    if (!isWireGuidedWeapon(combat?.weapon, attacker)) return true;
    if (hasActiveWireMissile(projectileSystem, attacker?.id)) return false;
    if (isEntityMoving(attacker, speedThresholdPx)) return false;
    return true;
}

function isAirborneTarget(target) {
    const ac = target?.components?.get?.("AircraftComponent");
    if (ac) return ac.state !== "parked";
    return isAirEntity(target);
}

/**
 * Check whether an in-flight wire-guided missile's control link is still
 * intact. If broken, the missile must fall short immediately at its current
 * position with zero direct target damage.
 */
export function checkWireGuidanceLink(p, {
    world = null,
    tileMap = null,
    tileSize = 48,
    obstacleLookup = undefined,
    speedThresholdPx = 2
} = {}) {
    const shooter = p?.attacker;
    if (!shooter || !shooter.active || shooter.destroyed || shooter.id !== p.attackerId) {
        return { intact: false, reason: "shooter-dead" };
    }
    const shooterHealth = shooter.getComponent?.(HealthComponent);
    if (shooterHealth?.isDead) {
        return { intact: false, reason: "shooter-dead" };
    }
    const shooterUnit = shooter.getComponent?.(UnitComponent);
    if (shooterUnit?.embarkedInId != null) {
        return { intact: false, reason: "shooter-dead" };
    }

    const aPos = shooter.getComponent?.(TransformComponent);
    if (!aPos) {
        return { intact: false, reason: "shooter-dead" };
    }
    if (isEntityMoving(shooter, speedThresholdPx)) {
        return { intact: false, reason: "shooter-moved" };
    }
    if (Math.hypot(aPos.x - p.launchAttackerX, aPos.y - p.launchAttackerY) > WIRE_MAX_ANCHOR_DRIFT_PX) {
        return { intact: false, reason: "shooter-moved" };
    }

    const target = p?.target;
    if (!target || !target.active || target.destroyed || target.id !== p.targetId) {
        return { intact: false, reason: "lost-sight" };
    }
    if (target.getComponent?.(HealthComponent)?.isDead) {
        return { intact: false, reason: "lost-sight" };
    }
    if (isAirborneTarget(target)) {
        return { intact: false, reason: "lost-sight" };
    }

    const nowMs = world?.simTimeMs ?? 0;
    if (shooterUnit?.blindedUntilMs > nowMs) {
        return { intact: false, reason: "lost-sight" };
    }
    if (typeof world?.canSeeEntity === "function" && !world.canSeeEntity(p.attackerSide, target)) {
        return { intact: false, reason: "lost-sight" };
    }
    if (world?.stealthSystem && !world.stealthSystem.canSideSeeTarget(p.attackerSide, target)) {
        return { intact: false, reason: "lost-sight" };
    }
    if (world?.dayNight?.visibilityGrid && !world.dayNight.canSeeEntity(p.attackerSide, target)) {
        return { intact: false, reason: "lost-sight" };
    }

    const tPos = target.getComponent?.(TransformComponent);
    if (!tPos) {
        return { intact: false, reason: "lost-sight" };
    }

    const obs = traceDirectFireObstacle({
        startX: aPos.x,
        startY: aPos.y,
        endX: tPos.x,
        endY: tPos.y,
        attacker: shooter,
        target,
        tileMap,
        world,
        obstacleLookup,
        checkWoods: false,
        tileSize
    });
    if (obs !== null) {
        return { intact: false, reason: "lost-sight" };
    }

    const maxWireDistPx = ((p.weapon?.range ?? 7.5) + WIRE_SPOOL_SLACK_TILES) * tileSize;
    if (Math.hypot(tPos.x - aPos.x, tPos.y - aPos.y) > maxWireDistPx) {
        return { intact: false, reason: "lost-sight" };
    }

    return { intact: true, reason: null };
}
