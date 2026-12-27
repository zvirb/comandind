/**
 * Faction B 1950s NALF Armed Trainer (GB-V20, sprite id `b-1950-armed-trainer`, like `air`).
 * Real-world inspiration: North American T-6G Texan / AT-6 Harvard armed COIN trainers
 * in the Algerian war (1954-1956).
 * - Low-wing single-engine riveted desert-tan & olive-drab prop plane with red/team
 *   fuselage band, wing stripes, and rudder fin tab.
 * - Radial engine cowling with dark cylinder face, exhaust stub, aluminum hub spinner,
 *   and spinning 2-blade metal propeller with yellow tips & subtle blur disc.
 * - Long tandem multi-framed glass greenhouse canopy showing pilot & rear observer helmets.
 * - Straight tapered low wings fitted with fixed twin underwing MG gun pods and four
 *   plain unguided rockets (olive bodies, steel fins — no guided missiles or jets).
 * - Fixed rugged dirt-strip main gear legs & tailwheel.
 * - Custom `fx` layer toggles twin gun-pod muzzle flashes & 4 rocket exhaust plumes on `fire`.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const sandMain = materials.createArmorMaterial("#A58B62", { seed: 2001, seamCount: 3, rivetDensity: 0.72, wear: 0.48 });
    const sandLight = materials.createArmorMaterial("#B89D72", { seed: 2002, seamCount: 2, rivetDensity: 0.62, wear: 0.40 });
    const oliveTrim = materials.createArmorMaterial("#535943", { seed: 2003, seamCount: 2, rivetDensity: 0.42, wear: 0.46 });
    const teamRed = materials.createArmorMaterial("#B83B2E", { seed: 2004, seamCount: 1, rivetDensity: 0.12, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#2B2F34", { seed: 2005, roughness: 0.50, metalness: 0.72 });
    const alumSteel = materials.createMetalMaterial("#9FA8B0", { seed: 2006, roughness: 0.30, metalness: 0.82 });
    const propBladeMat = materials.createMetalMaterial("#343940", { seed: 2007, roughness: 0.36, metalness: 0.74 });
    const propTipMat = materials.createArmorMaterial("#D9A826", { seed: 2008, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const rocketBody = materials.createArmorMaterial("#566048", { seed: 2009, seamCount: 1, rivetDensity: 0.15, wear: 0.36 });
    const tireMat = materials.createArmorMaterial("#222528", { seed: 2010, seamCount: 0, rivetDensity: 0, wear: 0.52 });
    const helmetMat = materials.createArmorMaterial("#D2C4A8", { seed: 2011, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const cabinGlass = materials.createGlassMaterial("#6A9EB6");

    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);
    const flashOuter = materials.createEmissiveMaterial("#FF7E1E", 3.2);
    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 4.2);

    const propBlurMat = new THREE.MeshBasicMaterial({
        color: "#A8B0B8",
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const BASE_AIR_Y = 0.86;
    const airframe = new THREE.Group();
    airframe.position.set(0, BASE_AIR_Y, 0);
    hull.add(airframe);

    // --- 1. Round Radial Engine Cowling & Forward Fuselage (-Z North) ---
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.86, 16), sandMain);
    cowl.rotation.x = Math.PI / 2;
    cowl.position.set(0, 0.08, -1.58);
    airframe.add(cowl);

    // Anti-glare dark olive nose ring & dorsal strip
    const cowlLip = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 8, 16), darkSteel);
    cowlLip.position.set(0, 0.08, -2.01);
    airframe.add(cowlLip);

    const cowlFace = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 14), darkSteel);
    cowlFace.rotation.x = Math.PI / 2;
    cowlFace.position.set(0, 0.08, -1.98);
    airframe.add(cowlFace);

    const antiGlare = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 1.02), oliveTrim);
    antiGlare.position.set(0, 0.45, -1.42);
    airframe.add(antiGlare);

    // Starboard radial exhaust collector pipe
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.54, 8), darkSteel);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.38, -0.14, -1.44);
    airframe.add(exhaust);

    // Main central fuselage tub
    const fuseCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.46, 1.56, 14), sandMain);
    fuseCenter.rotation.x = Math.PI / 2;
    fuseCenter.position.set(0, 0.08, -0.44);
    airframe.add(fuseCenter);

    // Tapered rear tail cone
    const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.39, 2.08, 12), sandMain);
    tailBoom.rotation.x = Math.PI / 2;
    tailBoom.position.set(0, 0.09, 1.24);
    airframe.add(tailBoom);

    // Open-ended team-coloured fuselage band (added after base cone)
    const fuseBand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 14, 1, true), teamRed);
    fuseBand.rotation.x = Math.PI / 2;
    fuseBand.position.set(0, 0.09, 1.28);
    markTeam(fuseBand);
    airframe.add(fuseBand);

    // --- 2. Long Tandem Multi-Framed Greenhouse Canopy ---
    const canopyBase = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.16, 1.52), oliveTrim);
    canopyBase.position.set(0, 0.39, -0.46);
    airframe.add(canopyBase);

    const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 1.38), cabinGlass);
    canopyGlass.position.set(0, 0.58, -0.44);
    airframe.add(canopyGlass);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.30, 0.32), cabinGlass);
    windshield.position.set(0, 0.54, -1.16);
    windshield.rotation.x = 0.56;
    airframe.add(windshield);

    // Multi-frame T-6 canopy steel arches
    for (const fz of [-1.06, -0.74, -0.42, -0.10, 0.24]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.38, 0.05), darkSteel);
        arch.position.set(0, 0.58, fz);
        airframe.add(arch);
    }
    const canopySpine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.44), darkSteel);
    canopySpine.position.set(0, 0.76, -0.44);
    airframe.add(canopySpine);

    // Pilot & rear instructor helmets
    for (const hz of [-0.72, -0.22]) {
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), helmetMat);
        head.position.set(0, 0.56, hz);
        airframe.add(head);
    }

    // --- 3. Spinning 2-Blade Nose Propeller & Blur Disc ---
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.30, 12), alumSteel);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.set(0, 0.08, -2.14);
    airframe.add(spinner);

    const propGroup = new THREE.Group();
    propGroup.position.set(0, 0.08, -2.08);
    airframe.add(propGroup);

    propGroup.add(new THREE.Mesh(new THREE.CircleGeometry(0.84, 20), propBlurMat));
    for (const side of [-1, 1]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.74, 0.032), propBladeMat);
        blade.position.set(0, side * 0.42, 0);
        propGroup.add(blade);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.13, 0.036), propTipMat);
        tip.position.set(0, side * 0.76, 0);
        propGroup.add(tip);
    }

    // --- 4. Straight Low Tapered Wings, Twin Gun Pods & 4 Plain Rockets ---
    const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.15, 1.18), sandLight);
    wingCenter.position.set(0, -0.14, -0.68);
    airframe.add(wingCenter);

    const muzzlePositions = [];
    const rocketTailPositions = [];

    for (const side of [-1, 1]) {
        // Outer tapered straight wing panel (slight classic T-6 dihedral)
        const wingPanel = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 0.94), sandLight);
        wingPanel.position.set(side * 1.82, -0.09, -0.64);
        wingPanel.rotation.z = side * 0.055;
        airframe.add(wingPanel);

        // Rounded wingtip cap
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.11, 12), sandMain);
        tip.scale.set(0.62, 1.0, 1.0);
        tip.position.set(side * 2.82, -0.04, -0.64);
        airframe.add(tip);

        // Olive leading-edge wear strip
        const leading = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.10, 0.11), oliveTrim);
        leading.position.set(side * 1.82, -0.09, -1.10);
        leading.rotation.z = side * 0.055;
        airframe.add(leading);

        // Crisp team-coloured wing stripes (after base geometry!)
        const wingBand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.145, 0.98), teamRed);
        wingBand.position.set(side * 2.18, -0.07, -0.64);
        wingBand.rotation.z = side * 0.055;
        markTeam(wingBand);
        airframe.add(wingBand);

        // Wingtip navigation lights
        const nav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), side < 0 ? navRed : navGreen);
        nav.position.set(side * 3.04, -0.04, -0.78);
        airframe.add(nav);

        // Fixed underwing twin MG gun pod (Algerian war COIN kit)
        const podX = side * 1.18;
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.92, 10), darkSteel);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(podX, -0.30, -0.82);
        airframe.add(pod);
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.42), oliveTrim);
        pylon.position.set(podX, -0.19, -0.74);
        airframe.add(pylon);
        for (const bo of [-0.04, 0.04]) {
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.42, 6), alumSteel);
            barrel.rotation.x = Math.PI / 2;
            barrel.position.set(podX + bo, -0.30, -1.42);
            airframe.add(barrel);
        }
        muzzlePositions.push(new THREE.Vector3(podX, BASE_AIR_Y - 0.30, -1.66));

        // Two plain unguided rockets per wing (4 total — no guided missiles!)
        for (const rx of [1.76, 2.22]) {
            const rX = side * rx;
            const rY = -0.27;
            const rPylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.38), darkSteel);
            rPylon.position.set(rX, -0.16, -0.68);
            airframe.add(rPylon);

            const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.96, 8), rocketBody);
            tube.rotation.x = Math.PI / 2;
            tube.position.set(rX, rY, -0.72);
            airframe.add(tube);

            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.22, 8), alumSteel);
            cone.rotation.x = -Math.PI / 2;
            cone.position.set(rX, rY, -1.31);
            airframe.add(cone);

            // Cruciform tail fins
            const finH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.14), darkSteel);
            finH.position.set(rX, rY, -0.26);
            airframe.add(finH);
            const finV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.14), darkSteel);
            finV.position.set(rX, rY, -0.26);
            airframe.add(finV);

            rocketTailPositions.push(new THREE.Vector3(rX, BASE_AIR_Y + rY, -0.16));
        }

        // Fixed rugged dirt-strip main gear legs (near wing roots)
        const gearLeg = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.44, 0.095), darkSteel);
        gearLeg.position.set(side * 0.68, -0.40, -0.96);
        airframe.add(gearLeg);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.10, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.72, -0.60, -0.96);
        airframe.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 8), alumSteel);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(side * 0.72, -0.60, -0.96);
        airframe.add(hub);
    }

    // Small fixed tailwheel
    const tailStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6), darkSteel);
    tailStrut.position.set(0, -0.06, 2.12);
    airframe.add(tailStrut);
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), tireMat);
    tailWheel.rotation.z = Math.PI / 2;
    tailWheel.position.set(0, -0.18, 2.14);
    airframe.add(tailWheel);

    // --- 5. Horizontal Tailplane, Swept Vertical Fin & Team Rudder Tab ---
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.075, 0.56), sandLight);
    hStab.position.set(0, 0.14, 2.10);
    airframe.add(hStab);

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 0.64), sandMain);
    vFin.position.set(0, 0.56, 2.08);
    vFin.rotation.x = -0.22;
    airframe.add(vFin);

    const vFinTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 10), sandLight);
    vFinTop.rotation.z = Math.PI / 2;
    vFinTop.scale.set(0.68, 1.0, 1.0);
    vFinTop.position.set(0, 1.00, 2.22);
    airframe.add(vFinTop);

    const rudderTab = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.34, 0.26), teamRed);
    rudderTab.position.set(0, 0.66, 2.34);
    markTeam(rudderTab);
    airframe.add(rudderTab);

    // --- 6. Animated FX Layer (Twin Gun-Pod Muzzle Flashes & 4 Rocket Exhaust Plumes) ---
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    for (const mp of muzzlePositions) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 7), flashOuter);
        cone.rotation.x = -Math.PI / 2;
        cone.position.set(mp.x, mp.y, mp.z - 0.32);
        fx.add(cone);

        const core = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.44, 6), flashCore);
        core.rotation.x = -Math.PI / 2;
        core.position.set(mp.x, mp.y, mp.z - 0.20);
        fx.add(core);
    }
    for (const rp of rocketTailPositions) {
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.68, 7), flashOuter);
        plume.rotation.x = Math.PI / 2;
        plume.position.set(rp.x, rp.y, rp.z + 0.34);
        fx.add(plume);

        const core = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 6), flashCore);
        core.rotation.x = Math.PI / 2;
        core.position.set(rp.x, rp.y, rp.z + 0.20);
        fx.add(core);
    }

    return {
        root,
        layers: { hull, fx },
        markers: {
            muzzles: muzzlePositions
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                if (colIdx === 0) {
                    airframe.position.y = BASE_AIR_Y;
                    airframe.rotation.x = 0.0;
                    propGroup.rotation.z = 0.0;
                } else if (colIdx === 1) {
                    airframe.position.y = BASE_AIR_Y + 0.07;
                    airframe.rotation.x = 0.012;
                    propGroup.rotation.z = Math.PI / 3;
                } else {
                    airframe.position.y = BASE_AIR_Y + 0.02;
                    airframe.rotation.x = -0.06;
                    propGroup.rotation.z = (2 * Math.PI) / 3;
                }
            } else if (layerName === "fx") {
                fx.visible = colIdx === 1;
                fx.scale.setScalar(colIdx === 1 ? 1.0 : 0.01);
            }
        }
    };
}
