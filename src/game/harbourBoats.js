/**
 * TW46 — Harbour police boats and fireboats: water patrols, sea rescues and waterfront fires.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

import { findNearestWaterTile, isPassableGroundTile } from "./townWays.js";

export const PIER_ASSET = "n-1950-marine-fire-police-pier";
export const FIREBOAT_ASSET = "n-1950-fireboat";
export const POLICE_BOAT_ASSET = "n-1950-police-boat";
export const GUNFIRE_HOLD_OFF_TILES = 10;
export const QUIET_RESUME_SEC = 15;

export function getHarbourBoatAllocation(size = "big-town") {
    if (size === "major-city") return { fireboats: 2, policeBoats: 2 };
    if (size === "big-town") return { fireboats: 1, policeBoats: 1 };
    return { fireboats: 0, policeBoats: 0 };
}

export function initHarbourBoatsState(options = {}) {
    const size = options.size || "big-town";
    const alloc = getHarbourBoatAllocation(size);
    const tileMap = options.tileMap || null;
    const rawPier = options.pier || { x: 10, y: 10 };
    const snapWater = (x, y) => {
        if (!tileMap) return { x, y };
        if (isPassableGroundTile(tileMap, Math.floor(x), Math.floor(y), { kind: "boat" })) return { x, y };
        const found = findNearestWaterTile(tileMap, x, y);
        return found ? { x: found.x, y: found.y } : { x, y };
    };
    const pier = snapWater(rawPier.x, rawPier.y);
    const vessels = [];

    for (let i = 0; i < alloc.fireboats; i += 1) {
        const pos = snapWater(pier.x + i, pier.y);
        vessels.push({
            id: `fireboat-${i + 1}`,
            kind: "fireboat",
            asset: FIREBOAT_ASSET,
            x: pos.x,
            y: pos.y,
            status: "docked", // "docked" | "responding" | "spraying" | "holding-off" | "retreating"
            needsHydrantRefill: false,
            twinMonitorsActive: false,
            quietTimerSec: 0,
            targetFireId: null,
            neutral: true,
            commandable: false,
            autoFireTargetable: false,
            blocksMilitary: false
        });
    }
    for (let i = 0; i < alloc.policeBoats; i += 1) {
        const pos = snapWater(pier.x + 2 + i, pier.y);
        vessels.push({
            id: `police-boat-${i + 1}`,
            kind: "police-boat",
            asset: POLICE_BOAT_ASSET,
            x: pos.x,
            y: pos.y,
            status: "patrolling",
            escortingId: null,
            rescuedSwimmers: 0,
            clearedCivilianIds: [],
            neutral: true,
            commandable: false,
            autoFireTargetable: false,
            blocksMilitary: false
        });
    }

    return {
        townId: options.townId || "town-1",
        size,
        pierAsset: PIER_ASSET,
        pier,
        vessels,
        fires: [],
        rescuedSwimmersTotal: 0,
        events: []
    };
}

export function reportWaterfrontFire(state, fire = {}) {
    const entry = {
        id: fire.id || `fire-${state.fires.length + 1}`,
        kind: fire.kind || "shore-building", // "shore-building" | "pier" | "quay" | "oil-slick" | "damaged-ship"
        x: Number.isFinite(fire.x) ? fire.x : 14,
        y: Number.isFinite(fire.y) ? fire.y : 10,
        intensity: Number.isFinite(fire.intensity) ? fire.intensity : 100,
        extinguished: false
    };
    state.fires.push(entry);
    return entry;
}

export function filterAutoFireHarbourBoats(candidates = []) {
    return candidates.filter((v) => v && !(v.neutral && v.autoFireTargetable === false));
}

export function issueAttackHarbourBoatOrder(state, vesselId, sideId, { confirmed = false, allTownIds = ["town-1", "town-2"] } = {}) {
    if (!confirmed) {
        return {
            ok: false,
            requiresWarning: true,
            warningMessage: "Target is a neutral harbour service boat. Destroying it hurts trust in every town."
        };
    }
    const idx = state.vessels.findIndex((v) => v.id === vesselId);
    if (idx < 0) return { ok: false, reason: "Vessel not found" };
    state.vessels.splice(idx, 1);
    const trustLossByTown = {};
    for (const tid of allTownIds) trustLossByTown[tid] = -20;
    state.events.push({ type: "harbour-boat-destroyed", vesselId, sideId });
    return { ok: true, trustLossByTown };
}

export function stepHarbourBoats(state, dtSec, context = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    const tileMap = context.tileMap || null;
    const gunfireSpots = Array.isArray(context.gunfireSpots) ? context.gunfireSpots : [];
    const swimmers = Array.isArray(context.swimmers) ? context.swimmers : [];
    const militaryNear = Boolean(context.militaryShipsNear);
    const civilianCraftIds = Array.isArray(context.civilianCraftIds) ? context.civilianCraftIds : [];
    const shotAtIds = new Set(context.shotAtVesselIds || []);

    const activeFire = state.fires.find((f) => !f.extinguished);

    for (const v of state.vessels) {
        if (tileMap && !isPassableGroundTile(tileMap, Math.floor(v.x), Math.floor(v.y), { kind: "boat" })) {
            const water = findNearestWaterTile(tileMap, v.x, v.y);
            if (water) {
                v.x = water.x;
                v.y = water.y;
            }
        }
        v.blocksMilitary = false;

        if (v.kind === "fireboat") {
            if (shotAtIds.has(v.id)) {
                v.status = "retreating";
                v.twinMonitorsActive = false;
                v.quietTimerSec = 0;
                state.events.push({ type: "fireboat-retreated", vesselId: v.id });
                continue;
            }
            if (v.status === "retreating") {
                if (gunfireSpots.length === 0) {
                    v.quietTimerSec += dt;
                    if (v.quietTimerSec >= QUIET_RESUME_SEC) {
                        v.status = activeFire ? "spraying" : "docked";
                        v.quietTimerSec = 0;
                    }
                } else {
                    v.quietTimerSec = 0;
                }
                continue;
            }
            if (!activeFire) {
                v.status = "docked";
                v.twinMonitorsActive = false;
                v.targetFireId = null;
                continue;
            }
            const tooCloseToGunfire = gunfireSpots.some(
                (g) => Math.hypot(g.x - activeFire.x, g.y - activeFire.y) < GUNFIRE_HOLD_OFF_TILES
            );
            if (tooCloseToGunfire) {
                v.status = "holding-off";
                v.twinMonitorsActive = false;
                continue;
            }
            v.targetFireId = activeFire.id;
            v.status = "spraying";
            v.twinMonitorsActive = true;
            activeFire.intensity = Math.max(0, activeFire.intensity - dt * 25);
            if (activeFire.intensity <= 0) {
                activeFire.extinguished = true;
                v.twinMonitorsActive = false;
                v.status = "docked";
                state.events.push({ type: "fire-extinguished", fireId: activeFire.id, kind: activeFire.kind });
            }
        } else if (v.kind === "police-boat") {
            if (militaryNear) {
                v.status = "clearing-lane";
                v.clearedCivilianIds = [...civilianCraftIds];
            } else {
                v.status = "patrolling";
                v.clearedCivilianIds = [];
            }
            if (context.escortTargetId) v.escortingId = context.escortTargetId;
            for (const sw of swimmers) {
                if (!sw.rescued) {
                    sw.rescued = true;
                    v.rescuedSwimmers += 1;
                    state.rescuedSwimmersTotal += 1;
                    state.events.push({ type: "swimmer-rescued", swimmerId: sw.id, ref: "U42" });
                }
            }
        }
    }

    return {
        extinguishedCount: state.fires.filter((f) => f.extinguished).length,
        rescuedSwimmersTotal: state.rescuedSwimmersTotal,
        blocksMilitary: false
    };
}

export function serializeHarbourBoats(state) {
    return JSON.stringify(state);
}

export function deserializeHarbourBoats(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        pier: { ...parsed.pier },
        vessels: (parsed.vessels || []).map((v) => ({
            ...v,
            ...(v.clearedCivilianIds ? { clearedCivilianIds: [...v.clearedCivilianIds] } : {})
        })),
        fires: (parsed.fires || []).map((f) => ({ ...f })),
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
