/**
 * M44 — Fences, lamp posts, stalls and other small things give way to vehicles.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * `SMALL_THINGS_DATA` mirrors `public/assets/data/small-things.json`
 * (verified equal in Jest).
 */

export const SMALL_THINGS_DATA = {
    maxTankSlowdownPercent: 10,
    maxTrustLossPerMinute: 4,
    items: [
        { id: "fence", label: "Garden fence", size: 1, minWeightToBend: 2, minWeightToFlatten: 4, soldierAction: "climb", brokenSprite: "prop_fence_flat", flammable: true, soundCue: "wood_snap", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "gate", label: "Garden gate", size: 1, minWeightToBend: 2, minWeightToFlatten: 4, soldierAction: "open", brokenSprite: "prop_gate_broken", flammable: true, soundCue: "wood_snap", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "low-wall", label: "Low garden wall", size: 1, minWeightToBend: 12, minWeightToFlatten: 12, soldierAction: "climb", brokenSprite: "prop_low_wall_rubble", flammable: false, soundCue: "stone_crumb", repairTimeTownSec: 5400, repairTimeBaseSec: 240, effectOnBreak: "rubble", trustCost: 1, protected: false },
        { id: "lamp-post", label: "Lamp post", size: 1, minWeightToBend: 2, minWeightToFlatten: 8, soldierAction: "around", brokenSprite: "prop_lamp_post_bent", flammable: false, soundCue: "metal_clang", repairTimeTownSec: 5400, repairTimeBaseSec: 240, effectOnBreak: "light-out", trustCost: 2, protected: false },
        { id: "signpost", label: "Signpost", size: 1, minWeightToBend: 2, minWeightToFlatten: 6, soldierAction: "around", brokenSprite: "prop_signpost_bent", flammable: true, soundCue: "wood_snap", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "telegraph-pole", label: "Telegraph pole", size: 1, minWeightToBend: 4, minWeightToFlatten: 10, soldierAction: "around", brokenSprite: "prop_telegraph_down", flammable: true, soundCue: "wire_snap", repairTimeTownSec: 7200, repairTimeBaseSec: 300, effectOnBreak: "wire-down", trustCost: 2, protected: false },
        { id: "market-stall", label: "Market stall", size: 2, minWeightToBend: 2, minWeightToFlatten: 5, soldierAction: "around", brokenSprite: "prop_stall_broken", flammable: true, soundCue: "wood_crash", repairTimeTownSec: 3600, repairTimeBaseSec: 240, effectOnBreak: "goods-scattered", trustCost: 2, protected: false },
        { id: "cart", label: "Handcart", size: 1, minWeightToBend: 2, minWeightToFlatten: 5, soldierAction: "around", brokenSprite: "prop_cart_broken", flammable: true, soundCue: "wood_crash", repairTimeTownSec: 3600, repairTimeBaseSec: 240, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "cafe-table", label: "Cafe table", size: 1, minWeightToBend: 1, minWeightToFlatten: 3, soldierAction: "around", brokenSprite: "prop_table_broken", flammable: true, soundCue: "wood_snap", repairTimeTownSec: 1800, repairTimeBaseSec: 120, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "bench", label: "Park bench", size: 1, minWeightToBend: 2, minWeightToFlatten: 4, soldierAction: "around", brokenSprite: "prop_bench_flat", flammable: true, soundCue: "wood_snap", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "dustbin", label: "Dustbin", size: 1, minWeightToBend: 1, minWeightToFlatten: 3, soldierAction: "around", brokenSprite: "prop_dustbin_flat", flammable: false, soundCue: "tin_clatter", repairTimeTownSec: 1800, repairTimeBaseSec: 120, effectOnBreak: "none", trustCost: 0, protected: false },
        { id: "letter-box", label: "Letter box", size: 1, minWeightToBend: 2, minWeightToFlatten: 6, soldierAction: "around", brokenSprite: "prop_letterbox_bent", flammable: false, soundCue: "metal_clang", repairTimeTownSec: 5400, repairTimeBaseSec: 240, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "crate", label: "Wooden crate", size: 1, minWeightToBend: 1, minWeightToFlatten: 3, soldierAction: "around", brokenSprite: "prop_crate_splinters", flammable: true, soundCue: "wood_snap", repairTimeTownSec: 1800, repairTimeBaseSec: 120, effectOnBreak: "none", trustCost: 0, protected: false },
        { id: "barrel", label: "Barrel", size: 1, minWeightToBend: 1, minWeightToFlatten: 4, soldierAction: "around", brokenSprite: "prop_barrel_flat", flammable: true, soundCue: "wood_thud", repairTimeTownSec: 1800, repairTimeBaseSec: 120, effectOnBreak: "none", trustCost: 0, protected: false },
        { id: "fuel-barrel", label: "Fuel barrel", size: 1, minWeightToBend: 1, minWeightToFlatten: 4, soldierAction: "around", brokenSprite: "prop_fuel_barrel_burnt", flammable: true, soundCue: "fire_whoosh", repairTimeTownSec: 5400, repairTimeBaseSec: 240, effectOnBreak: "burn", trustCost: 1, protected: false },
        { id: "hydrant", label: "Fire hydrant", size: 1, minWeightToBend: 2, minWeightToFlatten: 6, soldierAction: "around", brokenSprite: "prop_hydrant_broken", flammable: false, soundCue: "water_spray", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "spray-60s", trustCost: 1, protected: false },
        { id: "water-trough", label: "Water trough", size: 1, minWeightToBend: 3, minWeightToFlatten: 8, soldierAction: "around", brokenSprite: "prop_trough_broken", flammable: false, soundCue: "stone_splash", repairTimeTownSec: 3600, repairTimeBaseSec: 240, effectOnBreak: "spray-60s", trustCost: 1, protected: false },
        { id: "washing-line", label: "Washing line", size: 1, minWeightToBend: 1, minWeightToFlatten: 2, soldierAction: "duck", brokenSprite: "prop_washing_torn", flammable: true, soundCue: "cloth_rip", repairTimeTownSec: 1800, repairTimeBaseSec: 120, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "tent", label: "Tent", size: 2, minWeightToBend: 1, minWeightToFlatten: 3, soldierAction: "enter", brokenSprite: "prop_tent_flat", flammable: true, soundCue: "cloth_rip", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "none", trustCost: 2, protected: false },
        { id: "shed", label: "Garden shed", size: 2, minWeightToBend: 6, minWeightToFlatten: 10, soldierAction: "around", brokenSprite: "prop_shed_flat", flammable: true, soundCue: "wood_crash", repairTimeTownSec: 7200, repairTimeBaseSec: 300, effectOnBreak: "rubble", trustCost: 2, protected: false },
        { id: "bicycle", label: "Parked bicycle", size: 1, minWeightToBend: 1, minWeightToFlatten: 2, soldierAction: "around", brokenSprite: "prop_bicycle_flat", flammable: false, soundCue: "metal_clang", repairTimeTownSec: 3600, repairTimeBaseSec: 180, effectOnBreak: "none", trustCost: 1, protected: false },
        { id: "gravestone", label: "Gravestone", size: 1, minWeightToBend: 999, minWeightToFlatten: 999, soldierAction: "around", brokenSprite: "prop_gravestone_intact", flammable: false, soundCue: "none", repairTimeTownSec: 0, repairTimeBaseSec: 0, effectOnBreak: "none", trustCost: 0, protected: true },
        { id: "monument", label: "Monument", size: 2, minWeightToBend: 999, minWeightToFlatten: 999, soldierAction: "around", brokenSprite: "prop_monument_intact", flammable: false, soundCue: "none", repairTimeTownSec: 0, repairTimeBaseSec: 0, effectOnBreak: "none", trustCost: 0, protected: true },
        { id: "place-of-worship", label: "Place of worship", size: 3, minWeightToBend: 999, minWeightToFlatten: 999, soldierAction: "around", brokenSprite: "prop_worship_intact", flammable: false, soundCue: "none", repairTimeTownSec: 0, repairTimeBaseSec: 0, effectOnBreak: "none", trustCost: 0, protected: true }
    ]
};

