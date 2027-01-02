/**
 * The civilian side: a non-combat player of its own that leads the towns (TW18).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * All orders flow through CommandSystem (`CIVILIAN_ORDER`) so replays, saves,
 * and multiplayer clients stay in lockstep, and a human player can later take
 * the mayor's chair (GM18).
 */

import { isTownPlotBuildable } from "./townPlotRules.js";

export const CIVILIAN_SIDE_ID = "civilians";

export const CIVILIAN_COLORS = Object.freeze({
    primary: "#F2F4F7",
    secondary: "#B8BEC6"
});

export const MAYOR_TEMPERS = Object.freeze(["careful", "busy", "proud", "stubborn"]);

export const CIVILIAN_MODES = Object.freeze({
    REBUILD_AND_GROW: "rebuild-and-grow",
    REBUILD_ONLY: "rebuild-only",
    STATIC: "static"
});

export const MAYOR_DECISION_INTERVAL_SEC = 10;

const MAX_DIARY_ENTRIES = 120;

const TEMPER_RULES = Object.freeze({
    careful: Object.freeze({ cooldownSec: 600, reserve: 140 }),
    busy: Object.freeze({ cooldownSec: 360, reserve: 90 }),
    proud: Object.freeze({ cooldownSec: 450, reserve: 120 }),
    stubborn: Object.freeze({ cooldownSec: 720, reserve: 150 })
});

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

export function normalizeCivilianMode(mode) {
    if (mode === CIVILIAN_MODES.REBUILD_ONLY || mode === CIVILIAN_MODES.STATIC) return mode;
    return CIVILIAN_MODES.REBUILD_AND_GROW;
}

/**
 * Create the match-wide civilian side record with one mayor per town.
 * Town check times are staggered across the 10-second cadence so CPU work is
 * spread evenly across steps.
 */
export function createCivilianSide({
    mode = CIVILIAN_MODES.REBUILD_AND_GROW,
    towns = [],
    seed = 1,
    humanControlled = false
} = {}) {
    const rng = makeRng(seed);
    const list = Array.isArray(towns) ? towns : [];
    const mayors = {};
    list.forEach((town, index) => {
        if (!town?.id) return;
        const temper = MAYOR_TEMPERS[Math.floor(rng() * MAYOR_TEMPERS.length)];
        const stagger = (index / Math.max(1, list.length)) * MAYOR_DECISION_INTERVAL_SEC;
        mayors[town.id] = {
            townId: town.id,
            temper,
            purse: 120 + Math.floor(rng() * 80),
            stock: { food: 40, concrete: 30, timber: 25, steel: 10 },
            needs: [],
            promises: [],
            nextCheckSec: Math.round(stagger * 100) / 100,
            lastBuildSec: -360,
            diary: []
        };
    });
    return {
        id: CIVILIAN_SIDE_ID,
        colors: { ...CIVILIAN_COLORS },
        mode: normalizeCivilianMode(mode),
        humanControlled: Boolean(humanControlled),
        hasHQ: false,
        hasArmy: false,
        countsForWinLoss: false,
        mayors
    };
}

function hasDamagedBuildings(town) {
    if (Number(town?.homeless || 0) > 0) return true;
    const buildings = town?.layout?.buildings;
    if (!Array.isArray(buildings)) return false;
    return buildings.some((b) => b && (b.health < b.maxHealth || b.damageState === "destroyed"));
}

/**
 * Evaluate what a town mayor should do right now in the exact priority order
 * defined in docs/gameplay/civilian-side.md:
 *   1. danger -> shelter
 *   2. short of food, water or light -> ration-and-ask
 *   3. hurt, homeless or damaged/ruined -> rebuild (when mode != static)
 *   4. funds above reserve & cooldown elapsed -> grow (only rebuild-and-grow)
 *   5. otherwise -> work-and-trade
 */
export function evaluateTownDecision(town, mayor, {
    simSec = 0,
    mode = CIVILIAN_MODES.REBUILD_AND_GROW,
    danger = false
} = {}) {
    const m = normalizeCivilianMode(mode);
    if (m === CIVILIAN_MODES.STATIC) {
        return { action: "hold-steady", reason: "static civilian setup" };
    }
    if (danger) {
        return { action: "shelter", reason: "danger nearby" };
    }
    if ((Number(town?.food ?? 60) < 20) || !town?.lit) {
        return { action: "ration-and-ask", reason: "short of food or light" };
    }
    if (hasDamagedBuildings(town)) {
        return { action: "rebuild", reason: "repair or rebuild damaged homes" };
    }
    if (m === CIVILIAN_MODES.REBUILD_AND_GROW && !town?.builderState?.noRoomLeft) {
        const rule = TEMPER_RULES[mayor?.temper] || TEMPER_RULES.careful;
        const purse = Number(mayor?.purse || 0);
        const sinceLast = simSec - Number(mayor?.lastBuildSec ?? -Infinity);
        if (purse > rule.reserve && sinceLast >= rule.cooldownSec) {
            return { action: "grow", reason: "expand what town lacks most" };
        }
    }
    return { action: "work-and-trade", reason: "work, trade and earn" };
}

/**
 * Apply a serialisable `CIVILIAN_ORDER` command deterministically to `match`.
 */
