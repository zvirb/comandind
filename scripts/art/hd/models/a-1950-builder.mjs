/**
 * Faction A 1950s UNCC Construction Crawler (GA-V01, sprite id `a-1950-builder`, like `builder`).
 * Period look (1947-1956 crawler cranes and army engineer plant):
 * - Heavy riveted olive-drab cast armour hull on two broad crawler tracks with
 *   pale concrete dust across the track tops, fenders and side wall forms.
 * - Riveted boiler-plate forward cab with armoured vision slits, amber beacon,
 *   and restrained UNCC pale-blue team paint strictly on the cab corners
 *   (no blue roof slabs dominating the crane silhouette).
 * - Khaki-olive canvas tarps/stowage rolls strapped over the mid-deck winch bay
 *   and deck flank for authentic 1950s engineer craft.
 * - Twin vertical diesel exhaust stacks with heat guards and rain caps.
 * - Box-truss steel lattice crane boom mounted on a rear A-frame gantry pivot
 *   and carried clear above the cab roof on a forward steel boom-rest cradle
 *   (distinct air gap in travel; raises cleanly upright in `deploy` with cable
 *   and hook block paying out).
 * - Precast concrete wall forms with timber straps and chalky concrete dust,
 *   tucked inward inside the fender line in travel (reduces visual bulk while
 *   preserving approved SZ01 scale & Q55 clearance) and sliding outward in
 *   `deploy` alongside lowering corner outrigger stabilizer jacks.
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

/**
 * Procedural poured-concrete, weathered dust, or woven canvas material matching
 * the materials.mjs texture pipeline (sRGB albedo + bump map).
 */
