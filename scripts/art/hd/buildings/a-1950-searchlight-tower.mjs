/**
 * Faction A 1950s UNCC Searchlight Tower (GA-W13, sprite id `a-1950-searchlight-tower`, 1x1 tiles).
 * Period look (1947-1956 border watchtower): four tapered timber posts on
 * concrete footings with diagonal cross-bracing, sandbagged base, planked
 * elevated sentry platform with timber railings and team-marked skirt, roofed
 * corrugated-steel watchtower shelter, and a big swivelling glowing searchlight
 * drum (slow sweep in `idle`, brisk sweep with bright lens & faint cone in
 * `active`, dark when `unpowered`). Zero futuristic tech or green crystals.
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

    const timber = materials.createArmorMaterial("#755638", { seed: 1041, seamCount: 3, rivetDensity: 0.06 });
    const timberDark = materials.createArmorMaterial("#523C27", { seed: 1042, seamCount: 2, rivetDensity: 0.08 });
    const concrete = materials.createArmorMaterial("#7D807A", { seed: 1043, seamCount: 2, rivetDensity: 0.14 });
    const sandbag = materials.createArmorMaterial("#A39170", { seed: 1044, seamCount: 1, rivetDensity: 0.04 });
    const roofSteel = materials.createArmorMaterial("#4A5056", { seed: 1045, seamCount: 3, rivetDensity: 0.25 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1046, seamCount: 2, rivetDensity: 0.35 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 1047, roughness: 0.52, metalness: 0.68 });
    const beamMat = new THREE.MeshBasicMaterial({
        color: "#FFF4C8",
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    const lensGlow = materials.createEmissiveMaterial("#FFF0B8", 2.0);
    const beaconRed = materials.createEmissiveMaterial("#FF3B30", 1.7);
    const emissiveMats = [lensGlow, beaconRed];
    const baseEmissiveIntensities = [2.0, 1.7];

    const root = new THREE.Group();

    // Compact 1x1 concrete/gravel pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#65645E",
        curbColor: "#2C2E2B",
        seed: 1040
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Sandbagged Base Ring ---
    for (const [bx, bz, ry] of [
        [-0.22, 0.34, 0.1],
        [0.22, 0.34, -0.1],
        [0.0, 0.42, 0.0],
        [-0.36, -0.18, Math.PI / 2],
        [0.36, -0.18, Math.PI / 2]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.14), sandbag);
        bag.position.set(bx, 0.15, bz);
        bag.rotation.y = ry;
        body.add(bag);
    }

    // --- Four Tapered Timber Watchtower Posts & Concrete Footings ---
    const postCorners = [
        [-0.28, -0.28],
        [0.28, -0.28],
        [-0.28, 0.28],
        [0.28, 0.28]
    ];
    for (const [px, pz] of postCorners) {
        const footing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), concrete);
        footing.position.set(px, 0.16, pz);
        body.add(footing);

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.24, 0.085), timber);
        post.position.set(px * 0.88, 0.82, pz * 0.88);
        post.rotation.z = px > 0 ? 0.06 : -0.06;
        post.rotation.x = pz > 0 ? -0.06 : 0.06;
        body.add(post);
    }

    // Horizontal & diagonal timber cross-braces
    for (const h of [0.56, 1.02]) {
        const s = h > 0.8 ? 0.50 : 0.56;
        for (const sz of [-s * 0.5, s * 0.5]) {
            const brace = new THREE.Mesh(new THREE.BoxGeometry(s, 0.05, 0.04), timberDark);
            brace.position.set(0, h, sz);
            body.add(brace);
        }
        for (const sx of [-s * 0.5, s * 0.5]) {
            const brace = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, s), timberDark);
            brace.position.set(sx, h, 0);
            body.add(brace);
        }
    }
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.04), timberDark);
    diag.rotation.z = 0.68;
    diag.position.set(0, 0.78, 0.26);
    body.add(diag);

    // Narrow wooden climbing ladder up the back/south-east side
    for (const lx of [-0.08, 0.08]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.32, 0.03), timberDark);
        rail.position.set(lx, 0.76, 0.28);
        body.add(rail);
    }
    for (let ry = 0.30; ry <= 1.26; ry += 0.20) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.025), timber);
        rung.position.set(0, ry, 0.28);
        body.add(rung);
    }

    // --- Elevated Planked Sentry Platform & Team-Marked Parapet Skirt ---
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.76), timber);
    deck.position.set(0, 1.44, 0);
    body.add(deck);

    // Solid half-height wooden railing skirt (team-marked for crisp 50% zoom readability)
    for (const [rx, rz, rw, rd] of [
        [0, 0.36, 0.78, 0.06],
        [0, -0.36, 0.78, 0.06],
        [-0.36, 0, 0.06, 0.78],
        [0.36, 0, 0.06, 0.78]
    ]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.24, rd), bunkerHi);
        skirt.position.set(rx, 1.60, rz);
        markTeam(skirt);
        body.add(skirt);
    }

    // Four upper roof support corner posts
    for (const [cx, cz] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) {
        const up = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.055), timberDark);
        up.position.set(cx, 1.88, cz);
        body.add(up);
    }

    // --- Roofed Corrugated-Steel Watchtower Shelter ---
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.26, 4), roofSteel);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 2.20, 0);
    body.add(roof);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), beaconRed);
    beacon.position.set(0, 2.36, 0);
    body.add(beacon);

    // --- Big Swivelling Searchlight Housing (front parapet) ---
    const lightPivot = new THREE.Group();
    lightPivot.position.set(0, 1.76, 0.26);
    body.add(lightPivot);

    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), darkSteel);
    yoke.position.set(0, -0.02, 0);
    lightPivot.add(yoke);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.24, 12), darkSteel);
    drum.rotation.x = Math.PI / 2 - 0.18;
    drum.position.set(0, 0.04, 0.08);
    lightPivot.add(drum);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 12), lensGlow);
    lens.rotation.x = Math.PI / 2 - 0.18;
    lens.position.set(0, 0.06, 0.19);
    lightPivot.add(lens);

    // Soft translucent searchlight cone (shown in active)
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 10, 1, true), beamMat);
    beamCone.rotation.x = -Math.PI / 2 - 0.18;
    beamCone.position.set(0, -0.02, 0.56);
    lightPivot.add(beamCone);

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.0, 1050);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 2.18, 0.0, 0.26, false],
        [0.24, 1.56, 0.24, 0.22, false],
        [-0.22, 0.88, 0.22, 0.22, true],
        [0.0, 0.34, -0.22, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1051);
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
                            beamCone.visible = true;
                            lensGlow.emissiveIntensity = 2.8;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.6;
                        } else if (mode === "idle") {
                            lightPivot.rotation.y = Math.sin(phase) * 0.25;
                            beamCone.visible = false;
                            lensGlow.emissiveIntensity = 1.9;
                            beaconRed.emissiveIntensity = 1.6;
                        } else {
                            lightPivot.rotation.y = 0;
                            beamCone.visible = false;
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
