/**
 * Faction A 1950s UNCC Breaching Tank (GA-V10, sprite id `a-1950-breaching-tank`, like `special-1`).
 * Period look (Royal Engineers Churchill AVRE, 1947-1956): long heavy riveted olive-drab
 * (`#5F664B`) tank hull flanked by signature tall wrap-around track panniers with exposed
 * upper track cleats (animated step on move) and side escape hatches, massive front hydraulic
 * steel dozer blade with push arms and twin lift rams, a strapped bundle of timber fascine
 * logs bound with steel chains in a welded crib frame over the rear engine deck (clear of
 * 360-degree turret rotation), louvered exhaust deck, and a chunky slab-sided welded Churchill
 * turret mounting the stubby wide-mouthed 290 mm Petard spigot mortar ("flying dustbin").
 * Targeted hollow pale UN blue (`#6FB1E4`) `markTeam` trim strips on pannier shoulders, visor
 * bar, and turret brow (never filling roofs).
 * Turret layer includes mortar recoil + demolition muzzle flash on `colIdx === 1`.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#5F664B", { seed: 3011, seamCount: 3, rivetDensity: 0.85, wear: 0.56 });
    const oliveDark = materials.createArmorMaterial("#434836", { seed: 3012, seamCount: 2, rivetDensity: 0.72, wear: 0.64 });
    const oliveLight = materials.createArmorMaterial("#71795A", { seed: 3013, seamCount: 2, rivetDensity: 0.50, wear: 0.44 });
    const unBlue = materials.createArmorMaterial(pal.accent || "#6FB1E4", { seed: 3014, seamCount: 1, rivetDensity: 0.08, wear: 0.24 });
    const darkSteel = materials.createMetalMaterial("#343A40", { seed: 3015, roughness: 0.50, metalness: 0.74 });
    const bladeSteel = materials.createMetalMaterial("#687062", { seed: 3016, roughness: 0.42, metalness: 0.64 });
    const shinySteel = materials.createMetalMaterial("#C8CFD4", { seed: 3017, roughness: 0.24, metalness: 0.88 });
    const woodLogA = materials.createArmorMaterial("#805D3A", { seed: 3018, seamCount: 2, rivetDensity: 0, wear: 0.66 });
    const woodLogB = materials.createArmorMaterial("#63462B", { seed: 3019, seamCount: 2, rivetDensity: 0, wear: 0.72 });
    const logEndMat = materials.createArmorMaterial("#B69062", { seed: 3020, seamCount: 0, rivetDensity: 0, wear: 0.48 });
    const chainMat = materials.createMetalMaterial("#24282C", { seed: 3021, roughness: 0.62, metalness: 0.78 });
    const boreMat = new THREE.MeshStandardMaterial({ color: "#121518", roughness: 0.96, metalness: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF0B8", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#232629");
    const treadMatB = materials.createTreadMaterial(0.5, "#232629");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const treadMeshes = [];
    const wheelGroups = [];

    // ==============================================
    // 1. NARROW CENTRAL CHURCHILL HULL (z: -2.30 .. +2.25)
    // ==============================================
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.86, 4.46), oliveDark);
    lowerHull.position.set(0, 0.66, -0.02);
    hull.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.44, 4.24), oliveMain);
    upperHull.position.set(0, 1.28, 0.0);
    hull.add(upperHull);

    // Stepped vertical driver's glacis & slit visor (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 0.56), oliveLight);
    glacis.position.set(0, 1.12, -2.14);
    glacis.rotation.x = 0.34;
    hull.add(glacis);

    const driverVisor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.14), darkSteel);
    driverVisor.position.set(-0.34, 1.32, -2.08);
    hull.add(driverVisor);
    const hullMgBulge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 10), darkSteel);
    hullMgBulge.rotation.x = Math.PI / 2;
    hullMgBulge.position.set(0.42, 1.24, -2.14);
    hull.add(hullMgBulge);
    const hullMgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.42, 6), shinySteel);
    hullMgBarrel.rotation.x = Math.PI / 2;
    hullMgBarrel.position.set(0.42, 1.24, -2.38);
    hull.add(hullMgBarrel);

    // Small UN blue visor bar
    const noseTeam = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.07), unBlue);
    noseTeam.position.set(0, 1.48, -2.08);
    markTeam(noseTeam);
    hull.add(noseTeam);

    // Louvered rear engine deck & twin exhaust mufflers (+Z South)
    const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.10, 1.48), oliveDark);
    engineDeck.position.set(0, 1.50, 1.44);
    hull.add(engineDeck);
    for (let rz = 0.92; rz <= 1.88; rz += 0.24) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.09), darkSteel);
        louver.position.set(0, 1.56, rz);
        hull.add(louver);
    }
    for (const side of [-1, 1]) {
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.92, 10), darkSteel);
        exhaust.rotation.z = Math.PI / 2;
        exhaust.position.set(side * 0.44, 1.18, 2.28);
        hull.add(exhaust);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.08), taillightMat);
        tail.position.set(side * 0.72, 1.22, 2.24);
        hull.add(tail);

        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.10, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 1.12, 1.40, -2.24);
        hull.add(lamp);
    }

    // Recessed darkened turret ring collar (clear of fascine rack!)
    const ringGap = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.14, 20), boreMat);
    ringGap.position.set(0, 1.52, -0.34);
    hull.add(ringGap);

    // ==============================================
    // 2. TALL WRAP-AROUND CHURCHILL TRACK PANNIERS (x: ±1.14, z: -2.62 .. +2.50)
    // ==============================================
    for (const side of [-1, 1]) {
        const px = side * 1.15;

        // Heavy track belt wrapping full hull height
        const trackMain = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.08, 4.78), treadMatA);
        trackMain.position.set(px, 0.62, -0.04);
        hull.add(trackMain);
        treadMeshes.push(trackMain);

        // Rounded front & rear track horn ends (sprocket + idler arcs)
        for (const [hz, hr] of [[-2.42, 0.46], [2.36, 0.48]]) {
            const endCyl = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 0.62, 14), treadMatA);
            endCyl.rotation.z = Math.PI / 2;
            endCyl.position.set(px, 0.66, hz);
            hull.add(endCyl);
            treadMeshes.push(endCyl);

            const wg = new THREE.Group();
            wg.position.set(px, 0.66, hz);
            hull.add(wg);
            wheelGroups.push(wg);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.56, hr * 0.56, 0.65, 10), oliveDark);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
            const lug = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.10), shinySteel);
            lug.position.set(0, hr * 0.34, 0);
            wg.add(lug);
        }

        // Tall armoured side pannier skirt plate wrapping over upper track run
        const pannierSide = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.68, 4.52), oliveMain);
        pannierSide.position.set(side * 1.48, 0.90, -0.04);
        hull.add(pannierSide);

        // Signature armoured top track cover hood (slightly inset exposing outer cleats)
        const pannierTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 4.18), oliveLight);
        pannierTop.position.set(px, 1.24, -0.04);
        hull.add(pannierTop);

        // Side crew oval escape hatch panel (Churchill hallmark!)
        const escapeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.56), oliveDark);
        escapeDoor.position.set(side * 1.54, 0.90, -0.78);
        hull.add(escapeDoor);

        // Front & rear sloping mud-guard cowls
        const mudFront = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.62), oliveMain);
        mudFront.position.set(px, 1.18, -2.38);
        mudFront.rotation.x = 0.46;
        hull.add(mudFront);
        const mudRear = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.56), oliveMain);
        mudRear.position.set(px, 1.18, 2.30);
        mudRear.rotation.x = -0.44;
        hull.add(mudRear);

        // Lower bogie road wheels peeking under side pannier
        for (let wz = -1.68; wz <= 1.62; wz += 0.66) {
            const rwg = new THREE.Group();
            rwg.position.set(side * 1.46, 0.34, wz);
            hull.add(rwg);
            wheelGroups.push(rwg);
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), darkSteel);
            wheel.rotation.z = Math.PI / 2;
            rwg.add(wheel);
        }

        // Targeted hollow pale UN blue shoulder stripe along each pannier flank
        const sideTeam = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 3.66), unBlue);
        sideTeam.position.set(side * 1.545, 1.14, -0.02);
        markTeam(sideTeam);
        hull.add(sideTeam);
    }

    // ==============================================
    // 3. HEAVY HYDRAULIC FRONT DOZER BLADE (-Z North)
    // ==============================================
    const bladeGroup = new THREE.Group();
    bladeGroup.position.set(0, 0.46, -3.14);
    hull.add(bladeGroup);

    const mouldBoard = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.78, 0.16), bladeSteel);
    mouldBoard.rotation.x = -0.18;
    bladeGroup.add(mouldBoard);

    const bladeUpperLip = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.18, 0.22), bladeSteel);
    bladeUpperLip.position.set(0, 0.42, 0.12);
    bladeUpperLip.rotation.x = 0.42;
    bladeGroup.add(bladeUpperLip);

    const cutEdge = new THREE.Mesh(new THREE.BoxGeometry(3.30, 0.12, 0.20), shinySteel);
    cutEdge.position.set(0, -0.34, -0.09);
    bladeGroup.add(cutEdge);

    // Vertical gusset stiffening ribs on back of mouldboard
    for (const gx of [-1.20, -0.45, 0.45, 1.20]) {
        const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 0.26), darkSteel);
        gusset.position.set(gx, 0.0, 0.16);
        bladeGroup.add(gusset);
    }

    // Twin push arms & angled hydraulic lift rams back to panniers
    for (const side of [-1, 1]) {
        const pushArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.88), darkSteel);
        pushArm.position.set(side * 1.18, 0.40, -2.76);
        hull.add(pushArm);

        const ramCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.78, 8), darkSteel);
        ramCyl.rotation.x = 1.12;
        ramCyl.position.set(side * 0.78, 0.96, -2.42);
        hull.add(ramCyl);

        const ramPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.62, 8), shinySteel);
        ramPiston.rotation.x = 1.12;
        ramPiston.position.set(side * 0.78, 0.82, -2.74);
        hull.add(ramPiston);
    }

    // ==============================================
    // 4. STRAPPED TIMBER FASCINE LOG BUNDLE (rear deck crib, clear of turret!)
    // ==============================================
    const cribGroup = new THREE.Group();
    cribGroup.position.set(0, 1.88, 1.54);
    hull.add(cribGroup);

    // Welded steel side cradle brackets resting solidly on engine deck
    for (const cx of [-0.94, 0.94]) {
        const legF = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.10), darkSteel);
        legF.position.set(cx, -0.22, -0.34);
        legF.rotation.x = 0.24;
        cribGroup.add(legF);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.10), darkSteel);
        legR.position.set(cx, -0.22, 0.34);
        legR.rotation.x = -0.24;
        cribGroup.add(legR);
    }

    // Tight circular fascine bundle of staggered timber logs + pale cut end grains
    const logOffsets = [
        [0, 0], [0.24, 0.04], [-0.24, 0.04], [0.12, 0.22], [-0.12, 0.22],
        [0.14, -0.20], [-0.14, -0.20], [0.34, 0.20], [-0.34, 0.20],
        [0.0, 0.34], [0.0, -0.32]
    ];
    logOffsets.forEach(([lz, ly], i) => {
        const mat = i % 2 === 0 ? woodLogA : woodLogB;
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.132, 2.38, 8), mat);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, ly, lz);
        cribGroup.add(log);

        for (const ex of [-1.195, 1.195]) {
            const end = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 8), logEndMat);
            end.rotation.z = Math.PI / 2;
            end.position.set(ex, ly, lz);
            cribGroup.add(end);
        }
    });

    // Twin heavy dark-iron lashing chains binding the log bundle
    for (const sx of [-0.62, 0.62]) {
        const chain = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.042, 6, 16), chainMat);
        chain.rotation.y = Math.PI / 2;
        chain.position.set(sx, 0.01, 0);
        cribGroup.add(chain);
    }

    // ==============================================
    // 5. TURRET LAYER (Churchill welded turret + 290 mm Petard spigot mortar)
    // ==============================================
    const turret = new THREE.Group();
    root.add(turret);

    const turShell = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 1.62), oliveMain);
    turShell.position.set(0, 0.32, 0.0);
    turret.add(turShell);

    // Chamfered side cheek armour plates
    for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 1.32), oliveLight);
        cheek.position.set(side * 0.78, 0.31, -0.02);
        turret.add(cheek);

        // Smoke discharger pots on turret sides
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), darkSteel);
        pot.rotation.x = 0.55;
        pot.position.set(side * 0.84, 0.42, -0.44);
        turret.add(pot);

        // Hollow side turret team trim bar
        const turTeam = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 1.18), unBlue);
        turTeam.position.set(side * 0.86, 0.48, -0.02);
        markTeam(turTeam);
        turret.add(turTeam);
    }

    const turRoof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.50), oliveDark);
    turRoof.position.set(0, 0.66, 0.0);
    turret.add(turRoof);

    // Rear turret stowage bin (keeps clear of fascine crib!)
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.36), oliveDark);
    bustle.position.set(0, 0.28, 0.94);
    turret.add(bustle);

    // Commander cupola + loader hatch + whip aerial
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.18, 12), oliveLight);
    cupola.position.set(0.30, 0.76, 0.22);
    turret.add(cupola);
    const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.09, 10), oliveDark);
    loaderHatch.position.set(-0.34, 0.72, 0.18);
    turret.add(loaderHatch);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.05, 5), darkSteel);
    aerial.position.set(-0.56, 1.18, 0.58);
    turret.add(aerial);

    // Thick cast front Petard mantlet shield
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.50, 0.32), oliveDark);
    mantlet.position.set(0, 0.32, -0.86);
    turret.add(mantlet);

    // Recoiling stubby wide-mouthed 290 mm Petard spigot mortar ("flying dustbin")
    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.40, 0.48), darkSteel);
    cradle.position.set(0, 0.32, -1.04);
    gunGroup.add(cradle);

    const mortarTube = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 1.00, 14), bladeSteel);
    mortarTube.rotation.x = Math.PI / 2;
    mortarTube.position.set(0, 0.33, -1.44);
    gunGroup.add(mortarTube);

    const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.048, 8, 14), shinySteel);
    muzzleRing.position.set(0, 0.33, -1.92);
    gunGroup.add(muzzleRing);

    const mortarBore = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.08, 12), boreMat);
    mortarBore.rotation.x = Math.PI / 2;
    mortarBore.position.set(0, 0.33, -1.93);
    gunGroup.add(mortarBore);

    // Demolition mortar muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6C4", 3.4);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.6);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.33, -2.08);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.96, 9), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.38);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.54, -0.34),
            muzzles: [new THREE.Vector3(0, 0.33, -1.96)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.38 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.20 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
