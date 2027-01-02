/**
 * Deterministic procedural generator for GV18 grass, dry brush, and ripe wheat
 * fire sprites (`art/shared/n-grass-fire-*`):
 *  - Ignition & lifecycle stages: spark-smoulder, small-fire, tuft-flare, dying-embers, last-smoke
 *  - 8-direction wind-leaning running fronts (`front-n..nw`), 4 corners (`corner-nw..sw`), 4 ends (`end-n..w`)
 *  - 4 seamlessly joinable tileable burning-bed versions per fuel (`v1..v4`)
 *  - Low white-grey drifting smoke, glowing airborne embers, warm amber night firelight
 *  - Suppression: 1950s soldiers beating it out, firefighting foam blanket, rain + steam
 *
 * Pure deterministic: zero DOM dependencies, zero Math.random().
 * Complies with DS13 (upper-left key light), DS16 §5 (smoke <= 60% alpha), DS16 §7 (no crystal blue/violet).
 */

import {
    GRASS_FIRE_BEATER_FRAMES,
    GRASS_FIRE_FX_FRAMES,
    GRASS_FIRE_LIGHT_FRAMES,
    GRASS_FIRE_LOOP_FRAMES,
    GRASS_FIRE_SMOKE_MAX_ALPHA,
    GRASS_FIRE_STAGE_FRAMES,
    getFuelProfile,
    getWindDir
} from "../../src/data/grassFireCatalog.js";

function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
}

