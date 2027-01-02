/**
 * Renders all GV81 solid 3D HD PBR sprite sheets into `art/shared/`:
 *   PL06: n-acid-tree-decline, n-acid-rust-vehicle, n-acid-rust-pipe,
 *         n-acid-rust-pylon, n-acid-stone-figure, n-acid-fish-pond,
 *         n-acid-lime-truck (8 clockwise facings!), n-acid-white-water
 *   PL10: n-smog-wall-walkers, n-smog-flare-bus, n-smog-streetlamp
 *
 * Exact RA02 camera & lighting rig:
 *   50° oblique orthographic camera, sun (-8, 12, -8), rim (8, 6, 8),
 *   ACES Filmic tone mapping (exposure 1.12), 4× oversampling, PCF soft shadows,
 *   NO cartoon outlines, clockwise `pivot.rotation.y = -(r / rows) * Math.PI * 2;`.
 *
 * Usage:
 *   node scripts/art/hd/weather/render-gv81.mjs [id ...]
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { GV81_SPRITES } from "../../../../src/data/acidRainSmogCatalog.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HD_DIR = path.resolve(HERE, "..");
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

const SOLID_SPRITES = GV81_SPRITES.filter((s) => s.kind === "solid-3d");

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildGV81Model } from "/gv81Models.mjs";

const materials = createMaterials(THREE);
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
            const list = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of list) {
                if (m.map && m.map.dispose) m.map.dispose();
                if (m.dispose) m.dispose();
            }
        }
    });
}

window.renderGV81 = ({ spriteId, animName, facing, facings, frameIndex, seed, size: [w, h], anchor: [ax, ay], k, ppu }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();
    const isPlant = spriteId.includes("tree-");
    const isSmogNight = spriteId === "n-smog-flare-bus" || spriteId === "n-smog-streetlamp" || spriteId === "n-smog-wall-walkers";
    scene.add(new THREE.HemisphereLight(
        isSmogNight ? 0xbec2b2 : 0xd2d6cc,
        isSmogNight ? 0x5c5240 : 0x7a7262,
        isPlant ? 2.1 : isSmogNight ? 1.25 : 1.55
    ));
    const sun = new THREE.DirectionalLight(isSmogNight ? 0xf6e6c4 : 0xfff5e4, isPlant ? 2.25 : isSmogNight ? 1.85 : 2.42);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 44, left: -8, right: 8, top: 8, bottom: -8 });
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

    const pivot = new THREE.Group();
    const model = buildGV81Model(THREE, materials, spriteId, animName, frameIndex, seed);
    if (facings > 1) {
        // Clockwise rotation matching game facing order: facing 0 = North (-Z)
        pivot.rotation.y = -(facing / facings) * Math.PI * 2;
    }
    pivot.add(model);

    const meshes = [];
    model.traverse((o) => {
        if (o.isMesh) {
            const skipShadow = o.material && o.material.isMeshBasicMaterial && o.material.transparent;
            if (!skipShadow) {
                o.castShadow = o.receiveShadow = true;
                meshes.push(o);
            }
        }
    });
    scene.add(pivot);

    const shoot = () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png").split(",")[1];
    };
    const color = shoot();

    let shadow = null;
    if (!spriteId.includes("pond") && !spriteId.includes("white-water")) {
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
            new THREE.ShadowMaterial({ opacity: isPlant ? 0.36 : 0.34 })
        );
        ground.receiveShadow = true;
        scene.add(ground);
        const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
        const saved = meshes.map((m) => m.material);
        for (const m of meshes) m.material = unseen;
        shadow = shoot();
        meshes.forEach((m, idx) => { m.material = saved[idx]; });
        ground.geometry.dispose();
        ground.material.dispose();
        unseen.dispose();
    }

    disposeGroup(pivot);
    return { color, shadow };
};
window.ready = true;
</script>`;

const FILES = {
    "/gv81Models.mjs": path.join(HERE, "gv81Models.mjs"),
    "/hd/materials.mjs": path.join(HD_DIR, "materials.mjs"),
    "/hd/infantry-rig.mjs": path.join(HD_DIR, "infantry-rig.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

const drawRowFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createRowDrawer("${id}");
`;

const drawSheetFile = (id, spec) => {
    const clean = {
        size: spec.size,
        anchor: spec.anchor,
        facings: spec.facings,
        team: false,
        animations: spec.animations
    };
    return `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createSheetDrawer("${id}", ${JSON.stringify(clean, null, 2)}, "shared");
`;
};

const requested = process.argv.slice(2);
const targets = requested.length
    ? requested.map((id) => {
        const hit = SOLID_SPRITES.find((s) => s.id === id);
        if (!hit) throw new Error(`Unknown GV81 3D sprite id: ${id}`);
        return hit;
    })
    : SOLID_SPRITES;

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const raw = fs.mkdtempSync(path.join(os.tmpdir(), "gv81-"));
const executablePath = findExecutablePath();
const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
    for (let b = 0; b < targets.length; b += 4) {
        const batch = targets.slice(b, b + 4);
        await Promise.all(batch.map(async (spec) => {
            const page = await browser.newPage();
            page.on("pageerror", (error) => console.error(spec.id, error.message));
            await page.goto(`http://127.0.0.1:${server.address().port}/`);
            await page.waitForFunction(() => window.ready);

            const { id, size, anchor, ppu, facings, animations } = spec;
            for (const [animName, def] of Object.entries(animations)) {
                for (let facing = 0; facing < facings; facing++) {
                    for (let i = 0; i < def.frames; i++) {
                        const shot = await page.evaluate((o) => window.renderGV81(o), {
                            spriteId: id,
                            animName,
                            facing,
                            facings,
                            frameIndex: i,
                            seed: 8100 + i,
                            size,
                            anchor,
                            k: OVERSAMPLE,
                            ppu
                        });
                        fs.writeFileSync(path.join(raw, `${id}~${animName}~${facing}~${i}~color.png`), Buffer.from(shot.color, "base64"));
                        if (shot.shadow) {
                            fs.writeFileSync(path.join(raw, `${id}~${animName}~${facing}~${i}~shadow.png`), Buffer.from(shot.shadow, "base64"));
                        }
                    }
                }
            }
            await page.close();

            const dir = path.join(ROOT, "art/shared", id);
            fs.rmSync(dir, { recursive: true, force: true });
            fs.mkdirSync(dir, { recursive: true });
            const jsonOut = { size, anchor, facings, team: false, animations };
            fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify(jsonOut, null, 2)}\n`);
            fs.writeFileSync(path.join(dir, "draw.js"), facings > 1 ? drawSheetFile(id, spec) : drawRowFile(id));
            console.log(`Rendered raw frames for ${id}`);
        }));
    }
} finally {
    await browser.close();
    server.close();
}

const py = process.env.PYTHON || "python3";
const post = spawnSync(py, [path.join(HERE, "gv81_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
