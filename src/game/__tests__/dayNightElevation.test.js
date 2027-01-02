/**
 * @jest-environment node
 *
 * Deterministic unit & integration tests for M72:
 * Elevation-aware night light and vision: downhill reach, valley containment,
 * uphill attenuation, ridge shadows, aerial vs ground beacon spotting, and
 * save/load invariance.
 */

import { World } from "../../ecs/World.js";
import {
    BuildingComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { DayNightSystem } from "../../ecs/DayNightSystem.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";
import {
    DAY_NIGHT_DEFAULTS,
    LIGHT_KIND_IDS,
    buildLightState,
    canObserverSpotBeacon,
    collectLightSources,
    computeSourceLightAtTile,
    effectiveSightOf,
    getRoundSteps,
    getTileLight,
    isBlockingLightCliffStep,
    litViewRangeOf,
    terrainHeightLevelAt
} from "../dayNight.js";

const T = 48;

function makeEntity(world, {
    x = 0,
    y = 0,
    faction = "factionA",
    unitType = null,
    buildingType = null,
    sight = 6,
    movementClass = "tracked",
    powered = true,
    lightsOn = true,
    footprintTiles = [1, 1]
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
        b.sight = sight;
        entity.addComponent(b);
    }
    return world.refreshEntity(entity);
}

describe("terrainHeightLevelAt and M51 / strip-mine compatibility (M72)", () => {
    test("prefers M51 signed terrainHeight / getHeight (-3..+6) when present", () => {
        const map = new TileMap({ width: 16, height: 16, tileSize: T });
        const heights = new Int8Array(16 * 16);
        heights[5 * 16 + 4] = -3;
        heights[5 * 16 + 5] = -1;
        heights[5 * 16 + 6] = 0;
        heights[5 * 16 + 7] = 4;
        heights[5 * 16 + 8] = 6;
        map.terrainHeight.set(heights);
        // TERRAIN.CLIFF always enforces at least level 1.
        map.setTerrain(9, 5, TERRAIN.CLIFF);

        expect(terrainHeightLevelAt(map, 4, 5)).toBe(-3);
        expect(terrainHeightLevelAt(map, 5, 5)).toBe(-1);
        expect(terrainHeightLevelAt(map, 6, 5)).toBe(0);
        expect(terrainHeightLevelAt(map, 7, 5)).toBe(4);
        expect(terrainHeightLevelAt(map, 8, 5)).toBe(6);
        expect(terrainHeightLevelAt(map, 9, 5)).toBe(1);
        expect(terrainHeightLevelAt(map, -1, 0)).toBe(0);
    });

    test("falls back to effectiveCliffElevation and strip-mine pit/ramp depths pre-M51", () => {
        // Legacy grids only had unsigned elevation and separate pit metadata.
        const map = {
            width: 24, height: 24, tileSize: T,
            elevation: new Uint8Array(24 * 24),
            terrain: new Uint8Array(24 * 24).fill(TERRAIN.GROUND)
        };
        map.elevation[2 * map.width + 2] = 2;
        map.terrain[2 * map.width + 3] = TERRAIN.CLIFF;
        map.stripMines = [{
            id: "pit-1",
            pitTiles: [
                { x: 10, y: 10, depth: 2 },
                { x: 11, y: 10, depth: 1 },
                { x: 12, y: 10, depth: 2 }
            ],
            rampTiles: [
                { x: 12, y: 10, stage: 2 },
                { x: 13, y: 10, stage: 1 },
                { x: 14, y: 10, stage: 0 }
            ]
        }];

        expect(terrainHeightLevelAt(map, 2, 2)).toBe(2);
        expect(terrainHeightLevelAt(map, 3, 2)).toBe(1);
        expect(terrainHeightLevelAt(map, 10, 10)).toBe(-2);
        expect(terrainHeightLevelAt(map, 11, 10)).toBe(-1);
        expect(terrainHeightLevelAt(map, 12, 10)).toBe(-2);
        expect(terrainHeightLevelAt(map, 13, 10)).toBe(-1);
        expect(terrainHeightLevelAt(map, 14, 10)).toBe(0);
    });

    test("coastal grids keep signed heights and light uses the stamped pit and ramp", () => {
        const terrainHeight = new Int8Array(24 * 24);
        terrainHeight[2 * 24 + 2] = 3;
        const map = TileMap.fromTileGrid({
            width: 24, height: 24, tileSize: T, acrossWaterKind: "two-shores",
            tiles: new Uint8Array(24 * 24).fill(TERRAIN.GROUND),
            terrainHeight,
            stripMines: [{
                pitTiles: [{ x: 10, y: 10, depth: 2 }],
                rampDirection: "east",
                rampTiles: [12, 13, 14].map(x => ({ x, y: 10 }))
            }]
        });
        expect(map.acrossWaterKind).toBe("two-shores");
        expect(terrainHeightLevelAt(map, 2, 2)).toBe(3);
        expect([10, 12, 13, 14].map(x => terrainHeightLevelAt(map, x, 10))).toEqual([-2, -2, -1, 0]);
        const lamp = { tx: 13, ty: 10, radius: 6, intensity: 1, elevation: -1 };
        expect(computeSourceLightAtTile(lamp, 14, 10, map)).toBeGreaterThan(0);
        expect(computeSourceLightAtTile(lamp, 13, 9, map)).toBe(0);
        map.setHeight(10, 10, 0);
        expect(terrainHeightLevelAt(map, 10, 10)).toBe(0);
    });
});

describe("elevation-aware light propagation (M72)", () => {
    const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);

    test("elevated plateau base and watchtower project light and night sight farther downhill", () => {
        const map = new TileMap({ width: 48, height: 32, tileSize: T });
        // Flat plain at 0 everywhere; elevated +2 plateau at x <= 14.
        for (let y = 0; y < 32; y++) {
            for (let x = 0; x <= 14; x++) {
                map.setElevation(x, y, 2);
            }
        }

        const world = new World();
        // Guard tower on +2 plateau edge (elevation 2 + mount 1 = 3).
        const tower = makeEntity(world, {
            x: 13.5 * T,
            y: 16.5 * T,
            buildingType: "guard-tower",
            faction: "factionA",
            sight: 6,
            powered: true
        });
        // Control guard tower on flat 0 plain far to the south/east (same sight/radius).
        const flatTower = makeEntity(world, {
            x: 24.5 * T,
            y: 26.5 * T,
            buildingType: "guard-tower",
            faction: "factionA",
            sight: 6,
            powered: true
        });

        const lighting = buildLightState({
            step: timing.midnightStep,
            moon: 0,
            width: map.width,
            height: map.height,
            tileSize: T,
            entities: world.entities,
            tileMap: map
        });

        const sources = collectLightSources(world.entities, { tileSize: T, tileMap: map });
        const hiSrc = sources.find((s) => s.entityId === tower.id);
        const flatSrc = sources.find((s) => s.entityId === flatTower.id);
        expect(hiSrc.terrainLevel).toBe(2);
        expect(hiSrc.mountLevels).toBe(1);
        expect(hiSrc.elevation).toBe(3);
        expect(flatSrc.elevation).toBe(1);

        // Flat ground searchlight (r=9) drops to ambient past 9 tiles; from +3 down to 0 gets +4.5 tiles reach (13.5 tiles).
        expect(getTileLight(lighting, 13 + 12, 16)).toBeGreaterThan(lighting.clock.ambientLight);
        expect(getTileLight(lighting, 13 + 12, 16)).toBeGreaterThan(0.5);
        expect(lighting.lightKindBytes[16 * map.width + (13 + 12)]).toBe(LIGHT_KIND_IDS.searchlight);

        // Flat tower at x=24 does not reach +12 tiles along flat ground.
        expect(getTileLight(lighting, 24 + 12, 26)).toBeCloseTo(lighting.clock.ambientLight, 2);

        // Night sight and lit beacon view range scale up on high ground.
        const hiSight = effectiveSightOf(tower, T, lighting.clock, DAY_NIGHT_DEFAULTS, lighting, map);
        const flatSight = effectiveSightOf(flatTower, T, lighting.clock, DAY_NIGHT_DEFAULTS, lighting, map);
        expect(hiSight).toBeGreaterThan(flatSight);
        expect(litViewRangeOf(tower, T, DAY_NIGHT_DEFAULTS, map)).toBeGreaterThan(litViewRangeOf(flatTower, T, DAY_NIGHT_DEFAULTS, map));
    });

    test("zero light escapes from a -2 pit floor or walled 0 valley onto higher cliff rims", () => {
        const map = new TileMap({ width: 40, height: 40, tileSize: T });
        const heights = new Int8Array(40 * 40);
        // -2 pit cavity at x in [6..12], y in [6..12]
        for (let y = 6; y <= 12; y++) {
            for (let x = 6; x <= 12; x++) {
                heights[y * 40 + x] = -2;
            }
        }
        // Walled 0 valley at x in [24..30], y in [24..30] surrounded by +2 plateau rim
        for (let y = 20; y <= 34; y++) {
            for (let x = 20; x <= 34; x++) {
                const inside = x >= 24 && x <= 30 && y >= 24 && y <= 30;
                heights[y * 40 + x] = inside ? 0 : 2;
            }
        }
        map.terrainHeight.set(heights);

        const world = new World();
        // Lit barracks inside -2 pit floor
        makeEntity(world, { x: 9.5 * T, y: 9.5 * T, buildingType: "barracks", faction: "factionB", footprintTiles: [2, 2], powered: true });
        // Lit barracks inside walled 0 valley
        makeEntity(world, { x: 27.5 * T, y: 27.5 * T, buildingType: "barracks", faction: "factionB", footprintTiles: [2, 2], powered: true });

        const lighting = buildLightState({
            step: timing.midnightStep,
            moon: 0,
            width: 40,
            height: 40,
            tileSize: T,
            entities: world.entities,
            tileMap: map
        });

        // Interior of pit is brightly lit; rim outside pit stays completely dark (ambient only).
        expect(getTileLight(lighting, 9, 9)).toBeGreaterThanOrEqual(0.5);
        expect(getTileLight(lighting, 11, 9)).toBeGreaterThanOrEqual(0.5);
        expect(getTileLight(lighting, 13, 9)).toBeCloseTo(lighting.clock.ambientLight, 2);
        expect(getTileLight(lighting, 5, 9)).toBeCloseTo(lighting.clock.ambientLight, 2);
        expect(getTileLight(lighting, 14, 9)).toBeCloseTo(lighting.clock.ambientLight, 2);

        // Interior of walled valley is brightly lit; surrounding +2 rim stays completely dark.
        expect(getTileLight(lighting, 27, 27)).toBeGreaterThanOrEqual(0.5);
        expect(getTileLight(lighting, 30, 27)).toBeGreaterThanOrEqual(0.5);
        expect(getTileLight(lighting, 31, 27)).toBeCloseTo(lighting.clock.ambientLight, 2);
        expect(getTileLight(lighting, 23, 27)).toBeCloseTo(lighting.clock.ambientLight, 2);
        expect(getTileLight(lighting, 27, 23)).toBeCloseTo(lighting.clock.ambientLight, 2);
    });

    test("passable haul ramps sharply attenuate uphill light (-45%/level, 0 at rise >= 3)", () => {
        const map = new TileMap({ width: 32, height: 12, tileSize: T });
        const heights = new Int8Array(32 * 12);
        // Step up from -2 (x <= 10) -> -1 (x=11..14) -> 0 (x=15..18) -> +1 (x>=19) via ramps
        for (let y = 0; y < 12; y++) {
            for (let x = 0; x < 32; x++) {
                if (x <= 10) heights[y * 32 + x] = -2;
                else if (x <= 14) heights[y * 32 + x] = -1;
                else if (x <= 18) heights[y * 32 + x] = 0;
                else heights[y * 32 + x] = 1;
            }
        }
        map.terrainHeight.set(heights);
        // Mark row y=6 as a passable ramp lane
        for (let x = 10; x <= 20; x++) map.setFlag(x, 6, TILE_FLAGS.RAMP);

        // Ramp edge is passable for light; non-ramp edge at y=2 is blocked.
        expect(isBlockingLightCliffStep(map, 10, 6, 11, 6)).toBe(false);
        expect(isBlockingLightCliffStep(map, 10, 2, 11, 2)).toBe(true);

        const src = { tx: 10, ty: 6, radius: 10, intensity: 1, elevation: -2 };
        const flatVal = computeSourceLightAtTile(src, 6, 6, map); // delta 0, dist 4
        const up1 = computeSourceLightAtTile(src, 12, 6, map); // delta +1, dist 2 (inside 5.5)
        const up2 = computeSourceLightAtTile(src, 15, 6, map); // delta +2, dist 5 (outside 1.0)
        const up3 = computeSourceLightAtTile(src, 19, 6, map); // delta +3 -> strictly 0

        expect(flatVal).toBeGreaterThan(0.9);
        expect(up1).toBeGreaterThan(0);
        expect(up1).toBeLessThan(flatVal);
        expect(up2).toBe(0);
        expect(up3).toBe(0);

        // Adjacent up-2 ramp tile at dist 1 still stays strictly capped by effR=10*0.1=1.
        const nearUp2 = { tx: 10, ty: 6, radius: 10, intensity: 1, elevation: -2 };
        expect(computeSourceLightAtTile(nearUp2, 11, 6, map)).toBeGreaterThan(0);
    });

    test("intervening +1 ridge casts a dark shadow behind it on 0 ground", () => {
        const map = new TileMap({ width: 32, height: 16, tileSize: T });
        // Solid +1 ridge at x=12 across y=3..12
        for (let y = 3; y <= 12; y++) map.setElevation(12, y, 1);

        const src = { tx: 9, ty: 8, radius: 9, intensity: 1, elevation: 0 };
        expect(computeSourceLightAtTile(src, 11, 8, map)).toBeGreaterThan(0.5);
        expect(computeSourceLightAtTile(src, 12, 8, map)).toBe(0);
        expect(computeSourceLightAtTile(src, 14, 8, map)).toBe(0); // shadowed behind ridge
        expect(computeSourceLightAtTile(src, 9, 13, map)).toBeGreaterThan(0.5); // unoccluded south
    });
});