const ITEM_BY_ID = Object.freeze(
    SMALL_THINGS_DATA.items.reduce((acc, item) => {
        acc[item.id] = item;
        return acc;
    }, {})
);

export function getSmallThingDef(typeId) {
    return ITEM_BY_ID[typeId] || null;
}

export function initSmallThingsState(placements = []) {
    const things = placements.map((p, idx) => {
        const def = getSmallThingDef(p.type);
        if (!def) throw new Error(`Unknown small thing type: ${p.type}`);
        return {
            id: p.id || `${p.type}-${idx + 1}`,
            type: p.type,
            x: p.x,
            y: p.y,
            owner: p.owner || "town", // "town" | "base"
            condition: "intact", // "intact" | "bent" | "flat" | "holed"
            fallDir: null,
            lightOut: false,
            wireDown: false,
            burning: false,
            sprayTimerSec: 0,
            repairTimerSec: 0,
            lastSeenBySide: {}
        };
    });
    return {
        elapsedSec: 0,
        things,
        trustLossWindow: {}, // sideId -> { minuteIndex, lost }
        totalTrustLostBySide: {},
        events: []
    };
}

function recordTrustLoss(state, sideId, amount) {
    if (!sideId || amount <= 0) return 0;
    const minuteIndex = Math.floor(state.elapsedSec / 60);
    const cur = state.trustLossWindow[sideId];
    const window = cur && cur.minuteIndex === minuteIndex ? cur : { minuteIndex, lost: 0 };
    const allowed = Math.max(0, SMALL_THINGS_DATA.maxTrustLossPerMinute - window.lost);
    const applied = Math.min(amount, allowed);
    window.lost += applied;
    state.trustLossWindow[sideId] = window;
    state.totalTrustLostBySide[sideId] = (state.totalTrustLostBySide[sideId] || 0) + applied;
    return applied;
}

