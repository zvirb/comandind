/**
 * Faction B 1950s NALF Hidden Boatyard (GB-W21, sprite id `b-1950-boat-slip`, 6x4 tiles, 4 shore facings).
 * Period look (1947-1956 dhow yards & hidden coastal torpedo-boat coves):
 * built in true isotropic tile units inside `facingPivot` under `zScaleGroup`
 * (`scale.z = Z_DEPTH_SCALE`) so all 4 cardinal shore directions (0=water S,
 * 1=water E, 2=water N, 3=water W) align cleanly to exact 6x4 / 4x6 tiles.
 * - Shore rows (Z in [-2.0, 0.0]): irregular sandy rocky cove bank (no concrete quay),
 *   weathered timber plank deck walkway, corrugated-tin & timber sawmill shed with stacked
 *   lumber logs, canvas gear lean-to with oil drums & coiled ropes, hand-cranked wooden
 *   derrick crane (rotates/hoists in `active`), team-coloured roof banner & shore pennant,
 *   and warm amber work lantern (dark in `unpowered`).
 * - Water rows (Z in [0.0, +2.0]): NO solid water plane (live sea renders beneath!).
 *   Twin crooked-piling rough wooden slipway piers framing an open transparent cove
 *   wet-dock holding a refitted wooden torpedo-boat hull on timber cradles with twin
 *   flank torpedo tubes, team-coloured cabin cap, draped perforated desert/olive camo
 *   netting partially concealing the slipway, and pulsing blue-white welding sparks in
 *   `active`. Zero futuristic tech, concrete quays, screens, or green crystals.
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createCoveSandMaterial(THREE, seed = 1141) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#A28B62";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(194,168,120,0.20)" : "rgba(116,92,58,0.18)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 18 + rng() * 44, 10 + rng() * 24, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
        const d = (rng() - 0.5) * 42;
        const r = Math.max(0, Math.min(255, Math.round(162 + d)));
        const g = Math.max(0, Math.min(255, Math.round(139 + d)));
        const b = Math.max(0, Math.min(255, Math.round(98 + d)));
        ctx.fillStyle = `rgba(${r},${g},${b},0.34)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 1);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createPlankDeckMaterial(THREE, baseHex = "#7A5D3E", seed = 1142) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#3A2C1D";
    ctx.fillRect(0, 0, size, size);

    const planks = 10;
    const pitch = size / planks;
    for (let i = 0; i < planks; i++) {
        const y = Math.round(i * pitch);
        const shade = Math.round((rng() - 0.5) * 24);
        const clean = baseHex.replace("#", "");
        const num = parseInt(clean, 16);
        const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + shade));
        const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + shade));
        const b = Math.max(0, Math.min(255, (num & 255) + shade));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(0, y + 2, size, Math.round(pitch - 3));
        ctx.fillStyle = "rgba(255,240,210,0.10)";
        ctx.fillRect(0, y + 2, size, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0.04 });
}

function createCorrugatedTinMaterial(THREE, baseHex = "#84867E", seed = 1143) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    const ribs = 18;
    const pitch = size / ribs;
    for (let x = 0; x < size; x++) {
        const w = Math.sin((x / pitch) * Math.PI * 2);
        ctx.fillStyle = w >= 0
            ? `rgba(255,255,255,${w * 0.16})`
            : `rgba(18,20,22,${-w * 0.24})`;
        ctx.fillRect(x, 0, 1, size);
    }
    // Salt-air rust streaks
    for (let i = 0; i < 340; i++) {
        ctx.fillStyle = rng() > 0.35 ? "rgba(120,66,38,0.18)" : "rgba(42,36,30,0.12)";
        ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 6, 8 + rng() * 20);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.62,
        metalness: 0.48,
        side: THREE.DoubleSide
    });
}

function createCamoNetMaterial(THREE, seed = 1144) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(68,60,40,0.78)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= size; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
    }
    const colors = ["#9C8A5C", "#6E6C46", "#87774E", "#5A5A3A", "#AD9666"];
    for (let i = 0; i < 165; i++) {
        ctx.save();
        ctx.translate(rng() * size, rng() * size);
        ctx.rotate((rng() - 0.5) * 1.5);
        ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
        const w = 14 + rng() * 26;
        const h = 7 + rng() * 14;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        alphaTest: 0.25,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createBoatHullShape(THREE) {
    // Top-down plan facing +Z (sharp bow at +Y in 2D shape -> mapped to +Z after rotateX)
    const s = new THREE.Shape();
    s.moveTo(-0.36, -0.78);
    s.lineTo(0.36, -0.78);
    s.lineTo(0.42, -0.10);
    s.quadraticCurveTo(0.40, 0.50, 0.0, 0.94);
    s.quadraticCurveTo(-0.40, 0.50, -0.42, -0.10);
    s.closePath();
    return s;
}

function makeTimberScaffold(THREE, timberMat, ropeMat, w, d, h) {
    const g = new THREE.Group();
    const hw = w * 0.46;
    const hd = d * 0.45;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, h, 6), timberMat);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    for (const hy of [0.42, h - 0.16]) {
        for (const sx of [-hw, hw]) {
            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, hd * 2, 5), ropeMat);
            rail.rotation.x = Math.PI / 2;
            rail.position.set(sx, hy, 0);
            g.add(rail);
        }
        for (const sz of [-hd, hd]) {
            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, hw * 2, 5), ropeMat);
            rail.rotation.z = Math.PI / 2;
            rail.position.set(0, hy, sz);
            g.add(rail);
        }
    }
    return g;
}

function makeBoatyardRubble(THREE, materials, seed = 1160) {
    const g = new THREE.Group();
    const rng = mulberry32(seed);
    const charWood = materials.createArmorMaterial("#362A1E", { seed, seamCount: 2, rivetDensity: 0.02 });
    const plank = materials.createArmorMaterial("#6D5338", { seed: seed + 1, seamCount: 2, rivetDensity: 0.02 });
    const rustTin = materials.createMetalMaterial("#5C4234", { seed: seed + 2, roughness: 0.78, metalness: 0.35 });

    // Shore rubble piles (sawmill collapse & lean-to wreckage)
    const chunks = [
        [1.55, 0.18, -1.08, 1.35, 0.24, 0.92, 0.22, rustTin],
        [-1.65, 0.16, -1.16, 1.05, 0.20, 0.80, -0.28, charWood],
        [-0.35, 0.16, -0.68, 0.90, 0.18, 0.44, 0.45, plank],
        [-2.36, 0.10, 0.82, 0.56, 0.14, 1.15, 0.12, charWood],
        [2.36, 0.10, 0.78, 0.56, 0.14, 1.10, -0.18, charWood]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    // Splintered pier pilings sticking crookedly from cove edges
    for (let i = 0; i < 10; i++) {
        const side = i < 5 ? -2.36 : 2.36;
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.55 + rng() * 0.35, 6), charWood);
        pile.position.set(side + (rng() - 0.5) * 0.45, 0.18, 0.2 + (rng()) * 1.45);
        pile.rotation.set((rng() - 0.5) * 0.75, rng() * Math.PI, (rng() - 0.5) * 0.75);
        g.add(pile);
    }
    // Half-sunk broken wooden boat hull inside wet-dock
    const wreck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 1.18), charWood);
    wreck.position.set(0.08, 0.08, 0.88);
    wreck.rotation.set(0.18, 0.22, -0.22);
    g.add(wreck);
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 6, heightTiles = 4, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandMat = createCoveSandMaterial(THREE, 1141);
    const plankMat = createPlankDeckMaterial(THREE, "#7E603E", 1142);
    const darkPlank = createPlankDeckMaterial(THREE, "#5A432C", 1145);
    const tinRoof = createCorrugatedTinMaterial(THREE, "#8B8E86", 1143);
    const camoNetMat = createCamoNetMaterial(THREE, 1144);
    const timberMat = materials.createArmorMaterial("#6B4E31", { seed: 1146, seamCount: 2, rivetDensity: 0.06 });
    const pilingMat = materials.createArmorMaterial("#4A3A28", { seed: 1147, seamCount: 2, rivetDensity: 0.04 });
    const canvasTan = materials.createArmorMaterial("#B29C72", { seed: 1148, seamCount: 2, rivetDensity: 0.06 });
    const rockMat = materials.createArmorMaterial("#7F7666", { seed: 1149, seamCount: 1, rivetDensity: 0.02 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#C92424", { seed: 1150, seamCount: 2, rivetDensity: 0.16 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 1151, roughness: 0.56, metalness: 0.66 });
    const rustSteel = materials.createMetalMaterial("#744834", { seed: 1152, roughness: 0.72, metalness: 0.44 });
    const hullMat = materials.createArmorMaterial("#4D5255", { seed: 1153, seamCount: 3, rivetDensity: 0.35 });
    const teakDeck = createPlankDeckMaterial(THREE, "#8C6942", 1154);
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9C8458", roughness: 0.96, metalness: 0.02 });
    const drumAmber = materials.createMetalMaterial("#AD702B", { seed: 1155, roughness: 0.50, metalness: 0.50 });
    const drumOlive = materials.createMetalMaterial("#5A6044", { seed: 1156, roughness: 0.56, metalness: 0.46 });
    const sandbagMat = materials.createArmorMaterial("#A59270", { seed: 1157, seamCount: 1, rivetDensity: 0.02 });

    const lanternGlow = materials.createEmissiveMaterial("#FFB84D", 1.55);
    const portholeGlow = materials.createEmissiveMaterial("#FFE094", 1.15);
    const weldCoreGlow = materials.createEmissiveMaterial("#7CE6FF", 2.9);
    const weldSparkGlow = materials.createEmissiveMaterial("#FFE88A", 2.4);
    const emissiveMats = [lanternGlow, portholeGlow, weldCoreGlow, weldSparkGlow];
    const baseEmissiveIntensities = [1.55, 1.15, 2.9, 2.4];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    const rng = mulberry32(1158);

    // --- SHORE HALF (Z in [-2.0, 0.0]): Sandy Rocky Cove Bank (NO concrete quay) ---
    const shoreShape = new THREE.Shape();
    shoreShape.moveTo(-2.90, -1.94);
    shoreShape.lineTo(2.90, -1.94);
    shoreShape.lineTo(2.92, -0.18);
    shoreShape.quadraticCurveTo(1.75, 0.06, 0.40, -0.06);
    shoreShape.quadraticCurveTo(-0.85, -0.18, -2.05, 0.02);
    shoreShape.lineTo(-2.92, -0.16);
    shoreShape.closePath();

    const shoreGeo = new THREE.ExtrudeGeometry(shoreShape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2
    });
    shoreGeo.rotateX(Math.PI / 2);
    const shoreMesh = new THREE.Mesh(shoreGeo, sandMat);
    shoreMesh.position.y = 0.20;
    shoreMesh.receiveShadow = true;
    body.add(shoreMesh);

    // Scattered coastal cove boulders along shore bank
    for (const [rx, rz, rs] of [
        [-2.70, -0.10, 0.18], [-1.72, -0.18, 0.14], [1.18, -0.16, 0.15],
        [2.72, -0.12, 0.19], [-2.56, -1.72, 0.16], [2.62, -1.68, 0.17],
        [0.12, -1.80, 0.14]
    ]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
        rock.position.set(rx, 0.18, rz);
        rock.scale.set(1.3, 0.62, 1.0);
        rock.rotation.y = rng() * Math.PI;
        body.add(rock);
    }

    // Weathered rough timber boardwalk deck spanning the shore edge
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.36, 0.08, 0.62), plankMat);
    deck.position.set(0, 0.24, -0.34);
    body.add(deck);

    // --- Corrugated-Tin & Timber Sawmill Shed (East Shore Flank) ---
    const shedX = 1.56;
    const shedZ = -1.18;
    const shedW = 2.02;
    const shedD = 1.24;

    const shedWalls = new THREE.Mesh(new THREE.BoxGeometry(shedW, 0.86, shedD), darkPlank);
    shedWalls.position.set(shedX, 0.63, shedZ);
    body.add(shedWalls);

    // Open timber work-bay dark opening facing the cove
    const shedBay = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.64, 0.08), darkSteel);
    shedBay.position.set(shedX - 0.16, 0.52, shedZ + shedD * 0.5 + 0.01);
    body.add(shedBay);

    // Corner timber posts
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.94, 0.10), timberMat);
            p.position.set(shedX + sx * (shedW * 0.5), 0.66, shedZ + sz * (shedD * 0.5));
            body.add(p);
        }
    }

    // Sloped corrugated-tin roof + team-coloured cloth banner draped on roof
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(shedW + 0.24, 0.08, shedD + 0.30), tinRoof);
    shedRoof.position.set(shedX, 1.12, shedZ + 0.04);
    shedRoof.rotation.x = 0.14;
    body.add(shedRoof);

    const roofBanner = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.05, 0.56), teamAccent);
    roofBanner.position.set(shedX - 0.08, 1.18, shedZ - 0.06);
    roofBanner.rotation.x = 0.14;
    markTeam(roofBanner);
    body.add(roofBanner);

    // Stacked cut lumber planks & timber logs beside sawmill shed
    for (let i = 0; i < 4; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.94, 7), timberMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(shedX + 0.42, 0.28 + (i >= 2 ? 0.14 : 0), shedZ + shedD * 0.5 + 0.24 + (i % 2) * 0.16);
        body.add(log);
    }

    // --- Canvas-Roofed Gear Lean-To & Fuel Cache (West Shore Flank) ---
    const ltX = -1.72;
    const ltZ = -1.24;
    for (const [ox, oz] of [[-0.68, -0.46], [0.68, -0.46], [-0.68, 0.46], [0.68, 0.46]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.88, 6), timberMat);
        p.position.set(ltX + ox, 0.62, ltZ + oz);
        body.add(p);
    }
    const ltRoof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.05, 1.12), canvasTan);
    ltRoof.position.set(ltX, 1.06, ltZ);
    ltRoof.rotation.x = 0.14;
    body.add(ltRoof);
    const ltStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.36), teamAccent);
    ltStripe.position.set(ltX, 1.09, ltZ - 0.06);
    ltStripe.rotation.x = 0.14;
    markTeam(ltStripe);
    body.add(ltStripe);

    // Oil drums, crates & sandbags under/beside lean-to
    for (const [dx, dz, mat] of [
        [-2.08, -1.04, drumAmber], [-1.78, -1.02, rustSteel], [-1.92, -0.78, drumOlive],
        [2.68, -0.84, drumAmber], [2.66, -1.16, drumOlive]
    ]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.36, 9), mat);
        drum.position.set(dx, 0.38, dz);
        body.add(drum);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.36), plankMat);
    crate.position.set(-1.32, 0.34, -1.24);
    body.add(crate);
    for (let i = 0; i < 3; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.18), sandbagMat);
        bag.position.set(-2.36 + i * 0.26, 0.26, -1.68);
        body.add(bag);
    }

    // Shore pennant pole (west shore corner)
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 1.32, 6), timberMat);
    flagPole.position.set(-2.58, 0.86, -0.44);
    body.add(flagPole);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(-2.58, 1.38, -0.44);
    body.add(flagPivot);
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.03), teamAccent);
    pennant.position.set(0.24, 0, 0);
    markTeam(pennant);
    flagPivot.add(pennant);

    // --- Hand-Cranked Wooden Derrick Crane (center-west quay) ---
    const craneX = -0.34;
    const craneZ = -0.62;
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.18, 8), darkSteel);
    craneBase.position.set(craneX, 0.29, craneZ);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(craneX, 0.38, craneZ);
    body.add(cranePivot);

    // Timber A-frame mast & hand-crank winch drum
    for (const mx of [-0.14, 0.14]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.04, 0.08), timberMat);
        leg.position.set(mx, 0.52, 0);
        leg.rotation.z = mx < 0 ? -0.10 : 0.10;
        cranePivot.add(leg);
    }
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.34, 8), rustSteel);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0, 0.28, -0.10);
    cranePivot.add(winchDrum);

    // Angled wooden derrick boom extending over the wet-dock cove
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.66), timberMat);
    boom.position.set(0, 0.80, 0.66);
    boom.rotation.x = -0.44;
    cranePivot.add(boom);

    const hookGroup = new THREE.Group();
    hookGroup.position.set(0, 1.04, 1.32);
    cranePivot.add(hookGroup);
    const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 6), darkSteel);
    hoistCable.position.set(0, -0.27, 0);
    hookGroup.add(hoistCable);
    const slungCrate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.26), plankMat);
    slungCrate.position.set(0, -0.58, 0);
    hookGroup.add(slungCrate);

    // Warm amber work lantern on timber stake near slipway head (dark in `unpowered`)
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.92, 6), timberMat);
    lampPost.position.set(0.76, 0.66, -0.18);
    body.add(lampPost);
    const workLantern = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), lanternGlow);
    workLantern.position.set(0.76, 1.16, -0.18);
    body.add(workLantern);

    // --- WATER HALF (Z in [0.0, +2.0]): NO solid water plane! Twin Wooden Slipway Piers ---
    for (const sx of [-2.36, 2.36]) {
        const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 1.98), plankMat);
        pierDeck.position.set(sx, 0.18, 0.90);
        body.add(pierDeck);

        // Crooked weathered timber pilings along both sides of each pier
        for (const px of [-0.32, 0.32]) {
            for (const pz of [0.16, 0.78, 1.40, 1.82]) {
                const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.42, 7), pilingMat);
                pile.position.set(sx + px, 0.06, pz);
                pile.rotation.z = (rng() - 0.5) * 0.12;
                pile.rotation.x = (rng() - 0.5) * 0.10;
                body.add(pile);
            }
        }
        // Timber mooring bollards & coiled hawser rope
        for (const bz of [0.46, 1.24, 1.72]) {
            const boll = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.24, 7), timberMat);
            boll.position.set(sx + (sx > 0 ? -0.24 : 0.24), 0.32, bz);
            body.add(boll);
        }
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 12), ropeMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.set(sx + (sx > 0 ? 0.18 : -0.18), 0.255, 0.98);
        body.add(coil);
    }

    // --- Open Wet-Dock Slipway Cradle Rails & Wooden Torpedo-Boat Hull ---
    // Low slanted timber slipway rails dipping beneath the boat hull (leaving open sea transparent)
    for (const rx of [-0.52, 0.52]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.78), pilingMat);
        rail.position.set(0.12 + rx, 0.04, 0.76);
        rail.rotation.x = 0.06;
        body.add(rail);
    }

    const boat = new THREE.Group();
    boat.position.set(0.12, 0.08, 0.86);
    body.add(boat);

    // Timber cross-cradle sleepers holding hull clear of cove bottom
    for (const cz of [-0.42, 0.28]) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.11), timberMat);
        sleeper.position.set(0, 0.03, cz);
        boat.add(sleeper);
    }

    // Pointed wooden torpedo-boat hull
    const hullShape = createBoatHullShape(THREE);
    const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.position.set(0, 0.30, 0);
    boat.add(hullMesh);

    const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 1.12), teakDeck);
    deckPlate.position.set(0, 0.32, -0.10);
    boat.add(deckPlate);

    // Raised wooden wheelhouse / cabin with warm glowing porthole windows
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.52), darkPlank);
    cabin.position.set(0, 0.48, -0.16);
    boat.add(cabin);
    const cabinCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.44), teamAccent);
    cabinCap.position.set(0, 0.65, -0.16);
    markTeam(cabinCap);
    boat.add(cabinCap);
    for (const px of [-0.14, 0.14]) {
        const port = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), portholeGlow);
        port.position.set(px, 0.50, 0.11);
        boat.add(port);
    }

    // Twin flank torpedo tubes (classic 1950s coastal torpedo boat silhouette)
    for (const tx of [-0.30, 0.30]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 8), darkSteel);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(tx, 0.38, -0.02);
        boat.add(tube);
    }

    // Animated pulsing blue-white welding arc core & sparks on forward hull repair seam (active only)
    const weldCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), weldCoreGlow);
    weldCore.position.set(-0.24, 0.38, 0.36);
    weldCore.visible = false;
    boat.add(weldCore);
    const weldSparks = [];
    for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), weldSparkGlow);
        sp.visible = false;
        boat.add(sp);
        weldSparks.push({ mesh: sp, ang: (i / 6) * Math.PI * 2, spd: 0.18 + (i % 3) * 0.08 });
    }

    // --- Draped Perforated Camouflage Netting Partially Concealing Slipway & West Pier ---
    const netCanopy = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.48), camoNetMat);
    netCanopy.rotation.x = -Math.PI / 2 + 0.12;
    netCanopy.rotation.z = -0.10;
    netCanopy.position.set(-1.38, 1.28, 0.62);
    body.add(netCanopy);
    for (const [px, pz, ph] of [[-2.44, 1.32, 1.06], [-0.46, 1.32, 1.02]]) {
        const np = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, ph, 6), timberMat);
        np.position.set(px, 0.20 + ph * 0.5, pz);
        body.add(np);
    }

    // East pier partial camo drape
    const eastNet = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.08), camoNetMat);
    eastNet.rotation.x = -Math.PI / 2 + 0.16;
    eastNet.rotation.z = 0.14;
    eastNet.position.set(2.18, 1.08, 0.86);
    body.add(eastNet);
    const eastNetPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.88, 6), timberMat);
    eastNetPole.position.set(2.62, 0.64, 1.36);
    body.add(eastNetPole);

    // --- Isotropic Timber Scaffold, Scorches & Rubble (rotates on all 4 facings!) ---
    const scaffold = makeTimberScaffold(THREE, timberMat, ropeMat, widthTiles, heightTiles, 1.54);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [shedX - 0.12, 1.20, shedZ, 0.44, false],
        [-1.72, 1.12, -1.24, 0.38, false],
        [2.36, 0.26, 0.82, 0.34, true],
        [0.12, 0.66, 0.08, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeBoatyardRubble(THREE, materials, 1160);
    facingPivot.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames, facing = 0) {
            // Match b-naval-yard.mjs / a-naval-yard.mjs exact 4-facing shore rotation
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
                        const t = f / Math.max(1, total);
                        const phase = t * Math.PI * 2;

                        if (mode === "active") {
                            cranePivot.rotation.y = 0.22 + Math.sin(phase) * 0.42;
                            hookGroup.position.y = 1.04 + Math.cos(phase) * 0.14;
                            flagPivot.rotation.y = Math.sin(phase * 2) * 0.24;
                            lanternGlow.emissiveIntensity = f % 2 === 0 ? 1.95 : 1.3;
                            portholeGlow.emissiveIntensity = 1.35;

                            weldCore.visible = f % 2 === 0;
                            weldCoreGlow.emissiveIntensity = f % 2 === 0 ? 3.4 : 1.5;
                            weldSparkGlow.emissiveIntensity = 2.6;
                            weldSparks.forEach((sp, i) => {
                                sp.mesh.visible = true;
                                const burst = (t * 2 + i * 0.18) % 1;
                                sp.mesh.position.set(
                                    -0.24 + Math.cos(sp.ang) * sp.spd * burst,
                                    0.38 + Math.sin(burst * Math.PI) * 0.26,
                                    0.36 + Math.sin(sp.ang) * sp.spd * burst
                                );
                                const sc = Math.max(0.25, 1.0 - burst * 0.75);
                                sp.mesh.scale.set(sc, sc, sc);
                            });
                        } else if (mode === "idle") {
                            cranePivot.rotation.y = 0.16 + Math.sin(phase) * 0.08;
                            hookGroup.position.y = 1.04;
                            flagPivot.rotation.y = Math.sin(phase) * 0.12;
                            lanternGlow.emissiveIntensity = 1.55;
                            portholeGlow.emissiveIntensity = 1.15;
                            weldCore.visible = false;
                            weldSparks.forEach((sp) => {
                                sp.mesh.visible = false;
                            });
                        } else if (mode === "unpowered") {
                            cranePivot.rotation.y = 0.16;
                            hookGroup.position.y = 1.04;
                            flagPivot.rotation.y = 0;
                            lanternGlow.emissiveIntensity = 0.0;
                            portholeGlow.emissiveIntensity = 0.0;
                            weldCoreGlow.emissiveIntensity = 0.0;
                            weldSparkGlow.emissiveIntensity = 0.0;
                            weldCore.visible = false;
                            weldSparks.forEach((sp) => {
                                sp.mesh.visible = false;
                            });
                        } else {
                            // damaged / critical
                            cranePivot.rotation.y = mode === "critical" ? 0.55 : 0.16;
                            hookGroup.position.y = mode === "critical" ? 0.90 : 1.04;
                            flagPivot.rotation.y = 0;
                            weldCore.visible = false;
                            weldSparks.forEach((sp) => {
                                sp.mesh.visible = false;
                            });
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
