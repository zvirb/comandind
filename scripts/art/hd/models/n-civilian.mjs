/**
 * Neutral 1950s Civilian (`n-civilian`) — GN-U02.
 * Unarmed villager / town technician in plain weathered 1950s wool/linen jacket,
 * dark trousers, flat cloth cap and leather satchel.
 * Zero helmet, zero weapon, zero team colour (`team: false`).
 * Animations: idle (4f), move (12f), flee (8f), death (6f) across 16 facings.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose,
    applyDiePose
} from "/hd/infantry-rig.mjs";

export function buildUnit(THREE, materials) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#8E8473", // muted linen/wool jacket
        vestColor: "#B8AE9A",    // plain shirt / light waistcoat
        helmetColor: "#5E5448",  // flat cloth cap
        bootsColor: "#3B342E",   // worn leather work boots
        skinColor: "#CF9E7B",
        accentColor: "#6B6155",
        bulkScale: 0.94,
        seed: 711
    });

    // Remove military shoulder pads & visor glow so civilian reads unmistakably unarmed
    rig.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.visible = false;
            delete obj.userData.team;
        }
        if (obj.isMesh && obj.geometry?.parameters?.width === 0.44 && obj.position.z < -0.2) {
            obj.visible = false; // hide tactical visor
        }
    });

    // Replace military helmet with a plain 1950s flat cloth cap
    rig.helmetMount.clear();
    const capMat = new THREE.MeshStandardMaterial({ color: "#5E5448", roughness: 0.9, metalness: 0.02 });
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.68), capMat);
    crown.position.set(0, 0.06, 0.02);
    rig.helmetMount.add(crown);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.24), capMat);
    brim.position.set(0, -0.01, -0.34);
    brim.rotation.x = 0.08;
    rig.helmetMount.add(brim);

    // Replace military backpack with a modest leather satchel on the hip
    if (rig.backpackMount) rig.backpackMount.clear();
    const satchelMat = new THREE.MeshStandardMaterial({ color: "#5A3F2B", roughness: 0.86, metalness: 0.05 });
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.42, 0.36), satchelMat);
    satchel.position.set(0.56, 0.02, 0.06);
    rig.hips.add(satchel);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.92, 0.10), satchelMat);
    strap.position.set(0.22, 0.56, -0.34);
    strap.rotation.z = 0.44;
    rig.torso.add(strap);

    // Slightly slimmer civilian trousers (recolour pants without helmet/armour sheen)
    const trouserMat = new THREE.MeshStandardMaterial({ color: "#45423E", roughness: 0.92, metalness: 0.02 });
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
        leg.hip.traverse((child) => {
            if (child.isMesh && child.position.y > -1.0) {
                child.material = trouserMat;
            }
        });
    }

    function applyFleePose(frameIdx, totalFrames) {
        resetRigPose(rig);
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const stride = Math.sin(phase);
        const lift = Math.abs(Math.cos(phase));

        // Urgent forward lean & slight crouch
        rig.hips.position.y = 1.24 + lift * 0.14;
        rig.torso.rotation.x = 0.36;
        rig.headGroup.rotation.x = -0.22;

        // Wide fast running stride
        rig.leftLeg.hip.rotation.x = stride * 0.85;
        rig.leftLeg.knee.rotation.x = Math.max(0, -stride * 0.75) + 0.25;
        rig.rightLeg.hip.rotation.x = -stride * 0.85;
        rig.rightLeg.knee.rotation.x = Math.max(0, stride * 0.75) + 0.25;

        // Arms raised/pumping in panic (no weapon!)
        rig.leftArm.shoulder.rotation.x = -stride * 0.95 - 0.35;
        rig.leftArm.elbow.rotation.x = -1.15;
        rig.rightArm.shoulder.rotation.x = stride * 0.95 - 0.35;
        rig.rightArm.elbow.rotation.x = -1.15;
    }

    function applyPose(anim, frameIdx = 0, totalFrames = 1) {
        if (anim === "idle") {
            resetRigPose(rig);
            applyBreath(rig, frameIdx / Math.max(1, totalFrames));
            rig.headGroup.rotation.y = Math.sin((frameIdx / Math.max(1, totalFrames)) * Math.PI * 2) * 0.16;
        } else if (anim === "move") {
            applyWalkPose(rig, frameIdx % 6);
            rig.torso.rotation.x = 0.08;
        } else if (anim === "flee") {
            applyFleePose(frameIdx, totalFrames);
        } else if (anim === "death") {
            applyDiePose(rig, frameIdx);
            const t = Math.min(1, frameIdx / Math.max(1, totalFrames - 1));
            rig.hips.position.z = 0.14 * t;
            rig.hips.rotation.x = -1.30 * t;
            rig.leftLeg.hip.rotation.x = 0.65 * t;
            rig.leftLeg.knee.rotation.x = -1.05 * t;
            rig.rightLeg.hip.rotation.x = 0.50 * t;
            rig.rightLeg.knee.rotation.x = -0.90 * t;
        } else {
            resetRigPose(rig);
        }
    }

    applyPose("idle", 0, 4);
    rig.root.userData.rig = rig;
    return {
        root: rig.root,
        applyPose
    };
}
