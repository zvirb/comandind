/**
 * Headless Playwright + Three.js WebGL renderer for GT13 changed-ground overlays
 * and track/footprint strips. Outputs compact PNG sprite sheets backed by
 * `createRowDrawer` from `scripts/art/sliceSheet.js` (no Python deps needed).
 *
 *   node scripts/art/hd/nature/render-changed-ground.mjs [spriteId ...]
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, Image } from "canvas";
import {
    CHANGED_GROUND_CLIMATES,
    CHANGED_GROUND_FRAMES,
    CHANGED_GROUND_OVERLAYS,
    CHANGED_GROUND_OVERLAY_SIZE,
    CHANGED_GROUND_STRENGTHS,
    CHANGED_GROUND_TRACK_SIZE,
    CHANGED_GROUND_VERSIONS,
    FOOTPRINT_DENSITIES,
    TRACK_ANIMATIONS,
    TRACK_SHAPES,
    TRACK_SURFACES,
    TRACK_VEHICLES,
    changedGroundSpriteId
} from "../../../../src/rendering/changedGroundCatalog.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SUPERSAMPLE = 2;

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
import { buildChangedGroundFrame, buildTrackStripFrame } from "/changedGround.mjs";

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

function makeScene(isColor) {
    const scene = new THREE.Scene();
    if (isColor) {
        scene.add(new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 0.96));
        const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
        sun.position.set(-10, 14, -8);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        Object.assign(sun.shadow.camera, { near: 1, far: 48, left: -3.5, right: 3.5, top: 3.5, bottom: -3.5 });
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.01;
        const rim = new THREE.DirectionalLight(0x88b4e8, 0.65);
        rim.position.set(10, 6, 10);
        scene.add(sun, rim);
    }
    return scene;
}

function makeCamera(sizeTiles) {
    const halfW = sizeTiles * 0.5;
    const halfH = sizeTiles * 0.5;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 80);
    const pitch = Math.PI / 4;
    const dist = 24;
    cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    return cam;
}

function disposeGroup(group) {
    const seenGeo = new Set();
    const seenMat = new Set();
    group.traverse((o) => {
        if (o.isMesh) {
            if (!seenGeo.has(o.geometry)) { seenGeo.add(o.geometry); o.geometry.dispose(); }
            if (!seenMat.has(o.material)) { seenMat.add(o.material); o.material.dispose(); }
        }
    });
}

window.renderSheetBatch = ({ mode, jobs, cellPx, cols, rows }) => {
    renderer.setSize(cellPx, cellPx, false);
    const colorSheet = document.createElement("canvas");
    colorSheet.width = cols * cellPx;
    colorSheet.height = rows * cellPx;
    const cCtx = colorSheet.getContext("2d");

    const maskSheet = document.createElement("canvas");
    maskSheet.width = cols * cellPx;
    maskSheet.height = rows * cellPx;
    const mCtx = maskSheet.getContext("2d");

    const colorScene = makeScene(true);
    const maskScene = makeScene(false);

    for (const job of jobs) {
        const built = mode === "overlay"
            ? buildChangedGroundFrame(THREE, job)
            : buildTrackStripFrame(THREE, job);
        const cam = makeCamera(built.sizeTiles);

        // Color pass (ACFilmic + sRGB)
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        colorScene.add(built.colorGroup);
        renderer.render(colorScene, cam);
        cCtx.drawImage(renderer.domElement, job.col * cellPx, job.row * cellPx);
        colorScene.remove(built.colorGroup);

        // Mask pass (unlit linear coverage weight in [0, 1])
        renderer.setClearColor(0x000000, 1);
        renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
        renderer.toneMapping = THREE.NoToneMapping;
        maskScene.add(built.maskGroup);
        renderer.render(maskScene, cam);
        mCtx.drawImage(renderer.domElement, job.col * cellPx, job.row * cellPx);
        maskScene.remove(built.maskGroup);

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

function combineAndDownsample(colorImg, maskImg, cols, rows, cellPx, outPx) {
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
            for (let y = 0; y < outPx; y++) {
                // Guarantee clean transparent 1 px outer perimeter (0 clipped cells, zero square edges)
                const isBorderY = y === 0 || y === outPx - 1;
                for (let x = 0; x < outPx; x++) {
                    const isBorder = isBorderY || x === 0 || x === outPx - 1;
                    const di = ((ry * outPx + y) * outW + (rx * outPx + x)) * 4;
                    if (isBorder) {
                        dst[di] = dst[di + 1] = dst[di + 2] = dst[di + 3] = 0;
                        continue;
                    }
                    let sumR = 0;
                    let sumG = 0;
                    let sumB = 0;
                    let sumA = 0;
                    let samples = 0;
                    for (let sy = 0; sy < scale; sy++) {
                        const py = ry * cellPx + y * scale + sy;
                        for (let sx = 0; sx < scale; sx++) {
                            const px = rx * cellPx + x * scale + sx;
                            const si = (py * rawW + px) * 4;
                            const a = (mData[si] / 255) * (cData[si + 3] / 255);
                            sumR += cData[si] * a;
                            sumG += cData[si + 1] * a;
                            sumB += cData[si + 2] * a;
                            sumA += a;
                            samples++;
                        }
                    }
                    const avgA = sumA / samples;
                    if (avgA < 0.015) {
                        dst[di] = dst[di + 1] = dst[di + 2] = dst[di + 3] = 0;
                    } else {
                        dst[di] = Math.min(255, Math.round(sumR / sumA));
                        dst[di + 1] = Math.min(255, Math.round(sumG / sumA));
                        dst[di + 2] = Math.min(255, Math.round(sumB / sumA));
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
    "/changedGround.mjs": path.join(HERE, "changedGround.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

function buildOverlayJobs(climate, climateIdx) {
    const jobs = [];
    const animations = {};
    CHANGED_GROUND_OVERLAYS.forEach((overlay, row) => {
        animations[overlay] = { frames: CHANGED_GROUND_FRAMES, fps: 1, loop: false };
        for (let strength = 0; strength < CHANGED_GROUND_STRENGTHS; strength++) {
            for (let version = 0; version < CHANGED_GROUND_VERSIONS; version++) {
                const col = strength * CHANGED_GROUND_VERSIONS + version;
                jobs.push({
                    climate,
                    overlay,
                    strength,
                    version,
                    row,
                    col,
                    seed: 10000 + climateIdx * 3137 + row * 419 + version * 79
                });
            }
        }
    });
    return { mode: "overlay", outPx: CHANGED_GROUND_OVERLAY_SIZE, cols: CHANGED_GROUND_FRAMES, rows: CHANGED_GROUND_OVERLAYS.length, jobs, animations };
}

function buildTrackJobs() {
    const jobs = [];
    const animations = {};
    let row = 0;
    TRACK_SURFACES.forEach((surface, sIdx) => {
        TRACK_VEHICLES.forEach((vehicle, vIdx) => {
            TRACK_SHAPES.forEach((shape, shIdx) => {
                const name = `${surface}-${vehicle}-${shape}`;
                animations[name] = { frames: CHANGED_GROUND_VERSIONS, fps: 1, loop: false };
                for (let version = 0; version < CHANGED_GROUND_VERSIONS; version++) {
                    jobs.push({
                        surface,
                        kind: vehicle,
                        shapeOrDensity: shape,
                        version,
                        row,
                        col: version,
                        seed: 50000 + sIdx * 4099 + vIdx * 701 + shIdx * 131 + version * 37
                    });
                }
                row++;
            });
        });
        FOOTPRINT_DENSITIES.forEach((density, dIdx) => {
            const name = `${surface}-footprints-${density}`;
            animations[name] = { frames: CHANGED_GROUND_VERSIONS, fps: 1, loop: false };
            for (let version = 0; version < CHANGED_GROUND_VERSIONS; version++) {
                jobs.push({
                    surface,
                    kind: "footprints",
                    shapeOrDensity: density,
                    version,
                    row,
                    col: version,
                    seed: 70000 + sIdx * 3083 + dIdx * 541 + version * 43
                });
            }
            row++;
        });
    });
    if (row !== TRACK_ANIMATIONS.length) throw new Error(`Expected ${TRACK_ANIMATIONS.length} track rows, got ${row}`);
    return { mode: "track", outPx: CHANGED_GROUND_TRACK_SIZE, cols: CHANGED_GROUND_VERSIONS, rows: row, jobs, animations };
}

const ALL_TARGETS = [
    ...CHANGED_GROUND_CLIMATES.map((c, idx) => [changedGroundSpriteId(c), () => buildOverlayJobs(c, idx)]),
    ["ground-tracks", buildTrackJobs]
];
const requested = process.argv.slice(2);
const targets = requested.length
    ? ALL_TARGETS.filter(([id]) => requested.includes(id))
    : ALL_TARGETS;
if (targets.length === 0) throw new Error(`No matching targets for: ${requested.join(", ")}`);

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
    page.on("pageerror", (err) => console.error("render-changed-ground pageerror:", err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    for (const [id, makeSpec] of targets) {
        const spec = makeSpec();
        const cellPx = spec.outPx * SUPERSAMPLE;
        const t0 = Date.now();
        const raw = await page.evaluate((arg) => window.renderSheetBatch(arg), {
            mode: spec.mode,
            jobs: spec.jobs,
            cellPx,
            cols: spec.cols,
            rows: spec.rows
        });
        const [colorImg, maskImg] = await Promise.all([dataUrlToImage(raw.color), dataUrlToImage(raw.mask)]);
        const png = combineAndDownsample(colorImg, maskImg, spec.cols, spec.rows, cellPx, spec.outPx);
        const dir = path.join(ROOT, "art/shared", id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "sheet.png"), png);
        fs.writeFileSync(path.join(dir, "draw.js"), drawFile(id));
        fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify({
            size: [spec.outPx, spec.outPx],
            anchor: [0.5, 0.5],
            facings: 1,
            team: false,
            animations: spec.animations
        }, null, 2)}\n`);
        console.log(`${id}: ${spec.jobs.length} frames @ ${spec.outPx}x${spec.outPx}, ${Math.round(png.length / 1024)} KB (${Date.now() - t0} ms)`);
    }
} finally {
    await browser.close();
    server.close();
}
