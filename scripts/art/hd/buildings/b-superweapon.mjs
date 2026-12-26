/**
 * Faction B Missile Bunker / Nuclear Strike (GB-B14, sprite id `b-superweapon`, 3x3 tiles).
 * DS02 NALF aesthetic: fortified 3x3 lightened slate/obsidian octagonal ICBM launch
 * silo complex with sloped blast shoulders, hazard perimeter ring, south command
 * bunker annex, heavy split blast doors with team-colored stripes, corner siren
 * beacons, and a sleek tactical nuclear missile that rises from the glowing silo
 * pit when active.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 611, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 612, seamCount: 3, rivetDensity: 0.62 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 613, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 614, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 615, roughness: 0.36, metalness: 0.78 });
    const silver = materials.createMetalMaterial("#C8CDD4", { seed: 616, roughness: 0.28, metalness: 0.85 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 617, roughness: 0.52, metalness: 0.62 });
    const glass = materials.createGlassMaterial("#E03B2E");
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const siloGlow = materials.createEmissiveMaterial("#FF5518", 1.9);
    const sirenRed = materials.createEmissiveMaterial("#FF2D22", 1.6);
    const seamGlow = materials.createEmissiveMaterial("#E03324", 1.2);
    const exhaustAmber = materials.createEmissiveMaterial("#FFAA33", 2.5);
    const emissiveMats = [siloGlow, sirenRed, seamGlow, exhaustAmber];
    const baseEmissiveIntensities = [1.9, 1.6, 1.2, 2.5];

    const root = new THREE.Group();

    // Exact 3x3 obsidian/slate concrete apron (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 610
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.242

    // Fortified blast plinth & hazard perimeter rim
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.22, fullD * 0.84), armorDark);
    plinth.position.set(0, 0.14, 0.0);
    body.add(plinth);

    const hazardRim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.06, fullD * 0.86), hazardMat);
    hazardRim.position.set(0, 0.26, 0.0);
    body.add(hazardRim);

    // Massive octagonal-walled launch silo bunker
    const siloX = 0;
    const siloZ = -0.18;

    const bunkerOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.30, 1.44, 0.68, 8), armorPrimary);
    bunkerOuter.rotation.y = Math.PI / 8;
    bunkerOuter.position.set(siloX, 0.62, siloZ);
    body.add(bunkerOuter);

    // Sloped armored collar ring
    const bunkerCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.28, 0.22, 8), armorHighlight);
    bunkerCollar.rotation.y = Math.PI / 8;
    bunkerCollar.position.set(siloX, 1.04, siloZ);
    body.add(bunkerCollar);

    // Flanking side armor banners (team-colored)
    for (const sx of [-1.20, 1.20]) {
        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 1.38), crimson);
        banner.position.set(sx, 0.66, siloZ);
        markTeam(banner);
        body.add(banner);
    }

    // Recessed glowing silo pit interior
    const siloPitWall = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.16, 16), darkSteel);
    siloPitWall.position.set(siloX, 1.08, siloZ);
    body.add(siloPitWall);

    const siloPitGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 16), siloGlow);
    siloPitGlow.position.set(siloX, 1.06, siloZ);
    body.add(siloPitGlow);

    // Split armored blast doors (hinged left & right across circular pit)
    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(siloX - 0.76, 1.14, siloZ);
    body.add(leftDoorPivot);

    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 1.32), armorHighlight);
    leftDoor.position.set(0.375, 0.04, 0.0);
    leftDoorPivot.add(leftDoor);

    const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 1.06), crimson);
    leftStripe.position.set(0.375, 0.11, 0.0);
    markTeam(leftStripe);
    leftDoorPivot.add(leftStripe);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(siloX + 0.76, 1.14, siloZ);
    body.add(rightDoorPivot);

    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 1.32), armorHighlight);
    rightDoor.position.set(-0.375, 0.04, 0.0);
    rightDoorPivot.add(rightDoor);

    const rightStripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 1.06), crimson);
    rightStripe.position.set(-0.375, 0.11, 0.0);
    markTeam(rightStripe);
    rightDoorPivot.add(rightStripe);

    // Glowing seam strip down center when blast doors are closed
    const seamStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.24), seamGlow);
    seamStrip.position.set(siloX, 1.21, siloZ);
    body.add(seamStrip);

    // Sleek tactical nuclear ICBM (retracted in idle, rising in active)
    const missileGroup = new THREE.Group();
    missileGroup.position.set(siloX, 0.30, siloZ);
    missileGroup.visible = false;
    body.add(missileGroup);

    const stage1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.62, 12), darkSteel);
    stage1.position.set(0, 0.31, 0);
    missileGroup.add(stage1);

    const stage2 = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.56, 12), silver);
    stage2.position.set(0, 0.88, 0);
    missileGroup.add(stage2);

    const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.44, 12), crimson);
    noseCone.position.set(0, 1.38, 0);
    missileGroup.add(noseCone);

    const finRing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.18, 4), metal);
    finRing.rotation.y = Math.PI / 4;
    finRing.position.set(0, 0.16, 0);
    missileGroup.add(finRing);

    const exhaustRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.20, 12), exhaustAmber);
    exhaustRing.position.set(0, -0.02, 0);
    missileGroup.add(exhaustRing);

    // South command control bunker annex with crimson glass slits
    const annex = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 0.72), armorPrimary);
    annex.position.set(0, 0.58, 1.26);
    body.add(annex);

    const annexRoof = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.10, 0.62), crimson);
    annexRoof.position.set(0, 0.94, 1.26);
    markTeam(annexRoof);
    body.add(annexRoof);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 0.10), glass);
    visor.position.set(0, 0.70, 1.62);
    body.add(visor);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.10), darkSteel);
    door.position.set(0, 0.40, 1.62);
    body.add(door);

    // Corner warning siren pylons & pulsing red beacons
    for (const sx of [-1.14, 1.14]) {
        for (const sz of [-1.32, 1.20]) {
            const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.52, 8), darkSteel);
            pylon.position.set(sx, 0.52, sz);
            body.add(pylon);

            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), sirenRed);
            beacon.position.set(sx, 0.84, sz);
            body.add(beacon);
        }
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 618);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.44, 1.26, -0.14, 0.48, false],
        [-0.64, 1.24, 0.16, 0.52, true],
        [0.14, 0.98, 1.24, 0.44, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 449);
    rubble.scale.set(0.92, 0.92, 0.90);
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
                            leftDoorPivot.rotation.z = 0;
                            rightDoorPivot.rotation.z = 0;
                            seamStrip.visible = true;
                            missileGroup.visible = false;
                            seamGlow.emissiveIntensity = 0.95 + Math.sin(phase) * 0.45;
                            sirenRed.emissiveIntensity = 1.3 + Math.sin(phase) * 0.5;
                            siloGlow.emissiveIntensity = 0.8;
                        } else if (mode === "active") {
                            leftDoorPivot.rotation.z = 1.48;
                            rightDoorPivot.rotation.z = -1.48;
                            seamStrip.visible = false;
                            missileGroup.visible = true;
                            const rise = 0.78 + (f / Math.max(1, total - 1)) * 0.34;
                            missileGroup.position.y = rise;
                            siloGlow.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.9;
                            exhaustAmber.emissiveIntensity = f % 2 === 1 ? 3.2 : 2.0;
                            sirenRed.emissiveIntensity = f % 2 === 0 ? 2.8 : 0.85;
                        } else {
                            leftDoorPivot.rotation.z = 0;
                            rightDoorPivot.rotation.z = 0;
                            seamStrip.visible = true;
                            missileGroup.visible = false;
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
