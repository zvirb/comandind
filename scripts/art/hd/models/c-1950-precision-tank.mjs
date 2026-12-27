/**
 * Faction C 1950s GEC Precision Rangefinder Tank (GC-V11, sprite id `c-1950-precision-tank`, like `main-tank`).
 * Real-world inspiration: Swiss Panzer 58 prototype lineage (1953-1955), story panel 4.1.
 * - Crisp cast-and-welded alpine slate-ivory hull on narrow raised dual tracks (Q54, no legs;
 *   animated tread belt toggle on `move`).
 * - Sloped glacis with headlamps & driver hatch, louvered rear engine deck, twin exhausts,
 *   and clean team-marked hull stripes.
 * - Rounded low cast turret (`turret` layer) with open-ended team-marked collar band,
 *   prominent optical rangefinder blisters on BOTH cheeks wired via external steel conduit
 *   cables to a small enamelled mechanical gun-computer box with brass dials behind the
 *   turret, pressurized rear hypergolic propellant bustle with Cherenkovite blue sight-glass
 *   (`#0E94F5`, GT09 — NEVER green), and a long high-velocity 90 mm cannon with fume extractor,
 *   muzzle brake, recoil, and built-in hypergolic muzzle flash on `fire`.
 * No bare copper (reserved for Tiers 3-4).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DDD8C8", { seed: 2351, seamCount: 3, rivetDensity: 0.68, wear: 0.38 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2352, seamCount: 2, rivetDensity: 0.45, wear: 0.28 });
    const graniteHull = materials.createArmorMaterial("#586066", { seed: 2353, seamCount: 2, rivetDensity: 0.62, wear: 0.46 });
    const enamelBox = materials.createArmorMaterial("#485852", { seed: 2354, seamCount: 1, rivetDensity: 0.12, wear: 0.26 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2355, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4E565E", { seed: 2356, roughness: 0.38, metalness: 0.80 });
    const stainless = materials.createMetalMaterial("#C8D0D6", { seed: 2357, roughness: 0.34, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2358, roughness: 0.32, metalness: 0.82 });
    const lensMat = materials.createGlassMaterial("#6B93AB");
    const slitMat = materials.createArmorMaterial("#1C2428", { seed: 2359, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.55);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    // Cherenkovite pressurized propellant sight-glass — GT09 blue, NEVER green!
    const propBlue = materials.createEmissiveMaterial("#0E94F5", 1.35);
    const flashOuter = materials.createEmissiveMaterial("#FF8818", 2.9);
    const flashCore = materials.createEmissiveMaterial("#9EDBFF", 3.8);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Narrow Raised Dual Tracks (Q54, no legs!) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.12;
        const trackW = 0.36;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.12, 4.30), treadMatA);
        upper.position.set(tx, 0.82, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.12, 3.74), treadMatA);
        lower.position.set(tx, 0.06, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-2.06, 2.06]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, trackW, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.46, endZ);
            hull.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, trackW + 0.05, 8), graniteHull);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.46, endZ);
            hull.add(hub);
        }

        // 6 Swiss Panzer 58 road wheels
        for (let i = 0; i < 6; i++) {
            const wz = -1.52 + i * 0.61;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, trackW - 0.04, 10), graniteHull);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.30, wz);
            hull.add(rw);
            const rHub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, trackW, 6), darkSteel);
            rHub.rotation.z = Math.PI / 2;
            rHub.position.set(tx, 0.30, wz);
            hull.add(rHub);
        }

        // Sleek raised fender guard (distinct from Centurion full side skirts)
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 4.64), graniteHull);
        fender.position.set(tx, 0.94, 0.0);
        hull.add(fender);

        // Team-marked hull flank stripe (added AFTER base hull)
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.72), ivoryLight);
        flankStripe.position.set(side * 1.00, 1.18, 0.10);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- Cast-and-Welded Alpine Slate-Ivory Hull (Panzer 58) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.52, 4.30), graniteHull);
    lowerHull.position.set(0, 0.58, 0.0);
    hull.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.42, 3.68), ivoryMain);
    upperHull.position.set(0, 1.12, 0.08);
    hull.add(upperHull);

    // Sloped cast front glacis plate (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.38, 1.38), ivoryLight);
    glacis.position.set(0, 1.02, -1.78);
    glacis.rotation.x = 0.40;
    hull.add(glacis);

    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.56), ivoryLight);
    glacisStripe.position.set(0, 1.22, -1.80);
    glacisStripe.rotation.x = 0.40;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    // Driver hatch & periscope slit
    const dHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.09, 10), ivoryLight);
    dHatch.position.set(0.42, 1.36, -1.16);
    hull.add(dHatch);
    const dSlit = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.08), slitMat);
    dSlit.position.set(0.42, 1.35, -1.42);
    hull.add(dSlit);

    // Rear louvered engine deck & twin exhaust mufflers
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 1.24), darkSteel);
    engDeck.position.set(0, 1.34, 1.26);
    hull.add(engDeck);
    for (let lz = 0.86; lz <= 1.66; lz += 0.20) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 0.065), graniteHull);
        louver.position.set(0, 1.36, lz);
        hull.add(louver);
    }
    for (const sx of [-0.74, 0.74]) {
        const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.54, 8), darkSteel);
        muffler.rotation.z = Math.PI / 2;
        muffler.position.set(sx * 0.62, 1.12, 2.18);
        hull.add(muffler);

        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.02, -2.26);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 1.02, 2.18);
        hull.add(tail);
    }

    // Turret race ring
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.90, 0.10, 18), darkSteel);
    race.position.set(0, 1.36, -0.06);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Rounded Cast Turret + Rangefinder Blisters + Computer Box + Propellant Bustle + 90 mm)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Smooth low rounded Swiss cast turret bowl
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 0.44, 18), ivoryMain);
    tBase.position.set(0, 0.24, 0.0);
    turret.add(tBase);

    const tDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.86, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46),
        ivoryLight
    );
    tDome.scale.set(1.0, 0.42, 1.12);
    tDome.position.set(0, 0.40, 0.0);
    turret.add(tDome);

    // Open-ended team-marked turret waist band
    const tBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.875, 0.915, 0.14, 18, 1, true),
        ivoryLight
    );
    tBand.position.set(0, 0.18, 0.0);
    markTeam(tBand);
    turret.add(tBand);

    // Mantlet shield housing
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.40, 0.46), graniteHull);
    mantlet.position.set(0, 0.30, -0.82);
    turret.add(mantlet);

    // Commander cupola & whip aerial
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.16, 12), ivoryLight);
    cupola.position.set(0.28, 0.72, 0.08);
    turret.add(cupola);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.96, 6), darkSteel);
    aerial.position.set(-0.56, 0.92, 0.56);
    turret.add(aerial);

    // Optical rangefinder blisters on BOTH turret cheeks + external conduit cables to computer box
    for (const side of [-1, 1]) {
        const blister = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.44), ivoryLight);
        blister.position.set(side * 0.90, 0.34, -0.18);
        turret.add(blister);

        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 10), brass);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.92, 0.34, -0.42);
        turret.add(bezel);

        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 10), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.92, 0.34, -0.46);
        turret.add(lens);

        // External steel conduit cable running back to the enamelled gun-computer box
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.98, 6), darkSteel);
        cable.rotation.x = Math.PI / 2;
        cable.rotation.z = side * -0.42;
        cable.position.set(side * 0.66, 0.48, 0.34);
        turret.add(cable);
    }

    // Small enamelled mechanical gun-computer box with brass dials behind turret roof
    const compBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.42), enamelBox);
    compBox.position.set(0, 0.58, 0.72);
    turret.add(compBox);
    for (const dx of [-0.20, 0.0, 0.20]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 10), brass);
        dial.position.set(dx, 0.74, 0.72);
        turret.add(dial);
    }

    // Pressurized rear hypergolic propellant bustle with dual stainless flasks & Cherenkovite sight-glass
    const bustleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.64), graniteHull);
    bustleFrame.position.set(0, 0.28, 1.06);
    turret.add(bustleFrame);
    for (const side of [-1, 1]) {
        const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.56, 10), stainless);
        flask.rotation.z = Math.PI / 2;
        flask.position.set(side * 0.30, 0.32, 1.28);
        turret.add(flask);
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10), brass);
        strap.rotation.z = Math.PI / 2;
        strap.position.set(side * 0.30, 0.32, 1.28);
        turret.add(strap);
    }
    // Cherenkovite blue pressure indicator glass (GT09 blue, NEVER green!)
    const sightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), propBlue);
    sightGlass.position.set(0, 0.33, 1.43);
    turret.add(sightGlass);

    // Long high-velocity 90 mm hypergolic cannon with fume extractor, muzzle brake & built-in flash
    const gunGroup = new THREE.Group();
    gunGroup.position.set(0, 0.30, -1.04);
    turret.add(gunGroup);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 2.12, 12), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -1.04);
    gunGroup.add(barrel);

    // Mid-barrel fume extractor bulge
    const extractor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.42, 12), graniteHull);
    extractor.rotation.x = Math.PI / 2;
    extractor.position.set(0, 0, -1.26);
    gunGroup.add(extractor);

    // Heavy twin-baffle muzzle brake
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, 0.28), darkSteel);
    brake.position.set(0, 0, -2.14);
    gunGroup.add(brake);

    // Built-in hypergolic muzzle flash toggled on `fire` (`turret` colIdx === 1)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.visible = false;
    muzzleFlash.position.set(0, 0, -2.30);
    gunGroup.add(muzzleFlash);
    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.80, 8), flashOuter);
    fOuter.rotation.x = -Math.PI / 2;
    fOuter.position.set(0, 0, -0.38);
    muzzleFlash.add(fOuter);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 6), flashCore);
    fCore.rotation.x = -Math.PI / 2;
    fCore.position.set(0, 0, -0.22);
    muzzleFlash.add(fCore);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.36, -0.06),
            muzzles: [new THREE.Vector3(0, 0.30, -3.18)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? -0.76 : -1.04;
                muzzleFlash.visible = colIdx === 1;
            }
        }
    };
}
