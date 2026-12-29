/**
 * CV33 Gate preview renderer: builds full 24-house streets from each of the
 * 5 terrace families (flat & half-floor sloped), shows zero seams, distinct
 * neighbours, bricked-up windows, repaired roofs, bombed wallpaper/fireplace
 * gaps, 6 backyard pieces, all 4 states, snow, and 100% / 50% zoom sheets.
 *
 * Usage:
 *   node scripts/art/hd/preview-terrace-rows.mjs --out <dir>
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
    return candidates.find((p) => fs.existsSync(p));
}

function buildHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>CV33 Terrace Gate Preview</title></head>
<body style="margin:0;background:#1d2228;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import {
    TERRACE_FAMILIES,
    TERRACE_FAMILY_IDS,
    generateTerraceStreetSpecs
} from "/hd/civilian-recipes.mjs";
import {
    BACKYARD_PIECE_KINDS,
    buildBackyardPiece,
    buildTerraceHouse
} from "/hd/civilian-terrace.mjs";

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

function createScene() {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.16));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-14, 18, -10);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    const d = 18;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbad0eb, 0.85);
    rim.position.set(12, 9, 14);
    scene.add(rim);
    return scene;
}

function renderStreetStrip(familyId, { count = 24, sloped = false, snow = false, withGap = false, scale = 1 } = {}) {
    const t0 = performance.now();
    const specs = generateTerraceStreetSpecs(familyId, count, { seed: 4401 + TERRACE_FAMILY_IDS.indexOf(familyId) * 53, sloped, snow });
    const tilePx = 48 * scale;
    const widthTiles = count + 0.8;
    const extraSlopeH = sloped ? (count / 3) * 0.25 : 0;
    const frameW = Math.ceil(widthTiles * tilePx);
    const frameH = Math.ceil((4.8 + extraSlopeH) * tilePx);

    glCanvas.width = frameW;
    glCanvas.height = frameH;
    renderer.setSize(frameW, frameH, false);

    const halfW = frameW / (2 * tilePx);
    const top = frameH * 0.72 / tilePx;
    const bottom = -(frameH * 0.28) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 160);
    const pitch = Math.PI / 4;
    const dist = 48;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    const scene = createScene();
    const startX = -((count - 1) * 0.5);

    // Subtle street road strip in front of houses
    const roadMat = new THREE.MeshStandardMaterial({ color: snow ? "#CFD7DF" : "#4E5154", roughness: 0.94 });
    const road = new THREE.Mesh(new THREE.BoxGeometry(count + 2, 0.04, 1.5), roadMat);
    road.position.set(0, 0.01, 2.08);
    road.receiveShadow = true;
    scene.add(road);

    for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        const built = buildTerraceHouse(THREE, materials, {
            ...sp,
            snow
        });
        built.root.position.set(startX + i, 0, 0);
        if (withGap && i === 6) {
            built.applyPose("ruined", 0, 4);
        } else if (withGap && i === 14) {
            built.applyPose("damaged", 0, 4);
        } else {
            built.applyPose("lit", 0, 4);
        }
        scene.add(built.root);
    }

    renderer.setClearColor(snow ? 0x8E9CA8 : 0x5B634E, 1);
    renderer.clear();
    renderer.render(scene, cam);

    const out = document.createElement("canvas");
    out.width = frameW;
    out.height = frameH;
    out.getContext("2d").drawImage(glCanvas, 0, 0);
    renderer.renderLists.dispose();
    return { canvas: out, ms: Math.round(performance.now() - t0) };
}

function renderSingleRow(items, { fw = 76, fh = 152, bg = "#5B634E", tilePx = 42 } = {}) {
    glCanvas.width = fw;
    glCanvas.height = fh;
    renderer.setSize(fw, fh, false);
    const halfW = fw / (2 * tilePx);
    const top = fh * 0.72 / tilePx;
    const bottom = -(fh * 0.28) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 36;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    const out = document.createElement("canvas");
    out.width = items.length * fw;
    out.height = fh;
    const ctx = out.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);

    items.forEach((item, idx) => {
        const scene = createScene();
        scene.add(item.root);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, cam);
        ctx.drawImage(glCanvas, idx * fw, 0);
        renderer.renderLists.dispose();
    });
    return out;
}

window.renderCv33Gate = async () => {
    const metrics = { families: {} };

    // IMAGE 1: 24-house streets (flat + sloped) for all 5 families at 100% zoom
    const strips1 = [];
    for (const fam of TERRACE_FAMILY_IDS) {
        const flat = renderStreetStrip(fam, { count: 24, sloped: false, snow: false, withGap: fam === "brick-terrace", scale: 1 });
        const sloped = renderStreetStrip(fam, { count: 24, sloped: true, snow: false, withGap: false, scale: 1 });
        metrics.families[fam] = { flat24Ms: flat.ms, sloped24Ms: sloped.ms };
        strips1.push({ label: \`\${TERRACE_FAMILIES[fam].label} — Flat (24 houses, 100%)\${fam === "brick-terrace" ? " + bombed gap & damaged" : ""}\`, canvas: flat.canvas });
        strips1.push({ label: \`\${TERRACE_FAMILIES[fam].label} — Half-floor sloped (24 houses, 100%)\`, canvas: sloped.canvas });
    }

    const pad = 16;
    const labelH = 26;
    const w1 = Math.max(...strips1.map((s) => s.canvas.width)) + pad * 2;
    const h1 = 46 + strips1.reduce((acc, s) => acc + labelH + s.canvas.height + pad, 0);
    const c1 = document.createElement("canvas");
    c1.width = w1;
    c1.height = h1;
    const ctx1 = c1.getContext("2d");
    ctx1.fillStyle = "#1E2228";
    ctx1.fillRect(0, 0, w1, h1);
    ctx1.fillStyle = "#EFEAE0";
    ctx1.font = "bold 18px sans-serif";
    ctx1.fillText("CV33 Gate — 5 Terrace Families × 24 Houses (Flat & Half-Floor Sloped, 100% Zoom)", pad, 29);

    let y1 = 46;
    for (const s of strips1) {
        ctx1.fillStyle = "#D6DCE4";
        ctx1.font = "bold 13px sans-serif";
        ctx1.fillText(s.label, pad, y1 + 17);
        ctx1.drawImage(s.canvas, pad, y1 + labelH);
        y1 += labelH + s.canvas.height + pad;
    }

    // IMAGE 2: Snow streets (all 5 families), 4 states (incl. bombed wallpaper/fireplace gap), backyards (dry+snow), and 50% zoom comparison
    const snowStrips = [];
    for (const fam of TERRACE_FAMILY_IDS) {
        const sn = renderStreetStrip(fam, { count: 24, sloped: fam === "alpine-terrace", snow: true, withGap: fam === "canal-terrace", scale: 0.5 });
        metrics.families[fam].snow24MsHalf = sn.ms;
        snowStrips.push({ label: \`\${TERRACE_FAMILIES[fam].label} — SNOW\${fam === "alpine-terrace" ? " (sloped)" : ""} (24 houses, 50% zoom)\`, canvas: sn.canvas });
    }

    const statesItems = [];
    const stateLabels = [];
    for (const st of ["lit", "dark", "damaged", "ruined"]) {
        const b = buildTerraceHouse(THREE, materials, { familyId: "brick-terrace", variantIndex: 1, seed: 3311, snow: false });
        b.applyPose(st, 0, 4);
        statesItems.push(b);
        stateLabels.push(\`BRICK \${st.toUpperCase()}\`);
    }
    for (const st of ["lit", "dark", "damaged", "ruined"]) {
        const b = buildTerraceHouse(THREE, materials, { familyId: "canal-terrace", variantIndex: 2, seed: 3522, snow: true });
        b.applyPose(st, 0, 4);
        statesItems.push(b);
        stateLabels.push(\`CANAL SNOW \${st.toUpperCase()}\`);
    }
    const statesCanvas = renderSingleRow(statesItems, { fw: 128, fh: 186, bg: "#4D5544", tilePx: 46 });

    const yardDryItems = BACKYARD_PIECE_KINDS.map((k, i) => {
        const y = buildBackyardPiece(THREE, materials, { kind: k, snow: false, seed: 3920 + i * 7 });
        y.applyPose("lit", 0, 4);
        return y;
    });
    const yardSnowItems = BACKYARD_PIECE_KINDS.map((k, i) => {
        const y = buildBackyardPiece(THREE, materials, { kind: k, snow: true, seed: 3970 + i * 7 });
        y.applyPose("lit", 0, 4);
        return y;
    });
    const yardDryCanvas = renderSingleRow(yardDryItems, { fw: 88, fh: 112, bg: "#5B634E", tilePx: 46 });
    const yardSnowCanvas = renderSingleRow(yardSnowItems, { fw: 88, fh: 112, bg: "#8E9CA8", tilePx: 46 });

    const w2 = Math.max(
        ...snowStrips.map((s) => s.canvas.width),
        statesCanvas.width,
        yardDryCanvas.width + yardSnowCanvas.width + 24
    ) + pad * 2;
    const h2 = 46
        + snowStrips.reduce((a, s) => a + labelH + s.canvas.height + pad, 0)
        + labelH + statesCanvas.height + 24 + pad
        + labelH + yardDryCanvas.height + 24 + pad;
    const c2 = document.createElement("canvas");
    c2.width = w2;
    c2.height = h2;
    const ctx2 = c2.getContext("2d");
    ctx2.fillStyle = "#1E2228";
    ctx2.fillRect(0, 0, w2, h2);
    ctx2.fillStyle = "#EFEAE0";
    ctx2.font = "bold 16px sans-serif";
    ctx2.fillText("CV33 Gate — Snow Streets (50% Zoom), 4 States (Wallpaper & Fireplace Ruin) & 6 Backyards", pad, 29);

    let y2 = 46;
    for (const s of snowStrips) {
        ctx2.fillStyle = "#D6DCE4";
        ctx2.font = "bold 12px sans-serif";
        ctx2.fillText(s.label, pad, y2 + 16);
        ctx2.drawImage(s.canvas, pad, y2 + labelH);
        y2 += labelH + s.canvas.height + pad;
    }

    ctx2.fillStyle = "#D6DCE4";
    ctx2.font = "bold 12px sans-serif";
    ctx2.fillText("All 4 States — lit / dark / damaged / ruined (with neighbour wallpaper & fireplaces)", pad, y2 + 16);
    ctx2.drawImage(statesCanvas, pad, y2 + labelH);
    ctx2.font = "11px sans-serif";
    ctx2.textAlign = "center";
    stateLabels.forEach((lbl, i) => {
        ctx2.fillStyle = "#E6E1D6";
        ctx2.fillText(lbl, pad + i * 128 + 64, y2 + labelH + statesCanvas.height + 15);
    });
    ctx2.textAlign = "left";
    y2 += labelH + statesCanvas.height + 24 + pad;

    ctx2.fillStyle = "#D6DCE4";
    ctx2.font = "bold 12px sans-serif";
    ctx2.fillText("6 Backyard Pieces (Dry & Snow): wall, shed, washing line, coal bunker, vegetables, bicycle", pad, y2 + 16);
    ctx2.drawImage(yardDryCanvas, pad, y2 + labelH);
    ctx2.drawImage(yardSnowCanvas, pad + yardDryCanvas.width + 24, y2 + labelH);
    ctx2.font = "10px sans-serif";
    ctx2.textAlign = "center";
    BACKYARD_PIECE_KINDS.forEach((k, i) => {
        const lbl = k.replace("yard-", "");
        ctx2.fillStyle = "#E6E1D6";
        ctx2.fillText(lbl, pad + i * 88 + 44, y2 + labelH + yardDryCanvas.height + 14);
        ctx2.fillText(lbl + " (snow)", pad + yardDryCanvas.width + 24 + i * 88 + 44, y2 + labelH + yardSnowCanvas.height + 14);
    });

    return {
        streets100: c1.toDataURL("image/png"),
        statesSnow50: c2.toDataURL("image/png"),
        metrics
    };
};
</script>
</body>
</html>`;
}

function startServer() {
    const html = buildHtml();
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
            resolve({ server, url: `http://127.0.0.1:${server.address().port}/harness.html` });
        });
    });
}

function saveDataUrl(dataUrl, dest) {
    fs.writeFileSync(dest, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const outIdx = process.argv.indexOf("--out");
    const outDir = outIdx >= 0 && process.argv[outIdx + 1]
        ? path.resolve(process.argv[outIdx + 1])
        : path.join(ROOT, "scratch-cv33");
    fs.mkdirSync(outDir, { recursive: true });

    const { server, url } = await startServer();
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    try {
        const page = await browser.newPage({ viewport: { width: 1400, height: 1200 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => typeof window.renderCv33Gate === "function");

        const res = await page.evaluate(() => window.renderCv33Gate());
        const p1 = path.join(outDir, "cv33-terrace-streets-100pct.png");
        const p2 = path.join(outDir, "cv33-terrace-states-snow-50pct.png");
        const pm = path.join(outDir, "cv33-terrace-metrics.json");
        saveDataUrl(res.streets100, p1);
        saveDataUrl(res.statesSnow50, p2);
        fs.writeFileSync(pm, JSON.stringify(res.metrics, null, 2) + "\n");
        console.log(`Saved ${p1}`);
        console.log(`Saved ${p2}`);
        console.log(JSON.stringify(res.metrics, null, 2));
    } finally {
        await browser.close();
        server.close();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
