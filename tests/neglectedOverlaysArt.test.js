/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { NEGLECTED_OVERLAY_SPECS } from "../scripts/art/hd/neglected-overlays-catalog.mjs";

async function measureOverlay(id) {
    const dir = path.join(process.cwd(), "art/shared", id);
    const img = await loadImage(path.join(dir, "sheet.png"));
    const c = createCanvas(img.width, img.height);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, img.width, img.height).data;
    let visible = 0, clipped = 0, rSum = 0, gSum = 0, bSum = 0;
    for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
            const idx = (y * img.width + x) * 4;
            const a = d[idx + 3];
            if (a > 2 && (x === 0 || y === 0 || x === img.width - 1 || y === img.height - 1)) clipped++;
            if (a > 20) {
                visible++;
                rSum += d[idx];
                gSum += d[idx + 1];
                bSum += d[idx + 2];
            }
        }
    }
    return {
        visible,
        clipped,
        avg: visible ? [rSum / visible, gSum / visible, bSum / visible] : [0, 0, 0]
    };
}

describe("GV14 neglected building overlays", () => {
    test("catalog defines 36 overlays (3 climates × 3 strengths × 4 variants) with team: false", () => {
        expect(NEGLECTED_OVERLAY_SPECS).toHaveLength(36);
        for (const s of NEGLECTED_OVERLAY_SPECS) {
            expect(s.team).toBe(false);
        }
    });

    test("all 36 overlays render cleanly with 0 team masks and 0 clipped borders (alpha > 2)", async () => {
        const problems = [];
        for (const spec of NEGLECTED_OVERLAY_SPECS) {
            const dir = path.join(process.cwd(), "art/shared", spec.id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                if (!fs.existsSync(path.join(dir, f))) problems.push(`${spec.id}: missing ${f}`);
            }
            if (fs.existsSync(path.join(dir, "sheet.team.png"))) problems.push(`${spec.id}: unexpected sheet.team.png`);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { errors } = normalizeSpriteConfig(raw);
            if (errors.length) problems.push(`${spec.id}: ${errors.join(", ")}`);
            const m = await measureOverlay(spec.id);
            if (m.clipped > 0) problems.push(`${spec.id}: clipped=${m.clipped}`);
            if (m.visible < 10) problems.push(`${spec.id}: too empty (${m.visible})`);
        }
        expect(problems).toEqual([]);
    });

    test("coverage grows monotonically light < medium < heavy with distinct climate palettes", async () => {
        const avgCov = async (climate, strength) => {
            let sum = 0;
            for (const v of [1, 2, 3, 4]) {
                sum += (await measureOverlay(`n-neglect-${climate}-${strength}-v${v}`)).visible;
            }
            return sum / 4;
        };
        for (const climate of ["temperate", "desert", "winter"]) {
            const l = await avgCov(climate, "light");
            const m = await avgCov(climate, "medium");
            const h = await avgCov(climate, "heavy");
            expect(m).toBeGreaterThan(l);
            expect(h).toBeGreaterThan(m);
        }
        const temp = await measureOverlay("n-neglect-temperate-heavy-v1");
        const desert = await measureOverlay("n-neglect-desert-heavy-v1");
        const winter = await measureOverlay("n-neglect-winter-heavy-v1");
        expect(temp.avg[1]).toBeGreaterThan(temp.avg[0]); // green moss
        expect(desert.avg[0]).toBeGreaterThan(desert.avg[2]); // warm sand
        expect(winter.avg[2]).toBeGreaterThan(winter.avg[0]); // pale frost/icicles
    });
});
