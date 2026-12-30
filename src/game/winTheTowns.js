/**
 * Win the towns victory rules (GM06 / GM27 / Q79).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Implements the exact 2–8 player table from `docs/gameplay/ways-to-win.md`:
 * - 2 sides: 3 of 5 towns
 * - 3–4 sides: 4 of 7 towns
 * - 5–6 sides: 4 of 9 towns
 * - 7–8 sides: 5 of 11 towns
 * - Always at least 2 more towns than the next side or alliance.
 * - Alliances sum their towns; losing the majority runs the 20-minute clock
 *   backwards at the same speed it ran forward.
 */

export const WIN_THE_TOWNS_RULES = Object.freeze({
    holdDurationSec: 1200, // 20 minutes
    leadMargin: 2,
    joinTrustThreshold: 60,
    driftRatePerSec: 1, // trust loss/sec when a joined town is hungry or dark
    leaveTrustThreshold: 40
});

/** Exact town count & victory threshold for starting side count (2..8). */
export function getTownVictoryThresholds(startingSideCount = 2) {
    const n = Math.max(2, Math.min(8, Math.trunc(Number(startingSideCount) || 2)));
    if (n <= 2) return { townsOnMap: 5, townsNeeded: 3, leadMargin: WIN_THE_TOWNS_RULES.leadMargin };
    if (n <= 4) return { townsOnMap: 7, townsNeeded: 4, leadMargin: WIN_THE_TOWNS_RULES.leadMargin };
    if (n <= 6) return { townsOnMap: 9, townsNeeded: 4, leadMargin: WIN_THE_TOWNS_RULES.leadMargin };
    return { townsOnMap: 11, townsNeeded: 5, leadMargin: WIN_THE_TOWNS_RULES.leadMargin };
}

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function allianceKeyOf(side, alliances = {}) {
    if (!side || side === "neutral") return null;
    if (alliances && alliances[side]) return String(alliances[side]);
    return String(side);
}

/** Create deterministic Win-the-towns state. */
export function createWinTheTownsState({
    startingSideCount = 2,
    towns = [],
    alliances = {},
    rules = WIN_THE_TOWNS_RULES
} = {}) {
    const r = rules || WIN_THE_TOWNS_RULES;
    const thresholds = getTownVictoryThresholds(startingSideCount);
    return {
        startingSideCount: Math.max(2, Math.min(8, Math.trunc(Number(startingSideCount) || 2))),
        thresholds,
        holdDurationSec: r.holdDurationSec,
        alliances: { ...alliances },
        towns: towns.map((t, idx) => ({
            id: String(t.id || `town-${idx + 1}`),
            ownerSide: t.ownerSide || null,
            flagSide: t.ownerSide || null,
            hungry: Boolean(t.hungry),
            dark: Boolean(t.dark),
            trust: t.trust ? { ...t.trust } : {}
        })),
        leadingGroup: null,
        clockSec: 0,
        winnerGroup: null,
        announced: {
            start: false,
            half: false,
            fiveMinLeft: false,
            oneMinLeft: false,
            victory: false
        },
        events: []
    };
}

/** Update which side/flag each town belongs to based on trust, food, and light. */
export function updateTownAllegiances(state, dtSec = 1, rules = WIN_THE_TOWNS_RULES) {
    const r = rules || WIN_THE_TOWNS_RULES;
    const dt = Math.max(0, Number(dtSec) || 0);

    for (let i = 0; i < state.towns.length; i++) {
        const town = state.towns[i];
        const supplied = !town.hungry && !town.dark;

        if (!supplied && town.ownerSide) {
            // Hungry or dark town drifts back toward neutral (e.g. stopped train).
            const cur = Number(town.trust[town.ownerSide]) || 0;
            const next = clamp(cur - r.driftRatePerSec * dt, 0, 100);
            town.trust[town.ownerSide] = next;
            if (next < r.leaveTrustThreshold) {
                state.events.push({ type: "town-lost", townId: town.id, previousSide: town.ownerSide });
                town.ownerSide = null;
                town.flagSide = null;
            }
            continue;
        }

        if (supplied) {
            let bestSide = null;
            let bestTrust = -1;
            const sides = Object.keys(town.trust).sort();
            for (let j = 0; j < sides.length; j++) {
                const s = sides[j];
                if (s === "neutral") continue;
                const val = Number(town.trust[s]) || 0;
                if (val > bestTrust) {
                    bestTrust = val;
                    bestSide = s;
                }
            }
            if (bestSide && bestTrust >= r.joinTrustThreshold && town.ownerSide !== bestSide) {
                town.ownerSide = bestSide;
                town.flagSide = bestSide;
                state.events.push({ type: "town-joined", townId: town.id, side: bestSide });
            }
        }
    }
}

