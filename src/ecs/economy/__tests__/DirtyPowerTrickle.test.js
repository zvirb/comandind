/**
 * Unit tests for EC39: slow steady dirty-energy trickle from running dirty
 * power plants, preventing diesel-less deadlocks while respecting pause/off,
 * construction, destruction, clean plants, smog, save/load, and tooltips.
 */

import fs from "fs";
import path from "path";
import { World } from "../../World.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { serializeMatch, deserializeMatch } from "../../../core/SaveLoad.js";
import { validateGameData } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { isDirtyPowerGenerator, dirtyPowerTrickleTooltip } from "../PowerGrid.js";
import { PollutionSystem } from "../PollutionSystem.js";
import { PowerSystem } from "../PowerSystem.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { BaseStockSystem } from "../BaseStockSystem.js";
import { COMMAND_TYPES, executeCommand } from "../../../core/CommandSystem.js";

function loadRawData() {
    const dir = path.join(process.cwd(), "public/assets/data");
    const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8"));
    return {
        units: read("units"),
        buildings: read("buildings"),
        weapons: read("weapons"),
        warheads: read("warheads"),
        armour: read("armour"),
        factions: read("factions"),
        rules: read("rules"),
        emotions: read("emotions"),
        "town-rules": read("town-rules")
    };
}

function addBuilding(world, type, faction, x = 0, y = 0, { constructing = false, active = true, hp = 400 } = {}) {
    const entity = world.createEntity();
    const b = new BuildingComponent(type, faction);
    b.constructing = constructing;
    b.active = active;
    entity.addComponent(b);
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new HealthComponent(hp));
    world.refreshEntity(entity);
    return entity;
}

function makeWorldAndPower(raw, match) {
    const world = new World();
    const buildingDefs = normalizeDefinitions(raw.buildings);
    const power = new PowerSystem(world, { buildingDefs, tileSize: 48, match, rules: raw.rules });
    world.addSystem(power);
    return { world, power, buildingDefs };
}

function advanceWorldSeconds(world, seconds, stepSeconds = 1) {
    const steps = Math.round(seconds / stepSeconds);
    for (let i = 0; i < steps; i++) {
        world.update(stepSeconds);
    }
}

