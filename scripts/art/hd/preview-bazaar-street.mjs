/**
 * CV31 Gate preview renderer:
 *   - 30-house flat bazaar street (day & night with GV09 lantern glow) beside a
 *     1950s main tank (a-1950-line-tank + turret) and 4-soldier rifle squad
 *     (a-1950-containment-rifleman), with pedestrians (n-civilian) walking inside
 *     the narrow lane clearly visible at both 100% and 50% zoom.
 *   - 30-house hill-climbing bazaar street (day & night) with half-floor steps.
 *   - All 4 CV01 states (incl. ruined leaving neighbours' inner walls showing)
 *     and modular kit showcase (4 over-lane + 8 stalls/props/cats + 2 hill pieces).
 *
 * Usage:
 *   node scripts/art/hd/preview-bazaar-street.mjs --out <dir>
 */
import fs from "fs";
import path from "path";
import http from "http";
import { fileURLToPath } from "url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1254\\chrome-headless-shell-win64\\chrome-headless-shell.exe"
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p));
}

function buildHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>CV31 Bazaar Street Gate Preview</title></head>
<body style="margin:0;background:#1b1f25;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import {
    BAZAAR_HILL_KINDS,
    BAZAAR_LANE_PROP_KINDS,
    BAZAAR_OVER_LANE_KINDS,
    generateBazaarStreetLayout
} from "/hd/civilian-bazaar-recipes.mjs";
import {
    buildBazaarHillSteps,
    buildBazaarHouse,
    buildBazaarLaneProp,
    buildBazaarOverLane
} from "/hd/civilian-bazaar.mjs";
import { buildUnit as buildLineTank } from "/hd/models/a-1950-line-tank.mjs";
import { buildUnit as buildRifleman } from "/hd/models/a-1950-containment-rifleman.mjs";
import { buildUnit as buildCivilian } from "/hd/models/n-civilian.mjs";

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
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

function createScene(mode = "day", dSpan = 22) {
    const scene = new THREE.Scene();
    if (mode === "night") {
        scene.add(new THREE.HemisphereLight(0x4c6496, 0x1e222e, 0.58));
        const moon = new THREE.DirectionalLight(0x7ea0d8, 0.65);
        moon.position.set(-12, 16, 8);
        scene.add(moon);
    } else {
        scene.add(new THREE.HemisphereLight(0xc8d2de, 0x6e604c, 1.18));
        const sun = new THREE.DirectionalLight(0xfff1d6, 2.25);
        sun.position.set(-16, 20, -10);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.camera.left = -dSpan;
        sun.shadow.camera.right = dSpan;
        sun.shadow.camera.top = dSpan;
        sun.shadow.camera.bottom = -dSpan;
        sun.shadow.bias = -0.0005;
        scene.add(sun);
        const rim = new THREE.DirectionalLight(0xd4c6ae, 0.96);
        rim.position.set(12, 10, 14);
        scene.add(rim);
    }
    return scene;
}

function addUnitModel(scene, builder, { x, y = 0.06, z, scale = 0.24, rotY = 0, night = false }) {
    try {
        const built = builder(THREE, materials, {});
        const root = built.root || built;
        if (built.applyPose) built.applyPose("idle", 0, 4);
        root.position.set(x, y, z);
        root.scale.setScalar(scale);
        root.rotation.y = rotY;
        scene.add(root);
        if (night) {
            const p = new THREE.PointLight(0xffdca0, 1.2, 4.0);
            p.position.set(x + 0.5, y + 0.6, z + 0.4);
            scene.add(p);
        }
    } catch (e) {
        console.warn("Unit skipped:", e?.message || e);
    }
}

