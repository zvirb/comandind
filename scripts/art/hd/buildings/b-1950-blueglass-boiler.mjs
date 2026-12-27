/**
 * Faction B 1950s NALF Blueglass Boiler (GB-W03, sprite id `b-1950-blueglass-boiler`, 2x2 tiles).
 * Real-world inspiration: stationary steam engines / salvaged locomotive boilers, story panel 4.4.
 * Home-made desert generator burning coal doped with raw Cherenkovite crystal.
 * - 2x2 dusty packed-earth desert yard (distinct from UNCC concrete Calder Hall station).
 * - Riveted horizontal dark-iron locomotive boiler resting on weathered red-brick support
 *   piers with stubby smokebox chimney (apex <= 1.30 inside `headroomTiles: 1.4`), brass
 *   steam dome & dial gauge, and slatted firebox door glowing Cherenkovite blue (`#0E94F5`,
 *   GT09 — NEVER green; off in `unpowered`).
 * - Open belt-driven cast-iron dynamo & spinning spoked flywheel on the east side linked
 *   by a taut leather drive belt (rotates in `idle`/`active`).
 * - Sloped patched corrugated-tin lean-to roof on rough timber posts with team-marked band.
 * - South-west coal-and-crystal fuel heap with leaning shovel & south-east wooden water barrel.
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
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const brick = materials.createArmorMaterial("#8C4B38", { seed: 2551, seamCount: 4, rivetDensity: 0.08 });
    const ironDark = materials.createMetalMaterial("#34393E", { seed: 2552, roughness: 0.56, metalness: 0.72 });
    const ironMid = materials.createMetalMaterial("#4E555B", { seed: 2553, roughness: 0.48, metalness: 0.74 });
    const tinRoof = materials.createArmorMaterial("#8A8B82", { seed: 2554, seamCount: 5, rivetDensity: 0.22 });
    const tinPatch = materials.createArmorMaterial("#6D6658", { seed: 2555, seamCount: 2, rivetDensity: 0.18 });
    const timber = materials.createArmorMaterial("#6E5136", { seed: 2556, seamCount: 2, rivetDensity: 0.05 });
    const leather = materials.createArmorMaterial("#3C2D22", { seed: 2557, seamCount: 1, rivetDensity: 0.0 });
    const brass = materials.createMetalMaterial("#C2A052", { seed: 2558, roughness: 0.34, metalness: 0.80 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2559, seamCount: 1, rivetDensity: 0.1 });
    const coalMat = materials.createArmorMaterial("#222426", { seed: 2560, seamCount: 0, rivetDensity: 0.0 });
    const ivoryDial = materials.createArmorMaterial("#DDD8C8", { seed: 2561, seamCount: 0, rivetDensity: 0.0 });

    // Cherenkovite blue fire glow — GT09, NEVER green!
    const fireBlue = materials.createEmissiveMaterial("#0E94F5", 2.0);
    const fireCore = materials.createEmissiveMaterial("#8ED8FF", 2.4);
    const lanternAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const emissiveMats = [fireBlue, fireCore, lanternAmber];
    const baseEmissiveIntensities = [2.0, 2.4, 1.35];

    const root = new THREE.Group();

    // Dusty packed-earth desert compound (exact 2x2 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#9A845E",
        curbColor: "#4F4230",
        seed: 2550
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Rough Timber Lean-To Posts & Sloped Corrugated-Tin Roof (north bay, reveals boiler from above!) ---
    for (const [px, pz, ph] of [
        [-0.84, -0.78, 1.18],
        [0.84, -0.78, 1.18],
        [-0.84, -0.02, 1.00],
        [0.84, -0.02, 1.00]
    ]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, ph, 0.08), timber);
        post.position.set(px, ph * 0.5 + 0.08, pz);
        body.add(post);
    }

    // Sloped corrugated-tin roof tucked over rear bay so riveted boiler & firebox shine out
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 1.17, -0.40);
    roofGroup.rotation.x = 0.16;
    body.add(roofGroup);

    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.055, 0.86), tinRoof);
    roofGroup.add(mainRoof);

    // Home-made patched overlapping tin panel & bold team-marked painted band
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.062, 0.36), tinPatch);
    patch.position.set(-0.46, 0.015, 0.16);
    roofGroup.add(patch);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.068, 0.88), teamRed);
    roofStripe.position.set(0.32, 0.012, 0);
    markTeam(roofStripe);
    roofGroup.add(roofStripe);

    // Low warm work lantern hanging at front eave
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lanternAmber);
    lantern.position.set(0.76, 1.02, 0.04);
    body.add(lantern);

    // --- Old Riveted Locomotive Boiler on Weathered Red-Brick Feet ---
    const boilX = -0.32;
    const boilZ = 0.02;

    // Two weathered red-brick support piers (feet)
    for (const fx of [-0.66, -0.02]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.56), brick);
        foot.position.set(fx, 0.30, boilZ);
        body.add(foot);
    }

    // Horizontal cylindrical riveted dark-iron boiler drum
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.04, 14), ironDark);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(boilX, 0.66, boilZ);
    body.add(barrel);

    // Riveted brass boiler tension straps
    for (const sx of [-0.62, -0.28, 0.02]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.022, 6, 14), brass);
        strap.rotation.y = Math.PI / 2;
        strap.position.set(sx, 0.66, boilZ);
        body.add(strap);
    }

    // Rectangular brick-and-iron firebox box on east end with glowing blue slatted door!
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.54), brick);
    firebox.position.set(0.16, 0.54, boilZ);
    body.add(firebox);

    // Slatted iron fire door facing south (+Z) glowing Cherenkovite blue behind bars
    const glowPlane = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.05), fireBlue);
    glowPlane.position.set(0.16, 0.50, boilZ + 0.265);
    body.add(glowPlane);
    const glowCore = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), fireCore);
    glowCore.position.set(0.16, 0.48, boilZ + 0.268);
    body.add(glowCore);
    for (const bx of [0.08, 0.16, 0.24]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.08), ironDark);
        bar.position.set(bx, 0.50, boilZ + 0.27);
        body.add(bar);
    }

    // Brass steam dome & pressure gauge dial atop boiler
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.20, 10), brass);
    dome.position.set(-0.24, 0.96, boilZ);
    body.add(dome);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), ivoryDial);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(-0.02, 0.88, boilZ + 0.24);
    body.add(gauge);

    // Stubby riveted smokebox chimney on west end (apex y ≈ 1.30, inside headroom 1.4!)
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.46, 10), ironMid);
    chimney.position.set(-0.74, 1.07, boilZ);
    body.add(chimney);
    const chimLip = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.095, 0.07, 10), ironDark);
    chimLip.position.set(-0.74, 1.29, boilZ);
    body.add(chimLip);

    // --- Open Belt-Driven Dynamo & Spinning Spoked Flywheel (East side) ---
    const dynX = 0.58;
    const dynZ = 0.06;
    const dynPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.62), brick);
    dynPlinth.position.set(dynX, 0.16, dynZ);
    body.add(dynPlinth);

    const dynamo = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 12), ironMid);
    dynamo.rotation.z = Math.PI / 2;
    dynamo.position.set(dynX, 0.42, dynZ);
    body.add(dynamo);

    const dynCoilRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 6, 12), brass);
    dynCoilRing.rotation.y = Math.PI / 2;
    dynCoilRing.position.set(dynX + 0.06, 0.42, dynZ);
    body.add(dynCoilRing);

    // Spinning spoked cast-iron flywheel
    const flywheelPivot = new THREE.Group();
    flywheelPivot.position.set(dynX - 0.14, 0.44, dynZ + 0.24);
    body.add(flywheelPivot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 16), ironDark);
    flywheelPivot.add(rim);
    for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.038, 0.038), ironMid);
        spoke.rotation.z = (i * Math.PI) / 4;
        flywheelPivot.add(spoke);
    }

    // Taut leather drive belt linking boiler shaft to dynamo flywheel
    for (const by of [0.58, 0.32]) {
        const beltRun = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.028, 0.06), leather);
        beltRun.position.set(0.32, by, dynZ + 0.24);
        beltRun.rotation.z = -0.14;
        body.add(beltRun);
    }

    // --- South-West Coal + Cherenkovite Heap & Leaning Shovel ---
    const heapX = -0.52;
    const heapZ = 0.66;
    const heap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), coalMat);
    heap.scale.set(1.25, 0.56, 0.92);
    heap.position.set(heapX, 0.18, heapZ);
    body.add(heap);
    for (const [cx, cy, cz, cs] of [
        [heapX - 0.12, 0.30, heapZ + 0.04, 0.075],
        [heapX + 0.10, 0.28, heapZ - 0.06, 0.08],
        [heapX + 0.02, 0.32, heapZ + 0.08, 0.065]
    ]) {
        const chunk = new THREE.Mesh(new THREE.OctahedronGeometry(cs, 0), fireBlue);
        chunk.position.set(cx, cy, cz);
        body.add(chunk);
    }
    // Leaning shovel handle & blade
    const shHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.56, 6), timber);
    shHandle.rotation.z = -0.52;
    shHandle.position.set(heapX + 0.28, 0.30, heapZ + 0.16);
    body.add(shHandle);
    const shBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.03), ironMid);
    shBlade.position.set(heapX + 0.14, 0.14, heapZ + 0.16);
    body.add(shBlade);

    // South-east wooden water barrel
    const barrelWood = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.38, 10), timber);
    barrelWood.position.set(0.68, 0.27, 0.62);
    body.add(barrelWood);
    const barrelHoop = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.015, 6, 10), ironDark);
    barrelHoop.rotation.x = Math.PI / 2;
    barrelHoop.position.set(0.68, 0.34, 0.62);
    body.add(barrelHoop);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.35, 2562);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.22, 1.24, -0.20, 0.42, false],
        [0.44, 1.20, -0.24, 0.38, false],
        [0.16, 0.68, boilZ + 0.12, 0.36, true],
        [dynX, 0.54, dynZ, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2563);
    rubble.scale.set(0.90, 0.88, Math.min(0.90, (fullD - 0.1) / fullD));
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
                            flywheelPivot.rotation.z = -phase * 2;
                            fireBlue.emissiveIntensity = 2.4 + Math.sin(phase) * 0.4;
                            fireCore.emissiveIntensity = 3.0 + Math.cos(phase) * 0.45;
                        } else if (mode === "idle") {
                            flywheelPivot.rotation.z = -phase;
                            fireBlue.emissiveIntensity = 1.9;
                            fireCore.emissiveIntensity = 2.3;
                        } else {
                            flywheelPivot.rotation.z = 0;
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
