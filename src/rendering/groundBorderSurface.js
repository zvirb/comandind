/**
 * Continuous world-space procedural border and macro-tone surface renderer (M60).
 *
 * Replaces flat per-tile tint steps and repeating round stamp discs with a
 * seamless bilinearly sampled overlay aligned strictly to world coordinates:
 *  - Slow 10-20 tile interior lightness wave (continuous across land & plateaus)
 *  - Shared-border lightness and warmth convergence between grass and dirt/shore
 *  - Irregular 1-2 tile bare spots in grass and grassy tongues in dirt
 *  - Subtle climate-matched gravel/talus skirt hugging cliffs and outer pit rims
 *  - Shared uneven border kernel for GroundState (wet, burnt, worn) and PL25 warming
 *
 * Pure deterministic pixel buffer logic: zero PIXI, DOM, Math.random, or wall-clock calls.
 */

import { TERRAIN } from "../map/TileMap.js";
import { borderHash2D, groundMacroFieldAt, seedSalt } from "../map/groundBorder.js";
import { districtTintRgb } from "../map/miningDistricts.js";

// Capture TERRAIN ids, Math methods, and typed-array constructors at module scope
// so Jest's vm.Context property interceptor is never hit inside hot loops.
const T_WATER = TERRAIN.WATER;
const T_SHORE = TERRAIN.SHORE;
const T_GROUND = TERRAIN.GROUND;
const T_EARTH = TERRAIN.EARTH;
const T_ROAD = TERRAIN.ROAD;
const T_CLIFF = TERRAIN.CLIFF;
const T_TREES = TERRAIN.TREES;
const T_CRYSTAL = TERRAIN.CRYSTAL;
const T_BRIDGE = TERRAIN.BRIDGE;

const LocalMath = globalThis.Math;
const mAbs = LocalMath.abs;
const mMax = LocalMath.max;
const mMin = LocalMath.min;
const mRound = LocalMath.round;

const F32 = globalThis.Float32Array;
const U8 = globalThis.Uint8Array;
const U8C = globalThis.Uint8ClampedArray;
const LocalSet = globalThis.Set;

/** Sub-texels per tile (4 px per texel at tileSize=48, matching DS15 §1 >= 2 px detail). */
export const GROUND_BORDER_SUB = 12;
const PAD_TILES = 4;

/** Climate-matched DS03 palettes derived from scripts/art/terrainTiles.js. */
export const GROUND_BORDER_PALETTES = Object.freeze({
    temperate: Object.freeze({
        ground: Object.freeze([90, 102, 72]),
        earth: Object.freeze([106, 94, 75]),
        shore: Object.freeze([120, 111, 91]),
        rock: Object.freeze([112, 107, 96]),
        sunLight: Object.freeze([148, 146, 98]),
        coolShade: Object.freeze([44, 54, 36]),
        wetTint: Object.freeze([54, 58, 52]),
        burntTint: Object.freeze([24, 21, 19]),
        warmTint: Object.freeze([138, 121, 86]),
        crystalGrey: Object.freeze([94, 100, 102]),
        screeMaxAlpha: 0.22
    }),
    desert: Object.freeze({
        ground: Object.freeze([154, 133, 98]),
        earth: Object.freeze([134, 110, 81]),
        shore: Object.freeze([126, 114, 89]),
        rock: Object.freeze([144, 123, 94]),
        sunLight: Object.freeze([196, 172, 130]),
        coolShade: Object.freeze([104, 82, 56]),
        wetTint: Object.freeze([84, 70, 52]),
        burntTint: Object.freeze([46, 39, 32]),
        warmTint: Object.freeze([172, 148, 108]),
        crystalGrey: Object.freeze([124, 122, 118]),
        screeMaxAlpha: 0.17
    }),
    winter: Object.freeze({
        ground: Object.freeze([159, 168, 176]),
        earth: Object.freeze([134, 145, 155]),
        shore: Object.freeze([109, 120, 130]),
        rock: Object.freeze([142, 151, 160]),
        sunLight: Object.freeze([186, 195, 204]),
        coolShade: Object.freeze([96, 108, 120]),
        wetTint: Object.freeze([86, 98, 110]),
        burntTint: Object.freeze([48, 50, 54]),
        warmTint: Object.freeze([148, 146, 132]),
        crystalGrey: Object.freeze([132, 142, 152]),
        screeMaxAlpha: 0.15
    }),
    wetland: Object.freeze({
        ground: Object.freeze([76, 89, 60]),
        earth: Object.freeze([89, 75, 56]),
        shore: Object.freeze([106, 94, 70]),
        rock: Object.freeze([79, 75, 62]),
        sunLight: Object.freeze([122, 130, 86]),
        coolShade: Object.freeze([38, 44, 30]),
        wetTint: Object.freeze([48, 52, 42]),
        burntTint: Object.freeze([22, 20, 18]),
        warmTint: Object.freeze([120, 106, 72]),
        crystalGrey: Object.freeze([84, 92, 90]),
        screeMaxAlpha: 0.20
    })
});

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function fastFloor(v) {
    const i = v | 0;
    return v < i ? i - 1 : i;
}

function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

function valueNoise2D(x, y, salt) {
    const ix = fastFloor(x);
    const iy = fastFloor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = borderHash2D(ix, iy, salt);
    const b = borderHash2D(ix + 1, iy, salt);
    const c = borderHash2D(ix, iy + 1, salt);
    const d = borderHash2D(ix + 1, iy + 1, salt);
    const top = a + (b - a) * ux;
    return top + (c + (d - c) * ux - top) * uy;
}

function fbm2D(x, y, salt) {
    return valueNoise2D(x, y, salt) * 0.62
        + valueNoise2D(x * 2.07 + 13.7, y * 2.07 - 9.3, salt + 101) * 0.26
        + valueNoise2D(x * 4.13 - 5.1, y * 4.13 + 17.9, salt + 211) * 0.12;
}

/** Two separable [0.25, 0.5, 0.25] smoothing passes over a padded field. */
function smoothField(buf, tmp, pw, ph) {
    for (let pass = 0; pass < 2; pass++) {
        // Horizontal pass: buf -> tmp
        for (let y = 0; y < ph; y++) {
            const row = y * pw;
            for (let x = 0; x < pw; x++) {
                const xl = x > 0 ? x - 1 : 0;
                const xr = x + 1 < pw ? x + 1 : pw - 1;
                tmp[row + x] = buf[row + xl] * 0.25 + buf[row + x] * 0.5 + buf[row + xr] * 0.25;
            }
        }
        // Vertical pass: tmp -> buf
        for (let y = 0; y < ph; y++) {
            const yu = (y > 0 ? y - 1 : 0) * pw;
            const yc = y * pw;
            const yd = (y + 1 < ph ? y + 1 : ph - 1) * pw;
            for (let x = 0; x < pw; x++) {
                buf[yc + x] = tmp[yu + x] * 0.25 + tmp[yc + x] * 0.5 + tmp[yd + x] * 0.25;
            }
        }
    }
}

