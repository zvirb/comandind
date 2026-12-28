/**
 * GV47 — Procedural 1947–1956 towns-under-construction Three.js builders:
 * 4 building stages, cleared ruin plot, material piles & carts, 3 tradespeople,
 * tents, cellar entrance, sandbagged door, siren mast, gate barrier, sign board,
 * fleeing family, and packed evacuation bus.
 *
 * Strictly 1947–1956 look, zero team colour (`team: false`), zero real brands.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function mat(THREE, color, roughness = 0.88, metalness = 0.06, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addBox(THREE, parent, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function addCyl(THREE, parent, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function makeWorker(THREE, materials, { coat = "#6E6050", accent = "#ECE6D8", hat = "flatcap", age = "adult", skin = "#D4A688", seed = 9801 }) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: coat,
        vestColor: accent,
        helmetColor: coat,
        bootsColor: "#322C26",
        skinColor: skin,
        accentColor: accent,
        bulkScale: age === "child" ? 0.74 : 0.94,
        seed
    });
    rig.root.traverse((o) => {
        if (o.isMesh && o.userData?.team) { o.visible = false; delete o.userData.team; }
        if (o.isMesh && o.geometry?.parameters?.width === 0.44 && o.position.z < -0.2) o.visible = false;
    });
    if (rig.backpackMount) rig.backpackMount.clear();
    if (rig.helmetMount) {
        rig.helmetMount.clear();
        if (hat === "flatcap") {
            addBox(THREE, rig.helmetMount, 0.64, 0.16, 0.68, mat(THREE, "#4A443C"), 0, 0.08, 0.02);
            addBox(THREE, rig.helmetMount, 0.54, 0.05, 0.22, mat(THREE, "#322E2A"), 0, 0.01, -0.32, 0.08, 0, 0);
        } else if (hat === "headscarf") {
            addBox(THREE, rig.helmetMount, 0.72, 0.64, 0.70, mat(THREE, accent), 0, -0.08, 0.08);
        } else {
            addBox(THREE, rig.helmetMount, 0.62, 0.22, 0.64, mat(THREE, "#3E2E22"), 0, 0.08, 0.04);
        }
    }
    if (age === "child") rig.root.scale.setScalar(0.74);
    return rig;
}

export function buildConstructionAsset(THREE, materials, spec) {
    const root = new THREE.Group();
    const earth = mat(THREE, "#7A6A52", 0.96);
    const concrete = mat(THREE, "#9A968E", 0.92);
    const darkStone = mat(THREE, "#64605A", 0.94);
    const brick = mat(THREE, "#9E4C3C", 0.90);
    const wood = mat(THREE, "#A88252", 0.86);
    const darkWood = mat(THREE, "#60442C", 0.90);
    const iron = mat(THREE, "#3A3E44", 0.55, 0.62);
    const canvas = mat(THREE, "#C8BFA6", 0.90);
    const burlap = mat(THREE, "#A8936C", 0.94);
    const cream = mat(THREE, "#ECE6D8", 0.86);
    const red = mat(THREE, "#B23830", 0.82);
    const tile = mat(THREE, "#984432", 0.88);
    const glass = mat(THREE, "#547288", 0.18, 0.56);

    const k = spec.kind;
    let update = () => {};

    if (k === "marked-plot") {
        addBox(THREE, root, 3.6, 0.10, 2.8, earth, 0, 0.05, 0);
        for (const sx of [-1.6, 1.6]) {
            for (const sz of [-1.2, 1.2]) {
                addCyl(THREE, root, 0.06, 0.07, 0.55, 6, darkWood, sx, 0.28, sz);
            }
        }
        // Taut chalk string perimeter
        addBox(THREE, root, 3.22, 0.04, 0.04, cream, 0, 0.44, -1.2);
        addBox(THREE, root, 3.22, 0.04, 0.04, cream, 0, 0.44, 1.2);
        addBox(THREE, root, 0.04, 0.04, 2.42, cream, -1.6, 0.44, 0);
        addBox(THREE, root, 0.04, 0.04, 2.42, cream, 1.6, 0.44, 0);
        addBox(THREE, root, 0.72, 0.22, 0.52, brick, -0.8, 0.21, 0.4);
    } else if (k === "foundation") {
        addBox(THREE, root, 3.6, 0.10, 2.8, earth, 0, 0.05, 0);
        // Perimeter concrete footing trenches + floor slab
        addBox(THREE, root, 3.1, 0.34, 2.3, concrete, 0, 0.22, 0);
        addBox(THREE, root, 2.7, 0.12, 1.9, darkStone, 0, 0.40, 0);
        // Stacked brick pallet + plank ramp
        addBox(THREE, root, 0.78, 0.38, 0.52, brick, -0.8, 0.62, 0.35);
        addBox(THREE, root, 0.96, 0.08, 0.36, wood, 0.7, 0.34, 1.1, 0.32, 0, 0);
    } else if (k === "walls-scaffolding") {
        addBox(THREE, root, 3.6, 0.12, 2.8, concrete, 0, 0.06, 0);
        // Half-built brick walls
        addBox(THREE, root, 2.9, 1.48, 0.22, brick, 0, 0.80, -0.95);
        addBox(THREE, root, 2.9, 1.12, 0.22, brick, 0, 0.62, 0.95);
        addBox(THREE, root, 0.22, 1.42, 2.1, brick, -1.35, 0.78, 0);
        addBox(THREE, root, 0.22, 1.32, 2.1, brick, 1.35, 0.72, 0);
        // Timber scaffolding poles & planks
        for (const sx of [-1.62, -0.54, 0.54, 1.62]) {
            for (const sz of [-1.22, 1.22]) {
                addCyl(THREE, root, 0.045, 0.055, 2.32, 6, wood, sx, 1.18, sz);
            }
        }
        addBox(THREE, root, 3.4, 0.08, 0.32, darkWood, 0, 1.12, 1.22);
        addBox(THREE, root, 3.4, 0.08, 0.32, darkWood, 0, 1.12, -1.22);
        const hoist = addBox(THREE, root, 0.42, 0.28, 0.42, wood, 1.0, 1.82, 1.22);
        update = (_a, f, t) => { hoist.position.y = f % t === 0 ? 1.72 : 2.02; };
    } else if (k === "roof-framing") {
        addBox(THREE, root, 3.6, 0.12, 2.8, concrete, 0, 0.06, 0);
        addBox(THREE, root, 2.9, 1.62, 2.1, brick, 0, 0.88, 0);
        // Window openings
        for (const sx of [-0.72, 0.72]) {
            addBox(THREE, root, 0.48, 0.56, 0.08, darkStone, sx, 1.08, 1.04);
            addBox(THREE, root, 0.48, 0.56, 0.08, darkStone, sx, 1.08, -1.04);
        }
        // Exposed timber trusses
        for (const sx of [-1.2, -0.4, 0.4, 1.2]) {
            addBox(THREE, root, 0.12, 0.14, 1.55, wood, sx, 2.15, -0.52, 0.65, 0, 0);
            addBox(THREE, root, 0.12, 0.14, 1.55, wood, sx, 2.15, 0.52, -0.65, 0, 0);
        }
        addBox(THREE, root, 3.1, 0.14, 0.14, darkWood, 0, 2.66, 0);
        // Partial clay tile courses on left half
        const patch = addBox(THREE, root, 1.35, 0.10, 1.38, tile, -0.78, 2.18, 0.52, -0.65, 0, 0);
        update = (_a, f, t) => { patch.position.x = f % t === 0 ? -0.78 : -0.68; };
    } else if (k === "cleared-ruin-plot") {
        addBox(THREE, root, 3.6, 0.10, 2.8, earth, 0, 0.05, 0);
        // Low remaining brick foundation corners
        addBox(THREE, root, 1.1, 0.28, 0.24, brick, -1.1, 0.22, -1.05);
        addBox(THREE, root, 0.24, 0.34, 1.2, brick, -1.55, 0.24, -0.5);
        addBox(THREE, root, 0.9, 0.22, 0.24, darkStone, 1.15, 0.18, 1.02);
        // Stacked salvaged bricks
        addBox(THREE, root, 0.85, 0.42, 0.56, brick, 0.82, 0.28, -0.45);
        addBox(THREE, root, 0.72, 0.24, 0.68, concrete, -0.45, 0.20, 0.52);
    } else if (k === "brick-timber-pile") {
        addBox(THREE, root, 0.96, 0.62, 0.78, brick, -0.62, 0.31, -0.2);
        addBox(THREE, root, 1.65, 0.28, 0.48, wood, 0.42, 0.14, 0.25, 0, 0.2, 0);
        addBox(THREE, root, 1.45, 0.18, 0.42, darkWood, 0.38, 0.36, 0.25, 0, 0.2, 0);
        // Cement sacks
        for (let i = 0; i < 3; i++) {
            addBox(THREE, root, 0.48, 0.18, 0.32, burlap, -0.58 + i * 0.22, 0.72, -0.28, 0, i * 0.3, 0);
        }
    } else if (k === "materials-handcart") {
        const rig = makeWorker(THREE, materials, { coat: "#5C6872", accent: "#C8B89A", hat: "flatcap", seed: 9807 });
        rig.root.position.set(0, 0, 1.02);
        const cart = new THREE.Group();
        addBox(THREE, cart, 1.25, 0.36, 1.65, wood, 0, 0.54, -0.35);
        addBox(THREE, cart, 0.92, 0.38, 0.76, brick, 0, 0.90, -0.52);
        addBox(THREE, cart, 1.12, 0.18, 1.48, darkWood, 0.08, 1.02, -0.18, 0.08, 0.1, 0);
        for (const sx of [-0.52, 0.52]) {
            addBox(THREE, cart, 0.07, 0.07, 1.2, darkWood, sx, 0.62, 0.68, -0.15, 0, 0);
        }
        const wL = addCyl(THREE, cart, 0.42, 0.42, 0.12, 12, darkWood, -0.72, 0.42, -0.35, 0, 0, Math.PI / 2);
        const wR = addCyl(THREE, cart, 0.42, 0.42, 0.12, 12, darkWood, 0.72, 0.42, -0.35, 0, 0, Math.PI / 2);
        root.add(cart, rig.root);
        update = (_a, f, t) => {
            resetRigPose(rig);
            applyWalkPose(rig, f, t);
            rig.rightArm.shoulder.rotation.x = -0.85;
            rig.leftArm.shoulder.rotation.x = -0.85;
            wL.rotation.x = wR.rotation.x = (f / t) * Math.PI * 2;
        };
    } else if (k === "materials-horse-cart") {
        const wL = addCyl(THREE, root, 0.44, 0.44, 0.14, 12, darkWood, -0.82, 0.44, 0.52, 0, 0, Math.PI / 2);
        const wR = addCyl(THREE, root, 0.44, 0.44, 0.14, 12, darkWood, 0.82, 0.44, 0.52, 0, 0, Math.PI / 2);
        addBox(THREE, root, 1.52, 0.38, 2.08, wood, 0, 0.66, 0.52);
        addBox(THREE, root, 1.18, 0.44, 0.88, brick, 0, 1.06, 0.25);
        addBox(THREE, root, 1.32, 0.22, 1.85, darkWood, 0, 1.18, 0.65);
        // Draft horse
        addBox(THREE, root, 0.66, 0.74, 1.42, mat(THREE, "#6E4A32", 0.92), 0, 0.90, -1.12);
        addBox(THREE, root, 0.32, 0.62, 0.36, mat(THREE, "#6E4A32", 0.92), 0, 1.34, -1.68, 0.42, 0, 0);
        update = (anim, f, t) => {
            if (anim === "driving") {
                const a = (f / Math.max(1, t)) * Math.PI * 2;
                wL.rotation.x = wR.rotation.x = -a;
            }
        };
    } else if (k === "materials-lorry") {
        const wheels = [];
        for (const wz of [-1.22, 1.12]) {
            for (const wx of [-0.78, 0.78]) {
                wheels.push(addCyl(THREE, root, 0.38, 0.38, 0.20, 12, mat(THREE, "#222428"), wx, 0.38, wz, 0, 0, Math.PI / 2));
            }
        }
        addBox(THREE, root, 1.62, 0.28, 3.85, iron, 0, 0.48, 0);
        addBox(THREE, root, 1.62, 1.08, 1.38, mat(THREE, "#5A6C52"), 0, 1.02, -1.12);
        addBox(THREE, root, 1.44, 0.44, 0.14, glass, 0, 1.28, -1.80);
        addBox(THREE, root, 1.62, 0.36, 2.38, wood, 0, 0.76, 0.68);
        addBox(THREE, root, 1.28, 0.48, 0.92, brick, 0, 1.16, 0.28);
        addBox(THREE, root, 1.18, 0.32, 0.88, burlap, 0, 1.08, 1.28);
        addBox(THREE, root, 1.38, 0.16, 2.25, darkWood, 0, 1.44, 0.68);
        update = (anim, f, t) => {
            if (anim === "driving") {
                const a = (f / Math.max(1, t)) * Math.PI * 2;
                wheels.forEach((w) => { w.rotation.x = -a; });
            }
        };
    } else if (k === "mason" || k === "carpenter" || k === "roofer") {
        const colors = {
            mason: { coat: "#ECE6D8", accent: "#8C7D68", seed: 9810 },
            carpenter: { coat: "#5C6874", accent: "#A88252", seed: 9811 },
            roofer: { coat: "#6C4A3E", accent: "#984432", seed: 9812 }
        }[k];
        const rig = makeWorker(THREE, materials, { coat: colors.coat, accent: colors.accent, hat: "flatcap", seed: colors.seed });
        if (k === "mason") {
            addBox(THREE, rig.rightArm.elbow, 0.16, 0.06, 0.38, mat(THREE, "#C8CCD0", 0.3, 0.8), 0, -0.05, -0.36);
            addCyl(THREE, rig.leftArm.elbow, 0.18, 0.15, 0.28, 8, iron, -0.1, -0.22, -0.2);
        } else if (k === "carpenter") {
            addBox(THREE, rig.rightArm.elbow, 0.06, 0.18, 0.56, mat(THREE, "#C8CCD0", 0.3, 0.8), 0, -0.04, -0.44);
        } else {
            addBox(THREE, rig.rightArm.elbow, 0.38, 0.08, 0.44, tile, 0, -0.04, -0.34);
        }
        root.add(rig.root);
        update = (_a, f, t) => {
            const s = Math.sin((f / Math.max(1, t)) * Math.PI * 2);
            resetRigPose(rig);
            rig.torso.rotation.x = 0.22 + Math.abs(s) * 0.12;
            rig.rightArm.shoulder.rotation.x = -0.95 - s * 0.48;
            rig.rightArm.elbow.rotation.x = -0.65;
        };
    } else if (k === "refugee-tent") {
        // Classic canvas A-frame ridge tent
        addBox(THREE, root, 2.75, 0.08, 2.15, earth, 0, 0.04, 0);
        addBox(THREE, root, 2.48, 0.12, 1.48, canvas, 0, 0.72, -0.48, 0.78, 0, 0);
        addBox(THREE, root, 2.48, 0.12, 1.48, canvas, 0, 0.72, 0.48, -0.78, 0, 0);
        // Dark entrance flap
        addBox(THREE, root, 0.10, 0.92, 0.88, mat(THREE, "#2B241E"), 1.24, 0.48, 0);
        addBox(THREE, root, 0.10, 0.92, 1.24, canvas, -1.24, 0.48, 0);
        addCyl(THREE, root, 0.05, 0.06, 1.42, 6, darkWood, 1.28, 0.72, 0);
        addCyl(THREE, root, 0.05, 0.06, 1.42, 6, darkWood, -1.28, 0.72, 0);
        const flap = addBox(THREE, root, 0.48, 0.68, 0.06, canvas, 1.38, 0.48, 0.56, 0, 0.5, 0);
        update = (_a, f, t) => { flap.rotation.y = f % t === 0 ? 0.5 : 0.7; };
    } else if (k === "cellar-entrance") {
        // Sloped brick air-raid cellar stairwell & heavy bulkhead door
        addBox(THREE, root, 1.95, 0.88, 2.15, concrete, 0, 0.44, -0.2);
        addBox(THREE, root, 1.42, 0.14, 1.56, darkWood, 0, 0.78, 0.18, 0.46, 0, 0);
        addBox(THREE, root, 1.42, 0.12, 0.68, mat(THREE, "#2B2825"), 0, 0.12, 0.98);
        addBox(THREE, root, 2.02, 0.12, 0.92, brick, 0, 0.92, -0.78);
    } else if (k === "sandbagged-door") {
        addBox(THREE, root, 2.35, 1.95, 0.34, brick, 0, 0.98, -0.45);
        addBox(THREE, root, 0.92, 1.52, 0.38, darkWood, 0, 0.76, -0.44);
        // Stacked burlap sandbag shields in front
        for (let row = 0; row < 3; row++) {
            for (let i = 0; i < 4; i++) {
                addBox(THREE, root, 0.48, 0.24, 0.32, burlap, -0.72 + i * 0.48, 0.12 + row * 0.23, 0.36);
            }
        }
    } else if (k === "siren-mast") {
        addBox(THREE, root, 0.64, 0.16, 0.64, concrete, 0, 0.08, 0);
        addCyl(THREE, root, 0.08, 0.14, 3.1, 8, iron, 0, 1.58, 0);
        // Double-horn 1950s air-raid siren
        const horn = new THREE.Group();
        horn.position.set(0, 3.05, 0);
        addCyl(THREE, horn, 0.28, 0.10, 0.56, 10, mat(THREE, "#6E7880", 0.4, 0.7), 0, 0, -0.26, Math.PI / 2, 0, 0);
        addCyl(THREE, horn, 0.28, 0.10, 0.56, 10, mat(THREE, "#6E7880", 0.4, 0.7), 0, 0, 0.26, -Math.PI / 2, 0, 0);
        root.add(horn);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 16), mat(THREE, "#E6A832", 0.4, 0, 0xffaa22, 0.8));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 3.05;
        root.add(ring);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t));
            horn.rotation.y = p * Math.PI * 2;
            ring.scale.setScalar(0.8 + p * 0.9);
        };
    } else if (k === "gate-barrier") {
        addBox(THREE, root, 0.42, 0.82, 0.42, concrete, -1.25, 0.41, 0);
        addBox(THREE, root, 0.34, 0.72, 0.34, concrete, 1.25, 0.36, 0);
        const pivot = new THREE.Group();
        pivot.position.set(-1.18, 0.74, 0);
        for (let i = 0; i < 6; i++) {
            addBox(THREE, pivot, 0.42, 0.12, 0.12, i % 2 === 0 ? red : cream, 0.21 + i * 0.42, 0, 0);
        }
        root.add(pivot);
        update = (anim) => { pivot.rotation.z = anim === "open" ? 0.92 : 0; };
    } else if (k === "sign-board") {
        for (const sx of [-0.62, 0.62]) {
            addBox(THREE, root, 0.10, 1.65, 0.10, darkWood, sx, 0.82, 0);
        }
        addBox(THREE, root, 1.52, 0.92, 0.10, wood, 0, 1.38, 0);
        // Blank generic paper notices (zero real text/brands)
        addBox(THREE, root, 0.42, 0.56, 0.12, cream, -0.36, 1.38, 0);
        addBox(THREE, root, 0.42, 0.38, 0.12, cream, 0.28, 1.48, 0);
        addBox(THREE, root, 0.42, 0.18, 0.12, red, 0.28, 1.12, 0);
    } else if (k === "fleeing-family") {
        const adult = makeWorker(THREE, materials, { coat: "#5C584C", accent: "#A86248", hat: "headscarf", seed: 9819 });
        const child = makeWorker(THREE, materials, { coat: "#4B6882", accent: "#C8B89A", hat: "none", age: "child", seed: 9820 });
        adult.root.position.set(-0.42, 0, 0);
        child.root.position.set(0.42, 0, 0.22);
        addBox(THREE, adult.rightArm.elbow, 0.28, 0.48, 0.58, mat(THREE, "#7A5238"), 0.14, -0.28, -0.05);
        addBox(THREE, child.leftArm.elbow, 0.28, 0.26, 0.28, mat(THREE, "#A86248"), -0.1, -0.18, -0.08);
        root.add(adult.root, child.root);
        update = (_a, f, t) => {
            resetRigPose(adult); resetRigPose(child);
            applyWalkPose(adult, f, t);
            applyWalkPose(child, (f + 1) % t, t);
        };
    } else if (k === "evacuation-bus") {
        const wheels = [];
        for (const wz of [-1.42, 1.32]) {
            for (const wx of [-0.78, 0.78]) {
                wheels.push(addCyl(THREE, root, 0.38, 0.38, 0.20, 12, mat(THREE, "#222428"), wx, 0.38, wz, 0, 0, Math.PI / 2));
            }
        }
        addBox(THREE, root, 1.64, 1.34, 4.42, mat(THREE, "#8A4A3C"), 0, 1.04, 0);
        addBox(THREE, root, 1.54, 0.18, 4.30, cream, 0, 1.78, 0);
        addBox(THREE, root, 1.68, 0.46, 4.00, glass, 0, 1.36, -0.05);
        // Packed roof luggage rack: bundles & suitcases
        addBox(THREE, root, 1.34, 0.08, 3.2, iron, 0, 1.92, 0.1);
        addBox(THREE, root, 0.68, 0.36, 0.88, mat(THREE, "#7A5238"), -0.24, 2.12, -0.58);
        addBox(THREE, root, 0.58, 0.32, 0.76, burlap, 0.32, 2.10, 0.22);
        addBox(THREE, root, 0.72, 0.38, 0.82, mat(THREE, "#485E72"), -0.14, 2.13, 0.98);
        update = (anim, f, t) => {
            if (anim === "driving") {
                const a = (f / Math.max(1, t)) * Math.PI * 2;
                wheels.forEach((w) => { w.rotation.x = -a; });
            }
        };
    }

    return { root, applyPose: update };
}
