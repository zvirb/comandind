/**
 * Faction C Cherenkovite Silo (GC-B15, sprite id `c-silo`, 2x2 tiles).
 * DS02 Voltaic / GEC aesthetic: exact 2x2 warm stone apron supporting twin
 * copper-ribbed glass & porcelain crystal containment cylinders glowing bright
 * emerald Cherenkovite green with subtle cyan electrostatic stabilizer rings
 * overhead, ivory transfer bridge, and team-colored terrace trim & collar bands.
 */
import {
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 761, seamCount: 3, rivetDensity: 0.38 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 762, seamCount: 2, rivetDensity: 0.14 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 763, roughness: 0.32, metalness: 0.8 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 764, roughness: 0.52, metalness: 0.62 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const tibGreen = materials.createEmissiveMaterial("#38EE78", 1.75);
    const tibBright = materials.createEmissiveMaterial("#A6FFC4", 2.5);
    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.5);
    const emissiveMats = [tibGreen, tibBright, arcCyan];
    const baseEmissiveIntensities = [1.75, 2.5, 1.5];

    const root = new THREE.Group();

    // Exact 2x2 warm stone/parchment ground plate (96x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 760
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Ivory foundation plinth & hazard rim
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 2.28), ivory);
    plinth.position.set(0, 0.10, 0.0);
    body.add(plinth);

    const hazardRim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.05, 2.34), hazardMat);
    hazardRim.position.set(0, 0.20, 0.0);
    body.add(hazardRim);

    // Twin copper-ribbed glass & porcelain crystal containment cylinders
    const ringPivots = [];
    const gaugeBars = [];
    for (const sx of [-0.46, 0.46]) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.20, 14), porcelain);
        base.position.set(sx, 0.28, 0.0);
        body.add(base);

        // Glowing emerald Cherenkovite containment cylinder core
        const vatCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 14), tibGreen);
        vatCore.position.set(sx, 0.72, 0.0);
        body.add(vatCore);

        // Copper cage ribs enclosing the glowing cylinder
        for (let r = 0; r < 4; r++) {
            const a = (r / 4) * Math.PI * 2;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.06), copper);
            rib.position.set(sx + Math.cos(a) * 0.34, 0.74, Math.sin(a) * 0.34);
            body.add(rib);
        }

        // Team-colored copper collar band
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.14, 14), copper);
        collar.position.set(sx, 0.46, 0.0);
        markTeam(collar);
        body.add(collar);

        // Porcelain upper cap ring & crystal shard crown
        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 16), porcelain);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(sx, 1.10, 0.0);
        body.add(cap);

        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), tibBright);
        shard.position.set(sx, 1.22, 0.0);
        shard.scale.set(0.8, 1.15, 0.8);
        body.add(shard);

        // Rotating cyan electrostatic stabilizer ring hovering above each cylinder
        const rPivot = new THREE.Group();
        rPivot.position.set(sx, 1.32, 0.0);
        body.add(rPivot);

        const stabRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 6, 16), copper);
        stabRing.rotation.x = Math.PI / 2;
        rPivot.add(stabRing);

        const node = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), arcCyan);
        node.position.set(0.38, 0, 0);
        rPivot.add(node);
        ringPivots.push(rPivot);

        // Front sight-glass gauge bar facing south (+Z)
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.08), darkSteel);
        frame.position.set(sx, 0.64, 0.39);
        body.add(frame);

        const fill = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.06), tibGreen);
        fill.position.set(sx, 0.60, 0.41);
        body.add(fill);
        gaugeBars.push(fill);
    }

    // Team-colored terrace trim shields flanking north & south edges
    for (const sz of [-0.94, 0.94]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.18), copper);
        trim.position.set(0, 0.24, sz);
        markTeam(trim);
        body.add(trim);
    }

    // Central copper transfer bridge connecting both cylinders
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.56), copper);
    bridge.position.set(0, 0.98, 0.0);
    body.add(bridge);

    // Copper manifold pipes on north & south flanks
    for (const sz of [-0.62, 0.62]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.18, 8), copper);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(0, 0.38, sz);
        body.add(pipe);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.55, 768);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.42, 1.18, 0.06, 0.34, false],
        [-0.44, 0.88, 0.26, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 469);
    rubble.scale.set(0.90, 0.90, 0.90);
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
                        if (mode === "idle") {
                            ringPivots[0].rotation.y = phase * 0.5;
                            ringPivots[1].rotation.y = -phase * 0.5;
                            tibGreen.emissiveIntensity = 1.35 + Math.sin(phase) * 0.4;
                            tibBright.emissiveIntensity = 1.9 + Math.sin(phase) * 0.4;
                            arcCyan.emissiveIntensity = 1.2 + Math.sin(phase) * 0.35;
                            gaugeBars[0].scale.y = 0.85;
                            gaugeBars[1].scale.y = 0.85;
                        } else if (mode === "active") {
                            ringPivots[0].rotation.y = phase * 2.0;
                            ringPivots[1].rotation.y = -phase * 2.0;
                            tibGreen.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.7;
                            tibBright.emissiveIntensity = f % 2 === 1 ? 3.4 : 2.1;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.5 : 1.3;
                            gaugeBars[0].scale.y = 0.65 + (f / Math.max(1, total - 1)) * 0.45;
                            gaugeBars[1].scale.y = 1.10 - (f / Math.max(1, total - 1)) * 0.35;
                        } else {
                            ringPivots[0].rotation.y = 0;
                            ringPivots[1].rotation.y = 0;
                            gaugeBars[0].scale.y = 0.6;
                            gaugeBars[1].scale.y = 0.6;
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
