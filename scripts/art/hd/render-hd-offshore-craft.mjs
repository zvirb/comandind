/**
 * Headless Three.js WebGL HD PBR renderer for 1950s amphibious offshore craft
 * (`a-tanker-barge`, `b-offshore-oil-rig`, `b-tanker-barge`, `c-offshore-oil-rig`, `c-tanker-barge`).
 *
 * Usage:
 *   node scripts/art/hd/render-hd-offshore-craft.mjs --only b-offshore-oil-rig --preview <path.png>
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { OFFSHORE_CRAFT_SPECS, spriteJsonForOffshoreCraft } from "./offshore-craft-catalog.mjs";
import { getSheetLayout, spriteJsonForCameo } from "../unitCatalog.js";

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
import { buildOffshoreCraft } from "/hd/offshore-craft-models.mjs";

const glCanvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.42 });
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const whiteMaskMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

window.renderOffshoreCraft = async (cfg) => {
    const isRig = cfg.spec.role === "offshore-oil-rig";
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc8d8e8, 0x4e5246, 1.18));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    dirLight.position.set(-14, 22, -12); dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    const d = 11;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.55);
    rim.position.set(12, 10, 12); scene.add(rim);

    const built = buildOffshoreCraft(THREE, cfg.spec);
    const pivot = new THREE.Group(); pivot.add(built.root); scene.add(pivot);

    const meshes = [];
    built.root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = !o.material?.transparent;
        o.receiveShadow = true;
        meshes.push({ mesh: o, orig: o.material, isTeam: Boolean(o.userData?.team) });
    });

    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), shadowOnlyMat);
    shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = -0.01;
    shadowPlane.receiveShadow = true; scene.add(shadowPlane);

    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = 2;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 120);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 34, Math.cos(pitch) * 34);
    cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();

    glCanvas.width = ssW; glCanvas.height = ssH; renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d"), tCtx = teamSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            built.applyPose(slot.animation, slot.frame, slot.totalFrames);

            shadowPlane.visible = false;
            for (const x of meshes) x.mesh.material = x.orig;
            renderer.clear(); renderer.render(scene, cam);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            shadowPlane.visible = true;
            for (const x of meshes) x.mesh.material = shadowOnlyMat;
            renderer.clear(); renderer.render(scene, cam);
            sCtx.drawImage(glCanvas, c * ssW, r * ssH);

            shadowPlane.visible = false;
            for (const x of meshes) x.mesh.material = x.isTeam ? whiteMaskMat : occluderMat;
            renderer.clear(); renderer.render(scene, cam);
            tCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }

    // DS10 cameo (heroic 3/4 broadside — rigs shown deployed & pumping with glowing flare)
    const cw = 288, ch = 216;
    glCanvas.width = cw; glCanvas.height = ch; renderer.setSize(cw, ch, false);
    const span = isRig ? 5.2 : 4.6;
    const cv = new THREE.OrthographicCamera(-span, span, span * 0.75, -span * 0.75, 0.1, 100);
    cv.position.set(14, isRig ? 11 : 10, 9); cv.lookAt(0, isRig ? 1.85 : 1.35, 0);
    pivot.rotation.y = 0.22;
    if (isRig) built.applyPose("pump", 1, 3);
    else built.applyPose("idle", 1, 2);

    shadowPlane.visible = false;
    for (const x of meshes) x.mesh.material = x.orig;
    renderer.clear(); renderer.render(scene, cv);
    const cameoColor = glCanvas.toDataURL("image/png");

    shadowPlane.visible = true;
    for (const x of meshes) x.mesh.material = shadowOnlyMat;
    renderer.clear(); renderer.render(scene, cv);
    const cameoShadow = glCanvas.toDataURL("image/png");

    shadowPlane.visible = false;
    for (const x of meshes) x.mesh.material = x.isTeam ? whiteMaskMat : occluderMat;
    renderer.clear(); renderer.render(scene, cv);
    const cameoTeam = glCanvas.toDataURL("image/png");

    // Preview contact sheet
    const pw = 1480, ph = 820;
    const prev = document.createElement("canvas"); prev.width = pw; prev.height = ph;
    const pCtx = prev.getContext("2d");
    pCtx.fillStyle = "#173247"; pCtx.fillRect(0, 0, pw, ph);
    pCtx.fillStyle = "#EBF2F7"; pCtx.font = "bold 20px sans-serif";
    pCtx.fillText(cfg.spec.name + " (" + cfg.spec.id + ") - Amphibious HD PBR Craft", 24, 34);
    pCtx.font = "13px sans-serif"; pCtx.fillStyle = "#ACC4D6";
    pCtx.fillText(isRig ? "16 facings, 7 animations (idle/move/fire/death/deploy/pump/harvest), wheeled/pontoon (NO hover skirt), DS10 cameo" : "16 facings, 5 animations (idle/move/load/unload/death), wheeled/pontoon (NO hover skirt), DS10 cameo", 24, 56);

    const drawCell = (src, colIdx, rowIdx, dx, dy, dw, dh, label) => {
        pCtx.fillStyle = "#204664"; pCtx.fillRect(dx, dy, dw, dh);
        pCtx.strokeStyle = "rgba(180,210,235,0.28)"; pCtx.strokeRect(dx, dy, dw, dh);
        pCtx.drawImage(src, colIdx * ssW, rowIdx * ssH, ssW, ssH, dx, dy, dw, dh);
        pCtx.fillStyle = "#E2EDF6"; pCtx.font = "12px sans-serif"; pCtx.fillText(label, dx + 6, dy + dh - 8);
    };

    const firstColOf = (anim) => cfg.columns.findIndex((x) => x.animation === anim);
    const topStrip = isRig
        ? [["idle", 0, "idle (folded)"], ["move", 1, "move (f1)"], ["deploy", 1, "deploy (f1)"], ["deploy", 2, "deploy (f2)"], ["pump", 1, "pump (flare)"], ["death", 2, "death (f2)"]]
        : [["idle", 0, "idle (empty)"], ["idle", 1, "idle (full)"], ["move", 1, "move (f1)"], ["load", 0, "load (f0)"], ["unload", 1, "unload (f1)"], ["death", 2, "death (f2)"]];
    topStrip.forEach(([a, f, lbl], i) => {
        drawCell(colorSheet, Math.max(0, firstColOf(a) + f), 2, 24 + i * 238, 78, 224, 196, lbl);
    });
    const refCol = isRig ? Math.max(0, firstColOf("pump") + 1) : Math.max(0, firstColOf("idle") + 1);
    [[0, "N"], [2, "NE"], [4, "E"], [6, "SE"], [8, "S"], [12, "W"]].forEach(([r, lbl], i) => {
        drawCell(colorSheet, refCol, r, 24 + i * 238, 294, 224, 196, "facing " + lbl);
    });
    drawCell(teamSheet, refCol, 2, 24, 514, 224, 196, "team mask (NE)");
    const cameoImg = new Image(); cameoImg.src = cameoColor;
    await new Promise((r) => { cameoImg.onload = r; });
    pCtx.fillStyle = "#204664"; pCtx.fillRect(268, 514, 288, 216);
    pCtx.drawImage(cameoImg, 268, 514, 288, 216);
    pCtx.fillStyle = "#E2EDF6"; pCtx.fillText("DS10 cameo (2x)", 276, 720);
    drawCell(colorSheet, refCol, 4, 580, 514, 96, 84, "100%");
    drawCell(colorSheet, refCol, 4, 696, 514, 48, 42, "50%");

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png"),
        cameoColor, cameoShadow, cameoTeam,
        preview: prev.toDataURL("image/png")
    };
};
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const args = process.argv.slice(2);
    let only = null, previewPath = null;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--only" && args[i + 1]) only = args[++i];
        else if (args[i] === "--preview" && args[i + 1]) previewPath = args[++i];
    }
    const targets = only ? OFFSHORE_CRAFT_SPECS.filter((s) => s.id === only) : OFFSHORE_CRAFT_SPECS;
    if (!targets.length) throw new Error(`Unknown offshore craft target: ${only}`);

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
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "offshore-hd-"));
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    const manifest = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const spec of targets) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForOffshoreCraft(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderOffshoreCraft(cfg), {
                spec, frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1], ppm: spec.ppm, columns: layout.columns, rows: layout.rows
            });
            const tDir = path.join(tmpDir, spec.id);
            fs.mkdirSync(tDir, { recursive: true });
            const colorSheet = path.join(tDir, "color.png");
            const shadowSheet = path.join(tDir, "shadow.png");
            const teamSheet = path.join(tDir, "team.png");
            saveDataUrl(res.colorSheet, colorSheet);
            saveDataUrl(res.shadowSheet, shadowSheet);
            saveDataUrl(res.teamSheet, teamSheet);

            if (previewPath && res.preview) {
                fs.mkdirSync(path.dirname(previewPath), { recursive: true });
                saveDataUrl(res.preview, previewPath);
            }

            const outUnitDir = path.join(ROOT, "art/units", spec.id);
            fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}");\n`
            );

            const cameoColor = path.join(tDir, "cameo_color.png");
            const cameoShadow = path.join(tDir, "cameo_shadow.png");
            const cameoTeam = path.join(tDir, "cameo_team.png");
            saveDataUrl(res.cameoColor, cameoColor);
            saveDataUrl(res.cameoShadow, cameoShadow);
            saveDataUrl(res.cameoTeam, cameoTeam);
            const outCameoDir = path.join(ROOT, "art/cameos", `cameo-${spec.id}`);
            fs.mkdirSync(outCameoDir, { recursive: true });
            fs.writeFileSync(path.join(outCameoDir, "sprite.json"), JSON.stringify(spriteJsonForCameo(), null, 2) + "\n");

            manifest.push({
                id: spec.id, faction: spec.faction,
                frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                supersample: 2, density: 1, cols: layout.cols, rows: layout.rows,
                colorSheet, shadowSheet, teamSheet, outUnitDir,
                skipCameo: false, cameoColor, cameoShadow, cameoTeam, outCameoDir,
                cameoWidth: 144, cameoHeight: 108
            });
            console.log(`Rendered ${spec.id} (${layout.cols}x${layout.rows}, ${spriteJson.size[0]}x${spriteJson.size[1]}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }
    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (py.status !== 0) process.exit(py.status || 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
