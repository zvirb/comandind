/**
 * What the player told a transport line: `match.lineOrders[faction][key]`.
 *
 * Supports both legacy auto/forward/back/off orders and EC68 keep-ready
 * material targets (`Bring steel from Headquarters 1 to Headquarters 2, keep 40 there`),
 * `leaveAtLeast` giver protection, `inTransit` double-send prevention, power
 * line priorities, and deterministic multi-hop routing across intermediate bases.
 */

import { attachUniqueFactionAliases, resolveSideId } from "./players.js";

/** "forward" runs from the older building of the line to the younger one. */
export const LINE_MODES = Object.freeze(["auto", "forward", "back", "off"]);

/** Default keep-ready marks for unset lines by tech tier (EC68). */
export const DEFAULT_TIER_KEEP_MARKS = Object.freeze({
    1: Object.freeze({ concrete: 16, steel: 18, diesel: 12, food: 10 }),
    2: Object.freeze({ concrete: 24, steel: 28, diesel: 20, food: 14, copper: 12 }),
    3: Object.freeze({ concrete: 30, steel: 36, diesel: 28, food: 18, copper: 20, crystal: 16 }),
    4: Object.freeze({ concrete: 36, steel: 44, diesel: 32, food: 20, copper: 24, crystal: 24, plastics: 16, helium: 12 })
});

const AUTO = Object.freeze({
    mode: "auto",
    stopped: Object.freeze([]),
    targets: Object.freeze({}),
    power: null,
    fixedWagons: null
});

export const lineKey = ({ kind, from, to }) => `${kind}:${from}:${to}`;

/** Return default keep-ready stock for `resource` at `tier` (or 0 if none). */
export function defaultKeepMarkFor(tier, resource) {
    const t = Math.min(4, Math.max(1, Math.trunc(Number(tier) || 1)));
    return DEFAULT_TIER_KEEP_MARKS[t]?.[resource] ?? 0;
}

function ensureLineOrderBucket(match, faction, line) {
    const side = resolveSideId(match, faction);
    if (!match.lineOrders) {
        match.lineOrders = {};
        if (match.players) attachUniqueFactionAliases(match.lineOrders, match.players);
    }
    if (!match.lineOrders[side]) match.lineOrders[side] = {};
    const key = lineKey(line);
    if (!match.lineOrders[side][key]) {
        match.lineOrders[side][key] = { mode: "auto", stopped: [] };
    }
    return match.lineOrders[side][key];
}

export function lineOrder(match, faction, line) {
    const side = resolveSideId(match, faction);
    const saved = match.lineOrders?.[side]?.[lineKey(line)];
    if (!saved) return AUTO;
    return {
        mode: saved.mode ?? "auto",
        stopped: Array.isArray(saved.stopped) ? saved.stopped : [],
        targets: saved.targets && typeof saved.targets === "object" ? saved.targets : {},
        power: saved.power && typeof saved.power === "object" ? saved.power : null,
        fixedWagons: Array.isArray(saved.fixedWagons) ? [...saved.fixedWagons] : null
    };
}

export function setLineOrder(match, faction, line, { mode, stopped = [], targets, power, fixedWagons }) {
    const entry = ensureLineOrderBucket(match, faction, line);
    entry.mode = mode;
    entry.stopped = [...stopped];
    if (targets !== undefined) entry.targets = { ...targets };
    if (power !== undefined) entry.power = power ? { ...power } : null;
    if (fixedWagons !== undefined) {
        entry.fixedWagons = Array.isArray(fixedWagons) && fixedWagons.length > 0 ? [...fixedWagons] : null;
    }
}

/** Fix the wagon kinds for a railway consist (EC56), or pass null/[] to restore automatic assembly. */
export function setLineFixedWagons(match, faction, line, fixedWagons) {
    const entry = ensureLineOrderBucket(match, faction, line);
    entry.fixedWagons = Array.isArray(fixedWagons) && fixedWagons.length > 0 ? [...fixedWagons] : null;
    return entry.fixedWagons;
}

