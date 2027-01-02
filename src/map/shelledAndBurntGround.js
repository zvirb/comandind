/**
 * Shelled and burnt ground simulation helpers (M21).
 *
 * Uses `GroundState` channels:
 *   - `shelled` (2): 0 = none, 1..79 = churned earth, 80..169 = small crater, 170..255 = large/deep crater.
 *   - `burnt`   (1): 0 = none, 1..84 = patchy green regrowth, 85..159 = grey ash, 160..255 = black char.
 *   - `wet`     (0): rainwater standing in shell craters (capped at MOISTURE_RAIN_CAP = 190,
 *                    purely visual and never slows units down).
 *
 * Pure deterministic simulation module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import { canChannelMarkTerrain, GROUND_BLOCK_MASK, GROUND_BLOCK_SHIFT, GROUND_CHANNEL_INDEX } from "./GroundState.js";
import {
    getWetStepAt,
    MOISTURE_RAIN_CAP,
    MOISTURE_WET_MIN,
    WET_STEPS
} from "./wetGround.js";
import { addGroundVisualPiece } from "./tracksAndTrails.js";

const mFloor = Math.floor;
const mCeil = Math.ceil;
const mRound = Math.round;
const mMin = Math.min;
const mMax = Math.max;
const mHypot = Math.hypot;
const mImul = Math.imul;
// Mirror TileMap.TERRAIN IDs to prevent circular import TDZ with TileMap.js.
const T_SHORE = 1;
const T_GROUND = 2;
const T_EARTH = 3;
const T_ROAD = 4;
const T_TREES = 6;
const T_CRYSTAL = 7;
const CH_WET = GROUND_CHANNEL_INDEX.wet;
const CH_BURNT = GROUND_CHANNEL_INDEX.burnt;
const CH_SHELLED = GROUND_CHANNEL_INDEX.shelled;

export const SHELL_STAGES = Object.freeze({
    NONE: 0,
    CHURNED: 1,
    CRATER_SMALL: 2,
    CRATER_LARGE: 3
});

export const BURN_STAGES = Object.freeze({
    NONE: 0,
    PATCHY_GREEN: 1,
    GREY_ASH: 2,
    BLACK_CHAR: 3
});

export const SHELL_CRATER_SMALL_MIN = 80;
export const SHELL_CRATER_LARGE_MIN = 170;
export const BURN_GREY_ASH_MIN = 85;
export const BURN_BLACK_CHAR_MIN = 160;

export const DEFAULT_BATTLE_GROUND_RULES = Object.freeze({
    grassRegrowthSeconds: 420,
    earthWeatherSeconds: 650,
    rockWeatherSeconds: 900,
    rainRegrowthMultiplier: 2.5,
    dampRegrowthMultiplier: 1.35,
    craterRainFillSeconds: 25,
    craterDryMultiplier: 0.5,
    sandRockBurnCap: 135,
    bareEarthBurnCap: 185
});

const WET_BURN_MULTIPLIERS = Object.freeze([
    1.15, // 0: cracked-dry
    1.0,  // 1: normal
    0.72, // 2: damp
    0.42, // 3: wet
    0.28  // 4: mud
]);

const NONE_BLAST = Object.freeze({
    kind: "none",
    radiusTiles: 0,
    centerShelled: 0,
    edgeDamage: 0,
    thermalBurn: 0
});

function mergeRules(rules) {
    return rules && typeof rules === "object"
        ? { ...DEFAULT_BATTLE_GROUND_RULES, ...rules }
        : DEFAULT_BATTLE_GROUND_RULES;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

/** Deterministic 0..1023 roll per tile and step for fractional integer decay without float arrays. */
function stepRoll1024(tx, ty, stepSeq, salt) {
    let h = mImul(tx, 374761393) ^ mImul(ty, 668265263) ^ mImul(stepSeq | 0, 2147483647) ^ mImul(salt, 1274126177);
    h = mImul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return h & 1023;
}

/** Map a raw 0..255 `shelled` value to its visual crater stage. */
export function getShellStage(shelled) {
    if (!(shelled > 0)) return SHELL_STAGES.NONE;
    if (shelled >= SHELL_CRATER_LARGE_MIN) return SHELL_STAGES.CRATER_LARGE;
    if (shelled >= SHELL_CRATER_SMALL_MIN) return SHELL_STAGES.CRATER_SMALL;
    return SHELL_STAGES.CHURNED;
}