export function applyCivilianOrder(match, order = {}, { simSec = 0, tileMap = null } = {}) {
    const side = match?.civilianSide;
    if (!side || !order?.townId || !order?.action) {
        return { ok: false, reason: "invalid_civilian_order" };
    }
    const mayor = side.mayors?.[order.townId];
    const town = Array.isArray(match.neutralTowns)
        ? match.neutralTowns.find((t) => t && t.id === order.townId)
        : null;
    if (!mayor || !town) {
        return { ok: false, reason: "unknown_town" };
    }

    const tm = tileMap || match?.tileMap || null;
    const sec = Number.isFinite(Number(order.simSec)) ? Number(order.simSec) : simSec;
    const action = String(order.action);
    const reason = typeof order.reason === "string" && order.reason.length > 0 ? order.reason : action;

    if (action === "rebuild") {
        const buildings = town.layout?.buildings;
        const target = Array.isArray(buildings)
            ? buildings.find((b) => b && (b.health < b.maxHealth || b.damageState === "destroyed"))
            : null;
        if (target) {
            const sq = town.squarePos || town.layout?.center || { x: town.x, y: town.y };
            const validPlot = !tm || isTownPlotBuildable(
                tm,
                Math.round(target.x),
                Math.round(target.y),
                target.w || 2,
                target.h || 2,
                {
                    role: target.role || "home",
                    squarePos: sq,
                    ignoreEntityIds: target.entityId != null ? [target.entityId] : null
                }
            );
            if (!validPlot) {
                town.layout.buildings = buildings.filter((b) => b !== target);
                if (town.builderState && Array.isArray(town.builderState.ruins)) {
                    town.builderState.ruins.push({
                        id: target.id || `ruin-${Math.round(sec)}`,
                        role: target.role || "home",
                        x: null,
                        y: null
                    });
                }
            } else {
                target.health = Math.min(target.maxHealth, target.health + 80);
                const ratio = target.maxHealth > 0 ? target.health / target.maxHealth : 1;
                target.damageState = ratio <= 0 ? "destroyed" : ratio <= 0.25 ? "critical" : ratio <= 0.6 ? "damaged" : "intact";
                mayor.purse = Math.max(0, mayor.purse - 20);
            }
        }
        mayor.lastBuildSec = sec;
    } else if (action === "grow") {
        const cost = 45;
        if (!town?.builderState?.noRoomLeft && mayor.purse >= cost) {
            mayor.purse -= cost;
            mayor.stock.concrete = Math.max(0, mayor.stock.concrete - 5);
            mayor.lastBuildSec = sec;
            town.growthCount = (Number(town.growthCount) || 0) + 1;
            if (town.builderState && town.economy?.stock) {
                town.economy.stock.concrete = (Number(town.economy.stock.concrete) || 0) + 10;
                town.economy.stock.coin = (Number(town.economy.stock.coin) || 0) + 10;
            }
        }
    } else if (action === "ration-and-ask") {
        // Gentle conservation stretches remaining food slightly while asking players for help
        if (!mayor.needs.includes("supply")) mayor.needs.push("supply");
    } else if (action === "work-and-trade") {
        mayor.purse += 6;
        mayor.stock.food = Math.min(120, mayor.stock.food + 2);
        mayor.needs = mayor.needs.filter((n) => n !== "supply");
    }

    mayor.diary.push({
        sec: Math.round(sec),
        action,
        reason,
        temper: mayor.temper
    });
    if (mayor.diary.length > MAX_DIARY_ENTRIES) {
        mayor.diary.splice(0, mayor.diary.length - MAX_DIARY_ENTRIES);
    }

    return { ok: true, townId: town.id, action, reason };
}

/**
 * Step the computer-controlled civilian side. Evaluates only towns whose
 * staggered 10-second turn has arrived, issuing orders via `commandSystem`
 * when available so replays, saves, and multiplayer stay in lockstep.
 */
export function stepCivilianSide(match, {
    simSec = 0,
    tick = 0,
    commandSystem = null,
    dangerByTown = null,
    tileMap = null
} = {}) {
    const side = match?.civilianSide;
    if (!side || side.humanControlled || !Array.isArray(match.neutralTowns)) return 0;

    let issued = 0;
    for (const town of match.neutralTowns) {
        if (!town?.id) continue;
        const mayor = side.mayors?.[town.id];
        if (!mayor || simSec < mayor.nextCheckSec) continue;

        mayor.nextCheckSec = simSec + MAYOR_DECISION_INTERVAL_SEC;
        const danger = Boolean(dangerByTown?.[town.id]);
        const decision = evaluateTownDecision(town, mayor, {
            simSec,
            mode: side.mode,
            danger
        });

        const payload = {
            townId: town.id,
            action: decision.action,
            reason: decision.reason,
            simSec
        };

        if (commandSystem && typeof commandSystem.enqueue === "function") {
            commandSystem.enqueue("civilian_order", payload, {
                playerId: CIVILIAN_SIDE_ID,
                tick
            });
        } else {
            applyCivilianOrder(match, payload, { simSec, tileMap });
        }
        issued++;
    }
    return issued;
}

export function serializeCivilianSide(match) {
    const side = match?.civilianSide;
    if (!side) return null;
    return JSON.parse(JSON.stringify(side));
}

export function restoreCivilianSide(match, saved) {
    if (!match) return null;
    const restored = saved && typeof saved === "object"
        ? JSON.parse(JSON.stringify(saved))
        : null;
    match.civilianSide = restored;
    return restored;
}
