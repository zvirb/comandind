/**
 * Renders the seven GV132 3D HD PBR Cherenkovite crystal variety sheets into `art/shared/`:
 *   - `tiberium-field-common-small`  (48x48, 10 outlines x 4 steps = 40 frames)
 *   - `tiberium-field-common-medium` (64x64, 10 outlines x 4 steps = 40 frames)
 *   - `tiberium-field-common-large`  (128x128, 10 outlines x 4 steps = 40 frames)
 *   - `tiberium-field-rich-small`    (48x48, 10 outlines x 4 steps = 40 frames)
 *   - `tiberium-field-rich-medium`   (64x64, 10 outlines x 4 steps = 40 frames)
 *   - `tiberium-field-rich-large`    (128x128, 10 outlines x 4 steps = 40 frames)
 *   - `tiberium-field-seams`         (64x64, straight/bent/forked/cross/end seams + splinters + pebbles = 31 frames)
 *
 * Exact RA03 camera/lighting/tone mapping:
 *   - 50° oblique orthographic camera
 *   - Sun (-8, 12, -8), rim (8, 6, 8), hemi (0xb8c7d9, 0x4a443c, 1.08)
 *   - ACES Filmic exposure 1.12, PCFSoftShadowMap, shadow opacity 0.36
 *   - Shutdown-hang safety: server.closeAllConnections?.() + bounded Promise.race(browser.close())
 *
 * Usage:
 *   node scripts/art/hd/nature/render-crystal-clumps.mjs [sheetId ...]
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    CRYSTAL_CLUMP_SHEET_SPECS,
    CRYSTAL_GROWTH_STEPS,
    CRYSTAL_SEAM_ANIMS,
    CRYSTAL_SIZES,
    SEAM_ANCHOR,
    SEAM_CELL_SIZE,
    SEAM_SHEET_ID
} from "../../../../src/data/crystalVarietyCatalog.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const OVERSAMPLE = 4;

const wanted = new Set(process.argv.slice(2).filter(Boolean));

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
import { buildCrystalClump, buildCrystalSeamPiece, buildCrystalScatterPiece } from "/crystalClumps.mjs";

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

window.renderCrystal = ({ mode, isRich = false, variant, step = 2, sizeId = "medium", piece, sockets, frame = 0, size: [w, h], anchor: [ax, ay], k, ppu }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();

    // Exact RA03 lighting rig
    scene.add(new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 1.08));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 42, left: -7, right: 7, top: 7, bottom: -7 });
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
    if (mode === "clump") obj = buildCrystalClump(THREE, { isRich, variant, step, sizeId });
    else if (mode === "seam") obj = buildCrystalSeamPiece(THREE, { piece, sockets, variant: frame });
    else if (mode === "scatter") obj = buildCrystalScatterPiece(THREE, { kind: piece, variant: frame });
    else throw new Error("Unknown mode: " + mode);

    scene.add(obj);
    renderer.render(scene, camera);
    const color = renderer.domElement.toDataURL("image/png").split(",")[1];

    // Shadow-only pass (0.36 shadow opacity matching RA03 / GV132 spec)
    let shadow = null;
    const meshes = [];
    obj.traverse((o) => { if (o.isMesh && o.castShadow) meshes.push(o); });
    if (meshes.length > 0) {
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
            new THREE.ShadowMaterial({ opacity: 0.36, color: 0x000000 })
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
    "/crystalClumps.mjs": path.join(HERE, "crystalClumps.mjs"),
    "/resources.mjs": path.join(HERE, "resources.mjs"),
    "/three.module.js": path.join(ROOT, "node_modules/three/build/three.module.js"),
    "/three.core.js": path.join(ROOT, "node_modules/three/build/three.core.js")
};

function writeSpriteMeta(dir, id, meta) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify(meta, null, 2)}\n`);
    fs.writeFileSync(
        path.join(dir, "draw.js"),
        `/**\n * GV132 — 3D HD PBR Cherenkovite crystal variety sheet (\`${id}\`).\n * Exact RA03 sun, camera, and GT09 blue Cherenkovite colours.\n */\nimport { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("${id}");\n`
    );
}

const server = http.createServer((req, res) => {
    const file = FILES[req.url];
    res.writeHead(200, { "content-type": file ? "text/javascript" : "text/html" });
    res.end(file ? fs.readFileSync(file) : PAGE);
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const raw = fs.mkdtempSync(path.join(os.tmpdir(), "gv132-"));
const executablePath = findExecutablePath();
const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

const clumpSpecs = CRYSTAL_CLUMP_SHEET_SPECS.filter((s) => wanted.size === 0 || wanted.has(s.id));
const doSeams = wanted.size === 0 || wanted.has(SEAM_SHEET_ID);

try {
    const page = await browser.newPage();
    page.on("pageerror", (error) => console.error("[render-crystal-clumps]", error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready);

    // 1. Render all selected clump sheets (10 outlines x 4 steps)
    for (const spec of clumpSpecs) {
        const sizeCfg = CRYSTAL_SIZES[spec.sizeId];
        const isRich = spec.kind === "rich";
        console.log(`Rendering ${spec.id} (${sizeCfg.size.join("x")}, ${spec.variants.length}x${CRYSTAL_GROWTH_STEPS.length})...`);
        for (const variant of spec.variants) {
            for (let step = 0; step < CRYSTAL_GROWTH_STEPS.length; step++) {
                const shot = await page.evaluate((o) => window.renderCrystal(o), {
                    mode: "clump",
                    isRich,
                    variant,
                    step,
                    sizeId: spec.sizeId,
                    size: sizeCfg.size,
                    anchor: sizeCfg.anchor,
                    k: OVERSAMPLE,
                    ppu: sizeCfg.ppu
                });
                fs.writeFileSync(path.join(raw, `${spec.id}~${variant}~${step}~color.png`), Buffer.from(shot.color, "base64"));
                if (shot.shadow) fs.writeFileSync(path.join(raw, `${spec.id}~${variant}~${step}~shadow.png`), Buffer.from(shot.shadow, "base64"));
            }
        }
        const animations = {};
        for (const variant of spec.variants) {
            animations[variant] = { frames: CRYSTAL_GROWTH_STEPS.length, fps: 1, loop: false };
        }
        writeSpriteMeta(path.join(ROOT, "art/shared", spec.id), spec.id, {
            size: [...sizeCfg.size],
            anchor: [...sizeCfg.anchor],
            facings: 1,
            team: false,
            animations
        });
    }

    // 2. Render seam pieces + loose splinters + pebbles
    if (doSeams) {
        console.log(`Rendering ${SEAM_SHEET_ID} (64x64, ppu=16 exact 48px tile sockets)...`);
        const animations = {};
        for (const [piece, info] of Object.entries(CRYSTAL_SEAM_ANIMS)) {
            const isScatter = piece === "splinters" || piece === "pebbles";
            for (let frame = 0; frame < info.frames; frame++) {
                const shot = await page.evaluate((o) => window.renderCrystal(o), {
                    mode: isScatter ? "scatter" : "seam",
                    piece,
                    sockets: info.sockets,
                    frame,
                    size: SEAM_CELL_SIZE,
                    anchor: SEAM_ANCHOR,
                    k: OVERSAMPLE,
                    ppu: 16
                });
                fs.writeFileSync(path.join(raw, `${SEAM_SHEET_ID}~${piece}~${frame}~color.png`), Buffer.from(shot.color, "base64"));
                if (shot.shadow) fs.writeFileSync(path.join(raw, `${SEAM_SHEET_ID}~${piece}~${frame}~shadow.png`), Buffer.from(shot.shadow, "base64"));
            }
            animations[piece] = { frames: info.frames, fps: info.fps, loop: info.loop };
        }
        writeSpriteMeta(path.join(ROOT, "art/shared", SEAM_SHEET_ID), SEAM_SHEET_ID, {
            size: [...SEAM_CELL_SIZE],
            anchor: [...SEAM_ANCHOR],
            facings: 1,
            team: false,
            animations
        });
    }
} finally {
    // Bounded close to prevent Windows SwiftShader/Playwright shutdown hangs
    await Promise.race([
        browser.close().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 4000))
    ]);
    server.closeAllConnections?.();
    server.close();
}

const py = process.env.PYTHON || (spawnSync("python3", ["--version"]).status === 0 ? "python3" : "python");
const post = spawnSync(py, [path.join(HERE, "crystal_clumps_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