/** Map a raw 0..255 `burnt` value to its visual burn/regrowth stage. */
export function getBurnStage(burnt) {
    if (!(burnt > 0)) return BURN_STAGES.NONE;
    if (burnt >= BURN_BLACK_CHAR_MIN) return BURN_STAGES.BLACK_CHAR;
    if (burnt >= BURN_GREY_ASH_MIN) return BURN_STAGES.GREY_ASH;
    return BURN_STAGES.PATCHY_GREEN;
}

/** Collect tile indices currently growing farm wheat from `world.herds.farms`. */
function collectWheatTiles(world) {
    const farms = world?.herds?.farms;
    if (!farms || typeof farms.values !== "function") return null;
    let set = null;
    for (const farm of farms.values()) {
        const wheat = farm?.wheat;
        if (!Array.isArray(wheat) || wheat.length === 0) continue;
        if (!set) set = new Set();
        for (let i = 0; i < wheat.length; i++) set.add(wheat[i]);
    }
    return set;
}

/** Collect tile indices belonging to strip-mine pit rock (`pitTiles`). */
function collectPitTiles(tileMap) {
    const mines = tileMap?.stripMines;
    if (!Array.isArray(mines) || mines.length === 0) return null;
    const w = tileMap.width;
    const set = new Set();
    for (let i = 0; i < mines.length; i++) {
        const pitTiles = mines[i]?.pitTiles;
        if (!Array.isArray(pitTiles)) continue;
        for (let j = 0; j < pitTiles.length; j++) {
            const pt = pitTiles[j];
            if (pt && Number.isInteger(pt.x) && Number.isInteger(pt.y)) {
                set.add(pt.y * w + pt.x);
            }
        }
    }
    return set.size > 0 ? set : null;
}

function isTileInStripMine(tileMap, idx, pitTiles) {
    if (pitTiles) return pitTiles.has(idx);
    const mines = tileMap?.stripMines;
    if (!Array.isArray(mines) || mines.length === 0) return false;
    const w = tileMap.width;
    const tx = idx % w;
    const ty = mFloor(idx / w);
    for (let i = 0; i < mines.length; i++) {
        const site = mines[i];
        if (!site) continue;
        if (tx >= site.x && tx < site.x + site.width && ty >= site.y && ty < site.y + site.height) {
            const list = site.pitTiles;
            if (!Array.isArray(list)) return true;
            for (let j = 0; j < list.length; j++) {
                if (list[j].x === tx && list[j].y === ty) return true;
            }
        }
    }
    return false;
}

/**
 * Classify how a weapon blast marks the ground (`none` | `small` | `medium` | `large` | `superweapon`).
 * Pure small-arms, chemical mists, and non-napalm flame streams produce zero shell cratering.
 */
export function classifyWeaponBlast(weapon = null, { damage = undefined, radiusTiles = undefined, isSuperweapon = false } = {}) {
    const warhead = weapon?.warhead || null;
    const splashR = weapon?.splash?.radius;
    const r = radiusTiles !== undefined && radiusTiles !== null ? Number(radiusTiles) : (Number.isFinite(splashR) ? Number(splashR) : null);
    const dmg = damage !== undefined && damage !== null ? Number(damage) : (Number.isFinite(weapon?.damage) ? Number(weapon.damage) : 0);
    const superFlag = Boolean(isSuperweapon || weapon?.superweapon);
    const isNapalm = Boolean(weapon?.napalm);

    if (!superFlag) {
        if (warhead === "small-arms" || warhead === "chem") return NONE_BLAST;
        if (warhead === "fire" && !isNapalm && ((r ?? 0) < 1.5)) return NONE_BLAST;
        if ((r === null || r <= 0) && !weapon?.splash && dmg <= 16) return NONE_BLAST;
    }

    if (superFlag || (r ?? 0) >= 4.0 || dmg >= 400) {
        return {
            kind: "superweapon",
            radiusTiles: mMax(5.5, r ?? 6.0),
            centerShelled: 245,
            edgeDamage: 0.18,
            thermalBurn: 210
        };
    }

    if ((r ?? 0) >= 1.9 || (dmg >= 85 && Boolean(weapon?.splash || (r !== null && r > 0)))) {
        return {
            kind: "large",
            radiusTiles: mMax(2.0, r ?? 2.0),
            centerShelled: 182,
            edgeDamage: 0.22,
            thermalBurn: isNapalm ? 210 : 0
        };
    }

    if ((Boolean(weapon?.splash) && (splashR ?? 0) > 1.1)
        || (Boolean(weapon?.splash) && dmg >= 45)
        || ((r ?? 0) > 1.1 && dmg >= 25)) {
        return {
            kind: "medium",
            radiusTiles: mMax(1.25, r ?? 1.4),
            centerShelled: 108,
            edgeDamage: 0.22,
            thermalBurn: isNapalm ? 190 : 0
        };
    }

    return {
        kind: "small",
        radiusTiles: mMax(0.65, r ?? 0.75),
        centerShelled: 42,
        edgeDamage: 0.30,
        thermalBurn: isNapalm ? 160 : 0
    };
}

