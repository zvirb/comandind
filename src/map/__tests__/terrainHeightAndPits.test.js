/**
 * @jest-environment node
 */

import fs from "node:fs";
import path from "node:path";
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { MovementSystem } from "../../ecs/System.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import {
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { captureFastCheckpoint, deserializeMatch, materializeCheckpoint, serializeMatch } from "../../core/SaveLoad.js";
import { loadMapFile, saveMapFile } from "../mapFormat.js";
import {
    TERRAIN,
    TILE_FLAGS,
    TileMap,
    maxTerrainHeightLevelsForMapSize,
    stampStripMineOnTileMap,
    terrainHeightAt,
    terrainHeightBoundsForMapSize
} from "../TileMap.js";
import { growMap } from "../growMap.js";
import { areStripMinePatchesReachable, createStripMineSite } from "../stripMines.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { RoutePlanner } from "../../pathfinding/RoutePlanner.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { hasDirectLineOfFire } from "../../ecs/combat/targeting.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { MapValidator, createCompetitiveGenerator } from "../../mapgen/index.js";

const RULES = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/rules.json"), "utf8")
);

async function generateMap(width, height, players, seed, enableValidation = false) {
    const gen = createCompetitiveGenerator(players, { seed, width, height, biome: "temperate", enableValidation });
    return gen.generateMap({ seed });
}

function buildNavAndMap(mapData, tileSize = 48) {
    const grid = mapDataToTileGrid(mapData, tileSize);
    const tileMap = TileMap.fromTileGrid(grid);
    const nav = new NavMap(tileMap);
    return { tileMap, nav };
}

function planAndVerifyPath(tileMap, nav, movementClass, navWidth, startTx, startTy, goalTx, goalTy) {
    const layer = nav.layer(movementClass, navWidth);
    const sIdx = layer.nearestFit(startTx, startTy);
    const gIdx = layer.nearestFit(goalTx, goalTy);
    if (sIdx < 0 || gIdx < 0) return { ok: false, reason: "no-fit" };
    if (layer.componentOf(sIdx) !== layer.componentOf(gIdx)) return { ok: false, reason: "disconnected" };

    const ts = tileMap.tileSize;
    const sx = ((sIdx % tileMap.width) + navWidth / 2) * ts;
    const sy = (Math.floor(sIdx / tileMap.width) + navWidth / 2) * ts;
    const gx = ((gIdx % tileMap.width) + navWidth / 2) * ts;
    const gy = (Math.floor(gIdx / tileMap.width) + navWidth / 2) * ts;

    let route = null;
    const planner = new RoutePlanner(nav);
    planner.request({
        movementClass,
        width: navWidth,
        goalX: gx,
        goalY: gy,
        units: [{
            x: sx,
            y: sy,
            onRoute: (pts) => { route = pts; }
        }]
    });
    for (let i = 0; i < 64 && route === null; i++) planner.update(200);
    if (!route || route.length === 0) return { ok: false, reason: "no-route" };

    // Trace every tile anchor along waypoints
    const pts = [{ x: sx, y: sy }, ...route];
    for (let i = 1; i < pts.length; i++) {
        const ax0 = Math.round(pts[i - 1].x / ts - navWidth / 2);
        const ay0 = Math.round(pts[i - 1].y / ts - navWidth / 2);
        const ax1 = Math.round(pts[i].x / ts - navWidth / 2);
        const ay1 = Math.round(pts[i].y / ts - navWidth / 2);
        const steps = Math.max(Math.abs(ax1 - ax0), Math.abs(ay1 - ay0), 1);
        let prevX = ax0;
        let prevY = ay0;
        for (let k = 0; k <= steps; k++) {
            const tx = Math.round(ax0 + ((ax1 - ax0) * k) / steps);
            const ty = Math.round(ay0 + ((ay1 - ay0) * k) / steps);
            if (!layer.fits(tx, ty)) {
                return { ok: false, reason: `unfit:${tx},${ty}` };
            }
            if (navWidth > 1) {
                const heights = new Set();
                let allRamp = true;
                for (let oy = 0; oy < navWidth; oy++) {
                    for (let ox = 0; ox < navWidth; ox++) {
                        heights.add(tileMap.getHeight(tx + ox, ty + oy));
                        if (!tileMap.hasFlag(tx + ox, ty + oy, TILE_FLAGS.RAMP)) allRamp = false;
                    }
                }
                if (heights.size > 1 && !allRamp) {
                    // Allow aligned ramp mouth/toe overlap where every height change is across a non-cliff ramp edge
                    for (let oy = 0; oy < navWidth; oy++) {
                        for (let ox = 0; ox < navWidth; ox++) {
                            const cx = tx + ox;
                            const cy = ty + oy;
                            if (ox + 1 < navWidth && tileMap.isCliffEdge(cx, cy, cx + 1, cy)) {
                                return { ok: false, reason: `overhang-E:${cx},${cy}` };
                            }
                            if (oy + 1 < navWidth && tileMap.isCliffEdge(cx, cy, cx, cy + 1)) {
                                return { ok: false, reason: `overhang-S:${cx},${cy}` };
                            }
                        }
                    }
                }
            } else if (k > 0) {
                const dx = tx - prevX;
                const dy = ty - prevY;
                if (Math.abs(dx) + Math.abs(dy) === 1 && tileMap.isCliffEdge(prevX, prevY, tx, ty)) {
                    return { ok: false, reason: `cliff-step:${prevX},${prevY}->${tx},${ty}` };
                }
                if (Math.abs(dx) === 1 && Math.abs(dy) === 1) {
                    if (
                        tileMap.isCliffEdge(prevX, prevY, tx, prevY)
                        || tileMap.isCliffEdge(tx, prevY, tx, ty)
                        || tileMap.isCliffEdge(prevX, prevY, prevX, ty)
                        || tileMap.isCliffEdge(prevX, ty, tx, ty)
                    ) {
                        return { ok: false, reason: `cliff-diag:${prevX},${prevY}->${tx},${ty}` };
                    }
                }
            }
            prevX = tx;
            prevY = ty;
        }
    }
    return { ok: true, routeLength: route.length };
}

