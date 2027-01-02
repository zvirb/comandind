/**
 * Deterministic pixel-field generator for GV17 smog sprites:
 *  - `n-smog-chimney`: 4 strengths x 8 seamlessly looping plumes (64x96, alpha <= 0.60, 0-alpha border)
 *  - `n-smog-bank-1..4`: dual-grid 16-corner Wang masks m1..m15 (4 looping drift frames)
 *    + gather (6 frames) + thin (6 frames) at 48x48, strictly periodic C1 seamless!
 *  - `n-smog-glow`: day/dusk/night lamp Mie halos & dull fire ember glows (96x96, 0-alpha border)
 *
 * Pure deterministic: zero DOM dependencies, zero Math.random().
 */

import {
    SMOG_BANK_DRIFT_FRAMES,
    SMOG_BANK_TRANSITION_FRAMES,
    SMOG_CHIMNEY_FRAMES,
    SMOG_GLOW_FRAMES,
    getSmogStepConfig
} from "../../src/data/smogCatalog.js";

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
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth periodic 2D value noise wrapping cleanly modulo (periodX, periodY). */
function periodicNoise2D(x, y, periodX, periodY, seed) {
    const px = ((x % periodX) + periodX) % periodX;
    const py = ((y % periodY) + periodY) % periodY;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x1 = (x0 + 1) % periodX;
    const y1 = (y0 + 1) % periodY;
    const a = hash2(x0, y0, seed);
    const b = hash2(x1, y0, seed);
    const c = hash2(x0, y1, seed);
    const d = hash2(x1, y1, seed);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** Multi-octave strictly periodic FBM in [0, 1]. */
function periodicFbm(u, v, basePeriod, octaves, seed) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let period = basePeriod;
    for (let o = 0; o < octaves; o++) {
        sum += amp * periodicNoise2D(u * period, v * period, period, period, seed + o * 31);
        norm += amp;
        amp *= 0.5;
        period *= 2;
    }
    return norm > 0 ? sum / norm : 0;
}

/** Non-periodic smooth value noise for non-tiling plumes and glows. */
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
        sum += amp * valueNoise2D(x * freq, y * freq, seed + o * 17);
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
    }
    return norm > 0 ? sum / norm : 0;
}

/**
 * Draw one frame of the 4-strength chimney smoke plume (`n-smog-chimney`).
 * Anchor is `[0.5, 0.90]`, leaning slightly right (downwind default).
 * Outer 2 px border strictly `alpha === 0`; peak opacity strictly <= `cfg.plumeMaxAlpha` (<= 0.60).
 */