/**
 * Multiplier applied to incoming fire burn intensity from the tile's moisture step (0..4).
 * Wet ground and mud resist burning strongly; cracked-dry ground chars slightly faster.
 */
export function getWetnessBurnMultiplier(wetStep) {
    const idx = clamp(wetStep | 0, 0, WET_BURN_MULTIPLIERS.length - 1);
    return WET_BURN_MULTIPLIERS[idx];
}

/**
 * Per-surface burn profile: grass, wheat, and forest/brush burn fully black (cap 255),
 * bare earth caps lower (185), and sand/shore/road/crystal/pit-rock only darken (cap 135).
 */
export function getSurfaceBurnProfile(tileMap, tx, ty, {
    world = null,
    wheatTiles = undefined,
    pitTiles = undefined,
    rules = DEFAULT_BATTLE_GROUND_RULES
} = {}) {
    if (!tileMap || tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) {
        return { maxBurn: 0, multiplier: 0, isVegetated: false };
    }
    const idx = ty * tileMap.width + tx;
    const terrain = tileMap.terrain ? tileMap.terrain[idx] : tileMap.tiles?.[idx];
    if (!canChannelMarkTerrain(terrain, CH_BURNT)) {
        return { maxBurn: 0, multiplier: 0, isVegetated: false };
    }

    const cfg = mergeRules(rules);
    const hasWheat = wheatTiles ? wheatTiles.has(idx) : (collectWheatTiles(world)?.has(idx) ?? false);
    if (hasWheat) {
        return { maxBurn: 255, multiplier: 1.15, isVegetated: true };
    }
    if (terrain === T_TREES) {
        return { maxBurn: 255, multiplier: 1.10, isVegetated: true };
    }

    const inPit = isTileInStripMine(tileMap, idx, pitTiles);
    if (inPit || tileMap.biome === "desert" || terrain === T_SHORE || terrain === T_ROAD || terrain === T_CRYSTAL) {
        return { maxBurn: cfg.sandRockBurnCap, multiplier: 0.55, isVegetated: false };
    }
    if (terrain === T_GROUND) {
        return { maxBurn: 255, multiplier: 1.0, isVegetated: true };
    }
    if (terrain === T_EARTH) {
        return { maxBurn: cfg.bareEarthBurnCap, multiplier: 0.75, isVegetated: false };
    }
    return { maxBurn: cfg.sandRockBurnCap, multiplier: 0.55, isVegetated: false };
}

/**
 * Apply fire scorch marks inside `radiusTiles` of world coordinate `(worldX, worldY)`.
 * Respects surface burn ceilings (sand/rock only darken) and moisture damping (wet burns less).
 * Does not spread fire beyond the requested radius (M32/M33 handle spread separately).
 */
