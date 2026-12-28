/**
 * Faction B 1950s NALF Jerrycan Pickup (GB-U33, sprite id `b-supply-truck`, role `supply-truck`).
 * Period look (1947-1956 patched desert-workshop pickup truck; 1x harvester size):
 * - Low, nimble dark-slate workshop pickup with brushed chrome trim strip & crimson team accents.
 * - Rounded-fender 1950s bonnet (-Z North), horizontal chrome grille slats, twin round headlamps,
 *   cab with split glass windscreen, canvas roof patch & hollow `markTeam` roof perimeter trim.
 * - Open timber-staked pickup bed piled with stamped-steel jerrycans and lashed 200L oil drums,
 *   plus a manual rotary hand pump with brass crank handle and rubber fuel hose over the side.
 * - Strictly unarmed (`muzzles: []`).
 * - Animations (`idle: 1`, `move: 2`, `fire: 2`, `death: 3`, `supply: 2`, `empty: 1`):
 *   - `idle` (1) / `move` (2): full jerrycan & oil-drum load, hose draped along starboard bed rail.
 *   - `supply` (2): hand-pump hose extended cleanly over the starboard side, crank rotating.
 *   - `empty` (1): empty wooden bed floor with one empty tipped drum.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const slateMain = materials.createArmorMaterial("#5E6570", { seed: 3301, seamCount: 3, rivetDensity: 0.45, wear: 0.50 });
    const slateLight = materials.createArmorMaterial("#7C8592", { seed: 3302, seamCount: 2, rivetDensity: 0.35, wear: 0.42 });
    const slateDark = materials.createArmorMaterial("#3E444D", { seed: 3303, seamCount: 2, rivetDensity: 0.40, wear: 0.56 });
    const chrome = materials.createMetalMaterial("#CED6DE", { seed: 3304, roughness: 0.24, metalness: 0.88 });
    const teamRed = materials.createArmorMaterial("#C82E26", { seed: 3305, seamCount: 1, rivetDensity: 0.10, wear: 0.32 });
    const woodMat = materials.createArmorMaterial("#A88152", { seed: 3306, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const woodDark = materials.createArmorMaterial("#785735", { seed: 3307, seamCount: 1, rivetDensity: 0, wear: 0.56 });
    const drumOlive = materials.createArmorMaterial("#74805B", { seed: 3308, seamCount: 1, rivetDensity: 0, wear: 0.54 });
    const drumRust = materials.createArmorMaterial("#AA4F3B", { seed: 3309, seamCount: 1, rivetDensity: 0, wear: 0.56 });
    const drumSand = materials.createArmorMaterial("#C9AA63", { seed: 3310, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const brass = materials.createMetalMaterial("#D0AA58", { seed: 3311, roughness: 0.32, metalness: 0.82 });
    const tireMat = materials.createArmorMaterial("#3C4249", { seed: 3312, seamCount: 0, rivetDensity: 0, wear: 0.52 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: "#2A3036", roughness: 0.86, metalness: 0.08 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#52778D", roughness: 0.18, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const taillightMat = materials.createEmissiveMaterial("#D83222", 1.1);

    const root = new THREE.Group();

    // --- Chassis Frame & Bumpers ---
    for (const sx of [-0.48, 0.48]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 4.32), slateDark);
        rail.position.set(sx, 0.50, 0.02);
        root.add(rail);
    }
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.18, 0.22), chrome);
    frontBumper.position.set(0, 0.56, -2.18);
    root.add(frontBumper);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.16, 0.18), slateDark);
    rearBumper.position.set(0, 0.52, 2.22);
    root.add(rearBumper);

    // --- Four Sturdy Desert Pickup Wheels ---
    const wheelGroups = [];
    const buildWheel = (x, y, z, radius, width) => {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        root.add(wg);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), tireMat);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);
        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.065, 0.11), tireMat);
            lug.position.set(0, Math.sin(ang) * (radius - 0.01), Math.cos(ang) * (radius - 0.01));
            lug.rotation.x = -ang;
            wg.add(lug);
        }
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.04, 10), slateLight);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.26, radius * 0.26, width + 0.09, 8), chrome);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.07, radius * 0.62, 0.06), chrome);
        wg.add(bar);
        wheelGroups.push(wg);
    };
    for (const wz of [-1.42, 1.24]) {
        buildWheel(-0.92, 0.44, wz, 0.44, 0.30);
        buildWheel(0.92, 0.44, wz, 0.44, 0.30);
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.82, 8), slateDark);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.44, wz);
        root.add(axle);
    }

    // --- Sleek 1950s Pickup Bonnet, Chrome Grille & Cab (-Z North) ---
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.60, 1.12), slateMain);
    bonnet.position.set(0, 1.00, -1.56);
    root.add(bonnet);
    const bonnetTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.10), slateLight);
    bonnetTop.position.set(0, 1.34, -1.56);
    root.add(bonnetTop);
    // Bold brushed chrome hood racing strip
    const hoodChrome = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.12), chrome);
    hoodChrome.position.set(0, 1.42, -1.56);
    root.add(hoodChrome);
    // Team-coloured bonnet flank stripes
    for (const side of [-1, 1]) {
        const bTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.96), teamRed);
        bTeam.position.set(side * 0.64, 1.10, -1.56);
        markTeam(bTeam);
        root.add(bTeam);
        // Rounded 1950s pickup front fenders
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.18, 1.14), slateLight);
        fender.position.set(side * 0.84, 0.94, -1.48);
        root.add(fender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.78, 1.04, -2.06);
        root.add(lamp);
    }
    // Horizontal chrome grille slats
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.44, 0.08), slateDark);
    grilleBox.position.set(0, 0.96, -2.12);
    root.add(grilleBox);
    for (const gy of [0.84, 0.96, 1.08]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.10), chrome);
        slat.position.set(0, gy, -2.14);
        root.add(slat);
    }

    // Enclosed steel pickup cab
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.54, 1.02), slateMain);
    cabLower.position.set(0, 1.04, -0.58);
    root.add(cabLower);
    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.48, 0.92), slateLight);
    cabUpper.position.set(0, 1.54, -0.56);
    root.add(cabUpper);
    for (const sx of [-0.36, 0.36]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.07), glassMat);
        win.position.set(sx, 1.56, -1.02);
        root.add(win);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.52), glassMat);
        sWin.position.set(side * 0.81, 1.56, -0.56);
        root.add(sWin);
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.84), teamRed);
        doorStripe.position.set(side * 0.88, 1.12, -0.58);
        markTeam(doorStripe);
        root.add(doorStripe);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 0.98), slateLight);
    cabRoof.position.set(0, 1.82, -0.56);
    root.add(cabRoof);
    const roofPatch = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.58), drumSand);
    roofPatch.position.set(0, 1.88, -0.56);
    root.add(roofPatch);
    for (const sz of [-1.00, -0.12]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.11), teamRed);
        tx.position.set(0, 1.88, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.78, 0.78]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.78), teamRed);
        tz.position.set(sx, 1.88, -0.56);
        markTeam(tz);
        root.add(tz);
    }

    // --- Timber-Staked Open Pickup Bed (+Z South) ---
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 2.24), woodDark);
    bedFloor.position.set(0, 0.74, 1.06);
    root.add(bedFloor);
    for (const side of [-1, 1]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 2.24), slateMain);
        sideWall.position.set(side * 0.88, 0.98, 1.06);
        root.add(sideWall);
        // Team stripe along pickup flank
        const bedStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.82), teamRed);
        bedStripe.position.set(side * 0.95, 1.00, 1.06);
        markTeam(bedStripe);
        root.add(bedStripe);
        // Wooden stake rack rail
        for (const pz of [0.16, 1.06, 1.96]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.07), woodDark);
            post.position.set(side * 0.88, 1.38, pz);
            root.add(post);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.16), woodMat);
        rail.position.set(side * 0.88, 1.48, 1.06);
        root.add(rail);
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.44, 0.12), slateLight);
    tailgate.position.set(0, 0.98, 2.16);
    root.add(tailgate);
    for (const sx of [-0.66, 0.66]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 0.76, 2.24);
        root.add(tail);
    }

    // --- Full Cargo: Piled Oil Drums, Jerrycans & Hand Pump ---
    const fullCargo = new THREE.Group();
    root.add(fullCargo);
    const addDrum = (x, y, z, mat) => {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.82, 12), mat);
        d.position.set(x, y, z);
        fullCargo.add(d);
        for (const ry of [-0.18, 0.18]) {
            const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.05, 12), chrome);
            hoop.position.set(x, y + ry, z);
            fullCargo.add(hoop);
        }
    };
    addDrum(-0.36, 1.22, 0.44, drumOlive);
    addDrum(0.32, 1.22, 0.44, drumRust);
    addDrum(-0.36, 1.22, 1.12, drumSand);

    // Rotary hand pump mounted on the starboard front oil drum
    const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.36, 8), chrome);
    pumpBody.position.set(0.32, 1.78, 0.44);
    fullCargo.add(pumpBody);
    const crankArm = new THREE.Group();
    crankArm.position.set(0.42, 1.82, 0.44);
    fullCargo.add(crankArm);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.06), brass);
    arm.position.set(0, 0.12, 0);
    crankArm.add(arm);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 6), woodDark);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0.08, 0.22, 0);
    crankArm.add(grip);

    // Stacked classic stamped-steel jerrycans at rear of bed
    const canMats = [drumRust, drumOlive, drumSand, teamRed, drumOlive, drumRust];
    const canPos = [
        [0.34, 1.06, 1.16], [0.40, 1.06, 1.56], [-0.36, 1.06, 1.66],
        [0.02, 1.06, 1.72], [0.22, 1.52, 1.38], [-0.24, 1.52, 1.56]
    ];
    for (let i = 0; i < canPos.length; i++) {
        const [cx, cy, cz] = canPos[i];
        const can = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.34), canMats[i]);
        can.position.set(cx, cy, cz);
        can.rotation.y = (i % 2 === 0 ? 0.12 : -0.18);
        fullCargo.add(can);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 6), brass);
        cap.position.set(cx, cy + 0.25, cz - 0.08);
        fullCargo.add(cap);
    }

    // --- Empty Cargo (one tipped empty drum on bare plank bed) ---
    const emptyCargo = new THREE.Group();
    root.add(emptyCargo);
    const tippedDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.78, 12), drumOlive);
    tippedDrum.rotation.z = Math.PI / 2;
    tippedDrum.position.set(-0.08, 1.07, 0.88);
    emptyCargo.add(tippedDrum);

    // --- Fuel Hose Draped Over Starboard Side (compact coiled & extended supply) ---
    const hoseStowed = new THREE.Group();
    const hoseOut = new THREE.Group();
    root.add(hoseStowed, hoseOut);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.05, 6, 12), hoseMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(1.00, 1.24, 0.62);
    hoseStowed.add(coil);

    const hDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.88, 8), hoseMat);
    hDrop.rotation.z = -0.78;
    hDrop.position.set(1.22, 1.38, 0.44);
    hoseOut.add(hDrop);
    const hReach = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.66, 8), hoseMat);
    hReach.rotation.z = Math.PI / 2;
    hReach.position.set(1.66, 0.96, 0.44);
    hoseOut.add(hReach);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.24, 8), brass);
    nozzle.rotation.z = -1.15;
    nozzle.position.set(2.04, 0.86, 0.44);
    hoseOut.add(nozzle);

    function applyPose(anim, frameIdx) {
        fullCargo.visible = anim !== "empty";
        emptyCargo.visible = anim === "empty";
        hoseStowed.visible = anim !== "supply" && anim !== "empty";
        hoseOut.visible = anim === "supply";
        crankArm.rotation.x = anim === "supply" ? frameIdx * 1.4 : 0;

        const wheelRot = (anim === "move" && frameIdx % 2 === 1) ? 0.52 : 0.0;
        for (const wg of wheelGroups) wg.rotation.x = wheelRot;

        if (anim === "supply") {
            hoseOut.position.y = frameIdx % 2 === 1 ? -0.06 : 0;
        }
    }

    applyPose("idle", 0);

    return {
        root,
        turret: null,
        muzzles: [],
        applyPose
    };
}
