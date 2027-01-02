/**
 * TW47 — Civilian leisure boats and cruise ships: marinas, regattas and liner timetables.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

import { findNearestWaterTile, isPassableGroundTile } from "./townWays.js";

export const MAX_VISIBLE_VESSELS = 6;
export const LEISURE_FLEE_RADIUS_TILES = 20;
export const LINER_DANGER_RADIUS_TILES = 30;

export const LEISURE_BOAT_ASSETS = Object.freeze([
    "n-1950-rowing-boat",
    "n-1950-sailboat",
    "n-1950-motor-yacht",
    "n-1950-pleasure-launch"
]);

export const LINER_ASSETS = Object.freeze([
    "n-1950-cruise-ship",
    "n-1950-coastal-liner"
]);

const LINER_PHASES = Object.freeze([
    "approaching",
    "berthing",
    "disembarking",
    "visiting",
    "embarking",
    "departed"
]);

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function initMaritimeCivilState(options = {}) {
    return {
        seed: Number.isFinite(options.seed) ? options.seed : 42,
        rngState: Number.isFinite(options.seed) ? options.seed : 42,
        townId: options.townId || "port-1",
        hasDeepWaterEdge: options.hasDeepWaterEdge !== false,
        hasCruiseTerminal: options.hasCruiseTerminal !== false,
        graphicsLevel: options.graphicsLevel || "high",
        affectsMilitaryPathfinding: false,
        leisureBoats: [],
        liners: [],
        nextLinerId: 1,
        townIncomeEarned: 0,
        townTrustEarned: 0,
        evacuatedPeople: 0,
        newspaperHeadlines: [],
        events: []
    };
}

/**
 * Compute desired leisure boats active on the water for the hour, weather and regatta flag.
 */
export function getLeisureBoatTargetCount({ hour = 14, weather = "sunny", isRegatta = false } = {}) {
    const h = ((Number(hour) % 24) + 24) % 24;
    if (weather === "rain" || weather === "storm") return 0; // Moored in rain/storm
    if (h < 7 || h >= 21) return 0; // Moored at night
    let base = (h >= 12 && h < 18) ? 4 : 2;
    if (isRegatta) base += 2;
    return Math.min(MAX_VISIBLE_VESSELS, base);
}

/**
 * Schedule a cruise ship or coastal liner call (deep-water edge + terminal required).
 */
export function scheduleLinerCall(state, options = {}) {
    if (!state.hasDeepWaterEdge || !state.hasCruiseTerminal) {
        return { ok: false, reason: "Deep-water edge and n-1950-cruise-terminal required" };
    }
    const rng = createRng(state.rngState);
    const asset = options.asset || LINER_ASSETS[Math.floor(rng() * LINER_ASSETS.length)];
    state.rngState = Math.floor(rng() * 0xffffffff);

    const tileMap = options.tileMap || null;
    let lx = Number.isFinite(options.x) ? options.x : 0;
    let ly = Number.isFinite(options.y) ? options.y : 0;
    if (tileMap && !isPassableGroundTile(tileMap, Math.floor(lx), Math.floor(ly), { kind: "boat" })) {
        const w = findNearestWaterTile(tileMap, lx, ly);
        if (w) { lx = w.x; ly = w.y; }
    }

    const liner = {
        id: `liner-${state.nextLinerId}`,
        asset,
        ...(Number.isFinite(options.x) || tileMap ? { x: lx, y: ly } : {}),
        phase: "approaching",
        phaseTimerSec: 15,
        gangwaysDown: false,
        passengers: Number.isFinite(options.passengers) ? options.passengers : 80,
        isEvacuation: Boolean(options.isEvacuation),
        neutral: true,
        autoFireTargetable: false,
        radarDotColor: "white",
        blocksMilitary: false
    };
    state.nextLinerId += 1;
    state.liners.push(liner);
    state.events.push({ type: "liner-scheduled", linerId: liner.id, asset });
    return { ok: true, liner };
}

export function launchEvacuationLiner(state, waitingPeople = 120) {
    const res = scheduleLinerCall(state, {
        asset: "n-1950-coastal-liner",
        isEvacuation: true,
        passengers: Math.min(200, Math.max(1, waitingPeople))
    });
    if (res.ok) {
        state.evacuatedPeople += res.liner.passengers;
        state.events.push({ type: "evacuation-liner-launched", linerId: res.liner.id, count: res.liner.passengers });
    }
    return res;
}

export function filterAutoFireCivilVessels(candidates = []) {
    return candidates.filter((v) => v && !(v.neutral && v.autoFireTargetable === false));
}

