/**
 * Faction B 1950s NALF Log and Earth Bunker (GB-W28, sprite id `b-1950-log-bunker`, 1x1 tiles).
 * Real-world inspiration: concealed log-and-earth field bunkers of Korea and Indochina (1947-1956).
 * Distinct silhouette vs UNCC hexagonal concrete pillbox and GEC chamfered granite/ivory casemate:
 * - Low, wide organic mound of packed earth and brushwood built directly on the ground
 *   (NO concrete slab), strictly bounded inside `zScaleGroup` (`headroomTiles: 0.5`).
 * - Roof of thick peeled tree-trunk logs laid front-to-back so the round sawn buff-tan log
 *   ends project cleanly along the south brow beneath the heaped soil cap.
 * - Long dark horizontal firing slit at ground level flanked by vertical timber posts and
 *   a low sandbag sill, hiding three rifle/LMG muzzles (barrels peer out slightly; alternate
 *   amber muzzle flashes & dust puffs in `active`).
 * - Rear sunken timber-revetted crawl trench on the north side with duckboard step, flanking
 *   sandbags, log retaining stakes, and a dim storm lantern (dark in `unpowered`).
 * - Targeted `markTeam` accents: crimson cloth marker rag on front-west sandbag lip, thin
 *   crimson band on the rear crawl-trench lintel, and a small stake ribbon (never solid roof).
 * - Manual garrison stays ready without power; `build` shows dug trench + log frame rising;
 *   `destroyed` collapses into charred snapped logs, blackened crater & scattered sandbags.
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

function createEarthPadMaterial(THREE, seed = 2801) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#8C7450";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 28; i++) {
        ctx.fillStyle = rng() > 0.45 ? "rgba(154,128,88,0.22)" : "rgba(76,58,36,0.26)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 34, 10 + rng() * 22, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1400; i++) {
        const d = (rng() - 0.5) * 44;
        ctx.fillStyle = `rgba(${clampByte(126 + d)},${clampByte(102 + d)},${clampByte(70 + d)},0.30)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.98, metalness: 0.02 });
}

function addRod(THREE, parent, from, to, radius, mat, segs = 5) {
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

function addBrushClump(THREE, parent, x, y, z, twigMat, scrubMat, seed, scale = 1.0) {
    const rng = seededRng(seed);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + rng() * 0.55;
        const len = (0.09 + rng() * 0.07) * scale;
        const tip = [
            Math.cos(ang) * len * 0.78,
            (0.035 + rng() * 0.045) * scale,
            Math.sin(ang) * len * 0.78
        ];
        addRod(THREE, g, [0, 0, 0], tip, 0.006 * scale, twigMat, 5);
        const tuft = new THREE.Mesh(
            new THREE.DodecahedronGeometry((0.028 + rng() * 0.012) * scale, 0),
            scrubMat
        );
        tuft.position.set(tip[0] * 0.85, tip[1], tip[2] * 0.85);
        tuft.scale.set(1.28, 0.48, 0.96);
        g.add(tuft);
    }
    parent.add(g);
}

function createBunkerScaffold(THREE, timberMat, ropeMat, sandbagMat) {
    const scaffold = new THREE.Group();
    const posts = [
        [-0.36, -0.32],
        [0.36, -0.32],
        [-0.36, 0.30],
        [0.36, 0.30]
    ];
    for (const [px, pz] of posts) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 6), timberMat);
        p.position.set(px, 0.19, pz);
        scaffold.add(p);
    }
    addRod(THREE, scaffold, [-0.36, 0.28, -0.32], [0.36, 0.28, -0.32], 0.010, ropeMat);
    addRod(THREE, scaffold, [-0.36, 0.28, 0.30], [0.36, 0.28, 0.30], 0.010, ropeMat);
    addRod(THREE, scaffold, [-0.36, 0.28, -0.32], [-0.36, 0.28, 0.30], 0.010, ropeMat);
    addRod(THREE, scaffold, [0.36, 0.28, -0.32], [0.36, 0.28, 0.30], 0.010, ropeMat);

    // Unstacked peeled logs & spare sandbags ready during construction
    for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.48, 7), timberMat);
        log.rotation.z = Math.PI * 0.5;
        log.position.set(-0.04, 0.06 + i * 0.048, -0.02 + i * 0.06);
        log.rotation.y = 0.08 * (i - 1);
        scaffold.add(log);
    }
    for (let i = 0; i < 2; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.056, 0.09), sandbagMat);
        bag.position.set(0.20, 0.06 + i * 0.052, 0.16);
        bag.rotation.y = 0.3 * i;
        scaffold.add(bag);
    }
    return scaffold;
}

function createBunkerRubble(THREE, materials, seed = 2840) {
    const rubble = new THREE.Group();
    const rng = seededRng(seed);
    const ashMat = new THREE.MeshStandardMaterial({ color: "#191613", roughness: 1.0, metalness: 0.0 });
    const charLog = materials.createArmorMaterial("#3C2D20", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const mudMat = materials.createArmorMaterial("#5A4A35", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
    const bagChar = materials.createArmorMaterial("#635642", { seed: seed + 3, seamCount: 1, rivetDensity: 0.0 });

    const crater = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.032, 12), ashMat);
    crater.position.set(0, 0.036, 0.0);
    rubble.add(crater);

    // Collapsed earth clods around pit rim
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rng() * 0.3;
        const r = 0.22 + rng() * 0.10;
        const clod = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068 + rng() * 0.024, 0), mudMat);
        clod.scale.set(1.2, 0.55, 1.0);
        clod.position.set(Math.cos(a) * r, 0.055, Math.sin(a) * r);
        rubble.add(clod);
    }
    // Snapped charred tree-trunk logs tumbled crosswise
    for (const [lx, ly, lz, ry, rz] of [
        [-0.06, 0.085, 0.04, 0.42, 0.16],
        [0.10, 0.105, -0.04, -0.58, -0.22],
        [-0.02, 0.095, -0.14, 1.18, 0.14],
        [0.04, 0.080, 0.16, 0.12, -0.12]
    ]) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.44, 7), charLog);
        log.position.set(lx, ly, lz);
        log.rotation.set(Math.PI * 0.46, ry, rz);
        rubble.add(log);
    }
    // Burst sandbags
    for (let i = 0; i < 4; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.052, 0.08), bagChar);
        bag.position.set(-0.24 + i * 0.16, 0.06, 0.26 - (i % 2) * 0.06);
        bag.rotation.y = rng() * Math.PI;
        rubble.add(bag);
    }

    rubble.visible = false;
    return rubble;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const earthPadMat = createEarthPadMaterial(THREE, 2801);
    const moundSoil = materials.createArmorMaterial("#6D5A3E", { seed: 2802, seamCount: 2, rivetDensity: 0.02, roughness: 0.98 });
    const moundDark = materials.createArmorMaterial("#584730", { seed: 2803, seamCount: 2, rivetDensity: 0.02, roughness: 0.98 });
    const barkMat = materials.createArmorMaterial("#62452B", { seed: 2804, seamCount: 3, rivetDensity: 0.03, roughness: 0.92 });
    const logEndMat = materials.createArmorMaterial("#B08D60", { seed: 2805, seamCount: 1, rivetDensity: 0.0, roughness: 0.88 });
    const revetMat = materials.createArmorMaterial("#755638", { seed: 2806, seamCount: 2, rivetDensity: 0.03, roughness: 0.90 });
    const sandbagMat = materials.createArmorMaterial("#A6926D", { seed: 2807, seamCount: 2, rivetDensity: 0.02, roughness: 0.94 });
    const slitMat = new THREE.MeshBasicMaterial({ color: "#0D0B09" });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2A2E33", { seed: 2808, roughness: 0.48, metalness: 0.72 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9B8255", roughness: 0.96, metalness: 0.02 });
    const twigMat = new THREE.MeshStandardMaterial({ color: "#574128", roughness: 0.96, metalness: 0.02 });
    const scrubA = new THREE.MeshStandardMaterial({ color: "#686B42", roughness: 0.95, metalness: 0.0 });
    const scrubB = new THREE.MeshStandardMaterial({ color: "#7F7749", roughness: 0.95, metalness: 0.0 });

    const teamHex = pal.crimsonPrimary || pal.accent || "#B83B2E";
    const teamBand = materials.createArmorMaterial(teamHex, { seed: 2809, seamCount: 0, rivetDensity: 0.04 });
    const teamCloth = new THREE.MeshStandardMaterial({ color: teamHex, roughness: 0.90, metalness: 0.04, side: THREE.DoubleSide });

    const lanternGlow = materials.createEmissiveMaterial("#FFB84D", 1.4);
    const flashOuter = materials.createEmissiveMaterial("#F26E1A", 2.4);
    const flashCore = materials.createEmissiveMaterial("#FFE680", 2.8);
    const dustMat = new THREE.MeshStandardMaterial({
        color: "#DFD1B8",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.56
    });
    const emissiveMats = [lanternGlow];
    const baseEmissiveIntensities = [1.4];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // --- 1. Low Irregular Packed-Earth Footprint Base (no concrete slab) ---
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.030, 14), earthPadMat);
    pad.position.set(0, 0.015, 0.0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 2. Timber-Box Bunker Core & Wide Ground-Level Firing Slit (South +Z) ---
    // Solid dark interior cavity behind the slit
    const coreDark = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.34), slitMat);
    coreDark.position.set(0, 0.135, 0.03);
    body.add(coreDark);

    // Thick side earth-and-log cheek walls framing the long embrasure
    for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.38), moundDark);
        cheek.position.set(sx * 0.30, 0.14, 0.02);
        body.add(cheek);
        const cornerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.26, 7), barkMat);
        cornerPost.position.set(sx * 0.26, 0.145, 0.19);
        body.add(cornerPost);
    }
    // Thin vertical timber divider posts inside the long slit (3 firing bays)
    for (const px of [-0.09, 0.09]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.14, 6), revetMat);
        strut.position.set(px, 0.155, 0.19);
        body.add(strut);
    }

    // Low sandbag sill right along the ground-level firing slit
    for (const [bx, bz, ry] of [
        [-0.22, 0.25, 0.14],
        [-0.07, 0.27, -0.04],
        [0.08, 0.27, 0.05],
        [0.23, 0.25, -0.14]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.058, 0.086), sandbagMat);
        bag.position.set(bx, 0.058, bz);
        bag.rotation.y = ry;
        body.add(bag);
    }
    // Small crimson identification rag draped over front-west sandbag lip
    const frontRag = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.064, 0.094), teamCloth);
    frontRag.position.set(-0.21, 0.061, 0.25);
    frontRag.rotation.y = 0.14;
    markTeam(frontRag);
    body.add(frontRag);

    // Three subtle rifle / LMG barrel tips peering through the slit + alternating flashes
    const barrelXs = [-0.175, 0.0, 0.175];
    const flashes = [];
    const dustPuffs = [];
    for (let i = 0; i < barrelXs.length; i++) {
        const bx = barrelXs[i];
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.16, 6), darkSteel);
        barrel.rotation.x = Math.PI * 0.5;
        barrel.position.set(bx, 0.155, 0.22);
        body.add(barrel);

        const fg = new THREE.Group();
        fg.position.set(bx, 0.155, 0.305);
        fg.visible = false;
        body.add(fg);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.14, 6), flashOuter);
        cone.rotation.x = Math.PI * 0.5;
        cone.position.z = 0.06;
        fg.add(cone);
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), flashCore);
        core.position.z = 0.025;
        fg.add(core);
        flashes.push(fg);

        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.048, 0), dustMat);
        puff.position.set(bx, 0.17, 0.34);
        puff.visible = false;
        body.add(puff);
        dustPuffs.push(puff);
    }

    // --- 3. Roof of Peeled Tree-Trunk Logs (exposed round sawn ends on south brow!) ---
    const logCount = 9;
    const logGeo = new THREE.CylinderGeometry(0.038, 0.041, 0.48, 8);
    const endCapGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.012, 8);
    for (let i = 0; i < logCount; i++) {
        const lx = -0.28 + (i / (logCount - 1)) * 0.56;
        const jz = (i % 2 === 0 ? 0.016 : -0.008);
        const jy = (i % 3 === 1 ? 0.006 : 0.0);
        const log = new THREE.Mesh(logGeo, barkMat);
        log.rotation.x = Math.PI * 0.5;
        log.position.set(lx, 0.252 + jy, 0.0 + jz);
        body.add(log);

        const sawnSouth = new THREE.Mesh(endCapGeo, logEndMat);
        sawnSouth.rotation.x = Math.PI * 0.5;
        sawnSouth.position.set(lx, 0.252 + jy, 0.242 + jz);
        body.add(sawnSouth);

        const sawnNorth = new THREE.Mesh(endCapGeo, logEndMat);
        sawnNorth.rotation.x = Math.PI * 0.5;
        sawnNorth.position.set(lx, 0.252 + jy, -0.242 + jz);
        body.add(sawnNorth);
    }

    // Front cross-lintel timber beam tucked tightly beneath the south log row
    const lintelS = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.62, 7), revetMat);
    lintelS.rotation.z = Math.PI * 0.5;
    lintelS.position.set(0, 0.215, 0.195);
    body.add(lintelS);

    // --- 4. Low Earth Mound & Brushwood Camouflage Cap (apex ~0.46 < headroom 0.5!) ---
    const rng = seededRng(2815);
    for (const [mx, my, mz, sx, sy, sz, mat] of [
        [0.0, 0.30, -0.03, 0.34, 0.13, 0.21, moundSoil],
        [-0.20, 0.28, -0.04, 0.19, 0.11, 0.19, moundDark],
        [0.20, 0.28, -0.03, 0.19, 0.11, 0.19, moundDark],
        [-0.30, 0.14, 0.10, 0.14, 0.12, 0.16, moundSoil],
        [0.30, 0.14, 0.10, 0.14, 0.12, 0.16, moundSoil],
        [-0.32, 0.12, -0.10, 0.13, 0.11, 0.15, moundDark],
        [0.32, 0.12, -0.10, 0.13, 0.11, 0.15, moundDark]
    ]) {
        const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), mat);
        lump.scale.set(sx, sy, sz);
        lump.position.set(mx, my, mz);
        lump.rotation.set((rng() - 0.5) * 0.15, rng() * Math.PI, (rng() - 0.5) * 0.15);
        body.add(lump);
    }

    // Scattered brushwood branches and dry scrub clumps across the mound top & flanks
    addBrushClump(THREE, body, -0.14, 0.38, -0.04, twigMat, scrubA, 2821, 1.0);
    addBrushClump(THREE, body, 0.14, 0.38, -0.02, twigMat, scrubB, 2822, 0.96);
    addBrushClump(THREE, body, 0.0, 0.40, -0.10, twigMat, scrubA, 2823, 1.04);
    addBrushClump(THREE, body, -0.28, 0.24, -0.06, twigMat, scrubB, 2824, 0.85);
    addBrushClump(THREE, body, 0.29, 0.24, -0.02, twigMat, scrubA, 2825, 0.85);
    addBrushClump(THREE, body, -0.24, 0.07, 0.28, twigMat, scrubA, 2826, 0.65);
    addBrushClump(THREE, body, 0.26, 0.07, 0.27, twigMat, scrubB, 2827, 0.65);

    // Tiny wooden stake & crimson cloth marker at NE shoulder
    const markerStake = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.28, 5), revetMat);
    markerStake.position.set(0.27, 0.29, -0.20);
    markerStake.rotation.z = -0.12;
    body.add(markerStake);
    const stakeFlag = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.036, 0.010), teamCloth);
    stakeFlag.position.set(0.30, 0.40, -0.20);
    markTeam(stakeFlag);
    body.add(stakeFlag);

    // --- 5. Sunken Rear Crawl Trench (North -Z) with Timber Revetment & Duckboards ---
    const trenchFloor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.020, 0.16), slitMat);
    trenchFloor.position.set(0.0, 0.030, -0.30);
    body.add(trenchFloor);

    // Wooden duckboard slats stepping into the crawl entrance
    for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.026), revetMat);
        slat.position.set(0.0, 0.042, -0.26 - i * 0.038);
        body.add(slat);
    }
    // Flanking timber retaining stakes + sandbags framing the crawlway
    for (const sx of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.20, 6), barkMat);
            st.position.set(sx * 0.16, 0.11, -0.24 - k * 0.09);
            body.add(st);
        }
        const sideBag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.064, 0.18), sandbagMat);
        sideBag.position.set(sx * 0.21, 0.068, -0.28);
        body.add(sideBag);
    }
    // Crimson identification stripe on rear trench lintel beam (visible from rear/sides)
    const rearLintel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.056), teamBand);
    rearLintel.position.set(0.0, 0.215, -0.22);
    markTeam(rearLintel);
    body.add(rearLintel);

    // Small storm lantern inside crawl trench entrance (dark in `unpowered`)
    const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.018, 0.040, 6), lanternGlow);
    lGlass.position.set(0.10, 0.072, -0.29);
    body.add(lGlass);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.020, 6), darkSteel);
    lCap.position.set(0.10, 0.10, -0.29);
    body.add(lCap);

    // --- 6. Scaffold, Damage Scorches, & Collapsed Rubble ---
    const scaffold = createBunkerScaffold(THREE, revetMat, ropeMat, sandbagMat);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.14, 0.36, 0.04, 0.10, false],
        [0.16, 0.34, -0.06, 0.10, false],
        [0.02, 0.38, 0.02, 0.12, true],
        [-0.18, 0.20, 0.18, 0.095, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createBunkerRubble(THREE, materials, 2840);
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

                        for (const fl of flashes) fl.visible = false;
                        for (const dp of dustPuffs) dp.visible = false;
                        stakeFlag.rotation.y = 0;

                        if (mode === "active" && !inEarlyBuild) {
                            lanternGlow.emissiveIntensity = 1.45;
                            stakeFlag.rotation.y = Math.sin(t * Math.PI * 2) * 0.22;
                            // f=2 shows flanks firing; f=4 shows center firing (both visible in proof!)
                            if (f === 2) {
                                flashes[0].visible = true;
                                flashes[2].visible = true;
                                dustPuffs[0].visible = true;
                                dustPuffs[2].visible = true;
                            } else if (f === 4) {
                                flashes[1].visible = true;
                                dustPuffs[1].visible = true;
                            } else if (f === 0) {
                                flashes[1].visible = true;
                            } else if (f === 3) {
                                dustPuffs[0].visible = true;
                                dustPuffs[2].visible = true;
                            } else if (f === 5) {
                                dustPuffs[1].visible = true;
                            }
                        } else if (mode === "idle") {
                            stakeFlag.rotation.y = Math.sin(t * Math.PI * 2) * 0.14;
                            lanternGlow.emissiveIntensity = 1.3;
                        } else if (mode === "damaged") {
                            lanternGlow.emissiveIntensity = 0.7;
                        } else if (mode === "critical") {
                            lanternGlow.emissiveIntensity = 0.2;
                        } else {
                            // unpowered / build: lantern dark, manual crew stays ready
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
