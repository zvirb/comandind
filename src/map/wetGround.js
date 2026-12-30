/**
 * Wet ground, mud, and dry ground simulation (M20).
 *
 * Five steps per tile on the 0..255 moisture scale:
 *   0 = cracked-dry (sun-baked, desert start)
 *   1 = normal      (temperate start; frozen winter start never turns to mud)
 *   2 = damp        (always at least damp beside water)
 *   3 = wet         (rain alone brings soil to wet, ~60s default)
 *   4 = mud         (only plain ground/earth churned by units while wet; never roads, sand, or frozen)
 *
 * Pure deterministic simulation module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import { TERRAIN } from "./TileMap.js";
import { getWetlandSwampMultiplier, isWetlandBiome } from "./wetlandRegion.js";

export const WET_STEPS = Object.freeze({
    CRACKED_DRY: 0,
    NORMAL: 1,
    DAMP: 2,
    WET: 3,
    MUD: 4
});

export const WET_STEP_NAMES = Object.freeze([
    "cracked-dry",
    "normal",
    "damp",
    "wet",
    "mud"
]);

export const MOISTURE_CRACKED_MAX = 44;
export const MOISTURE_NORMAL_DEFAULT = 85;
export const MOISTURE_DAMP_MIN = 120;
export const MOISTURE_WET_MIN = 170;
export const MOISTURE_MUD_MIN = 205;
export const MOISTURE_RAIN_CAP = 190; // rain alone makes ground wet, never muddy

export const DEFAULT_WET_GROUND_RULES = Object.freeze({
    rainToWetSeconds: 60,
    dryToNormalSeconds: 180,
    sunToCrackedSeconds: 240,
    mudDrySeconds: 180,
    churnPerSecond: Object.freeze({
        wheeled: 36,
        tracked: 48,
        infantry: 8
    }),
    mudSpeedMultiplier: Object.freeze({
        wheeled: 0.42,
        infantry: 0.78,
        tracked: 0.85,
        amphibious: 0.85,
        ship: 1.0,
        air: 1.0
    }),
    wetSpeedMultiplier: Object.freeze({
        wheeled: 0.86,
        infantry: 0.94,
        tracked: 0.96,
        amphibious: 0.96,
        ship: 1.0,
        air: 1.0
    })
});

function mergeRules(rules) {
    return rules && typeof rules === "object" ? rules : DEFAULT_WET_GROUND_RULES;
}

/** Starting moisture state for a climate biome. */
export function climateInitialWetState(biome = "temperate") {
    if (biome === "desert") {
        return { ambient: 15, frozen: false, mudDryCarry: 0, churnCarry: 0 };
    }
    if (biome === "winter") {
        return { ambient: MOISTURE_NORMAL_DEFAULT, frozen: true, mudDryCarry: 0, churnCarry: 0 };
    }
    if (biome === "wetland") {
        return { ambient: 135, frozen: false, mudDryCarry: 0, churnCarry: 0 };
    }
    return { ambient: MOISTURE_NORMAL_DEFAULT, frozen: false, mudDryCarry: 0, churnCarry: 0 };
}

/** Normalize a serialized or partial wetState object safely. */
export function normalizeWetState(raw, biome = "temperate") {
    const base = climateInitialWetState(biome);
    if (!raw || typeof raw !== "object") return base;
    const ambient = Number.isFinite(raw.ambient) ? Math.max(0, Math.min(255, raw.ambient)) : base.ambient;
    return {
        ambient,
        frozen: typeof raw.frozen === "boolean" ? raw.frozen : base.frozen,
        mudDryCarry: Number.isFinite(raw.mudDryCarry) ? Math.max(0, raw.mudDryCarry) : 0,
        churnCarry: Number.isFinite(raw.churnCarry) ? Math.max(0, raw.churnCarry) : 0
    };
}

