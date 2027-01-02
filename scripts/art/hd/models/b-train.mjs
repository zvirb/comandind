import { trainCar } from "../trainCar.mjs";

/**
 * Faction B 1950s NALF Patched Goods Train (GB-U34, sprite id `b-train`, role `train`).
 * Period look (1947-1956 old faded tank engine + open timber goods wagon; ~3x1 tiles):
 * - Small, old riveted tank engine (-Z North): faded olive-slate boiler, square side water-tanks
 *   with rust-ochre workshop patches, flared smokestack with brass lip, brass steam dome,
 *   compact steel cowcatcher, rear coal bunker, enclosed cab with hollow team-colour roof collar.
 * - Coupled open timber goods wagon (+Z South): slatted wooden plank walls, vertical timber stakes,
 *   iron corner straps, team-colour flank stripes, and bogie wheels on the same track gauge (±0.54).
 * - Strictly unarmed (`muzzles: []`).
 * - Animations (`idle: 1`, `move: 2`, `fire: 2`, `death: 3`, `loaded: 2`, `armoured: 2`):
 *   - `idle` (1) / `move` (2): empty timber wagon bed; wheels & coupling rods shift + soft steam.
 *   - `loaded` (2): burlap sacks, wooden crates, oil drums, and patched canvas tarpaulin heaped in wagon.
 *   - `armoured` (2): bolted scrap-iron armour skirts over water-tanks, cab shutters & wagon sides.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, { trainPart } = {}) {
    const { markTeam } = materials;

    const boilerOlive = materials.createArmorMaterial("#76856D", { seed: 3401, seamCount: 3, rivetDensity: 0.72, wear: 0.56 });
    const tankSlate = materials.createArmorMaterial("#727D89", { seed: 3402, seamCount: 3, rivetDensity: 0.68, wear: 0.54 });
    const patchRust = materials.createArmorMaterial("#AE6744", { seed: 3403, seamCount: 2, rivetDensity: 0.60, wear: 0.62 });
    const chassisDark = materials.createArmorMaterial("#525A64", { seed: 3404, seamCount: 2, rivetDensity: 0.45, wear: 0.55 });
    const scrapArmour = materials.createArmorMaterial("#787D7B", { seed: 3405, seamCount: 3, rivetDensity: 0.95, wear: 0.60 });
    const teamRed = materials.createArmorMaterial("#C82E26", { seed: 3406, seamCount: 1, rivetDensity: 0.12, wear: 0.34 });
    const woodPlank = materials.createArmorMaterial("#A88050", { seed: 3407, seamCount: 3, rivetDensity: 0, wear: 0.56 });
    const woodDark = materials.createArmorMaterial("#7A5934", { seed: 3408, seamCount: 2, rivetDensity: 0, wear: 0.58 });
    const tarpMat = materials.createArmorMaterial("#C4AF7B", { seed: 3409, seamCount: 2, rivetDensity: 0, wear: 0.50 });
    const sackMat = materials.createArmorMaterial("#B5A276", { seed: 3410, seamCount: 1, rivetDensity: 0, wear: 0.54 });
    const drumOlive = materials.createArmorMaterial("#6C7754", { seed: 3411, seamCount: 1, rivetDensity: 0, wear: 0.54 });
    const brass = materials.createMetalMaterial("#CFA852", { seed: 3412, roughness: 0.30, metalness: 0.82 });
    const ironSteel = materials.createMetalMaterial("#808991", { seed: 3413, roughness: 0.46, metalness: 0.74 });
    const cabGlass = new THREE.MeshStandardMaterial({ color: "#4D6F82", roughness: 0.18, metalness: 0.52 });
    const coalMat = new THREE.MeshStandardMaterial({ color: "#323539", roughness: 0.95, metalness: 0.08 });
    const headlampMat = materials.createEmissiveMaterial("#FFF0B0", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#D23222", 1.1);
    const steamMat = new THREE.MeshBasicMaterial({ color: "#ECEAE4", transparent: true, opacity: 0.34, depthWrite: false });

    const root = new THREE.Group();
    const wagon = new THREE.Group();
    if (!trainPart) root.add(wagon);

    // --- Track-Gauge Rail Wheels (matched to ±0.54 narrow gauge of a-train) ---
    const wheelSets = [];
    const addAxle = (z, r) => {
        const ax = new THREE.Group();
        ax.position.set(0, r, z);
        (z < 0 ? root : wagon).add(ax);
        for (const side of [-1, 1]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.14, 12), ironSteel);
            w.rotation.z = Math.PI / 2;
            w.position.set(side * 0.54, 0, 0);
            ax.add(w);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.36, 0.18, 8), chassisDark);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(side * 0.54, 0, 0);
            ax.add(hub);
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.08, 6), chassisDark);
        bar.rotation.z = Math.PI / 2;
        ax.add(bar);
        wheelSets.push(ax);
    };

    // Tank engine 0-6-0 drive axles + timber goods wagon bogies
    addAxle(-2.14, 0.32);
    addAxle(-1.46, 0.32);
    addAxle(-0.78, 0.32);
    addAxle(0.94, 0.24);
    addAxle(1.48, 0.24);
    addAxle(2.26, 0.24);
    addAxle(2.78, 0.24);

    // Side connecting rods linking the 3 tank-engine drive axles
    const rodMeshes = [];
    for (const side of [-1, 1]) {
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 1.54), ironSteel);
        rod.position.set(side * 0.64, 0.28, -1.46);
        root.add(rod);
        rodMeshes.push(rod);
    }

    // --- 1. Small Old Patched Tank Engine (-Z North: z = -3.02 .. -0.02) ---
    const locoFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 2.74), chassisDark);
    locoFrame.position.set(0, 0.52, -1.52);
    root.add(locoFrame);

    // Compact V-cowcatcher & riveted red buffer beam
    const cowL = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.12), ironSteel);
    cowL.position.set(-0.28, 0.38, -2.96);
    cowL.rotation.set(0.32, 0.50, 0);
    root.add(cowL);
    const cowR = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.12), ironSteel);
    cowR.position.set(0.28, 0.38, -2.96);
    cowR.rotation.set(0.32, -0.50, 0);
    root.add(cowR);
    const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.16), teamRed);
    frontBeam.position.set(0, 0.66, -2.84);
    markTeam(frontBeam);
    root.add(frontBeam);
    for (const sx of [-0.46, 0.46]) {
        const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), ironSteel);
        buf.rotation.x = Math.PI / 2;
        buf.position.set(sx, 0.66, -2.98);
        root.add(buf);
    }

    // Short cylindrical olive-slate boiler & front smokebox
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.62, 16), boilerOlive);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 1.24, -1.86);
    root.add(boiler);
    const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.38, 16), chassisDark);
    smokebox.rotation.x = Math.PI / 2;
    smokebox.position.set(0, 1.24, -2.62);
    root.add(smokebox);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.16, 10), headlampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 1.56, -2.84);
    root.add(lamp);

    // Signature Tank-Engine Square Side Water-Tanks with rust-ochre patches
    for (const side of [-1, 1]) {
        const tank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 1.38), side === -1 ? tankSlate : boilerOlive);
        tank.position.set(side * 0.56, 1.12, -1.68);
        root.add(tank);
        // Welded rust-ochre patch plate
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.52), patchRust);
        patch.position.set(side * 0.74, 1.18, side === -1 ? -1.44 : -1.90);
        root.add(patch);
        // Crimson team stripe along water tank flank
        const tStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 1.26), teamRed);
        tStripe.position.set(side * 0.74, 0.88, -1.68);
        markTeam(tStripe);
        root.add(tStripe);
        // Brass filler cap on top of tank
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.09, 8), brass);
        cap.position.set(side * 0.56, 1.52, -2.02);
        root.add(cap);
    }

    // Flared vintage funnel with brass crown & brass steam dome
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.62, 12), chassisDark);
    stack.position.set(0, 1.88, -2.56);
    root.add(stack);
    const stackLip = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.08, 12), brass);
    stackLip.position.set(0, 2.20, -2.56);
    root.add(stackLip);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.36, 12), brass);
    dome.position.set(0, 1.76, -1.78);
    root.add(dome);
    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), brass);
    domeCap.position.set(0, 1.94, -1.78);
    root.add(domeCap);

    // Tall Vintage Cab + Rear Coal Bunker
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.18, 0.94), tankSlate);
    cabBody.position.set(0, 1.26, -0.68);
    root.add(cabBody);
    for (const sx of [-0.34, 0.34]) {
        const frontWin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10), cabGlass);
        frontWin.rotation.x = Math.PI / 2;
        frontWin.position.set(sx, 1.66, -1.16);
        root.add(frontWin);
    }
    for (const side of [-1, 1]) {
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.56), cabGlass);
        sideWin.position.set(side * 0.72, 1.62, -0.68);
        root.add(sideWin);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.10, 1.08), woodDark);
    cabRoof.position.set(0, 1.90, -0.68);
    root.add(cabRoof);
    const roofPatch = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.58), patchRust);
    roofPatch.position.set(0.08, 1.96, -0.68);
    root.add(roofPatch);
    // Hollow team-colour roof collar trim
    for (const sz of [-1.18, -0.18]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.10), teamRed);
        tx.position.set(0, 1.96, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.71, 0.71]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.90), teamRed);
        tz.position.set(sx, 1.96, -0.68);
        markTeam(tz);
        root.add(tz);
    }
    // Coal bunker directly behind cab
    const bunker = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 0.44), boilerOlive);
    bunker.position.set(0, 1.00, -0.06);
    root.add(bunker);
    const coalHeap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.34), coalMat);
    coalHeap.position.set(0, 1.44, -0.06);
    root.add(coalHeap);

    // Coupler Bar connecting Tank Engine to Timber Wagon
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.58), ironSteel);
    coupler.position.set(0, 0.56, 0.36);
    if (!trainPart) root.add(coupler);

    // --- 2. Coupled Open Timber Goods Wagon (+Z South: z = +0.58 .. +3.04) ---
    const wagonFrame = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 2.48), chassisDark);
    wagonFrame.position.set(0, 0.54, 1.82);
    wagon.add(wagonFrame);
    const wagonFloor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 2.48), woodDark);
    wagonFloor.position.set(0, 0.68, 1.82);
    wagon.add(wagonFloor);

    // Slatted wooden plank sidewalls + vertical iron-strapped stakes
    for (const side of [-1, 1]) {
        for (const [py, mat] of [[0.84, woodPlank], [1.04, woodDark], [1.24, woodPlank]]) {
            const plank = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.17, 2.48), mat);
            plank.position.set(side * 0.68, py, 1.82);
            wagon.add(plank);
        }
        // Team stripe on middle wagon side
        const wStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 2.16), teamRed);
        wStripe.position.set(side * 0.74, 1.04, 1.82);
        markTeam(wStripe);
        wagon.add(wStripe);
        for (const pz of [0.68, 1.24, 1.82, 2.38, 2.96]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.70, 0.08), ironSteel);
            post.position.set(side * 0.72, 1.04, pz);
            wagon.add(post);
        }
    }
    for (const ez of [0.62, 3.02]) {
        const endWall = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.62, 0.10), woodPlank);
        endWall.position.set(0, 1.04, ez);
        wagon.add(endWall);
    }
    for (const sx of [-0.48, 0.48]) {
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.10, 8), taillightMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(sx, 0.64, 3.08);
        wagon.add(tail);
    }

    // Loose empty timber boards on floor (visible when empty)
    const emptyBoards = new THREE.Group();
    wagon.add(emptyBoards);
    const sparePlank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 1.24), woodPlank);
    sparePlank.position.set(-0.22, 0.76, 1.72);
    sparePlank.rotation.y = 0.18;
    emptyBoards.add(sparePlank);

    // --- 3. Loaded Cargo: Sacks, Crates, Oil Drums & Patched Tarpaulin (`loaded`) ---
    const cargoGroup = new THREE.Group();
    wagon.add(cargoGroup);
    // Front wooden crates
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.64), woodPlank);
    crate1.position.set(-0.26, 1.02, 1.12);
    cargoGroup.add(crate1);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.56), patchRust);
    crate2.position.set(0.30, 0.98, 1.20);
    cargoGroup.add(crate2);
    // Burlap sacks mound
    const sackPositions = [
        [-0.24, 1.02, 1.88], [0.24, 1.02, 1.88], [0.0, 1.32, 1.84],
        [-0.20, 1.02, 2.48], [0.24, 1.02, 2.46]
    ];
    for (let i = 0; i < sackPositions.length; i++) {
        const [sx, sy, sz] = sackPositions[i];
        const sack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.52), sackMat);
        sack.position.set(sx, sy, sz);
        sack.rotation.y = (i % 2 === 0 ? 0.10 : -0.14);
        cargoGroup.add(sack);
    }
    // Oil drum standing beside crates
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.62, 10), drumOlive);
    drum.position.set(0.28, 1.44, 1.22);
    cargoGroup.add(drum);
    // Draped patched canvas tarpaulin across center & rear sacks
    const tarpMain = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 1.34), tarpMat);
    tarpMain.position.set(0, 1.48, 2.18);
    tarpMain.rotation.z = 0.06;
    cargoGroup.add(tarpMain);
    const tarpFlapL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 1.28), tarpMat);
    tarpFlapL.position.set(-0.74, 1.30, 2.18);
    tarpFlapL.rotation.z = 0.12;
    cargoGroup.add(tarpFlapL);
    const tarpFlapR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 1.18), tarpMat);
    tarpFlapR.position.set(0.74, 1.32, 2.14);
    tarpFlapR.rotation.z = -0.10;
    cargoGroup.add(tarpFlapR);

    // --- 4. Bolted Scrap-Iron Armour Upgrade Overlay (`armoured`) ---
    const armourGroup = new THREE.Group();
    root.add(armourGroup);
    const wagonArmour = new THREE.Group();
    wagon.add(wagonArmour);
    for (const side of [-1, 1]) {
        const tankPlate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 1.54), scrapArmour);
        tankPlate.position.set(side * 0.78, 1.12, -1.68);
        tankPlate.rotation.z = side * 0.08;
        armourGroup.add(tankPlate);
        const wagonPlate = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.52, 2.48), scrapArmour);
        wagonPlate.position.set(side * 0.78, 0.68, 1.82);
        wagonArmour.add(wagonPlate);
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 0.60), scrapArmour);
        shutter.position.set(side * 0.76, 1.62, -0.68);
        armourGroup.add(shutter);
    }
    const prowPlate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 0.24), scrapArmour);
    prowPlate.position.set(0, 0.88, -2.86);
    prowPlate.rotation.x = 0.28;
    armourGroup.add(prowPlate);

    // --- 5. Soft Smokestack Steam Puffs (`opacity: 0.34`, no contour ring!) ---
    const steamGroup = new THREE.Group();
    root.add(steamGroup);
    const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), steamMat);
    puff1.position.set(0, 2.48, -2.50);
    const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), steamMat);
    puff2.position.set(0, 2.74, -2.06);
    steamGroup.add(puff1, puff2);

    function applyPose(anim, frameIdx) {
        cargoGroup.visible = false;
        emptyBoards.visible = true;
        wagonArmour.visible = armourGroup.visible = false;
        steamGroup.visible = false;

        const moveStep = (anim === "move" || anim === "loaded" || anim === "armoured") && frameIdx % 2 === 1;
        for (const ax of wheelSets) ax.rotation.x = moveStep ? 0.65 : 0.0;
        for (const r of rodMeshes) {
            r.position.y = moveStep ? 0.39 : 0.28;
            r.position.z = moveStep ? -1.36 : -1.46;
        }

        if (anim === "move") {
            steamGroup.visible = true;
            steamGroup.position.z = frameIdx % 2 === 1 ? 0.22 : 0.0;
        } else if (anim === "loaded") {
            cargoGroup.visible = true;
            emptyBoards.visible = false;
            steamGroup.visible = true;
            steamGroup.position.z = frameIdx % 2 === 1 ? 0.16 : 0.0;
        } else if (anim === "armoured") {
            wagonArmour.visible = armourGroup.visible = true;
            steamGroup.visible = frameIdx % 2 === 1;
        }
    }

    applyPose("idle", 0);

    return {
        root: trainPart === "engine" ? trainCar(THREE, materials, root, -1.44, 3.2, trainPart)
            : trainPart === "wagon" ? trainCar(THREE, materials, wagon, 1.82, 2.48, trainPart)
                : root,
        turret: null,
        muzzles: [],
        applyPose
    };
}
