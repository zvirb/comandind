/**
 * Faction A Naval Yard (GA-B20, sprite id `a-naval-yard`, 6x4 tiles, 4 shore facings).
 * DS02 UNCC aesthetic: built in true isotropic tile units inside `facingPivot`
 * under an outer `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) so all 4 cardinal
 * shore directions (0=water S, 1=water E, 2=water N, 3=water W) align cleanly
 * with exact 6x4 / 4x6 grid tiles.
 * - Shore rows (Z in [-2, 0]): reinforced concrete quay, sandy-gold fabrication
 *   hall & machine shop with team-colored roofs, hazard quay curb, swinging
 *   dockyard gantry crane.
 * - Water rows (Z in [0, +2]): twin armored finger piers framing an open
 *   transparent wet-dock slipway, cradle rails, docked gunboat hull under repair
 *   with animated welding sparks.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 498, roughness: 0.48, metalness: 0.55 });
    const hw = w * 0.47;
    const hd = d * 0.46;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, h, 0.10), steel);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.08, 0.08, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.08, 0.08);
    for (const hy of [0.35, h - 0.12]) {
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
    const concrete = materials.createArmorMaterial("#484A4C", { seed, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#2B2E33", { seed: seed + 1, roughness: 0.72, metalness: 0.35 });
    const chunks = [
        [-1.8, 0.14, -1.0, 1.0, 0.28, 0.85, 0.2, concrete],
        [-0.4, 0.22, -0.9, 1.2, 0.42, 0.90, -0.3, dark],
        [1.3, 0.18, -1.0, 1.1, 0.34, 0.88, 0.4, concrete],
        [-2.4, 0.10, 0.8, 0.65, 0.18, 0.95, 0.1, concrete],
        [2.4, 0.10, 0.8, 0.65, 0.18, 0.95, -0.15, dark],
        [0.0, 0.12, 0.85, 0.95, 0.18, 0.55, 0.25, dark]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 6, heightTiles = 4, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7A7B74", { seed: 491, seamCount: 4, rivetDensity: 0.22 });
    const concreteDark = materials.createArmorMaterial("#4C4F52", { seed: 492, seamCount: 3, rivetDensity: 0.18 });
    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 493, seamCount: 3, rivetDensity: 0.68 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 494, seamCount: 3, rivetDensity: 0.58 });
    const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 495, seamCount: 3, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 496, roughness: 0.42, metalness: 0.70 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 497, roughness: 0.56, metalness: 0.60 });
    const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");

    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.5);
    const sparkCore = materials.createEmissiveMaterial("#FFF4C2", 3.4);
    const sparkOrange = materials.createEmissiveMaterial("#FF8818", 2.6);
    const emissiveMats = [beaconAmber, sparkCore, sparkOrange];
    const baseEmissiveIntensities = [1.5, 3.4, 2.6];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- SHORE HALF (Z in [-2.0, 0.0]): Concrete Quay & Shipyard Halls ---
    const quay = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.22, 1.96), concrete);
    quay.position.set(0, 0.11, -1.0);
    body.add(quay);

    const quayWall = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.14, 0.14), concreteDark);
    quayWall.position.set(0, 0.07, -0.02);
    body.add(quayWall);

    const quayHazard = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.05, 0.18), hazardMat);
    quayHazard.position.set(0, 0.23, -0.09);
    body.add(quayHazard);

    // Main West Shipyard Fabrication Hall
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(2.40, 1.05, 1.38), armorPrimary);
    mainHall.position.set(-1.35, 0.72, -1.16);
    body.add(mainHall);

    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 1.24), armorHighlight);
    mainRoof.position.set(-1.35, 1.30, -1.16);
    markTeam(mainRoof);
    body.add(mainRoof);

    // Tall bay door opening toward wet-dock slipway
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.74, 0.10), darkSteel);
    bayDoor.position.set(-1.35, 0.56, -0.46);
    body.add(bayDoor);

    // East Marine Workshop & Command Tower
    const eastShop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.76, 1.22), armorMid);
    eastShop.position.set(1.62, 0.58, -1.18);
    body.add(eastShop);

    const shopRoof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 1.10), armorHighlight);
    shopRoof.position.set(1.62, 1.00, -1.18);
    markTeam(shopRoof);
    body.add(shopRoof);

    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.68, 6), darkSteel);
    radarMast.position.set(2.04, 1.38, -1.36);
    body.add(radarMast);

    const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), beaconAmber);
    towerBeacon.position.set(2.04, 1.76, -1.36);
    body.add(towerBeacon);

    // --- Heavy Rotating Dockyard Gantry Crane (center quay) ---
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.24, 8), darkSteel);
    craneBase.position.set(0.36, 0.32, -0.58);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(0.36, 0.44, -0.58);
    body.add(cranePivot);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.46), armorPrimary);
    cab.position.set(0, 0.22, 0);
    cranePivot.add(cab);

    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.85), hazardMat);
    jib.position.set(0, 0.78, 0.72);
    jib.rotation.x = -0.32;
    cranePivot.add(jib);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6), darkSteel);
    cable.position.set(0, 0.76, 1.48);
    cranePivot.add(cable);

    // --- WATER HALF (Z in [0.0, +2.0]): Twin Finger Piers & Open Slipway ---
    for (const sx of [-2.48, 2.48]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.94), concrete);
        pier.position.set(sx, 0.11, 0.96);
        body.add(pier);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.16), hazardMat);
        trim.position.set(sx, 0.23, 1.86);
        body.add(trim);

        // Team-colored pier head stripe
        const headStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.48), armorHighlight);
        headStripe.position.set(sx, 0.24, 1.48);
        markTeam(headStripe);
        body.add(headStripe);

        // Steel mooring bollards along each finger pier
        for (const bz of [0.38, 1.00, 1.62]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 6), darkSteel);
            bollard.position.set(sx + (sx > 0 ? -0.26 : 0.26), 0.30, bz);
            body.add(bollard);
        }

        // Submerged inner slipway fender rail leaving open center water transparent!
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 1.84), metal);
        fender.position.set(sx + (sx > 0 ? -0.44 : 0.44), 0.08, 0.94);
        body.add(fender);
    }

    // --- Docked Damaged UNCC Gunboat Hull Inside Open Wet-Dock Slipway ---
    const ship = new THREE.Group();
    ship.position.set(-0.24, 0.08, 0.80);
    body.add(ship);

    // Slipway cradle cross-beams right under hull
    for (const cz of [-0.36, 0.36]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.10), darkSteel);
        beam.position.set(0, 0.03, cz);
        ship.add(beam);
    }

    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 1.24), armorMid);
    hull.position.set(0, 0.18, 0);
    ship.add(hull);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.44, 4), armorMid);
    bow.rotation.y = Math.PI / 4;
    bow.rotation.x = Math.PI / 2;
    bow.scale.set(1.16, 1.0, 0.52);
    bow.position.set(0, 0.18, 0.80);
    ship.add(bow);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.52), armorPrimary);
    bridge.position.set(0, 0.42, -0.18);
    ship.add(bridge);

    const bridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.08, 0.40), armorHighlight);
    bridgeCap.position.set(0, 0.58, -0.18);
    markTeam(bridgeCap);
    ship.add(bridgeCap);

    // Active welding sparks near docked ship hull
    const sparks = new THREE.Group();
    sparks.position.set(0.30, 0.40, 0.34);
    sparks.visible = false;
    ship.add(sparks);

    const sparkA = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkCore);
    sparks.add(sparkA);
    const sparkB = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sparkOrange);
    sparkB.position.set(0.14, 0.12, -0.10);
    sparks.add(sparkB);

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.65);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-1.35, 1.40, -1.16, 0.55, false],
        [1.62, 1.12, -1.18, 0.46, false],
        [-2.48, 0.28, 0.85, 0.42, true],
        [0.0, 0.56, 0.90, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 499);
    facingPivot.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames, facing = 0) {
            facingPivot.rotation.y = (facing || 0) * (Math.PI / 2);
            sparks.visible = false;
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
                            cranePivot.rotation.y = -0.25 + Math.sin(phase) * 0.15;
                            sparks.visible = false;
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = -0.45 + Math.sin(phase) * 0.45;
                            sparks.visible = f % 2 === 1;
                            sparks.scale.setScalar(f % 3 === 0 ? 1.2 : 0.85);
                            sparkCore.emissiveIntensity = f % 2 === 1 ? 4.0 : 2.2;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.9;
                        } else {
                            cranePivot.rotation.y = -0.25;
                            sparks.visible = false;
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
