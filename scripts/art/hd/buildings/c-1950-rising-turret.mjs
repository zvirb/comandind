/**
 * Faction C 1950s GEC Rising Turret (GC-W31, sprite id `c-1950-rising-turret`, 2x2 tiles, headroom 0.8).
 * Period look (Maginot Line retracting *tourelle à éclipse* turrets, back in service from 1951):
 * - Exact 2x2 Gotthard granite / pale alpine concrete pad (`#7D8182` / `#CFC9B8`) with hollow 4-strip
 *   `#EDE9DD` `markTeam` perimeter curb trim.
 * - Offset flush pale-concrete collar ring (`#DED8C8`) with machined dark-steel seal ring (`#32383E`).
 * - Beside the collar (SE/NE): small armoured hinged stair hatch with brass latch and indicator lamp,
 *   plus a compact mushroom air vent (`#4D565E` / `#C8D2D8`).
 * - Smooth cast-steel retracting dome (`#4D565E` / `#646E76`) with machined stainless rim (`#C8D2D8`),
 *   tiny periscope hood, and hollow `#EDE9DD` `markTeam` arc band.
 * - Down/flush in `idle`, `unpowered`, `damaged`, `critical`, and `build` (`drumGroup.visible = false`
 *   so nothing pokes below `y = 0`).
 * - Rises in `active` (`f0` half-risen, `f1..f4` full raised with apex <= 0.67 < 0.80, `f5` sinking
 *   back), yawed `-1.24 rad` (WSW 3/4 side profile clear of hatch & vent) revealing a cylindrical
 *   machined-steel drum and two short slim 75 mm barrels firing two exact shots (`f2`, `f4`) with
 *   recoil, compact flashes, and smoke wisps (`f3`, `f5`).
 * - No bare copper coils, no arcs, no Cherenkovite glow.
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
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 3101, seamCount: 2, rivetDensity: 0.14, wear: 0.30 });
    const ivoryTrim = materials.createArmorMaterial("#EDE9DD", { seed: 3102, seamCount: 1, rivetDensity: 0.08, wear: 0.22 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 3103, seamCount: 3, rivetDensity: 0.16, wear: 0.42 });
    const domeSteel = materials.createArmorMaterial("#535C64", { seed: 3104, seamCount: 1, rivetDensity: 0.10, wear: 0.34 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 3105, seamCount: 2, rivetDensity: 0.20, wear: 0.38 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 3106, roughness: 0.48, metalness: 0.76 });
    const gunSteel = materials.createMetalMaterial("#5E6872", { seed: 3107, roughness: 0.36, metalness: 0.80 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3108, roughness: 0.28, metalness: 0.86 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3109, roughness: 0.34, metalness: 0.80 });
    const pitMat = new THREE.MeshStandardMaterial({ color: "#15191E", roughness: 0.96, metalness: 0.08 });

    const lampWarm = materials.createEmissiveMaterial("#FFD06A", 1.45);
    const flashCore = materials.createEmissiveMaterial("#FFF6CC", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF8A28", 2.7);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#B4B0A8",
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: 0.62
    });

    const emissiveMats = [lampWarm];
    const baseEmissiveIntensities = [1.45];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Ground Plate (2x2) & Hollow 4-Strip `#EDE9DD` `markTeam` Curb Border ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#CFC9B8",
        curbColor: "#3A4046",
        seed: 3100
    });
    plate.scale.set(0.95, 1.0, 0.95);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const rimW = 1.76;
    const rimD = fullD * 0.885;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.055, 0.04, 0.056), ivoryTrim);
        curbNS.position.set(0, 0.132, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.04, rimD - 0.055), ivoryTrim);
        curbEW.position.set(side * (rimW * 0.5), 0.132, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Flush Pale-Concrete Collar Ring ---
    const turX = 0.04;
    const turZ = -0.10;

    const collarOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.075, 28), ivory);
    collarOuter.position.set(turX, 0.145, turZ);
    body.add(collarOuter);

    const pitFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.555, 0.555, 0.02, 24), pitMat);
    pitFloor.position.set(turX, 0.125, turZ);
    body.add(pitFloor);

    const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.036, 8, 28), darkSteel);
    sealRing.rotation.x = Math.PI / 2;
    sealRing.position.set(turX, 0.18, turZ);
    body.add(sealRing);

    // Recessed concrete apron bolt studs around collar rim
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 6), stainless);
        bolt.position.set(turX + Math.cos(ang) * 0.64, 0.186, turZ + Math.sin(ang) * 0.64);
        body.add(bolt);
    }

    // --- 3. Small Armoured Stair Hatch (SE), Mushroom Air Vent (NE) & Drain Grate (SW) ---
    // SE stair hatch
    const hatchCoam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.50), granite);
    hatchCoam.position.set(0.54, 0.175, 0.80);
    body.add(hatchCoam);
    const hatchDoor = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.045, 0.42), slateRoof);
    hatchDoor.position.set(0.54, 0.26, 0.80);
    hatchDoor.rotation.x = -0.10;
    body.add(hatchDoor);
    const hatchLatch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.04), brass);
    hatchLatch.position.set(0.54, 0.29, 0.94);
    body.add(hatchLatch);
    const hatchLampBase = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), darkSteel);
    hatchLampBase.position.set(0.54, 0.27, 0.57);
    body.add(hatchLampBase);
    const hatchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), lampWarm);
    hatchLamp.position.set(0.54, 0.27, 0.535);
    body.add(hatchLamp);

    // NE armoured mushroom air vent
    const ventCurb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.32), granite);
    ventCurb.position.set(0.58, 0.155, -0.82);
    body.add(ventCurb);
    const ventStem = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.115, 0.19, 12), darkSteel);
    ventStem.position.set(0.58, 0.28, -0.82);
    body.add(ventStem);
    const ventCap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, 0.07, 14), stainless);
    ventCap.position.set(0.58, 0.385, -0.82);
    body.add(ventCap);
    const ventCrown = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), slateRoof);
    ventCrown.scale.set(1.0, 0.36, 1.0);
    ventCrown.position.set(0.58, 0.415, -0.82);
    body.add(ventCrown);

    // SW service grate & brass datum plaque
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.025, 0.26), darkSteel);
    grate.position.set(-0.56, 0.13, 0.88);
    body.add(grate);
    for (let i = -2; i <= 2; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.22), stainless);
        bar.position.set(-0.56 + i * 0.06, 0.132, 0.88);
        body.add(bar);
    }
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.09), brass);
    plaque.position.set(-0.56, 0.13, -0.92);
    body.add(plaque);

    // --- 4. Retracting Maginot Dome & Cylindrical Twin-75mm Drum ---
    const eclipseGroup = new THREE.Group();
    eclipseGroup.position.set(turX, 0, turZ);
    eclipseGroup.rotation.y = -1.24; // WSW 3/4 side silhouette clear of hatch & vent
    body.add(eclipseGroup);

    // Smooth low-profile cast-steel dome cap (flush apex <= 0.29 down, <= 0.65 raised!)
    const domeCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.535, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45),
        domeSteel
    );
    domeCap.scale.set(1.0, 0.38, 1.0);
    domeCap.position.set(0, 0.085, 0);
    eclipseGroup.add(domeCap);

    const domeRim = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.024, 8, 28), stainless);
    domeRim.rotation.x = Math.PI / 2;
    domeRim.position.set(0, 0.145, 0);
    eclipseGroup.add(domeRim);

    // Hollow open-ended team band hugging dome edge
    const domeTeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.505, 0.525, 0.038, 24, 1, true),
        ivoryTrim
    );
    domeTeam.position.set(0, 0.165, 0);
    markTeam(domeTeam);
    eclipseGroup.add(domeTeam);

    // Compact observation periscope hood on dome crown
    const periHood = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.10), darkSteel);
    periHood.position.set(0, 0.275, -0.06);
    eclipseGroup.add(periHood);

    // Cylindrical steel drum (hidden when retracted so nothing pokes below y=0!)
    const drumGroup = new THREE.Group();
    drumGroup.visible = false;
    eclipseGroup.add(drumGroup);

    const drumCore = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.36, 22), darkSteel);
    drumCore.position.set(0, -0.03, 0);
    drumGroup.add(drumCore);

    const drumTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.498, 0.498, 0.045, 22, 1, true), stainless);
    drumTrim.position.set(0, -0.10, 0);
    drumGroup.add(drumTrim);

    // Recessed twin gun embrasure shield plate facing local +Z
    const embrasure = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.12), slateRoof);
    embrasure.position.set(0, 0.02, 0.45);
    drumGroup.add(embrasure);

    function makeBarrel() {
        const g = new THREE.Group();
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.14, 10), darkSteel);
        sleeve.rotation.x = Math.PI / 2;
        sleeve.position.set(0, 0, 0.06);
        g.add(sleeve);

        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.44, 10), gunSteel);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(0, 0, 0.32);
        g.add(tube);

        const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 10), stainless);
        muzzle.rotation.x = Math.PI / 2;
        muzzle.position.set(0, 0, 0.54);
        g.add(muzzle);

        const flash = new THREE.Group();
        flash.position.set(0, 0, 0.60);
        flash.visible = false;
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), flashCore);
        flash.add(core);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.28, 8), flashOuter);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, 0, 0.12);
        flash.add(cone);
        g.add(flash);

        return { group: g, flash };
    }

    const leftGun = makeBarrel();
    leftGun.group.position.set(-0.125, 0.02, 0.44);
    drumGroup.add(leftGun.group);

    const rightGun = makeBarrel();
    rightGun.group.position.set(0.125, 0.02, 0.44);
    drumGroup.add(rightGun.group);

    const smokeGroup = new THREE.Group();
    smokeGroup.visible = false;
    smokeGroup.position.set(0, 0.06, 0.92);
    drumGroup.add(smokeGroup);
    const puffA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), smokeMat);
    puffA.position.set(-0.12, 0.05, 0.04);
    smokeGroup.add(puffA);
    const puffB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), smokeMat);
    puffB.position.set(0.10, 0.12, 0.12);
    smokeGroup.add(puffB);

    // --- 5. Scaffold (height <= 0.66 inside 0.8 headroom), Scorches & Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.56, 3112);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.58, 0.14, 0.56, 0.24, false],
        [0.42, 0.14, 0.10, 0.22, false],
        [0.18, 0.14, -0.78, 0.26, true],
        [-0.36, 0.14, -0.72, 0.20, true],
        [0.52, 0.25, 0.72, 0.18, true]
    ]);
    root.add(lightScorch);
    root.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3119);
    root.add(rubble);

    function applyPose(anim, frameIdx, totalFrames) {
        // Always reset retracting pose before applyStandardBuildingState (build frames skip animateMotion)
        eclipseGroup.position.y = 0;
        drumGroup.visible = false;
        leftGun.group.position.set(-0.125, 0.02, 0.44);
        rightGun.group.position.set(0.125, 0.02, 0.44);
        leftGun.flash.visible = false;
        rightGun.flash.visible = false;
        smokeGroup.visible = false;
        smokeGroup.scale.set(1, 1, 1);

        applyStandardBuildingState({
            body,
            scaffold,
            rubble,
            lightScorch,
            heavyScorch,
            emissiveMats,
            baseEmissiveIntensities,
            animateMotion(mode, f) {
                if (mode === "active") {
                    drumGroup.visible = true;
                    if (f === 0) {
                        eclipseGroup.position.y = 0.19;
                    } else if (f >= 1 && f <= 4) {
                        eclipseGroup.position.y = 0.36;
                        if (f === 2) {
                            leftGun.group.position.z = 0.34;
                            leftGun.flash.visible = true;
                        } else if (f === 3) {
                            smokeGroup.visible = true;
                        } else if (f === 4) {
                            rightGun.group.position.z = 0.34;
                            rightGun.flash.visible = true;
                        }
                    } else if (f === 5) {
                        eclipseGroup.position.y = 0.16;
                        smokeGroup.visible = true;
                        smokeGroup.scale.set(0.75, 0.75, 0.75);
                    }
                }
            }
        }, anim, frameIdx, totalFrames);
    }

    return { root, applyPose };
}
