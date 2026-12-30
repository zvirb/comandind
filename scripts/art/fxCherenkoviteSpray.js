/**
 * Deterministic Canvas2D generator for Cherenkovite catalyst sprayer effects,
 * non-gory organic-to-crystal blooms, slow ground-seeding overlays, and
 * UN flamethrower steam-and-ash burn-off frames (GV113 / Q87 / GT09 / DS16).
 *
 * Palette: pale cyan-blue mist (#4CB8FF / #38BDF8 / #67E8F9 / #ECFEFF) with
 * mist opacity strictly capped <= 0.60 so units remain readable.
 * Zero legacy neon green (#39FF14) and zero blood/gore.
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const SPRAY_FRAME_W = 144;
export const SPRAY_FRAME_H = 64;
export const BLOOM_FRAME_SIZE = 64;

const CONTOUR = "#141418";
const CYAN_DEEP = "#1D78B8";
const CYAN_MAIN = "#38BDF8";
const CYAN_MIST = "#4CB8FF";
const CYAN_HI = "#A5E8FF";
const CYAN_TIP = "#ECFEFF";
const SILHOUETTE_DARK = "#3B4252";
const SILHOUETTE_MID = "#4C566A";
const WOOD_DARK = "#5C4033";
const WOOD_MID = "#7A5844";
const CROP_DARK = "#8A6D3B";
const CROP_MID = "#B08D4F";

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawCrystalShard(ctx, bx, by, h, w, lean, alpha = 1) {
    if (h <= 0.4 || w <= 0.3 || alpha <= 0.01) return;
    const tipX = bx + lean;
    const tipY = by - h;
    const leftX = bx - w * 0.55;
    const leftY = by - h * 0.28;
    const rightX = bx + w * 0.55;
    const rightY = by - h * 0.24;

    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);

    // Shadowed outer body
    ctx.fillStyle = CYAN_DEEP;
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sunlit inner facet
    ctx.fillStyle = CYAN_MAIN;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fill();

    // Specular ice-blue highlight tip
    ctx.fillStyle = CYAN_TIP;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY + 0.7);
    ctx.lineTo(leftX + (tipX - leftX) * 0.48, leftY + (tipY - leftY) * 0.48);
    ctx.lineTo(bx + (tipX - bx) * 0.58, by + (tipY - by) * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawSoftPuff(ctx, x, y, r, color, alpha) {
    const a = Math.min(0.6, Math.max(0, alpha));
    if (r <= 0.4 || a <= 0.005) return;
    const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(76, 184, 255, 0)");
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

/**
 * Draw directional pressurized Cherenkovite aerosol cone (`spray-lance` or `spray-jet`).
 * Maximum alpha across the whole cone stays strictly <= 0.60 (DS16 / GV113).
 */
export function drawSprayCone(ctx, { animation = "spray-lance", frame = 0, originX = 10, originY = 32, length = null, spread = null } = {}) {
    const isJet = animation === "spray-jet";
    const coneLen = length ?? (isJet ? 126 : 82);
    const maxSpread = spread ?? (isJet ? 28 : 16);
    const totalFrames = 8;
    const phase = ((frame % totalFrames) + totalFrames) % totalFrames / totalFrames;
    const seed = isJet ? 213 : 109;

    // Soft core aerosol plume (kept low so layered puffs + streaks stay <= 60% opacity total)
    ctx.save();
    const grad = ctx.createLinearGradient(originX, originY, originX + coneLen, originY);
    grad.addColorStop(0, "rgba(165, 232, 255, 0.24)");
    grad.addColorStop(0.35, "rgba(76, 184, 255, 0.18)");
    grad.addColorStop(0.75, "rgba(56, 189, 248, 0.10)");
    grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX, originY - (isJet ? 3.5 : 2));
    ctx.quadraticCurveTo(originX + coneLen * 0.55, originY - maxSpread * 0.7, originX + coneLen, originY - maxSpread);
    ctx.lineTo(originX + coneLen, originY + maxSpread);
    ctx.quadraticCurveTo(originX + coneLen * 0.55, originY + maxSpread * 0.7, originX, originY + (isJet ? 3.5 : 2));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Animated billowing mist puffs drifting down-cone (worst-case stack stays <= 0.56 alpha)
    const puffCount = isJet ? 14 : 9;
    for (let i = 0; i < puffCount; i++) {
        const life = (phase + i / puffCount) % 1;
        const jitter = (hash(i * 3, seed) - 0.5) * 1.45;
        const px = originX + 4 + life * (coneLen - 6);
        const py = originY + jitter * maxSpread * (0.15 + life * 0.68);
        const r = (isJet ? 5.5 : 3.5) + life * (isJet ? 12 : 7);
        const a = (1 - life * 0.85) * (isJet ? 0.14 : 0.13);
        drawSoftPuff(ctx, px, py, r, i % 3 === 0 ? CYAN_HI : CYAN_MIST, a);
    }

    // Fine pressurized nozzle stream streaks (stays <= 0.24 alpha per streak)
    const streakCount = isJet ? 8 : 5;
    ctx.save();
    for (let i = 0; i < streakCount; i++) {
        const u = (phase * 1.5 + i / streakCount) % 1;
        const angle = (hash(i * 7 + 1, seed + 5) - 0.5) * (isJet ? 0.38 : 0.28);
        const sx = originX + u * coneLen * 0.78;
        const sy = originY + Math.sin(angle) * (sx - originX);
        const seg = isJet ? 11 : 7;
        ctx.strokeStyle = i % 2 === 0 ? CYAN_TIP : CYAN_HI;
        ctx.globalAlpha = Math.min(0.24, (1 - u) * 0.22);
        ctx.lineWidth = isJet ? 1.5 : 1.1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + seg, sy + Math.sin(angle) * seg);
        ctx.stroke();
    }
    ctx.restore();
}

