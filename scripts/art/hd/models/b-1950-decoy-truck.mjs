/**
 * Faction B 1950s NALF Decoy Truck (GB-V18, sprite id `b-1950-decoy-truck`, like `scout`).
 * Period look (1947-1956 desert deception lorry inspired by El Alamein and
 * D-Day dummy-tank trucks): compact desert-tan bonneted 4-wheel truck with
 * slatted steel radiator grille, twin headlamps, rounded mudguards, wide
 * knobby wheels (spinning on move), split-windscreen cab with team-marked door
 * and hood stripes, and an open wood-stake rear flatbed piled with rolled
 * olive/tan painted canvas bundles (with painted mock track stripes), lashed
 * hemp ropes, coiled rigging line, protruding wooden dummy-tank rib frames,
 * and a wrapped canvas turret/barrel dowel bundle.
 * On deploy/fire (turret col 1), the top wooden rib frame and painted canvas
 * flap lift slightly in an unfurling pose (no combat weapon flash).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const truckTan = materials.createArmorMaterial("#9B8C68", { seed: 1901, seamCount: 2, rivetDensity: 0.6, wear: 0.58 });
    const truckDark = materials.createArmorMaterial("#635941", { seed: 1902, seamCount: 2, rivetDensity: 0.5, wear: 0.64 });
    const woodBed = materials.createArmorMaterial("#7A5634", { seed: 1903, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const woodFrame = materials.createArmorMaterial("#B28C5A", { seed: 1904, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const canvasOlive = materials.createArmorMaterial("#6B7052", { seed: 1905, seamCount: 2, rivetDensity: 0, wear: 0.68 });
    const canvasKhaki = materials.createArmorMaterial("#A89A72", { seed: 1906, seamCount: 2, rivetDensity: 0, wear: 0.66 });
    const canvasDark = materials.createArmorMaterial("#484A3A", { seed: 1907, seamCount: 1, rivetDensity: 0, wear: 0.72 });
    const ropeMat = materials.createArmorMaterial("#C8B280", { seed: 1908, seamCount: 0, rivetDensity: 0, wear: 0.60 });
    const teamRed = materials.createArmorMaterial("#B82929", { seed: 1909, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1910, roughness: 0.55, metalness: 0.72 });
    const glassMat = materials.createArmorMaterial("#2A3B42", { seed: 1911, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Rails, Axles & 4 Wide Knobby Desert Wheels ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 3.84), darkSteel);
    frame.position.set(0, 0.48, 0.04);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    for (const wz of [-1.34, 1.16]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.88, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.42, wz);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.92, 0.42, wz);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 0.07), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.405, Math.sin(ang) * 0.405);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12), truckDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.39, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Bonneted Desert Truck Cab (-Z North) ---
    for (const side of [-1, 1]) {
        const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.98), truckDark);
        fFender.position.set(side * 0.88, 0.88, -1.34);
        hull.add(fFender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.78, 0.98, -1.78);
        hull.add(lamp);
    }

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.50, 1.06), truckTan);
    bonnet.position.set(0, 1.02, -1.36);
    hull.add(bonnet);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.10), darkSteel);
    grille.position.set(0, 0.98, -1.89);
    hull.add(grille);
    for (let g = -2; g <= 2; g++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.13), truckDark);
        slat.position.set(g * 0.17, 0.98, -1.90);
        hull.add(slat);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 0.20), darkSteel);
    bumper.position.set(0, 0.58, -2.00);
    hull.add(bumper);

    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 1.02), truckTan);
    cabLower.position.set(0, 1.12, -0.44);
    hull.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 0.94), truckTan);
    cabUpper.position.set(0, 1.62, -0.44);
    hull.add(cabUpper);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.09, 0.96), truckDark);
    cabRoof.position.set(0, 1.85, -0.44);
    hull.add(cabRoof);

    for (const wx of [-0.36, 0.36]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.08), glassMat);
        pane.position.set(wx, 1.60, -0.92);
        hull.add(pane);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.58), glassMat);
        sWin.position.set(side * 0.81, 1.60, -0.44);
        hull.add(sWin);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.06), darkSteel);
        mirror.position.set(side * 0.92, 1.58, -0.82);
        hull.add(mirror);
    }

    // --- Open Wood-Stake Rear Flatbed ---
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 2.04), woodBed);
    bed.position.set(0, 0.88, 1.02);
    hull.add(bed);

    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 2.02), woodBed);
        rail.position.set(side * 0.96, 1.04, 1.02);
        hull.add(rail);

        // Side wooden stake posts + top slat
        for (const sz of [0.22, 1.02, 1.82]) {
            const stake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.08), woodFrame);
            stake.position.set(side * 0.95, 1.24, sz);
            hull.add(stake);
        }
        const topSlat = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.10, 1.98), woodFrame);
        topSlat.position.set(side * 0.95, 1.44, 1.02);
        hull.add(topSlat);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(side * 0.72, 0.76, 2.06);
        hull.add(tail);
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.36, 0.09), woodBed);
    tailgate.position.set(0, 1.12, 2.00);
    hull.add(tailgate);

    // --- Cargo: Rolled Painted Canvas Dummy-Tank Bundles, Wooden Rib Frames & Ropes ---
    // Bottom large painted olive canvas roll (with dark painted mock-tread bands)
    const rollMain = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.72, 14), canvasOlive);
    rollMain.rotation.z = Math.PI / 2;
    rollMain.position.set(0, 1.28, 0.62);
    hull.add(rollMain);
    for (const bx of [-0.52, 0.52]) {
        const mockBand = new THREE.Mesh(
            new THREE.CylinderGeometry(0.348, 0.348, 0.22, 14, 1, true),
            canvasDark
        );
        mockBand.rotation.z = Math.PI / 2;
        mockBand.position.set(bx, 1.28, 0.62);
        hull.add(mockBand);
    }

    // Second tan rolled canvas bundle stacked behind
    const rollBack = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 1.66, 12), canvasKhaki);
    rollBack.rotation.z = Math.PI / 2;
    rollBack.position.set(0, 1.24, 1.44);
    hull.add(rollBack);

    // Upper angled rolled canvas bundle (dummy turret sheet)
    const rollTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.48, 12), canvasOlive);
    rollTop.rotation.x = Math.PI / 2;
    rollTop.rotation.y = 0.22;
    rollTop.position.set(-0.24, 1.68, 1.02);
    hull.add(rollTop);

    // Wrapped wooden dowel dummy-gun barrel sticking slightly aft-right
    const dummyBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.88, 8), woodFrame);
    dummyBarrel.rotation.x = Math.PI / 2 - 0.14;
    dummyBarrel.rotation.z = 0.08;
    dummyBarrel.position.set(0.46, 1.68, 1.26);
    hull.add(dummyBarrel);
    const barrelSock = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.36, 8), canvasDark);
    barrelSock.rotation.x = Math.PI / 2 - 0.14;
    barrelSock.rotation.z = 0.08;
    barrelSock.position.set(0.46, 1.80, 2.04);
    hull.add(barrelSock);

    // Crisscrossing pale hemp lashing ropes over canvas rolls
    for (const rx of [-0.42, 0.42]) {
        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.026, 6, 14), ropeMat);
        rope.rotation.y = Math.PI / 2;
        rope.position.set(rx, 1.28, 0.62);
        hull.add(rope);
    }
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.048, 6, 12), ropeMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(-1.02, 1.26, 1.28);
    hull.add(coil);

    // Protruding wooden slat dummy-tank frame poles stacked vertically along bed sides
    for (const pz of [0.36, 1.56]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 1.48, 6), woodFrame);
        pole.rotation.x = 0.28;
        pole.position.set(-0.74, 1.72, pz);
        hull.add(pole);
    }

    // --- Team-Marked Stripes on Bonnet & Cab Doors (added cleanly AFTER base hull) ---
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.68), teamRed);
    hoodStripe.position.set(0, 1.29, -1.34);
    markTeam(hoodStripe);
    hull.add(hoodStripe);

    for (const side of [-1, 1]) {
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.72), teamRed);
        doorStripe.position.set(side * 0.88, 1.16, -0.44);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Spare wheel slung under right side
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.20, 12), darkSteel);
    spare.rotation.z = Math.PI / 2;
    spare.position.set(1.00, 0.72, 0.22);
    hull.add(spare);

    // ==========================
    // TURRET LAYER (Hinged wooden dummy-tank rib frame + unfurling canvas flap on deploy)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const framePivot = new THREE.Group();
    turret.add(framePivot);

    // Light rectangular slatted wooden dummy-hull rib frame strapped atop the rolls
    for (const side of [-0.56, 0.56]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.42), woodFrame);
        rail.position.set(side, 0.20, 0.0);
        framePivot.add(rail);
    }
    for (const rz of [-0.62, 0.0, 0.62]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.08, 0.08), woodFrame);
        cross.position.set(0, 0.20, rz);
        framePivot.add(cross);
    }

    // Painted canvas panel draped partially over the frame (lifts slightly on col 1)
    const flapSheet = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.78), canvasKhaki);
    flapSheet.position.set(0, 0.26, -0.24);
    framePivot.add(flapSheet);

    const flapStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.78), canvasOlive);
    flapStripe.position.set(0.18, 0.265, -0.24);
    framePivot.add(flapStripe);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.62, 1.02),
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                // Subtle unfurling lift pose on deploy/fire col 1 (no weapon flash)
                framePivot.rotation.x = colIdx === 1 ? -0.34 : 0.08;
                framePivot.position.y = colIdx === 1 ? 0.14 : 0.0;
            }
        }
    };
}
