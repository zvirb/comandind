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
    DEFAULT_OVERBURDEN_MS,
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

describe("MobileMineSystem (EC13 / EC23 / Q63 gate)", () => {
    const makeSite = (id = "steel-p0", resourceType = "steel", extra = {}) => createStripMineSite({
        id,
        x: 10,
        y: 10,
        width: 16,
        height: 14,
        resourceType,
        pocketCount: 2,
        ...extra
    });

    test("refuses unpacking off a solid seam, on a taken seam, on a finite depleted seam, and on an oil seep; heals endless legacy seams", () => {
        const site = makeSite("steel-p0", "steel");
        const finiteSite = makeSite("steel-finite", "steel", { finite: true });
        finiteSite.x = 50;
        for (const s of finiteSite.seamTiles) s.x += 40;
        const seep = createDieselSeep({ id: "seep-0", x: 35, y: 12 });
        const seam0 = site.seamTiles[0];
        const seam1 = site.seamTiles.find((s) => s.pocketId !== seam0.pocketId);
        const finiteSeam = finiteSite.seamTiles[0];
        const { world } = setupWorld({ stripMines: [site, finiteSite], dieselSeeps: [seep] });

        const mineA = spawnMobileMine(world, 2, 2, { faction: "factionA" });
        const mineB = spawnMobileMine(world, seam0.x, seam0.y, { faction: "factionB" });

        // 1. Off a solid seam (plain ground)
        expect(canUnpackMobileMine({ entity: mineA, world, stripMines: [site, finiteSite], dieselSeeps: [seep], tx: 2, ty: 2 }))
            .toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.NOT_A_SEAM });

        // 2. On an oil/diesel seep (reserved for oil-rig in EC51)
        expect(canUnpackMobileMine({
            entity: mineA,
            world,
            stripMines: [site, finiteSite],
            dieselSeeps: [seep],
            tx: seep.seepTile.x,
            ty: seep.seepTile.y
        })).toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.OIL_SEEP_FORBIDDEN });

        // 3. First mine unpacks cleanly on seam0
        const okA = unpackMobileMine({ overburdenMs: 0, entity: mineA, world, stripMines: [site, finiteSite], dieselSeeps: [seep], tx: seam0.x, ty: seam0.y });
        expect(okA.ok).toBe(true);
        expect(mineA.getComponent(MobileMineComponent).powerRequired).toBe(0);

        // 4. Second mine refused on taken seam0
        expect(canUnpackMobileMine({ entity: mineB, world, stripMines: [site, finiteSite], dieselSeeps: [seep], tx: seam0.x, ty: seam0.y }))
            .toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.SEAM_OCCUPIED });

        // 5. Legacy depletion flags on an endless seam still accept unpacking (EC23)
        seam1.amount = 0;
        seam1.depleted = true;
        seam1.surface = "rock";
        expect(canUnpackMobileMine({ entity: mineB, world, stripMines: [site, finiteSite], dieselSeeps: [seep], tx: seam1.x, ty: seam1.y }))
            .toMatchObject({ valid: true, reason: MOBILE_MINE_REASONS.OK });

        // 6. Exhausted scripted finite site is still refused
        finiteSeam.amount = 0;
        finiteSeam.depleted = true;
        finiteSeam.surface = "rock";
        expect(canUnpackMobileMine({ entity: mineB, world, stripMines: [site, finiteSite], dieselSeeps: [seep], tx: finiteSeam.x, ty: finiteSeam.y }))
            .toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.SEAM_DEPLETED });
    });

    test("unpacks off-grid, digs into its own store until full without taking from the seam, and stands still", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        seam0.amount = 200;
        const initialAmount = seam0.amount;
        const { world, events } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, {
            capacity: 100,
            digRate: 30,
            digIntervalMs: 500
        });
        const mc = mine.getComponent(MobileMineComponent);
        expect(unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y }).ok).toBe(true);
        expect(mc.powerRequired).toBe(0);

        for (let i = 0; i < 6 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        expect(mc.storedAmount).toBe(100);
        expect(mc.state).toBe("full");
        expect(seam0.amount).toBe(initialAmount);
        expect(events.some((e) => e.type === "mobile-mine:full")).toBe(true);

        // Further ticks must not dig past capacity or drain the seam
        for (let i = 0; i < 3 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mc.storedAmount).toBe(100);
        expect(seam0.amount).toBe(initialAmount);
    });

    test("endless patch keeps digging past its richness amount with no depletion events (EC23)", () => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const patch = site.seamTiles.filter((seam) => seam.pocketId === seam0.pocketId);
        const total = patch.reduce((sum, seam) => sum + seam.amount, 0);
        const { world, events } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: total * 3, digRate: 25, digIntervalMs: 100 });
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        for (let i = 0; i < 20 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        expect(patch.every((seam) => !seam.depleted && seam.surface === "steel")).toBe(true);
        expect(mc.storedAmount).toBe(total * 3);
        expect(mc.state).toBe("full");
        expect(mc.isSpent()).toBe(false);
        expect(events.filter((e) => e.type === "mobile-mine:tile_depleted")).toHaveLength(0);
        expect(events.filter((e) => e.type === "mobile-mine:seam_depleted")).toHaveLength(0);
    });

    test("a seam does not run out: the mine digs at the same pace for hours", () => {
        const site = makeSite("steel-p0", "steel");
        const before = JSON.stringify(site);
        const [seam0] = site.seamTiles;
        const { world, system } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y);
        const mc = mine.getComponent(MobileMineComponent);
        Object.assign(mc, { digRate: DEFAULT_MOBILE_MINE_DIG_RATE, digIntervalMs: DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS });
        unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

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
        unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });
        for (const seam of site.seamTiles) Object.assign(seam, { amount: 0, depleted: true, surface: "rock" });
        mc.state = "seam_depleted";
        for (let i = 0; i < 5 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mc.storedAmount).toBeGreaterThan(0);
        expect(mc.state).not.toBe("seam_depleted");
    });

    test("scripted finite patch digs exact total to bare rock and becomes spent once emptied (EC23)", () => {
        const site = makeSite("steel-finite", "steel", { finite: true });
        const [seam0] = site.seamTiles;
        const patch = site.seamTiles.filter((seam) => seam.pocketId === seam0.pocketId);
        const others = site.seamTiles.filter((seam) => seam.pocketId !== seam0.pocketId).map((seam) => seam.amount);
        const total = patch.reduce((sum, seam) => sum + seam.amount, 0);
        const { world, events } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 1000, digRate: 25, digIntervalMs: 100 });
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        for (let i = 0; i < 20 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        expect(patch.length).toBeGreaterThan(1);
        expect(patch.every((seam) => seam.depleted && seam.surface === "rock")).toBe(true);
        expect(site.seamTiles.filter((seam) => seam.pocketId !== seam0.pocketId).map((seam) => seam.amount)).toEqual(others);
        expect(mc).toMatchObject({ storedAmount: total, exhausted: true, unpacked: true });
        expect(events.filter((e) => e.type === "mobile-mine:tile_depleted")).toHaveLength(0);
        expect(events.filter((e) => e.type === "mobile-mine:seam_depleted")).toHaveLength(0);

        // Trucks still fetch what is left; an empty store marks it spent
        expect(mc.isSpent()).toBe(false);
        mc.storedAmount = 0;
        for (let i = 0; i < DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mc.isSpent()).toBe(true);
        expect(mc.storedAmount).toBe(0);
    });

    test.each(["factionA", "factionB"])("a patch with a mine on it refuses another mine of %s, the next patch takes it (EC19)", (faction) => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const samePatch = site.seamTiles.find((seam) => seam !== seam0 && seam.pocketId === seam0.pocketId);
        const nextPatch = site.seamTiles.find((seam) => seam.pocketId !== seam0.pocketId);
        const { world } = setupWorld({ stripMines: [site] });
        const first = spawnMobileMine(world, seam0.x, seam0.y);
        const second = spawnMobileMine(world, samePatch.x, samePatch.y, { faction });
        const unpack = (entity, { x, y }) => unpackMobileMine({ overburdenMs: 0, entity, world, stripMines: [site], tx: x, ty: y });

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
        const initialAmount = seam0.amount;
        const { world } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 250, digRate: 25, digIntervalMs: 250 });
        unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        for (let i = 0; i < 1 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        const storedAtDeath = mine.getComponent(MobileMineComponent).storedAmount;
        expect(storedAtDeath).toBeGreaterThan(0);

        // Destroy mine by killing HP
        const health = mine.getComponent(HealthComponent);
        health.currentHealth = 0;
        health.isDead = true;
        world.update(dt);

        expect(mine.getComponent(MobileMineComponent).unpacked).toBe(false);
        expect(mine.getComponent(MobileMineComponent).state).toBe("destroyed");

        // Advance further: dead mine stores no more ore and seam stays intact
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mine.getComponent(MobileMineComponent).storedAmount).toBe(storedAtDeath);
        expect(seam0.amount).toBe(initialAmount);

        // Replacement mobile mine can immediately unpack on the freed seam tile
        const replacement = spawnMobileMine(world, seam0.x, seam0.y, { faction: "factionA" });
        expect(unpackMobileMine({ overburdenMs: 0, entity: replacement, world, stripMines: [site], tx: seam0.x, ty: seam0.y }).ok).toBe(true);
    });

    test("saves and loads cleanly while unpacked and resumes digging identically", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        const { world } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 250, digRate: 25, digIntervalMs: 500 });
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ overburdenMs: 0, entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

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

