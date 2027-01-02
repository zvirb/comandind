/**
 * Faction B 1950s NALF Fast Harvester (GB-V02, sprite id `b-1950-harvester`, like `harvester`).
 * Period look (1947-1956 salvaged desert trucks & farm-loader conversions):
 * - Clearly distinct low-slung silhouette vs `b-1950-troop-truck` (no tall arched hoop canopy):
 *   - Dramatically lowered, sloped teardrop engine nose with open side cooling louvers
 *     for a clear forward sightline straight down to the scoop.
 *   - Wide, exposed, scuffed bare-metal front harvesting scoop with bolted lift arms,
 *     diagonal hydraulic rams, stubby cast teeth, and an open rotary tine gathering reel.
 *   - Low, flared slatted mining hopper/dump bed covered by a flat-low, tautly tied
 *     mismatched patched canvas tarp with criss-cross braided rope lashings tied to cleats.
 *   - Thin glowing blue Cherenkovite line escapes beneath the tied tarp hem ONLY as the
 *     bin fills (`harvest` stages 1..3); empty/idle/move/fire/death/cameo stay sealed dark.
 *     Strictly blue (#0E94F5/#1CA8FF/#4CB8FF, #7B61FF accent) — ZERO green anywhere.
 * - Authentic NALF workshop materials: sun-faded desert khaki panels, mismatched salvaged
 *   slate-tan cab door, welded rust-primer field patches, replaced pine bed slat, soot
 *   staining, coiled tow rope, spare wheel, jerrycan, and scuffed bare steel edges.
 * - Balanced painted team-colour ID panels (cab doors, dorsal roof stripe, fender tabs,
 *   rear tailgate bar & bed corner bands) cleanly masked for all player colours.
 * Facing North (-Z), +Y up, +X East.
 */

function seededRng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

function finishTexturePair(THREE, albedoCanvas, bumpCanvas) {
    const map = new THREE.CanvasTexture(albedoCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    return { map, bumpMap };
}

/** Weathered salvaged sheet-metal armor/panel material with grime, rivets & optional soot/wear. */
function createSalvagedPanelMaterial(THREE, baseHex, {
    seed = 1801,
    roughness = 0.66,
    metalness = 0.24,
    bumpScale = 0.045,
    seamCount = 3,
    rivets = 0.5,
    wear = 0.55,
    rustFlecks = 0.35
} = {}) {
    const size = 256;
    const rng = seededRng(seed);
    const base = hexToRgb(baseHex);

    const ac = document.createElement("canvas");
    ac.width = size; ac.height = size;
    const actx = ac.getContext("2d");

    const bc = document.createElement("canvas");
    bc.width = size; bc.height = size;
    const bctx = bc.getContext("2d");

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Sun-faded blotches & dusty wash
    for (let i = 0; i < 650 * wear; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 3 + rng() * 16;
        const h = 2 + rng() * 12;
        const d = (rng() - 0.48) * 34 * wear;
        actx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d * 0.94)},${clampByte(base.b + d * 0.85)},0.20)`;
        actx.fillRect(x, y, w, h);
        const bv = clampByte(128 + d * 0.5);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.16)`;
        bctx.fillRect(x, y, w, h);
    }

    // Subtle oxide/rust speckles along edges & crevices
    for (let i = 0; i < 90 * rustFlecks; i++) {
        const rx = rng() * size;
        const ry = rng() * size;
        const rw = 2 + rng() * 8;
        const rh = 2 + rng() * 7;
        actx.fillStyle = `rgba(${128 + Math.round(rng() * 24)},${72 + Math.round(rng() * 18)},${46 + Math.round(rng() * 16)},0.26)`;
        actx.fillRect(rx, ry, rw, rh);
    }

    // Panel seams + rivets
    const step = size / Math.max(2, seamCount);
    for (let i = 1; i < seamCount; i++) {
        const p = Math.round(i * step);
        actx.fillStyle = "rgba(18,16,14,0.36)";
        actx.fillRect(0, p, size, 2);
        actx.fillRect(p, 0, 2, size);
        actx.fillStyle = "rgba(255,244,224,0.14)";
        actx.fillRect(0, p + 2, size, 1);
        actx.fillRect(p + 2, 0, 1, size);
        bctx.fillStyle = "rgb(66,66,66)";
        bctx.fillRect(0, p, size, 2);
        bctx.fillRect(p, 0, 2, size);
    }

    if (rivets > 0) {
        for (let gx = 0; gx < seamCount; gx++) {
            for (let gy = 0; gy < seamCount; gy++) {
                const x0 = gx * step;
                const y0 = gy * step;
                const pts = [[x0 + 9, y0 + 9], [x0 + step - 11, y0 + 9], [x0 + 9, y0 + step - 11], [x0 + step - 11, y0 + step - 11]];
                for (const [rx, ry] of pts) {
                    if (rng() > rivets) continue;
                    actx.fillStyle = "rgba(255,248,232,0.28)";
                    actx.fillRect(rx, ry, 2, 2);
                    actx.fillStyle = "rgba(18,16,14,0.52)";
                    actx.fillRect(rx + 1, ry + 1, 2, 2);
                    bctx.fillStyle = "rgb(212,212,212)";
                    bctx.fillRect(rx, ry, 2, 2);
                }
            }
        }
    }

    // Fine metallic wear scratches
    for (let i = 0; i < 45 * wear; i++) {
        const sx = rng() * size;
        const sy = rng() * size;
        const len = 5 + rng() * 20;
        const ang = rng() * Math.PI * 2;
        actx.strokeStyle = "rgba(226,222,212,0.18)";
        actx.lineWidth = 1;
        actx.beginPath();
        actx.moveTo(sx, sy);
        actx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        actx.stroke();
    }

    const { map, bumpMap } = finishTexturePair(THREE, ac, bc);
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

