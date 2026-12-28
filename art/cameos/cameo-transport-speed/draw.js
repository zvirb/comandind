export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(46, 30); ctx.lineTo(74, 54); ctx.lineTo(46, 78); ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = "#334155";
    ctx.fillRect(24, 24, 96, 60);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 96, 60);
    ctx.fillStyle = "#f59e0b";
    for (const dx of [38, 64]) {
      ctx.beginPath();
      ctx.moveTo(dx, 32); ctx.lineTo(dx + 24, 54); ctx.lineTo(dx, 76);
      ctx.lineTo(dx + 12, 76); ctx.lineTo(dx + 36, 54); ctx.lineTo(dx + 12, 32);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
