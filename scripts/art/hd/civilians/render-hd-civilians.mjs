/**
 * GV30 — Headless Three.js WebGL renderer for all 96 modular 1950s civilian
 * archetype sprites (24 archetypes x 4 climates) under `art/shared/n-civ-<id>`.
 *
 * Outputs per sprite:
 *   - `sheet.png` (lit HD sprite sheet via `postprocess-hd.py`, fixed HD sun, zero mirroring)
 *   - `sheet.cloth.png` (2-channel non-military cloth-tint mask: R = upper, G = lower+headwear;
 *     skin, hair, boots, props & pale-blue medical armband remain alpha=0 / untouched!)
 *   - `public/assets/cloth-masks/<id>.png` (runtime copy so `?debug=roster` works from `dist/` with zero 404s)
 *   - `sprite.json` (valid `normalizeSpriteConfig`, `team: false`, no `sheet.team.png`)
 *   - `draw.js` (`createSheetDrawer`)
 *
 * Usage:
 *   node scripts/art/hd/civilians/render-hd-civilians.mjs [all|desert|temperate|winter|wetland|<id>...]
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { chromium } from "playwright";
import { CIVILIAN_SPECS, spriteJsonForCivilian } from "./archetypes-catalog.mjs";
import { getSheetLayout } from "../../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { createCanvas, loadImage } = require("canvas");

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p));
}

function resolveTargets(args) {
    if (args.length === 0 || args[0] === "all") return CIVILIAN_SPECS;
    return args.flatMap((arg) => {
        if (["desert", "temperate", "winter", "wetland"].includes(arg)) {
            return CIVILIAN_SPECS.filter((s) => s.climate === arg);
        }
        const hit = CIVILIAN_SPECS.find((s) => s.id === arg);
        if (!hit) throw new Error(`Unknown GV30 target: ${arg}`);
        return [hit];
    });
}

function buildHarnessHtml() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;"><canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildCivilianArchetype } from "/hd/civilians/wardrobe-rig.mjs";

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
const maskUpperMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
const maskLowerMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
const maskOccluderMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

window.renderCivilian = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.12));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-10, 14, -8); // Fixed HD sun angle (M12 — zero mirroring)
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 48;
    const d = 6.5;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.48);
    rim.position.set(8, 6, 8);
    scene.add(rim);

    const built = buildCivilianArchetype(THREE, materials, cfg.spec);
    const pivot = new THREE.Group();
    pivot.add(built.root);
    scene.add(pivot);

    const origMats = [];
    built.root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        origMats.push([o, o.material, o.userData?.clothChannel || null]);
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
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    glCanvas.width = ssW; glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);

    const cols = cfg.columns.length, rows = cfg.rows;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = rows * ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = rows * ssH;
    const clothSheet = document.createElement("canvas"); clothSheet.width = cols * ssW; clothSheet.height = rows * ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d"), clCtx = clothSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            built.applyPose(slot.animation, slot.frame, slot.totalFrames);

            // Pass 1: lit color
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            shadowPlane.visible = false;
            for (const [m, orig] of origMats) m.material = orig;
            renderer.clear(); renderer.render(scene, cam);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            // Pass 2: contact shadow under fixed HD sun
            shadowPlane.visible = true;
            for (const [m] of origMats) m.material = shadowOnlyMat;
            renderer.clear(); renderer.render(scene, cam);
            sCtx.drawImage(glCanvas, c * ssW, r * ssH);

            // Pass 3: crisp 2-channel cloth-tint mask (R=upper, G=lower+headwear, black occluders -> alpha 0)
            renderer.toneMapping = THREE.NoToneMapping;
            shadowPlane.visible = false;
            for (const [m, , ch] of origMats) {
                m.material = ch === "upper" ? maskUpperMat : ch === "lower" ? maskLowerMat : maskOccluderMat;
            }
            renderer.clear(); renderer.render(scene, cam);
            clCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }
    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        clothSheet: clothSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png")
    };
};
</script></body></html>`;
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function writeCleanClothMask(srcPath, targetW, targetH, dstPaths) {
    const img = await loadImage(srcPath);
    const tmp = createCanvas(targetW, targetH);
    const tctx = tmp.getContext("2d");
    tctx.imageSmoothingEnabled = false;
    tctx.drawImage(img, 0, 0, targetW, targetH);
    const imageData = tctx.getImageData(0, 0, targetW, targetH);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        if (d[i + 3] < 128 || (r < 96 && g < 96)) {
            d[i] = 0;
            d[i + 1] = 0;
            d[i + 2] = 0;
            d[i + 3] = 0;
        } else if (r >= g) {
            d[i] = 255;
            d[i + 1] = 0;
            d[i + 2] = 0;
            d[i + 3] = 255;
        } else {
            d[i] = 0;
            d[i + 1] = 255;
            d[i + 2] = 0;
            d[i + 3] = 255;
        }
    }
    tctx.putImageData(imageData, 0, 0);
    const buf = tmp.toBuffer("image/png");
    for (const dst of dstPaths) {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, buf);
    }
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
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv30-hd-"));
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
            const spriteJson = spriteJsonForCivilian(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderCivilian(cfg), {
                spec,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1],
                ppm: 8.8,
                supersample: 2,
                columns: layout.columns,
                rows: layout.rows
            });
            const tDir = path.join(tmpDir, spec.id);
            fs.mkdirSync(tDir, { recursive: true });
            const colorSheet = path.join(tDir, "color.png");
            const shadowSheet = path.join(tDir, "shadow.png");
            const clothRaw = path.join(tDir, "cloth.png");
            const teamSheet = path.join(tDir, "team.png");
            saveDataUrl(res.colorSheet, colorSheet);
            saveDataUrl(res.shadowSheet, shadowSheet);
            saveDataUrl(res.clothSheet, clothRaw);
            saveDataUrl(res.teamSheet, teamSheet);

            const outUnitDir = path.join(ROOT, "art/shared", spec.id);
            fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
            );
            await writeCleanClothMask(
                clothRaw,
                layout.cols * spriteJson.size[0],
                layout.rows * spriteJson.size[1],
                [
                    path.join(outUnitDir, "sheet.cloth.png"),
                    path.join(ROOT, "public/assets/cloth-masks", `${spec.id}.png`)
                ]
            );
            outDirs.push(outUnitDir);
            manifest.push({
                id: spec.id, faction: "neutral",
                frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                supersample: 2, density: 1, cols: layout.cols, rows: layout.rows,
                colorSheet, shadowSheet, teamSheet, outUnitDir, skipCameo: true
            });
            console.log(`Rendered ${spec.id} (${layout.cols}x${layout.rows}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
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
}
main().catch((e) => { console.error(e); process.exit(1); });
