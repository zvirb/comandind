/**
 * Faction B 1950s NALF Training Camp (GB-W05, sprite id `b-1950-tent-camp`, 3x2 tiles).
 * Period look (1947-1956 desert guerrilla camp): irregular packed-earth desert
 * clearing (no concrete slab or hazard bollards), three low pitched canvas tents
 * angled organically on the west and north sides under draped perforated desert
 * camouflage netting with timber poles and guy ropes, open stone-ring cooking fire
 * in the center-south clearing with steel tripod pot, glowing embers, flickering
 * flames & rising woodsmoke wisps, wooden rope-course agility A-frame with hanging
 * climbing ropes, camp pennant & log hurdle along the east side, two classic
 * rifle-pyramid stacks of wood-stock carbines, entry supply crates, painted oil
 * drums, sandbag berms, and a warm desert lantern on a wooden stake.
 * Zero futuristic tech, steel bunkers, screens, or green crystals.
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

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

function createPackedEarthMaterial(THREE, seed = 950) {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#9C8662";
    ctx.fillRect(0, 0, size, size);

    // Subtle organic sand-drift patches
    for (let i = 0; i < 42; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const rx = 28 + rng() * 88;
        const ry = 18 + rng() * 54;
        const lighter = rng() > 0.45;
        ctx.fillStyle = lighter ? "rgba(182,158,116,0.16)" : "rgba(116,94,64,0.16)";
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }

    // Trodden dark dirt clearing around center-south campfire
    const grad = ctx.createRadialGradient(size * 0.48, size * 0.66, 12, size * 0.48, size * 0.66, size * 0.30);
    grad.addColorStop(0, "rgba(74,58,38,0.48)");
    grad.addColorStop(0.55, "rgba(104,84,56,0.22)");
    grad.addColorStop(1, "rgba(104,84,56,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine grit and desert pebbles
    for (let i = 0; i < 3600; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const d = (rng() - 0.5) * 44;
        ctx.fillStyle = `rgba(${clampByte(152 + d)},${clampByte(129 + d)},${clampByte(92 + d)},0.30)`;
        const s = 1 + rng() * 2.5;
        ctx.fillRect(x, y, s, s);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.96,
        metalness: 0.02
    });
}

function createCanvasClothMaterial(THREE, baseHex, seed = 960) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);
    const base = hexToRgb(baseHex);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Fine woven canvas cross-hatch
    for (let i = 0; i < size; i += 4) {
        ctx.fillStyle = i % 8 === 0 ? "rgba(255,248,230,0.06)" : "rgba(38,30,18,0.06)";
        ctx.fillRect(0, i, size, 1);
        ctx.fillRect(i, 0, 1, size);
    }

    // Stitched canvas panel seams
    ctx.fillStyle = "rgba(42,32,20,0.22)";
    for (const p of [64, 128, 192]) {
        ctx.fillRect(p, 0, 2, size);
    }

    // Subtle dust weathering blotches
    for (let i = 0; i < 420; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const d = (rng() - 0.5) * 32;
        ctx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d)},${clampByte(base.b + d)},0.18)`;
        ctx.fillRect(x, y, 2 + rng() * 10, 2 + rng() * 10);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createCamoNetMaterial(THREE, seed = 970) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.clearRect(0, 0, size, size);

    // Underlying rope mesh grid
    ctx.strokeStyle = "rgba(86,74,48,0.88)";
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

    // Dappled desert burlap garnish strips (leaving real gaps through the net)
    const palette = ["#8E7F52", "#6E6841", "#A89363", "#5A5536", "#7B6D47"];
    for (let i = 0; i < 210; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 12 + rng() * 26;
        const h = 7 + rng() * 14;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
    }

    // Punch ragged organic openings so tents read clearly beneath
    ctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 24; i++) {
        const x = 18 + rng() * (size - 36);
        const y = 18 + rng() * (size - 36);
        const r = 8 + rng() * 12;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.6 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.25,
        transparent: true,
        opacity: 0.94,
        roughness: 0.96,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createWoodCrateMaterial(THREE, baseHex = "#7A5D3B", seed = 975) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);
    const base = hexToRgb(baseHex);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Horizontal timber slats
    for (let y = 0; y < size; y += 26) {
        const d = (rng() - 0.5) * 20;
        ctx.fillStyle = `rgb(${clampByte(base.r + d)},${clampByte(base.g + d)},${clampByte(base.b + d)})`;
        ctx.fillRect(0, y, size, 24);
        ctx.fillStyle = "rgba(28,20,12,0.45)";
        ctx.fillRect(0, y + 24, size, 2);
    }

    // Perimeter frame battens & diagonal brace
    ctx.strokeStyle = "rgba(42,30,18,0.55)";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, size - 10, size - 10);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(size - 10, size - 10);
    ctx.stroke();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.88,
        metalness: 0.04
    });
}

function addRopeLine(THREE, parent, from, to, radius, mat) {
    const start = new THREE.Vector3(from[0], from[1], from[2]);
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const geom = new THREE.CylinderGeometry(radius, radius, len, 5);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
}

function createPitchedTent(THREE, {
    width,
    length,
    wallH,
    ridgeH,
    canvasMat,
    teamMat,
    markTeam,
    interiorMat,
    timberMat,
    ropeMat,
    bannerZ = 0,
    bannerW = 0.24
}) {
    const g = new THREE.Group();
    const hw = width * 0.5;
    const hl = length * 0.5;

    // Pentagon cross-section extruded along Z
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(hw, wallH);
    shape.lineTo(0, ridgeH);
    shape.lineTo(-hw, wallH);
    shape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
        depth: length,
        bevelEnabled: false
    });
    bodyGeo.translate(0, 0, -hl);
    const bodyMesh = new THREE.Mesh(bodyGeo, canvasMat);
    g.add(bodyMesh);

    // Slight roof overhang panels for crisp shadow eaves
    const slopeLen = Math.hypot(hw + 0.05, ridgeH - wallH + 0.02);
    const slopeAngle = Math.atan2(ridgeH - wallH, hw);
    for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.022, length + 0.08), canvasMat);
        const mx = side * (hw * 0.5 + 0.015);
        const my = (ridgeH + wallH) * 0.5 + 0.01;
        panel.position.set(mx, my, 0);
        panel.rotation.z = -side * slopeAngle;
        g.add(panel);

        // Team-coloured cloth stripe draped cleanly across each sloped roof face
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.96, 0.030, bannerW), teamMat);
        stripe.position.set(mx, my + 0.014, bannerZ);
        stripe.rotation.z = -side * slopeAngle;
        markTeam(stripe);
        g.add(stripe);
    }

    // Wooden ridge pole peeking slightly past gable ends
    const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, length + 0.22, 6), timberMat);
    ridgePole.rotation.x = Math.PI / 2;
    ridgePole.position.set(0, ridgeH - 0.01, 0);
    g.add(ridgePole);

    // Dark recessed open doorway triangle on front (+Z) gable
    const doorW = hw * 0.62;
    const doorH = ridgeH * 0.68;
    const doorShape = new THREE.Shape();
    doorShape.moveTo(-doorW, 0);
    doorShape.lineTo(doorW, 0);
    doorShape.lineTo(0, doorH);
    doorShape.closePath();
    const doorGeo = new THREE.ShapeGeometry(doorShape);
    const door = new THREE.Mesh(doorGeo, interiorMat);
    door.position.set(0, 0.01, hl + 0.008);
    g.add(door);

    // Front centre wooden tent pole inside the doorway
    const frontPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, ridgeH + 0.02, 6), timberMat);
    frontPole.position.set(0, ridgeH * 0.5, hl + 0.02);
    g.add(frontPole);

    // Guy ropes anchored to angled wooden stakes on both sides
    for (const side of [-1, 1]) {
        for (const gz of [-hl * 0.72, hl * 0.72]) {
            const eave = [side * (hw + 0.02), wallH, gz];
            const stakePos = [side * (hw + 0.22), 0.02, gz];
            addRopeLine(THREE, g, eave, stakePos, 0.008, ropeMat);
            const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.12, 5), timberMat);
            stake.position.set(stakePos[0], 0.04, stakePos[2]);
            stake.rotation.z = side * 0.35;
            g.add(stake);
        }
    }

    return g;
}

function createCamoNetPatch(THREE, { width, depth, sag, mat, seed = 100 }) {
    const segX = 8;
    const segZ = 8;
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const rng = mulberry32(seed);
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const nx = x / (width * 0.5);
        const nz = z / (depth * 0.5);
        // Gentle droop between corners with slight organic ripple
        const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
        const centerDip = -sag * (1 - edgeDist * edgeDist);
        const cornerDroop = (Math.abs(nx) * Math.abs(nz)) * -0.05;
        const ripple = (rng() - 0.5) * 0.03;
        pos.setY(i, centerDip + cornerDroop + ripple);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function createRifleStack(THREE, woodMat, steelMat) {
    const g = new THREE.Group();
    const leanR = 0.11;
    const topY = 0.43;

    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.3;
        const butt = new THREE.Vector3(Math.cos(ang) * leanR, 0.01, Math.sin(ang) * leanR);
        const lock = new THREE.Vector3(0, topY, 0);
        const dir = new THREE.Vector3().subVectors(lock, butt).normalize();

        const rifle = new THREE.Group();
        rifle.position.copy(butt);
        rifle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

        // Wooden buttstock & fore-end
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.31, 0.046), woodMat);
        stock.position.set(0, 0.155, 0);
        rifle.add(stock);

        // Dark steel receiver / barrel band
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.075, 0.040), steelMat);
        receiver.position.set(0, 0.31, 0);
        rifle.add(receiver);

        // Slender steel barrel poking past the interlocked apex
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.25, 6), steelMat);
        barrel.position.set(0, 0.44, 0);
        rifle.add(barrel);

        g.add(rifle);
    }

    // Small leather/iron tie knot at interlock point
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), woodMat);
    knot.position.set(0, topY, 0);
    g.add(knot);
    return g;
}

function createCampScaffoldGroup(THREE, timberMat, ropeMat, canvasMat, wTiles, hTiles) {
    const scaffold = new THREE.Group();
    const depth = hTiles * Z_DEPTH_SCALE;
    const ix = wTiles * 0.5 - 0.26;
    const iz = depth * 0.5 - 0.26;
    const poleH = 0.96;

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, poleH, 6), timberMat);
            pole.position.set(sx * ix, poleH * 0.5 + 0.04, sz * iz);
            scaffold.add(pole);
        }
    }
    // Perimeter timber guide rails & rope bracing
    for (const sz of [-1, 1]) {
        addRopeLine(THREE, scaffold, [-ix, 0.84, sz * iz], [ix, 0.84, sz * iz], 0.022, ropeMat);
        addRopeLine(THREE, scaffold, [-ix, 0.42, sz * iz], [ix, 0.42, sz * iz], 0.016, ropeMat);
    }
    for (const sx of [-1, 1]) {
        addRopeLine(THREE, scaffold, [sx * ix, 0.84, -iz], [sx * ix, 0.84, iz], 0.022, ropeMat);
        addRopeLine(THREE, scaffold, [sx * ix, 0.42, -iz], [sx * ix, 0.42, iz], 0.016, ropeMat);
    }
    // Ground tarp roll during camp setup
    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.96, 8), canvasMat);
    tarp.rotation.z = Math.PI / 2;
    tarp.position.set(-0.32, 0.14, -0.35);
    scaffold.add(tarp);

    return scaffold;
}

function createCampRubbleGroup(THREE, materials, seed = 995) {
    const rubble = new THREE.Group();
    const rng = mulberry32(seed);

    const ashMat = new THREE.MeshStandardMaterial({ color: "#1C1916", roughness: 1.0, metalness: 0.0 });
    const charTimber = materials.createArmorMaterial("#362A1F", { seed: seed + 1, seamCount: 2, rivetDensity: 0.02 });
    const tornCanvas = materials.createArmorMaterial("#635742", { seed: seed + 2, seamCount: 2, rivetDensity: 0.0 });
    const scorchStone = materials.createArmorMaterial("#48423A", { seed: seed + 3, seamCount: 1, rivetDensity: 0.0 });

    // Wide blackened burn scar across camp center
    const burn = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.18, 0.03, 14), ashMat);
    burn.position.set(-0.08, 0.075, -0.02);
    burn.scale.set(1.16, 1.0, 0.96);
    rubble.add(burn);

    // Collapsed scorched canvas heaps where the tents stood
    for (const [cx, cz, sx, sz] of [
        [-0.78, -0.44, 0.88, 0.72],
        [0.20, -0.78, 0.72, 0.64],
        [-0.92, 0.50, 0.58, 0.54]
    ]) {
        const heap = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.10, sz), tornCanvas);
        heap.position.set(cx, 0.10, cz);
        heap.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI, (rng() - 0.5) * 0.18);
        rubble.add(heap);
    }

    // Splintered charred timber poles (tent ridges & collapsed agility frame)
    for (let i = 0; i < 12; i++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 0.55 + rng() * 0.65, 6), charTimber);
        pole.position.set((rng() - 0.5) * 2.1, 0.13 + rng() * 0.12, (rng() - 0.5) * 1.9);
        pole.rotation.set(Math.PI * 0.42 + (rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.45);
        rubble.add(pole);
    }

    // Tumbled fire-ring stones
    for (let i = 0; i < 7; i++) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + rng() * 0.05, 0), scorchStone);
        stone.position.set((rng() - 0.5) * 1.0, 0.10, 0.25 + (rng() - 0.5) * 0.6);
        stone.scale.set(1.1, 0.65, 1.0);
        rubble.add(stone);
    }

    rubble.visible = false;
    return rubble;
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const earthMat = createPackedEarthMaterial(THREE, 950);
    const soilRimMat = new THREE.MeshStandardMaterial({ color: "#7B684A", roughness: 0.98, metalness: 0.0 });
    const canvasTan = createCanvasClothMaterial(THREE, "#B8A176", 951);
    const canvasKhaki = createCanvasClothMaterial(THREE, "#8D855C", 952);
    const canvasOchre = createCanvasClothMaterial(THREE, "#A88B5D", 953);
    const camoNetMat = createCamoNetMaterial(THREE, 954);
    const teamAccent = createCanvasClothMaterial(THREE, pal.accent || "#C92424", 955);
    const teamDrumBand = materials.createArmorMaterial(pal.accent || "#C92424", { seed: 956, seamCount: 1, rivetDensity: 0.1 });
    const sandbagMat = materials.createArmorMaterial("#A59270", { seed: 957, seamCount: 2, rivetDensity: 0.02, roughness: 0.94, metalness: 0.02 });
    const timberMat = materials.createArmorMaterial("#6B4E31", { seed: 958, seamCount: 2, rivetDensity: 0.04, roughness: 0.90, metalness: 0.04 });
    const walnutMat = materials.createArmorMaterial("#5C3A21", { seed: 959, seamCount: 1, rivetDensity: 0.0, roughness: 0.72, metalness: 0.06 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9C8356", roughness: 0.96, metalness: 0.02 });
    const darkInterior = new THREE.MeshStandardMaterial({ color: "#1C1814", roughness: 1.0, metalness: 0.0 });
    const stoneMat = materials.createArmorMaterial("#867865", { seed: 961, seamCount: 1, rivetDensity: 0.02, roughness: 0.94, metalness: 0.04 });
    const ashMat = new THREE.MeshStandardMaterial({ color: "#27221D", roughness: 1.0, metalness: 0.0 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282B30", { seed: 962, roughness: 0.58, metalness: 0.65 });
    const rustSteel = materials.createMetalMaterial("#6E4B38", { seed: 963, roughness: 0.70, metalness: 0.45 });
    const drumAmber = materials.createMetalMaterial("#A86E2A", { seed: 964, roughness: 0.52, metalness: 0.50 });
    const drumOlive = materials.createMetalMaterial("#5A6042", { seed: 965, roughness: 0.56, metalness: 0.45 });
    const crateMat = createWoodCrateMaterial(THREE, "#7C5E3A", 966);

    // Emissive camp light sources (cooking fire & desert lantern)
    const emberMat = materials.createEmissiveMaterial("#D94A12", 1.25);
    const flameOuterMat = materials.createEmissiveMaterial("#F26B1D", 1.65);
    const flameInnerMat = materials.createEmissiveMaterial("#FFD15C", 2.05);
    const lanternGlowMat = materials.createEmissiveMaterial("#FFB84D", 1.75);
    const emissiveMats = [emberMat, flameOuterMat, flameInnerMat, lanternGlowMat];
    const baseEmissiveIntensities = [1.25, 1.65, 2.05, 1.75];

    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#E0D9CC",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.28
    });

    const root = new THREE.Group();

    // --- Irregular Packed-Earth Desert Clearing (no concrete slab or curbs) ---
    const clearingShape = new THREE.Shape();
    const pts = [
        [-1.38, -0.78],
        [-1.16, -1.24],
        [-0.36, -1.32],
        [0.44, -1.28],
        [1.18, -1.06],
        [1.40, -0.44],
        [1.42, 0.36],
        [1.24, 1.06],
        [0.64, 1.28],
        [-0.22, 1.30],
        [-1.08, 1.18],
        [-1.38, 0.64],
        [-1.44, -0.06]
    ];
    clearingShape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
        clearingShape.lineTo(pts[i][0], -pts[i][1]);
    }
    clearingShape.closePath();

    const clearingGeo = new THREE.ExtrudeGeometry(clearingShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.035,
        bevelSegments: 2
    });
    clearingGeo.rotateX(-Math.PI / 2);
    // Normalize UVs across the irregular clearing so the dirt texture maps cleanly
    const uvAttr = clearingGeo.attributes.uv;
    const posAttr = clearingGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        uvAttr.setXY(i, (posAttr.getX(i) + 1.5) / 3.0, (posAttr.getZ(i) + 1.4) / 2.8);
    }
    const clearingMesh = new THREE.Mesh(clearingGeo, [earthMat, soilRimMat]);
    clearingMesh.position.y = 0.01;
    clearingMesh.receiveShadow = true;
    root.add(clearingMesh);

    const body = new THREE.Group();
    root.add(body);

    // Sparse natural desert boulders blending perimeter edges
    const rng = mulberry32(968);
    for (const [rx, rz, rs] of [
        [-1.28, -0.96, 0.11],
        [-1.22, 0.98, 0.09],
        [0.52, -1.20, 0.10],
        [1.26, -0.82, 0.11],
        [1.24, 0.78, 0.09]
    ]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), stoneMat);
        rock.position.set(rx, 0.07, rz);
        rock.scale.set(1.2 + rng() * 0.3, 0.55, 0.9 + rng() * 0.4);
        rock.rotation.y = rng() * Math.PI;
        body.add(rock);
    }

    // --- Three Angled Desert Canvas Tents (west & north asymmetric cluster) ---
    const tent1 = createPitchedTent(THREE, {
        width: 0.86,
        length: 1.02,
        wallH: 0.22,
        ridgeH: 0.74,
        canvasMat: canvasTan,
        teamMat: teamAccent,
        markTeam,
        interiorMat: darkInterior,
        timberMat,
        ropeMat,
        bannerZ: 0.24,
        bannerW: 0.28
    });
    tent1.position.set(-0.76, 0.06, -0.44);
    tent1.rotation.y = 0.46; // faces SE toward campfire
    body.add(tent1);

    const tent2 = createPitchedTent(THREE, {
        width: 0.74,
        length: 0.84,
        wallH: 0.18,
        ridgeH: 0.64,
        canvasMat: canvasKhaki,
        teamMat: teamAccent,
        markTeam,
        interiorMat: darkInterior,
        timberMat,
        ropeMat,
        bannerZ: 0.16,
        bannerW: 0.24
    });
    tent2.position.set(0.18, 0.06, -0.78);
    tent2.rotation.y = -0.34; // faces SSW toward campfire
    body.add(tent2);

    const tent3 = createPitchedTent(THREE, {
        width: 0.62,
        length: 0.72,
        wallH: 0.15,
        ridgeH: 0.54,
        canvasMat: canvasOchre,
        teamMat: teamAccent,
        markTeam,
        interiorMat: darkInterior,
        timberMat,
        ropeMat,
        bannerZ: 0.04,
        bannerW: 0.22
    });
    tent3.position.set(-0.92, 0.06, 0.50);
    tent3.rotation.y = 1.08; // faces ENE toward campfire
    body.add(tent3);

    // --- Draped Desert Camouflage Netting Over Rear Half of West & North Tents ---
    // Kept slightly back and clear of ridge height so front tent flaps & team banners read crisply
    // Net A over NW squad tent rear
    const netA = createCamoNetPatch(THREE, { width: 1.24, depth: 0.82, sag: 0.045, mat: camoNetMat, seed: 971 });
    netA.position.set(-0.78, 0.88, -0.62);
    netA.rotation.set(0.08, 0.36, -0.04);
    body.add(netA);
    const netAPoles = [
        [-1.30, -0.96, 0.82],
        [-0.24, -1.04, 0.84],
        [-1.34, -0.22, 0.76],
        [-0.22, -0.26, 0.78]
    ];
    for (const [px, pz, ph] of netAPoles) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, ph, 6), timberMat);
        pole.position.set(px, ph * 0.5 + 0.04, pz);
        pole.rotation.z = px < -0.7 ? 0.08 : -0.06;
        body.add(pole);
    }

    // Net B partially draping over rear of N tent
    const netB = createCamoNetPatch(THREE, { width: 1.00, depth: 0.64, sag: 0.035, mat: camoNetMat, seed: 972 });
    netB.position.set(0.18, 0.79, -0.92);
    netB.rotation.set(0.08, -0.26, 0.04);
    body.add(netB);
    for (const [px, pz, ph] of [
        [-0.28, -1.16, 0.76],
        [0.64, -1.12, 0.74],
        [0.62, -0.62, 0.72]
    ]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, ph, 6), timberMat);
        pole.position.set(px, ph * 0.5 + 0.04, pz);
        body.add(pole);
    }

    // --- Low Sandbag Berms Behind Outer West & North Perimeter ---
    function addSandbagArc(bags) {
        for (const [bx, by, bz, ry] of bags) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.09, 0.13), sandbagMat);
            bag.position.set(bx, by, bz);
            bag.rotation.y = ry;
            body.add(bag);
        }
    }
    addSandbagArc([
        [-1.30, 0.10, -0.46, 1.48],
        [-1.26, 0.10, -0.26, 1.62],
        [-1.28, 0.18, -0.36, 1.54],
        [-1.12, 0.10, -0.94, 0.72],
        [-0.94, 0.10, -1.06, 0.44],
        [-1.02, 0.18, -1.00, 0.58],
        [0.02, 0.10, -1.24, 0.04],
        [0.24, 0.10, -1.24, -0.06],
        [0.44, 0.10, -1.20, -0.22],
        [0.14, 0.18, -1.23, -0.02],
        [0.34, 0.18, -1.21, -0.14]
    ]);

    // --- Open Stone-Ring Cooking Fire (center-south clearing) ---
    const fireX = -0.04;
    const fireZ = 0.52;
    const fireGroup = new THREE.Group();
    fireGroup.position.set(fireX, 0.06, fireZ);
    body.add(fireGroup);

    // Scorched ash bed
    const ashDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.025, 12), ashMat);
    ashDisc.position.y = 0.012;
    fireGroup.add(ashDisc);

    // Ring of 11 varied desert stones
    const stoneCount = 11;
    for (let i = 0; i < stoneCount; i++) {
        const ang = (i / stoneCount) * Math.PI * 2;
        const rad = 0.25 + (i % 2) * 0.02;
        const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.064 + (i % 3) * 0.01, 0), stoneMat);
        s.position.set(Math.cos(ang) * rad, 0.045, Math.sin(ang) * rad);
        s.scale.set(1.15, 0.68, 0.92);
        s.rotation.y = ang + 0.5;
        fireGroup.add(s);
    }

    // Crossed charred firewood logs
    for (const rotY of [0.3, 1.35, 2.4]) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 6), walnutMat);
        log.position.set(0, 0.05, 0);
        log.rotation.z = Math.PI / 2 - 0.18;
        log.rotation.y = rotY;
        fireGroup.add(log);
    }

    // Glowing ember bed
    const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.035, 9), emberMat);
    embers.position.y = 0.035;
    fireGroup.add(embers);

    // Animated flickering flame tongues
    const flameGroup = new THREE.Group();
    flameGroup.position.set(0, 0.05, 0);
    fireGroup.add(flameGroup);

    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.25, 7), flameOuterMat);
    flameOuter.position.y = 0.12;
    flameGroup.add(flameOuter);

    const flameSide = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), flameOuterMat);
    flameSide.position.set(0.04, 0.09, -0.03);
    flameSide.rotation.z = -0.22;
    flameGroup.add(flameSide);

    const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), flameInnerMat);
    flameCore.position.set(-0.01, 0.08, 0.01);
    flameGroup.add(flameCore);

    // Steel tripod supporting hanging cooking pot
    const apex = [0, 0.72, 0];
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.52;
        const foot = [Math.cos(ang) * 0.36, 0.0, Math.sin(ang) * 0.36];
        addRopeLine(THREE, fireGroup, foot, apex, 0.016, darkSteel);
    }
    // Iron chain & blackened cooking pot
    addRopeLine(THREE, fireGroup, apex, [0, 0.44, 0], 0.009, darkSteel);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.15, 10), darkSteel);
    pot.position.set(0, 0.36, 0);
    fireGroup.add(pot);
    const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.022, 10), rustSteel);
    potRim.position.set(0, 0.435, 0);
    fireGroup.add(potRim);

    // Animated wisps of woodsmoke rising cleanly above the cooking pot
    const smokeWisps = [];
    for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), smokeMat);
        body.add(puff);
        smokeWisps.push(puff);
    }

    // Split-log camp bench beside the fire clearing
    const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.42, 7), timberMat);
    bench.rotation.z = Math.PI / 2;
    bench.rotation.y = 0.55;
    bench.position.set(-0.42, 0.11, 0.28);
    body.add(bench);

    // --- Wooden Rope-Course / Agility Frame & Log Hurdle (east side, slightly angled for 3/4 read) ---
    const frameX = 0.96;
    const frameZ1 = -0.44;
    const frameZ2 = 0.44;
    const barY = 0.88;
    const agilityGroup = new THREE.Group();
    agilityGroup.position.set(frameX, 0, 0);
    agilityGroup.rotation.y = -0.28;
    body.add(agilityGroup);

    for (const fz of [frameZ1, frameZ2]) {
        const top = [0, barY + 0.04, fz];
        const legW = 0.25;
        // Two slanted timber A-frame legs
        addRopeLine(THREE, agilityGroup, [-legW, 0.04, fz], top, 0.032, timberMat);
        addRopeLine(THREE, agilityGroup, [legW, 0.04, fz], top, 0.032, timberMat);
        // Horizontal mid-brace tie bar
        addRopeLine(THREE, agilityGroup, [-legW * 0.62, 0.40, fz], [legW * 0.62, 0.40, fz], 0.022, timberMat);
        // Iron apex lashing collar
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), darkSteel);
        bolt.position.set(0, barY, fz);
        agilityGroup.add(bolt);
    }
    // Main horizontal timber crossbar
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.18, 7), timberMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, barY, 0);
    agilityGroup.add(crossbar);

    // Three hanging knotted climbing ropes descending from the crossbar
    const ropePivots = [];
    for (const rz of [-0.24, 0.0, 0.24]) {
        const pivot = new THREE.Group();
        pivot.position.set(0, barY - 0.02, rz);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.64, 6), ropeMat);
        cord.position.set(0, -0.32, 0);
        pivot.add(cord);
        for (const ky of [-0.18, -0.38, -0.58]) {
            const knot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), ropeMat);
            knot.position.set(0, ky, 0);
            pivot.add(knot);
        }
        agilityGroup.add(pivot);
        ropePivots.push(pivot);
    }

    // Short wooden camp pennant mast on the north A-frame (team-coloured cloth flag)
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.42, 6), timberMat);
    mastPole.position.set(0, barY + 0.22, frameZ1);
    agilityGroup.add(mastPole);
    const pennantPivot = new THREE.Group();
    pennantPivot.position.set(0, barY + 0.34, frameZ1);
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0.09);
    flagShape.lineTo(0.32, 0.0);
    flagShape.lineTo(0, -0.09);
    flagShape.closePath();
    const flagGeo = new THREE.ShapeGeometry(flagShape);
    const pennant = new THREE.Mesh(flagGeo, teamAccent);
    markTeam(pennant);
    pennantPivot.add(pennant);
    agilityGroup.add(pennantPivot);

    // Low timber log hurdle (SE lane)
    const hurdleGroup = new THREE.Group();
    hurdleGroup.position.set(0.84, 0.06, 0.94);
    hurdleGroup.rotation.y = -0.24;
    const hurdleLog = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.68, 7), timberMat);
    hurdleLog.rotation.z = Math.PI / 2;
    hurdleLog.position.set(0, 0.24, 0);
    hurdleGroup.add(hurdleLog);
    for (const hx of [-0.26, 0.26]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.32, 6), timberMat);
        post.position.set(hx, 0.16, 0);
        hurdleGroup.add(post);
    }
    body.add(hurdleGroup);

    // Low crawl / balance log along north-east margin
    const balanceLog = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.62, 7), timberMat);
    balanceLog.rotation.z = Math.PI / 2;
    balanceLog.rotation.y = 0.22;
    balanceLog.position.set(0.76, 0.14, -0.96);
    body.add(balanceLog);
    for (const [bx, bz] of [[0.56, -0.91], [0.96, -1.00]]) {
        const chock = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.14), walnutMat);
        chock.position.set(bx, 0.09, bz);
        body.add(chock);
    }

    // --- Two Classic Rifle-Pyramid Stacks (wood-stock carbines) ---
    const stack1 = createRifleStack(THREE, walnutMat, darkSteel);
    stack1.position.set(-0.46, 0.06, 0.96);
    stack1.rotation.y = 0.4;
    body.add(stack1);

    const stack2 = createRifleStack(THREE, walnutMat, darkSteel);
    stack2.position.set(0.36, 0.06, 0.96);
    stack2.rotation.y = -0.7;
    body.add(stack2);

    // --- Supply Crates & Painted Oil Drums ---
    for (const [cx, cz, cw, ch, cd, ry] of [
        [-0.82, 1.04, 0.28, 0.20, 0.22, 0.22],
        [-0.68, 0.92, 0.18, 0.14, 0.16, -0.45],
        [0.64, -0.58, 0.26, 0.19, 0.20, 0.12],
        [0.62, -0.34, 0.18, 0.14, 0.18, -0.30]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), crateMat);
        crate.position.set(cx, 0.06 + ch * 0.5, cz);
        crate.rotation.y = ry;
        body.add(crate);
    }

    for (const [dx, dz, mat, teamBand] of [
        [0.50, 0.62, drumOlive, true],
        [0.44, 0.38, drumAmber, false],
        [-0.24, -0.22, rustSteel, false]
    ]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.27, 10), mat);
        drum.position.set(dx, 0.195, dz);
        body.add(drum);
        if (teamBand) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.065, 10), teamDrumBand);
            band.position.set(dx, 0.205, dz);
            markTeam(band);
            body.add(band);
        }
    }

    // --- Warm Desert Lantern on a Wooden Stake ---
    const lX = 0.28;
    const lZ = 0.26;
    const stakePost = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.025, 0.62, 6), timberMat);
    stakePost.position.set(lX, 0.36, lZ);
    stakePost.rotation.z = -0.04;
    body.add(stakePost);
    addRopeLine(THREE, body, [lX, 0.63, lZ], [lX - 0.13, 0.63, lZ + 0.03], 0.014, timberMat);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.05, 7), rustSteel);
    lanternCap.position.set(lX - 0.12, 0.58, lZ + 0.03);
    body.add(lanternCap);
    const lanternGlobe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.085, 7), lanternGlowMat);
    lanternGlobe.position.set(lX - 0.12, 0.52, lZ + 0.03);
    body.add(lanternGlobe);
    const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.026, 7), darkSteel);
    lanternBase.position.set(lX - 0.12, 0.47, lZ + 0.03);
    body.add(lanternBase);

    // --- Period Timber Scaffold, Damage Scorches, & Burnt Camp Rubble ---
    const scaffold = createCampScaffoldGroup(THREE, timberMat, ropeMat, canvasTan, widthTiles, heightTiles);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.76, 0.14, -0.18, 0.28, false],
        [0.18, 0.14, -0.36, 0.24, false],
        [0.86, 0.14, 0.08, 0.28, true],
        [-0.58, 0.14, 0.62, 0.26, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createCampRubbleGroup(THREE, materials, 995);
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
                        const isLive = mode === "active" || mode === "idle";

                        if (mode === "active") {
                            flameGroup.visible = true;
                            const fl = 1.05 + Math.sin(phase * 2) * 0.18;
                            flameGroup.scale.set(1.0 + Math.cos(phase * 2) * 0.1, fl, 1.0);
                            flameGroup.rotation.y = phase;
                            lanternGlowMat.emissiveIntensity = 1.85 + Math.sin(phase * 2) * 0.25;
                            pennantPivot.rotation.y = 0.25 + Math.sin(phase) * 0.32;
                            ropePivots.forEach((p, idx) => {
                                p.rotation.z = Math.sin(phase + idx * 1.4) * 0.12;
                            });
                        } else if (mode === "idle") {
                            flameGroup.visible = true;
                            const fl = 0.85 + Math.sin(phase) * 0.10;
                            flameGroup.scale.set(0.92, fl, 0.92);
                            flameGroup.rotation.y = phase * 0.5;
                            lanternGlowMat.emissiveIntensity = 1.65;
                            pennantPivot.rotation.y = 0.15 + Math.sin(phase) * 0.14;
                            ropePivots.forEach((p, idx) => {
                                p.rotation.z = Math.sin(phase + idx * 1.1) * 0.04;
                            });
                        } else if (mode === "critical") {
                            flameGroup.visible = true;
                            flameGroup.scale.set(0.5, 0.42, 0.5);
                            flameGroup.rotation.y = 0;
                            pennantPivot.rotation.y = 0.08;
                            ropePivots.forEach((p) => { p.rotation.z = 0; });
                        } else {
                            // unpowered: cold fire & lantern off
                            flameGroup.visible = false;
                            lanternGlowMat.emissiveIntensity = 0.0;
                            pennantPivot.rotation.y = 0.05;
                            ropePivots.forEach((p) => { p.rotation.z = 0; });
                        }

                        // Rising woodsmoke wisps
                        for (let i = 0; i < smokeWisps.length; i++) {
                            const wisp = smokeWisps[i];
                            if (!isLive) {
                                wisp.visible = false;
                                continue;
                            }
                            wisp.visible = true;
                            const p = (t + i / smokeWisps.length) % 1;
                            const riseH = mode === "active" ? 0.92 : 0.68;
                            const driftX = mode === "active" ? 0.34 : 0.20;
                            wisp.position.set(
                                fireX + p * driftX + Math.sin(p * Math.PI * 2 + i) * 0.04,
                                0.64 + p * riseH,
                                fireZ - p * 0.14
                            );
                            const sc = 0.55 + Math.sin(p * Math.PI) * (mode === "active" ? 0.95 : 0.62);
                            wisp.scale.set(sc * 1.15, sc * 0.72, sc);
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
