/**
 * CV17 — Headless Three.js WebGL renderer for the 8 1950s port/fishing-village
 * buildings (`art/buildings/<id>/`) and neutral car ferry (`art/shared/n-1950-ferry/`),
 * plus both gate previews (`cv17-all-states-preview.png` & `cv17-town-scale-preview.png`).
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, loadImage } from "canvas";
import {
    FERRY_SPEC,
    PORT_VILLAGE_SPECS,
    spriteJsonForFerry,
    spriteJsonForPortBuilding
} from "./civilian-port-village-catalog.mjs";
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
import { buildPortVillageBuilding, buildCarFerry } from "/hd/civilian-port-village-models.mjs";

const glCanvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.40 });

function makeScene(built) {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc8d8e8, 0x4f5f6e, 1.18));
    const dir = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dir.position.set(-16, 22, -12); dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    const d = 14; dir.shadow.camera.left = -d; dir.shadow.camera.right = d; dir.shadow.camera.top = d; dir.shadow.camera.bottom = -d;
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.52); rim.position.set(14, 9, 12); scene.add(rim);
    const pivot = new THREE.Group(); pivot.add(built.root); scene.add(pivot);
    const meshes = [];
    built.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material?.transparent; o.receiveShadow = true; meshes.push({ mesh: o, orig: o.material }); } });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shadowOnlyMat);
    shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = -0.01; shadowPlane.receiveShadow = true; scene.add(shadowPlane);
    return { scene, pivot, meshes, shadowPlane };
}

window.renderBuilding = async (cfg) => {
    const built = buildPortVillageBuilding(THREE, cfg.spec);
    const { scene, pivot, meshes, shadowPlane } = makeScene(built);
    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = 2;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 120);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 38, Math.cos(pitch) * 38); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    glCanvas.width = ssW; glCanvas.height = ssH; renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d");
    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            built.applyState(slot.animation, slot.frame);
            shadowPlane.visible = false;
            for (const x of meshes) x.mesh.material = x.orig;
            renderer.clear(); renderer.render(scene, cam); cCtx.drawImage(glCanvas, c * ssW, r * ssH);
            shadowPlane.visible = true;
            for (const x of meshes) x.mesh.material = shadowOnlyMat;
            renderer.clear(); renderer.render(scene, cam); sCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }
    return { colorSheet: colorSheet.toDataURL("image/png"), shadowSheet: shadowSheet.toDataURL("image/png"), teamSheet: teamSheet.toDataURL("image/png") };
};

window.renderFerry = async (cfg) => {
    const built = buildCarFerry(THREE);
    const { scene, pivot, meshes, shadowPlane } = makeScene(built);
    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = 2;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 120);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 34, Math.cos(pitch) * 34); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    glCanvas.width = ssW; glCanvas.height = ssH; renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d");
    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            built.applyPose(slot.animation, slot.frame, slot.totalFrames);
            shadowPlane.visible = false;
            for (const x of meshes) x.mesh.material = x.orig;
            renderer.clear(); renderer.render(scene, cam); cCtx.drawImage(glCanvas, c * ssW, r * ssH);
            shadowPlane.visible = true;
            for (const x of meshes) x.mesh.material = shadowOnlyMat;
            renderer.clear(); renderer.render(scene, cam); sCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }
    return { colorSheet: colorSheet.toDataURL("image/png"), shadowSheet: shadowSheet.toDataURL("image/png"), teamSheet: teamSheet.toDataURL("image/png") };
};
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function generatePreviews(previewDir) {
    fs.mkdirSync(previewDir, { recursive: true });
    // 1. All 8 buildings in 4 states + ferry facings & ramp
    const W = 1360, H = 1280;
    const c1 = createCanvas(W, H);
    const ctx = c1.getContext("2d");
    ctx.fillStyle = "#1B3548"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ECF2F8"; ctx.font = "bold 20px sans-serif";
    ctx.fillText("CV17: 1950s Fishing Village, Industrial Port, Ferry Port & n-1950-ferry (All 4 States)", 20, 32);

    const states = ["lit", "dark", "damaged", "ruined"];
    let y = 54;
    for (const spec of PORT_VILLAGE_SPECS) {
        const dir = path.join(ROOT, "art/buildings", spec.id);
        const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const [fw, fh] = sj.size;
        ctx.fillStyle = "#D4E4F0"; ctx.font = "bold 13px sans-serif";
        ctx.fillText(`${spec.id} (${spec.width}x${spec.height})`, 20, y + 60);
        states.forEach((st, si) => {
            const col = layout.columns.findIndex((s) => s.animation === st && s.frame === 0);
            const dx = 310 + si * 255;
            ctx.fillStyle = "#264860"; ctx.fillRect(dx, y, 240, 118);
            const sc = Math.min(228 / fw, 104 / fh);
            const dw = fw * sc, dh = fh * sc;
            ctx.drawImage(img, col * fw, 0, fw, fh, dx + (240 - dw) / 2, y + (118 - dh) / 2, dw, dh);
            ctx.fillStyle = "#D0E0EC"; ctx.font = "11px sans-serif"; ctx.fillText(st, dx + 6, y + 112);
        });
        y += 126;
    }

    // Ferry strip at bottom
    const fDir = path.join(ROOT, "art/shared/n-1950-ferry");
    const fsj = JSON.parse(fs.readFileSync(path.join(fDir, "sprite.json"), "utf8"));
    const flayout = getSheetLayout(fsj);
    const fimg = await loadImage(path.join(fDir, "sheet.png"));
    const [ffw, ffh] = fsj.size;
    ctx.fillStyle = "#D4E4F0"; ctx.font = "bold 13px sans-serif";
    ctx.fillText("n-1950-ferry (16 facings, ramp)", 20, y + 90);
    const samples = [
        ["move", 0, 0, "move N"], ["move", 0, 2, "move NE"], ["move", 0, 4, "move E"],
        ["ramp", 1, 2, "ramp down"], ["idle", 0, 6, "idle SE"], ["death", 2, 2, "sinking"]
    ];
    samples.forEach(([anim, fr, row, lbl], i) => {
        const col = flayout.columns.findIndex((s) => s.animation === anim && s.frame === fr);
        const dx = 310 + i * 170;
        ctx.fillStyle = "#264860"; ctx.fillRect(dx, y, 160, 152);
        ctx.drawImage(fimg, col * ffw, row * ffh, ffw, ffh, dx + 8, y + 4, 144, 144);
        ctx.fillStyle = "#D0E0EC"; ctx.font = "11px sans-serif"; ctx.fillText(lbl, dx + 6, y + 146);
    });
    fs.writeFileSync(path.join(previewDir, "cv17-all-states-preview.png"), c1.toBuffer("image/png"));

    // 2. Small coastal port town beside main tank and barracks at 100% and 50% zoom
    const c2 = createCanvas(1280, 680);
    const tctx = c2.getContext("2d");
    tctx.fillStyle = "#284B63"; tctx.fillRect(0, 0, 1280, 680);
    tctx.fillStyle = "#4F6B48"; tctx.fillRect(0, 0, 1280, 420); // land shore
    tctx.fillStyle = "#CBB58A"; tctx.fillRect(0, 412, 1280, 24); // beach strip
    tctx.fillStyle = "#ECF2F8"; tctx.font = "bold 18px sans-serif";
    tctx.fillText("CV17 Coastal Port Town Scale Check — beside UNCC Tank & Barracks (100% & 50% zoom)", 20, 30);

    const drawItem = async (rel, x, y0, scale = 1, animName = null, rowIdx = 0) => {
        const p = path.join(ROOT, rel);
        if (!fs.existsSync(path.join(p, "sheet.png"))) return;
        const sj = JSON.parse(fs.readFileSync(path.join(p, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const colIdx = animName ? Math.max(0, layout.columns.findIndex((s) => s.animation === animName && s.frame === 0)) : 0;
        const im = await loadImage(path.join(p, "sheet.png"));
        const [fw, fh] = sj.size;
        tctx.drawImage(im, colIdx * fw, rowIdx * fh, fw, fh, x, y0, fw * scale, fh * scale);
    };

    // 100% zoom cluster (left/centre)
    await drawItem("art/buildings/n-1950-industrial-port", 30, 190, 1.0, "lit");
    await drawItem("art/buildings/n-1950-ferry-port", 340, 235, 1.0, "lit");
    await drawItem("art/shared/n-1950-ferry", 360, 415, 0.72, "move", 4);
    await drawItem("art/buildings/n-1950-coastguard-station", 590, 280, 1.0, "lit");
    await drawItem("art/buildings/n-1950-small-shipyard", 720, 270, 1.0, "lit");
    await drawItem("art/buildings/n-1950-fishing-smokehouse", 890, 280, 1.0, "lit");
    await drawItem("art/buildings/n-1950-stilt-house", 1020, 370, 1.0, "lit");
    await drawItem("art/buildings/n-1950-stilt-house-b", 1095, 385, 1.0, "lit");
    await drawItem("art/buildings/n-1950-stilt-house-c", 1165, 370, 1.0, "lit");
    await drawItem("art/buildings/a-barracks", 150, 90, 0.9, "idle");
    await drawItem("art/units/a-main-tank", 360, 120, 0.8, "idle");
    tctx.fillStyle = "#E8F0F6"; tctx.font = "12px sans-serif";
    tctx.fillText("100% zoom: Industrial Port, Ferry Port + Ferry, Coastguard, Shipyard, Fishing Village, Barracks & Tank", 24, 650);

    // 50% zoom inset box (top-right)
    tctx.fillStyle = "rgba(18, 30, 40, 0.88)"; tctx.fillRect(860, 48, 395, 195);
    tctx.strokeStyle = "#8EB2CE"; tctx.strokeRect(860, 48, 395, 195);
    tctx.fillStyle = "#4F6B48"; tctx.fillRect(868, 72, 379, 108);
    await drawItem("art/buildings/n-1950-industrial-port", 872, 74, 0.48, "lit");
    await drawItem("art/buildings/n-1950-ferry-port", 1015, 92, 0.48, "lit");
    await drawItem("art/shared/n-1950-ferry", 1025, 165, 0.34, "move", 4);
    await drawItem("art/buildings/n-1950-small-shipyard", 1135, 98, 0.48, "lit");
    await drawItem("art/buildings/n-1950-stilt-house", 1200, 150, 0.48, "lit");
    tctx.fillStyle = "#DCE8F2"; tctx.font = "12px sans-serif"; tctx.fillText("50% zoom comparison", 874, 66);

    fs.writeFileSync(path.join(previewDir, "cv17-town-scale-preview.png"), c2.toBuffer("image/png"));
}

async function main() {
    const args = process.argv.slice(2);
    let previewDir = null;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--preview-dir" && args[i + 1]) previewDir = args[++i];
    }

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
            if (fs.existsSync(f)) { res.writeHead(200, { "Content-Type": "application/javascript" }); fs.createReadStream(f).pipe(res); return; }
        }
        res.writeHead(404); res.end();
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cv17-hd-"));
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    const manifest = [];
    const neutralDirs = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const spec of PORT_VILLAGE_SPECS) {
            const t0 = Date.now();
            const sj = spriteJsonForPortBuilding(spec);
            const layout = getSheetLayout(sj);
            const res = await page.evaluate((cfg) => window.renderBuilding(cfg), {
                spec, frameWidth: sj.size[0], frameHeight: sj.size[1],
                anchorY: sj.anchor[1], ppm: spec.ppm, columns: layout.columns, rows: layout.rows
            });
            const tDir = path.join(tmpDir, spec.id); fs.mkdirSync(tDir, { recursive: true });
            const colorSheet = path.join(tDir, "color.png"); const shadowSheet = path.join(tDir, "shadow.png"); const teamSheet = path.join(tDir, "team.png");
            saveDataUrl(res.colorSheet, colorSheet); saveDataUrl(res.shadowSheet, shadowSheet); saveDataUrl(res.teamSheet, teamSheet);
            const outDir = path.join(ROOT, "art/buildings", spec.id); fs.mkdirSync(outDir, { recursive: true });
            fs.writeFileSync(path.join(outDir, "sprite.json"), JSON.stringify(sj, null, 2) + "\n");
            fs.writeFileSync(path.join(outDir, "draw.js"), `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "buildings");\n`);
            neutralDirs.push(outDir);
            manifest.push({
                id: spec.id, faction: "neutral", frameWidth: sj.size[0], frameHeight: sj.size[1],
                supersample: 2, density: 1, cols: layout.cols, rows: layout.rows,
                colorSheet, shadowSheet, teamSheet, outUnitDir: outDir, skipCameo: true
            });
            console.log(`Rendered building ${spec.id} (${layout.cols}x${layout.rows}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }

        // Render n-1950-ferry
        const t0 = Date.now();
        const fsj = spriteJsonForFerry();
        const flayout = getSheetLayout(fsj);
        const fres = await page.evaluate((cfg) => window.renderFerry(cfg), {
            frameWidth: fsj.size[0], frameHeight: fsj.size[1], anchorY: fsj.anchor[1],
            ppm: FERRY_SPEC.ppm, columns: flayout.columns, rows: flayout.rows
        });
        const fTmp = path.join(tmpDir, FERRY_SPEC.id); fs.mkdirSync(fTmp, { recursive: true });
        const fc = path.join(fTmp, "color.png"); const fsPath = path.join(fTmp, "shadow.png"); const ft = path.join(fTmp, "team.png");
        saveDataUrl(fres.colorSheet, fc); saveDataUrl(fres.shadowSheet, fsPath); saveDataUrl(fres.teamSheet, ft);
        const fOut = path.join(ROOT, "art/shared", FERRY_SPEC.id); fs.mkdirSync(fOut, { recursive: true });
        fs.writeFileSync(path.join(fOut, "sprite.json"), JSON.stringify(fsj, null, 2) + "\n");
        fs.writeFileSync(path.join(fOut, "draw.js"), `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${FERRY_SPEC.id}", undefined, "shared");\n`);
        neutralDirs.push(fOut);
        manifest.push({
            id: FERRY_SPEC.id, faction: "neutral", frameWidth: fsj.size[0], frameHeight: fsj.size[1],
            supersample: 2, density: 1, cols: flayout.cols, rows: flayout.rows,
            colorSheet: fc, shadowSheet: fsPath, teamSheet: ft, outUnitDir: fOut, skipCameo: true
        });
        console.log(`Rendered ferry ${FERRY_SPEC.id} (${flayout.cols}x${flayout.rows}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } finally {
        await browser.close();
        server.close();
    }
    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const d of neutralDirs) {
        const u = path.join(d, "sheet.team.png");
        if (fs.existsSync(u)) fs.unlinkSync(u);
    }
    if (py.status !== 0) process.exit(py.status || 1);
    if (previewDir) await generatePreviews(previewDir);
}
main().catch((e) => { console.error(e); process.exit(1); });
