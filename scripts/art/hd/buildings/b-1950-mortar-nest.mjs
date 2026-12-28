/**
 * Faction B 1950s NALF Mortar Nest (GB-W27, sprite id `b-1950-mortar-nest`, 1x1 tiles).
 * Real-world inspiration: 82 mm and 120 mm desert-war infantry mortars (1947-1956).
 * - Excavated sandy-earth round pit (no concrete slab) bounded cleanly inside the
 *   1x1 footprint (`zScaleGroup` with `Z_DEPTH_SCALE`, `headroomTiles: 0.6`).
 * - Round parapet lined with alternating sandstone/limestone boulders and khaki
 *   burlap sandbags, with a low timber-duckboard crew entry gap on the NW side.
 * - Centrepiece high-angle smoothbore mortar on a ribbed stamped-steel baseplate
 *   with ball-socket mount, A-frame folding bipod legs, brass elevation/traverse
 *   screws, collar clamp, optical quadrant sight, and flared muzzle lip.
 * - Two open slatted wooden shell crates (olive HE bombs with brass noses and pale
 *   smoke/flare bombs), a loose shell, and a small hurricane lantern.
 * - Perforated burlap desert camouflage net half pulled back over crooked rear
 *   timber stakes so the mortar and open ammo boxes stay fully readable.
 * - Hollow/targeted `markTeam` accents: crimson cloth tag draped over the front
 *   sandbag lip, stencilled bands on both ammo crates, and a small folded net tie.
 * - Manual mortar works without power (lantern goes dark in `unpowered`); `active`
 *   recoils along the tube axis with an upward amber flash and rising smoke puffs.
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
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

function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

function createPitEarthMaterial(THREE, seed = 2701) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#9C845C";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 24; i++) {
        ctx.fillStyle = rng() > 0.45 ? "rgba(182,158,116,0.20)" : "rgba(112,88,58,0.20)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 34, 10 + rng() * 24, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }

    const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 16, size * 0.5, size * 0.5, size * 0.37);
    grad.addColorStop(0, "rgba(58,44,30,0.88)");
    grad.addColorStop(0.56, "rgba(84,66,44,0.56)");
    grad.addColorStop(1, "rgba(156,132,92,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1400; i++) {
        const d = (rng() - 0.5) * 44;
        ctx.fillStyle = `rgba(${clampByte(140 + d)},${clampByte(116 + d)},${clampByte(82 + d)},0.30)`;
        ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 2, 1 + rng() * 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0.02 });
}

function createCamoNetMaterial(THREE, seed = 2705) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(84,70,46,0.90)";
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

    const palette = ["#8C7B50", "#6B643E", "#A69060", "#595234", "#7C6C46"];
    for (let i = 0; i < 210; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
        const w = 12 + rng() * 22;
        const h = 7 + rng() * 14;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
    }

    ctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 24; i++) {
        const x = 18 + rng() * (size - 36);
        const y = 18 + rng() * (size - 36);
        const r = 8 + rng() * 11;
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
        roughness: 0.95,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function addRod(THREE, parent, from, to, radius, mat, segs = 6) {
    const start = new THREE.Vector3(from[0], from[1], from[2]);
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 1e-4) return null;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
}

function addBrushClump(THREE, parent, x, y, z, twigMat, scrubMat, seed) {
    const rng = seededRng(seed);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + rng() * 0.5;
        const len = 0.09 + rng() * 0.06;
        const tip = [Math.cos(ang) * len * 0.72, 0.04 + rng() * 0.05, Math.sin(ang) * len * 0.72];
        addRod(THREE, g, [0, 0, 0], tip, 0.006, twigMat, 5);
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.026 + rng() * 0.012, 0), scrubMat);
        tuft.position.set(tip[0] * 0.85, tip[1], tip[2] * 0.85);
        tuft.scale.set(1.2, 0.55, 0.9);
        g.add(tuft);
    }
    parent.add(g);
}

function createNetPatch(THREE, width, depth, sag, mat, seed) {
    const geo = new THREE.PlaneGeometry(width, depth, 7, 5);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const rng = seededRng(seed);
    for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i) / (width * 0.5);
        const nz = pos.getZ(i) / (depth * 0.5);
        const edge = Math.max(Math.abs(nx), Math.abs(nz));
        const dip = -sag * (1 - edge * edge);
        const fold = Math.sin((nx + 1) * Math.PI * 2.2) * 0.014;
        pos.setY(i, dip + fold + (rng() - 0.5) * 0.014);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function addMortarBomb(THREE, parent, x, y, z, bodyMat, noseMat, finMat, tiltX = 0, tiltZ = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(tiltX, 0, tiltZ);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.015, 0.056, 7), bodyMat);
    body.position.y = 0.040;
    g.add(body);

    const ogive = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.028, 7), noseMat);
    ogive.position.y = 0.080;
    g.add(ogive);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.024, 6), finMat);
    tail.position.y = 0.006;
    g.add(tail);

    for (let k = 0; k < 2; k++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.016, 0.004), finMat);
        fin.position.y = 0.008;
        fin.rotation.y = k * Math.PI * 0.5;
        g.add(fin);
    }
    parent.add(g);
    return g;
}

function addOpenShellCrate(THREE, parent, x, y, z, rotY, woodMat, darkInMat, teamMat, markTeam, isSmoke, mats) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const w = 0.165;
    const h = 0.072;
    const d = 0.105;
    const wall = 0.011;

    // Floor + hollow interior
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, wall, d), woodMat);
    floor.position.y = wall * 0.5;
    g.add(floor);
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(w - wall * 2.1, h * 0.52, d - wall * 2.1), darkInMat);
    cavity.position.y = h * 0.30;
    g.add(cavity);

    for (const sz of [-d * 0.5 + wall * 0.5, d * 0.5 - wall * 0.5]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(w, h, wall), woodMat);
        side.position.set(0, h * 0.5, sz);
        g.add(side);
    }
    for (const sx of [-w * 0.5 + wall * 0.5, w * 0.5 - wall * 0.5]) {
        const end = new THREE.Mesh(new THREE.BoxGeometry(wall, h, d - wall * 2), woodMat);
        end.position.set(sx, h * 0.5, 0);
        g.add(end);
    }

    // Targeted team-colour identification stripe along crate lip
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.018, d + 0.004), teamMat);
    stripe.position.y = h * 0.68;
    markTeam(stripe);
    g.add(stripe);

    // Propped-open wooden lid leaned neatly behind crate
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w, 0.009, d * 0.92), woodMat);
    lid.position.set(0, h + 0.030, -d * 0.58);
    lid.rotation.x = 1.18;
    g.add(lid);

    // Shells standing inside
    const count = isSmoke ? 3 : 4;
    const bodyM = isSmoke ? mats.smokeWhite : mats.shellOlive;
    const noseM = isSmoke ? mats.teamBand : mats.brass;
    for (let i = 0; i < count; i++) {
        const ox = ((i / (count - 1)) - 0.5) * (w - 0.056);
        const oz = (i % 2 === 0 ? -1 : 1) * 0.014;
        addMortarBomb(THREE, g, ox, 0.022, oz, bodyM, noseM, mats.darkSteel, 0.06, (i % 2 === 0 ? -1 : 1) * 0.05);
    }

    parent.add(g);
    return g;
}

function createMortarScaffoldGroup(THREE, timberMat, ropeMat, sandbagMat) {
    const scaffold = new THREE.Group();
    const posts = [
        [-0.36, -0.34],
        [0.36, -0.34],
        [-0.36, 0.34],
        [0.36, 0.34]
    ];
    for (const [px, pz] of posts) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.44, 6), timberMat);
        stake.position.set(px, 0.24, pz);
        scaffold.add(stake);
    }
    addRod(THREE, scaffold, [-0.36, 0.34, -0.34], [0.36, 0.34, -0.34], 0.010, ropeMat);
    addRod(THREE, scaffold, [-0.36, 0.34, 0.34], [0.36, 0.34, 0.34], 0.010, ropeMat);
    addRod(THREE, scaffold, [-0.36, 0.34, -0.34], [-0.36, 0.34, 0.34], 0.010, ropeMat);
    addRod(THREE, scaffold, [0.36, 0.34, -0.34], [0.36, 0.34, 0.34], 0.010, ropeMat);

    // Unpacked sandbags & rope coil waiting beside dug pit
    for (let i = 0; i < 3; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.09), sandbagMat);
        bag.position.set(-0.12 + i * 0.04, 0.06 + i * 0.052, 0.06);
        bag.rotation.y = 0.28 * i;
        scaffold.add(bag);
    }
    return scaffold;
}

function createMortarRubbleGroup(THREE, materials, seed = 2740) {
    const rubble = new THREE.Group();
    const rng = seededRng(seed);
    const ashMat = new THREE.MeshStandardMaterial({ color: "#1A1714", roughness: 1.0, metalness: 0.0 });
    const sandbagChar = materials.createArmorMaterial("#685A44", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const woodChar = materials.createArmorMaterial("#483726", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
    const steelChar = materials.createMetalMaterial("#2B2624", { seed: seed + 3, roughness: 0.85, metalness: 0.45 });
    const tornNet = materials.createArmorMaterial("#5C5239", { seed: seed + 4, seamCount: 1, rivetDensity: 0.0 });

    const crater = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.032, 12), ashMat);
    crater.position.set(0, 0.038, 0.0);
    rubble.add(crater);

    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + rng() * 0.25;
        const r = 0.23 + rng() * 0.11;
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.08), sandbagChar);
        bag.position.set(Math.cos(a) * r, 0.058 + rng() * 0.03, Math.sin(a) * r);
        bag.rotation.set((rng() - 0.5) * 0.5, rng() * Math.PI, (rng() - 0.5) * 0.5);
        rubble.add(bag);
    }

    // Tipped steel baseplate & fallen bent mortar tube
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.025, 8), steelChar);
    plate.position.set(-0.04, 0.068, 0.02);
    plate.rotation.set(0.28, 0.3, -0.22);
    rubble.add(plate);

    const bentTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.40, 8), steelChar);
    bentTube.position.set(0.08, 0.095, 0.10);
    bentTube.rotation.set(Math.PI * 0.44, 0.48, 0.26);
    rubble.add(bentTube);

    // Splintered crate slats & slumped net scrap
    for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.015, 0.032), woodChar);
        slat.position.set(0.16 - i * 0.07, 0.055 + i * 0.012, -0.14 + i * 0.06);
        slat.rotation.set(0.1, rng() * Math.PI, 0.2);
        rubble.add(slat);
    }
    const scrap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.18), tornNet);
    scrap.position.set(-0.14, 0.062, -0.16);
    scrap.rotation.set(0.12, 0.5, -0.18);
    rubble.add(scrap);

    rubble.visible = false;
    return rubble;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const earthMat = createPitEarthMaterial(THREE, 2701);
    const rimSoilMat = new THREE.MeshStandardMaterial({ color: "#786446", roughness: 0.98, metalness: 0.0 });
    const stoneA = materials.createArmorMaterial("#A99878", { seed: 2702, seamCount: 2, rivetDensity: 0.02, roughness: 0.94 });
    const stoneB = materials.createArmorMaterial("#87785C", { seed: 2703, seamCount: 2, rivetDensity: 0.02, roughness: 0.95 });
    const sandbagMat = materials.createArmorMaterial("#A6936F", { seed: 2704, seamCount: 2, rivetDensity: 0.02, roughness: 0.94 });
    const camoNetMat = createCamoNetMaterial(THREE, 2705);
    const woodMat = materials.createArmorMaterial("#8B6944", { seed: 2706, seamCount: 2, rivetDensity: 0.04, roughness: 0.88 });
    const darkCavity = new THREE.MeshStandardMaterial({ color: "#2D2216", roughness: 0.98, metalness: 0.0 });
    const timberMat = materials.createArmorMaterial("#684B2E", { seed: 2707, seamCount: 2, rivetDensity: 0.03, roughness: 0.90 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9C8356", roughness: 0.96, metalness: 0.02 });
    const twigMat = new THREE.MeshStandardMaterial({ color: "#5C462C", roughness: 0.96, metalness: 0.02 });
    const scrubMat = new THREE.MeshStandardMaterial({ color: "#6F6D46", roughness: 0.95, metalness: 0.0 });

    const mortarOlive = materials.createArmorMaterial("#737956", { seed: 2708, seamCount: 2, rivetDensity: 0.30, roughness: 0.56, metalness: 0.32 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2D3238", { seed: 2709, roughness: 0.46, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#5E6670", { seed: 2710, roughness: 0.40, metalness: 0.76 });
    const brass = materials.createMetalMaterial("#C8A85A", { seed: 2711, roughness: 0.32, metalness: 0.80 });
    const lensMat = materials.createGlassMaterial("#6B93AB");
    const shellOlive = materials.createArmorMaterial("#636D47", { seed: 2712, seamCount: 1, rivetDensity: 0.08 });
    const smokeWhite = materials.createArmorMaterial("#CECDC0", { seed: 2713, seamCount: 1, rivetDensity: 0.04 });

    const teamHex = pal.crimsonPrimary || pal.accent || "#B83B2E";
    const teamBand = materials.createArmorMaterial(teamHex, { seed: 2714, seamCount: 1, rivetDensity: 0.08 });
    const teamCloth = new THREE.MeshStandardMaterial({ color: teamHex, roughness: 0.90, metalness: 0.04, side: THREE.DoubleSide });

    const lanternGlow = materials.createEmissiveMaterial("#FFB84D", 1.5);
    const flashOuterMat = materials.createEmissiveMaterial("#F26E1A", 2.3);
    const flashCoreMat = materials.createEmissiveMaterial("#FFE47E", 2.7);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#E4D8C0",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.62
    });
    const emissiveMats = [lanternGlow];
    const baseEmissiveIntensities = [1.5];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // --- 1. Organic Excavated Sandy-Earth Base (stays visible in build & destroyed) ---
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.036, 16), earthMat);
    pad.position.set(0, 0.018, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const floorRim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.028, 6, 16), rimSoilMat);
    floorRim.rotation.x = Math.PI * 0.5;
    floorRim.scale.set(1, 1, 0.36);
    floorRim.position.set(0, 0.030, 0);
    zScaleGroup.add(floorRim);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Duckboard wooden slat step inside NW crew gap
    for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.024), woodMat);
        slat.position.set(-0.22, 0.042, -0.22 + i * 0.032);
        slat.rotation.y = 0.72;
        body.add(slat);
    }

    // --- 2. Round Stone-and-Sandbag Parapet Wall (NW entry gap open) ---
    const rng = seededRng(2720);
    const segCount = 14;
    for (let i = 0; i < segCount; i++) {
        if (i === 9) continue; // open NW crew entry
        const a = (i / segCount) * Math.PI * 2;
        const rx = 0.33 + (rng() - 0.5) * 0.016;
        const rz = 0.33 + (rng() - 0.5) * 0.016;
        const cx = Math.sin(a) * rx;
        const cz = Math.cos(a) * rz;

        // Lower ring: dry-stacked rough sandstone/limestone boulders
        const rockR = 0.068 + (rng() * 0.016);
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(rockR, 0),
            i % 2 === 0 ? stoneA : stoneB
        );
        rock.scale.set(1.22, 0.76, 0.96);
        rock.position.set(cx, 0.072 + rng() * 0.014, cz);
        rock.rotation.set((rng() - 0.5) * 0.4, a + rng() * 0.4, (rng() - 0.5) * 0.3);
        body.add(rock);

        // Upper ring: khaki burlap sandbags (higher along back/flanks, lower on south lip)
        if (i !== 8 && i !== 10) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.068, 0.095), sandbagMat);
            const yBag = i === 0 || i === 1 || i === 13 ? 0.128 : 0.146;
            bag.position.set(cx * 0.98, yBag, cz * 0.98);
            bag.rotation.y = a + (rng() - 0.5) * 0.08;
            bag.rotation.z = (rng() - 0.5) * 0.07;
            body.add(bag);
        }
        // Occasional third-course corner sandbag on north/east arc for organic silhouette
        if (i >= 4 && i <= 7 && i % 2 === 0) {
            const capBag = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.060, 0.088), sandbagMat);
            capBag.position.set(cx * 0.96, 0.205, cz * 0.96);
            capBag.rotation.y = a + 0.12;
            body.add(capBag);
        }
    }

    // Team-coloured cloth marker rag draped neatly over the south-west front sandbag
    const clothRag = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.074, 0.104), teamCloth);
    clothRag.position.set(-0.15, 0.128, 0.31);
    clothRag.rotation.y = -0.44;
    markTeam(clothRag);
    body.add(clothRag);

    // Sparse desert scrub tufts around outer rocks
    addBrushClump(THREE, body, 0.35, 0.06, -0.22, twigMat, scrubMat, 2721);
    addBrushClump(THREE, body, -0.35, 0.06, 0.18, twigMat, scrubMat, 2722);
    addBrushClump(THREE, body, 0.22, 0.06, 0.33, twigMat, scrubMat, 2723);

    // --- 3. Centrepiece 82/120 mm Infantry Mortar on Ribbed Baseplate ---
    const mortarGroup = new THREE.Group();
    mortarGroup.position.set(-0.02, 0.036, 0.01);
    body.add(mortarGroup);

    // Ribbed round/octagonal stamped-steel baseplate sunk flush into pit earth
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.138, 0.028, 8), darkSteel);
    basePlate.position.set(0, 0.014, -0.02);
    mortarGroup.add(basePlate);
    for (let k = 0; k < 4; k++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.022), gunSteel);
        rib.position.set(0, 0.030, -0.02);
        rib.rotation.y = (k / 4) * Math.PI;
        mortarGroup.add(rib);
    }
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), gunSteel);
    socket.position.set(0, 0.038, -0.02);
    mortarGroup.add(socket);

    // Rotating traverse assembly around the baseplate socket
    const traversePivot = new THREE.Group();
    traversePivot.position.set(0, 0.038, -0.02);
    traversePivot.rotation.y = 0.26; // aim SE across parapet
    mortarGroup.add(traversePivot);

    // High-angle smoothbore tube (~62 deg elevation from horizontal -> tilt forward +0.46 rad from +Y)
    const tubePivot = new THREE.Group();
    tubePivot.rotation.x = 0.46;
    traversePivot.add(tubePivot);

    const tubeSlide = new THREE.Group();
    tubePivot.add(tubeSlide);

    // Breech cup + main barrel + brass reinforcing ring + flared muzzle collar
    const breech = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.085, 10), darkSteel);
    breech.position.y = 0.042;
    tubeSlide.add(breech);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.038, 0.44, 10), mortarOlive);
    tube.position.y = 0.28;
    tubeSlide.add(tube);

    const brassBand = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.026, 10), brass);
    brassBand.position.y = 0.36;
    tubeSlide.add(brassBand);

    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.042, 10), gunSteel);
    clamp.position.y = 0.28;
    tubeSlide.add(clamp);

    const muzzleLip = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.033, 0.040, 10), darkSteel);
    muzzleLip.position.y = 0.50;
    tubeSlide.add(muzzleLip);

    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.020, 8), new THREE.MeshBasicMaterial({ color: "#0B0B0D" }));
    bore.position.y = 0.514;
    tubeSlide.add(bore);

    // Compact optical quadrant sight mounted on clamp bracket
    const sightArm = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.020, 0.026), gunSteel);
    sightArm.position.set(-0.052, 0.29, 0.0);
    tubeSlide.add(sightArm);
    const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.032), brass);
    sightBox.position.set(-0.068, 0.31, 0.0);
    tubeSlide.add(sightBox);
    const sightLens = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.020, 0.008), lensMat);
    sightLens.position.set(-0.068, 0.315, 0.017);
    tubeSlide.add(sightLens);

    // Upward muzzle flash (hidden unless firing frame of `active`)
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.53, 0);
    flashGroup.visible = false;
    tubeSlide.add(flashGroup);

    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.24, 7), flashOuterMat);
    fOuter.position.y = 0.11;
    flashGroup.add(fOuter);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.15, 6), flashCoreMat);
    fCore.position.y = 0.07;
    flashGroup.add(fCore);

    // Bipod legs anchored squarely from collar world-offset down to pit floor
    const collarY = 0.28 * Math.cos(0.46);
    const collarZ = 0.28 * Math.sin(0.46);
    for (const sx of [-1, 1]) {
        addRod(THREE, traversePivot, [sx * 0.034, collarY, collarZ], [sx * 0.155, -0.002, collarZ + 0.07], 0.012, darkSteel, 6);
        // Spiked ground shoe
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.016, 0.038), gunSteel);
        foot.position.set(sx * 0.155, 0.004, collarZ + 0.07);
        traversePivot.add(foot);
    }
    // Cross-chain / brass elevation screw bar connecting bipod legs
    addRod(THREE, traversePivot, [-0.10, collarY * 0.42, collarZ + 0.04], [0.10, collarY * 0.42, collarZ + 0.04], 0.007, brass, 5);
    addRod(THREE, traversePivot, [0, collarY * 0.42, collarZ + 0.04], [0, collarY, collarZ], 0.009, brass, 6);

    // Rising propellant smoke puffs above muzzle (only in `active`)
    const smokePuffs = [];
    for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068 + i * 0.014, 0), smokeMat);
        puff.visible = false;
        body.add(puff);
        smokePuffs.push(puff);
    }

    // --- 4. Open Slatted Wooden Shell Crates (HE + Smoke/Flare) & Loose Bomb ---
    const bombMats = { shellOlive, smokeWhite, brass, darkSteel, teamBand };
    addOpenShellCrate(THREE, body, 0.16, 0.036, -0.14, -0.62, woodMat, darkCavity, teamBand, markTeam, false, bombMats);
    addOpenShellCrate(THREE, body, 0.21, 0.036, 0.09, -1.24, woodMat, darkCavity, teamBand, markTeam, true, bombMats);

    // One loose HE bomb laid beside the baseplate ready to drop
    addMortarBomb(THREE, body, -0.15, 0.056, 0.12, shellOlive, brass, darkSteel, Math.PI * 0.48, 0.35);

    // --- 5. Small Pit Hurricane Lantern (dark in `unpowered`) ---
    const lx = -0.18;
    const lz = -0.02;
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.028, 7), darkSteel);
    lBase.position.set(lx, 0.050, lz);
    body.add(lBase);
    const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.020, 0.046, 7), lanternGlow);
    lGlass.position.set(lx, 0.086, lz);
    body.add(lGlass);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.026, 7), darkSteel);
    lCap.position.set(lx, 0.120, lz);
    body.add(lCap);

    // --- 6. Crooked Timber Stakes & Camouflage Net Half Pulled Back (rear arc) ---
    for (const [px, pz, ph, rz] of [
        [-0.27, -0.19, 0.41, 0.08],
        [-0.02, -0.32, 0.44, -0.04],
        [0.24, -0.20, 0.39, -0.08]
    ]) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.020, ph, 6), timberMat);
        stake.position.set(px, ph * 0.5 + 0.04, pz);
        stake.rotation.z = rz;
        body.add(stake);
    }
    addRod(THREE, body, [-0.26, 0.42, -0.19], [0.23, 0.40, -0.20], 0.013, timberMat);
    addRod(THREE, body, [-0.02, 0.45, -0.32], [-0.02, 0.41, -0.19], 0.011, ropeMat);

    const rearNetPivot = new THREE.Group();
    rearNetPivot.position.set(-0.01, 0.43, -0.20);
    body.add(rearNetPivot);

    // Half-pulled-back net bunched neatly over the north arc so the mortar stays crisp & open
    const pulledNet = createNetPatch(THREE, 0.54, 0.25, 0.032, camoNetMat, 2730);
    pulledNet.position.set(0.0, 0.01, -0.09);
    pulledNet.rotation.x = -0.24;
    rearNetPivot.add(pulledNet);

    // Bunched fold edge showing it was rolled back
    const netRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.48, 8), camoNetMat);
    netRoll.rotation.z = Math.PI * 0.5;
    netRoll.position.set(0.0, 0.008, 0.02);
    rearNetPivot.add(netRoll);

    // Tiny team-coloured corner ribbon tied to the net stake
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.026, 0.010), teamCloth);
    ribbon.position.set(0.23, 0.36, -0.19);
    ribbon.rotation.z = -0.22;
    markTeam(ribbon);
    body.add(ribbon);

    // --- 7. Scaffold, Damage Scorches, & Cratered Rubble ---
    const scaffold = createMortarScaffoldGroup(THREE, timberMat, ropeMat, sandbagMat);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.20, 0.14, 0.16, 0.085, false],
        [0.21, 0.14, -0.14, 0.085, false],
        [0.14, 0.13, 0.20, 0.10, true],
        [-0.18, 0.14, -0.16, 0.095, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createMortarRubbleGroup(THREE, materials, 2740);
    zScaleGroup.add(rubble);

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
                        const inEarlyBuild = mode === "build" && t < 0.86;

                        // Defaults
                        traversePivot.rotation.y = 0.26;
                        mortarGroup.rotation.set(0, 0, 0);
                        tubeSlide.position.y = 0;
                        rearNetPivot.rotation.set(0, 0, 0);
                        flashGroup.visible = false;
                        for (const p of smokePuffs) p.visible = false;

                        if (mode === "active" && !inEarlyBuild) {
                            traversePivot.rotation.y = 0.26 + Math.sin(t * Math.PI * 2) * 0.14;
                            lanternGlow.emissiveIntensity = 1.6;
                            if (f === 2) {
                                tubeSlide.position.y = -0.045;
                                flashGroup.visible = true;
                                smokePuffs[0].visible = true;
                                smokePuffs[0].position.set(0.05, 0.56, 0.22);
                                smokePuffs[0].scale.set(0.95, 0.85, 0.95);
                            } else if (f === 3) {
                                tubeSlide.position.y = -0.022;
                                smokePuffs[0].visible = true;
                                smokePuffs[0].position.set(0.07, 0.64, 0.26);
                                smokePuffs[0].scale.set(1.25, 1.05, 1.2);
                                smokePuffs[1].visible = true;
                                smokePuffs[1].position.set(0.03, 0.54, 0.21);
                                smokePuffs[1].scale.set(0.9, 0.8, 0.9);
                            } else if (f === 4) {
                                smokePuffs[1].visible = true;
                                smokePuffs[1].position.set(0.09, 0.72, 0.29);
                                smokePuffs[1].scale.set(1.15, 0.9, 1.1);
                                smokePuffs[2].visible = true;
                                smokePuffs[2].position.set(0.04, 0.60, 0.24);
                                smokePuffs[2].scale.set(0.75, 0.7, 0.75);
                            }
                        } else if (mode === "idle") {
                            rearNetPivot.rotation.x = Math.sin(t * Math.PI * 2) * 0.04;
                            lanternGlow.emissiveIntensity = 1.45;
                        } else if (mode === "damaged") {
                            rearNetPivot.rotation.set(0.28, -0.10, -0.12);
                            lanternGlow.emissiveIntensity = 0.8;
                        } else if (mode === "critical") {
                            rearNetPivot.rotation.set(0.46, 0.14, 0.18);
                            mortarGroup.rotation.set(0.10, 0, -0.08);
                            lanternGlow.emissiveIntensity = 0.25;
                        } else {
                            // unpowered / build: lantern dark, manual mortar remains ready
                            lanternGlow.emissiveIntensity = 0.0;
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