export function applyFireGroundMark(tileMap, worldX, worldY, {
    radiusTiles = 1.1,
    intensity = 130,
    tileSize = tileMap?.tileSize || 48,
    world = null,
    wheatTiles = undefined,
    pitTiles = undefined,
    rules = DEFAULT_BATTLE_GROUND_RULES
} = {}) {
    const ground = tileMap?.ground;
    if (!ground || !(radiusTiles > 0) || !(intensity > 0)) return 0;

    const w = tileMap.width;
    const h = tileMap.height;
    const invTile = 1 / mMax(1, tileSize);
    const cx = worldX * invTile;
    const cy = worldY * invTile;
    const minX = mMax(0, mFloor(cx - radiusTiles));
    const maxX = mMin(w - 1, mCeil(cx + radiusTiles));
    const minY = mMax(0, mFloor(cy - radiusTiles));
    const maxY = mMin(h - 1, mCeil(cy + radiusTiles));
    const cfg = mergeRules(rules);
    const resolvedWheat = wheatTiles !== undefined ? wheatTiles : collectWheatTiles(world);
    const resolvedPit = pitTiles !== undefined ? pitTiles : collectPitTiles(tileMap);
    const edgeShare = 0.25;

    let marked = 0;
    for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
            const dist = mHypot((tx + 0.5) - cx, (ty + 0.5) - cy);
            if (dist > radiusTiles + 0.001) continue;
            const radialShare = dist <= 0.55
                ? 1.0
                : mMax(edgeShare, 1 - (1 - edgeShare) * ((dist - 0.55) / mMax(0.25, radiusTiles - 0.55)));
            const profile = getSurfaceBurnProfile(tileMap, tx, ty, {
                world: null,
                wheatTiles: resolvedWheat,
                pitTiles: resolvedPit,
                rules: cfg
            });
            if (profile.maxBurn <= 0 || profile.multiplier <= 0) continue;

            const wetStep = getWetStepAt(tileMap, tx, ty);
            const delta = mRound(intensity * radialShare * profile.multiplier * getWetnessBurnMultiplier(wetStep));
            if (delta <= 0) continue;

            const prev = ground.getBurnt(tx, ty);
            const next = mMax(prev, mMin(profile.maxBurn, prev + delta));
            if (next !== prev && ground.setBurnt(tx, ty, next)) {
                marked++;
            }
        }
    }
    if (marked > 0) {
        addGroundVisualPiece(tileMap, {
            x: worldX,
            y: worldY,
            direction: 0,
            kind: "scorch",
            surface: tileMap.biome === "winter" ? "snow" : "mud",
            width: mMax(12, radiusTiles * tileSize * 1.4),
            timeMs: world?.simTimeMs ?? 0,
            fadeMs: (cfg.regrowthSeconds || 300) * 1000
        });
    }
    return marked;
}

/**
 * Apply explosion shell damage (`shelled`) around `(worldX, worldY)` scaled by weapon class.
 * Repeated hits on the same tile accumulate from churned earth -> small crater -> large crater.
 * Superweapons and napalm blasts also apply thermal scorch via `applyFireGroundMark`.
 */
