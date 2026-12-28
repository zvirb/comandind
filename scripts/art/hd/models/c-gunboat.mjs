/**
 * Faction C 1950s GEC Oerlikon Patrol Launch (GC-U27, sprite id `c-gunboat`, role `gunboat`).
 * Period look (1947-1956 fast Swiss aluminium-and-steel motor launch; ~3x1 tiles):
 * - Completely distinct hull from `a-gunboat` and `b-gunboat`: sleek brushed-aluminium &
 *   alpine slate-ivory hull over Gotthard-granite lower chine with flush sharp V-bow (`makeBowGeo`).
 * - Forward twin 20 mm Oerlikon cannon mount (`turret` + dual `muzzles`) with drum magazines,
 *   open steel shield, recoil, and muzzle flash.
 * - Streamlined glazed Swiss wheelhouse bridge with hollow `markTeam` roof collar & hull sheer
 *   stripes, brass air-horn, and signature horizontal optical rangefinder mast behind the bridge.
 * - Strictly NO bare copper (Tier 1), NO Tesla coils/lightning/domes.
 * - Ship animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`), soft foam (`opacity <= 0.30/0.20`):
 *   - `idle` (2): gentle harbour roll with soft waterline ripple (no cargo toggling).
 *   - `move` (2): planing bow lift + V-shaped bow spray & stern prop wash.
 *   - `fire` (2): twin 20 mm Oerlikon recoil + muzzle flash.
 *   - `death` (3): progressive bow-first sinking/listing into expanding foam.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2751, seamCount: 3, rivetDensity: 0.55, wear: 0.28 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2752, seamCount: 2, rivetDensity: 0.38, wear: 0.22 });
    const granite = materials.createArmorMaterial("#666C70", { seed: 2753, seamCount: 2, rivetDensity: 0.55, wear: 0.36 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2754, seamCount: 2, rivetDensity: 0.45, wear: 0.32 });
    const aluminium = materials.createMetalMaterial("#C8D2D8", { seed: 2755, roughness: 0.24, metalness: 0.84 });
    const gunSteel = materials.createMetalMaterial("#464E56", { seed: 2756, roughness: 0.40, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2757, roughness: 0.32, metalness: 0.82 });
    const teamStripeMat = materials.createArmorMaterial("#C8CFD4", { seed: 2758, seamCount: 1, rivetDensity: 0.10, wear: 0.20 });
    const buoyOrange = materials.createArmorMaterial("#D95E26", { seed: 2759, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.54 });
    const mastLamp = materials.createEmissiveMaterial("#FFE8A0", 1.5);
    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);

    // Keep opacity <= 0.30 so postprocess-hd.py does not draw a hard black contour around foam.
    const foamBright = new THREE.MeshBasicMaterial({
        color: "#F0F8FF",
        transparent: true,
        opacity: 0.30,
        depthWrite: false
    });
    const foamSoft = new THREE.MeshBasicMaterial({
        color: "#C4E2F6",
        transparent: true,
        opacity: 0.20,
        depthWrite: false
    });

    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const makeBowGeo = (len) => {
        const g = new THREE.ConeGeometry(Math.SQRT1_2, len, 4);
        g.rotateY(Math.PI / 4);
        g.rotateX(-Math.PI / 2);
        return g;
    };

    // --- Sleek Swiss Aluminium-and-Steel Motor Launch Hull (~5.5m L x 1.72m W) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.24, 3.74), granite);
    lowerHull.position.set(0, 0.14, 0.48);
    hullGroup.add(lowerHull);
    const lowerBow = new THREE.Mesh(makeBowGeo(1.76), granite);
    lowerBow.scale.set(1.62, 0.24, 1.0);
    lowerBow.position.set(0, 0.14, -2.27);
    hullGroup.add(lowerBow);

    // Main brushed-aluminium & ivory freeboard hull
    const hullBody = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.50, 3.80), ivoryMain);
    hullBody.position.set(0, 0.50, 0.46);
    hullGroup.add(hullBody);
    const upperBow = new THREE.Mesh(makeBowGeo(1.88), ivoryHi);
    upperBow.scale.set(1.72, 0.50, 1.0);
    upperBow.position.set(0, 0.50, -2.38);
    hullGroup.add(upperBow);

    // Aluminium weather deck & raised streamlined foredeck
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.08, 3.72), aluminium);
    mainDeck.position.set(0, 0.78, 0.46);
    hullGroup.add(mainDeck);
    const focsle = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 1.24), ivoryHi);
    focsle.position.set(0, 0.84, -1.04);
    hullGroup.add(focsle);
    // Rub-rails & team sheer stripes
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.74), aluminium);
        rail.position.set(side * 0.88, 0.74, 0.46);
        hullGroup.add(rail);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 2.52), teamStripeMat);
        stripe.position.set(side * 0.88, 0.50, 0.24);
        markTeam(stripe);
        hullGroup.add(stripe);
    }
    const transom = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.52, 0.12), granite);
    transom.position.set(0, 0.49, 2.34);
    hullGroup.add(transom);
    const bowBollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.18, 8), brass);
    bowBollard.position.set(0, 0.90, -2.06);
    hullGroup.add(bowBollard);

    // --- Forward Twin 20 mm Oerlikon Cannon Mount ---
    const turret = new THREE.Group();
    turret.position.set(0, 0.92, -1.24);
    hullGroup.add(turret);

    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.54, 0.24, 12, 1, true), ivoryMain);
    tub.position.set(0, 0.12, 0);
    turret.add(tub);
    const tubFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 12), slateRoof);
    tubFloor.position.set(0, 0.04, 0);
    turret.add(tubFloor);

    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.36, 0.04);
    turret.add(barrelGroup);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.10), ivoryHi);
    shield.position.set(0, 0.06, -0.18);
    shield.rotation.x = -0.16;
    barrelGroup.add(shield);
    for (const sx of [-0.14, 0.14]) {
        const rec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.44), gunSteel);
        rec.position.set(sx, 0.04, -0.12);
        barrelGroup.add(rec);
        // Classic Oerlikon top-mounted drum magazine
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), granite);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(sx, 0.19, -0.16);
        barrelGroup.add(drum);
        // Long slim 20 mm barrel + conical flash suppressor
        const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 1.06, 8), gunSteel);
        brl.rotation.x = Math.PI / 2;
        brl.position.set(sx, 0.05, -0.74);
        barrelGroup.add(brl);
        const hider = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.034, 0.14, 8), aluminium);
        hider.rotation.x = Math.PI / 2;
        hider.position.set(sx, 0.05, -1.24);
        barrelGroup.add(hider);
    }

    // --- Streamlined Glazed Swiss Wheelhouse & Optical Rangefinder Mast ---
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.62, 1.54), ivoryMain);
    cabin.position.set(0, 1.12, 0.24);
    hullGroup.add(cabin);
    const bridgeWinF = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.28, 0.10), opticalGlass);
    bridgeWinF.position.set(0, 1.26, -0.52);
    bridgeWinF.rotation.x = -0.24;
    hullGroup.add(bridgeWinF);
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.92), opticalGlass);
        sWin.position.set(side * 0.57, 1.26, 0.14);
        hullGroup.add(sWin);
        const nav = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.10), side === -1 ? navRed : navGreen);
        nav.position.set(side * 0.58, 1.44, -0.34);
        hullGroup.add(nav);
    }
    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.10, 1.58), slateRoof);
    bridgeRoof.position.set(0, 1.46, 0.24);
    hullGroup.add(bridgeRoof);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.22, 8), brass);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0.32, 1.56, -0.26);
    hullGroup.add(horn);
    // Hollow team-colour roof collar
    for (const sz of [-0.48, 0.96]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.10), teamStripeMat);
        tx.position.set(0, 1.54, sz);
        markTeam(tx);
        hullGroup.add(tx);
    }
    for (const sx of [-0.54, 0.54]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 1.36), teamStripeMat);
        tz.position.set(sx, 1.54, 0.24);
        markTeam(tz);
        hullGroup.add(tz);
    }

    // Signature Optical Rangefinder Mast (horizontal stereoscopic bar with dual lenses)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.92, 8), aluminium);
    mast.position.set(0, 1.94, 0.58);
    hullGroup.add(mast);
    const rfPivot = new THREE.Group();
    rfPivot.position.set(0, 2.26, 0.58);
    hullGroup.add(rfPivot);
    const rfBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 0.16), ivoryHi);
    rfPivot.add(rfBar);
    const rfBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.20), brass);
    rfPivot.add(rfBand);
    for (const side of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 8), opticalGlass);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.44, 0, -0.10);
        rfPivot.add(lens);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mastLamp);
    lamp.position.set(0, 2.46, 0.58);
    hullGroup.add(lamp);

    // Life buoy & aft streamlined engine deck casing
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 10), buoyOrange);
    buoy.rotation.y = Math.PI / 2;
    buoy.position.set(0.60, 1.12, 0.72);
    hullGroup.add(buoy);
    const engineBox = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 1.04), aluminium);
    engineBox.position.set(0, 0.92, 1.66);
    hullGroup.add(engineBox);
    for (const sx of [-0.28, 0.28]) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.42), slateRoof);
        vent.position.set(sx, 1.06, 1.66);
        hullGroup.add(vent);
    }

    // --- Waterline Wake, Bow Wave & Sinking Foam Effects (`opacity <= 0.30`) ---
    const rippleIdle = new THREE.Group();
    const wakeA = new THREE.Group();
    const wakeB = new THREE.Group();
    const sinkFoam = new THREE.Group();
    root.add(rippleIdle, wakeA, wakeB, sinkFoam);

    const idleRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.15, 20), foamSoft);
    idleRing.rotation.x = -Math.PI / 2;
    idleRing.scale.set(1.0, 2.35, 1.0);
    idleRing.position.set(0, 0.03, 0.12);
    rippleIdle.add(idleRing);

    const buildWake = (group, spread, len) => {
        for (const side of [-1, 1]) {
            const bowSpray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.56), foamBright);
            bowSpray.position.set(side * (0.68 + spread * 0.08), 0.05, -2.02);
            bowSpray.rotation.y = side * 0.44;
            group.add(bowSpray);

            const sideStreak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, len), foamSoft);
            sideStreak.position.set(side * (1.00 + spread * 0.12), 0.04, 0.88);
            sideStreak.rotation.y = side * 0.08;
            group.add(sideStreak);
        }
        const wash = new THREE.Mesh(new THREE.BoxGeometry(0.84 + spread * 0.16, 0.035, 1.48 + spread * 0.35), foamBright);
        wash.position.set(0, 0.04, 3.06 + spread * 0.12);
        group.add(wash);
    };
    buildWake(wakeA, 0.0, 2.95);
    buildWake(wakeB, 0.52, 3.35);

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
        barrelGroup.position.z = 0.04;
        rfPivot.rotation.y = 0;
        rippleIdle.visible = false;
        wakeA.visible = false;
        wakeB.visible = false;
        sinkFoam.visible = false;

        if (anim === "idle") {
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.025 : -0.025;
            hullGroup.position.y = frameIdx % 2 === 0 ? 0.0 : -0.02;
            rippleIdle.visible = true;
        } else if (anim === "move") {
            hullGroup.rotation.x = 0.036;
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.015 : -0.015;
            wakeA.visible = frameIdx % 2 === 0;
            wakeB.visible = frameIdx % 2 === 1;
        } else if (anim === "fire") {
            rippleIdle.visible = true;
            barrelGroup.position.z = frameIdx === 0 ? 0.22 : 0.08;
        } else if (anim === "death") {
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
        muzzles: [
            new THREE.Vector3(-0.14, 1.33, -2.50),
            new THREE.Vector3(0.14, 1.33, -2.50)
        ],
        applyPose
    };
}