export function drawSmogChimneyPlume(ctx, { animation = "plume-1", frame = 0, frames = SMOG_CHIMNEY_FRAMES, width = 64, height = 96 } = {}) {
    const match = /^plume-([1-4])$/.exec(String(animation));
    const step = match ? Number(match[1]) : 1;
    const cfg = getSmogStepConfig(step);
    const baseRgb = hexToRgb(cfg.baseColor);
    const midRgb = hexToRgb(cfg.midColor);
    const darkRgb = hexToRgb(cfg.groundDarkColor);
    const total = Math.max(1, frames || SMOG_CHIMNEY_FRAMES);
    const phase = (((frame % total) + total) % total) / total;
    const theta = phase * Math.PI * 2;

    const img = ctx.createImageData(width, height);
    const data = img.data;

    // Chimney mouth sits near bottom-center; plumes billow up & gently right
    const mouthX = width * 0.44;
    const mouthY = height * 0.89;
    const maxRise = height * (0.56 + step * 0.085); // step 1 shortest, step 4 towering column
    const baseRadius = 3.2 + step * 1.45;
    const topRadius = 7.5 + step * 4.4;
    const driftRight = width * (0.20 + step * 0.065);
    const seed = 700 + step * 97;

    // Periodic circular advection along theta for perfectly seamless looping
    const swirlX = Math.cos(theta) * 0.45;
    const swirlY = Math.sin(theta) * 0.45;

    for (let y = 0; y < height; y++) {
        // Strict 2 px zero-alpha border (never clip in ?debug=roster)
        if (y < 2 || y >= height - 2) continue;
        const dy = mouthY - y;
        if (dy < -4 || dy > maxRise + topRadius * 0.65) continue;
        const t = clamp01(dy / maxRise);

        // Soft top & bottom fade so plumes emerge from the stack and dissolve naturally
        const edgeFadeY = smoothstep(2, 12, y) * smoothstep(height - 2, height - 7, y);
        const riseCenterX = mouthX + driftRight * Math.pow(t, 1.32) + Math.sin(t * 5.2 - theta) * (1.2 + t * 2.2);
        const radius = lerp(baseRadius, topRadius, Math.pow(t, 0.78));

        // Vertical density envelope: tight & thick near mouth, gently thinning as it lifts
        const vEnv = smoothstep(-2.5, 4.5, dy) * (1 - smoothstep(0.55 - step * 0.04, 1.03, t) * (0.96 - step * 0.03));
        if (vEnv <= 0.002) continue;

        for (let x = 0; x < width; x++) {
            if (x < 2 || x >= width - 2) continue;
            const edgeFadeX = smoothstep(2, 7, x) * smoothstep(width - 2, width - 8, x);
            const dx = x - riseCenterX;
            const dist = Math.abs(dx) / Math.max(0.5, radius);
            if (dist > 1.75) continue;

            // Advected turbulent billows (blend two half-cycle samples so frame 0 wraps seamlessly to frame N!)
            const u0 = x / 18 + swirlX;
            const v0 = (dy / 16) - phase * 2.0 + swirlY * 0.35;
            const v1 = (dy / 16) - ((phase + 0.5) % 1) * 2.0 + swirlY * 0.35;
            const nA = fbm2D(u0, v0, 3, seed);
            const nB = fbm2D(u0 + 7.3, v1 + 3.1, 3, seed);
            const wA = 0.5 - 0.5 * Math.cos(theta);
            const n = lerp(nA, nB, wA);

            const nFine = fbm2D(x / 8.5 + swirlY * 0.5, dy / 9.5 - phase * 2.0, 2, seed + 53);
            const radial = 1 - smoothstep(0.28 + n * 0.25, 1.25 + n * 0.42, dist);
            if (radial <= 0.002) continue;

            // Combine radial falloff + turbulent billow silhouette
            const billow = smoothstep(0.26 - step * 0.045, 0.78, n * 0.72 + nFine * 0.28);
            const coreBoost = (1 - smoothstep(0, 0.42, t)) * (1 - smoothstep(0, 0.75, dist)) * (0.25 + step * 0.12);
            const rawDensity = clamp01((radial * (0.48 + billow * 0.72) + coreBoost) * vEnv * edgeFadeX * edgeFadeY);
            if (rawDensity <= 0.008) continue;

            const alpha = clamp01(rawDensity * cfg.plumeMaxAlpha);

            // Directional upper-left sunlight (DS13) + darker coal-soot core near mouth on steps 3-4
            const lightFactor = clamp01(0.55 - (dx / Math.max(1, radius)) * 0.42 + (nFine - 0.45) * 0.38);
            const sootCore = clamp01((1 - t * 1.45) * (1 - dist * 0.7) * cfg.sootBias * 1.45);
            const underside = clamp01((1 - lightFactor) * 0.75 + sootCore);

            let r = lerp(baseRgb[0], midRgb[0], clamp01(1 - lightFactor));
            let g = lerp(baseRgb[1], midRgb[1], clamp01(1 - lightFactor));
            let b = lerp(baseRgb[2], midRgb[2], clamp01(1 - lightFactor));
            r = lerp(r, darkRgb[0], underside * (0.55 + cfg.sootBias * 0.45));
            g = lerp(g, darkRgb[1], underside * (0.55 + cfg.sootBias * 0.45));
            b = lerp(b, darkRgb[2], underside * (0.55 + cfg.sootBias * 0.45));

            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.min(Math.round(cfg.plumeMaxAlpha * 255), Math.round(alpha * 255));
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Evaluate the dual-grid 4-corner Wang mask using C1 Hermite interpolation so
 * adjacent tiles always agree in both value and normal slope across every edge.
 */
function wangMaskValue(mask, u, v, wobble) {
    const tl = (mask & 1) ? 1 : 0;
    const tr = (mask & 2) ? 1 : 0;
    const br = (mask & 4) ? 1 : 0;
    const bl = (mask & 8) ? 1 : 0;
    const eu = clamp01(u);
    const ev = clamp01(v);
    const su = eu * eu * (3 - 2 * eu);
    const sv = ev * ev * (3 - 2 * ev);
    const bilinear = tl * (1 - su) * (1 - sv)
        + tr * su * (1 - sv)
        + br * su * sv
        + bl * (1 - su) * sv;
    if (bilinear <= 0.001) return 0;
    if (bilinear >= 0.999) return 1;
    // Pin wobble strictly to 0 on corners so adjacent matching Wang edges stay exact!
    const edgeWeight = Math.sin(Math.PI * eu) ** 2 * (1 - Math.sin(Math.PI * ev) ** 2)
        + Math.sin(Math.PI * ev) ** 2 * (1 - Math.sin(Math.PI * eu) ** 2)
        + Math.sin(Math.PI * eu) ** 2 * Math.sin(Math.PI * ev) ** 2;
    return clamp01(bilinear + (wobble - 0.5) * 0.24 * edgeWeight * (4 * bilinear * (1 - bilinear)));
}

/**
 * Draw one frame of a seamless dual-grid smog bank sheet (`n-smog-bank-1..4`).
 * - `m1..m15`: 48x48 seamless 16-corner Wang tiles (`mask = TL*1 + TR*2 + BR*4 + BL*8`)
 *   with 4 seamlessly looping drifting frames (`fps: 4, loop: true`).
 * - `gather`: 6-frame coalescing sequence (`0 -> full bank`).
 * - `thin`: 6-frame dispersing sequence (`full bank -> faint wisps`).
 */
export function drawSmogBankTile(ctx, step, { animation = "m15", frame = 0, frames = SMOG_BANK_DRIFT_FRAMES, width = 48, height = 48 } = {}) {
    const cfg = getSmogStepConfig(step);
    const baseRgb = hexToRgb(cfg.baseColor);
    const midRgb = hexToRgb(cfg.midColor);
    const darkRgb = hexToRgb(cfg.groundDarkColor);

    const animStr = String(animation);
    const isGather = animStr === "gather";
    const isThin = animStr === "thin";
    const maskMatch = /^m([1-9]|1[0-5])$/.exec(animStr);
    const mask = maskMatch ? Number(maskMatch[1]) : 15;

    const total = Math.max(1, frames || (isGather || isThin ? SMOG_BANK_TRANSITION_FRAMES : SMOG_BANK_DRIFT_FRAMES));
    const idxFrame = ((frame % total) + total) % total;
    const progress = total > 1 ? idxFrame / (total - 1) : 0;
    const loopPhase = idxFrame / total;
    const seed = 3100 + cfg.step * 173;

    // Seamless horizontal drift wraps cleanly modulo 1 tile over the loop cycle
    const driftU = isGather || isThin ? progress * 0.35 : loopPhase;
    const driftV = isGather || isThin ? progress * 0.08 : 0.08 * Math.sin(loopPhase * Math.PI * 2);

    const img = ctx.createImageData(width, height);
    const data = img.data;

    // Gather climbs from sparse wisps -> full density; Thin drops from full -> faint wisps
    const transitionGain = isGather
        ? lerp(0.18, 1.0, smoothstep(0, 1, progress))
        : isThin
            ? lerp(1.0, 0.16, smoothstep(0, 1, progress))
            : 1.0;
    const transitionCutoff = isGather
        ? lerp(0.58, 0.0, smoothstep(0, 1, progress))
        : isThin
            ? lerp(0.0, 0.62, smoothstep(0, 1, progress))
            : 0.0;

    for (let y = 0; y < height; y++) {
        const v = (y + 0.5) / height;
        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) / width;

            // Strictly periodic FBM in (u, v) with period >= 2 (period=1 has only 1 lattice point!).
            // Low-contrast velvety billowing reads as real December 1952 London fog with zero tile wallpaper!
            const nBroad = periodicFbm(u - driftU, v + driftV, 2, 3, seed);
            const nSwirl = periodicFbm(u - driftU, v - driftV, 4, 2, seed + 41);
            const nLower = periodicFbm(u - driftU, v + driftV + 0.12, 2, 2, seed + 83);

            // C1 Hermite corner-mask envelope with zero-pinned wobble on corners
            const mVal = mask === 15 ? 1 : wangMaskValue(mask, u, v, nSwirl);
            if (mVal <= 0.002) continue;

            // Velvety uniform fog body with gentle organic wisps (no polka dots or grid stripes!)
            const cloudShape = clamp01(nBroad * 0.68 + nSwirl * 0.32 + cfg.coverageBoost * 0.5);
            let density;
            if (isGather || isThin) {
                const wispy = smoothstep(transitionCutoff, transitionCutoff + 0.48, cloudShape);
                density = wispy * transitionGain;
            } else {
                const floor = 0.74;
                density = lerp(floor, 1.0, smoothstep(0.18, 0.86, cloudShape));
            }

            // Smooth outer edge feather on non-set mask sides (zero hard grid box!)
            const edgeSoft = mask === 15 ? 1 : smoothstep(0.02, 0.78, mVal);
            const alpha = clamp01(density * edgeSoft * cfg.bankMaxAlpha);
            if (alpha <= 0.005) continue;

            // Subtle volumetric London 1952 tone: murky ochre/yellow-brown haze with gentle
            // coal-soot darkening (strongest at step 4) without repeating bright/dark spots.
            const billowLift = clamp01((nBroad - nLower) * 0.9 + 0.5);
            const sootBias = clamp01((1 - cloudShape) * 0.45 + (1 - billowLift) * 0.35);
            const toneT = clamp01(0.32 + (nBroad - 0.5) * 0.42 + (billowLift - 0.5) * 0.25);
            let r = lerp(midRgb[0], baseRgb[0], toneT);
            let g = lerp(midRgb[1], baseRgb[1], toneT);
            let b = lerp(midRgb[2], baseRgb[2], toneT);

            // Blend coal-soot dark smoothly (strongest at step 4, zero checkerboard/stripes!)
            const darkAmt = clamp01(sootBias * (0.14 + cfg.groundDarkStrength * 0.34));
            r = lerp(r, darkRgb[0], darkAmt);
            g = lerp(g, darkRgb[1], darkAmt);
            b = lerp(b, darkRgb[2], darkAmt);

            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.min(Math.round(cfg.bankMaxAlpha * 255), Math.round(alpha * 255));
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of `n-smog-glow`:
 *  - `lamp-halo-{day,dusk,night}`: small warm hazy streetlamp Mie halo in smog
 *  - `fire-glow-{day,dusk,night}`: dull muted coal-ember fire glow seen through soot
 * Outer 2 px border strictly `alpha === 0` (zero clipping).
 */
export function drawSmogGlow(ctx, { animation = "lamp-halo-night", frame = 0, frames = SMOG_GLOW_FRAMES, width = 96, height = 96 } = {}) {
    const isLamp = String(animation).startsWith("lamp-halo-");
    const tod = String(animation).endsWith("-day") ? "day"
        : String(animation).endsWith("-dusk") ? "dusk"
            : "night";
    const total = Math.max(1, frames || SMOG_GLOW_FRAMES);
    const phase = (((frame % total) + total) % total) / total;
    const theta = phase * Math.PI * 2;

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.min(width, height) * 0.44; // leaves clean 4+ px transparent margin

    // Subtle living pulse (gentle lamp hum / dull fire flicker)
    const pulse = isLamp
        ? 1 + 0.035 * Math.sin(theta)
        : 1 + 0.075 * Math.sin(theta) + 0.035 * Math.cos(theta * 2 + 0.7);

    // Peak alphas scaled cleanly for day/dusk/night atmosphere
    const peakAlpha = isLamp
        ? (tod === "day" ? 0.34 : tod === "dusk" ? 0.62 : 0.78)
        : (tod === "day" ? 0.32 : tod === "dusk" ? 0.58 : 0.74);

    // Lamp radius stays compact (London 1952 fog swallows distant light)
    const haloRadius = (isLamp
        ? (tod === "day" ? 0.48 : tod === "dusk" ? 0.66 : 0.78)
        : (tod === "day" ? 0.56 : tod === "dusk" ? 0.74 : 0.88)) * pulse;

    const coreRgb = isLamp
        ? (tod === "day" ? [255, 240, 200] : tod === "dusk" ? [255, 224, 152] : [255, 232, 168])
        : (tod === "day" ? [214, 128, 62] : tod === "dusk" ? [220, 114, 48] : [228, 110, 42]);
    const midRgb = isLamp
        ? (tod === "day" ? [214, 182, 118] : tod === "dusk" ? [218, 160, 74] : [214, 148, 56])
        : (tod === "day" ? [146, 74, 34] : tod === "dusk" ? [142, 62, 26] : [148, 56, 22]);
    const outerRgb = isLamp
        ? [120, 88, 38]
        : [72, 34, 18];

    for (let y = 0; y < height; y++) {
        if (y < 2 || y >= height - 2) continue;
        for (let x = 0; x < width; x++) {
            if (x < 2 || x >= width - 2) continue;
            const dx = (x + 0.5 - cx) / maxR;
            const dy = (y + 0.5 - cy) / maxR;
            const dist = Math.hypot(dx, dy);
            if (dist >= 1.0) continue;

            // Gentle irregular soot distortion around fires; subtle mist ring around lamps
            const n = isLamp
                ? fbm2D(dx * 2.2 + Math.cos(theta) * 0.25, dy * 2.2 + Math.sin(theta) * 0.25, 2, 911)
                : fbm2D(dx * 3.1 + Math.cos(theta) * 0.4, dy * 3.1 - phase * 1.4, 3, 977);
            const nd = dist / Math.max(0.15, haloRadius * (isLamp ? 0.96 + n * 0.08 : 0.86 + n * 0.28));
            if (nd >= 1.0) continue;

            let intensity;
            let colorT1;
            let colorT2;
            if (isLamp) {
                // Tight tungsten core + characteristic Mie scattering ring in pea-souper fog!
                const core = Math.exp(-nd * nd * 18.0);
                const mieRing = 0.24 * Math.exp(-(((nd - 0.50) / 0.19) ** 2));
                const tail = 0.52 * ((1 - nd) ** 2.2);
                intensity = clamp01(core * 0.95 + tail + mieRing);
                colorT1 = smoothstep(0.08, 0.42, nd);
                colorT2 = smoothstep(0.42, 0.95, nd);
            } else {
                // Dull muffled ember glow — softer core, smoky brick-orange mid, dark soot rim
                const core = Math.exp(-nd * nd * 7.5);
                const ember = 0.62 * ((1 - nd) ** 1.85) * (0.78 + n * 0.44);
                intensity = clamp01(core * 0.78 + ember * 0.72);
                colorT1 = smoothstep(0.05, 0.45, nd);
                colorT2 = smoothstep(0.40, 0.92, nd);
            }

            // Guaranteed soft fade to zero well before the frame boundary
            const marginFade = smoothstep(1.0, 0.82, dist);
            const alpha = clamp01(intensity * marginFade * peakAlpha);
            if (alpha <= 0.005) continue;

            let r = lerp(coreRgb[0], midRgb[0], colorT1);
            let g = lerp(coreRgb[1], midRgb[1], colorT1);
            let b = lerp(coreRgb[2], midRgb[2], colorT1);
            r = lerp(r, outerRgb[0], colorT2);
            g = lerp(g, outerRgb[1], colorT2);
            b = lerp(b, outerRgb[2], colorT2);

            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(alpha * 255);
        }
    }

    ctx.putImageData(img, 0, 0);
}
