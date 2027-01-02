/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    GAS_BADGE_ANIMS,
    GAS_BURST_FRAMES,
    GAS_CLOUD_LOOP_FRAMES,
    GAS_CLOUD_MASKS,
    GAS_CLOUD_SHRED_FRAMES,
    GAS_CLOUD_STRENGTHS,
    GAS_CLOUD_VERSIONS,
    GAS_FLASH_FRAMES,
    GAS_FRAME_BADGE,
    GAS_FRAME_CLOUD,
    GAS_FRAME_SOLDIER,
    GAS_FRAME_SOURCE,
    GAS_FRAME_WALL,
    GAS_MAX_ALPHA,
    GAS_SOLDIER_ANIMS,
    GAS_SOURCE_ANIMS,
    GAS_SOURCE_FRAMES,
    GAS_SPRITE_IDS,
    GAS_TYPE_LIST,
    GAS_WALL_CORNERS,
    GAS_WALL_DIRS,
    GAS_WALL_ENDS,
    GAS_WALL_FRAMES,
    GAS_WALL_SPECIALS
} from "../src/data/gasCatalog.js";
import { drawGasCloudTile, drawGasSource, drawGasWall } from "../scripts/art/gasEffects.js";
import { drawGasBadge, drawGasSoldier } from "../scripts/art/gasSoldiers.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");

function renderData(width, height, drawFn) {
    const c = createCanvas(width, height);
    const ctx = c.getContext("2d");
    drawFn(ctx);
    return ctx.getImageData(0, 0, width, height).data;
}

function stats(data, width, height) {
    let maxAlpha = 0;
    let sumAlpha = 0;
    let nonZero = 0;
    let edgeMax = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let weight = 0;
    let greenDom = 0;
    let redBlood = 0;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > maxAlpha) maxAlpha = a;
            sumAlpha += a;
            if (a > 8) {
                nonZero++;
                if (g > r + 4 && g > b + 4) greenDom++;
                if (r > 160 && r > g * 1.6 && r > b * 1.6) redBlood++;
            }
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
                if (a > edgeMax) edgeMax = a;
            }
            if (a > 0) {
                sumR += r * a;
                sumG += g * a;
                sumB += b * a;
                weight += a;
            }
        }
    }
    const px = width * height;
    return {
        maxAlpha: maxAlpha / 255,
        meanAlpha: sumAlpha / (px * 255),
        coverage: nonZero / px,
        edgeMax,
        meanR: weight ? sumR / weight : 0,
        meanG: weight ? sumG / weight : 0,
        meanB: weight ? sumB / weight : 0,
        greenDom,
        redBlood
    };
}

function diffFrames(a, b) {
    let d = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) > 2 || Math.abs(a[i + 1] - b[i + 1]) > 2 || Math.abs(a[i + 2] - b[i + 2]) > 2 || Math.abs(a[i + 3] - b[i + 3]) > 2) {
            d++;
        }
    }
    return d;
}

function edgeDiff(a, b, size, side) {
    let sum = 0;
    for (let k = 0; k < size; k++) {
        const ai = side === "h" ? (k * size + (size - 1)) * 4 : ((size - 1) * size + k) * 4;
        const bi = side === "h" ? (k * size + 0) * 4 : (0 * size + k) * 4;
        const aa = a[ai + 3] / 255;
        const ba = b[bi + 3] / 255;
        sum += (Math.abs(aa - ba) * 255 + Math.abs(a[ai] * aa - b[bi] * ba) + Math.abs(a[ai + 1] * aa - b[bi + 1] * ba) + Math.abs(a[ai + 2] * aa - b[bi + 2] * ba)) / 4;
    }
    return sum / size;
}

