/**
 * Gate tests for EC13, EC19 and EC20: a mobile mine unpacks on a seam for good,
 * and digs the whole patch.
 * - Refused off a solid seam, on a taken seam, and on an oil seep.
 * - Unpacks off-grid (0 base power), digs into its own store until full, and stops.
 * - Digs at the same pace for good: a seam does not run out.
 * - One mine per patch, own or rival; the next patch of the same pit is free.
 * - Refuses to pack up or drive off once unpacked.
 * - Digging ends immediately and frees the patch when destroyed.
 * - Save/load round-trips cleanly while unpacked and resumes digging identically.
 */

import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { serializeMatch, deserializeMatch } from "../../../core/SaveLoad.js";
import { createStripMineSite } from "../../../map/stripMines.js";
import { createDieselSeep } from "../../../map/mapFeatures.js";
import {
    CommandComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import {
    DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS,
    DEFAULT_MOBILE_MINE_DIG_RATE,
    MOBILE_MINE_REASONS,
    MobileMineComponent,
    MobileMineSystem,
    canUnpackMobileMine,
    unpackMobileMine
} from "../MobileMineSystem.js";

function setupWorld({ stripMines = [], dieselSeeps = [], tileSize = 48 } = {}) {
    Entity.nextId = 1;
    const events = [];
    const world = new World();
    const system = new MobileMineSystem(world, {
        stripMines,
        dieselSeeps,
        tileSize,
        onEvent: (e) => events.push(e)
    });
    world.addSystem(system);
    return { world, system, events };
}

function spawnMobileMine(world, tx, ty, {
    faction = "factionA",
    tileSize = 48,
    capacity = 100,
    digRate = 25,
    digIntervalMs = 500,
    health = 650
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * tileSize, (ty + 0.5) * tileSize));
    e.addComponent(new HealthComponent(health, "heavy"));
    e.addComponent(new UnitComponent("mobile-mine", faction, 0));
    const move = new MovementComponent();
    move.speed = 14;
    move.movementClass = "tracked";
    move.navWidth = 2;
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    e.addComponent(new MobileMineComponent({
        storeCapacity: capacity,
        digRate,
        digIntervalMs
    }));
    world.refreshEntity(e);
    return e;
}

const dt = 1 / DEFAULT_SIM_TICK_HZ;

