/**
 * Faction B 1950s NALF Farm Tractor and Cart (GB-U23, sprite id `b-food-harvester`, role `food-harvester`).
 * Period look (1947-1956 old farm tractor with mower bar towing a two-wheeled slatted wooden cart; 1x harvester size):
 * - Open faded olive-slate & rust-ochre patched tractor (-Z North): big lugged rear drive tyres,
 *   smaller narrow front steer tyres, cast radiator grille with twin headlamps, tall vertical exhaust
 *   stack, steering wheel & leather seat, canvas sun-canopy with hollow crimson `markTeam` border.
 * - Front reciprocating sickle-bar mower/reaper (`z = -2.14`) with brass crop dividers & rotating reel.
 * - Coupled two-wheeled slatted wooden cart/pen (+Z South) with timber animal bars & team flank stripes.
 * - Strictly unarmed (`muzzles: []`).
 * - Animations (`idle: 1`, `move: 2`, `fire: 2`, `death: 3`, `harvest: 4`, `full: 1`):
 *   - `idle` (1): empty wooden cart floor.
 *   - `move` (2): tractor/cart wheels rotate, reel turns slightly, cutter bar shifts.
 *   - `harvest` (4): spinning reel, oscillating sickle bar, golden wheat sheaves progressively filling cart.
 *   - `full` (1): brimming golden wheat sheaves & fodder sacks filling the slatted wooden cart.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const tractorOlive = materials.createArmorMaterial("#74826B", { seed: 2301, seamCount: 3, rivetDensity: 0.55, wear: 0.54 });
    const slateDark = materials.createArmorMaterial("#4A5159", { seed: 2302, seamCount: 2, rivetDensity: 0.48, wear: 0.54 });
    const rustPatch = materials.createArmorMaterial("#AC6642", { seed: 2303, seamCount: 2, rivetDensity: 0.50, wear: 0.60 });
    const teamRed = materials.createArmorMaterial("#C82E26", { seed: 2304, seamCount: 1, rivetDensity: 0.12, wear: 0.32 });
    const canvasTop = materials.createArmorMaterial("#C9BA94", { seed: 2305, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const woodPlank = materials.createArmorMaterial("#AC8454", { seed: 2306, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const woodDark = materials.createArmorMaterial("#7C5A34", { seed: 2307, seamCount: 1, rivetDensity: 0, wear: 0.56 });
    const ironSteel = materials.createMetalMaterial("#7E878E", { seed: 2308, roughness: 0.44, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#C8A24E", { seed: 2309, roughness: 0.32, metalness: 0.80 });
    const tireMat = materials.createArmorMaterial("#383E44", { seed: 2310, seamCount: 0, rivetDensity: 0, wear: 0.52 });
    const leatherMat = materials.createArmorMaterial("#5C3D28", { seed: 2311, seamCount: 0, rivetDensity: 0, wear: 0.50 });
    const headlampMat = materials.createEmissiveMaterial("#FFF0B0", 1.55);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const wheatGold = new THREE.MeshStandardMaterial({ color: "#DFB23B", roughness: 0.86, metalness: 0.02, flatShading: true });
    const wheatBright = new THREE.MeshStandardMaterial({ color: "#F2CE5E", roughness: 0.82, metalness: 0.02, flatShading: true });
    const sackMat = materials.createArmorMaterial("#B8A478", { seed: 2312, seamCount: 1, rivetDensity: 0, wear: 0.54 });

    const root = new THREE.Group();

    // --- Wheel Builder ---
    const wheelGroups = [];
    const buildWheel = (x, y, z, radius, width, rimMat) => {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        root.add(wg);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), tireMat);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);
        const lugs = radius > 0.45 ? 10 : 7;
        for (let i = 0; i < lugs; i++) {
            const ang = (i / lugs) * Math.PI * 2;
            const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.065, 0.11), tireMat);
            lug.position.set(0, Math.sin(ang) * (radius - 0.01), Math.cos(ang) * (radius - 0.01));
            lug.rotation.x = -ang;
            wg.add(lug);
        }
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 10), rimMat);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.09, 8), ironSteel);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
        wheelGroups.push(wg);
    };

    // Tractor: small front steer tyres + big lugged rear drive tyres
    buildWheel(-0.56, 0.34, -1.62, 0.34, 0.20, rustPatch);
    buildWheel(0.56, 0.34, -1.62, 0.34, 0.20, rustPatch);
    buildWheel(-0.84, 0.62, -0.32, 0.62, 0.34, rustPatch);
    buildWheel(0.84, 0.62, -0.32, 0.62, 0.34, rustPatch);
    // Two-wheeled slatted wooden cart
    buildWheel(-0.92, 0.44, 1.56, 0.44, 0.22, woodDark);
    buildWheel(0.92, 0.44, 1.56, 0.44, 0.22, woodDark);

    // Axles & tractor-to-cart hitch bar
    for (const [az, ay, aw] of [[-1.62, 0.34, 1.12], [-0.32, 0.62, 1.68], [1.56, 0.44, 1.84]]) {
        const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, aw, 8), slateDark);
        ax.rotation.z = Math.PI / 2;
        ax.position.set(0, ay, az);
        root.add(ax);
    }
    const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.88), ironSteel);
    hitch.position.set(0, 0.48, 0.32);
    root.add(hitch);

    // --- 1. Old Faded Farm Tractor (-Z North: z = -1.84 .. +0.06) ---
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 1.38), tractorOlive);
    hood.position.set(0, 0.94, -1.16);
    root.add(hood);
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 1.34), rustPatch);
    hoodTop.position.set(0, 1.30, -1.16);
    root.add(hoodTop);
    const radGrille = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.12), slateDark);
    radGrille.position.set(0, 0.94, -1.86);
    root.add(radGrille);
    for (const side of [-1, 1]) {
        const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.08), teamRed);
        hStripe.position.set(side * 0.41, 1.02, -1.16);
        markTeam(hStripe);
        root.add(hStripe);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.48, 1.02, -1.84);
        root.add(lamp);
        // Rear curved steel tractor fenders over tall drive wheels
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.96), tractorOlive);
        fender.position.set(side * 0.84, 1.32, -0.32);
        root.add(fender);
    }

    // Tall vertical exhaust stack with brass rain-flap cap
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.86, 8), slateDark);
    exhaust.position.set(0.28, 1.72, -1.36);
    root.add(exhaust);
    const exhaustCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), brass);
    exhaustCap.position.set(0.28, 2.16, -1.36);
    root.add(exhaustCap);

    // Operator platform, steering column, seat & canvas canopy with crimson team trim
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.84), slateDark);
    floor.position.set(0, 0.68, -0.30);
    root.add(floor);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.40), leatherMat);
    seat.position.set(0, 1.04, -0.18);
    root.add(seat);
    const wheelStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.60, 6), ironSteel);
    wheelStem.rotation.x = 0.42;
    wheelStem.position.set(0, 1.18, -0.58);
    root.add(wheelStem);
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 10), slateDark);
    steerWheel.rotation.x = 1.15;
    steerWheel.position.set(0, 1.42, -0.46);
    root.add(steerWheel);

    for (const [px, pz] of [[-0.50, -0.62], [0.50, -0.62], [-0.50, 0.02], [0.50, 0.02]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.82, 6), ironSteel);
        post.position.set(px, 1.66, pz);
        root.add(post);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.82), canvasTop);
    canopy.position.set(0, 2.08, -0.30);
    root.add(canopy);
    for (const sz of [-0.68, 0.08]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.07, 0.09), teamRed);
        tx.position.set(0, 2.13, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.55, 0.55]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.68), teamRed);
        tz.position.set(sx, 2.13, -0.30);
        markTeam(tz);
        root.add(tz);
    }

    // --- 2. Front Reciprocating Reaper / Sickle-Bar Mower (compact width ±1.26) ---
    for (const sx of [-0.46, 0.46]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.58), ironSteel);
        arm.position.set(sx, 0.42, -1.94);
        root.add(arm);
    }
    const cutterGroup = new THREE.Group();
    root.add(cutterGroup);
    const mowerBar = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.14, 0.24), rustPatch);
    mowerBar.position.set(0, 0.34, -2.18);
    cutterGroup.add(mowerBar);
    for (let i = -5; i <= 5; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 4), ironSteel);
        tooth.rotation.x = -Math.PI / 2;
        tooth.position.set(i * 0.21, 0.30, -2.34);
        cutterGroup.add(tooth);
    }
    for (const side of [-1, 1]) {
        const div = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.28, 0.42), brass);
        div.position.set(side * 1.24, 0.40, -2.14);
        root.add(div);
    }
    const reelGroup = new THREE.Group();
    reelGroup.position.set(0, 0.62, -2.12);
    root.add(reelGroup);
    const reelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.36, 8), ironSteel);
    reelShaft.rotation.z = Math.PI / 2;
    reelGroup.add(reelShaft);
    for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2;
        const bat = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.05, 0.08), woodPlank);
        bat.position.set(0, Math.sin(ang) * 0.24, Math.cos(ang) * 0.24);
        reelGroup.add(bat);
    }

    // --- 3. Two-Wheeled Slatted Wooden Cart / Animal Pen (+Z South: z = +0.62 .. +2.50) ---
    const cartFloor = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 1.88), woodDark);
    cartFloor.position.set(0, 0.56, 1.56);
    root.add(cartFloor);
    for (const side of [-1, 1]) {
        // Horizontal slatted animal-pen bars
        for (const [py, mat] of [[0.76, woodPlank], [1.00, woodDark], [1.24, woodPlank]]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 1.88), mat);
            rail.position.set(side * 0.76, py, 1.56);
            root.add(rail);
        }
        // Corner & mid timber posts
        for (const pz of [0.68, 1.28, 1.84, 2.44]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), woodDark);
            post.position.set(side * 0.76, 0.98, pz);
            root.add(post);
        }
        // Team-colour stripe along lower side rail
        const cStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 1.64), teamRed);
        cStripe.position.set(side * 0.82, 0.76, 1.56);
        markTeam(cStripe);
        root.add(cStripe);
    }
    for (const ez of [0.66, 2.46]) {
        for (const py of [0.76, 1.00, 1.24]) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.13, 0.09), woodPlank);
            bar.position.set(0, py, ez);
            root.add(bar);
        }
    }
    for (const sx of [-0.52, 0.52]) {
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), taillightMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(sx, 0.56, 2.52);
        root.add(tail);
    }

    // --- Harvest Cargo Fill Stages (progressive golden wheat & fodder sacks) ---
    const feedSheaf = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 0.42), wheatBright);
    feedSheaf.position.set(0, 0.46, -1.96);
    root.add(feedSheaf);

    const loadStages = [];
    for (let s = 0; s < 3; s++) {
        const g = new THREE.Group();
        const h = 0.24 + s * 0.22;
        const pile = new THREE.Mesh(new THREE.BoxGeometry(1.38, h, 1.68), s === 2 ? wheatBright : wheatGold);
        pile.position.set(0, 0.64 + h * 0.5, 1.56);
        g.add(pile);
        if (s >= 1) {
            const sack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.48), sackMat);
            sack.position.set(-0.28, 0.72 + h, 1.98);
            sack.rotation.y = 0.18;
            g.add(sack);
        }
        if (s === 2) {
            const topBundle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.96, 8), wheatGold);
            topBundle.rotation.z = Math.PI / 2;
            topBundle.position.set(0.06, 0.78 + h, 1.24);
            g.add(topBundle);
        }
        root.add(g);
        loadStages.push(g);
    }

    function applyPose(anim, frameIdx) {
        feedSheaf.visible = false;
        for (const lg of loadStages) lg.visible = false;
        cutterGroup.position.x = 0;
        reelGroup.rotation.x = 0;

        const moveStep = anim === "move" && frameIdx % 2 === 1;
        for (const wg of wheelGroups) wg.rotation.x = moveStep ? 0.52 : 0.0;

        if (anim === "move") {
            reelGroup.rotation.x = frameIdx * 0.45;
            cutterGroup.position.x = frameIdx % 2 === 1 ? 0.04 : -0.04;
        } else if (anim === "harvest") {
            feedSheaf.visible = true;
            reelGroup.rotation.x = frameIdx * 0.78;
            cutterGroup.position.x = frameIdx % 2 === 0 ? 0.07 : -0.07;
            if (frameIdx >= 1) loadStages[Math.min(2, frameIdx - 1)].visible = true;
        } else if (anim === "full") {
            loadStages[2].visible = true;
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