/** True iff any of the 8 surrounding tiles (cardinal or diagonal) is `TERRAIN.WATER`. */
export function isBesideWater(tileMap, tx, ty) {
    if (!tileMap) return false;
    const w = tileMap.width;
    const h = tileMap.height;
    const terrain = tileMap.terrain;
    for (let dy = -1; dy <= 1; dy++) {
        const ny = ty + dy;
        if (ny < 0 || ny >= h) continue;
        const row = ny * w;
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = tx + dx;
            if (nx < 0 || nx >= w) continue;
            if (terrain[row + nx] === TERRAIN.WATER) return true;
        }
    }
    return false;
}

/** True iff this terrain + biome can turn into mud when wet and churned by units. */
export function canTerrainTurnMuddy(terrain, biome = "temperate", frozen = false) {
    if (frozen || biome === "desert") return false;
    return terrain === TERRAIN.GROUND || terrain === TERRAIN.EARTH;
}

/** Map a raw 0..255 moisture value to one of the five `WET_STEPS` respecting terrain & climate. */
export function moistureToStep(moisture, { terrain = TERRAIN.GROUND, biome = "temperate", frozen = false } = {}) {
    if (terrain === TERRAIN.WATER || terrain === TERRAIN.CLIFF || terrain === TERRAIN.BRIDGE) {
        return WET_STEPS.NORMAL;
    }
    let step;
    if (moisture >= MOISTURE_MUD_MIN) {
        step = WET_STEPS.MUD;
    } else if (moisture >= MOISTURE_WET_MIN) {
        step = WET_STEPS.WET;
    } else if (moisture >= MOISTURE_DAMP_MIN) {
        step = WET_STEPS.DAMP;
    } else if (moisture > MOISTURE_CRACKED_MAX) {
        step = WET_STEPS.NORMAL;
    } else {
        step = WET_STEPS.CRACKED_DRY;
    }

    if (frozen) {
        // Frozen ground never cracks dry or turns to mud
        return step === WET_STEPS.MUD ? WET_STEPS.WET : Math.max(WET_STEPS.NORMAL, step);
    }
    if (terrain === TERRAIN.ROAD) {
        // Roads get wet, never muddy or cracked dry
        return Math.min(WET_STEPS.WET, Math.max(WET_STEPS.NORMAL, step));
    }
    if (step === WET_STEPS.MUD && !canTerrainTurnMuddy(terrain, biome, frozen)) {
        // Sand/desert/shore/trees/crystal soak water up and only get darker (wet), never mud
        return WET_STEPS.WET;
    }
    return step;
}

/** Effective wet step (0..4) at tile `(tx, ty)`. Works on `TileMap` or renderer grid+ground adapter. */
export function getWetStepAt(tileMap, tx, ty, wetState = null) {
    if (!tileMap || tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) {
        return WET_STEPS.NORMAL;
    }
    const idx = ty * tileMap.width + tx;
    const terrain = tileMap.terrain ? tileMap.terrain[idx] : tileMap.tiles[idx];
    const biome = tileMap.biome || "temperate";
    const ws = wetState ?? tileMap.wetState ?? climateInitialWetState(biome);
    let m = ws.ambient;
    if (!ws.frozen && isBesideWater(tileMap, tx, ty)) {
        m = Math.max(m, MOISTURE_DAMP_MIN + 10);
    }
    const tileWet = tileMap.ground ? tileMap.ground.getWet(tx, ty) : 0;
    if (tileWet > 0) {
        m = Math.max(m, tileWet);
    }
    return moistureToStep(m, { terrain, biome, frozen: ws.frozen });
}

