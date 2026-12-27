/**
 * Faction A 1950s UNCC Wreck Cutter (GA-V24, sprite id `a-1950-wreck-cutter`, like `apc`).
 * Period look (armoured engineer and recovery vehicles on Sherman/Churchill hulls, 1947-1956; unarmed):
 * - Broad olive-drab riveted tracked hull with heavy side skirts (tread belt toggles on move).
 * - Low forward armoured operator cab with recessed slit visors, headlamps, and amber work lamp.
 * - Distinct silhouette from `a-1950-recovery-tank`: NO tall A-frame gantry — instead a short
 *   port-side boxy knuckle boom crane carrying an open 3-jaw steel claw grapple.
 * - Starboard steel guard cage holding green oxygen & maroon acetylene gas cylinders with
 *   brass regulators and twin hoses feeding a forward cutting-torch lance.
 * - Deep open-top riveted steel rear tipping bed loaded with torch-cut olive/rusted tank armour
 *   plates, a cut bogie wheel, and scrap copper cable coil.
 * - Hollow UN pale-blue `markTeam` cab roof trim & flank stripes (NO red cross, NO whole roof fill).
 * - Strictly unarmed: returns `layers: { hull, fx }` with `markers: { muzzles: [] }` so `fx` shows
 *   an oxy-acetylene cutting torch spark cluster on `colIdx === 1` without gun muzzle flashes.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#666D50", { seed: 2401, seamCount: 3, rivetDensity: 0.9, wear: 0.50 });
    const oliveLight = materials.createArmorMaterial("#78805F", { seed: 2402, seamCount: 2, rivetDensity: 0.7, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#464B37", { seed: 2403, seamCount: 2, rivetDensity: 0.6, wear: 0.58 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2404, seamCount: 1, rivetDensity: 0.18, wear: 0.28 });
    const hazardYellow = materials.createArmorMaterial("#D9A826", { seed: 2405, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 2406, roughness: 0.56, metalness: 0.72 });
    const midSteel = materials.createMetalMaterial("#5A6268", { seed: 2407, roughness: 0.44, metalness: 0.74 });
    const rustSteel = materials.createMetalMaterial("#6E4836", { seed: 2408, roughness: 0.72, metalness: 0.48 });
    const brass = materials.createMetalMaterial("#C29E50", { seed: 2409, roughness: 0.34, metalness: 0.80 });
    const copperScrap = materials.createMetalMaterial("#B56D3B", { seed: 2410, roughness: 0.40, metalness: 0.76 });
    const oxyGreen = materials.createArmorMaterial("#355B44", { seed: 2411, seamCount: 0, rivetDensity: 0, wear: 0.35 });
    const acetMaroon = materials.createArmorMaterial("#752B2B", { seed: 2412, seamCount: 0, rivetDensity: 0, wear: 0.38 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: "#202428", roughness: 0.85, metalness: 0.08 });
    const visorGlass = new THREE.MeshStandardMaterial({ color: "#2C424F", roughness: 0.20, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.5);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const sparkCoreMat = materials.createEmissiveMaterial("#FFF6CC", 3.2);
    const sparkOuterMat = materials.createEmissiveMaterial("#FF8822", 2.4);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Tracked Chassis & Heavy Armoured Side Skirts ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.12;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.13, 4.02), treadMatA);
        upper.position.set(tx, 0.82, 0.04);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.13, 3.50), treadMatA);
        lower.position.set(tx, 0.065, 0.04);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.50, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.45, 0.04 + endZ * 1.92);
            hull.add(sprocket);
            treadMeshes.push(sprocket);
        }

        for (let i = -2; i <= 2; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.32, 0.04 + i * 0.72);
            hull.add(rw);
        }

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 3.84), oliveMain);
        skirt.position.set(side * 1.38, 0.68, 0.04);
        hull.add(skirt);

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 4.30), oliveDark);
        fender.position.set(tx, 0.93, 0.04);
        hull.add(fender);

        // Targeted UN pale-blue flank team stripe (hollow trim, not whole hull)
        const flankTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.34), unBlue);
        flankTeam.position.set(side * 1.46, 0.76, -0.58);
        markTeam(flankTeam);
        hull.add(flankTeam);
    }

    // --- Lower Hull Tub & Sloped Front Glacis (-Z North) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.60, 4.08), oliveDark);
    lowerHull.position.set(0, 0.58, 0.04);
    hull.add(lowerHull);

    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.22, 0.96), oliveLight);
    glacis.position.set(0, 0.88, -1.84);
    glacis.rotation.x = 0.52;
    hull.add(glacis);

    // Front heavy push-bumper & tow shackles
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.20, 0.22), darkSteel);
    bumper.position.set(0, 0.72, -2.14);
    hull.add(bumper);
    const hazStrip = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.08, 0.04), hazardYellow);
    hazStrip.position.set(0, 0.72, -2.26);
    hull.add(hazStrip);

    for (const sx of [-0.94, 0.94]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.15, 0.16), oliveDark);
        bezel.position.set(sx, 1.04, -1.94);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.04, -1.96);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 0.98, 2.08);
        hull.add(tail);
    }

    // --- Low Forward Armoured Operator Cab (turretless) ---
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.82, 1.24), oliveMain);
    cab.position.set(0, 1.32, -1.04);
    hull.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.08, 1.16), oliveLight);
    cabRoof.position.set(0, 1.75, -1.04);
    hull.add(cabRoof);

    // Recessed armoured slit visors on front & side of cab
    for (const sx of [-0.46, 0.46]) {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.08), visorGlass);
        visor.position.set(sx, 1.44, -1.66);
        hull.add(visor);
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.16), oliveDark);
        hood.position.set(sx, 1.54, -1.68);
        hull.add(hood);
    }
    for (const side of [-1, 1]) {
        const sideVisor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.54), visorGlass);
        sideVisor.position.set(side * 0.90, 1.44, -1.06);
        hull.add(sideVisor);
    }

    // Hollow UN pale-blue perimeter trim frame around cab roof (not a filled roof slab)
    for (const sz of [-1.62, -0.46]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 0.11), unBlue);
        bar.position.set(0, 1.79, sz);
        markTeam(bar);
        hull.add(bar);
    }
    for (const sx of [-0.84, 0.84]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 1.18), unBlue);
        bar.position.set(sx, 1.79, -1.04);
        markTeam(bar);
        hull.add(bar);
    }

    // Amber rotating beacon & roof hatch
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.09, 10), oliveDark);
    hatch.position.set(-0.36, 1.82, -1.02);
    hull.add(hatch);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.18, 10), beaconAmber);
    beacon.position.set(0.56, 1.86, -0.78);
    hull.add(beacon);

    // --- Port-Side Short Knuckle Crane with 3-Jaw Steel Claw Grapple ---
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.34, 10), oliveDark);
    craneBase.position.set(-0.88, 1.24, -0.18);
    hull.add(craneBase);
    const boomLower = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 1.12), hazardYellow);
    boomLower.position.set(-0.98, 1.76, -0.58);
    boomLower.rotation.x = 0.68;
    hull.add(boomLower);
    const boomUpper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.96), oliveLight);
    boomUpper.position.set(-0.98, 2.02, -1.32);
    boomUpper.rotation.x = -0.22;
    hull.add(boomUpper);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 8), midSteel);
    piston.position.set(-0.98, 1.62, -0.96);
    piston.rotation.x = 0.96;
    hull.add(piston);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8), darkSteel);
    wrist.position.set(-0.98, 1.84, -1.78);
    hull.add(wrist);
    // Open 3-jaw steel claw grapple
    for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + 0.35;
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), darkSteel);
        jaw.position.set(-0.98 + Math.cos(ang) * 0.18, 1.56, -1.78 + Math.sin(ang) * 0.18);
        jaw.rotation.z = -Math.cos(ang) * 0.42;
        jaw.rotation.x = Math.sin(ang) * 0.42;
        hull.add(jaw);
    }

    // --- Starboard Guarded Oxy-Acetylene Gas Cylinders & Cutting Torch Boom ---
    const cageFloor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 1.02), darkSteel);
    cageFloor.position.set(1.16, 1.02, -0.44);
    hull.add(cageFloor);
    // Guard cage bars
    for (const sz of [-0.90, 0.02]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.06), darkSteel);
        post.position.set(1.36, 1.32, sz);
        hull.add(post);
    }
    const guardTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.98), hazardYellow);
    guardTop.position.set(1.36, 1.62, -0.44);
    hull.add(guardTop);
    const guardMid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.98), darkSteel);
    guardMid.position.set(1.36, 1.34, -0.44);
    hull.add(guardMid);

    // Green oxygen & maroon acetylene tanks with brass regulators
    const oxyTank = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.72, 10), oxyGreen);
    oxyTank.position.set(1.16, 1.42, -0.66);
    hull.add(oxyTank);
    const oxyCap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), oxyGreen);
    oxyCap.position.set(1.16, 1.78, -0.66);
    hull.add(oxyCap);
    const oxyReg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), brass);
    oxyReg.position.set(1.16, 1.92, -0.66);
    hull.add(oxyReg);

    const acetTank = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.60, 10), acetMaroon);
    acetTank.position.set(1.16, 1.36, -0.26);
    hull.add(acetTank);
    const acetCap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), acetMaroon);
    acetCap.position.set(1.16, 1.66, -0.26);
    hull.add(acetCap);
    const acetReg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), brass);
    acetReg.position.set(1.16, 1.80, -0.26);
    hull.add(acetReg);

    // Forward cutting torch lance + twin rubber hose loop
    const hoseRun = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.48, 8), hoseMat);
    hoseRun.rotation.x = Math.PI * 0.5;
    hoseRun.position.set(1.06, 1.24, -1.26);
    hull.add(hoseRun);
    const torchArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.64), midSteel);
    torchArm.position.set(0.76, 1.12, -1.96);
    torchArm.rotation.y = 0.24;
    hull.add(torchArm);
    const torchNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.22, 8), brass);
    torchNozzle.rotation.x = Math.PI * 0.5;
    torchNozzle.position.set(0.66, 1.12, -2.28);
    hull.add(torchNozzle);

    // --- Deep Open-Top Riveted Steel Rear Tipping Bed Loaded with Cut Wreckage ---
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.14, 1.98), darkSteel);
    bedFloor.position.set(0, 1.00, 1.04);
    hull.add(bedFloor);

    // Side & front/rear deep riveted walls
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 1.98), oliveMain);
        wall.position.set(side * 0.94, 1.44, 1.04);
        hull.add(wall);
        // External vertical stiffener ribs
        for (const rz of [0.36, 1.04, 1.72]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.10), oliveDark);
            rib.position.set(side * 1.02, 1.44, rz);
            hull.add(rib);
        }
        // Subtle hollow top rail team stripe
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.72), unBlue);
        rail.position.set(side * 0.94, 1.85, 1.48);
        markTeam(rail);
        hull.add(rail);
    }
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.78, 0.12), oliveDark);
    frontWall.position.set(0, 1.44, 0.08);
    hull.add(frontWall);
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.72, 0.12), oliveLight);
    tailgate.position.set(0, 1.40, 1.98);
    hull.add(tailgate);

    // Load of cut tank armour plates, rusted hull chunks, road wheel & copper coil inside bed
    const plate1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.18), rustSteel);
    plate1.position.set(-0.24, 1.38, 1.04);
    plate1.rotation.set(0.18, 0.24, -0.22);
    hull.add(plate1);
    const plate2 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.94), oliveDark);
    plate2.position.set(0.28, 1.54, 1.24);
    plate2.rotation.set(-0.24, -0.32, 0.18);
    hull.add(plate2);
    const plate3 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.82), midSteel);
    plate3.position.set(-0.18, 1.66, 0.76);
    plate3.rotation.set(0.32, -0.18, 0.26);
    hull.add(plate3);
    const cutWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10), darkSteel);
    cutWheel.position.set(0.34, 1.48, 0.62);
    cutWheel.rotation.set(0.45, 0.12, 0.55);
    hull.add(cutWheel);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 6, 12), copperScrap);
    coil.position.set(-0.34, 1.62, 1.48);
    coil.rotation.set(1.22, 0.3, -0.2);
    hull.add(coil);

    // ==========================================================
    // FX LAYER — oxy-acetylene cutting torch spark cluster (no gun muzzle flash!)
    // ==========================================================
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    const sparkGroup = new THREE.Group();
    sparkGroup.position.set(0.66, 1.12, -2.42);
    fx.add(sparkGroup);
    const coreSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), sparkCoreMat);
    sparkGroup.add(coreSpark);
    const outerJet = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 6), sparkOuterMat);
    outerJet.rotation.x = -Math.PI * 0.5;
    outerJet.position.set(0, 0, -0.18);
    sparkGroup.add(outerJet);
    const sprayOffsets = [
        [-0.18, 0.14, -0.16],
        [0.16, 0.18, -0.12],
        [-0.12, -0.14, -0.22],
        [0.20, -0.10, -0.18]
    ];
    for (const [ox, oy, oz] of sprayOffsets) {
        const droplet = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 0.14), sparkOuterMat);
        droplet.position.set(ox, oy, oz);
        sparkGroup.add(droplet);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName === "hull") {
            const tm = colIdx === 1 ? treadMatB : treadMatA;
            for (const m of treadMeshes) m.material = tm;
        } else if (layerName === "fx") {
            sparkGroup.visible = colIdx === 1;
        }
    }

    applyFrame("hull", 0);
    applyFrame("fx", 0);

    return {
        root,
        layers: { hull, fx },
        markers: { muzzles: [] },
        applyFrame
    };
}
