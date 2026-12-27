/**
 * Headless Playwright + Three.js WebGL renderer for RA04 (v2):
 *  - `n-cliffs-<climate>`: 64x64, anchor [0.5, 0.5] (8 px skirt around 48x48 tile),
 *    102 frames/climate (81 valid 8-neighbor codes + 4 graded ramps).
 *  - `n-quarry-<climate>`: 48x48, anchor [0, 0], 152 frames/climate
 *    (14 bench masks, 14 deep masks, flat/deep floors, 3-stage x 4-lane ramps,
 *    haul-track overlays, and embedded steel/copper/concrete wall & floor seams).
 *
 * Outputs compact PNG sheets backed by `createRowDrawer` from `scripts/art/sliceSheet.js`.
 *
 *   node scripts/art/hd/nature/render-quarry-cliffs.mjs [spriteId ...]
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, Image } from "canvas";
import {
    CLIFF_PX,
    TILE_PX,
    cliffCodeToAnimName,
    listValidCliffCodes
} from "./quarryCliffs.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SUPERSAMPLE = 2;
const CLIMATES = ["temperate", "desert", "winter"];

const TWO_VERSION_CODES = new Set([0, 5, 10, 80, 160, 59, 206, 157, 103, 70, 140, 35, 25]);
const CLIFF_RAMP_NAMES = ["ramp-south", "ramp-north", "ramp-east", "ramp-west"];

const CLIFF_ANIMS = [
    ...listValidCliffCodes().map((code) => ({
        name: cliffCodeToAnimName(code),
        code,
        count: TWO_VERSION_CODES.has(code) ? 2 : 1,
        isRamp: false
    })),
    ...CLIFF_RAMP_NAMES.map((name) => ({
        name,
        code: null,
        count: 2,
        isRamp: true
    }))
];

const MASK_LIST = Array.from({ length: 14 }, (_, i) => i + 1);
const QUARRY_ANIMS = [
    ...MASK_LIST.map((m) => [`bench-m${m}`, 2, "quarry"]),
    ["bench-flat", 4, "quarry"],
    ...MASK_LIST.map((m) => [`deep-m${m}`, 2, "quarry"]),
    ["deep-floor", 4, "quarry"],
    ["haul-track", 4, "quarry"],
    ["ramp-north", 12, "quarry"],
    ["ramp-south", 12, "quarry"],
    ["ramp-east", 12, "quarry"],
    ["ramp-west", 12, "quarry"],
    ...["steel", "copper", "concrete"].flatMap((res) => [
        [`seam-${res}-wall`, 6, "seam", res, "wall"],
        [`seam-${res}-floor`, 6, "seam", res, "floor"]
    ])
];

function findChromium() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "/opt/ms-playwright/chromium-1255/chrome-linux64/chrome",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser"
    ].filter(Boolean);
    for (const c of candidates) if (fs.existsSync(c)) return c;
    return undefined;
}

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { buildCliffTileFrame, buildQuarryTileFrame, buildSeamFrame } from "/quarryCliffs.mjs";

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

function makeScene(isColor) {
    const scene = new THREE.Scene();
    if (isColor) {
        scene.add(new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 0.98));
        const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
        sun.position.set(-10, 14, -8);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        Object.assign(sun.shadow.camera, { near: 1, far: 48, left: -3.0, right: 3.0, top: 3.0, bottom: -3.0 });
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.01;
        const rim = new THREE.DirectionalLight(0x88b4e8, 0.65);
        rim.position.set(10, 6, 10);
        scene.add(sun, rim);
    }
    return scene;
}

const cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 80);
const pitch = Math.PI / 4;
const dist = 24;
cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist);
cam.lookAt(0, 0, 0);
cam.updateProjectionMatrix();

function disposeGroup(group) {
    if (!group) return;
    const seenGeo = new Set();
    const seenMat = new Set();
    group.traverse((o) => {
        if (o.isMesh) {
            if (!seenGeo.has(o.geometry)) { seenGeo.add(o.geometry); o.geometry.dispose(); }
            if (!seenMat.has(o.material)) { seenMat.add(o.material); o.material.dispose(); }
        }
    });
}

window.renderSheetBatch = ({ jobs, cellPx, cols, rows }) => {
    renderer.setSize(cellPx, cellPx, false);
    const colorSheet = document.createElement("canvas");
    colorSheet.width = cols * cellPx;
    colorSheet.height = rows * cellPx;
    const cCtx = colorSheet.getContext("2d");

    const maskSheet = document.createElement("canvas");
    maskSheet.width = cols * cellPx;
    maskSheet.height = rows * cellPx;
    const mCtx = maskSheet.getContext("2d");
    mCtx.fillStyle = "#ffffff";
    mCtx.fillRect(0, 0, maskSheet.width, maskSheet.height);

    const colorScene = makeScene(true);
    const maskScene = makeScene(false);

    for (const job of jobs) {
        const built = job.kind === "cliff"
            ? buildCliffTileFrame(THREE, job)
            : job.kind === "seam"
                ? buildSeamFrame(THREE, job)
                : buildQuarryTileFrame(THREE, job);

        renderer.setClearColor(0x000000, job.opaque ? 1 : 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        colorScene.add(built.colorGroup);
        renderer.render(colorScene, cam);
        cCtx.drawImage(renderer.domElement, job.col * cellPx, job.row * cellPx);
        colorScene.remove(built.colorGroup);

        if (built.maskGroup) {
            renderer.setClearColor(0x000000, 1);
            renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
            renderer.toneMapping = THREE.NoToneMapping;
            maskScene.add(built.maskGroup);
            renderer.render(maskScene, cam);
            mCtx.drawImage(renderer.domElement, job.col * cellPx, job.row * cellPx);
            maskScene.remove(built.maskGroup);
        }

        disposeGroup(built.colorGroup);
        disposeGroup(built.maskGroup);
    }

    return {
        color: colorSheet.toDataURL("image/png"),
        mask: maskSheet.toDataURL("image/png")
    };
};
window.ready = true;
</script>`;

function dataUrlToImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = Buffer.from(url.split(",")[1], "base64");
    });
}

function shouldClipCliffPixel(x, y, meta) {
    if (x === 0 || x === CLIFF_PX - 1 || y === 0 || y === CLIFF_PX - 1) return true;
    if (meta.clipW && x < 8) return true;
    if (meta.clipE && x >= 56) return true;
    if (meta.clipN && y < 8) return true;
    if (meta.clipS && y >= 56) return true;
    if (meta.seDiag && x >= 48 && y >= 48 && (x + y > 111)) return true;
    if (meta.nwDiag && x < 16 && y < 16 && (x + y < 16)) return true;
    if (meta.swDiag && x < 16 && y >= 48 && (y - x > 48)) return true;
    if (meta.neDiag && x >= 48 && y < 16 && (y - x < -47)) return true;
    return false;
}

function combineAndDownsample(colorImg, maskImg, cols, rows, cellPx, outPx, jobMetaByCell) {
    const rawW = cols * cellPx;
    const rawH = rows * cellPx;
    const cCanvas = createCanvas(rawW, rawH);
    const cCtx = cCanvas.getContext("2d");
    cCtx.drawImage(colorImg, 0, 0);
    const cData = cCtx.getImageData(0, 0, rawW, rawH).data;

    const mCanvas = createCanvas(rawW, rawH);
    const mCtx = mCanvas.getContext("2d");
    mCtx.drawImage(maskImg, 0, 0);
    const mData = mCtx.getImageData(0, 0, rawW, rawH).data;

    const outCanvas = createCanvas(cols * outPx, rows * outPx);
    const outCtx = outCanvas.getContext("2d");
    const outImg = outCtx.createImageData(cols * outPx, rows * outPx);
    const dst = outImg.data;
    const scale = cellPx / outPx;
    const outW = cols * outPx;

    for (let ry = 0; ry < rows; ry++) {
        for (let rx = 0; rx < cols; rx++) {
            const meta = jobMetaByCell.get(`${ry},${rx}`);
            if (!meta) continue;
            for (let y = 0; y < outPx; y++) {
                const isBorderY = y === 0 || y === outPx - 1;
                for (let x = 0; x < outPx; x++) {
                    const isBorder = isBorderY || x === 0 || x === outPx - 1;
                    const di = ((ry * outPx + y) * outW + (rx * outPx + x)) * 4;
                    if ((meta.zeroBorder && isBorder) || (meta.cliffClip && shouldClipCliffPixel(x, y, meta))) {
                        dst[di] = dst[di + 1] = dst[di + 2] = dst[di + 3] = 0;
                        continue;
                    }
                    let sr = 0;
                    let sg = 0;
                    let sb = 0;
                    let sa = 0;
                    let count = 0;
                    for (let sy = 0; sy < scale; sy++) {
                        const py = ry * cellPx + y * scale + sy;
                        for (let sx = 0; sx < scale; sx++) {
                            const px = rx * cellPx + x * scale + sx;
                            const si = (py * rawW + px) * 4;
                            const a = meta.opaque ? 1 : (mData[si] / 255) * (cData[si + 3] / 255);
                            sr += cData[si] * a;
                            sg += cData[si + 1] * a;
                            sb += cData[si + 2] * a;
                            sa += a;
                            count++;
                        }
                    }
                    const avgA = sa / count;
                    if (meta.opaque) {
                        dst[di] = Math.min(255, Math.round(sr / count));
                        dst[di + 1] = Math.min(255, Math.round(sg / count));
                        dst[di + 2] = Math.min(255, Math.round(sb / count));
                        dst[di + 3] = 255;
                    } else if (avgA < 0.015) {
                        dst[di] = dst[di + 1] = dst[di + 2] = dst[di + 3] = 0;
                    } else {
                        dst[di] = Math.min(255, Math.round(sr / sa));
                        dst[di + 1] = Math.min(255, Math.round(sg / sa));
                        dst[di + 2] = Math.min(255, Math.round(sb / sa));
                        dst[di + 3] = Math.min(255, Math.round(avgA * 255));
                    }
                }
            }
        }
    }
    outCtx.putImageData(outImg, 0, 0);
    return outCanvas.toBuffer("image/png");
}

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("${id}");\n`;

const FILES = {
    "/quarryCliffs.mjs": path.join(HERE, "quarryCliffs.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

function buildCliffSpec(climate) {
    const jobs = [];
    const animations = {};
    const meta = new Map();
    const cols = 2; // max 2 versions per row matches createRowDrawer cleanly!
    CLIFF_ANIMS.forEach((entry, row) => {
        animations[entry.name] = { frames: entry.count, fps: 1, loop: false };
        const c = entry.code;
        let clipMeta;
        if (entry.isRamp) {
            const horiz = entry.name === "ramp-east" || entry.name === "ramp-west";
            clipMeta = {
                opaque: false,
                cliffClip: true,
                clipW: !horiz,
                clipE: !horiz,
                clipN: horiz,
                clipS: horiz,
                nwDiag: false,
                neDiag: false,
                seDiag: false,
                swDiag: false
            };
        } else {
            const n = (c & 1) !== 0;
            const e = (c & 2) !== 0;
            const s = (c & 4) !== 0;
            const w = (c & 8) !== 0;
            clipMeta = {
                opaque: false,
                cliffClip: true,
                clipN: n,
                clipE: e,
                clipS: s,
                clipW: w,
                nwDiag: !n && !w && (c & 16) !== 0,
                neDiag: !n && !e && (c & 32) !== 0,
                seDiag: !s && !e && (c & 64) !== 0,
                swDiag: !s && !w && (c & 128) !== 0
            };
        }
        for (let version = 0; version < entry.count; version++) {
            // Identical geometry seed across all 3 climates!
            const seed = entry.isRamp ? 4500 + row * 197 : 2000 + c * 31;
            jobs.push({
                kind: "cliff",
                climate,
                variant: entry.name,
                code: c,
                version,
                row,
                col: version,
                opaque: false,
                seed
            });
            meta.set(`${row},${version}`, clipMeta);
        }
    });
    return { tilePx: CLIFF_PX, anchor: [0.5, 0.5], cols, rows: CLIFF_ANIMS.length, jobs, animations, meta };
}

function buildQuarrySpec(climate, cIdx) {
    const jobs = [];
    const animations = {};
    const meta = new Map();
    const cols = 12; // ramp-* has 12 frames (stage 0..2 x lane 0..3)
    QUARRY_ANIMS.forEach((entry, row) => {
        const [name, count, kind, resource, placement] = entry;
        animations[name] = { frames: count, fps: 1, loop: false };
        const isSeam = kind === "seam";
        const isFlatFloor = name === "bench-flat" || name === "deep-floor";
        const opaque = isFlatFloor;
        for (let frame = 0; frame < count; frame++) {
            if (isSeam) {
                const state = Math.floor(frame / 2);
                const version = frame % 2;
                jobs.push({
                    kind: "seam",
                    climate,
                    resource,
                    placement,
                    state,
                    version,
                    row,
                    col: frame,
                    opaque: false,
                    seed: 9000 + cIdx * 71 + row * 211
                });
                meta.set(`${row},${frame}`, { opaque: false, zeroBorder: true });
            } else {
                jobs.push({
                    kind: "quarry",
                    climate,
                    animation: name,
                    frame,
                    row,
                    col: frame,
                    opaque,
                    seed: 5000 + row * 263
                });
                meta.set(`${row},${frame}`, { opaque, zeroBorder: false });
            }
        }
    });
    return { tilePx: TILE_PX, anchor: [0, 0], cols, rows: QUARRY_ANIMS.length, jobs, animations, meta };
}

const ALL_TARGETS = [
    ...CLIMATES.map((c) => [`n-cliffs-${c}`, () => buildCliffSpec(c)]),
    ...CLIMATES.map((c, idx) => [`n-quarry-${c}`, () => buildQuarrySpec(c, idx)])
];
const requested = process.argv.slice(2);
const targets = requested.length
    ? ALL_TARGETS.filter(([id]) => requested.includes(id))
    : ALL_TARGETS;
if (targets.length === 0) throw new Error(`No matching targets: ${requested.join(", ")}`);

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const browser = await chromium.launch({
    headless: true,
    executablePath: findChromium(),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
    const page = await browser.newPage();
    page.on("pageerror", (err) => console.error("render-quarry-cliffs pageerror:", err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    for (const [id, makeSpec] of targets) {
        const spec = makeSpec();
        const cellPx = spec.tilePx * SUPERSAMPLE;
        const t0 = Date.now();
        // Batch rows for n-cliffs (85 rows x 2 cols x 128 px = 256 x 10880 -> fine, ~2.8M px)
        const raw = await page.evaluate((arg) => window.renderSheetBatch(arg), {
            jobs: spec.jobs,
            cellPx,
            cols: spec.cols,
            rows: spec.rows
        });
        const [colorImg, maskImg] = await Promise.all([dataUrlToImage(raw.color), dataUrlToImage(raw.mask)]);
        const png = combineAndDownsample(colorImg, maskImg, spec.cols, spec.rows, cellPx, spec.tilePx, spec.meta);
        const dir = path.join(ROOT, "art/shared", id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "sheet.png"), png);
        fs.writeFileSync(path.join(dir, "draw.js"), drawFile(id));
        fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify({
            size: [spec.tilePx, spec.tilePx],
            anchor: spec.anchor,
            facings: 1,
            team: false,
            animations: spec.animations
        }, null, 2)}\n`);
        console.log(`${id}: ${spec.jobs.length} frames @ ${spec.tilePx}x${spec.tilePx}, ${Math.round(png.length / 1024)} KB (${Date.now() - t0} ms)`);
    }
} finally {
    await browser.close();
    server.close();
}