export function applyExplosionGroundMark(tileMap, worldX, worldY, {
    weapon = null,
    damage = undefined,
    radiusTiles = undefined,
    centerShelled = undefined,
    edgeDamage = undefined,
    thermalBurn = undefined,
    isSuperweapon = false,
    tileSize = tileMap?.tileSize || 48,
    world = null,
    rules = DEFAULT_BATTLE_GROUND_RULES
} = {}) {
    const ground = tileMap?.ground;
    if (!ground) return 0;

    let blast;
    if (centerShelled !== undefined && centerShelled !== null) {
        blast = {
            kind: "custom",
            radiusTiles: mMax(0.5, Number(radiusTiles) || 1.0),
            centerShelled: mMax(0, mRound(Number(centerShelled) || 0)),
            edgeDamage: edgeDamage !== undefined ? clamp(Number(edgeDamage) || 0, 0, 1) : 0.25,
            thermalBurn: Number(thermalBurn) || 0
        };
    } else {
        blast = classifyWeaponBlast(weapon, { damage, radiusTiles, isSuperweapon });
    }
    if (blast.kind === "none" || blast.centerShelled <= 0 || !(blast.radiusTiles > 0)) return 0;

    const w = tileMap.width;
    const h = tileMap.height;
    const invTile = 1 / mMax(1, tileSize);
    const cx = worldX * invTile;
    const cy = worldY * invTile;
    const r = blast.radiusTiles;
    const minX = mMax(0, mFloor(cx - r));
    const maxX = mMin(w - 1, mCeil(cx + r));
    const minY = mMax(0, mFloor(cy - r));
    const maxY = mMin(h - 1, mCeil(cy + r));

    let marked = 0;
    for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
            const dist = mHypot((tx + 0.5) - cx, (ty + 0.5) - cy);
            if (dist > r + 0.001) continue;
            let delta;
            if (dist <= 0.62) {
                delta = blast.centerShelled;
            } else {
                const skirtMax = blast.kind === "superweapon"
                    ? blast.centerShelled * 0.78
                    : mMin(58, blast.centerShelled * 0.46);
                const t = mMin(1, (dist - 0.62) / mMax(0.25, r - 0.62));
                const share = 1 - (1 - blast.edgeDamage) * t;
                delta = mRound(skirtMax * share);
            }
            if (delta > 0 && ground.addShelled(tx, ty, delta)) {
                marked++;
            }
        }
    }

    const burnAmt = thermalBurn !== undefined ? Number(thermalBurn) : blast.thermalBurn;
    if (burnAmt > 0) {
        applyFireGroundMark(tileMap, worldX, worldY, {
            radiusTiles: r * (blast.kind === "superweapon" ? 1.15 : 1.05),
            intensity: burnAmt,
            tileSize,
            world,
            rules
        });
    }
    if (marked > 0 && blast.centerShelled >= 32) {
        addGroundVisualPiece(tileMap, {
            x: worldX,
            y: worldY,
            direction: 0,
            kind: "crater",
            surface: tileMap.biome === "winter" ? "snow" : "mud",
            width: mMax(14, r * tileSize * 1.1),
            timeMs: world?.simTimeMs ?? 0,
            fadeMs: 3600000
        });
    }
    return marked;
}

/**
 * True when a crater tile (`shelled >= 80`) currently holds standing rainwater.
 * Frozen winter craters stay dry/frozen instead of liquid puddles.
 */
export function isCraterWaterFilled(tileMap, tx, ty, { rainAmount = 0 } = {}) {
    const ground = tileMap?.ground;
    if (!ground || !tileMap || tileMap.wetState?.frozen) return false;
    if (ground.getShelled(tx, ty) < SHELL_CRATER_SMALL_MIN) return false;
    if (ground.getWet(tx, ty) >= MOISTURE_WET_MIN) return true;
    if (rainAmount >= 0.5) return true;
    return getWetStepAt(tileMap, tx, ty) >= WET_STEPS.WET;
}

/**
 * Amortized per-step regrowth of burnt ground and rainwater filling/drying inside craters.
 * Craters (`shelled`) never decay automatically: they remain until cleared by building placement.
 */
