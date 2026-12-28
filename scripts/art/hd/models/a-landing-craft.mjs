/**
 * Faction A 1950s UNCC Tank Landing Ship (GA-U28, sprite id `a-landing-craft`, role `landing-craft`).
 * Period look (1947-1956 flat-bottomed grey naval tank landing ship):
 * - Flat, wide haze-grey riveted steel hull (~5.8m L x 3.0m W) with dark oxide-red lower
 *   waterline boot-topping and blunt square-shouldered landing bow (-Z North).
 * - Deep open timber-planked vehicle well deck with high riveted side bulwarks, mooring bollards,
 *   and painted white loading-guide stripes.
 * - Hinged wide ribbed steel bow ramp: upright in travel/idle, hinges flat forward in `unload`
 *   (frames 0 -> 1 -> 2) with stowed supply crates/treads representing empty & loaded looks.
 * - Small boxy aft naval wheelhouse bridge at the stern (+Z) with dark recessed glass windows,
 *   hollow UN pale-blue roof collar trim, short mast, funnel stack, and orange lifebuoys.
 * - UN pale-blue `markTeam` hull sheer stripes along both outer flanks.
 * - Soft feathered water foam (`opacity <= 0.36`, zero hard black contour ring): idle ripple,
 *   `move` bow wave & twin stern wake, and `death` sinking bow-first.
 * - Strictly unarmed (`muzzles: []`).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const hullGrey = materials.createArmorMaterial("#78828A", { seed: 2801, seamCount: 4, rivetDensity: 0.72, wear: 0.46 });
    const lightGrey = materials.createArmorMaterial("#949EA6", { seed: 2802, seamCount: 2, rivetDensity: 0.55, wear: 0.38 });
    const darkGrey = materials.createArmorMaterial("#525A62", { seed: 2803, seamCount: 3, rivetDensity: 0.50, wear: 0.52 });
    const oxideRed = materials.createArmorMaterial("#7A332C", { seed: 2804, seamCount: 1, rivetDensity: 0.12, wear: 0.46 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2805, seamCount: 1, rivetDensity: 0.12, wear: 0.25 });
    const deckWood = materials.createArmorMaterial("#7C684C", { seed: 2806, seamCount: 4, rivetDensity: 0, wear: 0.58 });
    const cargoOlive = materials.createArmorMaterial("#5D644B", { seed: 2807, seamCount: 2, rivetDensity: 0.30, wear: 0.48 });
    const crateWood = materials.createArmorMaterial("#967448", { seed: 2808, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const darkSteel = materials.createMetalMaterial("#282E34", { seed: 2809, roughness: 0.56, metalness: 0.72 });
    const buoyOrange = materials.createArmorMaterial("#D95E26", { seed: 2810, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const stripeWhite = materials.createArmorMaterial("#DCE2E6", { seed: 2811, seamCount: 0, rivetDensity: 0, wear: 0.38 });
    const bridgeGlass = new THREE.MeshStandardMaterial({ color: "#28404E", roughness: 0.16, metalness: 0.56 });
    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);
    const mastLamp = materials.createEmissiveMaterial("#FFE8A0", 1.4);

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

    // --- Flat-Bottomed Wide Steel Hull (~5.3m L x 2.86m W) ---
    const boot = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.24, 4.96), oxideRed);
    boot.position.set(0, 0.12, 0.14);
    hullGroup.add(boot);

    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.44, 5.04), hullGrey);
    lowerHull.position.set(0, 0.46, 0.14);
    hullGroup.add(lowerHull);

    // Open timber-planked vehicle well deck
    const wellDeck = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.12, 3.68), deckWood);
    wellDeck.position.set(0, 0.68, -0.44);
    hullGroup.add(wellDeck);
    // White painted loading guide stripes down well deck
    for (const sx of [-0.62, 0.62]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 3.32), stripeWhite);
        line.position.set(sx, 0.75, -0.44);
        hullGroup.add(line);
    }

    // Thick side bulwark coaming walls framing the open vehicle deck
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 5.04), hullGrey);
        wall.position.set(side * 1.28, 0.94, 0.14);
        hullGroup.add(wall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 5.08), lightGrey);
        cap.position.set(side * 1.28, 1.26, 0.14);
        hullGroup.add(cap);
        // Tie-down bollards
        for (const bz of [-1.62, -0.46, 0.68]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8), darkSteel);
            bollard.position.set(side * 1.28, 1.38, bz);
            hullGroup.add(bollard);
        }
        // UN pale-blue hull sheer team stripe along outer flanks
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 3.24), unBlue);
        stripe.position.set(side * 1.46, 0.74, -0.18);
        markTeam(stripe);
        hullGroup.add(stripe);
        // Orange lifebuoy on aft side bulwark
        const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 10), buoyOrange);
        buoy.rotation.y = Math.PI / 2;
        buoy.position.set(side * 1.46, 1.00, 1.98);
        hullGroup.add(buoy);
    }

    // Stern transom wall & quarterdeck apron
    const sternWall = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.74, 1.32), hullGrey);
    sternWall.position.set(0, 0.88, 2.02);
    hullGroup.add(sternWall);

    // --- Hinged Ribbed Steel Bow Ramp (-Z North) ---
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.66, -2.38);
    hullGroup.add(rampPivot);

    // Local ramp spans +Y when closed upright, pivots forward (-Z) flat when lowered!
    const rampSlab = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.38, 0.14), lightGrey);
    rampSlab.position.set(0, 0.69, 0);
    rampPivot.add(rampSlab);
    // Horizontal traction ribs on inside & outside face
    for (const ry of [0.22, 0.56, 0.90, 1.22]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.09, 0.22), darkGrey);
        rib.position.set(0, ry, 0);
        rampPivot.add(rib);
    }
    // Side winch chains/stanchions flanking bow ramp
    for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.20), darkSteel);
        post.position.set(side * 1.18, 1.24, -2.34);
        hullGroup.add(post);
    }

    // --- Small Boxy Aft Naval Bridge at Stern (+Z) ---
    const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.62, 1.12), hullGrey);
    bridgeBase.position.set(0, 1.56, 1.98);
    hullGroup.add(bridgeBase);
    const bridgeUpper = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.58, 0.88), lightGrey);
    bridgeUpper.position.set(0, 2.14, 1.98);
    hullGroup.add(bridgeUpper);
    for (const sx of [-0.44, 0, 0.44]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.07), bridgeGlass);
        win.position.set(sx, 2.20, 1.54);
        hullGroup.add(win);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.46), bridgeGlass);
        sWin.position.set(side * 0.87, 2.20, 1.98);
        hullGroup.add(sWin);
        const nav = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), side < 0 ? navRed : navGreen);
        nav.position.set(side * 1.18, 1.88, 1.62);
        hullGroup.add(nav);
    }
    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.09, 0.96), darkGrey);
    bridgeRoof.position.set(0, 2.46, 1.98);
    hullGroup.add(bridgeRoof);
    // Hollow UN pale-blue perimeter collar around bridge roof
    for (const sz of [1.54, 2.42]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.08, 0.11), unBlue);
        tx.position.set(0, 2.52, sz);
        markTeam(tx);
        hullGroup.add(tx);
    }
    for (const sx of [-0.86, 0.86]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.78), unBlue);
        tz.position.set(sx, 2.52, 1.98);
        markTeam(tz);
        hullGroup.add(tz);
    }
    // Funnel & short signal mast
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.68, 10), darkSteel);
    funnel.scale.set(0.85, 1.0, 1.25);
    funnel.position.set(0.46, 2.74, 2.18);
    hullGroup.add(funnel);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 1.06, 6), darkSteel);
    mast.position.set(-0.32, 2.98, 1.96);
    hullGroup.add(mast);
    const yard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.045), lightGrey);
    yard.position.set(-0.32, 3.24, 1.96);
    hullGroup.add(yard);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), mastLamp);
    lamp.position.set(-0.32, 3.52, 1.96);
    hullGroup.add(lamp);

    // --- Deck Cargo (Supply Crates & Tarped Vehicle Silhouettes for loaded/unload) ---
    const cargoGroup = new THREE.Group();
    hullGroup.add(cargoGroup);
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.94), crateWood);
    crate1.position.set(-0.56, 1.00, 0.36);
    cargoGroup.add(crate1);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.82), cargoOlive);
    crate2.position.set(0.56, 0.96, 0.28);
    cargoGroup.add(crate2);
    const tarpedHull = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 1.54), cargoOlive);
    tarpedHull.position.set(0, 1.05, -0.92);
    cargoGroup.add(tarpedHull);
    const tarpedTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 1.02), darkGrey);
    tarpedTop.position.set(0, 1.48, -0.88);
    cargoGroup.add(tarpedTop);

    // --- Feathered Water Foam Effects (`opacity <= 0.36`, zero hard contour!) ---
    const rippleIdle = new THREE.Group();
    const wakeA = new THREE.Group();
    const wakeB = new THREE.Group();
    const sinkFoam = new THREE.Group();
    root.add(rippleIdle, wakeA, wakeB, sinkFoam);

    const idleRing = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.66, 20), foamSoft);
    idleRing.rotation.x = -Math.PI / 2;
    idleRing.scale.set(1.0, 1.85, 1.0);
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
        rampPivot.rotation.x = 0; // upright closed
        cargoGroup.visible = true;
        cargoGroup.position.z = 0;
        rippleIdle.visible = false;
        wakeA.visible = false;
        wakeB.visible = false;
        sinkFoam.visible = false;

        if (anim === "idle") {
            hullGroup.rotation.z = frameIdx % 2 === 0 ? 0.02 : -0.02;
            cargoGroup.visible = false; // clean open deck that visibly fits a builder; no frame-to-frame blinking
            rippleIdle.visible = true;
        } else if (anim === "move") {
            hullGroup.rotation.x = 0.024;
            cargoGroup.visible = false;
            wakeA.visible = frameIdx % 2 === 0;
            wakeB.visible = frameIdx % 2 === 1;
        } else if (anim === "unload") {
            rippleIdle.visible = true;
            // Ramp hinges smoothly forward (-Z North) down onto beach while cargo rolls off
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
