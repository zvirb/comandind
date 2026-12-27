/**
 * Faction A 1950s UNCC 40 mm Flak Pit (GA-W12, sprite id `a-1950-flak-pit`, 1x1 tiles).
 * Real-world inspiration: 1947-1956 Bofors 40 mm L/60 anti-aircraft gun emplacement.
 * - Exact 1x1 earth/concrete emplacement pad ringed by a two-tier round burlap sandbag
 *   revetment wall with a narrow north-west crew gap and stacked olive ammo-clip boxes.
 * - Cruciform dark-steel Bofors baseplate with rotating gun mount, olive armored shield
 *   carrying a crisp team-marked band, side gunner seats, handwheel crank, top brass
 *   ammo clip hopper, and a circular wire ring sight beside the breech.
 * - Single long elevated tapered 40 mm barrel with flared conical flash suppressor
 *   (tracks & recoils with muzzle flash in `active`; stays ready without power).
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const sandbag = materials.createArmorMaterial("#A59270", { seed: 2951, seamCount: 1, rivetDensity: 0.03 });
    const sandbagDark = materials.createArmorMaterial("#8C7A5B", { seed: 2952, seamCount: 1, rivetDensity: 0.03 });
    const olive = materials.createArmorMaterial("#5D634B", { seed: 2953, seamCount: 2, rivetDensity: 0.40 });
    const oliveDark = materials.createArmorMaterial("#414635", { seed: 2954, seamCount: 2, rivetDensity: 0.36 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 2955, seamCount: 2, rivetDensity: 0.28 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 2956, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2957, roughness: 0.34, metalness: 0.80 });
    const concrete = materials.createArmorMaterial("#6D706A", { seed: 2958, seamCount: 2, rivetDensity: 0.12 });

    const muzzleFlash = materials.createEmissiveMaterial("#FFD060", 2.4);
    const emissiveMats = [muzzleFlash];
    const baseEmissiveIntensities = [0.0];

    const root = new THREE.Group();

    // Compact 1x1 earth/concrete emplacement pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#63625C",
        curbColor: "#2C2E2B",
        seed: 2950
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Slight sunken dark concrete gun ring floor inside the sandbag wall
    const floorRing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.04, 18), concrete);
    floorRing.position.set(0, 0.08, 0.02);
    body.add(floorRing);

    // --- Round Two-Tier Sandbag Revetment Wall (narrow NW crew gap) ---
    const bagCount = 12;
    const bagRadiusX = 0.39;
    const bagRadiusZ = 0.45;
    for (let tier = 0; tier < 2; tier++) {
        for (let i = 0; i < bagCount; i++) {
            // Leave narrow NW entrance gap (i === 7 or 8)
            if (i === 7) continue;
            const ang = (i / bagCount) * Math.PI * 2 + tier * (Math.PI / bagCount);
            const bag = new THREE.Mesh(
                new THREE.BoxGeometry(0.20, 0.115, 0.135),
                (i + tier) % 2 === 0 ? sandbag : sandbagDark
            );
            bag.position.set(
                Math.sin(ang) * bagRadiusX,
                0.13 + tier * 0.105,
                0.02 + Math.cos(ang) * bagRadiusZ
            );
            bag.rotation.y = ang + (tier === 0 ? 0.04 : -0.04);
            body.add(bag);
        }
    }

    // Stacked olive ammo-clip boxes beside inside NE wall
    for (const [ax, ay, az, ry] of [
        [0.24, 0.15, -0.22, -0.35],
        [0.25, 0.25, -0.22, -0.18],
        [-0.24, 0.15, 0.26, 0.42]
    ]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.10), oliveDark);
        box.position.set(ax, ay, az);
        box.rotation.y = ry;
        body.add(box);
    }

    // --- Central Cruciform Bofors Steel Baseplate ---
    const baseCross1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.10), darkSteel);
    baseCross1.position.set(0, 0.11, 0.02);
    body.add(baseCross1);
    const baseCross2 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 0.56), darkSteel);
    baseCross2.position.set(0, 0.11, 0.02);
    body.add(baseCross2);

    // --- Rotating Bofors 40 mm AA Gun Mount ---
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 0.14, 0.02);
    body.add(turretGroup);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 0.24, 10), oliveDark);
    ped.position.set(0, 0.12, 0);
    turretGroup.add(ped);

    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.26), olive);
    carriage.position.set(0, 0.28, -0.02);
    turretGroup.add(carriage);

    // Flanking gunner seats & elevation handwheel crank
    for (const side of [-1, 1]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.09), darkSteel);
        seat.position.set(side * 0.19, 0.22, -0.08);
        turretGroup.add(seat);
        const seatStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), darkSteel);
        seatStem.position.set(side * 0.19, 0.16, -0.08);
        turretGroup.add(seatStem);
    }
    const crank = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 12), brass);
    crank.rotation.y = Math.PI * 0.5;
    crank.position.set(0.15, 0.30, 0.02);
    turretGroup.add(crank);

    // Angled armored Bofors front gun shield with crisp team-marked stripe band
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(0, 0.34, 0.12);
    shieldGroup.rotation.x = -0.18;
    turretGroup.add(shieldGroup);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.035), olive);
    shieldGroup.add(shield);
    const teamBand = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.085, 0.044), bunkerHi);
    teamBand.position.set(0, 0.04, 0.005);
    markTeam(teamBand);
    shieldGroup.add(teamBand);

    // Elevating breech & single long 40 mm tapered barrel
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 0.38, 0.00);
    gunPivot.rotation.x = -0.56;
    turretGroup.add(gunPivot);

    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.28), darkSteel);
    breech.position.set(0, 0, -0.06);
    gunPivot.add(breech);

    // Top brass 40 mm ammo-clip hopper
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.11), brass);
    hopper.position.set(0, 0.12, -0.04);
    gunPivot.add(hopper);

    // Recoil sliding barrel group
    const barrelGroup = new THREE.Group();
    gunPivot.add(barrelGroup);
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.18, 10), oliveDark);
    jacket.rotation.x = Math.PI * 0.5;
    jacket.position.set(0, 0, 0.15);
    barrelGroup.add(jacket);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.028, 0.40, 10), darkSteel);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0, 0.40);
    barrelGroup.add(barrel);
    // Signature flared conical Bofors flash suppressor
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.018, 0.08, 10), darkSteel);
    funnel.rotation.x = Math.PI * 0.5;
    funnel.position.set(0, 0, 0.62);
    barrelGroup.add(funnel);

    // Circular wire ring sight mounted beside the breech
    const sightArm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.018), darkSteel);
    sightArm.position.set(-0.09, 0.08, 0.04);
    gunPivot.add(sightArm);
    const ringSight = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 6, 14), brass);
    ringSight.position.set(-0.14, 0.11, 0.04);
    gunPivot.add(ringSight);
    const sightCross = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.008, 0.008), brass);
    sightCross.position.set(-0.14, 0.11, 0.04);
    gunPivot.add(sightCross);

    // Crisp muzzle flash cone (visible only in `active`)
    const flash = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.19, 8), muzzleFlash);
    flash.rotation.x = Math.PI * 0.5;
    flash.position.set(0, 0, 0.74);
    flash.visible = false;
    barrelGroup.add(flash);

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.88, 2959);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.22, 0.28, 0.24, 0.22, false],
        [0.18, 0.36, -0.18, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2960);
    rubble.scale.set(0.88, 0.85, Math.min(0.88, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            // Manual Bofors gun stays ready without power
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
                            turretGroup.rotation.y = 0.25 + Math.sin(phase) * 0.52;
                            barrelGroup.position.z = f % 2 === 0 ? -0.045 : 0;
                            flash.visible = f % 2 === 0;
                            flash.scale.setScalar(0.9 + (f % 3) * 0.15);
                            muzzleFlash.emissiveIntensity = 2.8;
                        } else {
                            turretGroup.rotation.y = 0.32;
                            barrelGroup.position.z = 0;
                            flash.visible = false;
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
