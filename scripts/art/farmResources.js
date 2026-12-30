/**
 * Deterministic Canvas2D generator for wheat fields (growing & cut), pasture
 * variants, tiered farm livestock, and wild herds per biome (GT07 / DS27 / Q21).
 *
 * 25 frames @ 48x48 (`anchor: [0.5, 0.65]`, `team: false`).
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const FARM_SIZE = 48;
const CONTOUR = "#141418";

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function groundShadow(ctx, cx, cy, rx, ry, alpha = 0.34) {
    ctx.fillStyle = `rgba(14, 16, 18, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx + 1, cy + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawTilledPlot(ctx, soilBase, furrowDark) {
    // Soft organic tilled soil patch with feathered edge (no harsh cartoon outline box)
    const grad = ctx.createRadialGradient(24, 27, 4, 24, 27, 21);
    grad.addColorStop(0, soilBase);
    grad.addColorStop(0.84, soilBase);
    grad.addColorStop(1, "rgba(62, 47, 30, 0.35)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(4, 13, 40, 29, 7);
    ctx.fill();

    // Alternating ridge-and-furrow troughs + sunlit crests
    for (let y = 17; y <= 38; y += 4.2) {
        ctx.strokeStyle = furrowDark;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(7, y);
        ctx.lineTo(41, y);
        ctx.stroke();
        ctx.strokeStyle = "rgba(182, 146, 98, 0.28)";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(7, y - 1.3);
        ctx.lineTo(41, y - 1.3);
        ctx.stroke();
    }
}

function drawWheatStalk(ctx, x, y, h, lean, color, headColor, thick = 1.3) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.4, y - h * 0.55, x + lean, y - h);
    ctx.stroke();
    if (headColor) {
        ctx.fillStyle = headColor;
        ctx.beginPath();
        ctx.ellipse(x + lean, y - h, 1.5, 2.8, lean * 0.08, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawWheatSheaf(ctx, cx, cy, tilt) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    groundShadow(ctx, 1.5, 4.2, 6.2, 2.5, 0.28);

    // Golden conical bound sheaf body (no thick black cartoon contour)
    const bodyGrad = ctx.createLinearGradient(-5, -6, 6, 4);
    bodyGrad.addColorStop(0, "#FACC15");
    bodyGrad.addColorStop(0.5, "#D49B1A");
    bodyGrad.addColorStop(1, "#8A5E10");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-5.5, -3.5);
    ctx.quadraticCurveTo(-0.5, -6.5, 5.5, -3.5);
    ctx.lineTo(6.8, 3);
    ctx.quadraticCurveTo(0, 5, -6.8, 3);
    ctx.closePath();
    ctx.fill();

    // Sunlit straw highlights
    ctx.strokeStyle = "rgba(254, 240, 138, 0.72)";
    ctx.lineWidth = 0.85;
    for (const dy of [-1.5, 0, 1.5]) {
        ctx.beginPath();
        ctx.moveTo(-4.8, dy);
        ctx.lineTo(5.2, dy - 0.5);
        ctx.stroke();
    }
    // Twine tie band
    ctx.fillStyle = "#5B3B1E";
    ctx.fillRect(-1.1, -4.4, 2.2, 8.8);
    ctx.restore();
}

function drawWheat(ctx, frame) {
    const f = Math.max(0, Math.min(5, frame | 0));
    drawTilledPlot(ctx, f >= 4 ? "#7E643A" : "#6D5432", "#4E3A20");

    if (f === 0) {
        // Cut stubble rows
        ctx.strokeStyle = "#C9A14A";
        ctx.lineWidth = 1.1;
        for (let row = 0; row < 5; row++) {
            const ry = 17 + row * 4.8;
            for (let col = 0; col < 10; col++) {
                const sx = 8 + col * 3.4 + (hash(row * 10 + col, 17) - 0.5) * 1.2;
                const h = 2.0 + hash(row * 10 + col, 31) * 1.8;
                ctx.beginPath();
                ctx.moveTo(sx, ry);
                ctx.lineTo(sx + (hash(col, row + 5) - 0.5) * 1.2, ry - h);
                ctx.stroke();
            }
        }
        return;
    }

    if (f === 5) {
        // Stubble + harvested bound golden sheaves
        ctx.strokeStyle = "#B9913E";
        ctx.lineWidth = 0.9;
        for (let i = 0; i < 24; i++) {
            const sx = 7 + hash(i, 71) * 34;
            const sy = 14 + hash(i, 89) * 23;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx, sy - 2.2);
            ctx.stroke();
        }
        drawWheatSheaf(ctx, 16, 25, -0.22);
        drawWheatSheaf(ctx, 31, 23, 0.18);
        drawWheatSheaf(ctx, 23, 33, 0.08);
        return;
    }

    // Growing stages 1..4
    const stalksPerRow = f === 1 ? 8 : f === 2 ? 10 : 12;
    const baseH = f === 1 ? 4.0 : f === 2 ? 7.2 : f === 3 ? 9.4 : 11.2;
    const stemColor = f === 1 ? "#5DB649" : f === 2 ? "#479E38" : f === 3 ? "#8AB030" : "#CA8A04";
    const tipColor = f === 1 ? "#8EE06B" : f === 2 ? "#6BC44E" : f === 3 ? "#D9D23A" : "#EAB308";

    for (let row = 0; row < 5; row++) {
        const ry = 18 + row * 4.6;
        for (let col = 0; col < stalksPerRow; col++) {
            const idx = row * 20 + col;
            const sx = 7 + (col / (stalksPerRow - 1)) * 34 + (hash(idx, 101 + f) - 0.5) * 1.4;
            const sy = ry + (hash(idx, 203 + f) - 0.5) * 1.0;
            const h = baseH + hash(idx, 307 + f) * (f === 1 ? 1.4 : 2.2);
            const lean = (f === 4 ? 2.0 : 0.6) + (hash(idx, 409 + f) - 0.45) * 2.0;
            const head = f >= 3 ? (f === 4 ? (idx % 2 === 0 ? "#FACC15" : "#EAB308") : tipColor) : null;
            drawWheatStalk(ctx, sx, sy, h, lean, stemColor, head, f === 1 ? 1.1 : 1.35);
        }
    }
    if (f === 4) {
        // Warm golden shimmer highlight across ripe wheat ears
        ctx.fillStyle = "rgba(250, 204, 21, 0.22)";
        ctx.beginPath();
        ctx.ellipse(24, 19, 17, 6.5, -0.05, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawFencePost(ctx, x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 1.5, y - 5, 3, 6.5);
    ctx.fillStyle = "rgba(218, 190, 152, 0.55)";
    ctx.fillRect(x - 1.5, y - 5, 3, 1.3);
    ctx.fillStyle = "rgba(40, 28, 16, 0.45)";
    ctx.fillRect(x + 0.5, y - 3.7, 1, 5.2);
}

function drawPasture(ctx, frame) {
    const f = Math.max(0, Math.min(3, frame | 0));
    const palettes = [
        { turf: "#5D8641", edge: "#4B6F33", patch: "#7F6A4A", tuft: "#7EB34D", fence: "#7A5230", rail: "#A4784B", railLow: "#4A321C" },
        { turf: "#AE9563", edge: "#917B4F", patch: "#90784D", tuft: "#9C9B4D", fence: "#8A6D4A", rail: "#B59A74", railLow: "#59452C" },
        { turf: "#CFD9DF", edge: "#B0BEC7", patch: "#9AA6AD", tuft: "#8DA18F", fence: "#6D5742", rail: "#907A64", railLow: "#3E3024" },
        { turf: "#518238", edge: "#3F692A", patch: "#6D5D42", tuft: "#7DC650", fence: "#6C4828", rail: "#9A6C42", railLow: "#3F2916" }
    ];
    const p = palettes[f];

    // Contoured paddock ground with soft edge bevel (no thick black border box)
    ctx.fillStyle = p.edge;
    ctx.beginPath();
    ctx.roundRect(4, 10, 40, 30, 7);
    ctx.fill();
    ctx.fillStyle = p.turf;
    ctx.beginPath();
    ctx.roundRect(5.5, 11.5, 37, 27, 6);
    ctx.fill();

    // Worn dirt patch in centre
    ctx.fillStyle = p.patch;
    ctx.beginPath();
    ctx.ellipse(22, 26, 10, 6.5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Grass / scrub / snow-grass tufts
    ctx.strokeStyle = p.tuft;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 12; i++) {
        const tx = 8 + hash(i, 51 + f * 7) * 32;
        const ty = 15 + hash(i, 97 + f * 13) * 20;
        ctx.beginPath();
        ctx.moveTo(tx, ty); ctx.lineTo(tx - 1.8, ty - 3.2);
        ctx.moveTo(tx, ty); ctx.lineTo(tx + 1.6, ty - 3.5);
        ctx.stroke();
    }

    // Two-tone split-rail timber fence (no heavy black outline)
    ctx.strokeStyle = p.railLow;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(6, 11.8); ctx.lineTo(42, 11.8);
    ctx.moveTo(6, 14.3); ctx.lineTo(42, 14.3);
    ctx.stroke();
    ctx.strokeStyle = p.rail;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(6, 11); ctx.lineTo(42, 11);
    ctx.moveTo(6, 13.5); ctx.lineTo(42, 13.5);
    ctx.stroke();

    // Side & front rails
    ctx.strokeStyle = p.rail;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 12, 36, 26);

    // Bevel-capped fence posts
    const xs = [6, 18, 30, 42];
    for (const px of xs) drawFencePost(ctx, px, 13, p.fence);
    for (const px of [6, 42]) drawFencePost(ctx, px, 25, p.fence);
    for (const px of xs) drawFencePost(ctx, px, 38, p.fence);

    if (f === 3) {
        // Upgraded trough & golden hay bale with soft shading
        groundShadow(ctx, 16.8, 24.5, 6.5, 3, 0.28);
        ctx.fillStyle = "#5B4026";
        ctx.fillRect(10, 20, 12, 5.5);
        ctx.fillStyle = "#8C653E";
        ctx.fillRect(10, 20, 12, 1.4);
        ctx.fillStyle = "#3BA4E6";
        ctx.fillRect(11.5, 21.6, 9, 2.6);

        groundShadow(ctx, 32.8, 27.5, 5.5, 3, 0.28);
        ctx.fillStyle = "#D4A018";
        ctx.fillRect(27, 22, 10, 6.5);
        ctx.fillStyle = "#F0C84C";
        ctx.fillRect(27, 22, 10, 2.0);
        ctx.strokeStyle = "#8A5E10";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(30, 22); ctx.lineTo(30, 28.5);
        ctx.moveTo(34, 22); ctx.lineTo(34, 28.5);
        ctx.stroke();
    }
}

export function drawSheep(ctx, x, y, phase, flip = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    groundShadow(ctx, 0, 4, 6.5, 2.8, 0.36);

    // Legs
    ctx.strokeStyle = "#242220";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.5, 1); ctx.lineTo(-3.5, 5);
    ctx.moveTo(-1, 1); ctx.lineTo(-1, 5);
    ctx.moveTo(2, 1); ctx.lineTo(2, 5);
    ctx.moveTo(4, 1); ctx.lineTo(4, 5);
    ctx.stroke();

    // Woolly body
    ctx.fillStyle = "#ECEAE1";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, -1, 6.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head bob on frame 1
    const hy = phase ? 1.0 : -1.4;
    ctx.fillStyle = "#3A3532";
    ctx.beginPath();
    ctx.ellipse(6.0, hy, 2.8, 2.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

export function drawHen(ctx, x, y, phase) {
    ctx.save();
    ctx.translate(x, y);
    groundShadow(ctx, 0, 2.5, 3.2, 1.4, 0.32);
    ctx.fillStyle = "#D9B382";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head + red comb
    const hx = phase ? 2.6 : 1.8;
    const hy = phase ? 0.6 : -2.2;
    ctx.fillStyle = "#EDE6D6";
    ctx.beginPath();
    ctx.arc(hx, hy, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#D9382E";
    ctx.fillRect(hx - 0.6, hy - 2.2, 1.2, 1.2);
    ctx.restore();
}

export function drawPig(ctx, x, y, phase, flip = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    groundShadow(ctx, 0, 4.5, 7, 2.8, 0.36);

    ctx.strokeStyle = "#8C5458";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, 1); ctx.lineTo(-4, 5.2);
    ctx.moveTo(0, 1); ctx.lineTo(0, 5.2);
    ctx.moveTo(3.5, 1); ctx.lineTo(3.5, 5.2);
    ctx.stroke();

    ctx.fillStyle = "#E69BA3";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, -1, 6.8, 4.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const hy = phase ? 0.8 : -0.6;
    ctx.fillStyle = "#E69BA3";
    ctx.beginPath();
    ctx.arc(5.8, hy, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Snout
    ctx.fillStyle = "#F5B8BF";
    ctx.beginPath();
    ctx.ellipse(8.2, hy + 0.5, 1.4, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

function drawGoat(ctx, x, y, phase) {
    ctx.save();
    ctx.translate(x, y);
    groundShadow(ctx, 0, 4, 5.5, 2.2, 0.34);
    ctx.strokeStyle = "#4A3A2B";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3.2, 0.5); ctx.lineTo(-3.2, 4.8);
    ctx.moveTo(3.0, 0.5); ctx.lineTo(3.0, 4.8);
    ctx.stroke();
    ctx.fillStyle = "#C9B99F";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, -1.2, 5.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const hy = phase ? -3.0 : -4.2;
    ctx.beginPath();
    ctx.ellipse(4.8, hy, 2.4, 1.8, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Short horns
    ctx.strokeStyle = "#5B4D3E";
    ctx.beginPath();
    ctx.moveTo(4.0, hy - 1.4); ctx.lineTo(2.4, hy - 3.6);
    ctx.stroke();
    ctx.restore();
}

export function drawCow(ctx, x, y, phase, brown, flip = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    groundShadow(ctx, 0, 6.2, 9.5, 3.5, 0.38);

    // Legs
    ctx.strokeStyle = brown ? "#5B3B24" : "#2D2D30";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-5.8, 2); ctx.lineTo(-5.8, 7.2);
    ctx.moveTo(-2.8, 2); ctx.lineTo(-2.8, 7.2);
    ctx.moveTo(3.0, 2); ctx.lineTo(3.0, 7.2);
    ctx.moveTo(5.6, 2); ctx.lineTo(5.6, 7.2);
    ctx.stroke();

    // Tail flick
    ctx.strokeStyle = "#2E2620";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-7.5, -2.5);
    ctx.lineTo(phase ? -10.5 : -9.2, phase ? 1.5 : 3.4);
    ctx.stroke();

    // Body
    ctx.fillStyle = brown ? "#8B5A34" : "#EFECE4";
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, -1.6, 8.6, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!brown) {
        // Holstein spots
        ctx.fillStyle = "#232328";
        ctx.beginPath();
        ctx.ellipse(-2.5, -2.6, 2.8, 2.2, 0.3, 0, Math.PI * 2);
        ctx.ellipse(2.6, -0.4, 2.2, 1.8, -0.2, 0, Math.PI * 2);
        ctx.fill();
    }

    // Head + horns
    const hy = phase ? -0.5 : -2.8;
    ctx.fillStyle = brown ? "#6F4424" : "#EFECE4";
    ctx.beginPath();
    ctx.ellipse(8.2, hy, 3.6, 2.8, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#E5DEC9";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(7.4, hy - 2.1); ctx.lineTo(6.2, hy - 4.4);
    ctx.moveTo(9.0, hy - 2.1); ctx.lineTo(10.0, hy - 4.2);
    ctx.stroke();
    ctx.restore();
}

function drawLivestock(ctx, frame) {
    const f = Math.max(0, Math.min(5, frame | 0));
    const phase = f % 2;
    if (f <= 1) {
        drawSheep(ctx, 18, 22, phase, 1);
        drawSheep(ctx, 30, 31, 1 - phase, -1);
        drawHen(ctx, 32, 19, phase);
        drawHen(ctx, 14, 33, 1 - phase);
    } else if (f <= 3) {
        drawGoat(ctx, 17, 21, phase);
        drawPig(ctx, 29, 24, 1 - phase, -1);
        drawPig(ctx, 20, 34, phase, 1);
    } else {
        drawCow(ctx, 19, 21, phase, false, 1);
        drawCow(ctx, 29, 32, 1 - phase, true, -1);
    }
}

export function drawHerdAnimal(ctx, x, y, opts, phase) {
    const { body, leg, horn, antler, flip = 1, scale = 1 } = opts;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip * scale, scale);
    groundShadow(ctx, 0, 5.2, 6.8, 2.4, 0.34);

    // Legs (slight stride toggle on frame 1/2)
    const stride = phase === 1 ? 1.4 : phase === 2 ? -1.0 : 0;
    ctx.strokeStyle = leg;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, 0.5); ctx.lineTo(-4 - stride, 5.8);
    ctx.moveTo(-2, 0.5); ctx.lineTo(-2 + stride, 5.8);
    ctx.moveTo(2.4, 0.5); ctx.lineTo(2.4 + stride, 5.8);
    ctx.moveTo(4.4, 0.5); ctx.lineTo(4.4 - stride, 5.8);
    ctx.stroke();

    // Body
    ctx.fillStyle = body;
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, -1.2, 6.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Neck + head (grazing on frame 0, alert on frame 1/2)
    const headX = phase === 0 ? 7.2 : 6.2;
    const headY = phase === 0 ? -0.2 : -5.6;
    ctx.strokeStyle = body;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(4.2, -2.2);
    ctx.lineTo(headX, headY);
    ctx.stroke();
    ctx.fillStyle = body;
    ctx.strokeStyle = CONTOUR;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(headX + 1.0, headY, 2.5, 1.7, phase === 0 ? 0.45 : -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (antler) {
        ctx.strokeStyle = horn;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(headX + 0.4, headY - 1.2);
        ctx.lineTo(headX - 1.8, headY - 5.2);
        ctx.moveTo(headX - 0.8, headY - 3.3);
        ctx.lineTo(headX + 1.2, headY - 4.8);
        ctx.stroke();
    } else {
        // Curved desert oryx/gazelle horns
        ctx.strokeStyle = horn;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(headX, headY - 1.2);
        ctx.quadraticCurveTo(headX - 1.6, headY - 4.8, headX - 3.6, headY - 5.2);
        ctx.stroke();
    }
    ctx.restore();
}

/** The deer, gazelles and reindeer of the three climates. */
export const WILD_COLORS = {
    temperate: { body: "#A47244", leg: "#4D321C", horn: "#E6DAC2", antler: true },
    desert: { body: "#D9C398", leg: "#6F593A", horn: "#2E2924", antler: false },
    winter: { body: "#7D858E", leg: "#3E434A", horn: "#D7DFE6", antler: true }
};

function drawWildHerd(ctx, frame, biome) {
    const f = Math.max(0, Math.min(2, frame | 0));
    const p = WILD_COLORS[biome];
    drawHerdAnimal(ctx, 16, 20, { ...p, flip: 1, scale: 0.92 }, (f + 1) % 3);
    drawHerdAnimal(ctx, 31, 24, { ...p, flip: -1, scale: 0.78 }, f);
    drawHerdAnimal(ctx, 21, 34, { ...p, flip: 1, scale: 1.0 }, (f + 2) % 3);
}

/** Main entry called by `art/shared/farm-resources/draw.js`. */
export function drawFarmResource(ctx, { animation, frame = 0, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "wheat":
        drawWheat(ctx, frame);
        break;
    case "pasture":
        drawPasture(ctx, frame);
        break;
    case "livestock":
        drawLivestock(ctx, frame);
        break;
    case "wild-herd-temperate":
        drawWildHerd(ctx, frame, "temperate");
        break;
    case "wild-herd-desert":
        drawWildHerd(ctx, frame, "desert");
        break;
    case "wild-herd-winter":
        drawWildHerd(ctx, frame, "winter");
        break;
    default:
        break;
    }
}