function renderBazaarStreet({ hilly = false, mode = "day", scale = 1 } = {}) {
    const t0 = performance.now();
    const layout = generateBazaarStreetLayout(30, { seed: 3101, hilly });
    const tilePx = 42 * scale;
    const totalW = layout.streetSpanTiles + 5.0; // extra perimeter road on left for tank & squad
    const extraH = hilly ? 2.4 : 0;
    const frameW = Math.min(2048, Math.ceil(totalW * tilePx));
    const frameH = Math.ceil((7.2 + extraH) * tilePx);

    glCanvas.width = frameW;
    glCanvas.height = frameH;
    renderer.setSize(frameW, frameH, false);

    const halfW = totalW * 0.5;
    const top = (frameH * 0.72) / (frameW / totalW);
    const bottom = -(frameH * 0.28) / (frameW / totalW);
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 180);
    const pitch = Math.PI / 4;
    const dist = 54;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    const scene = createScene(mode, 24);
    const offsetX = -layout.streetSpanTiles * 0.5 + 1.8;

    // Sandy ground + cobbled narrow bazaar lane + perimeter 2-tile road
    const groundMat = new THREE.MeshStandardMaterial({ color: mode === "night" ? "#26282C" : "#C5AE88", roughness: 0.96 });
    const laneMat = new THREE.MeshStandardMaterial({ color: mode === "night" ? "#34312E" : "#A6967D", roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.BoxGeometry(totalW + 4, 0.05, 16), groundMat);
    ground.position.set(0, -0.02, 0);
    ground.receiveShadow = true;
    scene.add(ground);

    const lane = new THREE.Mesh(new THREE.BoxGeometry(layout.streetSpanTiles + 1, 0.04, 1.9), laneMat);
    lane.position.set(offsetX + layout.streetSpanTiles * 0.5, 0.02, 0.12);
    lane.receiveShadow = true;
    scene.add(lane);

    // Back row (20 taller wall-to-wall houses, 1–4F)
    layout.backRow.forEach((h, i) => {
        const built = buildBazaarHouse(THREE, materials, h);
        built.root.position.set(offsetX + h.x, 0, h.z);
        if (!hilly && i === 7) built.applyPose("ruined", 0, 4);
        else if (!hilly && i === 13) built.applyPose("damaged", 0, 4);
        else built.applyPose("lit", 0, 4);
        scene.add(built.root);
    });

    // Lower front-row shops (10 houses, 1–2F, staggered so lane stays open to view)
    layout.frontRow.forEach((h) => {
        const built = buildBazaarHouse(THREE, materials, h);
        built.root.position.set(offsetX + h.x, 0, h.z + 0.35);
        built.applyPose("lit", 0, 4);
        scene.add(built.root);
    });

    // Elevated over-lane covers (arches, bridge rooms, reed lattice, shade cloths)
    layout.overLane.forEach((ov) => {
        const built = buildBazaarOverLane(THREE, materials, ov);
        built.root.position.set(offsetX + ov.x, ov.hillStep * 0.23, ov.z);
        built.applyPose("lit", 0, 4);
        scene.add(built.root);
        if (mode === "night") {
            const p = new THREE.PointLight(0xffc96b, 2.8, 3.6);
            p.position.set(offsetX + ov.x, ov.hillStep * 0.23 + 0.72, ov.z + 0.1);
            scene.add(p);
        }
    });

    // In-lane stalls, sacks/pots/cats, and merchant cart
    layout.laneProps.forEach((pr) => {
        const built = buildBazaarLaneProp(THREE, materials, pr);
        built.root.position.set(offsetX + pr.x, pr.hillStep * 0.23, pr.z);
        built.applyPose("lit", 0, 4);
        scene.add(built.root);
        if (mode === "night") {
            const p = new THREE.PointLight(0xffbf5e, 2.4, 2.8);
            p.position.set(offsetX + pr.x, pr.hillStep * 0.23 + 0.55, pr.z + 0.1);
            scene.add(p);
        }
    });

    // Hill steps along rising lane
    if (hilly) {
        for (let sx = 1; sx < layout.streetSpanTiles; sx += 3) {
            const step = Math.floor(((layout.streetSpanTiles - sx) / layout.streetSpanTiles) * 6);
            const built = buildBazaarHillSteps(THREE, materials, { kind: "bazaar-hill-steps", seed: 3290 + sx });
            built.root.position.set(offsetX + sx, step * 0.23, 0.22);
            scene.add(built.root);
        }
    }

    // Pedestrians clearly visible inside the narrow lane!
    for (let px = 1.6; px < layout.streetSpanTiles - 1; px += 3.0) {
        const step = hilly ? Math.floor(((layout.streetSpanTiles - px) / layout.streetSpanTiles) * 6) : 0;
        addUnitModel(scene, buildCivilian, {
            x: offsetX + px,
            y: 0.05 + step * 0.23,
            z: 0.28 + ((px * 3) % 2) * 0.18,
            scale: 0.21,
            rotY: (px % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
            night: mode === "night"
        });
    }

    // Main tank + 4-soldier rifle squad parked right beside the bazaar entrance!
    const entranceX = offsetX - 1.5;
    addUnitModel(scene, buildLineTank, { x: entranceX, y: 0.04, z: 0.45, scale: 0.34, rotY: Math.PI * 0.42, night: mode === "night" });
    for (let s = 0; s < 4; s++) {
        addUnitModel(scene, buildRifleman, {
            x: entranceX - 0.8 + (s % 2) * 0.72,
            y: 0.04,
            z: 1.55 + Math.floor(s / 2) * 0.58,
            scale: 0.21,
            rotY: Math.PI * 0.3,
            night: mode === "night"
        });
    }

    renderer.setClearColor(mode === "night" ? 0x151B28 : 0xB89F7A, 1);
    renderer.clear();
    renderer.render(scene, cam);
    const out = document.createElement("canvas");
    out.width = frameW;
    out.height = frameH;
    out.getContext("2d").drawImage(glCanvas, 0, 0);
    renderer.renderLists.dispose();
    return { canvas: out, ms: Math.round(performance.now() - t0) };
}

function renderRow(items, { fw = 96, fh = 132, bg = "#B89F7A", mode = "day", tilePx = 46 } = {}) {
    glCanvas.width = fw;
    glCanvas.height = fh;
    renderer.setSize(fw, fh, false);
    const halfW = fw / (2 * tilePx);
    const top = fh * 0.70 / tilePx;
    const bottom = -(fh * 0.30) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 36;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    const out = document.createElement("canvas");
    out.width = items.length * fw;
    out.height = fh;
    const ctx = out.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);

    items.forEach((it, idx) => {
        const scene = createScene(mode, 6);
        scene.add(it.root);
        if (mode === "night") {
            const p = new THREE.PointLight(0xffc96b, 2.5, 3.5);
            p.position.set(0, 0.75, 0.3);
            scene.add(p);
        }
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, cam);
        ctx.drawImage(glCanvas, idx * fw, 0);
        renderer.renderLists.dispose();
    });
    return out;
}

