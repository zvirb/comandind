/**
 * Headless Three.js WebGL HD PBR renderer for all 12 wild, farm, and village
 * animal species (RA12).
 *
 * Uses the exact camera pitch (50 deg orthographic) and global light rig of
 * render-hd-units.mjs, renders 16 clockwise facings x 22 animation frames at
 * 2x supersampling, then runs `animals_post.py` to write compact sheets under
 * `art/shared/n-animal-<species>/`.
 *
 * Usage:
 *   node scripts/art/hd/animals/render-animals.mjs [species ...]
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { getSheetLayout } from "../../unitCatalog.js";
import {
    ANIMAL_CATALOG,
    ANIMAL_DENSITY,
    ANIMAL_PIXELS_PER_METER,
    ANIMAL_SPECIES,
    spriteJsonForAnimal
} from "./animals.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SUPERSAMPLE = 2;

function findChromiumExecutable() {
    const home = os.homedir();
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "/opt/pw-browsers/chromium",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        path.join(home, "AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe")
    ].filter(Boolean);
    for (const cache of [process.env.PLAYWRIGHT_BROWSERS_PATH, "/opt/ms-playwright", path.join(home, ".cache/ms-playwright")]) {
        if (!cache || !fs.existsSync(cache)) continue;
        for (const name of fs.readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
            candidates.push(path.join(cache, name, "chrome-linux64/chrome"));
            candidates.push(path.join(cache, name, "chrome-linux/chrome"));
        }
    }
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    return undefined;
}

const HARNESS_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>HD Animal Renderer</title></head>
<body style="margin:0;background:transparent;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { buildAnimal, applyAnimalPose } from "/animals.mjs";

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

function makeScene() {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 1.05));

    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -8, right: 8, top: 8, bottom: -8 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.48);
    rim.position.set(8, 6, 8);
    scene.add(rim);

    const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(32, 32).rotateX(-Math.PI / 2),
        new THREE.ShadowMaterial({ opacity: 0.38, color: 0x000000 })
    );
    shadowPlane.receiveShadow = true;
    shadowPlane.visible = false;
    scene.add(shadowPlane);

    return { scene, shadowPlane };
}

function makeCamera(fw, fh, ppm, anchorY, pitchDeg = 50) {
    const viewW = fw / ppm;
    const viewH = fh / ppm;
    const shiftY = ((anchorY ?? 0.5) - 0.5) * viewH;
    const camera = new THREE.OrthographicCamera(
        -viewW / 2, viewW / 2,
        viewH / 2 + shiftY, -viewH / 2 + shiftY,
        0.1, 100
    );
    const pitch = (pitchDeg * Math.PI) / 180;
    camera.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return camera;
}

window.renderAnimal = ({ species, frameWidth, frameHeight, anchorY, ppm, supersample, facings, columns }) => {
    const { scene, shadowPlane } = makeScene();
    const pivot = new THREE.Group();
    scene.add(pivot);
    const rig = buildAnimal(THREE, species);
    pivot.add(rig.root);

    const meshes = [];
    const shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    rig.root.traverse((o) => {
        if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            meshes.push({ mesh: o, origMat: o.material });
        }
    });

    const ssW = frameWidth * supersample;
    const ssH = frameHeight * supersample;
    const cols = columns.length;
    glCanvas.width = ssW;
    glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);
    const camera = makeCamera(frameWidth, frameHeight, ppm, anchorY, 50);

    const colorSheet = document.createElement("canvas");
    colorSheet.width = cols * ssW;
    colorSheet.height = facings * ssH;
    const shadowSheet = document.createElement("canvas");
    shadowSheet.width = cols * ssW;
    shadowSheet.height = facings * ssH;
    const cCtx = colorSheet.getContext("2d");
    const sCtx = shadowSheet.getContext("2d");

    for (let r = 0; r < facings; r++) {
        // Clockwise from North (-Z): 0=N, 4=E (+X), 8=S (+Z), 12=W (-X)
        pivot.rotation.set(0, -(r / facings) * Math.PI * 2, 0);
        for (let c = 0; c < cols; c++) {
            const slot = columns[c];
            applyAnimalPose(rig, species, slot.animation, slot.frame, slot.totalFrames);

            shadowPlane.visible = false;
            for (const st of meshes) st.mesh.material = st.origMat;
            renderer.clear();
            renderer.render(scene, camera);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            shadowPlane.visible = true;
            for (const st of meshes) st.mesh.material = shadowOnlyMat;
            renderer.clear();
            renderer.render(scene, camera);
            sCtx.drawImage(glCanvas, c * ssW, r * ssH);
        }
    }

    for (const st of meshes) {
        st.mesh.geometry.dispose();
        if (st.origMat.map) st.origMat.map.dispose();
        if (st.origMat.bumpMap) st.origMat.bumpMap.dispose();
    }
    shadowOnlyMat.dispose();
    renderer.renderLists.dispose();

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet.toDataURL("image/png")
    };
};
window.ready = true;
</script>
</body>
</html>`;

const FILES = {
    "/animals.mjs": path.join(HERE, "animals.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

function drawFile(id) {
    return `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createSheetDrawer("${id}", undefined, "shared");
`;
}

function saveDataUrl(dataUrl, destPath) {
    fs.writeFileSync(destPath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const args = process.argv.slice(2);
    const targets = args.length > 0 ? args : ANIMAL_SPECIES;
    for (const species of targets) {
        if (!ANIMAL_CATALOG[species]) {
            throw new Error(`Unknown animal species "${species}". Known: ${ANIMAL_SPECIES.join(", ")}`);
        }
    }

    const server = http.createServer((req, res) => {
        const reqPath = (req.url || "/").split("?")[0];
        const file = FILES[reqPath];
        if (file) {
            res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
            fs.createReadStream(file).pipe(res);
            return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(HARNESS_HTML);
    }).listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmdind-animals-"));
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
        await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.ready);

        for (const species of targets) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForAnimal(species);
            const layout = getSheetLayout(spriteJson);
            const [fw, fh] = spriteJson.size;
            const id = `n-animal-${species}`;
            const outDir = path.join(ROOT, "art/shared", id);
            fs.mkdirSync(outDir, { recursive: true });
            fs.writeFileSync(path.join(outDir, "sprite.json"), `${JSON.stringify(spriteJson, null, 2)}\n`);
            fs.writeFileSync(path.join(outDir, "draw.js"), drawFile(id));

            const result = await page.evaluate((cfg) => window.renderAnimal(cfg), {
                species,
                frameWidth: fw,
                frameHeight: fh,
                anchorY: spriteJson.anchor[1],
                ppm: ANIMAL_PIXELS_PER_METER,
                supersample: SUPERSAMPLE,
                facings: layout.rows,
                columns: layout.columns
            });

            const colorSheet = path.join(tmpDir, `${species}-color.png`);
            const shadowSheet = path.join(tmpDir, `${species}-shadow.png`);
            saveDataUrl(result.colorSheet, colorSheet);
            saveDataUrl(result.shadowSheet, shadowSheet);
            manifest.push({
                species,
                frameWidth: fw,
                frameHeight: fh,
                cols: layout.cols,
                rows: layout.rows,
                columns: layout.columns,
                supersample: SUPERSAMPLE,
                density: ANIMAL_DENSITY,
                colorSheet,
                shadowSheet,
                outDir
            });
            console.log(`rendered ${id} (${fw}x${fh} x ${layout.cols}x${layout.rows}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }

    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const post = spawnSync(process.env.PYTHON || "python3", [path.join(HERE, "animals_post.py"), manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(post.status ?? 1);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
