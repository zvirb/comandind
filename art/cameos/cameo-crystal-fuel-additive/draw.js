export function drawFrame(ctx, { layer }) {
  ctx.save();
  if (layer === "team") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, 56, 48, 12);
  } else {
    // 1950s steel diesel drum with amber fuel sight-drop and Cherenkovite shards.
    ctx.fillStyle = "#475569";
    ctx.fillRect(42, 22, 60, 66);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 22, 60, 66);

    // Drum top cap and reinforcing steel ribs.
    ctx.fillStyle = "#334155";
    ctx.fillRect(42, 36, 60, 6);
    ctx.fillRect(42, 69, 60, 6);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(50, 16, 14, 6);
    ctx.strokeRect(50, 16, 14, 6);

    // Amber diesel droplet emblem.
    ctx.fillStyle = "#d97706";
    ctx.beginPath();
    ctx.moveTo(72, 34);
    ctx.bezierCurveTo(58, 50, 56, 59, 56, 64);
    ctx.arc(72, 64, 16, Math.PI, 0, true);
    ctx.bezierCurveTo(88, 59, 86, 50, 72, 34);
    ctx.fill();

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(68, 61, 6, 0, Math.PI * 2);
    ctx.fill();

    // Bright cyan Cherenkovite crystal shards stirred into the fuel.
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(72, 46);
    ctx.lineTo(79, 58);
    ctx.lineTo(74, 70);
    ctx.lineTo(66, 60);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#bae6fd";
    ctx.beginPath();
    ctx.moveTo(72, 48);
    ctx.lineTo(75, 58);
    ctx.lineTo(71, 64);
    ctx.lineTo(69, 58);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(81, 48);
    ctx.lineTo(86, 54);
    ctx.lineTo(82, 60);
    ctx.lineTo(78, 54);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