describe("valley beacon concealment, aerial spotting, and save/load invariance (M72)", () => {
    const timing = getRoundSteps(DAY_NIGHT_DEFAULTS, 15);

    test("a stationary light and its spotted tiles follow changes to a nearby ridge", () => {
        const map = new TileMap({ width: 48, height: 48, tileSize: T });
        map.setHeight(1, 1, 1); // Keep the map non-flat through all three updates.
        const world = new World();
        const night = new DayNightSystem(world, { match: { timeOfDay: "night" }, tileMap: map, moon: 0 });
        world.addSystem(night);
        makeEntity(world, { x: 12.5 * T, y: 12.5 * T, buildingType: "barracks", faction: "factionB" });
        makeEntity(world, { x: 32.5 * T, y: 12.5 * T, unitType: "fighter", movementClass: "air" });
        for (const height of [0, 1, 0]) {
            map.setHeight(13, 12, height);
            night.update(0);
            expect(night.isTileLit(14, 12)).toBe(height === 0);
            expect(night.visibilityGrid.isTileVisible("factionA", 14, 12)).toBe(height === 0);
        }
        world.destroy();
    });

    test("valley/pit beacons stay concealed from distant ground enemies while aircraft reveal only lit tiles", () => {
        const map = new TileMap({ width: 48, height: 32, tileSize: T });
        const heights = new Int8Array(48 * 32);
        // -2 pit at x in [20..26], y in [12..18]
        for (let y = 12; y <= 18; y++) {
            for (let x = 20; x <= 26; x++) {
                heights[y * 48 + x] = -2;
            }
        }
        // High plateau +2 rim directly north/south/east/west around the pit
        for (let y = 10; y <= 20; y++) {
            for (let x = 18; x <= 28; x++) {
                const inside = x >= 20 && x <= 26 && y >= 12 && y <= 18;
                if (!inside) heights[y * 48 + x] = 2;
            }
        }
        map.terrainHeight.set(heights);

        const world = new World();
        const match = { timeOfDay: "cycle", timeOffsetSteps: timing.midnightStep };
        const dayNight = new DayNightSystem(world, { match, tileMap: map, moon: 0 });
        world.addSystem(dayNight);

        // Enemy lit base inside the -2 pit + dark enemy soldier on the +2 rim above it.
        const pitBase = makeEntity(world, {
            x: 23.5 * T,
            y: 15.5 * T,
            buildingType: "barracks",
            faction: "factionB",
            footprintTiles: [2, 2],
            powered: true
        });
        const rimGuard = makeEntity(world, {
            x: 19.5 * T,
            y: 15.5 * T,
            unitType: "rifle",
            faction: "factionB",
            movementClass: "infantry"
        });
        // Ground scout 15 tiles west on flat 0 ground (within flat litViewRange, but blocked by +2 rim).
        makeEntity(world, {
            x: 8.5 * T,
            y: 15.5 * T,
            unitType: "scout",
            faction: "factionA",
            sight: 6,
            movementClass: "infantry"
        });

        dayNight.refreshNow();
        expect(dayNight.canSeeEntity("factionA", pitBase)).toBe(false);
        expect(dayNight.visibilityGrid.isTileVisible("factionA", 23, 15)).toBe(false);
        expect(dayNight.canSeeEntity("factionA", rimGuard)).toBe(false);

        // Add an aircraft well outside its direct sight (20 tiles away) -> spots the valley pit light from above!
        const plane = makeEntity(world, {
            x: 42.5 * T,
            y: 15.5 * T,
            unitType: "fighter",
            faction: "factionA",
            sight: 6,
            movementClass: "air"
        });
        dayNight.refreshNow();
        expect(canObserverSpotBeacon({ tx: 42, ty: 15, isAir: true, elevation: 0, litRange: 28 }, { tx: 23, ty: 15, radius: 4, elevation: -2 }, map)).toBe(true);
        expect(dayNight.canSeeEntity("factionA", pitBase)).toBe(true);
        expect(dayNight.visibilityGrid.isTileVisible("factionA", 23, 15)).toBe(true);
        // Dark plateau rim above the pit stays hidden (no aerial circle leak)!
        expect(dayNight.visibilityGrid.isTileVisible("factionA", 19, 15)).toBe(false);
        expect(dayNight.canSeeEntity("factionA", rimGuard)).toBe(false);

        // Save/load VisibilityGrid invariance & clean removal with zero refCount drift.
        const saved = VisibilityGrid.deserialize(dayNight.visibilityGrid.serialize());
        expect(saved.isTileVisible("factionA", 23, 15)).toBe(true);
        expect(saved.isTileVisible("factionA", 19, 15)).toBe(false);

        world.removeEntity(plane);
        world.cleanupEntities();
        dayNight.refreshNow();
        expect(dayNight.canSeeEntity("factionA", pitBase)).toBe(false);

        const virtualIds = Array.from(dayNight.visibilityGrid.sources.keys());
        for (const id of virtualIds) dayNight.visibilityGrid.removeSource(id);
        expect(dayNight.visibilityGrid.getPlayerLayer("factionA").refCounts.every((c) => c === 0)).toBe(true);
        world.destroy();
    });

    test("watchtowers and searchlight towers emit light from their roof lamp lens above the ground anchor", () => {
        const world = new World();
        const guard = makeEntity(world, { x: 10.5 * T, y: 10.5 * T, buildingType: "guard-tower", faction: "factionA", powered: true });
        const searchlight = makeEntity(world, { x: 14.5 * T, y: 10.5 * T, buildingType: "searchlight-tower", faction: "factionA", powered: true });
        const scaffold = makeEntity(world, { x: 18.5 * T, y: 10.5 * T, buildingType: "scaffold-guard-tower", faction: "factionB", powered: false });
        const alpine = makeEntity(world, { x: 22.5 * T, y: 10.5 * T, buildingType: "alpine-guard-tower", faction: "factionC", powered: true });
        const barracks = makeEntity(world, { x: 26.5 * T, y: 10.5 * T, buildingType: "barracks", faction: "factionA", powered: true });
        const burningTower = makeEntity(world, { x: 30.5 * T, y: 10.5 * T, buildingType: "guard-tower", faction: "factionA", powered: true });
        burningTower.getComponent(BuildingComponent).burning = true;

        const sources = collectLightSources(world.entities, { tileSize: T });
        const byIdAndKind = (e, kind) => sources.find((s) => s.entityId === e.id && s.kind === kind);

        expect(byIdAndKind(guard, "searchlight").lampDy).toBeLessThan(-60);
        expect(byIdAndKind(searchlight, "searchlight").lampDy).toBeLessThan(-40);
        expect(byIdAndKind(scaffold, "flare").lampDy).toBeLessThan(-60);
        expect(byIdAndKind(alpine, "searchlight").lampDy).toBeLessThan(-70);
        expect(byIdAndKind(barracks, "base").lampDy).toBe(0);
        expect(byIdAndKind(burningTower, "fire").lampDy).toBe(0);
        expect(byIdAndKind(burningTower, "searchlight").lampDy).toBeLessThan(-60);
    });
});
