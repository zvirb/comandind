/**
 * GV66 — Headless Playwright + Three.js WebGL renderer for mines that grow:
 *   - `n-mine-growth-pit-<climate>` (temperate, desert, winter): 28 anims x 2 frames
 *   - `n-mine-growth-water`: 4 rising water levels x 4 animated ripple frames
 *   - `n-mine-growth-works-{a,b,c}`: 8 anims (incl. 6-frame turning winding tower
 *     wheel and broken pump/tower states) for UNCC, NALF, and GEC
 *
 * Renders ONE 288x288 (2x supersampled) cell at a time, downsamples to 144x144
 * with alpha-weighted box filter, zeros the outer 2 px border (0 clipped cells
 * in `?debug=roster`), and writes `sheet.png`, `sprite.json`, and `draw.js`
 * under `art/shared/<id>/`.
 *
 * Usage:
 *   node scripts/art/hd/render-hd-mine-growth.mjs [spriteId ...]
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, loadImage } from "canvas";
import {
    MINE_GROWTH_CLIMATES,
    MINE_GROWTH_FACTIONS,
    MINE_GROWTH_FRAME_PX,
    MINE_GROWTH_PIT_ANIMS,
    MINE_GROWTH_WATER_ANIMS,
    MINE_GROWTH_WORKS_ANIMS,
    spriteJsonForMineGrowth
} from "../../../src/data/mineGrowthCatalog.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const SUPERSAMPLE = 2;
const CELL_PX = MINE_GROWTH_FRAME_PX * SUPERSAMPLE;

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
import { createMaterials } from "/hd/materials.mjs";
import {
    buildMineGrowthPitFrame,
    buildMineGrowthWaterFrame,
    buildMineGrowthWorksFrame
} from "/hd/mine-growth-models.mjs";

const materials = createMaterials(THREE);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const colorScene = new THREE.Scene();
colorScene.add(new THREE.HemisphereLight(0xcddaf0, 0x5c5347, 1.18));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.25);
sun.position.set(-10, 16, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { near: 1, far: 48, left: -3.5, right: 3.5, top: 3.5, bottom: -3.5 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.025;
const fill = new THREE.DirectionalLight(0xdce8fa, 0.95);
fill.position.set(-3, 7, 16);
const rim = new THREE.DirectionalLight(0x8bb6ea, 0.52);
rim.position.set(10, 5, 6);
colorScene.add(sun, fill, rim);

const maskScene = new THREE.Scene();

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

window.renderSingleCell = ({ kind, climate, faction, spec, frame, seed, worldSpan, lookY, cellPx, outPx }) => {
    const half = worldSpan / 2;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 80);
    const pitch = Math.PI / 4;
    const dist = 26;
    cam.position.set(0, lookY + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
    cam.lookAt(0, lookY, 0);
    cam.updateProjectionMatrix();

    renderer.setSize(cellPx, cellPx, false);
    if (colorCanvas.width !== cellPx) {
        colorCanvas.width = colorCanvas.height = cellPx;
        maskCanvas.width = maskCanvas.height = cellPx;
    }
    const cCtx = colorCanvas.getContext("2d", { willReadFrequently: true });
    const mCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

    const built = kind === "pit"
        ? buildMineGrowthPitFrame(THREE, { climate, spec, version: frame, seed })
        : kind === "water"
            ? buildMineGrowthWaterFrame(THREE, { spec, frame, seed })
            : buildMineGrowthWorksFrame(THREE, materials, { faction, spec, frame });

    cCtx.clearRect(0, 0, cellPx, cellPx);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    colorScene.add(built.colorGroup);
    renderer.render(colorScene, cam);
    cCtx.drawImage(renderer.domElement, 0, 0);
    colorScene.remove(built.colorGroup);

    mCtx.fillStyle = "#000000";
    mCtx.fillRect(0, 0, cellPx, cellPx);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    maskScene.add(built.maskGroup);
    renderer.render(maskScene, cam);
    mCtx.drawImage(renderer.domElement, 0, 0);
    maskScene.remove(built.maskGroup);

    disposeGroup(built.colorGroup);
    disposeGroup(built.maskGroup);

    const cData = cCtx.getImageData(0, 0, cellPx, cellPx).data;
    const mData = mCtx.getImageData(0, 0, cellPx, cellPx).data;
    const scale = cellPx / outPx;
    const out = new Uint8ClampedArray(outPx * outPx * 4);

    for (let y = 0; y < outPx; y++) {
        const zeroY = y < 2 || y >= outPx - 2;
        for (let x = 0; x < outPx; x++) {
            const di = (y * outPx + x) * 4;
            if (zeroY || x < 2 || x >= outPx - 2) {
                out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0;
                continue;
            }
            let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
            for (let sy = 0; sy < scale; sy++) {
                const py = y * scale + sy;
                for (let sx = 0; sx < scale; sx++) {
                    const px = x * scale + sx;
                    const si = (py * cellPx + px) * 4;
                    const ca = cData[si + 3] / 255;
                    const ma = mData[si] / 255;
                    const a = ma > 0.01 ? Math.pow(ma, 0.9) * ca : (ca > 0.04 ? ca * 0.72 : 0);
                    sr += cData[si] * a;
                    sg += cData[si + 1] * a;
                    sb += cData[si + 2] * a;
                    sa += a;
                    count++;
                }
            }
            const avgA = sa / count;
            if (avgA < 0.02) {
                out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0;
            } else {
                out[di] = Math.min(255, Math.round(sr / sa));
                out[di + 1] = Math.min(255, Math.round(sg / sa));
                out[di + 2] = Math.min(255, Math.round(sb / sa));
                out[di + 3] = Math.min(255, Math.round(avgA * 255));
            }
        }
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outCanvas.height = outPx;
    outCanvas.getContext("2d").putImageData(new ImageData(out, outPx, outPx), 0, 0);
    return outCanvas.toDataURL("image/png");
};
window.ready = true;
</script>`;

const FILES = {
    "/hd/mine-growth-models.mjs": path.join(HERE, "mine-growth-models.mjs"),
    "/hd/materials.mjs": path.join(HERE, "materials.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("${id}");\n`;

const ALL_TARGETS = [
    ...MINE_GROWTH_CLIMATES.map((climate) => ({
        id: `n-mine-growth-pit-${climate}`,
        kind: "pit",
        climate,
        specs: MINE_GROWTH_PIT_ANIMS,
        worldSpan: 3.0,
        lookY: 0.22,
        baseSeed: 4000
    })),
    {
        id: "n-mine-growth-water",
        kind: "water",
        specs: MINE_GROWTH_WATER_ANIMS,
        worldSpan: 3.0,
        lookY: 0.05,
        baseSeed: 8000
    },
    ...MINE_GROWTH_FACTIONS.map((f) => ({
        id: `n-mine-growth-works-${f.prefix}`,
        kind: "works",
        faction: f.prefix,
        specs: MINE_GROWTH_WORKS_ANIMS,
        worldSpan: 4.55,
        lookY: 0.72,
        baseSeed: 12000
    }))
];

const requested = process.argv.slice(2);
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
    page.on("pageerror", (err) => console.error("render-hd-mine-growth pageerror:", err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    for (const target of targets) {
        const t0 = Date.now();
        const maxCols = Math.max(...target.specs.map((s) => s.frames));
        const rows = target.specs.length;
        const sheet = createCanvas(maxCols * MINE_GROWTH_FRAME_PX, rows * MINE_GROWTH_FRAME_PX);
        const sCtx = sheet.getContext("2d");

        for (let row = 0; row < rows; row++) {
            const spec = target.specs[row];
            for (let frame = 0; frame < spec.frames; frame++) {
                // Identical geometry seeds across climates so rock shapes match 1:1
                const seed = target.baseSeed + row * 197;
                const dataUrl = await page.evaluate((arg) => window.renderSingleCell(arg), {
                    kind: target.kind,
                    climate: target.climate,
                    faction: target.faction,
                    spec,
                    frame,
                    seed,
                    worldSpan: target.worldSpan,
                    lookY: target.lookY,
                    cellPx: CELL_PX,
                    outPx: MINE_GROWTH_FRAME_PX
                });
                const img = await loadImage(Buffer.from(dataUrl.split(",")[1], "base64"));
                sCtx.drawImage(img, frame * MINE_GROWTH_FRAME_PX, row * MINE_GROWTH_FRAME_PX);
            }
        }

        const outDir = path.join(ROOT, "art/shared", target.id);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "sheet.png"), sheet.toBuffer("image/png"));
        fs.writeFileSync(path.join(outDir, "sprite.json"), `${JSON.stringify(spriteJsonForMineGrowth(target.kind), null, 2)}\n`);
        fs.writeFileSync(path.join(outDir, "draw.js"), drawFile(target.id));

        const kb = Math.round(fs.statSync(path.join(outDir, "sheet.png")).size / 1024);
        const frames = target.specs.reduce((sum, s) => sum + s.frames, 0);
        console.log(`${target.id}: ${rows} anims, ${frames} frames (${maxCols}x${rows}), ${kb} KB, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
} finally {
    await browser.close();
    server.close();
}
