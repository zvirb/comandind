/**
 * Headless Three.js WebGL HD PBR renderer for GV107 ("A beach at work"):
 * supply dumps (UNCC/NALF/GEC), towed harbour pieces (16-facing roadway +
 * 4-facing ramp & crane head), beach markers, floating crates/drums, and
 * colourblind-readable sea-route icons.
 *
 * Usage:
 *   node scripts/art/hd/render-hd-beach-harbour.mjs --preview <path.png>
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas, loadImage } from "canvas";
import { BEACH_HARBOUR_SPECS, spriteJsonForBeachHarbour } from "./beach-harbour-catalog.mjs";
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
import { buildBeachHarbourModel } from "/hd/beach-harbour-models.mjs";

const glCanvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.40 });
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const whiteMaskMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

window.renderBeachItem = async (cfg) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc8d8e8, 0x565246, 1.18));
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    dirLight.position.set(-14, 22, -12); dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    const d = 10;
    dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.55);
    rim.position.set(12, 10, 12); scene.add(rim);

    const built = buildBeachHarbourModel(THREE, cfg.spec);
    const pivot = new THREE.Group(); pivot.add(built.root); scene.add(pivot);

    const meshes = [];
    built.root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = !o.material?.transparent;
        o.receiveShadow = true;
        meshes.push({ mesh: o, orig: o.material, isTeam: Boolean(o.userData?.team) });
    });

    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), shadowOnlyMat);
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

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png")
    };
};
</script></body></html>`;
}

/** Crisp 2D shape-coded icons readable without colour (`landing`, `wave`, `route`, `supply`). */
function renderSeaRouteIcons(outDir, spriteJson) {
    const [fw, fh] = spriteJson.size;
    const c = createCanvas(fw * 4, fh);
    const ctx = c.getContext("2d");
    const states = ["landing", "wave", "route", "supply"];
    states.forEach((st, i) => {
        const ox = i * fw;
        ctx.save();
        ctx.translate(ox + fw / 2, fh / 2);
        // Dark crisp backing badge inside generous 8px margin
        ctx.fillStyle = "#1E2A36";
        ctx.strokeStyle = "#F2F4F6";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3;
        if (st === "landing") {
            // Bold downward landing arrow onto shore bar
            ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 5); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(-7, -1); ctx.lineTo(0, 7); ctx.lineTo(7, -1); ctx.fill();
            ctx.fillRect(-11, 10, 22, 3);
        } else if (st === "wave") {
            // Triple chevrons representing attack wave order
            for (const dy of [-7, 0, 7]) {
                ctx.beginPath(); ctx.moveTo(-8, dy + 3); ctx.lineTo(0, dy - 3); ctx.lineTo(8, dy + 3); ctx.stroke();
            }
        } else if (st === "route") {
            // Dashed route curve with twin endpoint nodes
            ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.moveTo(-10, 8); ctx.quadraticCurveTo(0, -12, 10, -6); ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(-10, 8, 3.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(10, -6, 3.5, 0, Math.PI * 2); ctx.fill();
        } else if (st === "supply") {
            // High-contrast clock face ("minutes of supply")
            ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -7); ctx.moveTo(0, 0); ctx.lineTo(6, 3); ctx.stroke();
        }
        ctx.restore();
    });
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "sheet.png"), c.toBuffer("image/png"));
}

