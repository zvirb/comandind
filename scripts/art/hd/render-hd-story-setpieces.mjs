/**
 * GT12 — Headless Three.js WebGL renderer for the 9 Storyboard I campaign
 * set-piece props under `art/shared/n-story-<id>/`.
 *
 * Usage:
 *   node scripts/art/hd/render-hd-story-setpieces.mjs [all|<id>...]
 *   node scripts/art/hd/render-hd-story-setpieces.mjs --preview <outDir>
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { STORY_SETPIECE_SPECS, spriteJsonForStorySetpiece } from "./story-setpieces-catalog.mjs";
import { getSheetLayout } from "../unitCatalog.js";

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
import { buildStorySetpiece } from "/hd/story-setpieces-models.mjs";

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

window.renderStorySetpiece = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.14));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    dirLight.position.set(-10, 14, -8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    const d = 10;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0xbad0eb, 0.78);
    rim.position.set(10, 8, 12);
    scene.add(rim);

    const built = buildStorySetpiece(THREE, materials, cfg.spec);
    const pivot = new THREE.Group();
    pivot.add(built.root);
    scene.add(pivot);

    const origMats = [];
    built.root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        origMats.push([o, o.material]);
    });

    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), shadowOnlyMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.005;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = cfg.supersample;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 120);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 32, Math.cos(pitch) * 32);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    glCanvas.width = ssW; glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            shadowPlane.visible = false;
            for (const [m, orig] of origMats) m.material = orig;
            built.applyPose(slot.animation, slot.frame, slot.totalFrames);
            renderer.clear(); renderer.render(scene, cam);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            shadowPlane.visible = true;
            for (const [m] of origMats) m.material = shadowOnlyMat;
            renderer.clear(); renderer.render(scene, cam);
            sCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }
    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png")
    };
};

window.renderStoryPreview = async (specs) => {
    const pad = 16, rowH = 196, cardW = 168, maxCols = 6, labelW = 296;
    const sheet = document.createElement("canvas");
    sheet.width = labelW + maxCols * cardW + pad * 2;
    sheet.height = 54 + specs.length * (rowH + 10) + pad;
    const ctx = sheet.getContext("2d");
    ctx.fillStyle = "#1B2027";
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.fillStyle = "#EFEAE0";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("GT12 — Storyboard I Campaign Set-Piece Props & States (Zero Red Cross, Zero Furnace Smoke)", pad, 34);

    specs.forEach((spec, ri) => {
        const y0 = 54 + ri * (rowH + 10);
        ctx.fillStyle = "#262C34";
        ctx.fillRect(pad, y0, sheet.width - pad * 2, rowH);
        ctx.fillStyle = "#EFEAE0";
        ctx.font = "bold 13px sans-serif";
        ctx.fillText(spec.label, pad + 10, y0 + rowH * 0.46);
        ctx.fillStyle = "#9BA5B2";
        ctx.font = "11px sans-serif";
        ctx.fillText(spec.id, pad + 10, y0 + rowH * 0.46 + 18);

        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.18));
        const sun = new THREE.DirectionalLight(0xfff5e4, 2.2);
        sun.position.set(-10, 14, -8); scene.add(sun);
        const rim = new THREE.DirectionalLight(0xbad0eb, 0.85);
        rim.position.set(10, 8, 12); scene.add(rim);

        const built = buildStorySetpiece(THREE, materials, spec);
        built.root.rotation.y = Math.PI * 0.16;
        scene.add(built.root);

        const fw = spec.size[0], fh = spec.size[1];
        const viewW = fw / spec.ppm, viewH = fh / spec.ppm;
        const shiftY = (spec.anchor[1] - 0.5) * viewH;
        const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 120);
        const pitch = (50 * Math.PI) / 180;
        cam.position.set(0, Math.sin(pitch) * 32, Math.cos(pitch) * 32);
        cam.lookAt(0, 0, 0);
        cam.updateProjectionMatrix();

        glCanvas.width = 152; glCanvas.height = 152;
        renderer.setSize(152, 152, false);

        const anims = Object.keys(spec.animations);
        anims.forEach((an, ai) => {
            built.applyPose(an, ai === 2 ? 1 : 0, spec.animations[an].frames);
            renderer.setClearColor(0x000000, 0);
            renderer.clear(); renderer.render(scene, cam);
            const cx = pad + labelW + ai * cardW;
            ctx.fillStyle = an === "full-load" || an === "breached" ? "#192433" : "#4E554B";
            ctx.fillRect(cx, y0 + 8, 156, 156);
            ctx.drawImage(glCanvas, cx + 2, y0 + 10);
            ctx.fillStyle = "#DCE2EA";
            ctx.font = "bold 11px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(an.toUpperCase(), cx + 78, y0 + 182);
            ctx.textAlign = "left";
        });
    });
    return sheet.toDataURL("image/png");
};
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const args = process.argv.slice(2);
    const prevIdx = args.indexOf("--preview");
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
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 1024 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        if (prevIdx >= 0 && args[prevIdx + 1]) {
            const outDir = path.resolve(args[prevIdx + 1]);
            fs.mkdirSync(outDir, { recursive: true });
            const urlPng = await page.evaluate((s) => window.renderStoryPreview(s), STORY_SETPIECE_SPECS);
            const dest = path.join(outDir, "gt12-story-setpieces-states.png");
            saveDataUrl(urlPng, dest);
            console.log("Saved preview:", dest);
            return;
        }

        const targets = args.length === 0 || args[0] === "all"
            ? STORY_SETPIECE_SPECS
            : args.map((arg) => {
                const hit = STORY_SETPIECE_SPECS.find((s) => s.id === arg);
                if (!hit) throw new Error(`Unknown GT12 target: ${arg}`);
                return hit;
            });

        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gt12-hd-"));
        const manifest = [];
        const outDirs = [];
        for (const spec of targets) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForStorySetpiece(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderStorySetpiece(cfg), {
                spec,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1],
                ppm: spec.ppm,
                supersample: 2,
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
                id: spec.id, faction: "neutral",
                frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                supersample: 2, density: 1, cols: layout.cols, rows: layout.rows,
                colorSheet, shadowSheet, teamSheet, outUnitDir, skipCameo: true
            });
            console.log(`Rendered ${spec.id} (${layout.cols}x${layout.rows}, ${spriteJson.size[0]}x${spriteJson.size[1]}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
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
    } finally {
        await browser.close();
        server.close();
    }
}
main().catch((e) => { console.error(e); process.exit(1); });
