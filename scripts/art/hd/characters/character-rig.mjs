/**
 * GV31 — Bespoke 3D HD PBR rigs for all 36 First War on-map campaign characters
 * (31 unique characters + 4 Child ages + 3 Senn titles), built directly on GV30 /
 * `/hd/infantry-rig.mjs`.
 *
 * Strictly zero red-cross/crescent emblems (pale-blue armband & lamp only),
 * zero team-colour masks (`team: false`), fixed HD sun angle, and zero
 * horizontal mirroring.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function mat(THREE, color, roughness = 0.86, metalness = 0.06, emissive = null, emissiveIntensity = 0) {
    const opts = { color, roughness, metalness };
    if (emissive !== null) {
        opts.emissive = new THREE.Color(emissive);
        opts.emissiveIntensity = emissiveIntensity;
    }
    return new THREE.MeshStandardMaterial(opts);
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

function addHeadwear(THREE, mount, hat, lowerColor, coatColor) {
    mount.clear();
    const hairDark = mat(THREE, "#33261E", 0.92);
    const hatMat = mat(THREE, lowerColor, 0.86);
    const coatMat = mat(THREE, coatColor, 0.88);
    const dark = mat(THREE, "#222428", 0.82, 0.14);
    const unBlue = mat(THREE, "#7EB8E2", 0.62, 0.08);
    const brass = mat(THREE, "#CFA248", 0.36, 0.72);
    const ivory = mat(THREE, "#F0ECE2", 0.84);

    if (hat === "bare-hair") {
        addBox(THREE, mount, 0.64, 0.24, 0.64, hairDark, 0, 0.09, 0.04);
    } else if (hat === "pinned-hair") {
        addBox(THREE, mount, 0.64, 0.24, 0.62, mat(THREE, "#6D5438", 0.9), 0, 0.09, 0.04);
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), mat(THREE, "#6D5438", 0.9));
        bun.position.set(0, -0.04, 0.36);
        mount.add(bun);
    } else if (hat === "un-helmet") {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), unBlue);
        dome.position.set(0, 0.06, 0);
        mount.add(dome);
        addCyl(THREE, mount, 0.44, 0.46, 0.05, 12, unBlue, 0, 0.02, 0);
        addBox(THREE, mount, 0.14, 0.12, 0.04, ivory, 0, 0.18, -0.35);
    } else if (hat === "un-beret") {
        addCyl(THREE, mount, 0.39, 0.34, 0.15, 12, unBlue, 0.08, 0.14, 0, 0, 0, -0.18);
        addCyl(THREE, mount, 0.33, 0.34, 0.07, 12, dark, 0, 0.06, 0);
    } else if (hat === "nurse-veil") {
        addBox(THREE, mount, 0.72, 0.56, 0.64, ivory, 0, -0.04, 0.12);
        addBox(THREE, mount, 0.58, 0.10, 0.18, unBlue, 0, 0.20, -0.18);
    } else if (hat === "aviator-cap") {
        addBox(THREE, mount, 0.66, 0.32, 0.66, mat(THREE, "#4A3628", 0.78), 0, 0.08, 0.02);
        for (const sx of [-0.17, 0.17]) {
            addCyl(THREE, mount, 0.12, 0.12, 0.10, 8, mat(THREE, "#7BB4D4", 0.22, 0.4), sx, 0.12, -0.34, Math.PI / 2, 0, 0);
        }
    } else if (hat === "homburg" || hat === "fedora") {
        const col = hat === "homburg" ? dark : hatMat;
        addCyl(THREE, mount, 0.50, 0.53, 0.05, 12, col, 0, 0.02, 0);
        addCyl(THREE, mount, 0.29, 0.33, 0.28, 10, col, 0, 0.17, 0);
        addCyl(THREE, mount, 0.34, 0.34, 0.06, 10, mat(THREE, "#181A1E", 0.8), 0, 0.07, 0);
    } else if (hat === "kufiya-goggles") {
        addBox(THREE, mount, 0.72, 0.58, 0.70, mat(THREE, "#DFD6C2", 0.9), 0, -0.04, 0.06);
        const agal = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 12), dark);
        agal.rotation.x = Math.PI / 2;
        agal.position.set(0, 0.18, 0);
        mount.add(agal);
        for (const sx of [-0.16, 0.16]) {
            addCyl(THREE, mount, 0.11, 0.11, 0.09, 8, brass, sx, 0.10, -0.35, Math.PI / 2, 0, 0);
        }
    } else if (hat === "cleric-cap") {
        addCyl(THREE, mount, 0.31, 0.33, 0.36, 10, dark, 0, 0.19, 0);
    } else if (hat === "turban") {
        addCyl(THREE, mount, 0.39, 0.37, 0.30, 12, ivory, 0, 0.15, 0);
    } else if (hat === "knit-cap") {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), hatMat);
        dome.position.set(0, 0.08, 0);
        mount.add(dome);
        addCyl(THREE, mount, 0.36, 0.36, 0.11, 10, hatMat, 0, 0.04, 0);
    } else if (hat === "headscarf" || hat === "bright-headscarf") {
        const col = hat === "bright-headscarf" ? mat(THREE, "#B84C3C", 0.85) : coatMat;
        addBox(THREE, mount, 0.72, 0.60, 0.70, col, 0, -0.06, 0.08);
    } else if (hat === "editor-visor") {
        addBox(THREE, mount, 0.62, 0.22, 0.62, hairDark, 0, 0.09, 0.04);
        addBox(THREE, mount, 0.56, 0.06, 0.28, mat(THREE, "#2C6B50", 0.35, 0.1), 0, 0.02, -0.36, 0.18, 0, 0);
    } else if (hat === "flatcap") {
        addBox(THREE, mount, 0.64, 0.16, 0.70, hatMat, 0, 0.09, 0.02);
        addBox(THREE, mount, 0.56, 0.05, 0.24, dark, 0, 0.01, -0.34, 0.08, 0, 0);
    } else if (hat === "sea-cap") {
        addCyl(THREE, mount, 0.37, 0.34, 0.20, 12, mat(THREE, "#26323E", 0.82), 0, 0.13, 0);
        addBox(THREE, mount, 0.52, 0.05, 0.26, dark, 0, 0.01, -0.34, 0.1, 0, 0);
        addBox(THREE, mount, 0.14, 0.10, 0.05, brass, 0, 0.14, -0.34);
    } else if (hat === "headphones") {
        addBox(THREE, mount, 0.62, 0.22, 0.62, hairDark, 0, 0.09, 0.04);
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 6, 12, Math.PI), dark);
        arc.position.set(0, 0.04, 0);
        mount.add(arc);
        for (const sx of [-0.36, 0.36]) {
            addCyl(THREE, mount, 0.14, 0.14, 0.10, 8, dark, sx, -0.10, 0, 0, 0, Math.PI / 2);
        }
    } else if (hat === "swiss-helmet") {
        // Distinctive deep-skirted alpine ivory M18/40 steel helmet (GEC)
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.41, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), ivory);
        dome.position.set(0, 0.05, 0.02);
        mount.add(dome);
        addCyl(THREE, mount, 0.44, 0.50, 0.14, 12, mat(THREE, "#C8C2B4", 0.72, 0.15), 0, -0.04, 0.03);
    }
}

function addSignatureProp(THREE, rig, spec) {
    const rHand = rig.rightArm.elbow;
    const lHand = rig.leftArm.elbow;
    const brass = mat(THREE, "#CFA248", 0.32, 0.78);
    const wood = mat(THREE, "#6E4D30", 0.85);
    const darkMetal = mat(THREE, "#2C3036", 0.48, 0.68);
    const paper = mat(THREE, "#EFEAE0", 0.90);
    const cyanGlow = mat(THREE, "#67E8F9", 0.25, 0.12, "#38BDF8", 0.65);
    const paleBlue = mat(THREE, "#7EB8E2", 0.45, 0.1, "#7EB8E2", 0.22);

    const prop = spec.prop;
    if (prop === "tea-glass") {
        // Hollis's Marsa Zarqa amber tea glass!
        addCyl(THREE, rHand, 0.10, 0.08, 0.24, 8, mat(THREE, "#D6822A", 0.25, 0.1, "#B86018", 0.22), 0.04, -0.26, -0.26);
        addCyl(THREE, rHand, 0.11, 0.09, 0.07, 8, mat(THREE, "#EAF4FC", 0.15, 0.1), 0.04, -0.14, -0.26);
    } else if (prop === "clipboard") {
        addBox(THREE, lHand, 0.32, 0.40, 0.06, wood, 0.05, -0.24, -0.26);
        addBox(THREE, lHand, 0.26, 0.32, 0.07, paper, 0.05, -0.24, -0.27);
        if (spec.medical) {
            addBox(THREE, lHand, 0.24, 0.08, 0.08, paleBlue, 0.05, -0.12, -0.28);
        }
    } else if (prop === "pale-blue-lamp") {
        addCyl(THREE, rHand, 0.12, 0.14, 0.32, 8, paleBlue, 0.04, -0.34, -0.22);
        addCyl(THREE, rHand, 0.16, 0.16, 0.07, 8, darkMetal, 0.04, -0.49, -0.22);
    } else if (prop === "compass") {
        // Spinning brass compass with cyan deflection dot!
        addCyl(THREE, rHand, 0.16, 0.16, 0.08, 10, brass, 0.04, -0.22, -0.28, 0.45, 0, 0);
        addCyl(THREE, rHand, 0.09, 0.09, 0.09, 8, cyanGlow, 0.04, -0.22, -0.29, 0.45, 0, 0);
    } else if (prop === "ledger" || prop === "prayer-book" || prop === "brochure" || prop === "paper-bundle") {
        const col = prop === "prayer-book" ? mat(THREE, "#4D3220", 0.85) : prop === "brochure" ? mat(THREE, "#D9E4EC", 0.85) : paper;
        addBox(THREE, lHand, 0.34, 0.28, 0.11, col, 0.04, -0.24, -0.26);
    } else if (prop === "marta-card") {
        // Marta K.'s thank-you lamp card (cream card + tiny yellow lamp)
        addBox(THREE, lHand, 0.34, 0.26, 0.05, mat(THREE, "#F4EEE0", 0.88), 0.04, -0.22, -0.28);
        addCyl(THREE, lHand, 0.06, 0.06, 0.06, 8, mat(THREE, "#E8B654", 0.4, 0.1, "#E8B654", 0.35), 0.04, -0.22, -0.30, Math.PI / 2, 0, 0);
    } else if (prop === "map-roll" || prop === "paper-roll") {
        addCyl(THREE, rHand, 0.07, 0.07, 0.62, 8, paper, 0.06, -0.26, -0.24, 0.4, 0, 0.4);
    } else if (prop === "trowel" || prop === "spanner") {
        addBox(THREE, rHand, 0.08, 0.56, 0.12, darkMetal, 0.04, -0.30, -0.24, 0.55, 0, 0);
    } else if (prop === "rifle-handset") {
        // Slung rifle across back + black field telephone handset at hand
        addBox(THREE, rig.torso, 0.12, 1.48, 0.12, wood, 0.18, 0.54, 0.44, 0.08, 0, -0.45);
        addBox(THREE, rig.torso, 0.07, 0.88, 0.07, darkMetal, 0.46, 0.82, 0.44, 0.08, 0, -0.45);
        addBox(THREE, rHand, 0.12, 0.32, 0.12, darkMetal, 0.02, -0.22, -0.24);
    } else if (prop === "smg") {
        addBox(THREE, rHand, 0.12, 0.18, 0.86, darkMetal, 0.02, -0.18, -0.42);
        addBox(THREE, rHand, 0.08, 0.34, 0.10, darkMetal, 0.02, -0.32, -0.38, 0.2, 0, 0);
    } else if (prop === "satchel") {
        addBox(THREE, rig.torso, 0.36, 0.44, 0.26, mat(THREE, "#7C5A38", 0.86), -0.50, 0.08, 0.12);
    } else if (prop === "kettle") {
        addCyl(THREE, rHand, 0.14, 0.18, 0.28, 10, brass, 0.06, -0.34, -0.20);
        addCyl(THREE, rHand, 0.04, 0.05, 0.24, 6, brass, 0.06, -0.26, -0.36, 0.9, 0, 0);
    } else if (prop === "telephoto-camera") {
        addBox(THREE, rig.torso, 0.34, 0.22, 0.22, darkMetal, 0, 0.52, -0.46);
        addCyl(THREE, rig.torso, 0.09, 0.10, 0.48, 8, darkMetal, 0, 0.52, -0.70, Math.PI / 2, 0, 0);
    } else if (prop === "binoculars") {
        for (const sx of [-0.11, 0.11]) {
            addCyl(THREE, rig.torso, 0.08, 0.10, 0.30, 8, darkMetal, sx, 0.52, -0.46, Math.PI / 2, 0, 0);
        }
    } else if (prop === "radio-box") {
        addBox(THREE, rig.torso, 0.46, 0.38, 0.28, mat(THREE, "#2B2D30", 0.65, 0.3), 0, 0.38, -0.48);
        addBox(THREE, rig.torso, 0.16, 0.08, 0.05, mat(THREE, "#E89D24", 0.3, 0.1, "#E89D24", 0.4), 0.08, 0.46, -0.63);
    } else if (prop === "sample-tray") {
        addBox(THREE, lHand, 0.46, 0.08, 0.36, mat(THREE, "#5A626A", 0.45, 0.72), 0.06, -0.22, -0.32);
        addCyl(THREE, lHand, 0.08, 0.05, 0.22, 6, cyanGlow, 0.06, -0.10, -0.32);
    } else if (prop === "powder-tin") {
        addCyl(THREE, rHand, 0.14, 0.14, 0.26, 10, mat(THREE, "#B8B2A4", 0.48, 0.6), 0.04, -0.28, -0.24);
        addCyl(THREE, rHand, 0.145, 0.145, 0.08, 10, cyanGlow, 0.04, -0.28, -0.24);
    } else if (prop === "briefcase") {
        addBox(THREE, rHand, 0.18, 0.44, 0.56, mat(THREE, "#3E2C20", 0.68, 0.15), 0.14, -0.54, 0);
    } else if (prop === "calipers") {
        addBox(THREE, rHand, 0.06, 0.46, 0.16, brass, 0.04, -0.26, -0.26, 0.35, 0, 0);
    } else if (prop === "rope-coil") {
        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.06, 6, 12), mat(THREE, "#B49464", 0.92));
        rope.position.set(0.12, -0.34, -0.14);
        rHand.add(rope);
    } else if (prop === "keys") {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 10), brass);
        ring.position.set(0.06, -0.30, -0.22);
        rHand.add(ring);
    } else if (prop === "candle") {
        addCyl(THREE, rHand, 0.06, 0.07, 0.32, 8, mat(THREE, "#F4EEE0", 0.8), 0.04, -0.18, -0.28);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mat(THREE, "#FFD166", 0.2, 0, "#FFA62B", 0.9));
        flame.position.set(0.04, 0.02, -0.28);
        flame.scale.set(0.75, 1.4, 0.75);
        rHand.add(flame);
    } else if (prop === "blue-sleeve") {
        // Umm Salma's glass-ringing blue sleeve accent
        addCyl(THREE, rig.rightArm.shoulder, 0.23, 0.25, 0.24, 10, cyanGlow, 0, -0.52, 0);
    }
}

export function buildCharacterRig(THREE, materials, spec) {
    const buildWidth = spec.build === "slight" ? 0.86 : spec.build === "broad-or-stooped" ? 1.07 : 0.95;
    const isOversized = spec.garment === "oversized-labcoat";
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.coat,
        vestColor: spec.garment === "overalls" ? spec.lower : spec.coat,
        helmetColor: spec.lower,
        bootsColor: "#2C2722",
        skinColor: spec.skin,
        accentColor: spec.lower,
        bulkScale: isOversized ? 1.08 : buildWidth,
        seed: spec.seed
    });

    // Strip all military shoulder team-colour pads, default visor, and backpack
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

    // Long coat / robe / oversized lab coat silhouettes
    if (spec.garment === "greatcoat" || spec.garment === "robe" || spec.garment === "dress" || isOversized) {
        const len = spec.garment === "robe" ? 1.24 : isOversized ? 1.04 : 0.92;
        const skirt = new THREE.Mesh(
            new THREE.CylinderGeometry(isOversized ? 0.54 : 0.46, isOversized ? 0.68 : 0.60, len, 10),
            mat(THREE, spec.coat, 0.88)
        );
        skirt.position.set(0, spec.garment === "robe" ? -0.48 : -0.34, 0);
        rig.hips.add(skirt);
    }

    // Singed right sleeve for The Young Chemist (canon Panel 1.2 & 5.4!)
    if (spec.singedSleeve) {
        addCyl(THREE, rig.rightArm.shoulder, 0.25, 0.27, 0.44, 10, mat(THREE, "#3E2B1C", 0.95), 0, -0.36, 0);
        addCyl(THREE, rig.rightArm.elbow, 0.23, 0.24, 0.30, 10, mat(THREE, "#5A3D24", 0.95), 0, -0.14, 0);
    }

    // Pale-blue medical armband (Lindqvist & Moreau — ZERO red cross!)
    if (spec.medical && spec.armband) {
        addCyl(THREE, rig.leftArm.shoulder, 0.22, 0.22, 0.22, 10, mat(THREE, spec.armband, 0.65, 0.05), 0, -0.22, 0);
        addCyl(THREE, rig.leftArm.shoulder, 0.23, 0.23, 0.05, 10, mat(THREE, "#EFF6FC", 0.72), 0, -0.22, 0);
    }

    addHeadwear(THREE, rig.helmetMount, spec.hat, spec.lower, spec.coat);
    addSignatureProp(THREE, rig, spec);

    rig.root.scale.setScalar(spec.scale || 1.0);
    const stoop = spec.build === "broad-or-stooped" && !spec.ageStage ? 0.07 : 0;

    return {
        root: rig.root,
        applyPose(anim, frameIdx = 0, totalFrames = 4) {
            resetRigPose(rig);
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            const s = Math.sin(phase);
            if (anim === "walk") {
                applyWalkPose(rig, frameIdx, totalFrames);
                rig.torso.rotation.x = 0.05 + stoop;
                return;
            }
            if (anim === "action") {
                applyBreath(rig, frameIdx / Math.max(1, totalFrames));
                rig.torso.rotation.x = stoop + 0.06;
                rig.torso.rotation.y = s * 0.14;
                rig.rightArm.shoulder.rotation.x = -1.05 - Math.abs(s) * 0.25;
                rig.rightArm.elbow.rotation.x = -0.85;
                rig.leftArm.shoulder.rotation.x = -0.68 + s * 0.18;
                rig.leftArm.elbow.rotation.x = -0.58;
                rig.headGroup.rotation.x = 0.10;
                return;
            }
            // idle
            applyBreath(rig, frameIdx / Math.max(1, totalFrames));
            rig.torso.rotation.x = stoop;
            rig.rightArm.shoulder.rotation.x = -0.32;
            rig.leftArm.shoulder.rotation.x = -0.24;
        }
    };
}
