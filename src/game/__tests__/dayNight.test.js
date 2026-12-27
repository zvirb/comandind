import { World } from "../../ecs/World.js";
import {
    BuildingComponent,
    CombatComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { DayNightSystem } from "../../ecs/DayNightSystem.js";
import { TileMap, TERRAIN } from "../../map/TileMap.js";
import { BIOME_COLORS, STATUS_COLORS, TEAM_COLORS, contrast, toPixi } from "../../theme/colors.js";
import {
    DAY_NIGHT_DEFAULTS,
    buildLightState,
    effectiveSightOf,
    entityTintAt,
    getDayNightClock,
    getRoundSteps,
    getTileLight,
    isShadedLampVehicle,
    multiplyTint,
    sightMultiplier,
    terrainTintAt,
    vehicleSpeedMultiplier
} from "../dayNight.js";

const T = 48;

function hexCss(num) {
    return `#${num.toString(16).padStart(6, "0")}`;
}

function makeEntity(world, {
    x = 0,
    y = 0,
    faction = "factionA",
    unitType = null,
    buildingType = null,
    sight = 6,
    rangeTiles = 0,
    movementClass = "tracked",
    powered = true,
    lightsOn = true,
    burning = false,
    constructing = false,
    footprintTiles = [1, 1],
    deployed = false,
    lastAttackTime = 0
} = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    if (unitType) {
        const unit = new UnitComponent(unitType, faction, 100);
        unit.sight = sight;
        unit.lightsOn = lightsOn;
        entity.addComponent(unit);
        const move = new MovementComponent();
        move.movementClass = movementClass;
        move.speed = 60;
        entity.addComponent(move);
    }
    if (buildingType) {
        const b = new BuildingComponent(buildingType, faction, 500);
        b.footprintWidth = footprintTiles[0] * T;
        b.footprintHeight = footprintTiles[1] * T;
        b.powered = powered;
        b.lightsOn = lightsOn;
        b.burning = burning;
        b.constructing = constructing;
        b.sight = sight;
        entity.addComponent(b);
    }
    if (rangeTiles > 0) {
        const combat = new CombatComponent(10, rangeTiles * T, 1);
        combat.lastAttackTime = lastAttackTime;
        entity.addComponent(combat);
    }
    if (burning && !buildingType) entity.burning = true;
    if (deployed) entity.deployed = true;
    return world.refreshEntity(entity);
}

describe("dayNight clock and 24-minute cycle (M16)", () => {
    const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);

    test("one round takes 24 minutes (14d / 2dusk / 6n / 2dawn) with 5 nights in 2 hours", () => {
        expect(timing.daySteps).toBe(14 * 60 * 15);
        expect(timing.duskSteps).toBe(2 * 60 * 15);
        expect(timing.nightSteps).toBe(6 * 60 * 15);
        expect(timing.dawnSteps).toBe(2 * 60 * 15);
        expect(timing.roundSteps).toBe(24 * 60 * 15);

        const twoHoursSteps = 120 * 60 * 15;
        let nights = 0;
        let wasNight = false;
        for (let s = 0; s < twoHoursSteps; s += 450) {
            const c = getDayNightClock(s);
            if (c.phase === "night" && !wasNight) nights++;
            wasNight = c.phase === "night";
        }
        expect(nights).toBe(5);
    });

    test("formats HH:MM clock times and countdowns accurately and deterministically", () => {
        const start = getDayNightClock(0);
        expect(start.phase).toBe("day");
        expect(start.clockText).toBe("05:00");
        expect(start.hudText).toBe("05:00 Day · Dusk in 14:00");

        const noon = getDayNightClock(timing.noonStep);
        expect(noon.phase).toBe("day");
        expect(noon.sunlight).toBe(1);
        expect(noon.clockText).toBe("12:00");
        expect(noon.hudText).toBe("12:00 Day · Dusk in 7:00");

        const dusk = getDayNightClock(timing.duskStep);
        expect(dusk.phase).toBe("dusk");
        expect(dusk.sunlight).toBeCloseTo(0.5, 5);
        expect(dusk.clockText).toBe("20:00");
        expect(dusk.hudText).toBe("20:00 Dusk · Dawn in 7:00");

        const midnight = getDayNightClock(timing.midnightStep);
        expect(midnight.phase).toBe("night");
        expect(midnight.sunlight).toBe(0);
        expect(midnight.clockText).toBe("00:00");
        expect(midnight.hudText).toBe("00:00 Night · Dawn in 3:00");

        const dawn = getDayNightClock(timing.dawnStep);
        expect(dawn.phase).toBe("dawn");
        expect(dawn.sunlight).toBeCloseTo(0.5, 5);
        expect(dawn.clockText).toBe("04:00");
        expect(dawn.hudText).toBe("04:00 Dawn · Dusk in 15:00");

        // Same step always gives identical state.
        expect(getDayNightClock(timing.midnightStep)).toEqual(midnight);
    });

    test("always-day and always-night modes ignore round step phase", () => {
        const alwaysDay = getDayNightClock(timing.midnightStep, { mode: "day", overcast: true });
        expect(alwaysDay.phase).toBe("day");
        expect(alwaysDay.sunlight).toBe(1);
        expect(alwaysDay.ambientLight).toBe(1);
        expect(alwaysDay.nextTransition).toBeNull();
        expect(alwaysDay.hudText).toBe("12:00 · Always day");

        const alwaysNightDark = getDayNightClock(0, { mode: "night", moon: 0 });
        expect(alwaysNightDark.phase).toBe("night");
        expect(alwaysNightDark.sunlight).toBe(0);
        expect(alwaysNightDark.clearMoon).toBe(0);
        expect(alwaysNightDark.hudText).toBe("00:00 · Always night");

        const alwaysNightMoon = getDayNightClock(0, { mode: "night", moon: 1 });
        expect(alwaysNightMoon.clearMoon).toBe(1);
        expect(alwaysNightMoon.ambientLight).toBeGreaterThan(alwaysNightDark.ambientLight);
        expect(alwaysNightMoon.hudText).toBe("00:00 · Always night (Moon)");

        const overcastNight = getDayNightClock(0, { mode: "night", moon: 1, overcast: true });
        expect(overcastNight.clearMoon).toBe(0);
        expect(overcastNight.ambientLight).toBeCloseTo(alwaysNightDark.ambientLight, 6);
    });
});

