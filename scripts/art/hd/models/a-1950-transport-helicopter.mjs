/**
 * Faction A 1950s UNCC Tandem-Rotor Helicopter (GA-V20, sprite id `a-1950-transport-helicopter`, like `air`).
 * Real-world inspiration: Piasecki H-21 Workhorse / Shawnee ("Flying Banana", 1952).
 * - Bent banana-shaped riveted olive-drab fuselage: forward cockpit section tilted gently
 *   upward, level mid-cabin, and aft engine/tail section bent sharply upward to carry the
 *   tall rear rotor pylon clear of the ground.
 * - Multi-ribbed glazed cockpit nose greenhouse with visible pilot helmets, nose landing
 *   light bezel, and dorsal driveshaft fairing spine linking both rotor pylons.
 * - Round cabin porthole windows with dark-steel bezels along both flanks, open/partly-slid
 *   starboard sliding cargo door showing interior bulkhead and slide rails, plus hoist stub.
 * - Recessed louvered radial engine cooling grilles on the upturned rear fuselage flanks
 *   and twin vertical endplate tail fins on the horizontal stabilizer.
 * - Counter-rotating twin 3-blade tandem rotors with safety-yellow tips and subtle blur discs
 *   (opacity 0.13, depthWrite: false) sized to fit cleanly inside 176x176 across all 16 facings.
 * - Fixed tricycle wheeled landing gear (twin nose wheels + wide braced main gear legs).
 * - Restrained pale UN blue (#6FB1E4) team bands on mid-rear tail, pylon flanks, and tail fins
 *   (strictly NO red cross anywhere).
 * - Unarmed: `layers: { hull, fx }` with empty `fx` group and `markers: { muzzles: [] }`.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#6B7452", { seed: 2001, seamCount: 3, rivetDensity: 0.90, wear: 0.38, roughness: 0.60, metalness: 0.20 });
    const oliveLight = materials.createArmorMaterial("#808964", { seed: 2002, seamCount: 2, rivetDensity: 0.75, wear: 0.30, roughness: 0.56, metalness: 0.18 });
    const oliveDark = materials.createArmorMaterial("#464E35", { seed: 2003, seamCount: 2, rivetDensity: 0.65, wear: 0.44, roughness: 0.66, metalness: 0.22 });
    const interiorDark = new THREE.MeshStandardMaterial({ color: "#1A1E16", roughness: 0.94, metalness: 0.08 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2004, seamCount: 1, rivetDensity: 0.15, wear: 0.20, roughness: 0.52, metalness: 0.14 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2005, roughness: 0.52, metalness: 0.72 });
    const alloySteel = materials.createMetalMaterial("#B5C0C8", { seed: 2006, roughness: 0.34, metalness: 0.74 });
    const bladeMetal = materials.createMetalMaterial("#3A4147", { seed: 2007, roughness: 0.42, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2008, roughness: 0.34, metalness: 0.80 });
    const tireRubber = new THREE.MeshStandardMaterial({ color: "#1E2022", roughness: 0.90, metalness: 0.05 });
    const tipYellow = materials.createArmorMaterial("#E8B92E", { seed: 2009, seamCount: 0, rivetDensity: 0, wear: 0.16 });
    const helmetMat = materials.createArmorMaterial("#C8C2AE", { seed: 2010, seamCount: 0, rivetDensity: 0, wear: 0.22 });
    const seatOlive = materials.createArmorMaterial("#484E3A", { seed: 2011, seamCount: 0, rivetDensity: 0, wear: 0.35 });
    const exhaustSteel = materials.createMetalMaterial("#564336", { seed: 2012, roughness: 0.70, metalness: 0.54 });
    const cabinGlass = materials.createGlassMaterial("#6B93AB");
    const noseLightLensMat = materials.createEmissiveMaterial("#FFF2BE", 1.35);
    const navRedMat = materials.createEmissiveMaterial("#E03A2E", 1.15);
    const navGreenMat = materials.createEmissiveMaterial("#3AC46A", 1.15);

    // Subtle low-opacity rotor blur discs (<= 0.15 so postprocess draws no harsh ring)
    const propBlurMat = new THREE.MeshBasicMaterial({
        color: "#BEC7CE",
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    const UP = new THREE.Vector3(0, 1, 0);
    function makeTube(parent, a, b, radius, mat, segs = 6) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
        mesh.position.copy(va.add(vb).multiplyScalar(0.5));
        mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(mesh);
        return mesh;
    }

    function addRoundPorthole(parent, x, y, z, side) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.055, 14), darkSteel);
        bezel.rotation.x = Math.PI / 2;
        g.add(bezel);
        const pane = new THREE.Mesh(new THREE.CircleGeometry(0.105, 14), cabinGlass);
        pane.position.z = 0.030;
        g.add(pane);
        parent.add(g);
    }

    function buildThreeBladeRotor(radius, hubMat) {
        const grp = new THREE.Group();
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.15, 12), darkSteel);
        grp.add(hub);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.09, 10), hubMat);
        cap.position.y = 0.10;
        grp.add(cap);

        const blur = new THREE.Mesh(new THREE.CircleGeometry(radius, 28), propBlurMat);
        blur.rotation.x = -Math.PI / 2;
        blur.position.y = 0.02;
        grp.add(blur);

        const tipLen = 0.24;
        const bladeLen = radius - 0.34 - tipLen;
        for (let i = 0; i < 3; i++) {
            const bGrp = new THREE.Group();
            bGrp.rotation.y = (i * 2 * Math.PI) / 3;
            grp.add(bGrp);

            const grip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 0.26), alloySteel);
            grip.position.set(0, 0.02, -0.22);
            bGrp.add(grip);

            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.028, bladeLen), bladeMetal);
            blade.position.set(0, 0.028, -(0.34 + bladeLen * 0.5));
            bGrp.add(blade);

            const tip = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.032, tipLen), tipYellow);
            tip.position.set(0, 0.028, -(radius - tipLen * 0.5));
            bGrp.add(tip);
        }
        return grp;
    }

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const BASE_AIR_Y = 0.97;
    const airframe = new THREE.Group();
    airframe.position.set(0, BASE_AIR_Y, 0);
    airframe.scale.setScalar(0.84);
    hull.add(airframe);

    // --- 1. Bent "Flying Banana" Fuselage (3 connected riveted sections) ---

    // Center level troop cabin (z = -0.95 .. +0.40)
    const centerGrp = new THREE.Group();
    centerGrp.position.set(0, -0.10, -0.24);
    airframe.add(centerGrp);

    const centerBody = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.90, 1.44), oliveMain);
    centerGrp.add(centerBody);

    // Rounded dorsal crown along main cabin (flattened cylinder arch)
    const centerRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.44, 14, 1, false, 0, Math.PI), oliveLight);
    centerRoof.rotation.z = Math.PI / 2;
    centerRoof.rotation.y = Math.PI / 2;
    centerRoof.scale.set(0.42, 1.0, 1.0);
    centerRoof.position.set(0, 0.44, 0);
    centerGrp.add(centerRoof);

    // Rounded dark-olive belly pan
    const centerBelly = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.14, 1.40), oliveDark);
    centerBelly.position.set(0, -0.49, 0);
    centerGrp.add(centerBelly);

    // Subtle riveted belly reinforcement strips & structural seam bands
    for (const sz of [-0.66, 0.66]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.94, 0.08), oliveDark);
        ring.position.set(0, 0.0, sz);
        centerGrp.add(ring);
    }

    // Round cabin portholes on port side (-X): 3 windows
    for (const pz of [-0.46, -0.02, 0.42]) {
        addRoundPorthole(centerGrp, -0.58, 0.12, pz, -1);
    }

    // Starboard side (+X): 1 forward porthole + sliding cargo door bay with slid-back door
    addRoundPorthole(centerGrp, 0.58, 0.12, -0.46, 1);

    // Dark recessed sliding doorway interior on starboard flank
    const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 0.58), interiorDark);
    doorRecess.position.set(0.545, -0.03, 0.04);
    centerGrp.add(doorRecess);

    // Interior troop bench glimpse inside doorway
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.52), seatOlive);
    bench.position.set(0.48, -0.20, 0.04);
    centerGrp.add(bench);

    // Door frame trim + upper/lower sliding door rails
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.96), darkSteel);
    topRail.position.set(0.60, 0.36, 0.24);
    centerGrp.add(topRail);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.05, 0.96), darkSteel);
    botRail.position.set(0.60, -0.40, 0.24);
    centerGrp.add(botRail);

    // Small boarding footstep beneath open doorway
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.46), darkSteel);
    step.position.set(0.66, -0.46, 0.04);
    centerGrp.add(step);

    // Sliding cargo door panel shifted partly aft (+Z) over side rail
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.70, 0.46), oliveLight);
    doorPanel.position.set(0.615, -0.02, 0.45);
    centerGrp.add(doorPanel);
    addRoundPorthole(centerGrp, 0.64, 0.14, 0.45, 1);

    // Rescue winch/hoist stub arm mounted just above the open sliding door
    makeTube(centerGrp, [0.54, 0.42, 0.02], [0.80, 0.46, 0.02], 0.032, alloySteel);
    const hoistDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 10), darkSteel);
    hoistDrum.rotation.x = Math.PI / 2;
    hoistDrum.position.set(0.78, 0.44, 0.02);
    centerGrp.add(hoistDrum);

    // Thin UN blue flank trim bands on main cabin flanks (strictly NO red cross!)
    for (const side of [-1, 1]) {
        const midBand = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.40), unBlue);
        midBand.position.set(side * 0.59, -0.18, -0.46);
        markTeam(midBand);
        centerGrp.add(midBand);
    }

    // --- 2. Forward Upward-Bent Nose & Glazed Cockpit (z = -0.95 .. -2.30) ---
    // Positive rotation.x tilts -Z forward UP toward +Y!
    const fwdGrp = new THREE.Group();
    fwdGrp.position.set(0, -0.04, -0.96);
    fwdGrp.rotation.x = 0.15;
    airframe.add(fwdGrp);

    const fwdBody = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.86, 0.84), oliveMain);
    fwdBody.position.set(0, 0.02, -0.34);
    fwdGrp.add(fwdBody);

    const fwdRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.84, 14, 1, false, 0, Math.PI), oliveLight);
    fwdRoof.rotation.z = Math.PI / 2;
    fwdRoof.rotation.y = Math.PI / 2;
    fwdRoof.scale.set(0.42, 1.0, 1.0);
    fwdRoof.position.set(0, 0.44, -0.34);
    fwdGrp.add(fwdRoof);

    // Forward nose chin bowl under cockpit glass
    const noseChin = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 10, 0, Math.PI * 2, Math.PI * 0.50, Math.PI * 0.50), oliveMain);
    noseChin.scale.set(0.98, 0.72, 1.24);
    noseChin.position.set(0, 0.0, -0.68);
    fwdGrp.add(noseChin);

    // Visible pilot & co-pilot seats/helmets inside glazed greenhouse
    for (const px of [-0.24, 0.24]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.10), seatOlive);
        seat.position.set(px, 0.12, -0.62);
        fwdGrp.add(seat);
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), helmetMat);
        helmet.position.set(px, 0.34, -0.74);
        fwdGrp.add(helmet);
    }

    // Glazed rounded cockpit greenhouse
    const cockpitGlass = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), cabinGlass);
    cockpitGlass.scale.set(0.98, 0.90, 1.26);
    cockpitGlass.position.set(0, 0.02, -0.68);
    fwdGrp.add(cockpitGlass);

    // Crisp steel cockpit frame ribs
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.028, 6, 20), darkSteel);
    noseRing.rotation.x = Math.PI / 2;
    noseRing.scale.set(0.98, 1.26, 1.0);
    noseRing.position.set(0, 0.03, -0.68);
    fwdGrp.add(noseRing);

    const centerRib = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.026, 6, 18, Math.PI * 0.58), darkSteel);
    centerRib.rotation.y = Math.PI / 2;
    centerRib.scale.set(1.26, 0.90, 1.0);
    centerRib.position.set(0, 0.02, -0.68);
    fwdGrp.add(centerRib);

    for (const side of [-1, 1]) {
        const sideRib = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 6, 16, Math.PI * 0.56), darkSteel);
        sideRib.rotation.y = Math.PI / 2 + side * 0.45;
        sideRib.scale.set(1.20, 0.89, 1.0);
        sideRib.position.set(side * 0.04, 0.02, -0.68);
        fwdGrp.add(sideRib);
    }

    // Nose landing light bezel tucked into the chin
    const lightBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.09, 10), darkSteel);
    lightBezel.rotation.x = Math.PI / 2;
    lightBezel.position.set(0, -0.18, -1.32);
    fwdGrp.add(lightBezel);
    const lightLens = new THREE.Mesh(new THREE.CircleGeometry(0.064, 10), noseLightLensMat);
    lightLens.rotation.y = Math.PI;
    lightLens.position.set(0, -0.18, -1.37);
    fwdGrp.add(lightLens);

    // Pitot tube sticking gently out from upper nose brow
    makeTube(fwdGrp, [0, 0.48, -0.64], [0, 0.48, -0.96], 0.018, alloySteel);

    // Front stubby rotor pylon housing right over the cockpit roof
    const frontPylon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.72, 12), oliveMain);
    frontPylon.scale.set(0.95, 1.0, 1.24);
    frontPylon.position.set(0, 0.72, -0.58);
    fwdGrp.add(frontPylon);

    for (const side of [-1, 1]) {
        const fPylonBand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.48), unBlue);
        fPylonBand.position.set(side * 0.34, 0.76, -0.58);
        markTeam(fPylonBand);
        fwdGrp.add(fPylonBand);
    }

    // Front rotor shaft emerging vertically in airframe space at (0, 1.44, -1.58)
    const fMast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.09, 0.36, 10), alloySteel);
    fMast.position.set(0, 1.18, -1.54);
    airframe.add(fMast);

    // --- 3. Upturned Rear Engine Bay & Tall Tail Rotor Pylon (z = +0.40 .. +2.25) ---
    // Negative rotation.x tilts +Z rear UP toward +Y — iconic banana bend!
    const aftGrp = new THREE.Group();
    aftGrp.position.set(0, -0.04, 0.42);
    aftGrp.rotation.x = -0.34;
    airframe.add(aftGrp);

    const aftBody = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 1.56), oliveMain);
    aftBody.position.set(0, 0.02, 0.76);
    aftGrp.add(aftBody);

    const aftRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, 1.56, 14, 1, false, 0, Math.PI), oliveLight);
    aftRoof.rotation.z = Math.PI / 2;
    aftRoof.rotation.y = Math.PI / 2;
    aftRoof.scale.set(0.42, 1.0, 1.0);
    aftRoof.position.set(0, 0.44, 0.76);
    aftGrp.add(aftRoof);

    // Tapered rear engine cowling cone closing off the upturned tail
    const aftCap = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.54, 0.56, 12), oliveDark);
    aftCap.rotation.x = Math.PI / 2;
    aftCap.position.set(0, 0.06, 1.72);
    aftGrp.add(aftCap);

    // Recessed louvered engine cooling grilles & warm exhaust stacks on rear flanks
    for (const side of [-1, 1]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.58), darkSteel);
        grille.position.set(side * 0.53, 0.08, 0.54);
        aftGrp.add(grille);
        for (const ly of [-0.12, 0.0, 0.12]) {
            const louver = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.52), alloySteel);
            louver.position.set(side * 0.53, 0.08 + ly, 0.54);
            aftGrp.add(louver);
        }
        // Exhaust pipe stub
        const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.28, 8), exhaustSteel);
        exPipe.rotation.z = Math.PI / 2;
        exPipe.position.set(side * 0.58, -0.22, 0.74);
        aftGrp.add(exPipe);
    }

    // Narrow hollow UN blue tail identification stripes wrapping rear boom flanks & top
    for (const side of [-1, 1]) {
        const tailSide = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.72, 0.16), unBlue);
        tailSide.position.set(side * 0.54, 0.04, 1.08);
        markTeam(tailSide);
        aftGrp.add(tailSide);
    }
    const tailTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.045, 0.16), unBlue);
    tailTop.position.set(0, 0.56, 1.08);
    markTeam(tailTop);
    aftGrp.add(tailTop);

    // Tall rear rotor pylon rising steeply off the upturned tail
    const rearPylon = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.76), oliveMain);
    rearPylon.position.set(0, 0.80, 1.44);
    rearPylon.rotation.x = 0.22;
    aftGrp.add(rearPylon);

    const rearPylonLead = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.84, 10), oliveLight);
    rearPylonLead.position.set(0, 0.80, 1.08);
    rearPylonLead.rotation.x = 0.22;
    aftGrp.add(rearPylonLead);

    const rearPylonCap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.10, 0.72), oliveDark);
    rearPylonCap.position.set(0, 1.22, 1.52);
    rearPylonCap.rotation.x = 0.22;
    aftGrp.add(rearPylonCap);

    // Small brass maintenance latch plates along rear pylon flank
    for (const side of [-1, 1]) {
        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.12), brass);
        latch.position.set(side * 0.29, 0.64, 1.40);
        aftGrp.add(latch);
    }

    // Horizontal stabilizer + twin vertical endplate fins (classic H-21 tail)
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.075, 0.48), oliveMain);
    hStab.position.set(0, 0.08, 1.54);
    hStab.rotation.x = 0.34; // level relative to horizon
    aftGrp.add(hStab);

    for (const side of [-1, 1]) {
        const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.78, 0.48), oliveLight);
        vFin.position.set(side * 1.08, 0.24, 1.60);
        vFin.rotation.x = 0.34;
        aftGrp.add(vFin);

        const finBand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.20, 0.40), unBlue);
        finBand.position.set(side * 1.08, 0.50, 1.66);
        finBand.rotation.x = 0.34;
        markTeam(finBand);
        aftGrp.add(finBand);

        // Navigation lights on outer fin tips (port red, starboard green)
        const navBulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 8, 6),
            side < 0 ? navRedMat : navGreenMat
        );
        navBulb.position.set(side * 1.13, 0.08, 1.44);
        aftGrp.add(navBulb);
    }

    // Dorsal driveshaft fairing spine bridging center cabin roof to both rotor pylons
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.98), oliveDark);
    spine.position.set(0, 0.62, -0.32);
    airframe.add(spine);

    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.62, 6), darkSteel);
    aerial.position.set(0.18, 0.96, -0.34);
    aerial.rotation.x = -0.18;
    airframe.add(aerial);

    // Rear rotor shaft rising vertically at (0, 1.56, 1.88) in airframe coordinates
    const rMast = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.092, 0.42, 10), alloySteel);
    rMast.position.set(0, 1.38, 1.82);
    airframe.add(rMast);

    // --- 4. Twin Counter-Rotating 3-Blade Tandem Rotors ---
    // Radius 1.62m keeps total span comfortably inside 176x176 (8.38m view width) at all 16 facings
    const frontRotor = buildThreeBladeRotor(1.62, brass);
    frontRotor.position.set(0, 1.38, -1.54);
    airframe.add(frontRotor);

    const rearRotor = buildThreeBladeRotor(1.62, brass);
    rearRotor.position.set(0, 1.60, 1.82);
    airframe.add(rearRotor);

    // --- 5. Fixed Tricycle Wheeled Landing Gear ---
    // Twin nose wheel assembly beneath forward fuselage
    makeTube(airframe, [0, -0.50, -1.42], [0, -0.98, -1.56], 0.048, alloySteel, 8);
    makeTube(airframe, [0, -0.54, -1.00], [0, -0.88, -1.50], 0.032, darkSteel);
    const noseAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.34, 8), darkSteel);
    noseAxle.rotation.z = Math.PI / 2;
    noseAxle.position.set(0, -0.98, -1.56);
    airframe.add(noseAxle);
    for (const nx of [-0.14, 0.14]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.11, 12), tireRubber);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(nx, -0.98, -1.56);
        airframe.add(tire);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.125, 10), oliveLight);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(nx, -0.98, -1.56);
        airframe.add(hub);
    }

    // Wide braced main wheeled gear legs projecting out from mid-rear fuselage
    for (const side of [-1, 1]) {
        const gx = side * 0.98;
        const gy = -0.92;
        const gz = 0.38;
        makeTube(airframe, [side * 0.54, -0.22, 0.36], [gx, gy, gz], 0.048, alloySteel, 8);
        makeTube(airframe, [side * 0.50, -0.50, 0.36], [gx, gy, gz], 0.038, darkSteel, 8);
        makeTube(airframe, [side * 0.50, -0.46, -0.14], [gx, gy + 0.04, gz], 0.030, darkSteel, 8);

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 14), tireRubber);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(gx + side * 0.06, gy, gz);
        airframe.add(tire);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.175, 10), oliveLight);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(gx + side * 0.06, gy, gz);
        airframe.add(hub);
    }

    // Empty fx layer so unarmed transport helicopter emits zero muzzle flashes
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
                const step = colIdx * ((2 * Math.PI) / 9);
                // Counter-rotating tandem rotors phased 60° apart to intermesh cleanly
                frontRotor.rotation.y = 0.25 + step;
                rearRotor.rotation.y = 0.25 + Math.PI / 3 - step;
                if (colIdx === 5 || colIdx === 6) {
                    airframe.position.y = BASE_AIR_Y + (colIdx === 6 ? 0.06 : 0.0);
                    airframe.rotation.x = 0.0;
                } else if (colIdx === 7 || colIdx === 8) {
                    airframe.position.y = BASE_AIR_Y + (colIdx === 8 ? 0.04 : 0.01);
                    airframe.rotation.x = -0.06;
                } else {
                    airframe.position.y = BASE_AIR_Y;
                    airframe.rotation.x = 0.0;
                }
            }
        }
    };
}
