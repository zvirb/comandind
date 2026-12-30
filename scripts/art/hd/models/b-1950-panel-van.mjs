/**
 * Faction B 1950s NALF Panel Van (GB-V32, sprite id `b-1950-panel-van`, like `apc`).
 * Period look (story panels 1.5 and 3.3 and underground press vans; Citroen H-van,
 * Morris Commercial PV and Ford Thames delivery vans): boxy round-nosed pressed-steel
 * tradesman's van with corrugated vertical cargo ribs, short snub corrugated nose
 * and slatted radiator grille, split flat cab windscreen, painted civilian cream
 * side band with crimson team trim stripes (`markTeam`), split rear doors with two
 * small oval/framed windows and chrome handles, four spinning commercial wheels,
 * roof mushroom vent, and a hinged roof ambush shutter-gun turret (recoil + muzzle
 * flash on turret col 1). No faith symbols, no smooth composite facets.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const vanBody = materials.createArmorMaterial("#586366", { seed: 1541, seamCount: 3, rivetDensity: 0.35, wear: 0.50 });
    const vanDark = materials.createArmorMaterial("#3B4447", { seed: 1542, seamCount: 2, rivetDensity: 0.40, wear: 0.56 });
    const creamBand = materials.createArmorMaterial("#D6CBB4", { seed: 1543, seamCount: 1, rivetDensity: 0, wear: 0.44 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1544, seamCount: 1, rivetDensity: 0, wear: 0.30 });
    const chrome = materials.createMetalMaterial("#CBD3DA", { seed: 1545, roughness: 0.24, metalness: 0.88 });
    const darkSteel = materials.createMetalMaterial("#262B30", { seed: 1546, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#474E56", { seed: 1547, roughness: 0.42, metalness: 0.78 });
    const glassMat = materials.createArmorMaterial("#2A3B44", { seed: 1548, seamCount: 0, rivetDensity: 0, wear: 0.10 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.75);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.1);

    const treadMatA = materials.createTreadMaterial(0.0, "#212529");
    const treadMatB = materials.createTreadMaterial(0.5, "#212529");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Frame, Axles & 4 Spinning Commercial Van Wheels ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 3.82), darkSteel);
    frame.position.set(0, 0.42, 0.04);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    for (const z of [-1.22, 1.18]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.84, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.40, z);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.90, 0.40, z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.28, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.295, 12), vanDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.315, 10), chrome);
            cap.rotation.z = Math.PI / 2;
            wg.add(cap);

            // Visible lug bar so wheel spin reads on move frames
            const lug = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.045, 0.06), chrome);
            lug.position.set(0, 0.16, 0);
            wg.add(lug);
        }
    }

    // --- Short Snub Round-Nosed Bonnet (-Z North, Citroen H-van / Morris PV feel) ---
    const noseLower = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.68, 0.72), vanBody);
    noseLower.position.set(0, 0.88, -1.58);
    hull.add(noseLower);

    // Remember: rotation.z = PI/2, rotation.y = PI/2 maps local X -> world +Y, local Y -> world Z, local Z -> world X
    const noseTop = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.72, 12, 1, false, 0, Math.PI), vanBody);
    noseTop.rotation.z = Math.PI / 2;
    noseTop.rotation.y = Math.PI / 2;
    noseTop.scale.set(0.24, 1.0, 1.0);
    noseTop.position.set(0, 1.22, -1.58);
    hull.add(noseTop);

    // Slatted pressed-steel radiator grille
    const radBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.50, 0.10), darkSteel);
    radBox.position.set(0, 0.88, -1.96);
    hull.add(radBox);
    for (let i = -3; i <= 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.12), vanDark);
        slat.position.set(i * 0.135, 0.88, -1.97);
        hull.add(slat);
    }

    // Heavy pressed-steel front bumper + subtle team nose flash
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.00, 0.16, 0.18), darkSteel);
    fBumper.position.set(0, 0.54, -2.02);
    hull.add(fBumper);

    const noseBadge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.08), teamRed);
    noseBadge.position.set(0, 1.24, -1.92);
    markTeam(noseBadge);
    hull.add(noseBadge);

    // Bulbous front wheel arches & round headlamps
    for (const side of [-1, 1]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.96), vanDark);
        arch.position.set(side * 0.90, 0.86, -1.24);
        hull.add(arch);

        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.11, 12), chrome);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.68, 0.88, -1.95);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.12, 12), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.68, 0.88, -1.96);
        hull.add(lamp);
    }

    // --- High Boxy Corrugated Delivery Van Body + Cab ---
    const cargoMain = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.48, 3.24), vanBody);
    cargoMain.position.set(0, 1.28, 0.34);
    hull.add(cargoMain);

    // Gently arched corrugated steel roof crown
    const roofCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.94, 3.22, 14, 1, false, 0, Math.PI), vanBody);
    roofCrown.rotation.z = Math.PI / 2;
    roofCrown.rotation.y = Math.PI / 2;
    roofCrown.scale.set(0.19, 1.0, 1.0);
    roofCrown.position.set(0, 2.01, 0.34);
    hull.add(roofCrown);

    // Vertical corrugated Citroen H-van side ribs + painted civilian cream panel + team stripe
    for (const side of [-1, 1]) {
        // Painted civilian tradesman's cream belt stripe
        const creamPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 2.26), creamBand);
        creamPanel.position.set(side * 0.94, 1.32, 0.80);
        hull.add(creamPanel);

        // Corrugated vertical ribs behind cab doors
        for (let rz = -0.18; rz <= 1.78; rz += 0.32) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.38, 0.06), vanDark);
            rib.position.set(side * 0.935, 1.28, rz);
            hull.add(rib);
        }

        // Targeted crimson team trim stripe below cream belt + thin cab door line
        const sideTeam = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 2.94), teamRed);
        sideTeam.position.set(side * 0.955, 0.98, 0.32);
        markTeam(sideTeam);
        hull.add(sideTeam);

        // Hollow roof-edge drip-rail trim strip
        const railTeam = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 2.86), teamRed);
        railTeam.position.set(side * 0.94, 1.98, 0.34);
        markTeam(railTeam);
        hull.add(railTeam);

        // Cab side door window & side mirror
        const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.62), glassMat);
        cabWin.position.set(side * 0.93, 1.62, -0.84);
        hull.add(cabWin);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), darkSteel);
        mirror.position.set(side * 1.04, 1.56, -1.16);
        hull.add(mirror);
        const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.14), chrome);
        doorHandle.position.set(side * 0.96, 1.18, -0.58);
        hull.add(doorHandle);
    }

    // Flat split two-pane forward-control windscreen
    for (const wx of [-0.40, 0.40]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.08), glassMat);
        pane.position.set(wx, 1.62, -1.29);
        hull.add(pane);
    }
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.22), vanDark);
    visor.position.set(0, 1.91, -1.36);
    visor.rotation.x = 0.24;
    hull.add(visor);

    // --- Split Rear Cargo Doors (+Z South) with Small Windows & Handles ---
    const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.38, 0.06), darkSteel);
    doorSeam.position.set(0, 1.28, 1.97);
    hull.add(doorSeam);

    for (const side of [-1, 1]) {
        const rearWin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.08), glassMat);
        rearWin.position.set(side * 0.42, 1.58, 1.96);
        hull.add(rearWin);

        const rearHandle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, 0.07), chrome);
        rearHandle.position.set(side * 0.14, 1.16, 1.99);
        hull.add(rearHandle);

        const stop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.12), darkSteel);
        stop.position.set(side * 0.68, 0.62, 2.00);
        hull.add(stop);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.08), taillightMat);
        tail.position.set(side * 0.74, 0.80, 1.98);
        hull.add(tail);
    }
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 0.065), teamRed);
    rearStripe.position.set(0, 0.98, 1.98);
    markTeam(rearStripe);
    hull.add(rearStripe);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.16), darkSteel);
    rearBumper.position.set(0, 0.54, 2.00);
    hull.add(rearBumper);

    // Roof rotary mushroom air vent & recessed ambush hatch collar
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.14, 10), vanDark);
    vent.position.set(0, 2.22, -0.82);
    hull.add(vent);
    const ventCap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 10), chrome);
    ventCap.position.set(0, 2.29, -0.82);
    hull.add(ventCap);

    const hatchRing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.10, 12), darkSteel);
    hatchRing.position.set(0, 2.19, 0.44);
    hull.add(hatchRing);

    // ==========================
    // TURRET LAYER (Hinged roof ambush shutter-gun shield + pintle MG)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Hinged steel ambush shutter flaps folded open around gun mount
    for (const side of [-1, 1]) {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.48), vanDark);
        shutter.position.set(side * 0.34, 0.16, 0.04);
        shutter.rotation.z = side * -0.26;
        turret.add(shutter);
    }

    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8), darkSteel);
    pintle.position.set(0, 0.10, 0);
    turret.add(pintle);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.42), darkSteel);
    receiver.position.set(0, 0.25, -0.06);
    gunGroup.add(receiver);

    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.20), vanDark);
    ammoBox.position.set(-0.14, 0.26, -0.06);
    gunGroup.add(ammoBox);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.72, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.26, -0.58);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.26, -0.96);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.20);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 2.22, 0.44),
            muzzles: [new THREE.Vector3(0, 0.26, -0.94)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.14 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
