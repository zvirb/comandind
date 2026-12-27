/**
 * Faction C 1950s GEC Ordnance Calibration Bay (GC-W07, sprite id `c-1950-calibration-bay`, 5x5 tiles).
 * Real-world inspiration: Thun tank proving and calibration aprons (1947-1956, Q56 repair bay).
 * Completely distinct from UNCC's steel-truss Field Workshop & NALF's corrugated-tin Breaker's Yard.
 * - Clean 5x5 alpine Gotthard-granite concrete proving apron with wide south drive-on lane (> 2.7 tiles)
 *   flanked by low chamfered alignment bollards.
 * - Central recessed circular vehicle turntable with dark-steel outer ring gear, 12 brass compass
 *   degree ticks, track-guide rails, and four animated hydraulic jack stanchions.
 * - North modernist slate-ivory calibration pavilion with ribbon optical/warm windows, hollow
 *   perimeter team-marked parapet trim, roof skylight, and a rotating optical survey cupola
 *   (apex <= 2.15 inside `headroomTiles: 2.2`).
 * - Twin east/west optical collimator masts aimed squarely at the turntable center.
 * - West pressurized propellant & chemical-assay manifold with stainless tanks, brass valves/dials,
 *   coiled transfer hoses, and a glowing GT09 blue Cherenkovite sight-glass tube (`#0E94F5`, NEVER green).
 * - East precision meter cabinet, optical transit crates, and spare rangefinder tube on timber cradles.
 * STRICTLY NO bare copper (reserved for Tiers 3-4), NO modern screens.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2751, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2752, seamCount: 2, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2753, seamCount: 4, rivetDensity: 0.12 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2754, seamCount: 3, rivetDensity: 0.18 });
    const apronMark = materials.createArmorMaterial("#D8D4C4", { seed: 2755, seamCount: 0, rivetDensity: 0.0 });
    const pitDark = materials.createArmorMaterial("#272C31", { seed: 2756, seamCount: 2, rivetDensity: 0.18 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2757, roughness: 0.34, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2758, roughness: 0.48, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2759, roughness: 0.34, metalness: 0.80 });
    const hoseMat = materials.createArmorMaterial("#2E3133", { seed: 2760, seamCount: 1, rivetDensity: 0.0 });
    const timber = materials.createArmorMaterial("#806544", { seed: 2761, seamCount: 2, rivetDensity: 0.05 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.16,
        metalness: 0.44
    });

    const winGlow = materials.createEmissiveMaterial("#FFE1A4", 1.15);
    const reticleGlow = materials.createEmissiveMaterial("#FFD580", 1.35);
    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.65);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.40);
    const emissiveMats = [winGlow, reticleGlow, sightBlue, beaconRed];
    const baseEmissiveIntensities = [1.15, 1.35, 1.65, 1.40];

    const root = new THREE.Group();

    // Clean 5x5 alpine granite & concrete proving apron
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#898D89",
        curbColor: "#3D4347",
        seed: 2750
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- North Modernist Slate-Ivory Calibration Pavilion ---
    const pavX = -0.26;
    const pavZ = -2.02;
    const pavW = 3.24;
    const pavD = 1.56;
    const pavH = 1.14;

    const pavPlinth = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.14, 0.22, pavD + 0.14), granite);
    pavPlinth.position.set(pavX, 0.17, pavZ);
    body.add(pavPlinth);

    const pavWalls = new THREE.Mesh(new THREE.BoxGeometry(pavW, pavH, pavD), ivory);
    pavWalls.position.set(pavX, 0.28 + pavH * 0.5, pavZ);
    body.add(pavWalls);

    // Wide south optical observation ribbon window looking straight onto the turntable
    const winW = pavW - 1.24;
    const winX = pavX - 0.42;
    const winZ = pavZ + pavD * 0.5 + 0.012;
    const ribbonGlow = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.42, 0.045), winGlow);
    ribbonGlow.position.set(winX, 0.92, winZ);
    body.add(ribbonGlow);
    const ribbonFrame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.08, 0.055, 0.08), darkSteel);
    ribbonFrame.position.set(winX, 1.15, winZ + 0.01);
    body.add(ribbonFrame);
    const ribbonSill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.10, 0.06, 0.10), granite);
    ribbonSill.position.set(winX, 0.69, winZ + 0.02);
    body.add(ribbonSill);
    for (let i = -2; i <= 2; i++) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.075), darkSteel);
        mullion.position.set(winX + i * 0.40, 0.92, winZ + 0.012);
        body.add(mullion);
    }

    // East precision doorway facing south apron + flanking brass dial placard
    const doorX = pavX + pavW * 0.5 - 0.42;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.78, 0.06), darkSteel);
    door.position.set(doorX, 0.67, winZ);
    body.add(door);
    const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.12), ivoryHi);
    doorLintel.position.set(doorX, 1.09, winZ + 0.02);
    body.add(doorLintel);
    const dialBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.06), stainless);
    dialBox.position.set(doorX - 0.36, 0.86, winZ + 0.01);
    body.add(dialBox);
    const dialFace = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), brass);
    dialFace.rotation.x = Math.PI * 0.5;
    dialFace.position.set(doorX - 0.36, 0.89, winZ + 0.04);
    body.add(dialFace);

    // Flank optical glass windows
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, pavD - 0.56), opticalGlass);
        sWin.position.set(pavX + side * (pavW * 0.5 + 0.01), 0.92, pavZ);
        body.add(sWin);
    }

    // Flat slate roof & hollow 4-strip perimeter team-marked parapet trim
    const roofY = 0.28 + pavH;
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.14, 0.09, pavD + 0.14), slateRoof);
    roofSlab.position.set(pavX, roofY + 0.045, pavZ);
    body.add(roofSlab);
    for (const side of [-1, 1]) {
        const pNS = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.18, 0.10, 0.10), ivoryHi);
        pNS.position.set(pavX, roofY + 0.11, pavZ + side * (pavD * 0.5 + 0.04));
        markTeam(pNS);
        body.add(pNS);
        const pEW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, pavD + 0.08), ivoryHi);
        pEW.position.set(pavX + side * (pavW * 0.5 + 0.04), roofY + 0.11, pavZ);
        markTeam(pEW);
        body.add(pEW);
    }

    // Recessed west roof skylight & twin low brass-capped instrument vents
    const skylightFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.10, 0.72), darkSteel);
    skylightFrame.position.set(pavX - 0.82, roofY + 0.13, pavZ - 0.06);
    body.add(skylightFrame);
    const skylightGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.60), opticalGlass);
    skylightGlass.position.set(pavX - 0.82, roofY + 0.18, pavZ - 0.06);
    body.add(skylightGlass);
    for (const vx of [-1.24, -0.44]) {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.20, 10), stainless);
        vent.position.set(pavX + vx, roofY + 0.19, pavZ + 0.50);
        body.add(vent);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 10), brass);
        cap.position.set(pavX + vx, roofY + 0.30, pavZ + 0.50);
        body.add(cap);
    }

    // Survey / Optical Rangefinder Cupola on east roof (apex <= 2.08 inside headroom 2.2)
    const cupX = pavX + 0.86;
    const cupZ = pavZ - 0.02;
    const cupDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.26, 18), granite);
    cupDrum.position.set(cupX, roofY + 0.20, cupZ);
    body.add(cupDrum);
    const cupCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.045, 18), brass);
    cupCollar.position.set(cupX, roofY + 0.34, cupZ);
    body.add(cupCollar);

    const cupolaHead = new THREE.Group();
    cupolaHead.position.set(cupX, roofY + 0.37, cupZ);
    body.add(cupolaHead);

    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.26, 16), ivoryHi);
    cupBody.position.set(0, 0.13, 0);
    cupolaHead.add(cupBody);
    // Horizontal stereoscopic rangefinder cross-tube
    const rfTube = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.96, 12), stainless);
    rfTube.rotation.z = Math.PI * 0.5;
    rfTube.position.set(0, 0.16, 0.10);
    cupolaHead.add(rfTube);
    for (const side of [-1, 1]) {
        const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.09, 12), brass);
        endCap.rotation.z = Math.PI * 0.5;
        endCap.position.set(side * 0.48, 0.16, 0.10);
        cupolaHead.add(endCap);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 12), opticalGlass);
        lens.rotation.x = Math.PI * 0.5;
        lens.position.set(side * 0.40, 0.16, 0.18);
        cupolaHead.add(lens);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), beaconRed);
    beacon.position.set(0, 0.30, -0.08);
    cupolaHead.add(beacon);

    // --- Central Recessed Circular Vehicle Turntable ---
    const ttX = 0.14;
    const ttZ = 0.86;
    const ttR = 1.24;

    const pitOuterRim = new THREE.Mesh(new THREE.CylinderGeometry(ttR + 0.18, ttR + 0.22, 0.08, 36), granite);
    pitOuterRim.position.set(ttX, 0.09, ttZ);
    body.add(pitOuterRim);

    const ringGear = new THREE.Mesh(new THREE.CylinderGeometry(ttR + 0.08, ttR + 0.08, 0.095, 36), darkSteel);
    ringGear.position.set(ttX, 0.10, ttZ);
    body.add(ringGear);

    // 12 brass compass degree ticks (longer cardinal ticks at N/E/S/W)
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const isCardinal = i % 3 === 0;
        const tickLen = isCardinal ? 0.16 : 0.09;
        const tickW = isCardinal ? 0.065 : 0.038;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(tickW, 0.04, tickLen), brass);
        tick.position.set(
            ttX + Math.sin(a) * (ttR + 0.10),
            0.145,
            ttZ + Math.cos(a) * (ttR + 0.10)
        );
        tick.rotation.y = a;
        body.add(tick);
    }

    // Rotating steel turntable deck with painted ivory crosshairs & tank track guides
    const turntableGroup = new THREE.Group();
    turntableGroup.position.set(ttX, 0.125, ttZ);
    body.add(turntableGroup);

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(ttR - 0.02, ttR - 0.02, 0.06, 36), pitDark);
    turntableGroup.add(deck);

    // Subtle ivory alignment crosshairs
    const crossNS = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.068, ttR * 1.88), apronMark);
    turntableGroup.add(crossNS);
    const crossEW = new THREE.Mesh(new THREE.BoxGeometry(ttR * 1.88, 0.068, 0.055), apronMark);
    turntableGroup.add(crossEW);

    // Twin raised guide rails spaced for a main tank hull
    for (const rx of [-0.52, 0.52]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, ttR * 1.66), stainless);
        rail.position.set(rx, 0.015, 0);
        turntableGroup.add(rail);
    }
    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 16), brass);
    turntableGroup.add(centerCap);

    // Four Hydraulic Jack Stanchions around the turntable rim (animated lift in `active`)
    const jackRams = [];
    for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) * 0.5 + Math.PI * 0.25;
        const jx = ttX + Math.cos(a) * (ttR + 0.22);
        const jz = ttZ + Math.sin(a) * (ttR + 0.22);
        const jack = new THREE.Group();
        jack.position.set(jx, 0.08, jz);
        jack.rotation.y = -a + Math.PI * 0.5;
        body.add(jack);

        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.28), granite);
        pad.position.set(0, 0.05, 0);
        jack.add(pad);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.42, 12), darkSteel);
        cyl.position.set(0, 0.29, 0);
        jack.add(cyl);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.045, 12), brass);
        collar.position.set(0, 0.50, 0);
        jack.add(collar);
        const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.30, 12), stainless);
        ram.position.set(0, 0.56, 0);
        jack.add(ram);
        const headPad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.16), brass);
        headPad.position.set(0, 0.16, 0);
        ram.add(headPad);
        jackRams.push(ram);
    }

    // --- Wide South Drive-On Lane (> 2.7 tiles wide) & Alignment Bollards ---
    for (const lx of [-0.52, 0.52]) {
        const laneStrip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.025, 1.02), apronMark);
        laneStrip.position.set(ttX + lx, 0.08, 2.78);
        body.add(laneStrip);
    }
    for (const bx of [-1.52, 1.72]) {
        for (const bz of [2.50, 3.06]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.34, 8), granite);
            bollard.position.set(bx, 0.24, bz);
            body.add(bollard);
            const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.05, 8), brass);
            bCap.position.set(bx, 0.42, bz);
            body.add(bCap);
        }
    }

    // --- Twin East/West Optical Collimator Masts Aimed at Turntable Center ---
    const colMasts = [
        { x: -1.78, z: 0.86, dir: 1 },
        { x: 2.02, z: 0.86, dir: -1 }
    ];
    for (const cm of colMasts) {
        const mBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.20, 8), granite);
        mBase.position.set(cm.x, 0.17, cm.z);
        body.add(mBase);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.092, 1.24, 10), darkSteel);
        post.position.set(cm.x, 0.86, cm.z);
        body.add(post);
        // Three slender angled tripod struts
        for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * Math.PI * 2;
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), darkSteel);
            strut.position.set(cm.x + Math.cos(ang) * 0.14, 0.44, cm.z + Math.sin(ang) * 0.14);
            strut.rotation.z = -Math.cos(ang) * 0.28;
            strut.rotation.x = Math.sin(ang) * 0.28;
            body.add(strut);
        }
        // Collimator drum & brass bezel aimed straight at turntable center
        const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.26), ivoryHi);
        yoke.position.set(cm.x, 1.48, cm.z);
        body.add(yoke);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.38, 12), stainless);
        drum.rotation.z = Math.PI * 0.5;
        drum.position.set(cm.x + cm.dir * 0.10, 1.50, cm.z);
        body.add(drum);
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.06, 12), brass);
        bezel.rotation.z = Math.PI * 0.5;
        bezel.position.set(cm.x + cm.dir * 0.28, 1.50, cm.z);
        body.add(bezel);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12), opticalGlass);
        lens.rotation.z = Math.PI * 0.5;
        lens.position.set(cm.x + cm.dir * 0.31, 1.50, cm.z);
        body.add(lens);
        const reticle = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), reticleGlow);
        reticle.position.set(cm.x + cm.dir * 0.33, 1.50, cm.z);
        body.add(reticle);

        // Low painted floor sight-line strip linking mast toward turntable edge
        const sightLine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.04), brass);
        sightLine.position.set(cm.x + cm.dir * 0.34, 0.08, cm.z);
        body.add(sightLine);
    }

    // --- West Propellant & Chemical-Assay Manifold (GT09 blue sight-glass, NO bare copper) ---
    const manX = -1.86;
    const manZ = -0.34;
    const manPad = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.38), granite);
    manPad.position.set(manX, 0.14, manZ);
    body.add(manPad);

    // Two vertical pressurized stainless steel propellant/reagent tanks
    for (const [tz, th, tr] of [[-0.72, 1.06, 0.22], [-0.14, 0.88, 0.19]]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr, th, 16), stainless);
        tank.position.set(manX - 0.10, 0.21 + th * 0.5, tz);
        body.add(tank);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(tr, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), stainless);
        dome.position.set(manX - 0.10, 0.21 + th, tz);
        body.add(dome);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(tr + 0.015, tr + 0.015, 0.055, 16), brass);
        band.position.set(manX - 0.10, 0.21 + th * 0.62, tz);
        body.add(band);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), brass);
        valve.position.set(manX + 0.12, 0.56, tz);
        valve.rotation.z = Math.PI * 0.5;
        body.add(valve);
    }

    // Glowing GT09 blue Cherenkovite chemical-assay sight-glass tube (NEVER green!)
    const sgBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 12), darkSteel);
    sgBase.position.set(manX + 0.22, 0.28, -0.44);
    body.add(sgBase);
    const sightGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.62, 12), sightBlue);
    sightGlass.position.set(manX + 0.22, 0.66, -0.44);
    body.add(sightGlass);
    const sgCap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12), brass);
    sgCap.position.set(manX + 0.22, 0.99, -0.44);
    body.add(sgCap);

    // Overhead stainless manifold pipe connecting into pavilion west wall
    const pipeVert = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), stainless);
    pipeVert.position.set(manX - 0.10, 1.18, -0.72);
    body.add(pipeVert);
    const pipeRun = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.96, 8), stainless);
    pipeRun.rotation.x = Math.PI * 0.5;
    pipeRun.position.set(manX - 0.10, 1.04, -1.20);
    body.add(pipeRun);

    // Coiled pressurized transfer hoses on stainless reel facing turntable
    const hoseReelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.38), darkSteel);
    hoseReelFrame.position.set(manX + 0.20, 0.36, 0.18);
    body.add(hoseReelFrame);
    for (const rOff of [-0.08, 0.08]) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.036, 8, 16), hoseMat);
        coil.position.set(manX + 0.26, 0.38, 0.18 + rOff);
        coil.rotation.y = Math.PI * 0.5;
        body.add(coil);
    }
    const groundHose = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 18, Math.PI * 1.35), hoseMat);
    groundHose.rotation.x = Math.PI * 0.5;
    groundHose.position.set(manX + 0.52, 0.11, 0.28);
    body.add(groundHose);

    // --- East Meter Cabinet, Optical Crates & Spare Rangefinder Tube ---
    const cabX = 1.88;
    const cabZ = -1.62;
    const meterCab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.94, 0.58), ivoryHi);
    meterCab.position.set(cabX, 0.54, cabZ);
    body.add(meterCab);
    const cabTop = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 0.64), slateRoof);
    cabTop.position.set(cabX, 1.04, cabZ);
    body.add(cabTop);
    for (const dx of [-0.18, 0.04, 0.24]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), brass);
        dial.rotation.x = Math.PI * 0.5;
        dial.position.set(cabX + dx, 0.78, cabZ + 0.30);
        body.add(dial);
    }

    // Timber optical transit crates
    for (const [cx, cy, cz, cw, ch, cd] of [
        [1.92, 0.26, -0.56, 0.68, 0.38, 0.54],
        [1.98, 0.56, -0.60, 0.44, 0.24, 0.36],
        [1.90, 0.22, -0.02, 0.56, 0.30, 0.42]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), timber);
        crate.position.set(cx, cy, cz);
        body.add(crate);
    }

    // Spare rangefinder tube on padded timber cradles (SE flank beside lane)
    const cradleX = 1.84;
    const cradleZ = 1.86;
    for (const dz of [-0.24, 0.24]) {
        const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.10), timber);
        cradle.position.set(cradleX, 0.20, cradleZ + dz);
        body.add(cradle);
    }
    const spareTube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.86, 12), stainless);
    spareTube.rotation.x = Math.PI * 0.5;
    spareTube.position.set(cradleX, 0.36, cradleZ);
    body.add(spareTube);
    for (const dz of [-0.39, 0.39]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.07, 12), brass);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(cradleX, 0.36, cradleZ + dz);
        body.add(ring);
    }

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.2, 2762);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [pavX - 0.65, roofY + 0.16, pavZ, 0.62, false],
        [ttX + 0.45, 0.22, ttZ - 0.22, 0.56, false],
        [manX, 0.86, manZ, 0.50, true],
        [pavX + 0.72, roofY + 0.18, pavZ, 0.58, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2763);
    rubble.scale.set(0.92, 0.90, Math.min(0.90, (fullD - 0.1) / fullD));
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
                            cupolaHead.rotation.y = Math.sin(phase) * 0.62;
                            turntableGroup.rotation.y = Math.sin(phase) * 0.12;
                            const jackLift = 0.56 + (0.5 + 0.5 * Math.sin(phase)) * 0.14;
                            for (const ram of jackRams) ram.position.y = jackLift;
                            sightBlue.emissiveIntensity = 1.65 + 0.55 * Math.sin(phase);
                            reticleGlow.emissiveIntensity = 1.85 + 0.65 * Math.cos(phase);
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.75;
                        } else if (mode === "idle") {
                            cupolaHead.rotation.y = 0.22;
                            turntableGroup.rotation.y = 0;
                            for (const ram of jackRams) ram.position.y = 0.56;
                            sightBlue.emissiveIntensity = 1.65;
                            reticleGlow.emissiveIntensity = 1.35;
                            beaconRed.emissiveIntensity = 1.40;
                        } else {
                            cupolaHead.rotation.y = 0.22;
                            turntableGroup.rotation.y = 0;
                            for (const ram of jackRams) ram.position.y = 0.54;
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
