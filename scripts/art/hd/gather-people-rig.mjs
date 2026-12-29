/**
 * GV104 — Procedural 1950s townspeople-who-gather Three.js rigs (30 sprites).
 * Built on `/hd/infantry-rig.mjs` matching TW07 & GV45 scale and lighting.
 * Strictly 1947–1956 realistic clothes, zero team colour (`team: false`),
 * zero weapons, zero red cross/crescent (rescue stretcher uses pale blue `#7CC4E8`).
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function mat(THREE, color, roughness = 0.88, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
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

function addHat(THREE, headMount, hat, coat, accent, isMiner = false) {
    headMount.clear();
    const dark = mat(THREE, "#2B2825", 0.9);
    const hatMat = mat(THREE, accent || "#4E463C", 0.88);
    const clothMat = mat(THREE, coat || "#D2C4A4", 0.9);

    if (isMiner) {
        addCyl(THREE, headMount, 0.37, 0.39, 0.22, 10, dark, 0, 0.14, 0);
        addBox(THREE, headMount, 0.52, 0.05, 0.24, dark, 0, 0.04, -0.32);
        // Glowing brass headlamp
        addCyl(THREE, headMount, 0.09, 0.09, 0.10, 8, mat(THREE, "#FFD264", 0.25, 0.4, 0xffaa28, 1.4), 0, 0.16, -0.40, Math.PI / 2, 0, 0);
        return;
    }

    if (hat === "flatcap") {
        addBox(THREE, headMount, 0.62, 0.15, 0.66, hatMat, 0, 0.08, 0.02);
        addBox(THREE, headMount, 0.54, 0.05, 0.22, hatMat, 0, 0.01, -0.32, 0.08, 0, 0);
    } else if (hat === "kufiya") {
        addBox(THREE, headMount, 0.70, 0.62, 0.70, clothMat, 0, -0.08, 0.08);
        const agal = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 12), dark);
        agal.rotation.x = Math.PI / 2;
        agal.position.set(0, 0.20, 0);
        headMount.add(agal);
    } else {
        addCyl(THREE, headMount, 0.48, 0.52, 0.05, 12, hatMat, 0, 0.02, 0);
        addCyl(THREE, headMount, 0.28, 0.33, 0.26, 10, hatMat, 0, 0.16, 0);
        addBox(THREE, headMount, 0.05, 0.24, 0.07, mat(THREE, "#EAE4D6", 0.8), 0.26, 0.24, -0.04, 0, 0, -0.32);
    }
}

function buildHandcart(THREE, spec) {
    const root = new THREE.Group();
    const cart = new THREE.Group();
    root.add(cart);
    const wood = mat(THREE, "#8A6640", 0.90);
    const iron = mat(THREE, "#3E444C", 0.52, 0.66);
    const rag1 = mat(THREE, "#9A8460", 0.92);
    const rag2 = mat(THREE, "#5A6C7C", 0.92);
    const scrap = mat(THREE, "#6E747A", 0.48, 0.68);
    const jar = mat(THREE, "#B86642", 0.84);
    const wheels = [];

    for (const sx of [-0.66, 0.66]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 6, 12), iron);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(sx, 0.38, 0.10);
        cart.add(rim);
        addBox(THREE, cart, 0.05, 0.72, 0.05, wood, sx, 0.38, 0.10);
        addBox(THREE, cart, 0.05, 0.05, 0.72, wood, sx, 0.38, 0.10);
        wheels.push(rim);
        // Push handles
        addBox(THREE, cart, 0.07, 0.07, 1.35, wood, sx * 0.74, 0.66, -1.02);
    }
    addBox(THREE, cart, 1.18, 0.12, 1.56, wood, 0, 0.46, 0.10);
    for (const sx of [-0.56, 0.56]) {
        addBox(THREE, cart, 0.07, 0.38, 1.54, wood, sx, 0.68, 0.10);
    }
    addBox(THREE, cart, 1.18, 0.36, 0.07, wood, 0, 0.67, 0.86);

    if (spec.load === "half" || spec.load === "full") {
        addBox(THREE, cart, 0.54, 0.32, 0.64, rag1, -0.22, 0.68, 0.02, 0, 0.12, 0);
        addCyl(THREE, cart, 0.12, 0.15, 0.34, 8, jar, 0.28, 0.68, 0.42);
    }
    if (spec.load === "full") {
        addBox(THREE, cart, 0.62, 0.36, 0.72, rag2, 0.18, 0.86, 0.18, 0, -0.18, 0);
        addBox(THREE, cart, 0.46, 0.24, 0.52, scrap, -0.18, 0.96, 0.22, 0.15, 0.22, 0);
        addCyl(THREE, cart, 0.11, 0.14, 0.32, 8, rag1, -0.24, 0.92, -0.34, 0, 0, 0.45);
    }

    return {
        root,
        applyPose: (anim = "parked", frameIdx = 0, totalFrames = 4) => {
            const p = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            cart.position.set(0, anim === "push" ? Math.abs(Math.sin(p * 2)) * 0.04 : 0, 0);
            cart.rotation.set(anim === "work" ? 0.12 * Math.sin(p) : 0, 0, 0);
            for (const w of wheels) w.rotation.x = anim === "push" ? -p : 0;
        }
    };
}

export function buildGatherPerson(THREE, materials, spec) {
    if (spec.role === "rag-handcart") return buildHandcart(THREE, spec);

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.coat,
        vestColor: spec.coat,
        helmetColor: spec.accent,
        bootsColor: "#2C2722",
        skinColor: spec.skin,
        accentColor: spec.accent,
        bulkScale: 0.94,
        seed: spec.seed
    });

    // Strip any military gear/team mesh
    rig.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.visible = false;
            delete obj.userData.team;
        }
        if (obj.isMesh && obj.geometry?.parameters?.width === 0.44 && obj.position.z < -0.2) {
            obj.visible = false;
        }
    });
    if (rig.backpackMount) rig.backpackMount.clear();
    addHat(THREE, rig.helmetMount, spec.hat, spec.coat, spec.accent, spec.role === "miner");

    const wood = mat(THREE, "#7C5838", 0.88);
    const iron = mat(THREE, "#3E444C", 0.46, 0.72);
    const brickMat = mat(THREE, "#9E4C3C", 0.88);
    const netMat = mat(THREE, "#B8A682", 0.92);
    const leafMat = mat(THREE, "#4D7B38", 0.88);
    const fruitMat = mat(THREE, "#C84E32", 0.82);
    const cream = mat(THREE, "#EAE2CC", 0.86);
    const paleBlue = mat(THREE, "#7CC4E8", 0.80);
    const rHand = rig.rightArm.elbow;
    const lHand = rig.leftArm.elbow;

    const extras = { sapling: null, yoke: null, barrow: null, stretcher: null, familyGroup: null };
    const origMats = [];

    if (spec.role === "woodcutter") {
        addCyl(THREE, rHand, 0.04, 0.04, 1.05, 6, wood, 0, -0.02, -0.45, Math.PI / 2, 0, 0);
        addBox(THREE, rHand, 0.08, 0.24, 0.28, iron, 0, -0.02, -0.92);
        const sap = new THREE.Group();
        addCyl(THREE, sap, 0.03, 0.04, 0.55, 5, wood, 0, 0.10, -0.35);
        addBox(THREE, sap, 0.26, 0.28, 0.26, leafMat, 0, 0.42, -0.35);
        lHand.add(sap);
        extras.sapling = sap;
    } else if (spec.role === "quarryman") {
        addCyl(THREE, rHand, 0.04, 0.04, 1.02, 6, wood, 0, -0.04, -0.44, Math.PI / 2, 0, 0);
        addBox(THREE, rHand, 0.48, 0.07, 0.09, iron, 0, -0.04, -0.90);
        const barrow = new THREE.Group();
        addBox(THREE, barrow, 0.52, 0.26, 0.58, iron, 0, 0.34, -0.95);
        addCyl(THREE, barrow, 0.16, 0.16, 0.08, 8, iron, 0, 0.16, -1.28, 0, 0, Math.PI / 2);
        rig.root.add(barrow);
        extras.barrow = barrow;
    } else if (spec.role === "miner") {
        addCyl(THREE, rHand, 0.035, 0.035, 1.05, 6, wood, 0, 0.06, -0.38, 0.4, 0, 0);
        addBox(THREE, rHand, 0.26, 0.28, 0.05, iron, 0, -0.40, -0.58, 0.4, 0, 0);
        // Save mats for coal-dusted `sooty` look
        rig.root.traverse((o) => { if (o.isMesh) origMats.push([o, o.material]); });
    } else if (spec.role === "pit-rescue") {
        // Coiled rope on left shoulder + rescue stretcher with pale blue blanket (ZERO red cross/crescent)
        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 12), netMat);
        rope.position.set(0.32, 0.15, 0);
        rig.torso.add(rope);
        const stretcher = new THREE.Group();
        addBox(THREE, stretcher, 0.68, 0.08, 1.68, wood, 0, 0.66, -0.82);
        addBox(THREE, stretcher, 0.54, 0.10, 1.32, cream, 0, 0.72, -0.82);
        addBox(THREE, stretcher, 0.56, 0.08, 0.90, paleBlue, 0, 0.78, -0.86);
        rig.root.add(stretcher);
        extras.stretcher = stretcher;
    } else if (spec.role === "road-crew") {
        addCyl(THREE, rHand, 0.035, 0.035, 1.12, 6, wood, 0, 0.05, -0.42, 0.42, 0, 0);
        addBox(THREE, rHand, 0.34, 0.08, 0.08, iron, 0, -0.42, -0.66);
    } else if (spec.role === "brick-passer") {
        addBox(THREE, rHand, 0.24, 0.12, 0.12, brickMat, 0, -0.02, -0.34);
        addBox(THREE, lHand, 0.24, 0.12, 0.12, brickMat, 0, -0.02, -0.34);
    } else if (spec.role === "fisher") {
        addBox(THREE, rHand, 0.52, 0.08, 0.68, netMat, 0, -0.06, -0.52);
    } else if (spec.role === "gardener") {
        addCyl(THREE, rHand, 0.035, 0.035, 1.15, 6, wood, 0, 0.05, -0.44, 0.4, 0, 0);
        addBox(THREE, rHand, 0.22, 0.05, 0.12, iron, 0, -0.44, -0.68);
        const yoke = new THREE.Group();
        addBox(THREE, yoke, 1.56, 0.07, 0.07, wood, 0, 0.42, 0.05);
        for (const bx of [-0.70, 0.70]) {
            addCyl(THREE, yoke, 0.14, 0.12, 0.26, 8, iron, bx, 0.08, 0.05);
        }
        rig.torso.add(yoke);
        extras.yoke = yoke;
        addBox(THREE, lHand, 0.26, 0.20, 0.22, fruitMat, 0, -0.10, -0.28);
    } else if (spec.role === "family") {
        // Adult carrying leather suitcase + second figure with cloth bundle
        addBox(THREE, rHand, 0.22, 0.48, 0.62, mat(THREE, "#7A4E34", 0.80), 0.14, -0.30, -0.06);
        const bundle = new THREE.Group();
        addBox(THREE, bundle, 0.42, 0.54, 0.42, mat(THREE, "#5C6E7C", 0.88), -0.78, 0.48, 0.10);
        addCyl(THREE, bundle, 0.20, 0.20, 0.26, 8, mat(THREE, spec.skin, 0.86), -0.78, 0.90, 0.10);
        addBox(THREE, bundle, 0.30, 0.22, 0.26, cream, -0.58, 0.56, -0.22);
        rig.root.add(bundle);
        extras.familyGroup = bundle;
    }

    const sootyMat = mat(THREE, "#343230", 0.96, 0.04);

    return {
        root: rig.root,
        applyPose: (anim, frameIdx = 0, totalFrames = 4) => {
            resetRigPose(rig);
            const p = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            const s = Math.sin(p);
            if (extras.sapling) extras.sapling.visible = anim === "plant";
            if (extras.barrow) extras.barrow.visible = anim === "barrow";
            if (extras.yoke) extras.yoke.visible = anim === "yoke";
            if (spec.role === "miner" && origMats.length) {
                for (const [m, orig] of origMats) m.material = anim === "sooty" ? sootyMat : orig;
            }

            if (anim === "walk" || anim === "barrow" || anim === "cart" || anim === "yoke") {
                applyWalkPose(rig, frameIdx, totalFrames);
                rig.torso.rotation.x = anim === "barrow" ? 0.18 : 0.06;
            } else if (anim === "stand" || anim === "wait" || anim === "sooty") {
                applyBreath(rig, frameIdx / Math.max(1, totalFrames));
                rig.rightArm.shoulder.rotation.x = -0.24;
            } else if (anim === "wave") {
                applyBreath(rig, frameIdx / Math.max(1, totalFrames));
                rig.rightArm.shoulder.rotation.z = 2.0 + s * 0.35;
                rig.rightArm.shoulder.rotation.x = -0.45;
            } else if (anim === "wash") {
                rig.torso.rotation.x = 0.28;
                rig.leftArm.shoulder.rotation.x = -0.95 + s * 0.25;
                rig.rightArm.shoulder.rotation.x = -0.95 - s * 0.25;
            } else {
                // work / plant / rake / chip / cast / mend / hoe / fruit
                rig.torso.rotation.x = 0.20 + Math.abs(s) * 0.14;
                rig.rightArm.shoulder.rotation.x = -0.88 - s * 0.50;
                rig.leftArm.shoulder.rotation.x = -0.58 + s * 0.28;
                rig.rightArm.elbow.rotation.x = -0.55;
            }
        }
    };
}
