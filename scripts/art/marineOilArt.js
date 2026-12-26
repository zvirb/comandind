/**
 * Deterministic Canvas2D generator for subsea marine oil seeps, burning
 * water-slick hazards, and roaring oil-rig/tanker column fires (GT08 / Q68 / HM08 / EC16).
 *
 * 22 frames @ 64x64 (`anchor: [0.5, 0.5]`, `facings: 1`, `team: false`):
 * - marine-seep: 6 loop frames (iridescent sheen + bubbling gas plumes)
 * - burning-slick: 8 loop frames (floating fire ring + dark smoke wisps)
 * - oil-fire: 8 loop frames (roaring crude column fire + rising soot plume)
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const MARINE_OIL_SIZE = 64;

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function drawOilBase(ctx, cx, cy, rx, ry, phase, sheenAlpha = 0.6) {
    // Soft outer iridescent thin-film halo (cyan/magenta/emerald/amber)
    const sheenColors = [
        `rgba(56, 189, 248, ${sheenAlpha * 0.42})`,
        `rgba(232, 121, 249, ${sheenAlpha * 0.36})`,
        `rgba(52, 211, 153, ${sheenAlpha * 0.34})`,
        `rgba(245, 158, 11, ${sheenAlpha * 0.30})`
    ];
    for (let i = 0; i < sheenColors.length; i++) {
        const wobX = Math.sin(phase + i * 1.4) * 1.8;
        const wobY = Math.cos(phase + i * 1.1) * 1.1;
        const scale = 1.0 - i * 0.14;
        ctx.fillStyle = sheenColors[i];
        ctx.beginPath();
        ctx.ellipse(cx + wobX, cy + wobY, rx * scale, ry * scale, (i - 1.5) * 0.18 + Math.sin(phase) * 0.06, 0, Math.PI * 2);
        ctx.fill();
    }

    // Dark crude oil core floating on water
    const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx * 0.68);
    core.addColorStop(0, "rgba(10, 14, 22, 0.94)");
    core.addColorStop(0.55, "rgba(15, 23, 42, 0.80)");
    core.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.72, ry * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawMarineSeep(ctx, frame, total) {
    const t = frame / Math.max(1, total);
    const phase = t * Math.PI * 2;

    // Subtle concentric water ripple rings radiating outward
    for (let r = 0; r < 2; r++) {
        const rp = (t + r * 0.5) % 1;
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - rp) * 0.45})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(32, 34, 10 + rp * 18, 6 + rp * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    drawOilBase(ctx, 32, 34, 25, 16, phase, 0.95);

    // Shifting rainbow crescent specular ribbons
    ctx.strokeStyle = "rgba(103, 232, 249, 0.65)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(30 + Math.sin(phase) * 2, 33, 12, Math.PI * 0.95, Math.PI * 1.65);
    ctx.stroke();
    ctx.strokeStyle = "rgba(232, 121, 249, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(34 - Math.cos(phase) * 2, 35, 9, Math.PI * 0.05, Math.PI * 0.72);
    ctx.stroke();

    // Animated bubbling subsea gas plumes rising & popping
    for (let i = 0; i < 6; i++) {
        const cycle = (t + hash(i, 31)) % 1;
        const bx = 22 + hash(i, 47) * 20 + Math.sin(phase + i * 2) * 1.5;
        const by = 40 - cycle * 16 + (hash(i, 59) - 0.5) * 4;
        const br = 1.6 + cycle * 2.8;
        const alpha = cycle < 0.8 ? 0.85 : (1 - cycle) * 4.2;

        ctx.fillStyle = `rgba(224, 242, 254, ${alpha * 0.35})`;
        ctx.strokeStyle = `rgba(240, 249, 255, ${alpha * 0.9})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp bubble specular dot
        if (cycle < 0.8) {
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.beginPath();
            ctx.arc(bx - br * 0.3, by - br * 0.3, 0.8, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawFlameTongue(ctx, x, y, w, h, lean, outer, mid, core) {
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.65, y - h * 0.55, x + lean, y - h);
    ctx.quadraticCurveTo(x + w * 0.65, y - h * 0.5, x + w, y);
    ctx.quadraticCurveTo(x, y + w * 0.35, x - w, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.65, y);
    ctx.quadraticCurveTo(x - w * 0.35, y - h * 0.42, x + lean * 0.72, y - h * 0.72);
    ctx.quadraticCurveTo(x + w * 0.4, y - h * 0.38, x + w * 0.65, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.34, y);
    ctx.quadraticCurveTo(x, y - h * 0.32, x + lean * 0.4, y - h * 0.42);
    ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.22, x + w * 0.34, y);
    ctx.closePath();
    ctx.fill();
}

function drawBurningSlick(ctx, frame, total) {
    const t = frame / Math.max(1, total);
    const phase = t * Math.PI * 2;

    // Warm orange surface glow reflecting on water
    const glow = ctx.createRadialGradient(32, 36, 4, 32, 36, 26);
    glow.addColorStop(0, "rgba(249, 115, 22, 0.52)");
    glow.addColorStop(0.6, "rgba(220, 38, 38, 0.24)");
    glow.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(32, 36, 26, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    drawOilBase(ctx, 32, 37, 23, 14, phase, 0.55);

    // Oily black smoke wisps drifting upward behind the flames
    for (let i = 0; i < 4; i++) {
        const sp = (t + i * 0.25) % 1;
        const sx = 24 + hash(i, 73) * 16 + Math.sin(phase + i * 1.9) * 3.5;
        const sy = 26 - sp * 14;
        const sr = 3.8 + sp * 4.2;
        ctx.fillStyle = `rgba(28, 25, 23, ${(1 - sp) * 0.52})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
    }

    // Ring of flickering water-slick flames
    const flames = [
        { ox: -13, oy: 0, w: 4.5, h: 11 },
        { ox: -5, oy: 5, w: 5.5, h: 15 },
        { ox: 6, oy: 4, w: 5.2, h: 14 },
        { ox: 13, oy: -1, w: 4.4, h: 11 },
        { ox: 0, oy: -5, w: 6.2, h: 17 }
    ];
    for (let i = 0; i < flames.length; i++) {
        const fl = flames[i];
        const flicker = Math.sin(phase * 2 + i * 1.7) * 2.8 + Math.cos(phase + i * 2.3) * 1.6;
        const lean = Math.sin(phase + i * 1.3) * 3.2;
        drawFlameTongue(
            ctx,
            32 + fl.ox,
            37 + fl.oy,
            fl.w,
            fl.h + flicker,
            lean,
            "#DC2626",
            "#F97316",
            "#FACC15"
        );
    }

    // Drifting sparks
    ctx.fillStyle = "#FEF08A";
    for (let i = 0; i < 4; i++) {
        const ep = (t + hash(i, 127)) % 1;
        const ex = 22 + hash(i, 151) * 20 + Math.sin(phase + i * 2.4) * 2.5;
        const ey = 30 - ep * 18;
        ctx.fillRect(ex, ey, 1.6, 1.6);
    }
}

function drawOilFire(ctx, frame, total) {
    const t = frame / Math.max(1, total);
    const phase = t * Math.PI * 2;

    // Intense orange-amber fire base halo
    const glow = ctx.createRadialGradient(32, 46, 3, 32, 40, 26);
    glow.addColorStop(0, "rgba(250, 204, 21, 0.55)");
    glow.addColorStop(0.5, "rgba(249, 115, 22, 0.34)");
    glow.addColorStop(1, "rgba(185, 28, 28, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(32, 40, 26, 0, Math.PI * 2);
    ctx.fill();

    // Billowing black crude-oil soot plume rising overhead (kept inside y>=5)
    for (let i = 0; i < 6; i++) {
        const sp = (t + i / 6) % 1;
        const sx = 32 + Math.sin(phase + i * 1.4) * (2.5 + sp * 4.5) + (hash(i, 211) - 0.5) * 6;
        const sy = 32 - sp * 19;
        const sr = 4.6 + sp * 6.2;
        const alpha = (1 - sp * 0.72) * 0.78;
        ctx.fillStyle = `rgba(24, 22, 24, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
    }

    // Scorched oil base pool
    ctx.fillStyle = "rgba(17, 20, 24, 0.88)";
    ctx.beginPath();
    ctx.ellipse(32, 51, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Roaring central vertical crude column + flanking licks
    const sway = Math.sin(phase) * 3.8;
    const pulse = Math.cos(phase * 2) * 3.0;
    drawFlameTongue(ctx, 23, 51, 6.2, 22 + Math.sin(phase + 1.2) * 3.2, sway * 0.8 - 2, "#B91C1C", "#EA580C", "#FACC15");
    drawFlameTongue(ctx, 41, 51, 6.0, 21 + Math.cos(phase + 0.9) * 3.2, sway * 0.8 + 2, "#B91C1C", "#EA580C", "#FACC15");
    drawFlameTongue(ctx, 32, 52, 10.5, 34 + pulse, sway, "#DC2626", "#F97316", "#FEF08A");

    // Bright embers lifted along soot column
    for (let i = 0; i < 6; i++) {
        const ep = (t + hash(i, 311)) % 1;
        const ex = 24 + hash(i, 347) * 16 + Math.sin(phase * 1.5 + i * 2) * 3.2;
        const ey = 46 - ep * 34;
        ctx.fillStyle = i % 2 === 0 ? "#FEF08A" : "#FB923C";
        ctx.fillRect(ex, ey, 1.8, 1.8);
    }
}

/** Main entry called by `art/shared/marine-oil-hazard/draw.js`. */
export function drawMarineOilHazard(ctx, { animation, frame = 0, frames = 1, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "marine-seep":
        drawMarineSeep(ctx, frame, frames);
        break;
    case "burning-slick":
        drawBurningSlick(ctx, frame, frames);
        break;
    case "oil-fire":
        drawOilFire(ctx, frame, frames);
        break;
    default:
        break;
    }
}
