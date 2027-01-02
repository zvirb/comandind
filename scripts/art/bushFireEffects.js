/**
 * Deterministic procedural renderer for GV19 bush fire effects (M33):
 *  - `n-bush-fire-broadleaf`, `n-bush-fire-pine`, `n-bush-fire-desert`:
 *    7 stages x 3 versions layered directly over RA02 `n-trees-*` sprites
 *    (160x160, anchor [0.38, 0.58]) WITHOUT redrawing any tree bark or foliage!
 *  - `n-bush-fire-smoke`: tall leaning brown-black wood-smoke column (112x192, <= 0.60 alpha)
 *  - `n-bush-fire-leaves`: burning broad leaves, pine needles & desert embers flying downwind (96x72)
 *  - `n-bush-fire-glow`: soft orange night under-glow pooling under the tree (160x128)
 *  - `n-bush-fire-suppress`: retardant foam blanket, rain-dousing streaks & rising steam (160x160)
 *
 * Pure deterministic: zero DOM dependencies, zero Math.random().
 */

import {
    BUSH_FIRE_PALETTE,
    BUSH_FIRE_SMOKE_MAX_ALPHA,
    BUSH_FIRE_STEAM_MAX_ALPHA,
    getBushFireFamily
} from "../../src/data/bushFireCatalog.js";

function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
}

function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const RGB = {
    core: hexToRgb(BUSH_FIRE_PALETTE.coreWhite),
    yellow: hexToRgb(BUSH_FIRE_PALETTE.flameYellow),
    orange: hexToRgb(BUSH_FIRE_PALETTE.flameOrange),
    red: hexToRgb(BUSH_FIRE_PALETTE.flameRed),
    ember: hexToRgb(BUSH_FIRE_PALETTE.emberDark),
    char: hexToRgb(BUSH_FIRE_PALETTE.emberChar),
    smokeDeep: hexToRgb(BUSH_FIRE_PALETTE.smokeDeep),
    smokeMid: hexToRgb(BUSH_FIRE_PALETTE.smokeMid),
    smokeWarm: hexToRgb(BUSH_FIRE_PALETTE.smokeWarm),
    smokeRim: hexToRgb(BUSH_FIRE_PALETTE.smokeRim),
    ashDark: hexToRgb(BUSH_FIRE_PALETTE.ashDark),
    ashLight: hexToRgb(BUSH_FIRE_PALETTE.ashLight),
    glowInner: hexToRgb(BUSH_FIRE_PALETTE.glowInner),
    glowOuter: hexToRgb(BUSH_FIRE_PALETTE.glowOuter),
    foamBright: hexToRgb(BUSH_FIRE_PALETTE.foamBright),
    foamMid: hexToRgb(BUSH_FIRE_PALETTE.foamMid),
    foamEdge: hexToRgb(BUSH_FIRE_PALETTE.foamEdge),
    rain: hexToRgb(BUSH_FIRE_PALETTE.rainStreak),
    steamBright: hexToRgb(BUSH_FIRE_PALETTE.steamBright),
    steamSoft: hexToRgb(BUSH_FIRE_PALETTE.steamSoft)
};

function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeRng(seed) {
    let s = (seed | 0) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), s | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function valueNoise2D(x, y, seed) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0, seed);
    const b = hash2(x0 + 1, y0, seed);
    const c = hash2(x0, y0 + 1, seed);
    const d = hash2(x0 + 1, y0 + 1, seed);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbm2D(x, y, octaves, seed) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let freq = 1;
    for (let o = 0; o < octaves; o++) {
        sum += amp * valueNoise2D(x * freq, y * freq, seed + o * 19);
        norm += amp;
        amp *= 0.5;
        freq *= 2.04;
    }
    return norm > 0 ? sum / norm : 0;
}

/** 4-stop blackbody temperature colour ramp in [0, 1]. */
function fireColor(temp) {
    const t = clamp01(temp);
    if (t < 0.24) {
        const u = t / 0.24;
        return [lerp(RGB.char[0], RGB.ember[0], u), lerp(RGB.char[1], RGB.ember[1], u), lerp(RGB.char[2], RGB.ember[2], u)];
    }
    if (t < 0.50) {
        const u = (t - 0.24) / 0.26;
        return [lerp(RGB.ember[0], RGB.red[0], u), lerp(RGB.ember[1], RGB.red[1], u), lerp(RGB.ember[2], RGB.red[2], u)];
    }
    if (t < 0.78) {
        const u = (t - 0.50) / 0.28;
        return [lerp(RGB.red[0], RGB.orange[0], u), lerp(RGB.red[1], RGB.orange[1], u), lerp(RGB.red[2], RGB.orange[2], u)];
    }
    if (t < 0.93) {
        const u = (t - 0.78) / 0.15;
        return [lerp(RGB.orange[0], RGB.yellow[0], u), lerp(RGB.orange[1], RGB.yellow[1], u), lerp(RGB.orange[2], RGB.yellow[2], u)];
    }
    const u = (t - 0.93) / 0.07;
    return [lerp(RGB.yellow[0], RGB.core[0], u), lerp(RGB.yellow[1], RGB.core[1], u), lerp(RGB.yellow[2], RGB.core[2], u)];
}

/** Premultiplied alpha-over pixel blend into ImageData buffer. */
function blendPixel(data, width, height, x, y, r, g, b, a) {
    if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) return;
    const sa = clamp01(a);
    if (sa <= 0.004) return;
    const i = (y * width + x) * 4;
    const da = data[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0.001) return;
    data[i] = Math.round((r * sa + data[i] * da * (1 - sa)) / oa);
    data[i + 1] = Math.round((g * sa + data[i + 1] * da * (1 - sa)) / oa);
    data[i + 2] = Math.round((b * sa + data[i + 2] * da * (1 - sa)) / oa);
    data[i + 3] = Math.round(clamp01(oa) * 255);
}

/** Soft screen/additive-leaning pixel blend for bright sparks & glowing ember cores. */
function addFlamePixel(data, width, height, x, y, r, g, b, a) {
    if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) return;
    const sa = clamp01(a);
    if (sa <= 0.004) return;
    const i = (y * width + x) * 4;
    const da = data[i + 3] / 255;
    const oa = clamp01(da + sa * (1 - da * 0.55));
    const mix = clamp01(sa / Math.max(0.01, oa));
    // Hot flame core wins bright channel without clipping to blue/purple
    data[i] = Math.min(255, Math.round(Math.max(data[i] * (1 - mix * 0.35) + r * mix * 0.65, lerp(data[i], r, mix))));
    data[i + 1] = Math.min(255, Math.round(lerp(data[i + 1], g, mix)));
    data[i + 2] = Math.min(255, Math.round(lerp(data[i + 2], b, mix)));
    data[i + 3] = Math.round(oa * 255);
}

