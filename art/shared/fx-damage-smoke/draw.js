/**
 * Looping damage smoke plume sprites (GV04 / DS16 §4-5).
 * Grey puffs rise and lean right; alpha never exceeds 0.60 so units remain visible behind them.
 */

const SMOKE_CORE = "#8B8F93";
const SMOKE_MID = "#5F6468";
const SMOKE_EDGE = "#3B3F43";

function puff(ctx, x, y, r, color, alpha) {
    if (r <= 0 || alpha <= 0) return;
    ctx.globalAlpha = Math.min(0.6, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
}

export function drawFrame(ctx, { animation, frame, frames, width, height }) {
    const heavy = animation === "heavy";
    const t = frame / Math.max(1, frames);
    const originX = width * 0.36;
    const originY = height * 0.86;
    const puffCount = heavy ? 5 : 4;

    for (let i = 0; i < puffCount; i++) {
        const life = (t + i / puffCount) % 1;
        const sway = Math.sin((life * Math.PI * 2) + i * 1.4) * (heavy ? 2.8 : 2.0);
        const px = originX + life * (heavy ? 18 : 15) + sway;
        const py = originY - life * (heavy ? 48 : 44);
        const baseR = heavy ? 6.5 + life * 9.0 : 4.2 + life * 6.2;
        const alpha = (1 - life) * (heavy ? 0.56 : 0.44);

        puff(ctx, px, py + 1.5, baseR, SMOKE_EDGE, alpha * 0.9);
        puff(ctx, px - 0.8, py, baseR * 0.82, SMOKE_MID, alpha);
        puff(ctx, px - 1.6, py - 1.0, baseR * 0.5, SMOKE_CORE, alpha * 0.85);
    }
}
