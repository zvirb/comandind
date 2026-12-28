export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(62, 34, 20, 10);
  } else {
    ctx.fillStyle = "#1e3a5f";
    ctx.fillRect(18, 48, 108, 42);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 48); ctx.quadraticCurveTo(45, 40, 72, 48); ctx.quadraticCurveTo(99, 56, 126, 48);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.fillRect(18, 64, 108, 16);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(18, 66, 108, 4);
    ctx.fillStyle = "#d97706";
    ctx.fillRect(44, 60, 12, 24);
    ctx.fillRect(88, 60, 12, 24);
    ctx.fillStyle = "#f97316";
    ctx.fillRect(66, 26, 12, 22);
  }
  ctx.restore();
}
