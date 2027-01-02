/** Closing a mine, and its pit going back to nature (EC91): refund, steps in every climate, units in it, opened again, saves. */

import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { MapShift } from "../../../map/MapShift.js";
import { RECOVERY_STEPS, planNature, tilesOfPit, youngPlants } from "../../../map/pitRecovery.js";
import { createStripMineSite, shiftStripMineSite } from "../../../map/stripMines.js";
import { TERRAIN, TILE_FLAGS, TileMap, stampStripMineOnTileMap } from "../../../map/TileMap.js";
import rules from "../../../../public/assets/data/rules.json";
import units from "../../../../public/assets/data/units.json";
import { CommandComponent, Entity, HealthComponent, MovementComponent, TransformComponent, UnitComponent, World } from "../../index.js";
import { MineDepthSystem } from "../MineDepthSystem.js";
import { MineRecoverySystem } from "../MineRecoverySystem.js";
import { MobileMineComponent, MobileMineSystem } from "../MobileMineSystem.js";
import { PollutionSystem } from "../PollutionSystem.js";

const T = 48;
const SIZE = 64;
const CLIMATES = ["temperate", "desert", "winter", "wetland"];
const { recovery, closing } = rules.mining;
const secondsTo = (name) => RECOVERY_STEPS.slice(0, RECOVERY_STEPS.indexOf(name) + 1).reduce((sum, step) => sum + recovery.seconds[step], 0);
const GREEN = secondsTo("wood");

function build({ world, tileMap, sites, match }) {
    const events = [];
    const mines = new MobileMineSystem(world, { stripMines: sites, rules: rules.mining, tileSize: T });
    const depths = new MineDepthSystem(world, { tileMap, stripMines: sites, rules: rules.mining });
    const pits = new MineRecoverySystem(world, {
        match, tileMap, stripMines: sites, rules: rules.mining, unitDefs: new Map(Object.entries(units)), seed: 7, onEvent: (event) => events.push(event)
    });
    for (const system of [mines, depths, pits]) world.addSystem(system);
    return { mines, depths, pits, events };
}

/** A big pit in the middle of an empty map, with a mine of side `a` on its first patch. */
function setup({ biome = "temperate", side = "a", size = 20 } = {}) {
    Entity.nextId = 1;
    const world = new World();
    const tileMap = new TileMap({ width: SIZE, height: SIZE, biome });
    const site = createStripMineSite({ id: "pit", x: 20, y: 20, width: size, height: size, resourceType: "copper", pocketCount: 2 });
    stampStripMineOnTileMap(tileMap, site);
    const match = { resources: { a: {}, b: {} }, neutralTowns: [], pollution: 0 };
    const parts = build({ world, tileMap, sites: [site], match });
    const before = snapshot(tileMap);
    const unit = (type, x, y, owner = side, movementClass = "tracked") => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((x + 0.5) * T, (y + 0.5) * T));
        entity.addComponent(new HealthComponent(650, "heavy"));
        entity.addComponent(new UnitComponent(type, owner, 0));
        entity.addComponent(new MovementComponent());
        entity.getComponent(MovementComponent).movementClass = movementClass;
        world.refreshEntity(entity);
        return entity;
    };
    const mineOn = (patch, owner = side) => {
        const entity = unit("mobile-mine", patch.tiles[0].x, patch.tiles[0].y, owner);
        entity.addComponent(new CommandComponent());
        entity.addComponent(new MobileMineComponent());
        world.refreshEntity(entity);
        entity.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
        run(world, 1);
        expect(entity.getComponent(MobileMineComponent).unpacked).toBe(true);
        return entity;
    };
    return { world, tileMap, site, match, before, unit, mineOn, ...parts };
}

const snapshot = (tileMap) => ({ heights: Array.from(tileMap.terrainHeight), flags: Array.from(tileMap.flags), terrain: Array.from(tileMap.terrain) });
function run(world, seconds) {
    for (let i = 0; i < Math.round(seconds * 15); i++) world.stepFixedTick(1 / 15);
}
const mineOf = (entity) => entity.getComponent(MobileMineComponent);
const tileOf = (entity) => {
    const { x, y } = entity.getComponent(TransformComponent);
    return [Math.floor(x / T), Math.floor(y / T)];
};
/** A pit whose only mine was closed; the recovery starts now. */
function closed(options) {
    const s = setup(options);
    const mine = s.mineOn(s.site.seamPockets[0]);
    expect(s.pits.close(mine)).toBe(true);
    run(s.world, closing.seconds + 0.2);
    expect(mine.active).toBe(false);
    return s;
}

