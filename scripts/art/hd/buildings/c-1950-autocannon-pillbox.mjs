/**
 * Faction C 1950s GEC Autocannon Pillbox (GC-W10, sprite id `c-1950-autocannon-pillbox`, 1x1 tiles).
 * Period look (Swiss Gotthard fortress twin-20 mm pillboxes, 1947-1956):
 * low chamfered Alpine granite-and-ivory poured-concrete casemate (no earth
 * berm or sandbags), stepped square granite plinth, octagonal slate-ivory
 * armoured blockhouse with open-ended team-marked collar band, recessed dark
 * steel embrasure mounting twin long slim 20 mm Oerlikon autocannon barrels
 * with cooling jackets, side drum magazines and muzzle brakes, rooftop optical
 * periscope hood, rear flush steel hatch and whip aerial.
 * Distinct layout vs UNCC hexagonal sandbag pillbox and NALF netted gun pit.
 * Keeps firing without base power; alternating recoil + twin muzzle flashes in `active`.
 * No Cherenkovite cyan glow or bare copper at Tier 1.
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1121, seamCount: 3, rivetDensity: 0.24 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1122, seamCount: 2, rivetDensity: 0.16 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1123, seamCount: 3, rivetDensity: 0.18 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1124, seamCount: 2, rivetDensity: 0.22 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#30363C", { seed: 1125, roughness: 0.48, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#525B64", { seed: 1126, roughness: 0.38, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1127, roughness: 0.34, metalness: 0.78 });
    const lensMat = materials.createGlassMaterial("#6B93AB");

    const muzzleFlashA = materials.createEmissiveMaterial("#FFD86E", 2.4);
    const muzzleFlashB = materials.createEmissiveMaterial("#FF8822", 2.0);
    const emissiveMats = [muzzleFlashA, muzzleFlashB];
    const baseEmissiveIntensities = [0.0, 0.0];

    const root = new THREE.Group();

    // Clean alpine granite 1x1 mounting pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#787B7A",
        curbColor: "#3A3F42",
        seed: 1120
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Stepped Chamfered Alpine Granite Base Plinth ---
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.80), granite);
    plinth.position.set(0, 0.15, 0);
    body.add(plinth);

    const plinthChamfer = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.16, 8), granite);
    plinthChamfer.rotation.y = Math.PI / 8;
    plinthChamfer.position.set(0, 0.28, 0);
    body.add(plinthChamfer);

    // --- Low Chamfered Slate-Ivory Concrete Casemate Body ---
    const casemate = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.41, 0.30, 8), ivory);
    casemate.rotation.y = Math.PI / 8;
    casemate.position.set(0, 0.50, 0);
    body.add(casemate);

    const roofCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 8), slateRoof);
    roofCap.rotation.y = Math.PI / 8;
    roofCap.position.set(0, 0.68, 0);
    body.add(roofCap);

    // Open-ended team-marked collar band around upper casemate (added AFTER casemate!)
    const teamBand = new THREE.Mesh(new THREE.CylinderGeometry(0.372, 0.388, 0.085, 8, 1, true), ivoryHi);
    teamBand.rotation.y = Math.PI / 8;
    teamBand.position.set(0, 0.56, 0);
    markTeam(teamBand);
    body.add(teamBand);

    // Rooftop optical periscope hood, flush hatch & slim whip aerial
    const periHood = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), darkSteel);
    periHood.position.set(-0.08, 0.77, 0.08);
    body.add(periHood);
    const periLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.03), lensMat);
    periLens.position.set(-0.08, 0.77, 0.155);
    body.add(periLens);

    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.045, 10), granite);
    hatch.position.set(0.12, 0.74, -0.08);
    body.add(hatch);

    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 0.48, 6), darkSteel);
    aerial.position.set(0.24, 0.94, -0.18);
    body.add(aerial);

    // --- Recessed Steel Embrasure & Twin 20 mm Oerlikon Autocannons ---
    const embrasureGroup = new THREE.Group();
    embrasureGroup.position.set(0, 0.47, 0.33);
    body.add(embrasureGroup);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.08), darkSteel);
    embrasureGroup.add(shield);

    const gunGroups = [];
    const flashes = [];
    for (let i = 0; i < 2; i++) {
        const sx = i === 0 ? -0.09 : 0.09;
        const gGroup = new THREE.Group();
        gGroup.position.set(sx, 0.0, 0.0);
        embrasureGroup.add(gGroup);
        gunGroups.push(gGroup);

        // Side curved ammunition drum hint inside embrasure
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 10), brass);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(i === 0 ? -0.06 : 0.06, 0.06, 0.04);
        gGroup.add(drum);

        const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.16, 8), darkSteel);
        jacket.rotation.x = Math.PI / 2;
        jacket.position.set(0, 0, 0.10);
        gGroup.add(jacket);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8), gunSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0, 0.30);
        gGroup.add(barrel);

        const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.055, 8), darkSteel);
        brake.rotation.x = Math.PI / 2;
        brake.position.set(0, 0, 0.46);
        gGroup.add(brake);

        const flash = new THREE.Group();
        flash.position.set(sx, 0.0, 0.52);
        flash.visible = false;
        embrasureGroup.add(flash);
        flash.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), muzzleFlashA));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 6), muzzleFlashB);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, 0, 0.08);
        flash.add(cone);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.96, 1130);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 0.72, 0.0, 0.28, false],
        [0.14, 0.52, 0.28, 0.20, false],
        [-0.18, 0.44, -0.22, 0.22, true],
        [0.20, 0.20, 0.32, 0.20, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1131);
    rubble.scale.set(0.90, 0.88, Math.min(0.90, (fullD - 0.08) / fullD));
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
                    animateMotion(mode, f) {
                        if (mode === "active") {
                            const leftFiring = f % 2 === 0;
                            gunGroups[0].position.z = leftFiring ? -0.05 : 0.0;
                            gunGroups[1].position.z = leftFiring ? 0.0 : -0.05;
                            flashes[0].visible = leftFiring;
                            flashes[1].visible = !leftFiring;
                            muzzleFlashA.emissiveIntensity = 2.4;
                            muzzleFlashB.emissiveIntensity = 2.0;
                        } else {
                            gunGroups[0].position.z = 0.0;
                            gunGroups[1].position.z = 0.0;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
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
