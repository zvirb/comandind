export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(44, 42, 56, 20);
  } else {
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(72, 18); ctx.lineTo(108, 32); ctx.lineTo(102, 68);
    ctx.lineTo(72, 90); ctx.lineTo(42, 68); ctx.lineTo(36, 32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(52, 48, 40, 14);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(56, 52, 32, 6);
  }
  ctx.restore();
}
