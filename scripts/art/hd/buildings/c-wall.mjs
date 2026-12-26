/**
 * Faction C Wall & Gate (GC-B12, sprite id `c-wall`, 1x1 tile).
 * DS02 Voltaic / GEC aesthetic: exact 1x1 warm stone pad mounting an ivory &
 * porcelain modular barrier wall flanked by twin burnished-copper energy-pylon
 * bollards with team-colored collar bands, spanning a recessed dark-steel gate
 * shutter topped by a glowing electric-cyan containment beam.
 */
import {
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 741, seamCount: 3, rivetDensity: 0.36 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 742, seamCount: 2, rivetDensity: 0.3 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 743, seamCount: 2, rivetDensity: 0.12 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 744, roughness: 0.32, metalness: 0.8 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 745, roughness: 0.52, metalness: 0.62 });

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.55);
    const beamBright = materials.createEmissiveMaterial("#B8F2FF", 2.2);
    const emissiveMats = [arcCyan, beamBright];
    const baseEmissiveIntensities = [1.55, 2.2];

    const root = new THREE.Group();

    // Exact 1x1 warm stone/parchment ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 740
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Modular ivory stone foundation curb
    const footing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.52), ivory);
    footing.position.set(0, 0.10, 0.0);
    body.add(footing);

    // Central recessed dark-steel shutter gate panel
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.22), darkSteel);
    gate.position.set(0, 0.32, 0.0);
    body.add(gate);

    // Horizontal porcelain barrier slats across the gate face
    for (const sy of [0.24, 0.36]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.28), porcelain);
        slat.position.set(0, sy, 0.0);
        body.add(slat);
    }

    // Team-colored wall trim rail across the gate top
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.09, 0.30), copper);
    topTrim.position.set(0, 0.52, 0.0);
    markTeam(topTrim);
    body.add(topTrim);

    // Twin flanking copper & porcelain energy-pylon bollards
    for (const sx of [-0.36, 0.36]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.44), ivoryHi);
        plinth.position.set(sx, 0.34, 0.0);
        body.add(plinth);

        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.46), copper);
        collar.position.set(sx, 0.54, 0.0);
        markTeam(collar);
        body.add(collar);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.082, 0.28, 8), copper);
        stem.position.set(sx, 0.72, 0.0);
        body.add(stem);

        const ins = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 10), porcelain);
        ins.rotation.x = Math.PI / 2;
        ins.position.set(sx, 0.74, 0.0);
        body.add(ins);

        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), arcCyan);
        orb.position.set(sx, 0.90, 0.0);
        body.add(orb);
    }

    // Glowing electric-cyan containment beam spanning between the twin pylon orbs
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.055), beamBright);
    beam.position.set(0, 0.90, 0.0);
    body.add(beam);

    const fieldSheet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.025), arcCyan);
    fieldSheet.position.set(0, 0.74, 0.0);
    body.add(fieldSheet);

    // Scaffold, damage scorches, rubble (safe scale inside 1x1 frame)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.95, 748);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.08, 0.52, 0.12, 0.22, false],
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
                            beam.visible = true;
                            fieldSheet.visible = true;
                            arcCyan.emissiveIntensity = 1.2 + Math.sin(phase) * 0.35;
                            beamBright.emissiveIntensity = 1.8 + Math.sin(phase) * 0.4;
                        } else if (mode === "active") {
                            beam.visible = true;
                            fieldSheet.visible = true;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.5;
                            beamBright.emissiveIntensity = f % 2 === 1 ? 3.2 : 2.0;
                        } else {
                            beam.visible = false;
                            fieldSheet.visible = false;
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