function createDustedSurfaceMaterial(THREE, baseHex, dustHex, {
    seed = 1200,
    roughness = 0.88,
    metalness = 0.08,
    bumpScale = 0.055,
    dustAmount = 0.45,
    topBand = false,
    weave = false,
    seamCount = 2
} = {}) {
    const size = 256;
    const rng = seededRng(seed);
    const base = hexToRgb(baseHex);
    const dust = hexToRgb(dustHex);

    const ac = document.createElement("canvas");
    ac.width = size;
    ac.height = size;
    const actx = ac.getContext("2d");

    const bc = document.createElement("canvas");
    bc.width = size;
    bc.height = size;
    const bctx = bc.getContext("2d");

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Subtle woven canvas cross-hatch if requested
    if (weave) {
        for (let i = 0; i < size; i += 4) {
            const delta = i % 8 === 0 ? 12 : -10;
            actx.fillStyle = `rgba(${clampByte(base.r + delta)},${clampByte(base.g + delta)},${clampByte(base.b + delta)},0.20)`;
            actx.fillRect(0, i, size, 2);
            actx.fillRect(i, 0, 2, size);
            bctx.fillStyle = `rgb(${clampByte(128 + delta)},${clampByte(128 + delta)},${clampByte(128 + delta)})`;
            bctx.fillRect(0, i, size, 2);
            bctx.fillRect(i, 0, 2, size);
        }
        // Subtle fold creases
        for (let f = 0; f < 4; f++) {
            const fy = Math.round(size * (0.18 + f * 0.22) + (rng() - 0.5) * 14);
            actx.fillStyle = "rgba(24,20,14,0.22)";
            actx.fillRect(0, fy, size, 4);
            actx.fillStyle = "rgba(255,245,220,0.14)";
            actx.fillRect(0, fy + 4, size, 3);
            bctx.fillStyle = "rgb(90,90,90)";
            bctx.fillRect(0, fy, size, 4);
        }
    }

    // Fine tonal mottling
    for (let i = 0; i < 900; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 2 + rng() * 12;
        const h = 2 + rng() * 10;
        const d = (rng() - 0.5) * 24;
        actx.fillStyle = `rgba(${clampByte(base.r + d)},${clampByte(base.g + d)},${clampByte(base.b + d)},0.22)`;
        actx.fillRect(x, y, w, h);
        const bv = clampByte(128 + d * 0.8);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
        bctx.fillRect(x, y, w, h);
    }

    // Form seams
    if (seamCount > 1) {
        const step = size / seamCount;
        for (let i = 1; i < seamCount; i++) {
            const p = Math.round(i * step);
            actx.fillStyle = "rgba(22,24,20,0.30)";
            actx.fillRect(p, 0, 3, size);
            actx.fillStyle = "rgba(255,255,255,0.14)";
            actx.fillRect(p + 3, 0, 2, size);
            bctx.fillStyle = "rgb(72,72,72)";
            bctx.fillRect(p, 0, 3, size);
        }
    }

    // Pale chalky concrete dust drift & speckles
    const dustPatches = Math.round(480 * dustAmount);
    for (let i = 0; i < dustPatches; i++) {
        const x = rng() * size;
        let y = rng() * size;
        if (topBand && rng() < 0.65) {
            y = rng() * size * 0.45;
        }
        const w = 4 + rng() * 20;
        const h = 3 + rng() * 14;
        const a = (0.14 + rng() * 0.34) * dustAmount;
        actx.fillStyle = `rgba(${dust.r},${dust.g},${dust.b},${a.toFixed(3)})`;
        actx.fillRect(x, y, w, h);
        const bv = clampByte(150 + rng() * 50);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.16)`;
        bctx.fillRect(x, y, w * 0.7, h * 0.7);
    }

    // Fine mineral grit speckles
    for (let i = 0; i < Math.round(520 * dustAmount); i++) {
        const x = rng() * size;
        const y = rng() * size;
        const s = 1 + rng() * 2.5;
        actx.fillStyle = `rgba(${clampByte(dust.r + 12)},${clampByte(dust.g + 12)},${clampByte(dust.b + 10)},${(0.28 + rng() * 0.32).toFixed(3)})`;
        actx.fillRect(x, y, s, s);
    }

    const map = new THREE.CanvasTexture(ac);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

/**
 * Crawler tread belt material with pale chalky concrete dust settled between
 * heavy steel grouser bars, animated across two phase offsets.
 */
function createDustedTreadMaterial(THREE, phaseOffset = 0) {
    const size = 128;
    const rng = seededRng(1290 + Math.round(phaseOffset * 100));
    const ac = document.createElement("canvas");
    ac.width = size;
    ac.height = size;
    const ctx = ac.getContext("2d");

    const bc = document.createElement("canvas");
    bc.width = size;
    bc.height = size;
    const bctx = bc.getContext("2d");

    ctx.fillStyle = "#262A2E";
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(85,85,85)";
    bctx.fillRect(0, 0, size, size);

    const linkPitch = 16;
    const shift = Math.round((phaseOffset % 1) * linkPitch);
    for (let y = -linkPitch; y < size + linkPitch; y += linkPitch) {
        const yy = y + shift;
        ctx.fillStyle = "#181B1F";
        ctx.fillRect(0, yy, size, 5);
        ctx.fillStyle = "#41484E";
        ctx.fillRect(5, yy + 6, size - 10, 7);
        // Dust-packed pad recesses & grouser edges
        ctx.fillStyle = "rgba(196, 194, 178, 0.56)";
        ctx.fillRect(8, yy + 1, size - 16, 3);
        ctx.fillStyle = "rgba(182, 180, 164, 0.34)";
        ctx.fillRect(10, yy + 7, 22, 4);
        ctx.fillRect(size - 32, yy + 7, 22, 4);

        bctx.fillStyle = "rgb(35,35,35)";
        bctx.fillRect(0, yy, size, 5);
        bctx.fillStyle = "rgb(205,205,205)";
        bctx.fillRect(6, yy + 6, size - 12, 7);
    }

    // Scattered chalky dust flecks across track top
    for (let i = 0; i < 190; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 1.5 + rng() * 5.5;
        const h = 1.5 + rng() * 4.5;
        ctx.fillStyle = `rgba(202, 200, 185, ${(0.18 + rng() * 0.34).toFixed(3)})`;
        ctx.fillRect(x, y, w, h);
    }

    const map = new THREE.CanvasTexture(ac);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.085,
        roughness: 0.90,
        metalness: 0.16
    });
}

export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    // UNCC 1950s heavy olive cast armour palette (matches a-1950-line-tank / wall-layer)
    const oliveMain = materials.createArmorMaterial("#666D50", { seed: 1201, seamCount: 4, rivetDensity: 0.92, wear: 0.50 });
    const oliveLight = materials.createArmorMaterial("#7B8162", { seed: 1202, seamCount: 3, rivetDensity: 0.72, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#565D45", { seed: 1203, seamCount: 3, rivetDensity: 0.78, wear: 0.56 });
    const boilerPlate = materials.createArmorMaterial("#5D644D", { seed: 1204, seamCount: 3, rivetDensity: 1.0, wear: 0.52 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1205, seamCount: 1, rivetDensity: 0.20, wear: 0.26 });

    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 1206, roughness: 0.54, metalness: 0.66 });
    const steel = materials.createMetalMaterial("#848D96", { seed: 1207, roughness: 0.40, metalness: 0.74 });
    const rustSteel = materials.createMetalMaterial("#684B39", { seed: 1208, roughness: 0.68, metalness: 0.52 });
    const hazardYellow = materials.createArmorMaterial("#CFA02E", { seed: 1209, seamCount: 2, rivetDensity: 0.15, wear: 0.52 });
    const timber = createDustedSurfaceMaterial(THREE, "#74573A", "#B8B5A5", {
        seed: 1210, roughness: 0.88, metalness: 0.04, dustAmount: 0.30, seamCount: 1
    });

    // Concrete dust materials for wall forms and track top surfaces (natural chalky olive-grey, never stark white)
    const concrete = createDustedSurfaceMaterial(THREE, "#898B81", "#BFBEB1", {
        seed: 1211, roughness: 0.94, metalness: 0.02, bumpScale: 0.06, dustAmount: 0.52, topBand: true, seamCount: 3
    });
    const concreteDustCap = createDustedSurfaceMaterial(THREE, "#9FA094", "#C6C5B8", {
        seed: 1212, roughness: 0.96, metalness: 0.02, bumpScale: 0.05, dustAmount: 0.64, seamCount: 2
    });
    const fenderDusted = createDustedSurfaceMaterial(THREE, "#61674D", "#B7B5A5", {
        seed: 1213, roughness: 0.86, metalness: 0.14, bumpScale: 0.05, dustAmount: 0.68, seamCount: 3
    });

    // Feathered transparent concrete-dust drift decal for fender/track tops (zero hard rectangular sticker edges)
    const makeDustDecalMaterial = (seed) => {
        const size = 128;
        const rng = seededRng(seed);
        const dc = document.createElement("canvas");
        dc.width = size;
        dc.height = size;
        const dctx = dc.getContext("2d");
        dctx.clearRect(0, 0, size, size);
        for (let i = 0; i < 180; i++) {
            const u = rng();
            const v = rng();
            // Soft elliptical falloff toward edges so dust blends seamlessly onto olive fenders
            const dx = (u - 0.5) * 2;
            const dy = (v - 0.5) * 2;
            const fade = Math.max(0, 1 - (dx * dx * 0.9 + dy * dy * 1.1));
            if (fade <= 0.02) continue;
            const r = 3 + rng() * 14;
            const a = fade * (0.14 + rng() * 0.28);
            dctx.fillStyle = `rgba(202, 200, 186, ${a.toFixed(3)})`;
            dctx.beginPath();
            dctx.arc(u * size, v * size, r, 0, Math.PI * 2);
            dctx.fill();
        }
        const map = new THREE.CanvasTexture(dc);
        if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshStandardMaterial({
            map,
            transparent: true,
            depthWrite: false,
            roughness: 0.96,
            metalness: 0.0
        });
    };
    const fenderDustDecal = makeDustDecalMaterial(1240);

    // Authentic 1950s khaki-olive canvas tarp & stowage bundles
    const canvasLight = createDustedSurfaceMaterial(THREE, "#9A8B64", "#C8C4B0", {
        seed: 1214, roughness: 0.93, metalness: 0.02, bumpScale: 0.05, dustAmount: 0.26, weave: true, seamCount: 1
    });
    const canvasDark = createDustedSurfaceMaterial(THREE, "#7B7050", "#B5B19C", {
        seed: 1215, roughness: 0.92, metalness: 0.02, bumpScale: 0.04, dustAmount: 0.20, weave: true, seamCount: 1
    });

    // Dark smoky slate-green armoured glass so restrained UNCC blue cab corners read distinctly
    const glassMat = new THREE.MeshStandardMaterial({
        color: "#2C3E45",
        roughness: 0.16,
        metalness: 0.55,
        emissive: "#162429",
        emissiveIntensity: 0.18
    });
    const headlightMat = materials.createEmissiveMaterial("#FFF0B8", 1.35);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);
    const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.55);

    const treadMatA = createDustedTreadMaterial(THREE, 0.0);
    const treadMatB = createDustedTreadMaterial(THREE, 0.5);
    const treadMatClean = materials.createTreadMaterial(0.0, "#22262A");
    const treadMeshes = [];

    const root = new THREE.Group();

    // --- Two Broad Riveted Steel Crawler Tracks (tucked slightly narrower for cleaner bulk) ---
    for (const side of [-1, 1]) {
        const tx = side * 1.24;

        const trackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.86, 4.96), oliveDark);
        trackFrame.position.set(tx, 0.58, 0.0);
        root.add(trackFrame);

        // Upper track belt with visible concrete dust settled across links
        const beltTop = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.16, 5.10), treadMatA);
        beltTop.position.set(tx, 1.00, 0.0);
        root.add(beltTop);
        treadMeshes.push(beltTop);

        const beltBot = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.16, 4.74), treadMatClean);
        beltBot.position.set(tx, 0.12, 0.0);
        root.add(beltBot);

        // Front idler & rear drive sprocket runs (dusted upper faces)
        for (const endZ of [-1, 1]) {
            const endRun = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.80, 12), treadMatA);
            endRun.rotation.z = Math.PI / 2;
            endRun.position.set(tx, 0.56, endZ * 2.40);
            root.add(endRun);
            treadMeshes.push(endRun);
        }

        // Road wheels & heavy cast sprockets
        for (const wz of [-2.36, -1.58, -0.79, 0.0, 0.79, 1.58, 2.36]) {
            const isEnd = Math.abs(wz) > 2.1;
            const r = isEnd ? 0.36 : 0.32;
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.84, 12), isEnd ? steel : boilerPlate);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(tx, 0.18 + r, wz);
            root.add(wheel);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.88, 8), darkSteel);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.18 + r, wz);
            root.add(hub);
        }

        // Concrete-dusted steel side fender mudguard skirt (no full-length team stripe)
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 5.26), fenderDusted);
        fender.position.set(tx, 1.18, 0.0);
        root.add(fender);

        // Feathered concrete-dust drift across front, mid & rear track-top fenders
        for (const [dz, len] of [[-1.92, 1.35], [0.25, 1.40], [1.96, 1.25]]) {
            const dustPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, len), fenderDustDecal);
            dustPlane.rotation.x = -Math.PI / 2;
            dustPlane.position.set(tx, 1.256, dz);
            root.add(dustPlane);
        }

        // Sloped front/rear mud flaps
        const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.10), oliveDark);
        frontFlap.position.set(tx, 1.04, -2.66);
        frontFlap.rotation.x = 0.46;
        root.add(frontFlap);

        const rearFlap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.10), oliveDark);
        rearFlap.position.set(tx, 1.04, 2.66);
        rearFlap.rotation.x = -0.36;
        root.add(rearFlap);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.08), taillightMat);
        tail.position.set(tx, 1.12, 2.68);
        root.add(tail);
    }

    // --- Main Heavy Cast-Armour Hull Deck ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 4.88), oliveDark);
    lowerHull.position.set(0, 0.78, 0.0);
    root.add(lowerHull);

    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.36, 5.04), oliveMain);
    mainDeck.position.set(0, 1.32, 0.0);
    root.add(mainDeck);

    // Subtle olive trim frame along deck edges
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.20, 0.66), oliveLight);
    glacis.position.set(0, 1.28, -2.42);
    glacis.rotation.x = 0.42;
    root.add(glacis);

    // Front riveted bumper push-bar with hazard markings & guarded headlamps
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.30, 0.34), darkSteel);
    bumper.position.set(0, 0.96, -2.62);
    root.add(bumper);
    const hazBar = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 0.37), hazardYellow);
    hazBar.position.set(0, 0.96, -2.63);
    root.add(hazBar);
    for (const hx of [-1.06, 1.06]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.18), oliveDark);
        bezel.position.set(hx, 1.28, -2.50);
        root.add(bezel);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.12), headlightMat);
        lamp.position.set(hx, 1.28, -2.58);
        root.add(lamp);
    }

    // --- Riveted Boiler-Plate Forward Cab (UNCC blue restricted strictly to cab corners!) ---
    const cabX = -0.26;
    const cabZ = -1.42;
    const cabW = 1.68;
    const cabH = 1.08;
    const cabD = 1.70;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), boilerPlate);
    cab.position.set(cabX, 1.50 + cabH * 0.5, cabZ);
    root.add(cab);

    // Heavy olive cast-armour cab roof (NO team mask!)
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.10, 0.10, cabD + 0.10), oliveLight);
    cabRoof.position.set(cabX, 2.63, cabZ);
    root.add(cabRoof);

    // Operator hatch & roof vent grille on cab roof (pure olive/steel)
    const cabHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.09, 10), oliveDark);
    cabHatch.position.set(cabX - 0.38, 2.71, cabZ + 0.26);
    root.add(cabHatch);
    const cabVent = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.30), darkSteel);
    cabVent.position.set(cabX + 0.42, 2.70, cabZ + 0.34);
    root.add(cabVent);

    // Restrained UNCC blue team paint strictly on the 4 cab corners:
    // thin flush corner wraps on the boiler-plate walls + slim roof-rim corner
    // stencils (no protruding corner pillars, no blue roof slab dominance).
    const cornerH = 0.28;
    const cornerLen = 0.30;
    const cornerWallThick = 0.025;
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const wallX = cabX + sx * (cabW * 0.5 + 0.008);
            const wallZ = cabZ + sz * (cabD * 0.5 + 0.008);

            // Side-facing flush vertical corner stripe
            const wrapSide = new THREE.Mesh(new THREE.BoxGeometry(cornerWallThick, cornerH, cornerLen), unBlue);
            wrapSide.position.set(wallX, 2.40, cabZ + sz * (cabD * 0.5 - cornerLen * 0.5));
            markTeam(wrapSide);
            root.add(wrapSide);

            // Front/rear-facing flush vertical corner stripe
            const wrapEnd = new THREE.Mesh(new THREE.BoxGeometry(cornerLen, cornerH, cornerWallThick), unBlue);
            wrapEnd.position.set(cabX + sx * (cabW * 0.5 - cornerLen * 0.5), 2.40, wallZ);
            markTeam(wrapEnd);
            root.add(wrapEnd);

            // Slim flush corner tab painted onto the olive cab roof rim (0.014m thick)
            const roofX = cabX + sx * ((cabW + 0.10) * 0.5 - cornerLen * 0.5);
            const roofZ = cabZ + sz * ((cabD + 0.10) * 0.5 - cornerLen * 0.5);
            const roofCorner = new THREE.Mesh(new THREE.BoxGeometry(cornerLen, 0.018, cornerLen), unBlue);
            roofCorner.position.set(roofX, 2.685, roofZ);
            markTeam(roofCorner);
            root.add(roofCorner);
        }
    }

    // Thick-framed armoured cab windows (front & sides)
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 0.08), glassMat);
    frontWin.position.set(cabX, 2.18, cabZ - cabD * 0.5 - 0.01);
    root.add(frontWin);
    for (const mx of [cabX - 0.36, cabX, cabX + 0.36]) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.40, 0.11), darkSteel);
        mul.position.set(mx, 2.18, cabZ - cabD * 0.5 - 0.02);
        root.add(mul);
    }
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.88), glassMat);
    sideWin.position.set(cabX - cabW * 0.5 - 0.01, 2.18, cabZ - 0.06);
    root.add(sideWin);
    const sideWinR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.72), glassMat);
    sideWinR.position.set(cabX + cabW * 0.5 + 0.01, 2.18, cabZ - 0.12);
    root.add(sideWinR);

    // Amber safety beacon on left-front cab roof (clear of the raised crane boom)
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.08, 8), darkSteel);
    beaconBase.position.set(cabX - 0.54, 2.71, cabZ - 0.54);
    root.add(beaconBase);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), beaconMat);
    beacon.position.set(cabX - 0.54, 2.83, cabZ - 0.54);
    root.add(beacon);

    // --- Twin Vertical Diesel Exhaust Stacks (right side behind cab, clear of boom) ---
    for (const sx of [0.88, 1.20]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.66, 10), rustSteel);
        stack.position.set(sx, 2.30, -0.62);
        root.add(stack);
        const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.84, 10), steel);
        guard.position.set(sx, 2.16, -0.62);
        root.add(guard);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.22), darkSteel);
        cap.position.set(sx, 3.16, -0.62);
        root.add(cap);
    }

    // --- Canvas Stowage Bundles & Covered Mid-Deck Winch Tarp ---
    // Draped khaki-olive canvas canopy over the mid-deck equipment bay (between cab and engine house)
    const midCanvas = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.42, 0.92), canvasLight);
    midCanvas.position.set(-0.08, 1.72, -0.08);
    root.add(midCanvas);
    // Slight pitched canvas ridge & leather/dark-canvas tie-down straps
    const midCanvasRidge = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.12, 0.58), canvasLight);
    midCanvasRidge.position.set(-0.08, 1.98, -0.08);
    root.add(midCanvasRidge);
    for (const sx of [-0.66, 0.52]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.96), canvasDark);
        strap.position.set(sx, 1.76, -0.08);
        root.add(strap);
    }

    // Rolled canvas tarp strapped across the forward hood/bumper rack
    const frontRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.38, 10), canvasLight);
    frontRoll.rotation.z = Math.PI / 2;
    frontRoll.position.set(0.0, 1.60, -2.36);
    root.add(frontRoll);
    for (const sx of [-0.42, 0.42]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.07, 10), darkSteel);
        band.rotation.z = Math.PI / 2;
        band.position.set(sx, 1.60, -2.36);
        root.add(band);
    }

    // --- Rear Engine House (Olive cast armour, radiator grilles & rear canvas bundle — NO team slab!) ---
    const engineBox = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.84, 2.02), oliveMain);
    engineBox.position.set(0, 1.92, 1.24);
    root.add(engineBox);

    const engineTop = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.10, 1.90), oliveLight);
    engineTop.position.set(0, 2.39, 1.24);
    root.add(engineTop);

    // Side louvered radiator panels
    for (const side of [-1, 1]) {
        const ventSide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 1.12), darkSteel);
        ventSide.position.set(side * 1.15, 1.94, 1.24);
        root.add(ventSide);
    }

    // Top radiator louver grilles & maintenance hatch
    for (const gx of [-0.58, 0.58]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.92), darkSteel);
        grille.position.set(gx, 2.46, 0.92);
        root.add(grille);
    }

    // Heavy canvas bedroll/equipment cover lashed across the rear edge of the engine house
    const rearRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 1.56, 10), canvasDark);
    rearRoll.rotation.z = Math.PI / 2;
    rearRoll.position.set(-0.14, 2.60, 2.04);
    root.add(rearRoll);
    for (const sx of [-0.58, 0.30]) {
        const rStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.08, 10), darkSteel);
        rStrap.rotation.z = Math.PI / 2;
        rStrap.position.set(sx, 2.60, 2.04);
        root.add(rStrap);
    }

    // Hoist winch drum mounted on engine house roof ahead of rear gantry
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 12), darkSteel);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0.18, 2.62, 1.12);
    root.add(winchDrum);
    for (const sx of [-0.20, 0.56]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.07, 12), steel);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(sx, 2.62, 1.12);
        root.add(flange);
    }

    // --- Rear Crane Gantry Pedestal & Forward Boom-Rest Cradle ---
    const boomX = 0.18;
    const boomPivotY = 3.08;
    const boomPivotZ = 1.52;

    // Twin heavy steel A-frame stanchions supporting the elevated crane pivot
    for (const side of [-1, 1]) {
        const gx = boomX + side * 0.42;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.34), oliveMain);
        post.position.set(gx, 2.76, boomPivotZ);
        root.add(post);

        // Diagonal rear gusset brace
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.14), darkSteel);
        brace.position.set(gx, 2.74, boomPivotZ + 0.30);
        brace.rotation.x = 0.52;
        root.add(brace);
    }
    const pivotAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 1.02, 10), steel);
    pivotAxle.rotation.z = Math.PI / 2;
    pivotAxle.position.set(boomX, boomPivotY, boomPivotZ);
    root.add(pivotAxle);

    // Forward steel boom-rest cradle rising off right edge of cab roof (clearly seats lifted boom)
    const cradleZ = -1.78;
    for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.11), darkSteel);
        leg.position.set(boomX + side * 0.30, 2.89, cradleZ);
        root.add(leg);
    }
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.18), hazardYellow);
    saddle.position.set(boomX, 3.06, cradleZ);
    root.add(saddle);

    // --- Elevated Steel Box-Truss Lattice Crane Boom (CLEAR air gap above cab & deck!) ---
    const boomPivot = new THREE.Group();
    boomPivot.position.set(boomX, boomPivotY, boomPivotZ);
    root.add(boomPivot);

    const boomLen = 3.84;
    const boomHalfW = 0.28;
    const boomH = 0.28;

    // Four chord rails (lower & upper) creating crisp 3D box-truss depth
    for (const side of [-1, 1]) {
        const loRail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, boomLen), hazardYellow);
        loRail.position.set(side * boomHalfW, 0.06, -boomLen * 0.5);
        boomPivot.add(loRail);

        const hiRail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, boomLen), hazardYellow);
        hiRail.position.set(side * boomHalfW, 0.06 + boomH, -boomLen * 0.5);
        boomPivot.add(hiRail);
    }

    // Top, bottom, and side diagonal lattice cross-bracing
    const bayCount = 5;
    const bayLen = boomLen / bayCount;
    for (let i = 0; i <= bayCount; i++) {
        const z = -i * bayLen;
        for (const by of [0.06, 0.06 + boomH]) {
            const rung = new THREE.Mesh(new THREE.BoxGeometry(boomHalfW * 2 + 0.08, 0.065, 0.065), darkSteel);
            rung.position.set(0, by, z);
            boomPivot.add(rung);
        }
        if (i < bayCount) {
            const mz = z - bayLen * 0.5;
            const diagLen = Math.hypot(bayLen, boomH);
            const diagAngle = Math.atan2(boomH, bayLen);
            for (const side of [-1, 1]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, boomH, 0.065), darkSteel);
                post.position.set(side * boomHalfW, 0.06 + boomH * 0.5, z);
                boomPivot.add(post);

                const diag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, diagLen), hazardYellow);
                diag.position.set(side * boomHalfW, 0.06 + boomH * 0.5, mz);
                diag.rotation.x = i % 2 === 0 ? diagAngle : -diagAngle;
                boomPivot.add(diag);
            }
            const topDiag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, Math.hypot(bayLen, boomHalfW * 2)), darkSteel);
            topDiag.position.set(0, 0.06 + boomH, mz);
            topDiag.rotation.y = (i % 2 === 0 ? 1 : -1) * Math.atan2(boomHalfW * 2, bayLen);
            boomPivot.add(topDiag);
        }
    }

    // Boom head sheave block & hoist hook tucked cleanly in travel
    const hookHead = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.42), darkSteel);
    hookHead.position.set(0, 0.06 + boomH * 0.5, -boomLen);
    boomPivot.add(hookHead);
    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12), steel);
    sheave.rotation.z = Math.PI / 2;
    sheave.position.set(0, 0.06 + boomH * 0.5, -boomLen - 0.10);
    boomPivot.add(sheave);

    const hookCableGroup = new THREE.Group();
    hookCableGroup.position.set(0, 0.06, -boomLen - 0.10);
    boomPivot.add(hookCableGroup);
    const hookCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), steel);
    hookCable.position.set(0, -0.31, 0);
    hookCableGroup.add(hookCable);
    const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), hazardYellow);
    hookBlock.position.set(0, -0.64, 0);
    hookCableGroup.add(hookBlock);

    // --- Concrete Wall Forms (concrete dust on forms; tucked inside fender line in travel!) ---
    const sideForms = [];
    for (const side of [-1, 1]) {
        const fg = new THREE.Group();
        fg.position.set(side * 1.44, 1.78, 0.72);
        root.add(fg);

        // Main poured-concrete slab (outer face at ±1.58, cleanly inside fender ±1.68 in travel!)
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.78, 2.38), concrete);
        fg.add(slab);

        // Heavy chalky concrete dust cap settled along the upper edge of the form
        const dustCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 2.40), concreteDustCap);
        dustCap.position.set(0, 0.41, 0);
        fg.add(dustCap);

        // Timber clamping battens strapped over each concrete form
        for (const sz of [-0.78, 0.0, 0.78]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.88, 0.12), timber);
            strap.position.set(0, 0.02, sz);
            fg.add(strap);
            const boltPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.14), darkSteel);
            boltPlate.position.set(0, 0.02, sz);
            fg.add(boltPlate);
        }

        // Steel slide-out bracket rail tucked beneath form
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 0.14), darkSteel);
        rail.position.set(-side * 0.24, -0.34, 0.0);
        fg.add(rail);

        sideForms.push({ group: fg, side });
    }

    // --- Four Corner Outrigger Stabilizer Jacks (folded inward flush in travel; deploy out & down!) ---
    const jacks = [];
    for (const [jx, jz] of [[-1.50, -1.96], [1.50, -1.96], [-1.50, 1.98], [1.50, 1.98]]) {
        const jg = new THREE.Group();
        jg.position.set(jx, 1.12, jz);
        root.add(jg);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.62, 0.20), darkSteel);
        leg.position.set(0, -0.18, 0);
        jg.add(leg);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.42), steel);
        pad.position.set(0, -0.50, 0);
        jg.add(pad);
        jacks.push({ group: jg, signX: Math.sign(jx), baseX: jx });
    }

    return {
        root,
        turret: null,
        muzzles: [],
        treadMeshes,
        treadMatA,
        treadMatB,
        applyPose(anim, frameIdx, totalFrames) {
            if (anim === "deploy") {
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                // Raise lattice crane boom upright clear of cab & cradle
                boomPivot.rotation.x = 0.02 + t * 0.88;
                // Keep hook cable hanging plumb relative to world vertical as boom rises
                hookCableGroup.rotation.x = -boomPivot.rotation.x;
                hookCable.scale.y = 1 + t * 1.15;
                hookCable.position.y = -0.31 * hookCable.scale.y;
                hookBlock.position.y = -0.64 * hookCable.scale.y;

                // Slide concrete forms outward on brackets
                for (const sf of sideForms) {
                    sf.group.position.x = sf.side * (1.44 + t * 0.80);
                }
                // Extend outrigger stabilizer jacks outward and down onto the ground
                for (const j of jacks) {
                    j.group.position.x = j.baseX + j.signX * (t * 0.64);
                    j.group.position.y = 1.12 - t * 0.56;
                }
                beaconMat.emissiveIntensity = frameIdx % 2 === 0 ? 2.4 : 1.0;
            } else {
                // Rest folded boom flat on forward cradle with clear air gap over cab roof
                boomPivot.rotation.x = 0.02;
                hookCableGroup.rotation.x = -0.02;
                hookCable.scale.y = 0.46;
                hookCable.position.y = -0.14;
                hookBlock.position.y = -0.32;

                // Forms tucked inward inside fender line for compact travel silhouette
                for (const sf of sideForms) {
                    sf.group.position.x = sf.side * 1.44;
                }
                // Outrigger jacks folded inward flush against hull corners
                for (const j of jacks) {
                    j.group.position.x = j.baseX;
                    j.group.position.y = 1.12;
                }
                beaconMat.emissiveIntensity = anim === "move" && frameIdx % 2 === 0 ? 2.0 : 1.35;
            }
        }
    };
}
