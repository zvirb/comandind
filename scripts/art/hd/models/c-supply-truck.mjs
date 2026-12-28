/**
 * Faction C 1950s GEC Propellant Bowser (GC-U31, sprite id `c-supply-truck`, role `supply-truck`).
 * Period look (1947-1956 fast six-wheeled Swiss Saurer-style tank lorry; 1x harvester size):
 * - Alpine slate-ivory cab & chassis over Gotthard-granite lower frame with 6 sturdy wheels
 *   (no legs, Q54), twin windscreens, Swiss headlamps, brass horn, hollow `markTeam` roof collar.
 * - Horizontal riveted stainless-and-ivory pressurized propellant tank with brass clamping hoops,
 *   pressure-relief domes, brass dial gauges, and GT09 blue sight-tubes (bright blue when full,
 *   dim `#223442` when `empty`, NEVER green!).
 * - Enamelled side clean-energy battery bank cabinet (`#485852`) with brass terminals, rear twin
 *   pressurized propellant drums (removed when `empty`), and metered hose & power-cable reels.
 * - Strictly unarmed (`muzzles: []`), NO bare copper (Tier 1), NO Tesla coils/domes/lightning.
 * - Faction C `idle` has 2 frames (`fps: 4`): NEVER toggle cargo or hoses across `idle` frames 0 and 1!
 * - Animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`, `supply: 2`, `empty: 1`):
 *   - `idle` (2) / `move` (2): full blue sight-tubes, rear drums loaded, hose & cable coiled/stowed.
 *   - `supply` (2): metered propellant hose & braided power cable extended cleanly on starboard side.
 *   - `empty` (1): sight-tubes dimmed, rear propellant drums removed.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 3151, seamCount: 3, rivetDensity: 0.50, wear: 0.28 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 3152, seamCount: 2, rivetDensity: 0.35, wear: 0.22 });
    const granite = materials.createArmorMaterial("#666C70", { seed: 3153, seamCount: 2, rivetDensity: 0.55, wear: 0.36 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 3154, seamCount: 2, rivetDensity: 0.45, wear: 0.32 });
    const enamelBox = materials.createArmorMaterial("#485852", { seed: 3155, seamCount: 1, rivetDensity: 0.14, wear: 0.26 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3156, roughness: 0.26, metalness: 0.84 });
    const darkSteel = materials.createMetalMaterial("#3A4147", { seed: 3157, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3158, roughness: 0.32, metalness: 0.82 });
    const tireMat = materials.createArmorMaterial("#353B41", { seed: 3159, seamCount: 0, rivetDensity: 0, wear: 0.48 });
    const teamStripeMat = materials.createArmorMaterial("#C8CFD4", { seed: 3160, seamCount: 1, rivetDensity: 0.10, wear: 0.20 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: "#282E34", roughness: 0.85, metalness: 0.10 });
    const cableMat = new THREE.MeshStandardMaterial({ color: "#3A5268", roughness: 0.65, metalness: 0.25 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.52 });
    const dialFace = new THREE.MeshStandardMaterial({ color: "#EAE4D3", roughness: 0.50, metalness: 0.0 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.65);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.05);

    // GT09 Blue Cherenkovite sight-glass materials (strictly blue, NEVER green!)
    const sightOff = new THREE.MeshStandardMaterial({
        color: "#223442",
        emissive: "#0A3A66",
        emissiveIntensity: 0.16,
        roughness: 0.22,
        metalness: 0.28
    });
    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.6);

    const root = new THREE.Group();

    // --- Chassis Frame & Bumpers ---
    for (const sx of [-0.50, 0.50]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 4.46), granite);
        rail.position.set(sx, 0.48, 0.04);
        root.add(rail);
    }
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, 0.22), stainless);
    frontBumper.position.set(0, 0.52, -2.20);
    root.add(frontBumper);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 0.18), granite);
    rearBumper.position.set(0, 0.48, 2.28);
    root.add(rearBumper);

    // --- Six Sturdy Swiss Tank-Lorry Wheels (no legs, Q54) ---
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
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.06, 0.10), tireMat);
            lug.position.set(0, Math.sin(ang) * (radius - 0.01), Math.cos(ang) * (radius - 0.01));
            lug.rotation.x = -ang;
            wg.add(lug);
        }
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 10), ivoryMain);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, width + 0.09, 8), stainless);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
        wheelGroups.push(wg);
    };
    for (const wz of [-1.48, 0.56, 1.56]) {
        buildWheel(-0.92, 0.44, wz, 0.44, 0.28);
        buildWheel(0.92, 0.44, wz, 0.44, 0.28);
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.82, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.44, wz);
        root.add(axle);
    }

    // --- Forward Swiss Saurer-Style Bonnet & Cab (-Z North) ---
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 1.04), ivoryMain);
    bonnet.position.set(0, 0.98, -1.58);
    root.add(bonnet);
    const bonnetTop = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 1.00), ivoryHi);
    bonnetTop.position.set(0, 1.32, -1.58);
    root.add(bonnetTop);
    // Horizontal Swiss chrome grille bars & front headlamps
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.44, 0.08), darkSteel);
    grille.position.set(0, 0.94, -2.10);
    root.add(grille);
    for (const gy of [0.82, 0.94, 1.06]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.045, 0.10), stainless);
        slat.position.set(0, gy, -2.12);
        root.add(slat);
    }
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 1.08), granite);
        fender.position.set(side * 0.84, 0.92, -1.48);
        root.add(fender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.78, 1.02, -2.06);
        root.add(lamp);
        const bStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.90), teamStripeMat);
        bStripe.position.set(side * 0.61, 1.08, -1.58);
        markTeam(bStripe);
        root.add(bStripe);
    }

    // Cab body, twin windscreens, brass horn & hollow team-colour roof collar
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.56, 0.98), ivoryMain);
    cabLower.position.set(0, 1.04, -0.64);
    root.add(cabLower);
    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.48, 0.90), ivoryHi);
    cabUpper.position.set(0, 1.54, -0.62);
    root.add(cabUpper);
    for (const sx of [-0.36, 0.36]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.30, 0.07), opticalGlass);
        win.position.set(sx, 1.56, -1.07);
        root.add(win);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.48), opticalGlass);
        sWin.position.set(side * 0.82, 1.56, -0.62);
        root.add(sWin);
        const dStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.80), teamStripeMat);
        dStripe.position.set(side * 0.88, 1.12, -0.64);
        markTeam(dStripe);
        root.add(dStripe);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 0.96), slateRoof);
    cabRoof.position.set(0, 1.82, -0.62);
    root.add(cabRoof);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.26, 8), brass);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0.46, 1.92, -0.78);
    root.add(horn);
    for (const sz of [-1.05, -0.19]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.10), teamStripeMat);
        tx.position.set(0, 1.89, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.78, 0.78]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.76), teamStripeMat);
        tz.position.set(sx, 1.89, -0.62);
        markTeam(tz);
        root.add(tz);
    }

    // --- Pressurized Propellant Tank + Side Clean-Energy Battery Bank (+Z South) ---
    const bedDeck = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.14, 2.38), granite);
    bedDeck.position.set(0, 0.72, 1.08);
    root.add(bedDeck);
    for (const sx of [-0.66, 0.66]) {
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.10, 8), taillightMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(sx, 0.68, 2.30);
        root.add(tail);
    }

    // Horizontal riveted stainless pressurized tank
    const tankCradle = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.26, 1.56), slateRoof);
    tankCradle.position.set(0, 0.90, 0.80);
    root.add(tankCradle);
    const pTank = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.52, 16), stainless);
    pTank.rotation.x = Math.PI / 2;
    pTank.position.set(0, 1.44, 0.80);
    root.add(pTank);
    for (const cz of [0.04, 1.56]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), ivoryHi);
        cap.scale.set(1, 1, 0.34);
        cap.position.set(0, 1.44, cz);
        root.add(cap);
    }
    for (const rz of [0.36, 0.80, 1.24]) {
        const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.585, 0.585, 0.07, 16), brass);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(0, 1.44, rz);
        root.add(hoop);
    }
    // Tank top dome & team band
    const valveDome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.20, 10), brass);
    valveDome.position.set(0, 2.06, 0.80);
    root.add(valveDome);
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.62), teamStripeMat);
    topBand.position.set(0, 2.01, 0.32);
    markTeam(topBand);
    root.add(topBand);

    // Side armored GT09 blue sight-tubes (bright blue full, dim in `empty`)
    const sightMeshes = [];
    for (const side of [-1, 1]) {
        const sg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.72), sightBlue);
        sg.position.set(side * 0.58, 1.44, 0.80);
        root.add(sg);
        sightMeshes.push(sg);
    }

    // Port-side enamelled clean-energy battery bank cabinet + brass dial meter
    const battBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 1.18), enamelBox);
    battBox.position.set(-0.78, 1.00, 0.80);
    root.add(battBox);
    for (const bz of [0.44, 0.80, 1.16]) {
        const term = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 6), brass);
        term.position.set(-0.78, 1.26, bz);
        root.add(term);
    }
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.05, 10), dialFace);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(0.60, 1.62, 1.32);
    root.add(dial);

    // Rear pressurized propellant drums (visible when full / idle / move / supply, hidden in `empty`)
    const rearDrums = new THREE.Group();
    root.add(rearDrums);
    for (const sx of [-0.42, 0.42]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 12), ivoryMain);
        drum.position.set(sx, 1.15, 1.98);
        rearDrums.add(drum);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.12, 8), brass);
        cap.position.set(sx, 1.56, 1.98);
        rearDrums.add(cap);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.08, 12), sightBlue);
        band.position.set(sx, 1.22, 1.98);
        rearDrums.add(band);
    }

    // --- Metered Hose & Braided Power-Cable Reels (starboard side) ---
    const reelsStowed = new THREE.Group();
    const linesOut = new THREE.Group();
    root.add(reelsStowed, linesOut);
    const hoseReel = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.05, 6, 12), hoseMat);
    hoseReel.rotation.y = Math.PI / 2;
    hoseReel.position.set(0.84, 1.06, 0.56);
    const cableReel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 6, 12), cableMat);
    cableReel.rotation.y = Math.PI / 2;
    cableReel.position.set(0.84, 1.06, 1.08);
    reelsStowed.add(hoseReel, cableReel);

    // Compact extended propellant hose + blue power cable (kept tight for 0 clipped cells!)
    const hDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.80, 8), hoseMat);
    hDrop.rotation.z = -0.82;
    hDrop.position.set(1.16, 1.22, 0.56);
    const hReach = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.56, 8), hoseMat);
    hReach.rotation.z = Math.PI / 2;
    hReach.position.set(1.56, 0.90, 0.56);
    const hNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.068, 0.22, 8), brass);
    hNoz.rotation.z = -1.15;
    hNoz.position.set(1.88, 0.82, 0.56);
    linesOut.add(hDrop, hReach, hNoz);

    const cDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.78, 8), cableMat);
    cDrop.rotation.z = -0.84;
    cDrop.position.set(1.14, 1.20, 1.08);
    const cReach = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.52, 8), cableMat);
    cReach.rotation.z = Math.PI / 2;
    cReach.position.set(1.52, 0.88, 1.08);
    const cPlug = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), brass);
    cPlug.position.set(1.82, 0.86, 1.08);
    linesOut.add(cDrop, cReach, cPlug);

    function applyPose(anim, frameIdx) {
        const isEmpty = anim === "empty";
        const isSupply = anim === "supply";

        rearDrums.visible = !isEmpty;
        for (const sg of sightMeshes) {
            sg.material = isEmpty ? sightOff : sightBlue;
        }
        reelsStowed.visible = !isSupply;
        linesOut.visible = isSupply;

        // Faction C `idle` has 2 frames (`fps: 4`) — keep completely static across both frames!
        const wheelRot = (anim === "move" && frameIdx % 2 === 1) ? 0.52 : 0.0;
        for (const wg of wheelGroups) wg.rotation.x = wheelRot;

        if (isSupply) {
            linesOut.position.y = frameIdx % 2 === 1 ? -0.05 : 0.0;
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
