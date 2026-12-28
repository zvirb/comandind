/**
 * Faction C graphics: GEC Alpine Core-Drilling Rig (GC-U24, sprite id `c-oil-rig`, 2x size).
 * 1950s look: A tracked diesel drilling carrier with an enclosed slate-ivory derrick
 * mast and brass pressure-head gauges.
 * - Narrow raised NW01 dual tracks (no legs, animated `treadMatA`/`treadMatB`).
 * - Streamlined cab-over-engine alpine diesel control cabin with wrap-around optical
 *   glass, twin amber beacons, and team roof panel.
 * - Four precision alloy hydraulic outrigger jacks deploying onto wide granite footpads.
 * - Enclosed/paneled slate-ivory box-lattice core-drilling derrick mast with louvre vents,
 *   brass pressure-head dial gauges, crown collar team band, and rotary hoist head
 *   (stowed forward in idle/move; raises one-way across `deploy`).
 * - Port-side precision walking-beam core pump with horsehead, stainless sucker rod,
 *   deploying brass-valved wellhead casing, and twin counterweight crank discs.
 * - Pressurized slate-ivory crude cylinder with rising amber/blue sight-level gauge and
 *   twin spherical helium separator vessels with brass manifolds.
 * - Static solid geometry across both Faction C `idle` frames; NO bare copper in Tier 2;
 *   NO Tesla coils, domes, or screens. Unarmed (`muzzles: []`).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    // Lifted GEC Tier 2 alpine palette (no bare copper!)
    const ivoryMain = materials.createArmorMaterial("#E8E3D6", { seed: 2441, seamCount: 2, rivetDensity: 0.48, wear: 0.26 });
    const ivoryLight = materials.createArmorMaterial("#F2EFE6", { seed: 2442, seamCount: 2, rivetDensity: 0.36, wear: 0.20 });
    const granite = materials.createArmorMaterial("#6E777E", { seed: 2443, seamCount: 2, rivetDensity: 0.45, wear: 0.34 });
    const alloy = materials.createMetalMaterial("#D6DEE4", { seed: 2444, roughness: 0.30, metalness: 0.74 });
    const darkSteel = materials.createMetalMaterial("#383F47", { seed: 2445, roughness: 0.50, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#C4A45C", { seed: 2446, roughness: 0.28, metalness: 0.82 });
    const teamAccent = materials.createArmorMaterial("#5D8AA8", { seed: 2447, seamCount: 1, rivetDensity: 0.12, wear: 0.20 });
    const glass = materials.createGlassMaterial("#6B93AB");
    const lampMat = materials.createEmissiveMaterial("#FFF2C2", 1.5);
    const beaconMat = materials.createEmissiveMaterial("#FF9A18", 1.55);
    // Sight-glass accent: Cherenkovite blue (GT09 — NEVER green) & rising oil level amber
    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.25);
    const oilGlow = materials.createEmissiveMaterial("#E8A824", 1.25);

    const treadMatA = materials.createTreadMaterial(0.0, "#24282C");
    const treadMatB = materials.createTreadMaterial(0.5, "#24282C");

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

    // --- 1. Narrow Raised NW01 Dual Track Undercarriage (NO legs) ---
    for (const side of [-1, 1]) {
        const tx = side * 1.00;
        const trackW = 0.42;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.13, 3.86), treadMatA);
        upper.position.set(tx, 0.80, 0.0);
        root.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.13, 3.34), treadMatA);
        lower.position.set(tx, 0.065, 0.0);
        root.add(lower);
        treadMeshes.push(lower);

        for (const ez of [-1.84, 1.84]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, trackW, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.43, ez);
            root.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, trackW + 0.05, 8), granite);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.43, ez);
            root.add(hub);
        }

        const beam = new THREE.Mesh(new THREE.BoxGeometry(trackW - 0.12, 0.38, 3.28), granite);
        beam.position.set(tx, 0.44, 0.0);
        root.add(beam);

        for (let i = 0; i < 6; i++) {
            const wz = -1.45 + i * 0.58;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, trackW - 0.04, 10), alloy);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.26, wz);
            root.add(rw);
        }

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 4.16), granite);
        fender.position.set(tx, 0.92, 0.0);
        root.add(fender);

        // Crisp team-marked flank stripe along the slate-ivory skirt
        const skirtTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.92), teamAccent);
        skirtTeam.position.set(side * 1.24, 1.03, 0.02);
        markTeam(skirtTeam);
        root.add(skirtTeam);
    }

    // Main alpine slate-ivory deck hull
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.54, 3.88), granite);
    lowerHull.position.set(0, 0.62, 0.0);
    root.add(lowerHull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.26, 4.18), ivoryMain);
    deck.position.set(0, 1.04, 0.0);
    root.add(deck);

    // Neat chamfered front & rear alpine bumper trim
    for (const bz of [-2.12, 2.12]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.18, 0.14), darkSteel);
        bumper.position.set(0, 0.90, bz);
        root.add(bumper);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.07, 0.16), alloy);
        strip.position.set(0, 0.90, bz);
        root.add(strip);
    }

    // --- 2. Four Precision Alloy Hydraulic Outrigger Jacks ---
    const outriggers = [];
    for (const side of [-1, 1]) {
        for (const lz of [-1.42, 1.42]) {
            const mount = new THREE.Group();
            mount.position.set(side * 1.18, 1.02, lz);
            root.add(mount);

            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.15, 0.18), alloy);
            arm.position.set(-side * 0.26, 0.05, 0);
            mount.add(arm);

            const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.24), ivoryLight);
            housing.position.set(0, -0.02, 0);
            mount.add(housing);

            const collar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.26), brass);
            collar.position.set(0, -0.22, 0);
            mount.add(collar);

            const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.60, 8), alloy);
            ram.position.set(0, -0.44, 0);
            mount.add(ram);

            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), granite);
            pad.position.set(0, -0.74, 0);
            mount.add(pad);

            outriggers.push({ mount, ram, pad, side });
        }
    }

    // --- 3. Streamlined Cab-Over-Engine Alpine Control Cabin (Front-Starboard) ---
    const cab = new THREE.Group();
    cab.position.set(0.60, 1.17, -1.36);
    root.add(cab);

    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.48, 1.16), ivoryMain);
    cabLower.position.y = 0.24;
    cab.add(cabLower);

    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 1.04), glass);
    cabGlass.position.set(0, 0.66, -0.04);
    cab.add(cabGlass);

    for (const sx of [-0.45, 0.45]) {
        for (const sz of [-0.52, 0.44]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.44, 0.075), granite);
            post.position.set(sx, 0.66, sz);
            cab.add(post);
        }
    }

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.12, 1.22), ivoryLight);
    cabRoof.position.y = 0.92;
    cab.add(cabRoof);

    const cabTeam = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.74), teamAccent);
    cabTeam.position.set(0, 1.00, 0.04);
    markTeam(cabTeam);
    cab.add(cabTeam);

    // Twin amber alpine roof beacons
    for (const bx of [-0.30, 0.30]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.13, 8), beaconMat);
        b.position.set(bx, 1.05, -0.38);
        cab.add(b);
    }

    for (const hx of [-0.30, 0.30]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.08), lampMat);
        lamp.position.set(hx, 0.28, -0.60);
        cab.add(lamp);
    }

    // Polished vertical diesel exhaust stack
    makeTube(root, [1.08, 1.18, -0.64], [1.08, 2.08, -0.64], 0.052, alloy, 8);
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.40, 8), granite);
    muffler.position.set(1.08, 1.66, -0.64);
    root.add(muffler);

    // --- 4. Enclosed / Paneled Slate-Ivory Box-Lattice Core-Drilling Mast ---
    const mastPivot = new THREE.Group();
    mastPivot.position.set(0.20, 1.34, 0.76);
    root.add(mastPivot);

    // Tapered internal truss frame
    const lowerBox = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.92, 0.68), ivoryMain);
    lowerBox.position.set(0, 0.46, 0);
    mastPivot.add(lowerBox);

    // Recessed louvre panels & prominent brass pressure-head dial gauges on both flanks
    for (const side of [-1, 1]) {
        const louvre = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.46), granite);
        louvre.position.set(side * 0.40, 0.48, 0);
        mastPivot.add(louvre);
        for (const gy of [0.34, 0.62]) {
            const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.09, 10), brass);
            dial.rotation.z = Math.PI / 2;
            dial.position.set(side * 0.44, gy, -0.18);
            mastPivot.add(dial);
        }
    }

    // Mid-section enclosed ivory shroud + front/rear open lattice core window
    const midL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.92, 0.56), ivoryLight);
    midL.position.set(-0.30, 1.36, 0);
    mastPivot.add(midL);
    const midR = midL.clone();
    midR.position.x = 0.30;
    mastPivot.add(midR);
    for (const cy of [1.14, 1.56, 1.98]) {
        makeTube(mastPivot, [-0.28, cy, -0.24], [0.28, cy, -0.24], 0.032, alloy);
        makeTube(mastPivot, [-0.28, cy, 0.24], [0.28, cy, 0.24], 0.032, alloy);
    }
    // Upper corner alloy rails rising to crown block
    for (const sx of [-0.26, 0.26]) {
        for (const sz of [-0.22, 0.22]) {
            makeTube(mastPivot, [sx * 1.15, 1.76, sz * 1.12], [sx * 0.85, 2.38, sz * 0.85], 0.042, alloy);
        }
    }

    // Team-marked upper mast collar band & brass pressure-head crown gauge
    const crownBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.48), ivoryMain);
    crownBox.position.set(0, 2.42, 0);
    mastPivot.add(crownBox);
    const crownTeam = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.50), teamAccent);
    crownTeam.position.set(0, 2.42, 0);
    markTeam(crownTeam);
    mastPivot.add(crownTeam);
    const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.16, 10), brass);
    crownCap.position.set(0, 2.62, 0);
    mastPivot.add(crownCap);
    // Internal drill rod / rotary head
    makeTube(mastPivot, [0, 2.32, 0], [0, 0.88, 0], 0.042, darkSteel, 8);
    const rotaryHead = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 10), brass);
    rotaryHead.position.set(0, 1.38, 0);
    mastPivot.add(rotaryHead);

    // Front-mast brass pressure sight-glass indicator (blue Cherenkovite fluid line!)
    const mastSight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.06), sightBlue);
    mastSight.position.set(0, 0.48, -0.36);
    mastPivot.add(mastSight);

    // --- 5. Port-Side Precision Walking-Beam Core Pump (Clear of Folded Mast) ---
    const pumpGrp = new THREE.Group();
    pumpGrp.position.set(-0.64, 1.16, -0.50);
    root.add(pumpGrp);

    const samsonY = 1.18;
    for (const sx of [-0.20, 0.20]) {
        makeTube(pumpGrp, [sx, 0.0, -0.26], [sx * 0.65, samsonY, 0.0], 0.042, alloy);
        makeTube(pumpGrp, [sx, 0.0, 0.26], [sx * 0.65, samsonY, 0.0], 0.042, alloy);
    }

    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, samsonY, 0);
    pumpGrp.add(beamPivot);

    const beamBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.88), ivoryLight);
    beamBody.position.set(0, 0, -0.02);
    beamPivot.add(beamBody);

    const beamTeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 1.06), teamAccent);
    beamTeam.position.set(0, 0.04, -0.04);
    markTeam(beamTeam);
    beamPivot.add(beamTeam);

    const horsehead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 0.30), granite);
    horsehead.position.set(0, -0.14, -0.98);
    horsehead.rotation.x = 0.20;
    beamPivot.add(horsehead);
    const horseCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.32), brass);
    horseCap.position.set(0, 0.14, -1.00);
    horseCap.rotation.x = 0.20;
    beamPivot.add(horseCap);

    const suckerRod = makeTube(pumpGrp, [0, samsonY - 0.18, -0.92], [0, -0.08, -0.92], 0.026, alloy);

    const crankGrp = new THREE.Group();
    crankGrp.position.set(0, 0.34, 0.88);
    pumpGrp.add(crankGrp);
    for (const sx of [-0.24, 0.24]) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.09, 12), granite);
        disc.rotation.z = Math.PI / 2;
        disc.position.x = sx;
        crankGrp.add(disc);
        const weight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.38), brass);
        weight.position.set(sx, -0.12, 0.10);
        crankGrp.add(weight);
        // Fixed vertical pitman arm rods
        makeTube(pumpGrp, [sx, 0.38, 0.88], [sx * 0.65, samsonY, 0.88], 0.028, alloy);
    }

    // Deploying brass-valved wellhead casing under port horsehead
    const wellPad = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.18, 12), granite);
    wellPad.position.set(-0.64, 0.09, -1.42);
    root.add(wellPad);
    const wellPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.94, 10), alloy);
    wellPipe.position.set(-0.64, 0.56, -1.42);
    root.add(wellPipe);
    const wellCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.14, 10), brass);
    wellCollar.position.set(-0.64, 1.04, -1.42);
    root.add(wellCollar);

    // --- 6. Pressurized Crude Cylinder + Sight Gauge (Rear-Port) ---
    const tankGrp = new THREE.Group();
    tankGrp.position.set(-0.58, 1.56, 1.38);
    root.add(tankGrp);

    const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 1.18, 16), ivoryLight);
    tankCyl.rotation.x = Math.PI / 2;
    tankGrp.add(tankCyl);
    for (const cz of [-0.59, 0.59]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 8), ivoryMain);
        cap.scale.set(1.0, 1.0, 0.32);
        cap.position.z = cz;
        tankGrp.add(cap);
    }
    const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.455, 0.30, 16, 1, true), teamAccent);
    tankBand.rotation.x = Math.PI / 2;
    markTeam(tankBand);
    tankGrp.add(tankBand);

    const topGauge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 10), brass);
    topGauge.position.set(0, 0.48, -0.18);
    tankGrp.add(topGauge);

    // Vertical empty/full glass sight-level gauge on outer port flank
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.68, 0.22), granite);
    gFrame.position.set(-0.46, 0.0, 0.0);
    tankGrp.add(gFrame);
    const gGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.13), glass);
    gGlass.position.set(-0.47, 0.0, 0.0);
    tankGrp.add(gGlass);
    const gaugeBar = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.54, 0.10), oilGlow);
    gaugeBar.position.set(-0.48, -0.24, 0.0);
    gaugeBar.scale.y = 0.24;
    tankGrp.add(gaugeBar);

    // --- 7. Twin Spherical Alpine Helium Separator Vessels (Rear-Starboard) ---
    const heGrp = new THREE.Group();
    heGrp.position.set(0.68, 1.18, 1.44);
    root.add(heGrp);

    const heSkid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.06), granite);
    heSkid.position.y = 0.06;
    heGrp.add(heSkid);

    for (const bz of [-0.26, 0.26]) {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), ivoryLight);
        sphere.position.set(0, 0.44, bz);
        heGrp.add(sphere);
        const eq = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.025, 6, 16), brass);
        eq.rotation.x = Math.PI / 2;
        eq.position.set(0, 0.44, bz);
        heGrp.add(eq);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), brass);
        valve.position.set(0, 0.76, bz);
        heGrp.add(valve);
    }
    const heDial = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 10), brass);
    heDial.rotation.z = Math.PI / 2;
    heDial.position.set(0.32, 0.44, 0.0);
    heGrp.add(heDial);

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

            // One-way folding slate-ivory derrick mast (static across both idle frames!)
            mastPivot.rotation.x = -1.42 * (1.0 - deployT);

            // Precision hydraulic outriggers deploy onto ground
            for (const o of outriggers) {
                o.mount.position.x = o.side * (1.08 + deployT * 0.42);
                o.ram.scale.y = 0.30 + deployT * 0.85;
                o.ram.position.y = -0.18 - deployT * 0.26;
                o.pad.position.y = -0.34 - deployT * 0.56;
            }

            const showWell = deployT > 0.15;
            wellPad.visible = showWell;
            wellPipe.visible = showWell;
            wellCollar.visible = showWell;
            wellPipe.scale.y = Math.max(0.15, deployT);
            wellCollar.position.y = 0.22 + deployT * 0.82;

            // Core pumpjack nods smoothly on pump / harvest (static across idle frames 0 & 1!)
            const phase = working ? (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2 : 0.0;
            beamPivot.rotation.x = working ? Math.sin(phase) * 0.24 : 0.14 * (1.0 - deployT);
            crankGrp.rotation.x = phase;
            if (suckerRod) {
                suckerRod.position.y = (samsonY - 0.26) * 0.5 + (working ? Math.sin(phase) * 0.16 : 0.0);
            }

            let fill = 0.24;
            if (anim === "deploy") fill = 0.24 + deployT * 0.18;
            else if (anim === "pump") fill = 0.46 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.38;
            else if (anim === "harvest") fill = 0.56 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.40;
            gaugeBar.scale.y = fill;
            gaugeBar.position.y = -0.25 + fill * 0.27;
        }
    };
}
