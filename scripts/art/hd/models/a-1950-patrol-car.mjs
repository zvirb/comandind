/**
 * Faction A 1950s UNCC Six-Wheel Patrol Car (GA-V07, sprite id `a-1950-patrol-car`, like `scout`).
 * Period look (Alvis Saracen 6x6 armoured car, 1952): olive-drab riveted sloped
 * nose, six equal knobby rubber wheels (3 per side), armoured driver's visor
 * hatch, rear twin troop doors, external stowage bins, jerrycan and spare wheel,
 * whip aerial, small round cast turret with Browning MG (recoil + flash on fire)
 * and a side-mounted searchlight drum, pale-blue UN team-marked turret band and
 * bonnet stripe.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#666B50", { seed: 1361, seamCount: 3, rivetDensity: 1.0, wear: 0.45 });
    const oliveLight = materials.createArmorMaterial("#787D5E", { seed: 1362, seamCount: 2, rivetDensity: 0.8, wear: 0.38 });
    const oliveDark = materials.createArmorMaterial("#4A4F3B", { seed: 1363, seamCount: 2, rivetDensity: 0.6, wear: 0.55 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1364, seamCount: 1, rivetDensity: 0.3, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#34393E", { seed: 1365, roughness: 0.54, metalness: 0.68 });
    const gunSteel = materials.createMetalMaterial("#4F565E", { seed: 1366, roughness: 0.42, metalness: 0.78 });
    const canvasRoll = materials.createArmorMaterial("#8C7E5C", { seed: 1367, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const headlampMat = materials.createEmissiveMaterial("#FFF1B8", 1.5);
    const searchLensMat = materials.createEmissiveMaterial("#FFF8DC", 2.0);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const visorGlass = materials.createArmorMaterial("#222C30", { seed: 1368, seamCount: 0, rivetDensity: 0, wear: 0.1 });

    const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel || "#2B3036");
    const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel || "#2B3036");

    const root = new THREE.Group();

    // ==========================
    // HULL LAYER (~4.3m L x ~2.3m W)
    // ==========================
    const hull = new THREE.Group();
    root.add(hull);

    // Lower armored belly tub / boat-bottom chassis
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 3.86), oliveDark);
    belly.position.set(0, 0.44, 0.04);
    hull.add(belly);

    // 3 solid axles + 6 equal knobby tires (Alvis Saracen 6x6 layout)
    const wheelZ = [-1.36, 0.02, 1.38];
    const treadMeshes = [];
    const wheelGroups = [];
    for (const wz of wheelZ) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.96, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.43, wz);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.98, 0.43, wz);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.36, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.065, 0.075), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.415, Math.sin(ang) * 0.415);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 12), oliveDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.41, 8), gunSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // Flat mudguard deck fenders over all 6 wheels
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 3.84), oliveDark);
        fender.position.set(side * 0.98, 0.93, 0.02);
        hull.add(fender);

        // Stowage boxes above wheel arches
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.86), oliveMain);
        bin.position.set(side * 1.00, 1.09, 0.62);
        hull.add(bin);
    }

    // Main riveted boxy troop/crew hull (Saracen characteristic flat high sides)
    const hullCore = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.64, 2.74), oliveMain);
    hullCore.position.set(0, 1.18, 0.46);
    hull.add(hullCore);

    // Upper bevelled armor shoulders
    for (const side of [-1, 1]) {
        const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 2.66), oliveLight);
        bevel.position.set(side * 0.80, 1.44, 0.46);
        bevel.rotation.z = side * 0.38;
        hull.add(bevel);
    }

    // Flat armored roof deck
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 2.52), oliveLight);
    roof.position.set(0, 1.52, 0.46);
    hull.add(roof);

    // Team-marked pale-blue UN identification stripes on roof & bonnet
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.13, 0.42), unBlue);
    roofBand.position.set(0, 1.525, 1.24);
    markTeam(roofBand);
    hull.add(roofBand);

    // Sloped riveted front engine bonnet (-Z North)
    const bonnetBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.46, 1.26), oliveMain);
    bonnetBase.position.set(0, 0.88, -1.32);
    hull.add(bonnetBase);

    const bonnetSlope = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.20, 1.32), oliveLight);
    bonnetSlope.position.set(0, 1.12, -1.28);
    bonnetSlope.rotation.x = 0.24;
    hull.add(bonnetSlope);

    const bonnetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.21, 0.44), unBlue);
    bonnetStripe.position.set(0, 1.15, -1.16);
    bonnetStripe.rotation.x = 0.24;
    markTeam(bonnetStripe);
    hull.add(bonnetStripe);

    // Engine intake louvers on bonnet
    for (let i = 0; i < 3; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.12), darkSteel);
        louver.position.set(0, 1.24 - i * 0.045, -1.52 + i * 0.20);
        louver.rotation.x = 0.24;
        hull.add(louver);
    }

    // Sloped armored nose glacis & heavy bumper
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.34, 0.24), oliveDark);
    glacis.position.set(0, 0.72, -1.96);
    glacis.rotation.x = -0.35;
    hull.add(glacis);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.20), darkSteel);
    bumper.position.set(0, 0.56, -2.02);
    hull.add(bumper);

    // Twin armored headlamps with brush cages
    for (const sx of [-0.62, 0.62]) {
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10), oliveDark);
        housing.rotation.x = Math.PI / 2;
        housing.position.set(sx, 0.96, -1.94);
        hull.add(housing);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10), headlampMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(sx, 0.96, -1.95);
        hull.add(lens);
    }

    // Driver's armored cab front visor plate & slit
    const driverCab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.38), oliveLight);
    driverCab.position.set(0, 1.32, -0.78);
    driverCab.rotation.x = -0.32;
    hull.add(driverCab);

    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.08), visorGlass);
    visorSlit.position.set(0, 1.34, -0.96);
    visorSlit.rotation.x = -0.32;
    hull.add(visorSlit);

    // Side external jerrycan & rolled canvas tarp on rear roof
    const jerrycan = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.28), oliveDark);
    jerrycan.position.set(0.98, 1.24, -0.22);
    hull.add(jerrycan);

    const tarpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.12, 10), canvasRoll);
    tarpRoll.rotation.z = Math.PI / 2;
    tarpRoll.position.set(0, 1.62, 1.48);
    hull.add(tarpRoll);

    // Spare wheel strapped to rear-left flank
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), darkSteel);
    spareTire.rotation.z = Math.PI / 2;
    spareTire.position.set(-1.02, 1.26, 1.18);
    hull.add(spareTire);

    // Rear double troop doors & taillights
    for (const sx of [-0.36, 0.36]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.72, 0.10), oliveDark);
        door.position.set(sx, 1.12, 1.84);
        hull.add(door);
    }
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.18), darkSteel);
    rearBumper.position.set(0, 0.56, 1.98);
    hull.add(rearBumper);
    for (const sx of [-0.72, 0.72]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 0.86, 1.91);
        hull.add(tail);
    }

    // Rear whip radio aerial
    const aerialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8), darkSteel);
    aerialBase.position.set(-0.62, 1.60, 1.66);
    hull.add(aerialBase);
    const aerialMast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.92, 6), darkSteel);
    aerialMast.position.set(-0.62, 2.08, 1.66);
    hull.add(aerialMast);

    // Turret ring race collar
    const raceRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.60, 0.08, 16), darkSteel);
    raceRing.position.set(0, 1.60, 0.12);
    hull.add(raceRing);

    // ==========================
    // TURRET LAYER (centered at turretPivot)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Small round cast turret drum (Saracen style)
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.56, 0.34, 16), oliveMain);
    tBase.position.set(0, 0.17, 0);
    turret.add(tBase);

    // Pale-blue UN team-marked band around turret sides (open-ended so no hidden top cap paints the team mask)
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.518, 0.542, 0.13, 16, 1, true), unBlue);
    tBand.position.set(0, 0.15, 0);
    markTeam(tBand);
    turret.add(tBand);

    const tCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.50, 0.14, 14), oliveLight);
    tCrown.position.set(0, 0.39, 0);
    turret.add(tCrown);

    // Commander cupola hatch
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.09, 10), oliveDark);
    hatch.position.set(-0.10, 0.49, 0.06);
    turret.add(hatch);

    // Side-mounted round searchlight drum on right cheek
    const slBracket = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.12), darkSteel);
    slBracket.position.set(0.54, 0.28, -0.06);
    turret.add(slBracket);
    const slDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.22, 12), darkSteel);
    slDrum.rotation.x = Math.PI / 2;
    slDrum.position.set(0.64, 0.30, -0.14);
    turret.add(slDrum);
    const slLens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), searchLensMat);
    slLens.rotation.x = Math.PI / 2;
    slLens.position.set(0.64, 0.30, -0.25);
    turret.add(slLens);

    // Cast MG mantlet + recoiling Browning .30 cal barrel
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.22), oliveDark);
    mantlet.position.set(0, 0.22, -0.52);
    turret.add(mantlet);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.42, 8), darkSteel);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(0, 0.22, -0.78);
    gunGroup.add(jacket);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.56, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.22, -1.12);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.5);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.0);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.22, -1.44);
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
            turretPivot: new THREE.Vector3(0, 1.60, 0.12),
            muzzles: [new THREE.Vector3(0, 0.22, -1.42)]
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
