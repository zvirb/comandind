/**
 * Deterministic Canvas2D generator for weapon projectiles and trails across
 * the five DS16 families (GV02 / DS16 §1).
 *
 * 18 frames @ 48x48 (`anchor: [0.5, 0.5]`, `facings: 1`, `team: false`):
 * - ballistic-tracer: 3 frames (rifle 8px, mg 10px, light-gun 14px; 3 brass-yellow lines)
 * - explosive-shell: 3 frames (light 7px, main 9px, heavy 13px; dark shell + hot orange tail)
 * - artillery-lob: 2 frames (10px lobbed shell + hot tail & smoke streak)
 * - bomb: 2 frames (finned iron aerial bomb)
 * - rocket-trail: 3 loop frames (light rocket body + orange flame + grey smoke trail)
 * - flak-burst: 3 frames (dark flak dots expanding into pale grey-white puff)
 * - arc-beam: 2 frames (jagged electric blue-white arc bolt & straight beam)
 *
 * Never uses team colour, crystal cyan, or crystal amber (DS16 §1, §7).
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const PROJ_SIZE = 48;
const FIRE_CORE = "#FFE9B0";
const FIRE_MID = "#FF9A3C";
const FIRE_EDGE = "#B8401C";

function drawBallisticTracer(ctx, frame) {
    // Three short brass-yellow lines (DS16 §1)
    const specs = [
        { len: 8, w: 1.5, spread: 3.4 },
        { len: 10, w: 2.0, spread: 4.2 },
        { len: 14, w: 2.6, spread: 5.0 }
    ];
    const s = specs[Math.max(0, Math.min(2, frame | 0))];
    const cx = 24;
    const cy = 24;
    const offsets = [
        { dx: 3, dy: -s.spread },
        { dx: -1, dy: 0 },
        { dx: -4, dy: s.spread }
    ];
    for (const o of offsets) {
        const x0 = cx + o.dx - s.len * 0.5;
        const x1 = cx + o.dx + s.len * 0.5;
        ctx.strokeStyle = "rgba(180, 128, 22, 0.72)";
        ctx.lineWidth = s.w + 1.0;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, cy + o.dy);
        ctx.lineTo(x1, cy + o.dy);
        ctx.stroke();

        ctx.strokeStyle = "#FACC15";
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(x0 + 1, cy + o.dy);
        ctx.lineTo(x1, cy + o.dy);
        ctx.stroke();

        ctx.strokeStyle = "#FEF9C3";
        ctx.lineWidth = Math.max(0.8, s.w * 0.45);
        ctx.beginPath();
        ctx.moveTo(x1 - s.len * 0.35, cy + o.dy);
        ctx.lineTo(x1, cy + o.dy);
        ctx.stroke();
    }
}

function drawShellBody(ctx, cx, cy, len, h, tailLen) {
    // Hot orange tail flame behind dark solid shell
    ctx.fillStyle = FIRE_EDGE;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.4, cy - h * 0.48);
    ctx.quadraticCurveTo(cx - len * 0.4 - tailLen * 0.65, cy, cx - len * 0.4 - tailLen, cy);
    ctx.quadraticCurveTo(cx - len * 0.4 - tailLen * 0.65, cy, cx - len * 0.4, cy + h * 0.48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = FIRE_MID;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.4, cy - h * 0.32);
    ctx.lineTo(cx - len * 0.4 - tailLen * 0.68, cy);
    ctx.lineTo(cx - len * 0.4, cy + h * 0.32);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = FIRE_CORE;
    ctx.beginPath();
    ctx.arc(cx - len * 0.42, cy, h * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Solid dark iron shell nose
    ctx.fillStyle = "#26282C";
    ctx.strokeStyle = "#101114";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.45, cy - h * 0.5);
    ctx.lineTo(cx + len * 0.15, cy - h * 0.5);
    ctx.quadraticCurveTo(cx + len * 0.55, cy, cx + len * 0.15, cy + h * 0.5);
    ctx.lineTo(cx - len * 0.45, cy + h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top metallic specular glint
    ctx.fillStyle = "#94A3B8";
    ctx.fillRect(cx - len * 0.3, cy - h * 0.32, len * 0.42, Math.max(1, h * 0.18));
}

function drawExplosiveShell(ctx, frame) {
    const specs = [
        [7, 3.6, 8],
        [9.5, 5.0, 11],
        [13, 6.8, 14]
    ];
    const [len, h, tail] = specs[Math.max(0, Math.min(2, frame | 0))];
    drawShellBody(ctx, 27, 24, len, h, tail);
}

function drawArtilleryLob(ctx, frame) {
    const tilt = frame === 0 ? -0.35 : 0.32;
    ctx.save();
    ctx.translate(24, 24);
    ctx.rotate(tilt);
    // Faint smoke streak (<= 48% alpha)
    ctx.fillStyle = "rgba(128, 126, 122, 0.44)";
    ctx.beginPath();
    ctx.ellipse(-14, 0, 7.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    drawShellBody(ctx, 4, 0, 10.5, 6.0, 10);
    ctx.restore();
}

function drawBomb(ctx, frame) {
    const tilt = frame === 0 ? 0.52 : 0.88;
    ctx.save();
    ctx.translate(24, 24);
    ctx.rotate(tilt);
    // Tail stabilizer fins
    ctx.fillStyle = "#3E4248";
    ctx.strokeStyle = "#101114";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-12, -5.5); ctx.lineTo(-6, -3); ctx.lineTo(-6, 3); ctx.lineTo(-12, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rounded iron aerial bomb body
    ctx.fillStyle = "#2A2E33";
    ctx.beginPath();
    ctx.ellipse(2, 0, 9.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Painted caution band (no team colour)
    ctx.fillStyle = "#D4A017";
    ctx.fillRect(3.5, -4.4, 2.2, 8.8);
    // Metallic highlight
    ctx.fillStyle = "#8C949E";
    ctx.fillRect(-2, -2.8, 7, 1.4);
    ctx.restore();
}

function drawRocketTrail(ctx, frame) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const phase = (f / 3) * Math.PI * 2;
    // Translucent grey smoke puffs trailing behind rocket (<= 56% alpha per DS16 §5)
    for (let i = 0; i < 4; i++) {
        const px = 17 - i * 4.5 + Math.sin(phase + i * 1.4) * 1.0;
        const py = 24 + Math.cos(phase + i * 1.9) * 1.4;
        const r = 2.6 + i * 1.1;
        ctx.fillStyle = `rgba(148, 152, 156, ${0.52 - i * 0.08})`;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
    }
    // Hot exhaust jet
    const jet = 7.5 + (f === 1 ? 2.8 : f === 2 ? -1.0 : 0);
    ctx.fillStyle = FIRE_EDGE;
    ctx.beginPath();
    ctx.moveTo(21, 21.6); ctx.lineTo(21 - jet, 24); ctx.lineTo(21, 26.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = FIRE_CORE;
    ctx.beginPath();
    ctx.moveTo(21, 22.8); ctx.lineTo(21 - jet * 0.55, 24); ctx.lineTo(21, 25.2);
    ctx.closePath();
    ctx.fill();

    // Light metallic rocket body
    ctx.fillStyle = "#CBD5E1";
    ctx.strokeStyle = "#141418";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(21, 21.8);
    ctx.lineTo(31, 21.8);
    ctx.lineTo(36, 24);
    ctx.lineTo(31, 26.2);
    ctx.lineTo(21, 26.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Red nose band
    ctx.fillStyle = "#C93B2B";
    ctx.fillRect(30, 22.1, 2.2, 3.8);
}

function drawFlakBurst(ctx, frame) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const spread = 5 + f * 4.5;
    // Pale grey-white air puff (<= 55% alpha on later frames)
    if (f >= 1) {
        ctx.fillStyle = f === 1 ? "rgba(226, 232, 240, 0.52)" : "rgba(203, 213, 225, 0.44)";
        ctx.beginPath();
        ctx.arc(24, 24, 6 + f * 4.2, 0, Math.PI * 2);
        ctx.fill();
    }
    // Strings of dark flak dots (DS16 §1)
    const dots = [
        [-spread, -3], [spread * 0.8, -spread * 0.6], [0, spread * 0.7],
        [-spread * 0.6, spread * 0.5], [spread, 2], [0, -spread * 0.8]
    ];
    for (let i = 0; i < dots.length; i++) {
        const [dx, dy] = dots[i];
        ctx.fillStyle = i % 2 === 0 ? "#1E2228" : "#475569";
        ctx.beginPath();
        ctx.arc(24 + dx, 24 + dy, f === 0 ? 2.2 : 1.7, 0, Math.PI * 2);
        ctx.fill();
    }
    if (f === 0) {
        ctx.fillStyle = "#F8FAFC";
        ctx.beginPath();
        ctx.arc(24, 24, 3.2, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawArcBeam(ctx, frame) {
    // End-to-end electric blue-white line (DS16 §1 — NO crystal cyan/amber)
    if (frame === 0) {
        const pts = [[4, 24], [11, 18], [18, 28], [26, 19], [33, 29], [39, 21], [44, 24]];
        ctx.strokeStyle = "rgba(147, 197, 253, 0.55)";
        ctx.lineWidth = 5.0;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        ctx.strokeStyle = "#93C5FD";
        ctx.lineWidth = 2.6;
        ctx.stroke();

        ctx.strokeStyle = "#F8FAFC";
        ctx.lineWidth = 1.2;
        ctx.stroke();
    } else {
        // Straight precision electric beam
        ctx.fillStyle = "rgba(147, 197, 253, 0.48)";
        ctx.fillRect(4, 20, 40, 8);
        ctx.fillStyle = "#93C5FD";
        ctx.fillRect(4, 22, 40, 4);
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(4, 23.2, 40, 1.6);
    }
}

/** Main entry called by `art/shared/fx-projectiles/draw.js`. */
export function drawProjectileEffect(ctx, { animation, frame = 0, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "ballistic-tracer":
        drawBallisticTracer(ctx, frame);
        break;
    case "explosive-shell":
        drawExplosiveShell(ctx, frame);
        break;
    case "artillery-lob":
        drawArtilleryLob(ctx, frame);
        break;
    case "bomb":
        drawBomb(ctx, frame);
        break;
    case "rocket-trail":
        drawRocketTrail(ctx, frame);
        break;
    case "flak-burst":
        drawFlakBurst(ctx, frame);
        break;
    case "arc-beam":
        drawArcBeam(ctx, frame);
        break;
    default:
        break;
    }
}
