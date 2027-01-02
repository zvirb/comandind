/**
 * GV61 — 3D HD PBR sinking ship & shallow/mid/rusty wreck rig builder +
 * shared marine sinking FX (`foam`, `bubbles`, `steam`, `oil`, `driftwood`,
 * `crates`, `life-rings`).
 *
 * Wraps each faction ship's real 3D model builder (no stand-ins!) with:
 *   - 5 sinking sequences: sink-bow, sink-stern, sink-roll, sink-break, sink-burn
 *   - 5 wreck states: wreck-upright, wreck-side, wreck-halves, wreck-mid, wreck-rusty
 *   - World-space clipping planes synced across all 4 facings for broken halves
 *     and waterline submergence.
 */

import { WARSHIP_SPECS } from "./warships-catalog.mjs";
import { buildWarship } from "./warships-models.mjs";
import { CARRIER_SPECS } from "./carriers-catalog.mjs";
import { buildCarrier } from "./carriers-models.mjs";
import { CONTAINER_SHIP_SPECS } from "./container-ships-catalog.mjs";
import { buildContainerShip } from "./container-ships-models.mjs";
import { SALVAGE_SPECS } from "./salvage-ships-catalog.mjs";
import { buildSalvageAsset } from "./salvage-ships-models.mjs";
import { createMaterials } from "./materials.mjs";
import { buildUnit as buildAGunboat } from "./models/a-gunboat.mjs";
import { buildUnit as buildBGunboat } from "./models/b-gunboat.mjs";
import { buildUnit as buildCGunboat } from "./models/c-gunboat.mjs";
import { buildUnit as buildALandingCraft } from "./models/a-landing-craft.mjs";
import { buildUnit as buildBLandingCraft } from "./models/b-landing-craft.mjs";
import { buildUnit as buildCLandingCraft } from "./models/c-landing-craft.mjs";

const UNIT_BUILDERS = {
    "a-gunboat": buildAGunboat,
    "b-gunboat": buildBGunboat,
    "c-gunboat": buildCGunboat,
    "a-landing-craft": buildALandingCraft,
    "b-landing-craft": buildBLandingCraft,
    "c-landing-craft": buildCLandingCraft
};

function instantiateShipModel(THREE, materials, spec) {
    if (spec.source === "unit-model") {
        return UNIT_BUILDERS[spec.sourceId](THREE, materials);
    }
    if (spec.source === "warship") {
        const ws = WARSHIP_SPECS.find((s) => s.id === spec.sourceId);
        return buildWarship(THREE, ws);
    }
    if (spec.source === "carrier") {
        const cs = CARRIER_SPECS.find((s) => s.id === spec.sourceId);
        return buildCarrier(THREE, cs);
    }
    if (spec.source === "container") {
        const cts = CONTAINER_SHIP_SPECS.find((s) => s.id === spec.sourceId);
        return buildContainerShip(THREE, cts);
    }
    if (spec.source === "salvage") {
        const ss = SALVAGE_SPECS.find((s) => s.id === spec.sourceId);
        const built = buildSalvageAsset(THREE, materials, ss);
        built.root.rotation.y = Math.PI;
        return built;
    }
    throw new Error(`Unknown ship wreck source: ${spec.source} (${spec.sourceId})`);
}

/** Hide built-in translucent wakes/ripples/flashes inside source models so only GV61 FX show. */
function stripSourceFx(modelRoot) {
    modelRoot.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const m = o.material;
        const name = String(o.name || "").toLowerCase();
        if ((m.transparent && (m.opacity ?? 1) <= 0.65) || name.includes("wake") || name.includes("flash") || name.includes("foam")) {
            o.visible = false;
        }
    });
}

function collectMeshMaterials(root, clipperPlane) {
    const entries = [];
    root.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.material) return;
        // Clone per-mesh material so clipping/tint passes never leak across halves or variants.
        const orig = o.material.clone();
        orig.clippingPlanes = clipperPlane ? [clipperPlane] : [];
        orig.side = 2; // DoubleSide so clipped hull interior shows cleanly
        const color = orig.color ? orig.color.clone() : null;
        o.material = orig;
        entries.push({ mesh: o, orig, baseColor: color });
    });
    return entries;
}

