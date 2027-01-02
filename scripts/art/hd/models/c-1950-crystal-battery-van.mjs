/**
 * Faction C 1950s GEC Crystal Battery Van (GC-V32, sprite id `c-1950-crystal-battery-van`, like `apc`).
 * Period look (story panel 1.5; early-1950s electric delivery vans and telephone battery lorries):
 * rounded alpine slate-ivory (`#DED8C8`) closed delivery van on 4 spinning commercial rubber tires
 * (single front steer wheels, wide dual rear dually wheels — follows story panel 1.5, no legs/tracks),
 * slate lower body trim (`#4D565E`), stainless slatted radiator grille (`#C8D2D8`), split optical
 * blue-grey windscreen (`#6B93AB`), and raised roof monitor box with horizontal cooling slats.
 * Rear split doors swung partially open and a recessed starboard inspection hatch reveal steel
 * racks of cylindrical glass battery jars glowing faint GT09 Cherenkovite blue (`#0E94F5` / `#1CA8FF`,
 * never green), beside brass-rimmed volt/amp dials. Coiled black rubber power cable hangs on a
 * port-side steel hook. NO bare copper (Tier 2), NO Tesla coils/arcs/lightning.
 * Targeted hollow `#EDE9DD` `markTeam` trim strips along roof drip-rails, nose badge, and waist line.
 * Unarmed support vehicle: `layers: { hull, fx }`, `markers: { muzzles: [] }`.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2321, seamCount: 3, rivetDensity: 0.36, wear: 0.34 });
    const ivoryTrim = materials.createArmorMaterial("#EDE9DD", { seed: 2322, seamCount: 1, rivetDensity: 0.12, wear: 0.22 });
    const slateTrim = materials.createArmorMaterial("#4D565E", { seed: 2323, seamCount: 2, rivetDensity: 0.42, wear: 0.44 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2324, roughness: 0.50, metalness: 0.74 });
    const interiorDark = materials.createArmorMaterial("#1A2026", { seed: 2325, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2326, roughness: 0.28, metalness: 0.84 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2327, roughness: 0.34, metalness: 0.78 });
    const dialFace = materials.createArmorMaterial("#EDE8D8", { seed: 2328, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const cableRubber = materials.createArmorMaterial("#1C1F24", { seed: 2329, seamCount: 0, rivetDensity: 0, wear: 0.32 });
    const glassMat = materials.createGlassMaterial("#6B93AB");
    const headlampMat = materials.createEmissiveMaterial("#FFF3C8", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.05);
    const jarGlowIdle = materials.createEmissiveMaterial("#0E94F5", 1.25);
    const jarGlowActive = materials.createEmissiveMaterial("#1CA8FF", 2.05);
    const vapourMat = new THREE.MeshStandardMaterial({
        color: "#CFE8F8",
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.58
    });

    const treadMatA = materials.createTreadMaterial(0.0, "#212529");
    const treadMatB = materials.createTreadMaterial(0.5, "#212529");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // ==============================================
    // 1. CHASSIS & 4 COMMERCIAL WHEELS (single front, dual rear)
    // ==============================================
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.20, 3.86), darkSteel);
    frame.position.set(0, 0.42, 0.02);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];

    function addCommercialWheel(x, y, z, radius, width, isDual) {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        hull.add(wg);
        wheelGroups.push(wg);

        if (isDual) {
            for (const dx of [-0.145, 0.145]) {
                const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), treadMatA);
                tire.rotation.z = Math.PI / 2;
                tire.position.x = dx;
                wg.add(tire);
                treadMeshes.push(tire);
            }
            const innerRim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width * 2 + 0.10, 12), slateTrim);
            innerRim.rotation.z = Math.PI / 2;
            wg.add(innerRim);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.26, radius * 0.26, width * 2 + 0.14, 10), stainless);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width * 2 + 0.125, 0.045, 0.06), darkSteel);
            lug.position.set(0, radius * 0.40, 0);
            wg.add(lug);
        } else {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width + 0.02, 12), slateTrim);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.30, width + 0.045, 10), stainless);
            cap.rotation.z = Math.PI / 2;
            wg.add(cap);
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.032, 0.042, 0.055), darkSteel);
            lug.position.set(0, radius * 0.38, 0);
            wg.add(lug);
        }
    }

    // Front axle (single commercial steer wheels)
    const fAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.82, 8), darkSteel);
    fAxle.rotation.z = Math.PI / 2;
    fAxle.position.set(0, 0.39, -1.26);
    hull.add(fAxle);
    for (const side of [-1, 1]) {
        addCommercialWheel(side * 0.86, 0.39, -1.26, 0.39, 0.25, false);
    }

    // Rear axle (heavy dual rear dually wheels, matching panel 1.5)
    const rAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.94, 8), darkSteel);
    rAxle.rotation.z = Math.PI / 2;
    rAxle.position.set(0, 0.41, 1.08);
    hull.add(rAxle);
    for (const side of [-1, 1]) {
        addCommercialWheel(side * 0.84, 0.41, 1.08, 0.41, 0.21, true);
    }

    // ==============================================
    // 2. SHORT ROUNDED 1950s NOSE & CAB (-Z North)
    // ==============================================
    const noseLower = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.64, 0.82), ivoryMain);
    noseLower.position.set(0, 0.88, -1.62);
    hull.add(noseLower);

    // Remember: rotation.z = PI/2, rotation.y = PI/2 maps local X -> world +Y
    const noseTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.69, 0.72, 0.82, 12, 1, false, 0, Math.PI),
        ivoryMain
    );
    noseTop.rotation.z = Math.PI / 2;
    noseTop.rotation.y = Math.PI / 2;
    noseTop.scale.set(0.24, 1.0, 1.0);
    noseTop.position.set(0, 1.20, -1.62);
    hull.add(noseTop);

    // Slatted vertical stainless radiator grille
    const radFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.50, 0.10), darkSteel);
    radFrame.position.set(0, 0.88, -2.04);
    hull.add(radFrame);
    for (let i = -3; i <= 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.44, 0.115), stainless);
        slat.position.set(i * 0.125, 0.88, -2.045);
        hull.add(slat);
    }

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 0.16), slateTrim);
    frontBumper.position.set(0, 0.54, -2.08);
    hull.add(frontBumper);

    const noseBadge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.065), ivoryTrim);
    noseBadge.position.set(0, 1.24, -1.98);
    markTeam(noseBadge);
    hull.add(noseBadge);

    // Front rounded mudguards, headlamps & cab step boards
    for (const side of [-1, 1]) {
        const fArch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.96), slateTrim);
        fArch.position.set(side * 0.86, 0.84, -1.26);
        hull.add(fArch);
        const fLip = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.24), slateTrim);
        fLip.position.set(side * 0.86, 0.72, -1.78);
        fLip.rotation.x = 0.58;
        hull.add(fLip);

        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.10, 12), stainless);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.64, 0.90, -1.98);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.115, 12), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.64, 0.90, -1.99);
        hull.add(lamp);

        const step = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.72), darkSteel);
        step.position.set(side * 0.90, 0.50, -0.78);
        hull.add(step);
    }

    // Upright rounded cab (z: -1.22 .. -0.44)
    const cabMain = new THREE.Mesh(new THREE.BoxGeometry(1.80, 1.38, 0.80), ivoryMain);
    cabMain.position.set(0, 1.30, -0.84);
    hull.add(cabMain);
    const cabCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.90, 0.90, 0.78, 14, 1, false, 0, Math.PI),
        ivoryMain
    );
    cabCrown.rotation.z = Math.PI / 2;
    cabCrown.rotation.y = Math.PI / 2;
    cabCrown.scale.set(0.18, 1.0, 1.0);
    cabCrown.position.set(0, 1.98, -0.84);
    hull.add(cabCrown);

    // Split flat two-pane optical windscreen + brow visor
    for (const wx of [-0.39, 0.39]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.08), glassMat);
        pane.position.set(wx, 1.62, -1.25);
        hull.add(pane);
    }
    const centerBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.09), slateTrim);
    centerBar.position.set(0, 1.62, -1.26);
    hull.add(centerBar);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.065, 0.18), slateTrim);
    visor.position.set(0, 1.88, -1.32);
    visor.rotation.x = 0.24;
    hull.add(visor);

    for (const side of [-1, 1]) {
        const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.40, 0.56), glassMat);
        cabWin.position.set(side * 0.90, 1.62, -0.84);
        hull.add(cabWin);
        const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.13), stainless);
        doorHandle.position.set(side * 0.93, 1.18, -0.60);
        hull.add(doorHandle);
        const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), darkSteel);
        mirrorArm.position.set(side * 0.98, 1.56, -1.14);
        hull.add(mirrorArm);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.10), stainless);
        mirror.position.set(side * 1.08, 1.56, -1.14);
        hull.add(mirror);
    }

    // ==============================================
    // 3. CLOSED VAN CARGO BOX WITH OPEN BATTERY BAY & ROOF COOLING MONITOR
    // ==============================================
    // Hollow shell built around rear-open (+Z) & starboard-window (+X) recessed dark bay
    const bayBack = new THREE.Mesh(new THREE.BoxGeometry(1.90, 1.44, 0.14), ivoryMain);
    bayBack.position.set(0, 1.32, -0.38);
    hull.add(bayBack);
    const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 2.38), slateTrim);
    bayFloor.position.set(0, 0.64, 0.74);
    hull.add(bayFloor);
    const bayRoof = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 2.38), ivoryMain);
    bayRoof.position.set(0, 1.97, 0.74);
    hull.add(bayRoof);
    const bayLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.34, 2.36), ivoryMain);
    bayLeft.position.set(-0.90, 1.30, 0.74);
    hull.add(bayLeft);

    // Starboard wall framed around open inspection hatch (z: 0.14..1.34, y: 1.00..1.72)
    const rFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.34, 0.58), ivoryMain);
    rFront.position.set(0.90, 1.30, -0.15);
    hull.add(rFront);
    const rRear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.34, 0.58), ivoryMain);
    rRear.position.set(0.90, 1.30, 1.63);
    hull.add(rRear);
    const rLower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 1.24), ivoryMain);
    rLower.position.set(0.90, 0.84, 0.74);
    hull.add(rLower);
    const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 1.24), ivoryMain);
    rUpper.position.set(0.90, 1.82, 0.74);
    hull.add(rUpper);

    // Hinged starboard inspection shutter tilted upward so glowing battery jars are visible
    const hatchShutter = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.70, 1.22), slateTrim);
    hatchShutter.position.set(1.18, 1.90, 0.74);
    hatchShutter.rotation.z = 1.02;
    hull.add(hatchShutter);

    // Dark recessed interior back/floor lining inside bay
    const innerPad = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.18, 0.08), interiorDark);
    innerPad.position.set(0, 1.30, -0.28);
    hull.add(innerPad);
    const innerDeck = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.06, 2.22), interiorDark);
    innerDeck.position.set(0, 0.72, 0.78);
    hull.add(innerDeck);

    // Gently arched van roof crown + raised central roof cooling-slat monitor box
    const roofCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.96, 0.96, 2.38, 14, 1, false, 0, Math.PI),
        ivoryMain
    );
    roofCrown.rotation.z = Math.PI / 2;
    roofCrown.rotation.y = Math.PI / 2;
    roofCrown.scale.set(0.18, 1.0, 1.0);
    roofCrown.position.set(0, 2.02, 0.74);
    hull.add(roofCrown);

    const monitorBase = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.20, 1.76), slateTrim);
    monitorBase.position.set(0, 2.22, 0.72);
    hull.add(monitorBase);
    const monitorCap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 1.84), ivoryMain);
    monitorCap.position.set(0, 2.34, 0.72);
    hull.add(monitorCap);
    for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 1.62), darkSteel);
            slat.position.set(side * 0.52, 2.18 + k * 0.075, 0.72);
            hull.add(slat);
        }
    }
    for (const ez of [-0.16, 1.60]) {
        const endSlat = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.09, 0.045), darkSteel);
        endSlat.position.set(0, 2.22, ez);
        hull.add(endSlat);
    }

    // Lower slate skirt trim, rear wheel arches & targeted hollow `#EDE9DD` markTeam strips
    for (const side of [-1, 1]) {
        const rArch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 1.04), slateTrim);
        rArch.position.set(side * 0.96, 0.88, 1.08);
        hull.add(rArch);

        // Lower slate rocker strip along body flanks
        const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 2.36), slateTrim);
        lowerBand.position.set(side * 0.96, 0.70, 0.74);
        hull.add(lowerBand);

        // Hollow roof-edge drip-rail team trim
        const railTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 2.94), ivoryTrim);
        railTeam.position.set(side * 0.945, 1.98, 0.44);
        markTeam(railTeam);
        hull.add(railTeam);
    }
    // Hollow waist team strip (solid left flank, split around hatch on right flank)
    const waistLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.095, 2.92), ivoryTrim);
    waistLeft.position.set(-0.96, 1.18, 0.42);
    markTeam(waistLeft);
    hull.add(waistLeft);
    const waistRightCab = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.095, 0.80), ivoryTrim);
    waistRightCab.position.set(0.94, 1.18, -0.82);
    markTeam(waistRightCab);
    hull.add(waistRightCab);
    const waistRightRear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.095, 0.56), ivoryTrim);
    waistRightRear.position.set(0.96, 1.18, 1.63);
    markTeam(waistRightRear);
    hull.add(waistRightRear);

    // ==============================================
    // 4. STEEL RACKS OF GLASS BATTERY JARS (GT09 blue glow, NO bare copper)
    // ==============================================
    // Lower & upper steel shelf frames inside bay
    for (const sy of [0.80, 1.32]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.045, 1.72), stainless);
        shelf.position.set(0, sy, 0.88);
        hull.add(shelf);
    }
    for (const rx of [-0.66, 0.66]) {
        for (const rz of [0.16, 1.62]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.12, 0.05), darkSteel);
            post.position.set(rx, 1.32, rz);
            hull.add(post);
        }
    }

    // Two rows of cylindrical glass battery jars with stainless caps & faint GT09 blue glow
    for (const sy of [0.82, 1.34]) {
        for (const jx of [-0.46, 0.0, 0.46]) {
            for (const jz of [0.46, 1.00, 1.46]) {
                const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.36, 10), jarGlowIdle);
                jar.position.set(jx, sy + 0.19, jz);
                hull.add(jar);

                const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.055, 10), darkSteel);
                cap.position.set(jx, sy + 0.38, jz);
                hull.add(cap);

                const term = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 6), stainless);
                term.position.set(jx, sy + 0.42, jz);
                hull.add(term);
            }
        }
    }

    // Small brass-rimmed analog volt/amp gauges inside starboard hatch sill
    for (const dz of [0.42, 0.62]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), brass);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(0.955, 0.90, dz);
        hull.add(rim);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 10), dialFace);
        face.rotation.z = Math.PI / 2;
        face.position.set(0.955, 0.90, dz);
        hull.add(face);
    }

    // ==============================================
    // 5. PORT-SIDE COILED POWER CABLE ON STEEL HOOK
    // ==============================================
    const hookBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.12), darkSteel);
    hookBar.position.set(-1.00, 1.66, 0.72);
    hull.add(hookBar);
    const hookTip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.08), stainless);
    hookTip.position.set(-1.07, 1.70, 0.72);
    hull.add(hookTip);
    for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.28 - i * 0.03, 0.036, 7, 16), cableRubber);
        coil.rotation.y = Math.PI / 2;
        coil.position.set(-1.02 - i * 0.032, 1.40, 0.72);
        hull.add(coil);
    }
    const brassPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.28), brass);
    brassPlaque.position.set(-0.96, 1.42, 1.44);
    hull.add(brassPlaque);

    // ==============================================
    // 6. SPLIT REAR DOORS SWUNG OPEN (+Z South), SOCKET & TAIL LAMPS
    // ==============================================
    for (const side of [-1, 1]) {
        const doorPivot = new THREE.Group();
        doorPivot.position.set(side * 0.90, 1.30, 1.92);
        doorPivot.rotation.y = side * 1.18;
        hull.add(doorPivot);

        const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.28, 0.065), ivoryMain);
        doorPanel.position.set(-side * 0.38, 0, 0.03);
        doorPivot.add(doorPanel);

        const doorWin = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.08), glassMat);
        doorWin.position.set(-side * 0.38, 0.28, 0.03);
        doorPivot.add(doorWin);

        const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), slateTrim);
        doorTrim.position.set(-side * 0.38, -0.44, 0.03);
        doorPivot.add(doorTrim);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), stainless);
        handle.position.set(-side * 0.66, -0.06, 0.06);
        doorPivot.add(handle);

        // Round red tail lamps on rear bumper pillars
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10), taillightMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(side * 0.72, 0.66, 1.96);
        hull.add(tail);
    }

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.16), slateTrim);
    rearBumper.position.set(0, 0.52, 2.00);
    hull.add(rearBumper);

    // Heavy rear feeder cable socket + short drooping rubber tail
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 10), darkSteel);
    socket.rotation.x = Math.PI / 2;
    socket.position.set(-0.34, 0.68, 1.98);
    hull.add(socket);
    const tailCable = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 6, 12, Math.PI), cableRubber);
    tailCable.rotation.y = Math.PI / 2;
    tailCable.rotation.z = Math.PI * 0.9;
    tailCable.position.set(-0.34, 0.64, 2.12);
    hull.add(tailCable);

    // ==============================================
    // FX LAYER (unarmed support unit: soft GT09 blue pulse + roof cooling vapour on col 1)
    // ==============================================
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    const pulseCore = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.88, 1.24), jarGlowActive);
    pulseCore.position.set(0.06, 1.28, 1.00);
    fx.add(pulseCore);

    const vapourA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), vapourMat);
    vapourA.position.set(0.18, 2.48, 0.78);
    fx.add(vapourA);
    const vapourB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), vapourMat);
    vapourB.position.set(-0.14, 2.58, 0.92);
    fx.add(vapourB);

    return {
        root,
        layers: { hull, fx },
        markers: {
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "fx") {
                const active = colIdx === 1;
                pulseCore.visible = active;
                vapourA.visible = active;
                vapourB.visible = active;
            }
        }
    };
}
