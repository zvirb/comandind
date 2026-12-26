/**
 * Deterministic Canvas2D generator for directional muzzle flashes per weapon
 * class across 16 facings (GV01 / DS16 §2).
 *
 * 192 frames @ 64x64 (`anchor: [0.5, 0.5]`, `facings: 16`, `team: false`):
 * 6 weapon classes x 2 frames (80 ms total @ 25 fps) x 16 facings:
 * - ballistic: 6-10 px brass-yellow sharp star + directional jet
 * - explosive-small: 14-20 px orange/pale-core directional cannon cone
 * - explosive-heavy: 26-28 px heavy cannon muzzle blast + side brake vents
 * - rocket: 12 px orange backblast cone + translucent grey puff (<= 55% alpha)
 * - flak: 14 px pale grey-white sharp twin air-burst muzzle flash
 * - arc: 10-12 px electric blue-white emitter spark (no crystal cyan)
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const MUZZLE_SIZE = 64;
const FIRE_CORE = "#FFE9B0";
const FIRE_MID = "#FF9A3C";
const FIRE_EDGE = "#B8401C";

function drawSpikeStar(ctx, x, y, rays, outerR, innerR, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < rays * 2; i++) {
        const ang = (i / (rays * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = x + Math.cos(ang) * r;
        const py = y + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
}

function drawJetCone(ctx, len, halfW, outer, mid, core) {
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 0.45);
    ctx.quadraticCurveTo(len * 0.55, -halfW, len, 0);
    ctx.quadraticCurveTo(len * 0.55, halfW, 0, halfW * 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 0.30);
    ctx.quadraticCurveTo(len * 0.48, -halfW * 0.65, len * 0.78, 0);
    ctx.quadraticCurveTo(len * 0.48, halfW * 0.65, 0, halfW * 0.30);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 0.16);
    ctx.quadraticCurveTo(len * 0.32, -halfW * 0.32, len * 0.52, 0);
    ctx.quadraticCurveTo(len * 0.32, halfW * 0.32, 0, halfW * 0.16);
    ctx.closePath();
    ctx.fill();
}

function drawBallistic(ctx, frame) {
    const f0 = frame === 0;
    const len = f0 ? 11 : 7.5;
    drawJetCone(ctx, len, f0 ? 3.8 : 2.6, "#D49B1A", "#FACC15", "#FEF9C3");
    drawSpikeStar(ctx, f0 ? 2.5 : 1.5, 0, 4, f0 ? 5.2 : 3.2, f0 ? 1.5 : 1.0, "#FEF9C3");
}

function drawExplosiveSmall(ctx, frame) {
    const f0 = frame === 0;
    if (f0) {
        drawJetCone(ctx, 19, 7.2, FIRE_EDGE, FIRE_MID, FIRE_CORE);
        drawSpikeStar(ctx, 3.5, 0, 5, 7.5, 2.8, FIRE_CORE);
    } else {
        // Soft dispersing tail flash + small smoke hint
        ctx.fillStyle = "rgba(110, 108, 102, 0.42)";
        ctx.beginPath();
        ctx.arc(10, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        drawJetCone(ctx, 14, 5.2, FIRE_EDGE, FIRE_MID, FIRE_CORE);
    }
}

function drawExplosiveHeavy(ctx, frame) {
    const f0 = frame === 0;
    if (f0) {
        // Forward main blast cone (stays <= 28 px from center to clear 64x64 border)
        drawJetCone(ctx, 27, 10.5, FIRE_EDGE, FIRE_MID, FIRE_CORE);
        // Side muzzle-brake lateral gas vents
        for (const sy of [-1, 1]) {
            ctx.save();
            ctx.rotate(sy * Math.PI * 0.42);
            drawJetCone(ctx, 14, 4.6, FIRE_EDGE, FIRE_MID, FIRE_CORE);
            ctx.restore();
        }
        drawSpikeStar(ctx, 4, 0, 6, 9.5, 3.6, "#FFFFFF");
    } else {
        // Fading heavy blast smoke ring (<= 55% alpha per DS16 §5)
        ctx.fillStyle = "rgba(120, 118, 112, 0.48)";
        ctx.beginPath();
        ctx.ellipse(13, 0, 9.5, 7.8, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const sy of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(3, sy * 9, 4.8, 0, Math.PI * 2);
            ctx.fill();
        }
        drawJetCone(ctx, 20, 7.2, FIRE_EDGE, FIRE_MID, FIRE_CORE);
    }
}

function drawRocket(ctx, frame) {
    const f0 = frame === 0;
    // Translucent grey ignition smoke puff (<= 55% alpha)
    ctx.fillStyle = f0 ? "rgba(138, 136, 132, 0.44)" : "rgba(138, 136, 132, 0.52)";
    ctx.beginPath();
    ctx.arc(f0 ? -4 : -8, 0, f0 ? 5.2 : 7.4, 0, Math.PI * 2);
    ctx.fill();
    // Forward ignition tongue
    drawJetCone(ctx, f0 ? 13 : 9, f0 ? 4.8 : 3.4, FIRE_EDGE, FIRE_MID, FIRE_CORE);
    // Backward vented tube flash
    ctx.save();
    ctx.rotate(Math.PI);
    drawJetCone(ctx, f0 ? 10 : 7, f0 ? 3.8 : 2.8, FIRE_EDGE, FIRE_MID, FIRE_CORE);
    ctx.restore();
}

function drawFlak(ctx, frame) {
    const f0 = frame === 0;
    const outer = "#CBD5E1";
    const mid = "#E2E8F0";
    const core = "#F8FAFC";
    if (f0) {
        drawJetCone(ctx, 14, 6.2, outer, mid, core);
        drawSpikeStar(ctx, 3, -3.2, 4, 5.2, 1.8, core);
        drawSpikeStar(ctx, 3, 3.2, 4, 5.2, 1.8, core);
    } else {
        ctx.fillStyle = "rgba(203, 213, 225, 0.48)";
        ctx.beginPath();
        ctx.arc(7, -3.6, 4.4, 0, Math.PI * 2);
        ctx.arc(7, 3.6, 4.4, 0, Math.PI * 2);
        ctx.fill();
        drawSpikeStar(ctx, 5, 0, 4, 4.8, 1.6, core);
    }
}

function drawArc(ctx, frame) {
    const f0 = frame === 0;
    // Electric blue-white emitter spark (#E0F2FE / #93C5FD — NOT crystal cyan)
    ctx.fillStyle = "rgba(147, 197, 253, 0.42)";
    ctx.beginPath();
    ctx.arc(4, 0, f0 ? 8.5 : 6.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#93C5FD";
    ctx.lineWidth = f0 ? 2.8 : 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(f0 ? 5 : 4, f0 ? -3.2 : 2.6);
    ctx.lineTo(f0 ? 9 : 7, f0 ? 2.4 : -2.0);
    ctx.lineTo(f0 ? 13 : 10, 0);
    ctx.stroke();

    ctx.strokeStyle = "#F0F9FF";
    ctx.lineWidth = f0 ? 1.4 : 1.0;
    ctx.stroke();

    drawSpikeStar(ctx, 2, 0, 4, f0 ? 5.6 : 3.8, 1.4, "#F0F9FF");
}

/** Main entry called by `art/shared/fx-muzzle-flash/draw.js`. */
export function drawMuzzleFlash(ctx, { animation, frame = 0, facing = 0, layer = "base" }) {
    if (layer !== "base") return;
    const f = frame & 1;
    const angle = ((facing & 15) / 16) * Math.PI * 2;
    ctx.save();
    ctx.translate(MUZZLE_SIZE * 0.5, MUZZLE_SIZE * 0.5);
    ctx.rotate(angle);
    switch (animation) {
    case "ballistic":
        drawBallistic(ctx, f);
        break;
    case "explosive-small":
        drawExplosiveSmall(ctx, f);
        break;
    case "explosive-heavy":
        drawExplosiveHeavy(ctx, f);
        break;
    case "rocket":
        drawRocket(ctx, f);
        break;
    case "flak":
        drawFlak(ctx, f);
        break;
    case "arc":
        drawArc(ctx, f);
        break;
    default:
        break;
    }
    ctx.restore();
}
