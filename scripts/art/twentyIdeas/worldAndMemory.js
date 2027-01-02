/**
 * GV27 part 2 — WL11 surrender & holding camp, WL14 dam/wave/debris, WL15 wells & oasis,
 * WL16 breakdowns & repair crew, WL17 tide flats, WL20 trophy & small memorial.
 */

import {
    clearBorder2px,
    drawLitRect,
    drawShadow,
    drawSmokePuff,
    drawSoldier1950,
    hash,
    phaseOf,
    tOf
} from "./drawHelpers.js";

/** WL11 — Pair of disarmed soldiers with raised hands and small white surrender cloth. */
export function drawSurrender(ctx, { animation = "idle", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const walk = animation === "walk";
    const s1 = walk ? Math.sin(p) : 0;
    const s2 = walk ? Math.sin(p + Math.PI) : 0;

    drawSoldier1950(ctx, 21, 41, {
        scale: 1.02,
        tunic: "#6C725D",
        tunicHi: "#899077",
        tunicLo: "#464B3C",
        helmet: "#585F4B",
        leftArm: "raise",
        rightArm: "raise",
        stride: s1
    });
    drawSoldier1950(ctx, 41, 42, {
        scale: 1.02,
        tunic: "#7A735E",
        tunicHi: "#978F76",
        tunicLo: "#524D3F",
        helmet: "#615A48",
        capOnly: true,
        leftArm: "raise",
        rightArm: "raise",
        stride: s2,
        holdCloth: true,
        clothWave: Math.sin(p)
    });

    clearBorder2px(ctx, width, height);
}

/** WL11 — Humane 1950s fenced holding camp (closed gate or swung open for swap/release). */
export function drawPowCamp(ctx, { animation = "camp", frame = 0, frames = 4, width = 96, height = 96 } = {}) {
    const p = phaseOf(frame, frames);
    const isOpen = animation === "open";

    // Packed earth compound floor
    ctx.fillStyle = "rgba(108, 92, 68, 0.72)";
    ctx.beginPath();
    ctx.roundRect(10, 22, 76, 56, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(74, 62, 46, 0.45)";
    ctx.fillRect(14, 26, 68, 48);

    // Back fence line & posts
    const drawFenceSpan = (x1, y1, x2, y2) => {
        ctx.strokeStyle = "rgba(38, 42, 46, 0.72)";
        ctx.lineWidth = 0.85;
        for (const dy of [-9, -5, -1]) {
            ctx.beginPath();
            ctx.moveTo(x1, y1 + dy);
            ctx.lineTo(x2, y2 + dy);
            ctx.stroke();
        }
        // Subtle wire coils
        ctx.strokeStyle = "rgba(162, 170, 176, 0.58)";
        ctx.lineWidth = 0.65;
        const len = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(2, Math.floor(len / 8));
        for (let i = 0; i < steps; i++) {
            const t = (i + 0.5) / steps;
            const mx = x1 + (x2 - x1) * t;
            const my = y1 + (y2 - y1) * t - 9;
            ctx.beginPath();
            ctx.ellipse(mx, my, 3.0, 1.8, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
    };

    const posts = [
        [12, 24], [36, 24], [60, 24], [84, 24],
        [12, 50], [84, 50],
        [12, 76], [34, 76], [62, 76], [84, 76]
    ];
    drawFenceSpan(12, 24, 84, 24);
    drawFenceSpan(12, 24, 12, 76);
    drawFenceSpan(84, 24, 84, 76);

    // Canvas ridge tent (left-center)
    drawShadow(ctx, 35, 58, 17, 6, 0.34);
    // Tent side wall
    drawLitRect(ctx, 20, 44, 28, 14, "#A79B7D", "#C4B99B", "#716850");
    // Sloped pitched tent roof
    ctx.fillStyle = "#C7BCA0";
    ctx.strokeStyle = "#3E3B31";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(18, 44);
    ctx.lineTo(34, 30);
    ctx.lineTo(50, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ridge shading
    ctx.fillStyle = "#8C8269";
    ctx.beginPath();
    ctx.moveTo(34, 30);
    ctx.lineTo(50, 44);
    ctx.lineTo(44, 44);
    ctx.closePath();
    ctx.fill();
    // Rolled tent doorway
    ctx.fillStyle = "#2E2B24";
    ctx.fillRect(30, 48, 8, 10);

    // Water jerrycans & wooden supply bench (right side)
    drawShadow(ctx, 66, 56, 12, 5, 0.3);
    drawLitRect(ctx, 56, 48, 16, 5, "#8E6F49", "#AC8A5E", "#59442B");
    drawLitRect(ctx, 58, 53, 2, 5, "#5A442C", "#7B5F3E", "#38291A");
    drawLitRect(ctx, 68, 53, 2, 5, "#5A442C", "#7B5F3E", "#38291A");
    // Olive jerrycans + white water barrel
    drawLitRect(ctx, 64, 38, 6, 8, "#5A6E58", "#7A9276", "#394737");
    drawLitRect(ctx, 72, 36, 7, 10, "#4B7CA3", "#70A4CD", "#2F516C");

    // Warm humane camp lantern glow beside tent door
    const flicker = 0.8 + 0.2 * (frame % 2 === 0 ? Math.sin(p + 0.6) : -0.5);
    const lg = ctx.createRadialGradient(48, 52, 1, 48, 52, 12);
    lg.addColorStop(0, `rgba(253, 224, 71, ${0.58 * flicker})`);
    lg.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(48, 52, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FEF08A";
    ctx.fillRect(47, 50.5, 2.2, 3.0);

    // Front fence leaving gate gap [34..62]
    drawFenceSpan(12, 76, 34, 76);
    drawFenceSpan(62, 76, 84, 76);

    // Hinged timber gate bar (closed or swung wide open!)
    if (isOpen) {
        ctx.save();
        ctx.translate(34, 76);
        ctx.rotate(-0.95);
        drawLitRect(ctx, 0, -9, 25, 3, "#8A6D48", "#AD8C61", "#513E27");
        drawLitRect(ctx, 0, -4, 25, 2.5, "#785E3D", "#9B7B52", "#473722");
        ctx.restore();
    } else {
        drawLitRect(ctx, 34, 67, 28, 3, "#8A6D48", "#AD8C61", "#513E27");
        drawLitRect(ctx, 34, 72, 28, 2.5, "#785E3D", "#9B7B52", "#473722");
    }

    // Timber corner posts drawn cleanly on top
    for (const [px, py] of posts) {
        drawLitRect(ctx, px - 1.8, py - 12, 3.6, 13, "#6D5436", "#8F714B", "#3C2D1C");
    }

    clearBorder2px(ctx, width, height);
}

/** WL14 — 1950s concrete arched dam: whole, cracked, broken. */
export function drawDam(ctx, { animation = "whole", frame = 0, frames = 4, width = 96, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);

    // Deep reservoir water behind dam crest
    const res = ctx.createLinearGradient(0, 6, 0, 22);
    res.addColorStop(0, "#1D4663");
    res.addColorStop(1, "#2D6484");
    ctx.fillStyle = res;
    ctx.fillRect(6, 7, 84, 15);
    ctx.strokeStyle = "rgba(186, 230, 253, 0.35)";
    ctx.lineWidth = 1.0;
    for (let i = 0; i < 4; i++) {
        const wy = 11 + i * 2.8;
        const wx = 12 + ((i * 21 + frame * 5) % 62);
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 12, wy);
        ctx.stroke();
    }

    // Valley rocky banks left & right
    ctx.fillStyle = "#5D5A4E";
    ctx.beginPath();
    ctx.moveTo(3, 6);
    ctx.lineTo(18, 6);
    ctx.lineTo(14, 58);
    ctx.lineTo(3, 58);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(78, 6);
    ctx.lineTo(93, 6);
    ctx.lineTo(93, 58);
    ctx.lineTo(82, 58);
    ctx.closePath();
    ctx.fill();

    // Downstream spillway pool
    ctx.fillStyle = "#224B66";
    ctx.fillRect(12, 46, 72, 14);

    // Stepped concrete dam wall
    const drawConcreteSpan = (x, w) => {
        drawLitRect(ctx, x, 17, w, 30, "#8B908C", "#B4B9B3", "#525754");
        // Crest parapet roadway
        drawLitRect(ctx, x, 14, w, 4.5, "#A8ADA7", "#CFD3CD", "#6C716D");
    };

    if (animation === "broken") {
        // Left & right surviving concrete shoulders with jagged breach gap [36..60]
        drawConcreteSpan(12, 24);
        drawConcreteSpan(60, 24);
        // Jagged broken concrete edges
        ctx.fillStyle = "#484C49";
        ctx.beginPath();
        ctx.moveTo(35, 16); ctx.lineTo(39, 25); ctx.lineTo(34, 34); ctx.lineTo(38, 46); ctx.lineTo(32, 46); ctx.lineTo(32, 16);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(61, 16); ctx.lineTo(57, 26); ctx.lineTo(62, 36); ctx.lineTo(58, 46); ctx.lineTo(64, 46); ctx.lineTo(64, 16);
        ctx.closePath();
        ctx.fill();

        // Roaring foaming breach torrent pouring through gap
        const tor = ctx.createLinearGradient(36, 16, 60, 56);
        tor.addColorStop(0, "#38BDF8");
        tor.addColorStop(0.5, "#7DD3FC");
        tor.addColorStop(1, "#E0F2FE");
        ctx.fillStyle = tor;
        ctx.beginPath();
        ctx.moveTo(36, 15);
        ctx.lineTo(60, 15);
        ctx.lineTo(67 + Math.sin(p) * 2, 56);
        ctx.lineTo(29 + Math.cos(p) * 2, 56);
        ctx.closePath();
        ctx.fill();

        // Churning white foam streaks & billowing spray
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 2.0;
        for (let i = 0; i < 5; i++) {
            const fp = (t + i * 0.2) % 1;
            const fx = 38 + i * 4.8 + Math.sin(p + i) * 1.6;
            const fy = 18 + fp * 32;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx, fy + 8);
            ctx.stroke();
        }
        for (let i = 0; i < 6; i++) {
            drawSmokePuff(ctx, 32 + i * 6.5, 48 + Math.sin(p + i * 1.4) * 2.5, 5.5 + (i % 2) * 2.5, "236, 248, 255", 0.72);
        }
    } else {
        drawConcreteSpan(12, 72);
        // Vertical concrete buttress piers
        for (const px of [24, 38, 52, 66]) {
            drawLitRect(ctx, px, 18, 5, 29, "#787E7A", "#9FA5A0", "#454A47");
        }
        // Gentle spillway trickle on whole dam
        ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
        for (let i = 0; i < 2; i++) {
            const fx = 43.5 + i * 10;
            ctx.fillRect(fx, 21 + ((frame * 3) % 4), 4, 26);
        }
        ctx.fillStyle = "rgba(240, 249, 255, 0.65)";
        ctx.beginPath();
        ctx.ellipse(48, 49, 17 + Math.sin(p) * 2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();

        if (animation === "cracked") {
            // Deep structural fractures + pressurized spouting jets
            ctx.strokeStyle = "#1E2428";
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(46, 15); ctx.lineTo(43, 24); ctx.lineTo(49, 31); ctx.lineTo(45, 42); ctx.lineTo(48, 47);
            ctx.moveTo(56, 19); ctx.lineTo(54, 28); ctx.lineTo(58, 36);
            ctx.stroke();

            // White-cyan high-pressure leaks spurting outward
            for (const [lx, ly, len] of [[44, 24, 10], [49, 31, 13], [55, 28, 9]]) {
                ctx.strokeStyle = "rgba(224, 242, 254, 0.9)";
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.moveTo(lx, ly);
                ctx.quadraticCurveTo(lx + Math.sin(p + ly) * 2, ly + len * 0.55, lx + (lx < 50 ? -4 : 4), ly + len + 4);
                ctx.stroke();
            }
            // Extra falling chunks / foam at base
            drawSmokePuff(ctx, 47, 49, 7, "228, 246, 255", 0.62);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** WL14 — Rolling foaming breach flood wave. */
export function drawDamWave(ctx, { frame = 0, frames = 6, width = 96, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const waveShift = Math.sin(p) * 3.0;

    // Deep slate surge body
    const bg = ctx.createLinearGradient(0, 14, 0, 56);
    bg.addColorStop(0, "#38BDF8");
    bg.addColorStop(0.32, "#1E5F83");
    bg.addColorStop(1, "#12344A");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(6, 48);
    ctx.quadraticCurveTo(22, 16 + waveShift, 48, 18 - waveShift * 0.6);
    ctx.quadraticCurveTo(72, 16 + waveShift * 0.8, 90, 46);
    ctx.quadraticCurveTo(68, 57, 48, 56);
    ctx.quadraticCurveTo(24, 57, 6, 48);
    ctx.closePath();
    ctx.fill();

    // Thick curling white foam crest
    for (let i = 0; i < 10; i++) {
        const fx = 13 + i * 7.8;
        const fy = 22 + Math.abs(i - 4.5) * 2.1 + Math.sin(p * 2 + i * 1.1) * 2.4;
        const fr = 4.6 + (hash(i, 61) * 3.5);
        ctx.fillStyle = "rgba(240, 249, 255, 0.90)";
        ctx.beginPath();
        ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        ctx.fill();
    }
    // Lower churning wake lines
    ctx.strokeStyle = "rgba(186, 230, 253, 0.62)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
        const y = 37 + i * 4.5;
        ctx.beginPath();
        ctx.moveTo(14 + Math.sin(p + i) * 3, y);
        ctx.quadraticCurveTo(48, y + Math.cos(p + i * 1.3) * 3, 82 + Math.sin(p + i) * 2, y);
        ctx.stroke();
    }
    // Spray droplets
    ctx.fillStyle = "#F0F9FF";
    for (let i = 0; i < 6; i++) {
        const sx = 18 + i * 12 + Math.sin(p + i * 2) * 3;
        const sy = 11 + Math.abs(Math.cos(p * 2 + i)) * 8;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
        ctx.fill();
    }

    clearBorder2px(ctx, width, height);
}

/** WL14 — Floating logs, splintered planks, and oil drum bobbing in floodwater. */
export function drawDamDebris(ctx, { frame = 0, frames = 6, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);

    // Subtle white water ripples around pieces
    ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(24, 28 + Math.sin(p) * 1.5, 16, 4.2, 0.2, 0, Math.PI * 2);
    ctx.ellipse(44, 22 + Math.cos(p) * 1.4, 12, 3.8, -0.15, 0, Math.PI * 2);
    ctx.stroke();

    // Floating timber log
    ctx.save();
    ctx.translate(22, 27 + Math.sin(p) * 1.6);
    ctx.rotate(0.22 + Math.sin(p) * 0.06);
    drawLitRect(ctx, -14, -3.5, 28, 7, "#6E4F33", "#916C48", "#3F2B1A");
    ctx.fillStyle = "#B8956A";
    ctx.beginPath();
    ctx.ellipse(14, 0, 1.8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Broken plank crossing water
    ctx.save();
    ctx.translate(31, 17 + Math.cos(p + 1) * 1.5);
    ctx.rotate(-0.4 + Math.cos(p) * 0.05);
    drawLitRect(ctx, -10, -2, 20, 4, "#A38258", "#C2A174", "#664F34");
    ctx.restore();

    // Bobbing rusted fuel drum
    ctx.save();
    ctx.translate(45, 24 + Math.sin(p + 2.2) * 1.8);
    ctx.rotate(-0.18 + Math.sin(p + 1) * 0.07);
    drawLitRect(ctx, -5, -7, 10, 14, "#3F6987", "#6294B5", "#244054");
    ctx.fillStyle = "#B45309";
    ctx.fillRect(-4.6, -1.5, 9.2, 3.2);
    ctx.restore();

    clearBorder2px(ctx, width, height);
}

/** WL15 — Stone windlass well or 1950s cast-iron hand pump. */
export function drawWell(ctx, { animation = "stone-windlass", frame = 0, frames = 4, width = 64, height = 64 } = {}) {
    const p = phaseOf(frame, frames);

    if (animation === "hand-pump") {
        // Paved circular brick apron
        drawShadow(ctx, 32, 48, 22, 7.5, 0.32);
        ctx.fillStyle = "#8C7D68";
        ctx.beginPath();
        ctx.ellipse(32, 46, 20, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#A4957D";
        ctx.beginPath();
        ctx.ellipse(31, 45, 17, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Galvanized watering trough catching stream
        drawLitRect(ctx, 32, 41, 18, 7, "#6E7B85", "#9AA8B3", "#404950");
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(33.5, 42.2, 15, 2.8);

        // Cast-iron pump column & spout
        drawLitRect(ctx, 21, 20, 7, 26, "#4A5956", "#6B807C", "#2B3432");
        drawLitRect(ctx, 18, 43, 13, 4, "#3C4846", "#5D6E6B", "#222928");
        drawLitRect(ctx, 27, 27, 10, 3.6, "#4A5956", "#708580", "#2A3331");

        // Animated pumping handle lever
        ctx.save();
        ctx.translate(22, 23);
        ctx.rotate(-0.32 + Math.sin(p) * 0.42);
        drawLitRect(ctx, -14, -1.6, 15, 3.2, "#596865", "#7F928E", "#2C3533");
        ctx.restore();

        // Clear blue water stream arcing into trough
        ctx.strokeStyle = "#7DD3FC";
        ctx.lineWidth = 2.0 + Math.abs(Math.sin(p)) * 0.9;
        ctx.beginPath();
        ctx.moveTo(36, 30.5);
        ctx.quadraticCurveTo(40, 34, 41, 42.5);
        ctx.stroke();
    } else {
        // Stone circular windlass well with timber A-frame roof
        drawShadow(ctx, 32, 48, 19, 6.8, 0.34);
        // Stone drum wall
        drawLitRect(ctx, 16, 36, 32, 13, "#8C8B84", "#B2B1A8", "#595852");
        // Masonry lines
        ctx.strokeStyle = "rgba(48, 48, 42, 0.45)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(16, 42.5); ctx.lineTo(48, 42.5);
        ctx.moveTo(26, 36); ctx.lineTo(26, 42.5);
        ctx.moveTo(38, 36); ctx.lineTo(38, 42.5);
        ctx.moveTo(32, 42.5); ctx.lineTo(32, 49);
        ctx.stroke();

        // Cool blue water inside stone rim
        ctx.fillStyle = "#8D8B82";
        ctx.beginPath();
        ctx.ellipse(32, 36, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2A6C91";
        ctx.beginPath();
        ctx.ellipse(32, 36, 12.2, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Timber uprights
        drawLitRect(ctx, 17, 17, 3.6, 20, "#6E5233", "#916E48", "#42301C");
        drawLitRect(ctx, 43.4, 17, 3.6, 20, "#6E5233", "#916E48", "#42301C");

        // Windlass bar, rope & bobbing wooden bucket
        drawLitRect(ctx, 18, 23, 28, 3, "#856440", "#A9845B", "#4B3721");
        const bucketY = 29 + Math.sin(p) * 3.8;
        ctx.strokeStyle = "#CBB58A";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(32, 24.5);
        ctx.lineTo(32, bucketY);
        ctx.stroke();
        drawLitRect(ctx, 28.5, bucketY, 7, 6.2, "#87633F", "#AC8358", "#4C3620");

        // Sloped tiled timber roof
        ctx.fillStyle = "#6F4E32";
        ctx.strokeStyle = "#2D1E12";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(11, 20);
        ctx.lineTo(32, 7);
        ctx.lineTo(53, 20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Upper-left roof highlight slope
        ctx.fillStyle = "#916945";
        ctx.beginPath();
        ctx.moveTo(12, 19.5);
        ctx.lineTo(32, 8);
        ctx.lineTo(32, 19.5);
        ctx.closePath();
        ctx.fill();
    }

    clearBorder2px(ctx, width, height);
}

/** WL15 — Desert oasis spring pool with reeds, stone kerb and swaying date palms. */
export function drawOasis(ctx, { frame = 0, frames = 6, width = 96, height = 64 } = {}) {
    const p = phaseOf(frame, frames);

    // Warm damp sand apron rim
    ctx.fillStyle = "rgba(196, 166, 114, 0.85)";
    ctx.beginPath();
    ctx.ellipse(48, 42, 39, 15.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cool turquoise oasis spring pool
    const pg = ctx.createRadialGradient(44, 40, 4, 48, 42, 32);
    pg.addColorStop(0, "#38BDF8");
    pg.addColorStop(0.58, "#0E7490");
    pg.addColorStop(1, "#164E63");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(48, 42, 30, 10.5, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit ripples
    ctx.strokeStyle = "rgba(224, 242, 254, 0.60)";
    ctx.lineWidth = 1.0;
    for (let i = 0; i < 3; i++) {
        const rx = 34 + i * 13 + Math.sin(p + i * 1.9) * 2.5;
        const ry = 40 + (i % 2) * 3.5;
        ctx.beginPath();
        ctx.moveTo(rx - 5, ry);
        ctx.lineTo(rx + 5, ry);
        ctx.stroke();
    }

    // Tufted reeds along pool bank
    ctx.strokeStyle = "#4F7739";
    ctx.lineWidth = 1.3;
    for (const [rx, ry] of [[24, 45], [27, 47], [68, 46], [71, 43]]) {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + Math.sin(p) * 1.2, ry - 7);
        ctx.stroke();
    }

    // Three curved date palms swaying gently
    const drawPalm = (bx, by, topX, topY, scale = 1, seed = 0) => {
        const swayX = Math.sin(p + seed) * 2.0;
        drawShadow(ctx, bx + 5, by + 1, 9 * scale, 2.8 * scale, 0.28);
        // Curved ringed trunk
        ctx.strokeStyle = "#4E3A24";
        ctx.lineWidth = 4.6 * scale;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo((bx + topX) * 0.5 - 3, (by + topY) * 0.5, topX + swayX, topY);
        ctx.stroke();
        ctx.strokeStyle = "#8C6B45";
        ctx.lineWidth = 2.8 * scale;
        ctx.stroke();

        // Drooping fronds
        const fx = topX + swayX;
        const angles = [-2.6, -2.0, -1.2, -0.4, 0.25, 0.9, 2.3];
        angles.forEach((a, i) => {
            const len = (14 + (i % 2) * 3.5) * scale;
            const ex = fx + Math.cos(a) * len;
            const ey = topY + Math.sin(a) * len * 0.55 + 4.5 * scale;
            ctx.strokeStyle = i < 3 ? "#7BA04F" : "#3E6129";
            ctx.lineWidth = 2.6 * scale;
            ctx.beginPath();
            ctx.moveTo(fx, topY);
            ctx.quadraticCurveTo((fx + ex) * 0.5, topY - 4.5 * scale, ex, ey);
            ctx.stroke();
        });
    };

    drawPalm(22, 40, 17, 19, 0.95, 0.0);
    drawPalm(72, 38, 76, 15, 1.05, 1.4);
    drawPalm(62, 34, 61, 21, 0.72, 2.6);

    clearBorder2px(ctx, width, height);
}

/** WL16 — Breakdown markers: radiator steam plume, flat tyre, thrown tank track. */
export function drawBreakdown(ctx, { animation = "steam", frame = 0, frames = 6, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);

    if (animation === "flat-tyre") {
        drawShadow(ctx, 32, 38, 17, 4.5, 0.36);
        // Deflated squashed military tyre bulging at the bottom
        ctx.fillStyle = "#1E2226";
        ctx.strokeStyle = "#0F1114";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(18, 30);
        ctx.quadraticCurveTo(18, 14, 32, 14);
        ctx.quadraticCurveTo(46, 14, 46, 30);
        ctx.quadraticCurveTo(49, 36, 44, 38);
        ctx.lineTo(20, 38);
        ctx.quadraticCurveTo(15, 36, 18, 30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Steel hub rim resting low inside collapsed rubber
        ctx.fillStyle = "#626C56";
        ctx.beginPath();
        ctx.ellipse(32, 29.5, 8.2, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#3E4537";
        ctx.beginPath();
        ctx.ellipse(32, 29.5, 3.6, 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
        // Lug nuts beside ground
        ctx.fillStyle = "#CBD5DF";
        ctx.beginPath();
        ctx.arc(14, 37, 1.3, 0, Math.PI * 2);
        ctx.arc(50, 37.5, 1.2, 0, Math.PI * 2);
        ctx.fill();
        // Subtle escaping-air dust wisp
        drawSmokePuff(ctx, 43 + (frame % 2) * 3.5, 35 - (frame % 2) * 2.5, 3.0 + (frame % 2) * 1.4, "222, 214, 198", frame % 2 === 0 ? 0.36 : 0.2);
    } else if (animation === "thrown-track") {
        drawShadow(ctx, 32, 38, 24, 5.2, 0.36);
        // Snaking unspooled caterpillar steel track belt
        ctx.strokeStyle = "#1E2022";
        ctx.lineWidth = 6.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(10, 35);
        ctx.quadraticCurveTo(22, 38, 32, 33);
        ctx.quadraticCurveTo(43, 28, 54, 35);
        ctx.stroke();
        // Individual grouser track plates
        ctx.strokeStyle = "#7D858C";
        ctx.lineWidth = 2.0;
        for (let i = 0; i <= 10; i++) {
            const u = i / 10;
            const tx = 10 + u * 44;
            const ty = 35 + Math.sin(u * Math.PI * 2) * 2.8;
            ctx.beginPath();
            ctx.moveTo(tx - 1, ty - 3.2);
            ctx.lineTo(tx + 1, ty + 3.2);
            ctx.stroke();
        }
        // Mud-spattered road wheel & sprocket resting beside track
        ctx.fillStyle = "#5B6450";
        ctx.strokeStyle = "#1D211C";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(24, 24, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#3D4437";
        ctx.beginPath();
        ctx.arc(24, 24, 4.2, 0, Math.PI * 2);
        ctx.fill();
        // Small loose pin + subtle mud/dust settling puff
        ctx.fillStyle = "#9BA4AC";
        ctx.fillRect(42, 23, 6, 2.2);
        drawSmokePuff(ctx, 18 + (frame % 2) * 2.5, 29 - (frame % 2) * 1.5, 2.8 + (frame % 2) * 1.2, "186, 174, 152", frame % 2 === 0 ? 0.34 : 0.16);
    } else {
        // Radiator steam plume (soft clean white-grey, distinct from soot smog)
        drawLitRect(ctx, 21, 35, 22, 7, "#4D5549", "#697463", "#2E332B");
        ctx.fillStyle = "#202428";
        for (let i = 0; i < 5; i++) {
            ctx.fillRect(24 + i * 3.4, 36.2, 2.0, 4.5);
        }
        for (let i = 0; i < 6; i++) {
            const sp = (t + i * 0.17) % 1;
            const sx = 32 + Math.sin(p + i * 1.4) * (2.5 + sp * 7.5);
            const sy = 33 - sp * 27;
            const sr = 4.2 + sp * 7.4;
            drawSmokePuff(ctx, sx, sy, sr, "240, 245, 248", (1 - sp) * 0.64);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** WL16 — Two-man 1950s field repair crew at work with wrench, jack & toolbox. */
export function drawRepairCrew(ctx, { frame = 0, frames = 6, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const hit = Math.sin(p);

    // Open olive steel toolbox & small tripod jack
    drawShadow(ctx, 32, 40, 22, 4.2, 0.34);
    drawLitRect(ctx, 27, 34, 11, 6, "#8F3B2E", "#B54E3E", "#5A241B");
    ctx.fillStyle = "#CBD5DF";
    ctx.fillRect(30, 32.5, 5, 1.5);

    // Standing mechanic swinging wrench/hammer
    drawSoldier1950(ctx, 20, 40, {
        scale: 1.0,
        tunic: "#7A7156",
        tunicHi: "#9B9170",
        tunicLo: "#524C39",
        helmet: "#3B4249",
        capOnly: true,
        leftArm: "reach-r",
        rightArm: "wrench",
        clothWave: hit
    });

    // Crouching mechanic prying at axle/track
    drawSoldier1950(ctx, 43, 41, {
        scale: 1.0,
        tunic: "#6C725D",
        tunicHi: "#899077",
        tunicLo: "#464B3C",
        helmet: "#3B4249",
        capOnly: true,
        leftArm: "pry",
        rightArm: "idle",
        crouch: true,
        clothWave: -hit
    });

    // Tiny bright metallic clink spark on downswing
    if (hit > 0.55) {
        ctx.strokeStyle = "#FEF08A";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(29, 27); ctx.lineTo(32, 24);
        ctx.moveTo(29, 27); ctx.lineTo(33, 27.5);
        ctx.moveTo(29, 27); ctx.lineTo(27, 23.5);
        ctx.stroke();
    }

    clearBorder2px(ctx, width, height);
}

/** WL17 — Coastal tide flats: high-ebb, mid-wet, low-dry. */
export function drawTideFlats(ctx, { animation = "mid-wet", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);

    // Exposed sandy mudflat base
    const base = animation === "low-dry" ? "#A99B7C" : animation === "mid-wet" ? "#7D7560" : "#6A685A";
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.roundRect(4, 4, 56, 40, 6);
    ctx.fill();

    // Ribbed sand/mud ripple lines
    ctx.strokeStyle = animation === "low-dry" ? "rgba(122, 108, 82, 0.45)" : "rgba(44, 46, 38, 0.45)";
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 6; i++) {
        const y = 9 + i * 5.8;
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.quadraticCurveTo(32, y + (i % 2 ? 2.0 : -1.5), 56, y);
        ctx.stroke();
    }

    if (animation === "high-ebb") {
        // Receding translucent seawater tongue with white lace foam edge
        const edgeX = 36 + Math.sin(p) * 3.5;
        const wg = ctx.createLinearGradient(4, 0, edgeX, 0);
        wg.addColorStop(0, "rgba(25, 72, 98, 0.88)");
        wg.addColorStop(0.75, "rgba(48, 118, 146, 0.65)");
        wg.addColorStop(1, "rgba(186, 230, 253, 0.25)");
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(4, 4);
        ctx.lineTo(edgeX, 4);
        ctx.quadraticCurveTo(edgeX + 5, 16, edgeX - 3, 25);
        ctx.quadraticCurveTo(edgeX + 4, 35, edgeX - 2, 44);
        ctx.lineTo(4, 44);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "rgba(240, 249, 255, 0.85)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(edgeX, 5);
        ctx.quadraticCurveTo(edgeX + 5, 16, edgeX - 3, 25);
        ctx.quadraticCurveTo(edgeX + 4, 35, edgeX - 2, 43);
        ctx.stroke();
    } else if (animation === "mid-wet") {
        // Braided reflective tidal runnels across damp flats
        ctx.strokeStyle = "rgba(125, 186, 214, 0.72)";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(8, 14);
        ctx.quadraticCurveTo(26, 22 + Math.sin(p) * 1.5, 55, 17);
        ctx.moveTo(10, 31);
        ctx.quadraticCurveTo(32, 26 - Math.sin(p) * 1.2, 54, 35);
        ctx.stroke();
        // Wet sheen highlights
        ctx.fillStyle = "rgba(218, 238, 248, 0.35)";
        ctx.beginPath();
        ctx.ellipse(22, 19, 6, 1.8, 0.2, 0, Math.PI * 2);
        ctx.ellipse(42, 31, 7, 2.0, -0.1, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Low-dry: small shallow tide pool, gentle shimmer, seaweed strands & wooden tide stake
        ctx.fillStyle = "rgba(58, 128, 158, 0.72)";
        ctx.beginPath();
        ctx.ellipse(22, 27, 9, 4.2, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(224, 242, 254, 0.65)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(22 + Math.sin(p) * 1.4, 27, 3.6 + Math.cos(p) * 1.2, 1.4, -0.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#4A5D36";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(35, 18); ctx.quadraticCurveTo(39, 22, 43, 19);
        ctx.moveTo(41, 34); ctx.quadraticCurveTo(46, 36, 50, 32);
        ctx.stroke();
        // Wooden tide marker stake with water band
        drawLitRect(ctx, 47, 13, 3.2, 16, "#7A5D3A", "#9E7C52", "#463520");
        ctx.fillStyle = "#E7E2D2";
        ctx.fillRect(47.2, 15, 2.8, 3);
        ctx.fillStyle = "#B91C1C";
        ctx.fillRect(47.2, 18, 2.8, 2.2);
    }

    clearBorder2px(ctx, width, height);
}

/** WL20 — Modest 1950s trophy: regiment pennant or brass campaign shield plaque. */
export function drawTrophy(ctx, { animation = "pennant", frame = 0, frames = 4, width = 48, height = 64 } = {}) {
    const p = phaseOf(frame, frames);

    if (animation === "plaque") {
        drawShadow(ctx, 24, 52, 12, 3.4, 0.34);
        // Wooden plinth stand
        drawLitRect(ctx, 13, 44, 22, 8, "#6E4F33", "#916C48", "#3F2B1A");
        // Brass campaign shield/cup
        ctx.fillStyle = "#2E2519";
        ctx.beginPath();
        ctx.moveTo(15, 18);
        ctx.lineTo(33, 18);
        ctx.lineTo(33, 33);
        ctx.quadraticCurveTo(24, 44, 15, 33);
        ctx.closePath();
        ctx.fill();

        const mg = ctx.createLinearGradient(16, 18, 32, 40);
        mg.addColorStop(0, "#FDE68A");
        mg.addColorStop(0.5, "#D9A441");
        mg.addColorStop(1, "#8A621A");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.moveTo(17, 20);
        ctx.lineTo(31, 20);
        ctx.lineTo(31, 32);
        ctx.quadraticCurveTo(24, 41, 17, 32);
        ctx.closePath();
        ctx.fill();
        // Engraved star emblem
        ctx.fillStyle = "#FFF7CC";
        ctx.beginPath();
        ctx.arc(24, 27, 2.6, 0, Math.PI * 2);
        ctx.fill();
        // Subtle glint animation
        if (frame % 2 === 1) {
            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(28, 19); ctx.lineTo(32, 23);
            ctx.moveTo(30, 18); ctx.lineTo(30, 24);
            ctx.stroke();
        }
    } else {
        drawShadow(ctx, 21, 55, 11, 3.2, 0.34);
        // Stone socket base & brass finial pole
        drawLitRect(ctx, 13, 49, 10, 6, "#8C8B84", "#B2B1A8", "#595852");
        drawLitRect(ctx, 16.6, 11, 2.8, 39, "#6B747C", "#A4B0BA", "#3B4248");
        ctx.fillStyle = "#E5B94C";
        ctx.beginPath();
        ctx.arc(18, 10, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Fluttering triangular regiment pennant
        const flutter = Math.sin(p) * 2.6;
        ctx.fillStyle = "#1E2228";
        ctx.beginPath();
        ctx.moveTo(19, 13);
        ctx.quadraticCurveTo(29, 15 + flutter * 0.6, 40, 20 + flutter);
        ctx.quadraticCurveTo(29, 25 + flutter * 0.5, 19, 28);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#2E6D91";
        ctx.beginPath();
        ctx.moveTo(19.5, 14);
        ctx.quadraticCurveTo(28.5, 16 + flutter * 0.6, 38.5, 20 + flutter);
        ctx.quadraticCurveTo(28.5, 24 + flutter * 0.5, 19.5, 27);
        ctx.closePath();
        ctx.fill();

        // Gold border trim & laurel dot
        ctx.strokeStyle = "#E5B94C";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(19.5, 15.5);
        ctx.lineTo(35.5, 20 + flutter * 0.85);
        ctx.lineTo(19.5, 25.5);
        ctx.stroke();
    }

    clearBorder2px(ctx, width, height);
}

/** WL20 — Dignified small 1950s stone memorial cairn with laurel wreath & lantern. */
export function drawMemorial(ctx, { frame = 0, frames = 4, width = 48, height = 64 } = {}) {
    const p = phaseOf(frame, frames);

    drawShadow(ctx, 24, 54, 15, 4.2, 0.34);
    // Mossy stone turf plinth
    ctx.fillStyle = "#52663D";
    ctx.beginPath();
    ctx.ellipse(24, 53, 14, 4.0, 0, 0, Math.PI * 2);
    ctx.fill();
    drawLitRect(ctx, 13, 47, 22, 6, "#85847D", "#ABA9A0", "#55544F");

    // Tapered limestone memorial pillar
    ctx.fillStyle = "#2B2D2A";
    ctx.beginPath();
    ctx.moveTo(16, 47);
    ctx.lineTo(19, 17);
    ctx.lineTo(24, 12);
    ctx.lineTo(29, 17);
    ctx.lineTo(32, 47);
    ctx.closePath();
    ctx.fill();

    const sg = ctx.createLinearGradient(16, 12, 32, 47);
    sg.addColorStop(0, "#D3D1C8");
    sg.addColorStop(0.55, "#A5A39A");
    sg.addColorStop(1, "#6C6B64");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(17.2, 46);
    ctx.lineTo(20, 17.8);
    ctx.lineTo(24, 13.5);
    ctx.lineTo(28, 17.8);
    ctx.lineTo(30.8, 46);
    ctx.closePath();
    ctx.fill();

    // Bronze inscription plaque
    drawLitRect(ctx, 20.5, 22, 7, 10, "#5F523B", "#857456", "#393022");
    ctx.fillStyle = "rgba(232, 214, 172, 0.65)";
    ctx.fillRect(22, 24.2, 4, 0.9);
    ctx.fillRect(21.6, 26.5, 4.8, 0.9);
    ctx.fillRect(22.2, 28.8, 3.6, 0.9);

    // Small olive laurel wreath with quiet white ribbon at foot (no blood!)
    ctx.strokeStyle = "#3E5D2D";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(24, 41, 4.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#F4F2EA";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(24, 45.2); ctx.lineTo(21.8, 48.2);
    ctx.moveTo(24, 45.2); ctx.lineTo(26.2, 48.2);
    ctx.stroke();

    // Tiny warm tin remembrance lantern with gentle flicker
    const flicker = 0.72 + 0.28 * Math.sin(p + 0.5);
    const gl = ctx.createRadialGradient(34, 46, 0.8, 34, 46, 7.5 + flicker * 2.2);
    gl.addColorStop(0, `rgba(253, 224, 71, ${0.65 * flicker})`);
    gl.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(34, 46, 7.5 + flicker * 2.2, 0, Math.PI * 2);
    ctx.fill();
    drawLitRect(ctx, 32, 44.5, 4, 4.5, "#3E4348", "#61686F", "#212529");
    ctx.fillStyle = "#FEF08A";
    ctx.fillRect(33.2, 45.8 - (frame % 2) * 0.4, 1.6, 1.8 + (frame % 2) * 0.4);

    clearBorder2px(ctx, width, height);
}
