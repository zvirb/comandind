/**
 * Deterministic Canvas2D generators for GV73 flood props, figures, buildings
 * and dikes. Crisp 1950s silhouettes, DS13 upper-left sunlight, strict 2 px
 * zero-alpha border, seamless periodic loops, zero DOM, zero Math.random().
 */

import {
    clamp01,
    clearBorder,
    drawFoamRing,
    lerp,
    loopPhase,
    rgba,
    smoothstep
} from "./math.js";

const INK = "#191512";
const FOAM = [240, 232, 215];
const SILT = [138, 108, 70];
const MUD_DARK = [66, 48, 29];
const MUD_MID = [96, 72, 44];
const WATER_BROWN = [92, 67, 39];
const WATER_DEEP = [58, 41, 22];

function drawFloatingRing(ctx, cx, cy, rx, ry, t, phaseOffset = 0) {
    for (let i = 0; i < 2; i++) {
        const p = (t + phaseOffset + i * 0.5) % 1;
        drawFoamRing(ctx, cx, cy, rx + p * 7, ry + p * 4.5, Math.sin(p * Math.PI) * 0.65, 1.25, FOAM);
    }
}

/**
 * Draw one frame of `n-flood-debris` (64x64, strict 2 px zero-alpha border).
 * Items: `driftwood`, `barrel`, `hay-bale`, `shed-roof`, `empty-boat`.
 */