describe("MobileMineSystem (EC13 / Q63 gate)", () => {
    const makeSite = (id = "steel-p0", resourceType = "steel") => createStripMineSite({
        id,
        x: 10,
        y: 10,
        width: 16,
        height: 14,
        resourceType,
        pocketCount: 2
    });

    test("refuses unpacking off a solid seam, on a taken seam, and on an oil seep", () => {
        const site = makeSite("steel-p0", "steel");
        const seep = createDieselSeep({ id: "seep-0", x: 35, y: 12 });
        const seam0 = site.seamTiles[0];
        const { world } = setupWorld({ stripMines: [site], dieselSeeps: [seep] });

        const mineA = spawnMobileMine(world, 2, 2, { faction: "factionA" });
        const mineB = spawnMobileMine(world, seam0.x, seam0.y, { faction: "factionB" });

        // 1. Off a solid seam (plain ground)
        expect(canUnpackMobileMine({ entity: mineA, world, stripMines: [site], dieselSeeps: [seep], tx: 2, ty: 2 }))
            .toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.NOT_A_SEAM });

        // 2. On an oil/diesel seep (reserved for oil-rig in EC16)
        expect(canUnpackMobileMine({
            entity: mineA,
            world,
            stripMines: [site],
            dieselSeeps: [seep],
            tx: seep.seepTile.x,
            ty: seep.seepTile.y
        })).toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.OIL_SEEP_FORBIDDEN });

        // 3. First mine unpacks cleanly on seam0
        const okA = unpackMobileMine({ entity: mineA, world, stripMines: [site], dieselSeeps: [seep], tx: seam0.x, ty: seam0.y });
        expect(okA.ok).toBe(true);
        expect(mineA.getComponent(MobileMineComponent).powerRequired).toBe(0);

        // 4. Second mine refused on taken seam0
        expect(canUnpackMobileMine({ entity: mineB, world, stripMines: [site], dieselSeeps: [seep], tx: seam0.x, ty: seam0.y }))
            .toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.SEAM_OCCUPIED });

    });

    test("unpacks off-grid, digs into its own store until full, and stops without over-digging", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        const { world, events } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, {
            capacity: 100,
            digRate: 30,
            digIntervalMs: 500
        });
        const mc = mine.getComponent(MobileMineComponent);
        expect(unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y }).ok).toBe(true);
        expect(mc.powerRequired).toBe(0);

        for (let i = 0; i < 6 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        expect(mc.storedAmount).toBe(100);
        expect(mc.state).toBe("full");
        expect(events.some((e) => e.type === "mobile-mine:full")).toBe(true);

        // Further ticks must not dig past capacity
        for (let i = 0; i < 3 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mc.storedAmount).toBe(100);
    });

    test("a seam does not run out: the mine digs at the same pace for hours", () => {
        const site = makeSite("steel-p0", "steel");
        const before = JSON.stringify(site);
        const [seam0] = site.seamTiles;
        const { world, system } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y);
        const mc = mine.getComponent(MobileMineComponent);
        Object.assign(mc, { digRate: DEFAULT_MOBILE_MINE_DIG_RATE, digIntervalMs: DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS });
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        const minute = () => {
            mc.storedAmount = 0; // as if trucks fetched it
            for (let i = 0; i < 30; i++) {
                world.simTimeMs += DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS;
                system.update();
            }
            return mc.storedAmount;
        };
        expect(minute()).toBe(90);
        for (let i = 0; i < 4 * 60; i++) minute();
        expect(minute()).toBe(90);
        expect(JSON.stringify(site)).toBe(before);
    });

    test("a mine that had run out in an older save digs again", () => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const { world } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y);
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });
        for (const seam of site.seamTiles) Object.assign(seam, { amount: 0, depleted: true, surface: "rock" });
        mc.state = "seam_depleted";
        for (let i = 0; i < 5 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mc.storedAmount).toBeGreaterThan(0);
        expect(mc.state).not.toBe("seam_depleted");
    });

    test.each(["factionA", "factionB"])("a patch with a mine on it refuses another mine of %s, the next patch takes it (EC19)", (faction) => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const samePatch = site.seamTiles.find((seam) => seam !== seam0 && seam.pocketId === seam0.pocketId);
        const nextPatch = site.seamTiles.find((seam) => seam.pocketId !== seam0.pocketId);
        const { world } = setupWorld({ stripMines: [site] });
        const first = spawnMobileMine(world, seam0.x, seam0.y);
        const second = spawnMobileMine(world, samePatch.x, samePatch.y, { faction });
        const unpack = (entity, { x, y }) => unpackMobileMine({ entity, world, stripMines: [site], tx: x, ty: y });

        expect(unpack(first, seam0).ok).toBe(true);
        expect(unpack(second, samePatch)).toMatchObject({ ok: false, reason: MOBILE_MINE_REASONS.SEAM_OCCUPIED });
        expect(unpack(second, nextPatch).ok).toBe(true);

        // The patch is free again when its mine is gone
        const third = spawnMobileMine(world, samePatch.x, samePatch.y, { faction });
        first.active = false;
        world.update(dt);
        expect(unpack(third, samePatch).ok).toBe(true);
    });

    test("an unpacked mine refuses to pack up or drive off (EC20)", () => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const { world, events } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y);
        const orders = mine.getComponent(CommandComponent);
        const movement = mine.getComponent(MovementComponent);
        const refusals = () => events.filter((e) => e.type === "mobile-mine:order_refused").map((e) => e.reason);

        orders.issueCommand("deploy", { deployed: true });
        world.update(dt);
        const mc = mine.getComponent(MobileMineComponent);
        expect(mc.unpacked).toBe(true);

        orders.issueCommand("deploy", { deployed: false });
        mine.deployed = false; // as the command system does
        world.update(dt);
        expect(refusals()).toEqual([MOBILE_MINE_REASONS.ALREADY_UNPACKED]);

        orders.issueCommand("move", { x: 0, y: 0 });
        movement.setTarget(0, 0);
        world.update(dt);
        expect(refusals()).toEqual([MOBILE_MINE_REASONS.ALREADY_UNPACKED, MOBILE_MINE_REASONS.STAYS_UNPACKED]);
        expect(movement.isMoving).toBe(false);
        expect(orders.currentCommand).toBeNull();
        expect(mine.deployed).toBe(true);
        expect(mc).toMatchObject({ unpacked: true, seamTileX: seam0.x, seamTileY: seam0.y });
    });

    test("told to unpack beside a seam, the mine takes the nearest seam tile it stands over", () => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const { world, events } = setupWorld({ stripMines: [site] });
        const order = (entity) => {
            entity.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
            world.update(dt);
            return entity.getComponent(MobileMineComponent);
        };
        expect(order(spawnMobileMine(world, 2, 2)).unpacked).toBe(false);
        expect(events.at(-1)).toMatchObject({ type: "mobile-mine:unpack_failed", reason: MOBILE_MINE_REASONS.NOT_A_SEAM });

        const beside = [[-1, 0], [0, -1], [1, 0], [0, 1]].map(([dx, dy]) => ({ x: seam0.x + dx, y: seam0.y + dy }))
            .find(({ x, y }) => !site.seamTiles.some((seam) => seam.x === x && seam.y === y));
        expect(order(spawnMobileMine(world, beside.x, beside.y))).toMatchObject({ unpacked: true, stripMineId: site.id });
    });

    test("digging ends immediately and frees the seam tile when destroyed", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        const { world } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 250, digRate: 25, digIntervalMs: 250 });
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        for (let i = 0; i < 1 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        const { storedAmount } = mine.getComponent(MobileMineComponent);

        // Destroy mine by killing HP
        const health = mine.getComponent(HealthComponent);
        health.currentHealth = 0;
        health.isDead = true;
        world.update(dt);

        expect(mine.getComponent(MobileMineComponent).unpacked).toBe(false);
        expect(mine.getComponent(MobileMineComponent).state).toBe("destroyed");

        // Advance further: no more ore harvested
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mine.getComponent(MobileMineComponent).storedAmount).toBe(storedAmount);

        // Replacement mobile mine can immediately unpack on the freed seam tile
        const replacement = spawnMobileMine(world, seam0.x, seam0.y, { faction: "factionA" });
        expect(unpackMobileMine({ entity: replacement, world, stripMines: [site], tx: seam0.x, ty: seam0.y }).ok).toBe(true);
    });

    test("saves and loads cleanly while unpacked and resumes digging identically", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        const { world } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 250, digRate: 25, digIntervalMs: 500 });
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        const storedAtSave = mc.storedAmount;
        expect(storedAtSave).toBeGreaterThan(0);

        const saveJson = serializeMatch({ world, stripMines: [site] });

        const freshWorld = new World();
        const loaded = deserializeMatch(saveJson, { world: freshWorld });
        const freshSys = new MobileMineSystem(freshWorld, { stripMines: loaded.stripMines });
        freshWorld.addSystem(freshSys);
        // Attach restored mobile mine entity to the newly added system
        for (const e of freshWorld.entities) freshWorld.refreshEntity(e);

        const loadedMine = Array.from(freshWorld.entities).find((e) => e.hasComponent(MobileMineComponent));
        const loadedMc = loadedMine.getComponent(MobileMineComponent);
        expect(loadedMc.unpacked).toBe(true);
        expect(loadedMc.seamTileX).toBe(seam0.x);
        expect(loadedMc.seamTileY).toBe(seam0.y);
        expect(loadedMc.storedAmount).toBe(storedAtSave);
        expect(loadedMc.powerRequired).toBe(0);

        // Continue both worlds for 3 more seconds and verify identical digging
        for (let i = 0; i < 3 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            freshWorld.update(dt);
        }
        expect(loadedMc.storedAmount).toBe(mc.storedAmount);
    });
});
