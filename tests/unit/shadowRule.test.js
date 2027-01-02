/** @jest-environment node */
/**
 * B33 gate test: verifies trees, vehicles, and HD buildings share one unified
 * sun rule (-8, 12, -8), consistent lower-right shadow direction & length per
 * height, soft non-blocking opacity (<= tree shadow 0.36), separate shadow
 * sheets with zero border clipping, and lit (shaded) building team-colour masks.
 */
import fs from "fs";
import path from "path";
import sharp from "sharp";

const ROOT = path.resolve(__dirname, "../..");

function parseSunPosition(source) {
    const match = source.match(/\.position\.set\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g);
    if (!match) return null;
    for (const call of match) {
        const nums = call.match(/-?\d+(?:\.\d+)?/g).map(Number);
        // Key sun is always in upper-left (-x, +y, -z)
        if (nums[0] < 0 && nums[1] > 0 && nums[2] < 0) return nums;
    }
    return null;
}

function parseShadowOpacity(source) {
    const m = source.match(/ShadowMaterial\(\s*\{[^}]*opacity:\s*(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : null;
}

function shadowMetricsFromBuffer(data, w, h, ax, ay, { shadowOnly = false } = {}) {
    const cx = w * ax;
    const cy = h * ay;
    const dists = [];
    let maxAlpha = 0;
    let borderAlpha = 0;

    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const a = data[i + 3];
            if (shadowOnly) {
                if (a > 0 && (x === 0 || y === 0 || x === w - 1 || y === h - 1)) {
                    borderAlpha = Math.max(borderAlpha, a);
                }
                if (a <= 12) continue;
            } else {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                if (!(a > 12 && a < 180 && r <= 24 && g <= 24 && b <= 24)) continue;
                if (x < cx || y < cy - h * 0.15) continue;
            }
            if (a > maxAlpha) maxAlpha = a;
            const dx = x - cx;
            const dy = y - cy;
            if (dx > 0 || dy > 0) dists.push({ dx, dy, d: Math.hypot(dx, dy) });
        }
    }
    if (dists.length === 0) return null;
    dists.sort((p, q) => q.d - p.d);
    const top = dists.slice(0, Math.max(1, Math.floor(dists.length / 50)));
    const mx = top.reduce((s, p) => s + p.dx, 0) / top.length;
    const my = top.reduce((s, p) => s + p.dy, 0) / top.length;
    const azCompass = (90 + (Math.atan2(my, mx) * 180) / Math.PI + 360) % 360;
    return { dx: mx, dy: my, len: Math.hypot(mx, my), azCompass, maxAlpha, borderAlpha, count: dists.length };
}

function bodyHeightAboveAnchor(data, w, h, ax, ay) {
    let minY = h;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] >= 180) {
                if (y < minY) minY = y;
                break;
            }
        }
    }
    return minY < h ? h * ay - minY : 0;
}