describe("M51 signed terrain height/depth levels", () => {
    test("enforces map-size height level caps from rules.json", () => {
        expect(maxTerrainHeightLevelsForMapSize(64, 64, RULES)).toBe(4);
        expect(terrainHeightBoundsForMapSize(96, 96, RULES)).toEqual({ maxLevels: 4, minHeight: -2, maxHeight: 1 });

        expect(maxTerrainHeightLevelsForMapSize(128, 128, RULES)).toBe(6);
        expect(terrainHeightBoundsForMapSize(192, 128, RULES)).toEqual({ maxLevels: 6, minHeight: -2, maxHeight: 3 });

        expect(maxTerrainHeightLevelsForMapSize(256, 256, RULES)).toBe(8);
        expect(terrainHeightBoundsForMapSize(384, 384, RULES)).toEqual({ maxLevels: 8, minHeight: -3, maxHeight: 4 });

        expect(maxTerrainHeightLevelsForMapSize(512, 512, RULES)).toBe(10);
        expect(terrainHeightBoundsForMapSize(1024, 1024, RULES)).toEqual({ maxLevels: 10, minHeight: -3, maxHeight: 6 });

        const small = new TileMap({ width: 96, height: 96 });
        small.setHeight(10, 10, -3);
        small.setHeight(11, 10, 5);
        small.clampHeightsToMapSize(RULES);
        expect(small.getHeight(10, 10)).toBe(-2);
        expect(small.getHeight(11, 10)).toBe(1);

        // Water tiles remain at height 0 while waterDepth stores 1..3
        small.setTerrain(20, 20, TERRAIN.WATER);
        small.setWaterDepth(20, 20, 3);
        expect(small.setHeight(20, 20, -2)).toBe(false);
        expect(small.getHeight(20, 20)).toBe(0);
        expect(small.getWaterDepth(20, 20)).toBe(3);
        expect(terrainHeightAt(small, 10, 10)).toBe(-2);
    });

    test("migrates legacy unsigned elevation in fromJSON, loadMapFile, and SaveLoad", () => {
        const site = createStripMineSite({
            id: "steel-legacy",
            x: 6,
            y: 6,
            resourceType: "steel",
            rampDirection: "south"
        });
        const map = new TileMap({ width: 28, height: 28 });
        map.setHeight(2, 2, 1);

        // Legacy TileMap JSON without terrainHeight
        const legacyJson = map.toJSON();
        delete legacyJson.terrainHeight;
        legacyJson.elevation[map.index(2, 2)] = 2;
        const fromLegacy = TileMap.fromJSON(legacyJson);
        expect(fromLegacy._migratedFromLegacyElevation).toBe(true);
        expect(fromLegacy.getHeight(2, 2)).toBe(2);

        // Legacy mapFormat JSON without layers.terrainHeight
        const mapStr = saveMapFile({ tileMap: map, stripMines: [site] });
        const rawMap = JSON.parse(mapStr);
        delete rawMap.layers.terrainHeight;
        const loadedMap = loadMapFile(JSON.stringify(rawMap), { verifyChecksum: false });
        const floorPt = site.pitTiles.find((pt) => pt.depth === 2);
        expect(loadedMap.tileMap.getHeight(floorPt.x, floorPt.y)).toBe(-2);

        // Full signed round-trip via SaveLoad fast checkpoint & serialize
        stampStripMineOnTileMap(map, site);
        const world = new World();
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);
        const unit = world.createEntity();
        // Spawn a 2x vehicle overhanging the pit edge to simulate an old save unit standing in a wall
        const rimX = floorPt.x * map.tileSize;
        const rimY = site.y * map.tileSize;
        unit.addComponent(new TransformComponent(rimX, rimY));
        unit.addComponent(new VelocityComponent(0, 0));
        const unitMove = new MovementComponent();
        unitMove.movementClass = "tracked";
        unitMove.navWidth = 2;
        unitMove.speed = 90;
        unit.addComponent(unitMove);
        unit.addComponent(new UnitComponent("medium-tank", "p0"));
        world.refreshEntity(unit);

        const cp = captureFastCheckpoint({ world, tileMap: map, stripMines: [site] });
        const savedJson = materializeCheckpoint(cp);
        const parsed = JSON.parse(savedJson);
        delete parsed.tileMap.terrainHeight;

        const restoredWorld = new World();
        const restoredPf = new PathfindingSystem(restoredWorld, new TileMap({ width: 28, height: 28 }));
        restoredWorld.addSystem(restoredPf);
        const restored = deserializeMatch(JSON.stringify(parsed), { world: restoredWorld, verifyChecksum: false });
        expect(restored.tileMap.getHeight(floorPt.x, floorPt.y)).toBe(-2);

        // Serialize signed map normally and verify exact hash match
        const normalSaved = serializeMatch({ world, tileMap: map, stripMines: [site] });
        const normalRestored = deserializeMatch(normalSaved, { world: new World(), verifyChecksum: false });
        expect(normalRestored.tileMap.hash()).toBe(map.hash());
    });

    test("blocks pit rim walls, sideways ramp shoulders, and concave cliff corners", () => {
        const site = createStripMineSite({
            id: "steel-pit",
            x: 8,
            y: 8,
            width: 14,
            height: 14,
            resourceType: "steel",
            rampDirection: "south",
            rampCount: 1,
            pocketCount: 2
        });
        const map = new TileMap({ width: 32, height: 32 });
        stampStripMineOnTileMap(map, site);

        // Ramp tiles step 0 -> -1 -> -2 and block sideways shoulder wall crossings
        const southRamp = site.ramps[0];
        const midTile = southRamp.tiles.find((t) => map.getHeight(t.x, t.y) === -1);
        expect(midTile).toBeTruthy();
        expect(map.hasFlag(midTile.x, midTile.y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS)).toBe(true);
        // Force a sheer shoulder beside a ramp tile and confirm sideways crossing is blocked
        map.setHeight(midTile.x - 1, midTile.y, 0);
        map.clearFlag(midTile.x - 1, midTile.y, TILE_FLAGS.RAMP);
        map.setHeight(midTile.x, midTile.y, -1);
        map.setFlag(midTile.x, midTile.y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        expect(map.isCliffEdge(midTile.x - 1, midTile.y, midTile.x, midTile.y)).toBe(true);

        // Multi-level drop (>1) is always a cliff edge even with a ramp flag
        const flat = new TileMap({ width: 12, height: 12 });
        flat.setHeight(5, 5, 0);
        flat.setHeight(5, 6, -2);
        flat.setFlag(5, 5, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        flat.setFlag(5, 6, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        expect(flat.isCliffEdge(5, 5, 5, 6)).toBe(true);

        // Concave pit corner must NOT grant clearance 2 to a 2x2 vehicle hanging over (6,6)
        const corner = new TileMap({ width: 12, height: 12 });
        corner.setHeight(6, 6, -1);
        const nav = new NavMap(corner);
        const tracked2 = nav.layer("tracked", 2);
        expect(tracked2.fits(5, 5)).toBe(false);
        expect(tracked2.fits(4, 4)).toBe(true);

        // Re-verify fresh site fits two 2x trucks side-by-side and a 3x builder on its 4-wide ramp
        const cleanMap = new TileMap({ width: 32, height: 32 });
        stampStripMineOnTileMap(cleanMap, site);
        const cleanNav = new NavMap(cleanMap);
        expect(areStripMinePatchesReachable(cleanMap, cleanNav, { x: 4, y: 4 }, site, 3).ok).toBe(true);
        const l2 = cleanNav.layer("tracked", 2);
        const midY = southRamp.tiles.find((t) => cleanMap.getHeight(t.x, t.y) === -1).y;
        const laneXs = [...new Set(southRamp.tiles.filter((t) => t.y === midY).map((t) => t.x))].sort((a, b) => a - b);
        expect(laneXs.length).toBeGreaterThanOrEqual(4);
        expect(l2.fits(laneXs[0], midY)).toBe(true);
        expect(l2.fits(laneXs[2], midY)).toBe(true);
    });

    test("ordinary occupancy does not trigger cliff evacuation", () => {
        const map = new TileMap({ width: 24, height: 24 });
        map.setBuildingOccupancy(100, 8, 8, 2, 2);
        const world = new World();
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);
        const unit = world.createEntity();
        const transform = new TransformComponent(9 * map.tileSize, 9 * map.tileSize);
        unit.addComponent(transform);
        unit.addComponent(new VelocityComponent(0, 0));
        const movement = new MovementComponent();
        movement.movementClass = "tracked";
        movement.navWidth = 2;
        unit.addComponent(movement);
        unit.addComponent(new UnitComponent("medium-tank", "p0"));
        world.refreshEntity(unit);
        expect(pf.nav.layer("tracked", 2).fits(8, 8)).toBe(false);
        expect(pf.evacuateUnitFromWall(unit)).toBe(false);
        expect([transform.x, transform.y]).toEqual([9 * map.tileSize, 9 * map.tileSize]);
        world.destroy();
    });

    test("units in walls evacuate to their own height level and velocity stops at pit edges", () => {
        const map = new TileMap({ width: 24, height: 24 });
        // Pit on x in [10..15], y in [8..15] at height -2
        for (let y = 8; y <= 15; y++) {
            for (let x = 10; x <= 15; x++) map.setHeight(x, y, -2);
        }
        const world = new World();
        world.tileMap = map;
        const pf = new PathfindingSystem(world, map);
        const mv = new MovementSystem(world);
        world.addSystem(pf);
        world.addSystem(mv);

        // 1. Overhanging 2x vehicle centered on upper plain (tile 9, height 0) but overlapping pit edge (tile 10, height -2)
        const overhang = world.createEntity();
        const ts = map.tileSize;
        overhang.addComponent(new TransformComponent(9.8 * ts, 10 * ts));
        overhang.addComponent(new VelocityComponent(0, 0));
        const ohMv = new MovementComponent();
        ohMv.movementClass = "tracked";
        ohMv.navWidth = 2;
        ohMv.speed = 90;
        overhang.addComponent(ohMv);
        overhang.addComponent(new UnitComponent("medium-tank", "p0"));
        world.refreshEntity(overhang);

        const ohTr = overhang.getComponent(TransformComponent);
        const ax = Math.round(ohTr.x / ts - 1);
        const ay = Math.round(ohTr.y / ts - 1);
        expect(pf.nav.layer("tracked", 2).fits(ax, ay)).toBe(true);
        expect(map.getHeight(ax, ay)).toBe(0);
        expect(map.getHeight(ax + 1, ay + 1)).toBe(0);

        // 2. Fast tank with velocity aimed straight east into the -2 pit wall stops on height 0
        const runner = world.createEntity();
        runner.addComponent(new TransformComponent(8.5 * ts, 11.5 * ts));
        const vel = new VelocityComponent(600, 0);
        runner.addComponent(vel);
        const runMv = new MovementComponent();
        runMv.movementClass = "tracked";
        runMv.navWidth = 1;
        runMv.speed = 600;
        runner.addComponent(runMv);
        runner.addComponent(new UnitComponent("medium-tank", "p0"));
        world.refreshEntity(runner);

        for (let i = 0; i < 15; i++) mv.update(1 / 15);
        const rTr = runner.getComponent(TransformComponent);
        expect(Math.floor(rTr.x / ts)).toBeLessThan(10);
        expect(map.getHeight(Math.floor(rTr.x / ts), Math.floor(rTr.y / ts))).toBe(0);
    });

    test("MapValidator refuses a map whose strip-mine patch is walled off from 3x vehicles", async () => {
        const mapData = await generateMap(128, 128, 2, 7);
        const validator = new MapValidator();
        const good = validator.validateMap(mapData);
        expect(good.stripMines.valid).toBe(true);

        const broken = structuredClone(mapData);
        const site = broken.stripMines.find((s) => s.ownerPlayerId === 0);
        // Wall off one side of the ramp mouth with rocks so 3x cannot enter
        for (const rt of site.rampTiles) {
            broken.terrain[rt.y][rt.x] = "rock-1";
        }
        const bad = validator.validateMap(broken);
        expect(bad.stripMines.valid).toBe(false);
        expect(bad.stripMines.issues.some((i) => i.type === "strip_mine_unreachable" || i.type === "unreachable_strip_mine_patch")).toBe(true);
    });

    test("10 seeds x {2, 4, 6, 8} players keep all patches reachable and zero paths cross height steps off ramps", async () => {
        const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        const playerCounts = [2, 4, 6, 8];
        for (const players of playerCounts) {
            const size = players <= 2 ? 128 : (players <= 4 ? 160 : 192);
            for (const seed of seeds) {
                const mapData = await generateMap(size, size, players, seed);
                const { tileMap, nav } = buildNavAndMap(mapData);
                for (const site of mapData.stripMines) {
                    const startPos = site.ownerPlayerId !== null && site.ownerPlayerId !== undefined
                        ? mapData.startingPositions.find((p) => (p.playerId ?? p.id) === site.ownerPlayerId)
                        : mapData.startingPositions[0];
                    if (!startPos) continue;
                    const reach3 = areStripMinePatchesReachable(tileMap, nav, startPos, site, 3);
                    if (site.ownerPlayerId !== null && site.ownerPlayerId !== undefined) {
                        expect(reach3.ok).toBe(true);
                    }
                    // Verify actual routes for 1x infantry, 2x truck, and 3x builder on the first owned site of seed 1..10
                    if (site.id === "steel-p0" && site.seamPockets[0]?.tiles?.[0]) {
                        const target = site.seamPockets[0].tiles[0];
                        for (const [cls, w] of [["infantry", 1], ["tracked", 2], ["tracked", 3]]) {
                            const res = planAndVerifyPath(tileMap, nav, cls, w, startPos.x, startPos.y, target.x, target.y);
                            expect(res.ok).toBe(true);
                        }
                    }
                }
            }
        }
    });

    test("growMap grades steep height steps with aligned 1-level ramps and preserves determinism", () => {
        const a = new TileMap({ width: 24, height: 24 });
        const b = new TileMap({ width: 24, height: 24 });
        const site = createStripMineSite({ id: "s1", x: 5, y: 5, resourceType: "steel", rampDirection: "south" });
        stampStripMineOnTileMap(a, site);
        stampStripMineOnTileMap(b, site);
        expect(a.hash()).toBe(b.hash());

        const high = new TileMap({ width: 48, height: 48 });
        high.terrainHeight.fill(3);
        const shift = growMap(a, "east", high);
        expect(shift.seam.open).toBe(true);
        const nav = new NavMap(a);
        const res = planAndVerifyPath(a, nav, "tracked", 3, 2, 2 + shift.dy, 36, 12);
        expect(res.ok).toBe(true);
    });

    test("C16 sight and direct fire treat pit rim 0 as high ground over pit floor -2", () => {
        const map = new TileMap({ width: 24, height: 24 });
        for (let y = 6; y <= 14; y++) {
            for (let x = 8; x <= 16; x++) map.setHeight(x, y, -2);
        }
        const grid = new VisibilityGrid(24, 24, { tileMap: map, highGroundBonusTiles: 1 });
        // From inside pit floor (-2), sight toward distant plain (0) beyond wall is occluded
        const pit = grid._offsetsForSource(12, 10, 8, false);
        const seesFarRim = [];
        for (let i = 0; i < pit.offsets.length; i += 2) {
            if (pit.offsets[i] === 7 && pit.offsets[i + 1] === 0) seesFarRim.push(true);
        }
        expect(seesFarRim.length).toBe(0);

        // From rim (0) looking into pit (-2), grants +1 high-ground bonus tile
        const rim = grid._offsetsForSource(7, 10, 2, false);
        let seesBonusPitTile = false;
        for (let i = 0; i < rim.offsets.length; i += 2) {
            if (rim.offsets[i] === 3 && rim.offsets[i + 1] === 0) seesBonusPitTile = true;
        }
        expect(seesBonusPitTile).toBe(true);

        // Direct fire from pit floor is blocked by rim wall
        const attacker = new Entity();
        attacker.addComponent(new TransformComponent(12.5 * 48, 10.5 * 48));
        attacker.addComponent(new UnitComponent({ unitType: "medium-tank", playerId: "p0" }));
        const target = new Entity();
        target.addComponent(new TransformComponent(20.5 * 48, 10.5 * 48));
        target.addComponent(new UnitComponent({ unitType: "medium-tank", playerId: "p1" }));
        expect(hasDirectLineOfFire(attacker, target, { tileMap: map, tileSize: 48 })).toBe(false);
    });
});
