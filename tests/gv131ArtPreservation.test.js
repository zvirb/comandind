/**
 * @jest-environment node
 *
 * GV131 preservation test: guarantees all 51 GV27 (`n-wl-*`), GV28 (`n-poll-*`),
 * and GV73 (`n-flood-*`) sheets preserve exact sheet names, `size`, `anchor`,
 * `facings`, `team`, animation names, frame counts, `fps`, and `loop` from before
 * GV131, and verifies 3D HD PBR sheets have strict 2 px zero-alpha borders while
 * soft overlays remain untouched procedural sheets.
 */
import fs from "fs";
import path from "path";
import { createCanvas, Image } from "canvas";
import {
    GV131_3D_IDS,
    GV131_SOFT_OVERLAY_IDS
} from "../scripts/art/hd/nature/gv131Catalog.mjs";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");
const BASELINE = JSON.parse(
    fs.readFileSync(path.join(ROOT, "tests/fixtures/gv131-baseline-metadata.json"), "utf8")
);

describe("GV131: Small scenes and flood pieces in 3D (metadata & border preservation)", () => {
    test("3D and soft-overlay lists partition all 51 baseline sheets with zero overlap or loss", () => {
        const baselineIds = Object.keys(BASELINE).sort();
        const overlap = GV131_3D_IDS.filter((id) => GV131_SOFT_OVERLAY_IDS.includes(id));
        expect(overlap).toEqual([]);

        const combined = [...GV131_3D_IDS, ...GV131_SOFT_OVERLAY_IDS].sort();
        expect(combined).toEqual(baselineIds);
        expect(baselineIds).toHaveLength(51);
        expect(GV131_3D_IDS).toHaveLength(41);
        expect(GV131_SOFT_OVERLAY_IDS).toHaveLength(10);
    });

    test("every sheet preserves exact size, anchor, facings, team, animations, frame counts, fps, and loop", () => {
        for (const [id, expected] of Object.entries(BASELINE)) {
            const metaPath = path.join(SHARED_DIR, id, "sprite.json");
            expect(fs.existsSync(metaPath)).toBe(true);
            const actual = JSON.parse(fs.readFileSync(metaPath, "utf8"));
            expect({ id, meta: actual }).toEqual({ id, meta: expected });
        }
    });

    test("every 3D sheet ships a valid sheet.png with createRowDrawer and strict 2 px zero-alpha border", () => {
        for (const id of GV131_3D_IDS) {
            const dir = path.join(SHARED_DIR, id);
            const sheetPath = path.join(dir, "sheet.png");
            const drawSrc = fs.readFileSync(path.join(dir, "draw.js"), "utf8");
            expect(fs.existsSync(sheetPath)).toBe(true);
            expect(drawSrc).toContain(`createRowDrawer("${id}")`);

            const meta = BASELINE[id];
            const [w, h] = meta.size;
            const animEntries = Object.entries(meta.animations);
            const maxFrames = Math.max(...animEntries.map(([, a]) => a.frames));

            const img = new Image();
            img.src = fs.readFileSync(sheetPath);
            expect(img.width).toBe(w * maxFrames);
            expect(img.height).toBe(h * animEntries.length);

            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);

            for (let row = 0; row < animEntries.length; row++) {
                const [animName, anim] = animEntries[row];
                for (let f = 0; f < anim.frames; f++) {
                    const data = ctx.getImageData(f * w, row * h, w, h).data;
                    let border2Max = 0;
                    let nonZero = 0;
                    for (let y = 0; y < h; y++) {
                        for (let x = 0; x < w; x++) {
                            const a = data[(y * w + x) * 4 + 3];
                            if (a > 8) nonZero++;
                            if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) {
                                if (a > border2Max) border2Max = a;
                            }
                        }
                    }
                    expect({ id, animName, f, border2Max }).toEqual({ id, animName, f, border2Max: 0 });
                    expect(nonZero).toBeGreaterThan(20);
                }
            }
        }
    });

    test("every soft overlay sheet remains procedural without sheet.png", () => {
        for (const id of GV131_SOFT_OVERLAY_IDS) {
            const dir = path.join(SHARED_DIR, id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(false);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
        }
    });
});
