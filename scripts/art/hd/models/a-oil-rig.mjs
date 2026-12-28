/**
 * Faction A graphics: UNCC Crawler Drilling Rig (GA-U24, sprite id `a-oil-rig`, 2x size).
 * 1950s look: A tracked platform with a folding lattice derrick and a walking-beam pump.
 * - Heavy UNCC olive-drab crawler chassis on dual animated treads (treadMatA/treadMatB).
 * - Offset riveted diesel control cab with glazed windows, twin headlamps, and team roof panel.
 * - Four telescoping hydraulic outrigger stabilizer legs (tucked in idle/move, planted in
 *   deploy/pump/harvest).
 * - Folding steel lattice derrick mast pivoted at rear deck: stowed forward for driving,
 *   raises one-way across `deploy` to upright drilling position over the seep.
 * - Nodding walking-beam pumpjack with curved horsehead, sucker-rod casing, pitman arms,
 *   and rotating counterweight crank wheels (`pump` / `harvest` stroke).
 * - Riveted crude holding tank with vertical glass empty/full sight-level gauge and
 *   wellhead helium separator bottle module with brass valve manifold.
 * - Unarmed (`muzzles: []`).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#6D7752", { seed: 2401, seamCount: 3, rivetDensity: 0.78, wear: 0.44 });
    const oliveLight = materials.createArmorMaterial("#808B62", { seed: 2402, seamCount: 2, rivetDensity: 0.60, wear: 0.36 });
    const oliveDark = materials.createArmorMaterial("#485038", { seed: 2403, seamCount: 2, rivetDensity: 0.50, wear: 0.52 });
    const unBlue = materials.createArmorMaterial("#78A6D2", { seed: 2404, seamCount: 1, rivetDensity: 0.14, wear: 0.22 });
    const steelMid = materials.createMetalMaterial("#6A737C", { seed: 2405, roughness: 0.46, metalness: 0.72 });
    const steelLight = materials.createMetalMaterial("#A6B2BA", { seed: 2406, roughness: 0.34, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial("#2E343A", { seed: 2407, roughness: 0.56, metalness: 0.70 });
    const yellow = materials.createArmorMaterial("#DFAB28", { seed: 2408, seamCount: 1, rivetDensity: 0.18, wear: 0.30 });
    const brass = materials.createMetalMaterial("#BA9A52", { seed: 2409, roughness: 0.32, metalness: 0.82 });
    const glass = materials.createGlassMaterial("#6CA0BC");
    const lampMat = materials.createEmissiveMaterial("#FFF0BE", 1.5);
    const beaconMat = materials.createEmissiveMaterial("#FF8A18", 1.6);
    const oilLevelMat = materials.createArmorMaterial("#3B2D22", { seed: 2410, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const oilFullGlow = materials.createEmissiveMaterial("#E8A824", 1.25);

    const treadMatA = materials.createTreadMaterial(0.0, "#23262A");
    const treadMatB = materials.createTreadMaterial(0.5, "#23262A");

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

    const root = new THREE.Group();
    const treadMeshes = [];

    // --- 1. Heavy Tracked Crawler Undercarriage ---
    for (const side of [-1, 1]) {
        const tx = side * 0.94;
        const trackW = 0.50;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.14, 3.82), treadMatA);
        upper.position.set(tx, 0.78, 0.0);
        root.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.14, 3.32), treadMatA);
        lower.position.set(tx, 0.07, 0.0);
        root.add(lower);
        treadMeshes.push(lower);

        for (const ez of [-1.82, 1.82]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, trackW, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.43, ez);
            root.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, trackW + 0.05, 8), oliveDark);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.43, ez);
            root.add(hub);
        }

        // Inner track beam & 5 road wheels
        const beam = new THREE.Mesh(new THREE.BoxGeometry(trackW - 0.12, 0.42, 3.24), oliveDark);
        beam.position.set(tx, 0.44, 0.0);
        root.add(beam);

        for (let i = 0; i < 5; i++) {
            const wz = -1.28 + i * 0.64;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, trackW - 0.04, 10), steelMid);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.27, wz);
            root.add(rw);
        }

        // Armored track fender walkway
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 4.16), oliveMain);
        fender.position.set(tx, 0.90, 0.0);
        root.add(fender);

        // Team-marked flank stripe along the deck skirt
        const skirtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.86), unBlue);
        skirtStripe.position.set(side * 1.24, 1.00, 0.06);
        markTeam(skirtStripe);
        root.add(skirtStripe);
    }

    // Main riveted crawler deck platform
    const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 3.88), oliveDark);
    lowerTub.position.set(0, 0.62, 0.0);
    root.add(lowerTub);

    const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 4.18), oliveMain);
    deckPlate.position.set(0, 1.02, 0.0);
    root.add(deckPlate);

    // Front & rear heavy steel bumper bars with safety-yellow chevrons
    for (const bz of [-2.12, 2.12]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.20, 0.16), darkSteel);
        bumper.position.set(0, 0.90, bz);
        root.add(bumper);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.08, 0.18), yellow);
        trim.position.set(0, 0.90, bz);
        root.add(trim);
    }

    // --- 2. Four Telescoping Hydraulic Outrigger Stabilizer Legs ---
    const outriggers = [];
    for (const side of [-1, 1]) {
        for (const lz of [-1.46, 1.46]) {
            const mount = new THREE.Group();
            mount.position.set(side * 1.18, 1.02, lz);
            root.add(mount);

            const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.28), yellow);
            sleeve.position.set(0, -0.02, 0);
            mount.add(sleeve);

            const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.58, 8), steelLight);
            ram.position.set(0, -0.44, 0);
            mount.add(ram);

            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), darkSteel);
            foot.position.set(0, -0.74, 0);
            mount.add(foot);

            // Connecting horizontal slide arm back to deck
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.20), steelMid);
            arm.position.set(-side * 0.26, 0.06, 0);
            mount.add(arm);

            outriggers.push({ mount, ram, foot, side });
        }
    }

    // --- 3. Offset Diesel Control Cab (Front-Starboard) ---
    const cab = new THREE.Group();
    cab.position.set(0.64, 1.14, -1.32);
    root.add(cab);

    const cabBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.50, 1.12), oliveMain);
    cabBase.position.y = 0.25;
    cab.add(cabBase);

    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.42, 0.98), glass);
    cabGlass.position.set(0, 0.68, -0.04);
    cab.add(cabGlass);

    // Corner window mullions
    for (const sx of [-0.44, 0.44]) {
        for (const sz of [-0.50, 0.42]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), oliveDark);
            post.position.set(sx, 0.68, sz);
            cab.add(post);
        }
    }

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 1.18), oliveLight);
    cabRoof.position.y = 0.94;
    cab.add(cabRoof);

    const cabTeam = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.72), unBlue);
    cabTeam.position.set(0, 1.02, 0.04);
    markTeam(cabTeam);
    cab.add(cabTeam);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 8), beaconMat);
    beacon.position.set(0.28, 1.07, -0.34);
    cab.add(beacon);

    // Twin cab front headlamps
    for (const hx of [-0.30, 0.30]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), lampMat);
        lamp.position.set(hx, 0.30, -0.58);
        cab.add(lamp);
    }

    // Diesel engine exhaust stack beside cab
    makeTube(root, [1.08, 1.14, -0.62], [1.08, 2.02, -0.62], 0.055, darkSteel, 8);
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.38, 8), steelMid);
    muffler.position.set(1.08, 1.62, -0.62);
    root.add(muffler);

    // --- 4. Crude Holding Tank + Empty/Full Sight Gauge (Rear-Port) ---
    const tankGrp = new THREE.Group();
    tankGrp.position.set(-0.62, 1.56, 1.24);
    root.add(tankGrp);

    const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.28, 14), oliveMain);
    tankCyl.rotation.x = Math.PI / 2;
    tankGrp.add(tankCyl);

    const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(0.475, 0.475, 0.34, 14, 1, true), unBlue);
    tankBand.rotation.x = Math.PI / 2;
    markTeam(tankBand);
    tankGrp.add(tankBand);

    for (const sz of [-0.42, 0.42]) {
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.472, 0.472, 0.06, 14, 1, true), darkSteel);
        strap.rotation.x = Math.PI / 2;
        strap.position.z = sz;
        tankGrp.add(strap);
    }

    // Vertical empty/full glass sight-level indicator on outer port side
    const gaugeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 0.22), darkSteel);
    gaugeFrame.position.set(-0.48, 0.02, 0.0);
    tankGrp.add(gaugeFrame);
    const gaugeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.60, 0.14), glass);
    gaugeGlass.position.set(-0.49, 0.02, 0.0);
    tankGrp.add(gaugeGlass);
    const gaugeBar = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.56, 0.11), oilFullGlow);
    gaugeBar.position.set(-0.50, -0.26, 0.0);
    gaugeBar.scale.y = 0.25;
    tankGrp.add(gaugeBar);
    const oilCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 10), brass);
    oilCap.position.set(0, 0.50, -0.18);
    tankGrp.add(oilCap);

    // --- 5. Wellhead Helium Separator Bottle Module (Rear-Starboard) ---
    const heGrp = new THREE.Group();
    heGrp.position.set(0.68, 1.14, 1.30);
    root.add(heGrp);

    const heSkid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.06), darkSteel);
    heSkid.position.y = 0.06;
    heGrp.add(heSkid);

    for (const bx of [-0.20, 0.20]) {
        for (const bz of [-0.24, 0.24]) {
            const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.76, 10), steelLight);
            bottle.position.set(bx, 0.48, bz);
            heGrp.add(bottle);
            const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6), steelLight);
            dome.position.set(bx, 0.86, bz);
            heGrp.add(dome);
            const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 8), brass);
            valve.position.set(bx, 1.02, bz);
            heGrp.add(valve);
        }
    }
    const heDial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10), brass);
    heDial.rotation.z = Math.PI / 2;
    heDial.position.set(0.40, 0.76, 0.0);
    heGrp.add(heDial);
    const heBand = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.96), yellow);
    heBand.position.y = 0.42;
    heGrp.add(heBand);

    // --- 6. Wellhead Casing & Winch Drum ---
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 12), darkSteel);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0.0, 1.38, 0.72);
    root.add(winchDrum);

    const wellPad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 12), darkSteel);
    wellPad.position.set(-0.62, 0.09, -1.52);
    root.add(wellPad);
    const wellPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.96, 10), steelMid);
    wellPipe.position.set(-0.62, 0.56, -1.52);
    root.add(wellPipe);
    const wellCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.14, 10), brass);
    wellCollar.position.set(-0.62, 1.04, -1.52);
    root.add(wellCollar);

    // --- 7. Folding Steel Lattice Derrick Mast (pivoted cleanly behind wellhead at x = +0.18) ---
    const mastPivot = new THREE.Group();
    mastPivot.position.set(0.18, 1.38, 0.72);
    root.add(mastPivot);

    const mBays = [
        { y: 0.0, hw: 0.46, hd: 0.40 },
        { y: 0.62, hw: 0.40, hd: 0.35 },
        { y: 1.24, hw: 0.33, hd: 0.29 },
        { y: 1.86, hw: 0.26, hd: 0.23 },
        { y: 2.38, hw: 0.20, hd: 0.18 }
    ];
    const mPts = (b) => [
        [-b.hw, b.y, -b.hd],
        [b.hw, b.y, -b.hd],
        [b.hw, b.y, b.hd],
        [-b.hw, b.y, b.hd]
    ];
    for (let i = 0; i < mBays.length; i++) {
        const p = mPts(mBays[i]);
        const ringMat = i === mBays.length - 1 ? yellow : steelMid;
        for (let c = 0; c < 4; c++) {
            makeTube(mastPivot, p[c], p[(c + 1) % 4], 0.036, ringMat);
        }
        if (i < mBays.length - 1) {
            const q = mPts(mBays[i + 1]);
            for (let c = 0; c < 4; c++) {
                makeTube(mastPivot, p[c], q[c], 0.048, steelLight);
            }
            const ev = i % 2 === 0;
            makeTube(mastPivot, ev ? p[0] : p[1], ev ? q[1] : q[0], 0.030, steelMid);
            makeTube(mastPivot, ev ? p[1] : p[2], ev ? q[2] : q[1], 0.030, steelMid);
            makeTube(mastPivot, ev ? p[2] : p[3], ev ? q[3] : q[2], 0.030, steelMid);
            makeTube(mastPivot, ev ? p[3] : p[0], ev ? q[0] : q[3], 0.030, steelMid);
        }
    }
    // Crown block sheave & warning lamp
    const crownCap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.42), yellow);
    crownCap.position.set(0, 2.45, 0);
    mastPivot.add(crownCap);
    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), darkSteel);
    sheave.rotation.z = Math.PI / 2;
    sheave.position.set(0, 2.58, 0);
    mastPivot.add(sheave);
    const crownLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), beaconMat);
    crownLamp.position.set(0, 2.68, 0);
    mastPivot.add(crownLamp);
    // Hanging hoist cable down center of lattice
    makeTube(mastPivot, [0, 2.42, 0], [0, 0.25, 0], 0.022, oilLevelMat);

    // --- 8. Nodding Walking-Beam Pumpjack (Port Wellhead — clear of folded derrick) ---
    const pumpGrp = new THREE.Group();
    pumpGrp.position.set(-0.62, 1.14, -0.58);
    root.add(pumpGrp);

    // Samson A-frame post
    const samsonPivotY = 1.18;
    for (const sx of [-0.22, 0.22]) {
        makeTube(pumpGrp, [sx, 0.0, -0.26], [sx * 0.65, samsonPivotY, 0.0], 0.044, oliveLight);
        makeTube(pumpGrp, [sx, 0.0, 0.28], [sx * 0.65, samsonPivotY, 0.0], 0.044, oliveLight);
    }

    // Walking beam + curved horsehead
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, samsonPivotY, 0);
    pumpGrp.add(beamPivot);

    const beamBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.92), yellow);
    beamBar.position.set(0, 0.0, -0.02);
    beamPivot.add(beamBar);

    const beamTeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 1.10), unBlue);
    beamTeam.position.set(0, 0.04, -0.04);
    markTeam(beamTeam);
    beamPivot.add(beamTeam);

    // Classic curved horsehead at -Z over the wellhead
    const horsehead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.34), darkSteel);
    horsehead.position.set(0, -0.14, -1.00);
    horsehead.rotation.x = 0.20;
    beamPivot.add(horsehead);
    const horseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.36), yellow);
    horseTrim.position.set(0, 0.14, -1.02);
    horseTrim.rotation.x = 0.20;
    beamPivot.add(horseTrim);

    // Sucker rod plunging from horsehead down to wellhead casing
    const suckerRod = makeTube(pumpGrp, [0, samsonPivotY - 0.18, -0.94], [0, -0.08, -0.94], 0.026, steelLight);

    // Dual counterweight crank wheels at rear of beam
    const crankGrp = new THREE.Group();
    crankGrp.position.set(0, 0.34, 0.90);
    pumpGrp.add(crankGrp);
    for (const sx of [-0.26, 0.26]) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.10, 12), darkSteel);
        disc.rotation.z = Math.PI / 2;
        disc.position.x = sx;
        crankGrp.add(disc);
        const weight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.42), yellow);
        weight.position.set(sx, -0.14, 0.12);
        crankGrp.add(weight);
    }
    // Vertical pitman arm rods linking crank bay up to beam tail (stay vertical)
    for (const sx of [-0.26, 0.26]) {
        makeTube(pumpGrp, [sx, 0.38, 0.90], [sx * 0.65, samsonPivotY, 0.90], 0.030, steelLight);
    }

    return {
        root,
        muzzles: [],
        treadMeshes,
        treadMatA,
        treadMatB,
        applyPose(anim, frameIdx, totalFrames) {
            const working = anim === "pump" || anim === "harvest";
            let deployT = 0.0;
            if (anim === "deploy") {
                deployT = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1.0;
            } else if (working) {
                deployT = 1.0;
            }

            // One-way folding derrick mast: stowed forward (-Z) cleanly above deck when driving
            mastPivot.rotation.x = -1.42 * (1.0 - deployT);

            // Telescoping hydraulic stabilizer outriggers extend & plant on ground
            for (const o of outriggers) {
                o.mount.position.x = o.side * (1.08 + deployT * 0.42);
                o.ram.scale.y = 0.30 + deployT * 0.85;
                o.ram.position.y = -0.18 - deployT * 0.26;
                o.foot.position.y = -0.34 - deployT * 0.56;
            }

            // Wellhead casing deploys into the ground seep as the rig unpacks
            const showWell = deployT > 0.15;
            wellPad.visible = showWell;
            wellPipe.visible = showWell;
            wellCollar.visible = showWell;
            wellPipe.scale.y = Math.max(0.15, deployT);
            wellCollar.position.y = 0.22 + deployT * 0.82;

            // Keep pumpjack at full height (clears folded mast horizontally) for crisp cameo/idle silhouette
            const phase = working ? (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2 : 0.0;
            const nod = working ? Math.sin(phase) * 0.24 : 0.14 * (1.0 - deployT);
            beamPivot.rotation.x = nod;
            crankGrp.rotation.x = phase;
            if (suckerRod) {
                suckerRod.position.y = (samsonPivotY - 0.26) * 0.5 + (working ? Math.sin(phase) * 0.16 : 0.0);
            }

            // Empty/full oil sight-level gauge rises during pump / harvest
            let fill = 0.22;
            if (anim === "deploy") fill = 0.22 + deployT * 0.18;
            else if (anim === "pump") fill = 0.45 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.40;
            else if (anim === "harvest") fill = 0.55 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.42;
            gaugeBar.scale.y = fill;
            gaugeBar.position.y = -0.26 + fill * 0.28;
        }
    };
}
