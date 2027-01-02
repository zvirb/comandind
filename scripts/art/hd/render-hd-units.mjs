/**
 * Batch headless Three.js WebGL HD PBR sprite-sheet & cameo renderer.
 *
 * Uses one local HTTP server and one Playwright Chromium session (SwiftShader)
 * to render all requested units at 2x supersampling into sheet canvases (color,
 * ground shadow, Z-occluded PBR team mask) + 3/4 heroic DS10 cameos, then runs
 * `postprocess-hd.py` to downsample with LANCZOS + UnsharpMask + 1px #141418
 * contour and writes `art/units/<id>/` + `art/cameos/cameo-<id>/`.
 *
 * Supports both legacy multi-layer models (`{ root, layers, markers, applyFrame }`)
 * ported from `local/sprite-work-2026-12-22` and new models (`{ root, applyPose }`).
 */
import fs from "fs";
import path from "path";
import http from "http";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import {
    CAMEO_SPEC,
    FACTION_PREFIXES,
    NEUTRAL_UNIT_ROLES,
    NEUTRAL_UNIT_SPECS,
    SPLIT_TURRET_UNITS,
    UNIT_ROLES,
    UNIT_SIZE_FACTORS,
    UNIT_SPECS,
    WORKING_UNIT_ROLES,
    getSheetLayout,
    getUnitRenderSpec,
    spriteJsonForCameo,
    spriteJsonForTurret,
    spriteJsonForUnit
} from "../unitCatalog.js";
import { ROSTER_1950 } from "../../../src/data/roster1950.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");
const MODELS_DIR = path.join(__dirname, "models");

function findChromiumExecutable() {
    const candidates = [
        process.env.CHROMIUM_EXECUTABLE_PATH,
        "/opt/ms-playwright/chromium-1255/chrome-linux64/chrome",
        "/opt/pw-browsers/chromium",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
        "C:\\Users\\marku\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1254\\chrome-headless-shell-win64\\chrome-headless-shell.exe"
    ].filter(Boolean);
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    return undefined;
}

/** Drawing sets: "" is the 2050 set, by role (`a-scout`), "1950-" the 1950s base game, by unit (`a-1950-patrol-car`). */
const ART_SETS = ["", "1950-"];
const ALL_DIRECT_ROLES = [...UNIT_ROLES, ...WORKING_UNIT_ROLES];
/** Drawing spec per unit id of one faction and set. */
const specsOf = (prefix, set) => (set
    ? Object.fromEntries(Object.entries(ROSTER_1950[prefix].units).map(([id, { like }]) => [id, like]))
    : Object.fromEntries(ALL_DIRECT_ROLES.map((role) => [role, role])));

function targetsOf(prefix, sets = ART_SETS) {
    return sets.flatMap((set) => Object.entries(specsOf(prefix, set)).map(([unit, role]) => ({ id: `${prefix}-${set}${unit}`, prefix, role, faction: FACTION_PREFIXES[prefix] })))
        .filter(({ id }) => fs.existsSync(path.join(MODELS_DIR, `${id}.mjs`)));
}

/** `all`, a faction (`a`), the 1950s set of a faction (`a-1950`), a neutral unit (`n-civilian`), or a unit (`a-scout`, `a-1950-patrol-car`). */
function resolveTargets(args) {
    if (args.length === 0 || args[0] === "all") return Object.keys(FACTION_PREFIXES).flatMap((prefix) => targetsOf(prefix));
    return args.flatMap((arg) => {
        const [, prefix, , set, unit] = /^([a-z])(-(1950))?(?:-(.+))?$/.exec(arg) ?? [];
        if (prefix === "n" && unit && NEUTRAL_UNIT_ROLES.includes(unit)) {
            return [{ id: arg, prefix: "n", role: unit, faction: "neutral" }];
        }
        if (prefix === "n" && !unit) {
            return NEUTRAL_UNIT_ROLES
                .filter((r) => fs.existsSync(path.join(MODELS_DIR, `n-${r}.mjs`)))
                .map((r) => ({ id: `n-${r}`, prefix: "n", role: r, faction: "neutral" }));
        }
        if (prefix in FACTION_PREFIXES && !unit) return targetsOf(prefix, set ? ["1950-"] : ART_SETS);
        const role = prefix in FACTION_PREFIXES ? specsOf(prefix, set)[unit] : null;
        if (!role) throw new Error(`Unknown target unit or faction: ${arg}`);
        return [{ id: arg, prefix, role, faction: FACTION_PREFIXES[prefix] }];
    });
}

function buildHarnessHtml() {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>HD Unit Batch Harness</title></head>
<body style="margin:0;background:transparent;overflow:hidden;">
<canvas id="gl"></canvas>
<script type="module">
import * as THREE from "/three.module.js";
import { createMaterials } from "/hd/materials.mjs";
import { applyBreath } from "/hd/infantry-rig.mjs";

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

    const hemiLight = new THREE.HemisphereLight(0xb8c7d9, 0x4a443c, 0.95);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
    dirLight.position.set(-8, 12, -8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 42;
    dirLight.shadow.camera.left = -10;
    dirLight.shadow.camera.right = 10;
    dirLight.shadow.camera.top = 10;
    dirLight.shadow.camera.bottom = -10;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x9bb8d8, 0.48);
    rimLight.position.set(8, 6, 8);
    scene.add(rimLight);

    const shadowGeo = new THREE.PlaneGeometry(36, 36);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.42, color: 0x000000 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0;
    shadowPlane.receiveShadow = true;
    shadowPlane.visible = false;
    scene.add(shadowPlane);

    return { scene, shadowPlane, shadowMat, shadowGeo, dirLight };
}

