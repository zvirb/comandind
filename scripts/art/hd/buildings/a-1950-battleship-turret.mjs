/**
 * Faction A 1950s UNCC Battleship Turret (GA-W32, sprite id `a-1950-battleship-turret`, 3x3 tiles, headroom 1.6).
 * Real-world inspiration: Batteries Arizona and Pennsylvania on Oahu, using salvaged 14-inch triple turrets
 * from the sunken USS Arizona.
 * - Exact 3x3 poured-concrete compound pad with hollow 4-strip pale UN blue (`#6FB1E4`) `markTeam` curb trim.
 * - Massive half-sunk raw poured-concrete circular barbette drum banked in low earth collar, with a recessed
 *   heavy dark-steel blast door (dog-wheel handle + overhead bulkhead lamp) in the drum wall.
 * - East flank: narrow steel ammunition rail track, recessed magazine hatch, wooden shell cradle, and a riveted
 *   steel shell-hoist davit lifting a brass-banded 14-inch AP shell.
 * - Wide faceted riveted warship turret showing weathered battleship blue-grey (`#5E6A73`) patches peeking
 *   under olive-drab (`#5F664B`) overpaint, rear armoured rangefinder ears, roof periscope hoods, targeted
 *   hollow UN blue brow/waist trim, and three very long grey (`#6C737A`) 14-inch naval barrels in canvas bloomers.
 * - Active firing (`f === 2` outer pair, `f === 4` center gun, guarded during `build`): staggered recoil,
 *   heavy naval muzzle bursts, and billowing propellant smoke puffs (`f === 3`, `f === 5`).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7F827A", { seed: 3201, seamCount: 3, rivetDensity: 0.12, wear: 0.46 });
    const concreteDark = materials.createArmorMaterial("#555852", { seed: 3202, seamCount: 2, rivetDensity: 0.12, wear: 0.54 });
    const earth = materials.createArmorMaterial("#796D54", { seed: 3203, seamCount: 1, rivetDensity: 0.0, wear: 0.58 });
    const olive = materials.createArmorMaterial("#5F664B", { seed: 3204, seamCount: 3, rivetDensity: 0.52, wear: 0.48 });
    const oliveDark = materials.createArmorMaterial("#424735", { seed: 3205, seamCount: 2, rivetDensity: 0.42, wear: 0.54 });
    const shipGrey = materials.createArmorMaterial("#5E6A73", { seed: 3206, seamCount: 2, rivetDensity: 0.44, wear: 0.56 });
    const barrelGrey = materials.createMetalMaterial("#6C737A", { seed: 3207, roughness: 0.42, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282D32", { seed: 3208, roughness: 0.52, metalness: 0.74 });
    const bloomerMat = materials.createArmorMaterial("#7E775F", { seed: 3209, seamCount: 1, rivetDensity: 0.0, wear: 0.52 });
    const brass = materials.createMetalMaterial("#C2A04E", { seed: 3210, roughness: 0.30, metalness: 0.84 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 3211, seamCount: 1, rivetDensity: 0.06, wear: 0.22 });
    const wood = materials.createArmorMaterial("#795C3C", { seed: 3212, seamCount: 2, rivetDensity: 0.0, wear: 0.50 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#587C94", roughness: 0.18, metalness: 0.42 });

    const lampWarm = materials.createEmissiveMaterial("#FFD06A", 1.45);
    const flashCore = materials.createEmissiveMaterial("#FFF6C8", 3.8);
    const flashOuter = materials.createEmissiveMaterial("#FF8022", 2.9);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#A4A098",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.66
    });

    const emissiveMats = [lampWarm];
    const baseEmissiveIntensities = [1.45];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Ground Plate (3x3) & Hollow 4-Strip UN Blue `markTeam` Curb Border ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6D65",
        curbColor: "#30332E",
        seed: 3200
    });
    plate.scale.set(0.94, 1.0, 0.94);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const rimW = 2.64;
    const rimD = 3.74;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.045, 0.066), unBlue);
        curbNS.position.set(0, 0.136, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.045, rimD - 0.06), unBlue);
        curbEW.position.set(side * (rimW * 0.5), 0.136, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Half-Sunk Circular Raw-Concrete Barbette Drum & Earth Collar ---
    const ringX = -0.22;
    const ringZ = -0.52;

    // Sloped earth embankment hugging the back/west sides so the drum reads as half sunk
    const earthRing = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.24, 0.22, 16), earth);
    earthRing.position.set(ringX, 0.18, ringZ);
    body.add(earthRing);

    // Main raw poured-concrete barbette drum
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.04, 0.44, 24), concrete);
    drum.position.set(ringX, 0.34, ringZ);
    body.add(drum);

    // Concrete bevel lip + dark-steel turret roller raceway
    const drumLip = new THREE.Mesh(new THREE.CylinderGeometry(0.90, 0.98, 0.09, 24), concreteDark);
    drumLip.position.set(ringX, 0.58, ringZ);
    body.add(drumLip);

    const raceway = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.07, 24), darkSteel);
    raceway.position.set(ringX, 0.64, ringZ);
    body.add(raceway);

    // Recessed heavy dark-steel blast door on south-west face of drum
    const doorGroup = new THREE.Group();
    doorGroup.position.set(ringX - 0.46, 0.30, ringZ + 0.88);
    doorGroup.rotation.y = -0.46;
    body.add(doorGroup);

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.10), concreteDark);
    doorGroup.add(doorFrame);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.30, 0.05), darkSteel);
    doorLeaf.position.set(0, -0.02, 0.045);
    doorGroup.add(doorLeaf);
    const dogWheel = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 6, 12), brass);
    dogWheel.position.set(0.05, -0.02, 0.082);
    doorGroup.add(dogWheel);
    const doorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), lampWarm);
    doorLamp.position.set(0, 0.21, 0.08);
    doorGroup.add(doorLamp);
    const doorStep = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.24), concreteDark);
    doorStep.position.set(0, -0.17, 0.14);
    doorGroup.add(doorStep);

    // --- 3. External Steel Shell-Hoist Davit, Rail Track & 14-Inch AP Shells (East Flank) ---
    // Low concrete magazine hatch bunker
    const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.30, 0.68), concreteDark);
    magBox.position.set(0.92, 0.25, -0.96);
    body.add(magBox);
    const magDoor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.04), darkSteel);
    magDoor.position.set(0.92, 0.22, -0.61);
    body.add(magDoor);

    // Narrow twin steel shell-trolley rails running beside barbette
    for (const side of [-0.10, 0.10]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.03, 1.38), darkSteel);
        rail.position.set(0.94 + side, 0.14, 0.06);
        body.add(rail);
    }

    // Timber cradle with 3 spare massive brass-banded 14-inch AP shells
    const cradleBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.62), wood);
    cradleBase.position.set(0.94, 0.16, 0.98);
    body.add(cradleBase);
    for (let s = 0; s < 3; s++) {
        const sx = 0.80 + s * 0.14;
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.40, 10), shipGrey);
        sh.rotation.x = Math.PI * 0.5;
        sh.position.set(sx, 0.24, 0.98);
        body.add(sh);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.15, 10), darkSteel);
        nose.rotation.x = -Math.PI * 0.5;
        nose.position.set(sx, 0.24, 0.705);
        body.add(nose);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.051, 0.04, 10), brass);
        band.rotation.x = Math.PI * 0.5;
        band.position.set(sx, 0.24, 1.09);
        body.add(band);
    }

    // Riveted steel shell-hoist davit lifting a shell beside the barbette
    const davit = new THREE.Group();
    davit.position.set(0.76, 0.12, -0.02);
    body.add(davit);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.98, 8), darkSteel);
    mast.position.set(0, 0.49, 0);
    davit.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.06), olive);
    jib.position.set(0.24, 0.94, 0.08);
    jib.rotation.y = -0.32;
    davit.add(jib);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.04), darkSteel);
    brace.position.set(0.18, 0.78, 0.06);
    brace.rotation.z = 0.65;
    brace.rotation.y = -0.32;
    davit.add(brace);
    const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.42, 6), darkSteel);
    hoistCable.position.set(0.44, 0.73, 0.14);
    davit.add(hoistCable);
    const slungShell = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.36, 10), shipGrey);
    slungShell.position.set(0.44, 0.42, 0.14);
    davit.add(slungShell);
    const slungBand = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.038, 10), brass);
    slungBand.position.set(0.44, 0.33, 0.14);
    davit.add(slungBand);
    const slungTip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.13, 10), darkSteel);
    slungTip.position.set(0.44, 0.665, 0.14);
    davit.add(slungTip);

    // --- 4. Wide Faceted Riveted USS Arizona 14-Inch Triple Turret ---
    const turret = new THREE.Group();
    turret.position.set(ringX, 0.66, ringZ);
    const BASE_YAW = 0.38;
    turret.rotation.y = BASE_YAW;
    body.add(turret);

    // Main armoured gunhouse body (broad sloped warship profile)
    const gunhouse = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.38, 1.18), olive);
    gunhouse.position.set(0, 0.21, -0.06);
    turret.add(gunhouse);

    // Sloped armoured faceplate
    const facePlate = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.38, 0.26), olive);
    facePlate.position.set(0, 0.20, 0.56);
    facePlate.rotation.x = -0.34;
    turret.add(facePlate);

    // Overhanging armoured rear bustle counterweight
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.44), oliveDark);
    bustle.position.set(0, 0.21, -0.78);
    turret.add(bustle);

    // Old ship's battleship blue-grey paint peeking through under olive-drab overpaint!
    const patchL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.72), shipGrey);
    patchL.position.set(-0.575, 0.14, -0.10);
    turret.add(patchL);
    const patchR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.56), shipGrey);
    patchR.position.set(0.575, 0.16, 0.12);
    turret.add(patchR);
    const patchRear = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.04), shipGrey);
    patchRear.position.set(-0.08, 0.15, -0.995);
    turret.add(patchRear);
    const patchFace = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.05), shipGrey);
    patchFace.position.set(-0.32, 0.10, 0.67);
    patchFace.rotation.x = -0.34;
    turret.add(patchFace);

    // Riveted armoured turret roof slab (dark olive, NOT team filled)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.07, 1.38), oliveDark);
    roof.position.set(0, 0.42, -0.16);
    turret.add(roof);

    // Targeted hollow UN blue `markTeam` trim strips along roof brow & side waist
    const browTrim = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.08), unBlue);
    browTrim.position.set(0, 0.40, 0.52);
    markTeam(browTrim);
    turret.add(browTrim);
    for (const side of [-1, 1]) {
        const waist = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.055, 0.94), unBlue);
        waist.position.set(side * 0.586, 0.34, -0.06);
        markTeam(waist);
        turret.add(waist);
    }

    // Armoured side rangefinder ears on rear turret cheeks
    for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), shipGrey);
        ear.position.set(side * 0.66, 0.28, -0.46);
        turret.add(ear);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.04), opticalGlass);
        cap.position.set(side * 0.69, 0.28, -0.34);
        turret.add(cap);
    }

    // Roof periscope sighting hoods & rear access hatches
    for (const px of [-0.34, 0.0, 0.34]) {
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.22), shipGrey);
        hood.position.set(px, 0.50, -0.18);
        turret.add(hood);
    }
    const ventCap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.07, 10), darkSteel);
    ventCap.position.set(0.26, 0.49, -0.66);
    turret.add(ventCap);

    // Three Very Long Heavy Grey 14-Inch Naval Barrels in Canvas Bloomers
    const gunElev = new THREE.Group();
    gunElev.position.set(0, 0.20, 0.46);
    gunElev.rotation.x = -0.14;
    turret.add(gunElev);

    const recoilingBarrels = [];
    const flashGroups = [];
    const smokePuffs = [];
    const gunXs = [-0.30, 0.0, 0.30];

    for (let i = 0; i < 3; i++) {
        const gx = gunXs[i];

        // Ribbed canvas/khaki blast bloomer bag sealing each gun port
        const bloomer = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.112, 0.24, 12), bloomerMat);
        bloomer.rotation.x = Math.PI * 0.5;
        bloomer.position.set(gx, 0, 0.10);
        gunElev.add(bloomer);

        const bGroup = new THREE.Group();
        gunElev.add(bGroup);
        recoilingBarrels.push(bGroup);

        // Stepped heavy 14-inch naval barrel (length ~1.46 from face to muzzle)
        const rearChase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.46, 12), barrelGrey);
        rearChase.rotation.x = Math.PI * 0.5;
        rearChase.position.set(gx, 0, 0.42);
        bGroup.add(rearChase);

        const midTube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.58, 12), barrelGrey);
        midTube.rotation.x = Math.PI * 0.5;
        midTube.position.set(gx, 0, 0.94);
        bGroup.add(midTube);

        const foreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.44, 12), barrelGrey);
        foreTube.rotation.x = Math.PI * 0.5;
        foreTube.position.set(gx, 0, 1.44);
        bGroup.add(foreTube);

        const muzzleSwell = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.09, 12), darkSteel);
        muzzleSwell.rotation.x = Math.PI * 0.5;
        muzzleSwell.position.set(gx, 0, 1.66);
        bGroup.add(muzzleSwell);

        // Heavy naval muzzle blast + lingering propellant smoke puff (active only)
        const mz = new THREE.Group();
        mz.position.set(gx, 0, 1.76);
        const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6), flashCore);
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.34, 8), flashOuter);
        fCone.rotation.x = Math.PI * 0.5;
        fCone.position.set(0, 0, 0.14);
        mz.add(fCore, fCone);
        mz.visible = false;
        bGroup.add(mz);
        flashGroups.push(mz);

        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), smokeMat);
        puff.position.set(gx, 0.06, 1.80);
        puff.visible = false;
        bGroup.add(puff);
        smokePuffs.push(puff);
    }

    // --- 5. Build Scaffold, Damage Scorches & Rubble (3x3 footprint) ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 1.40, 3220);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.92, 0.42, -0.96, 0.28, false],
        [-0.36, 1.12, -0.62, 0.30, false],
        [0.14, 1.13, -0.78, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3221);
    rubble.scale.set(0.88, 0.80, Math.min(0.86, (fullD - 0.14) / fullD));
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
                        const phase = t * Math.PI * 2;
                        const hideFx = mode !== "active" || (anim === "build" && t < 0.86);

                        if (mode === "unpowered") {
                            turret.rotation.y = BASE_YAW;
                            gunElev.rotation.x = -0.05;
                            lampWarm.emissiveIntensity = 0.0;
                            for (let i = 0; i < 3; i++) {
                                recoilingBarrels[i].position.z = 0;
                                flashGroups[i].visible = false;
                                smokePuffs[i].visible = false;
                            }
                        } else if (mode === "active") {
                            turret.rotation.y = BASE_YAW + Math.sin(phase) * 0.12;
                            gunElev.rotation.x = -0.18;
                            lampWarm.emissiveIntensity = 1.65;
                            for (let i = 0; i < 3; i++) {
                                const fireOuter = f === 2 && (i === 0 || i === 2);
                                const fireCenter = f === 4 && i === 1;
                                const fireNow = !hideFx && (fireOuter || fireCenter);
                                const smokeNow = !hideFx && ((f === 3 && (i === 0 || i === 2)) || (f === 5 && i === 1));
                                recoilingBarrels[i].position.z = fireNow ? -0.16 : smokeNow ? -0.08 : 0;
                                flashGroups[i].visible = fireNow;
                                smokePuffs[i].visible = smokeNow;
                            }
                        } else {
                            turret.rotation.y = BASE_YAW;
                            gunElev.rotation.x = -0.14;
                            for (let i = 0; i < 3; i++) {
                                recoilingBarrels[i].position.z = 0;
                                flashGroups[i].visible = false;
                                smokePuffs[i].visible = false;
                            }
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