export function stepShelledAndBurntGround(tileMap, deltaSeconds, {
    rainAmount = 0,
    stepSeq = 0,
    maxBlocks = undefined,
    world = null,
    rules = DEFAULT_BATTLE_GROUND_RULES
} = {}) {
    const ground = tileMap?.ground;
    if (!ground || ground.blockCount === 0) return 0;
    const dt = Number(deltaSeconds) || 0;
    if (dt <= 0) return 0;

    const cfg = mergeRules(rules);
    const rain = mMax(0, Number(rainAmount) || 0);
    const ws = tileMap.wetState;
    const frozen = Boolean(ws?.frozen);
    const ambient = ws?.ambient ?? 85;
    const rainMult = rain > 0 ? (1 + (cfg.rainRegrowthMultiplier - 1) * clamp(rain, 0, 1)) : 1;
    const craterFillRate = rain > 0 ? ((MOISTURE_RAIN_CAP / mMax(1, cfg.craterRainFillSeconds)) * rain) : 0;
    const craterDryRate = (!frozen && rain <= 0)
        ? (((255 - 85) / 180) * cfg.craterDryMultiplier)
        : 0;

    const limit = maxBlocks !== undefined
        ? mMin(ground.blockCount, mMax(1, Math.trunc(maxBlocks)))
        : mMin(ground.blockCount, ground.maxBlocksPerStep || 4);
    // Scale elapsed dt by block-sampling ratio so amortized visits match real sim duration.
    const blockDt = dt * (ground.blockCount / limit);

    // Worked out at the first burnt tile: in most steps there is none
    let wheatTiles;
    let pitTiles;
    const w = tileMap.width;
    const h = tileMap.height;

    const applyProbDecay = (value, ratePerSec, tx, ty, salt) => {
        const expected = ratePerSec * blockDt;
        if (expected <= 0) return value;
        const whole = mFloor(expected);
        const frac = expected - whole;
        const dec = whole + (stepRoll1024(tx, ty, stepSeq, salt) < frac * 1024 ? 1 : 0);
        return dec > 0 ? mMax(0, value - dec) : value;
    };

    const visited = ground.step({
        maxBlocks: limit,
        cursorKey: "battle",
        wetDecay: 0,
        burntDecay: 0,
        shelledDecay: 0,
        crystalDecay: 0,
        wornDecay: 0,
        visitor: (block) => {
            const hasBurnt = block.channelCounts[CH_BURNT] > 0;
            const hasShelled = block.channelCounts[CH_SHELLED] > 0;
            if (!hasBurnt && !hasShelled) return;

            const baseTx = block.bx << GROUND_BLOCK_SHIFT;
            const baseTy = block.by << GROUND_BLOCK_SHIFT;
            const data = block.data;
            const burntBase = CH_BURNT << 10;
            const shelledBase = CH_SHELLED << 10;
            const wetBase = CH_WET << 10;

            for (let i = 0; i < 1024; i++) {
                const tx = baseTx + (i & GROUND_BLOCK_MASK);
                const ty = baseTy + (i >> GROUND_BLOCK_SHIFT);
                if (tx >= w || ty >= h) continue;

                if (hasBurnt) {
                    const bv = data[burntBase | i];
                    if (bv > 0) {
                        if (wheatTiles === undefined) {
                            wheatTiles = collectWheatTiles(world);
                            pitTiles = collectPitTiles(tileMap);
                        }
                        const profile = getSurfaceBurnProfile(tileMap, tx, ty, {
                            world: null,
                            wheatTiles,
                            pitTiles,
                            rules: cfg
                        });
                        let baseRate;
                        if (profile.isVegetated) {
                            baseRate = 255 / mMax(1, cfg.grassRegrowthSeconds);
                        } else if (profile.maxBurn > cfg.sandRockBurnCap) {
                            baseRate = cfg.bareEarthBurnCap / mMax(1, cfg.earthWeatherSeconds);
                        } else {
                            baseRate = cfg.sandRockBurnCap / mMax(1, cfg.rockWeatherSeconds);
                        }
                        let mult = rainMult;
                        if (frozen) {
                            mult = 0.25;
                        } else if (rain <= 0) {
                            const wetStep = getWetStepAt(tileMap, tx, ty);
                            if (wetStep >= WET_STEPS.DAMP) mult = cfg.dampRegrowthMultiplier;
                        }
                        const nextBv = applyProbDecay(bv, baseRate * mult, tx, ty, 313);
                        if (nextBv !== bv) {
                            ground.setBurnt(tx, ty, nextBv);
                            if (block.nonZero === 0) return;
                        }
                    }
                }

                if (hasShelled && !frozen) {
                    const sv = data[shelledBase | i];
                    if (sv >= SHELL_CRATER_SMALL_MIN) {
                        const curWet = data[wetBase | i];
                        if (rain > 0) {
                            if (curWet < MOISTURE_RAIN_CAP) {
                                const expected = craterFillRate * blockDt;
                                const whole = mFloor(expected);
                                const frac = expected - whole;
                                const inc = whole + (stepRoll1024(tx, ty, stepSeq, 619) < frac * 1024 ? 1 : 0);
                                if (inc > 0) {
                                    ground.setWet(tx, ty, mMin(MOISTURE_RAIN_CAP, curWet + inc));
                                }
                            }
                        } else if (curWet > ambient && curWet <= MOISTURE_RAIN_CAP) {
                            const nextWet = mMax(mRound(ambient), applyProbDecay(curWet, craterDryRate, tx, ty, 827));
                            if (nextWet !== curWet) {
                                ground.setWet(tx, ty, nextWet);
                            }
                        }
                    }
                }
            }
        }
    });

    return visited;
}