/** Count owned towns per side or alliance group. */
export function countTownsByGroup(state) {
    const counts = {};
    for (let i = 0; i < state.towns.length; i++) {
        const town = state.towns[i];
        if (!town.ownerSide || town.hungry || town.dark) continue;
        const g = allianceKeyOf(town.ownerSide, state.alliances);
        if (!g) continue;
        counts[g] = (counts[g] || 0) + 1;
    }
    return counts;
}

/** Determine which group (if any) currently satisfies the Win-the-towns majority. */
export function findQualifyingMajority(state) {
    const counts = countTownsByGroup(state);
    const ranked = Object.entries(counts)
        .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    if (ranked.length === 0) return null;

    const [topGroup, topCount] = ranked[0];
    const runnerUpCount = ranked.length > 1 ? ranked[1][1] : 0;
    const { townsNeeded, leadMargin } = state.thresholds;

    if (topCount >= townsNeeded && topCount - runnerUpCount >= leadMargin) {
        return { group: topGroup, count: topCount, runnerUpCount };
    }
    return null;
}

/** Advance one deterministic tick of the Win-the-towns victory clock. */
export function stepWinTheTowns(state, dtSec = 1, rules = WIN_THE_TOWNS_RULES) {
    if (!state || state.winnerGroup) return state;
    const dt = Math.max(0, Number(dtSec) || 0);

    updateTownAllegiances(state, dt, rules);
    const majority = findQualifyingMajority(state);

    if (majority) {
        if (state.leadingGroup === majority.group || state.clockSec === 0) {
            state.leadingGroup = majority.group;
            state.clockSec = clamp(state.clockSec + dt, 0, state.holdDurationSec);
        } else {
            // Different group took over before the old clock unwound to zero.
            state.clockSec = Math.max(0, state.clockSec - dt);
            if (state.clockSec === 0) state.leadingGroup = majority.group;
        }
    } else if (state.clockSec > 0) {
        // Losing the majority runs the clock back at the same speed it ran forward.
        state.clockSec = Math.max(0, state.clockSec - dt);
        if (state.clockSec === 0) state.leadingGroup = null;
    }

    const remaining = state.holdDurationSec - state.clockSec;
    if (state.clockSec > 0 && !state.announced.start) {
        state.announced.start = true;
        state.events.push({ type: "announce", milestone: "start", group: state.leadingGroup });
    }
    if (state.clockSec >= state.holdDurationSec / 2 && !state.announced.half) {
        state.announced.half = true;
        state.events.push({ type: "announce", milestone: "half", group: state.leadingGroup });
    }
    if (remaining <= 300 && state.clockSec > 0 && !state.announced.fiveMinLeft) {
        state.announced.fiveMinLeft = true;
        state.events.push({ type: "announce", milestone: "5-min-left", group: state.leadingGroup });
    }
    if (remaining <= 60 && state.clockSec > 0 && !state.announced.oneMinLeft) {
        state.announced.oneMinLeft = true;
        state.events.push({ type: "announce", milestone: "1-min-left", group: state.leadingGroup });
    }
    if (state.clockSec >= state.holdDurationSec && state.leadingGroup) {
        state.winnerGroup = state.leadingGroup;
        state.announced.victory = true;
        state.events.push({ type: "victory", winnerGroup: state.winnerGroup });
    }

    return state;
}

/** Run a short headless supply-victory match and return the completed state. */
export function runSupplyOnlyHeadlessMatch({ startingSideCount = 2, stepSec = 10 } = {}) {
    const { townsOnMap } = getTownVictoryThresholds(startingSideCount);
    const towns = Array.from({ length: townsOnMap }, (_, i) => ({
        id: `town-${i + 1}`,
        hungry: false,
        dark: false,
        trust: { factionA: i < 3 ? 75 : 20, factionB: 10 }
    }));
    const state = createWinTheTownsState({ startingSideCount, towns });
    for (let t = 0; t <= 1300 && !state.winnerGroup; t += stepSec) {
        stepWinTheTowns(state, stepSec);
    }
    return state;
}

export function serializeWinTheTowns(state) {
    return JSON.parse(JSON.stringify(state));
}

export function deserializeWinTheTowns(data) {
    return JSON.parse(JSON.stringify(data));
}

export function hashWinTheTowns(state) {
    const payload = JSON.stringify(serializeWinTheTowns(state));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