function makeCamera(fw, fh, ppm, anchorY, pitchDeg = 50) {
    const viewW = fw / ppm;
    const viewH = fh / ppm;
    const shiftY = ((anchorY ?? 0.5) - 0.5) * viewH;
    const camera = new THREE.OrthographicCamera(
        -viewW / 2,
        viewW / 2,
        viewH / 2 + shiftY,
        -viewH / 2 + shiftY,
        0.1,
        100
    );
    const pitchRad = (pitchDeg * Math.PI) / 180;
    const camDist = 30;
    camera.position.set(0, Math.sin(pitchRad) * camDist, Math.cos(pitchRad) * camDist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return camera;
}

function buildFxGroup(THREE, isVoltaic) {
    const fx = new THREE.Group();
    fx.visible = false;
    fx.userData.isFx = true;

    const flashColor = isVoltaic ? 0x67e8f9 : 0xffdd55;
    const coreColor = isVoltaic ? 0xe0f2fe : 0xffffff;
    const flashMat = new THREE.MeshBasicMaterial({ color: flashColor });
    const coreMat = new THREE.MeshBasicMaterial({ color: coreColor });
    const smokeMat = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.95, metalness: 0.0 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });

    const muzzleGroup = new THREE.Group();
    fx.add(muzzleGroup);

    const blastGroup = new THREE.Group();
    const coreBlast = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), coreMat);
    coreBlast.position.set(0, 1.35, 0);
    const outerBlast = new THREE.Mesh(new THREE.OctahedronGeometry(1.12, 0), fireMat);
    outerBlast.position.set(0, 1.25, 0);
    outerBlast.rotation.set(0.3, 0.5, 0.2);
    const sideBlast = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), flashMat);
    sideBlast.position.set(0.52, 1.55, -0.25);
    const sideBlast2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), flashMat);
    sideBlast2.position.set(-0.48, 1.40, 0.30);
    blastGroup.add(outerBlast, coreBlast, sideBlast, sideBlast2);
    blastGroup.visible = false;
    fx.add(blastGroup);

    const smokeGroup = new THREE.Group();
    const s1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), smokeMat);
    s1.position.set(-0.2, 1.25, 0.1);
    const s2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), smokeMat);
    s2.position.set(0.35, 1.55, -0.2);
    const s3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), fireMat);
    s3.position.set(0.05, 0.85, 0.05);
    smokeGroup.add(s1, s2, s3);
    smokeGroup.visible = false;
    fx.add(smokeGroup);

    fx.traverse((c) => {
        c.userData.isFx = true;
        c.castShadow = false;
        c.receiveShadow = false;
    });

    return { fx, muzzleGroup, blastGroup, smokeGroup, flashMat, coreMat };
}

function populateMuzzleFlashes(THREE, muzzleGroup, muzzles, scale, flashMat, coreMat) {
    while (muzzleGroup.children.length > 0) muzzleGroup.remove(muzzleGroup.children[0]);
    const list = muzzles && muzzles.length > 0 ? muzzles : [new THREE.Vector3(0, 1.1, -2.5)];
    for (const m of list) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28 * scale, 1.15 * scale, 7), flashMat);
        cone.rotation.x = -Math.PI / 2;
        cone.position.set(m.x, m.y, m.z - 0.45 * scale);
        cone.userData.isFx = true;
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.26 * scale, 8, 6), coreMat);
        core.position.set(m.x, m.y, m.z - 0.08 * scale);
        core.userData.isFx = true;
        muzzleGroup.add(cone, core);
    }
}

function autoTagLegacyTeamMeshes(unit, role) {
    let existing = 0;
    unit.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) existing++;
    });
    if (existing > 0) return;

    // For legacy vehicles without explicit team tags, select small/medium top accent
    // or skirt trim plates while preserving the iconic main desert-gold / charcoal body.
    const candidates = [];
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    unit.root.updateMatrixWorld(true);
    unit.root.traverse((obj) => {
        if (!obj.isMesh || obj.userData?.isFx) return;
        const mat = obj.material;
        if (!mat || !mat.isMeshStandardMaterial) return;
        // Skip emissive glows, glass, and dark wheels/treads
        if (mat.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0.15) return;
        box.setFromObject(obj);
        box.getSize(size);
        box.getCenter(center);
        // Flat top plates, stripes, hatches, or thin armor trim panels
        const maxH = Math.max(size.x, size.y, size.z);
        const minH = Math.min(size.x, size.y, size.z);
        if (minH <= 0.35 && maxH >= 0.4 && maxH <= 4.8 && center.y > 0.45) {
            candidates.push({ obj, y: center.y, flatRatio: maxH / Math.max(0.05, minH), area: size.x * size.z });
        }
    });
    candidates.sort((a, b) => b.y - a.y || b.area - a.area);
    const pickCount = Math.min(4, Math.max(2, Math.floor(candidates.length * 0.28)));
    for (let i = 0; i < pickCount && i < candidates.length; i++) {
        candidates[i].obj.userData.team = true;
    }
}

