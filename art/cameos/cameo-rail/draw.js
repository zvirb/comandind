export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(66, 24, 12, 10);
  } else {
    ctx.fillStyle = "#5c4033";
    for (let x = 22; x <= 116; x += 16) ctx.fillRect(x, 34, 8, 44);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(16, 42, 112, 6);
    ctx.fillRect(16, 64, 112, 6);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(16, 42, 112, 2);
    ctx.fillRect(16, 64, 112, 2);
  }
  ctx.restore();
}