/** Scuffed bare metal material with bold directional gouges for the front scoop & blade. */
function createScuffedSteelMaterial(THREE, baseHex = "#6A6E72", scratchHex = "#B4BAC0", seed = 1855) {
    const size = 256;
    const rng = seededRng(seed);
    const base = hexToRgb(baseHex);

    const ac = document.createElement("canvas");
    ac.width = size; ac.height = size;
    const actx = ac.getContext("2d");

    const bc = document.createElement("canvas");
    bc.width = size; bc.height = size;
    const bctx = bc.getContext("2d");

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Oil/dirt & dusty patches
    for (let i = 0; i < 360; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const d = (rng() - 0.52) * 38;
        actx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d * 0.96)},${clampByte(base.b + d * 0.90)},0.24)`;
        actx.fillRect(x, y, 4 + rng() * 14, 3 + rng() * 10);
    }

    // Rust flecks inside old paint chips
    for (let i = 0; i < 70; i++) {
        actx.fillStyle = "rgba(132, 82, 52, 0.28)";
        actx.fillRect(rng() * size, rng() * size, 3 + rng() * 9, 2 + rng() * 7);
    }

    // Heavy directional scraping streaks from scooping rock & Cherenkovite crystal
    for (let i = 0; i < 110; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 18 + rng() * 48;
        const bright = rng() > 0.28;
        actx.strokeStyle = bright ? scratchHex : "rgba(28,30,34,0.45)";
        actx.globalAlpha = bright ? 0.28 + rng() * 0.34 : 0.38;
        actx.lineWidth = bright ? 1 + rng() * 1.8 : 1;
        actx.beginPath();
        actx.moveTo(x, y);
        actx.lineTo(x + (rng() - 0.5) * 10, y + len);
        actx.stroke();

        bctx.strokeStyle = bright ? "rgb(190,190,190)" : "rgb(72,72,72)";
        bctx.globalAlpha = 0.45;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x + (rng() - 0.5) * 10, y + len);
        bctx.stroke();
    }
    actx.globalAlpha = 1;
    bctx.globalAlpha = 1;

    const { map, bumpMap } = finishTexturePair(THREE, ac, bc);
    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.055,
        roughness: 0.48,
        metalness: 0.36
    });
}

/** Woven mismatched patched canvas tarp texture (no green tint — desert khaki/taupe/slate-tan). */
function createPatchedCanvasMaterial(THREE, seed = 1891) {
    const size = 256;
    const rng = seededRng(seed);
    const base = hexToRgb("#8A7D5E");

    const ac = document.createElement("canvas");
    ac.width = size; ac.height = size;
    const actx = ac.getContext("2d");

    const bc = document.createElement("canvas");
    bc.width = size; bc.height = size;
    const bctx = bc.getContext("2d");

    actx.fillStyle = "#8A7D5E";
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Fine canvas cross-hatch weave
    for (let i = 0; i < size; i += 4) {
        const d = i % 8 === 0 ? 10 : -9;
        actx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d)},${clampByte(base.b + d)},0.22)`;
        actx.fillRect(0, i, size, 2);
        actx.fillRect(i, 0, 2, size);
        bctx.fillStyle = `rgb(${128 + d},${128 + d},${128 + d})`;
        bctx.fillRect(0, i, size, 2);
        bctx.fillRect(i, 0, 2, size);
    }

    // Dusty sun-bleached mottling
    for (let i = 0; i < 240; i++) {
        const d = (rng() - 0.5) * 32;
        actx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d)},${clampByte(base.b + d)},0.18)`;
        actx.fillRect(rng() * size, rng() * size, 8 + rng() * 26, 6 + rng() * 20);
    }

    // Mismatched sewn rectangular repair patches (unmistakable at 1x and 4x!)
    const patches = [
        { x: 24, y: 26, w: 86, h: 66, fill: "#69665B", stitch: "#CBB88A" }, // faded slate-drab
        { x: 138, y: 120, w: 94, h: 78, fill: "#A59470", stitch: "#5A4D38" }, // sun-bleached khaki
        { x: 30, y: 158, w: 72, h: 64, fill: "#756556", stitch: "#CCB98B" }, // warm dusty brown-grey
        { x: 152, y: 22, w: 78, h: 52, fill: "#7E7866", stitch: "#D2BF92" }  // weathered taupe-grey
    ];
    for (const p of patches) {
        actx.fillStyle = "rgba(18,14,10,0.28)";
        actx.fillRect(p.x + 3, p.y + 3, p.w, p.h);
        actx.fillStyle = p.fill;
        actx.fillRect(p.x, p.y, p.w, p.h);

        // Weave overlay over patch
        actx.fillStyle = "rgba(255,244,220,0.06)";
        for (let py = p.y; py < p.y + p.h; py += 6) actx.fillRect(p.x, py, p.w, 2);

        // Dashed hand-sewn stitch border
        actx.strokeStyle = p.stitch;
        actx.lineWidth = 2;
        actx.setLineDash([5, 4]);
        actx.strokeRect(p.x + 4, p.y + 4, p.w - 8, p.h - 8);
        actx.setLineDash([]);

        bctx.fillStyle = "rgb(146,146,146)";
        bctx.fillRect(p.x, p.y, p.w, p.h);
        bctx.strokeStyle = "rgb(82,82,82)";
        bctx.lineWidth = 2;
        bctx.strokeRect(p.x, p.y, p.w, p.h);
    }

    // Subtle dark canvas fold creases
    for (const cy of [96, 174]) {
        actx.fillStyle = "rgba(22,18,14,0.20)";
        actx.fillRect(0, cy, size, 4);
        bctx.fillStyle = "rgb(90,90,90)";
        bctx.fillRect(0, cy, size, 4);
    }

    const { map, bumpMap } = finishTexturePair(THREE, ac, bc);
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.wrapS = THREE.ClampToEdgeWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.065,
        roughness: 0.90,
        metalness: 0.04,
        side: THREE.DoubleSide
    });
}

/** Braided sisal/hemp rope material for tarp lashings & front tow coil. */
function createRopeMaterial(THREE) {
    const size = 64;
    const ac = document.createElement("canvas");
    ac.width = size; ac.height = size;
    const actx = ac.getContext("2d");

    const bc = document.createElement("canvas");
    bc.width = size; bc.height = size;
    const bctx = bc.getContext("2d");

    actx.fillStyle = "#CBB07A";
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = -size; i < size * 2; i += 10) {
        actx.strokeStyle = "#8C7046";
        actx.lineWidth = 4;
        actx.beginPath();
        actx.moveTo(i, 0);
        actx.lineTo(i + size, size);
        actx.stroke();

        bctx.strokeStyle = "rgb(68,68,68)";
        bctx.lineWidth = 4;
        bctx.beginPath();
        bctx.moveTo(i, 0);
        bctx.lineTo(i + size, size);
        bctx.stroke();
    }

    const { map, bumpMap } = finishTexturePair(THREE, ac, bc);
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.05, roughness: 0.92, metalness: 0.02 });
}

/** Weathered wood slat material with horizontal plank grain. */
function createWoodMaterial(THREE, baseHex = "#6F5033", seed = 1833) {
    const size = 128;
    const rng = seededRng(seed);
    const base = hexToRgb(baseHex);
    const ac = document.createElement("canvas");
    ac.width = size; ac.height = size;
    const actx = ac.getContext("2d");
    const bc = document.createElement("canvas");
    bc.width = size; bc.height = size;
    const bctx = bc.getContext("2d");

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
        const d = (rng() - 0.5) * 28;
        actx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d * 0.9)},${clampByte(base.b + d * 0.8)},0.34)`;
        actx.fillRect(0, y, size, 2);
        bctx.fillStyle = `rgb(${clampByte(128 + d)},${clampByte(128 + d)},${clampByte(128 + d)})`;
        bctx.fillRect(0, y, size, 2);
    }

    const { map, bumpMap } = finishTexturePair(THREE, ac, bc);
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.04, roughness: 0.88, metalness: 0.04 });
}

