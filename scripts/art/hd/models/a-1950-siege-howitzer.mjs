/**
 * Faction A 1950s UNCC Siege Howitzer (GA-V12, sprite id `a-1950-siege-howitzer`, like `artillery`).
 * Period look (M44 / M53 155 mm self-propelled howitzers, 1951-1956): wide riveted olive-drab
 * (`#5F664B`) tracked chassis with forward louvered engine deck and offset driver cupola,
 * tall boxy rear armoured gun house (`+Z`) with partially open-top crew bay and racked brass-banded
 * 155 mm shells, heavy rear earth-digging recoil spade on twin hydraulic struts, and a short fat
 * elevated (~28 deg) 155 mm howitzer barrel with twin equilibrator cylinders and slotted muzzle
 * brake. Targeted hollow pale UN blue (`#6FB1E4`) `markTeam` trim strips on track fenders and
 * gun-house side brows (never filling roofs).
 * Artillery pipeline rule: `role === "artillery"` without `layers.turret` exports `layers: { hull }`.
 * `render-hd-units.mjs` passes `colIdx = 0` (idle), `0`/`1` (move), `2` (fire f0), `3` (fire f1):
 * tread/wheel animation runs only on `colIdx === 1`; `colIdx === 2` plants the spade, recoils the
 * barrel, and shows the heavy muzzle blast; `colIdx === 3` shows partial recovery + propellant smoke.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#5F664B", { seed: 3121, seamCount: 3, rivetDensity: 0.72, wear: 0.54 });
    const oliveDark = materials.createArmorMaterial("#434836", { seed: 3122, seamCount: 2, rivetDensity: 0.65, wear: 0.62 });
    const oliveLight = materials.createArmorMaterial("#737B5C", { seed: 3123, seamCount: 2, rivetDensity: 0.45, wear: 0.42 });
    const unBlue = materials.createArmorMaterial(pal.accent || "#6FB1E4", { seed: 3124, seamCount: 1, rivetDensity: 0.08, wear: 0.24 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 3125, roughness: 0.52, metalness: 0.76 });
    const gunSteel = materials.createMetalMaterial("#565E57", { seed: 3126, roughness: 0.38, metalness: 0.74 });
    const shinySteel = materials.createMetalMaterial("#C2C9CE", { seed: 3127, roughness: 0.26, metalness: 0.86 });
    const brass = materials.createMetalMaterial("#C49E48", { seed: 3128, seamCount: 0, roughness: 0.32, metalness: 0.82 });
    const bayDark = new THREE.MeshStandardMaterial({ color: "#1B1E1B", roughness: 0.96, metalness: 0.08 });
    const headlampMat = materials.createEmissiveMaterial("#FFF0B8", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const flashCoreMat = materials.createEmissiveMaterial("#FFF7CC", 3.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E18", 2.7);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#A8A49B",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.68
    });

    const treadMatA = materials.createTreadMaterial(0.0, "#232629");
    const treadMatB = materials.createTreadMaterial(0.5, "#232629");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const treadMeshes = [];
    const wheelGroups = [];

    // ==============================================
    // 1. WIDE TRACKED CHASSIS (z: -2.14 .. +2.02)
    // ==============================================
    const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.56, 4.02), oliveDark);
    lowerTub.position.set(0, 0.52, -0.06);
    hull.add(lowerTub);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.34, 4.06), oliveMain);
    upperDeck.position.set(0, 0.94, -0.06);
    hull.add(upperDeck);

    // Track runs, sprockets & 6 road wheels per side
    for (const side of [-1, 1]) {
        const tx = side * 1.06;

        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.66, 3.66), treadMatA);
        belt.position.set(tx, 0.42, -0.06);
        hull.add(belt);
        treadMeshes.push(belt);

        for (const [hz, hr] of [[-1.88, 0.30], [1.76, 0.30]]) {
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 0.46, 12), treadMatA);
            cap.rotation.z = Math.PI / 2;
            cap.position.set(tx, 0.46, hz);
            hull.add(cap);
            treadMeshes.push(cap);

            const wg = new THREE.Group();
            wg.position.set(tx, 0.46, hz);
            hull.add(wg);
            wheelGroups.push(wg);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.52, hr * 0.52, 0.49, 10), oliveDark);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
            const lug = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.055, 0.08), shinySteel);
            lug.position.set(0, hr * 0.35, 0);
            wg.add(lug);
        }

        for (let wz = -1.42; wz <= 1.38; wz += 0.56) {
            const rwg = new THREE.Group();
            rwg.position.set(side * 1.08, 0.28, wz);
            hull.add(rwg);
            wheelGroups.push(rwg);
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.48, 10), oliveDark);
            wheel.rotation.z = Math.PI / 2;
            rwg.add(wheel);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.50, 8), darkSteel);
            rim.rotation.z = Math.PI / 2;
            rwg.add(rim);
        }

        // Track fenders + targeted hollow pale UN blue skirt trim
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 4.18), oliveLight);
        fender.position.set(tx, 0.80, -0.06);
        hull.add(fender);

        const fenderTeam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 3.68), unBlue);
        fenderTeam.position.set(side * 1.31, 0.94, -0.06);
        markTeam(fenderTeam);
        hull.add(fenderTeam);

        // Front headlamps & rear tail lamps
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.10, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.92, 1.12, -2.06);
        hull.add(lamp);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.08), taillightMat);
        tail.position.set(side * 0.96, 0.96, 1.98);
        hull.add(tail);
    }

    // Sloped forward glacis, louvered engine deck & travel lock (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.34, 0.54), oliveLight);
    glacis.position.set(0, 0.90, -2.02);
    glacis.rotation.x = 0.44;
    hull.add(glacis);

    for (let lz = -1.68; lz <= -0.78; lz += 0.22) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.045, 0.10), darkSteel);
        louver.position.set(0.24, 1.12, lz);
        hull.add(louver);
    }
    const driverCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 10), oliveLight);
    driverCupola.position.set(-0.78, 1.16, -1.28);
    hull.add(driverCupola);
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.96, 8), darkSteel);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(1.06, 1.16, -1.22);
    hull.add(muffler);
    // Folded front gun travel-lock bracket
    const lockBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.10), darkSteel);
    lockBase.position.set(0, 1.16, -1.94);
    hull.add(lockBase);

    // ==============================================
    // 2. BOXY REAR ARMOURED GUN HOUSE (+Z South, M44 open-top crew bay)
    // ==============================================
    const houseX = 2.38;
    const houseFloor = new THREE.Mesh(new THREE.BoxGeometry(houseX, 0.12, 1.98), bayDark);
    houseFloor.position.set(0, 1.12, 0.92);
    hull.add(houseFloor);

    // Side & rear armoured walls enclosing recessed crew bay
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.94, 1.98), oliveMain);
        wall.position.set(side * (houseX * 0.5 - 0.09), 1.56, 0.92);
        hull.add(wall);

        const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 1.92), oliveLight);
        bevel.position.set(side * (houseX * 0.5 - 0.06), 2.02, 0.92);
        hull.add(bevel);

        // Targeted hollow pale UN blue brow stripe on gun-house flanks
        const browTeam = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 1.72), unBlue);
        browTeam.position.set(side * (houseX * 0.5 + 0.025), 1.80, 0.92);
        markTeam(browTeam);
        hull.add(browTeam);
    }

    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(houseX, 0.86, 0.16), oliveDark);
    rearWall.position.set(0, 1.52, 1.84);
    hull.add(rearWall);
    const rearDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.07), oliveLight);
    rearDoor.position.set(0, 1.48, 1.93);
    hull.add(rearDoor);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(houseX, 0.96, 0.24), oliveMain);
    frontWall.position.set(0, 1.57, 0.02);
    hull.add(frontWall);
    // Partial front roof hood leaving rear crew bay visibly recessed
    const roofHood = new THREE.Mesh(new THREE.BoxGeometry(houseX, 0.10, 0.78), oliveDark);
    roofHood.position.set(0, 2.04, 0.30);
    hull.add(roofHood);
    // Rear roof whip aerial
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.92, 5), darkSteel);
    aerial.position.set(-0.98, 2.48, 0.54);
    hull.add(aerial);

    // Racked brass-banded 155 mm shells peeking inside open rear gun bay
    for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
            const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.52, 8), oliveLight);
            shell.position.set(side * 0.72, 1.48, 1.12 + k * 0.22);
            hull.add(shell);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.08, 8), brass);
            band.position.set(side * 0.72, 1.62, 1.12 + k * 0.22);
            hull.add(band);
        }
    }

    // Commander cupola ring atop front-right gun house
    const cmdCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.16, 12), oliveLight);
    cmdCupola.position.set(0.68, 2.15, 0.34);
    hull.add(cmdCupola);

    // ==============================================
    // 3. HEAVY REAR EARTH-DIGGING RECOIL SPADE (+Z South)
    // ==============================================
    const spadeGroup = new THREE.Group();
    spadeGroup.position.set(0, 0.72, 2.00);
    spadeGroup.rotation.x = -0.26; // slightly tucked while driving
    hull.add(spadeGroup);

    for (const sx of [-0.72, 0.72]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.62), darkSteel);
        arm.position.set(sx, -0.06, 0.26);
        arm.rotation.x = 0.42;
        spadeGroup.add(arm);
    }
    const spadeBeam = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.46, 0.12), darkSteel);
    spadeBeam.position.set(0, -0.22, 0.52);
    spadeBeam.rotation.x = 0.30;
    spadeGroup.add(spadeBeam);
    const spadeLip = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.11, 0.14), shinySteel);
    spadeLip.position.set(0, -0.44, 0.58);
    spadeGroup.add(spadeLip);

    // ==============================================
    // 4. HIGH-ANGLE 155 MM HOWITZER BARREL (+28 deg, recoil + blast + smoke)
    // ==============================================
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.64, 0.36), oliveDark);
    mantlet.position.set(0, 1.56, -0.14);
    hull.add(mantlet);

    const elevGroup = new THREE.Group();
    elevGroup.position.set(0, 1.58, -0.18);
    elevGroup.rotation.x = 0.48; // +27.5 deg skyward around +X for a -Z barrel
    hull.add(elevGroup);

    // Fixed cradle & twin hydro-pneumatic equilibrators
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.78), darkSteel);
    cradle.position.set(0, -0.06, -0.34);
    elevGroup.add(cradle);
    for (const ex of [-0.26, 0.26]) {
        const eq = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.88, 10), gunSteel);
        eq.rotation.x = Math.PI / 2;
        eq.position.set(ex, 0.14, -0.36);
        elevGroup.add(eq);
    }

    // Recoiling barrel assembly
    const barrelSlide = new THREE.Group();
    elevGroup.add(barrelSlide);

    const tubeRear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 0.96, 14), gunSteel);
    tubeRear.rotation.x = Math.PI / 2;
    tubeRear.position.set(0, 0, -0.78);
    barrelSlide.add(tubeRear);

    const tubeFwd = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.14, 0.92, 14), gunSteel);
    tubeFwd.rotation.x = Math.PI / 2;
    tubeFwd.position.set(0, 0, -1.52);
    barrelSlide.add(tubeFwd);

    // Flared slotted muzzle brake + bore
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), shinySteel);
    brake.position.set(0, 0, -2.02);
    barrelSlide.add(brake);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 10), bayDark);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(0, 0, -2.13);
    barrelSlide.add(bore);

    // Muzzle flash (colIdx === 2)
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0, -2.22);
    flashGroup.visible = false;
    elevGroup.add(flashGroup);
    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.92, 9), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.36);
    flashGroup.add(fCone);

    // Propellant smoke puff (colIdx === 3)
    const smokeGroup = new THREE.Group();
    smokeGroup.position.set(0, 0.06, -2.18);
    smokeGroup.visible = false;
    elevGroup.add(smokeGroup);
    const s1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), smokeMat);
    s1.position.set(0, 0.08, -0.10);
    smokeGroup.add(s1);
    const s2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), smokeMat);
    s2.position.set(0.22, 0.22, -0.26);
    smokeGroup.add(s2);
    const s3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), smokeMat);
    s3.position.set(-0.20, 0.16, -0.20);
    smokeGroup.add(s3);

    return {
        root,
        layers: { hull },
        markers: {
            muzzles: [new THREE.Vector3(0, 2.48, -1.96)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName !== "hull") return;
            const moving = colIdx === 1;
            const mat = moving ? treadMatB : treadMatA;
            for (const m of treadMeshes) m.material = mat;
            const spin = moving ? 0.38 : 0;
            for (const wg of wheelGroups) wg.rotation.x = -spin;

            if (colIdx === 2) {
                barrelSlide.position.z = 0.28;
                spadeGroup.rotation.x = 0.22;
                spadeGroup.position.y = 0.64;
                flashGroup.visible = true;
                smokeGroup.visible = false;
            } else if (colIdx === 3) {
                barrelSlide.position.z = 0.12;
                spadeGroup.rotation.x = 0.14;
                spadeGroup.position.y = 0.66;
                flashGroup.visible = false;
                smokeGroup.visible = true;
            } else {
                barrelSlide.position.z = 0;
                spadeGroup.rotation.x = -0.26;
                spadeGroup.position.y = 0.72;
                flashGroup.visible = false;
                smokeGroup.visible = false;
            }
        }
    };
}
