export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(46, 46, 52, 16);
  } else {
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(26, 54); ctx.lineTo(118, 54); ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.moveTo(20, 54); ctx.lineTo(42, 36); ctx.lineTo(42, 72); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(124, 54); ctx.lineTo(102, 36); ctx.lineTo(102, 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(58, 34, 6, 40);
    ctx.fillRect(80, 34, 6, 40);
  }
  ctx.restore();
}
