/**
 * Faction B 1950s NALF Torpedo Boat (GB-U29, sprite id `b-gunboat`, role `gunboat`).
 * Period look (1947-1956 wooden speedboat with sharp bow, twin torpedo tubes & MG; ~3x1 tiles):
 * - Completely distinct hull from `a-gunboat`: varnished mahogany-timber & charcoal-slate fast
 *   planing speedboat hull with sharp V-bow (-Z North), brushed chrome rub-rail & bow trim,
 *   and crimson `markTeam` hull sheer stripes.
 * - Twin angled side torpedo launch tubes flanking the cockpit with gleaming brass warhead noses.
 * - Forward ring-mounted heavy machine gun turret (`turret` + `muzzles` for recoil & muzzle flash).
 * - Low open/windshielded cockpit bridge with patched canvas awning framed by hollow crimson
 *   `markTeam` collar trim, short timber signal mast, life buoy, and twin stern exhaust stacks.
 * - Ship animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`):
 *   - `idle` (2): gentle harbour roll with soft waterline ripple (no cargo toggling).
 *   - `move` (2): planing bow lift + V-shaped bow spray & churning stern prop wash.
 *   - `fire` (2): forward heavy MG recoil + muzzle flash.
 *   - `death` (3): progressive bow-first sinking/listing into expanding foam (`opacity <= 0.36`).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const mahogany = materials.createArmorMaterial("#9C6842", { seed: 2901, seamCount: 3, rivetDensity: 0.10, wear: 0.44 });
    const teakDeck = materials.createArmorMaterial("#B58656", { seed: 2902, seamCount: 4, rivetDensity: 0, wear: 0.48 });
    const hullDark = materials.createArmorMaterial("#485058", { seed: 2903, seamCount: 2, rivetDensity: 0.45, wear: 0.50 });
    const slateTrim = materials.createArmorMaterial("#626C76", { seed: 2904, seamCount: 2, rivetDensity: 0.42, wear: 0.44 });
    const teamRed = materials.createArmorMaterial("#C82E26", { seed: 2905, seamCount: 1, rivetDensity: 0.12, wear: 0.30 });
    const canvasTop = materials.createArmorMaterial("#C8B992", { seed: 2906, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const chrome = materials.createMetalMaterial("#CBD3DA", { seed: 2907, roughness: 0.24, metalness: 0.86 });
    const gunSteel = materials.createMetalMaterial("#464E56", { seed: 2908, roughness: 0.40, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#CFA852", { seed: 2909, roughness: 0.30, metalness: 0.84 });
    const buoyOrange = materials.createArmorMaterial("#D95E26", { seed: 2910, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const bridgeGlass = new THREE.MeshStandardMaterial({ color: "#365466", roughness: 0.16, metalness: 0.54 });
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

    // --- Fast Wooden Planing Speedboat Hull with Sharp V-Bow (-Z North) ---
    const lowerChine = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 3.68), hullDark);
    lowerChine.position.set(0, 0.14, 0.48);
    hullGroup.add(lowerChine);
    const makeBowGeo = (len) => {
        const g = new THREE.ConeGeometry(Math.SQRT1_2, len, 4);
        g.rotateY(Math.PI / 4);
        g.rotateX(-Math.PI / 2);
        return g;
    };
    const chineBow = new THREE.Mesh(makeBowGeo(1.76), hullDark);
    chineBow.scale.set(1.56, 0.24, 1.0);
    chineBow.position.set(0, 0.14, -2.24);
    hullGroup.add(chineBow);

    // Mahogany planked topsides
    const hullBody = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.48, 3.74), mahogany);
    hullBody.position.set(0, 0.48, 0.46);
    hullGroup.add(hullBody);
    const bowProw = new THREE.Mesh(makeBowGeo(1.88), mahogany);
    bowProw.scale.set(1.66, 0.48, 1.0);
    bowProw.position.set(0, 0.48, -2.35);
    hullGroup.add(bowProw);

    // Varnished teak deck & raised bow spray rail
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 3.64), teakDeck);
    mainDeck.position.set(0, 0.74, 0.46);
    hullGroup.add(mainDeck);
    const foreDeck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 1.24), teakDeck);
    foreDeck.position.set(0, 0.80, -1.06);
    hullGroup.add(foreDeck);
    // Chrome rub-rails & crimson team sheer stripes
    for (const side of [-1, 1]) {
        const rub = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 3.66), chrome);
        rub.position.set(side * 0.86, 0.72, 0.46);
        hullGroup.add(rub);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 2.34), teamRed);
        stripe.position.set(side * 0.85, 0.52, 0.24);
        markTeam(stripe);
        hullGroup.add(stripe);
    }
    const transom = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.50, 0.12), hullDark);
    transom.position.set(0, 0.48, 2.32);
    hullGroup.add(transom);
    // Bow chrome cleat & mast pennant rod
    const bowCleat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.10), chrome);
    bowCleat.position.set(0, 0.86, -2.08);
    hullGroup.add(bowCleat);

    // --- Twin Angled Side Torpedo Launch Tubes (signature silhouette!) ---
    for (const side of [-1, 1]) {
        const tubeGroup = new THREE.Group();
        tubeGroup.position.set(side * 0.66, 0.96, 0.62);
        tubeGroup.rotation.y = side * -0.10; // angled slightly outward forward
        hullGroup.add(tubeGroup);

        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.32, 12), slateTrim);
        tube.rotation.x = Math.PI / 2;
        tubeGroup.add(tube);
        // Chrome mounting bands
        for (const bz of [-0.72, 0.0, 0.72]) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.09, 12), chrome);
            band.rotation.x = Math.PI / 2;
            band.position.set(0, 0, bz);
            tubeGroup.add(band);
        }
        // Gleaming brass torpedo warhead nose peeking from the muzzle
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), brass);
        nose.scale.set(1, 1, 1.35);
        nose.position.set(0, 0, -1.16);
        tubeGroup.add(nose);
        // Rear breech cap
        const breech = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.10, 10), hullDark);
        breech.rotation.x = Math.PI / 2;
        breech.position.set(0, 0, 1.18);
        tubeGroup.add(breech);
    }

    // --- Forward Ring-Mounted Heavy Machine Gun Turret ---
    const turret = new THREE.Group();
    turret.position.set(0, 0.88, -1.24);
    hullGroup.add(turret);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.20, 12, 1, true), slateTrim);
    ring.position.set(0, 0.10, 0);
    turret.add(ring);
    const ringFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.07, 12), hullDark);
    ringFloor.position.set(0, 0.03, 0);
    turret.add(ringFloor);

    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.32, 0.04);
    turret.add(barrelGroup);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.08), slateTrim);
    shield.position.set(0, 0.04, -0.18);
    shield.rotation.x = -0.18;
    barrelGroup.add(shield);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.44), gunSteel);
    receiver.position.set(0, 0.02, -0.12);
    barrelGroup.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.88, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.62);
    barrelGroup.add(barrel);
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.40, 8), chrome);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(0, 0.04, -0.44);
    barrelGroup.add(jacket);

    // --- Low Streamlined Cockpit Bridge & Patched Canvas Awning ---
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.56, 1.38), mahogany);
    cabin.position.set(0, 1.06, 0.16);
    hullGroup.add(cabin);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.12), bridgeGlass);
    windshield.position.set(0, 1.24, -0.52);
    windshield.rotation.x = -0.32;
    hullGroup.add(windshield);
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.68), bridgeGlass);
        sWin.position.set(side * 0.49, 1.22, 0.06);
        hullGroup.add(sWin);
        const nav = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.10), side === -1 ? navRed : navGreen);
        nav.position.set(side * 0.50, 1.38, -0.36);
        hullGroup.add(nav);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.09, 1.46), canvasTop);
    awning.position.set(0, 1.38, 0.18);
    hullGroup.add(awning);
    for (const sz of [-0.52, 0.88]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 0.10), teamRed);
        tx.position.set(0, 1.44, sz);
        markTeam(tx);
        hullGroup.add(tx);
    }
    for (const sx of [-0.49, 0.49]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 1.30), teamRed);
        tz.position.set(sx, 1.44, 0.18);
        markTeam(tz);
        hullGroup.add(tz);
    }

    // Life buoy & short wooden signal mast
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 10), buoyOrange);
    buoy.rotation.y = Math.PI / 2;
    buoy.position.set(0.52, 1.06, 0.64);
    hullGroup.add(buoy);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.92, 6), teakDeck);
    mast.position.set(0, 1.84, 0.48);
    hullGroup.add(mast);
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.04), teakDeck);
    crossArm.position.set(0, 2.08, 0.48);
    hullGroup.add(crossArm);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mastLamp);
    lamp.position.set(0, 2.32, 0.48);
    hullGroup.add(lamp);

    // Aft engine hatch & twin chrome exhaust stacks
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.92), slateTrim);
    hatch.position.set(0, 0.88, 1.62);
    hullGroup.add(hatch);
    for (const sx of [-0.26, 0.26]) {
        const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.36, 8), chrome);
        ex.rotation.x = 0.26;
        ex.position.set(sx, 0.84, 2.26);
        hullGroup.add(ex);
    }

    // --- Waterline Wake, Bow Wave & Sinking Foam Effects (`opacity <= 0.36`) ---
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
        rippleIdle.visible = false;
        wakeA.visible = false;
        wakeB.visible = false;
        sinkFoam.visible = false;

        if (anim === "idle") {
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.03 : -0.03;
            hullGroup.position.y = frameIdx % 2 === 0 ? 0.0 : -0.03;
            rippleIdle.visible = true;
        } else if (anim === "move") {
            hullGroup.rotation.x = 0.04; // fast planing bow lift
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.018 : -0.018;
            wakeA.visible = frameIdx % 2 === 0;
            wakeB.visible = frameIdx % 2 === 1;
        } else if (anim === "fire") {
            rippleIdle.visible = true;
            barrelGroup.position.z = frameIdx === 0 ? 0.24 : 0.08;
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
        muzzles: [new THREE.Vector3(0, 1.24, -2.26)],
        applyPose
    };
}