/** One separable [0.20, 0.60, 0.20] smoothing pass so isolated 1x1 marks stay softly visible with feathered borders. */
function smoothFieldOnce(buf, tmp, pw, ph) {
    for (let y = 0; y < ph; y++) {
        const row = y * pw;
        for (let x = 0; x < pw; x++) {
            const xl = x > 0 ? x - 1 : 0;
            const xr = x + 1 < pw ? x + 1 : pw - 1;
            tmp[row + x] = buf[row + xl] * 0.2 + buf[row + x] * 0.6 + buf[row + xr] * 0.2;
        }
    }
    for (let y = 0; y < ph; y++) {
        const yu = (y > 0 ? y - 1 : 0) * pw;
        const yc = y * pw;
        const yd = (y + 1 < ph ? y + 1 : ph - 1) * pw;
        for (let x = 0; x < pw; x++) {
            buf[yc + x] = tmp[yu + x] * 0.2 + tmp[yc + x] * 0.6 + tmp[yd + x] * 0.2;
        }
    }
}

function sampleBilinear(buf, pw, ph, fx, fy) {
    const cx = clamp(fx, 0, pw - 1.0001);
    const cy = clamp(fy, 0, ph - 1.0001);
    const ix = fastFloor(cx);
    const iy = fastFloor(cy);
    const ix1 = ix + 1 < pw ? ix + 1 : pw - 1;
    const iy1 = iy + 1 < ph ? iy + 1 : ph - 1;
    const u = cx - ix;
    const v = cy - iy;
    const r0 = iy * pw;
    const r1 = iy1 * pw;
    const a = buf[r0 + ix];
    const b = buf[r0 + ix1];
    const c = buf[r1 + ix];
    const d = buf[r1 + ix1];
    const top = a + (b - a) * u;
    return top + (c + (d - c) * u - top) * v;
}

const MINE_SETS_CACHE = new WeakMap();

/** How strongly the ground shows its kind of country (M53): rust-red ironstone, grey copper hills, pale oil plains. */
export const DISTRICT_GROUND_ALPHA = 0.16;

/** The mining districts that reach into a chunk, with their tints, or null. */
export function districtTintsFor(districts, rect) {
    if (!Array.isArray(districts) || districts.length === 0) return null;
    const list = [];
    for (const d of districts) {
        const rgb = districtTintRgb(d?.kind);
        if (!rgb || !(d.radius > 0)) continue;
        if (d.centerX + d.radius < rect.x0 - PAD_TILES || d.centerX - d.radius > rect.x0 + rect.width + PAD_TILES) continue;
        if (d.centerY + d.radius < rect.y0 - PAD_TILES || d.centerY - d.radius > rect.y0 + rect.height + PAD_TILES) continue;
        list.push({ x: d.centerX + 0.5, y: d.centerY + 0.5, r: d.radius, r2: d.radius * d.radius, rgb });
    }
    return list.length > 0 ? list : null;
}

/** The tint over world point `(wx, wy)` in tiles: fades out over the outer third of a district. */
export function districtGroundTintAt(list, wx, wy) {
    if (!list) return null;
    for (const dt of list) {
        const dx = wx - dt.x;
        const dy = wy - dt.y;
        const q = dx * dx + dy * dy;
        if (q >= dt.r2) continue;
        const edge = 1 - smoothstep(0.66, 1, LocalMath.sqrt(q) / dt.r);
        return { rgb: dt.rgb, alpha: DISTRICT_GROUND_ALPHA * edge };
    }
    return null;
}

function getCachedMineSets(mines, mapW) {
    if (!mines || mines.length === 0) return { pitRock: null, mineInterior: null };
    const cached = MINE_SETS_CACHE.get(mines);
    if (cached && cached.mapW === mapW && cached.len === mines.length) {
        return cached;
    }
    const rampSet = new LocalSet();
    const pitRock = new LocalSet();
    const mineInterior = new LocalSet();
    for (let m = 0; m < mines.length; m++) {
        const site = mines[m];
        const ramps = site.rampTiles;
        if (ramps) {
            for (let i = 0; i < ramps.length; i++) {
                const idx = ramps[i].y * mapW + ramps[i].x;
                rampSet.add(idx);
                mineInterior.add(idx);
            }
        }
        const pits = site.pitTiles;
        if (pits) {
            for (let i = 0; i < pits.length; i++) {
                const pt = pits[i];
                const idx = pt.y * mapW + pt.x;
                mineInterior.add(idx);
                if ((pt.depth || 1) >= 1 && !rampSet.has(idx)) {
                    pitRock.add(idx);
                }
            }
        }
    }
    const entry = { mapW, len: mines.length, pitRock, mineInterior };
    MINE_SETS_CACHE.set(mines, entry);
    return entry;
}

/**
 * Precompute the static terrain-only ground border overlay & Porter-Duff
 * accumulator state for chunk `rect`. Caching this per chunk lets dynamic
 * `GroundState` updates (tracks, craters, burns, blight) skip steps 1-4 and
 * avoid noise evaluation on untouched texels while remaining bit-exact.
 */
