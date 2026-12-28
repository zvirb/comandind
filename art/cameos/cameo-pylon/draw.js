export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(64, 42, 16, 12);
    ctx.fillRect(42, 34, 60, 4);
  } else {
    ctx.strokeStyle = "#181d22";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(52, 90); ctx.lineTo(68, 18); ctx.lineTo(76, 18); ctx.lineTo(92, 90);
    ctx.moveTo(34, 34); ctx.lineTo(110, 34);
    ctx.moveTo(42, 54); ctx.lineTo(102, 54);
    ctx.stroke();
    ctx.strokeStyle = "#8a96a3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(52, 90); ctx.lineTo(68, 18); ctx.lineTo(76, 18); ctx.lineTo(92, 90);
    ctx.moveTo(34, 34); ctx.lineTo(110, 34);
    ctx.moveTo(42, 54); ctx.lineTo(102, 54);
    ctx.moveTo(56, 72); ctx.lineTo(88, 72);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    for (const x of [36, 108]) ctx.fillRect(x - 3, 34, 6, 9);
    for (const x of [44, 100]) ctx.fillRect(x - 3, 54, 6, 9);
    ctx.fillStyle = "#2b3036";
    ctx.fillRect(44, 86, 16, 8);
    ctx.fillRect(84, 86, 16, 8);
  }
  ctx.restore();
}
