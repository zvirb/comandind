/**
 * Rendering tests for C06: WreckLookSystem and BattleEffectsSystem.unitDied.
 */

import * as PIXI from "pixi.js";
import { TransformComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { WreckComponent } from "../../ecs/combat/UnitDeathSystem.js";
import { BattleEffectsSystem } from "../BattleEffectsSystem.js";
import { MAX_SCORCHES, SCORCH_MS, WRECK_BURN_MS, WRECK_SMOKE_MS, WreckLookSystem } from "../WreckLookSystem.js";

const frames = (count) => [Array.from({ length: count }, (_, i) => i)];
const TEXTURE_CONFIGS = {
    "fx-wrecks-debris": {
        anchor: [0.5, 0.65],
        animations: {
            "wreck-light": { frames: frames(3), fps: 1 },
            "wreck-medium": { frames: frames(3), fps: 1 },
            "wreck-heavy": { frames: frames(3), fps: 1 },
            scorch: { frames: frames(2), fps: 1 }
        }
    },
    "fx-fire": {
        anchor: [0.5, 0.8],
        displayScale: 1,
        animations: {
            "small-1": { frames: frames(6), fps: 12 },
            "small-2": { frames: frames(6), fps: 12 },
            "small-3": { frames: frames(6), fps: 12 }
        }
    },
    "fx-damage-smoke": {
        anchor: [0.5, 0.85],
        displayScale: 1,
        animations: {
            "thin-1": { frames: frames(8), fps: 8 },
            "thin-2": { frames: frames(8), fps: 8 },
            "thin-3": { frames: frames(8), fps: 8 }
        }
    },
    "fx-explosions": {
        anchor: [0.5, 0.5],
        animations: {
            "ground-small-1": { frames: frames(12), fps: 12 },
            "ground-small-2": { frames: frames(12), fps: 12 },
            "ground-small-3": { frames: frames(12), fps: 12 },
            "ground-small-4": { frames: frames(12), fps: 12 },
            "fire-medium-1": { frames: frames(12), fps: 12 },
            "fire-medium-2": { frames: frames(12), fps: 12 },
            "fire-medium-3": { frames: frames(12), fps: 12 },
            "fire-medium-4": { frames: frames(12), fps: 12 },
            "ground-large-1": { frames: frames(16), fps: 12 },
            "ground-large-2": { frames: frames(16), fps: 12 },
            "ground-large-3": { frames: frames(16), fps: 12 },
            "ground-large-4": { frames: frames(16), fps: 12 },
            glow: { frames: frames(1), fps: 1 }
        }
    }
};

function makeHarness({ wind = { factor: 0.6, dx: 1, dy: 0 } } = {}) {
    const world = new World();
    const layers = { buildings: new PIXI.Container(), effects: new PIXI.Container() };
    const application = { addToLayer: (child, name) => layers[name].addChild(child) };
    const textures = {
        getSpriteConfig: (id) => TEXTURE_CONFIGS[id] || null,
        getFrameTexture: () => PIXI.Texture.EMPTY
    };
    const effects = new BattleEffectsSystem(world, {
        application,
        textures,
        projectiles: { getActiveProjectiles: () => [] },
        getWind: () => wind
    });
    const wreckLooks = new WreckLookSystem(world, {
        application,
        textures,
        getWind: () => wind
    });
    world.addSystem(effects);
    world.addSystem(wreckLooks);
    return { world, layers, effects, wreckLooks };
}

describe("WreckLookSystem & BattleEffectsSystem.unitDied (C06)", () => {
    test("BattleEffectsSystem.unitDied emits dust puff for infantry and fireball + secondary blast for large vehicles", () => {
        const { effects } = makeHarness();

        effects.unitDied({ entity: { id: 1 }, x: 100, y: 100, isInfantry: true, explosionSize: "small" });
        expect(effects.effects).toHaveLength(1);
        expect(effects.effects[0].minor).toBe(true);
        expect(effects.effects[0].burst).toBeUndefined();

        effects.unitDied({ entity: { id: 2 }, x: 200, y: 200, isInfantry: false, explosionSize: "large" });
        expect(effects.effects).toHaveLength(3);
        expect(effects.effects[1].burst).toBeDefined();
        expect(effects.effects[2].start).toBeGreaterThan(effects.effects[1].start);

        effects.shiftPosition({ x: 50, y: -25 });
        expect(effects.effects[0].x).toBe(150);
        expect(effects.effects[0].y).toBe(75);
    });

    test("WreckLookSystem draws neutral untinted wreck, transitions fire -> wind-leaning smoke -> fade, and cleans up on removal", () => {
        const { world, wreckLooks } = makeHarness();
        const e = world.createEntity();
        e.addComponent(new TransformComponent(300, 220));
        e.addComponent(new WreckComponent({
            unitType: "main-tank",
            faction: "factionB",
            wreckClass: "medium",
            variant: 1,
            createdAtMs: 0,
            durationMs: 20000
        }));
        world.refreshEntity(e);

        // Fresh wreck: full alpha, fire & smoke visible, smoke alpha <= 0.6, no team tint.
        world.render(1);
        const entry = wreckLooks.wrecks.get(e);
        expect(entry).toBeDefined();
        expect(entry.sprite.tint).toBe(0xffffff);
        expect(entry.sprite.alpha).toBe(1);
        expect(entry.fire.visible).toBe(true);
        expect(entry.smoke.visible).toBe(true);
        expect(entry.smoke.alpha).toBeLessThanOrEqual(0.6);

        // After burn time: fire gone, smoke still rising.
        world.simTimeMs = WRECK_BURN_MS + 500;
        world.render(1);
        expect(entry.fire.visible).toBe(false);
        expect(entry.smoke.visible).toBe(true);

        // During final 4s fade: smoke gone and hulk fades toward 0.
        world.simTimeMs = WRECK_SMOKE_MS + 3000;
        world.render(1);
        expect(entry.smoke.visible).toBe(false);
        expect(entry.sprite.alpha).toBeCloseTo(0.5, 2);

        // Entity removal destroys wreck sprites cleanly.
        e.active = false;
        world.update(1 / 15);
        expect(wreckLooks.wrecks.size).toBe(0);
    });

    test("caps scorch decals at MAX_SCORCHES and expires them after SCORCH_MS", () => {
        const { world, wreckLooks } = makeHarness();
        for (let i = 0; i < MAX_SCORCHES + 5; i++) {
            wreckLooks.addScorch({ x: i * 10, y: 50, heavy: i % 2 === 0 });
        }
        expect(wreckLooks.scorches).toHaveLength(MAX_SCORCHES);

        wreckLooks.shiftPosition({ x: 20, y: 10 });
        expect(wreckLooks.scorches[0].sprite.y).toBe(60);

        world.simTimeMs = SCORCH_MS + 100;
        world.render(1);
        expect(wreckLooks.scorches).toHaveLength(0);
    });
});
