/**
 * GV31 — Headless Three.js WebGL renderer for all 36 bespoke First War
 * campaign character sprites under `art/shared/n-char-*`, built on GV30.
 *
 * Camera & lighting match RA02 / GV30 EXACTLY:
 *   - 50° oblique orthographic camera
 *   - Sun light (-8, 12, -8), rim light (8, 6, 8)
 *   - ACESFilmic tone mapping, soft PCF contact shadows
 *   - 4x oversampling (supersample: 4 -> 256x256 per 64x64 cell)
 *   - Strict 2 px outer-ring alpha = 0 check across every frame & facing!
 *
 * Usage:
 *   node scripts/art/hd/characters/render-hd-characters.mjs [all|<id>...]
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { ON_MAP_CHARACTER_SPRITE_SPECS } from "../../characters-1950-data.mjs";
import { getSheetLayout } from "../../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");

const CHAR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    action: Object.freeze({ frames: 4, fps: 6, loop: true })
});

export function spriteJsonForCharacter() {
    return {
        size: [72, 72],
        anchor: [0.46, 0.56],
        facings: 8,
        team: false,
        animations: Object.fromEntries(
            Object.entries(CHAR_ANIMS).map(([k, v]) => [k, { frames: v.frames, fps: v.fps, loop: v.loop }])
        )
    };
}

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p));
}

function resolveTargets(args) {
    if (args.length === 0 || args[0] === "all") return ON_MAP_CHARACTER_SPRITE_SPECS;
    return args.map((arg) => {
        const hit = ON_MAP_CHARACTER_SPRITE_SPECS.find((s) => s.id === arg);
        if (!hit) throw new Error(`Unknown GV31 character sprite: ${arg}`);
        return hit;
    });
}

function buildHarnessHtml() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;"><canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildCharacterRig } from "/hd/characters/character-rig.mjs";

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

window.renderCharacter = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.12));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-8, 12, -8); // Exact RA02 / GV30 sun
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 48;
    const d = 6.5;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.48);
    rim.position.set(8, 6, 8); // Exact RA02 / GV30 rim
    scene.add(rim);

    const built = buildCharacterRig(THREE, materials, cfg.spec);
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
    const shiftX = (0.5 - cfg.anchorX) * viewW;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2 + shiftX, viewW / 2 + shiftX, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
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
            built.applyPose(slot.animation, slot.frame, slot.totalFrames);

            // Pass 1: lit color
            shadowPlane.visible = false;
            for (const [m, orig] of origMats) m.material = orig;
            renderer.clear(); renderer.render(scene, cam);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            // Pass 2: soft contact shadow under fixed HD sun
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
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const targets = resolveTargets(process.argv.slice(2));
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
            const f = path.join(__dirname, "..", urlPath.slice(4));
            if (fs.existsSync(f)) { res.writeHead(200, { "Content-Type": "application/javascript" }); fs.createReadStream(f).pipe(res); return; }
        }
        res.writeHead(404); res.end();
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv31-hd-"));
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    const manifest = [];
    const outDirs = [];
    try {
        const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const spec of targets) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForCharacter();
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderCharacter(cfg), {
                spec,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorX: spriteJson.anchor[0],
                anchorY: spriteJson.anchor[1],
                ppm: 8.8, // Identical pixel-to-world scale to GV30
                supersample: 4, // 4x oversampling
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
                supersample: 4,
                density: 1,
                softShadowBlur: 0.75,
                cols: layout.cols,
                rows: layout.rows,
                colorSheet,
                shadowSheet,
                teamSheet,
                outUnitDir,
                skipCameo: true
            });
            console.log(`Rendered ${spec.id} (${layout.cols}x${layout.rows}, 4x SS) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }
    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const py = spawnSync("python", [path.join(__dirname, "../postprocess-hd.py"), "--manifest", manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const d of outDirs) {
        const u = path.join(d, "sheet.team.png");
        if (fs.existsSync(u)) fs.unlinkSync(u);
    }
    if (py.status !== 0) process.exit(py.status || 1);

    // Clear 2 px outer-ring alpha check (guarantee 0 clip on every frame & facing)
    const pyCheck = spawnSync("python", ["-c", `
import os, sys, json, numpy as np
from PIL import Image
dirs = json.loads(sys.argv[1])
bad = 0
for d in dirs:
    p = os.path.join(d, "sheet.png")
    im = np.array(Image.open(p).convert("RGBA"))
    meta = json.load(open(os.path.join(d, "sprite.json")))
    fw, fh = meta["size"]
    rows = meta["facings"]
    cols = sum(a["frames"] for a in meta["animations"].values())
    hits = 0
    for r in range(rows):
        for c in range(cols):
            cell = im[r*fh:(r+1)*fh, c*fw:(c+1)*fw, 3]
            if cell[:2,:].max() > 0 or cell[-2:,:].max() > 0 or cell[:,:2].max() > 0 or cell[:,-2:].max() > 0:
                hits += 1
    if hits > 0:
        print(f"OUTER-RING NON-ZERO: {os.path.basename(d)} ({hits} cells)")
        bad += 1
print(f"Outer-ring 2px check: {len(dirs) - bad}/{len(dirs)} clean.")
sys.exit(1 if bad else 0)
`, JSON.stringify(outDirs)], { stdio: "inherit" });
    if (pyCheck.status !== 0) process.exit(pyCheck.status || 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
