/**
 * Faction C 1950s GEC Alpine Half-Track Carrier (GC-V09, sprite id `c-1950-alpine-halftrack`, like `apc`).
 * Real-world inspiration: Saurer and Mowag 1950s Swiss mountain troop carriers; silent van of story panel 1.5.
 * - Sloped olive-ivory riveted troop cabin over Gotthard-granite lower hull tub.
 * - Front knobby steer wheels with axle & mudguards (spin on `move`) and narrow raised
 *   rear track bogies (Q54, no legs; animated tread belt toggle on `move`).
 * - Suitcase-sized Cherenkovite crystal battery in a brass-latched case mounted on the
 *   starboard running board with a small glowing blue glass indicator window (`#0E94F5`,
 *   GT09 — NEVER green).
 * - Very short stubby exhaust pipe tucked on the port forward fender.
 * - Roof machine-gun ring mount (turret layer) with gun shield, air-cooled 1950s MG,
 *   recoil on `fire`, and `markers.muzzles` for automatic muzzle flash.
 * No bare copper (reserved for Tiers 3-4).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#D4D1C0", { seed: 2251, seamCount: 3, rivetDensity: 0.72, wear: 0.40 });
    const ivoryLight = materials.createArmorMaterial("#E4E1D2", { seed: 2252, seamCount: 2, rivetDensity: 0.50, wear: 0.32 });
    const graniteHull = materials.createArmorMaterial("#565E64", { seed: 2253, seamCount: 2, rivetDensity: 0.65, wear: 0.48 });
    const oliveCase = materials.createArmorMaterial("#4F574A", { seed: 2254, seamCount: 1, rivetDensity: 0.25, wear: 0.42 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2255, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4E565E", { seed: 2256, roughness: 0.40, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2257, roughness: 0.34, metalness: 0.80 });
    const canvasRoll = materials.createArmorMaterial("#8E856B", { seed: 2258, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const slitMat = materials.createArmorMaterial("#1C2428", { seed: 2259, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.55);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    // Cherenkovite crystal battery cell indicator — GT09 blue, NEVER green!
    const batteryBlue = materials.createEmissiveMaterial("#0E94F5", 1.35);
    const flashOuter = materials.createEmissiveMaterial("#FF8A1E", 2.8);
    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.6);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Lower Tub ---
    const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 3.82), graniteHull);
    lowerTub.position.set(0, 0.54, 0.0);
    hull.add(lowerTub);

    // --- Front Steer Wheels (z = -1.32) ---
    const treadMeshes = [];
    const frontWheelGroups = [];
    const frontAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.88, 8), darkSteel);
    frontAxle.rotation.z = Math.PI / 2;
    frontAxle.position.set(0, 0.44, -1.32);
    hull.add(frontAxle);

    for (const side of [-1, 1]) {
        const wg = new THREE.Group();
        wg.position.set(side * 0.96, 0.44, -1.32);
        hull.add(wg);
        frontWheelGroups.push(wg);

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.30, 16), treadMatA);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);
        treadMeshes.push(tire);

        for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2;
            const lug = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.07), darkSteel);
            lug.position.set(0, Math.cos(ang) * 0.425, Math.sin(ang) * 0.425);
            lug.rotation.x = -ang;
            wg.add(lug);
        }

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12), ivoryMain);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.36, 8), darkSteel);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);

        // Front mudguard fender & short running board between wheels and rear tracks
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.98), graniteHull);
        fender.position.set(side * 0.96, 0.92, -1.32);
        hull.add(fender);

        const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.92), darkSteel);
        board.position.set(side * 0.98, 0.50, -0.44);
        hull.add(board);
    }

    // --- Narrow Raised Rear Track Bogies (Q54, no legs!) ---
    for (const side of [-1, 1]) {
        const tx = side * 0.98;
        const trackW = 0.28;

        // Upper raised return run & lower contact run
        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.095, 1.80), treadMatA);
        upper.position.set(tx, 0.72, 0.88);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.095, 1.46), treadMatA);
        lower.position.set(tx, 0.055, 0.88);
        hull.add(lower);
        treadMeshes.push(lower);

        // Raised drive sprocket (front) & tension idler (rear)
        for (const endZ of [0.02, 1.74]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, trackW, 12), treadMatA);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(tx, 0.40, endZ);
            hull.add(wheel);
            treadMeshes.push(wheel);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, trackW + 0.05, 8), graniteHull);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.40, endZ);
            hull.add(hub);
        }

        // 3 compact alpine road wheels
        for (const rz of [0.46, 0.88, 1.30]) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, trackW - 0.04, 10), graniteHull);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.26, rz);
            hull.add(rw);
            const rHub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, trackW, 6), darkSteel);
            rHub.rotation.z = Math.PI / 2;
            rHub.position.set(tx, 0.26, rz);
            hull.add(rHub);
        }

        // Side bogie beam & narrow upper track guard
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.36), darkSteel);
        beam.position.set(side * 0.84, 0.36, 0.88);
        hull.add(beam);

        const trackGuard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 2.02), graniteHull);
        trackGuard.position.set(tx, 0.84, 0.88);
        hull.add(trackGuard);
    }

    // --- Sloped Olive-Ivory Riveted Troop Cabin (Saurer / Mowag silhouette) ---
    const cabinLower = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.62, 2.66), ivoryMain);
    cabinLower.position.set(0, 1.12, 0.42);
    hull.add(cabinLower);

    // Tapered sloped upper troop superstructure
    const cabinUpper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 2.48), ivoryLight);
    cabinUpper.position.set(0, 1.56, 0.46);
    hull.add(cabinUpper);

    for (const side of [-1, 1]) {
        // Bevelled cheek shoulders giving classic Swiss angled cabin profile
        const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 2.44), ivoryMain);
        bevel.position.set(side * 0.81, 1.52, 0.46);
        bevel.rotation.z = side * 0.28;
        hull.add(bevel);

        // Two dark armoured side firing slits per flank
        for (const sz of [0.22, 1.02]) {
            const slit = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.28), slitMat);
            slit.position.set(side * 0.88, 1.48, sz);
            hull.add(slit);
        }

        // Crisp team-marked cabin flank stripe (added AFTER base hull!)
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.62), ivoryLight);
        flankStripe.position.set(side * 0.90, 1.16, 0.48);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // Sloped armoured engine bonnet & louvered grille (-Z North)
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.46, 1.18), ivoryMain);
    bonnet.position.set(0, 1.00, -1.24);
    bonnet.rotation.x = 0.14;
    hull.add(bonnet);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.10), darkSteel);
    grille.position.set(0, 0.92, -1.84);
    hull.add(grille);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.16, 0.18), darkSteel);
    bumper.position.set(0, 0.68, -1.96);
    hull.add(bumper);

    // Sloped front cab windscreen visor with twin armoured shutters
    const cabFront = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.48, 0.34), ivoryLight);
    cabFront.position.set(0, 1.46, -0.82);
    cabFront.rotation.x = -0.38;
    hull.add(cabFront);
    for (const sx of [-0.38, 0.38]) {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.08), slitMat);
        visor.position.set(sx, 1.50, -0.96);
        visor.rotation.x = -0.38;
        hull.add(visor);
    }

    // Team-marked bonnet centre stripe
    const bonnetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.88), ivoryLight);
    bonnetStripe.position.set(0, 1.24, -1.26);
    bonnetStripe.rotation.x = 0.14;
    markTeam(bonnetStripe);
    hull.add(bonnetStripe);

    // Twin headlamps & rear taillights
    for (const sx of [-0.72, 0.72]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.14), graniteHull);
        bezel.position.set(sx, 0.96, -1.82);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 0.96, -1.84);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 0.98, 1.80);
        hull.add(tail);
    }

    // Twin hinged rear troop doors, rolled tarp & whip aerial
    for (const dx of [-0.38, 0.38]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 0.10), graniteHull);
        door.position.set(dx, 1.18, 1.76);
        hull.add(door);
    }
    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.18, 10), canvasRoll);
    tarp.rotation.z = Math.PI / 2;
    tarp.position.set(0, 1.86, 1.48);
    hull.add(tarp);

    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.88, 6), darkSteel);
    aerial.position.set(-0.62, 2.18, 1.24);
    hull.add(aerial);

    // --- Suitcase-Sized Cherenkovite Battery in Brass-Latched Case (Starboard Running Board) ---
    const batGroup = new THREE.Group();
    batGroup.position.set(1.06, 0.78, -0.44);
    hull.add(batGroup);

    const batCase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.62), oliveCase);
    batGroup.add(batCase);
    // Brass corner straps, latches & top carrying handle
    for (const bz of [-0.20, 0.20]) {
        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.10, 0.06), brass);
        latch.position.set(0, 0.08, bz);
        batGroup.add(latch);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.44, 0.045), brass);
        strap.position.set(0, 0, bz);
        batGroup.add(strap);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.22), brass);
    handle.position.set(0, 0.25, 0);
    batGroup.add(handle);
    // Small glowing blue Cherenkovite glass indicator window (GT09 blue, NEVER green)
    const cellWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.22), batteryBlue);
    cellWin.position.set(0.145, 0.02, 0);
    batGroup.add(cellWin);

    // --- Very Short Stubby Exhaust Pipe (Port Forward Fender Cheek) ---
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 8), darkSteel);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(-0.98, 1.00, -0.68);
    hull.add(muffler);
    const tailStub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.14, 8), darkSteel);
    tailStub.rotation.z = Math.PI / 3;
    tailStub.position.set(-1.05, 0.96, -0.56);
    hull.add(tailStub);

    // --- Roof Ring Collar ---
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.08, 14), darkSteel);
    race.position.set(0, 1.80, -0.14);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Roof MG Ring Mount)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.06, 8, 16), darkSteel);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.08, 0);
    turret.add(ring);

    // Open-ended team-marked collar trim on the roof MG ring
    const ringBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43, 0.44, 0.09, 16, 1, true),
        ivoryLight
    );
    ringBand.position.set(0, 0.04, 0);
    markTeam(ringBand);
    turret.add(ringBand);

    // Compact armoured gun shield & pintle-mounted air-cooled MG
    const mgGroup = new THREE.Group();
    mgGroup.position.set(0, 0.24, -0.26);
    turret.add(mgGroup);

    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 6), darkSteel);
    pintle.position.set(0, -0.10, 0.04);
    mgGroup.add(pintle);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.28, 0.06), ivoryMain);
    shield.position.set(0, 0.02, -0.06);
    mgGroup.add(shield);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.54), gunSteel);
    receiver.position.set(0, 0.04, 0.04);
    mgGroup.add(receiver);

    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.42, 8), darkSteel);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(0, 0.05, -0.44);
    mgGroup.add(jacket);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.42, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, -0.78);
    mgGroup.add(barrel);

    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.22), oliveCase);
    ammoBox.position.set(-0.15, 0.02, 0.02);
    mgGroup.add(ammoBox);

    // Compact muzzle flash toggled on `fire` (`turret` colIdx === 1)
    const mgFlash = new THREE.Group();
    mgFlash.visible = false;
    mgFlash.position.set(0, 0.05, -1.04);
    mgGroup.add(mgFlash);
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 7), flashOuter);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.26);
    mgFlash.add(fCone);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.36, 6), flashCore);
    fCore.rotation.x = -Math.PI / 2;
    fCore.position.set(0, 0, -0.14);
    mgFlash.add(fCore);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.80, -0.14),
            muzzles: [new THREE.Vector3(0, 0.29, -1.04)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of frontWheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                mgGroup.position.z = colIdx === 1 ? -0.14 : -0.26;
                mgFlash.visible = colIdx === 1;
            }
        }
    };
}
