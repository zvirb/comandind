/**
 * @jest-environment node
 *
 * Gate tests for M55: The first crystal field leaves room for the base.
 * - 10 seeds across 2, 4, 6 and 8 players covering 128 to 512 tiles:
 *   - Free ring of 10 tiles around every start (no crystal within 10 tiles)
 *   - First crystal field is a seam worth 25 full tiles (2500 value), middle ~14 tiles away
 *     inside START_CLEARING (18), same distance and amount for every start
 *   - Blossom Tree stands in the seam, outside the free ring
 *   - First two pits, diesel seep (16 tiles), and crystal field lie on distinct
 *     sides with zero overlaps, including when starts sit at the map's edge
 *   - HQ (5x5), refinery (4x4 with dock + waiting lane toward the field),
 *     factory (5x5), power (2x2), and barracks (2x2) all fit without touching a crystal
 * - Crystal spreading (BlossomTreeComponent) stops at radius 10 from any start
 * - MapValidator rejects generated maps with crystals inside the 10-tile ring,
 *   while hand-made / editor / mission maps stay valid
 * - Crystal per minute after 5 and 15 minutes is at most 5% below pre-M55 baseline
 * - Computer players build their refinery and harvest crystal on headless matches
 */

import fs from "node:fs";
import path from "node:path";
import { Entity } from "../../ecs/Entity.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, TransformComponent } from "../../ecs/Component.js";
import { ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { DEFAULT_BUILD_RADIUS_TILES } from "../../ecs/building/placementRules.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { MatchEconomy } from "../../ecs/economy/MatchEconomy.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { BlossomTreeComponent, ResourceFieldSystem } from "../../ecs/economy/ResourceFieldSystem.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { movementClassOf, navWidthOf, normalizeDefinitions } from "../../data/gameData.js";
import { basesOf } from "../../game/baseStocks.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { checkFeatureOverlaps, createBlossomTree, placeMapFeatures } from "../../map/mapFeatures.js";
import { loadHandmadeMapData } from "../../map/mapPool.js";
import { placeStripMineSites } from "../../map/stripMines.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { findBuildingPlacementNearBase } from "../../ai/logistics/LineNetworkController.js";
import { runHeadlessMatch } from "../../ai/headless/HeadlessMatchRunner.js";
import {
    DEFAULT_FAIRNESS_RADIUS,
    MapValidator,
    STARTER_FIELD_STEP,
    START_CRYSTAL_CLEAR_RADIUS,
    createCompetitiveGenerator
} from "../index.js";
import { wayToField } from "../crystalSeam.js";
import { computePlayerResourceFairness, createResourceTile } from "../ResourcePlacer.js";

const TILE_SIZE = 48;

function loadGameData() {
    const read = (name) => JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/assets/data", name), "utf8"));
    const units = normalizeDefinitions(read("units.json"), "units");
    const buildings = normalizeDefinitions(read("buildings.json"), "buildings");
    const factions = normalizeDefinitions(read("factions.json"), "factions");
    const rules = read("rules.json");
    return {
        units,
        buildings,
        factions,
        rules,
        getUnitInfo: (id) => units.get(id) || null,
        getBuildingInfo: (id) => buildings.get(id) || null,
        getWeaponInfo: () => null,
        getArmourInfo: () => null,
        getAvailableUnits: () => [...units.values()],
        getAvailableBuildings: () => [...buildings.values()],
        getFactionColor: () => 0xff0000,
        getTileSize: () => TILE_SIZE
    };
}

function makeDiamond(radius) {
    const out = [];
    for (let oy = -radius; oy <= radius; oy++) {
        const reach = radius - Math.abs(oy);
        for (let ox = -reach; ox <= reach; ox++) out.push([ox, oy]);
    }
    return out;
}

function centroidOf(field) {
    let sx = 0;
    let sy = 0;
    let all = 0;
    for (const t of field) {
        sx += t.x * t.amount;
        sy += t.y * t.amount;
        all += t.amount;
    }
    return { x: sx / all, y: sy / all };
}

function simulateCrystalThroughput({ targetStep, offsets, blossomOffset, towardField, dirAngleDeg }) {
    Entity.nextId = 1;
    const size = 64;
    const gameData = loadGameData();
    const terrain = Array.from({ length: size }, () => Array(size).fill("sand-1"));
    const rad = (dirAngleDeg * Math.PI) / 180;
    const sx = 32 - Math.round(Math.cos(rad) * 12);
    const sy = 32 - Math.round(Math.sin(rad) * 12);
    const fx = sx + Math.round(Math.cos(rad) * targetStep);
    const fy = sy + Math.round(Math.sin(rad) * targetStep);
    const field = offsets.map(([ox, oy]) => createResourceTile(fx + ox, fy + oy, "green", "resource-1", 1.0));
    const bx = fx + Math.round(Math.cos(rad) * blossomOffset);
    const by = fy + Math.round(Math.sin(rad) * blossomOffset);

    const mapData = {
        terrain,
        resources: [field],
        startingPositions: [{ playerId: 0, x: sx, y: sy }],
        stripMines: [],
        dieselSeeps: [],
        wildHerds: [],
        blossomTrees: [createBlossomTree({ id: "b0", x: bx, y: by, fieldIndex: 0, tileSize: TILE_SIZE })],
        marineOilSeeps: [],
        bolideCraters: [],
        metadata: { width: size, height: size }
    };
    const tileGrid = mapDataToTileGrid(mapData, TILE_SIZE);
    const tileMap = TileMap.fromTileGrid(tileGrid);
    const world = new World();
    const match = createMatchState({
        startingCredits: 5000,
        startingResources: gameData.rules.startingResources,
        factions: ["factionA"]
    });
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });
    world.addSystem(new GroundSystem(world, tileMap.ground));
    world.addSystem(new MovementSystem(world));
    const pf = new PathfindingSystem(world, tileMap);
    pf.prepare(gameData.getAvailableUnits().map((u) => ({
        movementClass: movementClassOf(u),
        navWidth: navWidthOf(u)
    })));
    world.addSystem(pf);
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new BaseStockSystem(world, { match, tileSize: TILE_SIZE, buildingDefs: gameData.buildings }));
    const power = new PowerSystem(world, { buildingDefs: gameData.buildings, tileSize: TILE_SIZE, match, rules: gameData.rules });
    world.addSystem(power);
    const base = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        rules: gameData.rules,
        power,
        pathfinding: pf
    });
    world.addSystem(base);
    const econ = new MatchEconomy({
        world,
        match,
        tileMap,
        terrain: { grid: tileGrid, invalidateTile() {} },
        entityFactory,
        pathfinding: pf
    });
    econ.populate(mapData.resources, "temperate");

    entityFactory.createBuilding("hq", (sx - 2 + 2.5) * TILE_SIZE, (sy - 2 + 2.5) * TILE_SIZE, "factionA");
    world.update(1 / 30);
    const yardBase = basesOf(match, "factionA")[0];
    const pSpot = findBuildingPlacementNearBase(base, "factionA", "power", yardBase);
    entityFactory.createBuilding("power", pSpot.x, pSpot.y, "factionA");
    world.update(1 / 30);
    const rSpot = findBuildingPlacementNearBase(
        base,
        "factionA",
        "refinery",
        yardBase,
        towardField ? { towardPoint: { x: (fx + 0.5) * TILE_SIZE, y: (fy + 0.5) * TILE_SIZE }, directFacing: true } : {}
    );
    const ref = entityFactory.createBuilding("refinery", rSpot.x, rSpot.y, "factionA");
    world.update(1 / 30);
    const dockPt = econ.harvesterSystem.getDockQueue(ref.id)?.geometry?.dockPoint
        ?? { x: rSpot.x, y: rSpot.y + 3 * TILE_SIZE };
    entityFactory.createUnit("harvester", dockPt.x, dockPt.y, "factionA");
    world.update(1 / 30);

    let at5m = 0;
    const dt = 1 / 15;
    while (world.simTimeMs < 15 * 60 * 1000) {
        world.update(dt);
        if (at5m === 0 && world.simTimeMs >= 5 * 60 * 1000) {
            at5m = econ.harvesterSystem.economicStats.deliveredByType.crystal || 0;
        }
    }
    const at15m = econ.harvesterSystem.economicStats.deliveredByType.crystal || 0;
    world.destroy();
    return { rate5m: at5m / 5, rate15m: at15m / 15 };
}

