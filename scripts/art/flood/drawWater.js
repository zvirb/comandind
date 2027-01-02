/**
 * Deterministic pixel-field & Canvas2D generators for GV73 water surfaces:
 *  - `n-flood-water`: 48x48 seamless brown flood water (3 depths × 8 flow dirs × 4 frames)
 *  - `n-flood-edge`: 48x48 dual-grid Wang soft-edge water (m1..m14 × 4f) & mud (mud-m1..m14 × 1f)
 *  - `n-flood-ripples`: 64x48 ripples around wall, tree & vehicle (4 loop frames each)
 *  - `n-flood-river`: 64x64 swelling river in 4 steps (seamless left<->right, 4 loop frames each)
 *  - `n-flood-wavefront`: 64x64 advancing foaming bore wave front (4 dirs × 4 loop frames)
 */

import {
    FLOOD_DIRECTIONS,
    getFloodDepthConfig
} from "../../../src/data/floodCatalog.js";
import {
    clamp01,
    clearBorder,
    drawFoamRing,
    hexToRgb,
    lerp,
    loopPhase,
    periodicFbm,
    rgba,
    smoothstep,
    wangMaskValue
} from "./math.js";

const DIR_BY_ID = Object.fromEntries(FLOOD_DIRECTIONS.map((d) => [d.id, d]));

/**
 * Draw one frame of `n-flood-water` (48x48 strictly periodic in space AND loop time).
 * Peak alpha strictly <= `cfg.maxAlpha` (<= 0.65).
 */
