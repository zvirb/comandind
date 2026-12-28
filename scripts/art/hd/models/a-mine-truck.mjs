/**
 * Faction A 1950s UNCC Quarry Dump Truck (GA-U22, sprite id `a-mine-truck`, role `mine-truck`).
 * Period look (1947-1956 Euclid R-series / Mack off-highway quarry hauler; 2x harvester size):
 * - Huge riveted olive-drab off-highway dump truck on tall heavy-lugged tyres (dual rear wheels).
 * - Short snub riveted bonnet (-Z North) with vertical radiator grille slats, heavy bumper with
 *   hazard strip, twin hooded headlamps, and vertical diesel exhaust stack.
 * - Offset riveted steel cab with recessed glass windscreen and protective rock-shield visor canopy.
 * - Deep open V-shaped ribbed & riveted steel rear tipper body hinged at the rear chassis pin with
 *   twin telescoping hydraulic lift rams (NO digging gear — the mobile mine digs).
 * - UN pale-blue `markTeam` visor perimeter trim and tipper upper flank stripes (never masks tyres,
 *   glass, chassis steel, or rock/metal ore).
 * - Unarmed (`muzzles: []`).
 * - Animations:
 *   - `idle` (1) / `move` (2): tipper down, standard mid-full ore load; wheels rotate on `move`.
 *   - `load` (3): empty bed -> half-full ore -> brimming full ore heap.
 *   - `unload` (3): V-tipper pivots upward on hydraulic rams (`0°` full -> `24°` tipping -> `44°` empty).
 *   - Ore is dark iron/steel & rust/copper rock chunks — NEVER glowing crystals.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#63694D", { seed: 2201, seamCount: 3, rivetDensity: 0.95, wear: 0.50 });
    const oliveLight = materials.createArmorMaterial("#757C5C", { seed: 2202, seamCount: 2, rivetDensity: 0.75, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#454A36", { seed: 2203, seamCount: 2, rivetDensity: 0.65, wear: 0.58 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2204, seamCount: 1, rivetDensity: 0.15, wear: 0.28 });
    const hazardYellow = materials.createArmorMaterial("#D9A826", { seed: 2205, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const darkSteel = materials.createMetalMaterial("#282C31", { seed: 2206, roughness: 0.58, metalness: 0.70 });
    const midSteel = materials.createMetalMaterial("#5C646B", { seed: 2207, roughness: 0.42, metalness: 0.76 });
    const chromeSteel = materials.createMetalMaterial("#A4ADB5", { seed: 2208, roughness: 0.24, metalness: 0.88 });
    const tireMat = materials.createArmorMaterial("#2D3238", { seed: 2209, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const rimMat = materials.createArmorMaterial("#6E765A", { seed: 2210, seamCount: 0, rivetDensity: 0, wear: 0.42 });
    const bedInterior = materials.createMetalMaterial("#464B50", { seed: 2211, roughness: 0.72, metalness: 0.46 });
    const visorGlass = new THREE.MeshStandardMaterial({ color: "#3E5B6B", roughness: 0.18, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.45);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    // Metallic quarry ore rock materials (steel/iron/copper/concrete — strictly NOT crystal!)
    const oreIron = new THREE.MeshStandardMaterial({ color: "#6D7882", roughness: 0.78, metalness: 0.36, flatShading: true });
    const oreSteel = new THREE.MeshStandardMaterial({ color: "#9AA5B0", roughness: 0.66, metalness: 0.48, flatShading: true });
    const oreCopper = new THREE.MeshStandardMaterial({ color: "#B8764C", roughness: 0.70, metalness: 0.40, flatShading: true });
    const oreRock = new THREE.MeshStandardMaterial({ color: "#857D71", roughness: 0.88, metalness: 0.12, flatShading: true });

    const root = new THREE.Group();

    // --- Heavy Twin-Rail Quarry Ladder Chassis ---
    for (const sx of [-0.62, 0.62]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 4.92), darkSteel);
        rail.position.set(sx, 0.74, -0.02);
        root.add(rail);
    }
    const crossFront = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.32), darkSteel);
    crossFront.position.set(0, 0.70, -2.18);
    root.add(crossFront);
    const crossMid = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.22, 0.26), darkSteel);
    crossMid.position.set(0, 0.70, -0.35);
    root.add(crossMid);
    const crossRear = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 0.32), darkSteel);
    crossRear.position.set(0, 0.74, 2.12);
    root.add(crossRear);

    // Side diesel fuel tanks slung between front & rear axles
    for (const side of [-1, 1]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.94, 10), oliveDark);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(side * 1.06, 0.74, -0.45);
        root.add(tank);
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.08, 10), darkSteel);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(side * 1.06, 0.74, -0.45);
        root.add(strap);
    }

    // --- Heavy Front Quarry Bumper, Skid Plate & Tow Hooks ---
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.34, 0.28), darkSteel);
    bumper.position.set(0, 0.78, -2.52);
    root.add(bumper);
    const hazStrip = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.14, 0.05), hazardYellow);
    hazStrip.position.set(0, 0.78, -2.67);
    root.add(hazStrip);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 0.78), darkSteel);
    skid.position.set(0, 0.56, -2.14);
    skid.rotation.x = 0.28;
    root.add(skid);

    // --- Tall Off-Highway Quarry Tyres (Front Single, Rear Dual) ---
    const wheelGroups = [];
    const buildWheel = (x, y, z, radius, width) => {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        root.add(wg);

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);

        // Chunky tread lugs around outer circumference so wheel rotation reads clearly
        const lugCount = 10;
        for (let i = 0; i < lugCount; i++) {
            const ang = (i / lugCount) * Math.PI * 2;
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.085, 0.16), tireMat);
            lug.position.set(0, Math.sin(ang) * (radius - 0.01), Math.cos(ang) * (radius - 0.01));
            lug.rotation.x = -ang;
            wg.add(lug);
        }

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 10), rimMat);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.10, 8), darkSteel);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);

        // Cross bolt lug bar so turning is unmistakable in move frame 1
        const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.11, radius * 0.62, 0.09), chromeSteel);
        wg.add(bar);

        wheelGroups.push(wg);
    };

    // Front steering axle (tall single quarry tyres)
    buildWheel(-1.18, 0.62, -1.68, 0.62, 0.44);
    buildWheel(1.18, 0.62, -1.68, 0.62, 0.44);
    // Heavy rear drive axle (wide dual quarry tyres)
    buildWheel(-1.02, 0.68, 1.32, 0.68, 0.40);
    buildWheel(-1.46, 0.68, 1.32, 0.68, 0.40);
    buildWheel(1.02, 0.68, 1.32, 0.68, 0.40);
    buildWheel(1.46, 0.68, 1.32, 0.68, 0.40);

    // Axles
    const frontAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.28, 8), darkSteel);
    frontAxle.rotation.z = Math.PI / 2;
    frontAxle.position.set(0, 0.62, -1.68);
    root.add(frontAxle);
    const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.66, 8), darkSteel);
    rearAxle.rotation.z = Math.PI / 2;
    rearAxle.position.set(0, 0.68, 1.32);
    root.add(rearAxle);
    const diffBall = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), darkSteel);
    diffBall.position.set(0, 0.68, 1.32);
    root.add(diffBall);

    // --- Short Snub Riveted Bonnet (-Z North) & Front Mudguards ---
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.88, 1.24), oliveMain);
    bonnet.position.set(0, 1.34, -1.80);
    root.add(bonnet);
    const bonnetTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 1.22), oliveLight);
    bonnetTop.position.set(0, 1.82, -1.80);
    root.add(bonnetTop);

    // Vertical radiator grille slats
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.72, 0.10), darkSteel);
    grilleBox.position.set(0, 1.34, -2.42);
    root.add(grilleBox);
    for (let i = -3; i <= 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.12), midSteel);
        slat.position.set(i * 0.14, 1.34, -2.44);
        root.add(slat);
    }

    // Flat heavy front quarry fenders + hooded twin headlamps
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 1.38), oliveDark);
        fender.position.set(side * 1.12, 1.34, -1.70);
        root.add(fender);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.18), oliveDark);
        bezel.position.set(side * 0.94, 1.48, -2.36);
        root.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.20, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.94, 1.48, -2.38);
        root.add(lamp);
    }

    // --- Riveted Steel Driver Cab & Vertical Exhaust Stack ---
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.62, 1.12), oliveMain);
    cabLower.position.set(0, 1.38, -0.78);
    root.add(cabLower);
    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 1.04), oliveMain);
    cabUpper.position.set(0, 1.94, -0.76);
    root.add(cabUpper);

    // Thick-framed split flat glass windscreen
    for (const sx of [-0.46, 0.46]) {
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.08), visorGlass);
        glass.position.set(sx, 1.96, -1.27);
        root.add(glass);
    }
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.10), darkSteel);
    divider.position.set(0, 1.96, -1.28);
    root.add(divider);
    for (const side of [-1, 1]) {
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.62), visorGlass);
        sideWin.position.set(side * 0.96, 1.96, -0.78);
        root.add(sideWin);
    }

    // Cab roof & amber beacon
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.10, 1.14), oliveLight);
    cabRoof.position.set(0, 2.26, -0.76);
    root.add(cabRoof);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.16, 10), beaconAmber);
    beacon.position.set(0.68, 2.38, -0.68);
    root.add(beacon);

    // Vertical diesel exhaust stack behind cab (starboard side)
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.56, 8), darkSteel);
    stack.position.set(1.16, 1.78, -0.34);
    root.add(stack);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.72, 8), midSteel);
    shield.position.set(1.16, 1.58, -0.34);
    root.add(shield);

    // Subtle UN pale-blue team stripe across bonnet crown & cab doors
    const bonnetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.16), unBlue);
    bonnetStripe.position.set(0, 1.91, -1.80);
    markTeam(bonnetStripe);
    root.add(bonnetStripe);
    for (const side of [-1, 1]) {
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.92), unBlue);
        doorStripe.position.set(side * 1.04, 1.48, -0.78);
        markTeam(doorStripe);
        root.add(doorStripe);
    }

    // --- Rear Tail Lamps & Tipper Hinge Brackets ---
    for (const sx of [-0.74, 0.74]) {
        const hingeBracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.30), darkSteel);
        hingeBracket.position.set(sx, 0.96, 2.18);
        root.add(hingeBracket);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), taillightMat);
        tail.position.set(sx * 1.15, 0.80, 2.28);
        root.add(tail);
    }

    // --- Twin Telescoping Hydraulic Lift Rams (locked onto tipper underside) ---
    const ramPivotLeft = new THREE.Group();
    const ramPivotRight = new THREE.Group();
    ramPivotLeft.position.set(-0.56, 0.82, 0.08);
    ramPivotRight.position.set(0.56, 0.82, 0.08);
    root.add(ramPivotLeft, ramPivotRight);

    const ramInner = [];
    for (const rp of [ramPivotLeft, ramPivotRight]) {
        const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.62, 8), darkSteel);
        outer.position.set(0, 0.31, 0);
        rp.add(outer);
        const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 1.0, 8), chromeSteel);
        inner.position.set(0, 0.5, 0);
        rp.add(inner);
        ramInner.push(inner);
    }

    // ==========================================================
    // DEEP OPEN V-SHAPED RIVETED QUARRY TIPPER BODY (Hinged at Rear)
    // ==========================================================
    const tipperPivot = new THREE.Group();
    tipperPivot.position.set(0, 1.04, 2.18); // rear hinge pin
    root.add(tipperPivot);

    // Local coordinates relative to hinge (0, 1.04, 2.18): body spans z = -2.36 (front) .. +0.46 (rear chute)
    // Tapered V-shaped lower floor trough
    const floorCenter = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 2.86), bedInterior);
    floorCenter.position.set(0, 0.08, -0.96);
    tipperPivot.add(floorCenter);

    for (const side of [-1, 1]) {
        // Slanted V-bed lower flare panels
        const vSide = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 2.86), oliveDark);
        vSide.position.set(side * 0.96, 0.34, -0.96);
        vSide.rotation.z = side * 0.64;
        tipperPivot.add(vSide);

        // Tall vertical riveted upper side wall (forms classic wide quarry tub)
        const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.88, 2.88), oliveMain);
        upperWall.position.set(side * 1.28, 0.96, -0.96);
        tipperPivot.add(upperWall);

        // Heavy external vertical stiffener ribs along flanks
        for (const rz of [-2.12, -1.36, -0.60, 0.16]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.90, 0.14), oliveDark);
            rib.position.set(side * 1.38, 0.96, rz);
            tipperPivot.add(rib);
        }

        // Top heavy lip rail
        const lipRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 2.94), oliveLight);
        lipRail.position.set(side * 1.28, 1.44, -0.96);
        tipperPivot.add(lipRail);

        // Bold UN pale-blue team-coloured flank plate between stiffener ribs
        const teamPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 1.98), unBlue);
        teamPanel.position.set(side * 1.38, 1.00, -0.98);
        markTeam(teamPanel);
        tipperPivot.add(teamPanel);
    }

    // Front headboard bulkhead wall
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.36, 0.18), oliveDark);
    frontWall.position.set(0, 0.78, -2.32);
    tipperPivot.add(frontWall);

    // Classic quarry rock-shield visor canopy extending forward over the driver cab!
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 1.34), oliveLight);
    canopy.position.set(0, 1.46, -2.92);
    canopy.rotation.x = 0.08;
    tipperPivot.add(canopy);
    // Hollow pale-blue perimeter trim on rock-shield visor canopy (never solid roof slab)
    for (const sz of [-3.54, -2.30]) {
        const trimX = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.08, 0.14), unBlue);
        trimX.position.set(0, 1.54, sz);
        markTeam(trimX);
        tipperPivot.add(trimX);
    }
    for (const sx of [-1.30, 1.30]) {
        const trimZ = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.18), unBlue);
        trimZ.position.set(sx, 1.54, -2.92);
        markTeam(trimZ);
        tipperPivot.add(trimZ);
    }
    // Canopy gusset braces
    for (const side of [-1, 1]) {
        const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.92), oliveDark);
        gusset.position.set(side * 1.24, 1.24, -2.68);
        gusset.rotation.x = -0.35;
        tipperPivot.add(gusset);
    }

    // Sloped scow-end rear dump chute (open top, no tailgate needed on quarry rock dumpers!)
    const rearChute = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 0.62), bedInterior);
    rearChute.position.set(0, 0.24, 0.56);
    rearChute.rotation.x = -0.46;
    tipperPivot.add(rearChute);

    // --- Quarry Ore Load Stages Inside Tipper (rock/iron/copper ore — NEVER crystal!) ---
    const oreHalf = new THREE.Group();
    const oreFull = new THREE.Group();
    const oreSliding = new THREE.Group();
    tipperPivot.add(oreHalf, oreFull, oreSliding);

    const addBoulder = (group, x, y, z, rx, ry, rz, mat) => {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), mat);
        b.scale.set(rx, ry, rz);
        b.position.set(x, y, z);
        b.rotation.set(x * 1.7 + z, z * 1.3, y * 1.1);
        group.add(b);
    };

    // Half load (ore mounds covering lower V-bed)
    const halfSpec = [
        [0, 0.46, -1.10, 0.88, 0.36, 0.98, oreRock],
        [-0.48, 0.56, -0.78, 0.44, 0.28, 0.42, oreIron],
        [0.44, 0.52, -1.42, 0.42, 0.26, 0.40, oreSteel],
        [0.10, 0.62, -0.96, 0.36, 0.24, 0.34, oreCopper],
        [-0.22, 0.48, -1.62, 0.38, 0.24, 0.36, oreIron],
        [0.36, 0.46, -0.46, 0.38, 0.22, 0.36, oreRock]
    ];
    for (const s of halfSpec) addBoulder(oreHalf, ...s);

    // Full heaped load (overflowing above tipper rim)
    const fullSpec = [
        [0, 0.72, -1.04, 1.02, 0.52, 1.18, oreRock],
        [-0.56, 0.98, -1.18, 0.46, 0.34, 0.44, oreSteel],
        [0.54, 0.94, -0.84, 0.44, 0.34, 0.42, oreIron],
        [0.02, 1.32, -1.06, 0.54, 0.36, 0.52, oreIron],
        [-0.28, 1.24, -1.58, 0.42, 0.30, 0.40, oreCopper],
        [0.32, 1.22, -0.48, 0.40, 0.28, 0.38, oreSteel],
        [-0.12, 1.18, -0.36, 0.38, 0.28, 0.36, oreRock],
        [0.34, 1.18, -1.66, 0.38, 0.26, 0.36, oreRock],
        [0.04, 1.48, -1.02, 0.34, 0.24, 0.32, oreCopper],
        [-0.52, 0.88, -0.42, 0.34, 0.24, 0.34, oreSteel]
    ];
    for (const s of fullSpec) addBoulder(oreFull, ...s);

    // Sliding tail-dump ore chunks for unload frame 1
    const slideSpec = [
        [0, 0.48, -0.18, 0.76, 0.34, 0.78, oreRock],
        [-0.42, 0.62, 0.38, 0.36, 0.26, 0.38, oreSteel],
        [0.38, 0.56, 0.52, 0.32, 0.24, 0.34, oreCopper],
        [0.08, 0.70, 0.08, 0.40, 0.28, 0.40, oreIron],
        [-0.20, 0.42, 0.78, 0.26, 0.20, 0.28, oreIron]
    ];
    for (const s of slideSpec) addBoulder(oreSliding, ...s);

    function setTipperAngle(rad) {
        tipperPivot.rotation.x = rad;
        // Exact pivot-to-underside geometry: hinge at (0, 1.04, 2.18), ram base at (0, 0.82, 0.08)
        const arm = 2.10;
        const dy = (1.04 - 0.82) + arm * Math.sin(rad);
        const dz = arm * (1 - Math.cos(rad));
        const len = Math.max(0.22, Math.hypot(dy, dz));
        const tilt = Math.atan2(dz, dy);
        for (const rp of [ramPivotLeft, ramPivotRight]) {
            rp.rotation.x = tilt;
        }
        for (const ri of ramInner) {
            ri.scale.y = len;
            ri.position.y = len * 0.5;
        }
    }

    function applyPose(anim, frameIdx) {
        oreHalf.visible = false;
        oreFull.visible = false;
        oreSliding.visible = false;
        setTipperAngle(0);

        const wheelRot = (anim === "move" && frameIdx % 2 === 1) ? 0.55 : 0.0;
        for (const wg of wheelGroups) {
            wg.rotation.x = wheelRot;
        }

        if (anim === "load") {
            if (frameIdx === 1) oreHalf.visible = true;
            else if (frameIdx >= 2) oreFull.visible = true;
        } else if (anim === "unload") {
            if (frameIdx === 0) {
                oreFull.visible = true;
                setTipperAngle(0.05);
            } else if (frameIdx === 1) {
                oreSliding.visible = true;
                setTipperAngle(0.42);
            } else {
                setTipperAngle(0.76);
            }
        } else {
            // idle / move / fire / death show a steady working half-heaped ore load
            oreHalf.visible = true;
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
