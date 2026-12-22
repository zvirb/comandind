import fs from 'fs';
import path from 'path';
import {
    TILE_KINDS,
    ALL_TILE_IDS,
    tileId,
    tilesOf,
    tileKind,
    isTileId,
    baseTile,
    isWater,
    isShore,
    isTree,
    isRock,
    isResource,
    isBuildable,
    TILES
} from '../TileIds.js';
import WaveFunctionCollapse from '../WaveFunctionCollapse.js';
import ResourcePlacer from '../ResourcePlacer.js';
import AutoTiler from '../AutoTiler.js';

const MAPGEN_DIR = path.resolve(__dirname, '..');

function mapgenSourceFiles(dir = MAPGEN_DIR) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === '__tests__' ? [] : mapgenSourceFiles(full);
        return /\.(js|md|json)$/.test(entry.name) ? [full] : [];
    });
}

describe('TileIds', () => {
    test('every id is <kind>-<variant> and unique', () => {
        expect(new Set(ALL_TILE_IDS).size).toBe(ALL_TILE_IDS.length);
        for (const id of ALL_TILE_IDS) {
            expect(id).toMatch(/^[a-z]+(-[a-z]+)?-\d+$/);
        }
        const expected = Object.values(TILE_KINDS).reduce((a, b) => a + b, 0);
        expect(ALL_TILE_IDS).toHaveLength(expected);
    });

    test('tileId and tilesOf build ids and reject bad input', () => {
        expect(tileId('sand', 3)).toBe('sand-3');
        expect(tilesOf('water')).toEqual(['water-1', 'water-2']);
        expect(tilesOf('resource-rich')).toEqual(['resource-rich-1', 'resource-rich-2', 'resource-rich-3']);
        expect(() => tileId('lava', 1)).toThrow();
        expect(() => tileId('water', 3)).toThrow();
        expect(() => tilesOf('lava')).toThrow();
        expect(baseTile('dirt')).toBe('dirt-1');
    });

    test('tileKind reads the kind, including two-word kinds', () => {
        expect(tileKind('sand-8')).toBe('sand');
        expect(tileKind('shore-6')).toBe('shore');
        expect(tileKind('resource-2')).toBe('resource');
        expect(tileKind('resource-rich-2')).toBe('resource-rich');
        expect(tileKind('sand-9')).toBeNull();
        expect(tileKind('S' + '01')).toBeNull(); // old-style id
        expect(tileKind(undefined)).toBeNull();
        expect(isTileId('rock-7')).toBe(true);
        expect(isTileId('ROCK7')).toBe(false);
    });

    test('kind helpers', () => {
        expect(isWater('water-2')).toBe(true);
        expect(isShore('shore-1')).toBe(true);
        expect(isTree('tree-9')).toBe(true);
        expect(isRock('rock-1')).toBe(true);
        expect(isResource('resource-1')).toBe(true);
        expect(isResource('resource-rich-3')).toBe(true);
        expect(isResource('rock-1')).toBe(false);
        expect(isBuildable('sand-4')).toBe(true);
        expect(isBuildable('dirt-1')).toBe(true);
        expect(isBuildable('water-1')).toBe(false);
        for (const id of Object.values(TILES)) expect(isTileId(id)).toBe(true);
    });

    test('every tile id string in src/mapgen is a valid id', () => {
        const kinds = Object.keys(TILE_KINDS)
            .sort((a, b) => b.length - a.length)
            .join('|');
        const literal = new RegExp(`['"\`](${kinds})-(\\d+)['"\`]`, 'g');
        const bad = [];
        for (const file of mapgenSourceFiles()) {
            const text = fs.readFileSync(file, 'utf8');
            for (const m of text.matchAll(literal)) {
                const id = `${m[1]}-${m[2]}`;
                if (!isTileId(id)) bad.push(`${path.relative(MAPGEN_DIR, file)}: ${id}`);
            }
        }
        expect(bad).toEqual([]);
    });

    test('no classic-game tile ids or third-party engine references remain in src/mapgen', () => {
        // Same pattern as the F13 gate grep, built in pieces so this file does not match it.
        const banned = new RegExp(['open' + 'ra', '\\bTI[0-9]', '\\bS0[0-9]', '\\bD0[0-9]'].join('|'), 'i');
        const hits = mapgenSourceFiles().filter((file) => banned.test(fs.readFileSync(file, 'utf8')));
        expect(hits.map((f) => path.relative(MAPGEN_DIR, f))).toEqual([]);
    });
});

describe('generators emit only valid tile ids', () => {
    function simpleRules() {
        const sand = tilesOf('sand').slice(0, 2);
        const dirt = tilesOf('dirt').slice(0, 2);
        const all = [...sand, ...dirt];
        const rules = {};
        for (const t of all) {
            rules[t] = { frequency: 0.25, adjacency: { up: all, down: all, left: all, right: all } };
        }
        return rules;
    }

    test('WaveFunctionCollapse output', () => {
        const wfc = new WaveFunctionCollapse(12, 10, simpleRules());
        const terrain = wfc.generate();
        expect(terrain).toHaveLength(10);
        for (const row of terrain) for (const tile of row) expect(isTileId(tile)).toBe(true);
    });

    test('AutoTiler keeps base tiles valid', () => {
        const terrain = Array.from({ length: 10 }, (_, y) =>
            Array.from({ length: 12 }, (_, x) => (x < 3 ? TILES.WATER : y % 2 ? TILES.SAND : TILES.DIRT))
        );
        const result = new AutoTiler().autoTile(terrain);
        for (const row of result.base) for (const tile of row) expect(isTileId(tile)).toBe(true);
    });

    test('ResourcePlacer places resource tiles on buildable ground', () => {
        const terrain = Array.from({ length: 40 }, () => Array.from({ length: 40 }, () => TILES.SAND));
        const placer = new ResourcePlacer(40, 40, { seed: 7 });
        const fields = placer.placeResources(terrain, [{ x: 5, y: 5 }, { x: 34, y: 34 }]);
        const tiles = fields.flat();
        expect(tiles.length).toBeGreaterThan(0);
        for (const tile of tiles) {
            expect(isResource(tile.tileId)).toBe(true);
            expect(isBuildable(terrain[tile.y][tile.x])).toBe(true);
        }
    });
});
