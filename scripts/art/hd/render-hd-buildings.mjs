/**
 * Headless Three.js WebGL HD PBR building sprite-sheet & cameo renderer (DS14).
 *
 * Uses exact 45-degree orthographic projection where 1 tile = 48 px and vertical
 * height moves up-screen by 0.707 * height * 48 px. Outputs:
 *   - art/buildings/<id>/{sheet.png, sheet.team.png, sprite.json, draw.js}
 *   - art/cameos/cameo-<id>/{sprite.json, idle/0-0.png, idle/0-0.team.png}
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    BUILDING_ROLES,
    BUILDING_SPECS_1950,
    CAMEO_SPEC,
    CIVILIAN_BUILDING_IDS_1950,
    FACTION_PREFIXES,
    TILE,
    WALL_SPECS_1950,
    buildingSpec,
    getBuildingSheetLayout,
    spriteJsonForBuilding,
    spriteJsonForCameo
} from "../buildingCatalog.js";
import { WALL_DIRECTIONS, WALL_SHAPES } from "../../../src/data/wallShapes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");
const BUILDINGS_DIR = path.join(__dirname, "buildings");

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1254\\chrome-headless-shell-win64\\chrome-headless-shell.exe"
    ].filter(Boolean);
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    return undefined;
}

/** The buildings of a faction: the 2050 set by role (`a-hq`) and the 1950s base game (`a-1950-command-post`, its own spec). */
const buildingsOf = (prefix) => [
    ...BUILDING_ROLES.map((role) => ({ id: `${prefix}-${role}`, role })),
    ...Object.keys({ ...BUILDING_SPECS_1950, ...WALL_SPECS_1950 }).filter((id) => id.startsWith(`${prefix}-`)).map((id) => ({ id, role: id }))
].map((target) => ({ ...target, prefix, faction: FACTION_PREFIXES[prefix] }));

/** `all`, a faction (`a`), the 1950s set of a faction (`a-1950`), neutral civilian buildings (`n-1950`), or a building (`a-hq`, `n-1950-desert-house-1`). */
function resolveTargets(args) {
    const civilianTargets = CIVILIAN_BUILDING_IDS_1950.map((id) => ({ id, role: id, prefix: "n", faction: "neutral" }));
    const all = [...Object.keys(FACTION_PREFIXES).flatMap(buildingsOf), ...civilianTargets];
    const drawn = all.filter(({ id }) => fs.existsSync(path.join(BUILDINGS_DIR, `${id}.mjs`)));
    if (args.length === 0 || args[0] === "all") return drawn;
    return args.flatMap((arg) => {
        if (arg === "n") return drawn.filter(({ prefix }) => prefix === "n");
        if (arg in FACTION_PREFIXES) return drawn.filter(({ prefix }) => prefix === arg);
        if (arg.endsWith("-1950")) return drawn.filter(({ id }) => id.startsWith(`${arg}-`));
        const target = all.find(({ id }) => id === arg);
        if (!target) throw new Error(`Unknown target building or faction: ${arg}`);
        return [target];
    });
}

function buildHarnessHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>HD Building Batch Harness</title></head>
<body style="margin:0;background:transparent;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";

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
if (THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

function createSceneAndLights() {
    const scene = new THREE.Scene();

    const hemiLight = new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.12);
    scene.add(hemiLight);

    // B33: unified sun direction matching trees (render-nature / RA02) & vehicles (render-hd-units)
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-8, 12, -8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 48;
    const d = 8.5;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.03;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0xbad0eb, 0.85);
    rimLight.position.set(10, 7, 12);
    scene.add(rimLight);

    return { scene, dirLight };
}

function makeBuildingCamera(frameW, frameH, anchorY, tilePx) {
    const halfW = frameW / (2 * tilePx);
    const top = (anchorY * frameH) / tilePx;
    const bottom = -((1 - anchorY) * frameH) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 120);
    const pitch = Math.PI / 4; // exact 45-degree DS14 projection (0.707 vertical factor)
    const dist = 36;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    return cam;
}

const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.36, color: 0x000000 });
const casterOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });

/**
 * Where the pieces of a joined wall are cut (GV111): half way to each neighbour, straight across the wall. The model runs
 * on past the cut, so the shadow on both sides of it is that of one long wall. \`reach\` is how much further a cut lies.
 */
function wallCuts(shape, directions, reach = 0) {
    return directions.filter(({ id }) => shape.links.includes(id)).map(({ dx, dy }) => {
        const half = (dx * dx + dy * dy) / 2;
        return new THREE.Plane(new THREE.Vector3(-dx, 0, -dy / Math.SQRT2), half + reach * Math.hypot(dx, dy)).normalize();
    });
}