export function drawFloodDebris(ctx, { animation = "driftwood", frame = 0, frames = 6, width = 64, height = 64 } = {}) {
    const { t, theta } = loopPhase(frame, frames);
    const cx = width * 0.5;
    const cy = height * 0.52;
    const bob = Math.sin(theta) * 1.9;
    const yaw = Math.sin(theta) * 0.24;

    ctx.clearRect(0, 0, width, height);

    if (animation === "driftwood") {
        drawFloatingRing(ctx, cx, cy + 3, 18, 8, t);
        ctx.save();
        ctx.translate(cx, cy + bob);
        ctx.rotate(-0.18 + yaw);
        // Submerged shadow underside
        ctx.fillStyle = rgba(WATER_DEEP, 0.55);
        ctx.beginPath();
        ctx.ellipse(1, 5, 20, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Gnarled soaked main log
        ctx.fillStyle = "#5D422A";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-21, -2);
        ctx.quadraticCurveTo(-5, -6, 19, -4);
        ctx.lineTo(21, 1);
        ctx.quadraticCurveTo(2, 5, -20, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Sunlit top bark ridge (DS13 upper-left)
        ctx.strokeStyle = "#8C6944";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-17, -2);
        ctx.quadraticCurveTo(-3, -4.5, 16, -2.5);
        ctx.stroke();
        // Stub branch fork
        ctx.strokeStyle = "#4E3622";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(4, -3);
        ctx.lineTo(11, -11);
        ctx.stroke();
        ctx.strokeStyle = "#83623F";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(5, -3.5);
        ctx.lineTo(10.5, -10.5);
        ctx.stroke();
        // Pale cut end grain
        ctx.fillStyle = "#9E7E57";
        ctx.beginPath();
        ctx.ellipse(-20, 1, 2.2, 3.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    } else if (animation === "barrel") {
        // Rusted 1950s oil/fuel drum rolling and turning in water
        drawFloatingRing(ctx, cx, cy + 4, 15, 7.5, t);
        ctx.save();
        ctx.translate(cx, cy + bob);
        ctx.rotate(0.28 + Math.sin(theta) * 0.36);
        // Rolling hoop phase offset
        const roll = ((t * 2) % 1) * 5;
        ctx.fillStyle = rgba(WATER_DEEP, 0.55);
        ctx.beginPath();
        ctx.ellipse(0, 5.5, 13, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main steel drum body
        const grad = ctx.createLinearGradient(-12, -9, 12, 6);
        grad.addColorStop(0, "#A9633B");
        grad.addColorStop(0.45, "#7A462B");
        grad.addColorStop(1, "#45291B");
        ctx.fillStyle = grad;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(-12.5, -8, 25, 15, 4);
        ctx.fill();
        ctx.stroke();

        // Drum ribs/hoops
        ctx.strokeStyle = "#3A2318";
        ctx.lineWidth = 1.8;
        for (const hx of [-6, 0, 6]) {
            ctx.beginPath();
            ctx.moveTo(hx, -8);
            ctx.lineTo(hx, 7);
            ctx.stroke();
        }
        // Subtle painted warning band turning across side
        ctx.fillStyle = "rgba(218, 178, 72, 0.72)";
        ctx.fillRect(-3.5, -7 + roll * 0.5, 7, 3.2);
        // End cap oval
        ctx.fillStyle = "#5B3B28";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(-11, -0.5, 3.0, 7.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Specular glint on wet steel
        ctx.strokeStyle = "rgba(245, 232, 210, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-7, -5.5);
        ctx.lineTo(8, -5.5);
        ctx.stroke();
        ctx.restore();
    } else if (animation === "hay-bale") {
        // Soaked golden-brown twine-tied hay bale slowly spinning
        drawFloatingRing(ctx, cx, cy + 4, 17, 9, t);
        ctx.save();
        ctx.translate(cx, cy + bob);
        ctx.rotate(yaw * 1.1);
        // Wet waterline skirt
        ctx.fillStyle = "#5C4321";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-15, -3, 30, 12, 3);
        ctx.fill();
        ctx.stroke();
        // Sunlit top straw face
        ctx.fillStyle = "#C1A054";
        ctx.beginPath();
        ctx.roundRect(-15, -10, 30, 12, 3);
        ctx.fill();
        ctx.stroke();
        // Straw texture dashes
        ctx.strokeStyle = "#8C6F31";
        ctx.lineWidth = 1.1;
        for (let i = -11; i <= 11; i += 4.5) {
            ctx.beginPath();
            ctx.moveTo(i, -8);
            ctx.lineTo(i + 2.2, -3);
            ctx.stroke();
        }
        ctx.strokeStyle = "#DEC278";
        ctx.beginPath();
        ctx.moveTo(-11, -6);
        ctx.lineTo(8, -6);
        ctx.stroke();
        // Two dark baling twine straps
        ctx.strokeStyle = "#3E2D1A";
        ctx.lineWidth = 1.6;
        for (const tx of [-7, 7]) {
            ctx.beginPath();
            ctx.moveTo(tx, -10);
            ctx.lineTo(tx, 9);
            ctx.stroke();
        }
        // Drifting loose straw wisps
        ctx.strokeStyle = "#C9A858";
        ctx.lineWidth = 1.1;
        for (let s = 0; s < 3; s++) {
            const ang = theta + s * 2.1;
            const wx = Math.cos(ang) * 19;
            const wy = Math.sin(ang) * 9 + 2;
            ctx.beginPath();
            ctx.moveTo(wx - 2, wy);
            ctx.lineTo(wx + 2.5, wy + 1);
            ctx.stroke();
        }
        ctx.restore();
    } else if (animation === "shed-roof") {
        // Broken corrugated tin & timber pitched shed roof drifting & turning
        drawFloatingRing(ctx, cx, cy + 5, 22, 11, t);
        ctx.save();
        ctx.translate(cx, cy + bob);
        ctx.rotate(-0.12 + yaw * 0.9);
        // Dark underside frame shadow
        ctx.fillStyle = rgba(WATER_DEEP, 0.62);
        ctx.beginPath();
        ctx.moveTo(-21, 5);
        ctx.lineTo(19, 10);
        ctx.lineTo(22, 3);
        ctx.lineTo(-18, -2);
        ctx.closePath();
        ctx.fill();

        // Back shaded slope
        ctx.fillStyle = "#52463E";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-20, -4);
        ctx.lineTo(17, -9);
        ctx.lineTo(21, 2);
        ctx.lineTo(-17, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Front sunlit corrugated tin slope
        ctx.fillStyle = "#7D7A74";
        ctx.beginPath();
        ctx.moveTo(-20, -4);
        ctx.lineTo(17, -9);
        ctx.lineTo(19, 4);
        ctx.lineTo(-18, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Corrugation ribs + rust streaks
        for (let i = -14; i <= 14; i += 4.5) {
            ctx.strokeStyle = i % 9 === 0 ? "#825438" : "#5B5954";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(i, -6.5);
            ctx.lineTo(i + 1.5, 6.2);
            ctx.stroke();
        }
        // Exposed broken timber ridge beam
        ctx.strokeStyle = "#5C4026";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-22, -4);
        ctx.lineTo(19, -9.2);
        ctx.stroke();
        // Wet specular highlight
        ctx.strokeStyle = "rgba(240, 232, 215, 0.50)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-16, -3);
        ctx.lineTo(13, -7);
        ctx.stroke();
        ctx.restore();
    } else {
        // Empty 1950s wooden rowing boat listing slightly with a loose oar
        drawFloatingRing(ctx, cx, cy + 4, 22, 10, t);
        ctx.save();
        ctx.translate(cx, cy + bob);
        ctx.rotate(0.08 + yaw * 0.85);
        // Water shadow
        ctx.fillStyle = rgba(WATER_DEEP, 0.62);
        ctx.beginPath();
        ctx.ellipse(1, 6, 21, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Outer hull
        ctx.fillStyle = "#6C4C30";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.quadraticCurveTo(-12, -10, 12, -8);
        ctx.lineTo(22, 0);
        ctx.quadraticCurveTo(10, 10, -11, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Dark interior hull + pooled murky brown water inside
        ctx.fillStyle = "#3E2C1B";
        ctx.beginPath();
        ctx.moveTo(-17, 0);
        ctx.quadraticCurveTo(-9, -6.5, 10, -5);
        ctx.lineTo(17, 0);
        ctx.quadraticCurveTo(8, 6.2, -9, 5.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = rgba(WATER_BROWN, 0.72);
        ctx.beginPath();
        ctx.ellipse(-1, 1, 11, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        // Two wooden cross benches
        ctx.fillStyle = "#94704A";
        ctx.fillRect(-9, -5.2, 3.6, 10.6);
        ctx.fillRect(3, -4.8, 3.6, 9.8);
        // Loose floating oar resting diagonally across gunwale
        ctx.strokeStyle = "#B89368";
        ctx.lineWidth = 1.9;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-14, -4);
        ctx.lineTo(12, 8);
        ctx.stroke();
        ctx.fillStyle = "#9E7850";
        ctx.beginPath();
        ctx.ellipse(13, 8.5, 4.2, 1.8, 0.45, 0, Math.PI * 2);
        ctx.fill();
        // Gunwale rim highlight (DS13)
        ctx.strokeStyle = "#AA865C";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-20, -1);
        ctx.quadraticCurveTo(-10, -9.2, 11, -7.2);
        ctx.stroke();
        ctx.restore();
    }

    clearBorder(ctx, width, height, 2);
}

/**
 * Draw one frame of `n-flood-drain` (48x48, strict 2 px zero-alpha border).
 * States: `seep`, `spout` (geysering cast-iron street grate), `culvert` (roadside pipe gushing).
 */
export function drawFloodDrain(ctx, { animation = "spout", frame = 0, frames = 6, width = 48, height = 48 } = {}) {
    const { t, theta } = loopPhase(frame, frames);
    const cx = width * 0.5;
    ctx.clearRect(0, 0, width, height);

    if (animation === "culvert") {
        // Concrete roadside culvert headwall gushing murky brown water
        const py = height * 0.62;
        // Outflow brown splash pool
        ctx.fillStyle = rgba(WATER_BROWN, 0.72);
        ctx.beginPath();
        ctx.ellipse(cx + 8, py + 7, 15, 6.5, 0.08, 0, Math.PI * 2);
        ctx.fill();
        // Concrete headwall wing
        ctx.fillStyle = "#7D7B73";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(4, 15);
        ctx.lineTo(22, 12);
        ctx.lineTo(24, py + 8);
        ctx.lineTo(5, py + 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Dark culvert bore opening
        ctx.fillStyle = "#26211D";
        ctx.beginPath();
        ctx.ellipse(18, py - 1, 5.5, 8.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Gushing animated brown arc
        const pulse = Math.sin(theta) * 2.2;
        ctx.fillStyle = rgba(WATER_BROWN, 0.90);
        ctx.beginPath();
        ctx.moveTo(16, py - 5);
        ctx.quadraticCurveTo(30, py - 4 + pulse * 0.4, 42, py + 8);
        ctx.lineTo(35, py + 11);
        ctx.quadraticCurveTo(26, py + 4, 16, py + 5);
        ctx.closePath();
        ctx.fill();
        // White foam streaks surging out
        ctx.strokeStyle = rgba(FOAM, 0.88);
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        for (let i = 0; i < 3; i++) {
            const p = (t + i / 3) % 1;
            const x0 = 18 + p * 16;
            const y0 = py - 2 + p * p * 10 + (i - 1) * 2;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x0 + 5, y0 + 2.5);
            ctx.stroke();
        }
        drawFoamRing(ctx, cx + 10, py + 8, 8 + Math.sin(theta) * 2, 3.6, 0.78, 1.4, FOAM);
    } else {
        // Street grate at base
        const gy = height * 0.76;
        const isSpout = animation === "spout";
        // Puddle around grate
        ctx.fillStyle = rgba(WATER_BROWN, isSpout ? 0.68 : 0.48);
        ctx.beginPath();
        ctx.ellipse(cx, gy + 1, isSpout ? 18 : 13, isSpout ? 7.5 : 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Cast-iron rim & bars
        ctx.fillStyle = "#3E4042";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx, gy, 10.5, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#1E2022";
        ctx.lineWidth = 1.1;
        for (let b = -6; b <= 6; b += 3) {
            ctx.beginPath();
            ctx.moveTo(cx + b, gy - 3.6);
            ctx.lineTo(cx + b, gy + 3.6);
            ctx.stroke();
        }

        if (isSpout) {
            // Pressurized rising murky brown geyser column
            const colH = 22 + Math.sin(theta) * 4.5;
            const colGrad = ctx.createLinearGradient(cx, gy, cx, gy - colH);
            colGrad.addColorStop(0, "rgba(74, 52, 29, 0.92)");
            colGrad.addColorStop(0.7, "rgba(138, 108, 70, 0.85)");
            colGrad.addColorStop(1, "rgba(240, 232, 215, 0.92)");
            ctx.fillStyle = colGrad;
            ctx.beginPath();
            ctx.moveTo(cx - 5.5, gy);
            ctx.quadraticCurveTo(cx - 3.8, gy - colH * 0.65, cx - 7, gy - colH);
            ctx.quadraticCurveTo(cx, gy - colH - 5, cx + 7, gy - colH);
            ctx.quadraticCurveTo(cx + 3.8, gy - colH * 0.65, cx + 5.5, gy);
            ctx.closePath();
            ctx.fill();
            // Frothy bursting crown & looping spray droplets
            for (let i = 0; i < 6; i++) {
                const p = (t + i / 6) % 1;
                const side = i % 2 === 0 ? 1 : -1;
                const dx = cx + side * (3 + p * 12);
                const dy = gy - colH * (1 - p * 0.95) - Math.sin(p * Math.PI) * 5;
                ctx.fillStyle = rgba(FOAM, (1 - p * 0.55) * 0.92);
                ctx.beginPath();
                ctx.arc(dx, dy, 1.8 - p * 0.6, 0, Math.PI * 2);
                ctx.fill();
            }
            drawFoamRing(ctx, cx, gy, 10 + t * 7, 4.2 + t * 2.5, Math.sin(t * Math.PI) * 0.82, 1.5, FOAM);
        } else {
            // Gentle bubbling silt rings seeping upward
            for (let i = 0; i < 2; i++) {
                const p = (t + i * 0.5) % 1;
                drawFoamRing(ctx, cx, gy, 4 + p * 9, 2.2 + p * 4, (1 - p) * 0.82, 1.3, FOAM);
            }
            const bubH = 3 + Math.sin(theta) * 1.4;
            ctx.fillStyle = rgba(SILT, 0.85);
            ctx.beginPath();
            ctx.ellipse(cx, gy - bubH * 0.4, 5.2, bubH, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    clearBorder(ctx, width, height, 2);
}

/** Draw a simple crisp 1950s human silhouette waving an arm cleanly above the shoulder. */
function drawWavingPerson(ctx, x, y, { coat, head, hat, wavePhase, scale = 1, cloth = null, lantern = false }) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Body / 1950s wool coat or uniform tunic
    ctx.fillStyle = coat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(-3.2, -10, 6.4, 10.5, 1.5);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(0, -13.2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hat / helmet / headscarf
    ctx.fillStyle = hat;
    ctx.beginPath();
    ctx.arc(0, -14.2, 2.9, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Left resting or lantern-holding arm
    ctx.strokeStyle = coat;
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    if (lantern) {
        const lx = -6.5;
        const ly = -16 + Math.sin(wavePhase) * 2.2;
        ctx.beginPath();
        ctx.moveTo(-2.5, -8.5);
        ctx.lineTo(lx, ly);
        ctx.stroke();
        // Warm glowing hurricane lantern
        const g = ctx.createRadialGradient(lx, ly + 2, 0.5, lx, ly + 2, 10);
        g.addColorStop(0, "rgba(255, 224, 130, 0.95)");
        g.addColorStop(0.35, "rgba(245, 168, 56, 0.48)");
        g.addColorStop(1, "rgba(245, 168, 56, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly + 2, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFF1B8";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.8;
        ctx.fillRect(lx - 1.5, ly, 3.0, 3.8);
        ctx.strokeRect(lx - 1.5, ly, 3.0, 3.8);
    } else {
        ctx.beginPath();
        ctx.moveTo(-2.8, -8.5);
        ctx.lineTo(-4.8, -3.8);
        ctx.stroke();
    }

    // Waving right arm swinging smoothly left <-> right over head
    const armAng = -Math.PI * 0.62 + Math.sin(wavePhase) * 0.52;
    const ax = 2.2 + Math.cos(armAng) * 8.2;
    const ay = -9.0 + Math.sin(armAng) * 8.2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(2.2, -9.0);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.strokeStyle = coat;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(2.2, -9.0);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    // Optional bright rescue cloth/sheet waving in hand
    if (cloth) {
        ctx.fillStyle = cloth;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(ax + 6 + Math.sin(wavePhase * 1.0) * 2, ay - 2.5, ax + 8.5, ay + 2.5);
        ctx.lineTo(ax + 2.5, ay + 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    ctx.restore();
}

/**
 * Draw one frame of `n-flood-roof-wavers` (64x64, strict 2 px zero-alpha border).
 * Respectful 1950s rooftop scenes: `soldier-wave`, `townspeople-wave`, `family-lantern`.
 */
export function drawFloodRoofWaver(ctx, { animation = "soldier-wave", frame = 0, frames = 6, width = 64, height = 64 } = {}) {
    const { t, theta } = loopPhase(frame, frames);
    const cx = width * 0.5;
    const wy = height * 0.78;
    ctx.clearRect(0, 0, width, height);

    // Murky water base lapping at the flooded eaves
    ctx.fillStyle = rgba(WATER_BROWN, 0.72);
    ctx.beginPath();
    ctx.ellipse(cx, wy + 2, 26, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawFoamRing(ctx, cx, wy + 2, 22 + Math.sin(theta) * 2.2, 6.2, 0.72, 1.3, FOAM);

    if (animation === "family-lantern") {
        // Flat Mediterranean limewashed parapet roof (echoes Marsa Zarqa, Storyboard 1.1)
        ctx.fillStyle = "#B8AD98";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.25;
        ctx.fillRect(10, 38, 44, 13);
        ctx.strokeRect(10, 38, 44, 13);
        // Dark wet line along parapet lower wall
        ctx.fillStyle = rgba(MUD_DARK, 0.56);
        ctx.fillRect(10, 45, 44, 6);
        // Roof deck
        ctx.fillStyle = "#CEC4AE";
        ctx.fillRect(10, 34, 44, 6);
        ctx.strokeRect(10, 34, 44, 6);
        // Two townspeople waving lantern & white scarf
        drawWavingPerson(ctx, cx - 9, 36, {
            coat: "#5C6878", head: "#D4A682", hat: "#E2DAC7",
            wavePhase: theta, scale: 1.05, lantern: true
        });
        drawWavingPerson(ctx, cx + 8, 36, {
            coat: "#7A4C3E", head: "#CC9C76", hat: "#3D352E",
            wavePhase: theta + Math.PI * 0.4, scale: 1.0, cloth: "#F4EFE2"
        });
    } else if (animation === "townspeople-wave") {
        // Pitched terracotta village roof ridge emerging above brown floodwater
        ctx.fillStyle = "#8C4A33";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(8, wy + 1);
        ctx.lineTo(18, 35);
        ctx.lineTo(46, 35);
        ctx.lineTo(56, wy + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Roof tile rows
        ctx.strokeStyle = "#623222";
        ctx.lineWidth = 1.0;
        for (let ry = 40; ry < wy; ry += 4) {
            ctx.beginPath();
            ctx.moveTo(14 - (ry - 35) * 0.35, ry);
            ctx.lineTo(50 + (ry - 35) * 0.35, ry);
            ctx.stroke();
        }
        // Chimney stack
        ctx.fillStyle = "#7D6A5B";
        ctx.strokeStyle = INK;
        ctx.fillRect(42, 26, 7, 11);
        ctx.strokeRect(42, 26, 7, 11);
        // Two civilians waving a bright white sheet
        drawWavingPerson(ctx, cx - 9, 36, {
            coat: "#635141", head: "#DCAC87", hat: "#3B322A",
            wavePhase: theta, scale: 1.05, cloth: "#F5F0E3"
        });
        drawWavingPerson(ctx, cx + 6, 36, {
            coat: "#4F6472", head: "#D4A37E", hat: "#C4B499",
            wavePhase: theta + 0.9, scale: 1.02
        });
    } else {
        // Pitched 1950s grey slate roof with a UN-style olive-drab soldier waving
        ctx.fillStyle = "#525A61";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(9, wy + 1);
        ctx.lineTo(20, 34);
        ctx.lineTo(44, 34);
        ctx.lineTo(55, wy + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Shaded slate courses + ridge cap
        ctx.strokeStyle = "#3A4046";
        ctx.lineWidth = 1.0;
        for (let ry = 39; ry < wy; ry += 4) {
            ctx.beginPath();
            ctx.moveTo(16 - (ry - 34) * 0.38, ry);
            ctx.lineTo(48 + (ry - 34) * 0.38, ry);
            ctx.stroke();
        }
        ctx.strokeStyle = "#7A838A";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(20, 34);
        ctx.lineTo(44, 34);
        ctx.stroke();
        // Soldier in olive greatcoat & steel helmet waving a bright signal cloth
        drawWavingPerson(ctx, cx - 1, 35, {
            coat: "#5E6B47", head: "#DBAE88", hat: "#4A5838",
            wavePhase: theta, scale: 1.15, cloth: "#E8C558"
        });
    }

    // Small water foam flecks passing in front
    ctx.strokeStyle = rgba(FOAM, 0.72);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 16 + t * 8, wy + 4);
    ctx.lineTo(cx - 8 + t * 8, wy + 4);
    ctx.stroke();

    clearBorder(ctx, width, height, 2);
}

/**
 * Helper to draw a compact 1950s brick/plaster house used in `example-submerged` and `example-mud`.
 */
function drawExampleHouse(ctx, cx, baseY, { wetLine = true, mud = false, submerged = false, t = 0, theta = 0 }) {
    const bw = 42;
    const bh = 28;
    const x0 = cx - bw / 2;
    const y0 = baseY - bh;

    // Grounded mud deposit apron (post-flood)
    if (mud) {
        ctx.fillStyle = rgba(MUD_MID, 0.88);
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 3, 33, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(MUD_DARK, 0.65);
        ctx.beginPath();
        ctx.ellipse(cx - 3, baseY + 4, 24, 8, -0.05, 0, Math.PI * 2);
        ctx.fill();
    }

    // Wall body (1950s muted plaster & brick corner quoins)
    ctx.fillStyle = "#B8AE9B";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.fillRect(x0, y0, bw, bh);
    ctx.strokeRect(x0, y0, bw, bh);

    // Side shadow wall for 3/4 depth
    ctx.fillStyle = "#8C8270";
    ctx.fillRect(x0 + bw - 10, y0, 10, bh);

    // Door & windows
    ctx.fillStyle = "#4A3A2C";
    ctx.fillRect(cx - 5, baseY - 13, 9, 13);
    ctx.fillStyle = "#2E353B";
    ctx.fillRect(x0 + 5, y0 + 6, 8, 7);
    ctx.fillRect(x0 + 21, y0 + 6, 8, 7);
    // Subtle warm window panes
    ctx.fillStyle = "#C9A55A";
    ctx.fillRect(x0 + 6, y0 + 7, 2.8, 5);
    ctx.fillRect(x0 + 22, y0 + 7, 2.8, 5);

    // High-water wet line stain across lower half of the walls & doorway
    if (wetLine) {
        const wlH = 12;
        const grad = ctx.createLinearGradient(0, baseY - wlH, 0, baseY);
        grad.addColorStop(0, "rgba(74, 52, 29, 0.08)");
        grad.addColorStop(0.22, "rgba(58, 42, 24, 0.68)");
        grad.addColorStop(1, "rgba(42, 29, 16, 0.78)");
        ctx.fillStyle = grad;
        ctx.fillRect(x0 + 1, baseY - wlH, bw - 2, wlH);
        // Dark tide mark crust line
        ctx.strokeStyle = "rgba(46, 32, 18, 0.85)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x0 + 1, baseY - wlH + 1.5);
        ctx.lineTo(x0 + bw - 1, baseY - wlH + 1.5);
        ctx.stroke();
    }

    // Pitched slate roof
    ctx.fillStyle = "#5A554E";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x0 - 4, y0 + 1);
    ctx.lineTo(cx - 2, y0 - 15);
    ctx.lineTo(x0 + bw + 4, y0 + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Sunlit left roof highlight
    ctx.fillStyle = "#726C63";
    ctx.beginPath();
    ctx.moveTo(x0 - 3, y0 + 1);
    ctx.lineTo(cx - 2, y0 - 14);
    ctx.lineTo(cx - 2, y0 + 1);
    ctx.closePath();
    ctx.fill();

    // Submerged brown floodwater lapping around the footprint
    if (submerged) {
        ctx.fillStyle = rgba(WATER_BROWN, 0.60);
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 1, 34, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(WATER_BROWN, 0.56);
        ctx.fillRect(x0 - 1, baseY - 8, bw + 2, 10);
        // Animated foam ripple rings hugging building base
        for (let i = 0; i < 2; i++) {
            const p = (t + i * 0.5) % 1;
            drawFoamRing(ctx, cx, baseY + 1, 25 + p * 8, 9.5 + p * 3.5, Math.sin(p * Math.PI) * 0.80, 1.4, FOAM);
        }
        ctx.strokeStyle = rgba(FOAM, 0.78);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x0 - 2, baseY - 6 + Math.sin(theta) * 0.8);
        ctx.lineTo(x0 + bw + 2, baseY - 6 - Math.sin(theta) * 0.8);
        ctx.stroke();
    }
}

/**
 * Draw one frame of `n-flood-building` (80x80, strict 2 px zero-alpha border).
 * Animations: `standing-water`, `wet-line`, `mud-after`, `example-submerged`, `example-mud`.
 */
export function drawFloodBuilding(ctx, { animation = "example-submerged", frame = 0, frames = 4, width = 80, height = 80 } = {}) {
    const { t, theta, f } = loopPhase(frame, frames);
    const cx = width * 0.5;
    const baseY = height * 0.66;
    ctx.clearRect(0, 0, width, height);

    if (animation === "standing-water") {
        // Standalone reusable water skirt for placing under any building
        ctx.fillStyle = rgba(WATER_BROWN, 0.58);
        ctx.beginPath();
        ctx.roundRect(8, 22, 64, 42, 18);
        ctx.fill();
        // Cut softer translucent interior so building foundations stay readable
        ctx.strokeStyle = rgba(FOAM, 0.74);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(14 + Math.sin(theta) * 1.2, 27, 52, 32, 12);
        ctx.stroke();
        drawFoamRing(ctx, cx, 43, 30 + Math.sin(theta) * 1.8, 17 + Math.cos(theta) * 1.0, 0.72, 1.3, FOAM);
    } else if (animation === "wet-line") {
        // Standalone reusable high-water wet stain overlay (frame 0: low, frame 1: high)
        const wlH = f === 0 ? 11 : 19;
        const x0 = 16;
        const w = 48;
        const grad = ctx.createLinearGradient(0, baseY - wlH, 0, baseY + 2);
        grad.addColorStop(0, "rgba(62, 44, 24, 0.12)");
        grad.addColorStop(0.18, "rgba(52, 37, 20, 0.72)");
        grad.addColorStop(1, "rgba(38, 26, 14, 0.80)");
        ctx.fillStyle = grad;
        ctx.fillRect(x0, baseY - wlH, w, wlH + 2);
        ctx.strokeStyle = "rgba(34, 24, 13, 0.90)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x0, baseY - wlH + 1);
        ctx.lineTo(x0 + w, baseY - wlH + 1);
        ctx.stroke();
    } else if (animation === "mud-after") {
        // Standalone receding silt/mud apron (frame 0: fresh wet mud, frame 1: cracked dry silt)
        const isDry = f === 1;
        ctx.fillStyle = isDry ? "rgba(124, 102, 74, 0.82)" : "rgba(74, 53, 32, 0.86)";
        ctx.beginPath();
        ctx.ellipse(cx, 48, 32, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isDry ? "rgba(148, 124, 92, 0.56)" : "rgba(52, 37, 21, 0.62)";
        ctx.beginPath();
        ctx.ellipse(cx + 3, 49, 21, 11, 0.12, 0, Math.PI * 2);
        ctx.fill();
        if (isDry) {
            // Dried mudflat shrinkage cracks
            ctx.strokeStyle = "rgba(60, 44, 26, 0.78)";
            ctx.lineWidth = 1.1;
            const cracks = [
                [26, 44, 34, 50], [34, 50, 44, 46], [44, 46, 54, 52],
                [38, 39, 34, 50], [44, 46, 49, 39], [28, 54, 39, 58]
            ];
            for (const [x1, y1, x2, y2] of cracks) {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
            }
        } else {
            // Wet glossy silt puddles
            ctx.strokeStyle = "rgba(218, 202, 174, 0.38)";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(cx - 8, 45, 7, 3, -0.1, 0, Math.PI * 2);
            ctx.stroke();
        }
    } else if (animation === "example-mud") {
        drawExampleHouse(ctx, cx, baseY, { wetLine: true, mud: true, submerged: false, t, theta });
        if (f === 1) {
            // Dry mud cracks around doorstep on frame 1
            ctx.strokeStyle = "rgba(48, 34, 20, 0.78)";
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(cx - 18, baseY + 6);
            ctx.lineTo(cx - 8, baseY + 9);
            ctx.lineTo(cx + 3, baseY + 6);
            ctx.moveTo(cx + 12, baseY + 4);
            ctx.lineTo(cx + 20, baseY + 8);
            ctx.stroke();
        }
    } else {
        drawExampleHouse(ctx, cx, baseY, { wetLine: true, mud: false, submerged: true, t, theta });
    }

    clearBorder(ctx, width, height, 2);
}

/**
 * Draw one frame of `n-flood-dike` (80x64, strict 2 px zero-alpha border).
 * Earth-and-sandbag 1950s flood dike holding high brown water on the left:
 *  - `intact`: 4 seamless loop frames
 *  - `seep`: 4 seamless loop frames (dark wet spots + trickling rivulets)
 *  - `break`: 6 non-looping breach progression frames (bulge -> crack -> collapse -> gap)
 *  - `pour`: 6 seamless loop frames (foaming torrent roaring through the breach)
 */
export function drawFloodDike(ctx, { animation = "intact", frame = 0, frames = 4, width = 80, height = 64 } = {}) {
    const isBreak = animation === "break";
    const isPour = animation === "pour";
    const isSeep = animation === "seep";
    const { t, theta, f, total } = loopPhase(frame, frames);
    const prog = isBreak ? (total > 1 ? f / (total - 1) : 1) : 0;

    ctx.clearRect(0, 0, width, height);

    // High brown floodwater backed up on the left (upstream) side
    ctx.fillStyle = rgba(WATER_BROWN, 0.80);
    ctx.beginPath();
    ctx.roundRect(4, 14, 34, 38, 8);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
        const wy = 20 + i * 11;
        ctx.strokeStyle = rgba(FOAM, 0.45 + 0.15 * Math.sin(theta + i * 2));
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(8, wy + Math.sin(theta + i) * 1.2);
        ctx.lineTo(28, wy + Math.cos(theta + i) * 1.2);
        ctx.stroke();
    }

    // Earthen berm backbone (center x ≈ 38), split open during late `break` and `pour`
    const gapHalf = isPour ? 12 : isBreak ? smoothstep(0.32, 1.0, prog) * 12 : 0;
    const drawBermSegment = (yTop, yBot) => {
        if (yBot - yTop <= 1) return;
        // Sloped packed earth embankment
        ctx.fillStyle = "#7D684A";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(27, yTop);
        ctx.lineTo(48, yTop);
        ctx.lineTo(50, yBot);
        ctx.lineTo(25, yBot);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Crown burlap sandbag courses
        const bags = Math.max(1, Math.floor((yBot - yTop) / 6));
        for (let i = 0; i < bags; i++) {
            const by = yTop + 2 + i * ((yBot - yTop - 4) / Math.max(1, bags));
            ctx.fillStyle = isSeep && i % 2 === 0 ? "#8A7656" : "#B2A07C";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.roundRect(32, by, 10, 4.6, 2);
            ctx.fill();
            ctx.stroke();
        }
        // Timber reinforcement stakes
        ctx.fillStyle = "#4F3B27";
        ctx.fillRect(43, yTop + 2, 2.2, Math.max(2, yBot - yTop - 4));
    };

    const topY = 8;
    const botY = 56;
    const midY = 32;
    if (gapHalf < 1) {
        drawBermSegment(topY, botY);
    } else {
        drawBermSegment(topY, midY - gapHalf);
        drawBermSegment(midY + gapHalf, botY);
    }

    // Specific animation detail per dike stage
    if (isSeep) {
        // Dark wet saturation blotches & small brown rivulets trickling out the dry right toe
        ctx.fillStyle = rgba(MUD_DARK, 0.72);
        ctx.beginPath();
        ctx.ellipse(47, 26, 4.5, 5.5, 0, 0, Math.PI * 2);
        ctx.ellipse(48, 40, 4.0, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 2; i++) {
            const ry = i === 0 ? 26 : 40;
            const len = 10 + Math.sin(theta + i * 2) * 3.5;
            ctx.strokeStyle = rgba(SILT, 0.88);
            ctx.lineWidth = 2.0;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(47, ry);
            ctx.quadraticCurveTo(53, ry + 1.5, 47 + len, ry + 3);
            ctx.stroke();
            drawFoamRing(ctx, 47 + len, ry + 3, 2.5 + t * 2, 1.4, (1 - t) * 0.65, 1.0, FOAM);
        }
    } else if (isBreak) {
        // Dark breach crack widening + tumbling burlap sandbags & flying brown silt spray
        if (prog < 0.5) {
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.6 + prog * 3.2;
            ctx.beginPath();
            ctx.moveTo(31, midY - 2);
            ctx.lineTo(39, midY + 1);
            ctx.lineTo(46, midY - 1);
            ctx.stroke();
        }
        // Tumbling displaced sandbags being swept right
        for (let b = 0; b < 4; b++) {
            const bx = 35 + prog * (14 + b * 6.5);
            const by = midY + ((b % 2 === 0 ? -1 : 1) * (3 + b * 2.2) * (0.4 + prog * 0.6));
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate(prog * (b % 2 === 0 ? 1.4 : -1.2));
            ctx.fillStyle = "#9D8B68";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.roundRect(-4.2, -2.2, 8.4, 4.4, 1.5);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
        // Initial burst plume erupting through the opening
        const plumeA = clamp01(prog * 1.4);
        ctx.fillStyle = rgba(WATER_BROWN, 0.78 * plumeA);
        ctx.beginPath();
        ctx.ellipse(42 + prog * 14, midY, 8 + prog * 15, 5 + prog * 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(FOAM, 0.85 * plumeA);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(43 + prog * 14, midY, 6 + prog * 9, -0.9, 0.9);
        ctx.stroke();
    } else if (isPour) {
        // Raging foaming spillway torrent roaring cleanly through the breached dike
        const surge = Math.sin(theta) * 1.8;
        const grad = ctx.createLinearGradient(28, midY, 75, midY);
        grad.addColorStop(0, "rgba(72, 50, 26, 0.92)");
        grad.addColorStop(0.45, "rgba(128, 98, 62, 0.88)");
        grad.addColorStop(1, "rgba(182, 158, 122, 0.35)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(26, midY - 10);
        ctx.quadraticCurveTo(44, midY - 12 - surge * 0.4, 74, midY - 22);
        ctx.lineTo(74, midY + 22);
        ctx.quadraticCurveTo(44, midY + 12 + surge * 0.4, 26, midY + 10);
        ctx.closePath();
        ctx.fill();
        // Fast white foam streaks shooting eastward
        ctx.lineCap = "round";
        for (let i = 0; i < 6; i++) {
            const p = (t + i / 6) % 1;
            const x0 = 28 + p * 36;
            const spread = lerp(6, 17, p);
            const fy = midY + ((i - 2.5) / 2.5) * spread;
            ctx.strokeStyle = rgba(FOAM, Math.sin(p * Math.PI) * 0.92);
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            ctx.moveTo(x0, fy);
            ctx.lineTo(x0 + 8, fy + ((i - 2.5) * 0.55));
            ctx.stroke();
        }
        // Churning irregular foam crest & tumbling spray right at the breach lip
        for (let j = 0; j < 5; j++) {
            const wy = midY - 9 + j * 4.5 + Math.sin(theta + j * 1.7) * 1.4;
            const wx = 35 + Math.cos(theta + j * 1.3) * 2.4 + (j % 2) * 3;
            ctx.fillStyle = rgba(FOAM, 0.62 + 0.24 * Math.sin(theta + j * 2.1));
            ctx.beginPath();
            ctx.ellipse(wx, wy, 4.4, 2.3, 0.15 * (j - 2), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.strokeStyle = rgba(FOAM, 0.80);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(39, midY, 10.5, -1.05, 1.05);
        ctx.stroke();
    }

    clearBorder(ctx, width, height, 2);
}
