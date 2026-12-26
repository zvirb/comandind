/**
 * Faction A Advanced Guard Tower (GA-B11, sprite id `a-aa-site`, 1x1 tile).
 * DS02 UNCC aesthetic: fortified sandy-gold armored tower on angled steel
 * stanchions topped by a swivel turret mounting twin angled quad-cell
 * ground/anti-air missile pods flanking a central radar tracking pod,
 * team-colored armor shields & roof stripe, and compact ignition flashes.
 */
import {
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 411, seamCount: 3, rivetDensity: 0.9 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 412, seamCount: 2, rivetDensity: 0.7 });
    const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 413, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 414, roughness: 0.42, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 415, roughness: 0.55, metalness: 0.6 });
    const opticGlass = materials.createGlassMaterial(pal.accent || "#3BA4E8");
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#292D32");

    const flashMat = materials.createEmissiveMaterial("#FFCC44", 2.5);
    const beaconMat = materials.createEmissiveMaterial("#FF7722", 1.45);
    const tipMat = materials.createEmissiveMaterial("#E05336", 1.1);
    const emissiveMats = [flashMat, beaconMat, tipMat];
    const baseEmissiveIntensities = [2.5, 1.45, 1.1];

    const root = new THREE.Group();

    // Exact 1x1 concrete ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#63666A",
        curbColor: "#292D32",
        seed: 410
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Fortified concrete footing plinth with hazard rim
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 1.02), armorDark);
    plinth.position.set(0, 0.18, 0.0);
    body.add(plinth);

    const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.06, 1.04), hazardMat);
    hazardBand.position.set(0, 0.30, 0.0);
    body.add(hazardBand);

    // Four stout angled dark-steel stanchion legs
    for (const sx of [-0.30, 0.30]) {
        for (const sz of [-0.32, 0.32]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.88, 0.15), darkSteel);
            leg.position.set(sx, 0.66, sz);
            leg.rotation.z = sx > 0 ? 0.13 : -0.13;
            leg.rotation.x = sz > 0 ? -0.13 : 0.13;
            body.add(leg);
        }
    }

    // Armored central elevator / munitions core
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.50), armorPrimary);
    core.position.set(0, 0.64, 0.0);
    body.add(core);

    // Elevated armored turret deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.15, 0.88), metal);
    deck.position.set(0, 1.06, 0.0);
    body.add(deck);

    // Rotating missile turret head
    const turretPivot = new THREE.Group();
    turretPivot.position.set(0, 1.14, 0.0);
    body.add(turretPivot);

    // Central armored gunhouse / radar pedestal
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.52), armorPrimary);
    cab.position.set(0, 0.21, -0.02);
    turretPivot.add(cab);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 0.46), armorHighlight);
    roofStripe.position.set(0, 0.46, -0.02);
    markTeam(roofStripe);
    turretPivot.add(roofStripe);

    // Front cyan targeting visor
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.08), opticGlass);
    visor.position.set(0, 0.28, 0.25);
    turretPivot.add(visor);

    // Central rotating AA tracking radar pod
    const radarPivot = new THREE.Group();
    radarPivot.position.set(0, 0.54, -0.04);
    turretPivot.add(radarPivot);

    const radarStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.14, 8), darkSteel);
    radarStem.position.set(0, 0.05, 0);
    radarPivot.add(radarStem);

    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.13, 0.09), armorHighlight);
    radarBar.position.set(0, 0.16, 0.0);
    radarPivot.add(radarBar);

    const radarEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), beaconMat);
    radarEye.position.set(0, 0.16, 0.055);
    radarPivot.add(radarEye);

    // Twin angled quad-cell anti-air missile pods
    const flashes = [];
    for (const sx of [-0.31, 0.31]) {
        const podGroup = new THREE.Group();
        podGroup.position.set(sx, 0.28, 0.0);
        podGroup.rotation.x = -0.34; // pitched upward for AA engagement
        turretPivot.add(podGroup);

        // Support yoke
        const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.16), darkSteel);
        yoke.position.set(sx > 0 ? -0.09 : 0.09, -0.06, -0.04);
        podGroup.add(yoke);

        // Quad-cell launcher housing
        const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.40), armorPrimary);
        podGroup.add(podBody);

        // Team-colored outer armor shield
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.36), armorHighlight);
        shield.position.set(sx > 0 ? 0.13 : -0.13, 0.0, 0.0);
        markTeam(shield);
        podGroup.add(shield);

        // Dark missile face plate with 2x2 missile warhead tips
        const face = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.04), darkSteel);
        face.position.set(0, 0, 0.19);
        podGroup.add(face);

        for (const ox of [-0.05, 0.05]) {
            for (const oy of [-0.05, 0.05]) {
                const warhead = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.065, 6), tipMat);
                warhead.rotation.x = Math.PI / 2;
                warhead.position.set(ox, oy, 0.22);
                podGroup.add(warhead);
            }
        }

        // Compact active launch ignition flash
        const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), flashMat);
        flash.position.set(0, 0, 0.30);
        flash.visible = false;
        podGroup.add(flash);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.65, 418);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.14, 1.62, 0.04, 0.22, false],
        [-0.20, 1.24, 0.20, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 409);
    rubble.scale.set(0.86, 0.92, 0.88);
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
                            turretPivot.rotation.y = Math.sin(phase) * 0.22;
                            radarPivot.rotation.y = phase;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
                        } else if (mode === "active") {
                            turretPivot.rotation.y = Math.sin(phase) * 0.36;
                            radarPivot.rotation.y = phase * 2;
                            flashes[0].visible = f % 2 === 0;
                            flashes[1].visible = f % 2 === 1;
                            beaconMat.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.9;
                        } else {
                            turretPivot.rotation.y = 0;
                            radarPivot.rotation.y = 0;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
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
