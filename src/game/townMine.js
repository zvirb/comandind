/**
 * TW44 — The town's own mine: from a small pit to a winding tower, plus coal gallery.
 *
 * Pure ESM module (zero bare `.json` imports, zero DOM/PIXI dependencies) so
 * HeadlessMatchRunner runs cleanly.
 */

import { isTownPlotBuildable } from "./townPlotRules.js";

export const MINE_TIERS = Object.freeze({
    "town-mine": Object.freeze({
        id: "town-mine",
        minStep: 2, // Small town
        workers: 12,
        ratePerMin: 20,
        requiresPower: true,
        infinite: true,
        mobile: false,
        townOnly: false
    }),
    "winding-tower": Object.freeze({
        id: "winding-tower",
        minStep: 3, // Big town (upgrade on same spot; City allows 2)
        workers: 24,
        ratePerMin: 45,
        requiresPower: true,
        infinite: true,
        mobile: false,
        townOnly: false
    }),
    "coal-drift": Object.freeze({
        id: "coal-drift",
        minStep: 1,
        workers: 8,
        ratePerMin: 18,
        requiresPower: false,
        infinite: true,
        mobile: false,
        townOnly: true // Heating, light & engines of town only; NEVER in army resource bar
    })
});

export const ARMY_MINE_RATE_PER_MIN = 60;
export const MAX_MAYOR_PATCH_ROAD_TILES = 40;
export const RESCUE_WINDOW_SEC = 300;
export const WATER_RISE_PER_MIN = 25;
export const WATER_PUMP_PER_MIN = 40;
export const CRACK_WARNING_SEC = 90;
export const BUNKER_CAPACITY = 120;
export const ARMY_ORE_BUY_CAP_RATIO = 0.1;

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

export function maxMinesForStep(step, isAi = true) {
    if (isAi) return step >= 2 ? 1 : 0;
    if (step >= 4) return 2; // City
    if (step >= 2) return 1; // Small town / Big town
    return 0;
}

export function createTownMineState(init = {}) {
    return {
        mines: Array.isArray(init.mines) ? init.mines.map((m) => ({ ...m })) : [],
        stock: {
            "iron-ore": Number(init.stock?.["iron-ore"] || 0),
            "copper-ore": Number(init.stock?.["copper-ore"] || 0),
            stone: Number(init.stock?.stone || 0),
            lime: Number(init.stock?.lime || 0),
            steel: Number(init.stock?.steel || 0),
            copper: Number(init.stock?.copper || 0),
            coal: Number(init.stock?.coal || 0)
        },
        bunkerOre: Number(init.bunkerOre || 0),
        downwindDustPenalty: Number(init.downwindDustPenalty || 0),
        armySpentBySide: init.armySpentBySide && typeof init.armySpentBySide === "object"
            ? { ...init.armySpentBySide }
            : {}
    };
}

export function initTownMines(town, init = {}) {
    if (!town) return null;
    if (!town.mineState) {
        town.mineState = createTownMineState(init);
    }
    return town.mineState;
}

export function claimPatchForTown(patch, townId) {
    if (!patch || !townId) return { ok: false, reason: "invalid_args" };
    if (patch.claimedBy && (patch.claimedBy.kind !== "town" || patch.claimedBy.id !== townId)) {
        return { ok: false, reason: "patch_taken", owner: { ...patch.claimedBy } };
    }
    patch.claimedBy = { kind: "town", id: townId };
    return { ok: true, owner: { ...patch.claimedBy } };
}

export function claimPatchForArmy(patch, armyId) {
    if (!patch || !armyId) return { ok: false, reason: "invalid_args" };
    if (patch.claimedBy && (patch.claimedBy.kind !== "army" || patch.claimedBy.id !== armyId)) {
        return { ok: false, reason: "patch_taken", owner: { ...patch.claimedBy } };
    }
    patch.claimedBy = { kind: "army", id: armyId };
    return { ok: true, owner: { ...patch.claimedBy } };
}

