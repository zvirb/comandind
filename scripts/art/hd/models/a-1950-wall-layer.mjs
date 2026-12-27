/**
 * Faction A 1950s UNCC Wall Layer (GA-V14, sprite id `a-1950-wall-layer`, like `special-2`).
 * Period look (bridge and block-laying vehicles of the army engineers,
 * 1947-1956): broad olive-drab tracked carrier (animated tread belt toggle
 * on move), armoured forward cab with sloped glacis, visor slit and twin
 * headlamps, open rear flatbed steel rack loaded with six stepped raw concrete
 * blast-wall slabs (with lifting eyes), pale-blue UN team-marked cab roof band
 * and flank stripes, and a short lattice crane jib overhanging the rear with
 * winch drum, steel hook cable and spreader bar (pitches/lowers subtly on fire,
 * no combat weapon flash).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#666B50", { seed: 1751, seamCount: 3, rivetDensity: 0.9, wear: 0.50 });
    const oliveLight = materials.createArmorMaterial("#787E5F", { seed: 1752, seamCount: 2, rivetDensity: 0.7, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#484D39", { seed: 1753, seamCount: 2, rivetDensity: 0.6, wear: 0.58 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1754, seamCount: 1, rivetDensity: 0.2, wear: 0.28 });
    const concreteMain = materials.createArmorMaterial("#A6ABA8", { seed: 1755, seamCount: 2, rivetDensity: 0.1, wear: 0.62 });
    const concreteTop = materials.createArmorMaterial("#B8BDB9", { seed: 1756, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1757, roughness: 0.55, metalness: 0.72 });
    const craneSteel = materials.createMetalMaterial("#565D52", { seed: 1758, roughness: 0.48, metalness: 0.72 });
    const cableSteel = materials.createMetalMaterial("#7A828A", { seed: 1759, roughness: 0.40, metalness: 0.80 });
    const visorGlass = materials.createArmorMaterial("#202B30", { seed: 1760, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const hazardMat = materials.createArmorMaterial("#D9A826", { seed: 1761, seamCount: 1, rivetDensity: 0, wear: 0.45 });

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Dual Track Runs (6 road wheels per side) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.12;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.13, 4.38), treadMatA);
        upper.position.set(tx, 0.84, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.13, 3.84), treadMatA);
        lower.position.set(tx, 0.065, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.50, 12), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.47, endZ * 2.10);
            hull.add(endRun);
            treadMeshes.push(endRun);
        }

        for (let i = 0; i < 6; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.32, -1.52 + i * 0.61);
            hull.add(rw);
        }

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 4.68), oliveDark);
        fender.position.set(tx, 0.96, 0.0);
        hull.add(fender);
    }

    // --- Lower Chassis & Armoured Forward Cab (-Z North) ---
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 4.44), oliveDark);
    chassis.position.set(0, 0.58, 0.0);
    hull.add(chassis);

    const cabBase = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.88, 1.48), oliveMain);
    cabBase.position.set(0, 1.38, -1.42);
    hull.add(cabBase);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.12, 1.38), oliveLight);
    cabRoof.position.set(0, 1.86, -1.42);
    hull.add(cabRoof);

    // Sloped armoured cab front visor & headlamps
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.56, 0.26), oliveLight);
    glacis.position.set(0, 1.08, -2.22);
    glacis.rotation.x = -0.36;
    hull.add(glacis);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.22, 0.08), visorGlass);
    visor.position.set(0, 1.56, -2.17);
    hull.add(visor);

    for (const sx of [-0.78, 0.78]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.08, -2.32);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx * 1.15, 0.96, 2.26);
        hull.add(tail);
    }

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.18, 0.22), darkSteel);
    bumper.position.set(0, 0.86, -2.38);
    hull.add(bumper);

    const cHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.09, 10), oliveDark);
    cHatch.position.set(-0.52, 1.94, -1.32);
    hull.add(cHatch);

    // --- Open Rear Flatbed Steel Rack Carrying 6 Stepped Concrete Blast-Wall Slabs ---
    const bedDeck = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.16, 2.86), oliveDark);
    bedDeck.position.set(0, 1.02, 0.86);
    hull.add(bedDeck);

    // Side retaining steel rack rails with yellow engineer hazard tips
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 2.74), darkSteel);
        rail.position.set(side * 1.12, 1.24, 0.86);
        hull.add(rail);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.42), hazardMat);
        tip.position.set(side * 1.13, 1.30, 2.02);
        hull.add(tip);
    }

    // Six stepped concrete blast-wall slabs (2 cols x 3 rows) with top steel lifting eyes
    for (const sx of [-0.52, 0.52]) {
        for (let r = 0; r < 3; r++) {
            const sz = -0.18 + r * 0.72;
            const slabBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.52), concreteMain);
            slabBase.position.set(sx, 1.27, sz);
            hull.add(slabBase);

            const slabTop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.34), concreteTop);
            slabTop.position.set(sx, 1.66, sz);
            hull.add(slabTop);

            const eye = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10), darkSteel);
            eye.position.set(sx, 1.92, sz);
            hull.add(eye);
        }
    }

    // --- Pale-Blue UN Team-Marked Cab Roof Band & Flank Stripes (added AFTER base hull) ---
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.08, 0.38), unBlue);
    roofBand.position.set(0, 1.93, -1.52);
    markTeam(roofBand);
    hull.add(roofBand);

    for (const side of [-1, 1]) {
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 1.18), unBlue);
        flankStripe.position.set(side * 1.09, 1.42, -1.42);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // Rear crane pivot plinth & hoist winch drum
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.86, 12), darkSteel);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0, 1.38, 1.84);
    hull.add(winchDrum);

    // ==========================
    // TURRET LAYER (Short rear lattice jib crane + hook spreader bar, lowers on fire)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const jibPivot = new THREE.Group();
    jibPivot.position.set(0, 0.0, 0.0);
    turret.add(jibPivot);

    // Twin angled steel lattice booms rising & overhanging rear (+Z South)
    for (const side of [-0.52, 0.52]) {
        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 1.72), craneSteel);
        boom.position.set(side, 0.62, 0.42);
        boom.rotation.x = 0.72;
        jibPivot.add(boom);

        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.24), darkSteel);
        strut.position.set(side, 0.42, -0.10);
        strut.rotation.x = -0.68;
        jibPivot.add(strut);
    }

    // Cross-bracing gantry bars
    for (const [cy, cz] of [[0.46, 0.22], [0.84, 0.66], [1.14, 1.02]]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.09, 0.09), hazardMat);
        cross.position.set(0, cy, cz);
        jibPivot.add(cross);
    }

    // Top pulley head & hanging steel hook cable + spreader beam
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10), darkSteel);
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(0, 1.18, 1.04);
    jibPivot.add(pulley);

    const cableGroup = new THREE.Group();
    cableGroup.position.set(0, 1.14, 1.04);
    turret.add(cableGroup);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.86, 6), cableSteel);
    cable.position.set(0, -0.43, 0);
    cableGroup.add(cable);

    const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.12), hazardMat);
    spreader.position.set(0, -0.88, 0);
    cableGroup.add(spreader);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.38, 1.72),
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                // Subtle lowering work pose on fire/deploy col 1 (no weapon flash)
                jibPivot.rotation.x = colIdx === 1 ? 0.18 : 0.0;
                cableGroup.position.y = colIdx === 1 ? 0.94 : 1.14;
                cableGroup.position.z = colIdx === 1 ? 1.18 : 1.04;
            }
        }
    };
}