describe("EC39 dirty power plant steady trickle", () => {
    const raw = loadRawData();

    test("updated rules.json and buildings.json pass full schema validation", () => {
        expect(validateGameData(raw)).toEqual([]);
        expect(raw.rules.dirtyPowerTrickle).toEqual({
            secondsPerDirtyEnergy: 75,
            amount: 1,
            pollutionPerUnit: 1
        });
    });

    test("tooltip helper identifies dirty generators and names the live rules interval", () => {
        expect(isDirtyPowerGenerator(raw.buildings.power)).toBe(true);
        expect(isDirtyPowerGenerator(raw.buildings["power-adv"])).toBe(false);
        expect(isDirtyPowerGenerator(raw.buildings.refinery)).toBe(false);
        expect(dirtyPowerTrickleTooltip(raw.buildings.power, raw.rules)).toContain("75s");
        expect(dirtyPowerTrickleTooltip(raw.buildings["power-adv"], raw.rules)).toBe("");
        expect(raw.buildings.power.description).toContain("75s");
    });

    test("base with 1 running dirty plant and 0 diesel escapes dead end in 5 minutes and makes smog", () => {
        const match = createMatchState({
            startingResources: { food: 20, concrete: 20, steel: 20, diesel: 0, "dirty-energy": 0, "clean-energy": 0 }
        });
        const { world, buildingDefs } = makeWorldAndPower(raw, match);
        world.addSystem(new BaseStockSystem(world, { match, tileSize: 48, buildingDefs }));
        const base = new BaseBuildingSystem(world, {
            match,
            tileMap: { tileSize: 48, width: 64, height: 64 },
            entityFactory: { gameData: { units: new Map() } },
            buildingDefs,
            unitDefs: normalizeDefinitions(raw.units),
            rules: raw.rules
        });
        world.addSystem(base);
        addBuilding(world, "hq", "factionA", 200, 200);
        addBuilding(world, "coal-power-station", "factionA", 400, 200);

        // At 0m: cannot afford Refinery (needs 4 dirty-energy)
        const pool = getFactionResources(match, "factionA");
        expect(pool.diesel).toBe(0);
        expect(pool["dirty-energy"]).toBe(0);

        // Over 15 minutes (900s), record checkpoints before spending at 300s
        const byMinute = { 0: pool["dirty-energy"] };
        const marks = [75, 150, 225, 300, 450, 600, 750, 900];
        let elapsed = 0;
        let refineryQueued = false;
        for (const target of marks) {
            advanceWorldSeconds(world, target - elapsed, 1);
            elapsed = target;
            byMinute[target] = pool["dirty-energy"];
            if (target === 300) {
                expect(pool["dirty-energy"]).toBe(4);
                expect(match.emissions.factionA).toBe(4);
                expect(match.pollution).toBeGreaterThan(0);
                // Can now queue a Refinery using earned dirty-energy (escaping dead end!)
                const res = executeCommand(
                    { type: COMMAND_TYPES.BUILD, tick: world.tick + 1, playerId: "factionA", seq: 1, payload: { itemId: "ore-works", category: "building" } },
                    { world, match, onEvent: (e) => { refineryQueued = Boolean(base.handleCommand(e)); } }
                );
                expect(res.ok).toBe(true);
                expect(refineryQueued).toBe(true);
            }
        }
        expect(byMinute[75]).toBe(1);
        expect(byMinute[150]).toBe(2);
        expect(byMinute[225]).toBe(3);
        expect(byMinute[300]).toBe(4);
        // Refinery was paid for (4 dirty-energy) and finished, leaving 8 of the 12 earned over 15 minutes
        expect(base.yardOf("factionA").ready).toContain("ore-works");
        expect(byMinute[900]).toBe(8);
    });

    test("no trickle without a running dirty plant (none, clean, constructing, off, or destroyed)", () => {
        const match = createMatchState({
            startingResources: { diesel: 0, "dirty-energy": 0, "clean-energy": 0 }
        });
        const { world } = makeWorldAndPower(raw, match);

        // No plants
        advanceWorldSeconds(world, 300, 1);
        expect(getFactionResources(match, "factionA")["dirty-energy"]).toBe(0);

        // Clean plant, constructing dirty plant, switched-off dirty plant, dead dirty plant
        addBuilding(world, "power-adv", "factionA", 100, 100);
        addBuilding(world, "power", "factionA", 200, 100, { constructing: true });
        addBuilding(world, "power", "factionA", 300, 100, { active: false });
        const dead = addBuilding(world, "power", "factionA", 400, 100, { hp: 400 });
        dead.getComponent(HealthComponent).takeDamage(999);

        advanceWorldSeconds(world, 300, 1);
        expect(getFactionResources(match, "factionA")["dirty-energy"]).toBe(0);
        expect(match.pollution).toBe(0);
    });

    test("save and reload mid-interval preserves exact dirty-energy and smog progression", () => {
        const start = { diesel: 0, "dirty-energy": 0, "clean-energy": 0 };
        const matchA = createMatchState({ startingResources: start });
        const simA = makeWorldAndPower(raw, matchA);
        addBuilding(simA.world, "power", "factionA", 200, 200);
        advanceWorldSeconds(simA.world, 110, 1); // 1 earned (at 75s) + 35s carried

        const saved = serializeMatch({ world: simA.world, match: matchA });

        // Continue uninterrupted to 300s
        advanceWorldSeconds(simA.world, 40, 1); // 150s
        const midA = getFactionResources(matchA, "factionA")["dirty-energy"];
        advanceWorldSeconds(simA.world, 150, 1); // 300s

        // Reload into fresh world & continue to 300s
        const matchB = createMatchState({ startingResources: start });
        const simB = makeWorldAndPower(raw, matchB);
        const restored = deserializeMatch(saved, { world: simB.world });
        Object.assign(matchB, restored.match);
        advanceWorldSeconds(simB.world, 40, 1); // 150s
        expect(getFactionResources(matchB, "factionA")["dirty-energy"]).toBe(midA);
        advanceWorldSeconds(simB.world, 150, 1); // 300s

        expect(getFactionResources(matchB, "factionA")["dirty-energy"]).toBe(
            getFactionResources(matchA, "factionA")["dirty-energy"]
        );
        expect(matchB.pollution).toBe(matchA.pollution);
        expect(matchB.emissions.factionA).toBe(matchA.emissions.factionA);
    });
});