describe("sight scaling, getTileLight, and lit beacons from afar (M16)", () => {
    const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);

    test("sight scales down to ~60% at dark night and ~75% under a clear moon", () => {
        const world = new World();
        const tank = makeEntity(world, { unitType: "main-tank", sight: 10 });
        const day = getDayNightClock(timing.noonStep);
        const darkNight = getDayNightClock(timing.midnightStep, { moon: 0 });
        const clearMoon = getDayNightClock(timing.midnightStep, { moon: 1 });
        const cloudyMoon = getDayNightClock(timing.midnightStep, { moon: 1, overcast: true });

        expect(sightMultiplier(day)).toBe(1);
        expect(sightMultiplier(darkNight)).toBeCloseTo(0.6, 5);
        expect(sightMultiplier(clearMoon)).toBeCloseTo(0.75, 5);
        expect(sightMultiplier(cloudyMoon)).toBeCloseTo(0.6, 5);

        expect(effectiveSightOf(tank, T, day)).toBe(10);
        expect(effectiveSightOf(tank, T, darkNight)).toBe(6);
        expect(effectiveSightOf(tank, T, clearMoon)).toBe(8);
        expect(effectiveSightOf(tank, T, cloudyMoon)).toBe(6);
    });

    test("getTileLight reports base, town, fire, searchlight, and extra lights while excluding unlit structures and vehicle lamps", () => {
        const world = new World();
        makeEntity(world, { x: 10.5 * T, y: 10.5 * T, buildingType: "barracks", faction: "factionA", footprintTiles: [2, 2], powered: true });
        makeEntity(world, { x: 20.5 * T, y: 10.5 * T, buildingType: "barracks", faction: "factionA", footprintTiles: [2, 2], powered: false });
        makeEntity(world, { x: 30.5 * T, y: 10.5 * T, buildingType: "barracks", faction: "factionA", footprintTiles: [2, 2], powered: false, burning: true });
        makeEntity(world, { x: 40.5 * T, y: 10.5 * T, buildingType: "town-hall", faction: "neutral", footprintTiles: [2, 2] });
        makeEntity(world, { x: 50.5 * T, y: 10.5 * T, buildingType: "searchlight-tower", faction: "factionB", footprintTiles: [1, 1], powered: true });
        makeEntity(world, { x: 60.5 * T, y: 10.5 * T, buildingType: "wall", faction: "factionA", footprintTiles: [1, 1], powered: true });
        makeEntity(world, { x: 70.5 * T, y: 10.5 * T, buildingType: "factory", faction: "factionA", footprintTiles: [3, 3], powered: true, lightsOn: false });
        makeEntity(world, { x: 80.5 * T, y: 10.5 * T, unitType: "main-tank", faction: "factionB", movementClass: "tracked" });

        const lighting = buildLightState({
            step: timing.midnightStep,
            moon: 0,
            width: 100,
            height: 30,
            tileSize: T,
            entities: world.entities,
            extraLights: [{ id: "flare-1", kind: "flare", tx: 90, ty: 10, radius: 5, intensity: 1 }]
        });

        expect(getTileLight(lighting, 5, 5)).toBeCloseTo(0.15, 2); // open dark ground
        expect(getTileLight(lighting, 10, 10)).toBeGreaterThanOrEqual(0.5); // powered base
        expect(getTileLight(lighting, 20, 10)).toBeCloseTo(0.15, 2); // unpowered non-burning building
        expect(getTileLight(lighting, 30, 10)).toBeGreaterThanOrEqual(0.5); // unpowered burning fire
        expect(getTileLight(lighting, 40, 10)).toBeGreaterThanOrEqual(0.5); // neutral town
        expect(getTileLight(lighting, 50, 10)).toBeGreaterThanOrEqual(0.5); // searchlight
        expect(getTileLight(lighting, 58, 10)).toBeGreaterThanOrEqual(0.5); // searchlight reaches far
        expect(getTileLight(lighting, 60, 10)).toBeCloseTo(0.15, 2); // wall emits no light
        expect(getTileLight(lighting, 70, 10)).toBeCloseTo(0.15, 2); // lights off emits no light
        expect(getTileLight(lighting, 80, 10)).toBeCloseTo(0.15, 2); // vehicle shaded lamps emit no public beacon
        expect(getTileLight(lighting, 90, 10)).toBeGreaterThanOrEqual(0.5); // flare extra light

        // Always day forces every tile light to 1.
        const daytime = buildLightState({
            step: timing.midnightStep,
            mode: "day",
            width: 100,
            height: 30,
            tileSize: T,
            entities: world.entities
        });
        expect(getTileLight(daytime, 5, 5)).toBe(1);
    });

    test("lit places (base, town, fire, searchlight) are seen from afar at night while dark enemies are hidden", () => {
        const tileMap = new TileMap({ width: 60, height: 40, tileSize: T });
        const world = new World();
        const match = { timeOfDay: "cycle", timeOffsetSteps: timing.midnightStep };
        const dayNight = new DayNightSystem(world, { match, tileMap, moon: 0 });
        world.addSystem(dayNight);

        const scout = makeEntity(world, { x: 10.5 * T, y: 20.5 * T, unitType: "scout", faction: "factionA", sight: 6, movementClass: "infantry" });
        const darkEnemy = makeEntity(world, { x: 15.5 * T, y: 20.5 * T, unitType: "rifle", faction: "factionB", sight: 4, movementClass: "infantry" }); // 5 tiles away (> 60% of 6 = 4)
        const litEnemyBase = makeEntity(world, { x: 24.5 * T, y: 20.5 * T, buildingType: "barracks", faction: "factionB", footprintTiles: [2, 2], powered: true }); // 14 tiles away
        const guardInsideBase = makeEntity(world, { x: 24.5 * T, y: 21.5 * T, unitType: "main-tank", faction: "factionB", movementClass: "tracked" });
        const burningEnemy = makeEntity(world, { x: 10.5 * T, y: 8.5 * T, buildingType: "power", faction: "factionB", powered: false, burning: true }); // 12 tiles north

        dayNight.refreshNow();
        expect(dayNight.canSeeEntity("factionA", darkEnemy)).toBe(false);
        expect(dayNight.canSeeEntity("factionA", litEnemyBase)).toBe(true);
        expect(dayNight.canSeeEntity("factionA", guardInsideBase)).toBe(true);
        expect(dayNight.canSeeEntity("factionA", burningEnemy)).toBe(true);

        // Moving scout to daylight (always-day mode) reveals darkEnemy at 5 tiles.
        match.timeOfDay = "day";
        dayNight.refreshNow();
        expect(dayNight.canSeeEntity("factionA", darkEnemy)).toBe(true);
        expect(scout.active).toBe(true);
        world.destroy();
    });
});

