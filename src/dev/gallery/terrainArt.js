/** Procedural ground that shows the DS15 rules: corner blending, calm colour, one light. */
import { BIOME_COLORS, SHARED_COLORS, TILE, WORLD_COLORS } from "../../theme/index.js";
import { poly, seeded, shade } from "./helpers.js";

/** Smooth 0-1 value noise from a seeded grid. */
function noise(seed) {
    const random = seeded(seed);
    const grid = Array.from({ length: 4096 }, random);
    const at = (x, y) => grid[((y & 63) << 6) | (x & 63)];
    return (x, y) => {
        const [ix, iy] = [Math.floor(x), Math.floor(y)];
        const [fx, fy] = [x - ix, y - iy].map((f) => f * f * (3 - 2 * f));
        const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
        const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
        return top + (low - top) * fy;
    };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Paint ground from a corner map: `corner(cx, cy)` is true where the upper
 * material (earth) lies. The edge is wobbled a little so it doesn't look cut out.
 */
export function drawGround(ctx, width, height, biome, corner = () => false, seed = 3) {
    const colors = BIOME_COLORS[biome];
    const [low, high] = [rgb(colors.ground), rgb(colors.earth)];
    const n = noise(seed);
    const image = document.createElement("canvas");
    image.width = width;
    image.height = height;
    const c = image.getContext("2d");
    const data = c.createImageData(width, height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const [tx, ty] = [x / TILE, y / TILE];
            const [ix, iy, fx, fy] = [Math.floor(tx), Math.floor(ty), tx % 1, ty % 1];
            const v = (corner(ix, iy) ? (1 - fx) * (1 - fy) : 0) + (corner(ix + 1, iy) ? fx * (1 - fy) : 0)
                + (corner(ix, iy + 1) ? (1 - fx) * fy : 0) + (corner(ix + 1, iy + 1) ? fx * fy : 0);
            const edge = v + (n(tx * 5, ty * 5) - 0.5) * 0.28;
            const mix = Math.min(1, Math.max(0, (edge - 0.46) * 12));
            const tone = 0.93 + n(tx * 1.7, ty * 1.7) * 0.1 + n(tx * 11, ty * 11) * 0.05;
            const i = (y * width + x) * 4;
            for (let k = 0; k < 3; k++) data.data[i + k] = (low[k] + (high[k] - low[k]) * mix) * tone;
            data.data[i + 3] = 255;
        }
    }
    c.putImageData(data, 0, 0);
    ctx.drawImage(image, 0, 0, width, height);
}

