/**
 * GV27 part 1 — C23 pipe fires & oil slick, WL01 squad dog, WL09 pigeon & basket,
 * WL05 saplings & hedge (4 stages), WL06 bucket chain, WL07 signposts & turning soldier.
 */

import {
    clearBorder2px,
    drawFlame,
    drawLitRect,
    drawShadow,
    drawSmokePuff,
    drawSoldier1950,
    hash,
    phaseOf,
    tOf
} from "./drawHelpers.js";

/** C23 — Broken diesel pipeline stub with roaring horizontal flame jet (or charred burnout). */
export function drawPipeFire(ctx, { animation = "jet-right", frame = 0, frames = 6, width = 64, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const isBurnout = animation === "burnout";
    const dir = animation === "jet-left" ? -1 : 1;

    const pipeY = 44;
    const stubX = isBurnout ? 22 : dir > 0 ? 8 : 34;
    const stubW = isBurnout ? 20 : 22;

    // Ground scorch & contact shadow
    drawShadow(ctx, 32, pipeY + 8, 22, 6, isBurnout ? 0.44 : 0.36);
    if (!isBurnout) {
        const glow = ctx.createRadialGradient(dir > 0 ? 40 : 24, pipeY - 4, 2, dir > 0 ? 40 : 24, pipeY - 4, 26);
        glow.addColorStop(0, "rgba(251, 146, 60, 0.52)");
        glow.addColorStop(0.55, "rgba(194, 65, 12, 0.22)");
        glow.addColorStop(1, "rgba(194, 65, 12, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(dir > 0 ? 38 : 26, pipeY + 1, 25, 13, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Dark soot scorch patch on ground
        ctx.fillStyle = "rgba(20, 18, 16, 0.42)";
        ctx.beginPath();
        ctx.ellipse(34, pipeY + 7, 18, 5, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Timber pipe cradle / saddle block
    drawLitRect(ctx, stubX + 4, pipeY + 2, 5, 8, "#6E5538", "#8B6E4A", "#443422");
    drawLitRect(ctx, stubX + stubW - 10, pipeY + 2, 5, 8, "#6E5538", "#8B6E4A", "#443422");

    // Steel pipeline cylinder with upper-left specular stripe
    const pg = ctx.createLinearGradient(0, pipeY - 6, 0, pipeY + 5);
    pg.addColorStop(0, "#8B959C");
    pg.addColorStop(0.32, isBurnout ? "#4B4E50" : "#5F6A71");
    pg.addColorStop(0.75, "#343B40");
    pg.addColorStop(1, "#1C2125");
    ctx.fillStyle = pg;
    ctx.fillRect(stubX, pipeY - 5, stubW, 10);
    ctx.strokeStyle = "#161B1F";
    ctx.lineWidth = 1;
    ctx.strokeRect(stubX, pipeY - 5, stubW, 10);

    // Flanged collar + brass valve band
    const flangeX = isBurnout ? stubX + 6 : dir > 0 ? stubX + 6 : stubX + stubW - 10;
    drawLitRect(ctx, flangeX, pipeY - 7, 4, 14, "#6D767D", "#9DA8B0", "#30363A");
    // Caution yellow/black pipe stripe
    ctx.fillStyle = isBurnout ? "#5D5233" : "#D4A73D";
    ctx.fillRect(flangeX + (dir > 0 ? -4 : 5), pipeY - 4, 3, 8);

    // Jagged ruptured pipe mouth
    const mouthX = dir > 0 ? stubX + stubW : stubX;
    ctx.fillStyle = "#191A1C";
    ctx.beginPath();
    ctx.moveTo(mouthX, pipeY - 5);
    ctx.lineTo(mouthX + dir * 2.5, pipeY - 2);
    ctx.lineTo(mouthX - dir * 1, pipeY + 1);
    ctx.lineTo(mouthX + dir * 2, pipeY + 5);
    ctx.lineTo(mouthX, pipeY + 5);
    ctx.closePath();
    ctx.fill();

    if (isBurnout) {
        // Wispy thin grey smoke curling upward from blackened mouth
        for (let i = 0; i < 4; i++) {
            const sp = (t + i * 0.25) % 1;
            const sx = stubX + stubW + Math.sin(p + i * 1.9) * 3 + sp * 7;
            const sy = pipeY - 5 - sp * 28;
            drawSmokePuff(ctx, sx, sy, 4 + sp * 6.5, "58, 56, 54", (1 - sp) * 0.42);
        }
        // Tiny cooling ember
        ctx.fillStyle = `rgba(234, 88, 12, ${0.4 + 0.35 * Math.sin(p)})`;
        ctx.beginPath();
        ctx.arc(stubX + stubW - 1, pipeY, 2.2, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Rising dark diesel soot smoke above jet
        for (let i = 0; i < 5; i++) {
            const sp = (t + i * 0.2) % 1;
            const sx = mouthX + dir * (10 + sp * 18) + Math.sin(p + i * 1.6) * 2.8;
            const sy = pipeY - 8 - sp * 29;
            drawSmokePuff(ctx, sx, sy, 4.5 + sp * 7.8, "34, 30, 28", (1 - sp) * 0.56);
        }
        // Pressurized burning diesel jet + stray secondary flame licking upwards
        const jetLen = 23 + Math.sin(p * 2) * 3.5;
        const jetW = 7.4 + Math.cos(p * 2) * 1.1;
        drawFlame(ctx, mouthX, pipeY, jetW, jetLen, Math.sin(p * 3) * 3.5, Math.cos(p * 2) * 1.2, dir);
        drawFlame(ctx, mouthX + dir * 10, pipeY - 2, 4.2, 13 + Math.sin(p * 2 + 1) * 3, dir * 3 + Math.sin(p) * 2, 0, 0);
        // Hot orange fuel droplets arcing off
        for (let i = 0; i < 3; i++) {
            const dp = (t + i * 0.33) % 1;
            const dx = mouthX + dir * (8 + dp * 21);
            const dy = pipeY - 1 + dp * 11 - Math.sin(dp * Math.PI) * 5;
            ctx.fillStyle = "#FDBA74";
            ctx.beginPath();
            ctx.arc(dx, dy, 1.3 * (1 - dp * 0.4), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    clearBorder2px(ctx, width, height);
}

/** C23 — Oil slick floating on water (iridescent sheen drift or ignited diesel fire). */
export function drawOilSlick(ctx, { animation = "drift", frame = 0, frames = 6, width = 64, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const burning = animation === "burning";

    // Subtle concentric water ripples
    for (let r = 0; r < 2; r++) {
        const rp = (t + r * 0.5) % 1;
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - rp) * 0.42})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(32, 34, 15 + rp * 13, 8 + rp * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Thin-film iridescent diesel halo
    const sheen = [
        { c: "rgba(56, 189, 248, 0.42)", s: 1.0, ox: 0, oy: 0 },
        { c: "rgba(192, 132, 252, 0.36)", s: 0.88, ox: 1.8, oy: -1.0 },
        { c: "rgba(52, 211, 153, 0.34)", s: 0.76, ox: -1.4, oy: 1.0 },
        { c: "rgba(251, 191, 36, 0.28)", s: 0.64, ox: 0.6, oy: 0.5 }
    ];
    for (let i = 0; i < sheen.length; i++) {
        const sh = sheen[i];
        ctx.fillStyle = sh.c;
        ctx.beginPath();
        ctx.ellipse(
            32 + sh.ox + Math.sin(p + i * 1.4) * 1.4,
            34 + sh.oy + Math.cos(p + i * 1.1) * 0.9,
            24 * sh.s,
            14 * sh.s,
            (i - 1.5) * 0.14 + Math.sin(p) * 0.05,
            0,
            Math.PI * 2
        );
        ctx.fill();
    }

    // Thick dark crude patch
    const core = ctx.createRadialGradient(31, 33, 2, 32, 34, 19);
    core.addColorStop(0, "rgba(10, 14, 22, 0.94)");
    core.addColorStop(0.65, "rgba(18, 26, 38, 0.82)");
    core.addColorStop(1, "rgba(18, 26, 38, 0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.ellipse(32, 34, 18.5, 10.5, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // Specular oil ribbons
    ctx.strokeStyle = "rgba(125, 211, 252, 0.62)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(29 + Math.sin(p) * 1.5, 34, 9.5, Math.PI * 0.95, Math.PI * 1.62);
    ctx.stroke();

    if (burning) {
        // Warm glow on water + soot wisps
        const wg = ctx.createRadialGradient(32, 32, 3, 32, 32, 24);
        wg.addColorStop(0, "rgba(249, 115, 22, 0.42)");
        wg.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.ellipse(32, 34, 24, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        for (let i = 0; i < 4; i++) {
            const sp = (t + i * 0.25) % 1;
            drawSmokePuff(
                ctx,
                26 + hash(i, 41) * 12 + Math.sin(p + i * 1.5) * 2.5,
                24 - sp * 17,
                3.6 + sp * 4.5,
                "32, 28, 26",
                (1 - sp) * 0.50
            );
        }
        const jets = [
            { x: 22, y: 34, w: 3.6, h: 10 },
            { x: 29, y: 36, w: 4.5, h: 14 },
            { x: 37, y: 35, w: 4.2, h: 13 },
            { x: 43, y: 32, w: 3.4, h: 9 },
            { x: 32, y: 30, w: 4.8, h: 15 }
        ];
        jets.forEach((j, i) => {
            drawFlame(ctx, j.x, j.y, j.w, j.h + Math.sin(p * 2 + i * 1.5) * 2.8, Math.sin(p + i) * 2.4);
        });
    }

    clearBorder2px(ctx, width, height);
}

/** WL01 — 1950s military squad dog (shepherd with harness): sniff, point, bark. */
export function drawSquadDog(ctx, { animation = "sniff", frame = 0, frames = 6, width = 48, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const footY = 38;
    const cx = 23;

    drawShadow(ctx, cx + 1, footY + 0.5, 13, 3.6, 0.36);

    const outline = "rgba(18, 16, 14, 0.85)";
    const coat = "#9B7B54";
    const coatHi = "#BE9D70";
    const saddle = "#3B3127";

    // Poses
    const headBob = animation === "sniff" ? Math.sin(p) * 2.2 : animation === "point" ? Math.sin(p) * 0.7 : 0;
    const sniffSweep = animation === "sniff" ? Math.cos(p) * 1.8 : 0;
    const headX = animation === "sniff" ? 36 + sniffSweep : animation === "point" ? 37 : 32;
    const headY = animation === "sniff" ? 31 + headBob : animation === "point" ? 21 + headBob : 18 + Math.abs(Math.sin(p)) * -2;
    const bodyY = animation === "sniff" ? 27 : animation === "point" ? 25 + headBob * 0.4 : 24;
    const tailAngle = animation === "point" ? 0.08 + Math.sin(p) * 0.08 : animation === "bark" ? -0.45 + Math.sin(p * 2) * 0.2 : 0.28 + Math.sin(p) * 0.14;

    // Bushy tail
    ctx.save();
    ctx.translate(cx - 10, bodyY - 2);
    ctx.rotate(tailAngle);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, 2, -9, -1);
    ctx.stroke();
    ctx.strokeStyle = saddle;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();

    // Four legs (pointing lifts front-right paw!)
    const drawLeg = (x0, y0, x1, y1, col = coat) => {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.stroke();
    };
    const step = animation === "sniff" ? Math.sin(p) * 2.0 : 0;
    drawLeg(cx - 8, bodyY + 2, cx - 10 + step, footY, "#7F623E"); // rear back
    drawLeg(cx - 6, bodyY + 2, cx - 5 - step, footY, coat); // rear front
    if (animation === "point") {
        drawLeg(cx + 5, bodyY + 2, cx + 6, footY, "#7F623E"); // planted support
        // Raised pointing forepaw
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx + 7, bodyY + 2);
        ctx.lineTo(cx + 12, bodyY + 6);
        ctx.lineTo(cx + 15, bodyY + 9);
        ctx.stroke();
        ctx.strokeStyle = coatHi;
        ctx.lineWidth = 2.6;
        ctx.stroke();
    } else if (animation === "bark") {
        drawLeg(cx + 4, bodyY + 2, cx + 6, footY, "#7F623E");
        drawLeg(cx + 6, bodyY + 2, cx + 9, footY, coatHi);
    } else {
        drawLeg(cx + 5, bodyY + 2, cx + 4 - step, footY, "#7F623E");
        drawLeg(cx + 7, bodyY + 2, cx + 8 + step, footY, coatHi);
    }

    // Body torso & dark shepherd saddle
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.ellipse(cx - 1, bodyY, 11.4, 5.8, animation === "bark" ? -0.18 : 0.04, 0, Math.PI * 2);
    ctx.fill();
    const bg = ctx.createLinearGradient(cx - 10, bodyY - 6, cx + 8, bodyY + 6);
    bg.addColorStop(0, coatHi);
    bg.addColorStop(0.65, coat);
    bg.addColorStop(1, "#6C5234");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(cx - 1, bodyY, 10.2, 4.9, animation === "bark" ? -0.18 : 0.04, 0, Math.PI * 2);
    ctx.fill();
    // Dark saddle patch
    ctx.fillStyle = saddle;
    ctx.beginPath();
    ctx.ellipse(cx - 2, bodyY - 1.8, 7.2, 2.8, animation === "bark" ? -0.16 : 0.04, 0, Math.PI * 2);
    ctx.fill();

    // 1950s olive leather harness strap + brass ring
    ctx.strokeStyle = "#4D573A";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + 2, bodyY - 5);
    ctx.lineTo(cx + 5, bodyY + 4.5);
    ctx.stroke();
    ctx.strokeStyle = "#D4AF37";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(cx + 3.5, bodyY - 1.2, 1.3, 0, Math.PI * 2);
    ctx.stroke();

    // Neck connecting to head
    ctx.strokeStyle = outline;
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(cx + 7, bodyY - 1.5);
    ctx.lineTo(headX - 3, headY + 1);
    ctx.stroke();
    ctx.strokeStyle = coat;
    ctx.lineWidth = 5.4;
    ctx.stroke();

    // Leather collar + brass tag
    ctx.strokeStyle = "#5D3B23";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + 7.5, bodyY - 4.2);
    ctx.lineTo(cx + 9.5, bodyY + 1.8);
    ctx.stroke();
    ctx.fillStyle = "#E5C158";
    ctx.beginPath();
    ctx.arc(cx + 10.2, bodyY + 1.4, 1.2, 0, Math.PI * 2);
    ctx.fill();

    // Head, pointed ears, snout
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(headX - 1.5, headY, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = coatHi;
    ctx.beginPath();
    ctx.arc(headX - 1.5, headY, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Pointed shepherd ears
    ctx.fillStyle = saddle;
    ctx.beginPath();
    ctx.moveTo(headX - 4.5, headY - 2);
    ctx.lineTo(headX - 5.4, headY - 8.2);
    ctx.lineTo(headX - 1.8, headY - 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX - 2.0, headY - 2.6);
    ctx.lineTo(headX - 1.8, headY - 7.8);
    ctx.lineTo(headX + 0.8, headY - 3.0);
    ctx.closePath();
    ctx.fill();

    // Snout & jaw
    const jawOpen = animation === "bark" ? (frame % 2 === 0 ? 3.2 : 0.8) : 0;
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(headX + 0.5, headY - 1.8);
    ctx.lineTo(headX + 6.5, headY - 0.3);
    ctx.lineTo(headX + 6.0, headY + 1.4);
    ctx.lineTo(headX + 0.5, headY + 2.2);
    ctx.closePath();
    ctx.fill();
    if (jawOpen > 0.2) {
        ctx.fillStyle = "#5B2B29";
        ctx.beginPath();
        ctx.moveTo(headX + 0.8, headY + 1.2);
        ctx.lineTo(headX + 5.8, headY + 1.4);
        ctx.lineTo(headX + 4.8, headY + 2.0 + jawOpen);
        ctx.lineTo(headX + 0.6, headY + 2.6);
        ctx.closePath();
        ctx.fill();
    }
    // Black nose + eye
    ctx.fillStyle = "#141414";
    ctx.beginPath();
    ctx.arc(headX + 6.2, headY + 0.2, 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(headX + 0.2, headY - 1.2, 0.8, 0, Math.PI * 2);
    ctx.fill();

    // State-readable visual cues (no text!)
    if (animation === "sniff") {
        // Subtle tiny ground scent puffs near nose
        for (let i = 0; i < 2; i++) {
            const dx = (i - 0.5) * 4.5 + Math.sin(p + i * 2) * 1.5;
            drawSmokePuff(ctx, headX + 4 + dx, footY - 1.5 - i * 1.5, 2.2, "218, 206, 178", 0.38);
        }
    } else if (animation === "bark") {
        // Crisp arched sound ticks beside muzzle
        ctx.strokeStyle = "rgba(248, 240, 208, 0.85)";
        ctx.lineWidth = 1.2;
        for (let r = 0; r < 2; r++) {
            const rad = 3.5 + r * 3.0 + (frame % 2) * 1.1;
            ctx.beginPath();
            ctx.arc(headX + 5.5, headY - 0.5, rad, -0.7, 0.55);
            ctx.stroke();
        }
    }

    clearBorder2px(ctx, width, height);
}

/** WL09 — Carrier pigeon with its woven wicker transport basket. */
export function drawPigeonBasket(ctx, { animation = "idle", frame = 0, frames = 6, width = 48, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const bx = 13;
    const by = 24;
    const bw = 22;
    const bh = 14;

    drawShadow(ctx, 24, 39, 14, 3.8, 0.34);

    // Wicker transport basket body
    drawLitRect(ctx, bx, by, bw, bh, "#B58D54", "#D0A96E", "#7B5B32");
    // Cross-weave horizontal/vertical wicker ribs
    ctx.strokeStyle = "rgba(82, 54, 24, 0.55)";
    ctx.lineWidth = 0.8;
    for (let y = by + 3; y < by + bh; y += 3.2) {
        ctx.beginPath();
        ctx.moveTo(bx + 1, y);
        ctx.lineTo(bx + bw - 1, y);
        ctx.stroke();
    }
    for (let x = bx + 4; x < bx + bw; x += 4.2) {
        ctx.beginPath();
        ctx.moveTo(x, by + 1);
        ctx.lineTo(x, by + bh - 1);
        ctx.stroke();
    }
    // Air vents / bars on front
    ctx.fillStyle = "#3E2C1A";
    for (let x = bx + 4; x <= bx + 16; x += 4) {
        ctx.fillRect(x, by + 4, 2.0, 5.5);
    }
    // Leather carry straps & brass clasp
    ctx.fillStyle = "#5B3B22";
    ctx.fillRect(bx + 3, by, 2.0, bh);
    ctx.fillRect(bx + bw - 5, by, 2.0, bh);
    ctx.fillStyle = "#D4B157";
    ctx.fillRect(bx + bw * 0.5 - 1.5, by + 1.5, 3, 2.4);

    // Lid: closed on idle, propped open during launch/return
    if (animation === "idle") {
        drawLitRect(ctx, bx - 1, by - 3.5, bw + 2, 4, "#C7A167", "#DEB980", "#896638");
    } else {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.92);
        drawLitRect(ctx, 0, -3.5, bw + 1, 3.8, "#C7A167", "#DEB980", "#896638");
        ctx.restore();
    }

    // Homing pigeon position
    let px = 24;
    let py = 18 + Math.sin(p) * 0.8;
    let wingSpread = 0;
    if (animation === "launch") {
        px = 23 + t * 11;
        py = 23 - Math.pow(t, 0.78) * 16;
        wingSpread = 0.6 + Math.abs(Math.sin(p * 2.5)) * 0.9;
    } else if (animation === "return") {
        px = 34 - t * 10;
        py = 7 + t * 15;
        wingSpread = (1 - t * 0.65) * (0.4 + Math.abs(Math.sin(p * 2)) * 0.8);
    }

    // Loose feathers during launch
    if (animation === "launch" && frame >= 1) {
        ctx.fillStyle = "rgba(216, 224, 232, 0.82)";
        ctx.beginPath();
        ctx.ellipse(22 + Math.sin(p) * 3, 20 - t * 4, 1.8, 0.7, 0.4, 0, Math.PI * 2);
        ctx.ellipse(26 - Math.cos(p) * 2, 23 - t * 2, 1.5, 0.6, -0.5, 0, Math.PI * 2);
        ctx.fill();
    }

    // Draw pigeon body
    ctx.save();
    ctx.translate(px, py);
    // Legs + red message capsule
    if (animation === "idle" || (animation === "return" && frame >= frames - 2)) {
        ctx.strokeStyle = "#B9695B";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(-1.2, 2.2);
        ctx.lineTo(-1.8, 4.6);
        ctx.moveTo(1.2, 2.2);
        ctx.lineTo(1.5, 4.6);
        ctx.stroke();
    }
    ctx.fillStyle = "#DC2626"; // tiny crimson-lacquer leg message capsule
    ctx.fillRect(0.8, 2.8, 1.6, 2.2);

    // Flapping wings
    if (wingSpread > 0.1) {
        const wy = Math.sin(p * 3) * 6.0;
        ctx.fillStyle = "#8D9AA6";
        ctx.strokeStyle = "#33404B";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-1, -1);
        ctx.quadraticCurveTo(-7, -7 + wy, -11 * wingSpread, -4 + wy);
        ctx.lineTo(-4, 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(1, -1);
        ctx.quadraticCurveTo(7, -7 - wy * 0.6, 11 * wingSpread, -5 - wy * 0.5);
        ctx.lineTo(4, 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    // Tail feathers
    ctx.fillStyle = "#485460";
    ctx.beginPath();
    ctx.moveTo(-3, 1);
    ctx.lineTo(-8.5, 3.2);
    ctx.lineTo(-7.2, 4.8);
    ctx.lineTo(-2, 2.6);
    ctx.closePath();
    ctx.fill();

    // Plump slate-grey breast & wingbar
    ctx.fillStyle = "#7D8B97";
    ctx.strokeStyle = "#2A343C";
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 3.4, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#4B5864";
    ctx.fillRect(-3.4, -0.4, 4.2, 1.0);
    ctx.fillRect(-2.8, 1.0, 3.8, 0.9);

    // Head & iridescent neck sheen
    ctx.fillStyle = "#5F7876";
    ctx.beginPath();
    ctx.arc(4.2, -2.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#D4A35C";
    ctx.beginPath();
    ctx.moveTo(6.3, -2.7);
    ctx.lineTo(8.3, -2.1);
    ctx.lineTo(6.3, -1.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#181C20";
    ctx.beginPath();
    ctx.arc(4.8, -2.8, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    clearBorder2px(ctx, width, height);
}

/** WL05 — Planted row of saplings in 4 growth stages (windbreak row, vehicle-passable per M24). */
export function drawSaplings(ctx, { animation = "stage-1", frame = 0, frames = 2, width = 64, height = 64 } = {}) {
    const match = /^stage-([1-4])$/.exec(String(animation));
    const stage = match ? Number(match[1]) : 1;
    const sway = (frame % 2 === 0 ? -1 : 1) * (0.4 + stage * 0.25);

    // Dug planting trench strip
    ctx.fillStyle = "rgba(74, 57, 39, 0.72)";
    ctx.beginPath();
    ctx.ellipse(32, 52, 26, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const xs = [13, 32, 51];
    for (let i = 0; i < xs.length; i++) {
        const tx = xs[i];
        const baseY = 51 + (i === 1 ? 1.5 : -0.5);
        const h = [11, 20, 30, 39][stage - 1] + (i === 1 ? 3 : -1);
        const r = [3.2, 6.2, 9.2, 11.8][stage - 1];

        drawShadow(ctx, tx + 2, baseY + 1, r * 0.9 + 3, 2.8, 0.30);

        // Wooden tie-stake (visible stages 1–3)
        if (stage <= 3) {
            ctx.fillStyle = "#7D6140";
            ctx.fillRect(tx - 4.2, baseY - Math.min(18, h * 0.85), 1.8, Math.min(18, h * 0.85));
            if (stage >= 2) {
                ctx.strokeStyle = "#CBB58A";
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(tx - 3.2, baseY - 10);
                ctx.lineTo(tx, baseY - 10);
                ctx.stroke();
            }
        }

        // Trunk
        const trunkW = 1.4 + stage * 0.7;
        ctx.fillStyle = "#5B442E";
        ctx.beginPath();
        ctx.moveTo(tx - trunkW * 0.6, baseY);
        ctx.lineTo(tx + trunkW * 0.6, baseY);
        ctx.lineTo(tx + sway * 0.4 + trunkW * 0.3, baseY - h * 0.65);
        ctx.lineTo(tx + sway * 0.4 - trunkW * 0.3, baseY - h * 0.65);
        ctx.closePath();
        ctx.fill();

        // Foliage puffs (upper-left olive-green highlights, DS15 temperate palette)
        const cy = baseY - h + r * 0.55;
        if (stage === 1) {
            // Tiny twin seedling leaves
            ctx.fillStyle = "#6B8B4E";
            ctx.beginPath();
            ctx.ellipse(tx - 2.6 + sway * 0.3, cy, 3.0, 1.6, -0.5, 0, Math.PI * 2);
            ctx.ellipse(tx + 2.6 + sway * 0.3, cy + 0.4, 2.8, 1.5, 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#91B568";
            ctx.beginPath();
            ctx.arc(tx + sway * 0.3, cy - 1.5, 1.9, 0, Math.PI * 2);
            ctx.fill();
        } else {
            const puffs = stage === 2
                ? [[0, 0, r * 0.85], [-r * 0.42, 3, r * 0.58], [r * 0.42, 2.5, r * 0.58]]
                : [
                    [0, -r * 0.25, r * 0.88],
                    [-r * 0.52, r * 0.18, r * 0.66],
                    [r * 0.52, r * 0.18, r * 0.66],
                    [-r * 0.24, r * 0.48, r * 0.56],
                    [r * 0.28, r * 0.46, r * 0.58]
                ];
            // Dark lower layer
            ctx.fillStyle = "#2E4625";
            for (const [ox, oy, pr] of puffs) {
                ctx.beginPath();
                ctx.arc(tx + ox + sway + 0.8, cy + oy + 1.4, pr, 0, Math.PI * 2);
                ctx.fill();
            }
            // Mid olive layer
            ctx.fillStyle = "#4D6E3A";
            for (const [ox, oy, pr] of puffs) {
                ctx.beginPath();
                ctx.arc(tx + ox + sway, cy + oy, pr * 0.92, 0, Math.PI * 2);
                ctx.fill();
            }
            // Upper-left sunlit crown highlight
            ctx.fillStyle = "#7BA058";
            for (const [ox, oy, pr] of puffs) {
                ctx.beginPath();
                ctx.arc(tx + ox + sway - pr * 0.28, cy + oy - pr * 0.28, pr * 0.48, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    clearBorder2px(ctx, width, height);
}

/** WL05 — Planted hedge shelterbelt in 4 growth stages. */
export function drawHedge(ctx, { animation = "stage-1", frame = 0, width = 64, height = 48 } = {}) {
    const match = /^stage-([1-4])$/.exec(String(animation));
    const stage = match ? Number(match[1]) : 1;
    const sway = (frame % 2 === 0 ? -0.5 : 0.5) * stage * 0.4;
    const baseY = 38;

    drawShadow(ctx, 32, baseY + 1.5, 25, 4.5, 0.34);

    // Mulch bed strip
    ctx.fillStyle = "rgba(74, 57, 39, 0.72)";
    ctx.beginPath();
    ctx.ellipse(32, baseY, 26, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (stage === 1) {
        // Cuttings stuck in row
        for (let i = 0; i < 6; i++) {
            const x = 11 + i * 8.4;
            ctx.strokeStyle = "#62472E";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x, baseY);
            ctx.lineTo(x + sway * 0.4, baseY - 7 - (i % 2) * 2);
            ctx.stroke();
            ctx.fillStyle = "#6B8B4E";
            ctx.beginPath();
            ctx.ellipse(x + 2, baseY - 7, 2.5, 1.4, 0.3, 0, Math.PI * 2);
            ctx.ellipse(x - 2, baseY - 5.5, 2.1, 1.2, -0.4, 0, Math.PI * 2);
            ctx.fill();
        }
    } else {
        const hh = [0, 12, 19, 25][stage - 1];
        const hw = [0, 21, 24, 26][stage - 1];
        const topY = baseY - hh;

        // Trimmed dark base body
        ctx.fillStyle = "#293E21";
        ctx.beginPath();
        ctx.roundRect(32 - hw, topY + 2, hw * 2, hh, stage === 4 ? 4 : 7);
        ctx.fill();

        // Leafy cluster lobes
        const count = stage === 2 ? 6 : 9;
        for (let i = 0; i < count; i++) {
            const lx = 32 - hw + 5 + (i / (count - 1)) * (hw * 2 - 10) + sway;
            const ly = topY + 4 + (hash(i, 19 + stage) - 0.5) * (stage === 4 ? 2.5 : 5.5);
            const lr = stage === 4 ? 6.8 : 5.0 + stage * 0.6;
            ctx.fillStyle = "#486936";
            ctx.beginPath();
            ctx.arc(lx, ly, lr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#769B53";
            ctx.beginPath();
            ctx.arc(lx - lr * 0.25, ly - lr * 0.28, lr * 0.48, 0, Math.PI * 2);
            ctx.fill();
        }

        // Crisp flat-trimmed top edge on stage 4 military hedgerow
        if (stage === 4) {
            drawLitRect(ctx, 32 - hw + 2, topY, hw * 2 - 4, 6, "#587D41", "#82A85C", "#365229", null);
            // Tiny dark twigs along front face
            ctx.fillStyle = "rgba(30, 42, 22, 0.45)";
            for (let i = 0; i < 8; i++) {
                ctx.fillRect(10 + i * 6.2, topY + 8 + (i % 3) * 4, 2.2, 2.2);
            }
        }
    }

    clearBorder2px(ctx, width, height);
}

/** WL06 — Three 1950s soldiers passing galvanized water buckets in a chain. */
export function drawBucketChain(ctx, { frame = 0, frames = 6, width = 96, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const swing = Math.sin(p);
    const xs = [20, 48, 76];

    // Ground damp splash ring
    ctx.fillStyle = "rgba(72, 134, 178, 0.22)";
    ctx.beginPath();
    ctx.ellipse(48, 41, 34, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw three soldiers slightly staggered passing buckets right-to-left or left-to-right
    const uniforms = [
        { tunic: "#6D7554", tunicHi: "#89946B", tunicLo: "#474E38" },
        { tunic: "#786E56", tunicHi: "#94896B", tunicLo: "#4E4738" },
        { tunic: "#667157", tunicHi: "#838F70", tunicLo: "#424A37" }
    ];
    xs.forEach((sx, i) => {
        const lean = Math.sin(p + i * 1.1) * 0.12;
        drawSoldier1950(ctx, sx, 40, {
            scale: 1.0,
            ...uniforms[i],
            leftArm: "bucket-l",
            rightArm: "bucket-r",
            stride: lean
        });
    });

    // Two galvanized steel water buckets swinging between hands
    const drawBucket = (bx, by, slosh) => {
        ctx.fillStyle = "#222A30";
        ctx.beginPath();
        ctx.moveTo(bx - 4.4, by - 4.4);
        ctx.lineTo(bx + 4.4, by - 4.4);
        ctx.lineTo(bx + 3.4, by + 3.6);
        ctx.lineTo(bx - 3.4, by + 3.6);
        ctx.closePath();
        ctx.fill();

        const bg = ctx.createLinearGradient(bx - 4, by, bx + 4, by);
        bg.addColorStop(0, "#CBD5DF");
        bg.addColorStop(0.5, "#8C98A4");
        bg.addColorStop(1, "#4E5862");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(bx - 3.8, by - 3.6);
        ctx.lineTo(bx + 3.8, by - 3.6);
        ctx.lineTo(bx + 2.9, by + 3.0);
        ctx.lineTo(bx - 2.9, by + 3.0);
        ctx.closePath();
        ctx.fill();

        // Bright water surface inside bucket rim
        ctx.fillStyle = "#60A5FA";
        ctx.beginPath();
        ctx.ellipse(bx, by - 3.5, 3.6, 1.2, slosh * 0.25, 0, Math.PI * 2);
        ctx.fill();
        // Arcing splash droplet
        ctx.fillStyle = "#BAE6FD";
        ctx.beginPath();
        ctx.arc(bx + slosh * 4.5, by - 6.2 - Math.abs(slosh) * 1.5, 1.0, 0, Math.PI * 2);
        ctx.fill();
    };

    const passT = tOf(frame, frames);
    const b1x = 26 + Math.sin(p) * 9.5;
    const b2x = 58 + Math.sin(p + Math.PI) * 9.5;
    drawBucket(b1x, 29 - Math.abs(swing) * 1.5, Math.cos(p));
    drawBucket(b2x, 29 - Math.abs(swing) * 1.5, -Math.cos(p));
    // Extra flying water drop linking chain
    ctx.fillStyle = "rgba(186, 230, 253, 0.85)";
    ctx.beginPath();
    ctx.arc(34 + passT * 28, 22 - Math.sin(passT * Math.PI) * 4, 1.1, 0, Math.PI * 2);
    ctx.fill();

    clearBorder2px(ctx, width, height);
}

/** WL07 — Helper to draw the 1950s wooden/enamel directional signpost. */
function paintSignpostBody(ctx, cx, footY, { dir = 1, tilt = 0, spinScale = 1 } = {}) {
    drawShadow(ctx, cx + 2, footY, 9, 3.0, 0.35);

    ctx.save();
    ctx.translate(cx, footY);
    ctx.rotate(tilt);

    // Timber post & stone plinth
    drawLitRect(ctx, -3.5, -4, 7, 4.5, "#7E7D76", "#A4A39B", "#4B4A45");
    drawLitRect(ctx, -2.0, -40, 4.0, 37, "#765B3D", "#9B7A54", "#4A3825");

    // Top directional arrow blade
    const paintBlade = (by, bdir, col, textCol, w = 15) => {
        ctx.save();
        ctx.translate(0, by);
        ctx.scale(Math.max(0.18, Math.abs(spinScale)) * bdir, 1);
        ctx.fillStyle = "#1E1F1C";
        ctx.beginPath();
        ctx.moveTo(-4, -4.5);
        ctx.lineTo(w - 3, -4.5);
        ctx.lineTo(w + 2.5, 0);
        ctx.lineTo(w - 3, 4.5);
        ctx.lineTo(-4, 4.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-3.2, -3.6);
        ctx.lineTo(w - 3.3, -3.6);
        ctx.lineTo(w + 1.3, 0);
        ctx.lineTo(w - 3.3, 3.6);
        ctx.lineTo(-3.2, 3.6);
        ctx.closePath();
        ctx.fill();

        // Crisp stencil chevron marks (no tiny unreadable text)
        ctx.fillStyle = textCol;
        ctx.fillRect(-1.0, -1.3, w - 5.2, 2.6);
        ctx.restore();
    };

    paintBlade(-34, dir, "#E9E3D0", "#22252A", 14.5);
    paintBlade(-23, -dir * (tilt ? -1 : 1), "#D7B24B", "#26231C", 11.5);

    // Steel pivot bolt
    ctx.fillStyle = "#CBD5DF";
    ctx.beginPath();
    ctx.arc(0, -34, 1.1, 0, Math.PI * 2);
    ctx.arc(0, -23, 1.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

export function drawSignpost(ctx, { animation = "east", width = 48, height = 64 } = {}) {
    if (animation === "west") {
        paintSignpostBody(ctx, 24, 54, { dir: -1, tilt: 0 });
    } else if (animation === "bent") {
        paintSignpostBody(ctx, 26, 54, { dir: 1, tilt: -0.28 });
    } else {
        paintSignpostBody(ctx, 24, 54, { dir: 1, tilt: 0 });
    }
    clearBorder2px(ctx, width, height);
}

/** WL07 — Soldier reaching up and wrenching/rotating a directional signpost blade. */
export function drawSignTurner(ctx, { frame = 0, frames = 6, width = 48, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const spin = Math.cos(p);
    const dir = spin >= 0 ? 1 : -1;

    paintSignpostBody(ctx, 29, 54, { dir, spinScale: Math.abs(spin) });
    drawSoldier1950(ctx, 18, 54, {
        scale: 1.08,
        tunic: "#6F7051",
        tunicHi: "#8F916C",
        tunicLo: "#4A4C36",
        helmet: "#585B40",
        capOnly: true,
        leftArm: "reach-r",
        rightArm: "wrench",
        clothWave: Math.sin(p) * 0.7
    });

    clearBorder2px(ctx, width, height);
}
