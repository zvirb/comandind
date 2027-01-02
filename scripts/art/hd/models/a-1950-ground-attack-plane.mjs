/**
 * Faction A 1950s UNCC Ground Attack Plane (GA-V17, sprite id `a-1950-ground-attack-plane`, like `air`).
 * Period look (Douglas AD-4 / AD-6 Skyraider, 1950-1956): heavy single-engine radial piston
 * attack aircraft in weathered navy-olive (`#4B5658` / `#5F664B`) with pale UN blue (`#6FB1E4`)
 * `markTeam` wing and tail-boom bands (no full-roof/hull fill). Features the Skyraider's big
 * round radial engine cowling with exposed cylinder ring, exhaust collector stubs, spinning
 * 4-blade paddle propeller with yellow tips and subtle blur disc (`opacity: 0.13, depthWrite: false`),
 * deep chunky fuselage with aft-set clear bubble canopy, tall vertical fin, straight thick low
 * wings carrying twin protruding 20 mm wing cannons, two fat silver/olive napalm drop tanks on
 * inner pylons, a belly centerline tank, and outer rows of white-bodied HVAR underwing rockets.
 * Armed prop aircraft: exports `layers: { hull }` (no empty `fx` layer) so `render-hd-units.mjs`
 * adds twin wing-cannon muzzle flashes from `markers.muzzles` on `fire`.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const fuseOlive = materials.createArmorMaterial("#535D53", { seed: 3171, seamCount: 3, rivetDensity: 0.72, wear: 0.48 });
    const wingOlive = materials.createArmorMaterial("#5E6854", { seed: 3172, seamCount: 3, rivetDensity: 0.62, wear: 0.44 });
    const darkOlive = materials.createArmorMaterial("#3B4239", { seed: 3173, seamCount: 2, rivetDensity: 0.50, wear: 0.56 });
    const unBlue = materials.createArmorMaterial(pal.accent || "#6FB1E4", { seed: 3174, seamCount: 1, rivetDensity: 0.08, wear: 0.22 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 3175, roughness: 0.52, metalness: 0.76 });
    const alumSteel = materials.createMetalMaterial("#B6BEC4", { seed: 3176, roughness: 0.30, metalness: 0.84 });
    const propBladeMat = materials.createMetalMaterial("#343940", { seed: 3177, roughness: 0.38, metalness: 0.74 });
    const propTipMat = materials.createArmorMaterial("#E0B02A", { seed: 3178, seamCount: 0, rivetDensity: 0, wear: 0.16 });
    const rocketWhite = materials.createArmorMaterial("#E2DFD4", { seed: 3179, seamCount: 0, rivetDensity: 0, wear: 0.18 });
    const helmetMat = materials.createArmorMaterial("#7AA8D4", { seed: 3181, seamCount: 0, rivetDensity: 0, wear: 0.18 });
    const cabinGlass = materials.createGlassMaterial("#6EA8C4");
    const tireMat = materials.createArmorMaterial("#202327", { seed: 3182, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const navRed = materials.createEmissiveMaterial("#E03828", 1.25);
    const navGreen = materials.createEmissiveMaterial("#38D664", 1.25);

    const propBlurMat = new THREE.MeshBasicMaterial({
        color: "#ABB4BC",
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

    // ==============================================
    // 1. BIG ROUND RADIAL ENGINE COWLING (-Z North) & SPINNING 4-BLADE PROP
    // ==============================================
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.50, 1.00, 16), fuseOlive);
    cowl.rotation.x = Math.PI / 2;
    cowl.position.set(0, 0.04, -1.36);
    airframe.add(cowl);

    const cowlLip = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 16), darkOlive);
    cowlLip.position.set(0, 0.04, -1.84);
    airframe.add(cowlLip);

    const intakeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.10, 14), darkSteel);
    intakeCore.rotation.x = Math.PI / 2;
    intakeCore.position.set(0, 0.04, -1.82);
    airframe.add(intakeCore);

    // Subtle radial cylinder heads visible inside cowling lip
    for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const cyl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), alumSteel);
        cyl.position.set(Math.cos(a) * 0.24, 0.04 + Math.sin(a) * 0.24, -1.85);
        cyl.rotation.z = a;
        airframe.add(cyl);
    }

    // Side exhaust collector stubs behind radial cowl
    for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
            const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.22, 6), darkSteel);
            stub.rotation.x = Math.PI / 2;
            stub.position.set(side * 0.49, -0.06 + k * 0.08, -0.96);
            airframe.add(stub);
        }
    }

    // Spinner & spinning 4-blade wide-paddle Skyraider propeller + subtle disc
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 12), alumSteel);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.set(0, 0.04, -2.02);
    airframe.add(spinner);

    const propGroup = new THREE.Group();
    propGroup.position.set(0, 0.04, -1.92);
    airframe.add(propGroup);

    const propDisc = new THREE.Mesh(new THREE.CircleGeometry(0.76, 20), propBlurMat);
    propGroup.add(propDisc);

    for (let i = 0; i < 4; i++) {
        const bg = new THREE.Group();
        bg.rotation.z = (i * Math.PI) / 2;
        propGroup.add(bg);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.68, 0.03), propBladeMat);
        blade.position.set(0, 0.36, 0);
        bg.add(blade);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.034), propTipMat);
        tip.position.set(0, 0.69, 0);
        bg.add(tip);
    }

    // ==============================================
    // 2. DEEP FUSELAGE, AFT-SET BUBBLE CANOPY & TALL SKYRAIDER TAIL
    // ==============================================
    const forwardBody = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 1.56, 14), fuseOlive);
    forwardBody.rotation.x = Math.PI / 2;
    forwardBody.scale.set(0.92, 1.0, 1.08);
    forwardBody.position.set(0, 0.06, -0.14);
    airframe.add(forwardBody);

    const rearBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.46, 1.98, 12), fuseOlive);
    rearBody.rotation.x = Math.PI / 2;
    rearBody.scale.set(0.86, 1.0, 1.08);
    rearBody.position.set(0, 0.10, 1.18);
    airframe.add(rearBody);

    // Aft-set clear bubble canopy & visible pilot helmet
    const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 1.02), darkOlive);
    canopyFrame.position.set(0, 0.46, 0.02);
    airframe.add(canopyFrame);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), cabinGlass);
    canopy.scale.set(0.88, 0.90, 1.56);
    canopy.position.set(0, 0.56, 0.02);
    airframe.add(canopy);
    const canopyArch = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 12, Math.PI), darkSteel);
    canopyArch.position.set(0, 0.54, -0.22);
    airframe.add(canopyArch);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), helmetMat);
    helmet.position.set(0, 0.56, 0.0);
    airframe.add(helmet);

    // Spine aerial mast & side dive-brake panels
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.10), darkSteel);
    mast.position.set(0, 0.58, 0.72);
    mast.rotation.x = -0.26;
    airframe.add(mast);

    // Open-ended pale UN blue tail-boom band
    const tailBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.255, 0.325, 0.36, 14, 1, true),
        unBlue
    );
    tailBand.rotation.x = Math.PI / 2;
    tailBand.scale.set(0.86, 1.0, 1.08);
    tailBand.position.set(0, 0.08, 1.18);
    markTeam(tailBand);
    airframe.add(tailBand);

    // Horizontal tailplane & tall squared Skyraider fin/rudder
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.07, 0.54), wingOlive);
    hStab.position.set(0, 0.16, 1.94);
    airframe.add(hStab);

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.96, 0.66), fuseOlive);
    vFin.position.set(0, 0.62, 1.90);
    vFin.rotation.x = -0.18;
    airframe.add(vFin);
    const vFinTip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.44), wingOlive);
    vFinTip.position.set(0, 1.08, 1.98);
    airframe.add(vFinTip);

    // Fixed tailwheel tucked under tail cone
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8), tireMat);
    tailWheel.rotation.z = Math.PI / 2;
    tailWheel.position.set(0, -0.14, 2.02);
    airframe.add(tailWheel);

    // ==============================================
    // 3. STRAIGHT THICK LOW WINGS, CANNONS, NAPALM TANKS & HVAR ROCKETS
    // ==============================================
    const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(4.64, 0.14, 1.04), wingOlive);
    wingCenter.position.set(0, -0.14, -0.34);
    airframe.add(wingCenter);

    const wingLead = new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.11, 0.14), darkOlive);
    wingLead.position.set(0, -0.14, -0.85);
    airframe.add(wingLead);

    // Belly centerline fuel/napalm drop tank
    const bellyPylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.44), darkSteel);
    bellyPylon.position.set(0, -0.32, -0.44);
    airframe.add(bellyPylon);
    const bellyTank = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.02, 10), alumSteel);
    bellyTank.rotation.x = Math.PI / 2;
    bellyTank.position.set(0, -0.46, -0.48);
    airframe.add(bellyTank);

    for (const side of [-1, 1]) {
        // Rounded wingtip cap
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.13, 12), wingOlive);
        tip.scale.set(0.42, 1.0, 1.0);
        tip.position.set(side * 2.32, -0.14, -0.34);
        airframe.add(tip);

        // Wingtip navigation light
        const nav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), side < 0 ? navRed : navGreen);
        nav.position.set(side * 2.52, -0.14, -0.54);
        airframe.add(nav);

        // Targeted pale UN blue wing stripe band
        const wingBand = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.155, 1.06), unBlue);
        wingBand.position.set(side * 1.56, -0.135, -0.34);
        markTeam(wingBand);
        airframe.add(wingBand);

        // Twin protruding 20 mm wing cannon barrels
        const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.56, 8), darkSteel);
        cannon.rotation.x = Math.PI / 2;
        cannon.position.set(side * 0.90, -0.14, -1.10);
        airframe.add(cannon);

        // Inner pylon + fat bright silver napalm drop tank peeking boldly forward
        const nPylon = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.18, 0.44), darkSteel);
        nPylon.position.set(side * 0.84, -0.26, -0.46);
        airframe.add(nPylon);
        const nTank = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 1.02, 10), alumSteel);
        nTank.rotation.x = Math.PI / 2;
        nTank.position.set(side * 0.84, -0.40, -0.54);
        airframe.add(nTank);
        for (const nz of [-1.06, -0.02]) {
            const cap = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.28, 10), darkOlive);
            cap.rotation.x = nz < -0.5 ? -Math.PI / 2 : Math.PI / 2;
            cap.position.set(side * 0.84, -0.40, nz);
            airframe.add(cap);
        }

        // Outer row of 4 white-bodied HVAR underwing rockets peeking visibly forward
        for (const rx of [1.26, 1.54, 1.82, 2.10]) {
            const stub = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.10, 0.22), darkSteel);
            stub.position.set(side * rx, -0.23, -0.50);
            airframe.add(stub);

            const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 8), rocketWhite);
            rBody.rotation.x = Math.PI / 2;
            rBody.position.set(side * rx, -0.30, -0.62);
            airframe.add(rBody);

            const rHead = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), propTipMat);
            rHead.rotation.x = -Math.PI / 2;
            rHead.position.set(side * rx, -0.30, -1.08);
            airframe.add(rHead);
        }
    }

    return {
        root,
        layers: { hull },
        markers: {
            muzzles: [
                new THREE.Vector3(-0.90, BASE_AIR_Y - 0.14, -1.40),
                new THREE.Vector3(0.90, BASE_AIR_Y - 0.14, -1.40)
            ]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                if (colIdx === 0) {
                    airframe.position.y = BASE_AIR_Y;
                    airframe.rotation.x = 0.0;
                    propGroup.rotation.z = 0.0;
                } else if (colIdx === 1) {
                    airframe.position.y = BASE_AIR_Y + 0.06;
                    airframe.rotation.x = 0.01;
                    propGroup.rotation.z = Math.PI / 4;
                } else {
                    airframe.position.y = BASE_AIR_Y + 0.02;
                    airframe.rotation.x = -0.06;
                    propGroup.rotation.z = Math.PI / 2;
                }
            }
        }
    };
}