function makeDerivedMaterials(THREE, entries, mode) {
    return entries.map(({ orig, baseColor }) => {
        const mat = orig.clone();
        if (mode === "rusty") {
            const rustTint = new THREE.Color("#7E4224");
            if (mat.color && baseColor) mat.color.copy(baseColor).lerp(rustTint, 0.72);
            if ("roughness" in mat) mat.roughness = 0.94;
            if ("metalness" in mat) mat.metalness = 0.08;
        } else if (mode === "burn") {
            const charTint = new THREE.Color("#23201E");
            if (mat.color && baseColor) mat.color.copy(baseColor).lerp(charTint, 0.68);
            if ("roughness" in mat) mat.roughness = 0.92;
            if ("metalness" in mat) mat.metalness = 0.14;
        } else if (mode === "mid") {
            return new THREE.MeshStandardMaterial({
                color: "#1B3B48",
                emissive: "#0B1E28",
                emissiveIntensity: 0.25,
                roughness: 0.85,
                metalness: 0.05,
                transparent: true,
                opacity: 0.72,
                side: 2
            });
        }
        return mat;
    });
}

function makeFoamRing(THREE, rx, rz, opacity = 0.55) {
    const g = new THREE.Group();
    const foamMat = new THREE.MeshBasicMaterial({ color: "#EFF7FC", transparent: true, opacity, depthWrite: false });
    const innerMat = new THREE.MeshBasicMaterial({ color: "#A9D3E6", transparent: true, opacity: opacity * 0.6, depthWrite: false });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.0, 28), foamMat);
    outer.rotation.x = -Math.PI / 2;
    outer.scale.set(rx, rz, 1);
    g.add(outer);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.78, 24), innerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = -0.01;
    inner.scale.set(rx * 0.96, rz * 0.96, 1);
    g.add(inner);
    return g;
}

function makeWaterPatch(THREE, rx, rz, color = "#3C7D94", opacity = 0.44) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1.0, 28), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(rx, rz, 1);
    mesh.position.y = 0.02;
    return mesh;
}

function makeFirePlume(THREE, scale = 1.0) {
    const g = new THREE.Group();
    const flameCore = new THREE.MeshBasicMaterial({ color: "#FFD15C", transparent: true, opacity: 0.95 });
    const flameMid = new THREE.MeshBasicMaterial({ color: "#EE6B22", transparent: true, opacity: 0.85 });
    const smokeDark = new THREE.MeshStandardMaterial({ color: "#2C2B2D", roughness: 1.0, transparent: true, opacity: 0.78 });

    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.55 * scale, 1.35 * scale, 7), flameMid);
    f1.position.y = 0.65 * scale;
    g.add(f1);
    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.32 * scale, 0.95 * scale, 6), flameCore);
    f2.position.y = 0.48 * scale;
    g.add(f2);
    for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry((0.46 + i * 0.14) * scale, 8, 6), smokeDark);
        puff.position.set(0.18 * i * scale, (1.25 + i * 0.55) * scale, 0.16 * i * scale);
        g.add(puff);
    }
    return g;
}

function makeSteamPuff(THREE, scale = 1.0) {
    const g = new THREE.Group();
    const steamMat = new THREE.MeshBasicMaterial({ color: "#E9F1F6", transparent: true, opacity: 0.68, depthWrite: false });
    for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry((0.36 + i * 0.08) * scale, 8, 6), steamMat);
        puff.position.set((i - 1.5) * 0.24 * scale, 0.35 * scale + i * 0.22 * scale, ((i % 2) - 0.5) * 0.25 * scale);
        g.add(puff);
    }
    return g;
}

function makeBubblePatch(THREE, scale = 1.0) {
    const g = new THREE.Group();
    const bubMat = new THREE.MeshBasicMaterial({ color: "#D9F3FF", transparent: true, opacity: 0.72, depthWrite: false });
    const pts = [[-0.5, -0.3, 0.22], [0.4, -0.1, 0.16], [-0.1, 0.45, 0.2], [0.55, 0.42, 0.14], [-0.45, 0.2, 0.12], [0.05, -0.5, 0.18]];
    for (const [x, z, r] of pts) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(r * scale, 12), bubMat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(x * scale, 0.03, z * scale);
        g.add(disc);
    }
    return g;
}