describe("ore lies deep: a new mine digs through rock first (M54)", () => {
    const makeSite = (id, resourceType) => createStripMineSite({ id, x: 10, y: 10, width: 16, height: 14, resourceType, pocketCount: 2 });
    const seconds = (world, n) => {
        for (let i = 0; i < n * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
    };

    test("about 20 seconds of plain rock, then ore comes, with one event", () => {
        expect(DEFAULT_OVERBURDEN_MS).toBe(20000);
        const site = makeSite("copper-p0", "copper");
        const [seam0] = site.seamTiles;
        const { world, events } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 500, digRate: 10, digIntervalMs: 500 });
        const mc = mine.getComponent(MobileMineComponent);
        expect(unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y }).ok).toBe(true);
        expect(mc.state).toBe("overburden");

        seconds(world, 19);
        expect(mc.storedAmount).toBe(0);
        expect(mc.state).toBe("overburden");
        expect(events.some((e) => e.type === "mobile-mine:ore-reached")).toBe(false);

        seconds(world, 3);
        expect(mc.storedAmount).toBeGreaterThan(0);
        expect(mc.state).toBe("unpacked");
        seconds(world, 5);
        expect(events.filter((e) => e.type === "mobile-mine:ore-reached")).toHaveLength(1);
        expect(events.find((e) => e.type === "mobile-mine:ore-reached").resourceType).toBe("copper");
    });

    test("every side's mine digs through at the same speed", () => {
        const site = makeSite("steel-p0", "steel");
        const pockets = [...new Map(site.seamTiles.map((t) => [t.pocketId, t])).values()];
        expect(pockets.length).toBeGreaterThanOrEqual(2);
        const { world } = setupWorld({ stripMines: [site] });
        const a = spawnMobileMine(world, pockets[0].x, pockets[0].y, { faction: "factionA" });
        const b = spawnMobileMine(world, pockets[1].x, pockets[1].y, { faction: "factionB" });
        unpackMobileMine({ entity: a, world, stripMines: [site], tx: pockets[0].x, ty: pockets[0].y });
        unpackMobileMine({ entity: b, world, stripMines: [site], tx: pockets[1].x, ty: pockets[1].y });
        expect(a.getComponent(MobileMineComponent).overburdenUntilMs).toBe(b.getComponent(MobileMineComponent).overburdenUntilMs);
    });

    test("an oil rig pumps at once, and a mine from an older save without the field digs at once", () => {
        const seep = createDieselSeep({ id: "seep-m54", x: 30, y: 30 });
        const { world } = setupWorld({ dieselSeeps: [seep] });
        const rig = world.createEntity();
        rig.addComponent(new TransformComponent((seep.x + 0.5) * 48, (seep.y + 0.5) * 48));
        rig.addComponent(new UnitComponent("oil-rig", "factionA", 0));
        rig.addComponent(new MobileMineComponent({ unitType: "oil-rig" }));
        world.refreshEntity(rig);
        const tile = seep.seepTile ?? seep;
        const result = unpackMobileMine({ entity: rig, world, dieselSeeps: [seep], tx: tile.x, ty: tile.y });
        if (result.ok) expect(rig.getComponent(MobileMineComponent).overburdenUntilMs).toBe(0);

        const old = new MobileMineComponent({ unpacked: true, storedAmount: 5 });
        expect(old.overburdenUntilMs).toBe(0);
        expect(old.isDiggingThrough(0)).toBe(false);
    });

    test("the time left to dig through survives save and load", () => {
        const site = makeSite("steel-p0", "steel");
        const [seam0] = site.seamTiles;
        const { world } = setupWorld({ stripMines: [site] });
        const mine = spawnMobileMine(world, seam0.x, seam0.y);
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });
        seconds(world, 5);
        const until = mine.getComponent(MobileMineComponent).overburdenUntilMs;
        expect(until).toBeGreaterThan(world.simTimeMs);
        const freshWorld = new World();
        deserializeMatch(serializeMatch({ world, stripMines: [site] }), { world: freshWorld });
        const loaded = Array.from(freshWorld.entities).find((e) => e.hasComponent(MobileMineComponent));
        expect(loaded.getComponent(MobileMineComponent).overburdenUntilMs).toBe(until);
    });

    test("the system uses rules.json mining.overburdenMs", async () => {
        const fs = await import("node:fs");
        const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
        expect(rules.mining.overburdenMs).toBe(DEFAULT_OVERBURDEN_MS);
    });
});