/** Paint a flickering tapered flame tongue with organic FBM turbulence. */
function paintFlameTongue(data, width, height, {
    baseX, baseY, tipH, halfW, lean = 0, theta = 0, seed = 1,
    intensity = 1, coreBoost = 1, smokeTip = false
}) {
    const pad = Math.ceil(halfW * 2.1 + Math.abs(lean) + 8);
    const x0 = Math.max(2, Math.floor(baseX - pad));
    const x1 = Math.min(width - 3, Math.ceil(baseX + pad));
    const y0 = Math.max(2, Math.floor(baseY - tipH * 1.45 - 8));
    const y1 = Math.min(height - 3, Math.ceil(baseY + halfW * 0.9 + 5));

    const sx = Math.cos(theta) * 0.85;
    const sy = Math.sin(theta) * 0.85;

    for (let y = y0; y <= y1; y++) {
        const dy = baseY - y;
        if (dy < -halfW * 0.7 || dy > tipH * 1.35) continue;
        const t = clamp01(dy / Math.max(1, tipH));
        // Tongue bends downwind as it climbs + waves gently along theta
        const centerX = baseX + lean * Math.pow(t, 1.35) + Math.sin(t * 5.2 - theta + seed * 0.31) * (1.2 + t * halfW * 0.42);
        const wAt = halfW * Math.pow(1 - t * 0.88, 0.72) * (dy < 0 ? clamp01(1 + dy / Math.max(2, halfW * 0.7)) : 1);
        if (wAt < 0.35) continue;

        for (let x = x0; x <= x1; x++) {
            const dx = (x - centerX) / wAt;
            if (Math.abs(dx) > 1.75) continue;
            const n = fbm2D(x * 0.085 + sx, y * 0.075 - t * 1.9 + sy, 3, seed);
            const n2 = fbm2D(x * 0.16 - sy * 0.7, y * 0.14 - t * 2.8 + sx * 0.7, 2, seed + 53);
            const warp = (n - 0.5) * 0.75 + (n2 - 0.5) * 0.45;
            const radial = Math.abs(dx) + warp * (0.45 + t * 0.65);
            const edge = 1 - smoothstep(0.32, 1.12, radial);
            if (edge <= 0.01) continue;

            // Taper tip height irregularly via noise for torn realistic flame tongues
            const tipLimit = 0.78 + n * 0.48;
            const heightFade = dy < 0
                ? smoothstep(-halfW * 0.7, 1.5, dy)
                : 1 - smoothstep(tipLimit * 0.48, tipLimit, t);
            const density = edge * heightFade * intensity;
            if (density <= 0.02) continue;

            // Blackbody temperature drops toward edges and tip
            const coreHeat = (1 - t * 0.76) * (1 - clamp01(Math.abs(dx) * 0.72)) * coreBoost;
            const temp = clamp01(coreHeat * 0.92 + density * 0.48 + (n2 - 0.45) * 0.28);

            if (smokeTip && t > 0.74 && temp < 0.42) {
                const sa = clamp01((t - 0.74) / 0.30) * density * 0.42;
                blendPixel(data, width, height, x, y, RGB.smokeMid[0], RGB.smokeMid[1], RGB.smokeMid[2], sa);
            } else {
                const [r, g, b] = fireColor(temp);
                const alpha = clamp01(density * (0.82 + temp * 0.25));
                addFlamePixel(data, width, height, x, y, r, g, b, alpha);
            }
        }
    }
}

/** Paint a glowing ember disc or soft radial glow pool. */
function paintGlowBlob(data, width, height, cx, cy, rx, ry, rgb, alpha, power = 1.6) {
    const x0 = Math.max(2, Math.floor(cx - rx - 1));
    const x1 = Math.min(width - 3, Math.ceil(cx + rx + 1));
    const y0 = Math.max(2, Math.floor(cy - ry - 1));
    const y1 = Math.min(height - 3, Math.ceil(cy + ry + 1));
    for (let y = y0; y <= y1; y++) {
        const ny = (y - cy) / Math.max(1, ry);
        for (let x = x0; x <= x1; x++) {
            const nx = (x - cx) / Math.max(1, rx);
            const d2 = nx * nx + ny * ny;
            if (d2 >= 1) continue;
            const f = Math.pow(1 - Math.sqrt(d2), power) * alpha;
            if (f > 0.005) {
                addFlamePixel(data, width, height, x, y, rgb[0], rgb[1], rgb[2], f);
            }
        }
    }
}

/** Paint a small bright airborne spark or trailing ember streak. */
function paintSparkStreak(data, width, height, x0, y0, x1, y1, radius, temp, alpha) {
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = lerp(x0, x1, u);
        const py = lerp(y0, y1, u);
        const rHere = Math.max(0.7, radius * (0.35 + u * 0.75));
        const aHere = alpha * (0.28 + u * 0.72);
        const [r, g, b] = fireColor(clamp01(temp * (0.65 + u * 0.45)));
        const ix0 = Math.max(2, Math.floor(px - rHere - 1));
        const ix1 = Math.min(width - 3, Math.ceil(px + rHere + 1));
        const iy0 = Math.max(2, Math.floor(py - rHere - 1));
        const iy1 = Math.min(height - 3, Math.ceil(py + rHere + 1));
        for (let y = iy0; y <= iy1; y++) {
            for (let x = ix0; x <= ix1; x++) {
                const d = Math.hypot(x - px, y - py);
                if (d > rHere) continue;
                addFlamePixel(data, width, height, x, y, r, g, b, (1 - d / rHere) * aHere);
            }
        }
    }
}

/** Paint a soft smoke/ash/steam puff (alpha strictly <= maxAlpha). */
function paintPuff(data, width, height, cx, cy, rx, ry, rgbInner, rgbOuter, maxAlpha, theta, seed) {
    const x0 = Math.max(2, Math.floor(cx - rx * 1.25));
    const x1 = Math.min(width - 3, Math.ceil(cx + rx * 1.25));
    const y0 = Math.max(2, Math.floor(cy - ry * 1.25));
    const y1 = Math.min(height - 3, Math.ceil(cy + ry * 1.25));
    const sx = Math.cos(theta) * 0.55;
    const sy = Math.sin(theta) * 0.55;

    for (let y = y0; y <= y1; y++) {
        const ny = (y - cy) / Math.max(1, ry);
        for (let x = x0; x <= x1; x++) {
            const nx = (x - cx) / Math.max(1, rx);
            const d = Math.hypot(nx, ny);
            if (d > 1.24) continue;
            const n = fbm2D(x * 0.085 + sx, y * 0.085 + sy, 3, seed);
            const env = 1 - smoothstep(0.28, 1.15, d + (n - 0.5) * 0.52);
            if (env <= 0.01) continue;
            const shade = clamp01(0.45 - ny * 0.30 - nx * 0.22 + (n - 0.5) * 0.32);
            const r = lerp(rgbOuter[0], rgbInner[0], shade);
            const g = lerp(rgbOuter[1], rgbInner[1], shade);
            const b = lerp(rgbOuter[2], rgbInner[2], shade);
            blendPixel(data, width, height, x, y, r, g, b, env * maxAlpha);
        }
    }
}

