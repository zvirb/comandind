/** GV151: Small explosions with white core, short ring, material debris, soft night/day light, and zero rifle fireball. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { createCanvas } from "canvas";
import { normalizeSpriteConfig } from "../../scripts/atlas/pack.js";
import { createStripDrawer } from "../../scripts/art/sliceSheet.js";
import { EXPLOSIONS } from "../../src/theme/art.js";
import { TERRAIN } from "../../src/map/TileMap.js";
import { World } from "../../src/ecs/World.js";
import { BattleEffectsSystem } from "../../src/rendering/BattleEffectsSystem.js";
import {
    DAY_LIGHT_ALPHA,
    NIGHT_LIGHT_ALPHA,
    PRESSURE_RING_MS,
    REDUCED_MOTION_MAX_LIGHT_ALPHA,
    SMOKE_START_FRAME,
    explosionLightStrength,
    explosionPicture,
    hasPressureRing,
    impactMaterial,
    impactPicture,
    pieceAppearance,
    pressureRingAt
} from "../../src/rendering/effectLooks.js";

const loadMeta = () => normalizeSpriteConfig(JSON.parse(fs.readFileSync("art/shared/fx-explosions/sprite.json", "utf8"))).config;

function analyzeFrame(drawFrame, [width, height], animation, frame) {
    const ctx = createCanvas(width, height).getContext("2d");
    drawFrame(ctx, { animation, frame, width, height });
    const { data } = ctx.getImageData(0, 0, width, height);
    let visible = 0;
    let whiteCore = 0;
    let evenOrange = 0;
    let smoke = 0;
    let sumX = 0;
    let sumY = 0;
    const edgePoints = [];
    const alphaAt = (x, y) => (x >= 0 && y >= 0 && x < width && y < height) ? data[(y * width + x) * 4 + 3] : 0;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const a = data[idx + 3];
            if (a <= 30) continue;
            visible++;
            sumX += x;
            sumY += y;
            const r = data[idx] / 255;
            const g = data[idx + 1] / 255;
            const b = data[idx + 2] / 255;
            const isCore = r > 0.84 && g > 0.72 && b > 0.30;
            const isOrange = !isCore && r > 0.50 && (r - b) > 0.24 && g < 0.78;
            if (isCore) whiteCore++;
            else if (isOrange) evenOrange++;
            else smoke++;
            if (alphaAt(x - 1, y) <= 30 || alphaAt(x + 1, y) <= 30 || alphaAt(x, y - 1) <= 30 || alphaAt(x, y + 1) <= 30) {
                edgePoints.push([x, y]);
            }
        }
    }

    let radialCV = 0;
    if (visible > 0 && edgePoints.length > 8) {
        const cx = sumX / visible;
        const cy = sumY / visible;
        const radii = edgePoints.map(([x, y]) => Math.hypot(x - cx, y - cy));
        const mean = radii.reduce((s, v) => s + v, 0) / radii.length;
        const variance = radii.reduce((s, v) => s + (v - mean) ** 2, 0) / radii.length;
        radialCV = mean > 0 ? Math.sqrt(variance) / mean : 0;
    }

    return {
        visible,
        coreFrac: visible ? whiteCore / visible : 0,
        orangeFrac: visible ? evenOrange / visible : 0,
        smokeFrac: visible ? smoke / visible : 0,
        radialCV
    };
}

function makeHarness({ reducedMotion = false, maxLightAlpha = null, darkness = 0, terrain = TERRAIN.GROUND, biome = "temperate" } = {}) {
    const world = new World();
    world.tileMap = {
        getTerrain: () => terrain,
        biome,
        width: 32,
        height: 32,
        tileSize: 48
    };
    world.dayNight = { lighting: { clock: { darkness } } };

    const container = new PIXI.Container();
    const application = { addToLayer: (child) => container.addChild(child) };
    const drawn = [];
    const textures = {
        getSpriteConfig: () => ({
            anchor: [0.5, 0.66],
            animations: Object.fromEntries([
                ["glow", 1],
                ...["ground-small", "fire-small", "air-small"].flatMap((p) => [1, 2, 3, 4].map((i) => [`${p}-${i}`, 12])),
                ...["ground-medium", "fire-medium"].flatMap((p) => [1, 2, 3, 4].map((i) => [`${p}-${i}`, 16])),
                ...[1, 2, 3, 4].map((i) => [`ground-large-${i}`, 20]),
                ...[1, 2, 3].map((i) => [`ground-huge-${i}`, 23]),
                ...[1, 2, 3, 4].map((i) => [`ballistic-${i}`, 3])
            ].map(([name, count]) => [name, { frames: [Array.from({ length: count }, (_, i) => i)], fps: 20 }]))
        }),
        getFrameTexture: (...args) => {
            drawn.push(args);
            return PIXI.Texture.EMPTY;
        }
    };

    const effects = new BattleEffectsSystem(world, {
        application,
        textures,
        projectiles: { getActiveProjectiles: () => [] },
        tileSize: 48,
        reducedMotion,
        maxLightAlpha
    });
    world.addSystem(effects);
    return { world, effects, drawn };
}

describe("GV151 explosion sprite strips", () => {
    const meta = loadMeta();
    const drawFrame = createStripDrawer("fx-explosions");
    const smallAndMedium = Object.keys(meta.animations).filter(
        (name) => /^(ground|fire|air)-(small|medium)-\d+$/.test(name)
    );

    test("first 2 frames have white/pale-yellow hot core, at most 2 even orange/red frames, and uneven outline", () => {
        expect(smallAndMedium.length).toBeGreaterThanOrEqual(15);
        for (const anim of smallAndMedium) {
            const nf = meta.animations[anim].frames;
            let orangeFrames = 0;
            for (let f = 0; f < nf; f++) {
                const stats = analyzeFrame(drawFrame, meta.size, anim, f);
                if (f < 2) {
                    expect([anim, f, stats.coreFrac >= 0.12]).toEqual([anim, f, true]);
                    expect([anim, f, stats.radialCV >= 0.12]).toEqual([anim, f, true]);
                }
                if (stats.orangeFrac >= 0.20) orangeFrames++;
                if (f >= 2) {
                    // Never a solid flat orange/red ball after the initial white-yellow core
                    expect([anim, f, stats.orangeFrac < 0.50]).toEqual([anim, f, true]);
                }
            }
            expect([anim, orangeFrames]).toEqual([anim, Math.min(2, orangeFrames)]);
            // Breaks up into dark billowing smoke promptly
            const smokeFrame = anim.includes("medium") ? 5 : 4;
            const after = analyzeFrame(drawFrame, meta.size, anim, smokeFrame);
            expect([anim, smokeFrame, after.smokeFrac >= 0.85]).toEqual([anim, smokeFrame, true]);
        }
    });
});

describe("GV151 ground pressure ring", () => {
    test("lasts at most 0.15 s and is enabled for medium and larger blasts only", () => {
        expect(PRESSURE_RING_MS).toBeLessThanOrEqual(150);
        const small = explosionPicture("small", { kind: "ground" }).burst;
        const air = explosionPicture("small", { kind: "air" }).burst;
        const medium = explosionPicture("medium", { kind: "fire" }).burst;
        const large = explosionPicture("large").burst;
        const huge = explosionPicture("huge").burst;

        expect(hasPressureRing(small)).toBe(false);
        expect(hasPressureRing(air)).toBe(false);
        expect(hasPressureRing(undefined)).toBe(false);
        expect(hasPressureRing(medium)).toBe(true);
        expect(hasPressureRing(large)).toBe(true);
        expect(hasPressureRing(huge)).toBe(true);

        expect(pressureRingAt(0, small)).toBeNull();
        expect(pressureRingAt(0, medium)).not.toBeNull();
        expect(pressureRingAt(140, medium).radius).toBeGreaterThan(pressureRingAt(20, medium).radius);
        expect(pressureRingAt(PRESSURE_RING_MS, medium)).toBeNull();
        expect(pressureRingAt(151, large)).toBeNull();
    });

    test("BattleEffectsSystem draws ring for medium blast under 150 ms and clears it at 150 ms", () => {
        const { world, effects } = makeHarness();
        const ellipseSpy = jest.spyOn(effects.ringGraphics, "ellipse");
        const med = explosionPicture("medium");
        effects.add({ picture: med, burst: med.burst, x: 100, y: 100, ms: 900, material: "earth" });
        world.render(1);
        expect(ellipseSpy).toHaveBeenCalledTimes(1);

        ellipseSpy.mockClear();
        world.simTimeMs += 160;
        world.render(1);
        expect(ellipseSpy).not.toHaveBeenCalled();

        // Small explosion never draws a ring
        const sml = explosionPicture("small");
        effects.add({ picture: sml, burst: sml.burst, x: 100, y: 100, ms: 500, material: "earth" });
        world.render(1);
        expect(ellipseSpy).not.toHaveBeenCalled();
    });
});

describe("GV151 surface sparks and clods by target material", () => {
    test("classifies metal, earth, water, and snow cleanly", () => {
        const tankTarget = { id: 1 };
        const waterMap = { getTerrain: () => TERRAIN.WATER, biome: "temperate" };
        const snowMap = { getTerrain: () => TERRAIN.GROUND, biome: "winter" };
        const grassMap = { getTerrain: () => TERRAIN.GROUND, biome: "temperate" };

        expect(impactMaterial({ target: tankTarget, tileMap: grassMap })).toBe("metal");
        expect(impactMaterial({ target: tankTarget, isInfantryTarget: true, tileMap: grassMap })).toBe("earth");
        expect(impactMaterial({ tileMap: waterMap })).toBe("water");
        expect(impactMaterial({ tileMap: snowMap })).toBe("snow");
        expect(impactMaterial({ tileMap: grassMap })).toBe("earth");
    });

    test("material appearance distinguishes metal sparks, earth clods, water spray, and snow bursts", () => {
        const piece = { size: 3, part: 0.2, hot: true };
        const metal = pieceAppearance("metal", piece, 11, 0);
        const earth = pieceAppearance("earth", { size: 3, part: 0.2, hot: false }, 11, 0);
        const water = pieceAppearance("water", { size: 3, part: 0.2, hot: false }, 11, 0);
        const snow = pieceAppearance("snow", { size: 3, part: 0.2, hot: false }, 11, 0);

        expect(metal.blendMode).toBe("add");
        expect(metal.width).toBeGreaterThan(metal.height * 2);
        // Earth clods are dark brown (r > b, dark luminance)
        expect((earth.tint >> 16) & 255).toBeLessThan(120);
        expect((earth.tint >> 16) & 255).toBeGreaterThan(earth.tint & 255);
        // Water spray is pale cool aqua-white
        expect((water.tint & 255)).toBeGreaterThan(180);
        // Snow burst is bright white-blue
        expect(((snow.tint >> 16) & 255)).toBeGreaterThan(190);
        expect((snow.tint & 255)).toBeGreaterThan(215);
    });
});

describe("GV151 local light pool and anti-flashing cap", () => {
    test("light is weak by day, clear at night, and capped when reduced motion is enabled", () => {
        const day = explosionLightStrength({ darkness: 0, reducedMotion: false });
        const night = explosionLightStrength({ darkness: 1, reducedMotion: false });
        const nightReduced = explosionLightStrength({ darkness: 1, reducedMotion: true });
        const customCap = explosionLightStrength({ darkness: 1, reducedMotion: false, maxLightAlpha: 0.08 });

        expect(day).toBeCloseTo(DAY_LIGHT_ALPHA, 4);
        expect(night).toBeCloseTo(NIGHT_LIGHT_ALPHA, 4);
        expect(night).toBeGreaterThan(day * 2);
        expect(nightReduced).toBeLessThanOrEqual(REDUCED_MOTION_MAX_LIGHT_ALPHA);
        expect(customCap).toBeLessThanOrEqual(0.08);
    });

    test("BattleEffectsSystem reads darkness from world.dayNight and caps glow alpha with reducedMotion", () => {
        const med = explosionPicture("medium");
        const dayH = makeHarness({ darkness: 0, reducedMotion: false });
        dayH.effects.add({ picture: med, burst: med.burst, x: 100, y: 100, ms: 900 });
        dayH.world.render(1);
        const dayGlow = dayH.effects.sprites.find((s) => s.visible && s.blendMode === "add");

        const nightH = makeHarness({ darkness: 1, reducedMotion: false });
        nightH.effects.add({ picture: med, burst: med.burst, x: 100, y: 100, ms: 900 });
        nightH.world.render(1);
        const nightGlow = nightH.effects.sprites.find((s) => s.visible && s.blendMode === "add");

        const safeH = makeHarness({ darkness: 1, reducedMotion: true });
        safeH.effects.add({ picture: med, burst: med.burst, x: 100, y: 100, ms: 900 });
        safeH.world.render(1);
        const safeGlow = safeH.effects.sprites.find((s) => s.visible && s.blendMode === "add");

        expect(nightGlow.alpha).toBeGreaterThan(dayGlow.alpha * 2);
        expect(safeGlow.alpha).toBeLessThanOrEqual(REDUCED_MOTION_MAX_LIGHT_ALPHA + 1e-6);
    });
});

describe("GV151 damage scaling and zero fireball on rifle hits", () => {
    test("explosion radius strictly grows from small to huge", () => {
        expect(EXPLOSIONS.small.radius).toBeLessThan(EXPLOSIONS.medium.radius);
        expect(EXPLOSIONS.medium.radius).toBeLessThan(EXPLOSIONS.large.radius);
        expect(EXPLOSIONS.large.radius).toBeLessThan(EXPLOSIONS.huge.radius);
    });

    test("rifle hit creates zero fireball and skips straight to smoke/dust frames", () => {
        const rifle = { id: "rifle", projectile: { type: "instant" } };
        const pic = impactPicture(rifle, 0);
        expect(pic.fireball).toBe(false);
        expect(pic.startFrame).toBeGreaterThanOrEqual(SMOKE_START_FRAME);
        expect(pic.burst).toBeUndefined();

        const { world, effects, drawn } = makeHarness();
        effects.shotLanded({ type: "instant", weapon: rifle, x: 120, y: 120 });
        world.render(1);
        // Zero glow sprites drawn
        expect(drawn.some(([, anim]) => anim === "glow")).toBe(false);
        // Drawn frame is strictly a smoke/dust frame (>= SMOKE_START_FRAME)
        expect(drawn.length).toBe(1);
        expect(drawn[0][2]).toBeGreaterThanOrEqual(SMOKE_START_FRAME);
    });
});
