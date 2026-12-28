/**
 * Headless Three.js Playwright preview renderer for CV01 civilian building kits,
 * four states (day & night with GV09 night-glow mask), and barracks scale/silhouette comparison.
 *
 * Usage:
 *   node scripts/art/hd/render-civilian-preview.mjs --out <dir>
 *
 * Outputs into <dir>:
 *   - cv01-kits-blocks.png
 *   - cv01-states-day-night-scale.png
 */
import fs from "fs";
import path from "path";
import http from "http";
import { fileURLToPath } from "url";
import { chromium } from "playwright";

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

function parseOutDir() {
    const args = process.argv.slice(2);
    const idx = args.indexOf("--out");
    if (idx === -1 || !args[idx + 1]) {
        throw new Error("Usage: node scripts/art/hd/render-civilian-preview.mjs --out <dir>");
    }
    return path.resolve(args[idx + 1]);
}

function buildHarnessHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>CV01 Civilian Parts Preview</title></head>
<body style="margin:0;background:#1b1e23;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import {
    CIVILIAN_KITS,
    BLOCK_ROLES,
    CIVILIAN_STATES,
    buildThreeStoreyBlock,
    buildTestHouse
} from "/hd/civilian-parts.mjs";
import { buildBuilding as buildHutCamp } from "/hd/buildings/a-1950-hut-camp.mjs";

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
if (THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });
const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.42 });

function createScene(mode = "day", groundSize = 10) {
    const scene = new THREE.Scene();

    if (mode === "night") {
        scene.add(new THREE.HemisphereLight(0x5872a8, 0x222938, 0.62));
        const moon = new THREE.DirectionalLight(0x88aae0, 0.78);
        moon.position.set(-8, 12, 6);
        moon.castShadow = false;
        scene.add(moon);
    } else {
        scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.15));
        const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
        sun.position.set(-10, 14, -8);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        const d = groundSize;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.bias = -0.0005;
        scene.add(sun);
        // Subtle sky-bounce fill on the camera side so south-facing facades & signs read clearly
        const rim = new THREE.DirectionalLight(0xbad0eb, 0.92);
        rim.position.set(8, 7, 12);
        scene.add(rim);
    }

    const groundPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(groundSize * 2, groundSize * 2),
        shadowOnlyMat
    );
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = -0.005;
    groundPlane.receiveShadow = true;
    scene.add(groundPlane);

    return scene;
}

function makeCam(fw, fh, anchorY, tilePx = 48) {
    const halfW = fw / (2 * tilePx);
    const top = (anchorY * fh) / tilePx;
    const bottom = -((1 - anchorY) * fh) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 36;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    return cam;
}

function renderPass(scene, cam, root, pass, w, h) {
    glCanvas.width = w;
    glCanvas.height = h;
    renderer.setSize(w, h, false);

    const saved = [];
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        saved.push([obj, obj.material]);
        if (pass === "nightMask") {
            if (obj.userData && obj.userData.nightGlow && obj.visible) {
                obj.material = new THREE.MeshBasicMaterial({ color: obj.userData.nightGlowColor || "#FFCA7A" });
            } else {
                obj.material = occluderMat;
            }
        } else if (pass === "silhouette") {
            obj.material = silhouetteMat;
        }
    });

    renderer.setClearColor(pass === "nightMask" ? 0x000000 : 0x000000, pass === "nightMask" ? 1 : 0);
    renderer.clear();
    renderer.render(scene, cam);

    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    out.getContext("2d").drawImage(glCanvas, 0, 0);

    for (const [obj, mat] of saved) obj.material = mat;
    renderer.setClearColor(0x000000, 0);
    return out;
}

