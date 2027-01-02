/**
 * @jest-environment node
 */
import { World } from "../World.js";
import { CombatComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { TreeBirdsSystem } from "../TreeBirdsSystem.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { EMPTY_MS, birdsIn } from "../../game/treeBirds.js";

const SEED = 7;

function makeMatch(match = {}) {
    const world = new World();
    world.simTimeMs = 1000;
    const tileMap = new TileMap({ width: 48, height: 48, tileSize: 48, biome: "temperate", defaultTerrain: TERRAIN.TREES });
    const shots = [];
    const projectiles = { addImpactListener: (f) => shots.push(f), removeImpactListener: () => shots.pop() };
    const system = new TreeBirdsSystem(world, { match, tileMap, projectiles, seed: SEED });
    world.addSystem(system);
    return { world, tileMap, match, system, blast: (x, y) => shots.forEach((f) => f({ x: x * 48, y: y * 48 })), shots };
}

function run(world, ms = 300) {
    for (let t = 0; t < ms; t += 50) world.update(0.05); // moves the clock on as well
}

function unit(world, unitType, movementClass, x, y, { isMoving = true, side = "factionA" } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x * 48, y * 48));
    const movement = new MovementComponent();
    movement.movementClass = movementClass;
    movement.isMoving = isMoving;
    entity.addComponent(movement);
    entity.addComponent(new UnitComponent(unitType, side, 0, side));
    entity.addComponent(new CombatComponent(10, 5, 1000));
    world.refreshEntity(entity);
    return entity;
}

/** A tree with birds near the middle of the map. */
function tree({ match, tileMap }) {
    for (let y = 20; y < 30; y++) for (let x = 20; x < 30; x++) if (birdsIn(match.treeBirds, tileMap, x, y)) return { x: x + 0.5, y: y + 0.5 };
    throw new Error("no birds");
}

describe("M34: who wakes the birds", () => {
    test.each([["rifle-infantry", "infantry"], ["main-tank", "tracked"]])("%s does by walking or driving past, not by standing", (type, movementClass) => {
        const game = makeMatch();
        const { x, y } = tree(game);
        const entity = unit(game.world, type, movementClass, x + 1, y, { isMoving: false });
        run(game.world);
        expect(game.match.treeBirds.flocks).toHaveLength(0);
        entity.getComponent(MovementComponent).isMoving = true;
        run(game.world);
        expect(game.match.treeBirds.flocks.length).toBeGreaterThan(0);
    });

    test("nothing in the air does, and nobody further than two tiles", () => {
        const game = makeMatch();
        for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (x !== 24 || y !== 24) game.tileMap.setTerrain(x, y, TERRAIN.GROUND);
        game.match.treeBirds.shift = [24 - Math.floor(tree(makeMatch()).x), 24 - Math.floor(tree(makeMatch()).y)];
        unit(game.world, "scout-plane", "air", 24.5, 24.5);
        unit(game.world, "main-tank", "tracked", 27, 24.5);
        run(game.world);
        expect(game.match.treeBirds.flocks).toHaveLength(0);
        unit(game.world, "main-tank", "tracked", 26, 24.5);
        run(game.world);
        expect(game.match.treeBirds.flocks).toHaveLength(1);
    });

    test("who creeps disturbs nobody, until a shot", () => {
        const game = makeMatch();
        const { x, y } = tree(game);
        const creeping = [unit(game.world, "wadi-runner", "infantry", x, y), unit(game.world, "saboteur", "infantry", x, y)];
        run(game.world);
        expect(game.match.treeBirds.flocks).toHaveLength(0);
        creeping[0].getComponent(CombatComponent).lastAttackTime = game.world.simTimeMs + 50;
        run(game.world);
        expect(game.match.treeBirds.flocks.length).toBeGreaterThan(0);
    });

    test("a blast within eight tiles does", () => {
        const game = makeMatch();
        const { x, y } = tree(game);
        game.blast(x + 6, y);
        run(game.world, 50);
        expect(game.match.treeBirds.flocks.some((f) => f.x === Math.floor(x) && f.y === Math.floor(y)) || game.match.treeBirds.empty.length > 0).toBe(true);
    });

    test("at night they sleep through steps, not through shots", () => {
        const game = makeMatch();
        const { x, y } = tree(game);
        game.world.dayNight = { getClock: () => ({ phase: "night" }) };
        const soldier = unit(game.world, "rifle-infantry", "infantry", x, y);
        run(game.world);
        expect(game.match.treeBirds.flocks).toHaveLength(0);
        soldier.getComponent(CombatComponent).lastAttackTime = game.world.simTimeMs + 50;
        run(game.world);
        expect(game.match.treeBirds.flocks.length).toBeGreaterThan(0);
    });

    test("the wood is empty for 90 seconds", () => {
        const game = makeMatch();
        const { x, y } = tree(game);
        unit(game.world, "rifle-infantry", "infantry", x, y);
        run(game.world);
        const { nextId } = game.match.treeBirds;
        run(game.world, EMPTY_MS - 1000);
        expect(game.match.treeBirds.nextId).toBe(nextId);
        run(game.world, 2000);
        expect(game.match.treeBirds.nextId).toBeGreaterThan(nextId);
    });

    test("guards who see them look that way, also enemies, and nobody who is busy", () => {
        const game = makeMatch();
        const { x, y } = tree(game);
        const guard = unit(game.world, "rifle-infantry", "infantry", x + 8, y, { isMoving: false, side: "factionB" });
        const busy = unit(game.world, "rifle-infantry", "infantry", x + 8, y, { isMoving: false, side: "factionB" });
        const far = unit(game.world, "rifle-infantry", "infantry", x + 20, y, { isMoving: false, side: "factionB" });
        busy.getComponent(CombatComponent).target = guard;
        unit(game.world, "rifle-infantry", "infantry", x, y);
        run(game.world);
        expect(Math.cos(guard.getComponent(TransformComponent).rotation)).toBeLessThan(-0.8);
        expect(busy.getComponent(TransformComponent).rotation).toBe(0);
        expect(far.getComponent(TransformComponent).rotation).toBe(0);
    });

    test("a saved match goes on with the same birds", () => {
        const play = (game, ms) => {
            run(game.world, ms);
            return game.match.treeBirds;
        };
        const start = makeMatch();
        const { x, y } = tree(start);
        unit(start.world, "main-tank", "tracked", x, y);
        play(start, 2000);
        const loaded = makeMatch(JSON.parse(JSON.stringify(start.match)));
        loaded.world.simTimeMs = start.world.simTimeMs;
        unit(loaded.world, "main-tank", "tracked", x, y);
        expect(play(loaded, EMPTY_MS + 5000)).toEqual(play(start, EMPTY_MS + 5000));
    });

    test("they move along when the map grows", () => {
        const game = makeMatch();
        const { x, y } = tree(game);
        unit(game.world, "main-tank", "tracked", x, y);
        run(game.world);
        const [{ x: fx, toY }] = game.match.treeBirds.flocks;
        const before = birdsIn(game.match.treeBirds, game.tileMap, 22, 22);
        game.system.shiftPosition({ dx: 5, dy: 3 });
        expect(game.match.treeBirds.flocks[0]).toMatchObject({ x: fx + 5, toY: toY + 3 });
        expect(birdsIn(game.match.treeBirds, game.tileMap, 27, 25)).toEqual(before);
    });

    test("nothing is left behind after the match", () => {
        const game = makeMatch();
        game.system.destroy();
        expect(game.shots).toHaveLength(0);
    });
});
