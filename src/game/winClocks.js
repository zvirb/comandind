/**
 * Shared multi-win clock registry (GM04, Q79):
 * Optional ticked win conditions plug into one deterministic clock manager
 * supporting `pause`, `reset`, and `rollback` break modes, start/half/last-minute
 * warnings, shared ally team holder keys, earliest-start tie-breaking, and
 * full save/replay serialization.
 *
 * Pure logic: no DOM or PixiJS imports.
 */

export const CLOCK_BREAK_MODES = Object.freeze({
    PAUSE: "pause",
    RESET: "reset",
    ROLLBACK: "rollback"
});

const LAST_MINUTE_MS = 60_000;
const FIVE_MINUTES_MS = 5 * LAST_MINUTE_MS;

/**
 * Optional ticked win conditions alongside the base 3-way destruction choice.
 * All start unticked in normal skirmish (`Across the water` can opt in `far-shore`).
 */
export const EXTRA_WIN_CONDITIONS = Object.freeze([
    Object.freeze({
        id: "towns",
        label: "Win the towns",
        durationMs: 20 * 60_000,
        breakMode: CLOCK_BREAK_MODES.ROLLBACK,
        ownerOnly: null,
        stopHint: "Stop its food and power on the way, or do better for the towns."
    }),
    Object.freeze({
        id: "cure",
        label: "Find the cure",
        durationMs: null, // four steps instead of a clock (winByTheCure.js)
        breakMode: null,
        ownerOnly: null,
        stopHint: "Be faster, attack a trial, steal the notes or block the goods trucks."
    }),
    Object.freeze({
        id: "far-shore",
        label: "Hold the far shore",
        durationMs: 15 * 60_000,
        breakMode: CLOCK_BREAK_MODES.PAUSE,
        ownerOnly: null,
        stopHint: "Cut the supply route or destroy the rival headquarters on your shore."
    }),
    Object.freeze({
        id: "control-points",
        label: "Control points",
        durationMs: 10 * 60_000,
        breakMode: CLOCK_BREAK_MODES.ROLLBACK,
        ownerOnly: null,
        stopHint: "Capture or contest a majority of control points."
    }),
    Object.freeze({
        id: "economic",
        label: "Economic dominance",
        durationMs: 5 * 60_000,
        breakMode: CLOCK_BREAK_MODES.RESET,
        ownerOnly: null,
        stopHint: "Stop the leader's stockpile from staying above the target."
    }),
    Object.freeze({
        id: "beacon",
        label: "Signal beacon",
        durationMs: 10 * 60_000,
        breakMode: CLOCK_BREAK_MODES.RESET,
        ownerOnly: null,
        stopHint: "Destroy or disable the signal beacon."
    }),
    Object.freeze({
        id: "monument",
        label: "Monument hold",
        durationMs: 12 * 60_000,
        breakMode: CLOCK_BREAK_MODES.PAUSE,
        ownerOnly: null,
        stopHint: "Neutralize the monument."
    })
]);

/** The ones a match can be won by today. The setup offers these. */
export const PLAYABLE_WIN_WAYS = Object.freeze(["towns", "cure"]);

/** Normalize an array of optional extra win condition ids. */
export function normalizeExtraWinConditions(list) {
    if (!Array.isArray(list)) return [];
    const valid = new Set(EXTRA_WIN_CONDITIONS.map((entry) => entry.id));
    return [...new Set(list.filter((id) => typeof id === "string" && valid.has(id)))];
}

function clockKey(conditionId, holderKey) {
    return `${conditionId}::${holderKey}`;
}

/**
 * Deterministic manager for one or more concurrent win clocks.
 */
export class WinClockManager {
    constructor(definitions = []) {
        this.definitions = new Map();
        this.clocks = new Map();
        for (const def of definitions) this.register(def);
    }

