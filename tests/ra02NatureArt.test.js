/**
 * Automated verification for RA02: 3D boulders, ruins, and burnt/felled/
 * gunfire-damaged/regrowing trees & debris across temperate, desert, and winter.
 */

import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { suitsClimate } from "../src/data/matchArt.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../src/map/TileMap.js";
import {
    BLOCKING_ROCK_ANIMS,
    BLOCKING_RUIN_ANIMS,
    PASSABLE_ROCK_ANIMS,
    PASSABLE_RUIN_ANIMS,
    applyVarietyBlockers,
    isBlockingFeature,
    rocksOn,
    ruinsOn
} from "../src/rendering/terrainVariety.js";

const CLIMATES = ["temperate", "desert", "winter"];
const ART_SHARED = path.join(process.cwd(), "art/shared");

function readSpec(id) {
    const file = path.join(ART_SHARED, id, "sprite.json");
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return { raw, ...normalizeSpriteConfig(raw) };
}

async function loadSheet(id) {
    const img = await loadImage(path.join(ART_SHARED, id, "sheet.png"));
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { canvas, ctx, width: img.width, height: img.height };
}

function cellStats(ctx, x0, y0, w, h) {
    const data = ctx.getImageData(x0, y0, w, h).data;
    let nonZero = 0;
    let borderMax = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const a = data[(y * w + x) * 4 + 3];
            if (a > 12) nonZero++;
            if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
                if (a > borderMax) borderMax = a;
            }
        }
    }
    return { nonZero, borderMax };
}

describe("RA02 climate-scoped 3D nature & ruin sheets", () => {
    test("GT04 biome-props and living tree sheets stay intact", () => {
        expect(fs.existsSync(path.join(ART_SHARED, "biome-props/sprite.json"))).toBe(true);
        expect(fs.existsSync(path.join(process.cwd(), "scripts/art/biomeProps.js"))).toBe(true);
        for (const climate of CLIMATES) {
            expect(fs.existsSync(path.join(ART_SHARED, `n-trees-${climate}/sheet.png`))).toBe(true);
            expect(fs.existsSync(path.join(ART_SHARED, `n-ground-${climate}/sheet.png`))).toBe(true);
        }
    });

    describe.each(CLIMATES)("%s sheets", (climate) => {
        test("all 4 sprite IDs are climate-scoped and load only in their own climate", () => {
            for (const prefix of ["n-rocks", "n-ruins", "n-tree-damage", "n-tree-debris"]) {
                const id = `${prefix}-${climate}`;
                expect(suitsClimate(id, climate)).toBe(true);
                for (const other of CLIMATES) {
                    if (other !== climate) expect(suitsClimate(id, other)).toBe(false);
                }
            }
        });

        test("meets required counts for rocks, ruins, burnt/felled, aligned gunfire triplets, regrowth & debris", () => {
            const rocks = readSpec(`n-rocks-${climate}`);
            expect(rocks.errors).toEqual([]);
            const rockTotal = expectedFrames(rocks.config).length;
            expect(rockTotal).toBeGreaterThanOrEqual(10);
            expect(rocks.raw.animations.boulder.frames).toBeGreaterThanOrEqual(4);
            expect(rocks.raw.animations.group.frames).toBeGreaterThanOrEqual(3);
            expect(rocks.raw.animations.outcrop.frames).toBeGreaterThanOrEqual(3);

            const ruins = readSpec(`n-ruins-${climate}`);
            expect(ruins.errors).toEqual([]);
            for (const anim of ["wall", "car", "roof", "crater"]) {
                expect(ruins.raw.animations[anim].frames).toBeGreaterThanOrEqual(3);
            }

            const dmg = readSpec(`n-tree-damage-${climate}`);
            expect(dmg.errors).toEqual([]);
            expect(dmg.raw.animations.burnt.frames).toBeGreaterThanOrEqual(4);
            expect(dmg.raw.animations.felled.frames).toBeGreaterThanOrEqual(4);
            expect(dmg.raw.animations["shot-up"].frames).toBeGreaterThanOrEqual(6);
            expect(dmg.raw.animations.stripped.frames).toBe(dmg.raw.animations["shot-up"].frames);
            expect(dmg.raw.animations.stump.frames).toBe(dmg.raw.animations["shot-up"].frames);
            expect(dmg.raw.animations.shoots.frames).toBeGreaterThanOrEqual(3);
            expect(dmg.raw.animations.sprout.frames).toBeGreaterThanOrEqual(3);
            expect(dmg.raw.animations.young.frames).toBeGreaterThanOrEqual(3);
            // Match living tree size & anchor exactly for pixel-aligned state swaps
            const living = readSpec(`n-trees-${climate}`);
            expect(dmg.config.size).toEqual(living.config.size);
            expect(dmg.config.anchor).toEqual(living.config.anchor);

            const debris = readSpec(`n-tree-debris-${climate}`);
            expect(debris.errors).toEqual([]);
            expect(debris.raw.animations.branch.frames).toBeGreaterThanOrEqual(6);
            expect(debris.raw.animations.leaf.frames).toBeGreaterThanOrEqual(3);
            expect(debris.raw.animations.twig.frames).toBeGreaterThanOrEqual(3);
            expect(debris.raw.animations.splinter.frames).toBeGreaterThanOrEqual(3);
        });

        test("every cell is non-empty and has 0 clipped outer-ring pixels", async () => {
            for (const prefix of ["n-rocks", "n-ruins", "n-tree-damage", "n-tree-debris"]) {
                const id = `${prefix}-${climate}`;
                const { raw } = readSpec(id);
                const [w, h] = raw.size;
                const { ctx } = await loadSheet(id);
                const entries = Object.entries(raw.animations);
                for (let row = 0; row < entries.length; row++) {
                    const [animName, { frames }] = entries[row];
                    for (let col = 0; col < frames; col++) {
                        const { nonZero, borderMax } = cellStats(ctx, col * w, row * h, w, h);
                        expect({ id, animName, col, nonZero }).toEqual(expect.objectContaining({ nonZero: expect.any(Number) }));
                        expect(nonZero).toBeGreaterThan(20);
                        expect(borderMax).toBe(0);
                    }
                }
            }
        });
    });
});