/** Set a keep-ready material target on a line while preserving its mode/stopped state. */
export function setLineMaterialTarget(match, faction, line, resource, { to = "b", keep = 0, leaveAtLeast = 0 } = {}) {
    if (!resource) return null;
    const entry = ensureLineOrderBucket(match, faction, line);
    if (!entry.targets || typeof entry.targets !== "object") entry.targets = {};
    const normalizedKeep = keep === Infinity ? Infinity : Math.max(0, Number(keep) || 0);
    const target = {
        to: to === "a" ? "a" : "b",
        keep: normalizedKeep,
        leaveAtLeast: Math.max(0, Number(leaveAtLeast) || 0)
    };
    entry.targets[resource] = target;
    return target;
}

/** Remove a material keep-ready target from a line. */
export function clearLineMaterialTarget(match, faction, line, resource) {
    const entry = ensureLineOrderBucket(match, faction, line);
    if (entry.targets && resource in entry.targets) {
        delete entry.targets[resource];
        return true;
    }
    return false;
}

/** Configure power-line priority, max transfer, and giver reserve (EC68 item 6). */
export function setPowerLineOrder(match, faction, line, {
    priority = "balanced",
    maxTransfer = Infinity,
    giverReserve = 0
} = {}) {
    const entry = ensureLineOrderBucket(match, faction, line);
    const power = {
        priority,
        maxTransfer: maxTransfer === Infinity ? Infinity : Math.max(0, Number(maxTransfer) || 0),
        giverReserve: Math.max(0, Number(giverReserve) || 0)
    };
    entry.power = power;
    return power;
}

/** Format a readable one-line description for a keep-ready material order. */
export function formatLineTargetText({ resource, fromName, toName, keep, leaveAtLeast = 0 }) {
    const goal = keep === Infinity ? "as much as fits" : `keep ${keep} there`;
    const reserve = leaveAtLeast > 0 ? ` (leave at least ${leaveAtLeast})` : "";
    return `Bring ${resource} from ${fromName} to ${toName}, ${goal}${reserve}`;
}

/**
 * How much of one material a line should move from base `a` to base `b`; below
 * zero it goes the other way. A base first gets what it is building with, and
 * what is spare on both sides is evened out. A base never gives away what its
 * own building needs.
 *
 * @param {{a: number, b: number}} stock
 * @param {{a: number, b: number}} need - still to be paid for the buildings ordered at each base
 * @returns {{amount: number, urgent: boolean}}
 */
export function planFlow(stock, need, mode = "auto") {
    const spare = { a: Math.max(0, stock.a - need.a), b: Math.max(0, stock.b - need.b) };
    const short = { a: Math.max(0, need.a - stock.a), b: Math.max(0, need.b - stock.b) };
    if (mode === "off") return { amount: 0, urgent: false };
    if (mode === "forward") return { amount: spare.a, urgent: short.b > 0 };
    if (mode === "back") return { amount: -spare.b, urgent: short.a > 0 };
    if (short.b > 0 && spare.a > 0) return { amount: Math.min(short.b, spare.a), urgent: true };
    if (short.a > 0 && spare.b > 0) return { amount: -Math.min(short.a, spare.b), urgent: true };
    return { amount: (spare.a - spare.b) / 2, urgent: false };
}

/**
 * EC68 flow planner supporting keep-ready marks, `leaveAtLeast` giver
 * protection, `inTransit` double-send prevention, urgent build shortages first,
 * and optional tier-based `defaultKeep` marks for unset lines.
 */