export function resolveSimultaneousPatchClaim(patch, reqA, reqB) {
    if (patch.claimedBy) return { winner: patch.claimedBy, rejected: [reqA, reqB] };
    // Deterministic tie-break: earlier tick wins; then shorter distance; then lexicographical id
    const rank = (r) => [r.tick ?? 0, r.distance ?? 0, String(r.kind), String(r.id)];
    const ra = rank(reqA);
    const rb = rank(reqB);
    let aWins = true;
    for (let i = 0; i < ra.length; i += 1) {
        if (ra[i] !== rb[i]) {
            aWins = ra[i] < rb[i];
            break;
        }
    }
    const win = aWins ? reqA : reqB;
    const lose = aWins ? reqB : reqA;
    patch.claimedBy = { kind: win.kind, id: win.id };
    return { winner: { ...patch.claimedBy }, rejected: lose };
}

/**
 * Deterministic map-gen helper: adds one dedicated seam patch per player-led
 * town (mayor) within `maxRoadTiles` (40) by road, leaving all army seam
 * patches untouched so every army's starting metal stays identical.
 */
export function assignMayorMinePatches(towns, existingSeams, options = {}) {
    const seed = Number(options.seed ?? 1) >>> 0;
    const maxRoadTiles = Number(options.maxRoadTiles ?? MAX_MAYOR_PATCH_ROAD_TILES);
    const added = [];
    let s = seed || 1;
    const rand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };

    for (const town of towns || []) {
        if (!town || !town.isPlayerMayor) continue;
        const dist = 12 + Math.floor(rand() * (maxRoadTiles - 14));
        const angle = rand() * Math.PI * 2;
        let px = Math.round((town.x || 64) + Math.cos(angle) * (dist * 0.7));
        let py = Math.round((town.y || 64) + Math.sin(angle) * (dist * 0.7));
        if (options.tileMap) {
            const sq = town.squarePos || { x: town.x || 64, y: town.y || 64 };
            let found = isTownPlotBuildable(options.tileMap, px, py, 2, 2, { role: "town-mine", squarePos: sq });
            for (let r = 1; r <= 12 && !found; r++) {
                for (let dy = -r; dy <= r && !found; dy++) {
                    for (let dx = -r; dx <= r && !found; dx++) {
                        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                        if (isTownPlotBuildable(options.tileMap, px + dx, py + dy, 2, 2, { role: "town-mine", squarePos: sq })) {
                            px += dx;
                            py += dy;
                            found = true;
                        }
                    }
                }
            }
            if (!found) continue;
        }
        const patch = {
            id: `mayor-patch-${town.id}`,
            ore: town.preferredOre || "iron-ore",
            x: px,
            y: py,
            roadTilesFromTown: dist,
            reservedForMayor: town.id,
            claimedBy: null,
            infinite: true
        };
        added.push(patch);
    }
    return {
        armySeams: [...(existingSeams || [])], // strictly untouched
        mayorPatches: added
    };
}

export function openTownMine(town, patch, { tier = "town-mine", ore = "iron-ore", step = 2, isAi = true, tileMap = null, w = 2, h = 2 } = {}) {
    const st = initTownMines(town);
    const spec = MINE_TIERS[tier];
    if (!spec) return { ok: false, reason: "unknown_tier" };
    if (tileMap && patch && Number.isFinite(patch.x) && Number.isFinite(patch.y)) {
        const sq = town?.squarePos || town?.layout?.center || (town && Number.isFinite(town.x) ? { x: town.x, y: town.y } : null);
        if (!isTownPlotBuildable(tileMap, Math.round(patch.x), Math.round(patch.y), w, h, { role: "town-mine", squarePos: sq })) {
            return { ok: false, reason: "invalid_plot" };
        }
    }
    if (tier !== "coal-drift") {
        if (step < spec.minStep) return { ok: false, reason: "step_too_low" };
        const existingOreMines = st.mines.filter((m) => m.tier !== "coal-drift");
        const limit = maxMinesForStep(step, isAi);
        if (existingOreMines.length >= limit) return { ok: false, reason: "mine_limit_reached" };
        if (patch) {
            const claim = claimPatchForTown(patch, town.id);
            if (!claim.ok) return claim;
        }
    }
    const mine = {
        id: `${town.id}-${tier}-${st.mines.length + 1}`,
        tier,
        ore: tier === "coal-drift" ? "coal" : ore,
        patchId: patch?.id || null,
        staffedWorkers: spec.workers,
        minerDistanceTiles: 6,
        waterLevel: 0,
        flooded: false,
        crackWarning: false,
        crackTimerSec: 0,
        collapsed: false,
        trappedMiners: 0,
        rescueRemainingSec: 0,
        blockedRoute: false,
        lastOutputPerMin: 0
    };
    st.mines.push(mine);
    return { ok: true, mine };
}