    register({
        id,
        label = id,
        durationMs,
        breakMode = CLOCK_BREAK_MODES.PAUSE,
        rollbackRate = 1,
        ownerOnly = null,
        stopHint = ""
    }) {
        if (!id || !Number.isFinite(durationMs) || durationMs <= 0) {
            throw new Error(`Invalid win clock definition: ${String(id)}`);
        }
        const validBreak = Object.values(CLOCK_BREAK_MODES).includes(breakMode)
            ? breakMode
            : CLOCK_BREAK_MODES.PAUSE;
        this.definitions.set(id, {
            id,
            label,
            durationMs,
            breakMode: validBreak,
            rollbackRate: Math.max(0, Number(rollbackRate) || 1),
            ownerOnly,
            stopHint
        });
    }

    _ensureClock(conditionId, holderKey) {
        const key = clockKey(conditionId, holderKey);
        if (!this.clocks.has(key)) {
            this.clocks.set(key, {
                conditionId,
                holderKey,
                elapsedMs: 0,
                startedAtMs: null,
                paused: false,
                warnedStart: false,
                warnedHalf: false,
                warnedFiveMinutes: false,
                warnedLastMinute: false
            });
        }
        return this.clocks.get(key);
    }

    /**
     * Advance all registered clocks by `deltaMs` given `evaluations` shaped as
     * `{ [conditionId]: { [holderKey]: boolean } }` where `holderKey` is a
     * side or team key (allies share a win).
     */
    step(matchTimeMs, deltaMs, evaluations = {}) {
        const dt = Math.max(0, Number(deltaMs) || 0);
        const warnings = [];
        const candidates = [];

        // Consider both active evaluations and already-running clocks.
        const activePairs = new Set();
        for (const [conditionId, def] of this.definitions.entries()) {
            const evalMap = evaluations?.[conditionId] || {};
            for (const holderKey of Object.keys(evalMap)) {
                activePairs.add(clockKey(conditionId, holderKey));
                if (evalMap[holderKey]) this._ensureClock(conditionId, holderKey);
            }
            for (const state of this.clocks.values()) {
                if (state.conditionId === conditionId) {
                    activePairs.add(clockKey(conditionId, state.holderKey));
                }
            }
            void def;
        }

        for (const key of activePairs) {
            const state = this.clocks.get(key);
            if (!state) continue;
            const def = this.definitions.get(state.conditionId);
            if (!def) continue;

            const holding = Boolean(evaluations?.[state.conditionId]?.[state.holderKey]);
            if (holding) {
                if (state.startedAtMs === null) state.startedAtMs = matchTimeMs;
                state.paused = false;
                state.elapsedMs = Math.min(def.durationMs, state.elapsedMs + dt);

                if (!state.warnedStart) {
                    state.warnedStart = true;
                    warnings.push({
                        kind: "start",
                        conditionId: state.conditionId,
                        holderKey: state.holderKey,
                        remainingMs: Math.max(0, def.durationMs - state.elapsedMs)
                    });
                }
                if (!state.warnedHalf && state.elapsedMs >= def.durationMs / 2) {
                    state.warnedHalf = true;
                    warnings.push({
                        kind: "half",
                        conditionId: state.conditionId,
                        holderKey: state.holderKey,
                        remainingMs: Math.max(0, def.durationMs - state.elapsedMs)
                    });
                }
                const remaining = Math.max(0, def.durationMs - state.elapsedMs);
                if (!state.warnedFiveMinutes && remaining <= FIVE_MINUTES_MS && def.durationMs > 2 * FIVE_MINUTES_MS) {
                    state.warnedFiveMinutes = true;
                    warnings.push({ kind: "five-minutes", conditionId: state.conditionId, holderKey: state.holderKey, remainingMs: remaining });
                }
                if (!state.warnedLastMinute && remaining <= LAST_MINUTE_MS) {
                    state.warnedLastMinute = true;
                    warnings.push({
                        kind: "last-minute",
                        conditionId: state.conditionId,
                        holderKey: state.holderKey,
                        remainingMs: remaining
                    });
                }
                if (state.elapsedMs >= def.durationMs) {
                    candidates.push({
                        conditionId: state.conditionId,
                        holderKey: state.holderKey,
                        startedAtMs: state.startedAtMs ?? matchTimeMs
                    });
                }
            } else if (def.breakMode === CLOCK_BREAK_MODES.PAUSE) {
                state.paused = state.elapsedMs > 0;
            } else if (def.breakMode === CLOCK_BREAK_MODES.RESET) {
                state.elapsedMs = 0;
                state.startedAtMs = null;
                state.paused = false;
                state.warnedStart = false;
                state.warnedHalf = false;
                state.warnedFiveMinutes = false;
                state.warnedLastMinute = false;
            } else if (def.breakMode === CLOCK_BREAK_MODES.ROLLBACK) {
                state.elapsedMs = Math.max(0, state.elapsedMs - dt * def.rollbackRate);
                state.paused = false;
                if (state.elapsedMs <= 0) {
                    state.startedAtMs = null;
                    state.warnedStart = false;
                    state.warnedHalf = false;
                    state.warnedFiveMinutes = false;
                    state.warnedLastMinute = false;
                }
            }
        }

        // Tie rule: earliest start wins; deterministic lexical tie-break if identical.
        candidates.sort((a, b) => (
            a.startedAtMs - b.startedAtMs
            || a.conditionId.localeCompare(b.conditionId)
            || a.holderKey.localeCompare(b.holderKey)
        ));

        return {
            won: candidates[0] || null,
            warnings,
            clocks: this.getVisibleClocks()
        };
    }