describe("closing", () => {
    test("the crew needs a minute, digs no more, and half of the machine, a quarter of its works and its store come back", () => {
        const { world, site, match, pits, depths, mineOn, events } = setup();
        const entity = mineOn(site.seamPockets[0]);
        depths.start(entity);
        run(world, rules.mining.levels[1].seconds + 1);
        const { costs } = units["mobile-mine"];
        const works = rules.mining.levels[1].costs;
        const offer = pits.offerOf(entity);
        expect(offer.refund).toEqual({
            food: Math.floor(costs.food / 2),
            concrete: Math.floor(costs.concrete / 2 + works.concrete / 4),
            steel: Math.floor(costs.steel / 2 + works.steel / 4)
        });
        mineOf(entity).storedAmount = 25;
        expect(pits.close(entity)).toBe(true);
        expect(pits.close(entity)).toBe(false);
        expect(pits.offerOf(entity)).toBeNull();
        expect(depths.nextOf(entity)).toBeNull();
        run(world, closing.seconds - 1);
        expect(entity.active).toBe(true);
        expect(mineOf(entity).storedAmount).toBe(25);
        run(world, 1.2);
        expect(entity.active).toBe(false);
        expect(match.resources.a).toMatchObject({ ...offer.refund, copper: 25 });
        expect(events[0]).toMatchObject({ type: "mobile-mine:closed", side: "a", siteId: "pit" });
    });

    test("only an unpacked mine can be closed, never an oil rig", () => {
        const { pits, site, mineOn } = setup();
        const entity = mineOn(site.seamPockets[0]);
        mineOf(entity).unitType = "oil-rig";
        expect(pits.close(entity)).toBe(false);
        Object.assign(mineOf(entity), { unitType: "mobile-mine", unpacked: false });
        expect(pits.close(entity)).toBe(false);
    });

    test("a mine that is shot leaves its pit as it is, also while the crew takes it down", () => {
        const { world, site, match, pits, mineOn, tileMap, before } = setup();
        const entity = mineOn(site.seamPockets[0]);
        pits.close(entity);
        run(world, 30);
        entity.getComponent(HealthComponent).takeDamage(100000, "bullet");
        entity.active = false;
        run(world, GREEN);
        expect(match.resources.a).toEqual({});
        expect(site.recovery).toBeUndefined();
        expect(snapshot(tileMap)).toEqual(before);
    });

    test("the pit waits until the last mine in it is gone", () => {
        const { world, site, pits, mineOn } = setup();
        const first = mineOn(site.seamPockets[0]);
        const second = mineOn(site.seamPockets[1], "b");
        pits.close(first);
        run(world, closing.seconds + 30);
        expect(site.recovery).toBeUndefined();
        pits.close(second);
        run(world, closing.seconds + 1);
        expect(site.recovery).toMatchObject({ step: 0, by: "b" });
    });
});

