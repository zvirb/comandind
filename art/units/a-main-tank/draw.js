// Placeholder art that exercises the atlas pipeline. The real sprite is row GA-U09.
export function drawFrame(ctx, { layer, angle, frame, frames, width, height }) {
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);

    if (layer === "team") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-6, -8, 12, 18);
        ctx.fillStyle = "#b0b0b0";
        ctx.fillRect(-4, -3, 8, 8);
        return;
    }

    for (const x of [-11, 6]) {
        ctx.fillStyle = "#23262b";
        ctx.fillRect(x, -13, 5, 26);
        // Track links step backwards one quarter of their spacing per frame.
        ctx.fillStyle = "#6b7280";
        for (let y = -13 + (frame / frames) * 6; y < 12; y += 6) ctx.fillRect(x, y, 5, 2);
    }
    ctx.fillStyle = "#4b5563";
    ctx.fillRect(-7, -12, 14, 24);
    ctx.fillStyle = "#111827";
    ctx.fillRect(-1, -17, 2, 14);
}
