import { trainCar } from "../trainCar.mjs";

/**
 * Faction C 1950s GEC Diesel-Hydraulic Railcar (GC-U32, sprite id `c-train`, role `train`).
 * Period look (1947-1956 streamlined Swiss diesel-hydraulic loco + pressurized tank & ordnance wagon; ~3x1 tiles):
 * - Streamlined slate-ivory Swiss diesel-hydraulic locomotive (-Z North): sloped rounded twin-window cab nose,
 *   central Swiss crown headlamp, brass air-horn, roof radiator cooling fans, louvered side vents,
 *   hollow `markTeam` roof collar & flank stripe, and twin rail bogies on the same ±0.54 track gauge.
 * - Coupled pressurized tank & ordnance wagon (+Z South): horizontal riveted stainless-and-brass
 *   chemical tank with GT09 blue sight-glasses (dim when empty/idle, glowing blue when `loaded`, NEVER green!)
 *   and rear lidded ordnance chest revealing alloy canisters & brass-strapped crates when `loaded`.
 * - Strictly unarmed (`muzzles: []`), NO bare copper (Tier 1), NO Tesla coils/domes/lightning.
 * - Faction C `idle` has 2 frames (`fps: 4`): NEVER toggle cargo or body parts across `idle` frames 0 and 1!
 * - Animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`, `loaded: 2`, `armoured: 2`):
 *   - `idle` (2): sealed ordnance chest, dim sight-glasses, static across both frames.
 *   - `move` (2): bogie wheels rotate + faint diesel exhaust puff (`opacity: 0.34`, no contour ring).
 *   - `loaded` (2): bright GT09 blue sight-glasses, opened ordnance chest showing canisters/crates + exhaust.
 *   - `armoured` (2): bolted granite armour skirts over loco flanks, cab window shutters & tank shields.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, { trainPart } = {}) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 3251, seamCount: 3, rivetDensity: 0.55, wear: 0.28 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 3252, seamCount: 2, rivetDensity: 0.38, wear: 0.22 });
    const granite = materials.createArmorMaterial("#666C70", { seed: 3253, seamCount: 2, rivetDensity: 0.58, wear: 0.36 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 3254, seamCount: 2, rivetDensity: 0.48, wear: 0.32 });
    const enamelBox = materials.createArmorMaterial("#485852", { seed: 3255, seamCount: 1, rivetDensity: 0.14, wear: 0.26 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3256, roughness: 0.26, metalness: 0.84 });
    const ironSteel = materials.createMetalMaterial("#7E878E", { seed: 3257, roughness: 0.44, metalness: 0.76 });
    const darkSteel = materials.createMetalMaterial("#3A4147", { seed: 3258, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3259, roughness: 0.32, metalness: 0.82 });
    const teamStripeMat = materials.createArmorMaterial("#C8CFD4", { seed: 3260, seamCount: 1, rivetDensity: 0.10, wear: 0.20 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.52 });
    const dialFace = new THREE.MeshStandardMaterial({ color: "#EAE4D3", roughness: 0.50, metalness: 0.0 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.05);
    const exhaustMat = new THREE.MeshBasicMaterial({ color: "#E4EAEF", transparent: true, opacity: 0.32, depthWrite: false });

    // GT09 Blue Cherenkovite sight-glass materials (strictly blue, NEVER green!)
    const sightOff = new THREE.MeshStandardMaterial({
        color: "#223442",
        emissive: "#0A3A66",
        emissiveIntensity: 0.18,
        roughness: 0.22,
        metalness: 0.28
    });
    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.65);

    const root = new THREE.Group();
    const wagon = new THREE.Group();
    if (!trainPart) root.add(wagon);

    // --- Track-Gauge Rail Wheels (matched to ±0.54 narrow gauge of a-train/b-train) ---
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
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.38, r * 0.38, 0.18, 8), granite);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(side * 0.54, 0, 0);
            ax.add(hub);
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.08, 6), darkSteel);
        bar.rotation.z = Math.PI / 2;
        ax.add(bar);
        wheelSets.push(ax);
    };

    // Diesel-hydraulic twin bogies (4 axles) + tank/ordnance wagon bogies (4 axles)
    addAxle(-2.40, 0.27);
    addAxle(-1.82, 0.27);
    addAxle(-0.98, 0.27);
    addAxle(-0.40, 0.27);
    addAxle(0.92, 0.24);
    addAxle(1.46, 0.24);
    addAxle(2.26, 0.24);
    addAxle(2.78, 0.24);

    // Bogie sideframes
    for (const side of [-1, 1]) {
        for (const [bz, bl] of [[-2.11, 0.96], [-0.69, 0.96], [1.19, 0.88], [2.52, 0.88]]) {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, bl), darkSteel);
            frame.position.set(side * 0.64, 0.28, bz);
            (bz < 0 ? root : wagon).add(frame);
        }
    }

    // --- 1. Streamlined Swiss Diesel-Hydraulic Locomotive (-Z North: z = -3.06 .. -0.02) ---
    const locoChassis = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 2.98), granite);
    locoChassis.position.set(0, 0.52, -1.52);
    root.add(locoChassis);

    // Lower granite body belt & upper alpine slate-ivory streamlined body
    const locoLower = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.44, 2.86), granite);
    locoLower.position.set(0, 0.84, -1.52);
    root.add(locoLower);
    const locoUpper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 2.66), ivoryMain);
    locoUpper.position.set(0, 1.40, -1.50);
    root.add(locoUpper);

    // Streamlined sloped Swiss cab nose (-Z North)
    const noseLower = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.34), ivoryHi);
    noseLower.position.set(0, 0.96, -2.92);
    noseLower.rotation.x = -0.18;
    root.add(noseLower);
    const noseUpper = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.46, 0.36), ivoryHi);
    noseUpper.position.set(0, 1.42, -2.82);
    noseUpper.rotation.x = -0.28;
    root.add(noseUpper);

    // Twin cab windscreens & Swiss triple headlamp arrangement
    for (const sx of [-0.32, 0.32]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.08), opticalGlass);
        win.position.set(sx, 1.48, -2.94);
        win.rotation.x = -0.28;
        root.add(win);
        const lowLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.10, 8), headlampMat);
        lowLamp.rotation.x = Math.PI / 2;
        lowLamp.position.set(sx * 1.4, 0.84, -3.06);
        root.add(lowLamp);
    }
    const topLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.14, 10), headlampMat);
    topLamp.rotation.x = Math.PI / 2;
    topLamp.position.set(0, 1.76, -2.76);
    root.add(topLamp);

    // Twin chrome buffers & angled cowcatcher skirt
    const frontSkirt = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.24, 0.20), slateRoof);
    frontSkirt.position.set(0, 0.42, -2.96);
    frontSkirt.rotation.x = 0.28;
    root.add(frontSkirt);
    for (const sx of [-0.46, 0.46]) {
        const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), stainless);
        buf.rotation.x = Math.PI / 2;
        buf.position.set(sx, 0.56, -3.08);
        root.add(buf);
    }

    // Side windows, louvered cooling vents & team-colour flank stripes
    for (const side of [-1, 1]) {
        const sideWinF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.46), opticalGlass);
        sideWinF.position.set(side * 0.72, 1.50, -2.36);
        root.add(sideWinF);
        const sideWinR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.40), opticalGlass);
        sideWinR.position.set(side * 0.72, 1.50, -0.58);
        root.add(sideWinR);
        // Louvered diesel-hydraulic engine cooling grilles
        for (const lz of [-1.72, -1.24]) {
            const vent = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.38), slateRoof);
            vent.position.set(side * 0.72, 1.44, lz);
            root.add(vent);
        }
        // Team-marked flank stripe
        const fStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 2.52), teamStripeMat);
        fStripe.position.set(side * 0.74, 1.06, -1.52);
        markTeam(fStripe);
        root.add(fStripe);
    }

    // Streamlined slate roof, radiator fan cowls, brass air-horn & hollow team roof collar
    const locoRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 2.62), slateRoof);
    locoRoof.position.set(0, 1.82, -1.50);
    root.add(locoRoof);
    for (const fz of [-1.82, -1.18]) {
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.12, 12), stainless);
        fan.position.set(0, 1.92, fz);
        root.add(fan);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.15, 8), darkSteel);
        hub.position.set(0, 1.92, fz);
        root.add(hub);
    }
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 8), darkSteel);
    exhaustPipe.position.set(0, 2.02, -0.78);
    root.add(exhaustPipe);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.28, 8), brass);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0.28, 1.94, -2.50);
    root.add(horn);

    // Hollow team-colour roof collar around front cab section
    for (const sz of [-2.70, -2.14]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.10), teamStripeMat);
        tx.position.set(0, 1.92, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.66, 0.66]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.48), teamStripeMat);
        tz.position.set(sx, 1.92, -2.42);
        markTeam(tz);
        root.add(tz);
    }

    // Coupler Bar linking Diesel-Hydraulic Loco to Tank & Ordnance Wagon
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.62), ironSteel);
    coupler.position.set(0, 0.54, 0.30);
    if (!trainPart) root.add(coupler);

    // --- 2. Coupled Pressurized Tank & Ordnance Wagon (+Z South: z = +0.58 .. +3.04) ---
    const wagonDeck = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.18, 2.48), granite);
    wagonDeck.position.set(0, 0.56, 1.82);
    wagon.add(wagonDeck);
    for (const side of [-1, 1]) {
        const wStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 2.34), teamStripeMat);
        wStripe.position.set(side * 0.74, 0.58, 1.82);
        markTeam(wStripe);
        wagon.add(wStripe);
    }
    for (const sx of [-0.46, 0.46]) {
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.10, 8), taillightMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(sx, 0.58, 3.08);
        wagon.add(tail);
    }

    // Forward Pressurized Stainless-and-Ivory Chemical Tank (z = 1.24)
    const tankCradle = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 1.18), enamelBox);
    tankCradle.position.set(0, 0.76, 1.24);
    wagon.add(tankCradle);
    const pTank = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.14, 16), stainless);
    pTank.rotation.x = Math.PI / 2;
    pTank.position.set(0, 1.32, 1.24);
    wagon.add(pTank);
    for (const cz of [0.67, 1.81]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), ivoryHi);
        cap.scale.set(1, 1, 0.36);
        cap.position.set(0, 1.32, cz);
        wagon.add(cap);
    }
    for (const rz of [0.92, 1.56]) {
        const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.59, 0.08, 16), brass);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(0, 1.32, rz);
        wagon.add(hoop);
    }
    const reliefDome = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10), brass);
    reliefDome.position.set(0, 1.94, 1.24);
    wagon.add(reliefDome);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.05, 10), dialFace);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(0.58, 1.54, 1.24);
    wagon.add(dial);

    // Armored GT09 Blue Cherenkovite sight-glasses on both sides of tank
    const sightMeshes = [];
    for (const side of [-1, 1]) {
        const sg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.54), sightOff);
        sg.position.set(side * 0.57, 1.32, 1.24);
        wagon.add(sg);
        sightMeshes.push(sg);
    }

    // Rear Lidded Ordnance Bay / Chest (z = 2.48)
    const ordBox = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.68, 1.00), ivoryMain);
    ordBox.position.set(0, 0.98, 2.48);
    wagon.add(ordBox);
    const ordTrim = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.12, 1.04), enamelBox);
    ordTrim.position.set(0, 0.72, 2.48);
    wagon.add(ordTrim);
    // Hinged top lid (closed in idle/move, swung open in loaded!)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 1.34, 2.98);
    wagon.add(lidPivot);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.12, 1.04), slateRoof);
    lid.position.set(0, 0.06, -0.50);
    lidPivot.add(lid);

    // Loaded Ordnance Canisters & Crates (visible when `loaded`)
    const cargoGroup = new THREE.Group();
    wagon.add(cargoGroup);
    for (const sx of [-0.34, 0.0, 0.34]) {
        const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 10), brass);
        canister.position.set(sx, 1.48, 2.38);
        cargoGroup.add(canister);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.38), ivoryHi);
    crate.position.set(0, 1.44, 2.74);
    cargoGroup.add(crate);

    // --- 3. Bolted Granite Armour Upgrade Overlay (`armoured`) ---
    const armourGroup = new THREE.Group();
    root.add(armourGroup);
    const wagonArmour = new THREE.Group();
    wagon.add(wagonArmour);
    for (const side of [-1, 1]) {
        const locoSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 2.72), granite);
        locoSkirt.position.set(side * 0.78, 0.74, -1.52);
        armourGroup.add(locoSkirt);
        const tankShield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.74, 1.24), granite);
        tankShield.position.set(side * 0.78, 1.18, 1.24);
        tankShield.rotation.z = side * 0.10;
        wagonArmour.add(tankShield);
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.52), granite);
        shutter.position.set(side * 0.76, 1.50, -2.36);
        armourGroup.add(shutter);
    }
    const prowPlate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, 0.24), granite);
    prowPlate.position.set(0, 0.78, -3.02);
    prowPlate.rotation.x = 0.28;
    armourGroup.add(prowPlate);

    // --- 4. Soft Diesel Exhaust Puffs (`opacity: 0.32`, no contour ring!) ---
    const exhaustGroup = new THREE.Group();
    root.add(exhaustGroup);
    const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), exhaustMat);
    puff1.position.set(0, 2.34, -0.74);
    const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30, 0), exhaustMat);
    puff2.position.set(0, 2.58, -0.34);
    exhaustGroup.add(puff1, puff2);

    function applyPose(anim, frameIdx) {
        const isLoaded = anim === "loaded";
        cargoGroup.visible = isLoaded;
        lidPivot.rotation.x = isLoaded ? -1.45 : 0.0;
        wagonArmour.visible = armourGroup.visible = anim === "armoured";
        exhaustGroup.visible = false;

        for (const sg of sightMeshes) {
            sg.material = isLoaded ? sightBlue : sightOff;
        }

        // Faction C `idle` has 2 frames (`fps: 4`) — keep completely static across both frames!
        const moveStep = (anim === "move" || anim === "loaded" || anim === "armoured") && frameIdx % 2 === 1;
        for (const ax of wheelSets) ax.rotation.x = moveStep ? 0.65 : 0.0;

        if (anim === "move") {
            exhaustGroup.visible = true;
            exhaustGroup.position.z = frameIdx % 2 === 1 ? 0.20 : 0.0;
        } else if (anim === "loaded") {
            exhaustGroup.visible = true;
            exhaustGroup.position.z = frameIdx % 2 === 1 ? 0.16 : 0.0;
        } else if (anim === "armoured") {
            exhaustGroup.visible = frameIdx % 2 === 1;
        }
    }

    if (trainPart === "engine") exhaustGroup.position.y = -0.22;
    applyPose("idle", 0);

    return {
        root: trainPart === "engine" ? trainCar(THREE, materials, root, -1.54, 3.08, trainPart)
            : trainPart === "wagon" ? trainCar(THREE, materials, wagon, 1.82, 2.48, trainPart)
                : root,
        turret: null,
        muzzles: [],
        applyPose
    };
}
