/**
 * Faction B 1950s NALF Smoke Truck (GB-V17, sprite id `b-1950-smoke-truck`, like `special-2`).
 * Period look (1947-1956 wartime smoke generator truck): compact olive-tan
 * bonneted 6-wheel lorry with slatted steel radiator grille, twin headlamps,
 * split-windscreen cab, side mirrors and a spring-mounted whip aerial; open
 * wood-slat flatbed carrying a riveted cylindrical cast-steel oil-fog boiler
 * with domed end caps, brass pressure gauge dial, glass sight tube, open-ended
 * team-marked waist band, brass piping, and a fat vertical chimney stack with
 * flared collar, flanked by side racks of steel smoke canisters.
 * On fire/deploy (turret col 1), the hinged chimney flap tilts open and a
 * compact warm grey-white oil-smoke puff rises from the stack (no weapon flash).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const truckOlive = materials.createArmorMaterial("#756E52", { seed: 1801, seamCount: 2, rivetDensity: 0.6, wear: 0.58 });
    const truckDark = materials.createArmorMaterial("#4D4939", { seed: 1802, seamCount: 2, rivetDensity: 0.5, wear: 0.65 });
    const woodBed = materials.createArmorMaterial("#7A5634", { seed: 1803, seamCount: 2, rivetDensity: 0, wear: 0.55 });
    const boilerIron = materials.createArmorMaterial("#3E4347", { seed: 1804, seamCount: 3, rivetDensity: 1.0, wear: 0.62 });
    const boilerBandDark = materials.createArmorMaterial("#2A2F33", { seed: 1805, seamCount: 1, rivetDensity: 0.8, wear: 0.68 });
    const canisterMat = materials.createArmorMaterial("#6B7266", { seed: 1806, seamCount: 1, rivetDensity: 0.3, wear: 0.52 });
    const teamRed = materials.createArmorMaterial("#B82929", { seed: 1807, seamCount: 1, rivetDensity: 0, wear: 0.36 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1808, roughness: 0.55, metalness: 0.72 });
    const sootSteel = materials.createMetalMaterial("#222528", { seed: 1809, roughness: 0.78, metalness: 0.45 });
    const brass = materials.createMetalMaterial("#C09B4E", { seed: 1810, roughness: 0.36, metalness: 0.78 });
    const dialFace = materials.createArmorMaterial("#EAE4D3", { seed: 1811, seamCount: 0, rivetDensity: 0, wear: 0.15 });
    const glassMat = materials.createArmorMaterial("#2A3B42", { seed: 1812, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const sightGlassMat = materials.createArmorMaterial("#B5C9C2", { seed: 1813, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const smokeMatA = materials.createArmorMaterial("#D9D8D2", { seed: 1814, seamCount: 0, rivetDensity: 0, wear: 0.35 });
    const smokeMatB = materials.createArmorMaterial("#B8B8B0", { seed: 1815, seamCount: 0, rivetDensity: 0, wear: 0.45 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Rails, Axles & 6 Knobby Wheels ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 4.02), darkSteel);
    frame.position.set(0, 0.48, 0.04);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    const axles = [
        { z: -1.42, w: 0.28, x: 0.90 }, // front steer
        { z: 0.56, w: 0.34, x: 0.92 },  // rear axle 1
        { z: 1.44, w: 0.34, x: 0.92 }   // rear axle 2
    ];
    for (const ax of axles) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.88, 8), darkSteel);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.42, ax.z);
        hull.add(bar);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * ax.x, 0.42, ax.z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, ax.w, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(ax.w + 0.015, 0.06, 0.07), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.405, Math.sin(ang) * 0.405);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, ax.w + 0.025, 12), truckDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, ax.w + 0.055, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Rounded Front Mudguards & Bonnet (-Z North) ---
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 1.02), truckDark);
        fender.position.set(side * 0.88, 0.88, -1.42);
        hull.add(fender);

        const fenderSlope = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.34), truckDark);
        fenderSlope.position.set(side * 0.88, 0.78, -1.96);
        fenderSlope.rotation.x = 0.62;
        hull.add(fenderSlope);

        const step = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.80), darkSteel);
        step.position.set(side * 0.88, 0.60, -0.54);
        hull.add(step);

        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.80, 0.99, -1.88);
        hull.add(lamp);
    }

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.54, 1.12), truckOlive);
    bonnet.position.set(0, 1.02, -1.40);
    hull.add(bonnet);

    const bonnetTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.62, 1.12, 12, 1, false, 0, Math.PI),
        truckOlive
    );
    bonnetTop.rotation.z = Math.PI / 2;
    bonnetTop.rotation.y = Math.PI / 2;
    bonnetTop.scale.set(1.0, 0.26, 1.0);
    bonnetTop.position.set(0, 1.29, -1.40);
    hull.add(bonnetTop);

    const radBox = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.44, 0.12), darkSteel);
    radBox.position.set(0, 0.99, -1.97);
    hull.add(radBox);
    for (let g = -2; g <= 2; g++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.40, 0.15), truckDark);
        slat.position.set(g * 0.17, 0.99, -1.98);
        hull.add(slat);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.18, 0.20), darkSteel);
    bumper.position.set(0, 0.58, -2.06);
    hull.add(bumper);

    // --- Split-Windscreen Steel Cab ---
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.64, 1.02), truckOlive);
    cabLower.position.set(0, 1.13, -0.44);
    hull.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.44, 0.94), truckOlive);
    cabUpper.position.set(0, 1.65, -0.44);
    hull.add(cabUpper);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 0.96), truckDark);
    cabRoof.position.set(0, 1.89, -0.44);
    hull.add(cabRoof);

    for (const wx of [-0.36, 0.36]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.27, 0.08), glassMat);
        pane.position.set(wx, 1.63, -0.92);
        hull.add(pane);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.58), glassMat);
        sWin.position.set(side * 0.82, 1.63, -0.44);
        hull.add(sWin);

        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.06), darkSteel);
        mirror.position.set(side * 0.93, 1.60, -0.82);
        hull.add(mirror);
    }

    // Spring-mounted whip aerial on rear-left cab corner
    const aerialMount = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 8), darkSteel);
    aerialMount.position.set(-0.78, 1.82, 0.06);
    hull.add(aerialMount);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 1.18, 6), darkSteel);
    whip.position.set(-0.80, 2.44, 0.10);
    whip.rotation.x = 0.08;
    hull.add(whip);
    const whipTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), brass);
    whipTip.position.set(-0.80, 3.02, 0.15);
    hull.add(whipTip);

    // --- Open Wood-Slat Rear Flatbed ---
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.16, 2.16), woodBed);
    bedFloor.position.set(0, 0.84, 1.06);
    hull.add(bedFloor);

    for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 2.14), truckDark);
        curb.position.set(side * 0.99, 1.02, 1.06);
        hull.add(curb);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(side * 0.72, 0.76, 2.16);
        hull.add(tail);
    }
    const tailgateBar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.10), truckDark);
    tailgateBar.position.set(0, 1.00, 2.10);
    hull.add(tailgateBar);

    // --- Riveted Horizontal Cylindrical Oil-Fog Boiler ---
    const boilerZ = 0.98;
    const boilerY = 1.56;
    const boilerR = 0.54;
    const boilerLen = 1.56;

    // Steel cradle saddles
    for (const sz of [0.46, 1.50]) {
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.16), darkSteel);
        saddle.position.set(0, 1.08, sz);
        hull.add(saddle);
    }

    // Main horizontal cast-steel drum
    const boilerBody = new THREE.Mesh(
        new THREE.CylinderGeometry(boilerR, boilerR, boilerLen, 18),
        boilerIron
    );
    boilerBody.rotation.x = Math.PI / 2;
    boilerBody.position.set(0, boilerY, boilerZ);
    hull.add(boilerBody);

    // Domed cast-steel end caps (front & rear)
    for (const endDir of [-1, 1]) {
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(boilerR * 0.98, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
            boilerIron
        );
        dome.rotation.x = endDir > 0 ? Math.PI / 2 : -Math.PI / 2;
        dome.scale.set(1, 0.42, 1);
        dome.position.set(0, boilerY, boilerZ + endDir * (boilerLen * 0.5));
        hull.add(dome);
    }

    // Riveted steel strap collars around boiler
    for (const rz of [0.40, 0.80, 1.16, 1.56]) {
        const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(boilerR + 0.022, boilerR + 0.022, 0.08, 18, 1, true),
            boilerBandDark
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.set(0, boilerY, rz);
        hull.add(collar);
    }

    // Brass pressure gauge dial & glass sight tube on boiler flanks
    const gaugeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12), brass);
    gaugeBody.rotation.z = Math.PI / 2;
    gaugeBody.position.set(0.58, 1.72, 0.58);
    hull.add(gaugeBody);
    const gaugeFace = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.082, 12), dialFace);
    gaugeFace.rotation.z = Math.PI / 2;
    gaugeFace.position.set(0.585, 1.72, 0.58);
    hull.add(gaugeFace);

    const sightTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.42, 8), sightGlassMat);
    sightTube.position.set(-0.58, 1.62, 0.62);
    hull.add(sightTube);
    for (const sy of [1.41, 1.83]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8), brass);
        cap.position.set(-0.58, sy, 0.62);
        hull.add(cap);
    }

    // Rear firebox door & brass valve wheel
    const fireDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), darkSteel);
    fireDoor.rotation.x = Math.PI / 2;
    fireDoor.position.set(0, 1.44, 1.98);
    hull.add(fireDoor);
    const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 10), brass);
    valveWheel.position.set(0.32, 1.74, 1.84);
    hull.add(valveWheel);

    // Side brass feed pipe connecting boiler to canister rack
    for (const side of [-1, 1]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.42, 8), brass);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(side * 0.64, 1.24, 1.06);
        hull.add(pipe);
    }

    // --- Fat Vertical Sheet-Steel Chimney Stack ---
    const stackZ = 1.08;
    const stackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.22, 14), boilerBandDark);
    stackBase.position.set(0, 2.08, stackZ);
    hull.add(stackBase);

    const stackPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.56, 16), sootSteel);
    stackPipe.position.set(0, 2.38, stackZ);
    hull.add(stackPipe);

    const stackFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.255, 0.08, 16), boilerBandDark);
    stackFlange.position.set(0, 2.66, stackZ);
    hull.add(stackFlange);

    // --- Side Racks of Cylindrical Steel Smoke Canisters (3 per side) ---
    for (const side of [-1, 1]) {
        const rackX = side * 0.84;
        // Retaining iron strap bars
        for (const ry of [1.14, 1.46]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.66), darkSteel);
            strap.position.set(rackX + side * 0.14, ry, 1.06);
            hull.add(strap);
        }
        for (const cz of [0.48, 1.06, 1.64]) {
            const can = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 12), canisterMat);
            can.position.set(rackX, 1.28, cz);
            hull.add(can);

            const canCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.08, 10), brass);
            canCap.position.set(rackX, 1.62, cz);
            hull.add(canCap);
        }
    }

    // --- Team-Marked Stripes (added cleanly AFTER base hull/boiler meshes) ---
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.68), teamRed);
    hoodStripe.position.set(0, 1.45, -1.36);
    markTeam(hoodStripe);
    hull.add(hoodStripe);

    for (const side of [-1, 1]) {
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.72), teamRed);
        doorStripe.position.set(side * 0.89, 1.16, -0.44);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Open-ended cylindrical team waist band around boiler (no hidden end caps!)
    const boilerTeamBand = new THREE.Mesh(
        new THREE.CylinderGeometry(boilerR + 0.026, boilerR + 0.026, 0.26, 18, 1, true),
        teamRed
    );
    boilerTeamBand.rotation.x = Math.PI / 2;
    boilerTeamBand.position.set(0, boilerY, 0.98);
    markTeam(boilerTeamBand);
    hull.add(boilerTeamBand);

    // ==========================
    // TURRET LAYER (Hinged chimney flap + compact oil-smoke puff on deploy/fire)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Hinged sheet-steel rain damper flap pivoting at rear edge of chimney mouth
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, 0.02, 0.25);
    turret.add(flapPivot);

    const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.045, 14), darkSteel);
    flap.position.set(0, 0.02, -0.25);
    flapPivot.add(flap);

    const flapCounter = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.14), boilerBandDark);
    flapCounter.position.set(0, 0.05, 0.06);
    flapPivot.add(flapCounter);

    // Compact warm grey-white smoke puff cloud (visible only on turret col 1)
    const smokeGroup = new THREE.Group();
    smokeGroup.visible = false;
    turret.add(smokeGroup);

    const puffs = [
        { p: [0.0, 0.16, 0.0], r: 0.24, mat: smokeMatB },
        { p: [0.14, 0.34, 0.10], r: 0.27, mat: smokeMatA },
        { p: [-0.14, 0.38, 0.16], r: 0.25, mat: smokeMatA },
        { p: [0.02, 0.56, 0.26], r: 0.22, mat: smokeMatB }
    ];
    for (const pf of puffs) {
        const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(pf.r, 1), pf.mat);
        blob.position.set(pf.p[0], pf.p[1], pf.p[2]);
        smokeGroup.add(blob);
    }

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 2.70, stackZ),
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                flapPivot.rotation.x = colIdx === 1 ? 1.15 : 0.12;
                smokeGroup.visible = colIdx === 1;
            }
        }
    };
}
