/**
 * Renders all 41 GV131 3D HD PBR sprite sheets into `art/shared/`:
 *   - 5 GV73 flood object/scene sheets (`n-flood-*`)
 *   - 17 GV28 pollution object/scene sheets (`n-poll-*`)
 *   - 19 GV27 twenty-ideas object/scene sheets (`n-wl-*`)
 *
 * Uses the EXACT RA02 camera & lighting rig:
 *   - 50 deg oblique orthographic camera
 *   - Sun (-8, 12, -8), rim (8, 6, 8), hemisphere fill
 *   - ACES Filmic tone mapping (exposure 1.12), PCFSoftShadowMap
 *   - 4x oversampling, NO outlines, strict 2 px zero-alpha border (`gv131_post.py`)
 *
 * Preserves every sheet's exact existing `sprite.json` (`size`, `anchor`,
 * `facings`, `team`, `animations` with exact names, frame counts, fps, loop).
 *
 * Usage:
 *   node scripts/art/hd/nature/render-gv131.mjs [id ...]
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { GV131_3D_IDS, GV131_3D_SPECS } from "./gv131Catalog.mjs";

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

const PAGE = `<!DOCTYPE html><canvas id="gl"></canvas><script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildGv131FloodModel } from "/nature/gv131FloodModels.mjs";
import { buildGv131PollutionModel } from "/nature/gv131PollutionModels.mjs";
import { buildGv131WlModel } from "/nature/gv131WlModels.mjs";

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
                if (m.map) m.map.dispose();
                if (m.bumpMap) m.bumpMap.dispose();
                m.dispose();
            }
        }
    });
}

window.renderGV131 = ({ spriteId, module, animName, frame, frames, size: [w, h], anchor: [ax, ay], k, ppu, kind, wantShadow, offset }) => {
    renderer.setSize(w * k, h * k, false);
    const scene = new THREE.Scene();
    const isPlant = kind === "plant";
    scene.add(new THREE.HemisphereLight(0xd2d6cc, 0x7a7262, isPlant ? 2.1 : 1.48));
    const sun = new THREE.DirectionalLight(0xfff5e4, isPlant ? 2.25 : 2.45);
    sun.position.set(-8, 12, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { near: 1, far: 45, left: -8, right: 8, top: 8, bottom: -8 });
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

    const model = module === "flood"
        ? buildGv131FloodModel(THREE, materials, spriteId, animName, frame, frames)
        : module === "poll"
            ? buildGv131PollutionModel(THREE, materials, spriteId, animName, frame, frames)
            : buildGv131WlModel(THREE, materials, spriteId, animName, frame, frames);
    if (offset) {
        model.position.set(offset[0], offset[1], offset[2]);
    }

    const shadowCasters = [];
    model.traverse((o) => {
        if (o.isMesh && !o.userData?.noShadow) {
            o.castShadow = o.receiveShadow = true;
            shadowCasters.push(o);
        }
    });
    scene.add(model);

    const shoot = () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png").split(",")[1];
    };
    const color = shoot();

    let shadow = null;
    if (wantShadow && shadowCasters.length > 0) {
        // Hide non-shadow-casting translucent overlays during shadow-only pass
        const hidden = [];
        model.traverse((o) => {
            if (o.isMesh && o.userData?.noShadow && o.visible) {
                o.visible = false;
                hidden.push(o);
            }
        });
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
            new THREE.ShadowMaterial({ opacity: isPlant ? 0.36 : 0.34 })
        );
        ground.receiveShadow = true;
        scene.add(ground);
        const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
        for (const m of shadowCasters) m.material = unseen;
        shadow = shoot();
        ground.geometry.dispose();
        ground.material.dispose();
        unseen.dispose();
        for (const o of hidden) o.visible = true;
    }

    disposeGroup(model);
    return { color, shadow };
};
window.ready = true;
</script>`;

const drawFile = (id) => `import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createRowDrawer("${id}");
`;

const ids = process.argv.slice(2).length ? process.argv.slice(2) : GV131_3D_IDS;
for (const id of ids) {
    if (!GV131_3D_SPECS[id]) throw new Error(`Unknown GV131 sprite ${id}`);
}

const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    if (urlPath === "/") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(PAGE);
        return;
    }
    if (urlPath === "/three.module.js" || urlPath === "/three.core.js") {
        res.writeHead(200, { "content-type": "text/javascript" });
        res.end(fs.readFileSync(path.join(ROOT, "node_modules/three/build", urlPath.slice(1))));
        return;
    }
    if (urlPath.startsWith("/nature/")) {
        const f = path.join(HERE, urlPath.slice("/nature/".length));
        if (fs.existsSync(f)) {
            res.writeHead(200, { "content-type": "text/javascript" });
            res.end(fs.readFileSync(f));
            return;
        }
    }
    if (urlPath.startsWith("/hd/")) {
        const f = path.join(HD_DIR, urlPath.slice("/hd/".length));
        if (fs.existsSync(f)) {
            res.writeHead(200, { "content-type": "text/javascript" });
            res.end(fs.readFileSync(f));
            return;
        }
    }
    res.writeHead(404);
    res.end();
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));

const raw = fs.mkdtempSync(path.join(os.tmpdir(), "gv131-"));
const executablePath = findExecutablePath();
const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
    for (let b = 0; b < ids.length; b += 4) {
        const batch = ids.slice(b, b + 4);
        await Promise.all(batch.map(async (id) => {
            const page = await browser.newPage();
            page.on("pageerror", (error) => console.error(`[PAGEERROR ${id}]`, error.message));
            await page.goto(`http://127.0.0.1:${server.address().port}/`);
            await page.waitForFunction(() => window.ready);

            const dir = path.join(ROOT, "art/shared", id);
            // Preserve EXACT existing sprite.json (size, anchor, facings, team, animations)!
            const spec = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const meta = GV131_3D_SPECS[id];

            for (const [animName, anim] of Object.entries(spec.animations)) {
                for (let i = 0; i < anim.frames; i++) {
                    const shot = await page.evaluate((o) => window.renderGV131(o), {
                        spriteId: id,
                        module: meta.module,
                        animName,
                        frame: i,
                        frames: anim.frames,
                        size: spec.size,
                        anchor: spec.anchor,
                        k: OVERSAMPLE,
                        ppu: meta.ppu,
                        kind: meta.kind,
                        wantShadow: meta.shadow,
                        offset: meta.offset || null
                    });
                    fs.writeFileSync(path.join(raw, `${id}~${animName}~${i}~color.png`), Buffer.from(shot.color, "base64"));
                    if (shot.shadow) {
                        fs.writeFileSync(path.join(raw, `${id}~${animName}~${i}~shadow.png`), Buffer.from(shot.shadow, "base64"));
                    }
                }
            }
            await page.close();
            // Switch draw.js to slice pre-rendered sheet.png; leave sprite.json untouched!
            fs.writeFileSync(path.join(dir, "draw.js"), drawFile(id));
        }));
    }
} finally {
    await browser.close();
    server.close();
}

const py = process.env.PYTHON || "python3";
const post = spawnSync(py, [path.join(HERE, "gv131_post.py"), raw, path.join(ROOT, "art/shared")], { stdio: "inherit" });
fs.rmSync(raw, { recursive: true, force: true });
process.exit(post.status ?? 1);
