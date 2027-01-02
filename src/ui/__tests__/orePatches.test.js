import { Entity } from "../../ecs/Entity.js";
import { World } from "../../ecs/World.js";
import { CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { MobileMineComponent, MobileMineSystem } from "../../ecs/economy/MobileMineSystem.js";
import { createStripMineSite } from "../../map/stripMines.js";
import rules from "../../../public/assets/data/rules.json";
import { drawOreMark, knownPatches, outlineOf, patchHint } from "../orePatches.js";
import { seamsForSelection } from "../SeepOverlay.js";

const T = 48;
let world;
let site;
beforeEach(() => {
    Entity.nextId = 1;
    world = new World();
    site = createStripMineSite({ id: "pit", x: 2, y: 2, width: 14, height: 13, resourceType: "copper", pocketCount: 2 });
});

const mineOn = ({ x, y }, side = "a") => {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((x + 0.5) * T, (y + 0.5) * T));
    entity.addComponent(new UnitComponent("mobile-mine", side, 100, side, side, 0));
    entity.addComponent(new HealthComponent(300));
    entity.addComponent(new MovementComponent());
    entity.addComponent(new CommandComponent());
    entity.addComponent(new MobileMineComponent());
    return world.refreshEntity(entity);
};
const unpack = (entity) => {
    world.addSystem(new MobileMineSystem(world, { stripMines: [site], rules: rules.mining, tileSize: T }));
    entity.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
};
const run = (seconds) => { for (let i = 0; i < Math.round(seconds * 15); i++) world.stepFixedTick(1 / 15); };

test("every patch lies under the deepest floor", () => {
    for (const [width, height, lobeMode, rampCount, pocketCount] of [[12, 12, "wings", 1, 2], [16, 15, "canyon", 2, 3], [22, 19, "cross", 3, 4]]) {
        const pit = createStripMineSite({ id: "p", x: 0, y: 0, width, height, lobeMode, rampCount, pocketCount });
        const depth = new Map(pit.pitTiles.map((tile) => [`${tile.x},${tile.y}`, tile.depth]));
        for (const { x, y } of pit.seamTiles) expect(depth.get(`${x},${y}`)).toBe(2);
    }
});

test("selecting a mobile mine, or building one, outlines the free patches that the player has seen", () => {
    const entity = mineOn(site.seamTiles[0]);
    const ask = (more = {}) => seamsForSelection({ selected: [], stripMines: [site], entities: world.entities, world, ...more });
    expect(ask()).toEqual([]);
    expect(ask({ isMineComing: true })).toHaveLength(2);
    const shown = ask({ selected: [entity] });
    expect(shown.map(({ resourceType }) => resourceType)).toEqual(["copper", "copper"]);
    expect(ask({ selected: [entity], isExplored: () => false })).toEqual([]);
    const [first] = shown;
    expect(ask({ selected: [entity], isExplored: (x, y) => first.tiles.some((t) => t.x === x && t.y === y) })).toEqual([first]);
});

test("a patch with a mine on it is taken, but only once the player sees that mine", () => {
    const entity = mineOn(site.seamTiles[0], "b");
    unpack(entity);
    run(0.2);
    expect(entity.getComponent(MobileMineComponent).unpacked).toBe(true);
    const free = (isSeen) => knownPatches({ stripMines: [site], entities: world.entities, isSeen }).map(({ isFree }) => isFree);
    expect(free(() => true)).toEqual([false, true]);
    expect(free(() => false)).toEqual([true, true]);
    const { x: tx, y: ty } = site.seamTiles[0];
    const hint = (isSeen) => patchHint({ stripMines: [site], entities: world.entities, tx, ty, isSeen, rules: rules.mining });
    expect(hint(() => true)).toMatch(/taken/);
    expect(hint(() => false)).toMatch(/free/);
});

test("pointing at a patch says what lies there and how rich it is, and nothing beside it", () => {
    const { x: tx, y: ty } = site.seamTiles[0];
    const ask = (x, y) => patchHint({ stripMines: [site], entities: [], tx: x, ty: y, rules: rules.mining });
    expect(ask(tx, ty)).toMatch(/^Copper ore, deep below\. (Rich|Average|Poor): \d+ a minute\. This patch is free/);
    expect(ask(0, 0)).toBe("");
});

test("a mine digs through plain rock for 20 seconds, whoever owns it, then ore comes", () => {
    for (const side of ["a", "b"]) {
        world = new World();
        const entity = mineOn(site.seamTiles[0], side);
        unpack(entity);
        run(19.5);
        const mine = entity.getComponent(MobileMineComponent);
        expect(mine.isInRock(world.simTimeMs)).toBe(true);
        expect(mine.storedAmount).toBe(0);
        run(3.5);
        expect(mine.isInRock(world.simTimeMs)).toBe(false);
        expect(mine.storedAmount).toBeGreaterThan(0);
    }
});

test("a mine from an older save goes on with ore", () => {
    const entity = mineOn(site.seamTiles[0]);
    unpack(entity);
    run(0.2);
    const old = { ...entity.getComponent(MobileMineComponent) };
    delete old.oreAtMs;
    const mine = new MobileMineComponent(old);
    expect(mine.isInRock(world.simTimeMs)).toBe(false);
});

test("each material has an icon of its own shape", () => {
    const shapes = ["steel", "copper", "concrete"].map((type) => {
        const calls = [];
        drawOreMark({ fillRect: (...a) => calls.push(["rect", ...a]), beginPath: () => {}, arc: (...a) => calls.push(["arc", ...a]), fill: () => {} }, type, 0, 0, 24);
        return JSON.stringify(calls);
    });
    expect(new Set(shapes).size).toBe(3);
});

test("the outline goes around the patch and not through it", () => {
    expect(outlineOf([{ x: 1, y: 1 }, { x: 2, y: 1 }])).toHaveLength(6);
});