export function drawFloodWaterTile(ctx, { animation = "mid-e", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const m = /^(shallow|mid|deep)-(n|ne|e|se|s|sw|w|nw)$/.exec(String(animation));
    const depth = m ? m[1] : "mid";
    const dir = DIR_BY_ID[m ? m[2] : "e"];
    const cfg = getFloodDepthConfig(depth);
    const { t, theta } = loopPhase(frame, frames);

    const baseRgb = hexToRgb(cfg.baseColor);
    const midRgb = hexToRgb(cfg.midColor);
    const deepRgb = hexToRgb(cfg.deepColor);
    const foamRgb = hexToRgb(cfg.foamColor);

    // Direction vector for directional flow chevrons (unit vector)
    const dLen = Math.hypot(dir.dx, dir.dy) || 1;
    const uxDir = dir.dx / dLen;
    const uyDir = dir.dy / dLen;

    const depthIdx = depth === "shallow" ? 1 : depth === "mid" ? 2 : 3;
    const seed = 4100 + depthIdx * 193;
    const maxA = Math.round(cfg.maxAlpha * 255);

    const img = ctx.createImageData(width, height);
    const data = img.data;

    // Integer cycles per loop guarantee exact frame-N -> frame-0 wrap AND tile seam invariance
    const flowU = dir.dx * t;
    const flowV = dir.dy * t;
    const swirlA = Math.sin(theta) * 0.035;
    const swirlB = Math.cos(theta) * 0.035;

    for (let y = 0; y < height; y++) {
        const v = (y + 0.5) / height;
        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) / width;

            // Broad muddy silt body drifting with the current
            const nBase = periodicFbm(u - flowU, v - flowV, 2, 3, seed);
            const nFine = periodicFbm(u - flowU + swirlA, v - flowV + swirlB, 4, 2, seed + 59);

            // Directional periodic ripple crests perpendicular to flow direction (exact integer cycles)
            const wavePhase = (u * dir.dx + v * dir.dy - t) * Math.PI * 4 + (nBase - 0.5) * 2.8;
            const ripple = 0.5 + 0.5 * Math.sin(wavePhase);

            // Directional elongated foam streaks drifting downstream (strict integer cycles for seamless tile edges!)
            const streakCoord = dir.dx * u + dir.dy * v;
            const crossWave = -dir.dy * u + dir.dx * v;
            const streakWave = Math.sin((streakCoord - t) * Math.PI * 2 + crossWave * Math.PI * 2 + nBase * 4.0);
            const streakMask = smoothstep(0.68, 0.96, streakWave) * smoothstep(0.42, 0.80, nFine);
            const foam = clamp01(streakMask * cfg.foamStrength * (0.75 + 0.25 * ripple));

            // Rich brown sediment tones with subtle upper-left highlight on ripple crests
            const toneT = clamp01(0.28 + nBase * 0.44 + (ripple - 0.5) * 0.28);
            let r = lerp(deepRgb[0], baseRgb[0], toneT);
            let g = lerp(deepRgb[1], baseRgb[1], toneT);
            let b = lerp(deepRgb[2], baseRgb[2], toneT);

            // Mid-tone silt swirls
            const swirlT = smoothstep(0.32, 0.72, nFine);
            r = lerp(r, midRgb[0], swirlT * 0.28);
            g = lerp(g, midRgb[1], swirlT * 0.28);
            b = lerp(b, midRgb[2], swirlT * 0.28);

            // Directional tan/cream surface streak highlights (exact integer frequencies for zero seam!)
            const dirCrest = smoothstep(0.78, 0.98, 0.5 + 0.5 * Math.sin(
                ((u - flowU) * dir.dx + (v - flowV) * dir.dy) * Math.PI * 4 + nFine * 2.8
            )) * smoothstep(0.38, 0.82, Math.abs(Math.sin(crossWave * Math.PI * 2 + nBase * 2.0)));
            const sheen = clamp01(foam + dirCrest * 0.14);

            r = lerp(r, foamRgb[0], sheen);
            g = lerp(g, foamRgb[1], sheen);
            b = lerp(b, foamRgb[2], sheen);

            // Small subtle arrow-like chevron glint inside flow streamlines
            const alphaBase = lerp(cfg.maxAlpha * 0.76, cfg.maxAlpha, clamp01(0.45 + nBase * 0.35 + sheen * 0.35));
            const alpha = Math.min(maxA, Math.round(clamp01(alphaBase) * 255));

            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = alpha;
        }
    }

    // Add one subtle translucent flow-glint chevron per tile moving along (dx, dy) so 8-dir flow reads even on still frames
    ctx.putImageData(img, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    const angle = Math.atan2(uyDir, uxDir);
    const travel = t * Math.hypot(dir.dx, dir.dy) * 0.5;
    for (let i = 0; i < 2; i++) {
        const phase = (travel + i * 0.5) % 1;
        const gx = ((0.25 + phase * dir.dx + (i === 1 ? 0.5 : 0)) % 1 + 1) % 1 * width;
        const gy = ((0.25 + phase * dir.dy + (i === 1 ? 0.35 : 0)) % 1 + 1) % 1 * height;
        for (const ox of [-width, 0, width]) {
            for (const oy of [-height, 0, height]) {
                ctx.save();
                ctx.translate(gx + ox, gy + oy);
                ctx.rotate(angle);
                ctx.strokeStyle = rgba(foamRgb, 0.16 + depthIdx * 0.035);
                ctx.lineWidth = 1.15;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(-7, 0);
                ctx.quadraticCurveTo(0, -1.6, 7, 0);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(3.5, -2.6);
                ctx.lineTo(7, 0);
                ctx.lineTo(3.5, 2.6);
                ctx.stroke();
                ctx.restore();
            }
        }
    }
    ctx.restore();
}

/**
 * Draw one frame of `n-flood-edge` (48x48 dual-grid Wang masks m1..m14 & mud-m1..m14).
 * Uses C1 Hermite corner masks so neighboring tiles join smoothly with soft feathered edges.
 */