function saveDataUrl(dataUrl, filePath) {
    fs.writeFileSync(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const args = process.argv.slice(2);
    let previewPath = null;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--preview" && args[i + 1]) previewPath = args[++i];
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
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gv107-hd-"));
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

        for (const spec of BEACH_HARBOUR_SPECS) {
            const spriteJson = spriteJsonForBeachHarbour(spec);
            const outUnitDir = path.join(ROOT, "art/shared", spec.id);
            fs.mkdirSync(outUnitDir, { recursive: true });
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
            );

            if (spec.kind === "sea-route-icons") {
                renderSeaRouteIcons(outUnitDir, spriteJson);
                console.log(`Rendered ${spec.id} (4x1 icons, 64x64)`);
                continue;
            }

            const t0 = Date.now();
            const layout = getSheetLayout(spriteJson);
            const res = await page.evaluate((cfg) => window.renderBeachItem(cfg), {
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
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (py.status !== 0) process.exit(py.status || 1);

    if (previewPath) {
        const pw = 1480, ph = 840;
        const c = createCanvas(pw, ph);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#1B364A"; ctx.fillRect(0, 0, pw, ph);
        ctx.fillStyle = "#EEF4F8"; ctx.font = "bold 20px sans-serif";
        ctx.fillText("GV107: A beach at work — Supply dumps, towed harbour, markers, floating cargo & icons", 24, 34);
        ctx.font = "13px sans-serif"; ctx.fillStyle = "#AFC8DC";
        ctx.fillText("3 faction 3x3 supply dumps (empty -> full + burning), 16-facing towed harbour pier pieces, beach flags, floating cargo & colourblind icons", 24, 56);

        const draw = async (id, col, row, fw, fh, dx, dy, dw, dh, label) => {
            ctx.fillStyle = "#264B64"; ctx.fillRect(dx, dy, dw, dh);
            ctx.strokeStyle = "rgba(180,210,235,0.28)"; ctx.strokeRect(dx, dy, dw, dh);
            const img = await loadImage(path.join(ROOT, "art/shared", id, "sheet.png"));
            ctx.drawImage(img, col * fw, row * fh, fw, fh, dx, dy, dw, dh);
            ctx.fillStyle = "#E8F1F8"; ctx.font = "12px sans-serif"; ctx.fillText(label, dx + 6, dy + dh - 8);
        };

        const colOf = (id, anim, frame = 0) => {
            const spec = BEACH_HARBOUR_SPECS.find((s) => s.id === id);
            const layout = getSheetLayout(spriteJsonForBeachHarbour(spec));
            const idx = layout.columns.findIndex((x) => x.animation === anim && x.frame === frame);
            return Math.max(0, idx);
        };

        // Row 1: UNCC supply dump progression + NALF & GEC full dumps + burning
        await draw("a-supply-dump", colOf("a-supply-dump", "level0"), 0, 192, 168, 24, 80, 192, 168, "UNCC level0 (empty)");
        await draw("a-supply-dump", colOf("a-supply-dump", "level2"), 0, 192, 168, 228, 80, 192, 168, "UNCC level2");
        await draw("a-supply-dump", colOf("a-supply-dump", "level4"), 0, 192, 168, 432, 80, 192, 168, "UNCC level4 (full)");
        await draw("a-supply-dump", colOf("a-supply-dump", "burning"), 0, 192, 168, 636, 80, 192, 168, "UNCC burning");
        await draw("b-supply-dump", colOf("b-supply-dump", "level4"), 0, 192, 168, 840, 80, 192, 168, "NALF level4 (full)");
        await draw("c-supply-dump", colOf("c-supply-dump", "level4"), 0, 192, 168, 1044, 80, 192, 168, "GEC level4 (full)");
        await draw("c-supply-dump", colOf("c-supply-dump", "ruined"), 0, 192, 168, 1248, 80, 192, 168, "GEC ruined");

        // Row 2: Towed harbour pier parts (16-facing straight piece + tow/cracked/sunk + ramp + crane head)
        await draw("n-towed-harbour-piece", colOf("n-towed-harbour-piece", "idle"), 0, 128, 112, 24, 280, 192, 168, "piece idle (N)");
        await draw("n-towed-harbour-piece", colOf("n-towed-harbour-piece", "idle"), 4, 128, 112, 228, 280, 192, 168, "piece idle (E)");
        await draw("n-towed-harbour-piece", colOf("n-towed-harbour-piece", "tow"), 2, 128, 112, 432, 280, 192, 168, "piece in tow (NE)");
        await draw("n-towed-harbour-piece", colOf("n-towed-harbour-piece", "cracked"), 2, 128, 112, 636, 280, 192, 168, "piece cracked");
        await draw("n-towed-harbour-piece", colOf("n-towed-harbour-piece", "sunk"), 2, 128, 112, 840, 280, 192, 168, "piece sunk");
        await draw("n-towed-harbour-ramp", colOf("n-towed-harbour-ramp", "idle"), 0, 128, 112, 1044, 280, 192, 168, "beach ramp");
        await draw("n-towed-harbour-head", colOf("n-towed-harbour-head", "idle"), 0, 144, 128, 1248, 280, 192, 168, "crane pier head");

        // Row 3: Beach markers, floating cargo & colourblind icons
        await draw("n-beach-markers", colOf("n-beach-markers", "wide"), 0, 96, 96, 24, 480, 128, 128, "wide flag");
        await draw("n-beach-markers", colOf("n-beach-markers", "narrow"), 0, 96, 96, 164, 480, 128, 128, "narrow flag");
        await draw("n-beach-markers", colOf("n-beach-markers", "hidden"), 0, 96, 96, 304, 480, 128, 128, "hidden flag");
        await draw("n-beach-markers", colOf("n-beach-markers", "tape"), 0, 96, 96, 444, 480, 128, 128, "tape lane");
        await draw("n-beach-markers", colOf("n-beach-markers", "beached"), 0, 96, 96, 584, 480, 128, 128, "beached craft");
        await draw("n-floating-cargo", colOf("n-floating-cargo", "crate"), 0, 64, 64, 724, 480, 112, 112, "crate");
        await draw("n-floating-cargo", colOf("n-floating-cargo", "drum"), 0, 64, 64, 848, 480, 112, 112, "drum");
        await draw("n-sea-route-icons", 0, 0, 64, 64, 980, 480, 108, 108, "landing");
        await draw("n-sea-route-icons", 1, 0, 64, 64, 1100, 480, 108, 108, "wave");
        await draw("n-sea-route-icons", 2, 0, 64, 64, 1220, 480, 108, 108, "route");
        await draw("n-sea-route-icons", 3, 0, 64, 64, 1340, 480, 108, 108, "supply");

        fs.mkdirSync(path.dirname(previewPath), { recursive: true });
        fs.writeFileSync(previewPath, c.toBuffer("image/png"));
        console.log(`Wrote preview ${previewPath}`);
    }
}
main().catch((e) => { console.error(e); process.exit(1); });