    /** Return every active or paused clock with remaining time and stop hint. */
    getVisibleClocks() {
        const list = [];
        for (const state of this.clocks.values()) {
            if (state.elapsedMs <= 0 && state.startedAtMs === null) continue;
            const def = this.definitions.get(state.conditionId);
            if (!def) continue;
            list.push({
                conditionId: state.conditionId,
                label: def.label,
                holderKey: state.holderKey,
                elapsedMs: state.elapsedMs,
                durationMs: def.durationMs,
                remainingMs: Math.max(0, def.durationMs - state.elapsedMs),
                paused: Boolean(state.paused),
                stopHint: def.stopHint,
                ownerOnly: def.ownerOnly
            });
        }
        return list.sort((a, b) => (
            a.remainingMs - b.remainingMs
            || a.conditionId.localeCompare(b.conditionId)
            || a.holderKey.localeCompare(b.holderKey)
        ));
    }

    toJSON() {
        return {
            clocks: [...this.clocks.values()]
                .filter((c) => c.elapsedMs > 0 || c.startedAtMs !== null)
                .map((c) => ({ ...c }))
        };
    }

    static fromJSON(data = {}, definitions = []) {
        const mgr = new WinClockManager(definitions);
        for (const entry of data?.clocks || []) {
            if (!entry?.conditionId || !entry?.holderKey) continue;
            mgr.clocks.set(clockKey(entry.conditionId, entry.holderKey), {
                conditionId: entry.conditionId,
                holderKey: entry.holderKey,
                elapsedMs: Math.max(0, Number(entry.elapsedMs) || 0),
                startedAtMs: entry.startedAtMs ?? null,
                paused: Boolean(entry.paused),
                warnedStart: Boolean(entry.warnedStart),
                warnedHalf: Boolean(entry.warnedHalf),
                warnedFiveMinutes: Boolean(entry.warnedFiveMinutes),
                warnedLastMinute: Boolean(entry.warnedLastMinute)
            });
        }
        return mgr;
    }
}

export function createWinClockRegistry(definitions = EXTRA_WIN_CONDITIONS.filter(({ durationMs }) => durationMs)) {
    return new WinClockManager(definitions);
}