window.renderHdBuilding = async (cfg) => {
    const mod = await import("/hd/buildings/" + cfg.id + ".mjs");
    const { scene, dirLight } = createSceneAndLights();

    const paletteKey = cfg.faction === "factionB" ? "nod"
        : cfg.faction === "factionC" ? "voltaic"
        : "gdi";
    const built = mod.buildBuilding(THREE, materials, {
        id: cfg.id,
        role: cfg.role,
        faction: cfg.faction,
        widthTiles: cfg.widthTiles,
        heightTiles: cfg.heightTiles,
        wallShapes: cfg.wallShapes, // of a wall that joins up: applyPose's fourth argument is a place in this list
        palette: materials.PALETTES[paletteKey]
    });

    const root = built.root;
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        const isTransparent = Boolean(obj.material && obj.material.transparent && obj.material.opacity < 0.85);
        obj.castShadow = !isTransparent;
        obj.receiveShadow = !isTransparent;
    });

    // CV34: unstretch Z_DEPTH_SCALE -> rotate around Y -> restretch Z_DEPTH_SCALE
    // while lights remain fixed in world space so shadows never mirror.
    let facingPivot = null;
    if (cfg.rotateInHarness && Array.isArray(cfg.facingAngles) && cfg.facingAngles.length > 1) {
        const zStretch = new THREE.Group();
        zStretch.scale.set(1, 1, Math.SQRT2);
        facingPivot = new THREE.Group();
        root.scale.set(1, 1, 1 / Math.SQRT2);
        facingPivot.add(root);
        zStretch.add(facingPivot);
        scene.add(zStretch);
    } else {
        scene.add(root);
    }

    // B33: Lit team-colour mask matching render-hd-units.mjs so large team areas keep directional light & shade
    const meshStates = [];
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        const isTeam = Boolean(obj.userData && obj.userData.team);
        const origMat = obj.material;
        const isTransparent = Boolean(origMat && origMat.transparent && origMat.opacity < 0.85);
        const teamMat = isTeam ? new THREE.MeshStandardMaterial({
            color: 0xffffff,
            bumpMap: origMat?.bumpMap || null,
            bumpScale: origMat?.bumpScale || 0.03,
            roughness: 0.55,
            metalness: 0.14
        }) : occluderMat;
        meshStates.push({ mesh: obj, isTeam, isTransparent, origMat, teamMat });
    });

    // B33: dynamically widen directional light shadow frustum & ground plane so tall/wide buildings never clip shadows
    root.updateMatrixWorld(true);
    const boundsBox = new THREE.Box3().setFromObject(root);
    let neededExtent = 8.5;
    if (!boundsBox.isEmpty()) {
        const bSize = new THREE.Vector3();
        boundsBox.getSize(bSize);
        const maxHoriz = Math.max(
            Math.abs(boundsBox.min.x),
            Math.abs(boundsBox.max.x),
            Math.abs(boundsBox.min.z),
            Math.abs(boundsBox.max.z)
        );
        neededExtent = Math.max(8.5, Math.ceil(maxHoriz + bSize.y * 1.45 + 3));
        if (neededExtent > 8.5) {
            dirLight.shadow.camera.left = -neededExtent;
            dirLight.shadow.camera.right = neededExtent;
            dirLight.shadow.camera.top = neededExtent;
            dirLight.shadow.camera.bottom = -neededExtent;
            dirLight.shadow.camera.far = Math.max(48, neededExtent * 4);
            dirLight.shadow.camera.updateProjectionMatrix();
            const mapDim = neededExtent > 14 ? 2048 : 1024;
            dirLight.shadow.mapSize.width = mapDim;
            dirLight.shadow.mapSize.height = mapDim;
        }
    }

    const planeSpan = Math.max(Math.max(cfg.widthTiles, cfg.heightTiles) * 2.2 + 16, neededExtent * 4);
    const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(planeSpan, planeSpan * Math.SQRT2),
        shadowOnlyMat
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.005;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    function setPassMode(mode) {
        if (mode === "color") {
            shadowPlane.visible = false;
            for (const st of meshStates) st.mesh.material = st.origMat;
        } else if (mode === "shadow") {
            shadowPlane.visible = true;
            for (const st of meshStates) st.mesh.material = st.isTransparent ? occluderMat : casterOnlyMat;
        } else if (mode === "team") {
            shadowPlane.visible = false;
            for (const st of meshStates) st.mesh.material = st.isTeam ? st.teamMat : occluderMat;
        }
    }

    const fw = cfg.frameWidth;
    const fh = cfg.frameHeight;
    const ss = cfg.supersample || 1;
    const ssW = fw * ss;
    const ssH = fh * ss;
    const cols = cfg.columns.length;
    const rows = cfg.rows || 1;
    const emitShadow = cfg.emitShadow !== false;

    glCanvas.width = ssW;
    glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);
    const camera = makeBuildingCamera(fw, fh, cfg.anchorY, cfg.tilePx);

    const makeSheetCanvas = (w = cols * ssW, h = rows * ssH) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        return c;
    };
    const colorSheet = makeSheetCanvas();
    const shadowSheet = emitShadow ? null : makeSheetCanvas();
    const teamSheet = makeSheetCanvas();
    const uncutSheet = cfg.wallShapes ? makeSheetCanvas() : null;
    const cCtx = colorSheet.getContext("2d");
    const sCtx = shadowSheet ? shadowSheet.getContext("2d") : null;
    const tCtx = teamSheet.getContext("2d");
    const uCtx = uncutSheet?.getContext("2d");

    /** ShadowMaterial knows no clipping planes, so the shadow is cut in the picture. On the ground both lie on the same line. */
    function clipShadow(ctx, { links }, left, top) {
        const px = cfg.tilePx * ss;
        const far = 4 * px;
        for (const { id, dx, dy } of cfg.wallDirections) {
            if (!links.includes(id)) continue;
            ctx.translate(left + ssW / 2 + (dx / 2) * px, top + cfg.anchorY * ssH + (dy / 2) * px);
            ctx.rotate(Math.atan2(dy, dx));
            ctx.beginPath();
            ctx.rect(-far, -far, far, 2 * far);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clip();
        }
    }

    for (let r = 0; r < rows; r++) {
        if (facingPivot && Array.isArray(cfg.facingAngles)) {
            facingPivot.rotation.y = cfg.facingAngles[r] || 0;
        }
        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            built.applyPose(slot.animation, slot.frame, slot.totalFrames, r);

            setPassMode("color");
            if (cfg.wallShapes) {
                renderer.clippingPlanes = [];
                renderer.clear();
                renderer.render(scene, camera);
                uCtx.drawImage(glCanvas, c * ssW, r * ssH);
                renderer.clippingPlanes = wallCuts(cfg.wallShapes[r], cfg.wallDirections, 0.5 / cfg.tilePx);
            }
            renderer.clear();
            renderer.render(scene, camera);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            if (!emitShadow && sCtx) {
                setPassMode("shadow");
                renderer.clear();
                renderer.render(scene, camera);
                sCtx.save();
                if (cfg.wallShapes) clipShadow(sCtx, cfg.wallShapes[r], c * ssW, r * ssH);
                sCtx.drawImage(glCanvas, c * ssW, r * ssH);
                sCtx.restore();
            }

            if (slot.animation !== "destroyed") {
                setPassMode("team");
                renderer.clear();
                renderer.render(scene, camera);
                tCtx.drawImage(glCanvas, c * ssW, r * ssH);
            }
        }
    }

    // B33: Separate full-room ground shadow sheet matching GV138 format (shadowScale = 0.5)
    let outShadowDataUrl = null;
    let shadowMeta = null;
    if (emitShadow) {
        const shadowScale = 0.5;
        const padPx = 6;
        let padFactor = 2.6;
        let fit = null;

        for (let attempt = 0; attempt < 3; attempt++) {
            const gw = Math.ceil((fw * padFactor * shadowScale) / 2) * 2;
            const gh = Math.ceil((fh * padFactor * shadowScale) / 2) * 2;
            // shadowSs = 1 is crisp enough because postprocess applies a soft Gaussian penumbra blur
            const shadowSs = 1;
            const glW = gw * shadowSs;
            const glH = gh * shadowSs;
            glCanvas.width = glW;
            glCanvas.height = glH;
            renderer.setSize(glW, glH, false);
            const shadowCam = makeBuildingCamera(gw, gh, 0.5, cfg.tilePx * shadowScale);

            const rawShadow = makeSheetCanvas(cols * gw, rows * gh);
            const rsCtx = rawShadow.getContext("2d");
            rsCtx.imageSmoothingEnabled = true;
            rsCtx.imageSmoothingQuality = "high";

            for (let r = 0; r < rows; r++) {
                if (facingPivot && Array.isArray(cfg.facingAngles)) {
                    facingPivot.rotation.y = cfg.facingAngles[r] || 0;
                }
                for (let c = 0; c < cols; c++) {
                    const slot = cfg.columns[c];
                    built.applyPose(slot.animation, slot.frame, slot.totalFrames, r);
                    setPassMode("shadow");
                    renderer.clear();
                    renderer.render(scene, shadowCam);
                    rsCtx.drawImage(glCanvas, c * gw, r * gh, gw, gh);
                }
            }

            const imgData = rsCtx.getImageData(0, 0, rawShadow.width, rawShadow.height).data;
            const stride = rawShadow.width;
            let minX = gw, minY = gh, maxX = -1, maxY = -1;
            let hitBorder = false;

            for (let r = 0; r < rows; r++) {
                const rowBase = r * gh;
                for (let c = 0; c < cols; c++) {
                    const colBase = c * gw;
                    for (let ly = 0; ly < gh; ly++) {
                        const yOff = (rowBase + ly) * stride;
                        for (let lx = 0; lx < gw; lx++) {
                            if (imgData[(yOff + colBase + lx) * 4 + 3] === 0) continue;
                            if (lx < minX) minX = lx;
                            if (lx > maxX) maxX = lx;
                            if (ly < minY) minY = ly;
                            if (ly > maxY) maxY = ly;
                            if (lx < padPx || ly < padPx || lx >= gw - padPx || ly >= gh - padPx) {
                                hitBorder = true;
                            }
                        }
                    }
                }
            }

            fit = { rawShadow, gw, gh, minX, minY, maxX, maxY, hitBorder };
            if (!hitBorder) break;
            padFactor = Math.min(6.0, padFactor * 1.6);
        }

        const { rawShadow, gw, gh, minX, minY, maxX, maxY } = fit;
        const ox = gw * 0.5;
        const oy = gh * 0.5;
        // Keep enough room around the ground slab footprint for the tight contact AO rim (not sky masts)
        const halfFootW = Math.max(cfg.widthTiles, cfg.heightTiles) * cfg.tilePx * 0.5 * shadowScale;
        const bodyTopS = Math.floor(oy - halfFootW) - 5;
        const bodyBotS = Math.ceil(oy + halfFootW) + 5;
        const bodyLeftS = Math.floor(ox - halfFootW) - 5;
        const bodyRightS = Math.ceil(ox + halfFootW) + 5;
        const x0 = maxX < minX ? Math.max(0, bodyLeftS) : Math.max(0, Math.min(bodyLeftS, minX - padPx));
        const y0 = maxY < minY ? Math.max(0, bodyTopS) : Math.max(0, Math.min(bodyTopS, minY - padPx));
        const x1 = maxX < minX ? Math.min(gw, bodyRightS) : Math.min(gw, Math.max(bodyRightS, maxX + 1 + padPx));
        const y1 = maxY < minY ? Math.min(gh, bodyBotS) : Math.min(gh, Math.max(bodyBotS, maxY + 1 + padPx));
        const cropW = Math.max(2, x1 - x0);
        const cropH = Math.max(2, y1 - y0);
        const sw = cropW % 2 === 0 ? cropW : cropW + 1;
        const sh = cropH % 2 === 0 ? cropH : cropH + 1;

        const cropped = makeSheetCanvas(cols * sw, rows * sh);
        const csCtx = cropped.getContext("2d");
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                csCtx.drawImage(rawShadow, c * gw + x0, r * gh + y0, cropW, cropH, c * sw, r * sh, cropW, cropH);
            }
        }
        outShadowDataUrl = cropped.toDataURL("image/png");
        shadowMeta = {
            shadowSize: [sw, sh],
            shadowAnchor: [
                Math.round(((ox - x0) / sw) * 10000) / 10000,
                Math.round(((oy - y0) / sh) * 10000) / 10000
            ],
            shadowScale,
            shadowHitBorder: fit.hitBorder
        };
    } else {
        outShadowDataUrl = shadowSheet.toDataURL("image/png");
    }
    renderer.clippingPlanes = [];

    // DS14 section 7 cameo: 144x108 (2x = 288x216 -> 144x108), building fits middle 100x90 px
    const cw = cfg.cameoWidth * 2;
    const ch = cfg.cameoHeight * 2;
    glCanvas.width = cw;
    glCanvas.height = ch;
    renderer.setSize(cw, ch, false);

    // Center the building silhouette in the cameo frame
    const fitScale = Math.min(100 / fw, 90 / fh);
    const cameoTilePx = cfg.tilePx * fitScale * 2;
    const halfWC = cw / (2 * cameoTilePx);
    const halfHC = ch / (2 * cameoTilePx);
    const cameoCam = new THREE.OrthographicCamera(-halfWC, halfWC, halfHC, -halfHC, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 36;
    const shiftUp = (cfg.anchorY - 0.5) * fh / cfg.tilePx;
    cameoCam.position.set(0, dist * Math.sin(pitch) + shiftUp * 0.65, dist * Math.cos(pitch));
    cameoCam.lookAt(0, shiftUp * 0.65, 0);
    cameoCam.updateProjectionMatrix();

    const cameoRow = cfg.wallShapes ? cfg.wallShapes.findIndex(({ links }) => links.join() === "E,S") : 0;
    built.applyPose("idle", 0, 1, cameoRow);

    setPassMode("color");
    renderer.clear();
    renderer.render(scene, cameoCam);
    const cameoColor = glCanvas.toDataURL("image/png");

    setPassMode("shadow");
    renderer.clear();
    renderer.render(scene, cameoCam);
    const cameoShadow = glCanvas.toDataURL("image/png");

    setPassMode("team");
    renderer.clear();
    renderer.render(scene, cameoCam);
    const cameoTeam = glCanvas.toDataURL("image/png");

    renderer.renderLists.dispose();

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: outShadowDataUrl,
        teamSheet: teamSheet.toDataURL("image/png"),
        shadowMeta,
        uncutSheet: uncutSheet?.toDataURL("image/png") ?? null,
        cameoColor,
        cameoShadow,
        cameoTeam
    };
};
</script>
</body>
</html>`;
}

function parseFlag(rawArgs, flag) {
    const idx = rawArgs.indexOf(flag);
    if (idx === -1) return null;
    return rawArgs[idx + 1] ?? null;
}

function buildRecipeHarnessHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>CV32 Civilian Recipe Batch Harness</title></head>
<body style="margin:0;background:transparent;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { buildCivilianHouse } from "/hd/civilian-house.mjs";
import {
    HOUSE_RECIPES,
    KIT_PAINT_PALETTES,
    compareSilhouetteMasks,
    generateHouseSpec,
    specSignatureDistance
} from "/hd/civilian-recipes.mjs";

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
if (THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });
const blackMaskMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const paintWallMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
const paintTrimMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const shadowOnlyMat = new THREE.ShadowMaterial({ opacity: 0.42 });

function createScene() {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc2d0df, 0x625a4e, 1.18));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(-10, 14, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 512;
    sun.shadow.mapSize.height = 512;
    const d = 4;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbad0eb, 0.92);
    rim.position.set(8, 7, 12);
    scene.add(rim);

    const plane = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), shadowOnlyMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.005;
    plane.receiveShadow = true;
    scene.add(plane);
    return scene;
}

function makeCam(fw, fh, anchorY, tilePx = 48) {
    const halfW = fw / (2 * tilePx);
    const top = (anchorY * fh) / tilePx;
    const bottom = -((1 - anchorY) * fh) / tilePx;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.1, 120);
    const pitch = Math.PI / 4;
    const dist = 36;
    cam.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    return cam;
}

function renderPass(scene, cam, root, pass, w, h) {
    glCanvas.width = w;
    glCanvas.height = h;
    renderer.setSize(w, h, false);

    const saved = [];
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = pass === "color";
        obj.receiveShadow = pass === "color";
        saved.push([obj, obj.material]);
        if (pass === "silhouette") {
            obj.material = silhouetteMat;
        } else if (pass === "paint") {
            const ch = obj.userData?.paintChannel;
            if (ch === "wall") obj.material = paintWallMat;
            else if (ch === "trim") obj.material = paintTrimMat;
            else obj.material = blackMaskMat;
        } else if (pass === "nightMask") {
            if (obj.userData?.nightGlow && obj.visible) {
                obj.material = new THREE.MeshBasicMaterial({ color: obj.userData.nightGlowColor || "#FFCA7A" });
            } else {
                obj.material = occluderMat;
            }
        }
    });

    renderer.setClearColor(0x000000, pass === "paint" ? 1 : 0);
    renderer.clear();
    renderer.render(scene, cam);

    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    out.getContext("2d").drawImage(glCanvas, 0, 0);
    for (const [obj, mat] of saved) obj.material = mat;
    renderer.setClearColor(0x000000, 0);
    return out;
}

function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function applyPaintTint(baseCanvas, maskCanvas, wallHex, trimHex) {
    const w = baseCanvas.width;
    const h = baseCanvas.height;
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");
    ctx.drawImage(baseCanvas, 0, 0);
    const img = ctx.getImageData(0, 0, w, h);
    const mData = maskCanvas.getContext("2d").getImageData(0, 0, w, h).data;
    const d = img.data;
    const wr = hexToRgb(wallHex);
    const tr = hexToRgb(trimHex);

    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 20) continue;
        const mr = mData[i];
        const mg = mData[i + 1];
        if (mr > 140 && mg < 80) {
            const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 165;
            d[i] = Math.min(255, Math.round(wr[0] * lum));
            d[i + 1] = Math.min(255, Math.round(wr[1] * lum));
            d[i + 2] = Math.min(255, Math.round(wr[2] * lum));
        } else if (mg > 140 && mr < 80) {
            const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 110;
            d[i] = Math.min(255, Math.round(tr[0] * lum));
            d[i + 1] = Math.min(255, Math.round(tr[1] * lum));
            d[i + 2] = Math.min(255, Math.round(tr[2] * lum));
        }
    }
    ctx.putImageData(img, 0, 0);
    return out;
}

function measureTrimmedArea(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 20) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }
    if (maxX < minX) return { w: 0, h: 0, area: 0 };
    return { w: maxX - minX + 1, h: maxY - minY + 1, area: (maxX - minX + 1) * (maxY - minY + 1) };
}

window.renderRecipeBatch = ({ recipeId, count, startSeed }) => {
    const t0 = performance.now();
    const recipe = HOUSE_RECIPES[recipeId];
    const fw = 64;
    const fh = recipe.kitId === "european-brick" ? 164 : 128;
    const anchorY = (fh - 32) / fh;
    const cam = makeCam(fw, fh, anchorY, 48);

    const silW = 48;
    const silH = Math.round((fh / fw) * silW);
    const silCam = makeCam(fw, fh, anchorY, 48);

    const kept = [];
    const keptSilhouettes = [];
    let dropped = 0;
    let attempts = 0;
    const maxAttempts = Math.max(count * 16, 180);

    while (kept.length < count && attempts < maxAttempts) {
        const seed = startSeed + attempts * 19;
        attempts++;
        const spec = generateHouseSpec(recipeId, seed);
        if (kept.some((k) => specSignatureDistance(k.spec, spec) < 0.16)) {
            dropped++;
            continue;
        }

        const scene = createScene();
        const built = buildCivilianHouse(THREE, materials, spec);
        built.applyPose("lit", 0, 4);
        scene.add(built.root);

        const silCanvas = renderPass(scene, silCam, built.root, "silhouette", silW, silH);
        const silPx = silCanvas.getContext("2d").getImageData(0, 0, silW, silH).data;
        const alpha = new Uint8Array(silW * silH);
        for (let i = 0; i < alpha.length; i++) alpha[i] = silPx[i * 4 + 3];

        const tooAlike = keptSilhouettes.some((prev) =>
            compareSilhouetteMasks(prev, alpha, { minDiffRatio: 0.008, maxIou: 0.975 }).tooAlike
        );
        if (tooAlike) {
            dropped++;
            continue;
        }

        const states = {};
        let houseTrimArea = 0;
        let estBytes = 0;
        for (const st of ["lit", "dark", "damaged", "ruined"]) {
            built.applyPose(st, 0, 4);
            const c = renderPass(scene, cam, built.root, "color", fw, fh);
            states[st] = c;
            const trim = measureTrimmedArea(c);
            houseTrimArea += trim.area;
            estBytes += Math.round(c.toDataURL("image/png").length * 0.75);
        }
        built.applyPose("lit", 0, 4);
        const paintMask = renderPass(scene, cam, built.root, "paint", fw, fh);

        keptSilhouettes.push(alpha);
        kept.push({ spec, states, paintMask, houseTrimArea, estBytes });
    }

    // Contact sheet layout: 2 columns of house blocks (each block = 4 states side-by-side)
    const stateList = ["lit", "dark", "damaged", "ruined"];
    const cols = 2;
    const rows = Math.ceil(kept.length / cols);
    const pad = 16;
    const headerH = 66;
    const cardW = fw * 4 + 28;
    const cardH = fh + 32;
    const paintStripH = fh + 92;

    const sheet = document.createElement("canvas");
    sheet.width = cols * cardW + (cols + 1) * pad;
    sheet.height = headerH + rows * (cardH + pad) + paintStripH + pad;
    const ctx = sheet.getContext("2d");

    ctx.fillStyle = "#1E2228";
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    const totalMs = Math.round(performance.now() - t0);
    const avgTrimPx = Math.round(kept.reduce((s, k) => s + k.houseTrimArea, 0) / Math.max(1, kept.length));
    const avgBytes = Math.round(kept.reduce((s, k) => s + k.estBytes, 0) / Math.max(1, kept.length));

    ctx.fillStyle = "#EFEAE0";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText(
        \`CV32 — \${recipe.label} (\${kept.length} distinct, \${dropped} dropped too-alike)\`,
        pad, 28
    );
    ctx.fillStyle = "#B4BCC6";
    ctx.font = "11px sans-serif";
    ctx.fillText(
        \`Render: \${totalMs} ms (\${Math.round(totalMs / Math.max(1, kept.length))} ms/house)  •  Avg 4-state atlas: \${avgTrimPx} px² (\${(avgBytes / 1024).toFixed(1)} KB/house)\`,
        pad, 50
    );

    kept.forEach((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x0 = pad + col * (cardW + pad);
        const y0 = headerH + row * (cardH + pad);

        ctx.fillStyle = "#5B634E";
        ctx.fillRect(x0, y0, cardW, cardH - 26);

        stateList.forEach((st, si) => {
            ctx.drawImage(item.states[st], x0 + 6 + si * (fw + 4), y0);
        });

        ctx.fillStyle = "#2A2F37";
        ctx.fillRect(x0, y0 + cardH - 26, cardW, 26);
        ctx.fillStyle = "#E6E1D6";
        ctx.font = "11px sans-serif";
        ctx.fillText(
            \`#\${idx + 1} (seed \${item.spec.seed}): \${item.spec.floors}F \${item.spec.roof} / \${item.spec.front} / \${item.spec.roofExtra}\`,
            x0 + 8, y0 + cardH - 9
        );
    });

    // Bottom strip: House #1 plain + 5 M43 shaded colours via 2-channel paint mask
    const stripY = headerH + rows * (cardH + pad) + 6;
    ctx.fillStyle = "#262B33";
    ctx.fillRect(pad, stripY, sheet.width - pad * 2, paintStripH - 12);
    ctx.fillStyle = "#EFEAE0";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText("2-Channel Paint Mask (M43): Plain + 5 Period Colours + Mask (R=Wall, G=Trim)", pad + 12, stripY + 22);

    const palette = KIT_PAINT_PALETTES[recipe.kitId];
    const sample = kept[0];
    const tileY = stripY + 34;
    const labels = ["PLAIN", "PAINT 1", "PAINT 2", "PAINT 3", "PAINT 4", "PAINT 5", "MASK"];
    const stepX = Math.floor((sheet.width - pad * 2 - 24) / labels.length);
    labels.forEach((lbl, i) => {
        const tx = pad + 12 + i * stepX;
        ctx.fillStyle = i === 6 ? "#111317" : "#5B634E";
        ctx.fillRect(tx, tileY, fw + 8, fh);
        let drawCanvas = sample.states.lit;
        if (i >= 1 && i <= 5) {
            drawCanvas = applyPaintTint(
                sample.states.lit,
                sample.paintMask,
                palette.walls[i % palette.walls.length],
                palette.trim[i % palette.trim.length]
            );
        } else if (i === 6) {
            drawCanvas = sample.paintMask;
        }
        ctx.drawImage(drawCanvas, tx + 4, tileY);
        ctx.fillStyle = "#D4D8DE";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(lbl, tx + (fw + 8) * 0.5, tileY + fh + 14);
        ctx.textAlign = "left";
    });

    return {
        dataUrl: sheet.toDataURL("image/png"),
        metrics: {
            recipeId,
            kitId: recipe.kitId,
            requested: count,
            kept: kept.length,
            dropped,
            attempts,
            totalMs,
            msPerHouse: Math.round(totalMs / Math.max(1, kept.length)),
            frameSize: [fw, fh],
            avgTrimmedPixels4States: avgTrimPx,
            avgPngBytes4States: avgBytes
        }
    };
};
</script>
</body>
</html>`;
}

