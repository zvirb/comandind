/**
 * Unit tests and 160x160 / 1024x1024 panning benchmarks for M02 & LM03.
 */

jest.mock("pixi.js", () => {
    class MockContainer {
        constructor() { this.children = []; this.name = ""; this.parent = null; }
        addChild(c) { c.parent = this; this.children.push(c); return c; }
        removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; return c; }
        destroy() { this.children = []; }
    }
    class MockGraphics {
        clear() { return this; }
        rect() { return this; }
        circle() { return this; }
        poly() { return this; }
        fill() { return this; }
        stroke() { return this; }
        destroy() {}
    }
    class MockSprite {
        constructor({ texture }) { this.texture = texture; this.x = 0; this.y = 0; this.visible = true; this.parent = null; this.anchor = { set: () => {} }; this.scale = { set: () => {} }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; }
        setSize() {}
        destroy() {}
    }
    class MockTexture { destroy() {} }
    return {
        TilingSprite: MockSprite,
        CanvasSource: class {},
        Texture: MockTexture,
        Container: MockContainer,
        Graphics: MockGraphics,
        Sprite: MockSprite,
        AnimatedSprite: MockSprite,
        RenderTexture: {
            create: ({ width, height }) => ({
                width,
                height,
                destroyed: false,
                resize(w, h) { this.width = w; this.height = h; },
                destroy() { this.destroyed = true; }
            })
        }
    };
});

import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { createStripMineSite } from "../../map/stripMines.js";
import {
    BIOME_PALETTES,
    DEFAULT_CHUNK_TILES,
    DEFAULT_MAX_CACHED_CHUNKS,
    blendColor,
    getChunkGridDimensions,
    getChunkTileRect,
    getVisibleChunkBounds,
    mapDataToTileGrid,
    mapTileStringToTerrain,
    normalizeBiome,
    selectChunksToEvict,
    tileHash
} from "../terrainChunkMath.js";
import { ChunkedTerrainRenderer } from "../ChunkedTerrainRenderer.js";
import { TerrainTileAtlas } from "../TerrainTileAtlas.js";
import { TextureAtlasManager } from "../TextureAtlasManager.js";

function createMockPixiRenderer() {
    return {
        render: jest.fn()
    };
}

describe("terrainChunkMath (M02)", () => {
    test("maps every mapgen tile string prefix to the matching TERRAIN id", () => {
        expect(mapTileStringToTerrain("water-1")).toBe(TERRAIN.WATER);
        expect(mapTileStringToTerrain("shore-2")).toBe(TERRAIN.SHORE);
        expect(mapTileStringToTerrain("sand-1")).toBe(TERRAIN.GROUND);
        expect(mapTileStringToTerrain("dirt-3")).toBe(TERRAIN.EARTH);
        expect(mapTileStringToTerrain("road-1")).toBe(TERRAIN.ROAD);
        expect(mapTileStringToTerrain("rock-2")).toBe(TERRAIN.CLIFF);
        expect(mapTileStringToTerrain("cliff-1")).toBe(TERRAIN.CLIFF);
        expect(mapTileStringToTerrain("tree-3")).toBe(TERRAIN.TREES);
        expect(mapTileStringToTerrain("resource-1")).toBe(TERRAIN.CRYSTAL);
        expect(mapTileStringToTerrain("resource-rich-1")).toBe(TERRAIN.CRYSTAL);
        expect(mapTileStringToTerrain("bridge-1")).toBe(TERRAIN.BRIDGE);
    });

    test("converts both M04 mapData (with crystal resource overlay) and M01 TileMap", () => {
        const mapData = {
            terrain: [
                ["sand-1", "water-1", "tree-1", "rock-1"],
                ["dirt-1", "sand-2", "sand-3", "shore-1"]
            ],
            resources: [[
                { x: 2, y: 1, type: "green" },
                { x: 3, y: 1, type: "blue" }
            ]],
            metadata: { width: 4, height: 2, climate: "arctic" }
        };
        const grid = mapDataToTileGrid(mapData, 48);
        expect(grid.width).toBe(4);
        expect(grid.height).toBe(2);
        expect(grid.biome).toBe("winter");
        expect(grid.tiles[0]).toBe(TERRAIN.GROUND);
        expect(grid.tiles[1]).toBe(TERRAIN.WATER);
        expect(grid.tiles[2]).toBe(TERRAIN.TREES);
        expect(grid.tiles[3]).toBe(TERRAIN.CLIFF);
        expect(grid.tiles[6]).toBe(TERRAIN.CRYSTAL);
        expect(grid.richMask[6]).toBe(0);
        expect(grid.tiles[7]).toBe(TERRAIN.CRYSTAL);
        expect(grid.richMask[7]).toBe(1);

        const tileMap = new TileMap({ width: 4, height: 2, biome: "desert", tileSize: 48 });
        tileMap.setTerrain(1, 0, TERRAIN.ROAD);
        const grid2 = mapDataToTileGrid(tileMap);
        expect(grid2.biome).toBe("desert");
        expect(grid2.tiles[1]).toBe(TERRAIN.ROAD);

        // Uint8Array-backed playable mapData (pre-generated & editor maps) forwards economy layers
        const pregenLike = {
            width: 8,
            height: 8,
            tileSize: 48,
            biome: "temperate",
            terrain: new Uint8Array(64).fill(TERRAIN.GROUND),
            flags: new Uint8Array(64),
            resources: [[{ x: 3, y: 3, type: "green" }, { x: 4, y: 4, type: "blue", rich: true }]],
            stripMines: [{ id: "steel-p0", resourceType: "steel", x: 1, y: 1, width: 2, height: 2 }],
            dieselSeeps: [{ id: "diesel-p0", x: 5, y: 5 }],
            marineOilSeeps: [{ id: "marine-oil-p0", x: 6, y: 6, width: 2, height: 2, isMarine: true }],
            wildHerds: [{ id: "herd-p0", x: 2, y: 5, animalCount: 4 }],
            blossomTrees: [{ id: "blossom-f0", x: 3, y: 3, fieldIndex: 0 }],
            bolideCraters: [{ id: "bolide-0", centerX: 4, centerY: 4 }],
            startingPositions: [{ x: 1, y: 6, player: 1, playerId: 0 }]
        };
        const grid3 = mapDataToTileGrid(pregenLike, 48);
        expect(grid3.tiles[3 * 8 + 3]).toBe(TERRAIN.CRYSTAL);
        expect(grid3.tiles[4 * 8 + 4]).toBe(TERRAIN.CRYSTAL);
        expect(grid3.richMask[4 * 8 + 4]).toBe(1);
        expect(grid3.stripMines).toHaveLength(1);
        expect(grid3.dieselSeeps).toHaveLength(1);
        expect(grid3.marineOilSeeps).toHaveLength(1);
        expect(grid3.wildHerds).toHaveLength(1);
        expect(grid3.blossomTrees).toHaveLength(1);
        expect(grid3.bolideCraters).toHaveLength(1);
        expect(grid3.startingPositions).toHaveLength(1);
    });

    test("computes chunk dimensions and clamps partial edge rects", () => {
        expect(getChunkGridDimensions(160, 160, DEFAULT_CHUNK_TILES)).toEqual({
            cols: 10,
            rows: 10,
            totalChunks: 100
        });
        expect(getChunkGridDimensions(50, 34, 16)).toEqual({
            cols: 4,
            rows: 3,
            totalChunks: 12
        });
        expect(getChunkTileRect(3, 2, 50, 34, 16)).toEqual({
            x0: 48,
            y0: 32,
            width: 2,
            height: 2
        });
    });

    test("culls off-screen chunks and stays deterministic across biomes", () => {
        const visible = getVisibleChunkBounds(
            { x: 0, y: 0, width: 1280, height: 720 },
            160,
            160,
            48,
            16,
            0
        );
        expect(visible).toEqual({ minCx: 0, maxCx: 1, minCy: 0, maxCy: 0, count: 2 });

        const offMap = getVisibleChunkBounds(
            { x: 99999, y: 99999, width: 1280, height: 720 },
            160,
            160,
            48,
            16,
            0
        );
        expect(offMap.count).toBe(0);

        expect(tileHash(12, 34)).toBe(tileHash(12, 34));
        expect(tileHash(12, 34)).toBeGreaterThanOrEqual(0);
        expect(tileHash(12, 34)).toBeLessThan(1);
        expect(blendColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);

        for (const biome of ["temperate", "desert", "winter"]) {
            expect(normalizeBiome(biome)).toBe(biome);
            for (const terrainId of Object.values(TERRAIN)) {
                expect(BIOME_PALETTES[biome][terrainId]).toBeDefined();
            }
        }
    });

    test("160x160 map viewport culling sustains 60 FPS panning budget (<16.67ms/frame) and draws only visible chunks", () => {
        const tileSize = 48;
        const mapW = 160;
        const mapH = 160;
        const worldW = mapW * tileSize;
        const worldH = mapH * tileSize;
        const viewW = 1280;
        const viewH = 720;

        const frames = 300;
        let maxVisible = 0;
        const t0 = performance.now();
        for (let i = 0; i < frames; i++) {
            const p = i / (frames - 1);
            const x = p * (worldW - viewW);
            const y = p * (worldH - viewH);
            const bounds = getVisibleChunkBounds({ x, y, width: viewW, height: viewH }, mapW, mapH, tileSize, DEFAULT_CHUNK_TILES);
            if (bounds.count > maxVisible) maxVisible = bounds.count;
        }
        const elapsedMs = performance.now() - t0;
        const avgMs = elapsedMs / frames;

        // Out of 100 total chunks on a 160x160 map, a 1280x720 viewport sees at most 3x2 = 6 chunks
        expect(maxVisible).toBeLessThanOrEqual(6);
        expect(avgMs).toBeLessThan(16.67);
    });
});

