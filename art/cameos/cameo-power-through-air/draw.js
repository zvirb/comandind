export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(72, 54, 10, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 4;
    for (const r of [20, 34, 48]) {
      ctx.beginPath();
      ctx.arc(72, 54, r, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(72, 54, r, Math.PI * 0.22, Math.PI * 0.78);
      ctx.stroke();
    }
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(74, 34); ctx.lineTo(60, 56); ctx.lineTo(72, 56);
    ctx.lineTo(68, 74); ctx.lineTo(84, 52); ctx.lineTo(72, 52);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
