/**
 * Shared deterministic math, periodic noise and pixel helpers for GV73 flood
 * generators. Zero DOM dependencies, zero Math.random().
 */

export function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
    const denom = edge1 - edge0;
    if (denom === 0) return x >= edge0 ? 1 : 0;
    const t = clamp01((x - edge0) / denom);
    return t * t * (3 - 2 * t);
}

export function hexToRgb(hex) {
    const n = parseInt(String(hex).replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(rgb, alpha) {
    return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${clamp01(alpha).toFixed(3)})`;
}

export function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise strictly periodic modulo (periodX, periodY). */
export function periodicNoise2D(x, y, periodX, periodY, seed) {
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

/** Strictly periodic multi-octave FBM in [0, 1]. */
export function periodicFbm(u, v, basePeriod, octaves, seed) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let p = basePeriod;
    for (let o = 0; o < octaves; o++) {
        sum += amp * periodicNoise2D(u * p, v * p, p, p, seed + o * 37);
        norm += amp;
        amp *= 0.5;
        p *= 2;
    }
    return norm > 0 ? sum / norm : 0;
}

/** Clear an outermost pixel ring so freestanding sprites never clip in QA viewers. */
export function clearBorder(ctx, width, height, pad = 2) {
    ctx.clearRect(0, 0, width, pad);
    ctx.clearRect(0, height - pad, width, pad);
    ctx.clearRect(0, 0, pad, height);
    ctx.clearRect(width - pad, 0, pad, height);
}

/** Compute exact seamless periodic phase in [0, 1) and angle theta in [0, 2π). */
export function loopPhase(frame, frames) {
    const total = Math.max(1, frames | 0);
    const f = (((frame | 0) % total) + total) % total;
    const t = f / total;
    return { t, theta: t * Math.PI * 2, f, total };
}

/** Evaluate dual-grid 16-corner Wang mask using C1 Hermite interpolation. */
export function wangMaskValue(mask, u, v, wobble = 0.5) {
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
    const pinU = Math.sin(Math.PI * eu) ** 2;
    const pinV = Math.sin(Math.PI * ev) ** 2;
    const edgeWeight = pinU * (1 - pinV) + pinV * (1 - pinU) + pinU * pinV;
    return clamp01(bilinear + (wobble - 0.5) * 0.22 * edgeWeight * (4 * bilinear * (1 - bilinear)));
}

/** Draw an elliptical water ripple/foam ring. */
export function drawFoamRing(ctx, cx, cy, rx, ry, alpha, lineWidth = 1.4, color = [235, 226, 208]) {
    if (alpha <= 0.01) return;
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
}