describe("B33 unified sun and shadow rule", () => {
    const UNIFIED_SUN = [-8, 12, -8];

    test("trees, RA02, vehicles, and buildings all render under the exact same sun (-8, 12, -8)", () => {
        const scripts = [
            "scripts/art/hd/nature/render-nature.mjs",
            "scripts/art/hd/nature/render-ra02.mjs",
            "scripts/art/hd/render-hd-units.mjs",
            "scripts/art/hd/render-hd-buildings.mjs"
        ];
        for (const rel of scripts) {
            const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
            expect({ rel, sun: parseSunPosition(src) }).toEqual({ rel, sun: UNIFIED_SUN });
        }

        const treeOpacity = parseShadowOpacity(fs.readFileSync(path.join(ROOT, "scripts/art/hd/nature/render-nature.mjs"), "utf8"));
        const bldOpacity = parseShadowOpacity(fs.readFileSync(path.join(ROOT, "scripts/art/hd/render-hd-buildings.mjs"), "utf8"));
        expect(treeOpacity).toBeCloseTo(0.36, 2);
        expect(bldOpacity).toBeLessThanOrEqual(treeOpacity);

        // Exact analytical ground shadow rule from (-8, 12, -8): azimuth 135 deg SE, length/height = sqrt(128)/12
        const gx = -UNIFIED_SUN[0] / UNIFIED_SUN[1];
        const gz = -UNIFIED_SUN[2] / UNIFIED_SUN[1];
        const groundAzimuth = (90 + (Math.atan2(gz, gx) * 180) / Math.PI) % 360;
        expect(groundAzimuth).toBeCloseTo(135, 5);
        expect(Math.hypot(gx, gz)).toBeCloseTo(Math.SQRT2 * (8 / 12), 5);
    });

    test("building team-colour mask shader uses lit MeshStandardMaterial instead of flat MeshBasicMaterial", () => {
        const src = fs.readFileSync(path.join(ROOT, "scripts/art/hd/render-hd-buildings.mjs"), "utf8");
        expect(src).toMatch(/teamMat\s*=\s*isTeam\s*\?\s*new THREE\.MeshStandardMaterial\(/);
        expect(src).not.toMatch(/teamMat\s*=\s*isTeam\s*\?\s*new THREE\.MeshBasicMaterial\(/);
    });

    test("sample trees, vehicles, and buildings follow SE direction, proportional length, and tree-safe opacity", async () => {
        const samples = [
            { kind: "tree", id: "n-trees-temperate", dir: "art/shared/n-trees-temperate", shadowOnly: false },
            { kind: "tree", id: "n-trees-winter", dir: "art/shared/n-trees-winter", shadowOnly: false },
            { kind: "vehicle", id: "a-main-tank", dir: "art/units/a-main-tank", shadowOnly: true },
            { kind: "vehicle", id: "a-builder", dir: "art/units/a-builder", shadowOnly: true },
            { kind: "building", id: "a-hq", dir: "art/buildings/a-hq", shadowOnly: true, minRatio: 0.55, maxAz: 165, checkLitTeam: true },
            { kind: "building", id: "c-hq", dir: "art/buildings/c-hq", shadowOnly: true, minRatio: 0.72, checkLitTeam: true },
            { kind: "building", id: "a-1950-guard-tower", dir: "art/buildings/a-1950-guard-tower", shadowOnly: true, minRatio: 0.90 },
            { kind: "building", id: "n-1950-desert-house-1", dir: "art/buildings/n-1950-desert-house-1", shadowOnly: true, minRatio: 0.90 }
        ];

        for (const s of samples) {
            const absDir = path.join(ROOT, s.dir);
            const meta = JSON.parse(fs.readFileSync(path.join(absDir, "sprite.json"), "utf8"));
            const [fw, fh] = meta.size;
            const [ax, ay] = meta.anchor;
            const bodyImg = await sharp(path.join(absDir, "sheet.png"))
                .extract({ left: 0, top: 0, width: fw, height: fh })
                .ensureAlpha().raw().toBuffer();
            const hVis = bodyHeightAboveAnchor(bodyImg, fw, fh, ax, ay);
            expect(hVis).toBeGreaterThan(10);

            if (s.shadowOnly) {
                expect(meta.shadow).toBe(true);
                const [sw, sh] = meta.shadowSize;
                const [sax, say] = meta.shadowAnchor;
                const scale = meta.shadowScale ?? 0.5;
                const shImg = await sharp(path.join(absDir, "sheet.shadow.png"))
                    .extract({ left: 0, top: 0, width: sw, height: sh })
                    .ensureAlpha().raw().toBuffer();
                const m = shadowMetricsFromBuffer(shImg, sw, sh, sax, say, { shadowOnly: true });
                expect(m).not.toBeNull();
                expect(m.borderAlpha).toBe(0);
                // SE quadrant (lower-right)
                expect(m.azCompass).toBeGreaterThanOrEqual(95);
                expect(m.azCompass).toBeLessThanOrEqual(165);
                if (s.kind === "building") {
                    expect(m.maxAlpha).toBeLessThanOrEqual(92);
                    expect((m.len / scale) / hVis).toBeGreaterThanOrEqual(s.minRatio);
                }
            } else {
                const m = shadowMetricsFromBuffer(bodyImg, fw, fh, ax, ay, { shadowOnly: false });
                expect(m).not.toBeNull();
                expect(m.azCompass).toBeGreaterThanOrEqual(95);
                expect(m.azCompass).toBeLessThanOrEqual(165);
            }

            if (s.checkLitTeam) {
                const teamImg = await sharp(path.join(absDir, "sheet.team.png"))
                    .extract({ left: 0, top: 0, width: fw, height: fh })
                    .ensureAlpha().raw().toBuffer();
                let minLum = 255;
                let maxLum = 0;
                for (let i = 0; i < teamImg.length; i += 4) {
                    if (teamImg[i + 3] < 200) continue;
                    const lum = 0.299 * teamImg[i] + 0.587 * teamImg[i + 1] + 0.114 * teamImg[i + 2];
                    if (lum < minLum) minLum = lum;
                    if (lum > maxLum) maxLum = lum;
                }
                // Lit team mask has clear directional light-to-shade spread (not flat 255 paper)
                expect(maxLum - minLum).toBeGreaterThan(25);
            }
        }
    }, 60000);
});
