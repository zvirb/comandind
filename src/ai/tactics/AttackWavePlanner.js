/**
 * Deterministic attack wave planner and weak-point target selector (AI05, EM09).
 *
 * State machine: `gathering` -> `attacking` -> `retreating` -> `gathering`.
 * - Gathers combat units at a rally point until reaching minimum wave size
 *   and fewer than a third are panicking.
 * - Scores seen enemy targets to attack undefended/high-value weak points
 *   (e.g. exposed refineries, power plants, or harvesters over fortified HQ),
 *   favouring targets whose visible defenders are panicking.
 * - Retreats surviving units back toward base when local engagement odds turn
 *   decisively against the wave OR when at least a third of its own wave panics.
 * - Presses the attack when visible enemy defenders start panicking.
 * - With a `stageDistance` (AI42) a wave attacks in two phases: it `advance`s until its first unit is
 *   that close to the target, forms up around it, and only then goes for the `assault` together. On the
 *   way the fast ones wait whenever the slow ones fall behind. Units that are ready at home meanwhile
 *   follow in groups, and count as part of the wave once they have caught up.
 * - Where a wave was beaten it is remembered for some minutes how strong the enemy was (AI60): the next one goes
 *   there only when it is clearly stronger, and until then to something less well defended.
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
    "food-harvester": 90,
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
    unit: 40,
    builder: 110 // can put up a whole new base
});

const DEFAULT_DEFENSE_RADIUS = 220;
const DEFAULT_MIN_WAVE_SIZE = 4;
const DEFAULT_RETREAT_ODDS_RATIO = 0.5;
const DEFAULT_RETREAT_LOSS_RATIO = 0.5;
const DEFAULT_RETREAT_PANIC_RATIO = 1 / 3;
const DEFAULT_PRESS_ENEMY_PANIC_RATIO = 0.25;
const DEFAULT_PANICKING_DEFENDER_POWER_MULT = 0.35;
const DEFAULT_ROUT_BONUS_PER_DEFENDER = 12;
const DEFAULT_MAX_ROUT_BONUS = 48;
const DEFAULT_RETREAT_ARRIVAL_DIST = 60;
const DEFAULT_REGROUP_COOLDOWN_MS = 4000;
/** So much of the wave has to stand together before it goes in, or the first have waited so long for the rest. */
const FORMED_SHARE = 0.75;
const FORM_UP_MS = 45000;
const LAST_STOP_MS = 120000;
const SHORT_STOP_MS = 8000;
const FORMED_RADIUS_PX = 7 * 48;
/** The first of a marching wave stop when they are this far ahead of the rest. */
const STRUNG_OUT_PX = 14 * 48;
/** What the enemy near the target is believed to have, times this, is enough to go. */
const LAUNCH_ODDS = 1.3;
/** A wave of so many times the smallest size goes whatever the enemy has: waiting longer only helps the other side. */
const LAUNCH_ANYWAY = 2;
/** How long a lost fight is remembered. Until then the strength met there fades to nothing. */
const DEFEAT_MEMORY_MS = 240000;

/** How far a place is from the straight way between two others. */
function distanceToWay(place, from, to) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const along = ((place.x - from.x) * dx + (place.y - from.y) * dy) / Math.max(1, dx * dx + dy * dy);
    const share = Math.min(1, Math.max(0, along));
    return distance(place.x, place.y, from.x + dx * share, from.y + dy * share);
}

