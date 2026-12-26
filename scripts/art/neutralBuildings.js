/**
 * Deterministic Canvas2D generator for neutral capturable tech buildings and
 * civilian structures (GT06 / DS15 / Q48).
 *
 * 18 frames @ 96x96 (`anchor: [0.5, 0.72]`, `team: true`). On `layer === "team"`,
 * draws crisp white capture pennants and roof trim badges so captured tech
 * buildings display owner team colour.
 */

export const NEUTRAL_SIZE = 96;
const CONTOUR = "#141418";

function shadow(ctx, cx, cy, rx, ry) {
    ctx.fillStyle = "rgba(12, 14, 18, 0.42)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy + 3, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function poly(ctx, pts, fill, lw = 1.4) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function damageMarks(ctx, cx, cy) {
    ctx.fillStyle = "rgba(22, 20, 18, 0.78)";
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 6, 8, 0, Math.PI * 2);
    ctx.arc(cx + 12, cy + 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1E1C1A";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 10); ctx.lineTo(cx - 2, cy - 2);
    ctx.moveTo(cx + 6, cy + 1); ctx.lineTo(cx + 18, cy + 9);
    ctx.stroke();
}

function flagMask(ctx, x, y) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, 11, 7);
}

function drawFlagBase(ctx, x, y) {
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x, y + 18); ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = "#B8BDC2";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.fillRect(x, y, 11, 7);
    ctx.strokeRect(x, y, 11, 7);
}

function drawHospital(ctx, frame, isTeam) {
    if (isTeam) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(18, 30, 60, 5);
        flagMask(ctx, 72, 16);
        return;
    }
    const active = frame === 1;
    const damaged = frame === 2;
    shadow(ctx, 48, 74, 35, 11);
    // Concrete pad
    poly(ctx, [[12, 60], [84, 60], [88, 76], [8, 76]], "#6B6C68");
    // Main white/ivory clinic wing
    poly(ctx, [[16, 32], [80, 32], [80, 72], [16, 72]], "#D6D8D4");
    poly(ctx, [[16, 26], [80, 26], [80, 34], [16, 34]], "#AEB4BA");
    // Ambulance bay
    ctx.fillStyle = "#2E3338";
    ctx.fillRect(22, 54, 18, 18);
    // Windows
    ctx.fillStyle = active ? "#7ED0F0" : "#4E6B7D";
    for (const wx of [48, 60, 70]) {
        ctx.fillRect(wx, 42, 6, 8);
        ctx.fillRect(wx, 55, 6, 8);
    }
    // Red medical cross emblem on roof & facade
    ctx.fillStyle = active ? "#FF3B30" : "#C92A2A";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.fillRect(36, 38, 6, 16);
    ctx.fillRect(31, 43, 16, 6);
    // Helipad cross circle on roof edge
    if (active) {
        ctx.fillStyle = "rgba(255, 72, 64, 0.35)";
        ctx.beginPath();
        ctx.arc(39, 46, 11, 0, Math.PI * 2);
        ctx.fill();
    }
    drawFlagBase(ctx, 72, 16);
    if (damaged) damageMarks(ctx, 50, 48);
}

function drawBioLab(ctx, frame, isTeam) {
    if (isTeam) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(20, 62, 56, 6);
        flagMask(ctx, 70, 20);
        return;
    }
    const active = frame === 1;
    const damaged = frame === 2;
    shadow(ctx, 48, 74, 34, 11);
    poly(ctx, [[14, 58], [82, 58], [86, 76], [10, 76]], "#5C6064");
    poly(ctx, [[18, 44], [78, 44], [78, 70], [18, 70]], "#C2C9CE");
    // Bio-containment glass dome
    ctx.fillStyle = active ? "#38EE78" : "#2D9B5A";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(48, 46, 20, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Dome steel ribs
    ctx.strokeStyle = "#3E454C";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(48, 26); ctx.lineTo(48, 46);
    ctx.moveTo(38, 29); ctx.lineTo(35, 46);
    ctx.moveTo(58, 29); ctx.lineTo(61, 46);
    ctx.stroke();
    if (active) {
        ctx.fillStyle = "rgba(130, 255, 178, 0.35)";
        ctx.beginPath();
        ctx.arc(48, 38, 12, 0, Math.PI * 2);
        ctx.fill();
    }
    // Airlock door
    ctx.fillStyle = "#2E353B";
    ctx.fillRect(42, 54, 12, 16);
    ctx.fillStyle = "#E0AC28";
    ctx.fillRect(42, 52, 12, 3);
    drawFlagBase(ctx, 70, 20);
    if (damaged) damageMarks(ctx, 48, 52);
}

