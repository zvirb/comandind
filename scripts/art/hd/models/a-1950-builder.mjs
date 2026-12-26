/**
 * Faction A 1950s UNCC Construction Crawler (GA-V01, sprite id `a-1950-builder`, like `builder`).
 * Period look (1947-1956 crawler cranes and army engineer plant): heavy steel
 * works riding on two broad tracks, riveted boiler-plate forward cab with
 * glass slits and amber beacon, twin vertical diesel exhaust stacks, a folded
 * steel lattice crane boom along the deck (raises upright in `deploy`), and
 * precast concrete wall forms strapped to both sides (slide out with lowering
 * outrigger jacks in `deploy`). Facing North (-Z), +Y up, +X East.
 */

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const hullSteel = materials.createArmorMaterial("#636B58", { seed: 1201, seamCount: 4, rivetDensity: 0.90 });
    const boilerPlate = materials.createArmorMaterial("#4C5446", { seed: 1202, seamCount: 3, rivetDensity: 1.0 });
    const teamBand = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1203, seamCount: 2, rivetDensity: 0.45 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#262A2E", { seed: 1204, roughness: 0.58, metalness: 0.65 });
    const steel = materials.createMetalMaterial("#8A9299", { seed: 1205, roughness: 0.42, metalness: 0.72 });
    const concrete = materials.createArmorMaterial("#8C8E88", { seed: 1206, seamCount: 3, rivetDensity: 0.12 });
    const timber = materials.createArmorMaterial("#75583A", { seed: 1207, seamCount: 2, rivetDensity: 0.08 });
    const glassMat = new THREE.MeshStandardMaterial({
        color: "#A4C2D4",
        roughness: 0.18,
        metalness: 0.35,
        emissive: "#5E7B8C",
        emissiveIntensity: 0.25
    });
    const hazardMat = materials.createArmorMaterial("#D4A12A", { seed: 1208, seamCount: 2, rivetDensity: 0.20 });
    const headlightMat = materials.createEmissiveMaterial("#FFF0B8", 1.25);
    const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.55);

    const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel || "#25292E");
    const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel || "#25292E");
    const treadMeshes = [];

    const root = new THREE.Group();

    // --- Two Broad Riveted Steel Crawler Tracks (~6.1m L x 3.6m W total) ---
    for (const side of [-1, 1]) {
        const tx = side * 1.38;
        const trackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 5.42), darkSteel);
        trackFrame.position.set(tx, 0.62, 0.0);
        root.add(trackFrame);

        const beltTop = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.16, 5.56), treadMatA);
        beltTop.position.set(tx, 1.06, 0.0);
        root.add(beltTop);
        treadMeshes.push(beltTop);

        const beltBot = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.16, 5.20), treadMatA);
        beltBot.position.set(tx, 0.16, 0.0);
        root.add(beltBot);
        treadMeshes.push(beltBot);

        // Drive sprockets & road wheels
        for (const wz of [-2.52, -1.68, -0.84, 0.0, 0.84, 1.68, 2.52]) {
            const r = Math.abs(wz) > 2.2 ? 0.44 : 0.36;
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.92, 12), Math.abs(wz) > 2.2 ? steel : boilerPlate);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(tx, 0.18 + r, wz);
            root.add(wheel);
        }

        // Sloped side fender mudguard skirt
        const fender = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.16, 5.66), hullSteel);
        fender.position.set(tx, 1.24, 0.0);
        root.add(fender);

        // Subtle team-marked mudguard trim stripe
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 3.60), teamBand);
        stripe.position.set(side * 1.88, 1.25, 0.0);
        markTeam(stripe);
        root.add(stripe);
    }

    // --- Main Heavy Chassis Hull Deck ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.72, 5.24), boilerPlate);
    lowerHull.position.set(0, 0.82, 0.0);
    root.add(lowerHull);

    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.42, 5.38), hullSteel);
    mainDeck.position.set(0, 1.38, 0.0);
    root.add(mainDeck);

    // Front riveted bumper push-bar with headlights & hazard bar
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.40, 0.34, 0.42), darkSteel);
    bumper.position.set(0, 0.96, -2.80);
    root.add(bumper);
    const hazBar = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.20, 0.45), hazardMat);
    hazBar.position.set(0, 0.96, -2.81);
    root.add(hazBar);
    for (const hx of [-1.24, 1.24]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), headlightMat);
        lamp.position.set(hx, 1.34, -2.68);
        root.add(lamp);
    }

    // --- Riveted Boiler-Plate Forward Cab (offset slightly West-centre) ---
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.24, 1.82), boilerPlate);
    cab.position.set(-0.34, 2.20, -1.52);
    root.add(cab);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 1.94), teamBand);
    cabRoof.position.set(-0.34, 2.86, -1.52);
    markTeam(cabRoof);
    root.add(cabRoof);

    // Thick-framed armoured cab windows
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.44, 0.08), glassMat);
    frontWin.position.set(-0.34, 2.38, -2.42);
    root.add(frontWin);
    for (const mx of [-0.78, -0.34, 0.10]) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.10), darkSteel);
        mul.position.set(mx, 2.38, -2.42);
        root.add(mul);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), beaconMat);
    beacon.position.set(-0.96, 3.04, -2.02);
    root.add(beacon);

    // --- Twin Vertical Diesel Exhaust Stacks (behind forward cab) ---
    for (const sx of [0.76, 1.18]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.88, 10), darkSteel);
        stack.position.set(sx, 2.40, -0.68);
        root.add(stack);
        const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.92, 10), steel);
        guard.position.set(sx, 2.24, -0.68);
        root.add(guard);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), darkSteel);
        cap.position.set(sx, 3.36, -0.68);
        root.add(cap);
    }

    // --- Rear Engine House & Crane Winch Drum ---
    const engineBox = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.98, 2.24), hullSteel);
    engineBox.position.set(0, 2.04, 1.24);
    root.add(engineBox);
    const engineTop = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.12, 2.08), teamBand);
    engineTop.position.set(0, 2.58, 1.24);
    markTeam(engineTop);
    root.add(engineTop);

    // --- Folding Steel Lattice Crane Boom (folds flat over cab in travel, raises in deploy) ---
    const boomPivot = new THREE.Group();
    boomPivot.position.set(0.36, 2.56, 1.82);
    root.add(boomPivot);

    const boomLen = 4.20;
    for (const side of [-0.26, 0.26]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, boomLen), hazardMat);
        rail.position.set(side, 0.16, -boomLen * 0.5);
        boomPivot.add(rail);
    }
    for (let z = -0.35; z >= -boomLen + 0.35; z -= 0.68) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.09), darkSteel);
        cross.position.set(0, 0.16, z);
        boomPivot.add(cross);
    }
    const hookHead = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.32, 0.38), steel);
    hookHead.position.set(0, 0.16, -boomLen);
    boomPivot.add(hookHead);

    // --- Concrete Wall Forms Strapped to Both Sides (slide out in deploy) ---
    const sideForms = [];
    for (const side of [-1, 1]) {
        const fg = new THREE.Group();
        fg.position.set(side * 1.98, 1.68, 0.58);
        root.add(fg);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.92, 2.66), concrete);
        fg.add(slab);
        for (const sz of [-0.88, 0.0, 0.88]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.98, 0.12), timber);
            strap.position.set(0, 0, sz);
            fg.add(strap);
        }
        sideForms.push({ group: fg, side });
    }

    // --- Four Corner Outrigger Stabilizer Jacks (lower in deploy) ---
    const jacks = [];
    for (const [jx, jz] of [[-1.96, -2.08], [1.96, -2.08], [-1.96, 2.12], [1.96, 2.12]]) {
        const jg = new THREE.Group();
        jg.position.set(jx, 0.92, jz);
        root.add(jg);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), darkSteel);
        leg.position.set(0, -0.18, 0);
        jg.add(leg);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), steel);
        pad.position.set(0, -0.56, 0);
        jg.add(pad);
        jacks.push(jg);
    }

    return {
        root,
        turret: null,
        muzzles: [],
        treadMeshes,
        treadMatA,
        treadMatB,
        applyPose(anim, frameIdx, totalFrames) {
            if (anim === "deploy") {
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                // Raise lattice crane boom upright cleanly while sliding side forms out & jacks down
                boomPivot.rotation.x = t * 0.88;
                for (const sf of sideForms) {
                    sf.group.position.x = sf.side * (1.98 + t * 0.56);
                }
                for (const jg of jacks) {
                    jg.position.y = 0.92 - t * 0.26;
                }
                beaconMat.emissiveIntensity = frameIdx % 2 === 0 ? 2.4 : 1.0;
            } else {
                boomPivot.rotation.x = 0.08;
                for (const sf of sideForms) {
                    sf.group.position.x = sf.side * 1.98;
                }
                for (const jg of jacks) {
                    jg.position.y = 0.92;
                }
                beaconMat.emissiveIntensity = anim === "move" && frameIdx % 2 === 0 ? 2.0 : 1.35;
            }
        }
    };
}
