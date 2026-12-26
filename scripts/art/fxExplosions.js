/**
 * Deterministic Canvas2D generator for ground & air explosions across
 * small / medium / large classes (GV03 / DS16 §3, §5).
 *
 * 36 frames @ 96x96 (`anchor: [0.5, 0.5]`, `facings: 1`, `team: false`):
 * - ground-small: 6 frames (radius ~12 px, 3 debris pieces)
 * - ground-medium: 8 frames (radius ~24 px, 6 debris pieces)
 * - ground-large: 10 frames (radius ~42 px, 10 debris pieces)
 * - air-small: 6 frames (radius ~14 px, flak/AA airburst puff + sparks)
 * - air-medium: 6 frames (radius ~26 px, aerial fireball + dispersing smoke ring)
 *
 * DS16 rules: white flash <= 55% of radius; 3-tone fire (#FFE9B0/#FF9A3C/#B8401C);
 * dark 3 px debris; smoke alpha <= 0.60; zero lens flare or crystal cyan.
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const EXPLOSION_SIZE = 96;
const FIRE_CORE = "#FFE9B0";
const FIRE_MID = "#FF9A3C";
const FIRE_EDGE = "#B8401C";

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function drawFireBlob(ctx, cx, cy, r, seed, alpha = 1) {
    ctx.globalAlpha = alpha;
    // Outer jagged dark-red fire ring
    ctx.fillStyle = FIRE_EDGE;
    ctx.beginPath();
    const pts = 12;
    for (let i = 0; i < pts; i++) {
        const ang = (i / pts) * Math.PI * 2;
        const rad = r * (0.76 + hash(i, seed) * 0.24);
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Mid orange fireball
    ctx.fillStyle = FIRE_MID;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
    ctx.fill();

    // Bright pale core
    ctx.fillStyle = FIRE_CORE;
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.08, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
}

function drawDebrisPieces(ctx, cx, cy, radius, count, t, seed, ground) {
    ctx.fillStyle = "#1E1C1A";
    for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (hash(i, seed) - 0.5) * 0.5;
        const dist = radius * (0.28 + t * (0.58 + hash(i, seed + 13) * 0.14));
        const px = cx + Math.cos(ang) * dist;
        const py = cy + Math.sin(ang) * dist * (ground ? 0.72 : 0.92) - (ground ? Math.sin(t * Math.PI) * radius * 0.24 : 0);
        // Clamp cleanly inside 96x96 border margin
        const cxp = Math.max(3, Math.min(EXPLOSION_SIZE - 4, px));
        const cyp = Math.max(3, Math.min(EXPLOSION_SIZE - 4, py));
        ctx.fillRect(cxp - 1.5, cyp - 1.5, 3, 3);
    }
}

function drawGroundExplosion(ctx, frame, total, radius, debrisCount, seed) {
    const t = frame / Math.max(1, total - 1);
    const cx = 48;
    const cy = 50;

    if (frame === 0) {
        // White flash <= 55% of explosion radius (DS16 §5)
        ctx.fillStyle = FIRE_EDGE;
        ctx.beginPath();
        ctx.ellipse(cx, cy, radius * 0.66, radius * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.50, 0, Math.PI * 2);
        ctx.fill();
        drawDebrisPieces(ctx, cx, cy, radius, debrisCount, 0.12, seed, true);
        return;
    }

    // Smoke phase rises & stays strictly translucent (composite alpha <= 0.60 per DS16 §5)
    if (t > 0.22) {
        const st = (t - 0.22) / 0.78;
        const puffAlpha = Math.min(0.28, (1 - st * 0.58) * 0.34);
        const puffs = debrisCount >= 10 ? 5 : debrisCount >= 6 ? 4 : 3;
        for (let i = 0; i < puffs; i++) {
            const ang = (i / puffs) * Math.PI * 2 + seed * 0.1;
            const px = cx + Math.cos(ang) * radius * (0.18 + st * 0.34);
            const py = cy - st * radius * 0.34 + Math.sin(ang) * radius * 0.14;
            const pr = radius * (0.28 + st * 0.22 + (i % 2) * 0.06);
            ctx.fillStyle = `rgba(74, 72, 68, ${puffAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.min(36, pr), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Fireball grows rapidly then recedes into smoke
    if (t < 0.72) {
        const ft = t / 0.72;
        const fireR = radius * (ft < 0.35 ? 0.62 + ft * 0.95 : 0.95 * (1 - (ft - 0.35) / 0.85));
        const fireAlpha = ft < 0.55 ? 0.96 : Math.max(0.28, (1 - ft) * 1.4);
        drawFireBlob(ctx, cx, cy - ft * radius * 0.12, Math.max(3, fireR), seed + frame * 17, fireAlpha);
    }

    // Thrown 3 px dark debris fading out after landing
    if (t < 0.85) {
        drawDebrisPieces(ctx, cx, cy, radius, debrisCount, t, seed, true);
    }
}

function drawAirExplosion(ctx, frame, total, radius, isMedium, seed) {
    const t = frame / Math.max(1, total - 1);
    const cx = 48;
    const cy = 48;

    if (frame === 0) {
        // Sharp airburst flash <= 55% radius
        ctx.fillStyle = isMedium ? FIRE_MID : "#CBD5E1";
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.48, 0, Math.PI * 2);
        ctx.fill();
        return;
    }

    // Dispersing translucent smoke ring (<= 0.55 alpha)
    const ringAlpha = Math.min(0.54, (1 - t * 0.72) * 0.54);
    ctx.strokeStyle = isMedium
        ? `rgba(116, 114, 110, ${ringAlpha.toFixed(3)})`
        : `rgba(203, 213, 225, ${ringAlpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(2, radius * 0.22 * (1 - t * 0.5));
    ctx.beginPath();
    ctx.arc(cx, cy, radius * (0.35 + t * 0.58), 0, Math.PI * 2);
    ctx.stroke();

    if (isMedium && t < 0.70) {
        drawFireBlob(ctx, cx, cy, radius * (0.78 * (1 - t * 0.65)), seed + frame * 13, 0.92);
    } else if (!isMedium && t < 0.58) {
        // Small AA flak puff with hot core spark
        ctx.fillStyle = `rgba(226, 232, 240, ${(0.52 * (1 - t * 0.5)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * (0.48 + t * 0.34), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = FIRE_CORE;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.26 * (1 - t), 0, Math.PI * 2);
        ctx.fill();
    }

    // Outward flying sparks / flak fragments
    if (t < 0.85) {
        const sparks = isMedium ? 7 : 5;
        ctx.fillStyle = isMedium ? FIRE_CORE : "#1E2228";
        for (let i = 0; i < sparks; i++) {
            const ang = (i / sparks) * Math.PI * 2 + hash(i, seed) * 0.4;
            const d = radius * (0.35 + t * 0.62);
            ctx.fillRect(cx + Math.cos(ang) * d - 1.2, cy + Math.sin(ang) * d - 1.2, 2.4, 2.4);
        }
    }
}

/** Main entry called by `art/shared/fx-explosions/draw.js`. */
export function drawExplosionEffect(ctx, { animation, frame = 0, frames = 1, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "ground-small":
        drawGroundExplosion(ctx, frame, frames, 13, 3, 101);
        break;
    case "ground-medium":
        drawGroundExplosion(ctx, frame, frames, 24, 6, 203);
        break;
    case "ground-large":
        drawGroundExplosion(ctx, frame, frames, 41, 10, 307);
        break;
    case "air-small":
        drawAirExplosion(ctx, frame, frames, 14, false, 409);
        break;
    case "air-medium":
        drawAirExplosion(ctx, frame, frames, 26, true, 509);
        break;
    default:
        break;
    }
}
