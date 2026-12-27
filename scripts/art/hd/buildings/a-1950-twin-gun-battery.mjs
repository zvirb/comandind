/**
 * Faction A 1950s UNCC Twin Gun Battery (GA-W11, sprite id `a-1950-twin-gun-battery`, 2x2 tiles).
 * Real-world inspiration: 1947-1956 coastal batteries and heavy twin anti-tank emplacements (story panel 2.1).
 * - Exact 2x2 heavy poured-concrete compound pad with a massive stepped hollow circular
 *   concrete barbette / gun ring and recessed dark steel roller-ring pit.
 * - Recessed ready-use concrete ammunition niches flanking the barbette stocked with neat
 *   stacks of brass-cased heavy artillery shells.
 * - Heavy sloped olive-drab riveted armored gun shield / open-back turret house with
 *   team-marked upper brow band, rear access hatch, and brass rangefinder periscope hoods.
 * - Two long heavy parallel anti-tank / coastal barrels with recoil recuperators and slotted
 *   muzzle brakes (sweeps slightly with alternating recoil & flashes in `active`; manual guns
 *   stay alert/ready without power).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7D8079", { seed: 3101, seamCount: 4, rivetDensity: 0.14 });
    const concreteDark = materials.createArmorMaterial("#4F534E", { seed: 3102, seamCount: 3, rivetDensity: 0.12 });
    const olive = materials.createArmorMaterial("#5D634B", { seed: 3103, seamCount: 3, rivetDensity: 0.44 });
    const oliveDark = materials.createArmorMaterial("#404534", { seed: 3104, seamCount: 2, rivetDensity: 0.38 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 3105, seamCount: 2, rivetDensity: 0.32 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 3106, roughness: 0.50, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#C2A04E", { seed: 3107, roughness: 0.32, metalness: 0.82 });
    const pitDark = materials.createArmorMaterial("#222629", { seed: 3108, seamCount: 1, rivetDensity: 0.08 });

    const muzzleFlash = materials.createEmissiveMaterial("#FFD060", 2.6);
    const emissiveMats = [muzzleFlash];
    const baseEmissiveIntensities = [0.0];

    const root = new THREE.Group();

    // Heavy 2x2 poured-concrete compound pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#62655F",
        curbColor: "#2C2E2B",
        seed: 3100
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Massive Stepped Hollow Circular Concrete Gun Ring / Barbette ---
    const ringZ = -0.10;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.94, 0.18, 12), concreteDark);
    skirt.position.set(0, 0.14, ringZ);
    body.add(skirt);

    // Hollow concrete annular barbette wall
    const wallPts = [
        new THREE.Vector2(0.58, 0.0),
        new THREE.Vector2(0.86, 0.0),
        new THREE.Vector2(0.84, 0.24),
        new THREE.Vector2(0.76, 0.34),
        new THREE.Vector2(0.60, 0.34),
        new THREE.Vector2(0.58, 0.0)
    ];
    const wallGeo = new THREE.LatheGeometry(wallPts, 28);
    const barbette = new THREE.Mesh(wallGeo, concrete);
    barbette.position.set(0, 0.18, ringZ);
    body.add(barbette);

    const pitFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 24), pitDark);
    pitFloor.position.set(0, 0.20, ringZ);
    body.add(pitFloor);

    // Inner dark-steel roller ring
    const rollerRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 24), darkSteel);
    rollerRing.rotation.x = Math.PI * 0.5;
    rollerRing.position.set(0, 0.24, ringZ);
    body.add(rollerRing);

    // --- Recessed Ready-Use Ammunition Niches Stacked With Brass Shells ---
    const buildShellStack = (x, y, z, ry) => {
        const niche = new THREE.Group();
        niche.position.set(x, y, z);
        niche.rotation.y = ry;
        body.add(niche);
        // Dark concrete alcove backing & frame cheeks
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.14), concreteDark);
        back.position.set(0, 0.14, -0.06);
        niche.add(back);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.24), concrete);
        roof.position.set(0, 0.30, 0.0);
        niche.add(roof);
        for (const side of [-1, 1]) {
            const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.22), concrete);
            cheek.position.set(side * 0.185, 0.14, 0.0);
            niche.add(cheek);
        }
        // Neat rack of 4 brass-cased heavy artillery shells w/ olive-iron noses
        for (let i = 0; i < 4; i++) {
            const sx = -0.105 + i * 0.07;
            const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.17, 8), brass);
            casing.position.set(sx, 0.10, 0.04);
            niche.add(casing);
            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 8), oliveDark);
            tip.position.set(sx, 0.215, 0.04);
            niche.add(tip);
        }
    };
    buildShellStack(-0.74, 0.08, 0.90, 0.42);
    buildShellStack(0.74, 0.08, 0.90, -0.42);
    buildShellStack(0.0, 0.08, -1.06, Math.PI);

    // Low concrete crew bunker entrance box on north-east perimeter
    const hatchBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.30), concreteDark);
    hatchBox.position.set(0.72, 0.20, -0.92);
    body.add(hatchBox);
    const hatchDoor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.04), darkSteel);
    hatchDoor.position.set(0.72, 0.18, -0.76);
    body.add(hatchDoor);

    // --- Heavy Sloped Olive Armored Gun Shield & Twin Long Barrels ---
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 0.26, ringZ);
    body.add(turretGroup);

    // Turret base pedestal & lower ring
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.18, 16), oliveDark);
    baseCollar.position.set(0, 0.09, 0);
    turretGroup.add(baseCollar);

    // Main riveted turret breech house (open-back feel with stepped rear door)
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.36, 0.68), olive);
    house.position.set(0, 0.36, -0.04);
    turretGroup.add(house);

    // Sloped front armored shield cheeks
    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.36, 0.16), olive);
    frontShield.position.set(0, 0.36, 0.32);
    frontShield.rotation.x = -0.28;
    turretGroup.add(frontShield);

    // Crisp team-marked upper shield brow band & roof trim bar
    const browTeam = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.10, 0.18), bunkerHi);
    browTeam.position.set(0, 0.52, 0.24);
    markTeam(browTeam);
    turretGroup.add(browTeam);

    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.60), oliveDark);
    roofPlate.position.set(0, 0.56, -0.06);
    turretGroup.add(roofPlate);

    // Rear access hatch & twin brass rangefinder periscope hoods
    const rearHatch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.05), darkSteel);
    rearHatch.position.set(0, 0.34, -0.39);
    turretGroup.add(rearHatch);
    for (const px of [-0.22, 0.22]) {
        const peri = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.12), brass);
        peri.position.set(px, 0.64, -0.14);
        turretGroup.add(peri);
    }

    // Twin long heavy parallel anti-tank / coastal gun barrels
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 0.36, 0.30);
    gunPivot.rotation.x = -0.14;
    turretGroup.add(gunPivot);

    const barrelGroups = [];
    const flashes = [];
    for (const side of [-1, 1]) {
        const gx = side * 0.17;
        // Heavy mantlet collar
        const mantlet = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.20, 12), oliveDark);
        mantlet.rotation.x = Math.PI * 0.5;
        mantlet.position.set(gx, 0, 0.06);
        gunPivot.add(mantlet);

        // Recoiling barrel assembly
        const bGroup = new THREE.Group();
        gunPivot.add(bGroup);

        // Under-barrel hydraulic recoil recuperator cylinder
        const recup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 8), darkSteel);
        recup.rotation.x = Math.PI * 0.5;
        recup.position.set(gx, -0.058, 0.24);
        bGroup.add(recup);

        // Long tapered heavy gun tube
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.052, 0.78, 12), darkSteel);
        tube.rotation.x = Math.PI * 0.5;
        tube.position.set(gx, 0, 0.50);
        bGroup.add(tube);

        // Slotted muzzle brake block
        const brake = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.072, 0.11), oliveDark);
        brake.position.set(gx, 0, 0.90);
        bGroup.add(brake);

        const flash = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 8), muzzleFlash);
        flash.rotation.x = Math.PI * 0.5;
        flash.position.set(gx, 0, 1.07);
        flash.visible = false;
        bGroup.add(flash);

        barrelGroups.push(bGroup);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.08, 3109);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.24, 0.62, ringZ + 0.12, 0.32, false],
        [0.42, 0.42, ringZ - 0.38, 0.30, false],
        [0.12, 0.64, ringZ - 0.14, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3110);
    rubble.scale.set(0.90, 0.86, Math.min(0.88, (fullD - 0.08) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            // Manual coastal guns stay ready without power
            const effectiveAnim = anim === "unpowered" ? "idle" : anim;
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            turretGroup.rotation.y = Math.sin(phase) * 0.28;
                            const odd = f % 2;
                            barrelGroups[0].position.z = odd === 0 ? -0.10 : 0;
                            barrelGroups[1].position.z = odd === 1 ? -0.10 : 0;
                            flashes[0].visible = odd === 0;
                            flashes[1].visible = odd === 1;
                            muzzleFlash.emissiveIntensity = 3.0;
                        } else {
                            turretGroup.rotation.y = 0.24;
                            for (const bg of barrelGroups) bg.position.z = 0;
                            for (const fl of flashes) fl.visible = false;
                            muzzleFlash.emissiveIntensity = 0;
                        }
                    }
                },
                effectiveAnim,
                frameIdx,
                totalFrames
            );
        }
    };
}
