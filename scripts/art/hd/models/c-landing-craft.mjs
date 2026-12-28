/**
 * Faction C 1950s GEC Twin-Hull Landing Lighter (GC-U28, sprite id `c-landing-craft`, role `landing-craft`).
 * Period look (1947-1956 Swiss twin-hull catamaran steel landing lighter; ~5x3 tiles):
 * - Completely distinct from `a-landing-craft` and `b-landing-craft`: two slim welded Gotthard-granite
 *   & alpine slate-ivory steel catamaran hulls (`x = ±1.06`, each with its own flush `makeBowGeo`
 *   sharp prow!) bridged by a wide flat open aluminium vehicle deck that visibly fits a builder.
 * - Hydraulic steel bow ramp hinged between the twin bows (-Z North) flanked by brass hydraulic
 *   guide posts & rams; lowers forward smoothly in `unload` while GEC crates & canisters roll off.
 * - Aft streamlined glazed Swiss control cabin (+Z South) with hollow `markTeam` roof collar,
 *   brass air-horn, optical rangefinder bar, nav lights & orange lifebuoy.
 * - Strictly unarmed (`muzzles: []`), NO bare copper (Tier 1), NO Tesla coils/lightning/domes.
 * - Animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`, `unload: 3`), soft foam (`opacity <= 0.30/0.20`):
 *   - `idle` (2): gentle roll with soft ripple, clean open deck (no blinking across idle frames!).
 *   - `move` (2): slight bow lift + twin-hull bow spray & stern prop wash, open deck.
 *   - `unload` (3): hydraulic bow ramp lowers forward while reagent crates & canisters roll off.
 *   - `death` (3): progressive bow-first sinking/listing into expanding foam.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2851, seamCount: 3, rivetDensity: 0.55, wear: 0.28 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2852, seamCount: 2, rivetDensity: 0.38, wear: 0.22 });
    const granite = materials.createArmorMaterial("#666C70", { seed: 2853, seamCount: 3, rivetDensity: 0.58, wear: 0.36 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2854, seamCount: 2, rivetDensity: 0.45, wear: 0.32 });
    const enamelBox = materials.createArmorMaterial("#485852", { seed: 2855, seamCount: 1, rivetDensity: 0.14, wear: 0.26 });
    const aluminium = materials.createMetalMaterial("#C8D2D8", { seed: 2856, roughness: 0.26, metalness: 0.84 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2857, roughness: 0.32, metalness: 0.82 });
    const teamStripeMat = materials.createArmorMaterial("#C8CFD4", { seed: 2858, seamCount: 1, rivetDensity: 0.10, wear: 0.20 });
    const buoyOrange = materials.createArmorMaterial("#D95E26", { seed: 2859, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.54 });
    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.35);
    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);
    const mastLamp = materials.createEmissiveMaterial("#FFE8A0", 1.4);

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

    // --- Twin Slim Welded Steel Catamaran Hulls (x = ±1.06) ---
    for (const side of [-1, 1]) {
        const hx = side * 1.06;
        // Lower submerged granite pontoon
        const lowerPontoon = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 4.32), granite);
        lowerPontoon.position.set(hx, 0.14, 0.28);
        hullGroup.add(lowerPontoon);
        const lowerBow = new THREE.Mesh(makeBowGeo(1.16), granite);
        lowerBow.scale.set(0.76, 0.28, 1.0);
        lowerBow.position.set(hx, 0.14, -2.46);
        hullGroup.add(lowerBow);

        // Upper ivory hull sponson
        const upperPontoon = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, 4.38), ivoryMain);
        upperPontoon.position.set(hx, 0.56, 0.28);
        hullGroup.add(upperPontoon);
        const upperBow = new THREE.Mesh(makeBowGeo(1.22), ivoryHi);
        upperBow.scale.set(0.82, 0.56, 1.0);
        upperBow.position.set(hx, 0.56, -2.52);
        hullGroup.add(upperBow);

        // Side bulwark coaming & aluminium rub-rail
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 4.36), slateRoof);
        rail.position.set(side * 1.35, 1.04, 0.28);
        hullGroup.add(rail);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 4.40), aluminium);
        cap.position.set(side * 1.35, 1.28, 0.28);
        hullGroup.add(cap);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 3.68), teamStripeMat);
        stripe.position.set(side * 1.49, 0.58, 0.16);
        markTeam(stripe);
        hullGroup.add(stripe);

        // Brass deck mooring bollards
        for (const bz of [-1.42, -0.26, 0.90]) {
            const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 8), brass);
            bol.position.set(side * 1.35, 1.38, bz);
            hullGroup.add(bol);
        }

        // Twin hydraulic ramp winch towers mounted cleanly on each bow shoulder
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.28), granite);
        tower.position.set(side * 1.06, 1.26, -1.96);
        hullGroup.add(tower);
        const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 8), brass);
        piston.rotation.x = 0.28;
        piston.position.set(side * 1.06, 1.38, -2.14);
        hullGroup.add(piston);
    }

    // --- Bridging Flat Open Vehicle Deck (visibly fits a builder!) ---
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.18, 4.18), aluminium);
    bridgeDeck.position.set(0, 0.74, 0.24);
    hullGroup.add(bridgeDeck);
    // Subtle dark deck anti-slip lane strips
    for (const sx of [-0.54, 0.54]) {
        const lane = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 3.52), slateRoof);
        lane.position.set(sx, 0.84, -0.02);
        hullGroup.add(lane);
    }
    const transom = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.58, 0.18), granite);
    transom.position.set(0, 0.88, 2.38);
    hullGroup.add(transom);

    // --- Hydraulic Bow Ramp Hinged Between the Twin Hulls (-Z North) ---
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.78, -1.96);
    hullGroup.add(rampPivot);
    const rampPlate = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.06, 0.14), ivoryMain);
    rampPlate.position.set(0, 0.53, 0);
    rampPivot.add(rampPlate);
    for (let i = -2; i <= 2; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.18), aluminium);
        rib.position.set(i * 0.30, 0.53, -0.02);
        rampPivot.add(rib);
    }
    const rampBar = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.10, 0.18), teamStripeMat);
    rampBar.position.set(0, 0.94, -0.02);
    markTeam(rampBar);
    rampPivot.add(rampBar);

    // --- Aft Streamlined Glazed Swiss Control Cabin (+Z South) ---
    const deckBase = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.52, 1.12), ivoryMain);
    deckBase.position.set(0, 1.08, 1.84);
    hullGroup.add(deckBase);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.66, 0.92), ivoryHi);
    cabin.position.set(0, 1.66, 1.88);
    hullGroup.add(cabin);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 0.09), opticalGlass);
    frontWin.position.set(0, 1.72, 1.42);
    frontWin.rotation.x = -0.18;
    hullGroup.add(frontWin);
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.48), opticalGlass);
        sWin.position.set(side * 0.80, 1.72, 1.88);
        hullGroup.add(sWin);
        const nav = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.11), side === -1 ? navRed : navGreen);
        nav.position.set(side * 1.08, 1.42, 1.38);
        hullGroup.add(nav);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.10, 0.98), slateRoof);
    roof.position.set(0, 2.02, 1.88);
    hullGroup.add(roof);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.24, 8), brass);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0.46, 2.12, 1.56);
    hullGroup.add(horn);
    // Hollow team-colour roof collar
    for (const sz of [1.44, 2.32]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.07, 0.10), teamStripeMat);
        tx.position.set(0, 2.10, sz);
        markTeam(tx);
        hullGroup.add(tx);
    }
    for (const sx of [-0.79, 0.79]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 0.80), teamStripeMat);
        tz.position.set(sx, 2.10, 1.88);
        markTeam(tz);
        hullGroup.add(tz);
    }
    // Compact optical rangefinder bar + mast lamp
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.72, 8), aluminium);
    mast.position.set(0, 2.40, 1.98);
    hullGroup.add(mast);
    const rfBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.14), ivoryHi);
    rfBar.position.set(0, 2.58, 1.98);
    hullGroup.add(rfBar);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mastLamp);
    lamp.position.set(0, 2.80, 1.98);
    hullGroup.add(lamp);
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.042, 6, 10), buoyOrange);
    buoy.rotation.y = Math.PI / 2;
    buoy.position.set(1.10, 1.12, 1.72);
    hullGroup.add(buoy);

    // --- Sealed GEC Reagent Crates & Pressurized Canisters (shown ONLY during `unload`) ---
    const cargoGroup = new THREE.Group();
    hullGroup.add(cargoGroup);
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.56, 1.16), enamelBox);
    crate1.position.set(0, 1.12, -0.44);
    cargoGroup.add(crate1);
    for (const sx of [-0.36, 0.36]) {
        const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 10), aluminium);
        canister.position.set(sx, 1.15, 0.54);
        cargoGroup.add(canister);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.08, 10), sightBlue);
        band.position.set(sx, 1.24, 0.54);
        cargoGroup.add(band);
    }

    // --- Twin-Hull Wake, Bow Wave & Sinking Foam Effects (`opacity <= 0.30`) ---
    const rippleIdle = new THREE.Group();
    const wakeA = new THREE.Group();
    const wakeB = new THREE.Group();
    const sinkFoam = new THREE.Group();
    root.add(rippleIdle, wakeA, wakeB, sinkFoam);

    const idleRing = new THREE.Mesh(new THREE.RingGeometry(1.48, 1.76, 20), foamSoft);
    idleRing.rotation.x = -Math.PI / 2;
    idleRing.scale.set(1.0, 1.78, 1.0);
    idleRing.position.set(0, 0.03, 0.14);
    rippleIdle.add(idleRing);

    const buildWake = (group, spread, len) => {
        for (const side of [-1, 1]) {
            const bow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.24), foamBright);
            bow.position.set(side * (1.06 + spread * 0.08), 0.05, -2.56);
            bow.rotation.y = side * 0.28;
            group.add(bow);
            const wash = new THREE.Mesh(new THREE.BoxGeometry(0.42 + spread * 0.10, 0.035, 1.32 + spread * 0.25), foamBright);
            wash.position.set(side * 1.06, 0.04, 2.98 + spread * 0.12);
            group.add(wash);
            const flank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, len), foamSoft);
            flank.position.set(side * (1.58 + spread * 0.10), 0.04, 0.72);
            group.add(flank);
        }
    };
    buildWake(wakeA, 0.0, 2.75);
    buildWake(wakeB, 0.50, 3.15);

    const sOuter = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.72, 18), foamSoft);
    sOuter.rotation.x = -Math.PI / 2;
    sOuter.scale.set(1.0, 1.65, 1.0);
    sOuter.position.set(0, 0.22, 0.14);
    const sInner = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.88, 16), foamBright);
    sInner.rotation.x = -Math.PI / 2;
    sInner.scale.set(0.95, 1.50, 1.0);
    sInner.position.set(0, 0.24, 0.14);
    sinkFoam.add(sOuter, sInner);

    function applyPose(anim, frameIdx) {
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        rampPivot.rotation.x = 0;
        cargoGroup.visible = false;
        cargoGroup.position.z = 0;
        rippleIdle.visible = false;
        wakeA.visible = false;
        wakeB.visible = false;
        sinkFoam.visible = false;

        if (anim === "idle") {
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.02 : -0.02;
            rippleIdle.visible = true;
        } else if (anim === "move") {
            hullGroup.rotation.x = 0.024;
            wakeA.visible = frameIdx % 2 === 0;
            wakeB.visible = frameIdx % 2 === 1;
        } else if (anim === "unload") {
            rippleIdle.visible = true;
            const angles = [-0.55, -1.18, -1.62];
            rampPivot.rotation.x = angles[Math.min(2, frameIdx)];
            cargoGroup.position.z = frameIdx === 1 ? -0.45 : 0;
            cargoGroup.visible = frameIdx < 2;
        } else if (anim === "death") {
            sinkFoam.visible = true;
            const stage = Math.min(2, frameIdx);
            hullGroup.position.y = -0.18 - stage * 0.24;
            hullGroup.rotation.x = -0.10 - stage * 0.14;
            hullGroup.rotation.z = 0.08 + stage * 0.10;
            sinkFoam.scale.setScalar(0.90 + stage * 0.16);
        }
    }

    applyPose("idle", 0);

    return {
        root,
        turret: null,
        muzzles: [],
        applyPose
    };
}
