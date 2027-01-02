#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Finds the faults of docs/gameplay/map-quality.md on generated maps (M73).
 *
 *   npm run maps:check                                  12 maps in all climates and kinds; exit 1 when one is over scripts/maps/limits.json
 *   npm run maps:check -- --ci                          the three maps of CI
 *   npm run maps:check -- --seeds 5 --kinds land,coast  5 seeds in each climate, for two players
 *   npm run maps:check -- --out /tmp/maps               writes index.html with a picture of each fault, and every map as a PNG
 *   npm run maps:check -- --only no-shore,road-end      counts these faults only
 *   npm run maps:check -- --lower-limits                lowers the limits to what the 12 maps show now (never raises one)
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { createCanvas } from "canvas";
import { MAP_FAULTS } from "../../src/dev/mapCheck.js";
import { BIOME_PALETTES } from "../../src/rendering/terrainChunkMath.js";
import { LIMITS_FILE, MAPS, checkOne, nameOf, overLimit, perMap, readLimits } from "./mapCheckRun.js";

const CLIMATES = ["temperate", "desert", "winter", "wetland"];
const SEAS = ["two-shores", "islands", "great-river"];
const SHOWN = 6; // pictures for each fault of a map
const CROP = 28;
const ZOOM = 8;

const { values } = parseArgs({
    options: {
        ci: { type: "boolean" }, seeds: { type: "string" }, kinds: { type: "string", default: "land,coast,islands" },
        out: { type: "string" }, only: { type: "string" }, "lower-limits": { type: "boolean" }, "first-limits": { type: "boolean" }
    }
});

let specs = values.ci ? MAPS.slice(0, 3) : MAPS;
if (values.seeds) {
    specs = [];
    for (const kind of values.kinds.split(",")) {
        for (const biome of CLIMATES) {
            for (let seed = 1; seed <= Number(values.seeds); seed++) specs.push({ kind, biome, players: 2, seed, ...(kind === "across" ? { sea: SEAS[seed % 3] } : {}) });
        }
    }
}
const only = values.only ? new Set(values.only.split(",")) : null;
if (values.out) fs.mkdirSync(values.out, { recursive: true });

const hex = (color) => `#${color.toString(16).padStart(6, "0")}`;

/** The whole map at `px` a tile, with crystals, pits and steps. */
function paint({ map, mapData }, px) {
    const canvas = createCanvas(map.width * px, map.height * px);
    const context = canvas.getContext("2d");
    const colors = BIOME_PALETTES[map.biome];
    for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
            const i = y * map.width + x;
            context.fillStyle = hex(colors[map.terrain[i]].base);
            context.fillRect(x * px, y * px, px, px);
            const shade = map.pit[i] ? "rgba(40,24,12,0.55)" : map.pitRamp[i] ? "rgba(150,110,60,0.7)"
                : map.heights[i] > 0 ? `rgba(255,255,255,${0.1 * map.heights[i]})` : map.ramp[i] ? "rgba(255,220,120,0.4)" : null;
            if (shade) {
                context.fillStyle = shade;
                context.fillRect(x * px, y * px, px, px);
            }
        }
    }
    const fullest = { green: 1, blue: 1 };
    for (const field of map.fields) for (const node of field) fullest[node.type] = Math.max(fullest[node.type] ?? 1, node.amount ?? 1);
    for (const field of map.fields) {
        for (const node of field) {
            const r = px * (0.18 + 0.32 * Math.sqrt((node.amount ?? 1) / fullest[node.type]));
            context.fillStyle = node.type === "blue" ? "#9b7bff" : "#35c8ff";
            context.beginPath();
            context.arc((node.x + 0.5) * px, (node.y + 0.5) * px, r, 0, 7);
            context.fill();
        }
    }
    for (const { x, y } of mapData.startingPositions) {
        context.strokeStyle = "#ff3030";
        context.lineWidth = Math.max(1, px / 3);
        context.strokeRect((x - 2) * px, (y - 2) * px, 5 * px, 5 * px);
    }
    return canvas;
}

function cropAt(whole, { x, y }) {
    const canvas = createCanvas(CROP * ZOOM, CROP * ZOOM);
    const context = canvas.getContext("2d");
    context.drawImage(whole, (CROP / 2 - x - 0.5) * ZOOM, (CROP / 2 - y - 0.5) * ZOOM);
    context.strokeStyle = "#ff2020";
    context.lineWidth = 2;
    context.strokeRect((CROP / 2 - 1.5) * ZOOM, (CROP / 2 - 1.5) * ZOOM, 3 * ZOOM, 3 * ZOOM);
    return canvas.toDataURL("image/png");
}

const limits = fs.existsSync(LIMITS_FILE) ? readLimits() : {};
const problems = [];
const worst = {};
const html = [];
for (const spec of specs) {
    const result = await checkOne(spec);
    const shown = Object.entries(result.counts).filter(([kind, count]) => count > 0 && (!only || only.has(kind)));
    console.log(`${nameOf(spec)}: ${shown.map(([kind, count]) => `${kind} ${count}`).join(", ") || "no faults"}`);
    problems.push(...overLimit(result, limits).filter((line) => !only || [...only].some((kind) => line.includes(`: ${kind} `))));
    const most = worst[spec.kind] ??= {};
    for (const [kind, count] of Object.entries(result.counts)) most[kind] = Math.max(most[kind] ?? 0, perMap(count, result.map));
    if (!values.out) continue;
    const small = paint(result, 3);
    const file = `${nameOf(spec).replace(/[^a-z0-9]+/gi, "-")}.png`;
    fs.writeFileSync(path.join(values.out, file), small.toBuffer("image/png"));
    const whole = paint(result, ZOOM);
    html.push(`<h2>${nameOf(spec)}</h2><img src="${file}" width="${small.width / 2}">`);
    for (const [kind, count] of shown) {
        const found = result.faults.filter((fault) => fault.kind === kind);
        const pick = found.filter((_, k) => k % Math.ceil(found.length / SHOWN) === 0);
        html.push(`<h3>${kind}: ${count}</h3><p>${MAP_FAULTS[kind].text} (${MAP_FAULTS[kind].row})</p><div>${pick.map((fault) =>
            `<figure><img src="${cropAt(whole, fault)}"><figcaption>${fault.x}, ${fault.y} ${fault.note}</figcaption></figure>`).join("")}</div>`);
    }
}
if (values.out) {
    fs.writeFileSync(path.join(values.out, "index.html"), `<!doctype html><meta charset="utf-8"><title>Map check</title>
<style>body{font:14px sans-serif;margin:24px}div{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;width:224px}</style>${html.join("\n")}`);
    console.log(`Pictures: ${path.join(values.out, "index.html")}`);
}
if (values["lower-limits"] || values["first-limits"]) {
    const next = {};
    for (const [kind, most] of Object.entries(worst)) {
        next[kind] = {};
        for (const fault of Object.keys(MAP_FAULTS)) {
            const before = values["first-limits"] ? Infinity : (limits[kind]?.[fault] ?? 0);
            next[kind][fault] = Math.min(before, most[fault] ?? 0);
        }
    }
    fs.writeFileSync(LIMITS_FILE, `${JSON.stringify({ ...limits, ...next }, null, 2)}\n`);
    console.log("Limits written.");
} else if (!values.seeds) {
    for (const problem of problems) console.error(problem);
    process.exitCode = problems.length ? 1 : 0;
}
