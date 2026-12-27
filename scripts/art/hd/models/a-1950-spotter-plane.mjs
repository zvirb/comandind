/**
 * Faction A 1950s UNCC Spotter Plane (GA-V16, sprite id `a-1950-spotter-plane`, like `air`).
 * Period look (Cessna L-19 / O-1 Bird Dog, 1950): small unarmed high-wing
 * observation propeller plane in riveted olive-drab aluminum with pale-blue
 * UN team-marked wing bands and fuselage band; wide wrap-around framed glass
 * greenhouse cabin with visible pilot and observer in pale-blue helmets,
 * flat-nose air-cooled cowling with exhaust stubs and spinning 2-blade metal
 * propeller, diagonal steel wing lift struts, fixed spring-steel taildragger
 * main landing gear and tiny tailwheel, thin tapered rear tail cone, horizontal
 * tailplane and tall rounded vertical fin & rudder.
 * Unarmed: empty `fx` layer and empty `muzzles` so no weapon flash renders.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#6D7458", { seed: 1951, seamCount: 3, rivetDensity: 0.7, wear: 0.42 });
    const oliveLight = materials.createArmorMaterial("#808868", { seed: 1952, seamCount: 2, rivetDensity: 0.6, wear: 0.34 });
    const oliveDark = materials.createArmorMaterial("#4C523E", { seed: 1953, seamCount: 2, rivetDensity: 0.5, wear: 0.50 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1954, seamCount: 1, rivetDensity: 0.1, wear: 0.24 });
    const darkSteel = materials.createMetalMaterial("#2C3136", { seed: 1955, roughness: 0.52, metalness: 0.72 });
    const alumSteel = materials.createMetalMaterial("#9AA2A8", { seed: 1956, roughness: 0.32, metalness: 0.80 });
    const propBladeMat = materials.createMetalMaterial("#3A3F45", { seed: 1957, roughness: 0.38, metalness: 0.72 });
    const propTipMat = materials.createArmorMaterial("#D9A826", { seed: 1958, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const tireMat = materials.createArmorMaterial("#222528", { seed: 1959, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const cabinGlass = materials.createGlassMaterial("#6EA8C4");
    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);
    const helmetMat = materials.createArmorMaterial("#7AA8D4", { seed: 1960, seamCount: 0, rivetDensity: 0, wear: 0.18 });

    const propBlurMat = new THREE.MeshBasicMaterial({
        color: "#A8B0B8",
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const BASE_AIR_Y = 0.88;
    const airframe = new THREE.Group();
    airframe.position.set(0, BASE_AIR_Y, 0);
    hull.add(airframe);

    // --- 1. Tapered Nose Cowling & Forward Cabin Lower Hull (-Z North) ---
    const noseCowl = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.88), oliveMain);
    noseCowl.position.set(0, 0.04, -1.52);
    airframe.add(noseCowl);

    const cowlTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.82), oliveLight);
    cowlTop.position.set(0, 0.35, -1.50);
    airframe.add(cowlTop);

    // Twin air-cooling intake cheeks & dark grille face
    const noseFace = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.44, 0.08), darkSteel);
    noseFace.position.set(0, 0.04, -1.96);
    airframe.add(noseFace);
    for (const side of [-1, 1]) {
        const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.24, 6), darkSteel);
        stub.rotation.x = Math.PI / 2;
        stub.position.set(side * 0.28, -0.22, -1.44);
        airframe.add(stub);
    }

    // Main lower cabin tub
    const cabinTub = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 1.38), oliveMain);
    cabinTub.position.set(0, -0.10, -0.44);
    airframe.add(cabinTub);

    // --- 2. Big Panoramic Framed Glass Greenhouse Cabin ---
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 1.18), cabinGlass);
    glassBox.position.set(0, 0.30, -0.44);
    airframe.add(glassBox);

    // Sloped wrap-around windscreen pane
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.38), cabinGlass);
    windshield.position.set(0, 0.28, -1.04);
    windshield.rotation.x = 0.52;
    airframe.add(windshield);

    // Thin dark-steel greenhouse mullions / ribs
    for (const rz of [-0.94, -0.44, 0.10]) {
        for (const side of [-1, 1]) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.50, 0.055), darkSteel);
            pillar.position.set(side * 0.36, 0.30, rz);
            airframe.add(pillar);
        }
    }
    const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.06), darkSteel);
    centerMullion.position.set(0, 0.30, -1.16);
    centerMullion.rotation.x = 0.52;
    airframe.add(centerMullion);

    // Visible pilot & rear artillery observer helmets inside glass cabin
    for (const hz of [-0.62, -0.18]) {
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), helmetMat);
        head.position.set(0, 0.28, hz);
        airframe.add(head);
    }

    // --- 3. Spinning 2-Blade Nose Propeller & Blur Disc ---
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.30, 12), alumSteel);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.set(0, 0.04, -2.10);
    airframe.add(spinner);

    const propGroup = new THREE.Group();
    propGroup.position.set(0, 0.04, -2.06);
    airframe.add(propGroup);

    const propDisc = new THREE.Mesh(new THREE.CircleGeometry(0.76, 20), propBlurMat);
    propGroup.add(propDisc);

    for (const side of [-1, 1]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.03), propBladeMat);
        blade.position.set(0, side * 0.38, 0);
        propGroup.add(blade);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.12, 0.034), propTipMat);
        tip.position.set(0, side * 0.70, 0);
        propGroup.add(tip);
    }

    // --- 4. High Straight Braced Wings & Lift Struts (5.5m total span) ---
    const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(5.20, 0.11, 0.94), oliveLight);
    wingCenter.position.set(0, 0.58, -0.44);
    airframe.add(wingCenter);

    for (const side of [-1, 1]) {
        // Rounded wingtip cap
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.11, 12), oliveLight);
        tip.scale.set(0.55, 1.0, 1.0);
        tip.position.set(side * 2.60, 0.58, -0.44);
        airframe.add(tip);

        // Dark leading edge trim strip
        const leading = new THREE.Mesh(new THREE.BoxGeometry(5.12, 0.09, 0.10), oliveDark);
        leading.position.set(0, 0.58, -0.90);
        airframe.add(leading);

        // Diagonal steel wing lift strut to lower fuselage
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.48, 6), darkSteel);
        strut.position.set(side * 0.98, 0.22, -0.44);
        strut.rotation.z = side * -1.04;
        airframe.add(strut);

        // Wingtip navigation lights
        const nav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), side < 0 ? navRed : navGreen);
        nav.position.set(side * 2.82, 0.58, -0.62);
        airframe.add(nav);

        // Pale-blue UN team-marked wing bands (added AFTER base wing!)
        const wingBand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.128, 0.96), unBlue);
        wingBand.position.set(side * 1.66, 0.585, -0.44);
        markTeam(wingBand);
        airframe.add(wingBand);
    }

    // --- 5. Fixed Spring-Steel Taildragger Main Gear & Tailwheel ---
    for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.12), darkSteel);
        leg.position.set(side * 0.56, -0.48, -0.82);
        leg.rotation.z = side * 0.42;
        airframe.add(leg);

        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.11, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.72, -0.72, -0.82);
        airframe.add(wheel);

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.13, 8), alumSteel);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(side * 0.72, -0.72, -0.82);
        airframe.add(hub);
    }
    const tailStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6), darkSteel);
    tailStrut.position.set(0, -0.08, 2.08);
    airframe.add(tailStrut);
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.055, 8), tireMat);
    tailWheel.rotation.z = Math.PI / 2;
    tailWheel.position.set(0, -0.20, 2.12);
    airframe.add(tailWheel);

    // --- 6. Thin Tapered Tail Boom, Horizontal Tailplane & Tall Swept Vertical Fin ---
    const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.36, 2.18, 10), oliveMain);
    tailBoom.rotation.x = Math.PI / 2;
    tailBoom.position.set(0, 0.06, 1.18);
    airframe.add(tailBoom);

    // Radio whip aerial on dorsal tail spine
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.62, 6), darkSteel);
    aerial.position.set(0, 0.56, 0.62);
    aerial.rotation.x = 0.28;
    airframe.add(aerial);

    // Open-ended UN team band around rear tail boom (no hidden cylinder caps!)
    const tailBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.255, 0.32, 12, 1, true),
        unBlue
    );
    tailBand.rotation.x = Math.PI / 2;
    tailBand.position.set(0, 0.06, 1.38);
    markTeam(tailBand);
    airframe.add(tailBand);

    // Horizontal tailplane & elevator
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 0.54), oliveLight);
    hStab.position.set(0, 0.14, 2.06);
    airframe.add(hStab);

    // Tall rounded swept vertical fin & rudder (signature Bird Dog tail!)
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.62), oliveMain);
    vFin.position.set(0, 0.56, 2.04);
    vFin.rotation.x = -0.26;
    airframe.add(vFin);

    const vFinTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), oliveLight);
    vFinTop.rotation.z = Math.PI / 2;
    vFinTop.scale.set(0.65, 1.0, 1.0);
    vFinTop.position.set(0, 1.00, 2.22);
    airframe.add(vFinTop);

    // Empty fx layer so unarmed spotter plane renders zero weapon flashes
    const fx = new THREE.Group();
    root.add(fx);

    return {
        root,
        layers: { hull, fx },
        markers: {
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                if (colIdx === 0) {
                    airframe.position.y = BASE_AIR_Y;
                    airframe.rotation.x = 0.0;
                    propGroup.rotation.z = 0.0;
                } else if (colIdx === 1) {
                    airframe.position.y = BASE_AIR_Y + 0.07;
                    airframe.rotation.x = 0.01;
                    propGroup.rotation.z = Math.PI / 3;
                } else {
                    airframe.position.y = BASE_AIR_Y + 0.02;
                    airframe.rotation.x = -0.06;
                    propGroup.rotation.z = (2 * Math.PI) / 3;
                }
            }
        }
    };
}
