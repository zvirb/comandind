/**
 * Renders the 3D HD PBR Cherenkovite crystals (common cyan-blue broad prisms,
 * rich violet-blue tall spires, 12 stages each) and land/sea diesel seeps into
 * `art/shared/tiberium-field/sheet.png` and `art/shared/marine-oil-hazard/sheet.png`,
 * using the same camera, sun, and tone mapping as `render-hd-units.mjs`.
 *
 * Also preserves `burning-slick` and `oil-fire` rows of `marine-oil-hazard`
 * by rendering them from `scripts/art/marineOilArt.js` during packing.
 *
 *   node scripts/art/hd/nature/render-resources.mjs
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { createCanvas } from "canvas";
import { drawMarineOilHazard } from "../../marineOilArt.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const OVERSAMPLE = 4;
const PX_PER_UNIT = 18; // 64px frame ~= 3.55 world units (plenty of room for tall spires + cracks, 0 clipped!)

const TIB_SIZE = [64, 64];
const TIB_ANCHOR = [0.5, 0.68];
const MARINE_SIZE = [64, 64];
const MARINE_ANCHOR = [0.5, 0.5];

const CHROME_FALLBACKS = [
    process.env.CHROMIUM_EXECUTABLE_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean);

function findExecutablePath() {
    try {
        const pw = chromium.executablePath();
        if (pw && fs.existsSync(pw)) return pw;
    } catch {
        // ignore
    }
    return CHROME_FALLBACKS.find((p) => fs.existsSync(p));
}

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { buildCherenkovite, buildDieselSeep, buildMarineSeep } from "/resources.mjs";

const renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById("gl"),
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true
});
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

window.renderResource = ({ kind, isRich = false, stage = 11, frame = 0, frames = 1, size: [w, h], anchor: [ax, ay], k, ppu }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();

    // Same lighting rig as render-hd-units.mjs (subtle extra fill so translucency pops)
    scene.add(new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 1.08));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -5, right: 5, top: 5, bottom: -5 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.58);
    rim.position.set(8, 6, 8);
    scene.add(sun, rim);

    const [vw, vh] = [w / ppu, h / ppu];
    const camera = new THREE.OrthographicCamera(-ax * vw, (1 - ax) * vw, ay * vh, (ay - 1) * vh, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    camera.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
    camera.lookAt(0, 0, 0);

    let obj;
    if (kind === "crystal") obj = buildCherenkovite(THREE, { isRich, stage });
    else if (kind === "diesel-seep") obj = buildDieselSeep(THREE, { frame, frames });
    else if (kind === "marine-seep") obj = buildMarineSeep(THREE, { frame, frames });
    else throw new Error("Unknown kind: " + kind);

    scene.add(obj);
    renderer.render(scene, camera);
    const color = renderer.domElement.toDataURL("image/png").split(",")[1];

    // Shadow-only pass (only for standing crystals & land seep rim)
    let shadow = null;
    if (kind === "crystal" || kind === "diesel-seep") {
        const meshes = [];
        obj.traverse((o) => { if (o.isMesh && o.castShadow) meshes.push(o); });
        if (meshes.length > 0) {
            const ground = new THREE.Mesh(
                new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2),
                new THREE.ShadowMaterial({ opacity: kind === "crystal" ? 0.34 : 0.24, color: 0x000000 })
            );
            ground.receiveShadow = true;
            scene.add(ground);
            const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
            const hidden = [];
            obj.traverse((o) => { if (o.isMesh) { hidden.push([o, o.material]); o.material = unseen; } });
            renderer.render(scene, camera);
            shadow = renderer.domElement.toDataURL("image/png").split(",")[1];
            for (const [m, mat] of hidden) m.material = mat;
        }
    }

    obj.traverse((o) => {
        if (o.isMesh) {
            o.geometry?.dispose?.();
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
                m?.map?.dispose?.();
                m?.bumpMap?.dispose?.();
                m?.roughnessMap?.dispose?.();
                m?.dispose?.();
            }
        }
    });
    return { color, shadow };
};
window.ready = true;
</script>`;

const FILES = {
    "/resources.mjs": path.join(HERE, "resources.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

function renderSoftGlowPng(filePath, [w, h], [r, g, b]) {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.min(w, h) * 0.42; // well inside outer ring -> 0 clipped!
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0.0, `rgba(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 90)}, 0.78)`);
    grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.54)`);
    grad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, 0.22)`);
    grad.addColorStop(0.84, `rgba(${r}, ${g}, ${b}, 0.05)`);
    grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    fs.writeFileSync(filePath, canvas.toBuffer("image/png"));
}

function renderMarineLegacyRow(rawDir, sprite, anim, frames, size) {
    const [w, h] = size;
    for (let f = 0; f < frames; f++) {
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");
        drawMarineOilHazard(ctx, { animation: anim, frame: f, frames, width: w, height: h, layer: "base" });
        fs.writeFileSync(path.join(rawDir, `${sprite}~${anim}~${f}~direct.png`), canvas.toBuffer("image/png"));
    }
}

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const raw = fs.mkdtempSync(path.join(os.tmpdir(), "ra03-res-"));
const executablePath = findExecutablePath();
const browser = await chromium.launch({
    executablePath,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
    const page = await browser.newPage();
    page.on("pageerror", (error) => console.error("[render-resources]", error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    // 1. Common Cherenkovite (green, 12 stages)
    for (let stage = 0; stage < 12; stage++) {
        const shot = await page.evaluate((o) => window.renderResource(o), {
            kind: "crystal",
            isRich: false,
            stage,
            size: TIB_SIZE,
            anchor: TIB_ANCHOR,
            k: OVERSAMPLE,
            ppu: PX_PER_UNIT
        });
        fs.writeFileSync(path.join(raw, `tiberium-field~green~${stage}~color.png`), Buffer.from(shot.color, "base64"));
        if (shot.shadow) fs.writeFileSync(path.join(raw, `tiberium-field~green~${stage}~shadow.png`), Buffer.from(shot.shadow, "base64"));
    }

    // 2. Rich Cherenkovite (blue, 12 stages)
    for (let stage = 0; stage < 12; stage++) {
        const shot = await page.evaluate((o) => window.renderResource(o), {
            kind: "crystal",
            isRich: true,
            stage,
            size: TIB_SIZE,
            anchor: TIB_ANCHOR,
            k: OVERSAMPLE,
            ppu: PX_PER_UNIT
        });
        fs.writeFileSync(path.join(raw, `tiberium-field~blue~${stage}~color.png`), Buffer.from(shot.color, "base64"));
        if (shot.shadow) fs.writeFileSync(path.join(raw, `tiberium-field~blue~${stage}~shadow.png`), Buffer.from(shot.shadow, "base64"));
    }

    // 3. Land diesel seep (8 slow bubbling frames)
    const landFrames = 8;
    for (let frame = 0; frame < landFrames; frame++) {
        const shot = await page.evaluate((o) => window.renderResource(o), {
            kind: "diesel-seep",
            frame,
            frames: landFrames,
            size: TIB_SIZE,
            anchor: [0.5, 0.5],
            k: OVERSAMPLE,
            ppu: PX_PER_UNIT
        });
        fs.writeFileSync(path.join(raw, `tiberium-field~diesel-seep~${frame}~color.png`), Buffer.from(shot.color, "base64"));
        if (shot.shadow) fs.writeFileSync(path.join(raw, `tiberium-field~diesel-seep~${frame}~shadow.png`), Buffer.from(shot.shadow, "base64"));
    }

    // 4. Soft GV09 night ground glow textures (common cyan-blue, rich violet-blue)
    renderSoftGlowPng(path.join(raw, "tiberium-field~glow-green~0~direct.png"), TIB_SIZE, [34, 211, 238]);
    renderSoftGlowPng(path.join(raw, "tiberium-field~glow-blue~0~direct.png"), TIB_SIZE, [139, 92, 246]);

    // 5. Marine oil seep (6 slow bubbling frames, 3D PBR)
    const marineFrames = 6;
    for (let frame = 0; frame < marineFrames; frame++) {
        const shot = await page.evaluate((o) => window.renderResource(o), {
            kind: "marine-seep",
            frame,
            frames: marineFrames,
            size: MARINE_SIZE,
            anchor: MARINE_ANCHOR,
            k: OVERSAMPLE,
            ppu: PX_PER_UNIT
        });
        fs.writeFileSync(path.join(raw, `marine-oil-hazard~marine-seep~${frame}~color.png`), Buffer.from(shot.color, "base64"));
    }

    // Preserve existing marine-oil-hazard burning-slick and oil-fire animations
    renderMarineLegacyRow(raw, "marine-oil-hazard", "burning-slick", 8, MARINE_SIZE);
    renderMarineLegacyRow(raw, "marine-oil-hazard", "oil-fire", 8, MARINE_SIZE);
} finally {
    await browser.close();
    server.close();
}

// Update sprite.json + draw.js cleanly (never delete existing legacy art source scripts!)
const tibDir = path.join(ROOT, "art/shared/tiberium-field");
fs.mkdirSync(tibDir, { recursive: true });
fs.writeFileSync(path.join(tibDir, "sprite.json"), `${JSON.stringify({
    size: TIB_SIZE,
    anchor: TIB_ANCHOR,
    facings: 1,
    team: false,
    animations: {
        green: { frames: 12, fps: 1, loop: false },
        blue: { frames: 12, fps: 1, loop: false },
        "diesel-seep": { frames: 8, fps: 4, loop: true },
        "glow-green": { frames: 1, fps: 1, loop: false },
        "glow-blue": { frames: 1, fps: 1, loop: false }
    }
}, null, 2)}\n`);
fs.writeFileSync(path.join(tibDir, "draw.js"), `/**\n * 3D HD PBR Cherenkovite crystal fields (common cyan-blue & rich violet-blue,\n * 12 stages each), land diesel seep, and soft GV09 ground glow (RA03 / GT09 / DS15).\n */\nimport { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("tiberium-field");\n`);

const marDir = path.join(ROOT, "art/shared/marine-oil-hazard");
fs.mkdirSync(marDir, { recursive: true });
fs.writeFileSync(path.join(marDir, "sprite.json"), `${JSON.stringify({
    size: MARINE_SIZE,
    anchor: MARINE_ANCHOR,
    facings: 1,
    team: false,
    animations: {
        "marine-seep": { frames: 6, fps: 3, loop: true },
        "burning-slick": { frames: 8, fps: 10, loop: true },
        "oil-fire": { frames: 8, fps: 10, loop: true }
    }
}, null, 2)}\n`);
fs.writeFileSync(path.join(marDir, "draw.js"), `/**\n * 3D HD PBR marine oil seep plus burning water-slick and oil-fire column animations (RA03 / GT08 / HM08).\n */\nimport { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("marine-oil-hazard");\n`);

const py = process.env.PYTHON || (spawnSync("python3", ["--version"]).status === 0 ? "python3" : "python");
const post = spawnSync(py, [path.join(HERE, "resources_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