/** Soft-ground speed multiplier for `movementClass` at `(tx, ty)` (M20 / M15). */
export function getSoftGroundSpeedMultiplier(tileMap, tx, ty, movementClass, rules = DEFAULT_WET_GROUND_RULES) {
    if (!tileMap || movementClass === "air" || movementClass === "ship") return 1;
    if (tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) return 1;
    const terrain = tileMap.terrain ? tileMap.terrain[ty * tileMap.width + tx] : tileMap.tiles[ty * tileMap.width + tx];
    // A road or bridge is always the safe way
    if (terrain === TERRAIN.ROAD || terrain === TERRAIN.BRIDGE) return 1;
    const cfg = mergeRules(rules);
    let step = getWetStepAt(tileMap, tx, ty);
    if (tileMap.ground && typeof tileMap.ground.getShelled === "function" && tileMap.ground.getShelled(tx, ty) >= 80) {
        const tileWet = tileMap.ground.getWet(tx, ty);
        if (tileWet > 0 && tileWet <= MOISTURE_RAIN_CAP) {
            // Crater rainwater is visual only (M21): ignore tile-local standing water for speed
            step = getWetStepAt({ ...tileMap, ground: null }, tx, ty, tileMap.wetState);
        }
    }
    if (isWetlandBiome(tileMap.biome) && step >= WET_STEPS.DAMP && (terrain === TERRAIN.GROUND || terrain === TERRAIN.EARTH || terrain === TERRAIN.SHORE)) {
        return getWetlandSwampMultiplier(movementClass);
    }
    if (step === WET_STEPS.MUD) {
        return cfg.mudSpeedMultiplier?.[movementClass] ?? 1;
    }
    if (step === WET_STEPS.WET) {
        return cfg.wetSpeedMultiplier?.[movementClass] ?? 1;
    }
    return 1;
}

/**
 * Single weather entry point (called by M15 with `rainAmount >= 0` and elapsed `deltaSeconds`).
 *   - ~60s of rain (rainAmount = 1) turns normal ground wet (never mud alone).
 *   - ~180s of dry weather returns wet ground back to normal.
 *   - Longer sun dries ground down to cracked-dry.
 *   - Frozen winter ground stays frozen and never turns to mud.
 */
export function stepWeatherMoisture(tileMap, rainAmount, deltaSeconds, rules = DEFAULT_WET_GROUND_RULES) {
    if (!tileMap) return { ambient: MOISTURE_NORMAL_DEFAULT, step: WET_STEPS.NORMAL, changedStep: false };
    const cfg = mergeRules(rules);
    if (!tileMap.wetState) {
        tileMap.wetState = climateInitialWetState(tileMap.biome);
    }
    const ws = tileMap.wetState;
    const dt = Math.max(0, Number(deltaSeconds) || 0);
    const rain = Math.max(0, Number(rainAmount) || 0);
    const prevStep = moistureToStep(ws.ambient, { terrain: TERRAIN.GROUND, biome: tileMap.biome, frozen: ws.frozen });

    if (rain > 0) {
        if (!ws.frozen) {
            const wetSpan = MOISTURE_WET_MIN - MOISTURE_NORMAL_DEFAULT; // 85
            const rate = (wetSpan / Math.max(1, cfg.rainToWetSeconds || 60)) * rain;
            ws.ambient = Math.min(MOISTURE_RAIN_CAP, ws.ambient + rate * dt);
        }
        ws.mudDryCarry = 0;
        tileMap.ground?.setDecayRates?.({ wet: 0 });
    } else if (dt > 0) {
        const wetSpan = MOISTURE_WET_MIN - MOISTURE_NORMAL_DEFAULT; // 85
        if (ws.ambient > MOISTURE_NORMAL_DEFAULT) {
            const dryRate = wetSpan / Math.max(1, cfg.dryToNormalSeconds || 180);
            ws.ambient = Math.max(MOISTURE_NORMAL_DEFAULT, ws.ambient - dryRate * dt);
        } else if (!ws.frozen && ws.ambient > 0) {
            const sunRate = MOISTURE_NORMAL_DEFAULT / Math.max(1, cfg.sunToCrackedSeconds || 240);
            ws.ambient = Math.max(0, ws.ambient - sunRate * dt);
        }

        // Dry sparse mud/wet tile marks smoothly over mudDrySeconds without allocating empty blocks
        if (tileMap.ground && tileMap.ground.blockCount > 0) {
            const mudSpan = 255 - MOISTURE_NORMAL_DEFAULT;
            ws.mudDryCarry = (ws.mudDryCarry || 0) + (mudSpan / Math.max(1, cfg.mudDrySeconds || 180)) * dt;
            const wholeDecay = Math.floor(ws.mudDryCarry);
            if (wholeDecay >= 1) {
                ws.mudDryCarry -= wholeDecay;
                tileMap.ground.step({
                    cursorKey: "wet",
                    wetDecay: 0,
                    burntDecay: 0,
                    shelledDecay: 0,
                    crystalDecay: 0,
                    wornDecay: 0,
                    maxBlocks: tileMap.ground.blockCount,
                    visitor: (block) => {
                        if (block.channelCounts[0] === 0) return;
                        const data = block.data;
                        const hasCraters = block.channelCounts[2] > 0;
                        const baseTx = block.bx << 5;
                        const baseTy = block.by << 5;
                        for (let i = 0; i < 1024; i++) {
                            const val = data[i];
                            if (val === 0) continue;
                            if (hasCraters && data[2048 | i] >= 80 && val <= MOISTURE_RAIN_CAP) continue;
                            const tx = baseTx + (i & 31);
                            const ty = baseTy + (i >> 5);
                            tileMap.ground.setWet(tx, ty, val > wholeDecay ? val - wholeDecay : 0);
                            if (block.nonZero === 0) return;
                        }
                    }
                });
            }
        } else {
            ws.mudDryCarry = 0;
        }
    }

    const step = moistureToStep(ws.ambient, { terrain: TERRAIN.GROUND, biome: tileMap.biome, frozen: ws.frozen });
    return {
        ambient: ws.ambient,
        step,
        changedStep: step !== prevStep
    };
}

