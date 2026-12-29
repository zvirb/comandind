/**
 * Faction A 1950s UNCC Guard Tower (GA-W34, sprite id `a-1950-guard-tower`, 1x1 tiles).
 * Period look (1947-1956 Cold War border & Korean War perimeter watchtower):
 * tall bolted olive-drab lattice steel tower on four concrete footings, high
 * armoured observation cab with sandbagged parapet, twin .50-calibre machine
 * guns on a ring mount, flat corrugated-steel roof, swivelling roof
 * searchlight drum (sweeps in idle, bright beam cone in active, dark when
 * unpowered), and a small pale-blue pennant.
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

    const steelOlive = materials.createArmorMaterial(pal.armor || "#6B7358", { seed: 3401, seamCount: 3, rivetDensity: 0.35 });
    const steelDark = materials.createMetalMaterial(pal.darkSteel || "#2A2E2B", { seed: 3402, roughness: 0.52, metalness: 0.68 });
    const concrete = materials.createArmorMaterial("#7D807A", { seed: 3403, seamCount: 2, rivetDensity: 0.14 });
    const sandbag = materials.createArmorMaterial("#A39170", { seed: 3404, seamCount: 1, rivetDensity: 0.04 });
    const cabHighlight = materials.createArmorMaterial(pal.armorHighlight || "#8A9472", { seed: 3405, seamCount: 2, rivetDensity: 0.3 });
    const unBlue = materials.createArmorMaterial("#5B92E5", { seed: 3406, seamCount: 1, rivetDensity: 0.02 });
    const beamMat = new THREE.MeshBasicMaterial({
        color: "#FFF4C8",
        transparent: true,
        opacity: 0.20,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    const lensGlow = materials.createEmissiveMaterial("#FFF0B8", 2.0);
    const muzzleGlow = materials.createEmissiveMaterial("#FFB038", 0.0);
    const emissiveMats = [lensGlow, muzzleGlow];
    const baseEmissiveIntensities = [2.0, 0.0];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#63645D",
        curbColor: "#2C2E2B",
        seed: 3400
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Four Concrete Corner Footings & Bolted Lattice Steel Legs ---
    const legCorners = [
        [-0.30, -0.30],
        [0.30, -0.30],
        [-0.30, 0.30],
        [0.30, 0.30]
    ];
    for (const [lx, lz] of legCorners) {
        const footing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), concrete);
        footing.position.set(lx, 0.17, lz);
        body.add(footing);

        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.56, 0.075), steelOlive);
        leg.position.set(lx * 0.86, 0.96, lz * 0.86);
        leg.rotation.z = lx > 0 ? 0.055 : -0.055;
        leg.rotation.x = lz > 0 ? -0.055 : 0.055;
        body.add(leg);
    }

    // Horizontal steel girts & X-bracing at 3 tiers
    for (const [h, span] of [[0.52, 0.56], [1.00, 0.50], [1.46, 0.44]]) {
        for (const sz of [-span * 0.5, span * 0.5]) {
            const girt = new THREE.Mesh(new THREE.BoxGeometry(span, 0.045, 0.04), steelDark);
            girt.position.set(0, h, sz);
            body.add(girt);
        }
        for (const sx of [-span * 0.5, span * 0.5]) {
            const girt = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, span), steelDark);
            girt.position.set(sx, h, 0);
            body.add(girt);
        }
    }
    for (const [h, angle] of [[0.76, 0.65], [0.76, -0.65], [1.24, 0.62], [1.24, -0.62]]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.032, 0.032), steelDark);
        brace.rotation.z = angle;
        brace.position.set(0, h, 0.23);
        body.add(brace);
    }

    // Steel access ladder on the rear face
    for (const lx of [-0.07, 0.07]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.56, 0.025), steelDark);
        rail.position.set(lx, 0.94, -0.24);
        body.add(rail);
    }
    for (let ry = 0.28; ry <= 1.60; ry += 0.22) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.022), steelOlive);
        rung.position.set(0, ry, -0.24);
        body.add(rung);
    }

    // --- Elevated Armoured Observation Cab & Sandbagged Parapet ---
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.09, 0.80), steelDark);
    deck.position.set(0, 1.72, 0);
    body.add(deck);

    // Team-marked armoured parapet skirt
    for (const [rx, rz, rw, rd] of [
        [0, 0.37, 0.80, 0.07],
        [0, -0.37, 0.80, 0.07],
        [-0.37, 0, 0.07, 0.80],
        [0.37, 0, 0.07, 0.80]
    ]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.32, rd), cabHighlight);
        skirt.position.set(rx, 1.92, rz);
        markTeam(skirt);
        body.add(skirt);
    }

    // Sandbag collar around the upper rim
    for (const [bx, bz, bw, bd] of [
        [0, 0.42, 0.68, 0.09],
        [0, -0.42, 0.68, 0.09],
        [-0.42, 0, 0.09, 0.68],
        [0.42, 0, 0.09, 0.68]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.09, bd), sandbag);
        bag.position.set(bx, 1.82, bz);
        body.add(bag);
    }

    // --- Rotating Twin .50-cal Ring Mount ---
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 2.08, 0);
    body.add(gunPivot);

    const gunShield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.05), steelOlive);
    gunShield.position.set(0, 0.04, 0.24);
    gunPivot.add(gunShield);

    for (const bx of [-0.07, 0.07]) {
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.26), steelDark);
        receiver.position.set(bx, 0.04, 0.20);
        gunPivot.add(receiver);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.36, 8), steelDark);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.04, 0.44);
        gunPivot.add(barrel);
    }

    const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), muzzleGlow);
    muzzleFlash.rotation.x = Math.PI / 2;
    muzzleFlash.position.set(0, 0.04, 0.68);
    muzzleFlash.visible = false;
    gunPivot.add(muzzleFlash);

    // --- Four Roof Corner Posts & Flat Corrugated-Steel Sunshade Roof ---
    for (const [cx, cz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.045), steelDark);
        post.position.set(cx, 2.26, cz);
        body.add(post);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.86), steelOlive);
    roof.position.set(0, 2.48, 0);
    body.add(roof);

    // Pale-blue UN pennant on corner mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 6), steelDark);
    mast.position.set(-0.32, 2.66, -0.32);
    body.add(mast);

    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.02), unBlue);
    pennant.position.set(-0.22, 2.78, -0.32);
    body.add(pennant);

    // --- Swivelling Roof Searchlight Drum ---
    const lightPivot = new THREE.Group();
    lightPivot.position.set(0.08, 2.60, 0.14);
    body.add(lightPivot);

    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.06), steelDark);
    yoke.position.set(0, -0.02, 0);
    lightPivot.add(yoke);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.085, 0.20, 10), steelDark);
    drum.rotation.x = Math.PI / 2 - 0.22;
    drum.position.set(0, 0.04, 0.06);
    lightPivot.add(drum);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 10), lensGlow);
    lens.rotation.x = Math.PI / 2 - 0.22;
    lens.position.set(0, 0.06, 0.16);
    lightPivot.add(lens);

    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.80, 10, 1, true), beamMat);
    beamCone.rotation.x = -Math.PI / 2 - 0.22;
    beamCone.position.set(0, -0.04, 0.56);
    lightPivot.add(beamCone);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.4, 3410);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 2.46, 0.0, 0.24, false],
        [0.24, 1.88, 0.24, 0.22, false],
        [-0.22, 1.00, 0.22, 0.22, true],
        [0.0, 0.36, -0.22, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3411);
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
                            lightPivot.rotation.y = Math.sin(phase) * 0.55;
                            gunPivot.rotation.y = Math.sin(phase) * 0.45;
                            beamCone.visible = true;
                            muzzleFlash.visible = f % 2 === 0;
                            lensGlow.emissiveIntensity = 2.8;
                            muzzleGlow.emissiveIntensity = f % 2 === 0 ? 3.0 : 0.0;
                        } else if (mode === "idle") {
                            lightPivot.rotation.y = Math.sin(phase) * 0.25;
                            gunPivot.rotation.y = Math.sin(phase * 0.5) * 0.15;
                            beamCone.visible = false;
                            muzzleFlash.visible = false;
                            lensGlow.emissiveIntensity = 1.9;
                            muzzleGlow.emissiveIntensity = 0.0;
                        } else {
                            lightPivot.rotation.y = 0;
                            gunPivot.rotation.y = 0;
                            beamCone.visible = false;
                            muzzleFlash.visible = false;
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
