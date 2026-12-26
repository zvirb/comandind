/**
 * Faction B 1950s NALF Desert Workshop (GB-W06, sprite id `b-1950-desert-workshop`, 5x5 tiles).
 * Period look (1947-1956 back-country desert motor pool & custom raider garage):
 * packed-earth desert yard framed by low sandbags, stacked tyres, and painted oil drums
 * (no heavy concrete industrial apron). Dominated by a long, low curved-aluminium
 * hangar shed along the west/centre with wide open north & south drive-through ends
 * (3+ tiles wide), arched corrugated-aluminium ribs, chrome eave trim, team-coloured
 * ridge stripe and portal banners, and draped perforated desert camouflage netting.
 * The open east work bay holds a half-built dark-slate Wedge Raider Car up on wooden
 * trestles (with exposed rear frame and animated welding arc in `active`), stacked
 * spare wheels, welding cylinders, and a spare polished chrome car nose mounted on the
 * shed's exterior east wall like a workshop trophy. Inside the open south hangar mouth
 * sits an animated overhead chain-hoist and warm tungsten worklamps (off in `unpowered`).
 * Zero futuristic tech, screens, or green crystals.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createCorrugatedAluminiumMaterial(THREE, baseHex = "#ADB4BA", seed = 1001) {
    const size = 256;
    const rng = seededRng(seed);
    const albedo = document.createElement("canvas");
    albedo.width = size;
    albedo.height = size;
    const actx = albedo.getContext("2d");

    const bump = document.createElement("canvas");
    bump.width = size;
    bump.height = size;
    const bctx = bump.getContext("2d");

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Fine circumferential aluminium corrugations running along V
    const ribs = 24;
    const pitch = size / ribs;
    for (let y = 0; y < size; y++) {
        const wave = Math.sin((y / pitch) * Math.PI * 2);
        const lum = Math.round(wave * 30);
        actx.fillStyle = lum >= 0
            ? `rgba(255,255,255,${(lum / 255) * 0.52})`
            : `rgba(22,26,30,${(-lum / 255) * 0.52})`;
        actx.fillRect(0, y, size, 1);

        const bv = Math.max(0, Math.min(255, Math.round(128 + wave * 100)));
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(0, y, size, 1);
    }

    // Riveted sheet overlap seams
    for (let i = 1; i < 4; i++) {
        const sy = Math.round((size / 4) * i);
        actx.fillStyle = "rgba(28,32,36,0.40)";
        actx.fillRect(0, sy, size, 2);
        actx.fillStyle = "rgba(255,255,255,0.22)";
        actx.fillRect(0, sy + 2, size, 1);
    }
    for (let i = 1; i < 4; i++) {
        const sx = Math.round((size / 4) * i);
        actx.fillStyle = "rgba(28,32,36,0.28)";
        actx.fillRect(sx, 0, 2, size);
    }

    // Blown desert dust & grease streaking
    for (let i = 0; i < 520; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 2 + rng() * 6;
        const h = 4 + rng() * 14;
        actx.fillStyle = rng() > 0.32 ? "rgba(148,128,92,0.14)" : "rgba(56,48,38,0.12)";
        actx.fillRect(x, y, w, h);
    }

    const map = new THREE.CanvasTexture(albedo);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.08,
        roughness: 0.40,
        metalness: 0.68,
        side: THREE.DoubleSide
    });
}

function createDesertDirtMaterial(THREE, baseHex = "#958160", seed = 1002) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle grit & windblown ochre patches
    for (let i = 0; i < 2400; i++) {
        const x = Math.floor(rng() * size);
        const y = Math.floor(rng() * size);
        const s = 1 + Math.floor(rng() * 4);
        const pick = rng();
        if (pick < 0.36) ctx.fillStyle = "rgba(88,68,44,0.20)";
        else if (pick < 0.72) ctx.fillStyle = "rgba(196,174,132,0.18)";
        else ctx.fillStyle = "rgba(62,48,34,0.22)";
        ctx.fillRect(x, y, s, s);
    }

    // Oil drips / darker packed patches in yard center
    for (let i = 0; i < 12; i++) {
        ctx.fillStyle = "rgba(44,36,26,0.16)";
        ctx.beginPath();
        ctx.ellipse(
            rng() * size,
            rng() * size,
            10 + rng() * 24,
            6 + rng() * 14,
            rng() * Math.PI,
            0,
            Math.PI * 2
        );
        ctx.fill();
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);

    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.96,
        metalness: 0.03
    });
}

function createCamoNetMaterial(THREE, seed = 1003) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, size, size);

    // Base rope mesh grid
    ctx.strokeStyle = "rgba(74,64,44,0.72)";
    ctx.lineWidth = 3;
    const step = 16;
    for (let i = 0; i <= size; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
    }

    // Tied desert burlap scrim patches (leaving gaps so netting reads airy & authentic)
    const colors = ["#B29A6E", "#8D7A52", "#6F6A47", "#A28D64", "#7C6D49"];
    for (let i = 0; i < 165; i++) {
        const cx = rng() * size;
        const cy = rng() * size;
        const w = 14 + rng() * 24;
        const h = 8 + rng() * 14;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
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

function createWedgeCarBodyShape(THREE) {
    const shape = new THREE.Shape();
    // Side profile facing +Z (nose at +X, open tail at -X)
    shape.moveTo(-0.56, 0.04);
    shape.lineTo(0.68, 0.04);
    shape.lineTo(0.76, 0.14);
    shape.lineTo(0.46, 0.26);
    shape.lineTo(0.06, 0.36);
    shape.lineTo(-0.26, 0.36);
    shape.lineTo(-0.34, 0.22);
    shape.lineTo(-0.56, 0.22);
    shape.closePath();
    return shape;
}

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const corrAlum = createCorrugatedAluminiumMaterial(THREE, "#B2B9BF", 1001);
    const dirtMat = createDesertDirtMaterial(THREE, "#927E5D", 1002);
    const camNetMat = createCamoNetMaterial(THREE, 1003);
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 1004, roughness: 0.54, metalness: 0.68 });
    const slateCar = materials.createArmorMaterial("#4B515A", { seed: 1005, seamCount: 3, rivetDensity: 0.45 });
    const chrome = materials.createMetalMaterial("#D8DDE3", { seed: 1006, roughness: 0.18, metalness: 0.92 });
    const rustSteel = materials.createMetalMaterial("#744835", { seed: 1007, roughness: 0.72, metalness: 0.44 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1008, seamCount: 2, rivetDensity: 0.22 });
    const timber = materials.createArmorMaterial("#735536", { seed: 1009, seamCount: 2, rivetDensity: 0.08 });
    const sandbagMat = materials.createArmorMaterial("#AE9B76", { seed: 1010, seamCount: 1, rivetDensity: 0.04 });
    const rubber = materials.createArmorMaterial("#1C1D20", { seed: 1011, seamCount: 1, rivetDensity: 0.03 });
    const drumAmber = materials.createMetalMaterial("#AE722B", { seed: 1012, roughness: 0.48, metalness: 0.54 });
    const drumOlive = materials.createMetalMaterial("#596045", { seed: 1013, roughness: 0.56, metalness: 0.46 });
    const gasGreen = materials.createMetalMaterial("#3C6247", { seed: 1014, roughness: 0.44, metalness: 0.58 });
    const gasRed = materials.createMetalMaterial("#9E3028", { seed: 1015, roughness: 0.44, metalness: 0.58 });
    const crateMat = materials.createArmorMaterial("#8A724B", { seed: 1016, seamCount: 2, rivetDensity: 0.10 });
    const trackMat = new THREE.MeshStandardMaterial({ color: "#584934", roughness: 0.98, metalness: 0.0 });

    const workLampGlow = materials.createEmissiveMaterial("#FFB84D", 1.55);
    const weldCoreGlow = materials.createEmissiveMaterial("#7CE6FF", 2.8);
    const weldSparkGlow = materials.createEmissiveMaterial("#FFE88A", 2.2);
    const emissiveMats = [workLampGlow, weldCoreGlow, weldSparkGlow];
    const baseEmissiveIntensities = [1.55, 2.8, 2.2];

    const root = new THREE.Group();

    // Open sandy packed-earth desert yard plate (exact 5x5 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8A7656",
        curbColor: "#4D402E",
        seed: 1000
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~7.071

    // Packed-earth dirt layer covering the 5x5 yard (no concrete apron)
    const dirtPad = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.03, fullD - 0.22), dirtMat);
    dirtPad.position.set(0, 0.11, 0);
    dirtPad.receiveShadow = true;
    body.add(dirtPad);

    // Subtle packed tyre-track ruts running straight through the north-south drive-through bay
    const shedX = -0.78;
    const shedZ = -0.14;
    const shedLen = 4.62;
    const halfW = 1.52; // 3.04 tiles clear arched span (fits 3-tile-wide builders/vehicles)
    const kneeH = 0.44;
    const archH = 1.12;
    const archSy = archH / halfW;

    for (const rx of [-0.72, 0.72]) {
        const rut = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, fullD - 0.48), trackMat);
        rut.position.set(shedX + rx, 0.122, 0);
        body.add(rut);
    }

    // --- Long Low Curved-Aluminium Hangar Shed (open N & S drive-through ends) ---
    const shedGroup = new THREE.Group();
    shedGroup.position.set(shedX, 0.12, shedZ);
    body.add(shedGroup);

    // Low braced timber-and-steel knee walls along west & east flanks
    for (const sx of [-1, 1]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, kneeH, shedLen), darkSteel);
        sideWall.position.set(sx * (halfW - 0.04), kneeH * 0.5, 0);
        shedGroup.add(sideWall);

        // Timber framing posts spaced along the knee wall
        for (let z = -shedLen * 0.46; z <= shedLen * 0.47; z += shedLen * 0.23) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, kneeH + 0.06, 0.12), timber);
            post.position.set(sx * (halfW - 0.02), kneeH * 0.5, z);
            shedGroup.add(post);
        }

        // Bright chrome eave trim strip along full length of hangar side
        const eaveTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, shedLen + 0.10), chrome);
        eaveTrim.position.set(sx * (halfW + 0.03), kneeH + 0.01, 0);
        shedGroup.add(eaveTrim);
    }

    // Scaled arch group so elliptical ribs, vault shell, & team trim hug perfectly
    const archGroup = new THREE.Group();
    archGroup.position.set(0, kneeH, 0);
    archGroup.scale.set(1, archSy, 1);
    shedGroup.add(archGroup);

    const vaultGeo = new THREE.CylinderGeometry(halfW, halfW, shedLen, 28, 1, true, Math.PI / 2, Math.PI);
    const vaultMesh = new THREE.Mesh(vaultGeo, corrAlum);
    vaultMesh.rotation.x = Math.PI / 2;
    archGroup.add(vaultMesh);

    // External arched structural dark-steel ribs + chrome front/back portal hoops
    const ribZs = [-shedLen * 0.49, -shedLen * 0.26, 0.0, shedLen * 0.26, shedLen * 0.49];
    ribZs.forEach((rz, idx) => {
        const isEnd = idx === 0 || idx === ribZs.length - 1;
        const ribGeo = new THREE.TorusGeometry(halfW + 0.025, isEnd ? 0.055 : 0.04, 6, 28, Math.PI);
        const rib = new THREE.Mesh(ribGeo, isEnd ? chrome : darkSteel);
        rib.position.set(0, 0, rz);
        archGroup.add(rib);
    });

    // Team-coloured longitudinal ridge racing stripe along full top crown of hangar
    const ridgeGeo = new THREE.CylinderGeometry(
        halfW + 0.024,
        halfW + 0.024,
        shedLen + 0.04,
        10,
        1,
        true,
        Math.PI - 0.19,
        0.38
    );
    const ridgeStripe = new THREE.Mesh(ridgeGeo, teamAccent);
    ridgeStripe.rotation.x = Math.PI / 2;
    markTeam(ridgeStripe);
    archGroup.add(ridgeStripe);

    // Team-coloured curved portal end banners on south & north open ends
    const endBannerGeo = new THREE.CylinderGeometry(
        halfW + 0.032,
        halfW + 0.032,
        0.34,
        24,
        1,
        true,
        Math.PI * 0.64,
        Math.PI * 0.72
    );
    for (const bz of [-shedLen * 0.5 + 0.14, shedLen * 0.5 - 0.14]) {
        const banner = new THREE.Mesh(endBannerGeo, teamAccent);
        banner.rotation.x = Math.PI / 2;
        markTeam(banner);
        banner.position.set(0, 0, bz);
        archGroup.add(banner);
    }

    // Team-coloured side panel stripe along exterior east roof skirt (visible from work bay)
    const eastSkirtGeo = new THREE.CylinderGeometry(
        halfW + 0.024,
        halfW + 0.024,
        shedLen * 0.72,
        8,
        1,
        true,
        Math.PI * 0.54,
        0.24
    );
    const eastSkirt = new THREE.Mesh(eastSkirtGeo, teamAccent);
    eastSkirt.rotation.x = Math.PI / 2;
    markTeam(eastSkirt);
    archGroup.add(eastSkirt);

    // --- Overhead Gantry Beam & Animated Chain-Hoist inside Open South Hangar Mouth ---
    const gantryZ = shedLen * 0.5 - 0.22;
    const gantryY = 0.96;
    const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 0.14), darkSteel);
    gantryBeam.position.set(0, gantryY, gantryZ);
    shedGroup.add(gantryBeam);

    // Vertical dark-steel support stanchions tying gantry beam to shed floor edges
    for (const gx of [-1.24, 1.24]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, gantryY, 0.10), darkSteel);
        leg.position.set(gx, gantryY * 0.5, gantryZ);
        shedGroup.add(leg);
    }

    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(0, gantryY - 0.10, gantryZ);
    shedGroup.add(trolleyGroup);
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.24), rustSteel);
    trolleyGroup.add(trolley);

    const hoistPivot = new THREE.Group();
    trolleyGroup.add(hoistPivot);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 6), chrome);
    chain.position.set(0, -0.18, 0);
    hoistPivot.add(chain);
    const slungBlock = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.22, 0.32), drumAmber);
    slungBlock.position.set(0, -0.40, 0);
    hoistPivot.add(slungBlock);
    const slungTrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.16), chrome);
    slungTrim.position.set(0, -0.36, 0);
    hoistPivot.add(slungTrim);

    // Warm tungsten interior worklamps inside south & north hangar mouths
    const hangarLamps = [];
    for (const lz of [shedLen * 0.5 - 0.32, -shedLen * 0.5 + 0.42]) {
        for (const lx of [-0.66, 0.66]) {
            const shade = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.08, 8), darkSteel);
            shade.position.set(lx, 1.32, lz);
            shedGroup.add(shade);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), workLampGlow);
            bulb.position.set(lx, 1.25, lz);
            shedGroup.add(bulb);
            hangarLamps.push(bulb);
        }
    }

    // --- Spare Polished Chrome Car Nose Mounted on Exterior East Shed Wall (Workshop Trophy) ---
    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(halfW + 0.16, 0.80, 0.96);
    trophyGroup.rotation.y = Math.PI / 2 - 0.24;
    trophyGroup.scale.set(1.18, 1.18, 1.18);
    shedGroup.add(trophyGroup);

    const backingShield = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.07), teamAccent);
    markTeam(backingShield);
    trophyGroup.add(backingShield);

    const noseCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.18, 12), chrome);
    noseCowl.rotation.x = Math.PI / 2;
    noseCowl.scale.set(1.38, 0.64, 1.0);
    noseCowl.position.set(0, -0.01, 0.10);
    trophyGroup.add(noseCowl);

    for (const gx of [-0.14, 0, 0.14]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.06), darkSteel);
        bar.position.set(gx, -0.01, 0.19);
        trophyGroup.add(bar);
    }
    for (const hx of [-0.30, 0.30]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10), chrome);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(hx, 0.04, 0.12);
        trophyGroup.add(ring);
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), workLampGlow);
        lens.position.set(hx, 0.04, 0.15);
        trophyGroup.add(lens);
    }

    // --- Draped Desert Camouflage Netting (SW open mouth edge & NE shoulder) ---
    // SW draped camo awning angled beside the wide south drive-in portal
    const swNet = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.18), camNetMat);
    swNet.position.set(-1.58, 1.24, 2.38);
    swNet.rotation.x = -Math.PI / 2 + 0.30;
    swNet.rotation.z = -0.10;
    body.add(swNet);
    for (const [px, pz, ph] of [[-2.26, 2.86, 1.02], [-0.94, 2.88, 1.08]]) {
        const np = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, ph, 6), timber);
        np.position.set(px, 0.12 + ph * 0.5, pz);
        body.add(np);
    }

    // NE draped camo net canopy bridging over the north-east work apron
    const neNet = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 2.02), camNetMat);
    neNet.position.set(1.28, 1.38, -1.62);
    neNet.rotation.x = -Math.PI / 2 + 0.12;
    neNet.rotation.z = 0.22;
    body.add(neNet);
    for (const [px, pz, ph] of [[2.16, -2.54, 1.16], [2.16, -0.68, 1.08]]) {
        const np = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, ph, 6), timber);
        np.position.set(px, 0.12 + ph * 0.5, pz);
        body.add(np);
    }

    // --- Open East Work Bay: Half-Built Wedge Raider Car on Wooden Trestle Blocks ---
    const carGroup = new THREE.Group();
    carGroup.position.set(1.60, 0.12, 0.72);
    carGroup.rotation.y = Math.PI * 0.5 - 0.52; // angled to showcase wedge nose, fins, & open rear
    body.add(carGroup);

    // Four wooden trestle sawhorse blocks elevating the unfinished chassis
    for (const [tx, tz] of [[-0.44, -0.26], [-0.44, 0.26], [0.40, -0.26], [0.40, 0.26]]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), timber);
        block.position.set(tx, 0.12, tz);
        carGroup.add(block);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.20), timber);
        cap.position.set(tx, 0.25, tz);
        carGroup.add(cap);
    }

    // Open dark-steel chassis rails (visible at open rear)
    for (const rz of [-0.22, 0.22]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.07), darkSteel);
        rail.position.set(0.04, 0.29, rz);
        carGroup.add(rail);
    }

    // Dark-slate pointed Wedge Raider Car body shell
    const wedgeShape = createWedgeCarBodyShape(THREE);
    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.60, bevelEnabled: false });
    const wedgeMesh = new THREE.Mesh(wedgeGeo, slateCar);
    wedgeMesh.position.set(0, 0.26, -0.30);
    carGroup.add(wedgeMesh);

    // Bright polished chrome dorsal strip & side tailfin accent
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.12), chrome);
    hoodStripe.position.set(0.22, 0.56, 0);
    hoodStripe.rotation.z = -0.20;
    carGroup.add(hoodStripe);
    for (const fz of [-0.30, 0.30]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.04), chrome);
        fin.position.set(-0.22, 0.62, fz);
        carGroup.add(fin);
    }
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.68), chrome);
    frontBumper.position.set(0.76, 0.34, 0);
    carGroup.add(frontBumper);

    // Exposed rear engine block & exhaust header pipes (half-built look)
    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.30), rustSteel);
    engineBlock.position.set(-0.42, 0.42, 0);
    carGroup.add(engineBlock);
    for (const ez of [-0.14, 0.14]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 6), chrome);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(-0.56, 0.44, ez);
        carGroup.add(pipe);
    }

    // Team-coloured painted side racing door flash on Wedge Raider Car
    for (const sz of [-0.31, 0.31]) {
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.02), teamAccent);
        doorStripe.position.set(0.04, 0.44, sz);
        markTeam(doorStripe);
        carGroup.add(doorStripe);
    }

    // Animated welding arc glow & sparks over open rear engine frame (active only)
    const weldCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), weldCoreGlow);
    weldCore.position.set(-0.46, 0.54, 0.12);
    carGroup.add(weldCore);
    const weldSparks = [];
    for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), weldSparkGlow);
        sp.position.set(-0.46, 0.56, 0.12);
        carGroup.add(sp);
        weldSparks.push({
            mesh: sp,
            ang: (i / 6) * Math.PI * 2,
            spd: 0.14 + (i % 3) * 0.07
        });
    }

    // East yard worklamp gooseneck pole beside the half-built car
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 1.24, 6), darkSteel);
    lampPole.position.set(2.14, 0.74, 0.34);
    body.add(lampPole);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.04), darkSteel);
    lampArm.position.set(2.00, 1.35, 0.34);
    body.add(lampArm);
    const bayLamp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), workLampGlow);
    bayLamp.position.set(1.88, 1.30, 0.34);
    body.add(bayLamp);

    // Oxygen/acetylene welding cylinders beside car
    for (const [gx, gz, gmat] of [[1.04, 0.16, gasGreen], [1.04, 0.34, gasRed]]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.48, 8), gmat);
        cyl.position.set(gx, 0.36, gz);
        body.add(cyl);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), gmat);
        cap.position.set(gx, 0.60, gz);
        body.add(cap);
    }

    // --- Stacked Tyres, Low Sandbags, Painted Oil Drums & Tool Crate framing the Dirt Yard ---
    function addTyreStack(x, z, count) {
        for (let i = 0; i < count; i++) {
            const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.065, 7, 12), rubber);
            tyre.rotation.x = Math.PI / 2;
            tyre.position.set(x + (i % 2) * 0.02, 0.18 + i * 0.115, z);
            body.add(tyre);
        }
    }
    // Spare car wheels stacked beside the half-built Wedge Raider Car & west shed wall
    addTyreStack(1.98, 1.82, 3);
    addTyreStack(1.66, 2.02, 2);
    addTyreStack(2.08, -0.32, 2);
    addTyreStack(-2.14, 2.52, 2);

    function addSandbagWall(x0, z0, count, stepX, stepZ) {
        for (let i = 0; i < count; i++) {
            const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.20), sandbagMat);
            b1.position.set(x0 + i * stepX, 0.19, z0 + i * stepZ);
            b1.rotation.y = stepZ !== 0 ? Math.PI / 2 : (i % 2 === 0 ? 0.05 : -0.05);
            body.add(b1);
            if (i < count - 1) {
                const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.13, 0.19), sandbagMat);
                b2.position.set(x0 + (i + 0.5) * stepX, 0.32, z0 + (i + 0.5) * stepZ);
                b2.rotation.y = stepZ !== 0 ? Math.PI / 2 : -0.04;
                body.add(b2);
            }
        }
    }
    addSandbagWall(-2.16, 3.04, 4, 0.32, 0);
    addSandbagWall(1.06, 2.98, 4, 0.32, 0);
    addSandbagWall(2.14, -2.56, 3, 0, 0.34);

    // Painted oil drums (amber, rust-oxide, olive)
    for (const [dx, dz, dmat] of [
        [1.16, -2.02, drumAmber],
        [1.46, -2.06, rustSteel],
        [1.32, -1.72, drumOlive],
        [2.02, 2.54, drumAmber],
        [1.72, 2.60, drumOlive],
        [-2.08, -2.92, rustSteel],
        [-1.78, -2.98, drumAmber]
    ]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.38, 10), dmat);
        drum.position.set(dx, 0.31, dz);
        body.add(drum);
    }

    // Wooden workbench / tool crate beside east bay
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.38), crateMat);
    bench.position.set(1.56, 0.29, -0.78);
    body.add(bench);

    // Scaffold, flush-seated damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.85, 1020);
    root.add(scaffold);

    const archSurfaceY = (localX) => 0.12 + kneeH + archH * Math.sqrt(Math.max(0, 1 - (localX / halfW) ** 2));
    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [shedX - 0.08, archSurfaceY(-0.08) - 0.035, shedZ + 0.58, 0.36, false],
        [shedX + 0.16, archSurfaceY(0.16) - 0.035, shedZ - 1.18, 0.34, false],
        [1.54, 0.15, 0.68, 0.42, false],
        [shedX + 0.08, archSurfaceY(0.08) - 0.035, shedZ - 0.24, 0.42, true],
        [shedX - 0.18, archSurfaceY(-0.18) - 0.035, shedZ + 1.38, 0.34, true],
        [1.58, 0.16, 0.92, 0.50, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1021);
    rubble.scale.set(0.92, 0.88, Math.min(0.90, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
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
                            trolleyGroup.position.x = Math.sin(phase) * 0.54;
                            hoistPivot.position.y = Math.cos(phase) * 0.12;
                            workLampGlow.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.35;

                            // Electric blue-white welding arc pulsing + sparks bursting
                            weldCore.visible = f % 2 === 0;
                            weldCoreGlow.emissiveIntensity = f % 2 === 0 ? 3.2 : 1.4;
                            weldSparkGlow.emissiveIntensity = 2.4;
                            weldSparks.forEach((sp, idx) => {
                                sp.mesh.visible = true;
                                const burst = ((t * 2 + idx * 0.18) % 1);
                                sp.mesh.position.set(
                                    -0.46 + Math.cos(sp.ang) * sp.spd * burst,
                                    0.54 + Math.sin(burst * Math.PI) * 0.24,
                                    0.12 + Math.sin(sp.ang) * sp.spd * burst
                                );
                                const sc = Math.max(0.25, 1.0 - burst * 0.8);
                                sp.mesh.scale.set(sc, sc, sc);
                            });
                        } else if (mode === "idle") {
                            trolleyGroup.position.x = Math.sin(phase) * 0.10;
                            hoistPivot.position.y = 0.04;
                            workLampGlow.emissiveIntensity = 1.45;
                            weldCore.visible = false;
                            weldSparks.forEach((sp) => {
                                sp.mesh.visible = false;
                            });
                        } else if (mode === "unpowered") {
                            trolleyGroup.position.x = 0;
                            hoistPivot.position.y = 0.0;
                            workLampGlow.emissiveIntensity = 0.0;
                            weldCoreGlow.emissiveIntensity = 0.0;
                            weldSparkGlow.emissiveIntensity = 0.0;
                            weldCore.visible = false;
                            weldSparks.forEach((sp) => {
                                sp.mesh.visible = false;
                            });
                        } else {
                            // damaged / critical
                            trolleyGroup.position.x = mode === "critical" ? 0.22 : 0;
                            hoistPivot.position.y = mode === "critical" ? -0.10 : 0;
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
