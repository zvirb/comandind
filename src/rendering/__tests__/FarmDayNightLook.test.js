/**
 * Unit & integration tests for RA13 day and night farms:
 * - Connected neighbor-aware field masks (`computeFieldTileMask`)
 * - Day/dusk/night shading & shadow fading (`farmSunShadowAlpha`, `farmGroundTintAt`, `farmPropTintAt`, `gateLanternAlpha`)
 * - Deterministic pasture prop selection avoiding the open gate tile (`pickPastureProps`)
 * - `FarmLookSystem` updating field/pasture/fence/trough/lantern/fallen-animal lighting
 * - `NightLookSystem` matching and tinting `AnimalComponent` herds and projecting warm farmstead glow
 * - `BuildingLookSystem` running `"active"` on working farms by day and calm `"idle"` at night
 */

import * as PIXI from "pixi.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { AnimalComponent, FarmComponent } from "../../ecs/ResourceComponents.js";
import { World } from "../../ecs/World.js";
import { getDayNightClock } from "../../game/dayNight.js";
import { BuildingLookSystem } from "../BuildingLookSystem.js";
import { FarmLookSystem } from "../FarmLookSystem.js";
import { NightLookSystem } from "../NightLookSystem.js";
import {
    computeFieldTileMask,
    farmGroundTintAt,
    farmPropTintAt,
    farmSunShadowAlpha,
    gateLanternAlpha,
    pickPastureProps
} from "../farmFieldArt.js";

function makeDayNight(clock, tileLightFn = () => clock.ambientLight) {
    return {
        lighting: { clock, sources: [] },
        getTileLight: tileLightFn
    };
}

describe("farmFieldArt pure helpers (RA13)", () => {
    test("computeFieldTileMask flags interior vs outer exposed edges accurately", () => {
        const w = 10;
        const set = new Set([
            2 * w + 2, 2 * w + 3, 2 * w + 4,
            3 * w + 2, 3 * w + 3, 3 * w + 4,
            4 * w + 2, 4 * w + 3, 4 * w + 4
        ]);
        const center = computeFieldTileMask(set, w, 3 * w + 3);
        expect(center).toEqual({ n: true, s: true, w: true, e: true, nw: true, ne: true, sw: true, se: true });

        const nwCorner = computeFieldTileMask(set, w, 2 * w + 2);
        expect(nwCorner.n).toBe(false);
        expect(nwCorner.w).toBe(false);
        expect(nwCorner.e).toBe(true);
        expect(nwCorner.s).toBe(true);
        expect(nwCorner.se).toBe(true);
    });

    test("day/dusk/night shading, shadows and gate lanterns respond smoothly to sunlight & tileLight", () => {
        const noon = getDayNightClock(0, { mode: "day" });
        const dusk = getDayNightClock(15 * 60 * 15, { mode: "cycle" });
        const night = getDayNightClock(0, { mode: "night" });

        expect(farmSunShadowAlpha(noon)).toBe(1);
        expect(farmSunShadowAlpha(dusk)).toBeGreaterThan(0);
        expect(farmSunShadowAlpha(dusk)).toBeLessThan(1);
        expect(farmSunShadowAlpha(night)).toBe(0);

        expect(gateLanternAlpha(noon)).toBe(0);
        expect(gateLanternAlpha(night)).toBe(1);

        expect(farmGroundTintAt(noon, 1)).toBe(0xffffff);
        expect(farmPropTintAt(noon, 1)).toBe(0xffffff);

        const unlitGround = farmGroundTintAt(night, night.ambientLight);
        const litGround = farmGroundTintAt(night, 0.9);
        expect(unlitGround).not.toBe(0xffffff);
        expect(litGround).not.toBe(unlitGround);
        // Lit tile shifts warmer (higher red channel relative to blue)
        expect(((litGround >> 16) & 255) - (litGround & 255))
            .toBeGreaterThan(((unlitGround >> 16) & 255) - (unlitGround & 255));

        const unlitProp = farmPropTintAt(night, night.ambientLight);
        const litProp = farmPropTintAt(night, 0.9);
        expect((litProp >> 16) & 255).toBeGreaterThan((unlitProp >> 16) & 255);
    });

    test("pickPastureProps chooses deterministic trough, hay rack and Tier 3 bunk avoiding the open gate", () => {
        const w = 20;
        const tiles = [];
        for (let y = 5; y < 10; y++) {
            for (let x = 5; x < 10; x++) tiles.push(y * w + x);
        }
        const gate = { inside: 9 * w + 7, outside: 10 * w + 7 };
        const a = pickPastureProps(tiles, gate, w);
        const b = pickPastureProps(tiles, gate, w);
        expect(a).toEqual(b);
        expect(a.trough).not.toBeNull();
        expect(a.hay).not.toBeNull();
        expect(a.bunk).not.toBeNull();
        expect([a.trough, a.hay, a.bunk]).not.toContain(gate.inside);
        expect(new Set([a.trough, a.hay, a.bunk]).size).toBe(3);
    });
});

