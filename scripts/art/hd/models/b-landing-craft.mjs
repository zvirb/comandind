/**
 * Faction B 1950s NALF Coastal Lighter (GB-U30, sprite id `b-landing-craft`, role `landing-craft`).
 * Period look (1947-1956 old flat cargo lighter with planked bow ramp & tarpaulin cargo):
 * - Distinct from `a-landing-craft`: patched slate-iron & rust-ochre flat barge hull (~5.3m L x 2.86m W)
 *   with heavy side timber rub-strakes, weathered plank well deck, and crimson `markTeam` sheer stripes.
 * - Heavy wooden planks strapped into a steel-framed hinged bow ramp (-Z North) with hand-winch posts.
 * - Aft boxy patched wheelhouse (+Z South) with canvas sun-awning framed by hollow crimson
 *   `markTeam` collar trim, rusty exhaust stack, short timber mast, nav lights & orange lifebuoy.
 * - Strictly unarmed (`muzzles: []`); soft feathered foam (`opacity <= 0.30/0.20`, no contour ring).
 * - Animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`, `unload: 3`):
 *   - `idle` (2): gentle roll with soft ripple, clean open deck (no blinking across idle frames!).
 *   - `move` (2): slight bow lift + bow wave & stern prop wash, open deck.
 *   - `unload` (3): hinged planked bow ramp lowers forward while tarpaulin-covered load slides off.
 *   - `death` (3): progressive bow-first sinking/listing into expanding foam.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const slateHull = materials.createArmorMaterial("#7A8490", { seed: 3001, seamCount: 4, rivetDensity: 0.68, wear: 0.56 });
    const slateDark = materials.createArmorMaterial("#58616C", { seed: 3002, seamCount: 2, rivetDensity: 0.48, wear: 0.58 });
    const rustPatch = materials.createArmorMaterial("#BD724D", { seed: 3003, seamCount: 2, rivetDensity: 0.55, wear: 0.62 });
    const teamRed = materials.createArmorMaterial("#C82E26", { seed: 3004, seamCount: 1, rivetDensity: 0.12, wear: 0.34 });
    const woodPlank = materials.createArmorMaterial("#A88050", { seed: 3005, seamCount: 4, rivetDensity: 0, wear: 0.56 });
    const woodDark = materials.createArmorMaterial("#755634", { seed: 3006, seamCount: 2, rivetDensity: 0, wear: 0.58 });
    const canvasTop = materials.createArmorMaterial("#C6B588", { seed: 3007, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const tarpMat = materials.createArmorMaterial("#BAA472", { seed: 3008, seamCount: 2, rivetDensity: 0, wear: 0.52 });
    const drumOlive = materials.createArmorMaterial("#6E7B58", { seed: 3009, seamCount: 1, rivetDensity: 0, wear: 0.54 });
    const ironSteel = materials.createMetalMaterial("#7E878E", { seed: 3010, roughness: 0.48, metalness: 0.72 });
    const buoyOrange = materials.createArmorMaterial("#D95E26", { seed: 3011, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const bridgeGlass = new THREE.MeshStandardMaterial({ color: "#365264", roughness: 0.18, metalness: 0.52 });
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

    // --- Flat-Bottomed Patched Cargo Lighter Hull (~5.3m L x 2.86m W) ---
    const boot = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.24, 4.96), slateDark);
    boot.position.set(0, 0.12, 0.14);
    hullGroup.add(boot);
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.44, 5.04), slateHull);
    lowerHull.position.set(0, 0.46, 0.14);
    hullGroup.add(lowerHull);

    // Open weathered timber plank well deck (fits a builder!)
    const wellDeck = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.12, 3.68), woodDark);
    wellDeck.position.set(0, 0.68, -0.44);
    hullGroup.add(wellDeck);
    for (let i = -3; i <= 3; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 3.52), i % 2 === 0 ? woodPlank : woodDark);
        plank.position.set(i * 0.30, 0.75, -0.44);
        hullGroup.add(plank);
    }

    // Side bulwarks with welded rust patches, timber rub-strakes & crimson team stripes
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 5.04), slateHull);
        wall.position.set(side * 1.28, 0.94, 0.14);
        hullGroup.add(wall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 5.08), woodPlank);
        cap.position.set(side * 1.28, 1.26, 0.14);
        hullGroup.add(cap);
        // Heavy timber outer rub-strake
        const rub = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 4.86), woodDark);
        rub.position.set(side * 1.46, 0.66, 0.14);
        hullGroup.add(rub);
        // Welded rust-ochre repair patch plates
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 1.12), rustPatch);
        patch.position.set(side * 1.45, 0.94, side === -1 ? -0.96 : 0.42);
        hullGroup.add(patch);
        // Team-colour hull sheer stripe
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 3.68), teamRed);
        stripe.position.set(side * 1.45, 0.44, -0.10);
        markTeam(stripe);
        hullGroup.add(stripe);
        // Winch bollards & front hand-crank ramp winch post
        for (const bz of [-1.62, -0.42, 0.72]) {
            const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 8), ironSteel);
            bol.position.set(side * 1.28, 1.38, bz);
            hullGroup.add(bol);
        }
        const winchPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.22), ironSteel);
        winchPost.position.set(side * 1.22, 1.44, -2.20);
        hullGroup.add(winchPost);
    }
    const transom = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.88, 0.16), slateDark);
    transom.position.set(0, 0.72, 2.64);
    hullGroup.add(transom);

    // --- Hinged Planked Wooden Bow Ramp (-Z North) ---
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.72, -2.36);
    hullGroup.add(rampPivot);
    const rampFrame = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.08, 0.12), ironSteel);
    rampFrame.position.set(0, 0.54, 0);
    rampPivot.add(rampFrame);
    for (let i = -3; i <= 3; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.98, 0.16), i % 2 === 0 ? woodPlank : woodDark);
        plank.position.set(i * 0.29, 0.54, -0.02);
        rampPivot.add(plank);
    }
    for (const ry of [0.22, 0.86]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.09, 0.20), rustPatch);
        strap.position.set(0, ry, -0.02);
        rampPivot.add(strap);
    }

    // --- Aft Patched Wheelhouse Bridge & Canvas Awning (+Z South) ---
    const deckHouse = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.62, 1.18), rustPatch);
    deckHouse.position.set(0, 1.06, 1.98);
    hullGroup.add(deckHouse);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 0.92), slateHull);
    cab.position.set(0, 1.66, 2.02);
    hullGroup.add(cab);
    for (const sx of [-0.36, 0.36]) {
        const fWin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.07), bridgeGlass);
        fWin.position.set(sx, 1.72, 1.56);
        hullGroup.add(fWin);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.44), bridgeGlass);
        sWin.position.set(side * 0.72, 1.72, 2.02);
        hullGroup.add(sWin);
        const nav = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.12), side === -1 ? navRed : navGreen);
        nav.position.set(side * 0.96, 1.44, 1.54);
        hullGroup.add(nav);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.09, 1.02), canvasTop);
    awning.position.set(0, 2.04, 2.02);
    hullGroup.add(awning);
    for (const sz of [1.54, 2.50]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.10), teamRed);
        tx.position.set(0, 2.10, sz);
        markTeam(tx);
        hullGroup.add(tx);
    }
    for (const sx of [-0.73, 0.73]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.86), teamRed);
        tz.position.set(sx, 2.10, 2.02);
        markTeam(tz);
        hullGroup.add(tz);
    }
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.86, 10), slateDark);
    stack.position.set(-0.88, 1.76, 2.28);
    hullGroup.add(stack);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.84, 6), woodDark);
    mast.position.set(0.32, 2.48, 2.12);
    hullGroup.add(mast);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mastLamp);
    lamp.position.set(0.32, 2.92, 2.12);
    hullGroup.add(lamp);
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 10), buoyOrange);
    buoy.rotation.y = Math.PI / 2;
    buoy.position.set(1.00, 1.12, 1.88);
    hullGroup.add(buoy);

    // --- Tarpaulin-Covered Deck Load (shown ONLY during `unload`) ---
    const cargoGroup = new THREE.Group();
    hullGroup.add(cargoGroup);
    const crateBlock = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 1.84), woodPlank);
    crateBlock.position.set(0, 1.06, -0.52);
    cargoGroup.add(crateBlock);
    const tarpOver = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 1.94), tarpMat);
    tarpOver.position.set(0, 1.44, -0.52);
    tarpOver.rotation.z = 0.04;
    cargoGroup.add(tarpOver);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.60, 10), drumOlive);
    drum.position.set(0.56, 1.06, 0.72);
    cargoGroup.add(drum);

    // --- Waterline Wake, Bow Wave & Sinking Foam Effects (`opacity <= 0.30`) ---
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
            const bow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 1.24), foamBright);
            bow.position.set(side * (1.12 + spread * 0.12), 0.05, -2.52);
            bow.rotation.y = side * 0.42;
            group.add(bow);
            const flank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, len), foamSoft);
            flank.position.set(side * (1.58 + spread * 0.12), 0.04, 0.72);
            group.add(flank);
        }
        const wash = new THREE.Mesh(new THREE.BoxGeometry(1.92 + spread * 0.20, 0.035, 1.18 + spread * 0.25), foamBright);
        wash.position.set(0, 0.04, 3.16 + spread * 0.12);
        group.add(wash);
    };
    buildWake(wakeA, 0.0, 2.85);
    buildWake(wakeB, 0.55, 3.25);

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
