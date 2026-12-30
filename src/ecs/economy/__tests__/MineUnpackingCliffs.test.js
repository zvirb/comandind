/**
 * @jest-environment node
 *
 * Tests ensuring mobile mine unpacking, pathfinding, AI selection, haulage,
 * and map validation stay fully functional alongside M51/M52/M54 pit cliffs
 * and elevation rules (ground=2, bench=1, floor=0, ramps entered end-to-end only).
 */

import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { DEFAULT_TILE_SIZE, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import {
    createStripMineSite,
    findSeamUnpackAnchor,
    isStripMineReachable,
    placeStripMineSites
} from "../../../map/stripMines.js";
import MapValidator from "../../../mapgen/MapValidator.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import { chooseSeam } from "../../../ai/economy/BaseEconomist.js";
import {
    BuildingComponent,
    CommandComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    MovementSystem,
    TransformComponent,
    UnitComponent,
    UnitMovementSystem,
    World
} from "../../index.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { canReachOnSameLevel } from "../dockAccess.js";
import { MetalTruckComponent, MetalTruckSystem } from "../MetalTruckSystem.js";
import {
    MOBILE_MINE_REASONS,
    MobileMineComponent,
    MobileMineSystem,
    canUnpackMobileMine,
    findUnpackTile,
    unpackMobileMine
} from "../MobileMineSystem.js";

const TILE = DEFAULT_TILE_SIZE;

/**
 * Build a TileMap simulating strict M51 pit elevation rules:
 * ground = 2, bench (depth = 1) = 1, pit floor (depth = 2) = 0,
 * and ramps join adjacent tiles ONLY along their ramp axis (not sideways).
 */
function buildStrictM51Map(width, height, sites, { blockSouthFacingWalls = false } = {}) {
    const map = new TileMap({ width, height, tileSize: TILE });
    map.elevation.fill(2);
    const rampAxisByIdx = new Map();

    for (const site of sites) {
        const depthMap = new Map();
        for (const pt of site.pitTiles || []) {
            depthMap.set(`${pt.x},${pt.y}`, pt.depth);
            if (!map.inBounds(pt.x, pt.y)) continue;
            map.setElevation(pt.x, pt.y, pt.depth === 2 ? 0 : 1);
            map.setFlag(pt.x, pt.y, TILE_FLAGS.UNBUILDABLE);
        }
        if (blockSouthFacingWalls) {
            // Simulate M52 south-facing cliff face occupying 1 row immediately south of a bench wall.
            for (const pt of site.pitTiles || []) {
                if (pt.depth !== 2) continue;
                const northDepth = depthMap.get(`${pt.x},${pt.y - 1}`);
                if (northDepth !== 2 && map.inBounds(pt.x, pt.y)) {
                    map.setFlag(pt.x, pt.y, TILE_FLAGS.IMPASSABLE);
                }
            }
        }
        for (const ramp of site.ramps || []) {
            const axis = (ramp.direction === "east" || ramp.direction === "west") ? "h" : "v";
            for (const rt of ramp.tiles || []) {
                if (!map.inBounds(rt.x, rt.y)) continue;
                map.setFlag(rt.x, rt.y, TILE_FLAGS.RAMP);
                map.clearFlag(rt.x, rt.y, TILE_FLAGS.IMPASSABLE);
                rampAxisByIdx.set(map.index(rt.x, rt.y), axis);
            }
        }
    }

    map.isCliffEdge = (ax, ay, bx, by) => {
        if (!map.inBounds(ax, ay) || !map.inBounds(bx, by)) return true;
        const ai = map.index(ax, ay);
        const bi = map.index(bx, by);
        const diff = Math.abs(map.elevation[ai] - map.elevation[bi]);
        if (diff < 1) return false;
        const ar = rampAxisByIdx.get(ai);
        const br = rampAxisByIdx.get(bi);
        if (!ar && !br) return true;
        const horizStep = ay === by;
        if (ar && (ar === "h") !== horizStep) return true;
        if (br && (br === "h") !== horizStep) return true;
        return false;
    };

    return map;
}

function spawnMine(world, xPx, yPx, { faction = "factionA", navWidth = 2 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(xPx, yPx));
    e.addComponent(new HealthComponent(650, "heavy"));
    e.addComponent(new UnitComponent("mobile-mine", faction, 0));
    const move = new MovementComponent();
    move.speed = 60;
    move.movementClass = "tracked";
    move.navWidth = navWidth;
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    e.addComponent(new MobileMineComponent({ storeCapacity: 100, digRate: 20, digIntervalMs: 500 }));
    world.refreshEntity(e);
    return e;
}

function spawnTruck(world, xPx, yPx, { faction = "factionA" } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(xPx, yPx));
    e.addComponent(new HealthComponent(400, "medium"));
    e.addComponent(new UnitComponent("mine-truck", faction, 0));
    const move = new MovementComponent();
    move.speed = 80;
    move.movementClass = "wheeled";
    move.navWidth = 2;
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    e.addComponent(new MetalTruckComponent({ maxCapacity: 24, loadRate: 12, loadIntervalMs: 200, unloadTime: 200 }));
    world.refreshEntity(e);
    return e;
}

