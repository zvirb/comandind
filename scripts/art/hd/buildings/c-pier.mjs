/**
 * Faction C Pier (GC-B21, sprite id `c-pier`, 2x6 tiles, 4 shore facings).
 * DS02 Voltaic / GEC aesthetic: true isotropic tile coordinates inside `facingPivot`
 * under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) so all 4 shore directions
 * (0=water S, 1=water E, 2=water N, 3=water W) align cleanly to exact 2x6 / 6x2 tiles.
 * - Land rows (Z in [-3, -1]): warm stone shore abutment & domed porcelain harbour
 *   pavilion with team-colored copper terrace trim, amber/dark shore hazard curb.
 * - Water rows (Z in [-1, +3]): elevated porcelain-and-copper trussed vehicle deck
 *   on cylindrical porcelain/copper pilings so transparent water clearly shows
 *   between the piles, copper mooring bollards, cyan mooring beacons, magnetic
 *   copper tip loading crane.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 818, roughness: 0.48, metalness: 0.55 });
    const hw = w * 0.46;
    const hd = d * 0.47;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), steel);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.07, 0.07, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.07, 0.07);
    for (const hy of [0.35, h - 0.10]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, steel);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, steel);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const stone = materials.createArmorMaterial("#625F57", { seed, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#343940", { seed: seed + 1, roughness: 0.72, metalness: 0.35 });
    const chunks = [
        [-0.3, 0.16, -2.0, 0.9, 0.30, 0.9, 0.2, stone],
        [0.3, 0.12, -1.2, 0.8, 0.24, 0.7, -0.3, dark],
        [-0.4, 0.10, 0.2, 0.45, 0.20, 0.55, 0.1, stone],
        [0.4, 0.10, 1.4, 0.45, 0.20, 0.60, -0.2, dark],
        [0.0, 0.10, 2.3, 0.75, 0.18, 0.55, 0.35, stone]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 6, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 811, seamCount: 3, rivetDensity: 0.38 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 812, seamCount: 2, rivetDensity: 0.30 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 813, seamCount: 2, rivetDensity: 0.14 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 814, roughness: 0.30, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 815, roughness: 0.50, metalness: 0.64 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.7);
    const emissiveMats = [arcCyan];
    const baseEmissiveIntensities = [1.7];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- LAND ROWS (Z in [-3.0, -1.0]): Warm Stone Shore Abutment & Harbour Pavilion ---
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.34, 1.94), ivory);
    abutment.position.set(0, 0.17, -2.0);
    body.add(abutment);

    const approachStrip = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 1.88), porcelain);
    approachStrip.position.set(0.26, 0.37, -2.0);
    body.add(approachStrip);

    const shoreHazard = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.05, 0.16), hazardMat);
    shoreHazard.position.set(0, 0.36, -1.08);
    body.add(shoreHazard);

    // Domed porcelain harbour pavilion on land west flank
    const office = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 1.18), ivoryHi);
    office.position.set(-0.46, 0.60, -2.14);
    body.add(office);

    const officeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.10, 1.24), copper);
    officeTrim.position.set(-0.46, 0.88, -2.14);
    markTeam(officeTrim);
    body.add(officeTrim);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), porcelain);
    dome.position.set(-0.46, 0.92, -2.14);
    body.add(dome);

    const officeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.44), darkSteel);
    officeDoor.position.set(-0.04, 0.52, -2.14);
    body.add(officeDoor);

    // --- WATER ROWS (Z in [-1.0, +3.0]): Open-Piling Porcelain & Copper Deck ---
    const pileZs = [-0.62, 0.22, 1.06, 1.90, 2.70];
    for (const pz of pileZs) {
        for (const px of [-0.64, 0.64]) {
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.50, 10), porcelain);
            pile.position.set(px, 0.20, pz);
            body.add(pile);

            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 10), copper);
            collar.position.set(px, 0.34, pz);
            body.add(collar);
        }
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), copper);
        cross.position.set(0, 0.40, pz);
        body.add(cross);
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.10, 3.86), porcelain);
    deck.position.set(0, 0.46, 0.90);
    body.add(deck);

    for (const gx of [-0.71, 0.71]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 3.86), copper);
        girder.position.set(gx, 0.44, 0.90);
        body.add(girder);
    }

    const tipHazard = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.16), hazardMat);
    tipHazard.position.set(0, 0.53, 2.75);
    body.add(tipHazard);

    const headTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.58), copper);
    headTrim.position.set(0, 0.53, 2.24);
    markTeam(headTrim);
    body.add(headTrim);

    for (const bz of [-0.20, 0.64, 1.48, 2.48]) {
        for (const bx of [-0.62, 0.62]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.18, 8), copper);
            bollard.position.set(bx, 0.58, bz);
            body.add(bollard);
        }
    }

    // Copper magnetic loading crane near pier tip
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.18, 8), copper);
    craneBase.position.set(0.32, 0.58, 1.98);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(0.32, 0.68, 1.98);
    body.add(cranePivot);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.30), porcelain);
    cab.position.set(0, 0.14, 0);
    cranePivot.add(cab);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 1.06), copper);
    boom.position.set(0, 0.48, 0.38);
    boom.rotation.x = -0.34;
    cranePivot.add(boom);

    const magPod = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.12, 8), arcCyan);
    magPod.position.set(0, 0.32, 0.80);
    cranePivot.add(magPod);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), darkSteel);
    cable.position.set(0, 0.48, 0.80);
    cranePivot.add(cable);

    // Glowing electric-cyan mooring beacons at pier tip corners
    for (const bx of [-0.62, 0.62]) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.070, 10, 8), arcCyan);
        beacon.position.set(bx, 0.72, 2.72);
        body.add(beacon);
    }

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.25);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.46, 1.20, -2.14, 0.42, false],
        [0.0, 0.56, 0.45, 0.42, false],
        [0.0, 0.56, 1.95, 0.46, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 819);
    facingPivot.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames, facing = 0) {
            facingPivot.rotation.y = (facing || 0) * (Math.PI / 2);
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
                            cranePivot.rotation.y = -0.3 + Math.sin(phase) * 0.14;
                            arcCyan.emissiveIntensity = 1.35 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = -0.5 + Math.sin(phase) * 0.55;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.9 : 1.3;
                        } else {
                            cranePivot.rotation.y = -0.3;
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
