/**
 * Faction B Chain-Link Fence & Concrete Wall (GB-B12, sprite id `b-wall`, 1x1 tile).
 * DS02 NALF aesthetic: exact 1x1 dark slate/obsidian pad mounting a reinforced
 * concrete blast-wall base with lightened slate/obsidian sloped armored panels,
 * team-colored barrier stripe, dark-steel security fence posts & horizontal mesh
 * rails, and pulsing crimson perimeter sensor diodes.
 */
import {
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 641, seamCount: 3, rivetDensity: 0.65 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 642, seamCount: 2, rivetDensity: 0.5 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 643, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 644, seamCount: 2, rivetDensity: 0.4 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 645, roughness: 0.52, metalness: 0.65 });
    const wireMat = materials.createMetalMaterial("#7A828E", { seed: 646, roughness: 0.42, metalness: 0.78 });

    const sensorRed = materials.createEmissiveMaterial("#FF3322", 1.55);
    const emissiveMats = [sensorRed];
    const baseEmissiveIntensities = [1.55];

    const root = new THREE.Group();

    // Exact 1x1 obsidian/slate ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 640
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Reinforced concrete blast-wall footing
    const footing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.54), armorDark);
    footing.position.set(0, 0.10, 0.0);
    body.add(footing);

    // Lower sloped obsidian/slate armored concrete blast wall
    const mainWall = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.34, 0.34), armorPrimary);
    mainWall.position.set(0, 0.30, 0.0);
    body.add(mainWall);

    // Sloped blast shoulders on north & south faces
    for (const sz of [-0.18, 0.18]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.12), armorHighlight);
        slope.position.set(0, 0.26, sz);
        slope.rotation.x = sz > 0 ? -0.32 : 0.32;
        body.add(slope);
    }

    // Team-colored barrier cap stripe running along the wall crest
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.09, 0.32), crimson);
    stripe.position.set(0, 0.49, 0.0);
    markTeam(stripe);
    body.add(stripe);

    // Flanking concrete end pilasters
    for (const sx of [-0.41, 0.41]) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.44), armorHighlight);
        pilaster.position.set(sx, 0.32, 0.0);
        body.add(pilaster);
    }

    // Security chain-link fence frame rising above concrete wall
    for (const sx of [-0.40, -0.14, 0.14, 0.40]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.44, 6), darkSteel);
        post.position.set(sx, 0.72, 0.0);
        body.add(post);

        // Angled Y-arm security outriggers at top of outer/inner posts
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.032), darkSteel);
        arm.position.set(sx, 0.96, 0.04);
        arm.rotation.x = 0.62;
        body.add(arm);
    }

    // Horizontal security rails & fine vertical chain-link struts
    for (const ry of [0.64, 0.78, 0.91]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.025, 0.025), wireMat);
        rail.position.set(0, ry, 0.0);
        body.add(rail);
    }
    for (let i = 0; i < 9; i++) {
        const wx = -0.36 + i * 0.09;
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4), wireMat);
        wire.position.set(wx, 0.73, 0.0);
        body.add(wire);
    }

    // Top razor-strand security rail along angled outriggers
    const topStrand = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.02, 0.02), wireMat);
    topStrand.position.set(0, 1.00, 0.075);
    body.add(topStrand);

    // Pulsing crimson perimeter sensor diodes on outer fence posts
    for (const sx of [-0.40, 0.40]) {
        const diode = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), sensorRed);
        diode.position.set(sx, 0.96, -0.02);
        body.add(diode);
    }

    // Scaffold, damage scorches, rubble (safe scale inside 1x1 frame)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.95, 648);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.10, 0.48, 0.12, 0.22, false],
        [-0.18, 0.36, 0.16, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 409);
    rubble.scale.set(0.86, 0.92, 0.88);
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
                            sensorRed.emissiveIntensity = 1.1 + Math.sin(phase) * 0.4;
                        } else if (mode === "active") {
                            sensorRed.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.7;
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