describe.each(CLIMATES)("the recovery in a %s climate", (biome) => {
    test("edge, soil, grass, bushes and trees, each at its time; every seam can still be reached", () => {
        const { world, site, tileMap, match } = closed({ biome });
        const tiles = tilesOfPit(site);
        const { lake, plants } = site.recovery;
        const trees = plants.filter(({ kind }) => kind === "tree");
        expect(trees.length).toBeGreaterThanOrEqual(6);
        expect(plants.length - trees.length).toBeGreaterThanOrEqual(6);
        expect(lake.length > 0).toBe(biome === "wetland");
        const count = (terrain) => tiles.filter(({ x, y }) => tileMap.getTerrain(x, y) === terrain).length;
        const lowest = () => Math.min(...tiles.map(({ x, y }) => tileMap.getHeight(x, y)));

        expect(lowest()).toBe(-2);
        run(world, recovery.seconds.edge);
        expect(lowest()).toBe(-1);
        run(world, recovery.seconds.soil);
        expect(lowest()).toBe(0);
        expect(count(TERRAIN.WATER)).toBe(lake.length);
        const { length: shore } = site.recovery.shore;
        expect(count(TERRAIN.EARTH)).toBe(tiles.length - lake.length - shore);
        run(world, recovery.seconds.grass);
        expect(count(TERRAIN.GROUND)).toBeGreaterThan(tiles.length / 4);
        expect(count(TERRAIN.EARTH)).toBeGreaterThan(0);
        run(world, recovery.seconds.meadow);
        expect(count(TERRAIN.EARTH)).toBe(0);
        expect(youngPlants([site], SIZE).size).toBe(0);
        run(world, recovery.seconds.bushes);
        expect(youngPlants([site], SIZE).size).toBe(plants.length);
        expect(count(TERRAIN.TREES)).toBe(0);
        run(world, recovery.seconds.saplings);
        expect(count(TERRAIN.TREES)).toBe(trees.length);
        const size = () => youngPlants([site], SIZE).get(trees[0].y * SIZE + trees[0].x).size;
        const small = size();
        run(world, recovery.seconds.wood);
        expect(size()).toBeGreaterThan(small);
        expect(site.recovery.step).toBe(RECOVERY_STEPS.length);
        expect(match.wildHerds).toHaveLength(1);

        // Wheels get over the ground and to every seam, but not into the lake; nobody builds over the ore
        const open = new Set();
        const queue = [[2, 2]];
        while (queue.length > 0) {
            const [x, y] = queue.pop();
            if (open.has(`${x},${y}`) || !tileMap.isPassable(x, y, "wheeled")) continue;
            open.add(`${x},${y}`);
            queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
        for (const { x, y } of site.seamTiles) expect(open.has(`${x},${y}`)).toBe(true);
        for (const { x, y } of lake) expect(tileMap.isPassable(x, y, "tracked")).toBe(false);
        for (const { x, y } of tiles) expect(tileMap.hasFlag(x, y, TILE_FLAGS.UNBUILDABLE)).toBe(true);
    });

    test("the same seed gives the same plants, another seed others", () => {
        const { site } = setup({ biome });
        expect(planNature(site, { biome, seed: 3 })).toEqual(planNature(site, { biome, seed: 3 }));
        expect(planNature(site, { biome, seed: 3 })).not.toEqual(planNature(site, { biome, seed: 4 }));
    });

    test.each(["a", "b"])("a mine of side %s opens the pit again as it was on the first day", (owner) => {
        const { world, site, tileMap, before, match, mineOn, depths } = closed({ biome });
        run(world, GREEN);
        const mine = mineOn(site.seamPockets[0], owner);
        expect(snapshot(tileMap).heights).toEqual(before.heights);
        expect(snapshot(tileMap).flags).toEqual(before.flags);
        expect(tilesOfPit(site).some(({ x, y }) => [TERRAIN.TREES, TERRAIN.WATER, TERRAIN.SHORE].includes(tileMap.getTerrain(x, y)))).toBe(false);
        expect(site.recovery).toBeUndefined();
        expect(site.filled).toBeUndefined();
        expect(match.wildHerds).toHaveLength(0);
        expect(depths.nextOf(mine)).toMatchObject({ level: 2, again: false });
        run(world, 60);
        expect(mineOf(mine).storedAmount).toBeGreaterThan(0);
    });
});

test("small pits get their plants as well, and no lake where there is no room for one", () => {
    for (const biome of CLIMATES) {
        const { site } = setup({ biome, size: 10 });
        const { plants, lake } = planNature(site, { biome, seed: 1 });
        expect(plants.length).toBeGreaterThan(0);
        if (lake.length > 0) expect(lake.length).toBeGreaterThanOrEqual(6);
    }
});

test("a pit that had grown goes green as a whole, and opens again at its first size", () => {
    const { world, site, tileMap, before, pits, depths, mineOn } = setup();
    const first = site.pitTiles.length;
    const bounds = { x: site.x, y: site.y, width: site.width, height: site.height };
    const mine = mineOn(site.seamPockets[0]);
    depths.start(mine);
    run(world, rules.mining.levels[1].seconds + 1);
    const grown = tilesOfPit(site);
    expect(site.pitTiles.length).toBeGreaterThan(first);
    pits.close(mine);
    run(world, closing.seconds + GREEN + 1);
    for (const { x, y } of grown) expect(tileMap.getHeight(x, y)).toBe(0);
    mineOn(site.seamPockets[1]);
    expect(site.pitTiles).toHaveLength(first);
    expect(site).toMatchObject(bounds);
    expect(snapshot(tileMap).heights).toEqual(before.heights);
    expect(snapshot(tileMap).flags).toEqual(before.flags);
});

test("a mine that comes before the crew has touched the ground keeps the works there", () => {
    const { world, site, pits, depths, mineOn } = setup();
    const mine = mineOn(site.seamPockets[0]);
    depths.start(mine);
    run(world, rules.mining.levels[1].seconds + 1);
    pits.close(mine);
    run(world, closing.seconds + 5);
    const next = mineOn(site.seamPockets[0]);
    expect(site.recovery).toBeUndefined();
    expect(depths.nextOf(next)).toMatchObject({ level: 2, again: true });
    run(world, 5);
    expect(site.recovery).toBeUndefined();
});

test("units in the pit come out on top, and out of the lake and the young trees", () => {
    const { world, site, tileMap, unit } = closed({ biome: "wetland" });
    const { lake, plants } = site.recovery;
    const swimmer = unit("main-tank", lake[0].x, lake[0].y);
    run(world, secondsTo("soil"));
    expect(tileMap.isPassable(...tileOf(swimmer), "tracked")).toBe(true);
    const tree = plants.find(({ kind }) => kind === "tree");
    run(world, secondsTo("bushes") - secondsTo("soil"));
    run(world, recovery.seconds.saplings - 3);
    const tank = unit("main-tank", tree.x, tree.y);
    tank.getComponent(MovementComponent).isMoving = true;
    const soldier = unit("rifleman", tree.x, tree.y, "a", "infantry");
    run(world, recovery.holdSeconds + 3);
    // The tank stops the trees from growing for as long as it drives about there
    expect(site.recovery.step).toBe(RECOVERY_STEPS.indexOf("saplings"));
    tank.getComponent(MovementComponent).isMoving = false;
    run(world, recovery.holdSeconds + 3);
    expect(tileMap.getTerrain(tree.x, tree.y)).toBe(TERRAIN.TREES);
    expect(tileOf(soldier)).toEqual([tree.x, tree.y]);
    expect(tileMap.isPassable(...tileOf(tank), "tracked")).toBe(true);
});

test("a truck left behind in the pit neither stops the recovery nor stays where trees will stand", () => {
    const { world, site, unit } = closed();
    const tree = site.recovery.plants.find(({ kind }) => kind === "tree");
    const truck = unit("mine-truck", tree.x, tree.y, "a", "wheeled");
    run(world, secondsTo("bushes") + 0.5);
    expect(site.recovery.step).toBe(RECOVERY_STEPS.indexOf("saplings"));
    expect(truck.getComponent(MovementComponent).isMoving).toBe(true);
});

test("units in the pit get out of the way when it opens again", () => {
    const { world, site, tileMap, unit, mineOn } = closed();
    run(world, GREEN);
    const bench = site.filled.pitTiles.find(({ wasFloor }) => !wasFloor);
    const tank = unit("main-tank", bench.x, bench.y);
    mineOn(site.seamPockets[0]);
    expect(tileMap.getHeight(...tileOf(tank))).toBe(0);
});

test("fresh craters hold young ground up, old ones don't", () => {
    const { world, site, tileMap } = closed();
    run(world, secondsTo("meadow"));
    const before = site.recovery.ms;
    const [tile] = tilesOfPit(site);
    tileMap.ground.setShelled(tile.x, tile.y, 200);
    run(world, recovery.holdSeconds - 1);
    expect(site.recovery.ms - before).toBeLessThan(1100);
    run(world, 30);
    expect(site.recovery.ms - before).toBeGreaterThan(15000);
});

test("towns near by trust the side that closed it, those far away don't", () => {
    const s = setup();
    s.match.neutralTowns = [{ id: "near", x: 10, y: 30, trust: {} }, { id: "far", x: 400, y: 30, trust: {} }];
    s.pits.close(s.mineOn(s.site.seamPockets[0]));
    run(s.world, closing.seconds + GREEN + 1);
    expect(s.match.neutralTowns.map(({ trust }) => trust.a ?? 0)).toEqual([recovery.trust.meadow + recovery.trust.wood, 0]);
});

test("smog falls faster with a green pit", () => {
    const smogAfter = (isGreen) => {
        const { world, match } = isGreen ? closed() : setup();
        if (isGreen) run(world, GREEN);
        match.pollution = 50;
        world.addSystem(new PollutionSystem(world, { match, rules: rules.smog }));
        run(world, 120);
        return match.pollution;
    };
    expect(smogAfter(true)).toBeLessThan(smogAfter(false));
});

test.each(["edge", "soil", "meadow", "saplings", "wood"])("a match saved after step %s goes on alike", (name) => {
    const s = closed({ biome: "wetland" });
    run(s.world, secondsTo(name) + 7);
    const json = serializeMatch({ world: s.world, match: s.match, tileMap: s.tileMap, stripMines: [s.site] });
    const world = new World();
    const loaded = deserializeMatch(json, { world });
    const site = (loaded.stripMines ?? JSON.parse(json).stripMines)[0];
    build({ world, tileMap: loaded.tileMap, sites: [site], match: loaded.match });
    expect(site).toEqual(JSON.parse(JSON.stringify(s.site)));
    for (const each of [s.world, world]) run(each, 100);
    expect(site).toEqual(JSON.parse(JSON.stringify(s.site)));
    expect(snapshot(loaded.tileMap)).toEqual(snapshot(s.tileMap));
});

test("when the map grows, the lake and the plants stay on their ground", () => {
    const { world, site } = closed({ biome: "wetland" });
    run(world, secondsTo("soil"));
    const shift = new MapShift({ dx: 10, dy: 5, oldWidth: SIZE, oldHeight: SIZE, width: SIZE + 10, height: SIZE + 5, tileSize: T });
    const moved = shiftStripMineSite(site, shift);
    const by = (tiles) => tiles.map(({ x, y }) => [x + 10, y + 5]);
    const places = (tiles) => tiles.map(({ x, y }) => [x, y]);
    for (const key of ["lake", "shore", "plants"]) expect(places(moved.recovery[key])).toEqual(by(site.recovery[key]));
    expect(places(moved.filled.pitTiles)).toEqual(by(site.filled.pitTiles));
});