/** Paint a subtle charred-ember glow bed & rising embers with zero tree silhouette. */
function paintRisingSparks(data, width, height, { cx, baseY, spreadX, riseH, count, phase, seed, lean = 8, size = 1.6 }) {
    const rng = makeRng(seed);
    for (let i = 0; i < count; i++) {
        const sx = cx + (rng() - 0.5) * spreadX;
        const speed = 0.7 + rng() * 0.7;
        const u = ((phase * speed + rng()) % 1 + 1) % 1;
        const px = sx + lean * u + Math.sin(u * Math.PI * 2 + i * 1.7) * (2.5 + rng() * 3.5);
        const py = baseY - riseH * u;
        const a = Math.sin(u * Math.PI) * (0.65 + rng() * 0.32);
        const temp = 0.68 + rng() * 0.30 - u * 0.25;
        paintSparkStreak(
            data, width, height,
            px - 1.5 - lean * 0.08, py + 2.6,
            px, py,
            size * (0.7 + rng() * 0.5),
            temp,
            a
        );
    }
}

function parseStageVersion(animation) {
    const m = /^(.+)-v([1-3])$/.exec(String(animation || ""));
    if (!m) return { stage: "brush-burn", version: 1 };
    return { stage: m[1], version: Number(m[2]) };
}

/** Crown envelope offset points aligned to each RA02 tree family's real geometry. */
function crownAnchorsFor(family, version, rng) {
    const pts = [];
    const shiftX = (version - 2) * 3;
    if (family.shape === "cone") {
        // Conical pine/fir: tapered tiers from baseY up to apexY
        const tiers = 5;
        for (let i = 0; i < tiers; i++) {
            const frac = i / (tiers - 1);
            const y = lerp(family.crownBaseY - 4, family.crownApexY + 7, frac);
            const hw = lerp(family.crownBaseHalfW * 0.92, 5, frac);
            const count = frac > 0.75 ? 1 : frac > 0.35 ? 2 : 3;
            for (let j = 0; j < count; j++) {
                const u = count === 1 ? 0 : (j / (count - 1)) * 2 - 1;
                pts.push({
                    x: family.crownX + shiftX * 0.6 + u * hw + (rng() - 0.5) * 4,
                    y: y + (rng() - 0.5) * 4,
                    scale: lerp(1.05, 0.72, frac)
                });
            }
        }
    } else if (family.shape === "umbrella") {
        // Wide flat desert acacia canopy
        const count = 8;
        for (let i = 0; i < count; i++) {
            const u = (i / (count - 1)) * 2 - 1;
            const y = family.crownY + Math.pow(u, 2) * 8 + (rng() - 0.5) * 8 - 2;
            pts.push({
                x: family.crownX + shiftX + u * family.crownRx * 0.88 + (rng() - 0.5) * 4,
                y,
                scale: 0.82 + (1 - Math.abs(u)) * 0.34
            });
        }
    } else {
        // Rounded broadleaf oak canopy
        const count = 9;
        for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + version * 0.45;
            const r = i === 0 ? 0.15 : 0.62 + (rng() - 0.5) * 0.25;
            pts.push({
                x: family.crownX + shiftX + Math.cos(ang) * family.crownRx * r * 0.85,
                y: family.crownY + Math.sin(ang) * family.crownRy * r * 0.78 + 4,
                scale: 0.86 + rng() * 0.34
            });
        }
    }
    return pts;
}

/**
 * Draw one frame of any tree family fire overlay (`n-bush-fire-broadleaf`,
 * `n-bush-fire-pine`, `n-bush-fire-desert`).
 * Strictly NO tree bark or green foliage silhouettes baked in!
 */
