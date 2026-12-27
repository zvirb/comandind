/**
 * Faction C 1950s GEC Oerlikon Twin-Flak Track (GC-V12, sprite id `c-1950-oerlikon-flak-track`, like `aa`).
 * Real-world inspiration: Swiss Oerlikon twin 35 mm automatic AA mounts (1950s).
 * - Compact alpine slate-ivory riveted chassis on narrow raised dual tracks (Q54, no legs;
 *   animated tread belt toggle on `move`), sloped glacis, rear louvered engine deck,
 *   twin headlamps, taillights, and clean team-marked hull stripes.
 * - Precision AA turret (`turret` layer): angular granite/ivory mount with open-ended
 *   team-marked collar band, twin elevated high-velocity 35 mm Oerlikon autocannons
 *   with perforated cooling sleeves, conical flash hiders, brass belt-feed ammunition
 *   hoppers on both flanks, recoil, and crisp dual built-in muzzle flashes on `fire`.
 * - Compact 1950s slotted-steel parabolic fire-control radar dish & enamelled mechanical
 *   fire-control computer box with brass dials behind the breech.
 * No bare copper (reserved for Tiers 3-4).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DDD8C8", { seed: 2401, seamCount: 3, rivetDensity: 0.68, wear: 0.38 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2402, seamCount: 2, rivetDensity: 0.45, wear: 0.28 });
    const graniteHull = materials.createArmorMaterial("#586066", { seed: 2403, seamCount: 2, rivetDensity: 0.62, wear: 0.46 });
    const enamelBox = materials.createArmorMaterial("#485852", { seed: 2404, seamCount: 1, rivetDensity: 0.12, wear: 0.26 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2405, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4E565E", { seed: 2406, roughness: 0.38, metalness: 0.80 });
    const stainless = materials.createMetalMaterial("#C8D0D6", { seed: 2407, roughness: 0.34, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2408, roughness: 0.32, metalness: 0.82 });
    const slitMat = materials.createArmorMaterial("#1C2428", { seed: 2409, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.55);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const flashOuter = materials.createEmissiveMaterial("#FF8818", 2.9);
    const flashCore = materials.createEmissiveMaterial("#FFF5C8", 3.8);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Compact Narrow Raised Dual Tracks (Q54, no legs!) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.02;
        const trackW = 0.34;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.11, 3.84), treadMatA);
        upper.position.set(tx, 0.76, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.11, 3.30), treadMatA);
        lower.position.set(tx, 0.06, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1.82, 1.82]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, trackW, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.43, endZ);
            hull.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, trackW + 0.05, 8), graniteHull);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.43, endZ);
            hull.add(hub);
        }

        for (let i = -2; i <= 2; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, trackW - 0.04, 10), graniteHull);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.29, i * 0.67);
            hull.add(rw);
            const rHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, trackW, 6), darkSteel);
            rHub.rotation.z = Math.PI / 2;
            rHub.position.set(tx, 0.29, i * 0.67);
            hull.add(rHub);
        }

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 4.16), graniteHull);
        fender.position.set(tx, 0.88, 0.0);
        hull.add(fender);

        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 1.56), ivoryLight);
        flankStripe.position.set(side * 0.92, 1.14, 0.04);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- Compact Alpine Slate-Ivory Hull ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.50, 3.86), graniteHull);
    lowerHull.position.set(0, 0.56, 0.0);
    hull.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.40, 3.36), ivoryMain);
    upperHull.position.set(0, 1.06, 0.10);
    hull.add(upperHull);

    // Sloped front glacis (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.36, 1.24), ivoryLight);
    glacis.position.set(0, 0.98, -1.56);
    glacis.rotation.x = 0.38;
    hull.add(glacis);

    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.055, 0.50), ivoryLight);
    glacisStripe.position.set(0, 1.16, -1.58);
    glacisStripe.rotation.x = 0.38;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    const dHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 10), ivoryLight);
    dHatch.position.set(0.40, 1.29, -1.04);
    hull.add(dHatch);
    const dSlit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.08), slitMat);
    dSlit.position.set(0.40, 1.28, -1.28);
    hull.add(dSlit);

    // Rear louvered engine deck & lights
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 1.02), darkSteel);
    engDeck.position.set(0, 1.28, 1.24);
    hull.add(engDeck);
    for (let lz = 0.92; lz <= 1.56; lz += 0.21) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.09, 0.06), graniteHull);
        louver.position.set(0, 1.30, lz);
        hull.add(louver);
    }
    for (const sx of [-0.68, 0.68]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 0.98, -1.98);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 1.00, 1.94);
        hull.add(tail);
    }

    // Turret race ring
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 0.10, 16), darkSteel);
    race.position.set(0, 1.30, 0.06);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Twin 35 mm Oerlikon Flak + Brass Hoppers + Radar Dish + Computer Box)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Angular Swiss AA turret body
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.82, 0.36, 16), graniteHull);
    tBase.position.set(0, 0.20, 0);
    turret.add(tBase);

    const tBody = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.36, 1.24), ivoryMain);
    tBody.position.set(0, 0.44, 0.04);
    turret.add(tBody);

    // Open-ended team-marked collar band
    const tBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.785, 0.815, 0.13, 16, 1, true),
        ivoryLight
    );
    tBand.position.set(0, 0.18, 0);
    markTeam(tBand);
    turret.add(tBand);

    // Compact enamelled mechanical fire-control computer box with brass dials behind breech
    const compBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.38), enamelBox);
    compBox.position.set(0, 0.72, 0.36);
    turret.add(compBox);
    for (const dx of [-0.18, 0.0, 0.18]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), brass);
        dial.position.set(dx, 0.87, 0.36);
        turret.add(dial);
    }

    // Compact 1950s slotted parabolic AA fire-control radar dish mounted aft on turret roof
    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.44, 8), darkSteel);
    radarMast.position.set(0, 0.84, 0.62);
    turret.add(radarMast);
    const radarPivot = new THREE.Group();
    radarPivot.position.set(0, 1.08, 0.62);
    turret.add(radarPivot);

    const dish = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
        stainless
    );
    dish.scale.set(1.22, 0.45, 0.78);
    dish.rotation.x = -Math.PI * 0.5 + 0.18;
    radarPivot.add(dish);
    const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 6, 16), brass);
    dishRim.scale.set(1.22, 0.78, 1.0);
    dishRim.rotation.x = 0.18;
    dishRim.position.set(0, 0.02, -0.14);
    radarPivot.add(dishRim);
    const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.28, 6), darkSteel);
    feedHorn.rotation.x = Math.PI * 0.5 + 0.18;
    feedHorn.position.set(0, 0.02, -0.26);
    radarPivot.add(feedHorn);

    // Twin outer brass belt-feed ammunition hoppers
    for (const side of [-1, 1]) {
        const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.78), brass);
        hopper.position.set(side * 0.82, 0.52, -0.02);
        turret.add(hopper);
        const hLid = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.07, 0.82), darkSteel);
        hLid.position.set(side * 0.82, 0.74, -0.02);
        turret.add(hLid);
    }

    // Elevated Twin 35 mm Oerlikon Autocannon Cradle (`pitch up` ≈ 0.30 rad for clear AA silhouette!)
    const gunCradle = new THREE.Group();
    gunCradle.position.set(0, 0.56, -0.44);
    gunCradle.rotation.x = 0.30;
    turret.add(gunCradle);

    const gunBarrels = [];
    const muzzleFlashes = [];
    const muzzleOffsets = [];

    for (const side of [-1, 1]) {
        const gx = side * 0.56;
        const breech = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.62), graniteHull);
        breech.position.set(gx, 0, -0.02);
        gunCradle.add(breech);

        const bGroup = new THREE.Group();
        bGroup.position.set(gx, 0, -0.30);
        gunCradle.add(bGroup);
        gunBarrels.push(bGroup);

        // Perforated cooling sleeve + long 35 mm barrel + conical flash suppressor
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.72, 10), darkSteel);
        sleeve.rotation.x = Math.PI / 2;
        sleeve.position.set(0, 0, -0.34);
        bGroup.add(sleeve);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 1.18, 10), gunSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0, -1.24);
        bGroup.add(barrel);

        const hider = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.044, 0.20, 8), darkSteel);
        hider.rotation.x = Math.PI / 2;
        hider.position.set(0, 0, -1.88);
        bGroup.add(hider);

        // Built-in muzzle flash toggled on `fire` (`turret` colIdx === 1)
        const mf = new THREE.Group();
        mf.visible = false;
        mf.position.set(0, 0, -2.02);
        bGroup.add(mf);
        const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 7), flashOuter);
        fOuter.rotation.x = -Math.PI / 2;
        fOuter.position.set(0, 0, -0.32);
        mf.add(fOuter);
        const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.38, 6), flashCore);
        fCore.rotation.x = -Math.PI / 2;
        fCore.position.set(0, 0, -0.18);
        mf.add(fCore);
        muzzleFlashes.push(mf);

        muzzleOffsets.push(new THREE.Vector3(gx, 1.24, -2.52));
    }

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.30, 0.06),
            muzzles: muzzleOffsets
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                for (let i = 0; i < gunBarrels.length; i++) {
                    gunBarrels[i].position.z = colIdx === 1 ? -0.14 : -0.30;
                    muzzleFlashes[i].visible = colIdx === 1;
                }
            }
        }
    };
}