describe("dirty coal and clean energy from the plants themselves", () => {
    const raw = loadRawData();
    const none = { diesel: 0, "dirty-energy": 0, "clean-energy": 0 };
    const setUp = () => {
        const match = createMatchState({ startingResources: none });
        const sim = makeWorldAndPower(raw, match);
        const burn = (entity, enabled, playerId = "factionA") => executeCommand(
            { type: COMMAND_TYPES.BURN_COAL, tick: sim.world.tick + 1, playerId, seq: 1, payload: { entityId: entity.id, enabled } },
            { world: sim.world, match, buildingDefs: sim.buildingDefs, enforceOwnership: true }
        );
        return { ...sim, match, burn, pool: getFactionResources(match, "factionA") };
    };

    test("burning dirty coal is five times as fast, three times as smoky, and can be stopped", () => {
        const { world, burn, pool, match, buildingDefs } = setUp();
        world.addSystem(new PollutionSystem(world, { match, buildingDefs }));
        const plant = addBuilding(world, "power", "factionA");
        advanceWorldSeconds(world, 75);
        const quiet = match.emissions.factionA;
        expect(pool["dirty-energy"]).toBe(1);
        expect(burn(plant, true).ok).toBe(true);
        advanceWorldSeconds(world, 75);
        expect(pool["dirty-energy"]).toBe(6);
        // 2 of smoke every 5 s, or 6 with coal, and 1 for each unit that is stored
        expect(quiet).toBe(15 * 2 + 1);
        expect(match.emissions.factionA - quiet).toBe(15 * 6 + 5);
        burn(plant, false);
        advanceWorldSeconds(world, 75);
        expect(pool["dirty-energy"]).toBe(7);
    });

    test("only the owner can switch it, and only on a plant that burns coal", () => {
        const { world, burn } = setUp();
        const plant = addBuilding(world, "power", "factionA");
        expect(burn(plant, true, "factionB")).toMatchObject({ ok: false, reason: "not_owner" });
        expect(burn(addBuilding(world, "power-adv", "factionA"), true)).toMatchObject({ ok: false, reason: "no_dirty_coal" });
        expect(plant.getComponent(BuildingComponent).burnsDirtyCoal).toBe(false);
    });

    test("clean energy needs a clean plant, comes by itself, and is slower beside dirty plants", () => {
        const { world, pool } = setUp();
        addBuilding(world, "power", "factionA");
        advanceWorldSeconds(world, 90);
        expect(pool["clean-energy"]).toBe(0);

        const clean = setUp();
        addBuilding(clean.world, "power-adv", "factionA");
        addBuilding(clean.world, "power", "factionB"); // the dirt of others doesn't count
        advanceWorldSeconds(clean.world, 180);
        expect(clean.pool["clean-energy"]).toBe(4);

        const mixed = setUp();
        addBuilding(mixed.world, "power-adv", "factionA"); // 200 clean beside 200 dirty: half speed
        addBuilding(mixed.world, "power", "factionA", 200);
        addBuilding(mixed.world, "power", "factionA", 400);
        advanceWorldSeconds(mixed.world, 180);
        expect(mixed.pool["clean-energy"]).toBe(2);

        const drowned = setUp();
        addBuilding(drowned.world, "power-adv", "factionA");
        for (let i = 1; i <= 20; i++) addBuilding(drowned.world, "power", "factionA", i * 100);
        advanceWorldSeconds(drowned.world, 180);
        expect(drowned.pool["clean-energy"]).toBe(1); // never slower than a quarter
    });

    test("a save keeps the switch and the progress, and an older save without them goes on", () => {
        const live = setUp();
        const plant = addBuilding(live.world, "power", "factionA");
        addBuilding(live.world, "power-adv", "factionA", 300);
        live.burn(plant, true);
        advanceWorldSeconds(live.world, 40);
        const saved = serializeMatch({ world: live.world, match: live.match });
        const stripped = JSON.parse(saved.replace(/"(burnsDirtyCoal|cleanEnergyCarryMs)":[^,}]+,?/g, "").replace(/,}/g, "}"));
        stripped.version = 1;
        delete stripped.envelope;
        const old = JSON.stringify(stripped);
        const goOn = (json) => {
            const sim = makeWorldAndPower(raw, live.match);
            const { match } = deserializeMatch(json, { world: sim.world });
            sim.power.match = match;
            advanceWorldSeconds(sim.world, 100);
            return getFactionResources(match, "factionA");
        };
        const loaded = goOn(saved);
        const older = goOn(old);
        advanceWorldSeconds(live.world, 100);
        expect(loaded).toEqual(live.pool);
        expect(live.pool["dirty-energy"]).toBe(9);
        expect(older["dirty-energy"]).toBeGreaterThan(2);
        expect(older["clean-energy"]).toBe(1);
    });
});
