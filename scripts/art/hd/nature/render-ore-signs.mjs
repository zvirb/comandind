/**
 * Headless Playwright + Three.js WebGL renderer for GV69:
 *  - `n-ore-signs-<climate>`: 64x64, anchor [0.5, 0.5], 22 animations x up to 4 frames
 *    (76 rendered frames per climate across temperate, desert, and winter).
 *
 * Uses the exact 45° oblique camera and upper-left sun (-10, 14, -8) of `quarryCliffs.mjs`.
 * Zeros the outermost 1 px ring on every cell so `?debug=roster?view=shared` reports
 * 0 clipped cells.
 *
 *   node scripts/art/hd/nature/render-ore-signs.mjs [spriteId ...]
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, loadImage } from "canvas";
import { ORE_SIGN_SPECS, SIGN_PX, SIGN_WORLD_SPAN } from "./oreSigns.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SUPERSAMPLE = 2;
const CELL_PX = SIGN_PX * SUPERSAMPLE;
const CLIMATES = ["temperate", "desert", "winter"];
const COLS = Math.max(...ORE_SIGN_SPECS.map((s) => s.frames));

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
import { buildOreSignFrame, SIGN_WORLD_SPAN } from "/oreSigns.mjs";

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const colorScene = new THREE.Scene();
colorScene.add(new THREE.HemisphereLight(0xd2def0, 0x62584a, 1.24));
const sun = new THREE.DirectionalLight(0xfff5e4, 2.15);
sun.position.set(-10, 16, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { near: 1, far: 48, left: -2.2, right: 2.2, top: 2.2, bottom: -2.2 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.015;
const fill = new THREE.DirectionalLight(0xdce8fa, 0.92);
fill.position.set(-3, 7, 16);
const rim = new THREE.DirectionalLight(0x88b4e8, 0.50);
rim.position.set(10, 6, 8);
colorScene.add(sun, fill, rim);

const maskScene = new THREE.Scene();

const half = SIGN_WORLD_SPAN / 2;
const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 80);
const pitch = Math.PI / 4;
const dist = 24;
cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist);
cam.lookAt(0, 0.08, 0);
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

const patchColorCanvas = document.createElement("canvas");
const patchMaskCanvas = document.createElement("canvas");
const propColorCanvas = document.createElement("canvas");
const propMaskCanvas = document.createElement("canvas");

function renderLayer(scene, group, targetCanvas, clearColor, clearAlpha, cellPx) {
    renderer.setClearColor(clearColor, clearAlpha);
    scene.add(group);
    renderer.render(scene, cam);
    const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, cellPx, cellPx);
    ctx.drawImage(renderer.domElement, 0, 0);
    scene.remove(group);
    return ctx.getImageData(0, 0, cellPx, cellPx).data;
}

window.renderSingleCell = ({ climate, spec, frame, seed, cellPx, outPx }) => {
    renderer.setSize(cellPx, cellPx, false);
    for (const cv of [patchColorCanvas, patchMaskCanvas, propColorCanvas, propMaskCanvas]) {
        if (cv.width !== cellPx) cv.width = cv.height = cellPx;
    }

    const { colorGroup, maskGroup } = buildOreSignFrame(THREE, { climate, spec, frame, seed });

    // Separate feathered ground patches from 3D solid props/shadows so patches NEVER render opaque square boxes!
    const patchColorObjs = [];
    const patchMaskObjs = [];
    let hasPatch = false;
    let hasProp = false;
    for (const child of colorGroup.children) {
        if (child.userData?.isGroundPatch) {
            patchColorObjs.push(child);
            hasPatch = true;
        } else if (!child.material?.isShadowMaterial) {
            hasProp = true;
        }
    }
    if (maskGroup) {
        for (const child of maskGroup.children) {
            if (child.userData?.isGroundPatch) patchMaskObjs.push(child);
        }
    }

    // Pass 1: 3D props + ShadowMaterial cast shadows (ground patches hidden!)
    for (const p of patchColorObjs) p.visible = false;
    for (const p of patchMaskObjs) p.visible = false;
    const propC = renderLayer(colorScene, colorGroup, propColorCanvas, 0x000000, 0, cellPx);
    const propM = (maskGroup && hasProp)
        ? renderLayer(maskScene, maskGroup, propMaskCanvas, 0x000000, 1, cellPx)
        : null;

    // Pass 2: Feathered ground patch only (masked by vertex-color alpha in patchMaskObjs!)
    let patchC = null;
    let patchM = null;
    if (hasPatch) {
        for (const child of colorGroup.children) child.visible = Boolean(child.userData?.isGroundPatch);
        if (maskGroup) {
            for (const child of maskGroup.children) child.visible = Boolean(child.userData?.isGroundPatch);
        }
        patchC = renderLayer(colorScene, colorGroup, patchColorCanvas, 0x000000, 0, cellPx);
        patchM = maskGroup
            ? renderLayer(maskScene, maskGroup, patchMaskCanvas, 0x000000, 1, cellPx)
            : null;
    }

    disposeGroup(colorGroup);
    disposeGroup(maskGroup);

    const factor = cellPx / outPx;
    const out = new Uint8ClampedArray(outPx * outPx * 4);

    for (let y = 0; y < outPx; y++) {
        for (let x = 0; x < outPx; x++) {
            const di = (y * outPx + x) * 4;
            // Zero outermost 1 px ring so ?debug=roster?view=shared has 0 clipped cells
            if (x === 0 || y === 0 || x === outPx - 1 || y === outPx - 1) {
                out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0;
                continue;
            }
            let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
            for (let sy = 0; sy < factor; sy++) {
                for (let sx = 0; sx < factor; sx++) {
                    const si = ((y * factor + sy) * cellPx + (x * factor + sx)) * 4;
                    // Bottom layer: feathered ground patch (RGB from patchC, smooth alpha from patchM!)
                    const pA = hasPatch ? (patchM ? patchM[si] / 255 : patchC[si + 3] / 255) : 0;
                    const pR = hasPatch ? patchC[si] : 0;
                    const pG = hasPatch ? patchC[si + 1] : 0;
                    const pB = hasPatch ? patchC[si + 2] : 0;
                    // Top layer: 3D solid props + cast ShadowMaterial shadows
                    const oCA = propC[si + 3] / 255;
                    const oMA = propM ? propM[si] / 255 : 0;
                    const oA = Math.max(oCA, oMA);
                    const oR = propC[si];
                    const oG = propC[si + 1];
                    const oB = propC[si + 2];
                    // Straight alpha-over composite (prop over patch)
                    const outA = oA + pA * (1 - oA);
                    if (outA > 0.001) {
                        sr += oR * oA + pR * pA * (1 - oA);
                        sg += oG * oA + pG * pA * (1 - oA);
                        sb += oB * oA + pB * pA * (1 - oA);
                        sa += outA;
                    }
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
    "/oreSigns.mjs": path.join(HERE, "oreSigns.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("${id}");\n`;

const ALL_TARGETS = CLIMATES.map((climate) => ({ id: `n-ore-signs-${climate}`, climate }));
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
    page.on("pageerror", (err) => console.error("render-ore-signs pageerror:", err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    for (const target of targets) {
        const t0 = Date.now();
        const rows = ORE_SIGN_SPECS.length;
        const sheet = createCanvas(COLS * SIGN_PX, rows * SIGN_PX);
        const sCtx = sheet.getContext("2d");
        const animations = {};
        let frameTotal = 0;

        for (let row = 0; row < rows; row++) {
            const spec = ORE_SIGN_SPECS[row];
            animations[spec.name] = { frames: spec.frames, fps: 1, loop: false };
            for (let frame = 0; frame < spec.frames; frame++) {
                // Identical geometry seeds across climates so silhouettes match 1:1
                const dataUrl = await page.evaluate((arg) => window.renderSingleCell(arg), {
                    climate: target.climate,
                    spec,
                    frame,
                    seed: spec.baseSeed,
                    cellPx: CELL_PX,
                    outPx: SIGN_PX
                });
                const img = await loadImage(Buffer.from(dataUrl.split(",")[1], "base64"));
                sCtx.drawImage(img, frame * SIGN_PX, row * SIGN_PX);
                frameTotal++;
            }
        }

        const png = sheet.toBuffer("image/png");
        const dir = path.join(ROOT, "art/shared", target.id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "sheet.png"), png);
        fs.writeFileSync(path.join(dir, "draw.js"), drawFile(target.id));
        fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify({
            size: [SIGN_PX, SIGN_PX],
            anchor: [0.5, 0.5],
            facings: 1,
            team: false,
            animations
        }, null, 2)}\n`);
        console.log(`${target.id}: ${frameTotal} frames @ ${SIGN_PX}x${SIGN_PX}, ${Math.round(png.length / 1024)} KB (${Date.now() - t0} ms)`);
    }
} finally {
    await browser.close();
    server.close();
}
