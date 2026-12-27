/**
 * Faction C 1950s GEC Precision Loading Quay (GC-W21, sprite id `c-1950-research-pier`, 2x6 tiles, 4 shore facings).
 * Real-world inspiration: 1947-1956 Rhine chemical terminal quays (Basel / Kleinhueningen).
 * Built in true isotropic tile units inside `facingPivot` under `zScaleGroup`
 * (`scale.z = Z_DEPTH_SCALE`) so all 4 cardinal shore directions (0=water S,
 * 1=water E, 2=water N, 3=water W) align cleanly with exact 2x6 / 6x2 grid tiles.
 * Layout (distinct silhouette vs UNCC Mulberry caisson pier & NALF crooked plank jetty):
 * - Land rows (Z in [-3.0, -1.0]): dressed Gotthard-granite shore abutment, horizontal
 *   stainless reagent buffer drum on concrete saddles with brass gauges on the west
 *   margin, and a glazed alpine slate-ivory portal metering pavilion straddling the
 *   drive-through roadway with wrap-around optical blue-grey ribbon glass, cantilevered
 *   slate roof, and hollow 4-strip team-marked parapet trim.
 * - Water rows (Z in [-1.0, +3.0]): NO solid water plane (live sea renders beneath!).
 *   Slim precast reinforced-concrete quay deck supported on 5 pairs of stainless-collared
 *   concrete pilings with wide open water gaps, elevated twin stainless/brass reagent &
 *   oil pipe manifolds on the east flank with brass U-expansion loops, handwheel valves
 *   & articulated tanker coupling arms, stainless west safety handrail, brass depth
 *   gauges, and a centered Swiss slate-ivory/dark-steel diesel-hydraulic box-boom jib
 *   crane hoisting a stainless reagent drum.
 * Tier-2 GEC rules: alpine slate-ivory, Gotthard granite, slate roof, stainless, dark
 * steel, brass accents, optical blue-grey glass. NO bare copper!
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#B89A58", { seed: 1408, roughness: 0.44, metalness: 0.62 });
    const hw = w * 0.46;
    const hd = d * 0.47;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, h, 0.085), steel);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.065, 0.065, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.065, 0.065);
    for (const hy of [0.34, h - 0.12]) {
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
    const granite = materials.createArmorMaterial("#5D6366", { seed, seamCount: 1, rivetDensity: 0.0 });
    const ivory = materials.createArmorMaterial("#A8A394", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const dark = materials.createMetalMaterial("#2B3136", { seed: seed + 2, roughness: 0.68, metalness: 0.48 });
    const stainless = materials.createMetalMaterial("#9AA4AC", { seed: seed + 3, roughness: 0.48, metalness: 0.65 });

    const chunks = [
        [0.06, 0.16, -2.02, 1.16, 0.28, 0.88, 0.12, ivory],
        [-0.48, 0.12, -2.52, 0.62, 0.20, 0.68, -0.24, granite],
        [-0.14, 0.11, -0.34, 0.94, 0.14, 0.44, -0.14, granite],
        [0.16, 0.11, 0.98, 0.88, 0.14, 0.42, 0.18, granite],
        [-0.08, 0.12, 2.26, 0.98, 0.16, 0.50, -0.10, ivory],
        [0.14, 0.18, 2.16, 0.48, 0.14, 0.62, 0.34, dark]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    // Ruptured stainless pipe manifold fragments across open water gaps
    for (const [x, y, z, rx, ry] of [
        [0.44, 0.18, 0.36, 0.18, -0.22],
        [0.38, 0.17, 1.62, -0.16, 0.26]
    ]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 8), stainless);
        pipe.position.set(x, y, z);
        pipe.rotation.set(Math.PI * 0.5 + rx, ry, 0.12);
        g.add(pipe);
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 6, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    // Tier-2 GEC palette — strictly NO bare copper!
    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1401, seamCount: 3, rivetDensity: 0.12 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1402, seamCount: 2, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1403, seamCount: 4, rivetDensity: 0.12 });
    const graniteDark = materials.createArmorMaterial("#545B5F", { seed: 1404, seamCount: 3, rivetDensity: 0.14 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1405, seamCount: 3, rivetDensity: 0.16 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 1406, roughness: 0.36, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 1407, roughness: 0.48, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1409, roughness: 0.34, metalness: 0.78 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.16,
        metalness: 0.44
    });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9AE38", "#2B3137");

    const meterWarm = materials.createEmissiveMaterial("#FFE1A6", 1.12);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.45);
    const beaconAmber = materials.createEmissiveMaterial("#FFB84D", 1.30);
    const emissiveMats = [meterWarm, beaconRed, beaconAmber];
    const baseEmissiveIntensities = [1.12, 1.45, 1.30];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- LAND ROWS (Z in [-3.0, -1.0]): Dressed Gotthard-Granite Abutment & Glazed Portal Pavilion ---
    const quay = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 1.84), granite);
    quay.position.set(0, 0.12, -1.96);
    body.add(quay);

    const quayFace = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.14), graniteDark);
    quayFace.position.set(0, 0.08, -1.06);
    body.add(quayFace);

    const quayHazard = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.05, 0.14), hazardMat);
    quayHazard.position.set(0, 0.25, -1.11);
    body.add(quayHazard);

    // Precision precast roadway slab across the shore abutment
    const shoreLane = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 1.80), ivory);
    shoreLane.position.set(-0.08, 0.26, -1.96);
    body.add(shoreLane);

    // Horizontal stainless reagent buffer tank on west landward margin with brass dial gauges
    const tankX = -0.68;
    const tankZ = -2.42;
    for (const sz of [-0.26, 0.26]) {
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.10), graniteDark);
        saddle.position.set(tankX, 0.31, tankZ + sz);
        body.add(saddle);
    }
    const bufferTank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.76, 12), stainless);
    bufferTank.rotation.x = Math.PI * 0.5;
    bufferTank.position.set(tankX, 0.46, tankZ);
    body.add(bufferTank);
    for (const sz of [-0.24, 0.24]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12), brass);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(tankX, 0.46, tankZ + sz);
        body.add(ring);
    }
    const gaugeDome = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.10, 8), brass);
    gaugeDome.position.set(tankX, 0.64, tankZ);
    body.add(gaugeDome);

    // --- Centered Portal Metering & Pump Pavilion Straddling the Shore Roadway ---
    // Distinct layout: unlike UNCC west blockhouse or NALF east camo shack, this bridges the lane!
    const pavZ = -1.72;
    const pavW = 1.66;
    const pavD = 0.88;
    const legH = 0.46;
    const cabY = 0.24 + legH; // 0.70 bottom of elevated glazed bridge room

    // East pump-house pier + West support portal pier leaving 0.90 wide vehicle pass-through
    const pierW = new THREE.Mesh(new THREE.BoxGeometry(0.28, legH, pavD - 0.08), ivory);
    pierW.position.set(-0.66, 0.24 + legH * 0.5, pavZ);
    body.add(pierW);
    const pierE = new THREE.Mesh(new THREE.BoxGeometry(0.42, legH, pavD - 0.04), ivory);
    pierE.position.set(0.60, 0.24 + legH * 0.5, pavZ);
    body.add(pierE);

    const pumpDoor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.30), darkSteel);
    pumpDoor.position.set(0.38, 0.42, pavZ);
    body.add(pumpDoor);

    // Elevated glazed metering bridge room spanning across both piers
    const bridgeBox = new THREE.Mesh(new THREE.BoxGeometry(pavW, 0.38, pavD), ivory);
    bridgeBox.position.set(0.02, cabY + 0.19, pavZ);
    body.add(bridgeBox);

    // Wrap-around optical blue-grey ribbon windows + warm illuminated control bay
    const winS = new THREE.Mesh(new THREE.BoxGeometry(pavW - 0.16, 0.18, 0.05), opticalGlass);
    winS.position.set(0.02, cabY + 0.21, pavZ + pavD * 0.5 + 0.01);
    body.add(winS);
    const winN = new THREE.Mesh(new THREE.BoxGeometry(pavW - 0.16, 0.18, 0.05), opticalGlass);
    winN.position.set(0.02, cabY + 0.21, pavZ - pavD * 0.5 - 0.01);
    body.add(winN);
    const winGlow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.055), meterWarm);
    winGlow.position.set(0.02, cabY + 0.21, pavZ + pavD * 0.5 + 0.015);
    body.add(winGlow);
    for (const sx of [-1, 1]) {
        const winSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, pavD - 0.16), opticalGlass);
        winSide.position.set(0.02 + sx * (pavW * 0.5 + 0.01), cabY + 0.21, pavZ);
        body.add(winSide);
    }

    // Cantilevered flat slate roof slab + hollow 4-strip team-marked parapet trim
    const roofY = cabY + 0.42; // 1.12
    const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.16, 0.08, pavD + 0.16), slateRoof);
    pavRoof.position.set(0.02, roofY, pavZ);
    body.add(pavRoof);

    const rimW = pavW + 0.18;
    const rimD = pavD + 0.18;
    const rimT = 0.09;
    const rimH = 0.075;
    for (const side of [-1, 1]) {
        const rNS = new THREE.Mesh(new THREE.BoxGeometry(rimW, rimH, rimT), ivoryHi);
        rNS.position.set(0.02, roofY + 0.06, pavZ + side * (rimD * 0.5 - rimT * 0.5));
        markTeam(rNS);
        body.add(rNS);
        const rEW = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, rimD - rimT * 2), ivoryHi);
        rEW.position.set(0.02 + side * (rimW * 0.5 - rimT * 0.5), roofY + 0.06, pavZ);
        markTeam(rEW);
        body.add(rEW);
    }

    // Brass rooftop anemometer / telemetry mast on east side of pavilion (apex ~1.50 < 1.6)
    const mastX = 0.58;
    const mastZ = pavZ - 0.16;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.30, 8), stainless);
    mast.position.set(mastX, roofY + 0.19, mastZ);
    body.add(mast);
    const crossVane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.022), brass);
    crossVane.position.set(mastX, roofY + 0.30, mastZ);
    body.add(crossVane);
    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), beaconRed);
    topBeacon.position.set(mastX, roofY + 0.37, mastZ);
    body.add(topBeacon);

    // --- WATER ROWS (Z in [-1.0, +3.0]): Slim Precast Concrete Quay on Stainless-Collared Pilings ---
    // CRITICAL: NO solid water plane — wide open water shows between every piling pair!
    const pileZs = [-0.60, 0.24, 1.08, 1.92, 2.70];
    const deckY = 0.42;
    for (const pz of pileZs) {
        for (const px of [-0.54, 0.54]) {
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.44, 10), graniteDark);
            pile.position.set(px, 0.20, pz);
            body.add(pile);
            // Precision stainless waterline collar
            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.07, 10), stainless);
            collar.position.set(px, 0.14, pz);
            body.add(collar);
        }
        // Precast concrete crosshead cap beam under slim quay slab
        const capBeam = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.09, 0.15), granite);
        capBeam.position.set(0, deckY - 0.08, pz);
        body.add(capBeam);
    }

    // Brass water-level depth gauge posts on shore-side pilings
    for (const sx of [-1, 1]) {
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), brass);
        gauge.position.set(sx * 0.65, 0.22, -0.60);
        body.add(gauge);
    }

    // Slim reinforced-concrete quay deck with crisp alpine slate-ivory roadway surface
    const deckLen = 3.84;
    const deckMidZ = 0.88;
    const deckW = 1.32;
    const subDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.08, deckLen), granite);
    subDeck.position.set(0, deckY - 0.02, deckMidZ);
    body.add(subDeck);

    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.10, 0.04, deckLen - 0.06), ivory);
    topSlab.position.set(-0.04, deckY + 0.03, deckMidZ);
    body.add(topSlab);

    // Subtle transverse concrete expansion joints across the slim quay deck
    for (const jz of [-0.20, 0.64, 1.48, 2.32]) {
        const joint = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.015, 0.03), graniteDark);
        joint.position.set(-0.12, deckY + 0.052, jz);
        body.add(joint);
    }

    // Shore-to-quay transition ramp
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.42), ivoryHi);
    ramp.position.set(-0.08, 0.34, -0.96);
    ramp.rotation.x = -0.34;
    body.add(ramp);

    // Targeted hollow team-marked outer coping strips on port/starboard mid-quay & quay head
    for (const side of [-1, 1]) {
        const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 0.82), ivoryHi);
        sideTrim.position.set(side * (deckW * 0.5 - 0.03), deckY + 0.06, 0.66);
        markTeam(sideTrim);
        body.add(sideTrim);
    }
    const headHazard = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.045, 0.14), hazardMat);
    headHazard.position.set(0, deckY + 0.06, 2.72);
    body.add(headHazard);

    // West-side stainless safety handrail + stainless twin-bitt mooring bollards
    for (const pz of [-0.42, 0.34, 1.10, 1.86]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.035), stainless);
        post.position.set(-0.60, deckY + 0.14, pz);
        body.add(post);
    }
    const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.03, 2.34), stainless);
    handrail.position.set(-0.60, deckY + 0.23, 0.72);
    body.add(handrail);

    for (const bz of [-0.04, 0.84, 1.72, 2.52]) {
        for (const sx of [-1, 1]) {
            if (sx === 1 && bz < 2.2) continue; // east edge carries reagent pipe manifold
            const bBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.16), darkSteel);
            bBase.position.set(sx * 0.58, deckY + 0.06, bz);
            body.add(bBase);
            for (const oz of [-0.04, 0.04]) {
                const bitt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.14, 8), darkSteel);
                bitt.position.set(sx * 0.58, deckY + 0.13, bz + oz);
                body.add(bitt);
            }
        }
    }

    // --- East-Flank Reagent & Oil Pipe Manifolds (Rhine chemical tanker unloading lines) ---
    const pipeRunLen = 3.24;
    const pipeMidZ = 0.22; // spans from shore pump house (-1.40) out to tanker coupling header (+1.84)
    for (const [px, py, mat] of [
        [0.44, deckY + 0.16, stainless],
        [0.56, deckY + 0.16, stainless],
        [0.50, deckY + 0.26, brass]
    ]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, pipeRunLen, 8), mat);
        pipe.rotation.x = Math.PI * 0.5;
        pipe.position.set(px, py, pipeMidZ);
        body.add(pipe);
    }
    // Pipe rack stanchions + brass handwheel valves + U-shaped thermal expansion loop
    for (const sz of [-0.62, 0.10, 0.82, 1.54]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.045), darkSteel);
        rack.position.set(0.50, deckY + 0.15, sz);
        body.add(rack);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 6, 10), brass);
        wheel.position.set(0.50, deckY + 0.31, sz);
        body.add(wheel);
    }
    // Brass U-expansion loop rising neatly at mid-quay
    const expLoop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 12, Math.PI), brass);
    expLoop.rotation.y = Math.PI * 0.5;
    expLoop.position.set(0.50, deckY + 0.26, 0.46);
    body.add(expLoop);

    // Two articulated amphibious-tanker unloading arms at the manifold header (Z ~ 1.30 & 1.76)
    const couplingArms = [];
    for (const az of [1.26, 1.76]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(0.56, deckY + 0.22, az);
        body.add(armPivot);
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.22, 8), brass);
        riser.position.set(0, 0.11, 0);
        armPivot.add(riser);
        const reach = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 8), stainless);
        reach.rotation.z = -1.10;
        reach.position.set(0.09, 0.20, 0);
        armPivot.add(reach);
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.10, 8), brass);
        nozzle.position.set(0.18, 0.12, 0);
        armPivot.add(nozzle);
        couplingArms.push(armPivot);
    }

    // --- Centered Swiss Diesel-Hydraulic Box-Boom Jib Crane at Seaward Head ---
    const craneX = -0.08;
    const craneZ = 2.16;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.22, 12), graniteDark);
    pedestal.position.set(craneX, deckY + 0.15, craneZ);
    body.add(pedestal);
    const ringGear = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12), brass);
    ringGear.position.set(craneX, deckY + 0.28, craneZ);
    body.add(ringGear);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(craneX, deckY + 0.31, craneZ);
    body.add(cranePivot);

    // Rounded-edge alpine slate-ivory diesel-hydraulic turret cab with optical glass window
    const turretBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.38), ivory);
    turretBody.position.set(0, 0.14, -0.04);
    cranePivot.add(turretBody);
    const turretRoof = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.40), slateRoof);
    turretRoof.position.set(0, 0.29, -0.04);
    cranePivot.add(turretRoof);
    const turretBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.24), ivoryHi);
    turretBand.position.set(0, 0.22, -0.06);
    markTeam(turretBand);
    cranePivot.add(turretBand);
    const turretWin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.04), opticalGlass);
    turretWin.position.set(0, 0.17, 0.16);
    cranePivot.add(turretWin);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 7), darkSteel);
    exhaust.position.set(-0.11, 0.35, -0.16);
    cranePivot.add(exhaust);

    // Tapered welded box-girder jib boom + visible hydraulic luffing ram (no open lattice, no wood)
    const boomLen = 0.76;
    const boomPitch = -0.68; // apex = 0.73 + 0.22 + sin(0.68)*0.76 ~= 1.43 < headroom 1.6
    const boxBoom = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.10, boomLen), darkSteel);
    boxBoom.position.set(0, 0.22 + Math.sin(-boomPitch) * boomLen * 0.5, 0.08 + Math.cos(-boomPitch) * boomLen * 0.5);
    boxBoom.rotation.x = boomPitch;
    cranePivot.add(boxBoom);

    const boomStripe = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.04, 0.28), ivoryHi);
    boomStripe.position.set(0, 0.22 + Math.sin(-boomPitch) * 0.38, 0.08 + Math.cos(-boomPitch) * 0.38);
    boomStripe.rotation.x = boomPitch;
    cranePivot.add(boomStripe);

    // Stainless hydraulic luffing cylinder piston under the box boom
    const ramCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 8), brass);
    ramCyl.position.set(0, 0.23, 0.22);
    ramCyl.rotation.x = Math.PI * 0.5 + boomPitch * 0.85;
    cranePivot.add(ramCyl);
    const ramRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), stainless);
    ramRod.position.set(0, 0.34, 0.32);
    ramRod.rotation.x = Math.PI * 0.5 + boomPitch * 0.85;
    cranePivot.add(ramRod);

    const tipY = 0.22 + Math.sin(-boomPitch) * boomLen;
    const tipZ = 0.08 + Math.cos(-boomPitch) * boomLen;

    // Hoist cable + suspended sealed stainless reagent cylinder
    const hoistGroup = new THREE.Group();
    hoistGroup.position.set(0, tipY, tipZ);
    cranePivot.add(hoistGroup);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 6), darkSteel);
    wire.position.set(0, -0.16, 0);
    hoistGroup.add(wire);
    const reagentDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10), stainless);
    reagentDrum.position.set(0, -0.36, 0);
    hoistGroup.add(reagentDrum);
    const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 10), brass);
    drumBand.position.set(0, -0.36, 0);
    hoistGroup.add(drumBand);

    // Precision stainless marine beacons on quay head corners
    for (const bx of [-0.58, 0.58]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.22, 8), stainless);
        post.position.set(bx, deckY + 0.15, 2.66);
        body.add(post);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), beaconAmber);
        lamp.position.set(bx, deckY + 0.28, 2.66);
        body.add(lamp);
    }

    // Isotropic scaffold, damage scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.48);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.14, roofY + 0.05, pavZ + 0.04, 0.24, false],
        [-0.08, deckY + 0.06, 0.44, 0.26, false],
        [-0.10, deckY + 0.06, 1.54, 0.30, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1419);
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
                            cranePivot.rotation.y = 0.20 + Math.sin(phase) * 0.12;
                            hoistGroup.position.y = tipY + Math.sin(phase) * 0.015;
                            for (const arm of couplingArms) arm.rotation.y = Math.sin(phase) * 0.06;
                            beaconRed.emissiveIntensity = 1.15 + Math.sin(phase) * 0.30;
                            beaconAmber.emissiveIntensity = 1.10 + Math.cos(phase) * 0.25;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = 0.20 + Math.sin(phase) * 0.58;
                            hoistGroup.position.y = tipY + Math.sin(phase * 2) * 0.04;
                            couplingArms[0].rotation.y = 0.22 + Math.sin(phase) * 0.24;
                            couplingArms[1].rotation.y = 0.22 + Math.cos(phase) * 0.24;
                            beaconRed.emissiveIntensity = f % 2 === 1 ? 2.3 : 0.85;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.85;
                        } else {
                            cranePivot.rotation.y = 0.20;
                            hoistGroup.position.y = tipY;
                            for (const arm of couplingArms) arm.rotation.y = 0;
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
