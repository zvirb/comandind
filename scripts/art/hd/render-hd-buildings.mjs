/**
 * Headless Three.js WebGL HD PBR building sprite-sheet & cameo renderer (DS14).
 *
 * Uses exact 45-degree orthographic projection where 1 tile = 48 px and vertical
 * height moves up-screen by 0.707 * height * 48 px. Outputs:
 *   - art/buildings/<id>/{sheet.png, sheet.team.png, sprite.json, draw.js}
 *   - art/cameos/cameo-<id>/{sprite.json, idle/0-0.png, idle/0-0.team.png}
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    BUILDING_ROLES,
    BUILDING_SPECS,
    CAMEO_SPEC,
    FACTION_PREFIXES,
    TILE,
    getBuildingSheetLayout,
    spriteJsonForBuilding,
    spriteJsonForCameo
} from "../buildingCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");
const BUILDINGS_DIR = path.join(__dirname, "buildings");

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

function resolveTargets(args) {
    if (args.length === 0 || args[0] === "all") {
        const targets = [];
        for (const prefix of Object.keys(FACTION_PREFIXES)) {
            for (const role of BUILDING_ROLES) {
                const id = `${prefix}-${role}`;
                if (fs.existsSync(path.join(BUILDINGS_DIR, `${id}.mjs`))) {
                    targets.push({ id, prefix, role, faction: FACTION_PREFIXES[prefix] });
                }
            }
        }
        return targets;
    }
    const targets = [];
    for (const arg of args) {
        if (arg in FACTION_PREFIXES) {
            for (const role of BUILDING_ROLES) {
                const id = `${arg}-${role}`;
                if (fs.existsSync(path.join(BUILDINGS_DIR, `${id}.mjs`))) {
                    targets.push({ id, prefix: arg, role, faction: FACTION_PREFIXES[arg] });
                }
            }
        } else {
            const dash = arg.indexOf("-");
            const prefix = arg.slice(0, dash);
            const role = arg.slice(dash + 1);
            if (!(prefix in FACTION_PREFIXES) || !BUILDING_SPECS[role]) {
                throw new Error(`Unknown target building or faction: ${arg}`);
            }
            targets.push({ id: arg, prefix, role, faction: FACTION_PREFIXES[prefix] });
        }
    }
    return targets;
}

function buildHarnessHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>HD Building Batch Harness</title></head>
<body style="margin:0;background:transparent;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";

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

function createSceneAndLights() {
    const scene = new THREE.Scene();

    const hemiLight = new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 0.96);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-10, 14, -8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 48;
    const d = 8.5;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x88b4e8, 0.65);
    rimLight.position.set(10, 6, 10);
    scene.add(rimLight);

    return scene;
}

function makeBuildingCamera(frameW, frameH, anchorY, tilePx) {
    const halfW = frameW / (2 * tilePx);
    const top = (anchorY * frameH) / tilePx;
    const bottom = -((1 - anchorY) * frameH) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 120);
    const pitch = Math.PI / 4; // exact 45-degree DS14 projection (0.707 vertical factor)
    const dist = 36;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    return cam;
}

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.42 });
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });

window.renderHdBuilding = async (cfg) => {
    const mod = await import("/hd/buildings/" + cfg.id + ".mjs");
    const scene = createSceneAndLights();

    const paletteKey = cfg.faction === "factionB" ? "nod"
        : cfg.faction === "factionC" ? "voltaic"
        : "gdi";
    const built = mod.buildBuilding(THREE, materials, {
        id: cfg.id,
        role: cfg.role,
        faction: cfg.faction,
        widthTiles: cfg.widthTiles,
        heightTiles: cfg.heightTiles,
        palette: materials.PALETTES[paletteKey]
    });

    const root = built.root;
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
    });
    scene.add(root);

    const meshStates = [];
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        const isTeam = Boolean(obj.userData && obj.userData.team);
        const origMat = obj.material;
        const teamMat = isTeam ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : occluderMat;
        meshStates.push({ mesh: obj, isTeam, origMat, teamMat });
    });

    const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(cfg.widthTiles, cfg.heightTiles) + 10, Math.max(cfg.widthTiles, cfg.heightTiles) * Math.SQRT2 + 10),
        shadowOnlyMat
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.005;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    function setPassMode(mode) {
        if (mode === "color") {
            shadowPlane.visible = false;
            for (const st of meshStates) st.mesh.material = st.origMat;
        } else if (mode === "shadow") {
            shadowPlane.visible = true;
            for (const st of meshStates) st.mesh.material = shadowOnlyMat;
        } else if (mode === "team") {
            shadowPlane.visible = false;
            for (const st of meshStates) st.mesh.material = st.isTeam ? st.teamMat : occluderMat;
        }
    }

    const fw = cfg.frameWidth;
    const fh = cfg.frameHeight;
    const ss = cfg.supersample || 1;
    const ssW = fw * ss;
    const ssH = fh * ss;
    const cols = cfg.columns.length;
    const rows = cfg.rows || 1;

    glCanvas.width = ssW;
    glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);
    const camera = makeBuildingCamera(fw, fh, cfg.anchorY, cfg.tilePx);

    const makeSheetCanvas = () => {
        const c = document.createElement("canvas");
        c.width = cols * ssW;
        c.height = rows * ssH;
        return c;
    };
    const colorSheet = makeSheetCanvas();
    const shadowSheet = makeSheetCanvas();
    const teamSheet = makeSheetCanvas();
    const cCtx = colorSheet.getContext("2d");
    const sCtx = shadowSheet.getContext("2d");
    const tCtx = teamSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            built.applyPose(slot.animation, slot.frame, slot.totalFrames, r);

            setPassMode("color");
            renderer.clear();
            renderer.render(scene, camera);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            setPassMode("shadow");
            renderer.clear();
            renderer.render(scene, camera);
            sCtx.drawImage(glCanvas, c * ssW, r * ssH);

            if (slot.animation !== "destroyed") {
                setPassMode("team");
                renderer.clear();
                renderer.render(scene, camera);
                tCtx.drawImage(glCanvas, c * ssW, r * ssH);
            }
        }
    }

    // DS14 section 7 cameo: 144x108 (2x = 288x216 -> 144x108), building fits middle 100x90 px
    const cw = cfg.cameoWidth * 2;
    const ch = cfg.cameoHeight * 2;
    glCanvas.width = cw;
    glCanvas.height = ch;
    renderer.setSize(cw, ch, false);

    // Center the building silhouette in the cameo frame
    const fitScale = Math.min(100 / fw, 90 / fh);
    const cameoTilePx = cfg.tilePx * fitScale * 2;
    const halfWC = cw / (2 * cameoTilePx);
    const halfHC = ch / (2 * cameoTilePx);
    const cameoCam = new THREE.OrthographicCamera(-halfWC, halfWC, halfHC, -halfHC, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 36;
    const shiftUp = (cfg.anchorY - 0.5) * fh / cfg.tilePx;
    cameoCam.position.set(0, dist * Math.sin(pitch) + shiftUp * 0.65, dist * Math.cos(pitch));
    cameoCam.lookAt(0, shiftUp * 0.65, 0);
    cameoCam.updateProjectionMatrix();

    built.applyPose("idle", 0, 1, 0);

    setPassMode("color");
    renderer.clear();
    renderer.render(scene, cameoCam);
    const cameoColor = glCanvas.toDataURL("image/png");

    setPassMode("shadow");
    renderer.clear();
    renderer.render(scene, cameoCam);
    const cameoShadow = glCanvas.toDataURL("image/png");

    setPassMode("team");
    renderer.clear();
    renderer.render(scene, cameoCam);
    const cameoTeam = glCanvas.toDataURL("image/png");

    renderer.renderLists.dispose();

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png"),
        teamSheet: teamSheet.toDataURL("image/png"),
        cameoColor,
        cameoShadow,
        cameoTeam
    };
};
</script>
</body>
</html>`;
}

function startServer() {
    const harnessHtml = buildHarnessHtml();
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const reqPath = (req.url || "/").split("?")[0];
            if (reqPath === "/harness.html") {
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(harnessHtml);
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
            console.error("404 in HD building harness:", reqPath);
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
    const rawArgs = process.argv.slice(2);
    const args = rawArgs.filter((a) => !a.startsWith("--"));
    const targets = resolveTargets(args);
    if (targets.length === 0) {
        console.error("No matching model files found under scripts/art/hd/buildings/ for args:", args);
        process.exit(1);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmdind-hdb-"));
    const { server, url } = await startServer();
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });

    const manifest = [];
    try {
        const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
        page.on("pageerror", (err) => console.error("[PAGEERROR]", err.message));
        page.on("console", (msg) => {
            if (msg.type() === "error") console.error("[CONSOLE]", msg.text());
        });
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const t of targets) {
            const t0 = Date.now();
            const spec = BUILDING_SPECS[t.role];
            const spriteJson = spriteJsonForBuilding(t.role);
            const layout = getBuildingSheetLayout(spriteJson);
            const [cw, ch] = CAMEO_SPEC.size;
            const sheetPixelsBytes = layout.rows * layout.cols * spriteJson.size[0] * spriteJson.size[1] * 4 * 4;
            const supersample = sheetPixelsBytes > 40_000_000 ? 1 : 2;

            const result = await page.evaluate((cfg) => window.renderHdBuilding(cfg), {
                id: t.id,
                role: t.role,
                faction: t.faction,
                widthTiles: spec.width,
                heightTiles: spec.height,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1],
                tilePx: TILE,
                supersample,
                cameoWidth: cw,
                cameoHeight: ch,
                columns: layout.columns,
                rows: layout.rows
            });

            const bTmp = path.join(tmpDir, t.id);
            fs.mkdirSync(bTmp, { recursive: true });
            const colorSheet = path.join(bTmp, "color.png");
            const shadowSheet = path.join(bTmp, "shadow.png");
            const teamSheet = path.join(bTmp, "team.png");
            const cameoColor = path.join(bTmp, "cameo_color.png");
            const cameoShadow = path.join(bTmp, "cameo_shadow.png");
            const cameoTeam = path.join(bTmp, "cameo_team.png");

            saveDataUrl(result.colorSheet, colorSheet);
            saveDataUrl(result.shadowSheet, shadowSheet);
            saveDataUrl(result.teamSheet, teamSheet);
            saveDataUrl(result.cameoColor, cameoColor);
            saveDataUrl(result.cameoShadow, cameoShadow);
            saveDataUrl(result.cameoTeam, cameoTeam);

            const outBuildingDir = path.join(ROOT, "art/buildings", t.id);
            const outCameoDir = path.join(ROOT, "art/cameos", `cameo-${t.id}`);
            fs.mkdirSync(outBuildingDir, { recursive: true });
            fs.mkdirSync(outCameoDir, { recursive: true });

            fs.writeFileSync(path.join(outBuildingDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            fs.writeFileSync(
                path.join(outBuildingDir, "draw.js"),
                `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n` +
                `import { spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";\n\n` +
                `export const drawFrame = createSheetDrawer("${t.id}", spriteJsonForBuilding("${t.role}"), "buildings");\n`
            );
            fs.writeFileSync(path.join(outCameoDir, "sprite.json"), JSON.stringify(spriteJsonForCameo(), null, 2) + "\n");

            manifest.push({
                id: t.id,
                faction: t.faction,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                supersample,
                density: 1,
                cols: layout.cols,
                rows: layout.rows,
                cameoWidth: cw,
                cameoHeight: ch,
                colorSheet,
                shadowSheet,
                teamSheet,
                cameoColor,
                cameoShadow,
                cameoTeam,
                outUnitDir: outBuildingDir,
                outCameoDir
            });

            console.log(`Rendered building ${t.id} (${layout.cols}x${layout.rows}, ${spriteJson.size[0]}x${spriteJson.size[1]}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }

    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], {
        stdio: "inherit"
    });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (py.status !== 0) {
        process.exit(py.status || 1);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
