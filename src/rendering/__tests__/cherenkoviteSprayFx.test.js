/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "canvas";
import {
    BLOOM_FRAME_SIZE,
    SPRAY_FRAME_H,
    SPRAY_FRAME_W,
    drawCherenkoviteBloomEffect,
    drawCherenkoviteSprayEffect
} from "../../../scripts/art/fxCherenkoviteSpray.js";
import {
    bloomPicture,
    flameBurnoffPicture,
    groundSeedPicture,
    impactPicture,
    muzzlePicture,
    shotPicture
} from "../effectLooks.js";

const ART_ROOT = path.resolve(__dirname, "../../../art/shared");
const readManifest = (id) => JSON.parse(fs.readFileSync(path.join(ART_ROOT, id, "sprite.json"), "utf8"));

function isLegacyNeonGreen(r, g, b, a) {
    return a > 20 && g > 200 && r < 110 && b < 110;
}

describe("GV113: Cherenkovite sprayer mist, organic bloom, ground seeding and burn-off", () => {
    const sprayManifest = readManifest("fx-cherenkovite-spray");
    const bloomManifest = readManifest("fx-cherenkovite-bloom");

    test("sprite.json manifests exist with expected dimensions and frame counts", () => {
        expect(sprayManifest.size).toEqual([SPRAY_FRAME_W, SPRAY_FRAME_H]);
        expect(sprayManifest.animations["spray-lance"].frames).toBe(8);
        expect(sprayManifest.animations["spray-jet"].frames).toBe(8);

        expect(bloomManifest.size).toEqual([BLOOM_FRAME_SIZE, BLOOM_FRAME_SIZE]);
        for (const v of [1, 2, 3, 4]) {
            expect(bloomManifest.animations[`organic-bloom-${v}`].frames).toBe(8);
        }
        expect(bloomManifest.animations["ground-seed"].frames).toBe(4);
        expect(bloomManifest.animations["flame-burnoff"].frames).toBe(6);
    });

    test("spray-lance and spray-jet frames stay <= 60% opacity, deterministic, non-empty, and contain 0 neon green pixels", () => {
        for (const animation of ["spray-lance", "spray-jet"]) {
            const frames = sprayManifest.animations[animation].frames;
            for (let f = 0; f < frames; f++) {
                const c1 = createCanvas(SPRAY_FRAME_W, SPRAY_FRAME_H);
                const ctx1 = c1.getContext("2d");
                drawCherenkoviteSprayEffect(ctx1, { animation, frame: f });
                const d1 = ctx1.getImageData(0, 0, SPRAY_FRAME_W, SPRAY_FRAME_H).data;

                let visible = 0;
                let maxAlpha = 0;
                let neonGreen = 0;
                for (let i = 0; i < d1.length; i += 4) {
                    const [r, g, b, a] = [d1[i], d1[i + 1], d1[i + 2], d1[i + 3]];
                    if (a > 0) visible++;
                    if (a > maxAlpha) maxAlpha = a;
                    if (isLegacyNeonGreen(r, g, b, a)) neonGreen++;
                }

                expect(visible).toBeGreaterThan(200);
                // Strictly <= 60% opacity (153 / 255).
                expect(maxAlpha).toBeLessThanOrEqual(Math.round(0.6 * 255));
                expect(neonGreen).toBe(0);

                // Deterministic re-render check.
                const c2 = createCanvas(SPRAY_FRAME_W, SPRAY_FRAME_H);
                const ctx2 = c2.getContext("2d");
                drawCherenkoviteSprayEffect(ctx2, { animation, frame: f });
                expect(Buffer.from(ctx2.getImageData(0, 0, SPRAY_FRAME_W, SPRAY_FRAME_H).data).equals(Buffer.from(d1))).toBe(true);
            }
        }
    });

    test("all 4 organic-bloom variants (8f each), 4 ground-seed stages and 6 flame-burnoff frames contain 0 neon green pixels and render visibly", () => {
        for (const [animation, spec] of Object.entries(bloomManifest.animations)) {
            for (let f = 0; f < spec.frames; f++) {
                const c = createCanvas(BLOOM_FRAME_SIZE, BLOOM_FRAME_SIZE);
                const ctx = c.getContext("2d");
                drawCherenkoviteBloomEffect(ctx, { animation, frame: f });
                const d = ctx.getImageData(0, 0, BLOOM_FRAME_SIZE, BLOOM_FRAME_SIZE).data;

                let visible = 0;
                let neonGreen = 0;
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i + 3] > 0) visible++;
                    if (isLegacyNeonGreen(d[i], d[i + 1], d[i + 2], d[i + 3])) neonGreen++;
                }
                expect(visible).toBeGreaterThan(80);
                expect(neonGreen).toBe(0);
            }
        }
    });

    test("effectLooks routes chem-sprayer-lance and chem-sprayer-jet to cyan-blue Cherenkovite FX descriptors", () => {
        expect(muzzlePicture({ id: "chem-sprayer-lance" })).toMatchObject({ id: "fx-cherenkovite-spray", animation: "spray-lance", scale: 1 });
        expect(muzzlePicture({ id: "chem-sprayer-jet" })).toMatchObject({ id: "fx-cherenkovite-spray", animation: "spray-jet", scale: 1 });
        expect(shotPicture({ id: "chem-sprayer-lance" })).toMatchObject({ id: "fx-cherenkovite-spray", animation: "spray-lance", arc: 0 });
        expect(shotPicture({ id: "chem-sprayer-jet" })).toMatchObject({ id: "fx-cherenkovite-spray", animation: "spray-jet", arc: 0 });
        expect(impactPicture({ id: "chem-sprayer-lance" })).toMatchObject({ id: "fx-cherenkovite-bloom", animation: "ground-seed", minor: true });
        expect(bloomPicture(0).animation).toBe("organic-bloom-1");
        expect(bloomPicture(3).animation).toBe("organic-bloom-4");
        expect(groundSeedPicture(2)).toMatchObject({ id: "fx-cherenkovite-bloom", animation: "ground-seed", frame: 2 });
        expect(flameBurnoffPicture()).toMatchObject({ id: "fx-cherenkovite-bloom", animation: "flame-burnoff" });
    });
});
