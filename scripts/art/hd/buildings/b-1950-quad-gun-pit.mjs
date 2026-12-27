/**
 * Faction B 1950s NALF Quad Gun Pit (GB-W11, sprite id `b-1950-quad-gun-pit`, 1x1 tiles).
 * Real-world inspiration: ZPU-4 quadruple 14.5 mm anti-aircraft gun, 1949.
 * Completely distinct from UNCC's round sandbag Bofors 40 mm emplacement.
 * - Dusty 1x1 packed-earth desert pad ringed by an irregular low wall of faceted
 *   limestone/sandstone boulders with an open rear crew gap and green metal ammo crates.
 * - Wheeled 2-axle towed ZPU-4 steel carriage mount with four small rubber wheels raised
 *   on stabilizer outriggers and a team-marked canvas/steel splash shield.
 * - Four thin parallel elevated 14.5 mm barrels (2x2 cluster with cooling jackets and
 *   flanking drum magazines; apex well inside `headroomTiles: 0.8`).
 * - Alternating muzzle flashes & tracking in `active`; stays ready without power.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const stoneA = materials.createArmorMaterial("#A89878", { seed: 3001, seamCount: 2, rivetDensity: 0.02 });
    const stoneB = materials.createArmorMaterial("#8A7B5F", { seed: 3002, seamCount: 2, rivetDensity: 0.02 });
    const dustRing = materials.createArmorMaterial("#7E6B4B", { seed: 3003, seamCount: 1, rivetDensity: 0.02 });
    const chassis = materials.createArmorMaterial("#5D5844", { seed: 3004, seamCount: 2, rivetDensity: 0.26 });
    const ammoGreen = materials.createArmorMaterial("#485B40", { seed: 3005, seamCount: 1, rivetDensity: 0.10 });
    const darkSteel = materials.createMetalMaterial("#282C30", { seed: 3006, roughness: 0.50, metalness: 0.72 });
    const rubber = materials.createArmorMaterial("#1E2022", { seed: 3007, seamCount: 0, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 3008, seamCount: 1, rivetDensity: 0.08 });

    const muzzleFlash = materials.createEmissiveMaterial("#FFD060", 2.5);
    const emissiveMats = [muzzleFlash];
    const baseEmissiveIntensities = [0.0];

    const root = new THREE.Group();

    // Dusty 1x1 packed-earth desert pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#9A845E",
        curbColor: "#504230",
        seed: 3000
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Slight sunken earth center ring
    const floorPit = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.035, 16), dustRing);
    floorPit.position.set(0, 0.075, 0.02);
    body.add(floorPit);

    // --- Irregular Low Desert Stone Ring Wall (open NW crew gap) ---
    const rockCount = 13;
    for (let i = 0; i < rockCount; i++) {
        if (i === 8) continue; // open crew gap
        const a = (i / rockCount) * Math.PI * 2;
        const jitterR = ((i * 37) % 5) * 0.012 - 0.024;
        const rx = 0.39 + jitterR;
        const rz = 0.45 + jitterR;
        const size = 0.085 + ((i * 19) % 4) * 0.016;
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(size, 0),
            i % 2 === 0 ? stoneA : stoneB
        );
        rock.scale.set(1.25, 0.85, 1.05);
        rock.position.set(Math.sin(a) * rx, 0.12 + ((i * 13) % 3) * 0.022, 0.02 + Math.cos(a) * rz);
        rock.rotation.set((i * 0.7) % 1, a + i * 0.3, (i * 0.5) % 0.6);
        body.add(rock);
        // Occasional smaller upper stone for rugged handmade profile
        if (i % 3 === 0) {
            const topRock = new THREE.Mesh(new THREE.DodecahedronGeometry(size * 0.66, 0), stoneA);
            topRock.scale.set(1.15, 0.72, 0.95);
            topRock.position.set(Math.sin(a) * rx, 0.21, 0.02 + Math.cos(a) * rz);
            topRock.rotation.y = a + 0.5;
            body.add(topRock);
        }
    }

    // Green metal ammo drum crates stacked inside wall
    for (const [ax, ay, az, ry] of [
        [0.24, 0.13, -0.22, -0.4],
        [-0.26, 0.13, 0.22, 0.5]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.10), ammoGreen);
        crate.position.set(ax, ay, az);
        crate.rotation.y = ry;
        body.add(crate);
    }

    // --- Wheeled Towed ZPU-4 Chassis & Folded/Raised Rubber Wheels ---
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 0.11, 0.02);
    body.add(turretGroup);

    // Outrigger cross-frame & jack pads
    const frameX = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.08), darkSteel);
    frameX.position.set(0, 0.03, 0);
    turretGroup.add(frameX);
    const frameZ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.50), darkSteel);
    frameZ.position.set(0, 0.03, 0);
    turretGroup.add(frameZ);

    // 4 small rubber wheels raised slightly on carriage axle arms
    for (const wx of [-0.22, 0.22]) {
        for (const wz of [-0.14, 0.14]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12), rubber);
            wheel.rotation.z = Math.PI * 0.5;
            wheel.position.set(wx, 0.08, wz);
            turretGroup.add(wheel);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.058, 8), chassis);
            hub.rotation.z = Math.PI * 0.5;
            hub.position.set(wx, 0.08, wz);
            turretGroup.add(hub);
        }
    }

    // Rotating gun cradle pedestal & rear gunner seat
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 10), chassis);
    ped.position.set(0, 0.12, 0);
    turretGroup.add(ped);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.09), darkSteel);
    seat.position.set(0, 0.18, -0.17);
    turretGroup.add(seat);

    // Team-marked canvas/steel splash shield
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.03), teamRed);
    shield.position.set(0, 0.25, 0.12);
    shield.rotation.x = -0.14;
    markTeam(shield);
    turretGroup.add(shield);

    // Elevating 2x2 quad 14.5 mm barrel cluster
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 0.27, 0.0);
    gunPivot.rotation.x = -0.48;
    turretGroup.add(gunPivot);

    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.20), darkSteel);
    breech.position.set(0, 0, -0.02);
    gunPivot.add(breech);

    // Flanking ammo drum boxes
    for (const side of [-1, 1]) {
        const drum = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.11), ammoGreen);
        drum.position.set(side * 0.16, 0.02, -0.01);
        gunPivot.add(drum);
    }

    const barrelOffsets = [
        [-0.075, 0.048],
        [0.075, 0.048],
        [-0.075, -0.042],
        [0.075, -0.042]
    ];
    const flashes = [];
    for (const [bx, by] of barrelOffsets) {
        const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.18, 8), chassis);
        jacket.rotation.x = Math.PI * 0.5;
        jacket.position.set(bx, by, 0.15);
        gunPivot.add(jacket);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.34, 8), darkSteel);
        barrel.rotation.x = Math.PI * 0.5;
        barrel.position.set(bx, by, 0.38);
        gunPivot.add(barrel);

        const flash = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.14, 6), muzzleFlash);
        flash.rotation.x = Math.PI * 0.5;
        flash.position.set(bx, by, 0.60);
        flash.visible = false;
        gunPivot.add(flash);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.72, 3009);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.22, 0.24, 0.20, 0.20, false],
        [0.18, 0.26, -0.18, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3010);
    rubble.scale.set(0.88, 0.84, Math.min(0.88, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            // Manual ZPU-4 stays ready without power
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
                            turretGroup.rotation.y = 0.28 + Math.sin(phase) * 0.50;
                            gunPivot.rotation.x = -0.48 - Math.cos(phase) * 0.10;
                            const pair = f % 2;
                            flashes[0].visible = pair === 0;
                            flashes[3].visible = pair === 0;
                            flashes[1].visible = pair === 1;
                            flashes[2].visible = pair === 1;
                            muzzleFlash.emissiveIntensity = 2.8;
                        } else {
                            turretGroup.rotation.y = 0.36;
                            gunPivot.rotation.x = -0.48;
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
