/**
 * Headless Three.js WebGL HD PBR renderer for BR04 (1950s bridges):
 * `br-1950-truss`, `br-1950-pontoon`, and `br-1950-lift`.
 *
 * Usage:
 *   node scripts/art/hd/render-hd-bridges.mjs --preview <png> --gif <gif>
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, loadImage } from "canvas";
import { BRIDGE_SPECS, spriteJsonForBridge } from "./bridges-catalog.mjs";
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
import { buildBridgeModel } from "/hd/bridges-models.mjs";

const glCanvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.40 });
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const whiteMaskMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

window.renderBridge = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc8d8e8, 0x4f5a64, 1.18));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    dirLight.position.set(-14, 24, -12); dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    const d = 10;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.55);
    rim.position.set(12, 10, 12); scene.add(rim);

    const built = buildBridgeModel(THREE, cfg.spec);
    const pivot = new THREE.Group(); pivot.add(built.root); scene.add(pivot);

    const meshes = [];
    built.root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = !o.material?.transparent;
        o.receiveShadow = true;
        meshes.push({ mesh: o, orig: o.material, isTeam: Boolean(o.userData?.team) });
    });

    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), shadowOnlyMat);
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
        pivot.rotation.y = r === 0 ? 0 : Math.PI / 2;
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
    const args = process.argv.slice(2);
    let previewPath = null, gifPath = null;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--preview" && args[i + 1]) previewPath = args[++i];
        else if (args[i] === "--gif" && args[i + 1]) gifPath = args[++i];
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
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "br04-hd-"));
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

        for (const spec of BRIDGE_SPECS) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForBridge(spec);
            const layout = getSheetLayout(spriteJson);
            const outUnitDir = path.join(ROOT, "art/shared", spec.id);
            fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
            );

            const res = await page.evaluate((cfg) => window.renderBridge(cfg), {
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

            manifest.push({
                id: spec.id, faction: spec.faction,
                frameWidth: spriteJson.size[0], frameHeight: spriteJson.size[1],
                supersample: 2, density: 1, cols: layout.cols, rows: layout.rows,
                colorSheet, shadowSheet, teamSheet, outUnitDir,
                skipCameo: true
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
    if (py.status !== 0) { fs.rmSync(tmpDir, { recursive: true, force: true }); process.exit(py.status || 1); }

    const colOf = (id, anim, frame = 0) => {
        const spec = BRIDGE_SPECS.find((s) => s.id === id);
        const layout = getSheetLayout(spriteJsonForBridge(spec));
        const idx = layout.columns.findIndex((x) => x.animation === anim && x.frame === frame);
        return Math.max(0, idx);
    };

    if (previewPath) {
        const pw = 1480, ph = 820;
        const c = createCanvas(pw, ph);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#19364B"; ctx.fillRect(0, 0, pw, ph);
        ctx.fillStyle = "#EEF4F8"; ctx.font = "bold 20px sans-serif";
        ctx.fillText("BR04: 1950s Steel Truss, Pontoon & Vertical-Lift Bridges (E-W & N-S)", 24, 34);
        ctx.font = "13px sans-serif"; ctx.fillStyle = "#AFC8DC";
        ctx.fillText("Open riveted truss girders, floating pontoon boats with treadways & mooring ropes, vertical-lift lattice towers with counterweights & red/green lamps", 24, 56);

        const draw = async (id, anim, frame, row, fw, fh, dx, dy, dw, dh, label) => {
            ctx.fillStyle = "#264B64"; ctx.fillRect(dx, dy, dw, dh);
            ctx.strokeStyle = "rgba(180,210,235,0.28)"; ctx.strokeRect(dx, dy, dw, dh);
            const img = await loadImage(path.join(ROOT, "art/shared", id, "sheet.png"));
            const col = colOf(id, anim, frame);
            ctx.drawImage(img, col * fw, row * fh, fw, fh, dx, dy, dw, dh);
            ctx.fillStyle = "#E8F1F8"; ctx.font = "12px sans-serif"; ctx.fillText(label, dx + 6, dy + dh - 8);
        };

        // Row 1: Truss bridge (end, span, pier, damaged, fallen, N-S span)
        await draw("br-1950-truss", "end", 0, 0, 144, 144, 24, 80, 192, 192, "truss end (E-W)");
        await draw("br-1950-truss", "span", 0, 0, 144, 144, 228, 80, 192, 192, "truss span (E-W)");
        await draw("br-1950-truss", "pier", 0, 0, 144, 144, 432, 80, 192, 192, "truss pier (E-W)");
        await draw("br-1950-truss", "damaged", 0, 0, 144, 144, 636, 80, 192, 192, "truss damaged");
        await draw("br-1950-truss", "fallen", 0, 0, 144, 144, 840, 80, 192, 192, "truss fallen");
        await draw("br-1950-truss", "span", 0, 1, 144, 144, 1044, 80, 192, 192, "truss span (N-S)");

        // Row 2: Pontoon bridge (ramp, boat f0, boat f1, broken, N-S boat)
        await draw("br-1950-pontoon", "ramp", 0, 0, 128, 128, 24, 296, 192, 192, "pontoon ramp (E-W)");
        await draw("br-1950-pontoon", "boat", 0, 0, 128, 128, 228, 296, 192, 192, "pontoon boat f0");
        await draw("br-1950-pontoon", "boat", 1, 0, 128, 128, 432, 296, 192, 192, "pontoon boat f1");
        await draw("br-1950-pontoon", "broken", 0, 0, 128, 128, 636, 296, 192, 192, "pontoon broken");
        await draw("br-1950-pontoon", "boat", 0, 1, 128, 128, 840, 296, 192, 192, "pontoon boat (N-S)");

        // Row 3: Vertical-lift bridge (closed, raising f1, open, damaged, fallen, N-S open)
        await draw("br-1950-lift", "closed", 0, 0, 192, 208, 24, 512, 192, 208, "lift closed (green)");
        await draw("br-1950-lift", "raising", 1, 0, 192, 208, 228, 512, 192, 208, "lift raising (red)");
        await draw("br-1950-lift", "open", 0, 0, 192, 208, 432, 512, 192, 208, "lift open (red)");
        await draw("br-1950-lift", "damaged", 0, 0, 192, 208, 636, 512, 192, 208, "lift damaged");
        await draw("br-1950-lift", "fallen", 0, 0, 192, 208, 840, 512, 192, 208, "lift fallen");
        await draw("br-1950-lift", "open", 0, 1, 192, 208, 1044, 512, 192, 208, "lift open (N-S)");

        fs.mkdirSync(path.dirname(previewPath), { recursive: true });
        fs.writeFileSync(previewPath, c.toBuffer("image/png"));
        console.log(`Wrote preview ${previewPath}`);
    }

    if (gifPath) {
        const liftImg = await loadImage(path.join(ROOT, "art/shared/br-1950-lift/sheet.png"));
        const seq = [
            ["closed", 0, "closed (road open — green lamp)"],
            ["raising", 0, "raising (red lamp)"],
            ["raising", 1, "raising (red lamp)"],
            ["raising", 2, "raising (red lamp)"],
            ["open", 0, "open (ships pass — red lamp)"],
            ["lowering", 0, "lowering (red lamp)"],
            ["lowering", 1, "lowering (red lamp)"],
            ["lowering", 2, "lowering (red lamp)"]
        ];
        const fDir = path.join(tmpDir, "gif-frames");
        fs.mkdirSync(fDir, { recursive: true });
        seq.forEach(([anim, fr, lbl], i) => {
            const c = createCanvas(360, 320);
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#19364B"; ctx.fillRect(0, 0, 360, 320);
            ctx.fillStyle = "#264B64"; ctx.fillRect(24, 34, 312, 250);
            const col = colOf("br-1950-lift", anim, fr);
            ctx.drawImage(liftImg, col * 192, 0, 192, 208, 84, 54, 192, 208);
            ctx.fillStyle = "#EEF4F8"; ctx.font = "bold 13px sans-serif";
            ctx.fillText("BR04: 1950s Lifting Bridge", 24, 22);
            ctx.font = "12px sans-serif"; ctx.fillStyle = "#B8D2E6";
            ctx.fillText(lbl, 24, 304);
            fs.writeFileSync(path.join(fDir, `f_${i}.png`), c.toBuffer("image/png"));
        });
        const pyGif = spawnSync("python", ["-c", `
from PIL import Image
import os
d = r'${fDir}'
frames = [Image.open(os.path.join(d, f'f_{i}.png')).convert('P', palette=Image.ADAPTIVE) for i in range(${seq.length})]
frames[0].save(r'${gifPath}', save_all=True, append_images=frames[1:], duration=380, loop=0)
print('Wrote GIF', r'${gifPath}', os.path.getsize(r'${gifPath}'))
`], { stdio: "inherit" });
        if (pyGif.status !== 0) { fs.rmSync(tmpDir, { recursive: true, force: true }); process.exit(pyGif.status || 1); }
    }

    fs.rmSync(tmpDir, { recursive: true, force: true });
}
main().catch((e) => { console.error(e); process.exit(1); });
