/**
 * GV28 part 2 — Cleanup, Monitoring, Nature & Wear sprites (PL05–PL07, PL09).
 * Includes mandatory 3-step deciduous tree decline (`step1` -> `step2` -> `step3`) + `clean`.
 */

import {
    clearBorder2px,
    drawCivilian1950,
    drawHazeAura,
    drawLitRect,
    drawShadow,
    drawSmokePuff,
    drawSuitcase,
    hash,
    phaseOf,
    tOf
} from "./drawHelpers.js";

/** PL09 — 1950s industrial baghouse/scrubber filter unit: clogged soot vs fresh clean filter. */
export function drawFilterUnit(ctx, { animation = "polluted", frame = 0, frames = 4, width = 64, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = animation !== "clean";

    drawShadow(ctx, 32, 54, 23, 6.5, 0.38);

    // Concrete mounting pad
    drawLitRect(ctx, 9, 49, 46, 7, polluted ? "#5C5951" : "#9BA09B", polluted ? "#706D63" : "#B4B9B4", "#393732");

    // Inlet/outlet flange pipes
    drawLitRect(ctx, 7, 32, 8, 9, polluted ? "#4B4740" : "#6F7E86", polluted ? "#605B53" : "#92A4AD", "#2A2723");
    drawLitRect(ctx, 49, 32, 8, 9, polluted ? "#4B4740" : "#6F7E86", polluted ? "#605B53" : "#92A4AD", "#2A2723");

    // Main steel filter casing
    drawLitRect(
        ctx, 14, 15, 36, 35,
        polluted ? "#57524A" : "#6B808A",
        polluted ? "#6F695F" : "#8EA4AE",
        polluted ? "#36332E" : "#44545C",
        "rgba(16, 20, 24, 0.8)"
    );

    // Top inspection hood
    drawLitRect(ctx, 18, 10, 28, 6, polluted ? "#49453E" : "#7D959E", polluted ? "#5F5A51" : "#A2B9C2", "#2B2824");

    // Louver / pleated canvas filter bay
    for (let i = 0; i < 4; i++) {
        const ly = 21 + i * 6.5;
        drawLitRect(
            ctx, 19, ly, 19, 4.2,
            polluted ? "#2B2824" : "#EAE8DE",
            polluted ? "#403C36" : "#FFFFFF",
            polluted ? "#1A1815" : "#C4C6BE"
        );
    }

    // Pressure gauge dial on right face
    ctx.fillStyle = "#1E2226";
    ctx.beginPath();
    ctx.arc(43.5, 29, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#F4F2EC";
    ctx.beginPath();
    ctx.arc(43.5, 29, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = polluted ? "#D94B3D" : "#22A055";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(43.5, 29);
    const needleAng = polluted ? -0.35 + Math.sin(p) * 0.14 : -2.35 + Math.sin(p) * 0.08;
    ctx.lineTo(43.5 + Math.cos(needleAng) * 2.8, 29 + Math.sin(needleAng) * 2.8);
    ctx.stroke();

    // Indicator beacon light
    ctx.fillStyle = polluted ? (Math.sin(p) > 0 ? "#E67E22" : "#B83B2E") : "#2ECC71";
    ctx.beginPath();
    ctx.arc(43.5, 39, 2.2, 0, Math.PI * 2);
    ctx.fill();

    if (polluted) {
        // Soot crust & dark seepage puffs
        for (let i = 0; i < 3; i++) {
            const sp = (t + i * 0.33) % 1;
            drawSmokePuff(ctx, 25 + sp * 10 + Math.sin(p + i) * 1.5, 16 - sp * 11, 3.5 + sp * 4.5, "48, 42, 34", (1 - sp) * 0.44);
        }
        ctx.fillStyle = "rgba(32, 28, 22, 0.42)";
        ctx.fillRect(19, 44, 19, 3.5);
    } else {
        // Faint clean white steam wisp rising smoothly
        for (let i = 0; i < 2; i++) {
            const sp = (t + i * 0.5) % 1;
            drawSmokePuff(ctx, 31 + sp * 5, 10 - sp * 7, 2.5 + sp * 3.0, "230, 240, 248", (1 - sp) * 0.34);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** PL09 — Tall 1950s banded brick chimney: heavy soot plume vs scrubber-fitted white vapour. */
export function drawTallChimney(ctx, { animation = "polluted", frame = 0, frames = 6, width = 64, height = 96 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = animation !== "clean";

    drawShadow(ctx, 26, 86, 17, 5, 0.38);

    // Base plinth
    drawLitRect(ctx, 14, 72, 20, 14, polluted ? "#58534B" : "#9B9890", polluted ? "#6E685E" : "#B6B3AA", "#38352F");

    // Tapered smokestack shaft
    const sg = ctx.createLinearGradient(16, 0, 32, 0);
    if (polluted) {
        sg.addColorStop(0, "#7E6050");
        sg.addColorStop(0.5, "#604A3E");
        sg.addColorStop(1, "#3A2D26");
    } else {
        sg.addColorStop(0, "#D4C6B4");
        sg.addColorStop(0.5, "#B28666");
        sg.addColorStop(1, "#7F5D46");
    }
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(16, 72);
    ctx.lineTo(19.5, 32);
    ctx.lineTo(28.5, 32);
    ctx.lineTo(32, 72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(18, 16, 14, 0.72)";
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Red-and-white aviation warning bands
    const bands = [40, 46, 52];
    bands.forEach((by, i) => {
        const w = 10 + (by - 32) * 0.08;
        ctx.fillStyle = polluted
            ? (i % 2 === 0 ? "#85453A" : "#8F8A7D")
            : (i % 2 === 0 ? "#C9483B" : "#F2EFE6");
        ctx.fillRect(24 - w * 0.5, by, w, 4.2);
    });

    if (polluted) {
        // Soot-blackened crown
        drawLitRect(ctx, 18.5, 29.5, 11, 4.5, "#2F2C27", "#48443C", "#1B1916");
        // Heavy yellow-black coal smoke plume (capped <= 0.58 alpha)
        for (let i = 0; i < 6; i++) {
            const sp = (t + i / 6) % 1;
            const px = 24 + sp * 28 + Math.sin(p + i * 1.1) * 2.2;
            const py = 27 - Math.pow(sp, 0.8) * 19;
            const r = 4.6 + sp * 10.5;
            drawSmokePuff(ctx, px, py, r, i % 2 === 0 ? "58, 50, 32" : "88, 76, 44", (1 - sp * 0.55) * 0.54);
        }
    } else {
        // Stainless scrubber collar ring + crisp crown
        drawLitRect(ctx, 17.5, 28, 13, 6.2, "#8FA4AE", "#C6D7E0", "#556871");
        ctx.fillStyle = "#22A055";
        ctx.fillRect(19, 30.2, 10, 1.5);
        // Light, clean white vapour wisp dissolving quickly
        for (let i = 0; i < 4; i++) {
            const sp = (t + i / 4) % 1;
            const px = 24 + sp * 16 + Math.sin(p + i * 1.4) * 1.4;
            const py = 26 - sp * 15;
            drawSmokePuff(ctx, px, py, 3.0 + sp * 5.2, "234, 244, 250", (1 - sp) * 0.42);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** PL05 — 1950s air-monitoring kiosk post (Stevenson screen, dial, beacon). */
export function drawMeasuringPost(ctx, { animation = "polluted", frame = 0, frames = 4, width = 48, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    drawShadow(ctx, 24, 55, 11, 3.5, 0.34);

    // Cast-iron plinth & pole
    drawLitRect(ctx, 18, 50, 12, 5.5, polluted ? "#534F47" : "#8F948F", polluted ? "#6B665C" : "#B0B5B0", "#32302B");
    drawLitRect(ctx, 22, 26, 4, 24, polluted ? "#45423B" : "#5D6E76", polluted ? "#5B574E" : "#8095A0", "#262420");

    // Louvered Stevenson screen instrument box
    drawLitRect(
        ctx, 13, 18, 22, 16,
        polluted ? "#7C7565" : "#EAE8DE",
        polluted ? "#918977" : "#FFFFFF",
        polluted ? "#575246" : "#C2C3BA"
    );
    ctx.fillStyle = polluted ? "rgba(44, 40, 32, 0.55)" : "rgba(80, 92, 100, 0.35)";
    for (let ly = 21; ly <= 30; ly += 2.8) {
        ctx.fillRect(15.5, ly, 17, 1.1);
    }

    // Sloped cap roof
    ctx.fillStyle = polluted ? "#585349" : "#7D8F98";
    ctx.beginPath();
    ctx.moveTo(10, 18);
    ctx.lineTo(24, 13);
    ctx.lineTo(38, 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(18, 20, 22, 0.72)";
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Small dial face mounted beneath box
    ctx.fillStyle = "#F4F2EC";
    ctx.strokeStyle = "#2A2E32";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(24, 39, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = polluted ? "#D94B3D" : "#22A055";
    ctx.lineWidth = 1.2;
    const ang = polluted ? -0.4 + Math.sin(p) * 0.14 : -2.45 + Math.sin(p) * 0.05;
    ctx.beginPath();
    ctx.moveTo(24, 39);
    ctx.lineTo(24 + Math.cos(ang) * 2.8, 39 + Math.sin(ang) * 2.8);
    ctx.stroke();

    // Beacon mast & pulse lamp
    drawLitRect(ctx, 23, 8, 2, 6, "#4C5458", "#748086", "#2B3033");
    const pulse = 0.65 + 0.35 * Math.sin(p);
    drawHazeAura(ctx, 24, 8.5, 9, 9, polluted ? "232, 92, 54" : "58, 204, 114", polluted ? 0.34 * pulse : 0.24);
    ctx.fillStyle = polluted ? "#E85C36" : "#2ECC71";
    ctx.beginPath();
    ctx.arc(24, 8.5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = polluted ? "#FDE08A" : "#C8F7D8";
    ctx.beginPath();
    ctx.arc(23.3, 7.8, 1.0, 0, Math.PI * 2);
    ctx.fill();

    clearBorder2px(ctx, width, height);
}

/** PL05 — 1950s council/UN inspector with sample case: taking amber alert reading vs green sign-off. */
export function drawInspector(ctx, { animation = "polluted", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    if (polluted) {
        drawHazeAura(ctx, 24, 24, 19, 17, "134, 116, 62", 0.22);
    } else {
        drawHazeAura(ctx, 24, 22, 16, 14, "166, 220, 244", 0.14);
    }

    // Leather sample case resting beside left hand
    drawSuitcase(ctx, 7, 41, 10.5, 7.6, polluted ? "#5D4532" : "#6F4E34", polluted ? "#7A5B42" : "#946A48", "#3B2B1F");
    ctx.fillStyle = polluted ? "#E6A817" : "#2ECC71";
    ctx.fillRect(10.5, 36.2, 3.2, 2.0);

    drawCivilian1950(ctx, 25, 41, {
        scale: 1.18,
        coat: polluted ? "#5A6058" : "#5B6D7A",
        coatHi: polluted ? "#767D73" : "#7F95A5",
        coatLo: polluted ? "#3B403A" : "#3B4852",
        hatStyle: "fedora",
        hat: "#3C464E",
        mask: polluted,
        stoop: polluted ? 0.24 : 0,
        headTilt: polluted ? 0.08 + Math.sin(p) * 0.03 : -0.02,
        leftArm: "case",
        rightArm: "clip"
    });

    // Raised clipboard / meter
    const bx = 32;
    const by = 18 + Math.sin(p) * 0.6;
    drawLitRect(ctx, bx, by, 7.5, 9.5, "#8E6E4A", "#AC875F", "#5F4830");
    ctx.fillStyle = "#F4F2EC";
    ctx.fillRect(bx + 1, by + 1.5, 5.5, 6.8);
    // Bold status check or alert mark
    ctx.fillStyle = polluted ? "#D94B3D" : "#22A055";
    ctx.fillRect(bx + 2, by + 3.0, 3.5, 2.0);
    ctx.fillStyle = "#484E54";
    ctx.fillRect(bx + 2, by + 6.0, 3.2, 0.9);

    clearBorder2px(ctx, width, height);
}

/** PL06 — Woods decline in THREE steps (`step1`, `step2`, `step3`) plus healthy `clean` state! */
export function drawTreesDecline(ctx, { animation = "step3", frame = 0, frames = 2, width = 64, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const sway = Math.sin(p) * 0.85;
    const stage = animation === "clean" ? 0 : animation === "step1" ? 1 : animation === "step2" ? 2 : 3;

    drawShadow(ctx, 32, 54, 24, 5.5, stage === 3 ? 0.24 : 0.36);

    const drawTrunk = (cx, baseY, h, w, lean) => {
        ctx.fillStyle = stage === 3 ? "#433C35" : stage === 2 ? "#54473A" : "#5F4934";
        ctx.strokeStyle = "rgba(18, 16, 14, 0.72)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.65, baseY);
        ctx.lineTo(cx - w * 0.35 + lean, baseY - h);
        ctx.lineTo(cx + w * 0.35 + lean, baseY - h);
        ctx.lineTo(cx + w * 0.65, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bare branches (always drawn underneath, fully exposed at step 2–3)
        ctx.strokeStyle = stage === 3 ? "#3A332D" : "#4E3E30";
        ctx.lineCap = "round";
        ctx.lineWidth = 2.0;
        const bx = cx + lean;
        const by = baseY - h + 4;
        const branches = [
            [-11, -10], [-7, -15], [0, -17], [8, -14], [12, -9]
        ];
        branches.forEach(([dx, dy]) => {
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + dx + sway * 0.4, by + dy);
            ctx.stroke();
        });
        if (stage >= 2) {
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(bx - 6, by - 6);
            ctx.lineTo(bx - 12, by - 14);
            ctx.moveTo(bx + 6, by - 6);
            ctx.lineTo(bx + 12, by - 13);
            ctx.stroke();
        }
    };

    // Twin deciduous trees
    drawTrunk(22, 53, 21, 5.2, -1);
    drawTrunk(42, 54, 24, 6.0, 1);

    const palettes = [
        { lo: "#365B2D", mid: "#4F7D3E", hi: "#7CB056" }, // clean: lush healthy olive-green
        { lo: "#6D5629", mid: "#9B7634", hi: "#C49C49" }, // step1: browning/ochre leaves
        { lo: "#5C4728", mid: "#856733", hi: "#A98A48" }, // step2: thin dry yellow-brown
        null                                               // step3: bare deadened woods
    ];
    const pal = palettes[stage];

    if (pal) {
        const blobs = stage === 0
            ? [
                [21, 27, 11.5], [14, 31, 8.2], [28, 30, 8.5],
                [42, 23, 13.0], [34, 28, 9.2], [50, 27, 9.0], [42, 16, 8.2]
            ]
            : stage === 1
                ? [
                    [21, 27, 10.6], [15, 31, 7.6], [27, 30, 7.8],
                    [42, 23, 12.0], [35, 28, 8.5], [49, 27, 8.4], [42, 17, 7.4]
                ]
                : [
                    [17, 29, 5.4], [25, 25, 4.8], [38, 26, 5.6], [47, 23, 5.2], [42, 18, 4.5]
                ];

        for (const [bx, by, r] of blobs) {
            const g = ctx.createRadialGradient(bx - r * 0.3 + sway, by - r * 0.3, r * 0.1, bx + sway, by, r);
            g.addColorStop(0, pal.hi);
            g.addColorStop(0.55, pal.mid);
            g.addColorStop(1, pal.lo);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(bx + sway, by, r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Fallen leaf/twig litter increases with decline steps
    if (stage >= 1) {
        const count = stage === 1 ? 6 : stage === 2 ? 12 : 16;
        for (let i = 0; i < count; i++) {
            const lx = 8 + hash(i, 41 + stage) * 48;
            const ly = 50 + hash(i, 67 + stage) * 7;
            ctx.fillStyle = stage === 3 ? "#4A3E32" : i % 2 === 0 ? "#8E6B30" : "#6E5228";
            ctx.fillRect(lx, ly, stage === 3 ? 3.0 : 2.1, stage === 3 ? 1.0 : 1.4);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** PL06 — Public square stone figure statue: acid-worn & pitted vs crisp pale limestone. */
export function drawStoneFigure(ctx, { animation = "polluted", frame = 0, frames = 2, width = 48, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    drawShadow(ctx, 24, 55, 13, 3.8, 0.36);

    const base = polluted ? "#7C786C" : "#CFCAC0";
    const hi = polluted ? "#928E80" : "#ECE8DF";
    const lo = polluted ? "#4D4A42" : "#969086";

    // Stepped stone plinth
    drawLitRect(ctx, 13, 49, 22, 6, base, hi, lo);
    drawLitRect(ctx, 16, 37, 16, 12, base, hi, lo);
    // Inscribed plaque line
    ctx.fillStyle = polluted ? "rgba(42, 38, 30, 0.55)" : "rgba(76, 74, 70, 0.48)";
    ctx.fillRect(19, 41, 10, 1.3);
    ctx.fillRect(20, 44, 8, 1.1);

    // Draped classical figure silhouette
    const g = ctx.createLinearGradient(18, 14, 30, 38);
    g.addColorStop(0, hi);
    g.addColorStop(0.55, base);
    g.addColorStop(1, lo);
    ctx.fillStyle = g;
    ctx.strokeStyle = "rgba(26, 26, 24, 0.72)";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(19, 37);
    ctx.lineTo(18, 22);
    ctx.quadraticCurveTo(24, 19, 30, 22);
    ctx.lineTo(29, 37);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.arc(24, 15.5, polluted ? 3.9 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (polluted) {
        // Acid-worn dark soot streaks & pitting specks
        ctx.fillStyle = "rgba(38, 36, 28, 0.55)";
        ctx.fillRect(21.5, 16.5, 1.6, 10);
        ctx.fillRect(25.2, 18.0, 1.9, 13);
        ctx.fillRect(19.0, 24.0, 1.5, 9);
        for (let i = 0; i < 8; i++) {
            ctx.fillStyle = "rgba(36, 34, 28, 0.62)";
            ctx.fillRect(17 + hash(i, 19) * 14, 20 + hash(i, 53) * 26, 1.4, 1.4);
        }
        drawHazeAura(ctx, 24, 28, 16, 22, "120, 108, 60", 0.14 + 0.03 * Math.sin(p));
    } else {
        // Crisp sculpted drapery folds & clean brow/nose cue
        ctx.strokeStyle = "rgba(116, 112, 104, 0.65)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(21, 22);
        ctx.quadraticCurveTo(22.5, 29, 21.5, 36);
        ctx.moveTo(26, 22);
        ctx.quadraticCurveTo(25, 29, 26.5, 36);
        ctx.stroke();
        ctx.fillStyle = "#5D5A52";
        ctx.fillRect(22.4, 14.8, 0.9, 0.9);
        ctx.fillRect(24.7, 14.8, 0.9, 0.9);
        ctx.fillRect(23.7, 15.8, 0.8, 1.8);
    }

    clearBorder2px(ctx, width, height);
}

/** PL07 — Parked 1950s rounded utility sedan: rusted/oxidized vs clean painted enamel & chrome. */
export function drawParkedVehicleRust(ctx, { animation = "polluted", frame = 0, frames = 2, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    drawShadow(ctx, 32, 38, 25, 6, 0.40);

    // Body shell (classic 1950s three-box sedan profile)
    const bodyBase = polluted ? "#6C6054" : "#4E788A";
    const bodyHi = polluted ? "#847566" : "#77A4B8";
    const bodyLo = polluted ? "#453C34" : "#314E5C";

    // Cabin greenhouse
    drawLitRect(ctx, 19, 14, 24, 11, bodyBase, bodyHi, bodyLo, "rgba(16, 20, 24, 0.78)");
    // Windows
    const glass = polluted ? "#58594E" : "#A9D4E8";
    ctx.fillStyle = glass;
    ctx.fillRect(21.5, 16, 9, 6.5);
    ctx.fillRect(32, 16, 8.5, 6.5);
    if (!polluted) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.fillRect(22.5, 16.5, 2.5, 5.5);
        ctx.fillRect(33, 16.5, 2.5, 5.5);
    }

    // Lower hull & rounded fenders
    drawLitRect(ctx, 9, 23, 46, 11, bodyBase, bodyHi, bodyLo, "rgba(16, 20, 24, 0.78)");
    // Chrome bumpers (rusted brown when polluted)
    drawLitRect(ctx, 7, 30, 5, 3.5, polluted ? "#6B432E" : "#CFD8DC", polluted ? "#8C583C" : "#FFFFFF", "#3B312B");
    drawLitRect(ctx, 52, 30, 5, 3.5, polluted ? "#6B432E" : "#CFD8DC", polluted ? "#8C583C" : "#FFFFFF", "#3B312B");

    // Trim strip
    ctx.fillStyle = polluted ? "#5C3D2B" : "#E6ECEF";
    ctx.fillRect(10, 27.5, 44, 1.3);

    // Tyres & hubcaps
    for (const wx of [18, 45]) {
        ctx.fillStyle = "#1E2022";
        ctx.beginPath();
        ctx.arc(wx, 34.5, 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = polluted ? "#6B4A34" : "#D6DCE0";
        ctx.beginPath();
        ctx.arc(wx, 34.5, 2.4, 0, Math.PI * 2);
        ctx.fill();
    }

    if (polluted) {
        // Rust blooms along sills, wheel arches, hood & roof seam
        const rustSpots = [
            [11, 29, 7, 4], [24, 29, 8, 4], [38, 28, 7, 4.5],
            [47, 24, 6, 4], [21, 14.5, 9, 2.8], [32, 23.5, 8, 2.5]
        ];
        rustSpots.forEach(([rx, ry, rw, rh], i) => {
            ctx.fillStyle = i % 2 === 0 ? "#8C4825" : "#6E351B";
            ctx.beginPath();
            ctx.ellipse(rx + rw * 0.5, ry + rh * 0.5, rw * 0.5, rh * 0.5, 0, 0, Math.PI * 2);
            ctx.fill();
        });
        // Dull soot specks
        ctx.fillStyle = "rgba(40, 34, 26, 0.35)";
        ctx.fillRect(12, 23.5, 16, 2.5);
        drawHazeAura(ctx, 32, 28, 24, 14, "120, 102, 54", 0.14 + 0.03 * Math.sin(p));
    } else {
        // Clean headlight glint
        ctx.fillStyle = "#FFF4C4";
        ctx.beginPath();
        ctx.arc(54.2, 26.2, 1.8, 0, Math.PI * 2);
        ctx.fill();
    }

    clearBorder2px(ctx, width, height);
}
