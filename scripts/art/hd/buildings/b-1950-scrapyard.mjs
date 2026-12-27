/**
 * Faction B 1950s NALF Breaker's Yard (GB-W07, sprite id `b-1950-scrapyard`, 5x5 tiles).
 * Real-world inspiration: post-war desert vehicle dumps (Q56 repair/salvage yard).
 * Completely distinct from UNCC's concrete steel-truss Field Workshop.
 * - 5x5 dusty packed-earth desert yard ringed by corrugated-tin & steel-post fencing
 *   with a wide open south entry gate (> 2.6 tiles wide) flanked by painted oil drums &
 *   team-marked gate posts.
 * - Stacked salvaged tank hulls piled crookedly in the north-west corner.
 * - Row of three captured enemy tank turrets (UNCC olive, GEC ivory, stripped rust)
 *   lined neatly along the east yard fence.
 * - Heavy steel A-frame tripod salvage hoist over the central repair bay (apex <= 1.48
 *   inside `headroomTiles: 1.6`) with swinging chain-block load animated in `active`.
 * - Low patched canvas sunshade canopy with bold team-marked stripe, timber-and-steel
 *   cutting bench with oxy-acetylene cylinders, and flickering cutting-torch sparks in `active`.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const tinFence = materials.createArmorMaterial("#868478", { seed: 2701, seamCount: 4, rivetDensity: 0.22 });
    const rustHull = materials.createArmorMaterial("#6D4A36", { seed: 2702, seamCount: 3, rivetDensity: 0.30 });
    const oliveHull = materials.createArmorMaterial("#5D634B", { seed: 2703, seamCount: 3, rivetDensity: 0.42 });
    const gecIvory = materials.createArmorMaterial("#D4CFC0", { seed: 2704, seamCount: 2, rivetDensity: 0.32 });
    const canvasTan = materials.createArmorMaterial("#A59268", { seed: 2705, seamCount: 2, rivetDensity: 0.05 });
    const timber = materials.createArmorMaterial("#6E5136", { seed: 2706, seamCount: 2, rivetDensity: 0.04 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 2707, roughness: 0.58, metalness: 0.68 });
    const midSteel = materials.createMetalMaterial("#565D62", { seed: 2708, roughness: 0.48, metalness: 0.72 });
    const drumBlue = materials.createArmorMaterial("#3C5668", { seed: 2709, seamCount: 1, rivetDensity: 0.0 });
    const gasGreen = materials.createArmorMaterial("#48644B", { seed: 2710, seamCount: 0, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2711, seamCount: 1, rivetDensity: 0.1 });

    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const torchCore = materials.createEmissiveMaterial("#FFF6CE", 3.6);
    const torchOrange = materials.createEmissiveMaterial("#FF8818", 2.6);
    const emissiveMats = [lampAmber, torchCore, torchOrange];
    const baseEmissiveIntensities = [1.35, 3.6, 2.6];

    const root = new THREE.Group();

    // Dusty packed-earth desert yard (exact 5x5 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#9A845E",
        curbColor: "#4F4230",
        seed: 2700
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Corrugated-Tin & Steel-Post Perimeter Fence (wide open south gate > 2.6 tiles) ---
    const fenceH = 0.68;
    const fZ = 2.02;
    const fX = 2.34;
    // North fence
    const nFence = new THREE.Mesh(new THREE.BoxGeometry(4.68, fenceH, 0.09), tinFence);
    nFence.position.set(0, fenceH * 0.5 + 0.08, -fZ);
    body.add(nFence);
    // West & east fences
    for (const side of [-1, 1]) {
        const sFence = new THREE.Mesh(new THREE.BoxGeometry(0.09, fenceH, 4.04), tinFence);
        sFence.position.set(side * fX, fenceH * 0.5 + 0.08, 0);
        body.add(sFence);
        // Short south wing panels leaving wide 2.8-tile central gate open for heavy tanks
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.86, fenceH, 0.09), tinFence);
        wing.position.set(side * 1.90, fenceH * 0.5 + 0.08, fZ);
        body.add(wing);

        // Team-marked steel gate post & painted oil drum pair
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.06, 0.14), darkSteel);
        post.position.set(side * 1.44, 0.60, fZ);
        body.add(post);
        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.05), teamRed);
        banner.position.set(side * 1.44, 0.90, fZ + 0.09);
        markTeam(banner);
        body.add(banner);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.40, 10), side < 0 ? drumBlue : teamRed);
        drum.position.set(side * 1.72, 0.28, fZ - 0.34);
        body.add(drum);
    }

    // --- Stacked Salvaged Tank Hulls (North-West Corner) ---
    const hullSpecs = [
        [-1.56, 0.30, -1.24, 1.16, 0.40, 1.62, 0.16, oliveHull],
        [-1.38, 0.68, -1.16, 1.08, 0.36, 1.48, -0.22, rustHull],
        [-0.78, 0.28, -1.48, 0.92, 0.34, 1.24, 0.44, rustHull]
    ];
    for (const [hx, hy, hz, hw, hh, hd, ry, mat] of hullSpecs) {
        const hMesh = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), mat);
        hMesh.position.set(hx, hy, hz);
        hMesh.rotation.y = ry;
        body.add(hMesh);
    }

    // --- Low Patched Canvas Sunshade Canopy (North-East Bay, apex <= 1.26) ---
    const canX = 0.72;
    const canZ = -1.28;
    for (const [px, pz] of [
        [canX - 0.84, canZ - 0.56],
        [canX + 0.84, canZ - 0.56],
        [canX - 0.84, canZ + 0.56],
        [canX + 0.84, canZ + 0.56]
    ]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.06, 0.08), timber);
        post.position.set(px, 0.60, pz);
        body.add(post);
    }
    const shade = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.06, 1.32), canvasTan);
    shade.position.set(canX, 1.14, canZ);
    shade.rotation.x = 0.08;
    body.add(shade);
    const shadeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.072, 1.34), teamRed);
    shadeStripe.position.set(canX + 0.28, 1.145, canZ);
    shadeStripe.rotation.x = 0.08;
    markTeam(shadeStripe);
    body.add(shadeStripe);
    const shadeLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lampAmber);
    shadeLamp.position.set(canX - 0.74, 0.98, canZ + 0.56);
    body.add(shadeLamp);

    // --- Row of Three Captured Enemy Tank Turrets (East Fence Line) ---
    const capturedTurrets = [
        [1.76, -0.58, oliveHull, 0.22],
        [1.76, 0.32, gecIvory, -0.18],
        [1.76, 1.18, rustHull, 0.35]
    ];
    for (const [tx, tz, tMat, rot] of capturedTurrets) {
        const tg = new THREE.Group();
        tg.position.set(tx, 0.22, tz);
        tg.rotation.y = rot;
        body.add(tg);
        const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.76), timber);
        pallet.position.set(0, -0.10, 0);
        tg.add(pallet);
        const bodyCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.28, 12), tMat);
        bodyCyl.position.set(0, 0.08, 0);
        tg.add(bodyCyl);
        const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.78, 8), darkSteel);
        gun.rotation.z = Math.PI / 2;
        gun.position.set(-0.56, 0.08, 0);
        tg.add(gun);
    }

    // --- Heavy Steel A-Frame Tripod Salvage Hoist (Central Repair Bay, apex <= 1.48!) ---
    const hoistX = 0.08;
    const hoistZ = 0.42;
    const apexY = 1.44;
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.35;
        const fx = hoistX + Math.cos(ang) * 0.96;
        const fz = hoistZ + Math.sin(ang) * 0.88;
        const dx = hoistX - fx;
        const dy = apexY - 0.08;
        const dz = hoistZ - fz;
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, len, 8), midSteel);
        leg.position.set((fx + hoistX) * 0.5, (0.08 + apexY) * 0.5, (fz + hoistZ) * 0.5);
        leg.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx, dy, dz).normalize()
        );
        body.add(leg);
    }
    const hoistHub = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), darkSteel);
    hoistHub.position.set(hoistX, apexY, hoistZ);
    body.add(hoistHub);

    const hoistChainGroup = new THREE.Group();
    hoistChainGroup.position.set(hoistX, apexY - 0.06, hoistZ);
    body.add(hoistChainGroup);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 6), darkSteel);
    chain.position.set(0, -0.34, 0);
    hoistChainGroup.add(chain);
    // Suspended salvaged steel transmission block
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.30), rustHull);
    block.position.set(0, -0.70, 0);
    hoistChainGroup.add(block);

    // --- Open Timber-and-Steel Cutting Bench & Oxy-Acetylene Cylinders (SW Bay) ---
    const bX = -1.42;
    const bZ = 0.72;
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.62), midSteel);
    benchTop.position.set(bX, 0.44, bZ);
    body.add(benchTop);
    for (const [lx, lz] of [[-0.50, -0.24], [0.50, -0.24], [-0.50, 0.24], [0.50, 0.24]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.07), timber);
        leg.position.set(bX + lx, 0.24, bZ + lz);
        body.add(leg);
    }
    // Scrapped armor plate atop cutting bench
    const scrapPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.36), oliveHull);
    scrapPlate.position.set(bX + 0.08, 0.52, bZ);
    scrapPlate.rotation.y = 0.24;
    body.add(scrapPlate);
    // Twin gas cylinders beside cutting bench
    for (const [gx, mat] of [[-0.78, gasGreen], [-0.96, teamRed]]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.56, 8), mat);
        cyl.position.set(bX + gx, 0.36, bZ - 0.16);
        body.add(cyl);
    }

    // Active orange-white cutting-torch sparks on bench
    const torchSparks = new THREE.Group();
    torchSparks.position.set(bX + 0.18, 0.62, bZ + 0.04);
    torchSparks.visible = false;
    body.add(torchSparks);
    torchSparks.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), torchCore));
    const tOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), torchOrange);
    tOuter.position.set(-0.08, 0.08, -0.06);
    torchSparks.add(tOuter);

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.50, 2712);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [canX, 1.22, canZ, 0.52, false],
        [-1.42, 0.90, -1.20, 0.54, false],
        [hoistX, 0.36, hoistZ, 0.56, true],
        [1.76, 0.48, 0.32, 0.48, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2713);
    rubble.scale.set(0.92, 0.88, Math.min(0.90, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            torchSparks.visible = false;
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
                            hoistChainGroup.rotation.z = Math.sin(phase) * 0.16;
                            torchSparks.visible = true;
                            torchSparks.scale.setScalar(f % 2 === 0 ? 1.28 : 0.78);
                            torchCore.emissiveIntensity = f % 2 === 0 ? 4.4 : 2.1;
                        } else {
                            hoistChainGroup.rotation.z = 0;
                            torchSparks.visible = false;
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
