/**
 * M20: Wet ground, mud and dry ground.
 *
 * Covers:
 *   1. Five moisture steps and climate starting states (desert dry, temperate normal, winter frozen).
 *   2. Ground beside water is always at least damp.
 *   3. Single weather hook (M15): ~60s rain -> wet, ~180s dry -> normal, sun -> cracked dry; winter stays frozen.
 *   4. Churning: wet plain ground/earth turns to mud; sand/desert and roads never turn muddy.
 *   5. Shipped rules.json soft-ground speed multipliers per movement class (wheels slowest, infantry little, tracked least; roads 1.0).
 *   6. NavMap routes wheeled vehicles around mud when a road/dry detour is faster, and `refreshCosts` does NOT bump `nav.version`.
 *   7. SaveLoad round-trip preserves `wetState` and sparse mud tiles.
 *   8. 500-unit frame budget (< 10 ms/tick average while moving & churning wet soil).
 */

import fs from "fs";
import { World } from "../../ecs/World.js";
import { MovementComponent, TransformComponent } from "../../ecs/Component.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { TERRAIN, TileMap } from "../TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { RoutePlanner } from "../../pathfinding/RoutePlanner.js";
import { createMatchState } from "../../game/matchState.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import {
    MOISTURE_MUD_MIN,
    MOISTURE_NORMAL_DEFAULT,
    WET_STEPS,
    churnGroundAt,
    getSoftGroundSpeedMultiplier,
    getWetStepAt,
    stepWeatherMoisture
} from "../wetGround.js";

const shippedRules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8")).wetGround;

