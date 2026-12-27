/**
 * Faction C 1950s GEC Marine Test Slipway (GC-W20, sprite id `c-1950-marine-slipway`, 6x4 tiles, 4 shore facings).
 * Real-world inspiration: Lake Geneva and Rhine precision shipyards, 1947-1956.
 * Built in true isotropic tile units inside `facingPivot` under `zScaleGroup`
 * (`scale.z = Z_DEPTH_SCALE`) so all 4 cardinal shore directions (0=water S,
 * 1=water E, 2=water N, 3=water W) align cleanly with exact 6x4 / 4x6 grid tiles.
 * Layout (distinct from UNCC brick plate shop + hammerhead crane & NALF sandy cove + timber derrick):
 * - Shore rows (Z in [-2.0, 0.0]): dressed Gotthard-granite quay wall with cast-iron
 *   bollards and brass depth gauges; east-centre shallow curved concrete boat hall with
 *   transverse arch ribs, glazed skylight strip, wide water-facing bay doors, and
 *   team-marked gable arch rim; west-flank glazed marine test-engineering pavilion with
 *   optical blue-grey ribbon windows and rooftop anemometer mast; and a central overhead
 *   precision portal gantry crane straddling the slipway launch track (trolley traverses
 *   carrying a machined steel hull plate in `active`).
 * - Water rows (Z in [0.0, +2.0]): NO solid water plane (live sea renders beneath!).
 *   Stepped granite/concrete finger moles with stainless guardrails and team-marked
 *   inner coping curbs, dual inclined precision steel slipway rails with bogie cradles,
 *   and a sleek 1950s GEC alpine test launch hull under repair with intermittent warm/white
 *   welding sparks in `active`.
 * Tier-1 GEC rules: alpine slate-ivory, Gotthard granite, slate roof, stainless, dark
 * steel, brass accents, optical blue-grey glass. NO bare copper and NO Cherenkovite cyan glow.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 1268, roughness: 0.48, metalness: 0.55 });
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
    const granite = materials.createArmorMaterial("#62686B", { seed, seamCount: 1, rivetDensity: 0.0 });
    const ivory = materials.createArmorMaterial("#AAA698", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#2E3439", { seed: seed + 2, roughness: 0.68, metalness: 0.42 });
    const chunks = [
        [1.25, 0.16, -1.02, 1.30, 0.30, 0.88, 0.18, ivory],
        [-0.38, 0.20, -0.92, 1.05, 0.38, 0.80, -0.25, dark],
        [-2.05, 0.18, -1.08, 1.12, 0.34, 0.82, 0.32, granite],
        [-2.48, 0.11, 0.86, 0.62, 0.18, 0.96, 0.12, granite],
        [2.48, 0.11, 0.86, 0.62, 0.18, 0.96, -0.14, dark],
        [0.05, 0.10, 0.94, 1.10, 0.16, 0.56, 0.20, dark]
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1251, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1252, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1253, seamCount: 4, rivetDensity: 0.14 });
    const graniteDark = materials.createArmorMaterial("#555C60", { seed: 1254, seamCount: 3, rivetDensity: 0.16 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1255, seamCount: 3, rivetDensity: 0.18 });
    const hullGrey = materials.createArmorMaterial("#C8C7BE", { seed: 1256, seamCount: 3, rivetDensity: 0.34 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 1257, roughness: 0.40, metalness: 0.60 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 1258, roughness: 0.48, metalness: 0.68 });
    const railSteel = materials.createMetalMaterial("#AEB7BF", { seed: 1259, roughness: 0.28, metalness: 0.84 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1260, roughness: 0.36, metalness: 0.78 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.16,
        metalness: 0.44
    });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9AE38", "#2B3137");

    const shopWarm = materials.createEmissiveMaterial("#FFDFA0", 1.15);
    const skylightGlow = materials.createEmissiveMaterial("#D8E6EE", 1.02);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.50);
    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const sparkCore = materials.createEmissiveMaterial("#FFF5CA", 3.5);
    const sparkOrange = materials.createEmissiveMaterial("#FF9A2A", 2.4);
    const emissiveMats = [shopWarm, skylightGlow, beaconRed, lampAmber, sparkCore, sparkOrange];
    const baseEmissiveIntensities = [1.15, 1.02, 1.50, 1.35, 3.5, 2.4];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- SHORE HALF (Z in [-2.0, 0.0]): Clean Dressed Gotthard-Granite Quay ---
    const quay = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.24, 1.96), granite);
    quay.position.set(0, 0.12, -1.0);
    body.add(quay);

    const quayWall = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.16, 0.16), graniteDark);
    quayWall.position.set(0, 0.08, -0.02);
    body.add(quayWall);

    const quayHazard = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.05, 0.14), hazardMat);
    quayHazard.position.set(0, 0.25, -0.08);
    body.add(quayHazard);

    // Cast-iron mooring bollards & brass water-level depth gauge posts along quay edge
    for (const bx of [-2.68, -1.78, -0.18, 1.88, 2.68]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8), darkSteel);
        bollard.position.set(bx, 0.32, -0.22);
        body.add(bollard);
    }
    for (const gx of [-1.96, 1.96]) {
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.06), brass);
        gauge.position.set(gx, 0.16, 0.06);
        body.add(gauge);
    }

    // --- East-Centre Covered Concrete Boat Hall (shallow curved barrel vault) ---
    const hallX = 1.32;
    const hallZ = -1.04;
    const hallW = 2.68;
    const hallD = 1.56;
    const hallWallH = 0.86;
    const hallBaseY = 0.24;
    const wallTopY = hallBaseY + hallWallH;

    // Back wall + east/west side walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallWallH, 0.18), ivory);
    backWall.position.set(hallX, hallBaseY + hallWallH * 0.5, hallZ - hallD * 0.5 + 0.09);
    body.add(backWall);

    for (const side of [-1, 1]) {
        const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, hallWallH, hallD), ivory);
        sWall.position.set(hallX + side * (hallW * 0.5 - 0.09), hallBaseY + hallWallH * 0.5, hallZ);
        body.add(sWall);
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, hallD - 0.36), opticalGlass);
        sideWin.position.set(hallX + side * (hallW * 0.5 + 0.01), hallBaseY + 0.58, hallZ);
        body.add(sideWin);
    }

    // Wide water-facing boat-bay opening: dark recessed doorway with warm interior bays & stainless sliding leaves
    const bayInterior = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.38, hallWallH - 0.10, 0.24), darkSteel);
    bayInterior.position.set(hallX, hallBaseY + hallWallH * 0.48, hallZ + hallD * 0.5 - 0.18);
    body.add(bayInterior);
    for (const bxOff of [-0.62, 0.0, 0.62]) {
        const bayLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.06), shopWarm);
        bayLight.position.set(hallX + bxOff, hallBaseY + 0.52, hallZ + hallD * 0.5 - 0.04);
        body.add(bayLight);
    }
    const bayHeader = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.34, 0.14, 0.22), graniteDark);
    bayHeader.position.set(hallX, wallTopY - 0.07, hallZ + hallD * 0.5 - 0.04);
    body.add(bayHeader);
    for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.24, hallWallH - 0.06, 0.12), stainless);
        leaf.position.set(hallX + side * (hallW * 0.5 - 0.24), hallBaseY + (hallWallH - 0.06) * 0.5, hallZ + hallD * 0.5 + 0.01);
        body.add(leaf);
    }

    // Shallow curved concrete barrel-shell roof (+Y arch, axis along Z)
    const shellR = hallW * 0.53;
    const shellSquash = 0.42;
    const shellD = hallD + 0.18;
    const shellGeo = new THREE.CylinderGeometry(shellR, shellR, shellD, 22, 1, true, -Math.PI * 0.5, Math.PI);
    shellGeo.rotateX(-Math.PI * 0.5);
    shellGeo.scale(1.0, shellSquash, 1.0);
    const shellMat = slateRoof.clone();
    shellMat.side = THREE.DoubleSide;
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.position.set(hallX, wallTopY - 0.02, hallZ);
    body.add(shellMesh);

    const ribGeo = new THREE.TorusGeometry(shellR + 0.035, 0.048, 8, 22, Math.PI);
    ribGeo.scale(1.0, shellSquash, 1.0);
    for (const rz of [-0.66, -0.22, 0.22, 0.66]) {
        const rib = new THREE.Mesh(ribGeo, ivory);
        rib.position.set(hallX, wallTopY - 0.02, hallZ + rz);
        body.add(rib);
    }

    // Glazed skylight ridge lantern atop concrete vault
    const ridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, shellD - 0.28), skylightGlow);
    ridgeGlass.position.set(hallX, wallTopY + shellR * shellSquash + 0.02, hallZ);
    body.add(ridgeGlass);
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, shellD - 0.20), ivoryHi);
    ridgeCap.position.set(hallX, wallTopY + shellR * shellSquash + 0.09, hallZ);
    body.add(ridgeCap);

    // Subtle team-marked arch rims on south & north gable ends
    const fasciaGeo = new THREE.TorusGeometry(shellR + 0.035, 0.052, 8, 22, Math.PI);
    fasciaGeo.scale(1.0, shellSquash, 1.0);
    for (const gz of [hallZ - shellD * 0.5 + 0.02, hallZ + shellD * 0.5 - 0.02]) {
        const rim = new THREE.Mesh(fasciaGeo, ivoryHi);
        rim.position.set(hallX, wallTopY - 0.02, gz);
        markTeam(rim);
        body.add(rim);
    }

    // South/north closed gable lunettes
    const tympShape = new THREE.Shape();
    tympShape.moveTo(-shellR + 0.02, 0);
    for (let i = 0; i <= 18; i++) {
        const a = Math.PI - (i / 18) * Math.PI;
        tympShape.lineTo(Math.cos(a) * (shellR - 0.02), Math.sin(a) * shellR * shellSquash);
    }
    tympShape.closePath();
    const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 0.12, bevelEnabled: false });
    const tympN = new THREE.Mesh(tympGeo, ivory);
    tympN.position.set(hallX, wallTopY - 0.02, hallZ - hallD * 0.5);
    body.add(tympN);
    const tympS = new THREE.Mesh(tympGeo, ivory);
    tympS.position.set(hallX, wallTopY - 0.02, hallZ + hallD * 0.5 - 0.12);
    body.add(tympS);

    // --- West-Flank Glazed Marine Test-Engineering Pavilion ---
    const pavX = -2.14;
    const pavZ = -1.16;
    const pavW = 1.24;
    const pavD = 1.32;
    const pavBody = new THREE.Mesh(new THREE.BoxGeometry(pavW, 0.78, pavD), ivory);
    pavBody.position.set(pavX, 0.63, pavZ);
    body.add(pavBody);

    // Wrap-around horizontal ribbon optical-glass windows
    const pavGlassS = new THREE.Mesh(new THREE.BoxGeometry(pavW - 0.12, 0.28, 0.06), opticalGlass);
    pavGlassS.position.set(pavX, 0.74, pavZ + pavD * 0.5 + 0.005);
    body.add(pavGlassS);
    const pavGlassE = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, pavD - 0.18), shopWarm);
    pavGlassE.position.set(pavX + pavW * 0.5 + 0.005, 0.74, pavZ);
    body.add(pavGlassE);
    const pavGlassW = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, pavD - 0.18), opticalGlass);
    pavGlassW.position.set(pavX - pavW * 0.5 - 0.005, 0.74, pavZ);
    body.add(pavGlassW);

    // Cantilevered flat slate roof slab & crisp perimeter team-marked parapet trim
    const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.18, 0.10, pavD + 0.18), slateRoof);
    pavRoof.position.set(pavX, 1.07, pavZ);
    body.add(pavRoof);
    const rimW = pavW + 0.20;
    const rimD = pavD + 0.20;
    for (const side of [-1, 1]) {
        const rNS = new THREE.Mesh(new THREE.BoxGeometry(rimW, 0.09, 0.12), ivoryHi);
        rNS.position.set(pavX, 1.14, pavZ + side * (rimD * 0.5 - 0.06));
        markTeam(rNS);
        body.add(rNS);
        const rEW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, rimD - 0.24), ivoryHi);
        rEW.position.set(pavX + side * (rimW * 0.5 - 0.06), 1.14, pavZ);
        markTeam(rEW);
        body.add(rEW);
    }

    // Sleek rooftop brass anemometer / wind-vane mast (apex ~1.88, fits headroom 2.2)
    const mastX = pavX - 0.24;
    const mastZ = pavZ - 0.22;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.66, 8), stainless);
    mast.position.set(mastX, 1.50, mastZ);
    body.add(mast);
    const vaneArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.03), brass);
    vaneArm.position.set(mastX, 1.76, mastZ);
    body.add(vaneArm);
    const mastBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), beaconRed);
    mastBeacon.position.set(mastX, 1.86, mastZ);
    body.add(mastBeacon);

    // --- Central Overhead Precision Travelling Portal Crane (straddles quay-to-water slipway) ---
    const craneX = -0.68;
    const craneSpan = 1.52;
    const craneTopY = 1.48;
    const railBackZ = -1.66;
    const railFrontZ = 0.88;

    for (const side of [-1, 1]) {
        const rx = craneX + side * (craneSpan * 0.5);
        // Steel runway beams running N-S over shore edge into wet dock
        const runwayRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, railFrontZ - railBackZ + 0.22), darkSteel);
        runwayRail.position.set(rx, craneTopY, (railFrontZ + railBackZ) * 0.5);
        body.add(runwayRail);

        // Support portal legs on the shore quay and near the slipway lip
        for (const lz of [-1.56, -0.22, 0.82]) {
            const legBaseY = lz < 0 ? 0.24 : 0.02;
            const legH = craneTopY - legBaseY;
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, legH, 0.12), stainless);
            leg.position.set(rx, legBaseY + legH * 0.5, lz);
            body.add(leg);
        }
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lampAmber);
        lamp.position.set(rx, craneTopY + 0.12, railFrontZ + 0.06);
        body.add(lamp);
    }

    // Moving gantry bridge + brass hoist trolley sliding N-S in `active`
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(craneX, craneTopY + 0.10, 0.12);
    body.add(bridgeGroup);

    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(craneSpan + 0.26, 0.16, 0.24), stainless);
    bridgeGroup.add(bridgeBeam);
    const bridgeBand = new THREE.Mesh(new THREE.BoxGeometry(craneSpan + 0.28, 0.07, 0.26), ivoryHi);
    bridgeBand.position.set(0, 0.04, 0);
    markTeam(bridgeBand);
    bridgeGroup.add(bridgeBand);

    const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.28), brass);
    trolleyBox.position.set(0, -0.10, 0);
    bridgeGroup.add(trolleyBox);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 6), darkSteel);
    cable.position.set(0, -0.36, 0);
    bridgeGroup.add(cable);
    const hullPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.34), hullGrey);
    hullPlate.position.set(0, -0.64, 0);
    bridgeGroup.add(hullPlate);

    // --- WATER HALF (Z in [0.0, +2.0]): Open Transparent Basin & Stepped Granite Finger Moles ---
    // CRITICAL: NO solid water plane — live sea renders beneath!
    for (const side of [-1, 1]) {
        const moleX = side * 2.52;
        const mole = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.94), granite);
        mole.position.set(moleX, 0.11, 0.99);
        body.add(mole);

        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.92), ivoryHi);
        curb.position.set(side * 2.16, 0.25, 0.99);
        markTeam(curb);
        body.add(curb);

        // Stainless safety handrail along outer edge of finger mole
        for (const pz of [0.28, 0.98, 1.68]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.045), stainless);
            post.position.set(side * 2.84, 0.32, pz);
            body.add(post);
        }
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 1.48), stainless);
        topRail.position.set(side * 2.84, 0.42, 0.98);
        body.add(topRail);

        // Small granite step buttresses into the open dock basin
        for (const bz of [0.46, 1.42]) {
            const bump = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.28), graniteDark);
            bump.position.set(side * 2.08, 0.09, bz);
            body.add(bump);
        }
    }

    // Dual inclined precision steel slipway rails running down into the open basin
    for (const rx of [-0.66, 0.66]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 1.92), railSteel);
        rail.position.set(rx, 0.04, 0.98);
        body.add(rail);
    }
    for (const cz of [0.42, 0.98, 1.54]) {
        const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.055, 0.11), darkSteel);
        cradle.position.set(0, 0.05, cz);
        body.add(cradle);
    }

    // --- Sleek 1950s GEC Alpine Test Launch Hull in Open Repair Dock ---
    const ship = new THREE.Group();
    ship.position.set(0.16, 0.13, 1.00);
    body.add(ship);

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.24, 0.72), hullGrey);
    hull.position.set(0, 0.12, 0);
    ship.add(hull);

    // Tapered launch bow pointing east
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.74, 4), hullGrey);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.scale.set(0.60, 1.0, 1.0);
    bow.position.set(1.52, 0.12, 0);
    ship.add(bow);

    // Streamlined optical-glass test wheelhouse with team-marked roof cap
    const deckHouse = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.50), ivory);
    deckHouse.position.set(-0.18, 0.36, 0);
    ship.add(deckHouse);
    const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 0.52), opticalGlass);
    bridgeGlass.position.set(-0.18, 0.39, 0);
    ship.add(bridgeGlass);
    const cabinCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.44), ivoryHi);
    cabinCap.position.set(-0.18, 0.51, 0);
    markTeam(cabinCap);
    ship.add(cabinCap);

    // Brass survey instrument mast on test launch
    const shipMast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.36, 6), brass);
    shipMast.position.set(-0.34, 0.70, 0);
    ship.add(shipMast);

    // Intermittent warm/white welding sparks on hull flank during `active`
    const sparks = new THREE.Group();
    sparks.position.set(0.56, 0.32, 0.36);
    sparks.visible = false;
    ship.add(sparks);
    sparks.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), sparkCore));
    const sparkOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sparkOrange);
    sparkOuter.position.set(0.12, 0.10, -0.06);
    sparks.add(sparkOuter);

    // Isotropic scaffold, damage scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.85);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hallX, 1.72, hallZ, 0.56, false],
        [pavX, 1.20, pavZ, 0.46, false],
        [-2.52, 0.28, 0.90, 0.42, true],
        [0.16, 0.46, 1.00, 0.50, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1269);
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
                            bridgeGroup.position.z = 0.08 + Math.sin(phase) * 0.16;
                            sparks.visible = false;
                            beaconRed.emissiveIntensity = 1.15 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            bridgeGroup.position.z = -0.22 + Math.sin(phase) * 0.72;
                            sparks.visible = true;
                            sparks.scale.setScalar(f % 2 === 0 ? 1.25 : 0.72);
                            sparkCore.emissiveIntensity = f % 2 === 0 ? 4.4 : 2.1;
                            sparkOrange.emissiveIntensity = f % 2 === 0 ? 3.2 : 1.4;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.95;
                            beaconRed.emissiveIntensity = f % 2 === 1 ? 2.3 : 0.8;
                        } else {
                            bridgeGroup.position.z = 0.08;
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
