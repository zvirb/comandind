/**
 * Faction B graphics: NALF Wildcat Rig (GB-U26, sprite id `b-oil-rig`, 2x size).
 * 1950s look: A truck with a wooden and steel mast, a cable drum and a nodding pump
 * made of scrap girders.
 * - Weathered 6-wheel desert flatbed lorry (central patched cab with long bonnet,
 *   sun visor, roof canvas roll, rotating tires on `move`).
 * - Bolted timber-planked flatbed with 4 manual screw-jack outriggers planting onto
 *   stacked timber cribbing blocks across `deploy`/`pump`/`harvest`.
 * - Folding timber-and-steel A-frame drilling mast (bolted weathered wooden legs with
 *   iron gusset plates, steel cross-bracing, crown block sheave, and exposed cable drum).
 * - Scrap-girder nodding walking-beam pumpjack on the port wellhead (`x = -0.66`, clear of
 *   the folded mast) with salvaged spoked flywheel counterweight and deploying wellhead pipe.
 * - Bank of strapped oil drums with rising empty/full glass sight-level gauge and
 *   strapped salvage helium cylinders with brass valve wheels.
 * - Unarmed (`muzzles: []`).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    // Lifted NALF palette so shaded flanks stay readable against desert/temperate/snow
    const sandMain = materials.createArmorMaterial("#CE8B54", { seed: 2621, seamCount: 3, rivetDensity: 0.65, wear: 0.52 });
    const sandLight = materials.createArmorMaterial("#D9A068", { seed: 2622, seamCount: 2, rivetDensity: 0.45, wear: 0.44 });
    const rustFrame = materials.createArmorMaterial("#7D563A", { seed: 2623, seamCount: 2, rivetDensity: 0.52, wear: 0.64 });
    const teamRed = materials.createArmorMaterial("#C44234", { seed: 2624, seamCount: 1, rivetDensity: 0.14, wear: 0.34 });
    const woodMain = materials.createArmorMaterial("#A07648", { seed: 2625, seamCount: 4, rivetDensity: 0.12, wear: 0.52 });
    const woodDark = materials.createArmorMaterial("#7A5534", { seed: 2626, seamCount: 3, rivetDensity: 0.08, wear: 0.58 });
    const ironMid = materials.createMetalMaterial("#5E646B", { seed: 2627, roughness: 0.54, metalness: 0.68 });
    const ironLight = materials.createMetalMaterial("#9BA4AC", { seed: 2628, roughness: 0.40, metalness: 0.74 });
    const darkSteel = materials.createMetalMaterial("#34393F", { seed: 2629, roughness: 0.62, metalness: 0.66 });
    const canvas = materials.createArmorMaterial("#C9B998", { seed: 2630, seamCount: 0, rivetDensity: 0, wear: 0.46 });
    const brass = materials.createMetalMaterial("#C4A254", { seed: 2631, roughness: 0.34, metalness: 0.80 });
    const tireMat = materials.createArmorMaterial("#2A2D31", { seed: 2632, seamCount: 0, rivetDensity: 0, wear: 0.55 });
    const glass = materials.createGlassMaterial("#6B98B0");
    const lampMat = materials.createEmissiveMaterial("#FFF0BE", 1.5);
    const oilGlow = materials.createEmissiveMaterial("#E8A424", 1.25);

    const UP = new THREE.Vector3(0, 1, 0);
    function makeTube(parent, a, b, radius, mat, segs = 6) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    function makeBeam(parent, a, b, thickness, mat) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    const root = new THREE.Group();
    const wheels = [];

    // --- 1. Six-Wheel 1950s Desert Flatbed Lorry Chassis ---
    const chassisRailL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 4.16), rustFrame);
    chassisRailL.position.set(-0.56, 0.68, 0.0);
    root.add(chassisRailL);
    const chassisRailR = chassisRailL.clone();
    chassisRailR.position.x = 0.56;
    root.add(chassisRailR);

    const underPlate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 3.84), rustFrame);
    underPlate.position.set(0, 0.68, 0.04);
    root.add(underPlate);

    for (const wz of [-1.52, 0.60, 1.54]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 2.16, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.48, wz);
        root.add(axle);

        for (const side of [-1, 1]) {
            const wGrp = new THREE.Group();
            wGrp.position.set(side * 1.00, 0.48, wz);
            root.add(wGrp);
            wheels.push(wGrp);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.38, 14), tireMat);
            tire.rotation.z = Math.PI / 2;
            wGrp.add(tire);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.41, 10), sandMain);
            rim.rotation.z = Math.PI / 2;
            wGrp.add(rim);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.45, 8), ironMid);
            hub.rotation.z = Math.PI / 2;
            wGrp.add(hub);
            const lugBar = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.08, 0.32), ironLight);
            wGrp.add(lugBar);
        }
    }

    // Timber-planked rear flatbed deck
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 2.74), ironMid);
    bedFrame.position.set(0, 0.96, 0.72);
    root.add(bedFrame);

    for (let i = 0; i < 6; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 2.66), i % 2 === 0 ? woodMain : woodDark);
        plank.position.set(-0.92 + i * 0.368, 1.07, 0.72);
        root.add(plank);
    }

    // Steel front bumper & rear timber tailboard
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.22, 0.18), ironMid);
    frontBumper.position.set(0, 0.72, -2.14);
    root.add(frontBumper);
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 2.58), sandMain);
        rail.position.set(side * 1.12, 1.14, 0.72);
        root.add(rail);
        const sideTeam = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 1.24), teamRed);
        sideTeam.position.set(side * 1.14, 1.14, 0.72);
        markTeam(sideTeam);
        root.add(sideTeam);
    }

    // --- 2. Central Long-Nose Patched Truck Cab ---
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.68, 1.02), sandMain);
    hood.position.set(0, 1.14, -1.62);
    root.add(hood);
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.14, 0.98), sandLight);
    hoodTop.position.set(0, 1.52, -1.62);
    root.add(hoodTop);

    // Front radiator grille & twin headlamps
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.48, 0.08), darkSteel);
    grille.position.set(0, 1.12, -2.14);
    root.add(grille);
    for (const gx of [-0.28, -0.10, 0.10, 0.28]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.10), ironLight);
        slat.position.set(gx, 1.12, -2.15);
        root.add(slat);
    }
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 1.02), rustFrame);
        fender.position.set(side * 0.88, 1.02, -1.56);
        root.add(fender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), lampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.84, 1.16, -2.06);
        root.add(lamp);
    }

    // Patched central cab box with sun visor & rolled canvas roof tarp
    const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.66, 0.96), sandMain);
    cabBase.position.set(0, 1.24, -0.78);
    root.add(cabBase);
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 0.86), glass);
    cabGlass.position.set(0, 1.74, -0.76);
    root.add(cabGlass);
    for (const sx of [-0.72, 0.72]) {
        for (const sz of [-1.18, -0.34]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), rustFrame);
            p.position.set(sx, 1.74, sz);
            root.add(p);
        }
        const doorTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.64), teamRed);
        doorTeam.position.set(sx + Math.sign(sx) * 0.07, 1.28, -0.78);
        markTeam(doorTeam);
        root.add(doorTeam);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.04), sandLight);
    cabRoof.position.set(0, 2.02, -0.78);
    root.add(cabRoof);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.28), ironMid);
    visor.position.set(0, 1.98, -1.36);
    visor.rotation.x = 0.22;
    root.add(visor);
    const roofTeam = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.07, 0.56), teamRed);
    roofTeam.position.set(0, 2.10, -0.74);
    markTeam(roofTeam);
    root.add(roofTeam);
    const canvasRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.02, 10), canvas);
    canvasRoll.rotation.z = Math.PI / 2;
    canvasRoll.position.set(0, 2.20, -0.44);
    root.add(canvasRoll);

    // Side exhaust pipe rising beside cab
    makeTube(root, [0.84, 1.02, -0.34], [0.84, 2.16, -0.34], 0.052, darkSteel, 8);

    // --- 3. Four Manual Screw-Jack Outriggers + Timber Cribbing Blocks ---
    const outriggers = [];
    for (const side of [-1, 1]) {
        for (const lz of [-0.52, 1.72]) {
            const mount = new THREE.Group();
            mount.position.set(side * 1.12, 0.96, lz);
            root.add(mount);

            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.18), ironMid);
            arm.position.set(-side * 0.24, 0.06, 0);
            mount.add(arm);

            const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.24), rustFrame);
            housing.position.set(0, -0.02, 0);
            mount.add(housing);

            const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.62, 8), ironLight);
            screw.position.set(0, -0.40, 0);
            mount.add(screw);

            // Stacked bolted timber cribbing pad
            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.44), woodMain);
            pad.position.set(0, -0.76, 0);
            mount.add(pad);

            outriggers.push({ mount, screw, pad, side });
        }
    }

    // --- 4. Exposed Heavy Cable Winch Drum ---
    const drumFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.34, 0.56), ironMid);
    drumFrame.position.set(0.18, 1.24, 0.32);
    root.add(drumFrame);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.78, 14), darkSteel);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0.18, 1.46, 0.32);
    root.add(drum);
    for (const dx of [-0.22, 0.58]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 14), ironLight);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(dx, 1.46, 0.32);
        root.add(flange);
    }

    // --- 5. Folding Timber-and-Steel A-Frame Drilling Mast ---
    const mastPivot = new THREE.Group();
    mastPivot.position.set(0.26, 1.28, 1.06);
    root.add(mastPivot);

    // Two converging bolted wooden main legs with iron gusset collars
    makeBeam(mastPivot, [-0.52, 0.0, -0.22], [-0.18, 2.48, 0.0], 0.13, woodMain);
    makeBeam(mastPivot, [0.52, 0.0, -0.22], [0.18, 2.48, 0.0], 0.13, woodMain);
    // Rear timber backstay legs
    makeBeam(mastPivot, [-0.46, 0.0, 0.26], [-0.18, 2.48, 0.0], 0.10, woodDark);
    makeBeam(mastPivot, [0.46, 0.0, 0.26], [0.18, 2.48, 0.0], 0.10, woodDark);

    // Horizontal iron tie bands & steel diagonal cross-bracing
    const levels = [0.48, 1.06, 1.64, 2.18];
    levels.forEach((y, i) => {
        const t = y / 2.48;
        const hw = 0.52 * (1 - t) + 0.18 * t;
        const hd = 0.22 * (1 - t);
        makeTube(mastPivot, [-hw, y, -hd], [hw, y, -hd], 0.036, ironMid);
        makeTube(mastPivot, [-hw, y, hd], [hw, y, hd], 0.032, ironMid);
        makeTube(mastPivot, [-hw, y, -hd], [-hw, y, hd], 0.030, ironMid);
        makeTube(mastPivot, [hw, y, -hd], [hw, y, hd], 0.030, ironMid);
        if (i < levels.length - 1) {
            const ny = levels[i + 1];
            const nt = ny / 2.48;
            const nhw = 0.52 * (1 - nt) + 0.18 * nt;
            const nhd = 0.22 * (1 - nt);
            makeTube(mastPivot, i % 2 === 0 ? [-hw, y, -hd] : [hw, y, -hd], i % 2 === 0 ? [nhw, ny, -nhd] : [-nhw, ny, -nhd], 0.026, ironLight);
        }
    });

    // Steel crown block & pulley sheave at mast peak
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.18, 0.34), ironMid);
    crown.position.set(0, 2.52, 0);
    mastPivot.add(crown);
    const crownBand = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.36), teamRed);
    crownBand.position.set(0, 2.52, 0);
    markTeam(crownBand);
    mastPivot.add(crownBand);
    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), darkSteel);
    sheave.rotation.z = Math.PI / 2;
    sheave.position.set(0, 2.66, 0);
    mastPivot.add(sheave);
    makeTube(mastPivot, [0, 2.52, 0], [0, 0.18, 0], 0.024, darkSteel);

    // --- 6. Scrap-Girder Nodding Walking-Beam Pumpjack (Port Side, Clear of Folded Mast) ---
    const pumpGrp = new THREE.Group();
    pumpGrp.position.set(-0.66, 1.10, -0.02);
    root.add(pumpGrp);

    const samsonY = 1.24;
    for (const sx of [-0.18, 0.18]) {
        makeBeam(pumpGrp, [sx, 0.0, -0.28], [sx * 0.7, samsonY, 0.0], 0.08, ironMid);
        makeBeam(pumpGrp, [sx, 0.0, 0.28], [sx * 0.7, samsonY, 0.0], 0.08, ironMid);
    }

    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, samsonY, 0);
    pumpGrp.add(beamPivot);

    const girderWeb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.20, 1.88), sandMain);
    beamPivot.add(girderWeb);
    for (const fy of [-0.11, 0.11]) {
        const flange = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 1.90), rustFrame);
        flange.position.y = fy;
        beamPivot.add(flange);
    }
    const girderTeam = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.96), teamRed);
    girderTeam.position.set(0, 0.0, -0.06);
    markTeam(girderTeam);
    beamPivot.add(girderTeam);

    // Scrap-welded horsehead arc over port wellhead
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.58, 0.30), darkSteel);
    head.position.set(0, -0.14, -0.96);
    head.rotation.x = 0.18;
    beamPivot.add(head);

    const suckerRod = makeTube(pumpGrp, [0, samsonY - 0.18, -0.90], [0, -0.06, -0.90], 0.026, ironLight);

    // Salvaged spoked flywheel counterweight + fixed vertical pitman rod
    const crankGrp = new THREE.Group();
    crankGrp.position.set(0, 0.36, 0.88);
    pumpGrp.add(crankGrp);
    const flyRim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 6, 14), darkSteel);
    flyRim.rotation.y = Math.PI / 2;
    flyRim.position.x = -0.24;
    crankGrp.add(flyRim);
    const flyWeight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.38), sandMain);
    flyWeight.position.set(-0.24, -0.14, 0.08);
    crankGrp.add(flyWeight);
    makeTube(pumpGrp, [-0.24, 0.38, 0.88], [-0.14, samsonY, 0.88], 0.030, ironLight);

    // Deploying wellhead casing pipe directly under port horsehead
    const wellPad = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.18, 12), darkSteel);
    wellPad.position.set(-0.66, 0.09, -0.92);
    root.add(wellPad);
    const wellPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.94, 10), ironMid);
    wellPipe.position.set(-0.66, 0.56, -0.92);
    root.add(wellPipe);
    const wellValve = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 10), brass);
    wellValve.position.set(-0.66, 1.04, -0.92);
    root.add(wellValve);

    // --- 7. Strapped Oil Drums + Sight-Level Gauge & Salvage Helium Bottles ---
    const drumRack = new THREE.Group();
    drumRack.position.set(-0.56, 1.12, 1.56);
    root.add(drumRack);
    for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 12), i === 1 ? teamRed : rustFrame);
        b.position.set(-0.34 + i * 0.34, 0.34, 0.0);
        if (i === 1) markTeam(b);
        drumRack.add(b);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), brass);
        cap.position.set(-0.34 + i * 0.34, 0.70, 0.0);
        drumRack.add(cap);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.54), ironMid);
    strap.position.set(0, 0.36, 0.0);
    drumRack.add(strap);

    // Vertical empty/full glass sight-level indicator on port flank
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.64, 0.20), darkSteel);
    gFrame.position.set(-0.60, 0.34, 0.0);
    drumRack.add(gFrame);
    const gGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 0.12), glass);
    gGlass.position.set(-0.61, 0.34, 0.0);
    drumRack.add(gGlass);
    const gaugeBar = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.50, 0.09), oilGlow);
    gaugeBar.position.set(-0.62, 0.10, 0.0);
    gaugeBar.scale.y = 0.22;
    drumRack.add(gaugeBar);

    // Salvage helium cylinders (rear-starboard)
    const heGrp = new THREE.Group();
    heGrp.position.set(0.76, 1.12, 1.62);
    root.add(heGrp);
    for (const bx of [-0.18, 0.18]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.70, 10), ironLight);
        cyl.position.set(bx, 0.35, 0.0);
        heGrp.add(cyl);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), ironLight);
        cap.position.set(bx, 0.70, 0.0);
        heGrp.add(cap);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), brass);
        wheel.position.set(bx, 0.86, 0.0);
        heGrp.add(wheel);
    }
    const heStrap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.30), sandMain);
    heStrap.position.set(0, 0.38, 0.0);
    heGrp.add(heStrap);

    return {
        root,
        muzzles: [],
        applyPose(anim, frameIdx, totalFrames) {
            const working = anim === "pump" || anim === "harvest";
            let deployT = 0.0;
            if (anim === "deploy") {
                deployT = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1.0;
            } else if (working) {
                deployT = 1.0;
            }

            // Rotate truck tires on move
            for (const w of wheels) {
                w.rotation.x = anim === "move" ? -frameIdx * 0.65 : 0.0;
            }

            // One-way folding wooden & steel A-frame mast: stowed forward over cab roof when driving
            mastPivot.rotation.x = -1.20 * (1.0 - deployT);

            // Manual screw-jack outriggers & timber cribbing pads deploy onto ground
            for (const o of outriggers) {
                o.mount.position.x = o.side * (1.08 + deployT * 0.38);
                o.screw.scale.y = 0.32 + deployT * 0.78;
                o.screw.position.y = -0.18 - deployT * 0.24;
                o.pad.position.y = -0.34 - deployT * 0.54;
            }

            // Wellhead casing extends down into the ground seep once unpacked
            const showWell = deployT > 0.15;
            wellPad.visible = showWell;
            wellPipe.visible = showWell;
            wellValve.visible = showWell;
            wellPipe.scale.y = Math.max(0.15, deployT);
            wellValve.position.y = 0.22 + deployT * 0.82;

            // Scrap-girder pumpjack nods smoothly during pump / harvest
            const phase = working ? (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2 : 0.0;
            beamPivot.rotation.x = working ? Math.sin(phase) * 0.24 : 0.14 * (1.0 - deployT);
            crankGrp.rotation.x = phase;
            if (suckerRod) {
                suckerRod.position.y = (samsonY - 0.24) * 0.5 + (working ? Math.sin(phase) * 0.16 : 0.0);
            }

            // Empty/full oil sight-level indicator rises across pump / harvest
            let fill = 0.22;
            if (anim === "deploy") fill = 0.22 + deployT * 0.18;
            else if (anim === "pump") fill = 0.45 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.40;
            else if (anim === "harvest") fill = 0.55 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.42;
            gaugeBar.scale.y = fill;
            gaugeBar.position.y = 0.08 + fill * 0.25;
        }
    };
}