window.renderHdUnit = async function(cfg) {
    const mod = await import("/hd/models/" + cfg.id + ".mjs?v=" + Date.now());
    const { scene, shadowPlane, shadowMat, shadowGeo, dirLight } = createSceneAndLights();

    const paletteKey = cfg.faction === "factionA" ? "gdi" : cfg.faction === "factionB" ? "nod" : "voltaic";
    const unit = mod.buildUnit(THREE, materials, {
        id: cfg.id,
        trainPart: cfg.trainPart,
        role: cfg.role,
        faction: cfg.faction,
        palette: materials.PALETTES[paletteKey]
    });

    const isLegacy = Boolean(unit.layers && typeof unit.applyFrame === "function");
    const layers = unit.layers || {};

    // Mark legacy fx layer meshes as FX so they never cast shadows or receive team tint
    if (layers.fx) {
        layers.fx.traverse((c) => {
            c.userData = c.userData || {};
            c.userData.isFx = true;
            c.castShadow = false;
            c.receiveShadow = false;
        });
    }

    // Align turret pivot for legacy models whose turret layer is at local origin
    const turretGroup = layers.turret || unit.turret || null;
    const hullGroup = layers.hull || null;
    const turretPivotLocal = unit.markers?.turretPivot;
    if (isLegacy && layers.turret && turretPivotLocal) {
        // Check if turret meshes sit near y=0 relative to turret group (separate-layer convention)
        layers.turret.updateMatrixWorld(true);
        const tb = new THREE.Box3().setFromObject(layers.turret);
        if (!tb.isEmpty() && tb.min.y < 0.6) {
            layers.turret.position.copy(turretPivotLocal);
        }
    }
    if (isLegacy && layers.fx && turretPivotLocal && layers.fx.position.lengthSq() === 0) {
        layers.fx.position.copy(turretPivotLocal);
    }

    const partMode = cfg.partMode || "full";
    const turretPivot3d = turretPivotLocal
        ? turretPivotLocal.clone()
        : (turretGroup ? turretGroup.position.clone() : new THREE.Vector3(0, 1.0, 0));
    let deckShadowCatcher = null;
    if (partMode === "turret") {
        let deckRadius = 0.9;
        if (hullGroup) {
            hullGroup.updateMatrixWorld(true);
            const hullBox = new THREE.Box3().setFromObject(hullGroup);
            const hullSize = new THREE.Vector3();
            if (!hullBox.isEmpty()) {
                hullBox.getSize(hullSize);
                deckRadius = Math.max(0.42, Math.min(hullSize.x || 1.8, hullSize.z || 2.4) * 0.46);
            }
        }
        if (turretGroup) {
            turretGroup.position.set(0, turretPivot3d.y, 0);
        }
        if (layers.fx) {
            layers.fx.position.set(0, turretPivot3d.y, 0);
        }
        const deckGeo = new THREE.CircleGeometry(deckRadius, 24);
        deckGeo.rotateX(-Math.PI / 2);
        const deckMat = new THREE.ShadowMaterial({ opacity: 0.30, color: 0x000000 });
        deckShadowCatcher = new THREE.Mesh(deckGeo, deckMat);
        deckShadowCatcher.position.set(0, Math.max(0.2, turretPivot3d.y - 0.03), 0);
        deckShadowCatcher.receiveShadow = true;
        deckShadowCatcher.castShadow = false;
        deckShadowCatcher.visible = false;
    }

    const isDescendantOf = (obj, ancestor) => {
        let cur = obj;
        while (cur) {
            if (cur === ancestor) return true;
            cur = cur.parent;
        }
        return false;
    };

    // Tag fallback team panels if model has zero explicit userData.team meshes
    if (isLegacy && !cfg.isInfantry) {
        autoTagLegacyTeamMeshes(unit, cfg.role);
    }

    // Snapshot original materials & build per-mesh pass materials
    const meshStates = [];
    unit.root.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.isFx) {
            const isTurretMesh = turretGroup ? isDescendantOf(obj, turretGroup) : false;
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (partMode === "turret" && !isTurretMesh) {
                obj.visible = false;
            }
            const origMat = obj.material;
            const isTeam = !!obj.userData?.team;
            const teamMat = isTeam ? new THREE.MeshStandardMaterial({
                color: 0xffffff,
                bumpMap: origMat?.bumpMap || null,
                bumpScale: origMat?.bumpScale || 0.03,
                roughness: 0.55,
                metalness: 0.14
            }) : null;
            const charMat = (origMat && origMat.isMeshStandardMaterial) ? origMat.clone() : null;
            if (charMat) {
                charMat.color = charMat.color.clone().multiplyScalar(0.32);
                if (charMat.emissiveIntensity) charMat.emissiveIntensity = 0.0;
            }
            const midCharMat = (origMat && origMat.isMeshStandardMaterial) ? origMat.clone() : null;
            if (midCharMat) {
                midCharMat.color = midCharMat.color.clone().multiplyScalar(0.58);
                if (midCharMat.emissiveIntensity) midCharMat.emissiveIntensity *= 0.25;
            }
            meshStates.push({ mesh: obj, origMat, teamMat, charMat, midCharMat, isTeam, isTurretMesh });
        }
    });

    const shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });

    const pivot = new THREE.Group();
    pivot.add(unit.root);
    if (deckShadowCatcher) pivot.add(deckShadowCatcher);
    const fxObj = buildFxGroup(THREE, cfg.faction === "factionC");
    pivot.add(fxObj.fx);
    // The tracks use square world coordinates. Undo ground foreshortening so the
    // couplings and wheel centres stay on the line through all 32 headings.
    if (cfg.trainPart) {
        const ground = new THREE.Group();
        ground.scale.z = 1 / Math.sin(50 * Math.PI / 180);
        ground.add(pivot);
        scene.add(ground);
    } else {
        scene.add(pivot);
    }

    const baseRootY = unit.root.position.y;
    const baseTurretZ = unit.turret ? unit.turret.position.z : 0;

    /** Every joint of the soldier as it stands now. */
    function readPose() {
        const pose = [];
        unit.root.traverse((o) => pose.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone(), o.visible]));
        return pose;
    }

    /**
     * Soldiers' models know a few poses by column: 0 stands, 1 to 7 is one cycle of steps, 7 is a shot and 10 the
     * aim after it, 11 to 16 is the fall. Columns between two whole ones are moments in between, and leave out
     * the muzzle flash of 8 and 9, which the game draws itself.
     */
    function poseSoldier(anim, frameIdx, totalFrames, show) {
        const share = frameIdx / totalFrames;
        if (anim === "idle") {
            show(0);
            applyBreath(unit.root.userData.rig, share);
        } else if (anim === "move") {
            show(1 + share * 6);
        } else if (anim === "aim") {
            // From standing to aiming; the game plays it backwards to lower the weapon
            show(10);
            const aimed = readPose();
            show(0);
            const t = (frameIdx + 1) / (totalFrames + 1);
            for (const [o, position, quaternion, scale, visible] of aimed) {
                o.position.lerp(position, t);
                o.quaternion.slerp(quaternion, t);
                o.scale.lerp(scale, t);
                if (t > 0.5) o.visible = visible;
            }
        } else if (anim === "fire") {
            show(frameIdx === totalFrames - 1 ? 10 : 7 + share);
        } else if (anim === "death") {
            // Slow at first, then the weight takes over
            show(11 + 5 * ((frameIdx + 1) / totalFrames) ** 1.5);
        }
    }

    function applyLegacyPose(anim, frameIdx, totalFrames) {
        // Default layer visibility
        if (layers.hull) layers.hull.visible = true;
        if (layers.turret) layers.turret.visible = true;
        if (layers.rotor) layers.rotor.visible = true;
        if (layers.cloak) layers.cloak.visible = false;
        if (layers.sheet) layers.sheet.visible = true;
        if (layers.deploy) layers.deploy.visible = false;
        if (layers.cargo) layers.cargo.visible = true;
        if (layers.fx) layers.fx.visible = false;

        let charLevel = 0;

        if (cfg.isInfantry && layers.sheet) {
            if (anim === "prone") {
                unit.applyFrame("sheet", 0, 0);
                unit.root.rotation.x = -1.18;
                unit.root.position.set(0, 0.42 + (frameIdx % 2) * 0.04, 1.35);
            } else {
                poseSoldier(anim, frameIdx, totalFrames, (column) => unit.applyFrame("sheet", column, 0));
            }
            return 0;
        }

        if (anim === "deploy" && layers.deploy) {
            if (layers.hull) layers.hull.visible = false;
            layers.deploy.visible = true;
            const dmap = [0, 2, 5, 7];
            const col = dmap[Math.min(frameIdx, dmap.length - 1)];
            unit.applyFrame("deploy", col, 0);
            return 0;
        }

        if (anim === "harvest" && layers.cargo) {
            unit.applyFrame("hull", 2 + (frameIdx % 4), 0);
            unit.applyFrame("cargo", Math.min(3, 1 + frameIdx), 0);
            return 0;
        }

        // Standard legacy vehicle / aircraft
        if (layers.cargo) {
            unit.applyFrame("cargo", 2, 0);
        }

        if (anim === "idle") {
            if (layers.hull) unit.applyFrame("hull", cfg.isAir ? frameIdx % 2 : 0, 0);
            if (layers.turret) unit.applyFrame("turret", 0, 0);
            if (layers.rotor) unit.applyFrame("rotor", frameIdx % 2, 0);
        } else if (anim === "move") {
            if (layers.hull) unit.applyFrame("hull", cfg.isAir ? 1 + (frameIdx % 2) : frameIdx % 2, 0);
            if (layers.turret) unit.applyFrame("turret", 0, 0);
            if (layers.rotor) unit.applyFrame("rotor", frameIdx % 2, 0);
        } else if (anim === "fire") {
            if (layers.hull) {
                if (cfg.role === "artillery" && !layers.turret) {
                    unit.applyFrame("hull", frameIdx === 0 ? 2 : 3, 0);
                } else {
                    unit.applyFrame("hull", 0, 0);
                }
            }
            if (layers.turret) unit.applyFrame("turret", frameIdx === 0 ? 1 : 0, 0);
            if (layers.rotor) unit.applyFrame("rotor", frameIdx % 2, 0);
            if (layers.fx) {
                layers.fx.visible = true;
                unit.applyFrame("fx", frameIdx === 0 ? 1 : 0, 0);
            } else if (!layers.turret && cfg.role !== "artillery") {
                populateMuzzleFlashes(THREE, fxObj.muzzleGroup, unit.markers?.muzzles, frameIdx === 0 ? 1.0 : 0.45, fxObj.flashMat, fxObj.coreMat);
                fxObj.fx.visible = true;
                fxObj.muzzleGroup.visible = true;
            }
        } else if (anim === "death") {
            if (layers.hull) unit.applyFrame("hull", 0, 0);
            if (layers.turret) unit.applyFrame("turret", 0, 0);
            if (frameIdx === 0) {
                unit.root.rotation.set(0.06, 0, -0.05);
                fxObj.fx.visible = true;
                fxObj.blastGroup.visible = true;
                fxObj.blastGroup.scale.set(1.0, 1.0, 1.0);
                charLevel = 1;
            } else if (frameIdx === 1) {
                unit.root.rotation.set(0.14, 0.06, -0.16);
                unit.root.position.y = baseRootY - 0.08;
                fxObj.fx.visible = true;
                fxObj.smokeGroup.visible = true;
                charLevel = 1;
            } else {
                unit.root.rotation.set(0.20, 0.09, -0.22);
                unit.root.position.y = baseRootY - (cfg.isAir ? 0.78 : 0.16);
                charLevel = 2;
            }
        }

        return charLevel;
    }

    function applyAnimPose(anim, frameIdx, totalFrames) {
        unit.root.position.set(0, baseRootY, 0);
        unit.root.rotation.set(0, 0, 0);
        if (unit.turret) unit.turret.position.z = baseTurretZ;
        fxObj.fx.visible = false;
        fxObj.muzzleGroup.visible = false;
        fxObj.blastGroup.visible = false;
        fxObj.smokeGroup.visible = false;

        if (isLegacy) {
            return applyLegacyPose(anim, frameIdx, totalFrames);
        }

        if (unit.treadMeshes && unit.treadMatA && unit.treadMatB) {
            const mat = (anim === "move" && frameIdx % 2 === 1) ? unit.treadMatB : unit.treadMatA;
            for (const tm of unit.treadMeshes) tm.material = mat;
        }

        let charLevel = 0;
        if (cfg.isInfantry && anim !== "prone" && anim !== "flee") {
            poseSoldier(anim, frameIdx, totalFrames, (column) => {
                if (column < 1) unit.applyPose("idle", 0, 1, { THREE });
                else if (column < 7) unit.applyPose("move", column - 1, 6, { THREE });
                else if (column <= 10) unit.applyPose("fire", column - 7, 4, { THREE });
                else unit.applyPose("death", column - 11, 6, { THREE });
            });
            return 0;
        }
        if (typeof unit.applyPose === "function") {
            unit.applyPose(anim, frameIdx, totalFrames, { THREE });
            if (anim === "flee") return 0;
        }

        if (anim === "idle") {
            if (cfg.isAir) unit.root.position.y = baseRootY + (frameIdx % 2 === 1 ? 0.14 : 0);
            if (unit.rotors) {
                for (const r of unit.rotors) r.rotation.y = frameIdx * 0.85;
            }
        } else if (anim === "move") {
            if (cfg.isAir) {
                unit.root.position.y = baseRootY + (frameIdx % 2 === 1 ? 0.12 : 0.04);
                unit.root.rotation.x = -0.06;
            } else if (!cfg.isInfantry) {
                unit.root.position.y = baseRootY + (frameIdx % 2 === 1 ? 0.05 : 0.0);
            }
            if (unit.rotors) {
                for (const r of unit.rotors) r.rotation.y = frameIdx * 1.1 + 0.35;
            }
        } else if (anim === "fire") {
            if (unit.rotors) {
                for (const r of unit.rotors) r.rotation.y = frameIdx * 0.9;
            }
            if (!cfg.isInfantry && unit.turret) {
                unit.turret.position.z = baseTurretZ + (frameIdx === 0 ? 0.22 : 0.08);
            }
            // Explicit empty muzzles array marks an unarmed vehicle (no gun muzzle flash).
            if (!(Array.isArray(unit.muzzles) && unit.muzzles.length === 0)) {
                const fScale = frameIdx === 0 ? 1.0 : 0.45;
                populateMuzzleFlashes(THREE, fxObj.muzzleGroup, unit.muzzles, fScale, fxObj.flashMat, fxObj.coreMat);
                fxObj.fx.visible = true;
                fxObj.muzzleGroup.visible = true;
            }
        } else if (anim === "death") {
            if (frameIdx === 0) {
                unit.root.rotation.set(0.06, 0, -0.05);
                fxObj.fx.visible = true;
                fxObj.blastGroup.visible = true;
                fxObj.blastGroup.scale.set(1.0, 1.0, 1.0);
                charLevel = 1;
            } else if (frameIdx === 1) {
                unit.root.rotation.set(0.14, 0.06, -0.16);
                unit.root.position.y = baseRootY - 0.08;
                fxObj.fx.visible = true;
                fxObj.smokeGroup.visible = true;
                charLevel = 1;
            } else {
                unit.root.rotation.set(0.20, 0.09, -0.22);
                unit.root.position.y = baseRootY - (cfg.isAir ? 0.78 : 0.16);
                charLevel = 2;
            }
        }
        // Rail vehicles settle on their bogies instead of tipping across the track.
        if (cfg.trainPart && anim === "death") unit.root.rotation.set(0, 0, 0);
        return charLevel;
    }

    function setPassMode(mode, charLevel, forCameo = false) {
        // Keep the track shadow close to each car. Long cast shadows would cross
        // the coupler into the next cell. The colour pass keeps the global key.
        if (cfg.trainPart) dirLight.position.y = mode === "shadow" ? 32 : 12;
        if (mode === "color") {
            shadowPlane.visible = false;
            if (deckShadowCatcher) deckShadowCatcher.visible = false;
            for (const st of meshStates) {
                if (partMode === "turret" && !st.isTurretMesh) {
                    st.mesh.visible = false;
                    continue;
                }
                if (charLevel === 0) {
                    // Keep dynamic tread material swaps intact when unit isn't charred
                    if (isLegacy || (unit.treadMeshes && unit.treadMeshes.includes(st.mesh))) {
                        if (st.mesh.material === shadowOnlyMat || st.mesh.material === occluderMat || st.mesh.material === st.teamMat || st.mesh.material === st.charMat || st.mesh.material === st.midCharMat) {
                            st.mesh.material = st.origMat;
                        }
                        continue;
                    }
                    st.mesh.material = st.origMat;
                } else if (charLevel === 1) {
                    st.mesh.material = st.midCharMat || st.origMat;
                } else {
                    st.mesh.material = st.charMat || st.origMat;
                }
            }
        } else if (mode === "shadow") {
            // The game itself draws the shadow of an aircraft, far below it on the ground (AircraftLookSystem)
            shadowMat.opacity = cfg.isAir && !forCameo ? 0 : 0.42;
            fxObj.fx.visible = false;
            if (layers.fx) layers.fx.visible = false;
            if (partMode === "turret" && deckShadowCatcher) {
                shadowPlane.visible = false;
                deckShadowCatcher.visible = true;
            } else {
                shadowPlane.visible = true;
                if (deckShadowCatcher) deckShadowCatcher.visible = false;
            }
            for (const st of meshStates) {
                if (partMode === "turret" && !st.isTurretMesh) {
                    st.mesh.visible = false;
                    continue;
                }
                st.mesh.material = shadowOnlyMat;
            }
        } else if (mode === "team") {
            fxObj.fx.visible = false;
            if (layers.fx) layers.fx.visible = false;
            shadowPlane.visible = false;
            if (deckShadowCatcher) deckShadowCatcher.visible = false;
            for (const st of meshStates) {
                if (partMode === "turret" && !st.isTurretMesh) {
                    st.mesh.visible = false;
                    continue;
                }
                st.mesh.material = st.isTeam ? st.teamMat : occluderMat;
            }
        }
    }

    // Widen the directional light shadow frustum for large units (e.g. builder crawler, mine truck)
    // so long cast shadows are never clipped inside the shadow map (GV138).
    unit.root.updateMatrixWorld(true);
    const boundsBox = new THREE.Box3().setFromObject(unit.root);
    if (!boundsBox.isEmpty()) {
        const bSize = new THREE.Vector3();
        boundsBox.getSize(bSize);
        const maxHoriz = Math.max(
            Math.abs(boundsBox.min.x),
            Math.abs(boundsBox.max.x),
            Math.abs(boundsBox.min.z),
            Math.abs(boundsBox.max.z)
        );
        const neededExtent = Math.max(10, Math.ceil(maxHoriz + bSize.y * 1.45 + 2));
        if (neededExtent > 10) {
            dirLight.shadow.camera.left = -neededExtent;
            dirLight.shadow.camera.right = neededExtent;
            dirLight.shadow.camera.top = neededExtent;
            dirLight.shadow.camera.bottom = -neededExtent;
            dirLight.shadow.camera.far = Math.max(42, neededExtent * 4);
            dirLight.shadow.camera.updateProjectionMatrix();
            dirLight.shadow.mapSize.width = 2048;
            dirLight.shadow.mapSize.height = 2048;
            if (dirLight.shadow.map) {
                dirLight.shadow.map.dispose();
                dirLight.shadow.map = null;
            }
            const planeSpan = Math.max(36, neededExtent * 4);
            shadowPlane.geometry.dispose();
            const nextGeo = new THREE.PlaneGeometry(planeSpan, planeSpan);
            nextGeo.rotateX(-Math.PI / 2);
            shadowPlane.geometry = nextGeo;
        }
    }

    const fw = cfg.frameWidth;
    const fh = cfg.frameHeight;
    const ss = cfg.supersample || 2;
    const ssW = fw * ss;
    const ssH = fh * ss;
    const cols = cfg.columns.length;
    const rows = cfg.facings;
    const emitShadow = Boolean(cfg.emitShadow);

    glCanvas.width = ssW;
    glCanvas.height = ssH;
    renderer.setSize(ssW, ssH, false);
    const camera = makeCamera(fw, fh, cfg.pixelsPerMeter, cfg.anchorY, 50);

    const makeSheetCanvas = (w = cols * ssW, h = rows * ssH) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        return c;
    };
    const colorSheet = makeSheetCanvas();
    const shadowSheet = emitShadow ? null : makeSheetCanvas();
    const teamSheet = makeSheetCanvas();
    const cCtx = colorSheet.getContext("2d");
    const sCtx = shadowSheet ? shadowSheet.getContext("2d") : null;
    const tCtx = teamSheet.getContext("2d");

    for (let r = 0; r < rows; r++) {
        // Clockwise from North (-Z): facing 0=N, 4=E (+X), 8=S (+Z), 12=W (-X)
        const angleY = -(r / rows) * Math.PI * 2;
        pivot.rotation.set(0, angleY, 0);

        for (let c = 0; c < cols; c++) {
            const slot = cfg.columns[c];
            const charLevel = applyAnimPose(slot.animation, slot.frame, slot.totalFrames);
            const savedLayerFx = layers.fx ? layers.fx.visible : false;

            if (partMode === "hull" && turretGroup) {
                if (slot.animation !== "death") {
                    turretGroup.visible = false;
                    fxObj.fx.visible = false;
                    if (layers.fx) layers.fx.visible = false;
                } else {
                    turretGroup.visible = true;
                }
            } else if (partMode === "turret") {
                if (hullGroup) hullGroup.visible = false;
                if (turretGroup) turretGroup.visible = true;
            }

            setPassMode("color", charLevel);
            renderer.clear();
            renderer.render(scene, camera);
            cCtx.drawImage(glCanvas, c * ssW, r * ssH);

            if (!emitShadow && sCtx) {
                setPassMode("shadow", charLevel);
                renderer.clear();
                renderer.render(scene, camera);
                sCtx.drawImage(glCanvas, c * ssW, r * ssH);
            }

            if (cfg.isInfantry || slot.animation !== "death" || slot.frame !== slot.totalFrames - 1) {
                setPassMode("team", charLevel);
                renderer.clear();
                renderer.render(scene, camera);
                tCtx.drawImage(glCanvas, c * ssW, r * ssH);
            }

            if (layers.fx) layers.fx.visible = savedLayerFx;
        }
    }

    let outShadowDataUrl = null;
    let shadowMeta = null;
    if (emitShadow) {
        const shadowScale = 0.5;
        const padPx = 6;
        let padFactor = 2.8;
        let fit = null;

        for (let attempt = 0; attempt < 3; attempt++) {
            const gw = Math.ceil((fw * padFactor * shadowScale) / 2) * 2;
            const gh = Math.ceil((fh * padFactor * shadowScale) / 2) * 2;
            const shadowSs = (gw * gh * cols * rows * 4 > 48_000_000) ? 1 : 2;
            const glW = gw * shadowSs;
            const glH = gh * shadowSs;
            glCanvas.width = glW;
            glCanvas.height = glH;
            renderer.setSize(glW, glH, false);
            const shadowCam = makeCamera(gw, gh, cfg.pixelsPerMeter * shadowScale, 0.5, 50);

            const rawShadow = makeSheetCanvas(cols * gw, rows * gh);
            const rsCtx = rawShadow.getContext("2d");
            rsCtx.imageSmoothingEnabled = true;
            rsCtx.imageSmoothingQuality = "high";

            for (let r = 0; r < rows; r++) {
                const angleY = -(r / rows) * Math.PI * 2;
                pivot.rotation.set(0, angleY, 0);
                for (let c = 0; c < cols; c++) {
                    const slot = cfg.columns[c];
                    const charLevel = applyAnimPose(slot.animation, slot.frame, slot.totalFrames);
                    if (partMode === "hull" && turretGroup) {
                        turretGroup.visible = slot.animation === "death";
                    } else if (partMode === "turret") {
                        if (hullGroup) hullGroup.visible = false;
                        if (turretGroup) turretGroup.visible = true;
                    }
                    setPassMode("shadow", charLevel);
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
        const x0 = maxX < minX ? Math.max(0, Math.floor(ox) - 2) : Math.max(0, Math.min(Math.floor(ox), minX - padPx));
        const y0 = maxY < minY ? Math.max(0, Math.floor(oy) - 2) : Math.max(0, Math.min(Math.floor(oy), minY - padPx));
        const x1 = maxX < minX ? Math.min(gw, Math.ceil(ox) + 2) : Math.min(gw, Math.max(Math.ceil(ox), maxX + 1 + padPx));
        const y1 = maxY < minY ? Math.min(gh, Math.ceil(oy) + 2) : Math.min(gh, Math.max(Math.ceil(oy), maxY + 1 + padPx));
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

    let cameoColor = null;
    let cameoShadow = null;
    let cameoTeam = null;
    if (!cfg.skipCameo) {
        if (turretGroup) turretGroup.visible = true;
        if (hullGroup) hullGroup.visible = true;

        // DS10 Cameo render (2x = 288x216 -> 144x108), heroic 3/4 facing ESE
        const cw = cfg.cameoWidth * 2;
        const ch = cfg.cameoHeight * 2;
        glCanvas.width = cw;
        glCanvas.height = ch;
        renderer.setSize(cw, ch, false);
        const cameoPpm = cfg.isInfantry
            ? 25.0
            : cfg.pixelsPerMeter * (cfg.cameoZoom || 1.6) * (cw / (fw * 2)) * 0.62;
        const cameoAnchorY = cfg.isInfantry ? 0.85 : 0.62;
        const cameoPitch = cfg.isInfantry ? 20 : 34;
        const cameoCam = makeCamera(cfg.cameoWidth, cfg.cameoHeight, cameoPpm, cameoAnchorY, cameoPitch);
        pivot.rotation.set(0, -(cfg.isInfantry ? 7.2 / 16 : 5.2 / 16) * Math.PI * 2, 0);
        applyAnimPose("idle", 0, 1);

        setPassMode("color", 0);
        renderer.clear();
        renderer.render(scene, cameoCam);
        cameoColor = glCanvas.toDataURL("image/png");

        setPassMode("shadow", 0, true);
        renderer.clear();
        renderer.render(scene, cameoCam);
        cameoShadow = glCanvas.toDataURL("image/png");

        setPassMode("team", 0);
        renderer.clear();
        renderer.render(scene, cameoCam);
        cameoTeam = glCanvas.toDataURL("image/png");
    }

    renderer.renderLists.dispose();

    return {
        colorSheet: colorSheet.toDataURL("image/png"),
        shadowSheet: outShadowDataUrl,
        teamSheet: teamSheet.toDataURL("image/png"),
        shadowMeta,
        cameoColor,
        cameoShadow,
        cameoTeam,
        turretPivotPx: [turretPivot3d.x * cfg.pixelsPerMeter, turretPivot3d.z * cfg.pixelsPerMeter]
    };
};
</script>
</body>
</html>`;
}

function startServer() {
    const harnessHtml = buildHarnessHtml();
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
            if (reqPath.startsWith("/lib/")) {
                const filePath = path.join(__dirname, reqPath.slice(5));
                if (fs.existsSync(filePath)) {
                    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
                    fs.createReadStream(filePath).pipe(res);
                    return;
                }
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
            console.error("404 in HD harness:", reqPath);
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

async function main() {
    const rawArgs = process.argv.slice(2);
    const applyNewSizes = !rawArgs.includes("--old-sizes"); // Markus's sizes (SZ01) unless asked otherwise
    const forceSplit = rawArgs.includes("--split-turret");
    const disableSplit = rawArgs.includes("--no-split-turret");
    const args = rawArgs.filter((a) => !a.startsWith("--"));
    // Preserve the combined train sheets and cameos for the roster and older saves.
    const targets = resolveTargets(args).flatMap((target) => target.role === "train"
        ? ["engine", "wagon"].map((part) => ({ ...target, model: target.prefix + "-train", id: target.prefix + "-train-" + part, part }))
        : [target]);
    if (targets.length === 0) {
        console.error("No matching model files found under scripts/art/hd/models/ for args:", args);
        process.exit(1);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmdind-hd-"));
    const { server, url } = await startServer();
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
        await page.goto(url, { waitUntil: "domcontentloaded" });

        for (const t of targets) {
            const t0 = Date.now();
            const source = fs.readFileSync(path.join(MODELS_DIR, `${t.model ?? t.id}.mjs`), "utf8");
            if (/colIdx <= 6\b/.test(source)) throw new Error(`${t.id}.mjs: write "colIdx < 7", or the last steps of the run keep the pose before them`);
            const spec = UNIT_SPECS[t.role] ?? NEUTRAL_UNIT_SPECS[t.role];
            const isNeutral = t.faction === "neutral" || spec.team === false;
            const skipCameo = isNeutral || Boolean(t.part);
            const renderSpec = !t.part && applyNewSizes && UNIT_SPECS[t.role] ? getUnitRenderSpec(t.role, t.id) : null;
            const spriteJson = spriteJsonForUnit(t.role, { faction: t.faction, applyNewSizes, id: t.id });
            const layout = getSheetLayout(spriteJson);
            const [cw, ch] = CAMEO_SPEC.size;
            const sheetPixelsBytes = layout.cols * spriteJson.size[0] * layout.rows * spriteJson.size[1] * 4;
            const supersample = sheetPixelsBytes > 32_000_000 ? 1 : 2;
            const density = renderSpec ? renderSpec.density : 1;
            const splitTurret = !isNeutral && !disableSplit && (forceSplit || SPLIT_TURRET_UNITS.includes(t.id));
            const emitShadow = !spec.isAir;

            const result = await page.evaluate((cfg) => window.renderHdUnit(cfg), {
                id: t.model ?? t.id,
                trainPart: t.part,
                role: t.role,
                faction: t.faction,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                anchorY: spriteJson.anchor[1],
                pixelsPerMeter: t.part ? 22 : (renderSpec ? renderSpec.pixelsPerMeter : spec.pixelsPerMeter),
                supersample,
                cameoZoom: spec.cameoZoom,
                cameoWidth: cw,
                cameoHeight: ch,
                facings: layout.rows,
                columns: layout.columns,
                isAir: spec.isAir,
                isInfantry: spec.sizeClass === "infantry",
                partMode: splitTurret ? "hull" : "full",
                emitShadow,
                skipCameo
            });

            const unitTmp = path.join(tmpDir, t.id);
            fs.mkdirSync(unitTmp, { recursive: true });
            const colorSheet = path.join(unitTmp, "color.png");
            const shadowSheet = path.join(unitTmp, "shadow.png");
            const teamSheet = path.join(unitTmp, "team.png");
            const cameoColor = path.join(unitTmp, "cameo_color.png");
            const cameoShadow = path.join(unitTmp, "cameo_shadow.png");
            const cameoTeam = path.join(unitTmp, "cameo_team.png");

            saveDataUrl(result.colorSheet, colorSheet);
            saveDataUrl(result.shadowSheet, shadowSheet);
            saveDataUrl(result.teamSheet, teamSheet);
            if (!skipCameo) {
                saveDataUrl(result.cameoColor, cameoColor);
                saveDataUrl(result.cameoShadow, cameoShadow);
                saveDataUrl(result.cameoTeam, cameoTeam);
            }

            const outUnitDir = path.join(ROOT, "art/units", t.id);
            const outCameoDir = path.join(ROOT, "art/cameos", `cameo-${t.id}`);
            fs.mkdirSync(outUnitDir, { recursive: true });
            if (!skipCameo) fs.mkdirSync(outCameoDir, { recursive: true });

            if (emitShadow && result.shadowMeta) {
                if (result.shadowMeta.shadowHitBorder) {
                    console.warn(`WARNING: ${t.id} shadow still touched generous pad border!`);
                }
                spriteJson.shadow = true;
                spriteJson.shadowSize = result.shadowMeta.shadowSize;
                spriteJson.shadowAnchor = result.shadowMeta.shadowAnchor;
                spriteJson.shadowScale = result.shadowMeta.shadowScale;
            }
            fs.writeFileSync(path.join(outUnitDir, "sprite.json"), JSON.stringify(spriteJson, null, 2) + "\n");
            const drawOpts = t.part
                ? `{ faction: "${t.faction}", id: "${t.id}" }`
                : applyNewSizes && !isNeutral
                ? `{ faction: "${t.faction}", applyNewSizes: true${UNIT_SIZE_FACTORS[t.id] ? `, id: "${t.id}"` : ""} }`
                : `{ faction: "${t.faction}" }`;
            fs.writeFileSync(
                path.join(outUnitDir, "draw.js"),
                "import { createSheetDrawer } from \"../../../scripts/art/sliceSheet.js\";\n" +
                "import { spriteJsonForUnit } from \"../../../scripts/art/unitCatalog.js\";\n\n" +
                `export const drawFrame = createSheetDrawer("${t.id}", spriteJsonForUnit("${t.role}", ${drawOpts}));\n`
            );

            if (!skipCameo) {
                const legacyCameoDraw = path.join(outCameoDir, "draw.js");
                if (fs.existsSync(legacyCameoDraw)) fs.unlinkSync(legacyCameoDraw);
                fs.writeFileSync(path.join(outCameoDir, "sprite.json"), JSON.stringify(spriteJsonForCameo(), null, 2) + "\n");
            }

            manifest.push({
                id: t.id,
                faction: t.faction,
                frameWidth: spriteJson.size[0],
                frameHeight: spriteJson.size[1],
                supersample,
                density,
                cols: layout.cols,
                rows: layout.rows,
                cameoWidth: cw,
                cameoHeight: ch,
                colorSheet,
                shadowSheet,
                teamSheet,
                separateShadow: Boolean(emitShadow && result.shadowMeta),
                ...(skipCameo ? {} : { cameoColor, cameoShadow, cameoTeam, outCameoDir }),
                outUnitDir,
                skipCameo
            });

            const shInfo = emitShadow && result.shadowMeta ? ` shadow=${result.shadowMeta.shadowSize.join("x")}` : "";
            console.log(`Rendered ${t.id}${splitTurret ? " [hull]" : ""} (${layout.cols}x${layout.rows})${shInfo} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

            if (splitTurret) {
                const tt0 = Date.now();
                const turretId = `${t.id}-turret`;
                const turretJson = spriteJsonForTurret(t.role, {
                    applyNewSizes,
                    turretPivot: result.turretPivotPx || [0, 0]
                });
                const tLayout = getSheetLayout(turretJson);
                const tBytes = tLayout.cols * turretJson.size[0] * tLayout.rows * turretJson.size[1] * 4;
                const tSupersample = tBytes > 32_000_000 ? 1 : 2;
                const tResult = await page.evaluate((cfg) => window.renderHdUnit(cfg), {
                    id: t.id,
                    role: t.role,
                    faction: t.faction,
                    frameWidth: turretJson.size[0],
                    frameHeight: turretJson.size[1],
                    anchorY: turretJson.anchor[1],
                    pixelsPerMeter: renderSpec ? renderSpec.pixelsPerMeter : spec.pixelsPerMeter,
                    supersample: tSupersample,
                    cameoZoom: spec.cameoZoom,
                    cameoWidth: cw,
                    cameoHeight: ch,
                    facings: tLayout.rows,
                    columns: tLayout.columns,
                    isAir: false,
                    isInfantry: false,
                    partMode: "turret",
                    skipCameo: true
                });

                const tTmp = path.join(tmpDir, turretId);
                fs.mkdirSync(tTmp, { recursive: true });
                const tColorSheet = path.join(tTmp, "color.png");
                const tShadowSheet = path.join(tTmp, "shadow.png");
                const tTeamSheet = path.join(tTmp, "team.png");
                saveDataUrl(tResult.colorSheet, tColorSheet);
                saveDataUrl(tResult.shadowSheet, tShadowSheet);
                saveDataUrl(tResult.teamSheet, tTeamSheet);

                const outTurretDir = path.join(ROOT, "art/units", turretId);
                fs.mkdirSync(outTurretDir, { recursive: true });
                const finalTurretJson = spriteJsonForTurret(t.role, {
                    applyNewSizes,
                    turretPivot: tResult.turretPivotPx || result.turretPivotPx || [0, 0]
                });
                fs.writeFileSync(path.join(outTurretDir, "sprite.json"), JSON.stringify(finalTurretJson, null, 2) + "\n");
                fs.writeFileSync(
                    path.join(outTurretDir, "draw.js"),
                    "import { createSheetDrawer } from \"../../../scripts/art/sliceSheet.js\";\n" +
                    "import { spriteJsonForTurret } from \"../../../scripts/art/unitCatalog.js\";\n\n" +
                    `export const drawFrame = createSheetDrawer("${turretId}", spriteJsonForTurret("${t.role}", { applyNewSizes: ${applyNewSizes} }));\n`
                );

                manifest.push({
                    id: turretId,
                    faction: t.faction,
                    frameWidth: finalTurretJson.size[0],
                    frameHeight: finalTurretJson.size[1],
                    supersample: tSupersample,
                    density,
                    cols: tLayout.cols,
                    rows: tLayout.rows,
                    colorSheet: tColorSheet,
                    shadowSheet: tShadowSheet,
                    teamSheet: tTeamSheet,
                    outUnitDir: outTurretDir,
                    skipCameo: true,
                    softShadowBlur: 1.4
                });
                console.log(`Rendered ${turretId} [turret] (${tLayout.cols}x${tLayout.rows}) in ${((Date.now() - tt0) / 1000).toFixed(1)}s`);
            }
        }
    } finally {
        await browser.close();
        server.close();
    }

    const manifestPath = path.join(tmpDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const py = spawnSync("python", [path.join(__dirname, "postprocess-hd.py"), "--manifest", manifestPath], {
        stdio: "inherit"
    });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (py.status !== 0) {
        process.exit(py.status || 1);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
