/**
 * Electric arcs and beams of the 2050 weapons and of crystal storms (DS16 §1).
 * The other gun flashes and shots are pictures made with scripts/art/hd/fx.
 * Everything points to the right, at twice its size in the game.
 */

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

/** The spark where an arc leaves its emitter, from the middle of the frame. */
export function drawArcFlash(ctx, { frame, width, height }) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(2, 2);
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
    ctx.restore();
}

/** The arc itself: a jagged bolt, then a straight beam. */
export function drawArcBeam(ctx, { frame, width, height }) {
    ctx.save();
    ctx.translate(width / 2 - 48, height / 2 - 48);
    ctx.scale(2, 2);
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
    ctx.restore();
}
