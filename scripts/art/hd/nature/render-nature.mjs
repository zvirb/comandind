/**
 * Renders the trees and ground details of `plants.mjs` into
 * `art/shared/<id>/sheet.png`, with the camera and sun of the
 * vehicles (render-hd-units.mjs) and a brighter sky, because leaves let light through. `nature_post.py` makes them small.
 *
 *   node scripts/art/hd/nature/render-nature.mjs [id ...]
 *
 * CHROMIUM_EXECUTABLE_PATH names the browser when Playwright has none.
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { CATALOG, shapeOf } from "./plants.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const OVERSAMPLE = 4;
const PX_PER_UNIT = 16;

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { buildPlant } from "/plants.mjs";
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
window.renderPlant = ({ kind, seed, size: [w, h], anchor: [ax, ay], k, ppu }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xd2d6cc, 0x7a7262, 2.1));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -7, right: 7, top: 7, bottom: -7 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.48);
    rim.position.set(8, 6, 8);
    scene.add(sun, rim);
    const [vw, vh] = [w / ppu, h / ppu];
    const camera = new THREE.OrthographicCamera(-ax * vw, (1 - ax) * vw, ay * vh, (ay - 1) * vh, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    camera.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
    camera.lookAt(0, 0, 0);
    const plant = buildPlant(THREE, kind, seed);
    const meshes = [];
    plant.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; meshes.push(o); } });
    scene.add(plant);
    const shoot = () => { renderer.render(scene, camera); return renderer.domElement.toDataURL("image/png").split(",")[1]; };
    const color = shoot();
    // The shadow alone: the plant still casts it, but isn't drawn
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.36 }));
    ground.receiveShadow = true;
    scene.add(ground);
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    for (const m of meshes) m.material = unseen;
    const shadow = shoot();
    for (const m of meshes) m.geometry.dispose();
    return { color, shadow };
};
window.ready = true;
</script>`;

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createRowDrawer("${id}");
`;
const FILES = {
    "/plants.mjs": path.join(HERE, "plants.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CATALOG);
for (const id of ids) if (!CATALOG[id]) throw new Error(`Unknown set ${id}. Known: ${Object.keys(CATALOG).join(", ")}`);

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));
const raw = fs.mkdtempSync(path.join(os.tmpdir(), "nature-"));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
    // One page per set, side by side
    await Promise.all(ids.map(async (id) => {
        const page = await browser.newPage();
        page.on("pageerror", (error) => console.error(id, error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForFunction(() => window.ready);
        const { size, anchor } = shapeOf(id);
        const animations = {};
        for (const [name, [kind, count, seed]] of Object.entries(CATALOG[id])) {
            animations[name] = { frames: count, fps: 1, loop: false };
            for (let i = 0; i < count; i++) {
                const shot = await page.evaluate((o) => window.renderPlant(o), { kind, seed: seed + i, size, anchor, k: OVERSAMPLE, ppu: PX_PER_UNIT });
                for (const layer of ["color", "shadow"]) fs.writeFileSync(path.join(raw, `${id}~${name}~${i}~${layer}.png`), Buffer.from(shot[layer], "base64"));
            }
        }
        const dir = path.join(ROOT, "art/shared", id);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "draw.js"), drawFile(id));
        fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify({ size, anchor, facings: 1, team: false, animations }, null, 2)}\n`);
    }));
} finally {
    await browser.close();
    server.close();
}
const post = spawnSync(process.env.PYTHON || "python3", [path.join(HERE, "nature_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
