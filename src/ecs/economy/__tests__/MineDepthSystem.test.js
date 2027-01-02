/** Mines that dig deeper (EC46): levels and prices, the ring and what stops it, units on it, pits taken over, saves. */

import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { groundBesidePit } from "../../../map/pitGrowth.js";
import { createStripMineSite, shiftStripMineSite } from "../../../map/stripMines.js";
import { MapShift } from "../../../map/MapShift.js";
import { TERRAIN, TileMap, stampStripMineOnTileMap } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import rules from "../../../../public/assets/data/rules.json";
import { CommandComponent, Entity, HealthComponent, MovementComponent, TransformComponent, UnitComponent, World } from "../../index.js";
import { MineDepthSystem } from "../MineDepthSystem.js";
import { MobileMineComponent, MobileMineSystem } from "../MobileMineSystem.js";
import { mineOutput } from "../mineLevels.js";

const T = 48;
const SIZE = 48;
const METALS = ["steel", "concrete", "copper"];

/** A pit in the middle of an empty map, with a mine at work on its first patch. */
function setup({ resourceType = "copper", side = "a", blocks = () => false } = {}) {
    Entity.nextId = 1;
    const world = new World();
    const tileMap = new TileMap({ width: SIZE, height: SIZE });
    const site = createStripMineSite({ id: "pit", x: 16, y: 16, width: 14, height: 14, resourceType, pocketCount: 2 });
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (blocks(x, y)) tileMap.setTerrain(x, y, TERRAIN.WATER);
    stampStripMineOnTileMap(tileMap, site);
    const events = [];
    const changed = [];
    const mines = new MobileMineSystem(world, { stripMines: [site], rules: rules.mining, tileSize: T });
    const depths = new MineDepthSystem(world, {
        tileMap, stripMines: [site], rules: rules.mining, onEvent: (event) => events.push(event), onGroundChanged: (x, y) => changed.push([x, y])
    });
    world.addSystem(mines);
    world.addSystem(depths);
    const mineOn = (pocket, owner = side) => {
        const entity = world.createEntity();
        const { x, y } = pocket.tiles[0];
        entity.addComponent(new TransformComponent((x + 0.5) * T, (y + 0.5) * T));
        entity.addComponent(new HealthComponent(650, "heavy"));
        entity.addComponent(new UnitComponent("mobile-mine", owner, 0));
        entity.addComponent(new MovementComponent());
        entity.addComponent(new CommandComponent());
        entity.addComponent(new MobileMineComponent());
        world.refreshEntity(entity);
        entity.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
        run(world, 20);
        expect(entity.getComponent(MobileMineComponent).unpacked).toBe(true);
        return entity;
    };
    const entity = mineOn(site.seamPockets[0]);
    return { world, tileMap, site, depths, events, changed, mineOn, entity, mine: entity.getComponent(MobileMineComponent) };
}

function run(world, seconds) {
    for (let i = 0; i < seconds * 15; i++) world.stepFixedTick(1 / 15);
}

/** Dig one level and wait until it is done. */
function dig({ world, depths }, entity) {
    const next = depths.nextOf(entity);
    expect(depths.start(entity)).toBe(true);
    run(world, next.seconds + 1);
    return next;
}

const heightsOf = (tileMap) => Array.from({ length: SIZE * SIZE }, (_, i) => tileMap.getHeight(i % SIZE, Math.floor(i / SIZE)));