describe("FarmLookSystem day/night rendering (RA13)", () => {
    test("updates wheat, soil, pasture, fences, shadows and gate lantern across noon and midnight", () => {
        const world = new World();
        const noon = getDayNightClock(0, { mode: "day" });
        const night = getDayNightClock(0, { mode: "night" });
        const dayNight = makeDayNight(noon, () => 1);
        const w = 16;
        const tiles = [2 * w + 2, 2 * w + 3, 3 * w + 2, 3 * w + 3];
        const penTiles = [4 * w + 2, 4 * w + 3, 5 * w + 2, 5 * w + 3];
        const farms = new Map([[
            1,
            {
                farm: { tier: 3, ripe: 0.9 },
                wheat: tiles,
                pen: { tiles: penTiles, gate: { inside: 5 * w + 2, outside: 6 * w + 2 } }
            }
        ]]);
        const app = { addToLayer: jest.fn() };
        const look = new FarmLookSystem(world, {
            application: app,
            textures: { getFrameTexture: () => PIXI.Texture.WHITE },
            herds: { farms },
            tileMap: { width: w, tileSize: 48 },
            biome: "temperate",
            dayNight
        });

        try {
            look.render(1);
            const bundle = look.fields.get(1);
            expect(bundle).toBeTruthy();
            expect(bundle.soilLayer.furrowSun.alpha).toBe(1);
            expect(bundle.penLayer.shadows.alpha).toBe(1);
            expect(bundle.penLayer.lanternBulb.alpha).toBe(0);
            expect(bundle.wheat[0].sprite.tint).toBe(0xffffff);

            // Switch to unlit midnight
            dayNight.lighting.clock = night;
            dayNight.getTileLight = () => night.ambientLight;
            look.render(1);
            expect(bundle.soilLayer.furrowSun.alpha).toBe(0);
            expect(bundle.penLayer.shadows.alpha).toBe(0);
            expect(bundle.penLayer.lanternBulb.alpha).toBe(1);
            expect(bundle.wheat[0].sprite.tint).not.toBe(0xffffff);
            expect(bundle.penLayer.bed.tint).not.toBe(0xffffff);
            expect(bundle.penLayer.fences.tint).not.toBe(0xffffff);
        } finally {
            look.destroy();
        }
    });
});

describe("NightLookSystem animals & farmstead glow (RA13)", () => {
    test("matches living AnimalComponent herds, tints them at night, and emits warm farmstead glow", () => {
        const world = new World();
        const night = getDayNightClock(0, { mode: "night" });
        const dayNight = makeDayNight(night, () => night.ambientLight);
        const app = { addToLayer: jest.fn() };
        const nightLook = new NightLookSystem(world, {
            application: app,
            dayNight,
            tileSize: 48
        });
        world.addSystem(nightLook);

        try {
            const animal = world.createEntity();
            animal.addComponent(new TransformComponent(120, 120));
            const animalSprite = new SpriteComponent(new PIXI.Sprite(PIXI.Texture.WHITE));
            animal.addComponent(animalSprite);
            animal.addComponent(new AnimalComponent("cow"));
            world.refreshEntity(animal);

            const farm = world.createEntity();
            farm.addComponent(new TransformComponent(240, 240));
            const farmSprite = new SpriteComponent(new PIXI.Sprite(PIXI.Texture.WHITE));
            farm.addComponent(farmSprite);
            const b = new BuildingComponent("farm", "factionA");
            b.constructing = false;
            b.footprintWidth = 144;
            b.footprintHeight = 144;
            farm.addComponent(b);
            farm.addComponent(new FarmComponent(4, 4, 3, 3));
            world.refreshEntity(farm);

            expect(nightLook.matchesEntity(animal)).toBe(true);
            nightLook.render(1);

            expect(animalSprite.tint).not.toBe(0xffffff);
            expect(farmSprite.tint).not.toBe(0xffffff);
            expect(nightLook.used).toBe(1);
            expect(nightLook.sprites[0].tint).toBe(0xffb962);
            expect(nightLook.sprites[0].visible).toBe(true);
        } finally {
            nightLook.destroy();
        }
    });
});

describe("BuildingLookSystem daytime farm rhythm (RA13)", () => {
    test("plays active animation on finished farms by day and settles to idle at night", () => {
        const world = new World();
        const noon = getDayNightClock(0, { mode: "day" });
        const night = getDayNightClock(0, { mode: "night" });
        world.dayNight = makeDayNight(noon, () => 1);

        const look = new BuildingLookSystem(world, {
            application: { addToLayer: jest.fn() },
            textures: null,
            tileSize: 48
        });
        world.addSystem(look);
        const showStage = jest.spyOn(look, "showStage").mockImplementation(() => {});

        const farm = world.createEntity();
        farm.addComponent(new TransformComponent(200, 200));
        farm.addComponent(new SpriteComponent(new PIXI.Sprite(PIXI.Texture.WHITE)));
        const b = new BuildingComponent("farm", "factionA");
        b.constructing = false;
        b.powered = true;
        b.footprintWidth = 144;
        b.footprintHeight = 144;
        farm.addComponent(b);
        farm.addComponent(new FarmComponent(3, 3, 3, 3));
        world.refreshEntity(farm);

        look.render(1);
        expect(showStage.mock.calls[0][3].working).toBe(true);

        showStage.mockClear();
        world.dayNight.lighting.clock = night;
        look.render(1);
        expect(showStage.mock.calls[0][3].working).toBe(false);
    });
});