export function prepareGroundBorderStaticChunk(grid, rect, {
    biome = "temperate",
    sub = GROUND_BORDER_SUB
} = {}) {
    const { width: mapW, height: mapH, tiles } = grid;
    if (!tiles || mapW <= 0 || mapH <= 0 || rect.width <= 0 || rect.height <= 0) return null;

    const palette = GROUND_BORDER_PALETTES[biome] || GROUND_BORDER_PALETTES.temperate;
    const districtTints = districtTintsFor(grid.miningDistricts, rect);
    const seed = grid.seed ?? 1;
    const s1 = seedSalt(seed, 1201);
    const s2 = seedSalt(seed, 1217);
    const s3 = seedSalt(seed, 1231);

    const x0 = rect.x0 - PAD_TILES;
    const y0 = rect.y0 - PAD_TILES;
    const pw = rect.width + PAD_TILES * 2;
    const ph = rect.height + PAD_TILES * 2;
    const pSize = pw * ph;

    const rawOpen = new U8(pSize);
    const rawNotRoad = new U8(pSize);
    const grassF = new F32(pSize);
    const earthF = new F32(pSize);
    const shoreF = new F32(pSize);
    const rockF = new F32(pSize);
    const openF = new F32(pSize);

    const { pitRock, mineInterior } = getCachedMineSets(grid.stripMines, mapW);

    let hasAnyOpenInChunk = false;
    for (let ly = 0; ly < ph; ly++) {
        const ty = y0 + ly;
        const inY = ty >= 0 && ty < mapH;
        const pRow = ly * pw;
        const tRow = ty * mapW;
        for (let lx = 0; lx < pw; lx++) {
            const tx = x0 + lx;
            const pi = pRow + lx;
            if (!inY || tx < 0 || tx >= mapW) {
                rockF[pi] = 1;
                continue;
            }
            const idx = tRow + tx;
            const t = tiles[idx];
            const inMine = mineInterior !== null && mineInterior.has(idx);
            const isRock = t === T_CLIFF || (pitRock !== null && pitRock.has(idx));
            if (isRock) rockF[pi] = 1;

            const isOpen = !inMine && (
                t === T_SHORE || t === T_GROUND || t === T_EARTH || t === T_TREES || t === T_CRYSTAL
            );
            if (isOpen) {
                rawOpen[pi] = 1;
                openF[pi] = 1;
                if (t !== T_ROAD) rawNotRoad[pi] = 1;
                if (t === T_GROUND || t === T_TREES || t === T_CRYSTAL) grassF[pi] = 1;
                else if (t === T_EARTH) earthF[pi] = 1;
                else if (t === T_SHORE) shoreF[pi] = 1;
                if (
                    tx >= rect.x0 - 1 && tx <= rect.x0 + rect.width &&
                    ty >= rect.y0 - 1 && ty <= rect.y0 + rect.height
                ) {
                    hasAnyOpenInChunk = true;
                }
            }
        }
    }

    if (!hasAnyOpenInChunk) return null;

    const tmp = new F32(pSize);
    smoothField(grassF, tmp, pw, ph);
    smoothField(earthF, tmp, pw, ph);
    smoothField(shoreF, tmp, pw, ph);
    smoothField(rockF, tmp, pw, ph);
    smoothField(openF, tmp, pw, ph);

    const outW = rect.width * sub + 2;
    const outH = rect.height * sub + 2;
    const outCount = outW * outH;
    const openGateArr = new F32(outCount);
    const staticPixels = new U8C(outCount * 4);
    const invSub = 1 / sub;

    const gR = palette.ground[0], gG = palette.ground[1], gB = palette.ground[2];
    const eR = palette.earth[0], eG = palette.earth[1], eB = palette.earth[2];
    const shR = palette.shore[0], shG = palette.shore[1], shB = palette.shore[2];
    const rkR = palette.rock[0], rkG = palette.rock[1], rkB = palette.rock[2];
    const slR = palette.sunLight[0], slG = palette.sunLight[1], slB = palette.sunLight[2];
    const csR = palette.coolShade[0], csG = palette.coolShade[1], csB = palette.coolShade[2];
    const screeMax = palette.screeMaxAlpha;

    for (let iy = 0; iy < outH; iy++) {
        const wy = rect.y0 + (iy - 0.5) * invSub;
        const fy = wy - 0.5 - y0;
        const rty = fastFloor(wy) - y0;
        const validY = rty >= 0 && rty < ph;
        const rowTex = iy * outW;

        for (let ix = 0; ix < outW; ix++) {
            const wx = rect.x0 + (ix - 0.5) * invSub;
            const rtx = fastFloor(wx) - x0;
            if (!validY || rtx < 0 || rtx >= pw) continue;
            const rawIdx = rty * pw + rtx;
            if (rawOpen[rawIdx] === 0) continue;

            const fx = wx - 0.5 - x0;
            const openW = sampleBilinear(openF, pw, ph, fx, fy);
            const openGate = smoothstep(0.15, 0.75, openW);
            if (openGate <= 0.002) continue;

            const texIdx = rowTex + ix;
            const pi4 = texIdx * 4;
            openGateArr[texIdx] = openGate;

            const grW = sampleBilinear(grassF, pw, ph, fx, fy);
            const eaW = sampleBilinear(earthF, pw, ph, fx, fy);
            const srW = sampleBilinear(shoreF, pw, ph, fx, fy);
            const rkW = sampleBilinear(rockF, pw, ph, fx, fy);
            const dirtW = eaW + srW;

            let accR = 0;
            let accG = 0;
            let accB = 0;
            let accA = 0;

            const blend = (sR, sG, sB, srcA) => {
                const a = clamp(srcA, 0, 1);
                if (a <= 0.001) return;
                const invA = 1 - a;
                const outA = a + accA * invA;
                if (outA <= 0.001) return;
                accR = (sR * a + accR * accA * invA) / outA;
                accG = (sG * a + accG * accA * invA) / outA;
                accB = (sB * a + accB * accA * invA) / outA;
                accA = outA;
            };

            const macro = groundMacroFieldAt(wx, wy, seed);
            const macroA = mMin(0.085, mAbs(macro.wave) * 0.085);
            if (macroA > 0.002) {
                if (macro.wave < 0) blend(slR, slG, slB, macroA);
                else blend(csR, csG, csB, macroA);
            }

            let dR = eR, dG = eG, dB = eB;
            if (dirtW > 0.001) {
                const invD = 1 / dirtW;
                dR = (eR * eaW + shR * srW) * invD;
                dG = (eG * eaW + shG * srW) * invD;
                dB = (eB * eaW + shB * srW) * invD;
            }

            if ((grW > 0.02 && dirtW > 0.02) || rkW > 0.05) {
                const nCoarse = fbm2D(wx * 0.42, wy * 0.42, s1);
                const nMid = fbm2D(wx * 1.30, wy * 1.30, s2);
                const nFine = valueNoise2D(wx * 3.0, wy * 3.0, s3);
                const organic = nCoarse * 0.46 + nMid * 0.36 + nFine * 0.18;

                if (grW > 0.02 && dirtW > 0.02) {
                    const bridge = mMin(1, 3.6 * grW * dirtW);
                    blend((gR + dR) * 0.5, (gG + dG) * 0.5, (gB + dB) * 0.5, 0.28 * bridge);

                    if (grW >= dirtW) {
                        const spotT = dirtW * 1.18 + (organic - 0.50) * 0.78;
                        if (spotT > 0.24) {
                            blend(dR, dG, dB, smoothstep(0.24, 0.74, spotT) * 0.52);
                        }
                    } else {
                        const tuftT = grW * 1.18 + (0.50 - organic) * 0.78;
                        if (tuftT > 0.24) {
                            blend(gR, gG, gB, smoothstep(0.24, 0.74, tuftT) * 0.50);
                        }
                    }
                }

                if (rkW > 0.05) {
                    const screeT = rkW * 1.04 + (nMid * 0.62 + nFine * 0.38 - 0.48) * 0.60;
                    if (screeT > 0.28) {
                        blend(rkR, rkG, rkB, smoothstep(0.28, 0.78, screeT) * screeMax);
                    }
                }
            }

            if (districtTints) {
                const dt = districtGroundTintAt(districtTints, wx, wy);
                if (dt && dt.alpha > 0.002) blend(dt.rgb[0], dt.rgb[1], dt.rgb[2], dt.alpha);
            }
            const finalA = accA * openGate;
            if (finalA > 0.002) {
                staticPixels[pi4] = mRound(clamp(accR, 0, 255));
                staticPixels[pi4 + 1] = mRound(clamp(accG, 0, 255));
                staticPixels[pi4 + 2] = mRound(clamp(accB, 0, 255));
                staticPixels[pi4 + 3] = mRound(clamp(finalA * 255, 0, 255));
            }
        }
    }

    return {
        x0,
        y0,
        pw,
        ph,
        pSize,
        outW,
        outH,
        sub,
        biome,
        seed,
        s1,
        s2,
        s3,
        rawOpen,
        rawNotRoad,
        grassF,
        earthF,
        shoreF,
        rockF,
        openGate: openGateArr,
        staticPixels
    };
}

