/** @jest-environment node */
/**
 * GV138 gate test: verifies EVERY unit and building sprite sheet has zero
 * cut shadows reaching the edge of its cell.
 *
 * - Units: strictly 0 cut shadows across ALL frames (both in `sheet.shadow.png`
 *   when present and in `sheet.png` for legacy/aircraft/turret sheets).
 * - Buildings: checked against the documented baseline fixture until B33 adds
 *   separate building shadow sheets (no NEW building regressions allowed).
 */
import fs from "fs";
import path from "path";
import sharp from "sharp";

const ROOT = path.resolve(__dirname, "../..");
const UNITS_DIR = path.join(ROOT, "art/units");
const BUILDINGS_DIR = path.join(ROOT, "art/buildings");
const BUILDING_BASELINE = new Set(
    JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/buildingShadowBaseline.json"), "utf8"))
);

/** True if any pixel on a cell's outer 1px border is a dark translucent shadow pixel (or any pixel when `anyAlpha` is true). */
function countBorderShadowFrames(data, imgWidth, fw, fh, { anyAlpha = false } = {}) {
    const cols = Math.floor(imgWidth / fw);
    const totalRows = Math.floor((data.length / (imgWidth * 4)) / fh);
    const cut = [];
    for (let r = 0; r < totalRows; r++) {
        for (let c = 0; c < cols; c++) {
            let hit = false;
            const x0 = c * fw;
            const y0 = r * fh;
            const isBad = (idx) => {
                const a = data[idx + 3];
                if (anyAlpha) return a > 0;
                return a > 8 && a < 180 && data[idx] <= 25 && data[idx + 1] <= 25 && data[idx + 2] <= 25;
            };
            for (let x = 0; x < fw && !hit; x++) {
                if (isBad((y0 * imgWidth + x0 + x) * 4) || isBad(((y0 + fh - 1) * imgWidth + x0 + x) * 4)) {
                    hit = true;
                }
            }
            for (let y = 0; y < fh && !hit; y++) {
                if (isBad(((y0 + y) * imgWidth + x0) * 4) || isBad(((y0 + y) * imgWidth + x0 + fw - 1) * 4)) {
                    hit = true;
                }
            }
            if (hit) cut.push(`${r}:${c}`);
        }
    }
    return cut;
}

describe("GV138 shadow-edge audit over all units and buildings", () => {
    test("all unit sheets have zero cut shadows across every frame", async () => {
        const ids = fs.readdirSync(UNITS_DIR)
            .filter((name) => fs.statSync(path.join(UNITS_DIR, name)).isDirectory())
            .sort();
        const failures = [];

        for (const id of ids) {
            const dir = path.join(UNITS_DIR, id);
            const metaPath = path.join(dir, "sprite.json");
            const sheetPath = path.join(dir, "sheet.png");
            if (!fs.existsSync(metaPath) || !fs.existsSync(sheetPath)) continue;
            const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
            const [fw, fh] = meta.size;

            const base = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
            if (meta.shadow) {
                const shadowPath = path.join(dir, "sheet.shadow.png");
                if (!fs.existsSync(shadowPath)) {
                    failures.push(`${id}: shadow=true but sheet.shadow.png is missing`);
                    continue;
                }
                const [sw, sh] = meta.shadowSize;
                const shadow = await sharp(shadowPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
                const cols = Math.floor(base.info.width / fw);
                const rows = Math.floor(base.info.height / fh);
                if (shadow.info.width !== cols * sw || shadow.info.height !== rows * sh) {
                    failures.push(`${id}/sheet.shadow.png is ${shadow.info.width}x${shadow.info.height}, expected ${cols * sw}x${rows * sh}`);
                    continue;
                }
                const shadowCut = countBorderShadowFrames(shadow.data, shadow.info.width, sw, sh, { anyAlpha: true });
                if (shadowCut.length > 0) {
                    failures.push(`${id}/sheet.shadow.png (${shadowCut.length} frames touch edge, e.g. ${shadowCut.slice(0, 4).join(", ")})`);
                }
                continue;
            }

            const baseCut = countBorderShadowFrames(base.data, base.info.width, fw, fh);
            if (baseCut.length > 0) {
                failures.push(`${id}/sheet.png (${baseCut.length} frames, e.g. ${baseCut.slice(0, 4).join(", ")})`);
            }
        }

        expect(failures).toEqual([]);
    }, 120000);

    test("building sheets have no new cut shadows beyond the pre-B33 baseline", async () => {
        const ids = fs.readdirSync(BUILDINGS_DIR)
            .filter((name) => fs.statSync(path.join(BUILDINGS_DIR, name)).isDirectory())
            .sort();
        const regressions = [];

        for (const id of ids) {
            const dir = path.join(BUILDINGS_DIR, id);
            const metaPath = path.join(dir, "sprite.json");
            const sheetPath = path.join(dir, "sheet.png");
            if (!fs.existsSync(metaPath) || !fs.existsSync(sheetPath)) continue;
            const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
            if (meta.shadow) {
                const shadowPath = path.join(dir, "sheet.shadow.png");
                if (!fs.existsSync(shadowPath)) {
                    regressions.push(`${id}: shadow=true but sheet.shadow.png is missing`);
                    continue;
                }
                const [sw, sh] = meta.shadowSize;
                const shadow = await sharp(shadowPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
                const shadowCut = countBorderShadowFrames(shadow.data, shadow.info.width, sw, sh, { anyAlpha: true });
                if (shadowCut.length > 0) regressions.push(`${id}/sheet.shadow.png (${shadowCut.length} cut frames)`);
                continue;
            }
            const [fw, fh] = meta.size;
            const base = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
            const baseCut = countBorderShadowFrames(base.data, base.info.width, fw, fh);
            if (baseCut.length > 0 && !BUILDING_BASELINE.has(id)) {
                regressions.push(`${id}/sheet.png (${baseCut.length} cut frames, not in pre-B33 baseline)`);
            }
        }

        expect(regressions).toEqual([]);
    }, 180000);
});