/**
 * Evaluate the low flat-lashed tarp surface height at local (u, v) in [-1, 1].
 * - Empty (stage 0): flat low taut canvas with slight sag between rope bands.
 * - Filling (stages 1..3): modest angular center heave as the bin fills underneath;
 *   NEVER forms a tall rounded troop-truck hoop canopy!
 */
function tarpSurfaceY(u, v, { baseY, heaveH, sag }) {
    const absU = Math.abs(u);
    const absV = Math.abs(v);
    // Crisp flat-topped angular ridge plateau across center, sloping sharply to tied eaves
    const across = Math.max(0, 1 - Math.pow(absU, 2.35));
    const along = Math.max(0, 1 - Math.pow(absV, 3.0));
    const crown = heaveH * (0.28 + 0.72 * Math.min(1, across * 1.18)) * (0.42 + 0.58 * along);
    // Slight realistic canvas ripple between rope straps at z offsets
    const ripple = Math.sin(v * Math.PI * 3.0) * sag * (1 - absU * 0.5);
    return baseY + crown + ripple;
}

/** Build a sculpted low flat-lashed tarp mesh with overhanging skirt hem around all 4 sides. */
function buildTiedTarpGeometry(THREE, halfW, halfL, cfg) {
    const segX = 16;
    const segZ = 16;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iz = 0; iz <= segZ; iz++) {
        const tz = iz / segZ;
        const v = tz * 2 - 1;
        for (let ix = 0; ix <= segX; ix++) {
            const tx = ix / segX;
            const u = tx * 2 - 1;

            const isEdgeX = ix === 0 || ix === segX;
            const isEdgeZ = iz === 0 || iz === segZ;
            const x = u * (halfW + (isEdgeX ? 0.045 : 0));
            const z = v * (halfL + (isEdgeZ ? 0.045 : 0));
            let y = tarpSurfaceY(u, v, cfg);
            // Draped overhanging tied skirt hem turning down over the bin rim
            if (isEdgeX || isEdgeZ) {
                y = cfg.hemY;
            }
            positions.push(x, y, z);
            uvs.push(tx, tz);
        }
    }

    const row = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
        for (let ix = 0; ix < segX; ix++) {
            const a = iz * row + ix;
            const b = a + 1;
            const c = a + row;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

/** Build a taut straight rope segment between two points (never bows outward like CatmullRom at sharp corners). */
function buildStraightRope(THREE, p0, p1, mat, radius = 0.022) {
    const a = new THREE.Vector3(p0[0], p0[1], p0[2]);
    const b = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
}

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    // Faded NALF desert workshop materials (strictly no green tint)
    const sandMain = createSalvagedPanelMaterial(THREE, "#B2976A", { seed: 1741, seamCount: 3, rivets: 0.55, wear: 0.62 });
    const sandLight = createSalvagedPanelMaterial(THREE, "#C8B085", { seed: 1742, seamCount: 2, rivets: 0.40, wear: 0.48 });
    const sandDark = createSalvagedPanelMaterial(THREE, "#806A48", { seed: 1743, seamCount: 2, rivets: 0.50, wear: 0.68 });
    const salvageSlate = createSalvagedPanelMaterial(THREE, "#7B7A6F", { seed: 1751, seamCount: 2, rivets: 0.65, wear: 0.72, rustFlecks: 0.45 });
    const rustPatch = createSalvagedPanelMaterial(THREE, "#8A5E46", { seed: 1752, seamCount: 2, rivets: 0.75, wear: 0.78, rustFlecks: 0.90 });
    const timber = createWoodMaterial(THREE, "#6E4F32", 1746);
    const timberLight = createWoodMaterial(THREE, "#9A7A54", 1753); // mismatched replacement plank

    const patchedTarpMat = createPatchedCanvasMaterial(THREE, 1744);
    const patchFlapMat = createSalvagedPanelMaterial(THREE, "#6B675A", { seed: 1754, roughness: 0.90, metalness: 0.04, seamCount: 2, rivets: 0, wear: 0.65, rustFlecks: 0.1 });
    const ropeMat = createRopeMaterial(THREE);

    const teamPaint = createSalvagedPanelMaterial(THREE, pal.crimsonPrimary || "#B83B2A", { seed: 1747, seamCount: 2, rivets: 0.18, wear: 0.44, rustFlecks: 0.2 });

    const darkSteel = materials.createMetalMaterial("#2B2E31", { seed: 1748, roughness: 0.60, metalness: 0.66 });
    const ironMid = materials.createMetalMaterial("#56534C", { seed: 1749, roughness: 0.50, metalness: 0.68 });
    const scoopSteel = createScuffedSteelMaterial(THREE, "#8E949A", "#DCE2E8", 1755);
    const scoopEdge = createScuffedSteelMaterial(THREE, "#BDC4CA", "#F0F4F8", 1756);
    const pistonChrome = new THREE.MeshStandardMaterial({ color: "#DCE2E6", roughness: 0.22, metalness: 0.65 });
    const hazardFaded = createSalvagedPanelMaterial(THREE, "#C29636", { seed: 1757, seamCount: 2, rivets: 0, wear: 0.80, rustFlecks: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#324A59", roughness: 0.16, metalness: 0.56 });

    const headlampMat = materials.createEmissiveMaterial("#FFF0BA", 1.45);
    const taillightMat = materials.createEmissiveMaterial("#E03824", 1.05);
    const beaconAmber = materials.createEmissiveMaterial("#FFA930", 1.30);

    const treadMatA = materials.createTreadMaterial(0.0, "#232322");
    const treadMatB = materials.createTreadMaterial(0.5, "#232322");

    // GT09 Blue Cherenkovite materials (calibrated for ACES tone mapping so bright stays vivid BLUE, never white or green!)
    const cherenkDim = new THREE.MeshStandardMaterial({
        color: "#0A64C4",
        emissive: "#0B78E6",
        emissiveIntensity: 0.88,
        roughness: 0.28,
        metalness: 0.08
    });
    const cherenkMid = new THREE.MeshStandardMaterial({
        color: "#0E8CF0",
        emissive: "#0E94F5",
        emissiveIntensity: 1.08,
        roughness: 0.22,
        metalness: 0.08,
        flatShading: true
    });
    const cherenkBright = new THREE.MeshStandardMaterial({
        color: "#1CA8FF",
        emissive: "#1698FF",
        emissiveIntensity: 1.24,
        roughness: 0.18,
        metalness: 0.06,
        flatShading: true
    });
    const cherenkRich = new THREE.MeshStandardMaterial({
        color: "#5258F0",
        emissive: "#5E62FF",
        emissiveIntensity: 1.10,
        roughness: 0.20,
        metalness: 0.10,
        flatShading: true
    });

    const root = new THREE.Group();

    // ==========================================================
    // HULL LAYER (low 6-wheel desert truck, lowered nose, exposed scuffed scoop)
    // ==========================================================
    const hull = new THREE.Group();
    root.add(hull);

    // Low-slung riveted chassis rail frame
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 4.18), darkSteel);
        rail.position.set(side * 0.66, 0.50, 0.22);
        hull.add(rail);
    }
    const chassisCore = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 4.02), darkSteel);
    chassisCore.position.set(0, 0.50, 0.22);
    hull.add(chassisCore);

    // Front heavy steel bumper + tow shackles + coiled braided tow rope
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.16, 0.20), darkSteel);
    bumper.position.set(0, 0.54, -1.88);
    hull.add(bumper);
    for (const sx of [-0.62, 0.62]) {
        const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.12), ironMid);
        shackle.position.set(sx, 0.52, -2.00);
        hull.add(shackle);
    }
    const towCoil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12), ropeMat);
    towCoil.rotation.x = Math.PI / 2 - 0.18;
    towCoil.position.set(0.38, 0.64, -1.86);
    hull.add(towCoil);

    // 6 Oversized knobby desert balloon tyres across 3 axles (visible tread lugs for clear spin)
    const axleZs = [-1.14, 0.66, 1.78];
    const tireMeshes = [];
    const wheelGroups = [];
    for (let ai = 0; ai < axleZs.length; ai++) {
        const az = axleZs[ai];
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 2.48, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.46, az);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 1.22, 0.48, az);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.44, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            tireMeshes.push(tire);

            // Knobby lugs so rotation reads clearly between move frames
            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.08), darkSteel);
                lug.position.set(0, Math.cos(ang) * 0.465, Math.sin(ang) * 0.465);
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            // One mismatched salvaged slate wheel rim on rear starboard axle
            const isMismatchedRim = (ai === 2 && side === 1);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.47, 10), isMismatchedRim ? salvageSlate : sandDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.52, 6), ironMid);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // Low flared desert fenders with chipped front cheek team ID tabs
    for (const side of [-1, 1]) {
        const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 1.06), side === -1 ? salvageSlate : sandMain);
        fFender.position.set(side * 1.22, 0.99, -1.14);
        hull.add(fFender);
        const fSlope = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.30), sandDark);
        fSlope.position.set(side * 1.22, 0.92, -1.74);
        fSlope.rotation.x = 0.42;
        hull.add(fSlope);

        // Front fender team identification tab (readable from North & 3/4 front)
        const fTeamTab = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.075, 0.28), teamPaint);
        fTeamTab.position.set(side * 1.22, 1.01, -1.42);
        markTeam(fTeamTab);
        hull.add(fTeamTab);

        // Rear long mudguard shelf
        const rFender = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 2.22), sandDark);
        rFender.position.set(side * 1.22, 0.99, 1.24);
        hull.add(rFender);

        // Rear hanging rubber/steel mudflap
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.05), darkSteel);
        flap.position.set(side * 1.22, 0.78, 2.34);
        flap.rotation.x = -0.18;
        hull.add(flap);

        // Running step under cab door
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.76), ironMid);
        step.position.set(side * 1.02, 0.62, -0.32);
        hull.add(step);
    }

    // --- Dramatically Lowered Sloped Teardrop Engine Nose (-Z) ---
    // Smooth tapered slope dropping from y=1.06 at cowl down to y=0.72 at nose tip
    const hoodRear = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.36, 0.90), sandMain);
    hoodRear.position.set(0, 0.87, -1.04);
    hoodRear.rotation.x = 0.16;
    hull.add(hoodRear);

    const hoodMid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.30, 0.72), sandLight);
    hoodMid.position.set(0, 0.77, -1.46);
    hoodMid.rotation.x = 0.22;
    hull.add(hoodMid);

    // Compact low flattened teardrop nose cap — tucked low so scoop is 100% exposed!
    const noseCap = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10), sandLight);
    noseCap.scale.set(1.04, 0.27, 0.98);
    noseCap.position.set(0, 0.73, -1.66);
    hull.add(noseCap);

    // Welded rust-primer field-repair patch bolted to port bonnet flank
    const hoodPatch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.38), rustPatch);
    hoodPatch.position.set(-0.70, 0.90, -0.92);
    hoodPatch.rotation.x = 0.14;
    hull.add(hoodPatch);

    // Low slatted front intake grille
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.18, 0.12), darkSteel);
    grilleBox.position.set(0, 0.72, -2.06);
    hull.add(grilleBox);
    for (const gy of [0.67, 0.72, 0.77]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.022, 0.14), scoopEdge);
        slat.position.set(0, gy, -2.08);
        hull.add(slat);
    }

    // Open side cooling louvers along lowered bonnet flanks + low round headlamps
    for (const side of [-1, 1]) {
        const recess = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.64), darkSteel);
        recess.position.set(side * 0.67, 0.82, -1.32);
        recess.rotation.x = 0.20;
        hull.add(recess);
        for (let i = 0; i < 5; i++) {
            const vane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.026, 0.075), sandLight);
            vane.position.set(side * 0.69, 0.85 - i * 0.022, -1.54 + i * 0.11);
            vane.rotation.y = side * 0.30;
            hull.add(vane);
        }

        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.18, 10), sandDark);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 0.94, 0.90, -1.68);
        hull.add(pod);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), headlampMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.94, 0.90, -1.78);
        hull.add(lens);
    }

    // --- Low Compact 1950s Desert Truck Cab (mismatched salvaged port door) ---
    const cabCore = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.56, 1.06), sandMain);
    cabCore.position.set(0, 1.32, -0.26);
    hull.add(cabCore);

    // Mismatched salvaged slate-tan port door panel + field patch rivets
    const portDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.84), salvageSlate);
    portDoor.position.set(-0.86, 1.28, -0.26);
    hull.add(portDoor);

    // Split angled windshield (clear sightline forward over the lowered nose!)
    const windFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 0.09), sandDark);
    windFrame.position.set(0, 1.44, -0.80);
    windFrame.rotation.x = 0.20;
    hull.add(windFrame);
    for (const wx of [-0.36, 0.36]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.06), glassMat);
        pane.position.set(wx, 1.44, -0.83);
        pane.rotation.x = 0.20;
        hull.add(pane);
    }

    // Side cab door windows & side mirrors
    for (const side of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.21, 0.56), glassMat);
        sWin.position.set(side * 0.84, 1.44, -0.26);
        hull.add(sWin);

        const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), darkSteel);
        mirrorArm.position.set(side * 0.91, 1.40, -0.68);
        hull.add(mirrorArm);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.10), darkSteel);
        mirror.position.set(side * 0.99, 1.40, -0.68);
        hull.add(mirror);

        // Bold painted team-colour door band (clearly legible in 2 player colours at 1x!)
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.78), teamPaint);
        doorStripe.position.set(side * 0.895, 1.21, -0.26);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Low gently crowned cab roof with restrained dorsal ID stripe (dominant khaki roof!)
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 1.02), sandLight);
    cabRoof.position.set(0, 1.64, -0.24);
    hull.add(cabRoof);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.04, 0.96), teamPaint);
    roofStripe.position.set(-0.18, 1.70, -0.24);
    markTeam(roofStripe);
    hull.add(roofStripe);

    const roofEdgeBand = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.045, 0.14), teamPaint);
    roofEdgeBand.position.set(0, 1.69, -0.64);
    markTeam(roofEdgeBand);
    hull.add(roofEdgeBand);

    // Compact amber roof beacon
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.06, 8), darkSteel);
    beaconBase.position.set(0.56, 1.71, -0.18);
    hull.add(beaconBase);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), beaconAmber);
    beacon.position.set(0.56, 1.77, -0.18);
    hull.add(beacon);

    // Port vertical diesel exhaust stack with heat guard & rain cap
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.96, 8), darkSteel);
    exhaust.position.set(-0.96, 1.32, 0.22);
    hull.add(exhaust);
    const exhaustGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.50, 8), rustPatch);
    exhaustGuard.position.set(-0.96, 1.24, 0.22);
    hull.add(exhaustGuard);
    const rainCap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.14), ironMid);
    rainCap.position.set(-0.96, 1.82, 0.22);
    rainCap.rotation.z = -0.24;
    hull.add(rainCap);

    // Starboard field-kit: strapped jerrycan + battered steel toolbox + spare wheel
    const jerry = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.28), rustPatch);
    jerry.position.set(1.06, 0.84, -0.44);
    hull.add(jerry);
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.36), salvageSlate);
    toolbox.position.set(1.06, 0.78, -0.06);
    hull.add(toolbox);
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), darkSteel);
    spareTire.rotation.z = Math.PI / 2;
    spareTire.position.set(1.02, 0.98, 0.22);
    hull.add(spareTire);

    // --- Exposed Scuffed Front Harvesting Scoop & Open Rotary Tine Reel (-Z) ---
    // Positioned forward of the lowered nose so the working blade reads from all 16 facings!
    const loaderPivot = new THREE.Group();
    loaderPivot.position.set(0, 0.56, -1.72);
    hull.add(loaderPivot);

    for (const side of [-1, 1]) {
        // Heavy bolted side pivot gusset on front frame
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.26), rustPatch);
        bracket.position.set(side * 0.96, 0.04, 0.02);
        loaderPivot.add(bracket);

        // Salvaged steel loader lift arm extending cleanly outside the lowered nose
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 1.12), scoopSteel);
        arm.position.set(side * 1.02, -0.10, -0.52);
        arm.rotation.x = 0.22;
        loaderPivot.add(arm);

        // Exposed diagonal hydraulic lift ram (dark barrel + bright chrome piston rod!)
        const ramCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.52, 8), darkSteel);
        ramCyl.rotation.x = Math.PI / 2 - 0.34;
        ramCyl.position.set(side * 0.94, 0.16, -0.26);
        loaderPivot.add(ramCyl);

        const ramRod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.42, 8), pistonChrome);
        ramRod.rotation.x = Math.PI / 2 - 0.34;
        ramRod.position.set(side * 0.94, 0.04, -0.54);
        loaderPivot.add(ramRod);

        // Scoop cheek plate + chipped yellow/black hazard tab
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.68), scoopSteel);
        cheek.position.set(side * 1.10, -0.16, -0.92);
        loaderPivot.add(cheek);

        const hazTab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), hazardFaded);
        hazTab.position.set(side * 1.11, -0.08, -1.08);
        loaderPivot.add(hazTab);
    }

    // Wide curved-back scuffed bare-metal scoop trough
    const scoopBack = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.30, 0.10), scoopSteel);
    scoopBack.position.set(0, -0.20, -0.60);
    scoopBack.rotation.x = 0.28;
    loaderPivot.add(scoopBack);

    const scoopPan = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.09, 0.72), scoopSteel);
    scoopPan.position.set(0, -0.34, -0.92);
    scoopPan.rotation.x = 0.12;
    loaderPivot.add(scoopPan);

    // Bright worn bare-steel leading cutting lip
    const cuttingEdge = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.07, 0.18), scoopEdge);
    cuttingEdge.position.set(0, -0.36, -1.24);
    loaderPivot.add(cuttingEdge);

    // 7 chunky stubby cast-steel excavator teeth jutting clearly forward
    for (let i = 0; i < 7; i++) {
        const tx = -0.90 + i * 0.30;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.28, 4), scoopEdge);
        tooth.rotation.x = -Math.PI / 2;
        tooth.rotation.z = Math.PI / 4;
        tooth.position.set(tx, -0.36, -1.40);
        loaderPivot.add(tooth);
    }

    // Exposed open rotary gathering tine reel above the scuffed scoop pan
    const reelPivot = new THREE.Group();
    reelPivot.position.set(0, 0.04, -0.98);
    loaderPivot.add(reelPivot);

    const reelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.22, 8), darkSteel);
    reelShaft.rotation.z = Math.PI / 2;
    reelPivot.add(reelShaft);

    for (const sx of [-1.00, 0, 1.00]) {
        const spider = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.045, 10), sx === 0 ? scoopSteel : rustPatch);
        spider.rotation.z = Math.PI / 2;
        spider.position.set(sx, 0, 0);
        reelPivot.add(spider);
    }
    for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2;
        const barY = Math.sin(ang) * 0.23;
        const barZ = Math.cos(ang) * 0.23;
        const slat = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.045, 0.045), scoopEdge);
        slat.position.set(0, barY, barZ);
        reelPivot.add(slat);
        // Short perpendicular gathering tine pegs along each reel bar
        for (const tx of [-0.72, -0.24, 0.24, 0.72]) {
            const peg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.075, 0.03), ironMid);
            peg.position.set(tx, barY * 1.12, barZ * 1.12);
            peg.rotation.x = ang;
            reelPivot.add(peg);
        }
    }

    // GT09 blue Cherenkovite crystal chips & dust inside the scoop mouth (harvest frames only!)
    const sparkFrames = [];
    const sparkLayouts = [
        [[-0.72, -0.18, -1.04, 0.13], [0.24, -0.10, -1.16, 0.12], [-0.14, 0.06, -0.96, 0.11], [0.74, -0.16, -1.02, 0.10]],
        [[-0.48, -0.06, -1.14, 0.14], [0.54, -0.20, -1.06, 0.12], [-0.84, -0.14, -0.98, 0.11], [0.08, 0.10, -0.98, 0.12]],
        [[-0.64, 0.00, -0.94, 0.12], [0.36, -0.04, -1.06, 0.14], [-0.18, -0.18, -1.16, 0.13], [0.76, -0.08, -0.96, 0.11]]
    ];
    for (let s = 0; s < sparkLayouts.length; s++) {
        const sGroup = new THREE.Group();
        sGroup.visible = false;
        loaderPivot.add(sGroup);
        for (let k = 0; k < sparkLayouts[s].length; k++) {
            const [sx, sy, sz, sr] = sparkLayouts[s][k];
            const mat = k % 3 === 0 ? cherenkBright : (k % 3 === 1 ? cherenkMid : cherenkRich);
            const sp = new THREE.Mesh(new THREE.OctahedronGeometry(sr, 0), mat);
            sp.position.set(sx, sy, sz);
            sp.rotation.set(s * 0.8 + k, k * 0.9, s * 0.5);
            sGroup.add(sp);
        }
        sparkFrames.push(sGroup);
    }

    // --- Wide Low Slatted Mining Hopper/Dump Bed (NOT a tall troop-truck box!) ---
    const bedZ = 1.32;
    const bedW = 2.26;
    const bedLen = 2.04;
    const bedFloorY = 1.00;
    const rimTopY = bedFloorY + 0.36; // 1.36 — well below cab roof (1.64)!

    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.10, bedLen), darkSteel);
    bedFloor.position.set(0, bedFloorY, bedZ);
    hull.add(bedFloor);

    // Front bulkhead protecting back of cab
    const frontBulk = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.44, 0.10), salvageSlate);
    frontBulk.position.set(0, bedFloorY + 0.22, bedZ - bedLen * 0.5 + 0.05);
    hull.add(frontBulk);

    // Low slatted timber sides with one mismatched lighter pine plank, steel gussets & rope cleats
    for (const side of [-1, 1]) {
        const xWall = side * (bedW * 0.5 - 0.06);
        const lowRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, bedLen), timber);
        lowRail.position.set(xWall, bedFloorY + 0.11, bedZ);
        hull.add(lowRail);

        // Mismatched replacement plank on starboard top rail
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, bedLen), side === 1 ? timberLight : timber);
        topRail.position.set(xWall, bedFloorY + 0.29, bedZ);
        hull.add(topRail);

        // Flared steel angled spillboard lip (mining-hopper silhouette cue!)
        const spillLip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, bedLen + 0.02), sandDark);
        spillLip.position.set(side * (bedW * 0.5 + 0.03), rimTopY - 0.01, bedZ);
        spillLip.rotation.z = side * -0.45;
        hull.add(spillLip);

        // Welded field-repair steel plate over one slat gap
        const bedPatch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.48), rustPatch);
        bedPatch.position.set(side * (bedW * 0.5 + 0.015), bedFloorY + 0.20, bedZ + (side === -1 ? 0.34 : -0.42));
        hull.add(bedPatch);

        // Painted corner team ID band on side panel near front/rear corners
        const bedTeamBand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.36), teamPaint);
        bedTeamBand.position.set(side * (bedW * 0.5 + 0.02), bedFloorY + 0.20, bedZ + 0.72);
        markTeam(bedTeamBand);
        hull.add(bedTeamBand);

        // Vertical steel stake posts + rope tie-down cleats
        for (const sz of [0.42, 1.02, 1.62, 2.22]) {
            const stake = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.075), ironMid);
            stake.position.set(xWall, bedFloorY + 0.20, sz);
            hull.add(stake);

            const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.09), darkSteel);
            cleat.position.set(side * (bedW * 0.5 + 0.05), bedFloorY + 0.06, sz);
            hull.add(cleat);
        }
    }

    // Rear angled tailgate with painted team ID stripe & twin taillights
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.34, 0.11), timber);
    tailgate.position.set(0, bedFloorY + 0.18, bedZ + bedLen * 0.5 - 0.055);
    hull.add(tailgate);
    const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.28, 0.12, 0.045), teamPaint);
    tailStripe.position.set(0, bedFloorY + 0.20, bedZ + bedLen * 0.5 + 0.02);
    markTeam(tailStripe);
    hull.add(tailStripe);
    for (const sx of [-0.88, 0.88]) {
        const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.06), taillightMat);
        tLamp.position.set(sx, bedFloorY + 0.08, bedZ + bedLen * 0.5 + 0.02);
        hull.add(tLamp);
    }

    // ==========================================================
    // CARGO LAYER (flat-low tied patched tarp; thin blue line ONLY when filling!)
    // ==========================================================
    const cargo = new THREE.Group();
    root.add(cargo);

    const cargoStages = [];
    const halfW = bedW * 0.5 + 0.04;
    const halfL = bedLen * 0.5 + 0.02;

    const buildTarpStage = ({ lift, heaveH, sag, glowMat, leakH, edgeCrystals = 0 }) => {
        const st = new THREE.Group();
        cargo.add(st);
        cargoStages.push(st);

        // Sculpted flat-low tied tarp surface seated just above bin rim (+lift when filling)
        const cfg = {
            baseY: rimTopY + 0.02 + lift,
            heaveH,
            sag,
            hemY: rimTopY - 0.015 + lift
        };
        const tarpGeo = buildTiedTarpGeometry(THREE, halfW, halfL, cfg);
        const tarpMesh = new THREE.Mesh(tarpGeo, patchedTarpMat);
        tarpMesh.position.set(0, 0, bedZ);
        st.add(tarpMesh);

        // One extra raised mismatched canvas corner flap patch on starboard rear for 3D depth
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.44), patchFlapMat);
        flap.position.set(0.46, tarpSurfaceY(0.42, 0.36, cfg) + 0.014, bedZ + 0.38);
        flap.rotation.z = -0.10 - heaveH * 0.4;
        flap.rotation.y = 0.08;
        st.add(flap);

        // Braided sisal rope lashings hugging tightly over the tarp down to side cleats
        for (const vOff of [-0.58, 0.0, 0.58]) {
            const zPos = bedZ + vOff * halfL;
            const pts = [
                [-(halfW + 0.045), bedFloorY + 0.08, zPos],
                [-(halfW + 0.045), cfg.hemY + 0.006, zPos],
                [-halfW * 0.65, tarpSurfaceY(-0.65, vOff, cfg) + 0.020, zPos],
                [-halfW * 0.25, tarpSurfaceY(-0.25, vOff, cfg) + 0.022, zPos],
                [0, tarpSurfaceY(0, vOff, cfg) + 0.024, zPos],
                [halfW * 0.25, tarpSurfaceY(0.25, vOff, cfg) + 0.022, zPos],
                [halfW * 0.65, tarpSurfaceY(0.65, vOff, cfg) + 0.020, zPos],
                [halfW + 0.045, cfg.hemY + 0.006, zPos],
                [halfW + 0.045, bedFloorY + 0.08, zPos]
            ];
            for (let i = 0; i < pts.length - 1; i++) {
                st.add(buildStraightRope(THREE, pts[i], pts[i + 1], ropeMat, 0.024));
            }
        }

        // Diagonal criss-cross tie-down ropes (signature tied-load silhouette!)
        const xRopes = [
            [[-0.90, -0.58], [0.90, 0.58]],
            [[0.90, -0.58], [-0.90, 0.58]]
        ];
        for (const [[u0, v0], [u1, v1]] of xRopes) {
            const pts = [];
            const steps = 6;
            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                const u = u0 + (u1 - u0) * t;
                const v = v0 + (v1 - v0) * t;
                pts.push([u * halfW, tarpSurfaceY(u, v, cfg) + 0.022, bedZ + v * halfL]);
            }
            for (let i = 0; i < pts.length - 1; i++) {
                st.add(buildStraightRope(THREE, pts[i], pts[i + 1], ropeMat, 0.020));
            }
        }

        // Taut straight perimeter hem rope hugging all 4 tarp skirt edges (zero corner bowing!)
        const hemY = cfg.hemY + 0.008;
        const hx = halfW + 0.048;
        const hz0 = bedZ - halfL - 0.042;
        const hz1 = bedZ + halfL + 0.042;
        st.add(buildStraightRope(THREE, [-hx, hemY, hz0], [hx, hemY, hz0], ropeMat, 0.020));
        st.add(buildStraightRope(THREE, [hx, hemY, hz0], [hx, hemY, hz1], ropeMat, 0.020));
        st.add(buildStraightRope(THREE, [hx, hemY, hz1], [-hx, hemY, hz1], ropeMat, 0.020));
        st.add(buildStraightRope(THREE, [-hx, hemY, hz1], [-hx, hemY, hz0], ropeMat, 0.020));

        // Thin blue Cherenkovite seam escaping cleanly beneath the lifted tarp hem ONLY as bin fills!
        if (glowMat && leakH > 0) {
            const seamY = rimTopY + lift * 0.56;
            // Inner recessed glow band sitting inside the lifted gap
            const glowCore = new THREE.Mesh(
                new THREE.BoxGeometry(bedW, Math.max(0.036, leakH), bedLen),
                glowMat
            );
            glowCore.position.set(0, seamY, bedZ);
            st.add(glowCore);

            // Crisp thin luminous blue line peeking just outside the rim beneath the hem so
            // it reads cleanly from all 16 facings at the 50-deg oblique camera!
            for (const side of [-1, 1]) {
                const line = new THREE.Mesh(new THREE.BoxGeometry(0.095, leakH, bedLen + 0.10), glowMat);
                line.position.set(side * (bedW * 0.5 + 0.088), seamY, bedZ);
                st.add(line);
            }
            const rearLine = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.12, leakH, 0.095), glowMat);
            rearLine.position.set(0, seamY, bedZ + bedLen * 0.5 + 0.082);
            st.add(rearLine);
            const frontLine = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.10, leakH, 0.07), glowMat);
            frontLine.position.set(0, seamY, bedZ - bedLen * 0.5 - 0.068);
            st.add(frontLine);

            // Tiny crisp Cherenkovite crystal tips just barely peeking under the lifted hem corners
            for (let c = 0; c < edgeCrystals; c++) {
                const side = c % 2 === 0 ? -1 : 1;
                const cz = bedZ - 0.52 + (c / Math.max(1, edgeCrystals - 1)) * 1.18;
                const tip = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.082, 0),
                    c % 3 === 0 ? cherenkBright : (c % 3 === 1 ? cherenkMid : cherenkRich)
                );
                tip.position.set(side * (bedW * 0.5 + 0.105), seamY + 0.008, cz);
                tip.rotation.set(0.4, c * 0.8, 0.3);
                st.add(tip);
            }
        }
    };

    // Stage 0 (empty: idle / move / fire / death / cameo): tight low tarp, ZERO blue leak!
    buildTarpStage({ lift: 0.00, heaveH: 0.05, sag: 0.010, glowMat: null, leakH: 0, edgeCrystals: 0 });
    // Stage 1 (harvest 0 — starting to fill): thin dim blue line peeking right under lifted hem
    buildTarpStage({ lift: 0.060, heaveH: 0.12, sag: 0.008, glowMat: cherenkDim, leakH: 0.048, edgeCrystals: 0 });
    // Stage 2 (harvest 1 — half full): crisp thin vivid blue line escaping beneath tied hem
    buildTarpStage({ lift: 0.105, heaveH: 0.19, sag: 0.005, glowMat: cherenkMid, leakH: 0.068, edgeCrystals: 2 });
    // Stage 3 (harvest 2 — nearly full): taut low angular heave + crisp glowing blue/violet seam line
    buildTarpStage({ lift: 0.150, heaveH: 0.27, sag: 0.003, glowMat: cherenkBright, leakH: 0.088, edgeCrystals: 4 });

    const setCargoStage = (idx) => {
        const clamped = Math.max(0, Math.min(cargoStages.length - 1, idx));
        for (let i = 0; i < cargoStages.length; i++) {
            cargoStages[i].visible = (i === clamped);
        }
    };

    // Default visible state = empty (stage 0)
    setCargoStage(0);

    return {
        root,
        layers: { hull, cargo },
        markers: {
            muzzles: [new THREE.Vector3(0, 0.42, -3.12)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 1 ? treadMatB : treadMatA;
                for (const m of tireMeshes) m.material = mat;
                for (const wg of wheelGroups) {
                    wg.rotation.x = (colIdx % 2) * 0.44;
                }

                const isHarvest = colIdx >= 2;
                if (isHarvest) {
                    const hStep = (colIdx - 2) % 3;
                    // Distinct non-periodic rotation across 3 harvest frames (5-bar reel)
                    reelPivot.rotation.x = hStep * 0.52;
                    // Scoop dips in (0), gathers level (1), curls upward slightly (2)
                    loaderPivot.rotation.x = [0.09, -0.02, -0.10][hStep];
                    for (let i = 0; i < sparkFrames.length; i++) {
                        sparkFrames[i].visible = (i === hStep);
                    }
                } else {
                    reelPivot.rotation.x = 0;
                    loaderPivot.rotation.x = 0;
                    for (const sg of sparkFrames) sg.visible = false;
                    // Keep tarp sealed with ZERO blue leak in idle/move/fire/death/cameo
                    // (render-hd-units.mjs calls cargo(2) before hull(0/1) for non-harvest frames).
                    setCargoStage(0);
                }
            } else if (layerName === "cargo") {
                setCargoStage(colIdx);
            }
        }
    };
}