export function upgradeTownMine(town, mineId, { step = 3 } = {}) {
    const st = initTownMines(town);
    const mine = st.mines.find((m) => m.id === mineId);
    if (!mine) return { ok: false, reason: "mine_not_found" };
    if (mine.tier !== "town-mine") return { ok: false, reason: "not_upgradeable" };
    if (step < MINE_TIERS["winding-tower"].minStep) return { ok: false, reason: "step_too_low" };
    mine.tier = "winding-tower";
    mine.staffedWorkers = MINE_TIERS["winding-tower"].workers;
    return { ok: true, mine };
}

export function triggerGalleryCrack(mine) {
    if (!mine || mine.collapsed) return false;
    mine.crackWarning = true;
    mine.crackTimerSec = CRACK_WARNING_SEC;
    return true;
}

export function rescueTrappedMiners(mine, dtSeconds, crewFactor = 1) {
    if (!mine || mine.trappedMiners <= 0) return { rescued: 0, failed: false };
    mine.rescueRemainingSec = Math.max(0, mine.rescueRemainingSec - dtSeconds);
    const progress = (dtSeconds / 120) * Math.max(0.5, crewFactor);
    mine._rescueProgress = (mine._rescueProgress || 0) + progress;
    if (mine._rescueProgress >= 1) {
        const rescued = mine.trappedMiners;
        mine.trappedMiners = 0;
        mine.collapsed = false;
        mine.crackWarning = false;
        mine._rescueProgress = 0;
        return { rescued, failed: false };
    }
    if (mine.rescueRemainingSec <= 0) {
        mine.trappedMiners = 0;
        mine._rescueProgress = 0;
        return { rescued: 0, failed: true };
    }
    return { rescued: 0, failed: false };
}