describe("RA02 terrainVariety placement & map passability sync", () => {
    function openMap(w = 64, h = 64, biome = "temperate", seed = 42) {
        const tiles = new Uint8Array(w * h);
        tiles.fill(TERRAIN.GROUND);
        const grid = { width: w, height: h, tiles, tileSize: 48, biome, seed };
        return TileMap.fromTileGrid(grid);
    }

    test("exports blocking/passable classification for rocks and ruins", () => {
        expect(BLOCKING_ROCK_ANIMS).toContain("boulder");
        expect(BLOCKING_ROCK_ANIMS).toContain("group");
        expect(PASSABLE_ROCK_ANIMS).toContain("outcrop");
        expect(BLOCKING_RUIN_ANIMS).toContain("wall");
        expect(BLOCKING_RUIN_ANIMS).toContain("car");
        expect(BLOCKING_RUIN_ANIMS).toContain("roof");
        expect(PASSABLE_RUIN_ANIMS).toContain("crater");
        expect(isBlockingFeature({ blocking: true })).toBe(true);
        expect(isBlockingFeature({ blocking: false })).toBe(false);
    });

    test.each(CLIMATES)("applyVarietyBlockers marks exact blocking rock/ruin tiles impassable & unbuildable (%s)", (biome) => {
        const map = openMap(64, 64, biome, 123);
        const spawn = { x: 10, y: 10 };
        const count = applyVarietyBlockers(map, { biome, seed: 123, keepClear: [spawn], spawnClearRadius: 10 });
        expect(count).toBeGreaterThan(0);

        const terrainAt = (x, y) => (map.inBounds(x, y) ? map.terrain[map.index(x, y)] : TERRAIN.CLIFF);
        const blockedAt = (x, y) => map.inBounds(x, y) && (map.flags[map.index(x, y)] & TILE_FLAGS.IMPASSABLE) !== 0;

        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const idx = map.index(x, y);
                const placed = [
                    ...rocksOn(x, y, biome, terrainAt, { seed: 123, blockedAt }),
                    ...ruinsOn(x, y, biome, terrainAt, { seed: 123, blockedAt })
                ];
                if (map.varietyBlockers.has(idx)) {
                    // Spawn clear zone respected
                    expect(Math.hypot(x - spawn.x, y - spawn.y)).toBeGreaterThan(10);
                    // Passability & buildability match visual blocker
                    expect(map.flags[idx] & TILE_FLAGS.IMPASSABLE).toBe(TILE_FLAGS.IMPASSABLE);
                    expect(map.flags[idx] & TILE_FLAGS.UNBUILDABLE).toBe(TILE_FLAGS.UNBUILDABLE);
                    expect(map.isPassable(x, y, "tracked")).toBe(false);
                    expect(map.isBuildable(x, y, 1, 1)).toBe(false);
                    expect(placed.some((f) => f.blocking)).toBe(true);
                } else {
                    // No blocking rock/ruin ever appears on a passable tile
                    expect(placed.some((f) => f.blocking)).toBe(false);
                }
            }
        }
    });

    test("never places rocks or ruins on wetland or adjacent to roads/water/cliffs", () => {
        expect(rocksOn(20, 20, "wetland", () => TERRAIN.GROUND, { seed: 1 })).toEqual([]);
        expect(ruinsOn(20, 20, "wetland", () => TERRAIN.GROUND, { seed: 1 })).toEqual([]);
        for (const edge of [TERRAIN.WATER, TERRAIN.ROAD, TERRAIN.CLIFF, TERRAIN.BRIDGE]) {
            const terrainAt = (x, y) => (x === 20 && y === 20 ? TERRAIN.GROUND : edge);
            expect(rocksOn(20, 20, "temperate", terrainAt, { seed: 1 })).toEqual([]);
            expect(ruinsOn(20, 20, "temperate", terrainAt, { seed: 1 })).toEqual([]);
        }
    });
});
