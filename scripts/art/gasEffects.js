/**
 * Deterministic pixel-field & Canvas2D generator for GV16 poison gas effects:
 *  - Low rolling clouds (`n-gas-cloud-1..3`, `48x48`, pale blue-grey, NEVER green,
 *    alpha <= 0.60): dual-grid Wang masks m1..m15 + wind lean (n/s/e/w) +
 *    wall-flow + crater-sink + shred fade.
 *  - 4 distinct joining versions (`n-gas-join-v1..4`, `48x48`): every Wang mask
 *    m1..m15 has 4 organically distinct silhouettes with soft drawn edge and
 *    seamless C1 perimeter joins.
 *  - Sources (`n-gas-sources`, `64x64`): rocket-burst, mortar-burst, tank-hiss,
 *    hazmat-spray, crack-jet-{wall,tank,pipe}, building-burst (crystal/chlorine/town).
 *  - C19 Rolling Gas Walls (`n-gas-wall-{crystal,chlorine,town}`, `64x64`):
 *    8 compass directions + ends + 4 corners + curl-top + split-building +
 *    pour-pit + town ignition flash + chlorine crack-jet.
 *
 * Pure deterministic: zero DOM dependencies, zero Math.random().
 */

import {
    GAS_BURST_FRAMES,
    GAS_CLOUD_LOOP_FRAMES,
    GAS_CLOUD_SHRED_FRAMES,
    GAS_FLASH_FRAMES,
    GAS_MAX_ALPHA,
    GAS_SOURCE_FRAMES,
    GAS_WALL_FRAMES,
    gasDirectionVector,
    getGasCloudStrength,
    getGasType
} from "../../src/data/gasCatalog.js";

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
        freq *= 2.01;
    }
    return norm > 0 ? sum / norm : 0;
}

/** Strict Cherenkovite colour guard: crystal gas is ALWAYS pale blue-grey, NEVER green. */
function enforceCrystalBlueGrey(rgb) {
    let [r, g, b] = rgb;
    if (g > b - 4) {
        g = Math.max(0, b - 4);
    }
    if (r > b - 2) {
        r = Math.max(0, b - 2);
    }
    return [r, g, b];
}

function clampPixelAlpha(alpha, maxAlpha) {
    const cap = Math.min(GAS_MAX_ALPHA, maxAlpha);
    return Math.min(Math.round(cap * 255), Math.max(0, Math.round(alpha * 255)));
}

function wangMaskValue(mask, u, v, wobble, wobbleScale = 0.24) {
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
    // Pin wobble strictly to 0 on tile corners/shared vertices so neighbors fit seamlessly!
    const edgeWeight = Math.sin(Math.PI * eu) ** 2 * (1 - Math.sin(Math.PI * ev) ** 2)
        + Math.sin(Math.PI * ev) ** 2 * (1 - Math.sin(Math.PI * eu) ** 2)
        + Math.sin(Math.PI * eu) ** 2 * Math.sin(Math.PI * ev) ** 2;
    return clamp01(bilinear + (wobble - 0.5) * wobbleScale * edgeWeight * (4 * bilinear * (1 - bilinear)));
}

/** Alpha-blend an RGB pixel over an ImageData buffer with a hard max-alpha ceiling. */
function blendPixel(data, width, height, x, y, r, g, b, a, maxAlpha = GAS_MAX_ALPHA) {
    if (x < 0 || y < 0 || x >= width || y >= height || a <= 0.002) return;
    const idx = (y * width + x) * 4;
    const dstA = data[idx + 3] / 255;
    const srcA = clamp01(a);
    const outA = Math.min(maxAlpha, srcA + dstA * (1 - srcA));
    if (outA <= 0.001) return;
    const rawOut = srcA + dstA * (1 - srcA);
    const wSrc = srcA / Math.max(0.0001, rawOut);
    const wDst = (dstA * (1 - srcA)) / Math.max(0.0001, rawOut);
    data[idx] = Math.round(r * wSrc + data[idx] * wDst);
    data[idx + 1] = Math.round(g * wSrc + data[idx + 1] * wDst);
    data[idx + 2] = Math.round(b * wSrc + data[idx + 2] * wDst);
    data[idx + 3] = clampPixelAlpha(outA, maxAlpha);
}

/**
 * Draw one frame of a low crystal-gas cloud tile (`n-gas-cloud-1..3` or `n-gas-join-v1..4`).
 *  - `m1..m15`: seamless periodic dual-grid Wang tiles with soft drawn edge.
 *  - `lean-e/w/n/s`: wind-sheared low rolling plumes.
 *  - `wall-flow`: gas parting & curling around a concrete barrier segment.
 *  - `crater-sink`: heavy gas pouring down into a shadowed crater hollow.
 *  - `shred`: 6-frame thinning/shredding dispersal.
 */
