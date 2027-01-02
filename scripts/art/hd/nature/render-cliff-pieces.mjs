/**
 * Headless Playwright + Three.js WebGL renderer for GV68 + GV115:
 *  - `n-cliff-pieces-<climate>`: 216x216, anchor [0.5, 0.5], 38 animations x 3 versions = 114 frames/climate
 *  - `n-pit-pieces-<climate>`:   216x216, anchor [0.5, 0.5], 62 animations x 3 versions = 186 frames/climate
 *
 * Renders ONE 432x432 (2x supersampled) cell at a time in WebGL to stay strictly
 * within WebGL MAX_VIEWPORT_DIMS across all GPUs/SwiftShader, downsamples to
 * 216x216, zeros the outermost 2 px border (0 clipped cells in ?debug=roster),
 * writes `tiles.json` beside each `sheet.png` (height step, blocked/free, ramp
 * flag, and role for every tile each piece covers), and assembles compact PNG
 * sheets backed by `createRowDrawer`.
 *
 *   node scripts/art/hd/nature/render-cliff-pieces.mjs [spriteId ...]
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, loadImage } from "canvas";
import { buildCanonicalPieceTileTable } from "../../../../src/map/cliffPieceCatalog.js";
import {
    CLIFF_ANIM_SPECS,
    PIECE_PX,
    PIECE_WORLD_SPAN,
    PIT_ANIM_SPECS,
    TILE_PX,
    clipBoxForSpec
} from "./cliffPieces.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SUPERSAMPLE = 2;
const VERSIONS = 3;
const CLIMATES = ["temperate", "desert", "winter"];
const CELL_PX = PIECE_PX * SUPERSAMPLE;
const ANCHOR_PX = PIECE_PX / 2; // 108

function findChromium() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "/opt/ms-playwright/chromium-1255/chrome-linux64/chrome",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
    ].filter(Boolean);
    for (const c of candidates) if (fs.existsSync(c)) return c;
    const msPw = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "ms-playwright") : null;
    if (msPw && fs.existsSync(msPw)) {
        for (const entry of fs.readdirSync(msPw).sort().reverse()) {
            if (!entry.startsWith("chromium-")) continue;
            for (const sub of ["chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-linux64/chrome"]) {
                const full = path.join(msPw, entry, sub);
                if (fs.existsSync(full)) return full;
            }
        }
    }
    return undefined;
}

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { buildCliffPieceFrame, clipBoxForSpec, PIECE_WORLD_SPAN, CAM_LOOK_Y } from "/scripts/art/hd/nature/cliffPieces.mjs";

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.10;

const colorScene = new THREE.Scene();
colorScene.add(new THREE.HemisphereLight(0xd2dff4, 0x5c5347, 1.24));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.30);
// Upper-left slightly forward-left sun lights both west and south stratified faces while keeping east faces in cool shadow
sun.position.set(-10, 16, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(512, 512);
Object.assign(sun.shadow.camera, { near: 1, far: 48, left: -3.5, right: 3.5, top: 3.5, bottom: -3.5 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.025;
const fill = new THREE.DirectionalLight(0xdce8fa, 0.92);
fill.position.set(-3, 7, 16);
const rim = new THREE.DirectionalLight(0x8bb6ea, 0.52);
rim.position.set(10, 6, -6);
colorScene.add(sun, fill, rim);

const maskScene = new THREE.Scene();
const shadowScene = new THREE.Scene();

const half = PIECE_WORLD_SPAN / 2;
const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 80);
const pitch = Math.PI / 4;
const dist = 26;
cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist);
cam.lookAt(0, CAM_LOOK_Y, 0);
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

const colorCanvas = document.createElement("canvas");
const maskCanvas = document.createElement("canvas");
const shadowCanvas = document.createElement("canvas");

window.renderSingleCell = ({ climate, spec, version, seed, cellPx, outPx }) => {
    renderer.setSize(cellPx, cellPx, false);
    if (colorCanvas.width !== cellPx) {
        colorCanvas.width = colorCanvas.height = cellPx;
        maskCanvas.width = maskCanvas.height = cellPx;
        shadowCanvas.width = shadowCanvas.height = cellPx;
    }
    const cCtx = colorCanvas.getContext("2d", { willReadFrequently: true });
    const mCtx = maskCanvas.getContext("2d", { willReadFrequently: true });
    const sCtx = shadowCanvas.getContext("2d", { willReadFrequently: true });

    const built = buildCliffPieceFrame(THREE, { climate, spec, version, seed });
    const clip = clipBoxForSpec(spec);

    // Color pass (transparent background, pure rock + talus)
    cCtx.clearRect(0, 0, cellPx, cellPx);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    colorScene.add(built.colorGroup);
    renderer.render(colorScene, cam);
    cCtx.drawImage(renderer.domElement, 0, 0);
    colorScene.remove(built.colorGroup);

    // Mask pass (unlit silhouette feather mask for rock face + bright lip + talus)
    mCtx.fillStyle = "#000000";
    mCtx.fillRect(0, 0, cellPx, cellPx);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    maskScene.add(built.maskGroup);
    renderer.render(maskScene, cam);
    mCtx.drawImage(renderer.domElement, 0, 0);
    maskScene.remove(built.maskGroup);

    // Shadow pass (unlit ground contact-shadow intensity, composited strictly translucent over map ground)
    sCtx.fillStyle = "#000000";
    sCtx.fillRect(0, 0, cellPx, cellPx);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    shadowScene.add(built.shadowGroup);
    renderer.render(shadowScene, cam);
    sCtx.drawImage(renderer.domElement, 0, 0);
    shadowScene.remove(built.shadowGroup);

    disposeGroup(built.colorGroup);
    disposeGroup(built.maskGroup);
    disposeGroup(built.shadowGroup);

    const cData = cCtx.getImageData(0, 0, cellPx, cellPx).data;
    const mData = mCtx.getImageData(0, 0, cellPx, cellPx).data;
    const sData = sCtx.getImageData(0, 0, cellPx, cellPx).data;
    const scale = cellPx / outPx;
    const out = new Uint8ClampedArray(outPx * outPx * 4);
    const rockAlpha = new Uint8Array(outPx * outPx);
    const shadowRgb = [10, 12, 16];
    const maxShadowAlpha = 0.40;

    for (let y = 0; y < outPx; y++) {
        const zeroY = y < clip.y0 || y >= clip.y1;
        for (let x = 0; x < outPx; x++) {
            const pIdx = y * outPx + x;
            const di = pIdx * 4;
            if (zeroY || x < clip.x0 || x >= clip.x1) {
                out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0;
                continue;
            }
            let sr = 0, sg = 0, sb = 0, sa = 0, rmSum = 0, count = 0;
            for (let sy = 0; sy < scale; sy++) {
                const py = y * scale + sy;
                for (let sx = 0; sx < scale; sx++) {
                    const px = x * scale + sx;
                    const si = (py * cellPx + px) * 4;
                    const ca = cData[si + 3] / 255;
                    const ma = mData[si] / 255;
                    const shA = (sData[si] / 255) * maxShadowAlpha;

                    // Rock layer feathered smoothly by maskGroup
                    const rA = ma > 0.01 ? Math.pow(ma, 0.92) * ca : 0;
                    // Ground contact shadow placed UNDER feathered rock
                    const gA = shA * (1 - rA);
                    const totalA = rA + gA;
                    if (totalA > 0.005) {
                        sr += cData[si] * rA + shadowRgb[0] * gA;
                        sg += cData[si + 1] * rA + shadowRgb[1] * gA;
                        sb += cData[si + 2] * rA + shadowRgb[2] * gA;
                        sa += totalA;
                    }
                    rmSum += rA;
                    count++;
                }
            }
            const avgA = sa / count;
            const avgRockA = rmSum / count;
            rockAlpha[pIdx] = Math.min(255, Math.round(avgRockA * 255));
            if (avgA < 0.018) {
                out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0;
            } else {
                out[di] = Math.min(255, Math.round(sr / sa));
                out[di + 1] = Math.min(255, Math.round(sg / sa));
                out[di + 2] = Math.min(255, Math.round(sb / sa));
                out[di + 3] = Math.min(255, Math.round(avgA * 255));
            }
        }
    }

    // Collect which integer tiles (tx, ty) relative to anchor hold solid rock pixels
    const halfPx = outPx / 2;
    const tileSet = new Set();
    let minY = outPx, maxY = -1;
    let centerMinY = outPx, centerMaxY = -1;
    const cx = outPx / 2;
    for (let y = 0; y < outPx; y++) {
        for (let x = 0; x < outPx; x++) {
            const ra = rockAlpha[y * outPx + x];
            if (ra >= 120) {
                const tx = Math.floor((x - halfPx) / 48);
                const ty = Math.floor((y - halfPx) / 48);
                tileSet.add(tx + "," + ty);
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                if (Math.abs(x - cx) <= 10) {
                    if (y < centerMinY) centerMinY = y;
                    if (y > centerMaxY) centerMaxY = y;
                }
            }
        }
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outCanvas.height = outPx;
    outCanvas.getContext("2d").putImageData(new ImageData(out, outPx, outPx), 0, 0);
    return {
        dataUrl: outCanvas.toDataURL("image/png"),
        rockTiles: Array.from(tileSet),
        metrics: {
            rockMinY: minY <= maxY ? minY : null,
            rockMaxY: minY <= maxY ? maxY : null,
            rockHeight: minY <= maxY ? maxY - minY + 1 : 0,
            centerHeight: centerMinY <= centerMaxY ? centerMaxY - centerMinY + 1 : 0
        }
    };
};
window.ready = true;
</script>`;

const FILES = {
    "/scripts/art/hd/nature/cliffPieces.mjs": path.join(HERE, "cliffPieces.mjs"),
    "/src/map/cliffPieceCatalog.js": path.join(ROOT, "src/map/cliffPieceCatalog.js"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("${id}");\n`;

const ALL_TARGETS = [
    ...CLIMATES.map((climate) => ({ id: `n-cliff-pieces-${climate}`, climate, specs: CLIFF_ANIM_SPECS, baseSeed: 12000 })),
    ...CLIMATES.map((climate) => ({ id: `n-pit-pieces-${climate}`, climate, specs: PIT_ANIM_SPECS, baseSeed: 28000 }))
];

const argv = process.argv.slice(2);
const optVal = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
};
const onlyRows = optVal("--only")?.split(",").filter(Boolean) || null;
const outRoot = optVal("--out") ? path.resolve(optVal("--out")) : path.join(ROOT, "art/shared");
const requested = argv.filter((a, i) => !a.startsWith("--") && !["--only", "--out"].includes(argv[i - 1]));
const targets = requested.length
    ? ALL_TARGETS.filter((t) => requested.includes(t.id))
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
    page.on("pageerror", (err) => console.error("render-cliff-pieces pageerror:", err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    for (const target of targets) {
        const t0 = Date.now();
        const indexed = target.specs.map((spec, row) => ({ spec, row }));
        const picked = onlyRows ? indexed.filter(({ spec }) => onlyRows.includes(spec.name)) : indexed;
        const rows = picked.length;
        const sheet = createCanvas(VERSIONS * PIECE_PX, rows * PIECE_PX);
        const sCtx = sheet.getContext("2d");
        const animations = {};
        const pieceTables = {};

        for (let outRow = 0; outRow < rows; outRow++) {
            const { spec, row } = picked[outRow];
            animations[spec.name] = { frames: VERSIONS, fps: 1, loop: false };
            const table = buildCanonicalPieceTileTable(spec);
            const covered = new Set(table.tiles.map((t) => `${t.tx},${t.ty}`));
            let lastMetrics = null;
            for (let version = 0; version < VERSIONS; version++) {
                // Identical geometry seeds across climates so rock shapes match 1:1
                const seed = target.baseSeed + row * 197;
                const result = await page.evaluate((arg) => window.renderSingleCell(arg), {
                    climate: target.climate,
                    spec,
                    version,
                    seed,
                    cellPx: CELL_PX,
                    outPx: PIECE_PX
                });
                const img = await loadImage(Buffer.from(result.dataUrl.split(",")[1], "base64"));
                sCtx.drawImage(img, version * PIECE_PX, outRow * PIECE_PX);
                for (const key of result.rockTiles) {
                    if (!covered.has(key)) {
                        console.warn(`WARN ${target.id}/${spec.name} v${version}: rock pixel in uncovered tile ${key}`);
                    }
                }
                if (version === 0) lastMetrics = result.metrics;
            }
            pieceTables[spec.name] = table;
            if (["south-2", "south-3", "south-4", "north-3", "d1-south-3", "d2-south-3", "d1-north-3", "d2-north-3"].includes(spec.name)) {
                console.log(`  ${target.id}/${spec.name}: rockH=${lastMetrics.rockHeight}px (center=${lastMetrics.centerHeight}px), tiles=${pieceTables[spec.name].tiles.length} (blocked=${pieceTables[spec.name].blockedCount}, free=${pieceTables[spec.name].freeCount})`);
            }
        }

        const png = sheet.toBuffer("image/png");
        const dir = path.join(outRoot, target.id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "sheet.png"), png);
        fs.writeFileSync(path.join(dir, "draw.js"), drawFile(target.id));
        fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify({
            size: [PIECE_PX, PIECE_PX],
            anchor: [0.5, 0.5],
            facings: 1,
            team: false,
            animations
        }, null, 2)}\n`);
        fs.writeFileSync(path.join(dir, "tiles.json"), `${JSON.stringify({
            spriteId: target.id,
            tilePx: TILE_PX,
            piecePx: PIECE_PX,
            anchor: [0.5, 0.5],
            anchorPx: [ANCHOR_PX, ANCHOR_PX],
            coordConvention: "Tile (tx, ty) covers frame pixel box [anchorPx[0] + tx*tilePx, anchorPx[0] + (tx+1)*tilePx) x [anchorPx[1] + ty*tilePx, anchorPx[1] + (ty+1)*tilePx).",
            pieces: pieceTables
        }, null, 2)}\n`);
        console.log(`${target.id}: ${rows * VERSIONS} frames @ ${PIECE_PX}x${PIECE_PX}, ${Math.round(png.length / 1024)} KB + tiles.json (${Date.now() - t0} ms)`);
    }
} finally {
    await browser.close();
    server.close();
}
