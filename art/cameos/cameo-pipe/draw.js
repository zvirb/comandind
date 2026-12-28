export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(46, 42, 12, 24);
    ctx.fillRect(86, 42, 12, 24);
  } else {
    ctx.fillStyle = "#1f2429";
    ctx.fillRect(18, 44, 108, 22);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(18, 46, 108, 18);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(18, 48, 108, 5);
    ctx.fillStyle = "#334155";
    ctx.fillRect(44, 40, 14, 30);
    ctx.fillRect(86, 40, 14, 30);
    ctx.fillStyle = "#d97706";
    ctx.beginPath();
    ctx.arc(72, 55, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#475569";
    ctx.fillRect(36, 66, 10, 22);
    ctx.fillRect(98, 66, 10, 22);
  }
  ctx.restore();
}