window.renderKitsSheet = () => {
    const kits = ["coastal-stone", "european-brick", "plain-concrete", "white-composite"];
    const roles = ["bank", "clinic", "newspaper", "hotel"];

    const cellW = 240;
    const cellH = 260;
    const labelColW = 190;
    const headerH = 56;
    const pad = 16;

    const sheet = document.createElement("canvas");
    sheet.width = labelColW + roles.length * cellW + pad * 2;
    sheet.height = headerH + kits.length * cellH + pad * 2;
    const ctx = sheet.getContext("2d");

    ctx.fillStyle = "#20242A";
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    // Header
    ctx.fillStyle = "#E8E3D8";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("CV01 — Three-Storey Block × Kits & Roles", pad, 32);

    ctx.font = "bold 15px sans-serif";
    ctx.fillStyle = "#B8C0C8";
    ctx.textAlign = "center";
    roles.forEach((role, c) => {
        const cx = pad + labelColW + c * cellW + cellW * 0.5;
        ctx.fillText(BLOCK_ROLES[role].label.toUpperCase(), cx, headerH + 6);
    });

    kits.forEach((kitId, r) => {
        const kit = CIVILIAN_KITS[kitId];
        const y0 = pad + headerH + r * cellH;

        // Subtle alternating row backdrop mimicking neutral terrain
        ctx.fillStyle = r === 3 ? "#272E36" : r % 2 === 0 ? "#4D5549" : "#4A4E52";
        ctx.fillRect(pad + labelColW, y0, roles.length * cellW, cellH - 10);

        // Row label
        ctx.textAlign = "left";
        ctx.fillStyle = "#F0ECE2";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText(kit.label, pad + 10, y0 + cellH * 0.45);
        ctx.fillStyle = kit.era === "2050" ? "#8AC8F0" : "#B5B0A4";
        ctx.font = "13px sans-serif";
        ctx.fillText(kit.era === "2050" ? "2050 kit only" : "1950s base game", pad + 10, y0 + cellH * 0.45 + 22);

        roles.forEach((role, c) => {
            const x0 = pad + labelColW + c * cellW;
            const scene = createScene("day", 6);
            const built = buildThreeStoreyBlock(THREE, materials, {
                kitId,
                role,
                snow: false,
                seed: 500 + r * 40 + c * 7
            });
            built.applyPose("lit", 0, 4);
            scene.add(built.root);

            const cam = makeCam(168, 224, 0.72, 62);
            const shot = renderPass(scene, cam, built.root, "color", cellW - 8, cellH - 34);
            ctx.drawImage(shot, x0 + 4, y0 + 2);

            ctx.fillStyle = "rgba(18,22,26,0.82)";
            ctx.fillRect(x0 + 8, y0 + cellH - 30, cellW - 16, 20);
            ctx.fillStyle = "#E6E1D6";
            ctx.font = "12px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(BLOCK_ROLES[role].signText, x0 + cellW * 0.5, y0 + cellH - 16);
        });
    });

    return sheet.toDataURL("image/png");
};

