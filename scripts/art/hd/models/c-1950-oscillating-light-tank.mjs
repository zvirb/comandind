/**
 * Faction C 1950s GEC Oscillating Light Tank (GC-V10, sprite id `c-1950-oscillating-light-tank`, like `light-tank`).
 * Real-world inspiration: French AMX-13 light tank (entered service 1952).
 * - Compact alpine slate-ivory riveted hull on narrow raised dual tracks (Q54, no legs;
 *   animated tread belt toggle on `move`).
 * - Signature front-right louvered engine deck & grille, front-left driver cupola,
 *   sloped glacis with twin headlamps, and clean team-marked hull stripes.
 * - Rear-set two-part oscillating turret (`turret` layer): lower trunnion collar with
 *   open-ended team-marked band, overhanging upper oscillating bustle housing twin
 *   six-round brass autoloader revolver drums, stereoscopic rangefinder ears with
 *   brass bezels & blue-grey optical glass, and a long high-velocity 75 mm cannon
 *   with twin-baffle muzzle brake, recoil, and built-in muzzle flash on `fire`.
 * No bare copper (reserved for Tiers 3-4).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DDD8C8", { seed: 2301, seamCount: 3, rivetDensity: 0.72, wear: 0.40 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2302, seamCount: 2, rivetDensity: 0.50, wear: 0.30 });
    const graniteHull = materials.createArmorMaterial("#586066", { seed: 2303, seamCount: 2, rivetDensity: 0.65, wear: 0.48 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2304, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4E565E", { seed: 2305, roughness: 0.38, metalness: 0.80 });
    const stainless = materials.createMetalMaterial("#C8D0D6", { seed: 2306, roughness: 0.36, metalness: 0.76 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2307, roughness: 0.32, metalness: 0.82 });
    const lensMat = materials.createGlassMaterial("#6B93AB");
    const slitMat = materials.createArmorMaterial("#1C2428", { seed: 2308, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.55);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const flashOuter = materials.createEmissiveMaterial("#FF8818", 2.9);
    const flashCore = materials.createEmissiveMaterial("#FFF5C8", 3.8);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Compact Narrow Raised Tracks (Q54, no legs!) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 0.98;
        const trackW = 0.34;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.10, 3.66), treadMatA);
        upper.position.set(tx, 0.74, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.10, 3.16), treadMatA);
        lower.position.set(tx, 0.06, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        // Front drive sprocket & rear tension idler
        for (const endZ of [-1.72, 1.72]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, trackW, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.42, endZ);
            hull.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, trackW + 0.05, 8), graniteHull);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.42, endZ);
            hull.add(hub);
        }

        // 5 compact road wheels
        for (let i = -2; i <= 2; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, trackW - 0.04, 10), graniteHull);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.28, i * 0.64);
            hull.add(rw);
            const rHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, trackW, 6), darkSteel);
            rHub.rotation.z = Math.PI / 2;
            rHub.position.set(tx, 0.28, i * 0.64);
            hull.add(rHub);
        }

        // Sleek narrow raised track guard fender
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 3.96), graniteHull);
        fender.position.set(tx, 0.86, 0.0);
        hull.add(fender);

        // Team-marked flank stripe along upper hull side (added AFTER base hull)
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.38), ivoryLight);
        flankStripe.position.set(side * 0.88, 1.12, 0.22);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- Compact AMX-13 Style Sloped Hull ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.48, 3.68), graniteHull);
    lowerHull.position.set(0, 0.56, 0.0);
    hull.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.40, 3.12), ivoryMain);
    upperHull.position.set(0, 1.04, 0.26);
    hull.add(upperHull);

    // Sloped riveted front glacis plate (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.36, 1.18), ivoryLight);
    glacis.position.set(0, 0.96, -1.42);
    glacis.rotation.x = 0.38;
    hull.add(glacis);

    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.48), ivoryLight);
    glacisStripe.position.set(-0.22, 1.13, -1.44);
    glacisStripe.rotation.x = 0.38;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    // Front-right louvered engine deck & exhaust (signature AMX-13 front-engine layout)
    const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 1.08), darkSteel);
    engineDeck.position.set(0.42, 1.24, -0.78);
    hull.add(engineDeck);
    for (let lz = -1.16; lz <= -0.40; lz += 0.19) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.06), graniteHull);
        louver.position.set(0.42, 1.26, lz);
        hull.add(louver);
    }

    // Front-left driver hatch & vision slits
    const driverHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.10, 10), ivoryLight);
    driverHatch.position.set(-0.46, 1.28, -0.78);
    hull.add(driverHatch);
    const driverVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.08), slitMat);
    driverVisor.position.set(-0.46, 1.26, -1.04);
    hull.add(driverVisor);

    // Twin headlamps, rear taillights & starboard muffler
    for (const sx of [-0.66, 0.66]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 0.96, -1.86);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 1.00, 1.84);
        hull.add(tail);
    }
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 8), darkSteel);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(0.98, 0.98, -0.58);
    hull.add(muffler);

    // Rear turret race ring (signature rear-set AMX-13 position)
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.10, 16), darkSteel);
    race.position.set(0, 1.28, 0.44);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Two-Part Oscillating Turret + Twin Brass Autoloader Drums + 75 mm)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Part 1: Lower fixed-elevation trunnion collar
    const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.28, 16), graniteHull);
    lowerCollar.position.set(0, 0.16, 0);
    turret.add(lowerCollar);

    // Open-ended team-marked collar band
    const collarBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.625, 0.655, 0.12, 16, 1, true),
        ivoryLight
    );
    collarBand.position.set(0, 0.14, 0);
    markTeam(collarBand);
    turret.add(collarBand);

    // Part 2: Upper overhanging oscillating turret body & bustle
    const upperTurret = new THREE.Group();
    upperTurret.position.set(0, 0.42, 0.06);
    turret.add(upperTurret);

    const turretCore = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 1.38), ivoryMain);
    turretCore.position.set(0, 0.04, -0.02);
    upperTurret.add(turretCore);

    // Angled overhanging forward turret cheeks
    const noseMantlet = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.32, 0.48), ivoryLight);
    noseMantlet.position.set(0, 0.04, -0.82);
    noseMantlet.rotation.x = 0.22;
    upperTurret.add(noseMantlet);

    // Deep rear oscillating bustle deck
    const bustleDeck = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.26, 0.88), graniteHull);
    bustleDeck.position.set(0, 0.06, 0.86);
    upperTurret.add(bustleDeck);

    // Twin six-round brass autoloader revolver drums mounted visibly at rear bustle
    for (const side of [-1, 1]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 12), brass);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(side * 0.36, 0.16, 0.88);
        upperTurret.add(drum);

        const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.06, 12), darkSteel);
        drumCap.rotation.x = Math.PI / 2;
        drumCap.position.set(side * 0.36, 0.16, 1.26);
        upperTurret.add(drumCap);

        const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.08, 12), darkSteel);
        drumBand.rotation.x = Math.PI / 2;
        drumBand.position.set(side * 0.36, 0.16, 0.84);
        upperTurret.add(drumBand);
    }

    // Commander cupola & whip aerial on upper oscillating turret roof
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 10), ivoryLight);
    cupola.position.set(-0.24, 0.28, -0.10);
    upperTurret.add(cupola);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.02, 0.90, 6), darkSteel);
    aerial.position.set(0.42, 0.62, 0.42);
    upperTurret.add(aerial);

    // Stereoscopic rangefinder ears projecting from both turret cheeks
    for (const side of [-1, 1]) {
        const earArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), stainless);
        earArm.position.set(side * 0.70, 0.10, -0.34);
        upperTurret.add(earArm);
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.09, 10), brass);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.78, 0.10, -0.46);
        upperTurret.add(bezel);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 10), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.78, 0.10, -0.50);
        upperTurret.add(lens);
    }

    // Long high-velocity 75 mm barrel with twin-baffle muzzle brake & built-in muzzle flash
    const gunGroup = new THREE.Group();
    gunGroup.position.set(0, 0.06, -1.04);
    upperTurret.add(gunGroup);

    const barrelRoot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.56, 10), darkSteel);
    barrelRoot.rotation.x = Math.PI / 2;
    barrelRoot.position.set(0, 0, -0.22);
    gunGroup.add(barrelRoot);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 1.88, 10), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -1.26);
    gunGroup.add(barrel);

    // Twin-baffle muzzle brake
    const brakeMain = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.28), darkSteel);
    brakeMain.position.set(0, 0, -2.26);
    gunGroup.add(brakeMain);
    const brakeTip = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 8), darkSteel);
    brakeTip.rotation.x = Math.PI / 2;
    brakeTip.position.set(0, 0, -2.42);
    gunGroup.add(brakeTip);

    // Built-in muzzle flash toggled on `fire` (`turret` colIdx === 1)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.visible = false;
    muzzleFlash.position.set(0, 0, -2.46);
    gunGroup.add(muzzleFlash);
    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.96, 8), flashOuter);
    fOuter.rotation.x = -Math.PI / 2;
    fOuter.position.set(0, 0, -0.44);
    muzzleFlash.add(fOuter);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.54, 6), flashCore);
    fCore.rotation.x = -Math.PI / 2;
    fCore.position.set(0, 0, -0.24);
    muzzleFlash.add(fCore);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.28, 0.44),
            muzzles: [new THREE.Vector3(0, 0.48, -3.44)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? -0.78 : -1.04;
                upperTurret.rotation.x = colIdx === 1 ? 0.06 : 0.0;
                muzzleFlash.visible = colIdx === 1;
            }
        }
    };
}
