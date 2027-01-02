/**
 * @jest-environment node
 *
 * M52 gate tests: cliffs built from large matching pieces.
 *  - 100% contour coverage with zero gaps and zero double-covered edges across
 *    single-level plateaus, multi-level terraces, two-depth pits, and craters.
 *  - Longest-fit straight partitioning with zero back-to-back duplicate pieces
 *    or versions along straight runs of length 2..20.
 *  - Both ends (`end-west`/`end-east`, `end-north`/`end-south`), corners,
 *    slants, terraces, ramps, and gaps placed where contours match.
 *  - 1-to-1 agreement between piece tile tables and `TILE_FLAGS.CLIFF_BLOCK`
 *    (units blocked on face and lip rows; B39 rim guards still allowed on lips).
 *  - 10 seeds x 3 climates generated maps: zero uncovered contour edges and
 *    ramps passable for 2x trucks (and 3x builders on 4-tile ramps).
 *  - Legacy maps (`>= 2x2` `TERRAIN.CLIFF` / `plateaus` and 1-tile strip) and
 *    `SaveLoad` round-trip.
 *  - `StandingLayerSystem` behind-cliff occlusion & outline on tall north rims.
 */

import * as PIXI from "pixi.js";

jest.mock("../../rendering/WaterSurface.js", () => ({
    WaterSurface: class {
        constructor() {
            const { Container } = jest.requireActual("pixi.js");
            this.container = new Container();
            this.animated = false;
        }
        setMap() {}
        setBiome() {}
        setTint() {}
        setWind() {}
        update() {}
        updateViewport() {}
        destroy() {}
    }
}));

