/**
 * Reusable headless town diorama preview renderer for 1950s civilian building rows (CV02+).
 *
 * Places the requested `n-1950-*` civilian buildings as a small town beside a
 * 1950s UNCC main tank (`a-1950-line-tank`) and barracks (`a-1950-hut-camp`),
 * rendered at both 100% and 50% zoom for scale verification.
 *
 * Usage:
 *   node scripts/art/hd/render-town-preview.mjs --title "CV02 — Desert Town" --ids id1,id2,... --out <file.png> [--ground "#B8A074"]
 */
import fs from "fs";
import path from "path";
import http from "http";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../buildingCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1254\\chrome-headless-shell-win64\\chrome-headless-shell.exe"
    ].filter(Boolean);
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    return undefined;
}

function getArg(name, fallback = null) {
    const args = process.argv.slice(2);
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

function buildHarnessHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>Civilian Town Scale Preview</title></head>
<body style="margin:0;background:#1b1e23;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildBuilding as buildHutCamp } from "/hd/buildings/a-1950-hut-camp.mjs";
import { buildUnit as buildLineTank } from "/hd/models/a-1950-line-tank.mjs";

const materials = createMaterials(THREE);
const glCanvas = document.getElementById("gl");

const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true
});
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

window.renderTownSheet = async ({ title, items, groundHex }) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc8d4e2, 0x706452, 1.18));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-14, 18, -12);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbad0eb, 0.85);
    rim.position.set(12, 9, 14);
    scene.add(rim);

    const maxHeadroom = Math.max(0, ...items.map((it) => it.headroomTiles || 2));
    const row0H = Math.max(1, ...items.filter((_, idx) => idx % 2 === 0).map((it) => it.height || 2));
    const row1H = Math.max(1, ...items.filter((_, idx) => idx % 2 === 1).map((it) => it.height || 2));
    const hasRow1 = items.length > 1;
    const isTallCity = maxHeadroom >= 3.5 || items.length >= 9 || row0H >= 3 || row1H >= 3;
    const rowGap = isTallCity ? 1.0 : 0.65;
    const row0Z = hasRow1 ? -(row1H * 0.5 + rowGap + row0H * 0.5) : -0.6;
    const row1Z = hasRow1 ? 0.0 : 0.0;
    const roadZ = (hasRow1 ? row1H * 0.5 : row0H * 0.5) + 1.8;
    const groundZSpan = Math.max(48, (roadZ - row0Z + maxHeadroom + 12) * Math.SQRT2);

    // Quiet ground plane matching biome (sized generously for large city sets CV12–CV16)
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(72, groundZSpan),
        new THREE.MeshStandardMaterial({ color: groundHex || "#B8A074", roughness: 0.96, metalness: 0.0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    scene.add(ground);

    // Simple paved road strip separating civilian town from UNCC barracks/tank
    const road = new THREE.Mesh(
        new THREE.PlaneGeometry(64, 1.8),
        new THREE.MeshStandardMaterial({ color: "#7B7468", roughness: 0.94 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.0, roadZ * Math.SQRT2);
    road.receiveShadow = true;
    scene.add(road);

    // Lay out requested civilian buildings in two tidy rows on the left/centre
    let row0X = -6.2;
    let row1X = -6.2;
    for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        const mod = await import("/hd/buildings/" + it.id + ".mjs");
        const built = mod.buildBuilding(THREE, materials, {
            id: it.id,
            role: it.id,
            faction: "neutral",
            widthTiles: it.width,
            heightTiles: it.height
        });
        built.applyPose("lit", 0, 4);
        built.root.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = true;
                o.receiveShadow = true;
            }
        });
        if (idx % 2 === 0) {
            built.root.position.set(row0X + it.width * 0.5, 0, row0Z * Math.SQRT2);
            row0X += it.width + (isTallCity ? 0.95 : 0.65);
        } else {
            built.root.position.set(row1X + it.width * 0.5, 0, row1Z * Math.SQRT2);
            row1X += it.width + (isTallCity ? 0.95 : 0.65);
        }
        scene.add(built.root);
    }

    const townRight = Math.max(row0X, row1X);
    ground.position.x = (townRight + 4.0 - 6.2) * 0.5;
    road.position.x = ground.position.x;

    // 1950s UNCC Barracks (3x2) to the right for scale comparison
    const barracks = buildHutCamp(THREE, materials, {
        id: "a-1950-hut-camp",
        role: "a-1950-hut-camp",
        faction: "factionA",
        widthTiles: 3,
        heightTiles: 2,
        palette: materials.PALETTES.gdi
    });
    barracks.applyPose("idle", 0, 4);
    barracks.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    barracks.root.position.set(townRight + 2.4, 0, -0.4 * Math.SQRT2);
    scene.add(barracks.root);

    // 1950s UNCC Line Tank on the road for unit-vs-building scale comparison
    try {
        const tank = buildLineTank(THREE, materials, {
            id: "a-1950-line-tank",
            role: "main-tank",
            faction: "factionA",
            palette: materials.PALETTES.gdi
        });
        if (typeof tank.applyPose === "function") tank.applyPose("idle", 0, 1);
        tank.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        if (tank.turret) tank.turret.visible = true;
        tank.root.position.set(townRight + 1.4, 0, roadZ * Math.SQRT2);
        tank.root.rotation.y = -Math.PI / 2;
        tank.root.scale.setScalar(0.28);
        scene.add(tank.root);
    } catch (e) {
        console.warn("Tank scale ref unavailable:", e.message);
    }

    const W = 1280;
    const viewW = 1232;
    const viewH = isTallCity ? 500 : 440;
    const H = isTallCity ? 880 : 820;
    const sheet = document.createElement("canvas");
    sheet.width = W;
    sheet.height = H;
    const ctx = sheet.getContext("2d");
    ctx.fillStyle = "#1D2127";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#EFEAE0";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(title, 24, 34);
    ctx.fillStyle = "#B4BCC6";
    ctx.font = "13px sans-serif";
    ctx.fillText("Civilian set beside 1950s UNCC Barracks (3×2) and Line Tank — 100% zoom (top) and 50% zoom (bottom)", 24, 56);

    glCanvas.width = viewW;
    glCanvas.height = viewH;
    renderer.setSize(viewW, viewH, false);

    const spanW = (townRight + 4.8) - (-6.8);
    const spanH = (roadZ + 1.6) - (row0Z - row0H * 0.5 - maxHeadroom * 0.65 - 0.8);
    const centerX = (townRight + 4.4 - 6.2) * 0.5;
    const tilePx = isTallCity ? Math.max(24, Math.min(40, Math.floor(Math.min(viewW / spanW, viewH / spanH)))) : 46;
    const halfW = viewW / (2 * tilePx);
    const halfH = viewH / (2 * tilePx);
    const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 42;
    const lookZ = isTallCity ? ((row0Z - row0H * 0.5 - 1.0) + (roadZ + 1.2)) * 0.5 : 0.3;
    cam.position.set(centerX, dist * Math.sin(pitch), dist * Math.cos(pitch) + lookZ);
    cam.lookAt(centerX, 0, lookZ);
    cam.updateProjectionMatrix();

    renderer.render(scene, cam);
    ctx.drawImage(glCanvas, 24, 74);
    ctx.strokeStyle = "#48505C";
    ctx.strokeRect(24, 74, viewW, viewH);
    ctx.fillStyle = "rgba(18,22,26,0.82)";
    ctx.fillRect(32, 82, 92, 22);
    ctx.fillStyle = "#F0EBE1";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText("100% ZOOM", 42, 97);

    // 50% zoom bottom preview
    const zW = Math.round(viewW * 0.5);
    const zH = Math.round(viewH * 0.5);
    const zx = Math.round((W - zW) * 0.5);
    const zy = 74 + viewH + 24;
    ctx.drawImage(glCanvas, zx, zy, zW, zH);
    ctx.strokeStyle = "#48505C";
    ctx.strokeRect(zx, zy, zW, zH);
    ctx.fillStyle = "rgba(18,22,26,0.82)";
    ctx.fillRect(zx + 8, zy + 8, 86, 22);
    ctx.fillStyle = "#F0EBE1";
    ctx.fillText("50% ZOOM", zx + 18, zy + 23);

    return sheet.toDataURL("image/png");
};
</script>
</body>
</html>`;
}

function startServer() {
    const html = buildHarnessHtml();
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const reqPath = (req.url || "/").split("?")[0];
            if (reqPath === "/harness.html") {
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(html);
                return;
            }
            if (reqPath === "/three.module.js" || reqPath === "/three.core.js") {
                const filePath = path.join(ROOT, "node_modules", "three", "build", reqPath.slice(1));
                res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                fs.createReadStream(filePath).pipe(res);
                return;
            }
            if (reqPath.startsWith("/hd/")) {
                const filePath = path.join(__dirname, reqPath.slice(4));
                if (fs.existsSync(filePath)) {
                    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                    fs.createReadStream(filePath).pipe(res);
                    return;
                }
            }
            res.writeHead(404);
            res.end("Not found");
        });
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            resolve({ server, url: `http://127.0.0.1:${addr.port}/harness.html` });
        });
    });
}

async function main() {
    const title = getArg("--title", "Civilian Town Preview");
    const idsArg = getArg("--ids", "");
    const outPath = path.resolve(getArg("--out", ""));
    const groundHex = getArg("--ground", "#B8A074");
    if (!idsArg || !getArg("--out")) {
        throw new Error("Usage: node scripts/art/hd/render-town-preview.mjs --title <str> --ids id1,id2 --out <png> [--ground #hex]");
    }
    const ids = idsArg.split(",").map((s) => s.trim()).filter(Boolean);
    const items = ids.map((id) => {
        const spec = CIVILIAN_BUILDING_SPECS_1950[id];
        if (!spec) throw new Error(`Unknown civilian building id: ${id}`);
        return { id, width: spec.width, height: spec.height, headroomTiles: spec.headroomTiles };
    });

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const { server, url } = await startServer();
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => typeof window.renderTownSheet === "function");
        const dataUrl = await page.evaluate((cfg) => window.renderTownSheet(cfg), { title, items, groundHex });
        fs.writeFileSync(outPath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
        console.log(`Saved ${outPath}`);
    } finally {
        await browser.close();
        server.close();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
