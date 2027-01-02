/**
 * GV51 — Renders 9 rooftop architectural/fortification layers (`day`/`night`,
 * Node `canvas`, strict >=4px border margin) and 3 × 16-facing rooftop soldier
 * sets (Playwright WebGL + `postprocess-hd.py`). `team: false`, 0 `sheet.team.png`.
 *
 * Usage:
 *   node scripts/art/hd/render-hd-rooftop-combat.mjs [all|<id>...]
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { createCanvas } from "canvas";
import { chromium } from "playwright";
import { ROOF_LAYER_SPECS, ROOF_SOLDIER_SPECS, ROOFTOP_COMBAT_SPECS, spriteJsonForRooftop } from "./rooftop-combat-catalog.mjs";
import { getSheetLayout } from "../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function rRect(ctx, x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawRoofLayer(ctx, spec, state, fw, fh) {
    const night = state === "night";
    const pad = 6;
    const x0 = pad, y0 = pad, w = fw - pad * 2, h = fh - pad * 2;
    const plaster = night ? "#4E4A40" : "#C8B898";
    const plasterDk = night ? "#35322C" : "#9E8D70";
    const concrete = night ? "#3C4044" : "#8A9096";
    const concreteDk = night ? "#282C30" : "#62686E";
    const wood = night ? "#3A2C1E" : "#7A5838";
    const steel = night ? "#2E343A" : "#565E66";
    const bag = night ? "#544C3A" : "#B8A47E";
    const net = night ? "#2E3A28" : "#5B6E4C";
    const olive = night ? "#323A2A" : "#566446";

    switch (spec.kind) {
        case "parapet-desert":
            rRect(ctx, x0, y0 + 10, w, h - 14, plaster);
            rRect(ctx, x0, y0 + 6, w, 6, plasterDk);
            for (let mx = x0 + 8; mx < x0 + w - 10; mx += 16) rRect(ctx, mx, y0 + 12, 6, 8, night ? "#282420" : "#5A4E40");
            break;
        case "parapet-hq":
            rRect(ctx, x0, y0 + 8, w, h - 12, concrete);
            rRect(ctx, x0, y0 + 4, w, 6, concreteDk);
            for (let mx = x0 + 6; mx < x0 + w - 12; mx += 18) rRect(ctx, mx, y0 + 14, 10, 6, steel);
            break;
        case "parapet-barracks":
            rRect(ctx, x0, y0 + 10, w, h - 14, night ? "#48342E" : "#8E5242");
            rRect(ctx, x0, y0 + 6, w, 6, concreteDk);
            rRect(ctx, x0 + 4, y0 + h - 10, w - 8, 4, plasterDk);
            break;
        case "parapet-bunker":
            rRect(ctx, x0, y0 + 6, w, h - 10, concreteDk);
            rRect(ctx, x0 + 4, y0 + 10, w - 8, 6, concrete);
            rRect(ctx, x0 + 18, y0 + 18, w - 36, 8, night ? "#141618" : "#222528");
            break;
        case "hatch":
            rRect(ctx, x0 + 4, y0 + 4, w - 8, h - 8, concreteDk);
            rRect(ctx, x0 + 8, y0 + 8, w - 16, h - 16, steel);
            rRect(ctx, x0 + 12, y0 + 12, w - 24, 3, night ? "#4A4E54" : "#8E969E");
            rRect(ctx, x0 + 16, y0 + 20, 12, 4, wood);
            break;
        case "stair-top":
            rRect(ctx, x0 + 4, y0 + 4, w - 8, h - 8, concreteDk);
            for (let i = 0; i < 4; i++) {
                rRect(ctx, x0 + 8, y0 + 8 + i * 7, w - 16, 5, night ? (i % 2 ? "#2E3236" : "#3A3E42") : (i % 2 ? "#707478" : "#8A9096"));
            }
            rRect(ctx, x0 + 6, y0 + 4, 3, h - 8, steel);
            rRect(ctx, x0 + w - 9, y0 + 4, 3, h - 8, steel);
            break;
        case "sandbags":
            for (let row = 0; row < 2; row++) {
                for (let col = 0; col < 3; col++) {
                    const bx = x0 + 4 + col * 16 + (row === 1 ? 6 : 0);
                    const by = y0 + 10 + row * 12;
                    if (bx + 14 <= fw - 6) rRect(ctx, bx, by, 14, 10, bag);
                    if (bx + 14 <= fw - 6) rRect(ctx, bx + 1, by + 8, 12, 2, night ? "#383226" : "#8A7A58");
                }
            }
            break;
        case "camo-net":
            ctx.globalAlpha = night ? 0.72 : 0.84;
            for (let py = y0; py < y0 + h; py += 6) {
                for (let px = x0; px < x0 + w; px += 8) {
                    const patch = ((px * 3 + py * 7) % 11) > 3;
                    if (patch) rRect(ctx, px, py, 6, 5, ((px + py) % 16 === 0) ? (night ? "#3C3626" : "#7A6E4E") : net);
                }
            }
            ctx.globalAlpha = 1;
            break;
        case "ammo-crate":
            rRect(ctx, x0 + 4, y0 + 10, w - 8, h - 18, olive);
            rRect(ctx, x0 + 4, y0 + 14, w - 8, 3, steel);
            rRect(ctx, x0 + 4, y0 + h - 14, w - 8, 3, steel);
            rRect(ctx, x0 + 12, y0 + 20, w - 24, 5, night ? "#60582C" : "#C8B656");
            break;
        default:
            throw new Error(`Unknown GV51 layer: ${spec.kind}`);
    }

    ctx.clearRect(0, 0, fw, 4);
    ctx.clearRect(0, fh - 4, fw, 4);
    ctx.clearRect(0, 0, 4, fh);
    ctx.clearRect(fw - 4, 0, 4, fh);
}

function renderLayers(specs) {
    let clipped = 0;
    for (const spec of specs) {
        const [fw, fh] = spec.size;
        // Alphabetical order matching getSheetLayout: day, night
        const states = ["day", "night"];
        const sheet = createCanvas(fw * states.length, fh);
        const sCtx = sheet.getContext("2d");
        for (let i = 0; i < states.length; i++) {
            const cell = createCanvas(fw, fh);
            drawRoofLayer(cell.getContext("2d"), spec, states[i], fw, fh);
            const d = cell.getContext("2d").getImageData(0, 0, fw, fh).data;
            for (let y = 0; y < fh; y++) {
                for (let x = 0; x < fw; x++) {
                    if ((x === 0 || y === 0 || x === fw - 1 || y === fh - 1) && d[(y * fw + x) * 4 + 3] > 2) {
                        clipped++;
                    }
                }
            }
            sCtx.drawImage(cell, i * fw, 0);
        }
        const outDir = path.join(ROOT, "art/shared", spec.id);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "sheet.png"), sheet.toBuffer("image/png"));
        fs.writeFileSync(path.join(outDir, "sprite.json"), JSON.stringify(spriteJsonForRooftop(spec), null, 2) + "\n");
        fs.writeFileSync(
            path.join(outDir, "draw.js"),
            `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
        );
        const t = path.join(outDir, "sheet.team.png");
        if (fs.existsSync(t)) fs.unlinkSync(t);
    }
    console.log(`Rendered ${specs.length} GV51 rooftop layers, ${clipped} clipped pixels.`);
}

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
import { createMaterials } from "/hd/materials.mjs";
import { buildRooftopSoldier } from "/hd/rooftop-combat-rig.mjs";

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

window.renderRoofSoldier = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.12));
    const dir = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dir.position.set(-10, 14, -8); dir.castShadow = true; dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -7; dir.shadow.camera.right = 7; dir.shadow.camera.top = 7; dir.shadow.camera.bottom = -7;
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.48); rim.position.set(8, 6, 8); scene.add(rim);

    const built = buildRooftopSoldier(THREE, materials, cfg.spec);
    const pivot = new THREE.Group(); pivot.add(built.root); scene.add(pivot);
    const origMats = [];
    built.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; o.receiveShadow = !o.userData.noShadow; origMats.push([o, o.material]); } });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), shadowOnlyMat);
    shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = -0.005; shadowPlane.receiveShadow = true; scene.add(shadowPlane);

    const fw = cfg.frameWidth, fh = cfg.frameHeight, ss = cfg.supersample;
    const ssW = fw * ss, ssH = fh * ss;
    const viewW = fw / cfg.ppm, viewH = fh / cfg.ppm;
    const shiftY = (cfg.anchorY - 0.5) * viewH;
    const cam = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2 + shiftY, -viewH / 2 + shiftY, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    cam.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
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
            shadowPlane.visible = false;
            for (const [m, orig] of origMats) { m.material = orig; m.visible = m.userData.baseVisible !== false; }
            built.applyPose(slot.animation, slot.frame, slot.totalFrames);
            renderer.clear(); renderer.render(scene, cam); cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            shadowPlane.visible = true;
            for (const [m] of origMats) { if (m.userData.noShadow) m.visible = false; else m.material = shadowOnlyMat; }
            renderer.clear(); renderer.render(scene, cam); sCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }
    return { colorSheet: colorSheet.toDataURL("image/png"), shadowSheet: shadowSheet.toDataURL("image/png"), teamSheet: teamSheet.toDataURL("image/png") };
};
</script></body></html>`;
}

async function renderSoldiers(specs) {
    if (!specs.length) return;
    const harnessHtml = buildHarnessHtml();
    const server = http.createServer((req, res) => {
        const u = (req.url || "/").split("?")[0];
        if (u === "/") { res.writeHead(200, { "Content-Type": "text/html" }); res.end(harnessHtml); return; }
        if (u === "/three.module.js" || u === "/three.core.js") {
            res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
            fs.createReadStream(path.join(ROOT, "node_modules/three/build", u.slice(1))).pipe(res); return;
        }
        if (u === "/favicon.ico") { res.writeHead(204); res.end(); return; }
        if (u.startsWith("/hd/")) {
            const f = path.join(__dirname, u.slice(4));
            if (fs.existsSync(f)) { res.writeHead(200, { "Content-Type": "application/javascript" }); fs.createReadStream(f).pipe(res); return; }
        }
        res.writeHead(404); res.end();
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv51-hd-"));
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
        await page.goto(url, { waitUntil: "domcontentloaded" });
        for (const spec of specs) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForRooftop(spec);
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderRoofSoldier(cfg), {
                spec, frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1], ppm: spec.ppm, supersample: 2,
                columns: layout.columns, rows: layout.rows
            });
            const tDir = path.join(tmpDir, spec.id); fs.mkdirSync(tDir, { recursive: true });
            const save = (d, f) => fs.writeFileSync(f, Buffer.from(d.replace(/^data:image\/png;base64,/, ""), "base64"));
            const colorSheet = path.join(tDir, "color.png"), shadowSheet = path.join(tDir, "shadow.png"), teamSheet = path.join(tDir, "team.png");
            save(res.colorSheet, colorSheet); save(res.shadowSheet, shadowSheet); save(res.teamSheet, teamSheet);

            const outUnitDir = path.join(ROOT, "art/shared", spec.id); fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(path.join(outUnitDir, "draw.js"), `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`);
            outDirs.push(outUnitDir);
            manifest.push({ id: spec.id, faction: "neutral", frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1], supersample: 2, density: 1, cols: layout.cols, rows: layout.rows, colorSheet, shadowSheet, teamSheet, outUnitDir, skipCameo: true });
            console.log(`Rendered ${spec.id} (${layout.cols}x${layout.rows}, 16 facings) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }
    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const d of outDirs) { const u = path.join(d, "sheet.team.png"); if (fs.existsSync(u)) fs.unlinkSync(u); }
    if (py.status !== 0) process.exit(py.status || 1);
}

async function main() {
    const args = process.argv.slice(2);
    const targets = args.length === 0 || args[0] === "all"
        ? ROOFTOP_COMBAT_SPECS
        : args.map((id) => {
            const hit = ROOFTOP_COMBAT_SPECS.find((s) => s.id === id);
            if (!hit) throw new Error(`Unknown GV51 target: ${id}`);
            return hit;
        });
    renderLayers(targets.filter((s) => s.layer));
    await renderSoldiers(targets.filter((s) => !s.layer));
}

main().catch((e) => { console.error(e); process.exit(1); });