export function drawBushFireTreeOverlay(ctx, {
    familyId = "broadleaf",
    animation = "brush-burn-v1",
    frame = 0,
    frames = 5,
    width = 160,
    height = 160
} = {}) {
    const family = getBushFireFamily(familyId);
    const { stage, version } = parseStageVersion(animation);
    const total = Math.max(1, frames);
    const phase = (((frame % total) + total) % total) / total;
    const progress = total > 1 ? Math.max(0, Math.min(1, frame / (total - 1))) : 0;
    const theta = phase * Math.PI * 2;
    const seed = (familyId === "broadleaf" ? 1000 : familyId === "pine" ? 2000 : 3000) + version * 137;
    const rng = makeRng(seed);

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const bx = family.baseX + (version - 2) * 2.5;
    const by = family.baseY;

    if (stage === "brush-burn") {
        // Low understory brush bed glowing below the trunk
        const spread = family.shape === "pine" ? 25 : family.shape === "desert" ? 27 : 29;
        paintGlowBlob(data, width, height, bx, by + 1, spread * 1.15, 11, RGB.ember, 0.50, 1.4);
        paintGlowBlob(data, width, height, bx, by, spread * 0.75, 7, RGB.orange, 0.42, 1.5);
        // Subtle heat haze/smoke wisps behind brush flames
        for (let s = 0; s < 3; s++) {
            const sx = bx + (s - 1) * (spread * 0.42) + Math.sin(theta + s * 2.1) * 3;
            const sy = by - 14 - s * 4 - Math.cos(theta + s) * 2.5;
            paintPuff(data, width, height, sx, sy, 10 + s * 2, 8 + s, RGB.smokeWarm, RGB.smokeDeep, 0.28, theta, seed + 20 + s * 7);
        }
        // Row of low licking brush flames
        const tongueCount = 7;
        for (let i = 0; i < tongueCount; i++) {
            const u = (i / (tongueCount - 1)) * 2 - 1;
            const tx = bx + u * spread + (rng() - 0.5) * 4;
            const ty = by + 2 + Math.abs(u) * 2.5 + (rng() - 0.5) * 3;
            const th = (12 + (1 - Math.abs(u)) * 10) * (0.85 + Math.sin(theta + i * 1.4) * 0.16);
            paintFlameTongue(data, width, height, {
                baseX: tx, baseY: ty,
                tipH: th + (version === 3 ? 4 : 0),
                halfW: 5.5 + (1 - Math.abs(u)) * 2.5,
                lean: 4 + u * 2 + version * 1.2,
                theta: theta + i * 0.75,
                seed: seed + i * 19,
                intensity: 0.96,
                coreBoost: 0.92,
                smokeTip: i % 3 === 0
            });
        }
        paintRisingSparks(data, width, height, {
            cx: bx, baseY: by - 4, spreadX: spread * 1.8, riseH: 34, count: 7, phase, seed: seed + 301, lean: 10, size: 1.4
        });
    } else if (stage === "trunk-climb") {
        // Active brush embers at foot + tall ribboning flames racing up the trunk channel
        const baseSpread = family.shape === "pine" ? 21 : 24;
        paintGlowBlob(data, width, height, bx, by, baseSpread, 9, RGB.ember, 0.52, 1.4);
        paintGlowBlob(data, width, height, bx, lerp(by, family.trunkTopY, 0.55), 14, 24, RGB.orange, 0.32, 1.7);

        // Low brush still feeding the climb
        for (let i = -2; i <= 2; i++) {
            paintFlameTongue(data, width, height, {
                baseX: bx + i * (baseSpread * 0.36),
                baseY: by + 2,
                tipH: 13 + (2 - Math.abs(i)) * 4,
                halfW: 5.8,
                lean: 4 + i * 1.5,
                theta: theta + i * 0.9,
                seed: seed + 41 + i * 11,
                intensity: 0.9,
                coreBoost: 0.85
            });
        }

        // Spiralling climbing flame tongues hugging the trunk contour
        const steps = family.shape === "pine" ? 6 : 5;
        const leanTop = family.shape === "desert" ? -4 + (version - 2) * 3 : (version - 2) * 2;
        for (let i = 0; i < steps; i++) {
            const frac = i / (steps - 1);
            const yHere = lerp(by - 2, family.trunkTopY - 8, frac);
            const climbOffset = Math.sin(theta + frac * 5.2 + version) * (family.trunkHalfW * 0.85);
            const xHere = bx + leanTop * frac + climbOffset;
            paintFlameTongue(data, width, height, {
                baseX: xHere,
                baseY: yHere,
                tipH: 18 + (1 - frac * 0.25) * 10 + Math.sin(theta + i) * 3,
                halfW: 5.4 + (1 - frac) * 2.4,
                lean: 5 + Math.cos(theta + i) * 3.5,
                theta: theta + i * 0.65,
                seed: seed + 120 + i * 29,
                intensity: 1.0,
                coreBoost: 0.98,
                smokeTip: i >= steps - 2
            });
        }
        paintRisingSparks(data, width, height, {
            cx: bx, baseY: family.trunkTopY + 12, spreadX: 24, riseH: 48, count: 10, phase, seed: seed + 307, lean: 14, size: 1.5
        });
    } else if (stage === "crown-flash") {
        // One-shot flashover: ignition -> sudden full-canopy eruption -> roaring crown & sparks
        const surge = progress < 0.2
            ? lerp(0.55, 0.92, progress / 0.2)
            : progress < 0.65
                ? lerp(0.92, 1.15, (progress - 0.2) / 0.45)
                : lerp(1.15, 0.88, (progress - 0.65) / 0.35);
        const coreBoost = progress >= 0.15 && progress <= 0.45 ? 1.20 : 1.02;

        // Warm canopy-shaped radiance halo behind roaring tongues
        const glowRy = family.shape === "cone" ? 30 : family.shape === "desert" ? 20 : 28;
        const glowRx = family.shape === "cone" ? 24 : 33;
        paintGlowBlob(data, width, height, family.crownX, family.crownY + (family.shape === "cone" ? 6 : 2), glowRx * surge, glowRy * surge, RGB.orange, 0.46, 1.5);
        // Dark brown smoke cap lifting off the crown top
        const capY = (family.shape === "cone" ? family.crownApexY : family.crownY - family.crownRy) - 6 - progress * 16;
        paintPuff(data, width, height, family.crownX + 8 + progress * 12, capY, 20 + progress * 10, 13 + progress * 6, RGB.smokeWarm, RGB.smokeDeep, 0.44, theta, seed + 88);

        // Fiery tongues erupting simultaneously across the whole canopy silhouette
        const anchors = crownAnchorsFor(family, version, rng);
        for (let i = 0; i < anchors.length; i++) {
            const pt = anchors[i];
            const distFromCenter = Math.hypot(pt.x - family.crownX, pt.y - family.crownY);
            // Center flashes first on frame 0, then outer rim explodes outward
            const localScale = surge * pt.scale * (progress < 0.25 ? clamp01(1.18 - distFromCenter / 52) : 1.0);
            paintFlameTongue(data, width, height, {
                baseX: pt.x,
                baseY: pt.y + 8,
                tipH: (20 + localScale * 14) * (0.9 + rng() * 0.25),
                halfW: (7.5 + localScale * 3.8),
                lean: 5 + version * 1.4 + (pt.x - family.crownX) * 0.14,
                theta: theta + i * 0.55,
                seed: seed + 200 + i * 31,
                intensity: clamp01(0.95 + localScale * 0.12),
                coreBoost,
                smokeTip: progress > 0.5 && i % 3 === 0
            });
        }
        // Feed flames from lower trunk as well
        paintFlameTongue(data, width, height, {
            baseX: bx, baseY: by - 2, tipH: 22, halfW: 6.5, lean: 4, theta, seed: seed + 281, intensity: 0.85, coreBoost: 0.85
        });
        paintRisingSparks(data, width, height, {
            cx: family.crownX + 6, baseY: family.crownY + 4, spreadX: 52, riseH: 52, count: 14, phase: progress, seed: seed + 311, lean: 18, size: 1.7
        });
    } else if (stage === "fire-wall") {
        // Broad horizontal wall of fire spanning neighboring trees (seamless overlap left/right!)
        const wallY = family.shape === "cone" ? 96 : family.shape === "desert" ? 84 : 88;
        const wallHeight = family.shape === "cone" ? 56 : family.shape === "desert" ? 46 : 54;
        // Wide glowing thermal curtain bridging across tile edges [10..150]
        paintGlowBlob(data, width, height, 80, wallY - 18, 72, 34, RGB.ember, 0.56, 1.35);
        paintGlowBlob(data, width, height, 80, wallY - 12, 62, 24, RGB.orange, 0.44, 1.5);
        // Rolling brown-black upper smoke crest
        for (let s = 0; s < 5; s++) {
            const sx = 22 + s * 29 + Math.sin(theta + s * 1.3) * 5;
            const sy = wallY - wallHeight + 6 + Math.cos(theta + s) * 4;
            paintPuff(data, width, height, sx, sy, 18, 13, RGB.smokeWarm, RGB.smokeDeep, 0.42, theta, seed + 400 + s * 17);
        }
        // Dense bank of surging tall flames across the full 140px span
        const cols = 11;
        for (let i = 0; i < cols; i++) {
            const u = i / (cols - 1);
            const fx = lerp(12, 148, u) + (rng() - 0.5) * 6;
            const arch = 0.78 + Math.sin(u * Math.PI) * 0.28 + (version === 2 ? Math.cos(u * Math.PI * 2) * 0.12 : 0);
            const th = wallHeight * arch * (0.85 + Math.sin(theta + i * 0.85) * 0.18);
            paintFlameTongue(data, width, height, {
                baseX: fx,
                baseY: wallY + 6 + Math.sin(i * 1.7 + version) * 4,
                tipH: th,
                halfW: 11.5 + (i % 2) * 2.5,
                lean: 8 + Math.sin(theta + i) * 3,
                theta: theta + i * 0.52,
                seed: seed + 450 + i * 23,
                intensity: 1.0,
                coreBoost: 1.05,
                smokeTip: i % 2 === 0
            });
        }
        paintRisingSparks(data, width, height, {
            cx: 80, baseY: wallY - 10, spreadX: 118, riseH: 64, count: 16, phase, seed: seed + 503, lean: 24, size: 1.7
        });
    } else if (stage === "branch-fall") {
        // Burning twigs/boughs tearing loose from canopy and falling with spark trails (zero green foliage!)
        const crownTop = family.shape === "cone" ? family.crownApexY + 12 : family.crownY - 6;
        // Lingering crown ember glow where the branches broke free
        paintGlowBlob(data, width, height, family.crownX + 4, crownTop + 12, 20, 14, RGB.orange, 0.34, 1.5);
        paintFlameTongue(data, width, height, {
            baseX: family.crownX - 6 + (version - 2) * 4,
            baseY: crownTop + 18,
            tipH: 18,
            halfW: 6.2,
            lean: 6,
            theta,
            seed: seed + 541,
            intensity: 0.78,
            coreBoost: 0.85
        });

        const branchCount = 4 + (version % 2);
        for (let i = 0; i < branchCount; i++) {
            const delay = i * 0.14;
            const localT = clamp01((progress - delay) / Math.max(0.35, 1 - delay));
            const startX = family.crownX + (i - (branchCount - 1) / 2) * 14 + (version - 2) * 4;
            const startY = crownTop + 6 + (i % 3) * 10;
            const driftX = (i % 2 === 0 ? 1 : -0.65) * (18 + i * 7);
            const fallY = 58 + (i % 2) * 14;
            const xNow = startX + driftX * localT;
            const yNow = Math.min(by + 16, startY + fallY * Math.pow(localT, 1.45));
            const ang = (i % 2 === 0 ? 0.55 : -0.45) + localT * (i % 2 === 0 ? 1.5 : -1.2);

            // Fiery spark/flame ribbon trail behind each falling branch shard
            const tailX = xNow - driftX * 0.24;
            const tailY = Math.max(6, yNow - 18 * (0.4 + localT * 0.6));
            paintSparkStreak(data, width, height, tailX, tailY, xNow, yNow, 2.8, 0.72, 0.85);
            // Glowing ember core branch segment (no unburnt brown bark!)
            const dx = Math.cos(ang) * 9;
            const dy = Math.sin(ang) * 9;
            paintSparkStreak(data, width, height, xNow - dx, yNow - dy, xNow + dx, yNow + dy, 3.3, 0.92, 0.98);
            paintFlameTongue(data, width, height, {
                baseX: xNow,
                baseY: yNow + 2,
                tipH: 13 + (1 - localT) * 6,
                halfW: 4.5,
                lean: 4 - driftX * 0.12,
                theta: theta + i * 1.1,
                seed: seed + 600 + i * 17,
                intensity: 0.94,
                coreBoost: 0.95
            });

            // Impact spark splash once branch reaches ground line
            if (yNow >= by + 4) {
                for (let s = 0; s < 4; s++) {
                    const sa = -0.3 - s * 0.68;
                    paintSparkStreak(
                        data, width, height,
                        xNow, yNow,
                        xNow + Math.cos(sa) * (9 + s * 3),
                        yNow + Math.sin(sa) * (6 + s * 2.5),
                        1.6, 0.85, 0.78 * (1 - localT * 0.4)
                    );
                }
            }
        }
    } else if (stage === "trunk-break") {
        // White-hot glowing stress crack snapping the trunk + ember-lit fracture arc (NO unlit trunk!)
        const breakY = lerp(by, family.trunkTopY, 0.45);
        const dir = version === 2 ? -1 : 1; // v2 snaps left, v1/v3 snap right
        const snapAng = dir * lerp(0.08, 1.32, Math.pow(progress, 1.25));
        const flashIntensity = progress < 0.35 ? lerp(0.75, 1.0, progress / 0.35) : lerp(1.0, 0.62, (progress - 0.35) / 0.65);

        // Glowing snap point burst at the crack
        paintGlowBlob(data, width, height, bx, breakY, 18 * flashIntensity, 14 * flashIntensity, RGB.orange, 0.65 * flashIntensity, 1.4);
        paintGlowBlob(data, width, height, bx, breakY, 7 * flashIntensity, 6 * flashIntensity, RGB.core, 0.72 * flashIntensity, 1.8);

        // Ember-lit fracture arc outlining the breaking upper axis (pure glow/fire, zero bark!)
        const arcLen = family.shape === "cone" ? 42 : 38;
        const ex = bx + Math.sin(snapAng) * arcLen;
        const ey = breakY - Math.cos(snapAng) * arcLen;
        paintSparkStreak(data, width, height, bx, breakY, ex, ey, 3.6, 0.78 * flashIntensity + 0.16, 0.84);
        // Trailing flames licking off the snapping seam & tip
        for (let k = 0; k <= 3; k++) {
            const u = k / 3;
            const px = lerp(bx, ex, u);
            const py = lerp(breakY, ey, u);
            paintFlameTongue(data, width, height, {
                baseX: px,
                baseY: py + 2,
                tipH: 14 + u * 8,
                halfW: 4.8 + (1 - u) * 2.2,
                lean: dir * 6 + 3,
                theta: theta + k * 0.9,
                seed: seed + 700 + k * 19,
                intensity: 0.94,
                coreBoost: k === 0 ? 1.15 : 0.90,
                smokeTip: k >= 2
            });
        }
        // Jagged flying ember splinters bursting out of the snap point
        for (let s = 0; s < 8; s++) {
            const sa = (dir > 0 ? -0.9 : Math.PI + 0.9) + (s - 3.5) * 0.42;
            const dist = 6 + progress * (18 + (s % 3) * 11);
            const sx = bx + Math.cos(sa) * dist;
            const sy = breakY + Math.sin(sa) * dist * 0.75 + progress * progress * 14;
            paintSparkStreak(data, width, height, sx - Math.cos(sa) * 5, sy - Math.sin(sa) * 3.5, sx, sy, 1.8, 0.86, 0.88 * (1 - progress * 0.35));
        }
        // Soft smoke puff blooming from the fracture
        paintPuff(data, width, height, bx + dir * 6, breakY - 12 - progress * 18, 16 + progress * 10, 12 + progress * 8, RGB.smokeWarm, RGB.smokeDeep, 0.40, theta, seed + 733);
    } else if (stage === "glowing-ash") {
        // Post-fire: pulsing dull-orange glowing ember fissures on trunk + drifting pale ash & gentle smoke
        const pulse = 0.76 + Math.sin(theta) * 0.24;
        // Soft bed of cooling charcoal embers & grey ash at ground root
        paintGlowBlob(data, width, height, bx, by + 1, 22, 8, RGB.ember, 0.50 * pulse, 1.45);
        paintGlowBlob(data, width, height, bx, by, 12, 4.5, RGB.orange, 0.36 * pulse, 1.7);

        // Glowing ember fissures climbing the charred trunk line (pure ember light, NO bark!)
        const fissures = 5;
        for (let i = 0; i < fissures; i++) {
            const u = i / (fissures - 1);
            const fy = lerp(by - 2, family.trunkTopY + 2, u);
            const fx = bx + Math.sin(u * 4.5 + version * 1.4) * (family.trunkHalfW * 0.85);
            const r = 3.2 + (1 - u) * 2.0;
            const locPulse = 0.72 + Math.sin(theta + i * 1.3) * 0.28;
            paintGlowBlob(data, width, height, fx, fy, r * 1.8, r * 1.4, RGB.ember, 0.58 * locPulse, 1.3);
            paintGlowBlob(data, width, height, fx, fy, r * 0.9, r * 0.8, RGB.orange, 0.62 * locPulse, 1.7);
            if (i % 2 === 0) {
                paintGlowBlob(data, width, height, fx, fy, r * 0.45, r * 0.45, RGB.yellow, 0.48 * locPulse, 1.8);
            }
        }
        // Thin curling post-burn smoke wisps
        for (let s = 0; s < 3; s++) {
            const u = ((phase + s / 3) % 1);
            const sx = bx + 5 * u + Math.sin(u * Math.PI * 2 + s) * 4;
            const sy = family.trunkTopY - 4 - u * 34;
            paintPuff(data, width, height, sx, sy, 8 + u * 9, 6 + u * 6, RGB.smokeRim, RGB.smokeMid, 0.30 * Math.sin(u * Math.PI), theta, seed + 820 + s * 13);
        }
        // Falling/settling pale-grey ash flakes drifting downwind
        for (let a = 0; a < 14; a++) {
            const u = ((phase + rng()) % 1);
            const ax = bx - 22 + rng() * 52 + u * 16 + Math.sin(u * Math.PI * 2 + a) * 4;
            const ay = family.crownY - 10 + u * 58;
            const aa = Math.sin(u * Math.PI) * 0.72;
            const col = a % 3 === 0 ? RGB.ashDark : RGB.ashLight;
            blendPixel(data, width, height, Math.round(ax), Math.round(ay), col[0], col[1], col[2], aa);
            blendPixel(data, width, height, Math.round(ax) + 1, Math.round(ay), col[0], col[1], col[2], aa * 0.7);
            if (a % 4 === 0) {
                addFlamePixel(data, width, height, Math.round(ax), Math.round(ay) + 1, RGB.orange[0], RGB.orange[1], RGB.orange[2], aa * 0.45);
            }
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of the tall leaning brown-black smoke column (`n-bush-fire-smoke`).
 * Visible from afar over woods and fog; strictly <= 0.60 alpha (DS16 §5).
 */
export function drawBushFireSmokeColumn(ctx, {
    animation = "column-v1",
    frame = 0,
    frames = 6,
    width = 112,
    height = 192
} = {}) {
    const m = /^column-v([1-3])$/.exec(String(animation || ""));
    const version = m ? Number(m[1]) : 1;
    const total = Math.max(1, frames);
    const phase = (((frame % total) + total) % total) / total;
    const theta = phase * Math.PI * 2;
    const seed = 4100 + version * 191;

    const img = ctx.createImageData(width, height);
    const data = img.data;

    const mouthX = width * 0.30;
    const mouthY = height * 0.92;
    const maxRise = height * (0.82 + version * 0.03);
    const leanRight = width * (0.36 + version * 0.08);
    const baseRad = 8 + version * 1.4;
    const topRad = 26 + version * 3.5;

    const sx = Math.cos(theta) * 0.55;
    const sy = Math.sin(theta) * 0.55;

    for (let y = 2; y < height - 2; y++) {
        const dy = mouthY - y;
        if (dy < -6 || dy > maxRise + topRad * 0.8) continue;
        const t = clamp01(dy / maxRise);
        const edgeFadeY = smoothstep(2, 18, y) * smoothstep(height - 2, height - 10, y);

        const cx = mouthX + leanRight * Math.pow(t, 1.18) + Math.sin(t * 5.6 - theta + version) * (2.5 + t * 5.5);
        const rad = lerp(baseRad, topRad, Math.pow(t, 0.72));
        const vEnv = smoothstep(-4, 10, dy) * (1 - smoothstep(0.68, 1.05, t) * 0.85);
        if (vEnv <= 0.01) continue;

        for (let x = 2; x < width - 2; x++) {
            const edgeFadeX = smoothstep(2, 10, x) * smoothstep(width - 2, width - 12, x);
            const dx = (x - cx) / Math.max(1, rad);
            if (Math.abs(dx) > 1.55) continue;

            // Billowing wood-smoke FBM scrolling upward along theta
            const n1 = fbm2D(x * 0.055 + sx, y * 0.048 - t * 2.2 + sy, 3, seed);
            const n2 = fbm2D(x * 0.11 - sy * 0.6, y * 0.095 - t * 3.4 + sx * 0.6, 2, seed + 47);
            const billow = (n1 - 0.5) * 0.75 + (n2 - 0.5) * 0.35;
            const radial = 1 - smoothstep(0.28, 1.16, Math.abs(dx) + billow * 0.65);
            if (radial <= 0.01) continue;

            const density = radial * vEnv * edgeFadeX * edgeFadeY;
            const alpha = Math.min(BUSH_FIRE_SMOKE_MAX_ALPHA, density * (0.58 + (1 - t) * 0.10));
            if (alpha <= 0.008) continue;

            // Warm burnt-umber brown-black smoke lit from upper-left sun (DS13) + faint orange bounce at mouth
            const sunLit = clamp01(0.45 - dx * 0.36 + t * 0.18 + (n1 - 0.48) * 0.36);
            let r = lerp(RGB.smokeDeep[0], RGB.smokeRim[0], sunLit * 0.78);
            let g = lerp(RGB.smokeDeep[1], RGB.smokeRim[1], sunLit * 0.72);
            let b = lerp(RGB.smokeDeep[2], RGB.smokeRim[2], sunLit * 0.64);
            // Warm ember reflection strictly near the bottom of the column
            if (t < 0.24) {
                const bounce = (1 - t / 0.24) * clamp01(1 - Math.abs(dx) * 0.75) * (0.45 + n2 * 0.3);
                r = lerp(r, RGB.orange[0], bounce * 0.62);
                g = lerp(g, RGB.orange[1], bounce * 0.46);
                b = lerp(b, RGB.orange[2], bounce * 0.18);
            }
            blendPixel(data, width, height, x, y, r, g, b, alpha);
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of flying burning leaves / pine needles / desert ember brands
 * drifting ahead with the wind (`n-bush-fire-leaves`).
 */
export function drawBushFireFlyingLeaves(ctx, {
    animation = "broadleaf-v1",
    frame = 0,
    frames = 4,
    width = 96,
    height = 72
} = {}) {
    const m = /^(broadleaf|pine|desert)-v([1-3])$/.exec(String(animation || ""));
    const family = m ? m[1] : "broadleaf";
    const version = m ? Number(m[2]) : 1;
    const total = Math.max(1, frames);
    const phase = (((frame % total) + total) % total) / total;
    const seed = (family === "broadleaf" ? 5100 : family === "pine" ? 5400 : 5700) + version * 89;
    const rng = makeRng(seed);

    const img = ctx.createImageData(width, height);
    const data = img.data;

    const count = family === "pine" ? 13 : family === "desert" ? 11 : 9;
    for (let i = 0; i < count; i++) {
        const u0 = rng();
        const u = (u0 + phase) % 1;
        const laneY = 12 + rng() * (height - 24);
        const px = 10 + u * (width - 20);
        const py = laneY + Math.sin(u * Math.PI * 2 + i * 1.9 + version) * 6 - u * 4;
        const edgeFade = Math.sin(u * Math.PI);
        const alpha = clamp01(0.28 + edgeFade * 0.72);
        const ang = (rng() - 0.5) * 1.2 + Math.sin(phase * Math.PI * 2 + i) * 0.45;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);

        // Short trailing spark ribbon ahead of each flying brand
        paintSparkStreak(data, width, height, px - 10, py + 2.5, px - 2, py + 0.5, 1.3, 0.72, alpha * 0.62);

        if (family === "broadleaf") {
            // Curved burning leaf oval with glowing ember edge & charred center
            for (let ly = -4; ly <= 4; ly++) {
                for (let lx = -5; lx <= 5; lx++) {
                    const d = (lx * lx) / 25 + (ly * ly) / 9;
                    if (d > 1) continue;
                    const wx = Math.round(px + lx * cosA - ly * sinA);
                    const wy = Math.round(py + lx * sinA + ly * cosA);
                    const rim = d > 0.45 ? 1 : 0;
                    const [r, g, b] = rim ? fireColor(0.86 - d * 0.14) : RGB.char;
                    addFlamePixel(data, width, height, wx, wy, r, g, b, alpha * (rim ? 0.98 : 0.85));
                }
            }
        } else if (family === "pine") {
            // Fast fanning blazing needle streak cluster
            for (let n = -1; n <= 1; n++) {
                const na = ang + n * 0.32;
                const x1 = px + Math.cos(na) * 6.5;
                const y1 = py + Math.sin(na) * 6.5;
                paintSparkStreak(data, width, height, px - Math.cos(na) * 3, py - Math.sin(na) * 3, x1, y1, 1.4, 0.90, alpha);
            }
        } else {
            // Dry desert ember twig & glowing flake carried flat on wind
            paintSparkStreak(data, width, height, px - cosA * 6, py - sinA * 6, px + cosA * 6, py + sinA * 6, 1.8, 0.84, alpha);
            addFlamePixel(data, width, height, Math.round(px), Math.round(py), RGB.yellow[0], RGB.yellow[1], RGB.yellow[2], alpha * 0.92);
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of soft orange night under-glow (`n-bush-fire-glow`).
 * Smooth low-frequency firelight flicker (DS16 §5 compliant).
 */
export function drawBushFireNightGlow(ctx, {
    animation = "crown-glow",
    frame = 0,
    frames = 4,
    width = 160,
    height = 128
} = {}) {
    const total = Math.max(1, frames);
    const phase = (((frame % total) + total) % total) / total;
    const theta = phase * Math.PI * 2;
    const scale = animation === "brush-glow" ? 0.72 : animation === "wall-glow" ? 1.24 : 1.0;
    const strength = animation === "brush-glow" ? 0.72 : animation === "wall-glow" ? 0.96 : 0.88;
    const flicker = 0.90 + Math.sin(theta) * 0.10;

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const cx = width * 0.38;
    const cy = height * 0.66;
    const rx = Math.min(width * 0.48, 56 * scale * flicker);
    const ry = Math.min(height * 0.46, 36 * scale * flicker);

    // Wide warm ground scatter pool
    for (let y = 2; y < height - 2; y++) {
        const ny = (y - cy) / Math.max(1, ry);
        if (Math.abs(ny) > 1.05) continue;
        for (let x = 2; x < width - 2; x++) {
            const nx = (x - cx) / Math.max(1, rx);
            const d = Math.hypot(nx, ny);
            if (d >= 1) continue;
            const n = fbm2D(x * 0.045 + Math.cos(theta) * 0.3, y * 0.055 + Math.sin(theta) * 0.3, 2, 6200);
            const falloff = Math.pow(1 - d, 1.85) * (0.86 + n * 0.24);
            const alpha = clamp01(falloff * strength * 0.68);
            if (alpha <= 0.005) continue;
            const hot = Math.pow(1 - d, 2.2);
            const r = lerp(RGB.glowOuter[0], RGB.yellow[0], hot * 0.75);
            const g = lerp(RGB.glowOuter[1], RGB.yellow[1], hot * 0.62);
            const b = lerp(RGB.glowOuter[2], RGB.yellow[2], hot * 0.38);
            blendPixel(data, width, height, x, y, r, g, b, alpha);
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of fire suppression overlay (`n-bush-fire-suppress`):
 *  - `foam-v1..v3`: creeping 1950s creamy off-white chemical foam blanket smothering embers
 *  - `rain-douse-v1..v3`: slanted diagonal rain streaks colliding with fading sparks + splash puffs
 *  - `steam-v1..v3`: billowing translucent white-grey steam rising from extinguished embers
 */
export function drawBushFireSuppressOverlay(ctx, {
    animation = "foam-v1",
    frame = 0,
    frames = 4,
    width = 160,
    height = 160
} = {}) {
    const m = /^(foam|rain-douse|steam)-v([1-3])$/.exec(String(animation || ""));
    const kind = m ? m[1] : "foam";
    const version = m ? Number(m[2]) : 1;
    const total = Math.max(1, frames);
    const phase = (((frame % total) + total) % total) / total;
    const progress = total > 1 ? Math.max(0, Math.min(1, frame / (total - 1))) : 0;
    const theta = phase * Math.PI * 2;
    const seed = 7100 + version * 149 + (kind === "rain-douse" ? 300 : kind === "steam" ? 600 : 0);
    const rng = makeRng(seed);

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const bx = 61 + (version - 2) * 2;
    const by = 95;

    if (kind === "foam") {
        // Spreading creamy off-white protein foam blanket smothering brush & lower trunk
        const spread = lerp(0.58, 1.08, progress);
        const rx = 31 * spread;
        const ry = 13 * spread;
        for (let y = Math.max(2, Math.floor(by - ry * 2.2)); y <= Math.min(height - 3, Math.ceil(by + ry * 1.4)); y++) {
            for (let x = Math.max(2, Math.floor(bx - rx * 1.4)); x <= Math.min(width - 3, Math.ceil(bx + rx * 1.4)); x++) {
                const nx = (x - bx) / Math.max(1, rx);
                const ny = (y - (by + 2)) / Math.max(1, ry);
                const n = fbm2D(x * 0.10, y * 0.12, 3, seed);
                const d = Math.hypot(nx, ny) + (n - 0.5) * 0.45;
                if (d > 1.08) continue;
                const cov = 1 - smoothstep(0.68, 1.06, d);
                if (cov <= 0.01) continue;
                // Subtle bubble highlights and darker concave dimples (1950s chemical foam)
                const bub = valueNoise2D(x * 0.42, y * 0.42, seed + 29);
                const lit = clamp01(0.52 - ny * 0.25 - nx * 0.18 + (bub - 0.5) * 0.42);
                const r = lerp(RGB.foamEdge[0], RGB.foamBright[0], lit);
                const g = lerp(RGB.foamEdge[1], RGB.foamBright[1], lit);
                const b = lerp(RGB.foamEdge[2], RGB.foamBright[2], lit);
                blendPixel(data, width, height, x, y, r, g, b, cov * 0.90);
            }
        }
        // Dying orange embers peeking out on early frames, then smothered
        const emberCount = Math.max(0, Math.round((1 - progress * 0.85) * 6));
        for (let e = 0; e < emberCount; e++) {
            const ex = bx + (rng() - 0.5) * 34;
            const ey = by + (rng() - 0.5) * 10;
            paintGlowBlob(data, width, height, ex, ey, 3.6, 2.2, RGB.orange, 0.72 * (1 - progress * 0.5), 1.5);
        }
        // Light rising white fizz/steam puffs above the foam line
        for (let s = 0; s < 4; s++) {
            const sx = bx + (s - 1.5) * 13 + Math.sin(theta + s) * 3;
            const sy = by - 12 - progress * 16 - (s % 2) * 8;
            paintPuff(data, width, height, sx, sy, 11, 8, RGB.steamBright, RGB.steamSoft, 0.36, theta, seed + 90 + s * 11);
        }
    } else if (kind === "rain-douse") {
        // Diagonal rain veil streaks slanted gently from upper-left to lower-right
        const dropCount = 26;
        for (let i = 0; i < dropCount; i++) {
            const baseU = rng();
            const u = (baseU + phase) % 1;
            const dx0 = 18 + rng() * 88 + u * 18;
            const dy0 = 12 + u * 96 - (i % 3) * 12;
            const len = 11 + (i % 4) * 3;
            const x1 = dx0 + len * 0.34;
            const y1 = dy0 + len;
            const alpha = Math.sin(u * Math.PI) * 0.56;
            const steps = 12;
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                const px = Math.round(lerp(dx0, x1, t));
                const py = Math.round(lerp(dy0, y1, t));
                blendPixel(data, width, height, px, py, RGB.rain[0], RGB.rain[1], RGB.rain[2], alpha * (0.35 + t * 0.65));
            }
        }
        // Sputtering orange embers struck by rain + small steam splashes
        for (let e = 0; e < 4; e++) {
            const ex = bx + (e - 1.5) * 12 + Math.sin(theta + e * 2.1) * 3;
            const ey = by - (e % 2) * 18 + Math.cos(theta + e) * 2;
            paintGlowBlob(data, width, height, ex, ey, 4.2, 2.8, RGB.orange, 0.48, 1.5);
            paintPuff(data, width, height, ex + 2, ey - 10, 9, 7, RGB.steamBright, RGB.steamSoft, 0.38, theta, seed + 140 + e * 13);
        }
    } else {
        // Billowing translucent extinguishing steam rising over the wet tree (strictly <= 0.58 alpha)
        for (let i = 0; i < 6; i++) {
            const u = (phase + i / 6) % 1;
            const sx = bx + (rng() - 0.5) * 38 + u * 18 + Math.sin(u * Math.PI * 2 + i) * 5;
            const sy = by + 2 - u * 72;
            const rx = 14 + u * 18;
            const ry = 10 + u * 12;
            const a = Math.sin(u * Math.PI) * BUSH_FIRE_STEAM_MAX_ALPHA;
            paintPuff(data, width, height, sx, sy, rx, ry, RGB.steamBright, RGB.steamSoft, a, theta, seed + 220 + i * 19);
        }
        // Cap accumulated overlap opacity so steam stays strictly DS16 <= 0.60
        const maxAlphaByte = Math.round(BUSH_FIRE_STEAM_MAX_ALPHA * 255);
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] > maxAlphaByte) data[i] = maxAlphaByte;
        }
    }

    ctx.putImageData(img, 0, 0);
}
