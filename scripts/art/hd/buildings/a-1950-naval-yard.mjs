/**
 * Faction A 1950s UNCC Naval Dockyard (GA-W21, sprite id `a-1950-naval-yard`, 6x4 tiles, 4 shore facings).
 * Period look (1947-1956 Clydeside naval dockyard): built in true isotropic
 * tile units inside `facingPivot` under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`)
 * so all 4 cardinal shore directions (0=water S, 1=water E, 2=water N, 3=water W)
 * align cleanly with exact 6x4 / 4x6 grid tiles.
 * - Shore rows (Z in [-2, 0]): heavy dressed-stone quay with iron bollards,
 *   weathered red-brown brick plate shop with pitched slate roof & team-marked
 *   fascia, small brick boiler annex with chimney, and a giant riveted steel
 *   hammerhead dockyard crane (slews & trolley moves in `active`).
 * - Water rows (Z in [0, +2]): open transparent wet-dock basin flanked by
 *   stone-and-timber finger piers, inclined steel slipway rails, and a 1950s
 *   grey naval hull in cradle blocks under repair with animated welding sparks.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 1118, roughness: 0.48, metalness: 0.55 });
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
    const stone = materials.createArmorMaterial("#4E4E4A", { seed, seamCount: 1, rivetDensity: 0.0 });
    const brick = materials.createArmorMaterial("#5D352B", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#2B2E33", { seed: seed + 2, roughness: 0.72, metalness: 0.35 });
    const chunks = [
        [-1.8, 0.14, -1.0, 1.0, 0.28, 0.85, 0.2, brick],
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const stone = materials.createArmorMaterial("#7F8078", { seed: 1101, seamCount: 4, rivetDensity: 0.14 });
    const stoneDark = materials.createArmorMaterial("#4F5252", { seed: 1102, seamCount: 3, rivetDensity: 0.12 });
    const brick = materials.createArmorMaterial("#864B3C", { seed: 1103, seamCount: 5, rivetDensity: 0.08 });
    const slate = materials.createArmorMaterial("#464C52", { seed: 1104, seamCount: 3, rivetDensity: 0.20 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1105, seamCount: 2, rivetDensity: 0.40 });
    const navalGrey = materials.createArmorMaterial("#6D7780", { seed: 1106, seamCount: 3, rivetDensity: 0.45 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 1107, roughness: 0.56, metalness: 0.65 });
    const oliveSteel = materials.createMetalMaterial("#565E4D", { seed: 1108, roughness: 0.50, metalness: 0.64 });
    const timber = materials.createArmorMaterial("#6D5136", { seed: 1109, seamCount: 2, rivetDensity: 0.08 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");

    const winGlow = materials.createEmissiveMaterial("#F5CF82", 1.05);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.45);
    const sparkCore = materials.createEmissiveMaterial("#FFF4C2", 3.4);
    const sparkOrange = materials.createEmissiveMaterial("#FF8818", 2.5);
    const emissiveMats = [winGlow, beaconAmber, sparkCore, sparkOrange];
    const baseEmissiveIntensities = [1.05, 1.45, 3.4, 2.5];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- SHORE HALF (Z in [-2.0, 0.0]): Heavy Dressed-Stone Quay ---
    const quay = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.24, 1.96), stone);
    quay.position.set(0, 0.12, -1.0);
    body.add(quay);

    const quayWall = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.16, 0.16), stoneDark);
    quayWall.position.set(0, 0.08, -0.02);
    body.add(quayWall);

    const quayHazard = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.05, 0.16), hazardMat);
    quayHazard.position.set(0, 0.25, -0.09);
    body.add(quayHazard);

    // Cast-iron mooring bollards along quay coping
    for (const bx of [-2.65, -2.0, 0.20, 2.0, 2.65]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.20, 8), darkSteel);
        bollard.position.set(bx, 0.32, -0.22);
        body.add(bollard);
    }

    // --- Weathered Red-Brown Brick Plate Shop (west quay) ---
    const shopX = -1.32;
    const shopZ = -1.16;
    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.96, 1.36), brick);
    shopBody.position.set(shopX, 0.72, shopZ);
    body.add(shopBody);

    // Tall steel-mullioned workshop windows facing the slipway
    for (const wx of [-2.12, -1.58, -1.04, -0.50]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.42, 0.05), winGlow);
        w.position.set(wx, 0.80, shopZ + 0.68);
        body.add(w);
    }
    const shopDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.08), darkSteel);
    shopDoor.position.set(shopX - 0.56, 0.55, shopZ + 0.69);
    body.add(shopDoor);

    // Classic pitched slate roof with team-marked ridge strip
    const slopeN = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.10, 0.82), slate);
    slopeN.rotation.x = -0.34;
    slopeN.position.set(shopX, 1.34, shopZ - 0.34);
    body.add(slopeN);
    const slopeS = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.10, 0.82), slate);
    slopeS.rotation.x = 0.34;
    slopeS.position.set(shopX, 1.34, shopZ + 0.34);
    body.add(slopeS);

    const shopRidge = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.12, 0.28), bunkerHi);
    shopRidge.position.set(shopX, 1.48, shopZ);
    markTeam(shopRidge);
    body.add(shopRidge);

    // --- East Brick Boiler Annex & Stubby Chimney ---
    const annex = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.68, 1.12), brick);
    annex.position.set(2.06, 0.58, -1.24);
    body.add(annex);
    const annexRoof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.10, 1.20), bunkerHi);
    annexRoof.position.set(2.06, 0.96, -1.24);
    markTeam(annexRoof);
    body.add(annexRoof);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.88, 10), brick);
    stack.position.set(2.38, 1.40, -1.52);
    body.add(stack);

    // --- Classic Riveted Steel Hammerhead Dockyard Crane (east-centre quay) ---
    const craneX = 0.68;
    const craneZ = -0.78;
    const cranePed = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.76), stoneDark);
    cranePed.position.set(craneX, 0.34, craneZ);
    body.add(cranePed);

    // Tapered steel lattice tower base
    const cranePivot = new THREE.Group();
    cranePivot.position.set(craneX, 0.44, craneZ);
    body.add(cranePivot);

    for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.42, 0.08), darkSteel);
        leg.position.set(lx, 0.71, lz);
        cranePivot.add(leg);
    }
    for (const hy of [0.46, 0.96, 1.38]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.52), oliveSteel);
        brace.position.set(0, hy, 0);
        cranePivot.add(brace);
    }

    // Horizontal balanced hammerhead cantilever boom + counterweight house
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 2.58), oliveSteel);
    boom.position.set(0, 1.54, 0.42);
    cranePivot.add(boom);

    const boomStripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 1.60), bunkerHi);
    boomStripe.position.set(0, 1.66, 0.64);
    markTeam(boomStripe);
    cranePivot.add(boomStripe);

    const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.58), darkSteel);
    counterWeight.position.set(0, 1.56, -0.82);
    cranePivot.add(counterWeight);

    const boomBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), beaconAmber);
    boomBeacon.position.set(0, 1.76, 1.62);
    cranePivot.add(boomBeacon);

    // Moving hoist trolley hanging over wet-dock slipway
    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(0, 1.38, 1.12);
    cranePivot.add(trolleyGroup);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 6), darkSteel);
    cable.position.set(0, -0.34, 0);
    trolleyGroup.add(cable);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.18), hazardMat);
    hook.position.set(0, -0.70, 0);
    trolleyGroup.add(hook);

    // --- WATER HALF (Z in [0.0, +2.0]): Stone Finger Piers & Open Slipway ---
    for (const side of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.94), stone);
        pier.position.set(side * 2.52, 0.11, 0.99);
        body.add(pier);

        // Timber fender pilings along the inner wet-dock basin wall
        for (const fz of [0.35, 0.98, 1.62]) {
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.36, 8), timber);
            pile.position.set(side * 2.08, 0.18, fz);
            body.add(pile);
        }
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.92), bunkerHi);
        curb.position.set(side * 2.16, 0.25, 0.99);
        markTeam(curb);
        body.add(curb);
    }

    // Inclined steel slipway rails running down into the open wet-dock basin
    for (const rx of [-0.76, 0.76]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 1.88), darkSteel);
        rail.position.set(rx, 0.05, 0.96);
        body.add(rail);
    }
    for (const cz of [0.42, 0.98, 1.54]) {
        const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.12), timber);
        cradle.position.set(0, 0.06, cz);
        body.add(cradle);
    }

    // --- 1950s Riveted Grey Naval Patrol Gunboat Hull Under Repair ---
    const ship = new THREE.Group();
    ship.position.set(-0.22, 0.14, 0.98);
    body.add(ship);

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.28, 0.84), navalGrey);
    hull.position.set(0, 0.14, 0);
    ship.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.78, 4), navalGrey);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.scale.set(0.65, 1.0, 1.0);
    bow.position.set(1.66, 0.14, 0);
    ship.add(bow);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.56), stoneDark);
    bridge.position.set(-0.34, 0.44, 0);
    ship.add(bridge);
    const shipBand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.58), bunkerHi);
    shipBand.position.set(-0.34, 0.56, 0);
    markTeam(shipBand);
    ship.add(shipBand);

    // Active welding sparks near the hull under repair
    const sparks = new THREE.Group();
    sparks.position.set(0.42, 0.36, 0.36);
    sparks.visible = false;
    ship.add(sparks);
    const sparkA = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkCore);
    sparks.add(sparkA);
    const sparkB = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sparkOrange);
    sparkB.position.set(0.14, 0.12, -0.10);
    sparks.add(sparkB);

    // Isotropic scaffold, scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.85);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [shopX, 1.44, shopZ, 0.56, false],
        [2.06, 1.06, -1.24, 0.46, false],
        [-2.52, 0.28, 0.90, 0.42, true],
        [0.0, 0.52, 0.98, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1119);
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
                            cranePivot.rotation.y = -0.20 + Math.sin(phase) * 0.12;
                            trolleyGroup.position.z = 1.06;
                            sparks.visible = false;
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.3;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = -0.35 + Math.sin(phase) * 0.42;
                            trolleyGroup.position.z = 0.88 + Math.cos(phase) * 0.36;
                            sparks.visible = f % 2 === 1;
                            sparks.scale.setScalar(f % 3 === 0 ? 1.2 : 0.85);
                            sparkCore.emissiveIntensity = f % 2 === 1 ? 4.0 : 2.2;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.9;
                        } else {
                            cranePivot.rotation.y = -0.20;
                            trolleyGroup.position.z = 1.06;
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
