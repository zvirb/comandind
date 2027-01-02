/**
 * Faction A 1950s UNCC Flame Tank (GA-V29, sprite id `a-1950-flame-tank`, like `main-tank`).
 * Decisions followed: Q87 (UNCC fields flamethrowers that burn crystal & bunkers).
 * Real-world inspiration: Churchill Crocodile & Sherman M4A3R3 "Zippo" flame tanks in Korea (1947-1956).
 * - Heavy riveted olive-drab cast-steel tank hull with dual cleated tracks (animated step on move),
 *   5 bogie road wheels per side, partial armoured side skirts, sloped glacis with bow flame port /
 *   igniter blister, headlamps, and raised louvered engine deck.
 * - Signature insulated canvas-lagged fuel pipes (#8C8574) with brass bolted couplings and dark-steel
 *   clamps running along both hull flanks from rear manifold to turret ring.
 * - Signature squat armoured cylindrical pressurized fuel drum cradled behind the engine deck (+Z,
 *   clear of 360-degree turret sweep) with domed end-caps, manhole plate, brass pressure gauge,
 *   relief valve, hazard stripe, and steel guard hoop.
 * - Rounded sand-cast olive-drab turret (no rear stowage basket so rear drum stays prominent) mounting
 *   a chunky armoured flame projector barrel with perforated heat shroud, brass spark-igniter leads,
 *   and heavy nozzle collar.
 * - Vivid multi-layered liquid-fuel flame jet gout (white-yellow core, golden inner cone, billowing
 *   orange-red plumes) tagged `isFx = true` (no shadow, no team tint) toggled on `turret` col 1,
 *   sized inside 168x168 bounds for 0 clipped cells across all 16 facings.
 * - Hollow pale UN blue (#6FB1E4) `markTeam` trim bands on skirts, glacis, and open turret collar.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#5D6647", { seed: 2901, seamCount: 3, rivetDensity: 0.95, wear: 0.54, roughness: 0.62, metalness: 0.22 });
    const oliveLight = materials.createArmorMaterial("#717A58", { seed: 2902, seamCount: 2, rivetDensity: 0.78, wear: 0.44, roughness: 0.58, metalness: 0.20 });
    const oliveDark = materials.createArmorMaterial("#3E4530", { seed: 2903, seamCount: 2, rivetDensity: 0.70, wear: 0.60, roughness: 0.68, metalness: 0.24 });
    const oliveCast = materials.createArmorMaterial("#586043", { seed: 2904, seamCount: 2, rivetDensity: 0.50, wear: 0.58, roughness: 0.64, metalness: 0.24 });
    const oliveMantlet = materials.createArmorMaterial("#454D38", { seed: 2905, seamCount: 1, rivetDensity: 0.40, wear: 0.54, roughness: 0.52, metalness: 0.36 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2906, seamCount: 1, rivetDensity: 0.14, wear: 0.22, roughness: 0.54, metalness: 0.14 });
    const insulatedLagging = materials.createArmorMaterial("#8C8574", { seed: 2907, seamCount: 3, rivetDensity: 0.0, wear: 0.46, roughness: 0.88, metalness: 0.06 });
    const drumArmor = materials.createArmorMaterial("#525A42", { seed: 2908, seamCount: 2, rivetDensity: 0.90, wear: 0.52, roughness: 0.60, metalness: 0.28 });
    const hazardOrange = materials.createArmorMaterial("#C85A1E", { seed: 2909, seamCount: 0, rivetDensity: 0, wear: 0.30, roughness: 0.58, metalness: 0.12 });
    const darkSteel = materials.createMetalMaterial("#282D32", { seed: 2910, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4F5652", { seed: 2911, roughness: 0.38, metalness: 0.80 });
    const heatSteel = materials.createMetalMaterial("#786D5F", { seed: 2912, roughness: 0.50, metalness: 0.66 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2913, roughness: 0.32, metalness: 0.82 });
    const polishedCleat = new THREE.MeshStandardMaterial({ color: "#D6DEE6", roughness: 0.18, metalness: 0.94 });
    const shadowWellMat = new THREE.MeshStandardMaterial({ color: "#0D1012", roughness: 0.96, metalness: 0.08 });
    const boreMat = new THREE.MeshStandardMaterial({ color: "#121010", roughness: 0.96, metalness: 0.10 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#1E2124");
    const treadMatB = materials.createTreadMaterial(0.5, "#1E2124");

    // Helper: mark FX meshes so postprocess/shadow passes never cast shadows or team-tint flames
    function tagFx(obj) {
        obj.traverse((c) => {
            c.userData = c.userData || {};
            c.userData.isFx = true;
            c.castShadow = false;
        });
        return obj;
    }

    const UP = new THREE.Vector3(0, 1, 0);
    function makeTube(parent, a, b, radius, mat, segs = 8) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
        mesh.position.copy(va.add(vb).multiplyScalar(0.5));
        mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(mesh);
        return mesh;
    }

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- 1. Dual Tracks, 5 Heavy Road Wheels & Partial Side Skirts ---
    const treadMeshes = [];
    const cleatGroupsA = [];
    const cleatGroupsB = [];

    for (const side of [-1, 1]) {
        const tx = side * 1.12;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 4.12), treadMatA);
        upper.position.set(tx, 0.84, -0.06);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 3.60), treadMatA);
        lower.position.set(tx, 0.07, -0.06);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.52, 14), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.46, -0.06 + endZ * 1.98);
            hull.add(endRun);
            treadMeshes.push(endRun);

            const outerX = tx + side * 0.22;
            for (let k = 0; k < 7; k++) {
                const ang = (k / 7) * Math.PI - Math.PI / 2;
                const cy = 0.46 + Math.sin(ang) * 0.395;
                const cz = -0.06 + endZ * (1.98 + Math.cos(ang) * 0.395);
                const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 0.09), polishedCleat);
                cleat.position.set(outerX, cy, cz);
                cleat.rotation.x = endZ > 0 ? -ang : ang;
                hull.add(cleat);
                (k % 2 === 0 ? cleatGroupsA : cleatGroupsB).push(cleat);
            }
        }

        // Exposed lower outer steel cleats
        for (let i = 0; i < 9; i++) {
            const cz = -1.68 + i * 0.405;
            const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.056, 0.09), polishedCleat);
            cleat.position.set(tx + side * 0.225, 0.045, cz);
            hull.add(cleat);
            (i % 2 === 0 ? cleatGroupsA : cleatGroupsB).push(cleat);
        }

        // 5 heavy paired road wheels visible beneath partial skirt
        for (let i = 0; i < 5; i++) {
            const wz = -1.48 + i * 0.71;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 12), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.33, wz);
            hull.add(rw);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.33, wz);
            hull.add(hub);
        }

        // Partial side armoured track skirt (upper half covered, lower wheels readable)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.40, 3.84), oliveMain);
        skirt.position.set(side * 1.38, 0.78, -0.06);
        hull.add(skirt);

        for (const rz of [-1.24, -0.06, 1.12]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.40, 0.06), oliveDark);
            rib.position.set(side * 1.38, 0.78, rz);
            hull.add(rib);
        }

        // Flat top track fender shelf supporting the insulated fuel pipes
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 4.02), oliveDark);
        fender.position.set(tx, 1.00, -0.06);
        hull.add(fender);

        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.08), oliveDark);
        flap.position.set(tx, 0.94, -2.08);
        flap.rotation.x = 0.65;
        hull.add(flap);

        // Restrained pale UN blue hollow side-skirt trim band
        const skirtTeam = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 1.16), unBlue);
        skirtTeam.position.set(side * 1.445, 0.78, -0.06);
        markTeam(skirtTeam);
        hull.add(skirtTeam);
    }

    // --- 2. Heavy Cast-Steel Olive-Drab Hull ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.62, 4.18), oliveDark);
    lowerHull.position.set(0, 0.62, -0.06);
    hull.add(lowerHull);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.42, 3.86), oliveMain);
    upperDeck.position.set(0, 1.12, -0.04);
    hull.add(upperDeck);

    // Sloped front cast glacis plate (-Z North)
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.28, 1.24), oliveLight);
    glacis.position.set(0, 1.02, -1.96);
    glacis.rotation.x = 0.48;
    hull.add(glacis);

    // Hull bow secondary flame-igniter nozzle port (Churchill Crocodile signature!)
    const bowBlister = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.26, 10), oliveMantlet);
    bowBlister.rotation.x = Math.PI / 2;
    bowBlister.position.set(-0.48, 0.98, -2.26);
    hull.add(bowBlister);
    const bowNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.34, 8), heatSteel);
    bowNozzle.rotation.x = Math.PI / 2;
    bowNozzle.position.set(-0.48, 0.98, -2.44);
    hull.add(bowNozzle);
    const bowTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), brass);
    bowTip.rotation.x = Math.PI / 2;
    bowTip.position.set(-0.48, 0.98, -2.58);
    hull.add(bowTip);

    // Driver periscope hood on starboard front roof
    const driverHood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.30), oliveDark);
    driverHood.position.set(0.44, 1.35, -1.46);
    hull.add(driverHood);

    // Front tow shackles + twin armoured headlamps
    for (const sx of [-0.68, 0.68]) {
        const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), darkSteel);
        shackle.position.set(sx, 0.78, -2.30);
        hull.add(shackle);
    }
    for (const sx of [-1.02, 1.02]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.16), oliveDark);
        bezel.position.set(sx, 1.12, -2.14);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.12, -2.16);
        hull.add(lamp);
    }

    // Small hollow UN blue glacis bar
    const glacisTeam = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.20), unBlue);
    glacisTeam.position.set(0.06, 1.24, -1.72);
    glacisTeam.rotation.x = 0.48;
    markTeam(glacisTeam);
    hull.add(glacisTeam);

    // Raised louvered engine deck
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.15, 1.26), oliveLight);
    engDeck.position.set(0, 1.36, 1.12);
    hull.add(engDeck);
    for (const sx of [-0.46, 0.46]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.90), darkSteel);
        grille.position.set(sx, 1.44, 1.12);
        hull.add(grille);
    }

    // --- 3. Signature Insulated Flank Fuel Pipes + Brass Couplings ---
    for (const side of [-1, 1]) {
        const px = side * 1.14;
        // Main thick canvas-lagged fuel pipe running along each fender shelf
        makeTube(hull, [px, 1.17, -1.16], [px, 1.17, 1.80], 0.105, insulatedLagging, 10);
        // Secondary thinner pressurizing nitrogen/air return line nested inboard
        makeTube(hull, [side * 0.98, 1.14, -0.78], [side * 0.98, 1.14, 1.82], 0.052, darkSteel, 8);

        // Gleaming brass bolted coupling rings & dark steel saddle clamps
        for (const cz of [-0.88, -0.22, 0.44, 1.10, 1.66]) {
            const coupling = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.09, 10), brass);
            coupling.rotation.x = Math.PI / 2;
            coupling.position.set(px, 1.17, cz);
            hull.add(coupling);
            const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.07), darkSteel);
            clamp.position.set(px, 1.09, cz);
            hull.add(clamp);
        }

        // Front brass elbow curving fuel feed down toward hull bow/turret ring manifold
        makeTube(hull, [px, 1.17, -1.16], [side * 0.72, 1.18, -1.48], 0.088, brass, 8);
        // Rear curved hose arching into the squat armoured fuel drum
        makeTube(hull, [px, 1.17, 1.80], [side * 0.90, 1.24, 2.24], 0.090, brass, 8);
    }

    // --- 4. Signature Squat Armoured Cylindrical Fuel Drum Behind Engine Deck (+Z) ---
    // Positioned at z=+2.28 so it stays completely clear of 360-degree turret rotation
    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, 1.24, 2.26);
    hull.add(drumGroup);

    // Heavy bolted steel rear rack brackets attaching drum rigidly to hull stern
    for (const bx of [-0.74, 0.74]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.56), darkSteel);
        bracket.position.set(bx, -0.22, -0.24);
        drumGroup.add(bracket);
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.09, 18), darkSteel);
        strap.rotation.z = Math.PI / 2;
        strap.position.set(bx, 0.0, 0.0);
        drumGroup.add(strap);
    }

    // Main squat armoured horizontal cylindrical fuel tank
    const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 1.94, 18), drumArmor);
    drumBody.rotation.z = Math.PI / 2;
    drumGroup.add(drumBody);

    // Rounded domed armoured end-caps on both ends of fuel drum
    for (const side of [-1, 1]) {
        const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.47, 14, 10), oliveDark);
        endCap.scale.set(0.36, 1.0, 1.0);
        endCap.position.set(side * 0.97, 0.0, 0.0);
        drumGroup.add(endCap);

        const capFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.485, 0.485, 0.06, 16), darkSteel);
        capFlange.rotation.z = Math.PI / 2;
        capFlange.position.set(side * 0.96, 0.0, 0.0);
        drumGroup.add(capFlange);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.08), taillightMat);
        tail.position.set(side * 0.90, -0.34, 0.36);
        drumGroup.add(tail);
    }

    // Fuel-drum hazard stripe band (subtle burned-orange band warning of pressurized napalm)
    const hazardBand = new THREE.Mesh(new THREE.CylinderGeometry(0.478, 0.478, 0.16, 18, 1, true), hazardOrange);
    hazardBand.rotation.z = Math.PI / 2;
    hazardBand.position.set(0, 0, 0);
    drumGroup.add(hazardBand);

    // Top bolted manhole filler hatch & twin brass pressure gauges / relief valve
    const manhole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.10, 10), oliveLight);
    manhole.position.set(0, 0.48, 0.0);
    drumGroup.add(manhole);
    const dialA = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.11, 8), brass);
    dialA.position.set(-0.34, 0.46, 0.12);
    drumGroup.add(dialA);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 8), brass);
    valve.position.set(0.36, 0.48, -0.06);
    drumGroup.add(valve);

    // Rear protective steel bumper hoop guarding the pressurized drum
    makeTube(drumGroup, [-0.94, 0.04, 0.56], [0.94, 0.04, 0.56], 0.04, darkSteel);
    for (const bx of [-0.74, 0.74]) {
        makeTube(drumGroup, [bx, 0.04, 0.36], [bx, 0.04, 0.56], 0.036, darkSteel);
    }

    // Recessed darkened turret ring collar
    const turretWell = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.99, 0.08, 20), shadowWellMat);
    turretWell.scale.set(1.02, 1.0, 1.08);
    turretWell.position.set(0, 1.345, -0.22);
    hull.add(turretWell);
    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.85, 0.12, 20), shadowWellMat);
    race.position.set(0, 1.39, -0.22);
    hull.add(race);

    // --- 5. Rounded Cast-Steel Flame Turret (No rear basket -> rear fuel drum pops!) ---
    const turret = new THREE.Group();
    root.add(turret);

    const turretUndercut = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.76, 0.12, 20), shadowWellMat);
    turretUndercut.scale.set(1.02, 1.0, 1.12);
    turretUndercut.position.set(0, 0.05, -0.04);
    turret.add(turretUndercut);

    const tCore = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.88, 0.56, 20), oliveCast);
    tCore.scale.set(1.04, 1.0, 1.16);
    tCore.position.set(0, 0.35, -0.04);
    turret.add(tCore);

    const tBustle = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.44, 0.62), oliveCast);
    tBustle.position.set(0, 0.35, 0.60);
    turret.add(tBustle);

    const tRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.72, 0.16, 20), oliveLight);
    tRoof.scale.set(1.02, 1.0, 1.14);
    tRoof.position.set(0, 0.67, -0.02);
    turret.add(tRoof);

    // Hollow open-ended UN blue turret waist band (broken across the front mantlet)
    const tBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.795, 0.865, 0.11, 22, 1, true, -Math.PI + 0.55, Math.PI * 2 - 1.10),
        unBlue
    );
    tBand.scale.set(1.045, 1.0, 1.165);
    tBand.position.set(0, 0.35, -0.04);
    markTeam(tBand);
    turret.add(tBand);

    // Commander cupola + loader hatch + short whip aerial
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.18, 12), oliveCast);
    cupola.position.set(0.32, 0.79, 0.08);
    turret.add(cupola);
    const lHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.09, 10), oliveDark);
    lHatch.position.set(-0.32, 0.75, 0.10);
    turret.add(lHatch);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.82, 6), darkSteel);
    aerial.position.set(-0.42, 1.04, 0.68);
    turret.add(aerial);

    // Side armoured external pressure hose stub feeding turret side manifold
    const turretFeed = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 8), insulatedLagging);
    turretFeed.rotation.x = Math.PI / 2;
    turretFeed.position.set(-0.84, 0.28, -0.22);
    turret.add(turretFeed);
    const turretManifold = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.26), brass);
    turretManifold.position.set(-0.84, 0.28, 0.02);
    turret.add(turretManifold);

    // Cheek smoke-discharger pods
    for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.24), darkSteel);
        pod.position.set(side * 0.78, 0.44, -0.44);
        pod.rotation.y = side * -0.35;
        turret.add(pod);
    }

    // Thick cast turret mantlet + armoured Zippo/Crocodile flame projector barrel
    const mantletRecess = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.22), shadowWellMat);
    mantletRecess.position.set(0, 0.36, -0.86);
    turret.add(mantletRecess);

    const mantletDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.94, 16), oliveMantlet);
    mantletDrum.rotation.z = Math.PI / 2;
    mantletDrum.scale.set(1.0, 1.0, 1.12);
    mantletDrum.position.set(0, 0.36, -0.98);
    turret.add(mantletDrum);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    // Heavy armoured flame projector sleeve
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.46, 14), oliveMantlet);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0.36, -1.28);
    gunGroup.add(sleeve);

    // Chunky projector tube + perforated heat shroud bands
    const projectorTube = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.88, 12), heatSteel);
    projectorTube.rotation.x = Math.PI / 2;
    projectorTube.position.set(0, 0.36, -1.72);
    gunGroup.add(projectorTube);

    for (const sz of [-1.52, -1.72, -1.92]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.065, 12), darkSteel);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.36, sz);
        gunGroup.add(ring);
    }

    // Thick flanged nozzle mouth + brass spark igniter rod underneath
    const nozzleLip = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.16, 12), gunSteel);
    nozzleLip.rotation.x = Math.PI / 2;
    nozzleLip.position.set(0, 0.36, -2.14);
    gunGroup.add(nozzleLip);

    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), boreMat);
    bore.rotation.y = Math.PI;
    bore.position.set(0, 0.36, -2.23);
    gunGroup.add(bore);

    makeTube(gunGroup, [0, 0.19, -1.42], [0, 0.20, -2.20], 0.028, brass, 6);

    // Coaxial machine-gun port on starboard mantlet
    const coax = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.30, 8), darkSteel);
    coax.rotation.x = Math.PI / 2;
    coax.position.set(0.32, 0.34, -1.28);
    turret.add(coax);

    // --- 6. Vivid Multi-Layered Liquid-Fuel Flame Jet Gout (turret col 1 only, tagged isFx) ---
    // Total forward reach stays <= ~3.25m inside 168x168 cell bounds (0 clipped & 0 border cells!)
    const flameCoreMat = materials.createEmissiveMaterial("#FFF8C8", 3.0);
    const flameGoldMat = materials.createEmissiveMaterial("#FFC824", 2.6);
    const flameOrangeMat = materials.createEmissiveMaterial("#FF6214", 2.2);
    const flameRedMat = materials.createEmissiveMaterial("#C8280E", 1.7);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(0, 0.36, -2.20);
    flameGroup.visible = false;

    // Bright nozzle ignition core
    const fCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.20, 0), flameCoreMat);
    fCore.position.set(0, 0, -0.10);
    flameGroup.add(fCore);

    // Narrow hot inner golden stream flaring slightly outward
    const fGold = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.64, 9), flameGoldMat);
    fGold.rotation.x = Math.PI / 2;
    fGold.position.set(0, 0.01, -0.34);
    flameGroup.add(fGold);

    // Billowing asymmetric liquid-napalm tongues so it reads as roaring fire, not a smooth cone
    const tongueL = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), flameOrangeMat);
    tongueL.scale.set(0.95, 0.85, 1.35);
    tongueL.position.set(-0.11, 0.04, -0.44);
    flameGroup.add(tongueL);

    const tongueR = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), flameOrangeMat);
    tongueR.scale.set(1.05, 0.88, 1.30);
    tongueR.position.set(0.12, 0.08, -0.62);
    flameGroup.add(tongueR);

    const tongueCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), flameGoldMat);
    tongueCore.scale.set(0.90, 0.82, 1.25);
    tongueCore.position.set(0.02, 0.06, -0.68);
    flameGroup.add(tongueCore);

    const tipA = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), flameRedMat);
    tipA.scale.set(1.10, 0.90, 1.20);
    tipA.position.set(-0.08, 0.14, -0.84);
    flameGroup.add(tipA);

    const tipB = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), flameOrangeMat);
    tipB.position.set(0.14, 0.16, -0.88);
    flameGroup.add(tipB);

    tagFx(flameGroup);
    turret.add(flameGroup);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.38, -0.22),
            muzzles: []
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const even = colIdx % 2 === 0;
                const mat = even ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                for (const c of cleatGroupsA) c.visible = even;
                for (const c of cleatGroupsB) c.visible = !even;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.14 : 0;
                flameGroup.visible = colIdx === 1;
            }
        }
    };
}
