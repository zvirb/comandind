/**
 * Faction C Resonance Storm Spire (GC-B14, sprite id `c-superweapon`, 3x3 tiles).
 * DS02 Voltaic / GEC aesthetic: monumental 3x3 ivory & porcelain hexagonal
 * capacitor citadel with 3 radial copper grounding pylons, south hazard entrance,
 * team-colored terrace armor shields & collar rings, supporting a towering
 * central copper & porcelain Tesla resonance spire with counter-rotating
 * induction rings and an electric-cyan storm sphere at its apex.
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

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 711, seamCount: 3, rivetDensity: 0.42 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 712, seamCount: 3, rivetDensity: 0.36 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 713, seamCount: 2, rivetDensity: 0.15 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 714, roughness: 0.30, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 715, roughness: 0.50, metalness: 0.65 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.75);
    const arcBright = materials.createEmissiveMaterial("#D0F6FF", 2.7);
    const pylonCyan = materials.createEmissiveMaterial("#4CD4FF", 1.6);
    const emissiveMats = [arcCyan, arcBright, pylonCyan];
    const baseEmissiveIntensities = [1.75, 2.7, 1.6];

    const root = new THREE.Group();

    // Exact 3x3 warm stone/parchment ground plate (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 710
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.242

    // Monumental hexagonal ivory capacitor citadel plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.48, 0.34, 6), ivory);
    plinth.position.set(0, 0.20, 0.0);
    body.add(plinth);

    // Recessed copper conduit moat ring
    const moatRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.075, 6, 18), copper);
    moatRing.rotation.x = Math.PI / 2;
    moatRing.position.set(0, 0.38, 0.0);
    body.add(moatRing);

    // Stepped porcelain capacitor tier
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.12, 0.42, 6), porcelain);
    tier2.position.set(0, 0.56, 0.0);
    body.add(tier2);

    // Team-colored hexagonal collar ring around the base of the spire
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.90, 0.16, 6), copper);
    collar.position.set(0, 0.80, 0.0);
    markTeam(collar);
    body.add(collar);

    // South entrance annex & hazard bar
    const entry = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.48, 0.72), ivoryHi);
    entry.position.set(0, 0.32, fullD * 0.34);
    body.add(entry);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.10), darkSteel);
    door.position.set(0, 0.28, fullD * 0.34 + 0.36);
    body.add(door);

    const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.12), hazardMat);
    hazardBar.position.set(0, 0.48, fullD * 0.34 + 0.36);
    body.add(hazardBar);

    const entryShield = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.09, 0.54), copper);
    entryShield.position.set(0, 0.58, fullD * 0.33);
    markTeam(entryShield);
    body.add(entryShield);

    // Three radial copper grounding pylons flanking the central spire
    const pylonOrbs = [];
    const arcBridges = [];
    const apexPos = new THREE.Vector3(0, 2.52, 0);

    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(a) * 1.12;
        const pz = Math.sin(a) * 1.12;

        // Grounding pylon terrace pedestal
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.28, 6), ivoryHi);
        pad.position.set(px, 0.30, pz);
        body.add(pad);

        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.10, 6), copper);
        shield.position.set(px, 0.46, pz);
        markTeam(shield);
        body.add(shield);

        // Angled copper grounding tower leaning slightly outward
        const stemPivot = new THREE.Group();
        stemPivot.position.set(px, 0.50, pz);
        body.add(stemPivot);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.15, 1.06, 8), copper);
        stem.position.set(0, 0.52, 0);
        stemPivot.add(stem);

        for (const iy of [0.34, 0.62, 0.88]) {
            const ins = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 12), porcelain);
            ins.rotation.x = Math.PI / 2;
            ins.position.set(0, iy, 0);
            stemPivot.add(ins);
        }

        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), pylonCyan);
        orb.position.set(0, 1.12, 0);
        stemPivot.add(orb);
        pylonOrbs.push(orb);

        // Active radial electric arc bridge connecting pylon orb to central apex sphere
        const start = new THREE.Vector3(px, 1.62, pz);
        const dir = new THREE.Vector3().subVectors(apexPos, start);
        const len = dir.length();
        const mid = new THREE.Vector3().addVectors(start, apexPos).multiplyScalar(0.5);

        const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, len, 6), arcBright);
        bridge.position.copy(mid);
        bridge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        bridge.visible = false;
        body.add(bridge);
        arcBridges.push(bridge);
    }

    // Towering central copper & porcelain Tesla resonance spire
    const spireCore = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 1.56, 12), copper);
    spireCore.position.set(0, 1.58, 0.0);
    body.add(spireCore);

    for (const [iy, r] of [[1.10, 0.52], [1.46, 0.42], [1.80, 0.34], [2.10, 0.28]]) {
        const ins = new THREE.Mesh(new THREE.TorusGeometry(r, 0.048, 8, 18), porcelain);
        ins.rotation.x = Math.PI / 2;
        ins.position.set(0, iy, 0.0);
        body.add(ins);
    }

    // Lower counter-rotating copper induction ring
    const ringLowerPivot = new THREE.Group();
    ringLowerPivot.position.set(0, 1.48, 0.0);
    body.add(ringLowerPivot);

    const ringLower = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.048, 6, 20), copper);
    ringLower.rotation.x = Math.PI / 2;
    ringLower.rotation.y = 0.22;
    ringLowerPivot.add(ringLower);

    for (const sx of [-0.68, 0.68]) {
        const n = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), arcCyan);
        n.position.set(sx, 0.0, 0.0);
        ringLowerPivot.add(n);
    }

    // Upper counter-rotating copper induction ring
    const ringUpperPivot = new THREE.Group();
    ringUpperPivot.position.set(0, 1.98, 0.0);
    body.add(ringUpperPivot);

    const ringUpper = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.042, 6, 18), copper);
    ringUpper.rotation.x = Math.PI / 2;
    ringUpper.rotation.z = 0.28;
    ringUpperPivot.add(ringUpper);

    for (const sz of [-0.50, 0.50]) {
        const n = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), arcBright);
        n.position.set(0.0, 0.0, sz);
        ringUpperPivot.add(n);
    }

    // Bright electric-cyan storm sphere at the spire apex (comfortably below headroom 3.0)
    const apexSphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), arcCyan);
    apexSphere.position.set(0, 2.52, 0.0);
    body.add(apexSphere);

    const apexCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), arcBright);
    apexCore.position.set(0, 2.52, 0.0);
    body.add(apexCore);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.75, 718);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.44, 1.48, 0.14, 0.46, false],
        [-0.70, 0.86, 0.48, 0.50, true],
        [0.14, 0.62, 1.32, 0.42, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 449);
    rubble.scale.set(0.92, 0.92, 0.90);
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
                            apexCore.rotation.y = phase;
                            arcCyan.emissiveIntensity = 1.45 + Math.sin(phase) * 0.45;
                            pylonCyan.emissiveIntensity = 1.2 + Math.sin(phase) * 0.4;
                            for (const b of arcBridges) b.visible = false;
                        } else if (mode === "active") {
                            ringLowerPivot.rotation.y = phase * 2.0;
                            ringUpperPivot.rotation.y = -phase * 2.0;
                            apexCore.rotation.y = phase * 2.0;
                            apexSphere.scale.setScalar(f % 2 === 0 ? 1.15 : 0.95);
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.9;
                            arcBright.emissiveIntensity = f % 2 === 1 ? 3.5 : 2.2;
                            pylonCyan.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.8;
                            for (let i = 0; i < arcBridges.length; i++) {
                                arcBridges[i].visible = true;
                                arcBridges[i].scale.set(f % 2 === i % 2 ? 1.25 : 0.65, 1.0, f % 2 === i % 2 ? 1.25 : 0.65);
                            }
                        } else {
                            ringLowerPivot.rotation.y = 0;
                            ringUpperPivot.rotation.y = 0;
                            apexSphere.scale.setScalar(1.0);
                            for (const b of arcBridges) b.visible = false;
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