describe("levels", () => {
    test.each(METALS)("%s: four levels, each dearer, each with the tier of its number, each with more output", (resourceType) => {
        const match = setup({ resourceType });
        const { entity, mine, site, events } = match;
        const first = mine.yieldPerMinute;
        const outputs = [1];
        let dearest = 0;
        for (let level = 2; level <= 4; level++) {
            const next = dig(match, entity);
            expect(next).toMatchObject({ level, tier: level, again: false });
            const price = Object.values(next.costs).reduce((sum, amount) => sum + amount, 0);
            expect(price).toBeGreaterThan(dearest);
            dearest = price;
            expect(mine.level).toBe(level);
            expect(site.seamPockets[0].level).toBe(level);
            outputs.push(Math.round((mine.yieldPerMinute / first) * 10) / 10);
            if (level === 4) expect(next.name).toBe(resourceType === "concrete" ? "Second quarry face" : "Shaft mine");
        }
        expect(outputs).toEqual([1, 2, 3.5, 5]);
        expect(match.depths.nextOf(entity)).toBeNull();
        expect(match.depths.start(entity)).toBe(false);
        expect(events.map(({ type, level }) => [type, level])).toEqual([2, 3, 4].map((level) => ["mobile-mine:deeper", level]));
        expect(mine.storeCapacity).toBeGreaterThan(rules.mining.levels[0].store);
    });

    test("it digs at half speed while the edge is cleared, and a second order meanwhile does nothing", () => {
        const { world, depths, entity, mine, site } = setup();
        expect(depths.start(entity)).toBe(true);
        run(world, 5);
        expect(mineOutput(mine, site, rules.mining)).toBe(0.5);
        expect(depths.start(entity)).toBe(false);
        expect(mine.level).toBe(1);
    });

    test("an oil rig and a mine that hasn't unpacked have no next level", () => {
        const { depths, mine, entity } = setup();
        mine.unpacked = false;
        expect(depths.nextOf(entity)).toBeNull();
        Object.assign(mine, { unpacked: true, unitType: "oil-rig" });
        expect(depths.nextOf(entity)).toBeNull();
    });
});

describe("the ring", () => {
    test("the pit gets wider each time, its floor stays in reach, and two trucks still get past each other", () => {
        const match = setup();
        const { tileMap, site, entity } = match;
        for (let level = 2; level <= 4; level++) {
            const before = site.pitTiles.length;
            dig(match, entity);
            expect(site.pitTiles.length).toBeGreaterThan(before + 8);
            const layer = new NavMap(tileMap).layer("wheeled", 4);
            const outside = layer.nearestFit(2, 2);
            for (const { tiles } of site.seamPockets) {
                expect(layer.componentOf(layer.nearestFit(tiles[0].x - 2, tiles[0].y - 2))).toBe(layer.componentOf(outside));
            }
        }
        for (const { x, y } of site.seamTiles) expect(tileMap.getHeight(x, y)).toBe(-2);
    });

    test("water on one side: it grows to the others and keeps clear of the bank", () => {
        const blocks = (x) => x < 15;
        const match = setup({ blocks });
        const open = setup();
        dig(open, open.entity);
        dig(match, match.entity);
        expect(match.site.pitTiles.length).toBeLessThan(open.site.pitTiles.length);
        expect(match.site.pitTiles.length).toBeGreaterThan(setup().site.pitTiles.length);
        expect(Math.min(...match.site.pitTiles.map(({ x }) => x))).toBeGreaterThan(15);
        expect(match.site.seamPockets[0].cramped).toBeUndefined();
    });

    test("no room on any side: no ring, the panel can say so, and the level gives three quarters of its gain", () => {
        const blocks = (x, y) => x < 15 || y < 15 || x > 30 || y > 31;
        const match = setup({ blocks });
        const before = match.site.pitTiles.length;
        expect(match.depths.hasRoom(match.entity)).toBe(false);
        dig(match, match.entity);
        expect(match.site.pitTiles.length).toBe(before);
        expect(match.site.seamPockets[0].cramped).toEqual([2]);
        expect(mineOutput(match.mine, match.site, rules.mining)).toBe(1.75);
    });

    test("it leaves a rival's patch in the same pit, and the mine there, as they are", () => {
        const match = setup();
        const other = match.site.seamPockets[1];
        const rival = match.mineOn(other, "b");
        const was = { x: rival.getComponent(TransformComponent).x, yields: rival.getComponent(MobileMineComponent).yieldPerMinute };
        for (let level = 2; level <= 4; level++) dig(match, match.entity);
        expect(other.level).toBeUndefined();
        expect(rival.getComponent(MobileMineComponent)).toMatchObject({ level: 1, yieldPerMinute: was.yields, unpacked: true });
        expect(rival.getComponent(TransformComponent).x).toBe(was.x);
        for (const { x, y } of other.tiles) expect(match.tileMap.getHeight(x, y)).toBe(-2);
    });

    test("whoever stands where it is dug gets out onto the ground beside it, alive", () => {
        const match = setup();
        const { world, depths, site, entity, tileMap } = match;
        const spots = depths.planRing(site, site.seamPockets[0].id).ring.slice(0, 5);
        const units = spots.map(({ x, y }, i) => {
            const unit = world.createEntity();
            unit.addComponent(new TransformComponent((x + 0.5) * T, (y + 0.5) * T));
            unit.addComponent(new HealthComponent(100, "light"));
            unit.addComponent(new UnitComponent("rifle", i % 2 ? "a" : "b", 0));
            unit.addComponent(new MovementComponent());
            return world.refreshEntity(unit);
        });
        dig(match, entity);
        for (const unit of units) {
            const { x, y } = unit.getComponent(TransformComponent);
            expect(tileMap.getHeight(Math.floor(x / T), Math.floor(y / T))).toBe(0);
            expect(unit.getComponent(HealthComponent).isDead).toBe(false);
        }
    });

    test("from the third level on the belt ends on open ground beside the pit, and trucks load there", () => {
        const match = setup();
        dig(match, match.entity);
        expect(match.depths.loadingTileOf(match.mine)).toBeNull();
        dig(match, match.entity);
        const rim = match.depths.loadingTileOf(match.mine);
        expect(match.tileMap.getHeight(rim.x, rim.y)).toBe(0);
        expect(rim).toEqual(groundBesidePit(match.tileMap, match.site, match.mine.seamTileX, match.mine.seamTileY));
    });
});

