/**
 * Deterministic unit tests for C06: UnitDeathSystem and WreckComponent.
 */

import fs from "node:fs";
import path from "node:path";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { createMatchState } from "../../../game/matchState.js";
import { evaluateMatchOutcome } from "../../../game/winConditions.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { World } from "../../World.js";
import { AIR_STATES, AircraftComponent } from "../../air/AirUnits.js";
import {
    DEFAULT_WRECK_DURATION_MS,
    UnitDeathSystem,
    WRECK_CLASSES,
    WreckComponent,
    classifyUnitDeath
} from "../UnitDeathSystem.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
const unitDefs = normalizeDefinitions(readJson("units.json"));
const buildingDefs = normalizeDefinitions(readJson("buildings.json"));

function spawnUnit(world, unitType, faction, x, y, { hp = null, airState = null } = {}) {
    const def = unitDefs.get(unitType);
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0.5));
    e.addComponent(new HealthComponent(hp ?? def?.health ?? 100));
    e.addComponent(new UnitComponent(unitType, faction));
    if (airState !== null) {
        const air = new AircraftComponent({ id: unitType });
        air.state = airState;
        e.addComponent(air);
    }
    return world.refreshEntity(e);
}

function kill(entity) {
    const hp = entity.getComponent(HealthComponent);
    hp.currentHealth = 0;
    hp.isDead = true;
}

describe("UnitDeathSystem and WreckComponent (C06)", () => {
    test("classifies infantry, light/medium/heavy vehicles, and aircraft accurately", () => {
        expect(classifyUnitDeath("rifle", unitDefs.get("rifle"))).toMatchObject({
            isInfantry: true,
            leavesWreck: false,
            wreckClass: null,
            explosionSize: "small"
        });
        expect(classifyUnitDeath("scout", unitDefs.get("scout"))).toMatchObject({
            isInfantry: false,
            leavesWreck: true,
            wreckClass: WRECK_CLASSES.LIGHT,
            explosionSize: "medium"
        });
        expect(classifyUnitDeath("main-tank", unitDefs.get("main-tank"))).toMatchObject({
            isInfantry: false,
            leavesWreck: true,
            wreckClass: WRECK_CLASSES.MEDIUM,
            explosionSize: "medium"
        });
        expect(classifyUnitDeath("heavy-tank", unitDefs.get("heavy-tank"))).toMatchObject({
            isInfantry: false,
            leavesWreck: true,
            wreckClass: WRECK_CLASSES.HEAVY,
            explosionSize: "large"
        });
        expect(classifyUnitDeath("air", unitDefs.get("air"))).toMatchObject({
            isAir: true,
            leavesWreck: true,
            wreckClass: WRECK_CLASSES.LIGHT,
            explosionSize: "medium"
        });
        expect(classifyUnitDeath("bomber", unitDefs.get("bomber"))).toMatchObject({
            isAir: true,
            leavesWreck: true,
            wreckClass: WRECK_CLASSES.MEDIUM,
            explosionSize: "large"
        });
    });

    test("spawns non-blocking wrecks for vehicles, skips infantry/off-map passes/healthy removals, and ignores wrecks in GM02 victory checks", () => {
        const world = new World();
        const events = [];
        world.addSystem(new UnitDeathSystem(world, {
            unitDefs,
            wreckDurationMs: DEFAULT_WRECK_DURATION_MS,
            onUnitDeath: (ev) => events.push(ev)
        }));

        const aHq = world.createEntity();
        aHq.addComponent(new TransformComponent(0, 0));
        aHq.addComponent(new HealthComponent(1000));
        aHq.addComponent(new BuildingComponent("hq", "factionA", 48, 48));
        world.refreshEntity(aHq);

        const bTank = spawnUnit(world, "main-tank", "factionB", 200, 120);
        const bRifle = spawnUnit(world, "rifle", "factionB", 240, 120);
        const bOffMap = spawnUnit(world, "bomber", "factionB", 300, 120, { airState: AIR_STATES.OFF_MAP_PASS });
        const bHealthyMcv = spawnUnit(world, "builder", "factionB", 320, 120);

        // Healthy removal (e.g. MCV deploying into HQ) must emit zero death effects/wrecks.
        bHealthyMcv.active = false;
        kill(bTank);
        kill(bRifle);
        kill(bOffMap);
        world.update(1 / 15);

        expect(events).toHaveLength(2);
        expect(events.find((e) => e.unitType === "main-tank")).toMatchObject({
            wreckClass: WRECK_CLASSES.MEDIUM,
            explosionSize: "medium"
        });
        expect(events.find((e) => e.unitType === "rifle")).toMatchObject({
            isInfantry: true,
            wreckEntity: null
        });

        const wrecks = [...world.entities].filter((e) => e.active && e.hasComponent(WreckComponent));
        expect(wrecks).toHaveLength(1);
        const wreck = wrecks[0];
        expect(wreck.hasComponent(UnitComponent)).toBe(false);
        expect(wreck.hasComponent(BuildingComponent)).toBe(false);
        expect(wreck.getComponent(WreckComponent)).toMatchObject({
            unitType: "main-tank",
            faction: "factionB",
            wreckClass: WRECK_CLASSES.MEDIUM,
            durationMs: 20000
        });

        // GM02 destroy-all must NOT keep factionB alive because of its wreck.
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const verdict = evaluateMatchOutcome({
            world,
            match,
            winCondition: "destroy-all",
            playerFaction: "factionA",
            knownSides: new Set(["factionA", "factionB"]),
            buildingDefs,
            unitDefs
        });
        expect(verdict).toMatchObject({ over: true, outcome: "won", winner: "factionA" });
    });

    test("expires wrecks at 20s, enforces maxWrecks cap, and round-trips through SaveLoad", () => {
        const world = new World();
        world.addSystem(new UnitDeathSystem(world, {
            unitDefs,
            wreckDurationMs: 20000,
            maxWrecks: 3
        }));

        for (let i = 0; i < 4; i++) {
            const u = spawnUnit(world, "scout", "factionB", i * 50, 0);
            kill(u);
            world.update(1 / 15);
        }

        let wrecks = [...world.entities].filter((e) => e.active && e.hasComponent(WreckComponent));
        expect(wrecks).toHaveLength(3);

        // SaveLoad preserves WreckComponent fields cleanly.
        const saved = serializeMatch({ world, seed: 42 });
        const restoredWorld = new World();
        deserializeMatch(saved, { world: restoredWorld });
        const restoredWrecks = [...restoredWorld.entities].filter((e) => e.hasComponent(WreckComponent));
        expect(restoredWrecks).toHaveLength(3);
        expect(restoredWrecks[0].getComponent(WreckComponent).unitType).toBe("scout");
        expect(restoredWrecks[0].getComponent(WreckComponent).durationMs).toBe(20000);

        // Advance past 20s -> all wrecks expire cleanly.
        world.simTimeMs += 20500;
        world.update(1 / 15);
        wrecks = [...world.entities].filter((e) => e.active && e.hasComponent(WreckComponent));
        expect(wrecks).toHaveLength(0);
    });
});
