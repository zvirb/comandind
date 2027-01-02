/**
 * Chunked terrain renderer using cached PIXI.RenderTexture chunks (M02).
 *
 * Splits the tile map into `chunkTiles x chunkTiles` cached textures, builds
 * chunks lazily on first visibility (or after tile/biome invalidation), and
 * draws only chunks overlapping the current camera viewport so large maps
 * (160x160+) pan smoothly at 60 FPS with minimal draw calls.
 */

import * as PIXI from "pixi.js";
import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { cliffShadowPx, currentGroundLiftSettings, heightRocksAt, pitShadeAlpha, rampSlopeAt } from "../map/groundLift.js";
import { buildCliffPieceLayout } from "../map/cliffPieceLayout.js";
import { PIECE_PX } from "../map/cliffPieceCatalog.js";
import { planStripMineRampSteps } from "../map/stripMines.js";
import { resolveAutotileTileAt } from "../mapgen/AutoTiler.js";
import { buildSoftLandCornerGrid } from "../map/groundBorder.js";
import { computeDualCornerMaskAt, quarryMaskToAnimation, resolveCliffTileAt } from "../mapgen/tileSockets.js";
import {
    BIOME_PALETTES,
    DEFAULT_CHUNK_TILES,
    DEFAULT_MAX_CACHED_CHUNKS,
    blendColor,
    getChunkGridDimensions,
    getChunkTileRect,
    getVisibleChunkBounds,
    normalizeBiome,
    selectChunksToEvict,
    tileHash
} from "./terrainChunkMath.js";
import { VARIETY_REACH, detailsOn, edgeVersion, patchPixels, plainVersion, rocksOn, ruinsOn, tileRandom, treesOn } from "./terrainVariety.js";
import { multiplyTint } from "../game/dayNight.js";
import { TerrainSurfacePool } from "./TerrainSurfacePool.js";
import { drawGroundDebugChunk } from "../dev/groundDebug.js";
import { changedGroundFrame } from "./changedGroundCatalog.js";
import { WET_STEPS, getWetStepAt } from "../map/wetGround.js";
import {
    BURN_BLACK_CHAR_MIN,
    BURN_GREY_ASH_MIN,
    SHELL_CRATER_LARGE_MIN,
    SHELL_CRATER_SMALL_MIN,
    isCraterWaterFilled
} from "../map/shelledAndBurntGround.js";
import {
    CRYSTAL_DEEP_VEINS_MIN,
    CRYSTAL_FAINT_VEINS_MIN
} from "../map/crystalGround.js";
import {
    CROSSING_FLAGS,
    GroundSightMemory,
    TRAIL_WORN_MIN
} from "../map/tracksAndTrails.js";
import { windTreeSkewX } from "../map/wind.js";
import {
    SPORE_TREE_IDLE_FPS,
    SPORE_TREE_IDLE_FRAMES,
    SPORE_TREE_SPRITE_PREFIX,
    SPORE_TREE_VARIANT_COUNT,
    SPORE_TREE_VENT_FPS,
    SPORE_TREE_VENT_FRAMES,
    sporeTreeAnimationName,
    sporeTreeVariantAt
} from "./sporeTreeRendering.js";
import { GroundGrain } from "./GroundGrain.js";
import { WaterSurface, getWaterCutoutTextures } from "./WaterSurface.js";
import { BANK_MASKS, isWaterAnimated } from "./waterMath.js";
import { renderRoadChunk, ROAD_CLIMATE_PALETTES } from "./roadSurface.js";
import { paintWornPatch, planTracks, TRACK_MARGIN_PX, TRACK_REACH_PX } from "./wornTracks.js";
import { renderStripMineChunk, stripMinePaintSize } from "./stripMineSurface.js";
import { GROUND_BORDER_PALETTES, prepareGroundBorderStaticChunk, groundBorderChunkSteps } from "./groundBorderSurface.js";

const SKIP_PIECE_KINDS = new Set(["scorch", "crater"]);

/** How far, in tiles, one tile can change the blended edges around it. */
const BLEND_REACH = 4;
/** Rock is darker than the land on top of it, so that a wall shows at a glance (M101). Winter rock is dark enough. */
const ROCK_TINTS = { temperate: 0xbcb9b6, desert: 0xe6ded8, wetland: 0xd6d3d0 };
/** Pebbles and tufts let a little of the ground through, which also makes their drawn shadow paler (M107). */
const LYING_ALPHA = 0.88;
/** What miners left beside the stain over a patch of ore (M54). */
const ORE_SIGN_SETS = [["survey-stakes", "core-box"], ["drill-rig"], ["test-shaft", "survey-stakes"], ["drill-rig", "core-box"]];
/** How many pictures of chunks that were thrown away wait for a new chunk. */
const MAX_SPARE_TEXTURES = 4;
/** Terrain that stays to be seen under the crystals that grow on it. */
const UNDER_CRYSTALS = new Set([TERRAIN.SHORE, TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD, TERRAIN.TREES, TERRAIN.CRYSTAL]);
/** Terrain with no tile of its own: it is drawn on top of the tile underneath. */
const DRAWN_OVER = new Set([TERRAIN.TREES, TERRAIN.CRYSTAL, TERRAIN.BRIDGE]);
/** Names matching `CLIFF_FRAME_INDEX` in `AutoTiler.js` and `n-cliffs-<biome>/sprite.json`. */
const CLIFF_NAMES = [
    "south", "north", "east", "west",
    "corner-nw", "corner-ne", "corner-sw", "corner-se",
    "ramp-south", "ramp-north", "ramp-east", "ramp-west"
];
/** The patches of light and dark ground: the size of their picture, and how large and strong it lies over the map. */
const PATCH_PX = 256;
const PATCH_LAYERS = [{ scale: 18.7, alpha: 1 }, { scale: 3.3, alpha: 0.5 }];

/**
 * Resolve the unified 8-neighbor cliff sprite animation name for tile `(x, y)`
 * (`n-cliffs-<biome>`). Returns `null` for enclosed interior plateau tiles
 * (`code === 255`), classic names for plateau rims & ramps, or `c<code>` for
 * bends, ridges, T-junctions, concave corners, and diagonal cliff links.
 */
export function resolveCliff8Animation(isSolidAt, isRampAt, x, y, width, height, explicitVariant = null, explicitDir = null) {
    return resolveCliffTileAt(isSolidAt, isRampAt, x, y, width, height, explicitVariant, explicitDir)?.animation ?? null;
}

/** Pure deterministic jitter (shift, slight turn, scale) for a crystal plant at `(tx, ty)`. */
export function crystalTransformForTile(tx, ty, seed = 0, tileSize = 48) {
    const dx = (tileRandom(tx, ty, 211, seed) - 0.5) * 0.24 * tileSize;
    const dy = (tileRandom(tx, ty, 223, seed) - 0.5) * 0.16 * tileSize;
    const rotation = (tileRandom(tx, ty, 227, seed) - 0.5) * 0.30;
    const scale = 0.86 + tileRandom(tx, ty, 229, seed) * 0.26;
    return { dx, dy, rotation, scale };
}

/** Shadow of the rock on a step in height: its own outline moved away from the sun, as shares of the way with an alpha each. */
const STEP_SHADOW = [[0.4, 0.14], [0.7, 0.12], [1, 0.1]];
/**
 * Which way the shadow of a rim falls, [right, down]. Away from the sun (upper left) is both; a rim that looks to the
 * lower left or upper right throws only the part that lands on the ground below it, one that looks to the sun none.
 * `c239`, `c127` and `c223` are the inner bends with low ground to the upper left, lower left and upper right.
 */
const RIM_SHADOW = new Map([
    ["north", null], ["west", null], ["corner-nw", null], ["c239", null],
    ["corner-sw", [0, 1]], ["c127", [0, 1]], ["corner-ne", [1, 0]], ["c223", [1, 0]]
]);

const rimShadowWay = (name) => (RIM_SHADOW.has(name) ? RIM_SHADOW.get(name) : [1, 1]);

/** Painting ground takes at most this much of one picture, also while much of the screen is missing (M109). */
const MOST_PAINT_MS = 28;

const FADE_PARTS = 16;
/** Cut a rock sprite into strips that get fainter in one direction, where the cliff sinks into a ramp. */
function fadeOut(rock, [dx, dy]) {
    const { source, frame, orig, trim } = rock.texture;
    const cut = trim ?? orig; // the part of the picture that is kept on the page
    const size = dx !== 0 ? orig.width : orig.height;
    const toX = rock.width / orig.width;
    const toY = rock.height / orig.height;
    const left = rock.x - rock.anchor.x * rock.width;
    const top = rock.y - rock.anchor.y * rock.height;
    const parts = [];
    for (let n = 0; n < FADE_PARTS; n++) {
        const at = dx + dy > 0 ? n : FADE_PARTS - 1 - n;
        const alpha = Math.max(0, 1 - (at + 0.5) / (FADE_PARTS - 1)) ** 0.8;
        const box = { x0: cut.x, y0: cut.y, x1: cut.x + cut.width, y1: cut.y + cut.height };
        const [from, to] = [(size * n) / FADE_PARTS, (size * (n + 1)) / FADE_PARTS];
        if (dx !== 0) Object.assign(box, { x0: Math.max(box.x0, from), x1: Math.min(box.x1, to) });
        else Object.assign(box, { y0: Math.max(box.y0, from), y1: Math.min(box.y1, to) });
        const width = box.x1 - box.x0;
        const height = box.y1 - box.y0;
        if (alpha <= 0 || width <= 0 || height <= 0) continue;
        const px = frame.width / cut.width; // pages of a smaller picture set
        const py = frame.height / cut.height;
        const part = new PIXI.Sprite({
            texture: new PIXI.Texture({
                source,
                frame: new PIXI.Rectangle(frame.x + (box.x0 - cut.x) * px, frame.y + (box.y0 - cut.y) * py, width * px, height * py)
            })
        });
        part.position.set(left + box.x0 * toX, top + box.y0 * toY);
        part.setSize(width * toX, height * toY);
        part.alpha = alpha;
        parts.push(part);
    }
    return parts;
}

/** Create a cliff piece sprite (optionally cropped to a 1-tile socket bridge, preserving trim/orig math). */
function createCliffPieceSprite(tex, px, py, pSizeX, pSizeY, cropBox = null) {
    if (!cropBox || !tex?.orig || !tex?.frame) {
        const s = new PIXI.Sprite({ texture: tex });
        s.anchor.set(0.5, 0.5);
        s.position.set(px, py);
        s.setSize(pSizeX, pSizeY);
        return s;
    }
    const { source, frame, orig, trim } = tex;
    const cut = trim ?? orig;
    const box = {
        x0: Math.max(cut.x, cropBox.x0),
        y0: Math.max(cut.y, cropBox.y0),
        x1: Math.min(cut.x + cut.width, cropBox.x1),
        y1: Math.min(cut.y + cut.height, cropBox.y1)
    };
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    if (w <= 0 || h <= 0) return null;
    const fx = frame.width / cut.width;
    const fy = frame.height / cut.height;
    const subTex = new PIXI.Texture({
        source,
        frame: new PIXI.Rectangle(frame.x + (box.x0 - cut.x) * fx, frame.y + (box.y0 - cut.y) * fy, w * fx, h * fy)
    });
    const toX = pSizeX / orig.width;
    const toY = pSizeY / orig.height;
    const s = new PIXI.Sprite({ texture: subTex });
    s.position.set(px - pSizeX * 0.5 + box.x0 * toX, py - pSizeY * 0.5 + box.y0 * toY);
    s.setSize(w * toX, h * toY);
    return s;
}

const SLOPE_STEPS = 12;
/** A slope seen from above: a soft band, dark where it falls away from the sun and light where it faces it. */
function drawSlopeShade(g, px, py, size, slope, open, shut) {
    const step = size / SLOPE_STEPS;
    const edges = 3;
    for (let n = 0; n < SLOPE_STEPS; n++) {
        const at = slope.from + ((slope.to - slope.from) * (n + 0.5)) / SLOPE_STEPS;
        const strength = Math.sin(Math.PI * at) ** 2 * (slope.dark ? 0.12 : 0.1);
        for (let k = 1; k <= edges; k++) {
            const inset = (size * 0.36 * (k - 1)) / edges;
            const from = open ? inset : 0;
            const length = size - from - (shut ? inset : 0);
            if (slope.axis === "x") g.rect(px + n * step, py + from, step, length);
            else g.rect(px + from, py + n * step, length, step);
            g.fill({ color: slope.dark ? 0x000000 : 0xffffff, alpha: strength / edges });
        }
    }
}

export class ChunkedTerrainRenderer {
    constructor(renderer, grid, options = {}) {
        this.renderer = renderer;
        this.grid = grid;
        this.ground = options.ground || null;
        this.heights = options.heights || null; // the TileMap whose terrainHeight and ramps shade pits and throw cliff shadows (M69)
        this.debugGround = Boolean(options.debugGround);
        this.wind = options.wind || null;
        this.treesStand = Boolean(options.treesStand); // someone else draws the trees, between the units (M28)
        this.treeVersion = 0; // goes up when a tree may have changed
        this.crystalsStand = options.crystalsStand !== undefined ? Boolean(options.crystalsStand) : this.treesStand; // M28 standing crystal sprites (RA03)
        this.crystalVersion = 0; // goes up when a crystal grows, spawns, depletes, or changes stage
        this.getCrystalStage = options.getCrystalStage || null; // optional (tx, ty) => 0..11 | null
        /** Set by NightLookSystem while lamps and night are laid over the ground: the tint of what stands at a place (M98). */
        this.lightAt = null;
        this.lightKey = "";
        this.nightDarkness = 0; // updated by NightLookSystem (GV09) so crystal ground glow lights up at night
        this.chunkTiles = options.chunkTiles || DEFAULT_CHUNK_TILES;
        this.maxCachedChunks = Math.max(1, options.maxCachedChunks ?? DEFAULT_MAX_CACHED_CHUNKS);
        this.maxDirtyRebuildsPerFrame = options.maxDirtyRebuildsPerFrame !== undefined
            ? Math.max(0, options.maxDirtyRebuildsPerFrame)
            : Infinity;
        // The share of the time that painting new marks may take. In a battle tracks and craters change the ground in
        // every step, and one block can take as long to paint as a whole picture (P12)
        this.repaintShare = options.repaintShare ?? Infinity;
        // Painting may take this long in one picture, at 60 pictures a second. Chunks are then painted in steps, also ahead of the view, and a
        // chunk that isn't finished shows what it showed before, or plain ground (P08). 0 paints each chunk in one go
        this.paintBudgetMs = Math.max(0, options.paintBudgetMs ?? 0);
        this._painting = null; // the chunk that is being painted in steps
        this._lastPaintMs = 0;
        this._stepMs = []; // how long each step of a chunk takes, on average
        this._spareTextures = []; // pictures that nothing uses now: a new one costs the graphics card more than an old one
        this._plainGround = new Map(); // key -> picture in the colours of the ground, for chunks without a picture
        this._plainMapTexture = null;
        this._plainTilesTexture = null;
        this._lastCenter = null;
        const rawMaxFull = Number(options.maxFullBuildsPerFrame);
        this.maxFullBuildsPerFrame = Number.isFinite(rawMaxFull) && rawMaxFull >= 1
            ? Math.floor(rawMaxFull)
            : Infinity;
        this.prefetchMargin = Math.max(0, Math.trunc(options.prefetchMargin ?? 0));
        this.asyncStaticOverlays = Boolean(options.asyncStaticOverlays);
        this.margin = options.margin ?? 0;
        this.tileAtlas = options.tileAtlas || null; // see TerrainTileAtlas
        this.patches = null; // the picture of light and dark patches for the current climate
        this.autotileGrid = null; // the grid with its blended corners, made when first drawn
        this.biome = normalizeBiome(options.biome ?? grid?.biome);
        this.tint = 0xffffff;
        this.mistOpacity = 0;
        this.quality = options.quality ?? "high";
        this.reducedMotion = Boolean(options.reducedMotion);
        this.waterAnimated = options.waterAnimated !== undefined
            ? Boolean(options.waterAnimated)
            : isWaterAnimated({ quality: this.quality, reducedMotion: this.reducedMotion });
        this._shoreFieldDirty = false;
        this.container = new PIXI.Container();
        this.container.label = "chunked-terrain";
        this.waterLayer = new PIXI.Container();
        this.waterLayer.label = "water-layer";
        this.groundLayer = new PIXI.Container();
        this.groundLayer.label = "ground-layer";
        this.container.addChild(this.waterLayer);
        this.container.addChild(this.groundLayer);
        this.grain = new GroundGrain(); // blades, crumbs and ripples over the painted ground (M107)
        this.grain.setBiome(this.biome);
        this.grain.setQuality(this.quality);
        this.container.addChild(this.grain.container);
        this.waterSurface = new WaterSurface(null, {
            biome: this.biome,
            animated: this.waterAnimated,
            tint: this.tint,
            wind: this.wind
        });
        this.waterLayer.addChild(this.waterSurface.container);
        this.chunks = new Map();
        this.dirtyChunks = new Set();
        this._repaintAfterMs = 0; // ground that only changed its marks waits until then
        this.structuralDirtyChunks = new Set();
        this._pendingPrefetch = null;
        this._prewarmedStaticByKey = new Map();
        this._surfaceMapDirty = false;
        this.surfacePool = this.asyncStaticOverlays
            ? new TerrainSurfacePool({
                onChunkReady: (msg) => this._onSurfaceChunkReady(msg),
                workerCount: options.surfaceWorkerCount,
                createWorker: options.createSurfaceWorker
            })
            : null;
        if (this.surfacePool && !this.surfacePool.isAvailable) {
            this.surfacePool.destroy();
            this.surfacePool = null;
        }
        this.scratch = new PIXI.Graphics();
        this.stepScratch = new PIXI.Graphics(); // of the chunk that is painted in steps
        this.visibleSet = new Set();
        this.sightFilter = null;
        this.sightMemory = null;
        this.frameSeq = 0;
        this.destroyed = false;

        this.stats = {
            totalChunks: 0,
            cachedChunks: 0,
            peakCachedChunks: 0,
            visibleChunks: 0,
            rebuilds: 0,
            evictions: 0,
            maxCachedChunks: this.maxCachedChunks,
            lastCullMs: 0
        };

        this.setMap(grid);
        renderer?.runners?.contextChange.add(this);
    }

    /** Set exact water animation clock in seconds without invalidating ground chunks (M29). */
    setWaterTime(seconds) {
        this.waterSurface?.setTime(seconds);
    }

    /** Advance moving water clock by `dtSeconds` unless paused or disabled (M29). */
    updateWater(dtSeconds, { paused = false } = {}) {
        this.waterSurface?.advance(dtSeconds, { paused });
    }

    /** Apply graphics quality / reduced motion changes to animated water (M29, P04). */
    setWaterMotion({ quality = this.quality, reducedMotion = this.reducedMotion } = {}) {
        this.quality = quality;
        this.reducedMotion = Boolean(reducedMotion);
        this.grain.setQuality(this.quality);
        const next = isWaterAnimated({ quality: this.quality, reducedMotion: this.reducedMotion });
        this.waterSurface?.setAnimated(next);
        if (next !== this.waterAnimated) {
            this.waterAnimated = next;
            this._clearAllStaticCaches();
            for (const key of this.chunks.keys()) {
                this.dirtyChunks.add(key);
                this.structuralDirtyChunks.add(key);
            }
        }
        return this.waterAnimated;
    }

    /** Tint all cached terrain chunks (e.g. cool blue at night in M16). */
    setTint(tint = 0xffffff) {
        if (tint === this.tint) return;
        this.tint = tint;
        this.waterSurface?.setTint(tint);
        this.grain.setTint(tint);
        for (const entry of this.chunks.values()) {
            entry.sprite.tint = tint;
        }
        for (const picture of this._plainGround.values()) picture.tint = this._plainGroundTint();
    }

    /** Morning mist opacity over wetland water tiles (M37). */
    setMistOpacity(opacity = 0) {
        const clamped = Math.max(0, Math.min(0.85, Number(opacity) || 0));
        if (Math.abs(clamped - this.mistOpacity) < 0.02) return;
        this.mistOpacity = clamped;
        this.invalidateAll();
    }

