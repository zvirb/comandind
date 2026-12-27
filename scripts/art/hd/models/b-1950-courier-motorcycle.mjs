/**
 * Faction B 1950s NALF Sidecar Motorcycle (GB-V08, sprite id `b-1950-courier-motorcycle`, like `scout`).
 * Period look (BMW R75 / Ural M-72 sidecar motorcycle, 1950s): low dark-slate
 * tubular motorcycle with boxer twin engine cylinders, wide handlebars and
 * round headlamp, rider in leather jacket, goggles and wrapped headscarf,
 * right-hand boat-nosed sheet-steel sidecar with spare wheel on tail deck and
 * gunner behind a pintle-mounted light MG (recoil + flash on fire). Team-marked
 * fuel tank saddle stripe and sidecar nose stripe.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const slateFrame = materials.createArmorMaterial("#3A4046", { seed: 1391, seamCount: 2, rivetDensity: 0.4, wear: 0.5 });
    const slateLight = materials.createArmorMaterial("#50575E", { seed: 1392, seamCount: 2, rivetDensity: 0.3, wear: 0.42 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1393, seamCount: 1, rivetDensity: 0, wear: 0.32 });
    const leather = materials.createArmorMaterial("#5A3A24", { seed: 1394, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const scarfMat = materials.createArmorMaterial("#CFC09E", { seed: 1395, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1396, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const khakiPannier = materials.createArmorMaterial("#7E7250", { seed: 1397, seamCount: 1, rivetDensity: 0, wear: 0.58 });
    const chrome = materials.createMetalMaterial("#B8C0C8", { seed: 1398, roughness: 0.28, metalness: 0.86 });
    const darkSteel = materials.createMetalMaterial("#2B3036", { seed: 1399, roughness: 0.52, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#B89852", { seed: 1400, roughness: 0.34, metalness: 0.78 });
    const walnut = materials.createArmorMaterial("#6B4226", { seed: 1401, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.8);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const goggleGlass = materials.createArmorMaterial("#222C30", { seed: 1402, seamCount: 0, rivetDensity: 0, wear: 0.1 });

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    const treadMeshes = [];
    const wheelGroups = [];

    function addWheel(x, z, r = 0.42, w = 0.20) {
        const wg = new THREE.Group();
        wg.position.set(x, r, z);
        hull.add(wg);
        wheelGroups.push(wg);

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), treadMatA);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);
        treadMeshes.push(tire);

        // Spoked rim look: inner dark dish + chrome outer rim ring + spokes
        const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.02, 12), chrome);
        rimOuter.rotation.z = Math.PI / 2;
        wg.add(rimOuter);

        const rimCore = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.48, r * 0.48, w + 0.035, 10), darkSteel);
        rimCore.rotation.z = Math.PI / 2;
        wg.add(rimCore);

        for (let k = 0; k < 4; k++) {
            const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, r * 0.96, 0.04), chrome);
            spoke.rotation.x = (k / 4) * Math.PI;
            wg.add(spoke);
        }

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w + 0.06, 8), darkSteel);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
    }

    const bx = -0.52;
    addWheel(bx, -1.04, 0.42, 0.19); // front bike wheel
    addWheel(bx, 1.00, 0.42, 0.22);  // rear bike wheel
    addWheel(1.06, 0.62, 0.40, 0.20); // sidecar outer wheel

    // --- Motorcycle Frame, Forks, Mudguards & Boxer Twin Engine ---
    const mainFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 1.66), darkSteel);
    mainFrame.position.set(bx, 0.56, -0.02);
    hull.add(mainFrame);

    // Front & rear rounded mudguards
    for (const wz of [-1.04, 1.00]) {
        const fender = new THREE.Mesh(
            new THREE.CylinderGeometry(0.49, 0.49, 0.28, 12, 1, false, 0, Math.PI),
            slateFrame
        );
        fender.rotation.z = Math.PI / 2;
        fender.rotation.x = Math.PI / 2;
        fender.position.set(bx, 0.44, wz);
        hull.add(fender);
    }

    // Front telescopic forks
    for (const sx of [-0.15, 0.15]) {
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.86, 8), chrome);
        fork.position.set(bx + sx, 0.78, -0.84);
        fork.rotation.x = 0.42;
        hull.add(fork);
    }

    // Boxer twin cylinders sticking out left/right + swept exhaust pipes
    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.48), darkSteel);
    engineBlock.position.set(bx, 0.52, -0.14);
    hull.add(engineBlock);
    for (const sx of [-1, 1]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.30, 8), slateLight);
        cyl.rotation.z = Math.PI / 2;
        cyl.position.set(bx + sx * 0.28, 0.52, -0.18);
        hull.add(cyl);
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.24, 8), chrome);
        exhaust.rotation.x = Math.PI / 2;
        exhaust.position.set(bx + sx * 0.26, 0.34, 0.42);
        hull.add(exhaust);
    }

    // Fuel tank + team-marked top stripe (added after tank)
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.68), slateFrame);
    tank.position.set(bx, 0.90, -0.34);
    hull.add(tank);
    const tankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.54), teamRed);
    tankStripe.position.set(bx, 1.03, -0.34);
    markTeam(tankStripe);
    hull.add(tankStripe);

    // Wide handlebars + round headlamp drum
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.96, 8), chrome);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(bx, 1.12, -0.66);
    hull.add(bar);
    const lampDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.20, 12), darkSteel);
    lampDrum.rotation.x = Math.PI / 2;
    lampDrum.position.set(bx, 1.04, -0.92);
    hull.add(lampDrum);
    const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), headlampMat);
    lampLens.rotation.x = Math.PI / 2;
    lampLens.position.set(bx, 1.04, -1.03);
    hull.add(lampLens);

    // Rear canvas saddlebag panniers & taillight
    const pannier = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.46), khakiPannier);
    pannier.position.set(bx - 0.26, 0.72, 0.88);
    hull.add(pannier);
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.08), taillightMat);
    tailLamp.position.set(bx, 0.80, 1.38);
    hull.add(tailLamp);

    // --- Rider (Leather Jacket, Goggles & Desert Headscarf) ---
    const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.42), leather);
    riderSeat.position.set(bx, 0.88, 0.24);
    hull.add(riderSeat);
    const rTorso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.34), leather);
    rTorso.position.set(bx, 1.18, 0.18);
    rTorso.rotation.x = 0.26;
    hull.add(rTorso);
    for (const sx of [-0.22, 0.22]) {
        const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.58, 8), leather);
        rArm.rotation.x = 1.24;
        rArm.position.set(bx + sx * 1.15, 1.24, -0.26);
        hull.add(rArm);
        const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.52, 8), darkSteel);
        rLeg.rotation.x = -0.35;
        rLeg.position.set(bx + sx * 0.92, 0.74, -0.02);
        hull.add(rLeg);
    }
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skinMat);
    rHead.position.set(bx, 1.56, 0.06);
    hull.add(rHead);
    const rScarf = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfMat
    );
    rScarf.position.set(bx, 1.59, 0.08);
    hull.add(rScarf);
    const rGoggles = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.10), goggleGlass);
    rGoggles.position.set(bx, 1.57, -0.11);
    hull.add(rGoggles);

    // --- Sidecar Cross-Braced Frame & Boat-Nosed Steel Tub (x = +0.52) ---
    const sxCar = 0.52;
    for (const cz of [-0.42, 0.62]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.58, 8), darkSteel);
        strut.rotation.z = Math.PI / 2;
        strut.position.set(0.26, 0.42, cz);
        hull.add(strut);
    }
    const carBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 1.52), slateFrame);
    carBody.position.set(sxCar, 0.66, 0.30);
    hull.add(carBody);

    // Pointed boat-shaped sidecar nose
    const carNose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.88, 6), slateLight);
    carNose.rotation.x = -Math.PI / 2;
    carNose.rotation.z = Math.PI / 6;
    carNose.scale.set(1.0, 1.0, 0.62);
    carNose.position.set(sxCar, 0.64, -0.86);
    hull.add(carNose);

    // Team-marked racing stripe down sidecar nose & flanks (added after base tub)
    const carStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 1.46), teamRed);
    carStripe.position.set(sxCar, 0.90, -0.26);
    markTeam(carStripe);
    hull.add(carStripe);

    const sideBand = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.14, 1.08), teamRed);
    sideBand.position.set(sxCar, 0.68, 0.24);
    markTeam(sideBand);
    hull.add(sideBand);

    // Sidecar outer wheel fender
    const scFender = new THREE.Mesh(
        new THREE.CylinderGeometry(0.47, 0.47, 0.28, 12, 1, false, 0, Math.PI),
        slateLight
    );
    scFender.rotation.z = Math.PI / 2;
    scFender.rotation.x = Math.PI / 2;
    scFender.position.set(1.06, 0.42, 0.62);
    hull.add(scFender);

    // Spare wheel flat on rear tail deck of sidecar
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 12), darkSteel);
    spareTire.position.set(sxCar, 0.98, 0.86);
    hull.add(spareTire);
    const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.20, 10), chrome);
    spareRim.position.set(sxCar, 0.98, 0.86);
    hull.add(spareRim);

    // --- Sidecar Gunner (Seated inside open boat cockpit) ---
    const gTorso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.32), khakiPannier);
    gTorso.position.set(sxCar, 1.04, 0.20);
    hull.add(gTorso);
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skinMat);
    gHead.position.set(sxCar, 1.40, 0.16);
    hull.add(gHead);
    const gScarf = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfMat
    );
    gScarf.position.set(sxCar, 1.43, 0.18);
    hull.add(gScarf);
    const gBand = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 6, 12), teamRed);
    gBand.rotation.x = Math.PI / 2;
    gBand.position.set(sxCar, 1.49, 0.18);
    markTeam(gBand);
    hull.add(gBand);

    // Pintle post base on front rim of sidecar
    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.34, 8), darkSteel);
    pintle.position.set(sxCar, 1.06, -0.22);
    hull.add(pintle);

    // ==========================
    // TURRET LAYER (Sidecar pintle MG + recoil + muzzle flash)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.28), walnut);
    stock.position.set(0, 0.06, 0.24);
    gunGroup.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.38), darkSteel);
    receiver.position.set(0, 0.09, -0.02);
    gunGroup.add(receiver);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), brass);
    drum.position.set(0.0, 0.20, -0.04);
    gunGroup.add(drum);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.62, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.10, -0.50);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.10, -0.84);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.20);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(sxCar, 1.24, -0.22),
            muzzles: [new THREE.Vector3(0, 0.10, -0.82)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.14 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
