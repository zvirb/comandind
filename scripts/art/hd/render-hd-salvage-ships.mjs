/**
 * GV62 — Headless Three.js WebGL renderer for salvage ships, divers, wreck steps,
 * underwater charge blast and channel buoy under `art/shared/<id>/`, plus
 * DS10 build-menu cameos for the 3 faction salvage vessels.
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { SALVAGE_SPECS, spriteJsonForSalvage } from "./salvage-ships-catalog.mjs";
import { getSheetLayout, spriteJsonForCameo } from "../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe"
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p));
}

function buildHarnessHtml() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;"><canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildSalvageAsset } from "/hd/salvage-ships-models.mjs";

const materials = createMaterials(THREE);
const glCanvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.42 });
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const whiteMaskMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

window.renderSalvage = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x526474, 1.14));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-14, 18, -10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1; dirLight.shadow.camera.far = 64;
    const d = 12;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.50);
    rim.position.set(10, 7, 10);
    scene.add(rim);

    const built = buildSalvageAsset(THREE, materials, cfg.spec);
    const pivot = new THREE.Group();
    pivot.add(built.root);
    scene.add(pivot);

    const meshes = [];
    built.root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        meshes.push({ mesh: o, orig: o.material, isTeam: Boolean(o.userData?.team) });
    });

    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shadowOnlyMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.005;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = 2;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 120);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 34, Math.cos(pitch) * 34);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    glCanvas.width = ssW; glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d"), tCtx = teamSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = (rows > 1 ? Math.PI : 0) - (r / rows) * Math.PI * 2;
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

            if (cfg.spec.team) {
                shadowPlane.visible = false;
                for (const x of meshes) x.mesh.material = x.isTeam ? whiteMaskMat : occluderMat;
                renderer.clear(); renderer.render(scene, cam);
                tCtx.drawImage(glCanvas, c * ssW, r * ssH);
            }
        }
    }

    let cameoColor = null, cameoShadow = null, cameoTeam = null;
    if (cfg.spec.cameo) {
        const cw = 288, ch = 216;
        glCanvas.width = cw; glCanvas.height = ch;
        renderer.setSize(cw, ch, false);
        const cv = new THREE.OrthographicCamera(-6.6, 6.6, 4.95, -4.95, 0.1, 100);
        cv.position.set(10, 9, 14); cv.lookAt(0, 0.9, 0);
        pivot.rotation.y = 0.65;
        built.applyPose("working", 0, 4);

        shadowPlane.visible = false;
        for (const x of meshes) x.mesh.material = x.orig;
        renderer.clear(); renderer.render(scene, cv);
        cameoColor = glCanvas.toDataURL("image/png");

        shadowPlane.visible = true;
        for (const x of meshes) x.mesh.material = shadowOnlyMat;
        renderer.clear(); renderer.render(scene, cv);
        cameoShadow = glCanvas.toDataURL("image/png");

        shadowPlane.visible = false;
        for (const x of meshes) x.mesh.material = x.isTeam ? whiteMaskMat : occluderMat;
        renderer.clear(); renderer.render(scene, cv);
        cameoTeam = glCanvas.toDataURL("image/png");
    }

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png"),
        cameoColor, cameoShadow, cameoTeam
    };
};
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const args = process.argv.slice(2);
    const targets = args.length === 0 || args[0] === "all"
        ? SALVAGE_SPECS
        : args.map((a) => {
            const hit = SALVAGE_SPECS.find((s) => s.id === a);
            if (!hit) throw new Error(`Unknown GV62 target: ${a}`);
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
            if (fs.existsSync(f)) { res.writeHead(200, { "Content-Type": "application/javascript" }); fs.createReadStream(f).pipe(res); return; }
        }
        res.writeHead(404); res.end();
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv62-hd-"));
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    const manifest = [];
    const neutralDirs = [];
    try {
        const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const spec of targets) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForSalvage(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderSalvage(cfg), {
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

            const outUnitDir = path.join(ROOT, "art/shared", spec.id);
            fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
            );
            if (!spec.team) neutralDirs.push(outUnitDir);

            const entry = {
                id: spec.id, faction: spec.faction,
                frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                supersample: 2, density: 1, cols: layout.cols, rows: layout.rows,
                colorSheet, shadowSheet, teamSheet, outUnitDir, skipCameo: !spec.cameo
            };
            if (spec.cameo && res.cameoColor) {
                const cameoColor = path.join(tDir, "cameo_color.png");
                const cameoShadow = path.join(tDir, "cameo_shadow.png");
                const cameoTeam = path.join(tDir, "cameo_team.png");
                saveDataUrl(res.cameoColor, cameoColor);
                saveDataUrl(res.cameoShadow, cameoShadow);
                saveDataUrl(res.cameoTeam, cameoTeam);
                const outCameoDir = path.join(ROOT, "art/cameos", `cameo-${spec.id}`);
                fs.mkdirSync(outCameoDir, { recursive: true });
                fs.writeFileSync(path.join(outCameoDir, "sprite.json"), JSON.stringify(spriteJsonForCameo(), null, 2) + "\n");
                Object.assign(entry, { cameoColor, cameoShadow, cameoTeam, outCameoDir, cameoWidth: 144, cameoHeight: 108 });
            }
            manifest.push(entry);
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
    for (const d of neutralDirs) {
        const u = path.join(d, "sheet.team.png");
        if (fs.existsSync(u)) fs.unlinkSync(u);
    }
    if (py.status !== 0) process.exit(py.status || 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
