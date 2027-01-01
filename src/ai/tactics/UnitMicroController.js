/**
 * Deterministic unit-level micro controller (AI09).
 *
 * Implements scripted RTS micro using ONLY player-identical commands
 * (`COMMAND_TYPES.ATTACK` and `COMMAND_TYPES.MOVE`) and fog-honest enemy data:
 * - Focus fire: concentrates squad fire on killable, wounded, high-threat
 *   targets while avoiding excessive overkill on nearly dead enemies.
 * - Wounded-unit retreat: pulls critically damaged units back toward a safe
 *   retreat anchor (or away from threats) with hysteresis to avoid thrashing.
 * - Kiting: backs out when inside `minRange`, and executes shoot-and-scoot
 *   retreat steps during weapon reload against slower/shorter-range foes.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { areSidesEnemies, distanceToEdge, halfSize, hitOn, sideOf } from "../../ecs/combat/targeting.js";
import { EmotionComponent } from "../../ecs/emotion/EmotionComponent.js";
import { sightOf } from "../../fog/RadarContacts.js";
import { NodeStatus, TreeNode } from "../behaviorTree/TreeNode.js";

export const MICRO_ACTIONS = Object.freeze({
    FOCUS_FIRE: "focus-fire",
    RETREAT: "retreat",
    KITE: "kite"
});

const DEFAULT_TILE_SIZE = 48;
const DEFAULT_RETREAT_HEALTH_RATIO = 0.3;
const DEFAULT_REENGAGE_HEALTH_RATIO = 0.55;
const DEFAULT_THREAT_MARGIN_PX = 64;
const DEFAULT_RETREAT_ARRIVAL_DIST = 48;
const DEFAULT_KITE_RANGE_MARGIN_PX = 24;
const DEFAULT_MIN_COOLDOWN_FOR_KITE_MS = 180;
const DEFAULT_KITE_STOP_LEAD_MS = 120;
const DEFAULT_ENGAGE_SLACK = 1.35;
const DEFAULT_OVERKILL_FACTOR = 1.15;
const DEFAULT_REISSUE_MOVE_THRESHOLD_PX = 24;

/** The square root of a rifleman's damage per second times health. */
const RIFLEMAN = 25;

const KITE_ANGLE_OFFSETS = Object.freeze([0, 0.55, -0.55, 1.1, -1.1, 1.65, -1.65]);

const DIFFICULTY_MICRO_PRESETS = Object.freeze({
    easy: Object.freeze({
        enableFocusFire: true,
        enableRetreat: true,
        enableKiting: false,
        retreatHealthRatio: 0.2,
        reengageHealthRatio: 0.45,
        overkillFactor: 1.8,
        reissueMoveThresholdPx: 40
    }),
    normal: Object.freeze({
        enableFocusFire: true,
        enableRetreat: true,
        enableKiting: false,
        retreatHealthRatio: DEFAULT_RETREAT_HEALTH_RATIO,
        reengageHealthRatio: DEFAULT_REENGAGE_HEALTH_RATIO,
        overkillFactor: 1.35,
        reissueMoveThresholdPx: 30
    }),
    hard: Object.freeze({
        enableFocusFire: true,
        enableRetreat: true,
        enableKiting: true,
        retreatHealthRatio: 0.32,
        reengageHealthRatio: 0.58,
        overkillFactor: DEFAULT_OVERKILL_FACTOR,
        reissueMoveThresholdPx: DEFAULT_REISSUE_MOVE_THRESHOLD_PX
    }),
    brutal: Object.freeze({
        enableFocusFire: true,
        enableRetreat: true,
        enableKiting: true,
        retreatHealthRatio: 0.35,
        reengageHealthRatio: 0.6,
        overkillFactor: 1.05,
        reissueMoveThresholdPx: 18
    })
});

