/**
 * Faction A 1950s UNCC Nissen Hut Camp (GA-W05, sprite id `a-1950-hut-camp`, 3x2 tiles).
 * Period look (1947-1956 garrison barracks compound): three half-round corrugated
 * steel Nissen/Quonset huts aligned side by side on a gravel-and-concrete compound
 * plate, flat riveted end walls, inset wooden doors (slightly opening with warm
 * muster glow in `active`), small glowing steel-framed windows, stovepipes with
 * animated smoke puffs, team-coloured arch stripes and gable trim, timber duckboard
 * walkways joining all three doors onto a front muster strip, a tall steel flagpole
 * on the right-back (NE) corner flying a pale-blue UN-style pennant that ripples
 * in `idle`/`active`, a sandbagged south guard barrier with an amber gate lamp
 * (dark in `unpowered`), and stacked stencilled ration crates.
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

function createCorrugatedSteelMaterial(THREE, baseHex, seed = 941) {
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

    // Corrugation ribs run horizontally along V (circumferential ribs across hut arch)
    const ribs = 20;
    const pitch = size / ribs;
    for (let y = 0; y < size; y++) {
        const wave = Math.sin((y / pitch) * Math.PI * 2);
        const lum = Math.round(wave * 34);
        actx.fillStyle = lum >= 0
            ? `rgba(255,255,255,${(lum / 255) * 0.56})`
            : `rgba(10,12,16,${(-lum / 255) * 0.72})`;
        actx.fillRect(0, y, size, 1);

        const bv = Math.max(0, Math.min(255, Math.round(128 + wave * 112)));
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(0, y, size, 1);
    }

    // Sheet overlap seams & rivets along arch panels
    for (let i = 1; i < 4; i++) {
        const sy = Math.round((size / 4) * i);
        actx.fillStyle = "rgba(18,20,24,0.45)";
        actx.fillRect(0, sy, size, 2);
        actx.fillStyle = "rgba(255,255,255,0.18)";
        actx.fillRect(0, sy + 2, size, 1);
    }
    for (let i = 1; i < 3; i++) {
        const sx = Math.round((size / 3) * i);
        actx.fillStyle = "rgba(18,20,24,0.34)";
        actx.fillRect(sx, 0, 2, size);
    }

    // Subtle olive-drab rain streaking and light rust/wear speckle
    for (let i = 0; i < 420; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 1 + rng() * 3;
        const h = 4 + rng() * 14;
        actx.fillStyle = rng() > 0.35 ? "rgba(28,32,26,0.10)" : "rgba(116,74,46,0.12)";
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
        bumpScale: 0.09,
        roughness: 0.56,
        metalness: 0.52,
        side: THREE.DoubleSide
    });
}

function createGravelMaterial(THREE, baseHex = "#78766D", seed = 942) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2600; i++) {
        const x = Math.floor(rng() * size);
        const y = Math.floor(rng() * size);
        const s = 1 + Math.floor(rng() * 3);
        const pick = rng();
        if (pick < 0.35) ctx.fillStyle = "rgba(42,40,36,0.28)";
        else if (pick < 0.72) ctx.fillStyle = "rgba(182,178,166,0.24)";
        else ctx.fillStyle = "rgba(122,110,92,0.26)";
        ctx.fillRect(x, y, s, s);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 1.5);

    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.96,
        metalness: 0.04
    });
}

function createDuckboardMaterial(THREE, seed = 943) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#33291E";
    ctx.fillRect(0, 0, size, size);

    const slats = 8;
    const pitch = size / slats;
    for (let i = 0; i < slats; i++) {
        const y = Math.round(i * pitch);
        const shade = Math.round((rng() - 0.5) * 18);
        ctx.fillStyle = `rgb(${128 + shade},${98 + shade},${64 + shade})`;
        ctx.fillRect(0, y + 2, size, Math.round(pitch - 3));
        ctx.fillStyle = "rgba(255,240,210,0.12)";
        ctx.fillRect(0, y + 2, size, 2);
        // Nail dots along left/right rails
        ctx.fillStyle = "#2A241E";
        ctx.fillRect(16, y + Math.round(pitch * 0.5), 3, 3);
        ctx.fillRect(size - 19, y + Math.round(pitch * 0.5), 3, 3);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.90,
        metalness: 0.06
    });
}

function createStencilledCrateMaterial(THREE, baseHex = "#8C764D", seed = 944) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Timber slats & subtle grain
    for (let y = 0; y < size; y += 22) {
        ctx.fillStyle = "rgba(32,24,14,0.28)";
        ctx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 200; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(255,240,210,0.08)" : "rgba(28,22,12,0.12)";
        ctx.fillRect(rng() * size, rng() * size, 8 + rng() * 14, 1);
    }

    // Perimeter framing battens
    ctx.strokeStyle = "#5D4B2F";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, size - 10, size - 10);

    // Diagonal bracing slat
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(size - 10, size - 10);
    ctx.lineWidth = 8;
    ctx.stroke();

    // Dark stencilled supply bars (period ammo/ration crate marking)
    ctx.fillStyle = "rgba(28,30,24,0.72)";
    ctx.fillRect(28, 34, 48, 7);
    ctx.fillRect(28, 46, 36, 5);
    ctx.fillRect(28, 86, 62, 6);

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.88,
        metalness: 0.05
    });
}

function createHutEndWallShape(THREE, radius, kneeHeight) {
    const shape = new THREE.Shape();
    shape.moveTo(-radius, 0);
    shape.lineTo(radius, 0);
    shape.lineTo(radius, kneeHeight);
    shape.absarc(0, kneeHeight, radius, 0, Math.PI, false);
    shape.lineTo(-radius, 0);
    return shape;
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#80827D", { seed: 940, seamCount: 3, rivetDensity: 0.14 });
    const concreteCurb = materials.createArmorMaterial("#5D5F5A", { seed: 945, seamCount: 2, rivetDensity: 0.12 });
    const corrSteel = createCorrugatedSteelMaterial(THREE, "#6F786C", 941);
    const endWallMat = materials.createArmorMaterial("#5B6359", { seed: 946, seamCount: 3, rivetDensity: 0.55 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 947, seamCount: 2, rivetDensity: 0.45 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 948, roughness: 0.56, metalness: 0.68 });
    const poleSteel = materials.createMetalMaterial("#9BA3AC", { seed: 949, roughness: 0.36, metalness: 0.78 });
    const woodDoor = materials.createArmorMaterial("#6B4E31", { seed: 950, seamCount: 2, rivetDensity: 0.08 });
    const duckMat = createDuckboardMaterial(THREE, 943);
    const duckMusterMat = createDuckboardMaterial(THREE, 951);
    if (duckMusterMat.map) duckMusterMat.map.repeat.set(4, 1);
    const gravelMat = createGravelMaterial(THREE, "#77746A", 942);
    const crateMat = createStencilledCrateMaterial(THREE, "#8B7449", 944);
    const crateOliveMat = createStencilledCrateMaterial(THREE, "#686D4E", 952);
    const sandbagMat = materials.createArmorMaterial("#A39270", { seed: 953, seamCount: 1, rivetDensity: 0.04 });
    const brickMat = materials.createArmorMaterial("#874C3C", { seed: 954, seamCount: 3, rivetDensity: 0.06 });
    const canvasRoof = materials.createArmorMaterial("#8F8564", { seed: 955, seamCount: 2, rivetDensity: 0.06 });
    const barrierStripe = materials.createArmorMaterial("#C84135", { seed: 956, seamCount: 1, rivetDensity: 0.05 });
    const barrierWhite = materials.createArmorMaterial("#E0DDD2", { seed: 957, seamCount: 1, rivetDensity: 0.05 });

    // Pale-blue UN-style pennant (NOT team-marked so it stays UN pale blue)
    const pennantMat = new THREE.MeshStandardMaterial({
        color: "#7AC2F8",
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#78756E",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.42
    });

    const windowGlow = materials.createEmissiveMaterial("#F5CE7A", 1.15);
    const musterGlow = materials.createEmissiveMaterial("#FFAF4A", 1.25);
    const gateLampGlow = materials.createEmissiveMaterial("#FFB84D", 1.55);
    const emissiveMats = [windowGlow, musterGlow, gateLampGlow];
    const baseEmissiveIntensities = [1.15, 1.25, 1.55];

    const root = new THREE.Group();

    // Exact 3x2 gravel-and-concrete compound plate
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#636661",
        curbColor: "#2B2D2A",
        seed: 940
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~2.828

    // Gravel yard infill covering the north/centre compound around the huts
    const gravelPad = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.03, 1.98), gravelMat);
    gravelPad.position.set(0, 0.11, -0.30);
    gravelPad.receiveShadow = true;
    body.add(gravelPad);

    // Poured concrete south apron border strip
    const southApron = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.03, 0.68), concreteCurb);
    southApron.position.set(0, 0.11, 0.96);
    southApron.receiveShadow = true;
    body.add(southApron);

    // --- Three Half-Round Corrugated Steel Nissen/Quonset Huts Side by Side ---
    const hutRadius = 0.355;
    const hutKnee = 0.12;
    const hutLen = 1.40;
    const hutCenterZ = -0.50;
    const hutXs = [-0.88, 0.0, 0.88];
    const hutFrontZ = hutCenterZ + hutLen * 0.5; // +0.20

    const endWallShape = createHutEndWallShape(THREE, hutRadius - 0.015, hutKnee);
    const endWallGeo = new THREE.ExtrudeGeometry(endWallShape, { depth: 0.045, bevelEnabled: false });

    // Top half cylinder arch (rotation.x = +PI/2 maps local -Z to +Y)
    const archGeo = new THREE.CylinderGeometry(hutRadius, hutRadius, hutLen, 20, 1, true, Math.PI / 2, Math.PI);
    const teamBandFrontGeo = new THREE.CylinderGeometry(hutRadius + 0.014, hutRadius + 0.014, 0.16, 20, 1, true, Math.PI / 2, Math.PI);
    const teamBandMidGeo = new THREE.CylinderGeometry(hutRadius + 0.014, hutRadius + 0.014, 0.14, 20, 1, true, Math.PI / 2, Math.PI);

    const doorPivots = [];
    const musterStrips = [];
    const smokePuffs = [];

    hutXs.forEach((hx, idx) => {
        const hutGroup = new THREE.Group();
        hutGroup.position.set(hx, 0.12, hutCenterZ);
        body.add(hutGroup);

        // Low concrete foundation plinth
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(hutRadius * 2 + 0.07, 0.07, hutLen + 0.06), concrete);
        plinth.position.set(0, 0.035, 0);
        hutGroup.add(plinth);

        const baseH = 0.07;

        // Vertical short corrugated knee walls supporting the arch
        for (const sx of [-1, 1]) {
            const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.05, hutKnee, hutLen), endWallMat);
            sideWall.position.set(sx * (hutRadius - 0.025), baseH + hutKnee * 0.5, 0);
            hutGroup.add(sideWall);
        }

        // Half-round corrugated steel barrel
        const barrel = new THREE.Mesh(archGeo, corrSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, baseH + hutKnee, 0);
        hutGroup.add(barrel);

        // Team-coloured painted arch bands (crisp front collar + mid-barrel stripe)
        const frontBand = new THREE.Mesh(teamBandFrontGeo, bunkerHi);
        frontBand.rotation.x = Math.PI / 2;
        frontBand.position.set(0, baseH + hutKnee, hutLen * 0.5 - 0.14);
        markTeam(frontBand);
        hutGroup.add(frontBand);

        const midBand = new THREE.Mesh(teamBandMidGeo, bunkerHi);
        midBand.rotation.x = Math.PI / 2;
        midBand.position.set(0, baseH + hutKnee, -0.22);
        markTeam(midBand);
        hutGroup.add(midBand);

        // Flat riveted steel end walls (slightly recessed inside overhanging arch lip)
        const frontWallBackZ = hutLen * 0.5 - 0.08;
        const frontWallOuterZ = frontWallBackZ + 0.045;
        const frontWall = new THREE.Mesh(endWallGeo, endWallMat);
        frontWall.position.set(0, baseH, frontWallBackZ);
        hutGroup.add(frontWall);

        const backWall = new THREE.Mesh(endWallGeo, endWallMat);
        backWall.position.set(0, baseH, -hutLen * 0.5 + 0.035);
        hutGroup.add(backWall);

        // Small riveted steel eyebrow awning above the wooden door
        const awning = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.035, 0.12), darkSteel);
        awning.position.set(0, baseH + 0.34, frontWallOuterZ + 0.045);
        hutGroup.add(awning);

        // Team-coloured gable nameplate placard above the awning
        const placard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.028), bunkerHi);
        placard.position.set(0, baseH + 0.41, frontWallOuterZ + 0.014);
        markTeam(placard);
        hutGroup.add(placard);

        // Dark doorway backing frame (sits cleanly outside the front end wall)
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.31, 0.012), darkSteel);
        doorFrame.position.set(0, baseH + 0.155, frontWallOuterZ + 0.006);
        hutGroup.add(doorFrame);

        // Warm amber interior doorway backing (revealed when door swings ajar in `active`)
        const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.28, 0.012), musterGlow);
        doorGlow.position.set(0, baseH + 0.14, frontWallOuterZ + 0.014);
        hutGroup.add(doorGlow);
        musterStrips.push(doorGlow);

        // Inset wooden door hinged on its left jamb (swings outward ajar in `active`)
        const doorPivot = new THREE.Group();
        doorPivot.position.set(-0.095, baseH, frontWallOuterZ + 0.026);
        hutGroup.add(doorPivot);

        const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.28, 0.022), woodDoor);
        doorLeaf.position.set(0.095, 0.14, 0);
        doorPivot.add(doorLeaf);
        doorPivots.push(doorPivot);

        // Small glowing steel-framed windows flanking each door
        for (const wx of [-0.205, 0.205]) {
            const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.016), darkSteel);
            winFrame.position.set(wx, baseH + 0.22, frontWallOuterZ + 0.008);
            hutGroup.add(winFrame);

            const pane = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.10, 0.012), windowGlow);
            pane.position.set(wx, baseH + 0.22, frontWallOuterZ + 0.015);
            hutGroup.add(pane);

            const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.104, 0.012), darkSteel);
            mullionV.position.set(wx, baseH + 0.22, frontWallOuterZ + 0.022);
            hutGroup.add(mullionV);

            const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.014, 0.012), darkSteel);
            mullionH.position.set(wx, baseH + 0.22, frontWallOuterZ + 0.022);
            hutGroup.add(mullionH);
        }

        // Brick chimney collar & steel stovepipe near rear slope of each hut
        const sx = 0.16;
        const sz = -0.52;
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), brickMat);
        collar.position.set(sx, baseH + hutKnee + 0.30, sz);
        hutGroup.add(collar);

        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.42, 8), darkSteel);
        pipe.position.set(sx, baseH + hutKnee + 0.54, sz);
        hutGroup.add(pipe);

        const rainCap = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.048, 8), darkSteel);
        rainCap.position.set(sx, baseH + hutKnee + 0.77, sz);
        hutGroup.add(rainCap);

        // Two subtle rising smoke puffs per hut stovepipe (world coordinates in `body`)
        const puffBaseX = hx + sx;
        const puffBaseY = 0.12 + baseH + hutKnee + 0.80;
        const puffBaseZ = hutCenterZ + sz;
        for (let p = 0; p < 2; p++) {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055 + p * 0.02, 7, 5), smokeMat);
            puff.position.set(puffBaseX, puffBaseY + p * 0.12, puffBaseZ);
            body.add(puff);
            smokePuffs.push({ mesh: puff, bx: puffBaseX, by: puffBaseY, bz: puffBaseZ, idx: p, off: idx * 0.33 });
        }

        // Timber duckboard walkway linking this hut door to the front muster strip
        const walkLen = 0.42;
        const walk = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, walkLen), duckMat);
        walk.position.set(hx, 0.135, hutFrontZ + walkLen * 0.5 - 0.03);
        body.add(walk);

        // Faint warm threshold muster glow strip right outside door (visible in `active`)
        const spill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.20), musterGlow);
        spill.position.set(hx, 0.138, hutFrontZ + 0.08);
        body.add(spill);
        musterStrips.push(spill);
    });

    // Front east-west timber duckboard muster strip across the south apron
    const musterStrip = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.035, 0.32), duckMusterMat);
    musterStrip.position.set(-0.04, 0.135, 0.70);
    body.add(musterStrip);

    // Subtle concrete kerb borders along the muster strip
    for (const cz of [0.53, 0.87]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.045, 0.04), concrete);
        curb.position.set(-0.04, 0.138, cz);
        body.add(curb);
    }

    // --- Stacked Stencilled Ration Crates (SW yard & west/east edges) ---
    const cratePlacements = [
        [-1.16, 0.21, 0.98, 0.24, 0.18, 0.20, 0.08, crateMat],
        [-0.90, 0.20, 1.02, 0.20, 0.16, 0.18, -0.10, crateOliveMat],
        [-1.08, 0.37, 0.98, 0.18, 0.14, 0.16, 0.18, crateOliveMat],
        [1.26, 0.20, 0.34, 0.18, 0.16, 0.20, 0.06, crateMat],
        [1.24, 0.34, 0.34, 0.15, 0.12, 0.16, -0.14, crateOliveMat]
    ];
    for (const [cx, cy, cz, w, h, d, ry, mat] of cratePlacements) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        crate.position.set(cx, cy, cz);
        crate.rotation.y = ry;
        body.add(crate);
    }

    // --- Sandbagged South Guard Barrier / Gatehouse & Amber Gate Lamp ---
    function addSandbagCourse(x0, z0, count, stepX, stepZ, yBase) {
        for (let i = 0; i < count; i++) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.12), sandbagMat);
            bag.position.set(x0 + i * stepX, yBase, z0 + i * stepZ);
            bag.scale.set(1.0, 0.92, 0.96);
            bag.rotation.y = (i % 2 === 0 ? 0.06 : -0.05);
            body.add(bag);
        }
    }

    // West sandbag wall of entrance + compact canvas-roofed sentry post
    addSandbagCourse(-0.70, 1.14, 3, 0.18, 0, 0.165);
    addSandbagCourse(-0.61, 1.14, 2, 0.18, 0, 0.25);

    const boothX = -0.52;
    const boothZ = 1.03;
    const boothWalls = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.22), canvasRoof);
    boothWalls.position.set(boothX, 0.27, boothZ);
    body.add(boothWalls);
    const boothTeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.045, 0.24), bunkerHi);
    boothTeam.position.set(boothX, 0.41, boothZ + 0.01);
    markTeam(boothTeam);
    body.add(boothTeam);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.28), darkSteel);
    boothRoof.position.set(boothX, 0.455, boothZ);
    boothRoof.rotation.x = 0.08;
    body.add(boothRoof);

    // East sandbag wall flanking the entrance gap
    addSandbagCourse(0.36, 1.14, 3, 0.18, 0, 0.165);
    addSandbagCourse(0.45, 1.14, 2, 0.18, 0, 0.25);

    // Striped red-and-white lift barrier arm across the south entrance opening
    const barrierPivot = new THREE.Group();
    barrierPivot.position.set(0.30, 0.30, 1.10);
    body.add(barrierPivot);
    const barrierPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.06), darkSteel);
    barrierPost.position.set(0.30, 0.24, 1.10);
    body.add(barrierPost);
    for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(
            new THREE.BoxGeometry(0.115, 0.042, 0.042),
            s % 2 === 0 ? barrierStripe : barrierWhite
        );
        seg.position.set(-0.07 - s * 0.115, 0, 0);
        barrierPivot.add(seg);
    }

    // Warm amber gate lamp mounted on steel post at the south guard entrance
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.56, 6), darkSteel);
    lampPost.position.set(-0.28, 0.40, 1.10);
    body.add(lampPost);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.025, 0.03), darkSteel);
    lampArm.position.set(-0.24, 0.67, 1.10);
    body.add(lampArm);
    const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), gateLampGlow);
    gateLamp.position.set(-0.20, 0.65, 1.10);
    body.add(gateLamp);

    // --- Tall Steel Flagpole on Right-Back (NE) Corner with Pale-Blue UN Pennant ---
    const flagX = 1.32;
    const flagZ = -0.96;
    const flagPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 0.10, 8), concrete);
    flagPlinth.position.set(flagX, 0.17, flagZ);
    body.add(flagPlinth);

    const poleH = 1.62;
    const flagpole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, poleH, 8), poleSteel);
    flagpole.position.set(flagX, 0.22 + poleH * 0.5, flagZ);
    body.add(flagpole);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), bunkerHi);
    finial.position.set(flagX, 0.22 + poleH + 0.02, flagZ);
    body.add(finial);

    // Three-segment rippling triangular/tapered pale-blue UN-style pennant flying westward (-X)
    const pennantPivots = [];
    let parentPivot = new THREE.Group();
    parentPivot.position.set(flagX - 0.02, 0.22 + poleH - 0.14, flagZ);
    body.add(parentPivot);
    const rootPennantPivot = parentPivot;
    const segLens = [0.22, 0.19, 0.16];
    const segHeights = [0.26, 0.19, 0.11];
    for (let s = 0; s < 3; s++) {
        const shape = new THREE.Shape();
        const hL = segHeights[s] * 0.5;
        const hR = (s < 2 ? segHeights[s + 1] : 0.015) * 0.5;
        shape.moveTo(0, -hL);
        shape.lineTo(-segLens[s], -hR);
        shape.lineTo(-segLens[s], hR);
        shape.lineTo(0, hL);
        shape.closePath();

        const segGeo = new THREE.ShapeGeometry(shape);
        const segMesh = new THREE.Mesh(segGeo, pennantMat);
        parentPivot.add(segMesh);
        pennantPivots.push(parentPivot);

        if (s < 2) {
            const nextPivot = new THREE.Group();
            nextPivot.position.set(-segLens[s], 0, 0);
            parentPivot.add(nextPivot);
            parentPivot = nextPivot;
        }
    }

    // Scaffold, damage scorches, rubble (3x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.35, 958);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.88, 0.635, -0.44, 0.18, false],
        [0.0, 0.635, -0.56, 0.20, false],
        [0.44, 0.15, 0.68, 0.22, false],
        [0.88, 0.635, -0.38, 0.22, true],
        [-0.88, 0.635, -0.18, 0.17, true],
        [-0.12, 0.15, 0.72, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 959);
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

                        // Stovepipe smoke animation
                        for (const p of smokePuffs) {
                            if (mode === "active") {
                                p.mesh.visible = true;
                                const cycle = (t + p.idx * 0.5 + p.off) % 1;
                                p.mesh.position.set(
                                    p.bx + cycle * 0.14,
                                    p.by + cycle * 0.26,
                                    p.bz - cycle * 0.05
                                );
                                const sc = 0.82 + cycle * 0.52;
                                p.mesh.scale.set(sc, sc * 0.78, sc);
                            } else if (mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = (t * 0.5 + p.idx * 0.5 + p.off) % 1;
                                p.mesh.position.set(
                                    p.bx + cycle * 0.07,
                                    p.by + cycle * 0.15,
                                    p.bz
                                );
                                const sc = 0.58 + cycle * 0.26;
                                p.mesh.scale.set(sc, sc * 0.76, sc);
                            } else {
                                p.mesh.visible = false;
                            }
                        }

                        // Pennant ripple / droop (flies westward along -X: +rotZ droops downward)
                        if (mode === "active") {
                            rootPennantPivot.rotation.z = -0.04;
                            pennantPivots[0].rotation.y = Math.sin(phase) * 0.18;
                            pennantPivots[1].rotation.y = Math.sin(phase - 0.9) * 0.28;
                            pennantPivots[2].rotation.y = Math.sin(phase - 1.8) * 0.36;
                        } else if (mode === "idle") {
                            rootPennantPivot.rotation.z = 0.04;
                            pennantPivots[0].rotation.y = Math.sin(phase) * 0.11;
                            pennantPivots[1].rotation.y = Math.sin(phase - 0.8) * 0.16;
                            pennantPivots[2].rotation.y = Math.sin(phase - 1.6) * 0.22;
                        } else {
                            // Unpowered / critical: pennant hangs still and visibly drooped
                            rootPennantPivot.rotation.z = 0.48;
                            pennantPivots[0].rotation.y = 0;
                            pennantPivots[1].rotation.y = 0;
                            pennantPivots[2].rotation.y = 0;
                        }

                        // Hut doors & muster glow + south barrier arm + gate lamp
                        if (mode === "active") {
                            doorPivots.forEach((dp, i) => {
                                dp.rotation.y = -0.58 - Math.sin(phase + i * 1.1) * 0.12;
                            });
                            musterStrips.forEach((m) => {
                                m.visible = true;
                            });
                            barrierPivot.rotation.z = -0.48;
                            musterGlow.emissiveIntensity = 1.45 + Math.sin(phase) * 0.25;
                            windowGlow.emissiveIntensity = 1.3;
                            gateLampGlow.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.35;
                        } else if (mode === "idle") {
                            doorPivots.forEach((dp) => {
                                dp.rotation.y = 0;
                            });
                            musterStrips.forEach((m) => {
                                m.visible = false;
                            });
                            barrierPivot.rotation.z = 0;
                            windowGlow.emissiveIntensity = 1.15;
                            gateLampGlow.emissiveIntensity = 1.55;
                        } else if (mode === "unpowered") {
                            doorPivots.forEach((dp) => {
                                dp.rotation.y = 0;
                            });
                            musterStrips.forEach((m) => {
                                m.visible = false;
                            });
                            barrierPivot.rotation.z = 0;
                            windowGlow.emissiveIntensity = 0.0;
                            musterGlow.emissiveIntensity = 0.0;
                            gateLampGlow.emissiveIntensity = 0.0;
                        } else {
                            // critical / damaged fallback
                            doorPivots.forEach((dp, i) => {
                                dp.rotation.y = mode === "critical" ? -0.18 * (i === 1 ? 1 : -0.4) : 0;
                            });
                            musterStrips.forEach((m) => {
                                m.visible = false;
                            });
                            barrierPivot.rotation.z = mode === "critical" ? 0.18 : 0;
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
