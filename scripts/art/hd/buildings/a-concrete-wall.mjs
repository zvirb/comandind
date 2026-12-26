/**
 * Faction A Concrete Wall & Gate (GA-B16, sprite id `a-concrete-wall`, 1x1 tile).
 * DS02 UNCC aesthetic: exact 1x1 concrete pad supporting a heavy reinforced
 * concrete blast wall with flanking sloped sandy-gold armor buttresses, a
 * central recessed steel gate shutter, corner hazard bollards, team-colored
 * parapet crest shields, and amber gate status beacons.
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

    const concrete = materials.createArmorMaterial("#8C8E89", { seed: 461, seamCount: 3, rivetDensity: 0.22 });
    const concreteDark = materials.createArmorMaterial("#636662", { seed: 462, seamCount: 2, rivetDensity: 0.18 });
    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 463, seamCount: 2, rivetDensity: 0.6 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 464, seamCount: 2, rivetDensity: 0.5 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 465, roughness: 0.54, metalness: 0.64 });
    const gateSteel = materials.createMetalMaterial("#525860", { seed: 466, roughness: 0.42, metalness: 0.72 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const markerAmber = materials.createEmissiveMaterial("#FFA822", 1.5);
    const emissiveMats = [markerAmber];
    const baseEmissiveIntensities = [1.5];

    const root = new THREE.Group();

    // Exact 1x1 concrete ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6A64",
        curbColor: "#333432",
        seed: 460
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Base plinth across X inside ±0.46
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.10, 0.58), concreteDark);
    plinth.position.set(0, 0.08, 0.0);
    body.add(plinth);

    // Left and right heavy reinforced concrete blast piers flanking the gate bay
    for (const sx of [-0.30, 0.30]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 0.46), concrete);
        pier.position.set(sx, 0.38, 0.0);
        body.add(pier);

        // Sloped sandy-gold front & rear armor buttresses
        for (const sz of [-0.23, 0.23]) {
            const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.12), armorPrimary);
            buttress.position.set(sx, 0.30, sz);
            buttress.rotation.x = sz > 0 ? -0.26 : 0.26;
            body.add(buttress);
        }

        // Team-colored upper parapet shield band
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.50), armorHighlight);
        shield.position.set(sx, 0.66, 0.0);
        markTeam(shield);
        body.add(shield);

        // Top crenellation cap block
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.36), concreteDark);
        cap.position.set(sx, 0.74, 0.0);
        body.add(cap);
    }

    // Thick concrete overhead gate lintel connecting piers
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.42), concrete);
    lintel.position.set(0, 0.58, 0.0);
    body.add(lintel);

    const lintelHazard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.44), hazardMat);
    lintelHazard.position.set(0, 0.49, 0.0);
    body.add(lintelHazard);

    // Team-colored center crest plate atop gate lintel
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.46), armorHighlight);
    crest.position.set(0, 0.68, 0.0);
    markTeam(crest);
    body.add(crest);

    // Recessed dark-steel gate frame backing
    const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.40, 0.12), darkSteel);
    frameBack.position.set(0, 0.30, -0.06);
    body.add(frameBack);

    // Animated steel armored blast gate shutter (slides up/down in active mode)
    const shutter = new THREE.Group();
    shutter.position.set(0, 0.28, 0.02);
    body.add(shutter);

    const shutterPlate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.36, 0.14), gateSteel);
    shutter.add(shutterPlate);

    for (const ry of [-0.10, 0.0, 0.10]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.03, 0.16), darkSteel);
        rib.position.set(0, ry, 0.0);
        shutter.add(rib);
    }

    // Corner hazard bollards guarding gate approach on all four corners
    for (const sx of [-0.42, 0.42]) {
        for (const sz of [-0.28, 0.28]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.22, 6), hazardMat);
            bollard.position.set(sx, 0.18, sz);
            body.add(bollard);

            const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.04, 6), darkSteel);
            bCap.position.set(sx, 0.29, sz);
            body.add(bCap);
        }
    }

    // Amber status warning beacons atop both gate piers
    const beacons = [];
    for (const sx of [-0.30, 0.30]) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), markerAmber);
        beacon.position.set(sx, 0.81, 0.12);
        body.add(beacon);
        beacons.push(beacon);
    }

    // Scaffold, damage scorches, rubble (safe 1x1 scale)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.85, 468);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.10, 0.56, 0.12, 0.22, false],
        [-0.18, 0.38, 0.18, 0.24, true]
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
                            shutter.position.y = 0.28;
                            markerAmber.emissiveIntensity = 1.15 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            const lift = Math.sin((f / Math.max(1, total - 1)) * Math.PI);
                            shutter.position.y = 0.28 + lift * 0.16;
                            markerAmber.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.75;
                        } else {
                            shutter.position.y = 0.28;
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
