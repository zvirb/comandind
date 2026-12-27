/**
 * Faction B 1950s NALF Troop Truck (GB-V11, sprite id `b-1950-troop-truck`, like `apc`).
 * Period look (1950s surplus bonneted army lorry): long olive-khaki rounded
 * bonnet with slatted steel radiator grille, rounded front mudguards, six
 * knobby wheels (dual rear tandem axles) spinning on move, split-windscreen
 * cab with painted team-marked door stripes, open-back wood-slat troop bed
 * lined with visible stacked tan sandbags, patched olive/tan canvas hoop canopy
 * rolled open at the rear tailgate with a painted team band across the roof,
 * and a light cab-roof ring pintle MG (recoil + flash on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#676A50", { seed: 1451, seamCount: 3, rivetDensity: 0.7, wear: 0.58 });
    const oliveDark = materials.createArmorMaterial("#484B39", { seed: 1452, seamCount: 2, rivetDensity: 0.5, wear: 0.65 });
    const canvasMain = materials.createArmorMaterial("#9B8E69", { seed: 1453, seamCount: 2, rivetDensity: 0, wear: 0.65 });
    const canvasPatch = materials.createArmorMaterial("#7E7654", { seed: 1454, seamCount: 1, rivetDensity: 0, wear: 0.72 });
    const sandbagMat = materials.createArmorMaterial("#B8A47B", { seed: 1455, seamCount: 1, rivetDensity: 0, wear: 0.68 });
    const woodSlat = materials.createArmorMaterial("#7A5634", { seed: 1456, seamCount: 2, rivetDensity: 0, wear: 0.55 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1457, seamCount: 1, rivetDensity: 0, wear: 0.36 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 1458, roughness: 0.56, metalness: 0.70 });
    const gunSteel = materials.createMetalMaterial("#4D545C", { seed: 1459, roughness: 0.42, metalness: 0.76 });
    const glassMat = materials.createArmorMaterial("#2A3B42", { seed: 1460, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Rails, Axles & 6 Knobby Wheels (1 front + 2 rear tandem) ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 4.18), darkSteel);
    frame.position.set(0, 0.50, 0.04);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    const axles = [
        { z: -1.46, w: 0.28, x: 0.90 }, // front steer
        { z: 0.58, w: 0.36, x: 0.92 },  // rear axle 1 (dual-tire look)
        { z: 1.50, w: 0.36, x: 0.92 }   // rear axle 2 (dual-tire look)
    ];
    for (const ax of axles) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.90, 8), darkSteel);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.42, ax.z);
        hull.add(bar);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * ax.x, 0.42, ax.z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, ax.w, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(ax.w + 0.015, 0.06, 0.07), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.405, Math.sin(ang) * 0.405);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, ax.w + 0.025, 12), oliveDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, ax.w + 0.055, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Rounded Front Mudguards & Long Surplus Bonnet (-Z North) ---
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 1.06), oliveDark);
        fender.position.set(side * 0.88, 0.88, -1.46);
        hull.add(fender);

        const fenderSlope = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.36), oliveDark);
        fenderSlope.position.set(side * 0.88, 0.78, -2.02);
        fenderSlope.rotation.x = 0.62;
        hull.add(fenderSlope);

        // Running board step under cab door
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.86), darkSteel);
        step.position.set(side * 0.88, 0.60, -0.56);
        hull.add(step);

        // Round headlamps mounted atop mudguards
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.82, 0.99, -1.94);
        hull.add(lamp);
    }

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.56, 1.18), oliveMain);
    bonnet.position.set(0, 1.04, -1.44);
    hull.add(bonnet);

    const bonnetTop = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.64, 1.18, 12, 1, false, 0, Math.PI), oliveMain);
    bonnetTop.rotation.z = Math.PI / 2;
    bonnetTop.rotation.y = Math.PI / 2;
    bonnetTop.scale.set(1.0, 0.28, 1.0);
    bonnetTop.position.set(0, 1.32, -1.44);
    hull.add(bonnetTop);

    // Slatted vertical steel radiator grille + heavy bumper
    const radBox = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.46, 0.12), darkSteel);
    radBox.position.set(0, 1.00, -2.04);
    hull.add(radBox);
    for (let g = -2; g <= 2; g++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.15), oliveDark);
        slat.position.set(g * 0.17, 1.00, -2.05);
        hull.add(slat);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.18, 0.22), darkSteel);
    bumper.position.set(0, 0.60, -2.14);
    hull.add(bumper);

    // --- Split-Windscreen Steel Cab ---
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.66, 1.06), oliveMain);
    cabLower.position.set(0, 1.14, -0.44);
    hull.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 0.98), oliveMain);
    cabUpper.position.set(0, 1.66, -0.44);
    hull.add(cabUpper);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.10, 1.00), oliveDark);
    cabRoof.position.set(0, 1.90, -0.44);
    hull.add(cabRoof);

    // Split windscreen glass panes
    for (const wx of [-0.36, 0.36]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.08), glassMat);
        pane.position.set(wx, 1.64, -0.94);
        hull.add(pane);
    }
    // Side door windows & side mirrors
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.62), glassMat);
        sWin.position.set(side * 0.83, 1.64, -0.44);
        hull.add(sWin);

        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), darkSteel);
        mirror.position.set(side * 0.94, 1.60, -0.84);
        hull.add(mirror);

        // Painted team-marked stripes on cab doors (added cleanly outside cabLower)
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.72), teamRed);
        doorStripe.position.set(side * 0.90, 1.18, -0.44);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Cab roof gun ring collar
    const gunRing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12), darkSteel);
    gunRing.position.set(0, 1.96, -0.44);
    hull.add(gunRing);

    // --- Open-Back Wood-Slat Troop Bed + Stacked Sandbags ---
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.00, 0.16, 2.28), woodSlat);
    bedFloor.position.set(0, 0.84, 1.12);
    hull.add(bedFloor);

    // Wood side slats & tailgate
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 2.26), woodSlat);
        wall.position.set(side * 0.96, 1.18, 1.12);
        hull.add(wall);
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.42, 0.10), woodSlat);
    tailgate.position.set(0, 1.10, 2.22);
    hull.add(tailgate);

    // Stacked tan burlap sandbags visible inside open rear bed floor & along tailgate
    const bagPositions = [
        [-0.48, 1.02, 1.88], [0.0, 1.02, 1.88], [0.48, 1.02, 1.88],
        [-0.36, 1.22, 1.84], [0.22, 1.22, 1.86],
        [-0.54, 1.02, 1.48], [0.02, 1.02, 1.46], [0.54, 1.02, 1.48],
        [-0.56, 1.02, 1.08], [0.56, 1.02, 1.08]
    ];
    for (const [bx, by, bz] of bagPositions) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.19, 0.28), sandbagMat);
        bag.position.set(bx, by, bz);
        bag.rotation.y = ((bx + bz) * 0.25) % 0.22 - 0.11;
        hull.add(bag);
    }

    // Rear taillights & bumper
    for (const sx of [-0.74, 0.74]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 0.78, 2.26);
        hull.add(tail);
    }

    // --- Patched Canvas Hoop Canopy (rolled open at rear so sandbags read clearly!) ---
    const canopyLen = 1.66;
    const canopyZ = 0.84;

    const canopyTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.98, 0.98, canopyLen, 14, 1, false, 0, Math.PI),
        canvasMain
    );
    canopyTop.rotation.z = Math.PI / 2;
    canopyTop.rotation.y = Math.PI / 2;
    canopyTop.scale.set(1.0, 0.62, 1.0);
    canopyTop.position.set(0, 1.56, canopyZ);
    hull.add(canopyTop);

    // Side canvas curtains
    for (const side of [-1, 1]) {
        const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, canopyLen), canvasMain);
        curtain.position.set(side * 0.96, 1.54, canopyZ);
        hull.add(curtain);
    }

    // Darker canvas hoop ridges across canopy
    for (const hz of [0.22, 0.66, 1.12, 1.56]) {
        const hoop = new THREE.Mesh(
            new THREE.CylinderGeometry(1.00, 1.00, 0.09, 14, 1, true, 0, Math.PI),
            oliveDark
        );
        hoop.rotation.z = Math.PI / 2;
        hoop.rotation.y = Math.PI / 2;
        hoop.scale.set(1.0, 0.63, 1.0);
        hoop.position.set(0, 1.56, hz);
        hull.add(hoop);
    }

    // Mismatched sewn canvas repair patches
    const patch1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.44), canvasPatch);
    patch1.position.set(-0.34, 2.16, 0.56);
    patch1.rotation.z = 0.14;
    hull.add(patch1);
    const patch2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.40), canvasPatch);
    patch2.position.set(0.42, 2.10, 1.24);
    patch2.rotation.z = -0.22;
    hull.add(patch2);

    // Painted team identification band across canvas roof (added AFTER canopy)
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.065, 0.36), teamRed);
    roofBand.position.set(0, 2.18, 0.90);
    markTeam(roofBand);
    hull.add(roofBand);

    // Front spare wheel slung beside bed
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 12), darkSteel);
    spare.rotation.z = Math.PI / 2;
    spare.position.set(-1.04, 0.88, 0.06);
    hull.add(spare);

    // ==========================
    // TURRET LAYER (Cab roof pintle MG + recoil + muzzle flash)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.28, 8), darkSteel);
    pintle.position.set(0, 0.12, 0);
    turret.add(pintle);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.40), darkSteel);
    receiver.position.set(0, 0.28, -0.06);
    gunGroup.add(receiver);

    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.22), oliveDark);
    ammoBox.position.set(-0.14, 0.28, -0.08);
    gunGroup.add(ammoBox);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.72, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.29, -0.58);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.29, -0.98);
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
            turretPivot: new THREE.Vector3(0, 1.98, -0.44),
            muzzles: [new THREE.Vector3(0, 0.29, -0.96)]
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