    /** The graphics card dropped its memory and PixiJS has a new context: draw the chunks again. */
    contextChange() {
        this._clearAllStaticCaches();
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
            this.structuralDirtyChunks.add(key);
        }
        this.patches = null;
        this.waterSurface?.restoreAfterContextLoss();
    }

    /**
     * Drop stale GPU RenderTexture chunks and patch CanvasSource after a WebGL
     * context reset so the next `updateViewport` rebuilds visible chunks cleanly (E09).
     */
    restoreAfterContextLoss() {
        if (this.destroyed) return this.stats;
        for (const texture of this._wornPatches?.values() ?? []) texture?.destroy(true);
        this._wornPatches = null;
        this.patches?.texture.destroy(true);
        this.patches = null;
        this.waterSurface?.restoreAfterContextLoss();
        return this.redrawAll(this.grid);
    }

    _chunkKey(cx, cy) {
        return (cy << 16) | (cx & 0xffff);
    }

    /** Always read live dimensions from `this.grid` so grown maps stay accurate (LM03). */
    _getGridDims() {
        if (!this.grid) return { cols: 0, rows: 0, totalChunks: 0 };
        return getChunkGridDimensions(this.grid.width, this.grid.height, this.chunkTiles);
    }

    _clearStaticCacheObject(sc) {
        if (!sc) return;
        sc.roadGroundTex?.destroy?.(true);
        sc.roadBridgeTex?.destroy?.(true);
        sc.stripMineSurfaceTex?.destroy?.(true);
        sc.borderStaticTex?.destroy?.(true);
    }

    _clearEntryStaticCache(entry) {
        if (!entry?.staticCache) return;
        this._clearStaticCacheObject(entry.staticCache);
        entry.staticCache = null;
    }

    _clearPendingPrefetch() {
        if (!this._pendingPrefetch) return;
        this._clearStaticCacheObject(this._pendingPrefetch.staticCache);
        this._pendingPrefetch = null;
    }

    _clearPrewarmedStatic() {
        for (const sc of this._prewarmedStaticByKey.values()) {
            this._clearStaticCacheObject(sc);
        }
        this._prewarmedStaticByKey.clear();
    }

    _clearAllStaticCaches() {
        this._dropPainting();
        this._clearPlainMap();
        this._clearPendingPrefetch();
        this._clearPrewarmedStatic();
        for (const entry of this.chunks.values()) {
            this._clearEntryStaticCache(entry);
            entry.staticPending = false;
        }
    }

    _buildStaticCacheFromWorkerResult(target, msg) {
        if (msg.needBorder && !target.borderChecked) {
            target.borderStatic = msg.borderStatic || null;
            target.borderChecked = true;
        }
        if (msg.needRoad && !target.roadChecked) {
            const road = msg.road;
            target.roadGroundArt = road?.hasGround ? { pixels: road.groundPixels, width: road.width, height: road.height } : null;
            target.roadBridgeArt = road?.hasBridge ? { pixels: road.bridgePixels, width: road.width, height: road.height } : null;
            target.roadChecked = true;
        }
        if (msg.needStripMine && !target.stripMineChecked) {
            const sm = msg.stripMine;
            target.stripMineSurfaceArt = sm ? { pixels: sm.pixels, width: sm.width, height: sm.height } : null;
            target.stripMineChecked = true;
        }
        return target;
    }

    /** What the worker drew becomes a texture only when the chunk is painted, so that its message costs nothing. */
    *_staticTextureSteps(staticCache) {
        for (const name of ["roadGround", "roadBridge", "stripMineSurface"]) {
            const art = staticCache[`${name}Art`];
            if (!art) continue;
            staticCache[`${name}Tex`] = this._pixelsToTexture(art.pixels, art.width, art.height, "linear");
            staticCache[`${name}Art`] = null;
            yield;
        }
    }

    _onSurfaceChunkReady(msg) {
        if (this.destroyed || !this.surfacePool || msg.epoch !== this.surfacePool.epoch) return;
        const entry = this.chunks.get(msg.key);
        if (entry) {
            if (!entry.staticCache) entry.staticCache = {};
            this._buildStaticCacheFromWorkerResult(entry.staticCache, msg);
            if (this._isStaticCacheComplete(entry.staticCache)) {
                entry.staticPending = false;
                entry.staticDeferred = false;
                this.dirtyChunks.add(msg.key);
            }
            return;
        }
        let cached = this._prewarmedStaticByKey.get(msg.key);
        if (!cached) {
            cached = {};
            this._prewarmedStaticByKey.set(msg.key, cached);
        }
        this._buildStaticCacheFromWorkerResult(cached, msg);
        const cap = Math.max(24, this.maxCachedChunks);
        while (this._prewarmedStaticByKey.size > cap) {
            const oldestKey = this._prewarmedStaticByKey.keys().next().value;
            const oldest = this._prewarmedStaticByKey.get(oldestKey);
            this._clearStaticCacheObject(oldest);
            this._prewarmedStaticByKey.delete(oldestKey);
        }
    }

    _isStaticCacheComplete(sc) {
        if (!sc || !sc.roadChecked) return false;
        if (this.tileAtlas?.hasBiome?.(this.biome) && !sc.borderChecked) return false;
        const hasMines = Boolean(this.grid?.stripMines?.length > 0 && this.tileAtlas?.hasSprite?.("n-quarry", this.biome));
        if (hasMines && !sc.stripMineChecked) return false;
        return true;
    }

    _ensureAutotileGrid() {
        if (!this.autotileGrid && this.grid) {
            let pitRockSet = null;
            let mineTileSet = null;
            const mines = this.grid.stripMines;
            if (mines && mines.length > 0) {
                const w = this.grid.width;
                const rampSet = new Set();
                pitRockSet = new Set();
                mineTileSet = new Set();
                for (let m = 0; m < mines.length; m++) {
                    const site = mines[m];
                    for (const rt of site.rampTiles || []) {
                        const idx = rt.y * w + rt.x;
                        rampSet.add(idx);
                        mineTileSet.add(idx);
                    }
                    for (const pt of site.pitTiles || []) {
                        const idx = pt.y * w + pt.x;
                        mineTileSet.add(idx);
                        if ((pt.depth || 1) >= 1 && !rampSet.has(idx)) pitRockSet.add(idx);
                    }
                }
                if (pitRockSet.size === 0) pitRockSet = null;
                if (mineTileSet.size === 0) mineTileSet = null;
            }
            // Bridges are drawn over whatever they cross, trees and crystals over the ground
            this.autotileGrid = {
                ...this.grid,
                cornerGrid: buildSoftLandCornerGrid(this.grid),
                pitRockSet,
                mineTileSet
            };
        }
        return this.autotileGrid;
    }

    /** Notify the standing crystal layer that a crystal changed stage without redrawing any 16x16 chunk (RA03). */
    invalidateCrystal() {
        this.crystalVersion++;
    }

    /** Attach a `(tx, ty) => 0..11 | null` growth-stage lookup for standing crystals (RA03). */
    setCrystalStageLookup(fn) {
        this.getCrystalStage = typeof fn === "function" ? fn : null;
        this.crystalVersion++;
    }

    /** Update night darkness (0..1) from GV09 NightLookSystem so crystal ground glows brighten at night. */
    setNightDarkness(darkness = 0) {
        this.nightDarkness = Math.max(0, Math.min(1, Number(darkness) || 0));
    }

    setMap(grid) {
        this.treeVersion++;
        this.crystalVersion++;
        this._cliffPieceLayout = null;
        this._cliffPieceLayoutKey = "";
        this._terrainLayoutSeq = (this._terrainLayoutSeq || 0) + 1;
        this.clearChunks();
        this.autotileGrid = null;
        this._shoreFieldDirty = false;
        this._tilesSeen = grid?.tiles ? Uint8Array.from(grid.tiles) : null;
        this.grid = grid;
        if (grid) {
            this.biome = normalizeBiome(grid.biome ?? this.biome);
            this.stats.totalChunks = this._getGridDims().totalChunks;
            this.waterSurface?.setBiome(this.biome);
            this.grain.setBiome(this.biome);
            const cornerGrid = this.tileAtlas?.hasBiome?.(this.biome) ? this._ensureAutotileGrid().cornerGrid : null;
            this.waterSurface?.setMap(grid, cornerGrid);
            this.grain.setMap(grid);
            this._surfaceMapDirty = false;
            this.surfacePool?.setMap(grid);
        } else {
            this.stats.totalChunks = 0;
            this.waterSurface?.setMap(null, null);
            this.grain.setMap(null);
        }
    }

    /**
     * Invalidate and clear all cached chunk textures (e.g. after a campaign
     * map grows between missions — LM02 / LM03) so the next viewport update
     * reads the new map size and redraws every visible chunk cleanly.
     */
    redrawAll(nextGrid = this.grid) {
        this.treeVersion++;
        this.crystalVersion++;
        this._cliffPieceLayout = null;
        this._cliffPieceLayoutKey = "";
        this._terrainLayoutSeq = (this._terrainLayoutSeq || 0) + 1;
        this.clearChunks();
        this.autotileGrid = null;
        this._shoreFieldDirty = false;
        this._tilesSeen = nextGrid?.tiles ? Uint8Array.from(nextGrid.tiles) : null;
        this.grid = nextGrid;
        if (nextGrid) {
            this.biome = normalizeBiome(nextGrid.biome ?? this.biome);
            this.stats.totalChunks = this._getGridDims().totalChunks;
            if (this.sightMemory && (this.sightMemory.width !== nextGrid.width || this.sightMemory.height !== nextGrid.height)) {
                this.sightMemory.resize(nextGrid.width, nextGrid.height, 0, 0);
            }
            this.waterSurface?.setBiome(this.biome);
            this.grain.setBiome(this.biome);
            const cornerGrid = this.tileAtlas?.hasBiome?.(this.biome) ? this._ensureAutotileGrid().cornerGrid : null;
            this.waterSurface?.setMap(nextGrid, cornerGrid);
            this.grain.setMap(nextGrid);
            this._surfaceMapDirty = false;
            this.surfacePool?.setMap(nextGrid);
        } else {
            this.stats.totalChunks = 0;
            this.waterSurface?.setMap(null, null);
            this.grain.setMap(null);
        }
        return this.stats;
    }

    setBiome(biome) {
        const next = normalizeBiome(biome);
        if (next === this.biome) return;
        this.biome = next;
        this.treeVersion++;
        this._cliffPieceLayout = null;
        this._cliffPieceLayoutKey = "";
        this.waterSurface?.setBiome(next);
        this.grain.setBiome(next);
        this._clearAllStaticCaches();
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
            this.structuralDirtyChunks.add(key);
        }
    }

    invalidateChunk(cx, cy) {
        const dims = this._getGridDims();
        if (cx < 0 || cy < 0 || cx >= dims.cols || cy >= dims.rows) return;
        const key = this._chunkKey(cx, cy);
        if (this._painting?.key === key) this._dropPainting();
        if (this._pendingPrefetch?.key === key) {
            this._clearPendingPrefetch();
        }
        const pre = this._prewarmedStaticByKey.get(key);
        if (pre) {
            this._clearStaticCacheObject(pre);
            this._prewarmedStaticByKey.delete(key);
        }
        this.dirtyChunks.add(key);
        this.structuralDirtyChunks.add(key);
    }

    invalidateTile(tx, ty) {
        if (!this.grid || tx < 0 || ty < 0 || tx >= this.grid.width || ty >= this.grid.height) return;
        // A tile's blended edges reach a few tiles around it, so into the next chunk
        const reach = this.tileAtlas ? BLEND_REACH : 0;
        this.treeVersion++;
        if (this._onlyCrystalsChanged(tx, ty)) {
            this.crystalVersion++;
            if (this.crystalsStand && this.tileAtlas?.hasSharedSprite?.("tiberium-field")) {
                // Crystals stand as their own sprites in the M28 layer: growth/mining/depletion never redraws a 16x16 chunk (RA03).
                return;
            }
            // Crystals grow and are mined all match long. The ground under them stays as it was, so this block is painted
            // again, but the edges of the whole map needn't be worked out again (P08)
            for (let cy = Math.floor((ty - reach) / this.chunkTiles); cy <= Math.floor((ty + reach) / this.chunkTiles); cy++) {
                for (let cx = Math.floor((tx - reach) / this.chunkTiles); cx <= Math.floor((tx + reach) / this.chunkTiles); cx++) {
                    const key = this._chunkKey(cx, cy);
                    if (this.chunks.has(key) || this._painting?.key === key) this.dirtyChunks.add(key);
                }
            }
            return;
        }
        this.autotileGrid = null;
        this._cliffPieceLayout = null;
        this._cliffPieceLayoutKey = "";
        this._terrainLayoutSeq = (this._terrainLayoutSeq || 0) + 1;
        this._shoreFieldDirty = true;
        this.grain.refresh();
        this._surfaceMapDirty = true;
        for (let cy = Math.floor((ty - reach) / this.chunkTiles); cy <= Math.floor((ty + reach) / this.chunkTiles); cy++) {
            for (let cx = Math.floor((tx - reach) / this.chunkTiles); cx <= Math.floor((tx + reach) / this.chunkTiles); cx++) {
                this.invalidateChunk(cx, cy);
            }
        }
    }

    /** Whether crystals came up on a tile, were mined out there, or were cleared for a building. */
    _onlyCrystalsChanged(tx, ty) {
        const { tiles, width } = this.grid;
        const seen = this._tilesSeen;
        const index = ty * width + tx;
        const before = seen[index];
        const now = seen[index] = tiles[index];
        return now === TERRAIN.CRYSTAL ? UNDER_CRYSTALS.has(before) : before === TERRAIN.CRYSTAL && now === TERRAIN.GROUND;
    }

    /** Attach a persistent `GroundState` whose dirty tiles invalidate only affected chunks (M19). */
    setGround(ground) {
        if (this.ground === ground) return;
        this.ground = ground || null;
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
        }
    }

    /** Attach Fog-of-War snapshot filter so tracks and trails only show as last seen (M23). */
    setSightFilter(filter) {
        this.sightFilter = filter || null;
        if (this.sightFilter && this.grid && !this.sightMemory) {
            this.sightMemory = new GroundSightMemory(this.grid.width, this.grid.height);
        } else if (!this.sightFilter) {
            this.sightMemory = null;
        }
        this.invalidateAll();
    }

    /** Toggle the `?debug=ground` visual overlay and mark cached chunks for redraw. */
    setDebugGround(enabled) {
        const next = Boolean(enabled);
        if (next === this.debugGround) return;
        this.debugGround = next;
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
        }
    }

    /** Update map wind so trees lean downwind; redraws chunks only when direction or strength changes. */
    setWind(wind) {
        const prev = this.wind;
        const same = prev && wind
            && prev.directionIndex === wind.directionIndex
            && prev.strengthIndex === wind.strengthIndex;
        if (same || (!prev && !wind)) return;
        this.wind = wind || null;
        this.waterSurface?.setWind(this.wind);
        this.treeVersion++;
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
        }
    }

    /** Mark all cached terrain chunks dirty so they redraw (e.g. ambient rain/dry change, M20). */
    invalidateAll() {
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
        }
    }

    /** Invalidate only the chunk(s) touching a changed ground-state tile (does not reset autotileGrid or static surface caches). */
    invalidateGroundTile(tx, ty) {
        if (!this.grid || tx < 0 || ty < 0 || tx >= this.grid.width || ty >= this.grid.height) return;
        const dims = this._getGridDims();
        const reach = this.debugGround ? 0 : 1;
        for (let cy = Math.floor((ty - reach) / this.chunkTiles); cy <= Math.floor((ty + reach) / this.chunkTiles); cy++) {
            if (cy < 0 || cy >= dims.rows) continue;
            for (let cx = Math.floor((tx - reach) / this.chunkTiles); cx <= Math.floor((tx + reach) / this.chunkTiles); cx++) {
                if (cx < 0 || cx >= dims.cols) continue;
                this.dirtyChunks.add(this._chunkKey(cx, cy));
            }
        }
    }

    /** Whether water or beach touches the tile, also at a corner. */
    _isBesideWater(tx, ty) {
        const { tiles, width, height } = this.grid;
        for (let y = Math.max(0, ty - 1); y <= Math.min(height - 1, ty + 1); y++) {
            for (let x = Math.max(0, tx - 1); x <= Math.min(width - 1, tx + 1); x++) {
                const t = tiles[y * width + x];
                if (t === TERRAIN.WATER || t === TERRAIN.SHORE) return true;
            }
        }
        return false;
    }

    /** Whether the tile meets water at one corner only, across two tiles of rock that hide it. */
    _isBehindRock(tx, ty, mask) {
        const way = { 14: [-1, -1], 13: [1, -1], 11: [1, 1], 7: [-1, 1] }[mask];
        if (!way) return false;
        const { tiles, width, height } = this.grid;
        const isRock = (x, y) => x >= 0 && y >= 0 && x < width && y < height && tiles[y * width + x] === TERRAIN.CLIFF;
        return isRock(tx + way[0], ty) && isRock(tx, ty + way[1]);
    }

    /** Resolve drawn tile metadata and sprite at (tx, ty), or null where the biome has no art. */
    _resolveTileEntry(tx, ty, { underRock = false } = {}) {
        if (!this.tileAtlas?.hasBiome?.(this.biome)) return null;
        const autotileGrid = this._ensureAutotileGrid();
        const tile = resolveAutotileTileAt(autotileGrid, tx, ty, { underRock });
        const seed = this.grid.seed ?? 0;
        if (tile.animation === "cliff" && this.tileAtlas.hasSprite("n-cliffs", this.biome)) {
            let animName = tile.cliffAnim;
            if (!animName) {
                const versions = this.tileAtlas.frameCount(this.biome, "ground");
                const groundTex = this.tileAtlas.getTexture(this.biome, "ground", plainVersion(tx, ty, Math.max(1, versions), seed));
                return groundTex ? { tile, sprite: new PIXI.Sprite({ texture: groundTex }), waterCutout: null } : null;
            }
            if (this.tileAtlas.frameCount(this.biome, animName, "n-cliffs") === 0) {
                animName = CLIFF_NAMES[tile.frame] || "south";
            }
            const versions = this.tileAtlas.frameCount(this.biome, animName, "n-cliffs");
            const frame = versions > 0 ? Math.floor(tileRandom(tx, ty, 91, seed) * versions) : 0;
            const cliffTex = this.tileAtlas.getSpriteTexture("n-cliffs", this.biome, animName, frame);
            if (cliffTex) return { tile, sprite: new PIXI.Sprite({ texture: cliffTex, tint: ROCK_TINTS[this.biome] ?? 0xffffff }), waterCutout: null };
        }
        let { animation, frame } = tile;
        if (animation === "water" && this.waterAnimated) {
            const isBridgeTile = this.grid.tiles[ty * this.grid.width + tx] === TERRAIN.BRIDGE;
            if (isBridgeTile) {
                const animName = this.tileAtlas.frameCount(this.biome, "water-still") ? "water-still" : "water";
                const waterTex = this.tileAtlas.getTexture(this.biome, animName, 0);
                return { tile, sprite: waterTex ? new PIXI.Sprite({ texture: waterTex }) : null, waterCutout: { kind: "solid" } };
            }
            return { tile, sprite: null, waterCutout: { kind: "solid" } };
        }
        if (animation === "water" && this.tileAtlas.frameCount(this.biome, "water-still")) animation = "water-still";
        if ((animation === "road" || animation === "earth-road") && this.tileAtlas.frameCount(this.biome, "earth") > 0) {
            const earthVersions = this.tileAtlas.frameCount(this.biome, "earth");
            const texture = this.tileAtlas.getTexture(this.biome, "earth", plainVersion(tx, ty, earthVersions, seed));
            return texture ? { tile, sprite: new PIXI.Sprite({ texture }), waterCutout: null } : null;
        }
        const versions = this.tileAtlas.frameCount(this.biome, animation);
        if (tile.kind === "transition") frame = edgeVersion(tx, ty, tile.mask, versions, seed);
        else if (tile.kind === "plain" && animation !== "water") frame = plainVersion(tx, ty, versions, seed);
        if (animation === "water-shore") {
            const bank = underRock && this.waterAnimated && BANK_MASKS.includes(tile.mask);
            const shoreTex = bank || this._isBehindRock(tx, ty, tile.mask) ? this.tileAtlas.getTexture(this.biome, "shore", 0) : null;
            if (shoreTex) return { tile, sprite: new PIXI.Sprite({ texture: shoreTex }), waterCutout: bank ? { kind: "bank", mask: tile.mask } : null };
        }
        const waterCutout = (this.waterAnimated && animation === "water-shore")
            ? { kind: "shore", frame, versions: Math.max(1, Math.floor(versions / 16)) }
            : null;
        const texture = this.tileAtlas.getTexture(this.biome, animation, frame);
        return texture ? { tile, sprite: new PIXI.Sprite({ texture }), waterCutout } : null;
    }

    /** Sprite of the drawn tile at (tx, ty), or null where the biome has no art. */
    _createTileSprite(tx, ty) {
        return this._resolveTileEntry(tx, ty)?.sprite ?? null;
    }

    /** Soft patches of lighter and darker ground over a whole chunk, so that equal tiles don't look equal. */
    _createPatches(rect, width, height) {
        const seed = this.grid.seed ?? 0;
        if (this.patches?.biome !== this.biome || this.patches?.seed !== seed) {
            for (const texture of this._wornPatches?.values() ?? []) texture?.destroy(true);
        this._wornPatches = null;
        this.patches?.texture.destroy(true);
            const resource = document.createElement("canvas");
            resource.width = resource.height = PATCH_PX;
            const context = resource.getContext("2d");
            const image = context.createImageData(PATCH_PX, PATCH_PX);
            image.data.set(patchPixels(this.biome, PATCH_PX, 0.19, seed));
            context.putImageData(image, 0, 0);
            const source = new PIXI.CanvasSource({ resource, addressMode: "repeat", scaleMode: "linear" });
            this.patches = { biome: this.biome, seed, texture: new PIXI.Texture({ source }) };
        }
        const { tileSize } = this.grid;
        return PATCH_LAYERS.map(({ scale, alpha }) => new PIXI.TilingSprite({
            texture: this.patches.texture, width, height, alpha,
            tileScale: { x: scale, y: scale },
            tilePosition: { x: -rect.x0 * tileSize, y: -rect.y0 * tileSize }
        }));
    }

    _pixelsToTexture(pixels, width, height, scaleMode = "linear") {
        if (typeof document === "undefined") return null;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext?.("2d");
        if (!ctx) return null;
        const img = ctx.createImageData(width, height);
        img.data.set(pixels);
        ctx.putImageData(img, 0, 0);
        const source = new PIXI.CanvasSource({ resource: canvas, scaleMode });
        return new PIXI.Texture({ source });
    }

    /** Build disposable continuous world-space border & macro-tone overlay sprite (M60). */
    *_groundBorderSurfaceSteps(rect, staticCache = null, deferStaticOverlays = false) {
        if (typeof document === "undefined") return null;
        const getWorn = this.sightMemory
            ? (tx, ty) => this.sightMemory.getPerceivedWorn({ ground: this.ground }, tx, ty)
            : null;
        let staticChunk = null;
        if (staticCache) {
            if (!staticCache.borderChecked) {
                if (deferStaticOverlays) return null;
                staticCache.borderStatic = prepareGroundBorderStaticChunk(this.grid, rect, { biome: this.biome });
                staticCache.borderChecked = true;
            }
            staticChunk = staticCache.borderStatic;
            if (!staticChunk) return null;
        }
        const rendered = yield* groundBorderChunkSteps(this.grid, rect, {
            biome: this.biome,
            ground: this.ground,
            skipWetCore: false,
            getWorn,
            staticChunk
        });
        if (!rendered) return null;
        const stepPx = this.grid.tileSize / rendered.sub;
        const wrap = (texture, ownsTexture) => {
            const sprite = new PIXI.Sprite({ texture });
            sprite.position.set(-stepPx, -stepPx);
            sprite.setSize(rendered.width * stepPx, rendered.height * stepPx);
            return { sprite, texture, ownsTexture };
        };
        if (staticCache && rendered.isStaticOnly) {
            if (!staticCache.borderStaticTex) {
                staticCache.borderStaticTex = this._pixelsToTexture(rendered.pixels, rendered.width, rendered.height, "linear");
            }
            if (!staticCache.borderStaticTex) return null;
            return wrap(staticCache.borderStaticTex, false);
        }
        yield;
        const texture = this._pixelsToTexture(rendered.pixels, rendered.width, rendered.height, "linear");
        if (!texture) return null;
        return wrap(texture, true);
    }

    /** Snow at the foot of something, on the side away from the wind, `wide` tiles across (M107). */
    _snowDrift(x, y, rect, scale, wide) {
        if (!this._driftTexture) {
            const [w, h] = [32, 16];
            const pixels = new Uint8ClampedArray(w * h * 4);
            for (let i = 0; i < w * h; i++) {
                const away = Math.hypot(((i % w) + 0.5) / (w / 2) - 1, (Math.floor(i / w) + 0.5) / (h / 2) - 1);
                pixels.set([244, 247, 252, 255 * Math.max(0, 1 - away) ** 0.8], i * 4);
            }
            this._driftTexture = this._pixelsToTexture(pixels, w, h) ?? PIXI.Texture.EMPTY;
        }
        const { tileSize } = this.grid;
        const turn = tileRandom(Math.floor(x * 16), Math.floor(y * 16), 71);
        const drift = new PIXI.Sprite({ texture: this._driftTexture, anchor: 0.5, alpha: 0.45 + turn * 0.3 });
        drift.setSize(tileSize * wide * scale * (0.8 + turn * 0.5), tileSize * wide * scale * 0.3);
        drift.position.set((x - rect.x0 + wide * 0.12) * tileSize, (y - rect.y0 + wide * 0.03) * tileSize);
        return drift;
    }

    /**
     * Trees and ground details that show in a chunk, also those that reach
     * into it from the tiles around it. The lower on the screen, the later drawn.
     */
    *_plantSteps(rect) {
        const { tiles, width, height, tileSize } = this.grid;
        const seed = this.grid.seed ?? 0;
        const ag = this._ensureAutotileGrid();
        const pitRockSet = ag?.pitRockSet ?? null;
        const mineTileSet = ag?.mineTileSet ?? null;
        const terrainAt = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? TERRAIN.CLIFF : tiles[y * width + x]);
        const rockAt = pitRockSet
            ? (x, y) => x >= 0 && y >= 0 && x < width && y < height && pitRockSet.has(y * width + x)
            : null;
        const detailOpts = rockAt ? { seed, rockAt } : { seed };
        const hasSporeSprite = Boolean(this.tileAtlas?.hasSprite?.(SPORE_TREE_SPRITE_PREFIX, this.biome));
        const hasRocksSprite = Boolean(this.tileAtlas?.hasSprite?.("n-rocks", this.biome));
        const hasRuinsSprite = Boolean(this.tileAtlas?.hasSprite?.("n-ruins", this.biome));
        const blockedAt = this.heights?.flags
            ? (x, y) => x >= 0 && y >= 0 && x < width && y < height && (this.heights.flags[y * width + x] & TILE_FLAGS.IMPASSABLE) !== 0
            : () => false;
        const propOpts = { seed, blockedAt };
        const plants = [];
        const drifts = []; // snow that the wind piled up at the trees (M107)
        for (let ty = rect.y0 - VARIETY_REACH; ty < rect.y0 + rect.height + VARIETY_REACH; ty++) {
            if (ty % 4 === 0) yield;
            for (let tx = rect.x0 - VARIETY_REACH; tx < rect.x0 + rect.width + VARIETY_REACH; tx++) {
                if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
                const isWood = terrainAt(tx, ty) === TERRAIN.TREES;
                if (!isWood && mineTileSet && mineTileSet.has(ty * width + tx)) continue;
                if (isWood && this.biome === "winter") {
                    for (const { x, y, scale } of treesOn(tx, ty, this.biome, seed)) drifts.push(this._snowDrift(x, y, rect, scale, 1.5));
                }
                if (!(isWood && this.treesStand)) {
                    for (const plant of isWood ? treesOn(tx, ty, this.biome, seed) : detailsOn(tx, ty, this.biome, terrainAt, detailOpts)) {
                        plants.push({ ...plant, sprite: isWood ? "n-trees" : "n-ground" });
                    }
                }
                if (!isWood && (hasRocksSprite || hasRuinsSprite)) {
                    const placed = [
                        ...(hasRocksSprite ? rocksOn(tx, ty, this.biome, terrainAt, propOpts) : []),
                        ...(hasRuinsSprite ? ruinsOn(tx, ty, this.biome, terrainAt, propOpts) : [])
                    ];
                    for (const feat of placed) {
                        if (feat.blocking && this.treesStand) continue;
                        plants.push({ ...feat, groundFlat: !feat.blocking });
                    }
                }
                if (hasSporeSprite && !this.treesStand && this._hasSporeTreeAt(tx, ty)) {
                    const variant = sporeTreeVariantAt(tx, ty, SPORE_TREE_VARIANT_COUNT);
                    plants.push({
                        sprite: SPORE_TREE_SPRITE_PREFIX,
                        animation: sporeTreeAnimationName(variant, "idle"),
                        pick: 0,
                        x: tx + 0.5,
                        y: ty + 0.5,
                        scale: 1,
                        tint: 0xffffff
                    });
                }
            }
        }
        // What lies on the ground is below all trees
        const treeSkew = windTreeSkewX(this.wind);
        plants.sort((a, b) => {
            const aGround = (a.sprite === "n-ground" || a.groundFlat) ? -1 : 1;
            const bGround = (b.sprite === "n-ground" || b.groundFlat) ? -1 : 1;
            return aGround === bGround ? a.y - b.y : aGround - bGround;
        });
        return drifts.concat(plants.flatMap(({ sprite, animation, pick, x, y, scale, tint }) => {
            const art = sprite === SPORE_TREE_SPRITE_PREFIX
                ? (() => {
                    const texture = this.tileAtlas.getSpriteTexture(SPORE_TREE_SPRITE_PREFIX, this.biome, animation, 0);
                    return texture ? { texture, anchor: this.tileAtlas.getSpriteMeta(SPORE_TREE_SPRITE_PREFIX, this.biome).anchor } : null;
                })()
                : this.tileAtlas.getPlant(sprite, this.biome, animation, pick);
            if (!art) return [];
            const picture = new PIXI.Sprite({ texture: art.texture, tint, scale });
            picture.anchor.set(...art.anchor);
            if (sprite === "n-trees" && treeSkew !== 0) {
                picture.skew?.set?.(treeSkew, 0);
            }
            picture.position.set((x - rect.x0) * tileSize, (y - rect.y0) * tileSize);
            if (sprite !== "n-ground") return [picture];
            picture.alpha = LYING_ALPHA;
            return this.biome === "winter" ? [picture, this._snowDrift(x, y, rect, scale, 0.5)] : [picture];
        }));
    }

    /** Cached tile lookup for `grid.blossomTrees` so per-tile M28 queries stay O(1). */
    _getSporeTreeTiles() {
        const list = this.grid?.blossomTrees;
        const len = Array.isArray(list) ? list.length : 0;
        if (this._sporeTreeCacheRef === list && this._sporeTreeCacheLen === len && this._sporeTreeCache) {
            return this._sporeTreeCache;
        }
        const set = new Set();
        if (len > 0 && this.grid) {
            const width = this.grid.width;
            for (const tree of list) {
                if (!tree) continue;
                const tx = Math.trunc(tree.x);
                const ty = Math.trunc(tree.y);
                if (tx >= 0 && ty >= 0 && tx < width && ty < this.grid.height) {
                    set.add(ty * width + tx);
                }
            }
        }
        this._sporeTreeCacheRef = list;
        this._sporeTreeCacheLen = len;
        this._sporeTreeCache = set;
        return set;
    }

    _hasSporeTreeAt(tx, ty) {
        const width = this.grid?.width ?? 0;
        if (tx < 0 || ty < 0 || tx >= width || ty >= (this.grid?.height ?? 0)) return false;
        return this._getSporeTreeTiles().has(ty * width + tx);
    }

    /** The trees that stand on a tile, as `{ texture, anchor, x, y, scale, skew, tint }` in pixels of the map, tinted for the hour. */
    treesOnTile(tx, ty) {
        const { tiles, width, tileSize } = this.grid;
        if (!this.tileAtlas) return [];
        const out = [];
        if (tiles[ty * width + tx] === TERRAIN.TREES) {
            const seed = this.grid.seed ?? 0;
            const skew = windTreeSkewX(this.wind);
            for (const { animation, pick, x, y, scale, tint } of treesOn(tx, ty, this.biome, seed)) {
                const art = this.tileAtlas.getPlant("n-trees", this.biome, animation, pick);
                if (art) out.push({ ...art, x: x * tileSize, y: y * tileSize, scale, skew, tint: multiplyTint(tint, this.tint) });
            }
        } else if (this.heights?.flags && (this.heights.flags[ty * width + tx] & TILE_FLAGS.IMPASSABLE) !== 0) {
            const hasRocks = this.tileAtlas.hasSprite?.("n-rocks", this.biome);
            const hasRuins = this.tileAtlas.hasSprite?.("n-ruins", this.biome);
            if (hasRocks || hasRuins) {
                const { height } = this.grid;
                const seed = this.grid.seed ?? 0;
                const terrainAt = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? TERRAIN.CLIFF : tiles[y * width + x]);
                const propOpts = { seed, allowBlocking: true, blockedAt: (x, y) => x >= 0 && y >= 0 && x < width && y < height && (this.heights.flags[y * width + x] & TILE_FLAGS.IMPASSABLE) !== 0 };
                const list = [
                    ...(hasRocks ? rocksOn(tx, ty, this.biome, terrainAt, propOpts) : []),
                    ...(hasRuins ? ruinsOn(tx, ty, this.biome, terrainAt, propOpts) : [])
                ];
                for (const feat of list) {
                    if (!feat.blocking) continue;
                    const art = this.tileAtlas.getPlant(feat.sprite, this.biome, feat.animation, feat.pick);
                    if (art) out.push({ ...art, x: feat.x * tileSize, y: feat.y * tileSize, scale: feat.scale, skew: 0, tint: multiplyTint(feat.tint, this.tint) });
                }
            }
        }
        if (this._hasSporeTreeAt(tx, ty) && this.tileAtlas.hasSprite?.(SPORE_TREE_SPRITE_PREFIX, this.biome)) {
            const variant = sporeTreeVariantAt(tx, ty, SPORE_TREE_VARIANT_COUNT);
            const idleAnim = sporeTreeAnimationName(variant, "idle");
            const ventAnim = sporeTreeAnimationName(variant, "vent");
            const idleFrames = [];
            for (let i = 0; i < SPORE_TREE_IDLE_FRAMES; i++) {
                const tex = this.tileAtlas.getSpriteTexture(SPORE_TREE_SPRITE_PREFIX, this.biome, idleAnim, i);
                if (tex) idleFrames.push(tex);
            }
            const ventFrames = [];
            for (let i = 0; i < SPORE_TREE_VENT_FRAMES; i++) {
                const tex = this.tileAtlas.getSpriteTexture(SPORE_TREE_SPRITE_PREFIX, this.biome, ventAnim, i);
                if (tex) ventFrames.push(tex);
            }
            if (idleFrames.length > 0) {
                const { anchor } = this.tileAtlas.getSpriteMeta(SPORE_TREE_SPRITE_PREFIX, this.biome);
                out.push({
                    texture: idleFrames[0],
                    anchor,
                    x: (tx + 0.5) * tileSize,
                    y: (ty + 0.5) * tileSize,
                    scale: 1,
                    skew: 0,
                    tint: multiplyTint(0xffffff, this.tint),
                    sporeTree: {
                        tx,
                        ty,
                        variant,
                        idleFrames,
                        ventFrames,
                        idleFps: SPORE_TREE_IDLE_FPS,
                        ventFps: SPORE_TREE_VENT_FPS
                    }
                });
            }
        }
        return out;
    }

    /**
     * Standing Cherenkovite crystal descriptor for tile `(tx, ty)` in the M28 layer (RA03),
     * or `null` when empty, depleted, or when the `tiberium-field` atlas sprite is missing.
     */
    crystalOnTile(tx, ty) {
        if (!this.grid || !this.tileAtlas?.hasSharedSprite?.("tiberium-field")) return null;
        const { tiles, width, height, tileSize } = this.grid;
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) return null;
        const idx = ty * width + tx;
        if (tiles[idx] !== TERRAIN.CRYSTAL || this.grid.depletedCrystals?.has(idx)) return null;
        const isRich = this.grid.richMask?.[idx] === 1;
        const anim = isRich ? "blue" : "green";
        const count = this.tileAtlas.sharedFrameCount?.("tiberium-field", anim) || 12;
        const seed = this.grid.seed ?? 0;
        const rawStage = this.getCrystalStage ? this.getCrystalStage(tx, ty) : null;
        if (rawStage === -1) return null;
        const stage = Number.isFinite(rawStage)
            ? Math.max(0, Math.min(count - 1, rawStage | 0))
            : Math.min(count - 1, Math.floor(Math.max(0, count - 5) + tileRandom(tx, ty, 311, seed) * Math.min(5, count)));
        const texture = this.tileAtlas.getSharedSpriteTexture("tiberium-field", anim, stage);
        if (!texture) return null;
        const meta = this.tileAtlas.getSharedSpriteMeta?.("tiberium-field") ?? { anchor: [0.5, 0.68] };
        const { dx, dy, rotation, scale } = crystalTransformForTile(tx, ty, seed, tileSize);
        const stageFrac = (stage + 1) / Math.max(1, count);
        const glowTexture = this.tileAtlas.getSharedSpriteTexture("tiberium-field", isRich ? "glow-blue" : "glow-green", 0);
        // Keep ground glow radius <= 30 px per DS15 §5 (diameter <= 58 px)
        const glowSize = Math.min(58, tileSize * (0.62 + 0.56 * stageFrac));
        return {
            texture,
            anchor: meta.anchor,
            x: (tx + 0.5) * tileSize + dx,
            y: (ty + 0.5) * tileSize + dy,
            scale: (tileSize / 48) * scale,
            rotation,
            tint: this.tint,
            isRich,
            stage,
            glowTexture,
            glowColor: isRich ? 0x8b5cf6 : 0x22d3ee,
            glowSize,
            glowBaseAlpha: 0.14 + 0.12 * stageFrac
        };
    }

    /** Draw these on top of a chunk's picture, and throw them away. */
    _stamp(texture, pictures) {
        if (pictures.length === 0) return;
        const batch = new PIXI.Container();
        for (const picture of pictures) batch.addChild(picture);
        this.renderer.render({ container: batch, target: texture, clear: false });
        for (const picture of pictures) picture.destroy();
        batch.destroy();
    }

    /** Build cacheable ground-road and oriented-bridge textures for chunk `rect` (M30). */
    _createRoadTextures(rect) {
        if (typeof document === "undefined") return null;
        const rendered = renderRoadChunk(this.grid, rect, { biome: this.biome, tileSize: this.grid.tileSize });
        if (!rendered) return null;
        return {
            groundTex: rendered.hasGround ? this._pixelsToTexture(rendered.groundPixels, rendered.width, rendered.height, "linear") : null,
            bridgeTex: rendered.hasBridge ? this._pixelsToTexture(rendered.bridgePixels, rendered.width, rendered.height, "linear") : null
        };
    }

    /** Build disposable ground-road and oriented-bridge canvas sprites for chunk `rect` (M30). */
    _createRoadSprites(rect) {
        const tex = this._createRoadTextures(rect);
        if (!tex) return null;
        return {
            ground: tex.groundTex ? { sprite: new PIXI.Sprite({ texture: tex.groundTex }), texture: tex.groundTex } : null,
            bridge: tex.bridgeTex ? { sprite: new PIXI.Sprite({ texture: tex.bridgeTex }), texture: tex.bridgeTex } : null
        };
    }

    /** Build cacheable procedural strip-mine ramp, rubble, floor, and wall-light texture (M59). */
    _createStripMineSurfaceTexture(rect) {
        if (typeof document === "undefined") return null;
        const rendered = renderStripMineChunk(this.grid, rect, { biome: this.biome, tileSize: stripMinePaintSize(this.grid.tileSize) });
        if (!rendered) return null;
        return this._pixelsToTexture(rendered.pixels, rendered.width, rendered.height, "linear");
    }

    /** Build disposable procedural strip-mine ramp, rubble, floor, and wall-light sprite (M59). */
    _createStripMineSurfaceSprite(rect) {
        const texture = this._createStripMineSurfaceTexture(rect);
        if (!texture) return null;
        const sprite = new PIXI.Sprite({ texture });
        sprite.setSize(rect.width * this.grid.tileSize, rect.height * this.grid.tileSize);
        return { sprite, texture };
    }

    /**
     * Render seamless ambient moisture washes (`cracked-dry`, `damp`, `wet`) plus
     * sparse organic puddles/cracks and soft churned `mud` pools (M20).
     * Roads receive a cool wet sheen instead of mud.
     */
    _createWetGroundOverlay(rect, tileSize) {
        if (!this.ground && !this.grid?.wetState) return null;
        const ws = this.ground?.tileMap?.wetState ?? this.grid?.wetState ?? null;
        const hasOverlayArt = Boolean(this.tileAtlas?.hasSprite?.("changed-ground", this.biome));
        const hasMarks = Boolean(this.ground && this.ground.blockCount > 0);
        const ambient = ws?.ambient ?? 85;
        if (!hasMarks && ambient > 44 && ambient < 120) return null;

        let wash = null;
        if (!ws?.frozen) {
            if (ambient <= 44) {
                const k = 1 - Math.max(0, ambient) / 44;
                wash = { color: 0xb8965c, alpha: 0.16 + 0.14 * k };
            } else if (ambient >= 170) {
                wash = { color: 0x101c24, alpha: 0.28 };
            } else if (ambient >= 120) {
                wash = { color: 0x16221c, alpha: 0.13 };
            }
        }

        const adapter = {
            width: this.grid.width,
            height: this.grid.height,
            terrain: this.grid.tiles,
            biome: this.biome,
            ground: this.ground,
            wetState: ws
        };
        const sprites = [];
        const wetRoads = [];
        const mudRects = [];
        const scale = tileSize / 48;
        const mapW = this.grid.width;
        const mapH = this.grid.height;
        const minX = Math.max(0, rect.x0 - 1);
        const maxX = Math.min(mapW - 1, rect.x0 + rect.width);
        const minY = Math.max(0, rect.y0 - 1);
        const maxY = Math.min(mapH - 1, rect.y0 + rect.height);
        const needMudFallback = typeof document === "undefined" || !hasOverlayArt;

        for (let ty = minY; ty <= maxY; ty++) {
            const ly = ty - rect.y0;
            for (let tx = minX; tx <= maxX; tx++) {
                const lx = tx - rect.x0;
                const t = this.grid.tiles[ty * mapW + tx];
                if (t === TERRAIN.WATER || t === TERRAIN.CLIFF || t === TERRAIN.BRIDGE) continue;
                const step = getWetStepAt(adapter, tx, ty, ws);
                if (step === WET_STEPS.NORMAL) continue;
                if (t === TERRAIN.ROAD) {
                    if (step === WET_STEPS.WET && lx >= 0 && lx < rect.width && ly >= 0 && ly < rect.height) {
                        wetRoads.push({ px: lx * tileSize, py: ly * tileSize });
                    }
                    continue;
                }
                const h = tileHash(tx, ty);
                if (step === WET_STEPS.MUD) {
                    const raw = this.ground ? this.ground.getWet(tx, ty) : 220;
                    if (needMudFallback) {
                        mudRects.push({ px: lx * tileSize, py: ly * tileSize, alpha: raw >= 235 ? 0.44 : 0.28 });
                    }
                    if (hasOverlayArt) {
                        const tex = this.tileAtlas.getSpriteTexture(
                            "changed-ground", this.biome, "mud",
                            changedGroundFrame(raw >= 235 ? 2 : 1, (tx * 7 + ty * 13) & 3)
                        );
                        if (tex) {
                            const s = new PIXI.Sprite({ texture: tex });
                            s.anchor.set(0.5, 0.5);
                            s.position.set((lx + 0.5 + (h - 0.5) * 0.14) * tileSize, (ly + 0.5 + ((h * 7) % 1 - 0.5) * 0.14) * tileSize);
                            s.scale.set(scale * 1.15);
                            s.alpha = 0.66;
                            sprites.push(s);
                        }
                    }
                    continue;
                }
                if (!hasOverlayArt) continue;
                // Keep ambient cracks and puddles organic & sparse instead of a repeating tile grid
                if (step === WET_STEPS.CRACKED_DRY && h < 0.72) continue;
                if (step === WET_STEPS.WET && h < 0.76) continue;
                if (step === WET_STEPS.DAMP) continue;
                const anim = step === WET_STEPS.CRACKED_DRY ? "cracked-dry" : "wet";
                const strength = step === WET_STEPS.CRACKED_DRY ? (ambient <= 20 ? 2 : 1) : 2;
                const tex = this.tileAtlas.getSpriteTexture("changed-ground", this.biome, anim, changedGroundFrame(strength, (tx * 7 + ty * 13) & 3));
                if (!tex) continue;
                const s = new PIXI.Sprite({ texture: tex });
                s.anchor.set(0.5, 0.5);
                s.position.set((lx + 0.5 + (h - 0.5) * 0.16) * tileSize, (ly + 0.5 + ((h * 11) % 1 - 0.5) * 0.16) * tileSize);
                s.scale.set(scale * (0.95 + (h - 0.5) * 0.2));
                s.alpha = step === WET_STEPS.CRACKED_DRY ? 0.55 : 0.62;
                sprites.push(s);
            }
        }
        return wash || sprites.length > 0 || wetRoads.length > 0 || mudRects.length > 0
            ? { wash, sprites, wetRoads, mudRects }
            : null;
    }

    /** One of a few soft patches of worn ground in the colours of this climate (M105). */
    _wornPatchTexture({ x, y, snow }) {
        const variant = Math.abs(Math.floor(x * 0.37 + y * 0.53)) % 3;
        const key = `${this.biome}:${snow}:${variant}`;
        this._wornPatches ??= new Map();
        if (!this._wornPatches.has(key)) {
            const size = 72;
            const land = ROAD_CLIMATE_PALETTES[this.biome] || ROAD_CLIMATE_PALETTES.temperate;
            this._wornPatches.set(key, this._pixelsToTexture(paintWornPatch(snow ? [150, 156, 164] : land.dirtEdge, size, variant), size, size, "linear"));
        }
        return this._wornPatches.get(key);
    }

    /**
     * Render M23 tracks, footprints, hard dried ruts, and worn bare trail accents
     * into this chunk texture (below roads, craters, and trees).
     */
    _createTracksAndTrailsOverlay(rect, tileSize) {
        if (!this.ground) return null;
        const trackStore = this.ground.trackStore ?? null;
        if (this.ground.blockCount === 0 && (!trackStore || trackStore.pieceBlocks.size === 0)) {
            return null;
        }
        const overlayBiome = this.tileAtlas?.hasSprite?.("changed-ground", this.biome)
            ? this.biome
            : (this.tileAtlas?.hasSprite?.("changed-ground", "temperate") ? "temperate" : null);
        const hasTracksArt = Boolean(this.tileAtlas?.hasSharedSprite?.("ground-tracks"));
        const nowMs = this.sightFilter?.getNowMs?.() ?? 0;
        const sprites = [];
        const fallbackTracks = [];
        const scale = tileSize / 48;
        const mapW = this.grid.width;
        const mapH = this.grid.height;
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;

        // Sparse GT13 tile accents for hard dried ruts, bare trails, and trampled grass
        if (overlayBiome && typeof this.ground.getWorn === "function") {
            const minX = Math.max(0, rect.x0 - 1);
            const maxX = Math.min(mapW - 1, rect.x0 + rect.width);
            const minY = Math.max(0, rect.y0 - 1);
            const maxY = Math.min(mapH - 1, rect.y0 + rect.height);
            const sight = this.sightMemory;
            for (let ty = minY; ty <= maxY; ty++) {
                const ly = ty - rect.y0;
                for (let tx = minX; tx <= maxX; tx++) {
                    const t = this.grid.tiles[ty * mapW + tx];
                    if (t === TERRAIN.WATER || t === TERRAIN.CLIFF || t === TERRAIN.BRIDGE || t === TERRAIN.ROAD) continue;
                    const worn = sight
                        ? sight.getPerceivedWorn({ ground: this.ground }, tx, ty)
                        : this.ground.getWorn(tx, ty);
                    if (worn < 40) continue;
                    const h = tileHash(tx, ty);
                    const variant = (tx * 7 + ty * 13) & 3;
                    const crossing = trackStore?.getCrossing?.(ty * mapW + tx) || null;
                    const isHardRuts = Boolean(crossing && (crossing.flags & CROSSING_FLAGS.HARD_DRIED_RUTS));
                    let anim = null;
                    let strength = 1;
                    let alpha = 0.4;
                    if (isHardRuts) {
                        anim = "frozen-ruts";
                        strength = worn >= 110 ? 2 : 1;
                        alpha = 0.62;
                    } else if (worn >= TRAIL_WORN_MIN && h > 0.32) {
                        anim = "bare-trail";
                        strength = worn >= 180 ? 2 : 1;
                        alpha = 0.56;
                    } else if (worn >= 40 && worn < TRAIL_WORN_MIN && h > 0.65) {
                        anim = "trampled";
                        strength = worn >= 75 ? 1 : 0;
                        alpha = 0.36;
                    }
                    if (!anim) continue;
                    const tex = this.tileAtlas.getSpriteTexture("changed-ground", overlayBiome, anim, changedGroundFrame(strength, variant));
                    if (!tex) continue;
                    const s = new PIXI.Sprite({ texture: tex });
                    s.anchor.set(0.5, 0.5);
                    s.position.set((tx - rect.x0 + 0.5) * tileSize, (ly + 0.5) * tileSize);
                    s.scale.set(scale * 1.08);
                    s.alpha = alpha;
                    sprites.push(s);
                }
            }
        }

        // Half-tile directional vehicle track & footprint pieces (crossing chunk edges drawn into both)
        if (trackStore && trackStore.pieceBlocks.size > 0) {
            const gridAdapter = { width: mapW, height: mapH, tileSize };
            const pieces = trackStore.getPiecesForTileRect(gridAdapter, rect.x0, rect.y0, rect.width, rect.height, {
                marginPx: TRACK_MARGIN_PX * tileSize / 48,
                nowMs,
                sightMemory: this.sightMemory,
                skipKinds: SKIP_PIECE_KINDS
            });
            const { marks, patches } = planTracks(pieces);
            const reach = TRACK_REACH_PX * scale;
            const near = ({ x, y }) => x > originX - reach && x < originX + rect.width * tileSize + reach
                && y > originY - reach && y < originY + rect.height * tileSize + reach;
            for (const patch of patches) {
                const texture = near(patch) ? this._wornPatchTexture(patch) : null;
                if (!texture) continue;
                const s = new PIXI.Sprite({ texture });
                s.anchor.set(0.5, 0.5);
                s.position.set(patch.x - originX, patch.y - originY);
                s.scale.set(scale);
                s.alpha = patch.wear * 0.55;
                sprites.push(s);
            }
            for (const { piece: p, strength } of marks) {
                if (!near(p)) continue;
                const lx = p.x - originX;
                const ly = p.y - originY;
                const isFoot = p.kind === "footprints";
                const isGrass = p.surface === "grass";
                const trackSurface = p.surface === "snow" ? "snow" : ((p.surface === "sand" || isGrass) ? "sand" : "mud");
                const alphaBase = isGrass ? 0.24 : (trackSurface === "sand" ? 0.72 : (trackSurface === "snow" ? 0.85 : 0.68));
                const alpha = alphaBase * p.alphaFactor * strength;

                if (hasTracksArt) {
                    const anim = isFoot
                        ? `${trackSurface}-footprints-${p.density || "one"}`
                        : `${trackSurface}-${p.kind}-straight`;
                    const frame = Math.abs(Math.floor(p.x * 0.13 + p.y * 0.29)) & 3;
                    const tex = this.tileAtlas.getSharedSpriteTexture("ground-tracks", anim, frame);
                    if (tex) {
                        const s = new PIXI.Sprite({ texture: tex });
                        s.anchor.set(0.5, 0.5);
                        s.position.set(lx, ly);
                        s.rotation = p.direction;
                        if (isFoot) {
                            s.scale.set(scale, scale);
                        } else {
                            const refW = p.kind === "tank" ? 30 : (p.kind === "truck" ? 25 : 20);
                            const widthScale = Math.max(0.72, Math.min(1.35, (p.width || refW) / refW));
                            s.scale.set(scale, scale * widthScale);
                        }
                        if (isGrass) s.tint = 0xb8ae86;
                        s.alpha = alpha;
                        sprites.push(s);
                        continue;
                    }
                }
                fallbackTracks.push({
                    x: lx,
                    y: ly,
                    dir: p.direction,
                    width: p.width || 24,
                    isFoot,
                    surface: p.surface,
                    alpha
                });
            }
        }

        return sprites.length > 0 || fallbackTracks.length > 0
            ? { sprites, fallbackTracks }
            : null;
    }

    /**
     * Render shelled ground (`churned`, `crater-small-dry/wet`, `crater-large-dry/wet`)
     * and burnt/regrowing ground (`scorched`, `ash-regrowth`) using GT13 `changed-ground`
     * sprites with a 1-tile margin across chunk borders (M21).
     */
    _createBattleGroundOverlay(rect, tileSize) {
        if (!this.ground || this.ground.blockCount === 0) return null;
        const overlayBiome = this.tileAtlas?.hasSprite?.("changed-ground", this.biome)
            ? this.biome
            : (this.tileAtlas?.hasSprite?.("changed-ground", "temperate") ? "temperate" : null);
        const ws = this.ground?.tileMap?.wetState ?? this.grid?.wetState ?? null;
        const adapter = {
            width: this.grid.width,
            height: this.grid.height,
            terrain: this.grid.tiles,
            biome: this.biome,
            ground: this.ground,
            wetState: ws
        };
        const sprites = [];
        const fallbackBurns = [];
        const fallbackCraters = [];
        const fallbackCrystals = [];
        const scale = tileSize / 48;
        const mapW = this.grid.width;
        const mapH = this.grid.height;
        const minX = Math.max(0, rect.x0 - 1);
        const maxX = Math.min(mapW - 1, rect.x0 + rect.width);
        const minY = Math.max(0, rect.y0 - 1);
        const maxY = Math.min(mapH - 1, rect.y0 + rect.height);

        const isCraterPeak = (tx, ty, shelled, radius) => {
            const selfIdx = ty * mapW + tx;
            const selfLarge = shelled >= SHELL_CRATER_LARGE_MIN;
            for (let dy = -radius; dy <= radius; dy++) {
                const ny = ty + dy;
                if (ny < 0 || ny >= mapH) continue;
                for (let dx = -radius; dx <= radius; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const nx = tx + dx;
                    if (nx < 0 || nx >= mapW) continue;
                    const ns = this.ground.getShelled(nx, ny);
                    if (!selfLarge && ns >= SHELL_CRATER_LARGE_MIN && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
                        return false;
                    }
                    if (ns > shelled) return false;
                    if (ns === shelled && (ny * mapW + nx) < selfIdx) return false;
                }
            }
            return true;
        };

        for (let ty = minY; ty <= maxY; ty++) {
            const ly = ty - rect.y0;
            for (let tx = minX; tx <= maxX; tx++) {
                const t = this.grid.tiles[ty * mapW + tx];
                if (t === TERRAIN.WATER || t === TERRAIN.CLIFF || t === TERRAIN.BRIDGE) continue;
                const burnt = this.ground.getBurnt(tx, ty);
                const shelled = this.ground.getShelled(tx, ty);
                const crystal = this.ground.getCrystal(tx, ty);
                if (burnt === 0 && shelled === 0 && crystal === 0) continue;

                const lx = tx - rect.x0;
                const h = tileHash(tx, ty);
                const jx = (lx + 0.5 + (h - 0.5) * 0.24) * tileSize;
                const jy = (ly + 0.5 + ((h * 11) % 1 - 0.5) * 0.24) * tileSize;
                const variant = (tx * 7 + ty * 13) & 3;
                const isLarge = shelled >= SHELL_CRATER_LARGE_MIN;
                const isSmall = !isLarge && shelled >= SHELL_CRATER_SMALL_MIN;
                const peakCrater = (isLarge || isSmall) && isCraterPeak(tx, ty, shelled, isLarge ? 2 : 1);

                // Sparse crystal-blight vein accents layered over continuous groundBorderSurface tint (M22)
                if (crystal > 0 && !peakCrater && (crystal < CRYSTAL_FAINT_VEINS_MIN ? h > 0.78 : h > 0.68)) {
                    const strength = crystal >= CRYSTAL_DEEP_VEINS_MIN ? 2 : (crystal >= CRYSTAL_FAINT_VEINS_MIN ? 1 : 0);
                    const alpha = crystal >= CRYSTAL_DEEP_VEINS_MIN
                        ? 0.38
                        : (crystal >= CRYSTAL_FAINT_VEINS_MIN ? 0.28 : 0.16 + (crystal / CRYSTAL_FAINT_VEINS_MIN) * 0.10);
                    if (overlayBiome) {
                        const tex = this.tileAtlas.getSpriteTexture("changed-ground", overlayBiome, "crystal-blight", changedGroundFrame(strength, variant));
                        if (tex) {
                            const s = new PIXI.Sprite({ texture: tex });
                            s.anchor.set(0.5, 0.5);
                            s.position.set(jx, jy);
                            s.scale.set(scale * (0.96 + h * 0.22));
                            s.alpha = alpha;
                            sprites.push(s);
                        }
                    } else {
                        fallbackCrystals.push({
                            x: jx,
                            y: jy,
                            r: tileSize * (0.34 + 0.18 * (crystal / 255)),
                            color: crystal >= CRYSTAL_FAINT_VEINS_MIN ? 0x38bdf8 : 0x6b7280,
                            alpha: alpha * 0.65
                        });
                    }
                }

                // Continuous organic char/ash/regrowth is drawn by groundBorderSurface.js; keep sprite decals sparse.
                if (burnt > 0 && !peakCrater && h > 0.66) {
                    const isChar = burnt >= BURN_BLACK_CHAR_MIN;
                    const isAsh = !isChar && burnt >= BURN_GREY_ASH_MIN;
                    const anim = isChar ? "scorched" : "ash-regrowth";
                    const strength = isChar
                        ? (burnt >= 220 ? 2 : (burnt >= 185 ? 1 : 0))
                        : (isAsh ? (burnt >= 125 ? 2 : 1) : (burnt >= 45 ? 1 : 0));
                    const alpha = isChar
                        ? Math.min(0.62, 0.34 + ((burnt - BURN_BLACK_CHAR_MIN) / 95) * 0.28)
                        : (isAsh ? 0.38 : 0.14 + (burnt / BURN_GREY_ASH_MIN) * 0.20);
                    if (overlayBiome) {
                        const tex = this.tileAtlas.getSpriteTexture("changed-ground", overlayBiome, anim, changedGroundFrame(strength, variant));
                        if (tex) {
                            const s = new PIXI.Sprite({ texture: tex });
                            s.anchor.set(0.5, 0.5);
                            s.position.set(jx, jy);
                            s.scale.set(scale * (0.95 + h * 0.23));
                            s.alpha = alpha;
                            sprites.push(s);
                        }
                    } else {
                        fallbackBurns.push({
                            x: jx,
                            y: jy,
                            r: tileSize * (isChar ? 0.54 : 0.48),
                            color: isChar ? 0x1a1714 : 0x56524b,
                            alpha: alpha * 0.72
                        });
                    }
                }

                if (shelled > 0) {
                    if (peakCrater) {
                        const wet = isCraterWaterFilled(adapter, tx, ty);
                        const anim = isLarge
                            ? (wet ? "crater-large-wet" : "crater-large-dry")
                            : (wet ? "crater-small-wet" : "crater-small-dry");
                        const strength = isLarge
                            ? (shelled >= 225 ? 2 : (shelled >= 195 ? 1 : 0))
                            : (shelled >= 140 ? 2 : (shelled >= 110 ? 1 : 0));
                        const alpha = isLarge ? 0.98 : 0.90;
                        if (overlayBiome) {
                            const tex = this.tileAtlas.getSpriteTexture("changed-ground", overlayBiome, anim, changedGroundFrame(strength, variant));
                            if (tex) {
                                const s = new PIXI.Sprite({ texture: tex });
                                s.anchor.set(0.5, 0.5);
                                s.position.set(jx, jy);
                                s.scale.set(scale * (isLarge ? 1.24 : 0.96) * (0.94 + h * 0.14));
                                s.alpha = alpha;
                                sprites.push(s);
                            }
                        } else {
                            fallbackCraters.push({ x: jx, y: jy, r: tileSize * (isLarge ? 0.44 : 0.30), wet });
                        }
                    } else if (h > 0.66) {
                        const strength = shelled >= 52 ? 2 : (shelled >= 26 ? 1 : 0);
                        const alpha = 0.28 + Math.min(1, shelled / SHELL_CRATER_SMALL_MIN) * 0.30;
                        if (overlayBiome) {
                            const tex = this.tileAtlas.getSpriteTexture("changed-ground", overlayBiome, "churned", changedGroundFrame(strength, variant));
                            if (tex) {
                                const s = new PIXI.Sprite({ texture: tex });
                                s.anchor.set(0.5, 0.5);
                                s.position.set(jx, jy);
                                s.scale.set(scale * (0.95 + h * 0.23));
                                s.alpha = alpha;
                                sprites.push(s);
                            }
                        } else {
                            fallbackCraters.push({ x: jx, y: jy, r: tileSize * 0.24, wet: false, churn: true });
                        }
                    }
                }
            }
        }

        return sprites.length > 0 || fallbackBurns.length > 0 || fallbackCraters.length > 0 || fallbackCrystals.length > 0
            ? { sprites, fallbackBurns, fallbackCraters, fallbackCrystals }
            : null;
    }

    /** Draw one chunk into its cached RenderTexture, all at once. */
    _buildChunk(cx, cy, options = {}) {
        if (this._painting?.key === this._chunkKey(cx, cy)) this._dropPainting();
        const steps = this._paintChunk(cx, cy, options);
        let step = steps.next();
        while (!step.done) step = steps.next();
        return step.value;
    }

    /**
     * Draw one chunk in small steps: each `yield` is a place where the rest may wait for the next picture.
     * With a `job` the chunk is drawn into a picture of its own, and what was on the screen stays until that one is
     * finished (P08).
     */
    *_paintChunk(cx, cy, { deferStaticOverlays = false, prewarmedStaticCache = null, asyncRequest = false, job = null } = {}) {
        const rect = getChunkTileRect(cx, cy, this.grid.width, this.grid.height, this.chunkTiles);
        const tileSize = this.grid.tileSize;
        const pxW = Math.max(1, rect.width * tileSize);
        const pxH = Math.max(1, rect.height * tileSize);
        const key = this._chunkKey(cx, cy);
        const palette = BIOME_PALETTES[this.biome] || BIOME_PALETTES.temperate;

        const g = job ? job.scratch : this.scratch;
        g.clear();

        const tiles = this.grid.tiles;
        const mapW = this.grid.width;

        const atlasSprites = [];
        const waterCutouts = [];
        const cliffSprites = [];
        const drawnOver = [];
        const has3dCliffs = this.tileAtlas?.hasSprite?.("n-cliffs", this.biome);
        const cliffMeta = has3dCliffs ? this.tileAtlas.getSpriteMeta("n-cliffs", this.biome) : null;
        const cliffPieceBiome = this._resolvePieceBiome("n-cliff-pieces");
        const pitPieceBiome = this._resolvePieceBiome("n-pit-pieces");
        const pieceLayout = (cliffPieceBiome || pitPieceBiome) ? this._ensureCliffPieceLayout() : null;
        const liftPx = currentGroundLiftSettings().liftPxPerLevel * (tileSize / 48);
        const mapH = this.grid.height;
        const flags = this.grid.flags;
        const plateaus = this.grid.plateaus;
        const rampDirections = this.grid.rampDirections;
        const cliffVariants = this.grid.cliffVariants;
        const isSolidAt = (nx, ny) => {
            const ni = ny * mapW + nx;
            return tiles[ni] === TERRAIN.CLIFF
                || (flags ? (flags[ni] & TILE_FLAGS.RAMP) !== 0 : false)
                || (plateaus ? plateaus[ni] === 1 : false);
        };
        const isRampAt = (nx, ny) => Boolean(flags && (flags[ny * mapW + nx] & TILE_FLAGS.RAMP) !== 0);
        const hasAdjCliff = (nx, ny) => (
            (ny > 0 && tiles[(ny - 1) * mapW + nx] === TERRAIN.CLIFF)
            || (ny + 1 < mapH && tiles[(ny + 1) * mapW + nx] === TERRAIN.CLIFF)
            || (nx > 0 && tiles[ny * mapW + (nx - 1)] === TERRAIN.CLIFF)
            || (nx + 1 < mapW && tiles[ny * mapW + (nx + 1)] === TERRAIN.CLIFF)
        );
        const placeCliffSprite = (animName, tx, ty, lx, ly) => {
            let resolved = animName;
            if (this.tileAtlas.frameCount(this.biome, resolved, "n-cliffs") === 0) {
                resolved = "south";
            }
            const versions = this.tileAtlas.frameCount(this.biome, resolved, "n-cliffs");
            const frame = versions > 0 ? Math.floor(tileRandom(tx, ty, 91) * versions) : 0;
            const cliffTex = this.tileAtlas.getSpriteTexture("n-cliffs", this.biome, resolved, frame);
            if (!cliffTex) return;
            const s = new PIXI.Sprite({ texture: cliffTex });
            if (cliffMeta && cliffMeta.anchor[0] === 0.5) {
                s.anchor.set(0.5, 0.5);
                s.position.set((lx + 0.5) * tileSize, (ly + 0.5) * tileSize);
                const scale = tileSize / 48;
                s.setSize(cliffMeta.size[0] * scale, cliffMeta.size[1] * scale);
            } else {
                s.position.set(lx * tileSize, ly * tileSize);
                s.setSize(tileSize, tileSize);
            }
            cliffSprites.push(s);
            return s;
        };
        const stepShadows = [];
        const placeStepRock = (name, fade, tx, ty, lx, ly) => {
            const rock = placeCliffSprite(name, tx, ty, lx, ly);
            if (!rock) return;
            const parts = fade ? fadeOut(cliffSprites.pop(), fade) : [rock];
            if (fade) cliffSprites.push(...parts);
            const way = rimShadowWay(name);
            if (!way) return;
            // A shadow that falls right and down leaves a gap beside a bend whose shadow falls only down (or right):
            // there it starts where the bend ends
            const beside = (x, y, axis) => way[0] && way[1] && heightRocksAt(stepHeights, x, y).some((r) => rimShadowWay(r.name)?.[axis] === 0);
            const fromX = beside(tx - 1, ty, 0) ? 1 : 0;
            const fromY = beside(tx, ty - 1, 1) ? 1 : 0;
            for (const [share, alpha] of STEP_SHADOW) {
                const off = (share * cliffShadowPx() * tileSize) / 48;
                for (const part of parts) {
                    const shadow = new PIXI.Sprite({ texture: part.texture, anchor: part.anchor });
                    shadow.position.set(
                        part.x + way[0] * off - fromX * off * (1 - part.anchor.x),
                        part.y + way[1] * off - fromY * off * (1 - part.anchor.y)
                    );
                    shadow.setSize(part.width + fromX * off, part.height + fromY * off);
                    shadow.tint = 0x000000;
                    shadow.alpha = alpha * part.alpha;
                    stepShadows.push(shadow);
                }
            }
        };

        for (let ly = 0; ly < rect.height; ly++) {
            if (ly > 0 && ly % 4 === 0) yield;
            const ty = rect.y0 + ly;
            const py = ly * tileSize;
            const rowBase = ty * mapW;

            for (let lx = 0; lx < rect.width; lx++) {
                const tx = rect.x0 + lx;
                const px = lx * tileSize;
                const idx = rowBase + tx;
                const t = tiles[idx];
                const isCliffRamp = Boolean(flags && (flags[idx] & TILE_FLAGS.RAMP) !== 0
                    && (hasAdjCliff(tx, ty) || (rampDirections && rampDirections.has(idx))));

                // Rock at the sea stands on the shore: whole tiles of plain ground there made square steps in the water (M96)
                const isRock = (t === TERRAIN.CLIFF || isCliffRamp) && has3dCliffs;
                const shoreBelow = isRock && this._isBesideWater(tx, ty);
                if (isRock && !shoreBelow) {
                    const versions = this.tileAtlas.frameCount(this.biome, "ground");
                    const seed = this.grid.seed ?? 0;
                    const groundTex = this.tileAtlas.getTexture(this.biome, "ground", plainVersion(tx, ty, Math.max(1, versions), seed));
                    if (groundTex) {
                        const groundSprite = new PIXI.Sprite({ texture: groundTex });
                        groundSprite.position.set(px, py);
                        groundSprite.setSize(tileSize);
                        atlasSprites.push(groundSprite);
                        continue;
                    }
                }

                const tileEntry = this._resolveTileEntry(tx, ty, { underRock: shoreBelow });
                if (tileEntry) {
                    if (tileEntry.sprite) {
                        tileEntry.sprite.position.set(px, py);
                        tileEntry.sprite.setSize(tileSize);
                        atlasSprites.push(tileEntry.sprite);
                    }
                    if (tileEntry.waterCutout) {
                        waterCutouts.push({ ...tileEntry.waterCutout, px, py });
                    }
                    if (DRAWN_OVER.has(t)) drawnOver.push({ t, px, py, idx, h: tileHash(tx, ty) });
                    continue;
                }

                const entry = palette[t] || palette[TERRAIN.GROUND];
                const h = tileHash(tx, ty);
                if (t === TERRAIN.WATER && this.waterAnimated) {
                    // Leave transparent water hole so animated WaterSurface shows through (M29)
                    continue;
                }
                const fill = blendColor(entry.base, entry.alt, h);

                g.rect(px, py, tileSize, tileSize).fill(fill);

                if (t === TERRAIN.WATER) {
                    // Subtle horizontal water ripple highlights
                    if (h > 0.35) {
                        g.rect(px + Math.floor(h * 12), py + Math.floor(tileSize * (0.25 + (h % 0.5))), Math.floor(tileSize * 0.45), 2).fill({ color: entry.accent, alpha: 0.25 });
                    }
                } else if (t === TERRAIN.SHORE) {
                    g.rect(px + 2, py + 2, tileSize - 4, 4).fill({ color: entry.accent, alpha: 0.35 });
                } else if (t === TERRAIN.ROAD) {
                    g.rect(px + Math.floor(tileSize * 0.46), py + 6, Math.max(2, Math.floor(tileSize * 0.08)), tileSize - 12).fill({ color: entry.accent, alpha: 0.4 });
                } else if (t === TERRAIN.CLIFF) {
                    // Raised bevel top + dark bottom shadow
                    g.rect(px, py, tileSize, Math.floor(tileSize * 0.26)).fill({ color: entry.accent, alpha: 0.55 });
                    g.rect(px, py + Math.floor(tileSize * 0.78), tileSize, Math.ceil(tileSize * 0.22)).fill({ color: 0x141418, alpha: 0.35 });
                } else if (DRAWN_OVER.has(t)) {
                    this._drawOverTile(g, entry, t, px, py, idx, h);
                } else if (h > 0.72) {
                    // Subtle surface fleck for natural classic-RTS ground texture
                    g.rect(px + Math.floor(h * (tileSize - 8)), py + Math.floor(((h * 13) % 1) * (tileSize - 8)), 6, 3).fill({ color: entry.accent, alpha: 0.18 });
                }
            }
        }

        yield;
        const stepHeights = this._heightMap();
        if (cliffPieceBiome && pieceLayout) {
            const pScale = tileSize / 48;
            const pSize = PIECE_PX * pScale;
            const margin = 3;
            const gathered = pieceLayout.placements.filter((p) => (
                !p.isPit
                && p.anchorVx >= rect.x0 - margin && p.anchorVx <= rect.x0 + rect.width + margin
                && p.anchorVy >= rect.y0 - margin && p.anchorVy <= rect.y0 + rect.height + margin
            ));
            gathered.sort((a, b) => (a.baseLevel - b.baseLevel) || (a.anchorVy - b.anchorVy) || (a.anchorVx - b.anchorVx));
            for (const p of gathered) {
                const tex = this.tileAtlas.getSpriteTexture("n-cliff-pieces", cliffPieceBiome, p.animation, p.version);
                if (!tex) continue;
                const stampOne = (pieceTex, drawX, drawY, casts) => {
                    const s = createCliffPieceSprite(pieceTex, drawX, drawY, pSize, pSize, p.cropBox || null);
                    if (!s) return;
                    cliffSprites.push(s);
                    if (casts) {
                        for (const [share, alpha] of STEP_SHADOW) {
                            const off = (share * cliffShadowPx() * tileSize) / 48;
                            const sh = createCliffPieceSprite(pieceTex, drawX + off, drawY + off, pSize, pSize, p.cropBox || null);
                            if (!sh) continue;
                            sh.tint = 0x000000;
                            sh.alpha = alpha;
                            stepShadows.push(sh);
                        }
                    }
                };
                if (!p.isPit && p.kind === "terrace" && liftPx > 0) {
                    const side = p.baseName.replace("terrace-", "");
                    const texLow = this.tileAtlas.getSpriteTexture("n-cliff-pieces", cliffPieceBiome, `${side}-4`, p.version);
                    const texHigh = this.tileAtlas.getSpriteTexture("n-cliff-pieces", cliffPieceBiome, `${side}-4`, (p.version + 1) % 3) || texLow;
                    if (texLow) {
                        const casts = side !== "north" && side !== "west";
                        const pairs = side === "south"
                            ? [[p.anchorVx, p.anchorVy + 1, Math.max(0, p.level - 2)], [p.anchorVx, p.anchorVy, Math.max(0, p.level - 1)]]
                            : side === "north"
                                ? [[p.anchorVx, p.anchorVy, Math.max(0, p.level - 1)], [p.anchorVx, p.anchorVy + 1, Math.max(0, p.level)]]
                                : side === "west"
                                    ? [[p.anchorVx, p.anchorVy, Math.max(0, p.level - 1)], [p.anchorVx + 1, p.anchorVy, Math.max(0, p.level)]]
                                    : [[p.anchorVx + 1, p.anchorVy, Math.max(0, p.level - 2)], [p.anchorVx, p.anchorVy, Math.max(0, p.level - 1)]];
                        stampOne(texLow, (pairs[0][0] - rect.x0) * tileSize, (pairs[0][1] - rect.y0) * tileSize - pairs[0][2] * liftPx, casts);
                        stampOne(texHigh, (pairs[1][0] - rect.x0) * tileSize, (pairs[1][1] - rect.y0) * tileSize - pairs[1][2] * liftPx, casts);
                        continue;
                    }
                }
                const px = (p.anchorVx - rect.x0) * tileSize;
                const py = (p.anchorVy - rect.y0) * tileSize - p.liftLevels * liftPx;
                const castsDownRight = !p.animation.startsWith("north-") && !p.animation.startsWith("west-") && p.animation !== "terrace-north";
                stampOne(tex, px, py, castsDownRight);
            }
            if (has3dCliffs) {
                for (let ly = -1; ly <= rect.height; ly++) {
                    const ty = rect.y0 + ly;
                    if (ty < 0 || ty >= mapH) continue;
                    for (let lx = -1; lx <= rect.width; lx++) {
                        const tx = rect.x0 + lx;
                        if (tx < 0 || tx >= mapW) continue;
                        const idx = ty * mapW + tx;
                        const isFallback = pieceLayout.fallbackTiles.has(idx);
                        const isLegacySingle = pieceLayout.legacySingleTiles.has(idx);
                        if (!isFallback && !isLegacySingle) continue;
                        if (isLegacySingle) {
                            const animName = resolveCliff8Animation(
                                isSolidAt, isRampAt, tx, ty, mapW, mapH,
                                cliffVariants ? cliffVariants.get(idx) : null,
                                rampDirections ? rampDirections.get(idx) : null
                            );
                            if (animName) placeCliffSprite(animName, tx, ty, lx, ly);
                        } else if (stepHeights) {
                            for (const { name, fade } of heightRocksAt(stepHeights, tx, ty)) placeStepRock(name, fade, tx, ty, lx, ly);
                        }
                    }
                }
            }
        } else if (has3dCliffs) {
            for (let ly = -1; ly <= rect.height; ly++) {
                const ty = rect.y0 + ly;
                if (ty < 0 || ty >= mapH) continue;
                for (let lx = -1; lx <= rect.width; lx++) {
                    const tx = rect.x0 + lx;
                    if (tx < 0 || tx >= mapW) continue;
                    const idx = ty * mapW + tx;
                    const isCliff = tiles[idx] === TERRAIN.CLIFF;
                    const isCliffRamp = Boolean(flags && (flags[idx] & TILE_FLAGS.RAMP) !== 0
                        && (hasAdjCliff(tx, ty) || (rampDirections && rampDirections.has(idx))));
                    if (!isCliff && !isCliffRamp) {
                        // The edge of a plateau, which is only a step in height (M100)
                        if (stepHeights) for (const { name, fade } of heightRocksAt(stepHeights, tx, ty)) placeStepRock(name, fade, tx, ty, lx, ly);
                        continue;
                    }
                    const animName = resolveCliff8Animation(
                        isSolidAt, isRampAt, tx, ty, mapW, mapH,
                        cliffVariants ? cliffVariants.get(idx) : null,
                        rampDirections ? rampDirections.get(idx) : null
                    );
                    if (animName) placeCliffSprite(animName, tx, ty, lx, ly);
                }
            }
        }

        let entry = this.chunks.get(key);
        let adoptedCache = prewarmedStaticCache;
        if (!entry && !adoptedCache && this._prewarmedStaticByKey.has(key)) {
            adoptedCache = this._prewarmedStaticByKey.get(key);
            this._prewarmedStaticByKey.delete(key);
        }
        if (!entry && !adoptedCache && this._pendingPrefetch?.key === key) {
            adoptedCache = this._pendingPrefetch.staticCache;
            this._pendingPrefetch = null;
        }
        if (this.structuralDirtyChunks.has(key)) {
            if (entry) this._clearEntryStaticCache(entry);
            if (adoptedCache && adoptedCache !== prewarmedStaticCache) {
                this._clearStaticCacheObject(adoptedCache);
                adoptedCache = null;
            }
            this.structuralDirtyChunks.delete(key);
        }
        let target = null;
        if (job) {
            job.staticCache = entry?.staticCache || adoptedCache || {};
            target = job.texture = this._takeSpareTexture(pxW, pxH);
        } else if (!entry) {
            entry = this._addChunk(cx, cy, rect, PIXI.RenderTexture.create({ width: pxW, height: pxH, resolution: 1 }), adoptedCache);
        } else if (entry.texture.width !== pxW || entry.texture.height !== pxH) {
            this._clearEntryStaticCache(entry);
            entry.texture.resize(pxW, pxH);
            entry.sprite.x = rect.x0 * tileSize;
            entry.sprite.y = rect.y0 * tileSize;
            entry.staticCache = adoptedCache || {};
        } else if (!entry.staticCache) {
            entry.staticCache = adoptedCache || {};
        }
        target ??= entry.texture;
        const staticCache = job ? job.staticCache : entry.staticCache;
        let deferredStatic = false;
        if (entry) {
            entry.lastUsed = this.frameSeq;
            entry.lastRebuiltFrame = this.frameSeq;
        }
        // What changes from here on asks for another repaint
        if (job) this.dirtyChunks.delete(key);

        this.renderer.render({ container: g, target, clear: true });
        yield;
        if (!staticCache.roadChecked) {
            if (deferStaticOverlays) {
                deferredStatic = true;
            } else {
                const roadTex = this._createRoadTextures(rect);
                staticCache.roadGroundTex = roadTex?.groundTex ?? null;
                staticCache.roadBridgeTex = roadTex?.bridgeTex ?? null;
                staticCache.roadChecked = true;
            }
        }
        yield* this._staticTextureSteps(staticCache);
        let plants = [];
        if (atlasSprites.length > 0 || waterCutouts.length > 0) {
            if (deferStaticOverlays && !staticCache.borderChecked) {
                deferredStatic = true;
            }
            const borderSurface = yield* this._groundBorderSurfaceSteps(rect, staticCache, deferStaticOverlays);
            const batch = borderSurface
                ? [...atlasSprites, borderSurface.sprite, ...this._createPatches(rect, pxW, pxH)]
                : [...atlasSprites, ...this._createPatches(rect, pxW, pxH)];
            this._stamp(target, batch);
            yield;
            if (borderSurface?.ownsTexture) borderSurface.texture.destroy(true);
        }
        const wetOverlay = this._createWetGroundOverlay(rect, tileSize);
        yield;
        if (wetOverlay) {
            if (wetOverlay.wash) {
                g.clear();
                g.rect(0, 0, pxW, pxH).fill(wetOverlay.wash);
                this.renderer.render({ container: g, target, clear: false });
                yield;
            }
            if (wetOverlay.mudRects.length > 0) {
                g.clear();
                for (const { px, py, alpha } of wetOverlay.mudRects) {
                    g.circle(px + tileSize * 0.5, py + tileSize * 0.5, tileSize * 0.68).fill({ color: 0x322518, alpha });
                }
                this.renderer.render({ container: g, target, clear: false });
                yield;
            }
            if (wetOverlay.sprites.length > 0) {
                this._stamp(target, wetOverlay.sprites);
                yield;
            }
            if (wetOverlay.wetRoads.length > 0) {
                g.clear();
                for (const { px, py } of wetOverlay.wetRoads) {
                    g.rect(px, py, tileSize, tileSize).fill({ color: 0x0e1820, alpha: 0.22 });
                }
                this.renderer.render({ container: g, target, clear: false });
                yield;
            }
        }
        const tracksOverlay = this._createTracksAndTrailsOverlay(rect, tileSize);
        yield;
        if (tracksOverlay) {
            if (tracksOverlay.fallbackTracks.length > 0) {
                g.clear();
                for (const tr of tracksOverlay.fallbackTracks) {
                    const color = tr.surface === "snow" ? 0x64788c : (tr.surface === "sand" ? 0x765e40 : (tr.surface === "grass" ? 0x4f5232 : 0x302216));
                    const cos = Math.cos(tr.dir);
                    const sin = Math.sin(tr.dir);
                    if (tr.isFoot) {
                        g.circle(tr.x - sin * 4, tr.y + cos * 4, 2.2).fill({ color, alpha: tr.alpha });
                        g.circle(tr.x + cos * 6 + sin * 4, tr.y + sin * 6 - cos * 4, 2.2).fill({ color, alpha: tr.alpha });
                    } else {
                        const sep = Math.max(5, Math.min(18, tr.width * 0.34));
                        const halfL = tileSize * 0.34;
                        for (const sign of [-1, 1]) {
                            const ox = -sin * sep * sign;
                            const oy = cos * sep * sign;
                            g.moveTo(tr.x + ox - cos * halfL, tr.y + oy - sin * halfL)
                                .lineTo(tr.x + ox + cos * halfL, tr.y + oy + sin * halfL)
                                .stroke({ width: 3, color, alpha: tr.alpha });
                        }
                    }
                }
                this.renderer.render({ container: g, target, clear: false });
                yield;
            }
            if (tracksOverlay.sprites.length > 0) {
                this._stamp(target, tracksOverlay.sprites);
                yield;
            }
        }
        if (staticCache.roadGroundTex) {
            this._stamp(target, [new PIXI.Sprite({ texture: staticCache.roadGroundTex })]);
            yield;
        }
        const battleOverlay = this._createBattleGroundOverlay(rect, tileSize);
        yield;
        if (battleOverlay) {
            if (battleOverlay.fallbackBurns.length > 0 || battleOverlay.fallbackCraters.length > 0 || battleOverlay.fallbackCrystals.length > 0) {
                g.clear();
                for (const cr of battleOverlay.fallbackCrystals) {
                    g.circle(cr.x, cr.y, cr.r).fill({ color: cr.color, alpha: cr.alpha });
                }
                for (const b of battleOverlay.fallbackBurns) {
                    g.circle(b.x, b.y, b.r).fill({ color: b.color, alpha: b.alpha });
                }
                for (const c of battleOverlay.fallbackCraters) {
                    if (c.churn) {
                        g.circle(c.x, c.y, c.r).fill({ color: 0x3b3126, alpha: 0.48 });
                    } else {
                        g.circle(c.x, c.y, c.r * 1.18).fill({ color: 0x4b4034, alpha: 0.65 });
                        g.circle(c.x, c.y, c.r * 0.85).fill({ color: c.wet ? 0x203542 : 0x25201b, alpha: 0.9 });
                    }
                }
                this.renderer.render({ container: g, target, clear: false });
                yield;
            }
            if (battleOverlay.sprites.length > 0) {
                this._stamp(target, battleOverlay.sprites);
                yield;
            }
        }
        if (atlasSprites.length > 0 || waterCutouts.length > 0) {
            if (waterCutouts.length > 0) {
                const maxVersions = waterCutouts.reduce((m, c) => Math.max(m, c.versions || 1), 1);
                const cutouts = getWaterCutoutTextures(maxVersions);
                if (cutouts) {
                    const eraseSprites = [];
                    for (const c of waterCutouts) {
                        const tex = c.kind === "solid"
                            ? cutouts.solid
                            : c.kind === "bank" ? cutouts.banks.get(c.mask)
                            : cutouts.shoreFrames[c.frame % cutouts.shoreFrames.length];
                        if (!tex) continue;
                        const s = new PIXI.Sprite({ texture: tex });
                        s.blendMode = "erase";
                        s.position.set(c.px, c.py);
                        s.setSize(tileSize, tileSize);
                        eraseSprites.push(s);
                    }
                    this._stamp(target, eraseSprites);
                    yield;
                }
            }
        }
        if (this._drawBolideCratersOverlay(g, rect, tileSize)) {
            this.renderer.render({ container: g, target, clear: false });
            yield;
        }
        if (atlasSprites.length > 0 || waterCutouts.length > 0) {
            if (stepShadows.length > 0) { this._stamp(target, stepShadows); yield; }
            if (cliffSprites.length > 0) { this._stamp(target, cliffSprites); yield; }
            plants = yield* this._plantSteps(rect);
        }
        if (staticCache.roadBridgeTex) {
            this._stamp(target, [new PIXI.Sprite({ texture: staticCache.roadBridgeTex })]);
            yield;
        }
        if (drawnOver.length > 0) {
            g.clear();
            const hasTrees = this.tileAtlas.hasPlants("n-trees", this.biome);
            for (const { t, px, py, idx, h } of drawnOver) {
                if (t === TERRAIN.TREES && hasTrees) continue;
                if (t === TERRAIN.BRIDGE && staticCache.roadBridgeTex) continue;
                const entry = palette[t];
                if (t === TERRAIN.BRIDGE) g.rect(px, py, tileSize, tileSize).fill(blendColor(entry.base, entry.alt, h));
                this._drawOverTile(g, entry, t, px, py, idx, h);
            }
            this.renderer.render({ container: g, target, clear: false });
            yield;
        }
        this._stamp(target, plants);
        yield;
        if (this.grid.stripMines && this.grid.stripMines.length > 0) {
            if (this.tileAtlas?.hasSprite?.("n-quarry", this.biome)) {
                const { baseSprites, seamSprites } = this._createStripMineSprites(rect, { splitSeams: true });
                if (baseSprites.length > 0) { this._stamp(target, baseSprites); yield; }
                if (!staticCache.stripMineChecked) {
                    if (deferStaticOverlays) {
                        deferredStatic = true;
                    } else {
                        staticCache.stripMineSurfaceTex = this._createStripMineSurfaceTexture(rect);
                        staticCache.stripMineChecked = true;
                    }
                }
                if (staticCache.stripMineSurfaceTex) {
                    const surface = new PIXI.Sprite({ texture: staticCache.stripMineSurfaceTex });
                    surface.setSize(pxW, pxH);
                    this._stamp(target, [surface]);
                    yield;
                }
                if (seamSprites.length > 0) { this._stamp(target, seamSprites); yield; }
            } else {
                this._drawStripMinesOverlay(g, rect, tileSize);
                this.renderer.render({ container: g, target, clear: false });
                yield;
            }
        }
        if (this._drawHeightShading(g, rect, tileSize)) {
            this.renderer.render({ container: g, target, clear: false });
            yield;
        }
        if (this._drawMapFeaturesOverlay(g, rect, tileSize)) {
            this.renderer.render({ container: g, target, clear: false });
            yield;
        }
        if (this.debugGround && this.ground && drawGroundDebugChunk(g, this.ground, rect, tileSize)) {
            this.renderer.render({ container: g, target, clear: false });
            yield;
        }
        if (this.mistOpacity > 0) {
            const mistSprite = this._createMistSprite(rect, tileSize);
            if (mistSprite) {
                this._stamp(target, [mistSprite.sprite]);
                yield;
                mistSprite.texture.destroy(true);
            }
        }
        if (job) {
            if (!entry) {
                entry = this._addChunk(cx, cy, rect, target, staticCache);
            } else {
                this._keepSpareTexture(entry.texture);
                entry.texture = target;
                entry.sprite.texture = target;
                entry.staticCache = staticCache;
                entry.lastRebuiltFrame = this.frameSeq;
            }
            entry.staticDeferred = entry.rough = deferredStatic;
            entry.staticPending = false;
            if (deferredStatic) this.dirtyChunks.add(key);
            job.texture = null;
            job.staticCache = null;
            this.stats.rebuilds++;
            return entry;
        }
        entry.staticDeferred = entry.rough = deferredStatic;
        if (deferredStatic && !asyncRequest) {
            this.dirtyChunks.add(key);
        } else {
            this.dirtyChunks.delete(key);
        }
        if (asyncRequest && deferredStatic && this.surfacePool?.isAvailable) {
            const hasMines = Boolean(this.grid.stripMines?.length > 0 && this.tileAtlas?.hasSprite?.("n-quarry", this.biome));
            entry.staticPending = true;
            this.surfacePool.requestChunk({
                key,
                rect,
                biome: this.biome,
                tileSize,
                needBorder: Boolean(!staticCache.borderChecked && (atlasSprites.length > 0 || waterCutouts.length > 0)),
                needRoad: !staticCache.roadChecked,
                needStripMine: Boolean(hasMines && !staticCache.stripMineChecked),
                priority: 1
            });
        } else if (!deferredStatic) {
            entry.staticPending = false;
        }
        this.stats.rebuilds++;
        this.stats.cachedChunks = this.chunks.size;
        if (this.chunks.size > this.stats.peakCachedChunks) {
            this.stats.peakCachedChunks = this.chunks.size;
        }
        return entry;
    }

    _addChunk(cx, cy, rect, texture, staticCache) {
        const key = this._chunkKey(cx, cy);
        const sprite = new PIXI.Sprite({ texture, roundPixels: true }); // no seams between chunks
        sprite.tint = this.tint;
        sprite.x = rect.x0 * this.grid.tileSize;
        sprite.y = rect.y0 * this.grid.tileSize;
        this.groundLayer.addChild(sprite);
        const entry = { key, cx, cy, texture, sprite, lastUsed: this.frameSeq, lastRebuiltFrame: this.frameSeq, staticCache: staticCache || {}, staticDeferred: false, rough: false };
        this.chunks.set(key, entry);
        this.stats.cachedChunks = this.chunks.size;
        if (this.chunks.size > this.stats.peakCachedChunks) this.stats.peakCachedChunks = this.chunks.size;
        return entry;
    }

    /** A picture to draw the next chunk into: one that nothing uses any more, if there is one of the right size. */
    _takeSpareTexture(width, height) {
        const at = this._spareTextures.findIndex((spare) => spare.width === width && spare.height === height);
        if (at >= 0) return this._spareTextures.splice(at, 1)[0];
        return PIXI.RenderTexture.create({ width, height, resolution: 1 });
    }

    _keepSpareTexture(texture) {
        if (this.paintBudgetMs > 0 && this._spareTextures.length < MAX_SPARE_TEXTURES) this._spareTextures.push(texture);
        else texture.destroy(true);
    }

    /** Smooth, seamless morning mist layer lying over water and damp river banks (M37). */
    _createMistSprite(rect, tileSize) {
        if (typeof document === "undefined") return null;
        const { tiles, width: mapW, height: mapH } = this.grid;
        const op = this.mistOpacity;
        const pad = 2;
        const step = 4; // 4 samples per tile -> silky smooth blurred mist with zero circle seams
        const sw = rect.width * step;
        const sh = rect.height * step;
        const cw = sw + pad * step * 2;
        const ch = sh + pad * step * 2;

        // Build blurred tile coverage mask (water = 1.0, shore = 0.45) extending `pad` tiles outside chunk
        const raw = new Float32Array(cw * ch);
        const startX = rect.x0 - pad;
        const startY = rect.y0 - pad;
        for (let py = 0; py < ch; py++) {
            const ty = Math.max(0, Math.min(mapH - 1, startY + Math.floor(py / step)));
            const row = ty * mapW;
            for (let px = 0; px < cw; px++) {
                const tx = Math.max(0, Math.min(mapW - 1, startX + Math.floor(px / step)));
                const t = tiles[row + tx];
                raw[py * cw + px] = t === TERRAIN.WATER ? 1.0 : t === TERRAIN.SHORE ? 0.42 : 0.0;
            }
        }
        // Two fast separable box blurs soften shorelines seamlessly across chunk edges
        const tmp = new Float32Array(cw * ch);
        const radius = 5;
        const blurOnce = (src, dst) => {
            for (let y = 0; y < ch; y++) {
                const row = y * cw;
                for (let x = 0; x < cw; x++) {
                    let sum = 0;
                    let cnt = 0;
                    const x0 = Math.max(0, x - radius);
                    const x1 = Math.min(cw - 1, x + radius);
                    for (let ix = x0; ix <= x1; ix++) { sum += src[row + ix]; cnt++; }
                    tmp[row + x] = sum / cnt;
                }
            }
            for (let x = 0; x < cw; x++) {
                for (let y = 0; y < ch; y++) {
                    let sum = 0;
                    let cnt = 0;
                    const y0 = Math.max(0, y - radius);
                    const y1 = Math.min(ch - 1, y + radius);
                    for (let iy = y0; iy <= y1; iy++) { sum += tmp[iy * cw + x]; cnt++; }
                    dst[y * cw + x] = sum / cnt;
                }
            }
        };
        const mask = new Float32Array(cw * ch);
        blurOnce(raw, mask);
        blurOnce(mask, raw);

        // Quick exit when chunk has zero visible mist
        let anyMist = false;
        const ox = pad * step;
        const oy = pad * step;
        for (let py = 0; py < sh && !anyMist; py++) {
            for (let px = 0; px < sw; px++) {
                if (raw[(oy + py) * cw + (ox + px)] > 0.02) { anyMist = true; break; }
            }
        }
        if (!anyMist) return null;

        const canvas = document.createElement("canvas");
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext?.("2d");
        if (!ctx) return null;
        const img = ctx.createImageData(sw, sh);
        const data = img.data;

        for (let py = 0; py < sh; py++) {
            const wy = (rect.y0 + (py + 0.5) / step);
            for (let px = 0; px < sw; px++) {
                const wx = (rect.x0 + (px + 0.5) / step);
                const cov = raw[(oy + py) * cw + (ox + px)];
                if (cov <= 0.01) continue;
                // Smooth world-space wispy ribbons (coprime to tile size -> zero grid repetition)
                const wisp = 0.72
                    + 0.18 * Math.sin(wx * 0.41 + wy * 0.17)
                    + 0.12 * Math.sin(wx * 0.19 - wy * 0.53 + 1.4)
                    + 0.08 * Math.cos(wx * 0.87 + wy * 0.71 - 0.8);
                const alpha = Math.max(0, Math.min(1, cov * op * wisp * 1.15));
                const idx = (py * sw + px) * 4;
                data[idx] = 228;
                data[idx + 1] = 234;
                data[idx + 2] = 223;
                data[idx + 3] = Math.round(alpha * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        const source = new PIXI.CanvasSource({ resource: canvas, scaleMode: "linear" });
        const texture = new PIXI.Texture({ source });
        const sprite = new PIXI.Sprite({ texture });
        sprite.setSize(rect.width * tileSize, rect.height * tileSize);
        return { sprite, texture };
    }

    /** Trees, crystals and bridge decks: the parts that lie on top of the ground. */
    _drawOverTile(g, entry, t, px, py, idx, h) {
        const tileSize = this.grid.tileSize;
        if (t === TERRAIN.TREES) {
            const cx0 = px + tileSize * (0.35 + (h % 0.3));
            const cy0 = py + tileSize * (0.38 + ((h * 7) % 0.24));
            const leanX = (this.wind?.vx ?? 0) * 5;
            const leanY = (this.wind?.vy ?? 0) * 3;
            g.circle(cx0 + 3, cy0 + 4, tileSize * 0.28).fill({ color: 0x141418, alpha: 0.28 });
            g.circle(cx0 + leanX * 0.65, cy0 + leanY * 0.65, tileSize * 0.28).fill(entry.alt);
            g.circle(cx0 - 3 + leanX, cy0 - 3 + leanY, tileSize * 0.16).fill({ color: entry.accent, alpha: 0.85 });
        } else if (t === TERRAIN.CRYSTAL && !this.grid.depletedCrystals?.has(idx)) {
            if (this.crystalsStand && this.tileAtlas?.hasSharedSprite?.("tiberium-field")) return;
            const isRich = this.grid.richMask?.[idx] === 1;
            const crystalColor = isRich ? entry.richAccent : entry.accent;
            const cx0 = px + tileSize * 0.5;
            const cy0 = py + tileSize * 0.5;
            // Soft crystal glow halo
            g.circle(cx0, cy0, tileSize * 0.38).fill({ color: crystalColor, alpha: 0.2 });
            // Faceted shard silhouette
            g.poly([
                cx0, cy0 - tileSize * 0.3,
                cx0 + tileSize * 0.18, cy0 + tileSize * 0.08,
                cx0, cy0 + tileSize * 0.24,
                cx0 - tileSize * 0.18, cy0 + tileSize * 0.08
            ]).fill({ color: crystalColor, alpha: 0.95 });
            g.poly([
                cx0 - 2, cy0 - tileSize * 0.26,
                cx0 + tileSize * 0.08, cy0 - tileSize * 0.04,
                cx0 - 2, cy0 + tileSize * 0.08
            ]).fill({ color: 0xffffff, alpha: 0.55 });
        } else if (t === TERRAIN.BRIDGE) {
            g.rect(px, py + 2, tileSize, 4).fill({ color: entry.accent, alpha: 0.65 });
            g.rect(px, py + tileSize - 6, tileSize, 4).fill({ color: entry.accent, alpha: 0.65 });
        }
    }

    /**
     * Build 3D quarry sprites (`n-quarry-<biome>`) using DS15 16-corner-mask
     * `bench-m*` / `deep-m*` terraces, 3-stage x 4-lane feathered haul ramps,
     * `haul-track` ruts on deep floor, and the signs of the ore below (RA04, M59, M54).
     */
    _createStripMineSprites(rect, { splitSeams = false } = {}) {
        const mines = this.grid.stripMines || [];
        const { tileSize } = this.grid;
        const baseSprites = [];
        const seamSprites = [];
        const inRect = (tx, ty) => tx >= rect.x0 && tx < rect.x0 + rect.width && ty >= rect.y0 && ty < rect.y0 + rect.height;
        const inRectMargin = (tx, ty) => tx >= rect.x0 - 1 && tx <= rect.x0 + rect.width && ty >= rect.y0 - 1 && ty <= rect.y0 + rect.height;
        const pickSprite = (target, anim, frame, tx, ty, offX = 0, offY = 0) => {
            const count = this.tileAtlas.frameCount(this.biome, anim, "n-quarry");
            if (count <= 0) return;
            const idx = Math.abs(frame) % count;
            const texture = this.tileAtlas.getSpriteTexture("n-quarry", this.biome, anim, idx);
            if (!texture) return;
            const sprite = new PIXI.Sprite({ texture });
            sprite.position.set((tx - rect.x0) * tileSize + offX, (ty - rect.y0) * tileSize + offY);
            sprite.setSize(tileSize, tileSize);
            target.push(sprite);
        };

        const hasOreSigns = Boolean(this.tileAtlas?.hasSprite?.("n-ore-signs", this.biome));
        const oreSignMeta = hasOreSigns ? this.tileAtlas.getSpriteMeta("n-ore-signs", this.biome) : null;
        const oreKeyFor = (res) => (res === "steel" ? "iron" : res === "concrete" ? "limestone" : "copper");
        const pickOreSign = (target, anim, frame, tx, ty, offX = 0, offY = 0) => {
            if (!hasOreSigns) return;
            const count = this.tileAtlas.frameCount(this.biome, anim, "n-ore-signs");
            if (count <= 0) return;
            const idx = Math.abs(frame) % count;
            const texture = this.tileAtlas.getSpriteTexture("n-ore-signs", this.biome, anim, idx);
            if (!texture) return;
            const sprite = new PIXI.Sprite({ texture });
            const scale = tileSize / 48;
            if (oreSignMeta && oreSignMeta.anchor[0] === 0.5) {
                sprite.anchor.set(0.5, 0.5);
                sprite.position.set((tx - rect.x0 + 0.5) * tileSize + offX, (ty - rect.y0 + 0.5) * tileSize + offY);
                sprite.setSize(oreSignMeta.size[0] * scale, oreSignMeta.size[1] * scale);
            } else {
                sprite.position.set((tx - rect.x0) * tileSize + offX, (ty - rect.y0) * tileSize + offY);
                sprite.setSize(tileSize, tileSize);
            }
            target.push(sprite);
        };

        for (const site of mines) {
            if (
                site.x + site.width < rect.x0 || site.x >= rect.x0 + rect.width ||
                site.y + site.height < rect.y0 || site.y >= rect.y0 + rect.height
            ) {
                continue;
            }
            const depthByKey = new Map();
            for (const pt of site.pitTiles || []) depthByKey.set(`${pt.x},${pt.y}`, pt.depth || 1);
            const rawDepthAt = (x, y) => depthByKey.get(`${x},${y}`) || 0;
            const maskAt = (tx, ty, minDepth) => computeDualCornerMaskAt(rawDepthAt, tx, ty, minDepth);

            const { rampByKey, haulQueue } = planStripMineRampSteps(site);

            const pitPieceBiome = this._resolvePieceBiome("n-pit-pieces");
            const pitLayout = pitPieceBiome ? this._ensureCliffPieceLayout() : null;
            // 1. Base terrace and deep floor corner-mask layers (zero stair-step gaps!)
            const xMin = Math.max(rect.x0, site.x);
            const xMax = Math.min(rect.x0 + rect.width, site.x + site.width);
            const yMin = Math.max(rect.y0, site.y);
            const yMax = Math.min(rect.y0 + rect.height, site.y + site.height);
            for (let ty = yMin; ty < yMax; ty++) {
                for (let tx = xMin; tx < xMax; tx++) {
                    const benchMask = maskAt(tx, ty, 1);
                    const deepMask = maskAt(tx, ty, 2);
                    const v4 = Math.floor(tileRandom(tx, ty, 92) * 4);
                    const v2 = v4 & 1;
                    if (deepMask === 15) {
                        pickSprite(baseSprites, quarryMaskToAnimation("deep", deepMask), v4, tx, ty);
                    } else if (pitPieceBiome) {
                        // With multi-tile pit wall pieces active, lay flat bench/deep floors only (no 1-tile scalloped wall sprites).
                        if (deepMask > 0) pickSprite(baseSprites, "deep-floor", v4, tx, ty);
                        else if (benchMask === 15) pickSprite(baseSprites, quarryMaskToAnimation("bench", 15), v4, tx, ty);
                    } else {
                        const benchAnim = quarryMaskToAnimation("bench", benchMask);
                        if (benchAnim) pickSprite(baseSprites, benchAnim, benchMask === 15 ? v4 : v2, tx, ty);
                        const deepAnim = quarryMaskToAnimation("deep", deepMask);
                        if (deepAnim) pickSprite(baseSprites, deepAnim, v2, tx, ty);
                    }
                }
            }
            if (pitPieceBiome && pitLayout) {
                const pScale = tileSize / 48;
                const pSize = PIECE_PX * pScale;
                const margin = 3;
                const pitPieces = pitLayout.placements.filter((p) => (
                    p.isPit
                    && p.anchorVx >= rect.x0 - margin && p.anchorVx <= rect.x0 + rect.width + margin
                    && p.anchorVy >= rect.y0 - margin && p.anchorVy <= rect.y0 + rect.height + margin
                ));
                pitPieces.sort((a, b) => (a.baseLevel - b.baseLevel) || (a.anchorVy - b.anchorVy) || (a.anchorVx - b.anchorVx));
                for (const p of pitPieces) {
                    const sheetPrefix = p.sheet === "n-pit-pieces" ? "n-pit-pieces" : "n-cliff-pieces";
                    const pBiome = this._resolvePieceBiome(sheetPrefix);
                    if (!pBiome) continue;
                    const tex = this.tileAtlas.getSpriteTexture(sheetPrefix, pBiome, p.animation, p.version);
                    if (!tex) continue;
                    const s = createCliffPieceSprite(tex, (p.anchorVx - rect.x0) * tileSize, (p.anchorVy - rect.y0) * tileSize, pSize, pSize, p.cropBox || null);
                    if (s) baseSprites.push(s);
                }
            }

            // 2. Feathered haul-track ruts extending from ramp toes onto deep floor
            for (const [hk, info] of haulQueue.entries()) {
                if (rampByKey.has(hk) || !inRect(info.tx, info.ty)) continue;
                if (maskAt(info.tx, info.ty, 2) === 15) {
                    pickSprite(baseSprites, "haul-track", info.frame, info.tx, info.ty);
                }
            }

            // 3. 3-stage x 4-lane feathered haul ramps (mouth strictly at stepIdx === 0)
            for (const info of rampByKey.values()) {
                if (!inRect(info.tx, info.ty)) continue;
                pickSprite(baseSprites, `ramp-${info.direction}`, info.stage * 4 + info.lane, info.tx, info.ty);
            }

            // 4. The ore lies under the deepest floor and never shows (M54): dark rock over each patch, and two or three signs of it
            if (!hasOreSigns) continue;
            const onWall = ({ x, y }) => [1, 2].some((depth) => { const mask = maskAt(x, y, depth); return mask > 0 && mask < 15; });
            const patches = new Map();
            for (const seam of site.seamTiles || []) {
                const id = seam.pocketId ?? site.id;
                if (!patches.has(id)) patches.set(id, []);
                patches.get(id).push(seam);
            }
            let set = Math.floor(tileRandom(site.x, site.y, 101) * ORE_SIGN_SETS.length);
            for (const seams of patches.values()) {
                const oreKey = oreKeyFor(seams[0].resourceType || site.resourceType || "steel");
                for (const seam of seams) {
                    if (!inRectMargin(seam.x, seam.y)) continue;
                    const version = Math.floor(tileRandom(seam.x, seam.y, 93) * 4);
                    if (onWall(seam)) {
                        // Ore shows in the lowest wall once the pit has been dug wider (EC46), in ironstone with coal between
                        if (!(site.level >= 2)) continue;
                        const isCoal = oreKey === "iron" && tileRandom(seam.x, seam.y, 97) > 0.68;
                        pickOreSign(seamSprites, `band-${isCoal ? "coal" : oreKey}-wall`, version, seam.x, seam.y);
                        continue;
                    }
                    pickOreSign(seamSprites, "patch-rock-floor", version, seam.x, seam.y);
                    const isHalfDug = !seam.depleted && seam.amount > 0 && seam.amount <= (seam.maxAmount || 1) * 0.55;
                    if (isHalfDug) pickOreSign(seamSprites, "overburden-clearing", 1 + (version & 1), seam.x, seam.y);
                }
                // One patch after the other takes the next set, so that no two beside each other look the same
                const signs = [`stain-${oreKey}`, ...ORE_SIGN_SETS[set++ % ORE_SIGN_SETS.length]];
                const onFloor = seams.filter((seam) => !onWall(seam));
                const places = onFloor.length > 0 ? onFloor : seams;
                signs.slice(0, Math.max(2, places.length)).forEach((sign, n) => {
                    const place = places[Math.floor((n * places.length) / signs.length)];
                    if (!inRectMargin(place.x, place.y)) return;
                    const version = Math.floor(tileRandom(place.x, place.y, 103 + n) * 4);
                    pickOreSign(seamSprites, sign === "core-box" ? `core-box-${oreKey}` : sign, version, place.x, place.y);
                });
            }
        }
        return splitSeams ? { baseSprites, seamSprites } : [...baseSprites, ...seamSprites];
    }

    /**
     * Draw stepped excavation pits with wide drivable haul ramps (HM01, HM06).
     */
    _drawStripMinesOverlay(g, rect, tileSize) {
        const mines = this.grid.stripMines;
        if (!mines || mines.length === 0) return;
        g.clear();
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;

        for (const site of mines) {
            if (
                site.x + site.width < rect.x0 || site.x >= rect.x0 + rect.width ||
                site.y + site.height < rect.y0 || site.y >= rect.y0 + rect.height
            ) {
                continue;
            }
            const sx = site.x * tileSize - originX;
            const sy = site.y * tileSize - originY;
            const sw = site.width * tileSize;
            const sh = site.height * tileSize;

            // Draw organic stepped pit silhouette when pitTiles are present (HM07)
            if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
                const depthByKey = new Map();
                for (const pt of site.pitTiles) {
                    depthByKey.set(`${pt.x},${pt.y}`, pt.depth || 1);
                }
                // Level rim halo around each organic pit tile
                for (const pt of site.pitTiles) {
                    g.rect(pt.x * tileSize - originX - 4, pt.y * tileSize - originY - 4, tileSize + 8, tileSize + 8);
                }
                g.fill({ color: 0x8a7d65, alpha: 0.3 });

                // Bench terrace (depth 1) & deep floor (depth 2) fills
                for (const pt of site.pitTiles) {
                    const tx = pt.x * tileSize - originX;
                    const ty = pt.y * tileSize - originY;
                    const isDeep = (pt.depth || 1) >= 2;
                    g.rect(tx, ty, tileSize, tileSize).fill({ color: isDeep ? 0x3a3632 : 0x524c44, alpha: isDeep ? 0.95 : 0.92 });
                }

                // Crisp stepped cliff bevel edges along contour transitions
                const drawEdge = (tx, ty, dir, color, width) => {
                    if (dir === "n") g.moveTo(tx, ty).lineTo(tx + tileSize, ty);
                    else if (dir === "s") g.moveTo(tx, ty + tileSize).lineTo(tx + tileSize, ty + tileSize);
                    else if (dir === "w") g.moveTo(tx, ty).lineTo(tx, ty + tileSize);
                    else if (dir === "e") g.moveTo(tx + tileSize, ty).lineTo(tx + tileSize, ty + tileSize);
                    g.stroke({ width, color, alpha: 0.92 });
                };
                for (const pt of site.pitTiles) {
                    const tx = pt.x * tileSize - originX;
                    const ty = pt.y * tileSize - originY;
                    const d = pt.depth || 1;
                    const n = depthByKey.get(`${pt.x},${pt.y - 1}`) || 0;
                    const s = depthByKey.get(`${pt.x},${pt.y + 1}`) || 0;
                    const w = depthByKey.get(`${pt.x - 1},${pt.y}`) || 0;
                    const e = depthByKey.get(`${pt.x + 1},${pt.y}`) || 0;
                    const edgeColor = d >= 2 ? 0x1a1816 : 0x262320;
                    const edgeW = d >= 2 ? 2 : 3;
                    if (n < d) drawEdge(tx, ty, "n", edgeColor, edgeW);
                    if (s < d) drawEdge(tx, ty, "s", edgeColor, edgeW);
                    if (w < d) drawEdge(tx, ty, "w", edgeColor, edgeW);
                    if (e < d) drawEdge(tx, ty, "e", edgeColor, edgeW);
                }
            } else {
                // Legacy rectangular fallback
                g.rect(sx, sy, sw, sh).fill({ color: 0x8a7d65, alpha: 0.35 }).stroke({ width: 2, color: 0x3b352c, alpha: 0.85 });

                const px = site.pitBounds.x * tileSize - originX;
                const py = site.pitBounds.y * tileSize - originY;
                const pw = site.pitBounds.width * tileSize;
                const ph = site.pitBounds.height * tileSize;
                g.rect(px, py, pw, ph).fill({ color: 0x524c44, alpha: 0.92 }).stroke({ width: 2, color: 0x262320, alpha: 0.9 });

                const cx = site.coreBounds.x * tileSize - originX;
                const cy = site.coreBounds.y * tileSize - originY;
                const cw = site.coreBounds.width * tileSize;
                const ch = site.coreBounds.height * tileSize;
                g.rect(cx, cy, cw, ch).fill({ color: 0x3a3632, alpha: 0.94 }).stroke({ width: 2, color: 0x1a1816, alpha: 0.92 });
            }

            // Wide haul ramp connecting rim to pit floor
            for (const rt of site.rampTiles) {
                const rx = rt.x * tileSize - originX;
                const ry = rt.y * tileSize - originY;
                g.rect(rx, ry, tileSize, tileSize).fill({ color: 0x7c7468, alpha: 0.95 });
                g.rect(rx + 6, ry + tileSize * 0.45, tileSize - 12, 4).fill({ color: 0xe89d24, alpha: 0.65 });
            }

            // Nothing shows of the ore but darker rock above it (M54)
            for (const seam of site.seamTiles || []) {
                g.rect(seam.x * tileSize - originX + 3, seam.y * tileSize - originY + 3, tileSize - 6, tileSize - 6).fill({ color: 0x4a4642, alpha: 0.95 });
            }
        }
    }

    /**
     * Draw bolide impact basins, glowing deep-blue Cherenkovite core fissures,
     * raised limestone/basalt rims, graded ramps, and magnetic anomaly boundary ring (M17).
     */
    _drawBolideCratersOverlay(g, rect, tileSize) {
        const craters = this.grid.bolideCraters;
        if (!Array.isArray(craters) || craters.length === 0) return false;
        g.clear();
        let drew = false;
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;
        const pad = 2;

        for (const crater of craters) {
            if (!crater) continue;
            if (
                crater.x + crater.width + pad < rect.x0 || crater.x - pad >= rect.x0 + rect.width ||
                crater.y + crater.height + pad < rect.y0 || crater.y - pad >= rect.y0 + rect.height
            ) {
                continue;
            }
            drew = true;
            const cx = (crater.centerX + 0.5) * tileSize - originX;
            const cy = (crater.centerY + 0.5) * tileSize - originY;
            const floorR = (crater.floorRadius ?? 4.5) * tileSize;
            const anomalyR = (crater.anomalyRadiusTiles ?? 5) * tileSize;
            const isBasalt = crater.rimMaterial === "basalt";
            const rimBody = isBasalt ? 0x4b5664 : 0x968b76;
            const rimCrest = isBasalt ? 0x8291a1 : 0xd6ccb8;
            const rimShadow = isBasalt ? 0x161b22 : 0x292524;

            // Vitrified dark impact basin floor with concentric shock ring
            if (Array.isArray(crater.floorTiles)) {
                for (const ft of crater.floorTiles) {
                    g.rect(ft.x * tileSize - originX, ft.y * tileSize - originY, tileSize, tileSize)
                        .fill({ color: 0x162032, alpha: 0.72 });
                }
            }
            g.ellipse(cx, cy, floorR * 0.98, floorR * 0.94)
                .fill({ color: 0x162032, alpha: 0.58 })
                .stroke({ width: 3, color: 0x334155, alpha: 0.5 });

            // Luminous blue Cherenkovite core glow + radiating fissures
            g.circle(cx, cy, floorR * 1.05).fill({ color: 0x1d4ed8, alpha: 0.24 });
            g.circle(cx, cy, floorR * 0.72).fill({ color: 0x38bdf8, alpha: 0.34 });
            g.circle(cx, cy, floorR * 0.42).fill({ color: 0x7dd3fc, alpha: 0.32 });
            for (let i = 0; i < 6; i++) {
                const angle = (i * Math.PI) / 3 + 0.35;
                const ex = cx + Math.cos(angle) * floorR * 0.88;
                const ey = cy + Math.sin(angle) * floorR * 0.84;
                const mx = cx + Math.cos(angle + 0.14) * floorR * 0.46;
                const my = cy + Math.sin(angle + 0.14) * floorR * 0.44;
                g.moveTo(cx, cy).lineTo(mx, my).lineTo(ex, ey).stroke({ width: 4, color: 0x38bdf8, alpha: 0.48 });
                g.moveTo(cx, cy).lineTo(mx, my).lineTo(ex, ey).stroke({ width: 1.5, color: 0x93c5fd, alpha: 0.75 });
            }

            // Raised limestone / basalt crater rim plateaus (drawn by multi-tile cliff pieces when available, M52)
            const hasMultiTileCliffs = Boolean(this._resolvePieceBiome("n-cliff-pieces"));
            if (!hasMultiTileCliffs && Array.isArray(crater.rimTiles)) {
                for (const rt of crater.rimTiles) {
                    const tx = rt.x * tileSize - originX;
                    const ty = rt.y * tileSize - originY;
                    g.rect(tx, ty, tileSize, tileSize).fill({ color: rimBody, alpha: 0.94 });
                    g.rect(tx, ty, tileSize, Math.floor(tileSize * 0.26)).fill({ color: rimCrest, alpha: 0.72 });
                    g.rect(tx, ty, Math.floor(tileSize * 0.2), tileSize).fill({ color: rimCrest, alpha: 0.4 });
                    // Inner cliff shadow edge facing the basin center
                    if (rt.y < crater.centerY) {
                        g.rect(tx, ty + tileSize - 6, tileSize, 6).fill({ color: rimShadow, alpha: 0.72 });
                    } else if (rt.y > crater.centerY) {
                        g.rect(tx, ty, tileSize, 6).fill({ color: rimShadow, alpha: 0.65 });
                    }
                    if (rt.x < crater.centerX) {
                        g.rect(tx + tileSize - 6, ty, 6, tileSize).fill({ color: rimShadow, alpha: 0.65 });
                    } else if (rt.x > crater.centerX) {
                        g.rect(tx, ty, 6, tileSize).fill({ color: rimShadow, alpha: 0.62 });
                    }
                }
            }

            // Graded stone approach ramps connecting outer ground to rim crests
            if (!hasMultiTileCliffs && Array.isArray(crater.rampTiles)) {
                for (const rt of crater.rampTiles) {
                    const tx = rt.x * tileSize - originX;
                    const ty = rt.y * tileSize - originY;
                    g.rect(tx, ty, tileSize, tileSize).fill({ color: rimBody, alpha: 0.65 });
                    g.rect(tx + 4, ty + tileSize * 0.42, tileSize - 8, 3).fill({ color: rimCrest, alpha: 0.6 });
                    g.rect(tx + 4, ty + tileSize * 0.62, tileSize - 8, 3).fill({ color: rimShadow, alpha: 0.45 });
                }
            }

            // Faint magnetic compass-anomaly boundary ring on the crater floor lip
            g.circle(cx, cy, anomalyR).stroke({ width: 2, color: 0x38bdf8, alpha: 0.22 });
        }

        return drew;
    }

    /**
     * Draw diesel seeps (+ 2x2 Mine pad) and green-field Blossom
     * Trees overlapping this chunk (HM05).
     */
    /** Resolve `<prefix>-<biome>` if packed, else fallback to `<prefix>-temperate`, else null. */
    _resolvePieceBiome(prefix) {
        if (this.tileAtlas?.hasSprite?.(prefix, this.biome)) return this.biome;
        if (this.biome !== "temperate" && this.tileAtlas?.hasSprite?.(prefix, "temperate")) return "temperate";
        return null;
    }

    /** Cached multi-tile cliff & pit piece layout derived from current height source (M52). */
    _ensureCliffPieceLayout() {
        const heightSource = this._heightMap() || this.grid;
        if (!heightSource) return null;
        const key = `${heightSource._terrainVersion ?? 0}:${this._terrainLayoutSeq ?? 0}:${this.biome}:${heightSource.width}x${heightSource.height}`;
        if (this._cliffPieceLayout && this._cliffPieceLayoutKey === key) return this._cliffPieceLayout;
        const source = (heightSource !== this.grid && heightSource.terrainHeight)
            ? {
                width: heightSource.width,
                height: heightSource.height,
                terrain: heightSource.terrain ?? this.grid?.tiles,
                flags: heightSource.flags ?? this.grid?.flags,
                terrainHeight: heightSource.terrainHeight,
                plateaus: this.grid?.plateaus,
                stripMines: this.grid?.stripMines ?? heightSource.stripMines ?? [],
                bolideCraters: this.grid?.bolideCraters ?? heightSource.bolideCraters ?? [],
                seed: this.grid?.seed ?? 1
            }
            : this.grid;
        this._cliffPieceLayout = buildCliffPieceLayout(source, {
            stripMines: this.grid?.stripMines ?? [],
            bolideCraters: this.grid?.bolideCraters ?? [],
            seed: this.grid?.seed ?? 1
        });
        this._cliffPieceLayoutKey = key;
        return this._cliffPieceLayout;
    }

    /**
     * Away-facing tall cliff piece descriptors inside `view` for M28 depth
     * sorting & behind-cliff unit silhouette outlines (M52).
     */
    cliffOccludersInView({ left, top, right, bottom }) {
        const pieceBiome = this._resolvePieceBiome("n-cliff-pieces");
        if (!pieceBiome || !this.grid) return [];
        const layout = this._ensureCliffPieceLayout();
        if (!layout) return [];
        const tileSize = this.grid.tileSize;
        const liftPx = currentGroundLiftSettings().liftPxPerLevel * (tileSize / 48);
        const pad = tileSize * 3;
        const out = [];
        for (const p of layout.placements) {
            if (p.isPit || !p.awayFacing) continue;
            const x = p.anchorVx * tileSize;
            const y = p.anchorVy * tileSize - p.liftLevels * liftPx;
            if (x < left - pad || x > right + pad || y < top - pad || y > bottom + pad) continue;
            const texture = this.tileAtlas.getSpriteTexture("n-cliff-pieces", pieceBiome, p.animation, p.version);
            if (!texture) continue;
            const scale = tileSize / 48;
            const pSize = PIECE_PX * scale;
            const { minTx, maxTx } = p.table.bounds;
            const bLeft = (p.anchorVx + minTx) * tileSize;
            const bRight = (p.anchorVx + maxTx + 1) * tileSize;
            if (p.baseName === "terrace-north" && liftPx > 0) {
                const texLow = this.tileAtlas.getSpriteTexture("n-cliff-pieces", pieceBiome, "north-4", p.version);
                const texHigh = this.tileAtlas.getSpriteTexture("n-cliff-pieces", pieceBiome, "north-4", (p.version + 1) % 3) || texLow;
                if (texLow) {
                    const yLow = p.anchorVy * tileSize - Math.max(0, p.level - 1) * liftPx;
                    const yHigh = (p.anchorVy + 1) * tileSize - Math.max(0, p.level) * liftPx;
                    for (const [tag, tObj, yy, lvl] of [["low", texLow, yLow, p.level - 1], ["high", texHigh, yHigh, p.level]]) {
                        out.push({
                            key: `${p.animation}-${tag}:${p.anchorVx},${p.anchorVy}:${lvl}`,
                            texture: tObj,
                            anchor: [0.5, 0.5],
                            x,
                            y: yy,
                            scale,
                            tint: this.tint,
                            zIndex: Math.round((p.anchorVy + (tag === "high" ? 1 : 0) + 0.42) * tileSize) + lvl,
                            box: [bLeft, Math.max(0, lvl - 1) > 0 ? (yy - 40 * scale) : (yy - 22 * scale), bRight, yy + 22 * scale]
                        });
                    }
                    continue;
                }
            }
            const bTop = p.liftLevels > 0 ? (y - 40 * scale) : (y - 22 * scale);
            const bBot = y + 22 * scale;
            let occTex = texture;
            let occAnchor = [0.5, 0.5];
            let occX = x;
            let occY = y;
            if (p.cropBox && texture.orig && texture.frame) {
                const { source, frame, orig, trim } = texture;
                const cut = trim ?? orig;
                const box = {
                    x0: Math.max(cut.x, p.cropBox.x0),
                    y0: Math.max(cut.y, p.cropBox.y0),
                    x1: Math.min(cut.x + cut.width, p.cropBox.x1),
                    y1: Math.min(cut.y + cut.height, p.cropBox.y1)
                };
                const w = box.x1 - box.x0;
                const h = box.y1 - box.y0;
                if (w <= 0 || h <= 0) continue;
                const fx = frame.width / cut.width;
                const fy = frame.height / cut.height;
                occTex = new PIXI.Texture({
                    source,
                    frame: new PIXI.Rectangle(frame.x + (box.x0 - cut.x) * fx, frame.y + (box.y0 - cut.y) * fy, w * fx, h * fy)
                });
                const toX = pSize / orig.width;
                const toY = pSize / orig.height;
                occAnchor = [0, 0];
                occX = x - pSize * 0.5 + box.x0 * toX;
                occY = y - pSize * 0.5 + box.y0 * toY;
            }
            out.push({
                key: `${p.animation}:${p.anchorVx},${p.anchorVy}:${p.level}`,
                texture: occTex,
                anchor: occAnchor,
                x: occX,
                y: occY,
                scale,
                tint: this.tint,
                zIndex: Math.round((p.anchorVy + 0.42) * tileSize) + p.level,
                box: [bLeft, bTop, bRight, bBot]
            });
        }
        return out;
    }

    /** The map whose heights the ground shows: the match's TileMap, or the grid itself when it carries heights. */
    _heightMap() {
        const map = this.heights ?? (this.grid?.terrainHeight ? this.grid : null);
        return map?.terrainHeight ? map : null;
    }

    /**
     * Ramps are shaded by how they lie to the sun, upper left (M100). Cliffs get rock and its shadow in `_paintChunk`.
     * Pits have their depth in their drawings; only where there are none a deeper floor is laid darker (M108).
     */
    _drawHeightShading(g, rect, tileSize) {
        const map = this._heightMap();
        if (!map) return false;
        const heights = map.terrainHeight;
        const pitsDrawn = Boolean(this.tileAtlas?.hasSprite?.("n-quarry", this.biome));
        g.clear();
        let drew = false;
        for (let ly = 0; ly < rect.height; ly++) {
            const ty = rect.y0 + ly;
            for (let lx = 0; lx < rect.width; lx++) {
                const tx = rect.x0 + lx;
                const px = lx * tileSize;
                const py = ly * tileSize;
                const shade = pitsDrawn ? 0 : pitShadeAlpha(heights[ty * map.width + tx] | 0);
                if (shade > 0) {
                    g.rect(px, py, tileSize, tileSize).fill({ color: 0x000000, alpha: shade });
                    drew = true;
                }
                const slope = rampSlopeAt(map, tx, ty);
                if (slope) {
                    const along = slope.axis === "x" ? [0, 1] : [1, 0]; // across the slope
                    const open = !rampSlopeAt(map, tx - along[0], ty - along[1]);
                    const shut = !rampSlopeAt(map, tx + along[0], ty + along[1]);
                    drawSlopeShade(g, px, py, tileSize, slope, open, shut);
                    drew = true;
                }
            }
        }
        return drew;
    }

    _drawMapFeaturesOverlay(g, rect, tileSize) {
        const seeps = this.grid.dieselSeeps || [];
        const marineSeeps = this.grid.marineOilSeeps || [];
        const trees = this.grid.blossomTrees || [];
        if (seeps.length === 0 && marineSeeps.length === 0 && trees.length === 0) return false;

        g.clear();
        let drew = false;
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;
        const inRect = (x, y, w, h) => !(
            x + w < rect.x0 || x >= rect.x0 + rect.width ||
            y + h < rect.y0 || y >= rect.y0 + rect.height
        );

        const skipLandSeeps = Boolean(this.crystalsStand && this.tileAtlas?.hasSharedSprite?.("tiberium-field"));
        const skipMarineSeeps = Boolean(this.crystalsStand && this.tileAtlas?.hasSharedSprite?.("marine-oil-hazard"));
        for (const seep of (skipLandSeeps ? [] : seeps)) {
            const area = seep.levelArea || { x: seep.x - 1, y: seep.y - 1, width: 3, height: 3 };
            if (!inRect(area.x, area.y, area.width, area.height)) continue;
            drew = true;
            // Subtle level clearing around the single seep tile
            g.rect(area.x * tileSize - originX, area.y * tileSize - originY, area.width * tileSize, area.height * tileSize).fill({ color: 0x8a7d65, alpha: 0.2 }).stroke({ width: 1, color: 0xd97706, alpha: 0.45 });

            const sx = seep.seepTile ? seep.seepTile.x : seep.x;
            const sy = seep.seepTile ? seep.seepTile.y : seep.y;
            const cx = (sx + 0.5) * tileSize - originX;
            const cy = (sy + 0.5) * tileSize - originY;
            g.circle(cx, cy, tileSize * 0.44).fill({ color: 0x1c1917, alpha: 0.96 }).stroke({ width: 2, color: 0xd97706, alpha: 0.95 });
            g.circle(cx - 4, cy - 4, tileSize * 0.18).fill({ color: 0xd97706, alpha: 0.65 });
        }

        // Offshore Marine Oil Seeps (~4x4): dark crude slick, iridescent sheen & bubbling plumes (HM08)
        for (const seep of (skipMarineSeeps ? [] : marineSeeps)) {
            const w = seep.width || 4;
            const h = seep.height || 4;
            if (!inRect(seep.x - 1, seep.y - 1, w + 2, h + 2)) continue;
            drew = true;
            const cx = (seep.x + w * 0.5) * tileSize - originX;
            const cy = (seep.y + h * 0.5) * tileSize - originY;
            const rx = w * tileSize * 0.52;
            const ry = h * tileSize * 0.48;

            // Layered iridescent rainbow petrol sheen
            g.ellipse(cx + 3, cy + 2, rx * 1.12, ry * 1.1).fill({ color: 0x7c3aed, alpha: 0.36 });
            g.ellipse(cx - 4, cy - 2, rx * 0.98, ry * 0.94).fill({ color: 0x06b6d4, alpha: 0.42 });
            g.ellipse(cx + 5, cy - 3, rx * 0.78, ry * 0.72).fill({ color: 0x10b981, alpha: 0.42 });
            g.ellipse(cx - 3, cy + 4, rx * 0.6, ry * 0.56).fill({ color: 0xf59e0b, alpha: 0.38 });

            // Dark crude oil slick core
            g.ellipse(cx, cy, rx * 0.46, ry * 0.42).fill({ color: 0x0e1621, alpha: 0.84 }).stroke({ width: 2, color: 0x38bdf8, alpha: 0.55 });

            // Bubbling helium/gas vent plumes inside the slick
            const vents = [
                [-0.24, -0.18, 0.17],
                [0.26, -0.1, 0.14],
                [-0.08, 0.24, 0.16],
                [0.2, 0.22, 0.11]
            ];
            for (const [ox, oy, br] of vents) {
                const vx = cx + ox * w * tileSize * 0.5;
                const vy = cy + oy * h * tileSize * 0.5;
                const rad = Math.max(4, br * tileSize);
                g.circle(vx, vy, rad * 1.65).fill({ color: 0x0ea5e9, alpha: 0.28 }).stroke({ width: 1.5, color: 0x7dd3fc, alpha: 0.9 });
                g.circle(vx, vy, rad * 0.8).fill({ color: 0x7dd3fc, alpha: 0.7 }).stroke({ width: 1, color: 0xe0f2fe, alpha: 0.95 });
                g.circle(vx - rad * 0.28, vy - rad * 0.28, Math.max(1.5, rad * 0.28)).fill({ color: 0xffffff, alpha: 0.9 });
            }
        }

        const hasSporeSprite = Boolean(this.tileAtlas?.hasSprite?.(SPORE_TREE_SPRITE_PREFIX, this.biome));
        if (!hasSporeSprite) {
            for (const tree of trees) {
                if (!inRect(tree.x, tree.y, 1, 1)) continue;
                drew = true;
                const tx = (tree.x + 0.5) * tileSize - originX;
                const ty = (tree.y + 0.5) * tileSize - originY;
                g.circle(tx, ty, tileSize * 0.48).fill({ color: 0x4cb8ff, alpha: 0.28 });
                g.rect(tx - 4, ty - 2, 8, 12).fill(0x3a2a1c);
                g.circle(tx, ty - 6, tileSize * 0.3).fill({ color: 0x1f5f9a, alpha: 0.98 });
                g.circle(tx - 4, ty - 10, tileSize * 0.13).fill({ color: 0xc4e8ff, alpha: 0.92 });
                g.circle(tx + 6, ty - 4, tileSize * 0.09).fill({ color: 0xc4e8ff, alpha: 0.92 });
            }
        }

        return drew;
    }

    /**
     * Cull off-screen chunks, lazily build visible chunks, and evict distant
     * non-visible chunks so GPU texture memory stays bounded on 1024x1024 maps.
     */
    updateViewport(viewport) {
        if (this.destroyed || !this.grid || !viewport || this.renderer?.gl?.isContextLost?.()) return this.stats;

        const t0 = typeof performance !== "undefined" ? performance.now() : 0;
        this.frameSeq++;
        if (this.sightFilter && this.grid) {
            if (!this.sightMemory) {
                this.sightMemory = new GroundSightMemory(this.grid.width, this.grid.height);
            }
            const prevWhole = this.sightMemory.wholeMap;
            const vis = this.sightFilter.getVisibilityGrid?.() || null;
            const sides = this.sightFilter.getViewerSides?.() || [];
            const wholeMap = Boolean(this.sightFilter.seeWholeMap?.());
            const nowMs = this.sightFilter.getNowMs?.() ?? 0;
            this.sightMemory.sync(
                { width: this.grid.width, height: this.grid.height, tileSize: this.grid.tileSize, ground: this.ground },
                vis, sides, nowMs, { wholeMap }
            );
            if (prevWhole !== this.sightMemory.wholeMap) {
                this.invalidateAll();
            }
        }
        if (this.ground && typeof this.ground.hasDirtyTiles === "function" && this.ground.hasDirtyTiles()) {
            this.ground.consumeDirtyTiles((tx, ty) => this.invalidateGroundTile(tx, ty));
        }
        if (this._shoreFieldDirty) {
            this._shoreFieldDirty = false;
            const cornerGrid = this.tileAtlas?.hasBiome?.(this.biome) ? this._ensureAutotileGrid().cornerGrid : null;
            this.waterSurface?.updateShoreField(cornerGrid);
        }
        if (this._surfaceMapDirty && this.surfacePool?.isAvailable) {
            this._surfaceMapDirty = false;
            this._clearPrewarmedStatic();
            this.surfacePool.setMap(this.grid);
        }
        this.waterSurface?.updateViewport(viewport);
        this.grain.updateViewport(viewport, this.renderer?.canvas?.width);
        const dims = this._getGridDims();
        this.stats.totalChunks = dims.totalChunks;

        const bounds = getVisibleChunkBounds(
            viewport,
            this.grid.width,
            this.grid.height,
            this.grid.tileSize,
            this.chunkTiles,
            this.margin
        );

        const nextVisible = new Set();
        for (let cy = bounds.minCy; cy <= bounds.maxCy; cy++) {
            for (let cx = bounds.minCx; cx <= bounds.maxCx; cx++) {
                nextVisible.add(this._chunkKey(cx, cy));
            }
        }

        const chunkPx = this.chunkTiles * this.grid.tileSize;
        const centerCx = (viewport.x + viewport.width / 2) / chunkPx;
        const centerCy = (viewport.y + viewport.height / 2) / chunkPx;
        if (this.paintBudgetMs > 0 && this.visibleSet.size > 0) {
            const jumped = ![...nextVisible].some((key) => this.visibleSet.has(key));
            this._paintInSteps(viewport, nextVisible, centerCx, centerCy, t0, jumped);
            return this._finishViewport(nextVisible, t0);
        }
        this._showPlainGround(new Set());
        if (this.paintBudgetMs > 0) this._plainMap(); // now, where a moment more isn't seen
        this._lastCenter = { x: centerCx, y: centerCy };
        const fullBuildLimit = this.frameSeq <= 1 ? Infinity : this.maxFullBuildsPerFrame;
        const useAsyncWorkers = Boolean(this.surfacePool?.isAvailable && this.frameSeq > 1);
        const pendingBuilds = [];
        const groundDirty = [];
        let builtThisFrame = 0;
        let heavyBuildsThisFrame = 0;

        for (let cy = bounds.minCy; cy <= bounds.maxCy; cy++) {
            for (let cx = bounds.minCx; cx <= bounds.maxCx; cx++) {
                const key = this._chunkKey(cx, cy);
                const entry = this.chunks.get(key);
                if (!entry || this.structuralDirtyChunks.has(key)) {
                    const dx = cx + 0.5 - centerCx;
                    const dy = cy + 0.5 - centerCy;
                    pendingBuilds.push({ key, cx, cy, isNew: !entry, distSq: dx * dx + dy * dy });
                } else if (this.dirtyChunks.has(key)) {
                    entry.lastUsed = this.frameSeq;
                    groundDirty.push({ key, cx, cy, entry });
                } else {
                    entry.lastUsed = this.frameSeq;
                    entry.sprite.visible = true;
                }
            }
        }

        if (pendingBuilds.length > 1) {
            pendingBuilds.sort((a, b) => a.distSq - b.distSq);
        }

        for (let i = 0; i < pendingBuilds.length; i++) {
            const item = pendingBuilds[i];
            if (item.isNew && this.chunks.size >= this.maxCachedChunks) {
                // Evict farthest non-visible chunks BEFORE allocating a new GPU RenderTexture
                // so peak texture memory never spikes above `maxCachedChunks` (LM03).
                const toEvict = selectChunksToEvict(
                    Array.from(this.chunks.values()),
                    nextVisible,
                    centerCx,
                    centerCy,
                    this.maxCachedChunks - 1
                );
                for (const evictKey of toEvict) {
                    this._evictChunk(evictKey);
                }
            }
            const prewarmedMem = item.isNew ? this._prewarmedStaticByKey.get(item.key) : null;
            const prewarmedReady = Boolean(
                (prewarmedMem && this._isStaticCacheComplete(prewarmedMem))
                || (item.isNew && this._pendingPrefetch?.key === item.key && this._isStaticCacheComplete(this._pendingPrefetch.staticCache))
            );
            const needsHeavy = !prewarmedReady;
            const deferStaticOverlays = needsHeavy && (useAsyncWorkers || heavyBuildsThisFrame >= fullBuildLimit);
            const entry = this._buildChunk(item.cx, item.cy, {
                deferStaticOverlays,
                asyncRequest: Boolean(useAsyncWorkers && deferStaticOverlays)
            });
            entry.sprite.visible = true;
            builtThisFrame++;
            if (needsHeavy && !deferStaticOverlays) {
                heavyBuildsThisFrame++;
            }
        }

        if (groundDirty.length > 0) {
            if (groundDirty.length > 1) {
                groundDirty.sort((a, b) => {
                    const ad = a.entry.staticDeferred ? 0 : 1;
                    const bd = b.entry.staticDeferred ? 0 : 1;
                    if (ad !== bd) return ad - bd;
                    if (ad === 0) {
                        const adx = a.cx + 0.5 - centerCx;
                        const ady = a.cy + 0.5 - centerCy;
                        const bdx = b.cx + 0.5 - centerCx;
                        const bdy = b.cy + 0.5 - centerCy;
                        return (adx * adx + ady * ady) - (bdx * bdx + bdy * bdy);
                    }
                    return (a.entry.lastRebuiltFrame ?? 0) - (b.entry.lastRebuiltFrame ?? 0);
                });
            }
            let rebuiltDirty = 0;
            for (let i = 0; i < groundDirty.length && rebuiltDirty < this.maxDirtyRebuildsPerFrame; i++) {
                const item = groundDirty[i];
                if (item.entry.staticDeferred) {
                    if (useAsyncWorkers) {
                        if (!item.entry.staticPending) {
                            this._buildChunk(item.cx, item.cy, { deferStaticOverlays: true, asyncRequest: true });
                        }
                        continue;
                    }
                    if (heavyBuildsThisFrame >= fullBuildLimit) continue;
                    this._buildChunk(item.cx, item.cy, { deferStaticOverlays: false });
                    heavyBuildsThisFrame++;
                } else if (useAsyncWorkers && !this._isStaticCacheComplete(item.entry.staticCache)) {
                    if (!item.entry.staticPending) {
                        this._buildChunk(item.cx, item.cy, { deferStaticOverlays: true, asyncRequest: true });
                    }
                    continue;
                } else {
                    if (t0 < this._repaintAfterMs) continue;
                    const from = performance.now();
                    this._buildChunk(item.cx, item.cy);
                    const ms = performance.now() - from;
                    this._repaintAfterMs = from + ms / this.repaintShare;
                }
                item.entry.sprite.visible = true;
                builtThisFrame++;
                rebuiltDirty++;
            }
        }

        this._hideChunksOutside(nextVisible);

        if (this.prefetchMargin > 0 && useAsyncWorkers) {
            const pfBounds = getVisibleChunkBounds(
                viewport,
                this.grid.width,
                this.grid.height,
                this.grid.tileSize,
                this.chunkTiles,
                this.margin + this.prefetchMargin
            );
            const maxQueued = 4;
            if (this.surfacePool.pendingCount < maxQueued) {
                const candidates = [];
                for (let cy = pfBounds.minCy; cy <= pfBounds.maxCy; cy++) {
                    for (let cx = pfBounds.minCx; cx <= pfBounds.maxCx; cx++) {
                        const key = this._chunkKey(cx, cy);
                        if (nextVisible.has(key) || this.chunks.has(key) || this._prewarmedStaticByKey.has(key) || this.surfacePool.hasPending(key)) {
                            continue;
                        }
                        const dx = cx + 0.5 - centerCx;
                        const dy = cy + 0.5 - centerCy;
                        candidates.push({ cx, cy, key, distSq: dx * dx + dy * dy });
                    }
                }
                if (candidates.length > 1) candidates.sort((a, b) => a.distSq - b.distSq);
                const hasMines = Boolean(this.grid.stripMines?.length > 0 && this.tileAtlas?.hasSprite?.("n-quarry", this.biome));
                const needBorder = Boolean(this.tileAtlas?.hasBiome?.(this.biome));
                for (let i = 0; i < candidates.length && this.surfacePool.pendingCount < maxQueued; i++) {
                    const c = candidates[i];
                    this.surfacePool.requestChunk({
                        key: c.key,
                        rect: getChunkTileRect(c.cx, c.cy, this.grid.width, this.grid.height, this.chunkTiles),
                        biome: this.biome,
                        tileSize: this.grid.tileSize,
                        needBorder,
                        needRoad: true,
                        needStripMine: hasMines,
                        priority: 0
                    });
                }
            }
        } else if (this.prefetchMargin > 0 && builtThisFrame === 0) {
            const pfBounds = getVisibleChunkBounds(
                viewport,
                this.grid.width,
                this.grid.height,
                this.grid.tileSize,
                this.chunkTiles,
                this.margin + this.prefetchMargin
            );
            if (this._pendingPrefetch) {
                const p = this._pendingPrefetch;
                const inBounds = p.cx >= pfBounds.minCx && p.cx <= pfBounds.maxCx
                    && p.cy >= pfBounds.minCy && p.cy <= pfBounds.maxCy;
                if (!inBounds || nextVisible.has(p.key) || this.chunks.has(p.key)) {
                    this._clearPendingPrefetch();
                }
            }
            if (!this._pendingPrefetch) {
                let best = null;
                let bestDistSq = Infinity;
                for (let cy = pfBounds.minCy; cy <= pfBounds.maxCy; cy++) {
                    for (let cx = pfBounds.minCx; cx <= pfBounds.maxCx; cx++) {
                        const key = this._chunkKey(cx, cy);
                        if (nextVisible.has(key) || this.chunks.has(key)) continue;
                        const dx = cx + 0.5 - centerCx;
                        const dy = cy + 0.5 - centerCy;
                        const distSq = dx * dx + dy * dy;
                        if (distSq < bestDistSq) {
                            bestDistSq = distSq;
                            best = { cx, cy, key };
                        }
                    }
                }
                if (best) {
                    this._pendingPrefetch = {
                        key: best.key,
                        cx: best.cx,
                        cy: best.cy,
                        rect: getChunkTileRect(best.cx, best.cy, this.grid.width, this.grid.height, this.chunkTiles),
                        staticCache: {}
                    };
                }
            }
            const p = this._pendingPrefetch;
            if (p) {
                const sc = p.staticCache;
                let stagedWorkDone = false;
                if (!sc.borderChecked && typeof document !== "undefined" && this.tileAtlas?.hasBiome?.(this.biome)) {
                    sc.borderStatic = prepareGroundBorderStaticChunk(this.grid, p.rect, { biome: this.biome });
                    sc.borderChecked = true;
                    if (sc.borderStatic) stagedWorkDone = true;
                }
                if (!stagedWorkDone && !sc.roadChecked && typeof document !== "undefined") {
                    const roadTex = this._createRoadTextures(p.rect);
                    sc.roadGroundTex = roadTex?.groundTex ?? null;
                    sc.roadBridgeTex = roadTex?.bridgeTex ?? null;
                    sc.roadChecked = true;
                    if (roadTex) stagedWorkDone = true;
                }
                const hasMines = Boolean(this.grid.stripMines?.length > 0 && this.tileAtlas?.hasSprite?.("n-quarry", this.biome));
                if (!stagedWorkDone && !sc.stripMineChecked) {
                    if (typeof document !== "undefined" && hasMines) {
                        sc.stripMineSurfaceTex = this._createStripMineSurfaceTexture(p.rect);
                        sc.stripMineChecked = true;
                        if (sc.stripMineSurfaceTex) stagedWorkDone = true;
                    } else {
                        sc.stripMineChecked = true;
                    }
                }
                if (!stagedWorkDone) {
                    if (this.chunks.size >= this.maxCachedChunks) {
                        const keepSet = new Set(nextVisible);
                        for (let cy = pfBounds.minCy; cy <= pfBounds.maxCy; cy++) {
                            for (let cx = pfBounds.minCx; cx <= pfBounds.maxCx; cx++) {
                                keepSet.add(this._chunkKey(cx, cy));
                            }
                        }
                        const toEvict = selectChunksToEvict(
                            Array.from(this.chunks.values()),
                            keepSet,
                            centerCx,
                            centerCy,
                            this.maxCachedChunks - 1
                        );
                        for (const evictKey of toEvict) {
                            this._evictChunk(evictKey);
                        }
                    }
                    if (this.chunks.size < this.maxCachedChunks) {
                        const pfEntry = this._buildChunk(p.cx, p.cy, { prewarmedStaticCache: sc });
                        pfEntry.sprite.visible = false;
                        this._pendingPrefetch = null;
                    }
                }
            }
        }

        return this._finishViewport(nextVisible, t0);
    }

    _hideChunksOutside(nextVisible) {
        for (const key of this.visibleSet) {
            if (!nextVisible.has(key)) {
                const prev = this.chunks.get(key);
                if (prev) prev.sprite.visible = false;
            }
        }
        this.visibleSet = nextVisible;
    }

    _finishViewport(nextVisible, t0) {
        this.stats.visibleChunks = nextVisible.size;
        this.stats.cachedChunks = this.chunks.size;
        if (this.chunks.size > this.stats.peakCachedChunks) {
            this.stats.peakCachedChunks = this.chunks.size;
        }
        this.stats.lastCullMs = typeof performance !== "undefined" ? performance.now() - t0 : 0;
        return this.stats;
    }

    /**
     * Paint for at most `paintBudgetMs`: first chunks on the screen that have no picture, then those that changed, then
     * the ring around the screen, beginning where the view is going (P08).
     */
    _paintInSteps(viewport, nextVisible, centerCx, centerCy, t0, jumped = false) {
        const moved = this._lastCenter && !jumped ? { x: centerCx - this._lastCenter.x, y: centerCy - this._lastCenter.y } : { x: 0, y: 0 };
        this._lastCenter = { x: centerCx, y: centerCy };
        const way = Math.hypot(moved.x, moved.y);
        // Two chunks ahead of the middle of the screen: what lies there comes before what lies behind
        const aimCx = centerCx + (way > 0 ? moved.x / way * 2 : 0) - 0.5;
        const aimCy = centerCy + (way > 0 ? moved.y / way * 2 : 0) - 0.5;
        const ring = this._ringAround(viewport, nextVisible, aimCx, aimCy);

        this._hideChunksOutside(nextVisible);
        const plain = new Set();
        let rough = 0;
        for (const key of nextVisible) {
            const entry = this.chunks.get(key);
            if (!entry) { plain.add(key); continue; }
            if (entry.rough) rough++;
            entry.lastUsed = this.frameSeq;
            entry.sprite.visible = true;
        }

        // All of it only while ground on the screen is missing, and more where much is: after a jump or when the view
        // zooms out a few slower pictures are better than unfinished ground (M109). The rest may come a little later
        const slower = Math.max(1, Math.min(6, (t0 - this._lastPaintMs) / (1000 / 60))); // the same share of a longer picture
        this._lastPaintMs = t0;
        const missing = (plain.size + rough) / Math.max(1, nextVisible.size);
        const share = missing > 0.3 ? 2.5 : plain.size + rough > 0 ? 1.3 : 0.7;
        const until = t0 + Math.min(MOST_PAINT_MS, this.paintBudgetMs * (jumped ? Infinity : slower * share));
        let now = performance.now();
        const began = now;
        while (now < until) {
            this._painting ??= this._nextPainting(nextVisible, plain, ring, aimCx, aimCy, t0);
            const job = this._painting;
            if (!job) break;
            // A step that took long in other chunks waits for the next picture, unless it would be the first in this one
            if (now > began && now + (this._stepMs[job.step] ?? 0) > until) break;
            const { done, value } = job.steps.next();
            const took = performance.now() - now;
            now += took;
            job.ms += took;
            this._stepMs[job.step] = (this._stepMs[job.step] ?? took) * 0.8 + took * 0.2;
            job.step++;
            if (!done) continue;
            this._painting = null;
            value.sprite.visible = nextVisible.has(job.key);
            plain.delete(job.key);
            if (job.marksOnly) this._repaintAfterMs = now + job.ms / this.repaintShare;
        }
        this._showPlainGround(plain);

        if (!this.surfacePool?.isAvailable) return;
        for (const { key, cx, cy } of ring) {
            if (this.surfacePool.pendingCount >= 4) break;
            if (this.chunks.has(key) || this._isStaticCacheComplete(this._prewarmedStaticByKey.get(key))) continue;
            this._requestStatic(key, cx, cy, 0);
        }
    }

    /**
     * Paint everything on the screen to the end, and then the ring around it for at most `ringMs` more. For moments where
     * a wait isn't seen: behind the loading picture (M109).
     */
    finishView(viewport, { ringMs = 0 } = {}) {
        this.updateViewport(viewport);
        this._dropPainting();
        const paint = ({ key, cx, cy }, visible) => {
            const entry = this.chunks.get(key);
            if (entry && !entry.rough && !this.structuralDirtyChunks.has(key)) return;
            this._buildChunk(cx, cy).sprite.visible = visible;
        };
        for (const key of this.visibleSet) paint({ key, cx: key & 0xffff, cy: key >> 16 }, true);
        this._showPlainGround(new Set());
        const until = performance.now() + ringMs;
        for (const c of this._ringAround(viewport, this.visibleSet, (viewport.x + viewport.width / 2) / (this.chunkTiles * this.grid.tileSize) - 0.5, (viewport.y + viewport.height / 2) / (this.chunkTiles * this.grid.tileSize) - 0.5)) {
            if (performance.now() >= until || this.chunks.size >= this.maxCachedChunks) break;
            paint(c, false);
        }
    }

    /** The chunks around the screen, sorted by how near they are to where the view is going. */
    _ringAround(viewport, nextVisible, aimCx, aimCy) {
        if (this.prefetchMargin <= 0) return [];
        const b = getVisibleChunkBounds(
            viewport, this.grid.width, this.grid.height, this.grid.tileSize, this.chunkTiles, this.margin + this.prefetchMargin
        );
        const ring = [];
        for (let cy = b.minCy; cy <= b.maxCy; cy++) {
            for (let cx = b.minCx; cx <= b.maxCx; cx++) {
                const key = this._chunkKey(cx, cy);
                if (!nextVisible.has(key)) ring.push({ key, cx, cy, distSq: (cx - aimCx) ** 2 + (cy - aimCy) ** 2 });
            }
        }
        return ring.sort((a, c) => a.distSq - c.distSq);
    }

    /** Choose the chunk to paint next, or null where nothing is ready or needed. */
    _nextPainting(nextVisible, plain, ring, aimCx, aimCy, nowMs) {
        const at = (key) => ({ key, cx: key & 0xffff, cy: key >> 16 });
        const near = (a, b) => (a.cx - aimCx) ** 2 + (a.cy - aimCy) ** 2 - (b.cx - aimCx) ** 2 - (b.cy - aimCy) ** 2;
        const empty = [...plain].map(at).sort(near);
        for (const c of empty) {
            if (this._staticReady(c)) return this._startPainting(c, nextVisible, null);
        }
        // Better the ground without its soft edges and roads than a plain colour until the worker is done
        if (empty.length > 0) return this._startPainting(empty[0], nextVisible, null, { light: true });
        const changed = [];
        for (const key of nextVisible) {
            if (this.chunks.has(key) && (this.dirtyChunks.has(key) || this.structuralDirtyChunks.has(key))) changed.push(at(key));
        }
        // Other ground first, then new marks, and of those the one that has waited longest
        const marks = (c) => (this.structuralDirtyChunks.has(c.key) || this.chunks.get(c.key).staticDeferred || this.chunks.get(c.key).rough ? 0 : 1);
        changed.sort((a, b) => marks(a) - marks(b) || (marks(a) === 0 ? near(a, b) : 0) || this.chunks.get(a.key).lastRebuiltFrame - this.chunks.get(b.key).lastRebuiltFrame);
        for (const c of changed) {
            const marksOnly = marks(c) === 1;
            if (marksOnly && nowMs < this._repaintAfterMs) break;
            if (this._staticReady(c)) return this._startPainting(c, nextVisible, null, { marksOnly });
        }
        for (const c of ring) {
            if (this.chunks.has(c.key) && !this.structuralDirtyChunks.has(c.key)) continue;
            if (!this.chunks.has(c.key) && !this._isStaticCacheComplete(this._prewarmedStaticByKey.get(c.key)) && this.surfacePool?.isAvailable) continue;
            if (this._staticReady(c)) return this._startPainting(c, nextVisible, ring);
        }
        return null;
    }

    /** Whether the worker has done its part of a chunk. Asks for it where it hasn't. Without a worker the part is done here. */
    _staticReady({ key, cx, cy }) {
        if (!this.surfacePool?.isAvailable) return true;
        const entry = this.chunks.get(key);
        if (entry && this.structuralDirtyChunks.has(key)) {
            // The ground itself changed, so what is stored for it is out of date; the picture on the screen stays
            this._clearEntryStaticCache(entry);
            this.structuralDirtyChunks.delete(key);
            this.dirtyChunks.add(key);
            entry.staticDeferred = true;
        }
        if (!entry) this.structuralDirtyChunks.delete(key); // nothing older than that change is stored
        const stored = this._prewarmedStaticByKey.get(key);
        if (entry && stored && !this._isStaticCacheComplete(entry.staticCache)) {
            this._clearEntryStaticCache(entry);
            entry.staticCache = stored;
            this._prewarmedStaticByKey.delete(key);
        }
        const cache = entry ? entry.staticCache : stored;
        if (this._isStaticCacheComplete(cache)) return true;
        this._requestStatic(key, cx, cy, 1);
        return false;
    }

    _requestStatic(key, cx, cy, priority) {
        this.surfacePool.requestChunk({
            key,
            rect: getChunkTileRect(cx, cy, this.grid.width, this.grid.height, this.chunkTiles),
            biome: this.biome,
            tileSize: this.grid.tileSize,
            needBorder: Boolean(this.tileAtlas?.hasBiome?.(this.biome)),
            needRoad: true,
            needStripMine: Boolean(this.grid.stripMines?.length > 0 && this.tileAtlas?.hasSprite?.("n-quarry", this.biome)),
            priority
        });
    }

    /** Make room for a chunk and begin with it. For a chunk of the ring nothing on the screen or in the ring gives way. */
    _startPainting({ key, cx, cy }, nextVisible, ring, { marksOnly = false, light = false } = {}) {
        if (!this.chunks.has(key) && this.chunks.size >= this.maxCachedChunks) {
            const keep = ring ? new Set([...nextVisible, ...ring.map((c) => c.key)]) : nextVisible;
            for (const old of selectChunksToEvict([...this.chunks.values()], keep, cx, cy, this.maxCachedChunks - 1)) {
                this._evictChunk(old);
            }
            if (ring && this.chunks.size >= this.maxCachedChunks) return null;
        }
        const job = { key, cx, cy, ms: 0, step: 0, marksOnly, scratch: this.stepScratch, texture: null, staticCache: null, steps: null };
        job.steps = this._paintChunk(cx, cy, { job, deferStaticOverlays: light });
        return job;
    }

    /** Forget a chunk that is half painted: its ground changed, or it is no longer wanted. */
    _dropPainting() {
        const job = this._painting;
        if (!job) return;
        this._painting = null;
        job.steps.return();
        if (job.texture) this._keepSpareTexture(job.texture);
        const entry = this.chunks.get(job.key);
        if (entry) this.dirtyChunks.add(job.key);
        else if (job.staticCache) this._clearStaticCacheObject(job.staticCache);
    }

    /**
     * The tiles of plain ground below the dots of `_plainMap`, so that it has the grain of the real ground (M109).
     * Chunks without water share one picture; where water shows from below each tile of land has its own sprite.
     */
    _plainTiles(rect) {
        const { tiles, width, tileSize, seed = 0 } = this.grid;
        const versions = Math.max(1, this.tileAtlas.frameCount(this.biome, "ground"));
        const under = new PIXI.Container();
        const size = this.chunkTiles;
        let wet = false;
        for (let y = 0; y < rect.height && !wet; y++) {
            for (let x = 0; x < rect.width && !wet; x++) wet = tiles[(rect.y0 + y) * width + rect.x0 + x] === TERRAIN.WATER;
        }
        const whole = !wet && rect.width === size && rect.height === size;
        const lay = (to, x0, y0, w, h) => {
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    if (wet && tiles[(y0 + y) * width + x0 + x] === TERRAIN.WATER) continue;
                    const texture = this.tileAtlas.getTexture(this.biome, "ground", plainVersion(x0 + x, y0 + y, versions, seed));
                    if (!texture) continue;
                    const tile = new PIXI.Sprite({ texture });
                    tile.position.set(x * tileSize, y * tileSize);
                    tile.setSize(tileSize);
                    to.addChild(tile);
                }
            }
        };
        if (!whole) {
            lay(under, rect.x0, rect.y0, rect.width, rect.height);
        } else if (!this._plainTilesTexture) {
            const all = new PIXI.Container();
            lay(all, 0, 0, size, size);
            this._plainTilesTexture = PIXI.RenderTexture.create({ width: size * tileSize, height: size * tileSize, resolution: 1 });
            this.renderer.render({ container: all, target: this._plainTilesTexture, clear: true });
            all.destroy({ children: true });
        }
        if (whole) under.addChild(new PIXI.Sprite({ texture: this._plainTilesTexture }));
        under.addChild(...this._createPatches(rect, rect.width * tileSize, rect.height * tileSize));
        return under;
    }

    /** The whole map with one dot for each tile, to stand in for chunks that aren't painted yet. Null where there is no art. */
    _plainMap() {
        if (this._plainMapTexture || !this.tileAtlas?.hasBiome?.(this.biome) || typeof document === "undefined") return this._plainMapTexture;
        const { tiles, width, height } = this.grid;
        const colors = GROUND_BORDER_PALETTES[this.biome] || GROUND_BORDER_PALETTES.temperate;
        const water = (BIOME_PALETTES[this.biome] || BIOME_PALETTES.temperate)[TERRAIN.WATER].base;
        const pixels = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < width * height; i++) {
            const t = tiles[i];
            if (t === TERRAIN.WATER && this.waterAnimated) continue; // the moving water shows from below
            if (t === TERRAIN.GROUND || t === TERRAIN.TREES || t === TERRAIN.CRYSTAL) continue; // the ground tiles show from below
            const [r, g, b] = t === TERRAIN.WATER ? [water >> 16, (water >> 8) & 255, water & 255]
                : t === TERRAIN.SHORE ? colors.shore
                    : t === TERRAIN.EARTH ? colors.earth
                        : t === TERRAIN.ROAD || t === TERRAIN.CLIFF || t === TERRAIN.BRIDGE ? colors.rock : colors.ground;
            pixels[i * 4] = r;
            pixels[i * 4 + 1] = g;
            pixels[i * 4 + 2] = b;
            pixels[i * 4 + 3] = t === TERRAIN.WATER ? 255 : 215; // a little of the grain below shows through
        }
        this._plainMapTexture = this._pixelsToTexture(pixels, width, height, "linear");
        return this._plainMapTexture;
    }

    _clearPlainMap() {
        this._showPlainGround(new Set());
        this._plainMapTexture?.destroy(true);
        this._plainMapTexture = null;
        this._plainTilesTexture?.destroy(true);
        this._plainTilesTexture = null;
    }

    _plainGroundTint() {
        if (this._plainMapTexture) return this.tint;
        const palette = BIOME_PALETTES[this.biome] || BIOME_PALETTES.temperate;
        return multiplyTint(palette[TERRAIN.GROUND].base, this.tint);
    }

    /** Plain ground for exactly these chunks. */
    _showPlainGround(keys) {
        const map = keys.size > 0 ? this._plainMap() : null;
        for (const [key, picture] of this._plainGround) {
            if (keys.has(key)) continue;
            picture.cut?.destroy(false); // only the cutout, the map itself stays
            picture.destroy({ children: true });
            this._plainGround.delete(key);
        }
        for (const key of keys) {
            if (this._plainGround.has(key)) continue;
            const { tileSize } = this.grid;
            const rect = getChunkTileRect(key & 0xffff, key >> 16, this.grid.width, this.grid.height, this.chunkTiles);
            const cut = map
                ? new PIXI.Texture({ source: map.source, frame: new PIXI.Rectangle(rect.x0, rect.y0, rect.width, rect.height) })
                : null;
            const sprite = new PIXI.Sprite({ texture: cut ?? PIXI.Texture.WHITE, roundPixels: true });
            sprite.setSize(rect.width * tileSize, rect.height * tileSize);
            const picture = map ? this._plainTiles(rect) : new PIXI.Container();
            picture.cut = cut;
            picture.addChild(sprite);
            picture.tint = this._plainGroundTint();
            picture.x = rect.x0 * tileSize;
            picture.y = rect.y0 * tileSize;
            this.groundLayer.addChild(picture);
            this._plainGround.set(key, picture);
        }
    }

    _evictChunk(key) {
        if (this._painting?.key === key) this._dropPainting();
        const entry = this.chunks.get(key);
        if (!entry) return;
        this._clearEntryStaticCache(entry);
        if (entry.sprite.parent) {
            entry.sprite.parent.removeChild(entry.sprite);
        }
        entry.sprite.destroy();
        this._keepSpareTexture(entry.texture);
        this.chunks.delete(key);
        this.dirtyChunks.delete(key);
        this.structuralDirtyChunks.delete(key);
        this.stats.evictions++;
    }

    getStats() {
        return { ...this.stats };
    }

    clearChunks() {
        this._dropPainting();
        this._clearPlainMap();
        this._lastCenter = null;
        this._clearPendingPrefetch();
        this._clearPrewarmedStatic();
        for (const entry of this.chunks.values()) {
            this._clearEntryStaticCache(entry);
            if (entry.sprite.parent) {
                entry.sprite.parent.removeChild(entry.sprite);
            }
            entry.sprite.destroy();
            entry.texture.destroy(true);
        }
        this.chunks.clear();
        this.dirtyChunks.clear();
        this.structuralDirtyChunks.clear();
        this.visibleSet.clear();
        this.stats.cachedChunks = 0;
        this.stats.visibleChunks = 0;
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.renderer?.runners?.contextChange.remove(this);
        this.clearChunks();
        this.surfacePool?.destroy();
        this.surfacePool = null;
        this.waterSurface?.destroy();
        this.grain.destroy();
        this.waterSurface = null;
        for (const texture of this._wornPatches?.values() ?? []) texture?.destroy(true);
        this._wornPatches = null;
        if (this._driftTexture !== PIXI.Texture.EMPTY) this._driftTexture?.destroy(true);
        this.patches?.texture.destroy(true);
        this.patches = null;
        this.scratch.destroy();
        this.scratch = null;
        this.stepScratch.destroy();
        this.stepScratch = null;
        for (const spare of this._spareTextures) spare.destroy(true);
        this._spareTextures.length = 0;
        if (this.container.parent) {
            this.container.parent.removeChild(this.container);
        }
        this.container.destroy({ children: true });
        this.waterLayer = null;
        this.groundLayer = null;
        this.container = null;
        this.renderer = null;
        this.grid = null;
    }
}
