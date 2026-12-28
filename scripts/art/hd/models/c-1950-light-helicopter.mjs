/**
 * Faction C 1950s GEC Light Mountain Helicopter (GC-V26, sprite id `c-1950-light-helicopter`, like `air`).
 * Real-world inspiration: Hiller 360 (first Swiss helicopter rescue, Davos, December 1952)
 * and Sud-Ouest Alouette II (1955).
 * - Round glazed blown-acrylic bubble cabin with dark-steel framing ribs, slate-ivory
 *   enamel lower tub, and visible crew helmets.
 * - Exposed small bare alloy engine & gearbox behind a slate-ivory firewall bulkhead with
 *   brass gauge dials, intake drums, curved exhaust stack, and swashplate pushrods.
 * - Open lattice tail boom made of four converging brushed-aluminium longeron tubes with
 *   Warren-truss cross-bracing, central driveshaft, team-marked horizontal tailplane
 *   endplates & vertical rudder tab, tail-skid guard loop, and starboard 2-blade tail rotor.
 * - Tubular aluminium landing skids carrying twin covered alpine mountain rescue stretcher
 *   pods (canvas bed, wool blanket, leather straps, weather hood, team band — NO red cross).
 * - Three-bladed main rotor with safety-amber tips, Hiller-style stabilizer paddles, and
 *   subtle low-opacity blur disc (<= 0.30 so postprocess never outlines it).
 * - Unarmed: empty `fx` group and `muzzles: []` so no weapon flashes render.
 * - No bare copper (reserved for Tiers 3-4), no Tesla coils, no screens, no domes.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#EAE5D8", { seed: 2601, seamCount: 2, rivetDensity: 0.45, wear: 0.24 });
    const ivoryLight = materials.createArmorMaterial("#F4F2EA", { seed: 2602, seamCount: 2, rivetDensity: 0.35, wear: 0.18 });
    const granite = materials.createArmorMaterial("#727B82", { seed: 2603, seamCount: 2, rivetDensity: 0.40, wear: 0.32 });
    const alloyTube = materials.createMetalMaterial("#DCE4EA", { seed: 2604, roughness: 0.30, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial("#3F4750", { seed: 2605, roughness: 0.46, metalness: 0.68 });
    const bladeMetal = materials.createMetalMaterial("#4E5762", { seed: 2606, roughness: 0.38, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#C8A860", { seed: 2607, roughness: 0.28, metalness: 0.80 });
    const teamAccent = materials.createArmorMaterial("#5D8AA8", { seed: 2608, seamCount: 1, rivetDensity: 0.12, wear: 0.20 });
    const tipAmber = materials.createArmorMaterial("#E6B22A", { seed: 2609, seamCount: 0, rivetDensity: 0, wear: 0.14 });
    const canvasBed = materials.createArmorMaterial("#DDD4BF", { seed: 2610, seamCount: 0, rivetDensity: 0, wear: 0.26 });
    const blanket = materials.createArmorMaterial("#7D9184", { seed: 2611, seamCount: 0, rivetDensity: 0, wear: 0.30 });
    const leather = materials.createArmorMaterial("#6A4B33", { seed: 2612, seamCount: 0, rivetDensity: 0, wear: 0.30 });
    const helmetMat = materials.createArmorMaterial("#DDD6C4", { seed: 2613, seamCount: 0, rivetDensity: 0, wear: 0.18 });
    const cabinGlass = materials.createGlassMaterial("#6B93AB");

    // Low-opacity rotor blur discs (<= 0.30 so postprocess-hd.py draws no outline ring).
    const propBlurMat = new THREE.MeshBasicMaterial({
        color: "#BCC6CE",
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

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const BASE_AIR_Y = 0.86;
    const airframe = new THREE.Group();
    airframe.position.set(0, BASE_AIR_Y, 0);
    hull.add(airframe);

    // --- 1. Round Glazed Bubble Cabin (Hiller 360 / Alouette II) ---
    const cabinZ = -1.04;
    const cabinY = 0.14;

    // Molded slate-ivory enamel lower chin & floor tub
    const floorTub = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 1.16), ivoryMain);
    floorTub.position.set(0, -0.18, cabinZ + 0.12);
    airframe.add(floorTub);

    const chinBowl = new THREE.Mesh(new THREE.SphereGeometry(0.64, 16, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), ivoryLight);
    chinBowl.scale.set(1.02, 0.66, 1.18);
    chinBowl.position.set(0, -0.02, cabinZ - 0.02);
    airframe.add(chinBowl);

    // Subtle nose landing-light bezel tucked under the enamel chin
    const noseLightBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.09, 10), darkSteel);
    noseLightBezel.rotation.x = Math.PI / 2;
    noseLightBezel.position.set(0, -0.26, cabinZ - 0.66);
    airframe.add(noseLightBezel);
    const noseLightLens = new THREE.Mesh(new THREE.CircleGeometry(0.068, 10), materials.createEmissiveMaterial("#FFF2C6", 1.15));
    noseLightLens.position.set(0, -0.26, cabinZ - 0.71);
    noseLightLens.rotation.y = Math.PI;
    airframe.add(noseLightLens);

    // Team-marked enamel cheek panels along the lower cabin flanks (added after base tub)
    for (const side of [-1, 1]) {
        const cheekStripe = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.18, 0.88), teamAccent);
        cheekStripe.position.set(side * 0.60, -0.15, cabinZ + 0.12);
        markTeam(cheekStripe);
        airframe.add(cheekStripe);
    }

    // Pilot & co-pilot silhouette figures inside rear bubble edge
    for (const px of [-0.26, 0.26]) {
        const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.40, 0.10), granite);
        seatBack.position.set(px, 0.12, cabinZ + 0.42);
        airframe.add(seatBack);
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.18), granite);
        torso.position.set(px, 0.08, cabinZ + 0.26);
        airframe.add(torso);
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), helmetMat);
        helmet.position.set(px, 0.34, cabinZ + 0.22);
        airframe.add(helmet);
    }

    // Blown round optical glass canopy bubble
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.67, 20, 14), cabinGlass);
    bubble.scale.set(1.03, 0.88, 1.18);
    bubble.position.set(0, cabinY, cabinZ - 0.02);
    airframe.add(bubble);

    // Crisp multi-frame steel canopy ribs so the round glass reads as 1950s glazed alloy
    const centerArch = new THREE.Mesh(new THREE.TorusGeometry(0.675, 0.028, 6, 22, Math.PI * 1.10), darkSteel);
    centerArch.rotation.y = Math.PI / 2;
    centerArch.rotation.z = -0.05;
    centerArch.scale.set(1.18, 0.89, 1.0);
    centerArch.position.set(0, cabinY, cabinZ - 0.02);
    airframe.add(centerArch);

    const eqBelt = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.026, 6, 24), darkSteel);
    eqBelt.rotation.x = Math.PI / 2;
    eqBelt.scale.set(1.035, 1.185, 1.0);
    eqBelt.position.set(0, cabinY - 0.12, cabinZ - 0.02);
    airframe.add(eqBelt);

    const upperBow = new THREE.Mesh(new THREE.TorusGeometry(0.675, 0.026, 6, 20, Math.PI), darkSteel);
    upperBow.scale.set(1.035, 0.89, 1.0);
    upperBow.position.set(0, cabinY, cabinZ + 0.12);
    airframe.add(upperBow);

    for (const side of [-1, 1]) {
        const sideBow = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.024, 6, 18, Math.PI * 0.92), darkSteel);
        sideBow.rotation.y = Math.PI / 2 + side * 0.42;
        sideBow.scale.set(1.16, 0.88, 1.0);
        sideBow.position.set(side * 0.04, cabinY, cabinZ - 0.02);
        airframe.add(sideBow);
    }

    // Small roof hatch cap & pitot probe
    const roofCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.08, 10), ivoryLight);
    roofCap.position.set(0, cabinY + 0.56, cabinZ + 0.28);
    airframe.add(roofCap);
    makeTube(airframe, [0, cabinY - 0.14, cabinZ - 0.78], [0, cabinY - 0.14, cabinZ - 1.04], 0.018, alloyTube);

    // --- 2. Firewall Bulkhead & Exposed Small Bare Engine Behind Cabin ---
    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.82, 0.18), ivoryMain);
    bulkhead.position.set(0, 0.10, -0.28);
    airframe.add(bulkhead);

    const bulkheadCap = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.18, 14, 1, false, 0, Math.PI), ivoryLight);
    bulkheadCap.rotation.x = Math.PI / 2;
    bulkheadCap.rotation.z = Math.PI / 2;
    bulkheadCap.scale.set(0.46, 1.0, 1.0);
    bulkheadCap.position.set(0, 0.50, -0.28);
    airframe.add(bulkheadCap);

    for (const side of [-1, 1]) {
        const bulkTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.20), teamAccent);
        bulkTeam.position.set(side * 0.58, 0.12, -0.28);
        markTeam(bulkTeam);
        airframe.add(bulkTeam);
    }

    // Open mechanical engine bed
    const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.84), granite);
    engineDeck.position.set(0, -0.22, 0.18);
    airframe.add(engineDeck);

    // Bare alloy piston/early-turbine engine core with cooling fins & brass fittings
    const engineBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.66, 12), alloyTube);
    engineBlock.rotation.x = Math.PI / 2;
    engineBlock.position.set(0, 0.12, 0.18);
    airframe.add(engineBlock);

    for (const rz of [-0.04, 0.08, 0.20, 0.32]) {
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.032, 12), darkSteel);
        fin.rotation.x = Math.PI / 2;
        fin.position.set(0, 0.12, rz);
        airframe.add(fin);
    }

    // Twin side-mounted polished aluminium fuel drums + brass pressure valves
    for (const side of [-1, 1]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.52, 10), ivoryLight);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(side * 0.36, 0.14, 0.22);
        airframe.add(drum);

        const strapA = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 10), darkSteel);
        strapA.rotation.x = Math.PI / 2;
        strapA.position.set(side * 0.36, 0.14, 0.08);
        airframe.add(strapA);
        const strapB = strapA.clone();
        strapB.position.z = 0.36;
        airframe.add(strapB);

        // Brass oil/pressure dial gauge
        const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8), brass);
        gauge.rotation.z = Math.PI / 2;
        gauge.position.set(side * 0.49, 0.20, 0.18);
        airframe.add(gauge);
    }

    // Curved steel exhaust collector stack on starboard side
    makeTube(airframe, [0.22, 0.04, 0.12], [0.44, -0.02, 0.48], 0.058, darkSteel, 8);
    makeTube(airframe, [0.44, -0.02, 0.48], [0.46, 0.06, 0.72], 0.052, darkSteel, 8);

    // Transmission gearbox housing & tall alloy rotor mast
    const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.46), granite);
    gearbox.position.set(0, 0.54, -0.08);
    airframe.add(gearbox);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.90, 10), alloyTube);
    mast.position.set(0, 1.02, -0.10);
    airframe.add(mast);

    const swashplate = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 12), brass);
    swashplate.position.set(0, 0.96, -0.10);
    airframe.add(swashplate);

    for (let i = 0; i < 3; i++) {
        const ang = (i * 2 * Math.PI) / 3;
        const rx = Math.sin(ang) * 0.15;
        const rz = -0.10 + Math.cos(ang) * 0.15;
        makeTube(airframe, [rx, 0.74, rz], [rx, 1.30, rz], 0.018, alloyTube);
    }

    // Rear deck cross-truss engine mount struts
    for (const side of [-1, 1]) {
        makeTube(airframe, [side * 0.40, 0.34, 0.48], [side * 0.22, 0.62, -0.04], 0.036, alloyTube);
        makeTube(airframe, [side * 0.34, -0.18, 0.48], [side * 0.42, -0.22, -0.20], 0.036, alloyTube);
    }

    // --- 3. Open Lattice Tail Boom of Thin Alloy Tubes ---
    const bays = [
        { z: 0.48, hw: 0.40, yt: 0.36, yb: -0.18 },
        { z: 0.98, hw: 0.31, yt: 0.30, yb: -0.12 },
        { z: 1.48, hw: 0.22, yt: 0.24, yb: -0.07 },
        { z: 1.98, hw: 0.15, yt: 0.19, yb: -0.03 },
        { z: 2.44, hw: 0.10, yt: 0.15, yb: 0.00 }
    ];
    const cornerPts = (b) => [
        [-b.hw, b.yt, b.z], // 0 top-left
        [b.hw, b.yt, b.z],  // 1 top-right
        [b.hw, b.yb, b.z],  // 2 bottom-right
        [-b.hw, b.yb, b.z]  // 3 bottom-left
    ];
    for (let i = 0; i < bays.length; i++) {
        const p = cornerPts(bays[i]);
        // Vertical & horizontal bay rings
        makeTube(airframe, p[0], p[1], 0.030, alloyTube);
        makeTube(airframe, p[1], p[2], 0.030, alloyTube);
        makeTube(airframe, p[2], p[3], 0.030, alloyTube);
        makeTube(airframe, p[3], p[0], 0.030, alloyTube);
        if (i < bays.length - 1) {
            const q = cornerPts(bays[i + 1]);
            // 4 main longeron tubes
            for (let c = 0; c < 4; c++) {
                makeTube(airframe, p[c], q[c], 0.040, alloyTube);
            }
            // Alternating Warren-truss diagonal braces on all 4 sides
            const even = i % 2 === 0;
            makeTube(airframe, even ? p[0] : p[1], even ? q[1] : q[0], 0.026, alloyTube); // top
            makeTube(airframe, even ? p[1] : p[2], even ? q[2] : q[1], 0.026, alloyTube); // right
            makeTube(airframe, even ? p[2] : p[3], even ? q[3] : q[2], 0.026, alloyTube); // bottom
            makeTube(airframe, even ? p[3] : p[0], even ? q[0] : q[3], 0.026, alloyTube); // left
        }
    }

    // Central aluminium tail-rotor driveshaft running inside the open truss
    makeTube(airframe, [0, 0.12, 0.34], [0, 0.08, 2.46], 0.038, darkSteel, 8);

    // Small horizontal slate-ivory stabilizer & team endplates
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.38), ivoryMain);
    hStab.position.set(0, 0.09, 2.04);
    airframe.add(hStab);
    for (const side of [-1, 1]) {
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.42), teamAccent);
        endplate.position.set(side * 0.67, 0.10, 2.05);
        markTeam(endplate);
        airframe.add(endplate);
    }

    // Swept vertical tail fin, team upper tab & downward tail-skid guard loop
    const tailGearbox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.26), granite);
    tailGearbox.position.set(0, 0.09, 2.46);
    airframe.add(tailGearbox);

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.78, 0.38), ivoryMain);
    vFin.position.set(0, 0.46, 2.38);
    vFin.rotation.x = -0.26;
    airframe.add(vFin);

    const vFinTab = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.26), teamAccent);
    vFinTab.position.set(0, 0.74, 2.46);
    vFinTab.rotation.x = -0.26;
    markTeam(vFinTab);
    airframe.add(vFinTab);

    // Tail guard loop protecting the tail rotor from mountain snow/rock
    makeTube(airframe, [0, -0.02, 2.28], [0, -0.38, 2.44], 0.026, darkSteel);
    makeTube(airframe, [0, -0.38, 2.44], [0, -0.32, 2.66], 0.026, darkSteel);
    makeTube(airframe, [0, -0.32, 2.66], [0, 0.02, 2.50], 0.026, darkSteel);

    // Spinning 2-bladed tail rotor (starboard side) + low-opacity blur disc
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.18, 0.09, 2.48);
    airframe.add(tailRotor);

    const tHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 8), brass);
    tHub.rotation.z = Math.PI / 2;
    tailRotor.add(tHub);

    const tBlur = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), propBlurMat);
    tBlur.rotation.y = Math.PI / 2;
    tBlur.position.x = 0.04;
    tailRotor.add(tBlur);

    for (const s of [-1, 1]) {
        const tb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.38, 0.075), bladeMetal);
        tb.position.set(0.04, s * 0.21, 0);
        tailRotor.add(tb);
        const tt = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.08, 0.078), tipAmber);
        tt.position.set(0.04, s * 0.41, 0);
        tailRotor.add(tt);
    }

    // --- 4. Tubular Landing Skids & Twin Covered Mountain Rescue Stretchers ---
    // (Strictly NO red cross or medical cross emblem!)
    for (const side of [-1, 1]) {
        const sx = side * 0.84;
        // Main longitudinal skid runner
        makeTube(airframe, [sx, -0.66, -1.66], [sx, -0.66, 0.56], 0.050, alloyTube, 8);
        // Upturned front ski tip
        makeTube(airframe, [sx, -0.66, -1.66], [sx, -0.44, -1.96], 0.046, alloyTube, 8);
        // Rear cap
        const rearCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), darkSteel);
        rearCap.position.set(sx, -0.66, 0.56);
        airframe.add(rearCap);

        // Two arched cross-struts into belly frame
        makeTube(airframe, [sx, -0.66, -1.16], [side * 0.44, -0.28, -1.10], 0.042, alloyTube, 8);
        makeTube(airframe, [sx, -0.66, 0.04], [side * 0.40, -0.26, 0.04], 0.042, alloyTube, 8);

        // Stretcher carrier brackets
        const podX = side * 1.04;
        const podY = -0.34;
        const podZ = -0.60;
        makeTube(airframe, [sx, -0.58, -1.14], [podX, podY - 0.04, -1.14], 0.030, darkSteel);
        makeTube(airframe, [sx, -0.58, -0.06], [podX, podY - 0.04, -0.06], 0.030, darkSteel);
        makeTube(airframe, [side * 0.56, -0.28, -1.10], [podX, podY - 0.02, -1.10], 0.026, alloyTube);
        makeTube(airframe, [side * 0.48, -0.26, -0.02], [podX, podY - 0.02, -0.02], 0.026, alloyTube);

        // Stretcher frame alloy side rails & canvas bed
        for (const rOff of [-0.19, 0.19]) {
            makeTube(airframe, [podX + rOff, podY, podZ - 0.90], [podX + rOff, podY, podZ + 0.90], 0.026, alloyTube);
        }
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 1.54), canvasBed);
        bed.position.set(podX, podY + 0.02, podZ);
        airframe.add(bed);

        // Rolled olive-slate mountain rescue blanket (no cross emblem)
        const blanketMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 1.12, 10), blanket);
        blanketMesh.rotation.x = Math.PI / 2;
        blanketMesh.scale.set(1.06, 0.72, 1.0);
        blanketMesh.position.set(podX, podY + 0.12, podZ + 0.14);
        airframe.add(blanketMesh);

        // Two leather retaining straps
        for (const lz of [-0.22, 0.34]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.22, 0.06), leather);
            strap.position.set(podX, podY + 0.12, podZ + lz);
            airframe.add(strap);
        }

        // Arched slate-ivory weather hood over the head end (-Z)
        const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.46, 10, 1, false, 0, Math.PI), ivoryLight);
        hood.rotation.z = Math.PI / 2;
        hood.rotation.y = Math.PI / 2;
        hood.scale.set(1.0, 0.95, 1.0);
        hood.position.set(podX, podY + 0.06, podZ - 0.56);
        airframe.add(hood);

        const hoodBand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), teamAccent);
        hoodBand.position.set(podX, podY + 0.12, podZ - 0.54);
        markTeam(hoodBand);
        airframe.add(hoodBand);
    }

    // --- 5. Three-Bladed Main Rotor + Hiller Control Paddles ---
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.48, -0.10);
    airframe.add(mainRotor);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.16, 12), darkSteel);
    mainRotor.add(hub);
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.09, 10), brass);
    hubCap.position.y = 0.11;
    mainRotor.add(hubCap);

    // Subtle horizontal rotor blur disc
    const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(2.30, 28), propBlurMat);
    blurDisc.rotation.x = -Math.PI / 2;
    blurDisc.position.y = 0.02;
    mainRotor.add(blurDisc);

    // Hiller 360-inspired short flybar stabilizer paddles
    makeTube(mainRotor, [-0.66, -0.06, 0], [0.66, -0.06, 0], 0.022, alloyTube);
    for (const s of [-1, 1]) {
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.036, 0.15), ivoryLight);
        paddle.position.set(s * 0.74, -0.06, 0);
        mainRotor.add(paddle);
    }

    // Three slender tapered blades spaced at 120° with amber tips
    for (let i = 0; i < 3; i++) {
        const bGrp = new THREE.Group();
        bGrp.rotation.y = (i * 2 * Math.PI) / 3;
        mainRotor.add(bGrp);

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.28), granite);
        grip.position.set(0, 0.02, -0.22);
        bGrp.add(grip);

        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 1.72), bladeMetal);
        blade.position.set(0, 0.03, -1.18);
        bGrp.add(blade);

        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.166, 0.036, 0.26), tipAmber);
        tip.position.set(0, 0.03, -2.14);
        bGrp.add(tip);
    }

    // Empty fx layer so unarmed helicopter renders zero weapon muzzle flashes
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
                mainRotor.rotation.y = 0.22 + colIdx * ((2 * Math.PI) / 9);
                tailRotor.rotation.x = colIdx * (Math.PI / 3);
                if (colIdx === 0) {
                    airframe.position.y = BASE_AIR_Y;
                    airframe.rotation.x = 0.0;
                } else if (colIdx === 1) {
                    airframe.position.y = BASE_AIR_Y + 0.05;
                    airframe.rotation.x = -0.02;
                } else {
                    airframe.position.y = BASE_AIR_Y + 0.02;
                    airframe.rotation.x = -0.07;
                }
            }
        }
    };
}
