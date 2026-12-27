/**
 * Deterministic attack wave planner and weak-point target selector (AI05).
 *
 * State machine: `gathering` -> `attacking` -> `retreating` -> `gathering`.
 * - Gathers combat units at a rally point until reaching minimum wave size.
 * - Scores seen enemy targets to attack undefended/high-value weak points
 *   (e.g. exposed refineries, power plants, or harvesters over fortified HQ).
 * - Retreats surviving units back toward base when local engagement odds turn
 *   decisively against the wave.
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { NodeStatus, TreeNode } from "../behaviorTree/TreeNode.js";

export const WAVE_STATES = Object.freeze({
    GATHERING: "gathering",
    ATTACKING: "attacking",
    RETREATING: "retreating"
});

/** Baseline tactical value weights when scoring enemy weak points. */
export const DEFAULT_TARGET_VALUES = Object.freeze({
    harvester: 95,
    refinery: 100,
    power: 75,
    "power-adv": 90,
    factory: 95,
    barracks: 70,
    radar: 75,
    tech: 105,
    airfield: 85,
    repair: 65,
    hq: 80,
    defence: 30,
    unit: 40
});

const DEFAULT_DEFENSE_RADIUS = 220;
const DEFAULT_MIN_WAVE_SIZE = 4;
const DEFAULT_RETREAT_ODDS_RATIO = 0.5;
const DEFAULT_RETREAT_LOSS_RATIO = 0.5;
const DEFAULT_RETREAT_ARRIVAL_DIST = 60;
const DEFAULT_REGROUP_COOLDOWN_MS = 4000;

function distance(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function unitPower(u) {
    const base = Number(u?.strength);
    if (Number.isFinite(base) && base > 0) return base;
    const hpRatio = u?.maxHealth > 0 ? Math.max(0.25, (u.health ?? u.maxHealth) / u.maxHealth) : 1;
    return hpRatio;
}

/**
 * Score a single enemy target candidate as a weak point.
 * Higher score = more attractive target (high value, low HP, few defenders nearby).
 */
export function scoreTargetCandidate(candidate, {
    enemyDefenders = [],
    rallyPoint = { x: 0, y: 0 },
    defenseRadius = DEFAULT_DEFENSE_RADIUS,
    targetValues = DEFAULT_TARGET_VALUES
} = {}) {
    if (!candidate) return -Infinity;
    const type = candidate.type || candidate.itemId || "unit";
    const baseValue = Number(candidate.value) || targetValues[type] || targetValues.unit;

    // Damaged targets get a bonus to encourage finishing weak structures/units.
    const hpRatio = candidate.maxHealth > 0
        ? Math.max(0, Math.min(1, (candidate.health ?? candidate.maxHealth) / candidate.maxHealth))
        : 1;
    const damageBonus = (1 - hpRatio) * 35;

    // Count total defending strength within defenseRadius of this candidate.
    let localDefense = 0;
    for (const def of enemyDefenders) {
        if (!def) continue;
        if (distance(candidate.x, candidate.y, def.x, def.y) <= defenseRadius) {
            localDefense += unitPower(def);
        }
    }
    const defensePenalty = localDefense * 32;

    // Gentle distance tie-breaker so equally weak targets prefer the closer one.
    const dist = distance(rallyPoint.x, rallyPoint.y, candidate.x, candidate.y);
    const distancePenalty = Math.min(40, dist * 0.025);

    return baseValue + damageBonus - defensePenalty - distancePenalty;
}

/**
 * Pick the highest-scoring weak-point target deterministically (tie-break by id).
 */
export function selectWeakPointTarget(candidates, options = {}) {
    if (!Array.isArray(candidates) || candidates.length === 0) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const cand of candidates) {
        if (!cand || cand.id === undefined || cand.id === null) continue;
        const score = scoreTargetCandidate(cand, options);
        const idLess = (typeof cand.id === "number" && typeof best?.id === "number")
            ? cand.id < best.id
            : String(cand.id) < String(best?.id);
        if (
            !best ||
            score > bestScore + 1e-9 ||
            (Math.abs(score - bestScore) <= 1e-9 && idLess)
        ) {
            best = cand;
            bestScore = score;
        }
    }
    return best ? { target: best, score: bestScore } : null;
}

/**
 * Stateful deterministic attack wave planner (`gathering` / `attacking` / `retreating`).
 */
