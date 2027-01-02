#!/usr/bin/env node
/**
 * Generates whole skirmish maps, says how far the starts differ (M41) and how
 * long a map takes, and draws them side by side into one PNG.
 *
 *   node check-fair-maps.mjs [--players 2] [--size 256] [--seeds 1-20] [--biome temperate] [--layout natural] [--out maps.png]
 *
 * Ends with code 1 when a map is not fair.
 */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { createCompetitiveGenerator, measureMapFairness } from "../../../../src/mapgen/index.js";

const option = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i < 0 ? fallback : process.argv[i + 1];
};
const players = Number(option("players", 2));
const size = Number(option("size", 256));
const [from, to = from] = option("seeds", "1-20").split("-").map(Number);
const biome = option("biome", "temperate");
const layout = option("layout", "natural");
const out = option("out", null);

const print = console.log;
console.log = () => {};
const maps = [];
const times = [];
let unfair = 0;
let attempts = 0;
for (let seed = from; seed <= to; seed++) {
    const begin = performance.now();
    const map = await createCompetitiveGenerator(players, { width: size, height: size, seed, biome, layout }).generateMap({ seed });
    times.push(performance.now() - begin);
    attempts += map.metadata.generationAttempt;
    const fairness = map.fairness ?? measureMapFairness(map);
    if (!fairness.fair) {
        unfair++;
        const figures = Object.entries(fairness.spreads).filter(([, pct]) => pct > 10).map(([name, pct]) => `${name} ${pct.toFixed(1)}%`);
        print(`seed ${seed}: ${fairness.connected ? "" : "a start is cut off, "}${figures.join(", ")}`);
    }
    if (out) maps.push({ seed, map });
}
times.sort((a, b) => a - b);
print(`${times.length} maps for ${players} on ${size} tiles, ${biome}, ${layout}: ${unfair} unfair, ${(attempts / times.length).toFixed(2)} tries a map, `
    + `${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} ms a map, slowest ${Math.round(times[times.length - 1])} ms`);

if (out) {
    const { createCanvas } = createRequire(import.meta.url)("canvas");
    const COLORS = { water: [58, 110, 150], shore: [190, 180, 130], tree: [45, 85, 45], road: [80, 80, 84], bridge: [225, 205, 155], rock: [110, 110, 110] };
    const GROUND = { winter: [215, 220, 225], desert: [205, 175, 120] };
    const PITS = { copper: [200, 110, 50], steel: [90, 60, 50], concrete: [170, 170, 170] };
    const side = 420;
    const columns = Math.min(3, maps.length);
    const sheet = createCanvas(columns * (side + 10) + 10, Math.ceil(maps.length / columns) * (side + 34) + 10);
    const pen = sheet.getContext("2d");
    pen.fillStyle = "#222";
    pen.fillRect(0, 0, sheet.width, sheet.height);
    pen.imageSmoothingEnabled = false;
    maps.forEach(({ seed, map }, k) => {
        const canvas = createCanvas(size, size);
        const image = canvas.getContext("2d").createImageData(size, size);
        const put = (x, y, color) => image.data.set([...color, 255], 4 * (y * size + x));
        const heightAt = (x, y) => map.terrainHeight?.[y * size + x] ?? 0;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const kind = map.terrain[y][x].split("-")[0];
                const color = COLORS[kind] ?? GROUND[biome] ?? (kind === "sand" ? [140, 150, 90] : [150, 130, 90]);
                const step = heightAt(x, y) - heightAt(x, Math.max(0, y - 1));
                put(x, y, color.map((v) => v + heightAt(x, y) * 14 + (step > 0 ? 40 : step < 0 ? -45 : 0)));
            }
        }
        for (const site of map.stripMines) for (const tile of site.pitTiles) put(tile.x, tile.y, PITS[site.resourceType]);
        for (const tile of map.resources.flat()) put(tile.x, tile.y, tile.type === "blue" ? [90, 110, 255] : [60, 230, 90]);
        canvas.getContext("2d").putImageData(image, 0, 0);
        const left = 10 + (k % columns) * (side + 10);
        const top = 10 + Math.floor(k / columns) * (side + 34);
        pen.drawImage(canvas, left, top, side, side);
        for (const start of map.startingPositions) {
            pen.beginPath();
            pen.arc(left + (start.x + 0.5) * side / size, top + (start.y + 0.5) * side / size, 8, 0, 7);
            pen.fillStyle = "#e33";
            pen.fill();
            pen.strokeStyle = "#fff";
            pen.lineWidth = 2;
            pen.stroke();
        }
        pen.fillStyle = "#fff";
        pen.font = "14px sans-serif";
        pen.fillText(`${players} players, ${size} tiles, seed ${seed}, ${biome}, ${layout}`, left, top + side + 17);
    });
    writeFileSync(out, sheet.toBuffer());
    print(`drawn to ${out}`);
}
process.exitCode = unfair > 0 ? 1 : 0;