describe("M20: Wet ground, mud and dry ground", () => {
    test("climates start at their expected moisture step and ground beside water is always damp", () => {
        const desert = new TileMap({ width: 16, height: 16, biome: "desert" });
        const temperate = new TileMap({ width: 16, height: 16, biome: "temperate" });
        const winter = new TileMap({ width: 16, height: 16, biome: "winter" });

        expect(desert.getWetStep(5, 5)).toBe(WET_STEPS.CRACKED_DRY);
        expect(temperate.getWetStep(5, 5)).toBe(WET_STEPS.NORMAL);
        expect(winter.getWetStep(5, 5)).toBe(WET_STEPS.NORMAL);
        expect(winter.wetState.frozen).toBe(true);

        temperate.setTerrain(8, 8, TERRAIN.WATER);
        expect(getWetStepAt(temperate, 8, 7)).toBe(WET_STEPS.DAMP);
        expect(getWetStepAt(temperate, 9, 9)).toBe(WET_STEPS.DAMP);
        expect(getWetStepAt(temperate, 2, 2)).toBe(WET_STEPS.NORMAL);
    });

    test("single weather hook wets in ~60s, dries to normal in ~180s, then cracks dry under sun; winter never muddies", () => {
        const map = new TileMap({ width: 12, height: 12, biome: "temperate" });
        const world = new World();
        const groundSys = new GroundSystem(world, map.ground, { tileMap: map, rules: shippedRules });
        world.addSystem(groundSys);

        // ~60s of rain turns normal ground wet (never mud alone)
        groundSys.applyRain(1, 60);
        expect(map.getWetStep(4, 4)).toBe(WET_STEPS.WET);
        groundSys.applyRain(1, 120);
        expect(map.getWetStep(4, 4)).toBe(WET_STEPS.WET);

        // ~180s of dry weather dries ambient back to normal (allow small margin from rain cap)
        groundSys.applyRain(0, 230);
        expect(map.wetState.ambient).toBeCloseTo(MOISTURE_NORMAL_DEFAULT, 0);
        expect(map.getWetStep(4, 4)).toBe(WET_STEPS.NORMAL);

        // Continued dry sun cracks the ground dry
        groundSys.applyRain(0, 250);
        expect(map.getWetStep(4, 4)).toBe(WET_STEPS.CRACKED_DRY);

        // Winter frozen ground never turns muddy even under heavy rain + traffic
        const winter = new TileMap({ width: 12, height: 12, biome: "winter" });
        stepWeatherMoisture(winter, 2, 120, shippedRules);
        expect(winter.wetState.frozen).toBe(true);
        expect(churnGroundAt(winter, 4, 4, "tracked", 5, shippedRules)).toBe(false);
        expect(winter.getWetStep(4, 4)).toBe(WET_STEPS.NORMAL);
    });

    test("wet plain ground and earth churn into mud; sand, desert, and roads never become muddy", () => {
        const map = new TileMap({ width: 12, height: 12, biome: "temperate" });
        map.setTerrain(2, 2, TERRAIN.GROUND);
        map.setTerrain(3, 2, TERRAIN.EARTH);
        map.setTerrain(4, 2, TERRAIN.ROAD);
        map.setTerrain(5, 2, TERRAIN.SHORE);

        // Dry ground does not churn to mud
        expect(churnGroundAt(map, 2, 2, "wheeled", 2, shippedRules)).toBe(false);
        expect(map.getWetStep(2, 2)).toBe(WET_STEPS.NORMAL);

        // Wet the map via weather
        stepWeatherMoisture(map, 1, 60, shippedRules);
        expect(map.getWetStep(2, 2)).toBe(WET_STEPS.WET);
        expect(map.getWetStep(4, 2)).toBe(WET_STEPS.WET);

        // Plain ground and earth turn to mud under moving vehicles
        expect(churnGroundAt(map, 2, 2, "wheeled", 2, shippedRules)).toBe(true);
        expect(map.getWetStep(2, 2)).toBe(WET_STEPS.MUD);
        expect(churnGroundAt(map, 3, 2, "tracked", 2, shippedRules)).toBe(true);
        expect(map.getWetStep(3, 2)).toBe(WET_STEPS.MUD);

        // Roads & sandy shore never turn to mud
        expect(churnGroundAt(map, 4, 2, "tracked", 5, shippedRules)).toBe(false);
        expect(map.getWetStep(4, 2)).toBe(WET_STEPS.WET);
        expect(churnGroundAt(map, 5, 2, "tracked", 5, shippedRules)).toBe(false);
        expect(map.getWetStep(5, 2)).toBe(WET_STEPS.WET);

        // Desert sand soaks up water and gets wet, never mud
        const desert = new TileMap({ width: 12, height: 12, biome: "desert" });
        stepWeatherMoisture(desert, 1, 200, shippedRules);
        expect(desert.getWetStep(4, 4)).toBe(WET_STEPS.WET);
        expect(churnGroundAt(desert, 4, 4, "tracked", 5, shippedRules)).toBe(false);
        expect(desert.getWetStep(4, 4)).toBe(WET_STEPS.WET);
    });

    test("shipped rules.json slows wheeled most in mud, infantry a little, tracked least, and keeps roads full speed", () => {
        const map = new TileMap({ width: 10, height: 10, biome: "temperate" });
        map.ground.setWet(4, 4, 230);
        map.setTerrain(5, 4, TERRAIN.ROAD);
        map.wetState.ambient = 185;

        const wheeled = getSoftGroundSpeedMultiplier(map, 4, 4, "wheeled", shippedRules);
        const infantry = getSoftGroundSpeedMultiplier(map, 4, 4, "infantry", shippedRules);
        const tracked = getSoftGroundSpeedMultiplier(map, 4, 4, "tracked", shippedRules);
        const road = getSoftGroundSpeedMultiplier(map, 5, 4, "wheeled", shippedRules);
        const air = getSoftGroundSpeedMultiplier(map, 4, 4, "air", shippedRules);

        expect(wheeled).toBeLessThan(infantry);
        expect(infantry).toBeLessThan(tracked);
        expect(road).toBe(1);
        expect(air).toBe(1);
    });

    test("NavMap routes wheeled vehicle around mud without bumping nav.version", () => {
        const map = new TileMap({ width: 32, height: 16, biome: "temperate", defaultTerrain: TERRAIN.GROUND });
        // Lay a mud wall across the direct straight line y=8, with a small dry road bypass at y=4
        for (let y = 6; y <= 10; y++) {
            for (let x = 12; x <= 18; x++) {
                map.ground.setWet(x, y, 240);
            }
        }
        for (let x = 8; x <= 22; x++) {
            map.setTerrain(x, 4, TERRAIN.ROAD);
        }

        const nav = new NavMap(map);
        const versionBefore = nav.version;
        nav.refreshCosts(12, 6, 18, 10);
        expect(nav.version).toBe(versionBefore);

        const planner = new RoutePlanner(nav);
        const ts = map.tileSize;
        let found = null;
        planner.request({
            movementClass: "wheeled",
            width: 1,
            goalX: 22 * ts + ts / 2,
            goalY: 8 * ts + ts / 2,
            units: [{
                x: 8 * ts + ts / 2,
                y: 8 * ts + ts / 2,
                slotX: 22 * ts + ts / 2,
                slotY: 8 * ts + ts / 2,
                onRoute: (pts) => { found = pts; }
            }]
        });
        while (planner.busy) planner.update(16000);
        expect(found && found.length).toBeGreaterThan(0);

        // Route must detour north of the heavy mud block (y <= 5) rather than ploughing through y=8 mud
        const minY = Math.min(...found.map((p) => p.y / ts));
        expect(minY).toBeLessThanOrEqual(5.5);
    });

    test("SaveLoad round-trip preserves wetState and sparse mud tiles", () => {
        const map = new TileMap({ width: 16, height: 16, biome: "temperate" });
        map.wetState.ambient = 182;
        map.ground.setWet(7, 8, MOISTURE_MUD_MIN + 25);

        const world = new World();
        const match = createMatchState();
        const json = serializeMatch({ world, match, tileMap: map });
        const restored = deserializeMatch(json, { world: new World() });

        expect(restored.tileMap.wetState.ambient).toBeCloseTo(182, 4);
        expect(restored.tileMap.wetState.frozen).toBe(false);
        expect(restored.tileMap.getWetStep(7, 8)).toBe(WET_STEPS.MUD);
        expect(restored.tileMap.ground.getWet(7, 8)).toBe(MOISTURE_MUD_MIN + 25);
    });

    test("500 moving units churning wet ground stay well inside the 16.6 ms frame budget", () => {
        const map = new TileMap({ width: 64, height: 64, biome: "temperate" });
        map.wetState.ambient = 180;
        const nav = new NavMap(map);
        const world = new World();
        const groundSys = new GroundSystem(world, map.ground, { tileMap: map, nav, rules: shippedRules });
        world.addSystem(groundSys);

        for (let i = 0; i < 500; i++) {
            const e = world.createEntity();
            const tx = 2 + (i % 60);
            const ty = 2 + Math.floor(i / 60);
            e.addComponent(new TransformComponent(tx * 48 + 24, ty * 48 + 24));
            const m = new MovementComponent();
            m.movementClass = i % 3 === 0 ? "wheeled" : i % 3 === 1 ? "tracked" : "infantry";
            m.isMoving = true;
            e.addComponent(m);
            world.refreshEntity(e);
        }

        const t0 = performance.now();
        for (let tick = 0; tick < 30; tick++) {
            groundSys.update(1 / 15);
        }
        const avgMs = (performance.now() - t0) / 30;
        expect(avgMs).toBeLessThan(10);
    });
});