function triggerBreakEffects(thing, def, nextCondition, fallDir) {
    thing.condition = nextCondition;
    thing.fallDir = fallDir;
    thing.repairTimerSec = thing.owner === "base" ? def.repairTimeBaseSec : def.repairTimeTownSec;
    if (def.effectOnBreak === "light-out") thing.lightOut = true;
    if (def.effectOnBreak === "wire-down") thing.wireDown = true;
    if (def.effectOnBreak === "burn") thing.burning = true;
    if (def.effectOnBreak === "spray-60s") thing.sprayTimerSec = 60;
}

/**
 * Evaluate a unit/vehicle passing through `(x, y)` with width `widthTiles` and `weight`.
 * Only pieces touched by the vehicle's width fall; protected monuments force detour.
 */
export function applyVehiclePass(state, unit = {}) {
    const x = Number(unit.x) || 0;
    const y = Number(unit.y) || 0;
    const width = Math.max(0.5, Number(unit.widthTiles) || 1);
    const halfW = width / 2;
    const weight = Math.max(0.1, Number(unit.weight) || 0.2);
    const dx = Number(unit.dx) || 0;
    const dy = Number(unit.dy) || 0;
    const fallDir = { dx, dy };
    const isSoldier = Boolean(unit.isSoldier) || weight < 1;

    const affected = [];
    let mustDetour = false;
    let speedMultiplier = 1.0;

    for (const thing of state.things) {
        if (Math.abs(thing.x - x) > halfW || Math.abs(thing.y - y) > halfW) continue;
        const def = getSmallThingDef(thing.type);
        if (!def) continue;

        if (def.protected) {
            mustDetour = true;
            affected.push({ id: thing.id, type: thing.type, action: "protected-detour", pathClosed: false });
            continue;
        }
        if (thing.condition === "flat") continue;

        if (isSoldier) {
            affected.push({ id: thing.id, type: thing.type, action: def.soldierAction, pathClosed: false });
            continue;
        }

        if (weight >= def.minWeightToFlatten) {
            triggerBreakEffects(thing, def, "flat", fallDir);
            speedMultiplier = Math.max(1 - SMALL_THINGS_DATA.maxTankSlowdownPercent / 100, speedMultiplier - 0.05);
            const trustLost = thing.owner === "town" ? recordTrustLoss(state, unit.sideId, def.trustCost) : 0;
            const ev = { id: thing.id, type: thing.type, action: "flat", fallDir, soundCue: def.soundCue, brokenSprite: def.brokenSprite, trustLost, pathClosed: false };
            affected.push(ev);
            state.events.push(ev);
        } else if (weight >= def.minWeightToBend) {
            triggerBreakEffects(thing, def, "bent", fallDir);
            speedMultiplier = Math.max(1 - SMALL_THINGS_DATA.maxTankSlowdownPercent / 100, speedMultiplier - 0.04);
            const trustLost = thing.owner === "town" ? recordTrustLoss(state, unit.sideId, def.trustCost) : 0;
            const ev = { id: thing.id, type: thing.type, action: "bent", fallDir, soundCue: def.soundCue, brokenSprite: def.brokenSprite, trustLost, pathClosed: false };
            affected.push(ev);
            state.events.push(ev);
        } else {
            mustDetour = true;
            affected.push({ id: thing.id, type: thing.type, action: "detour", pathClosed: false });
        }
    }

    return { affected, mustDetour, speedMultiplier, closesPath: false };
}

