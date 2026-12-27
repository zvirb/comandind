/**
 * Faction B 1950s NALF Salvage Mechanic (GB-V05, sprite id `b-1950-salvage-mechanic`, like `engineer`).
 * Period look (desert workshops that ran on captured trucks, 1947-1956):
 * wrapped desert headscarf with a team-marked band and round brass-rimmed
 * welding goggles pushed up on the brow, oily slate-khaki rolled-sleeve
 * overalls with exposed forearms and heavy leather workshop apron, twin
 * oxy-acetylene gas bottles with brass valves and a coiled steel tow cable
 * strapped to the back, a brass-and-steel cutting torch in right hand (warm
 * orange-amber flare in work frames), and a heavy pipe wrench / crowbar in
 * left hand. Distinct silhouette from UNCC Field Engineer.
 * Facing North (-Z), +Y up, +X East.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose,
    applyFirePose,
    applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#6B6353",
        vestColor: "#4F463B",
        helmetColor: "#C8B894",
        bootsColor: "#2E251D",
        skinColor: "#C28E6B",
        accentColor: pal.accent,
        bulkScale: 0.96,
        seed: 1331
    });

    const clothScarf = materials.createArmorMaterial("#CFC09E", { seed: 1332, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1333, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const oilyApron = materials.createArmorMaterial("#5A3E28", { seed: 1334, seamCount: 2, rivetDensity: 0, wear: 0.65 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1335, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const oxygenCyl = materials.createArmorMaterial("#465952", { seed: 1336, seamCount: 1, rivetDensity: 0.1, wear: 0.55 });
    const acetyleneCyl = materials.createArmorMaterial("#7E3B2E", { seed: 1337, seamCount: 1, rivetDensity: 0.1, wear: 0.55 });
    const steelMat = materials.createMetalMaterial("#565E66", { seed: 1338, roughness: 0.42, metalness: 0.72 });
    const darkIron = materials.createMetalMaterial("#30353A", { seed: 1339, roughness: 0.54, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#C29E52", { seed: 1340, roughness: 0.34, metalness: 0.80 });
    const goggleGlass = materials.createArmorMaterial("#2A3A40", { seed: 1341, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const flareCoreMat = materials.createEmissiveMaterial("#FFF4C2", 2.8);
    const flareOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);

    // --- Wrapped Desert Headscarf + Team Band + Pushed-Up Welding Goggles ---
    rig.helmetMount.clear();
    const headGroup = new THREE.Group();
    rig.helmetMount.add(headGroup);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
        clothScarf
    );
    wrap.position.set(0, 0.04, 0.02);
    headGroup.add(wrap);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.16, 0.02);
    markTeam(band);
    headGroup.add(band);

    // Trailing headscarf knot at back
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.46, 0.16), clothScarf);
    tail.position.set(0, -0.14, 0.28);
    tail.rotation.x = 0.24;
    headGroup.add(tail);

    // Round brass-rimmed welding goggles pushed up on forehead
    for (const sx of [-0.14, 0.14]) {
        const gRim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 10), brass);
        gRim.rotation.x = Math.PI / 2;
        gRim.position.set(sx, 0.09, -0.35);
        headGroup.add(gRim);
        const gLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.11, 10), goggleGlass);
        gLens.rotation.x = Math.PI / 2;
        gLens.position.set(sx, 0.09, -0.36);
        headGroup.add(gLens);
    }

    // --- Rolled Sleeves & Exposed Forearms ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.10, 8), oilyApron);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }

    // --- Heavy Leather Workshop Apron & Utility Belt ---
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.12), oilyApron);
    apron.position.set(0, 0.44, -0.38);
    rig.torso.add(apron);

    const apronSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.34, 0.10), oilyApron);
    apronSkirt.position.set(0, -0.06, -0.34);
    rig.hips.add(apronSkirt);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.12, 0.74), darkIron);
    belt.position.set(0, 0.26, 0);
    rig.torso.add(belt);

    // --- Twin Oxy-Acetylene Gas Bottles & Coiled Tow Cable on Back ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);

    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.62, 0.12), darkIron);
    rack.position.set(0, 0.04, 0.04);
    pack.add(rack);

    const bottleConfigs = [
        { x: -0.20, mat: oxygenCyl, h: 0.78 },
        { x: 0.20, mat: acetyleneCyl, h: 0.66 }
    ];
    for (const bc of bottleConfigs) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, bc.h, 10), bc.mat);
        cyl.position.set(bc.x, 0.04, 0.20);
        pack.add(cyl);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), bc.mat);
        cap.position.set(bc.x, 0.04 + bc.h * 0.5, 0.20);
        pack.add(cap);

        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 8), brass);
        valve.position.set(bc.x, 0.20 + bc.h * 0.5, 0.20);
        pack.add(valve);
    }

    // Team-marked canvas strap holding bottles
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.42), teamBand);
    strap.position.set(0, 0.08, 0.16);
    markTeam(strap);
    pack.add(strap);

    // Coiled steel tow cable slung over left shoulder/pack edge
    const cableCoil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 7, 14), steelMat);
    cableCoil.rotation.y = Math.PI / 2;
    cableCoil.position.set(-0.38, -0.02, 0.18);
    pack.add(cableCoil);

    // --- Heavy Pipe Wrench / Crowbar in Left Hand ---
    const wrench = new THREE.Group();
    wrench.position.set(-0.08, -0.06, 0.0);
    wrench.rotation.set(-0.20, 0, 0.15);
    rig.leftHandMount.add(wrench);

    const wShaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.78), steelMat);
    wShaft.position.set(0, 0, -0.18);
    wrench.add(wShaft);

    const wHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.22), darkIron);
    wHead.position.set(0, 0.04, -0.56);
    wrench.add(wHead);

    const wJaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.12), teamBand);
    wJaw.position.set(0, 0.13, -0.60);
    markTeam(wJaw);
    wrench.add(wJaw);

    // --- Oxy-Acetylene Cutting Torch in Right Hand ---
    const torch = new THREE.Group();
    torch.rotation.set(-0.42, 0, 0);
    rig.weaponMount.add(torch);

    const tHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.28, 8), brass);
    tHandle.rotation.x = Math.PI / 2;
    tHandle.position.set(0, 0, -0.10);
    torch.add(tHandle);

    // Twin copper/brass gas tubes extending forward
    for (const sx of [-0.04, 0.04]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.54, 6), brass);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(sx, 0.02, -0.46);
        torch.add(tube);
    }

    const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.14), darkIron);
    headBlock.position.set(0, 0.02, -0.74);
    torch.add(headBlock);

    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 8), brass);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, 0.02, -0.88);
    torch.add(nozzle);

    // Warm orange-amber cutting torch flare (hidden unless work frames 7..10)
    const flareGroup = new THREE.Group();
    flareGroup.position.set(0, 0.02, -1.00);
    flareGroup.visible = false;
    torch.add(flareGroup);

    const flareCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), flareCoreMat);
    flareGroup.add(flareCore);

    const flareJet = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 6), flareOuterMat);
    flareJet.rotation.x = -Math.PI / 2;
    flareJet.position.set(0, 0, -0.20);
    flareGroup.add(flareJet);

    const sparkCrossA = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.07), flareOuterMat);
    sparkCrossA.rotation.z = Math.PI / 4;
    flareGroup.add(sparkCrossA);

    const sparkCrossB = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.07), flareOuterMat);
    sparkCrossB.rotation.z = -Math.PI / 4;
    flareGroup.add(sparkCrossB);

    function applyCarryPose(armPitchOffset = 0) {
        rig.leftArm.shoulder.rotation.set(0.18 + armPitchOffset, 0.06, -0.22);
        rig.leftArm.elbow.rotation.set(0.28, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.36 - armPitchOffset * 0.4, -0.06, 0.14);
        rig.rightArm.elbow.rotation.set(0.38, 0, 0);
        torch.rotation.set(-0.42, 0, 0);
        wrench.rotation.set(-0.20, 0, 0.15);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        flareGroup.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.22);
        } else if (colIdx >= 7 && colIdx <= 10) {
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            rig.leftArm.shoulder.rotation.set(0.48, 0.12, -0.24);
            rig.leftArm.elbow.rotation.set(0.32, 0, 0);
            wrench.rotation.set(-0.32, 0, 0.18);

            const bob = step % 2 === 1 ? 0.14 : 0.0;
            rig.rightArm.shoulder.rotation.set(0.76 - bob, 0.12, 0.08);
            rig.rightArm.elbow.rotation.set(0.24, 0, 0);
            torch.rotation.set(-0.78 - bob * 0.3, 0, 0);

            flareGroup.visible = true;
            const pulse = [0.85, 1.25, 0.95, 1.32][step] ?? 1.0;
            flareGroup.scale.set(pulse, pulse, pulse);
            flareGroup.rotation.set(step * 0.5, step * 0.6, step * 0.8);
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            const t = Math.min(1, step / 5);
            applyDiePose(rig, step);
            rig.hips.position.set(0, 1.38 - t * 0.80, 0.58 * t);
            rig.hips.rotation.set(-t * 1.24, 0.04 * t, 0.04 * t);
            rig.torso.rotation.set(-0.08 * t, 0, 0);
            rig.leftLeg.hip.rotation.set(1.28 * t, 0, 0.06 * t);
            rig.leftLeg.knee.rotation.set(-1.88 * t, 0, 0);
            rig.rightLeg.hip.rotation.set(1.16 * t, 0, -0.06 * t);
            rig.rightLeg.knee.rotation.set(-1.80 * t, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.30 + t * 0.80, 0.24 * t, 0.14 * t);
            rig.leftArm.elbow.rotation.set(0.45 + t * 0.60, 0, 0);
            rig.rightArm.shoulder.rotation.set(0.38 + t * 0.72, -0.22 * t, -0.14 * t);
            rig.rightArm.elbow.rotation.set(0.45 + t * 0.60, 0, 0);
            torch.rotation.set(-0.35, 0, 0);
            wrench.rotation.set(-0.18, 0, 0.08);
        }
    }

    applyFrame("sheet", 0);

    return {
        root: rig.root,
        layers: { sheet: rig.root },
        markers: {},
        applyFrame
    };
}
