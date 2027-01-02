/**
 * Faction B 1950s NALF Generator Trailer (GB-V34, sprite id `b-1950-generator-trailer`, like `apc`).
 * Period look (story panel 4.5b; 1940s surplus army lighting sets and towed diesel
 * generators): small sun-faded sand-olive utility lorry towing a two-wheeled trailer
 * via a steel A-frame drawbar. The trailer carries a dented, louvered olive diesel
 * generator under a 4-post sun-bleached canvas canopy roof (rolled-up side flaps so
 * louvers, dial panel and exhaust stack remain readable), oil-stain grime patches,
 * a rusted fuel drum lashed to the side rack, and a prominent wooden cable drum wound
 * with thick black cable at the back. Unarmed support vehicle: `layers: { hull, fx }`,
 * `markers: { muzzles: [] }` (amber load lamp + diesel exhaust puff on `fx` col 1).
 * No faith symbols, no smooth composite armour.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const lorryFade = materials.createArmorMaterial("#9B8B6E", { seed: 1621, seamCount: 2, rivetDensity: 0.35, wear: 0.62 });
    const lorryOlive = materials.createArmorMaterial("#6D6A56", { seed: 1622, seamCount: 2, rivetDensity: 0.40, wear: 0.58 });
    const genOlive = materials.createArmorMaterial("#586148", { seed: 1623, seamCount: 3, rivetDensity: 0.75, wear: 0.64 });
    const genDent = materials.createArmorMaterial("#454C39", { seed: 1624, seamCount: 1, rivetDensity: 0.35, wear: 0.72 });
    const canvasTop = materials.createArmorMaterial("#C8B998", { seed: 1625, seamCount: 2, rivetDensity: 0, wear: 0.52 });
    const woodDeck = materials.createArmorMaterial("#7D5B39", { seed: 1626, seamCount: 3, rivetDensity: 0, wear: 0.60 });
    const woodDrum = materials.createArmorMaterial("#916E44", { seed: 1627, seamCount: 2, rivetDensity: 0.20, wear: 0.55 });
    const rustDrum = materials.createArmorMaterial("#7E4930", { seed: 1628, seamCount: 2, rivetDensity: 0.25, wear: 0.74 });
    const oilStain = materials.createArmorMaterial("#2A2621", { seed: 1629, seamCount: 0, rivetDensity: 0, wear: 0.85 });
    const cableRubber = materials.createArmorMaterial("#1C1F24", { seed: 1630, seamCount: 0, rivetDensity: 0, wear: 0.35 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1631, seamCount: 1, rivetDensity: 0, wear: 0.34 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1632, roughness: 0.56, metalness: 0.72 });
    const sootSteel = materials.createMetalMaterial("#212427", { seed: 1633, roughness: 0.80, metalness: 0.42 });
    const brass = materials.createMetalMaterial("#BA974E", { seed: 1634, roughness: 0.38, metalness: 0.78 });
    const dialFace = materials.createArmorMaterial("#EAE3CF", { seed: 1635, seamCount: 0, rivetDensity: 0, wear: 0.16 });
    const glassMat = materials.createArmorMaterial("#2B3D46", { seed: 1636, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const strapMat = materials.createArmorMaterial("#3C3830", { seed: 1637, seamCount: 0, rivetDensity: 0, wear: 0.58 });
    const smokeMat = materials.createArmorMaterial("#CECCC4", { seed: 1638, seamCount: 0, rivetDensity: 0, wear: 0.40 });
    const headlampMat = materials.createEmissiveMaterial("#FFF0B8", 1.65);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const amberLampMat = materials.createEmissiveMaterial("#FFB338", 2.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#22262A");
    const treadMatB = materials.createTreadMaterial(0.5, "#22262A");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const treadMeshes = [];
    const wheelGroups = [];

    function addWheel(x, y, z, radius, width, rimMat) {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        hull.add(wg);
        wheelGroups.push(wg);

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), treadMatA);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);
        treadMeshes.push(tire);

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width + 0.02, 12), rimMat);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, width + 0.045, 8), darkSteel);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);

        // Visible bolted lug bar so rotation reads on move frames
        const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.032, 0.04, 0.055), brass);
        lug.position.set(0, radius * 0.40, 0);
        wg.add(lug);
    }

    // ==============================================
    // 1. SMALL FADED LORRY TRACTOR (z: -2.32 .. +0.16)
    // ==============================================
    const lorryFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 2.34), darkSteel);
    lorryFrame.position.set(0, 0.36, -1.08);
    hull.add(lorryFrame);

    for (const zAx of [-1.76, -0.34]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.56, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.33, zAx);
        hull.add(axle);
        for (const side of [-1, 1]) {
            addWheel(side * 0.72, 0.33, zAx, 0.33, 0.21, lorryOlive);
        }
    }

    // Pressed-steel front bumper & tow shackle
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.13, 0.13), darkSteel);
    frontBumper.position.set(0, 0.44, -2.28);
    hull.add(frontBumper);

    // Front mudguards, running boards & round headlamps
    for (const side of [-1, 1]) {
        const fArch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.74), lorryOlive);
        fArch.position.set(side * 0.68, 0.71, -1.76);
        hull.add(fArch);
        const fLip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.22), lorryOlive);
        fLip.position.set(side * 0.68, 0.62, -2.18);
        fLip.rotation.x = 0.60;
        hull.add(fLip);

        const step = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.68), darkSteel);
        step.position.set(side * 0.66, 0.46, -1.06);
        hull.add(step);

        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.10, 10), darkSteel);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.56, 0.80, -2.12);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.56, 0.80, -2.14);
        hull.add(lamp);
    }

    // Short rounded faded bonnet (-Z)
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.48, 0.80), lorryFade);
    bonnet.position.set(0, 0.82, -1.80);
    hull.add(bonnet);

    const bonnetTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.50, 0.52, 0.80, 12, 1, false, 0, Math.PI),
        lorryFade
    );
    bonnetTop.rotation.z = Math.PI / 2;
    bonnetTop.rotation.y = Math.PI / 2;
    bonnetTop.scale.set(0.24, 1.0, 1.0);
    bonnetTop.position.set(0, 1.06, -1.80);
    hull.add(bonnetTop);

    // Slatted radiator grille & small NALF nose flash
    const radBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.08), darkSteel);
    radBox.position.set(0, 0.82, -2.21);
    hull.add(radBox);
    for (let i = -3; i <= 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.10), lorryOlive);
        slat.position.set(i * 0.095, 0.82, -2.22);
        hull.add(slat);
    }
    const noseTeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.06), teamRed);
    noseTeam.position.set(0, 1.09, -2.18);
    markTeam(noseTeam);
    hull.add(noseTeam);

    // Faded canvas-topped cab (z: -1.40 .. -0.66)
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.62, 0.74), lorryFade);
    cabLower.position.set(0, 0.84, -1.03);
    hull.add(cabLower);

    // Upper cab bulkhead, split windscreen pillars & rear cab frame
    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.44, 0.10), lorryOlive);
    cabBack.position.set(0, 1.36, -0.71);
    hull.add(cabBack);
    const cabRearWin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.12), glassMat);
    cabRearWin.position.set(0, 1.38, -0.71);
    hull.add(cabRearWin);

    for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), lorryOlive);
        pillar.position.set(side * 0.62, 1.36, -1.36);
        hull.add(pillar);

        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.68), teamRed);
        doorStripe.position.set(side * 0.695, 0.90, -1.03);
        markTeam(doorStripe);
        hull.add(doorStripe);

        const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.03), darkSteel);
        mirrorArm.position.set(side * 0.74, 1.24, -1.32);
        hull.add(mirrorArm);
        const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.10), darkSteel);
        mirrorHead.position.set(side * 0.82, 1.24, -1.32);
        hull.add(mirrorHead);
    }
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.08), lorryOlive);
    centerPost.position.set(0, 1.36, -1.36);
    hull.add(centerPost);
    for (const wx of [-0.30, 0.30]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.06), glassMat);
        pane.position.set(wx, 1.36, -1.35);
        hull.add(pane);
    }

    // Soft arched canvas cab roof (not team-filled)
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.10, 0.78), canvasTop);
    cabRoof.position.set(0, 1.60, -1.03);
    hull.add(cabRoof);
    const cabCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.76, 12, 1, false, 0, Math.PI),
        canvasTop
    );
    cabCrown.rotation.z = Math.PI / 2;
    cabCrown.rotation.y = Math.PI / 2;
    cabCrown.scale.set(0.16, 1.0, 1.0);
    cabCrown.position.set(0, 1.64, -1.03);
    hull.add(cabCrown);

    // Stubby wooden utility rear bed on tractor (z: -0.66 .. +0.12)
    const bedDeck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.78), woodDeck);
    bedDeck.position.set(0, 0.56, -0.27);
    hull.add(bedDeck);
    for (const side of [-1, 1]) {
        const bedWall = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.78), lorryOlive);
        bedWall.position.set(side * 0.68, 0.76, -0.27);
        hull.add(bedWall);
        const bedTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.72), teamRed);
        bedTrim.position.set(side * 0.685, 0.87, -0.27);
        markTeam(bedTrim);
        hull.add(bedTrim);
    }
    const bedFront = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 0.07), lorryOlive);
    bedFront.position.set(0, 0.76, -0.63);
    hull.add(bedFront);
    const bedTail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.06), woodDeck);
    bedTail.position.set(0, 0.72, 0.10);
    hull.add(bedTail);

    // Oil stains on tractor bed & rusted fuel drum lashed to side rack (+X)
    const bedOil = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.42), oilStain);
    bedOil.position.set(-0.18, 0.63, -0.24);
    hull.add(bedOil);

    // Toolbox / spare jerrycan on port side of bed
    const toolBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.48), genOlive);
    toolBox.position.set(-0.34, 0.75, -0.28);
    hull.add(toolBox);
    const spareCan = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.28), rustDrum);
    spareCan.position.set(0.08, 0.79, -0.34);
    hull.add(spareCan);

    // Prominent rusted steel fuel drum lashed upright to starboard side rack
    const drumRack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.50), darkSteel);
    drumRack.position.set(0.76, 0.60, -0.26);
    hull.add(drumRack);
    const sideDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.62, 12), rustDrum);
    sideDrum.position.set(0.74, 0.94, -0.26);
    hull.add(sideDrum);
    for (const dy of [0.76, 0.94, 1.12]) {
        const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.035, 12), darkSteel);
        hoop.position.set(0.74, dy, -0.26);
        hull.add(hoop);
    }
    const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), brass);
    drumCap.position.set(0.80, 1.26, -0.22);
    hull.add(drumCap);
    // Twin dark lashing straps tying fuel drum to bed side
    for (const sy of [0.85, 1.06]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.44), strapMat);
        strap.position.set(0.64, sy, -0.26);
        hull.add(strap);
    }

    // ==============================================
    // 2. A-FRAME DRAWBAR HITCH (z: +0.10 .. +0.62)
    // ==============================================
    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 8), lorryOlive);
    pintle.position.set(0, 0.44, 0.16);
    hull.add(pintle);
    const hitchRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 6, 10), brass);
    hitchRing.rotation.x = Math.PI / 2;
    hitchRing.position.set(0, 0.46, 0.19);
    hull.add(hitchRing);

    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.68), lorryOlive);
        arm.position.set(side * 0.25, 0.46, 0.40);
        arm.rotation.y = side * -0.54;
        hull.add(arm);
    }
    const hitchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.24), lorryFade);
    hitchPlate.position.set(0, 0.47, 0.48);
    hull.add(hitchPlate);
    const hitchBrace = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.10), darkSteel);
    hitchBrace.position.set(0, 0.46, 0.56);
    hull.add(hitchBrace);
    // Folded front stand leg under drawbar (matches panel 4.5b)
    const standLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 6), darkSteel);
    standLeg.rotation.x = 1.15;
    standLeg.position.set(0, 0.34, 0.34);
    hull.add(standLeg);
    // Looping black feeder cable + brass coupling plug over hitch
    const hitchCable = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.034, 6, 12, Math.PI), cableRubber);
    hitchCable.rotation.y = Math.PI / 2;
    hitchCable.rotation.z = Math.PI;
    hitchCable.position.set(-0.20, 0.58, 0.38);
    hull.add(hitchCable);

    // ==============================================
    // 3. TWO-WHEELED DIESEL GENERATOR TRAILER (z: +0.56 .. +2.36)
    // ==============================================
    const trDeck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 1.72), darkSteel);
    trDeck.position.set(0, 0.46, 1.44);
    hull.add(trDeck);

    // Single trailer axle & 2 spinning wheels + curved mudguards
    const trAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.62, 8), darkSteel);
    trAxle.rotation.z = Math.PI / 2;
    trAxle.position.set(0, 0.35, 1.24);
    hull.add(trAxle);

    for (const side of [-1, 1]) {
        addWheel(side * 0.78, 0.35, 1.24, 0.35, 0.23, genOlive);

        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.80), genOlive);
        guard.position.set(side * 0.78, 0.74, 1.24);
        hull.add(guard);
        const guardTeam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.64), teamRed);
        guardTeam.position.set(side * 0.92, 0.74, 1.24);
        markTeam(guardTeam);
        hull.add(guardTeam);

        // Rear drop tail-light bracket & reflector
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.07), taillightMat);
        tail.position.set(side * 0.52, 0.48, 2.31);
        hull.add(tail);
    }
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.11, 0.10), darkSteel);
    rearBumper.position.set(0, 0.42, 2.30);
    hull.add(rearBumper);

    // Heavy oil stains on trailer deck under generator
    const trOil1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.025, 0.88), oilStain);
    trOil1.position.set(0.04, 0.54, 1.12);
    hull.add(trOil1);

    // Dented boxy louvered olive diesel generator (panel 4.5b)
    const genBody = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.82, 0.98), genOlive);
    genBody.position.set(0, 0.95, 1.14);
    hull.add(genBody);

    // Gently rounded radiator crown matching panel 4.5b
    const genCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.53, 0.53, 0.98, 12, 1, false, 0, Math.PI),
        genOlive
    );
    genCrown.rotation.z = Math.PI / 2;
    genCrown.rotation.y = Math.PI / 2;
    genCrown.scale.set(0.18, 1.0, 1.0);
    genCrown.position.set(0, 1.36, 1.14);
    hull.add(genCrown);

    // Front recessed radiator grille on generator nose
    const genRad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.08), sootSteel);
    genRad.position.set(0, 0.98, 0.64);
    hull.add(genRad);
    for (let i = -2; i <= 2; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.50, 0.095), darkSteel);
        bar.position.set(i * 0.145, 0.98, 0.635);
        hull.add(bar);
    }

    // Side cooling louvers + shallow dent patch + oil streak + brass dial panel
    for (const side of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
            const louver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.68), sootSteel);
            louver.position.set(side * 0.53, 0.82 + k * 0.13, 1.12);
            hull.add(louver);
        }
        const leak = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.24), oilStain);
        leak.position.set(side * 0.535, 0.68, 1.02);
        hull.add(leak);
    }
    const dentPlate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.28), genDent);
    dentPlate.position.set(-0.525, 1.16, 1.34);
    dentPlate.rotation.y = 0.12;
    hull.add(dentPlate);

    // Switchboard dial gauges & brass bezel box on starboard rear-ish side
    const dialBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.38), darkSteel);
    dialBox.position.set(0.54, 1.10, 1.38);
    hull.add(dialBox);
    for (const dz of [1.28, 1.46]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.04, 10), brass);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(0.59, 1.16, dz);
        hull.add(rim);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.045, 10), dialFace);
        face.rotation.z = Math.PI / 2;
        face.position.set(0.59, 1.16, dz);
        hull.add(face);
    }

    // Vertical soot-stained exhaust muffler stack sticking beside canopy
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.80, 8), sootSteel);
    exhaustPipe.position.set(-0.36, 1.66, 0.86);
    hull.add(exhaustPipe);
    const mufflerCan = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 10), sootSteel);
    mufflerCan.position.set(-0.36, 1.72, 0.86);
    hull.add(mufflerCan);
    const flapper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.025, 8), darkSteel);
    flapper.position.set(-0.36, 2.06, 0.86);
    flapper.rotation.x = -0.35;
    hull.add(flapper);

    // 4-post tubular steel frame + sun-bleached canvas roof canopy (rolled flaps)
    for (const px of [-0.62, 0.62]) {
        for (const pz of [0.64, 1.62]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.24, 6), darkSteel);
            post.position.set(px, 1.14, pz);
            hull.add(post);
        }
    }
    const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.07, 1.10), canvasTop);
    canopyTop.position.set(0, 1.76, 1.13);
    hull.add(canopyTop);
    const canopyCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.08, 12, 1, false, 0, Math.PI),
        canvasTop
    );
    canopyCrown.rotation.z = Math.PI / 2;
    canopyCrown.rotation.y = Math.PI / 2;
    canopyCrown.scale.set(0.15, 1.0, 1.0);
    canopyCrown.position.set(0, 1.79, 1.13);
    hull.add(canopyCrown);

    // Thin hollow NALF crimson team stripes along canopy eaves + rolled side valance
    for (const side of [-1, 1]) {
        const valance = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.06, 8), canvasTop);
        valance.rotation.x = Math.PI / 2;
        valance.position.set(side * 0.63, 1.69, 1.13);
        hull.add(valance);

        const eaveTrim = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 1.10), teamRed);
        eaveTrim.position.set(side * 0.655, 1.76, 1.13);
        markTeam(eaveTrim);
        hull.add(eaveTrim);
    }

    // ==============================================
    // 4. WOODEN CABLE DRUM WITH THICK BLACK CABLE (rear deck, panel 4.5b)
    // ==============================================
    const drumZ = 1.98;
    const drumY = 0.94;
    for (const side of [-1, 1]) {
        // Steel A-frame spindle cradle
        const stFront = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.07), darkSteel);
        stFront.position.set(side * 0.44, 0.76, drumZ - 0.14);
        stFront.rotation.x = -0.34;
        hull.add(stFront);
        const stRear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.07), darkSteel);
        stRear.position.set(side * 0.44, 0.76, drumZ + 0.14);
        stRear.rotation.x = 0.34;
        hull.add(stRear);

        // Weathered timber flange wheel
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.075, 16), woodDrum);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(side * 0.34, drumY, drumZ);
        hull.add(flange);

        const flangeRim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.025, 6, 16), darkSteel);
        flangeRim.rotation.y = Math.PI / 2;
        flangeRim.position.set(side * 0.34, drumY, drumZ);
        hull.add(flangeRim);

        const hubPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 8), darkSteel);
        hubPlate.rotation.z = Math.PI / 2;
        hubPlate.position.set(side * 0.36, drumY, drumZ);
        hull.add(hubPlate);
    }

    // Thick coiled black rubber power cable wound between flanges
    const cableCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.60, 16), cableRubber);
    cableCore.rotation.z = Math.PI / 2;
    cableCore.position.set(0, drumY, drumZ);
    hull.add(cableCore);
    for (let i = -3; i <= 3; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.036, 6, 16), cableRubber);
        coil.rotation.y = Math.PI / 2;
        coil.position.set(i * 0.08, drumY, drumZ);
        hull.add(coil);
    }

    // Winding crank handle & hanging feeder cable loop off rear lip
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.05), darkSteel);
    crankArm.position.set(0.47, drumY + 0.08, drumZ + 0.05);
    hull.add(crankArm);
    const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), woodDrum);
    crankGrip.rotation.z = Math.PI / 2;
    crankGrip.position.set(0.54, drumY + 0.18, drumZ + 0.05);
    hull.add(crankGrip);

    const trailingCable = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 6, 12, Math.PI), cableRubber);
    trailingCable.rotation.z = Math.PI * 0.85;
    trailingCable.position.set(-0.18, 0.62, 2.26);
    hull.add(trailingCable);

    // ==============================================
    // FX LAYER (unarmed support unit: load lamp + exhaust puff on col 1)
    // ==============================================
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    const loadLamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), amberLampMat);
    loadLamp.position.set(0.60, 1.02, 1.38);
    fx.add(loadLamp);

    const puffA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), smokeMat);
    puffA.position.set(-0.36, 2.20, 0.88);
    fx.add(puffA);
    const puffB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), smokeMat);
    puffB.position.set(-0.32, 2.38, 0.98);
    fx.add(puffB);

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
                loadLamp.visible = active;
                puffA.visible = active;
                puffB.visible = active;
            }
        }
    };
}
