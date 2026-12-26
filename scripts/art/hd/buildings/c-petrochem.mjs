/**
 * Faction C Petrochemical Plant (GC-B19, sprite id `c-petrochem`, 3x3 tiles).
 * DS02 Voltaic / GEC aesthetic: exact 3x3 warm stone apron with perimeter
 * hazard curb and clean stone deck inset, vaulted porcelain chemical synthesis
 * conservatory (SW), twin copper-ribbed glowing violet `#C084FC` polymer
 * distillation vessels (NW), spherical catalytic reaction dome with copper
 * condenser coils & rotating stabilizer ring (E), copper synthesis piping,
 * and a north-east catalytic flare spire with violet-cyan discharge plume.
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 791, seamCount: 3, rivetDensity: 0.38 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 792, seamCount: 2, rivetDensity: 0.30 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 793, seamCount: 2, rivetDensity: 0.14 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 794, roughness: 0.30, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 795, roughness: 0.50, metalness: 0.64 });
    const deckMat = materials.createArmorMaterial("#5D5B54", { seed: 796, seamCount: 3, rivetDensity: 0.20 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const plasticsGlow = materials.createEmissiveMaterial("#C084FC", 1.65);
    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.7);
    const plumeBright = materials.createEmissiveMaterial("#E9D5FF", 2.6);
    const emissiveMats = [plasticsGlow, arcCyan, plumeBright];
    const baseEmissiveIntensities = [1.65, 1.7, 2.6];

    const root = new THREE.Group();

    // Exact 3x3 warm stone ground plate (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 790
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.242

    // Plinth, perimeter hazard curb, and clean warm-stone deck inset
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, fullD * 0.84), ivory);
    plinth.position.set(0, 0.10, 0.0);
    body.add(plinth);

    const hazardApron = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.04, fullD * 0.86), hazardMat);
    hazardApron.position.set(0, 0.18, 0.0);
    body.add(hazardApron);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.05, fullD * 0.78), deckMat);
    deck.position.set(0, 0.19, 0.0);
    body.add(deck);

    // --- South-West Vaulted Porcelain Synthesis Conservatory ---
    const hallBase = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.56, 1.24), ivoryHi);
    hallBase.position.set(-0.62, 0.46, 0.90);
    body.add(hallBase);

    // Barrel-vault roof: rotate geometry directly so half-cylinder runs along Z with arch facing +Y
    const vaultGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.18, 16, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.rotateY(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, porcelain);
    vault.position.set(-0.62, 0.72, 0.90);
    body.add(vault);

    // Team-colored copper terrace trim band & vault crest collar
    const hallTrim = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.12, 1.30), copper);
    hallTrim.position.set(-0.62, 0.70, 0.90);
    markTeam(hallTrim);
    body.add(hallTrim);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.10), darkSteel);
    door.position.set(-0.62, 0.38, 1.52);
    body.add(door);

    const hallGlow = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.08), arcCyan);
    hallGlow.position.set(-0.62, 0.62, 1.54);
    body.add(hallGlow);

    // --- North-West Twin Copper-Ribbed Polymer Distillation Vessels ---
    const vesselSpecs = [
        [-0.90, -0.78, 0.28, 1.82],
        [-0.28, -0.96, 0.23, 1.58]
    ];
    for (const [vx, vz, rad, h] of vesselSpecs) {
        const core = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.88, rad * 0.92, h, 14), plasticsGlow);
        core.position.set(vx, 0.20 + h / 2, vz);
        body.add(core);

        // 4 vertical copper cage ribs around each vessel
        for (let r = 0; r < 4; r++) {
            const a = (r / 4) * Math.PI * 2;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.055, h + 0.06, 0.055), copper);
            rib.position.set(vx + Math.cos(a) * rad, 0.20 + h / 2, vz + Math.sin(a) * rad);
            body.add(rib);
        }

        // Porcelain insulator collar rings
        for (const frac of [0.28, 0.58, 0.86]) {
            const collar = new THREE.Mesh(new THREE.TorusGeometry(rad + 0.04, 0.042, 6, 16), porcelain);
            collar.rotation.x = Math.PI / 2;
            collar.position.set(vx, 0.20 + h * frac, vz);
            body.add(collar);
        }

        // Team-colored copper dome cap
        const cap = new THREE.Mesh(new THREE.SphereGeometry(rad + 0.02, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper);
        cap.position.set(vx, 0.20 + h, vz);
        markTeam(cap);
        body.add(cap);
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.30), copper);
    bridge.position.set(-0.59, 1.48, -0.86);
    body.add(bridge);

    // --- East Spherical Catalytic Reaction Dome with Rotating Copper Condenser Ring ---
    const domeX = 0.72;
    const domeZ = 0.22;
    const domePed = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.26, 8), ivory);
    domePed.position.set(domeX, 0.32, domeZ);
    body.add(domePed);

    const domeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.12, 8), copper);
    domeCollar.position.set(domeX, 0.50, domeZ);
    markTeam(domeCollar);
    body.add(domeCollar);

    const reactionSphere = new THREE.Mesh(new THREE.SphereGeometry(0.40, 16, 12), porcelain);
    reactionSphere.position.set(domeX, 0.84, domeZ);
    body.add(reactionSphere);

    const eqGlow = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.042, 6, 18), plasticsGlow);
    eqGlow.rotation.x = Math.PI / 2;
    eqGlow.position.set(domeX, 0.84, domeZ);
    body.add(eqGlow);

    // Rotating copper condenser ring orbiting the reaction dome
    const ringPivot = new THREE.Group();
    ringPivot.position.set(domeX, 0.84, domeZ);
    body.add(ringPivot);

    const condRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.036, 6, 20), copper);
    condRing.rotation.x = Math.PI / 2;
    condRing.rotation.y = 0.34;
    ringPivot.add(condRing);

    for (const sx of [-0.54, 0.54]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), arcCyan);
        node.position.set(sx, 0, 0);
        ringPivot.add(node);
    }

    // Secondary SE polymer condenser sphere
    const seX = 0.72;
    const seZ = 1.12;
    for (let l = 0; l < 4; l++) {
        const a = (l / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.48, 6), copper);
        leg.position.set(seX + Math.cos(a) * 0.26, 0.40, seZ + Math.sin(a) * 0.26);
        body.add(leg);
    }
    const seSphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), porcelain);
    seSphere.position.set(seX, 0.72, seZ);
    body.add(seSphere);

    const seBand = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.042, 6, 16), copper);
    seBand.rotation.x = Math.PI / 2;
    seBand.position.set(seX, 0.72, seZ);
    markTeam(seBand);
    body.add(seBand);

    const seGauge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, 0.10), plasticsGlow);
    seGauge.position.set(seX, 0.74, seZ + 0.34);
    body.add(seGauge);

    // --- Copper Condenser Piping Manifold ---
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.080, 1.72, 8), copper);
    mainPipe.rotation.z = Math.PI / 2;
    mainPipe.position.set(-0.08, 0.98, -0.34);
    body.add(mainPipe);

    const dropPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 1.48, 8), copper);
    dropPipe.rotation.x = Math.PI / 2;
    dropPipe.position.set(0.72, 0.98, 0.38);
    body.add(dropPipe);

    const flowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.18, 10), arcCyan);
    flowRing.rotation.z = Math.PI / 2;
    flowRing.position.set(0.18, 0.98, -0.34);
    body.add(flowRing);

    // --- North-East Copper Catalytic Flare Spire (comfortably inside headroom 2.6) ---
    const flareX = 0.84;
    const flareZ = -0.98;
    const stackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 0.28, 6), porcelain);
    stackBase.position.set(flareX, 0.30, flareZ);
    body.add(stackBase);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 1.66, 10), copper);
    stack.position.set(flareX, 1.24, flareZ);
    body.add(stack);

    for (const iy of [0.88, 1.38, 1.82]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 12), porcelain);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(flareX, iy, flareZ);
        body.add(ring);
    }

    const plumeGroup = new THREE.Group();
    plumeGroup.position.set(flareX, 2.12, flareZ);
    body.add(plumeGroup);

    const plumeOuter = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 8), arcCyan);
    plumeOuter.position.set(0, 0.20, 0);
    plumeGroup.add(plumeOuter);

    const plumeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), plumeBright);
    plumeCore.position.set(0, 0.14, 0);
    plumeGroup.add(plumeCore);

    // Scaffold, damage scorches, rubble (safe 3x3 scale)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 798);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.62, 1.18, 0.90, 0.44, false],
        [0.72, 1.22, 0.22, 0.40, false],
        [-0.90, 1.98, -0.78, 0.36, true],
        [0.72, 1.08, 1.12, 0.42, true]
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
                            ringPivot.rotation.y = phase * 0.5;
                            plumeGroup.visible = true;
                            plumeGroup.scale.set(0.75, 0.72 + Math.sin(phase) * 0.14, 0.75);
                            plasticsGlow.emissiveIntensity = 1.35 + Math.sin(phase) * 0.3;
                            arcCyan.emissiveIntensity = 1.4 + Math.sin(phase + 0.8) * 0.3;
                        } else if (mode === "active") {
                            ringPivot.rotation.y = phase * 2.0;
                            plumeGroup.visible = true;
                            plumeGroup.scale.set(1.06, f % 2 === 0 ? 1.22 : 0.96, 1.06);
                            plasticsGlow.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.7;
                            arcCyan.emissiveIntensity = f % 2 === 1 ? 2.8 : 1.8;
                            plumeBright.emissiveIntensity = f % 2 === 0 ? 3.5 : 2.3;
                        } else {
                            ringPivot.rotation.y = 0;
                            plumeGroup.visible = false;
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