describe("shaded-lamp vehicle rules (M16)", () => {
    const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);

    test("vehicles slow off-road in the dark but keep full speed on roads, bridges, lit tiles, and by day", () => {
        const world = new World();
        const tank = makeEntity(world, { unitType: "main-tank", movementClass: "tracked" });
        const truck = makeEntity(world, { unitType: "mine-truck", movementClass: "wheeled" });
        const rifle = makeEntity(world, { unitType: "rifle", movementClass: "infantry" });
        const deployedMine = makeEntity(world, { unitType: "mobile-mine", movementClass: "tracked", deployed: true });

        expect(isShadedLampVehicle(tank)).toBe(true);
        expect(isShadedLampVehicle(truck)).toBe(true);
        expect(isShadedLampVehicle(rifle)).toBe(false);
        expect(isShadedLampVehicle(deployedMine)).toBe(false);

        const night = getDayNightClock(timing.midnightStep, { moon: 0 });
        const day = getDayNightClock(timing.noonStep);

        expect(vehicleSpeedMultiplier({ entity: tank, terrain: TERRAIN.GROUND, tileLight: 0.15, clock: night })).toBeCloseTo(0.85, 5);
        expect(vehicleSpeedMultiplier({ entity: truck, terrain: TERRAIN.EARTH, tileLight: 0.15, clock: night })).toBeCloseTo(0.85, 5);
        expect(vehicleSpeedMultiplier({ entity: tank, terrain: TERRAIN.ROAD, tileLight: 0.15, clock: night })).toBe(1);
        expect(vehicleSpeedMultiplier({ entity: tank, terrain: TERRAIN.BRIDGE, tileLight: 0.15, clock: night })).toBe(1);
        expect(vehicleSpeedMultiplier({ entity: tank, terrain: TERRAIN.GROUND, tileLight: 0.8, clock: night })).toBe(1);
        expect(vehicleSpeedMultiplier({ entity: tank, terrain: TERRAIN.GROUND, tileLight: 0.15, clock: day })).toBe(1);
        expect(vehicleSpeedMultiplier({ entity: rifle, terrain: TERRAIN.GROUND, tileLight: 0.15, clock: night })).toBe(1);
    });

    test("unlit ground vehicles at night are spotted only from close by unless firing or lit", () => {
        const tileMap = new TileMap({ width: 40, height: 30, tileSize: T });
        const world = new World();
        const match = { timeOfDay: "cycle", timeOffsetSteps: timing.midnightStep };
        const dayNight = new DayNightSystem(world, { match, tileMap, moon: 0 });
        world.addSystem(dayNight);

        makeEntity(world, { x: 10.5 * T, y: 10.5 * T, unitType: "scout", faction: "factionA", sight: 10, movementClass: "infantry" });
        const enemyTank = makeEntity(world, { x: 15.5 * T, y: 10.5 * T, unitType: "main-tank", faction: "factionB", movementClass: "tracked", rangeTiles: 5 }); // 5 tiles away

        dayNight.refreshNow();
        // Inside reduced sight radius (6 tiles), yet beyond shaded-lamp spot range (3 tiles moonless).
        expect(dayNight.visibilityGrid.isTileVisible("factionA", 15, 10)).toBe(true);
        expect(dayNight.canSeeEntity("factionA", enemyTank)).toBe(false);

        // Under clear moon spot range widens to 4 tiles; moving to 4 tiles makes it visible.
        enemyTank.getComponent(TransformComponent).x = 14.5 * T;
        dayNight.setMoon(1);
        expect(dayNight.canSeeEntity("factionA", enemyTank)).toBe(true);

        // Moonless again at 4 tiles: hidden until it fires.
        dayNight.setMoon(0);
        expect(dayNight.canSeeEntity("factionA", enemyTank)).toBe(false);
        enemyTank.getComponent(CombatComponent).lastAttackTime = 1000;
        world.simTimeMs = 1500;
        expect(dayNight.canSeeEntity("factionA", enemyTank)).toBe(true);

        // After muzzle flash fades (2s), hidden again at 4 tiles.
        world.simTimeMs = 4000;
        expect(dayNight.canSeeEntity("factionA", enemyTank)).toBe(false);

        // Move close (3 tiles) -> visible even without firing.
        enemyTank.getComponent(TransformComponent).x = 13.5 * T;
        expect(dayNight.canSeeEntity("factionA", enemyTank)).toBe(true);
        world.destroy();
    });
});