export function planFlowWithTargets({
    stock,
    need = { a: 0, b: 0 },
    inTransit = { a: 0, b: 0 },
    mode = "auto",
    target = null,
    defaultKeep = 0
} = {}) {
    if (mode === "off") return { amount: 0, urgent: false, blockedReason: "off" };

    const stockA = Math.max(0, Number(stock?.a) || 0);
    const stockB = Math.max(0, Number(stock?.b) || 0);
    const needA = Math.max(0, Number(need?.a) || 0);
    const needB = Math.max(0, Number(need?.b) || 0);
    const transitA = Math.max(0, Number(inTransit?.a) || 0);
    const transitB = Math.max(0, Number(inTransit?.b) || 0);

    const effA = stockA + transitA;
    const effB = stockB + transitB;
    const spareA = Math.max(0, stockA - needA);
    const spareB = Math.max(0, stockB - needB);
    const shortA = Math.max(0, needA - effA);
    const shortB = Math.max(0, needB - effB);

    // 1. Urgent build shortages always go first (accounting for goods already in transit).
    if (shortB > 0 && spareA > 0 && mode !== "back") {
        return { amount: Math.min(shortB, spareA), urgent: true, blockedReason: null };
    }
    if (shortA > 0 && spareB > 0 && mode !== "forward") {
        return { amount: -Math.min(shortA, spareB), urgent: true, blockedReason: null };
    }

    // 2. Explicit keep-ready target on this material.
    if (target && typeof target === "object") {
        const reserve = Math.max(0, Number(target.leaveAtLeast) || 0);
        if (target.to === "b" && mode !== "back") {
            const avail = Math.max(0, stockA - Math.max(needA, reserve));
            const want = target.keep === Infinity ? avail : Math.max(0, (Number(target.keep) || 0) - effB);
            if (want <= 0) return { amount: 0, urgent: false, blockedReason: null };
            if (avail <= 0) return { amount: 0, urgent: false, blockedReason: "nothing_to_spare" };
            return { amount: Math.min(avail, want), urgent: false, blockedReason: null };
        }
        if (target.to === "a" && mode !== "forward") {
            const avail = Math.max(0, stockB - Math.max(needB, reserve));
            const want = target.keep === Infinity ? avail : Math.max(0, (Number(target.keep) || 0) - effA);
            if (want <= 0) return { amount: 0, urgent: false, blockedReason: null };
            if (avail <= 0) return { amount: 0, urgent: false, blockedReason: "nothing_to_spare" };
            return { amount: -Math.min(avail, want), urgent: false, blockedReason: null };
        }
    }

    // 3. Unset auto lines can keep a small tier-scaled buffer ready ahead of time.
    if (!target && mode === "auto" && defaultKeep > 0) {
        if (effB < defaultKeep && spareA > 0) {
            return { amount: Math.min(defaultKeep - effB, spareA), urgent: false, blockedReason: null };
        }
        if (effA < defaultKeep && spareB > 0) {
            return { amount: -Math.min(defaultKeep - effA, spareB), urgent: false, blockedReason: null };
        }
    }

    // 4. Fallback to legacy balancing clamped by physically available spare stock.
    const base = planFlow({ a: effA, b: effB }, { a: needA, b: needB }, mode);
    if (base.amount > 0) {
        return { amount: Math.min(base.amount, spareA), urgent: base.urgent, blockedReason: null };
    }
    if (base.amount < 0) {
        return { amount: -Math.min(-base.amount, spareB), urgent: base.urgent, blockedReason: null };
    }
    return { amount: 0, urgent: false, blockedReason: null };
}

/**
 * Deterministic BFS route across active transport edges (`[{ key, a, b, active }]`)
 * between `fromBaseId` and `toBaseId`, supporting transfers through intermediate bases.
 */
export function planMultiHopRoute(edges, fromBaseId, toBaseId) {
    if (fromBaseId === toBaseId) return { connected: true, hops: [] };
    if (!Array.isArray(edges) || edges.length === 0) return { connected: false, hops: [] };

    const adj = new Map();
    const addAdj = (from, to, key) => {
        if (!adj.has(from)) adj.set(from, []);
        adj.get(from).push({ to, key });
    };
    for (const edge of edges) {
        if (edge?.active === false) continue;
        addAdj(edge.a, edge.b, edge.key);
        addAdj(edge.b, edge.a, edge.key);
    }

    const queue = [{ node: fromBaseId, hops: [] }];
    const visited = new Set([fromBaseId]);
    while (queue.length > 0) {
        const current = queue.shift();
        const neighbors = adj.get(current.node) || [];
        for (const next of neighbors) {
            if (visited.has(next.to)) continue;
            const hops = [...current.hops, { key: next.key, from: current.node, to: next.to }];
            if (next.to === toBaseId) {
                return { connected: true, hops };
            }
            visited.add(next.to);
            queue.push({ node: next.to, hops });
        }
    }
    return { connected: false, hops: [] };
}