describe("M55 first crystal field base clearing", () => {
    const CASES = [
        [2, 128, 1001], [2, 256, 1002], [2, 384, 1003],
        [4, 128, 2001], [4, 256, 2002], [4, 384, 2003],
        [6, 128, 3001], [6, 512, 3002],
        [8, 128, 4001], [8, 512, 4002]
    ];

    test("10 seeds across 2/4/6/8 players (128..512): clear 10-tile ring, seam worth 25 tiles at ~14, its Blossom Tree, full base fits", async () => {
        const gameData = loadGameData();
        const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
        try {
            for (const [playerCount, size, seed] of CASES) {
                const gen = createCompetitiveGenerator(playerCount, { width: size, height: size, seed, maxGenerationAttempts: 1 });
                const map = await gen.generateMap({ seed });
                expect(map.validation.overall.valid).toBe(true);
                expect(map.validation.resources.valid).toBe(true);
                expect(map.validation.stripMines.valid).toBe(true);
                expect(map.validation.mapFeatures.valid).toBe(true);

                // Every crystal tile stays outside the 10-tile ring around every start
                for (const field of map.resources) {
                    for (const tile of field) {
                        for (const pos of map.startingPositions) {
                            expect(Math.hypot(tile.x - pos.x, tile.y - pos.y)).toBeGreaterThanOrEqual(START_CRYSTAL_CLEAR_RADIUS);
                        }
                    }
                }

                // Equal resource fairness over the full starter field radius (22)
                const fairness = computePlayerResourceFairness(
                    map.resources,
                    map.startingPositions,
                    DEFAULT_FAIRNESS_RADIUS,
                    5
                );
                expect(fairness.fair).toBe(true);
                expect(fairness.rawDiffPct).toBe(0);

                // Feature separation & zero overlaps
                const overlaps = checkFeatureOverlaps({
                    dieselSeeps: map.dieselSeeps,
                    wildHerds: map.wildHerds,
                    marineOilSeeps: map.marineOilSeeps,
                    bolideCraters: map.bolideCraters,
                    stripMines: map.stripMines,
                    resources: map.resources,
                    startingPositions: map.startingPositions
                });
                expect(overlaps).toEqual([]);

                // Starter field checks for every player
                const starterDists = [];
                const tileGrid = mapDataToTileGrid(map, TILE_SIZE);
                const tileMap = TileMap.fromTileGrid(tileGrid);

                for (let idx = 0; idx < map.startingPositions.length; idx++) {
                    const pos = map.startingPositions[idx];
                    const starterField = map.resources[idx];
                    expect(starterField.length).toBeGreaterThanOrEqual(25);
                    const amountSum = starterField.reduce((s, t) => s + t.amount, 0);
                    expect(amountSum).toBe(2500);

                    const fc = centroidOf(starterField);
                    // The mean way of a harvester; the even field of M55 had one of 14.2
                    const dField = wayToField(starterField.map((t) => ({ ...t, size: t.amount })), pos);
                    expect(dField).toBeGreaterThanOrEqual(STARTER_FIELD_STEP - 0.5);
                    expect(dField).toBeLessThanOrEqual(STARTER_FIELD_STEP + 0.7);
                    starterDists.push(dField);

                    // The Blossom Tree stands in the seam. Its crystals keep out of the free ring themselves (EC83)
                    const tree = map.blossomTrees.find((b) => b.fieldIndex === idx);
                    expect(tree).toBeDefined();
                    expect(starterField.some((t) => t.x === tree.x && t.y === tree.y)).toBe(true);
                    expect(tree.spreadTiles).toBe(16);

                    // Verify HQ (5x5), refinery (4x4 facing field), factory (5x5), power (2x2), barracks (2x2) fit
                    const world = new World();
                    const match = createMatchState({ factions: ["factionA"] });
                    const factory = new EntityFactory(world, gameData, null, { headless: true });
                    world.addSystem(new BaseStockSystem(world, { match, tileSize: TILE_SIZE, buildingDefs: gameData.buildings }));
                    const base = new BaseBuildingSystem(world, {
                        match,
                        tileMap: TileMap.fromTileGrid(tileGrid),
                        entityFactory: factory,
                        buildingDefs: gameData.buildings,
                        unitDefs: gameData.units,
                        rules: gameData.rules
                    });
                    world.addSystem(base);
                    const hqX = (pos.x - 2 + 2.5) * TILE_SIZE;
                    const hqY = (pos.y - 2 + 2.5) * TILE_SIZE;
                    factory.createBuilding("hq", hqX, hqY, "factionA");
                    world.update(1 / 30);
                    const yardBase = basesOf(match, "factionA")[0];
                    const refSpot = findBuildingPlacementNearBase(base, "factionA", "refinery", yardBase, {
                        towardPoint: { x: (fc.x + 0.5) * TILE_SIZE, y: (fc.y + 0.5) * TILE_SIZE },
                        directFacing: true
                    });
                    expect(refSpot).not.toBeNull();
                    // Refinery must sit within HQ build range and closer to the crystal field than HQ is
                    expect(Math.hypot(refSpot.x - (fc.x + 0.5) * TILE_SIZE, refSpot.y - (fc.y + 0.5) * TILE_SIZE)).toBeLessThan(
                        Math.hypot(hqX - (fc.x + 0.5) * TILE_SIZE, hqY - (fc.y + 0.5) * TILE_SIZE)
                    );
                    factory.createBuilding("refinery", refSpot.x, refSpot.y, "factionA");
                    for (const bType of ["power", "barracks", "factory"]) {
                        const spot = findBuildingPlacementNearBase(base, "factionA", bType, yardBase, {
                            maxRadius: DEFAULT_BUILD_RADIUS_TILES + 6
                        });
                        expect(spot).not.toBeNull();
                        factory.createBuilding(bType, spot.x, spot.y, "factionA");
                    }
                    world.destroy();
                    expect(tileMap.width).toBe(size);
                }

                // Starter distance spread across all starts <= 2%
                const avgD = starterDists.reduce((a, b) => a + b, 0) / starterDists.length;
                const pctDiff = ((Math.max(...starterDists) - Math.min(...starterDists)) / avgD) * 100;
                expect(pctDiff).toBeLessThanOrEqual(2);
            }
        } finally {
            logSpy.mockRestore();
        }
    });

    test("pits, oil seep (16 tiles), and crystal field stay separated even at the map's edge", () => {
        const size = 128;
        const cx = 64;
        const cy = 64;
        const starts = [
            { playerId: 0, x: 118, y: 64 },
            { playerId: 1, x: 64, y: 118 },
            { playerId: 2, x: 10, y: 64 },
            { playerId: 3, x: 64, y: 10 }
        ];
        const terrain = Array.from({ length: size }, () => Array(size).fill("sand-1"));
        const diamond3 = makeDiamond(3);
        const resources = starts.map((pos) => {
            const dx = cx - pos.x;
            const dy = cy - pos.y;
            const d = Math.hypot(dx, dy) || 1;
            const fx = pos.x + Math.sign(dx) * Math.round(Math.abs((dx / d) * STARTER_FIELD_STEP));
            const fy = pos.y + Math.sign(dy) * Math.round(Math.abs((dy / d) * STARTER_FIELD_STEP));
            return diamond3.map(([ox, oy]) => createResourceTile(fx + ox, fy + oy, "green", "resource-1", 1.0));
        });
        const stripMines = placeStripMineSites(terrain, starts, { width: size, height: size, seed: 7, resources });
        const features = placeMapFeatures(terrain, starts, {
            width: size,
            height: size,
            resources,
            stripMines,
            placeMarineSeeps: false,
            placeBolideCraters: false
        });
        expect(checkFeatureOverlaps({
            ...features,
            stripMines,
            resources,
            startingPositions: starts
        })).toEqual([]);

        const seepDists = starts.map((pos) => {
            const seep = features.dieselSeeps.find((s) => s.ownerPlayerId === pos.playerId);
            expect(seep).toBeDefined();
            return Math.hypot(seep.x - pos.x, seep.y - pos.y);
        });
        expect(Math.max(...seepDists) - Math.min(...seepDists)).toBeLessThanOrEqual(0.5);
        expect(seepDists[0]).toBeGreaterThanOrEqual(15);
        expect(seepDists[0]).toBeLessThanOrEqual(17);
    });

    test("Blossom Tree crystal spreading stops at the 10-tile ring (including after shiftPosition)", () => {
        const world = new World();
        const tileMap = new TileMap({ width: 32, height: 32, tileSize: TILE_SIZE });
        const seeded = [];
        const sys = new ResourceFieldSystem(world, {
            tileMap,
            tileSize: TILE_SIZE,
            startingPositions: [{ x: 10, y: 16 }],
            startClearRadiusTiles: 10,
            onSeedCrystal: ({ tx, ty }) => {
                seeded.push([tx, ty]);
                const e = world.createEntity();
                e.addComponent(new TransformComponent((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE));
                e.addComponent(new ResourceNodeComponent("crystal", 100, 25, { variant: "green", regenerationRate: 2 }));
                world.refreshEntity(e);
            }
        });
        world.addSystem(sys);

        // Place Blossom Tree right outside the 10-tile ring at (21, 16)
        const tree = world.createEntity();
        tree.addComponent(new TransformComponent(21.5 * TILE_SIZE, 16.5 * TILE_SIZE));
        tree.addComponent(new BlossomTreeComponent({ tileSize: TILE_SIZE, radiusTiles: 2, seedIntervalMs: 1000 }));
        world.refreshEntity(tree);

        world.update(40);
        expect(seeded.length).toBeGreaterThan(5);
        for (const [tx, ty] of seeded) {
            expect(Math.hypot(tx - 10, ty - 16)).toBeGreaterThanOrEqual(10);
        }

        // After map shift, the exclusion ring shifts with the start position
        sys.shiftPosition({ dx: 10, dy: 5, tile: (p) => ({ x: p.x + 10, y: p.y + 5 }) });
        expect(sys.startingPositions).toEqual([{ x: 20, y: 21 }]);
    });

    test("MapValidator rejects generated maps violating the 10-tile ring while exempting hand-made/editor/mission maps", () => {
        const validator = new MapValidator({
            minResourcesPerPlayer: 100,
            validateAccessibility: false,
            validateBalance: false,
            validatePerformance: false
        });
        const terrain = Array.from({ length: 128 }, () => Array(128).fill("sand-1"));
        const starts = [{ playerId: 0, x: 40, y: 64 }, { playerId: 1, x: 88, y: 64 }];
        const closeResources = [
            [createResourceTile(45, 64, "green", "resource-1", 1.0)],
            [createResourceTile(83, 64, "green", "resource-1", 1.0)]
        ];

        const genRes = validator.validateMap({
            terrain,
            resources: closeResources,
            startingPositions: starts,
            metadata: { width: 128, height: 128, algorithm: "skirmish" }
        });
        expect(genRes.resources.valid).toBe(false);
        expect(genRes.resources.issues.some((i) => i.type === "crystal_near_start" && i.severity === "high")).toBe(true);

        const editorRes = validator.validateMap({
            terrain,
            resources: closeResources,
            startingPositions: starts,
            metadata: { width: 128, height: 128, fromEditor: true }
        });
        expect(editorRes.resources.valid).toBe(true);
        expect(editorRes.resources.issues.some((i) => i.type === "crystal_near_start" && i.severity === "low")).toBe(true);

        const missionRes = validator.validateMap({
            terrain,
            resources: closeResources,
            startingPositions: starts,
            metadata: { width: 128, height: 128, mission: true }
        });
        expect(missionRes.resources.valid).toBe(true);
        expect(missionRes.resources.issues.some((i) => i.type === "crystal_near_start" && i.severity === "low")).toBe(true);

        const handmade = loadHandmadeMapData("four-corners");
        expect(handmade.metadata.kind).toBe("handmade");
    });

    test("crystal/min at 5 and 15 minutes is at least 95% of pre-M55 baseline (average across angles)", () => {
        const diamond2 = makeDiamond(2);
        const diamond3 = makeDiamond(3);
        const angles = [0, 90, 180, 270, 45];
        let b5 = 0;
        let a5 = 0;
        let b15 = 0;
        let a15 = 0;
        for (const deg of angles) {
            const before = simulateCrystalThroughput({
                targetStep: 5,
                offsets: diamond2,
                blossomOffset: 0,
                towardField: false,
                dirAngleDeg: deg
            });
            const after = simulateCrystalThroughput({
                targetStep: 14,
                offsets: diamond3,
                blossomOffset: 2,
                towardField: true,
                dirAngleDeg: deg
            });
            expect(after.rate5m).toBeGreaterThanOrEqual(before.rate5m * 0.95);
            expect(after.rate15m).toBeGreaterThanOrEqual(before.rate15m * 0.95);
            b5 += before.rate5m;
            a5 += after.rate5m;
            b15 += before.rate15m;
            a15 += after.rate15m;
        }
        expect(a5 / b5).toBeGreaterThanOrEqual(0.95);
        expect(a15 / b15).toBeGreaterThanOrEqual(0.95);
    });

    test("computer players build refineries and harvest crystal in headless matches", () => {
        const res = runHeadlessMatch({
            seed: 1,
            factions: ["factionA", "factionB"],
            maxGameMinutes: 8,
            mapTiles: 72,
            attackThreshold: 999,
            stopWhen: ({ statsByFaction }) => ["factionA", "factionB"].every((f) => {
                const st = statsByFaction.get(f);
                return Boolean(st?.hasHeadquarters && st.refineryBuilt && st.crystalGathered > 0);
            })
        });
        for (const f of ["factionA", "factionB"]) {
            expect(res.stats[f].hasHeadquarters).toBe(true);
            expect(res.stats[f].refineryBuilt).toBe(true);
            expect(res.stats[f].crystalGathered).toBeGreaterThan(0);
        }
    });
});
