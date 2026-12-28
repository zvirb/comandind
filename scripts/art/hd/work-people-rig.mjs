/**
 * GV45 — Procedural 1950s people-at-work Three.js rigs.
 *
 * Built directly on `/hd/infantry-rig.mjs` at `ppm = 8.8` matching TW07
 * (`townspeople-rig.mjs`) in scale, lighting, and camera angle.
 * Strictly 1947–1956 look, zero team colour (`team: false`), zero weapons,
 * zero red cross/crescent, zero real airlines/badges/makers.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function mat(THREE, color, roughness = 0.86, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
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

function addWorkHat(THREE, headMount, hat, coat, accent) {
    headMount.clear();
    const dark = mat(THREE, "#26282C", 0.88);
    const crownMat = mat(THREE, coat, 0.85);
    const accMat = mat(THREE, accent, 0.82);

    if (hat === "none") {
        addBox(THREE, headMount, 0.62, 0.22, 0.64, mat(THREE, "#3E2E22", 0.92), 0, 0.08, 0.04);
    } else if (hat === "peaked-cap" || hat === "white-top-cap" || hat === "driver-cap" || hat === "ear-muff-cap") {
        const topCol = hat === "white-top-cap" ? mat(THREE, "#ECEAE2", 0.82) : crownMat;
        addCyl(THREE, headMount, 0.39, 0.34, 0.22, 12, topCol, 0, 0.14, 0);
        addBox(THREE, headMount, 0.56, 0.05, 0.28, dark, 0, 0.02, -0.34, 0.10, 0, 0);
        addCyl(THREE, headMount, 0.35, 0.35, 0.06, 12, accMat, 0, 0.06, 0);
        if (hat === "ear-muff-cap") {
            addBox(THREE, headMount, 0.14, 0.24, 0.24, dark, -0.38, -0.04, 0);
            addBox(THREE, headMount, 0.14, 0.24, 0.24, dark, 0.38, -0.04, 0);
        }
    } else if (hat === "desert-kepi") {
        addCyl(THREE, headMount, 0.32, 0.34, 0.28, 10, crownMat, 0, 0.14, 0);
        addBox(THREE, headMount, 0.54, 0.05, 0.26, dark, 0, 0.02, -0.32, 0.1, 0, 0);
        addBox(THREE, headMount, 0.66, 0.36, 0.08, crownMat, 0, -0.06, 0.34);
    } else if (hat === "alpine-cap") {
        addCyl(THREE, headMount, 0.34, 0.36, 0.24, 10, crownMat, 0, 0.14, 0);
        addBox(THREE, headMount, 0.54, 0.05, 0.24, dark, 0, 0.02, -0.30);
        addBox(THREE, headMount, 0.14, 0.06, 0.06, accMat, 0, 0.18, -0.34);
    } else if (hat === "ushanka" || hat === "ushanka-badge") {
        addBox(THREE, headMount, 0.68, 0.32, 0.68, mat(THREE, "#4B433B", 0.94), 0, 0.14, 0);
        addBox(THREE, headMount, 0.14, 0.30, 0.30, mat(THREE, "#5A5046", 0.94), -0.36, -0.02, 0.04);
        addBox(THREE, headMount, 0.14, 0.30, 0.30, mat(THREE, "#5A5046", 0.94), 0.36, -0.02, 0.04);
        if (hat === "ushanka-badge") {
            addBox(THREE, headMount, 0.14, 0.12, 0.06, accMat, 0, 0.18, -0.36);
        }
    } else if (hat === "fedora") {
        addCyl(THREE, headMount, 0.48, 0.52, 0.05, 12, accMat, 0, 0.02, 0);
        addCyl(THREE, headMount, 0.28, 0.34, 0.26, 10, accMat, 0, 0.16, 0);
    } else if (hat === "flatcap") {
        addBox(THREE, headMount, 0.64, 0.16, 0.68, crownMat, 0, 0.08, 0.02);
        addBox(THREE, headMount, 0.54, 0.05, 0.22, dark, 0, 0.01, -0.32, 0.08, 0, 0);
    } else if (hat === "pillbox-cap") {
        addCyl(THREE, headMount, 0.32, 0.34, 0.18, 12, crownMat, 0, 0.14, 0);
        addBox(THREE, headMount, 0.16, 0.08, 0.05, accMat, 0, 0.14, -0.34);
    } else if (hat === "sailor-cap") {
        addCyl(THREE, headMount, 0.36, 0.30, 0.18, 12, mat(THREE, "#F0ECE2", 0.84), 0, 0.12, 0);
        addBox(THREE, headMount, 0.30, 0.06, 0.05, accMat, 0, 0.06, -0.32);
    } else if (hat === "souwester") {
        addCyl(THREE, headMount, 0.28, 0.56, 0.22, 12, mat(THREE, "#C8A43C", 0.72), 0, 0.08, 0.06);
    } else if (hat === "top-hat") {
        addCyl(THREE, headMount, 0.44, 0.46, 0.05, 12, dark, 0, 0.02, 0);
        addCyl(THREE, headMount, 0.28, 0.26, 0.46, 10, dark, 0, 0.26, 0);
    } else if (hat === "judge-wig") {
        addBox(THREE, headMount, 0.76, 0.52, 0.70, mat(THREE, "#E6E2D8", 0.90), 0, 0.0, 0.08);
    }
}

function addProp(THREE, rig, spec) {
    const p = spec.prop;
    const iron = mat(THREE, "#3E444C", 0.45, 0.72);
    const wood = mat(THREE, "#7C5838", 0.88);
    const cream = mat(THREE, "#ECE8DC", 0.84);
    const brass = mat(THREE, "#C8A43C", 0.30, 0.80);
    const rHand = rig.rightArm.elbow;
    const lHand = rig.leftArm.elbow;

    if (p === "notebook" || p === "clipboard" || p === "brief-paper") {
        addBox(THREE, rHand, 0.28, 0.36, 0.05, p === "clipboard" ? wood : cream, 0, -0.10, -0.38, -0.3, 0, 0);
    } else if (p === "whistle") {
        addCyl(THREE, rHand, 0.07, 0.07, 0.16, 8, brass, 0, -0.02, -0.32, Math.PI / 2, 0, 0);
    } else if (p === "baton-wood") {
        addCyl(THREE, rHand, 0.05, 0.04, 0.62, 6, wood, 0, -0.05, -0.45, Math.PI / 2, 0, 0);
    } else if (p === "traffic-sleeves") {
        addBox(THREE, rHand, 0.24, 0.24, 0.40, cream, 0, 0, -0.18);
        addBox(THREE, lHand, 0.24, 0.24, 0.40, cream, 0, 0, -0.18);
    } else if (p === "flight-bag" || p === "suitcase") {
        addBox(THREE, rHand, 0.24, 0.56, 0.74, mat(THREE, p === "flight-bag" ? "#2E3440" : "#7A4E34", 0.78), 0.16, -0.36, -0.06);
    } else if (p === "tray") {
        addCyl(THREE, rHand, 0.38, 0.36, 0.05, 12, mat(THREE, "#C8CCD0", 0.26, 0.82), 0, -0.04, -0.42);
        addCyl(THREE, rHand, 0.08, 0.07, 0.18, 8, mat(THREE, "#F4F0E8", 0.7), 0, 0.08, -0.42);
    } else if (p === "wrench") {
        addBox(THREE, rHand, 0.08, 0.06, 0.62, iron, 0, -0.05, -0.46);
        addBox(THREE, rHand, 0.18, 0.06, 0.14, iron, 0, -0.05, -0.78);
    } else if (p === "marshall-bats") {
        addBox(THREE, rHand, 0.24, 0.06, 0.56, mat(THREE, "#D96A28", 0.65), 0, -0.02, -0.46);
        addBox(THREE, lHand, 0.24, 0.06, 0.56, mat(THREE, "#D96A28", 0.65), 0, -0.02, -0.46);
    } else if (p === "oil-can") {
        addCyl(THREE, rHand, 0.12, 0.14, 0.24, 8, brass, 0, -0.14, -0.32);
        addCyl(THREE, rHand, 0.02, 0.04, 0.42, 6, brass, 0, -0.04, -0.52, Math.PI / 2 - 0.3, 0, 0);
    } else if (p === "lantern") {
        addCyl(THREE, rHand, 0.13, 0.13, 0.28, 8, mat(THREE, "#F4C252", 0.35, 0, 0xffaa33, 0.9), 0, -0.22, -0.34);
        addCyl(THREE, rHand, 0.15, 0.15, 0.06, 8, iron, 0, -0.07, -0.34);
    } else if (p === "rope-coil") {
        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 6, 12), mat(THREE, "#B8A072", 0.92));
        rope.position.set(0.14, -0.20, -0.18);
        rHand.add(rope);
    } else if (p === "tin-bin") {
        addCyl(THREE, rHand, 0.28, 0.24, 0.56, 10, mat(THREE, "#8A9096", 0.45, 0.65), 0.18, -0.24, -0.26);
    } else if (p === "shovel") {
        addCyl(THREE, rHand, 0.04, 0.04, 1.35, 6, wood, 0, 0.10, -0.38, 0.4, 0, 0);
        addBox(THREE, rHand, 0.28, 0.30, 0.05, iron, 0, -0.52, -0.62, 0.4, 0, 0);
    } else if (p === "flue-brush") {
        addCyl(THREE, rHand, 0.035, 0.035, 1.25, 6, wood, 0, 0.16, -0.34, 0.25, 0, 0);
        const brush = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat(THREE, "#1A1B1E", 0.96));
        brush.position.set(0, 0.72, -0.52);
        rHand.add(brush);
    } else if (p === "cleaver") {
        addBox(THREE, rHand, 0.06, 0.24, 0.44, mat(THREE, "#C8CCD0", 0.28, 0.85), 0, -0.04, -0.44);
    } else if (p === "scissors") {
        addBox(THREE, rHand, 0.12, 0.04, 0.42, mat(THREE, "#C8CCD0", 0.24, 0.88), 0, -0.02, -0.42);
    } else if (p === "hammer") {
        addCyl(THREE, rHand, 0.04, 0.04, 0.56, 6, wood, 0, -0.04, -0.40, Math.PI / 2, 0, 0);
        addBox(THREE, rHand, 0.26, 0.14, 0.14, iron, 0, -0.04, -0.68);
    } else if (p === "book") {
        addBox(THREE, rHand, 0.30, 0.36, 0.10, mat(THREE, "#7A3430", 0.86), 0, -0.06, -0.36, -0.25, 0, 0);
    } else if (p === "glass-flask") {
        addCyl(THREE, rHand, 0.06, 0.15, 0.28, 8, mat(THREE, "#8CCBE8", 0.22, 0.15), 0, -0.04, -0.36);
    } else if (p === "news-camera") {
        addBox(THREE, rHand, 0.34, 0.32, 0.48, iron, -0.10, 0.14, -0.44);
        addCyl(THREE, rHand, 0.09, 0.09, 0.18, 8, mat(THREE, "#222428", 0.3, 0.7), -0.10, 0.14, -0.72, Math.PI / 2, 0, 0);
    } else if (p === "feed-bucket") {
        addCyl(THREE, rHand, 0.22, 0.17, 0.34, 10, mat(THREE, "#8A9096", 0.45, 0.65), 0.14, -0.28, -0.16);
    } else if (p === "lifebuoy") {
        const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 7, 14), mat(THREE, "#D96A28", 0.78));
        buoy.position.set(0.26, -0.12, -0.12);
        rHand.add(buoy);
    }
}

export function buildWorkPerson(THREE, materials, spec) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.coat,
        vestColor: spec.role === "butcher" || spec.role === "barber" || spec.role === "lab-assistant" ? "#ECEAE2" : spec.coat,
        helmetColor: spec.accent,
        bootsColor: "#2E2924",
        skinColor: spec.skin,
        accentColor: spec.accent,
        bulkScale: 0.94,
        seed: spec.seed
    });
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
    addWorkHat(THREE, rig.helmetMount, spec.hat, spec.coat, spec.accent);

    if (spec.role === "cabin-crew" || spec.role === "judge") {
        const skirt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.62, spec.role === "judge" ? 1.15 : 0.86, 10),
            mat(THREE, spec.coat, 0.88)
        );
        skirt.position.set(0, spec.role === "judge" ? -0.45 : -0.34, 0);
        rig.hips.add(skirt);
    }

    addProp(THREE, rig, spec);

    return {
        root: rig.root,
        applyPose: (anim, frameIdx = 0, totalFrames = 4) => {
            resetRigPose(rig);
            const p = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            const s = Math.sin(p);

            if (anim === "walk") {
                applyWalkPose(rig, frameIdx, totalFrames);
                rig.torso.rotation.x = 0.06;
            } else if (anim === "stand") {
                applyBreath(rig, frameIdx / Math.max(1, totalFrames));
                rig.rightArm.shoulder.rotation.x = -0.32;
            } else if (anim === "sit") {
                rig.hips.position.y = 0.86;
                rig.torso.rotation.x = 0.08;
                rig.leftLeg.hip.rotation.x = -1.32;
                rig.leftLeg.knee.rotation.x = 1.32;
                rig.rightLeg.hip.rotation.x = -1.32;
                rig.rightLeg.knee.rotation.x = 1.32;
                rig.leftArm.shoulder.rotation.x = -0.42;
                rig.rightArm.shoulder.rotation.x = -0.42;
            } else if (anim === "work") {
                if (spec.role === "marshaller" || spec.role === "traffic") {
                    rig.leftArm.shoulder.rotation.z = -1.6 + s * 0.55;
                    rig.rightArm.shoulder.rotation.z = 1.6 - s * 0.55;
                    rig.leftArm.shoulder.rotation.x = -0.6;
                    rig.rightArm.shoulder.rotation.x = -0.6;
                } else if (spec.role === "camera-crew") {
                    rig.rightArm.shoulder.rotation.x = -1.1;
                    rig.leftArm.shoulder.rotation.x = -0.85;
                    rig.torso.rotation.y = s * 0.22;
                } else if (spec.role === "road-worker" || spec.role === "sweep" || spec.role === "smith" || spec.role === "butcher") {
                    rig.torso.rotation.x = 0.22 + Math.abs(s) * 0.14;
                    rig.rightArm.shoulder.rotation.x = -0.95 - s * 0.52;
                    rig.rightArm.elbow.rotation.x = -0.65;
                } else if (spec.role === "cabin-crew" || spec.role === "waiter") {
                    rig.rightArm.shoulder.rotation.x = -0.92;
                    rig.rightArm.elbow.rotation.x = -0.78;
                    rig.torso.rotation.y = s * 0.15;
                } else {
                    applyBreath(rig, frameIdx / Math.max(1, totalFrames));
                    rig.rightArm.shoulder.rotation.x = -0.82 - Math.abs(s) * 0.32;
                    rig.rightArm.elbow.rotation.x = -0.85;
                }
            }
        }
    };
}
