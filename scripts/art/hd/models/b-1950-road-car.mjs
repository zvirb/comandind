/**
 * Faction B 1950s NALF Road Car (GB-V31, sprite id `b-1950-road-car`, like `scout`).
 * Period look (story panel 1.4; Peugeot 203, Fiat 1100 and Citroen Traction Avant
 * saloons on 1950s North African roads): rounded four-door saloon in dusty slate
 * with sun-faded cream cabin/roof, rounded bulbous mudguard wings, chrome bumpers
 * and waist molding, bolted slatted steel radiator guard, four classic whitewall
 * road wheels with chrome dog-dish hubcaps (spinning on move), tubular steel roof
 * luggage rack with strapped wooden crate and rolled tarp, crimson team side trim
 * stripes and bonnet/boot flashes (`markTeam`), and a cut-roof circular gun ring
 * with pintle-mounted light MG (recoil + muzzle flash on turret col 1).
 * No faith symbols, no smooth composite facets.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const slateBody = materials.createArmorMaterial("#4A545C", { seed: 1511, seamCount: 2, rivetDensity: 0.25, wear: 0.42 });
    const slateDark = materials.createArmorMaterial("#31383E", { seed: 1512, seamCount: 2, rivetDensity: 0.3, wear: 0.48 });
    const creamTop = materials.createArmorMaterial("#D6CBB4", { seed: 1513, seamCount: 2, rivetDensity: 0.1, wear: 0.38 });
    const whitewall = new THREE.MeshStandardMaterial({ color: "#DFD8C8", roughness: 0.78, metalness: 0.05 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1514, seamCount: 1, rivetDensity: 0, wear: 0.28 });
    const chrome = materials.createMetalMaterial("#D0D8DE", { seed: 1515, roughness: 0.20, metalness: 0.90 });
    const darkSteel = materials.createMetalMaterial("#252A2F", { seed: 1516, roughness: 0.52, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#484F58", { seed: 1517, roughness: 0.42, metalness: 0.78 });
    const woodCrate = materials.createArmorMaterial("#876038", { seed: 1518, seamCount: 2, rivetDensity: 0, wear: 0.52 });
    const tarpMat = materials.createArmorMaterial("#9B8E6A", { seed: 1519, seamCount: 1, rivetDensity: 0, wear: 0.60 });
    const glassMat = materials.createArmorMaterial("#2A3B44", { seed: 1520, seamCount: 0, rivetDensity: 0, wear: 0.10 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.8);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.1);

    const treadMatA = materials.createTreadMaterial(0.0, "#202428");
    const treadMatB = materials.createTreadMaterial(0.5, "#202428");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Pan, Axles & 4 Classic Whitewall Saloon Wheels ---
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.22, 3.68), darkSteel);
    chassis.position.set(0, 0.40, 0.02);
    hull.add(chassis);

    const treadMeshes = [];
    const wheelGroups = [];
    const axleZ = [-1.24, 1.24];
    for (const z of axleZ) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.76, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.38, z);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.86, 0.38, z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            // Subtle classic whitewall sidewall ring
            const ww = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.272, 14), whitewall);
            ww.rotation.z = Math.PI / 2;
            wg.add(ww);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.285, 12), slateDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            // Chrome dog-dish hubcap
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.308, 10), chrome);
            cap.rotation.z = Math.PI / 2;
            wg.add(cap);

            // Lug notch mark so wheel spin is visible
            const lugMark = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.04, 0.05), chrome);
            lugMark.position.set(0, 0.15, 0);
            wg.add(lugMark);
        }
    }

    // --- Rounded 1950s Four-Door Saloon Lower Body & Bulbous Wings ---
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 3.24), slateBody);
    mainBody.position.set(0, 0.78, 0.08);
    hull.add(mainBody);

    // Running boards tucked between rounded front & rear mudguards
    for (const side of [-1, 1]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 1.38), darkSteel);
        board.position.set(side * 0.86, 0.44, 0.0);
        hull.add(board);

        // Front rounded wing (Peugeot 203 / Traction Avant silhouette)
        const fWing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.38, 14, 1, false, 0, Math.PI), slateBody);
        fWing.rotation.z = Math.PI / 2;
        fWing.rotation.y = Math.PI / 2;
        fWing.scale.set(0.96, 1.18, 1.0);
        fWing.position.set(side * 0.79, 0.46, -1.24);
        hull.add(fWing);

        // Rear rounded wing
        const rWing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.38, 14, 1, false, 0, Math.PI), slateBody);
        rWing.rotation.z = Math.PI / 2;
        rWing.rotation.y = Math.PI / 2;
        rWing.scale.set(0.96, 1.18, 1.0);
        rWing.position.set(side * 0.79, 0.46, 1.24);
        hull.add(rWing);

        // Round chrome-bezeled headlamps on front wings
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.12, 12), chrome);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.66, 0.86, -1.74);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.13, 12), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.66, 0.86, -1.75);
        hull.add(lamp);

        // Chrome waist molding & door handles (4-door read)
        const molding = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 2.74), chrome);
        molding.position.set(side * 0.80, 0.96, 0.06);
        hull.add(molding);
        for (const hz of [-0.42, 0.34]) {
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.14), chrome);
            handle.position.set(side * 0.81, 0.90, hz);
            hull.add(handle);
        }

        // Ruby taillights on rear wing tails
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.09), taillightMat);
        tail.position.set(side * 0.66, 0.82, 1.84);
        hull.add(tail);

        // Targeted crimson team trim stripe along doors/flanks (markTeam)
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 1.56), teamRed);
        doorStripe.position.set(side * 0.805, 0.78, 0.02);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Long rounded saloon bonnet (-Z North)
    const bonnetBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.56, 1.18), slateBody);
    bonnetBase.position.set(0, 0.80, -1.26);
    hull.add(bonnetBase);
    const bonnetCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.60, 1.18, 12, 1, false, 0, Math.PI), slateBody);
    bonnetCrown.rotation.z = Math.PI / 2;
    bonnetCrown.rotation.y = Math.PI / 2;
    bonnetCrown.scale.set(0.30, 1.0, 1.0);
    bonnetCrown.position.set(0, 1.08, -1.26);
    hull.add(bonnetCrown);

    // Chrome centre bonnet ornament strip + thin team flash
    const bonnetTeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.84), teamRed);
    bonnetTeam.position.set(0, 1.25, -1.24);
    markTeam(bonnetTeam);
    hull.add(bonnetTeam);
    const bonnetChrome = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.12), chrome);
    bonnetChrome.position.set(0, 1.26, -1.26);
    hull.add(bonnetChrome);

    // Bolted slatted steel radiator guard over chrome grille
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.10), darkSteel);
    grilleBg.position.set(0, 0.78, -1.86);
    hull.add(grilleBg);
    for (let i = -3; i <= 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.12), chrome);
        slat.position.set(i * 0.11, 0.78, -1.87);
        hull.add(slat);
    }
    // Cross-bolted workshop steel bumper slat across grille
    for (const sy of [0.68, 0.88]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.045, 0.08), slateDark);
        bar.position.set(0, sy, -1.94);
        hull.add(bar);
    }

    // Sloped rounded rear trunk / boot (+Z South)
    const bootBase = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.50, 0.88), slateBody);
    bootBase.position.set(0, 0.78, 1.46);
    hull.add(bootBase);
    const bootSlope = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.88, 12, 1, false, 0, Math.PI), slateBody);
    bootSlope.rotation.z = Math.PI / 2;
    bootSlope.rotation.y = Math.PI / 2;
    bootSlope.scale.set(0.34, 1.0, 1.0);
    bootSlope.position.set(0, 1.00, 1.44);
    hull.add(bootSlope);

    const bootTeam = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.24), teamRed);
    bootTeam.position.set(0, 1.21, 1.56);
    markTeam(bootTeam);
    hull.add(bootTeam);

    // Chrome front & rear bumpers with overrider teeth
    for (const bz of [-2.00, 1.98]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.14), chrome);
        bumper.position.set(0, 0.52, bz);
        hull.add(bumper);
        for (const ox of [-0.48, 0.48]) {
            const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 0.16), chrome);
            tooth.position.set(ox, 0.56, bz);
            hull.add(tooth);
        }
    }

    // --- Cream Four-Door Greenhouse & Rounded Saloon Roof ---
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 1.88), creamTop);
    cabin.position.set(0, 1.36, 0.16);
    hull.add(cabin);

    const roofCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.71, 0.72, 1.84, 14, 1, false, 0, Math.PI), creamTop);
    roofCrown.rotation.z = Math.PI / 2;
    roofCrown.rotation.y = Math.PI / 2;
    roofCrown.scale.set(0.24, 1.0, 1.0);
    roofCrown.position.set(0, 1.63, 0.16);
    hull.add(roofCrown);

    // Split sloped front windscreen
    for (const wx of [-0.30, 0.30]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.08), glassMat);
        pane.position.set(wx, 1.38, -0.78);
        pane.rotation.x = -0.26;
        hull.add(pane);
    }
    const rearPane = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.08), glassMat);
    rearPane.position.set(0, 1.38, 1.11);
    rearPane.rotation.x = 0.28;
    hull.add(rearPane);

    // Side windows divided into front & rear doors by cream B-pillar
    for (const side of [-1, 1]) {
        const fWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.66), glassMat);
        fWin.position.set(side * 0.70, 1.39, -0.26);
        hull.add(fWin);
        const rWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.64), glassMat);
        rWin.position.set(side * 0.70, 1.39, 0.56);
        hull.add(rWin);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.05), chrome);
        mirror.position.set(side * 0.80, 1.24, -0.72);
        hull.add(mirror);
    }

    // --- Rear Tubular Steel Roof Luggage Rack + Strapped Crate & Rolled Tarp ---
    const rackZ = 0.72;
    for (const rx of [-0.50, 0.50]) {
        const sideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 6), darkSteel);
        sideRail.rotation.x = Math.PI / 2;
        sideRail.position.set(rx, 1.90, rackZ);
        hull.add(sideRail);
    }
    for (const rz of [rackZ - 0.36, rackZ + 0.36]) {
        const endRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.00, 6), darkSteel);
        endRail.rotation.z = Math.PI / 2;
        endRail.position.set(0, 1.90, rz);
        hull.add(endRail);
    }
    for (const [fx, fz] of [[-0.50, rackZ - 0.32], [0.50, rackZ - 0.32], [-0.50, rackZ + 0.32], [0.50, rackZ + 0.32]]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.024, 0.16, 6), darkSteel);
        foot.position.set(fx, 1.81, fz);
        hull.add(foot);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.44), woodCrate);
    crate.position.set(-0.18, 1.88, rackZ);
    hull.add(crate);
    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.54, 8), tarpMat);
    tarp.rotation.x = Math.PI / 2;
    tarp.position.set(0.28, 1.88, rackZ);
    hull.add(tarp);

    // Cut-roof circular steel gun ring collar (forward half of roof)
    const gunRing = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.09, 14), darkSteel);
    gunRing.position.set(0, 1.81, -0.06);
    hull.add(gunRing);

    // ==========================
    // TURRET LAYER (Cut-roof pintle light MG + recoil + muzzle flash)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.24, 8), darkSteel);
    pintle.position.set(0, 0.11, 0);
    turret.add(pintle);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.38), darkSteel);
    receiver.position.set(0, 0.25, -0.06);
    gunGroup.add(receiver);

    const ammoDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.10, 10), gunSteel);
    ammoDrum.rotation.z = Math.PI / 2;
    ammoDrum.position.set(-0.10, 0.26, -0.06);
    gunGroup.add(ammoDrum);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.035, 0.66, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.26, -0.54);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.26, -0.90);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.40, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.18);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.84, -0.06),
            muzzles: [new THREE.Vector3(0, 0.26, -0.88)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.13 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
