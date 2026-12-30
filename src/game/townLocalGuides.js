/**
 * Friendly towns: local guides (GM14).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Towns near a mountain ridge receive one hidden footpath (`width: 1` tile)
 * across the ridge for soldiers only (never vehicles, never the sole route,
 * equal count per player start). Keeps one shared map grid plus an O(1)
 * per-side list of known paths so 512x512 pathfinding speed is unchanged.
 */

export const LOCAL_GUIDE_RULES = Object.freeze({
    pathWidthTiles: 1,
    friendlyTrustMin: 50,
    maxRidgeDistanceTiles: 18,
    allowedUnitClasses: Object.freeze(["infantry", "soldier"])
});

function dist(ax, ay, bx, by) {
    return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

function deterministicHash(seed, index) {
    let h = (Math.imul(Math.trunc(Number(seed) || 0) ^ (index + 1), 2654435761)) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    return h;
}

/**
 * Generate hidden 1-tile ridge footpaths for towns near ridges, ensuring equal
 * path counts per start position across any seed.
 */
export function generateGuideFootpaths({ starts = [], towns = [], ridges = [] } = {}, seed = 1) {
    const paths = [];
    const perStartCounts = {};
    for (let i = 0; i < starts.length; i++) {
        perStartCounts[starts[i].side] = 0;
    }

    // Match each start with the nearest ridge-adjacent town so every start gets
    // the same number of footpaths (at least one when ridges exist).
    const baseQuota = ridges.length > 0 && starts.length > 0
        ? Math.max(1, Math.min(...starts.map((s) => {
            const near = towns.filter((t) => ridges.some((r) => dist(t.x, t.y, r.x, r.y) <= LOCAL_GUIDE_RULES.maxRidgeDistanceTiles)
                && (!t.nearStartSide || t.nearStartSide === s.side));
            return Math.max(1, near.length);
        })))
        : 0;

    if (starts.length === 0) {
        // Fallback: one footpath per town near a ridge.
        for (let i = 0; i < towns.length; i++) {
            const t = towns[i];
            const ridge = ridges.find((r) => dist(t.x, t.y, r.x, r.y) <= LOCAL_GUIDE_RULES.maxRidgeDistanceTiles);
            if (!ridge) continue;
            const jitter = (deterministicHash(seed, i) % 3) - 1;
            paths.push({
                id: `guide-${t.id || i + 1}`,
                townId: String(t.id || `town-${i + 1}`),
                widthTiles: LOCAL_GUIDE_RULES.pathWidthTiles,
                soldiersOnly: true,
                soleRoute: false,
                startTile: { x: t.x, y: t.y },
                endTile: { x: ridge.exitX ?? (ridge.x + 6 + jitter), y: ridge.exitY ?? (ridge.y + jitter) }
            });
        }
        return { paths, perStartCounts };
    }

    for (let s = 0; s < starts.length; s++) {
        const start = starts[s];
        const candidates = towns
            .filter((t) => t.nearStartSide === start.side || !t.nearStartSide)
            .sort((a, b) => dist(start.x, start.y, a.x, a.y) - dist(start.x, start.y, b.x, b.y));

        for (let q = 0; q < baseQuota; q++) {
            const t = candidates[q % Math.max(1, candidates.length)] || start;
            const ridge = ridges[s % ridges.length] || { x: start.x + 8, y: start.y, exitX: start.x + 14, exitY: start.y };
            const jitter = (deterministicHash(seed, s * 17 + q) % 3) - 1;
            paths.push({
                id: `guide-${start.side}-${q + 1}`,
                townId: String(t.id || `${start.side}-town-${q + 1}`),
                assignedStartSide: start.side,
                widthTiles: LOCAL_GUIDE_RULES.pathWidthTiles,
                soldiersOnly: true,
                soleRoute: false,
                startTile: { x: t.x, y: t.y },
                endTile: { x: ridge.exitX ?? (ridge.x + 6 + jitter), y: ridge.exitY ?? (ridge.y + jitter) }
            });
            perStartCounts[start.side] = (perStartCounts[start.side] || 0) + 1;
        }
    }

    return { paths, perStartCounts };
}

/** Create deterministic shared-grid local-guide visibility & transit state. */
export function createLocalGuidesState({ paths = [] } = {}) {
    const pathMap = {};
    for (let i = 0; i < paths.length; i++) {
        const p = paths[i];
        pathMap[p.id] = {
            ...p,
            inTransitUnitIds: [],
            trustedSides: []
        };
    }
    return {
        paths: pathMap,
        knownPathsBySide: {}, // side -> { [pathId]: true } (O(1) lookup)
        discoveredByObservation: {} // side -> { [pathId]: true }
    };
}

/** Grant guide access to `side` when a town trusts it. */
export function grantGuideTrust(state, townId, side) {
    for (const p of Object.values(state.paths)) {
        if (p.townId !== townId) continue;
        if (!p.trustedSides.includes(side)) p.trustedSides.push(side);
        if (!state.knownPathsBySide[side]) state.knownPathsBySide[side] = {};
        state.knownPathsBySide[side][p.id] = true;
    }
    return state;
}

/** Revoke guide access when trust is lost (units already in transit finish to the end). */
export function revokeGuideTrust(state, townId, side) {
    for (const p of Object.values(state.paths)) {
        if (p.townId !== townId) continue;
        p.trustedSides = p.trustedSides.filter((s) => s !== side);
        if (state.knownPathsBySide[side] && !state.discoveredByObservation[side]?.[p.id]) {
            delete state.knownPathsBySide[side][p.id];
        }
    }
    return state;
}

/** Record a rival observing someone use the path — permanently reveals it to them. */
export function observeUnitOnGuidePath(state, observerSide, pathId) {
    if (!state.paths[pathId] || !observerSide) return false;
    if (!state.discoveredByObservation[observerSide]) state.discoveredByObservation[observerSide] = {};
    if (!state.knownPathsBySide[observerSide]) state.knownPathsBySide[observerSide] = {};
    state.discoveredByObservation[observerSide][pathId] = true;
    state.knownPathsBySide[observerSide][pathId] = true;
    return true;
}

/** O(1) check whether a unit can see or enter a guide footpath. */
export function canUnitUseGuidePath(state, unit, pathId) {
    const p = state?.paths?.[pathId];
    if (!p || !unit) return false;
    const cls = String(unit.unitClass || unit.class || "infantry").toLowerCase();
    if (!LOCAL_GUIDE_RULES.allowedUnitClasses.includes(cls)) return false;

    // Soldiers already halfway along the path may finish even after trust is lost.
    if (p.inTransitUnitIds.includes(unit.id)) return true;

    return Boolean(state.knownPathsBySide?.[unit.side]?.[pathId]);
}

/** Mark a soldier as entering a guide path (fails if unauthorized or vehicle). */
export function enterGuidePath(state, unit, pathId) {
    if (!canUnitUseGuidePath(state, unit, pathId)) return false;
    const p = state.paths[pathId];
    if (!p.inTransitUnitIds.includes(unit.id)) {
        p.inTransitUnitIds.push(unit.id);
    }
    return true;
}

/** Mark a soldier as exiting the end of a guide path. */
export function exitGuidePath(state, unitId, pathId) {
    const p = state?.paths?.[pathId];
    if (!p) return false;
    p.inTransitUnitIds = p.inTransitUnitIds.filter((id) => id !== unitId);
    return true;
}

export function serializeLocalGuides(state) {
    return JSON.parse(JSON.stringify(state));
}

export function deserializeLocalGuides(data) {
    return JSON.parse(JSON.stringify(data));
}
