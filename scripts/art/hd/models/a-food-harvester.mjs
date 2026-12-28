/**
 * Faction A 1950s UNCC Combine Harvester (GA-U21, sprite id `a-food-harvester`, role `food-harvester`).
 * Period look (1947-1956 Massey-Harris 21 / IH 125 self-propelled combine; 1x harvester size):
 * - Weathered red-brown / rust-terracotta riveted sheet-steel combine body with olive-drab UN
 *   mechanical chassis, wheel rims, and trim.
 * - Wide front grain-reaper header (-Z North) with crop-divider snouts, reciprocating steel
 *   cutter bar teeth, angled feeder throat, and rotating 6-bat wooden-and-steel reel.
 * - High central open operator platform with padded seat, steering column, hand levers,
 *   canvas sun-canopy with hollow UN pale-blue `markTeam` perimeter trim, and side exhaust stack.
 * - Large lugged front drive tyres & smaller rear steering tyres.
 * - Side grain hopper tank (with UN pale-blue `markTeam` flank panels) and angled unloading auger.
 * - Rear slatted timber-and-steel pen/trailer section for hauling farm animals & fodder.
 * - Strictly unarmed (`muzzles: []`).
 * - Animations:
 *   - `idle` (1): empty grain tank & empty slatted pen.
 *   - `move` (2): wheels & reaper reel rotate.
 *   - `harvest` (4): spinning reel + golden wheat feeding into throat + filling tank/pen.
 *   - `full` (1): brimming golden wheat hopper & full rear slatted pen.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const redMain = materials.createArmorMaterial("#994432", { seed: 2101, seamCount: 3, rivetDensity: 0.72, wear: 0.52 });
    const redLight = materials.createArmorMaterial("#B2543E", { seed: 2102, seamCount: 2, rivetDensity: 0.55, wear: 0.44 });
    const redDark = materials.createArmorMaterial("#6B2E22", { seed: 2103, seamCount: 2, rivetDensity: 0.50, wear: 0.58 });
    const oliveTrim = materials.createArmorMaterial("#5D644B", { seed: 2104, seamCount: 2, rivetDensity: 0.45, wear: 0.48 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2105, seamCount: 1, rivetDensity: 0.12, wear: 0.28 });
    const canvasTop = materials.createArmorMaterial("#C8BC9C", { seed: 2106, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const woodMat = materials.createArmorMaterial("#8C6842", { seed: 2107, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const woodDark = materials.createArmorMaterial("#63472B", { seed: 2108, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const darkSteel = materials.createMetalMaterial("#282C31", { seed: 2109, roughness: 0.58, metalness: 0.68 });
    const midSteel = materials.createMetalMaterial("#6E767D", { seed: 2110, roughness: 0.42, metalness: 0.74 });
    const brightSteel = materials.createMetalMaterial("#9FA7AE", { seed: 2111, roughness: 0.30, metalness: 0.82 });
    const tireMat = materials.createArmorMaterial("#2C3136", { seed: 2112, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const seatLeather = materials.createArmorMaterial("#4E3524", { seed: 2113, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    // Golden harvested wheat, straw & fodder bales (warm agricultural tones)
    const wheatGold = new THREE.MeshStandardMaterial({ color: "#DFB23B", roughness: 0.86, metalness: 0.02, flatShading: true });
    const wheatBright = new THREE.MeshStandardMaterial({ color: "#F2CE5E", roughness: 0.82, metalness: 0.02, flatShading: true });
    const strawTan = new THREE.MeshStandardMaterial({ color: "#B88C38", roughness: 0.90, metalness: 0.02, flatShading: true });

    const root = new THREE.Group();

    // --- Chassis Frame (spans z = -1.45 .. +2.38, including rear pen trailer hitch) ---
    for (const sx of [-0.58, 0.58]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 3.62), darkSteel);
        rail.position.set(sx, 0.58, 0.46);
        root.add(rail);
    }
    const hitchBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.52), darkSteel);
    hitchBar.position.set(0, 0.44, 0.86);
    root.add(hitchBar);

    // --- Large Front Drive Wheels & Small Rear Steering Wheels ---
    const wheelGroups = [];
    const buildWheel = (x, y, z, radius, width, rimHex) => {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        root.add(wg);

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);

        const lugs = radius > 0.4 ? 10 : 7;
        for (let i = 0; i < lugs; i++) {
            const ang = (i / lugs) * Math.PI * 2;
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.07, 0.13), tireMat);
            lug.position.set(0, Math.sin(ang) * (radius - 0.01), Math.cos(ang) * (radius - 0.01));
            lug.rotation.x = -ang;
            wg.add(lug);
        }

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.04, 10), rimHex);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);

        const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, radius * 0.62, 0.07), brightSteel);
        wg.add(bar);

        wheelGroups.push(wg);
    };

    // Front combine drive wheels (tall & wide traction tyres)
    buildWheel(-1.02, 0.62, -0.78, 0.62, 0.40, oliveTrim);
    buildWheel(1.02, 0.62, -0.78, 0.62, 0.40, oliveTrim);
    // Mid-rear combine steer wheels
    buildWheel(-0.78, 0.36, 0.62, 0.36, 0.26, oliveTrim);
    buildWheel(0.78, 0.36, 0.62, 0.36, 0.26, oliveTrim);
    // Rear slatted livestock trailer axle wheels
    buildWheel(-0.98, 0.38, 1.88, 0.38, 0.28, redDark);
    buildWheel(0.98, 0.38, 1.88, 0.38, 0.28, redDark);

    // --- Main Red-Brown Combine Separator Body & Engine Cowling ---
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.12, 2.04), redMain);
    mainBody.position.set(0, 1.24, -0.02);
    root.add(mainBody);
    const bodyCrown = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 1.98), redLight);
    bodyCrown.position.set(0, 1.86, -0.02);
    root.add(bodyCrown);

    // Rear engine hood louver vent box
    const engBox = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.64, 0.72), redDark);
    engBox.position.set(0, 1.26, 0.76);
    root.add(engBox);
    // Vertical diesel exhaust pipe on starboard flank
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.16, 8), darkSteel);
    exhaust.position.set(0.84, 1.88, 0.48);
    root.add(exhaust);

    // --- Side-Mounted Grain Hopper Tank & Unloading Auger Pipe ---
    const tankBox = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.72, 1.16), redMain);
    tankBox.position.set(0.08, 2.18, 0.24);
    root.add(tankBox);
    // Hollow recessed grain bin rim so wheat mound peeks clearly above lip
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 1.16), redLight);
        wall.position.set(0.08 + side * 0.68, 2.64, 0.24);
        root.add(wall);
        // Bold UN pale-blue team-coloured hopper flank panels
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.92), unBlue);
        panel.position.set(0.08 + side * 0.75, 2.22, 0.24);
        markTeam(panel);
        root.add(panel);
    }
    const tankRearRim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.26, 0.10), redLight);
    tankRearRim.position.set(0.08, 2.64, 0.77);
    root.add(tankRearRim);
    const tankFrontRim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.26, 0.10), redLight);
    tankFrontRim.position.set(0.08, 2.64, -0.29);
    root.add(tankFrontRim);
    const tankFloor = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.10, 0.98), darkSteel);
    tankFloor.position.set(0.08, 2.50, 0.24);
    root.add(tankFloor);

    // Angled port-side grain unloading auger tube
    const auger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.56, 10), redLight);
    auger.position.set(-0.98, 2.38, 0.28);
    auger.rotation.z = 0.88;
    root.add(auger);
    const augerSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.28, 8), darkSteel);
    augerSpout.position.set(-1.54, 2.74, 0.28);
    root.add(augerSpout);

    // Lower combine flank team-colour stripes
    for (const side of [-1, 1]) {
        const bodyStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 1.48), unBlue);
        bodyStripe.position.set(side * 0.79, 1.32, -0.02);
        markTeam(bodyStripe);
        root.add(bodyStripe);
    }

    // --- High Open Operator Seat Platform & Sun Canopy ---
    const platform = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.86), oliveTrim);
    platform.position.set(0, 1.98, -0.68);
    root.add(platform);
    // Padded operator seat & backrest
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.44), seatLeather);
    seatBase.position.set(-0.08, 2.16, -0.56);
    root.add(seatBase);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.10), seatLeather);
    seatBack.position.set(-0.08, 2.36, -0.36);
    root.add(seatBack);
    // Steering column & wheel
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.56, 8), darkSteel);
    column.position.set(-0.08, 2.28, -0.92);
    column.rotation.x = 0.46;
    root.add(column);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 6, 12), darkSteel);
    wheel.position.set(-0.08, 2.52, -0.80);
    wheel.rotation.x = 1.15;
    root.add(wheel);
    // Twin control levers
    for (const lx of [0.28, 0.40]) {
        const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6), midSteel);
        lever.position.set(lx, 2.22, -0.78);
        lever.rotation.x = -0.25;
        root.add(lever);
    }

    // Four slender canopy posts + canvas sunshade with hollow UN pale-blue perimeter trim
    for (const [px, pz] of [[-0.48, -1.04], [0.48, -1.04], [-0.48, -0.32], [0.48, -0.32]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.94, 6), darkSteel);
        post.position.set(px, 2.46, pz);
        root.add(post);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.88), canvasTop);
    canopy.position.set(0, 2.94, -0.68);
    root.add(canopy);
    for (const sz of [-1.08, -0.28]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.07, 0.10), unBlue);
        tx.position.set(0, 2.99, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.52, 0.52]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 0.72), unBlue);
        tz.position.set(sx, 2.99, -0.68);
        markTeam(tz);
        root.add(tz);
    }

    // Twin forward headlamps
    for (const sx of [-0.58, 0.58]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.88, -1.06);
        root.add(lamp);
    }

    // --- Angled Feeder Throat & Wide Front Wheat Reaper Header (-Z North) ---
    const throat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 1.06), redDark);
    throat.position.set(0, 0.88, -1.32);
    throat.rotation.x = 0.52;
    root.add(throat);

    // Wide reaper trough (width 3.28m fits cleanly inside 8.23m view with zero clipping!)
    const headerBack = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.62, 0.18), redMain);
    headerBack.position.set(0, 0.58, -1.78);
    root.add(headerBack);
    const headerPan = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.10, 0.68), darkSteel);
    headerPan.position.set(0, 0.28, -2.06);
    root.add(headerPan);
    // Steel reciprocating cutter bar teeth along front edge
    const cutterBar = new THREE.Mesh(new THREE.BoxGeometry(3.30, 0.08, 0.12), brightSteel);
    cutterBar.position.set(0, 0.26, -2.40);
    root.add(cutterBar);
    for (let i = -8; i <= 8; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 4), brightSteel);
        tooth.rotation.x = -Math.PI / 2;
        tooth.position.set(i * 0.19, 0.26, -2.50);
        root.add(tooth);
    }
    // Crop-divider side cheeks & pointed snouts
    for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.54, 0.72), redLight);
        cheek.position.set(side * 1.62, 0.52, -2.06);
        root.add(cheek);
        const snout = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), oliveTrim);
        snout.rotation.x = -Math.PI / 2;
        snout.position.set(side * 1.62, 0.34, -2.52);
        root.add(snout);
        // Reel support arms
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.76), midSteel);
        arm.position.set(side * 1.62, 0.86, -2.06);
        arm.rotation.x = -0.18;
        root.add(arm);
    }

    // Rotating 6-Bat Wooden-and-Steel Reaper Reel
    const reelGroup = new THREE.Group();
    reelGroup.position.set(0, 0.88, -2.18);
    root.add(reelGroup);

    const reelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.22, 8), darkSteel);
    reelShaft.rotation.z = Math.PI / 2;
    reelGroup.add(reelShaft);
    for (const sx of [-1.42, 0, 1.42]) {
        const spider = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 6), midSteel);
        spider.rotation.z = Math.PI / 2;
        spider.position.set(sx, 0, 0);
        reelGroup.add(spider);
    }
    for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const bat = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.065, 0.11), b % 2 === 0 ? woodMat : wheatBright);
        bat.position.set(0, Math.sin(ang) * 0.38, Math.cos(ang) * 0.38);
        bat.rotation.x = -ang;
        reelGroup.add(bat);
    }

    // --- Rear Slatted Timber-and-Steel Animal/Fodder Pen Trailer ---
    const trailerFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 1.38), woodDark);
    trailerFloor.position.set(0, 0.62, 1.82);
    root.add(trailerFloor);
    // Steel corner frame posts
    for (const [px, pz] of [[-0.84, 1.18], [0.84, 1.18], [-0.84, 2.46], [0.84, 2.46]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.96, 0.09), darkSteel);
        post.position.set(px, 1.14, pz);
        root.add(post);
    }
    // Horizontal wooden side slats (clearly readable slatted pen silhouette!)
    for (const sy of [0.86, 1.16, 1.46]) {
        for (const side of [-1, 1]) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 1.36), woodMat);
            slat.position.set(side * 0.84, sy, 1.82);
            root.add(slat);
        }
        const frontSlat = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.07), woodMat);
        frontSlat.position.set(0, sy, 1.18);
        root.add(frontSlat);
        const rearSlat = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.07), woodMat);
        rearSlat.position.set(0, sy, 2.46);
        root.add(rearSlat);
    }
    // Trailer tail lamps
    for (const sx of [-0.66, 0.66]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 0.68, 2.52);
        root.add(tail);
    }

    // --- Harvest Cut Wheat Sheaves & Grain / Pen Load Stages ---
    const cutSheaves = new THREE.Group();
    root.add(cutSheaves);
    for (let i = -3; i <= 3; i++) {
        const sheaf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.42), i % 2 === 0 ? wheatGold : wheatBright);
        sheaf.position.set(i * 0.38, 0.44, -2.02);
        sheaf.rotation.y = (i % 2 === 0 ? 0.12 : -0.14);
        cutSheaves.add(sheaf);
    }

    const grainHalf = new THREE.Group();
    const grainFull = new THREE.Group();
    root.add(grainHalf, grainFull);

    // Half load: low golden wheat bed in hopper + 1 hay bale in slatted pen
    const gHalfMound = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.94), wheatGold);
    gHalfMound.position.set(0.08, 2.66, 0.24);
    grainHalf.add(gHalfMound);
    const penBale1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.48), strawTan);
    penBale1.position.set(-0.32, 0.90, 1.84);
    grainHalf.add(penBale1);

    // Full load: brimming rounded golden wheat heap + loaded hay bales & fodder crate in pen
    const gFullBase = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.36, 0.98), wheatGold);
    gFullBase.position.set(0.08, 2.74, 0.24);
    grainFull.add(gFullBase);
    const gFullPeak = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), wheatBright);
    gFullPeak.scale.set(1.0, 0.56, 0.85);
    gFullPeak.position.set(0.08, 2.94, 0.24);
    grainFull.add(gFullPeak);
    const penBale2 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.46, 0.52), wheatGold);
    penBale2.position.set(-0.34, 0.92, 1.62);
    grainFull.add(penBale2);
    const penBale3 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.50), strawTan);
    penBale3.position.set(0.36, 0.92, 2.02);
    grainFull.add(penBale3);
    const penBaleTop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.54), wheatBright);
    penBaleTop.position.set(0.0, 1.36, 1.82);
    penBaleTop.rotation.y = 0.22;
    grainFull.add(penBaleTop);

    function applyPose(anim, frameIdx) {
        cutSheaves.visible = false;
        grainHalf.visible = false;
        grainFull.visible = false;

        const wheelRot = (anim === "move" && frameIdx % 2 === 1) ? 0.52 : 0.0;
        for (const wg of wheelGroups) {
            wg.rotation.x = wheelRot;
        }

        if (anim === "harvest") {
            reelGroup.rotation.x = frameIdx * (Math.PI / 6);
            cutSheaves.visible = true;
            cutSheaves.position.y = (frameIdx % 2) * 0.04;
            if (frameIdx === 1 || frameIdx === 2) grainHalf.visible = true;
            else if (frameIdx >= 3) grainFull.visible = true;
        } else if (anim === "full") {
            reelGroup.rotation.x = 0;
            grainFull.visible = true;
        } else if (anim === "move") {
            reelGroup.rotation.x = frameIdx % 2 === 1 ? 0.35 : 0.0;
        } else {
            reelGroup.rotation.x = 0;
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
