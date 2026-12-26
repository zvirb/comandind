/**
 * Building damage overlay loops and ground rubble/scorch decals (GV04 / DS14 §5, DS16 §4-5).
 * - damaged (60%-26% HP): scorch patch, dark hull holes, single thin smoke plume
 * - critical (<=25% HP): heavy scorch, 2+ fires at 12 fps, heavy smoke (<= 0.6 alpha)
 * - scorch: ground burn decal (fades after 60s in world)
 * - rubble: low dark rubble pile (fades after 20s in world, non-blocking)
 */

const SMOKE_CORE = "#8B8F93";
const SMOKE_MID = "#5F6468";
const SMOKE_EDGE = "#3B3F43";
const FIRE_CORE = "#FFE9B0";
const FIRE_MID = "#FF9A3C";
const FIRE_EDGE = "#B8401C";

function puff(ctx, x, y, r, color, alpha) {
    ctx.globalAlpha = Math.min(0.6, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
}

function drawSmoke(ctx, ox, oy, t, heavy) {
    const count = heavy ? 5 : 4;
    for (let i = 0; i < count; i++) {
        const life = (t + i / count) % 1;
        const px = ox + life * (heavy ? 18 : 13) + Math.sin(life * 6.28 + i) * 2.2;
        const py = oy - life * (heavy ? 46 : 38);
        const r = (heavy ? 5.5 : 3.8) + life * (heavy ? 7.5 : 5.2);
        const a = (1 - life) * (heavy ? 0.54 : 0.42);
        puff(ctx, px, py + 1.2, r, SMOKE_EDGE, a * 0.85);
        puff(ctx, px - 0.6, py, r * 0.78, SMOKE_MID, a);
        puff(ctx, px - 1.2, py - 0.8, r * 0.46, SMOKE_CORE, a * 0.8);
    }
}

function drawFlame(ctx, cx, baseY, scale, phase) {
    const drawTongue = (w, h, lean, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx - w, baseY);
        ctx.quadraticCurveTo(cx - w * 1.15, baseY - h * 0.45, cx + lean, baseY - h);
        ctx.quadraticCurveTo(cx + w * 1.15, baseY - h * 0.45, cx + w, baseY);
        ctx.closePath();
        ctx.fill();
    };
    const lean = Math.sin(phase) * 2.5;
    const h = (24 + Math.sin(phase * 2) * 3.5) * scale;
    drawTongue(7.5 * scale, h, lean, FIRE_EDGE);
    drawTongue(5.2 * scale, h * 0.76, lean * 0.7, FIRE_MID);
    drawTongue(2.8 * scale, h * 0.46, lean * 0.4, FIRE_CORE);
}

function drawScorch(ctx, cx, cy, rx, ry, alpha = 0.65) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#1a1918";
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2f2c29";
    ctx.beginPath();
    ctx.ellipse(cx - 2, cy - 1, rx * 0.62, ry * 0.58, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
}

export function drawFrame(ctx, { animation, frame, frames, width, height }) {
    const cx = width * 0.5;
    const cy = height * 0.68;
    const t = frame / Math.max(1, frames);
    const phase = t * Math.PI * 2;

    if (animation === "scorch") {
        drawScorch(ctx, cx, cy, 28, 17, 0.72);
        return;
    }

    if (animation === "rubble") {
        drawScorch(ctx, cx, cy + 2, 34, 21, 0.78);
        const blocks = [
            [-18, 2, 13, 8, "#4b4a48"],
            [10, 4, 15, 7, "#3e3d3b"],
            [-5, -5, 16, 10, "#565450"],
            [14, -4, 10, 8, "#454341"],
            [-21, -6, 9, 7, "#383634"],
            [0, 5, 11, 6, "#5c5955"]
        ];
        for (const [dx, dy, bw, bh, color] of blocks) {
            ctx.fillStyle = "#141418";
            ctx.fillRect(cx + dx - 1, cy + dy - 1, bw + 2, bh + 2);
            ctx.fillStyle = color;
            ctx.fillRect(cx + dx, cy + dy, bw, bh);
            ctx.fillStyle = "#6e6b66";
            ctx.fillRect(cx + dx, cy + dy, bw, 2);
        }
        return;
    }

    if (animation === "damaged") {
        drawScorch(ctx, cx - 10, cy - 10, 12, 7, 0.55);
        ctx.fillStyle = "#1f1e1c";
        ctx.fillRect(cx - 14, cy - 14, 7, 5);
        ctx.fillRect(cx + 8, cy - 4, 6, 4);
        drawSmoke(ctx, cx - 10, cy - 12, t, false);
        return;
    }

    // critical (<= 25% HP): heavy scorch, 2 flames + heavy smoke
    drawScorch(ctx, cx - 8, cy - 8, 18, 10, 0.72);
    drawScorch(ctx, cx + 10, cy - 2, 13, 8, 0.65);
    drawSmoke(ctx, cx - 12, cy - 14, t, true);
    drawSmoke(ctx, cx + 9, cy - 10, (t + 0.5) % 1, false);
    drawFlame(ctx, cx - 11, cy - 6, 0.92, phase);
    drawFlame(ctx, cx + 11, cy - 1, 0.74, phase + 1.8);
}
