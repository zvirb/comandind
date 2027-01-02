/**
 * GV61 — Headless Three.js WebGL HD PBR renderer for all 21 faction ships
 * sinking in 5 ways + shallow/mid/rusty wrecks, plus `n-sea-sink-fx`.
 *
 * Usage:
 *   node scripts/art/hd/render-hd-ship-wrecks.mjs
 *   node scripts/art/hd/render-hd-ship-wrecks.mjs n-sea-sink-a-frigate n-sea-sink-fx
 */

import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    SHIP_WRECK_SPECS,
    SINK_FX_SPEC,
    spriteJsonForShipWreck,
    spriteJsonForSinkFx
} from "./ship-wrecks-catalog.mjs";
import { getSheetLayout } from "../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function findChromiumExecutable() {
    return [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe"
    ].filter(Boolean).find((p) => fs.existsSync(p));
}

function buildHarnessHtml() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;"><canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { buildShipWreckRig, buildSinkFxRig } from "/hd/ship-wrecks-models.mjs";

const glCanvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
renderer.localClippingEnabled = true;
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.34 });

window.renderShipWreck = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc8d8e8, 0x3b5868, 1.22));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-16, 22, -12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    const d = 14;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.52);
    rim.position.set(14, 10, 12);
    scene.add(rim);

    const rig = cfg.spec.kind === "fx" ? buildSinkFxRig(THREE) : buildShipWreckRig(THREE, cfg.spec);
    const pivot = new THREE.Group();
    pivot.add(rig.root);
    scene.add(pivot);

    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shadowOnlyMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    shadowPlane.receiveShadow = true;
    shadowPlane.visible = false;
    scene.add(shadowPlane);

    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = 2;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 140);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 38, Math.cos(pitch) * 38);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    glCanvas.width = ssW; glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d");
    const sCtx = shadowSheet.getContext("2d");

    const clipped = [];
    const probe = document.createElement("canvas");
    probe.width = ssW; probe.height = ssH;
    const pCtx = probe.getContext("2d", { willReadFrequently: true });

    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            rig.applyPose(slot.animation, slot.frame, slot.totalFrames);
            scene.updateMatrixWorld(true);
            rig.updateClipping();

            renderer.clear();
            renderer.render(scene, cam);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            // Check 1px edge clipping
            pCtx.clearRect(0, 0, ssW, ssH);
            pCtx.drawImage(glCanvas, 0, 0);
            const data = pCtx.getImageData(0, 0, ssW, ssH).data;
            let hit = false;
            for (let x = 0; x < ssW && !hit; x++) {
                if (data[x * 4 + 3] > 2 || data[((ssH - 1) * ssW + x) * 4 + 3] > 2) hit = true;
            }
            for (let y = 0; y < ssH && !hit; y++) {
                if (data[y * ssW * 4 + 3] > 2 || data[(y * ssW + ssW - 1) * 4 + 3] > 2) hit = true;
            }
            if (hit) clipped.push(slot.animation + ":" + r + ":" + slot.frame);

            // Empty shadow/team canvases (postprocess expects valid PNG paths)
            sCtx.clearRect(c * ssW, r * ssH, ssW, ssH);
        }
    }

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png"),
        clipped
    };
};
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const allSpecs = [...SHIP_WRECK_SPECS, SINK_FX_SPEC];
    const args = process.argv.slice(2);
    const targets = args.length === 0 || args[0] === "all"
        ? allSpecs
        : args.map((a) => {
            const hit = allSpecs.find((s) => s.id === a);
            if (!hit) throw new Error(`Unknown GV61 target: ${a}`);
            return hit;
        });

    const harnessHtml = buildHarnessHtml();
    const server = http.createServer((req, res) => {
        const urlPath = (req.url || "/").split("?")[0];
        if (urlPath === "/") { res.writeHead(200, { "Content-Type": "text/html" }); res.end(harnessHtml); return; }
        if (urlPath === "/three.module.js" || urlPath === "/three.core.js") {
            res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
            fs.createReadStream(path.join(ROOT, "node_modules/three/build", urlPath.slice(1))).pipe(res); return;
        }
        if (urlPath === "/favicon.ico") { res.writeHead(204); res.end(); return; }
        if (urlPath.startsWith("/hd/")) {
            const f = path.join(__dirname, urlPath.slice(4));
            if (fs.existsSync(f)) { res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" }); fs.createReadStream(f).pipe(res); return; }
        }
        res.writeHead(404); res.end();
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv61-hd-"));
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    const manifest = [];
    const outDirs = [];
    let totalClipped = 0;

    try {
        const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const spec of targets) {
            const t0 = Date.now();
            const spriteJson = spec.kind === "fx" ? spriteJsonForSinkFx() : spriteJsonForShipWreck(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderShipWreck(cfg), {
                spec,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1],
                ppm: spec.ppm,
                columns: layout.columns,
                rows: layout.rows
            });
            const tDir = path.join(tmpDir, spec.id);
            fs.mkdirSync(tDir, { recursive: true });
            const colorSheet = path.join(tDir, "color.png");
            const shadowSheet = path.join(tDir, "shadow.png");
            const teamSheet = path.join(tDir, "team.png");
            saveDataUrl(res.colorSheet, colorSheet);
            saveDataUrl(res.shadowSheet, shadowSheet);
            saveDataUrl(res.teamSheet, teamSheet);

            const outUnitDir = path.join(ROOT, "art/shared", spec.id);
            fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
            );
            outDirs.push(outUnitDir);

            manifest.push({
                id: spec.id,
                faction: "neutral",
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                supersample: 2,
                density: 1,
                cols: layout.cols,
                rows: layout.rows,
                colorSheet,
                shadowSheet,
                teamSheet,
                outUnitDir,
                skipCameo: true
            });
            totalClipped += res.clipped.length;
            const clipNote = res.clipped.length > 0 ? ` CLIPPED=${res.clipped.length} (${res.clipped.slice(0, 4).join(", ")})` : " clipped=0";
            console.log(`Rendered ${spec.id} (${layout.cols}x${layout.rows}, ${spriteJson.size[0]}x${spriteJson.size[1]})${clipNote} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }

    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const d of outDirs) {
        const u = path.join(d, "sheet.team.png");
        if (fs.existsSync(u)) fs.unlinkSync(u);
    }
    if (py.status !== 0) process.exit(py.status || 1);
    if (totalClipped > 0) {
        console.warn(`WARNING: ${totalClipped} clipped cells detected — adjust ppm or canvas size.`);
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
