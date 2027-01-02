/* eslint-disable no-console */
/** What `npm run maps:check` and its test share: which maps, how the ground is drawn, and the limits (M73). */
import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "canvas";
import { createCompetitiveGenerator } from "../../src/mapgen/index.js";
import { resolveAutotileTileAt } from "../../src/mapgen/AutoTiler.js";
import { mapDataToTileGrid } from "../../src/rendering/terrainChunkMath.js";
import { buildSoftLandCornerGrid } from "../../src/map/groundBorder.js";
import { edgeVersion, plainVersion } from "../../src/rendering/terrainVariety.js";
import { drawTerrainTile } from "../art/terrainTiles.js";
import { checkMap } from "../../src/dev/mapCheck.js";

const ROOT = process.cwd(); // npm and Jest both run in the root of the repo
export const LIMITS_FILE = path.join(ROOT, "scripts/maps/limits.json");
const TILE = 48;

/** The maps of a normal run, by kind of map. The first of land, coast and islands are the three of CI. */
export const MAPS = [
    { kind: "land", biome: "temperate", players: 2, seed: 23 },
    { kind: "coast", biome: "desert", players: 2, seed: 5 },
    { kind: "islands", biome: "winter", players: 2, seed: 7 },
    { kind: "land", biome: "wetland", players: 2, seed: 11 },
    { kind: "land", biome: "desert", players: 4, seed: 3 },
    { kind: "mirrored", biome: "temperate", players: 2, seed: 23, layout: "mirrored" },
    { kind: "land", biome: "winter", players: 8, seed: 2 },
    { kind: "coast", biome: "temperate", players: 4, seed: 9 },
    { kind: "coast", biome: "wetland", players: 2, seed: 4 },
    { kind: "islands", biome: "temperate", players: 4, seed: 1 },
    { kind: "across", sea: "two-shores", biome: "desert", players: 2, seed: 6 },
    { kind: "across", sea: "islands", biome: "temperate", players: 2, seed: 8 },
    { kind: "across", sea: "great-river", biome: "winter", players: 2, seed: 10 }
];

const rules = JSON.parse(fs.readFileSync(path.join(ROOT, "public/assets/data/rules.json"), "utf8"));
const sideFor = (players) => rules.mapSizes.find(({ maxPlayers }) => players <= maxPlayers).tiles;

export async function generate({ kind, sea, biome, players, seed, layout = "natural" }) {
    const tiles = sideFor(players);
    const generator = createCompetitiveGenerator(players, {
        seed, biome, width: tiles, height: tiles, layout,
        waterMode: kind === "coast" || kind === "islands" ? kind : "land",
        ...(kind === "across" ? { acrossWaterKind: sea } : {})
    });
    const { log, warn } = console;
    console.log = console.warn = () => {};
    try {
        return await generator.generateMap({ seed });
    } finally {
        Object.assign(console, { log, warn });
    }
}

const spriteFrames = {};
function framesOf(sprite) {
    spriteFrames[sprite] ??= JSON.parse(fs.readFileSync(path.join(ROOT, `art/shared/${sprite}/sprite.json`), "utf8")).animations;
    return spriteFrames[sprite];
}

const drawn = new Map();
function pixelsOf(biome, animation, frame, frames) {
    const key = `${biome}/${animation}/${frame}`;
    if (!drawn.has(key)) {
        const context = createCanvas(TILE, TILE).getContext("2d");
        drawTerrainTile(context, biome, { animation, frame, frames, layer: "base", width: TILE, height: TILE });
        drawn.set(key, context.getImageData(0, 0, TILE, TILE).data);
    }
    return drawn.get(key);
}

/** Names the ground picture that the renderer puts on each tile, and gives its pixels. */
export function drawnGround(mapData) {
    const grid = mapDataToTileGrid(mapData);
    const frames = framesOf(`terrain-${grid.biome}`);
    const tiles = { ...grid, cornerGrid: buildSoftLandCornerGrid(grid) };
    return {
        tileAt(x, y) {
            const tile = resolveAutotileTileAt(tiles, x, y);
            const count = frames[tile.animation]?.frames;
            // Rock stands on the ground, and the water is one moving surface
            if (!count || tile.animation === "cliff" || tile.animation === "water") return null;
            const frame = tile.kind === "transition" ? edgeVersion(x, y, tile.mask, count, grid.seed) : plainVersion(x, y, count, grid.seed);
            return `${tile.animation}/${frame}`;
        },
        pixels(name) {
            const [animation, frame] = name.split("/");
            return pixelsOf(grid.biome, animation, Number(frame), frames[animation].frames);
        }
    };
}

/** Generate and check one map: `{ spec, mapData, map, faults, counts }`. */
export async function checkOne(spec) {
    const mapData = await generate(spec);
    const biome = spec.biome;
    const ground = framesOf(`n-ground-${biome}`);
    const trees = framesOf(`n-trees-${biome}`);
    const versions = (animation) => (ground[animation] ?? trees[animation])?.frames ?? 1;
    return { spec, mapData, ...checkMap(mapData, { versions, ...drawnGround(mapData) }) };
}

/** Faults for a map of 256 x 256 tiles, so that large and small maps share one limit. None stays none. */
export function perMap(count, { width, height }) {
    return Math.ceil(count * 65536 / (width * height));
}

export const readLimits = () => JSON.parse(fs.readFileSync(LIMITS_FILE, "utf8"));

/** The faults of one checked map that are above the limits: `["land temperate 2p seed 23: no-shore 214 > 200"]`. */
export function overLimit({ spec, counts, map }, limits) {
    return Object.entries(counts)
        .map(([kind, count]) => [kind, perMap(count, map), limits[spec.kind]?.[kind] ?? 0])
        // A change elsewhere moves plants and steps a little: large numbers may be 2% higher
        .filter(([, count, limit]) => count > limit * (limit >= 50 ? 1.02 : 1))
        .map(([kind, count, limit]) => `${nameOf(spec)}: ${kind} ${count} > ${limit}`);
}

export const nameOf = ({ kind, sea, biome, players, seed }) => `${kind}${sea ? ` (${sea})` : ""} ${biome} ${players}p seed ${seed}`;
