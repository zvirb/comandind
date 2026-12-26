/**
 * Faction B Naval Yard (GB-B20, sprite id `b-naval-yard`, 6x4 tiles, 4 shore facings).
 * DS02 NALF aesthetic: true isotropic tile coordinates inside `facingPivot`
 * under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) so all 4 shore directions
 * (0=water S, 1=water E, 2=water N, 3=water W) align cleanly to exact 6x4 / 4x6 tiles.
 * - Mirrored shore layout vs `a-naval-yard`: stealth armored drydock hall (NE),
 *   angular radar workshop (NW), orange/black hazard quay curb, dark steel gantry crane.
 * - Water half: twin armored finger piers framing open transparent wet-dock slipway,
 *   docked NALF raider hull under repair with animated red-amber welding sparks.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 698, roughness: 0.48, metalness: 0.55 });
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
    const concrete = materials.createArmorMaterial("#3B3E44", { seed, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#22252A", { seed: seed + 1, roughness: 0.72, metalness: 0.35 });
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
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 691, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 692, seamCount: 3, rivetDensity: 0.62 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 693, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 694, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 695, roughness: 0.36, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 696, roughness: 0.52, metalness: 0.64 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const beaconRed = materials.createEmissiveMaterial("#FF3322", 1.6);
    const sparkCore = materials.createEmissiveMaterial("#FFF0CC", 3.4);
    const sparkAmber = materials.createEmissiveMaterial("#FF5518", 2.7);
    const emissiveMats = [beaconRed, sparkCore, sparkAmber];
    const baseEmissiveIntensities = [1.6, 3.4, 2.7];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- SHORE HALF (Z in [-2.0, 0.0]): Obsidian Quay & Stealth Shipyard Halls ---
    const quay = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.22, 1.96), armorDark);
    quay.position.set(0, 0.11, -1.0);
    body.add(quay);

    const quayHazard = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.05, 0.18), hazardMat);
    quayHazard.position.set(0, 0.23, -0.09);
    body.add(quayHazard);

    // Main East Armored Drydock Fabrication Hall
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.96, 1.38), armorPrimary);
    mainHall.position.set(1.35, 0.68, -1.16);
    body.add(mainHall);

    const mainBevel = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.18, 1.18), armorHighlight);
    mainBevel.position.set(1.35, 1.24, -1.16);
    body.add(mainBevel);

    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 0.96), crimson);
    mainRoof.position.set(1.35, 1.38, -1.16);
    markTeam(mainRoof);
    body.add(mainRoof);

    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 0.10), darkSteel);
    bayDoor.position.set(1.35, 0.54, -0.46);
    body.add(bayDoor);

    // West Angular Workshop & Radar Spire
    const westShop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.72, 1.22), armorPrimary);
    westShop.position.set(-1.62, 0.56, -1.18);
    body.add(westShop);

    const shopRoof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 1.02), crimson);
    shopRoof.position.set(-1.62, 0.96, -1.18);
    markTeam(shopRoof);
    body.add(shopRoof);

    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, 0.70, 6), darkSteel);
    radarMast.position.set(-2.04, 1.36, -1.36);
    body.add(radarMast);

    const towerBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), beaconRed);
    towerBeacon.position.set(-2.04, 1.76, -1.36);
    body.add(towerBeacon);

    // --- Dark Steel Gantry Crane (center-west quay) ---
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.24, 6), darkSteel);
    craneBase.position.set(-0.36, 0.32, -0.58);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(-0.36, 0.44, -0.58);
    body.add(cranePivot);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.46), armorPrimary);
    cab.position.set(0, 0.22, 0);
    cranePivot.add(cab);

    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.80), metal);
    jib.position.set(0, 0.78, 0.70);
    jib.rotation.x = -0.32;
    cranePivot.add(jib);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6), darkSteel);
    cable.position.set(0, 0.76, 1.44);
    cranePivot.add(cable);

    // --- WATER HALF (Z in [0.0, +2.0]): Twin Finger Piers & Open Wet-Dock ---
    for (const sx of [-2.48, 2.48]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.94), armorPrimary);
        pier.position.set(sx, 0.11, 0.96);
        body.add(pier);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.16), hazardMat);
        trim.position.set(sx, 0.23, 1.86);
        body.add(trim);

        const headStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.48), crimson);
        headStripe.position.set(sx, 0.24, 1.48);
        markTeam(headStripe);
        body.add(headStripe);

        for (const bz of [0.38, 1.00, 1.62]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 6), darkSteel);
            bollard.position.set(sx + (sx > 0 ? -0.26 : 0.26), 0.30, bz);
            body.add(bollard);
        }

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 1.84), metal);
        fender.position.set(sx + (sx > 0 ? -0.44 : 0.44), 0.08, 0.94);
        body.add(fender);
    }

    // --- Docked NALF Stealth Raider Hull Inside Wet-Dock Slipway ---
    const ship = new THREE.Group();
    ship.position.set(0.24, 0.08, 0.80);
    body.add(ship);

    for (const cz of [-0.36, 0.36]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.10), darkSteel);
        beam.position.set(0, 0.03, cz);
        ship.add(beam);
    }

    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.24, 1.24), armorDark);
    hull.position.set(0, 0.18, 0);
    ship.add(hull);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.40, 0.44, 4), armorHighlight);
    bow.rotation.y = Math.PI / 4;
    bow.rotation.x = Math.PI / 2;
    bow.scale.set(1.16, 1.0, 0.50);
    bow.position.set(0, 0.18, 0.80);
    ship.add(bow);

    const conning = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.50), armorPrimary);
    conning.position.set(0, 0.42, -0.18);
    ship.add(conning);

    const conningCap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.38), crimson);
    conningCap.position.set(0, 0.58, -0.18);
    markTeam(conningCap);
    ship.add(conningCap);

    // Active red-amber welding sparks
    const sparks = new THREE.Group();
    sparks.position.set(-0.30, 0.40, 0.34);
    sparks.visible = false;
    ship.add(sparks);

    const sparkA = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkCore);
    sparks.add(sparkA);
    const sparkB = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sparkAmber);
    sparkB.position.set(-0.14, 0.12, -0.10);
    sparks.add(sparkB);

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.65);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [1.35, 1.48, -1.16, 0.55, false],
        [-1.62, 1.08, -1.18, 0.46, false],
        [2.48, 0.28, 0.85, 0.42, true],
        [0.0, 0.56, 0.82, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 699);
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
                            cranePivot.rotation.y = 0.25 + Math.sin(phase) * 0.15;
                            sparks.visible = false;
                            beaconRed.emissiveIntensity = 1.25 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = 0.45 + Math.sin(phase) * 0.45;
                            sparks.visible = f % 2 === 1;
                            sparks.scale.setScalar(f % 3 === 0 ? 1.2 : 0.85);
                            sparkCore.emissiveIntensity = f % 2 === 1 ? 4.0 : 2.2;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.8 : 0.9;
                        } else {
                            cranePivot.rotation.y = 0.25;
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