describe("a pit remembers", () => {
    test("who unpacks on a deep patch starts at the first level and pays half for each that was dug before, without a new ring", () => {
        const match = setup();
        const full = dig(match, match.entity);
        dig(match, match.entity);
        match.entity.getComponent(HealthComponent).takeDamage(1e6);
        run(match.world, 1);
        match.world.removeEntity?.(match.entity);
        const size = match.site.pitTiles.length;
        const heir = match.mineOn(match.site.seamPockets[0], "b");
        const again = match.depths.nextOf(heir);
        expect(again).toMatchObject({ level: 2, again: true, seconds: full.seconds / 2 });
        for (const [type, amount] of Object.entries(full.costs)) expect(again.costs[type]).toBe(Math.ceil(amount / 2));
        dig(match, heir);
        dig(match, heir);
        expect(match.site.pitTiles.length).toBe(size);
        expect(match.depths.nextOf(heir)).toMatchObject({ level: 4, again: false });
    });

    test("a saved mine goes on digging, and one saved before mines had levels is at the first", () => {
        const match = setup();
        dig(match, match.entity);
        match.depths.start(match.entity);
        run(match.world, 10);
        const saved = JSON.parse(serializeMatch({ world: match.world, tileMap: match.tileMap, meta: {} }));
        const load = () => {
            const world = new World();
            deserializeMatch(JSON.stringify(saved), { world, verifyChecksum: false });
            return [...world.entities].find((entity) => entity.hasComponent(MobileMineComponent)).getComponent(MobileMineComponent);
        };
        expect(load()).toMatchObject({ level: 2, deeperMs: match.mine.deeperMs, deeperTotalMs: match.mine.deeperTotalMs });
        const text = JSON.stringify(saved).replace(/"level":2,?/g, "").replace(/"deeper(Total)?Ms":[\d.]+,?/g, "").replace(/,}/g, "}");
        Object.assign(saved, JSON.parse(text));
        expect(load()).toMatchObject({ level: 1, deeperMs: 0 });
    });

    test("the loading place moves along when the map grows", () => {
        const match = setup();
        dig(match, match.entity);
        dig(match, match.entity);
        const [pocket] = match.site.seamPockets;
        const shift = new MapShift({ dx: 7, dy: 3, tileSize: T, oldWidth: SIZE, oldHeight: SIZE, width: SIZE + 7, height: SIZE + 3 });
        const [moved] = shiftStripMineSite(match.site, shift).seamPockets;
        expect(moved.rim).toEqual({ x: pocket.rim.x + 7, y: pocket.rim.y + 3 });
        expect(moved.level).toBe(3);
    });

    test("the same orders dig the same pit", () => {
        const once = () => {
            const match = setup();
            for (let level = 2; level <= 4; level++) dig(match, match.entity);
            return [heightsOf(match.tileMap), match.site, match.changed];
        };
        expect(once()).toEqual(once());
    });
});
