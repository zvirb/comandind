/**
 * Faction B 1950s NALF Oasis Farm (GB-W19, sprite id `b-1950-oasis-farm`, 3x3 tiles).
 * Period look (1947-1956 Cyrenaican desert oasis agriculture): low irregular terraced
 * sandy oasis plate (no concrete slab or yellow bollards) with raised earthen bunds
 * dividing green irrigated crop plots watered by shallow sunlit turquoise-teal stone
 * and mud irrigation channels across the SW and SE quadrants. A wooden spoked water
 * wheel (noria) with terracotta scooping pots turns over a stone well basin on the
 * west-centre (slow turn in `idle`, brisk spin with splash glints in `active`, stopped
 * in `unpowered`). The NE corner holds a low flat-roofed sun-baked mud-brick storehouse
 * with protruding timber roof beams, arched dark doorway with oil lantern, woven canvas
 * sun awning on poles, team-coloured cloth banner and doorway trim, and stacked grain
 * sacks and reed baskets. Four sculpted curved date palms with arching frond fans and
 * hanging date bunches frame the basin and storehouse cleanly inside the 3x3 frame and
 * 1.4-tile headroom. Zero modern greenhouses, industrial silos, screens, or green crystals.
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

function createOasisSandMaterial(THREE, seed = 1101) {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#B49B6E";
    ctx.fillRect(0, 0, size, size);

    // Subtle warm sand drifts
    for (let i = 0; i < 48; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const rx = 28 + rng() * 88;
        const ry = 18 + rng() * 52;
        ctx.fillStyle = rng() > 0.48 ? "rgba(212,188,136,0.22)" : "rgba(136,108,68,0.18)";
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }

    // Damp darker earth blotches around center-west basin & irrigation zone
    const damp = ctx.createRadialGradient(size * 0.34, size * 0.48, 12, size * 0.34, size * 0.48, size * 0.34);
    damp.addColorStop(0, "rgba(78,60,36,0.44)");
    damp.addColorStop(0.55, "rgba(110,88,54,0.22)");
    damp.addColorStop(1, "rgba(110,88,54,0)");
    ctx.fillStyle = damp;
    ctx.fillRect(0, 0, size, size);

    // Fine desert grit & pebble speckle
    for (let i = 0; i < 3400; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const d = (rng() - 0.5) * 40;
        const r = Math.max(0, Math.min(255, Math.round(176 + d)));
        const g = Math.max(0, Math.min(255, Math.round(150 + d)));
        const b = Math.max(0, Math.min(255, Math.round(104 + d)));
        ctx.fillStyle = `rgba(${r},${g},${b},0.32)`;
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

function createMudBrickMaterial(THREE, baseHex = "#C4A67A", seed = 1102) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle hand-plastered sun-baked mud-brick courses showing through limewash
    for (let y = 0; y < size; y += 24) {
        const offset = (Math.floor(y / 24) % 2) * 28;
        ctx.fillStyle = "rgba(116,86,52,0.12)";
        ctx.fillRect(0, y, size, 2);
        for (let x = -28; x < size; x += 56) {
            ctx.fillRect(x + offset, y, 2, 24);
        }
    }

    // Eroded plaster patches & straw flecks
    for (let i = 0; i < 640; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.fillStyle = rng() > 0.4 ? "rgba(232,208,166,0.16)" : "rgba(102,74,44,0.16)";
        ctx.fillRect(x, y, 2 + rng() * 8, 1 + rng() * 5);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.94,
        metalness: 0.02
    });
}

function createCropBedMaterial(THREE, baseHex = "#4E7A36", seed = 1103) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#4A3A24"; // damp furrowed soil
    ctx.fillRect(0, 0, size, size);

    // Lush irrigated green crop rows
    for (let y = 10; y < size - 6; y += 20) {
        ctx.fillStyle = baseHex;
        ctx.fillRect(6, y, size - 12, 12);
        for (let i = 0; i < 24; i++) {
            const lx = 8 + rng() * (size - 16);
            const ly = y + rng() * 11;
            ctx.fillStyle = rng() > 0.4 ? "rgba(146,192,86,0.55)" : "rgba(38,68,24,0.52)";
            ctx.fillRect(lx, ly, 4 + rng() * 5, 3 + rng() * 4);
        }
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.92,
        metalness: 0.03
    });
}

function createPalmBarkMaterial(THREE, seed = 1104) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#6F5036";
    ctx.fillRect(0, 0, size, size);

    // Horizontal ring-scar bands characteristic of date palm trunks
    for (let y = 0; y < size; y += 12) {
        ctx.fillStyle = "#4E3522";
        ctx.fillRect(0, y, size, 4);
        ctx.fillStyle = "#8C6948";
        ctx.fillRect(0, y + 4, size, 3);
    }
    for (let i = 0; i < 220; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(42,26,14,0.22)" : "rgba(168,132,90,0.18)";
        ctx.fillRect(rng() * size, rng() * size, 4 + rng() * 8, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.95,
        metalness: 0.02
    });
}

function createDatePalm(THREE, {
    height = 1.32,
    leanX = 0.14,
    leanZ = 0.06,
    barkMat,
    frondMatA,
    frondMatB,
    dateMat,
    seed = 1
}) {
    const rng = mulberry32(seed);
    const palm = new THREE.Group();

    // Segmented curved tapered trunk
    const segs = 6;
    const segH = height / segs;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const rBot = 0.088 - t * 0.028;
        const rTop = 0.082 - t * 0.028;
        const nx = leanX * Math.pow(t, 1.35);
        const nz = leanZ * Math.pow(t, 1.35);
        const dx = nx - cx;
        const dz = nz - cz;

        const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.04, 7), barkMat);
        seg.position.set(cx + dx * 0.5, cy + segH * 0.5, cz + dz * 0.5);
        seg.rotation.z = -Math.atan2(dx, segH) * 0.9;
        seg.rotation.x = Math.atan2(dz, segH) * 0.9;
        palm.add(seg);

        cx = nx;
        cy += segH;
        cz = nz;
    }

    // Crown pivot for subtle breeze sway animation
    const crown = new THREE.Group();
    crown.position.set(cx, cy - 0.04, cz);
    palm.add(crown);

    // Golden-amber hanging date bunches tucked beneath fronds
    for (let d = 0; d < 3; d++) {
        const a = (d / 3) * Math.PI * 2 + rng() * 0.5;
        const bunch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), dateMat);
        bunch.scale.set(0.9, 1.35, 0.9);
        bunch.position.set(Math.cos(a) * 0.08, -0.06, Math.sin(a) * 0.08);
        crown.add(bunch);
    }

    // Tapered arching palm frond fan geometry
    const frondShape = new THREE.Shape();
    frondShape.moveTo(0, -0.025);
    frondShape.quadraticCurveTo(0.28, -0.095, 0.52, -0.01);
    frondShape.quadraticCurveTo(0.28, 0.095, 0, 0.025);
    frondShape.closePath();
    const frondGeo = new THREE.ShapeGeometry(frondShape, 5);
    frondGeo.rotateX(-Math.PI / 2);
    // Arch each frond smoothly downward along its length
    const pos = frondGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const fx = pos.getX(i);
        const norm = fx / 0.52;
        pos.setY(i, Math.sin(norm * Math.PI * 0.85) * 0.14 - norm * norm * 0.19);
    }
    frondGeo.computeVertexNormals();

    // Two lush tiers of radiating fronds (lower wide + upper crown)
    const tiers = [
        { count: 6, pitch: 0.22, y: 0.0, scale: 1.0, mat: frondMatA },
        { count: 4, pitch: -0.22, y: 0.05, scale: 0.82, mat: frondMatB }
    ];
    for (const tier of tiers) {
        for (let k = 0; k < tier.count; k++) {
            const ang = (k / tier.count) * Math.PI * 2 + (tier.y > 0 ? 0.45 : rng() * 0.2);
            const frond = new THREE.Mesh(frondGeo, tier.mat);
            frond.position.set(0, tier.y, 0);
            frond.rotation.y = ang;
            frond.rotation.z = -tier.pitch;
            frond.scale.set(tier.scale, tier.scale, tier.scale);
            crown.add(frond);
        }
    }

    return { group: palm, crown };
}

function createOasisScaffoldGroup(THREE, timberMat, ropeMat) {
    const g = new THREE.Group();
    const ix = 1.24;
    const iz = 1.56;
    const poleH = 1.38;

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, poleH, 6), timberMat);
            pole.position.set(sx * ix, poleH * 0.5 + 0.04, sz * iz);
            g.add(pole);
        }
    }
    for (const h of [0.56, 1.24]) {
        for (const sz of [-1, 1]) {
            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, ix * 2, 5), ropeMat);
            rail.rotation.z = Math.PI / 2;
            rail.position.set(0, h, sz * iz);
            g.add(rail);
        }
        for (const sx of [-1, 1]) {
            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, iz * 2, 5), ropeMat);
            rail.rotation.x = Math.PI / 2;
            rail.position.set(sx * ix, h, 0);
            g.add(rail);
        }
    }
    return g;
}

function createOasisRubbleGroup(THREE, materials, seed = 1120) {
    const rubble = new THREE.Group();
    const rng = mulberry32(seed);
    const mudA = materials.createArmorMaterial("#8A7254", { seed: seed + 1, seamCount: 2, rivetDensity: 0.04 });
    const mudB = materials.createArmorMaterial("#5D4C37", { seed: seed + 2, seamCount: 1, rivetDensity: 0.02 });
    const charWood = materials.createArmorMaterial("#35281D", { seed: seed + 3, seamCount: 1, rivetDensity: 0.02 });
    const scorchMat = new THREE.MeshStandardMaterial({ color: "#1A1714", roughness: 1.0, metalness: 0.0 });

    const stain = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.24, 0.03, 12), scorchMat);
    stain.position.set(0.0, 0.08, -0.04);
    stain.scale.set(1.06, 1.0, 1.18);
    rubble.add(stain);

    for (let i = 0; i < 16; i++) {
        const bw = 0.20 + rng() * 0.42;
        const bh = 0.09 + rng() * 0.22;
        const bd = 0.20 + rng() * 0.36;
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), i % 2 === 0 ? mudA : mudB);
        chunk.position.set((rng() - 0.5) * 2.1, 0.10 + bh * 0.35, (rng() - 0.5) * 2.4);
        chunk.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI, (rng() - 0.5) * 0.4);
        rubble.add(chunk);
    }

    // Broken timber roof beams & collapsed wheel rim
    for (let i = 0; i < 7; i++) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.72 + rng() * 0.55, 6), charWood);
        beam.position.set((rng() - 0.5) * 1.9, 0.16 + rng() * 0.08, (rng() - 0.5) * 2.1);
        beam.rotation.set(Math.PI * 0.44 + (rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.4);
        rubble.add(beam);
    }

    const brokenRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 6, 14, Math.PI * 1.4), charWood);
    brokenRim.position.set(-0.66, 0.18, -0.06);
    brokenRim.rotation.x = Math.PI / 2 - 0.22;
    brokenRim.rotation.z = 0.4;
    rubble.add(brokenRim);

    rubble.visible = false;
    return rubble;
}

export function buildBuilding(THREE, materials, { heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandMat = createOasisSandMaterial(THREE, 1101);
    const rimMat = new THREE.MeshStandardMaterial({ color: "#8E754E", roughness: 0.98, metalness: 0.0 });
    const bundMat = materials.createArmorMaterial("#9B8056", { seed: 1105, seamCount: 2, rivetDensity: 0.02 });
    const mudBrick = createMudBrickMaterial(THREE, "#C8A97C", 1102);
    const mudBrickDark = createMudBrickMaterial(THREE, "#A0825A", 1106);
    const stoneMat = materials.createArmorMaterial("#8C8272", { seed: 1107, seamCount: 2, rivetDensity: 0.04 });
    const timberMat = materials.createArmorMaterial("#6C4C2D", { seed: 1108, seamCount: 2, rivetDensity: 0.06 });
    const woodWheelMat = materials.createArmorMaterial("#7E5834", { seed: 1109, seamCount: 2, rivetDensity: 0.08 });
    const terracotta = materials.createArmorMaterial("#B9643F", { seed: 1110, seamCount: 1, rivetDensity: 0.04 });
    const canvasAwning = materials.createArmorMaterial("#C4B087", { seed: 1111, seamCount: 3, rivetDensity: 0.04 });
    const sackMat = materials.createArmorMaterial("#A99268", { seed: 1112, seamCount: 1, rivetDensity: 0.02 });
    const reedMat = materials.createArmorMaterial("#B59754", { seed: 1113, seamCount: 2, rivetDensity: 0.04 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#C92424", { seed: 1114, seamCount: 2, rivetDensity: 0.14 });
    const cropMatA = createCropBedMaterial(THREE, "#4D7E34", 1103);
    const cropMatB = createCropBedMaterial(THREE, "#648F3A", 1115);
    const gourdMat = new THREE.MeshStandardMaterial({ color: "#D49B38", roughness: 0.78, metalness: 0.04 });
    const darkDoor = new THREE.MeshStandardMaterial({ color: "#1C1610", roughness: 0.98, metalness: 0.0 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9C8356", roughness: 0.96, metalness: 0.02 });

    const barkMat = createPalmBarkMaterial(THREE, 1104);
    const frondMatA = new THREE.MeshStandardMaterial({ color: "#4D7A33", roughness: 0.84, metalness: 0.02, side: THREE.DoubleSide });
    const frondMatB = new THREE.MeshStandardMaterial({ color: "#61913E", roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide });
    const dateMat = new THREE.MeshStandardMaterial({ color: "#C68428", roughness: 0.76, metalness: 0.05 });

    const waterMat = new THREE.MeshStandardMaterial({
        color: "#2E98A8",
        roughness: 0.16,
        metalness: 0.25,
        emissive: "#165D68",
        emissiveIntensity: 0.22
    });
    const splashMat = materials.createEmissiveMaterial("#B6F0FA", 1.2);
    const lanternGlow = materials.createEmissiveMaterial("#FFC662", 1.85);
    const slitWindowGlow = materials.createEmissiveMaterial("#FFB84D", 1.4);
    const emissiveMats = [lanternGlow, splashMat, slitWindowGlow];
    const baseEmissiveIntensities = [1.85, 1.2, 1.4];

    const root = new THREE.Group();

    // --- Irregular Terraced Sandy Oasis Plate (no concrete slab or bollards) ---
    const shape = new THREE.Shape();
    const pts = [
        [-1.36, -1.58],
        [-0.92, -1.90],
        [0.10, -1.96],
        [1.06, -1.84],
        [1.40, -1.26],
        [1.42, -0.10],
        [1.38, 1.18],
        [1.08, 1.80],
        [0.16, 1.94],
        [-0.86, 1.88],
        [-1.36, 1.38],
        [-1.42, 0.26],
        [-1.40, -0.88]
    ];
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], -pts[i][1]);
    }
    shape.closePath();

    const plateGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.04,
        bevelSegments: 2
    });
    plateGeo.rotateX(-Math.PI / 2);
    const uvAttr = plateGeo.attributes.uv;
    const posAttr = plateGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        uvAttr.setXY(i, (posAttr.getX(i) + 1.5) / 3.0, (posAttr.getZ(i) + 2.05) / 4.1);
    }
    const basePlate = new THREE.Mesh(plateGeo, [sandMat, rimMat]);
    basePlate.position.y = 0.02;
    basePlate.receiveShadow = true;
    root.add(basePlate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Shallow Sunlit Blue-Teal Stone/Mud Irrigation Channels (SW & SE quadrants) ---
    function addDitch(x, z, w, d) {
        // Muddy stone ditch rim
        const curb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.06, d + 0.12), stoneMat);
        curb.position.set(x, 0.095, z);
        body.add(curb);
        // Sunlit turquoise-teal irrigation water
        const water = new THREE.Mesh(new THREE.BoxGeometry(w, 0.065, d), waterMat);
        water.position.set(x, 0.102, z);
        body.add(water);
    }
    // Stone-rimmed oasis well/spring basin under the water wheel
    addDitch(-0.78, -0.18, 0.74, 0.92);
    // Main E-W feeder irrigation channel
    addDitch(0.22, 0.18, 1.72, 0.24);
    // Central N-S channel dividing SW and SE crop plots
    addDitch(-0.14, 0.94, 0.22, 1.48);
    // Secondary SE terrace channel
    addDitch(0.92, 0.84, 0.18, 1.24);

    // Small timber plank footbridges crossing irrigation ditches
    for (const [bx, bz, rot] of [[-0.14, 0.62, 0], [0.42, 0.18, Math.PI / 2]]) {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.26), timberMat);
        bridge.position.set(bx, 0.145, bz);
        bridge.rotation.y = rot;
        body.add(bridge);
    }

    // --- Raised Earthen Bunds & Small Rectangular Green Irrigated Crop Plots ---
    function addCropPlot(x, z, w, d, mat, hasGourds = false) {
        const bund = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.09, d + 0.14), bundMat);
        bund.position.set(x, 0.11, z);
        body.add(bund);
        const bed = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, d), mat);
        bed.position.set(x, 0.115, z);
        body.add(bed);
        if (hasGourds) {
            for (const [gx, gz] of [[-0.14, -0.12], [0.12, 0.10], [-0.04, 0.16]]) {
                const gourd = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 5), gourdMat);
                gourd.scale.set(1.15, 0.78, 1.0);
                gourd.position.set(x + gx, 0.19, z + gz);
                body.add(gourd);
            }
        }
    }
    // SW quadrant plots
    addCropPlot(-0.78, 0.74, 0.76, 0.48, cropMatA, false);
    addCropPlot(-0.78, 1.38, 0.76, 0.48, cropMatB, true);
    // SE quadrant plots
    addCropPlot(0.40, 0.76, 0.64, 0.48, cropMatB, false);
    addCropPlot(0.40, 1.40, 0.64, 0.48, cropMatA, true);
    // NW small garden plot behind basin
    addCropPlot(-0.78, -1.16, 0.76, 0.56, cropMatB, false);

    // --- Wooden Spoked Water Wheel (Noria) over West-Centre Basin ---
    const wheelX = -0.78;
    const wheelZ = -0.18;
    // Stone-and-mud aqueduct pier supporting wheel axle
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.34), stoneMat);
    pier.position.set(wheelX - 0.34, 0.44, wheelZ - 0.12);
    body.add(pier);
    const axleBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.68, 7), timberMat);
    axleBeam.rotation.x = Math.PI / 2;
    axleBeam.position.set(wheelX - 0.04, 0.62, wheelZ - 0.10);
    body.add(axleBeam);

    // Receiving wooden chute carrying lifted water into the main E-W irrigation channel
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.18), timberMat);
    chute.position.set(wheelX + 0.30, 0.32, wheelZ + 0.24);
    chute.rotation.z = -0.20;
    body.add(chute);
    const chuteWater = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.04, 0.12), waterMat);
    chuteWater.position.set(wheelX + 0.30, 0.36, wheelZ + 0.24);
    chuteWater.rotation.z = -0.20;
    body.add(chuteWater);

    // Rotating wheel pivot (spokes face camera +Z so the circular noria silhouette pops!)
    const wheelTiltPivot = new THREE.Group();
    wheelTiltPivot.position.set(wheelX, 0.62, wheelZ + 0.08);
    body.add(wheelTiltPivot);

    const wheelPivot = new THREE.Group();
    wheelTiltPivot.add(wheelPivot);

    const rimRadius = 0.50;
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.042, 7, 18), woodWheelMat);
    wheelPivot.add(outerRim);
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius - 0.14, 0.025, 6, 16), timberMat);
    wheelPivot.add(innerRim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 8), timberMat);
    hub.rotation.x = Math.PI / 2;
    wheelPivot.add(hub);

    // 8 radial wooden spokes + terracotta scooping pots lashed around the outer rim
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(rimRadius * 1.98, 0.036, 0.04), timberMat);
        spoke.rotation.z = a;
        wheelPivot.add(spoke);

        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.10, 7), terracotta);
        pot.position.set(Math.cos(a) * (rimRadius + 0.045), Math.sin(a) * (rimRadius + 0.045), 0);
        pot.rotation.z = a - Math.PI / 2;
        wheelPivot.add(pot);
    }

    // Animated water splash glint droplets sparkling off rising side (active only)
    const splashDrops = [];
    for (let i = 0; i < 4; i++) {
        const drop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), splashMat);
        drop.visible = false;
        body.add(drop);
        splashDrops.push(drop);
    }

    // --- Low Flat-Roofed Mud-Brick Storehouse (NE corner) ---
    const houseX = 0.62;
    const houseZ = -0.96;
    const houseW = 1.24;
    const houseH = 0.72;
    const houseD = 1.08;

    const walls = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, houseD), mudBrick);
    walls.position.set(houseX, 0.11 + houseH * 0.5, houseZ);
    body.add(walls);

    // Low mud-brick roof parapet coping
    const roofRim = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.06, 0.09, houseD + 0.06), mudBrickDark);
    roofRim.position.set(houseX, 0.11 + houseH + 0.02, houseZ);
    body.add(roofRim);

    // Recessed flat mud roof terrace
    const roofTop = new THREE.Mesh(new THREE.BoxGeometry(houseW - 0.12, 0.06, houseD - 0.12), bundMat);
    roofTop.position.set(houseX, 0.11 + houseH + 0.045, houseZ);
    body.add(roofTop);

    // Protruding rough timber roof beams (vigues) poking past south & north facades
    for (let bx = -0.46; bx <= 0.48; bx += 0.23) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, houseD + 0.28, 6), timberMat);
        beam.rotation.x = Math.PI / 2;
        beam.position.set(houseX + bx, 0.11 + houseH - 0.04, houseZ);
        body.add(beam);
    }

    // Team-coloured cloth banner draped on front mud-brick parapet & side stripe
    const frontBanner = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.04), teamAccent);
    frontBanner.position.set(houseX - 0.18, 0.72, houseZ + houseD * 0.5 + 0.035);
    markTeam(frontBanner);
    body.add(frontBanner);

    const roofBanner = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.34), teamAccent);
    roofBanner.position.set(houseX - 0.12, 0.905, houseZ - 0.16);
    markTeam(roofBanner);
    body.add(roofBanner);

    // Arched dark doorway facing south toward irrigated plots
    const doorBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.05), darkDoor);
    doorBox.position.set(houseX - 0.14, 0.30, houseZ + houseD * 0.5 + 0.015);
    body.add(doorBox);
    const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10, 1, false, 0, Math.PI), darkDoor);
    doorArch.rotation.x = Math.PI / 2;
    doorArch.rotation.y = Math.PI / 2;
    doorArch.position.set(houseX - 0.14, 0.49, houseZ + houseD * 0.5 + 0.015);
    body.add(doorArch);

    // Warm shuttered lattice window emitting cosy lantern light at dusk/night
    const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), timberMat);
    ventFrame.position.set(houseX + 0.32, 0.56, houseZ + houseD * 0.5 + 0.015);
    body.add(ventFrame);
    const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.06), slitWindowGlow);
    ventGlow.position.set(houseX + 0.32, 0.56, houseZ + houseD * 0.5 + 0.018);
    body.add(ventGlow);
    // Warm side lattice slit on west storehouse wall facing the water wheel
    const westSlit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.16), slitWindowGlow);
    westSlit.position.set(houseX - houseW * 0.5 - 0.01, 0.54, houseZ + 0.10);
    body.add(westSlit);

    // Warm oil lantern hung beside the arched doorway (dark in `unpowered`)
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lanternGlow);
    lantern.position.set(houseX + 0.06, 0.50, houseZ + houseD * 0.5 + 0.09);
    body.add(lantern);

    // Woven canvas sun awning angled out from south wall on timber poles (seated on dry terrace)
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.032, 0.42), canvasAwning);
    awning.position.set(houseX - 0.04, 0.62, houseZ + houseD * 0.5 + 0.20);
    awning.rotation.x = 0.22;
    body.add(awning);
    for (const px of [houseX - 0.54, houseX + 0.46]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.48, 6), timberMat);
        pole.position.set(px, 0.34, houseZ + houseD * 0.5 + 0.36);
        body.add(pole);
    }

    // Stacked burlap grain sacks & reed baskets brimming with golden dates outside doorway
    for (const [sx, sy, sz, ry] of [
        [houseX + 0.28, 0.19, houseZ + houseD * 0.5 + 0.20, 0.25],
        [houseX + 0.44, 0.18, houseZ + houseD * 0.5 + 0.26, -0.32],
        [houseX + 0.34, 0.30, houseZ + houseD * 0.5 + 0.22, 0.55]
    ]) {
        const sack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.14), sackMat);
        sack.position.set(sx, sy, sz);
        sack.rotation.y = ry;
        body.add(sack);
    }
    for (const [rx, rz] of [[houseX - 0.46, houseZ + houseD * 0.5 + 0.22], [houseX - 0.34, houseZ + houseD * 0.5 + 0.34]]) {
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.12, 9), reedMat);
        basket.position.set(rx, 0.17, rz);
        body.add(basket);
        const dates = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 5), dateMat);
        dates.scale.set(1.0, 0.48, 1.0);
        dates.position.set(rx, 0.22, rz);
        body.add(dates);
    }

    // --- Four Sculpted Date Palm Trees (cleanly inside 3x3 & headroom 1.4!) ---
    const palmConfigs = [
        { x: -1.16, z: -0.82, height: 1.38, leanX: 0.12, leanZ: 0.08, seed: 11 },
        { x: 1.12, z: -1.48, height: 1.24, leanX: -0.10, leanZ: 0.10, seed: 22 },
        { x: 1.14, z: 0.16, height: 1.30, leanX: -0.12, leanZ: -0.06, seed: 33 },
        { x: -1.18, z: 1.28, height: 1.02, leanX: 0.10, leanZ: -0.08, seed: 44 }
    ];
    const palmCrowns = [];
    for (const cfg of palmConfigs) {
        const { group, crown } = createDatePalm(THREE, {
            height: cfg.height,
            leanX: cfg.leanX,
            leanZ: cfg.leanZ,
            barkMat,
            frondMatA,
            frondMatB,
            dateMat,
            seed: cfg.seed
        });
        group.position.set(cfg.x, 0.09, cfg.z);
        body.add(group);
        palmCrowns.push(crown);
    }

    // --- Scaffold, flush-seated damage scorches, rubble (3x3 footprint) ---
    const scaffold = createOasisScaffoldGroup(THREE, timberMat, ropeMat);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [houseX - 0.24, 0.89, houseZ + 0.16, 0.24, false],
        [-0.78, 0.16, 0.74, 0.22, false],
        [houseX + 0.26, 0.89, houseZ - 0.20, 0.28, true],
        [0.40, 0.16, 1.38, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createOasisRubbleGroup(THREE, materials, 1120);
    rubble.scale.set(0.94, 0.90, Math.min(0.92, (fullD - 0.1) / fullD));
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

                        // Frond gentle desert breeze sway
                        palmCrowns.forEach((crown, i) => {
                            if (mode === "active") {
                                crown.rotation.z = Math.sin(phase + i * 1.3) * 0.06;
                                crown.rotation.x = Math.cos(phase + i * 0.9) * 0.04;
                            } else if (mode === "idle") {
                                crown.rotation.z = Math.sin(phase + i * 1.3) * 0.03;
                                crown.rotation.x = 0;
                            } else {
                                crown.rotation.z = 0;
                                crown.rotation.x = 0;
                            }
                        });

                        // Noria wooden water wheel rotation & splash glints
                        if (mode === "active") {
                            wheelTiltPivot.rotation.z = 0;
                            wheelTiltPivot.rotation.x = 0;
                            wheelPivot.rotation.z = -phase;
                            lanternGlow.emissiveIntensity = 1.75 + Math.sin(phase) * 0.25;
                            splashMat.emissiveIntensity = 1.4;
                            splashDrops.forEach((drop, i) => {
                                drop.visible = true;
                                const cycle = (t * 2 + i * 0.25) % 1;
                                drop.position.set(
                                    wheelX + 0.12 + cycle * 0.34,
                                    0.72 - cycle * 0.36 + Math.sin(cycle * Math.PI) * 0.08,
                                    wheelZ + 0.18 + (i % 2 === 0 ? 0.03 : -0.02)
                                );
                            });
                        } else if (mode === "idle") {
                            wheelTiltPivot.rotation.z = 0;
                            wheelTiltPivot.rotation.x = 0;
                            wheelPivot.rotation.z = -phase * 0.5;
                            lanternGlow.emissiveIntensity = 1.45;
                            splashDrops.forEach((drop) => {
                                drop.visible = false;
                            });
                        } else if (mode === "unpowered") {
                            wheelTiltPivot.rotation.z = 0;
                            wheelTiltPivot.rotation.x = 0;
                            wheelPivot.rotation.z = 0;
                            lanternGlow.emissiveIntensity = 0.0;
                            splashMat.emissiveIntensity = 0.0;
                            splashDrops.forEach((drop) => {
                                drop.visible = false;
                            });
                        } else {
                            // damaged / critical: wheel visibly tilted/askew
                            wheelTiltPivot.rotation.x = mode === "critical" ? 0.28 : 0.10;
                            wheelTiltPivot.rotation.z = mode === "critical" ? -0.18 : 0;
                            splashDrops.forEach((drop) => {
                                drop.visible = false;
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
