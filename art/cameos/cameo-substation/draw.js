export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(42, 42, 60, 12);
    ctx.fillRect(62, 60, 20, 16);
  } else {
    ctx.fillStyle = "#2b3036";
    ctx.fillRect(28, 76, 88, 12);
    ctx.fillStyle = "#48515c";
    ctx.fillRect(36, 40, 72, 38);
    ctx.strokeStyle = "#161a1f";
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 40, 72, 38);
    ctx.fillStyle = "#7a8592";
    for (const x of [48, 72, 96]) {
      ctx.fillRect(x - 4, 20, 8, 22);
      ctx.fillStyle = "#b8c3cf";
      ctx.fillRect(x - 7, 24, 14, 4);
      ctx.fillRect(x - 7, 31, 14, 4);
      ctx.fillStyle = "#7a8592";
    }
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.moveTo(74, 49); ctx.lineTo(64, 63); ctx.lineTo(72, 63);
    ctx.lineTo(70, 75); ctx.lineTo(80, 61); ctx.lineTo(72, 61);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
