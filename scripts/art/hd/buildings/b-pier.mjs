/**
 * Faction B Pier (GB-B21, sprite id `b-pier`, 2x6 tiles, 4 shore facings).
 * DS02 NALF aesthetic: true isotropic tile coordinates inside `facingPivot`
 * under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) so all 4 shore directions
 * (0=water S, 1=water E, 2=water N, 3=water W) align cleanly to exact 2x6 / 6x2 tiles.
 * - Mirrored shore layout vs `a-pier`: obsidian shore abutment & angular cargo
 *   bunker on East flank with team-colored crimson roof & orange/black hazard curb.
 * - Water rows: elevated dark-steel vehicle deck on heavy open steel pilings so
 *   transparent water clearly shows between the piles, mooring bollards, crimson
 *   beacons, hydraulic tip loading crane on West side.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 708, roughness: 0.48, metalness: 0.55 });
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
    const armor = materials.createArmorMaterial("#3B3E44", { seed, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#22252A", { seed: seed + 1, roughness: 0.72, metalness: 0.35 });
    const chunks = [
        [0.3, 0.16, -2.0, 0.9, 0.30, 0.9, -0.2, armor],
        [-0.3, 0.12, -1.2, 0.8, 0.24, 0.7, 0.3, dark],
        [0.4, 0.10, 0.2, 0.45, 0.20, 0.55, -0.1, armor],
        [-0.4, 0.10, 1.4, 0.45, 0.20, 0.60, 0.2, dark],
        [0.0, 0.10, 2.3, 0.75, 0.18, 0.55, -0.35, armor]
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
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 701, seamCount: 3, rivetDensity: 0.7 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 702, seamCount: 3, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 703, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 704, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 705, roughness: 0.36, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 706, roughness: 0.52, metalness: 0.64 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const beaconRed = materials.createEmissiveMaterial("#FF3322", 1.6);
    const emissiveMats = [beaconRed];
    const baseEmissiveIntensities = [1.6];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- LAND ROWS (Z in [-3.0, -1.0]): Obsidian Shore Abutment & Cargo Bunker ---
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.34, 1.94), armorDark);
    abutment.position.set(0, 0.17, -2.0);
    body.add(abutment);

    const approachStrip = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 1.88), armorPrimary);
    approachStrip.position.set(-0.26, 0.37, -2.0);
    body.add(approachStrip);

    const shoreHazard = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.05, 0.16), hazardMat);
    shoreHazard.position.set(0, 0.36, -1.08);
    body.add(shoreHazard);

    // Angular NALF cargo bunker on land east flank
    const office = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.64, 1.18), armorPrimary);
    office.position.set(0.46, 0.66, -2.14);
    body.add(office);

    const officeBevel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 1.08), armorHighlight);
    officeBevel.position.set(0.46, 1.02, -2.14);
    body.add(officeBevel);

    const officeRoof = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.96), crimson);
    officeRoof.position.set(0.46, 1.10, -2.14);
    markTeam(officeRoof);
    body.add(officeRoof);

    const officeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.44), darkSteel);
    officeDoor.position.set(0.04, 0.52, -2.14);
    body.add(officeDoor);

    // --- WATER ROWS (Z in [-1.0, +3.0]): Open-Piling Dark Steel Vehicle Deck ---
    const pileZs = [-0.62, 0.22, 1.06, 1.90, 2.70];
    for (const pz of pileZs) {
        for (const px of [-0.64, 0.64]) {
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.50, 6), darkSteel);
            pile.position.set(px, 0.20, pz);
            body.add(pile);
        }
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), metal);
        cross.position.set(0, 0.40, pz);
        body.add(cross);
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.10, 3.86), armorPrimary);
    deck.position.set(0, 0.46, 0.90);
    body.add(deck);

    for (const gx of [-0.71, 0.71]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 3.86), armorDark);
        girder.position.set(gx, 0.44, 0.90);
        body.add(girder);
    }

    const tipHazard = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.16), hazardMat);
    tipHazard.position.set(0, 0.53, 2.75);
    body.add(tipHazard);

    const headTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.58), crimson);
    headTrim.position.set(0, 0.53, 2.24);
    markTeam(headTrim);
    body.add(headTrim);

    for (const bz of [-0.20, 0.64, 1.48, 2.48]) {
        for (const bx of [-0.62, 0.62]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.18, 6), darkSteel);
            bollard.position.set(bx, 0.58, bz);
            body.add(bollard);
        }
    }

    // Hydraulic tip crane on West side
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.18, 6), darkSteel);
    craneBase.position.set(-0.32, 0.58, 1.98);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(-0.32, 0.68, 1.98);
    body.add(cranePivot);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.30), armorHighlight);
    cab.position.set(0, 0.14, 0);
    cranePivot.add(cab);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 1.06), metal);
    boom.position.set(0, 0.48, 0.38);
    boom.rotation.x = -0.34;
    cranePivot.add(boom);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), darkSteel);
    cable.position.set(0, 0.46, 0.80);
    cranePivot.add(cable);

    for (const bx of [-0.62, 0.62]) {
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), beaconRed);
        beacon.position.set(bx, 0.72, 2.72);
        body.add(beacon);
    }

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.25);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.46, 1.20, -2.14, 0.42, false],
        [0.0, 0.56, 0.45, 0.42, false],
        [0.0, 0.56, 1.95, 0.46, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 709);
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
                            cranePivot.rotation.y = 0.3 + Math.sin(phase) * 0.14;
                            beaconRed.emissiveIntensity = 1.25 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = 0.5 + Math.sin(phase) * 0.55;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.8 : 0.9;
                        } else {
                            cranePivot.rotation.y = 0.3;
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
