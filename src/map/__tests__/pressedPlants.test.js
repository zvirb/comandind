/**
 * @jest-environment node
 */
import { World } from "../../ecs/World.js";
import { MovementComponent, SelectableComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { TileMap, TERRAIN } from "../TileMap.js";
import { GroundSightMemory, TRAIL_WORN_MIN } from "../index.js";
import { getPressedPlants, stepTracksAndTrails } from "../tracksAndTrails.js";

const STEP = 1 / 15;

function makeWorld(biome = "temperate") {
    const world = new World();
    world.tileMap = new TileMap({ width: 24, height: 24, tileSize: 48, biome, baseTerrain: TERRAIN.GROUND });
    world.addSystem(new GroundSystem(world, world.tileMap.ground, { tileMap: world.tileMap }));
    world.simTimeMs = 1000;
    return world;
}

/** Sends a new unit straight from one tile to another. */
function send(world, unitType, movementClass, [x0, y0], [x1, y1], { side = "factionA", width = 30 } = {}) {
    const e = world.createEntity();
    const at = e.addComponent(new TransformComponent((x0 + 0.5) * 48, (y0 + 0.5) * 48)) && e.getComponent("TransformComponent");
    const movement = new MovementComponent();
    movement.movementClass = movementClass;
    movement.isMoving = true;
    const unit = new UnitComponent(unitType, side, 0, side);
    unit.movementClass = movementClass;
    const box = new SelectableComponent();
    box.width = width;
    e.addComponent(movement);
    e.addComponent(unit);
    e.addComponent(box);
    world.refreshEntity(e);
    world.update(STEP);
    for (let i = 1; i <= 12; i++) {
        at.x = (x0 + ((x1 - x0) * i) / 12 + 0.5) * 48;
        at.y = (y0 + ((y1 - y0) * i) / 12 + 0.5) * 48;
        world.tick++;
        world.simTimeMs += 67;
        world.update(STEP);
    }
    world.removeEntity?.(e);
}

const pressed = (world, x, y, map = world.tileMap) => getPressedPlants(map.ground, map.width, x, y);

function pass(world, seconds) {
    for (let t = 0; t < seconds; t += 5) {
        world.simTimeMs += 5000;
        stepTracksAndTrails(world.tileMap, 5, { stepSeq: t + 1, nowMs: world.simTimeMs, maxBlocks: 16 });
    }
}

describe("M25: small plants lie flat where something went", () => {
    test("one truck presses them the way it went, without a mark that a rule could find", () => {
        const world = makeWorld();
        send(world, "supply-truck", "wheeled", [4, 6], [12, 6]);
        expect(pressed(world, 8, 6)).toMatchObject({ flat: true, hard: false, bare: false });
        expect(pressed(world, 8, 6).direction).toBeCloseTo(0, 1);
        expect(pressed(world, 8, 7)).toBeNull();
        expect(world.tileMap.getTrackInfo(8, 6)).toBeNull();

        send(world, "supply-truck", "wheeled", [8, 2], [8, 10]);
        expect(pressed(world, 8, 6).direction).toBeCloseTo(Math.PI / 2, 1);
    });

    test("only something heavy breaks bushes as well", () => {
        const world = makeWorld();
        send(world, "main-tank", "tracked", [4, 6], [12, 6]);
        expect(pressed(world, 8, 6)).toMatchObject({ flat: true, hard: true });
    });

    test.each(["temperate", "desert", "winter", "wetland"])("a single soldier presses nothing, a trail of many does (%s)", (biome) => {
        const world = makeWorld(biome);
        send(world, "rifle-infantry", "infantry", [4, 6], [12, 6]);
        expect(pressed(world, 8, 6)).toBeNull();
        for (let i = 0; i < 40; i++) send(world, "rifle-infantry", "infantry", [4, 6], [12, 6]);
        const { flat, bare } = pressed(world, 8, 6);
        expect(flat || bare).toBe(true);
    });

    test("they stand up again after about five minutes, and not before", () => {
        const world = makeWorld();
        send(world, "supply-truck", "wheeled", [4, 6], [12, 6]);
        send(world, "main-tank", "tracked", [4, 9], [12, 9]);
        pass(world, 240);
        expect(pressed(world, 8, 6).flat).toBe(true);
        expect(pressed(world, 8, 9).flat).toBe(true);
        world.tileMap.ground.consumeDirtyTiles();
        pass(world, 90);
        expect(pressed(world, 8, 6)).toBeNull();
        expect(pressed(world, 8, 9)).toBeNull();
        expect(world.tileMap.ground.hasDirtyTiles()).toBe(true);
    });

    test("nothing grows on a bare trail until it is gone", () => {
        const world = makeWorld();
        for (let i = 0; i < 8; i++) send(world, "main-tank", "tracked", [4, 6], [12, 6]);
        const { ground } = world.tileMap;
        expect(ground.getWorn(8, 6)).toBeGreaterThanOrEqual(TRAIL_WORN_MIN);
        expect(pressed(world, 8, 6).bare).toBe(true);
        while (ground.getWorn(8, 6) >= TRAIL_WORN_MIN - 20) pass(world, 5);
        expect(pressed(world, 8, 6).bare).toBe(true);
        pass(world, 900);
        expect(ground.getWorn(8, 6)).toBe(0);
        expect(pressed(world, 8, 6)).toBeNull();
    });

    test("a saved match keeps them as they lie", () => {
        const world = makeWorld();
        send(world, "supply-truck", "wheeled", [4, 6], [12, 6]);
        const saved = JSON.parse(JSON.stringify(serializeMatch({ world, seed: 1, tileMap: world.tileMap })));
        const { tileMap } = deserializeMatch(saved, { world: new World() });
        expect(pressed(world, 8, 6, tileMap)).toEqual(pressed(world, 8, 6));
        expect(pressed(world, 8, 6, tileMap).flat).toBe(true);
    });

    test("nobody sees through the fog that an enemy came by, or which way", () => {
        const world = makeWorld();
        const { ground } = world.tileMap;
        const fog = new VisibilityGrid(24, 24);
        const sight = new GroundSightMemory(24, 24);
        const look = () => {
            world.simTimeMs += 500;
            return sight.sync(world.tileMap, fog, ["factionA"], world.simTimeMs, { force: true });
        };
        send(world, "supply-truck", "wheeled", [4, 6], [12, 6], { side: "factionB" });
        look();
        expect(sight.getPerceivedPlants(ground, 8, 6)).toBeNull();

        fog.addSource("scout", "factionA", 8, 6, 4);
        expect(look()).toBe(true);
        const seen = sight.getPerceivedPlants(ground, 8, 6);
        expect(seen).toEqual(pressed(world, 8, 6));

        fog.removeSource("scout");
        send(world, "main-tank", "tracked", [8, 2], [8, 10], { side: "factionB" });
        look();
        expect(pressed(world, 8, 6)).not.toEqual(seen);
        expect(sight.getPerceivedPlants(ground, 8, 6)).toEqual(seen);

        pass(world, 900);
        look();
        expect(sight.getPerceivedPlants(ground, 8, 6)).toEqual(seen);
        fog.addSource("scout", "factionA", 8, 6, 4);
        look();
        expect(sight.getPerceivedPlants(ground, 8, 6)).toBeNull();
    });
});
