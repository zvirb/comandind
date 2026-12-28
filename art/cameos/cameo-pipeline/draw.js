export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(58, 40, 28, 10);
  } else {
    ctx.fillStyle = "#1f2429";
    ctx.fillRect(16, 48, 112, 20);
    ctx.fillStyle = "#6b7280";
    ctx.fillRect(16, 50, 112, 16);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(16, 52, 112, 4);
    ctx.fillStyle = "#374151";
    ctx.fillRect(40, 44, 12, 28);
    ctx.fillRect(92, 44, 12, 28);
    ctx.fillStyle = "#b45309";
    ctx.fillRect(66, 30, 12, 16);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(60, 26, 24, 6);
    ctx.fillStyle = "#4b5563";
    ctx.fillRect(28, 68, 10, 20);
    ctx.fillRect(106, 68, 10, 20);
  }
  ctx.restore();
}