export class AttackWavePlanner {
    constructor({
        minWaveSize = DEFAULT_MIN_WAVE_SIZE,
        defenseRadius = DEFAULT_DEFENSE_RADIUS,
        retreatOddsRatio = DEFAULT_RETREAT_ODDS_RATIO,
        retreatLossRatio = DEFAULT_RETREAT_LOSS_RATIO,
        retreatArrivalDist = DEFAULT_RETREAT_ARRIVAL_DIST,
        regroupCooldownMs = DEFAULT_REGROUP_COOLDOWN_MS,
        targetValues = DEFAULT_TARGET_VALUES
    } = {}) {
        this.minWaveSize = Math.max(1, Math.trunc(Number(minWaveSize) || DEFAULT_MIN_WAVE_SIZE));
        this.defenseRadius = Math.max(40, Number(defenseRadius) || DEFAULT_DEFENSE_RADIUS);
        this.retreatOddsRatio = Math.max(0.05, Math.min(1, Number(retreatOddsRatio) || DEFAULT_RETREAT_ODDS_RATIO));
        this.retreatLossRatio = Math.max(0.1, Math.min(1, Number(retreatLossRatio) || DEFAULT_RETREAT_LOSS_RATIO));
        this.retreatArrivalDist = Math.max(10, Number(retreatArrivalDist) || DEFAULT_RETREAT_ARRIVAL_DIST);
        this.regroupCooldownMs = Math.max(0, Number(regroupCooldownMs) || 0);
        this.targetValues = targetValues;

        this.state = WAVE_STATES.GATHERING;
        this.waveIds = new Set();
        this.initialWaveStrength = 0;
        this.currentTargetId = null;
        this.lastRetreatMs = -Infinity;
    }

    /** Compute wave centroid from unit objects `{ x, y }`. */
    _centroid(units, fallback) {
        if (!units.length) return fallback;
        let sx = 0;
        let sy = 0;
        for (const u of units) {
            sx += Number(u.x) || 0;
            sy += Number(u.y) || 0;
        }
        return { x: sx / units.length, y: sy / units.length };
    }

