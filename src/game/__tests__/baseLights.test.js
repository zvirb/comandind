/**
 * @jest-environment node
 *
 * Gate tests for B12: Lights on or off for each base.
 * Covers work speed, guard sight, air whole-base spotting, rival map glow,
 * 5-second blackout countdown, automatic mode with and without radar,
 * power savings, unpowered darkness, neutral/captured towns, E03 command,
 * Shift+O hotkey, and save/load determinism.
 */

import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { DayNightSystem } from "../../ecs/DayNightSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { computeFactionPowerGrid } from "../../ecs/economy/PowerGrid.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { TileMap } from "../../map/TileMap.js";
import { createMatchState } from "../matchState.js";
import { updateBases, BASE_REACH_TILES } from "../baseStocks.js";
import {
    DAY_NIGHT_DEFAULTS,
    effectiveSightOf,
    getDayNightClock,
    getRoundSteps
} from "../dayNight.js";
import {
    getBaseLightState,
    nextAllBasesLightMode,
    setBaseLightMode,
    stepBaseLights,
    workLightSpeedMultiplier
} from "../baseLights.js";
import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { KeyMap } from "../../core/keyMap.js";
import { rivalLitGlowsFor } from "../../ui/minimapMarks.js";

const T = 48;

const BUILDING_DEFS = new Map([
    ["hq", { id: "hq", name: "HQ", width: 3, height: 3, power: 10, powerRange: 14, powerRequired: 0, sellable: true }],
    ["power", { id: "power", name: "Power Plant", width: 2, height: 2, power: 40, powerRange: 14, powerRequired: 0, energyType: "dirty" }],
    ["factory", { id: "factory", name: "Factory", width: 3, height: 3, power: 0, powerRequired: 10 }],
    ["barracks", { id: "barracks", name: "Barracks", width: 2, height: 2, power: 0, powerRequired: 6 }],
    ["radar-station", { id: "radar-station", name: "Radar Station", width: 2, height: 2, power: 0, powerRequired: 8, isRadar: true, airWarning: true }],
    ["town-hall", { id: "town-hall", name: "Town Hall", width: 2, height: 2, power: 0, powerRequired: 0 }]
]);

function addBuilding(world, {
    type = "factory",
    faction = "factionA",
    tx = 10,
    ty = 10,
    powered = true,
    lightsOn = true,
    constructing = false,
    sight = 6,
    isRadar = false,
    airWarning = false
} = {}) {
    const def = BUILDING_DEFS.get(type) ?? { width: 2, height: 2, power: 0, powerRequired: 4 };
    const ent = world.createEntity();
    ent.addComponent(new TransformComponent((tx + def.width / 2) * T, (ty + def.height / 2) * T));
    const b = new BuildingComponent(type, faction, 500);
    b.footprintWidth = def.width * T;
    b.footprintHeight = def.height * T;
    b.powered = powered;
    b.lightsOn = lightsOn;
    b.constructing = constructing;
    b.sight = sight;
    if (isRadar || def.isRadar) b.isRadar = true;
    if (airWarning || def.airWarning) b.airWarning = true;
    b.powerOutput = def.power || 0;
    b.powerRequired = def.powerRequired || 0;
    ent.addComponent(b);
    ent.addComponent(new HealthComponent(500));
    return world.refreshEntity(ent);
}

function addUnit(world, {
    type = "rifleman",
    faction = "factionA",
    tx = 10,
    ty = 10,
    sight = 10,
    movementClass = "infantry",
    unitClass = "infantry"
} = {}) {
    const ent = world.createEntity();
    ent.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
    const u = new UnitComponent(type, faction, 100);
    u.sight = sight;
    u.unitClass = unitClass;
    ent.addComponent(u);
    const m = new MovementComponent();
    m.movementClass = movementClass;
    m.speed = 60;
    ent.addComponent(m);
    ent.addComponent(new HealthComponent(100));
    return world.refreshEntity(ent);
}

