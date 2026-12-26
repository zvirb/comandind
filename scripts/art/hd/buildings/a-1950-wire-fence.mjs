/**
 * Faction A 1950s UNCC Barbed Wire (GA-W15, sprite id `a-1950-wire-fence`, 1x1 tiles).
 * Period look (1947-1956 field fortifications): rows of dark steel concertina
 * barbed-wire coils strung across crossed angled steel stakes ("knife-rest"
 * pickets) running edge-to-edge along X to join neighbouring tiles, on bare
 * compacted earth with a small team-marked painted warning signplate.
 * Needs no power (`unpowered` keeps the calm idle look).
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

    const stakeSteel = materials.createMetalMaterial("#565E4D", { seed: 1061, roughness: 0.56, metalness: 0.65 });
    const wireSteel = materials.createMetalMaterial("#3A4046", { seed: 1062, roughness: 0.48, metalness: 0.78 });
    const wireHighlight = materials.createMetalMaterial("#8A9298", { seed: 1063, roughness: 0.36, metalness: 0.82 });
    const earth = materials.createArmorMaterial("#6D5F4D", { seed: 1064, seamCount: 2, rivetDensity: 0.04 });
    const signBg = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1065, seamCount: 1, rivetDensity: 0.25 });
    const timber = materials.createArmorMaterial("#6E5338", { seed: 1066, seamCount: 1, rivetDensity: 0.06 });

    const root = new THREE.Group();

    // Bare earth/verge 1x1 strip (subtle low plate so edges align cleanly)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6150",
        curbColor: "#3A342B",
        seed: 1060
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Subtle earthen mound strip beneath the wire entanglement
    const berm = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.66), earth);
    berm.position.set(0, 0.11, 0);
    body.add(berm);

    // --- Three Crossed Steel Stake Frames (knife-rest X-pickets) ---
    for (const sx of [-0.36, 0.0, 0.36]) {
        const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.64, 6), stakeSteel);
        postA.rotation.x = 0.62;
        postA.position.set(sx, 0.34, 0);
        body.add(postA);

        const postB = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.64, 6), stakeSteel);
        postB.rotation.x = -0.62;
        postB.position.set(sx, 0.34, 0);
        body.add(postB);
    }

    // Horizontal taut tie-wires running edge-to-edge so neighbours join cleanly
    for (const [wy, wz] of [
        [0.24, -0.22],
        [0.24, 0.22],
        [0.44, -0.14],
        [0.44, 0.14],
        [0.34, 0.0]
    ]) {
        const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.98, 6), wireHighlight);
        strand.rotation.z = Math.PI / 2;
        strand.position.set(0, wy, wz);
        body.add(strand);
    }

    // --- Coils of Dark Steel Concertina Barbed Wire (edge-to-edge along X) ---
    const coils = [];
    for (let i = 0; i < 8; i++) {
        const cx = -0.44 + i * 0.125;
        const coil = new THREE.Mesh(
            new THREE.TorusGeometry(0.22, 0.018, 6, 16),
            i % 2 === 0 ? wireSteel : wireHighlight
        );
        coil.rotation.y = Math.PI / 2 + ((i % 2 === 0 ? 1 : -1) * 0.28);
        coil.position.set(cx, 0.33, (i % 2 === 0 ? 0.05 : -0.05));
        body.add(coil);
        coils.push(coil);
    }

    // Secondary lower front entanglement coil row for fuller silhouette
    for (let i = 0; i < 5; i++) {
        const cx = -0.36 + i * 0.18;
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.016, 6, 12), wireSteel);
        coil.rotation.y = Math.PI / 2 + (i % 2 === 0 ? -0.35 : 0.35);
        coil.position.set(cx, 0.24, 0.24);
        body.add(coil);
    }

    // Small team-marked painted metal cordon warning sign on the front-left corner
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.42, 6), timber);
    signPost.position.set(-0.34, 0.30, 0.42);
    body.add(signPost);

    const signPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.03), signBg);
    signPlate.position.set(-0.34, 0.48, 0.43);
    markTeam(signPlate);
    body.add(signPlate);

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.62, 1070);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 0.38, 0.0, 0.24, false],
        [0.24, 0.28, 0.18, 0.20, false],
        [-0.22, 0.28, -0.14, 0.22, true],
        [0.0, 0.24, 0.22, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1071);
    rubble.scale.set(0.86, 0.72, Math.min(0.86, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            const effectiveAnim = anim === "unpowered" ? "idle" : anim;
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats: [],
                    baseEmissiveIntensities: [],
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        for (let i = 0; i < coils.length; i++) {
                            const sway = mode === "active" ? Math.sin(phase + i) * 0.025 : 0;
                            coils[i].rotation.z = sway;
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