function startServer(htmlOverride = null) {
    const harnessHtml = htmlOverride || buildHarnessHtml();
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const reqPath = (req.url || "/").split("?")[0];
            if (reqPath === "/harness.html") {
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(harnessHtml);
                return;
            }
            if (reqPath === "/three.module.js" || reqPath === "/three.core.js") {
                const filePath = path.join(ROOT, "node_modules", "three", "build", reqPath.slice(1));
                res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                fs.createReadStream(filePath).pipe(res);
                return;
            }
            if (reqPath.startsWith("/hd/")) {
                const filePath = path.join(__dirname, reqPath.slice(4));
                if (fs.existsSync(filePath)) {
                    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                    fs.createReadStream(filePath).pipe(res);
                    return;
                }
            }
            if (reqPath === "/favicon.ico") {
                res.writeHead(204);
                res.end();
                return;
            }
            console.error("404 in HD building harness:", reqPath);
            res.writeHead(404);
            res.end("Not found");
        });
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            resolve({ server, url: `http://127.0.0.1:${addr.port}/harness.html` });
        });
    });
}

function saveDataUrl(dataUrl, destPath) {
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
    fs.writeFileSync(destPath, Buffer.from(base64, "base64"));
}

async function runRecipeMode(rawArgs) {
    const recipeId = parseFlag(rawArgs, "--recipe");
    const count = Math.max(1, Math.min(24, Number(parseFlag(rawArgs, "--count") || 12)));
    const startSeed = Number(parseFlag(rawArgs, "--seed") || 101);
    const outDir = parseFlag(rawArgs, "--out")
        ? path.resolve(parseFlag(rawArgs, "--out"))
        : fs.mkdtempSync(path.join(os.tmpdir(), `cmdind-recipe-${recipeId}-`));
    fs.mkdirSync(outDir, { recursive: true });

    const { server, url } = await startServer(buildRecipeHarnessHtml());
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
        page.on("pageerror", (err) => console.error("[PAGEERROR]", err.message));
        page.on("console", (msg) => {
            if (msg.type() === "error") console.error("[CONSOLE]", msg.text());
        });
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => typeof window.renderRecipeBatch === "function");

        const result = await page.evaluate(
            (cfg) => window.renderRecipeBatch(cfg),
            { recipeId, count, startSeed }
        );
        const sheetPath = path.join(outDir, `${recipeId}-contact-sheet.png`);
        const metricsPath = path.join(outDir, `${recipeId}-metrics.json`);
        saveDataUrl(result.dataUrl, sheetPath);
        fs.writeFileSync(metricsPath, JSON.stringify(result.metrics, null, 2) + "\n");
        console.log(`Saved ${sheetPath}`);
        console.log(JSON.stringify(result.metrics, null, 2));
    } finally {
        await browser.close();
        server.close();
    }
}