function dist(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function healthRatioOf(entity) {
    const maxHealth = Math.max(1, Number(entity?.maxHealth) || 1);
    const health = Number.isFinite(entity?.health) ? entity.health : maxHealth;
    return clamp(health / maxHealth, 0, 1);
}

function targetDistanceFor(attacker, target) {
    const halfW = Number(target?.halfW) || 0;
    const halfH = Number(target?.halfH) || 0;
    return distanceToEdge(attacker.x, attacker.y, {
        x: Number(target.x) || 0,
        y: Number(target.y) || 0,
        halfW,
        halfH
    });
}

function isArmedEnemy(enemy) {
    if (!enemy) return false;
    if (enemy.canAttack === false) return false;
    if (enemy.combat) return true;
    return (Number(enemy.damage) || 0) > 0 && (Number(enemy.range) || 0) > 0;
}

function clampToBounds(point, mapBounds) {
    if (!mapBounds) return point;
    const minX = Number.isFinite(mapBounds.minX) ? mapBounds.minX : 0;
    const minY = Number.isFinite(mapBounds.minY) ? mapBounds.minY : 0;
    const maxX = Number.isFinite(mapBounds.maxX) ? mapBounds.maxX : (Number(mapBounds.width) || Infinity);
    const maxY = Number.isFinite(mapBounds.maxY) ? mapBounds.maxY : (Number(mapBounds.height) || Infinity);
    return {
        x: clamp(point.x, minX, maxX),
        y: clamp(point.y, minY, maxY)
    };
}

function resolveCandidateStep(origin, dirX, dirY, stepLen, movementClass, tileMap, mapBounds) {
    const baseAngle = Math.atan2(dirY, dirX);
    if (!tileMap || typeof tileMap.isPassable !== "function") {
        const raw = { x: origin.x + dirX * stepLen, y: origin.y + dirY * stepLen };
        return clampToBounds(raw, mapBounds);
    }

    const tileSize = Number(tileMap.tileSize) || DEFAULT_TILE_SIZE;
    const cls = movementClass || "tracked";
    for (const offset of KITE_ANGLE_OFFSETS) {
        const angle = baseAngle + offset;
        const candidate = clampToBounds({
            x: origin.x + Math.cos(angle) * stepLen,
            y: origin.y + Math.sin(angle) * stepLen
        }, mapBounds);
        const tx = Math.floor(candidate.x / tileSize);
        const ty = Math.floor(candidate.y / tileSize);
        if (tileMap.inBounds(tx, ty) && tileMap.isPassable(tx, ty, cls, { ignoreOccupancy: true })) {
            return candidate;
        }
    }
    return null;
}

/** What a unit or gun is worth in a fight on the ground, from its shots and its health. A rifleman in full health is about 1. */
export function fightingStrength(combat, health) {
    if (combat?.weapon?.targets && !combat.weapon.targets.includes("ground")) return 0.1;
    const damagePerSecond = Math.max(0, combat?.weapon?.damage ?? combat?.damage ?? 0) * Math.max(0.01, Number(combat?.attackSpeed) || 1);
    return Math.max(0.1, Math.sqrt(damagePerSecond * Math.max(0, health?.currentHealth ?? 100)) / RIFLEMAN);
}

function toEnemySnapshot(entity, { isBuilding = false, simTimeMs = 0 } = {}) {
    const transform = entity.getComponent(TransformComponent);
    const health = entity.getComponent(HealthComponent);
    const combat = entity.getComponent(CombatComponent);
    const movement = entity.getComponent(MovementComponent);
    const unit = entity.getComponent(UnitComponent);
    const building = entity.getComponent(BuildingComponent);
    const em = !isBuilding ? entity.getComponent(EmotionComponent) : null;
    const { halfW, halfH } = halfSize(entity);

    return {
        id: entity.id,
        itemId: unit?.unitType || building?.buildingType || (isBuilding ? "building" : "unit"),
        faction: sideOf(entity),
        isBuilding,
        x: transform.x,
        y: transform.y,
        halfW,
        halfH,
        health: health ? health.currentHealth : 100,
        maxHealth: health ? health.maxHealth : 100,
        speed: movement ? movement.speed : 0,
        range: combat ? combat.range : 0,
        minRange: combat ? (combat.minRange || 0) : 0,
        damage: combat ? (combat.weapon?.damage ?? combat.damage ?? 0) : 0,
        canAttack: Boolean(combat && (building?.powered !== false) && !building?.constructing),
        panicking: Boolean(em && em.panickingUntilMs > simTimeMs),
        strength: combat ? fightingStrength(combat, health) : 0.1,
        isFlying: movement?.movementClass === "air",
        combat,
        entity
    };
}

/**
 * Extract a fog-honest snapshot of friendly combat units and visible enemies
 * from an ECS `World`.
 *
 * When `visibleEnemyIds` is supplied (Set or Array), ONLY enemies whose id is
 * present are included. When omitted, visibility is computed from friendly
 * sight radii via `sightOf(entity, tileSize)` so unseen enemies are never leaked.
 */
export function extractMicroSnapshot(world, faction, {
    visibleEnemyIds = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    const friendlyUnits = [];
    const friendlyObservers = [];
    const rawEnemies = [];
    const simTimeMs = Number(world?.simTimeMs) || 0;
    const entities = world?.entities ? Array.from(world.entities) : [];

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const transform = entity.getComponent(TransformComponent);
        const health = entity.getComponent(HealthComponent);
        if (!transform || !health || health.isDead) continue;

        const owner = sideOf(entity);
        if (owner === null) continue;

        const building = entity.getComponent(BuildingComponent);
        if (owner === faction) {
            friendlyObservers.push({
                x: transform.x,
                y: transform.y,
                sightPx: sightOf(entity, tileSize) * tileSize
            });

            const unit = entity.getComponent(UnitComponent);
            const combat = entity.getComponent(CombatComponent);
            const movement = entity.getComponent(MovementComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            const em = entity.getComponent(EmotionComponent);
            if (!unit || !combat || unit.canMove === false || unit.canAttack === false) continue;

            const attackSpeed = Math.max(0.01, Number(combat.attackSpeed) || 1);
            const cooldownMs = 1000 / attackSpeed;
            const weaponReady = combat.canAttack(simTimeMs);
            const elapsed = simTimeMs - (Number(combat.lastAttackTime) || 0);
            const cooldownRemainingMs = weaponReady ? 0 : Math.max(0, cooldownMs - elapsed);
            const activeTargetId = cmdComp?.currentCommand === "attack" && cmdComp.commandTarget?.targetId !== undefined
                ? cmdComp.commandTarget.targetId
                : (combat.target?.id ?? null);

            friendlyUnits.push({
                id: entity.id,
                unitType: unit.unitType,
                x: transform.x,
                y: transform.y,
                health: health.currentHealth,
                maxHealth: health.maxHealth,
                speed: movement ? movement.speed : 0,
                sightTiles: sightOf(entity, tileSize),
                movementClass: movement ? movement.movementClass : "tracked",
                range: combat.range,
                minRange: combat.minRange || 0,
                damage: combat.weapon?.damage ?? combat.damage ?? 0,
                attackSpeed,
                lastAttackTime: combat.lastAttackTime || 0,
                weaponReady,
                cooldownRemainingMs,
                currentTargetId: activeTargetId,
                currentCommand: cmdComp?.currentCommand ?? null,
                canAttack: true,
                strength: fightingStrength(combat, health),
                panicking: Boolean(em && em.panickingUntilMs > simTimeMs),
                fear: em ? em.fear : 0,
                combat,
                entity
            });
            continue;
        }

        // Ignore allies, buried lines and walls for autonomous targeting.
        if (!areSidesEnemies(faction, owner, world)) continue;
        if (building?.buried || building?.buildingType === "wall") continue;
        rawEnemies.push({ entity, isBuilding: Boolean(building), transform });
    }

    const visibleSet = visibleEnemyIds === null
        ? null
        : (visibleEnemyIds instanceof Set ? visibleEnemyIds : new Set(visibleEnemyIds));

    const enemyUnits = [];
    const enemyTargets = [];
    for (const { entity, isBuilding, transform } of rawEnemies) {
        let isVisible = false;
        if (visibleSet !== null) {
            isVisible = visibleSet.has(entity.id);
        } else {
            const bounds = { x: transform.x, y: transform.y, ...halfSize(entity) };
            for (const obs of friendlyObservers) {
                if (distanceToEdge(obs.x, obs.y, bounds) <= obs.sightPx) {
                    isVisible = true;
                    break;
                }
            }
        }
        if (!isVisible) continue;

        const snap = toEnemySnapshot(entity, { isBuilding, simTimeMs });
        enemyTargets.push(snap);
        if (!isBuilding) {
            enemyUnits.push(snap);
        }
    }

    friendlyUnits.sort((a, b) => a.id - b.id);
    enemyUnits.sort((a, b) => a.id - b.id);
    enemyTargets.sort((a, b) => a.id - b.id);
    return { simTimeMs, friendlyUnits, enemyUnits, enemyTargets };
}

/**
 * Evaluate whether a friendly combat unit should retreat because of low health.
 * Uses hysteresis (`retreatHealthRatio` vs `reengageHealthRatio`) so wounded
 * units disengage cleanly without oscillating every tick.
 */
export function evaluateUnitRetreat(unit, enemyUnits = [], {
    retreatHealthRatio = DEFAULT_RETREAT_HEALTH_RATIO,
    reengageHealthRatio = DEFAULT_REENGAGE_HEALTH_RATIO,
    threatMarginPx = DEFAULT_THREAT_MARGIN_PX,
    retreatPoint = null,
    arrivalDist = DEFAULT_RETREAT_ARRIVAL_DIST,
    wasRetreating = false
} = {}) {
    if (!unit) return { shouldRetreat: false, destination: null, nearestThreatDist: Infinity };
    const hpRatio = healthRatioOf(unit);
    const threats = (enemyUnits || []).filter(isArmedEnemy);
    if (threats.length === 0) {
        return { shouldRetreat: false, destination: null, nearestThreatDist: Infinity };
    }

    let nearestThreatDist = Infinity;
    let maxThreatReach = 96;
    let wx = 0;
    let wy = 0;
    let totalWeight = 0;

    for (const enemy of threats) {
        const d = targetDistanceFor(unit, enemy);
        const reach = Math.max(Number(enemy.range) || 0, 96) + threatMarginPx;
        if (d < nearestThreatDist) nearestThreatDist = d;
        if (reach > maxThreatReach) maxThreatReach = reach;
        if (d <= reach * 1.4) {
            const weight = 1 / Math.max(16, d);
            wx += enemy.x * weight;
            wy += enemy.y * weight;
            totalWeight += weight;
        }
    }

    const threatened = nearestThreatDist <= maxThreatReach;
    const distToAnchor = retreatPoint ? dist(unit.x, unit.y, retreatPoint.x, retreatPoint.y) : Infinity;

    const triggerRetreat = hpRatio <= retreatHealthRatio && threatened;
    const stayRetreating = wasRetreating
        && hpRatio < reengageHealthRatio
        && threatened
        && distToAnchor > arrivalDist;

    if (!triggerRetreat && !stayRetreating) {
        return { shouldRetreat: false, destination: null, nearestThreatDist };
    }

    let destination = null;
    if (retreatPoint && distToAnchor > arrivalDist) {
        destination = { x: retreatPoint.x, y: retreatPoint.y };
    } else if (totalWeight > 0) {
        const cx = wx / totalWeight;
        const cy = wy / totalWeight;
        let dx = unit.x - cx;
        let dy = unit.y - cy;
        const mag = Math.hypot(dx, dy);
        if (mag > 1e-4) {
            dx /= mag;
            dy /= mag;
        } else {
            dx = -1;
            dy = 0;
        }
        const pullDist = Math.max(maxThreatReach + 64, (Number(unit.range) || 120) * 1.25);
        destination = { x: unit.x + dx * pullDist, y: unit.y + dy * pullDist };
    }

    return {
        shouldRetreat: Boolean(destination),
        destination,
        nearestThreatDist
    };
}

/**
 * Compute a deterministic kite / shoot-and-scoot move step for a unit.
 * Triggers when an enemy closes inside `minRange`, or while reloading against
 * slower/shorter-range foes.
 */
export function computeKiteStep(unit, enemyUnits = [], {
    kiteRangeMarginPx = DEFAULT_KITE_RANGE_MARGIN_PX,
    minCooldownForKiteMs = DEFAULT_MIN_COOLDOWN_FOR_KITE_MS,
    kiteStopLeadMs = DEFAULT_KITE_STOP_LEAD_MS,
    retreatPoint = null,
    tileMap = null,
    mapBounds = null
} = {}) {
    if (!unit || (Number(unit.speed) || 0) <= 0) {
        return { shouldKite: false, destination: null, reason: null };
    }
    const armedEnemies = (enemyUnits || []).filter(isArmedEnemy);
    if (armedEnemies.length === 0) {
        return { shouldKite: false, destination: null, reason: null };
    }

    const minRange = Math.max(0, Number(unit.minRange) || 0);
    const unitRange = Math.max(0, Number(unit.range) || 0);
    const unitSpeed = Math.max(0, Number(unit.speed) || 0);
    const cooldownLeft = Math.max(0, Number(unit.cooldownRemainingMs) || 0);

    // Case A: enemy inside minRange — must back off even if weapon is ready.
    const tooClose = minRange > 0
        ? armedEnemies.filter((e) => targetDistanceFor(unit, e) < minRange + 16)
        : [];

    let reason = null;
    let activeEnemies = [];

    if (tooClose.length > 0) {
        reason = "min-range";
        activeEnemies = tooClose;
    } else if (!unit.weaponReady && cooldownLeft > Math.max(minCooldownForKiteMs, kiteStopLeadMs)) {
        // Case B: reload shoot-and-scoot against slower or shorter-range threats.
        const closing = armedEnemies.filter((enemy) => {
            const enemyRange = Math.max(0, Number(enemy.range) || 0);
            const enemySpeed = Math.max(0, Number(enemy.speed) || 0);
            const kiteThreshold = Math.max(enemyRange + kiteRangeMarginPx, unitRange * 0.88);
            const d = targetDistanceFor(unit, enemy);
            if (d > kiteThreshold) return false;
            return unitRange > enemyRange + kiteRangeMarginPx || unitSpeed > enemySpeed;
        });
        if (closing.length > 0) {
            reason = "reload";
            activeEnemies = closing;
        }
    }

    if (!reason || activeEnemies.length === 0) {
        return { shouldKite: false, destination: null, reason: null };
    }

    let rx = 0;
    let ry = 0;
    for (const enemy of activeEnemies) {
        const d = Math.max(1, targetDistanceFor(unit, enemy));
        const dx = unit.x - enemy.x;
        const dy = unit.y - enemy.y;
        const mag = Math.hypot(dx, dy) || 1;
        rx += (dx / mag) / d;
        ry += (dy / mag) / d;
    }
    const rMag = Math.hypot(rx, ry);
    if (rMag <= 1e-4) {
        rx = -1;
        ry = 0;
    } else {
        rx /= rMag;
        ry /= rMag;
    }

    // Lightly blend toward retreat anchor to avoid kiting straight into a corner.
    if (retreatPoint) {
        const ax = retreatPoint.x - unit.x;
        const ay = retreatPoint.y - unit.y;
        const aMag = Math.hypot(ax, ay);
        if (aMag > 16) {
            rx = rx * 0.85 + (ax / aMag) * 0.15;
            ry = ry * 0.85 + (ay / aMag) * 0.15;
            const norm = Math.hypot(rx, ry) || 1;
            rx /= norm;
            ry /= norm;
        }
    }

    const baseTimeSec = cooldownLeft > 0 ? cooldownLeft / 1000 : 0.6;
    const minStep = reason === "min-range" ? Math.max(48, minRange * 0.5) : 36;
    const maxStep = Math.max(72, unitRange * 0.65);
    const stepLen = clamp(unitSpeed * baseTimeSec, minStep, maxStep);

    const destination = resolveCandidateStep(
        unit,
        rx,
        ry,
        stepLen,
        unit.movementClass,
        tileMap,
        mapBounds
    );
    if (!destination) {
        return { shouldKite: false, destination: null, reason: null };
    }
    return { shouldKite: true, destination, reason };
}

function estimateShotDamage(unit, target) {
    if (unit?.combat && target?.entity) {
        return hitOn(unit.combat, target.entity);
    }
    if (target?.canAttack === false && target?.isBuilding && target?.itemId === "wall") {
        return 0;
    }
    return Math.max(0, Number(unit?.damage) || 10);
}

/**
 * Assign non-retreating, non-kiting friendly units to focus-fire killable,
 * wounded, high-threat targets while splitting excess fire to avoid overkill.
 *
 * Returns `{ commands, targetByUnitId }`.
 */
export function selectFocusFireAssignments(friendlyUnits = [], enemyTargets = [], {
    engageSlack = DEFAULT_ENGAGE_SLACK,
    overkillFactor = DEFAULT_OVERKILL_FACTOR
} = {}) {
    const commands = [];
    const targetByUnitId = new Map();
    if (!friendlyUnits.length || !enemyTargets.length) {
        return { commands, targetByUnitId };
    }

    const sortedUnits = [...friendlyUnits].sort((a, b) => a.id - b.id);
    const sortedTargets = [...enemyTargets].sort((a, b) => a.id - b.id);
    const assignedDamage = new Map(); // targetId -> total damage assigned this pass
    const unitsByTarget = new Map(); // targetId -> entityIds[] needing ATTACK order

    for (const unit of sortedUnits) {
        const range = Math.max(1, Number(unit.range) || 0);
        const minRange = Math.max(0, Number(unit.minRange) || 0);
        const maxEngage = range * engageSlack;

        let bestTarget = null;
        let bestScore = -Infinity;
        let bestShot = 0;

        for (const target of sortedTargets) {
            if (!target || target.id === undefined || target.id === null) continue;
            if (target.health !== undefined && target.health <= 0) continue;
            const d = targetDistanceFor(unit, target);
            if (d > maxEngage || d < minRange) continue;

            const shot = estimateShotDamage(unit, target);
            if (shot <= 0) continue;

            const curHealth = Math.max(1, Number(target.health ?? target.maxHealth ?? 100));
            const maxHealth = Math.max(curHealth, Number(target.maxHealth ?? curHealth));
            const hpRatio = clamp(curHealth / maxHealth, 0, 1);
            const alreadyAssigned = assignedDamage.get(target.id) || 0;
            const remainingHp = curHealth - alreadyAssigned;

            const inRangeBonus = d <= range ? 45 : 0;
            const woundedBonus = (1 - hpRatio) * 80;
            const finishBonus = remainingHp > 0 && remainingHp <= shot ? 35 : 0;
            const threatBonus = isArmedEnemy(target)
                ? 50 + Math.min(40, ((Number(target.damage) || 0) / Math.max(20, maxHealth)) * 120)
                : (target.isBuilding ? 10 : 25);
            const matchBonus = Math.min(45, shot * 0.9);
            const overkillPenalty = alreadyAssigned >= curHealth * overkillFactor ? -120 : 0;
            const distPenalty = d * 0.04;

            const score = inRangeBonus + woundedBonus + finishBonus + threatBonus + matchBonus + overkillPenalty - distPenalty;

            if (
                !bestTarget ||
                score > bestScore + 1e-9 ||
                (Math.abs(score - bestScore) <= 1e-9 && String(target.id) < String(bestTarget.id))
            ) {
                bestTarget = target;
                bestScore = score;
                bestShot = shot;
            }
        }

        if (!bestTarget) continue;

        assignedDamage.set(bestTarget.id, (assignedDamage.get(bestTarget.id) || 0) + bestShot);
        targetByUnitId.set(unit.id, bestTarget.id);

        const alreadyOnTarget = unit.currentTargetId === bestTarget.id && unit.currentCommand === "attack";
        if (!alreadyOnTarget) {
            let group = unitsByTarget.get(bestTarget.id);
            if (!group) {
                group = [];
                unitsByTarget.set(bestTarget.id, group);
            }
            group.push(unit.id);
        }
    }

    const sortedTargetIds = Array.from(unitsByTarget.keys()).sort((a, b) => a - b);
    for (const targetId of sortedTargetIds) {
        const entityIds = unitsByTarget.get(targetId).sort((a, b) => a - b);
        commands.push({
            action: MICRO_ACTIONS.FOCUS_FIRE,
            type: COMMAND_TYPES.ATTACK,
            payload: { entityIds, targetId }
        });
    }

    return { commands, targetByUnitId };
}

/**
 * Stateful deterministic controller coordinating focus fire, wounded-unit
 * retreats, and shoot-and-scoot kiting for a single faction.
 */
export class UnitMicroController {
    constructor({
        enableFocusFire = true,
        enableRetreat = true,
        enableKiting = true,
        retreatHealthRatio = DEFAULT_RETREAT_HEALTH_RATIO,
        reengageHealthRatio = DEFAULT_REENGAGE_HEALTH_RATIO,
        threatMarginPx = DEFAULT_THREAT_MARGIN_PX,
        retreatArrivalDist = DEFAULT_RETREAT_ARRIVAL_DIST,
        kiteRangeMarginPx = DEFAULT_KITE_RANGE_MARGIN_PX,
        minCooldownForKiteMs = DEFAULT_MIN_COOLDOWN_FOR_KITE_MS,
        kiteStopLeadMs = DEFAULT_KITE_STOP_LEAD_MS,
        engageSlack = DEFAULT_ENGAGE_SLACK,
        overkillFactor = DEFAULT_OVERKILL_FACTOR,
        reissueMoveThresholdPx = DEFAULT_REISSUE_MOVE_THRESHOLD_PX
    } = {}) {
        this.enableFocusFire = Boolean(enableFocusFire);
        this.enableRetreat = Boolean(enableRetreat);
        this.enableKiting = Boolean(enableKiting);
        this.retreatHealthRatio = clamp(Number(retreatHealthRatio) || DEFAULT_RETREAT_HEALTH_RATIO, 0.05, 0.9);
        this.reengageHealthRatio = clamp(Number(reengageHealthRatio) || DEFAULT_REENGAGE_HEALTH_RATIO, this.retreatHealthRatio, 0.98);
        this.threatMarginPx = Math.max(16, Number(threatMarginPx) || DEFAULT_THREAT_MARGIN_PX);
        this.retreatArrivalDist = Math.max(16, Number(retreatArrivalDist) || DEFAULT_RETREAT_ARRIVAL_DIST);
        this.kiteRangeMarginPx = Math.max(0, Number(kiteRangeMarginPx) || DEFAULT_KITE_RANGE_MARGIN_PX);
        this.minCooldownForKiteMs = Math.max(0, Number(minCooldownForKiteMs) || DEFAULT_MIN_COOLDOWN_FOR_KITE_MS);
        this.kiteStopLeadMs = Math.max(0, Number(kiteStopLeadMs) || DEFAULT_KITE_STOP_LEAD_MS);
        this.engageSlack = Math.max(1, Number(engageSlack) || DEFAULT_ENGAGE_SLACK);
        this.overkillFactor = Math.max(1, Number(overkillFactor) || DEFAULT_OVERKILL_FACTOR);
        this.reissueMoveThresholdPx = Math.max(4, Number(reissueMoveThresholdPx) || DEFAULT_REISSUE_MOVE_THRESHOLD_PX);

        this.retreatingIds = new Map(); // entityId -> { startedMs, targetPos }
        this.kitingIds = new Set();
        this.lastOrderByUnit = new Map(); // entityId -> { kind, targetId, x, y, atMs }
    }

    _shouldIssueMove(unitId, kind, destination) {
        const prev = this.lastOrderByUnit.get(unitId);
        if (!prev || prev.kind !== kind) return true;
        return dist(prev.x, prev.y, destination.x, destination.y) >= this.reissueMoveThresholdPx;
    }

    /**
     * Evaluate micro commands for one simulation decision pass. Units in `ownTargetIds` keep the
     * target they were given: they still pull back and kite, but no fire is moved to others.
     * Returns `{ commands, retreatingIds, kitingIds, focusTargets }`.
     */
    update({
        simTimeMs = 0,
        friendlyUnits = [],
        enemyUnits = [],
        enemyTargets = null,
        retreatPoint = null,
        tileMap = null,
        mapBounds = null,
        ownTargetIds = null
    } = {}) {
        const commands = [];
        const targets = Array.isArray(enemyTargets) ? enemyTargets : enemyUnits;
        const aliveIds = new Set(friendlyUnits.map((u) => u.id));

        // Clean state for destroyed/removed units.
        for (const id of this.retreatingIds.keys()) {
            if (!aliveIds.has(id)) this.retreatingIds.delete(id);
        }
        for (const id of this.kitingIds) {
            if (!aliveIds.has(id)) this.kitingIds.delete(id);
        }
        for (const id of this.lastOrderByUnit.keys()) {
            if (!aliveIds.has(id)) this.lastOrderByUnit.delete(id);
        }

        const attackers = [];
        const nextKiting = new Set();

        const sortedUnits = [...friendlyUnits].sort((a, b) => a.id - b.id);
        for (const unit of sortedUnits) {
            if (unit.panicking) continue;
            const wasRetreating = this.retreatingIds.has(unit.id);
            if (this.enableRetreat) {
                const retreat = evaluateUnitRetreat(unit, enemyUnits, {
                    retreatHealthRatio: this.retreatHealthRatio,
                    reengageHealthRatio: this.reengageHealthRatio,
                    threatMarginPx: this.threatMarginPx,
                    retreatPoint,
                    arrivalDist: this.retreatArrivalDist,
                    wasRetreating
                });
                if (retreat.shouldRetreat && retreat.destination) {
                    const dest = clampToBounds(retreat.destination, mapBounds);
                    if (!wasRetreating) {
                        this.retreatingIds.set(unit.id, { startedMs: simTimeMs, targetPos: dest });
                    } else {
                        this.retreatingIds.get(unit.id).targetPos = dest;
                    }
                    if (this._shouldIssueMove(unit.id, MICRO_ACTIONS.RETREAT, dest)) {
                        commands.push({
                            action: MICRO_ACTIONS.RETREAT,
                            type: COMMAND_TYPES.MOVE,
                            payload: { entityIds: [unit.id], x: dest.x, y: dest.y }
                        });
                        this.lastOrderByUnit.set(unit.id, {
                            kind: MICRO_ACTIONS.RETREAT,
                            targetId: null,
                            x: dest.x,
                            y: dest.y,
                            atMs: simTimeMs
                        });
                    }
                    continue;
                }
                if (wasRetreating) {
                    this.retreatingIds.delete(unit.id);
                }
            }

            if (this.enableKiting) {
                const kite = computeKiteStep(unit, enemyUnits, {
                    kiteRangeMarginPx: this.kiteRangeMarginPx,
                    minCooldownForKiteMs: this.minCooldownForKiteMs,
                    kiteStopLeadMs: this.kiteStopLeadMs,
                    retreatPoint,
                    tileMap,
                    mapBounds
                });
                if (kite.shouldKite && kite.destination) {
                    nextKiting.add(unit.id);
                    if (this._shouldIssueMove(unit.id, MICRO_ACTIONS.KITE, kite.destination)) {
                        commands.push({
                            action: MICRO_ACTIONS.KITE,
                            type: COMMAND_TYPES.MOVE,
                            payload: { entityIds: [unit.id], x: kite.destination.x, y: kite.destination.y }
                        });
                        this.lastOrderByUnit.set(unit.id, {
                            kind: MICRO_ACTIONS.KITE,
                            targetId: null,
                            x: kite.destination.x,
                            y: kite.destination.y,
                            atMs: simTimeMs
                        });
                    }
                    continue;
                }
            }

            if (!ownTargetIds?.has(unit.id)) attackers.push(unit);
        }

        this.kitingIds = nextKiting;
        const focusTargets = {};

        if (this.enableFocusFire && attackers.length > 0 && targets.length > 0) {
            const { commands: attackCommands, targetByUnitId } = selectFocusFireAssignments(attackers, targets, {
                engageSlack: this.engageSlack,
                overkillFactor: this.overkillFactor
            });
            for (const cmd of attackCommands) {
                commands.push(cmd);
                for (const id of cmd.payload.entityIds) {
                    this.lastOrderByUnit.set(id, {
                        kind: MICRO_ACTIONS.FOCUS_FIRE,
                        targetId: cmd.payload.targetId,
                        x: null,
                        y: null,
                        atMs: simTimeMs
                    });
                }
            }
            for (const [id, targetId] of targetByUnitId.entries()) {
                focusTargets[id] = targetId;
            }
        }

        return {
            commands,
            retreatingIds: Array.from(this.retreatingIds.keys()).sort((a, b) => a - b),
            kitingIds: Array.from(this.kitingIds).sort((a, b) => a - b),
            focusTargets
        };
    }

    reset() {
        this.retreatingIds.clear();
        this.kitingIds.clear();
        this.lastOrderByUnit.clear();
    }
}

/** Build a `UnitMicroController` scaled to a Q25 AI difficulty level. */
export function createMicroControllerForDifficulty(difficultyId = "normal", overrides = {}) {
    const key = typeof difficultyId === "string" ? difficultyId.trim().toLowerCase() : "normal";
    const preset = Object.prototype.hasOwnProperty.call(DIFFICULTY_MICRO_PRESETS, key)
        ? DIFFICULTY_MICRO_PRESETS[key]
        : DIFFICULTY_MICRO_PRESETS.normal;
    return new UnitMicroController({ ...preset, ...overrides });
}

/**
 * Behaviour-tree leaf node connecting `UnitMicroController` to AI01's
 * Blackboard and player-identical `CommandSystem.enqueue()`.
 */
export class UnitMicroActionNode extends TreeNode {
    constructor(controller, name = "UnitMicroAction") {
        super(name);
        this.controller = controller;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem || !context.blackboard || !this.controller) {
            return NodeStatus.FAILURE;
        }
        const bb = context.blackboard;
        let simTimeMs = bb.get("simTimeMs", null);
        let friendlyUnits = bb.get("friendlyUnits", null) ?? bb.get("combatUnits", null);
        let enemyUnits = bb.get("enemyUnits", null);
        let enemyTargets = bb.get("enemyTargets", null);

        if ((!friendlyUnits || !enemyUnits) && context.world && context.faction) {
            const snap = extractMicroSnapshot(context.world, context.faction, {
                visibleEnemyIds: bb.get("visibleEnemyIds", null),
                tileSize: bb.get("tileSize", DEFAULT_TILE_SIZE)
            });
            if (simTimeMs === null) simTimeMs = snap.simTimeMs;
            if (!friendlyUnits) friendlyUnits = snap.friendlyUnits;
            if (!enemyUnits) enemyUnits = snap.enemyUnits;
            if (!enemyTargets) enemyTargets = snap.enemyTargets;
        }

        const result = this.controller.update({
            simTimeMs: simTimeMs ?? 0,
            friendlyUnits: friendlyUnits || [],
            enemyUnits: enemyUnits || [],
            enemyTargets: enemyTargets || enemyUnits || [],
            retreatPoint: bb.get("retreatPoint", bb.get("rallyPoint", null)),
            tileMap: bb.get("tileMap", null),
            mapBounds: bb.get("mapBounds", null)
        });

        bb.set("microRetreatingIds", result.retreatingIds);
        bb.set("microKitingIds", result.kitingIds);
        bb.set("microFocusTargets", result.focusTargets);

        if (result.commands.length === 0) return NodeStatus.FAILURE;

        let issuedAny = false;
        for (const cmd of result.commands) {
            if (context.issueCommand(cmd.type, cmd.payload)) {
                issuedAny = true;
            }
        }
        return issuedAny ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/** Convenience factory matching AI01/AI02/AI04/AI05/AI06 style. */
export function createUnitMicroNode(controller) {
    return new UnitMicroActionNode(controller);
}
