/**
 * Faction C 1950s GEC Oerlikon Radar Flak Post (GC-W11, sprite id `c-1950-oerlikon-flak-post`, 1x1 tiles).
 * Real-world inspiration: Contraves Super-Fledermaus and Oerlikon twin 35 mm AA batteries (1950s).
 * Completely distinct from UNCC's sandbag Bofors 40 mm & NALF's stone-ring wheeled ZPU-4.
 * - Clean 1x1 Gotthard-granite alpine pad with a crisp hollow circular slate-ivory concrete
 *   gun ring, recessed dark pit floor, cable trough, and hollow team-marked top rim collar.
 * - Compact slate-ivory Super-Fledermaus predictor housing on the NW rim with brass dials
 *   and a tiny spinning brass-rimmed tracking dish + red status lamp on a stub stem
 *   (apex <= 1.18 inside `headroomTiles: 1.4`).
 * - Twin slim elevated 35 mm Oerlikon autocannons on a precision stainless cradle with twin
 *   brass side ammo hoppers, perforated muzzle brakes, and alternating golden flashes in `active`.
 * STRICTLY NO bare copper (reserved for Tiers 3-4), NO modern screens.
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
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 3051, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 3052, seamCount: 2, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 3053, seamCount: 3, rivetDensity: 0.12 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 3054, seamCount: 2, rivetDensity: 0.16 });
    const pitDark = materials.createArmorMaterial("#2A2F34", { seed: 3055, seamCount: 1, rivetDensity: 0.10 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3056, roughness: 0.32, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 3057, roughness: 0.46, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3058, roughness: 0.34, metalness: 0.80 });

    const muzzleFlash = materials.createEmissiveMaterial("#FFD060", 2.5);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.50);
    const emissiveMats = [beaconRed, muzzleFlash];
    const baseEmissiveIntensities = [1.50, 0.0];

    const root = new THREE.Group();

    // Clean 1x1 Gotthard-granite alpine pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#868A86",
        curbColor: "#3D4347",
        seed: 3050
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Crisp Hollow Circular Poured-Concrete & Slate-Ivory Gun Ring ---
    const ringX = 0.06;
    const ringZ = 0.08;

    const pitFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), pitDark);
    pitFloor.position.set(ringX, 0.08, ringZ);
    body.add(pitFloor);

    // Hollow annular wall (outer 0.38, inner 0.28, height 0.22)
    const wallPts = [
        new THREE.Vector2(0.28, 0.0),
        new THREE.Vector2(0.38, 0.0),
        new THREE.Vector2(0.37, 0.22),
        new THREE.Vector2(0.28, 0.22),
        new THREE.Vector2(0.28, 0.0)
    ];
    const wallGeo = new THREE.LatheGeometry(wallPts, 28);
    const gunRingWall = new THREE.Mesh(wallGeo, ivory);
    gunRingWall.position.set(ringX, 0.06, ringZ);
    body.add(gunRingWall);

    // Hollow team-marked top rim collar (never fills the center pit!)
    const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.045, 8, 28), ivoryHi);
    rimTorus.rotation.x = Math.PI * 0.5;
    rimTorus.position.set(ringX, 0.29, ringZ);
    markTeam(rimTorus);
    body.add(rimTorus);

    // Subtle dark-steel armored cable trough linking predictor housing into gun ring
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.28), darkSteel);
    trough.position.set(-0.18, 0.09, -0.22);
    trough.rotation.y = 0.68;
    body.add(trough);

    // --- Compact Super-Fledermaus Fire-Control Predictor Housing (NW Rim) ---
    const predX = -0.27;
    const predZ = -0.36;
    const predPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.28), granite);
    predPlinth.position.set(predX, 0.11, predZ);
    body.add(predPlinth);
    const predBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.24), ivoryHi);
    predBox.position.set(predX, 0.30, predZ);
    body.add(predBox);
    const predTop = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.26), slateRoof);
    predTop.position.set(predX, 0.47, predZ);
    body.add(predTop);
    // Tiny brass calibration dials on south face
    for (const dx of [-0.06, 0.06]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 10), brass);
        dial.rotation.x = Math.PI * 0.5;
        dial.position.set(predX + dx, 0.32, predZ + 0.13);
        body.add(dial);
    }

    // Spinning miniature brass-rimmed tracking dish atop predictor
    const dishGroup = new THREE.Group();
    dishGroup.position.set(predX, 0.51, predZ);
    body.add(dishGroup);
    const dishStem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.16, 10), stainless);
    dishStem.position.set(0, 0.08, 0);
    dishGroup.add(dishStem);

    const dishTilt = new THREE.Group();
    dishTilt.position.set(0, 0.20, 0.02);
    dishTilt.rotation.x = -0.45;
    dishGroup.add(dishTilt);
    const bowlPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.09, 0.02),
        new THREE.Vector2(0.16, 0.08)
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 18);
    bowlGeo.rotateX(Math.PI * 0.5);
    const bowlMat = ivoryHi.clone();
    bowlMat.side = THREE.DoubleSide;
    dishTilt.add(new THREE.Mesh(bowlGeo, bowlMat));
    const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 6, 18), brass);
    dishRim.position.set(0, 0, 0.08);
    dishTilt.add(dishRim);
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.10, 8), darkSteel);
    feed.rotation.x = Math.PI * 0.5;
    feed.position.set(0, 0, 0.11);
    dishTilt.add(feed);

    // Status beacon dot on short stub stem on predictor roof corner
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.16, 6), darkSteel);
    stub.position.set(predX - 0.11, 0.56, predZ - 0.09);
    body.add(stub);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), beaconRed);
    beacon.position.set(predX - 0.11, 0.65, predZ - 0.09);
    body.add(beacon);

    // --- Twin Slim Elevated 35 mm Oerlikon Autocannons ---
    const turretGroup = new THREE.Group();
    turretGroup.position.set(ringX, 0.10, ringZ);
    body.add(turretGroup);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.22, 12), stainless);
    ped.position.set(0, 0.11, 0);
    turretGroup.add(ped);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.22), darkSteel);
    cradle.position.set(0, 0.25, -0.02);
    turretGroup.add(cradle);

    // Cheek shields in slate-ivory
    for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.20), ivoryHi);
        cheek.position.set(side * 0.135, 0.28, 0.02);
        turretGroup.add(cheek);
    }

    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 0.30, 0.0);
    gunPivot.rotation.x = -0.56;
    turretGroup.add(gunPivot);

    const flashes = [];
    const barrelGroups = [];
    for (const side of [-1, 1]) {
        const gx = side * 0.075;
        // Twin breech blocks & brass side ammo hoppers
        const breech = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.24), darkSteel);
        breech.position.set(gx, 0, -0.03);
        gunPivot.add(breech);
        const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.11, 0.11), brass);
        hopper.position.set(side * 0.155, 0.02, -0.02);
        gunPivot.add(hopper);

        // Recoiling slim 35 mm barrel & perforated muzzle brake collar
        const bGroup = new THREE.Group();
        gunPivot.add(bGroup);
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.18, 10), stainless);
        sleeve.rotation.x = Math.PI * 0.5;
        sleeve.position.set(gx, 0, 0.14);
        bGroup.add(sleeve);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.017, 0.36, 10), darkSteel);
        barrel.rotation.x = Math.PI * 0.5;
        barrel.position.set(gx, 0, 0.38);
        bGroup.add(barrel);
        const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 0.06, 10), darkSteel);
        brake.rotation.x = Math.PI * 0.5;
        brake.position.set(gx, 0, 0.58);
        bGroup.add(brake);

        const flash = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.16, 8), muzzleFlash);
        flash.rotation.x = Math.PI * 0.5;
        flash.position.set(gx, 0, 0.68);
        flash.visible = false;
        bGroup.add(flash);

        barrelGroups.push(bGroup);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.15, 3059);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [predX, 0.50, predZ, 0.22, false],
        [ringX + 0.16, 0.32, ringZ + 0.12, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3060);
    rubble.scale.set(0.88, 0.85, Math.min(0.88, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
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
                            dishGroup.rotation.y = phase;
                            turretGroup.rotation.y = 0.26 + Math.sin(phase) * 0.44;
                            const odd = f % 2;
                            barrelGroups[0].position.z = odd === 0 ? -0.04 : 0;
                            barrelGroups[1].position.z = odd === 1 ? -0.04 : 0;
                            flashes[0].visible = odd === 0;
                            flashes[1].visible = odd === 1;
                            muzzleFlash.emissiveIntensity = 2.8;
                            beaconRed.emissiveIntensity = odd === 0 ? 2.4 : 0.72;
                        } else if (mode === "idle") {
                            dishGroup.rotation.y = -0.35;
                            turretGroup.rotation.y = 0.30;
                            for (const bg of barrelGroups) bg.position.z = 0;
                            for (const fl of flashes) fl.visible = false;
                            muzzleFlash.emissiveIntensity = 0;
                            beaconRed.emissiveIntensity = 1.50;
                        } else {
                            dishGroup.rotation.y = -0.35;
                            turretGroup.rotation.y = 0.30;
                            for (const bg of barrelGroups) bg.position.z = 0;
                            for (const fl of flashes) fl.visible = false;
                            muzzleFlash.emissiveIntensity = 0;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
