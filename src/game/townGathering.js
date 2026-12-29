/**
 * How civilians gather: wood, stone, scrap, fish and gardens (TW35).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Mirrors `public/assets/data/town-gathering.json` verbatim (verified in Jest).
 * `timber` and `goods` live strictly inside `town.gatheringState.stock` — never
 * inside army `match.resources`. Nobody gathers Cherenkovite.
 */

export const RUIN_RECOVERY_SHARE = 0.25;
export const ARMY_MINE_RATE_PER_MIN = 90;
export const TREE_FAR_DISTANCE_TILES = 12;

export const TOWN_ONLY_RESOURCES = Object.freeze(["timber", "goods"]);
export const FORBIDDEN_RESOURCES = Object.freeze(["crystals", "cherenkovite"]);

export const GATHER_SOURCES = Object.freeze({
    "woodcutters-hut": { resource: "timber", ratePerMin: 6, maxWorkers: 3, vehicle: "n-svc-timber-cart" },
    "town-pit": { resource: "concrete", ratePerMin: 6, maxWorkers: 4, vehicle: "n-svc-handcart" },
    scrapyard: { resource: "steel", secondaryResource: "copper", ratePerMin: 3, maxWorkers: 3, vehicle: "n-svc-rag-cart" },
    "town-garden": { resource: "food", ratePerMin: 1, maxWorkers: 2, vehicle: "n-svc-handcart" },
    "fishing-boats": { resource: "food", ratePerMin: 3, maxWorkers: 3, vehicle: "n-fishing-boat" },
    shepherd: { resource: "food", ratePerMin: 2, maxWorkers: 2, vehicle: null }
});

export function isGatherableResource(resourceType) {
    if (!resourceType) return false;
    return !FORBIDDEN_RESOURCES.includes(String(resourceType).toLowerCase());
}

/**
 * Checks whether a town pit can sit at the rim of a seam alongside an army
 * mobile mine without blocking the mobile mine's unpack pad.
 */
export function canPlaceTownPit(seam, armyMinePad = null, pitPos = null) {
    if (!seam || !pitPos) return false;
    const sw = Number(seam.w) || 4;
    const sh = Number(seam.h) || 4;
    const inOrAtRim = pitPos.x >= seam.x - 1 && pitPos.x <= seam.x + sw + 1
        && pitPos.y >= seam.y - 1 && pitPos.y <= seam.y + sh + 1;
    if (!inOrAtRim) return false;
    if (armyMinePad) {
        const aw = Number(armyMinePad.w) || 3;
        const ah = Number(armyMinePad.h) || 3;
        const overlapsPad = pitPos.x < armyMinePad.x + aw
            && pitPos.x + 2 > armyMinePad.x
            && pitPos.y < armyMinePad.y + ah
            && pitPos.y + 2 > armyMinePad.y;
        if (overlapsPad) return false;
    }
    return true;
}

export function initTownGathering(town, { sites = [], trees = [], ruins = [], wrecks = [] } = {}) {
    const state = {
        stock: {
            timber: 0,
            goods: 0,
            concrete: 0,
            steel: 0,
            copper: 0,
            food: 0
        },
        sites: sites.map((s, i) => ({
            id: s.id || `g-${i + 1}`,
            type: s.type || "woodcutters-hut",
            x: Number(s.x) || 0,
            y: Number(s.y) || 0,
            workers: Math.max(0, Math.floor(Number(s.workers) || 0)),
            notice: null,
            accum: 0
        })),
        trees: trees.map((t, i) => ({
            id: t.id || `tree-${i + 1}`,
            x: Number(t.x) || 0,
            y: Number(t.y) || 0,
            stump: Boolean(t.stump),
            regrowSec: Number(t.regrowSec) || 0
        })),
        ruins: ruins.map((r, i) => ({
            id: r.id || `ruin-${i + 1}`,
            x: Number(r.x) || 0,
            y: Number(r.y) || 0,
            originalCost: Number(r.originalCost) || 20,
            salvaged: Boolean(r.salvaged)
        })),
        wrecks: wrecks.map((w, i) => ({
            id: w.id || `wreck-${i + 1}`,
            x: Number(w.x) || 0,
            y: Number(w.y) || 0,
            steel: Number(w.steel) || 4,
            copper: Number(w.copper) || 2,
            salvaged: Boolean(w.salvaged)
        })),
        carts: [],
        robberies: 0,
        haltedByDanger: false,
        simClockSec: 0,
        _nextCartSeq: 1,
        _nextTreeSeq: trees.length + 1
    };
    if (town) town.gatheringState = state;
    return state;
}

/**
 * Fell the nearest standing tree for a woodcutter hut, leaving a stump and
 * spawning an `n-svc-timber-cart` toward the sawmill.
 */
export function fellNearestTree(town, hut) {
    const gs = town?.gatheringState;
    if (!gs || !hut) return null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < gs.trees.length; i++) {
        const t = gs.trees[i];
        if (t.stump) continue;
        const d = Math.hypot(t.x - hut.x, t.y - hut.y);
        if (d < bestDist) {
            bestDist = d;
            best = t;
        }
    }
    if (!best) {
        hut.notice = "no-trees";
        return null;
    }
    hut.notice = bestDist > TREE_FAR_DISTANCE_TILES ? "trees-far" : null;
    best.stump = true;
    best.regrowSec = 300;
    const cart = {
        id: `gcart-${gs._nextCartSeq++}`,
        vehicle: "n-svc-timber-cart",
        resource: "timber",
        amount: 2,
        x: best.x,
        y: best.y,
        destX: hut.x,
        destY: hut.y,
        robbed: false,
        delivered: false
    };
    gs.carts.push(cart);
    return { tree: best, cart, distance: bestDist };
}

