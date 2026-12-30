/**
 * GV30 — Modular 3D HD civilian archetype wardrobe rig built on `/hd/infantry-rig.mjs`.
 *
 * Supports:
 *   - 3 body builds/postures (`slight`, `medium`, `broad-or-stooped`)
 *   - 17 interchangeable headwear/hair meshes across 4 climates
 *   - Trade props per archetype/climate (pale-blue armband & ZERO red cross on `doctor-nurse`)
 *   - 2-channel garment-tint tagging (`mesh.userData.clothChannel = "upper" | "lower"`)
 *     leaving skin, hair, boots, props, and pale-blue medical armband untouched!
 *   - `walk` + 6 idle micro-gestures (`idle-watch`, `idle-brow`, `idle-basket`,
 *     `idle-talk`, `idle-stick`, `idle-specs`).
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function makeMat(THREE, color, roughness = 0.88, metalness = 0.04) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function tagCloth(obj, channel) {
    obj.traverse((child) => {
        if (child.isMesh) {
            child.userData.clothChannel = channel;
        }
    });
}

function clearCloth(obj) {
    obj.traverse((child) => {
        if (child.isMesh) {
            delete child.userData.clothChannel;
        }
    });
}

function addHeadwear(THREE, headMount, hat, lowerColor, upperColor) {
    headMount.clear();
    const darkMat = makeMat(THREE, "#2B2724", 0.9);
    const hatMat = makeMat(THREE, lowerColor, 0.88);
    const clothMat = makeMat(THREE, upperColor, 0.9);
    const hairMat = makeMat(THREE, "#3E2E22", 0.92);

    if (hat === "bare-hair") {
        const hair = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.64), hairMat);
        hair.position.set(0, 0.08, 0.04);
        headMount.add(hair);
        // Hair stays untouched by cloth tinting
        return;
    }

    const hatGroup = new THREE.Group();
    if (hat === "flatcap") {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.68), hatMat);
        crown.position.set(0, 0.08, 0.02);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.24), hatMat);
        brim.position.set(0, 0.01, -0.34);
        brim.rotation.x = 0.08;
        hatGroup.add(crown, brim);
    } else if (hat === "peaked-cap") {
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.32, 0.20, 10), hatMat);
        crown.position.set(0, 0.12, 0);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.05, 0.26), darkMat);
        brim.position.set(0, 0.01, -0.34);
        hatGroup.add(crown, brim);
    } else if (hat === "fedora" || hat === "alpine-hat" || hat === "pith-sunhat") {
        const r = hat === "pith-sunhat" ? 0.58 : 0.48;
        const mat = hat === "pith-sunhat" ? clothMat : hatMat;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.04, 0.05, 12), mat);
        brim.position.set(0, 0.02, 0);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.28, 10), mat);
        crown.position.set(0, 0.16, 0);
        hatGroup.add(brim, crown);
        if (hat === "alpine-hat") {
            const feather = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.07), makeMat(THREE, "#E6E1D4", 0.8));
            feather.position.set(0.27, 0.26, -0.05);
            feather.rotation.z = -0.35;
            clearCloth(feather);
            hatMountProp(hatGroup, feather);
        }
    } else if (hat === "reed-hat") {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.36, 12), makeMat(THREE, "#C8A96A", 0.92));
        cone.position.set(0, 0.18, 0);
        hatMountProp(headMount, cone);
        return; // Natural straw stays untinted
    } else if (hat === "fez") {
        const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.30, 0.32, 10), makeMat(THREE, "#8C2626", 0.85));
        fez.position.set(0, 0.18, 0);
        const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), darkMat);
        tassel.position.set(0.26, 0.14, 0);
        hatGroup.add(fez, tassel);
    } else if (hat === "kufiya" || hat === "headscarf" || hat === "headwrap") {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.70, hat === "headwrap" ? 0.38 : 0.62, 0.68), hat === "kufiya" ? clothMat : hatMat);
        drape.position.set(0, hat === "headwrap" ? 0.10 : -0.08, 0.06);
        hatGroup.add(drape);
        if (hat === "kufiya") {
            const agal = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.04, 6, 12), darkMat);
            agal.rotation.x = Math.PI / 2;
            agal.position.set(0, 0.20, 0);
            hatGroup.add(agal);
        }
    } else if (hat === "turban") {
        const turb = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.28, 12), hatMat);
        turb.position.set(0, 0.14, 0);
        hatGroup.add(turb);
    } else if (hat === "ushanka") {
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.66), hatMat);
        top.position.set(0, 0.14, 0);
        const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, 0.30), hatMat);
        flapL.position.set(-0.35, -0.02, 0.04);
        const flapR = flapL.clone();
        flapR.position.x = 0.35;
        hatGroup.add(top, flapL, flapR);
    } else if (hat === "knit-cap") {
        const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), hatMat);
        beanie.position.set(0, 0.08, 0);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.10, 10), hatMat);
        cuff.position.set(0, 0.04, 0);
        hatGroup.add(beanie, cuff);
    } else if (hat === "cloche") {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hatMat);
        dome.position.set(0, 0.06, 0);
        hatGroup.add(dome);
    } else if (hat === "cleric-cap") {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.32, 10), darkMat);
        cyl.position.set(0, 0.18, 0);
        hatGroup.add(cyl);
    } else if (hat === "fire-helmet") {
        // Traditional dark leather/brass civilian fire brigade helmet (not tinted)
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), makeMat(THREE, "#2B2D32", 0.45, 0.4));
        dome.position.set(0, 0.08, 0);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.06, 12), makeMat(THREE, "#23252A", 0.48, 0.35));
        brim.position.set(0, 0.04, 0.06);
        const badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), makeMat(THREE, "#C8A43C", 0.35, 0.72));
        badge.position.set(0, 0.18, -0.33);
        headMount.add(dome, brim, badge);
        return;
    }

    tagCloth(hatGroup, "lower");
    headMount.add(hatGroup);
}

function hatMountProp(parent, mesh) {
    clearCloth(mesh);
    parent.add(mesh);
}

function addTradeProp(THREE, rig, prop) {
    const wood = makeMat(THREE, "#7C5A38", 0.86);
    const darkMetal = makeMat(THREE, "#3F464E", 0.55, 0.55);
    const brass = makeMat(THREE, "#C49E44", 0.38, 0.68);
    const paper = makeMat(THREE, "#ECE6D6", 0.9);
    const clothProp = makeMat(THREE, "#A88B5A", 0.92);
    const rightHand = rig.rightArm.elbow;
    const leftHand = rig.leftArm.elbow;

    const add = (parent, mesh) => {
        clearCloth(mesh);
        parent.add(mesh);
        return mesh;
    };

    if (prop === "walking-stick" || prop === "hoe" || prop === "oar" || prop === "pick" || prop === "axe") {
        const len = prop === "oar" ? 1.85 : prop === "walking-stick" ? 1.25 : 1.55;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 6), wood);
        shaft.position.set(0, -0.35, -0.25);
        shaft.rotation.x = 0.25;
        add(rightHand, shaft);
        if (prop === "hoe" || prop === "pick" || prop === "axe") {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 0.42), darkMetal);
            blade.position.set(0, -0.95, -0.45);
            add(rightHand, blade);
        }
    } else if (prop === "basket" || prop === "bread-tray" || prop === "tea-tray" || prop === "bucket") {
        const g = new THREE.Mesh(
            prop === "bucket" ? new THREE.CylinderGeometry(0.20, 0.16, 0.36, 8) : new THREE.BoxGeometry(0.46, 0.20, 0.38),
            prop === "tea-tray" ? brass : prop === "bucket" ? darkMetal : clothProp
        );
        g.position.set(0.08, -0.28, -0.34);
        add(leftHand, g);
    } else if (prop === "crate" || prop === "suitcase" || prop === "toolbox" || prop === "lunch-tin" || prop === "medical-bag") {
        const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.32, 0.22),
            prop === "medical-bag" ? makeMat(THREE, "#5A4434", 0.78) : prop === "toolbox" ? makeMat(THREE, "#5A626A", 0.55, 0.5) : wood
        );
        box.position.set(0.10, -0.48, -0.06);
        add(rightHand, box);
    } else if (prop === "books" || prop === "ledger" || prop === "clipboard" || prop === "paper-roll" || prop === "paper-bundle" || prop === "prayer-book") {
        const bk = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.12), paper);
        bk.position.set(0.06, -0.22, -0.26);
        add(leftHand, bk);
    } else if (prop === "lantern" || prop === "oil-can" || prop === "kettle" || prop === "bottle") {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.28, 8), prop === "lantern" ? brass : darkMetal);
        body.position.set(0.06, -0.38, -0.18);
        add(rightHand, body);
    } else if (prop === "spanner" || prop === "trowel" || prop === "ladle") {
        const tool = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.08), darkMetal);
        tool.position.set(0, -0.30, -0.22);
        tool.rotation.x = 0.7;
        add(rightHand, tool);
    } else if (prop === "satchel" || prop === "grain-sack" || prop === "bundle" || prop === "net" || prop === "rope-coil" || prop === "laundry" || prop === "hose") {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.30), clothProp);
        bag.position.set(-0.46, 0.10, 0.18);
        add(rig.torso, bag);
    } else if (prop === "camera") {
        const cam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.22), darkMetal);
        cam.position.set(0, 0.56, -0.42);
        add(rig.torso, cam);
    } else if (prop === "umbrella") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), darkMetal);
        shaft.position.set(0.06, -0.35, -0.12);
        add(rightHand, shaft);
    } else if (prop === "instrument") {
        const oud = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.46, 8), wood);
        oud.rotation.z = 0.6;
        oud.position.set(0, 0.45, -0.42);
        add(rig.torso, oud);
    } else if (prop === "timber") {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.65), wood);
        plank.position.set(-0.48, 0.96, 0);
        add(rig.torso, plank);
    } else if (prop === "ball") {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), clothProp);
        ball.position.set(0.05, -0.35, -0.22);
        add(leftHand, ball);
    }
}

export function buildCivilianArchetype(THREE, materials, spec) {
    const buildWidth = spec.build === "slight" ? 0.84 : spec.build === "broad-or-stooped" ? 1.06 : 0.94;
    const bulkScale = spec.child ? 0.78 : spec.elder ? 0.90 : buildWidth;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.upperColor,
        vestColor: spec.garment === "apron" || spec.garment === "overalls" ? spec.lowerColor : spec.upperColor,
        helmetColor: spec.lowerColor,
        bootsColor: "#332C26",
        skinColor: spec.skinColor,
        accentColor: spec.lowerColor,
        bulkScale,
        seed: spec.seed
    });

    // Strip military helmet, team shoulder pads, weapon, and backpack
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

    // Default: clear cloth channel on all base meshes, then tag upper/lower explicitly
    clearCloth(rig.root);

    // Tag upper garment (torso chest/vest + upper arms)
    tagCloth(rig.torso, "upper");
    // Re-clear headGroup so skin & hair stay untinted!
    clearCloth(rig.headGroup);
    if (rig.leftArm?.shoulder) tagCloth(rig.leftArm.shoulder, "upper");
    if (rig.rightArm?.shoulder) tagCloth(rig.rightArm.shoulder, "upper");
    // Keep hands/forearms near ends neutral if bare? Upper sleeves match coat.

    // Tag lower garment (pelvis + legs)
    rig.hips.traverse((child) => {
        if (child === rig.torso || child.parent === rig.torso) return;
        if (child.isMesh && child.material?.color) {
            const hex = child.material.color.getHexString();
            if (hex !== "332c26") child.userData.clothChannel = "lower";
        }
    });
    if (rig.leftLeg?.hip) tagCloth(rig.leftLeg.hip, "lower");
    if (rig.rightLeg?.hip) tagCloth(rig.rightLeg.hip, "lower");
    // Re-apply upper to torso + arms after hips traverse
    rig.torso.traverse((c) => { if (c.isMesh) c.userData.clothChannel = "upper"; });
    clearCloth(rig.headGroup);

    // Garment silhouettes
    if (spec.garment === "robe" || spec.garment === "dress" || spec.garment === "apron") {
        const skirt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.44 * bulkScale, 0.60 * bulkScale, spec.garment === "robe" ? 1.18 : 0.88, 10),
            makeMat(THREE, spec.garment === "robe" ? spec.upperColor : spec.lowerColor, 0.9)
        );
        skirt.position.set(0, spec.garment === "robe" ? -0.46 : -0.34, 0);
        skirt.userData.clothChannel = spec.garment === "robe" ? "upper" : "lower";
        rig.hips.add(skirt);
    }
    if (spec.garment === "apron") {
        const bib = new THREE.Mesh(new THREE.BoxGeometry(0.56 * bulkScale, 0.78, 0.08), makeMat(THREE, "#E6E0D0", 0.88));
        bib.position.set(0, -0.05, -0.34 * bulkScale);
        bib.userData.clothChannel = "upper";
        rig.hips.add(bib);
    }

    // Medical pale-blue armband on `doctor-nurse` (strictly ZERO red cross/crescent!)
    if (spec.medical && spec.armbandColor) {
        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(0.20 * bulkScale, 0.20 * bulkScale, 0.22, 10),
            makeMat(THREE, spec.armbandColor, 0.68, 0.05)
        );
        band.position.set(0, -0.22, 0);
        clearCloth(band); // Pale-blue badge stays permanently pale-blue, never tinted!
        rig.leftArm.shoulder.add(band);
    }

    // Interchangeable headwear (tagged `lower` except bare hair, straw reed hat, fire helmet)
    addHeadwear(THREE, rig.helmetMount, spec.hat, spec.lowerColor, spec.upperColor);

    // Trade prop (always untinted)
    addTradeProp(THREE, rig, spec.prop);

    const scale = spec.child ? 0.78 : spec.elder ? 0.93 : 1.0;
    rig.root.scale.setScalar(scale);

    const stoop = spec.elder || spec.build === "broad-or-stooped" ? 0.14 : 0.0;

    return {
        root: rig.root,
        applyPose(anim, frameIdx = 0, totalFrames = 2) {
            resetRigPose(rig);
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            const s = Math.sin(phase);
            if (anim === "walk") {
                applyWalkPose(rig, frameIdx, totalFrames);
                rig.torso.rotation.x = 0.05 + stoop;
                return;
            }
            applyBreath(rig, frameIdx / Math.max(1, totalFrames));
            rig.torso.rotation.x = stoop;
            if (anim === "idle-watch") {
                rig.leftArm.shoulder.rotation.x = -0.95;
                rig.leftArm.elbow.rotation.x = -1.15;
                rig.headGroup.rotation.x = 0.24;
                rig.headGroup.rotation.y = 0.18 + s * 0.08;
            } else if (anim === "idle-brow") {
                rig.rightArm.shoulder.rotation.x = -1.65;
                rig.rightArm.elbow.rotation.x = -1.20;
                rig.rightArm.shoulder.rotation.z = 0.22 + s * 0.18;
                rig.headGroup.rotation.x = -0.06;
            } else if (anim === "idle-basket") {
                rig.leftArm.shoulder.rotation.x = -0.65;
                rig.leftArm.elbow.rotation.x = -0.90;
                rig.torso.rotation.z = 0.08 + s * 0.05;
            } else if (anim === "idle-talk") {
                rig.headGroup.rotation.y = s * 0.24;
                rig.rightArm.shoulder.rotation.x = -0.82 - Math.abs(s) * 0.28;
                rig.rightArm.elbow.rotation.x = -0.92;
                rig.leftArm.shoulder.rotation.x = -0.45 + s * 0.16;
            } else if (anim === "idle-stick") {
                rig.torso.rotation.x = stoop + 0.16;
                rig.rightArm.shoulder.rotation.x = -0.58;
                rig.rightArm.elbow.rotation.x = -0.35;
                rig.headGroup.rotation.x = 0.08 + s * 0.04;
            } else if (anim === "idle-specs") {
                rig.rightArm.shoulder.rotation.x = -1.42;
                rig.rightArm.elbow.rotation.x = -1.35;
                rig.headGroup.rotation.y = -0.10 + s * 0.08;
            }
        }
    };
}