export function issueAttackCivilVesselOrder(state, vesselId, sideId, { confirmed = false, allTownIds = ["port-1", "town-2"] } = {}) {
    if (!confirmed) {
        return {
            ok: false,
            requiresWarning: true,
            warningMessage: "Target is a neutral civilian vessel. Attacking it severely damages town trust."
        };
    }
    const headline = `Outrage at sea: side ${sideId.toUpperCase()} attacked a civilian vessel!`;
    state.newspaperHeadlines.push(headline);
    state.liners = state.liners.filter((l) => l.id !== vesselId);
    state.leisureBoats = state.leisureBoats.filter((b) => b.id !== vesselId);
    const trustLossByTown = {};
    for (const tid of allTownIds) trustLossByTown[tid] = -30;
    state.events.push({ type: "civil-vessel-attacked", vesselId, sideId, headline });
    return { ok: true, headline, trustLossByTown };
}

/**
 * Return drawn vessels enforcing MAX_VISIBLE_VESSELS and lowest graphics docked-liner-only rule.
 */
export function getVisibleCivilVessels(state) {
    if (state.graphicsLevel === "low") {
        return state.liners.filter((l) => l.gangwaysDown).slice(0, MAX_VISIBLE_VESSELS);
    }
    const combined = [
        ...state.liners.filter((l) => l.phase !== "departed" && l.phase !== "diverted"),
        ...state.leisureBoats.filter((b) => b.status === "sailing")
    ];
    return combined.slice(0, MAX_VISIBLE_VESSELS);
}

export function stepMaritimeCivil(state, dtSec, context = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    const tileMap = context.tileMap || null;
    const nearestShot = Number.isFinite(context.nearestShotTiles) ? context.nearestShotTiles : 999;
    const portShelledOrMined = Boolean(context.portShelled || context.portMined);
    const linerDanger = portShelledOrMined || nearestShot <= LINER_DANGER_RADIUS_TILES;
    const leisureFlee = portShelledOrMined || nearestShot <= LEISURE_FLEE_RADIUS_TILES;

    const targetLeisure = leisureFlee ? 0 : getLeisureBoatTargetCount(context);
    const anchorWater = tileMap && context.anchor ? findNearestWaterTile(tileMap, context.anchor.x, context.anchor.y) : null;
    while (state.leisureBoats.length < targetLeisure) {
        const idx = state.leisureBoats.length;
        state.leisureBoats.push({
            id: `boat-${idx + 1}`,
            asset: LEISURE_BOAT_ASSETS[idx % LEISURE_BOAT_ASSETS.length],
            ...(anchorWater ? { x: anchorWater.x, y: anchorWater.y } : {}),
            status: "sailing",
            neutral: true,
            autoFireTargetable: false,
            radarDotColor: "white",
            blocksMilitary: false
        });
    }
    for (let i = 0; i < state.leisureBoats.length; i += 1) {
        const b = state.leisureBoats[i];
        if (tileMap && Number.isFinite(b.x) && Number.isFinite(b.y) && !isPassableGroundTile(tileMap, Math.floor(b.x), Math.floor(b.y), { kind: "boat" })) {
            const w = findNearestWaterTile(tileMap, b.x, b.y);
            if (w) { b.x = w.x; b.y = w.y; }
        }
        b.blocksMilitary = false;
        b.status = leisureFlee ? "fleeing-to-marina" : (i < targetLeisure ? "sailing" : "moored");
    }

    for (const l of state.liners) {
        if (tileMap && Number.isFinite(l.x) && Number.isFinite(l.y) && !isPassableGroundTile(tileMap, Math.floor(l.x), Math.floor(l.y), { kind: "boat" })) {
            const w = findNearestWaterTile(tileMap, l.x, l.y);
            if (w) { l.x = w.x; l.y = w.y; }
        }
        l.blocksMilitary = false;
        if (l.phase === "departed" || l.phase === "diverted") continue;
        if (linerDanger) {
            if (l.phase === "approaching") {
                l.phase = "diverted";
                l.gangwaysDown = false;
            }
            continue;
        }
        l.phaseTimerSec -= dt;
        if (l.phaseTimerSec <= 0) {
            const idx = LINER_PHASES.indexOf(l.phase);
            if (idx >= 0 && idx < LINER_PHASES.length - 1) {
                l.phase = LINER_PHASES[idx + 1];
                l.phaseTimerSec = 15;
                if (l.phase === "berthing" || l.phase === "disembarking" || l.phase === "embarking") {
                    l.gangwaysDown = true;
                    if (l.phase === "disembarking" && !l.isEvacuation) {
                        state.townIncomeEarned += 20;
                        state.townTrustEarned += 2;
                    }
                } else {
                    l.gangwaysDown = false;
                }
            }
        }
    }

    return {
        leisureSailing: state.leisureBoats.filter((b) => b.status === "sailing").length,
        leisureFleeing: leisureFlee,
        linerDanger,
        visibleCount: getVisibleCivilVessels(state).length,
        blocksMilitary: false
    };
}

export function serializeMaritimeCivil(state) {
    return JSON.stringify(state);
}

export function deserializeMaritimeCivil(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        leisureBoats: (parsed.leisureBoats || []).map((b) => ({ ...b })),
        liners: (parsed.liners || []).map((l) => ({ ...l })),
        newspaperHeadlines: [...(parsed.newspaperHeadlines || [])],
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
