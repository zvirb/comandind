/**
 * Faction A 1950s UNCC Pillbox (GA-W10, sprite id `a-1950-pillbox`, 1x1 tiles).
 * Period look (1947-1956 British/Commonwealth Type-24 concrete pillbox, story
 * panel 2.1): low hexagonal poured-concrete blockhouse with dark recessed
 * horizontal firing slits, twin protruding heavy machine-gun barrels, earth and
 * sandbags heaped against the outer base, and a team-marked roof ring & steel
 * entry hatch. Keeps firing without power (`unpowered` stays alert/ready).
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

    const concrete = materials.createArmorMaterial("#858882", { seed: 1021, seamCount: 3, rivetDensity: 0.16 });
    const concreteDark = materials.createArmorMaterial("#5D615C", { seed: 1022, seamCount: 2, rivetDensity: 0.14 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1023, seamCount: 2, rivetDensity: 0.35 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 1024, roughness: 0.50, metalness: 0.72 });
    const earth = materials.createArmorMaterial("#6D5C46", { seed: 1025, seamCount: 2, rivetDensity: 0.04 });
    const sandbag = materials.createArmorMaterial("#A39170", { seed: 1026, seamCount: 1, rivetDensity: 0.04 });

    const muzzleFlash = materials.createEmissiveMaterial("#FFD060", 2.0);
    const emissiveMats = [muzzleFlash];
    const baseEmissiveIntensities = [0.0];

    const root = new THREE.Group();

    // Compact 1x1 concrete/earth emplacement pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#63625C",
        curbColor: "#2C2E2B",
        seed: 1020
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Heaped Earth Berm & Sandbags Against Base ---
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), earth);
        mound.scale.set(1.2, 0.55, 1.0);
        mound.position.set(Math.sin(a) * 0.36, 0.14, Math.cos(a) * 0.40);
        body.add(mound);
    }
    for (const [bx, bz, ry] of [
        [-0.28, 0.44, 0.3],
        [0.28, 0.44, -0.3],
        [0.0, 0.50, 0.0],
        [-0.38, -0.22, 1.2],
        [0.38, -0.22, -1.2]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.13), sandbag);
        bag.position.set(bx, 0.15, bz);
        bag.rotation.y = ry;
        body.add(bag);
    }

    // --- Low Hexagonal Poured-Concrete Blockhouse ---
    const hexBase = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.43, 0.46, 6), concrete);
    hexBase.position.set(0, 0.34, 0);
    hexBase.rotation.y = Math.PI / 6;
    body.add(hexBase);

    // Dark recessed horizontal firing slits around outer faces
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.06), darkSteel);
        slit.position.set(Math.sin(a) * 0.35, 0.42, Math.cos(a) * 0.35);
        slit.rotation.y = a;
        body.add(slit);
    }

    // Heavy overhanging hexagonal roof slab + team-marked rim collar
    const roofSlab = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.10, 6), concreteDark);
    roofSlab.position.set(0, 0.60, 0);
    roofSlab.rotation.y = Math.PI / 6;
    body.add(roofSlab);

    const roofTeam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 6), bunkerHi);
    roofTeam.position.set(0, 0.66, 0);
    roofTeam.rotation.y = Math.PI / 6;
    markTeam(roofTeam);
    body.add(roofTeam);

    // Small raised circular steel roof vent / hatch
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 10), darkSteel);
    hatch.position.set(0, 0.72, -0.06);
    body.add(hatch);

    // --- Twin Protruding Heavy Machine Gun Barrels (south firing slit) ---
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 0.42, 0.34);
    body.add(gunPivot);

    const flashes = [];
    for (const gx of [-0.07, 0.07]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 8), darkSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(gx, 0, 0.12);
        gunPivot.add(barrel);

        const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), muzzleFlash);
        flash.position.set(gx, 0, 0.27);
        flash.visible = false;
        gunPivot.add(flash);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.76, 1030);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 0.70, 0.0, 0.26, false],
        [0.24, 0.42, 0.24, 0.20, false],
        [-0.22, 0.42, 0.24, 0.22, true],
        [0.0, 0.36, -0.26, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1031);
    rubble.scale.set(0.88, 0.85, Math.min(0.88, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            // Pillbox keeps firing without power (manual MGs)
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
                            gunPivot.rotation.y = Math.sin(phase) * 0.18;
                            gunPivot.position.z = 0.34 - (f % 2 === 0 ? 0.025 : 0);
                            flashes[0].visible = f % 2 === 0;
                            flashes[1].visible = f % 2 === 1;
                            muzzleFlash.emissiveIntensity = 2.6;
                        } else {
                            gunPivot.rotation.y = 0;
                            gunPivot.position.z = 0.34;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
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
