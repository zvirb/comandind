/** @jest-environment jsdom */
import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { AtlasSprite } from "../AtlasSprite.js";
import { CivilianLookSystem, resolveTownVehicleSpriteId, resolveTownspersonSpriteId } from "../CivilianLookSystem.js";
import { STANDING_LAYER } from "../StandingLayerSystem.js";
import { Camera } from "../../core/Camera.js";
import { initTownResidents, stepTownspeople } from "../../game/townspeople.js";
import { initTownTraffic, stepTownTraffic } from "../../game/townTraffic.js";

function makeFakeAtlasSpriteDef(animNames = ["walk", "idle-watch"]) {
    const animations = {};
    let frameIdx = 0;
    const texMap = new Map();
    for (const name of animNames) {
        const frames = Array.from({ length: 8 }, () => {
            const idx = frameIdx++;
            texMap.set(idx, PIXI.Texture.EMPTY);
            return [idx];
        });
        animations[name] = { frames, fps: 4, loop: true };
    }
    return {
        def: { size: [48, 48], anchor: [0.5, 0.72], facings: 8, animations },
        texMap
    };
}

function makeFakeTextures(availableIds) {
    const available = new Set(availableIds);
    return {
        getSpriteConfig: (id) => (available.has(id) ? { facings: 8 } : null),
        createAnimatedSprite: (id, animation = "idle") => {
            if (!available.has(id)) return null;
            const anims = id.includes("veh")
                ? ["parked", "driving", "crashed", "burnt"]
                : id === "n-civilian"
                    ? ["idle", "move", "flee", "death"]
                    : ["walk", "idle-watch", "idle-brow", "idle-basket", "idle-talk", "idle-stick", "idle-specs"];
            const { def, texMap } = makeFakeAtlasSpriteDef(anims);
            return new AtlasSprite(def, texMap, { animation });
        }
    };
}

describe("CivilianLookSystem", () => {
    test("maps vehicle and townsperson IDs to real packed sprites with fallbacks", () => {
        const textures = makeFakeTextures([
            "n-town-veh-car-1",
            "n-town-veh-car-2",
            "n-town-veh-car-3",
            "n-town-veh-car-4",
            "n-town-veh-delivery-van",
            "n-town-veh-farm-truck",
            "n-town-veh-bus",
            "n-civ-baker-temperate",
            "n-civilian"
        ]);
        expect(resolveTownVehicleSpriteId({ id: "t1-veh-1", kind: "car", spriteId: "n-town-veh-car" }, textures))
            .toMatch(/^n-town-veh-car-[1-4]$/);
        expect(resolveTownVehicleSpriteId({ id: "t1-veh-2", kind: "van", spriteId: "n-town-veh-van" }, textures))
            .toBe("n-town-veh-delivery-van");
        expect(resolveTownVehicleSpriteId({ id: "t1-veh-3", kind: "pickup", spriteId: "n-town-veh-pickup" }, textures))
            .toBe("n-town-veh-farm-truck");
        expect(resolveTownVehicleSpriteId({ id: "t1-veh-4", kind: "bus", spriteId: "n-town-veh-bus" }, textures))
            .toBe("n-town-veh-bus");

        expect(resolveTownspersonSpriteId({ archetypeId: "baker" }, "temperate", textures))
            .toBe("n-civ-baker-temperate");
        expect(resolveTownspersonSpriteId({ archetypeId: "baker" }, "jungle", textures))
            .toBe("n-civ-baker-temperate");
        expect(resolveTownspersonSpriteId({ archetypeId: "unknown-role" }, "desert", textures))
            .toBe("n-civilian");
    });

    test("renders visible townspeople and town vehicles on STANDING_LAYER, culls off-screen, and cleans up on destroy", () => {
        const world = new World();
        const town = {
            id: "town-1",
            x: 10,
            y: 10,
            size: "small-town",
            climate: "temperate",
            food: 60,
            lit: true,
            layout: {
                buildings: [
                    { x: 10, y: 10, role: "home", category: "homes" },
                    { x: 12, y: 10, role: "shop", category: "shopsAndInns" }
                ]
            }
        };
        const farTown = {
            id: "town-far",
            x: 200,
            y: 200,
            size: "village",
            climate: "temperate",
            food: 60,
            lit: true,
            layout: { buildings: [{ x: 200, y: 200, role: "home", category: "homes" }] }
        };
        initTownResidents(town, { seed: 5 });
        initTownResidents(farTown, { seed: 5 });
        const match = { seed: 5, neutralTowns: [town, farTown] };
        world.match = match;
        initTownTraffic(match, match.neutralTowns, { seed: 5 });
        stepTownspeople(match, 1, { hourOfDay: 12 });
        stepTownTraffic(match, 1, { hour: 12, allowRandomAccidents: false });

        const stage = new PIXI.Container();
        const layers = { [STANDING_LAYER]: new PIXI.Container() };
        const camera = new Camera(stage, 1280, 720);
        camera.centerOn(10 * 48, 10 * 48);
        camera.setPosition(camera.targetX, camera.targetY);

        const textures = makeFakeTextures([
            "n-civilian",
            "n-town-veh-car-1",
            "n-town-veh-car-2",
            "n-town-veh-car-3",
            "n-town-veh-car-4",
            "n-town-veh-delivery-van",
            "n-town-veh-farm-truck",
            "n-town-veh-bus",
            "n-town-veh-tractor",
            "n-town-veh-horse-cart",
            "n-town-veh-bicycle"
        ]);
        const sys = new CivilianLookSystem(world, {
            application: {
                stage,
                layers,
                addToLayer: (child, layer) => layers[layer]?.addChild(child)
            },
            textures,
            camera,
            getMatch: () => match,
            tileSize: 48
        });

        sys.render();
        expect(sys.stats.peopleRendered).toBeGreaterThan(0);
        expect(sys.stats.vehiclesRendered).toBeGreaterThan(0);
        expect(layers[STANDING_LAYER].children.length).toBe(sys.stats.peopleRendered + sys.stats.vehiclesRendered);
        expect(layers[STANDING_LAYER].children.every((s) => s instanceof AtlasSprite && s.visible)).toBe(true);

        // Moving camera away hides all sprites without destroying the pool
        camera.centerOn(400 * 48, 400 * 48);
        camera.setPosition(camera.targetX, camera.targetY);
        sys.render();
        expect(sys.stats.peopleRendered).toBe(0);
        expect(sys.stats.vehiclesRendered).toBe(0);
        expect(layers[STANDING_LAYER].children.every((s) => !s.visible)).toBe(true);

        sys.destroy();
        expect(layers[STANDING_LAYER].children.length).toBe(0);
    });
});
