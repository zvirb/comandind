/**
 * Faction B 1950s NALF Flatbed Pickup (GB-V33, sprite id `b-1950-pickup-truck`, like `apc`).
 * Period look (unnumbered haul-road trucks of story panels 3.2 and 3.3; Dodge Power
 * Wagon, Chevrolet 3100 and Land-Rover Series I desert workshop pickups): sun-faded
 * ochre-terracotta rounded-wing civilian pickup with horizontal slatted chrome grille,
 * single-bench cab fitted with bolted slotted boiler-plate windscreen shutters,
 * full-size spare tire mounted on the driver's running board, open planked wooden
 * stake-rail flatbed with corner sandbags/ammo crate, crimson door/hood/tailgate
 * team trim stripes (`markTeam`), four knobby spinning desert tires, and a welded
 * bed pedestal mounting a 360-degree heavy MG (recoil + muzzle flash on turret col 1).
 * No faith symbols, no smooth composite facets.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const cabBody = materials.createArmorMaterial("#8F6A4A", { seed: 1571, seamCount: 2, rivetDensity: 0.35, wear: 0.56 });
    const cabDark = materials.createArmorMaterial("#684B32", { seed: 1572, seamCount: 2, rivetDensity: 0.40, wear: 0.62 });
    const woodDeck = materials.createArmorMaterial("#7F5A36", { seed: 1573, seamCount: 3, rivetDensity: 0, wear: 0.58 });
    const woodStake = materials.createArmorMaterial("#9B7247", { seed: 1574, seamCount: 1, rivetDensity: 0, wear: 0.54 });
    const sandbagMat = materials.createArmorMaterial("#B8A47B", { seed: 1575, seamCount: 1, rivetDensity: 0, wear: 0.66 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1576, seamCount: 1, rivetDensity: 0, wear: 0.32 });
    const chrome = materials.createMetalMaterial("#C8D0D8", { seed: 1577, roughness: 0.28, metalness: 0.86 });
    const darkSteel = materials.createMetalMaterial("#272C31", { seed: 1578, roughness: 0.55, metalness: 0.72 });
    const boilerSteel = materials.createMetalMaterial("#3C4248", { seed: 1579, roughness: 0.52, metalness: 0.74 });
    const gunSteel = materials.createMetalMaterial("#4B525A", { seed: 1580, roughness: 0.42, metalness: 0.78 });
    const glassMat = materials.createArmorMaterial("#2A3B44", { seed: 1581, seamCount: 0, rivetDensity: 0, wear: 0.10 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.75);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.1);

    const treadMatA = materials.createTreadMaterial(0.0, "#212529");
    const treadMatB = materials.createTreadMaterial(0.5, "#212529");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Frame, Axles & 4 Knobby Spinning Desert Tires ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 3.96), darkSteel);
    frame.position.set(0, 0.48, 0.04);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    for (const z of [-1.26, 1.18]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.88, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.44, z);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.92, 0.44, z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.32, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.335, 0.06, 0.075), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.425, Math.sin(ang) * 0.425);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.34, 12), cabDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.365, 8), chrome);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Rounded-Wing 1950s Pickup Bonnet & Front Grille (-Z North) ---
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.56, 1.12), cabBody);
    bonnet.position.set(0, 1.00, -1.36);
    hull.add(bonnet);

    // Remember: rotation.z = PI/2, rotation.y = PI/2 maps local X -> world +Y, local Y -> world Z, local Z -> world X
    const bonnetCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.61, 0.61, 1.12, 12, 1, false, 0, Math.PI), cabBody);
    bonnetCrown.rotation.z = Math.PI / 2;
    bonnetCrown.rotation.y = Math.PI / 2;
    bonnetCrown.scale.set(0.30, 1.0, 1.0);
    bonnetCrown.position.set(0, 1.28, -1.36);
    hull.add(bonnetCrown);

    // Thin crimson bonnet side stripes
    for (const side of [-1, 1]) {
        const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.10, 0.88), teamRed);
        hStripe.position.set(side * 0.625, 1.12, -1.34);
        markTeam(hStripe);
        hull.add(hStripe);

        // Rounded pickup front mudguard wings
        const fWing = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.42, 12, 1, false, 0, Math.PI), cabDark);
        fWing.rotation.z = Math.PI / 2;
        fWing.rotation.y = Math.PI / 2;
        fWing.scale.set(0.92, 1.12, 1.0);
        fWing.position.set(side * 0.86, 0.56, -1.28);
        hull.add(fWing);

        // Running board step between fenders
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.84), darkSteel);
        board.position.set(side * 0.90, 0.54, -0.44);
        hull.add(board);

        // Round headlamps nestled on wing fronts
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.12, 12), chrome);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.72, 0.96, -1.86);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.13, 12), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.72, 0.96, -1.87);
        hull.add(lamp);
    }

    // Horizontal chrome Chevy-3100 style grille bars + heavy bumper
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.46, 0.10), darkSteel);
    grilleBg.position.set(0, 0.96, -1.92);
    hull.add(grilleBg);
    for (let g = -1; g <= 1; g++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.065, 0.12), chrome);
        bar.position.set(0, 0.96 + g * 0.13, -1.94);
        hull.add(bar);
    }
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.17, 0.20), darkSteel);
    fBumper.position.set(0, 0.62, -2.02);
    hull.add(fBumper);

    // Running-board full-size spare wheel mounted on driver's left flank (-X)
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.26, 14), treadMatA);
    spareTire.rotation.z = Math.PI / 2;
    spareTire.position.set(-1.04, 0.96, -0.44);
    hull.add(spareTire);
    const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.285, 10), cabDark);
    spareRim.rotation.z = Math.PI / 2;
    spareRim.position.set(-1.04, 0.96, -0.44);
    hull.add(spareRim);
    const spareBracket = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.10), darkSteel);
    spareBracket.position.set(-0.92, 0.96, -0.44);
    hull.add(spareBracket);

    // --- Single-Bench Pickup Cab + Bolted Boiler-Plate Windscreen Shutters ---
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.66, 1.00), cabBody);
    cabLower.position.set(0, 1.12, -0.36);
    hull.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.50, 0.92), cabBody);
    cabUpper.position.set(0, 1.66, -0.36);
    hull.add(cabUpper);

    const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.81, 0.81, 0.92, 14, 1, false, 0, Math.PI), cabBody);
    cabRoof.rotation.z = Math.PI / 2;
    cabRoof.rotation.y = Math.PI / 2;
    cabRoof.scale.set(0.20, 1.0, 1.0);
    cabRoof.position.set(0, 1.91, -0.36);
    hull.add(cabRoof);

    // Split windscreen panes + bolted slotted boiler-plate shutters
    for (const wx of [-0.36, 0.36]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.30, 0.08), glassMat);
        pane.position.set(wx, 1.64, -0.82);
        hull.add(pane);
        // Slotted boiler-plate shutter strips leaving narrow vision slit
        const upperShutter = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.13, 0.06), boilerSteel);
        upperShutter.position.set(wx, 1.74, -0.87);
        hull.add(upperShutter);
        const lowerShutter = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.12, 0.06), boilerSteel);
        lowerShutter.position.set(wx, 1.54, -0.87);
        hull.add(lowerShutter);
    }

    // Cab side windows, mirrors & crimson door trim stripe
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.30, 0.58), glassMat);
        sWin.position.set(side * 0.80, 1.64, -0.36);
        hull.add(sWin);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.05), darkSteel);
        mirror.position.set(side * 0.92, 1.58, -0.74);
        hull.add(mirror);
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.20, 0.72), teamRed);
        doorStripe.position.set(side * 0.885, 1.16, -0.34);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Small rear cab window
    const cabRearWin = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.24, 0.08), glassMat);
    cabRearWin.position.set(0, 1.64, 0.11);
    hull.add(cabRearWin);

    // --- Open Wooden Stake-Rail Flatbed (+Z South) ---
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 1.98), woodDeck);
    bedFloor.position.set(0, 0.86, 1.10);
    hull.add(bedFloor);

    // Low metal lower bed skirt & tailgate panel
    for (const side of [-1, 1]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 1.96), cabDark);
        skirt.position.set(side * 0.94, 1.06, 1.10);
        hull.add(skirt);

        // 4 upright wooden stake posts + 2 horizontal wooden stake rails
        for (const sz of [0.22, 0.78, 1.38, 1.98]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.09), woodStake);
            post.position.set(side * 0.95, 1.40, sz);
            hull.add(post);
        }
        for (const ry of [1.34, 1.62]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 1.88), woodStake);
            rail.position.set(side * 0.96, ry, 1.10);
            hull.add(rail);
        }
    }

    // Rear wooden tailgate with crimson team stripe
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.44, 0.10), woodDeck);
    tailgate.position.set(0, 1.12, 2.04);
    hull.add(tailgate);
    const tailTeam = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.06), teamRed);
    tailTeam.position.set(0, 1.14, 2.10);
    markTeam(tailTeam);
    hull.add(tailTeam);

    // Rear taillights
    for (const sx of [-0.76, 0.76]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.08), taillightMat);
        tail.position.set(sx, 0.78, 2.10);
        hull.add(tail);
    }

    // Corner sandbags & ammo crate tucked forward on bed deck (center open for pedestal)
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.42), cabDark);
    crate.position.set(-0.56, 1.08, 0.44);
    hull.add(crate);
    for (const [bx, by, bz] of [[0.54, 1.04, 0.42], [0.54, 1.04, 0.80], [-0.56, 1.04, 1.68]]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.18, 0.28), sandbagMat);
        bag.position.set(bx, by, bz);
        bag.rotation.y = (bx > 0 ? 0.14 : -0.18);
        hull.add(bag);
    }

    // Welded tubular steel tripod/pedestal base bolted to flatbed center
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 10), boilerSteel);
    basePlate.position.set(0, 0.98, 1.04);
    hull.add(basePlate);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.72, 8), darkSteel);
    post.position.set(0, 1.34, 1.04);
    hull.add(post);
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), darkSteel);
        brace.position.set(Math.sin(ang) * 0.18, 1.18, 1.04 + Math.cos(ang) * 0.18);
        brace.rotation.set(-Math.cos(ang) * 0.42, 0, Math.sin(ang) * 0.42);
        hull.add(brace);
    }

    // ==========================
    // TURRET LAYER (360-degree heavy 12.7 mm MG on welded bed pedestal)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), darkSteel);
    cradle.position.set(0, 0.08, 0);
    turret.add(cradle);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, 0.50), darkSteel);
    receiver.position.set(0, 0.22, -0.06);
    gunGroup.add(receiver);

    // Side ammo can (olive/steel box)
    const ammoCan = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 0.24), cabDark);
    ammoCan.position.set(-0.17, 0.22, -0.06);
    gunGroup.add(ammoCan);

    // Rear spade grips
    for (const gx of [-0.08, 0.08]) {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 6), woodDeck);
        grip.position.set(gx, 0.21, 0.24);
        gunGroup.add(grip);
    }

    // Perforated cooling jacket + heavy 12.7 mm barrel
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.34, 8), darkSteel);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(0, 0.24, -0.46);
    gunGroup.add(jacket);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.68, 8), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.24, -0.84);
    gunGroup.add(barrel);

    // Muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.24, -1.22);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.48, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.22);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.70, 1.04),
            muzzles: [new THREE.Vector3(0, 0.24, -1.18)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.16 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
