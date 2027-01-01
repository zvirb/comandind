/** @jest-environment node */
/**
 * M56 gate: more crystal fields further out, worth a second base.
 * 10 seeds on each skirmish size (2 players on 128 and 256, 4 on 384, 6 and 8
 * on 512): fields per ring, distance and amount equal per start, a harvester
 * can drive to each field, and there is free level ground beside it for a
 * refinery and its dock.
 */
import fs from "fs";
import path from "path";
import { TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { isBuildable } from "../TileIds.js";
import { createCompetitiveGenerator, getMapSizeForPlayers } from "../index.js";
import { START_DISTANCE, expansionFields } from "../SkirmishTerrain.js";

const { mapSizes } = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../public/assets/data/rules.json"), "utf8")
);

beforeEach(() => jest.spyOn(console, "log").mockImplementation(() => {}));

const CONFIGS = [[2, 128], ...[2, 4, 6, 8].map((p) => [p, getMapSizeForPlayers(p, mapSizes).width])];
const SEEDS = Array.from({ length: 10 }, (_, i) => 301 + 41 * i);

/** The fields nearest each start, by ring: { ring: [{ distance, tiles }] }. */
function ringsOf(fields, starts) {
    return starts.map((s) => {
        const mine = {};
        for (const f of fields) {
            const d = Math.hypot(f.x - s.x, f.y - s.y);
            // A field belongs to the start it lies nearest (shared ones to both)
            const nearest = Math.min(...starts.map((o) => Math.hypot(f.x - o.x, f.y - o.y)));
            if (d > nearest + 2) continue;
            (mine[f.ring] ??= []).push(Math.round(d));
        }
        for (const k of Object.keys(mine)) mine[k].sort((a, b) => a - b);
        return mine;
    });
}

function startsFor(size, playerCount) {
    const c = Math.floor(size / 2);
    const r = Math.floor(size * START_DISTANCE);
    return Array.from({ length: playerCount }, (_, j) => {
        const a = (2 * Math.PI * j) / playerCount;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        return { x: c + Math.sign(dx) * Math.round(Math.abs(dx)), y: c + Math.sign(dy) * Math.round(Math.abs(dy)) };
    });
}

describe.each(CONFIGS)("%i players on %i tiles: field layout", (playerCount, size) => {
    const fields = expansionFields(size, size, playerCount);
    const rings = ringsOf(fields, startsFor(size, playerCount));

    test("every start has the same rings, at the planned distances", () => {
        const first = rings[0];
        expect(first.second?.length).toBe(2);
        for (const d of first.second) {
            expect(d).toBeGreaterThanOrEqual(28);
            expect(d).toBeLessThanOrEqual(34);
        }
        if (size >= 256) {
            const third = first.third.filter((d) => d <= 60);
            expect(third.length).toBeGreaterThanOrEqual(2);
            for (const d of third) expect(d).toBeGreaterThanOrEqual(45);
        }
        for (const other of rings) {
            expect(Object.keys(other).sort()).toEqual(Object.keys(first).sort());
            for (const k of Object.keys(first)) {
                expect(other[k].length).toBe(first[k].length);
                other[k].forEach((d, i) => expect(Math.abs(d - first[k][i])).toBeLessThanOrEqual(Math.max(2, first[k][i] * 0.05)));
            }
        }
    });

    test("rich crystal only from the third ring on, bigger fields further out", () => {
        const s = startsFor(size, playerCount)[0];
        for (const f of fields) {
            const d = Math.hypot(f.x - s.x, f.y - s.y);
            if (f.type === "blue" && d < 60) expect(d).toBeGreaterThanOrEqual(45);
        }
        const second = fields.find((f) => f.ring === "second");
        const further = fields.filter((f) => f.ring === "third" && f.type === "green");
        for (const f of further) expect(f.disc ?? f.radius * f.radius).toBeGreaterThan(second.radius * second.radius);
    });
});

describe.each(CONFIGS)("%i players on %i tiles: generated maps", (playerCount, size) => {
    test.each(SEEDS)("seed %i: equal amounts, a way to each field and room for a refinery", async (seed) => {
        const map = await createCompetitiveGenerator(playerCount, { width: size, height: size, seed }).generateMap({ seed });
        expect(map.validation.resources.valid).toBe(true);
        const planned = expansionFields(size, size, playerCount);

        // Amount per start: every ring's fields hold the same number of tiles for every player
        const byCentre = new Map(map.resources.map((field) => {
            const cx = Math.round(field.reduce((a, t) => a + t.x, 0) / field.length);
            const cy = Math.round(field.reduce((a, t) => a + t.y, 0) / field.length);
            return [`${cx},${cy}`, field];
        }));
        const amounts = {};
        for (const f of planned) {
            const field = byCentre.get(`${f.x},${f.y}`);
            expect(field).toBeDefined();
            (amounts[`${f.ring}:${f.type}`] ??= new Set()).add(field.length);
        }
        for (const set of Object.values(amounts)) {
            const sizes = [...set];
            expect(Math.min(...sizes) / Math.max(...sizes)).toBeGreaterThanOrEqual(0.95);
        }

        // A 2-tile harvester drives from the first start to every outer field
        const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(map, 48));
        const layer = new NavMap(tileMap).layer("wheeled", 2);
        const areaNear = (x, y) => {
            for (let r = 0; r <= 6; r++) {
                for (let dy = -r; dy <= r; dy++) {
                    for (let dx = -r; dx <= r; dx++) {
                        const tx = x + dx;
                        const ty = y + dy;
                        if (tx < 0 || ty < 0 || tx >= size - 1 || ty >= size - 1) continue;
                        const a = layer.componentOf(ty * size + tx);
                        if (a >= 0) return a;
                    }
                }
            }
            return -1;
        };
        const s = map.startingPositions[0];
        const home = areaNear(s.x, s.y);
        expect(home).toBeGreaterThanOrEqual(0);
        for (const f of planned) expect({ f: [f.x, f.y], area: areaNear(f.x, f.y) }).toEqual({ f: [f.x, f.y], area: home });

        // Beside each field: a free, buildable 4x4 block (a refinery and its dock) within its clearing
        const free = (x0, y0) => {
            for (let y = y0; y < y0 + 4; y++) {
                for (let x = x0; x < x0 + 4; x++) {
                    if (x < 0 || y < 0 || x >= size || y >= size) return false;
                    if (!isBuildable(map.terrain[y][x]) || tileMap.getHeight(x, y) !== tileMap.getHeight(x0, y0)) return false;
                    if (map.resources.some((field) => field.some((t) => t.x === x && t.y === y))) return false;
                }
            }
            return true;
        };
        for (const f of planned) {
            const reach = f.radius + 8;
            let room = false;
            for (let y = f.y - reach; y <= f.y + reach && !room; y++) {
                for (let x = f.x - reach; x <= f.x + reach && !room; x++) room = free(x, y);
            }
            expect({ f: [f.x, f.y], room }).toEqual({ f: [f.x, f.y], room: true });
        }
    });
});
