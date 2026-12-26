/**
 * Faction A Farmstead (GA-B18, sprite id `a-farm`, 3x3 tiles).
 * DS02 UNCC aesthetic: concrete-curbed 3x3 agro compound combining a sandy-gold
 * modular grain barn & ribbed grain silo on the west/north side, golden wheat
 * crop rows with a rotating irrigation sprinkler boom on the north-east, and a
 * fenced livestock pen with feed trough & cattle on the south-east.
 */
import {
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 481, seamCount: 3, rivetDensity: 0.7 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 482, seamCount: 2, rivetDensity: 0.55 });
    const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 483, seamCount: 2, rivetDensity: 0.45 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 484, roughness: 0.45, metalness: 0.65 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 485, roughness: 0.56, metalness: 0.55 });
    const silver = materials.createMetalMaterial("#C8C2AE", { seed: 486, roughness: 0.36, metalness: 0.72 });
    const soilMat = materials.createArmorMaterial("#4D3B2B", { seed: 487, seamCount: 1, rivetDensity: 0.0 });
    const wheatMat = materials.createArmorMaterial("#D9B24C", { seed: 488, seamCount: 2, rivetDensity: 0.0 });
    const wheatTipMat = materials.createArmorMaterial("#ECC866", { seed: 489, seamCount: 1, rivetDensity: 0.0 });
    const penMat = materials.createArmorMaterial("#6B5B45", { seed: 490, seamCount: 1, rivetDensity: 0.0 });
    const waterMat = materials.createGlassMaterial("#3BA4E8");
    const hideLight = materials.createArmorMaterial("#D9CFC0", { seed: 491, seamCount: 0, rivetDensity: 0.0 });
    const hideBrown = materials.createArmorMaterial("#6E4B32", { seed: 492, seamCount: 0, rivetDensity: 0.0 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#292D32");

    const lampAmber = materials.createEmissiveMaterial("#FFB238", 1.45);
    const mistCyan = materials.createEmissiveMaterial("#7CE0FF", 1.3);
    const emissiveMats = [lampAmber, mistCyan];
    const baseEmissiveIntensities = [1.45, 1.3];

    const root = new THREE.Group();

    // Exact 3x3 concrete-curbed compound plate (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6B65",
        curbColor: "#333432",
        seed: 480
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // --- West side: Sandy-gold modular grain barn & ribbed silo ---
    const barnX = -0.82;
    const barnZ = 0.24;

    const barnPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 2.38), armorDark);
    barnPlinth.position.set(barnX, 0.10, barnZ);
    body.add(barnPlinth);

    const barnBody = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.72, 2.18), armorPrimary);
    barnBody.position.set(barnX, 0.54, barnZ);
    body.add(barnBody);

    // East-facing barn cargo bay door with hazard bar
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.86), darkSteel);
    bayDoor.position.set(barnX + 0.49, 0.42, barnZ + 0.26);
    body.add(bayDoor);

    const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.96), hazardMat);
    doorBar.position.set(barnX + 0.49, 0.70, barnZ + 0.26);
    body.add(doorBar);

    // Pitched barn roof slabs with team-colored paint panels
    for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.10, 2.26), armorHighlight);
        slope.position.set(barnX + side * 0.26, 0.98, barnZ);
        slope.rotation.z = side * -0.34;
        markTeam(slope);
        body.add(slope);
    }

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 2.30), metal);
    ridge.position.set(barnX, 1.09, barnZ);
    body.add(ridge);

    // Work light over barn bay door
    const bayLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lampAmber);
    bayLamp.position.set(barnX + 0.54, 0.80, barnZ + 0.26);
    body.add(bayLamp);

    // Tall ribbed cylindrical grain silo on north-west corner
    const siloX = -0.84;
    const siloZ = -1.24;

    const siloBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.16, 14), armorDark);
    siloBase.position.set(siloX, 0.10, siloZ);
    body.add(siloBase);

    const siloBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.18, 14), silver);
    siloBody.position.set(siloX, 0.76, siloZ);
    body.add(siloBody);

    const siloBand = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.16, 14), armorHighlight);
    siloBand.position.set(siloX, 1.10, siloZ);
    markTeam(siloBand);
    body.add(siloBand);

    const siloDome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), armorPrimary);
    siloDome.position.set(siloX, 1.35, siloZ);
    body.add(siloDome);

    // Small rooftop ventilation turbine on silo top
    const turbinePivot = new THREE.Group();
    turbinePivot.position.set(siloX, 1.82, siloZ);
    body.add(turbinePivot);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 8), darkSteel);
    turbinePivot.add(hub);

    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const vane = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.08), metal);
        vane.rotation.y = a;
        vane.position.set(Math.cos(a) * 0.18, 0.02, Math.sin(a) * 0.18);
        turbinePivot.add(vane);
    }

    // --- North-east side: Golden wheat plot & rotating sprinkler boom ---
    const plotX = 0.56;
    const plotZ = -0.82;

    const soilBed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 1.68), soilMat);
    soilBed.position.set(plotX, 0.07, plotZ);
    body.add(soilBed);

    // 5 raised golden wheat crop rows
    for (let r = 0; r < 5; r++) {
        const rz = plotZ - 0.62 + r * 0.31;
        const row = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.18, 0.19), wheatMat);
        row.position.set(plotX, 0.19, rz);
        body.add(row);
        const crest = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.13), wheatTipMat);
        crest.position.set(plotX, 0.30, rz);
        body.add(crest);
    }

    // Central rotating irrigation sprinkler boom
    const sprinklerPivot = new THREE.Group();
    sprinklerPivot.position.set(plotX, 0.44, plotZ);
    body.add(sprinklerPivot);

    const spMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.36, 8), darkSteel);
    spMast.position.set(0, -0.14, 0);
    sprinklerPivot.add(spMast);

    const spBoom = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.045, 0.055), metal);
    spBoom.position.set(0, 0.06, 0);
    sprinklerPivot.add(spBoom);

    const mistNodes = [];
    for (const mx of [-0.52, -0.26, 0.26, 0.52]) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mistCyan);
        m.position.set(mx, 0.0, 0.0);
        m.visible = false;
        sprinklerPivot.add(m);
        mistNodes.push(m);
    }

    // --- South-east side: Fenced livestock pen with feed trough & cattle ---
    const penX = 0.56;
    const penZ = 0.94;

    const penFloor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.48), penMat);
    penFloor.position.set(penX, 0.06, penZ);
    body.add(penFloor);

    // Metal perimeter fence rails
    const fencePosts = [
        [penX - 0.70, penZ - 0.70], [penX + 0.70, penZ - 0.70],
        [penX - 0.70, penZ + 0.70], [penX + 0.70, penZ + 0.70],
        [penX, penZ + 0.70], [penX + 0.70, penZ]
    ];
    for (const [fx, fz] of fencePosts) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.30, 0.065), darkSteel);
        post.position.set(fx, 0.20, fz);
        body.add(post);
    }
    const northRail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), metal);
    northRail.position.set(penX, 0.28, penZ - 0.70);
    body.add(northRail);
    const southRail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), metal);
    southRail.position.set(penX, 0.28, penZ + 0.70);
    body.add(southRail);
    const eastRail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.42), metal);
    eastRail.position.set(penX + 0.70, 0.28, penZ);
    body.add(eastRail);
    const westRail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.42), metal);
    westRail.position.set(penX - 0.70, 0.28, penZ);
    body.add(westRail);

    // Water & feed trough
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.22), darkSteel);
    trough.position.set(penX + 0.20, 0.16, penZ - 0.44);
    body.add(trough);
    const water = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.16), waterMat);
    water.position.set(penX + 0.20, 0.23, penZ - 0.44);
    body.add(water);

    // Low shade awning on south-east corner
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.48), armorPrimary);
    awning.position.set(penX + 0.40, 0.46, penZ + 0.44);
    body.add(awning);

    // Two stylized cattle figures (crisp readable livestock silhouettes)
    const addCow = (cx, cz, rot, hideMat) => {
        const cow = new THREE.Group();
        cow.position.set(cx, 0.20, cz);
        cow.rotation.y = rot;
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.16), hideMat);
        cow.add(torso);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), hideMat);
        head.position.set(0.20, 0.05, 0);
        cow.add(head);
        body.add(cow);
    };
    addCow(penX - 0.20, penZ + 0.08, 0.35, hideLight);
    addCow(penX + 0.14, penZ + 0.18, -0.55, hideBrown);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.95, 498);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.80, 1.08, 0.20, 0.42, false],
        [0.44, 0.36, -0.64, 0.48, true],
        [-0.82, 1.38, -1.20, 0.38, true]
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
                            turbinePivot.rotation.y = phase;
                            sprinklerPivot.rotation.y = phase * 0.5;
                            for (const m of mistNodes) m.visible = false;
                        } else if (mode === "active") {
                            turbinePivot.rotation.y = phase * 2;
                            sprinklerPivot.rotation.y = phase * 2;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.0;
                            for (let i = 0; i < mistNodes.length; i++) {
                                mistNodes[i].visible = (i + f) % 2 === 0;
                            }
                        } else {
                            turbinePivot.rotation.y = 0;
                            sprinklerPivot.rotation.y = 0;
                            for (const m of mistNodes) m.visible = false;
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