describe("ChunkedTerrainRenderer bounded cache & growing maps (LM03 gate)", () => {
    test("selectChunksToEvict keeps visible chunks and frees farthest chunks first", () => {
        const entries = [
            { key: 1, cx: 0, cy: 0, lastUsed: 1 },
            { key: 2, cx: 1, cy: 0, lastUsed: 2 },
            { key: 3, cx: 10, cy: 10, lastUsed: 5 },
            { key: 4, cx: 10, cy: 10, lastUsed: 1 },
            { key: 5, cx: 20, cy: 20, lastUsed: 9 }
        ];
        const visible = new Set([5]);
        // Only keys 1..4 are evictable; farthest pair is key 4 (distSq=200, oldest) then key 3
        const evicted = selectChunksToEvict(entries, visible, 0, 0, 3);
        expect(evicted).toEqual([4, 3]);
    });

    test("1024x1024 map panning keeps cached chunk count flat and evicts distant chunks", () => {
        const tileSize = 48;
        const mapW = 1024;
        const mapH = 1024;
        const maxCached = 16;
        const grid = {
            width: mapW,
            height: mapH,
            tileSize,
            biome: "temperate",
            tiles: new Uint8Array(mapW * mapH),
            richMask: new Uint8Array(mapW * mapH),
            stripMines: []
        };
        const mockRenderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(mockRenderer, grid, { maxCachedChunks: maxCached });

        const worldW = mapW * tileSize;
        const worldH = mapH * tileSize;
        const viewW = 1280;
        const viewH = 720;

        // Pan diagonally across the entire 1024x1024 world (4,096 total chunks)
        const steps = 60;
        for (let i = 0; i < steps; i++) {
            const p = i / (steps - 1);
            terrain.updateViewport({
                x: p * (worldW - viewW),
                y: p * (worldH - viewH),
                width: viewW,
                height: viewH
            });
            expect(terrain.chunks.size).toBeLessThanOrEqual(maxCached);
        }

        const stats = terrain.getStats();
        expect(stats.totalChunks).toBe(4096);
        expect(stats.cachedChunks).toBeLessThanOrEqual(maxCached);
        expect(stats.peakCachedChunks).toBeLessThanOrEqual(maxCached);
        expect(stats.evictions).toBeGreaterThan(0);
        expect(DEFAULT_MAX_CACHED_CHUNKS).toBe(36);
        terrain.destroy();
    });

    test("draws every cached chunk again after the graphics context was lost", () => {
        const grid = { width: 32, height: 32, tileSize: 48, biome: "temperate", tiles: new Uint8Array(32 * 32), stripMines: [] };
        const contextChange = { add: jest.fn(), remove: jest.fn() };
        const renderer = { ...createMockPixiRenderer(), runners: { contextChange } };
        const terrain = new ChunkedTerrainRenderer(renderer, grid);
        const view = { x: 0, y: 0, width: 1280, height: 720 };
        terrain.updateViewport(view);
        const built = terrain.getStats().rebuilds;
        terrain.updateViewport(view);
        expect(terrain.getStats().rebuilds).toBe(built);

        expect(contextChange.add).toHaveBeenCalledWith(terrain);
        terrain.contextChange();
        terrain.updateViewport(view);
        expect(terrain.getStats().rebuilds).toBe(built * 2);
        terrain.destroy();
        expect(contextChange.remove).toHaveBeenCalledWith(terrain);
    });

    test("growing the map redraws newly added area without stale dimensions", () => {
        const tileSize = 48;
        const smallGrid = {
            width: 32,
            height: 32,
            tileSize,
            biome: "desert",
            tiles: new Uint8Array(32 * 32),
            richMask: new Uint8Array(32 * 32),
            stripMines: []
        };
        const mockRenderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(mockRenderer, smallGrid, { maxCachedChunks: 36 });
        terrain.updateViewport({ x: 0, y: 0, width: 1280, height: 720 });
        expect(terrain.getStats().totalChunks).toBe(4);
        const initialRebuilds = terrain.getStats().rebuilds;

        // Grow the map to 64x64 (16 chunks) and call redrawAll()
        const grownGrid = {
            width: 64,
            height: 64,
            tileSize,
            biome: "winter",
            tiles: new Uint8Array(64 * 64),
            richMask: new Uint8Array(64 * 64),
            stripMines: []
        };
        grownGrid.tiles[63 * 64 + 63] = TERRAIN.CRYSTAL;
        terrain.redrawAll(grownGrid);
        expect(terrain.getStats().totalChunks).toBe(16);
        expect(terrain.getStats().cachedChunks).toBe(0);

        // Pan into the newly added bottom-right corner chunk (3, 3)
        terrain.updateViewport({ x: 48 * tileSize, y: 48 * tileSize, width: 768, height: 768 });
        const after = terrain.getStats();
        expect(after.visibleChunks).toBeGreaterThanOrEqual(1);
        expect(after.rebuilds).toBeGreaterThan(initialRebuilds);
        expect(terrain.chunks.has(terrain._chunkKey(3, 3))).toBe(true);
        terrain.destroy();
    });
});

