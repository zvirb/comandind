/**
 * Faction A 1950s UNCC Tracked Troop Carrier (GA-V08, sprite id `a-1950-troop-carrier`, like `apc`).
 * Period look (M75 / M59 tracked APC, 1952-1954): high riveted olive-drab steel
 * box hull on broad dual tracks (animated tread belt toggle on move), sloped
 * glacis with louvered engine grille and twin headlamps, side firing slits,
 * driver and commander roof cupolas, rolled canvas tarp, jerrycan and whip
 * aerial, heavy rear folding troop ramp with external hinges, pale-blue UN
 * team-marked roof band and flank stripes, and a roof ring-mounted .50cal HMG
 * (recoil + muzzle flash on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#666B50", { seed: 1601, seamCount: 3, rivetDensity: 1.0, wear: 0.48 });
    const oliveLight = materials.createArmorMaterial("#787D5E", { seed: 1602, seamCount: 2, rivetDensity: 0.8, wear: 0.40 });
    const oliveDark = materials.createArmorMaterial("#484D39", { seed: 1603, seamCount: 2, rivetDensity: 0.6, wear: 0.56 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1604, seamCount: 1, rivetDensity: 0.2, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 1605, roughness: 0.55, metalness: 0.70 });
    const gunSteel = materials.createMetalMaterial("#4F565E", { seed: 1606, roughness: 0.42, metalness: 0.78 });
    const canvasRoll = materials.createArmorMaterial("#8C7E5C", { seed: 1607, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const slitMat = materials.createArmorMaterial("#1A2024", { seed: 1608, seamCount: 0, rivetDensity: 0, wear: 0.1 });

    const treadMatA = materials.createTreadMaterial(0.0, "#24282C");
    const treadMatB = materials.createTreadMaterial(0.5, "#24282C");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Dual Track Runs (5 road wheels + drive sprocket + idler per side) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.02;

        // Upper & lower track belt runs
        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 3.82), treadMatA);
        upper.position.set(tx, 0.80, 0.02);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 3.30), treadMatA);
        lower.position.set(tx, 0.06, 0.02);
        hull.add(lower);
        treadMeshes.push(lower);

        // Front & rear angled track ends
        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.46, 12), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.46, endZ * 1.82);
            hull.add(endRun);
            treadMeshes.push(endRun);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.50, 8), oliveDark);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.46, endZ * 1.82);
            hull.add(hub);
        }

        // 5 road wheels
        for (let i = -2; i <= 2; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.38, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.32, i * 0.68);
            hull.add(rw);
            const rHub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.42, 6), darkSteel);
            rHub.rotation.z = Math.PI / 2;
            rHub.position.set(tx, 0.32, i * 0.68);
            hull.add(rHub);
        }

        // Track guard fender lip
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 4.18), oliveDark);
        fender.position.set(tx, 0.90, 0.0);
        hull.add(fender);
    }

    // --- High Riveted Boxy Troop Hull (M75 / M59 silhouette) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 3.84), oliveDark);
    lowerHull.position.set(0, 0.54, 0.02);
    hull.add(lowerHull);

    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.94, 3.68), oliveMain);
    upperBox.position.set(0, 1.36, 0.12);
    hull.add(upperBox);

    // Slight upper side bevel shoulders
    for (const side of [-1, 1]) {
        const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 3.64), oliveLight);
        bevel.position.set(side * 0.96, 1.82, 0.12);
        bevel.rotation.z = side * 0.32;
        hull.add(bevel);

        // Dark armoured side firing slits (3 per flank)
        for (const sz of [-0.52, 0.26, 1.04]) {
            const slit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), slitMat);
            slit.position.set(side * 1.04, 1.48, sz);
            hull.add(slit);
        }
    }

    // Flat armored roof deck
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 3.50), oliveLight);
    roof.position.set(0, 1.84, 0.12);
    hull.add(roof);

    // Sloped front glacis plate (-Z North) + louver grille + twin headlamps
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.88, 0.32), oliveLight);
    glacis.position.set(0, 1.24, -1.78);
    glacis.rotation.x = -0.52;
    hull.add(glacis);

    for (let i = 0; i < 3; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.12), darkSteel);
        louver.position.set(0.38, 1.50 - i * 0.16, -1.76 - i * 0.10);
        louver.rotation.x = -0.52;
        hull.add(louver);
    }

    for (const sx of [-0.72, 0.72]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.16), oliveDark);
        bezel.position.set(sx, 1.02, -2.02);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.18), headlampMat);
        lamp.position.set(sx, 1.02, -2.03);
        hull.add(lamp);
    }

    // Front trim vane / bow splash plate
    const vane = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.16, 0.12), oliveDark);
    vane.position.set(0, 0.88, -2.14);
    hull.add(vane);

    // Driver cupola (front-left) & rear troop roof hatches
    const driverCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.16, 10), oliveDark);
    driverCupola.position.set(-0.52, 1.94, -1.10);
    hull.add(driverCupola);

    const rearHatch = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.86), oliveDark);
    rearHatch.position.set(0, 1.92, 0.86);
    hull.add(rearHatch);

    // Heavy rear folding ramp with external hinges & tow shackles
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.96, 0.14), oliveDark);
    ramp.position.set(0, 1.24, 1.98);
    ramp.rotation.x = 0.08;
    hull.add(ramp);

    for (const sx of [-0.54, 0.54]) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.18), darkSteel);
        hinge.position.set(sx, 0.84, 2.04);
        hull.add(hinge);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx * 1.48, 0.96, 2.00);
        hull.add(tail);
    }

    // External stowage: jerrycan, rolled canvas tarp & whip radio aerial
    const jerrycan = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.28), oliveDark);
    jerrycan.position.set(1.06, 1.14, 1.38);
    hull.add(jerrycan);

    const tarpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.26, 10), canvasRoll);
    tarpRoll.rotation.z = Math.PI / 2;
    tarpRoll.position.set(0, 1.98, 1.62);
    hull.add(tarpRoll);

    const aerialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8), darkSteel);
    aerialBase.position.set(-0.76, 1.94, 1.62);
    hull.add(aerialBase);
    const aerialMast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.88, 6), darkSteel);
    aerialMast.position.set(-0.76, 2.40, 1.62);
    hull.add(aerialMast);

    // --- Pale-Blue UN Team-Marked Roof Band & Side Stripes (added AFTER base hull) ---
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.09, 0.42), unBlue);
    roofBand.position.set(0, 1.91, 0.16);
    markTeam(roofBand);
    hull.add(roofBand);

    for (const side of [-1, 1]) {
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 1.88), unBlue);
        flankStripe.position.set(side * 1.05, 1.16, 0.14);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // Commander MG ring race collar
    const mgRing = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.10, 14), darkSteel);
    mgRing.position.set(0, 1.93, -0.36);
    hull.add(mgRing);

    // ==========================
    // TURRET LAYER (Roof ring-mounted .50cal Browning HMG + recoil + flash)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.14, 12), oliveDark);
    cupola.position.set(0, 0.06, 0);
    turret.add(cupola);

    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.24, 8), darkSteel);
    pintle.position.set(0, 0.20, -0.18);
    turret.add(pintle);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.46), darkSteel);
    receiver.position.set(0, 0.32, -0.26);
    gunGroup.add(receiver);

    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.24), oliveDark);
    ammoBox.position.set(-0.17, 0.31, -0.24);
    gunGroup.add(ammoBox);

    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.38, 8), darkSteel);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(0, 0.33, -0.66);
    gunGroup.add(jacket);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.62, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.33, -1.04);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.33, -1.39);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.46, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.21);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.94, -0.36),
            muzzles: [new THREE.Vector3(0, 0.33, -1.36)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.14 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
