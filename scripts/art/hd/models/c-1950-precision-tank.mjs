/**
 * Faction C 1950s GEC Precision Rangefinder Tank (GC-V11, sprite id `c-1950-precision-tank`, like `main-tank`).
 * Real-world inspiration: Swiss Panzer 58 prototype lineage (1953-1955), story panel 4.1.
 *
 * UR05 refinement:
 * - GEC 1950s materials: brushed aluminium, baked slate-ivory industrial enamel, sand-cast
 *   charcoal-slate steel, protected coated optics, machined brass instrument bezels/latches,
 *   and zero bare copper or coils (copper reserved for Tiers 3-4).
 * - Optical baseline across the smooth rounded dome: two short, sturdy, shaded stereoscopic
 *   rangefinder ends protruding symmetrically from turret cheek fairings, with deep recessed
 *   glare/sun hoods, dark matte optical baffles, protected blue-grey coated lenses, brass
 *   micrometer caps, and external armoured conduit cables feeding the rear gun-computer box.
 * - Sculpted cast mantlet: dark recessed turret nose aperture, heavy curved sand-cast
 *   trunnion drum, bolted cheek shields, stepped tapered recoil cradle, coaxial MG stub,
 *   and protected gunner telescope hood around the precision 90 mm hypergolic cannon.
 * - Darker lower turret rim: stepped charcoal-slate cast skirt ring and deeply darkened
 *   recessed turret-ring undercut so the bright ivory/aluminium dome retains a razor-sharp
 *   silhouette against pure white snow across all 16 facings and at normal match zoom.
 * - Enamelled mechanical gun-computer cabinet behind the turret with chamfered lid bezel,
 *   three glass-faced brass instrument dials, corner toggle latches, and side louver strip,
 *   plus pressurized rear hypergolic propellant bustle with dual brushed stainless flasks,
 *   brass straps, manifold line, and GT09 Cherenkovite blue sight-glass (`#0E94F5`, NEVER green).
 * - Narrow raised dual tracks (Q54, no legs) with 6 articulated road wheels (brushed aluminium
 *   rims, rubber tyres, bolted hubs), upper return rollers, toothed sprockets, and matte-vs-steel
 *   cleated tread belt animation on `move`.
 * - Restrained enamel team-colour stripes broken cleanly at the cast mantlet so two player
 *   colours read clearly at normal zoom without hiding the model (RA07).
 *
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

/** Directional brushed aluminium finish for Swiss precision housings, dome highlights and trim. */
function createBrushedAluminiumMaterial(THREE, hexColor, {
    seed = 2401,
    roughness = 0.34,
    metalness = 0.58,
    bumpScale = 0.025,
    seamCount = 2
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

    // Fine directional horizontal grain characteristic of brushed alpine aluminium
    for (let y = 0; y < size; y++) {
        const d = (rng() - 0.5) * 18;
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d * 1.04)},0.28)`;
        actx.fillRect(0, y, size, 1);
        const bv = clamp8(128 + d * 1.4);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
        bctx.fillRect(0, y, size, 1);
    }

    // Precision satin streaks
    for (let i = 0; i < 180; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 18 + rng() * 64;
        const bright = rng() > 0.45 ? 16 : -14;
        actx.fillStyle = `rgba(${clamp8(br + bright)},${clamp8(bg + bright)},${clamp8(bb + bright)},0.16)`;
        actx.fillRect(x, y, w, 1);
    }

    // Crisp milled panel seams and flush countersunk fasteners
    if (seamCount > 0) {
        const step = size / Math.max(2, seamCount);
        for (let i = 1; i < seamCount; i++) {
            const p = Math.round(i * step);
            actx.fillStyle = "rgba(22, 26, 30, 0.30)";
            actx.fillRect(0, p, size, 1.5);
            actx.fillRect(p, 0, 1.5, size);
            actx.fillStyle = "rgba(255, 255, 255, 0.22)";
            actx.fillRect(0, p + 1.5, size, 1);
            actx.fillRect(p + 1.5, 0, 1, size);
            bctx.fillStyle = "rgb(72, 72, 72)";
            bctx.fillRect(0, p, size, 2);
            bctx.fillRect(p, 0, 2, size);
        }
        for (let gx = 0; gx < seamCount; gx++) {
            for (let gy = 0; gy < seamCount; gy++) {
                for (const [ox, oy] of [[8, 8], [step - 10, 8], [8, step - 10], [step - 10, step - 10]]) {
                    const rx = gx * step + ox;
                    const ry = gy * step + oy;
                    actx.fillStyle = "rgba(30, 36, 42, 0.42)";
                    actx.fillRect(rx, ry, 2, 2);
                    bctx.fillStyle = "rgb(90, 90, 90)";
                    bctx.fillRect(rx, ry, 2, 2);
                }
            }
        }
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

/** Smooth satin-baked industrial enamel for alpine hull plates and instrument cabinet. */
function createEnamelArmorMaterial(THREE, hexColor, {
    seed = 2421,
    roughness = 0.44,
    metalness = 0.22,
    bumpScale = 0.032,
    seamCount = 3,
    wear = 0.24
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

    // Subtle satin baked mottling (clean Swiss lab/field finish)
    for (let i = 0; i < Math.round(320 * (0.5 + wear)); i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 3 + rng() * 11;
        const d = (rng() - 0.5) * 14 * (0.6 + wear);
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d)},0.14)`;
        actx.beginPath();
        actx.arc(x, y, r, 0, Math.PI * 2);
        actx.fill();
    }

    // Crisp enamel panel seams
    if (seamCount > 0) {
        const step = size / Math.max(2, seamCount);
        for (let i = 1; i < seamCount; i++) {
            const p = Math.round(i * step);
            actx.fillStyle = "rgba(18, 22, 26, 0.40)";
            actx.fillRect(0, p, size, 2);
            actx.fillRect(p, 0, 2, size);
            actx.fillStyle = "rgba(255, 255, 255, 0.16)";
            actx.fillRect(0, p + 2, size, 1);
            actx.fillRect(p + 2, 0, 1, size);
            bctx.fillStyle = "rgb(66, 66, 66)";
            bctx.fillRect(0, p, size, 2);
            bctx.fillRect(p, 0, 2, size);
        }
    }

    // Fine edge-chipping & light alpine dust streaks
    for (let i = 0; i < Math.round(34 * wear); i++) {
        const x = rng() * size;
        const y = rng() * size;
        const h = 10 + rng() * 28;
        actx.fillStyle = "rgba(28, 32, 34, 0.07)";
        actx.fillRect(x, y, 1.5, h);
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

/** Heavy sand-cast charcoal-slate steel for mantlet, lower turret rim and trunnion shields. */
function createCastSteelMaterial(THREE, hexColor, {
    seed = 2441,
    roughness = 0.62,
    metalness = 0.42,
    bumpScale = 0.055,
    pockmarks = 1800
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

    for (let i = 0; i < 360; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 4 + rng() * 12;
        const d = (rng() - 0.5) * 18;
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d * 1.05)},0.20)`;
        actx.beginPath();
        actx.arc(x, y, r, 0, Math.PI * 2);
        actx.fill();
    }

    for (let i = 0; i < pockmarks; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const sz = 1 + rng() * 2.0;
        const d = (rng() - 0.52) * 32;
        actx.fillStyle = `rgba(${clamp8(br + d)},${clamp8(bg + d)},${clamp8(bb + d)},0.24)`;
        actx.fillRect(x, y, sz, sz);
        const bv = clamp8(128 + d * 1.45);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
        bctx.fillRect(x, y, sz, sz);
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

/** Rubber-padded Swiss track links with brushed bare-steel outer cleat bars for crisp motion. */
function createCleatedTreadMaterial(THREE, phaseOffset = 0.0) {
    const size = 256;
    const aCanvas = document.createElement("canvas");
    aCanvas.width = size;
    aCanvas.height = size;
    const actx = aCanvas.getContext("2d");

    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bctx = bCanvas.getContext("2d");

    actx.fillStyle = "#1B1E22";
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#2E2E2E";
    bctx.fillRect(0, 0, size, size);

    const links = 8;
    const linkH = size / links;
    const shift = phaseOffset * linkH;

    for (let i = -1; i <= links; i++) {
        const y = i * linkH + shift;
        // Matte rubber pad block
        actx.fillStyle = "#262B30";
        actx.fillRect(18, y + 4, size - 36, linkH - 9);
        bctx.fillStyle = "#A0A0A0";
        bctx.fillRect(18, y + 4, size - 36, linkH - 9);

        // Burnished steel outer grouser / cleat bar
        actx.fillStyle = "#7D8792";
        actx.fillRect(8, y + 1, size - 16, 4.5);
        actx.fillStyle = "#A8B2BC";
        actx.fillRect(14, y + 1.5, size - 28, 2);
        bctx.fillStyle = "#EBEBEB";
        bctx.fillRect(8, y + 1, size - 16, 4.5);

        // Side end-connector pins
        actx.fillStyle = "#5B646E";
        actx.fillRect(4, y + linkH * 0.42, 14, 5);
        actx.fillRect(size - 18, y + linkH * 0.42, 14, 5);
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
        bumpScale: 0.08,
        roughness: 0.62,
        metalness: 0.44
    });
}

/** Crisp glass-faced mechanical dial texture for the enamelled gun-computer box. */
function createDialFaceMaterial(THREE) {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#EAE5D5";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "#1E2428";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
    ctx.stroke();

    // Fine degree tick marks
    for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.lineWidth = i % 3 === 0 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(size / 2 + Math.cos(ang) * 40, size / 2 + Math.sin(ang) * 40);
        ctx.lineTo(size / 2 + Math.cos(ang) * 51, size / 2 + Math.sin(ang) * 51);
        ctx.stroke();
    }

    // Crisp indicator needle
    ctx.strokeStyle = "#B83222";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2);
    ctx.lineTo(size / 2 + 26, size / 2 - 28);
    ctx.stroke();

    ctx.fillStyle = "#1E2428";
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 7, 0, Math.PI * 2);
    ctx.fill();

    const map = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.22,
        metalness: 0.10
    });
}

export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    // --- GEC 1950s Material Palette (brushed aluminium, baked enamel, cast steel, protected optics, brass instruments) ---
    const ivoryEnamel = createEnamelArmorMaterial(THREE, "#DCD7C6", { seed: 2351, seamCount: 3, wear: 0.22 });
    const ivoryLight = createEnamelArmorMaterial(THREE, "#E6E2D4", { seed: 2352, seamCount: 2, wear: 0.16 });
    const aluminiumBrushed = createBrushedAluminiumMaterial(THREE, "#C5CDD4", { seed: 2401, roughness: 0.34, metalness: 0.60, seamCount: 2 });
    const aluminiumTrim = createBrushedAluminiumMaterial(THREE, "#AEB8C2", { seed: 2405, roughness: 0.38, metalness: 0.62, seamCount: 0 });
    const graniteHull = createEnamelArmorMaterial(THREE, "#4D565E", { seed: 2353, seamCount: 2, wear: 0.34 });
    // Dark cast steel for the lower turret rim, mantlet & rangefinder sun hoods (retains shape against snow!)
    const castDarkRim = createCastSteelMaterial(THREE, "#282F35", { seed: 2441, roughness: 0.66, metalness: 0.38 });
    const castMantlet = createCastSteelMaterial(THREE, "#4D5761", { seed: 2442, roughness: 0.50, metalness: 0.52 });
    const hoodDark = createCastSteelMaterial(THREE, "#242A30", { seed: 2443, roughness: 0.68, metalness: 0.38 });
    const enamelBox = createEnamelArmorMaterial(THREE, "#374C45", { seed: 2354, roughness: 0.36, metalness: 0.24, seamCount: 1, wear: 0.18 });
    const darkSteel = materials.createMetalMaterial("#262C32", { seed: 2355, roughness: 0.50, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#475058", { seed: 2356, roughness: 0.36, metalness: 0.80 });
    const stainless = createBrushedAluminiumMaterial(THREE, "#D0D7DD", { seed: 2357, roughness: 0.28, metalness: 0.78, seamCount: 0 });
    const brass = materials.createMetalMaterial("#C2A15A", { seed: 2358, roughness: 0.28, metalness: 0.84 });
    const dialFace = createDialFaceMaterial(THREE);
    const lensMat = new THREE.MeshStandardMaterial({
        color: "#4A8AB4",
        emissive: "#163850",
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.72
    });
    const rubberMat = new THREE.MeshStandardMaterial({ color: "#202327", roughness: 0.88, metalness: 0.06 });
    const shadowWellMat = new THREE.MeshStandardMaterial({ color: "#111519", roughness: 0.94, metalness: 0.08 });
    const slitMat = new THREE.MeshStandardMaterial({ color: "#161E22", roughness: 0.35, metalness: 0.45 });
    const teamEnamel = createEnamelArmorMaterial(THREE, "#E6E2D4", { seed: 2460, roughness: 0.42, metalness: 0.18, seamCount: 0, wear: 0.12 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.55);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    // Cherenkovite pressurized propellant sight-glass — GT09 blue, NEVER green!
    const propBlue = materials.createEmissiveMaterial("#0E94F5", 1.45);
    const flashOuter = materials.createEmissiveMaterial("#FF8818", 2.9);
    const flashCore = materials.createEmissiveMaterial("#9EDBFF", 3.8);

    const treadMatA = createCleatedTreadMaterial(THREE, 0.0);
    const treadMatB = createCleatedTreadMaterial(THREE, 0.5);

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Narrow Raised Dual Tracks (Q54, no legs!) with brushed aluminium rims & cleated belts ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.12;
        const trackW = 0.38;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.12, 4.32), treadMatA);
        upper.position.set(tx, 0.82, 0.0);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.12, 3.76), treadMatA);
        lower.position.set(tx, 0.06, 0.0);
        hull.add(lower);
        treadMeshes.push(lower);

        // Angled front/rear track runs linking lower belt to sprockets
        for (const endDir of [-1, 1]) {
            const run = new THREE.Mesh(new THREE.BoxGeometry(trackW - 0.02, 0.10, 0.62), treadMatA);
            run.position.set(tx, 0.25, endDir * 1.98);
            run.rotation.x = endDir * -0.76;
            hull.add(run);
            treadMeshes.push(run);
        }

        // Front idler & rear toothed drive sprocket with brushed aluminium rim
        for (const endZ of [-2.06, 2.06]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, trackW, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.46, endZ);
            hull.add(sprocket);
            treadMeshes.push(sprocket);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, trackW + 0.03, 10), aluminiumTrim);
            rim.rotation.z = Math.PI / 2;
            rim.position.set(tx, 0.46, endZ);
            hull.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, trackW + 0.07, 8), castDarkRim);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.46, endZ);
            hull.add(hub);
        }

        // 6 Swiss Panzer 58 articulated road wheels (dark rubber tyre, brushed aluminium rim, bolted hub)
        for (let i = 0; i < 6; i++) {
            const wz = -1.52 + i * 0.61;
            const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, trackW - 0.04, 12), rubberMat);
            tyre.rotation.z = Math.PI / 2;
            tyre.position.set(tx, 0.30, wz);
            hull.add(tyre);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, trackW - 0.01, 10), aluminiumTrim);
            rim.rotation.z = Math.PI / 2;
            rim.position.set(tx, 0.30, wz);
            hull.add(rim);

            const rHub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, trackW + 0.03, 6), castDarkRim);
            rHub.rotation.z = Math.PI / 2;
            rHub.position.set(tx, 0.30, wz);
            hull.add(rHub);
        }

        // 3 upper return rollers visible beneath raised fender
        for (const rz of [-1.02, 0.0, 1.02]) {
            const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, trackW - 0.06, 8), darkSteel);
            roller.rotation.z = Math.PI / 2;
            roller.position.set(tx, 0.72, rz);
            hull.add(roller);
        }

        // Sleek raised fender guard with brushed aluminium outer lip & mudflaps (distinct from Centurion skirts)
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 4.66), graniteHull);
        fender.position.set(tx, 0.94, 0.0);
        hull.add(fender);

        const fenderLip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 4.56), aluminiumBrushed);
        fenderLip.position.set(tx + side * 0.24, 0.94, 0.0);
        hull.add(fenderLip);

        for (const endZ of [-2.32, 2.32]) {
            const flap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.06), castDarkRim);
            flap.position.set(tx, 0.86, endZ);
            flap.rotation.x = endZ < 0 ? 0.32 : -0.32;
            hull.add(flap);
        }

        // Restrained enamel team-marked hull flank stripe (broken cleanly away from tracks & snow rim)
        const flankBacking = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.20, 1.94), castDarkRim);
        flankBacking.position.set(side * 0.995, 1.15, 0.08);
        hull.add(flankBacking);

        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.135, 1.80), teamEnamel);
        flankStripe.position.set(side * 1.005, 1.15, 0.08);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- Cast-and-Welded Alpine Slate-Ivory Hull (Panzer 58) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.52, 4.32), castDarkRim);
    lowerHull.position.set(0, 0.58, 0.0);
    hull.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.42, 3.68), ivoryEnamel);
    upperHull.position.set(0, 1.12, 0.08);
    hull.add(upperHull);

    // Brushed aluminium shoulder rails running along the hull deck edges
    for (const side of [-1, 1]) {
        const deckRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 3.52), aluminiumBrushed);
        deckRail.position.set(side * 0.93, 1.335, 0.08);
        hull.add(deckRail);
    }

    // Sloped cast front glacis plate (-Z North) with brushed aluminium trim & tow shackles
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.36, 1.40), ivoryLight);
    glacis.position.set(0, 1.02, -1.78);
    glacis.rotation.x = 0.40;
    hull.add(glacis);

    // Lower dark nose lip / splash strip for strong snow contrast from the front
    const noseLip = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.11, 0.16), castDarkRim);
    noseLip.position.set(0, 0.80, -2.38);
    hull.add(noseLip);

    for (const sx of [-0.62, 0.62]) {
        const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.16), castDarkRim);
        shackle.position.set(sx, 0.81, -2.44);
        hull.add(shackle);
    }

    // Restrained team-marked glacis identification panel
    const glacisBorder = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.045, 0.42), castDarkRim);
    glacisBorder.position.set(0, 1.21, -1.80);
    glacisBorder.rotation.x = 0.40;
    hull.add(glacisBorder);
    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.33), teamEnamel);
    glacisStripe.position.set(0, 1.22, -1.80);
    glacisStripe.rotation.x = 0.40;
    markTeam(glacisStripe);
    hull.add(glacisStripe);

    // Driver hatch with raised collar ring, hinges & recessed protected multi-prism periscope hood
    const dRing = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.06, 12), castDarkRim);
    dRing.position.set(0.42, 1.335, -1.16);
    hull.add(dRing);
    const dHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.24, 0.08, 12), aluminiumBrushed);
    dHatch.position.set(0.42, 1.375, -1.16);
    hull.add(dHatch);
    const dHood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.18), hoodDark);
    dHood.position.set(0.42, 1.365, -1.42);
    hull.add(dHood);
    const dSlit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.04), slitMat);
    dSlit.position.set(0.42, 1.36, -1.50);
    hull.add(dSlit);

    // Small maintenance inspection hatch opposite driver
    const mHatch = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.05, 0.30), aluminiumTrim);
    mHatch.position.set(-0.46, 1.34, -1.18);
    hull.add(mHatch);
    const mLatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.05), brass);
    mLatch.position.set(-0.46, 1.345, -1.30);
    hull.add(mLatch);

    // Rear louvered engine deck & twin insulated exhaust mufflers
    const engFrame = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.08, 1.32), castDarkRim);
    engFrame.position.set(0, 1.335, 1.28);
    hull.add(engFrame);
    const engDeck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.09, 1.20), shadowWellMat);
    engDeck.position.set(0, 1.35, 1.28);
    hull.add(engDeck);
    for (let lz = 0.86; lz <= 1.70; lz += 0.168) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.095, 0.065), aluminiumTrim);
        louver.position.set(0, 1.365, lz);
        hull.add(louver);
    }

    // Subtle rear team-colour bar across deck edge
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.05, 0.14), teamEnamel);
    rearStripe.position.set(0, 1.36, 2.02);
    markTeam(rearStripe);
    hull.add(rearStripe);

    for (const sx of [-0.74, 0.74]) {
        const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.56, 10), castDarkRim);
        muffler.rotation.z = Math.PI / 2;
        muffler.position.set(sx * 0.62, 1.12, 2.18);
        hull.add(muffler);
        const mShield = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.14), aluminiumTrim);
        mShield.position.set(sx * 0.62, 1.21, 2.16);
        hull.add(mShield);

        // Protected headlamp guard & bezel
        const lampGuard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 0.18), castDarkRim);
        lampGuard.position.set(sx, 1.03, -2.23);
        hull.add(lampGuard);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.20, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.03, -2.26);
        hull.add(lamp);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.08), taillightMat);
        tail.position.set(sx, 1.02, 2.18);
        hull.add(tail);
    }

    // Deeply darkened recessed turret ring well & AO collar beneath the dark lower turret rim
    const turretWell = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.02, 0.065, 24), shadowWellMat);
    turretWell.position.set(0, 1.34, -0.06);
    hull.add(turretWell);

    const race = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.90, 0.12, 22), castDarkRim);
    race.position.set(0, 1.38, -0.06);
    hull.add(race);

    // ==========================
    // TURRET LAYER (Dark Lower Rim + Brushed Aluminium/Enamel Dome + Shaded Rangefinder Baseline + Cast Mantlet + Computer Box + Bustle + 90 mm)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    // --- Darker lower turret rim & undercut collar (retains crisp dome silhouette against white snow!) ---
    const turretUndercut = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.82, 0.12, 22), shadowWellMat);
    turretUndercut.position.set(0, 0.055, 0.0);
    turret.add(turretUndercut);

    const lowerTurretRim = new THREE.Mesh(new THREE.CylinderGeometry(0.925, 0.965, 0.145, 24), castDarkRim);
    lowerTurretRim.position.set(0, 0.145, 0.0);
    turret.add(lowerTurretRim);

    // Subtle machined bevel lip framing the transition from dark rim up into enamel dome
    const rimBevel = new THREE.Mesh(new THREE.CylinderGeometry(0.885, 0.925, 0.045, 24), aluminiumTrim);
    rimBevel.position.set(0, 0.228, 0.0);
    turret.add(rimBevel);

    // --- Smooth rounded Swiss cast-and-enamelled turret dome ---
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.815, 0.895, 0.26, 22), ivoryEnamel);
    tBase.position.set(0, 0.355, 0.0);
    turret.add(tBase);

    const tDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.865, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
        ivoryLight
    );
    tDome.scale.set(1.0, 0.42, 1.12);
    tDome.position.set(0, 0.445, 0.0);
    turret.add(tDome);

    // Brushed aluminium precision crown collar on top of dome
    const crownPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.045, 18), aluminiumBrushed);
    crownPlate.scale.set(1.0, 1.0, 1.08);
    crownPlate.position.set(0, 0.77, 0.02);
    turret.add(crownPlate);

    // Restrained open-ended enamel team-colour waist band:
    // lifted cleanly outside tBase (0.815..0.895) with zero Z-fighting, above the dark lower rim,
    // and broken cleanly across the front cast mantlet
    const tBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.862, 0.904, 0.13, 24, 1, true, -Math.PI + 0.54, Math.PI * 2 - 1.08),
        teamEnamel
    );
    tBand.position.set(0, 0.335, 0.0);
    markTeam(tBand);
    turret.add(tBand);

    // --- Commander cupola (with dark base collar & protected vision prisms), loader hatch & whip aerial ---
    const cupolaRim = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.33, 0.06, 14), castDarkRim);
    cupolaRim.position.set(0.28, 0.785, 0.06);
    turret.add(cupolaRim);
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.14, 14), aluminiumBrushed);
    cupola.position.set(0.28, 0.845, 0.06);
    turret.add(cupola);
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.04), slitMat);
        block.position.set(0.28 + Math.sin(ang) * 0.27, 0.855, 0.06 + Math.cos(ang) * 0.27);
        block.rotation.y = ang;
        turret.add(block);
    }

    const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.065, 12), aluminiumTrim);
    loaderHatch.position.set(-0.30, 0.79, 0.08);
    turret.add(loaderHatch);
    const loaderRim = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.03, 12), castDarkRim);
    loaderRim.position.set(-0.30, 0.77, 0.08);
    turret.add(loaderRim);

    // Thickened radio aerial base spring + whip mast
    const aerialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8), brass);
    aerialBase.position.set(-0.56, 0.62, 0.56);
    turret.add(aerialBase);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.94, 6), darkSteel);
    aerial.position.set(-0.56, 1.08, 0.56);
    turret.add(aerial);

    // --- Optical Baseline Bridge Ridge across turret roof connecting the two rangefinder ends ---
    const baselineTube = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.09, 0.24), castDarkRim);
    baselineTube.position.set(0, 0.555, -0.22);
    turret.add(baselineTube);
    const baselineCap = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.045, 0.16), aluminiumBrushed);
    baselineCap.position.set(0, 0.608, -0.22);
    turret.add(baselineCap);

    // --- Two Short Shaded Stereoscopic Rangefinder Ends (BOTH turret cheeks) ---
    for (const side of [-1, 1]) {
        const rx = side * 1.13;

        // Armoured fairing collar blending turret cheek smoothly into rangefinder end
        const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.29, 0.52), castDarkRim);
        fairing.position.set(side * 0.88, 0.42, -0.20);
        turret.add(fairing);

        // Main rangefinder end housing (compact, crisp Swiss brushed aluminium + dark steel underbody)
        const rfBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.25, 0.52), aluminiumBrushed);
        rfBody.position.set(rx, 0.44, -0.22);
        turret.add(rfBody);

        // Darker lower chin / underside bevel so rangefinder end holds sharp contrast over snow
        const rfChin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.54), castDarkRim);
        rfChin.position.set(rx, 0.305, -0.22);
        turret.add(rfChin);

        // Dark overhanging glare / sun hood extending forward over the optical window
        const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.28), hoodDark);
        hoodTop.position.set(rx + side * 0.02, 0.56, -0.50);
        turret.add(hoodTop);
        const hoodOuter = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.24), hoodDark);
        hoodOuter.position.set(rx + side * 0.18, 0.44, -0.48);
        turret.add(hoodOuter);
        const hoodInner = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.24), hoodDark);
        hoodInner.position.set(rx - side * 0.14, 0.44, -0.48);
        turret.add(hoodInner);
        const hoodFloor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.20), hoodDark);
        hoodFloor.position.set(rx + side * 0.02, 0.33, -0.46);
        turret.add(hoodFloor);

        // Deep matte dark optical recess cavity inside hood (gives strong realistic shade!)
        const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), shadowWellMat);
        cavity.position.set(rx + side * 0.02, 0.44, -0.44);
        turret.add(cavity);

        // Machined brass bezel collar & recessed coated optical glass lens
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 12), brass);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(rx + side * 0.02, 0.44, -0.47);
        turret.add(bezel);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 12), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(rx + side * 0.02, 0.44, -0.485);
        turret.add(lens);

        // Outer end-cap with brass micrometer adjustment knob (industrial instrument detail)
        const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), castDarkRim);
        endCap.rotation.z = Math.PI / 2;
        endCap.position.set(rx + side * 0.24, 0.44, -0.22);
        turret.add(endCap);
        const microKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), brass);
        microKnob.rotation.z = Math.PI / 2;
        microKnob.position.set(rx + side * 0.29, 0.44, -0.22);
        turret.add(microKnob);

        // Top protective brass latch plate / calibration hatch on rangefinder roof
        const rfLatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.14), brass);
        rfLatch.position.set(rx, 0.575, -0.18);
        turret.add(rfLatch);

        // External armoured conduit cable with brass gland collars running to gun-computer box
        const glandFront = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), brass);
        glandFront.rotation.x = Math.PI / 2;
        glandFront.position.set(side * 0.96, 0.46, 0.06);
        turret.add(glandFront);

        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.00, 8), darkSteel);
        cable.rotation.x = Math.PI / 2;
        cable.rotation.z = side * -0.52;
        cable.position.set(side * 0.68, 0.51, 0.38);
        turret.add(cable);

        const glandRear = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), brass);
        glandRear.rotation.x = Math.PI / 2;
        glandRear.position.set(side * 0.40, 0.55, 0.68);
        turret.add(glandRear);
    }

    // --- Substantial Cast Mantlet Assembly (curved trunnion drum + bolted cheek ears + cradle + coaxial & sight) ---
    const mantletRecess = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.46, 0.22), shadowWellMat);
    mantletRecess.position.set(0, 0.35, -0.82);
    turret.add(mantletRecess);

    const mantletDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.96, 18), castMantlet);
    mantletDrum.rotation.z = Math.PI / 2;
    mantletDrum.scale.set(1.0, 1.0, 1.18);
    mantletDrum.position.set(0, 0.35, -0.94);
    turret.add(mantletDrum);

    // Sculpted upper cast brow shielding the top edge of the mantlet opening
    const mantletBrow = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.09, 0.32), castDarkRim);
    mantletBrow.position.set(0, 0.55, -0.86);
    mantletBrow.rotation.x = 0.22;
    turret.add(mantletBrow);

    // Bolted cast trunnion cheek shields flanking the drum
    for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.38), castDarkRim);
        ear.position.set(side * 0.49, 0.35, -0.92);
        turret.add(ear);
        for (const by of [0.24, 0.46]) {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 6), aluminiumTrim);
            bolt.rotation.z = Math.PI / 2;
            bolt.position.set(side * 0.58, by, -0.98);
            turret.add(bolt);
        }
    }

    // Tapered cast gun cradle collar wrapping the 90 mm breech
    const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.225, 0.36, 12), castMantlet);
    cradleBase.rotation.x = Math.PI / 2;
    cradleBase.position.set(0, 0.35, -1.16);
    turret.add(cradleBase);
    const cradleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12), aluminiumTrim);
    cradleRing.rotation.x = Math.PI / 2;
    cradleRing.position.set(0, 0.35, -1.24);
    turret.add(cradleRing);

    // Protected gunner direct-sight telescope aperture (left cheek) & coaxial MG stub (right cheek)
    const sightHood = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.14, 10), hoodDark);
    sightHood.rotation.x = Math.PI / 2;
    sightHood.position.set(-0.28, 0.38, -1.17);
    turret.add(sightHood);
    const sightLens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 10), lensMat);
    sightLens.rotation.x = Math.PI / 2;
    sightLens.position.set(-0.28, 0.38, -1.23);
    turret.add(sightLens);

    const coaxStub = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.26, 8), darkSteel);
    coaxStub.rotation.x = Math.PI / 2;
    coaxStub.position.set(0.28, 0.37, -1.22);
    turret.add(coaxStub);

    // --- Enamelled Mechanical Gun-Computer Cabinet behind turret roof ---
    const compTray = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.48), castDarkRim);
    compTray.position.set(0, 0.47, 0.72);
    turret.add(compTray);

    const compBox = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.28, 0.44), enamelBox);
    compBox.position.set(0, 0.62, 0.72);
    turret.add(compBox);

    const compLid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.48), aluminiumTrim);
    compLid.position.set(0, 0.77, 0.72);
    turret.add(compLid);

    // Brass corner toggle latches holding the computer cabinet lid
    for (const lx of [-0.33, 0.33]) {
        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.045), brass);
        latch.position.set(lx, 0.71, 0.95);
        turret.add(latch);
    }

    // Three glass-faced brass instrument dials across the computer roof
    for (const dx of [-0.22, 0.0, 0.22]) {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.045, 12), brass);
        bezel.position.set(dx, 0.795, 0.72);
        turret.add(bezel);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.048, 12), dialFace);
        face.position.set(dx, 0.798, 0.72);
        turret.add(face);
    }

    // --- Pressurized Rear Hypergolic Propellant Bustle (stainless flasks + brass straps + GT09 blue sight-glass) ---
    const bustleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.35, 0.66), castDarkRim);
    bustleFrame.position.set(0, 0.285, 1.08);
    turret.add(bustleFrame);

    const bustleTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.045, 0.56), aluminiumTrim);
    bustleTop.position.set(0, 0.47, 1.06);
    turret.add(bustleTop);

    for (const side of [-1, 1]) {
        const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.54, 12), stainless);
        flask.rotation.z = Math.PI / 2;
        flask.position.set(side * 0.31, 0.32, 1.31);
        turret.add(flask);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), stainless);
        cap.position.set(side * 0.58, 0.32, 1.31);
        turret.add(cap);
        for (const ox of [-0.14, 0.14]) {
            const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.158, 0.045, 12), brass);
            strap.rotation.z = Math.PI / 2;
            strap.position.set(side * 0.31 + ox, 0.32, 1.31);
            turret.add(strap);
        }
    }

    // Protective dark bezel framing the Cherenkovite blue sight-glass (GT09 blue, NEVER green!)
    const sightBezel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.19, 0.07), hoodDark);
    sightBezel.position.set(0, 0.33, 1.44);
    turret.add(sightBezel);
    const sightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.06), propBlue);
    sightGlass.position.set(0, 0.33, 1.465);
    turret.add(sightGlass);

    // --- Long High-Velocity 90 mm Hypergolic Cannon (fume extractor, brushed recoil sleeve, muzzle brake & flash) ---
    const gunGroup = new THREE.Group();
    gunGroup.position.set(0, 0.35, -1.22);
    turret.add(gunGroup);

    const recoilSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.52, 12), aluminiumTrim);
    recoilSleeve.rotation.x = Math.PI / 2;
    recoilSleeve.position.set(0, 0, -0.22);
    gunGroup.add(recoilSleeve);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 1.98, 12), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -1.04);
    gunGroup.add(barrel);

    // Mid-barrel fume extractor bulge with retaining rings
    const extractor = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.42, 12), castMantlet);
    extractor.rotation.x = Math.PI / 2;
    extractor.position.set(0, 0, -1.22);
    gunGroup.add(extractor);
    for (const ez of [-1.01, -1.43]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 12), aluminiumTrim);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0, ez);
        gunGroup.add(ring);
    }

    // Heavy twin-baffle muzzle brake
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.175, 0.29), castDarkRim);
    brake.position.set(0, 0, -2.08);
    gunGroup.add(brake);

    // Built-in hypergolic muzzle flash toggled on `fire` (`turret` colIdx === 1)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.visible = false;
    muzzleFlash.position.set(0, 0, -2.24);
    gunGroup.add(muzzleFlash);
    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.78, 8), flashOuter);
    fOuter.rotation.x = -Math.PI / 2;
    fOuter.position.set(0, 0, -0.37);
    muzzleFlash.add(fOuter);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), flashCore);
    fCore.rotation.x = -Math.PI / 2;
    fCore.position.set(0, 0, -0.21);
    muzzleFlash.add(fCore);

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.36, -0.06),
            muzzles: [new THREE.Vector3(0, 0.35, -3.30)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
            } else if (layerName === "turret") {
                gunGroup.position.z = colIdx === 1 ? -0.94 : -1.22;
                muzzleFlash.visible = colIdx === 1;
            }
        }
    };
}
