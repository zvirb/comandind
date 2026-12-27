/**
 * Faction A 1950s UNCC Line Tank (GA-V09, sprite id `a-1950-line-tank`, like `main-tank`).
 * Period look (Centurion Mk 3 / Mk 5, 1950-1956): wide riveted olive-drab slab
 * hull with full armoured side track skirts, broad dual tracks (animated tread
 * belt toggle on move), sloped glacis with spare track links and twin
 * headlamps, raised louvered engine deck and signature twin rear exhaust boxes,
 * big rounded cast turret with rear wire/steel stowage basket, rolled canvas
 * tarp, commander cupola, smoke dischargers, whip aerial, pale-blue UN
 * team-marked turret waist band (open-ended cylinder) and hull stripes, and
 * one long 20-pdr main gun with mid-barrel fume extractor bulge (recoil +
 * muzzle flash on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#63694D", { seed: 1661, seamCount: 3, rivetDensity: 0.9, wear: 0.48 });
    const oliveLight = materials.createArmorMaterial("#757B5C", { seed: 1662, seamCount: 2, rivetDensity: 0.7, wear: 0.40 });
    const oliveDark = materials.createArmorMaterial("#464B37", { seed: 1663, seamCount: 2, rivetDensity: 0.6, wear: 0.56 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1664, seamCount: 1, rivetDensity: 0.2, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1665, roughness: 0.56, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4C544B", { seed: 1666, roughness: 0.42, metalness: 0.78 });
    const canvasRoll = materials.createArmorMaterial("#8E805E", { seed: 1667, seamCount: 1, rivetDensity: 0, wear: 0.56 });
    const rustSteel = materials.createMetalMaterial("#5C4234", { seed: 1668, roughness: 0.68, metalness: 0.55 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Dual Tracks & Full Centurion Armoured Side Track Skirts ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.18;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 4.46), treadMatA);
        upper.position.set(tx, 0.86, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 3.88), treadMatA);
        lower.position.set(tx, 0.07, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.52, 12), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.49, endZ * 2.12);
            hull.add(endRun);
            treadMeshes.push(endRun);
        }

        // 6 Horstmann-style paired road wheels visible beneath skirt edge
        for (let i = 0; i < 6; i++) {
            const wz = -1.55 + i * 0.62;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.44, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.34, wz);
            hull.add(rw);
        }

        // Full armoured side track skirt (signature Centurion slab flank!)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 4.24), oliveMain);
        skirt.position.set(side * 1.44, 0.74, 0.02);
        hull.add(skirt);

        // Skirt horizontal seam strip & flat top track guard fender
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.10, 4.86), oliveDark);
        fender.position.set(tx, 1.00, 0.0);
        hull.add(fender);

        // Sloped front mud flap
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.10), oliveDark);
        flap.position.set(tx, 0.86, -2.46);
        flap.rotation.x = 0.48;
        hull.add(flap);
    }

    // --- Wide Riveted Slab Hull (~4.9m L x 2.0m inner width) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.62, 4.52), oliveDark);
    lowerHull.position.set(0, 0.62, 0.02);
    hull.add(lowerHull);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 4.28), oliveMain);
    upperDeck.position.set(0, 1.12, 0.06);
    hull.add(upperDeck);

    // Sloped front glacis plate (-Z North) with spare track links & headlamps
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.26, 1.38), oliveLight);
    glacis.position.set(0, 1.04, -2.02);
    glacis.rotation.x = 0.46;
    hull.add(glacis);

    for (const sx of [-0.46, 0.46]) {
        const spareLink = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.28), darkSteel);
        spareLink.position.set(sx, 1.08, -2.14);
        spareLink.rotation.x = 0.46;
        hull.add(spareLink);
    }
    for (const sx of [-1.06, 1.06]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.18), oliveDark);
        bezel.position.set(sx, 1.12, -2.28);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.20, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.12, -2.29);
        hull.add(lamp);
    }

    // Raised rear engine deck with louvered radiator grilles
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 1.62), oliveLight);
    engDeck.position.set(0, 1.36, 1.32);
    hull.add(engDeck);
    for (const sx of [-0.52, 0.52]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 1.12), darkSteel);
        grille.position.set(sx, 1.44, 1.32);
        hull.add(grille);
    }

    // Signature Centurion twin rear exhaust boxes + taillights
    for (const sx of [-0.94, 0.94]) {
        const exBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.48), oliveDark);
        exBox.position.set(sx, 1.12, 2.34);
        hull.add(exBox);
        const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.32, 8), rustSteel);
        exPipe.rotation.x = Math.PI / 2;
        exPipe.position.set(sx, 1.04, 2.58);
        hull.add(exPipe);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx * 1.18, 1.10, 2.48);
        hull.add(tail);
    }

    // --- Pale-Blue UN Team Stripes on Glacis & Side Skirts (added AFTER base hull) ---
    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.36), unBlue);
    glacisStripe.position.set(0, 1.24, -1.78);
    glacisStripe.rotation.x = 0.46;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.07, 0.32), unBlue);
    rearStripe.position.set(0, 1.45, 2.02);
    markTeam(rearStripe);
    hull.add(rearStripe);

    for (const side of [-1, 1]) {
        const skirtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 1.56), unBlue);
        skirtStripe.position.set(side * 1.50, 0.80, -0.02);
        markTeam(skirtStripe);
        hull.add(skirtStripe);
    }

    // Turret ring race collar
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.92, 0.10, 18), darkSteel);
    race.position.set(0, 1.38, -0.18);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Big rounded cast Centurion turret + rear basket + 20-pdr gun)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Rounded cast main turret shell
    const tCore = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.56, 16), oliveMain);
    tCore.scale.set(1.04, 1.0, 1.22);
    tCore.position.set(0, 0.28, -0.06);
    turret.add(tCore);

    // Elongated rear turret bustle
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.50, 0.98), oliveMain);
    bustle.position.set(0, 0.28, 0.72);
    turret.add(bustle);

    const tRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.76, 0.16, 16), oliveLight);
    tRoof.scale.set(1.02, 1.0, 1.22);
    tRoof.position.set(0, 0.60, -0.02);
    turret.add(tRoof);

    // Open-ended pale-blue UN team-marked waist band around cast turret
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.81, 0.88, 0.15, 18, 1, true), unBlue);
    tBand.scale.set(1.04, 1.0, 1.22);
    tBand.position.set(0, 0.26, -0.06);
    markTeam(tBand);
    turret.add(tBand);

    // Commander cupola & loader hatch
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.18, 12), oliveDark);
    cupola.position.set(0.36, 0.72, 0.08);
    turret.add(cupola);
    const lHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 10), oliveDark);
    lHatch.position.set(-0.34, 0.68, 0.10);
    turret.add(lHatch);

    // Cheek smoke-discharger clusters (6-tube Centurion signature)
    for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.28), darkSteel);
        pod.position.set(side * 0.82, 0.38, -0.44);
        pod.rotation.y = side * -0.35;
        turret.add(pod);
    }

    // Rear tubular steel stowage basket + rolled canvas bedroll
    const basketFloor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.44), darkSteel);
    basketFloor.position.set(0, 0.12, 1.42);
    turret.add(basketFloor);
    const basketBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 0.07), darkSteel);
    basketBack.position.set(0, 0.28, 1.62);
    turret.add(basketBack);
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.46), darkSteel);
        rail.position.set(side * 0.56, 0.28, 1.42);
        turret.add(rail);
    }
    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.98, 10), canvasRoll);
    tarp.rotation.z = Math.PI / 2;
    tarp.position.set(0, 0.28, 1.42);
    turret.add(tarp);

    // Turret whip radio aerial
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.96, 6), darkSteel);
    aerial.position.set(-0.48, 1.08, 0.96);
    turret.add(aerial);

    // Cast mantlet
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.38), oliveDark);
    mantlet.position.set(0, 0.32, -1.04);
    turret.add(mantlet);

    // Long 20-pdr (84mm) main gun with mid-barrel fume extractor bulge
    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const gunBase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 1.05, 12), gunSteel);
    gunBase.rotation.x = Math.PI / 2;
    gunBase.position.set(0, 0.32, -1.68);
    gunGroup.add(gunBase);

    const boreEvac = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.46, 12), oliveDark);
    boreEvac.rotation.x = Math.PI / 2;
    boreEvac.position.set(0, 0.32, -2.02);
    gunGroup.add(boreEvac);

    const gunTip = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.80, 12), gunSteel);
    gunTip.rotation.x = Math.PI / 2;
    gunTip.position.set(0, 0.32, -2.56);
    gunGroup.add(gunTip);

    const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.15, 12), darkSteel);
    counterweight.rotation.x = Math.PI / 2;
    counterweight.position.set(0, 0.32, -2.92);
    gunGroup.add(counterweight);

    // Punchy main gun muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.8);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.2);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.32, -3.02);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.56, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.26);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.38, -0.18),
            muzzles: [new THREE.Vector3(0, 0.32, -2.98)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.28 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