/** Crystal cluster. Regrowing fields are low clusters, rich ones tall spires (DS22). `amount` 0-1. */
export function drawCrystals(ctx, x, y, rich, amount = 1, seed = 1) {
    const name = rich ? "resource-rich" : "resource-standard";
    const core = WORLD_COLORS[name];
    const random = seeded(seed * 31 + (rich ? 7 : 0));
    const glowSize = 14 + 16 * amount;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, glowSize);
    glow.addColorStop(0, `${core}66`);
    glow.addColorStop(1, `${core}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - 30, y - 30, 60, 60);
    const spread = 0.3 + 0.7 * amount;
    const count = Math.max(1, Math.round((rich ? 4 : 8) * amount));
    const shards = Array.from({ length: count }, () => [x + (random() - 0.5) * 32 * spread, y + (random() - 0.5) * 24 * spread]).sort((a, b) => a[1] - b[1]);
    for (const [sx, sy] of shards) {
        const h = rich ? 24 + random() * 12 : 9 + random() * 7;
        const w = rich ? 4 : 4.5;
        const lean = (random() - 0.5) * (rich ? 5 : 8);
        ctx.fillStyle = "rgba(8, 10, 14, 0.4)";
        ctx.beginPath();
        ctx.ellipse(sx + 4, sy + 2, 7, 3, 0.4, 0, 7);
        ctx.fill();
        poly(ctx, [[sx - w, sy], [sx - w + lean, sy - h * 0.7], [sx + lean, sy - h], [sx, sy + 2]], WORLD_COLORS[`${name}-edge`]);
        poly(ctx, [[sx, sy + 2], [sx + lean, sy - h], [sx + w + lean, sy - h * 0.7], [sx + w, sy]], shade(core, -0.25));
        poly(ctx, [[sx - w, sy], [sx - w + lean, sy - h * 0.7], [sx + lean, sy - h], [sx + w + lean, sy - h * 0.7], [sx + w, sy], [sx, sy + 2]], null, "rgba(11, 13, 16, 0.7)");
    }
}

/** South-facing cliff, one tile high: lit lip, dark face, shadow at the foot. */
export function drawCliff(ctx, x, y, tiles, biome) {
    const color = BIOME_COLORS[biome].cliff;
    const random = seeded(tiles + 11);
    const width = tiles * TILE;
    const edge = Array.from({ length: tiles * 3 + 1 }, (_, i) => [x + (i * width) / (tiles * 3), y + random() * 7]);
    const foot = edge.map(([ex], i) => [ex, y + 40 + (i % 2) * 5 + random() * 4]);
    poly(ctx, [...foot.map(([a, b]) => [a + 4, b + 9]), ...[...foot].reverse()], "rgba(8, 10, 14, 0.4)");
    for (let i = 1; i < edge.length; i++) poly(ctx, [edge[i - 1], edge[i], foot[i], foot[i - 1]], shade(color, i % 2 ? -0.15 : -0.38), "rgba(11, 13, 16, 0.45)");
    ctx.strokeStyle = shade(color, 0.45);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    edge.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.stroke();
}

export function drawWater(ctx, x, y, width, height, biome) {
    const color = BIOME_COLORS[biome].water;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 20);
    ctx.fillStyle = shade(BIOME_COLORS[biome].earth, biome === "temperate" ? 0.18 : -0.3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 6, width - 12, height - 12, 16);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.clip();
    const random = seeded(width);
    ctx.strokeStyle = shade(color, 0.28);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < (width * height) / 900; i++) {
        const [wx, wy] = [x + random() * width, y + random() * height];
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 6, wy - 3, wx + 12, wy);
        ctx.stroke();
    }
    ctx.restore();
}

export function drawTree(ctx, x, y, biome) {
    const leaf = { temperate: "#46543A", desert: "#77734A", winter: "#5F6E68" }[biome];
    ctx.fillStyle = "rgba(8, 10, 14, 0.4)";
    ctx.beginPath();
    ctx.ellipse(x + 7, y + 4, 13, 7, 0, 0, 7);
    ctx.fill();
    for (const [dx, dy, r, k] of [[0, -6, 11, -0.3], [-5, -11, 9, 0], [4, -13, 8, 0.12], [-3, -17, 6, biome === "winter" ? 0.6 : 0.25]]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, 7);
        ctx.fillStyle = shade(leaf, k);
        ctx.fill();
    }
}

/** Soft-edged cover. `known(tx, ty)` is 0 unexplored, 1 explored, 2 in sight, asked per tile corner. */
export function drawFog(ctx, width, height, known) {
    const size = 8; // eighth of a tile is enough for a soft edge
    const [w, h] = [Math.ceil(width / size), Math.ceil(height / size)];
    const image = document.createElement("canvas");
    image.width = w;
    image.height = h;
    const c = image.getContext("2d");
    const data = c.createImageData(w, h);
    const [r, g, b] = rgb(SHARED_COLORS["color-void"]);
    const cover = (level) => (level === 0 ? 1 : level === 1 ? 0.52 : 0);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const [tx, ty] = [((x + 0.5) * size) / TILE, ((y + 0.5) * size) / TILE];
            const [ix, iy, fx, fy] = [Math.floor(tx), Math.floor(ty), tx % 1, ty % 1];
            const a = cover(known(ix, iy)) * (1 - fx) * (1 - fy) + cover(known(ix + 1, iy)) * fx * (1 - fy)
                + cover(known(ix, iy + 1)) * (1 - fx) * fy + cover(known(ix + 1, iy + 1)) * fx * fy;
            data.data.set([r, g, b, a * 255], (y * w + x) * 4);
        }
    }
    c.putImageData(data, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(image, 0, 0, w * size, h * size);
}

/** A small battlefield used behind the HUD and overlay previews. */
export function drawScene(ctx, width, height, biome = "temperate") {
    const [cols, rows] = [Math.ceil(width / TILE), Math.ceil(height / TILE)];
    const patch = noise(21);
    drawGround(ctx, width, height, biome, (x, y) => patch(x * 0.35, y * 0.35) > 0.62);
    const random = seeded(5);
    for (let i = 0; i < (cols * rows) / 14; i++) drawTree(ctx, random() * width, random() * height, biome);
}
