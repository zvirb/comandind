export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(62, 38, 20, 8);
  } else {
    ctx.fillStyle = "#1e3a5f";
    ctx.fillRect(18, 52, 108, 38);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 52); ctx.quadraticCurveTo(45, 44, 72, 52); ctx.quadraticCurveTo(99, 60, 126, 52);
    ctx.stroke();
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(20, 74); ctx.quadraticCurveTo(72, 60, 124, 74);
    ctx.stroke();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 74); ctx.quadraticCurveTo(72, 60, 124, 74);
    ctx.stroke();
    ctx.fillStyle = "#f97316";
    ctx.fillRect(66, 28, 12, 24);
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath(); ctx.arc(72, 26, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
