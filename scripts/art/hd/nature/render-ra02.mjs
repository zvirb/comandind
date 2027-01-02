/**
 * Renders all RA02 3D HD PBR nature & ruin sheets into `art/shared/`:
 *   - n-rocks-{temperate,desert,winter}
 *   - n-ruins-{temperate,desert,winter}
 *   - n-tree-damage-{temperate,desert,winter}
 *   - n-tree-debris-{temperate,desert,winter}
 *
 * Uses the exact same camera (50 deg oblique ortho), sun (-8, 12, -8), rim
 * light (8, 6, 8), ACES Filmic tone mapping, and 4x oversampling as
 * `render-nature.mjs` and `render-hd-units.mjs`.
 *
 *   node scripts/art/hd/nature/render-ra02.mjs [id ...]
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { RA02_CATALOG, shapeOfRA02 } from "./ra02Models.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const OVERSAMPLE = 4;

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
        // fallback below
    }
    return CHROME_FALLBACKS.find((p) => fs.existsSync(p));
}

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { buildRA02Model } from "/ra02Models.mjs";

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

function disposeGroup(group) {
    group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
        }
    });
}

window.renderRA02 = ({ spriteId, category, animName, frameIndex, seed, size: [w, h], anchor: [ax, ay], k, ppu }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();
    const isPlant = category === "tree-damage" || category === "tree-debris";
    // Tighter hemi fill on solid rocks/ruins gives richer bevelled facet contrast
    scene.add(new THREE.HemisphereLight(0xd2d6cc, 0x7a7262, isPlant ? 2.1 : 1.48));
    const sun = new THREE.DirectionalLight(0xfff5e4, isPlant ? 2.25 : 2.45);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -7, right: 7, top: 7, bottom: -7 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight(0x9bb8d8, isPlant ? 0.48 : 0.54);
    rim.position.set(8, 6, 8);
    scene.add(sun, rim);

    const [vw, vh] = [w / ppu, h / ppu];
    const camera = new THREE.OrthographicCamera(-ax * vw, (1 - ax) * vw, ay * vh, (ay - 1) * vh, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    camera.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
    camera.lookAt(0, 0, 0);

    const model = buildRA02Model(THREE, spriteId, animName, frameIndex, seed);
    const meshes = [];
    model.traverse((o) => {
        if (o.isMesh) {
            o.castShadow = o.receiveShadow = true;
            meshes.push(o);
        }
    });
    scene.add(model);

    const shoot = () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png").split(",")[1];
    };
    const color = shoot();

    // Separate shadow-only ground pass so shadows never alter the crisp silhouette
    let shadow = null;
    if (animName !== "leaf" && animName !== "twig" && animName !== "splinter" && animName !== "crater") {
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
            new THREE.ShadowMaterial({ opacity: isPlant ? 0.36 : 0.34 })
        );
        ground.receiveShadow = true;
        scene.add(ground);
        const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
        for (const m of meshes) m.material = unseen;
        shadow = shoot();
        ground.geometry.dispose();
        ground.material.dispose();
        unseen.dispose();
    }

    disposeGroup(model);
    return { color, shadow };
};
window.ready = true;
</script>`;

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createRowDrawer("${id}");
`;

const FILES = {
    "/ra02Models.mjs": path.join(HERE, "ra02Models.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(RA02_CATALOG);
for (const id of ids) {
    if (!RA02_CATALOG[id]) throw new Error(`Unknown RA02 set ${id}. Known: ${Object.keys(RA02_CATALOG).join(", ")}`);
}

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const raw = fs.mkdtempSync(path.join(os.tmpdir(), "ra02-"));
const executablePath = findExecutablePath();
const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
    // Render sets in parallel batches of 4 pages to keep SwiftShader snappy
    for (let b = 0; b < ids.length; b += 4) {
        const batch = ids.slice(b, b + 4);
        await Promise.all(batch.map(async (id) => {
            const page = await browser.newPage();
            page.on("pageerror", (error) => console.error(id, error.message));
            await page.goto(`http://127.0.0.1:${server.address().port}/`);
            await page.waitForFunction(() => window.ready);
            const { category, animations: animDefs } = RA02_CATALOG[id];
            const { size, anchor, ppu } = shapeOfRA02(id);
            const animations = {};
            for (const [animName, { frames, seed }] of Object.entries(animDefs)) {
                animations[animName] = { frames, fps: 1, loop: false };
                for (let i = 0; i < frames; i++) {
                    const shot = await page.evaluate((o) => window.renderRA02(o), {
                        spriteId: id,
                        category,
                        animName,
                        frameIndex: i,
                        seed: seed + i,
                        size,
                        anchor,
                        k: OVERSAMPLE,
                        ppu
                    });
                    fs.writeFileSync(path.join(raw, `${id}~${animName}~${i}~color.png`), Buffer.from(shot.color, "base64"));
                    if (shot.shadow) {
                        fs.writeFileSync(path.join(raw, `${id}~${animName}~${i}~shadow.png`), Buffer.from(shot.shadow, "base64"));
                    }
                }
            }
            await page.close();
            const dir = path.join(ROOT, "art/shared", id);
            fs.rmSync(dir, { recursive: true, force: true });
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, "draw.js"), drawFile(id));
            fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify({ size, anchor, facings: 1, team: false, animations }, null, 2)}\n`);
        }));
    }
} finally {
    await browser.close();
    server.close();
}

const py = process.env.PYTHON || (process.platform === "win32" ? "python3" : "python3");
const post = spawnSync(py, [path.join(HERE, "ra02_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