window.renderStatesAndScaleSheet = () => {
    const W = 1280;
    const H = 920;
    const sheet = document.createElement("canvas");
    sheet.width = W;
    sheet.height = H;
    const ctx = sheet.getContext("2d");

    ctx.fillStyle = "#1D2127";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#EFEAE0";
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("CV01 — Four States (Day & Night + GV09 Mask) and Scale / Silhouette vs 1950s Barracks", 24, 34);

    const states = CIVILIAN_STATES;
    const cardW = 240;
    const cardH = 220;
    const startX = 160;

    // Row 1: Day
    const dayY = 66;
    ctx.fillStyle = "#D4CEBF";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("DAY", 28, dayY + cardH * 0.5);
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#9BA2AA";
    ctx.fillText("Coastal Stone 1×1", 28, dayY + cardH * 0.5 + 18);

    states.forEach((st, i) => {
        const x = startX + i * (cardW + 18);
        ctx.fillStyle = "#6E7458";
        ctx.fillRect(x, dayY, cardW, cardH);

        const scene = createScene("day", 4);
        const house = buildTestHouse(THREE, materials, { kitId: "coastal-stone", seed: 707 });
        house.applyPose(st, 1, 4);
        scene.add(house.root);

        const cam = makeCam(108, 128, 0.72, 68);
        const shot = renderPass(scene, cam, house.root, "color", cardW, cardH - 28);
        ctx.drawImage(shot, x, dayY);

        ctx.fillStyle = "rgba(18,22,26,0.82)";
        ctx.fillRect(x, dayY + cardH - 28, cardW, 28);
        ctx.fillStyle = "#F0EBE1";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(st.toUpperCase(), x + cardW * 0.5, dayY + cardH - 9);
    });

    // Row 2: Night + GV09 mask inset on lit
    const nightY = 308;
    ctx.textAlign = "left";
    ctx.fillStyle = "#B8CAE4";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("NIGHT", 28, nightY + cardH * 0.5);
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#7C8EA8";
    ctx.fillText("+ GV09 glow mask", 28, nightY + cardH * 0.5 + 18);

    states.forEach((st, i) => {
        const x = startX + i * (cardW + 18);
        ctx.fillStyle = "#161E2E";
        ctx.fillRect(x, nightY, cardW, cardH);

        const scene = createScene("night", 4);
        const house = buildTestHouse(THREE, materials, { kitId: "coastal-stone", seed: 707 });
        house.applyPose(st, 1, 4);
        scene.add(house.root);

        const cam = makeCam(108, 128, 0.72, 68);
        const base = renderPass(scene, cam, house.root, "color", cardW, cardH - 28);
        const mask = renderPass(scene, cam, house.root, "nightMask", cardW, cardH - 28);
        ctx.drawImage(base, x, nightY);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.drawImage(mask, x, nightY);
        ctx.restore();

        // Draw crisp small GV09 night-mask inset on the lit night card
        if (st === "lit") {
            ctx.fillStyle = "#000000";
            ctx.fillRect(x + cardW - 76, nightY + 8, 68, 62);
            ctx.drawImage(mask, x + cardW - 76, nightY + 8, 68, 62);
            ctx.strokeStyle = "#8AC8F0";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x + cardW - 76, nightY + 8, 68, 62);
            ctx.fillStyle = "#B8E2FF";
            ctx.font = "10px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("GV09 mask", x + cardW - 42, nightY + 82);
        }

        ctx.fillStyle = "rgba(10,14,22,0.88)";
        ctx.fillRect(x, nightY + cardH - 28, cardW, 28);
        ctx.fillStyle = st === "lit" ? "#FFD282" : "#A6B2C2";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(st.toUpperCase() + (st === "lit" ? " (WARM WINDOWS)" : ""), x + cardW * 0.5, nightY + cardH - 9);
    });

    // Row 3: Scale & Silhouette comparison beside 1950s UNCC barracks
    const cmpY = 560;
    const cmpH = 330;
    const cmpW = 600;

    function buildComparisonGroup() {
        const group = new THREE.Group();
        const house = buildTestHouse(THREE, materials, { kitId: "coastal-stone", seed: 707 });
        house.applyPose("lit", 0, 4);
        house.root.position.set(-2.9, 0, 0.2);
        group.add(house.root);

        const block = buildThreeStoreyBlock(THREE, materials, { kitId: "european-brick", role: "clinic", seed: 515 });
        block.applyPose("lit", 0, 4);
        block.root.position.set(-1.1, 0, 0);
        group.add(block.root);

        const barracks = buildHutCamp(THREE, materials, {
            id: "a-1950-hut-camp",
            role: "a-1950-hut-camp",
            faction: "factionA",
            widthTiles: 3,
            heightTiles: 2,
            palette: materials.PALETTES.gdi
        });
        barracks.applyPose("idle", 0, 4);
        barracks.root.position.set(2.0, 0, 0);
        group.add(barracks.root);
        return group;
    }

    // Left: Colour comparison
    ctx.fillStyle = "#697159";
    ctx.fillRect(28, cmpY, cmpW, cmpH);
    const colScene = createScene("day", 10);
    const colGroup = buildComparisonGroup();
    colScene.add(colGroup);
    const colCam = makeCam(cmpW, cmpH - 36, 0.72, 66);
    const colShot = renderPass(colScene, colCam, colGroup, "color", cmpW, cmpH - 36);
    ctx.drawImage(colShot, 28, cmpY);

    ctx.fillStyle = "rgba(18,22,26,0.82)";
    ctx.fillRect(28, cmpY + cmpH - 36, cmpW, 36);
    ctx.fillStyle = "#EFEAE0";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("COLOUR: 1×1 House  |  2×2 Clinic (pale blue flag)  |  3×2 UNCC Barracks", 28 + cmpW * 0.5, cmpY + cmpH - 13);

    // Right: Solid black silhouette comparison
    const silX = 652;
    ctx.fillStyle = "#D9D6CE";
    ctx.fillRect(silX, cmpY, cmpW, cmpH);
    const silScene = createScene("day", 10);
    const silGroup = buildComparisonGroup();
    silScene.add(silGroup);
    const silShot = renderPass(silScene, colCam, silGroup, "silhouette", cmpW, cmpH - 36);
    ctx.drawImage(silShot, silX, cmpY);

    ctx.fillStyle = "rgba(18,22,26,0.82)";
    ctx.fillRect(silX, cmpY + cmpH - 36, cmpW, 36);
    ctx.fillStyle = "#EFEAE0";
    ctx.fillText("SOLID BLACK SILHOUETTE: readable scale & non-military profile", silX + cmpW * 0.5, cmpY + cmpH - 13);

    // Legend note
    ctx.fillStyle = "#B8C0C8";
    ctx.font = "13px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("No team colour  •  No red cross / red crescent  •  Pale blue clinic flag & lamp", 28, H - 14);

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
            if (reqPath === "/favicon.ico") {
                res.writeHead(204);
                res.end();
                return;
            }
            console.error("404 in CV01 preview harness:", reqPath);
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

function saveDataUrl(dataUrl, destPath) {
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
    fs.writeFileSync(destPath, Buffer.from(base64, "base64"));
}

async function main() {
    const outDir = parseOutDir();
    fs.mkdirSync(outDir, { recursive: true });

    const { server, url } = await startServer();
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });

    const errors = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
        page.on("pageerror", (err) => {
            errors.push(err.message);
            console.error("[PAGEERROR]", err.message);
        });
        page.on("console", (msg) => {
            if (msg.type() === "error") {
                errors.push(msg.text());
                console.error("[CONSOLE]", msg.text());
            }
        });
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => typeof window.renderKitsSheet === "function");

        const kitsPng = await page.evaluate(() => window.renderKitsSheet());
        const kitsPath = path.join(outDir, "cv01-kits-blocks.png");
        saveDataUrl(kitsPng, kitsPath);
        console.log(`Saved ${kitsPath}`);

        const statesPng = await page.evaluate(() => window.renderStatesAndScaleSheet());
        const statesPath = path.join(outDir, "cv01-states-day-night-scale.png");
        saveDataUrl(statesPng, statesPath);
        console.log(`Saved ${statesPath}`);
    } finally {
        await browser.close();
        server.close();
    }

    if (errors.length > 0) {
        console.error(`Finished with ${errors.length} error(s).`);
        process.exit(1);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
