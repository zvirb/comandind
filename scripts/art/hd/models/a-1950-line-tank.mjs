/**
 * Faction A 1950s UNCC Line Tank (GA-V09, sprite id `a-1950-line-tank`, like `main-tank`).
 * Period look (Centurion Mk 3 / Mk 5, 1950-1956): wide riveted heavy olive-drab slab
 * hull with full armoured side track skirts, broad dual tracks with matte inner links
 * and polished bare-steel outer track cleats (animated step on move), sloped glacis
 * with spare track links, tow shackles and twin headlamps, raised louvered engine deck
 * and signature twin rear exhaust boxes, deeply darkened recessed turret ring gap,
 * big rounded cast-armour turret anchored behind a substantial curved cast trunnion
 * mantlet and stepped gun cradle, rear tubular stowage basket with strapped rolled
 * canvas bedroll and folded tarp, commander cupola, smoke dischargers, whip aerial,
 * restrained pale-blue UN team markings (broken cleanly at the mantlet), and one long
 * 20-pdr main gun with mid-barrel fume extractor bulge (recoil + muzzle flash on fire).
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

function hexRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clamp8(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

/** Heavy sand-cast olive steel for rounded turret shell, cupola and mantlet. */
function createCastArmorMaterial(THREE, hexColor, {
    seed = 2101,
    roughness = 0.64,
    metalness = 0.24,
    bumpScale = 0.055,
    pockmarks = 2200
} = {}) {
    const size = 256;
    const rng = seededRng(seed);
    const [br, bg, bb] = hexRgb(hexColor);

    const aCanvas = document.createElement("canvas");
    aCanvas.width = size;
    aCanvas.height = size;
    const actx = aCanvas.getContext("2d");

    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bctx = bCanvas.getContext("2d");

    actx.fillStyle = `rgb(${br},${bg},${bb})`;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Broad cast-iron tonal mottling
    for (let i = 0; i < 420; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 4 + rng() * 14;
        const d = (rng() - 0.5) * 20;
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d * 0.85)},0.18)`;
        actx.beginPath();
        actx.arc(x, y, r, 0, Math.PI * 2);
        actx.fill();
    }

    // Fine sand-cast pitting / grain
    for (let i = 0; i < pockmarks; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const sz = 1 + rng() * 2.2;
        const d = (rng() - 0.52) * 34;
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d)},0.24)`;
        actx.fillRect(x, y, sz, sz);
        const bv = clamp8(128 + d * 1.4);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
        bctx.fillRect(x, y, sz, sz);
    }

    // Subtle rain/grime vertical streaks along cast cheeks
    for (let i = 0; i < 48; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const h = 14 + rng() * 44;
        actx.fillStyle = "rgba(18, 20, 14, 0.08)";
        actx.fillRect(x, y, 1.5, h);
    }

    // Light edge burnish / cast scratches
    for (let i = 0; i < 36; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 5 + rng() * 16;
        const ang = rng() * Math.PI * 2;
        actx.strokeStyle = "rgba(210, 214, 194, 0.12)";
        actx.lineWidth = 0.9;
        actx.beginPath();
        actx.moveTo(x, y);
        actx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        actx.stroke();
    }

    const map = new THREE.CanvasTexture(aCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale,
        roughness,
        metalness
    });
}

