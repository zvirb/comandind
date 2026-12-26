/**
 * Faction C Farmstead (GC-B18, sprite id `c-farm`, 3x3 tiles).
 * DS02 Voltaic / GEC aesthetic: exact 3x3 warm stone terrace compound featuring
 * an arched porcelain & ivory conservatory hall with copper arch ribs and a
 * copper-domed grain silo on the west/north side, terraced golden wheat beds
 * flanked by cyan electrostatic growth-coils & rotating copper irrigation arm
 * on the north-east, and a stone-and-copper fenced livestock paddock with trough
 * and cattle on the south-east.
 */
import {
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 721, seamCount: 3, rivetDensity: 0.38 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 722, seamCount: 2, rivetDensity: 0.32 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 723, seamCount: 2, rivetDensity: 0.12 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 724, roughness: 0.32, metalness: 0.8 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 725, roughness: 0.52, metalness: 0.62 });
    const warmGlass = materials.createGlassMaterial("#D8C27A");
    const soilMat = materials.createArmorMaterial("#4D3E2E", { seed: 726, seamCount: 1, rivetDensity: 0.0 });
    const wheatMat = materials.createArmorMaterial("#DFB64C", { seed: 727, seamCount: 2, rivetDensity: 0.0 });
    const wheatTipMat = materials.createArmorMaterial("#F2CF68", { seed: 728, seamCount: 1, rivetDensity: 0.0 });
    const penMat = materials.createArmorMaterial("#6E604A", { seed: 729, seamCount: 1, rivetDensity: 0.0 });
    const waterMat = materials.createGlassMaterial("#38BDF8");
    const hideLight = materials.createArmorMaterial("#E2DBD0", { seed: 730, seamCount: 0, rivetDensity: 0.0 });
    const hideBrown = materials.createArmorMaterial("#7A5236", { seed: 731, seamCount: 0, rivetDensity: 0.0 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.45);
    const mistCyan = materials.createEmissiveMaterial("#9CEAFF", 1.6);
    const emissiveMats = [arcCyan, mistCyan];
    const baseEmissiveIntensities = [1.45, 1.6];

    const root = new THREE.Group();

    // Exact 3x3 warm stone terrace compound plate (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 720
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // --- West side: Arched porcelain & ivory conservatory hall + copper-domed silo ---
    const barnX = -0.82;
    const barnZ = 0.24;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 2.34), ivory);
    plinth.position.set(barnX, 0.10, barnZ);
    body.add(plinth);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.62, 2.12), ivoryHi);
    hall.position.set(barnX, 0.48, barnZ);
    body.add(hall);

    // Barrel-vaulted porcelain roof with sunlit skylight & copper arch ribs
    const vaultGeo = new THREE.CylinderGeometry(0.49, 0.49, 2.10, 16, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.rotateY(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, porcelain);
    vault.position.set(barnX, 0.78, barnZ);
    body.add(vault);

    const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.88), warmGlass);
    skylight.position.set(barnX, 1.25, barnZ);
    body.add(skylight);

    for (const rz of [-0.76, -0.25, 0.25, 0.76]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.032, 6, 16, Math.PI), copper);
        rib.position.set(barnX, 0.78, barnZ + rz);
        body.add(rib);
    }

    // Team-colored conservatory side roof banners
    for (const sx of [-0.40, 0.40]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 1.88), copper);
        band.position.set(barnX + sx, 0.86, barnZ);
        markTeam(band);
        body.add(band);
    }

    // East-facing bay door & hazard header
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.84), darkSteel);
    bayDoor.position.set(barnX + 0.48, 0.39, barnZ + 0.24);
    body.add(bayDoor);

    const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.94), hazardMat);
    doorBar.position.set(barnX + 0.48, 0.65, barnZ + 0.24);
    body.add(doorBar);

    // Copper-domed grain silo on north-west corner
    const siloX = -0.84;
    const siloZ = -1.24;

    const siloBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.16, 14), ivory);
    siloBase.position.set(siloX, 0.10, siloZ);
    body.add(siloBase);

    const siloBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.12, 14), porcelain);
    siloBody.position.set(siloX, 0.72, siloZ);
    body.add(siloBody);

    const siloCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.15, 14), copper);
    siloCollar.position.set(siloX, 1.06, siloZ);
    markTeam(siloCollar);
    body.add(siloCollar);

    const siloDome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper);
    siloDome.position.set(siloX, 1.28, siloZ);
    body.add(siloDome);

    // Spinning copper weather-vane / turbine atop silo dome
    const vanePivot = new THREE.Group();
    vanePivot.position.set(siloX, 1.76, siloZ);
    body.add(vanePivot);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 8), darkSteel);
    vanePivot.add(hub);

    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.075), copper);
        arm.rotation.y = a;
        arm.position.set(Math.cos(a) * 0.18, 0.02, Math.sin(a) * 0.18);
        vanePivot.add(arm);
    }

    // --- North-east side: Terraced golden wheat beds & cyan growth-coils ---
    const plotX = 0.56;
    const plotZ = -0.82;

    const soilBed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 1.68), soilMat);
    soilBed.position.set(plotX, 0.07, plotZ);
    body.add(soilBed);

    for (let r = 0; r < 5; r++) {
        const rz = plotZ - 0.62 + r * 0.31;
        const row = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.18, 0.19), wheatMat);
        row.position.set(plotX, 0.19, rz);
        body.add(row);
        const crest = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.13), wheatTipMat);
        crest.position.set(plotX, 0.30, rz);
        body.add(crest);
    }

    // Twin corner cyan electrostatic growth-coils flanking the wheat beds
    for (const [cx, cz] of [[plotX - 0.68, plotZ - 0.72], [plotX + 0.68, plotZ - 0.72]]) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.54, 8), copper);
        stem.position.set(cx, 0.34, cz);
        body.add(stem);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), arcCyan);
        orb.position.set(cx, 0.64, cz);
        body.add(orb);
    }

    // Rotating copper irrigation arm over wheat plot
    const irrigationPivot = new THREE.Group();
    irrigationPivot.position.set(plotX, 0.44, plotZ);
    body.add(irrigationPivot);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.36, 8), copper);
    mast.position.set(0, -0.14, 0);
    irrigationPivot.add(mast);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.045, 0.055), copper);
    boom.position.set(0, 0.06, 0);
    irrigationPivot.add(boom);

    const mistNodes = [];
    for (const mx of [-0.52, -0.26, 0.26, 0.52]) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mistCyan);
        m.position.set(mx, 0.0, 0.0);
        m.visible = false;
        irrigationPivot.add(m);
        mistNodes.push(m);
    }

    // --- South-east side: Stone-and-copper fenced livestock paddock & cattle ---
    const penX = 0.56;
    const penZ = 0.94;

    const penFloor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.48), penMat);
    penFloor.position.set(penX, 0.06, penZ);
    body.add(penFloor);

    const posts = [
        [penX - 0.70, penZ - 0.70], [penX + 0.70, penZ - 0.70],
        [penX - 0.70, penZ + 0.70], [penX + 0.70, penZ + 0.70],
        [penX, penZ + 0.70], [penX + 0.70, penZ]
    ];
    for (const [fx, fz] of posts) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.30, 0.068), ivory);
        p.position.set(fx, 0.20, fz);
        body.add(p);
    }
    const rN = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), copper);
    rN.position.set(penX, 0.28, penZ - 0.70);
    body.add(rN);
    const rS = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), copper);
    rS.position.set(penX, 0.28, penZ + 0.70);
    body.add(rS);
    const rE = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.42), copper);
    rE.position.set(penX + 0.70, 0.28, penZ);
    body.add(rE);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.42), copper);
    rW.position.set(penX - 0.70, 0.28, penZ);
    body.add(rW);

    // Water trough
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.22), ivory);
    trough.position.set(penX + 0.20, 0.16, penZ - 0.44);
    body.add(trough);
    const water = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.16), waterMat);
    water.position.set(penX + 0.20, 0.23, penZ - 0.44);
    body.add(water);

    // Low porcelain shade shelter
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.48), porcelain);
    awning.position.set(penX + 0.40, 0.46, penZ + 0.44);
    body.add(awning);

    // Two stylized cattle figures
    const addCow = (cx, cz, rot, hideMat) => {
        const cow = new THREE.Group();
        cow.position.set(cx, 0.20, cz);
        cow.rotation.y = rot;
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.16), hideMat);
        cow.add(torso);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), hideMat);
        head.position.set(0.20, 0.05, 0);
        cow.add(head);
        body.add(cow);
    };
    addCow(penX - 0.20, penZ + 0.08, 0.35, hideLight);
    addCow(penX + 0.14, penZ + 0.18, -0.55, hideBrown);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.90, 738);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.80, 1.18, 0.20, 0.42, false],
        [0.44, 0.36, -0.64, 0.48, true],
        [-0.82, 1.38, -1.20, 0.38, true]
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
                            vanePivot.rotation.y = phase;
                            irrigationPivot.rotation.y = phase * 0.5;
                            arcCyan.emissiveIntensity = 1.2 + Math.sin(phase) * 0.4;
                            for (const m of mistNodes) m.visible = false;
                        } else if (mode === "active") {
                            vanePivot.rotation.y = phase * 2;
                            irrigationPivot.rotation.y = phase * 2;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.5;
                            for (let i = 0; i < mistNodes.length; i++) {
                                mistNodes[i].visible = (i + f) % 2 === 0;
                            }
                        } else {
                            vanePivot.rotation.y = 0;
                            irrigationPivot.rotation.y = 0;
                            for (const m of mistNodes) m.visible = false;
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
