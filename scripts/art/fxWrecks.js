/**
 * Deterministic Canvas2D generator for vehicle wrecks, infantry deaths,
 * rubble, tumbling debris, and scorch decals (GV05 / DS16 §4).
 *
 * 20 frames @ 64x64 (`anchor: [0.5, 0.65]`, `facings: 1`, `team: false`):
 * - wreck-light: 3 frames (burnt armoured car / half-track hulks, no team colour)
 * - wreck-medium: 3 frames (burnt medium tank hulks with blown turret ring)
 * - wreck-heavy: 3 frames (burnt heavy tank hulks with shattered treads & snapped barrel)
 * - infantry-death: 4 frames (fall-back, dust puff, downed silhouette)
 * - rubble: 3 frames (concrete slabs, rebar rods, scorched masonry)
 * - debris: 2 frames (3 px dark tumbling shrapnel & scorched metal fragments)
 * - scorch: 2 frames (small & medium dark blast scorch decals)
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const WRECK_SIZE = 64;
const CONTOUR = "#121216";

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function drawScorchBase(ctx, cx, cy, rx, ry, alpha = 0.72) {
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    grad.addColorStop(0, `rgba(16, 15, 14, ${alpha})`);
    grad.addColorStop(0.58, `rgba(28, 25, 22, ${alpha * 0.62})`);
    grad.addColorStop(1, "rgba(28, 25, 22, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawEmberDots(ctx, cx, cy, count, rx, ry, seed) {
    for (let i = 0; i < count; i++) {
        const ex = cx + (hash(i * 2, seed) - 0.5) * rx;
        const ey = cy + (hash(i * 2 + 1, seed) - 0.5) * ry;
        ctx.fillStyle = i % 2 === 0 ? "#FF9A3C" : "#B8401C";
        ctx.fillRect(ex, ey, 1.8, 1.8);
    }
}

function drawWreckLight(ctx, frame) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const angles = [-0.24, 0.14, 0.42];
    drawScorchBase(ctx, 32, 41, 22, 11, 0.65);

    ctx.save();
    ctx.translate(32, 39);
    ctx.rotate(angles[f]);

    // Burnt tires / splayed wheel
    ctx.fillStyle = "#19191D";
    for (const [wx, wy] of [[-12, -8], [10, -8], [-12, 8], [10, 8]]) {
        ctx.fillRect(wx - 3.5, wy - 2.2, 7, 4.4);
    }

    // Charred half-track / armoured car chassis (neutral dark steel, NO team colour)
    ctx.fillStyle = f === 1 ? "#353332" : "#2D2C2B";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-16, -7, 32, 14, 2);
    ctx.fill();
    ctx.stroke();

    // Scorched bent hood panel & rust streak
    ctx.fillStyle = "#4A3A31";
    ctx.fillRect(4, -6, 10, 12);
    ctx.fillStyle = "#1D1B1A";
    ctx.fillRect(-13, -4, 15, 8);

    // Cracked open roof hatch / blast hole
    ctx.fillStyle = "#141212";
    ctx.beginPath();
    ctx.ellipse(-4, 0, 5.5, 4.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5A534E";
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Detached scrap wheel lying nearby
    ctx.fillStyle = "#1E1D1C";
    ctx.beginPath();
    ctx.ellipse(f === 2 ? -18 : 19, f === 2 ? 11 : -10, 3.2, 2.1, 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    if (f === 0) drawEmberDots(ctx, 30, 38, 3, 16, 8, 111);
}

function drawWreckMedium(ctx, frame) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const angles = [-0.18, 0.26, -0.38];
    drawScorchBase(ctx, 32, 41, 26, 13, 0.72);

    ctx.save();
    ctx.translate(32, 39);
    ctx.rotate(angles[f]);

    // Twisted steel treads
    ctx.fillStyle = "#1B1A19";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-20, -11, 40, 5);
    ctx.strokeRect(-20, -11, 40, 5);
    ctx.fillRect(-20, 6, 40, 5);
    ctx.strokeRect(-20, 6, 40, 5);

    // Charred tank hull
    ctx.fillStyle = f === 2 ? "#363230" : "#2E2E30";
    ctx.beginPath();
    ctx.roundRect(-18, -7, 36, 14, 2);
    ctx.fill();
    ctx.stroke();

    // Burnt rust highlight patches
    ctx.fillStyle = "#523A2E";
    ctx.fillRect(-15, -5, 11, 9);
    ctx.fillRect(6, -4, 9, 8);

    // Blown blackened turret ring crater
    ctx.fillStyle = "#121010";
    ctx.strokeStyle = "#5A5550";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-1, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Partially displaced turret tossed beside hull
    const tx = f === 1 ? 13 : -12;
    const ty = f === 1 ? -11 : 10;
    ctx.fillStyle = "#3E3B39";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 6.2, 4.6, f * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bent short gun barrel
    ctx.strokeStyle = "#2A2827";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + (f === 1 ? 9 : -9), ty + (f === 1 ? -3 : 4));
    ctx.stroke();

    ctx.restore();
    if (f !== 2) drawEmberDots(ctx, 32, 39, 4, 20, 10, 223 + f);
}

function drawWreckHeavy(ctx, frame) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const angles = [0.08, -0.22, 0.30];
    drawScorchBase(ctx, 32, 41, 29, 15, 0.78);

    ctx.save();
    ctx.translate(32, 39);
    ctx.rotate(angles[f]);
    ctx.scale(0.90, 0.90);
    ctx.fillStyle = "#1A1918";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-23, -14, 46, 6.5);
    ctx.strokeRect(-23, -14, 46, 6.5);
    ctx.fillRect(-23, 7.5, 46, 6.5);
    ctx.strokeRect(-23, 7.5, 46, 6.5);

    // Massive charred armored hull
    ctx.fillStyle = "#2B2928";
    ctx.beginPath();
    ctx.roundRect(-21, -9, 42, 18, 2);
    ctx.fill();
    ctx.stroke();

    // Heavy soot & oxidized steel plates
    ctx.fillStyle = "#5B3B2B";
    ctx.fillRect(-17, -7, 13, 13);
    ctx.fillStyle = "#3E3C3B";
    ctx.fillRect(4, -7, 14, 14);

    // Blown twin-ring turret crater with glowing coals
    ctx.fillStyle = "#110F0F";
    ctx.strokeStyle = "#6B645E";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Snapped heavy cannon barrel across hull edge
    ctx.strokeStyle = "#242221";
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(24, f === 1 ? -11 : 7);
    ctx.stroke();
    ctx.strokeStyle = "#58524D";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.lineTo(23, f === 1 ? -12 : 6);
    ctx.stroke();

    // Scattered armour plate shards
    ctx.fillStyle = "#45403D";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.fillRect(-25, 13, 7, 4);
    ctx.strokeRect(-25, 13, 7, 4);
    ctx.fillRect(15, -18, 6, 4);
    ctx.strokeRect(15, -18, 6, 4);

    ctx.restore();
    drawEmberDots(ctx, 32, 39, 5, 22, 12, 337 + f);
}

function drawInfantryDeath(ctx, frame) {
    const f = Math.max(0, Math.min(3, frame | 0));
    const cx = 29;
    const baseY = 43;

    // Ground shadow
    ctx.fillStyle = "rgba(12, 14, 18, 0.36)";
    ctx.beginPath();
    ctx.ellipse(cx + f * 1.6, baseY + 1, 6 + f * 2.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expanding small grey dust puff (<= 0.55 alpha per DS16 §5)
    if (f >= 1) {
        const dp = (f - 0.5) / 3.0;
        ctx.fillStyle = `rgba(148, 142, 132, ${(1 - dp) * 0.52})`;
        ctx.beginPath();
        ctx.arc(cx - 2 + f * 2, baseY - 2, 5 + f * 2.6, 0, Math.PI * 2);
        ctx.fill();
    }

    // Articulated neutral silhouette collapsing -> lying prone
    const tilt = [0.22, 0.78, 1.32, 1.54][f];
    ctx.save();
    ctx.translate(cx - 3 + f * 2.2, baseY - (f < 2 ? 2 : 0));
    ctx.rotate(tilt);

    ctx.fillStyle = "#3A3936";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.1;
    // Torso
    ctx.fillRect(-3.2, -13, 6.4, 9);
    ctx.strokeRect(-3.2, -13, 6.4, 9);
    // Legs
    ctx.fillRect(-3.0, -4, 2.5, 6);
    ctx.fillRect(0.5, -4, 2.5, 6);
    // Helmet / head
    ctx.fillStyle = "#524F48";
    ctx.beginPath();
    ctx.arc(0, -16, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dropped rifle
    ctx.strokeStyle = "#22201E";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2.5, -10);
    ctx.lineTo(8.5, -4 + f * 2);
    ctx.stroke();

    ctx.restore();
}

function drawRubble(ctx, frame) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const seed = 501 + f * 41;
    drawScorchBase(ctx, 32, 41, 24, 11, 0.56);

    // Cracked concrete masonry slabs
    const count = 9 + f * 2;
    for (let i = 0; i < count; i++) {
        const rx = 14 + hash(i * 3 + 1, seed) * 36;
        const ry = 28 + hash(i * 3 + 2, seed) * 20;
        const rw = 5 + hash(i * 3 + 3, seed) * 8;
        const rh = 3.5 + hash(i * 3 + 4, seed) * 5;
        ctx.fillStyle = i % 3 === 0 ? "#8B857C" : i % 3 === 1 ? "#6B6660" : "#4E4944";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(rx - rw * 0.5, ry);
        ctx.lineTo(rx - rw * 0.15, ry - rh * 0.65);
        ctx.lineTo(rx + rw * 0.5, ry - rh * 0.3);
        ctx.lineTo(rx + rw * 0.35, ry + rh * 0.55);
        ctx.lineTo(rx - rw * 0.38, ry + rh * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    // Twisted dark steel rebar rods poking out of rubble
    ctx.strokeStyle = "#332924";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
        const bx = 20 + hash(i, seed + 17) * 24;
        const by = 32 + hash(i, seed + 29) * 12;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (hash(i, seed + 37) - 0.5) * 18, by - 6 - hash(i, seed + 43) * 8);
        ctx.stroke();
    }
}

function drawDebris(ctx, frame) {
    // 3 px dark tumbling shrapnel & scorched metal fragments (DS16 §4)
    const f = Math.max(0, Math.min(1, frame | 0));
    const seed = 701 + f * 73;
    for (let i = 0; i < 9; i++) {
        const dx = 14 + hash(i * 2, seed) * 36;
        const dy = 18 + hash(i * 2 + 1, seed) * 28;
        const rot = hash(i + 5, seed) * Math.PI;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(rot);
        ctx.fillStyle = i % 3 === 0 ? "#4E4944" : i % 3 === 1 ? "#2E2C2A" : "#1D1B1A";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 0.6;
        ctx.fillRect(-2, -1.5, 4, 3);
        ctx.strokeRect(-2, -1.5, 4, 3);
        ctx.restore();
    }
}

function drawScorch(ctx, frame) {
    // Small & medium dark blast scorch decals (no team colour, fades in engine)
    const medium = frame === 1;
    const rx = medium ? 26 : 16;
    const ry = medium ? 15 : 9;
    drawScorchBase(ctx, 32, 39, rx, ry, medium ? 0.85 : 0.78);
    // Radial soot streaks
    ctx.strokeStyle = "rgba(14, 13, 12, 0.58)";
    ctx.lineWidth = medium ? 2.0 : 1.4;
    const rays = medium ? 10 : 7;
    for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + hash(i, 911 + frame) * 0.35;
        const len = 0.65 + hash(i, 929 + frame) * 0.45;
        ctx.beginPath();
        ctx.moveTo(32 + Math.cos(ang) * rx * 0.25, 39 + Math.sin(ang) * ry * 0.25);
        ctx.lineTo(32 + Math.cos(ang) * rx * len, 39 + Math.sin(ang) * ry * len);
        ctx.stroke();
    }
}

/** Main entry called by `art/shared/fx-wrecks-debris/draw.js`. */
export function drawWreckEffect(ctx, { animation, frame = 0, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "wreck-light":
        drawWreckLight(ctx, frame);
        break;
    case "wreck-medium":
        drawWreckMedium(ctx, frame);
        break;
    case "wreck-heavy":
        drawWreckHeavy(ctx, frame);
        break;
    case "infantry-death":
        drawInfantryDeath(ctx, frame);
        break;
    case "rubble":
        drawRubble(ctx, frame);
        break;
    case "debris":
        drawDebris(ctx, frame);
        break;
    case "scorch":
        drawScorch(ctx, frame);
        break;
    default:
        break;
    }
}
