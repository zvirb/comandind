/**
 * Faction B 1950s NALF Radio Listening Post (GB-W08, sprite id `b-1950-listening-post`, 2x2 tiles).
 * Real-world inspiration: 1947-1956 radio direction-finding (DF) stations.
 * Completely distinct from UNCC's concrete bunker + curved open-mesh early-warning radar.
 * STRICTLY NO radar dish: hears enemy radio with wire aerials & a small rotating DF wire loop.
 * - Dusty 2x2 packed-earth desert pad with weathered mud-brick hut (NW) featuring projecting
 *   timber roof beams, dark doorway curtain, warm dim radio window, and sloped canvas sunshade
 *   carrying a bold team-marked stripe band.
 * - Parked 1950s enclosed box radio truck/van (SE) with cab, windshield, rubber wheels, roof vent,
 *   team-marked signal-box panel, and power/signal cable snaking to the hut.
 * - Three thin guyed steel aerial poles (apex <= 1.68 inside `headroomTiles: 1.8`) with porcelain
 *   insulators, taut ground-staked guy-wires, and long dipole wire aerials strung overhead.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const mudBrick = materials.createArmorMaterial("#9F8159", { seed: 2851, seamCount: 4, rivetDensity: 0.04 });
    const adobeBase = materials.createArmorMaterial("#7D6342", { seed: 2852, seamCount: 3, rivetDensity: 0.03 });
    const canvasTan = materials.createArmorMaterial("#B09A70", { seed: 2853, seamCount: 2, rivetDensity: 0.04 });
    const timber = materials.createArmorMaterial("#6B4E33", { seed: 2854, seamCount: 2, rivetDensity: 0.03 });
    const truckKhaki = materials.createArmorMaterial("#787054", { seed: 2855, seamCount: 3, rivetDensity: 0.24 });
    const truckRust = materials.createArmorMaterial("#5D4A3A", { seed: 2856, seamCount: 2, rivetDensity: 0.20 });
    const darkSteel = materials.createMetalMaterial("#2B2E32", { seed: 2857, roughness: 0.58, metalness: 0.68 });
    const wireMat = materials.createMetalMaterial("#22252A", { seed: 2858, roughness: 0.62, metalness: 0.55 });
    const insulatorMat = materials.createArmorMaterial("#ECE8DC", { seed: 2859, seamCount: 0, rivetDensity: 0.0 });
    const rubber = materials.createArmorMaterial("#1E2022", { seed: 2860, seamCount: 0, rivetDensity: 0.0 });
    const cabGlass = new THREE.MeshStandardMaterial({ color: "#4E6674", roughness: 0.22, metalness: 0.42 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2861, seamCount: 1, rivetDensity: 0.06 });
    const sandbagMat = materials.createArmorMaterial("#A2906C", { seed: 2862, seamCount: 1, rivetDensity: 0.0 });

    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.40);
    const txBeacon = materials.createEmissiveMaterial("#FF8F33", 1.65);
    const emissiveMats = [lampAmber, txBeacon];
    const baseEmissiveIntensities = [1.40, 1.65];

    const upVec = new THREE.Vector3(0, 1, 0);
    const addWire = (parent, a, b, radius = 0.011, mat = wireMat) => {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const diff = vb.clone().sub(va);
        const len = diff.length();
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
        seg.position.copy(va.add(vb).multiplyScalar(0.5));
        seg.quaternion.setFromUnitVectors(upVec, diff.normalize());
        parent.add(seg);
        return seg;
    };

    const root = new THREE.Group();

    // Dusty 2x2 packed-earth desert pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#9B8662",
        curbColor: "#504230",
        seed: 2850
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Mud-Brick Hut (North-West Corner) ---
    const hutX = -0.34;
    const hutZ = -0.44;
    const hutW = 1.04;
    const hutD = 1.18;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.08, 0.16, hutD + 0.08), adobeBase);
    plinth.position.set(hutX, 0.14, hutZ);
    body.add(plinth);

    const hutWalls = new THREE.Mesh(new THREE.BoxGeometry(hutW, 0.56, hutD), mudBrick);
    hutWalls.position.set(hutX, 0.50, hutZ);
    body.add(hutWalls);

    // Low mud-brick roof parapet & protruding desert timber roof-beam ends
    for (const side of [-1, 1]) {
        const pNS = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.04, 0.11, 0.10), mudBrick);
        pNS.position.set(hutX, 0.82, hutZ + side * (hutD * 0.5 - 0.03));
        body.add(pNS);
        const pEW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, hutD - 0.10), mudBrick);
        pEW.position.set(hutX + side * (hutW * 0.5 - 0.03), 0.82, hutZ);
        body.add(pEW);
    }
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(hutW - 0.14, 0.05, hutD - 0.14), adobeBase);
    roofDeck.position.set(hutX, 0.78, hutZ);
    body.add(roofDeck);
    for (const bz of [-0.36, 0.0, 0.36]) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, hutW + 0.20, 6), timber);
        beam.rotation.z = Math.PI * 0.5;
        beam.position.set(hutX, 0.73, hutZ + bz);
        body.add(beam);
    }

    // Dark doorway curtain & dim warm radio lamp window on south/east walls
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.04), truckRust);
    curtain.position.set(hutX - 0.16, 0.40, hutZ + hutD * 0.5 + 0.01);
    body.add(curtain);
    const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.04), lampAmber);
    sWin.position.set(hutX + 0.26, 0.48, hutZ + hutD * 0.5 + 0.01);
    body.add(sWin);
    const eWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.30), lampAmber);
    eWin.position.set(hutX + hutW * 0.5 + 0.01, 0.48, hutZ + 0.16);
    body.add(eWin);

    // Sloped canvas sunshade awning over south doorway with bold team-marked stripe
    const awningGroup = new THREE.Group();
    awningGroup.position.set(hutX, 0.66, hutZ + hutD * 0.5 + 0.24);
    awningGroup.rotation.x = 0.22;
    body.add(awningGroup);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.02, 0.035, 0.54), canvasTan);
    awningGroup.add(awning);
    const teamBand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.042, 0.55), teamRed);
    teamBand.position.set(0.18, 0.005, 0);
    markTeam(teamBand);
    awningGroup.add(teamBand);
    for (const px of [-0.46, 0.46]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.54, 6), timber);
        pole.position.set(hutX + px, 0.33, hutZ + hutD * 0.5 + 0.46);
        body.add(pole);
    }

    // Small rotating radio direction-finding (DF) wire loop on hut roof (NOT a radar dish!)
    const dfGroup = new THREE.Group();
    dfGroup.position.set(hutX + 0.18, 0.88, hutZ - 0.18);
    body.add(dfGroup);
    const dfMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.36, 8), darkSteel);
    dfMast.position.set(0, 0.18, 0);
    dfGroup.add(dfMast);
    const dfLoop1 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 6, 8), darkSteel);
    dfLoop1.position.set(0, 0.48, 0);
    dfGroup.add(dfLoop1);
    const dfLoop2 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 6, 8), wireMat);
    dfLoop2.rotation.y = Math.PI * 0.5;
    dfLoop2.position.set(0, 0.48, 0);
    dfGroup.add(dfLoop2);

    // --- Parked 1950s Enclosed Box Radio Truck / Van (South-East Pad) ---
    const van = new THREE.Group();
    van.position.set(0.42, 0.06, 0.56);
    van.rotation.y = -0.22;
    body.add(van);

    // Signal cabin box
    const vanBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.72), truckKhaki);
    vanBox.position.set(0, 0.36, -0.14);
    van.add(vanBox);
    const vanRoof = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.74), truckRust);
    vanRoof.position.set(0, 0.59, -0.14);
    van.add(vanRoof);
    const roofVent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.22), darkSteel);
    roofVent.position.set(0, 0.64, -0.18);
    van.add(roofVent);
    // Bold team-marked side panel patch on signal van
    for (const side of [-1, 1]) {
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.20, 0.34), teamRed);
        patch.position.set(side * 0.285, 0.38, -0.14);
        markTeam(patch);
        van.add(patch);
    }
    const vanSlit = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.10, 0.22), lampAmber);
    vanSlit.position.set(-0.285, 0.45, 0.02);
    van.add(vanSlit);

    // Truck cab & nose facing south-west (+z local)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.36, 0.28), truckKhaki);
    cab.position.set(0, 0.32, 0.32);
    van.add(cab);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.26), truckRust);
    hood.position.set(0, 0.24, 0.54);
    van.add(hood);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.04), cabGlass);
    windshield.position.set(0, 0.40, 0.46);
    van.add(windshield);
    // 4 rubber tires touching pad
    for (const wx of [-0.27, 0.27]) {
        for (const wz of [-0.28, 0.44]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.09, 12), rubber);
            wheel.rotation.z = Math.PI * 0.5;
            wheel.position.set(wx, 0.125, wz);
            van.add(wheel);
        }
    }
    // Thin signal cable snaking from radio van back to mud-brick hut
    addWire(body, [0.22, 0.16, 0.24], [-0.02, 0.10, 0.14], 0.018, rubber);
    addWire(body, [-0.02, 0.10, 0.14], [-0.14, 0.22, 0.12], 0.018, rubber);

    // --- Three Thin Guyed Wire Aerial Poles + Long Dipole Wire Aerials ---
    const masts = [
        { x: 0.78, z: -1.04, h: 1.56, anchors: [[0.92, 0.08, -0.46], [0.26, 0.08, -1.24]] },
        { x: -0.78, z: 0.96, h: 1.44, anchors: [[-0.22, 0.08, 1.24], [-0.92, 0.08, 0.40]] },
        { x: -0.80, z: -1.08, h: 1.50, anchors: [[-0.92, 0.08, -0.52], [-0.30, 0.08, -1.26]] }
    ];
    for (const m of masts) {
        const footing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.14), timber);
        footing.position.set(m.x, 0.10, m.z);
        body.add(footing);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, m.h, 8), darkSteel);
        pole.position.set(m.x, 0.08 + m.h * 0.5, m.z);
        body.add(pole);
        // White porcelain insulator cap near top
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 8), insulatorMat);
        ins.position.set(m.x, m.h + 0.02, m.z);
        body.add(ins);
        // Guy-wires staked to ground
        for (const anc of m.anchors) {
            addWire(body, [m.x, m.h - 0.16, m.z], anc, 0.008, wireMat);
            const stake = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.045), timber);
            stake.position.set(anc[0], 0.09, anc[2]);
            body.add(stake);
        }
    }

    // Long horizontal/sloping dipole aerial wires strung between the 3 thin poles
    const t0 = [masts[0].x, masts[0].h + 0.02, masts[0].z];
    const t1 = [masts[1].x, masts[1].h + 0.02, masts[1].z];
    const t2 = [masts[2].x, masts[2].h + 0.02, masts[2].z];
    addWire(body, t0, t2, 0.010, wireMat);
    addWire(body, t2, t1, 0.010, wireMat);
    addWire(body, t0, t1, 0.010, wireMat);
    // Feed-down lead wire from center aerial into hut roof
    addWire(body, [0.0, 1.48, -0.04], [hutX + 0.24, 0.86, hutZ + 0.20], 0.009, wireMat);

    // Blinking amber DF/transmitter warning lamp on NE mast tip (apex <= 1.70)
    const txLamp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), txBeacon);
    txLamp.position.set(masts[0].x, masts[0].h + 0.10, masts[0].z);
    body.add(txLamp);

    // Sandbags & olive crate beside NE mast/hut
    for (const [sx, sy, sz, ry] of [
        [0.42, 0.13, -0.66, 0.2],
        [0.54, 0.13, -0.52, -0.35],
        [0.48, 0.22, -0.58, 0.1]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.14), sandbagMat);
        bag.position.set(sx, sy, sz);
        bag.rotation.y = ry;
        body.add(bag);
    }

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.75, 2863);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hutX - 0.16, 0.86, hutZ - 0.18, 0.30, false],
        [0.36, 0.66, 0.44, 0.28, false],
        [hutX + 0.20, 0.86, hutZ + 0.18, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2864);
    rubble.scale.set(0.90, 0.86, Math.min(0.86, (fullD - 0.08) / fullD));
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
                        if (mode === "active") {
                            dfGroup.rotation.y = phase;
                            txBeacon.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.65;
                            lampAmber.emissiveIntensity = 1.40 + 0.28 * Math.sin(phase);
                        } else if (mode === "idle") {
                            dfGroup.rotation.y = 0.40;
                            txBeacon.emissiveIntensity = 1.65;
                            lampAmber.emissiveIntensity = 1.40;
                        } else {
                            dfGroup.rotation.y = 0.40;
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
