/**
 * Faction B 1950s NALF Quad Gun Truck (GB-V16, sprite id `b-1950-quad-gun-truck`, like `aa`).
 * Period look (ZPU-4 quadruple 14.5 mm AA guns, 1949, on light desert truck):
 * bonneted khaki-olive light truck with slatted radiator grille, twin
 * headlamps, rounded mudguards, four wide knobby desert wheels spinning on
 * move, steel cab with split windscreen and team-marked door/hood stripes,
 * open wood-slat rear flatbed carrying a rotating AA pedestal mount with a
 * 2x2 square of four long thin 14.5 mm barrels elevated upward, four side
 * ammo drums, gun shield, and a headscarf desert gunner (recoil + quad muzzle
 * flashes on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const truckTan = materials.createArmorMaterial("#8C7F5C", { seed: 1721, seamCount: 2, rivetDensity: 0.6, wear: 0.58 });
    const truckDark = materials.createArmorMaterial("#5C563E", { seed: 1722, seamCount: 2, rivetDensity: 0.5, wear: 0.64 });
    const woodBed = materials.createArmorMaterial("#7A5634", { seed: 1723, seamCount: 2, rivetDensity: 0, wear: 0.55 });
    const teamRed = materials.createArmorMaterial("#B82929", { seed: 1724, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1725, roughness: 0.55, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4B5258", { seed: 1726, roughness: 0.42, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#C09B4E", { seed: 1727, roughness: 0.36, metalness: 0.76 });
    const scarfMat = materials.createArmorMaterial("#CFC09E", { seed: 1728, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1729, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const glassMat = materials.createArmorMaterial("#2A3B42", { seed: 1730, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Rails, Axles & 4 Wide Knobby Desert Wheels ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 3.88), darkSteel);
    frame.position.set(0, 0.48, 0.04);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    for (const wz of [-1.36, 1.18]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.88, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.42, wz);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.92, 0.42, wz);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 0.07), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.405, Math.sin(ang) * 0.405);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12), truckDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.39, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Bonneted Light Desert Truck Cab (-Z North) ---
    for (const side of [-1, 1]) {
        const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.98), truckDark);
        fFender.position.set(side * 0.88, 0.88, -1.36);
        hull.add(fFender);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.78, 0.98, -1.80);
        hull.add(lamp);
    }

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.50, 1.06), truckTan);
    bonnet.position.set(0, 1.02, -1.38);
    hull.add(bonnet);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.10), darkSteel);
    grille.position.set(0, 0.98, -1.91);
    hull.add(grille);
    for (let g = -2; g <= 2; g++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.13), truckDark);
        slat.position.set(g * 0.17, 0.98, -1.92);
        hull.add(slat);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 0.20), darkSteel);
    bumper.position.set(0, 0.58, -2.02);
    hull.add(bumper);

    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 1.02), truckTan);
    cabLower.position.set(0, 1.12, -0.44);
    hull.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 0.94), truckTan);
    cabUpper.position.set(0, 1.62, -0.44);
    hull.add(cabUpper);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.09, 0.96), truckDark);
    cabRoof.position.set(0, 1.85, -0.44);
    hull.add(cabRoof);

    for (const wx of [-0.36, 0.36]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.08), glassMat);
        pane.position.set(wx, 1.60, -0.92);
        hull.add(pane);
    }
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.58), glassMat);
        sWin.position.set(side * 0.81, 1.60, -0.44);
        hull.add(sWin);
    }

    // --- Open Low Wood-Slat Flatbed Rear Deck ---
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 2.02), woodBed);
    bed.position.set(0, 0.88, 1.02);
    hull.add(bed);
    for (const side of [-1, 1]) {
        const lowRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 2.00), truckDark);
        lowRail.position.set(side * 0.94, 1.04, 1.02);
        hull.add(lowRail);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(side * 0.72, 0.76, 2.04);
        hull.add(tail);
    }

    // Team-marked stripes on bonnet & cab doors (added AFTER base hull)
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.68), teamRed);
    hoodStripe.position.set(0, 1.29, -1.36);
    markTeam(hoodStripe);
    hull.add(hoodStripe);

    for (const side of [-1, 1]) {
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.72), teamRed);
        doorStripe.position.set(side * 0.88, 1.16, -0.44);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Spare wheel slung under left side
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.20, 12), darkSteel);
    spare.rotation.z = Math.PI / 2;
    spare.position.set(-1.00, 0.72, 0.22);
    hull.add(spare);

    // Pedestal base ring on rear bed
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.14, 14), darkSteel);
    baseRing.position.set(0, 1.02, 0.96);
    hull.add(baseRing);

    // ==========================
    // TURRET LAYER (ZPU-4 Quad 14.5mm AA mount + gunner + 2x2 barrels)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.26, 12), truckDark);
    cradleBase.position.set(0, 0.12, 0);
    turret.add(cradleBase);

    // Seated headscarf gunner behind the quad mount
    const gTorso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.30), truckTan);
    gTorso.position.set(0, 0.42, 0.38);
    turret.add(gTorso);
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
    gHead.position.set(0, 0.76, 0.36);
    turret.add(gHead);
    const gScarf = new THREE.Mesh(
        new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfMat
    );
    gScarf.position.set(0, 0.79, 0.38);
    turret.add(gScarf);
    const gBand = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 6, 12), teamRed);
    gBand.rotation.x = Math.PI / 2;
    gBand.position.set(0, 0.84, 0.38);
    markTeam(gBand);
    turret.add(gBand);

    // Elevating quad gun cradle (~20 deg upward AA stance)
    const mount = new THREE.Group();
    mount.position.set(0, 0.48, -0.08);
    mount.rotation.x = 0.34;
    turret.add(mount);

    // Compact angled steel gun shield
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.07), truckDark);
    shield.position.set(0, 0.06, -0.18);
    mount.add(shield);

    const gunsGroup = new THREE.Group();
    mount.add(gunsGroup);

    // 2x2 square of four long thin 14.5mm KPV barrels + 4 side ammo boxes
    const offsets = [
        [-0.18, 0.14], [0.18, 0.14],
        [-0.18, -0.14], [0.18, -0.14]
    ];
    const muzzlesLocal = [];
    for (const [ox, oy] of offsets) {
        const rec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.46), darkSteel);
        rec.position.set(ox, oy, -0.08);
        gunsGroup.add(rec);

        const ammoDrum = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.22), brass);
        ammoDrum.position.set(ox + (ox < 0 ? -0.16 : 0.16), oy, -0.02);
        gunsGroup.add(ammoDrum);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 1.56, 8), gunSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(ox, oy, -1.04);
        gunsGroup.add(barrel);

        muzzlesLocal.push(new THREE.Vector3(ox, 0.48 + oy + Math.sin(0.34) * 1.84, -0.08 - Math.cos(0.34) * 1.84));
    }

    // Quad muzzle flashes (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.7);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.2);
    const flashGroup = new THREE.Group();
    flashGroup.visible = false;
    mount.add(flashGroup);

    for (const [ox, oy] of offsets) {
        const fg = new THREE.Group();
        fg.position.set(ox, oy, -1.86);
        fg.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashCoreMat));
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 6), flashOuterMat);
        fCone.rotation.x = -Math.PI / 2;
        fCone.position.set(0, 0, -0.16);
        fg.add(fCone);
        flashGroup.add(fg);
    }

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.06, 0.96),
            muzzles: muzzlesLocal
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunsGroup.position.z = colIdx === 1 ? 0.16 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
