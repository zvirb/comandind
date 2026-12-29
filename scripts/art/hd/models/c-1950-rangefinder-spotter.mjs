// GC-V29. Geneva alpine observation team, with a Wild-style coincidence instrument.
import { createInfantryRig, resetRigPose, applyWalkPose, applyDiePose } from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#637584", vestColor: "#E3DECB", helmetColor: "#485866",
        bootsColor: "#302820", skinColor: "#CCA17C", accentColor: "#47392C", seed: 2920
    });
    const { uniformMat: slate, vestMat: ivory, helmetMat: steel } = rig.materials;
    const black = materials.createMetalMaterial("#252C34", { seed: 2921, roughness: 0.48 });
    const brass = materials.createMetalMaterial("#D3A351", { seed: 2922, roughness: 0.38 });
    const leather = materials.createArmorMaterial("#72452F", { seed: 2923, seamCount: 1, rivetDensity: 0 });
    const lens = materials.createGlassMaterial("#89C8D8");

    function part(parent, geometry, mat, x, y, z) {
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
    }
    function box(parent, mat, x, y, z, w, h, d) {
        return part(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
    }
    function tube(parent, mat, x, y, z, r, length, axis = "y") {
        const mesh = part(parent, new THREE.CylinderGeometry(r, r, length, 16), mat, x, y, z);
        if (axis === "x") mesh.rotation.z = Math.PI / 2;
        if (axis === "z") mesh.rotation.x = Math.PI / 2;
        return mesh;
    }

    // Snow cover, rolled hood, belted anorak and a leather pistol holster.
    rig.helmetMount.clear();
    part(rig.helmetMount, new THREE.SphereGeometry(0.43, 16, 10, 0, Math.PI * 2, 0, 1.76), ivory, 0, 0.06, 0);
    materials.markTeam(tube(rig.helmetMount, steel, 0, 0.04, 0, 0.44, 0.14));
    tube(rig.helmetMount, steel, 0, -0.06, 0.02, 0.49, 0.07);
    tube(rig.torso, slate, 0, 1.02, 0.12, 0.49, 0.22);
    box(rig.hips, ivory, 0, -0.04, 0, 1.02, 0.36, 0.72);
    box(rig.hips, leather, 0, 0.17, 0, 1.08, 0.14, 0.78);
    box(rig.hips, brass, 0, 0.17, -0.41, 0.18, 0.12, 0.04);
    const holster = new THREE.Group();
    rig.hips.add(holster);
    holster.position.set(0.61, 0.13, 0.04);
    holster.rotation.x = 0.24;
    box(holster, leather, 0, -0.21, 0, 0.22, 0.53, 0.28);
    box(holster, black, 0, 0.08, 0, 0.15, 0.22, 0.18);
    box(holster, black, 0, 0.1, 0.18, 0.12, 0.12, 0.25);

    const pack = rig.backpackMount;
    box(pack, slate, 0, 0, 0.13, 0.81, 0.76, 0.36);
    materials.markTeam(box(pack, ivory, 0, 0.31, 0.14, 0.84, 0.17, 0.39));
    for (const z of [0.33, 0.52]) tube(pack, steel, 0, -0.04, z, 0.32, 0.05, "z");
    for (let i = 0; i < 4; i++) tube(pack, black, 0, -0.04, 0.36 + i * 0.044, 0.27, 0.038, "z");
    tube(pack, brass, 0, -0.04, 0.56, 0.12, 0.07, "z");

    const optic = new THREE.Group();
    rig.torso.add(optic);
    tube(optic, steel, 0, 0, 0, 0.14, 2.42, "x");
    box(optic, black, 0, 0, 0, 0.48, 0.36, 0.38);
    tube(optic, brass, 0, 0.2, 0, 0.1, 0.08);
    for (const side of [-1, 1]) {
        const x = side * 1.22;
        tube(optic, black, side * 0.12, 0, 0.24, 0.09, 0.19, "z");
        tube(optic, ivory, side * 0.89, 0, 0, 0.16, 0.17, "x");
        tube(optic, ivory, x, 0, 0, 0.23, 0.45, "z");
        tube(optic, black, x, 0, -0.24, 0.22, 0.12, "z");
        tube(optic, brass, x, 0, -0.31, 0.17, 0.04, "z");
        tube(optic, lens, x, 0, -0.34, 0.14, 0.04, "z");
        tube(optic, leather, side * 0.66, -0.22, 0, 0.085, 0.32);
    }
    const leg = new THREE.Group();
    optic.add(leg);
    tube(leg, black, 0, -0.55, 0, 0.07, 1.1);
    tube(leg, brass, 0, -1.05, 0, 0.09, 0.1);
    const extension = tube(leg, steel, 0, -1.29, 0, 0.05, 1);

    function applyFrame(layer, col) {
        if (layer !== "sheet") return;
        const walking = col >= 1 && col < 7;
        const fall = col >= 11 ? (col - 10) / 6 : 0;
        if (fall) applyDiePose(rig, col - 11);
        else if (walking) applyWalkPose(rig, col - 1);
        else resetRigPose(rig);

        // Centre the fall over the boots so the long optical bar stays inside
        // the engineer frame even when viewed along the ground.
        if (fall) {
            rig.hips.position.set(0, 1.38 - 0.79 * fall, 0.75 * fall);
            rig.hips.rotation.set(-1.24 * fall, 0, 0);
            rig.torso.rotation.x = -0.08 * fall;
            for (const limb of [rig.leftLeg, rig.rightLeg]) {
                limb.hip.rotation.x = 1.24 * fall;
                limb.knee.rotation.x = -1.86 * fall;
            }
        }

        // Raise both grips to the eyes and telescope the monopod while observing.
        const lift = col >= 7 && col <= 10 ? 1 - 0.15 * (col - 7) : 0;
        const sway = walking ? Math.sin((col - 1) * Math.PI / 3) : 0;
        for (const arm of [rig.leftArm, rig.rightArm]) {
            arm.shoulder.rotation.set(0.92 + lift * 0.45, 0, 0);
            arm.elbow.rotation.set(1.02 + lift * 0.36, 0, 0);
        }
        optic.position.set(0, 0.99 + lift * 0.36, -0.85 + lift * 0.12);
        optic.rotation.z = 0.08 * sway + 0.16 * fall;
        leg.rotation.z = 1.38 * (1 - lift);
        extension.scale.y = 0.85 + lift * 0.96;
        extension.position.y = -0.55 - lift * 1.39;
    }
    applyFrame("sheet", 0);
    return { root: rig.root, layers: { sheet: rig.root }, markers: {}, applyFrame };
}
