/**
 * GV57 — Headless Three.js WebGL renderer for shrubs, tall grass, reeds,
 * bamboo, flowers, crops, vines and loose FX (`art/shared/n-plant-<slug>/`).
 *
 * Usage:
 *   node scripts/art/hd/render-hd-plants-small.mjs [all|<id>...] [--preview <outDir>]
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { PLANTS_SMALL_SPECS, spriteJsonForSmallPlant } from "./plants-small-catalog.mjs";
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

function parseArgs(argv) {
    let previewDir = null;
    const ids = [];
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--preview" && argv[i + 1]) previewDir = path.resolve(argv[++i]);
        else ids.push(argv[i]);
    }
    const targets = ids.length === 0 || ids[0] === "all"
        ? PLANTS_SMALL_SPECS
        : ids.map((id) => {
            const hit = PLANTS_SMALL_SPECS.find((s) => s.id === id);
            if (!hit) throw new Error(`Unknown GV57 target: ${id}`);
            return hit;
        });
    return { targets, previewDir };
}

function buildHarnessHtml() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;"><canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildSmallPlantAsset } from "/hd/plants-small-models.mjs";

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

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.36 });

window.renderSmallPlant = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.15));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.15);
    dirLight.position.set(-10, 14, -8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 48;
    const d = 6.5;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.45);
    rim.position.set(8, 6, 8);
    scene.add(rim);

    const built = buildSmallPlantAsset(THREE, materials, cfg.spec);
    scene.add(built.root);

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

    const cols = cfg.columns.length;
    const colorSheet = document.createElement("canvas"); colorSheet.width = cols * ssW; colorSheet.height = ssH;
    const shadowSheet = document.createElement("canvas"); shadowSheet.width = cols * ssW; shadowSheet.height = ssH;
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d");

    for (let c = 0; c < cols; c++) {
        const slot = cfg.columns[c];
        built.applyPose(slot.animation, slot.frame, slot.totalFrames);
        const origMats = [];
        built.root.traverse((o) => {
            if (!o.isMesh) return;
            o.castShadow = true; o.receiveShadow = true;
            origMats.push([o, o.material]);
        });

        shadowPlane.visible = false;
        renderer.clear(); renderer.render(scene, cam);
        cCtx.drawImage(glCanvas, c * ssW, 0);

        shadowPlane.visible = true;
        for (const [m] of origMats) m.material = shadowOnlyMat;
        renderer.clear(); renderer.render(scene, cam);
        sCtx.drawImage(glCanvas, c * ssW, 0);
        for (const [m, orig] of origMats) m.material = orig;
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

async function generatePreview(previewDir) {
    const { createCanvas, loadImage } = await import("canvas");
    fs.mkdirSync(previewDir, { recursive: true });
    const sampleIds = [
        "n-plant-shrub-hazel", "n-plant-shrub-hawthorn", "n-plant-shrub-elder",
        "n-plant-shrub-tamarisk", "n-plant-shrub-oleander", "n-plant-shrub-prickly-pear",
        "n-plant-shrub-pine-dwarf", "n-plant-shrub-holly", "n-plant-shrub-birch-scrub",
        "n-plant-tall-grass-green", "n-plant-reeds-green", "n-plant-bamboo-green",
        "n-plant-flowers-meadow", "n-plant-flowers-poppies", "n-plant-flowers-alpine",
        "n-plant-crop-wheat", "n-plant-crop-cabbage", "n-plant-crop-vines-green",
        "n-plant-fx-leaves", "n-plant-fx-petals", "n-plant-fx-snow"
    ];
    const cols = 3, cellW = 420, cellH = 122;
    const rows = Math.ceil(sampleIds.length / cols);
    const canvas = createCanvas(cols * cellW, rows * cellH + 46);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1B2026";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#EEF2F6";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("GV57 — Shrubs, grass, reeds, flowers, crops & FX (whole / shake / parted / bent / bare / stump / burnt)", 18, 29);

    for (let i = 0; i < sampleIds.length; i++) {
        const spec = PLANTS_SMALL_SPECS.find((s) => s.id === sampleIds[i]);
        const dir = path.join(ROOT, "art/shared", spec.id);
        const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const gx = (i % cols) * cellW, gy = 46 + Math.floor(i / cols) * cellH;
        const bg = spec.climate === "desert" ? "#C2A97E" : spec.climate === "winter" ? "#9BA7B2" : "#6E825E";
        ctx.fillStyle = bg;
        ctx.fillRect(gx + 6, gy + 4, cellW - 12, cellH - 8);
        ctx.fillStyle = "rgba(18,22,26,0.8)";
        ctx.fillRect(gx + 6, gy + 4, cellW - 12, 21);
        ctx.fillStyle = "#F2F6FA";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText(spec.id.replace("n-plant-", ""), gx + 12, gy + 18);

        const animNames = Object.keys(sj.animations);
        const [fw, fh] = sj.size;
        if (animNames.length === 1) {
            const total = sj.animations[animNames[0]].frames;
            const slotW = (cellW - 24) / 4;
            for (let k = 0; k < 4; k++) {
                const f = Math.min(total - 1, k * 2);
                const ci = layout.columns.findIndex((c) => c.animation === animNames[0] && c.frame === f);
                ctx.drawImage(img, ci * fw, 0, fw, fh, gx + 12 + k * slotW, gy + 28, fw, fh);
                ctx.fillStyle = "#182028";
                ctx.font = "10px sans-serif";
                ctx.fillText(`f${f}`, gx + 14 + k * slotW, gy + cellH - 12);
            }
        } else {
            const slotW = (cellW - 24) / animNames.length;
            for (let k = 0; k < animNames.length; k++) {
                const an = animNames[k];
                const framePick = an === "parted" || an === "shake" ? 2 : 0;
                const ci = layout.columns.findIndex((c) => c.animation === an && c.frame === framePick);
                const drawS = Math.min(68 / fh, (slotW - 2) / fw);
                const dw = fw * drawS, dh = fh * drawS;
                ctx.drawImage(img, ci * fw, 0, fw, fh, gx + 12 + k * slotW + (slotW - dw) / 2, gy + 28 + (68 - dh) / 2, dw, dh);
                ctx.fillStyle = "#182028";
                ctx.font = "bold 9px sans-serif";
                ctx.fillText(an.toUpperCase(), gx + 12 + k * slotW, gy + cellH - 12);
            }
        }
    }
    fs.writeFileSync(path.join(previewDir, "gv57-plants-states.png"), canvas.toBuffer("image/png"));
    console.log(`Wrote GV57 preview to ${previewDir}`);
}

async function main() {
    const { targets, previewDir } = parseArgs(process.argv.slice(2));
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
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv57-hd-"));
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
            const spriteJson = spriteJsonForSmallPlant(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderSmallPlant(cfg), {
                spec,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1],
                ppm: spec.ppm,
                supersample: 2,
                columns: layout.columns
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
        }
        console.log(`Rendered ${targets.length} GV57 sprites`);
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
    if (previewDir) await generatePreview(previewDir);
}
main().catch((e) => { console.error(e); process.exit(1); });
