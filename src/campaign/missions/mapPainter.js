/**
 * A sheet to draw a mission map on by hand: land, sea, ridges, tracks and what
 * lies on them. `finish` gives it in the form that a match starts on.
 *
 * Pure deterministic module: no DOM, PixiJS or Math.random.
 */

import { createStripMineSite } from "../../map/stripMines.js";
import { createWildHerd } from "../../map/mapFeatures.js";

/** A number from 0 to 1 that is always the same for the same place and seed. */
function roll(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth hills and hollows between -1 and 1, about `size` tiles across. */
export function wave(x, y, seed, size) {
    const gx = Math.floor(x / size);
    const gy = Math.floor(y / size);
    const soft = (t) => t * t * (3 - 2 * t);
    const fx = soft(x / size - gx);
    const fy = soft(y / size - gy);
    const mix = (a, b, t) => a + (b - a) * t;
    const value = mix(
        mix(roll(gx, gy, seed), roll(gx + 1, gy, seed), fx),
        mix(roll(gx, gy + 1, seed), roll(gx + 1, gy + 1, seed), fx),
        fy
    );
    return value * 2 - 1;
}

export class MapPainter {
    constructor({ width, height, seed, biome, name }) {
        this.width = width;
        this.height = height;
        this.seed = seed;
        this.biome = biome;
        this.name = name;
        this.terrain = Array.from({ length: height }, () => new Array(width).fill("sand-5"));
        this.terrainHeight = new Int8Array(width * height);
        this.resources = [];
        this.stripMines = [];
        this.wildHerds = [];
    }

    isInside(x, y) {
        return x >= 0 && y >= 0 && x < this.width && y < this.height;
    }

    /** Draw `tile` wherever `shape(x, y)` is true; `height` lifts the ground there. */
    fill(shape, tile, height = null) {
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (!shape(x, y)) continue;
                if (tile) this.terrain[y][x] = tile;
                if (height !== null) this.terrainHeight[y * this.width + x] = height;
            }
        }
        return this;
    }

    /** Take off every spur of `tile` that is only one tile thick. */
    wearDown(tile, ground = "sand-5") {
        const isThere = (x, y) => this.isInside(x, y) && this.terrain[y][x] === tile;
        const isThick = (x, y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => (
            isThere(x + dx, y + dy) && isThere(x + dx + 1, y + dy) && isThere(x + dx, y + dy + 1) && isThere(x + dx + 1, y + dy + 1)));
        const thin = [];
        this.fill((x, y) => {
            if (isThere(x, y) && !isThick(x, y)) thin.push([x, y]);
            return false;
        });
        for (const [x, y] of thin) this.terrain[y][x] = ground;
        return this;
    }

    /** A track through the points, `width` tiles wide. It keeps off water and ridges. */
    track(points, tile = "road-1", width = 2) {
        const reach = width / 2;
        this.fill((x, y) => {
            if (/^(water|rock)-/.test(this.terrain[y][x]) || this.terrainHeight[y * this.width + x] !== 0) return false;
            for (let i = 1; i < points.length; i++) {
                const [ax, ay] = points[i - 1];
                const [bx, by] = points[i];
                const long = (bx - ax) ** 2 + (by - ay) ** 2;
                const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
                if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < reach) return true;
            }
            return false;
        }, tile);
        return this;
    }

    /** Loose things such as trees: `share` of the tiles where `shape` is true. */
    scatter(shape, tile, share) {
        return this.fill((x, y) => this.terrain[y][x] === "sand-5" && shape(x, y) && roll(x, y, this.seed + 7) < share, tile);
    }

    pit(options) {
        this.stripMines.push(createStripMineSite({ size: 12, ...options }));
        return this;
    }

    herd(options) {
        this.wildHerds.push(createWildHerd(options));
        return this;
    }

    /** A patch of crystals: thick in the middle, thinner towards its ragged edge. */
    crystals({ x, y, radius, type = "blue", amount = 300 }) {
        const field = [];
        for (let ty = Math.ceil(y - radius); ty <= y + radius; ty++) {
            for (let tx = Math.ceil(x - radius); tx <= x + radius; tx++) {
                if (!this.isInside(tx, ty)) continue;
                const away = Math.hypot(tx - x, ty - y) / (radius * (0.8 + 0.25 * wave(tx, ty, this.seed + 11, 3)));
                if (away > 1 || roll(tx, ty, this.seed + 12) < away * 0.45) continue;
                field.push({ x: tx, y: ty, type, amount: Math.round(amount * (1.2 - 0.5 * away)) });
            }
        }
        this.resources.push(field);
        return this;
    }

    finish({ startingPositions, keepClear = [], coast = false }) {
        return {
            terrain: this.terrain,
            terrainHeight: this.terrainHeight,
            rampAxes: new Uint8Array(this.width * this.height),
            resources: this.resources,
            stripMines: this.stripMines,
            dieselSeeps: [],
            marineOilSeeps: [],
            wildHerds: this.wildHerds,
            blossomTrees: [],
            bolideCraters: [],
            startingPositions,
            keepClear,
            biome: this.biome,
            metadata: {
                width: this.width,
                height: this.height,
                climate: this.biome,
                seed: this.seed,
                name: this.name,
                waterMode: coast ? "coast" : "dry"
            }
        };
    }
}
