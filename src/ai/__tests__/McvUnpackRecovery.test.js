/**
 * @jest-environment node
 */
/**
 * Gate tests for AI34: A computer player's builder drives on when it can't unpack.
 * - Blocked start prefers a reachable level 5x5 with room for surrounding buildings.
 * - Second refusal excludes the failed site and takes the next reachable place.
 * - Unit blockers: immovable/enemy unit triggers immediate relocation; trapped
 *   friendly unit times out once (never reset by repeat deploy spam) and relocates.
 * - No place within reach: returns null and emits zero futile command spam.
 * - Skirmish generator seed 1 (72x72 & 256x256) keeps 5x5 HQ pads clear.
 * - Headless seeds 1..50: every side has a standing HQ after 2 minutes.
 */

import fs from "node:fs";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import {
    BuildingComponent,
    CommandComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    MovementSystem,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent,
    World
} from "../../ecs/index.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { McvDeploySystem, isConstructionYardEntity } from "../../ecs/deploy/McvDeploySystem.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { createMatchState } from "../../game/matchState.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { runHeadlessMatchesParallel } from "../headless/HeadlessMatchRunner.js";
import { SkirmishMatchAI, findMcvUnpackSpot } from "../SkirmishMatchAI.js";

const readData = (file) => JSON.parse(fs.readFileSync(`public/assets/data/${file}`, "utf8"));
const rules = readData("rules.json");
const buildings = normalizeDefinitions(readData("buildings.json"));
const units = normalizeDefinitions(readData("units.json"));
const buildOrders = readData("buildOrders.json");
const dt = 1 / DEFAULT_SIM_TICK_HZ;
const TILE = 48;