/** Matte woven cotton-duck canvas for UNCC bedrolls and stowage packs. */
function createCanvasMaterial(THREE, hexColor = "#9E8F69", seed = 2110) {
    const size = 128;
    const rng = seededRng(seed);
    const [br, bg, bb] = hexRgb(hexColor);

    const aCanvas = document.createElement("canvas");
    aCanvas.width = size;
    aCanvas.height = size;
    const actx = aCanvas.getContext("2d");

    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bctx = bCanvas.getContext("2d");

    actx.fillStyle = `rgb(${br},${bg},${bb})`;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Subtle warp/weft weave lines
    for (let p = 0; p < size; p += 4) {
        actx.fillStyle = p % 8 === 0 ? "rgba(255,248,225,0.08)" : "rgba(35,30,18,0.09)";
        actx.fillRect(0, p, size, 1.5);
        actx.fillRect(p, 0, 1.5, size);
        bctx.fillStyle = p % 8 === 0 ? "rgb(154,154,154)" : "rgb(104,104,104)";
        bctx.fillRect(0, p, size, 1.5);
        bctx.fillRect(p, 0, 1.5, size);
    }

    // Soft dust & fold shading
    for (let i = 0; i < 240; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const d = (rng() - 0.5) * 26;
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d * 0.8)},0.22)`;
        actx.fillRect(x, y, 3 + rng() * 6, 3 + rng() * 6);
    }

    const map = new THREE.CanvasTexture(aCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.045,
        roughness: 0.95,
        metalness: 0.0
    });
}

/**
 * Track belt material where ONLY the raised outer track cleats are burnished bare steel,
 * while inner track links, recessed gaps, rubber pads and mud remain dead dark matte.
 */
function createCleatedTreadMaterial(THREE, phaseOffset = 0) {
    const size = 256;
    const aCanvas = document.createElement("canvas");
    aCanvas.width = size;
    aCanvas.height = size;
    const actx = aCanvas.getContext("2d");

    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bctx = bCanvas.getContext("2d");

    const rCanvas = document.createElement("canvas");
    rCanvas.width = size;
    rCanvas.height = size;
    const rctx = rCanvas.getContext("2d");

    const mCanvas = document.createElement("canvas");
    mCanvas.width = size;
    mCanvas.height = size;
    const mctx = mCanvas.getContext("2d");

    // Deep matte recessed iron/mud base
    actx.fillStyle = "#16191D";
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(45,45,45)";
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = "rgb(242,242,242)"; // ~0.95 matte
    rctx.fillRect(0, 0, size, size);
    mctx.fillStyle = "rgb(18,18,18)";    // ~0.07 non-metallic dirt/rubber
    mctx.fillRect(0, 0, size, size);

    const linkPitch = 32;
    const shift = Math.round((phaseOffset % 1) * linkPitch);
    for (let y = -linkPitch; y < size + linkPitch; y += linkPitch) {
        const yy = y + shift;

        // Matte dark inner link plate
        actx.fillStyle = "#24272B";
        actx.fillRect(10, yy + 7, size - 20, 18);
        bctx.fillStyle = "rgb(138,138,138)";
        bctx.fillRect(10, yy + 7, size - 20, 18);

        // Dark recessed mud pocket / inner rubber pads (explicitly matte)
        actx.fillStyle = "#1B1D1B";
        actx.fillRect(46, yy + 10, size - 92, 12);
        bctx.fillStyle = "rgb(108,108,108)";
        bctx.fillRect(46, yy + 10, size - 92, 12);

        // Center dark matte guide-tooth groove
        actx.fillStyle = "#101215";
        actx.fillRect(size / 2 - 12, yy + 7, 24, 18);
        bctx.fillStyle = "rgb(60,60,60)";
        bctx.fillRect(size / 2 - 12, yy + 7, 24, 18);

        // POLISHED OUTER TRACK CLEATS ONLY (left & right outer edges of each link)
        for (const [cx, cw] of [[4, 34], [size - 38, 34]]) {
            // Crisp burnished steel grouser crest
            actx.fillStyle = "#A9B2BC";
            actx.fillRect(cx, yy + 11, cw, 6);
            actx.fillStyle = "#D4DCE4";
            actx.fillRect(cx + 2, yy + 12, cw - 4, 3);

            // Tall bump edge for the cleat
            bctx.fillStyle = "rgb(245,245,245)";
            bctx.fillRect(cx, yy + 11, cw, 6);

            // Smooth polished roughness (0.22) ONLY on outer cleat face
            rctx.fillStyle = "rgb(56,56,56)";
            rctx.fillRect(cx, yy + 11, cw, 6);

            // High metalness (0.94) ONLY on outer cleat face
            mctx.fillStyle = "rgb(240,240,240)";
            mctx.fillRect(cx, yy + 11, cw, 6);
        }
    }

    const mk = (c, isColor) => {
        const t = new THREE.CanvasTexture(c);
        if (isColor && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        return t;
    };

    return new THREE.MeshStandardMaterial({
        map: mk(aCanvas, true),
        bumpMap: mk(bCanvas, false),
        bumpScale: 0.11,
        roughnessMap: mk(rCanvas, false),
        metalnessMap: mk(mCanvas, false),
        roughness: 1.0,
        metalness: 1.0
    });
}

export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    // Heavy olive-drab rolled armour (hull) & sand-cast olive armour (turret / mantlet)
    const oliveMain = materials.createArmorMaterial("#5B6345", { seed: 1661, seamCount: 3, rivetDensity: 1.0, wear: 0.56, roughness: 0.62, metalness: 0.22 });
    const oliveLight = materials.createArmorMaterial("#6F7857", { seed: 1662, seamCount: 2, rivetDensity: 0.8, wear: 0.46, roughness: 0.58, metalness: 0.20 });
    const oliveDark = materials.createArmorMaterial("#3C422E", { seed: 1663, seamCount: 2, rivetDensity: 0.7, wear: 0.62, roughness: 0.68, metalness: 0.24 });
    const oliveCast = createCastArmorMaterial(THREE, "#575F42", { seed: 1671, roughness: 0.66, metalness: 0.24, bumpScale: 0.06 });
    const oliveCastLight = createCastArmorMaterial(THREE, "#6C7554", { seed: 1672, roughness: 0.60, metalness: 0.22, bumpScale: 0.05 });
    const oliveMantlet = createCastArmorMaterial(THREE, "#444C38", { seed: 1673, roughness: 0.50, metalness: 0.42, bumpScale: 0.065 });

    // Restrained pale-blue UN marking base (greyscale team mask stays crisp for all player colours)
    const unBlue = materials.createArmorMaterial("#5F84AB", { seed: 1664, seamCount: 1, rivetDensity: 0.15, wear: 0.22, roughness: 0.56, metalness: 0.16 });

    // Deep recessed shadow material for the gap under the turret and mantlet cavity
    const shadowWellMat = new THREE.MeshStandardMaterial({
        color: "#0C0E11",
        roughness: 0.96,
        metalness: 0.08
    });

    const darkSteel = materials.createMetalMaterial("#24292E", { seed: 1665, roughness: 0.58, metalness: 0.70 });
    const gunSteel = materials.createMetalMaterial("#5A635B", { seed: 1666, roughness: 0.34, metalness: 0.82 });
    const polishedCleat = new THREE.MeshStandardMaterial({
        color: "#DCE3EA",
        roughness: 0.16,
        metalness: 0.96
    });
    const canvasRoll = createCanvasMaterial(THREE, "#A0916B", 1667);
    const canvasDark = createCanvasMaterial(THREE, "#75694B", 1674);
    const leatherStrap = new THREE.MeshStandardMaterial({ color: "#3A291C", roughness: 0.84, metalness: 0.04 });
    const brassBuckle = new THREE.MeshStandardMaterial({ color: "#A98B45", roughness: 0.36, metalness: 0.82 });
    const rustSteel = materials.createMetalMaterial("#5A3F31", { seed: 1668, roughness: 0.72, metalness: 0.52 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.6);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = createCleatedTreadMaterial(THREE, 0.0);
    const treadMatB = createCleatedTreadMaterial(THREE, 0.5);

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Dual Tracks (matte inner links + polished outer cleats only) & Side Skirts ---
    const treadMeshes = [];
    const cleatGroupsA = [];
    const cleatGroupsB = [];

    for (const side of [-1, 1]) {
        const tx = side * 1.18;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 4.44), treadMatA);
        upper.position.set(tx, 0.85, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 3.86), treadMatA);
        lower.position.set(tx, 0.07, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.54, 14), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.48, endZ * 2.14);
            hull.add(endRun);
            treadMeshes.push(endRun);

            // Physical polished outer cleat ribs wrapping the exposed front/rear track curves.
            // Kept strictly on the outer edges (leaving center link recessed & matte dark).
            const outerX = tx + side * 0.23;
            const numCleats = 8;
            for (let k = 0; k < numCleats; k++) {
                const phase = k % 2 === 0 ? cleatGroupsA : cleatGroupsB;
                const ang = (k / numCleats) * Math.PI - Math.PI / 2;
                const cy = 0.48 + Math.sin(ang) * 0.408;
                const cz = endZ * (2.14 + Math.cos(ang) * 0.408);
                const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.072, 0.095), polishedCleat);
                cleat.position.set(outerX, cy, cz);
                cleat.rotation.x = endZ > 0 ? -ang : ang;
                hull.add(cleat);
                phase.push(cleat);
            }
        }

        // Exposed polished outer cleats peeking cleanly along the lower track run edge
        for (let i = 0; i < 10; i++) {
            const cz = -1.78 + i * 0.395;
            const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.058, 0.10), polishedCleat);
            cleat.position.set(tx + side * 0.235, 0.045, cz);
            hull.add(cleat);
            (i % 2 === 0 ? cleatGroupsA : cleatGroupsB).push(cleat);
        }

        // 6 Horstmann-style paired road wheels visible beneath skirt edge (matte olive dark)
        for (let i = 0; i < 6; i++) {
            const wz = -1.55 + i * 0.62;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.44, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.33, wz);
            hull.add(rw);
        }

        // Full armoured side track skirt (signature Centurion slab flank!)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 4.18), oliveMain);
        skirt.position.set(side * 1.44, 0.72, 0.02);
        hull.add(skirt);

        // Bolted vertical skirt section ribs for heavy riveted plate feel
        for (const rz of [-1.42, -0.48, 0.48, 1.42]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.06), oliveDark);
            rib.position.set(side * 1.44, 0.72, rz);
            hull.add(rib);
        }

        // Flat top track guard fender (trimmed front/back so sunlit outer cleats show clearly)
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 4.24), oliveDark);
        fender.position.set(tx, 0.99, 0.0);
        hull.add(fender);

        // Sloped front mud flap (short & tucked so polished outer track cleats catch the sun)
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.09), oliveDark);
        flap.position.set(tx, 0.94, -2.18);
        flap.rotation.x = 0.68;
        hull.add(flap);

        // Side-fender stowage bin on right / pioneer tool rack box on left
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.92), side > 0 ? oliveMain : oliveDark);
        bin.position.set(side * 1.18, 1.12, 0.56);
        hull.add(bin);
    }

    // --- Wide Riveted Slab Hull (~4.9m L x 2.0m inner width) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.62, 4.50), oliveDark);
    lowerHull.position.set(0, 0.62, 0.02);
    hull.add(lowerHull);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 4.26), oliveMain);
    upperDeck.position.set(0, 1.12, 0.06);
    hull.add(upperDeck);

    // Sloped front glacis plate (-Z North) with spare track links, tow shackles & headlamps
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.26, 1.38), oliveLight);
    glacis.position.set(0, 1.04, -2.02);
    glacis.rotation.x = 0.46;
    hull.add(glacis);

    for (const sx of [-0.46, 0.46]) {
        const spareLink = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.08, 0.28), darkSteel);
        spareLink.position.set(sx, 1.08, -2.14);
        spareLink.rotation.x = 0.46;
        hull.add(spareLink);
    }
    // Front tow shackles
    for (const sx of [-0.72, 0.72]) {
        const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), darkSteel);
        shackle.position.set(sx, 0.78, -2.42);
        hull.add(shackle);
    }
    // Driver's recessed periscope hood on front hull roof
    const driverHood = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.30), oliveDark);
    driverHood.position.set(0.42, 1.35, -1.52);
    hull.add(driverHood);

    for (const sx of [-1.06, 1.06]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.18), oliveDark);
        bezel.position.set(sx, 1.12, -2.26);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.20, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.12, -2.27);
        hull.add(lamp);
    }

    // Raised rear engine deck with louvered radiator grilles + small folded deck canvas tarp
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 1.62), oliveLight);
    engDeck.position.set(0, 1.36, 1.32);
    hull.add(engDeck);
    for (const sx of [-0.52, 0.52]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 1.08), darkSteel);
        grille.position.set(sx, 1.44, 1.30);
        hull.add(grille);
    }

    // Signature Centurion twin rear exhaust boxes + taillights
    for (const sx of [-0.94, 0.94]) {
        const exBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.48), oliveDark);
        exBox.position.set(sx, 1.12, 2.34);
        hull.add(exBox);
        const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.30, 8), rustSteel);
        exPipe.rotation.x = Math.PI / 2;
        exPipe.position.set(sx, 1.04, 2.56);
        hull.add(exPipe);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx * 1.18, 1.10, 2.48);
        hull.add(tail);
    }

    // --- Restrained Pale-Blue UN Team Markings on Hull (matched cleanly to team mask) ---
    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.24), unBlue);
    glacisStripe.position.set(0, 1.24, -1.78);
    glacisStripe.rotation.x = 0.46;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.055, 0.17), unBlue);
    rearStripe.position.set(0, 1.45, 2.02);
    markTeam(rearStripe);
    hull.add(rearStripe);

    for (const side of [-1, 1]) {
        const skirtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 1.02), unBlue);
        skirtStripe.position.set(side * 1.50, 0.78, -0.02);
        markTeam(skirtStripe);
        hull.add(skirtStripe);
    }

    // Deeply darkened recessed turret ring well & AO collar beneath turret overhang
    const turretWell = new THREE.Mesh(new THREE.CylinderGeometry(1.00, 1.05, 0.07, 22), shadowWellMat);
    turretWell.scale.set(1.02, 1.0, 1.10);
    turretWell.position.set(0, 1.345, -0.18);
    hull.add(turretWell);

    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.89, 0.12, 20), shadowWellMat);
    race.position.set(0, 1.39, -0.18);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Big rounded cast Centurion turret + dark undercut + substantial mantlet + rear basket/canvas + 20-pdr gun)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // Dark recessed underside shadow collar so the rounded turret visibly overhangs a dark gap
    const turretUndercut = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.79, 0.13, 20), shadowWellMat);
    turretUndercut.scale.set(1.04, 1.0, 1.16);
    turretUndercut.position.set(0, 0.045, -0.05);
    turret.add(turretUndercut);

    // Rounded cast main turret shell (signature UNCC army anchor)
    const tCore = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.90, 0.54, 20), oliveCast);
    tCore.scale.set(1.06, 1.0, 1.20);
    tCore.position.set(0, 0.34, -0.06);
    turret.add(tCore);

    // Elongated rear turret bustle seamlessly blended into rounded shell
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.48, 0.94), oliveCast);
    bustle.position.set(0, 0.34, 0.69);
    turret.add(bustle);

    // Rounded cast turret roof crown
    const tRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.76, 0.16, 20), oliveCastLight);
    tRoof.scale.set(1.04, 1.0, 1.20);
    tRoof.position.set(0, 0.66, -0.02);
    turret.add(tRoof);

    // Restrained open-ended UN waist band, lifted cleanly above the dark turret-ring gap
    // and broken cleanly across the front cast mantlet (theta=0 is +Z rear, PI is -Z front)
    const tBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.835, 0.895, 0.105, 22, 1, true, -Math.PI + 0.52, Math.PI * 2 - 1.04),
        unBlue
    );
    tBand.scale.set(1.065, 1.0, 1.205);
    tBand.position.set(0, 0.34, -0.06);
    markTeam(tBand);
    turret.add(tBand);

    // Cast turret lifting lugs on rear/front cheeks
    for (const side of [-1, 1]) {
        const lug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.14), darkSteel);
        lug.position.set(side * 0.72, 0.58, 0.42);
        turret.add(lug);
    }

    // Commander cupola & loader hatch
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.18, 12), oliveCast);
    cupola.position.set(0.36, 0.78, 0.08);
    turret.add(cupola);
    const cupolaRim = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.04, 12), darkSteel);
    cupolaRim.position.set(0.36, 0.71, 0.08);
    turret.add(cupolaRim);

    const lHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 10), oliveDark);
    lHatch.position.set(-0.34, 0.74, 0.10);
    turret.add(lHatch);

    // Gunner optical sight hood beside mantlet
    const sightHood = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.26), oliveDark);
    sightHood.position.set(-0.46, 0.66, -0.68);
    turret.add(sightHood);

    // Cheek smoke-discharger clusters (6-tube Centurion signature)
    for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.30), darkSteel);
        pod.position.set(side * 0.85, 0.42, -0.44);
        pod.rotation.y = side * -0.35;
        turret.add(pod);
    }

    // Rear tubular steel stowage basket + strapped rolled canvas bedroll + folded tarp
    const basketFloor = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.07, 0.44), darkSteel);
    basketFloor.position.set(0, 0.16, 1.38);
    turret.add(basketFloor);
    const basketBack = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.28, 0.06), darkSteel);
    basketBack.position.set(0, 0.30, 1.57);
    turret.add(basketBack);
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.28, 0.44), darkSteel);
        rail.position.set(side * 0.55, 0.30, 1.38);
        turret.add(rail);
    }

    // Warm woven canvas bedroll inside rear stowage basket with leather straps & brass buckles
    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.96, 12), canvasRoll);
    tarp.rotation.z = Math.PI / 2;
    tarp.position.set(0, 0.34, 1.36);
    turret.add(tarp);

    for (const sx of [-0.30, 0.0, 0.30]) {
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.178, 0.045, 12), leatherStrap);
        strap.rotation.z = Math.PI / 2;
        strap.position.set(sx, 0.34, 1.36);
        turret.add(strap);
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.06), brassBuckle);
        buckle.position.set(sx, 0.51, 1.36);
        turret.add(buckle);
    }

    // Secondary folded canvas sheet pack strapped on bustle roof
    const bustlePack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.36), canvasDark);
    bustlePack.position.set(0.14, 0.63, 0.86);
    turret.add(bustlePack);
    for (const sx of [-0.08, 0.36]) {
        const pStrap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.135, 0.38), leatherStrap);
        pStrap.position.set(sx, 0.63, 0.86);
        turret.add(pStrap);
    }

    // Turret whip radio aerial (slightly thickened so it survives 1x match zoom cleanly)
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.94, 6), darkSteel);
    aerial.position.set(-0.48, 1.06, 0.92);
    turret.add(aerial);

    // ==========================
    // SUBSTANTIAL CAST MANTLET ASSEMBLY (Centurion curved trunnion + cheek ears + gun cradle)
    // ==========================
    // Deep shadow recess framing the mantlet aperture on the turret nose
    const mantletRecess = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.48, 0.24), shadowWellMat);
    mantletRecess.position.set(0, 0.36, -0.94);
    turret.add(mantletRecess);

    // Heavy curved cast trunnion drum spanning front turret opening
    const mantletDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 1.00, 16), oliveMantlet);
    mantletDrum.rotation.z = Math.PI / 2;
    mantletDrum.scale.set(1.0, 1.0, 1.15);
    mantletDrum.position.set(0, 0.36, -1.07);
    turret.add(mantletDrum);

    // Heavy bolted trunnion cheek shields / armour ears
    for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.48, 0.42), oliveDark);
        ear.position.set(side * 0.50, 0.36, -1.04);
        turret.add(ear);
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8), darkSteel);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(side * 0.54, 0.36, -1.10);
        turret.add(bolt);
    }

    // Thick stepped cast-steel upper brow lip above the mantlet drum
    const mantletBrow = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.11, 0.38), oliveCast);
    mantletBrow.position.set(0, 0.58, -1.00);
    turret.add(mantletBrow);

    // Canvas mantlet weather-boot collar tucked cleanly around the breech exit
    const mantletBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 12), canvasDark);
    mantletBoot.rotation.x = Math.PI / 2;
    mantletBoot.position.set(0, 0.36, -1.32);
    turret.add(mantletBoot);

    // Coaxial Besa machine-gun port on right side of mantlet
    const coaxBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.26, 8), darkSteel);
    coaxBarrel.rotation.x = Math.PI / 2;
    coaxBarrel.position.set(0.32, 0.34, -1.34);
    turret.add(coaxBarrel);

    // Long 20-pdr (84mm) main gun with heavy armored cradle sleeve & mid-barrel fume extractor bulge
    // Slightly tightened tip (-2.74) keeps silhouette long & authoritative with 0 clipped death cells.
    const gunGroup = new THREE.Group();
    turret.add(gunGroup);

    const gunCradle = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.21, 0.34, 14), oliveMantlet);
    gunCradle.rotation.x = Math.PI / 2;
    gunCradle.position.set(0, 0.36, -1.44);
    gunGroup.add(gunCradle);

    const gunBase = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.108, 0.72, 12), gunSteel);
    gunBase.rotation.x = Math.PI / 2;
    gunBase.position.set(0, 0.36, -1.78);
    gunGroup.add(gunBase);

    const boreEvac = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.42, 12), oliveDark);
    boreEvac.rotation.x = Math.PI / 2;
    boreEvac.position.set(0, 0.36, -2.04);
    gunGroup.add(boreEvac);

    const gunTip = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.56, 12), gunSteel);
    gunTip.rotation.x = Math.PI / 2;
    gunTip.position.set(0, 0.36, -2.44);
    gunGroup.add(gunTip);

    const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12), darkSteel);
    counterweight.rotation.x = Math.PI / 2;
    counterweight.position.set(0, 0.36, -2.68);
    gunGroup.add(counterweight);

    // Punchy main gun muzzle flash (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.8);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.2);
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0.36, -2.80);
    flashGroup.visible = false;
    turret.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.52, 8), flashOuterMat);
    fCone.rotation.x = -Math.PI / 2;
    fCone.position.set(0, 0, -0.24);
    flashGroup.add(fCone);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.38, -0.18),
            muzzles: [new THREE.Vector3(0, 0.36, -2.74)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const even = colIdx % 2 === 0;
                const mat = even ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                for (const c of cleatGroupsA) c.visible = even;
                for (const c of cleatGroupsB) c.visible = !even;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? 0.24 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