describe("GV16: poison gas clouds, C19 rolling gas walls & soldier reactions", () => {
    test("all 13 n-gas-* folders have valid sprite.json, draw.js and shared climate routing", () => {
        expect(GAS_SPRITE_IDS).toHaveLength(13);
        for (const id of GAS_SPRITE_IDS) {
            const dir = path.join(SHARED_DIR, id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(climatesOf(id)).toBeNull();

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);
            expect(expectedFrames(config).length).toBeGreaterThan(0);

            if (id.startsWith("n-gas-cloud-")) {
                expect(config.size).toEqual([GAS_FRAME_CLOUD, GAS_FRAME_CLOUD]);
                for (const m of GAS_CLOUD_MASKS) expect(config.animations[`m${m}`].frames).toBe(GAS_CLOUD_LOOP_FRAMES);
                for (const d of ["e", "w", "n", "s"]) expect(config.animations[`lean-${d}`].frames).toBe(GAS_CLOUD_LOOP_FRAMES);
                expect(config.animations["wall-flow"].frames).toBe(GAS_CLOUD_LOOP_FRAMES);
                expect(config.animations["crater-sink"].frames).toBe(GAS_CLOUD_LOOP_FRAMES);
                expect(config.animations.shred.frames).toBe(GAS_CLOUD_SHRED_FRAMES);
            } else if (id.startsWith("n-gas-join-v")) {
                expect(config.size).toEqual([GAS_FRAME_CLOUD, GAS_FRAME_CLOUD]);
                for (const m of GAS_CLOUD_MASKS) expect(config.animations[`m${m}`].frames).toBe(GAS_CLOUD_LOOP_FRAMES);
            } else if (id === "n-gas-sources") {
                expect(config.size).toEqual([GAS_FRAME_SOURCE, GAS_FRAME_SOURCE]);
                for (const spec of GAS_SOURCE_ANIMS) expect(config.animations[spec.name].frames).toBe(spec.frames);
            } else if (id.startsWith("n-gas-wall-")) {
                expect(config.size).toEqual([GAS_FRAME_WALL, GAS_FRAME_WALL]);
                for (const d of GAS_WALL_DIRS) expect(config.animations[`front-${d}`].frames).toBe(GAS_WALL_FRAMES);
                for (const e of GAS_WALL_ENDS) expect(config.animations[e].frames).toBe(GAS_WALL_FRAMES);
                for (const c of GAS_WALL_CORNERS) expect(config.animations[c].frames).toBe(GAS_WALL_FRAMES);
                for (const s of GAS_WALL_SPECIALS) expect(config.animations[s].frames).toBe(GAS_WALL_FRAMES);
                if (id === "n-gas-wall-town") expect(config.animations.flash.frames).toBe(GAS_FLASH_FRAMES);
                if (id === "n-gas-wall-chlorine") expect(config.animations["crack-jet"].frames).toBe(GAS_WALL_FRAMES);
            } else if (id === "n-gas-badges") {
                expect(config.size).toEqual([GAS_FRAME_BADGE, GAS_FRAME_BADGE]);
                for (const spec of GAS_BADGE_ANIMS) expect(config.animations[spec.name].frames).toBe(spec.frames);
            } else if (id === "n-gas-soldier") {
                expect(config.size).toEqual([GAS_FRAME_SOLDIER, GAS_FRAME_SOLDIER]);
                for (const spec of GAS_SOLDIER_ANIMS) expect(config.animations[spec.name].frames).toBe(spec.frames);
            }
        }
    });

    test("low crystal clouds: 3 strengths, pale blue-grey NEVER green, alpha <= 0.60, seamless 128 Wang pairs", () => {
        let prevMean = 0;
        for (const cfg of GAS_CLOUD_STRENGTHS) {
            const m15f0 = renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: cfg.strength, animation: "m15", frame: 0 }));
            const m15f1 = renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: cfg.strength, animation: "m15", frame: 1 }));
            const st = stats(m15f0, GAS_FRAME_CLOUD, GAS_FRAME_CLOUD);
            expect(st.maxAlpha).toBeLessThanOrEqual(GAS_MAX_ALPHA + 0.005);
            expect(st.maxAlpha).toBeLessThanOrEqual(cfg.maxAlpha + 0.005);
            expect(st.meanAlpha).toBeGreaterThan(prevMean);
            expect(st.meanB).toBeGreaterThan(st.meanG);
            expect(st.greenDom).toBe(0);
            expect(diffFrames(m15f0, m15f1)).toBeGreaterThan(150);
            prevMean = st.meanAlpha;
        }

        // All 128 matching Wang edge pairs on strength 3
        const tiles = new Map();
        for (const m of GAS_CLOUD_MASKS) {
            tiles.set(m, renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: 3, animation: `m${m}`, frame: 0 })));
        }
        let maxSeam = 0;
        for (const a of GAS_CLOUD_MASKS) {
            for (const b of GAS_CLOUD_MASKS) {
                const aTR = (a >> 1) & 1, aBR = (a >> 2) & 1, aBL = (a >> 3) & 1;
                const bTL = b & 1, bTR = (b >> 1) & 1, bBL = (b >> 3) & 1;
                if (aTR === bTL && aBR === bBL) maxSeam = Math.max(maxSeam, edgeDiff(tiles.get(a), tiles.get(b), GAS_FRAME_CLOUD, "h"));
                if (aBL === bTL && aBR === bTR) maxSeam = Math.max(maxSeam, edgeDiff(tiles.get(a), tiles.get(b), GAS_FRAME_CLOUD, "v"));
            }
        }
        expect(maxSeam).toBeLessThan(6.5);

        // 4 joining versions differ visibly
        const vers = GAS_CLOUD_VERSIONS.map((v) => renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: 3, version: v, animation: "m15", frame: 0 })));
        expect(diffFrames(vers[0], vers[1])).toBeGreaterThan(200);
        expect(diffFrames(vers[1], vers[2])).toBeGreaterThan(200);
        expect(diffFrames(vers[2], vers[3])).toBeGreaterThan(200);

        // Shred thins out monotonically from f0 to f5
        const sh0 = stats(renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: 3, animation: "shred", frame: 0, frames: GAS_CLOUD_SHRED_FRAMES })), GAS_FRAME_CLOUD, GAS_FRAME_CLOUD);
        const sh5 = stats(renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: 3, animation: "shred", frame: 5, frames: GAS_CLOUD_SHRED_FRAMES })), GAS_FRAME_CLOUD, GAS_FRAME_CLOUD);
        expect(sh0.meanAlpha).toBeGreaterThan(sh5.meanAlpha * 2);

        // Lean, wall-flow & crater-sink stay clean and never green
        for (const an of ["lean-e", "lean-w", "lean-n", "lean-s", "wall-flow", "crater-sink"]) {
            const st = stats(renderData(GAS_FRAME_CLOUD, GAS_FRAME_CLOUD, (ctx) => drawGasCloudTile(ctx, { strength: 3, animation: an, frame: 0 })), GAS_FRAME_CLOUD, GAS_FRAME_CLOUD);
            expect(st.edgeMax).toBe(0);
            expect(st.greenDom).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.15);
        }
    });

    test("gas sources render cleanly inside borders with zero green on crystal bursts/jets", () => {
        for (const spec of GAS_SOURCE_ANIMS) {
            const f0 = renderData(GAS_FRAME_SOURCE, GAS_FRAME_SOURCE, (ctx) => drawGasSource(ctx, { animation: spec.name, frame: 0, frames: spec.frames }));
            const fMid = renderData(GAS_FRAME_SOURCE, GAS_FRAME_SOURCE, (ctx) => drawGasSource(ctx, { animation: spec.name, frame: Math.floor(spec.frames / 2), frames: spec.frames }));
            const st = stats(fMid, GAS_FRAME_SOURCE, GAS_FRAME_SOURCE);
            expect(st.edgeMax).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.08);
            expect(st.redBlood).toBe(0);
            expect(diffFrames(f0, fMid)).toBeGreaterThan(60);
            if (spec.kind === "crystal") {
                expect(st.greenDom).toBe(0);
            }
        }
        expect(GAS_BURST_FRAMES).toBe(8);
        expect(GAS_SOURCE_FRAMES).toBe(6);
    });

    test("C19 rolling gas walls: 3 distinct colours & silhouettes, alpha <= 0.60, crystal never green", () => {
        const wallStats = {};
        for (const gType of GAS_TYPE_LIST) {
            const frontE = renderData(GAS_FRAME_WALL, GAS_FRAME_WALL, (ctx) => drawGasWall(ctx, gType.id, { animation: "front-e", frame: 0 }));
            const st = stats(frontE, GAS_FRAME_WALL, GAS_FRAME_WALL);
            expect(st.maxAlpha).toBeLessThanOrEqual(GAS_MAX_ALPHA + 0.005);
            expect(st.maxAlpha).toBeLessThanOrEqual(gType.maxAlpha + 0.005);
            expect(st.edgeMax).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.10);
            wallStats[gType.id] = st;

            if (gType.id === "crystal") {
                expect(st.meanB).toBeGreaterThan(st.meanG);
                expect(st.greenDom).toBe(0);
            } else if (gType.id === "chlorine") {
                expect(st.meanR).toBeGreaterThan(st.meanB);
                expect(st.meanG).toBeGreaterThan(st.meanB);
            }

            // All 8 directions, ends, corners & specials draw visibly with clean borders
            for (const an of [...GAS_WALL_DIRS.map((d) => `front-${d}`), ...GAS_WALL_ENDS, ...GAS_WALL_CORNERS, ...GAS_WALL_SPECIALS]) {
                const d = renderData(GAS_FRAME_WALL, GAS_FRAME_WALL, (ctx) => drawGasWall(ctx, gType.id, { animation: an, frame: 1 }));
                const s = stats(d, GAS_FRAME_WALL, GAS_FRAME_WALL);
                expect(s.edgeMax).toBe(0);
                expect(s.coverage).toBeGreaterThan(0.08);
                if (gType.id === "crystal") expect(s.greenDom).toBe(0);
            }
        }
        // Distinct silhouettes/density: chlorine tallest/thickest, town faintest shimmer
        expect(wallStats.chlorine.coverage).toBeGreaterThan(wallStats.crystal.coverage);
        expect(wallStats.crystal.coverage).toBeGreaterThan(wallStats.town.coverage);
        expect(wallStats.town.meanAlpha).toBeLessThan(wallStats.crystal.meanAlpha);

        // Town gas one-flash sequence peaks sharply at frame 1 and clears by frame 5
        const tf1 = stats(renderData(GAS_FRAME_WALL, GAS_FRAME_WALL, (ctx) => drawGasWall(ctx, "town", { animation: "flash", frame: 1, frames: GAS_FLASH_FRAMES })), GAS_FRAME_WALL, GAS_FRAME_WALL);
        const tf5 = stats(renderData(GAS_FRAME_WALL, GAS_FRAME_WALL, (ctx) => drawGasWall(ctx, "town", { animation: "flash", frame: 5, frames: GAS_FLASH_FRAMES })), GAS_FRAME_WALL, GAS_FRAME_WALL);
        expect(tf1.maxAlpha).toBeLessThanOrEqual(GAS_MAX_ALPHA + 0.005);
        expect(tf1.meanAlpha).toBeGreaterThan(tf5.meanAlpha * 2);
    });

    test("soldier badges & 1950s reaction animations have zero blood and animate cleanly", () => {
        for (const spec of GAS_BADGE_ANIMS) {
            const f0 = renderData(GAS_FRAME_BADGE, GAS_FRAME_BADGE, (ctx) => drawGasBadge(ctx, { animation: spec.name, frame: 0, frames: spec.frames }));
            const f2 = renderData(GAS_FRAME_BADGE, GAS_FRAME_BADGE, (ctx) => drawGasBadge(ctx, { animation: spec.name, frame: 2, frames: spec.frames }));
            const st = stats(f0, GAS_FRAME_BADGE, GAS_FRAME_BADGE);
            expect(st.edgeMax).toBe(0);
            expect(st.redBlood).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.15);
            expect(diffFrames(f0, f2)).toBeGreaterThan(10);
        }

        for (const spec of GAS_SOLDIER_ANIMS) {
            const f0 = renderData(GAS_FRAME_SOLDIER, GAS_FRAME_SOLDIER, (ctx) => drawGasSoldier(ctx, { animation: spec.name, frame: 0, frames: spec.frames }));
            const fStep = renderData(GAS_FRAME_SOLDIER, GAS_FRAME_SOLDIER, (ctx) => drawGasSoldier(ctx, { animation: spec.name, frame: Math.max(1, Math.floor(spec.frames / 4)), frames: spec.frames }));
            const st = stats(f0, GAS_FRAME_SOLDIER, GAS_FRAME_SOLDIER);
            expect(st.edgeMax).toBe(0);
            expect(st.redBlood).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.05);
            expect(diffFrames(f0, fStep)).toBeGreaterThan(15);
        }
    });
});