window.renderCv31Gate = async () => {
    const flatDay = renderBazaarStreet({ hilly: false, mode: "day", scale: 1 });
    const flatNight = renderBazaarStreet({ hilly: false, mode: "night", scale: 1 });
    const hillDay = renderBazaarStreet({ hilly: true, mode: "day", scale: 1 });
    const hillNight = renderBazaarStreet({ hilly: true, mode: "night", scale: 1 });

    const pad = 16;
    const labelH = 26;
    const s1 = [
        { label: "Flat 30-House Bazaar — DAY (100% zoom) • main tank & squad at entrance, people in lane, ruined gap & damaged house", canvas: flatDay.canvas },
        { label: "Flat 30-House Bazaar — NIGHT (100% zoom) • GV09 glowing lanterns & mashrabiya bays", canvas: flatNight.canvas },
        { label: "Hill-Climbing 30-House Bazaar — DAY (100% zoom) • half-floor steps & stacked roofs", canvas: hillDay.canvas },
        { label: "Hill-Climbing 30-House Bazaar — NIGHT (100% zoom) • lantern-lit stepped lane", canvas: hillNight.canvas }
    ];
    const w1 = Math.max(...s1.map((s) => s.canvas.width)) + pad * 2;
    const h1 = 48 + s1.reduce((a, s) => a + labelH + s.canvas.height + pad, 0);
    const c1 = document.createElement("canvas");
    c1.width = w1;
    c1.height = h1;
    const ctx1 = c1.getContext("2d");
    ctx1.fillStyle = "#1D2127";
    ctx1.fillRect(0, 0, w1, h1);
    ctx1.fillStyle = "#EFEAE0";
    ctx1.font = "bold 18px sans-serif";
    ctx1.fillText("CV31 Gate — 30-House Bazaar Street (Flat & Hill, Day & Night, Tank & Squad, 100% Zoom)", pad, 30);
    let y1 = 48;
    for (const s of s1) {
        ctx1.fillStyle = "#DCE2EA";
        ctx1.font = "bold 13px sans-serif";
        ctx1.fillText(s.label, pad, y1 + 17);
        ctx1.drawImage(s.canvas, pad, y1 + labelH);
        y1 += labelH + s.canvas.height + pad;
    }

    // IMAGE 2: 50% zoom streets + 4 states (day & night) + modular kit showcase
    const flatDay50 = renderBazaarStreet({ hilly: false, mode: "day", scale: 0.5 });
    const hillNight50 = renderBazaarStreet({ hilly: true, mode: "night", scale: 0.5 });

    const statesDay = ["lit", "dark", "damaged", "ruined"].map((st) => {
        const b = buildBazaarHouse(THREE, materials, { presetIndex: 9, seed: 3119 });
        b.applyPose(st, 0, 4);
        return b;
    });
    const statesNight = ["lit", "dark", "damaged", "ruined"].map((st) => {
        const b = buildBazaarHouse(THREE, materials, { presetIndex: 9, seed: 3119 });
        b.applyPose(st, 0, 4);
        return b;
    });
    const sDayCanvas = renderRow(statesDay, { fw: 112, fh: 190, bg: "#8F7E62", mode: "day", tilePx: 42 });
    const sNightCanvas = renderRow(statesNight, { fw: 112, fh: 190, bg: "#171F30", mode: "night", tilePx: 42 });

    const kitItems = [
        ...BAZAAR_OVER_LANE_KINDS.map((k, i) => buildBazaarOverLane(THREE, materials, { kind: k, seed: 3201 + i * 7 })),
        ...BAZAAR_LANE_PROP_KINDS.map((k, i) => buildBazaarLaneProp(THREE, materials, { kind: k, seed: 3250 + i * 7 })),
        ...BAZAAR_HILL_KINDS.map((k, i) => buildBazaarHillSteps(THREE, materials, { kind: k, seed: 3290 + i * 7 }))
    ];
    kitItems.forEach((k) => k.applyPose("lit", 0, 4));
    const kitLabels = [...BAZAAR_OVER_LANE_KINDS, ...BAZAAR_LANE_PROP_KINDS, ...BAZAAR_HILL_KINDS]
        .map((k) => k.replace("bazaar-", ""));
    const kitCanvas = renderRow(kitItems, { fw: 90, fh: 120, bg: "#7F7058", mode: "day", tilePx: 44 });

    const w2 = Math.max(flatDay50.canvas.width, hillNight50.canvas.width, sDayCanvas.width + sNightCanvas.width + 24, kitCanvas.width) + pad * 2;
    const h2 = 48 + (labelH + flatDay50.canvas.height + pad) + (labelH + hillNight50.canvas.height + pad)
        + (labelH + sDayCanvas.height + 24 + pad) + (labelH + kitCanvas.height + 24 + pad);
    const c2 = document.createElement("canvas");
    c2.width = w2;
    c2.height = h2;
    const ctx2 = c2.getContext("2d");
    ctx2.fillStyle = "#1D2127";
    ctx2.fillRect(0, 0, w2, h2);
    ctx2.fillStyle = "#EFEAE0";
    ctx2.font = "bold 16px sans-serif";
    ctx2.fillText("CV31 Gate — 50% Zoom, All 4 States (Ruined Inner Walls), Over-Lane, Stalls, Cats & Hill Steps", pad, 30);

    let y2 = 48;
    ctx2.fillStyle = "#DCE2EA"; ctx2.font = "bold 12px sans-serif";
    ctx2.fillText("Flat 30-House Bazaar — DAY (50% zoom)", pad, y2 + 16);
    ctx2.drawImage(flatDay50.canvas, pad, y2 + labelH);
    y2 += labelH + flatDay50.canvas.height + pad;

    ctx2.fillText("Hill-Climbing 30-House Bazaar — NIGHT (50% zoom)", pad, y2 + 16);
    ctx2.drawImage(hillNight50.canvas, pad, y2 + labelH);
    y2 += labelH + hillNight50.canvas.height + pad;

    ctx2.fillText("All 4 States (Day & Night) — lit / dark / damaged / ruined (neighbour inner plaster walls & niches)", pad, y2 + 16);
    ctx2.drawImage(sDayCanvas, pad, y2 + labelH);
    ctx2.drawImage(sNightCanvas, pad + sDayCanvas.width + 24, y2 + labelH);
    ctx2.font = "11px sans-serif"; ctx2.textAlign = "center";
    ["LIT", "DARK", "DAMAGED", "RUINED"].forEach((lbl, i) => {
        ctx2.fillStyle = "#EFEAE0";
        ctx2.fillText("DAY " + lbl, pad + i * 112 + 56, y2 + labelH + sDayCanvas.height + 15);
        ctx2.fillText("NIGHT " + lbl, pad + sDayCanvas.width + 24 + i * 112 + 56, y2 + labelH + sNightCanvas.height + 15);
    });
    ctx2.textAlign = "left";
    y2 += labelH + sDayCanvas.height + 24 + pad;

    ctx2.fillStyle = "#DCE2EA"; ctx2.font = "bold 12px sans-serif";
    ctx2.fillText("Modular Kit: 4 Over-Lane Covers + 6 Stalls + Sacks/Pots/Cats + Cart + 2 Hill Steps/Walls", pad, y2 + 16);
    ctx2.drawImage(kitCanvas, pad, y2 + labelH);
    ctx2.font = "10px sans-serif"; ctx2.textAlign = "center";
    kitLabels.forEach((lbl, i) => {
        ctx2.fillStyle = "#E6E1D6";
        ctx2.fillText(lbl, pad + i * 90 + 45, y2 + labelH + kitCanvas.height + 14);
    });

    return {
        img1: c1.toDataURL("image/png"),
        img2: c2.toDataURL("image/png"),
        timing: { flatDay: flatDay.ms, flatNight: flatNight.ms, hillDay: hillDay.ms, hillNight: hillNight.ms }
    };
};
</script>
</body>
</html>`;
}

function startServer() {
    const html = buildHtml();
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const reqPath = (req.url || "/").split("?")[0];
            if (reqPath === "/harness.html") {
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(html);
                return;
            }
            if (reqPath === "/three.module.js" || reqPath === "/three.core.js") {
                const filePath = path.join(ROOT, "node_modules", "three", "build", reqPath.slice(1));
                res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                fs.createReadStream(filePath).pipe(res);
                return;
            }
            if (reqPath.startsWith("/hd/") || reqPath.startsWith("/lib/")) {
                const sub = reqPath.startsWith("/hd/") ? reqPath.slice(4) : reqPath.slice(5);
                const filePath = path.join(__dirname, sub);
                if (fs.existsSync(filePath)) {
                    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                    fs.createReadStream(filePath).pipe(res);
                    return;
                }
            }
            res.writeHead(404);
            res.end("Not found");
        });
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            resolve({ server, url: `http://127.0.0.1:${server.address().port}/harness.html` });
        });
    });
}

function saveDataUrl(dataUrl, dest) {
    fs.writeFileSync(dest, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

async function main() {
    const outIdx = process.argv.indexOf("--out");
    const outDir = outIdx >= 0 && process.argv[outIdx + 1]
        ? path.resolve(process.argv[outIdx + 1])
        : path.join(ROOT, "scratch-cv31");
    fs.mkdirSync(outDir, { recursive: true });

    const { server, url } = await startServer();
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    try {
        const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
        page.on("pageerror", (e) => console.error("[PAGEERROR]", e.message));
        page.on("console", (m) => { if (m.type() === "error") console.error("[CONSOLE]", m.text()); });
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => typeof window.renderCv31Gate === "function");

        const res = await page.evaluate(() => window.renderCv31Gate());
        const p1 = path.join(outDir, "cv31-bazaar-flat-hill-day-night-100pct.png");
        const p2 = path.join(outDir, "cv31-bazaar-50pct-states-pieces.png");
        saveDataUrl(res.img1, p1);
        saveDataUrl(res.img2, p2);
        console.log(`Saved ${p1}`);
        console.log(`Saved ${p2}`);
        console.log(JSON.stringify(res.timing, null, 2));
    } finally {
        await browser.close();
        server.close();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
