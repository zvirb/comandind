/**
 * Faction C Arc Turret (GC-B10, sprite id `c-turret`, 1x1 tile).
 * DS02 Voltaic / GEC aesthetic: ivory & stone octagonal pedestal mounting a
 * burnished-copper and porcelain rotating Tesla arc-projector turret with
 * twin copper discharge prongs, pulsing electric-cyan orb, insulator rings,
 * and team-colored collar band & crest plate.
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 681, seamCount: 3, rivetDensity: 0.4 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 682, seamCount: 2, rivetDensity: 0.35 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 683, seamCount: 2, rivetDensity: 0.15 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 684, roughness: 0.32, metalness: 0.8 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 685, roughness: 0.52, metalness: 0.62 });

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.55);
    const arcBright = materials.createEmissiveMaterial("#C4F2FF", 2.4);
    const emissiveMats = [arcCyan, arcBright];
    const baseEmissiveIntensities = [1.55, 2.4];

    const root = new THREE.Group();

    // Exact 1x1 warm stone/parchment ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 680
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Octagonal ivory/stone armored pedestal base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.47, 0.40, 8), ivory);
    base.rotation.y = Math.PI / 8;
    base.position.set(0, 0.26, 0.0);
    body.add(base);

    // Copper trim plinth & team-colored octagonal collar band
    const lowerTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.08, 8), copper);
    lowerTrim.rotation.y = Math.PI / 8;
    lowerTrim.position.set(0, 0.46, 0.0);
    body.add(lowerTrim);

    const teamCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.41, 0.12, 8), copper);
    teamCollar.rotation.y = Math.PI / 8;
    teamCollar.position.set(0, 0.54, 0.0);
    markTeam(teamCollar);
    body.add(teamCollar);

    // Rotating porcelain & copper arc-projector turret head
    const turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.62, 0.0);
    body.add(turretPivot);

    // Rounded porcelain cupola housing
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.34, 10), porcelain);
    hull.position.set(0, 0.17, -0.05);
    turretPivot.add(hull);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), ivoryHi);
    cap.position.set(0, 0.34, -0.05);
    turretPivot.add(cap);

    // Team-colored dorsal crest plate
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.34), copper);
    crest.position.set(0, 0.50, -0.06);
    markTeam(crest);
    turretPivot.add(crest);

    // Rear copper capacitor coils flanking the cupola
    for (const sx of [-0.25, 0.25]) {
        const capCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.26, 8), copper);
        capCoil.position.set(sx, 0.22, -0.14);
        turretPivot.add(capCoil);
        const insRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 10), porcelain);
        insRing.rotation.x = Math.PI / 2;
        insRing.position.set(sx, 0.26, -0.14);
        turretPivot.add(insRing);
    }

    // Arc-projector barrel assembly (kept compact inside 1x1 64x122 frame)
    const emitterMount = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.20), darkSteel);
    emitterMount.position.set(0, 0.22, 0.18);
    turretPivot.add(emitterMount);

    // Central Tesla coil barrel with porcelain insulator rings
    const coilBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.34, 8), copper);
    coilBarrel.rotation.x = Math.PI / 2;
    coilBarrel.position.set(0, 0.22, 0.36);
    turretPivot.add(coilBarrel);

    for (const iz of [0.29, 0.39]) {
        const ins = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 6, 10), porcelain);
        ins.position.set(0, 0.22, iz);
        turretPivot.add(ins);
    }

    // Twin lateral copper focusing prongs framing the emitter orb
    for (const sx of [-0.11, 0.11]) {
        const prong = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.24), copper);
        prong.position.set(sx, 0.22, 0.48);
        turretPivot.add(prong);
    }

    // Pulsing electric-cyan discharge orb at barrel tip
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), arcCyan);
    orb.position.set(0, 0.22, 0.56);
    turretPivot.add(orb);

    // Compact active arc-discharge flash
    const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), arcBright);
    flash.position.set(0, 0.22, 0.64);
    flash.visible = false;
    turretPivot.add(flash);

    const sparkArc = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.035), arcBright);
    sparkArc.position.set(0, 0.22, 0.56);
    sparkArc.visible = false;
    turretPivot.add(sparkArc);

    // Overhead miniature dorsal arc node (subtle silhouette cue)
    const topNode = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), arcCyan);
    topNode.position.set(0, 0.60, -0.06);
    turretPivot.add(topNode);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.15, 688);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.10, 1.12, -0.02, 0.22, false],
        [-0.14, 0.68, 0.18, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 689);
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
                            turretPivot.rotation.y = Math.sin(phase) * 0.30;
                            arcCyan.emissiveIntensity = 1.35 + Math.sin(phase) * 0.4;
                            flash.visible = false;
                            sparkArc.visible = false;
                        } else if (mode === "active") {
                            turretPivot.rotation.y = Math.sin(phase) * 0.52;
                            flash.visible = f % 2 === 1;
                            sparkArc.visible = f % 2 === 0;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.5;
                            arcBright.emissiveIntensity = f % 2 === 1 ? 3.2 : 1.8;
                        } else {
                            turretPivot.rotation.y = 0;
                            flash.visible = false;
                            sparkArc.visible = false;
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