export function stepTownMine(town, dtSeconds, context = {}) {
    if (!town || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return null;
    const st = initTownMines(town);
    const dtMin = dtSeconds / 60;
    const powerOn = Boolean(context.powerOn ?? town.powerOn ?? true);
    const hasWayOut = context.hasWayOut === undefined ? true : Boolean(context.hasWayOut);
    const hasFoundry = Boolean(context.hasFoundry ?? town.hasFoundry ?? false);
    const hasLimeKiln = Boolean(context.hasLimeKiln ?? town.hasLimeKiln ?? false);

    let dust = 0;
    for (const mine of st.mines) {
        const spec = MINE_TIERS[mine.tier];
        if (!spec) continue;

        // Gallery crack countdown -> collapse & trap miners
        if (mine.crackWarning && !mine.collapsed) {
            mine.crackTimerSec = Math.max(0, mine.crackTimerSec - dtSeconds);
            if (mine.crackTimerSec === 0) {
                mine.collapsed = true;
                mine.trappedMiners = Math.max(1, Math.min(mine.staffedWorkers, 4));
                mine.rescueRemainingSec = RESCUE_WINDOW_SEC;
                mine._rescueProgress = 0;
            }
        }

        // Pump water (requires power for ore mines & winding towers)
        if (spec.requiresPower) {
            if (!powerOn) {
                mine.waterLevel = clamp(mine.waterLevel + WATER_RISE_PER_MIN * dtMin, 0, 100);
                if (mine.waterLevel >= 100) mine.flooded = true;
            } else {
                mine.waterLevel = clamp(mine.waterLevel - WATER_PUMP_PER_MIN * dtMin, 0, 100);
                if (mine.waterLevel <= 20) mine.flooded = false;
            }
        }

        if (mine.flooded || mine.collapsed) {
            mine.lastOutputPerMin = 0;
            continue;
        }

        if (!hasWayOut && mine.tier !== "coal-drift") {
            if (st.bunkerOre >= BUNKER_CAPACITY) {
                mine.blockedRoute = true;
                mine.lastOutputPerMin = 0;
                continue;
            }
        }
        mine.blockedRoute = false;

        const staffRatio = clamp((mine.staffedWorkers || 0) / spec.workers, 0, 1);
        const dist = Number(mine.minerDistanceTiles || 0);
        const walkFactor = dist <= 10 ? 1 : Math.max(0.4, 1 - (dist - 10) * 0.025);
        const rate = spec.ratePerMin * staffRatio * walkFactor;
        const produced = rate * dtMin;
        mine.lastOutputPerMin = rate;

        if (mine.tier === "coal-drift") {
            // Coal stays strictly for town heating, light & engines
            st.stock.coal += produced;
            dust += 0.15;
            continue;
        }

        dust += mine.tier === "winding-tower" ? 0.3 : 0.2;
        if (!hasWayOut) {
            st.bunkerOre = Math.min(BUNKER_CAPACITY, st.bunkerOre + produced);
            if (st.bunkerOre >= BUNKER_CAPACITY) mine.blockedRoute = true;
            continue;
        }

        if (mine.ore === "stone") {
            if (hasLimeKiln) st.stock.lime += produced;
            else st.stock.stone += produced;
        } else if (mine.ore === "iron-ore") {
            if (hasFoundry) st.stock.steel += produced * 0.6;
            else st.stock["iron-ore"] += produced;
        } else if (mine.ore === "copper-ore") {
            if (hasFoundry) st.stock.copper += produced * 0.6;
            else st.stock["copper-ore"] += produced;
        }
    }
    st.downwindDustPenalty = dust;
    return st;
}

export function buyTownOre(town, side, ore, qty, options = {}) {
    if (ore === "coal") {
        return { ok: false, reason: "coal_is_town_only", boughtQty: 0, coinsPaid: 0 };
    }
    const st = initTownMines(town);
    const prices = { "iron-ore": 3, "copper-ore": 4, stone: 2, steel: 6, copper: 7 };
    const price = prices[ore];
    if (!price) return { ok: false, reason: "unknown_ore", boughtQty: 0, coinsPaid: 0 };
    const available = st.stock[ore] || 0;
    const req = Math.max(0, Number(qty || 0));
    if (available <= 0 || req <= 0) return { ok: false, reason: "insufficient_stock", boughtQty: 0, coinsPaid: 0 };

    const sideIncome = Number.isFinite(Number(options.sideOwnIncomePerMin)) ? Number(options.sideOwnIncomePerMin) : 100;
    const maxBudget = sideIncome * ARMY_ORE_BUY_CAP_RATIO;
    const spent = Number(st.armySpentBySide[side] || 0);
    const rem = Math.max(0, maxBudget - spent);
    const boughtQty = Math.min(req, available, rem / price);
    if (boughtQty <= 0) return { ok: false, reason: "side_income_cap", boughtQty: 0, coinsPaid: 0 };

    const coinsPaid = boughtQty * price;
    st.stock[ore] = Math.max(0, available - boughtQty);
    st.armySpentBySide[side] = spent + coinsPaid;
    return { ok: true, boughtQty, coinsPaid };
}

export function driveOutTownMiners(match, targetTown, attackerSide, penalty = 20) {
    const affected = [];
    for (const town of match?.neutralTowns || []) {
        if (!town) continue;
        if (town.trust && typeof town.trust === "object") {
            town.trust[attackerSide] = Math.max(0, (town.trust[attackerSide] || 0) - penalty);
        } else if (town.influenceState?.deedsTrust) {
            town.influenceState.deedsTrust[attackerSide] = Math.max(
                0,
                (town.influenceState.deedsTrust[attackerSide] || 0) - penalty
            );
        }
        affected.push(town.id);
    }
    if (targetTown?.mineState) {
        for (const m of targetTown.mineState.mines) {
            if (m.tier !== "coal-drift") m.staffedWorkers = 0;
        }
    }
    return { affectedTowns: affected, attackerSide, penalty };
}

export function stepAllTownMines(match, dtSeconds) {
    const towns = match?.neutralTowns;
    if (!Array.isArray(towns)) return;
    for (const town of towns) {
        if (!town || !town.mineState) continue;
        stepTownMine(town, dtSeconds, {});
    }
}
