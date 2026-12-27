/**
 * Faction A 1950s UNCC Twin Flak Tank (GA-V13, sprite id `a-1950-twin-flak-tank`, like `aa`).
 * Period look (M42 Duster, 1952): light olive-drab tracked hull (animated tread
 * belt toggle on move) with sloped glacis, side ready-ammo boxes, twin
 * headlamps, rear louvered engine deck, open-top round cast steel AA tub
 * turret showing two crew in pale-blue UN helmets and brass 40 mm clip racks
 * inside, open-ended pale-blue UN team-marked tub waist band and hull stripes,
 * and twin long parallel 40 mm Bofors barrels with flared conical flash
 * suppressors (recoil + dual muzzle flashes on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#666B50", { seed: 1691, seamCount: 3, rivetDensity: 0.9, wear: 0.46 });
    const oliveLight = materials.createArmorMaterial("#787E5F", { seed: 1692, seamCount: 2, rivetDensity: 0.7, wear: 0.40 });
    const oliveDark = materials.createArmorMaterial("#484D39", { seed: 1693, seamCount: 2, rivetDensity: 0.6, wear: 0.56 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1694, seamCount: 1, rivetDensity: 0.2, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1695, roughness: 0.56, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4E5650", { seed: 1696, roughness: 0.42, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#C29E52", { seed: 1697, roughness: 0.34, metalness: 0.80 });
    const skinMat = materials.createArmorMaterial("#D2A17E", { seed: 1698, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Light Tank Dual Track Runs (M41/M42 5-wheel chassis) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.04;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 3.86), treadMatA);
        upper.position.set(tx, 0.78, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 3.32), treadMatA);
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
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.38, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.30, i * 0.68);
            hull.add(rw);
        }

        // Flat track guard fenders + side 40mm ready-ammo stowage boxes
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 4.18), oliveDark);
        fender.position.set(tx, 0.88, 0.0);
        hull.add(fender);

        const ammoBin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 1.38), oliveMain);
        ammoBin.position.set(side * 1.06, 1.06, -0.36);
        hull.add(ammoBin);
    }

    // --- Light Sloped Hull & Rear Engine Deck ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 3.86), oliveDark);
    lowerHull.position.set(0, 0.54, 0.02);
    hull.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.38, 3.62), oliveMain);
    upperHull.position.set(0, 1.00, 0.06);
    hull.add(upperHull);

    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.22, 1.18), oliveLight);
    glacis.position.set(0, 0.94, -1.78);
    glacis.rotation.x = 0.50;
    hull.add(glacis);

    // Driver hatch & twin headlamps
    const dHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.09, 10), oliveDark);
    dHatch.position.set(-0.36, 1.22, -1.16);
    hull.add(dHatch);
    for (const sx of [-0.72, 0.72]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 0.98, -2.02);
        hull.add(lamp);
    }

    // Rear engine louvers & taillights
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.14, 1.14), oliveLight);
    engDeck.position.set(0, 1.22, 1.46);
    hull.add(engDeck);
    for (const sx of [-0.46, 0.46]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.76), darkSteel);
        grille.position.set(sx, 1.29, 1.46);
        hull.add(grille);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(sx * 1.56, 0.94, 1.98);
        hull.add(tail);
    }

    // Team-marked glacis & rear hull stripes (added AFTER base hull)
    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.34), unBlue);
    glacisStripe.position.set(0, 1.12, -1.58);
    glacisStripe.rotation.x = 0.50;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.07, 0.28), unBlue);
    rearStripe.position.set(0, 1.30, 1.96);
    markTeam(rearStripe);
    hull.add(rearStripe);

    // Turret race ring
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 0.10, 18), darkSteel);
    race.position.set(0, 1.22, 0.08);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Open-top round M42 AA tub + crew + twin 40mm Bofors)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Dark steel interior tub floor (drawn before walls)
    const tubFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.09, 18), darkSteel);
    tubFloor.position.set(0, 0.045, 0);
    turret.add(tubFloor);

    // Open-top round cast steel tub wall (double-sided open-ended cylinder!)
    const tubWallOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.86, 0.58, 18, 1, true), oliveMain);
    tubWallOuter.position.set(0, 0.32, 0);
    turret.add(tubWallOuter);

    const tubWallInner = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.80, 0.56, 18, 1, true), oliveDark);
    tubWallInner.material = tubWallInner.material.clone();
    tubWallInner.material.side = THREE.BackSide;
    tubWallInner.position.set(0, 0.32, 0);
    turret.add(tubWallInner);

    // Thick cast top rim lip
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.065, 6, 20), oliveLight);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.60, 0);
    turret.add(rim);

    // Open-ended pale-blue UN team-marked waist band around outer tub
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.915, 0.885, 0.16, 18, 1, true), unBlue);
    tBand.position.set(0, 0.32, 0);
    markTeam(tBand);
    turret.add(tBand);

    // Two seated AA crew inside open tub wearing pale-blue UN steel helmets
    for (const sx of [-0.46, 0.46]) {
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.28), oliveDark);
        torso.position.set(sx, 0.28, 0.22);
        turret.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
        head.position.set(sx, 0.56, 0.20);
        turret.add(head);
        const helmet = new THREE.Mesh(
            new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
            unBlue
        );
        helmet.position.set(sx, 0.59, 0.20);
        markTeam(helmet);
        turret.add(helmet);

        // Twin brass 40mm Bofors ready-clip racks inside tub rear
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.28), brass);
        rack.position.set(sx * 0.96, 0.34, 0.54);
        turret.add(rack);
    }

    // Gun elevation cradle pivoting at tub center
    const gunMount = new THREE.Group();
    gunMount.position.set(0, 0.44, -0.08);
    gunMount.rotation.x = 0.26; // classic AA upward elevation
    turret.add(gunMount);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.66), oliveDark);
    gunMount.add(cradle);

    const gunsGroup = new THREE.Group();
    gunMount.add(gunsGroup);

    const muzzlesLocal = [];
    for (const sx of [-0.20, 0.20]) {
        const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.58, 10), darkSteel);
        jacket.rotation.x = Math.PI / 2;
        jacket.position.set(sx, 0.04, -0.58);
        gunsGroup.add(jacket);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 1.38, 10), gunSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(sx, 0.04, -1.52);
        gunsGroup.add(barrel);

        // Signature Bofors flared conical flash suppressor
        const suppressor = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 10, 1, true), darkSteel);
        suppressor.rotation.x = Math.PI / 2;
        suppressor.position.set(sx, 0.04, -2.26);
        gunsGroup.add(suppressor);

        muzzlesLocal.push(new THREE.Vector3(sx, 0.44 + Math.sin(0.26) * 2.34, -0.08 - Math.cos(0.26) * 2.34));
    }

    // Dual muzzle flashes (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.7);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.2);
    const flashGroup = new THREE.Group();
    flashGroup.visible = false;
    gunMount.add(flashGroup);

    for (const sx of [-0.20, 0.20]) {
        const fg = new THREE.Group();
        fg.position.set(sx, 0.04, -2.38);
        fg.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), flashCoreMat));
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.48, 8), flashOuterMat);
        fCone.rotation.x = -Math.PI / 2;
        fCone.position.set(0, 0, -0.22);
        fg.add(fCone);
        flashGroup.add(fg);
    }

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.22, 0.08),
            muzzles: muzzlesLocal
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                gunsGroup.position.z = colIdx === 1 ? 0.20 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