export function drawGasCloudTile(ctx, { strength = 3, version = 1, animation = "m15", frame = 0, frames = null, width = 48, height = 48 } = {}) {
    const cfg = getGasCloudStrength(strength);
    const crystal = getGasType("crystal");
    const crestRgb = hexToRgb(crystal.crestColor);
    const baseRgb = hexToRgb(crystal.baseColor);
    const midRgb = hexToRgb(crystal.midColor);
    const darkRgb = hexToRgb(crystal.darkColor);
    const edgeRgb = hexToRgb(crystal.edgeColor);

    const animStr = String(animation);
    const isShred = animStr === "shred";
    const isWallFlow = animStr === "wall-flow";
    const isCraterSink = animStr === "crater-sink";
    const leanMatch = /^lean-([ewns])$/.exec(animStr);
    const maskMatch = /^m([1-9]|1[0-5])$/.exec(animStr);
    const mask = maskMatch ? Number(maskMatch[1]) : 15;

    const total = Math.max(1, frames || (isShred ? GAS_CLOUD_SHRED_FRAMES : GAS_CLOUD_LOOP_FRAMES));
    const idxFrame = ((frame % total) + total) % total;
    const progress = total > 1 ? idxFrame / (total - 1) : 0;
    const loopPhase = idxFrame / total;
    const theta = loopPhase * Math.PI * 2;

    const vSeed = (Math.max(1, Math.min(4, version | 0)) - 1) * 191;
    // Shared periodic boundary seed ensures v1..v4 join harmoniously while interiors differ strongly
    const edgeSeed = 4201;
    const innerSeed = 4201 + vSeed;

    const img = ctx.createImageData(width, height);
    const data = img.data;

    // Optional solid ground context drawn directly (subtle barrier for wall-flow, rim for crater-sink)
    if (isCraterSink) {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const dx = (x + 0.5 - width * 0.5) / (width * 0.42);
                const dy = (y + 0.5 - height * 0.52) / (height * 0.34);
                const r = Math.hypot(dx, dy);
                if (r < 0.98 && r > 0.68) {
                    const rimShade = smoothstep(0.98, 0.78, r) * (0.55 + 0.35 * (-dx * 0.5 - dy * 0.7));
                    blendPixel(data, width, height, x, y, 70, 68, 72, rimShade * 0.52, 0.55);
                } else if (r <= 0.68) {
                    const bowl = smoothstep(0.68, 0.15, r);
                    blendPixel(data, width, height, x, y, 30, 34, 42, 0.22 + bowl * 0.24, 0.55);
                }
            }
        }
    }

    const driftU = loopPhase;
    const driftV = 0.08 * Math.sin(theta);

    for (let y = 0; y < height; y++) {
        const v = (y + 0.5) / height;
        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) / width;

            // Keep outer 1 px strictly 0 on freestanding non-Wang showcase frames
            if ((leanMatch || isWallFlow || isCraterSink || isShred) && (x === 0 || y === 0 || x === width - 1 || y === height - 1)) {
                continue;
            }

            // Interior vs boundary pin: guarantees matching Wang edges across versions v1..v4
            const pinInner = Math.sin(Math.PI * u) ** 2 * Math.sin(Math.PI * v) ** 2;

            let sampleU = u - driftU;
            let sampleV = v + driftV;
            let env = 1;
            let rimBand = 0;

            if (maskMatch) {
                const nEdge = periodicFbm(u - driftU, v + driftV, 2, 2, edgeSeed + 5);
                const mVal = mask === 15 ? 1 : wangMaskValue(mask, u, v, nEdge, 0.22 + (version - 1) * 0.02);
                if (mVal <= 0.002) continue;
                env = mask === 15 ? 1 : smoothstep(0.03, 0.72, mVal);
                // Soft drawn outer contour ink along the cloud perimeter (distinct from flat fog!)
                if (mask !== 15) {
                    rimBand = Math.exp(-(((mVal - 0.24) / 0.14) ** 2)) * cfg.edgeStrength * 0.42;
                }
            } else if (leanMatch) {
                const dir = leanMatch[1];
                const [dx, dy] = gasDirectionVector(dir);
                const along = (u - 0.5) * dx + (v - 0.5) * dy;
                const across = -(u - 0.5) * dy + (v - 0.5) * dx;
                // Tear-drop wind-leaned envelope: dense round upwind nose, long streaming tail downwind
                const nose = 0.28 + 0.04 * Math.sin(theta + across * 4);
                const taper = lerp(0.18, 0.42, smoothstep(-0.38, 0.36, along));
                const distAcross = Math.abs(across + 0.05 * Math.sin(along * 7 - theta)) / taper;
                const distAlong = smoothstep(-0.46, -0.18, along) * (1 - smoothstep(nose * 0.4, 0.48, along));
                env = clamp01((1 - smoothstep(0.32, 1.0, distAcross)) * distAlong);
                sampleU = u - dx * loopPhase * 1.0;
                sampleV = v - dy * loopPhase * 1.0;
                rimBand = Math.exp(-(((env - 0.22) / 0.14) ** 2)) * 0.65;
            } else if (isWallFlow) {
                // Solid low wall bar in center-x; gas rolls from left and splits around top/bottom!
                const wx = u - 0.5;
                const wy = v - 0.5;
                const inWall = Math.abs(wx) < 0.075 && Math.abs(wy) < 0.24;
                if (inWall) continue;
                const deflect = Math.exp(-(((wx) / 0.22) ** 2)) * 0.16;
                const shiftedY = Math.abs(wy) - deflect;
                const streamBand = (1 - smoothstep(0.12, 0.36, Math.abs(shiftedY - 0.16)))
                    + (1 - smoothstep(0.18, 0.38, Math.abs(wy))) * smoothstep(0.14, 0.04, Math.abs(wx + 0.28));
                const edgeX = smoothstep(0.02, 0.14, u) * smoothstep(0.98, 0.84, u);
                const edgeY = smoothstep(0.02, 0.12, v) * smoothstep(0.98, 0.88, v);
                env = clamp01(streamBand * edgeX * edgeY);
                sampleU = u - loopPhase * 1.0;
                sampleV = v + Math.sign(wy || 1) * deflect * 0.6;
                rimBand = Math.exp(-(((env - 0.24) / 0.15) ** 2)) * 0.55;
            } else if (isCraterSink) {
                const dx = (u - 0.5) / 0.38;
                const dy = (v - 0.52) / 0.30;
                const r = Math.hypot(dx, dy);
                if (r > 0.96) continue;
                const pool = smoothstep(0.95, 0.25, r);
                const curl = 0.82 + 0.18 * Math.sin(r * 7 - theta);
                env = clamp01(pool * curl);
                sampleU = u + 0.12 * Math.cos(theta);
                sampleV = v + 0.12 * Math.sin(theta);
                rimBand = Math.exp(-(((env - 0.25) / 0.14) ** 2)) * 0.60;
            } else if (isShred) {
                // Tear the cloud diagonally into thinning shreds across 6 frames
                const edgeX = smoothstep(0.02, 0.14, u) * smoothstep(0.98, 0.84, u);
                const edgeY = smoothstep(0.02, 0.14, v) * smoothstep(0.98, 0.84, v);
                const streak = periodicFbm(u * 1.0 - progress * 0.45, v * 2.1 + u * 0.6, 2, 3, innerSeed + 71);
                const thresh = lerp(0.10, 0.72, progress);
                env = smoothstep(thresh, thresh + 0.24, streak) * edgeX * edgeY * lerp(1.0, 0.28, progress);
                rimBand = Math.exp(-(((env - 0.18) / 0.12) ** 2)) * 0.45 * (1 - progress * 0.6);
            }

            if (env <= 0.004) continue;

            // Blend shared boundary noise with distinct per-version interior billow structure
            const nBase = periodicFbm(sampleU, sampleV, 2, 3, edgeSeed);
            const nAlt = periodicFbm(sampleU + 0.19 * version, sampleV + 0.27 * version, 2, 3, innerSeed + 29);
            const nBroad = lerp(nBase, nAlt, pinInner * (version > 1 ? 0.92 : 0));
            const nSwirl = periodicFbm(sampleU - 0.08 * version, sampleV + 0.11 * version, 4, 2, innerSeed + 61);
            const nCrest = periodicFbm(sampleU + 0.05, sampleV - 0.10, 2, 2, innerSeed + 97);

            // Distinct heavy low-billow shape (terraced rounded lobes, NOT uniform fog!)
            // Keep identical density mapping across m1..m15 so matching Wang edges match exactly!
            const billow = clamp01(nBroad * 0.62 + nSwirl * 0.38 + cfg.coverageBoost * 0.45);
            const density = lerp(0.68, 1.0, smoothstep(0.16, 0.82, billow));

            const alpha = clamp01(Math.max(env * density, rimBand * 0.35) * cfg.maxAlpha);
            if (alpha <= 0.006) continue;

            // DS13 upper-left sunlight + cool blue-grey underside + subtle drawn edge line
            // Keep per-tile ramp pinned on Wang joins so matching edges stay strictly C1 seamless!
            const rampPin = maskMatch ? pinInner : 1;
            const lit = clamp01(0.54 + (nBroad - nCrest) * 1.1 + ((0.5 - v) * 0.18 + (0.5 - u) * 0.14) * rampPin);
            let r = lerp(midRgb[0], baseRgb[0], lit);
            let g = lerp(midRgb[1], baseRgb[1], lit);
            let b = lerp(midRgb[2], baseRgb[2], lit);

            if (lit > 0.66) {
                const ct = smoothstep(0.66, 0.96, lit);
                r = lerp(r, crestRgb[0], ct * 0.75);
                g = lerp(g, crestRgb[1], ct * 0.75);
                b = lerp(b, crestRgb[2], ct * 0.75);
            } else if (lit < 0.38) {
                const dt = smoothstep(0.38, 0.04, lit);
                r = lerp(r, darkRgb[0], dt * 0.65);
                g = lerp(g, darkRgb[1], dt * 0.65);
                b = lerp(b, darkRgb[2], dt * 0.65);
            }

            if (rimBand > 0.05) {
                const rt = clamp01(rimBand * 0.62);
                r = lerp(r, edgeRgb[0], rt);
                g = lerp(g, edgeRgb[1], rt);
                b = lerp(b, edgeRgb[2], rt);
            }

            [r, g, b] = enforceCrystalBlueGrey([r, g, b]);
            blendPixel(data, width, height, x, y, r, g, b, alpha, cfg.maxAlpha);
        }
    }

    // Crisp concrete barrier drawn over wall-flow center so the split-around effect reads instantly
    if (isWallFlow) {
        const x0 = Math.round(width * 0.44);
        const x1 = Math.round(width * 0.56);
        const y0 = Math.round(height * 0.27);
        const y1 = Math.round(height * 0.73);
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const border = x === x0 || x === x1 || y === y0 || y === y1;
                const litSide = x < (x0 + x1) * 0.5;
                if (border) blendPixel(data, width, height, x, y, 22, 26, 30, 0.95, 0.95);
                else if (litSide) blendPixel(data, width, height, x, y, 138, 144, 150, 0.92, 0.92);
                else blendPixel(data, width, height, x, y, 92, 98, 104, 0.92, 0.92);
            }
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of `n-gas-sources` (`64x64`).
 * Strict 2 px zero-alpha border; gas opacity capped <= 0.60.
 */
