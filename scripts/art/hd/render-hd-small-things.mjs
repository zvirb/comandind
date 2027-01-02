/**
 * GV56 — Headless Three.js WebGL renderer for 1950s small street & garden
 * props under `art/shared/n-small-<slug>/`.
 *
 * Uses the same 50° orthographic camera & `postprocess-hd.py` pipeline as
 * `render-hd-town-events.mjs`. Never emits `sheet.team.png` (`team: false`).
 *
 * Usage:
 *   node scripts/art/hd/render-hd-small-things.mjs [all|<id>...] [--preview <outDir>]
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    SMALL_THINGS_SPECS,
    SMALL_THINGS_SPAN,
    spriteJsonForSmallThing
} from "./small-things-catalog.mjs";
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
        if (argv[i] === "--preview" && argv[i + 1]) {
            previewDir = path.resolve(argv[++i]);
        } else {
            ids.push(argv[i]);
        }
    }
    const targets = ids.length === 0 || ids[0] === "all"
        ? SMALL_THINGS_SPECS
        : ids.map((id) => {
            const hit = SMALL_THINGS_SPECS.find((s) => s.id === id);
            if (!hit) throw new Error(`Unknown GV56 target: ${id}`);
            return hit;
        });
    return { targets, previewDir };
}

function buildHarnessHtml() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;"><canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildSmallThingAsset } from "/hd/small-things-models.mjs";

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

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.40 });

window.renderSmallThing = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.14));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    dirLight.position.set(-10, 14, -8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 48;
    const d = 7.5;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.46);
    rim.position.set(8, 6, 8);
    scene.add(rim);

    const built = buildSmallThingAsset(THREE, materials, cfg.spec);
    const pivot = new THREE.Group();
    pivot.add(built.root);
    scene.add(pivot);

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
    const teamSheet = document.createElement("canvas"); teamSheet.width = cols * ssW; teamSheet.height = rows * ssH;
    const cCtx = colorSheet.getContext("2d"), sCtx = shadowSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        pivot.rotation.y = -(r / rows) * Math.PI * 2;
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
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            shadowPlane.visible = true;
            for (const [m] of origMats) m.material = shadowOnlyMat;
            renderer.clear(); renderer.render(scene, cam);
            sCtx.drawImage(glCanvas, c * ssW, r * ssH);
            for (const [m, orig] of origMats) m.material = orig;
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

async function generatePreviews(previewDir) {
    const { createCanvas, loadImage } = await import("canvas");
    fs.mkdirSync(previewDir, { recursive: true });

    // 1. Contact sheet of representative items across green, desert & winter (whole / bent / flat / spray)
    const sampleIds = [
        "n-small-fence-wood-picket", "n-small-fence-wood-board", "n-small-fence-wood-winter",
        "n-small-fence-wood-gate", "n-small-fence-wire-mesh", "n-small-fence-wattle-desert",
        "n-small-wall-stone", "n-small-wall-brick-winter", "n-small-wall-mud",
        "n-small-lamppost-green", "n-small-signpost-desert", "n-small-telegraph-pole-winter",
        "n-small-stall-green", "n-small-cart-desert", "n-small-table-chairs-green",
        "n-small-bench-winter", "n-small-bin-galvanized", "n-small-letterbox-pillar",
        "n-small-crate-desert", "n-small-barrel-steel", "n-small-hydrant-green",
        "n-small-trough-stone", "n-small-washing-line-green", "n-small-tent-desert",
        "n-small-shed-green", "n-small-bicycle-roadster", "n-small-debris-wood",
        "n-small-debris-masonry"
    ];
    const cols = 4;
    const cellW = 300;
    const cellH = 128;
    const rows = Math.ceil(sampleIds.length / cols);
    const canvas = createCanvas(cols * cellW, rows * cellH + 46);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1B2026";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#E8EEF2";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("GV56 — Small things of streets & gardens (whole / bent / flat / spray / fly)", 18, 29);

    for (let i = 0; i < sampleIds.length; i++) {
        const spec = SMALL_THINGS_SPECS.find((s) => s.id === sampleIds[i]);
        if (!spec) continue;
        const dir = path.join(ROOT, "art/shared", spec.id);
        const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const gx = (i % cols) * cellW;
        const gy = 46 + Math.floor(i / cols) * cellH;
        const bg = spec.climate === "desert" ? "#C2A97E" : spec.climate === "winter" ? "#9AA6B2" : "#6E825E";
        ctx.fillStyle = bg;
        ctx.fillRect(gx + 6, gy + 4, cellW - 12, cellH - 8);
        ctx.fillStyle = "rgba(18,22,26,0.78)";
        ctx.fillRect(gx + 6, gy + 4, cellW - 12, 22);
        ctx.fillStyle = "#F2F6FA";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText(spec.id.replace("n-small-", ""), gx + 12, gy + 19);

        const animNames = Object.keys(sj.animations);
        const slotW = (cellW - 20) / Math.min(4, animNames.length === 1 ? 4 : animNames.length);
        const [fw, fh] = sj.size;
        if (animNames.length === 1) {
            const total = sj.animations[animNames[0]].frames;
            for (let k = 0; k < 4; k++) {
                const f = Math.min(total - 1, k * 2);
                const colIdx = layout.columns.findIndex((c) => c.animation === animNames[0] && c.frame === f);
                if (colIdx < 0) continue;
                ctx.drawImage(img, colIdx * fw, 0, fw, fh, gx + 10 + k * slotW, gy + 28, Math.min(fw, slotW - 4), Math.min(fh, 76));
                ctx.fillStyle = "#182028";
                ctx.font = "10px sans-serif";
                ctx.fillText(`f${f}`, gx + 12 + k * slotW, gy + cellH - 12);
            }
        } else {
            const showAnims = animNames.slice(0, 4);
            for (let k = 0; k < showAnims.length; k++) {
                const an = showAnims[k];
                const colIdx = layout.columns.findIndex((c) => c.animation === an && c.frame === 0);
                if (colIdx < 0) continue;
                const drawS = Math.min(72 / fh, (slotW - 4) / fw);
                const dw = fw * drawS, dh = fh * drawS;
                ctx.drawImage(img, colIdx * fw, 0, fw, fh, gx + 10 + k * slotW + (slotW - dw) / 2, gy + 28 + (72 - dh) / 2, dw, dh);
                ctx.fillStyle = "#141A20";
                ctx.font = "bold 10px sans-serif";
                ctx.fillText(an.toUpperCase(), gx + 12 + k * slotW, gy + cellH - 12);
            }
        }
    }
    fs.writeFileSync(path.join(previewDir, "gv56-small-things-states.png"), canvas.toBuffer("image/png"));

    // 2. Seamless 1-tile fence & wall join check (whole | flat | whole | gate | corner)
    const joinRows = [
        { title: "Wood picket fence — whole | FLAT (gap) | whole | open gate | corner", bg: "#6E825E", items: [
            ["n-small-fence-wood-picket", "whole"], ["n-small-fence-wood-picket", "flat"],
            ["n-small-fence-wood-picket", "whole"], ["n-small-fence-wood-gate", "open"],
            ["n-small-fence-wood-corner", "whole"]
        ] },
        { title: "Wire mesh fence — whole | whole | FLAT | whole | corner", bg: "#6E825E", items: [
            ["n-small-fence-wire-mesh", "whole"], ["n-small-fence-wire-mesh", "whole"],
            ["n-small-fence-wire-mesh", "flat"], ["n-small-fence-wire-mesh", "whole"],
            ["n-small-fence-wire-corner", "whole"]
        ] },
        { title: "Dry stone wall — whole | FLAT (rubble gap) | whole | corner", bg: "#8F9888", items: [
            ["n-small-wall-stone", "whole"], ["n-small-wall-stone", "flat"],
            ["n-small-wall-stone", "whole"], ["n-small-wall-stone-corner", "whole"]
        ] },
        { title: "Mud wall (desert) — whole | bent (gap) | FLAT | corner", bg: "#C2A97E", items: [
            ["n-small-wall-mud", "whole"], ["n-small-wall-mud", "bent"],
            ["n-small-wall-mud", "flat"], ["n-small-wall-mud-corner", "whole"]
        ] }
    ];
    const jc = createCanvas(640, joinRows.length * 108 + 44);
    const jctx = jc.getContext("2d");
    jctx.fillStyle = "#1B2026";
    jctx.fillRect(0, 0, jc.width, jc.height);
    jctx.fillStyle = "#E8EEF2";
    jctx.font = "bold 16px sans-serif";
    jctx.fillText("GV56 — 1-tile fence & wall join test (step = span × ppm)", 18, 28);

    for (let r = 0; r < joinRows.length; r++) {
        const row = joinRows[r];
        const y0 = 44 + r * 108;
        jctx.fillStyle = row.bg;
        jctx.fillRect(16, y0, jc.width - 32, 98);
        jctx.fillStyle = "rgba(18,22,26,0.78)";
        jctx.fillRect(16, y0, jc.width - 32, 22);
        jctx.fillStyle = "#F2F6FA";
        jctx.font = "bold 12px sans-serif";
        jctx.fillText(row.title, 24, y0 + 15);
        const scale = 2.0;
        const stepX = SMALL_THINGS_SPAN * 11.5 * scale;
        let x = 120;
        for (const [id, anim] of row.items) {
            const dir = path.join(ROOT, "art/shared", id);
            const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const layout = getSheetLayout(sj);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const colIdx = layout.columns.findIndex((c) => c.animation === anim && c.frame === 0);
            const [fw, fh] = sj.size;
            const rowIdx = id.endsWith("-corner") ? 2 : 0;
            jctx.drawImage(img, colIdx * fw, rowIdx * fh, fw, fh, x - fw * sj.anchor[0] * scale, y0 + 68 - fh * sj.anchor[1] * scale, fw * scale, fh * scale);
            x += stepX;
        }
    }
    fs.writeFileSync(path.join(previewDir, "gv56-fence-wall-joins.png"), jc.toBuffer("image/png"));
    console.log(`Wrote GV56 previews to ${previewDir}`);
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
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv56-hd-"));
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
            const spriteJson = spriteJsonForSmallThing(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderSmallThing(cfg), {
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
    if (previewDir) await generatePreviews(previewDir);
}
main().catch((e) => { console.error(e); process.exit(1); });