function makeOilSlick(THREE, rx, rz, opacity = 0.52) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: "#191C22", transparent: true, opacity, depthWrite: false }));
    base.rotation.x = -Math.PI / 2;
    base.scale.set(rx, rz, 1);
    base.position.y = 0.008;
    g.add(base);
    const sheen = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.85, 22), new THREE.MeshBasicMaterial({ color: "#4D6D7A", transparent: true, opacity: opacity * 0.55, depthWrite: false }));
    sheen.rotation.x = -Math.PI / 2;
    sheen.scale.set(rx * 0.9, rz * 0.86, 1);
    sheen.position.y = 0.012;
    g.add(sheen);
    return g;
}

function makeDebrisBits(THREE, scale = 1.0) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#7B5B3A", roughness: 0.9 });
    const crate = new THREE.MeshStandardMaterial({ color: "#9C7A4E", roughness: 0.84 });
    const ringOrange = new THREE.MeshStandardMaterial({ color: "#D65A28", roughness: 0.65 });
    const ringWhite = new THREE.MeshStandardMaterial({ color: "#ECEAE2", roughness: 0.65 });

    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.9 * scale, 0.08 * scale, 0.2 * scale), wood);
    p1.position.set(-0.75 * scale, 0.05, 0.4 * scale); p1.rotation.y = 0.45;
    g.add(p1);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.75 * scale, 0.08 * scale, 0.18 * scale), wood);
    p2.position.set(0.78 * scale, 0.05, -0.35 * scale); p2.rotation.y = -0.62;
    g.add(p2);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, 0.36 * scale, 0.42 * scale), crate);
    c1.position.set(0.42 * scale, 0.12 * scale, 0.62 * scale); c1.rotation.set(0.1, 0.3, 0.08);
    g.add(c1);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 * scale, 0.065 * scale, 8, 16), ringOrange);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-0.55 * scale, 0.06, -0.5 * scale);
    g.add(ring);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.225 * scale, 0.068 * scale, 6, 8, Math.PI * 0.45), ringWhite);
    band.rotation.x = Math.PI / 2;
    band.position.copy(ring.position);
    g.add(band);
    return g;
}

