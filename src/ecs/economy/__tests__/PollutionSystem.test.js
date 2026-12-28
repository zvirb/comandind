import { readFileSync } from "fs";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { FarmComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { BuildingDamageSystem, BUILDING_DAMAGE_STATES } from "../../combat/BuildingDamageSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { createMatchState } from "../../../game/matchState.js";
import { getSmogTier } from "../../../game/resources.js";
import { PowerSystem } from "../PowerSystem.js";
import { PollutionSystem } from "../PollutionSystem.js";
import { ResourceFieldSystem } from "../ResourceFieldSystem.js";

const BUILDING_DEFS = new Map([
    ["power", { id: "power", power: 100, powerRequired: 0, energyType: "dirty", pollutionRate: 2, powerRange: 10 }],
    ["power-adv", { id: "power-adv", power: 200, powerRequired: 0, energyType: "clean", pollutionRate: -1.5, powerRange: 10 }],
    ["refinery", { id: "refinery", power: 0, powerRequired: 40, energyType: "dirty", pollutionRate: 1 }],
    ["turret", { id: "turret", power: 0, powerRequired: 35, weapon: "gun", category: "defence" }],
    ["farm", { id: "farm", power: 0, powerRequired: 0 }]
]);

function addBuilding(world, faction, buildingType, { x = 0, y = 0, hp = 100, powered = true, constructing = false } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new HealthComponent(hp));
    const building = new BuildingComponent(buildingType, faction, 100);
    building.powered = powered;
    building.constructing = constructing;
    entity.addComponent(building);
    world.refreshEntity(entity);
    return entity;
}

function advanceCycles(world, cycles, cycleMs = 5000) {
    const stepMs = 500;
    const stepsPerCycle = Math.round(cycleMs / stepMs);
    for (let i = 0; i < cycles * stepsPerCycle; i++) {
        world.stepFixedTick(stepMs / 1000);
    }
}

