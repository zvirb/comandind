/**
 * Faction A 1950s UNCC Patrol Gunboat (GA-U27, sprite id `a-gunboat`, role `gunboat`).
 * Period look (1947-1956 grey naval harbour launch; smallest warship, ~3x1 tiles ratio):
 * - Low, fast haze-grey riveted steel hull with dark oxide-red waterline boot-topping and
 *   sharp flared bow (-Z North).
 * - Single forward 40 mm Bofors gun mount in an open steel shield tub (recoil + muzzle flash on `fire`).
 * - Boxy naval wheelhouse bridge amidships with recessed glass windows, wing rails, short
 *   lattice signal/radar mast, life buoys, and twin exhaust funnel stack.
 * - Twin stern steel depth-charge racks carrying cylindrical dark depth-charge drums.
 * - UN pale-blue `markTeam` hull sheer stripes & hollow bridge-roof perimeter trim.
 * - Ship animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`):
 *   - `idle` (2): gentle harbour roll at rest with soft waterline ripple.
 *   - `move` (2): V-shaped white bow wave & churning twin stern wake trails.
 *   - `fire` (2): 40 mm bow gun recoil + muzzle flash (`muzzles` set to barrel tip).
 *   - `death` (3): progressive bow-first sinking/listing into expanding white foam.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const hullGrey = materials.createArmorMaterial("#78828A", { seed: 2701, seamCount: 3, rivetDensity: 0.65, wear: 0.44 });
    const deckGrey = materials.createArmorMaterial("#5D666E", { seed: 2702, seamCount: 3, rivetDensity: 0.45, wear: 0.48 });
    const lightGrey = materials.createArmorMaterial("#929CA4", { seed: 2703, seamCount: 2, rivetDensity: 0.50, wear: 0.36 });
    const oxideRed = materials.createArmorMaterial("#7A332C", { seed: 2704, seamCount: 1, rivetDensity: 0.15, wear: 0.45 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2705, seamCount: 1, rivetDensity: 0.12, wear: 0.25 });
    const darkSteel = materials.createMetalMaterial("#282E34", { seed: 2706, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#464E56", { seed: 2707, roughness: 0.40, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#C29E50", { seed: 2708, roughness: 0.34, metalness: 0.80 });
    const buoyOrange = materials.createArmorMaterial("#D95E26", { seed: 2709, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const bridgeGlass = new THREE.MeshStandardMaterial({ color: "#28404E", roughness: 0.16, metalness: 0.56 });
    const mastLamp = materials.createEmissiveMaterial("#FFE8A0", 1.5);
    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);

    const foamBright = new THREE.MeshBasicMaterial({
        color: "#F0F8FF",
        transparent: true,
        opacity: 0.36,
        depthWrite: false
    });
    const foamSoft = new THREE.MeshBasicMaterial({
        color: "#C4E2F6",
        transparent: true,
        opacity: 0.24,
        depthWrite: false
    });

    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    // --- Sleek Flared Harbour Launch Hull (~5.5m L x 1.78m W) ---
    // Waterline red oxide boot-topping
    const bootMain = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 3.82), oxideRed);
    bootMain.position.set(0, 0.14, 0.44);
    hullGroup.add(bootMain);
    const bootBow = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.48, 4), oxideRed);
    bootBow.rotation.x = -Math.PI / 2;
    bootBow.rotation.y = Math.PI / 4;
    bootBow.scale.set(1.26, 1.0, 0.22);
    bootBow.position.set(0, 0.14, -2.08);
    hullGroup.add(bootBow);

    // Main haze-grey freeboard hull
    const hullBody = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.54, 3.88), hullGrey);
    hullBody.position.set(0, 0.50, 0.42);
    hullGroup.add(hullBody);
    const bowProw = new THREE.Mesh(new THREE.ConeGeometry(0.98, 1.62, 4), hullGrey);
    bowProw.rotation.x = -Math.PI / 2;
    bowProw.rotation.y = Math.PI / 4;
    bowProw.scale.set(1.24, 1.0, 0.42);
    bowProw.position.set(0, 0.52, -2.18);
    hullGroup.add(bowProw);

    // Main weather deck & raised forecastle lip
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 3.78), deckGrey);
    mainDeck.position.set(0, 0.79, 0.42);
    hullGroup.add(mainDeck);
    const focsle = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 1.18), lightGrey);
    focsle.position.set(0, 0.86, -1.04);
    hullGroup.add(focsle);
    // Low grey gunwale rub-rail around aft deck
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 3.76), lightGrey);
        rail.position.set(side * 0.85, 0.86, 0.42);
        hullGroup.add(rail);
        // UN pale-blue hull sheer team stripe along both flanks
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 2.38), unBlue);
        stripe.position.set(side * 0.89, 0.56, 0.22);
        markTeam(stripe);
        hullGroup.add(stripe);
    }
    // Stern transom plate
    const transom = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.56, 0.12), deckGrey);
    transom.position.set(0, 0.50, 2.34);
    hullGroup.add(transom);
    // Anchor winch bollard on bow
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8), darkSteel);
    bollard.position.set(0, 0.96, -2.02);
    hullGroup.add(bollard);

    // --- Forward 40 mm Bofors Gun Mount in Open Steel Tub ---
    const turret = new THREE.Group();
    turret.position.set(0, 0.94, -1.26);
    hullGroup.add(turret);

    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.60, 0.30, 12, 1, true), lightGrey);
    tub.position.set(0, 0.16, 0);
    turret.add(tub);
    const tubFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.08, 12), deckGrey);
    tubFloor.position.set(0, 0.04, 0);
    turret.add(tubFloor);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.34, 8), darkSteel);
    pedestal.position.set(0, 0.22, 0);
    turret.add(pedestal);
    const gunShield = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.10), hullGrey);
    gunShield.position.set(0, 0.40, -0.18);
    gunShield.rotation.x = 0.24;
    turret.add(gunShield);
    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.26), brass);
    ammoBox.position.set(0.24, 0.44, 0.02);
    turret.add(ammoBox);

    const barrelGroup = new THREE.Group();
    turret.add(barrelGroup);
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 0.46), darkSteel);
    breech.position.set(0, 0.42, -0.02);
    barrelGroup.add(breech);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.072, 1.32, 10), gunSteel);
    barrel.rotation.x = Math.PI / 2 - 0.06;
    barrel.position.set(0, 0.46, -0.82);
    barrelGroup.add(barrel);
    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.18, 8), darkSteel);
    flashHider.rotation.x = Math.PI / 2 - 0.06;
    flashHider.position.set(0, 0.50, -1.48);
    barrelGroup.add(flashHider);

    // --- Boxy Naval Wheelhouse Bridge Amidships ---
    const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.72, 1.62), hullGrey);
    bridgeBase.position.set(0, 1.16, 0.28);
    hullGroup.add(bridgeBase);
    const bridgeUpper = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 1.16), lightGrey);
    bridgeUpper.position.set(0, 1.78, 0.14);
    hullGroup.add(bridgeUpper);

    // Recessed dark glass bridge windows (front & sides)
    for (const sx of [-0.30, 0.30]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.08), bridgeGlass);
        win.position.set(sx, 1.84, -0.44);
        hullGroup.add(win);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.58), bridgeGlass);
        sWin.position.set(side * 0.59, 1.84, 0.08);
        hullGroup.add(sWin);
        // Port/starboard navigation lights on bridge wings
        const nav = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), side < 0 ? navRed : navGreen);
        nav.position.set(side * 0.68, 1.56, -0.26);
        hullGroup.add(nav);
        // Orange lifebuoy mounted on wheelhouse flank
        const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 10), buoyOrange);
        buoy.rotation.y = Math.PI / 2;
        buoy.position.set(side * 0.66, 1.24, 0.64);
        hullGroup.add(buoy);
    }

    // Bridge roof & hollow UN pale-blue perimeter collar trim
    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.09, 1.24), deckGrey);
    bridgeRoof.position.set(0, 2.09, 0.14);
    hullGroup.add(bridgeRoof);
    for (const sz of [-0.44, 0.72]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.08, 0.12), unBlue);
        tx.position.set(0, 2.15, sz);
        markTeam(tx);
        hullGroup.add(tx);
    }
    for (const sx of [-0.58, 0.58]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.08), unBlue);
        tz.position.set(sx, 2.15, 0.14);
        markTeam(tz);
        hullGroup.add(tz);
    }

    // Short lattice signal/radar mast & funnel exhaust stack behind wheelhouse
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.74, 10), darkSteel);
    funnel.scale.set(0.85, 1.0, 1.25);
    funnel.position.set(0, 1.86, 0.88);
    funnel.rotation.x = 0.16;
    hullGroup.add(funnel);
    const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.10, 10), unBlue);
    funnelCap.scale.set(0.85, 1.0, 1.25);
    funnelCap.position.set(0, 2.20, 0.93);
    funnelCap.rotation.x = 0.16;
    markTeam(funnelCap);
    hullGroup.add(funnelCap);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 1.18, 6), darkSteel);
    mast.position.set(0, 2.66, 0.18);
    hullGroup.add(mast);
    const yard = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.045, 0.045), lightGrey);
    yard.position.set(0, 2.94, 0.18);
    hullGroup.add(yard);
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.08), lightGrey);
    radarBar.position.set(0, 3.24, 0.18);
    hullGroup.add(radarBar);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), mastLamp);
    lamp.position.set(0, 3.32, 0.18);
    hullGroup.add(lamp);

    // --- Twin Stern Depth-Charge Racks & Cylindrical Drums ---
    for (const side of [-1, 1]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.86), darkSteel);
        rack.position.set(side * 0.44, 0.94, 1.86);
        rack.rotation.x = -0.14;
        hullGroup.add(rack);
        for (const dz of [1.62, 1.88, 2.14]) {
            const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.34, 8), darkSteel);
            drum.rotation.z = Math.PI / 2;
            drum.position.set(side * 0.44, 1.08 + (dz - 1.62) * -0.12, dz);
            hullGroup.add(drum);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 8), buoyOrange);
            band.rotation.z = Math.PI / 2;
            band.position.set(side * 0.44, 1.08 + (dz - 1.62) * -0.12, dz);
            hullGroup.add(band);
        }
    }

    // --- Waterline Wake, Bow Wave & Sinking Foam Effects ---
    const rippleIdle = new THREE.Group();
    const wakeA = new THREE.Group();
    const wakeB = new THREE.Group();
    const sinkFoam = new THREE.Group();
    root.add(rippleIdle, wakeA, wakeB, sinkFoam);

    // Subtle idle water ring
    const idleRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.18, 20), foamSoft);
    idleRing.rotation.x = -Math.PI / 2;
    idleRing.scale.set(1.0, 2.35, 1.0);
    idleRing.position.set(0, 0.03, 0.12);
    rippleIdle.add(idleRing);

    const buildWake = (group, spread, len) => {
        // V-shaped white bow wave spray
        for (const side of [-1, 1]) {
            const bowSpray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.48), foamBright);
            bowSpray.position.set(side * (0.68 + spread * 0.08), 0.05, -1.92);
            bowSpray.rotation.y = side * 0.46;
            group.add(bowSpray);

            const sideStreak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, len), foamSoft);
            sideStreak.position.set(side * (1.02 + spread * 0.12), 0.04, 0.85);
            sideStreak.rotation.y = side * 0.08;
            group.add(sideStreak);
        }
        // Churning stern prop wash
        const wash = new THREE.Mesh(new THREE.BoxGeometry(0.86 + spread * 0.16, 0.035, 1.42 + spread * 0.35), foamBright);
        wash.position.set(0, 0.04, 3.05 + spread * 0.12);
        group.add(wash);
    };
    buildWake(wakeA, 0.0, 2.95);
    buildWake(wakeB, 0.55, 3.35);

    const sFoamOuter = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.15, 18), foamSoft);
    sFoamOuter.rotation.x = -Math.PI / 2;
    sFoamOuter.scale.set(1.05, 1.85, 1.0);
    sFoamOuter.position.set(0, 0.22, 0.2);
    const sFoamInner = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.58, 16), foamBright);
    sFoamInner.rotation.x = -Math.PI / 2;
    sFoamInner.scale.set(0.95, 1.65, 1.0);
    sFoamInner.position.set(0, 0.24, 0.2);
    sinkFoam.add(sFoamOuter, sFoamInner);

    function applyPose(anim, frameIdx) {
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        barrelGroup.position.z = 0;
        rippleIdle.visible = false;
        wakeA.visible = false;
        wakeB.visible = false;
        sinkFoam.visible = false;
        radarBar.rotation.y = frameIdx * 0.9;

        if (anim === "idle") {
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.03 : -0.03;
            hullGroup.position.y = frameIdx % 2 === 0 ? 0.0 : -0.03;
            rippleIdle.visible = true;
        } else if (anim === "move") {
            hullGroup.rotation.x = 0.035; // slight planing bow lift
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.018 : -0.018;
            wakeA.visible = frameIdx % 2 === 0;
            wakeB.visible = frameIdx % 2 === 1;
        } else if (anim === "fire") {
            rippleIdle.visible = true;
            barrelGroup.position.z = frameIdx === 0 ? 0.26 : 0.08;
        } else if (anim === "death") {
            // Sinking bow-first into expanding foam (no ground wreck)
            sinkFoam.visible = true;
            const stage = Math.min(2, frameIdx);
            hullGroup.position.y = -0.18 - stage * 0.24;
            hullGroup.rotation.x = -0.12 - stage * 0.14;
            hullGroup.rotation.z = 0.12 + stage * 0.12;
            sinkFoam.scale.setScalar(0.88 + stage * 0.16);
        }
    }

    applyPose("idle", 0);

    return {
        root,
        turret,
        muzzles: [new THREE.Vector3(0, 1.44, -2.74)],
        applyPose
    };
}