/**
 * Plant a new standing tree near a tree nursery.
 */
export function plantNurseryTree(town, x, y) {
    const gs = town?.gatheringState;
    if (!gs) return null;
    const tree = { id: `tree-${gs._nextTreeSeq++}`, x: Number(x) || 0, y: Number(y) || 0, stump: false, regrowSec: 0 };
    gs.trees.push(tree);
    return tree;
}

/**
 * Brick chain from a ruin: returns 25% of original material at 0 coin.
 */
export function salvageRuin(town, ruinId) {
    const gs = town?.gatheringState;
    if (!gs) return { ok: false, reason: "no-state" };
    const r = gs.ruins.find((entry) => entry.id === ruinId && !entry.salvaged);
    if (!r) return { ok: false, reason: "not-found" };
    r.salvaged = true;
    const recovered = Math.floor(r.originalCost * RUIN_RECOVERY_SHARE);
    gs.stock.concrete += recovered;
    return { ok: true, recovered, coinCost: 0 };
}

/**
 * Rag-and-bone cart collects steel & copper from a battlefield wreck (EC10).
 */
export function salvageWreck(town, wreckId) {
    const gs = town?.gatheringState;
    if (!gs) return { ok: false, reason: "no-state" };
    const w = gs.wrecks.find((entry) => entry.id === wreckId && !entry.salvaged);
    if (!w) return { ok: false, reason: "not-found" };
    w.salvaged = true;
    gs.stock.steel += w.steel;
    gs.stock.copper += w.copper;
    return { ok: true, steel: w.steel, copper: w.copper, vehicle: "n-svc-rag-cart" };
}

/**
 * Rob a physical gathering cart in transit (steals its cargo).
 */
export function robGatherCart(town, cartId, robberSide = null) {
    const gs = town?.gatheringState;
    if (!gs) return { ok: false, reason: "no-state" };
    const c = gs.carts.find((entry) => entry.id === cartId && !entry.delivered && !entry.robbed);
    if (!c) return { ok: false, reason: "not-in-transit" };
    c.robbed = true;
    c.robbedBy = robberSide;
    gs.robberies += 1;
    return { ok: true, stolenResource: c.resource, stolenAmount: c.amount };
}

/**
 * Fast flat-loop tick across one town's gathering sites, trees, and carts.
 * Designed so 11 towns with 200 gatherers cost well under 0.3ms/step.
 */
export function stepTownGathering(town, dtSec, { danger = false } = {}) {
    if (!town) return null;
    if (!town.gatheringState) initTownGathering(town);
    const gs = town.gatheringState;
    const dt = Math.max(0, Number(dtSec) || 0);
    gs.simClockSec += dt;

    const inDanger = Boolean(danger || town.reactionState?.mode === "danger");
    gs.haltedByDanger = inDanger;
    if (inDanger || dt <= 0) return gs;

    // 1. Slow stump regrowth
    for (let i = 0; i < gs.trees.length; i++) {
        const t = gs.trees[i];
        if (!t.stump) continue;
        t.regrowSec -= dt;
        if (t.regrowSec <= 0) {
            t.stump = false;
            t.regrowSec = 0;
        }
    }

    // 2. Gathering sites (scaled linearly by filled worker share)
    const minutes = dt / 60;
    for (let i = 0; i < gs.sites.length; i++) {
        const site = gs.sites[i];
        const spec = GATHER_SOURCES[site.type];
        if (!spec || site.workers <= 0) continue;
        const share = site.workers >= spec.maxWorkers ? 1 : (site.workers / spec.maxWorkers);
        const amount = spec.ratePerMin * share * minutes;
        if (!isGatherableResource(spec.resource)) continue;

        if (site.type === "scrapyard") {
            gs.stock.steel += amount * 0.65;
            gs.stock.copper += amount * 0.35;
        } else {
            gs.stock[spec.resource] = (gs.stock[spec.resource] || 0) + amount;
        }
    }

    // 3. Move active carts toward destination
    for (let i = 0; i < gs.carts.length; i++) {
        const c = gs.carts[i];
        if (c.delivered || c.robbed) continue;
        const dx = c.destX - c.x;
        const dy = c.destY - c.y;
        const dist = Math.hypot(dx, dy);
        const move = dt * 2.0;
        if (dist <= move) {
            c.x = c.destX;
            c.y = c.destY;
            c.delivered = true;
            if (isGatherableResource(c.resource)) {
                gs.stock[c.resource] = (gs.stock[c.resource] || 0) + c.amount;
            }
        } else {
            const inv = move / dist;
            c.x += dx * inv;
            c.y += dy * inv;
        }
    }

    return gs;
}

export function stepAllTownGathering(match, dtSec, options = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    const list = match.neutralTowns;
    for (let i = 0; i < list.length; i++) {
        if (list[i]) stepTownGathering(list[i], dtSec, options);
    }
}

export function serializeTownGathering(town) {
    if (!town?.gatheringState) return null;
    return JSON.parse(JSON.stringify(town.gatheringState));
}

export function restoreTownGathering(town, saved) {
    if (!town) return null;
    town.gatheringState = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.gatheringState;
}