export function buildShipWreckRig(THREE, spec) {
    const materials = createMaterials(THREE);
    const root = new THREE.Group();

    const waterClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.04); // keep y >= -0.04
    const foreSplitPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); // local z <= 0
    const aftSplitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);   // local z >= 0

    // Main intact model (used for bow, stern, roll, burn, upright, side, mid, rusty)
    const wholeModel = instantiateShipModel(THREE, materials, spec);
    if (wholeModel.applyPose) wholeModel.applyPose("idle", 0, 2);
    stripSourceFx(wholeModel.root);
    const wholeGroup = new THREE.Group();
    wholeGroup.add(wholeModel.root);
    root.add(wholeGroup);

    // Two clipped halves for break-in-two sinking & halves wreck
    const foreModel = instantiateShipModel(THREE, materials, spec);
    if (foreModel.applyPose) foreModel.applyPose("idle", 0, 2);
    stripSourceFx(foreModel.root);
    const foreGroup = new THREE.Group();
    foreGroup.add(foreModel.root);
    root.add(foreGroup);

    const aftModel = instantiateShipModel(THREE, materials, spec);
    if (aftModel.applyPose) aftModel.applyPose("idle", 0, 2);
    stripSourceFx(aftModel.root);
    const aftGroup = new THREE.Group();
    aftGroup.add(aftModel.root);
    root.add(aftGroup);

    const wholeEntries = collectMeshMaterials(wholeGroup, null);
    const foreEntries = collectMeshMaterials(foreGroup, null);
    const aftEntries = collectMeshMaterials(aftGroup, null);

    const wholeRusty = makeDerivedMaterials(THREE, wholeEntries, "rusty");
    const wholeBurn = makeDerivedMaterials(THREE, wholeEntries, "burn");
    const wholeMid = makeDerivedMaterials(THREE, wholeEntries, "mid");

    const len = spec.hullLen || 8;
    const beam = spec.hullBeam || 2.8;
    const fxScale = Math.max(0.65, Math.min(1.65, len / 8.0));

    // Ambient marine overlays attached to root
    const shallowPatch = makeWaterPatch(THREE, beam * 0.92, len * 0.56, "#2E7389", 0.42);
    const foamRing = makeFoamRing(THREE, beam * 0.88, len * 0.56, 0.56);
    const oilSlick = makeOilSlick(THREE, beam * 1.02, len * 0.60, 0.46);
    const bubbles = makeBubblePatch(THREE, fxScale * 1.25);
    const steam = makeSteamPuff(THREE, fxScale * 1.15);
    const fireA = makeFirePlume(THREE, fxScale * 0.95);
    const fireB = makeFirePlume(THREE, fxScale * 0.72);
    const debris = makeDebrisBits(THREE, fxScale);
    root.add(shallowPatch, foamRing, oilSlick, bubbles, steam, fireA, fireB, debris);

    let activeSplitMode = false;
    let activeWaterClip = false;

    function resetWholeMaterials(mode = "orig") {
        const list = mode === "rusty" ? wholeRusty : mode === "burn" ? wholeBurn : mode === "mid" ? wholeMid : null;
        for (let i = 0; i < wholeEntries.length; i++) {
            wholeEntries[i].mesh.material = list ? list[i] : wholeEntries[i].orig;
        }
    }

    function applyPose(animation, frame, totalFrames = 1) {
        const t = totalFrames > 1 ? frame / (totalFrames - 1) : 1;
        const depth = spec.sinkDepth || 1.5;

        // Reset transforms & visibility
        wholeGroup.visible = true;
        wholeGroup.position.set(0, 0, 0);
        wholeGroup.rotation.set(0, 0, 0);
        foreGroup.visible = false;
        foreGroup.position.set(0, 0, 0);
        foreGroup.rotation.set(0, 0, 0);
        aftGroup.visible = false;
        aftGroup.position.set(0, 0, 0);
        aftGroup.rotation.set(0, 0, 0);

        shallowPatch.visible = false;
        foamRing.visible = false;
        oilSlick.visible = false;
        bubbles.visible = false;
        steam.visible = false;
        fireA.visible = false;
        fireB.visible = false;
        debris.visible = false;

        activeSplitMode = false;
        activeWaterClip = true;
        resetWholeMaterials("orig");

        if (animation === "sink-bow") {
            wholeGroup.position.y = -0.15 - t * depth * 0.9;
            wholeGroup.rotation.x = -(0.18 + t * 0.42);
            foamRing.visible = true;
            foamRing.scale.setScalar(0.85 + t * 0.25);
            bubbles.visible = true;
            bubbles.position.set(0, 0.04, -len * 0.22);
            bubbles.scale.setScalar(0.8 + t * 0.35);
            oilSlick.visible = t > 0.3;
        } else if (animation === "sink-stern") {
            wholeGroup.position.y = -0.15 - t * depth * 0.9;
            wholeGroup.rotation.x = 0.18 + t * 0.42;
            foamRing.visible = true;
            foamRing.scale.setScalar(0.85 + t * 0.25);
            steam.visible = true;
            steam.position.set(0, 0.35, len * 0.18);
            steam.scale.setScalar(0.8 + t * 0.45);
            bubbles.visible = true;
            bubbles.position.set(0, 0.04, len * 0.24);
        } else if (animation === "sink-roll") {
            wholeGroup.position.y = -0.12 - t * depth * 0.55;
            wholeGroup.rotation.z = 0.58 + t * 0.98;
            foamRing.visible = true;
            foamRing.scale.setScalar(0.9 + t * 0.22);
            oilSlick.visible = true;
            bubbles.visible = t >= 0.4;
        } else if (animation === "sink-break") {
            activeSplitMode = true;
            wholeGroup.visible = false;
            foreGroup.visible = true;
            aftGroup.visible = true;
            const gap = 0.25 + t * 0.55;
            foreGroup.position.set(0, -0.18 - t * depth * 0.55, -gap);
            foreGroup.rotation.set(0.20 + t * 0.24, -0.05 * t, 0.08 * t);
            aftGroup.position.set(0, -0.18 - t * depth * 0.55, gap);
            aftGroup.rotation.set(-(0.20 + t * 0.24), 0.06 * t, -0.08 * t);
            foamRing.visible = true;
            foamRing.scale.setScalar(0.95 + t * 0.2);
            steam.visible = true;
            steam.position.set(0, 0.4, 0);
            debris.visible = true;
        } else if (animation === "sink-burn") {
            resetWholeMaterials("burn");
            wholeGroup.position.y = -0.10 - t * depth * 0.65;
            wholeGroup.rotation.z = 0.06 + t * 0.12;
            fireA.visible = true;
            fireA.position.set(-beam * 0.08, 0.55, -len * 0.14);
            fireA.scale.setScalar(0.9 + (frame % 2) * 0.18);
            fireB.visible = true;
            fireB.position.set(beam * 0.10, 0.45, len * 0.16);
            fireB.scale.setScalar(0.75 + ((frame + 1) % 2) * 0.18);
            oilSlick.visible = true;
            foamRing.visible = true;
            steam.visible = t > 0.4;
            steam.position.set(0, 0.5, len * 0.05);
        } else if (animation === "wreck-upright") {
            wholeGroup.position.y = -depth * 0.50;
            wholeGroup.rotation.z = 0.08;
            shallowPatch.visible = true;
            foamRing.visible = true;
            foamRing.scale.setScalar(0.94);
            debris.visible = true;
        } else if (animation === "wreck-side") {
            wholeGroup.position.y = -depth * 0.25;
            wholeGroup.rotation.z = 1.32;
            shallowPatch.visible = true;
            foamRing.visible = true;
            foamRing.scale.setScalar(0.96);
            oilSlick.visible = true;
        } else if (animation === "wreck-halves") {
            activeSplitMode = true;
            wholeGroup.visible = false;
            foreGroup.visible = true;
            aftGroup.visible = true;
            foreGroup.position.set(-0.22, -depth * 0.42, -0.58);
            foreGroup.rotation.set(0.18, -0.22, 0.28);
            aftGroup.position.set(0.24, -depth * 0.42, 0.58);
            aftGroup.rotation.set(-0.16, 0.20, -0.24);
            shallowPatch.visible = true;
            foamRing.visible = true;
            debris.visible = true;
        } else if (animation === "wreck-mid") {
            activeWaterClip = false;
            resetWholeMaterials("mid");
            wholeGroup.position.y = -depth * 0.55;
            wholeGroup.rotation.z = 0.12;
            shallowPatch.visible = true;
            shallowPatch.material.color.set("#154354");
            shallowPatch.material.opacity = 0.56;
        } else if (animation === "wreck-rusty") {
            resetWholeMaterials("rusty");
            wholeGroup.position.y = -depth * 0.48;
            wholeGroup.rotation.z = 0.14;
            shallowPatch.visible = true;
            foamRing.visible = true;
            foamRing.scale.setScalar(0.92);
            oilSlick.visible = true;
            oilSlick.scale.setScalar(0.82);
        }
    }

    /** Sync world-space clipping planes after `pivot.rotation.y` & `scene.updateMatrixWorld(true)`. */
    function updateClipping() {
        const tmpN = new THREE.Vector3();
        const tmpP = new THREE.Vector3();

        if (!activeSplitMode) {
            const planes = activeWaterClip ? [waterClip] : [];
            for (const e of wholeEntries) {
                if (e.mesh.material) e.mesh.material.clippingPlanes = planes;
            }
            return;
        }

        // Fore half: keep local z <= 0 AND world y >= -0.04
        foreSplitPlane.setFromNormalAndCoplanarPoint(
            tmpN.set(0, 0, -1).applyQuaternion(foreGroup.getWorldQuaternion(new THREE.Quaternion())),
            tmpP.setFromMatrixPosition(foreGroup.matrixWorld)
        );
        // Aft half: keep local z >= 0 AND world y >= -0.04
        aftSplitPlane.setFromNormalAndCoplanarPoint(
            tmpN.set(0, 0, 1).applyQuaternion(aftGroup.getWorldQuaternion(new THREE.Quaternion())),
            tmpP.setFromMatrixPosition(aftGroup.matrixWorld)
        );
        for (const e of foreEntries) e.mesh.material.clippingPlanes = [foreSplitPlane, waterClip];
        for (const e of aftEntries) e.mesh.material.clippingPlanes = [aftSplitPlane, waterClip];
    }

    return { root, applyPose, updateClipping };
}