/**
 * Churn soil at `(tx, ty)` when a moving ground unit drives across it.
 * Only wet plain ground or earth turns to mud; sand/desert, roads, and frozen ground never do.
 * Returns `true` iff the tile crossed into `WET_STEPS.MUD`.
 */
export function churnGroundAt(tileMap, tx, ty, movementClass, deltaSeconds, rules = DEFAULT_WET_GROUND_RULES) {
    if (!tileMap?.ground || movementClass === "air" || movementClass === "ship") return false;
    if (tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) return false;
    if (!tileMap.wetState) tileMap.wetState = climateInitialWetState(tileMap.biome);
    const ws = tileMap.wetState;
    if (ws.frozen || tileMap.biome === "desert") return false;

    const terrain = tileMap.terrain[ty * tileMap.width + tx];
    if (!canTerrainTurnMuddy(terrain, tileMap.biome, ws.frozen)) return false;

    const prevStep = getWetStepAt(tileMap, tx, ty, ws);
    if (prevStep < WET_STEPS.WET) return false;

    const cfg = mergeRules(rules);
    const rate = cfg.churnPerSecond?.[movementClass] ?? 0;
    const dt = Math.max(0, Number(deltaSeconds) || 0);
    if (rate <= 0 || dt <= 0) return false;

    const current = tileMap.ground.getWet(tx, ty);
    if (current >= 255) return false;

    const rawDelta = rate * dt;
    let delta;
    if (rawDelta >= 1) {
        delta = Math.round(rawDelta);
    } else {
        ws.churnCarry = (ws.churnCarry || 0) + rawDelta;
        if (ws.churnCarry < 1) return false;
        delta = Math.floor(ws.churnCarry);
        ws.churnCarry -= delta;
    }

    const base = Math.max(current, Math.round(ws.ambient));
    const next = Math.min(255, base + delta);
    if (next <= current) return false;
    tileMap.ground.setWet(tx, ty, next);
    const nextStep = moistureToStep(next, { terrain, biome: tileMap.biome, frozen: ws.frozen });
    return prevStep !== WET_STEPS.MUD && nextStep === WET_STEPS.MUD;
}