describe("night readability contrast and 200-unit night performance (M16)", () => {
    const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);

    test("team colours keep strong contrast against ground at noon, dusk, and midnight", () => {
        const phases = [
            getDayNightClock(timing.noonStep),
            getDayNightClock(timing.duskStep),
            getDayNightClock(timing.midnightStep, { moon: 0 }),
            getDayNightClock(timing.midnightStep, { moon: 1 })
        ];

        for (const clock of phases) {
            const gTint = terrainTintAt(clock);
            const eTint = entityTintAt(clock, clock.ambientLight);
            const ground = hexCss(multiplyTint(toPixi(BIOME_COLORS.temperate.ground).color, gTint));
            for (const team of TEAM_COLORS) {
                const dayRatio = contrast(team.lit, BIOME_COLORS.temperate.ground);
                const phaseRatio = contrast(hexCss(multiplyTint(toPixi(team.lit).color, eTint)), ground);
                expect(phaseRatio).toBeGreaterThanOrEqual(dayRatio * 0.9);
            }
        }

        // Health bar colours are never dimmed and stay readable over their track.
        expect(contrast(STATUS_COLORS["status-hp-high"], STATUS_COLORS["status-hp-track"])).toBeGreaterThan(4.5);
        expect(contrast(STATUS_COLORS["status-hp-mid"], STATUS_COLORS["status-hp-track"])).toBeGreaterThan(4.5);
        expect(contrast(STATUS_COLORS["status-hp-low"], STATUS_COLORS["status-hp-track"])).toBeGreaterThan(3.5);
    });

    test("200 units and 12 buildings at midnight stay well inside the 60 FPS sim budget", () => {
        const tileMap = new TileMap({ width: 256, height: 256, tileSize: T });
        const world = new World();
        const match = { timeOfDay: "cycle", timeOffsetSteps: timing.midnightStep };
        const dayNight = new DayNightSystem(world, { match, tileMap, moon: 0 });
        world.addSystem(dayNight);

        for (let i = 0; i < 12; i++) {
            makeEntity(world, {
                x: (20 + (i % 6) * 20) * T,
                y: (20 + Math.floor(i / 6) * 30) * T,
                buildingType: i === 0 ? "searchlight-tower" : "barracks",
                faction: i % 2 === 0 ? "factionA" : "factionB",
                footprintTiles: [2, 2],
                powered: true
            });
        }
        for (let i = 0; i < 200; i++) {
            makeEntity(world, {
                x: (40 + (i % 20) * 4) * T,
                y: (40 + Math.floor(i / 20) * 4) * T,
                unitType: i % 3 === 0 ? "rifle" : "main-tank",
                faction: i % 2 === 0 ? "factionA" : "factionB",
                movementClass: i % 3 === 0 ? "infantry" : "tracked",
                sight: 5
            });
        }
        dayNight.refreshNow();

        const start = process.hrtime.bigint();
        for (let t = 0; t < 60; t++) {
            world.update(1 / 15);
        }
        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        const avgTickMs = elapsedMs / 60;
        expect(avgTickMs).toBeLessThan(8);
        world.destroy();
    });
});
