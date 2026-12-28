export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(52, 54, 40, 14);
  } else {
    ctx.fillStyle = "#475569";
    ctx.fillRect(44, 24, 56, 64);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 24, 56, 64);
    ctx.fillStyle = "#334155";
    ctx.fillRect(44, 38, 56, 6);
    ctx.fillRect(44, 68, 56, 6);
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.moveTo(72, 34);
    ctx.bezierCurveTo(60, 50, 58, 58, 58, 63);
    ctx.arc(72, 63, 14, Math.PI, 0, true);
    ctx.bezierCurveTo(86, 58, 84, 50, 72, 34);
    ctx.fill();
    ctx.fillStyle = "#4ade80";
    ctx.beginPath(); ctx.arc(67, 60, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
