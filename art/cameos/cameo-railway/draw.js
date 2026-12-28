export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(36, 40, 38, 16);
  } else {
    ctx.fillStyle = "#5c4033";
    for (let x = 18; x <= 118; x += 16) ctx.fillRect(x, 76, 8, 12);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(16, 74, 112, 5);
    ctx.fillStyle = "#334155";
    ctx.fillRect(28, 36, 74, 34);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(88, 22, 12, 18);
    ctx.fillStyle = "#475569";
    ctx.fillRect(28, 28, 28, 12);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(102, 46, 12, 12);
    for (const x of [42, 68, 92]) {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(x, 72, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath(); ctx.arc(x, 72, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
