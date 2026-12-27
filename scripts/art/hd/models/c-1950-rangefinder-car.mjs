/**
 * Faction C 1950s GEC Rangefinder Recon Car (GC-V08, sprite id `c-1950-rangefinder-car`, like `scout`).
 * Period look (Mowag 4x4 armoured reconnaissance cars of the early 1950s):
 * brisk four-wheel sloped armoured scout car in crisp alpine slate-ivory and
 * olive-grey steel, 4 knobby wheels spinning on move, sloped riveted glacis
 * with twin headlamps and armoured driver vision shutters, rear spare wheel
 * and louvered engine deck, twin flank chemical-sniffer intake tubes in
 * stainless steel and brass, clean team-marked glacis/flank stripes and an
 * open-ended cupola waist band.
 * Turret layer: compact observation cupola carrying wide horizontal
 * stereoscopic rangefinder ears with brass-rimmed blue-grey optical lenses,
 * roof periscope and whip aerial. Unarmed scout: subtle optical tilt and warm
 * amber survey indicator dot on fire/scan (no weapon flash).
 * No Cherenkovite cyan glow or bare copper at Tier 1.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2151, seamCount: 3, rivetDensity: 0.6, wear: 0.36 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2152, seamCount: 2, rivetDensity: 0.4, wear: 0.28 });
    const slateSteel = materials.createArmorMaterial("#5A6266", { seed: 2153, seamCount: 2, rivetDensity: 0.6, wear: 0.46 });
    const darkSteel = materials.createMetalMaterial("#2E343A", { seed: 2154, roughness: 0.52, metalness: 0.72 });
    const stainless = materials.createMetalMaterial("#C8D0D6", { seed: 2155, roughness: 0.38, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2156, roughness: 0.36, metalness: 0.78 });
    const lensMat = materials.createGlassMaterial("#6B93AB");
    const slitMat = materials.createArmorMaterial("#1C2428", { seed: 2157, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const scanLampMat = materials.createEmissiveMaterial("#FFD26E", 2.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Tub, Axles & 4 Wide Knobby 4x4 Wheels ---
    const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.38, 3.68), slateSteel);
    lowerTub.position.set(0, 0.58, 0.02);
    hull.add(lowerTub);

    const treadMeshes = [];
    const wheelGroups = [];
    for (const wz of [-1.24, 1.16]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.88, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.44, wz);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.94, 0.44, wz);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.34, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.06, 0.075), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.425, Math.sin(ang) * 0.425);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 12), ivoryMain);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.40, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Sloped Armoured Mowag Body Hull (Slate-Ivory) ---
    const hullMain = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 2.74), ivoryMain);
    hullMain.position.set(0, 1.08, 0.14);
    hull.add(hullMain);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 2.54), ivoryLight);
    upperDeck.position.set(0, 1.46, 0.12);
    hull.add(upperDeck);

    // Sloped front armoured glacis & nose bumper (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.48, 1.18), ivoryLight);
    glacis.position.set(0, 1.06, -1.36);
    glacis.rotation.x = 0.36;
    hull.add(glacis);

    const frontBeak = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.26, 0.44), slateSteel);
    frontBeak.position.set(0, 0.78, -1.86);
    hull.add(frontBeak);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.16, 0.18), darkSteel);
    bumper.position.set(0, 0.66, -2.06);
    hull.add(bumper);

    // Armoured driver vision slits & twin headlamps
    for (const sx of [-0.40, 0.40]) {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.08), slitMat);
        visor.position.set(sx, 1.38, -0.98);
        visor.rotation.x = 0.28;
        hull.add(visor);
    }
    for (const sx of [-0.74, 0.74]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.15, 0.14), slateSteel);
        bezel.position.set(sx, 0.98, -1.88);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 0.98, -1.90);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 0.98, 1.62);
        hull.add(tail);
    }

    // Rear engine louvers & spare wheel slung on sloped tail
    const rearSlope = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.56, 0.42), slateSteel);
    rearSlope.position.set(0, 1.04, 1.56);
    rearSlope.rotation.x = -0.34;
    hull.add(rearSlope);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.07, 0.72), darkSteel);
    grille.position.set(0, 1.56, 0.96);
    hull.add(grille);

    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.20, 12), darkSteel);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.08, 1.82);
    hull.add(spareTire);

    // Flank wheel fenders
    for (const side of [-1, 1]) {
        const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.98), slateSteel);
        fFender.position.set(side * 0.98, 0.92, -1.24);
        hull.add(fFender);
        const rFender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.98), slateSteel);
        rFender.position.set(side * 0.98, 0.92, 1.16);
        hull.add(rFender);

        // Twin stainless & brass chemical-sniffer intake tubes along forward cheeks
        const snifferPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.24, 8), stainless);
        snifferPipe.rotation.x = Math.PI / 2;
        snifferPipe.position.set(side * 1.02, 1.18, -0.78);
        hull.add(snifferPipe);
        const snifferNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.042, 0.16, 8), brass);
        snifferNozzle.rotation.x = Math.PI / 2;
        snifferNozzle.position.set(side * 1.02, 1.18, -1.44);
        hull.add(snifferNozzle);
    }

    // --- Team-Marked Stripes on Glacis & Hull Flanks (added AFTER base hull) ---
    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.42), ivoryLight);
    glacisStripe.position.set(0, 1.24, -1.42);
    glacisStripe.rotation.x = 0.36;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    for (const side of [-1, 1]) {
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 1.24), ivoryLight);
        flankStripe.position.set(side * 0.99, 1.22, 0.22);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // Cupola mounting collar
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.10, 16), darkSteel);
    race.position.set(0, 1.56, -0.06);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Compact cupola + wide stereoscopic rangefinder ears)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Rounded armoured observation cupola
    const cupolaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.44, 16), ivoryMain);
    cupolaBase.position.set(0, 0.22, 0);
    turret.add(cupolaBase);

    const cupolaRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.10, 16), slateSteel);
    cupolaRoof.position.set(0, 0.48, 0);
    turret.add(cupolaRoof);

    // Open-ended team-marked cupola waist band (no hidden cylinder caps!)
    const cBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.555, 0.585, 0.13, 16, 1, true),
        ivoryLight
    );
    cBand.position.set(0, 0.18, 0);
    markTeam(cBand);
    turret.add(cBand);

    // Hatch, periscope hood & whip radio aerial
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.08, 10), ivoryLight);
    hatch.position.set(-0.08, 0.56, 0.12);
    turret.add(hatch);

    const periscope = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), darkSteel);
    periscope.position.set(0.16, 0.58, -0.14);
    turret.add(periscope);

    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.92, 6), darkSteel);
    aerial.position.set(-0.36, 0.92, 0.28);
    turret.add(aerial);

    // Signature wide horizontal stereoscopic rangefinder ears (pivots subtly on scan)
    const rfPivot = new THREE.Group();
    rfPivot.position.set(0, 0.34, -0.24);
    turret.add(rfPivot);

    const rfBar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.02, 12), stainless);
    rfBar.rotation.z = Math.PI / 2;
    rfPivot.add(rfBar);

    // Central armoured rangefinder collar bridge
    const rfCenter = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.24), slateSteel);
    rfPivot.add(rfCenter);

    for (const side of [-1, 1]) {
        const earPod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.28), ivoryLight);
        earPod.position.set(side * 0.98, 0, -0.04);
        rfPivot.add(earPod);

        const brassRing = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 10), brass);
        brassRing.rotation.x = Math.PI / 2;
        brassRing.position.set(side * 0.98, 0, -0.18);
        rfPivot.add(brassRing);

        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 10), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.98, 0, -0.22);
        rfPivot.add(lens);
    }

    // Warm amber survey lock indicator lamp (visible on scan/fire col 1, no weapon flash)
    const scanLamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), scanLampMat);
    scanLamp.position.set(0.16, 0.68, -0.14);
    scanLamp.visible = false;
    turret.add(scanLamp);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.56, -0.06),
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                rfPivot.rotation.x = colIdx === 1 ? -0.12 : 0.0;
                scanLamp.visible = colIdx === 1;
            }
        }
    };
}
