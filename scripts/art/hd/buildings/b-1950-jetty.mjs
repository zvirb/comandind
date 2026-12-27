/**
 * Faction B 1950s NALF Wooden Jetty (GB-W22, sprite id `b-1950-jetty`, 2x6 tiles, 4 shore facings).
 * Real-world inspiration: improvised 1947-1956 fishing harbours and coastal timber jetties.
 * Built in true isotropic tile units inside `facingPivot` under `zScaleGroup`
 * (`scale.z = Z_DEPTH_SCALE`) so all 4 cardinal shore directions (0=water S,
 * 1=water E, 2=water N, 3=water W) align cleanly with exact 2x6 / 6x2 grid tiles.
 * Layout (distinct silhouette, mirrored & lower vs UNCC Mulberry pier):
 * - Land rows (Z in [-3.0, -1.0]): irregular desert stone & sandbag embankment with
 *   sun-bleached timber sleeper vehicle track on the west side, and a patched
 *   corrugated-tin cargo shack on the east flank under a mono-pitch roof and
 *   perforated camo net overhang, targeted team-colour fascia strip & pennant,
 *   coiled ropes, crates, and oil drums.
 * - Water rows (Z in [-1.0, +3.0]): NO solid water plane (live sea renders beneath!).
 *   Uneven weathered timber plank deck on crooked tarred timber pilings with diagonal
 *   X-bracing and wide open water gaps, 8 hung black rubber tyre fenders, rope-wrapped
 *   wood bollards, hurricane oil lanterns, and a rustic hand-winched wooden swing
 *   derrick on the west seaward flank hoisting a burlap cargo sack.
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

function createSandbankMaterial(THREE, seed = 1351) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);
    ctx.fillStyle = "#9C845D";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(182,158,116,0.22)" : "rgba(104,84,54,0.22)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 38, 10 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1600; i++) {
        const d = (rng() - 0.5) * 44;
        const r = Math.max(0, Math.min(255, Math.round(156 + d)));
        const g = Math.max(0, Math.min(255, Math.round(132 + d)));
        const b = Math.max(0, Math.min(255, Math.round(93 + d)));
        ctx.fillStyle = `rgba(${r},${g},${b},0.35)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createPlankDeckMaterial(THREE, baseHex = "#846442", seed = 1352) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);
    ctx.fillStyle = "#332619";
    ctx.fillRect(0, 0, size, size);
    const clean = baseHex.replace("#", "");
    const num = parseInt(clean, 16);
    const planks = 12;
    const pitch = size / planks;
    for (let i = 0; i < planks; i++) {
        const y = Math.round(i * pitch);
        const shade = Math.round((rng() - 0.5) * 32);
        const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + shade));
        const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + shade));
        const b = Math.max(0, Math.min(255, (num & 255) + shade));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(0, y + 2, size, Math.round(pitch - 3));
        ctx.fillStyle = "rgba(255,238,200,0.12)";
        ctx.fillRect(0, y + 2, size, 2);
        // Subtle nail dots & split plank gap
        ctx.fillStyle = "rgba(32,22,14,0.45)";
        const seam = Math.round(40 + rng() * 176);
        ctx.fillRect(seam, y + 2, 2, Math.round(pitch - 3));
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1, 3);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0.04 });
}

function createCorrugatedTinMaterial(THREE, baseHex = "#868478", seed = 1353) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = "rgba(255,250,235,0.14)";
        ctx.fillRect(x, 0, 3, size);
        ctx.fillStyle = "rgba(36,28,20,0.22)";
        ctx.fillRect(x + 4, 0, 3, size);
    }
    // Rust patches typical of salt-air tin shacks
    for (let i = 0; i < 16; i++) {
        ctx.fillStyle = rng() > 0.4 ? "rgba(128,68,36,0.34)" : "rgba(88,52,28,0.26)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 10 + rng() * 24, 6 + rng() * 16, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.42 });
}

function createCamoNetMaterial(THREE, seed = 1354) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    const colors = ["#9A885E", "#7B7249", "#655E3F", "#AC986C"];
    for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x += 8) {
            if (rng() > 0.34) {
                ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
                ctx.fillRect(x, y, 7, 7);
            }
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.94,
        metalness: 0.02
    });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const timber = materials.createArmorMaterial("#8F6E42", { seed: 1358, seamCount: 2, rivetDensity: 0.0 });
    const hw = w * 0.45;
    const hd = d * 0.46;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, h, 0.085), timber);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.065, 0.065, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.065, 0.065);
    for (const hy of [0.30, h - 0.10]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, timber);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, timber);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const burntWood = materials.createArmorMaterial("#463526", { seed, seamCount: 2, rivetDensity: 0.0 });
    const tin = materials.createMetalMaterial("#5A4E44", { seed: seed + 1, roughness: 0.78, metalness: 0.35 });
    const stone = materials.createArmorMaterial("#6B5A44", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
    const rubber = new THREE.MeshStandardMaterial({ color: "#1F2022", roughness: 0.94, metalness: 0.04 });

    const chunks = [
        [0.36, 0.14, -2.02, 0.94, 0.24, 0.98, -0.18, tin],
        [-0.36, 0.10, -1.58, 0.68, 0.18, 0.72, 0.28, stone],
        [0.14, 0.09, -0.34, 0.98, 0.10, 0.42, 0.14, burntWood],
        [-0.18, 0.09, 0.96, 0.92, 0.10, 0.38, -0.22, burntWood],
        [0.06, 0.10, 2.24, 0.96, 0.12, 0.46, 0.10, burntWood]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    // Splintered diagonal planks & broken piling stubs leaving open water gaps
    for (const [x, y, z, rx, ry, rz] of [
        [-0.48, 0.18, 0.34, 0.25, 0.32, 0.18],
        [0.44, 0.16, 1.56, -0.20, -0.36, -0.15]
    ]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 7), burntWood);
        p.position.set(x, y, z);
        p.rotation.set(rx, ry, rz);
        g.add(p);
    }
    const lostTyre = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 7, 12), rubber);
    lostTyre.position.set(0.46, 0.06, 2.04);
    lostTyre.rotation.x = Math.PI * 0.5;
    g.add(lostTyre);
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 6, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandMat = createSandbankMaterial(THREE, 1351);
    const plankMat = createPlankDeckMaterial(THREE, "#8A6744", 1352);
    const tinMat = createCorrugatedTinMaterial(THREE, "#8A8578", 1353);
    const tinRust = createCorrugatedTinMaterial(THREE, "#8A6347", 1355);
    const camoMat = createCamoNetMaterial(THREE, 1354);
    const rockMat = materials.createArmorMaterial("#7E6E54", { seed: 1356, seamCount: 3, rivetDensity: 0.0 });
    const sandbagMat = materials.createArmorMaterial("#B29E78", { seed: 1357, seamCount: 1, rivetDensity: 0.0 });
    const timberMat = materials.createArmorMaterial("#6D4E32", { seed: 1359, seamCount: 3, rivetDensity: 0.06 });
    const tarPileMat = materials.createArmorMaterial("#3B2E22", { seed: 1360, seamCount: 2, rivetDensity: 0.04 });
    const ropeMat = materials.createArmorMaterial("#B89E6B", { seed: 1361, seamCount: 1, rivetDensity: 0.0 });
    const sackMat = materials.createArmorMaterial("#A58B61", { seed: 1362, seamCount: 2, rivetDensity: 0.0 });
    const ironMat = materials.createMetalMaterial("#3A3834", { seed: 1363, roughness: 0.62, metalness: 0.58 });
    const drumMat = materials.createMetalMaterial("#6A4B38", { seed: 1364, roughness: 0.62, metalness: 0.44 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: "#1E2022", roughness: 0.94, metalness: 0.04 });
    const teamCloth = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2A", { seed: 1365, seamCount: 1, rivetDensity: 0.05 });

    const lanternGlow = materials.createEmissiveMaterial("#FFB64C", 1.35);
    const shackWarm = materials.createEmissiveMaterial("#F5C978", 1.05);
    const emissiveMats = [lanternGlow, shackWarm];
    const baseEmissiveIntensities = [1.35, 1.05];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- LAND ROWS (Z in [-3.0, -1.0]): Stone & Sandbag Embankment + East Cargo Shack ---
    const bank = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.20, 1.82), sandMat);
    bank.position.set(0, 0.10, -1.96);
    body.add(bank);

    // Scattered coastal stones & low sandbag row at shore-water edge (no neat concrete curb)
    for (const [rx, rz, sx, sy, sz, ry] of [
        [-0.78, -1.24, 0.34, 0.18, 0.30, 0.25],
        [-0.72, -2.56, 0.36, 0.16, 0.28, -0.35],
        [0.74, -1.20, 0.32, 0.20, 0.28, 0.42],
        [0.76, -2.68, 0.30, 0.15, 0.28, 0.15]
    ]) {
        const rock = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), rockMat);
        rock.position.set(rx, sy * 0.5 + 0.04, rz);
        rock.rotation.y = ry;
        body.add(rock);
    }
    for (let i = 0; i < 6; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.18), sandbagMat);
        bag.position.set(-0.68 + i * 0.27, 0.23, -1.12 + (i % 2) * 0.04);
        bag.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.08;
        body.add(bag);
    }

    // Timber sleeper corduroy vehicle track on the WEST side of shore bank
    for (let i = 0; i < 9; i++) {
        const tz = -2.74 + i * 0.20;
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.14), timberMat);
        sleeper.position.set(-0.28 + (i % 2 === 0 ? 0.02 : -0.02), 0.22, tz);
        sleeper.rotation.y = (i % 3 - 1) * 0.03;
        body.add(sleeper);
    }

    // East-flank patched corrugated-tin & timber cargo shack (mirrored vs UNCC pier)
    const shX = 0.46;
    const shZ = -2.04;
    const shW = 0.78;
    const shD = 1.26;
    const shWalls = new THREE.Mesh(new THREE.BoxGeometry(shW, 0.56, shD), tinMat);
    shWalls.position.set(shX, 0.48, shZ);
    body.add(shWalls);

    // Mismatched rusted side patch panel
    const rustPatch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.52), tinRust);
    rustPatch.position.set(shX - shW * 0.5 - 0.01, 0.46, shZ - 0.24);
    body.add(rustPatch);

    // Plank door facing west onto sleeper track + warm window facing seaward
    const shDoor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.40, 0.34), timberMat);
    shDoor.position.set(shX - shW * 0.5 - 0.01, 0.40, shZ + 0.26);
    body.add(shDoor);
    const shWin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.05), shackWarm);
    shWin.position.set(shX, 0.54, shZ + shD * 0.5 + 0.01);
    body.add(shWin);

    // Mono-pitch slanted corrugated tin roof sloping east
    const roofGroup = new THREE.Group();
    roofGroup.position.set(shX, 0.80, shZ);
    roofGroup.rotation.z = -0.14;
    body.add(roofGroup);
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.18, 0.06, shD + 0.18), tinRust);
    roofGroup.add(roofSlab);

    // Targeted team-colour fascia strips along front & west eave edges (never whole roof)
    const fasciaW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, shD + 0.18), teamCloth);
    fasciaW.position.set(-(shW * 0.5 + 0.09), 0.02, 0);
    markTeam(fasciaW);
    roofGroup.add(fasciaW);
    const fasciaS = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.18, 0.09, 0.09), teamCloth);
    fasciaS.position.set(0, 0.02, shD * 0.5 + 0.09);
    markTeam(fasciaS);
    roofGroup.add(fasciaS);

    // Perforated desert camo net canopy overhanging the cargo shack corner
    const camoRoof = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.86), camoMat);
    camoRoof.position.set(shX - 0.18, 0.90, shZ + 0.40);
    camoRoof.rotation.x = -Math.PI * 0.5 + 0.08;
    camoRoof.rotation.z = 0.06;
    body.add(camoRoof);
    const netPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.72, 6), timberMat);
    netPole.position.set(shX - 0.58, 0.52, shZ + 0.78);
    body.add(netPole);

    // Shore gear: coiled rope, weathered crates, fuel drums on NW bank
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 7, 12), ropeMat);
    ropeCoil.rotation.x = Math.PI * 0.5;
    ropeCoil.position.set(-0.68, 0.24, -1.56);
    body.add(ropeCoil);
    for (const [dx, dz] of [[-0.70, -2.14], [-0.70, -2.38]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 10), drumMat);
        drum.position.set(dx, 0.32, dz);
        body.add(drum);
    }
    const shoreCrate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), timberMat);
    shoreCrate.position.set(-0.68, 0.29, -1.86);
    shoreCrate.rotation.y = 0.28;
    body.add(shoreCrate);

    // Short crooked pennant mast on shack corner
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.42, 6), timberMat);
    mastPole.position.set(shX + 0.32, 0.90, shZ - 0.46);
    mastPole.rotation.z = 0.06;
    body.add(mastPole);
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.13, 0.24), teamCloth);
    pennant.position.set(shX + 0.30, 1.02, shZ - 0.58);
    markTeam(pennant);
    body.add(pennant);

    // --- WATER ROWS (Z in [-1.0, +3.0]): Crooked Tarred Timber Piles & Uneven Plank Deck ---
    // CRITICAL: NO solid water plane — open water clearly shows between every bent!
    const rng = mulberry32(1377);
    const pileZs = [-0.68, -0.02, 0.66, 1.34, 2.00, 2.66];
    const deckY = 0.34;
    for (const pz of pileZs) {
        for (const sx of [-1, 1]) {
            const leanX = (rng() - 0.5) * 0.16;
            const leanZ = (rng() - 0.5) * 0.14;
            const px = sx * (0.58 + (rng() - 0.5) * 0.08);
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.082, 0.48, 7), tarPileMat);
            pile.position.set(px, 0.20, pz);
            pile.rotation.set(leanX, 0, leanZ);
            body.add(pile);

            // Tall timber mooring bollard extending above deck on alternate bents
            if (Math.abs(pz - 0.66) < 0.1 || Math.abs(pz - 2.00) < 0.1 || Math.abs(pz - (-0.02)) < 0.1) {
                const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.26, 7), timberMat);
                bollard.position.set(sx * 0.58, deckY + 0.14, pz);
                bollard.rotation.z = sx * -0.05;
                body.add(bollard);
                const ropeWrap = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 6, 10), ropeMat);
                ropeWrap.rotation.x = Math.PI * 0.5;
                ropeWrap.position.set(sx * 0.58, deckY + 0.12, pz);
                body.add(ropeWrap);
            }
        }
        // Horizontal cross-bearer ledger beam + diagonal timber sway brace under deck
        const bearer = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.075, 0.12), timberMat);
        bearer.position.set(0, deckY - 0.06, pz);
        body.add(bearer);

        const brace = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.045, 0.05), tarPileMat);
        brace.position.set(0, 0.16, pz);
        brace.rotation.z = rng() > 0.5 ? 0.20 : -0.20;
        body.add(brace);
    }

    // Uneven weathered timber plank driving deck
    const deckLen = 3.82;
    const deckMidZ = 0.86;
    const deckMain = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.07, deckLen), plankMat);
    deckMain.position.set(0, deckY, deckMidZ);
    body.add(deckMain);

    // Slight staggered outer plank bump-outs and longitudinal wheel runners
    for (const sx of [-0.30, 0.30]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, deckLen - 0.16), timberMat);
        runner.position.set(sx, deckY + 0.045, deckMidZ);
        body.add(runner);
    }
    for (const sx of [-1, 1]) {
        // Low rustic curb logs with gaps (no steel truss walls)
        for (const [cz, clen] of [[-0.42, 1.05], [0.88, 1.12], [2.14, 0.96]]) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, clen), tarPileMat);
            curb.position.set(sx * 0.60, deckY + 0.06, cz);
            body.add(curb);
        }
    }
    // Team-marked weathered wooden pier-head rubbing strip (targeted strip only)
    const tipBand = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.06, 0.14), teamCloth);
    tipBand.position.set(0, deckY + 0.05, 2.66);
    markTeam(tipBand);
    body.add(tipBand);

    // 8 old black rubber tyre fenders hung on ropes along both outer sides
    for (const sx of [-1, 1]) {
        for (const tz of [-0.18, 0.84, 1.66, 2.48]) {
            const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 12), rubberMat);
            tyre.position.set(sx * 0.70, deckY - 0.12, tz);
            tyre.rotation.y = Math.PI * 0.5;
            body.add(tyre);
            const hangRope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), ropeMat);
            hangRope.position.set(sx * 0.66, deckY - 0.01, tz);
            body.add(hangRope);
        }
    }

    // --- Rustic Hand-Winched Wooden Swing Derrick on West Seaward Side ---
    const derX = -0.26;
    const derZ = 2.02;
    const derBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.32), timberMat);
    derBase.position.set(derX, deckY + 0.07, derZ);
    body.add(derBase);

    // Braced vertical kingpost (apex ~1.06, strictly below headroom 1.2)
    const kingpost = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.065, 0.68, 7), timberMat);
    kingpost.position.set(derX, deckY + 0.42, derZ);
    body.add(kingpost);
    const mastCap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 7), ironMat);
    mastCap.position.set(derX, deckY + 0.76, derZ);
    body.add(mastCap);

    // Cast-iron hand winch drum & crank
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 8), ironMat);
    winchDrum.rotation.z = Math.PI * 0.5;
    winchDrum.position.set(derX + 0.12, deckY + 0.24, derZ - 0.08);
    body.add(winchDrum);

    const derrickPivot = new THREE.Group();
    derrickPivot.position.set(derX, deckY + 0.24, derZ);
    body.add(derrickPivot);

    // Rough wooden jib boom angled upward (tipY = 0.24 + sin(0.62)*0.68 ~= 0.64 -> world ~0.98 < 1.2!)
    const boomLen = 0.68;
    const boomPitch = -0.62;
    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, boomLen), timberMat);
    jib.position.set(0, Math.sin(-boomPitch) * boomLen * 0.5, Math.cos(-boomPitch) * boomLen * 0.5);
    jib.rotation.x = boomPitch;
    derrickPivot.add(jib);

    const tipY = Math.sin(-boomPitch) * boomLen;
    const tipZ = Math.cos(-boomPitch) * boomLen;

    // Hemp topping lift from kingpost cap to jib tip
    const stayDy = tipY - 0.52;
    const stayLen = Math.hypot(tipZ, stayDy);
    const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, stayLen, 5), ropeMat);
    stay.position.set(0, 0.52 + stayDy * 0.5, tipZ * 0.5);
    stay.rotation.x = Math.atan2(tipZ, stayDy);
    derrickPivot.add(stay);

    // Hoist rope + burlap cargo sack slung beneath boom tip
    const hoistGroup = new THREE.Group();
    hoistGroup.position.set(0, tipY, tipZ);
    derrickPivot.add(hoistGroup);
    const hoistRope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), ropeMat);
    hoistRope.position.set(0, -0.14, 0);
    hoistGroup.add(hoistRope);
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 7), sackMat);
    sack.scale.set(1.0, 0.85, 1.0);
    sack.position.set(0, -0.32, 0);
    hoistGroup.add(sack);

    // Warm hurricane oil lanterns on crooked seaward wood posts
    for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 6), tarPileMat);
        post.position.set(sx * 0.56, deckY + 0.16, 2.66);
        post.rotation.z = sx * -0.06;
        body.add(post);
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), lanternGlow);
        lantern.position.set(sx * 0.56, deckY + 0.34, 2.66);
        body.add(lantern);
    }

    // Isotropic scaffold, damage scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.12);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [shX + 0.02, 0.83, shZ - 0.36, 0.19, false],
        [0.02, deckY + 0.06, 0.42, 0.26, false],
        [0.04, deckY + 0.06, 1.56, 0.30, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1369);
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
                            derrickPivot.rotation.y = 0.28 + Math.sin(phase) * 0.12;
                            hoistGroup.position.y = tipY + Math.sin(phase) * 0.015;
                            lanternGlow.emissiveIntensity = 1.15 + Math.sin(phase) * 0.28;
                        } else if (mode === "active") {
                            derrickPivot.rotation.y = 0.28 + Math.sin(phase) * 0.56;
                            hoistGroup.position.y = tipY + Math.sin(phase * 2) * 0.035;
                            lanternGlow.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.95;
                        } else {
                            derrickPivot.rotation.y = 0.28;
                            hoistGroup.position.y = tipY;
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