export function drawGasSource(ctx, { animation = "rocket-burst", frame = 0, frames = null, width = 64, height = 64 } = {}) {
    const anim = String(animation);
    const isBurst = anim.startsWith("building-burst");
    const total = Math.max(1, frames || (isBurst ? GAS_BURST_FRAMES : GAS_SOURCE_FRAMES));
    const idx = ((frame % total) + total) % total;
    const t = total > 1 ? idx / (total - 1) : 0;
    const phase = idx / total;
    const theta = phase * Math.PI * 2;

    const kind = anim.endsWith("-chlorine") ? "chlorine"
        : anim.endsWith("-town") ? "town"
            : "crystal";
    const gType = getGasType(kind);
    const crestRgb = hexToRgb(gType.crestColor);
    const baseRgb = hexToRgb(gType.baseColor);
    const midRgb = hexToRgb(gType.midColor);
    const darkRgb = hexToRgb(gType.darkColor);
    const edgeRgb = hexToRgb(gType.edgeColor);

    const img = ctx.createImageData(width, height);
    const data = img.data;

    const applyTint = (rgb) => (kind === "crystal" ? enforceCrystalBlueGrey(rgb) : rgb);

    if (anim === "rocket-burst" || anim === "mortar-burst") {
        const isMortar = anim === "mortar-burst";
        const cx = width * 0.5;
        const cy = height * (isMortar ? 0.66 : 0.58);
        const rxMax = width * (isMortar ? 0.44 : 0.38);
        const ryMax = height * (isMortar ? 0.25 : 0.34);
        const expand = smoothstep(0, 0.72, t);
        const fade = t < 0.6 ? 1 : lerp(1, 0.32, (t - 0.6) / 0.4);
        const rx = lerp(4, rxMax, expand);
        const ry = lerp(3, ryMax, expand);

        for (let y = 2; y < height - 2; y++) {
            for (let x = 2; x < width - 2; x++) {
                const n = fbm2D(x / 10 + t * 0.9, y / 10 - t * 0.4, 3, isMortar ? 6103 : 6011);
                const dx = (x + 0.5 - cx) / rx;
                const dy = (y + 0.5 - cy) / ry;
                const dist = Math.hypot(dx, dy);
                if (dist > 1.25) continue;

                // Mortar hugs ground in wide heavy ring; rocket rises in a tighter mushroom burst
                const shape = isMortar
                    ? (1 - smoothstep(0.45 + n * 0.25, 1.15, dist)) * (0.72 + 0.28 * smoothstep(0.18, 0.75, dist))
                    : (1 - smoothstep(0.35 + n * 0.3, 1.18, dist));
                const stem = !isMortar && y > cy - 4 && Math.abs(x - cx) < lerp(5, 11, expand)
                    ? smoothstep(cy + 14, cy - 2, y) * 0.55 : 0;
                const raw = clamp01((shape + stem) * fade);
                if (raw <= 0.01) continue;

                const rim = Math.exp(-(((dist - 0.92) / 0.16) ** 2)) * 0.6;
                const lit = clamp01(0.55 - dy * 0.38 - dx * 0.22 + (n - 0.5) * 0.45);
                let r = lerp(midRgb[0], lit > 0.65 ? crestRgb[0] : baseRgb[0], lit);
                let g = lerp(midRgb[1], lit > 0.65 ? crestRgb[1] : baseRgb[1], lit);
                let b = lerp(midRgb[2], lit > 0.65 ? crestRgb[2] : baseRgb[2], lit);
                r = lerp(r, edgeRgb[0], rim * 0.5);
                g = lerp(g, edgeRgb[1], rim * 0.5);
                b = lerp(b, edgeRgb[2], rim * 0.5);
                [r, g, b] = applyTint([r, g, b]);

                // Brief cool pale-white impact flash strictly on frame 0 (DS16: <= 55% radius, no green!)
                if (idx === 0 && dist < 0.48) {
                    const f = smoothstep(0.48, 0.0, dist);
                    r = lerp(r, 232, f * 0.85);
                    g = lerp(g, 240, f * 0.85);
                    b = lerp(b, 250, f * 0.85);
                }

                const alpha = Math.min(GAS_MAX_ALPHA, raw * GAS_MAX_ALPHA);
                blendPixel(data, width, height, x, y, r, g, b, alpha, GAS_MAX_ALPHA);
            }
        }
        // Subtle flying dirt specks for mortar burst (period look, no blood)
        if (isMortar && idx >= 0 && idx <= 4) {
            for (let i = 0; i < 6; i++) {
                const ang = lerp(-Math.PI * 0.85, -Math.PI * 0.15, i / 5);
                const d = (6 + i * 2) * (0.4 + t * 1.1);
                const px = Math.round(cx + Math.cos(ang) * d);
                const py = Math.round(cy + Math.sin(ang) * d * 0.75 + t * t * 10);
                blendPixel(data, width, height, px, py, 64, 58, 48, 0.85, 0.85);
                blendPixel(data, width, height, px + 1, py, 44, 40, 34, 0.75, 0.75);
            }
        }
    } else if (anim === "tank-hiss" || anim === "hazmat-spray" || anim.startsWith("crack-jet-")) {
        // Horizontal directional hiss/jet issuing from a crisp 1950s fixture on the left
        const isSpray = anim === "hazmat-spray";
        const isPipe = anim === "crack-jet-pipe";
        const isWall = anim === "crack-jet-wall";
        const nozzleX = isSpray ? 14 : 18;
        const nozzleY = height * 0.52;
        const jetLen = width - nozzleX - 4;
        const spread0 = isSpray ? 2.2 : isPipe ? 1.8 : 1.5;
        const spread1 = isSpray ? 16 : isPipe ? 22 : isWall ? 18 : 15;

        for (let y = 2; y < height - 2; y++) {
            for (let x = nozzleX - 1; x < width - 2; x++) {
                const lx = x - nozzleX;
                if (lx < 0 || lx > jetLen) continue;
                const u = lx / jetLen;
                const halfH = lerp(spread0, spread1, Math.pow(u, isPipe ? 0.72 : 0.88));
                const dy = (y + 0.5 - nozzleY) / Math.max(1, halfH);
                if (Math.abs(dy) > 1.25) continue;

                // Seamless loop advection using dual half-cycle crossfade
                const nA = fbm2D(lx / 11 - phase * 2.4, dy * 1.4, 3, 6217);
                const nB = fbm2D(lx / 11 - ((phase + 0.5) % 1) * 2.4 + 5.7, dy * 1.4 + 2.9, 3, 6217);
                const n = lerp(nA, nB, 0.5 - 0.5 * Math.cos(theta));

                const radial = 1 - smoothstep(0.32 + n * 0.25, 1.15, Math.abs(dy));
                const taper = smoothstep(0, 0.06, u) * (1 - smoothstep(0.62, 1.0, u) * 0.88);
                // Core hiss streak tight near nozzle
                const core = (1 - smoothstep(0, 0.42, u)) * (1 - smoothstep(0, 0.5, Math.abs(dy))) * 0.55;
                const raw = clamp01((radial * (0.48 + n * 0.52) + core) * taper);
                if (raw <= 0.01) continue;

                const lit = clamp01(0.58 - dy * 0.35 + (n - 0.5) * 0.35 + (1 - u) * 0.2);
                let r = lerp(midRgb[0], lit > 0.65 ? crestRgb[0] : baseRgb[0], lit);
                let g = lerp(midRgb[1], lit > 0.65 ? crestRgb[1] : baseRgb[1], lit);
                let b = lerp(midRgb[2], lit > 0.65 ? crestRgb[2] : baseRgb[2], lit);
                [r, g, b] = applyTint([r, g, b]);

                blendPixel(data, width, height, x, y, r, g, b, raw * GAS_MAX_ALPHA, GAS_MAX_ALPHA);
            }
        }

        // Draw crisp period fixture silhouette on the left (zero green, upper-left light)
        if (anim === "tank-hiss" || anim === "crack-jet-tank") {
            // Riveted steel pressure tank
            for (let y = 14; y <= 50; y++) {
                for (let x = 4; x <= 18; x++) {
                    const edge = x === 4 || x === 18 || y === 14 || y === 50;
                    const crack = Math.abs(y - nozzleY) <= 1.5 && x >= 15;
                    if (crack) {
                        blendPixel(data, width, height, x, y, 18, 22, 26, 0.98, 0.98);
                    } else if (edge) {
                        blendPixel(data, width, height, x, y, 22, 26, 30, 0.95, 0.95);
                    } else {
                        const shade = 1 - (x - 4) / 14;
                        blendPixel(data, width, height, x, y, lerp(68, 128, shade), lerp(76, 136, shade), lerp(84, 146, shade), 0.96, 0.96);
                    }
                }
            }
        } else if (isWall) {
            // Masonry wall block with jagged vertical crack
            for (let y = 8; y <= 56; y++) {
                for (let x = 4; x <= 18; x++) {
                    const edge = x === 4 || x === 18 || y === 8 || y === 56;
                    const crack = Math.abs(y - nozzleY) <= 4 && x >= 16 - Math.abs(y - nozzleY) * 0.3 && x <= 18;
                    if (crack) blendPixel(data, width, height, x, y, 16, 18, 22, 0.98, 0.98);
                    else if (edge) blendPixel(data, width, height, x, y, 20, 22, 24, 0.95, 0.95);
                    else {
                        const mortar = (y % 8 === 0) || (((Math.floor(y / 8) % 2) * 4 + x) % 8 === 0);
                        blendPixel(data, width, height, x, y, mortar ? 68 : 112, mortar ? 68 : 112, mortar ? 68 : 110, 0.96, 0.96);
                    }
                }
            }
        } else if (isPipe) {
            // Flanged horizontal iron pipe ruptured at right flange
            for (let y = 26; y <= 40; y++) {
                for (let x = 3; x <= 17; x++) {
                    const edge = x === 3 || y === 26 || y === 40;
                    const shade = 1 - Math.abs(y - 31) / 10;
                    blendPixel(data, width, height, x, y, edge ? 20 : lerp(64, 124, shade), edge ? 22 : lerp(68, 128, shade), edge ? 26 : lerp(74, 134, shade), 0.96, 0.96);
                }
            }
            for (let y = 22; y <= 44; y++) {
                for (let x = 15; x <= 19; x++) {
                    const split = Math.abs(y - nozzleY) <= 1.6 && x >= 17;
                    blendPixel(data, width, height, x, y, split ? 16 : 90, split ? 18 : 96, split ? 20 : 102, 0.96, 0.96);
                }
            }
        } else {
            // Hazmat brass/steel spray lance nozzle
            for (let y = 30; y <= 36; y++) {
                for (let x = 3; x <= 14; x++) {
                    const isTip = x >= 11;
                    blendPixel(data, width, height, x, y, isTip ? 148 : 74, isTip ? 132 : 82, isTip ? 86 : 86, 0.96, 0.96);
                }
            }
        }
    } else if (isBurst) {
        // C19 building rupture burst (crystal / chlorine / town)
        const cx = width * 0.5;
        const cy = height * 0.60;
        const expand = smoothstep(0, 0.85, t);
        const rx = lerp(10, width * 0.45, expand);
        const ry = lerp(8, height * 0.40, expand);
        const fade = t < 0.7 ? 1 : lerp(1, 0.45, (t - 0.7) / 0.3);

        // Industrial shed silhouette behind gas, fracturing on frame >= 1
        const bW = 24;
        const bH = 20;
        const bx0 = Math.round(cx - bW * 0.5);
        const by0 = Math.round(cy - bH + 10);
        for (let y = by0; y <= by0 + bH; y++) {
            for (let x = bx0; x <= bx0 + bW; x++) {
                const roofCrack = t > 0.1 && Math.abs(x - cx) < 3 + t * 5 && y < by0 + 8;
                if (roofCrack) continue;
                const border = x === bx0 || x === bx0 + bW || y === by0 || y === by0 + bH;
                const shade = x < cx ? 98 : 66;
                blendPixel(data, width, height, x, y, border ? 20 : shade, border ? 22 : shade + 2, border ? 26 : shade + 4, 0.94, 0.94);
            }
        }

        // Expanding violent gas surge
        for (let y = 2; y < height - 2; y++) {
            for (let x = 2; x < width - 2; x++) {
                const n = fbm2D(x / 9 - t * 0.5, y / 9 - t * 0.8, 3, 6421 + kind.length * 37);
                const dx = (x + 0.5 - cx) / rx;
                const dy = (y + 0.5 - (cy - expand * 8)) / ry;
                const dist = Math.hypot(dx, dy);
                if (dist > 1.25) continue;

                let shape = 1 - smoothstep(0.32 + n * 0.28, 1.18, dist);
                if (kind === "chlorine") {
                    // Tall thick vertical folds
                    shape *= 0.75 + 0.35 * Math.sin(dx * 7 + n * 3);
                } else if (kind === "town") {
                    // Low flat shimmer + sharp ignition flash at frame 1..2
                    shape *= smoothstep(cy - 18, cy + 4, y + 6);
                }
                const raw = clamp01(shape * fade);
                if (raw <= 0.01) continue;

                const lit = clamp01(0.55 - dy * 0.35 - dx * 0.18 + (n - 0.5) * 0.42);
                let r = lerp(darkRgb[0], lit > 0.65 ? crestRgb[0] : baseRgb[0], lit);
                let g = lerp(darkRgb[1], lit > 0.65 ? crestRgb[1] : baseRgb[1], lit);
                let b = lerp(darkRgb[2], lit > 0.65 ? crestRgb[2] : baseRgb[2], lit);

                // Town gas goes up in one bright ignition flash on frames 1..2
                if (kind === "town" && (idx === 1 || idx === 2)) {
                    const fAmt = (idx === 1 ? 0.92 : 0.62) * (1 - smoothstep(0.0, 0.95, dist));
                    r = lerp(r, 255, fAmt);
                    g = lerp(g, idx === 1 ? 232 : 172, fAmt);
                    b = lerp(b, idx === 1 ? 156 : 74, fAmt);
                }
                [r, g, b] = applyTint([r, g, b]);
                const maxA = kind === "town" ? Math.min(GAS_MAX_ALPHA, idx === 1 || idx === 2 ? 0.58 : gType.maxAlpha) : gType.maxAlpha;
                blendPixel(data, width, height, x, y, r, g, b, raw * maxA, maxA);
            }
        }

        // Flying dark debris shards (zero blood)
        if (idx >= 1 && idx <= 5) {
            for (let i = 0; i < 6; i++) {
                const a = lerp(-Math.PI * 0.9, -Math.PI * 0.1, i / 5);
                const d = (8 + (i % 3) * 4) * t * 1.45;
                const px = Math.round(cx + Math.cos(a) * d);
                const py = Math.round(by0 + 2 + Math.sin(a) * d + t * t * 14);
                blendPixel(data, width, height, px, py, 44, 46, 50, 0.92, 0.92);
                blendPixel(data, width, height, px + 1, py + 1, 24, 26, 30, 0.9, 0.9);
            }
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of a C19 rolling gas wall (`n-gas-wall-{crystal,chlorine,town}`, `64x64`).
 * Three distinct shapes + colours:
 *  - crystal: low heavy terraced billows, pale blue-grey, NEVER green
 *  - chlorine: tall thick pleated vertical folds, dull yellow
 *  - town: faint low ground shimmer + sharp one-flash `flash` animation
 */
export function drawGasWall(ctx, kind = "crystal", { animation = "front-e", frame = 0, frames = null, width = 64, height = 64 } = {}) {
    const gType = getGasType(kind);
    const anim = String(animation);
    const isFlash = anim === "flash";
    const total = Math.max(1, frames || (isFlash ? GAS_FLASH_FRAMES : GAS_WALL_FRAMES));
    const idx = ((frame % total) + total) % total;
    const t = total > 1 ? idx / (total - 1) : 0;
    const phase = idx / total;
    const theta = phase * Math.PI * 2;

    const crestRgb = hexToRgb(gType.crestColor);
    const baseRgb = hexToRgb(gType.baseColor);
    const midRgb = hexToRgb(gType.midColor);
    const darkRgb = hexToRgb(gType.darkColor);
    const edgeRgb = hexToRgb(gType.edgeColor);
    const warmShimmer = gType.shimmerWarmColor ? hexToRgb(gType.shimmerWarmColor) : crestRgb;

    const applyTint = (rgb) => (kind === "crystal" ? enforceCrystalBlueGrey(rgb) : rgb);
    const seed = kind === "crystal" ? 8101 : kind === "chlorine" ? 8209 : 8317;
    const img = ctx.createImageData(width, height);
    const data = img.data;

    // Special town gas one-flash ignition (DS16: crisp short boom, no full-screen flash)
    if (isFlash) {
        const cx = width * 0.5;
        const cy = height * 0.62;
        const rx = lerp(8, width * 0.46, smoothstep(0, 0.55, t));
        const ry = lerp(5, height * 0.34, smoothstep(0, 0.55, t));
        const energy = idx === 0 ? 0.35 : idx === 1 ? 1.0 : idx === 2 ? 0.88 : lerp(0.65, 0.14, (idx - 2) / Math.max(1, total - 3));
        for (let y = 2; y < height - 2; y++) {
            for (let x = 2; x < width - 2; x++) {
                const n = fbm2D(x / 8, y / 8 - t * 1.1, 3, seed + 55);
                const dx = (x + 0.5 - cx) / rx;
                const dy = (y + 0.5 - cy) / ry;
                const d = Math.hypot(dx, dy);
                if (d > 1.15) continue;
                const body = (1 - smoothstep(0.28 + n * 0.25, 1.08, d)) * energy;
                if (body <= 0.01) continue;
                let r, g, b;
                if (idx === 0) {
                    // Shimmer gas pool + tiny bright spark
                    r = lerp(baseRgb[0], 255, d < 0.16 ? 1 : 0.2);
                    g = lerp(baseRgb[1], 238, d < 0.16 ? 1 : 0.2);
                    b = lerp(baseRgb[2], 160, d < 0.16 ? 1 : 0.2);
                } else if (idx === 1) {
                    // Single white-amber ignition flash
                    const hot = smoothstep(0.75, 0.0, d);
                    r = lerp(244, 255, hot);
                    g = lerp(168, 248, hot);
                    b = lerp(52, 214, hot);
                } else if (idx <= 3) {
                    // Expanding orange-gold wave
                    const hot = smoothstep(0.85, 0.12, d);
                    r = lerp(180, 252, hot);
                    g = lerp(84, 198, hot);
                    b = lerp(28, 86, hot);
                } else {
                    // Clearing warm grey wisps
                    r = lerp(96, 178, n);
                    g = lerp(94, 168, n);
                    b = lerp(92, 152, n);
                }
                const maxA = idx === 1 ? 0.60 : idx <= 3 ? 0.56 : 0.36;
                blendPixel(data, width, height, x, y, r, g, b, body * maxA, maxA);
            }
        }
        ctx.putImageData(img, 0, 0);
        return;
    }

    // Special crack jet for chlorine inside its wall sheet
    if (anim === "crack-jet") {
        drawGasSource(ctx, { animation: "crack-jet-tank", frame, frames: total, width, height });
        // Recolour cleanly into chlorine dull yellow folds
        const src = ctx.getImageData(0, 0, width, height);
        const sd = src.data;
        for (let i = 0; i < sd.length; i += 4) {
            if (sd[i + 3] > 0 && sd[i + 2] > sd[i] + 6) {
                const lum = sd[i + 2] / 225;
                sd[i] = Math.round(clamp01(lum) * 212);
                sd[i + 1] = Math.round(clamp01(lum) * 188);
                sd[i + 2] = Math.round(clamp01(lum) * 72);
            }
        }
        ctx.putImageData(src, 0, 0);
        return;
    }

    // Determine wall orientation & shape modifier
    const dirMatch = /^front-([nesw]{1,2})$/.exec(anim);
    const cornerMatch = /^corner-([nesw]{2})$/.exec(anim);
    const isEndL = anim === "end-l";
    const isEndR = anim === "end-r";
    const isCurlTop = anim === "curl-top";
    const isSplit = anim === "split-building";
    const isPourPit = anim === "pour-pit";

    const [dxDir, dyDir] = dirMatch ? gasDirectionVector(dirMatch[1])
        : isPourPit ? [0, 1]
            : isSplit || isEndL || isEndR ? [1, 0]
                : [0, 1];
    // Perpendicular tangent along wall face
    const txDir = -dyDir;
    const tyDir = dxDir;

    // Height multiplier defines the unmistakable silhouette differences (DS22)
    const hFactor = gType.wallHeightFactor;

    for (let y = 2; y < height - 2; y++) {
        const v = (y + 0.5) / height;
        for (let x = 2; x < width - 2; x++) {
            const u = (x + 0.5) / width;

            // Project pixel into wall local frame (along = tangent, cross = advance direction)
            let along = (u - 0.5) * txDir + (v - 0.5) * tyDir;
            let cross = (u - 0.5) * dxDir + (v - 0.5) * dyDir;
            let wallEnv = 1;

            if (dirMatch) {
                // Steep rolling front advancing across the frame; curls over at leading crest!
                const nCurl = fbm2D((along + 2) * 3.8 + phase, (cross + 2) * 3.2 - phase, 3, seed);
                const frontEdge = 0.25 + (nCurl - 0.5) * 0.11 + 0.04 * Math.sin(along * 8 + theta);
                const backEdge = frontEdge - (0.36 + 0.30 * hFactor);
                const lead = smoothstep(frontEdge + 0.045, frontEdge - 0.035, cross);
                const tail = smoothstep(backEdge - 0.15, backEdge + 0.09, cross);
                const sideSoft = smoothstep(-0.48, -0.35, along) * smoothstep(0.48, 0.35, along);
                wallEnv = lead * tail * sideSoft;
            } else if (cornerMatch) {
                const c = cornerMatch[1];
                const sx = c.includes("e") ? 1 : -1;
                const sy = c.includes("s") ? 1 : -1;
                const lx = (u - 0.5) * sx;
                const ly = (v - 0.5) * sy;
                // Smooth L-shaped 90-degree rolling corner with outer rounded curling brow
                const dCorner = Math.max(lx, ly);
                const dInner = Math.min(lx, ly);
                const outer = smoothstep(0.32, 0.22, dCorner);
                const innerCut = smoothstep(-0.32 * hFactor, -0.10, dInner) * smoothstep(0.46, 0.34, dCorner);
                const rad = Math.hypot(Math.max(0, lx - 0.10), Math.max(0, ly - 0.10));
                const round = lx > 0.1 && ly > 0.1 ? smoothstep(0.22, 0.14, rad) : 1;
                const edgeFade = smoothstep(0.02, 0.10, u) * smoothstep(0.98, 0.90, u) * smoothstep(0.02, 0.10, v) * smoothstep(0.98, 0.90, v);
                wallEnv = clamp01(outer * (1 - (1 - innerCut) * 0.85) * round * edgeFade);
                cross = Math.max(lx, ly);
                along = lx - ly;
            } else if (isEndL || isEndR) {
                // Centered rounded tapering flank end of a gas wall line
                const ex = isEndL ? (u - 0.26) : (0.74 - u);
                const endCap = smoothstep(-0.14, 0.16, ex);
                const nEnd = fbm2D(u * 4.5, v * 4.5 - phase, 2, seed + 17);
                const band = smoothstep(-0.30 * hFactor - 0.08, -0.04, v - 0.52 + (nEnd - 0.5) * 0.08)
                    * smoothstep(0.32, 0.12, v - 0.52 + (nEnd - 0.5) * 0.08);
                const sideEdge = smoothstep(0.03, 0.12, u) * smoothstep(0.97, 0.88, u);
                wallEnv = endCap * band * sideEdge;
                along = u - 0.5;
                cross = v - 0.5;
            } else if (isCurlTop) {
                // Dramatic side-on cross-section: man-height to house-wall steep rolling crest curling over!
                const baseY = 0.86;
                const crestH = 0.22 + 0.56 * hFactor;
                const topY = baseY - crestH;
                const lipX = 0.60 + 0.06 * Math.sin(theta);
                const nLip = fbm2D(u * 4.0, v * 4.0 - phase, 2, seed + 31);
                // Vertical face rising steeply from base, curling forward like a rolling wave crest!
                const curlOver = Math.exp(-(((v - topY - 0.07) / (0.15 * Math.max(0.5, hFactor))) ** 2)) * 0.22;
                const frontX = lipX + curlOver + (nLip - 0.5) * 0.08;
                const inH = smoothstep(baseY + 0.03, baseY - 0.06, v) * smoothstep(topY - 0.06, topY + 0.06, v);
                const inX = smoothstep(0.08, 0.22, u) * smoothstep(frontX + 0.04, frontX - 0.04, u);
                wallEnv = inH * inX;
                along = u - 0.5;
                cross = (u - 0.35) + (topY - v);
            } else if (isSplit) {
                // Gas wall parting symmetrically around a dark concrete building block
                const bx = Math.abs(u - 0.5);
                const by = Math.abs(v - 0.5);
                if (bx < 0.12 && by < 0.13) continue;
                const deflect = Math.exp(-(((v - 0.5) / 0.26) ** 2)) * 0.14;
                const stream = (1 - smoothstep(0.08, 0.25, Math.abs(Math.abs(v - 0.5) - 0.16 - deflect * 0.5)))
                    + (1 - smoothstep(0.14, 0.30, Math.abs(v - 0.5))) * smoothstep(0.32, 0.18, u);
                const fadeX = smoothstep(0.03, 0.12, u) * smoothstep(0.97, 0.86, u);
                wallEnv = clamp01(stream * fadeX * lerp(0.75, 1.0, hFactor));
                along = v - 0.5;
                cross = u - 0.5;
            } else if (isPourPit) {
                // Steep wall cascading downward over a pit lip (v = 0.44) into dark hollow below
                const lip = 0.44;
                const below = v > lip;
                const spread = below ? lerp(0.28, 0.42, smoothstep(lip, 0.90, v)) : 0.36;
                const inX = smoothstep(spread + 0.06, spread - 0.06, Math.abs(u - 0.5));
                const inY = smoothstep(0.08, 0.22, v) * smoothstep(0.95, 0.78, v);
                const nPour = fbm2D(u * 5.0, (v - phase * 0.4) * 5.0, 2, seed + 61);
                const cascade = below ? (0.76 + 0.24 * nPour) : 1.0;
                wallEnv = inX * inY * cascade;
                along = u - 0.5;
                cross = v - lip;
            }

            if (wallEnv <= 0.008) continue;

            // SHAPE + COLOUR FINGERPRINT PER GAS KIND (DS22 — domain-warped organic puffs, ZERO stripes!)
            let density = wallEnv;
            let lit = 0.5;
            let r, g, b;

            if (kind === "crystal") {
                // Low heavy terraced billowing puffs with bright frosty curl crest & dark slate base
                const wA = fbm2D((along + 2) * 3.2 - phase * 0.8, (cross + 2) * 3.2, 3, seed);
                const wB = fbm2D((along + 2) * 6.0 + wA * 0.9, (cross + 2) * 5.4 + wA * 0.7 - phase * 0.6, 3, seed + 41);
                const puff = smoothstep(0.20, 0.84, wA * 0.58 + wB * 0.42);
                const lipBoost = Math.exp(-(((cross - 0.14) / 0.13) ** 2)) * (0.45 + 0.55 * wB);
                const baseShade = smoothstep(-0.36, 0.08, cross);
                density = clamp01(wallEnv * (0.58 + puff * 0.46));
                lit = clamp01(0.28 + baseShade * 0.30 + puff * 0.34 + lipBoost * 0.40);
                r = lerp(darkRgb[0], midRgb[0], clamp01(lit * 1.45));
                g = lerp(darkRgb[1], midRgb[1], clamp01(lit * 1.45));
                b = lerp(darkRgb[2], midRgb[2], clamp01(lit * 1.45));
                if (lit > 0.52) {
                    const ct = smoothstep(0.52, 0.94, lit);
                    r = lerp(r, crestRgb[0], ct * 0.88);
                    g = lerp(g, crestRgb[1], ct * 0.88);
                    b = lerp(b, crestRgb[2], ct * 0.88);
                }
                if (wallEnv < 0.30) {
                    const et = smoothstep(0.30, 0.06, wallEnv);
                    r = lerp(r, edgeRgb[0], et * 0.55);
                    g = lerp(g, edgeRgb[1], et * 0.55);
                    b = lerp(b, edgeRgb[2], et * 0.55);
                }
                [r, g, b] = applyTint([r, g, b]);
            } else if (kind === "chlorine") {
                // Tall thick heavy billowing folds — bulbous irregular ochre curtains, NO uniform stripes!
                const warp = fbm2D((along + 2) * 2.8, (cross + 2) * 2.4 - phase * 0.5, 3, seed);
                const nTall = fbm2D((along + 2) * 5.2 + warp * 1.15, (cross + 2) * 2.3 + warp * 0.45 - phase * 0.4, 3, seed + 29);
                const nClump = fbm2D((along + 2) * 7.5 - warp * 0.6, (cross + 2) * 5.5 + phase * 0.5, 2, seed + 73);
                // Asymmetric rounded vertical lobes (soft drapery folds, heavily warped by FBM)
                const lobe = smoothstep(0.18, 0.82, nTall * 0.72 + nClump * 0.28);
                const crease = smoothstep(0.45, 0.14, nTall);
                const crest = smoothstep(-0.08, 0.22, cross) * lobe;
                density = clamp01(wallEnv * (0.64 + lobe * 0.38));
                lit = clamp01(0.22 + lobe * 0.52 + crest * 0.28 - crease * 0.26);
                r = lerp(darkRgb[0], midRgb[0], clamp01(lit * 1.4));
                g = lerp(darkRgb[1], midRgb[1], clamp01(lit * 1.4));
                b = lerp(darkRgb[2], midRgb[2], clamp01(lit * 1.4));
                if (lit > 0.52) {
                    const bt = smoothstep(0.52, 0.94, lit);
                    r = lerp(r, crestRgb[0], bt * 0.85);
                    g = lerp(g, crestRgb[1], bt * 0.85);
                    b = lerp(b, crestRgb[2], bt * 0.85);
                }
                if (wallEnv < 0.32) {
                    const et = smoothstep(0.32, 0.06, wallEnv);
                    r = lerp(r, edgeRgb[0], et * 0.58);
                    g = lerp(g, edgeRgb[1], et * 0.58);
                    b = lerp(b, edgeRgb[2], et * 0.58);
                }
            } else {
                // Town gas: faint translucent low shimmer clinging to soil (soft drifting heat-haze wisps!)
                const nWispA = fbm2D((along + 2) * 2.4 + phase * 0.9, (cross + 2) * 4.8 - phase * 0.5, 3, seed);
                const nWispB = fbm2D((along + 2) * 4.8 - nWispA * 0.8, (cross + 2) * 3.6 + nWispA * 0.6, 2, seed + 59);
                const haze = smoothstep(0.26, 0.86, nWispA * 0.62 + nWispB * 0.38);
                const glint = Math.pow(smoothstep(0.45, 0.92, nWispB), 1.6);
                density = clamp01(wallEnv * (0.28 + haze * 0.62));
                lit = clamp01(0.42 + haze * 0.30 + glint * 0.38);
                r = lerp(midRgb[0], glint > 0.42 ? warmShimmer[0] : crestRgb[0], lit);
                g = lerp(midRgb[1], glint > 0.42 ? warmShimmer[1] : crestRgb[1], lit);
                b = lerp(midRgb[2], glint > 0.42 ? warmShimmer[2] : crestRgb[2], lit);
            }

            const alpha = Math.min(gType.maxAlpha, density * gType.maxAlpha);
            blendPixel(data, width, height, x, y, r, g, b, alpha, gType.maxAlpha);
        }
    }

    // Crisp structural overlays for split-building & pour-pit so interaction reads instantly
    if (isSplit) {
        for (let y = 24; y <= 40; y++) {
            for (let x = 24; x <= 40; x++) {
                const border = x === 24 || x === 40 || y === 24 || y === 40;
                const litTop = y < 30 || x < 31;
                blendPixel(data, width, height, x, y, border ? 18 : litTop ? 128 : 84, border ? 20 : litTop ? 132 : 88, border ? 24 : litTop ? 136 : 92, 0.96, 0.96);
            }
        }
    } else if (isPourPit) {
        for (let y = 28; y <= 31; y++) {
            for (let x = 6; x <= 57; x++) {
                blendPixel(data, width, height, x, y, y === 28 ? 112 : 44, y === 28 ? 104 : 40, y === 28 ? 90 : 36, 0.72, 0.72);
            }
        }
    }

    ctx.putImageData(img, 0, 0);
}
