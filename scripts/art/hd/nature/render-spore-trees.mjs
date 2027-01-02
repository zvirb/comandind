/**
 * Renders the 3D diseased leafless spore trees of `sporeTrees.mjs` into
 * `art/shared/n-spore-tree-{temperate,desert,winter}/sheet.png` using the
 * same Three.js camera, sun, rim light and 4x oversampling as `render-nature.mjs`
 * and the vehicles.
 *
 *   node scripts/art/hd/nature/render-spore-trees.mjs [temperate desert winter]
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    SPORE_TREE_ANCHOR,
    SPORE_TREE_CATALOG,
    SPORE_TREE_IDLE_FRAMES,
    SPORE_TREE_SIZE,
    SPORE_TREE_VARIANTS,
    SPORE_TREE_VENT_FRAMES,
    buildSporeTreeAnimations
} from "./sporeTrees.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const OVERSAMPLE = 4;
const PX_PER_UNIT = 16;

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { buildSporeTree } from "/sporeTrees.mjs";
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("gl"), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

function disposeTree(group) {
    group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
            else { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
        }
    });
}

window.renderSporeTree = ({ climate, variantIndex, animation, frame, totalFrames, size: [w, h], anchor: [ax, ay], k, ppu }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xd2d6cc, 0x6e6658, 1.95));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.35);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -7, right: 7, top: 7, bottom: -7 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight(0x9bb8d8, 0.56);
    rim.position.set(8, 6, 8);
    scene.add(sun, rim);

    const [vw, vh] = [w / ppu, h / ppu];
    const camera = new THREE.OrthographicCamera(-ax * vw, (1 - ax) * vw, ay * vh, (ay - 1) * vh, 0.1, 100);
    const pitch = (50 * Math.PI) / 180;
    camera.position.set(0, Math.sin(pitch) * 30, Math.cos(pitch) * 30);
    camera.lookAt(0, 0, 0);

    const { body, glow, dust, shadowMeshes } = buildSporeTree(THREE, climate, variantIndex, animation, frame, totalFrames);
    scene.add(body);
    const shoot = () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png").split(",")[1];
    };

    // Pass 1: shaded 3D tree body + crisp veins
    const color = shoot();

    // Pass 2: emissive glow layer alone (no dark outline, soft bloom halo)
    scene.remove(body);
    scene.add(glow);
    const glowPng = shoot();

    // Pass 3: translucent wind-drifted spore dust alone (no outline, no shadow)
    scene.remove(glow);
    scene.add(dust);
    const dustPng = shoot();

    // Pass 4: ground shadow cast by body meshes alone
    scene.remove(dust);
    scene.add(body);
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
        new THREE.ShadowMaterial({ opacity: 0.36 })
    );
    ground.receiveShadow = true;
    scene.add(ground);
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    for (const m of shadowMeshes) m.material = unseen;
    body.traverse((o) => { if (o.isMesh && !shadowMeshes.includes(o)) o.visible = false; });
    const shadow = shoot();

    disposeTree(body);
    disposeTree(glow);
    disposeTree(dust);
    ground.geometry.dispose();
    ground.material.dispose();
    unseen.dispose();

    return { color, glow: glowPng, dust: dustPng, shadow };
};
window.ready = true;
</script>`;

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createRowDrawer("${id}");
`;

const FILES = {
    "/sporeTrees.mjs": path.join(HERE, "sporeTrees.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const ALL_CLIMATES = Object.keys(SPORE_TREE_CATALOG).map((k) => k.replace("n-spore-tree-", ""));
const climates = process.argv.slice(2).length ? process.argv.slice(2) : ALL_CLIMATES;
for (const c of climates) {
    if (!SPORE_TREE_CATALOG[`n-spore-tree-${c}`]) {
        throw new Error(`Unknown spore tree climate '${c}'. Known: ${ALL_CLIMATES.join(", ")}`);
    }
}

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const raw = fs.mkdtempSync(path.join(os.tmpdir(), "spore-trees-"));
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
    await Promise.all(climates.map(async (climate) => {
        const id = `n-spore-tree-${climate}`;
        const page = await browser.newPage();
        page.on("pageerror", (error) => console.error(id, error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForFunction(() => window.ready);

        const animations = buildSporeTreeAnimations();
        for (let v = 0; v < SPORE_TREE_VARIANTS; v++) {
            for (const [animation, totalFrames] of [["idle", SPORE_TREE_IDLE_FRAMES], ["vent", SPORE_TREE_VENT_FRAMES]]) {
                const rowName = `v${v}-${animation}`;
                for (let f = 0; f < totalFrames; f++) {
                    const shot = await page.evaluate((o) => window.renderSporeTree(o), {
                        climate,
                        variantIndex: v,
                        animation,
                        frame: f,
                        totalFrames,
                        size: SPORE_TREE_SIZE,
                        anchor: SPORE_TREE_ANCHOR,
                        k: OVERSAMPLE,
                        ppu: PX_PER_UNIT
                    });
                    for (const layer of ["color", "glow", "dust", "shadow"]) {
                        fs.writeFileSync(path.join(raw, `${id}~${rowName}~${f}~${layer}.png`), Buffer.from(shot[layer], "base64"));
                    }
                }
            }
        }

        const dir = path.join(ROOT, "art/shared", id);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "draw.js"), drawFile(id));
        fs.writeFileSync(
            path.join(dir, "sprite.json"),
            `${JSON.stringify({ size: SPORE_TREE_SIZE, anchor: SPORE_TREE_ANCHOR, facings: 1, team: false, animations }, null, 2)}\n`
        );
    }));
} finally {
    await browser.close();
    server.close();
}

const post = spawnSync(process.env.PYTHON || "python3", [path.join(HERE, "spore_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