describe("Drawn terrain tiles in a match", () => {
    // jsdom has no canvas pictures, and the light and dark patches are drawn on one
    beforeEach(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {}
    }));
    afterEach(() => jest.restoreAllMocks());

    /** An atlas manager that has loaded temperate art only. */
    function temperateAtlas({ plants = false } = {}) {
        const atlases = new TextureAtlasManager();
        const animations = {};
        const textures = new Map();
        const names = ["water", "shore", "ground", "earth", "road", "water-shore", "shore-ground", "ground-earth", "earth-road", "cliff"];
        for (const name of names) {
            const frames = Array.from({ length: 16 }, () => {
                textures.set(textures.size, `${name}-${textures.size}`);
                return textures.size - 1;
            });
            animations[name] = { frames: [frames] };
        }
        atlases.manifest = { sprites: { "terrain-temperate": { animations } } };
        atlases.sprites.set("terrain-temperate", textures);
        if (plants) {
            for (const [id, kinds] of Object.entries({ "n-trees-temperate": ["oak", "autumn", "birch", "pine", "poplar", "bush"], "n-ground-temperate": ["tuft", "tallgrass", "leaves", "twigs", "log", "stump", "mushrooms", "pebbles", "stones"] })) {
                atlases.manifest.sprites[id] = { anchor: [0.4, 0.6], animations: Object.fromEntries(kinds.map((kind, i) => [kind, { frames: [[i]] }])) };
                atlases.sprites.set(id, new Map(kinds.map((kind, i) => [i, `${id}:${kind}`])));
            }
        }
        return new TerrainTileAtlas(atlases);
    }

    function drawnTiles(biome, tiles = new Uint8Array(16 * 16).fill(TERRAIN.GROUND), art = {}) {
        const drawn = [];
        const pictures = (container) => (container.children || []).map((s) => s.texture);
        // Tiles and plants are strings here, the patches of light and dark ground are not
        const renderer = { render: ({ container }) => drawn.push(...pictures(container).filter((t) => typeof t === "string")) };
        const grid = { width: 16, height: 16, tileSize: 48, biome, tiles, stripMines: [] };
        const terrain = new ChunkedTerrainRenderer(renderer, grid, { tileAtlas: temperateAtlas(art) });
        terrain.updateViewport({ x: 0, y: 0, width: 700, height: 700 });
        return { drawn, terrain };
    }

    test("draws a tile for every square, also under trees, crystals and bridges", () => {
        const tiles = new Uint8Array(16 * 16).fill(TERRAIN.GROUND);
        tiles[20] = TERRAIN.TREES;
        tiles[40] = TERRAIN.CRYSTAL;
        tiles[60] = TERRAIN.BRIDGE;
        const { drawn } = drawnTiles("temperate", tiles);
        expect(drawn).toHaveLength(256);
        expect(drawn.every(Boolean)).toBe(true);
    });

    test("keeps the plain colours for a biome without art", () => {
        expect(drawnTiles("desert").drawn).toHaveLength(0);
        expect(drawnTiles("winter").drawn).toHaveLength(0);
    });

    test("draws a tree on every forest tile, over the ground", () => {
        const tiles = new Uint8Array(16 * 16).fill(TERRAIN.GROUND);
        tiles[20] = tiles[21] = tiles[36] = TERRAIN.TREES;
        const { drawn } = drawnTiles("temperate", tiles, { plants: true });
        const trees = drawn.filter((t) => t.startsWith("n-trees"));
        expect(trees.length).toBeGreaterThanOrEqual(3);
        expect(drawn.findIndex((t) => t.startsWith("n-"))).toBe(256);
        expect(drawn.slice(-trees.length)).toEqual(trees);
    });

    test("a changed tile redraws with new blends", () => {
        const { drawn, terrain } = drawnTiles("temperate");
        drawn.length = 0;
        terrain.grid.tiles[5 * 16 + 5] = TERRAIN.WATER;
        terrain.invalidateTile(5, 5);
        terrain.updateViewport({ x: 0, y: 0, width: 700, height: 700 });
        expect(drawn.filter((t) => t.startsWith("water-shore"))).not.toHaveLength(0);
    });

    test("uses 3D n-cliffs and n-quarry sprites with 8-neighbor diagonals, 16-mask bends, 3-stage ramps, and seam states (RA04)", () => {
        const atlases = new TextureAtlasManager();
        const terrainAnims = {};
        const terrainTextures = new Map();
        for (const name of ["water", "shore", "ground", "earth", "road", "water-shore", "shore-ground", "ground-earth", "earth-road", "cliff"]) {
            terrainTextures.set(terrainTextures.size, `${name}-base`);
            terrainAnims[name] = { frames: [[terrainTextures.size - 1]] };
        }
        atlases.manifest = { sprites: { "terrain-temperate": { animations: terrainAnims } } };
        atlases.sprites.set("terrain-temperate", terrainTextures);

        const cliffAnims = {};
        const cliffTextures = new Map();
        for (const name of ["south", "north", "east", "west", "corner-nw", "corner-ne", "corner-sw", "corner-se", "ramp-south", "ramp-north", "ramp-east", "ramp-west", "c0", "c16", "c64", "c80"]) {
            cliffTextures.set(cliffTextures.size, `n-cliffs:${name}`);
            cliffAnims[name] = { frames: [[cliffTextures.size - 1]] };
        }
        atlases.manifest.sprites["n-cliffs-temperate"] = { size: [64, 64], anchor: [0.5, 0.5], animations: cliffAnims };
        atlases.sprites.set("n-cliffs-temperate", cliffTextures);

        const quarryAnims = {};
        const quarryTextures = new Map();
        const masks = Array.from({ length: 14 }, (_, i) => i + 1);
        const maskAnims = [...masks.map((m) => `bench-m${m}`), ...masks.map((m) => `deep-m${m}`)];
        for (const name of [...maskAnims, "bench-flat", "deep-floor", "haul-track"]) {
            const frames = [0, 1, 2, 3].map((f) => {
                const idx = quarryTextures.size;
                quarryTextures.set(idx, `n-quarry:${name}:${f}`);
                return idx;
            });
            quarryAnims[name] = { frames: [frames] };
        }
        for (const name of ["ramp-north", "ramp-south", "ramp-east", "ramp-west"]) {
            const frames = Array.from({ length: 12 }, (_, f) => {
                const idx = quarryTextures.size;
                quarryTextures.set(idx, `n-quarry:${name}:${f}`);
                return idx;
            });
            quarryAnims[name] = { frames: [frames] };
        }
        for (const res of ["steel", "copper", "concrete"]) {
            for (const place of ["wall", "floor"]) {
                const name = `seam-${res}-${place}`;
                const frames = [0, 1, 2, 3, 4, 5].map((f) => {
                    const idx = quarryTextures.size;
                    quarryTextures.set(idx, `n-quarry:${name}:${f}`);
                    return idx;
                });
                quarryAnims[name] = { frames: [frames] };
            }
        }
        atlases.manifest.sprites["n-quarry-temperate"] = { size: [48, 48], anchor: [0, 0], animations: quarryAnims };
        atlases.sprites.set("n-quarry-temperate", quarryTextures);

        const drawn = [];
        const renderer = { render: ({ container }) => drawn.push(...(container.children || []).map((s) => s.texture).filter((t) => typeof t === "string")) };
        const tiles = new Uint8Array(16 * 16).fill(TERRAIN.GROUND);
        // Diagonal 3-tile cliff ridge (c64 -> c80 -> c16)
        tiles[1 * 16 + 1] = TERRAIN.CLIFF;
        tiles[2 * 16 + 2] = TERRAIN.CLIFF;
        tiles[3 * 16 + 3] = TERRAIN.CLIFF;
        const seam = { x: 6, y: 6, resourceType: "steel", band: "floor", amount: 100, maxAmount: 100, depleted: false, surface: "steel" };
        // Concave organic pit: 3x3 depth=2 block plus side bench notch creating bench-m14 / deep-m14
        const pitTiles = [
            { x: 5, y: 5, depth: 2 }, { x: 6, y: 5, depth: 2 }, { x: 7, y: 5, depth: 2 },
            { x: 5, y: 6, depth: 2 }, { x: 6, y: 6, depth: 2 }, { x: 7, y: 6, depth: 2 },
            { x: 5, y: 7, depth: 2 }, { x: 6, y: 7, depth: 2 }, { x: 7, y: 7, depth: 2 },
            { x: 4, y: 5, depth: 1 }, { x: 4, y: 6, depth: 1 }, { x: 4, y: 7, depth: 1 },
            { x: 5, y: 4, depth: 1 }, { x: 6, y: 4, depth: 1 }, { x: 7, y: 4, depth: 1 }, { x: 8, y: 5, depth: 1 },
            { x: 8, y: 6, depth: 1 }, { x: 8, y: 7, depth: 1 }, { x: 5, y: 8, depth: 1 }, { x: 6, y: 8, depth: 1 }, { x: 7, y: 8, depth: 1 }
        ];
        const rampTiles = [
            { x: 5, y: 3 }, { x: 6, y: 3 }, { x: 7, y: 3 }, { x: 8, y: 3 },
            { x: 5, y: 4 }, { x: 6, y: 4 }, { x: 7, y: 4 }, { x: 8, y: 4 },
            { x: 5, y: 5 }, { x: 6, y: 5 }, { x: 7, y: 5 }, { x: 8, y: 5 }
        ];
        const grid = {
            width: 16,
            height: 16,
            tileSize: 48,
            biome: "temperate",
            tiles,
            stripMines: [{
                id: "m1", x: 3, y: 2, width: 8, height: 8, centerX: 6, centerY: 6,
                resourceType: "steel", rampDirection: "north",
                coreBounds: { x: 5, y: 5, width: 3, height: 3 },
                pitTiles,
                ramps: [{ direction: "north", tiles: rampTiles }],
                rampTiles,
                seamTiles: [seam]
            }]
        };
        const terrain = new ChunkedTerrainRenderer(renderer, grid, { tileAtlas: new TerrainTileAtlas(atlases) });
        terrain.updateViewport({ x: 0, y: 0, width: 700, height: 700 });
        expect(drawn).toContain("n-cliffs:c64");
        expect(drawn).toContain("n-cliffs:c80");
        expect(drawn).toContain("n-cliffs:c16");
        expect(drawn.some((t) => /^n-quarry:bench-m14:/.test(t))).toBe(true);
        expect(drawn.some((t) => /^n-quarry:ramp-north:[0-3]$/.test(t))).toBe(true); // mouth stage 0
        expect(drawn.some((t) => /^n-quarry:ramp-north:[4-7]$/.test(t))).toBe(true); // grade stage 1
        expect(drawn.some((t) => /^n-quarry:ramp-north:(8|9|10|11)$/.test(t))).toBe(true); // toe stage 2
        expect(drawn.some((t) => /^n-quarry:haul-track:0$/.test(t))).toBe(true);
        // Ore lies deep (M54): its coloured tiles are never drawn, also without the drawings of its signs
        expect(drawn.some((t) => /^n-quarry:seam-/.test(t))).toBe(false);
        for (let pits = 1; pits <= 10; pits++) {
            drawn.length = 0;
            const resourceType = ["steel", "copper", "concrete"][pits % 3];
            const pit = createStripMineSite({
                id: `pit-${pits}`, x: 1, y: 1, width: 14, height: 13, resourceType,
                pocketCount: 1 + pits % 4, rampDirection: ["north", "east", "south", "west"][pits % 4]
            });
            expect(pit.seamTiles.length).toBeGreaterThan(0);
            const own = { ...grid, tiles: new Uint8Array(16 * 16).fill(TERRAIN.GROUND), stripMines: [pit] };
            new ChunkedTerrainRenderer(renderer, own, { tileAtlas: new TerrainTileAtlas(atlases) }).updateViewport({ x: 0, y: 0, width: 768, height: 768 });
            expect(drawn.some((t) => /^n-quarry:deep-/.test(t))).toBe(true);
            expect(drawn.filter((t) => /^n-quarry:seam-/.test(t))).toEqual([]);
        }
    });

    test("replaces coloured n-quarry seam tiles with GV69 n-ore-signs when present in atlas (GV69)", () => {
        const atlases = new TextureAtlasManager();
        const terrainAnims = {};
        const terrainTextures = new Map();
        for (const name of ["water", "shore", "ground", "earth", "road", "water-shore", "shore-ground", "ground-earth", "earth-road", "cliff"]) {
            terrainTextures.set(terrainTextures.size, `${name}-base`);
            terrainAnims[name] = { frames: [[terrainTextures.size - 1]] };
        }
        atlases.manifest = { sprites: { "terrain-temperate": { animations: terrainAnims } } };
        atlases.sprites.set("terrain-temperate", terrainTextures);

        const quarryAnims = {};
        const quarryTextures = new Map();
        const masks = Array.from({ length: 14 }, (_, i) => i + 1);
        for (const name of [...masks.map((m) => `bench-m${m}`), ...masks.map((m) => `deep-m${m}`), "bench-flat", "deep-floor", "haul-track"]) {
            const idx = quarryTextures.size;
            quarryTextures.set(idx, `n-quarry:${name}:0`);
            quarryAnims[name] = { frames: [[idx]] };
        }
        for (const name of ["ramp-north", "ramp-south", "ramp-east", "ramp-west"]) {
            const frames = Array.from({ length: 12 }, (_, f) => {
                const idx = quarryTextures.size;
                quarryTextures.set(idx, `n-quarry:${name}:${f}`);
                return idx;
            });
            quarryAnims[name] = { frames: [frames] };
        }
        for (const res of ["steel", "copper", "concrete"]) {
            for (const place of ["wall", "floor"]) {
                const idx = quarryTextures.size;
                quarryTextures.set(idx, `n-quarry:seam-${res}-${place}:0`);
                quarryAnims[`seam-${res}-${place}`] = { frames: [[idx]] };
            }
        }
        atlases.manifest.sprites["n-quarry-temperate"] = { size: [48, 48], anchor: [0, 0], animations: quarryAnims };
        atlases.sprites.set("n-quarry-temperate", quarryTextures);

        const oreSignAnims = {};
        const oreSignTextures = new Map();
        for (const name of [
            "stain-iron", "stain-copper", "stain-limestone",
            "survey-stakes", "drill-rig",
            "core-box-iron", "core-box-copper", "core-box-limestone", "core-box-rock",
            "test-shaft", "patch-rock-floor", "overburden-clearing",
            "band-iron-wall", "band-copper-wall", "band-limestone-wall", "band-coal-wall"
        ]) {
            const frames = [0, 1, 2, 3].map((f) => {
                const idx = oreSignTextures.size;
                oreSignTextures.set(idx, `n-ore-signs:${name}:${f}`);
                return idx;
            });
            oreSignAnims[name] = { frames: [frames] };
        }
        atlases.manifest.sprites["n-ore-signs-temperate"] = { size: [64, 64], anchor: [0.5, 0.5], animations: oreSignAnims };
        atlases.sprites.set("n-ore-signs-temperate", oreSignTextures);

        const drawn = [];
        const renderer = { render: ({ container }) => drawn.push(...(container.children || []).map((s) => s.texture).filter((t) => typeof t === "string")) };
        const tiles = new Uint8Array(16 * 16).fill(TERRAIN.GROUND);
        const pitTiles = [];
        for (let y = 4; y <= 9; y++) {
            for (let x = 4; x <= 9; x++) {
                pitTiles.push({ x, y, depth: x >= 5 && x <= 8 && y >= 5 && y <= 8 ? 2 : 1 });
            }
        }
        const seamTiles = [
            { x: 6, y: 6, pocketId: "p1", resourceType: "copper", band: "floor", amount: 100, maxAmount: 100, depleted: false, surface: "copper" },
            { x: 7, y: 6, pocketId: "p1", resourceType: "copper", band: "floor", amount: 100, maxAmount: 100, depleted: false, surface: "copper" },
            { x: 6, y: 7, pocketId: "p1", resourceType: "copper", band: "floor", amount: 40, maxAmount: 100, depleted: false, surface: "copper" },
            { x: 4, y: 5, pocketId: "p2", resourceType: "steel", band: "wall", amount: 100, maxAmount: 100, depleted: false, surface: "steel" }
        ];
        const grid = {
            width: 16,
            height: 16,
            tileSize: 48,
            biome: "temperate",
            tiles,
            stripMines: [{
                id: "m1", x: 3, y: 3, width: 8, height: 8, centerX: 6, centerY: 6,
                resourceType: "copper", rampDirection: "north",
                coreBounds: { x: 5, y: 5, width: 3, height: 3 },
                pitTiles,
                ramps: [],
                rampTiles: [],
                seamTiles
            }]
        };
        const terrain = new ChunkedTerrainRenderer(renderer, grid, { tileAtlas: new TerrainTileAtlas(atlases) });
        terrain.updateViewport({ x: 0, y: 0, width: 700, height: 700 });

        expect(drawn.some((t) => /^n-quarry:seam-/.test(t))).toBe(false);
        expect(drawn.some((t) => /^n-ore-signs:patch-rock-floor:/.test(t))).toBe(true);
        expect(drawn.some((t) => /^n-ore-signs:stain-copper:/.test(t))).toBe(true);
        expect(drawn.some((t) => /^n-ore-signs:overburden-clearing:/.test(t))).toBe(true);
        expect(drawn.some((t) => /^n-ore-signs:band-/.test(t))).toBe(false); // the pit isn't deep yet
        // A stain and one or two things that miners left, another set for each patch
        const signs = drawn.filter((t) => /^n-ore-signs:(survey-stakes|core-box-copper|drill-rig|test-shaft):/.test(t));
        expect(signs.length).toBeGreaterThanOrEqual(1);

        grid.stripMines[0].level = 2;
        drawn.length = 0;
        terrain.invalidateTile(4, 5);
        terrain.updateViewport({ x: 0, y: 0, width: 700, height: 700 });
        expect(drawn.some((t) => /^n-ore-signs:band-(iron|coal)-wall:/.test(t))).toBe(true);
    });

    test("renders craters only at local-maximum shelled peaks to prevent honeycomb grids (M21)", () => {
        const atlases = new TextureAtlasManager();
        const cgTextures = new Map();
        const cgAnims = {};
        for (const anim of ["scorched", "ash-regrowth", "churned", "crater-small-dry", "crater-small-wet", "crater-large-dry", "crater-large-wet"]) {
            const frames = [];
            for (let f = 0; f < 12; f++) {
                const idx = cgTextures.size;
                cgTextures.set(idx, `cg:${anim}:${f}`);
                frames.push(idx);
            }
            cgAnims[anim] = { frames: [frames] };
        }
        atlases.manifest = { sprites: { "changed-ground-temperate": { size: [64, 64], anchor: [0.5, 0.5], animations: cgAnims } } };
        atlases.sprites.set("changed-ground-temperate", cgTextures);

        const ground = {
            blockCount: 1,
            values: new Map(),
            getBurnt: () => 0,
            getCrystal: () => 0,
            getWorn: () => 0,
            getWet: () => 0,
            getShelled(x, y) { return this.values.get(`${x},${y}`) || 0; },
            hasDirtyTiles: () => false
        };
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                ground.values.set(`${8 + dx},${8 + dy}`, dx === 0 && dy === 0 ? 190 : 120);
            }
        }
        const grid = { width: 16, height: 16, tileSize: 48, biome: "temperate", tiles: new Uint8Array(16 * 16).fill(TERRAIN.GROUND) };
        const renderer = { render: () => {} };
        const terrain = new ChunkedTerrainRenderer(renderer, grid, { tileAtlas: new TerrainTileAtlas(atlases), ground });
        const overlay = terrain._createBattleGroundOverlay({ x0: 0, y0: 0, width: 16, height: 16 }, 48);
        const craterSprites = overlay.sprites.filter((s) => typeof s.texture === "string" && s.texture.includes("crater-"));
        expect(craterSprites).toHaveLength(1);
        expect(craterSprites[0].texture).toContain("crater-large-dry");
    });
});

