/**
 * Shared deterministic Canvas2D helpers for GV28 (PL01–PL12) 1950s pollution & cleanup sprites.
 * Zero DOM, zero Math.random(), consistent DS13 upper-left key light, strict 2 px zero-alpha border.
 */

export function hash(i, seed = 29) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function clamp(v, lo = 0, hi = 1) {
    return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function phaseOf(frame, frames) {
    const total = Math.max(1, frames || 1);
    const f = ((frame % total) + total) % total;
    return (f / total) * Math.PI * 2;
}

export function tOf(frame, frames) {
    const total = Math.max(1, frames || 1);
    return (((frame % total) + total) % total) / total;
}

/** Strict 2 px zero-alpha outer border so atlas frames never clip in QA views. */
export function clearBorder2px(ctx, w, h) {
    ctx.clearRect(0, 0, w, 2);
    ctx.clearRect(0, h - 2, w, 2);
    ctx.clearRect(0, 0, 2, h);
    ctx.clearRect(w - 2, 0, 2, h);
}

/** Soft dark elliptical contact shadow anchored beneath an object. */
export function drawShadow(ctx, cx, cy, rx, ry, alpha = 0.34) {
    const r = Math.max(rx, ry, 1);
    const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
    grad.addColorStop(0, `rgba(12, 16, 20, ${alpha})`);
    grad.addColorStop(0.68, `rgba(12, 16, 20, ${alpha * 0.5})`);
    grad.addColorStop(1, "rgba(12, 16, 20, 0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / r);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

/** Upper-left lit rectangle following DS13 lighting rules. */
export function drawLitRect(ctx, x, y, w, h, base, hi, lo, stroke = "rgba(16, 20, 24, 0.68)") {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, hi);
    g.addColorStop(0.45, base);
    g.addColorStop(1, lo);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.85;
        ctx.strokeRect(x + 0.25, y + 0.25, w - 0.5, h - 0.5);
    }
}

export function drawSmokePuff(ctx, x, y, r, rgb = "62, 56, 46", alpha = 0.42) {
    const g = ctx.createRadialGradient(x - r * 0.22, y - r * 0.22, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(0.65, `rgba(${rgb}, ${alpha * 0.52})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * Draw a readable 1950s civilian/inspector figure anchored at feet (cx, footY).
 * Strictly restrained, dignified, ZERO blood. Supports cloth face mask & handkerchief.
 */
export function drawCivilian1950(ctx, cx, footY, opts = {}) {
    const {
        scale = 1,
        coat = "#5C646B",
        coatHi = "#7A848C",
        coatLo = "#3D444A",
        trousers = "#3B4046",
        hat = "#44494E",
        hatBand = "#24282C",
        hatStyle = "fedora", // "fedora" | "flatcap" | "cloche" | "none"
        hair = "#3B2F26",
        skin = "#E2BE9F",
        boots = "#22201E",
        skirt = false,
        mask = false,
        handkerchief = false,
        headTilt = 0,
        stoop = 0,
        stride = 0,
        leftArm = "idle",   // "idle" | "mouth" | "wall" | "bag" | "case" | "rake" | "clip"
        rightArm = "idle",
        outline = "rgba(15, 18, 22, 0.78)"
    } = opts;

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(scale, scale);

    drawShadow(ctx, 1.0, 0.3, 5.8, 2.2, 0.34);

    // Legs & shoes
    const legL = -2.2 + stride * 2.4;
    const legR = 2.2 - stride * 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const lx of [legL, legR]) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = skirt ? 3.2 : 3.9;
        ctx.beginPath();
        ctx.moveTo(lx * 0.65, -7.8);
        ctx.lineTo(lx, -1.2);
        ctx.stroke();

        ctx.strokeStyle = skirt ? skin : trousers;
        ctx.lineWidth = skirt ? 2.0 : 2.5;
        ctx.stroke();

        ctx.fillStyle = boots;
        ctx.beginPath();
        ctx.ellipse(lx + 0.5, -0.8, 2.1, 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Coat / torso with gentle stoop
    ctx.save();
    ctx.translate(stoop * 1.4, Math.abs(stoop) * 0.6);
    ctx.rotate(stoop * 0.14);

    const torsoY = -17.5;
    if (skirt) {
        ctx.fillStyle = outline;
        ctx.beginPath();
        ctx.moveTo(-4.4, torsoY);
        ctx.lineTo(4.4, torsoY);
        ctx.lineTo(6.2, -5.0);
        ctx.lineTo(-6.2, -5.0);
        ctx.closePath();
        ctx.fill();
        const cg = ctx.createLinearGradient(-5, torsoY, 5, -5);
        cg.addColorStop(0, coatHi);
        cg.addColorStop(0.5, coat);
        cg.addColorStop(1, coatLo);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(-3.6, torsoY + 0.7);
        ctx.lineTo(3.6, torsoY + 0.7);
        ctx.lineTo(5.3, -5.6);
        ctx.lineTo(-5.3, -5.6);
        ctx.closePath();
        ctx.fill();
    } else {
        ctx.fillStyle = outline;
        ctx.fillRect(-4.5, torsoY - 0.6, 9.0, 12.2);
        drawLitRect(ctx, -3.8, torsoY, 7.6, 11.0, coat, coatHi, coatLo, null);
        // Lapel seam + buttons
        ctx.fillStyle = "rgba(20, 24, 28, 0.42)";
        ctx.fillRect(-0.4, torsoY + 1.2, 0.9, 9.5);
        ctx.fillStyle = "#1E2226";
        ctx.fillRect(-0.4, torsoY + 3.2, 0.9, 0.9);
        ctx.fillRect(-0.4, torsoY + 6.0, 0.9, 0.9);
    }

    // Belt detail
    ctx.fillStyle = coatLo;
    ctx.fillRect(-3.9, torsoY + 6.6, 7.8, 1.3);

    const drawArm = (side, pose) => {
        const sx = side * 3.9;
        const sy = torsoY + 1.6;
        let ex = sx + side * 1.4;
        let ey = sy + 4.4;
        let hx = sx + side * 1.5;
        let hy = sy + 8.1;
        if (pose === "mouth") {
            ex = sx + side * 1.8;
            ey = sy + 0.4;
            hx = side * 0.8;
            hy = torsoY - 1.6;
        } else if (pose === "wall") {
            ex = sx + side * 3.2;
            ey = sy - 0.8;
            hx = sx + side * 6.8;
            hy = sy - 0.4;
        } else if (pose === "bag") {
            ex = sx + side * 1.3;
            ey = sy + 4.2;
            hx = sx + side * 1.6;
            hy = sy + 7.2;
        } else if (pose === "case") {
            ex = sx + side * 1.5;
            ey = sy + 4.0;
            hx = sx + side * 1.8;
            hy = sy + 7.4;
        } else if (pose === "clip") {
            ex = sx + side * 2.3;
            ey = sy + 1.8;
            hx = sx + side * 4.4;
            hy = sy - 0.6;
        } else if (pose === "rake") {
            ex = sx + side * 2.6;
            ey = sy + 2.4;
            hx = sx + side * 4.6;
            hy = sy + 3.4;
        }

        ctx.strokeStyle = outline;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.strokeStyle = side < 0 ? coatHi : coatLo;
        ctx.lineWidth = 2.1;
        ctx.stroke();

        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(hx, hy, 1.35, 0, Math.PI * 2);
        ctx.fill();

        if (pose === "mouth" && handkerchief) {
            // Clean white folded handkerchief (STRICTLY zero blood)
            ctx.fillStyle = "#F4F2EC";
            ctx.strokeStyle = "rgba(70, 74, 80, 0.55)";
            ctx.lineWidth = 0.65;
            ctx.beginPath();
            ctx.roundRect(hx - 2.3, hy - 1.6, 4.6, 3.2, 0.8);
            ctx.fill();
            ctx.stroke();
        }
    };

    // Draw head before "mouth" arm so handkerchief rests in front
    const hy = torsoY - 3.6;
    ctx.save();
    ctx.translate(0, hy);
    ctx.rotate(headTilt);

    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, 0, 2.9, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = "#221E1C";
    ctx.fillRect(-1.3, -0.4, 0.8, 0.8);
    ctx.fillRect(0.6, -0.4, 0.8, 0.8);

    // Optional 1950s gauze/cloth protective mask
    if (mask) {
        ctx.fillStyle = "#EFECE4";
        ctx.strokeStyle = "rgba(80, 82, 76, 0.62)";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.roundRect(-2.4, 0.4, 4.8, 2.3, 0.7);
        ctx.fill();
        ctx.stroke();
        // Mask tie strings
        ctx.strokeStyle = "rgba(220, 218, 210, 0.8)";
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(-2.4, 1.0);
        ctx.lineTo(-3.2, 0.4);
        ctx.moveTo(2.4, 1.0);
        ctx.lineTo(3.2, 0.4);
        ctx.stroke();
    } else {
        // Subtle calm mouth line
        ctx.strokeStyle = "rgba(96, 62, 48, 0.65)";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(-0.9, 1.4);
        ctx.lineTo(0.9, 1.4);
        ctx.stroke();
    }

    // Period 1950s hats / hair
    if (hatStyle === "fedora") {
        ctx.fillStyle = outline;
        ctx.beginPath();
        ctx.ellipse(0, -1.6, 5.1, 1.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hat;
        ctx.beginPath();
        ctx.ellipse(0, -1.7, 4.6, 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-3.0, -4.6, 6.0, 2.9);
        ctx.fillStyle = hatBand;
        ctx.fillRect(-3.0, -2.5, 6.0, 0.8);
    } else if (hatStyle === "flatcap") {
        ctx.fillStyle = hat;
        ctx.beginPath();
        ctx.ellipse(0.3, -2.3, 3.8, 1.9, -0.08, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-3.2, -2.5, 7.2, 1.3);
        ctx.fillStyle = hatBand;
        ctx.fillRect(0.6, -1.6, 3.4, 0.9);
    } else if (hatStyle === "cloche") {
        ctx.fillStyle = hat;
        ctx.beginPath();
        ctx.ellipse(0, -1.6, 4.2, 2.6, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-4.1, -1.8, 8.2, 1.1);
        ctx.fillStyle = hatBand;
        ctx.fillRect(-3.5, -2.1, 7.0, 0.65);
    } else {
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.arc(0, -1.1, 2.9, Math.PI, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();

    drawArm(-1, leftArm);
    drawArm(1, rightArm);

    ctx.restore();
    ctx.restore();
}

/** Small 1950s leather suitcase anchored at bottom-left (x, bottomY). */
export function drawSuitcase(ctx, x, bottomY, w = 10, h = 7.5, color = "#6C4A32", hi = "#8D6344", lo = "#4A3120") {
    drawLitRect(ctx, x, bottomY - h, w, h, color, hi, lo, "rgba(18, 16, 14, 0.78)");
    // Brass straps
    ctx.fillStyle = "#C4A35A";
    ctx.fillRect(x + 2, bottomY - h + 0.5, 1.1, h - 1);
    ctx.fillRect(x + w - 3.1, bottomY - h + 0.5, 1.1, h - 1);
    // Handle
    ctx.strokeStyle = "#3A281A";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.34, bottomY - h);
    ctx.lineTo(x + w * 0.34, bottomY - h - 2.0);
    ctx.lineTo(x + w * 0.66, bottomY - h - 2.0);
    ctx.lineTo(x + w * 0.66, bottomY - h);
    ctx.stroke();
}

/** Small subtle hazy tint vignette inside a sprite (never exceeds DS16 caps). */
export function drawHazeAura(ctx, cx, cy, rx, ry, rgb = "132, 114, 58", alpha = 0.22) {
    const r = Math.max(rx, ry, 1);
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(0.65, `rgba(${rgb}, ${alpha * 0.48})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / r);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
