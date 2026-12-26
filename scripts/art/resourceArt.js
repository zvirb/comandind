/**
 * Deterministic Canvas2D generator for Cherenkovite crystal fields in the
 * story's blue palette (GT09 / Q07 / Q08), onshore diesel seep, and pulsing
 * Blossom Trees.
 *
 * Legacy green drawings are preserved verbatim in `scripts/art/resourceArtGreen.js`.
 *
 * - Regrowing field (`green`): pale cyan-blue (#22D3EE / #67E8F9 / #ECFEFF)
 *   drawn as broad prismatic clusters for brightness + shape distinction.
 * - Rich field (`blue`): deep violet-blue (#312E81 / #6D28D9 / #C4B5FD)
 *   drawn as tall, narrow razor-sharp needle spires with a central obelisk.
 * - Blossom Tree: pale cyan-blue crystal pods & vent dust matching regrowing fields.
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const TIB_SIZE = 48;
export const BLOSSOM_W = 64;
export const BLOSSOM_H = 80;
const CONTOUR = "#141418";

/** Deterministic pseudo-random in [0, 1). */
function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function drawCrystalShard(ctx, bx, by, h, w, lean, base, mid, hi, glow) {
    const tipX = bx + lean;
    const tipY = by - h;
    const leftX = bx - w * 0.55;
    const leftY = by - h * 0.25;
    const rightX = bx + w * 0.55;
    const rightY = by - h * 0.22;

    // Subtle ground glow halo beneath crystal root
    const grad = ctx.createRadialGradient(bx, by, 1, bx, by, Math.max(4, w * 1.4));
    grad.addColorStop(0, glow);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(bx, by + 1, w * 1.4, w * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;

    // Outer full facet (shadowed side)
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sunlit inner ridge facet
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fill();

    // Bright specular highlight tip
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY + 0.8);
    ctx.lineTo(leftX + (tipX - leftX) * 0.45, leftY + (tipY - leftY) * 0.45);
    ctx.lineTo(bx + (tipX - bx) * 0.55, by + (tipY - by) * 0.55);
    ctx.closePath();
    ctx.fill();
}

