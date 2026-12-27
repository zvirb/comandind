/**
 * Faction B 1950s NALF Cave Arsenal (GB-W09, sprite id `b-1950-cave-arsenal`, 3x3 tiles, headroom 1.6).
 * Real-world inspiration: desert mountain and tunnel depots (1947-1956).
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Packed desert gravel & earth apron (`build f0` & `destroyed`).
 * - Rugged stepped sandstone/limestone rock cliff mass across the north half with
 *   faceted rock outcrops and dry scrub tufts.
 * - Heavy timber-shored tunnel mouth recessed into the cliff's south face with a
 *   riveted steel sliding blast door (slides open in `active`), warm glowing cavern
 *   interior lamp, and narrow-gauge steel rails on timber sleepers running into the yard.
 * - Rail flatcar carrying wooden arms crates with painted-over markings (slides gently
 *   in/out in `active`), extra stacked crates, oil drums, sandbag flank wall, and a
 *   partial camouflaged desert net canopy on timber poles over the east loading bay.
 * - Targeted crimson `markTeam` accents (blast-door trim stripe, small pennant, net pole bands).
 * Distinct silhouette from UNCC `a-1950-ordnance-office` (3-storey brick block + yard gun test bed).
 * NO faith symbols, NO digital screens.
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

function createDesertYardMaterial(THREE, seed = 2631) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#9C896A";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(182,162,126,0.22)" : "rgba(104,88,64,0.22)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 18 + rng() * 40, 12 + rng() * 28, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
        const d = (rng() - 0.5) * 44;
        const r = Math.max(70, Math.min(220, Math.round(156 + d)));
        const g = Math.max(60, Math.min(200, Math.round(137 + d * 0.9)));
        const b = Math.max(45, Math.min(170, Math.round(106 + d * 0.8)));
        ctx.fillStyle = `rgba(${r},${g},${b},0.36)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createRockMaterial(THREE, seed = 2632) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#9C8263";
    ctx.fillRect(0, 0, size, size);
    // Horizontal sandstone strata
    for (let y = 0; y < size; y += 12) {
        const v = Math.round((rng() - 0.5) * 34);
        ctx.fillStyle = `rgba(${150 + v},${122 + v},${92 + v},0.45)`;
        ctx.fillRect(0, y, size, 8 + rng() * 6);
    }
    for (let i = 0; i < 900; i++) {
        const d = (rng() - 0.5) * 46;
        ctx.fillStyle = `rgba(${132 + d},${108 + d},${82 + d},0.28)`;
        ctx.fillRect(rng() * size, rng() * size, 3, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0.02, flatShading: true });
}

function createCamoNetMaterial(THREE, seed = 2633) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#9C8A64";
    ctx.fillRect(0, 0, size, size);
    const patches = ["#7E6E4D", "#B2A078", "#65583D", "#8A7A58"];
    for (let i = 0; i < 65; i++) {
        ctx.fillStyle = patches[Math.floor(rng() * patches.length)];
        ctx.fillRect(rng() * size, rng() * size, 10 + rng() * 20, 8 + rng() * 16);
    }
    // Fine mesh holes effect
    ctx.fillStyle = "rgba(40,34,26,0.28)";
    for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x += 8) {
            ctx.fillRect(x, y, 2, 2);
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.04, side: THREE.DoubleSide });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const wood = materials.createArmorMaterial("#7D5734", { seed: 2638, seamCount: 1, rivetDensity: 0.0, wear: 0.50 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), wood);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.05, 0.05, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.05, 0.05);
    for (const hy of [0.30, h - 0.12]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, wood);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, wood);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const rock = materials.createArmorMaterial("#8C7356", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.7 });
    const timber = materials.createArmorMaterial("#6B4B2D", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const steel = materials.createMetalMaterial("#3A4044", { seed: seed + 2, roughness: 0.68, metalness: 0.60 });
    const chunks = [
        [-0.44, 0.18, -0.52, 1.06, 0.34, 0.72, 0.16, rock],
        [0.46, 0.16, -0.44, 0.88, 0.28, 0.66, -0.22, rock],
        [-0.12, 0.11, 0.24, 0.78, 0.14, 0.18, 0.34, timber],
        [0.36, 0.12, 0.44, 0.56, 0.18, 0.38, -0.28, steel],
        [-0.58, 0.10, 0.54, 0.44, 0.16, 0.40, 0.42, rock]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.06, ry, 0.08);
        g.add(m);
    }
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 3;
    const heightTiles = spec.heightTiles || 3;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const yardMat = createDesertYardMaterial(THREE, 2631);
    const rockMat = createRockMaterial(THREE, 2632);
    const camoMat = createCamoNetMaterial(THREE, 2633);
    const rockDark = materials.createArmorMaterial("#786147", { seed: 2634, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    rockDark.flatShading = true;
    const timber = materials.createArmorMaterial("#7F5A34", { seed: 2635, seamCount: 1, rivetDensity: 0.08, wear: 0.50 });
    const timberDark = materials.createArmorMaterial("#583D22", { seed: 2636, seamCount: 1, rivetDensity: 0.10, wear: 0.58 });
    const blastSteel = materials.createMetalMaterial("#454C50", { seed: 2637, roughness: 0.54, metalness: 0.72 });
    const railSteel = materials.createMetalMaterial("#6A7074", { seed: 2639, roughness: 0.44, metalness: 0.78 });
    const teamRed = materials.createArmorMaterial("#B82929", { seed: 2640, seamCount: 1, rivetDensity: 0.0, wear: 0.30 });
    const crateWood = materials.createArmorMaterial("#A17C4C", { seed: 2641, seamCount: 1, rivetDensity: 0.05, wear: 0.48 });
    const paintOver = materials.createArmorMaterial("#6D7054", { seed: 2642, seamCount: 0, rivetDensity: 0.0, wear: 0.62 });
    const sandbag = materials.createArmorMaterial("#B4A27C", { seed: 2643, seamCount: 1, rivetDensity: 0.0, wear: 0.50 });
    const scrub = new THREE.MeshStandardMaterial({ color: "#686D42", roughness: 0.94, metalness: 0.0 });
    const drumRust = materials.createMetalMaterial("#744C38", { seed: 2644, roughness: 0.66, metalness: 0.52 });
    const caveDark = new THREE.MeshStandardMaterial({ color: "#15110E", roughness: 0.98, metalness: 0.0 });
    const cavernGlow = new THREE.MeshStandardMaterial({
        color: "#FFE3A4",
        emissive: "#FFB84D",
        emissiveIntensity: 1.55,
        roughness: 0.28,
        metalness: 0.0
    });

    const emissiveMats = [cavernGlow];
    const baseEmissiveIntensities = new Map([
        [cavernGlow, 1.55]
    ]);

    // --- Ground Packed Desert Apron (visible in build f0 & destroyed) ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.07, heightTiles * 0.96), yardMat);
    pad.position.set(0, 0.035, 0);
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- Faceted Sandstone / Limestone Rock Cliff Mass (North Half, under headroom 1.6) ---
    // Back core solid rock wall behind the tunnel mouth so no gaps show from behind or above
    const cliffCore = new THREE.Mesh(new THREE.BoxGeometry(2.46, 1.06, 0.84), rockDark);
    cliffCore.position.set(0.0, 0.60, -0.78);
    body.add(cliffCore);

    const rngCliff = mulberry32(2655);
    const boulders = [
        // Main jagged ridge peaks (x, y, z, radius, sx, sy, sz, mat)
        [-0.86, 0.72, -0.78, 0.62, 1.16, 0.78, 0.88, rockMat],
        [-0.18, 0.78, -0.84, 0.64, 1.28, 0.74, 0.84, rockMat],
        [0.62, 0.74, -0.80, 0.60, 1.20, 0.76, 0.86, rockDark],
        [1.04, 0.58, -0.66, 0.52, 0.96, 0.80, 0.88, rockMat],
        // Lower flanking cliff buttresses framing tunnel mouth cleanly
        [-1.02, 0.42, -0.34, 0.50, 1.06, 0.90, 0.98, rockDark],
        [0.86, 0.44, -0.36, 0.48, 1.10, 0.88, 0.94, rockMat],
        // Upper angular cap crags (clean margin inside headroom 1.6)
        [-0.54, 1.04, -0.82, 0.34, 1.34, 0.48, 0.78, rockDark],
        [0.24, 1.02, -0.86, 0.36, 1.28, 0.46, 0.80, rockMat],
        // Flank talus stones grounding cliff into desert yard
        [-1.18, 0.22, 0.04, 0.28, 1.18, 0.72, 1.10, rockDark],
        [1.14, 0.20, -0.04, 0.26, 1.22, 0.68, 1.04, rockMat]
    ];
    for (const [x, y, z, r, sx, sy, sz, mat] of boulders) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        m.rotation.set(rngCliff() * 0.35 - 0.17, rngCliff() * Math.PI, rngCliff() * 0.24 - 0.12);
        body.add(m);
    }
    // Dry desert scrub tufts tucked on rock ledges
    for (const [sx, sy, sz, r] of [[-0.96, 1.06, -0.52, 0.13], [0.80, 0.94, -0.32, 0.12], [-1.18, 0.40, 0.02, 0.11]]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), scrub);
        bush.position.set(sx, sy, sz);
        body.add(bush);
    }

    // --- Timber-Shored Tunnel Mouth & Sliding Riveted Steel Blast Door ---
    const mouthX = -0.18;
    const mouthZ = -0.22;
    const caveBack = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.74, 0.12), caveDark);
    caveBack.position.set(mouthX, 0.44, mouthZ - 0.06);
    body.add(caveBack);

    // Warm cavern interior lantern glowing inside tunnel mouth
    const cavernLamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.08), cavernGlow);
    cavernLamp.position.set(mouthX - 0.14, 0.42, mouthZ - 0.01);
    body.add(cavernLamp);

    // Heavy timber portal frame shoring posts & lintel beam
    for (const dx of [-0.52, 0.52]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, 0.22), timberDark);
        post.position.set(mouthX + dx, 0.50, mouthZ + 0.06);
        body.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.15, 0.26), timber);
    lintel.position.set(mouthX, 0.88, mouthZ + 0.08);
    body.add(lintel);

    // Upper steel overhead slide track rail for blast door
    const doorTrack = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 0.10), railSteel);
    doorTrack.position.set(mouthX + 0.24, 0.78, mouthZ + 0.18);
    body.add(doorTrack);

    // Sliding riveted blast door with crimson team trim bar
    const blastDoor = new THREE.Group();
    blastDoor.position.set(mouthX + 0.14, 0.44, mouthZ + 0.16);
    body.add(blastDoor);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.70, 0.08), blastSteel);
    blastDoor.add(doorLeaf);
    for (const rx of [-0.30, 0.0, 0.30]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 0.10), railSteel);
        rib.position.set(rx, 0, 0.01);
        blastDoor.add(rib);
    }
    const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.11, 0.11), teamRed);
    doorStripe.position.set(0, 0.22, 0.01);
    markTeam(doorStripe);
    blastDoor.add(doorStripe);

    // --- Narrow-Gauge Steel Rails & Timber Sleepers Out Into South Yard ---
    for (const rx of [-0.24, 0.24]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.56), railSteel);
        rail.position.set(mouthX + rx, 0.105, 0.54);
        body.add(rail);
    }
    for (let sz = -0.10; sz <= 1.24; sz += 0.22) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.09), timberDark);
        sleeper.position.set(mouthX, 0.085, sz);
        body.add(sleeper);
    }
    // End bumper stop
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.12), timber);
    bumper.position.set(mouthX, 0.16, 1.32);
    body.add(bumper);

    // --- Rail Flatcar with Painted-Over Arms Crates (slides gently in `active`) ---
    const cart = new THREE.Group();
    cart.position.set(mouthX, 0.18, 0.68);
    body.add(cart);
    const cartDeck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.78), timber);
    cartDeck.position.set(0, 0.08, 0);
    cart.add(cartDeck);
    for (const wx of [-0.24, 0.24]) {
        for (const wz of [-0.24, 0.24]) {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 8), blastSteel);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(wx, 0.0, wz);
            cart.add(wh);
        }
    }
    // Two wooden crates with painted-over olive smudge panels (no text, no faith emblems)
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.26, 0.34), crateWood);
    c1.position.set(0, 0.25, -0.18);
    cart.add(c1);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.02), paintOver);
    p1.position.set(0, 0.25, -0.005);
    cart.add(p1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.30), crateWood);
    c2.position.set(-0.04, 0.23, 0.18);
    c2.rotation.y = 0.08;
    cart.add(c2);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.02), paintOver);
    p2.position.set(-0.04, 0.23, 0.335);
    p2.rotation.y = 0.08;
    cart.add(p2);

    // --- East Loading Bay: Stacked Painted-Over Crates, Oil Drums & Camo Net Canopy ---
    const netPosts = [
        [0.44, 0.06],
        [1.22, 0.06],
        [0.44, 0.98],
        [1.22, 0.98]
    ];
    for (const [px, pz] of netPosts) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.72, 6), timberDark);
        post.position.set(px, 0.42, pz);
        body.add(post);
        // Crimson team band near top of outer posts
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.08, 6), teamRed);
        band.position.set(px, 0.68, pz);
        markTeam(band);
        body.add(band);
    }
    const camoNet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.035, 1.06), camoMat);
    camoNet.position.set(0.83, 0.77, 0.52);
    camoNet.rotation.z = -0.05;
    body.add(camoNet);

    // Stacked arms crates beneath the camo canopy
    const yardCrates = [
        [0.74, 0.20, 0.36, 0.38, 0.26, 0.34, 0.12],
        [1.04, 0.18, 0.48, 0.30, 0.22, 0.28, -0.22],
        [0.76, 0.42, 0.38, 0.30, 0.18, 0.26, -0.08]
    ];
    for (const [x, y, z, sx, sy, sz, ry] of yardCrates) {
        const cr = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), crateWood);
        cr.position.set(x, y, z);
        cr.rotation.y = ry;
        body.add(cr);
        const mask = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.56, sy * 0.45, sz + 0.015), paintOver);
        mask.position.set(x, y, z);
        mask.rotation.y = ry;
        body.add(mask);
    }
    for (const [dx, dz] of [[0.62, 0.86], [0.84, 0.88]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.30, 10), drumRust);
        drum.position.set(dx, 0.22, dz);
        body.add(drum);
    }

    // --- West Flank: Sandbag Wall & Low Timber Pennant Mast ---
    const sandbagWall = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.96), sandbag);
    sandbagWall.position.set(-1.10, 0.23, 0.68);
    body.add(sandbagWall);
    const sandbagReturn = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.24), sandbag);
    sandbagReturn.position.set(-0.92, 0.22, 1.12);
    body.add(sandbagReturn);

    const poleX = -1.04;
    const poleZ = 0.08;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.030, 1.06, 6), timberDark);
    mast.position.set(poleX, 0.60, poleZ);
    body.add(mast);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(poleX, 0.98, poleZ);
    body.add(flagPivot);
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.02), teamRed);
    pennant.position.set(-0.16, 0, 0);
    markTeam(pennant);
    flagPivot.add(pennant);

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.24);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.46, 1.24, -0.82, 0.34, false],
        [0.82, 0.80, 0.50, 0.30, true],
        [-0.18, 0.16, 0.42, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2649);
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
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "idle") {
                            blastDoor.position.x = mouthX + 0.34;
                            cart.position.z = 0.68;
                            flagPivot.rotation.y = 0.25 + Math.sin(phase) * 0.10;
                            cavernGlow.emissiveIntensity = 1.15 + Math.sin(phase) * 0.18;
                        } else if (mode === "active") {
                            // Blast door slides open wider; crate rail cart shuttles along rails
                            blastDoor.position.x = mouthX + 0.62;
                            cart.position.z = 0.56 + Math.sin(phase) * 0.32;
                            flagPivot.rotation.y = 0.25 + Math.sin(phase) * 0.32;
                            cavernGlow.emissiveIntensity = 2.15 + Math.sin(phase) * 0.35;
                        } else {
                            blastDoor.position.x = mouthX + 0.10;
                            cart.position.z = 0.68;
                            flagPivot.rotation.y = 0.25;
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