function hexToRgb(hex) {
    const n = parseInt(String(hex).replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbaStr(rgb, a) {
    return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${clamp01(a).toFixed(3)})`;
}

function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash1(i, seed) {
    return hash2(i, i * 17 + 3, seed);
}

function periodicNoise2D(x, y, px, py, seed) {
    const wx = ((x % px) + px) % px;
    const wy = ((y % py) + py) % py;
    const x0 = Math.floor(wx);
    const y0 = Math.floor(wy);
    const fx = wx - x0;
    const fy = wy - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x1 = (x0 + 1) % px;
    const y1 = (y0 + 1) % py;
    return lerp(
        lerp(hash2(x0, y0, seed), hash2(x1, y0, seed), ux),
        lerp(hash2(x0, y1, seed), hash2(x1, y1, seed), ux),
        uy
    );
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
    return lerp(
        lerp(hash2(x0, y0, seed), hash2(x0 + 1, y0, seed), ux),
        lerp(hash2(x0, y0 + 1, seed), hash2(x0 + 1, y0 + 1, seed), ux),
        uy
    );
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
        freq *= 2;
    }
    return norm > 0 ? sum / norm : 0;
}

/** C1 border pin: 0 with zero derivative at t=0 and t=1, peaks at 1 at t=0.5. */
function pinEdge(t) {
    const s = Math.sin(Math.PI * clamp01(t));
    return s * s;
}

function capMaxAlpha(ctx, w, h, maxAlpha) {
    const cap = Math.floor(clamp01(maxAlpha) * 255);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) {
        if (d[i] > cap) d[i] = cap;
    }
    ctx.putImageData(img, 0, 0);
}

function clearOuterRing(ctx, w, h, pad = 1) {
    ctx.clearRect(0, 0, w, pad);
    ctx.clearRect(0, h - pad, w, pad);
    ctx.clearRect(0, 0, pad, h);
    ctx.clearRect(w - pad, 0, pad, h);
}

/**
 * Draw one curved 3-tone flame tongue anchored at (bx, by) leaning along (dx, dy).
 * Respects DS16 three-tone fire palette (outer brick-red, mid orange-amber, pale hot core).
 */
function paintFlameTongue(ctx, bx, by, length, halfWidth, leanX, leanY, profile, phase, alpha = 1, seed = 1) {
    const outerRgb = hexToRgb(profile.outerColor);
    const midRgb = hexToRgb(profile.midColor);
    const coreRgb = hexToRgb(profile.coreColor);
    const sway = Math.sin(phase * Math.PI * 2 + seed * 1.9) * 1.45;
    const tipX = bx + leanX * length + sway * (0.45 - Math.abs(leanX) * 0.25);
    const tipY = by + leanY * length + sway * (Math.abs(leanX) * 0.3);

    // Perpendicular normal for tongue bell width
    const len = Math.max(0.001, Math.hypot(tipX - bx, tipY - by));
    const nx = -(tipY - by) / len;
    const ny = (tipX - bx) / len;
    const midX = (bx + tipX) * 0.5;
    const midY = (by + tipY) * 0.5;
    const ctrlShift = Math.sin(phase * Math.PI * 2 + seed * 3.1) * 0.9;

    const layers = [
        { scaleW: 1.0, scaleL: 1.0, rgb: outerRgb, a: 0.92 * alpha },
        { scaleW: 0.68, scaleL: 0.78, rgb: midRgb, a: 0.96 * alpha },
        { scaleW: 0.34, scaleL: 0.46, rgb: coreRgb, a: 0.98 * alpha }
    ];

    for (const layer of layers) {
        const lx = bx + (tipX - bx) * layer.scaleL;
        const ly = by + (tipY - by) * layer.scaleL;
        const hw = halfWidth * layer.scaleW;
        const cmx = lerp(bx, lx, 0.42) + nx * ctrlShift * layer.scaleW;
        const cmy = lerp(by, ly, 0.42) + ny * ctrlShift * layer.scaleW;
        ctx.fillStyle = rgbaStr(layer.rgb, layer.a);
        ctx.beginPath();
        ctx.moveTo(bx - nx * hw * 0.55, by - ny * hw * 0.55);
        ctx.quadraticCurveTo(cmx - nx * hw, cmy - ny * hw, lx, ly);
        ctx.quadraticCurveTo(cmx + nx * hw, cmy + ny * hw, bx + nx * hw * 0.55, by + ny * hw * 0.55);
        ctx.quadraticCurveTo(midX - (midX - bx) * 1.15, midY - (midY - by) * 1.15, bx - nx * hw * 0.55, by - ny * hw * 0.55);
        ctx.closePath();
        ctx.fill();
    }
}

/** Paint fuel-specific stalk/twig tufts so grass, dry brush, and ripe wheat read in greyscale. */
function paintFuelTufts(ctx, cx, cy, count, scale, profile, seed, burntMix = 0.5) {
    const baseRgb = hexToRgb(profile.stalkColor);
    const hiRgb = hexToRgb(profile.stalkHighlight);
    const charRgb = hexToRgb(profile.charColor);
    const colA = [
        lerp(baseRgb[0], charRgb[0], burntMix),
        lerp(baseRgb[1], charRgb[1], burntMix),
        lerp(baseRgb[2], charRgb[2], burntMix)
    ];
    const colB = [
        lerp(hiRgb[0], charRgb[0], burntMix * 0.85),
        lerp(hiRgb[1], charRgb[1], burntMix * 0.85),
        lerp(hiRgb[2], charRgb[2], burntMix * 0.85)
    ];

    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
        const ang = (hash1(i * 3, seed) - 0.5) * 1.1;
        const ox = (hash1(i * 3 + 1, seed) - 0.5) * 12 * scale;
        const oy = (hash1(i * 3 + 2, seed) - 0.5) * 6 * scale;
        const sx = cx + ox;
        const sy = cy + oy;
        const h = profile.stalkHeight * (10 + hash1(i * 5 + 4, seed) * 12) * scale;

        if (profile.id === "grass") {
            ctx.strokeStyle = rgbaStr(i % 2 === 0 ? colA : colB, 0.92);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(sx + ang * 4, sy - h * 0.55, sx + ang * 8, sy - h);
            ctx.stroke();
        } else if (profile.id === "brush") {
            // Woody forked dry scrub branches
            ctx.strokeStyle = rgbaStr(colA, 0.96);
            ctx.lineWidth = 1.9;
            const tx = sx + ang * 8;
            const ty = sy - h * 0.82;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(tx, ty);
            ctx.moveTo(lerp(sx, tx, 0.55), lerp(sy, ty, 0.55));
            ctx.lineTo(tx + (i % 2 === 0 ? 5.5 : -5.5), ty - 3.2);
            ctx.stroke();
            ctx.strokeStyle = rgbaStr(colB, 0.8);
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(sx - 0.5, sy);
            ctx.lineTo(tx - 0.5, ty);
            ctx.stroke();
        } else {
            // Dense tall ripe wheat stalks with golden ear heads
            ctx.strokeStyle = rgbaStr(colA, 0.94);
            ctx.lineWidth = 1.5;
            const tx = sx + ang * 5;
            const ty = sy - h;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(sx + ang * 2.5, sy - h * 0.55, tx, ty);
            ctx.stroke();
            ctx.fillStyle = rgbaStr(colB, 0.96);
            ctx.beginPath();
            ctx.ellipse(tx, ty + 1.5, 1.5, 3.0, ang * 0.45, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** Paint a soft translucent white-grey smoke puff (strictly <= DS16 0.58 cap). */
function paintWhiteSmokePuff(ctx, x, y, rx, ry, alpha, tintHex = "#D8DBD6") {
    const clampedA = Math.min(GRASS_FIRE_SMOKE_MAX_ALPHA, clamp01(alpha));
    if (clampedA <= 0.01) return;
    const rgb = hexToRgb(tintHex);
    const shade = [rgb[0] * 0.72, rgb[1] * 0.72, rgb[2] * 0.73];
    const grad = ctx.createRadialGradient(x - rx * 0.18, y - ry * 0.22, rx * 0.1, x, y, Math.max(rx, ry));
    grad.addColorStop(0, rgbaStr(rgb, clampedA));
    grad.addColorStop(0.55, rgbaStr(shade, clampedA * 0.65));
    grad.addColorStop(1, rgbaStr(shade, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * Draw one of the 4 strictly seamless burning-bed tile versions (`v1..v4`) for a fuel.
 * Uses periodic noise + C1 edge pinning so ANY pair `(vA, vB)` joins with zero seam
 * on both horizontal and vertical tile edges!
 */
function drawFuelSeamlessPatch(ctx, profile, versionIdx, frame, frames, w, h) {
    const phase = (((frame % frames) + frames) % frames) / frames;
    const theta = phase * Math.PI * 2;
    const seed = profile.seedBase + versionIdx * 313;
    const charRgb = hexToRgb(profile.charColor);
    const ashRgb = hexToRgb(profile.ashColor);
    const outerRgb = hexToRgb(profile.outerColor);
    const midRgb = hexToRgb(profile.midColor);
    const coreRgb = hexToRgb(profile.coreColor);
    const emberRgb = hexToRgb(profile.emberColor);

    // 1. Strictly periodic char/ash bed pixel field (canonical border across all 4 versions!)
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const baseSeed = profile.seedBase;

    for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / h;
        const pv = pinEdge(v);
        for (let x = 0; x < w; x++) {
            const u = (x + 0.5) / w;
            const pu = pinEdge(u);
            const interiorW = pu * pv; // 0 with zero slope at EVERY tile edge!

            // Shared periodic base ensures ALL 4 versions match on all 4 tile borders
            const nBase = periodicFbm(u, v, 2, 3, baseSeed + 7);
            const nVar = periodicFbm(u, v, 4, 2, seed + 29);
            const nMix = lerp(nBase, nVar, interiorW * 0.72);

            // Animated heat pulse (wraps seamlessly over loop cycle)
            const heatWave = 0.5 + 0.5 * Math.sin(theta + nBase * 5.0 + u * Math.PI * 2);
            const bedMask = smoothstep(0.18, 0.72, nMix + 0.16 * (1 - interiorW));
            const alpha = clamp01(lerp(0.62, 0.88, bedMask));

            // Charred soot & warm ash, subtle ember glow cracks
            let r = lerp(charRgb[0], ashRgb[0], nMix);
            let g = lerp(charRgb[1], ashRgb[1], nMix);
            let b = lerp(charRgb[2], ashRgb[2], nMix);

            const emberVein = smoothstep(0.66, 0.88, nMix * 0.68 + heatWave * 0.32) * (0.45 + 0.55 * interiorW);
            r = lerp(r, emberRgb[0], emberVein * 0.75);
            g = lerp(g, emberRgb[1], emberVein * 0.55);
            b = lerp(b, emberRgb[2], emberVein * 0.35);

            // Soft low flame rim glow integrated into bed (seamless across borders!)
            const fireBand = smoothstep(0.56, 0.90, periodicFbm(u, v - phase * 0.5, 4, 2, baseSeed + 91) * 0.65 + heatWave * 0.35);
            const glowAmt = fireBand * (0.28 + 0.45 * interiorW) * profile.density;
            r = lerp(r, midRgb[0], glowAmt * 0.65);
            g = lerp(g, midRgb[1], glowAmt * 0.48);
            b = lerp(b, coreRgb[2] * 0.3, glowAmt * 0.2);

            const idx = (y * w + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(alpha * 255);
        }
    }
    ctx.putImageData(img, 0, 0);

    // 2. Fuel-specific unburnt/half-burnt stalks & twigs inside interior (never spills over edge!)
    const clusterCount = profile.id === "wheat" ? 4 : profile.id === "brush" ? 3 : 3;
    for (let i = 0; i < clusterCount; i++) {
        const cx = 12 + hash1(i * 7 + versionIdx, seed + 101) * 24;
        const cy = 14 + hash1(i * 7 + versionIdx + 3, seed + 103) * 22;
        paintFuelTufts(ctx, cx, cy, profile.id === "wheat" ? 5 : 4, 0.85, profile, seed + i * 23, 0.35 + (i % 2) * 0.2);
    }

    // 3. Interior flame tongues unique per version v1..v4 (anchored inside [9..39] so seams stay exact!)
    const tongues = profile.tongueCount + (versionIdx % 2 === 0 ? 0 : 1);
    for (let i = 0; i < tongues; i++) {
        const bx = 10 + hash1(i * 11 + versionIdx * 3, seed + 201) * 28;
        const by = 14 + hash1(i * 11 + versionIdx * 3 + 5, seed + 207) * 24;
        const hLen = (6 + hash1(i * 13 + 2, seed + 211) * 8) * profile.flameHeight;
        const hw = (2.8 + hash1(i * 13 + 7, seed + 223) * 2.2) * profile.flameWidth;
        const pulse = 0.82 + 0.28 * Math.sin(theta + i * 1.45 + versionIdx * 0.9);
        const leanX = 0.28 + Math.sin(theta + i * 0.8) * 0.14;
        const leanY = -0.92;
        paintFlameTongue(ctx, bx, by, hLen * pulse, hw, leanX, leanY, profile, phase + i * 0.17, 0.95, seed + i);
    }

    // Subtle glowing sparks drifting strictly inside tile interior
    for (let s = 0; s < 3; s++) {
        const sx = 10 + ((hash1(s * 5, seed + 301) * 28 + phase * 6) % 28);
        const sy = 10 + ((hash1(s * 5 + 2, seed + 307) * 24 - phase * 10 + 24) % 24);
        ctx.fillStyle = rgbaStr(s === 0 ? coreRgb : outerRgb, 0.9);
        ctx.fillRect(Math.round(sx), Math.round(sy), 1.5, 1.5);
    }
}

/**
 * Draw an 8-direction wind-leaning running flame front (`front-n..nw`).
 * - Flame tips strictly displace along the wind vector (wx, wy) so all 8 directions
 *   are visually unmistakable and have distinct angular vectors!
 * - Cardinal fronts tile seamlessly along their perpendicular line axis!
 */
function drawFuelFront(ctx, profile, dirId, frame, frames, w, h) {
    const dir = getWindDir(dirId);
    const phase = (((frame % frames) + frames) % frames) / frames;
    const theta = phase * Math.PI * 2;
    const seed = profile.seedBase + 500;
    const charRgb = hexToRgb(profile.charColor);
    const ashRgb = hexToRgb(profile.ashColor);
    const emberRgb = hexToRgb(profile.emberColor);

    const wx = dir.wx;
    const wy = dir.wy;
    // Perpendicular tangent running along the flame front wall
    const tx = -wy;
    const ty = wx;

    const img = ctx.createImageData(w, h);
    const data = img.data;
    const isDiagonal = wx !== 0 && wy !== 0;

    // Keep cardinal fronts pinned exactly on centerline 0.5 so corner-nw/ne/se/sw
    // and end-n/e/s/w connect with zero step or gap!
    const centerShiftX = isDiagonal ? -wx * 0.06 : 0;
    const centerShiftY = isDiagonal ? -wy * 0.06 : 0;

    for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / h;
        for (let x = 0; x < w; x++) {
            const u = (x + 0.5) / w;
            const du = u - (0.5 + centerShiftX);
            const dv = v - (0.5 + centerShiftY);
            // Signed distance along wind (+ = downwind/ahead, - = upwind/burnt behind)
            const distWind = du * wx + dv * wy;
            // Distance along the front line (wraps periodically modulo 1 for seamless tiling!)
            const along = (du * tx + dv * ty) + 0.5;
            const alongWave = Math.sin(along * Math.PI * 2) * 0.032 + Math.sin(along * Math.PI * 4 + 1.1) * 0.015;
            const d = distWind + alongWave;

            // Burnt char trail behind the front; matches corner/end half-band width at seams
            if (d < -0.28 || d > 0.24) continue;

            // Strict periodic modulation along front tangent so adjacent tiles join seamlessly!
            const nAlong = periodicNoise2D(along * 4, (distWind + 0.5) * 4, 4, 4, seed + 17);
            const burntFade = d < -0.01
                ? smoothstep(-0.26, -0.06, d)
                : smoothstep(0.20, -0.01, d);

            // Fade diagonal ends slightly at corner corners? Keep full strength across tile span so walls link!
            const edgeGuard = isDiagonal ? 1.0 : 1.0;
            const alpha = clamp01(burntFade * (0.68 + nAlong * 0.28) * edgeGuard);
            if (alpha <= 0.02) continue;

            let r = lerp(charRgb[0], ashRgb[0], clamp01(-d * 2.1 + nAlong * 0.45));
            let g = lerp(charRgb[1], ashRgb[1], clamp01(-d * 2.1 + nAlong * 0.45));
            let b = lerp(charRgb[2], ashRgb[2], clamp01(-d * 2.1 + nAlong * 0.45));

            // Hot glowing coal line directly at the base of the running front (d in [-0.14..0.06])
            const coalBand = Math.exp(-(((d + 0.02) / 0.09) ** 2));
            const pulse = 0.78 + 0.22 * Math.sin(theta + along * Math.PI * 4);
            r = lerp(r, emberRgb[0], coalBand * 0.90 * pulse);
            g = lerp(g, emberRgb[1], coalBand * 0.65 * pulse);
            b = lerp(b, emberRgb[2], coalBand * 0.30 * pulse);

            const idx = (y * w + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(alpha * 255);
        }
    }
    ctx.putImageData(img, 0, 0);

    // Fuel stalks right ahead of the advancing flame line
    const frontCount = profile.id === "wheat" ? 5 : profile.id === "brush" ? 3 : 4;
    for (let i = 0; i < frontCount; i++) {
        const s = (i + 0.5) / frontCount - 0.5;
        const px = (0.5 + centerShiftX + tx * s * 0.78 + wx * 0.09) * w;
        const py = (0.5 + centerShiftY + ty * s * 0.78 + wy * 0.09) * h;
        paintFuelTufts(ctx, px, py, profile.id === "wheat" ? 3 : 2, 0.70, profile, seed + i * 31, 0.18);
    }

    // Running row of low flames leaning STRICTLY in the wind direction (wx, wy)!
    // Subtle slight vertical buoyancy only on pure horizontal winds; wind vector dominates cleanly.
    const count = profile.tongueCount + 1;
    for (let i = 0; i < count; i++) {
        const s = (i + 0.5) / count - 0.5;
        // Span cleanly across tile along tangent so neighboring fronts visually connect
        const span = isDiagonal ? 0.92 : 0.96;
        const bx = (0.5 + centerShiftX + tx * s * span) * w;
        const by = (0.5 + centerShiftY + ty * s * span) * h;

        const wave = 0.80 + 0.30 * Math.sin(theta + s * Math.PI * 4 + i * 0.5);
        const len = (11.5 + (i % 3) * 2.8) * profile.flameHeight * wave * (0.85 + profile.leanFactor * 0.32);
        const hw = (3.1 + (i % 2) * 1.1) * profile.flameWidth;
        // Keep lean vector cleanly aligned to (wx, wy) so all 8 directions form 8 crisp distinct vectors!
        paintFlameTongue(ctx, bx, by, len, hw, wx, wy, profile, phase + i * 0.15, 0.98, seed + i);
    }

    // Small glowing embers swept downwind ahead of the front
    for (let e = 0; e < 4; e++) {
        const s = ((e * 0.27 + 0.12) % 0.8) - 0.4;
        const drift = 0.18 + ((phase + e * 0.25) % 1) * 0.24;
        const ex = (0.5 + centerShiftX + tx * s + wx * drift) * w;
        const ey = (0.5 + centerShiftY + ty * s + wy * drift) * h;
        if (ex > 2 && ex < w - 2 && ey > 2 && ey < h - 2) {
            ctx.fillStyle = rgbaStr(hexToRgb(profile.coreColor), 0.88);
            ctx.fillRect(Math.round(ex), Math.round(ey), 1.6, 1.6);
        }
    }
}

/**
 * Draw a canonical 90° corner (`corner-nw|ne|se|sw`) or line end (`end-n|e|s|w`)
 * whose connecting tile edge(s) share the exact same centerline (0.5) and cross-section
 * as the cardinal running fronts so pieces join seamlessly.
 */
function drawFuelCornerOrEnd(ctx, profile, kind, id, frame, frames, w, h) {
    const phase = (((frame % frames) + frames) % frames) / frames;
    const theta = phase * Math.PI * 2;
    const seed = profile.seedBase + 900 + id.charCodeAt(0) * 17;
    const charRgb = hexToRgb(profile.charColor);
    const ashRgb = hexToRgb(profile.ashColor);
    const emberRgb = hexToRgb(profile.emberColor);

    // Define polyline segments connecting tile midpoints (matching cardinal fronts!)
    const segs = [];
    if (kind === "corner") {
        if (id === "nw") { segs.push([0.5, 1.0, 0.5, 0.5], [0.5, 0.5, 1.0, 0.5]); }
        else if (id === "ne") { segs.push([0.5, 1.0, 0.5, 0.5], [0.5, 0.5, 0.0, 0.5]); }
        else if (id === "se") { segs.push([0.5, 0.0, 0.5, 0.5], [0.5, 0.5, 0.0, 0.5]); }
        else { segs.push([0.5, 0.0, 0.5, 0.5], [0.5, 0.5, 1.0, 0.5]); }
    } else {
        if (id === "n") segs.push([0.5, 1.0, 0.5, 0.30]);
        else if (id === "s") segs.push([0.5, 0.0, 0.5, 0.70]);
        else if (id === "e") segs.push([0.0, 0.5, 0.70, 0.5]);
        else segs.push([1.0, 0.5, 0.30, 0.5]);
    }

    const distToSeg = (px, py, x1, y1, x2, y2) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? clamp01(((px - x1) * dx + (py - y1) * dy) / l2) : 0;
        const cx = x1 + t * dx;
        const cy = y1 + t * dy;
        return { d: Math.hypot(px - cx, py - cy), t };
    };

    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / h;
        for (let x = 0; x < w; x++) {
            const u = (x + 0.5) / w;
            let bestD = 99;
            let bestT = 0;
            for (const s of segs) {
                const res = distToSeg(u, v, s[0], s[1], s[2], s[3]);
                if (res.d < bestD) { bestD = res.d; bestT = res.t; }
            }
            const halfBand = kind === "end" ? lerp(0.21, 0.08, smoothstep(0.55, 1.0, bestT)) : 0.21;
            if (bestD > halfBand + 0.06) continue;

            const n = periodicNoise2D(u * 4, v * 4, 4, 4, seed);
            const falloff = smoothstep(halfBand + 0.04, 0.02, bestD);
            const alpha = clamp01(falloff * (0.76 + n * 0.2));
            let r = lerp(charRgb[0], ashRgb[0], falloff * 0.55);
            let g = lerp(charRgb[1], ashRgb[1], falloff * 0.55);
            let b = lerp(charRgb[2], ashRgb[2], falloff * 0.55);
            const coal = smoothstep(halfBand * 0.95, 0.0, bestD) * (0.75 + 0.25 * Math.sin(theta + (u + v) * 8));
            r = lerp(r, emberRgb[0], coal * 0.9);
            g = lerp(g, emberRgb[1], coal * 0.65);
            b = lerp(b, emberRgb[2], coal * 0.30);

            const idx = (y * w + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(alpha * 255);
        }
    }
    ctx.putImageData(img, 0, 0);

    // Paint upright-slight-eastward leaning flames along each segment (tapers down at line end tip)
    let ti = 0;
    for (const s of segs) {
        const steps = kind === "end" ? 5 : 4;
        for (let i = 0; i < steps; i++) {
            const frac = kind === "end" ? i / (steps - 1) : (i + 0.35) / steps;
            const bx = lerp(s[0], s[2], frac) * w;
            const by = lerp(s[1], s[3], frac) * h;
            const endTaper = kind === "end" ? lerp(1.0, 0.38, frac) : 1.0;
            const wave = 0.84 + 0.26 * Math.sin(theta + ti * 1.1);
            const len = (10.5 + (ti % 2) * 2.5) * profile.flameHeight * endTaper * wave;
            const hw = (3.0 + (ti % 2) * 0.8) * profile.flameWidth * (0.65 + 0.35 * endTaper);
            paintFlameTongue(ctx, bx, by, len, hw, 0.24, -0.96, profile, phase + ti * 0.19, 0.96, seed + ti);
            ti++;
        }
    }
    if (kind === "end") {
        // Subtle fading white-grey wisp lifting off the dying end tip
        const endPt = segs[0];
        paintWhiteSmokePuff(ctx, endPt[2] * w, endPt[3] * h - 6 - phase * 4, 6.5, 5.2, 0.34, profile.smokeTint);
        clearOuterRing(ctx, w, h, 1);
    }
}

/**
 * Draw ignition & lifecycle freestanding stages (strictly 0-alpha 1px border!):
 *  - spark-smoulder (6f)
 *  - small-fire (6f)
 *  - tuft-flare (6f)
 *  - dying-embers (6f)
 *  - last-smoke (6f)
 */
function drawFuelStage(ctx, profile, anim, frame, frames, w, h) {
    const total = Math.max(1, frames || GRASS_FIRE_STAGE_FRAMES);
    const idx = ((frame % total) + total) % total;
    const progress = total > 1 ? idx / (total - 1) : 0;
    const phase = idx / total;
    const theta = phase * Math.PI * 2;
    const seed = profile.seedBase + 1400;
    const cx = w * 0.5;
    const cy = h * 0.68;
    const charRgb = hexToRgb(profile.charColor);
    const ashRgb = hexToRgb(profile.ashColor);
    const emberRgb = hexToRgb(profile.emberColor);
    const coreRgb = hexToRgb(profile.coreColor);

    const drawCharDisc = (rx, ry, alpha = 0.85) => {
        const g = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx);
        g.addColorStop(0, rgbaStr(charRgb, alpha));
        g.addColorStop(0.7, rgbaStr(ashRgb, alpha * 0.72));
        g.addColorStop(1, rgbaStr(ashRgb, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    };

    if (anim === "spark-smoulder") {
        // Fuel tuft catching a bright spark, glowing dot, then growing smoulder wisp
        paintFuelTufts(ctx, cx, cy, profile.id === "wheat" ? 6 : 5, 0.95, profile, seed, progress * 0.45);
        drawCharDisc(5 + progress * 6, 3 + progress * 3, 0.45 + progress * 0.4);
        if (progress < 0.55) {
            const sparkR = lerp(4.2, 2.0, progress / 0.55);
            const sx = cx + lerp(-3, 0, progress / 0.55);
            const sy = cy - lerp(12, 1, progress / 0.55);
            ctx.fillStyle = rgbaStr(emberRgb, 0.95);
            ctx.beginPath();
            ctx.arc(sx, sy, sparkR * 1.15, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = rgbaStr(coreRgb, 1);
            ctx.beginPath();
            ctx.arc(sx, sy, sparkR * 0.58, 0, Math.PI * 2);
            ctx.fill();
        }
        // Hot smouldering ember pinpricks multiplying
        const emberCount = 1 + Math.round(progress * 5);
        for (let i = 0; i < emberCount; i++) {
            const ex = cx + (hash1(i * 3, seed) - 0.5) * 10;
            const ey = cy + (hash1(i * 3 + 1, seed) - 0.5) * 5;
            ctx.fillStyle = rgbaStr(i === 0 ? coreRgb : emberRgb, 0.9);
            ctx.beginPath();
            ctx.arc(ex, ey, 1.3 + (i % 2) * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }
        // Rising thin grey-white smoulder curl
        const curlA = smoothstep(0.15, 0.85, progress) * 0.48;
        paintWhiteSmokePuff(ctx, cx + 2 + progress * 4, cy - 8 - progress * 10, 5 + progress * 6, 4 + progress * 5, curlA, profile.smokeTint);
        paintWhiteSmokePuff(ctx, cx + 5 + progress * 6, cy - 14 - progress * 11, 4 + progress * 4, 3.5 + progress * 4, curlA * 0.72, profile.smokeTint);
    } else if (anim === "small-fire") {
        drawCharDisc(12, 6.5, 0.86);
        paintFuelTufts(ctx, cx, cy, 4, 0.82, profile, seed + 17, 0.55);
        paintWhiteSmokePuff(ctx, cx + 4 + Math.sin(theta) * 2, cy - 21, 7.5, 6, 0.28, profile.smokeTint);
        const tongues = Math.max(3, Math.round(profile.tongueCount * 0.6));
        for (let i = 0; i < tongues; i++) {
            const ox = (i - (tongues - 1) * 0.5) * 4.6;
            const wave = 0.80 + 0.30 * Math.sin(theta + i * 1.35);
            const hLen = (11 + (i === Math.floor(tongues / 2) ? 5 : 0)) * profile.flameHeight * wave;
            paintFlameTongue(ctx, cx + ox, cy + 1, hLen, 3.6 * profile.flameWidth, 0.14, -0.98, profile, phase + i * 0.22, 0.96, seed + i);
        }
    } else if (anim === "tuft-flare") {
        // Dramatic single-tuft flare curve: quiet -> tall bright surge -> subsiding
        const surge = Math.sin(progress * Math.PI);
        const flareScale = 0.55 + Math.pow(surge, 0.72) * 1.05;
        drawCharDisc(11 + surge * 4, 5.5 + surge * 2, 0.88);
        paintFuelTufts(ctx, cx, cy + 1, profile.id === "wheat" ? 6 : 5, 0.95, profile, seed + 33, 0.25 + progress * 0.55);
        paintWhiteSmokePuff(ctx, cx + 5 + progress * 4, cy - 22 - surge * 6, 8 + surge * 4, 6.5 + surge * 3, 0.26 + surge * 0.18, profile.smokeTint);
        paintFlameTongue(ctx, cx, cy + 1, 20 * profile.flameHeight * flareScale, 5.4 * profile.flameWidth * (0.75 + 0.35 * surge), 0.18, -0.98, profile, phase, 0.98, seed + 9);
        paintFlameTongue(ctx, cx - 5, cy + 2, 13 * profile.flameHeight * flareScale, 3.4 * profile.flameWidth, -0.10, -0.99, profile, phase + 0.3, 0.92, seed + 12);
        paintFlameTongue(ctx, cx + 5, cy + 2, 13 * profile.flameHeight * flareScale, 3.4 * profile.flameWidth, 0.36, -0.93, profile, phase + 0.6, 0.92, seed + 15);
        // Ejected sparks at peak flare
        if (surge > 0.35) {
            for (let s = 0; s < 5; s++) {
                const ang = -Math.PI * 0.5 + (s - 2) * 0.32;
                const dist = 10 + surge * (10 + s * 2);
                ctx.fillStyle = rgbaStr(coreRgb, surge);
                ctx.fillRect(Math.round(cx + Math.cos(ang) * dist), Math.round(cy + Math.sin(ang) * dist), 1.8, 1.8);
            }
        }
    } else if (anim === "dying-embers") {
        // Dark charred patch with pulsing warm orange-crimson coal pockets
        drawCharDisc(15, 8.5, 0.92);
        paintFuelTufts(ctx, cx, cy + 1, 4, 0.72, profile, seed + 55, 0.92);
        for (let i = 0; i < 11; i++) {
            const ox = (hash1(i * 4, seed + 61) - 0.5) * 22;
            const oy = (hash1(i * 4 + 1, seed + 63) - 0.5) * 10;
            const pulse = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(theta + i * 1.15));
            const r = 1.4 + hash1(i * 4 + 2, seed + 67) * 2.1;
            ctx.fillStyle = rgbaStr(i % 3 === 0 ? hexToRgb(profile.outerColor) : emberRgb, 0.55 + 0.45 * pulse);
            ctx.beginPath();
            ctx.ellipse(cx + ox, cy + oy, r * 1.15, r * 0.75, 0, 0, Math.PI * 2);
            ctx.fill();
            if (pulse > 0.68 && i % 2 === 0) {
                ctx.fillStyle = rgbaStr(coreRgb, 0.85 * pulse);
                ctx.beginPath();
                ctx.arc(cx + ox, cy + oy, r * 0.42, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        // Subtle faint last heat shimmer wisp
        paintWhiteSmokePuff(ctx, cx + 2, cy - 10 - Math.sin(theta) * 2, 6, 4.5, 0.20, profile.smokeTint);
    } else {
        // last-smoke: cooled black ash disc + thin fading white-grey wisps lifting off
        drawCharDisc(13, 7, 0.68 * (1 - progress * 0.45));
        const fade = 1 - progress * 0.68;
        paintWhiteSmokePuff(ctx, cx + progress * 6, cy - 6 - progress * 9, 5.5 + progress * 4, 4.5 + progress * 3, 0.36 * fade, "#E0E3DF");
        paintWhiteSmokePuff(ctx, cx + 4 + progress * 9, cy - 15 - progress * 11, 5 + progress * 4, 4.5 + progress * 3.5, 0.28 * fade, "#EAECE8");
        paintWhiteSmokePuff(ctx, cx + 8 + progress * 8, cy - 23 - progress * 8, 4 + progress * 3, 3.5 + progress * 2.5, 0.18 * fade, "#F0F2EF");
    }

    clearOuterRing(ctx, w, h, 1);
}

/** Main entry point for `n-grass-fire-{grass,brush,wheat}/draw.js`. */
export function drawGrassFireFuelFrame(ctx, fuelId, { animation = "v1", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const profile = getFuelProfile(fuelId);
    const anim = String(animation);
    const verMatch = /^v([1-4])$/.exec(anim);
    if (verMatch) {
        drawFuelSeamlessPatch(ctx, profile, Number(verMatch[1]) - 1, frame, frames || GRASS_FIRE_LOOP_FRAMES, width, height);
        return;
    }
    if (anim.startsWith("front-")) {
        drawFuelFront(ctx, profile, anim.slice(6), frame, frames || GRASS_FIRE_LOOP_FRAMES, width, height);
        return;
    }
    if (anim.startsWith("corner-")) {
        drawFuelCornerOrEnd(ctx, profile, "corner", anim.slice(7), frame, frames || GRASS_FIRE_LOOP_FRAMES, width, height);
        return;
    }
    if (anim.startsWith("end-")) {
        drawFuelCornerOrEnd(ctx, profile, "end", anim.slice(4), frame, frames || GRASS_FIRE_LOOP_FRAMES, width, height);
        return;
    }
    drawFuelStage(ctx, profile, anim, frame, frames || GRASS_FIRE_STAGE_FRAMES, width, height);
}

/**
 * Draw atmospheric & suppression FX (`n-grass-fire-fx`, 48x48, 0-alpha 1px border):
 *  - smoke-low: white-grey smoke drifting low (alpha <= 0.56)
 *  - smoke-thin: lighter pale smoke curl (alpha <= 0.38)
 *  - embers-air: glowing airborne orange/gold sparks sweeping across the wind
 *  - foam: bubbly cream-white firefighting foam blanket smothering dying embers
 *  - rain-steam: slanted rain streaks hitting hot ground + rising white steam
 */
export function drawGrassFireFxFrame(ctx, { animation = "smoke-low", frame = 0, frames = GRASS_FIRE_FX_FRAMES, width = 48, height = 48 } = {}) {
    const total = Math.max(1, frames || GRASS_FIRE_FX_FRAMES);
    const idx = ((frame % total) + total) % total;
    const phase = idx / total;
    const theta = phase * Math.PI * 2;
    const anim = String(animation);

    if (anim === "smoke-low" || anim === "smoke-thin") {
        const isLow = anim === "smoke-low";
        const maxA = isLow ? 0.50 : 0.32;
        const puffs = isLow ? 6 : 4;
        for (let i = 0; i < puffs; i++) {
            const p = (phase + i / puffs) % 1;
            const x = 10 + p * 28;
            const y = (isLow ? 31 : 27) - Math.sin(p * Math.PI) * (isLow ? 9 : 13) + Math.sin(theta + i * 2) * 1.4;
            const env = Math.sin(p * Math.PI);
            const r = (isLow ? 9 : 6.5) + (1 - env) * 2.5;
            paintWhiteSmokePuff(ctx, x, y, r * 1.25, r * 0.82, maxA * (0.45 + 0.55 * env), isLow ? "#DEE2DF" : "#EAEDEA");
        }
        // Clamp overlapping puffs strictly to DS16 §5 smoke ceiling (<= 0.58)
        capMaxAlpha(ctx, width, height, isLow ? GRASS_FIRE_SMOKE_MAX_ALPHA : 0.42);
    } else if (anim === "embers-air") {
        // Warm orange-gold glowing bits swept right/upward by wind (no blue/violet!)
        const count = 12;
        for (let i = 0; i < count; i++) {
            const p = (phase + hash1(i * 3, 7331)) % 1;
            const sx = 5 + p * 36;
            const sy = 38 - p * 26 + Math.sin(theta + i * 1.7) * 3.5 + (hash1(i * 3 + 1, 7333) - 0.5) * 10;
            const env = Math.sin(p * Math.PI);
            if (sx < 3 || sx > width - 3 || sy < 3 || sy > height - 3) continue;
            const streak = 2.6 + (i % 3) * 1.6;
            ctx.strokeStyle = rgbaStr([245, 118, 28], 0.85 * env);
            ctx.lineWidth = 1.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sx - streak, sy + streak * 0.45);
            ctx.lineTo(sx, sy);
            ctx.stroke();

            ctx.fillStyle = rgbaStr([255, 232, 152], 0.98 * env);
            ctx.beginPath();
            ctx.arc(sx, sy, 1.15 + (i % 2) * 0.4, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (anim === "foam") {
        // Dying orange edge smothered beneath thick bubbly cream-white firefighting foam
        const cx = width * 0.5;
        const cy = height * 0.62;
        // Faint dying ember rim visible around foam fringe
        const eg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 19);
        eg.addColorStop(0, "rgba(40,34,30,0.8)");
        eg.addColorStop(0.75, "rgba(196,74,24,0.45)");
        eg.addColorStop(1, "rgba(196,74,24,0)");
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 19, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Creamy foam mounds (DS13 upper-left highlight)
        const blobs = [
            [-9, 2, 8.5, 5.8], [0, 3, 10.5, 6.8], [9, 1.5, 8.2, 5.4],
            [-5, -2.5, 7.6, 5.6], [5, -2, 7.2, 5.2], [0, -4.5, 6.5, 4.8]
        ];
        for (let i = 0; i < blobs.length; i++) {
            const [ox, oy, rx, ry] = blobs[i];
            const breathe = 1 + 0.045 * Math.sin(theta + i * 1.1);
            ctx.fillStyle = "#BAC4C2";
            ctx.beginPath();
            ctx.ellipse(cx + ox, cy + oy + 0.9, rx * breathe, ry * breathe, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ECEFED";
            ctx.beginPath();
            ctx.ellipse(cx + ox - 0.8, cy + oy - 0.6, rx * 0.90 * breathe, ry * 0.86 * breathe, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        // Subtle foam bubble rings
        ctx.strokeStyle = "rgba(130, 146, 144, 0.55)";
        ctx.lineWidth = 0.8;
        for (let b = 0; b < 9; b++) {
            const bx = cx + (hash1(b * 5, 8111) - 0.5) * 20;
            const by = cy + (hash1(b * 5 + 1, 8117) - 0.5) * 9;
            const br = 1.4 + (b % 3) * 0.7;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.stroke();
        }
        // Soft hiss steam wisp lifting above smothered foam
        paintWhiteSmokePuff(ctx, cx + 2 + Math.sin(theta) * 2, cy - 11 - phase * 4, 8, 5.5, 0.34, "#F2F5F4");
    } else {
        // rain-steam: damp darkened patch, slanted neutral rain streaks, rising white steam!
        const cx = width * 0.5;
        const cy = height * 0.70;
        const wg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 17);
        wg.addColorStop(0, "rgba(28, 25, 22, 0.82)");
        wg.addColorStop(0.65, "rgba(62, 54, 46, 0.48)");
        wg.addColorStop(1, "rgba(62, 54, 46, 0)");
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 17, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fading pinprick embers sizzling out under rain
        const emFade = 0.8 - phase * 0.35;
        for (let e = 0; e < 4; e++) {
            const ex = cx + (e - 1.5) * 5.2;
            const ey = cy + (e % 2 === 0 ? -1.5 : 1.5);
            ctx.fillStyle = rgbaStr([224, 92, 32], emFade * 0.85);
            ctx.beginPath();
            ctx.arc(ex, ey, 1.3, 0, Math.PI * 2);
            ctx.fill();
        }

        // Dense rising soft white steam plumes (DS16 <= 0.58)
        for (let s = 0; s < 5; s++) {
            const p = (phase + s * 0.2) % 1;
            const sx = cx + (s - 2) * 3.8 + p * 4;
            const sy = cy - 4 - p * 22;
            const env = Math.sin(p * Math.PI);
            paintWhiteSmokePuff(ctx, sx, sy, 6.2 + p * 5.5, 5.2 + p * 4.2, 0.46 * env, "#F2F4F5");
        }

        // Crisp slanted rain streaks (muted silver-grey, NOT glowing crystal blue!)
        ctx.strokeStyle = "rgba(210, 218, 224, 0.78)";
        ctx.lineWidth = 1.25;
        ctx.lineCap = "round";
        for (let r = 0; r < 9; r++) {
            const p = (phase + hash1(r * 7, 8821)) % 1;
            const rx = 6 + ((r * 4.3 + hash1(r, 8831) * 5) % 36);
            const ry = 4 + p * 34;
            if (ry + 7 >= height - 1 || rx - 3 <= 1) continue;
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - 2.6, ry + 7.2);
            ctx.stroke();
        }
    }

    clearOuterRing(ctx, width, height, 1);
}

/**
 * Draw warm amber/orange night firelight pools (`n-grass-fire-light`, 64x64).
 * Outer 2px border strictly `alpha === 0`. Strictly warm amber/orange (no blue/violet!).
 */
export function drawGrassFireLightFrame(ctx, { animation = "night-front", frame = 0, frames = GRASS_FIRE_LIGHT_FRAMES, width = 64, height = 64 } = {}) {
    const total = Math.max(1, frames || GRASS_FIRE_LIGHT_FRAMES);
    const phase = (((frame % total) + total) % total) / total;
    const theta = phase * Math.PI * 2;
    const isLow = animation === "night-low";
    const isFlare = animation === "night-flare";

    const pulse = 1 + 0.085 * Math.sin(theta) + 0.04 * Math.cos(theta * 2 + 0.5);
    const maxR = Math.min(width, height) * 0.44;
    const rScale = (isLow ? 0.66 : isFlare ? 0.96 : 0.84) * pulse;
    const peakA = isLow ? 0.52 : isFlare ? 0.82 : 0.68;

    const coreRgb = isFlare ? [255, 224, 138] : [255, 196, 98];
    const midRgb = isFlare ? [245, 132, 42] : [232, 108, 28];
    const outerRgb = [138, 46, 16];

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const cx = width * 0.5;
    const cy = height * 0.5;

    for (let y = 2; y < height - 2; y++) {
        for (let x = 2; x < width - 2; x++) {
            const dx = (x + 0.5 - cx) / maxR;
            const dy = (y + 0.5 - cy) / maxR;
            const dist = Math.hypot(dx, dy);
            if (dist >= 1.0) continue;

            const n = fbm2D(dx * 2.8 + Math.cos(theta) * 0.35, dy * 2.8 + Math.sin(theta) * 0.35, 2, 9203);
            const nd = dist / Math.max(0.15, rScale * (0.90 + n * 0.20));
            if (nd >= 1.0) continue;

            const core = Math.exp(-nd * nd * 6.5);
            const tail = Math.pow(1 - nd, 1.9) * 0.72;
            const marginFade = smoothstep(1.0, 0.80, dist);
            const alpha = clamp01((core * 0.7 + tail * 0.6) * marginFade * peakA);
            if (alpha <= 0.005) continue;

            const t1 = smoothstep(0.08, 0.48, nd);
            const t2 = smoothstep(0.42, 0.96, nd);
            let r = lerp(coreRgb[0], midRgb[0], t1);
            let g = lerp(coreRgb[1], midRgb[1], t1);
            let b = lerp(coreRgb[2], midRgb[2], t1);
            r = lerp(r, outerRgb[0], t2);
            g = lerp(g, outerRgb[1], t2);
            b = lerp(b, outerRgb[2], t2);

            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(alpha * 255);
        }
    }
    ctx.putImageData(img, 0, 0);
}

/** Paint a single 1950s period soldier beating out low flames with a canvas flapper or shovel. */
function paintFireBeaterSoldier(ctx, sx, sy, tool, swingPhase, scale = 1) {
    // swingPhase: 0 = raised back, 0.5 = slamming flat on fire, 1 = lifting
    const strike = Math.sin(swingPhase * Math.PI);
    const lean = lerp(-0.18, 0.42, strike);
    const ox = (x) => sx + x * scale;
    const oy = (y) => sy + y * scale;

    // Grounded elliptical contact shadow (DS13)
    ctx.fillStyle = "rgba(8, 10, 14, 0.48)";
    ctx.beginPath();
    ctx.ellipse(ox(0.5), oy(2), 7.5 * scale, 3.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots & legs (olive drab trousers, dark leather boots)
    ctx.strokeStyle = "#3F4633";
    ctx.lineWidth = 2.6 * scale;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ox(-2.2), oy(-6));
    ctx.lineTo(ox(-3.6), oy(1));
    ctx.moveTo(ox(1.8), oy(-6));
    ctx.lineTo(ox(3.4 + strike * 1.2), oy(1));
    ctx.stroke();

    ctx.fillStyle = "#221D18";
    ctx.fillRect(ox(-5.2), oy(0.2), 3.4 * scale, 2.0 * scale);
    ctx.fillRect(ox(2.2 + strike * 1.2), oy(0.2), 3.5 * scale, 2.0 * scale);

    // Torso (1950s wool/canvas tunic leaning forward on strike)
    const hipX = ox(0);
    const hipY = oy(-6.5);
    const shX = ox(lean * 9);
    const shY = oy(-15.5 + strike * 1.8);

    ctx.strokeStyle = "#596246";
    ctx.lineWidth = 6.2 * scale;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(shX, shY);
    ctx.stroke();
    // Upper-left DS13 shoulder highlight
    ctx.strokeStyle = "#7D8866";
    ctx.lineWidth = 2.0 * scale;
    ctx.beginPath();
    ctx.moveTo(shX - 2 * scale, shY);
    ctx.lineTo(shX - 0.5 * scale, shY + 4 * scale);
    ctx.stroke();
    // Leather web belt
    ctx.fillStyle = "#3B2E22";
    ctx.fillRect(hipX - 3.3 * scale, hipY - 1.5 * scale, 6.6 * scale, 1.8 * scale);

    // Head & 1950s M1 steel helmet
    const hx = shX + lean * 2 * scale;
    const hy = shY - 4.2 * scale;
    ctx.fillStyle = "#B99170";
    ctx.beginPath();
    ctx.arc(hx, hy, 2.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#485139";
    ctx.beginPath();
    ctx.arc(hx, hy - 0.7 * scale, 3.2 * scale, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#6F7A5A"; // helmet DS13 specular rim
    ctx.beginPath();
    ctx.ellipse(hx - 0.9 * scale, hy - 2.0 * scale, 1.5 * scale, 0.9 * scale, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Swinging tool handle + flapper or flat shovel
    const handX = shX + (3.2 + strike * 2.5) * scale;
    const handY = shY + lerp(-1.5, 4.2, strike) * scale;
    const toolLen = 13.5 * scale;
    const toolAng = lerp(-0.85, 0.52, strike);
    const tipX = handX + Math.cos(toolAng) * toolLen;
    const tipY = handY + Math.sin(toolAng) * toolLen;

    // Arm
    ctx.strokeStyle = "#596246";
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.moveTo(shX, shY + 1 * scale);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Wooden handle
    ctx.strokeStyle = "#8C6842";
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(handX - Math.cos(toolAng) * 2.5 * scale, handY - Math.sin(toolAng) * 2.5 * scale);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    if (tool === "flapper") {
        // Wide dark canvas/rubber fire-beater head
        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(toolAng + 0.15);
        ctx.fillStyle = "#332E2B";
        ctx.fillRect(-1.5 * scale, -3.2 * scale, 7.2 * scale, 6.4 * scale);
        ctx.strokeStyle = "#5B534D";
        ctx.lineWidth = 0.8 * scale;
        ctx.strokeRect(-1.5 * scale, -3.2 * scale, 7.2 * scale, 6.4 * scale);
        ctx.restore();
    } else {
        // Flat steel trench shovel head
        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(toolAng);
        ctx.fillStyle = "#6F757A";
        ctx.beginPath();
        ctx.moveTo(-1 * scale, -2.5 * scale);
        ctx.lineTo(5.6 * scale, -2.1 * scale);
        ctx.lineTo(6.6 * scale, 0);
        ctx.lineTo(5.6 * scale, 2.1 * scale);
        ctx.lineTo(-1 * scale, 2.5 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#A3AAB0";
        ctx.fillRect(0, -1.6 * scale, 3.8 * scale, 1.0 * scale);
        ctx.restore();
    }

    // Impact puff + scattered sparks when striking the burning line
    if (strike > 0.72) {
        const puffA = (strike - 0.72) / 0.28;
        paintWhiteSmokePuff(ctx, tipX + 2 * scale, tipY, 5.5 * scale, 3.5 * scale, 0.44 * puffA, "#D8DBD6");
        for (let k = 0; k < 3; k++) {
            const spx = tipX + (k - 1) * 3.5 * scale + (k === 2 ? 2 * scale : 0);
            const spy = tipY - (2 + k) * 1.8 * scale * puffA;
            ctx.fillStyle = rgbaStr([255, 198, 92], puffA);
            ctx.fillRect(spx, spy, 1.4 * scale, 1.4 * scale);
        }
    }
}

/**
 * Draw 1950s soldiers beating out a grass fire (`n-grass-fire-beater`, 48x48, 0-alpha 1px border).
 */
export function drawGrassFireBeaterFrame(ctx, { animation = "beat-flapper", frame = 0, frames = GRASS_FIRE_BEATER_FRAMES, width = 48, height = 48 } = {}) {
    const total = Math.max(1, frames || GRASS_FIRE_BEATER_FRAMES);
    const phase = (((frame % total) + total) % total) / total;
    const profile = getFuelProfile("grass");

    if (animation === "beat-pair") {
        // Low flame patches being worked by two alternating soldiers
        paintFlameTongue(ctx, 35, 36, 7.5, 2.6, 0.25, -0.95, profile, phase, 0.85, 41);
        paintFlameTongue(ctx, 21, 31, 6.2, 2.2, 0.20, -0.96, profile, phase + 0.5, 0.78, 43);
        paintFireBeaterSoldier(ctx, 13, 29, "shovel", (phase + 0.5) % 1, 0.78);
        paintFireBeaterSoldier(ctx, 23, 35, "flapper", phase, 0.84);
    } else {
        const tool = animation === "beat-shovel" ? "shovel" : "flapper";
        // Low shrinking grass fire ahead of the soldier
        const flameShrink = 1 - Math.sin(phase * Math.PI) * 0.45;
        paintFlameTongue(ctx, 33, 36, 10.5 * flameShrink, 3.2, 0.24, -0.96, profile, phase, 0.92, 51);
        paintFlameTongue(ctx, 37, 37, 7.5 * flameShrink, 2.5, 0.30, -0.94, profile, phase + 0.3, 0.88, 53);
        paintFireBeaterSoldier(ctx, 17, 35, tool, phase, 0.96);
    }

    clearOuterRing(ctx, width, height, 1);
}