function drawBroadCluster(ctx, stage) {
    // Pale cyan-blue regrowing field: broad, chunky prismatic crystal cluster
    const rx = 6 + stage * 1.4;
    const ry = 3.2 + stage * 0.85;
    ctx.fillStyle = "rgba(18, 66, 82, 0.34)";
    ctx.beginPath();
    ctx.ellipse(24, 34, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    const base = "#22D3EE";
    const mid = "#67E8F9";
    const hi = "#ECFEFF";
    const glow = "rgba(103, 232, 249, 0.34)";
    const seed = 419;

    const count = 2 + Math.round(stage * 1.35);
    const shards = [];
    for (let i = 0; i < count; i++) {
        const ring = i < 2 ? 0 : (i / count);
        const angle = hash(i * 3 + 1, seed) * Math.PI * 2;
        const spreadX = (ring * 13.5 + hash(i * 3 + 2, seed) * 2.2) * (0.48 + stage * 0.048);
        const spreadY = (ring * 7.2 + hash(i * 3 + 3, seed) * 1.3) * (0.48 + stage * 0.048);
        const bx = 24 + Math.cos(angle) * spreadX;
        const by = 34 + Math.sin(angle) * spreadY;
        const h = 4.6 + stage * 0.62 + hash(i * 5 + 4, seed) * (2.6 + stage * 0.22);
        const w = 4.2 + hash(i * 5 + 5, seed) * 1.9 + stage * 0.16;
        const lean = (bx - 24) * 0.28 + (hash(i * 7 + 6, seed) - 0.5) * 3.8;
        shards.push({ bx, by, h, w, lean });
    }
    shards.sort((a, b) => a.by - b.by);
    for (const s of shards) {
        drawCrystalShard(ctx, s.bx, s.by, s.h, s.w, s.lean, base, mid, hi, glow);
    }
}

function drawSpireCluster(ctx, stage) {
    // Deep violet-blue rich field: tight crown of tall razor-sharp needle spires
    const rx = 5 + stage * 1.15;
    const ry = 2.6 + stage * 0.68;
    ctx.fillStyle = "rgba(38, 16, 68, 0.44)";
    ctx.beginPath();
    ctx.ellipse(24, 35, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    const base = "#312E81";
    const mid = "#6D28D9";
    const hi = "#C4B5FD";
    const glow = "rgba(139, 92, 246, 0.38)";
    const seed = 911;

    const count = 2 + Math.round(stage * 1.4);
    const shards = [];
    // Dominant central obelisk spire for unmistakable silhouette distinction
    shards.push({
        bx: 24,
        by: 34,
        h: 11.5 + stage * 1.28,
        w: 3.1 + stage * 0.14,
        lean: (hash(99, seed) - 0.5) * 1.6
    });
    for (let i = 1; i < count; i++) {
        const ring = i / count;
        const angle = hash(i * 3 + 1, seed) * Math.PI * 2;
        const spreadX = (ring * 9.5 + hash(i * 3 + 2, seed) * 2.0) * (0.45 + stage * 0.05);
        const spreadY = (ring * 5.2 + hash(i * 3 + 3, seed) * 1.1) * (0.45 + stage * 0.05);
        const bx = 24 + Math.cos(angle) * spreadX;
        const by = 34 + Math.sin(angle) * spreadY;
        const h = 8.2 + stage * 1.05 + hash(i * 5 + 4, seed) * (4.0 + stage * 0.35);
        const w = 2.0 + hash(i * 5 + 5, seed) * 1.1 + stage * 0.08;
        const lean = (bx - 24) * 0.12 + (hash(i * 7 + 6, seed) - 0.5) * 2.2;
        shards.push({ bx, by, h, w, lean });
    }
    shards.sort((a, b) => a.by - b.by);
    for (const s of shards) {
        drawCrystalShard(ctx, s.bx, s.by, s.h, s.w, s.lean, base, mid, hi, glow);
    }
}

function drawCherenkoviteCluster(ctx, frame, isRich) {
    const stage = Math.max(0, Math.min(11, frame | 0));
    if (isRich) {
        drawSpireCluster(ctx, stage);
    } else {
        drawBroadCluster(ctx, stage);
    }
}

function drawDieselSeep(ctx, frame, total) {
    const phase = (frame / Math.max(1, total)) * Math.PI * 2;
    // Outer wet soil stain
    ctx.fillStyle = "rgba(38, 30, 22, 0.55)";
    ctx.beginPath();
    ctx.ellipse(24, 30, 19, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark iridescent crude oil pool
    ctx.fillStyle = "#16181C";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(24, 30, 15.5, 9.5, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iridescent sheen bands shifting across frames
    const shift = Math.sin(phase) * 2.0;
    ctx.fillStyle = "rgba(96, 72, 132, 0.42)";
    ctx.beginPath();
    ctx.ellipse(21 + shift * 0.6, 28, 8.5, 3.6, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(56, 138, 148, 0.36)";
    ctx.beginPath();
    ctx.ellipse(27 - shift * 0.5, 32, 7.0, 2.8, 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Animated rising surface gas bubbles
    for (let i = 0; i < 3; i++) {
        const bp = ((frame / Math.max(1, total)) + i * 0.33) % 1;
        const bx = 18 + i * 6 + Math.sin(phase + i * 2) * 1.4;
        const by = 29 + (i % 2) * 3;
        const r = 1.4 + bp * 2.6;
        ctx.strokeStyle = `rgba(180, 150, 96, ${(1 - bp) * 0.75})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.stroke();
    }
}

export function drawCherenkoviteField(ctx, info) {
    const { animation, frame = 0, frames = 1, width = TIB_SIZE, height = TIB_SIZE } = info;
    ctx.clearRect(0, 0, width, height);
    switch (animation) {
    case "green":
        drawCherenkoviteCluster(ctx, frame, false);
        break;
    case "blue":
        drawCherenkoviteCluster(ctx, frame, true);
        break;
    case "diesel-seep":
        drawDieselSeep(ctx, frame, frames);
        break;
    default:
        throw new Error(`Unknown tiberium-field animation: ${animation}`);
    }
}

function drawBlossomTreeFrame(ctx, animation, frame, total) {
    const isVent = animation === "vent";
    const phase = (frame / Math.max(1, total)) * Math.PI * 2;
    const swell = isVent ? 1.0 + Math.sin(phase) * 0.16 : 1.0 + Math.sin(phase) * 0.05;

    // Ground shadow & cool cyan taint ring matching regrowing Cherenkovite
    ctx.fillStyle = "rgba(12, 14, 18, 0.42)";
    ctx.beginPath();
    ctx.ellipse(34, 65, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(34, 211, 238, 0.25)";
    ctx.beginPath();
    ctx.ellipse(32, 64, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gnarled mutated dark trunk & roots
    ctx.fillStyle = "#43444D";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(22, 65);
    ctx.quadraticCurveTo(27, 54, 26, 36);
    ctx.lineTo(38, 36);
    ctx.quadraticCurveTo(37, 54, 42, 65);
    ctx.lineTo(35, 64);
    ctx.lineTo(32, 58);
    ctx.lineTo(29, 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mutated side branches cradling pulsing pale cyan-blue pods
    const podOffsets = [
        [-14, -8, 10],
        [14, -6, 10],
        [-7, -18, 11],
        [8, -16, 11],
        [0, -9, 13]
    ];
    for (let i = 0; i < podOffsets.length; i++) {
        const [ox, oy, baseR] = podOffsets[i];
        const px = 32 + ox;
        const py = 36 + oy;
        const r = baseR * (i === 4 ? swell : 1.0 + Math.sin(phase + i) * 0.05);

        ctx.fillStyle = i % 2 === 0 ? "#155E75" : "#0E7490";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Luminous pale cyan-blue spore sac aperture
        const sacR = r * (isVent ? 0.52 : 0.36);
        ctx.fillStyle = isVent && frame % 2 === 0 ? "#ECFEFF" : "#67E8F9";
        ctx.beginPath();
        ctx.arc(px - 1, py - 1, sacR, 0, Math.PI * 2);
        ctx.fill();
    }

    // Rising pale cyan-blue Cherenkovite crystal dust cloud during `vent`
    if (isVent) {
        const t = frame / Math.max(1, total);
        for (let p = 0; p < 7; p++) {
            const life = (t + p * 0.17) % 1;
            const px = 32 + Math.sin(life * 5 + p * 1.9) * (6 + life * 11);
            const py = 24 - life * 19;
            const pr = 2.0 + life * 3.8;
            ctx.fillStyle = `rgba(165, 243, 252, ${(1 - life) * 0.7})`;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

export function drawBlossomTree(ctx, info) {
    const { animation, frame = 0, frames = 1, width = BLOSSOM_W, height = BLOSSOM_H } = info;
    ctx.clearRect(0, 0, width, height);
    if (animation !== "idle" && animation !== "vent") {
        throw new Error(`Unknown blossom-tree animation: ${animation}`);
    }
    drawBlossomTreeFrame(ctx, animation, frame, frames);
}
