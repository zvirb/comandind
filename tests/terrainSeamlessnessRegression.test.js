/**
 * Comprehensive regression suite locking in every terrain tile-fitting lesson
 * from GT13 and RA04 v2 (#461):
 *  1. Exhaustive 128-pair Wang edge continuity for bench-m* and deep-m* (all 3 climates).
 *  2. End-to-end organic strip mines (wings/canyon/cross x N/S/E/W ramps) via
 *     createStripMineSite -> ChunkedTerrainRenderer -> pixel composite.
 *  3. Zero outside-ground spill for wall-embedded seams across all 14 outer bench masks.
 *  4. Unified 8-neighbor 64x64 skirted cliffs: NW-SE & NE-SW diagonals, L-bends, spurs,
 *     concave plateau bends, all 4 cliff ramps, zero double-alpha overlap, zero background
 *     boxes, and zero pitch-black overhang crushing.
 *  5. Chunk-boundary invariance (chunkTiles=4 vs chunkTiles=16).
 *  6. Seam-audit CLI (`check-tile-seams.mjs`) smoke check.
 */

jest.mock("pixi.js", () => {
    class MockContainer {
        constructor() { this.children = []; this.label = ""; this.parent = null; }
        addChild(c) { c.parent = this; this.children.push(c); return c; }
        removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; return c; }
        destroy() { this.children = []; }
    }
    class MockGraphics {
        clear() { return this; }
        rect() { return this; }
        circle() { return this; }
        poly() { return this; }
        ellipse() { return this; }
        roundRect() { return this; }
        moveTo() { return this; }
        lineTo() { return this; }
        fill() { return this; }
        stroke() { return this; }
        destroy() {}
    }
    class MockSprite {
        constructor({ texture }) {
            this.texture = texture;
            this.x = 0;
            this.y = 0;
            this.w = 0;
            this.h = 0;
            this.visible = true;
            this.parent = null;
            this.anchor = { x: 0, y: 0, set: (ax = 0, ay = ax) => { this.anchor.x = ax; this.anchor.y = ay; } };
            this.position = { set: (x, y) => { this.x = x; this.y = y; } };
            this.skew = { set: () => {} };
        }
        setSize(w, h = w) { this.w = w; this.h = h; }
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

import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { createCanvas } from "canvas";
import { TERRAIN, TILE_FLAGS } from "../src/map/TileMap.js";
import { createStripMineSite } from "../src/map/stripMines.js";
import { ChunkedTerrainRenderer, resolveCliff8Animation } from "../src/rendering/ChunkedTerrainRenderer.js";
import { buildTransitionShowcaseMap, resolveAutotileGrid } from "../src/mapgen/AutoTiler.js";
import { skirmishTerrain } from "../src/mapgen/SkirmishTerrain.js";
import {
    ALL_DIRECTIONS,
    CLIFF_TILE_SOCKETS,
    OPPOSITE_DIRECTION,
    QUARRY_RAMP_SOCKETS,
    WANG_MASK_SOCKETS,
    areCliffTilesCompatible,
    areQuarryRampTilesCompatible,
    areWangMasksCompatible,
    findConnectingQuarryRampTiles,
    selectConnectingCliffTile,
    selectConnectingWangMask,
    validateAutotileGridSockets
} from "../src/mapgen/tileSockets.js";
import { TerrainTileAtlas } from "../src/rendering/TerrainTileAtlas.js";
import { TextureAtlasManager } from "../src/rendering/TextureAtlasManager.js";
import { drawFrame as drawTerrainTemp } from "../art/shared/terrain-temperate/draw.js";
import { drawFrame as drawTerrainDesert } from "../art/shared/terrain-desert/draw.js";
import { drawFrame as drawTerrainWinter } from "../art/shared/terrain-winter/draw.js";
import { drawFrame as drawCliffTemp } from "../art/shared/n-cliffs-temperate/draw.js";
import { drawFrame as drawCliffDesert } from "../art/shared/n-cliffs-desert/draw.js";
import { drawFrame as drawCliffWinter } from "../art/shared/n-cliffs-winter/draw.js";
import { drawFrame as drawQuarryTemp } from "../art/shared/n-quarry-temperate/draw.js";
import { drawFrame as drawQuarryDesert } from "../art/shared/n-quarry-desert/draw.js";
import { drawFrame as drawQuarryWinter } from "../art/shared/n-quarry-winter/draw.js";

const TILE = 48;
const CLIFF_SIZE = 64;
const CLIMATES = ["temperate", "desert", "winter"];
const CLIMATE_BG = { temperate: "#5a6648", desert: "#9a8562", winter: "#9fa8b0" };
const TERRAIN_DRAWERS = { temperate: drawTerrainTemp, desert: drawTerrainDesert, winter: drawTerrainWinter };
const CLIFF_DRAWERS = { temperate: drawCliffTemp, desert: drawCliffDesert, winter: drawCliffWinter };
const QUARRY_DRAWERS = { temperate: drawQuarryTemp, desert: drawQuarryDesert, winter: drawQuarryWinter };

function readSpriteJson(id) {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared", id, "sprite.json"), "utf8"));
}

function renderCanvas(drawer, size, animation, frame, frames = 1) {
    const c = createCanvas(size, size);
    drawer(c.getContext("2d"), { animation, frame, frames, layer: "base", width: size, height: size });
    return c;
}

function renderData(drawer, size, animation, frame, frames = 1) {
    const c = renderCanvas(drawer, size, animation, frame, frames);
    return c.getContext("2d").getImageData(0, 0, size, size).data;
}

function lum(data, idx) {
    return 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
}

function borderDiffH(data, width, seamX, y0, y1) {
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
        const li = (y * width + (seamX - 1)) * 4;
        const ri = (y * width + seamX) * 4;
        sum += (Math.abs(data[li] - data[ri])
            + Math.abs(data[li + 1] - data[ri + 1])
            + Math.abs(data[li + 2] - data[ri + 2])) / 3;
        n++;
    }
    return sum / Math.max(1, n);
}

function borderDiffV(data, width, seamY, x0, x1) {
    let sum = 0;
    let n = 0;
    for (let x = x0; x < x1; x++) {
        const ti = ((seamY - 1) * width + x) * 4;
        const bi = (seamY * width + x) * 4;
        sum += (Math.abs(data[ti] - data[bi])
            + Math.abs(data[ti + 1] - data[bi + 1])
            + Math.abs(data[ti + 2] - data[bi + 2])) / 3;
        n++;
    }
    return sum / Math.max(1, n);
}

function buildMockAtlas(biome) {
    const atlases = new TextureAtlasManager();
    const terrainCfg = readSpriteJson(`terrain-${biome}`);
    const cliffCfg = readSpriteJson(`n-cliffs-${biome}`);
    const quarryCfg = readSpriteJson(`n-quarry-${biome}`);

    const register = (id, cfg) => {
        const texMap = new Map();
        const anims = {};
        for (const [anim, meta] of Object.entries(cfg.animations)) {
            const count = meta.frames;
            const list = [];
            for (let f = 0; f < count; f++) {
                const idx = texMap.size;
                texMap.set(idx, { spriteId: id, animation: anim, frame: f, frames: count });
                list.push(idx);
            }
            anims[anim] = { frames: [list] };
        }
        atlases.manifest.sprites[id] = { size: cfg.size, anchor: cfg.anchor, animations: anims };
        atlases.sprites.set(id, texMap);
    };

    atlases.manifest = { sprites: {} };
    register(`terrain-${biome}`, terrainCfg);
    register(`n-cliffs-${biome}`, cliffCfg);
    register(`n-quarry-${biome}`, quarryCfg);
    return { atlases, terrainCfg, cliffCfg, quarryCfg };
}

function captureChunkDraws(grid, chunkTiles, biome = "desert") {
    const { atlases } = buildMockAtlas(biome);
    const records = [];
    const targetToChunk = new Map();
    const renderer = {
        render: ({ container, target }) => {
            const origin = targetToChunk.get(target) || { x0: 0, y0: 0 };
            for (const child of container.children || []) {
                if (!child?.texture || typeof child.texture !== "object" || !child.texture.spriteId) continue;
                records.push({
                    spriteId: child.texture.spriteId,
                    animation: child.texture.animation,
                    frame: child.texture.frame,
                    frames: child.texture.frames,
                    wx: origin.x0 * grid.tileSize + child.x - child.w * child.anchor.x,
                    wy: origin.y0 * grid.tileSize + child.y - child.h * child.anchor.y,
                    w: child.w,
                    h: child.h,
                    chunkX0: origin.x0,
                    chunkY0: origin.y0
                });
            }
        }
    };
    const terrain = new ChunkedTerrainRenderer(renderer, grid, {
        tileAtlas: new TerrainTileAtlas(atlases),
        chunkTiles,
        biome
    });
    const origBuild = terrain._buildChunk.bind(terrain);
    terrain._buildChunk = (cx, cy) => {
        const entry = origBuild(cx, cy);
        return entry;
    };
    // Build every chunk directly so target -> chunk origin stays exact
    const cols = Math.ceil(grid.width / chunkTiles);
    const rows = Math.ceil(grid.height / chunkTiles);
    const origCreate = jest.requireMock("pixi.js").RenderTexture.create;
    jest.requireMock("pixi.js").RenderTexture.create = (opts) => {
        const tex = origCreate(opts);
        return tex;
    };
    for (let cy = 0; cy < rows; cy++) {
        for (let cx = 0; cx < cols; cx++) {
            const key = terrain._chunkKey(cx, cy);
            const preRender = renderer.render;
            renderer.render = ({ container, target }) => {
                if (target) targetToChunk.set(target, { x0: cx * chunkTiles, y0: cy * chunkTiles });
                preRender({ container, target });
            };
            origBuild(cx, cy);
            renderer.render = preRender;
            expect(terrain.chunks.has(key)).toBe(true);
        }
    }
    return records;
}

describe("Terrain seamlessness regression suite (GT13 + RA04 v2)", () => {
    describe("1. Exhaustive 128-pair Wang edge continuity for bench and deep quarry masks", () => {
        for (const climate of CLIMATES) {
            test(`${climate}: all 64 horizontal + 64 vertical matching pairs join below threshold`, () => {
                const drawer = QUARRY_DRAWERS[climate];
                const cfg = readSpriteJson(`n-quarry-${climate}`);
                const benchCache = Array.from({ length: 16 }, (_, m) => {
                    if (m === 0) return null;
                    if (m === 15) return renderCanvas(drawer, TILE, "bench-flat", 0, cfg.animations["bench-flat"].frames);
                    return renderCanvas(drawer, TILE, `bench-m${m}`, 0, cfg.animations[`bench-m${m}`].frames);
                });
                const deepCache = Array.from({ length: 16 }, (_, m) => {
                    if (m === 0) return null;
                    if (m === 15) return renderCanvas(drawer, TILE, "deep-floor", 0, cfg.animations["deep-floor"].frames);
                    return renderCanvas(drawer, TILE, `deep-m${m}`, 0, cfg.animations[`deep-m${m}`].frames);
                });

                const verifyLayer = (cache, bgFn) => {
                    const hc = createCanvas(TILE * 2, TILE);
                    const hCtx = hc.getContext("2d");
                    const vc = createCanvas(TILE, TILE * 2);
                    const vCtx = vc.getContext("2d");
                    let maxH = 0;
                    let maxV = 0;
                    let hPairs = 0;
                    let vPairs = 0;

                    for (let a = 0; a < 16; a++) {
                        const aTR = (a >> 1) & 1;
                        const aBR = (a >> 2) & 1;
                        const aBL = (a >> 3) & 1;
                        for (let b = 0; b < 16; b++) {
                            const bTL = b & 1;
                            const bTR = (b >> 1) & 1;
                            const bBL = (b >> 3) & 1;
                            if (aTR === bTL && aBR === bBL) {
                                hPairs++;
                                hCtx.clearRect(0, 0, TILE * 2, TILE);
                                bgFn(hCtx, TILE * 2, TILE);
                                if (cache[a]) hCtx.drawImage(cache[a], 0, 0);
                                if (cache[b]) hCtx.drawImage(cache[b], TILE, 0);
                                maxH = Math.max(maxH, borderDiffH(hCtx.getImageData(0, 0, TILE * 2, TILE).data, TILE * 2, TILE, 0, TILE));
                            }
                            if (aBL === bTL && aBR === bTR) {
                                vPairs++;
                                vCtx.clearRect(0, 0, TILE, TILE * 2);
                                bgFn(vCtx, TILE, TILE * 2);
                                if (cache[a]) vCtx.drawImage(cache[a], 0, 0);
                                if (cache[b]) vCtx.drawImage(cache[b], 0, TILE);
                                maxV = Math.max(maxV, borderDiffV(vCtx.getImageData(0, 0, TILE, TILE * 2).data, TILE, TILE, 0, TILE));
                            }
                        }
                    }
                    expect(hPairs).toBe(64);
                    expect(vPairs).toBe(64);
                    expect(maxH).toBeLessThan(5.8);
                    expect(maxV).toBeLessThan(5.8);
                };

                verifyLayer(benchCache, (ctx, w, h) => {
                    ctx.fillStyle = CLIMATE_BG[climate];
                    ctx.fillRect(0, 0, w, h);
                });
                verifyLayer(deepCache, (ctx, w, h) => {
                    for (let y = 0; y < h; y += TILE) {
                        for (let x = 0; x < w; x += TILE) ctx.drawImage(benchCache[15], x, y);
                    }
                });
            });
        }
    });

    describe("2. End-to-end organic strip mines (lobeModes x N/S/E/W ramps)", () => {
        const cases = [
            ["wings", "north"],
            ["canyon", "south"],
            ["cross", "east"],
            ["wings", "west"]
        ];

        for (const [lobeMode, rampDirection] of cases) {
            test(`${lobeMode} / ramp-${rampDirection} uses concave masks, continuous borders, and tapered haul-track`, () => {
                const site = createStripMineSite({
                    id: `reg-${lobeMode}-${rampDirection}`,
                    x: 2,
                    y: 2,
                    width: 14,
                    height: 14,
                    resourceType: "steel",
                    lobeMode,
                    rampDirection,
                    rampCount: 1,
                    pocketCount: 3
                });
                const width = 20;
                const height = 20;
                const grid = {
                    width,
                    height,
                    tileSize: TILE,
                    biome: "desert",
                    tiles: new Uint8Array(width * height).fill(TERRAIN.GROUND),
                    stripMines: [site]
                };
                const records = captureChunkDraws(grid, 20, "desert");
                const quarryDraws = records.filter((r) => r.spriteId === "n-quarry-desert");
                expect(quarryDraws.length).toBeGreaterThan(0);

                // Must emit concave inner-corner masks (prevents regression to 4-neighbor edgeDir)
                expect(quarryDraws.some((r) => /^bench-m(7|11|13|14)$/.test(r.animation))).toBe(true);
                expect(quarryDraws.some((r) => r.animation === `ramp-${rampDirection}` && r.frame < 4)).toBe(true);
                expect(quarryDraws.some((r) => r.animation === `ramp-${rampDirection}` && r.frame >= 8)).toBe(true);
                expect(quarryDraws.some((r) => r.animation === "haul-track")).toBe(true);

                // Composite onto real canvas and verify smooth internal borders
                const out = createCanvas(width * TILE, height * TILE);
                const ctx = out.getContext("2d");
                for (const r of records) {
                    const drawer = r.spriteId === "terrain-desert" ? TERRAIN_DRAWERS.desert : QUARRY_DRAWERS.desert;
                    const c = renderCanvas(drawer, TILE, r.animation, r.frame, r.frames);
                    ctx.drawImage(c, Math.round(r.wx), Math.round(r.wy));
                }
                const img = ctx.getImageData(0, 0, width * TILE, height * TILE).data;
                let seamSum = 0;
                let seamCount = 0;
                for (let ty = site.y + 1; ty < site.y + site.height - 1; ty++) {
                    for (let tx = site.x + 1; tx < site.x + site.width - 1; tx++) {
                        seamSum += borderDiffH(img, width * TILE, tx * TILE, ty * TILE, (ty + 1) * TILE);
                        seamSum += borderDiffV(img, width * TILE, ty * TILE, tx * TILE, (tx + 1) * TILE);
                        seamCount += 2;
                    }
                }
                expect(seamSum / seamCount).toBeLessThan(6.0);

                // Ramp toe -> tapered haul-track continuation seam & far-end taper
                const haulFrame = rampDirection === "north" ? 0 : rampDirection === "south" ? 1 : rampDirection === "west" ? 2 : 3;
                const hc = createCanvas(rampDirection === "east" || rampDirection === "west" ? TILE * 2 : TILE, rampDirection === "east" || rampDirection === "west" ? TILE : TILE * 2);
                const hCtx = hc.getContext("2d");
                hCtx.fillStyle = CLIMATE_BG.desert;
                hCtx.fillRect(0, 0, hc.width, hc.height);
                const dFloor = renderCanvas(QUARRY_DRAWERS.desert, TILE, "deep-floor", 0, 4);
                hCtx.drawImage(dFloor, 0, 0);
                if (rampDirection === "north") {
                    hCtx.drawImage(dFloor, 0, TILE);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "ramp-north", 9, 12), 0, 0);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4), 0, TILE);
                    expect(borderDiffV(hCtx.getImageData(0, 0, TILE, TILE * 2).data, TILE, TILE, 0, TILE)).toBeLessThan(5.0);
                    const ht = renderData(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4);
                    for (let x = 0; x < TILE; x++) expect(ht[((TILE - 1) * TILE + x) * 4 + 3]).toBeLessThanOrEqual(4);
                } else if (rampDirection === "south") {
                    hCtx.drawImage(dFloor, 0, TILE);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4), 0, 0);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "ramp-south", 9, 12), 0, TILE);
                    expect(borderDiffV(hCtx.getImageData(0, 0, TILE, TILE * 2).data, TILE, TILE, 0, TILE)).toBeLessThan(5.0);
                    const ht = renderData(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4);
                    for (let x = 0; x < TILE; x++) expect(ht[x * 4 + 3]).toBeLessThanOrEqual(4);
                } else if (rampDirection === "west") {
                    hCtx.drawImage(dFloor, TILE, 0);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "ramp-west", 9, 12), 0, 0);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4), TILE, 0);
                    expect(borderDiffH(hCtx.getImageData(0, 0, TILE * 2, TILE).data, TILE * 2, TILE, 0, TILE)).toBeLessThan(5.0);
                    const ht = renderData(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4);
                    for (let y = 0; y < TILE; y++) expect(ht[(y * TILE + TILE - 1) * 4 + 3]).toBeLessThanOrEqual(4);
                } else {
                    hCtx.drawImage(dFloor, TILE, 0);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4), 0, 0);
                    hCtx.drawImage(renderCanvas(QUARRY_DRAWERS.desert, TILE, "ramp-east", 9, 12), TILE, 0);
                    expect(borderDiffH(hCtx.getImageData(0, 0, TILE * 2, TILE).data, TILE * 2, TILE, 0, TILE)).toBeLessThan(5.0);
                    const ht = renderData(QUARRY_DRAWERS.desert, TILE, "haul-track", haulFrame, 4);
                    for (let y = 0; y < TILE; y++) expect(ht[(y * TILE) * 4 + 3]).toBeLessThanOrEqual(4);
                }
            });
        }
    });

    describe("3. Zero outside-ground spill for wall-embedded seams across all 14 outer bench masks", () => {
        const cornerCoords = [[0, 0], [1, 0], [1, 1], [0, 1]];
        test("steel, copper, and concrete wall seams stay off outside ground for bench-m1..m14", () => {
            for (const res of ["steel", "copper", "concrete"]) {
                const seamCanvas = renderCanvas(QUARRY_DRAWERS.desert, TILE, `seam-${res}-wall`, 0, 6);
                for (let mask = 1; mask <= 14; mask++) {
                    const tl = (mask & 1) ? 1 : 0;
                    const tr = (mask & 2) ? 1 : 0;
                    const br = (mask & 4) ? 1 : 0;
                    const bl = (mask & 8) ? 1 : 0;
                    let sx = 0;
                    let sy = 0;
                    let bits = 0;
                    for (let bi = 0; bi < 4; bi++) {
                        if (mask & (1 << bi)) {
                            sx += cornerCoords[bi][0];
                            sy += cornerCoords[bi][1];
                            bits++;
                        }
                    }
                    const offX = (sx / bits - 0.5) * 0.54 * TILE;
                    const offY = (sy / bits - 0.5) * 0.54 * TILE;
                    const c = createCanvas(TILE, TILE);
                    const ctx = c.getContext("2d");
                    ctx.drawImage(seamCanvas, offX, offY);
                    const d = ctx.getImageData(0, 0, TILE, TILE).data;
                    let spill = 0;
                    for (let y = 0; y < TILE; y++) {
                        const v = (y + 0.5) / TILE;
                        for (let x = 0; x < TILE; x++) {
                            const u = (x + 0.5) / TILE;
                            const bilinear = tl * (1 - u) * (1 - v) + tr * u * (1 - v) + br * u * v + bl * (1 - u) * v;
                            if (bilinear < 0.18 && d[(y * TILE + x) * 4 + 3] > 2) spill++;
                        }
                    }
                    expect({ res, mask, spill }).toEqual({ res, mask, spill: 0 });
                }
            }
        });
    });

    describe("4. Unified 8-neighbor 64x64 skirted cliffs: diagonals, spurs, concave bends, ramps & luminance", () => {
        for (const climate of CLIMATES) {
            test(`${climate}: zero double-alpha overlap, solid diagonal miters, and no black overhang crush`, () => {
                const drawer = CLIFF_DRAWERS[climate];
                const cfg = readSpriteJson(`n-cliffs-${climate}`);

                const checkTopology = (solidCoords, rampCoord = null, junctions = []) => {
                    const set = new Set(solidCoords.map(([x, y]) => `${x},${y}`));
                    const isSolidAt = (x, y) => set.has(`${x},${y}`);
                    const isRampAt = (x, y) => Boolean(rampCoord && rampCoord.x === x && rampCoord.y === y);
                    const w = 6;
                    const h = 4;
                    const bufW = w * TILE;
                    const bufH = h * TILE;
                    const acc = new Uint16Array(bufW * bufH);
                    const c = createCanvas(bufW, bufH);
                    const ctx = c.getContext("2d");

                    for (const [x, y] of solidCoords) {
                        const anim = resolveCliff8Animation(isSolidAt, isRampAt, x, y, w, h, null, rampCoord?.dir || null);
                        if (!anim) continue;
                        const total = cfg.animations[anim]?.frames ?? 1;
                        const d = renderData(drawer, CLIFF_SIZE, anim, 0, total);
                        const ox = x * TILE - 8;
                        const oy = y * TILE - 8;
                        for (let py = 0; py < CLIFF_SIZE; py++) {
                            const gy = oy + py;
                            if (gy < 0 || gy >= bufH) continue;
                            for (let px = 0; px < CLIFF_SIZE; px++) {
                                const gx = ox + px;
                                if (gx < 0 || gx >= bufW) continue;
                                acc[gy * bufW + gx] += d[(py * CLIFF_SIZE + px) * 4 + 3];
                            }
                        }
                        ctx.drawImage(renderCanvas(drawer, CLIFF_SIZE, anim, 0, total), ox, oy);
                    }

                    let maxAcc = 0;
                    for (let i = 0; i < acc.length; i++) if (acc[i] > maxAcc) maxAcc = acc[i];
                    expect(maxAcc).toBeLessThanOrEqual(255);

                    const img = ctx.getImageData(0, 0, bufW, bufH).data;
                    for (const [jx, jy] of junctions) {
                        let solid = 0;
                        for (let dy = -3; dy <= 3; dy++) {
                            for (let dx = -3; dx <= 3; dx++) {
                                if (img[((jy + dy) * bufW + (jx + dx)) * 4 + 3] >= 220) solid++;
                            }
                        }
                        expect(solid).toBeGreaterThanOrEqual(45);
                    }
                    return img;
                };

                // NW-SE and NE-SW 1-tile diagonal chains
                checkTopology([[0, 0], [1, 1], [2, 2]], null, [[48, 48], [96, 96]]);
                checkTopology([[2, 0], [1, 1], [0, 2]], null, [[96, 48], [48, 96]]);
                // 2x2 plateau with 1-tile spur, concave notch & all cliff ramp faces
                checkTopology([[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2]], { x: 1, y: 1, dir: "south" });
                checkTopology([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], { x: 1, y: 0, dir: "north" });
                checkTopology([[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]], { x: 0, y: 1, dir: "west" });
                checkTopology([[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]], { x: 1, y: 1, dir: "east" });

                // Zero pitch-black overhang crushing and zero opaque background square on south cliff
                const south = renderData(drawer, CLIFF_SIZE, "south", 0, cfg.animations.south.frames);
                expect(south[3]).toBe(0);
                expect(south[((CLIFF_SIZE - 1) * CLIFF_SIZE + CLIFF_SIZE - 1) * 4 + 3]).toBe(0);
                const lums = [];
                for (let i = 0; i < south.length; i += 4) if (south[i + 3] > 200) lums.push(lum(south, i));
                const mean = lums.reduce((s, v) => s + v, 0) / lums.length;
                const stdDev = Math.sqrt(lums.reduce((s, v) => s + (v - mean) ** 2, 0) / lums.length);
                expect(mean).toBeGreaterThanOrEqual(18);
                expect(stdDev).toBeGreaterThanOrEqual(6);
            });
        }
    });

    describe("5. Chunk-boundary invariance (chunkTiles=4 vs chunkTiles=16)", () => {
        test("diagonal cliffs and shifted wall seams crossing x=4, y=4 match identically across chunks", () => {
            const width = 16;
            const height = 16;
            const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
            tiles[3 * width + 3] = TERRAIN.CLIFF;
            tiles[4 * width + 4] = TERRAIN.CLIFF;
            tiles[5 * width + 5] = TERRAIN.CLIFF;
            const flags = new Uint8Array(width * height);
            const site = createStripMineSite({
                id: "chunk-edge-mine",
                x: 2,
                y: 2,
                width: 12,
                height: 12,
                resourceType: "copper",
                lobeMode: "wings",
                rampDirection: "north"
            });
            // Place a seam squarely on a bench rim tile right at x=4, y=4 chunk seam
            site.seamTiles = [{
                x: 3, y: 4, resourceType: "copper", band: "bench",
                amount: 100, maxAmount: 100, depleted: false, surface: "copper"
            }];
            const grid = { width, height, tileSize: TILE, biome: "desert", tiles, flags, stripMines: [site] };

            const single = captureChunkDraws(grid, 16, "desert");
            const multi = captureChunkDraws(grid, 4, "desert");
            const keyOf = (r) => `${r.spriteId}|${r.animation}|${r.frame}|${r.wx.toFixed(1)}|${r.wy.toFixed(1)}`;
            const singleSet = new Set(single.map(keyOf));
            const multiSet = new Set(multi.map(keyOf));

            for (const item of single) {
                if (item.spriteId === "n-cliffs-desert" || item.animation.startsWith("seam-")) {
                    expect(multiSet.has(keyOf(item))).toBe(true);
                }
            }
            // Also verify neighboring chunk (cx=1, cy=1) received the cross-border skirted cliff from (3, 3)
            expect(multi.some((r) => r.spriteId === "n-cliffs-desert" && r.chunkX0 === 4 && r.chunkY0 === 4 && r.animation === "c64")).toBe(true);
            expect(singleSet.size).toBeGreaterThan(0);
            void TILE_FLAGS;
        });
    });

    describe("6. check-tile-seams CLI smoke check", () => {
        test("CLI reports pass (exit 0) for n-cliffs-desert and n-quarry-desert", () => {
            const script = path.join(process.cwd(), ".agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs");
            const raw = execFileSync("node", [script, "--sprite", "n-cliffs-desert", "--sprite", "n-quarry-desert"], {
                encoding: "utf8"
            });
            const report = JSON.parse(raw);
            expect(report.result).toBe("pass");
            expect(report.audit.ok).toBe(true);
            expect(report.audit.failed).toBe(0);
        });
    });

    describe("7. Automatic neighbor-socket selection & full-map socket validation", () => {
        test("exhaustive symmetry across 87x87x8 cliff pairs and 16x16x8 Wang mask pairs", () => {
            const cliffIds = Object.keys(CLIFF_TILE_SOCKETS);
            expect(cliffIds).toHaveLength(87);
            for (const a of cliffIds) {
                for (const b of cliffIds) {
                    for (const dir of ALL_DIRECTIONS) {
                        const opp = OPPOSITE_DIRECTION[dir];
                        expect(areCliffTilesCompatible(a, dir, b, { strictTopology: true }))
                            .toBe(areCliffTilesCompatible(b, opp, a, { strictTopology: true }));
                        expect(areCliffTilesCompatible(a, dir, b, { strictTopology: false }))
                            .toBe(areCliffTilesCompatible(b, opp, a, { strictTopology: false }));
                    }
                }
            }
            expect(WANG_MASK_SOCKETS).toHaveLength(16);
            for (let a = 0; a < 16; a++) {
                for (let b = 0; b < 16; b++) {
                    for (const dir of ALL_DIRECTIONS) {
                        expect(areWangMasksCompatible(a, dir, b))
                            .toBe(areWangMasksCompatible(b, OPPOSITE_DIRECTION[dir], a));
                    }
                }
            }
        });

        test("selectConnectingCliffTile, selectConnectingWangMask, and quarry ramp sockets resolve concrete neighbor joins", () => {
            // L-bend connecting above (c5) and right (c10) -> c3
            const lBend = selectConnectingCliffTile({ north: "c5", east: "c10" });
            expect(lBend.id).toBe("c3");
            expect(lBend.sockets.north).toBe("ridge-ns");
            expect(lBend.sockets.north).toBe(CLIFF_TILE_SOCKETS.c5.sockets.south);
            expect(lBend.sockets.east).toBe("ridge-ew");
            expect(lBend.sockets.east).toBe(CLIFF_TILE_SOCKETS.c10.sockets.west);

            // Outer SW plateau corner connecting above (west) and right (south or ramp-south)
            expect(selectConnectingCliffTile({ north: "west", east: "south" }).id).toBe("corner-sw");
            expect(selectConnectingCliffTile({ north: "west", east: "ramp-south" }, { strictTopology: false }).id).toBe("corner-sw");

            // Concave inner SW plateau bend -> c127
            expect(selectConnectingCliffTile({
                west: "south", south: "west", north: "plateau", east: "plateau"
            }).id).toBe("c127");

            // 1-tile spur joining a west plateau escarpment -> c111
            expect(selectConnectingCliffTile({
                north: "west", south: "west", east: "plateau", west: "c10"
            }).id).toBe("c111");

            // 45° diagonal link between c64 (NW) and c16 (SE) -> c80
            expect(selectConnectingCliffTile({ nw: "c64", se: "c16" }).id).toBe("c80");

            // Ramp selection with preferRamp
            const rampPick = selectConnectingCliffTile(
                { west: "south", east: "south", north: "plateau", south: "ground" },
                { preferRamp: true }
            );
            expect(rampPick.id).toBe("ramp-south");
            expect(rampPick.isRamp).toBe(true);

            // Wang mask selection matching north & east neighbors (and rejecting contradictory corner)
            const wangPick = selectConnectingWangMask({ north: 12, east: 9 });
            expect(wangPick).toBeTruthy();
            expect(wangPick.mask).toBe(7);
            expect(areWangMasksCompatible(wangPick.mask, "north", 12)).toBe(true);
            expect(areWangMasksCompatible(wangPick.mask, "east", 9)).toBe(true);
            expect(selectConnectingWangMask({ north: 12, east: 6 })).toBeNull();

            // Quarry 3-stage x 4-lane ramp & haul-track socket chain
            expect(Object.keys(QUARRY_RAMP_SOCKETS).length).toBeGreaterThanOrEqual(54);
            expect(areQuarryRampTilesCompatible("ground", "south", "ramp-north:s0:l1")).toBe(true);
            expect(areQuarryRampTilesCompatible("ramp-north:s0:l1", "south", "ramp-north:s1:l1")).toBe(true);
            expect(areQuarryRampTilesCompatible("ramp-north:s1:l1", "south", "ramp-north:s1:l1")).toBe(true);
            expect(areQuarryRampTilesCompatible("ramp-north:s1:l1", "south", "ramp-north:s2:l1")).toBe(true);
            expect(areQuarryRampTilesCompatible("ramp-north:s2:l1", "south", "haul-track:0")).toBe(true);
            expect(areQuarryRampTilesCompatible("haul-track:0", "south", "deep-floor")).toBe(true);
            for (let lane = 0; lane < 3; lane++) {
                expect(areQuarryRampTilesCompatible(`ramp-north:s1:l${lane}`, "east", `ramp-north:s1:l${lane + 1}`)).toBe(true);
            }
            expect(findConnectingQuarryRampTiles({ north: "ramp-north:s2:l1", south: "deep-floor" })).toContain("haul-track:0");
        });

        test("rendered multi-tile cliff assemblies chosen purely by selectConnectingCliffTile have zero overlap and continuous rock", () => {
            const cfg = readSpriteJson("n-cliffs-desert");
            const drawer = CLIFF_DRAWERS.desert;
            const renderAssembly = (placements, junctions = []) => {
                const cols = Math.max(...placements.map((p) => p[1])) + 1;
                const rows = Math.max(...placements.map((p) => p[2])) + 1;
                const bufW = cols * TILE;
                const bufH = rows * TILE;
                const acc = new Uint16Array(bufW * bufH);
                const c = createCanvas(bufW, bufH);
                const ctx = c.getContext("2d");
                for (const [anim, tx, ty] of placements) {
                    const total = cfg.animations[anim]?.frames ?? 1;
                    const data = renderData(drawer, CLIFF_SIZE, anim, 0, total);
                    const ox = tx * TILE - 8;
                    const oy = ty * TILE - 8;
                    for (let py = 0; py < CLIFF_SIZE; py++) {
                        const gy = oy + py;
                        if (gy < 0 || gy >= bufH) continue;
                        for (let px = 0; px < CLIFF_SIZE; px++) {
                            const gx = ox + px;
                            if (gx < 0 || gx >= bufW) continue;
                            acc[gy * bufW + gx] += data[(py * CLIFF_SIZE + px) * 4 + 3];
                        }
                    }
                    ctx.drawImage(renderCanvas(drawer, CLIFF_SIZE, anim, 0, total), ox, oy);
                }
                let maxAcc = 0;
                for (let i = 0; i < acc.length; i++) if (acc[i] > maxAcc) maxAcc = acc[i];
                expect(maxAcc).toBeLessThanOrEqual(255);
                const img = ctx.getImageData(0, 0, bufW, bufH).data;
                for (const [jx, jy] of junctions) {
                    let solid = 0;
                    for (let dy = -3; dy <= 3; dy++) {
                        for (let dx = -3; dx <= 3; dx++) {
                            if (img[((jy + dy) * bufW + (jx + dx)) * 4 + 3] >= 220) solid++;
                        }
                    }
                    expect(solid).toBeGreaterThanOrEqual(45);
                }
            };

            const bend = selectConnectingCliffTile({ north: "c5", east: "c10" });
            renderAssembly([["c5", 0, 0], [bend.id, 0, 1], ["c10", 1, 1]], [[24, 48], [48, 72]]);

            const swCorner = selectConnectingCliffTile({ north: "west", east: "ramp-south" }, { strictTopology: false });
            const seCorner = selectConnectingCliffTile({ west: "ramp-south" }, { strictTopology: false });
            renderAssembly([["west", 0, 0], [swCorner.id, 0, 1], ["ramp-south", 1, 1], [seCorner.id === "corner-se" ? "corner-se" : "south", 2, 1]]);

            const concave = selectConnectingCliffTile({ west: "south", south: "west", north: "plateau", east: "plateau" });
            renderAssembly([["south", 0, 0], [concave.id, 1, 0], ["west", 1, 1]]);
        });

        test("validateAutotileGridSockets passes with zero mismatches on showcase and procedural skirmish maps", () => {
            const showcase = buildTransitionShowcaseMap();
            const showcaseRes = resolveAutotileGrid(showcase);
            const showcaseValidation = validateAutotileGridSockets(showcase, showcaseRes);
            expect(showcaseValidation.ok).toBe(true);
            expect(showcaseValidation.mismatches).toHaveLength(0);
            expect(showcaseValidation.checkedEdges).toBeGreaterThan(200);

            const makeNoise = (seed) => {
                const hash = (x, y) => {
                    const xi = Math.floor(x);
                    const yi = Math.floor(y);
                    const fx = x - xi;
                    const fy = y - yi;
                    const sx = fx * fx * (3 - 2 * fx);
                    const sy = fy * fy * (3 - 2 * fy);
                    const h = (ix, iy) => {
                        let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
                        n = (n ^ (n >>> 13)) >>> 0;
                        n = Math.imul(n, 1274126177) >>> 0;
                        return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
                    };
                    const top = h(xi, yi) * (1 - sx) + h(xi + 1, yi) * sx;
                    const bot = h(xi, yi + 1) * (1 - sx) + h(xi + 1, yi + 1) * sx;
                    return top * (1 - sy) + bot * sy;
                };
                return hash;
            };

            for (const [playerCount, climate, seed] of [
                [2, "temperate", 101],
                [4, "desert", 202],
                [2, "arctic", 303]
            ]) {
                const map2d = skirmishTerrain({
                    width: 64,
                    height: 64,
                    playerCount,
                    climate,
                    noise: {
                        elevation: makeNoise(seed),
                        moisture: makeNoise(seed + 17),
                        temperature: makeNoise(seed + 31),
                        detail: makeNoise(seed + 53)
                    }
                });
                const resolved = resolveAutotileGrid(map2d);
                const validation = validateAutotileGridSockets(map2d, resolved);
                expect({ playerCount, climate, ok: validation.ok, mismatches: validation.mismatches.slice(0, 5) })
                    .toEqual({ playerCount, climate, ok: true, mismatches: [] });
                expect(validation.checkedEdges).toBeGreaterThan(7000);
            }
        });

        test("check-tile-seams CLI supports --check-sockets and --match-cliff", () => {
            const script = path.join(process.cwd(), ".agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs");
            const checkRaw = execFileSync("node", [script, "--check-sockets"], { encoding: "utf8" });
            const checkReport = JSON.parse(checkRaw);
            expect(checkReport.result).toBe("pass");
            expect(checkReport.sockets.ok).toBe(true);
            expect(checkReport.sockets.failures).toEqual([]);

            const matchRaw = execFileSync("node", [script, "--match-cliff", "north=c5,east=c10"], { encoding: "utf8" });
            const matchReport = JSON.parse(matchRaw);
            expect(matchReport.result).toBe("pass");
            expect(matchReport.matchCliff.selected).toBe("c3");
        });
    });
});
