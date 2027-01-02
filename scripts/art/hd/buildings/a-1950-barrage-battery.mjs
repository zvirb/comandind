/**
 * Faction A 1950s UNCC Rocket Barrage Battery (GA-W29, sprite id `a-1950-barrage-battery`, 2x2 tiles, headroom 1.2).
 * Real-world inspiration: 24-tube T66 4.5-inch rocket launcher of the US Army (Korean War, 1950-1953).
 * - Low octagonal poured-concrete revetment bay ringed with sandbagged corners and a scorched
 *   blast-mark apron behind the launcher mount.
 * - Central traversing olive-drab steel mount elevating TWO side-by-side 12-tube rectangular
 *   steel rocket pods (4x3 honeycomb tubes per pod = 24 tubes) with visible rocket warheads.
 * - Rear-east corrugated-steel open reload shelter covering a racked stack of spare finned rockets
 *   with pale UN blue (`#7AA8D4`) fascia trim (`markTeam`).
 * - Hollow 4-strip UN blue `markTeam` perimeter curb & pedestal collar trim (never whole roof).
 * - Active firing frames (`f === 2 || f === 4`, guarded during `build` when `t < 0.86`): slight
 *   salvo traverse + alternating bright muzzle bursts and warm orange backblast plumes/smoke.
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

    const concrete = materials.createArmorMaterial("#84867E", { seed: 2901, seamCount: 2, rivetDensity: 0.10, wear: 0.44 });
    const concreteDark = materials.createArmorMaterial("#5A5D57", { seed: 2902, seamCount: 2, rivetDensity: 0.12, wear: 0.52 });
    const olive = materials.createArmorMaterial("#63694D", { seed: 2903, seamCount: 2, rivetDensity: 0.60, wear: 0.44 });
    const oliveDark = materials.createArmorMaterial("#464B37", { seed: 2904, seamCount: 2, rivetDensity: 0.45, wear: 0.52 });
    const roofSteel = materials.createArmorMaterial("#4C5258", { seed: 2905, seamCount: 3, rivetDensity: 0.24, wear: 0.42 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282D33", { seed: 2906, roughness: 0.54, metalness: 0.74 });
    const galvSteel = materials.createMetalMaterial("#9FA6AA", { seed: 2907, roughness: 0.44, metalness: 0.72 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2908, seamCount: 1, rivetDensity: 0.08, wear: 0.22 });
    const sandbag = materials.createArmorMaterial("#9C8B69", { seed: 2909, seamCount: 1, rivetDensity: 0.0, wear: 0.52 });
    const warheadYellow = materials.createArmorMaterial("#D9A626", { seed: 2910, seamCount: 0, rivetDensity: 0.0, wear: 0.30 });
    const scorchApronMat = new THREE.MeshStandardMaterial({ color: "#282624", roughness: 0.96, metalness: 0.04 });

    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF7E1F", 2.8);
    const lampAmber = materials.createEmissiveMaterial("#FFB840", 1.55);
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#5C5B58", roughness: 0.96, metalness: 0.0, transparent: true, opacity: 0.65 });
    const emissiveMats = [lampAmber];
    const baseEmissiveIntensities = [1.55];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6C65",
        curbColor: "#323530",
        seed: 2900
    });
    plate.scale.set(0.92, 1.0, 0.92);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Hollow 4-Strip UN Blue `markTeam` Curb Border ---
    const rimW = 1.66;
    const rimD = 2.34;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.042, 0.062), unBlue);
        curbNS.position.set(0, 0.138, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.042, rimD - 0.06), unBlue);
        curbEW.position.set(side * (rimW * 0.5), 0.138, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Low Octagonal Concrete Revetment Bay & Scorched Blast Marks ---
    const bayX = -0.14;
    const bayZ = -0.14;

    // Concrete firing apron slab
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.08, 8), concreteDark);
    apron.position.set(bayX, 0.14, bayZ);
    body.add(apron);

    // Scorched backblast fan patch painted on the slab behind the mount (-Z/-X)
    const blastMark = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.02, 10), scorchApronMat);
    blastMark.scale.set(0.80, 1.0, 1.05);
    blastMark.position.set(bayX - 0.32, 0.13, bayZ - 0.56);
    body.add(blastMark);

    // Low segmented concrete revetment parapet around front/west edges
    for (let i = 0; i < 6; i++) {
        const ang = -Math.PI * 0.72 + i * 0.42;
        const px = bayX + Math.sin(ang) * 0.62;
        const pz = bayZ - Math.cos(ang) * 0.68;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.14), concrete);
        wall.position.set(px, 0.24, pz);
        wall.rotation.y = -ang;
        body.add(wall);
    }

    // Sandbag reinforcement along front-west corner
    for (const [bx, bz, ry] of [
        [-0.64, -0.58, 0.45],
        [-0.42, -0.78, 0.15],
        [-0.66, 0.18, 1.48]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.13), sandbag);
        bag.position.set(bx, 0.17, bz);
        bag.rotation.y = ry;
        body.add(bag);
    }

    // --- 3. Traversing Twin 12-Tube T66 Rocket Launcher Mount (24 tubes total) ---
    const turret = new THREE.Group();
    turret.position.set(bayX, 0.20, bayZ);
    // Slight oblique angle toward south-west/front-right so tubes & warheads read clearly
    const BASE_YAW = 0.55;
    turret.rotation.y = BASE_YAW;
    body.add(turret);

    // Heavy cast pedestal ring + UN blue collar band
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.16, 12), concreteDark);
    pedBase.position.set(0, 0.06, 0);
    turret.add(pedBase);

    const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.06, 12, 1, true), unBlue);
    pedCollar.position.set(0, 0.16, 0);
    markTeam(pedCollar);
    turret.add(pedCollar);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.34), oliveDark);
    cradle.position.set(0, 0.26, 0);
    turret.add(cradle);

    // Elevating trunnion yoke carrying two side-by-side 12-tube rectangular steel blocks
    const podsPivot = new THREE.Group();
    podsPivot.position.set(0, 0.40, 0.0);
    podsPivot.rotation.x = -0.50; // Elevates front (+Z) ~29° upward toward sky/front
    turret.add(podsPivot);

    const muzzleGroups = [];
    const backblastGroups = [];

    for (const side of [-1, 1]) {
        const px = side * 0.22;

        // Outer riveted steel frame jacket around 4x3 tube bank
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.27, 0.72), olive);
        box.position.set(px, 0.08, -0.02);
        podsPivot.add(box);

        // Dark recessed end frames + 12 tubular launch bores (4 cols x 3 rows)
        const frontFace = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.23, 0.04), darkSteel);
        frontFace.position.set(px, 0.08, 0.33);
        podsPivot.add(frontFace);
        const rearFace = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.23, 0.04), darkSteel);
        rearFace.position.set(px, 0.08, -0.37);
        podsPivot.add(rearFace);

        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
                const tx = px - 0.105 + c * 0.07;
                const ty = 0.015 + r * 0.068;
                const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.76, 7), galvSteel);
                tube.rotation.x = Math.PI / 2;
                tube.position.set(tx, ty, -0.02);
                podsPivot.add(tube);

                // Subtle olive/yellow rocket nose tips peeking from elevated front (+Z) tubes
                const tip = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.055, 6), warheadYellow);
                tip.rotation.x = Math.PI / 2;
                tip.position.set(tx, ty, 0.35);
                podsPivot.add(tip);
            }
        }

        // UN blue side trim band on each rocket pod
        const podStripe = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.07, 0.56), unBlue);
        podStripe.position.set(px + side * 0.175, 0.14, -0.02);
        markTeam(podStripe);
        podsPivot.add(podStripe);

        // Front muzzle burst cluster at elevated +Z face (hidden unless active f2/f4)
        const mz = new THREE.Group();
        mz.position.set(px, 0.08, 0.44);
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 7), flashOuter);
        fCone.rotation.x = Math.PI / 2;
        fCone.position.set(0, 0, 0.08);
        const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), flashCore);
        mz.add(fCone, fCore);
        mz.visible = false;
        podsPivot.add(mz);
        muzzleGroups.push(mz);

        // Rear rocket backblast flame + smoke puff at low -Z face (hidden unless active f2/f4)
        const bb = new THREE.Group();
        bb.position.set(px, 0.08, -0.46);
        const bCone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 7), flashOuter);
        bCone.rotation.x = -Math.PI / 2;
        bCone.position.set(0, 0, -0.08);
        const bSmoke = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), smokeMat);
        bSmoke.position.set(0, 0.05, -0.20);
        bb.add(bCone, bSmoke);
        bb.visible = false;
        podsPivot.add(bb);
        backblastGroups.push(bb);
    }

    // Small warning beacon on rear revetment edge
    const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.28, 6), darkSteel);
    beaconPost.position.set(-0.62, 0.28, 0.80);
    body.add(beaconPost);
    const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), lampAmber);
    beaconBulb.position.set(-0.62, 0.44, 0.80);
    body.add(beaconBulb);

    // --- 4. Reload Rocket Rack Under Open Corrugated-Steel Shelter (East Flank) ---
    const shX = 0.54;
    const shZ = 0.46;
    const shW = 0.52;
    const shD = 0.94;

    for (const sx of [-0.22, 0.22]) {
        for (const sz of [-0.40, 0.40]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.54, 0.042), darkSteel);
            post.position.set(shX + sx, 0.36, shZ + sz);
            body.add(post);
        }
    }
    const shRoof = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.08, 0.05, shD + 0.08), roofSteel);
    shRoof.position.set(shX, 0.64, shZ);
    shRoof.rotation.z = -0.10;
    body.add(shRoof);

    // Hollow UN blue fascia strip along shelter roof edge
    const shTrim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.05, shD + 0.04), unBlue);
    shTrim.position.set(shX + shW * 0.5 + 0.03, 0.61, shZ);
    markTeam(shTrim);
    body.add(shTrim);

    // Timber pallet & 4 spare 114 mm finned rockets stacked ready for reload
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.72), sandbag);
    rack.position.set(shX, 0.16, shZ);
    body.add(rack);
    for (let i = 0; i < 4; i++) {
        const rx = shX - 0.11 + (i % 2) * 0.18;
        const ry = 0.26 + Math.floor(i / 2) * 0.095;
        const rocketBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.58, 8), olive);
        rocketBody.rotation.x = Math.PI / 2;
        rocketBody.position.set(rx, ry, shZ);
        body.add(rocketBody);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.09, 8), warheadYellow);
        nose.rotation.x = -Math.PI / 2;
        nose.position.set(rx, ry, shZ - 0.33);
        body.add(nose);
    }

    // --- 5. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 1.15, 2915);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.14, 0.42, -0.10, 0.34, false],
        [0.42, 0.46, 0.36, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2916);
    rubble.scale.set(0.84, 0.80, Math.min(0.84, (fullD - 0.12) / fullD));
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
                        const t = total > 0 ? f / total : 0;
                        const hideFx = mode !== "active" || (anim === "build" && t < 0.86);
                        for (let i = 0; i < 2; i++) {
                            const fireNow = !hideNow(hideFx) && ((f === 2 && i === 0) || (f === 4 && i === 1));
                            muzzleGroups[i].visible = fireNow;
                            backblastGroups[i].visible = fireNow;
                        }
                        if (mode === "unpowered") {
                            turret.rotation.y = BASE_YAW;
                            podsPivot.rotation.x = -0.22;
                            lampAmber.emissiveIntensity = 0.0;
                        } else if (mode === "active") {
                            turret.rotation.y = BASE_YAW + (f === 2 ? -0.12 : f === 4 ? 0.14 : 0.0);
                            podsPivot.rotation.x = -0.58;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.5 : 1.0;
                        } else if (mode === "idle") {
                            turret.rotation.y = BASE_YAW + Math.sin(t * Math.PI * 2) * 0.08;
                            podsPivot.rotation.x = -0.50;
                            lampAmber.emissiveIntensity = 1.55;
                        } else {
                            turret.rotation.y = BASE_YAW;
                            podsPivot.rotation.x = -0.45;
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

function hideNow(flag) {
    return Boolean(flag);
}
