export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(54, 60, 36, 12);
  } else {
    ctx.fillStyle = "#654321";
    ctx.fillRect(20, 44, 104, 44);
    ctx.fillStyle = "#3f6212";
    ctx.fillRect(20, 36, 104, 12);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(24, 60, 96, 14);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(24, 78, 96, 6);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(66, 20, 12, 16);
  }
  ctx.restore();
}