describe("EC11 PollutionSystem and four smog tiers", () => {
    test("dirty buildings raise pollution to 100 and clean plants scrub it back to 0", () => {
        Entity.nextId = 1;
        const world = new World();
        const match = createMatchState();
        const pollution = new PollutionSystem(world, { match, buildingDefs: BUILDING_DEFS, cycleMs: 5000 });
        world.addSystem(pollution);

        addBuilding(world, "factionA", "power"); // +2/cycle
        addBuilding(world, "factionA", "refinery", { powered: true }); // +1/cycle
        addBuilding(world, "factionA", "refinery", { powered: false }); // 0/cycle
        addBuilding(world, "factionA", "refinery", { constructing: true }); // 0/cycle

        advanceCycles(world, 10);
        expect(match.pollution).toBe(30);
        expect(match.emissions.factionA).toBe(30);
        expect(getSmogTier(match.pollution).id).toBe("industrial-haze");

        advanceCycles(world, 30);
        expect(match.pollution).toBe(100);
        expect(getSmogTier(match.pollution).id).toBe("blackout-crisis");

        // Replace dirty producers with clean advanced plants (-1.5 each * 4 = -6/cycle)
        for (const e of [...world.entities]) e.active = false;
        world.cleanupEntities();
        for (let i = 0; i < 4; i++) addBuilding(world, "factionA", "power-adv");
        advanceCycles(world, 20);
        expect(match.pollution).toBe(0);
        expect(getSmogTier(match.pollution).id).toBe("clean-skies");
    });

    test("all four smog tiers scale farm yield, crystal regrowth, building corrosion, and dirty plant output", () => {
        const tierCases = [
            { pollution: 10, id: "clean-skies", farmFood: [14, 20, 28], regrowDelta: 2, corrosion: 0, dirtyOut: 100, turretOnline: true },
            { pollution: 45, id: "industrial-haze", farmFood: [13, 18, 25], regrowDelta: 1.5, corrosion: 0, dirtyOut: 100, turretOnline: true },
            { pollution: 70, id: "acid-smog", farmFood: [10, 14, 20], regrowDelta: 1, corrosion: 1, dirtyOut: 100, turretOnline: true },
            { pollution: 90, id: "blackout-crisis", farmFood: [7, 10, 14], regrowDelta: 0.5, corrosion: 2, dirtyOut: 60, turretOnline: false }
        ];

        for (const tc of tierCases) {
            Entity.nextId = 1;
            const world = new World();
            const match = createMatchState();
            match.pollution = tc.pollution;
            expect(getSmogTier(match.pollution).id).toBe(tc.id);

            const powerSys = new PowerSystem(world, { buildingDefs: BUILDING_DEFS, tileSize: 48, match });
            const pollutionSys = new PollutionSystem(world, { match, buildingDefs: BUILDING_DEFS, cycleMs: 5000 });
            const damageSys = new BuildingDamageSystem(world);
            const fieldSys = new ResourceFieldSystem(world, {
                getRegrowthMultiplier: () => getSmogTier(match.pollution).regrowthMultiplier
            });
            world.addSystem(powerSys);
            world.addSystem(pollutionSys);
            world.addSystem(damageSys);
            world.addSystem(fieldSys);

            // Power demand: refinery (40) + turret (35) = 75 vs 100 raw dirty (60 in Blackout Crisis -> lowPower!)
            addBuilding(world, "factionA", "power", { x: 0, y: 0, hp: 100 });
            const refinery = addBuilding(world, "factionA", "refinery", { x: 48, y: 0, hp: 100 });
            const turret = addBuilding(world, "factionA", "turret", { x: 96, y: 0, hp: 100 });

            const crystal = world.createEntity();
            crystal.addComponent(new TransformComponent(300, 300));
            const node = new ResourceNodeComponent("crystal", 200, 2, { rich: false, regrows: true });
            node.currentAmount = 100;
            crystal.addComponent(node);
            world.refreshEntity(crystal);

            // 1. Farm yield across tiers 1..3
            for (const farmTier of [1, 2, 3]) {
                const farm = new FarmComponent();
                farm.state.tier = farmTier;
                expect(farm.harvestFood(tc.pollution)).toBe(tc.farmFood[farmTier - 1]);
            }

            // Step 1s for crystal regrowth & power refresh
            world.stepFixedTick(1);
            expect(node.currentAmount).toBeCloseTo(100 + tc.regrowDelta, 5);
            const net = powerSys.powerOf("factionA").total;
            expect(net.dirtyProduced).toBe(tc.dirtyOut);
            expect(powerSys.statusOf(turret).online).toBe(tc.turretOnline);

            // Step to complete 1 smog cycle (5s total; we already stepped 1s)
            world.stepFixedTick(4);
            expect(refinery.getComponent(HealthComponent).currentHealth).toBe(100 - tc.corrosion);

            // Ensure acid smog corrodes down to critical state without dropping below 1 HP
            if (tc.corrosion > 0) {
                refinery.getComponent(HealthComponent).currentHealth = 2;
                world.stepFixedTick(5);
                expect(refinery.getComponent(HealthComponent).currentHealth).toBe(1);
                expect(refinery.getComponent(HealthComponent).isDead).toBe(false);
                expect(refinery.getComponent(BuildingComponent).damageState).toBe(BUILDING_DAMAGE_STATES.CRITICAL);
            }
        }
    });

    test("pollution simulation is deterministic across repeated runs", () => {
        function runOnce() {
            Entity.nextId = 1;
            const world = new World();
            const match = createMatchState();
            match.pollution = 65;
            world.addSystem(new PowerSystem(world, { buildingDefs: BUILDING_DEFS, tileSize: 48, match }));
            world.addSystem(new PollutionSystem(world, { match, buildingDefs: BUILDING_DEFS, cycleMs: 5000 }));
            world.addSystem(new BuildingDamageSystem(world));
            addBuilding(world, "factionA", "power", { hp: 200 });
            addBuilding(world, "factionA", "refinery", { hp: 200 });
            addBuilding(world, "factionB", "power-adv", { x: 800, hp: 200 });
            advanceCycles(world, 6);
            return {
                hash: hashSimState(world),
                pollution: match.pollution,
                emissions: { ...match.emissions }
            };
        }

        expect(runOnce()).toEqual(runOnce());
    });

    describe("with the rules of the game", () => {
        const { smog } = JSON.parse(readFileSync("public/assets/data/rules.json", "utf8"));
        const CYCLES_PER_MINUTE = 12;
        /** Smog after two hours next to `bases` like the one a player has in the first ten minutes. */
        function afterTwoHours({ bases, tiles = 256, minutes = 120, clean = 0 }) {
            Entity.nextId = 1;
            const world = new World();
            const match = createMatchState();
            world.addSystem(new PollutionSystem(world, {
                match, buildingDefs: BUILDING_DEFS, rules: smog, getMap: () => ({ width: tiles, height: tiles })
            }));
            const built = [];
            for (let i = 0; i < bases; i++) {
                for (const type of ["power", "power", "power", "refinery"]) built.push(addBuilding(world, "factionA", type, { hp: 1000 }));
            }
            for (let i = 0; i < clean; i++) built.push(addBuilding(world, "factionA", "power-adv", { hp: 1000 }));
            advanceCycles(world, minutes * CYCLES_PER_MINUTE);
            return { match, world, lowest: Math.min(...built.map((e) => e.getComponent(HealthComponent).currentHealth)) };
        }
        const tierOf = ({ match }) => getSmogTier(match.pollution).id;

        test("one or two bases never rot, many dirty ones do", () => {
            const one = afterTwoHours({ bases: 1 });
            expect(tierOf(one)).toBe("clean-skies");
            expect(one.lowest).toBe(1000);
            const two = afterTwoHours({ bases: 2 });
            expect(tierOf(two)).toBe("clean-skies");
            expect(tierOf(afterTwoHours({ bases: 3 }))).toBe("industrial-haze");
            expect(two.lowest).toBe(1000);
            expect(tierOf(afterTwoHours({ bases: 5 }))).toBe("acid-smog");
            expect(tierOf(afterTwoHours({ bases: 7 }))).toBe("blackout-crisis");
        });

        test("smog between two tiers still belongs to the lower one", () => {
            expect(getSmogTier(29.5).id).toBe("clean-skies");
            expect(getSmogTier(84.9).id).toBe("acid-smog");
        });

        test("smog builds up over minutes, not seconds", () => {
            expect(afterTwoHours({ bases: 7, minutes: 2 }).match.pollution).toBeLessThan(30);
        });

        test("a map four times as big takes four times the dirt", () => {
            const small = afterTwoHours({ bases: 1 }).match.pollution;
            expect(afterTwoHours({ bases: 4, tiles: 512 }).match.pollution).toBeCloseTo(small, 6);
        });

        test("clean power plants, and time without dirt, clear the air", () => {
            expect(afterTwoHours({ bases: 2, clean: 9 }).match.pollution).toBeLessThan(5);
            const { match, world } = afterTwoHours({ bases: 7 });
            for (const e of [...world.entities]) e.active = false;
            world.cleanupEntities();
            advanceCycles(world, 25 * CYCLES_PER_MINUTE);
            expect(getSmogTier(match.pollution).id).toBe("clean-skies");
        });

        test("corrosion leaves a building looking whole and never wears it down further", () => {
            const { lowest } = afterTwoHours({ bases: 7, minutes: 240 });
            expect(lowest).toBe(650);
        });
    });
});
