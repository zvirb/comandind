/**
 * Faction B Obelisk of Light (GB-B16, sprite id `b-obelisk`, 2x2 tiles).
 * DS02 NALF aesthetic: iconic monolithic tapered obsidian-slate laser defence
 * spire rising from an octagonal armored bastion with hazard collar, team-colored
 * base fins & chevrons, glowing capacitor conduit ribs along the shaft, and a
 * pulsing crimson focusing crystal prism cradled between twin angled claws.
 */
import {
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 641, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 642, seamCount: 3, rivetDensity: 0.62 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 643, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 644, seamCount: 2, rivetDensity: 0.5 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 645, roughness: 0.50, metalness: 0.65 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 646, roughness: 0.34, metalness: 0.80 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    // Distinct emissive bands for base-to-apex charging sequence in active mode
    const conduitLow = materials.createEmissiveMaterial("#FF2218", 1.2);
    const conduitMid = materials.createEmissiveMaterial("#FF3322", 1.4);
    const conduitTop = materials.createEmissiveMaterial("#FF4433", 1.6);
    const crystalMat = materials.createEmissiveMaterial("#FF1E1E", 2.0);
    const flareMat = materials.createEmissiveMaterial("#FFF0EE", 3.6);
    const emissiveMats = [conduitLow, conduitMid, conduitTop, crystalMat, flareMat];
    const baseEmissiveIntensities = [1.2, 1.4, 1.6, 2.0, 3.6];

    const root = new THREE.Group();

    // Exact 2x2 obsidian ground plate (96x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 640
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Octagonal armored bastion plinth & hazard collar ring
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.90, 1.02, 0.24, 8), armorDark);
    basePlinth.rotation.y = Math.PI / 8;
    basePlinth.position.set(0, 0.16, 0.0);
    body.add(basePlinth);

    const hazardCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.07, 8), hazardMat);
    hazardCollar.rotation.y = Math.PI / 8;
    hazardCollar.position.set(0, 0.30, 0.0);
    body.add(hazardCollar);

    const bastionTier = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.82, 0.34, 8), armorPrimary);
    bastionTier.rotation.y = Math.PI / 8;
    bastionTier.position.set(0, 0.50, 0.0);
    body.add(bastionTier);

    // Four sloped armored buttress fins with team-colored chevrons
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const finPivot = new THREE.Group();
        finPivot.rotation.y = a;
        body.add(finPivot);

        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.34), armorHighlight);
        fin.position.set(0, 0.52, 0.62);
        fin.rotation.x = -0.34;
        finPivot.add(fin);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.26), crimson);
        stripe.position.set(0, 0.44, 0.72);
        stripe.rotation.x = -0.34;
        markTeam(stripe);
        finPivot.add(stripe);
    }

    // Team-colored armored base collar ring
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.60, 0.14, 8), crimson);
    baseCollar.rotation.y = Math.PI / 8;
    baseCollar.position.set(0, 0.72, 0.0);
    markTeam(baseCollar);
    body.add(baseCollar);

    // Iconic monolithic tapered obsidian spire shaft
    const spireLower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.78, 4), armorDark);
    spireLower.rotation.y = Math.PI / 4;
    spireLower.position.set(0, 1.12, -0.02);
    body.add(spireLower);

    const spireUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.66, 4), armorPrimary);
    spireUpper.rotation.y = Math.PI / 4;
    spireUpper.position.set(0, 1.74, -0.04);
    body.add(spireUpper);

    // Faceted armored shoulder collars hugging the shaft
    for (const [cy, r1, r2, mat] of [
        [1.14, 0.40, 0.44, armorHighlight],
        [1.50, 0.33, 0.36, darkSteel],
        [1.92, 0.25, 0.28, metal]
    ]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, 0.10, 4), mat);
        collar.rotation.y = Math.PI / 4;
        collar.position.set(0, cy, -0.03);
        body.add(collar);
    }

    // Glowing vertical capacitor conduit ribs (3 stacked segments for charge wave)
    const conduitGeo = new THREE.BoxGeometry(0.08, 0.38, 0.08);
    const addConduitRow = (cy, radius, mat, zOff) => {
        for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            const c = new THREE.Mesh(conduitGeo, mat);
            c.position.set(Math.sin(angle) * radius, cy, zOff + Math.cos(angle) * radius);
            body.add(c);
        }
    };
    addConduitRow(0.98, 0.34, conduitLow, -0.02);
    addConduitRow(1.38, 0.28, conduitMid, -0.03);
    addConduitRow(1.78, 0.21, conduitTop, -0.04);

    // Twin angled obsidian claw prongs cradling the apex focusing crystal
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 2.02, -0.04);
    body.add(crownGroup);

    for (const sx of [-1, 1]) {
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 0.16), armorHighlight);
        claw.position.set(sx * 0.20, 0.22, 0.0);
        claw.rotation.z = sx * -0.18;
        crownGroup.add(claw);

        const clawTip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 4), darkSteel);
        clawTip.position.set(sx * 0.23, 0.48, 0.0);
        clawTip.rotation.y = Math.PI / 4;
        clawTip.rotation.z = sx * 0.22;
        crownGroup.add(clawTip);
    }

    // Iconic glowing crimson focusing crystal prism
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), crystalMat);
    crystal.scale.set(0.85, 1.35, 0.85);
    crystal.position.set(0, 0.28, 0.0);
    crownGroup.add(crystal);

    // Compact red-white apex laser emitter flare (active peak frames only)
    const flare = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), flareMat);
    flare.position.set(0, 0.28, 0.06);
    flare.visible = false;
    crownGroup.add(flare);

    // Scaffold, damage scorches, rubble (safe 2x2 scale)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.45, 648);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.24, 1.62, 0.12, 0.34, false],
        [-0.36, 0.92, 0.32, 0.40, true],
        [0.14, 0.56, 0.62, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 469);
    rubble.scale.set(0.90, 0.90, 0.90);
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "idle") {
                            crystal.rotation.y = phase * 0.5;
                            crystal.scale.set(0.85, 1.35, 0.85);
                            flare.visible = false;
                            conduitLow.emissiveIntensity = 0.85 + Math.sin(phase) * 0.35;
                            conduitMid.emissiveIntensity = 0.95 + Math.sin(phase - 0.8) * 0.35;
                            conduitTop.emissiveIntensity = 1.1 + Math.sin(phase - 1.6) * 0.35;
                            crystalMat.emissiveIntensity = 1.7 + Math.sin(phase) * 0.45;
                        } else if (mode === "active") {
                            crystal.rotation.y = phase * 2.0;
                            const step = f % Math.max(1, total);
                            const firing = step >= total - 2;
                            conduitLow.emissiveIntensity = step >= 0 ? (step === 0 ? 3.2 : 2.1) : 1.0;
                            conduitMid.emissiveIntensity = step >= 2 ? (step === 2 ? 3.4 : 2.3) : 1.0;
                            conduitTop.emissiveIntensity = step >= 3 ? (step === 3 ? 3.6 : 2.5) : 1.1;
                            crystalMat.emissiveIntensity = firing ? 4.0 : 2.1 + step * 0.3;
                            crystal.scale.setScalar(firing ? 1.18 : 1.0);
                            crystal.scale.y = firing ? 1.55 : 1.35;
                            flare.visible = firing;
                            flareMat.emissiveIntensity = step === total - 1 ? 4.2 : 3.0;
                        } else {
                            crystal.rotation.y = 0;
                            crystal.scale.set(0.85, 1.35, 0.85);
                            flare.visible = false;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
