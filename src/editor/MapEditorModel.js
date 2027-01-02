/**
 * Pure deterministic model for the in-browser map editor (M10 / Q20).
 *
 * Manages terrain painting, crystal fields, diesel seeps, marine oil seeps,
 * player starting positions, props, undo/redo history, DS15 autotiling (M03),
 * validation, M09 save/load JSON round-tripping, and playable `mapData` export.
 *
 * Zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE, TERRAIN, TileMap, WATER_DEPTH } from "../map/TileMap.js";
import { createDieselSeep, createMarineOilSeep, createWildHerd } from "../map/mapFeatures.js";
import { createStripMineSite } from "../map/stripMines.js";
import { assignDistrictPockets, oilBasinSeepTiles } from "../map/miningDistricts.js";
import { loadMapFile, saveMapFile } from "../map/mapFormat.js";
import { START_CRYSTAL_CLEAR_RADIUS } from "../mapgen/ResourcePlacer.js";
import { resolveAutotileGrid } from "../mapgen/AutoTiler.js";

export const EDITOR_BIOMES = Object.freeze(["temperate", "desert", "winter", "wetland"]);
export const BRUSH_SIZES = Object.freeze([1, 2, 3, 5]);
export const MAX_UNDO_DEPTH = 30;

export const MAP_PRESET_SIZES = Object.freeze([
    Object.freeze({ label: "32×32", width: 32, height: 32 }),
    Object.freeze({ label: "48×36", width: 48, height: 36 }),
    Object.freeze({ label: "64×48", width: 64, height: 48 }),
    Object.freeze({ label: "96×64", width: 96, height: 64 })
]);

export const EDITOR_TOOLS = Object.freeze({
    ground: Object.freeze({ id: "ground", label: "Ground", category: "terrain", terrain: TERRAIN.GROUND, swatch: "#5A6648" }),
    earth: Object.freeze({ id: "earth", label: "Earth", category: "terrain", terrain: TERRAIN.EARTH, swatch: "#6A5E4B" }),
    road: Object.freeze({ id: "road", label: "Road", category: "terrain", terrain: TERRAIN.ROAD, swatch: "#5C6268" }),
    water: Object.freeze({ id: "water", label: "Water", category: "terrain", terrain: TERRAIN.WATER, swatch: "#33505A" }),
    "water-shallow": Object.freeze({ id: "water-shallow", label: "Shallow", category: "terrain", terrain: TERRAIN.WATER, waterDepth: WATER_DEPTH.SHALLOW, swatch: "#5C98A0" }),
    "water-middle": Object.freeze({ id: "water-middle", label: "Mid Water", category: "terrain", terrain: TERRAIN.WATER, waterDepth: WATER_DEPTH.MIDDLE, swatch: "#33505A" }),
    "water-deep": Object.freeze({ id: "water-deep", label: "Deep Water", category: "terrain", terrain: TERRAIN.WATER, waterDepth: WATER_DEPTH.DEEP, swatch: "#1B2E36" }),
    shore: Object.freeze({ id: "shore", label: "Shore", category: "terrain", terrain: TERRAIN.SHORE, swatch: "#786F5B" }),
    cliff: Object.freeze({ id: "cliff", label: "Cliff", category: "terrain", terrain: TERRAIN.CLIFF, swatch: "#383530" }),
    trees: Object.freeze({ id: "trees", label: "Trees", category: "terrain", terrain: TERRAIN.TREES, swatch: "#3B5E2B" }),
    bridge: Object.freeze({ id: "bridge", label: "Bridge", category: "terrain", terrain: TERRAIN.BRIDGE, swatch: "#7F7058" }),
    "crystal-green": Object.freeze({ id: "crystal-green", label: "Crystal", category: "resource", resourceType: "green", swatch: "#4CB8FF" }),
    "crystal-blue": Object.freeze({ id: "crystal-blue", label: "Rich Crystal", category: "resource", resourceType: "blue", swatch: "#7B61FF" }),
    "steel-mine": Object.freeze({ id: "steel-mine", label: "Steel Pit", category: "resource", resourceType: "steel", swatch: "#6E9BB8" }),
    "concrete-mine": Object.freeze({ id: "concrete-mine", label: "Concrete Pit", category: "resource", resourceType: "concrete", swatch: "#94A3B8" }),
    "copper-mine": Object.freeze({ id: "copper-mine", label: "Copper Pit", category: "resource", resourceType: "copper", swatch: "#D97B4F" }),
    "ironstone-district": Object.freeze({ id: "ironstone-district", label: "Ironstone", category: "resource", district: "ironstone", swatch: "#A0522D" }),
    "copper-district": Object.freeze({ id: "copper-district", label: "Copper Mountain", category: "resource", district: "copper", swatch: "#8A8F98" }),
    "oil-district": Object.freeze({ id: "oil-district", label: "Oil Basin", category: "resource", district: "oil", swatch: "#E8DCC0" }),
    "diesel-seep": Object.freeze({ id: "diesel-seep", label: "Diesel Seep", category: "resource", swatch: "#D97706" }),
    "marine-seep": Object.freeze({ id: "marine-seep", label: "Marine Seep", category: "resource", swatch: "#38BDF8" }),
    "wild-herd": Object.freeze({ id: "wild-herd", label: "Wild Herd", category: "resource", resourceType: "food", swatch: "#EAB308" }),
    start: Object.freeze({ id: "start", label: "Start Pos", category: "object", swatch: "#2E86DE" }),
    "prop-rock": Object.freeze({ id: "prop-rock", label: "Rock Prop", category: "object", propKind: "rock", swatch: "#6B7280" }),
    "prop-tree": Object.freeze({ id: "prop-tree", label: "Tree Prop", category: "object", propKind: "tree", swatch: "#2D6A4F" }),
    "prop-ruin": Object.freeze({ id: "prop-ruin", label: "Ruin Prop", category: "object", propKind: "ruin", swatch: "#9CA3AF" }),
    "prop-crate": Object.freeze({ id: "prop-crate", label: "Crate Prop", category: "object", propKind: "crate", swatch: "#C59B38" }),
    erase: Object.freeze({ id: "erase", label: "Eraser", category: "utility", swatch: "#E74C3C" })
});

function keyOf(x, y) {
    return `${x},${y}`;
}

function clampInt(val, min, max) {
    return Math.max(min, Math.min(max, Math.trunc(val)));
}

function brushOffsets(brushSize) {
    const size = Math.max(1, Math.trunc(brushSize || 1));
    const start = -Math.floor((size - 1) / 2);
    const out = [];
    for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
            out.push([start + dx, start + dy]);
        }
    }
    return out;
}

function cloneObj(val) {
    return JSON.parse(JSON.stringify(val));
}

export class MapEditorModel {
    constructor({
        name = "Custom Skirmish",
        width = 48,
        height = 36,
        biome = "temperate",
        tileSize = DEFAULT_TILE_SIZE
    } = {}) {
        const safeBiome = EDITOR_BIOMES.includes(biome) ? biome : "temperate";
        this.name = String(name || "Custom Skirmish").trim() || "Custom Skirmish";
        this.tileMap = new TileMap({
            width: Math.max(8, Math.trunc(width)),
            height: Math.max(8, Math.trunc(height)),
            biome: safeBiome,
            tileSize
        });
        this.tileMap.terrain.fill(TERRAIN.GROUND);
        this.resources = new Map();
        this.startingPositions = [];
        this.props = [];
        this.stripMines = [];
        this.dieselSeeps = [];
        this.marineOilSeeps = [];
        this.wildHerds = [];
        this.blossomTrees = [];
        this.bolideCraters = [];
        this.undoStack = [];
        this.redoStack = [];
        this.revision = 0;
    }

    get width() {
        return this.tileMap.width;
    }

    get height() {
        return this.tileMap.height;
    }

    get biome() {
        return this.tileMap.biome;
    }

    get tileSize() {
        return this.tileMap.tileSize;
    }

    inBounds(tx, ty) {
        return tx >= 0 && tx < this.width && ty >= 0 && ty < this.height;
    }

    setName(name) {
        this.name = String(name || "").trim() || "Custom Skirmish";
        this.revision++;
    }

    setBiome(biome) {
        if (!EDITOR_BIOMES.includes(biome)) return false;
        if (this.tileMap.biome === biome) return false;
        this.beginStroke();
        this.tileMap.biome = biome;
        this.revision++;
        return true;
    }

    /** Push a snapshot before modifying so the stroke can be undone cleanly. */
    beginStroke() {
        this.undoStack.push(this.toMapFileJson());
        if (this.undoStack.length > MAX_UNDO_DEPTH) {
            this.undoStack.shift();
        }
        this.redoStack = [];
    }

    undo() {
        if (this.undoStack.length === 0) return false;
        this.redoStack.push(this.toMapFileJson());
        const prevJson = this.undoStack.pop();
        this._applySnapshot(prevJson);
        return true;
    }

    redo() {
        if (this.redoStack.length === 0) return false;
        this.undoStack.push(this.toMapFileJson());
        const nextJson = this.redoStack.pop();
        this._applySnapshot(nextJson);
        return true;
    }

    _applySnapshot(json) {
        const loaded = MapEditorModel.fromMapFileJson(json);
        this.name = loaded.name;
        this.tileMap = loaded.tileMap;
        this.resources = loaded.resources;
        this.startingPositions = loaded.startingPositions;
        this.props = loaded.props;
        this.stripMines = loaded.stripMines;
        this.dieselSeeps = loaded.dieselSeeps;
        this.marineOilSeeps = loaded.marineOilSeeps;
        this.wildHerds = loaded.wildHerds;
        this.blossomTrees = loaded.blossomTrees;
        this.bolideCraters = loaded.bolideCraters;
        this.revision++;
    }

    /** Resize canvas preserving overlapping terrain and objects. */
    resize(newWidth, newHeight) {
        const w = Math.max(8, Math.trunc(newWidth));
        const h = Math.max(8, Math.trunc(newHeight));
        if (w === this.width && h === this.height) return false;
        this.beginStroke();

        const next = new TileMap({ width: w, height: h, biome: this.biome, tileSize: this.tileSize });
        next.terrain.fill(TERRAIN.GROUND);
        const copyW = Math.min(this.width, w);
        const copyH = Math.min(this.height, h);
        for (let y = 0; y < copyH; y++) {
            for (let x = 0; x < copyW; x++) {
                next.setTerrain(x, y, this.tileMap.getTerrain(x, y));
                next.elevation[y * w + x] = this.tileMap.elevation[y * this.width + x];
                next.flags[y * w + x] = this.tileMap.flags[y * this.width + x];
                next.waterDepth[y * w + x] = this.tileMap.waterDepth[y * this.width + x];
            }
        }
        this.tileMap = next;

        const nextRes = new Map();
        for (const [k, node] of this.resources.entries()) {
            if (node.x < w && node.y < h) nextRes.set(k, node);
        }
        this.resources = nextRes;
        this.startingPositions = this.startingPositions.filter((s) => s.x < w && s.y < h);
        this.props = this.props.filter((p) => p.x < w && p.y < h);
        this.stripMines = this.stripMines.filter((s) => s.x + s.width <= w && s.y + s.height <= h);
        this.dieselSeeps = this.dieselSeeps.filter((s) => s.x < w && s.y < h);
        this.marineOilSeeps = this.marineOilSeeps.filter((s) => s.x + s.width <= w && s.y + s.height <= h);
        this.wildHerds = this.wildHerds.filter((s) => s.x < w && s.y < h);
        this.blossomTrees = this.blossomTrees.filter((t) => t.x < w && t.y < h);
        this.bolideCraters = this.bolideCraters.filter((c) => c.x + c.width <= w && c.y + c.height <= h);
        this.revision++;
        return true;
    }

    clear() {
        this.beginStroke();
        this.tileMap.terrain.fill(TERRAIN.GROUND);
        this.tileMap.elevation.fill(0);
        this.tileMap.flags.fill(0);
        this.tileMap.waterDepth.fill(WATER_DEPTH.NONE);
        this.resources.clear();
        this.startingPositions = [];
        this.props = [];
        this.stripMines = [];
        this.dieselSeeps = [];
        this.marineOilSeeps = [];
        this.wildHerds = [];
        this.blossomTrees = [];
        this.bolideCraters = [];
        this.revision++;
    }

    /** Dig a 12x12 pit of `resourceType` centred on `(cx, cy)`, replacing pits it overlaps. */
    placePit(resourceType, cx, cy, pocketCount = 2) {
        const pitW = Math.min(12, this.width);
        const pitH = Math.min(12, this.height);
        const px = clampInt(cx - Math.floor(pitW / 2), 0, Math.max(0, this.width - pitW));
        const py = clampInt(cy - Math.floor(pitH / 2), 0, Math.max(0, this.height - pitH));
        for (let y = py; y < py + pitH; y++) {
            for (let x = px; x < px + pitW; x++) {
                if (this.tileMap.getTerrain(x, y) === TERRAIN.WATER || this.tileMap.getTerrain(x, y) === TERRAIN.CLIFF) {
                    this.tileMap.setTerrain(x, y, TERRAIN.GROUND);
                }
                this.resources.delete(keyOf(x, y));
            }
        }
        this.stripMines = this.stripMines.filter(
            (s) => (s.x + s.width <= px || px + pitW <= s.x || s.y + s.height <= py || py + pitH <= s.y)
        );
        const site = createStripMineSite({
            id: `${resourceType}-ed-${px}-${py}`,
            x: px,
            y: py,
            width: pitW,
            height: pitH,
            resourceType,
            expansion: resourceType === "copper",
            lobeMode: resourceType === "concrete" ? "canyon" : "wings",
            rampCount: 1,
            pocketCount
        });
        this.stripMines.push(site);
        return site;
    }

    /**
     * Place a whole mining district (M53): ironstone (an iron ore pit and a
     * limestone pit side by side), a copper mountain, or an oil basin (three
     * seeps and a limestone pit at its edge). Its patches take the district's shares.
     */
    placeDistrict(kind, cx, cy) {
        const districtId = `${kind}-ed-${cx}-${cy}`;
        if (kind === "ironstone") {
            const pits = [this.placePit("steel", cx - 7, cy, 3), this.placePit("concrete", cx + 7, cy, 3)];
            for (const pit of pits) pit.districtId = districtId;
            assignDistrictPockets(pits, "ironstone");
            return true;
        }
        if (kind === "copper") {
            const pit = this.placePit("copper", cx, cy, 4);
            pit.districtId = districtId;
            assignDistrictPockets([pit], "copper");
            return true;
        }
        if (kind === "oil") {
            const pit = this.placePit("concrete", cx, cy + 14, 2);
            pit.districtId = districtId;
            assignDistrictPockets([pit], "oil");
            for (const [k, tile] of oilBasinSeepTiles({ centerX: cx, centerY: cy }).entries()) {
                if (!this.inBounds(tile.x, tile.y)) continue;
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (!this.inBounds(tile.x + dx, tile.y + dy)) continue;
                        this.tileMap.setTerrain(tile.x + dx, tile.y + dy, TERRAIN.GROUND);
                        this.resources.delete(keyOf(tile.x + dx, tile.y + dy));
                    }
                }
                this.dieselSeeps = this.dieselSeeps.filter((seep) => !(seep.x === tile.x && seep.y === tile.y));
                const seep = createDieselSeep({ id: `${districtId}-seep-${k}`, x: tile.x, y: tile.y });
                seep.districtId = districtId;
                this.dieselSeeps.push(seep);
            }
            return true;
        }
        return false;
    }

    /**
     * Apply the active editor tool at tile `(tx, ty)`.
     * Returns `true` if the map state changed.
     */
    paintAt(tx, ty, { tool = "ground", brushSize = 1, playerSlot = 1 } = {}) {
        const cx = Math.trunc(tx);
        const cy = Math.trunc(ty);
        if (!this.inBounds(cx, cy)) return false;

        const spec = EDITOR_TOOLS[tool] || EDITOR_TOOLS.ground;
        let changed = false;

        if (spec.category === "terrain") {
            for (const [ox, oy] of brushOffsets(brushSize)) {
                const x = cx + ox;
                const y = cy + oy;
                if (!this.inBounds(x, y)) continue;
                if (this.tileMap.getTerrain(x, y) !== spec.terrain) {
                    this.tileMap.setTerrain(x, y, spec.terrain);
                    changed = true;
                }
                if (spec.waterDepth) {
                    const prevDepth = this.tileMap.waterDepth[this.tileMap.index(x, y)];
                    if (prevDepth !== spec.waterDepth) {
                        this.tileMap.setWaterDepth(x, y, spec.waterDepth);
                        changed = true;
                    }
                }
                if (this.resources.delete(keyOf(x, y))) {
                    changed = true;
                }
            }
        } else if (tool === "crystal-green" || tool === "crystal-blue") {
            const rich = tool === "crystal-blue";
            for (const [ox, oy] of brushOffsets(brushSize)) {
                const x = cx + ox;
                const y = cy + oy;
                if (!this.inBounds(x, y)) continue;
                const cur = this.tileMap.getTerrain(x, y);
                if (cur === TERRAIN.WATER || cur === TERRAIN.CLIFF) continue;
                this.tileMap.setTerrain(x, y, TERRAIN.CRYSTAL);
                this.resources.set(keyOf(x, y), {
                    x,
                    y,
                    type: rich ? "blue" : "green",
                    rich,
                    amount: rich ? 200 : 120
                });
                changed = true;
            }
        } else if (spec.district) {
            changed = this.placeDistrict(spec.district, cx, cy);
        } else if (tool === "steel-mine" || tool === "concrete-mine" || tool === "copper-mine") {
            this.placePit(spec.resourceType, cx, cy);
            changed = true;
        } else if (tool === "wild-herd") {
            const hx = clampInt(cx, 0, Math.max(0, this.width - 2));
            const hy = clampInt(cy, 0, Math.max(0, this.height - 2));
            for (let y = hy; y < hy + 2; y++) {
                for (let x = hx; x < hx + 2; x++) {
                    if (!this.inBounds(x, y)) continue;
                    this.tileMap.setTerrain(x, y, TERRAIN.GROUND);
                    this.resources.delete(keyOf(x, y));
                }
            }
            this.wildHerds = this.wildHerds.filter((h) => !(h.x === hx && h.y === hy));
            this.wildHerds.push(createWildHerd({ id: `herd-ed-${hx}-${hy}`, x: hx, y: hy }));
            changed = true;
        } else if (tool === "diesel-seep") {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const x = cx + dx;
                    const y = cy + dy;
                    if (!this.inBounds(x, y)) continue;
                    this.tileMap.setTerrain(x, y, TERRAIN.GROUND);
                    this.resources.delete(keyOf(x, y));
                }
            }
            this.dieselSeeps = this.dieselSeeps.filter((s) => !(s.x === cx && s.y === cy));
            this.dieselSeeps.push(createDieselSeep({ id: `diesel-ed-${cx}-${cy}`, x: cx, y: cy }));
            changed = true;
        } else if (tool === "marine-seep") {
            const sx = clampInt(cx - 1, 1, Math.max(1, this.width - 5));
            const sy = clampInt(cy - 1, 1, Math.max(1, this.height - 5));
            const bx = clampInt(sx - 1, 0, Math.max(0, this.width - 6));
            const by = clampInt(sy - 1, 0, Math.max(0, this.height - 6));
            const bw = Math.min(6, this.width - bx);
            const bh = Math.min(6, this.height - by);
            for (let y = by; y < by + bh; y++) {
                for (let x = bx; x < bx + bw; x++) {
                    const inCore = x >= sx && x < sx + 4 && y >= sy && y < sy + 4;
                    this.tileMap.setTerrain(x, y, inCore ? TERRAIN.WATER : TERRAIN.SHORE);
                    this.resources.delete(keyOf(x, y));
                }
            }
            this.marineOilSeeps = this.marineOilSeeps.filter(
                (s) => Math.abs(s.x - sx) >= 3 || Math.abs(s.y - sy) >= 3
            );
            this.marineOilSeeps.push(createMarineOilSeep({
                id: `marine-ed-${sx}-${sy}`,
                x: sx,
                y: sy,
                width: Math.min(4, this.width - sx),
                height: Math.min(4, this.height - sy),
                waterBody: { x: bx, y: by, width: bw, height: bh },
                shoreLanding: { x: Math.max(0, bx), y: clampInt(sy + 1, 0, this.height - 1) },
                discovered: true
            }));
            changed = true;
        } else if (tool === "start") {
            const slot = clampInt(playerSlot || 1, 1, 8);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const x = cx + dx;
                    const y = cy + dy;
                    if (!this.inBounds(x, y)) continue;
                    this.tileMap.setTerrain(x, y, TERRAIN.GROUND);
                    this.resources.delete(keyOf(x, y));
                }
            }
            this.startingPositions = this.startingPositions.filter((s) => s.player !== slot);
            this.startingPositions.push({ player: slot, playerId: slot - 1, x: cx, y: cy });
            this.startingPositions.sort((a, b) => a.player - b.player);
            changed = true;
        } else if (spec.propKind) {
            this.props = this.props.filter((p) => !(p.x === cx && p.y === cy));
            this.props.push({
                id: `prop-${spec.propKind}-${cx}-${cy}`,
                kind: spec.propKind,
                x: cx,
                y: cy
            });
            changed = true;
        } else if (tool === "erase") {
            for (const [ox, oy] of brushOffsets(brushSize)) {
                const x = cx + ox;
                const y = cy + oy;
                if (!this.inBounds(x, y)) continue;
                if (this.tileMap.getTerrain(x, y) !== TERRAIN.GROUND) {
                    this.tileMap.setTerrain(x, y, TERRAIN.GROUND);
                    changed = true;
                }
                if (this.resources.delete(keyOf(x, y))) changed = true;
                const prevProps = this.props.length;
                this.props = this.props.filter((p) => !(p.x === x && p.y === y));
                if (this.props.length !== prevProps) changed = true;
                const prevStarts = this.startingPositions.length;
                this.startingPositions = this.startingPositions.filter((s) => !(s.x === x && s.y === y));
                if (this.startingPositions.length !== prevStarts) changed = true;
                const prevDiesel = this.dieselSeeps.length;
                this.dieselSeeps = this.dieselSeeps.filter((s) => !(s.x === x && s.y === y));
                if (this.dieselSeeps.length !== prevDiesel) changed = true;
                const prevMines = this.stripMines.length;
                this.stripMines = this.stripMines.filter(
                    (s) => !(x >= s.x && x < s.x + s.width && y >= s.y && y < s.y + s.height)
                );
                if (this.stripMines.length !== prevMines) changed = true;
                const prevHerds = this.wildHerds.length;
                this.wildHerds = this.wildHerds.filter(
                    (h) => !(x >= h.x && x < h.x + (h.width || 2) && y >= h.y && y < h.y + (h.height || 2))
                );
                if (this.wildHerds.length !== prevHerds) changed = true;
                const prevMarine = this.marineOilSeeps.length;
                this.marineOilSeeps = this.marineOilSeeps.filter(
                    (s) => !(x >= s.x && x < s.x + s.width && y >= s.y && y < s.y + s.height)
                );
                if (this.marineOilSeeps.length !== prevMarine) changed = true;
            }
        }

        if (changed) this.revision++;
        return changed;
    }

    /** Compute DS15 autotiled transitions using M03 `resolveAutotileGrid`. */
    getAutotileGrid() {
        return resolveAutotileGrid({
            width: this.width,
            height: this.height,
            tiles: this.tileMap.terrain,
            flags: this.tileMap.flags,
            biome: this.biome
        });
    }

    /** Check whether the map is ready to launch into a playable match. */
    validate() {
        const errors = [];
        const warnings = [];
        if (this.startingPositions.length < 2) {
            errors.push("Place at least 2 player starting positions to play.");
        }
        for (const s of this.startingPositions) {
            if (!this.inBounds(s.x, s.y)) {
                errors.push(`Start P${s.player} is out of bounds.`);
                continue;
            }
            const t = this.tileMap.getTerrain(s.x, s.y);
            if (t === TERRAIN.WATER || t === TERRAIN.CLIFF) {
                errors.push(`Start P${s.player} cannot sit on water or cliff.`);
            }
        }
        if (this.resources.size === 0 && this.dieselSeeps.length === 0 && this.marineOilSeeps.length === 0) {
            warnings.push("No crystal fields or oil seeps placed yet.");
        }
        for (const s of this.startingPositions) {
            if (!this.inBounds(s.x, s.y)) continue;
            for (const node of this.resources.values()) {
                if (Math.hypot(node.x - s.x, node.y - s.y) < START_CRYSTAL_CLEAR_RADIUS) {
                    warnings.push(`Crystal within ${START_CRYSTAL_CLEAR_RADIUS} tiles of Start P${s.player} leaves little room for the base.`);
                    break;
                }
            }
        }
        return {
            valid: errors.length === 0,
            errors,
            warnings
        };
    }

    /** Serialize to M09 versioned RLE JSON map file format. */
    toMapFileJson() {
        const resourceList = [...this.resources.values()];
        return saveMapFile({
            tileMap: this.tileMap,
            resources: resourceList.length > 0 ? [resourceList] : [],
            stripMines: this.stripMines,
            dieselSeeps: this.dieselSeeps,
            marineOilSeeps: this.marineOilSeeps,
            wildHerds: this.wildHerds,
            blossomTrees: this.blossomTrees,
            bolideCraters: this.bolideCraters,
            startingPositions: this.startingPositions,
            props: this.props,
            meta: {
                name: this.name,
                biome: this.biome,
                climate: this.biome,
                maxPlayers: Math.max(2, this.startingPositions.length),
                editorVersion: 1
            }
        });
    }

    /** Restore a `MapEditorModel` from an M09 JSON map file string. */
    static fromMapFileJson(json) {
        const loaded = loadMapFile(json);
        const model = new MapEditorModel({
            name: loaded.meta?.name || "Loaded Map",
            width: loaded.tileMap.width,
            height: loaded.tileMap.height,
            biome: loaded.tileMap.biome,
            tileSize: loaded.tileMap.tileSize
        });
        model.tileMap = loaded.tileMap;
        for (const field of loaded.resources) {
            if (!Array.isArray(field)) continue;
            for (const node of field) {
                if (!node) continue;
                model.resources.set(keyOf(node.x, node.y), { ...node });
            }
        }
        model.startingPositions = cloneObj(loaded.startingPositions);
        model.props = cloneObj(loaded.props);
        model.stripMines = cloneObj(loaded.stripMines);
        model.dieselSeeps = cloneObj(loaded.dieselSeeps);
        model.marineOilSeeps = cloneObj(loaded.marineOilSeeps);
        model.wildHerds = cloneObj(loaded.wildHerds);
        model.blossomTrees = cloneObj(loaded.blossomTrees);
        model.bolideCraters = cloneObj(loaded.bolideCraters);
        return model;
    }

    /** Export playable `mapData` compatible with `GameScene` and `mapDataToTileGrid`. */
    toPlayableMapData() {
        const resourceList = [...this.resources.values()];
        return {
            version: 1,
            width: this.width,
            height: this.height,
            tileSize: this.tileSize,
            biome: this.biome,
            terrain: new Uint8Array(this.tileMap.terrain),
            elevation: new Int8Array(this.tileMap.terrainHeight),
            flags: new Uint8Array(this.tileMap.flags),
            waterDepth: new Uint8Array(this.tileMap.waterDepth),
            startingPositions: cloneObj(this.startingPositions),
            resources: resourceList.length > 0 ? [resourceList] : [],
            stripMines: cloneObj(this.stripMines),
            dieselSeeps: cloneObj(this.dieselSeeps),
            marineOilSeeps: cloneObj(this.marineOilSeeps),
            wildHerds: cloneObj(this.wildHerds),
            blossomTrees: cloneObj(this.blossomTrees),
            bolideCraters: cloneObj(this.bolideCraters),
            props: cloneObj(this.props),
            metadata: {
                name: this.name,
                width: this.width,
                height: this.height,
                climate: this.biome,
                biome: this.biome,
                fromEditor: true
            }
        };
    }
}
