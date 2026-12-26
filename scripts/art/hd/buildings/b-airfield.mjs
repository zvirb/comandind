/**
 * Faction B Helipad (GB-B13, sprite id `b-airfield`, 3x2 tiles).
 * DS02 NALF aesthetic: exact 3x2 lightened slate/obsidian armored apron with an
 * octagonal stealth landing deck, recessed crimson approach beacons, team-colored
 * chevron strips & bunker roof plates, angled stealth control bunker with twin
 * fuel pods, and a rotating sensor mast.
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

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 601, seamCount: 3, rivetDensity: 0.7 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 602, seamCount: 3, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 603, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 604, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 605, roughness: 0.4, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 606, roughness: 0.52, metalness: 0.6 });
    const deckMat = materials.createArmorMaterial("#353941", { seed: 607, seamCount: 2, rivetDensity: 0.25 });
    const glass = materials.createGlassMaterial("#E03B2E");
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const beaconRed = materials.createEmissiveMaterial("#FF3322", 1.6);
    const deflectorGlow = materials.createEmissiveMaterial("#FF6622", 1.35);
    const approachMats = [];
    const emissiveMats = [beaconRed, deflectorGlow];
    const baseEmissiveIntensities = [1.6, 1.35];

    const root = new THREE.Group();

    // Exact 3x2 obsidian/slate ground plate (144x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 600
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~2.828

    // --- East half: Octagonal armored stealth landing deck ---
    const padX = 0.50;
    const padZ = 0.04;

    const padBase = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, 0.14, 8), armorPrimary);
    padBase.rotation.y = Math.PI / 8;
    padBase.position.set(padX, 0.10, padZ);
    body.add(padBase);

    const padSurface = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.80, 0.06, 8), deckMat);
    padSurface.rotation.y = Math.PI / 8;
    padSurface.position.set(padX, 0.18, padZ);
    body.add(padSurface);

    // Octagonal brushed metallic reticle ring + central landing diamond
    const reticleRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.036, 6, 8), armorHighlight);
    reticleRing.rotation.x = Math.PI / 2;
    reticleRing.rotation.z = Math.PI / 8;
    reticleRing.position.set(padX, 0.215, padZ);
    body.add(reticleRing);

    const centerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.28), deflectorGlow);
    centerGlow.rotation.y = Math.PI / 4;
    centerGlow.position.set(padX, 0.205, padZ);
    body.add(centerGlow);

    const centerCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.18), darkSteel);
    centerCap.rotation.y = Math.PI / 4;
    centerCap.position.set(padX, 0.215, padZ);
    body.add(centerCap);

    // Team-colored angled chevron approach strips north & south of deck
    for (const sz of [-0.94, 0.94]) {
        const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 0.18), crimson);
        chevron.position.set(padX, 0.15, padZ + sz);
        markTeam(chevron);
        body.add(chevron);

        for (const sx of [-0.36, 0.36]) {
            const wing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.14), crimson);
            wing.position.set(padX + sx, 0.215, padZ + sz * 0.66);
            wing.rotation.y = (sz > 0 ? 1 : -1) * (sx > 0 ? -0.45 : 0.45);
            markTeam(wing);
            body.add(wing);
        }
    }

    // 6 perimeter crimson approach marker lights (chasing in active state)
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const m = materials.createEmissiveMaterial("#FF3B2A", 1.25);
        approachMats.push(m);
        emissiveMats.push(m);
        baseEmissiveIntensities.push(1.25);

        const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 0.11, 6), darkSteel);
        socket.position.set(padX + Math.cos(ang) * 0.86, 0.17, padZ + Math.sin(ang) * 0.86);
        body.add(socket);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), m);
        bulb.position.set(padX + Math.cos(ang) * 0.86, 0.24, padZ + Math.sin(ang) * 0.86);
        body.add(bulb);
    }

    // Hazard strip dividing landing deck from stealth bunker
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.48), hazardMat);
    divider.position.set(-0.44, 0.08, padZ);
    body.add(divider);

    // --- West half: Angled stealth control bunker & twin fuel pods ---
    const bayX = -0.96;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.18, fullD * 0.82), armorDark);
    plinth.position.set(bayX, 0.12, 0.0);
    body.add(plinth);

    const bunker = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.66, fullD * 0.72), armorPrimary);
    bunker.position.set(bayX, 0.54, 0.0);
    body.add(bunker);

    // Sloped stealth upper armor shoulders
    for (const sz of [-0.76, 0.76]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.24, 0.42), armorHighlight);
        slope.position.set(bayX, 0.88, sz);
        slope.rotation.x = sz > 0 ? 0.30 : -0.30;
        body.add(slope);
    }

    // Team-colored bunker roof plate
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.11, 1.32), crimson);
    roofPlate.position.set(bayX, 0.94, 0.0);
    markTeam(roofPlate);
    body.add(roofPlate);

    // East-facing recessed service bay door with blast lip
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.82), darkSteel);
    bayDoor.position.set(bayX + 0.42, 0.42, 0.18);
    body.add(bayDoor);

    const doorLip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.92), hazardMat);
    doorLip.position.set(bayX + 0.43, 0.68, 0.18);
    body.add(doorLip);

    // Elevated angled stealth control pod on NW corner
    const ctrlPod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.46, 6), armorPrimary);
    ctrlPod.position.set(bayX - 0.06, 1.22, -0.56);
    body.add(ctrlPod);

    const ctrlVisor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.34), glass);
    ctrlVisor.position.set(bayX - 0.02, 1.28, -0.56);
    body.add(ctrlVisor);

    const ctrlCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.09, 6), crimson);
    ctrlCap.position.set(bayX - 0.06, 1.48, -0.56);
    markTeam(ctrlCap);
    body.add(ctrlCap);

    // Rotating stealth sensor mast on top of control pod
    const radarPivot = new THREE.Group();
    radarPivot.position.set(bayX - 0.06, 1.54, -0.56);
    body.add(radarPivot);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.22, 6), darkSteel);
    mast.position.set(0, 0.11, 0);
    radarPivot.add(mast);

    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.07), metal);
    radarBar.position.set(0, 0.24, 0);
    radarPivot.add(radarBar);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), beaconRed);
    beacon.position.set(0, 0.34, 0);
    radarPivot.add(beacon);

    // Twin horizontal armored fuel pods on SW bunker roof
    for (const tz of [0.42, 0.72]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.56, 8), armorHighlight);
        pod.rotation.z = Math.PI / 2;
        pod.position.set(bayX, 1.12, tz);
        body.add(pod);
        for (const ox of [-0.26, 0.26]) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.06, 8), darkSteel);
            band.rotation.z = Math.PI / 2;
            band.position.set(bayX + ox, 1.12, tz);
            body.add(band);
        }
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.85, 608);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.86, 1.05, 0.10, 0.40, false],
        [0.44, 0.26, 0.18, 0.52, true],
        [-0.92, 1.48, -0.52, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 439);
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
                            radarPivot.rotation.y = phase;
                            beaconRed.emissiveIntensity = 1.25 + Math.sin(phase) * 0.45;
                            deflectorGlow.emissiveIntensity = 1.0 + Math.sin(phase) * 0.35;
                            for (let i = 0; i < approachMats.length; i++) {
                                approachMats[i].emissiveIntensity = 0.85 + Math.sin(phase + i * 0.9) * 0.3;
                            }
                        } else if (mode === "active") {
                            radarPivot.rotation.y = phase * 2;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.5 : 0.9;
                            deflectorGlow.emissiveIntensity = f % 2 === 1 ? 2.4 : 1.1;
                            for (let i = 0; i < approachMats.length; i++) {
                                const lit = (i % 3) === (f % 3);
                                approachMats[i].emissiveIntensity = lit ? 2.8 : 0.45;
                            }
                        } else {
                            radarPivot.rotation.y = 0;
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
