/**
 * Unit tests for M72 NightLookSystem elevation features:
 * - Ray-clipped headlamp & searchlight cones (`computeClippedConeReachTiles`)
 * - Graceful lightmap rendering and cleanup with mocked PIXI/canvas environments
 */

import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { TileMap } from "../../map/TileMap.js";
import { buildLightState, getDayNightClock } from "../../game/dayNight.js";
import { NightLookSystem, computeClippedConeReachTiles, resolveSourceLampGeometry } from "../NightLookSystem.js";

const T = 48;

describe("computeClippedConeReachTiles (M72)", () => {
    test("returns full beam length over flat or lower terrain and clips sharply at cliff walls", () => {
        const map = new TileMap({ width: 24, height: 12, tileSize: T });
        const heights = new Int8Array(24 * 12);
        // Cliff wall at x >= 10 rising to +2
        for (let y = 0; y < 12; y++) {
            for (let x = 10; x < 24; x++) heights[y * 24 + x] = 2;
        }
        map.terrainHeight = heights;
        map.getHeight = (tx, ty) => (tx >= 0 && ty >= 0 && tx < 24 && ty < 12 ? heights[ty * 24 + tx] : 0);

        // Low-ground tank at x=6.5 aiming east (+X) toward +2 cliff at x=10 (3.5 tiles away)
        const clipped = computeClippedConeReachTiles(map, 6.5 * T, 5.5 * T, 0, 0, 8, T);
        expect(clipped).toBeLessThan(4);
        expect(clipped).toBeGreaterThanOrEqual(3);

        // Elevated searchlight atop plateau at x=11.5 aiming west (-X) over 0 plain gets full length
        const downhill = computeClippedConeReachTiles(map, 11.5 * T, 5.5 * T, 3, Math.PI, 8, T);
        expect(downhill).toBe(8);

        // Without a tileMap, beam is unclipped
        expect(computeClippedConeReachTiles(null, 6.5 * T, 5.5 * T, 0, 0, 8, T)).toBe(8);
    });
});

describe("NightLookSystem elevation-aware light cones and lifecycle (M72)", () => {
    test("clips searchlight and vehicle headlamp cones and destroys cleanly", () => {
        const map = new TileMap({ width: 24, height: 16, tileSize: T });
        for (let y = 0; y < 16; y++) {
            for (let x = 10; x < 24; x++) map.setElevation(x, y, 2);
        }

        const world = new World();
        const tank = world.createEntity();
        tank.addComponent(new TransformComponent(7.5 * T, 8.5 * T));
        tank.addComponent(new UnitComponent("main-tank", "factionA", 100));
        const mv = new MovementComponent();
        mv.movementClass = "tracked";
        mv.navWidth = 1;
        tank.addComponent(mv);
        const sp = new SpriteComponent(PIXI.Texture.WHITE);
        sp.heading = 0;
        tank.addComponent(sp);
        world.refreshEntity(tank);

        const tower = world.createEntity();
        tower.addComponent(new TransformComponent(7.5 * T, 4.5 * T));
        const b = new BuildingComponent("searchlight-tower", "factionA", 200);
        b.powered = true;
        tower.addComponent(b);
        tower.addComponent(new SpriteComponent(PIXI.Texture.WHITE));
        world.refreshEntity(tower);

        const clock = getDayNightClock(0, { mode: "night", moon: 0 });
        const lighting = buildLightState({
            step: 0,
            mode: "night",
            moon: 0,
            width: map.width,
            height: map.height,
            tileSize: T,
            entities: world.entities,
            tileMap: map
        });
        const dayNight = {
            tileMap: map,
            lighting,
            lastLightSig: "test-sig",
            getTileLight: () => clock.ambientLight
        };

        const look = new NightLookSystem(world, {
            application: { addToLayer: jest.fn() },
            dayNight,
            tileSize: T,
            reducedMotion: true
        });
        world.addSystem(look);
        look.render(1);

        // At least one cone sprite (the tank headlamp aiming east at the +2 cliff at x=10) is clipped below 3 tiles.
        const tankHeadlamp = look.sprites.find((s) => s.visible && s.texture === look.coneTexture && Math.abs(s.rotation) < 0.01);
        expect(tankHeadlamp).toBeDefined();
        expect(tankHeadlamp.width / T).toBeLessThan(3);

        // Searchlight cone originates from the elevated roof lamp lens above the ground anchor.
        const towerSrc = lighting.sources.find((s) => s.entityId === tower.id && s.kind === "searchlight");
        expect(towerSrc.lampDy).toBeLessThan(-40);
        const expectedLampY = towerSrc.y + towerSrc.lampDy;
        const searchCone = look.sprites.find((s) => s.visible && s.texture === look.coneTexture && s !== tankHeadlamp);
        expect(searchCone).toBeDefined();
        expect(searchCone.y).toBeCloseTo(expectedLampY, 2);
        const lampFlare = look.sprites.find((s) => s.visible && s.texture === look.glowTexture && Math.abs(s.y - expectedLampY) < 0.5);
        expect(lampFlare).toBeDefined();
        expect(lampFlare.y).toBeLessThan(towerSrc.y - 40);

        const geom = resolveSourceLampGeometry(towerSrc, 0, 6 * T, T);
        expect(geom.isElevatedLamp).toBe(true);
        expect(geom.lampY).toBeCloseTo(expectedLampY, 2);
        expect(geom.beamAngle).toBeGreaterThan(0); // slants downward toward the ground target

        // Verify clean daytime hide & destroy without error.
        dayNight.lighting = { ...lighting, clock: getDayNightClock(0, { mode: "day" }) };
        look.render(1);
        look.destroy();
        expect(look.lightMapSprite).toBeNull();
        expect(look.container).toBeNull();
        world.destroy();
    });
});
