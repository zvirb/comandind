import { trainCar } from "../trainCar.mjs";

/**
 * Faction A 1950s UNCC Supply Train (GA-U32, sprite id `a-train`, role `train`).
 * Period look (1947-1956 heavy black steam locomotive + coupled steel boxcar; ~3x1 tiles):
 * - Heavy charcoal-black riveted steam locomotive (-Z North): angled front steel V-snowplough,
 *   round boiler with smokebox door & headlamp, brass steam dome & whistle, tall smokestack,
 *   enclosed cab with hollow UN pale-blue roof collar trim, and coupled iron driving wheels.
 * - Coupled riveted steel boxcar (+Z South): slate-olive corrugated steel sides, sliding cargo
 *   doors, white stencilled numeral block, roof walk catwalk, and UN pale-blue flank stripes.
 * - Strictly unarmed (`muzzles: []`).
 * - Animations (`idle: 1`, `move: 2`, `fire: 2`, `death: 3`, `loaded: 2`, `armoured: 2`):
 *   - `idle` (1) / `move` (2): standard black locomotive & boxcar; wheels/rods shift & steam puff.
 *   - `loaded` (2): open sliding boxcar doors with crates & tarped drums loaded inside + steam.
 *   - `armoured` (2): Tier 3 UNCC bolted steel armour skirts over boiler, cab shutters & boxcar.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, { trainPart } = {}) {
    const { markTeam } = materials;

    const locoBlack = materials.createArmorMaterial("#3E454C", { seed: 3201, seamCount: 3, rivetDensity: 0.72, wear: 0.48 });
    const locoDark = materials.createArmorMaterial("#282D33", { seed: 3202, seamCount: 2, rivetDensity: 0.50, wear: 0.52 });
    const oliveBox = materials.createArmorMaterial("#5D644B", { seed: 3203, seamCount: 4, rivetDensity: 0.85, wear: 0.50 });
    const oliveDark = materials.createArmorMaterial("#454A36", { seed: 3204, seamCount: 2, rivetDensity: 0.65, wear: 0.54 });
    const armourPlate = materials.createArmorMaterial("#6E767C", { seed: 3205, seamCount: 3, rivetDensity: 1.0, wear: 0.46 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 3206, seamCount: 1, rivetDensity: 0.12, wear: 0.25 });
    const brass = materials.createMetalMaterial("#C8A24E", { seed: 3207, roughness: 0.30, metalness: 0.82 });
    const ironSteel = materials.createMetalMaterial("#78828A", { seed: 3208, roughness: 0.46, metalness: 0.74 });
    const stencilWhite = materials.createArmorMaterial("#E4E8EC", { seed: 3209, seamCount: 0, rivetDensity: 0, wear: 0.28 });
    const woodCrate = materials.createArmorMaterial("#967246", { seed: 3210, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const cabGlass = new THREE.MeshStandardMaterial({ color: "#324A58", roughness: 0.18, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2B8", 1.8);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.1);
    const steamMat = new THREE.MeshBasicMaterial({ color: "#E8EEF2", transparent: true, opacity: 0.34, depthWrite: false });

    const root = new THREE.Group();
    const wagon = new THREE.Group();
    if (!trainPart) root.add(wagon);

    // --- Track-Gauge Rail Wheels (centered tightly around narrow gauge) ---
    const wheelSets = [];
    const couplingRods = [];
    const addAxle = (z, r, hasRod) => {
        const ax = new THREE.Group();
        ax.position.set(0, r, z);
        (z < 0 ? root : wagon).add(ax);
        for (const side of [-1, 1]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.14, 12), ironSteel);
            w.rotation.z = Math.PI / 2;
            w.position.set(side * 0.54, 0, 0);
            ax.add(w);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, 0.18, 8), locoDark);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(side * 0.54, 0, 0);
            ax.add(hub);
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.08, 6), locoDark);
        bar.rotation.z = Math.PI / 2;
        ax.add(bar);
        wheelSets.push(ax);
        if (hasRod) couplingRods.push(z);
    };

    // Locomotive drive axles + tender/boxcar bogies
    addAxle(-2.12, 0.36, true);
    addAxle(-1.38, 0.36, true);
    addAxle(-0.66, 0.32, false);
    addAxle(0.92, 0.24, false);
    addAxle(1.48, 0.24, false);
    addAxle(2.26, 0.24, false);
    addAxle(2.82, 0.24, false);

    // Side connecting rods on locomotive drive wheels
    const rodMeshes = [];
    for (const side of [-1, 1]) {
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.94), ironSteel);
        rod.position.set(side * 0.64, 0.30, -1.75);
        root.add(rod);
        rodMeshes.push(rod);
    }

    // --- 1. Heavy Black 1950s Steam Locomotive (-Z North: z = -3.22 .. -0.04) ---
    const locoFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.26, 2.86), locoDark);
    locoFrame.position.set(0, 0.54, -1.56);
    root.add(locoFrame);

    // Signature heavy steel angled V-snowplough (cowcatcher)
    const ploughL = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.52, 0.14), ironSteel);
    ploughL.position.set(-0.32, 0.42, -3.14);
    ploughL.rotation.set(0.32, 0.52, 0);
    root.add(ploughL);
    const ploughR = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.52, 0.14), ironSteel);
    ploughR.position.set(0.32, 0.42, -3.14);
    ploughR.rotation.set(0.32, -0.52, 0);
    root.add(ploughR);
    const bufferBeam = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 0.16), locoBlack);
    bufferBeam.position.set(0, 0.68, -2.96);
    root.add(bufferBeam);

    // Heavy cylindrical riveted boiler & front smokebox
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.02, 16), locoBlack);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 1.24, -1.84);
    root.add(boiler);
    const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.42, 16), locoDark);
    smokebox.rotation.x = Math.PI / 2;
    smokebox.position.set(0, 1.24, -2.74);
    root.add(smokebox);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 10), headlampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 1.56, -2.96);
    root.add(lamp);

    // Running boards along both sides of boiler
    for (const side of [-1, 1]) {
        const walk = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.98), locoDark);
        walk.position.set(side * 0.60, 0.90, -1.84);
        root.add(walk);
        // Subtle UN blue running-board trim stripe
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.48), unBlue);
        stripe.position.set(side * 0.72, 0.92, -1.78);
        markTeam(stripe);
        root.add(stripe);
    }

    // Tall smokestack, brass steam dome & sandbox
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.52, 12), locoDark);
    stack.position.set(0, 1.96, -2.56);
    root.add(stack);
    const dome1 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 12), brass);
    dome1.position.set(0, 1.88, -1.94);
    root.add(dome1);
    const dome2 = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), locoBlack);
    dome2.position.set(0, 1.80, -1.36);
    root.add(dome2);

    // Enclosed steam locomotive cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.18, 0.94), locoBlack);
    cab.position.set(0, 1.32, -0.52);
    root.add(cab);
    for (const side of [-1, 1]) {
        const cWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.48), cabGlass);
        cWin.position.set(side * 0.69, 1.56, -0.52);
        root.add(cWin);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.10, 1.06), locoDark);
    cabRoof.position.set(0, 1.94, -0.52);
    root.add(cabRoof);
    for (const sz of [-1.01, -0.03]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.08, 0.11), unBlue);
        tx.position.set(0, 2.00, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.67, 0.67]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.88), unBlue);
        tz.position.set(sx, 2.00, -0.52);
        markTeam(tz);
        root.add(tz);
    }

    // Steel coupling bar linking locomotive & boxcar
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.56), ironSteel);
    coupler.position.set(0, 0.54, 0.18);
    if (!trainPart) root.add(coupler);

    // --- 2. Coupled Riveted Steel Boxcar (+Z South: z = +0.42 .. +3.18) ---
    const carFrame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 2.74), locoDark);
    carFrame.position.set(0, 0.52, 1.80);
    wagon.add(carFrame);

    const boxcar = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.18, 2.68), oliveBox);
    boxcar.position.set(0, 1.22, 1.80);
    wagon.add(boxcar);
    const boxRoof = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.14, 2.74), oliveDark);
    boxRoof.position.set(0, 1.86, 1.80);
    wagon.add(boxRoof);
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 2.66), ironSteel);
    catwalk.position.set(0, 1.96, 1.80);
    wagon.add(catwalk);

    // Sliding side cargo doors, white stencilled numeral block & UN blue team stripes
    const closedDoors = [];
    for (const side of [-1, 1]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.84), oliveDark);
        door.position.set(side * 0.69, 1.18, 1.80);
        wagon.add(door);
        closedDoors.push(door);

        // White stencilled identification numeral block
        const numBlock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.44), stencilWhite);
        numBlock.position.set(side * 0.69, 1.38, 0.92);
        wagon.add(numBlock);

        // UN pale-blue boxcar upper flank team stripe
        const carTeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 1.88), unBlue);
        carTeam.position.set(side * 0.69, 1.64, 1.80);
        markTeam(carTeam);
        wagon.add(carTeam);
    }
    for (const sx of [-0.46, 0.46]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 0.68, 3.18);
        wagon.add(tail);
    }

    // --- 3. Loaded Cargo Crates/Drums (visible in `loaded` animation) ---
    const cargoGroup = new THREE.Group();
    wagon.add(cargoGroup);
    for (const side of [-1, 1]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.56), woodCrate);
        crate.position.set(side * 0.62, 0.96, 1.78);
        cargoGroup.add(crate);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.40, 8), unBlue);
        drum.position.set(side * 0.58, 1.36, 1.92);
        cargoGroup.add(drum);
    }

    // --- 4. Tier-3 Armoured Plating Overlay (visible in `armoured` animation) ---
    const armourGroup = new THREE.Group();
    root.add(armourGroup);
    const wagonArmour = new THREE.Group();
    wagon.add(wagonArmour);
    for (const side of [-1, 1]) {
        // Sloped bolted armour shrouds over locomotive boiler & running gear
        const boilerShield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 1.96), armourPlate);
        boilerShield.position.set(side * 0.68, 1.18, -1.84);
        boilerShield.rotation.z = side * 0.14;
        armourGroup.add(boilerShield);
        // Boxcar armoured skirt plates
        const carSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 2.66), armourPlate);
        carSkirt.position.set(side * 0.74, 0.56, 1.80);
        wagonArmour.add(carSkirt);
        // Reinforced cab window shutters
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.38, 0.54), armourPlate);
        shutter.position.set(side * 0.72, 1.56, -0.52);
        armourGroup.add(shutter);
    }
    const prowWedge = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.28), armourPlate);
    prowWedge.position.set(0, 0.90, -2.96);
    prowWedge.rotation.x = 0.28;
    armourGroup.add(prowWedge);

    // --- 5. Soft Smokestack Steam Puffs (`opacity: 0.34`, no contour ring!) ---
    const steamGroup = new THREE.Group();
    root.add(steamGroup);
    const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), steamMat);
    puff1.position.set(0, 2.38, -2.42);
    const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), steamMat);
    puff2.position.set(0, 2.64, -1.96);
    steamGroup.add(puff1, puff2);

    function applyPose(anim, frameIdx) {
        cargoGroup.visible = false;
        wagonArmour.visible = armourGroup.visible = false;
        steamGroup.visible = false;
        for (const d of closedDoors) d.position.z = 1.80;

        const moveStep = (anim === "move" || anim === "loaded" || anim === "armoured") && frameIdx % 2 === 1;
        for (const ax of wheelSets) ax.rotation.x = moveStep ? 0.65 : 0.0;
        for (const r of rodMeshes) {
            r.position.y = moveStep ? 0.42 : 0.30;
            r.position.z = moveStep ? -1.66 : -1.75;
        }

        if (anim === "move") {
            steamGroup.visible = true;
            steamGroup.position.z = frameIdx % 2 === 1 ? 0.24 : 0.0;
        } else if (anim === "loaded") {
            cargoGroup.visible = true;
            for (const d of closedDoors) d.position.z = 2.32; // slide doors open!
            steamGroup.visible = true;
            steamGroup.position.z = frameIdx % 2 === 1 ? 0.18 : 0.0;
        } else if (anim === "armoured") {
            wagonArmour.visible = armourGroup.visible = true;
            steamGroup.visible = frameIdx % 2 === 1;
        }
    }

    applyPose("idle", 0);

    return {
        root: trainPart === "engine" ? trainCar(THREE, materials, root, -1.6, 3.23, trainPart)
            : trainPart === "wagon" ? trainCar(THREE, materials, wagon, 1.8, 2.76, trainPart)
                : root,
        turret: null,
        muzzles: [],
        applyPose
    };
}