describe("ChunkedTerrainRenderer static cache & per-frame rebuild cap", () => {
    beforeEach(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {}
    }));
    afterEach(() => jest.restoreAllMocks());

    test("ground-only dirty invalidation reuses static caches while structural invalidation clears them", () => {
        const tiles = new Uint8Array(32 * 32).fill(TERRAIN.GROUND);
        for (let x = 0; x < 32; x++) tiles[5 * 32 + x] = TERRAIN.ROAD;
        const grid = { width: 32, height: 32, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
        const renderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(renderer, grid, { chunkTiles: 16 });
        const roadSpy = jest.spyOn(terrain, "_createRoadTextures");
        const vp = { x: 0, y: 0, width: 32 * 48, height: 32 * 48 };

        terrain.updateViewport(vp);
        expect(roadSpy).toHaveBeenCalledTimes(4);

        // Ground-only dirty marks must reuse cached static road textures
        terrain.invalidateGroundTile(5, 5);
        terrain.updateViewport(vp);
        expect(roadSpy).toHaveBeenCalledTimes(4);

        // Structural tile edit must clear the static cache and re-render affected road chunk(s)
        terrain.invalidateTile(5, 5);
        terrain.updateViewport(vp);
        expect(roadSpy.mock.calls.length).toBeGreaterThan(4);

        const afterTileCalls = roadSpy.mock.calls.length;
        // Eviction must destroy cached textures cleanly without throwing
        terrain._evictChunk(terrain._chunkKey(0, 0));
        terrain.updateViewport(vp);
        expect(roadSpy).toHaveBeenCalledTimes(afterTileCalls + 1);
        terrain.destroy();
    });

    test("maxDirtyRebuildsPerFrame caps ground-dirty rebuilds while building uncached chunks immediately", () => {
        const tiles = new Uint8Array(32 * 32).fill(TERRAIN.GROUND);
        const grid = { width: 32, height: 32, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
        const renderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(renderer, grid, {
            chunkTiles: 16,
            maxDirtyRebuildsPerFrame: 1
        });
        const vp = { x: 0, y: 0, width: 32 * 48, height: 32 * 48 };

        // All 4 uncached visible chunks build immediately on first view
        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(4);

        // Mark all 4 chunks ground-dirty -> only 1 rebuilds per frame until caught up
        terrain.invalidateGroundTile(15, 15);
        expect(terrain.dirtyChunks.size).toBe(4);

        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(5);
        expect(terrain.dirtyChunks.size).toBe(3);

        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(6);
        expect(terrain.dirtyChunks.size).toBe(2);

        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(7);
        expect(terrain.dirtyChunks.size).toBe(1);

        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(8);
        expect(terrain.dirtyChunks.size).toBe(0);
        terrain.destroy();
    });

    test("repaintShare leaves time between repaints, and every block gets its turn", () => {
        const tiles = new Uint8Array(32 * 32).fill(TERRAIN.GROUND);
        const grid = { width: 32, height: 32, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
        const terrain = new ChunkedTerrainRenderer(createMockPixiRenderer(), grid, { chunkTiles: 16, repaintShare: 0.1 });
        const vp = { x: 0, y: 0, width: 32 * 48, height: 32 * 48 };
        let now = 1000;
        const clock = jest.spyOn(performance, "now").mockImplementation(() => now);
        try {
            terrain.updateViewport(vp);
            const build = terrain._buildChunk.bind(terrain);
            const painted = [];
            terrain._buildChunk = (cx, cy, options) => {
                painted.push(`${cx},${cy}`);
                now += 15;
                return build(cx, cy, options);
            };
            for (let picture = 0; picture < 60; picture++) {
                terrain.invalidateGroundTile(15, 15); // on the corner of all four
                terrain.updateViewport(vp);
                now += 10;
            }
            expect(painted.length).toBeGreaterThanOrEqual(4);
            expect(painted.length).toBeLessThanOrEqual(6); // 15 ms of every 150
            expect(new Set(painted).size).toBe(4);
        } finally {
            clock.mockRestore();
            terrain.destroy();
        }
    });

    test("maxFullBuildsPerFrame builds burst chunks immediately then upgrades deferred static overlays", () => {
        const tiles = new Uint8Array(48 * 48).fill(TERRAIN.GROUND);
        // Paint roads across all 4 newly uncovered chunks so static road rasterization runs
        for (let x = 0; x < 48; x++) {
            tiles[20 * 48 + x] = TERRAIN.ROAD;
            tiles[36 * 48 + x] = TERRAIN.ROAD;
        }
        const grid = { width: 48, height: 48, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
        const renderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(renderer, grid, {
            chunkTiles: 16,
            maxDirtyRebuildsPerFrame: 2,
            maxFullBuildsPerFrame: 1
        });
        const roadSpy = jest.spyOn(terrain, "_createRoadTextures");

        // Frame 1 (initial view load) builds chunk (0,0) in full (width/height < 16*48 stays inside chunk 0,0)
        terrain.updateViewport({ x: 0, y: 0, width: 12 * 48, height: 12 * 48 });
        expect(terrain.getStats().rebuilds).toBe(1);
        expect(roadSpy).toHaveBeenCalledTimes(1);

        // Frame 2 jumps to cover 4 uncached chunks (1,1), (2,1), (1,2), (2,2):
        // all 4 render immediately (zero blank gap), only 1 gets full static overlays this frame
        const burstVp = { x: 16 * 48 + 1, y: 16 * 48 + 1, width: 28 * 48, height: 28 * 48 };
        terrain.updateViewport(burstVp);
        expect(terrain.getStats().rebuilds).toBe(5);
        expect(roadSpy).toHaveBeenCalledTimes(2);
        expect(terrain.dirtyChunks.size).toBe(3);

        // Each subsequent frame upgrades 1 deferred chunk without blocking
        terrain.updateViewport(burstVp);
        expect(roadSpy).toHaveBeenCalledTimes(3);
        expect(terrain.dirtyChunks.size).toBe(2);

        terrain.updateViewport(burstVp);
        expect(roadSpy).toHaveBeenCalledTimes(4);
        expect(terrain.dirtyChunks.size).toBe(1);

        terrain.updateViewport(burstVp);
        expect(roadSpy).toHaveBeenCalledTimes(5);
        expect(terrain.dirtyChunks.size).toBe(0);
        terrain.destroy();
    });

    test("staged prefetchMargin prewarms adjacent off-screen chunks across idle frames", () => {
        const tiles = new Uint8Array(48 * 48).fill(TERRAIN.GROUND);
        for (let y = 0; y < 48; y++) {
            for (let x = 0; x < 48; x++) {
                if (y === 8 || x === 24) tiles[y * 48 + x] = TERRAIN.ROAD;
            }
        }
        const grid = { width: 48, height: 48, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
        const renderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(renderer, grid, {
            chunkTiles: 16,
            maxCachedChunks: 4,
            maxFullBuildsPerFrame: 1,
            prefetchMargin: 1
        });
        const roadSpy = jest.spyOn(terrain, "_createRoadTextures");
        const vp = { x: 0, y: 0, width: 12 * 48, height: 12 * 48 };

        // Frame 1 builds only visible chunk (0,0)
        terrain.updateViewport(vp);
        expect(terrain.getStats().cachedChunks).toBe(1);
        expect(roadSpy).toHaveBeenCalledTimes(1);

        // Idle frames advance pending prefetch stages until an adjacent chunk is cached hidden
        let sawStaged = false;
        for (let i = 0; i < 6; i++) {
            terrain.updateViewport(vp);
            if (terrain._pendingPrefetch) sawStaged = true;
            expect(terrain.getStats().cachedChunks).toBeLessThanOrEqual(4);
        }
        expect(sawStaged || terrain.getStats().cachedChunks > 1).toBe(true);
        expect(terrain.getStats().cachedChunks).toBeGreaterThan(1);
        expect(terrain.getStats().cachedChunks).toBeLessThanOrEqual(4);
        terrain.destroy();
    });

    test("asyncStaticOverlays offloads burst chunks to worker pool and stamps when ready", () => {
        const tiles = new Uint8Array(48 * 48).fill(TERRAIN.GROUND);
        for (let x = 0; x < 48; x++) tiles[20 * 48 + x] = TERRAIN.ROAD;
        const grid = { width: 48, height: 48, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
        const renderer = createMockPixiRenderer();
        const prevWorker = globalThis.Worker;
        const fakeWorkers = [];
        globalThis.Worker = class FakeWorker {};
        const createSurfaceWorker = () => {
            const w = {
                messages: [],
                onmessage: null,
                onerror: null,
                postMessage(msg) { this.messages.push(msg); },
                terminate() { this.terminated = true; }
            };
            fakeWorkers.push(w);
            return w;
        };

        try {
            const terrain = new ChunkedTerrainRenderer(renderer, grid, {
                chunkTiles: 16,
                maxFullBuildsPerFrame: 1,
                asyncStaticOverlays: true,
                surfaceWorkerCount: 2,
                createSurfaceWorker
            });
            const roadSpy = jest.spyOn(terrain, "_createRoadTextures");

            // Frame 1 builds starting chunk synchronously so first frame is complete
            terrain.updateViewport({ x: 0, y: 0, width: 12 * 48, height: 12 * 48 });
            expect(roadSpy).toHaveBeenCalledTimes(1);
            expect(fakeWorkers[0].messages.some((m) => m.type === "init")).toBe(true);

            // Frame 2 uncovers chunk (1,1): base terrain draws immediately, road rasterizer is NOT called on main thread
            terrain.updateViewport({ x: 16 * 48 + 1, y: 16 * 48 + 1, width: 12 * 48, height: 12 * 48 });
            expect(roadSpy).toHaveBeenCalledTimes(1);
            const renderMsg = fakeWorkers.flatMap((w) => w.messages).find((m) => m.type === "renderChunk");
            expect(renderMsg).toBeDefined();
            const ownerWorker = fakeWorkers.find((w) => w.messages.includes(renderMsg));
            const key11 = terrain._chunkKey(1, 1);
            expect(terrain.chunks.get(key11).staticPending).toBe(true);

            // Worker returns finished static surfaces -> chunk is queued dirty for fast <1ms stamp
            ownerWorker.onmessage({
                data: {
                    type: "chunkDone",
                    reqId: renderMsg.reqId,
                    epoch: renderMsg.epoch,
                    key: renderMsg.key,
                    cancelled: false,
                    needBorder: renderMsg.needBorder,
                    needRoad: renderMsg.needRoad,
                    needStripMine: renderMsg.needStripMine,
                    borderStatic: null,
                    road: null,
                    stripMine: null
                }
            });
            expect(terrain.chunks.get(key11).staticPending).toBe(false);
            expect(terrain.dirtyChunks.has(key11)).toBe(true);

            terrain.updateViewport({ x: 16 * 48 + 1, y: 16 * 48 + 1, width: 12 * 48, height: 12 * 48 });
            expect(terrain.dirtyChunks.has(key11)).toBe(false);
            expect(roadSpy).toHaveBeenCalledTimes(1);

            terrain.destroy();
            expect(fakeWorkers.every((w) => w.terminated)).toBe(true);
        } finally {
            globalThis.Worker = prevWorker;
        }
    });

    describe("painting in steps (P08)", () => {
        const screen = (tx) => ({ x: tx * 48, y: 0, width: 16 * 48 - 1, height: 16 * 48 - 1 });
        const key = (cx) => cx;
        let clock;
        let perRead;

        beforeEach(() => {
            clock = 0;
            perRead = 1;
            jest.spyOn(performance, "now").mockImplementation(() => { clock += perRead; return clock; });
        });
        afterEach(() => jest.restoreAllMocks());

        function make(options = {}) {
            const tiles = new Uint8Array(96 * 16).fill(TERRAIN.GROUND);
            const grid = { width: 96, height: 16, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
            const terrain = new ChunkedTerrainRenderer(createMockPixiRenderer(), grid, { chunkTiles: 16, paintBudgetMs: 4, ...options });
            terrain.updateViewport(screen(0));
            return terrain;
        }
        const untilDone = (terrain, viewport) => {
            let pictures = 0;
            do { terrain.updateViewport(viewport); pictures++; } while (terrain._painting && pictures < 500);
            return pictures;
        };

        test("a new chunk takes several pictures and shows plain ground until it is finished", () => {
            const terrain = make();
            perRead = 3;
            terrain.updateViewport(screen(1));
            expect(terrain.chunks.has(key(1))).toBe(false);
            expect([...terrain._plainGround.keys()]).toEqual([key(1)]);
            expect(untilDone(terrain, screen(1))).toBeGreaterThan(1);
            expect(terrain.chunks.get(key(1)).sprite.visible).toBe(true);
            expect(terrain._plainGround.size).toBe(0);
            terrain.destroy();
        });

        test("a repaint is asked for once for many changes, and the old picture stays until the new one is finished", () => {
            const terrain = make();
            const paint = jest.spyOn(terrain, "_paintChunk");
            const entry = terrain.chunks.get(key(0));
            const old = entry.texture;
            for (let x = 2; x < 12; x++) terrain.invalidateGroundTile(x, 5);
            terrain.updateViewport(screen(0));
            expect(terrain._painting).not.toBeNull();
            expect(entry.sprite.texture).toBe(old);
            untilDone(terrain, screen(0));
            expect(entry.sprite.texture).not.toBe(old);
            for (let i = 0; i < 20; i++) terrain.updateViewport(screen(0));
            expect(paint).toHaveBeenCalledTimes(1);
            terrain.destroy();
        });

        test("a change while a chunk is being painted asks for one more", () => {
            const terrain = make();
            const paint = jest.spyOn(terrain, "_paintChunk");
            terrain.invalidateGroundTile(5, 5);
            terrain.updateViewport(screen(0));
            terrain.updateViewport(screen(0));
            terrain.updateViewport(screen(0));
            expect(terrain._painting).not.toBeNull();
            terrain.invalidateGroundTile(6, 5);
            for (let i = 0; i < 200; i++) terrain.updateViewport(screen(0));
            expect(paint).toHaveBeenCalledTimes(2);
            expect(terrain.dirtyChunks.size).toBe(0);
            terrain.destroy();
        });

        test("the ring is painted ahead, first where the view is going", () => {
            const terrain = make({ prefetchMargin: 1 });
            terrain.updateViewport(screen(32)); // a jump
            terrain.updateViewport(screen(31.9));
            terrain.updateViewport(screen(32));
            terrain.updateViewport(screen(32));
            const order = [];
            const start = terrain._startPainting;
            terrain._dropPainting();
            for (const k of [1, 3]) if (terrain.chunks.has(k)) terrain._evictChunk(k);
            terrain._startPainting = function (c, ...rest) { order.push(c.cx); return start.call(this, c, ...rest); };
            terrain.updateViewport(screen(32.01));
            expect(order[0]).toBe(3);
            terrain.destroy();
        });

        test("a jump paints the screen in one picture on a fast computer, and in a few short ones on a slow one (M109)", () => {
            perRead = 0.2;
            const fast = make();
            fast.updateViewport(screen(64));
            expect(fast.chunks.has(key(4))).toBe(true);
            expect(fast._plainGround.size).toBe(0);
            fast.destroy();

            const slow = make();
            perRead = 5;
            slow.updateViewport(screen(64));
            expect([...slow._plainGround.keys()]).toEqual([key(4)]);
            expect(untilDone(slow, screen(64))).toBeLessThan(12);
            expect(slow._plainGround.size).toBe(0);
            slow.destroy();
        });

        test("a chunk drawn without its roads and edges comes before new marks and does not wait for them (M109)", () => {
            const terrain = make();
            const entry = terrain.chunks.get(key(0));
            entry.rough = true;
            terrain.dirtyChunks.add(key(0));
            terrain._repaintAfterMs = Infinity;
            untilDone(terrain, screen(0));
            expect(entry.rough).toBe(false);
            terrain.destroy();
        });

        test("behind the loading picture the whole screen and the ring around it are painted to the end (M109)", () => {
            const terrain = make({ prefetchMargin: 1 });
            terrain.chunks.get(key(0)).rough = true;
            terrain.finishView(screen(16), { ringMs: 10000 });
            for (const k of [0, 1, 2]) expect(terrain.chunks.get(key(k))?.rough).toBe(false);
            expect(terrain.chunks.get(key(1)).sprite.visible).toBe(true);
            expect(terrain._plainGround.size).toBe(0);
            terrain.destroy();
        });

        test("new crystals repaint their chunk without working out the edges of the whole map again", () => {
            const terrain = make();
            const corners = jest.spyOn(terrain.waterSurface, "updateShoreField");
            const grid = terrain._ensureAutotileGrid();
            terrain.grid.tiles[5 * 96 + 5] = TERRAIN.CRYSTAL;
            terrain.invalidateTile(5, 5);
            expect(terrain.dirtyChunks.has(key(0))).toBe(true);
            terrain.updateViewport(screen(0));
            expect(terrain._ensureAutotileGrid()).toBe(grid);
            expect(corners).not.toHaveBeenCalled();

            terrain.grid.tiles[5 * 96 + 5] = TERRAIN.WATER;
            terrain.invalidateTile(5, 5);
            terrain.updateViewport(screen(0));
            expect(terrain._ensureAutotileGrid()).not.toBe(grid);
            expect(corners).toHaveBeenCalledTimes(1);
            terrain.destroy();
        });

        test("a change of the ground drops a half painted chunk, and clearing the map leaves nothing behind", () => {
            const terrain = make();
            terrain.updateViewport(screen(1));
            terrain.updateViewport(screen(1));
            terrain.invalidateChunk(1, 0);
            expect(terrain._painting).toBeNull();
            untilDone(terrain, screen(1));
            expect(terrain.chunks.has(key(1))).toBe(true);
            terrain.clearChunks();
            expect(terrain._plainGround.size).toBe(0);
            terrain.destroy();
        });
    });
});
