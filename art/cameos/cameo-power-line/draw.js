export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(36, 36, 12, 8);
    ctx.fillRect(96, 36, 12, 8);
  } else {
    ctx.strokeStyle = "#14181c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(42, 86); ctx.lineTo(42, 26); ctx.moveTo(26, 36); ctx.lineTo(58, 36);
    ctx.moveTo(102, 86); ctx.lineTo(102, 26); ctx.moveTo(86, 36); ctx.lineTo(118, 36);
    ctx.stroke();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 86); ctx.lineTo(42, 26); ctx.moveTo(26, 36); ctx.lineTo(58, 36);
    ctx.moveTo(102, 86); ctx.lineTo(102, 26); ctx.moveTo(86, 36); ctx.lineTo(118, 36);
    ctx.stroke();
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(42, 36); ctx.quadraticCurveTo(72, 62, 102, 36);
    ctx.moveTo(28, 38); ctx.quadraticCurveTo(72, 68, 116, 38);
    ctx.stroke();
  }
  ctx.restore();
}
