/**
 * Gate tests for EC13: Mobile mine unpack on a seam, dig, and pack up to relocate.
 * - Refused off a solid seam, on a taken seam, on a depleted seam, and on an oil seep.
 * - Unpacks off-grid (0 base power), digs into its own store until full, and stops.
 * - Exhausted seam turns to bare rock and stops the mine in `seam_depleted`.
 * - Packs up carrying its store (resourceType & storedAmount preserved) and unpacks at a second seam.
 * - Multiple mobile mines (including rival factions) work separate seam pockets in one pit.
 * - Digging ends immediately and frees the seam tile when destroyed.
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
    MOBILE_MINE_REASONS,
    MobileMineComponent,
    MobileMineSystem,
    canUnpackMobileMine,
    packUpMobileMine,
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

    test("refuses unpacking off a solid seam, on a taken seam, on a depleted seam, and on an oil seep", () => {
        const site = makeSite("steel-p0", "steel");
        const seep = createDieselSeep({ id: "seep-0", x: 35, y: 12 });
        const seam0 = site.seamTiles[0];
        const seam1 = site.seamTiles[1];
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

        // 5. Depleted seam refused
        seam1.amount = 0;
        seam1.depleted = true;
        seam1.surface = "rock";
        expect(canUnpackMobileMine({ entity: mineB, world, stripMines: [site], dieselSeeps: [seep], tx: seam1.x, ty: seam1.y }))
            .toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.SEAM_DEPLETED });
    });

    test("unpacks off-grid, digs into its own store until full, and stops without over-digging", () => {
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
        expect(unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y }).ok).toBe(true);
        expect(mc.powerRequired).toBe(0);

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 6 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        expect(mc.storedAmount).toBe(100);
        expect(mc.state).toBe("full");
        expect(seam0.amount).toBe(initialAmount - 100);
        expect(events.some((e) => e.type === "mobile-mine:full")).toBe(true);

        // Further ticks must not dig past capacity
        for (let i = 0; i < 3 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mc.storedAmount).toBe(100);
        expect(seam0.amount).toBe(initialAmount - 100);
    });

    test("exhausted seam turns into bare rock and halts digging in seam_depleted", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        seam0.amount = 40;
        const { world, events } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, {
            capacity: 250,
            digRate: 25,
            digIntervalMs: 250
        });
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 4 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        expect(mc.storedAmount).toBe(40);
        expect(mc.state).toBe("seam_depleted");
        expect(seam0.depleted).toBe(true);
        expect(seam0.surface).toBe("rock");
        expect(events.some((e) => e.type === "mobile-mine:seam_depleted")).toBe(true);
    });

    test("packs up carrying its store and unpacks at a second matching seam, allowing rivals in same pit", () => {
        const steelSite = makeSite("steel-p0", "steel");
        const copperSite = createStripMineSite({ id: "copper-exp-0", x: 32, y: 10, width: 16, height: 14, resourceType: "copper", pocketCount: 2 });
        const seamA = steelSite.seamTiles[0];
        const seamB = steelSite.seamTiles[steelSite.seamTiles.length - 1];
        const copperSeam = copperSite.seamTiles[0];
        const { world } = setupWorld({ stripMines: [steelSite, copperSite] });

        const mineA = spawnMobileMine(world, seamA.x, seamA.y, { faction: "factionA", capacity: 250, digRate: 25, digIntervalMs: 250 });
        const rival = spawnMobileMine(world, seamB.x, seamB.y, { faction: "factionB", capacity: 250, digRate: 25, digIntervalMs: 250 });

        // Both player & rival work separate seam pockets in the same strip mine pit
        expect(unpackMobileMine({ entity: mineA, world, stripMines: [steelSite, copperSite], tx: seamA.x, ty: seamA.y }).ok).toBe(true);
        expect(unpackMobileMine({ entity: rival, world, stripMines: [steelSite, copperSite], tx: seamB.x, ty: seamB.y }).ok).toBe(true);

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        const mcA = mineA.getComponent(MobileMineComponent);
        expect(mcA.storedAmount).toBeGreaterThan(0);
        const carriedBeforePack = mcA.storedAmount;

        // Pack up carrying ore
        const pack = packUpMobileMine({ entity: mineA, now: world.simTimeMs });
        expect(pack.ok).toBe(true);
        expect(mcA.unpacked).toBe(false);
        expect(mcA.state).toBe("mobile");
        expect(mcA.storedAmount).toBe(carriedBeforePack);
        expect(mcA.resourceType).toBe("steel");

        // Refused on mismatched copper seam while carrying steel
        expect(canUnpackMobileMine({
            entity: mineA,
            world,
            stripMines: [steelSite, copperSite],
            tx: copperSeam.x,
            ty: copperSeam.y
        })).toMatchObject({ valid: false, reason: MOBILE_MINE_REASONS.CARGO_MISMATCH });

        // First seam tile is now free; relocate to another steel seam and keep digging!
        const seamC = steelSite.seamTiles[2];
        expect(unpackMobileMine({ entity: mineA, world, stripMines: [steelSite, copperSite], tx: seamC.x, ty: seamC.y }).ok).toBe(true);
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(mcA.storedAmount).toBeGreaterThan(carriedBeforePack);
    });

    test("digging ends immediately and frees the seam tile when destroyed", () => {
        const site = makeSite("steel-p0", "steel");
        const seam0 = site.seamTiles[0];
        seam0.amount = 200;
        const { world } = setupWorld({ stripMines: [site] });

        const mine = spawnMobileMine(world, seam0.x, seam0.y, { capacity: 250, digRate: 25, digIntervalMs: 250 });
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam0.x, ty: seam0.y });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 1 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        const remainingAtDeath = seam0.amount;

        // Destroy mine by killing HP
        const health = mine.getComponent(HealthComponent);
        health.currentHealth = 0;
        health.isDead = true;
        world.update(dt);

        expect(mine.getComponent(MobileMineComponent).unpacked).toBe(false);
        expect(mine.getComponent(MobileMineComponent).state).toBe("destroyed");

        // Advance further: no more ore harvested
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(seam0.amount).toBe(remainingAtDeath);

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

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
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
        expect(loaded.stripMines[0].seamTiles[0].amount).toBe(site.seamTiles[0].amount);
    });
});