import { World } from "../../ecs/World.js";
import { MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { TERRAIN, TILE_FLAGS, TileMap, stampStripMineOnTileMap } from "../TileMap.js";
import { areStripMinePatchesReachable, createStripMineSite } from "../stripMines.js";
import { createBolideCrater } from "../mapFeatures.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { CLIFF_TILE_TABLES, PIT_TILE_TABLES, pieceContourEdges } from "../cliffPieceCatalog.js";
import { buildCliffPieceLayout, partitionStraightRun } from "../cliffPieceLayout.js";
import { evaluateBuildingPlacement, evaluateHeightRules, PLACEMENT_REASONS } from "../../ecs/building/placementRules.js";
import { ChunkedTerrainRenderer } from "../../rendering/ChunkedTerrainRenderer.js";
import { TerrainTileAtlas } from "../../rendering/TerrainTileAtlas.js";
import { StandingLayerSystem, footOf } from "../../rendering/StandingLayerSystem.js";

function assertExactCoverage(layout) {
    const seen = new Set();
    for (const p of layout.placements) {
        for (const k of p.edgeKeys) {
            expect(seen.has(k)).toBe(false); // zero double-covered edge
            seen.add(k);
        }
    }
    for (const e of layout.fallbackEdges) {
        expect(seen.has(e.key)).toBe(false);
        seen.add(e.key);
    }
    expect(seen.size).toBe(layout.totalEdges);
    expect(layout.coveredEdges + layout.fallbackEdges.length).toBe(layout.totalEdges);
}

function mockPieceAtlas(climates = ["temperate", "desert", "winter"]) {
    const manifest = { sprites: {} };
    const maps = new Map();
    const mkTex = (label) => {
        const tex = new PIXI.Texture();
        tex.label = label;
        return tex;
    };
    for (const climate of climates) {
        const cId = `n-cliff-pieces-${climate}`;
        const cAnims = {};
        const cMap = new Map();
        for (const name of Object.keys(CLIFF_TILE_TABLES)) {
            const frames = [];
            for (let v = 0; v < 3; v++) {
                const idx = cMap.size;
                cMap.set(idx, mkTex(`${cId}:${name}:${v}`));
                frames.push(idx);
            }
            cAnims[name] = { frames: [frames], fps: 1, loop: false };
        }
        manifest.sprites[cId] = { size: [216, 216], anchor: [0.5, 0.5], animations: cAnims };
        maps.set(cId, cMap);

        const pId = `n-pit-pieces-${climate}`;
        const pAnims = {};
        const pMap = new Map();
        for (const name of Object.keys(PIT_TILE_TABLES)) {
            const frames = [];
            for (let v = 0; v < 3; v++) {
                const idx = pMap.size;
                pMap.set(idx, mkTex(`${pId}:${name}:${v}`));
                frames.push(idx);
            }
            pAnims[name] = { frames: [frames], fps: 1, loop: false };
        }
        manifest.sprites[pId] = { size: [216, 216], anchor: [0.5, 0.5], animations: pAnims };
        maps.set(pId, pMap);
    }
    const mgr = {
        manifest,
        getSpriteConfig: (id) => manifest.sprites[id] || null,
        getFrameTexture: (id, anim, frame = 0) => {
            const cfg = manifest.sprites[id];
            const idx = cfg?.animations?.[anim]?.frames?.[0]?.[frame];
            return idx !== undefined ? maps.get(id)?.get(idx) ?? null : null;
        }
    };
    return new TerrainTileAtlas(mgr);
}

describe("M52: cliffs built from large matching pieces", () => {
    test("partitionStraightRun uses longest fit without repeating adjacent lengths for 2..20", () => {
        for (let len = 2; len <= 20; len++) {
            const parts = partitionStraightRun(len, 0, [4, 3, 2]);
            expect(parts).not.toBeNull();
            expect(parts.reduce((a, b) => a + b, 0)).toBe(len);
            for (let i = 1; i < parts.length; i++) {
                expect(parts[i]).not.toBe(parts[i - 1]);
            }
        }
        expect(partitionStraightRun(6, 0, [4, 3, 2])).toEqual([4, 2]);
        expect(partitionStraightRun(7, 0, [4, 3, 2])).toEqual([4, 3]);
        expect(partitionStraightRun(8, 0, [4, 3, 2])).toEqual([3, 2, 3]);
        expect(partitionStraightRun(9, 0, [4, 3, 2])).toEqual([4, 3, 2]);
        // Pit fallback when max length 3 lacks 4
        expect(partitionStraightRun(4, 0, [3, 2])).toEqual([2, 2]);
        expect(partitionStraightRun(6, 0, [3, 2])).toEqual([3, 3]);
    });

    test("single plateau, multi-step terrace, 2-depth strip mine, and bolide crater cover every edge with zero overlap", () => {
        // 1. Single-level plateau with a 2-tile gap/ramp opening on the south wall
        const m1 = new TileMap({ width: 32, height: 24 });
        for (let y = 6; y <= 14; y++) {
            for (let x = 6; x <= 24; x++) m1.setHeight(x, y, 1);
        }
        for (let x = 14; x <= 15; x++) {
            m1.setFlag(x, 14, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
            m1.setFlag(x, 15, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        }
        const l1 = m1.syncCliffPieces();
        assertExactCoverage(l1);
        expect(l1.placements.some((p) => p.kind === "outer")).toBe(true);
        expect(l1.placements.some((p) => p.kind === "straight" && p.baseName.startsWith("south-"))).toBe(true);
        expect(l1.placements.some((p) => p.kind === "straight" && p.baseName.startsWith("north-"))).toBe(true);
        expect(l1.placements.some((p) => p.kind === "ramp")).toBe(true);

        // No two straight pieces sharing an endpoint on the same level have identical animation
        const straightRuns = l1.placements.filter((p) => p.kind === "straight");
        for (let i = 0; i < straightRuns.length; i++) {
            for (let j = i + 1; j < straightRuns.length; j++) {
                const a = straightRuns[i];
                const b = straightRuns[j];
                if (a.level !== b.level) continue;
                const dist = Math.hypot(a.anchorVx - b.anchorVx, a.anchorVy - b.anchorVy);
                if (dist <= 4 && a.baseName.split("-")[0] === b.baseName.split("-")[0]) {
                    const aKeys = new Set(a.edgeKeys);
                    const touches = pieceContourEdges({ kind: "straight", side: b.baseName.split("-")[0], len: Number(b.baseName.split("-")[1]) })
                        .some(([dx0, dy0, dx1, dy1]) => (
                            aKeys.has(`${a.level}:${b.anchorVx + dx0},${b.anchorVy + dy0}>${b.anchorVx + dx0},${b.anchorVy + dy0}`)
                            || a.edgeKeys.some((ak) => ak.includes(`>${b.anchorVx + dx0},${b.anchorVy + dy0}`))
                            || a.edgeKeys.some((ak) => ak.includes(`:${b.anchorVx + dx1},${b.anchorVy + dy1}>`))
                        ));
                    if (touches) expect(b.animation).not.toBe(a.animation);
                }
            }
        }

        // 2. Multi-level stepped plateau (+1 -> +2 -> +3) uses terrace pieces and covers all edges
        const m2 = new TileMap({ width: 32, height: 28 });
        for (let y = 5; y <= 20; y++) for (let x = 5; x <= 26; x++) m2.setHeight(x, y, 1);
        for (let y = 6; y <= 19; y++) for (let x = 6; x <= 25; x++) m2.setHeight(x, y, 2);
        for (let y = 8; y <= 16; y++) for (let x = 9; x <= 22; x++) m2.setHeight(x, y, 3);
        const l2 = m2.syncCliffPieces();
        assertExactCoverage(l2);
        expect(l2.placements.some((p) => p.kind === "terrace")).toBe(true);

        // 3. Two-depth strip mine uses darker d2 pit wall pieces
        const site = createStripMineSite({ id: "pit-m52", x: 6, y: 6, width: 14, height: 14, resourceType: "steel", rampDirection: "south" });
        const m3 = new TileMap({ width: 32, height: 32 });
        stampStripMineOnTileMap(m3, site);
        const l3 = m3.syncCliffPieces({ stripMines: [site] });
        assertExactCoverage(l3);
        expect(l3.placements.some((p) => p.sheet === "n-pit-pieces" && p.pitDepth === 1)).toBe(true);
        expect(l3.placements.some((p) => p.sheet === "n-pit-pieces" && p.pitDepth === 2)).toBe(true);

        // 4. Bolide crater rim
        const crater = createBolideCrater({ id: "crater-m52", centerX: 16, centerY: 16, coreValue: 900 });
        const base = new TileMap({ width: 36, height: 36 });
        const m4 = TileMap.fromTileGrid({
            width: 36, height: 36, tileSize: 48, biome: "temperate",
            tiles: base.terrain, bolideCraters: [crater]
        });
        assertExactCoverage(m4.cliffPieceLayout);
        expect(m4.cliffPieceLayout.placements.length).toBeGreaterThan(0);
    });

    test("blocked tiles equal placed piece tile tables (face + lip blocked; ramps free; B39 rim guards stay valid)", () => {
        const map = new TileMap({ width: 32, height: 24 });
        for (let y = 6; y <= 14; y++) {
            for (let x = 6; x <= 24; x++) map.setHeight(x, y, 1);
        }
        // 4-tile ramp along south wall
        for (let x = 14; x <= 17; x++) {
            map.setFlag(x, 14, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
            map.setFlag(x, 15, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        }
        const layout = map.syncCliffPieces();
        assertExactCoverage(layout);

        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const idx = map.index(x, y);
                expect((map.flags[idx] & TILE_FLAGS.CLIFF_BLOCK) !== 0).toBe(layout.blockedTiles[idx] === 1);
                if (layout.blockedTiles[idx] === 1) {
                    expect(map.isPassable(x, y, "tracked")).toBe(false);
                }
            }
        }
        // Both face row (y=15) and lip row (y=14) outside the ramp block ground units
        expect(map.isPassable(10, 14, "tracked")).toBe(false);
        expect(map.isPassable(10, 15, "tracked")).toBe(false);
        // 4-tile ramp stays passable for 2x trucks and 3x builders
        const nav = new NavMap(map);
        expect(nav.layer("tracked", 2).fits(14, 14)).toBe(true);
        expect(nav.layer("tracked", 2).fits(16, 14)).toBe(true);
        expect(nav.layer("tracked", 3).fits(14, 14)).toBe(true);
        // B39 rim-guard defence (turret/wall) still builds cleanly on plateau rim; normal building refused
        const check = evaluateBuildingPlacement({ tileMap: map, tx: 10, ty: 14, width: 1, height: 1, allowInitialBase: true });
        expect(evaluateHeightRules({ tileMap: map, footprint: check.footprint, guardsRim: true }).reason).toBe(PLACEMENT_REASONS.OK);
        expect(evaluateHeightRules({ tileMap: map, footprint: check.footprint, guardsRim: false }).reason).toBe(PLACEMENT_REASONS.CLIFF_RIM);
        // Both cliff ends appear on open south wall segments separated by a wide ramp
        const open = new TileMap({ width: 32, height: 20 });
        for (let y = 5; y <= 10; y++) for (let x = 5; x <= 26; x++) open.setHeight(x, y, 1);
        for (let x = 14; x <= 17; x++) {
            open.setFlag(x, 10, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
            open.setFlag(x, 11, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        }
        const openLayout = buildCliffPieceLayout(open);
        assertExactCoverage(openLayout);
        expect(openLayout.placements.some((p) => p.baseName === "end-west")).toBe(true);
        expect(openLayout.placements.some((p) => p.baseName === "end-east")).toBe(true);
    });

    test("10 seeds x 3 climates keep 100% contour coverage and reachable ramps", async () => {
        const climates = ["temperate", "desert", "winter"];
        for (let s = 1; s <= 10; s++) {
            const biome = climates[(s - 1) % 3];
            const size = s % 2 === 0 ? 128 : 64;
            const gen = createCompetitiveGenerator(2, { seed: s * 37, width: size, height: size, biome, enableValidation: false });
            const mapData = await gen.generateMap({ seed: s * 37 });
            const grid = mapDataToTileGrid(mapData, 48);
            const tileMap = TileMap.fromTileGrid(grid);
            assertExactCoverage(tileMap.cliffPieceLayout);

            if (size >= 128 && Array.isArray(mapData.stripMines)) {
                const nav = new NavMap(tileMap);
                for (const site of mapData.stripMines) {
                    if (site.ownerPlayerId === null || site.ownerPlayerId === undefined) continue;
                    const start = mapData.startingPositions.find((p) => (p.playerId ?? p.id) === site.ownerPlayerId);
                    if (!start) continue;
                    expect(areStripMinePatchesReachable(tileMap, nav, start, site, 2).ok).toBe(true);
                }
            }
        }
    });

    test("legacy maps (2x2 CLIFF block + 1-tile strip) and SaveLoad round-trip keep shape and get multi-tile cliffs", () => {
        const map = new TileMap({ width: 24, height: 24 });
        // Legacy 4x4 CLIFF block sitting at height 0 -> becomes multi-tile plateau
        for (let y = 4; y <= 7; y++) for (let x = 4; x <= 7; x++) map.setTerrain(x, y, TERRAIN.CLIFF);
        // Legacy 1-tile strip -> stays in legacySingleTiles for 1-tile fallback
        for (let x = 12; x <= 16; x++) map.setTerrain(x, 12, TERRAIN.CLIFF);

        const layout = buildCliffPieceLayout(map);
        assertExactCoverage(layout);
        expect(layout.hasLegacyPlateau).toBe(true);
        expect(layout.placements.length).toBeGreaterThan(0);
        expect(layout.legacySingleTiles.has(map.index(14, 12))).toBe(true);

        // SaveLoad round-trip preserves map hash identically
        const world = new World();
        const saved = serializeMatch({ world, tileMap: map });
        const restored = deserializeMatch(saved, { world: new World(), verifyChecksum: false });
        expect(restored.tileMap.hash()).toBe(map.hash());
    });

    test("ChunkedTerrainRenderer + StandingLayerSystem hide units behind tall north cliffs with an outline", () => {
        const map = new TileMap({ width: 24, height: 24, tileSize: 48 });
        // Tall plateau (+3) with north rim at y = 10
        for (let y = 10; y <= 18; y++) for (let x = 6; x <= 18; x++) map.setHeight(x, y, 3);
        map.syncCliffPieces();

        const grid = {
            width: map.width,
            height: map.height,
            tileSize: 48,
            biome: "temperate",
            tiles: map.terrain,
            flags: map.flags,
            terrainHeight: map.terrainHeight,
            stripMines: [],
            bolideCraters: [],
            seed: 42
        };
        const atlas = mockPieceAtlas();
        const renderer = new ChunkedTerrainRenderer({ render: () => {}, runners: { contextChange: { add: () => {}, remove: () => {} } } }, grid, {
            tileAtlas: atlas,
            heights: map,
            treesStand: true,
            waterAnimated: false
        });
        const occ = renderer.cliffOccludersInView({ left: 0, top: 0, right: 24 * 48, bottom: 24 * 48 });
        expect(occ.length).toBeGreaterThan(0);

        const layerChildren = { buildings: [], units: [], effects: [] };
        const application = { addToLayer: (obj, name) => layerChildren[name]?.push(obj) };
        const camera = { x: 0, y: 0, screenWidth: 1280, screenHeight: 720, scale: 1 };
        const world = new World();
        const standing = new StandingLayerSystem(world, {
            application,
            camera,
            terrainRenderer: renderer,
            tileSize: 48,
            teamColor: () => 0x3b82f6,
            isSeen: () => true
        });
        world.addSystem(standing);

        const tex = new PIXI.Texture({
            source: PIXI.Texture.EMPTY.source,
            frame: new PIXI.Rectangle(0, 0, 1, 1),
            orig: new PIXI.Rectangle(0, 0, 48, 48)
        });
        const makeTank = (x, y) => {
            const e = world.createEntity();
            e.addComponent(new TransformComponent(x, y));
            const mv = new MovementComponent();
            mv.movementClass = "tracked";
            mv.navWidth = 2;
            e.addComponent(mv);
            e.addComponent(new UnitComponent("medium-tank", "p0"));
            const sp = new PIXI.Sprite(tex);
            sp.position.set(x, y);
            sp.zIndex = Math.round(footOf(e));
            const sc = new SpriteComponent(tex, { x: 0.5, y: 0.5 }, "units");
            sc.sprite = sp;
            e.addComponent(sc);
            world.refreshEntity(e);
            return e;
        };

        expect(map.isPassable(12, 8, "tracked")).toBe(true);
        const behind = makeTank(12 * 48, 8.75 * 48);   // closest playable low-ground tile north of y=10 rim
        const farNorth = makeTank(12 * 48, 7.2 * 48);  // well north of rim
        const onTop = makeTank(12 * 48, 12.5 * 48);    // on top of plateau
        const inFront = makeTank(12 * 48, 19.5 * 48);  // south of plateau

        standing.render(1);
        expect(standing.hidden.map((h) => h.entity)).toContain(behind);
        expect(standing.hidden.map((h) => h.entity)).not.toContain(farNorth);
        expect(standing.hidden.map((h) => h.entity)).not.toContain(onTop);
        expect(standing.hidden.map((h) => h.entity)).not.toContain(inFront);
        expect(standing.usedShapes).toBeGreaterThanOrEqual(1);

        standing.destroy();
        renderer.destroy();
    });
});
