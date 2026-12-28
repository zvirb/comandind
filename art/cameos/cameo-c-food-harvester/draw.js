export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(38, 34, 42, 22);
    ctx.fillRect(86, 44, 18, 12);
  } else {
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(28, 66, 88, 16);
    ctx.fillStyle = "#475569";
    ctx.fillRect(32, 36, 52, 32);
    ctx.fillStyle = "#eab308";
    ctx.fillRect(36, 26, 38, 12);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(84, 40, 22, 22);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(106, 50, 14, 18);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 36, 52, 32);
    for (const x of [42, 62, 82, 102]) {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(x, 76, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