/** Shared marine sinking FX sprite (`foam`, `bubbles`, `steam`, `oil`, `driftwood`, `crates`, `life-rings`). */
export function buildSinkFxRig(THREE) {
    const root = new THREE.Group();

    const foamGroup = makeFoamRing(THREE, 1.5, 1.2, 0.72);
    const bubblesGroup = makeBubblePatch(THREE, 1.45);
    const steamGroup = makeSteamPuff(THREE, 1.25);
    const oilGroup = makeOilSlick(THREE, 1.6, 1.25, 0.65);

    const driftwoodGroup = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({ color: "#7B5B3A", roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.15 - i * 0.12, 0.12, 0.24), plankMat);
        p.position.set((i - 1.5) * 0.42, 0.08, ((i % 2) - 0.5) * 0.7);
        p.rotation.y = (i * 0.85) - 0.4;
        driftwoodGroup.add(p);
    }

    const cratesGroup = new THREE.Group();
    const crateMatA = new THREE.MeshStandardMaterial({ color: "#9C7A4E", roughness: 0.82 });
    const crateMatB = new THREE.MeshStandardMaterial({ color: "#6A767E", roughness: 0.65, metalness: 0.3 });
    const ca = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.7, 0.85), crateMatA);
    ca.position.set(-0.52, 0.2, 0.28); ca.rotation.set(0.12, 0.35, -0.08);
    cratesGroup.add(ca);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 0.75), crateMatB);
    cb.position.set(0.55, 0.16, -0.25); cb.rotation.set(-0.1, -0.45, 0.1);
    cratesGroup.add(cb);

    const ringsGroup = new THREE.Group();
    const orangeMat = new THREE.MeshStandardMaterial({ color: "#E05A26", roughness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: "#F2EFE8", roughness: 0.6 });
    for (let i = 0; i < 2; i++) {
        const rg = new THREE.Group();
        const torus = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.13, 10, 20), orangeMat);
        torus.rotation.x = Math.PI / 2;
        rg.add(torus);
        for (let q = 0; q < 4; q++) {
            const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.135, 6, 6, 0.38), whiteMat);
            stripe.rotation.x = Math.PI / 2;
            stripe.rotation.z = q * (Math.PI / 2);
            rg.add(stripe);
        }
        rg.position.set(i === 0 ? -0.58 : 0.6, 0.12, i === 0 ? -0.2 : 0.34);
        ringsGroup.add(rg);
    }

    const groups = [foamGroup, bubblesGroup, steamGroup, oilGroup, driftwoodGroup, cratesGroup, ringsGroup];
    for (const g of groups) root.add(g);

    function applyPose(animation, frame, totalFrames = 3) {
        for (const g of groups) {
            g.visible = false;
            g.position.set(0, 0, 0);
            g.rotation.set(0, 0, 0);
            g.scale.setScalar(1);
        }
        const t = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        if (animation === "foam") {
            foamGroup.visible = true;
            foamGroup.scale.setScalar(0.82 + t * 0.28);
            foamGroup.rotation.y = t * 0.6;
        } else if (animation === "bubbles") {
            bubblesGroup.visible = true;
            bubblesGroup.scale.setScalar(0.85 + t * 0.24);
            bubblesGroup.rotation.y = t * 1.1;
        } else if (animation === "steam") {
            steamGroup.visible = true;
            steamGroup.position.y = t * 0.25;
            steamGroup.scale.setScalar(0.85 + t * 0.28);
        } else if (animation === "oil") {
            oilGroup.visible = true;
            oilGroup.scale.setScalar(0.85 + t * 0.35);
            for (const c of oilGroup.children) {
                if (c.material) c.material.opacity = 0.68 - t * 0.38;
            }
        } else if (animation === "driftwood") {
            driftwoodGroup.visible = true;
            driftwoodGroup.rotation.y = t * 0.35;
            driftwoodGroup.position.y = Math.sin(t * Math.PI) * 0.08;
        } else if (animation === "crates") {
            cratesGroup.visible = true;
            cratesGroup.rotation.y = t * 0.28;
            cratesGroup.position.y = Math.sin(t * Math.PI) * 0.08;
        } else if (animation === "life-rings") {
            ringsGroup.visible = true;
            ringsGroup.rotation.y = t * 0.4;
            ringsGroup.position.y = Math.sin(t * Math.PI) * 0.08;
        }
    }

    return { root, applyPose, updateClipping: () => {} };
}
