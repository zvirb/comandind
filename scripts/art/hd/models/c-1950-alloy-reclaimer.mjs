/**
 * Faction C 1950s GEC Alloy Reclaimer (GC-V25, sprite id `c-1950-alloy-reclaimer`, like `apc`).
 * Period look (Swiss and German scrap shears and magnet cranes of the 1950s; unarmed):
 * - Clean narrow raised-track carrier (Q54, no legs) in alpine slate-ivory over a
 *   Gotthard-granite lower tub (animated tread belt toggle on `move`).
 * - Optical blue-grey glazed forward cab with dark steel mullions, headlamps,
 *   hollow `markTeam` perimeter roof trim & side stripes, and a compact battery box
 *   with a small GT09 blue (`#0E94F5`) sight-window (never green).
 * - Port-forward folding stainless-and-dark-steel hydraulic scrap shear jaw.
 * - Starboard-forward short articulated crane arm carrying a circular steel electromagnet disc.
 * - Rear deck fitted with three neat partitioned steel sorting boxes holding sorted
 *   steel/alloy billets and clean geometric porcelain-enamel plaques (no text, no brand logos).
 * - Strictly unarmed (`layers: { hull, fx }`, `markers: { muzzles: [] }`): `fx` lights
 *   an amber magnet energize lamp and subtle shear/magnet contact spark on `colIdx === 1`.
 * - NO bare copper (Tier 1).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2451, seamCount: 3, rivetDensity: 0.65, wear: 0.30 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2452, seamCount: 2, rivetDensity: 0.45, wear: 0.24 });
    const granite = materials.createArmorMaterial("#6C7276", { seed: 2453, seamCount: 2, rivetDensity: 0.6, wear: 0.40 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2454, seamCount: 2, rivetDensity: 0.5, wear: 0.34 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2455, roughness: 0.28, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2456, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2457, roughness: 0.34, metalness: 0.80 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.52 });
    const enamelBlue = new THREE.MeshStandardMaterial({ color: "#2D6A9F", roughness: 0.24, metalness: 0.08 });
    const enamelIvory = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.24, metalness: 0.06 });
    const enamelGold = new THREE.MeshStandardMaterial({ color: "#C9A13E", roughness: 0.26, metalness: 0.18 });
    const alloyMid = materials.createMetalMaterial("#8A949A", { seed: 2458, roughness: 0.34, metalness: 0.78 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    // Cherenkovite battery sight-window — GT09 blue, NEVER green!
    const batteryBlue = materials.createEmissiveMaterial("#0E94F5", 1.35);
    const amberOn = materials.createEmissiveMaterial("#FFB028", 2.8);
    const sparkCore = materials.createEmissiveMaterial("#FFF6D0", 3.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Narrow Raised Track Bogies (Q54, no legs!) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 0.90;
        const tw = 0.26;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.10, 3.68), treadMatA);
        upper.position.set(tx, 0.78, 0.06);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.10, 3.16), treadMatA);
        lower.position.set(tx, 0.05, 0.06);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, tw, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.42, 0.06 + endZ * 1.72);
            hull.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, tw + 0.05, 8), granite);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.42, 0.06 + endZ * 1.72);
            hull.add(hub);
        }

        for (let i = -1.5; i <= 1.5; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, tw + 0.02, 10), darkSteel);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.27, 0.06 + i * 0.76);
            hull.add(rw);
        }

        // Raised suspension frame beam above narrow track
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.20, 3.52), granite);
        beam.position.set(side * 0.88, 0.88, 0.06);
        hull.add(beam);

        const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 3.12), ivoryMain);
        sideSkirt.position.set(side * 0.96, 0.98, 0.06);
        hull.add(sideSkirt);
        // Targeted flank team stripe
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 1.12), ivoryHi);
        flankStripe.position.set(side * 1.03, 0.99, -0.34);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- Narrow High-Clearance Lower Hull Tub (Gotthard Granite) ---
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 3.82), granite);
    tub.position.set(0, 0.68, 0.06);
    hull.add(tub);

    const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 3.86), ivoryMain);
    deckPlate.position.set(0, 1.02, 0.06);
    hull.add(deckPlate);

    // Compact brass-latched Cherenkovite battery pack on port skirt (GT09 blue sight window)
    const battBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.58), slateRoof);
    battBox.position.set(-0.92, 1.24, -0.18);
    hull.add(battBox);
    const battGlow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.20), batteryBlue);
    battGlow.position.set(-1.05, 1.24, -0.18);
    hull.add(battGlow);
    const battLatch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.08), brass);
    battLatch.position.set(-1.04, 1.38, -0.02);
    hull.add(battLatch);

    // Front headlamps & rear taillights
    for (const sx of [-0.62, 0.62]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.02, -1.90);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 0.98, 2.00);
        hull.add(tail);
    }

    // --- Glazed Forward Alpine Operator Cab (-Z North) ---
    const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 1.12), ivoryMain);
    cabBase.position.set(0, 1.30, -1.10);
    hull.add(cabBase);
    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.42, 1.00), opticalGlass);
    cabUpper.position.set(0, 1.70, -1.08);
    hull.add(cabUpper);
    // Dark steel window mullions
    for (const sx of [-0.66, 0.0, 0.66]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.08), darkSteel);
        post.position.set(sx, 1.70, -1.58);
        hull.add(post);
    }
    for (const sx of [-0.66, 0.66]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.08), darkSteel);
        post.position.set(sx, 1.70, -0.58);
        hull.add(post);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.10, 1.14), slateRoof);
    cabRoof.position.set(0, 1.96, -1.08);
    hull.add(cabRoof);

    // Hollow perimeter team trim frame around cab roof (not a filled roof slab)
    for (const sz of [-1.61, -0.55]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.07, 0.10), ivoryHi);
        bar.position.set(0, 2.02, sz);
        markTeam(bar);
        hull.add(bar);
    }
    for (const sx of [-0.69, 0.69]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 1.12), ivoryHi);
        bar.position.set(sx, 2.02, -1.08);
        markTeam(bar);
        hull.add(bar);
    }

    // --- Port-Forward Folding Hydraulic Scrap Shear Jaw (-X, -Z) ---
    const shearMount = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.36), darkSteel);
    shearMount.position.set(-0.56, 1.18, -1.78);
    hull.add(shearMount);
    const shearBoom = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.88), stainless);
    shearBoom.position.set(-0.62, 1.32, -2.14);
    shearBoom.rotation.x = 0.22;
    hull.add(shearBoom);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.56, 8), stainless);
    piston.rotation.x = Math.PI * 0.42;
    piston.position.set(-0.62, 1.48, -2.02);
    hull.add(piston);
    // Scissor jaws angled open forward
    const jawUpper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.54), darkSteel);
    jawUpper.position.set(-0.62, 1.36, -2.62);
    jawUpper.rotation.x = -0.34;
    hull.add(jawUpper);
    const jawLower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.54), stainless);
    jawLower.position.set(-0.62, 1.16, -2.62);
    jawLower.rotation.x = 0.28;
    hull.add(jawLower);
    const pivotPin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8), brass);
    pivotPin.rotation.z = Math.PI / 2;
    pivotPin.position.set(-0.62, 1.26, -2.42);
    hull.add(pivotPin);

    // --- Starboard-Forward Short Articulated Magnet Crane (+X, -Z) ---
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.30, 10), granite);
    turretBase.position.set(0.68, 1.24, -0.34);
    hull.add(turretBase);
    const armLower = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 1.12), ivoryHi);
    armLower.position.set(0.84, 1.76, -0.68);
    armLower.rotation.x = 0.72;
    hull.add(armLower);
    const armUpper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.92), stainless);
    armUpper.position.set(0.84, 2.08, -1.42);
    armUpper.rotation.x = -0.18;
    hull.add(armUpper);
    const brassPivot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 8), brass);
    brassPivot.rotation.z = Math.PI / 2;
    brassPivot.position.set(0.84, 2.10, -1.04);
    hull.add(brassPivot);
    // Suspension cable & circular steel electromagnet disc
    const magCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), darkSteel);
    magCable.position.set(0.84, 1.76, -1.86);
    hull.add(magCable);
    const magYoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), brass);
    magYoke.position.set(0.84, 1.54, -1.86);
    hull.add(magYoke);
    const magDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.16, 16), darkSteel);
    magDisc.position.set(0.84, 1.40, -1.86);
    hull.add(magDisc);
    const magRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 6, 16), stainless);
    magRim.rotation.x = Math.PI / 2;
    magRim.position.set(0.84, 1.44, -1.86);
    hull.add(magRim);

    // --- Three Partitioned Steel Sorting Boxes with Geometric Enamel Plaques ---
    const boxSpecs = [
        { z: 0.24, billetMat: stainless, plaqueMat: enamelBlue },
        { z: 0.90, billetMat: alloyMid, plaqueMat: enamelIvory },
        { z: 1.56, billetMat: brass, plaqueMat: enamelGold }
    ];
    for (const bs of boxSpecs) {
        const boxW = 1.66;
        const boxD = 0.56;
        const boxH = 0.52;
        const boxFloor = new THREE.Mesh(new THREE.BoxGeometry(boxW, 0.08, boxD), darkSteel);
        boxFloor.position.set(0, 1.12, bs.z);
        hull.add(boxFloor);
        for (const side of [-1, 1]) {
            const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, boxH, boxD), stainless);
            sideWall.position.set(side * (boxW * 0.5 - 0.04), 1.38, bs.z);
            hull.add(sideWall);
            // Clean geometric porcelain-enamel plaque (zero text, zero real brands)
            const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.34), enamelIvory);
            plaque.position.set(side * (boxW * 0.5 + 0.015), 1.40, bs.z);
            hull.add(plaque);
            const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 8), bs.plaqueMat);
            emblem.rotation.z = Math.PI / 2;
            emblem.position.set(side * (boxW * 0.5 + 0.02), 1.40, bs.z);
            hull.add(emblem);
        }
        for (const dz of [-boxD * 0.5 + 0.04, boxD * 0.5 - 0.04]) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, 0.08), slateRoof);
            wall.position.set(0, 1.38, bs.z + dz);
            hull.add(wall);
        }
        // Sorted metal billets neatly stacked inside each sorting box
        for (let bx = -0.48; bx <= 0.48 + 0.01; bx += 0.32) {
            const billet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.34), bs.billetMat);
            billet.position.set(bx, 1.36, bs.z);
            hull.add(billet);
        }
    }

    // ==========================================================
    // FX LAYER — magnet energize amber lamp & tiny contact spark (no muzzle flash!)
    // ==========================================================
    const fx = new THREE.Group();
    fx.visible = false;
    root.add(fx);

    const workFx = new THREE.Group();
    fx.add(workFx);
    const magLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), amberOn);
    magLamp.position.set(0.84, 1.56, -1.72);
    workFx.add(magLamp);
    const shearSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), sparkCore);
    shearSpark.position.set(-0.62, 1.24, -2.84);
    workFx.add(shearSpark);
    const magSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), sparkCore);
    magSpark.position.set(0.84, 1.28, -1.86);
    workFx.add(magSpark);

    function applyFrame(layerName, colIdx) {
        if (layerName === "hull") {
            const tm = colIdx === 1 ? treadMatB : treadMatA;
            for (const m of treadMeshes) m.material = tm;
        } else if (layerName === "fx") {
            workFx.visible = colIdx === 1;
        }
    }

    applyFrame("hull", 0);
    applyFrame("fx", 0);

    return {
        root,
        layers: { hull, fx },
        markers: { muzzles: [] },
        applyFrame
    };
}
