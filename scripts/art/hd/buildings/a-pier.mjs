/**
 * Faction A Pier (GA-B21, sprite id `a-pier`, 2x6 tiles, 4 shore facings).
 * DS02 UNCC aesthetic: true isotropic tile coordinates inside `facingPivot`
 * under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) so all 4 shore directions
 * (0=water S, 1=water E, 2=water N, 3=water W) align cleanly to exact 2x6 / 6x2 tiles.
 * - Land rows (Z in [-3, -1]): concrete shore abutment, vehicle approach ramp,
 *   sandy-gold harbourmaster booth with team-colored roof, hazard edge strip.
 * - Water rows (Z in [-1, +3]): elevated timber/steel vehicle deck on open
 *   paired pilings so transparent water clearly shows between the piles,
 *   steel mooring bollards, team pier-head trim, swiveling tip loading crane.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 508, roughness: 0.48, metalness: 0.55 });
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
    const concrete = materials.createArmorMaterial("#4A4C4E", { seed, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#2B2E33", { seed: seed + 1, roughness: 0.72, metalness: 0.35 });
    const chunks = [
        [-0.3, 0.16, -2.0, 0.9, 0.30, 0.9, 0.2, concrete],
        [0.3, 0.12, -1.2, 0.8, 0.24, 0.7, -0.3, dark],
        [-0.4, 0.10, 0.2, 0.45, 0.20, 0.55, 0.1, concrete],
        [0.4, 0.10, 1.4, 0.45, 0.20, 0.60, -0.2, dark],
        [0.0, 0.10, 2.3, 0.75, 0.18, 0.55, 0.35, concrete]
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7A7B74", { seed: 501, seamCount: 3, rivetDensity: 0.20 });
    const deckTimber = materials.createArmorMaterial("#6E5D47", { seed: 502, seamCount: 4, rivetDensity: 0.08 });
    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 503, seamCount: 2, rivetDensity: 0.6 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 504, seamCount: 2, rivetDensity: 0.5 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 505, roughness: 0.54, metalness: 0.62 });
    const pilingMat = materials.createMetalMaterial("#3A352E", { seed: 506, roughness: 0.76, metalness: 0.24 });
    const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");

    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.5);
    const emissiveMats = [beaconAmber];
    const baseEmissiveIntensities = [1.5];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- LAND ROWS (Z in [-3.0, -1.0]): Concrete Shore Abutment & Harbour Office ---
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.34, 1.94), concrete);
    abutment.position.set(0, 0.17, -2.0);
    body.add(abutment);

    const approachStrip = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 1.88), deckTimber);
    approachStrip.position.set(0.26, 0.37, -2.0);
    body.add(approachStrip);

    const shoreHazard = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.05, 0.16), hazardMat);
    shoreHazard.position.set(0, 0.36, -1.08);
    body.add(shoreHazard);

    // Compact UNCC harbourmaster / cargo office on land west flank
    const office = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 1.18), armorPrimary);
    office.position.set(-0.46, 0.68, -2.14);
    body.add(office);

    const officeRoof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.06), armorHighlight);
    officeRoof.position.set(-0.46, 1.08, -2.14);
    markTeam(officeRoof);
    body.add(officeRoof);

    const officeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.38, 0.44), darkSteel);
    officeDoor.position.set(-0.04, 0.54, -2.14);
    body.add(officeDoor);

    // --- WATER ROWS (Z in [-1.0, +3.0]): Open-Piling Elevated Vehicle Deck ---
    // Paired vertical pilings with wide open water gaps between them
    const pileZs = [-0.62, 0.22, 1.06, 1.90, 2.70];
    for (const pz of pileZs) {
        for (const px of [-0.64, 0.64]) {
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.50, 8), pilingMat);
            pile.position.set(px, 0.20, pz);
            body.add(pile);
        }
        // Horizontal cross-beam directly under elevated deck
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), darkSteel);
        cross.position.set(0, 0.40, pz);
        body.add(cross);
    }

    // Elevated vehicle driving deck (narrower than 2 tiles so piles & open water read clearly!)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.10, 3.86), deckTimber);
    deck.position.set(0, 0.46, 0.90);
    body.add(deck);

    // Longitudinal side steel girders
    for (const gx of [-0.71, 0.71]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 3.86), darkSteel);
        girder.position.set(gx, 0.44, 0.90);
        body.add(girder);
    }

    // Hazard curb at seaward tip
    const tipHazard = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.16), hazardMat);
    tipHazard.position.set(0, 0.53, 2.75);
    body.add(tipHazard);

    // Team-colored pier-head deck trim
    const headTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.58), armorHighlight);
    headTrim.position.set(0, 0.53, 2.24);
    markTeam(headTrim);
    body.add(headTrim);

    // Steel mooring bollards along both sides
    for (const bz of [-0.20, 0.64, 1.48, 2.48]) {
        for (const bx of [-0.62, 0.62]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.18, 6), darkSteel);
            bollard.position.set(bx, 0.58, bz);
            body.add(bollard);
        }
    }

    // Small swiveling UNCC cargo loading crane near pier tip
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.18, 8), darkSteel);
    craneBase.position.set(0.32, 0.58, 1.98);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(0.32, 0.68, 1.98);
    body.add(cranePivot);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.30), armorPrimary);
    cab.position.set(0, 0.14, 0);
    cranePivot.add(cab);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 1.06), hazardMat);
    boom.position.set(0, 0.48, 0.38);
    boom.rotation.x = -0.34;
    cranePivot.add(boom);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), darkSteel);
    cable.position.set(0, 0.46, 0.80);
    cranePivot.add(cable);

    // Amber mooring beacons at pier tip corners
    for (const bx of [-0.62, 0.62]) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), beaconAmber);
        beacon.position.set(bx, 0.72, 2.72);
        body.add(beacon);
    }

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.25);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.46, 1.18, -2.14, 0.42, false],
        [0.0, 0.56, 0.45, 0.42, false],
        [0.0, 0.56, 1.95, 0.46, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 509);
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
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = -0.5 + Math.sin(phase) * 0.55;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.85;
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
