/**
 * Deterministic Canvas2D generator for naval bow waves, wakes, shell splashes,
 * and sinking ship sequences (GV06 / Q13).
 *
 * 24 frames @ 64x64 (`anchor: [0.5, 0.5]`, `facings: 1`, `team: false`):
 * - wake-small: 4 loop frames (patrol gunboat V-wake)
 * - wake-medium: 4 loop frames (frigate / landing ship Kelvin wake)
 * - wake-large: 4 loop frames (cruiser wide bow wave & churned wash)
 * - splash-small: 4 frames (shell splash crown & spray)
 * - splash-large: 4 frames (heavy shell water column & foam rings)
 * - ship-sinking: 4 frames (foam boil, submerging hull, fading oil patch)
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const NAVAL_FX_SIZE = 64;

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function drawWake(ctx, frame, scale) {
    const t = (frame % 4) / 4;
    const phase = t * Math.PI * 2;
    const cx = 32;
    const bowY = 14 + (1 - scale) * 4;
    const spread = 12 + scale * 13;
    const len = 32 + scale * 10;

    // Outer translucent foam V-arms
    ctx.lineCap = "round";
    for (const side of [-1, 1]) {
        ctx.strokeStyle = "rgba(186, 230, 253, 0.52)";
        ctx.lineWidth = 2.6 + scale * 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, bowY);
        ctx.quadraticCurveTo(
            cx + side * spread * 0.62,
            bowY + len * 0.45 + Math.sin(phase + side) * 1.4,
            cx + side * spread,
            bowY + len
        );
        ctx.stroke();

        // Crisp bright crest inner ridge
        ctx.strokeStyle = "rgba(248, 250, 252, 0.86)";
        ctx.lineWidth = 1.2 + scale * 0.9;
        ctx.beginPath();
        ctx.moveTo(cx, bowY);
        ctx.quadraticCurveTo(
            cx + side * spread * 0.48,
            bowY + len * 0.40 + Math.cos(phase + side) * 1.1,
            cx + side * spread * 0.82,
            bowY + len * 0.88
        );
        ctx.stroke();
    }

    // Center churned propeller wash rings drifting aft
    const puffs = scale > 0.8 ? 5 : 4;
    for (let i = 0; i < puffs; i++) {
        const life = (t + i / puffs) % 1;
        const py = bowY + 7 + life * (len - 8);
        const rx = (2.8 + life * 6.5) * (0.6 + scale * 0.5);
        const ry = (1.6 + life * 3.0) * (0.6 + scale * 0.5);
        ctx.fillStyle = `rgba(224, 242, 254, ${((1 - life) * 0.58).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx + Math.sin(phase + i * 2) * 1.2, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Sharp white bow wave cap
    ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
    ctx.lineWidth = 1.6 + scale * 1.0;
    ctx.beginPath();
    ctx.arc(cx, bowY + 4, 4.5 + scale * 2.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
}

function drawSplash(ctx, frame, large) {
    const t = Math.max(0, Math.min(3, frame | 0)) / 3;
    const cx = 32;
    const cy = 38;
    const maxR = large ? 25 : 16;

    // Expanding concentric foam rings on surface
    for (let r = 0; r < 2; r++) {
        const rp = Math.min(1, t + r * 0.25);
        const alpha = (1 - rp * 0.72) * 0.78;
        ctx.strokeStyle = `rgba(224, 242, 254, ${alpha.toFixed(3)})`;
        ctx.lineWidth = (large ? 2.4 : 1.6) * (1 - rp * 0.4);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 4 + rp * maxR, 2.5 + rp * maxR * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Central rising & collapsing water column
    const colH = Math.sin((1 - t * 0.85) * Math.PI * 0.82) * (large ? 28 : 17);
    const colW = (large ? 7.5 : 4.5) * (1 - t * 0.35);
    if (colH > 3) {
        ctx.fillStyle = `rgba(186, 230, 253, ${(0.84 - t * 0.45).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(cx - colW, cy);
        ctx.quadraticCurveTo(cx - colW * 0.7, cy - colH * 0.7, cx, cy - colH);
        ctx.quadraticCurveTo(cx + colW * 0.7, cy - colH * 0.7, cx + colW, cy);
        ctx.closePath();
        ctx.fill();

        // Bright white crest highlight
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.92 - t * 0.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy - colH * 0.62, colW * 0.48, Math.max(2, colH * 0.32), 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Outward water droplets / spray beads
    const drops = large ? 10 : 6;
    ctx.fillStyle = `rgba(240, 249, 255, ${(0.92 - t * 0.55).toFixed(3)})`;
    for (let i = 0; i < drops; i++) {
        const ang = (i / drops) * Math.PI * 2 + hash(i, 41) * 0.4;
        const dist = (0.28 + t * 0.62) * maxR;
        const arcY = Math.sin(t * Math.PI) * (large ? 14 : 9);
        const dx = cx + Math.cos(ang) * dist;
        const dy = cy + Math.sin(ang) * dist * 0.48 - arcY;
        ctx.beginPath();
        ctx.arc(dx, dy, large ? 1.9 : 1.4, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawShipSinking(ctx, frame) {
    const f = Math.max(0, Math.min(3, frame | 0));
    const cx = 32;
    const cy = 36;

    // Spreading dark oil sheen patch (fades on final frame)
    const oilAlpha = [0.28, 0.52, 0.68, 0.42][f];
    const oilRx = [10, 16, 22, 26][f];
    const oilRy = [6, 9.5, 13, 15.5][f];
    ctx.fillStyle = `rgba(15, 23, 42, ${oilAlpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, oilRx, oilRy, -0.08, 0, Math.PI * 2);
    ctx.fill();
    if (f >= 2) {
        ctx.strokeStyle = `rgba(103, 232, 249, ${(oilAlpha * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx - 2, cy + 1, oilRx * 0.72, oilRy * 0.68, 0.1, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Churning white foam boil ring
    const foamAlpha = [0.85, 0.78, 0.56, 0.30][f];
    ctx.strokeStyle = `rgba(224, 242, 254, ${foamAlpha})`;
    ctx.lineWidth = f < 2 ? 2.8 : 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1, 13 + f * 3.8, 7.5 + f * 2.1, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Tilting, submerging neutral dark ship hull
    if (f < 3) {
        ctx.save();
        ctx.translate(cx, cy + f * 4);
        ctx.rotate(-0.22 - f * 0.24);
        // Clip underwater portion below surface line
        ctx.beginPath();
        ctx.rect(-32, -32, 64, 34 - f * 2);
        ctx.clip();

        ctx.fillStyle = "#2E343B";
        ctx.strokeStyle = "#121519";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-18, 2);
        ctx.lineTo(-14, -7);
        ctx.lineTo(14, -7);
        ctx.lineTo(19, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bridge / mast still protruding
        ctx.fillStyle = "#47515C";
        ctx.fillRect(-4, -14, 9, 7);
        ctx.strokeRect(-4, -14, 9, 7);
        ctx.strokeStyle = "#1F2429";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(0, -22);
        ctx.stroke();
        ctx.restore();
    } else {
        // Rising bubbles after hull slips beneath waves
        for (let i = 0; i < 6; i++) {
            const bx = cx + (hash(i, 71) - 0.5) * 20;
            const by = cy + (hash(i, 89) - 0.5) * 10;
            ctx.strokeStyle = "rgba(240, 249, 255, 0.72)";
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.arc(bx, by, 1.5 + hash(i, 103) * 2.2, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}

/** Main entry called by `art/shared/fx-naval/draw.js`. */
export function drawNavalEffect(ctx, { animation, frame = 0, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "wake-small":
        drawWake(ctx, frame, 0.45);
        break;
    case "wake-medium":
        drawWake(ctx, frame, 0.78);
        break;
    case "wake-large":
        drawWake(ctx, frame, 1.08);
        break;
    case "splash-small":
        drawSplash(ctx, frame, false);
        break;
    case "splash-large":
        drawSplash(ctx, frame, true);
        break;
    case "ship-sinking":
        drawShipSinking(ctx, frame);
        break;
    default:
        break;
    }
}
