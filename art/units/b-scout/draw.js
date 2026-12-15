// Placeholder art that exercises the atlas pipeline. The real sprite is row GB-U06.
export function drawFrame(ctx, { layer, angle, frame, animation, width, height }) {
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);

    if (layer === "team") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(5, 1);
        ctx.lineTo(-5, 1);
        ctx.closePath();
        ctx.fill();
        return;
    }

    ctx.fillStyle = "#1f2937";
    for (const [x, y] of [[-8, -8], [5, -8], [-8, 3], [5, 3]]) ctx.fillRect(x, y, 3, 6);
    ctx.fillStyle = "#9ca3af";
    ctx.fillRect(-5, -11, 10, 21);
    // Rear light blinks while moving.
    ctx.fillStyle = animation === "move" && frame === 1 ? "#fde047" : "#374151";
    ctx.fillRect(-2, 6, 4, 3);
}
