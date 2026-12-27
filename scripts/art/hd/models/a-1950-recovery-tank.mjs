/**
 * Faction A 1950s UNCC Recovery Tank (GA-V15, sprite id `a-1950-recovery-tank`, like `apc`).
 * Period look (Centurion ARV / Sherman M32 recovery vehicle, 1947-1956):
 * turretless riveted olive-drab tracked tank hull with armoured side skirts
 * (animated tread belt toggle on move), sloped glacis with spare track links
 * and twin headlamps, raised louvered engine deck, twin rear exhaust boxes and
 * rear earth-anchor spade; raised bolted winch casemate with hatches, recessed
 * front cable winch drum, whip aerial, external steel tow bars strapped on the
 * left flank, oxy-acetylene welding bottles with brass regulators on the right
 * flank, pale-blue UN team-marked casemate roof band, glacis stripe and skirt
 * stripes, and a forward-leaning heavy steel A-frame recovery crane jib with
 * tension stay cables, pulley head and hanging hook block.
 * On fire/repair (turret col 1), the A-frame dips slightly in a working pose
 * with a bright welding arc spark at the front work zone.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#63694D", { seed: 1851, seamCount: 3, rivetDensity: 0.9, wear: 0.50 });
    const oliveLight = materials.createArmorMaterial("#757B5C", { seed: 1852, seamCount: 2, rivetDensity: 0.7, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#464B37", { seed: 1853, seamCount: 2, rivetDensity: 0.6, wear: 0.58 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1854, seamCount: 1, rivetDensity: 0.2, wear: 0.28 });
    const hazardYellow = materials.createArmorMaterial("#D9A826", { seed: 1855, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1856, roughness: 0.56, metalness: 0.72 });
    const cableSteel = materials.createMetalMaterial("#7A828A", { seed: 1857, roughness: 0.42, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#C09B4E", { seed: 1858, roughness: 0.36, metalness: 0.78 });
    const oxyGreen = materials.createArmorMaterial("#3C5949", { seed: 1859, seamCount: 0, rivetDensity: 0, wear: 0.38 });
    const acetMaroon = materials.createArmorMaterial("#6E2D2C", { seed: 1860, seamCount: 0, rivetDensity: 0, wear: 0.42 });
    const rustSteel = materials.createMetalMaterial("#5C4234", { seed: 1861, roughness: 0.68, metalness: 0.55 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const arcCoreMat = materials.createEmissiveMaterial("#EBF6FF", 2.9);
    const arcOuterMat = materials.createEmissiveMaterial("#5CC2FF", 2.2);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Dual Tracks & Armoured Side Skirts (5 road wheels per side) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.04;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 3.86), treadMatA);
        upper.position.set(tx, 0.78, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 3.36), treadMatA);
        lower.position.set(tx, 0.06, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.46, 12), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.44, endZ * 1.84);
            hull.add(endRun);
            treadMeshes.push(endRun);
        }

        for (let i = -2; i <= 2; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.38, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.30, i * 0.68);
            hull.add(rw);
        }

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 3.68), oliveMain);
        skirt.position.set(side * 1.28, 0.66, 0.02);
        hull.add(skirt);

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 4.18), oliveDark);
        fender.position.set(tx, 0.89, 0.0);
        hull.add(fender);
    }

    // --- Lower Tank Hull & Sloped Glacis (-Z North) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 3.92), oliveDark);
    lowerHull.position.set(0, 0.56, 0.02);
    hull.add(lowerHull);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.36, 3.74), oliveMain);
    upperDeck.position.set(0, 1.00, 0.04);
    hull.add(upperDeck);

    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 1.12), oliveLight);
    glacis.position.set(0, 0.94, -1.78);
    glacis.rotation.x = 0.46;
    hull.add(glacis);

    for (const sx of [-0.52, 0.52]) {
        const spareLink = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.24), darkSteel);
        spareLink.position.set(sx, 0.97, -1.88);
        spareLink.rotation.x = 0.46;
        hull.add(spareLink);
    }
    for (const sx of [-0.94, 0.94]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.16), oliveDark);
        bezel.position.set(sx, 1.02, -1.96);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.02, -1.97);
        hull.add(lamp);
    }

    // Raised louvered rear engine deck + twin exhaust boxes + rear earth anchor spade
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 1.38), oliveLight);
    engDeck.position.set(0, 1.24, 1.18);
    hull.add(engDeck);
    for (const sx of [-0.46, 0.46]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.94), darkSteel);
        grille.position.set(sx, 1.31, 1.18);
        hull.add(grille);
    }
    for (const sx of [-0.82, 0.82]) {
        const exBox = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.28, 0.40), oliveDark);
        exBox.position.set(sx, 1.00, 2.02);
        hull.add(exBox);
        const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.26, 8), rustSteel);
        exPipe.rotation.x = Math.PI / 2;
        exPipe.position.set(sx, 0.94, 2.22);
        hull.add(exPipe);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), taillightMat);
        tail.position.set(sx * 1.22, 0.98, 2.16);
        hull.add(tail);
    }
    // Stowed heavy rear anchor spade / dozer blade
    const spade = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.36, 0.14), oliveDark);
    spade.position.set(0, 0.56, 2.22);
    spade.rotation.x = 0.25;
    hull.add(spade);
    const spadeEdge = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.16), hazardYellow);
    spadeEdge.position.set(0, 0.38, 2.27);
    hull.add(spadeEdge);

    // --- Turretless Raised Armoured Winch Casemate ---
    const casemate = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.62, 1.72), oliveMain);
    casemate.position.set(0, 1.48, -0.34);
    hull.add(casemate);

    const casemateRoof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.10, 1.62), oliveLight);
    casemateRoof.position.set(0, 1.82, -0.34);
    hull.add(casemateRoof);

    // Commander hatch, periscope & whip aerial on casemate roof
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 12), oliveDark);
    cupola.position.set(0.38, 1.92, -0.22);
    hull.add(cupola);
    const dHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.09, 10), oliveDark);
    dHatch.position.set(-0.38, 1.90, -0.58);
    hull.add(dHatch);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.024, 0.86, 6), darkSteel);
    aerial.position.set(-0.62, 2.28, 0.28);
    hull.add(aerial);

    // Exposed heavy steel cable winch drum at front brow of casemate
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.88, 14), cableSteel);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0, 1.38, -1.32);
    hull.add(winchDrum);
    for (const sx of [-0.46, 0.46]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 12), darkSteel);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(sx, 1.38, -1.32);
        hull.add(flange);
    }

    // --- External Heavy Tow Bars Strapped on Left Flank (-X) ---
    for (const [by, bx] of [[1.04, -1.14], [1.22, -1.14]]) {
        const towBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.50, 8), oliveDark);
        towBar.rotation.x = Math.PI / 2;
        towBar.position.set(bx, by, 0.24);
        hull.add(towBar);
        const towTip = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.026, 6, 10), hazardYellow);
        towTip.position.set(bx, by, -1.04);
        hull.add(towTip);
    }
    for (const tz of [-0.46, 0.82]) {
        const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.36, 0.11), darkSteel);
        clamp.position.set(-1.12, 1.13, tz);
        hull.add(clamp);
    }

    // --- Oxy-Acetylene Welding Bottles on Right Rear Fender (+X, clear of casemate) ---
    const oxyTank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.94, 10), oxyGreen);
    oxyTank.position.set(1.06, 1.44, 0.72);
    hull.add(oxyTank);
    const oxyValve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.11, 8), brass);
    oxyValve.position.set(1.06, 1.96, 0.72);
    hull.add(oxyValve);

    const acetTank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.74, 10), acetMaroon);
    acetTank.position.set(1.06, 1.34, 1.02);
    hull.add(acetTank);
    const acetValve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.11, 8), brass);
    acetValve.position.set(1.06, 1.76, 1.02);
    hull.add(acetValve);

    const bottleRack = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.68), darkSteel);
    bottleRack.position.set(1.05, 0.98, 0.87);
    hull.add(bottleRack);

    // --- Pale-Blue UN Team Stripes (added cleanly AFTER base hull/casemate) ---
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.075, 0.34), unBlue);
    roofBand.position.set(0, 1.88, -0.34);
    markTeam(roofBand);
    hull.add(roofBand);

    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.30), unBlue);
    glacisStripe.position.set(0, 1.11, -1.62);
    glacisStripe.rotation.x = 0.46;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    for (const side of [-1, 1]) {
        const skirtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.48), unBlue);
        skirtStripe.position.set(side * 1.34, 0.72, 0.02);
        markTeam(skirtStripe);
        hull.add(skirtStripe);
    }

    // ==========================
    // TURRET LAYER (Forward-leaning heavy steel A-frame recovery crane jib + hook + welding arc)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const jibPivot = new THREE.Group();
    turret.add(jibPivot);

    // Twin heavy A-frame steel legs leaning forward over the bow (-Z North)
    for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 2.02), oliveDark);
        leg.position.set(side * 0.38, 0.62, -0.68);
        leg.rotation.set(0.68, side * 0.24, 0);
        jibPivot.add(leg);

        // Rear tension stay bar/cable anchoring apex to rear casemate corners
        const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.62, 6), cableSteel);
        stay.position.set(side * 0.34, 0.78, 0.08);
        stay.rotation.set(-1.08, side * -0.22, 0);
        jibPivot.add(stay);
    }

    // Cross-bracing yellow hazard bars across the A-frame
    const crossLow = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.09, 0.09), hazardYellow);
    crossLow.position.set(0, 0.36, -0.34);
    jibPivot.add(crossLow);

    const crossHigh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.09), hazardYellow);
    crossHigh.position.set(0, 0.90, -1.04);
    jibPivot.add(crossHigh);

    // Apex pulley head sheave
    const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.26), darkSteel);
    headBlock.position.set(0, 1.24, -1.36);
    jibPivot.add(headBlock);

    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10), cableSteel);
    sheave.rotation.z = Math.PI / 2;
    sheave.position.set(0, 1.18, -1.42);
    jibPivot.add(sheave);

    // Hanging hoist cable + heavy yellow/steel crane hook block
    const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 6), cableSteel);
    hoistCable.position.set(0, 0.78, -1.42);
    jibPivot.add(hoistCable);

    const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.16), hazardYellow);
    hookBlock.position.set(0, 0.38, -1.42);
    jibPivot.add(hookBlock);

    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 10, Math.PI * 1.4), darkSteel);
    hook.rotation.z = Math.PI * 0.8;
    hook.position.set(0, 0.20, -1.42);
    jibPivot.add(hook);

    // Welding / repair arc spark burst (visible only on turret col 1)
    const sparkGroup = new THREE.Group();
    sparkGroup.position.set(0, 0.24, -1.52);
    sparkGroup.visible = false;
    turret.add(sparkGroup);

    sparkGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), arcCoreMat));
    for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.40, 6), arcOuterMat);
        ray.position.set(Math.cos(ang) * 0.19, Math.sin(ang) * 0.16, -0.04);
        ray.rotation.z = ang - Math.PI / 2;
        sparkGroup.add(ray);
    }

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.48, -0.68),
            muzzles: [new THREE.Vector3(0, 0.24, -1.56)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                jibPivot.rotation.x = colIdx === 1 ? -0.14 : 0.0;
                sparkGroup.visible = colIdx === 1;
            }
        }
    };
}