async function main() {
    const rawArgs = process.argv.slice(2);
    if (rawArgs.includes("--recipe")) {
        await runRecipeMode(rawArgs);
        return;
    }
    const workersArg = Number(parseFlag(rawArgs, "--workers") || 1);
    const workers = Math.max(1, Math.min(8, Number.isFinite(workersArg) ? Math.floor(workersArg) : 1));
    const idsFile = parseFlag(rawArgs, "--ids-file");
    const skipFlags = new Set(["--workers", "--ids-file", "--out", "--recipe", "--count", "--seed"]);
    const args = [];
    for (let i = 0; i < rawArgs.length; i++) {
        if (skipFlags.has(rawArgs[i])) { i++; continue; }
        if (rawArgs[i].startsWith("--")) continue;
        args.push(rawArgs[i]);
    }
    if (idsFile) {
        const listed = JSON.parse(fs.readFileSync(idsFile, "utf8"));
        if (Array.isArray(listed)) args.push(...listed);
    }
    const targets = resolveTargets(args);
    if (targets.length === 0) {
        console.error("No matching model files found under scripts/art/hd/buildings/ for args:", args);
        process.exit(1);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmdind-hdb-"));
    const { server, url } = await startServer();
    const browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });

    const manifest = [];
    const outBuildingDirs = [];
    const errors = [];
    let nextIdx = 0;
    let doneCount = 0;
    const totalCount = targets.length;
    const runStart = Date.now();

    const flushBatch = (batchEntries, batchDirs) => {
        if (batchEntries.length === 0) return;
        const manifestPath = path.join(tmpDir, `manifest-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`);
        fs.writeFileSync(manifestPath, JSON.stringify(batchEntries, null, 2));
        const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], {
            stdio: "inherit"
        });
        for (const dir of batchDirs) {
            const unusedTeam = path.join(dir, "sheet.team.png");
            if (fs.existsSync(unusedTeam)) fs.unlinkSync(unusedTeam);
        }
        for (const entry of batchEntries) {
            try { fs.rmSync(path.dirname(entry.colorSheet), { recursive: true, force: true }); } catch { /* ignore */ }
        }
        try { fs.unlinkSync(manifestPath); } catch { /* ignore */ }
        if (py.status !== 0) {
            throw new Error(`postprocess-hd.py failed with status ${py.status}`);
        }
    };

    try {
        const pageCount = Math.min(workers, targets.length);
        const pages = await Promise.all(Array.from({ length: pageCount }, async () => {
            const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
            page.on("pageerror", (err) => console.error("[PAGEERROR]", err.message));
            page.on("console", (msg) => {
                if (msg.type() === "error") console.error("[CONSOLE]", msg.text());
            });
            await page.goto(url, { waitUntil: "domcontentloaded" });
            return page;
        }));

        const workerRun = async (page) => {
            const localManifest = [];
            const localUnusedDirs = [];
            while (true) {
                const idx = nextIdx++;
                if (idx >= targets.length) break;
                const t = targets[idx];
                const t0 = Date.now();
                try {
                    const spec = buildingSpec(t.role);
                    const spriteJson = spriteJsonForBuilding(t.role);
                    const isNeutral = t.faction === "neutral" || spriteJson.team === false;
                    const layout = getBuildingSheetLayout(spriteJson);
                    const [cw, ch] = CAMEO_SPEC.size;
                    const sheetPixelsBytes = layout.rows * layout.cols * spriteJson.size[0] * spriteJson.size[1] * 4 * 4;
                    const supersample = sheetPixelsBytes > 40_000_000 && !spec.wallShapes ? 1 : 2;

                    const facingIds = Array.isArray(spriteJson.facingIds) ? spriteJson.facingIds : Array.from({ length: spriteJson.facings || 1 }, (_, i) => i * (8 / Math.max(1, spriteJson.facings || 1)));
                    const facingAngles = facingIds.map((f) => (f * Math.PI) / 4);
                    const isCivilian = t.faction === "neutral" && t.id.startsWith("n-1950-");

                    const result = await page.evaluate((cfg) => window.renderHdBuilding(cfg), {
                        id: t.id,
                        role: t.role,
                        faction: t.faction,
                        widthTiles: spec.width,
                        heightTiles: spec.height,
                        wallShapes: spec.wallShapes ? WALL_SHAPES : null,
                        wallDirections: WALL_DIRECTIONS,
                        frameWidth: spriteJson.size[0],
                        frameHeight: spriteJson.size[1],
                        anchorY: spriteJson.anchor[1],
                        tilePx: TILE,
                        supersample,
                        cameoWidth: cw,
                        cameoHeight: ch,
                        columns: layout.columns,
                        rows: layout.rows,
                        facingAngles,
                        rotateInHarness: isCivilian,
                        emitShadow: true
                    });

                    const bTmp = path.join(tmpDir, t.id);
                    fs.mkdirSync(bTmp, { recursive: true });
                    const colorSheet = path.join(bTmp, "color.png");
                    const shadowSheet = path.join(bTmp, "shadow.png");
                    const teamSheet = path.join(bTmp, "team.png");
                    const cameoColor = path.join(bTmp, "cameo_color.png");
                    const cameoShadow = path.join(bTmp, "cameo_shadow.png");
                    const cameoTeam = path.join(bTmp, "cameo_team.png");

                    saveDataUrl(result.colorSheet, colorSheet);
                    saveDataUrl(result.shadowSheet, shadowSheet);
                    saveDataUrl(result.teamSheet, teamSheet);
                    const uncutSheet = result.uncutSheet ? path.join(bTmp, "uncut.png") : null;
                    if (uncutSheet) saveDataUrl(result.uncutSheet, uncutSheet);
                    if (!isNeutral) {
                        saveDataUrl(result.cameoColor, cameoColor);
                        saveDataUrl(result.cameoShadow, cameoShadow);
                        saveDataUrl(result.cameoTeam, cameoTeam);
                    }

                    const outBuildingDir = path.join(ROOT, "art/buildings", t.id);
                    const outCameoDir = path.join(ROOT, "art/cameos", `cameo-${t.id}`);
                    fs.mkdirSync(outBuildingDir, { recursive: true });
                    if (!isNeutral) fs.mkdirSync(outCameoDir, { recursive: true });

                    if (result.shadowMeta) {
                        if (result.shadowMeta.shadowHitBorder) {
                            console.warn(`WARNING: ${t.id} shadow still touched pad border!`);
                        }
                        spriteJson.shadow = true;
                        spriteJson.shadowSize = result.shadowMeta.shadowSize;
                        spriteJson.shadowAnchor = result.shadowMeta.shadowAnchor;
                        spriteJson.shadowScale = result.shadowMeta.shadowScale;
                    }

                    fs.writeFileSync(path.join(outBuildingDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
                    fs.writeFileSync(
                        path.join(outBuildingDir, "draw.js"),
                        `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n` +
                        `import { spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";\n\n` +
                        `export const drawFrame = createSheetDrawer("${t.id}", spriteJsonForBuilding("${t.role}"), "buildings");\n`
                    );
                    if (!isNeutral) {
                        fs.writeFileSync(path.join(outCameoDir, "sprite.json"), JSON.stringify(spriteJsonForCameo(), null, 2) + "\n");
                    } else if (spriteJson.team === false) {
                        localUnusedDirs.push(outBuildingDir);
                    }

                    localManifest.push({
                        id: t.id,
                        faction: t.faction,
                        frameWidth: spriteJson.size[0],
                        frameHeight: spriteJson.size[1],
                        supersample,
                        density: 1,
                        cols: layout.cols,
                        rows: layout.rows,
                        cameoWidth: cw,
                        cameoHeight: ch,
                        colorSheet,
                        shadowSheet,
                        teamSheet,
                        ...(uncutSheet ? { uncutSheet } : {}),
                        separateShadow: Boolean(result.shadowMeta),
                        softShadowBlur: 1.2,
                        buildingContactRim: true,
                        maxShadowAlpha: 92,
                        anchor: spriteJson.anchor,
                        shadowAnchor: result.shadowMeta?.shadowAnchor ?? null,
                        shadowScale: result.shadowMeta?.shadowScale ?? 0.5,
                        footprintHeightPx: spec.height * TILE,
                        ...(isNeutral ? {} : { cameoColor, cameoShadow, cameoTeam, outCameoDir }),
                        outUnitDir: outBuildingDir,
                        skipCameo: isNeutral
                    });

                    doneCount++;
                    const shInfo = result.shadowMeta ? ` shadow=${result.shadowMeta.shadowSize.join("x")}` : "";
                    const elapsed = ((Date.now() - runStart) / 1000).toFixed(0);
                    console.log(`[${doneCount}/${totalCount} ${elapsed}s] Rendered building ${t.id} (${layout.cols}x${layout.rows}, ${spriteJson.size[0]}x${spriteJson.size[1]})${shInfo} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

                    if (localManifest.length >= 20) {
                        flushBatch(localManifest.splice(0), localUnusedDirs.splice(0));
                    }
                } catch (err) {
                    console.error(`[ERROR] ${t.id}: ${err.message}`);
                    errors.push(`${t.id}: ${err.message}`);
                }
            }
            if (localManifest.length > 0) {
                flushBatch(localManifest.splice(0), localUnusedDirs.splice(0));
            }
        };

        await Promise.all(pages.map((p) => workerRun(p)));
    } finally {
        await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
        server.closeAllConnections?.();
        server.close();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    if (errors.length > 0) {
        console.error(`Finished with ${errors.length} errors:\n` + errors.join("\n"));
        process.exit(1);
    }
    console.log(`All ${totalCount} buildings rendered & post-processed in ${((Date.now() - runStart) / 1000).toFixed(1)}s.`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