function setupWorld({ timeOfDay = "night", width = 64, height = 64 } = {}) {
    Entity.nextId = 1;
    const tileMap = new TileMap({ width, height, biome: "temperate" });
    const match = createMatchState({ startingCredits: 5000 });
    match.timeOfDay = timeOfDay;
    const world = new World();
    const dayNight = new DayNightSystem(world, {
        match,
        tileMap,
        rules: DAY_NIGHT_DEFAULTS,
        factions: ["factionA", "factionB", "factionC"]
    });
    world.addSystem(dayNight);
    return { world, match, tileMap, dayNight };
}

function registerBase(match, faction, hqEntity) {
    const tr = hqEntity.getComponent(TransformComponent);
    updateBases(match, faction, [{ id: hqEntity.id, x: tr.x, y: tr.y }], BASE_REACH_TILES * T);
}

describe("B12: Base lights on or off", () => {
    test("work speed at night is 1.0x when lit, 0.75x when dark, and 1.0x by day even when dark", () => {
        const { world, match, dayNight } = setupWorld({ timeOfDay: "night" });
        const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs: BUILDING_DEFS });
        world.addSystem(progress);

        const hq = addBuilding(world, { type: "hq", faction: "factionA", tx: 10, ty: 10 });
        registerBase(match, "factionA", hq);
        const factory = addBuilding(world, { type: "factory", faction: "factionA", tx: 14, ty: 10 });
        const risingLit = addBuilding(world, { type: "barracks", faction: "factionA", tx: 18, ty: 10, constructing: true, lightsOn: true });
        dayNight.refreshNow();

        expect(workLightSpeedMultiplier(world, match, factory, { tileSize: T })).toBeCloseTo(1.0, 5);
        risingLit.getComponent(BuildingComponent).constructionProgress = 0;
        progress.update(0.5);
        const litDelta = risingLit.getComponent(BuildingComponent).constructionProgress;

        // Turn base off past the 5s countdown
        setBaseLightMode(match, "factionA", { baseId: hq.id, mode: "off", rules: DAY_NIGHT_DEFAULTS });
        stepBaseLights(world, match, 5, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();

        expect(factory.getComponent(BuildingComponent).lightsOn).toBe(false);
        expect(workLightSpeedMultiplier(world, match, factory, { tileSize: T })).toBeCloseTo(0.75, 5);

        const risingDark = addBuilding(world, { type: "barracks", faction: "factionA", tx: 22, ty: 10, constructing: true, lightsOn: false });
        risingDark.getComponent(BuildingComponent).constructionProgress = 0;
        progress.update(0.5);
        const darkDelta = risingDark.getComponent(BuildingComponent).constructionProgress;
        expect(darkDelta).toBeCloseTo(litDelta * 0.75, 5);

        // By day, even dark bases work at full daytime speed
        match.timeOfDay = "day";
        dayNight.refreshNow();
        expect(workLightSpeedMultiplier(world, match, factory, { tileSize: T })).toBe(1);
    });

    test("guards see as far as by day inside a lit base, and aircraft spot the whole lit base from afar", () => {
        const { world, match, dayNight } = setupWorld({ timeOfDay: "night", width: 72, height: 48 });
        const hq = addBuilding(world, { type: "hq", faction: "factionA", tx: 10, ty: 10 });
        registerBase(match, "factionA", hq);
        const farBuilding = addBuilding(world, { type: "factory", faction: "factionA", tx: 20, ty: 10 });
        const guard = addUnit(world, { type: "rifleman", faction: "factionA", tx: 11, ty: 11, sight: 10 });
        const bomber = addUnit(world, { type: "bomber", faction: "factionB", tx: 46, ty: 10, sight: 8, movementClass: "air", unitClass: "air" });

        stepBaseLights(world, match, 0, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();

        const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);
        const nightClock = getDayNightClock(timing.midnightStep, { mode: "night", moon: 0 });
        expect(effectiveSightOf(guard, T, nightClock, DAY_NIGHT_DEFAULTS, dayNight.lighting)).toBe(10);

        // Enemy aircraft spots near edge of base from ~26 tiles away -> whole base cluster revealed
        expect(dayNight.canSeeEntity("factionB", hq)).toBe(true);
        expect(dayNight.canSeeEntity("factionB", farBuilding)).toBe(true);
        expect(dayNight.visibilityGrid.isTileVisible("factionB", 20, 10)).toBe(true);
        expect(bomber.active).toBe(true);

        // Turn lights off past 5s countdown -> guard drops to night sight (6), aircraft loses base from afar
        setBaseLightMode(match, "factionA", { baseId: hq.id, mode: "off", rules: DAY_NIGHT_DEFAULTS });
        stepBaseLights(world, match, 5, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();

        expect(effectiveSightOf(guard, T, nightClock, DAY_NIGHT_DEFAULTS, dayNight.lighting)).toBe(6);
        expect(dayNight.canSeeEntity("factionB", hq)).toBe(false);
        expect(dayNight.canSeeEntity("factionB", farBuilding)).toBe(false);
    });

    test("lit base shows as a glow on every rival's map at night, disappearing when dark, unpowered, or daytime", () => {
        const { world, match, dayNight } = setupWorld({ timeOfDay: "night" });
        const hq = addBuilding(world, { type: "hq", faction: "factionA", tx: 10, ty: 10 });
        registerBase(match, "factionA", hq);
        addBuilding(world, { type: "factory", faction: "factionA", tx: 14, ty: 10 });

        stepBaseLights(world, match, 0, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();

        const rivalGlows = rivalLitGlowsFor(world, { viewerSides: ["factionB"] });
        expect(rivalGlows).toHaveLength(1);
        expect(rivalGlows[0].kind).toBe("base");
        expect(rivalGlows[0].faction).toBe("factionA");
        expect(rivalGlows[0].alpha).toBeGreaterThan(0.15);

        // Owner's own map does not draw a rival glow over its own base
        expect(rivalLitGlowsFor(world, { viewerSides: ["factionA"] })).toHaveLength(0);

        // Unpowered building emits no glow
        hq.getComponent(BuildingComponent).powered = false;
        world.entities.forEach((e) => {
            const b = e.getComponent(BuildingComponent);
            if (b) b.powered = false;
        });
        dayNight.refreshNow();
        expect(rivalLitGlowsFor(world, { viewerSides: ["factionB"] })).toHaveLength(0);

        // Restore power -> switch off -> still glows during 5s fade, extinguished after 5s
        world.entities.forEach((e) => {
            const b = e.getComponent(BuildingComponent);
            if (b) b.powered = true;
        });
        setBaseLightMode(match, "factionA", { baseId: hq.id, mode: "off", rules: DAY_NIGHT_DEFAULTS });
        stepBaseLights(world, match, 2, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();
        expect(rivalLitGlowsFor(world, { viewerSides: ["factionB"] })).toHaveLength(1);

        stepBaseLights(world, match, 3, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();
        expect(rivalLitGlowsFor(world, { viewerSides: ["factionB"] })).toHaveLength(0);

        // Daytime shows no glow even when lights are on
        setBaseLightMode(match, "factionA", { baseId: hq.id, mode: "on", rules: DAY_NIGHT_DEFAULTS });
        match.timeOfDay = "day";
        stepBaseLights(world, match, 0, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        dayNight.refreshNow();
        expect(rivalLitGlowsFor(world, { viewerSides: ["factionB"] })).toHaveLength(0);
    });

    test("going dark takes 5 seconds; auto mode triggers much earlier with radar than without", () => {
        // 1) Without radar: bomber at 24 tiles is unseen at night, so lights stay on!
        const noRadar = setupWorld({ timeOfDay: "night", width: 72, height: 48 });
        const hq1 = addBuilding(noRadar.world, { type: "hq", faction: "factionA", tx: 10, ty: 10, sight: 6 });
        registerBase(noRadar.match, "factionA", hq1);
        setBaseLightMode(noRadar.match, "factionA", { baseId: hq1.id, mode: "auto", rules: DAY_NIGHT_DEFAULTS });
        const bomber1 = addUnit(noRadar.world, { type: "bomber", faction: "factionB", tx: 34, ty: 10, sight: 8, movementClass: "air", unitClass: "air" });
        noRadar.dayNight.refreshNow();

        stepBaseLights(noRadar.world, noRadar.match, 6, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(noRadar.match, "factionA", hq1.id).lit).toBe(true);
        expect(getBaseLightState(noRadar.match, "factionA", hq1.id).autoTriggered).toBe(false);

        // Move bomber right into night visual sight -> starts 5s countdown, still lit at 4.9s, dark at 5.0s
        bomber1.getComponent(TransformComponent).x = 13.5 * T;
        noRadar.dayNight.refreshNow();
        stepBaseLights(noRadar.world, noRadar.match, 4.9, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(noRadar.match, "factionA", hq1.id).lit).toBe(true);
        stepBaseLights(noRadar.world, noRadar.match, 0.2, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(noRadar.match, "factionA", hq1.id).lit).toBe(false);

        // 2) With working air-warning radar: same bomber at 24 tiles triggers blackout immediately!
        const withRadar = setupWorld({ timeOfDay: "night", width: 72, height: 48 });
        const hq2 = addBuilding(withRadar.world, { type: "hq", faction: "factionA", tx: 10, ty: 10, sight: 6 });
        addBuilding(withRadar.world, { type: "radar-station", faction: "factionA", tx: 14, ty: 10, powered: true, isRadar: true, airWarning: true });
        registerBase(withRadar.match, "factionA", hq2);
        setBaseLightMode(withRadar.match, "factionA", { baseId: hq2.id, mode: "auto", rules: DAY_NIGHT_DEFAULTS });
        const bomber2 = addUnit(withRadar.world, { type: "bomber", faction: "factionB", tx: 34, ty: 10, sight: 8, movementClass: "air", unitClass: "air" });
        withRadar.dayNight.refreshNow();

        stepBaseLights(withRadar.world, withRadar.match, 0.5, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(withRadar.match, "factionA", hq2.id).autoTriggered).toBe(true);
        expect(getBaseLightState(withRadar.match, "factionA", hq2.id).lit).toBe(true);
        stepBaseLights(withRadar.world, withRadar.match, 4.6, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(withRadar.match, "factionA", hq2.id).lit).toBe(false);

        // Remove bomber -> after all-clear (3s) lights come back on automatically
        bomber2.active = false;
        stepBaseLights(withRadar.world, withRadar.match, 3.1, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(withRadar.match, "factionA", hq2.id).lit).toBe(true);
        expect(getBaseLightState(withRadar.match, "factionA", hq2.id).autoTriggered).toBe(false);
    });

    test("lights off lowers power consumption slightly and unpowered bases stay dark", () => {
        const { world, match } = setupWorld({ timeOfDay: "night" });
        const power = new PowerSystem(world, { buildingDefs: BUILDING_DEFS, tileSize: T, match, rules: { dayNight: DAY_NIGHT_DEFAULTS } });
        world.addSystem(power);

        addBuilding(world, { type: "power", faction: "factionA", tx: 8, ty: 10 });
        const f1 = addBuilding(world, { type: "factory", faction: "factionA", tx: 12, ty: 10 });
        const b1 = addBuilding(world, { type: "barracks", faction: "factionA", tx: 16, ty: 10 });

        const litGrid = computeFactionPowerGrid(world, "factionA", BUILDING_DEFS, { darkPowerShare: 0.85 });
        f1.getComponent(BuildingComponent).lightsOn = false;
        b1.getComponent(BuildingComponent).lightsOn = false;
        const darkGrid = computeFactionPowerGrid(world, "factionA", BUILDING_DEFS, { darkPowerShare: 0.85 });

        expect(litGrid.totalConsumed).toBe(16);
        expect(darkGrid.totalConsumed).toBeLessThan(litGrid.totalConsumed);
        expect(darkGrid.totalConsumed).toBe(14); // round(10*0.85)=9 + round(6*0.85)=5

        // A faction with zero power plants stays unpowered and dark even when lightsOn is true
        const unpoweredFactory = addBuilding(world, { type: "factory", faction: "factionB", tx: 40, ty: 10, lightsOn: true });
        power.refresh();
        expect(unpoweredFactory.getComponent(BuildingComponent).powered).toBe(false);
    });

    test("E03 command, Shift+O hotkey, towns, and save/load preserve exact mid-countdown state", () => {
        const { world, match, tileMap, dayNight } = setupWorld({ timeOfDay: "night" });
        const hq1 = addBuilding(world, { type: "hq", faction: "factionA", tx: 10, ty: 10 });
        const hq2 = addBuilding(world, { type: "hq", faction: "factionA", tx: 46, ty: 10 });
        updateBases(match, "factionA", [
            { id: hq1.id, x: hq1.getComponent(TransformComponent).x, y: hq1.getComponent(TransformComponent).y },
            { id: hq2.id, x: hq2.getComponent(TransformComponent).x, y: hq2.getComponent(TransformComponent).y }
        ], BASE_REACH_TILES * T);

        match.neutralTowns = [
            { id: "town-neutral", name: "Ashford", x: 30, y: 30, radius: 5, lit: true, lightsOn: true },
            { id: "town-captured", name: "Millbridge", x: 35, y: 35, radius: 5, owner: "factionA", lit: true, lightsOn: true }
        ];

        const keyMap = new KeyMap();
        expect(keyMap.match({ code: "KeyO", shiftKey: true })).toEqual({ id: "baseLights", index: 0 });
        expect(nextAllBasesLightMode(match, "factionA")).toBe("auto");

        const cmd = new CommandSystem({ defaultPlayerId: "factionA" });
        expect(validateCommand({ type: COMMAND_TYPES.SET_BASE_LIGHTS, payload: { mode: "bad" }, tick: 1, playerId: "factionA", seq: 0 }).valid).toBe(false);

        // Switch base 1 off only -> base 2 and both towns stay on
        cmd.enqueue(COMMAND_TYPES.SET_BASE_LIGHTS, { baseId: hq1.id, mode: "off" }, { tick: 1, playerId: "factionA" });
        // Neutral town switch refused under ownership enforcement
        cmd.enqueue(COMMAND_TYPES.SET_BASE_LIGHTS, { townId: "town-neutral", mode: "off" }, { tick: 1, playerId: "factionA" });
        const results = cmd.processTick(1, { world, match, tileSize: T, rules: { dayNight: DAY_NIGHT_DEFAULTS }, enforceOwnership: true });
        expect(results[0].ok).toBe(true);
        expect(results[1].ok).toBe(false);
        expect(results[1].reason).toBe("town_not_controlled");

        stepBaseLights(world, match, 2.6, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(match, "factionA", hq1.id).goingDarkMs).toBe(2400);
        expect(getBaseLightState(match, "factionA", hq1.id).lit).toBe(true);
        expect(getBaseLightState(match, "factionA", hq2.id).lit).toBe(true);
        expect(match.neutralTowns[0].lightsOn).toBe(true);
        expect(match.neutralTowns[1].lightsOn).toBe(true);

        // Captured town can be switched off explicitly by its owner
        cmd.enqueue(COMMAND_TYPES.SET_BASE_LIGHTS, { townId: "town-captured", mode: "off" }, { tick: 2, playerId: "factionA" });
        expect(cmd.processTick(2, { world, match, tileSize: T, rules: { dayNight: DAY_NIGHT_DEFAULTS }, enforceOwnership: true })[0].ok).toBe(true);

        // Save/load round-trip mid-countdown
        const saved = serializeMatch({ world, match, commandSystem: cmd, tileMap, seed: 42 });
        const freshWorld = new World();
        const freshCmd = new CommandSystem({ defaultPlayerId: "factionA" });
        const loaded = deserializeMatch(saved, { world: freshWorld, commandSystem: freshCmd });

        expect(getBaseLightState(loaded.match, "factionA", hq1.id).goingDarkMs).toBe(2400);
        expect(getBaseLightState(loaded.match, "factionA", hq1.id).mode).toBe("off");
        expect(getBaseLightState(loaded.match, "factionA", hq2.id).mode).toBe("on");
        expect(loaded.match.neutralTowns[1].lightsMode).toBe("off");
        expect(loaded.match.neutralTowns[1].goingDarkMs).toBe(5000);

        stepBaseLights(freshWorld, loaded.match, 2.4, { tileSize: T, rules: DAY_NIGHT_DEFAULTS });
        expect(getBaseLightState(loaded.match, "factionA", hq1.id).lit).toBe(false);
        expect(getBaseLightState(loaded.match, "factionA", hq2.id).lit).toBe(true);
        expect(loaded.match.neutralTowns[1].lit).toBe(true);
        expect(loaded.match.neutralTowns[1].lightsOn).toBe(true);
        expect(loaded.match.neutralTowns[1].goingDarkMs).toBe(2600);
        expect(dayNight.getClock().sunlight).toBe(0);
    });
});