export function drawFloodEdgeMask(ctx, { animation = "m3", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const isMud = String(animation).startsWith("mud-m");
    const maskStr = String(animation).replace(/^(mud-)?m/, "");
    const mask = Math.max(1, Math.min(14, Number(maskStr) || 1));
    const { t, theta } = loopPhase(frame, isMud ? 1 : frames);

    const waterBase = hexToRgb("#755734");
    const waterRim = hexToRgb("#A38862");
    const foamCol = hexToRgb("#E2D8C4");
    const mudDark = hexToRgb("#4A3722");
    const mudEdge = hexToRgb("#6E5436");

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const seed = isMud ? 5900 : 5300;
    const driftU = isMud ? 0 : Math.cos(theta) * 0.04;
    const driftV = isMud ? 0 : Math.sin(theta) * 0.04;

    for (let y = 0; y < height; y++) {
        const v = (y + 0.5) / height;
        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) / width;
            const n = periodicFbm(u + driftU, v + driftV, 4, 2, seed);
            const nFine = periodicFbm(u - t, v + driftV, 4, 2, seed + 41);
            const mVal = wangMaskValue(mask, u, v, n);
            if (mVal <= 0.01) continue;

            // Soft feathered shoreline ramp
            const alphaEnv = smoothstep(0.06, 0.72, mVal);
            let r;
            let g;
            let b;
            let a;

            if (isMud) {
                const crust = smoothstep(0.25, 0.52, mVal) * (1 - smoothstep(0.58, 0.85, mVal));
                r = lerp(mudDark[0], mudEdge[0], crust * 0.7 + n * 0.3);
                g = lerp(mudDark[1], mudEdge[1], crust * 0.7 + n * 0.3);
                b = lerp(mudDark[2], mudEdge[2], crust * 0.7 + n * 0.3);
                a = alphaEnv * lerp(0.58, 0.42, nFine * 0.3);
            } else {
                // Wet brown silt band + delicate broken foam line along the advancing edge
                const lapBand = smoothstep(0.18, 0.40, mVal) * (1 - smoothstep(0.42, 0.66, mVal));
                const foamLap = lapBand * smoothstep(0.40, 0.78, nFine + 0.15 * Math.sin(theta));
                r = lerp(waterRim[0], waterBase[0], smoothstep(0.25, 0.85, mVal));
                g = lerp(waterRim[1], waterBase[1], smoothstep(0.25, 0.85, mVal));
                b = lerp(waterRim[2], waterBase[2], smoothstep(0.25, 0.85, mVal));
                r = lerp(r, foamCol[0], foamLap * 0.62);
                g = lerp(g, foamCol[1], foamLap * 0.62);
                b = lerp(b, foamCol[2], foamLap * 0.62);
                a = alphaEnv * lerp(0.44, 0.58, clamp01(mVal + foamLap * 0.3));
            }

            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(clamp01(a) * 255);
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Draw one frame of `n-flood-ripples` (64x48, strict 2 px zero-alpha border).
 * Animations: `wall`, `tree`, `vehicle` (flowing left -> right around the obstacle).
 */
export function drawFloodRipple(ctx, { animation = "tree", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const { t, theta } = loopPhase(frame, frames);
    const foam = [238, 229, 211];
    const silt = [132, 102, 66];
    const dark = [58, 42, 24];

    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (animation === "wall") {
        // Horizontal lapping waves & trailing eddies against a straight wall baseline
        const wy = height * 0.44;
        for (let i = 0; i < 3; i++) {
            const p = (t + i / 3) % 1;
            const yOff = p * 14;
            const alpha = Math.sin(p * Math.PI) * 0.82;
            ctx.strokeStyle = rgba(i === 0 ? foam : silt, alpha);
            ctx.lineWidth = i === 0 ? 1.8 : 1.3;
            ctx.beginPath();
            for (let x = 6; x <= width - 6; x += 4) {
                const wave = Math.sin((x / width) * Math.PI * 4 - theta + i * 1.4) * 1.8;
                if (x === 6) ctx.moveTo(x, wy + yOff + wave);
                else ctx.lineTo(x, wy + yOff + wave);
            }
            ctx.stroke();

            // Upper side back-wash curl
            ctx.strokeStyle = rgba(foam, alpha * 0.55);
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            for (let x = 8; x <= width - 8; x += 5) {
                const wave = Math.cos((x / width) * Math.PI * 3 + theta + i) * 1.3;
                if (x === 8) ctx.moveTo(x, wy - 3 - yOff * 0.65 + wave);
                else ctx.lineTo(x, wy - 3 - yOff * 0.65 + wave);
            }
            ctx.stroke();
        }
        // Subtle foam pillows hugging wall base
        for (let k = 0; k < 5; k++) {
            const bx = 10 + k * 11 + Math.sin(theta + k * 1.9) * 1.8;
            ctx.fillStyle = rgba(foam, 0.58 + 0.18 * Math.sin(theta + k));
            ctx.beginPath();
            ctx.ellipse(bx, wy, 4.2, 1.8, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (animation === "vehicle") {
        // Wider elongated bow crest + downstream V-wake flanking a rectangular hull footprint
        const cx = width * 0.44;
        const cy = height * 0.50;
        // Dark submerged eddy shadow behind hull
        ctx.fillStyle = rgba(dark, 0.34);
        ctx.beginPath();
        ctx.ellipse(cx + 12, cy, 14, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Trailing V-wake arms sweeping downstream (+x)
        for (let side of [-1, 1]) {
            for (let w = 0; w < 2; w++) {
                const wp = (t + w * 0.5) % 1;
                const x0 = cx - 10 + wp * 4;
                const y0 = cy + side * (7 + wp * 1.5);
                const x1 = width - 5;
                const y1 = cy + side * (13 + wp * 5);
                ctx.strokeStyle = rgba(w === 0 ? foam : silt, (1 - wp * 0.55) * 0.85);
                ctx.lineWidth = w === 0 ? 1.9 : 1.3;
                ctx.beginPath();
                ctx.moveTo(x0, y0);
                ctx.quadraticCurveTo(cx + 4, cy + side * (9 + wp * 2.5), x1, y1);
                ctx.stroke();
            }
        }
        // Bow cushion crest on upstream (-x) nose
        ctx.strokeStyle = rgba(foam, 0.88);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx - 12, cy, 8.5 + Math.sin(theta) * 0.8, Math.PI * 0.62, Math.PI * 1.38);
        ctx.stroke();
        // Expanding hull rings
        for (let r = 0; r < 2; r++) {
            const p = (t + r * 0.5) % 1;
            drawFoamRing(ctx, cx, cy, 13 + p * 8, 8.5 + p * 6, (1 - p) * 0.65, 1.3, foam);
        }
    } else {
        // Tree trunk: concentric pulsing ripple rings + small downstream teardrop tail
        const cx = width * 0.42;
        const cy = height * 0.50;
        for (let r = 0; r < 3; r++) {
            const p = (t + r / 3) % 1;
            const alpha = Math.sin(p * Math.PI) * 0.86;
            drawFoamRing(ctx, cx + p * 3, cy, 5 + p * 11, 3.8 + p * 7.5, alpha, r === 0 ? 1.6 : 1.2, foam);
        }
        // Teardrop downstream wake curls
        for (let side of [-1, 1]) {
            ctx.strokeStyle = rgba(foam, 0.72);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cx - 2, cy + side * 4.2);
            ctx.quadraticCurveTo(cx + 8, cy + side * (6.2 + Math.sin(theta) * 1.2), cx + 19, cy + side * 2.8);
            ctx.stroke();
        }
        // Upstream bow glint
        ctx.strokeStyle = rgba(foam, 0.90);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx - 2, cy, 5.2, Math.PI * 0.68, Math.PI * 1.32);
        ctx.stroke();
    }

    clearBorder(ctx, width, height, 2);
}

/**
 * Draw one frame of `n-flood-river` (64x64, seamless left <-> right!).
 * Four swelling steps:
 *  - `step-1`: bank-full dark silty stream
 *  - `step-2`: cresting water reaching bank lip with brisk foam
 *  - `step-3`: overflowing over both banks into shallow brown edges
 *  - `step-4`: full-width torrent with churning white standing waves
 */
export function drawFloodRiver(ctx, { animation = "step-1", frame = 0, frames = 4, width = 64, height = 64 } = {}) {
    const m = /^step-([1-4])$/.exec(String(animation));
    const step = m ? Number(m[1]) : 1;
    const { t, theta } = loopPhase(frame, frames);

    const bankDark = hexToRgb("#4A3A27");
    const bankWet = hexToRgb("#634B30");
    const deepRgb = hexToRgb("#3A2815");
    const midRgb = hexToRgb("#614628");
    const shallowRgb = hexToRgb("#876944");
    const foamRgb = hexToRgb("#EAE0CC");

    // Half-width of water surface grows across 4 steps
    const coreHalf = [0.20, 0.29, 0.38, 0.48][step - 1];
    const spillHalf = [0.24, 0.34, 0.47, 0.52][step - 1];
    const maxWaterAlpha = [0.76, 0.80, 0.78, 0.82][step - 1];
    const seed = 6400 + step * 113;

    const img = ctx.createImageData(width, height);
    const data = img.data;

    for (let y = 0; y < height; y++) {
        const v = (y + 0.5) / height;
        const distCenter = Math.abs(v - 0.5);

        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) / width;

            // Meander wobble strictly periodic in u (matches left & right edges exactly!)
            const bankWave = Math.sin(u * Math.PI * 2) * 0.022 + Math.cos(u * Math.PI * 4) * 0.011;
            const d = distCenter + bankWave * (step < 4 ? 1 : 0.4);

            // Water flows smoothly left -> right (+u), wrapping cleanly over loop
            const nFlow = periodicFbm(u - t * (step >= 3 ? 2 : 1), v, 4, 2, seed);
            const nSwirl = periodicFbm(u - t, v + Math.sin(theta) * 0.04, 4, 2, seed + 53);

            let r = 0;
            let g = 0;
            let b = 0;
            let a = 0;

            if (d <= coreHalf) {
                // Deep churning main river channel with organic turbulent eddies (no stiff crosshatch!)
                const depthRatio = clamp01(1 - d / coreHalf);
                const nTurb = periodicFbm(u - t * 2, v * 1.4, 4, 3, seed + 131);
                const nLong = periodicFbm(u - t, v * 3.0, 2, 3, seed + 227);
                const nBreak = periodicFbm(u - t * (step >= 3 ? 2 : 1) + 0.37, v, 4, 2, seed + 307);
                const boilVal = nFlow * 0.36 + nTurb * 0.34 + nLong * 0.30;

                r = lerp(midRgb[0], deepRgb[0], depthRatio * 0.58 + (0.5 - nLong) * 0.24);
                g = lerp(midRgb[1], deepRgb[1], depthRatio * 0.58 + (0.5 - nLong) * 0.24);
                b = lerp(midRgb[2], deepRgb[2], depthRatio * 0.58 + (0.5 - nLong) * 0.24);

                // Irregular billowing foam patches & longitudinal current ribbons grow from step 1 -> 4
                const foamThresh = [0.76, 0.67, 0.59, 0.52][step - 1];
                const patchFoam = smoothstep(foamThresh, foamThresh + 0.18, boilVal) * (0.45 + 0.55 * nBreak);
                const bankChurn = (1 - smoothstep(0.08, 0.42, depthRatio)) * smoothstep(0.45, 0.78, nSwirl) * [0.15, 0.35, 0.55, 0.72][step - 1];
                const foamAmt = clamp01((patchFoam * [0.22, 0.40, 0.58, 0.76][step - 1]) + bankChurn);
                r = lerp(r, foamRgb[0], foamAmt);
                g = lerp(g, foamRgb[1], foamAmt);
                b = lerp(b, foamRgb[2], foamAmt);
                a = lerp(maxWaterAlpha * 0.86, maxWaterAlpha, depthRatio);
            } else if (d <= spillHalf) {
                // Soft muddy bank rim / overflowing flood apron
                const edgeT = clamp01((d - coreHalf) / Math.max(0.01, spillHalf - coreHalf));
                if (step <= 2) {
                    // Wet dark muddy banks on step 1 & step 2
                    r = lerp(bankWet[0], bankDark[0], edgeT);
                    g = lerp(bankWet[1], bankDark[1], edgeT);
                    b = lerp(bankWet[2], bankDark[2], edgeT);
                    a = (1 - smoothstep(0.35, 1.0, edgeT)) * (step === 1 ? 0.62 : 0.74);
                } else {
                    // Overflowing shallow silty water spreading over banks on step 3 & 4
                    const foamLip = smoothstep(0.0, 0.25, edgeT) * (1 - smoothstep(0.25, 0.55, edgeT)) * smoothstep(0.42, 0.8, nSwirl);
                    r = lerp(shallowRgb[0], foamRgb[0], foamLip * 0.55);
                    g = lerp(shallowRgb[1], foamRgb[1], foamLip * 0.55);
                    b = lerp(shallowRgb[2], foamRgb[2], foamLip * 0.55);
                    a = (1 - smoothstep(0.1, 1.0, edgeT)) * (step === 3 ? 0.54 : 0.66);
                }
            }

            if (a <= 0.01) continue;
            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(clamp01(a) * 255);
        }
    }

    ctx.putImageData(img, 0, 0);

    // Broken organic white-water current streaks racing downstream for steps 2–4
    if (step >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = "source-atop";
        ctx.lineCap = "round";
        const count = step === 2 ? 4 : step === 3 ? 7 : 11;
        for (let i = 0; i < count; i++) {
            const lane = ((i * 0.6180339) % 1) - 0.5;
            const fy = height * (0.5 + lane * (coreHalf * 1.55));
            const base = (((i * 0.29 + t) % 1) + 1) % 1 * width;
            for (const ox of [-width, 0, width]) {
                const x0 = base + ox;
                const len = 7 + (i % 3) * 3.5 + step * 1.8;
                const curve = Math.sin(theta + i * 2.3) * 1.6;
                ctx.strokeStyle = rgba(foamRgb, 0.26 + (i % 2) * 0.14 + step * 0.06);
                ctx.lineWidth = step === 4 ? 1.5 : 1.05;
                ctx.beginPath();
                ctx.moveTo(x0, fy);
                ctx.quadraticCurveTo(x0 + len * 0.5, fy + curve, x0 + len, fy - curve * 0.4);
                ctx.stroke();
            }
        }
        ctx.restore();
    }
}

/**
 * Draw one frame of `n-flood-wavefront` (64x64 advancing foaming bore wave front).
 * Directions: `bore-e`, `bore-w`, `bore-s`, `bore-n`. Tiles seamlessly perpendicular to travel.
 */
export function drawFloodWavefront(ctx, { animation = "bore-e", frame = 0, frames = 4, width = 64, height = 64 } = {}) {
    const dir = String(animation).replace(/^bore-/, "");
    const { t, theta } = loopPhase(frame, frames);

    const waterDeep = hexToRgb("#47321B");
    const waterMid = hexToRgb("#6A4E2F");
    const foamBright = hexToRgb("#F0E8D7");
    const foamMid = hexToRgb("#CFC3AA");

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const seed = 7100;

    for (let y = 0; y < height; y++) {
        const vRaw = (y + 0.5) / height;
        for (let x = 0; x < width; x++) {
            const uRaw = (x + 0.5) / width;

            // Map into canonical coordinates: travel along +a (bore front near a = 0.72), tile seamlessly along s
            let aCoord = uRaw;
            let sCoord = vRaw;
            if (dir === "w") {
                aCoord = 1 - uRaw;
                sCoord = vRaw;
            } else if (dir === "s") {
                aCoord = vRaw;
                sCoord = uRaw;
            } else if (dir === "n") {
                aCoord = 1 - vRaw;
                sCoord = uRaw;
            }

            // Undulating front curve strictly periodic in sCoord so neighboring wavefront tiles join seamlessly
            const frontNoise = Math.sin(sCoord * Math.PI * 2 + theta) * 0.035
                + Math.sin(sCoord * Math.PI * 4 - theta) * 0.022;
            const nBoil = periodicFbm(aCoord - t * 0.5, sCoord, 4, 2, seed);
            const nFoam = periodicFbm(aCoord - t, sCoord + Math.sin(theta) * 0.04, 4, 2, seed + 61);
            const frontPos = 0.70 + frontNoise + (nBoil - 0.5) * 0.08;
            const d = aCoord - frontPos; // negative = behind crest, positive = ahead of crest

            if (d > 0.14 || aCoord < 0.02) continue;

            let r = waterMid[0];
            let g = waterMid[1];
            let b = waterMid[2];
            let alpha = 0;

            if (d > 0) {
                // Wet foaming apron shooting ahead of the bore
                const apron = 1 - smoothstep(0.0, 0.13, d);
                r = lerp(foamMid[0], foamBright[0], apron);
                g = lerp(foamMid[1], foamBright[1], apron);
                b = lerp(foamMid[2], foamBright[2], apron);
                alpha = apron * (0.42 + nFoam * 0.25);
            } else {
                const behind = -d;
                // Tall churning foam roller crest right at d in [-0.18, 0]
                const crestBand = 1 - smoothstep(0.04, 0.22, behind);
                // Trailing turbulent brown water wash fading gently to transparent
                const bodyFade = smoothstep(0.02, 0.58, aCoord);
                const foamPatch = clamp01(crestBand * (0.72 + nFoam * 0.45) + smoothstep(0.62, 0.92, nBoil) * 0.28);

                r = lerp(waterDeep[0], waterMid[0], clamp01(behind * 2.2));
                g = lerp(waterDeep[1], waterMid[1], clamp01(behind * 2.2));
                b = lerp(waterDeep[2], waterMid[2], clamp01(behind * 2.2));
                r = lerp(r, foamBright[0], foamPatch);
                g = lerp(g, foamBright[1], foamPatch);
                b = lerp(b, foamBright[2], foamPatch);
                alpha = clamp01(bodyFade * (0.62 + crestBand * 0.30));
            }

            if (alpha <= 0.01) continue;
            const idx = (y * width + x) * 4;
            data[idx] = Math.round(r);
            data[idx + 1] = Math.round(g);
            data[idx + 2] = Math.round(b);
            data[idx + 3] = Math.round(clamp01(alpha) * 255);
        }
    }

    ctx.putImageData(img, 0, 0);
}
