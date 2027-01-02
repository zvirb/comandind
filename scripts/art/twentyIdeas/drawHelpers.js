/**
 * Shared deterministic Canvas2D helpers for GV27 (C23 + WL01–WL20) 1950s sprite art.
 * Consistent upper-left key light (DS13), soft ground contact shadows, muted period palette,
 * zero blood, zero Math.random(), zero DOM dependencies.
 */

export function hash(i, seed = 17) {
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

/** Enforce a strict 2 px zero-alpha border so freestanding sprites never clip in QA views. */
export function clearBorder2px(ctx, w, h) {
    ctx.clearRect(0, 0, w, 2);
    ctx.clearRect(0, h - 2, w, 2);
    ctx.clearRect(0, 0, 2, h);
    ctx.clearRect(w - 2, 0, 2, h);
}

/** Soft dark elliptical contact shadow anchored under the object, pushed slightly down-right. */
export function drawShadow(ctx, cx, cy, rx, ry, alpha = 0.34) {
    const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, `rgba(12, 16, 20, ${alpha})`);
    grad.addColorStop(0.68, `rgba(12, 16, 20, ${alpha * 0.52})`);
    grad.addColorStop(1, "rgba(12, 16, 20, 0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(0.5, rx));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

/** Upper-left lit rounded box (classic 1950s painted steel / concrete / wood look). */
export function drawLitRect(ctx, x, y, w, h, base, hi, lo, stroke = "rgba(16, 20, 24, 0.72)") {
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

/** Three-layer flame tongue (red-orange outer, amber mid, pale yellow core). */
export function drawFlame(ctx, x, y, w, h, leanX = 0, leanY = 0, dirX = 0) {
    // dirX = 0 means vertical flame; ±1 means horizontal jet
    ctx.save();
    ctx.translate(x, y);
    if (dirX !== 0) {
        ctx.rotate(dirX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    }
    const layers = [
        { s: 1.0, c: "#C2410C" },
        { s: 0.76, c: "#F59E0B" },
        { s: 0.44, c: "#FEF08A" }
    ];
    for (const l of layers) {
        const lw = w * l.s;
        const lh = h * l.s;
        ctx.fillStyle = l.c;
        ctx.beginPath();
        ctx.moveTo(-lw, 0);
        ctx.quadraticCurveTo(-lw * 0.65, -lh * 0.52, leanX * l.s, -lh + leanY * l.s);
        ctx.quadraticCurveTo(lw * 0.65, -lh * 0.52, lw, 0);
        ctx.quadraticCurveTo(0, lw * 0.36, -lw, 0);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

export function drawSmokePuff(ctx, x, y, r, color = "40, 36, 32", alpha = 0.45) {
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(${color}, ${alpha})`);
    g.addColorStop(0.65, `rgba(${color}, ${alpha * 0.55})`);
    g.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * Draw a crisp, readable 1950s infantry soldier/volunteer figure anchored at feet (cx, footY).
 * Supports arm poses: "idle", "raise", "reach-l", "reach-r", "bucket", "wrench", "crouch".
 */
export function drawSoldier1950(ctx, cx, footY, opts = {}) {
    const {
        scale = 1,
        tunic = "#6B7455",
        tunicHi = "#88946D",
        tunicLo = "#464D38",
        trousers = "#4E5242",
        helmet = "#545D44",
        skin = "#E2BE9F",
        boots = "#24221F",
        leftArm = "idle",
        rightArm = "idle",
        stride = 0,
        crouch = false,
        capOnly = false,
        holdCloth = false,
        clothWave = 0,
        outline = "rgba(15, 18, 20, 0.78)"
    } = opts;

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(scale, scale);

    const drop = crouch ? 4.2 : 0;
    // Contact shadow
    drawShadow(ctx, 1.0, 0.2, 5.2, 2.1, 0.36);

    // Legs & boots
    const legL = -2.2 + stride * 2.1;
    const legR = 2.2 - stride * 2.1;
    ctx.strokeStyle = outline;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (crouch) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-2, -6 + drop);
        ctx.lineTo(-4.5, -2.5);
        ctx.lineTo(-2.5, -0.8);
        ctx.moveTo(2, -6 + drop);
        ctx.lineTo(4.0, -3.0);
        ctx.lineTo(2.8, -0.8);
        ctx.stroke();

        ctx.strokeStyle = trousers;
        ctx.lineWidth = 2.8;
        ctx.stroke();
    } else {
        for (const lx of [legL, legR]) {
            ctx.strokeStyle = outline;
            ctx.lineWidth = 4.0;
            ctx.beginPath();
            ctx.moveTo(lx * 0.6, -7.2);
            ctx.lineTo(lx, -1.2);
            ctx.stroke();

            ctx.strokeStyle = trousers;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.fillStyle = boots;
            ctx.beginPath();
            ctx.ellipse(lx + 0.5, -0.8, 2.0, 1.1, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Back torso (upper-left lit)
    const torsoY = -15.5 + drop;
    ctx.fillStyle = outline;
    ctx.fillRect(-4.1, torsoY - 0.6, 8.2, 9.6);
    drawLitRect(ctx, -3.5, torsoY, 7.0, 8.5, tunic, tunicHi, tunicLo, null);

    // Webbing belt & cross strap
    ctx.fillStyle = "#3B372B";
    ctx.fillRect(-3.5, torsoY + 5.6, 7.0, 1.4);
    ctx.fillStyle = "#C5A85C";
    ctx.fillRect(-0.8, torsoY + 5.7, 1.6, 1.2);

    // Helper for arms
    const paintArm = (side, pose) => {
        const sx = side * 3.6;
        const sy = torsoY + 1.4;
        let ex = sx + side * 1.4;
        let ey = sy + 3.8;
        let hx = sx + side * 1.6;
        let hy = sy + 7.2;
        if (pose === "raise") {
            ex = sx + side * 1.8;
            ey = sy - 3.6;
            hx = sx + side * 0.9;
            hy = sy - 8.4;
        } else if (pose === "reach-l") {
            ex = sx - 2.6;
            ey = sy - 1.5;
            hx = sx - 5.2;
            hy = sy - 3.0;
        } else if (pose === "reach-r") {
            ex = sx + 2.6;
            ey = sy - 1.2;
            hx = sx + 5.2;
            hy = sy - 2.2;
        } else if (pose === "bucket-l") {
            ex = sx - 2.2;
            ey = sy + 2.2;
            hx = sx - 5.2;
            hy = sy + 1.8;
        } else if (pose === "bucket-r") {
            ex = sx + 2.4;
            ey = sy + 2.2;
            hx = sx + 5.2;
            hy = sy + 1.6;
        } else if (pose === "wrench") {
            ex = sx + side * 2.8;
            ey = sy - 1.0 + clothWave * 2.2;
            hx = sx + side * 5.0;
            hy = sy + 1.5 + clothWave * 3.2;
        } else if (pose === "pry") {
            ex = sx + side * 2.2;
            ey = sy + 2.4;
            hx = sx + side * 4.4;
            hy = sy + 4.0 + clothWave * 1.4;
        }

        ctx.strokeStyle = outline;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.strokeStyle = side < 0 ? tunicHi : tunicLo;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(hx, hy, 1.35, 0, Math.PI * 2);
        ctx.fill();

        if (holdCloth && side > 0) {
            ctx.fillStyle = "#F4F2EA";
            ctx.strokeStyle = "rgba(30, 34, 38, 0.55)";
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.quadraticCurveTo(hx + 3.2, hy - 1.8 + clothWave * 2.0, hx + 6.0, hy + 0.5 + clothWave * 2.4);
            ctx.lineTo(hx + 4.8, hy + 4.2 + clothWave * 1.6);
            ctx.quadraticCurveTo(hx + 2.0, hy + 3.0, hx, hy + 2.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
    };

    paintArm(-1, leftArm);
    paintArm(1, rightArm);

    // Head
    const hy = torsoY - 3.3;
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(0, hy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, hy, 2.7, 0, Math.PI * 2);
    ctx.fill();
    // Subtle eyes dot
    ctx.fillStyle = "#231F1D";
    ctx.fillRect(-1.2, hy - 0.1, 0.8, 0.8);
    ctx.fillRect(0.6, hy - 0.1, 0.8, 0.8);

    // 1950s steel helmet or cloth field cap
    if (capOnly) {
        ctx.fillStyle = helmet;
        ctx.beginPath();
        ctx.ellipse(0, hy - 2.0, 3.4, 1.8, -0.05, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-3.2, hy - 2.2, 6.8, 1.2);
        ctx.fillStyle = "#2B2D24";
        ctx.fillRect(0.5, hy - 1.4, 3.2, 0.9);
    } else {
        ctx.fillStyle = outline;
        ctx.beginPath();
        ctx.ellipse(0, hy - 1.3, 4.3, 3.1, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        const hg = ctx.createLinearGradient(-3, hy - 4, 3, hy);
        hg.addColorStop(0, "#7C8767");
        hg.addColorStop(0.5, helmet);
        hg.addColorStop(1, "#33382A");
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.ellipse(0, hy - 1.4, 3.7, 2.7, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-4.0, hy - 1.6, 8.0, 1.2);
    }

    ctx.restore();
}