function drawOilDerrick(ctx, frame, isTeam) {
    if (isTeam) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(62, 56, 16, 6);
        flagMask(ctx, 72, 20);
        return;
    }
    const tilt = Math.sin((frame / 4) * Math.PI * 2) * 0.24;
    shadow(ctx, 48, 74, 34, 10);
    poly(ctx, [[12, 60], [84, 60], [86, 76], [10, 76]], "#534D46");
    // Oil storage drum on right
    poly(ctx, [[60, 44], [80, 44], [80, 70], [60, 70]], "#474B50");
    ctx.fillStyle = "#D97706";
    ctx.fillRect(60, 56, 20, 4);
    // Steel tripod frame
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(26, 70); ctx.lineTo(38, 34);
    ctx.moveTo(50, 70); ctx.lineTo(38, 34);
    ctx.stroke();
    ctx.strokeStyle = "#8B8F94";
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // Nodding pumpjack walking beam
    ctx.save();
    ctx.translate(38, 34);
    ctx.rotate(tilt);
    poly(ctx, [[-22, -4], [22, -4], [22, 4], [-22, 4]], "#A8882C", 1.2);
    // Horsehead on left end
    poly(ctx, [[-28, -9], [-18, -9], [-18, 9], [-24, 9]], "#30343A", 1.2);
    ctx.restore();
    // Vertical rod descending to wellhead
    ctx.strokeStyle = "#22252A";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(16, 36 + Math.sin(tilt) * -20);
    ctx.lineTo(16, 68);
    ctx.stroke();
    // Dark crude pipe to tank
    ctx.fillStyle = "#2E3236";
    ctx.fillRect(16, 66, 44, 4);
    drawFlagBase(ctx, 72, 20);
}

function drawChurch(ctx, frame, isTeam) {
    if (isTeam) {
        flagMask(ctx, 50, 14);
        return;
    }
    const damaged = frame === 1;
    shadow(ctx, 48, 74, 30, 10);
    poly(ctx, [[16, 62], [80, 62], [82, 76], [14, 76]], "#64625B");
    // Stone nave
    poly(ctx, [[22, 42], [74, 42], [74, 72], [22, 72]], "#9C988E");
    poly(ctx, [[18, 44], [48, 28], [78, 44]], "#5C5852");
    // Tall stone steeple
    poly(ctx, [[34, 16], [48, 16], [48, 72], [34, 72]], "#8F8B82");
    poly(ctx, [[31, 18], [41, 6], [51, 18]], "#4C4A46");
    // Arched door & stained glass
    ctx.fillStyle = "#3E2F24";
    ctx.fillRect(37, 56, 8, 16);
    ctx.fillStyle = "#7D9EC0";
    ctx.fillRect(54, 48, 6, 12);
    ctx.fillRect(64, 48, 6, 12);
    drawFlagBase(ctx, 50, 14);
    if (damaged) damageMarks(ctx, 48, 52);
}

function drawVillageHouse(ctx, frame, isTeam) {
    if (isTeam) {
        flagMask(ctx, 64, 22);
        return;
    }
    const v = frame % 4;
    shadow(ctx, 48, 74, 28, 10);
    const walls = ["#C4B79E", "#B8846E", "#A9B0A4", "#C9BC9C"][v];
    const roofs = ["#7E4B3B", "#505A66", "#6A563E", "#8A443A"][v];
    poly(ctx, [[22, 38], [74, 38], [74, 72], [22, 72]], walls);
    poly(ctx, [[17, 40], [48, 20 + (v % 2) * 4], [79, 40]], roofs);
    ctx.fillStyle = "#47352A";
    ctx.fillRect(42, 54, 10, 18);
    ctx.fillStyle = "#5D7A8A";
    ctx.fillRect(28, 46, 8, 8);
    ctx.fillRect(58, 46, 8, 8);
    if (v === 3) {
        // Side shed extension
        poly(ctx, [[70, 50], [84, 50], [84, 72], [70, 72]], "#8E8474");
    }
    drawFlagBase(ctx, 64, 22);
}

function drawSandbagOutpost(ctx, frame, isTeam) {
    if (isTeam) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(26, 28, 44, 6);
        flagMask(ctx, 70, 18);
        return;
    }
    const damaged = frame === 1;
    shadow(ctx, 48, 74, 32, 11);
    poly(ctx, [[14, 58], [82, 58], [84, 76], [12, 76]], "#6B6456");
    // Watchtower bunker core
    poly(ctx, [[26, 30], [70, 30], [70, 64], [26, 64]], "#7E7A6E");
    poly(ctx, [[24, 26], [72, 26], [72, 34], [24, 34]], "#5C5B54");
    // Firing slit
    ctx.fillStyle = "#1E2024";
    ctx.fillRect(34, 40, 28, 6);
    // Front sandbag ring
    for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#B8A57E" : "#A2906B";
        ctx.strokeStyle = CONTOUR;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(22 + i * 10.5, 66, 6.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    drawFlagBase(ctx, 70, 18);
    if (damaged) damageMarks(ctx, 48, 48);
}

export function drawNeutralBuilding(ctx, info) {
    const { animation, frame = 0, layer = "base", width = NEUTRAL_SIZE, height = NEUTRAL_SIZE } = info;
    const isTeam = layer === "team";
    ctx.clearRect(0, 0, width, height);
    switch (animation) {
    case "hospital":
        drawHospital(ctx, frame, isTeam);
        break;
    case "bio-lab":
        drawBioLab(ctx, frame, isTeam);
        break;
    case "oil-derrick":
        drawOilDerrick(ctx, frame, isTeam);
        break;
    case "church":
        drawChurch(ctx, frame, isTeam);
        break;
    case "village-house":
        drawVillageHouse(ctx, frame, isTeam);
        break;
    case "sandbag-outpost":
        drawSandbagOutpost(ctx, frame, isTeam);
        break;
    default:
        throw new Error(`Unknown neutral-buildings animation: ${animation}`);
    }
}
