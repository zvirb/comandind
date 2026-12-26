/**
 * Faction A Helipad (GA-B13, sprite id `a-airfield`, 3x2 tiles).
 * DS02 UNCC aesthetic: concrete 3x2 apron with a raised circular yellow-striped
 * "H" VTOL landing pad on the east side, sandy-gold control & refuel hangar bay
 * with twin fuel tanks, comms mast, rotating radar dish, and chasing perimeter
 * landing lights on the west side.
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 431, seamCount: 3, rivetDensity: 0.85 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 432, seamCount: 2, rivetDensity: 0.65 });
    const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 433, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 434, roughness: 0.44, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 435, roughness: 0.55, metalness: 0.58 });
    const asphalt = materials.createArmorMaterial("#353940", { seed: 436, seamCount: 1, rivetDensity: 0.1 });
    const markingYellow = materials.createArmorMaterial("#E5B82E", { seed: 437, seamCount: 1, rivetDensity: 0.0 });
    const glass = materials.createGlassMaterial(pal.accent || "#3BA4E8");
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#292D32");

    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.55);
    const lzGreen = materials.createEmissiveMaterial("#55EE88", 1.35);
    const lzMats = [];
    const emissiveMats = [beaconAmber, lzGreen];
    const baseEmissiveIntensities = [1.55, 1.35];

    const root = new THREE.Group();

    // Exact 3x2 concrete apron (144x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#65686D",
        curbColor: "#2B2E33",
        seed: 430
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~2.828

    // --- East half: Raised circular VTOL "H" landing pad ---
    const padX = 0.50;
    const padZ = 0.06;

    const padDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.94, 0.14, 24), asphalt);
    padDeck.position.set(padX, 0.10, padZ);
    body.add(padDeck);

    // Outer yellow safety ring on pad deck
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.042, 6, 28), markingYellow);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.set(padX, 0.175, padZ);
    body.add(outerRing);

    // Crisp yellow "H" marking
    const hMat = markingYellow;
    const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.72), hMat);
    hLeft.position.set(padX - 0.24, 0.18, padZ);
    body.add(hLeft);
    const hRight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.72), hMat);
    hRight.position.set(padX + 0.24, 0.18, padZ);
    body.add(hRight);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.13), hMat);
    hBar.position.set(padX, 0.18, padZ);
    body.add(hBar);

    // Team-colored bumper trim shields north & south of the landing pad
    for (const sz of [-0.98, 0.98]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.16), armorHighlight);
        trim.position.set(padX, 0.14, padZ + sz);
        markTeam(trim);
        body.add(trim);
    }

    // Perimeter landing-zone lights (chasing sequence in active state)
    const lzMeshes = [];
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const m = materials.createEmissiveMaterial("#66FF99", 1.25);
        lzMats.push(m);
        emissiveMats.push(m);
        baseEmissiveIntensities.push(1.25);

        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.12, 8), darkSteel);
        housing.position.set(padX + Math.cos(ang) * 0.86, 0.16, padZ + Math.sin(ang) * 0.86);
        body.add(housing);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), m);
        bulb.position.set(padX + Math.cos(ang) * 0.86, 0.24, padZ + Math.sin(ang) * 0.86);
        body.add(bulb);
        lzMeshes.push(bulb);
    }

    // Approach hazard strip linking hangar bay to landing pad
    const apronBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.38), hazardMat);
    apronBar.position.set(-0.44, 0.08, padZ);
    body.add(apronBar);

    // --- West half: Sandy-gold control & refuel hangar bay ---
    const bayX = -0.96;

    const bayPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.18, fullD * 0.80), armorDark);
    bayPlinth.position.set(bayX, 0.12, 0.0);
    body.add(bayPlinth);

    const bayBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, fullD * 0.72), armorPrimary);
    bayBody.position.set(bayX, 0.56, 0.0);
    body.add(bayBody);

    // Hangar service bay recessed door facing east toward landing pad
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.86), darkSteel);
    bayDoor.position.set(bayX + 0.42, 0.44, 0.20);
    body.add(bayDoor);

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.96), hazardMat);
    doorHeader.position.set(bayX + 0.42, 0.72, 0.20);
    body.add(doorHeader);

    // Team-colored hangar roof plates
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, fullD * 0.64), armorHighlight);
    roofPlate.position.set(bayX, 0.97, 0.0);
    markTeam(roofPlate);
    body.add(roofPlate);

    // Steel structural roof ribs
    for (const rz of [-0.62, 0.0, 0.62]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.12), metal);
        rib.position.set(bayX, 0.98, rz);
        body.add(rib);
    }

    // Elevated flight-control cab on NW corner of hangar
    const ctrlCab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.56), armorPrimary);
    ctrlCab.position.set(bayX - 0.08, 1.24, -0.58);
    body.add(ctrlCab);

    const ctrlVisor = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.16, 0.42), glass);
    ctrlVisor.position.set(bayX - 0.06, 1.28, -0.58);
    body.add(ctrlVisor);

    const ctrlRoof = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.52), armorHighlight);
    ctrlRoof.position.set(bayX - 0.08, 1.50, -0.58);
    markTeam(ctrlRoof);
    body.add(ctrlRoof);

    // Rotating radar dish on top of control cab
    const radarPivot = new THREE.Group();
    radarPivot.position.set(bayX - 0.08, 1.56, -0.58);
    body.add(radarPivot);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.22, 8), darkSteel);
    mast.position.set(0, 0.11, 0);
    radarPivot.add(mast);

    const dish = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), metal);
    dish.position.set(0, 0.24, 0);
    radarPivot.add(dish);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), beaconAmber);
    beacon.position.set(0, 0.34, 0);
    radarPivot.add(beacon);

    // Twin refuel tanks flanking south-west corner of hangar
    for (const tz of [0.46, 0.78]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.48, 10), armorHighlight);
        tank.position.set(bayX + 0.04, 1.22, tz);
        body.add(tank);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 10), darkSteel);
        cap.position.set(bayX + 0.04, 1.46, tz);
        body.add(cap);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.85, 438);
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
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.45;
                            for (let i = 0; i < lzMats.length; i++) {
                                lzMats[i].emissiveIntensity = 0.85 + Math.sin(phase + i * 0.8) * 0.3;
                            }
                        } else if (mode === "active") {
                            radarPivot.rotation.y = phase * 2;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.9;
                            for (let i = 0; i < lzMats.length; i++) {
                                const lit = (i % 3) === (f % 3);
                                lzMats[i].emissiveIntensity = lit ? 2.8 : 0.5;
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
