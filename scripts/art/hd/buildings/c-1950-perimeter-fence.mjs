/**
 * Faction C 1950s GEC Reinforced Perimeter Wall & Gate (GC-W12, sprite id `c-1950-perimeter-fence`, 1x1 tiles).
 * Period look (Swiss border anti-tank barriers, 1947-1956): precast
 * grey-ivory concrete Toblerone dragon-tooth pyramid prisms set in a staggered
 * row across the full 1x1 tile width (x = -0.5..+0.5) so adjacent segments
 * join seamlessly, linked by bolted dark-steel I-beam rails between twin
 * precast end-join posts with crisp team-marked bands, plus a hinged Swiss
 * red-and-ivory striped steel barrier gate boom that lifts smoothly in
 * `active` (warm amber marker lamp on the west gate post).
 * Distinct layout vs UNCC solid concrete blast wall and NALF rubble barricade.
 * No Cherenkovite cyan glow or bare copper at Tier 1.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1181, seamCount: 2, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1182, seamCount: 1, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1183, seamCount: 3, rivetDensity: 0.16 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#30363C", { seed: 1184, roughness: 0.48, metalness: 0.72 });
    const stainless = materials.createMetalMaterial("#C4CCD2", { seed: 1185, roughness: 0.38, metalness: 0.74 });
    const gateStripeMat = createHazardStripeMaterial(THREE, "#D63A32", "#F4F2EC");

    const markerLamp = materials.createEmissiveMaterial("#FFD26E", 1.5);
    const emissiveMats = [markerLamp];
    const baseEmissiveIntensities = [1.5];

    const root = new THREE.Group();

    // Clean alpine granite 1x1 strip foundation
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7C7F7E",
        curbColor: "#3A3F42",
        seed: 1180
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Continuous concrete curb footing spanning full tile width for clean joins
    const footing = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.56), granite);
    footing.position.set(0, 0.13, 0);
    body.add(footing);

    // --- Precast Concrete Toblerone Dragon-Tooth Prisms (staggered Swiss anti-tank row) ---
    const toothPositions = [
        [-0.28, 0.14, 0.40],
        [0.0, 0.14, 0.42],
        [0.28, 0.14, 0.40],
        [-0.14, -0.14, 0.36],
        [0.14, -0.14, 0.36]
    ];
    for (const [tx, tz, th] of toothPositions) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.155, th, 4), ivory);
        tooth.rotation.y = Math.PI / 4;
        tooth.position.set(tx, 0.19 + th * 0.5, tz);
        body.add(tooth);

        // Granite chamfer collar base on each tooth
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.22), granite);
        collar.position.set(tx, 0.20, tz);
        body.add(collar);
    }

    // --- Twin Precast Concrete End-Join Posts (x = +-0.45) ---
    for (const side of [-1, 1]) {
        const px = side * 0.45;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.20), granite);
        post.position.set(px, 0.46, 0.0);
        body.add(post);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.07, 0.23), ivoryHi);
        cap.position.set(px, 0.79, 0.0);
        body.add(cap);

        // Team-marked band wrapped cleanly near top of each end post
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.09, 0.215), ivoryHi);
        band.position.set(px, 0.66, 0.0);
        markTeam(band);
        body.add(band);
    }

    // --- Bolted Dark-Steel Horizontal I-Beam Barrier Rails (full width join) ---
    for (const ry of [0.34, 0.54]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.055, 0.065), darkSteel);
        beam.position.set(0, ry, -0.02);
        body.add(beam);
    }

    // Checkpoint amber beacon atop west gate post
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.05, 8), darkSteel);
    lampBase.position.set(-0.45, 0.84, 0.0);
    body.add(lampBase);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), markerLamp);
    lamp.position.set(-0.45, 0.89, 0.0);
    body.add(lamp);

    // --- Hinged Swiss Red-and-Ivory Lifting Barrier Gate Boom (lifts in `active`) ---
    const gatePivot = new THREE.Group();
    gatePivot.position.set(-0.42, 0.62, 0.08);
    body.add(gatePivot);

    const hingeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.10), stainless);
    gatePivot.add(hingeHousing);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 0.04), gateStripeMat);
    boom.position.set(0.42, 0.0, 0.0);
    gatePivot.add(boom);

    const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.08), darkSteel);
    counterWeight.position.set(-0.08, 0.0, 0.0);
    gatePivot.add(counterWeight);

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.90, 1190);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 0.52, 0.10, 0.24, false],
        [-0.26, 0.34, 0.14, 0.18, false],
        [0.24, 0.36, -0.10, 0.20, true],
        [-0.08, 0.20, 0.0, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1191);
    rubble.scale.set(0.88, 0.84, Math.min(0.88, (fullD - 0.08) / fullD));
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
                        if (mode === "active") {
                            const t = total > 1 ? f / (total - 1) : 1;
                            const lift = Math.sin(t * Math.PI) * 0.95;
                            gatePivot.rotation.z = lift;
                            markerLamp.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.9;
                        } else {
                            gatePivot.rotation.z = 0.0;
                            markerLamp.emissiveIntensity = mode === "idle" ? 1.5 : 0.0;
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
