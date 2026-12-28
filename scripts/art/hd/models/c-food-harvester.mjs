/**
 * Faction C 1950s GEC Alpine Forage Tractor (GC-U21, sprite id `c-food-harvester`, role `food-harvester`).
 * Period look (1947-1956 Swiss diesel mountain tractor on NW01 tracks + covered livestock trailer; 1x harvester size):
 * - Alpine slate-ivory tractor (-Z North) over Gotthard-granite chassis on a compact NW01 raised
 *   dual-track base (no legs, Q54; animated `treadMatA`/`treadMatB` toggle on `move`).
 * - Enclosed glazed Swiss operator cab with hollow `markTeam` roof collar, headlamps & brass horn.
 * - Wide front reciprocating sickle-bar mower & rotating 4-bat reel (`z = -2.14`, compact width ±1.24).
 * - Coupled slatted wooden/aluminium livestock & forage trailer (+Z South) under a light pitched
 *   slate-ivory alpine canopy roof on corner posts so empty/harvest/full loads stay clearly visible.
 * - Strictly unarmed (`muzzles: []`), NO bare copper (Tier 1), NO Tesla coils/domes/lightning.
 * - Faction C `idle` has 2 frames (`fps: 4`): NEVER toggle cargo or mower parts across `idle` frames 0 and 1!
 * - Animations (`idle: 2`, `move: 2`, `fire: 2`, `death: 3`, `harvest: 4`, `full: 1`):
 *   - `idle` (2): empty slatted trailer, static across both frames.
 *   - `move` (2): track belt toggle, trailer wheels rotate, reel turns slightly.
 *   - `harvest` (4): spinning reel, oscillating sickle bar, golden wheat sheaves progressively filling trailer.
 *   - `full` (1): brimming golden wheat sheaves & fodder sacks filling the trailer pen.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2151, seamCount: 3, rivetDensity: 0.50, wear: 0.28 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2152, seamCount: 2, rivetDensity: 0.35, wear: 0.22 });
    const granite = materials.createArmorMaterial("#666C70", { seed: 2153, seamCount: 2, rivetDensity: 0.55, wear: 0.36 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2154, seamCount: 2, rivetDensity: 0.45, wear: 0.32 });
    const aluminium = materials.createMetalMaterial("#C8D2D8", { seed: 2155, roughness: 0.26, metalness: 0.84 });
    const darkSteel = materials.createMetalMaterial("#3A4147", { seed: 2156, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2157, roughness: 0.32, metalness: 0.82 });
    const woodPlank = materials.createArmorMaterial("#A68256", { seed: 2158, seamCount: 2, rivetDensity: 0, wear: 0.45 });
    const woodDark = materials.createArmorMaterial("#755736", { seed: 2159, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const tireMat = materials.createArmorMaterial("#353B41", { seed: 2160, seamCount: 0, rivetDensity: 0, wear: 0.46 });
    const teamStripeMat = materials.createArmorMaterial("#C8CFD4", { seed: 2161, seamCount: 1, rivetDensity: 0.10, wear: 0.20 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const wheatGold = new THREE.MeshStandardMaterial({ color: "#DFB23B", roughness: 0.86, metalness: 0.02, flatShading: true });
    const wheatBright = new THREE.MeshStandardMaterial({ color: "#F2CE5E", roughness: 0.82, metalness: 0.02, flatShading: true });
    const sackMat = materials.createArmorMaterial("#C0AF84", { seed: 2162, seamCount: 1, rivetDensity: 0, wear: 0.46 });

    const root = new THREE.Group();

    // --- 1. Compact NW01 Raised Dual-Track Tractor Base (-Z North, no legs!) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 0.72;
        const tw = 0.28;
        const upper = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.10, 1.82), treadMatA);
        upper.position.set(tx, 0.58, -0.82);
        root.add(upper);
        treadMeshes.push(upper);
        const lower = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.10, 1.54), treadMatA);
        lower.position.set(tx, 0.05, -0.82);
        root.add(lower);
        treadMeshes.push(lower);
        for (const ez of [-1.62, -0.02]) {
            const spr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, tw, 10), treadMatA);
            spr.rotation.z = Math.PI / 2;
            spr.position.set(tx, 0.32, ez);
            root.add(spr);
            treadMeshes.push(spr);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, tw + 0.05, 8), aluminium);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.32, ez);
            root.add(hub);
        }
        for (const wz of [-1.22, -0.82, -0.42]) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, tw - 0.03, 8), granite);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.22, wz);
            root.add(rw);
        }
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 1.98), granite);
        fender.position.set(tx, 0.68, -0.82);
        root.add(fender);
    }

    // --- Tractor Engine Hood & Glazed Swiss Operator Cab ---
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 1.84), granite);
    chassis.position.set(0, 0.44, -0.82);
    root.add(chassis);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.56, 1.02), ivoryMain);
    hood.position.set(0, 0.90, -1.26);
    root.add(hood);
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.10, 0.98), ivoryHi);
    hoodTop.position.set(0, 1.22, -1.26);
    root.add(hoodTop);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.08), darkSteel);
    grille.position.set(0, 0.88, -1.78);
    root.add(grille);
    for (const gy of [0.76, 0.88, 1.00]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.045, 0.10), aluminium);
        slat.position.set(0, gy, -1.80);
        root.add(slat);
    }
    for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 8), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.54, 0.96, -1.74);
        root.add(lamp);
        const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.88), teamStripeMat);
        hStripe.position.set(side * 0.50, 0.98, -1.26);
        markTeam(hStripe);
        root.add(hStripe);
    }

    // Glazed Swiss mountain tractor cab
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.48, 0.92), ivoryMain);
    cabLower.position.set(0, 0.98, -0.32);
    root.add(cabLower);
    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.48, 0.86), ivoryHi);
    cabUpper.position.set(0, 1.46, -0.32);
    root.add(cabUpper);
    for (const sx of [-0.30, 0.30]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.07), opticalGlass);
        win.position.set(sx, 1.48, -0.76);
        root.add(win);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.46), opticalGlass);
        sWin.position.set(side * 0.65, 1.48, -0.32);
        root.add(sWin);
        const dStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.72), teamStripeMat);
        dStripe.position.set(side * 0.70, 1.04, -0.32);
        markTeam(dStripe);
        root.add(dStripe);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.09, 0.90), slateRoof);
    cabRoof.position.set(0, 1.74, -0.32);
    root.add(cabRoof);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 0.22, 8), brass);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0.38, 1.84, -0.46);
    root.add(horn);
    for (const sz of [-0.72, 0.08]) {
        const tx = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.09), teamStripeMat);
        tx.position.set(0, 1.81, sz);
        markTeam(tx);
        root.add(tx);
    }
    for (const sx of [-0.63, 0.63]) {
        const tz = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.72), teamStripeMat);
        tz.position.set(sx, 1.81, -0.32);
        markTeam(tz);
        root.add(tz);
    }

    // --- 2. Front Reciprocating Sickle-Bar Mower & Rotating Reel (width ±1.24) ---
    for (const sx of [-0.46, 0.46]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.56), aluminium);
        arm.position.set(sx, 0.40, -1.90);
        root.add(arm);
    }
    const cutterGroup = new THREE.Group();
    root.add(cutterGroup);
    const mowerBar = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.14, 0.24), granite);
    mowerBar.position.set(0, 0.32, -2.14);
    cutterGroup.add(mowerBar);
    for (let i = -5; i <= 5; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18, 4), aluminium);
        tooth.rotation.x = -Math.PI / 2;
        tooth.position.set(i * 0.21, 0.28, -2.30);
        cutterGroup.add(tooth);
    }
    for (const side of [-1, 1]) {
        const div = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.28, 0.40), brass);
        div.position.set(side * 1.22, 0.38, -2.10);
        root.add(div);
    }
    const reelGroup = new THREE.Group();
    reelGroup.position.set(0, 0.60, -2.08);
    root.add(reelGroup);
    const reelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.32, 8), aluminium);
    reelShaft.rotation.z = Math.PI / 2;
    reelGroup.add(reelShaft);
    for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2;
        const bat = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.05, 0.08), ivoryHi);
        bat.position.set(0, Math.sin(ang) * 0.24, Math.cos(ang) * 0.24);
        reelGroup.add(bat);
    }

    // --- 3. Coupled Slatted Livestock & Forage Trailer with Pitched Canopy (+Z South) ---
    const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.72), aluminium);
    hitch.position.set(0, 0.46, 0.34);
    root.add(hitch);

    const wheelGroups = [];
    for (const side of [-1, 1]) {
        const wg = new THREE.Group();
        wg.position.set(side * 0.88, 0.40, 1.58);
        root.add(wg);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.22, 12), tireMat);
        tire.rotation.z = Math.PI / 2;
        wg.add(tire);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 8), ivoryMain);
        rim.rotation.z = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.30, 8), aluminium);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
        wheelGroups.push(wg);
    }
    const trailerAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.76, 8), darkSteel);
    trailerAxle.rotation.z = Math.PI / 2;
    trailerAxle.position.set(0, 0.40, 1.58);
    root.add(trailerAxle);

    const trailerFloor = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.12, 1.88), woodDark);
    trailerFloor.position.set(0, 0.54, 1.58);
    root.add(trailerFloor);
    for (const side of [-1, 1]) {
        // Low solid side skirt + slatted open upper sides so cargo remains visible!
        const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 1.88), ivoryMain);
        lowWall.position.set(side * 0.76, 0.74, 1.58);
        root.add(lowWall);
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 1.88), woodPlank);
        slat.position.set(side * 0.76, 1.06, 1.58);
        root.add(slat);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 1.62), teamStripeMat);
        stripe.position.set(side * 0.82, 0.74, 1.58);
        markTeam(stripe);
        root.add(stripe);
        // Slim corner roof posts
        for (const pz of [0.70, 1.58, 2.46]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.12, 0.07), aluminium);
            post.position.set(side * 0.76, 1.16, pz);
            root.add(post);
        }
    }
    for (const ez of [0.68, 2.48]) {
        const endWall = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.34, 0.09), ivoryMain);
        endWall.position.set(0, 0.76, ez);
        root.add(endWall);
    }
    for (const sx of [-0.52, 0.52]) {
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), taillightMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(sx, 0.54, 2.54);
        root.add(tail);
    }
    // Pitched slate-ivory alpine canopy roof over trailer (raised high so sides clearly show load)
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 1.98), ivoryHi);
    roofL.position.set(-0.43, 1.77, 1.58);
    roofL.rotation.z = 0.22;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 1.98), ivoryHi);
    roofR.position.set(0.43, 1.77, 1.58);
    roofR.rotation.z = -0.22;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 2.00), slateRoof);
    ridge.position.set(0, 1.86, 1.58);
    root.add(roofL, roofR, ridge);

    // --- Harvest Cargo Fill Stages (progressive golden wheat & fodder sacks) ---
    const feedSheaf = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 0.40), wheatBright);
    feedSheaf.position.set(0, 0.44, -1.92);
    root.add(feedSheaf);

    const loadStages = [];
    for (let s = 0; s < 3; s++) {
        const g = new THREE.Group();
        const h = 0.24 + s * 0.22;
        const pile = new THREE.Mesh(new THREE.BoxGeometry(1.36, h, 1.66), s === 2 ? wheatBright : wheatGold);
        pile.position.set(0, 0.62 + h * 0.5, 1.58);
        g.add(pile);
        if (s >= 1) {
            const sack = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.24, 0.46), sackMat);
            sack.position.set(-0.28, 0.70 + h, 1.96);
            sack.rotation.y = 0.14;
            g.add(sack);
        }
        root.add(g);
        loadStages.push(g);
    }

    function applyPose(anim, frameIdx) {
        feedSheaf.visible = false;
        for (const lg of loadStages) lg.visible = false;
        cutterGroup.position.x = 0;
        reelGroup.rotation.x = 0;

        // Faction C `idle` has 2 frames (`fps: 4`) — keep completely static across both frames!
        const treadMat = (anim === "move" && frameIdx % 2 === 1) ? treadMatB : treadMatA;
        for (const tm of treadMeshes) tm.material = treadMat;
        const wheelRot = (anim === "move" && frameIdx % 2 === 1) ? 0.52 : 0.0;
        for (const wg of wheelGroups) wg.rotation.x = wheelRot;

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
