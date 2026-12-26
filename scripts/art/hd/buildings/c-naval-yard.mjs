/**
 * Faction C Naval Yard (GC-B20, sprite id `c-naval-yard`, 6x4 tiles, 4 shore facings).
 * DS02 Voltaic / GEC aesthetic: true isotropic tile coordinates inside `facingPivot`
 * under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) so all 4 shore directions
 * (0=water S, 1=water E, 2=water N, 3=water W) align cleanly to exact 6x4 / 4x6 tiles.
 * - Shore half: warm stone quay slab, amber/dark hazard quay edge curb, vaulted
 *   porcelain marine synthesis hall (direct geometry rotation), copper workshop
 *   pavilion, copper gantry crane, cyan harbor beacon.
 * - Water half: twin porcelain/copper finger piers framing open transparent
 *   wet-dock slipway, docked sleek GEC twin-hull catamaran hull under repair
 *   with animated electric-cyan arc-welding sparks.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 808, roughness: 0.48, metalness: 0.55 });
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
    const stone = materials.createArmorMaterial("#625F57", { seed, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#343940", { seed: seed + 1, roughness: 0.72, metalness: 0.35 });
    const chunks = [
        [-1.8, 0.14, -1.0, 1.0, 0.28, 0.85, 0.2, stone],
        [-0.4, 0.22, -0.9, 1.2, 0.42, 0.90, -0.3, dark],
        [1.3, 0.18, -1.0, 1.1, 0.34, 0.88, 0.4, stone],
        [-2.4, 0.10, 0.8, 0.65, 0.18, 0.95, 0.1, stone],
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
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 801, seamCount: 3, rivetDensity: 0.38 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 802, seamCount: 2, rivetDensity: 0.30 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 803, seamCount: 2, rivetDensity: 0.14 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 804, roughness: 0.30, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 805, roughness: 0.50, metalness: 0.64 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.7);
    const sparkCore = materials.createEmissiveMaterial("#E0F8FF", 3.5);
    const sparkArc = materials.createEmissiveMaterial("#38BDF8", 2.8);
    const emissiveMats = [arcCyan, sparkCore, sparkArc];
    const baseEmissiveIntensities = [1.7, 3.5, 2.8];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- SHORE HALF (Z in [-2.0, 0.0]): Warm Stone Quay & Synthesis Shipyard ---
    const quay = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.22, 1.96), ivory);
    quay.position.set(0, 0.11, -1.0);
    body.add(quay);

    const quayHazard = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.05, 0.18), hazardMat);
    quayHazard.position.set(0, 0.23, -0.09);
    body.add(quayHazard);

    // Main West Vaulted Porcelain Marine Synthesis Hall
    const hallBase = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.66, 1.38), ivoryHi);
    hallBase.position.set(-1.35, 0.54, -1.16);
    body.add(hallBase);

    // Direct geometry rotation so half-cylinder arch spans along X facing +Y
    const vaultGeo = new THREE.CylinderGeometry(0.68, 0.68, 2.28, 16, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, porcelain);
    vault.position.set(-1.35, 0.86, -1.16);
    body.add(vault);

    const hallTrim = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.12, 1.44), copper);
    hallTrim.position.set(-1.35, 0.84, -1.16);
    markTeam(hallTrim);
    body.add(hallTrim);

    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.58, 0.10), darkSteel);
    bayDoor.position.set(-1.35, 0.50, -0.46);
    body.add(bayDoor);

    // East Domed Copper Workshop Pavilion & Beacon Tower
    const eastShop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.64, 1.22), ivoryHi);
    eastShop.position.set(1.62, 0.52, -1.18);
    body.add(eastShop);

    const shopTrim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.28), copper);
    shopTrim.position.set(1.62, 0.84, -1.18);
    markTeam(shopTrim);
    body.add(shopTrim);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), porcelain);
    dome.position.set(1.62, 0.88, -1.18);
    body.add(dome);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.66, 8), copper);
    mast.position.set(2.04, 1.28, -1.36);
    body.add(mast);

    const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), arcCyan);
    towerBeacon.position.set(2.04, 1.66, -1.36);
    body.add(towerBeacon);

    // --- Copper Gantry Crane (center quay) ---
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.24, 8), copper);
    craneBase.position.set(0.36, 0.32, -0.58);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(0.36, 0.44, -0.58);
    body.add(cranePivot);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.46), porcelain);
    cab.position.set(0, 0.22, 0);
    cranePivot.add(cab);

    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.80), copper);
    jib.position.set(0, 0.78, 0.70);
    jib.rotation.x = -0.32;
    cranePivot.add(jib);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6), darkSteel);
    cable.position.set(0, 0.76, 1.44);
    cranePivot.add(cable);

    // --- WATER HALF (Z in [0.0, +2.0]): Twin Porcelain/Copper Finger Piers ---
    for (const sx of [-2.48, 2.48]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.94), ivory);
        pier.position.set(sx, 0.11, 0.96);
        body.add(pier);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.16), hazardMat);
        trim.position.set(sx, 0.23, 1.86);
        body.add(trim);

        const headStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.48), copper);
        headStripe.position.set(sx, 0.24, 1.48);
        markTeam(headStripe);
        body.add(headStripe);

        for (const bz of [0.38, 1.00, 1.62]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 6), copper);
            bollard.position.set(sx + (sx > 0 ? -0.26 : 0.26), 0.30, bz);
            body.add(bollard);
        }

        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 1.84), copper);
        fender.position.set(sx + (sx > 0 ? -0.44 : 0.44), 0.08, 0.94);
        body.add(fender);
    }

    // --- Docked GEC Twin-Hull Catamaran Inside Open Wet-Dock Slipway ---
    const ship = new THREE.Group();
    ship.position.set(-0.24, 0.08, 0.80);
    body.add(ship);

    for (const cz of [-0.36, 0.36]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.10), copper);
        beam.position.set(0, 0.03, cz);
        ship.add(beam);
    }

    // Twin sleek porcelain hulls
    for (const hx of [-0.28, 0.28]) {
        const pontoon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.24), porcelain);
        pontoon.position.set(hx, 0.16, 0);
        ship.add(pontoon);

        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 6), copper);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(hx, 0.16, 0.78);
        ship.add(nose);
    }

    const deckSpan = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.86), ivoryHi);
    deckSpan.position.set(0, 0.30, -0.06);
    ship.add(deckSpan);

    const bridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.42), copper);
    bridgeCap.position.set(0, 0.42, -0.14);
    markTeam(bridgeCap);
    ship.add(bridgeCap);

    // Active electric-cyan arc-welding sparks
    const sparks = new THREE.Group();
    sparks.position.set(0.32, 0.42, 0.34);
    sparks.visible = false;
    ship.add(sparks);

    const sparkA = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkCore);
    sparks.add(sparkA);
    const sparkB = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sparkArc);
    sparkB.position.set(0.14, 0.12, -0.10);
    sparks.add(sparkB);

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.65);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-1.35, 1.56, -1.16, 0.55, false],
        [1.62, 1.24, -1.18, 0.46, false],
        [-2.48, 0.28, 0.85, 0.42, true],
        [0.0, 0.56, 0.82, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 809);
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
                            arcCyan.emissiveIntensity = 1.35 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = -0.45 + Math.sin(phase) * 0.45;
                            sparks.visible = f % 2 === 1;
                            sparks.scale.setScalar(f % 3 === 0 ? 1.2 : 0.85);
                            sparkCore.emissiveIntensity = f % 2 === 1 ? 4.0 : 2.2;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.3;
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
