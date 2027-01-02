/** Gate tests for EC83: crystal spreads along its seam, not as a square. */
import { World } from "../../World.js";
import { BuildingComponent, TransformComponent } from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { growSeam, roundness } from "../../../mapgen/crystalSeam.js";
import { BlossomTreeComponent, ResourceFieldSystem } from "../ResourceFieldSystem.js";
import { SEAM_REACH } from "../seamGrowth.js";

const T = 48;
const START = { x: 32, y: 46 };

/** A seam of 25 full tiles with its tree at (32, 32), on a map with a road, a lake and a building beside it. */
function makeField(seed, { planted = [], tree: treeState = {} } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: T });
    for (let y = 0; y < 64; y++) tileMap.setTerrain(39, y, TERRAIN.ROAD);
    for (let y = 20; y < 30; y++) for (let x = 20; x < 26; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
    const first = growSeam({
        seed, x: 32, y: 32, total: 25, reach: 6,
        canGrow: (x, y) => tileMap.getTerrain(x, y) === TERRAIN.GROUND && Math.hypot(x - START.x, y - START.y) >= 10
    });
    const nodeAt = new Map();
    const add = ({ x, y, amount, steps = 0 }) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((x + 0.5) * T, (y + 0.5) * T));
        const node = new ResourceNodeComponent("crystal", amount, 25, { variant: "green", regenerationRate: 2 });
        if (steps) node.seamSteps = steps;
        entity.addComponent(node);
        world.refreshEntity(entity);
        nodeAt.set(`${x},${y}`, node);
    };
    for (const { x, y, size } of first) add({ x, y, amount: Math.round(size * 100) });
    for (const tile of planted) add(tile);
    const seeded = [...planted];
    const system = new ResourceFieldSystem(world, {
        tileMap, tileSize: T, startingPositions: [START], startClearRadiusTiles: 10,
        onSeedCrystal: ({ tx, ty, steps }) => {
            seeded.push({ x: tx, y: ty, amount: 100, steps, atMs: world.simTimeMs });
            add(seeded[seeded.length - 1]);
        }
    });
    world.addSystem(system);
    const building = world.createEntity();
    building.addComponent(new TransformComponent(34 * T, 25 * T));
    building.addComponent(new BuildingComponent("power", { footprint: { width: 2, height: 2 } }));
    world.refreshEntity(building);
    const knot = first.reduce((a, b) => (b.size > a.size ? b : a));
    const treeEntity = world.createEntity();
    treeEntity.addComponent(new TransformComponent((knot.x + 0.5) * T, (knot.y + 0.5) * T));
    const tree = new BlossomTreeComponent({ tileSize: T, spreadTiles: 16, seed, ...treeState });
    treeEntity.addComponent(tree);
    world.refreshEntity(treeEntity);
    const play = (minutes) => { for (let s = 0; s < minutes * 120; s++) world.update(0.5); };
    return { world, tileMap, first, seeded, tree, nodeAt, play };
}
const places = (tiles) => tiles.map(({ x, y }) => `${x},${y}`);

test.each([1, 2, 3, 4, 5, 6])("seed %i: 16 new crystals over 15 minutes, along the cracks and no square", (seed) => {
    const { first, seeded, tileMap, play } = makeField(seed);
    play(1.5);
    expect(seeded.length).toBeLessThanOrEqual(2); // it used to be all 16 by now
    play(13.6);
    expect(seeded.length).toBeGreaterThanOrEqual(14);
    expect(seeded.length).toBeLessThanOrEqual(16);
    play(45);
    const after = seeded.length;
    expect(after).toBeLessThanOrEqual(16);
    const all = [...first, ...seeded];
    expect(new Set(places(all)).size).toBe(all.length);
    for (const { x, y, steps } of seeded) {
        const way = Math.min(...first.map((tile) => Math.max(Math.abs(tile.x - x), Math.abs(tile.y - y))));
        expect(way).toBeGreaterThanOrEqual(1);
        expect(way).toBeLessThanOrEqual(SEAM_REACH);
        expect(steps).toBeLessThanOrEqual(SEAM_REACH);
        expect(tileMap.getTerrain(x, y)).toBe(TERRAIN.GROUND);
        expect(Math.hypot(x - START.x, y - START.y)).toBeGreaterThanOrEqual(10);
        expect(x >= 33 && x <= 34 && y >= 24 && y <= 25).toBe(false);
    }
    // No block: a full disc or square would be 0.95 or more
    expect(roundness(all)).toBeLessThan(0.75);
});

test("the same seed grows the same tiles, also when the match is loaded halfway", () => {
    const whole = makeField(7);
    whole.play(16);
    const again = makeField(7);
    again.play(8);
    const { planted, spreadMs, seed, spreadTiles } = again.tree;
    const loaded = makeField(7, { planted: again.seeded, tree: { planted, spreadMs, seed, spreadTiles } });
    loaded.play(8);
    expect(places(loaded.seeded)).toEqual(places(whole.seeded));
    const other = makeField(8);
    other.play(16);
    expect(places(other.seeded)).not.toEqual(places(whole.seeded));
});

test("a harvested seam grows back beside what is left, not all at once", () => {
    const { nodeAt, play, first } = makeField(3, { tree: { spreadTiles: 16, planted: 16 } });
    const nodes = first.map((tile) => ({ ...tile, node: nodeAt.get(`${tile.x},${tile.y}`) }));
    for (const { node } of nodes.slice(4)) {
        node.regenerationRate = 0;
        node.harvest(1e6);
    }
    play(0.5);
    const back = nodes.slice(4).filter(({ node }) => node.currentAmount > 0);
    expect(back.length).toBeGreaterThan(0);
    expect(back.length).toBeLessThan(nodes.length - 4);
});
