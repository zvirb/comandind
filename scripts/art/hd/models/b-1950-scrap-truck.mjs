/**
 * Faction B 1950s NALF Scrap Truck (GB-V24, sprite id `b-1950-scrap-truck`, like `scout`).
 * Period look (desert scrap-dealer trucks after 1943, 1947-1956; unarmed):
 * - Long low 6-wheel desert flatbed lorry in dusty sand-tan with mismatched primer-grey
 *   scavenged front fender patch, slatted steel radiator grille, and twin headlamps.
 * - Open-top cab with split windscreen, steering wheel, canvas bench, and hollow crimson
 *   `markTeam` header/door stripes & stake accents (no faith symbols).
 * - Weathered slatted-wood flatbed carrying lopsided torn tank plates, rusted armour chunks,
 *   and salvaged steel tank road wheels tied with hemp rope along both outer bed sides.
 * - Rear-mounted timber-and-iron tripod A-frame hoist leaning slightly aft over the tailgate,
 *   geared hand-crank winch drum with hoist cable to the apex pulley, and hanging chain + hook.
 * - Strictly unarmed (`layers: { hull, fx }`, `markers: { muzzles: [] }`): `fx` shows a subtle
 *   metallic chain-clank glint near the hoist hook on `colIdx === 1` (zero gun muzzle flash).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const sandTan = materials.createArmorMaterial("#AD9670", { seed: 2421, seamCount: 2, rivetDensity: 0.4, wear: 0.56 });
    const sandDark = materials.createArmorMaterial("#7D6B4F", { seed: 2422, seamCount: 2, rivetDensity: 0.4, wear: 0.62 });
    const primerGrey = materials.createArmorMaterial("#7C8082", { seed: 2423, seamCount: 1, rivetDensity: 0.3, wear: 0.54 });
    const teamRed = materials.createArmorMaterial("#B82929", { seed: 2424, seamCount: 1, rivetDensity: 0, wear: 0.34 });
    const woodSlat = materials.createArmorMaterial("#8E653D", { seed: 2425, seamCount: 2, rivetDensity: 0.08, wear: 0.52 });
    const woodDark = materials.createArmorMaterial("#634427", { seed: 2426, seamCount: 1, rivetDensity: 0.12, wear: 0.58 });
    const darkSteel = materials.createMetalMaterial("#2B3034", { seed: 2427, roughness: 0.58, metalness: 0.72 });
    const ironChain = materials.createMetalMaterial("#565D63", { seed: 2428, roughness: 0.48, metalness: 0.78 });
    const rustSteel = materials.createMetalMaterial("#704734", { seed: 2429, roughness: 0.74, metalness: 0.45 });
    const scrapOlive = materials.createArmorMaterial("#5C6447", { seed: 2430, seamCount: 2, rivetDensity: 0.5, wear: 0.64 });
    const ropeMat = materials.createArmorMaterial("#C4B082", { seed: 2431, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const brass = materials.createMetalMaterial("#C29E50", { seed: 2432, roughness: 0.36, metalness: 0.78 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#3B525C", roughness: 0.16, metalness: 0.45, transparent: true, opacity: 0.62 });
    const seatCanvas = materials.createArmorMaterial("#6D6147", { seed: 2433, seamCount: 1, rivetDensity: 0, wear: 0.62 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const glintCoreMat = materials.createEmissiveMaterial("#FFF6D0", 2.8);
    const glintOuterMat = materials.createEmissiveMaterial("#FFAA38", 2.1);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Frame Rails & 6 Lugged Desert Wheels ---
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.20, 4.12), darkSteel);
    chassis.position.set(0, 0.44, 0.08);
    hull.add(chassis);

    const treadMeshes = [];
    const wheelGroups = [];
    const axles = [
        { z: -1.46, w: 0.26, x: 0.86 },
        { z: 0.62, w: 0.30, x: 0.88 },
        { z: 1.48, w: 0.30, x: 0.88 }
    ];
    for (const ax of axles) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.80, 8), darkSteel);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.39, ax.z);
        hull.add(bar);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * ax.x, 0.39, ax.z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, ax.w, 14), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(ax.w + 0.015, 0.05, 0.065), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.38, Math.sin(ang) * 0.38);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, ax.w + 0.025, 10), sandDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, ax.w + 0.05, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Long Low Bonnet, Mismatched Primer Fender & Slatted Grille (-Z North) ---
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.16, 0.18), darkSteel);
    bumper.position.set(0, 0.56, -2.06);
    hull.add(bumper);

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.46, 1.18), sandTan);
    bonnet.position.set(0, 0.92, -1.42);
    hull.add(bonnet);
    const bonnetCrown = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.10, 1.16), sandDark);
    bonnetCrown.position.set(0, 1.18, -1.42);
    hull.add(bonnetCrown);

    // Slatted radiator grille
    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.08), darkSteel);
    grilleFrame.position.set(0, 0.90, -2.02);
    hull.add(grilleFrame);
    for (let sx = -0.34; sx <= 0.34 + 0.01; sx += 0.17) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.10), sandDark);
        slat.position.set(sx, 0.90, -2.03);
        hull.add(slat);
    }

    for (const side of [-1, 1]) {
        // Left fender uses scavenged primer grey for authentic patched look
        const fenderMat = side === -1 ? primerGrey : sandDark;
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.98), fenderMat);
        fender.position.set(side * 0.84, 0.82, -1.46);
        hull.add(fender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.72, 0.93, -1.94);
        hull.add(lamp);
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.72), darkSteel);
        step.position.set(side * 0.84, 0.54, -0.58);
        hull.add(step);
    }

    // --- Open-Top Desert Cab with Split Windscreen ---
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.88), sandDark);
    cabFloor.position.set(0, 0.62, -0.46);
    hull.add(cabFloor);
    const firewall = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.62, 0.14), sandTan);
    firewall.position.set(0, 0.96, -0.84);
    hull.add(firewall);
    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.58, 0.12), sandTan);
    cabBack.position.set(0, 0.94, -0.06);
    hull.add(cabBack);
    const seatBench = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 0.42), seatCanvas);
    seatBench.position.set(0, 0.80, -0.30);
    hull.add(seatBench);
    // Steering wheel
    const wheelCol = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 6), darkSteel);
    wheelCol.rotation.x = -0.55;
    wheelCol.position.set(-0.36, 1.06, -0.66);
    hull.add(wheelCol);
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12), darkSteel);
    wheelRim.rotation.x = 1.02;
    wheelRim.position.set(-0.36, 1.21, -0.56);
    hull.add(wheelRim);

    // Side half-doors with hollow crimson team stripes
    for (const side of [-1, 1]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.46, 0.72), side === 1 ? sandTan : primerGrey);
        door.position.set(side * 0.74, 0.88, -0.46);
        hull.add(door);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.56), teamRed);
        stripe.position.set(side * 0.80, 0.96, -0.46);
        markTeam(stripe);
        hull.add(stripe);
    }

    // Split windscreen frame & subtle crimson header band
    for (const sx of [-0.74, 0.0, 0.74]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.07), darkSteel);
        post.position.set(sx, 1.46, -0.82);
        post.rotation.x = -0.18;
        hull.add(post);
    }
    const wsTop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.09), teamRed);
    wsTop.position.set(0, 1.70, -0.78);
    markTeam(wsTop);
    hull.add(wsTop);
    const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.40, 0.04), glassMat);
    wsGlass.position.set(0, 1.46, -0.82);
    wsGlass.rotation.x = -0.18;
    hull.add(wsGlass);

    // --- Slatted-Wood Flatbed Carrying Torn Tank Plates & Salvage ---
    const bedZ = 1.06;
    const bedLen = 2.18;
    for (let i = -3; i <= 3; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, bedLen), i % 2 === 0 ? woodSlat : woodDark);
        plank.position.set(i * 0.27, 0.82, bedZ);
        hull.add(plank);
    }
    // Cross bolsters underneath bed
    for (const bz of [0.18, 1.06, 1.94]) {
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 0.14), darkSteel);
        bolster.position.set(0, 0.72, bz);
        hull.add(bolster);
    }
    // Low slatted stake sides
    for (const side of [-1, 1]) {
        for (const sz of [0.14, 0.74, 1.38, 1.98]) {
            const stake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), woodDark);
            stake.position.set(side * 0.94, 1.08, sz);
            hull.add(stake);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.98), woodSlat);
        rail.position.set(side * 0.94, 1.18, bedZ);
        hull.add(rail);
        // Crimson team trim tab near front stake corner
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.42), teamRed);
        tab.position.set(side * 0.96, 1.32, 0.34);
        markTeam(tab);
        hull.add(tab);
    }

    // Rear taillights
    for (const sx of [-0.82, 0.82]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 0.72, 2.15);
        hull.add(tail);
    }

    // --- Scavenged Tank Road Wheels Tied with Hemp Rope Along Both Outer Sides ---
    for (const side of [-1, 1]) {
        const wheelPositions = [0.56, 1.34];
        for (const wz of wheelPositions) {
            const sw = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.18, 12), scrapOlive);
            sw.rotation.z = Math.PI / 2;
            sw.position.set(side * 1.08, 1.12, wz);
            hull.add(sw);
            const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.21, 8), rustSteel);
            swHub.rotation.z = Math.PI / 2;
            swHub.position.set(side * 1.08, 1.12, wz);
            hull.add(swHub);
            // Rope tie loops strapping wheel to slatted bed rail
            const rope = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 5, 10), ropeMat);
            rope.position.set(side * 1.06, 1.24, wz);
            rope.rotation.y = Math.PI / 2;
            hull.add(rope);
        }
    }

    // Torn tank armour plates & scavenged engine block on the flatbed
    const tornPlate1 = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 1.12), scrapOlive);
    tornPlate1.position.set(-0.22, 1.02, 1.04);
    tornPlate1.rotation.set(0.10, 0.22, -0.14);
    hull.add(tornPlate1);
    const tornPlate2 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.88), rustSteel);
    tornPlate2.position.set(0.28, 1.14, 1.24);
    tornPlate2.rotation.set(-0.14, -0.26, 0.12);
    hull.add(tornPlate2);
    const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.50), ironChain);
    gearbox.position.set(-0.28, 1.12, 0.54);
    gearbox.rotation.y = 0.28;
    hull.add(gearbox);

    // --- Geared Hand-Crank Winch Drum on Bed + Rear Tripod A-Frame Hoist ---
    const winchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.32, 0.36), darkSteel);
    winchFrame.position.set(0.28, 1.02, 0.32);
    hull.add(winchFrame);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.44, 10), ironChain);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0.28, 1.14, 0.32);
    hull.add(drum);
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.05), brass);
    crankArm.position.set(0.66, 1.22, 0.32);
    crankArm.rotation.x = 0.5;
    hull.add(crankArm);

    // Helper for angled tripod legs between exact local endpoints (no lookAt!)
    function addStrut(a, b, r, mat) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz);
        const geo = new THREE.CylinderGeometry(r, r, len, 7);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
        const dir = new THREE.Vector3(dx, dy, dz).normalize();
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        hull.add(mesh);
    }

    const apex = [0, 2.38, 2.28];
    addStrut([-0.82, 0.86, 1.98], apex, 0.068, woodSlat);
    addStrut([0.82, 0.86, 1.98], apex, 0.068, woodSlat);
    addStrut([0.0, 0.90, 0.62], apex, 0.058, darkSteel); // center brace leg (tripod!)

    // Cable from winch drum up to apex pulley
    addStrut([0.28, 1.22, 0.32], [0, 2.30, 2.22], 0.022, ironChain);

    // Apex iron collar, pulley sheave, hanging chain & hook
    const apexCollar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.26), darkSteel);
    apexCollar.position.set(apex[0], apex[1], apex[2]);
    hull.add(apexCollar);
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 10), brass);
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(0, 2.18, 2.28);
    hull.add(pulley);
    for (let i = 0; i < 4; i++) {
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 5, 8), ironChain);
        link.position.set(0, 2.02 - i * 0.13, 2.28);
        link.rotation.y = (i % 2) * (Math.PI / 2);
        hull.add(link);
    }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 10, Math.PI * 1.4), darkSteel);
    hook.position.set(0, 1.44, 2.28);
    hook.rotation.z = -0.5;
    hull.add(hook);

    // ==========================================================
    // FX LAYER — subtle metallic chain-clank glint at hoist hook (no muzzle flash!)
    // ==========================================================
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    const glintGroup = new THREE.Group();
    glintGroup.position.set(0, 1.42, 2.34);
    fx.add(glintGroup);
    const glintCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glintCoreMat);
    glintGroup.add(glintCore);
    for (const [ox, oy, oz] of [[0.14, 0.10, 0.08], [-0.14, -0.06, 0.10], [0.08, -0.14, 0.06]]) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.10), glintOuterMat);
        sp.position.set(ox, oy, oz);
        glintGroup.add(sp);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName === "hull") {
            const tm = colIdx === 1 ? treadMatB : treadMatA;
            for (const m of treadMeshes) m.material = tm;
            const rot = colIdx === 1 ? 0.42 : 0.0;
            for (const wg of wheelGroups) wg.rotation.x = rot;
        } else if (layerName === "fx") {
            glintGroup.visible = colIdx === 1;
        }
    }

    applyFrame("hull", 0);
    applyFrame("fx", 0);

    return {
        root,
        layers: { hull, fx },
        markers: { muzzles: [] },
        applyFrame
    };
}