    /**
     * Advance the wave planner for one decision step.
     * Returns `{ state, action, target, unitIds, command }`.
     */
    update({
        simTimeMs = 0,
        availableUnits = [],
        enemyTargets = [],
        enemyDefenders = [],
        rallyPoint = { x: 0, y: 0 },
        retreatPoint = rallyPoint
    } = {}) {
        const unitMap = new Map(availableUnits.map((u) => [u.id, u]));
        // Drop dead/missing units from the active wave set.
        for (const id of this.waveIds) {
            if (!unitMap.has(id)) this.waveIds.delete(id);
        }
        const waveUnits = Array.from(this.waveIds).map((id) => unitMap.get(id)).filter(Boolean);

        if (this.state === WAVE_STATES.GATHERING) {
            const canLaunch =
                availableUnits.length >= this.minWaveSize &&
                simTimeMs - this.lastRetreatMs >= this.regroupCooldownMs &&
                enemyTargets.length > 0;

            if (!canLaunch) {
                const gatherIds = availableUnits
                    .filter((u) => distance(u.x, u.y, rallyPoint.x, rallyPoint.y) > this.retreatArrivalDist)
                    .map((u) => u.id);
                return {
                    state: this.state,
                    action: gatherIds.length > 0 ? "rally" : "hold",
                    target: null,
                    unitIds: availableUnits.map((u) => u.id),
                    command: gatherIds.length > 0
                        ? { type: COMMAND_TYPES.MOVE, payload: { entityIds: gatherIds, x: rallyPoint.x, y: rallyPoint.y } }
                        : null
                };
            }

            const picked = selectWeakPointTarget(enemyTargets, {
                enemyDefenders,
                rallyPoint,
                defenseRadius: this.defenseRadius,
                targetValues: this.targetValues
            });
            if (!picked) {
                return { state: this.state, action: "hold", target: null, unitIds: [], command: null };
            }

            this.waveIds = new Set(availableUnits.map((u) => u.id));
            this.initialWaveStrength = availableUnits.reduce((sum, u) => sum + unitPower(u), 0);
            this.currentTargetId = picked.target.id;
            this.state = WAVE_STATES.ATTACKING;

            const ids = Array.from(this.waveIds);
            return {
                state: this.state,
                action: "attack",
                target: picked.target,
                unitIds: ids,
                command: {
                    type: COMMAND_TYPES.ATTACK,
                    payload: { entityIds: ids, targetId: picked.target.id }
                }
            };
        }

        if (this.state === WAVE_STATES.ATTACKING) {
            if (waveUnits.length === 0) {
                this.state = WAVE_STATES.GATHERING;
                this.currentTargetId = null;
                this.initialWaveStrength = 0;
                return { state: this.state, action: "reset", target: null, unitIds: [], command: null };
            }

            const waveCenter = this._centroid(waveUnits, rallyPoint);
            const waveStrength = waveUnits.reduce((sum, u) => sum + unitPower(u), 0);

            let localEnemyStrength = 0;
            for (const def of enemyDefenders) {
                if (distance(waveCenter.x, waveCenter.y, def.x, def.y) <= this.defenseRadius) {
                    localEnemyStrength += unitPower(def);
                }
            }

            const heavyCasualties = this.initialWaveStrength > 0
                && (1 - waveStrength / this.initialWaveStrength) >= this.retreatLossRatio;
            const outnumbered = localEnemyStrength > 0
                && (waveStrength / localEnemyStrength) < this.retreatOddsRatio;

            if (outnumbered || (heavyCasualties && localEnemyStrength > waveStrength)) {
                this.state = WAVE_STATES.RETREATING;
                this.currentTargetId = null;
                this.lastRetreatMs = simTimeMs;
                const ids = waveUnits.map((u) => u.id);
                return {
                    state: this.state,
                    action: "retreat",
                    target: null,
                    unitIds: ids,
                    command: {
                        type: COMMAND_TYPES.MOVE,
                        payload: { entityIds: ids, x: retreatPoint.x, y: retreatPoint.y }
                    }
                };
            }

            // Re-target cleanly if the previous weak point was destroyed.
            let target = enemyTargets.find((t) => t.id === this.currentTargetId) || null;
            if (!target && enemyTargets.length > 0) {
                const picked = selectWeakPointTarget(enemyTargets, {
                    enemyDefenders,
                    rallyPoint: waveCenter,
                    defenseRadius: this.defenseRadius,
                    targetValues: this.targetValues
                });
                if (picked) {
                    target = picked.target;
                    this.currentTargetId = target.id;
                    const ids = waveUnits.map((u) => u.id);
                    return {
                        state: this.state,
                        action: "retarget",
                        target,
                        unitIds: ids,
                        command: {
                            type: COMMAND_TYPES.ATTACK,
                            payload: { entityIds: ids, targetId: target.id }
                        }
                    };
                }
            }

            if (!target) {
                this.state = WAVE_STATES.GATHERING;
                this.waveIds.clear();
                this.currentTargetId = null;
                return { state: this.state, action: "cleared", target: null, unitIds: [], command: null };
            }

            return {
                state: this.state,
                action: "press",
                target,
                unitIds: waveUnits.map((u) => u.id),
                command: null
            };
        }

        // RETREATING: once surviving units reach retreatPoint (or retreat timer expires), switch back to GATHERING.
        const survivorsAway = waveUnits.some(
            (u) => distance(u.x, u.y, retreatPoint.x, retreatPoint.y) > this.retreatArrivalDist
        );
        const retreatTimedOut = simTimeMs - this.lastRetreatMs >= Math.max(this.regroupCooldownMs, 10000);
        if (waveUnits.length === 0 || !survivorsAway || retreatTimedOut) {
            this.state = WAVE_STATES.GATHERING;
            this.waveIds.clear();
            this.initialWaveStrength = 0;
            this.currentTargetId = null;
            return { state: this.state, action: "regrouped", target: null, unitIds: [], command: null };
        }

        return {
            state: this.state,
            action: "retreating",
            target: null,
            unitIds: waveUnits.map((u) => u.id),
            command: null
        };
    }
}

/**
 * Behaviour-tree leaf node connecting `AttackWavePlanner` to AI01's Blackboard
 * and player-identical `CommandSystem.enqueue()`.
 */
export class AttackWaveActionNode extends TreeNode {
    constructor(planner, name = "AttackWaveAction") {
        super(name);
        this.planner = planner;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem || !context.blackboard || !this.planner) {
            return NodeStatus.FAILURE;
        }
        const bb = context.blackboard;
        const result = this.planner.update({
            simTimeMs: bb.get("simTimeMs", 0),
            availableUnits: bb.get("combatUnits", []),
            enemyTargets: bb.get("enemyTargets", []),
            enemyDefenders: bb.get("enemyDefenders", []),
            rallyPoint: bb.get("rallyPoint", { x: 0, y: 0 }),
            retreatPoint: bb.get("retreatPoint", bb.get("rallyPoint", { x: 0, y: 0 }))
        });
        bb.set("waveState", result.state);
        bb.set("waveTargetId", result.target?.id ?? null);
        if (!result.command) return NodeStatus.FAILURE;

        const cmd = context.issueCommand(result.command.type, result.command.payload);
        return cmd ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/** Convenience factory matching AI01/AI02/AI04 style. */
export function createAttackWaveNode(planner) {
    return new AttackWaveActionNode(planner);
}
