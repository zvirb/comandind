/**
 * Faction A 1950s UNCC Straight-Wing Jet Fighter (GA-V18, sprite id `a-1950-jet-fighter`, like `air`).
 * Real-world inspiration: Gloster Meteor F.8 (1949-1956, Korea / Suez era).
 * - Riveted olive-drab & natural-aluminium straight-wing twin-jet interceptor.
 * - Two prominent round Derwent turbojet engine nacelles mounted through straight mid-wings
 *   (dark open circular intakes, heat-blued exhaust cones with subtle glowing turbine cores).
 * - Short rounded nose housing four 20 mm cannon ports (2 per flank), framed bubble canopy
 *   showing UN pale-blue helmeted pilot, and signature high cruciform tailplane mounted midway
 *   up the tall vertical fin.
 * - Targeted UN pale-blue (#7AA8D4) `markTeam` wing bands & open-ended rear fuselage band.
 * - Custom `fx` layer toggles 4 nose cannon flashes & twin turbojet exhaust flares on `fire`.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const alumMain = materials.createArmorMaterial("#A8B0B4", { seed: 2951, seamCount: 3, rivetDensity: 0.70, wear: 0.36 });
    const alumLight = materials.createArmorMaterial("#C0C8CC", { seed: 2952, seamCount: 2, rivetDensity: 0.56, wear: 0.28 });
    const oliveTop = materials.createArmorMaterial("#687054", { seed: 2953, seamCount: 2, rivetDensity: 0.44, wear: 0.42 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2954, seamCount: 1, rivetDensity: 0.10, wear: 0.22 });
    const darkSteel = materials.createMetalMaterial("#282E34", { seed: 2955, roughness: 0.50, metalness: 0.76 });
    const exhaustSteel = materials.createMetalMaterial("#46484C", { seed: 2956, roughness: 0.38, metalness: 0.84 });
    const helmetMat = materials.createArmorMaterial("#7AA8D4", { seed: 2957, seamCount: 0, rivetDensity: 0, wear: 0.16 });
    const cabinGlass = materials.createGlassMaterial("#6EA8C4");

    const navRed = materials.createEmissiveMaterial("#E03828", 1.2);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.2);
    const jetGlow = materials.createEmissiveMaterial("#FF7E24", 1.45);
    const flashOuter = materials.createEmissiveMaterial("#FF881E", 3.1);
    const flashCore = materials.createEmissiveMaterial("#FFF4C8", 4.1);

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const BASE_AIR_Y = 0.88;
    const airframe = new THREE.Group();
    airframe.position.set(0, BASE_AIR_Y, 0);
    hull.add(airframe);

    // --- 1. Short Rounded Nose & Tubular Fuselage (-Z North) ---
    const noseTip = new THREE.Mesh(
        new THREE.SphereGeometry(0.30, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        oliveTop
    );
    noseTip.rotation.x = -Math.PI * 0.5;
    noseTip.scale.set(0.95, 1.48, 0.96);
    noseTip.position.set(0, 0.04, -1.78);
    airframe.add(noseTip);

    const fwdFuse = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 1.38, 16), alumMain);
    fwdFuse.rotation.x = Math.PI * 0.5;
    fwdFuse.scale.set(0.94, 1.0, 1.04);
    fwdFuse.position.set(0, 0.04, -1.10);
    airframe.add(fwdFuse);

    // Olive dorsal anti-glare & spine strip
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 2.38), oliveTop);
    spine.position.set(0, 0.31, 0.36);
    airframe.add(spine);

    const midFuse = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 1.72, 16), alumMain);
    midFuse.rotation.x = Math.PI * 0.5;
    midFuse.position.set(0, 0.04, 0.44);
    airframe.add(midFuse);

    const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 1.24, 14), alumMain);
    tailCone.rotation.x = Math.PI * 0.5;
    tailCone.position.set(0, 0.06, 1.88);
    airframe.add(tailCone);

    // Open-ended UN pale-blue rear fuselage band (`markTeam`)
    const fuseBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.215, 0.258, 0.34, 14, 1, true),
        unBlue
    );
    fuseBand.rotation.x = Math.PI * 0.5;
    fuseBand.position.set(0, 0.055, 1.62);
    markTeam(fuseBand);
    airframe.add(fuseBand);

    // 4 short nose 20 mm Hispano cannon ports (2 per flank)
    const muzzlePositions = [];
    for (const side of [-1, 1]) {
        for (const [dy, dz] of [[0.06, -1.94], [-0.07, -1.86]]) {
            const port = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 8), darkSteel);
            port.rotation.x = Math.PI * 0.5;
            port.position.set(side * 0.27, dy, dz);
            airframe.add(port);
            muzzlePositions.push(new THREE.Vector3(side * 0.27, BASE_AIR_Y + dy, dz - 0.18));
        }
    }

    // --- 2. Framed Bubble Canopy & UN Blue Helmet Pilot ---
    const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 1.18), oliveTop);
    canopyFrame.position.set(0, 0.32, -0.78);
    airframe.add(canopyFrame);

    const canopyBubble = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), cabinGlass);
    canopyBubble.scale.set(0.92, 0.88, 2.08);
    canopyBubble.position.set(0, 0.36, -0.78);
    airframe.add(canopyBubble);

    const bowArch = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 6, 12, Math.PI), darkSteel);
    bowArch.position.set(0, 0.34, -0.96);
    airframe.add(bowArch);

    const pilotHead = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), helmetMat);
    pilotHead.position.set(0, 0.39, -0.82);
    airframe.add(pilotHead);

    // --- 3. Straight Thick Wings & Twin Mid-Wing Round Turbojet Nacelles ---
    const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.105, 1.04), alumLight);
    wingCenter.position.set(0, -0.02, -0.08);
    airframe.add(wingCenter);

    // Dark leading edge trim strip
    const leading = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.085, 0.12), oliveTop);
    leading.position.set(0, -0.02, -0.58);
    airframe.add(leading);

    const jetExitPositions = [];
    for (const side of [-1, 1]) {
        // Rounded wingtip cap
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.10, 12), alumLight);
        tip.scale.set(0.46, 1.0, 1.0);
        tip.position.set(side * 2.43, -0.02, -0.08);
        airframe.add(tip);

        // Wingtip nav lights
        const nav = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), side < 0 ? navRed : navGreen);
        nav.position.set(side * 2.64, -0.02, -0.24);
        airframe.add(nav);

        // Signature Gloster Meteor cylindrical turbojet nacelle embedded in mid-wing
        const nx = side * 1.08;
        const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.98, 16), alumMain);
        nacelle.rotation.x = Math.PI * 0.5;
        nacelle.position.set(nx, 0.02, -0.14);
        airframe.add(nacelle);

        const oliveCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.62, 16, 1, true), oliveTop);
        oliveCowl.rotation.x = Math.PI * 0.5;
        oliveCowl.position.set(nx, 0.02, -0.78);
        airframe.add(oliveCowl);

        // Circular front intake lip & dark recessed intake mouth
        const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.058, 8, 16), alumLight);
        intakeLip.position.set(nx, 0.02, -1.14);
        airframe.add(intakeLip);
        const intakeMouth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.10, 14), darkSteel);
        intakeMouth.rotation.x = Math.PI * 0.5;
        intakeMouth.position.set(nx, 0.02, -1.10);
        airframe.add(intakeMouth);

        // Rear tapered exhaust nozzle & warm turbine glow
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.42, 14), exhaustSteel);
        nozzle.rotation.x = Math.PI * 0.5;
        nozzle.position.set(nx, 0.02, 1.04);
        airframe.add(nozzle);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), jetGlow);
        core.rotation.x = Math.PI * 0.5;
        core.position.set(nx, 0.02, 1.24);
        airframe.add(core);
        jetExitPositions.push(new THREE.Vector3(nx, BASE_AIR_Y + 0.02, 1.28));

        // Hollow/targeted UN blue wing stripe outside engine nacelle (`markTeam`)
        const wingBand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.125, 1.06), unBlue);
        wingBand.position.set(side * 1.94, -0.015, -0.08);
        markTeam(wingBand);
        airframe.add(wingBand);
    }

    // --- 4. Signature High Cruciform Tailplane & Tall Rounded Fin ---
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.18, 0.78), alumMain);
    vFin.position.set(0, 0.62, 2.08);
    vFin.rotation.x = -0.22;
    airframe.add(vFin);

    const vFinCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 10), oliveTop);
    vFinCap.rotation.z = Math.PI * 0.5;
    vFinCap.scale.set(0.68, 1.0, 1.0);
    vFinCap.position.set(0, 1.18, 2.22);
    airframe.add(vFinCap);

    // High-mounted horizontal tailplane midway up vertical fin (classic Meteor cruciform!)
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.075, 0.56), alumLight);
    hStab.position.set(0, 0.66, 2.12);
    airframe.add(hStab);

    const rudderTeam = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.34, 0.28), unBlue);
    rudderTeam.position.set(0, 0.94, 2.38);
    markTeam(rudderTeam);
    airframe.add(rudderTeam);

    // --- 5. Animated FX Layer (4 Nose Cannon Flashes + Twin Turbojet Flares) ---
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    for (const mp of muzzlePositions) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.52, 7), flashOuter);
        cone.rotation.x = -Math.PI * 0.5;
        cone.position.set(mp.x, mp.y, mp.z - 0.24);
        fx.add(cone);

        const core = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.30, 6), flashCore);
        core.rotation.x = -Math.PI * 0.5;
        core.position.set(mp.x, mp.y, mp.z - 0.14);
        fx.add(core);
    }
    for (const jp of jetExitPositions) {
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 8), flashOuter);
        plume.rotation.x = Math.PI * 0.5;
        plume.position.set(jp.x, jp.y, jp.z + 0.34);
        fx.add(plume);

        const core = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.40, 6), flashCore);
        core.rotation.x = Math.PI * 0.5;
        core.position.set(jp.x, jp.y, jp.z + 0.20);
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
                } else if (colIdx === 1) {
                    airframe.position.y = BASE_AIR_Y + 0.06;
                    airframe.rotation.x = 0.015;
                } else {
                    airframe.position.y = BASE_AIR_Y + 0.02;
                    airframe.rotation.x = -0.05;
                }
            } else if (layerName === "fx") {
                fx.visible = colIdx === 1;
                fx.scale.setScalar(colIdx === 1 ? 1.0 : 0.01);
            }
        }
    };
}
