/**
 * Looping three-tone flame sprites at 12 fps (GV04 / DS16 §4).
 * Uses DS16 explosive/fire tokens: #FFE9B0 core, #FF9A3C mid, #B8401C edge.
 */

const FIRE_CORE = "#FFE9B0";
const FIRE_MID = "#FF9A3C";
const FIRE_EDGE = "#B8401C";

function drawTongue(ctx, cx, baseY, w, h, lean, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - w, baseY);
    ctx.quadraticCurveTo(cx - w * 1.15, baseY - h * 0.45, cx + lean, baseY - h);
    ctx.quadraticCurveTo(cx + w * 1.15, baseY - h * 0.45, cx + w, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
}

export function drawFrame(ctx, { animation, frame, frames, width, height }) {
    const large = animation === "large";
    const phase = (frame / Math.max(1, frames)) * Math.PI * 2;
    const cx = width * 0.5;
    const baseY = height * 0.86;
    const scale = large ? 1.0 : 0.66;

    // Subtle warm base glow directly on the contact spot
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = FIRE_MID;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 2, 13 * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Left and right secondary tongues for fuller silhouette
    drawTongue(ctx, cx - 7 * scale, baseY, 6 * scale, (22 + Math.sin(phase + 1.2) * 5) * scale, -4 + Math.cos(phase) * 2, FIRE_EDGE, 0.95);
    drawTongue(ctx, cx + 7 * scale, baseY, 6 * scale, (20 + Math.cos(phase + 0.8) * 5) * scale, 4 + Math.sin(phase) * 2, FIRE_EDGE, 0.95);

    // Primary 3-tone flame (outer edge -> mid -> bright core)
    const mainLean = Math.sin(phase) * 3.5;
    const mainH = (36 + Math.sin(phase * 2) * 4) * scale;
    drawTongue(ctx, cx, baseY, 11 * scale, mainH, mainLean, FIRE_EDGE, 0.96);
    drawTongue(ctx, cx, baseY, 8 * scale, mainH * 0.78, mainLean * 0.75, FIRE_MID, 0.98);
    drawTongue(ctx, cx, baseY, 4.5 * scale, mainH * 0.5, mainLean * 0.45, FIRE_CORE, 1);

    // Small rising ember sparks
    ctx.fillStyle = FIRE_CORE;
    for (let i = 0; i < (large ? 3 : 2); i++) {
        const life = ((frame / Math.max(1, frames)) + i * 0.37) % 1;
        const ex = cx + Math.sin(life * 8 + i * 2.1) * 9 * scale + life * 4;
        const ey = baseY - 14 * scale - life * 32 * scale;
        ctx.globalAlpha = 1 - life;
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
}