function drawOrganicBase(ctx, variant, cx, cy, t) {
    // Non-gory base forms: fade from weathered organic tone toward frosted cyan crust.
    const crustAlpha = Math.min(1, t * 1.35);
    ctx.save();
    ctx.translate(cx, cy);

    if (variant === 1) {
        // Variant 1: fallen soldier silhouette (no blood, abstract gear contour)
        ctx.fillStyle = SILHOUETTE_DARK;
        ctx.beginPath();
        ctx.ellipse(-6, -2, 8.5, 4.2, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = SILHOUETTE_MID;
        ctx.beginPath();
        ctx.arc(4, -5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-14, -4, 6, 3.2);
    } else if (variant === 2) {
        // Variant 2: fallen livestock / wild animal silhouette
        ctx.fillStyle = "#5D4E42";
        ctx.beginPath();
        ctx.ellipse(-1, -4, 11, 5.5, 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#705F50";
        ctx.beginPath();
        ctx.ellipse(9, -6, 4.2, 3.0, -0.25, 0, Math.PI * 2);
        ctx.fill();
    } else if (variant === 3) {
        // Variant 3: felled tree trunk / stump
        ctx.fillStyle = WOOD_DARK;
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(-13, -6, 26, 7, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = WOOD_MID;
        ctx.beginPath();
        ctx.ellipse(12, -2.5, 3, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Variant 4: felled crop patch / vegetation tuft
        ctx.fillStyle = CROP_DARK;
        for (let i = -3; i <= 3; i++) {
            ctx.fillRect(i * 4 - 1.5, -5 + (i % 2), 3, 6);
        }
        ctx.fillStyle = CROP_MID;
        for (let i = -2; i <= 2; i++) {
            ctx.fillRect(i * 4.5 - 1, -6.5, 2.2, 4);
        }
    }

    // Translucent cyan crystalline crust over organic silhouette (<= 0.58 alpha)
    if (crustAlpha > 0.05) {
        drawSoftPuff(ctx, 0, -4, 13 + t * 4, CYAN_MIST, 0.24 + crustAlpha * 0.26);
    }
    ctx.restore();
}

/**
 * 8-frame non-gory organic-to-crystal bloom (4 variations: soldier, animal, tree, crop).
 */
export function drawOrganicBloom(ctx, { variant = 1, frame = 0, cx = 32, cy = 46 } = {}) {
    const f = Math.max(0, Math.min(7, frame | 0));
    const t = f / 7;
    const v = Math.max(1, Math.min(4, variant | 0));

    // Faint wet frost pool expanding underneath
    drawSoftPuff(ctx, cx, cy, 12 + t * 14, CYAN_MAIN, 0.14 + t * 0.20);
    drawOrganicBase(ctx, v, cx, cy, t);

    // Sprouting GT09 cyan-blue crystal shards growing rapidly across frames 1..7
    const grow = Math.max(0, (t - 0.12) / 0.88);
    if (grow > 0) {
        const shardCount = v === 3 ? 6 : 5;
        const seed = 400 + v * 31;
        for (let i = 0; i < shardCount; i++) {
            const ox = (hash(i * 2, seed) - 0.5) * 20;
            const oy = (hash(i * 2 + 1, seed) - 0.5) * 6;
            const maxH = (i === 2 ? 22 : 12 + hash(i, seed + 9) * 9) * (v === 2 ? 0.92 : 1);
            const h = maxH * grow;
            const w = 5.5 + grow * 3.8;
            const lean = (hash(i + 5, seed + 3) - 0.5) * 7;
            drawCrystalShard(ctx, cx + ox, cy + oy, h, w, lean, Math.min(1, 0.45 + grow * 0.55));
        }
    }
}

/**
 * 4-stage soft-edged ground-seeding overlay (`30–45 s` in AB33):
 *   0: wet cyan sheen
 *   1: fine frost needles
 *   2: budding splinters
 *   3: live stage-1 crystal field
 */
export function drawGroundSeedStage(ctx, { stage = 0, cx = 32, cy = 32 } = {}) {
    const s = Math.max(0, Math.min(3, stage | 0));
    const seed = 701 + s * 17;

    // Stage 0+: soft-edged wet cyan sheen (<= 0.48 alpha)
    drawSoftPuff(ctx, cx, cy, 20 + s * 2.5, CYAN_MIST, 0.24 + s * 0.06);
    if (s >= 1) {
        // Fine radial frost needles lying flat
        ctx.save();
        ctx.strokeStyle = CYAN_HI;
        ctx.globalAlpha = 0.56;
        ctx.lineWidth = 1.0;
        const count = s === 1 ? 8 : 12;
        for (let i = 0; i < count; i++) {
            const a = hash(i, seed) * Math.PI * 2;
            const d0 = 3 + hash(i + 20, seed) * 6;
            const d1 = d0 + 6 + hash(i + 40, seed) * (s === 1 ? 7 : 10);
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0 * 0.7);
            ctx.lineTo(cx + Math.cos(a) * d1, cy + Math.sin(a) * d1 * 0.7);
            ctx.stroke();
        }
        ctx.restore();
    }
    if (s === 2) {
        // Budding splinters rising slightly
        for (let i = 0; i < 4; i++) {
            const ox = (hash(i * 2, 811) - 0.5) * 20;
            const oy = (hash(i * 2 + 1, 811) - 0.5) * 10;
            drawCrystalShard(ctx, cx + ox, cy + oy + 3, 6 + i * 1.4, 4.2, (i % 2 ? 1.8 : -1.8), 0.9);
        }
    } else if (s === 3) {
        // Live stage-1 crystal field cluster
        const specs = [
            [-9, 3, 11, 6, -2.5],
            [-2, 5, 16, 7.5, -0.5],
            [6, 4, 13, 6.2, 2.2],
            [11, 1, 8, 4.8, 3.0],
            [-13, -1, 7, 4.4, -3.1]
        ];
        for (const [ox, oy, h, w, lean] of specs) {
            drawCrystalShard(ctx, cx + ox, cy + oy, h, w, lean, 1);
        }
    }
}

/**
 * 6-frame UN flamethrower steam-and-ash burn-off sequence over seeded Cherenkovite.
 */
export function drawFlameBurnoff(ctx, { frame = 0, cx = 32, cy = 46 } = {}) {
    const f = Math.max(0, Math.min(5, frame | 0));
    const t = f / 5;

    // Scorched dark ash patch grows beneath
    const ashR = 12 + t * 14;
    const ashGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, ashR);
    ashGrad.addColorStop(0, `rgba(24, 24, 28, ${Math.min(0.75, 0.25 + t * 0.5)})`);
    ashGrad.addColorStop(0.65, `rgba(55, 65, 81, ${0.18 + t * 0.3})`);
    ashGrad.addColorStop(1, "rgba(55, 65, 81, 0)");
    ctx.fillStyle = ashGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, ashR, ashR * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shrinking cyan crystal residue during frames 0..2
    if (f <= 2) {
        const rem = 1 - f * 0.38;
        drawCrystalShard(ctx, cx - 5, cy, 13 * rem, 6 * rem, -1.5, rem);
        drawCrystalShard(ctx, cx + 4, cy + 2, 10 * rem, 5 * rem, 1.8, rem);
    }

    // Orange flame lick peaking in frames 1..2 (classic UN flame palette)
    if (f >= 1 && f <= 3) {
        const heat = f === 1 ? 0.85 : f === 2 ? 0.72 : 0.35;
        ctx.save();
        ctx.globalAlpha = heat;
        ctx.fillStyle = "#EA580C";
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy + 2);
        ctx.quadraticCurveTo(cx - 12, cy - 16, cx + (f === 2 ? 3 : -2), cy - 22);
        ctx.quadraticCurveTo(cx + 12, cy - 14, cx + 10, cy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#FDE047";
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy);
        ctx.quadraticCurveTo(cx, cy - 13, cx + 5, cy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    // White-grey steam rising cleanly (capped <= 0.56 alpha)
    const steamCount = 4;
    for (let i = 0; i < steamCount; i++) {
        const sx = cx + (hash(i, 921 + f) - 0.5) * 18;
        const sy = cy - 6 - t * 24 - i * 3.5;
        const sr = 5 + t * 7 + (i % 2) * 2;
        const sa = Math.min(0.56, (0.28 + (f >= 2 ? 0.22 : 0.08)) * (1 - Math.max(0, t - 0.65) * 1.4));
        const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
        g.addColorStop(0, "rgba(226, 232, 240, 1)");
        g.addColorStop(1, "rgba(148, 163, 184, 0)");
        ctx.save();
        ctx.globalAlpha = sa;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

export function drawCherenkoviteSprayEffect(ctx, { animation = "spray-lance", frame = 0 } = {}) {
    drawSprayCone(ctx, {
        animation,
        frame,
        originX: animation === "spray-jet" ? 8 : 12,
        originY: SPRAY_FRAME_H / 2
    });
}

export function drawCherenkoviteBloomEffect(ctx, { animation = "organic-bloom-1", frame = 0 } = {}) {
    if (animation.startsWith("organic-bloom-")) {
        const variant = Number(animation.slice("organic-bloom-".length)) || 1;
        drawOrganicBloom(ctx, { variant, frame });
    } else if (animation === "ground-seed") {
        drawGroundSeedStage(ctx, { stage: frame });
    } else if (animation === "flame-burnoff") {
        drawFlameBurnoff(ctx, { frame });
    }
}
