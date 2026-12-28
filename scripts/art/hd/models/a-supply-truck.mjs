/**
 * Faction A 1950s UNCC Fuel Bowser (GA-U31, sprite id `a-supply-truck`, role `supply-truck`).
 * Period look (1947-1956 six-wheeled army diesel fuel tank lorry; 1x harvester size):
 * - Heavy riveted olive-drab 6x6 chassis (single front steering axle + twin rear drive axles).
 * - Snub bonnet (-Z North) with radiator grille slats, bumper, twin hooded headlamps, vertical
 *   exhaust stack, and enclosed steel cab with recessed glass windscreen & hollow UN blue trim.
 * - Large riveted oval/cylindrical diesel tank body with a crisp bold RED fuel hazard stripe,
 *   brass top fill domes/hatches, side walkways, and glowing amber/clear fuel sight-gauge tubes.
 * - Twin rear hose reels with dark rubber diesel hoses & brass fuelling nozzles.
 * - Strictly unarmed (`muzzles: []`).
 * - Animations (`idle: 1`, `move: 2`, `fire: 2`, `death: 3`, `supply: 2`, `empty: 1`):
 *   - `idle` (1) / `move` (2): hoses stowed neatly on rear reels; sight-gauge full; wheels turn.
 *   - `supply` (2): rear fuelling hoses & brass nozzles extend/unspool outward to refuel vehicles.
 *   - `empty` (1): empty dark sight-gauge tubes, flat stowed reels, dimmed beacon.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#666D50", { seed: 3101, seamCount: 3, rivetDensity: 0.78, wear: 0.48 });
    const oliveLight = materials.createArmorMaterial("#7A8261", { seed: 3102, seamCount: 2, rivetDensity: 0.60, wear: 0.40 });
    const oliveDark = materials.createArmorMaterial("#464B37", { seed: 3103, seamCount: 2, rivetDensity: 0.55, wear: 0.54 });
    const redHazard = materials.createArmorMaterial("#C43026", { seed: 3104, seamCount: 1, rivetDensity: 0.10, wear: 0.36 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 3105, seamCount: 1, rivetDensity: 0.12, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#282C31", { seed: 3106, roughness: 0.56, metalness: 0.70 });
    const midSteel = materials.createMetalMaterial("#626A70", { seed: 3107, roughness: 0.42, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#C6A04E", { seed: 3108, roughness: 0.32, metalness: 0.82 });
    const tireMat = materials.createArmorMaterial("#2C3136", { seed: 3109, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: "#1E2226", roughness: 0.84, metalness: 0.08 });
    const visorGlass = new THREE.MeshStandardMaterial({ color: "#344E5E", roughness: 0.18, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.4);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const fuelFullMat = materials.createEmissiveMaterial("#F09822", 1.15);
    const fuelEmptyMat = new THREE.MeshStandardMaterial({ color: "#32363A", roughness: 0.25, metalness: 0.30 });

    const root = new THREE.Group();

    // --- Heavy 6x6 Ladder Chassis ---
    for (const sx of [-0.52, 0.52]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 4.78), darkSteel);
        rail.position.set(sx, 0.62, 0.02);
        root.add(rail);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.26, 0.24), darkSteel);
    bumper.position.set(0, 0.66, -2.38);
    root.add(bumper);
    const bumRed = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.10, 0.05), redHazard);
    bumRed.position.set(0, 0.66, -2.51);
    root.add(bumRed);

    // --- Six Tall Off-Road Army Wheels (1 front steer + 2 rear drive axles) ---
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
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.07, 0.12), tireMat);
            lug.position.set(0, Math.sin(ang) * (radius - 0.01), Math.cos(ang) * (radius - 0.01));
            lug.rotation.x = -ang;
            wg.add(lug);
        }
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 10), oliveDark);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, radius * 0.60, 0.07), midSteel);
        wg.add(bar);
        wheelGroups.push(wg);
    };

    for (const wz of [-1.62, 0.72, 1.72]) {
        buildWheel(-0.98, 0.48, wz, 0.48, 0.34);
        buildWheel(0.98, 0.48, wz, 0.48, 0.34);
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.94, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.48, wz);
        root.add(axle);
    }

    // --- Short Snub Bonnet, Grille & Enclosed Cab (-Z North) ---
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 1.06), oliveMain);
    bonnet.position.set(0, 1.12, -1.78);
    root.add(bonnet);
    const bonnetTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 1.04), oliveLight);
    bonnetTop.position.set(0, 1.52, -1.78);
    root.add(bonnetTop);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.08), darkSteel);
    grille.position.set(0, 1.12, -2.31);
    root.add(grille);
    for (let i = -2; i <= 2; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.50, 0.10), midSteel);
        slat.position.set(i * 0.16, 1.12, -2.33);
        root.add(slat);
    }
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 1.16), oliveDark);
        fender.position.set(side * 0.94, 1.08, -1.66);
        root.add(fender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.84, 1.22, -2.24);
        root.add(lamp);
    }

    // Enclosed steel cab
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.58, 1.06), oliveMain);
    cabLower.position.set(0, 1.16, -0.82);
    root.add(cabLower);
    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.52, 0.98), oliveMain);
    cabUpper.position.set(0, 1.70, -0.80);
    root.add(cabUpper);
    for (const sx of [-0.40, 0.40]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.07), visorGlass);
        win.position.set(sx, 1.72, -1.29);
        root.add(win);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.54), visorGlass);
        sWin.position.set(side * 0.84, 1.72, -0.80);
        root.add(sWin);
        // UN blue door team stripe
        const doorTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.82), unBlue);
        doorTeam.position.set(side * 0.90, 1.24, -0.82);
        markTeam(doorTeam);
        root.add(doorTeam);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.09, 1.06), oliveLight);
    cabRoof.position.set(0, 1.99, -0.80);
    root.add(cabRoof);
    for (const sz of [-1.29, -0.31]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 0.11), unBlue);
        tx.position.set(0, 2.05, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.82, 0.82]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.88), unBlue);
        tz.position.set(sx, 2.05, -0.80);
        markTeam(tz);
        root.add(tz);
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.15, 10), beaconAmber);
    beacon.position.set(0.56, 2.11, -0.74);
    root.add(beacon);

    // Exhaust stack behind cab
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.38, 8), darkSteel);
    stack.position.set(0.98, 1.56, -0.32);
    root.add(stack);

    // --- Large Riveted Diesel Tank Body with Bold RED Fuel Hazard Stripe ---
    const tankGroup = new THREE.Group();
    tankGroup.position.set(0, 1.56, 0.96);
    root.add(tankGroup);

    // Flat side cradles supporting tank
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 2.52), oliveDark);
    cradle.position.set(0, -0.72, 0);
    tankGroup.add(cradle);

    // Elliptical riveted tank barrel
    const tankBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 2.48, 16), oliveMain);
    tankBarrel.rotation.x = Math.PI / 2;
    tankBarrel.scale.set(1.16, 1.0, 0.86);
    tankGroup.add(tankBarrel);

    // End caps
    for (const ez of [-1.24, 1.24]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 10), oliveLight);
        cap.scale.set(1.16, 0.86, 0.28);
        cap.position.set(0, 0, ez);
        tankGroup.add(cap);
    }

    // Bold RED fuel hazard stripe encircling waist (open-ended cylinder!)
    const redBand = new THREE.Mesh(new THREE.CylinderGeometry(0.865, 0.865, 0.56, 18, 1, true), redHazard);
    redBand.rotation.x = Math.PI / 2;
    redBand.scale.set(1.16, 1.0, 0.86);
    redBand.position.set(0, 0, 0.14);
    tankGroup.add(redBand);

    // UN pale-blue team-coloured band forward of the red hazard stripe (open-ended cylinder!)
    const teamBand = new THREE.Mesh(new THREE.CylinderGeometry(0.862, 0.862, 0.42, 18, 1, true), unBlue);
    teamBand.rotation.x = Math.PI / 2;
    teamBand.scale.set(1.16, 1.0, 0.86);
    teamBand.position.set(0, 0, -0.64);
    markTeam(teamBand);
    tankGroup.add(teamBand);

    // Top steel walkway catwalk & twin brass manhole fill domes
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 2.28), darkSteel);
    catwalk.position.set(0, 0.74, 0);
    tankGroup.add(catwalk);
    for (const dz of [-0.62, 0.54]) {
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.18, 10), brass);
        dome.position.set(0, 0.86, dz);
        tankGroup.add(dome);
        const capLid = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 8), redHazard);
        capLid.position.set(0, 0.96, dz);
        tankGroup.add(capLid);
    }

    // Side fuel sight-gauge glass tubes (amber-lit when full, dark when empty!)
    const gaugeMats = [];
    for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.16), brass);
        frame.position.set(side * 1.00, 0.04, 0.78);
        tankGroup.add(frame);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.44, 8), fuelFullMat);
        tube.position.set(side * 1.04, 0.04, 0.78);
        tankGroup.add(tube);
        gaugeMats.push(tube);
        // Side hose/equipment rail tray
        const tray = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 2.28), oliveDark);
        tray.position.set(side * 1.02, -0.56, 0);
        tankGroup.add(tray);
    }

    // --- Rear Hose Reel Cabinet & Extendable Fuelling Hoses ---
    const reelCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.76, 0.48), oliveDark);
    reelCabinet.position.set(0, 1.06, 2.28);
    root.add(reelCabinet);
    for (const sx of [-0.46, 0.46]) {
        // Big hose reel drum
        const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 12), hoseMat);
        reel.rotation.z = Math.PI / 2;
        reel.position.set(sx, 1.08, 2.48);
        root.add(reel);
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.05, 12), redHazard);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(sx + (sx < 0 ? -0.17 : 0.17), 1.08, 2.48);
        root.add(flange);
        // Tail lamps
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.08), taillightMat);
        tail.position.set(sx * 1.65, 0.76, 2.52);
        root.add(tail);
    }

    // Deployable refuelling hoses + brass nozzles (visible in `supply` animation!)
    const supplyHoses = new THREE.Group();
    root.add(supplyHoses);
    for (const side of [-1, 1]) {
        const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.96, 8), hoseMat);
        seg1.rotation.z = Math.PI / 2;
        seg1.position.set(side * 0.92, 0.86, 2.48);
        supplyHoses.add(seg1);
        const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.54, 8), hoseMat);
        seg2.rotation.x = 0.88;
        seg2.position.set(side * 1.38, 0.64, 2.60);
        supplyHoses.add(seg2);
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.24, 8), brass);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(side * 1.38, 0.46, 2.82);
        supplyHoses.add(nozzle);
    }

    function applyPose(anim, frameIdx) {
        supplyHoses.visible = false;
        const wheelRot = (anim === "move" && frameIdx % 2 === 1) ? 0.52 : 0.0;
        for (const wg of wheelGroups) {
            wg.rotation.x = wheelRot;
        }

        const isEmpty = anim === "empty";
        for (const gm of gaugeMats) {
            gm.material = isEmpty ? fuelEmptyMat : fuelFullMat;
        }
        beaconAmber.emissiveIntensity = isEmpty ? 0.4 : (anim === "supply" && frameIdx % 2 === 1 ? 2.4 : 1.4);

        if (anim === "supply") {
            supplyHoses.visible = true;
            supplyHoses.scale.set(1.0 + frameIdx * 0.06, 1.0, 1.0 + frameIdx * 0.04);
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
