/**
 * TW07 — Verification for all 86 1950s townspeople, chore, event, fire brigade,
 * and civilian vehicle sprites under `art/shared/`.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { TOWNSPEOPLE_SPECS } from "../scripts/art/hd/townspeople-catalog.mjs";

const REQUIRED_PERSON_ANIMS = [
    "walk", "run", "stand-talk", "sit", "carry",
    "crouch-peek", "cheer-wave", "throw-hat", "fall"
];

const SAMPLED_IDS = [
    "n-town-person-galabeya-man-desert",
    "n-town-person-flatcap-man-temperate",
    "n-town-person-dirndl-woman-alpine",
    "n-town-person-ushanka-worker-winter",
    "n-town-chore-mower",
    "n-town-chore-washing",
    "n-town-chore-milk-cart",
    "n-town-event-dancers",
    "n-town-event-band",
    "n-town-event-drunk",
    "n-town-fire-engine",
    "n-town-fire-hand-pump",
    "n-town-fireman",
    "n-town-veh-taxi",
    "n-town-veh-bus",
    "n-town-veh-horse-cart",
    "n-town-veh-bicycle"
];

describe("TW07 1950s townspeople and civilian vehicles", () => {
    test("catalog defines all 86 sprites with >= 12 people per climate, chores, events, fire, and vehicles", () => {
        expect(TOWNSPEOPLE_SPECS).toHaveLength(86);
        for (const climate of ["desert", "temperate", "alpine", "winter"]) {
            const count = TOWNSPEOPLE_SPECS.filter((s) => s.category === "people" && s.climate === climate).length;
            expect(count).toBeGreaterThanOrEqual(12);
        }
        expect(TOWNSPEOPLE_SPECS.filter((s) => s.category === "chores")).toHaveLength(11);
        expect(TOWNSPEOPLE_SPECS.filter((s) => s.category === "events")).toHaveLength(9);
        expect(TOWNSPEOPLE_SPECS.filter((s) => s.category === "fire")).toHaveLength(3);
        expect(TOWNSPEOPLE_SPECS.filter((s) => s.category === "vehicles")).toHaveLength(15);
    });

    test("every TW07 sprite exists on disk with team: false, no sheet.team.png, and valid sprite.json", () => {
        for (const spec of TOWNSPEOPLE_SPECS) {
            const dir = path.join(process.cwd(), "art/shared", spec.id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);
            expect(config.facings).toBe(spec.facings);

            if (spec.category === "people") {
                expect(Object.keys(config.animations)).toEqual(REQUIRED_PERSON_ANIMS);
            } else if (spec.kind === "drunk") {
                expect(Object.keys(config.animations)).toEqual(["stagger", "sing", "sit", "hug-lamp"]);
            } else if (spec.category === "vehicles") {
                expect(config.facings).toBe(8);
                expect(Object.keys(config.animations)).toEqual(["parked", "driving", "crashed", "burnt"]);
            }
        }
    });

    test.each(SAMPLED_IDS)("%s renders all frames cleanly with non-empty pixels and 0 clipped borders", async (id) => {
        const dir = path.join(process.cwd(), "art/shared", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config } = normalizeSpriteConfig(raw);
        const { drawFrame } = await import(`../art/shared/${id}/draw.js`);
        const [w, h] = config.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");
        let clipped = 0;

        for (const { animation, facing, frame } of expectedFrames(config)) {
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, {
                layer: "base",
                animation,
                facing,
                frame,
                width: w,
                height: h,
                facings: config.facings,
                frames: config.animations[animation].frames
            });
            const data = ctx.getImageData(0, 0, w, h).data;
            let opaque = 0;
            let hit = false;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = data[(y * w + x) * 4 + 3];
                    if (a > 64) opaque++;
                    if (a > 128 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) hit = true;
                }
            }
            expect(opaque).toBeGreaterThan(20);
            if (hit) clipped++;
        }
        expect(clipped).toBe(0);
    });
});