/**
 * Render the continuous world-space border & macro-tone RGBA overlay for chunk `rect`.
 * Output dimensions are `(rect.width * sub + 2) x (rect.height * sub + 2)` with a
 * 1-sub-texel border pad so linear sampling matches identically across chunk seams.
 */
export function renderGroundBorderChunk(grid, rect, options) {
    const steps = groundBorderChunkSteps(grid, rect, options);
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
}

/** The same in small steps: each `yield` is a place where the rest may wait for the next picture (P08). */
export function* groundBorderChunkSteps(grid, rect, {
    biome = "temperate",
    ground = null,
    sub = GROUND_BORDER_SUB,
    skipWetCore = false,
    getWorn = null,
    staticChunk = null
} = {}) {
    const { width: mapW, height: mapH, tiles } = grid;
    if (!tiles || mapW <= 0 || mapH <= 0 || rect.width <= 0 || rect.height <= 0) return null;

    const palette = GROUND_BORDER_PALETTES[biome] || GROUND_BORDER_PALETTES.temperate;
    const districtTints = districtTintsFor(grid.miningDistricts, rect);
    const useStatic = Boolean(
        staticChunk
        && staticChunk.sub === sub
        && staticChunk.biome === biome
        && staticChunk.x0 === rect.x0 - PAD_TILES
        && staticChunk.y0 === rect.y0 - PAD_TILES
        && staticChunk.pw === rect.width + PAD_TILES * 2
        && staticChunk.ph === rect.height + PAD_TILES * 2
    );

    const seed = useStatic ? staticChunk.seed : (grid.seed ?? 1);
    const s1 = useStatic ? staticChunk.s1 : seedSalt(seed, 1201);
    const s2 = useStatic ? staticChunk.s2 : seedSalt(seed, 1217);
    const s3 = useStatic ? staticChunk.s3 : seedSalt(seed, 1231);

    const x0 = rect.x0 - PAD_TILES;
    const y0 = rect.y0 - PAD_TILES;
    const pw = rect.width + PAD_TILES * 2;
    const ph = rect.height + PAD_TILES * 2;
    const pSize = pw * ph;

    const hasGround = Boolean(ground && ground.blockCount > 0);
    let anyWet = false;
    let anyBurnt = false;
    let anyShelled = false;
    let anyCrystal = false;
    let anyWorn = false;
    const wetF = hasGround ? new F32(pSize) : null;
    const wetRawF = (hasGround && skipWetCore) ? new F32(pSize) : null;
    const burntF = hasGround ? new F32(pSize) : null;
    const shelledF = hasGround ? new F32(pSize) : null;
    const crystalF = hasGround ? new F32(pSize) : null;
    const wornF = hasGround ? new F32(pSize) : null;

    const warming = grid.warming || null;
    const hasWarming = Boolean(warming && warming.length === mapW * mapH);
    let anyWarm = false;
    const warmF = hasWarming ? new F32(pSize) : null;

    if (useStatic) {
        if (hasGround || hasWarming) {
            for (let ly = 0; ly < ph; ly++) {
                const ty = y0 + ly;
                if (ty < 0 || ty >= mapH) continue;
                const pRow = ly * pw;
                const tRow = ty * mapW;
                for (let lx = 0; lx < pw; lx++) {
                    const tx = x0 + lx;
                    if (tx < 0 || tx >= mapW) continue;
                    const pi = pRow + lx;
                    if (hasGround) {
                        const wv = ground.getWet(tx, ty) / 255;
                        if (wv > 0) {
                            anyWet = true;
                            wetF[pi] = wv;
                            if (wetRawF) wetRawF[pi] = wv;
                        }
                        const bv = ground.getBurnt(tx, ty) / 255;
                        if (bv > 0) {
                            anyBurnt = true;
                            burntF[pi] = bv;
                        }
                        const sv = ground.getShelled(tx, ty) / 255;
                        if (sv > 0) {
                            anyShelled = true;
                            shelledF[pi] = sv;
                        }
                        const cv = ground.getCrystal(tx, ty) / 255;
                        if (cv > 0) {
                            anyCrystal = true;
                            crystalF[pi] = cv;
                        }
                        const rv = (getWorn ? getWorn(tx, ty) : ground.getWorn(tx, ty)) / 255;
                        if (rv > 0) {
                            anyWorn = true;
                            wornF[pi] = rv;
                        }
                    }
                    if (hasWarming) {
                        const wmv = warming[tRow + tx] / 4;
                        if (wmv > 0) {
                            anyWarm = true;
                            warmF[pi] = wmv;
                        }
                    }
                }
            }
        }

        if (!anyWet && !anyBurnt && !anyShelled && !anyCrystal && !anyWorn && !anyWarm) {
            return {
                width: staticChunk.outW,
                height: staticChunk.outH,
                sub,
                pixels: staticChunk.staticPixels,
                isStaticOnly: true
            };
        }

        const tmp = new F32(pSize);
        if (anyWet) smoothFieldOnce(wetF, tmp, pw, ph);
        if (anyBurnt) smoothFieldOnce(burntF, tmp, pw, ph);
        if (anyShelled) smoothFieldOnce(shelledF, tmp, pw, ph);
        if (anyCrystal) smoothFieldOnce(crystalF, tmp, pw, ph);
        if (anyWorn) smoothFieldOnce(wornF, tmp, pw, ph);
        if (anyWarm) smoothFieldOnce(warmF, tmp, pw, ph);

        const outW = staticChunk.outW;
        const outH = staticChunk.outH;
        const pixels = new U8C(staticChunk.staticPixels);
        const rawOpen = staticChunk.rawOpen;
        const rawNotRoad = staticChunk.rawNotRoad;
        const grassF = staticChunk.grassF;
        const earthF = staticChunk.earthF;
        const shoreF = staticChunk.shoreF;
        const rockF = staticChunk.rockF;
        const openGateArr = staticChunk.openGate;
        const invSub = 1 / sub;

        const gR = palette.ground[0], gG = palette.ground[1], gB = palette.ground[2];
        const eR = palette.earth[0], eG = palette.earth[1], eB = palette.earth[2];
        const shR = palette.shore[0], shG = palette.shore[1], shB = palette.shore[2];
        const rkR = palette.rock[0], rkG = palette.rock[1], rkB = palette.rock[2];
        const slR = palette.sunLight[0], slG = palette.sunLight[1], slB = palette.sunLight[2];
        const csR = palette.coolShade[0], csG = palette.coolShade[1], csB = palette.coolShade[2];
        const wtR = palette.wetTint[0], wtG = palette.wetTint[1], wtB = palette.wetTint[2];
        const brR = palette.burntTint[0], brG = palette.burntTint[1], brB = palette.burntTint[2];
        const wmR = palette.warmTint[0], wmG = palette.warmTint[1], wmB = palette.warmTint[2];
        const cgR = palette.crystalGrey[0], cgG = palette.crystalGrey[1], cgB = palette.crystalGrey[2];
        const screeMax = palette.screeMaxAlpha;

        for (let iy = 0; iy < outH; iy++) {
            if (iy > 0 && iy % 16 === 0) yield;
            const wy = rect.y0 + (iy - 0.5) * invSub;
            const fy = wy - 0.5 - y0;
            const rty = fastFloor(wy) - y0;
            const validY = rty >= 0 && rty < ph;
            const rowTex = iy * outW;

            for (let ix = 0; ix < outW; ix++) {
                const wx = rect.x0 + (ix - 0.5) * invSub;
                const rtx = fastFloor(wx) - x0;
                if (!validY || rtx < 0 || rtx >= pw) continue;
                const rawIdx = rty * pw + rtx;
                if (rawOpen[rawIdx] === 0) continue;

                const texIdx = rowTex + ix;
                const openGate = openGateArr[texIdx];
                if (openGate <= 0.002) continue;

                const fx = wx - 0.5 - x0;
                const wetW = anyWet ? sampleBilinear(wetF, pw, ph, fx, fy) : 0;
                const brnW = anyBurnt ? sampleBilinear(burntF, pw, ph, fx, fy) : 0;
                const shlW = anyShelled ? sampleBilinear(shelledF, pw, ph, fx, fy) : 0;
                const cryW = anyCrystal ? sampleBilinear(crystalF, pw, ph, fx, fy) : 0;
                const wrnW = anyWorn ? sampleBilinear(wornF, pw, ph, fx, fy) : 0;
                const wrmW = anyWarm ? sampleBilinear(warmF, pw, ph, fx, fy) : 0;

                if (
                    wetW <= 0.03
                    && brnW <= 0.03
                    && shlW <= 0.03
                    && cryW <= 0.025
                    && wrnW <= 0.03
                    && wrmW <= 0.03
                ) {
                    continue;
                }

                // Re-evaluate steps 1-4 in exact 64-bit float ONLY for texels touched by dynamic marks
                const grW = sampleBilinear(grassF, pw, ph, fx, fy);
                const eaW = sampleBilinear(earthF, pw, ph, fx, fy);
                const srW = sampleBilinear(shoreF, pw, ph, fx, fy);
                const rkW = sampleBilinear(rockF, pw, ph, fx, fy);
                const dirtW = eaW + srW;

                let accR = 0;
                let accG = 0;
                let accB = 0;
                let accA = 0;

                const blend = (sR, sG, sB, srcA) => {
                    const a = clamp(srcA, 0, 1);
                    if (a <= 0.001) return;
                    const invA = 1 - a;
                    const outA = a + accA * invA;
                    if (outA <= 0.001) return;
                    accR = (sR * a + accR * accA * invA) / outA;
                    accG = (sG * a + accG * accA * invA) / outA;
                    accB = (sB * a + accB * accA * invA) / outA;
                    accA = outA;
                };

                const macro = groundMacroFieldAt(wx, wy, seed);
                const macroA = mMin(0.085, mAbs(macro.wave) * 0.085);
                if (macroA > 0.002) {
                    if (macro.wave < 0) blend(slR, slG, slB, macroA);
                    else blend(csR, csG, csB, macroA);
                }

                let dR = eR, dG = eG, dB = eB;
                if (dirtW > 0.001) {
                    const invD = 1 / dirtW;
                    dR = (eR * eaW + shR * srW) * invD;
                    dG = (eG * eaW + shG * srW) * invD;
                    dB = (eB * eaW + shB * srW) * invD;
                }

                const nCoarse = fbm2D(wx * 0.42, wy * 0.42, s1);
                const nMid = fbm2D(wx * 1.30, wy * 1.30, s2);
                const nFine = valueNoise2D(wx * 3.0, wy * 3.0, s3);
                const organic = nCoarse * 0.46 + nMid * 0.36 + nFine * 0.18;

                if (grW > 0.02 && dirtW > 0.02) {
                    const bridge = mMin(1, 3.6 * grW * dirtW);
                    blend((gR + dR) * 0.5, (gG + dG) * 0.5, (gB + dB) * 0.5, 0.28 * bridge);

                    if (grW >= dirtW) {
                        const spotT = dirtW * 1.18 + (organic - 0.50) * 0.78;
                        if (spotT > 0.24) {
                            blend(dR, dG, dB, smoothstep(0.24, 0.74, spotT) * 0.52);
                        }
                    } else {
                        const tuftT = grW * 1.18 + (0.50 - organic) * 0.78;
                        if (tuftT > 0.24) {
                            blend(gR, gG, gB, smoothstep(0.24, 0.74, tuftT) * 0.50);
                        }
                    }
                }

                if (rkW > 0.05) {
                    const screeT = rkW * 1.04 + (nMid * 0.62 + nFine * 0.38 - 0.48) * 0.60;
                    if (screeT > 0.28) {
                        blend(rkR, rkG, rkB, smoothstep(0.28, 0.78, screeT) * screeMax);
                    }
                }

                const pi4 = texIdx * 4;

                const notRoad = rawNotRoad[rawIdx] === 1;
                if (wetW > 0.03 && notRoad) {
                    const rawHere = wetRawF ? wetRawF[rawIdx] : 0;
                    if (!(skipWetCore && rawHere >= 0.76)) {
                        const wT = wetW * 1.15 + (organic - 0.50) * 0.66;
                        if (wT > 0.22) {
                            const mudK = smoothstep(0.55, 0.88, wetW);
                            blend(wtR, wtG, wtB, smoothstep(0.22, 0.78, wT) * (0.42 + 0.34 * mudK));
                        }
                    }
                }
                if (cryW > 0.025 && notRoad) {
                    const cT = cryW * 1.18 + (organic - 0.50) * 0.64;
                    if (cT > 0.18) {
                        const deepK = smoothstep(0.32, 0.90, cryW);
                        const baseR = cgR + (48 - cgR) * deepK * 0.72;
                        const baseG = cgG + (56 - cgG) * deepK * 0.72;
                        const baseB = cgB + (64 - cgB) * deepK * 0.72;
                        blend(baseR, baseG, baseB, smoothstep(0.18, 0.78, cT) * (0.44 + 0.28 * cryW));
                    }
                    if (cryW >= 0.32) {
                        const ridge = 1 - mAbs(nMid * 2 - 1);
                        const ridgeFine = 1 - mAbs(nFine * 2 - 1);
                        const veinRaw = mMax(ridge * 0.80 + ridgeFine * 0.20, ridgeFine * 0.62 + ridge * 0.38);
                        if (veinRaw > 0.80) {
                            const vStrength = smoothstep(0.80, 0.95, veinRaw) * smoothstep(0.32, 0.70, cryW);
                            const vGlow = smoothstep(0.62, 1.0, cryW);
                            blend(
                                64 + (154 - 64) * vGlow,
                                188 + (232 - 188) * vGlow,
                                246 + (255 - 246) * vGlow,
                                vStrength * (0.46 + 0.34 * vGlow)
                            );
                        }
                    }
                }
                if (shlW > 0.03) {
                    const shlT = shlW * 1.16 + (organic - 0.50) * 0.68;
                    if (shlT > 0.20) {
                        blend(eR * 0.58 + brR * 0.42, eG * 0.58 + brG * 0.42, eB * 0.58 + brB * 0.42, smoothstep(0.20, 0.78, shlT) * 0.50);
                    }
                }
                if (brnW > 0.03) {
                    const ashR = brR * 0.38 + 92 * 0.62;
                    const ashG = brG * 0.38 + 90 * 0.62;
                    const ashB = brB * 0.38 + 84 * 0.62;
                    if (brnW >= 0.58) {
                        const bT = brnW * 1.18 + (organic - 0.50) * 0.62;
                        if (bT > 0.22) {
                            const charK = smoothstep(0.56, 0.84, brnW);
                            const rMix = ashR + (brR - ashR) * charK;
                            const gMix = ashG + (brG - ashG) * charK;
                            const bMix = ashB + (brB - ashB) * charK;
                            blend(rMix, gMix, bMix, smoothstep(0.22, 0.78, bT) * (0.54 + 0.30 * charK));
                        }
                    } else if (brnW >= 0.30) {
                        const aT = brnW * 1.25 + (organic - 0.50) * 0.66;
                        if (aT > 0.22) {
                            blend(ashR, ashG, ashB, smoothstep(0.22, 0.78, aT) * 0.46);
                        }
                    } else {
                        const pT = brnW * 2.1 + (nMid * 0.62 + nFine * 0.38 - 0.52) * 0.92;
                        if (pT > 0.34) {
                            blend(ashR, ashG, ashB, smoothstep(0.34, 0.82, pT) * 0.36);
                        }
                    }
                }
                if (wrnW > 0.03 && notRoad) {
                    const rT = wrnW * 1.24 + (organic - 0.50) * 0.54;
                    if (rT > 0.16) {
                        const trailK = smoothstep(0.32, 0.68, wrnW);
                        const trR = biome === "winter" ? 118 : mMin(255, eR * 1.12 + 12);
                        const trG = biome === "winter" ? 126 : mMin(255, eG * 1.04 + 6);
                        const trB = biome === "winter" ? 136 : mMin(255, eB * 0.90 + 2);
                        const alpha = smoothstep(0.16, 0.72, rT) * (0.38 + 0.54 * trailK);
                        blend(trR, trG, trB, alpha);
                    }
                }
                if (wrmW > 0.03) {
                    const mT = wrmW * 1.16 + (organic - 0.50) * 0.68;
                    if (mT > 0.20) {
                        blend(wmR, wmG, wmB, smoothstep(0.20, 0.78, mT) * 0.46);
                    }
                }

                if (districtTints) {
                    const dt = districtGroundTintAt(districtTints, wx, wy);
                    if (dt && dt.alpha > 0.002) blend(dt.rgb[0], dt.rgb[1], dt.rgb[2], dt.alpha);
                }
                const finalA = accA * openGate;
                if (finalA <= 0.002) {
                    pixels[pi4] = 0;
                    pixels[pi4 + 1] = 0;
                    pixels[pi4 + 2] = 0;
                    pixels[pi4 + 3] = 0;
                } else {
                    pixels[pi4] = mRound(clamp(accR, 0, 255));
                    pixels[pi4 + 1] = mRound(clamp(accG, 0, 255));
                    pixels[pi4 + 2] = mRound(clamp(accB, 0, 255));
                    pixels[pi4 + 3] = mRound(clamp(finalA * 255, 0, 255));
                }
            }
        }

        return { width: outW, height: outH, sub, pixels, isStaticOnly: false };
    }

    const rawOpen = new U8(pSize);
    const rawNotRoad = new U8(pSize);
    const grassF = new F32(pSize);
    const earthF = new F32(pSize);
    const shoreF = new F32(pSize);
    const rockF = new F32(pSize);
    const openF = new F32(pSize);

    // Track strip-mine interiors (excluded from openF) and outer non-ramp walls (rockF sources)
    const { pitRock, mineInterior } = getCachedMineSets(grid.stripMines, mapW);

    let hasAnyOpenInChunk = false;
    for (let ly = 0; ly < ph; ly++) {
        const ty = y0 + ly;
        const inY = ty >= 0 && ty < mapH;
        const pRow = ly * pw;
        const tRow = ty * mapW;
        for (let lx = 0; lx < pw; lx++) {
            const tx = x0 + lx;
            const pi = pRow + lx;
            if (!inY || tx < 0 || tx >= mapW) {
                rockF[pi] = 1;
                continue;
            }
            const idx = tRow + tx;
            const t = tiles[idx];
            const inMine = mineInterior !== null && mineInterior.has(idx);
            const isRock = t === T_CLIFF || (pitRock !== null && pitRock.has(idx));
            if (isRock) rockF[pi] = 1;

            const isOpen = !inMine && (
                t === T_SHORE || t === T_GROUND || t === T_EARTH || t === T_TREES || t === T_CRYSTAL
            );
            if (isOpen) {
                rawOpen[pi] = 1;
                openF[pi] = 1;
                if (t !== T_ROAD) rawNotRoad[pi] = 1;
                if (t === T_GROUND || t === T_TREES || t === T_CRYSTAL) grassF[pi] = 1;
                else if (t === T_EARTH) earthF[pi] = 1;
                else if (t === T_SHORE) shoreF[pi] = 1;
                if (
                    tx >= rect.x0 - 1 && tx <= rect.x0 + rect.width &&
                    ty >= rect.y0 - 1 && ty <= rect.y0 + rect.height
                ) {
                    hasAnyOpenInChunk = true;
                }
            }

            if (hasGround) {
                const wv = ground.getWet(tx, ty) / 255;
                if (wv > 0) {
                    anyWet = true;
                    wetF[pi] = wv;
                    if (wetRawF) wetRawF[pi] = wv;
                }
                const bv = ground.getBurnt(tx, ty) / 255;
                if (bv > 0) {
                    anyBurnt = true;
                    burntF[pi] = bv;
                }
                const sv = ground.getShelled(tx, ty) / 255;
                if (sv > 0) {
                    anyShelled = true;
                    shelledF[pi] = sv;
                }
                const cv = ground.getCrystal(tx, ty) / 255;
                if (cv > 0) {
                    anyCrystal = true;
                    crystalF[pi] = cv;
                }
                const rv = (getWorn ? getWorn(tx, ty) : ground.getWorn(tx, ty)) / 255;
                if (rv > 0) {
                    anyWorn = true;
                    wornF[pi] = rv;
                }
            }
            if (hasWarming) {
                const wmv = warming[idx] / 4;
                if (wmv > 0) {
                    anyWarm = true;
                    warmF[pi] = wmv;
                }
            }
        }
    }

    if (!hasAnyOpenInChunk) return null;

    const tmp = new F32(pSize);
    smoothField(grassF, tmp, pw, ph);
    smoothField(earthF, tmp, pw, ph);
    smoothField(shoreF, tmp, pw, ph);
    smoothField(rockF, tmp, pw, ph);
    smoothField(openF, tmp, pw, ph);
    if (anyWet) smoothFieldOnce(wetF, tmp, pw, ph);
    if (anyBurnt) smoothFieldOnce(burntF, tmp, pw, ph);
    if (anyShelled) smoothFieldOnce(shelledF, tmp, pw, ph);
    if (anyCrystal) smoothFieldOnce(crystalF, tmp, pw, ph);
    if (anyWorn) smoothFieldOnce(wornF, tmp, pw, ph);
    if (anyWarm) smoothFieldOnce(warmF, tmp, pw, ph);

    const outW = rect.width * sub + 2;
    const outH = rect.height * sub + 2;
    const pixels = new U8C(outW * outH * 4);
    const invSub = 1 / sub;

    const gR = palette.ground[0], gG = palette.ground[1], gB = palette.ground[2];
    const eR = palette.earth[0], eG = palette.earth[1], eB = palette.earth[2];
    const shR = palette.shore[0], shG = palette.shore[1], shB = palette.shore[2];
    const rkR = palette.rock[0], rkG = palette.rock[1], rkB = palette.rock[2];
    const slR = palette.sunLight[0], slG = palette.sunLight[1], slB = palette.sunLight[2];
    const csR = palette.coolShade[0], csG = palette.coolShade[1], csB = palette.coolShade[2];
    const wtR = palette.wetTint[0], wtG = palette.wetTint[1], wtB = palette.wetTint[2];
    const brR = palette.burntTint[0], brG = palette.burntTint[1], brB = palette.burntTint[2];
    const wmR = palette.warmTint[0], wmG = palette.warmTint[1], wmB = palette.warmTint[2];
    const cgR = palette.crystalGrey[0], cgG = palette.crystalGrey[1], cgB = palette.crystalGrey[2];
    const screeMax = palette.screeMaxAlpha;

    for (let iy = 0; iy < outH; iy++) {
        const wy = rect.y0 + (iy - 0.5) * invSub;
        const fy = wy - 0.5 - y0;
        const rty = fastFloor(wy) - y0;
        const validY = rty >= 0 && rty < ph;
        const outRow = iy * outW * 4;

        for (let ix = 0; ix < outW; ix++) {
            const wx = rect.x0 + (ix - 0.5) * invSub;
            const rtx = fastFloor(wx) - x0;
            if (!validY || rtx < 0 || rtx >= pw) continue;
            const rawIdx = rty * pw + rtx;
            if (rawOpen[rawIdx] === 0) continue;

            const fx = wx - 0.5 - x0;
            const openW = sampleBilinear(openF, pw, ph, fx, fy);
            const openGate = smoothstep(0.15, 0.75, openW);
            if (openGate <= 0.002) continue;

            const grW = sampleBilinear(grassF, pw, ph, fx, fy);
            const eaW = sampleBilinear(earthF, pw, ph, fx, fy);
            const srW = sampleBilinear(shoreF, pw, ph, fx, fy);
            const rkW = sampleBilinear(rockF, pw, ph, fx, fy);
            const dirtW = eaW + srW;

            // Straight-alpha Porter-Duff accumulator
            let accR = 0;
            let accG = 0;
            let accB = 0;
            let accA = 0;

            const blend = (sR, sG, sB, srcA) => {
                const a = clamp(srcA, 0, 1);
                if (a <= 0.001) return;
                const invA = 1 - a;
                const outA = a + accA * invA;
                if (outA <= 0.001) return;
                accR = (sR * a + accR * accA * invA) / outA;
                accG = (sG * a + accG * accA * invA) / outA;
                accB = (sB * a + accB * accA * invA) / outA;
                accA = outA;
            };

            // 1. Slow 10-20 tile interior lightness wave (continuous across land & plateaus)
            const macro = groundMacroFieldAt(wx, wy, seed);
            const macroA = mMin(0.085, mAbs(macro.wave) * 0.085);
            if (macroA > 0.002) {
                if (macro.wave < 0) blend(slR, slG, slB, macroA);
                else blend(csR, csG, csB, macroA);
            }

            // Local dirt color weighted between earth and shore
            let dR = eR, dG = eG, dB = eB;
            if (dirtW > 0.001) {
                const invD = 1 / dirtW;
                dR = (eR * eaW + shR * srW) * invD;
                dG = (eG * eaW + shG * srW) * invD;
                dB = (eB * eaW + shB * srW) * invD;
            }

            // Need multi-octave organic noise only when near a border or changed/warmed area
            const wetW = anyWet ? sampleBilinear(wetF, pw, ph, fx, fy) : 0;
            const brnW = anyBurnt ? sampleBilinear(burntF, pw, ph, fx, fy) : 0;
            const shlW = anyShelled ? sampleBilinear(shelledF, pw, ph, fx, fy) : 0;
            const cryW = anyCrystal ? sampleBilinear(crystalF, pw, ph, fx, fy) : 0;
            const wrnW = anyWorn ? sampleBilinear(wornF, pw, ph, fx, fy) : 0;
            const wrmW = anyWarm ? sampleBilinear(warmF, pw, ph, fx, fy) : 0;

            const needNoise = (grW > 0.02 && dirtW > 0.02)
                || rkW > 0.05
                || wetW > 0.03
                || brnW > 0.03
                || shlW > 0.03
                || cryW > 0.025
                || wrnW > 0.03
                || wrmW > 0.03;

            if (needNoise) {
                const nCoarse = fbm2D(wx * 0.42, wy * 0.42, s1);
                const nMid = fbm2D(wx * 1.30, wy * 1.30, s2);
                const nFine = valueNoise2D(wx * 3.0, wy * 3.0, s3);
                const organic = nCoarse * 0.46 + nMid * 0.36 + nFine * 0.18;

                // 2. Shared-border lightness & tone convergence between grass and dirt/shore
                if (grW > 0.02 && dirtW > 0.02) {
                    const bridge = mMin(1, 3.6 * grW * dirtW);
                    blend((gR + dR) * 0.5, (gG + dG) * 0.5, (gB + dB) * 0.5, 0.28 * bridge);

                    // 3. Irregular 1-2 tile bare spots in grass & grassy tongues in dirt
                    if (grW >= dirtW) {
                        const spotT = dirtW * 1.18 + (organic - 0.50) * 0.78;
                        if (spotT > 0.24) {
                            blend(dR, dG, dB, smoothstep(0.24, 0.74, spotT) * 0.52);
                        }
                    } else {
                        const tuftT = grW * 1.18 + (0.50 - organic) * 0.78;
                        if (tuftT > 0.24) {
                            blend(gR, gG, gB, smoothstep(0.24, 0.74, tuftT) * 0.50);
                        }
                    }
                }

                // 4. Climate-matched talus/gravel skirt hugging cliffs and outer pit rims
                if (rkW > 0.05) {
                    const screeT = rkW * 1.04 + (nMid * 0.62 + nFine * 0.38 - 0.48) * 0.60;
                    if (screeT > 0.28) {
                        blend(rkR, rkG, rkB, smoothstep(0.28, 0.78, screeT) * screeMax);
                    }
                }

                // 5. Shared uneven 1-2 tile border for GroundState (wet, shelled, crystal, burnt, worn) and PL25 warming
                const notRoad = rawNotRoad[rawIdx] === 1;
                if (wetW > 0.03 && notRoad) {
                    const rawHere = wetRawF ? wetRawF[rawIdx] : 0;
                    if (!(skipWetCore && rawHere >= 0.76)) {
                        const wT = wetW * 1.15 + (organic - 0.50) * 0.66;
                        if (wT > 0.22) {
                            const mudK = smoothstep(0.55, 0.88, wetW);
                            blend(wtR, wtG, wtB, smoothstep(0.22, 0.78, wT) * (0.42 + 0.34 * mudK));
                        }
                    }
                }
                if (cryW > 0.025 && notRoad) {
                    const cT = cryW * 1.18 + (organic - 0.50) * 0.64;
                    if (cT > 0.18) {
                        const deepK = smoothstep(0.32, 0.90, cryW);
                        const baseR = cgR + (48 - cgR) * deepK * 0.72;
                        const baseG = cgG + (56 - cgG) * deepK * 0.72;
                        const baseB = cgB + (64 - cgB) * deepK * 0.72;
                        blend(baseR, baseG, baseB, smoothstep(0.18, 0.78, cT) * (0.44 + 0.28 * cryW));
                    }
                    if (cryW >= 0.32) {
                        const ridge = 1 - mAbs(nMid * 2 - 1);
                        const ridgeFine = 1 - mAbs(nFine * 2 - 1);
                        const veinRaw = mMax(ridge * 0.80 + ridgeFine * 0.20, ridgeFine * 0.62 + ridge * 0.38);
                        if (veinRaw > 0.80) {
                            const vStrength = smoothstep(0.80, 0.95, veinRaw) * smoothstep(0.32, 0.70, cryW);
                            const vGlow = smoothstep(0.62, 1.0, cryW);
                            blend(
                                64 + (154 - 64) * vGlow,
                                188 + (232 - 188) * vGlow,
                                246 + (255 - 246) * vGlow,
                                vStrength * (0.46 + 0.34 * vGlow)
                            );
                        }
                    }
                }
                if (shlW > 0.03) {
                    const shlT = shlW * 1.16 + (organic - 0.50) * 0.68;
                    if (shlT > 0.20) {
                        blend(eR * 0.58 + brR * 0.42, eG * 0.58 + brG * 0.42, eB * 0.58 + brB * 0.42, smoothstep(0.20, 0.78, shlT) * 0.50);
                    }
                }
                if (brnW > 0.03) {
                    const ashR = brR * 0.38 + 92 * 0.62;
                    const ashG = brG * 0.38 + 90 * 0.62;
                    const ashB = brB * 0.38 + 84 * 0.62;
                    if (brnW >= 0.58) {
                        // Black char core softening organically into ash skirt
                        const bT = brnW * 1.18 + (organic - 0.50) * 0.62;
                        if (bT > 0.22) {
                            const charK = smoothstep(0.56, 0.84, brnW);
                            const rMix = ashR + (brR - ashR) * charK;
                            const gMix = ashG + (brG - ashG) * charK;
                            const bMix = ashB + (brB - ashB) * charK;
                            blend(rMix, gMix, bMix, smoothstep(0.22, 0.78, bT) * (0.54 + 0.30 * charK));
                        }
                    } else if (brnW >= 0.30) {
                        // Grey weathered ash stage
                        const aT = brnW * 1.25 + (organic - 0.50) * 0.66;
                        if (aT > 0.22) {
                            blend(ashR, ashG, ashB, smoothstep(0.22, 0.78, aT) * 0.46);
                        }
                    } else {
                        // Patchy green regrowth: higher-frequency noise pokes fresh grass through fading ash
                        const pT = brnW * 2.1 + (nMid * 0.62 + nFine * 0.38 - 0.52) * 0.92;
                        if (pT > 0.34) {
                            blend(ashR, ashG, ashB, smoothstep(0.34, 0.82, pT) * 0.36);
                        }
                    }
                }
                if (wrnW > 0.03 && notRoad) {
                    const rT = wrnW * 1.24 + (organic - 0.50) * 0.54;
                    if (rT > 0.16) {
                        const trailK = smoothstep(0.32, 0.68, wrnW);
                        const trR = biome === "winter" ? 118 : mMin(255, eR * 1.12 + 12);
                        const trG = biome === "winter" ? 126 : mMin(255, eG * 1.04 + 6);
                        const trB = biome === "winter" ? 136 : mMin(255, eB * 0.90 + 2);
                        const alpha = smoothstep(0.16, 0.72, rT) * (0.38 + 0.54 * trailK);
                        blend(trR, trG, trB, alpha);
                    }
                }
                if (wrmW > 0.03) {
                    const mT = wrmW * 1.16 + (organic - 0.50) * 0.68;
                    if (mT > 0.20) {
                        blend(wmR, wmG, wmB, smoothstep(0.20, 0.78, mT) * 0.46);
                    }
                }
            }

            if (districtTints) {
                const dt = districtGroundTintAt(districtTints, wx, wy);
                if (dt && dt.alpha > 0.002) blend(dt.rgb[0], dt.rgb[1], dt.rgb[2], dt.alpha);
            }
            const finalA = accA * openGate;
            if (finalA <= 0.002) continue;
            const pi4 = outRow + ix * 4;
            pixels[pi4] = mRound(clamp(accR, 0, 255));
            pixels[pi4 + 1] = mRound(clamp(accG, 0, 255));
            pixels[pi4 + 2] = mRound(clamp(accB, 0, 255));
            pixels[pi4 + 3] = mRound(clamp(finalA * 255, 0, 255));
        }
    }

    return { width: outW, height: outH, sub, pixels };
}
