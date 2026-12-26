/**
 * Faction C Spore & Resonance Tower (GC-B16, sprite id `c-spore-tower`, 2x2 tiles).
 * DS02 Voltaic / GEC aesthetic: exact 2x2 warm stone ground plate supporting an
 * ivory & porcelain hexagonal pedestal with team-colored copper collar shields,
 * tall copper-ribbed bioluminescent Cherenkovite-spore containment spire, counter-
 * rotating copper resonance rings, and a glowing emerald-green / electric-cyan
 * apex emitter bulb with pulsing spore discharge nodules.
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 781, seamCount: 3, rivetDensity: 0.38 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 782, seamCount: 2, rivetDensity: 0.30 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 783, seamCount: 2, rivetDensity: 0.14 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 784, roughness: 0.30, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 785, roughness: 0.50, metalness: 0.64 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const sporeGreen = materials.createEmissiveMaterial("#32EE72", 1.7);
    const sporeBright = materials.createEmissiveMaterial("#AEFFCC", 2.5);
    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.75);
    const emissiveMats = [sporeGreen, sporeBright, arcCyan];
    const baseEmissiveIntensities = [1.7, 2.5, 1.75];

    const root = new THREE.Group();

    // Exact 2x2 warm stone/parchment ground plate (96x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 780
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Hexagonal ivory foundation pedestal & hazard collar
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 0.24, 6), ivory);
    plinth.position.set(0, 0.16, 0.0);
    body.add(plinth);

    const hazardRim = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.06, 6), hazardMat);
    hazardRim.position.set(0, 0.30, 0.0);
    body.add(hazardRim);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.78, 0.34, 6), porcelain);
    pedestal.position.set(0, 0.50, 0.0);
    body.add(pedestal);

    // Three radial copper-and-ivory buttress shields with team color
    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const finPivot = new THREE.Group();
        finPivot.rotation.y = a;
        body.add(finPivot);

        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.36), ivoryHi);
        fin.position.set(0, 0.48, 0.62);
        fin.rotation.x = -0.32;
        finPivot.add(fin);

        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), copper);
        shield.position.set(0, 0.46, 0.72);
        shield.rotation.x = -0.32;
        markTeam(shield);
        finPivot.add(shield);

        // Glowing basal spore pod tucked between buttresses
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), sporeGreen);
        pod.position.set(0, 0.38, -0.68);
        pod.scale.set(1.0, 0.82, 1.0);
        finPivot.add(pod);
    }

    // Team-colored hexagonal copper collar ring around spire base
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.14, 6), copper);
    baseCollar.position.set(0, 0.72, 0.0);
    markTeam(baseCollar);
    body.add(baseCollar);

    // Tall copper-ribbed bioluminescent Cherenkovite-spore containment spire
    const coreChamber = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.34, 1.18, 12), sporeGreen);
    coreChamber.position.set(0, 1.36, 0.0);
    body.add(coreChamber);

    // Six vertical copper ribs curving around the spore chamber
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.24, 0.07), copper);
        rib.position.set(Math.cos(a) * 0.29, 1.36, Math.sin(a) * 0.29);
        rib.rotation.y = -a;
        body.add(rib);
    }

    // Porcelain insulator collars along the containment column
    for (const [cy, r] of [[1.04, 0.38], [1.44, 0.32], [1.80, 0.26]]) {
        const ins = new THREE.Mesh(new THREE.TorusGeometry(r, 0.042, 6, 16), porcelain);
        ins.rotation.x = Math.PI / 2;
        ins.position.set(0, cy, 0.0);
        body.add(ins);
    }

    // Lower counter-rotating copper resonance ring with cyan arc nodes
    const ringLowerPivot = new THREE.Group();
    ringLowerPivot.position.set(0, 1.24, 0.0);
    body.add(ringLowerPivot);

    const ringLower = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.040, 6, 18), copper);
    ringLower.rotation.x = Math.PI / 2;
    ringLower.rotation.y = 0.24;
    ringLowerPivot.add(ringLower);

    for (const sx of [-0.56, 0.56]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.070, 8, 6), arcCyan);
        node.position.set(sx, 0, 0);
        ringLowerPivot.add(node);
    }

    // Upper counter-rotating copper resonance ring with spore-bright nodes
    const ringUpperPivot = new THREE.Group();
    ringUpperPivot.position.set(0, 1.72, 0.0);
    body.add(ringUpperPivot);

    const ringUpper = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.036, 6, 18), copper);
    ringUpper.rotation.x = Math.PI / 2;
    ringUpper.rotation.z = 0.26;
    ringUpperPivot.add(ringUpper);

    for (const sz of [-0.44, 0.44]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), sporeBright);
        node.position.set(0, 0, sz);
        ringUpperPivot.add(node);
    }

    // Dark-steel emitter crown cradle
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.12, 8), darkSteel);
    crownBase.position.set(0, 1.98, 0.0);
    body.add(crownBase);

    // Glowing emerald-green / electric-cyan apex emitter bulb & corona crystal
    const emitterBulb = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), sporeGreen);
    emitterBulb.position.set(0, 2.24, 0.0);
    body.add(emitterBulb);

    const coronaCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), arcCyan);
    coronaCore.position.set(0, 2.24, 0.0);
    body.add(coronaCore);

    // Active-mode orbiting spore discharge nodules (kept compact inside headroom 3.0)
    const sporeCloud = new THREE.Group();
    sporeCloud.position.set(0, 2.24, 0.0);
    sporeCloud.visible = false;
    body.add(sporeCloud);

    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const n = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), i % 2 === 0 ? sporeBright : arcCyan);
        n.position.set(Math.cos(a) * 0.36, Math.sin(i * 1.5) * 0.10, Math.sin(a) * 0.36);
        sporeCloud.add(n);
    }

    // Scaffold, damage scorches, rubble (safe 2x2 scale)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.45, 788);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.24, 1.56, 0.14, 0.34, false],
        [-0.38, 0.92, 0.32, 0.40, true],
        [0.14, 0.54, 0.62, 0.34, true]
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
                            ringLowerPivot.rotation.y = phase * 0.5;
                            ringUpperPivot.rotation.y = -phase * 0.5;
                            coronaCore.rotation.y = phase;
                            emitterBulb.scale.setScalar(1.0 + Math.sin(phase) * 0.05);
                            sporeCloud.visible = false;
                            sporeGreen.emissiveIntensity = 1.4 + Math.sin(phase) * 0.35;
                            sporeBright.emissiveIntensity = 2.0 + Math.sin(phase) * 0.4;
                            arcCyan.emissiveIntensity = 1.45 + Math.sin(phase + 1.0) * 0.35;
                        } else if (mode === "active") {
                            ringLowerPivot.rotation.y = phase * 2.0;
                            ringUpperPivot.rotation.y = -phase * 2.0;
                            coronaCore.rotation.y = phase * 2.0;
                            emitterBulb.scale.setScalar(f % 2 === 0 ? 1.16 : 0.96);
                            sporeCloud.visible = true;
                            sporeCloud.rotation.y = phase * 1.5;
                            sporeCloud.scale.setScalar(0.95 + (f % 2) * 0.22);
                            sporeGreen.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.9;
                            sporeBright.emissiveIntensity = f % 2 === 1 ? 3.5 : 2.3;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 3.0 : 1.8;
                        } else {
                            ringLowerPivot.rotation.y = 0;
                            ringUpperPivot.rotation.y = 0;
                            emitterBulb.scale.setScalar(1.0);
                            sporeCloud.visible = false;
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