function spawnRefinery(world, tileMap, tx, ty, faction = "factionA") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 1.5) * TILE, (ty + 1.5) * TILE));
    const b = new BuildingComponent("refinery", faction, 2000);
    b.footprintWidth = 3 * TILE;
    b.footprintHeight = 3 * TILE;
    e.addComponent(b);
    tileMap.setBuildingOccupancy(e.id, tx, ty, 3, 3);
    world.refreshEntity(e);
    return e;
}

function stepWorld(world, count, dtMs = 1000 / DEFAULT_SIM_TICK_HZ) {
    for (let i = 0; i < count; i++) {
        world.tick += 1;
        world.simTimeMs += dtMs;
        world.update(dtMs / 1000);
    }
}

describe("Mine unpacking compatibility with M51/M52/M54 cliffs and elevation", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("10 seeds across compact 64x64, 96x96, and 128x128 maps place 100% of seams on depth=2 floor and reachable by 2x2 vehicles under strict M51 cliffs", () => {
        const configs = [
            { width: 64, height: 64, players: 2 },
            { width: 96, height: 96, players: 4 },
            { width: 128, height: 128, players: 2 }
        ];
        const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

        for (const { width, height, players } of configs) {
            for (const seed of seeds) {
                const terrain = Array.from({ length: height }, () => Array(width).fill("grass-1"));
                const starts = Array.from({ length: players }, (_, i) => {
                    const angle = (i * 2 * Math.PI) / players;
                    return {
                        x: Math.round(width / 2 + Math.cos(angle) * width * 0.34),
                        y: Math.round(height / 2 + Math.sin(angle) * height * 0.34),
                        playerId: i
                    };
                });
                const sites = placeStripMineSites(terrain, starts, { seed, width, height });
                const tileMap = buildStrictM51Map(width, height, sites);
                const nav = new NavMap(tileMap);
                const validator = new MapValidator();

                for (const site of sites) {
                    const depthByKey = new Map(site.pitTiles.map((p) => [`${p.x},${p.y}`, p.depth]));
                    const rampSet = new Set(site.rampTiles.map((t) => `${t.x},${t.y}`));

                    expect(site.seamPockets.length).toBeGreaterThanOrEqual(2);
                    for (const seam of site.seamTiles) {
                        expect(depthByKey.get(`${seam.x},${seam.y}`)).toBe(2);
                        expect(seam.band).toBe("floor");
                        expect(rampSet.has(`${seam.x},${seam.y}`)).toBe(false);
                    }
                    for (const pocket of site.seamPockets) {
                        const hasAnchor = pocket.tiles.some((s) => Boolean(findSeamUnpackAnchor(tileMap, s.x, s.y, 2, { nav })));
                        expect(hasAnchor).toBe(true);
                    }
                }

                // Every starter site and every pocket must be reachable by a 2x2 tracked vehicle from its owner start.
                for (const start of starts) {
                    const starterSites = sites.filter((s) => s.ownerPlayerId === start.playerId);
                    for (const site of starterSites) {
                        expect(isStripMineReachable(terrain, start, site, { tileMap, nav, navWidth: 2, allPockets: true })).toBe(true);
                    }
                }

                validator.resetResults();
                validator.validateStripMines(terrain, sites, starts, { tileMap, nav });
                expect(validator.results.stripMines.issues.filter((i) => (
                    i.type === "seam_on_ramp" || i.type === "seam_not_on_floor" || i.type === "unreachable_strip_mine_pocket"
                ))).toEqual([]);
            }
        }
    });

    test("M52 south-facing cliff-face margin leaves floor pockets unpackable for 2x2 mines", () => {
        const width = 64;
        const height = 64;
        const starts = [{ x: 12, y: 32, playerId: 0 }, { x: 52, y: 32, playerId: 1 }];
        for (const seed of [1, 3, 5, 7, 9]) {
            const terrain = Array.from({ length: height }, () => Array(width).fill("grass-1"));
            const sites = placeStripMineSites(terrain, starts, { seed, width, height });
            const tileMap = buildStrictM51Map(width, height, sites, { blockSouthFacingWalls: true });
            const nav = new NavMap(tileMap);
            for (const site of sites) {
                const usablePockets = site.seamPockets.filter((pocket) => (
                    pocket.tiles.some((s) => Boolean(findSeamUnpackAnchor(tileMap, s.x, s.y, 2, { nav })))
                ));
                expect(usablePockets.length).toBeGreaterThanOrEqual(1);
            }
        }
    });

    test("refuses cliff-jumping unpack from rim and ramp unpack, and snaps 2x2 mine cleanly onto same-level floor anchor", () => {
        const site = createStripMineSite({
            id: "cliff-test",
            x: 10,
            y: 10,
            width: 16,
            height: 16,
            resourceType: "steel",
            rampDirection: "south"
        });
        const tileMap = buildStrictM51Map(48, 48, [site]);
        const world = new World();
        const mineSys = new MobileMineSystem(world, { stripMines: [site], tileMap, tileSize: TILE });
        world.addSystem(mineSys);

        const seam = site.seamTiles[0];
        // Mine standing on rim ground (elevation 2) directly beside the seam (elevation 0)
        const rimX = (site.x) * TILE + TILE / 2;
        const rimY = (site.y) * TILE + TILE / 2;
        const rimMine = spawnMine(world, rimX, rimY);
        const explicitJump = canUnpackMobileMine({
            entity: rimMine,
            world,
            stripMines: [site],
            tx: seam.x,
            ty: seam.y,
            tileMap
        });
        expect(explicitJump.valid).toBe(false);
        expect(explicitJump.reason).toBe(MOBILE_MINE_REASONS.UNEVEN_GROUND);

        // Even if forced 1 tile above the seam on a raised rim tile, findUnpackTile rejects the cross-cliff seam.
        tileMap.setElevation(seam.x, seam.y - 1, 2);
        const cliffMine = spawnMine(world, (seam.x + 0.5) * TILE, (seam.y - 0.5) * TILE);
        const nearCheck = findUnpackTile({ entity: cliffMine, world, stripMines: [site], dieselSeeps: [], tileMap });
        expect(nearCheck.valid).toBe(false);
        expect(nearCheck.reason).toBe(MOBILE_MINE_REASONS.UNEVEN_GROUND);

        // Restore pit tile and test ramp unpack refusal + auto-drive onto pit floor seam.
        const northDepth = site.pitTiles.find((p) => p.x === seam.x && p.y === seam.y - 1)?.depth;
        tileMap.setElevation(seam.x, seam.y - 1, northDepth === 2 ? 0 : 1);
        const rampTile = site.rampTiles[0];
        const rampMine = spawnMine(world, (rampTile.x + 0.5) * TILE, (rampTile.y + 0.5) * TILE);
        const onRamp = canUnpackMobileMine({
            entity: rampMine,
            world,
            stripMines: [site],
            tx: rampTile.x,
            ty: rampTile.y,
            tileMap
        });
        expect(onRamp.valid).toBe(false);
        expect(onRamp.reason).toBe(MOBILE_MINE_REASONS.RAMP_FORBIDDEN);

        // Unpacking directly on a valid floor seam snaps the 2x2 mine cleanly onto a level non-ramp anchor (zero overhang).
        const anchor = findSeamUnpackAnchor(tileMap, seam.x, seam.y, 2);
        expect(anchor).not.toBeNull();
        const floorMine = spawnMine(world, (seam.x + 0.5) * TILE, (seam.y + 0.5) * TILE);
        const res = unpackMobileMine({
            entity: floorMine,
            world,
            stripMines: [site],
            tx: seam.x,
            ty: seam.y,
            tileMap
        });
        expect(res.ok).toBe(true);
        const tr = floorMine.getComponent(TransformComponent);
        expect(tr.x).toBe(anchor.x);
        expect(tr.y).toBe(anchor.y);
        for (let dy = 0; dy < 2; dy++) {
            for (let dx = 0; dx < 2; dx++) {
                expect(tileMap.getElevation(anchor.ax + dx, anchor.ay + dy)).toBe(0);
                expect(tileMap.hasFlag(anchor.ax + dx, anchor.ay + dy, TILE_FLAGS.RAMP)).toBe(false);
            }
        }
    });

    test("MetalTruckSystem refuses to load across a cliff rim and loads only on the same elevation level", () => {
        const site = createStripMineSite({
            id: "haul-cliff",
            x: 10,
            y: 10,
            width: 16,
            height: 16,
            resourceType: "steel",
            rampDirection: "south"
        });
        const tileMap = buildStrictM51Map(48, 48, [site]);
        const nav = new NavMap(tileMap);
        const matchState = createMatchState({ factions: ["factionA"] });
        const world = new World();
        world.addSystem(new MovementSystem(world));
        world.addSystem(new UnitMovementSystem(world));
        const truckSys = new MetalTruckSystem(world, { matchState, tileMap, tileSize: TILE });
        world.addSystem(truckSys);

        const seam = site.seamTiles[0];
        const anchor = findSeamUnpackAnchor(tileMap, seam.x, seam.y, 2, { nav });
        const mine = spawnMine(world, anchor.x, anchor.y);
        const mc = mine.getComponent(MobileMineComponent);
        mc.unpacked = true;
        mc.state = "unpacked";
        mc.resourceType = "steel";
        mc.storedAmount = 100;
        mc.stripMineId = site.id;
        mc.pocketId = seam.pocketId;

        // Place a raised rim tile 2 tiles away (96 px < 132 px pickupRadius) and verify truck cannot load over the cliff.
        const rimTx = anchor.ax + 2;
        const rimTy = anchor.ay;
        tileMap.setElevation(rimTx, rimTy, 2);
        const rimTruck = spawnTruck(world, (rimTx + 0.5) * TILE, (rimTy + 0.5) * TILE);
        const tc = rimTruck.getComponent(MetalTruckComponent);
        tc.targetExtractorId = mine.id;
        tc.state = "moving_to_extractor";
        stepWorld(world, 5);
        expect(tc.state).toBe("moving_to_extractor");
        expect(tc.currentLoad).toBe(0);

        // Move truck onto the same floor elevation beside the mine: loads cleanly.
        const floorTr = rimTruck.getComponent(TransformComponent);
        floorTr.x = anchor.x + TILE;
        floorTr.y = anchor.y;
        tileMap.setElevation(Math.floor(floorTr.x / TILE), Math.floor(floorTr.y / TILE), 0);
        stepWorld(world, 20);
        expect(tc.currentLoad).toBeGreaterThan(0);

        // canReachOnSameLevel rejects a sealed pit tile even though nearestFit would snap to the rim.
        const walledMap = new TileMap({ width: 24, height: 24, tileSize: TILE });
        walledMap.elevation.fill(2);
        for (let y = 8; y <= 12; y++) {
            for (let x = 8; x <= 12; x++) {
                walledMap.setElevation(x, y, 0);
            }
        }
        const walledNav = new NavMap(walledMap);
        const outsideTruck = spawnTruck(world, 4.5 * TILE, 10.5 * TILE);
        expect(canReachOnSameLevel(outsideTruck, 10.5 * TILE, 10.5 * TILE, walledNav)).toBe(false);
    });

    test("BaseEconomist.chooseSeam skips unreachable pockets and returns a reachable 2x2 floor anchor", () => {
        const siteA = createStripMineSite({ id: "sealed-steel", x: 6, y: 6, width: 14, height: 14, resourceType: "steel" });
        const siteB = createStripMineSite({ id: "open-steel", x: 26, y: 6, width: 14, height: 14, resourceType: "steel", rampDirection: "south" });
        // Seal siteA completely (no ramps)
        const sealedSiteA = { ...siteA, ramps: [], rampTiles: [] };
        const tileMap = buildStrictM51Map(48, 48, [sealedSiteA, siteB]);
        const nav = new NavMap(tileMap);
        const world = new World();

        const pick = chooseSeam(world, [sealedSiteA, siteB], { steel: 0, concrete: 10, copper: 10 }, 24 * TILE, 26 * TILE, TILE, new Set(), {
            side: "factionA",
            tileMap,
            nav
        });
        expect(pick).not.toBeNull();
        expect(pick.siteId).toBe("open-steel");
        const pickTx = Math.floor(pick.x / TILE);
        const pickTy = Math.floor(pick.y / TILE);
        expect(tileMap.getElevation(pickTx, pickTy)).toBe(0);
    });

    test("MapValidator.validateStripMines reports seam_on_ramp, seam_not_on_floor, and unreachable_strip_mine_pocket", () => {
        const terrain = Array.from({ length: 48 }, () => Array(48).fill("grass-1"));
        const starts = [{ x: 4, y: 24, playerId: 0 }, { x: 42, y: 24, playerId: 1 }];
        const badSite = createStripMineSite({ id: "bad-p0", x: 10, y: 10, width: 14, height: 14, resourceType: "steel", ownerPlayerId: 0 });
        // Remove ramps to make it unreachable and copy a ramp tile onto seamTiles.
        const brokenSite = {
            ...badSite,
            ramps: [],
            rampTiles: [],
            seamTiles: [{ ...badSite.seamTiles[0], x: badSite.pitTiles[0].x, y: badSite.pitTiles[0].y }],
            seamPockets: [{
                id: "bad-pocket",
                tiles: [{ ...badSite.seamTiles[0], x: badSite.pitTiles[0].x, y: badSite.pitTiles[0].y }]
            }]
        };
        const tileMap = buildStrictM51Map(48, 48, [brokenSite]);
        const nav = new NavMap(tileMap);
        const validator = new MapValidator();
        validator.resetResults();
        validator.validateStripMines(terrain, [brokenSite], starts, { tileMap, nav });
        const types = validator.results.stripMines.issues.map((i) => i.type);
        expect(types).toContain("seam_not_on_floor");
        expect(types).toContain("unreachable_strip_mine_pocket");

        const rampOverlapSite = {
            ...badSite,
            seamTiles: [{ ...badSite.seamTiles[0], x: badSite.rampTiles[0].x, y: badSite.rampTiles[0].y }]
        };
        validator.resetResults();
        validator.validateStripMines(terrain, [rampOverlapSite], starts);
        expect(validator.results.stripMines.issues.map((i) => i.type)).toContain("seam_on_ramp");
    });

    test("end-to-end: 2x2 mobile mine drives down ramp to floor seam, unpacks, and mine truck hauls steel to refinery", () => {
        const site = createStripMineSite({
            id: "e2e-steel",
            x: 10,
            y: 10,
            width: 16,
            height: 16,
            resourceType: "steel",
            rampDirection: "south"
        });
        const tileMap = buildStrictM51Map(48, 48, [site]);
        const matchState = createMatchState({ factions: ["factionA"] });
        const initialSteel = getFactionResources(matchState, "factionA").steel || 0;
        const world = new World();
        const pathfinding = new PathfindingSystem(world, tileMap);
        world.addSystem(pathfinding);
        world.addSystem(new MovementSystem(world));
        world.addSystem(new UnitMovementSystem(world));
        const mineSys = new MobileMineSystem(world, { stripMines: [site], tileMap, pathfinding, tileSize: TILE });
        const truckSys = new MetalTruckSystem(world, { matchState, tileMap, pathfinding, tileSize: TILE, defaultUnloadDurationMs: 200 });
        world.addSystem(mineSys);
        world.addSystem(truckSys);

        spawnRefinery(world, tileMap, 16, 30, "factionA");
        const mine = spawnMine(world, 18 * TILE, 28 * TILE);
        const truck = spawnTruck(world, 21 * TILE, 29 * TILE);

        const target = chooseSeam(world, [site], getFactionResources(matchState, "factionA"), 18 * TILE, 28 * TILE, TILE, new Set(), {
            side: "factionA",
            tileMap,
            nav: pathfinding.nav
        });
        expect(target).not.toBeNull();

        const cmd = mine.getComponent(CommandComponent);
        mine.getComponent(MovementComponent).setTarget(target.x, target.y);
        cmd.issueCommand("move", { x: target.x, y: target.y }, false);
        cmd.issueCommand("deploy", { deployed: true, tx: target.tx, ty: target.ty }, true);

        // Run up to 90 simulated seconds for mine to descend ramp, unpack, dig, and truck to haul back.
        stepWorld(world, 90 * DEFAULT_SIM_TICK_HZ);

        const mc = mine.getComponent(MobileMineComponent);
        expect(mc.unpacked).toBe(true);
        const mineTr = mine.getComponent(TransformComponent);
        expect(tileMap.getElevation(Math.floor(mineTr.x / TILE), Math.floor(mineTr.y / TILE))).toBe(0);
        const finalSteel = getFactionResources(matchState, "factionA").steel || 0;
        expect(finalSteel).toBeGreaterThan(initialSteel);
        expect(truckSys.stats.tripsCompleted).toBeGreaterThanOrEqual(1);
    });
});
