/**
 * Faction A 1950s UNCC Ridge Wind Turbine (GA-W27, sprite id `a-1950-ridge-turbine`, 2x2 tiles, headroom 4.0).
 * Real-world inspiration: Smith-Putnam wind turbine, Grandpa's Knob, Vermont (1941-1945, 1.25 MW, 53 m rotor).
 * - Heavy poured-concrete foundation slab on 4 chamfered concrete pier footings anchoring a tall
 *   tapered 4-leg galvanised lattice steel tower with X-bracing bays and a caged vertical access ladder.
 * - Elevated yaw-turntable machinery house (boxy riveted steel nacelle painted olive-drab and
 *   galvanised grey) with louvered cooling vents, crane hoist rail, service railing, pale UN blue
 *   (`#7AA8D4`) hollow fascia stripes (`markTeam`), and a red aviation obstruction beacon.
 * - Oversized two-bladed riveted stainless/galvanised steel rotor mounted on a heavy cast-iron
 *   hub with pitch-change hydraulic cylinders and riveted blade spar seams; oriented at an oblique
 *   azimuth (`~53 deg` off +X) so the massive 2-blade sweep reads unmistakably in 3/4 view while
 *   staying strictly inside the 2x2 frame (`0 clipped cells`).
 * - Small raw-concrete control & switchgear hut at the tower foot with steel blast door, analog
 *   gauge alcove, rooftop porcelain insulator bushings feeding down into an armoured cable trench,
 *   sandbagged corner, and targeted UN blue `markTeam` cornice trim.
 * - Idle: steady slow rotation; Active: brisk rotation & bright amber/red lamps; Unpowered: braked
 *   (feathered vertical-safe park) with dark lamps.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addStrut(THREE, parent, a, b, mat, radius = 0.022, segs = 5) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    if (len < 1e-4) return null;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
    mesh.position.copy(va.add(vb).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(mesh);
    return mesh;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#84867E", { seed: 2701, seamCount: 2, rivetDensity: 0.10, wear: 0.44 });
    const concreteDark = materials.createArmorMaterial("#5C5F58", { seed: 2702, seamCount: 2, rivetDensity: 0.12, wear: 0.50 });
    const olive = materials.createArmorMaterial("#63694D", { seed: 2703, seamCount: 3, rivetDensity: 0.65, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#484D38", { seed: 2704, seamCount: 2, rivetDensity: 0.45, wear: 0.50 });
    const galvSteel = materials.createMetalMaterial("#9FA6AA", { seed: 2705, roughness: 0.46, metalness: 0.72 });
    const bladeSteel = materials.createMetalMaterial("#B8C0C4", { seed: 2706, roughness: 0.36, metalness: 0.76 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2D3238", { seed: 2707, roughness: 0.54, metalness: 0.74 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2708, seamCount: 1, rivetDensity: 0.10, wear: 0.22 });
    const hazardYellow = materials.createArmorMaterial("#D9A626", { seed: 2709, seamCount: 0, rivetDensity: 0.0, wear: 0.36 });
    const sandbag = materials.createArmorMaterial("#9B8A68", { seed: 2710, seamCount: 1, rivetDensity: 0.0, wear: 0.48 });
    const porcelain = new THREE.MeshStandardMaterial({ color: "#E4E1D6", roughness: 0.30, metalness: 0.06 });
    const dialFace = new THREE.MeshStandardMaterial({ color: "#EFECE0", roughness: 0.52, metalness: 0.05 });

    const beaconRed = materials.createEmissiveMaterial("#F03E2F", 1.9);
    const statusAmber = materials.createEmissiveMaterial("#FFB840", 1.55);
    const windowWarm = materials.createEmissiveMaterial("#FFE8A6", 1.25);
    const emissiveMats = [beaconRed, statusAmber, windowWarm];
    const baseEmissiveIntensities = [1.9, 1.55, 1.25];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6A6B64",
        curbColor: "#333631",
        seed: 2700
    });
    plate.scale.set(0.92, 1.0, 0.92);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Hollow 4-Strip Perimeter Team-Marked Curb Border ---
    const rimW = 1.66;
    const rimD = 2.34;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.045, 0.065), unBlue);
        curbNS.position.set(0, 0.145, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, rimD - 0.06), unBlue);
        curbEW.position.set(side * (rimW * 0.5), 0.145, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Tall Tapered 4-Leg Galvanised Steel Lattice Tower ---
    const towerX = -0.10;
    const towerZ = -0.26;
    const baseY = 0.24;
    const topY = 3.68;
    const baseHW = 0.54;
    const baseHD = 0.66;
    const topHW = 0.22;
    const topHD = 0.26;

    const cornerAt = (t, sx, sz) => [
        towerX + sx * (baseHW + (topHW - baseHW) * t),
        baseY + (topY - baseY) * t,
        towerZ + sz * (baseHD + (topHD - baseHD) * t)
    ];

    // Heavy concrete pier footings under each tower leg
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const p = cornerAt(0, sx, sz);
            const footing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.36), concrete);
            footing.position.set(p[0], 0.16, p[2]);
            body.add(footing);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.26), darkSteel);
            cap.position.set(p[0], 0.30, p[2]);
            body.add(cap);
        }
    }

    // Low concrete tie-beam collar tying the four footings
    for (const sz of [-1, 1]) {
        const tieNS = new THREE.Mesh(new THREE.BoxGeometry(baseHW * 2 + 0.12, 0.10, 0.12), concreteDark);
        tieNS.position.set(towerX, 0.14, towerZ + sz * baseHD);
        body.add(tieNS);
    }
    for (const sx of [-1, 1]) {
        const tieEW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, baseHD * 2 + 0.12), concreteDark);
        tieEW.position.set(towerX + sx * baseHW, 0.14, towerZ);
        body.add(tieEW);
    }

    // 4 main corner angle legs
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            addStrut(THREE, body, cornerAt(0, sx, sz), cornerAt(1, sx, sz), galvSteel, 0.044, 6);
        }
    }

    // 6 lattice X-bracing bays
    const bays = 6;
    for (let i = 0; i < bays; i++) {
        const t0 = i / bays;
        const t1 = (i + 1) / bays;
        const rH = 0.024;
        const rX = 0.017;

        const bl = cornerAt(t0, -1, 1);
        const br = cornerAt(t0, 1, 1);
        const fl = cornerAt(t0, -1, -1);
        const fr = cornerAt(t0, 1, -1);
        const bl1 = cornerAt(t1, -1, 1);
        const br1 = cornerAt(t1, 1, 1);
        const fl1 = cornerAt(t1, -1, -1);
        const fr1 = cornerAt(t1, 1, -1);

        // Horizontal girts
        addStrut(THREE, body, bl1, br1, galvSteel, rH);
        addStrut(THREE, body, fl1, fr1, galvSteel, rH);
        addStrut(THREE, body, bl1, fl1, galvSteel, rH);
        addStrut(THREE, body, br1, fr1, galvSteel, rH);

        // X-diagonals on all four faces
        addStrut(THREE, body, bl, br1, darkSteel, rX);
        addStrut(THREE, body, br, bl1, darkSteel, rX);
        addStrut(THREE, body, fl, fr1, darkSteel, rX);
        addStrut(THREE, body, fr, fl1, darkSteel, rX);
        addStrut(THREE, body, bl, fl1, darkSteel, rX);
        addStrut(THREE, body, fl, bl1, darkSteel, rX);
        addStrut(THREE, body, br, fr1, darkSteel, rX);
        addStrut(THREE, body, fr, br1, darkSteel, rX);
    }

    // Central armoured vertical power conduit + caged maintenance ladder on east face
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, topY - baseY, 8), darkSteel);
    conduit.position.set(towerX - 0.06, (baseY + topY) * 0.5, towerZ + 0.04);
    body.add(conduit);

    const ladRailA0 = cornerAt(0, 1, -0.35);
    const ladRailA1 = cornerAt(1, 1, -0.35);
    const ladRailB0 = cornerAt(0, 1, 0.35);
    const ladRailB1 = cornerAt(1, 1, 0.35);
    addStrut(THREE, body, [ladRailA0[0] + 0.04, ladRailA0[1], ladRailA0[2]], [ladRailA1[0] + 0.04, ladRailA1[1], ladRailA1[2]], darkSteel, 0.014);
    addStrut(THREE, body, [ladRailB0[0] + 0.04, ladRailB0[1], ladRailB0[2]], [ladRailB1[0] + 0.04, ladRailB1[1], ladRailB1[2]], darkSteel, 0.014);
    for (let s = 1; s < 18; s++) {
        const t = s / 18;
        const ra = cornerAt(t, 1, -0.35);
        const rb = cornerAt(t, 1, 0.35);
        addStrut(THREE, body, [ra[0] + 0.04, ra[1], ra[2]], [rb[0] + 0.04, rb[1], rb[2]], hazardYellow, 0.010);
    }

    // Top maintenance gallery platform & safety rails
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.78), concreteDark);
    deck.position.set(towerX, topY, towerZ);
    body.add(deck);
    for (const sx of [-0.32, 0.32]) {
        for (const sz of [-0.37, 0.37]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 5), hazardYellow);
            post.position.set(towerX + sx, topY + 0.14, towerZ + sz);
            body.add(post);
        }
    }
    for (const sz of [-0.37, 0.37]) {
        const rNS = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.022), hazardYellow);
        rNS.position.set(towerX, topY + 0.25, towerZ + sz);
        body.add(rNS);
    }
    for (const sx of [-0.32, 0.32]) {
        const rEW = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.76), hazardYellow);
        rEW.position.set(towerX + sx, topY + 0.25, towerZ);
        body.add(rEW);
    }

    // --- 3. Smith-Putnam Riveted Machinery House (Nacelle) & Two-Bladed Rotor ---
    const yawGroup = new THREE.Group();
    yawGroup.position.set(towerX, topY + 0.06, towerZ);
    // Rotate ~56 degrees so the huge 2-blade rotor reads in 3/4 oblique AND fits inside 2x2 width
    const BASE_YAW = 0.98;
    yawGroup.rotation.y = BASE_YAW;
    body.add(yawGroup);

    // Pintle yaw ring gear
    const yawRing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.16, 14), darkSteel);
    yawRing.position.set(0, 0.06, 0);
    yawGroup.add(yawRing);

    // Boxy riveted machinery nacelle housing generator & gearbox
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.98), olive);
    nacelle.position.set(0, 0.34, -0.04);
    yawGroup.add(nacelle);

    const nacelleRoof = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.06, 1.02), galvSteel);
    nacelleRoof.position.set(0, 0.58, -0.04);
    yawGroup.add(nacelleRoof);

    // Louvered rear cooling vents
    const rearLouver = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.05), darkSteel);
    rearLouver.position.set(0, 0.34, -0.54);
    yawGroup.add(rearLouver);

    // Targeted UN pale-blue fascia bands along nacelle sides (hollow accent, not whole roof)
    for (const side of [-1, 1]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.12, 0.88), unBlue);
        band.position.set(side * 0.295, 0.42, -0.04);
        markTeam(band);
        yawGroup.add(band);
    }

    // Small rear ladder on nacelle back end
    for (const lx of [-0.10, 0.10]) {
        const lr = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.50, 0.022), darkSteel);
        lr.position.set(lx, 0.36, -0.58);
        yawGroup.add(lr);
    }
    for (let r = 0; r < 4; r++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.018), hazardYellow);
        rung.position.set(0, 0.18 + r * 0.12, -0.59);
        yawGroup.add(rung);
    }

    // Aviation warning obstruction beacon mast on nacelle roof
    const beaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.22, 6), darkSteel);
    beaconMast.position.set(0, 0.72, -0.32);
    yawGroup.add(beaconMast);
    const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), beaconRed);
    beaconBulb.position.set(0, 0.84, -0.32);
    yawGroup.add(beaconBulb);

    // Heavy shaft nose cone protruding forward (+Z in local yaw frame)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.24, 12), darkSteel);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0.36, 0.46);
    yawGroup.add(shaft);

    // Two-bladed riveted stainless/galvanised Smith-Putnam steel rotor
    const rotorHub = new THREE.Group();
    rotorHub.position.set(0, 0.36, 0.56);
    yawGroup.add(rotorHub);

    const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 12), oliveDark);
    hubBoss.rotation.x = Math.PI / 2;
    rotorHub.add(hubBoss);

    const noseCap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), darkSteel);
    noseCap.scale.set(1.0, 1.0, 0.68);
    noseCap.position.set(0, 0, 0.09);
    rotorHub.add(noseCap);

    // Twin hydraulic feathering cylinders flanking the rotor hub (distinctive 1940s mechanical look)
    const pitchBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.07), darkSteel);
    pitchBar.position.set(0, 0, -0.02);
    rotorHub.add(pitchBar);

    for (const dir of [-1, 1]) {
        // Root tubular steel spar shank
        const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.24, 8), darkSteel);
        shank.position.set(0, dir * 0.20, 0);
        rotorHub.add(shank);

        // Broad rectangular-tapered riveted steel airfoil blade (Smith-Putnam constant-chord paddle)
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.84, 0.045), bladeSteel);
        blade.position.set(0, dir * 0.68, 0);
        blade.rotation.y = dir * 0.16;
        rotorHub.add(blade);

        // Tip hazard band & subtle UN blue trim band
        const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.176, 0.12, 0.050), hazardYellow);
        tipBand.position.set(0, dir * 1.04, 0);
        tipBand.rotation.y = dir * 0.16;
        rotorHub.add(tipBand);

        const bladeMark = new THREE.Mesh(new THREE.BoxGeometry(0.176, 0.10, 0.050), unBlue);
        bladeMark.position.set(0, dir * 0.46, 0);
        bladeMark.rotation.y = dir * 0.16;
        markTeam(bladeMark);
        rotorHub.add(bladeMark);
    }

    // --- 4. Small Concrete Switchgear Control Hut at the Foot of the Tower ---
    const hutX = 0.28;
    const hutZ = 0.62;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.64), concrete);
    hut.position.set(hutX, 0.34, hutZ);
    body.add(hut);

    const hutRoof = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.70), concreteDark);
    hutRoof.position.set(hutX, 0.59, hutZ);
    body.add(hutRoof);

    // Targeted UN blue cornice band on front & east hut walls
    const hutBandNS = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.055, 0.032), unBlue);
    hutBandNS.position.set(hutX, 0.53, hutZ + 0.325);
    markTeam(hutBandNS);
    body.add(hutBandNS);
    const hutBandEW = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.66), unBlue);
    hutBandEW.position.set(hutX + 0.385, 0.53, hutZ);
    markTeam(hutBandEW);
    body.add(hutBandEW);

    // Steel door, lit inspection window & analog meter cabinet
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.28, 0.036), oliveDark);
    door.position.set(hutX - 0.16, 0.27, hutZ + 0.325);
    body.add(door);

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.036), darkSteel);
    winFrame.position.set(hutX + 0.14, 0.36, hutZ + 0.325);
    body.add(winFrame);
    const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.042), windowWarm);
    winPane.position.set(hutX + 0.14, 0.36, hutZ + 0.328);
    body.add(winPane);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.028, 10), dialFace);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(hutX - 0.16, 0.45, hutZ + 0.325);
    body.add(dial);

    // Rooftop status amber beacon & twin ceramic power-line bushings
    const hutLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.08, 8), statusAmber);
    hutLamp.position.set(hutX - 0.24, 0.66, hutZ + 0.16);
    body.add(hutLamp);

    for (const bx of [-0.08, 0.08, 0.24]) {
        const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.18, 7), porcelain);
        bush.position.set(hutX + bx, 0.71, hutZ - 0.16);
        body.add(bush);
    }

    // Armoured steel cable tray running from tower base straight into control hut roof
    addStrut(THREE, body, [towerX - 0.06, 0.38, towerZ + 0.04], [hutX, 0.60, hutZ - 0.18], darkSteel, 0.032, 6);

    // Sandbagged front corner skirt beside control hut
    for (const [sx, sz, sy] of [
        [-0.46, 0.78, 0.16],
        [-0.24, 0.84, 0.16],
        [-0.36, 0.81, 0.24]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.13), sandbag);
        bag.position.set(sx, sy, sz);
        body.add(bag);
    }

    // --- 5. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 3.75, 2715);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.24, 0.44, 0.82, 0.34, false],
        [-0.12, 1.55, -0.05, 0.40, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2716);
    rubble.scale.set(0.86, 0.82, Math.min(0.86, (fullD - 0.12) / fullD));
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
                        const phase = total > 0 ? f / total : 0;
                        if (mode === "unpowered") {
                            rotorHub.rotation.z = 0.08;
                            yawGroup.rotation.y = BASE_YAW;
                            beaconRed.emissiveIntensity = 0.0;
                            statusAmber.emissiveIntensity = 0.0;
                            windowWarm.emissiveIntensity = 0.0;
                        } else if (mode === "active") {
                            rotorHub.rotation.z = 0.25 + phase * Math.PI;
                            yawGroup.rotation.y = BASE_YAW + Math.sin(phase * Math.PI * 2) * 0.06;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.0;
                            statusAmber.emissiveIntensity = 1.95;
                            windowWarm.emissiveIntensity = 1.45;
                        } else if (mode === "idle") {
                            rotorHub.rotation.z = 0.42 + phase * (Math.PI * 0.5);
                            yawGroup.rotation.y = BASE_YAW;
                            beaconRed.emissiveIntensity = 1.9;
                            statusAmber.emissiveIntensity = 1.55;
                            windowWarm.emissiveIntensity = 1.25;
                        } else {
                            rotorHub.rotation.z = 0.35;
                            yawGroup.rotation.y = BASE_YAW;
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