function makeSim(width = 48, height = 48) {
    Entity.nextId = 1;
    const tileMap = new TileMap({ width, height, tileSize: TILE, biome: "temperate", defaultTerrain: TERRAIN.GROUND });
    const world = new World();
    const match = createMatchState({
        startingCredits: 2000,
        startingResources: rules.startingResources,
        factions: ["factionA", "factionB"]
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(new MovementSystem(world));
    world.addSystem(pathfinding);

    const events = [];
    const deploySystem = new McvDeploySystem(world, {
        tileMap,
        onEvent: (ev) => events.push(ev)
    });
    world.addSystem(deploySystem);

    const baseSystem = new BaseBuildingSystem(world, {
        match,
        tileMap,
        buildingDefs: buildings,
        unitDefs: units,
        rules,
        pathfinding
    });
    world.addSystem(baseSystem);

    const orders = [];
    commandSystem.onOrder = (cmd) => orders.push(cmd);

    const ai = new SkirmishMatchAI({
        world,
        match,
        commandSystem,
        baseSystem,
        tileMap,
        stripMines: [],
        startingPositions: [{ playerId: 0, x: 10, y: 24 }],
        players: [{ faction: "factionA", isHuman: false, aiDifficulty: "hard" }],
        seed: 1,
        buildOrders
    });

    const spawnUnit = (unitType, tx, ty, faction = "factionA", opts = {}) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
        if (opts.hasVelocity !== false) e.addComponent(new VelocityComponent(0, 0, opts.speed ?? 80));
        e.addComponent(new HealthComponent(opts.hp ?? 600));
        const u = new UnitComponent(unitType, faction, 0);
        if (opts.isBuilder) u.isBuilder = true;
        if (opts.canMove === false) u.canMove = false;
        e.addComponent(u);
        const m = new MovementComponent();
        m.speed = opts.speed ?? 80;
        m.movementClass = opts.movementClass ?? "tracked";
        m.navWidth = opts.navWidth ?? (unitType === "builder" ? 3 : 1);
        e.addComponent(m);
        e.addComponent(new SelectableComponent(10));
        e.addComponent(new CommandComponent());
        if (opts.deployed) e.deployed = true;
        world.refreshEntity(e);
        if (opts.occupyTile) tileMap.setUnitOccupancy(e.id, tx, ty, m.movementClass);
        return e;
    };

    const step = (seconds) => {
        const ticks = Math.round(seconds * DEFAULT_SIM_TICK_HZ);
        for (let i = 0; i < ticks; i++) {
            ai.update(dt, { tick: world.tick });
            commandSystem.processTick(world.tick + 1, {
                world,
                match,
                buildingDefs: buildings,
                pathfindingSystem: pathfinding
            });
            world.update(dt);
        }
    };

    const hqOf = (faction = "factionA") => [...world.entities].find(
        (e) => e.active && isConstructionYardEntity(e) && e.getComponent(BuildingComponent)?.faction === faction
    );

    return { world, match, tileMap, commandSystem, pathfinding, baseSystem, deploySystem, ai, events, orders, spawnUnit, step, hqOf };
}

describe("AI34: AI builder unpack recovery & clear starts", () => {
    test("blocked start skips a cramped 5x5 pocket and unpacks where buildings fit around the HQ", () => {
        const sim = makeSim(48, 48);
        // Block the starting tile with rock so builder cannot unpack at (10, 24).
        sim.tileMap.setTerrain(10, 24, TERRAIN.CLIFF);

        // Surround the near side (16, 24) with cliffs leaving a cramped 5x5 pocket with no building room.
        // Keep the southern/eastern side (26, 24) completely wide open.
        for (let y = 18; y <= 30; y++) {
            for (let x = 12; x <= 20; x++) {
                const isInsidePocket = x >= 14 && x <= 18 && y >= 22 && y <= 26;
                const isDoor = y === 24 && x >= 12 && x <= 14;
                if (!isInsidePocket && !isDoor) sim.tileMap.setTerrain(x, y, TERRAIN.CLIFF);
            }
        }
        // Make sure the builder can pass from (10, 24) to the east open area by carving a corridor north of the cliff block.
        sim.tileMap.setTerrain(10, 24, TERRAIN.GROUND);
        // Make (10,24) unbuildable via RAMP/UNBUILDABLE on one corner while still passable for the MCV.
        sim.tileMap.setTerrain(10, 23, TERRAIN.SHORE);

        const builder = sim.spawnUnit("builder", 10, 24, "factionA", { isBuilder: true, speed: 90 });
        const spot = findMcvUnpackSpot(builder, sim.tileMap, { world: sim.world, match: sim.match, playerId: "factionA" });
        expect(spot).not.toBeNull();
        expect(spot.hasBuildingRoom).toBe(true);
        // Must NOT settle in the cramped pocket at (16, 24).
        expect(Math.hypot(spot.cx - 16, spot.cy - 24)).toBeGreaterThan(4);

        sim.step(30);
        const hq = sim.hqOf("factionA");
        expect(hq).toBeDefined();
        const b = hq.getComponent(BuildingComponent);
        expect(Math.hypot(b.tileX + 2 - 16, b.tileY + 2 - 24)).toBeGreaterThan(4);
    });

    test("after a second refusal the builder excludes the refused place and unpacks at the next one", () => {
        const sim = makeSim(48, 48);
        // Block start tile (10, 24) with unbuildable shore on its edge so start is refused (refusal #1).
        sim.tileMap.setTerrain(10, 22, TERRAIN.SHORE);
        // Also place shore at (10..12, 23..26) so Place #1 lies several tiles away and the builder is still driving when blocked.
        for (let tx = 8; tx <= 12; tx++) {
            for (let ty = 22; ty <= 22; ty++) sim.tileMap.setTerrain(tx, ty, TERRAIN.SHORE);
        }
        const builder = sim.spawnUnit("builder", 10, 24, "factionA", { isBuilder: true, speed: 60 });

        const firstSpot = findMcvUnpackSpot(builder, sim.tileMap, { world: sim.world, match: sim.match, playerId: "factionA" });
        expect(firstSpot).not.toBeNull();

        // Advance just enough for the AI to issue its first MOVE order (before arriving).
        sim.step(0.5);
        const moveCmd = sim.orders.find((o) => o.type === COMMAND_TYPES.MOVE);
        expect(moveCmd).toBeDefined();
        expect(sim.hqOf("factionA")).toBeUndefined();

        // Spawn an enemy blocker on Place #1 while the builder is en route (refusal #2).
        const blocker = sim.spawnUnit("main-tank", firstSpot.cx + 1, firstSpot.cy, "factionB", { occupyTile: true, canMove: false });
        expect(blocker).toBeDefined();

        sim.step(30);
        const hq = sim.hqOf("factionA");
        expect(hq).toBeDefined();
        const b = hq.getComponent(BuildingComponent);
        const hqCx = b.tileX + 2;
        const hqCy = b.tileY + 2;
        expect(`${hqCx},${hqCy}`).not.toBe(`${firstSpot.cx},${firstSpot.cy}`);
        expect(sim.orders.filter((o) => o.type === COMMAND_TYPES.MOVE).length).toBeGreaterThanOrEqual(2);
    });

    test("immovable enemy unit on start triggers relocation; stuck friendly unit times out once and relocates", () => {
        // Case A: Enemy/immovable unit blocking start 5x5 -> moves away immediately.
        const simA = makeSim(48, 48);
        simA.spawnUnit("builder", 10, 24, "factionA", { isBuilder: true, speed: 120 });
        simA.spawnUnit("main-tank", 12, 24, "factionB", { occupyTile: true });
        simA.step(20);
        const hqA = simA.hqOf("factionA");
        expect(hqA).toBeDefined();
        expect(hqA.getComponent(BuildingComponent).tileX + 2).not.toBe(10);

        // Case B: Trapped friendly unit (cannot clear site) -> deploy fails once after SITE_CLEAR_TIME, builder moves on.
        const simB = makeSim(48, 48);
        simB.spawnUnit("builder", 10, 24, "factionA", { isBuilder: true, speed: 120 });
        const stuck = simB.spawnUnit("mobile-mine", 12, 24, "factionA", { deployed: true, occupyTile: true });
        stuck.deployed = true;
        simB.step(25);
        expect(simB.hqOf("factionA")).toBeDefined();
        // Verify we did not spam DEPLOY while waiting
        const deployCount = simB.orders.filter((o) => o.type === COMMAND_TYPES.DEPLOY).length;
        expect(deployCount).toBeLessThanOrEqual(3);
    });

    test("when no reachable 5x5 exists, findMcvUnpackSpot returns null and AI does not spam orders", () => {
        const sim = makeSim(48, 48);
        // Enclose builder inside a small 6x4 cliff pocket while outside ground is wide open.
        for (let y = 20; y <= 27; y++) {
            for (let x = 6; x <= 14; x++) {
                const inside = x >= 8 && x <= 12 && y >= 22 && y <= 25;
                if (!inside) sim.tileMap.setTerrain(x, y, TERRAIN.CLIFF);
            }
        }
        const builder = sim.spawnUnit("builder", 10, 24, "factionA", { isBuilder: true, speed: 90 });
        expect(findMcvUnpackSpot(builder, sim.tileMap, { world: sim.world, match: sim.match, playerId: "factionA" })).toBeNull();

        sim.step(20);
        expect(sim.hqOf("factionA")).toBeUndefined();
        expect(sim.orders.filter((o) => o.type === COMMAND_TYPES.DEPLOY)).toHaveLength(0);
        expect(sim.orders.filter((o) => o.type === COMMAND_TYPES.MOVE)).toHaveLength(0);
    });

    test("skirmish generator seed 1 keeps 5x5 HQ pads clear on both 72x72 and 256x256 maps", async () => {
        for (const size of [72, 256]) {
            const gen = createCompetitiveGenerator(2, { seed: 1, width: size, height: size });
            const map = await gen.generateMap({ seed: 1 });
            expect(map.validation.accessibility.valid).toBe(true);
            for (const pos of map.startingPositions) {
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        const tile = map.terrain[pos.y + dy]?.[pos.x + dx];
                        expect(tile).toMatch(/^(sand|dirt|road)-/);
                    }
                }
            }
        }
    });

    test("headless seeds 1 to 50: every side has a headquarters after two minutes", async () => {
        const seeds = Array.from({ length: 50 }, (_, i) => i + 1);
        const results = await runHeadlessMatchesParallel(seeds.map((seed) => ({
            seed,
            mapTiles: 72,
            maxGameMinutes: 2,
            factions: ["factionA", "factionB"]
        })));
        const missing = [];
        for (const r of results) {
            for (const faction of r.factions) {
                if (!r.stats[faction]?.hasHeadquarters) {
                    missing.push({ seed: r.seed, faction });
                }
            }
        }
        expect(missing).toEqual([]);
    }, 300000);
});
