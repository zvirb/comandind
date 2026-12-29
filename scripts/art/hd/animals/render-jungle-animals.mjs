/**
 * Headless Three.js WebGL HD PBR renderer for all 19 GV101 peaceful jungle
 * animal sprite sheets under `art/shared/n-jungle-<slug>/`.
 *
 * Reuses `scripts/art/hd/animals/beast_post.py` with a per-pose y = 0 waterline
 * clip plane for wading buffalo, tapirs, capybaras, kingfishers, and diving turtles.
 * Supports optional CLI filters:
 *   node scripts/art/hd/animals/render-jungle-animals.mjs [id-or-slug ...]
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
    JUNGLE_ANIMAL_SPECS,
    JUNGLE_DENSITY,
    JUNGLE_PIXELS_PER_METER,
    spriteJsonForJungle
} from "./jungle-animals.mjs";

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
<head><meta charset="utf-8" /><title>HD Jungle Animals Renderer</title></head>
<body style="margin:0;background:transparent;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { buildJungleAnimal, applyJunglePose } from "/jungle-animals.mjs";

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

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 1.05));

const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
sun.position.set(-8, 12, -8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -10, right: 10, top: 10, bottom: -10 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.025;
scene.add(sun);

const rim = new THREE.DirectionalLight(0x9bb8d8, 0.48);
rim.position.set(8, 6, 8);
scene.add(rim);

const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: 0.36, color: 0x000000 })
);
shadowPlane.receiveShadow = true;
shadowPlane.visible = false;
scene.add(shadowPlane);

const pivot = new THREE.Group();
scene.add(pivot);
const shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
const waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 50);
renderer.clippingPlanes = [waterClipPlane];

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

window.renderJungle = ({ id, frameWidth, frameHeight, anchorY, ppm, supersample, facings, columns, castShadow, shadowAnims }) => {
    while (pivot.children.length) pivot.remove(pivot.children[0]);
    const rig = buildJungleAnimal(THREE, id);
    pivot.add(rig.root);

    const meshes = [];
    const mats = new Set();
    const geos = new Set();
    rig.root.traverse((o) => {
        if (o.isMesh) {
            const noShadow = Boolean(o.userData?.noShadow);
            o.castShadow = castShadow && !noShadow;
            o.receiveShadow = !noShadow;
            meshes.push({ mesh: o, origMat: o.material });
            geos.add(o.geometry);
            mats.add(o.material);
        }
    });

    const allowedShadow = shadowAnims ? new Set(shadowAnims) : null;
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
    const cCtx = colorSheet.getContext("2d");

    const shadowSheet = castShadow ? document.createElement("canvas") : null;
    if (shadowSheet) {
        shadowSheet.width = cols * ssW;
        shadowSheet.height = facings * ssH;
    }
    const sCtx = shadowSheet ? shadowSheet.getContext("2d") : null;

    for (let r = 0; r < facings; r++) {
        pivot.rotation.set(0, -(r / facings) * Math.PI * 2, 0);
        for (let c = 0; c < cols; c++) {
            const slot = columns[c];
            applyJunglePose(rig, id, slot.animation, slot.frame, slot.totalFrames);
            waterClipPlane.constant = rig.waterClipConstant ?? 50;

            shadowPlane.visible = false;
            for (const st of meshes) st.mesh.material = st.origMat;
            renderer.clear();
            renderer.render(scene, camera);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            if (sCtx && (!allowedShadow || allowedShadow.has(slot.animation))) {
                shadowPlane.visible = true;
                for (const st of meshes) st.mesh.material = shadowOnlyMat;
                renderer.clear();
                renderer.render(scene, camera);
                sCtx.drawImage(glCanvas, c * ssW, r * ssH);
            }
        }
    }

    pivot.remove(rig.root);
    for (const g of geos) g.dispose();
    for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.bumpMap) m.bumpMap.dispose();
        m.dispose();
    }
    renderer.renderLists.dispose();

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: shadowSheet ? shadowSheet.toDataURL("image/png") : null
    };
};
window.ready = true;
</script>
</body>
</html>`;

const FILES = {
    "/jungle-animals.mjs": path.join(HERE, "jungle-animals.mjs"),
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
    const byKey = new Map(JUNGLE_ANIMAL_SPECS.map((s) => [s.id, s]));
    const targets = args.length > 0
        ? args.map((arg) => {
            const spec = byKey.get(arg) || byKey.get(`n-jungle-${arg}`);
            if (!spec) throw new Error(`Unknown jungle animal "${arg}".`);
            return spec;
        })
        : JUNGLE_ANIMAL_SPECS;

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

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmdind-jungle-"));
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

        for (const spec of targets) {
            const t0 = Date.now();
            const spriteJson = spriteJsonForJungle(spec.id);
            const layout = getSheetLayout(spriteJson);
            const [fw, fh] = spriteJson.size;
            const outDir = path.join(ROOT, "art/shared", spec.id);
            fs.mkdirSync(outDir, { recursive: true });
            fs.writeFileSync(path.join(outDir, "sprite.json"), `${JSON.stringify(spriteJson, null, 2)}\n`);
            fs.writeFileSync(path.join(outDir, "draw.js"), drawFile(spec.id));
            const teamPng = path.join(outDir, "sheet.team.png");
            if (fs.existsSync(teamPng)) fs.unlinkSync(teamPng);

            const castShadow = Boolean(spec.castShadow);
            const result = await page.evaluate((cfg) => window.renderJungle(cfg), {
                id: spec.id,
                frameWidth: fw,
                frameHeight: fh,
                anchorY: spriteJson.anchor[1],
                ppm: JUNGLE_PIXELS_PER_METER,
                supersample: SUPERSAMPLE,
                facings: layout.rows,
                columns: layout.columns,
                castShadow,
                shadowAnims: spec.shadowAnims ? [...spec.shadowAnims] : null
            });

            const colorSheet = path.join(tmpDir, `${spec.id}-color.png`);
            const shadowSheet = result.shadowSheet ? path.join(tmpDir, `${spec.id}-shadow.png`) : null;
            saveDataUrl(result.colorSheet, colorSheet);
            if (shadowSheet) saveDataUrl(result.shadowSheet, shadowSheet);
            manifest.push({
                id: spec.id,
                frameWidth: fw,
                frameHeight: fh,
                cols: layout.cols,
                rows: layout.rows,
                columns: layout.columns,
                supersample: SUPERSAMPLE,
                density: JUNGLE_DENSITY,
                contourWidth: spec.contourWidth ?? JUNGLE_DENSITY,
                castShadow,
                shadowRimPx: 3,
                colorSheet,
                shadowSheet,
                outDir
            });
            console.log(`rendered ${spec.id} (${fw}x${fh} x ${layout.cols}x${layout.rows}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        }
    } finally {
        await browser.close();
        server.close();
    }

    const postScript = path.join(HERE, "beast_post.py");
    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const post = spawnSync(process.env.PYTHON || "python3", [postScript, manifestPath], { stdio: "inherit" });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(post.status ?? 1);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
