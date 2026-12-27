/**
 * Faction B 1950s NALF Recoilless Gun Jeep (GB-V10, sprite id `b-1950-gun-jeep`, like `light-tank`).
 * Period look (106 mm M40 recoilless rifle on open desert jeep, 1955): open
 * olive-khaki surplus jeep with slotted radiator grille, twin headlamps,
 * windscreen folded flat onto bonnet, four knobby wheels spinning on move,
 * spare wheel and jerrycan on rear tailgate, three headscarf desert crew
 * holding on, painted team stripes on hood and flanks, and a very long thin
 * 106 mm recoilless rifle extending over the bonnet (flared rear venturi,
 * coaxial spotting rifle, front flash + rear backblast on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const jeepTan = materials.createArmorMaterial("#8C7F5C", { seed: 1631, seamCount: 2, rivetDensity: 0.5, wear: 0.58 });
    const jeepDark = materials.createArmorMaterial("#5C563E", { seed: 1632, seamCount: 2, rivetDensity: 0.4, wear: 0.62 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1633, seamCount: 1, rivetDensity: 0, wear: 0.34 });
    const darkSteel = materials.createMetalMaterial("#2B3035", { seed: 1634, roughness: 0.55, metalness: 0.70 });
    const gunSteel = materials.createMetalMaterial("#4A524C", { seed: 1635, roughness: 0.44, metalness: 0.76 });
    const brass = materials.createMetalMaterial("#B89852", { seed: 1636, roughness: 0.35, metalness: 0.78 });
    const scarfMat = materials.createArmorMaterial("#CFC09E", { seed: 1637, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const leather = materials.createArmorMaterial("#5A3A24", { seed: 1638, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1639, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const glassMat = materials.createArmorMaterial("#354850", { seed: 1640, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.7);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Chassis Rails, Axles & 4 Knobby Jeep Wheels ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.22, 3.24), darkSteel);
    frame.position.set(0, 0.42, 0.02);
    hull.add(frame);

    const treadMeshes = [];
    const wheelGroups = [];
    for (const wz of [-1.14, 1.06]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.72, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.39, wz);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 0.84, 0.39, wz);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.28, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.06, 0.065), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.375, Math.sin(ang) * 0.375);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.30, 12), jeepDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.33, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // --- Open Desert Jeep Tub & Bonnet (-Z North) ---
    const tubFloor = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 3.16), jeepDark);
    tubFloor.position.set(0, 0.56, 0.02);
    hull.add(tubFloor);

    // Bonnet hood
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 1.18), jeepTan);
    bonnet.position.set(0, 0.84, -1.04);
    hull.add(bonnet);

    // Flat front wheel fenders
    for (const side of [-1, 1]) {
        const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.92), jeepDark);
        fFender.position.set(side * 0.78, 0.84, -1.14);
        hull.add(fFender);

        // Open side tub walls
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 1.98), jeepTan);
        sideWall.position.set(side * 0.72, 0.86, 0.58);
        hull.add(sideWall);

        const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.92), jeepDark);
        rearFender.position.set(side * 0.78, 0.84, 1.06);
        hull.add(rearFender);
    }

    // Slotted Willys radiator grille + twin round headlamps + bumper
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.38, 0.10), darkSteel);
    grille.position.set(0, 0.82, -1.62);
    hull.add(grille);
    for (let g = -2; g <= 2; g++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.13), jeepTan);
        slat.position.set(g * 0.18, 0.82, -1.63);
        hull.add(slat);
    }
    for (const sx of [-0.36, 0.36]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 0.88, -1.64);
        hull.add(lamp);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.15, 0.18), darkSteel);
    bumper.position.set(0, 0.50, -1.72);
    hull.add(bumper);

    // Folded-flat windscreen resting on top of bonnet (iconic recoilless-jeep look!)
    const foldFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.07, 0.44), jeepDark);
    foldFrame.position.set(0, 1.08, -0.78);
    hull.add(foldFrame);
    for (const wx of [-0.30, 0.30]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.085, 0.30), glassMat);
        pane.position.set(wx, 1.085, -0.78);
        hull.add(pane);
    }

    // Rear tailgate + spare wheel + jerrycan + taillights
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 0.12), jeepDark);
    tailgate.position.set(0, 0.86, 1.56);
    hull.add(tailgate);
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.20, 12), darkSteel);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(-0.26, 0.86, 1.72);
    hull.add(spareTire);
    const jerrycan = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.18), jeepTan);
    jerrycan.position.set(0.42, 0.86, 1.68);
    hull.add(jerrycan);
    for (const sx of [-0.60, 0.60]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 0.72, 1.63);
        hull.add(tail);
    }

    // --- Painted Team Stripes on Bonnet & Rear Flanks (added AFTER base hull) ---
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.62), teamRed);
    hoodStripe.position.set(0, 1.06, -1.32);
    markTeam(hoodStripe);
    hull.add(hoodStripe);

    for (const side of [-1, 1]) {
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.38), teamRed);
        flankStripe.position.set(side * 0.80, 0.86, 0.62);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- Three Desert Crew in Headscarves (driver + gunner + loader) ---
    const crewSpots = [
        { x: -0.36, z: -0.06, mat: leather },   // driver
        { x: 0.42, z: 0.56, mat: jeepDark },    // gunner
        { x: -0.42, z: 0.96, mat: leather }     // loader
    ];
    for (const c of crewSpots) {
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.30), c.mat);
        torso.position.set(c.x, 1.02, c.z);
        hull.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skinMat);
        head.position.set(c.x, 1.36, c.z);
        hull.add(head);
        const scarf = new THREE.Mesh(
            new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
            scarfMat
        );
        scarf.position.set(c.x, 1.39, c.z + 0.02);
        hull.add(scarf);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 6, 12), teamRed);
        band.rotation.x = Math.PI / 2;
        band.position.set(c.x, 1.44, c.z + 0.02);
        markTeam(band);
        hull.add(band);
    }

    // Central gun pedestal post in rear bed
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.72, 8), darkSteel);
    post.position.set(0, 0.96, 0.24);
    hull.add(post);

    // ==========================
    // TURRET LAYER (Long thin 106mm M40 recoilless rifle + front flash + rear backblast)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.34), darkSteel);
    cradle.position.set(0, 0.06, 0);
    turret.add(cradle);

    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    // Long slender 106mm barrel extending forward over bonnet
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 2.74, 12), gunSteel);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.18, -0.58);
    gunGroup.add(tube);

    // Enlarged breech chamber sleeve
    const breech = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.44, 12), darkSteel);
    breech.rotation.x = Math.PI / 2;
    breech.position.set(0, 0.18, 0.56);
    gunGroup.add(breech);

    // Flared rear venturi cone
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.09, 0.32, 12), brass);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, 0.18, 0.94);
    gunGroup.add(venturi);

    // Coaxial .50 spotting rifle mounted along top of main tube
    const spotter = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 1.38, 6), darkSteel);
    spotter.rotation.x = Math.PI / 2;
    spotter.position.set(0, 0.28, -0.78);
    gunGroup.add(spotter);

    // Front muzzle flash & rear backblast cone (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.7);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.2);
    const blastGroup = new THREE.Group();
    blastGroup.visible = false;
    turret.add(blastGroup);

    const frontFlash = new THREE.Group();
    frontFlash.position.set(0, 0.18, -1.98);
    frontFlash.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.24);
    frontFlash.add(fCone);
    blastGroup.add(frontFlash);

    const backBlast = new THREE.Group();
    backBlast.position.set(0, 0.18, 1.14);
    const bCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 8), flashOuterMat);
    bCone.rotation.x = Math.PI / 2;
    bCone.position.set(0, 0, 0.34);
    backBlast.add(bCone);
    blastGroup.add(backBlast);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.32, 0.24),
            muzzles: [new THREE.Vector3(0, 0.18, -1.96)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.14 : 0;
                blastGroup.visible = colIdx === 1;
            }
        }
    };
}