/**
 * Apply a bullet or shell/blast impact using the same data table.
 */
export function applyProjectileHit(state, hit = {}) {
    const x = Number(hit.x) || 0;
    const y = Number(hit.y) || 0;
    const kind = hit.kind === "shell" || hit.kind === "blast" ? "shell" : "bullet";
    const radius = Number.isFinite(hit.radius) ? hit.radius : (kind === "shell" ? 1.5 : 0.6);
    const affected = [];

    for (const thing of state.things) {
        if (Math.hypot(thing.x - x, thing.y - y) > radius) continue;
        const def = getSmallThingDef(thing.type);
        if (!def || def.protected) continue;

        if (kind === "shell") {
            triggerBreakEffects(thing, def, "flat", { dx: thing.x - x, dy: thing.y - y });
            affected.push({ id: thing.id, type: thing.type, condition: "flat", brokenSprite: def.brokenSprite });
        } else if (def.minWeightToBend <= 2 && thing.condition === "intact") {
            triggerBreakEffects(thing, def, "holed", { dx: hit.dx || 0, dy: hit.dy || 0 });
            affected.push({ id: thing.id, type: thing.type, condition: "holed", brokenSprite: def.brokenSprite });
        }
    }
    return { affected };
}

/**
 * Update hydrant sprays and repair timers (townspeople vs base staff).
 */
export function stepSmallThings(state, dtSec) {
    const dt = Math.max(0, Number(dtSec) || 0);
    state.elapsedSec += dt;
    const repaired = [];
    for (const thing of state.things) {
        if (thing.sprayTimerSec > 0) {
            thing.sprayTimerSec = Math.max(0, thing.sprayTimerSec - dt);
        }
        if (thing.condition !== "intact" && thing.repairTimerSec > 0) {
            thing.repairTimerSec = Math.max(0, thing.repairTimerSec - dt);
            if (thing.repairTimerSec === 0) {
                thing.condition = "intact";
                thing.fallDir = null;
                thing.lightOut = false;
                thing.wireDown = false;
                thing.burning = false;
                repaired.push(thing.id);
            }
        }
    }
    return { repaired };
}

/**
 * Fog-of-war helper: players see the last observed condition, never through fog.
 */
export function observeSmallThing(thing, sideId) {
    thing.lastSeenBySide[sideId] = thing.condition;
    return thing.condition;
}

export function getVisibleSmallThingCondition(thing, sideId, hasVision = false) {
    if (hasVision) {
        thing.lastSeenBySide[sideId] = thing.condition;
        return thing.condition;
    }
    return thing.lastSeenBySide[sideId] || "intact";
}

export function serializeSmallThings(state) {
    return JSON.stringify(state);
}

export function deserializeSmallThings(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        things: (parsed.things || []).map((t) => ({
            ...t,
            fallDir: t.fallDir ? { ...t.fallDir } : null,
            lastSeenBySide: { ...(t.lastSeenBySide || {}) }
        })),
        trustLossWindow: { ...(parsed.trustLossWindow || {}) },
        totalTrustLostBySide: { ...(parsed.totalTrustLostBySide || {}) },
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
