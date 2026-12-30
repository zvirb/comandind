/**
 * Friendly towns: repair gangs (GM15).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Villagers mend cut rails, pipes, and power lines near a friendly town one
 * break at a time, slower than an engineer, taking materials from the owner's
 * nearest base. They shelter at home while enemies are near or shots fall, and
 * mend only the lines of a side the town trusts.
 */

export const REPAIR_GANG_RULES = Object.freeze({
    reachTiles: 12,
    enemyHoldRadiusTiles: 10,
    friendlyTrustMin: 50,
    engineerRatePerSec: 24,
    gangRatePerSec: 12, // 0.5x engineer speed
    materialCostPerBreak: 10,
    supportedKinds: Object.freeze(["rail", "pipe", "power-line"])
});

function dist(ax, ay, bx, by) {
    return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

/** True if `side` is trusted by `town` (and not marked hostile). */
export function isTrustedForRepairs(town, side, rules = REPAIR_GANG_RULES) {
    if (!town || !side || side === "neutral") return false;
    if (Array.isArray(town.hostileSides) && town.hostileSides.includes(side)) return false;
    const trust = Number(town.trust?.[side]);
    return Number.isFinite(trust) && trust >= (rules?.friendlyTrustMin ?? REPAIR_GANG_RULES.friendlyTrustMin);
}

/** Create deterministic repair-gang state for one town. */
export function createRepairGangState({
    townId = "town-1",
    x = 0,
    y = 0,
    reachTiles = REPAIR_GANG_RULES.reachTiles,
    trust = { factionA: 70 },
    hostileSides = []
} = {}) {
    return {
        townId: String(townId),
        x: Number(x) || 0,
        y: Number(y) || 0,
        reachTiles: Number(reachTiles) || REPAIR_GANG_RULES.reachTiles,
        trust: { ...trust },
        hostileSides: [...hostileSides],
        state: "idle", // idle | working | sheltered | waiting-materials
        activeBreakId: null,
        repairedCount: 0,
        events: []
    };
}

function findNearestBaseWithMaterials(bases = [], ownerSide, x, y, cost) {
    const candidates = bases
        .filter((b) => b && b.ownerSide === ownerSide && (Number(b.materials) || 0) >= cost)
        .sort((a, b) => {
            const da = dist(x, y, a.x, a.y);
            const db = dist(x, y, b.x, b.y);
            if (da !== db) return da - db;
            return String(a.id || "").localeCompare(String(b.id || ""));
        });
    return candidates[0] || null;
}

/**
 * Step a town's repair gang for `dtSec`. Mends one cut rail, pipe, or power-line
 * break at a time within reach if trusted, safe, and supplied with materials.
 */
export function stepRepairGang(state, {
    breaks = [],
    bases = [],
    enemies = [],
    shotsFalling = false,
    dtSec = 1,
    rules = REPAIR_GANG_RULES
} = {}) {
    const r = rules || REPAIR_GANG_RULES;
    const dt = Math.max(0, Number(dtSec) || 0);

    // Stay home while enemies are near or shots fall.
    const enemyNear = enemies.some((e) => e && dist(state.x, state.y, e.x, e.y) <= r.enemyHoldRadiusTiles);
    if (shotsFalling || enemyNear) {
        state.state = "sheltered";
        state.activeBreakId = null;
        return { state: state.state, activeBreakId: null, repairedNow: false };
    }

    // Pick eligible breaks (supported kind, within reach, trusted owner, not yet repaired).
    const eligible = breaks
        .filter((b) => b
            && !b.repaired
            && r.supportedKinds.includes(b.kind)
            && isTrustedForRepairs(state, b.ownerSide, r)
            && dist(state.x, state.y, b.x, b.y) <= state.reachTiles)
        .sort((a, b) => {
            // Keep working on the current break if still eligible.
            if (a.id === state.activeBreakId) return -1;
            if (b.id === state.activeBreakId) return 1;
            const da = dist(state.x, state.y, a.x, a.y);
            const db = dist(state.x, state.y, b.x, b.y);
            if (da !== db) return da - db;
            return String(a.id || "").localeCompare(String(b.id || ""));
        });

    if (eligible.length === 0) {
        state.state = "idle";
        state.activeBreakId = null;
        return { state: state.state, activeBreakId: null, repairedNow: false };
    }

    const target = eligible[0];
    const cost = Math.max(0, Number(target.materialCost ?? r.materialCostPerBreak));

    // Reserve materials from the owner's nearest base once work begins on this break.
    if (!target.materialsReserved) {
        const base = findNearestBaseWithMaterials(bases, target.ownerSide, target.x, target.y, cost);
        if (!base) {
            state.state = "waiting-materials";
            state.activeBreakId = target.id;
            return { state: state.state, activeBreakId: target.id, repairedNow: false, missingMaterials: true };
        }
        base.materials = (Number(base.materials) || 0) - cost;
        target.materialsReserved = true;
        target.materialSourceBaseId = base.id;
        state.events.push({ type: "materials-drawn", breakId: target.id, baseId: base.id, amount: cost });
    }

    state.state = "working";
    state.activeBreakId = target.id;
    target.progress = Math.min(100, (Number(target.progress) || 0) + r.gangRatePerSec * dt);

    let repairedNow = false;
    if (target.progress >= 100) {
        target.repaired = true;
        state.repairedCount++;
        state.activeBreakId = null;
        state.state = "idle";
        repairedNow = true;
        state.events.push({ type: "repaired", breakId: target.id, kind: target.kind, ownerSide: target.ownerSide });
    }

    return { state: state.state, activeBreakId: state.activeBreakId, repairedNow };
}

export function serializeTownRepairGangs(state, breaks = [], bases = []) {
    return JSON.parse(JSON.stringify({ state, breaks, bases }));
}

export function deserializeTownRepairGangs(data) {
    return JSON.parse(JSON.stringify(data));
}