function distance(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function unitPower(u) {
    const base = Number(u?.strength);
    if (Number.isFinite(base) && base > 0) return base;
    const hpRatio = u?.maxHealth > 0 ? Math.max(0.25, (u.health ?? u.maxHealth) / u.maxHealth) : 1;
    return hpRatio;
}

function panicShareOf(units) {
    if (!Array.isArray(units) || units.length === 0) return 0;
    let panicking = 0;
    for (let i = 0; i < units.length; i++) {
        if (units[i]?.panicking) panicking++;
    }
    return panicking / units.length;
}

/**
 * Score a single enemy target candidate as a weak point.
 * Higher score = more attractive target (high value, low HP, few steady defenders nearby).
 */
export function scoreTargetCandidate(candidate, {
    enemyDefenders = [],
    rallyPoint = { x: 0, y: 0 },
    defenseRadius = DEFAULT_DEFENSE_RADIUS,
    targetValues = DEFAULT_TARGET_VALUES
} = {}) {
    if (!candidate) return -Infinity;
    const type = candidate.type || candidate.itemId || "unit";
    const certainty = candidate.certainty ?? 1; // fades for a unit that is only remembered
    const baseValue = (Number(candidate.value) || targetValues[type] || targetValues.unit) * certainty;

    // Damaged targets get a bonus to encourage finishing weak structures/units.
    const hpRatio = candidate.maxHealth > 0
        ? Math.max(0, Math.min(1, (candidate.health ?? candidate.maxHealth) / candidate.maxHealth))
        : 1;
    const damageBonus = (1 - hpRatio) * 35;

    // Count total defending strength within defenseRadius of this candidate.
    // Visible panicking defenders hold less weight and grant a rout press bonus.
    let localDefense = 0;
    let panickingDefenders = 0;
    for (const def of enemyDefenders) {
        if (!def) continue;
        if (distance(candidate.x, candidate.y, def.x, def.y) <= defenseRadius) {
            if (def.panicking) {
                localDefense += unitPower(def) * DEFAULT_PANICKING_DEFENDER_POWER_MULT;
                panickingDefenders++;
            } else {
                localDefense += unitPower(def);
            }
        }
    }
    const defensePenalty = localDefense * 32;
    const routBonus = Math.min(DEFAULT_MAX_ROUT_BONUS, panickingDefenders * DEFAULT_ROUT_BONUS_PER_DEFENDER);

    // Gentle distance tie-breaker so equally weak targets prefer the closer one.
    const dist = distance(rallyPoint.x, rallyPoint.y, candidate.x, candidate.y);
    const distancePenalty = Math.min(40, dist * 0.025);

    return baseValue + damageBonus + routBonus - defensePenalty - distancePenalty;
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
        if (
            !best ||
            score > bestScore + 1e-9 ||
            (Math.abs(score - bestScore) <= 1e-9 && String(cand.id) < String(best.id))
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
        retreatPanicRatio = DEFAULT_RETREAT_PANIC_RATIO,
        pressEnemyPanicRatio = DEFAULT_PRESS_ENEMY_PANIC_RATIO,
        retreatArrivalDist = DEFAULT_RETREAT_ARRIVAL_DIST,
        regroupCooldownMs = DEFAULT_REGROUP_COOLDOWN_MS,
        targetValues = DEFAULT_TARGET_VALUES,
        stageDistance = 0
    } = {}) {
        this.minWaveSize = Math.max(1, Math.trunc(Number(minWaveSize) || DEFAULT_MIN_WAVE_SIZE));
        this.sizeShare = 1; // less for a side that is set on attacking (ai/rivals/rivalPlan.js)
        this.defenseRadius = Math.max(40, Number(defenseRadius) || DEFAULT_DEFENSE_RADIUS);
        this.retreatOddsRatio = Math.max(0.05, Math.min(1, Number(retreatOddsRatio) || DEFAULT_RETREAT_ODDS_RATIO));
        this.retreatLossRatio = Math.max(0.1, Math.min(1, Number(retreatLossRatio) || DEFAULT_RETREAT_LOSS_RATIO));
        this.retreatPanicRatio = Math.max(0.05, Math.min(1, Number(retreatPanicRatio) || DEFAULT_RETREAT_PANIC_RATIO));
        this.pressEnemyPanicRatio = Math.max(0.05, Math.min(1, Number(pressEnemyPanicRatio) || DEFAULT_PRESS_ENEMY_PANIC_RATIO));
        this.retreatArrivalDist = Math.max(10, Number(retreatArrivalDist) || DEFAULT_RETREAT_ARRIVAL_DIST);
        this.regroupCooldownMs = Math.max(0, Number(regroupCooldownMs) || 0);
        this.targetValues = targetValues;
        this.stageDistance = Math.max(0, Number(stageDistance) || 0);

        this.phase = "assault"; // or "advance", see above
        this.stage = null; // { x, y, sinceMs, isLast }: where the wave forms up
        this.launchSize = 0;
        this.followers = new Set(); // of the wave, but still on their way to it
        this.state = WAVE_STATES.GATHERING;
        this.waveIds = new Set();
        this.initialWaveStrength = 0;
        this.currentTargetId = null;
        this.lastRetreatMs = -Infinity;
        this.defeats = []; // { x, y, strength, atMs }: where waves were beaten, and by how much
        this.lastFight = null; // { x, y, strength }: the last enemies around the wave
    }

    /** The map grew: everything lies this many pixels further. */
    shiftPosition(dx, dy) {
        if (this.stage) this.stage = { ...this.stage, x: this.stage.x + dx, y: this.stage.y + dy };
        for (const place of [...this.defeats, ...(this.lastFight ? [this.lastFight] : [])]) {
            place.x += dx;
            place.y += dy;
        }
    }

    /** Enough to win against the armed enemies known around the target. */
    _isStrongEnough(units, target, enemyDefenders) {
        if (this.stageDistance === 0 || units.length >= this.minWaveSize * LAUNCH_ANYWAY) return true;
        return units.reduce((sum, unit) => sum + unitPower(unit), 0) >= this._guardsOf(target, enemyDefenders) * LAUNCH_ODDS;
    }

    /** Far stronger than every armed enemy it knows of on the whole map, which may be none: now is the time, before they have built more. */
    _hasUpperHand(core, enemyDefenders) {
        const strengthOf = (list) => list.reduce((sum, unit) => sum + unitPower(unit), 0);
        return core.length * 2 >= this.launchSize && strengthOf(core) >= strengthOf(enemyDefenders) * LAUNCH_ANYWAY;
    }

    _isEasyFight(core, enemyDefenders) {
        const { x, y } = this._centroid(core);
        const near = enemyDefenders.filter((enemy) => distance(x, y, enemy.x, enemy.y) <= this.defenseRadius);
        return near.length > 0 && core.length * 2 >= this.launchSize
            && core.reduce((sum, unit) => sum + unitPower(unit), 0) >= near.reduce((sum, unit) => sum + unitPower(unit), 0) * LAUNCH_ANYWAY;
    }

    /** A wave was beaten here, by all whom it knew of. */
    _rememberDefeat(simTimeMs) {
        if (this.stageDistance > 0 && this.lastFight?.strength > 0) this.defeats.push({ ...this.lastFight, atMs: simTimeMs });
        this.lastFight = null;
    }

    /** The strength that beat a wave near this target or on the way there, less as time goes by. */
    _defeatAt(target, from, simTimeMs) {
        return this.defeats.filter((place) => distanceToWay(place, from, target) <= this.stageDistance)
            .reduce((most, { strength, atMs }) => Math.max(most, strength * (1 - (simTimeMs - atMs) / DEFEAT_MEMORY_MS)), 0);
    }

    /** The best target that these units can take. Without one they wait. */
    _pickLaunch(units, targets, { simTimeMs, enemyDefenders, rallyPoint }) {
        this.defeats = this.defeats.filter(({ atMs }) => simTimeMs - atMs < DEFEAT_MEMORY_MS);
        const strength = units.reduce((sum, unit) => sum + unitPower(unit), 0);
        const within = targets.filter((target) => this._isStrongEnough(units, target, enemyDefenders)
            && strength >= this._defeatAt(target, rallyPoint, simTimeMs) * LAUNCH_ODDS);
        return selectWeakPointTarget(within, { enemyDefenders, rallyPoint, defenseRadius: this.defenseRadius, targetValues: this.targetValues });
    }

    /** The strength of all armed enemies known around the target. */
    _guardsOf(target, enemyDefenders) {
        return enemyDefenders.filter(({ x, y }) => distance(x, y, target.x, target.y) <= this.stageDistance)
            .reduce((sum, unit) => sum + unitPower(unit), 0);
    }

    /** Units that wait at home follow the wave, but not one by one. */
    _reinforce(availableUnits, waveUnits) {
        if (this.stageDistance === 0) return [];
        const fresh = availableUnits.filter(({ id }) => !this.waveIds.has(id));
        if (fresh.length < Math.max(2, Math.ceil(this.minWaveSize / 2))) return [];
        for (const { id } of fresh) {
            this.waveIds.add(id);
            this.followers.add(id);
        }
        // Losses count from the last time the wave grew
        this.initialWaveStrength = [...waveUnits, ...fresh].reduce((sum, unit) => sum + unitPower(unit), 0);
        return fresh;
    }

    /**
     * One step of the advance: march, then form up around whoever got near the target first.
     * Null once the wave stands together or has waited long enough.
     */
    _advance(waveUnits, target, enemyDefenders, simTimeMs) {
        const unitIds = waveUnits.map(({ id }) => id);
        const core = this._core(waveUnits);
        const isFormed = ({ x, y }) => core.filter((unit) => distance(unit.x, unit.y, x, y) <= FORMED_RADIUS_PX).length >= core.length * FORMED_SHARE;
        const waitedMs = this.stage ? simTimeMs - this.stage.sinceMs : 0;
        const nearest = core.reduce((best, unit) => Math.min(best, distance(unit.x, unit.y, target.x, target.y)), Infinity);
        const vanguard = core.filter((unit) => distance(unit.x, unit.y, target.x, target.y) <= nearest + STRUNG_OUT_PX);
        const mayRush = this._hasUpperHand(vanguard, enemyDefenders);
        // Not at once, or a wave on the brink of it would stop and go every second
        if (mayRush && this.stage && !this.stage.isLast && waitedMs >= SHORT_STOP_MS) this.stage = null;
        // Shot at on the last stop by far fewer than itself, a wave goes in as it is
        if (this.stage?.isLast && this._isEasyFight(core, enemyDefenders)) return null;
        if (this.stage && (isFormed(this.stage) || waitedMs >= FORM_UP_MS)) {
            if (!this.stage.isLast) this.stage = null;
            // The last stop before the enemy's base: worth waiting for those behind when the enemy is strong
            else if (this.followers.size === 0 || (waitedMs >= LAST_STOP_MS && core.length * 2 >= waveUnits.length) || waitedMs >= LAST_STOP_MS * 2
                || this._guardsOf(target, enemyDefenders) === 0 // nobody seems to be home
                || mayRush
                || (core.length * 2 >= this.launchSize && this._isStrongEnough(core, target, enemyDefenders))) return null;
        }
        if (!this.stage) {
            const ways = core.map((unit) => ({ unit, way: distance(unit.x, unit.y, target.x, target.y) })).sort((a, b) => a.way - b.way || a.unit.id - b.unit.id);
            const [first] = ways;
            const isLast = Boolean(target.isBuilding) && first.way <= this.stageDistance;
            if (!target.isBuilding && first.way <= this.stageDistance) return null;
            const isStrungOut = !mayRush && ways[Math.ceil(ways.length * FORMED_SHARE) - 1].way - first.way > STRUNG_OUT_PX;
            if (!isLast && !isStrungOut) {
                // Not at the target itself, even when it is in sight: nobody runs in alone
                return { state: this.state, action: "march", target: { id: `march-${target.id}`, x: target.x, y: target.y }, unitIds, command: null };
            }
            this.stage = { x: first.unit.x, y: first.unit.y, sinceMs: simTimeMs, isLast };
        }
        const { x, y } = this.stage;
        return { state: this.state, action: "form-up", target: { id: `stage-${Math.round(x)},${Math.round(y)}`, x, y }, unitIds, command: null };
    }

    /** Too few at the front, but enough with those behind them: back to the nearest of those, and on from there together. */
    _fallBack(waveUnits, from, simTimeMs) {
        const nearest = waveUnits.filter(({ id }) => this.followers.has(id)).reduce((best, unit) => {
            const way = distance(unit.x, unit.y, from.x, from.y);
            return !best || way < best.way ? { x: unit.x, y: unit.y, way } : best;
        }, null);
        const { x, y } = nearest;
        this.followers.clear();
        this.phase = "advance";
        this.stage = { x, y, sinceMs: simTimeMs, isLast: false };
        const unitIds = waveUnits.map(({ id }) => id);
        return {
            state: this.state,
            action: "fall-back",
            target: { id: `stage-${Math.round(x)},${Math.round(y)}`, x, y },
            unitIds,
            command: { type: COMMAND_TYPES.MOVE, payload: { entityIds: unitIds, x, y } }
        };
    }

    /** The wave without those who are still catching up. */
    _core(waveUnits) {
        const core = waveUnits.filter(({ id }) => !this.followers.has(id));
        if (core.length === 0) {
            this.followers.clear();
            return waveUnits;
        }
        const { x, y } = this._centroid(core);
        for (const unit of waveUnits) {
            if (this.followers.has(unit.id) && distance(unit.x, unit.y, x, y) <= STRUNG_OUT_PX) {
                this.followers.delete(unit.id);
                core.push(unit);
            }
        }
        return core;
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
        for (const id of this.followers) if (!this.waveIds.has(id)) this.followers.delete(id);
        const waveUnits = Array.from(this.waveIds).map((id) => unitMap.get(id)).filter(Boolean);

        if (this.state === WAVE_STATES.GATHERING) {
            const ownPanicShare = panicShareOf(availableUnits);
            const steadyEnough = ownPanicShare + 1e-9 < this.retreatPanicRatio;
            const wanted = Math.max(1, Math.round(this.minWaveSize * this.sizeShare));
            // An enemy with a builder and no building yet is worth going for with half as many
            const isUnsettled = this.stageDistance > 0 && enemyTargets.some(({ type }) => type === "builder") && !enemyTargets.some(({ isBuilding }) => isBuilding);
            const mayLaunch =
                availableUnits.length >= (isUnsettled ? Math.ceil(wanted / 2) : wanted) &&
                steadyEnough &&
                simTimeMs - this.lastRetreatMs >= this.regroupCooldownMs &&
                enemyTargets.length > 0;
            const launchBuildings = this.stageDistance > 0 ? enemyTargets.filter(({ isBuilding }) => isBuilding) : [];
            const picked = mayLaunch
                ? this._pickLaunch(availableUnits, launchBuildings.length > 0 ? launchBuildings : enemyTargets, { simTimeMs, enemyDefenders, rallyPoint })
                : null;

            if (!picked) {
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

            this.waveIds = new Set(availableUnits.map((u) => u.id));
            this.launchSize = availableUnits.length;
            this.initialWaveStrength = availableUnits.reduce((sum, u) => sum + unitPower(u), 0);
            this.currentTargetId = picked.target.id;
            this.state = WAVE_STATES.ATTACKING;
            this.stage = null;
            this.lastFight = null;
            this.followers.clear();
            this.phase = this.stageDistance > 0 ? "advance" : "assault";
            if (this.phase === "advance") {
                const step = this._advance(availableUnits, picked.target, enemyDefenders, simTimeMs);
                if (step) return { ...step, launched: true };
                this.phase = "assault";
            }

            const ids = Array.from(this.waveIds);
            return {
                state: this.state,
                action: "attack",
                launched: true,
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
                this._rememberDefeat(simTimeMs);
                this.state = WAVE_STATES.GATHERING;
                this.currentTargetId = null;
                this.initialWaveStrength = 0;
                return { state: this.state, action: "reset", target: null, unitIds: [], command: null };
            }

            waveUnits.push(...this._reinforce(availableUnits, waveUnits));

            const core = this._core(waveUnits);
            const waveCenter = this._centroid(core, rallyPoint);
            const waveStrength = core.reduce((sum, u) => sum + unitPower(u), 0);
            let localEnemyStrength = 0;
            let localEnemyCount = 0;
            let localEnemyPanicking = 0;
            for (const def of enemyDefenders) {
                if (distance(waveCenter.x, waveCenter.y, def.x, def.y) <= this.defenseRadius) {
                    localEnemyCount++;
                    if (def.panicking) {
                        localEnemyPanicking++;
                        localEnemyStrength += unitPower(def) * DEFAULT_PANICKING_DEFENDER_POWER_MULT;
                    } else {
                        localEnemyStrength += unitPower(def);
                    }
                }
            }
            if (localEnemyStrength > 0) this.lastFight = { x: waveCenter.x, y: waveCenter.y, strength: localEnemyStrength };
            // A few shaken crews don't turn back a wave that is far stronger than what it faces
            const isFarStronger = this.stageDistance > 0 && localEnemyStrength > 0 && waveStrength > localEnemyStrength * LAUNCH_ANYWAY;
            const ownWaveBroken = !isFarStronger && panicShareOf(core) + 1e-9 >= this.retreatPanicRatio;
            const visibleEnemyPanicShare = localEnemyCount > 0 ? localEnemyPanicking / localEnemyCount : 0;
            const enemyRouting = localEnemyCount > 0 && visibleEnemyPanicShare + 1e-9 >= this.pressEnemyPanicRatio;
            // Beside a building a few seconds more bring it down: worth staying for
            const aim = this.phase === "assault" && this.stageDistance > 0 ? enemyTargets.find(({ id }) => id === this.currentTargetId) : null;
            const isAtBuilding = Boolean(aim?.isBuilding) && distance(waveCenter.x, waveCenter.y, aim.x, aim.y) <= this.defenseRadius;
            const effectiveRetreatOddsRatio = (enemyRouting || isAtBuilding) && !ownWaveBroken
                ? this.retreatOddsRatio * 0.5
                : this.retreatOddsRatio;

            const total = waveUnits.reduce((sum, u) => sum + unitPower(u), 0);
            const heavyCasualties = this.initialWaveStrength > 0
                && (1 - total / this.initialWaveStrength) >= this.retreatLossRatio;
            const outnumbered = localEnemyStrength > 0
                && (waveStrength / localEnemyStrength) < effectiveRetreatOddsRatio;

            const isLosing = outnumbered || (heavyCasualties && !enemyRouting && !isAtBuilding && localEnemyStrength > waveStrength);
            if ((isLosing || (ownWaveBroken && this.stageDistance > 0)) && core.length < waveUnits.length && total >= localEnemyStrength) {
                return this._fallBack(waveUnits, waveCenter, simTimeMs);
            }

            if (ownWaveBroken || isLosing) {
                this._rememberDefeat(simTimeMs);
                this.state = WAVE_STATES.RETREATING;
                this.currentTargetId = null;
                this.lastRetreatMs = simTimeMs;
                const ids = waveUnits.map((u) => u.id);
                return {
                    state: this.state,
                    action: "retreat",
                    reason: ownWaveBroken ? "panic" : "odds",
                    target: null,
                    unitIds: ids,
                    command: {
                        type: COMMAND_TYPES.MOVE,
                        payload: { entityIds: ids, x: retreatPoint.x, y: retreatPoint.y }
                    }
                };
            }

            // Re-target cleanly if the previous weak point was destroyed, or for a building once one is known.
            let target = enemyTargets.find((t) => t.id === this.currentTargetId) || null;
            const buildings = this.stageDistance > 0 ? enemyTargets.filter(({ isBuilding }) => isBuilding) : [];
            if (target && !target.isBuilding && buildings.length > 0) {
                target = selectWeakPointTarget(buildings, {
                    enemyDefenders, rallyPoint: waveCenter, defenseRadius: this.defenseRadius, targetValues: this.targetValues
                }).target;
                this.currentTargetId = target.id;
            }
            if (this.phase === "advance" && target) {
                const step = this._advance(waveUnits, target, enemyDefenders, simTimeMs);
                if (step) return step;
                this.phase = "assault";
                target = null; // from here another one may be the weak point
            }
            if (!target && enemyTargets.length > 0) {
                const picked = selectWeakPointTarget(buildings.length > 0 ? buildings : enemyTargets, {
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

        // RETREATING: wait until survivors reach retreatPoint and recover from panic.
        const stragglerIds = waveUnits
            .filter((u) => distance(u.x, u.y, retreatPoint.x, retreatPoint.y) > this.retreatArrivalDist)
            .map((u) => u.id);
        const stillShaken = panicShareOf(waveUnits) + 1e-9 >= this.retreatPanicRatio;
        if (waveUnits.length === 0 || (stragglerIds.length === 0 && !stillShaken)) {
            this.state = WAVE_STATES.GATHERING;
            this.waveIds.clear();
            this.initialWaveStrength = 0;
            this.currentTargetId = null;
            return { state: this.state, action: "regrouped", target: null, unitIds: waveUnits.map(({ id }) => id), command: null };
        }

        return {
            state: this.state,
            action: "retreating",
            target: null,
            unitIds: waveUnits.map((u) => u.id),
            command: stragglerIds.length > 0
                ? { type: COMMAND_TYPES.MOVE, payload: { entityIds: stragglerIds, x: retreatPoint.x, y: retreatPoint.y } }
                : null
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
