/**
 * 3D HD PBR models for Cherenkovite crystals (common cyan-blue broad prisms,
 * rich violet-blue tall spires), land & sea diesel seeps, and soft GV09 ground
 * glow sprites (RA03 / GT09 / DS15).
 *
 * Uses the exact same unit scale (1 tile = 3 world units = 48 px) and oblique
 * camera/sun conventions as `scripts/art/hd/render-hd-units.mjs`.
 *
 * Pure Three.js + Canvas2D procedural textures (no external assets, deterministic).
 */

export function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
}

/**
 * Create a sharp-faceted, slightly irregular hexagonal/pentagonal crystal prism
 * with a beveled shoulder and asymmetric pyramidal termination.
 */
export function createCrystalPrismGeometry(THREE, {
    sides = 6,
    baseR = 0.24,
    topR = 0.20,
    height = 1.0,
    tipH = 0.42,
    shoulderBevel = 0.08,
    tipSkewX = 0,
    tipSkewZ = 0,
    twist = 0,
    seed = 1
}) {
    const rng = makeRng(seed);
    const angles = [];
    const radii = [];
    for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / sides) * 0.26;
        angles.push(a);
        radii.push(0.84 + rng() * 0.30);
    }

    const pos = [];
    const uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };

    const ring = (rScale, y, angOffset = 0, sx = 0, sz = 0) =>
        angles.map((a, i) => [
            Math.cos(a + angOffset) * rScale * radii[i] + sx,
            y,
            Math.sin(a + angOffset) * rScale * radii[i] + sz
        ]);

    const rBase = ring(baseR, -0.06, 0, 0, 0);
    const rMid = ring(baseR * 0.92 + topR * 0.08, height * 0.36, twist * 0.35, tipSkewX * 0.25, tipSkewZ * 0.25);
    const rShoulder = ring(topR, height, twist * 0.85, tipSkewX * 0.65, tipSkewZ * 0.65);
    const rBevel = ring(topR * 0.72, height + tipH * shoulderBevel, twist, tipSkewX * 0.78, tipSkewZ * 0.78);
    const apex = [tipSkewX, height + tipH, tipSkewZ];

    const stitchBand = (lo, hi, v0, v1) => {
        for (let i = 0; i < sides; i++) {
            const j = (i + 1) % sides;
            const u0 = i / sides;
            const u1 = (i + 1) / sides;
            // Outward-facing CCW winding
            pushTri(lo[i], hi[i], hi[j], [u0, v0], [u0, v1], [u1, v1]);
            pushTri(lo[i], hi[j], lo[j], [u0, v0], [u1, v1], [u1, v0]);
        }
    };

    stitchBand(rBase, rMid, 0.0, 0.32);
    stitchBand(rMid, rShoulder, 0.32, 0.72);
    stitchBand(rShoulder, rBevel, 0.72, 0.80);

    for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const u0 = i / sides;
        const u1 = (i + 1) / sides;
        pushTri(rBevel[i], apex, rBevel[j], [u0, 0.80], [(u0 + u1) * 0.5, 1.0], [u1, 0.80]);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
}

/**
 * Procedural crystal surface texture: subtle horizontal mineral growth
 * striations, tiny internal frost fractures, and slight root grit/dust wear.
 */
export function createCrystalSurfaceMaps(THREE, { isRich, seed = 101 }) {
    const size = 256;
    const rng = makeRng(seed);
    const bumpCanvas = makeCanvas(size, size);
    const bctx = bumpCanvas.getContext("2d");
    const roughCanvas = makeCanvas(size, size);
    const rctx = roughCanvas.getContext("2d");
    const albedoCanvas = makeCanvas(size, size);
    const actx = albedoCanvas.getContext("2d");

    // Gradient from darker earthy/mineral root to bright luminous upper crystal
    const g = actx.createLinearGradient(0, size, 0, 0);
    if (isRich) {
        g.addColorStop(0.0, "#1E1B4B");
        g.addColorStop(0.18, "#312E81");
        g.addColorStop(0.55, "#6D28D9");
        g.addColorStop(0.86, "#A78BFA");
        g.addColorStop(1.0, "#DDD6FE");
    } else {
        g.addColorStop(0.0, "#0E4A5C");
        g.addColorStop(0.20, "#0891B2");
        g.addColorStop(0.58, "#22D3EE");
        g.addColorStop(0.88, "#67E8F9");
        g.addColorStop(1.0, "#ECFEFF");
    }
    actx.fillStyle = g;
    actx.fillRect(0, 0, size, size);

    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);

    rctx.fillStyle = isRich ? "#202020" : "#262626";
    rctx.fillRect(0, 0, size, size);

    // Subtle horizontal growth striations
    for (let i = 0; i < 42; i++) {
        const y = rng() * size;
        const a = 0.04 + rng() * 0.08;
        bctx.fillStyle = rng() > 0.5 ? `rgba(220,220,220,${a})` : `rgba(40,40,40,${a})`;
        bctx.fillRect(0, y, size, 1 + rng() * 2.2);
        actx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${a * 0.7})` : `rgba(12,18,32,${a * 0.6})`;
        actx.fillRect(0, y, size, 1 + rng() * 1.5);
    }

    // Fine internal cleavage fracture lines near upper facets
    for (let i = 0; i < 16; i++) {
        const x0 = rng() * size;
        const y0 = rng() * size * 0.85;
        const len = 12 + rng() * 34;
        const ang = (rng() - 0.5) * 1.4;
        actx.strokeStyle = isRich ? "rgba(221,214,254,0.38)" : "rgba(236,254,255,0.44)";
        actx.lineWidth = 0.8 + rng() * 1.0;
        actx.beginPath();
        actx.moveTo(x0, y0);
        actx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
        actx.stroke();

        bctx.strokeStyle = "rgba(240,240,240,0.45)";
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(x0, y0);
        bctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
        bctx.stroke();
    }

    // Subtle dirt / dark mineral dust clinging to crystal base (wear)
    for (let i = 0; i < 90; i++) {
        const x = rng() * size;
        const y = size * (0.76 + Math.pow(rng(), 0.7) * 0.24);
        const r = 1.5 + rng() * 5.0;
        actx.fillStyle = `rgba(38, 34, 30, ${0.08 + rng() * 0.16})`;
        actx.beginPath();
        actx.arc(x, y, r, 0, Math.PI * 2);
        actx.fill();
        rctx.fillStyle = `rgba(180, 180, 180, ${0.22 + rng() * 0.28})`;
        rctx.beginPath();
        rctx.arc(x, y, r * 1.1, 0, Math.PI * 2);
        rctx.fill();
    }

    const map = new THREE.CanvasTexture(albedoCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    return { map, bumpMap, roughnessMap };
}

/**
 * Procedural cracked mineral ground disk with glowing fissures radiating from
 * beneath the erupting crystals (transparent ragged border so no square/circle seam!).
 */
export function createCrackedGroundMesh(THREE, { isRich, stage, seed = 7 }) {
    const size = 256;
    const rng = makeRng(seed + stage * 13);
    const frac = stage / 11; // 0..1
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;

    ctx.clearRect(0, 0, size, size);

    // Organic dark scorched/mineralized soil patch fading smoothly to alpha 0
    const patchR = (isRich ? 58 : 66) + frac * (isRich ? 34 : 38);
    const bg = ctx.createRadialGradient(cx, cy, patchR * 0.12, cx, cy, patchR);
    if (isRich) {
        bg.addColorStop(0.0, "rgba(26, 16, 42, 0.90)");
        bg.addColorStop(0.45, "rgba(38, 22, 56, 0.66)");
        bg.addColorStop(0.75, "rgba(34, 24, 38, 0.28)");
        bg.addColorStop(1.0, "rgba(28, 22, 26, 0)");
    } else {
        bg.addColorStop(0.0, "rgba(18, 42, 52, 0.86)");
        bg.addColorStop(0.45, "rgba(24, 52, 60, 0.62)");
        bg.addColorStop(0.76, "rgba(34, 42, 42, 0.26)");
        bg.addColorStop(1.0, "rgba(30, 32, 28, 0)");
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, patchR, 0, Math.PI * 2);
    ctx.fill();

    // Inner glowing seepage right under the crystal core
    const innerR = 14 + frac * 34;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, innerR);
    if (isRich) {
        glow.addColorStop(0.0, `rgba(196, 181, 253, ${0.42 + frac * 0.34})`);
        glow.addColorStop(0.48, `rgba(109, 40, 217, ${0.26 + frac * 0.28})`);
        glow.addColorStop(1.0, "rgba(49, 46, 129, 0)");
    } else {
        glow.addColorStop(0.0, `rgba(236, 254, 255, ${0.40 + frac * 0.30})`);
        glow.addColorStop(0.48, `rgba(34, 211, 238, ${0.24 + frac * 0.26})`);
        glow.addColorStop(1.0, "rgba(14, 116, 144, 0)");
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Radial jagged cracks opening out of the ground
    const crackCount = 4 + Math.round(frac * 6);
    for (let i = 0; i < crackCount; i++) {
        let ang = (i / crackCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
        let px = cx + Math.cos(ang) * (4 + rng() * 6);
        let py = cy + Math.sin(ang) * (4 + rng() * 6);
        const segs = 3 + Math.floor(rng() * 3);
        const maxLen = (24 + frac * 54) * (0.65 + rng() * 0.5);
        const pts = [[px, py]];
        for (let s = 0; s < segs; s++) {
            ang += (rng() - 0.5) * 0.72;
            const step = maxLen / segs;
            px += Math.cos(ang) * step;
            py += Math.sin(ang) * step;
            pts.push([px, py]);
        }
        // Dark fissure
        ctx.strokeStyle = "rgba(8, 10, 14, 0.90)";
        ctx.lineWidth = (3.4 + frac * 2.8);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();

        // Luminous mineral glow peeking inside the crack
        ctx.strokeStyle = isRich
            ? `rgba(167, 139, 250, ${0.42 + frac * 0.34})`
            : `rgba(103, 232, 249, ${0.42 + frac * 0.32})`;
        ctx.lineWidth = 1.2 + frac * 1.1;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        const litSegs = Math.max(2, Math.floor(pts.length * 0.78));
        for (let k = 1; k < litSegs; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
    }

    // Scattered mineral dust flecks around cracks
    for (let i = 0; i < 18 + Math.round(frac * 44); i++) {
        const a = rng() * Math.PI * 2;
        const dist = 10 + Math.pow(rng(), 0.75) * patchR * 0.85;
        const dx = cx + Math.cos(a) * dist;
        const dy = cy + Math.sin(a) * dist;
        const r = 1.0 + rng() * 2.2;
        ctx.fillStyle = isRich
            ? (rng() > 0.45 ? "rgba(196, 181, 253, 0.65)" : "rgba(109, 40, 217, 0.55)")
            : (rng() > 0.45 ? "rgba(236, 254, 255, 0.62)" : "rgba(34, 211, 238, 0.52)");
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const planeSize = isRich ? 2.65 : 2.95;
    const geo = new THREE.PlaneGeometry(planeSize, planeSize);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        roughness: 0.92,
        metalness: 0.05
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.01;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 0;
    return mesh;
}

/**
 * Add small beveled mineral-dusted earth/rock shards pushed up around the
 * roots where the crystals break through the crust.
 */
export function addHeavedRockChips(THREE, group, { count, radius, scaleBase, isRich, seed }) {
    const rng = makeRng(seed);
    const rockMat = new THREE.MeshStandardMaterial({
        color: isRich ? 0x4c475a : 0x565952,
        roughness: 0.94,
        metalness: 0.04
    });
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.6;
        const r = radius * (0.50 + rng() * 0.62);
        const s = scaleBase * (0.55 + rng() * 0.65);
        const geo = new THREE.DodecahedronGeometry(s, 0);
        geo.scale(1.1 + rng() * 0.45, 0.34 + rng() * 0.22, 0.8 + rng() * 0.45);
        const chip = new THREE.Mesh(geo, rockMat);
        chip.position.set(Math.cos(a) * r, s * 0.14, Math.sin(a) * r);
        chip.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
        chip.castShadow = true;
        chip.receiveShadow = true;
        chip.renderOrder = 1;
        group.add(chip);
    }
}

/**
 * Build one Cherenkovite crystal cluster (`isRich = false` -> common cyan-blue
 * broad prisms; `isRich = true` -> rich violet-blue tall needle spires).
 * `stage` is in `[0..11]`.
 */
export function buildCherenkovite(THREE, { isRich = false, stage = 11 }) {
    const clampedStage = Math.max(0, Math.min(11, stage | 0));
    const frac = clampedStage / 11;
    const root = new THREE.Group();
    const seed = isRich ? 911 : 419;
    const rng = makeRng(seed);

    // Cracked mineral ground with glowing fissures
    root.add(createCrackedGroundMesh(THREE, { isRich, stage: clampedStage, seed }));

    // Heaved rock chips at the roots
    addHeavedRockChips(THREE, root, {
        count: 4 + Math.round(frac * 7),
        radius: (isRich ? 0.58 : 0.72) * (0.45 + frac * 0.62),
        scaleBase: 0.085 + frac * 0.055,
        isRich,
        seed: seed + 77
    });

    const maps = createCrystalSurfaceMaps(THREE, { isRich, seed: seed + 33 });

    // Outer translucent crystal shell (high clearcoat, crisp facet highlights)
    const outerMat = new THREE.MeshPhysicalMaterial({
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: 0.035,
        roughnessMap: maps.roughnessMap,
        roughness: isRich ? 0.12 : 0.14,
        metalness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
        reflectivity: 0.95,
        emissive: new THREE.Color(isRich ? 0x4c1d95 : 0x0891b2),
        emissiveIntensity: isRich ? 0.48 : 0.44,
        transparent: true,
        opacity: isRich ? 0.70 : 0.66,
        depthWrite: false
    });

    // Bright internal Cherenkov core shining through the outer facets
    const coreMat = new THREE.MeshStandardMaterial({
        color: isRich ? 0xf3e8ff : 0xecfeff,
        emissive: new THREE.Color(isRich ? 0xc4b5fd : 0x67e8f9),
        emissiveIntensity: isRich ? 1.85 : 1.75,
        roughness: 0.22,
        metalness: 0.0
    });

    // Hotter tiny white-tinted inner heart spine
    const heartMat = new THREE.MeshBasicMaterial({
        color: isRich ? 0xf5f3ff : 0xf0fdff
    });

    const placeShard = ({ x, z, baseR, topR, height, tipH, leanX, leanZ, yaw, sides, shardSeed }) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.set(leanZ, yaw, -leanX);

        const skewX = (Math.sin(shardSeed * 1.3) * 0.06) * baseR * 3;
        const skewZ = (Math.cos(shardSeed * 1.7) * 0.06) * baseR * 3;

        const outerGeo = createCrystalPrismGeometry(THREE, {
            sides,
            baseR,
            topR,
            height,
            tipH,
            shoulderBevel: 0.09,
            tipSkewX: skewX,
            tipSkewZ: skewZ,
            twist: (Math.sin(shardSeed * 0.9)) * 0.08,
            seed: shardSeed
        });
        const outer = new THREE.Mesh(outerGeo, outerMat);
        outer.castShadow = true;
        outer.receiveShadow = true;
        outer.renderOrder = 3;

        const coreGeo = createCrystalPrismGeometry(THREE, {
            sides: Math.max(4, sides - 1),
            baseR: baseR * 0.50,
            topR: topR * 0.44,
            height: height * 0.72,
            tipH: tipH * 0.55,
            shoulderBevel: 0.06,
            tipSkewX: skewX * 0.45,
            tipSkewZ: skewZ * 0.45,
            seed: shardSeed + 19
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.position.y = height * 0.04;
        core.renderOrder = 2;

        const heartGeo = createCrystalPrismGeometry(THREE, {
            sides: 4,
            baseR: baseR * 0.22,
            topR: topR * 0.16,
            height: height * 0.50,
            tipH: tipH * 0.35,
            seed: shardSeed + 41
        });
        const heart = new THREE.Mesh(heartGeo, heartMat);
        heart.position.y = height * 0.10;
        heart.renderOrder = 1;

        g.add(heart, core, outer);
        root.add(g);
    };

    if (isRich) {
        // Rich Cherenkovite: tight crown of tall razor-sharp violet-blue spires
        // Generate full deterministic spire list so growth stages add/grow coherently!
        const maxCount = 13;
        const specs = [];
        // Dominant central obelisk spire
        specs.push({
            minStage: 0,
            x: 0.0,
            z: 0.02,
            maxH: 1.98,
            maxTip: 0.72,
            maxBaseR: 0.24,
            maxTopR: 0.145,
            leanX: 0.05,
            leanZ: -0.04,
            yaw: 0.42,
            sides: 6,
            shardSeed: 901
        });
        for (let i = 1; i < maxCount; i++) {
            const tier = i <= 4 ? 1 : (i <= 8 ? 2 : 3);
            const ang = (i / (maxCount - 1)) * Math.PI * 2 + (rng() - 0.5) * 0.42;
            const ringR = tier === 1 ? (0.28 + rng() * 0.14) : (tier === 2 ? (0.48 + rng() * 0.22) : (0.64 + rng() * 0.24));
            const maxH = tier === 1 ? (1.28 + rng() * 0.38) : (tier === 2 ? (0.86 + rng() * 0.36) : (0.56 + rng() * 0.28));
            const maxBaseR = tier === 1 ? (0.145 + rng() * 0.04) : (0.115 + rng() * 0.04);
            specs.push({
                minStage: i <= 2 ? 0 : Math.min(10, Math.floor((i - 1) * 0.9)),
                x: Math.cos(ang) * ringR,
                z: Math.sin(ang) * ringR * 0.85,
                maxH,
                maxTip: maxH * (0.36 + rng() * 0.12),
                maxBaseR,
                maxTopR: maxBaseR * (0.52 + rng() * 0.12),
                leanX: Math.cos(ang) * (0.12 + rng() * 0.18),
                leanZ: Math.sin(ang) * (0.12 + rng() * 0.18),
                yaw: rng() * Math.PI * 2,
                sides: i % 2 === 0 ? 6 : 5,
                shardSeed: 910 + i * 17
            });
        }
        for (const s of specs) {
            if (clampedStage < s.minStage) continue;
            const localT = Math.min(1, (clampedStage - s.minStage + 1) / Math.max(2, 12 - s.minStage));
            const scale = 0.28 + Math.pow(localT, 0.72) * 0.72;
            placeShard({
                x: s.x * (0.55 + frac * 0.45),
                z: s.z * (0.55 + frac * 0.45),
                baseR: s.maxBaseR * (0.52 + scale * 0.48),
                topR: s.maxTopR * (0.52 + scale * 0.48),
                height: s.maxH * scale,
                tipH: s.maxTip * scale,
                leanX: s.leanX,
                leanZ: s.leanZ,
                yaw: s.yaw,
                sides: s.sides,
                shardSeed: s.shardSeed
            });
        }
    } else {
        // Common Cherenkovite: broad chunky pale cyan-blue hexagonal prisms
        const maxCount = 12;
        const specs = [];
        // Central broad chunky prism
        specs.push({
            minStage: 0,
            x: -0.06,
            z: 0.04,
            maxH: 0.90,
            maxTip: 0.34,
            maxBaseR: 0.36,
            maxTopR: 0.31,
            leanX: -0.14,
            leanZ: 0.08,
            yaw: 0.25,
            sides: 6,
            shardSeed: 401
        });
        for (let i = 1; i < maxCount; i++) {
            const inner = i <= 4;
            const ang = (i / (maxCount - 1)) * Math.PI * 2 + (rng() - 0.5) * 0.48;
            const ringR = inner ? (0.34 + rng() * 0.18) : (0.64 + rng() * 0.28);
            const maxH = inner ? (0.58 + rng() * 0.28) : (0.32 + rng() * 0.24);
            const maxBaseR = inner ? (0.25 + rng() * 0.08) : (0.18 + rng() * 0.07);
            specs.push({
                minStage: i <= 2 ? 0 : Math.min(10, Math.floor((i - 1) * 0.95)),
                x: Math.cos(ang) * ringR,
                z: Math.sin(ang) * ringR * 0.85,
                maxH,
                maxTip: maxH * (0.34 + rng() * 0.14),
                maxBaseR,
                maxTopR: maxBaseR * (0.82 + rng() * 0.12),
                leanX: Math.cos(ang) * (0.22 + rng() * 0.26),
                leanZ: Math.sin(ang) * (0.20 + rng() * 0.22),
                yaw: rng() * Math.PI * 2,
                sides: 6,
                shardSeed: 410 + i * 19
            });
        }
        for (const s of specs) {
            if (clampedStage < s.minStage) continue;
            const localT = Math.min(1, (clampedStage - s.minStage + 1) / Math.max(2, 12 - s.minStage));
            const scale = 0.26 + Math.pow(localT, 0.72) * 0.74;
            placeShard({
                x: s.x * (0.55 + frac * 0.45),
                z: s.z * (0.55 + frac * 0.45),
                baseR: s.maxBaseR * (0.52 + scale * 0.48),
                topR: s.maxTopR * (0.52 + scale * 0.48),
                height: s.maxH * scale,
                tipH: s.maxTip * scale,
                leanX: s.leanX,
                leanZ: s.leanZ,
                yaw: s.yaw,
                sides: s.sides,
                shardSeed: s.shardSeed
            });
        }
    }

    return root;
}

/**
 * Procedural rainbow thin-film crude oil texture for land & sea diesel seeps.
 * Uses soft feathered radial gradients and swirling organic lobes (no hard arc lines!).
 */
function createOilSlickTexture(THREE, { phase = 0, isMarine = false }) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    const drawOrganicPath = (radius, phaseOff = 0, freqA = 3, ampA = 0.09, freqB = 5, ampB = 0.05) => {
        ctx.beginPath();
        const segs = 48;
        for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const wob = 1 + Math.sin(a * freqA + phaseOff) * ampA + Math.cos(a * freqB - phaseOff * 1.3) * ampB;
            const px = cx + Math.cos(a) * radius * wob;
            const py = cy + Math.sin(a) * radius * wob * (isMarine ? 0.86 : 0.88);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
    };

    // Soft concentric expanding water ripples (sea only)
    if (isMarine) {
        for (let r = 0; r < 2; r++) {
            const rp = ((phase / (Math.PI * 2)) + r * 0.5) % 1;
            const rad = 64 + rp * 48;
            const alpha = (1 - rp) * 0.28;
            ctx.strokeStyle = `rgba(196, 232, 248, ${alpha})`;
            ctx.lineWidth = 2.0;
            drawOrganicPath(rad, r * 1.2 + phase * 0.3, 4, 0.04, 7, 0.02);
            ctx.stroke();
        }
    }

    // Soft outer feathered oil-soaked soil (land) or translucent slick fringe (sea)
    const outerR = isMarine ? 104 : 102;
    const outerGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, outerR);
    if (isMarine) {
        outerGrad.addColorStop(0.0, "rgba(8, 12, 20, 0.94)");
        outerGrad.addColorStop(0.45, "rgba(12, 18, 28, 0.72)");
        outerGrad.addColorStop(0.74, "rgba(22, 32, 46, 0.30)");
        outerGrad.addColorStop(1.0, "rgba(22, 32, 46, 0.0)");
    } else {
        outerGrad.addColorStop(0.0, "rgba(10, 10, 12, 0.98)");
        outerGrad.addColorStop(0.56, "rgba(24, 19, 14, 0.90)");
        outerGrad.addColorStop(0.78, "rgba(44, 34, 24, 0.50)");
        outerGrad.addColorStop(1.0, "rgba(40, 30, 20, 0.0)");
    }
    ctx.fillStyle = outerGrad;
    drawOrganicPath(outerR, 0.6, 3, 0.08, 5, 0.05);
    ctx.fill();

    // Soft swirling iridescent rainbow thin-film sheen (overlapping radial blooms)
    const rainbowLobes = [
        { rgb: "168, 85, 247", ang: 0.25, dist: isMarine ? 46 : 42, rad: isMarine ? 50 : 44, a: 0.52 },
        { rgb: "236, 72, 153", ang: 1.45, dist: isMarine ? 44 : 40, rad: isMarine ? 46 : 40, a: 0.44 },
        { rgb: "245, 158, 11", ang: 2.55, dist: isMarine ? 40 : 38, rad: isMarine ? 42 : 36, a: 0.42 },
        { rgb: "16, 185, 129", ang: 3.70, dist: isMarine ? 46 : 42, rad: isMarine ? 48 : 42, a: 0.48 },
        { rgb: "34, 211, 238", ang: 4.95, dist: isMarine ? 48 : 44, rad: isMarine ? 52 : 44, a: 0.54 }
    ];
    for (const lobe of rainbowLobes) {
        const lx = cx + Math.cos(lobe.ang + Math.sin(phase + lobe.ang) * 0.22) * lobe.dist;
        const ly = cy + Math.sin(lobe.ang + Math.cos(phase + lobe.ang) * 0.18) * lobe.dist * 0.85;
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, lobe.rad);
        g.addColorStop(0.0, `rgba(${lobe.rgb}, ${lobe.a})`);
        g.addColorStop(0.48, `rgba(${lobe.rgb}, ${lobe.a * 0.48})`);
        g.addColorStop(1.0, `rgba(${lobe.rgb}, 0.0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly, lobe.rad, 0, Math.PI * 2);
        ctx.fill();
    }

    // Thick pitch-black central crude core leaving the shimmering rainbow rim exposed
    const coreR = isMarine ? 54 : 58;
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreR);
    core.addColorStop(0.0, "rgba(4, 5, 7, 1.0)");
    core.addColorStop(0.58, "rgba(7, 9, 13, 0.96)");
    core.addColorStop(0.84, "rgba(10, 14, 20, 0.62)");
    core.addColorStop(1.0, "rgba(10, 14, 20, 0.0)");
    ctx.fillStyle = core;
    drawOrganicPath(coreR, -0.4 + phase * 0.05, 3, 0.07, 4, 0.05);
    ctx.fill();

    // Subtle soft oil highlight shimmer curling along upper-left meniscus
    const hl = ctx.createRadialGradient(cx - 22, cy - 18, 2, cx - 22, cy - 18, 30);
    hl.addColorStop(0.0, "rgba(210, 238, 255, 0.24)");
    hl.addColorStop(0.5, "rgba(140, 210, 240, 0.08)");
    hl.addColorStop(1.0, "rgba(140, 210, 240, 0.0)");
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.arc(cx - 22, cy - 18, 30, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Build a 3D land diesel seep: continuous organic oil-soaked soil crater rim,
 * thick glossy black crude oil pool, iridescent rainbow thin-film edge, and
 * slow rising/bursting oil bubbles.
 */
export function buildDieselSeep(THREE, { frame = 0, frames = 8 }) {
    const t = (frame % frames) / frames;
    const phase = t * Math.PI * 2;
    const root = new THREE.Group();

    // Oil-soaked wet ground + soft swirling rainbow slick base plane
    const tex = createOilSlickTexture(THREE, { phase, isMarine: false });
    const basePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(3.3, 3.3).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    basePlane.position.y = 0.01;
    basePlane.renderOrder = 0;
    root.add(basePlane);

    // Subtle matte organic mud berm (continuous displaced ring, NOT separate black balls!)
    const rimGeo = new THREE.TorusGeometry(0.95, 0.095, 10, 36);
    rimGeo.rotateX(Math.PI / 2);
    const pos = rimGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const a = Math.atan2(vz, vx);
        const r = Math.hypot(vx, vz);
        const wob = 1 + Math.sin(a * 3 + 0.7) * 0.07 + Math.cos(a * 5 - 1.1) * 0.04;
        const hScale = 0.48 + Math.sin(a * 4 + 1.3) * 0.16;
        pos.setXYZ(i, vx * wob, Math.max(-0.02, vy * hScale), vz * wob * 0.88);
    }
    rimGeo.computeVertexNormals();
    const mudMat = new THREE.MeshStandardMaterial({
        color: 0x3a3026,
        roughness: 0.92,
        metalness: 0.02,
        transparent: true,
        opacity: 0.78
    });
    const rim = new THREE.Mesh(rimGeo, mudMat);
    rim.position.y = 0.01;
    rim.receiveShadow = true;
    rim.renderOrder = 1;
    root.add(rim);

    // Glossy 3D crude oil meniscus in center (subtle so soft rainbow edge shines around it!)
    const poolGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.024, 32, 1);
    poolGeo.scale(1.04, 1.0, 0.88);
    const poolMat = new THREE.MeshPhysicalMaterial({
        color: 0x05070a,
        roughness: 0.05,
        metalness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 1.0,
        iridescenceIOR: 1.52,
        iridescenceThicknessRange: [180, 580],
        transparent: true,
        opacity: 0.86
    });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.y = 0.02;
    pool.receiveShadow = true;
    pool.renderOrder = 2;
    root.add(pool);

    // Slow rising oil bubbles with warm-sky glossy specular highlights + delicate burst rings
    const bubbleSpecs = [
        { ox: -0.24, oz: -0.10, off: 0.00, maxR: 0.17 },
        { ox: 0.24, oz: 0.08, off: 0.25, maxR: 0.15 },
        { ox: -0.04, oz: 0.22, off: 0.50, maxR: 0.19 },
        { ox: 0.15, oz: -0.23, off: 0.75, maxR: 0.13 }
    ];
    const bubbleMat = new THREE.MeshPhysicalMaterial({
        color: 0x202634,
        emissive: new THREE.Color(0x3b355e),
        emissiveIntensity: 0.28,
        roughness: 0.04,
        metalness: 0.42,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        iridescence: 1.0,
        iridescenceIOR: 1.62,
        iridescenceThicknessRange: [240, 660]
    });
    for (const b of bubbleSpecs) {
        const bp = (t + b.off) % 1;
        const bx = b.ox + Math.sin(phase + b.off * 6) * 0.035;
        const bz = b.oz + Math.cos(phase + b.off * 6) * 0.025;
        if (bp < 0.76) {
            const k = bp / 0.76;
            const r = 0.045 + Math.sin(k * Math.PI * 0.5) * b.maxR;
            const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), bubbleMat);
            dome.scale.set(1.0, 0.88, 1.0);
            dome.position.set(bx, 0.032, bz);
            dome.castShadow = true;
            dome.renderOrder = 3;
            root.add(dome);
        } else {
            const k = (bp - 0.76) / 0.24;
            const popR = b.maxR * (0.9 + k * 0.95);
            const popGeo = new THREE.TorusGeometry(popR, 0.02 * (1 - k * 0.45), 6, 20);
            popGeo.rotateX(Math.PI / 2);
            const popMat = new THREE.MeshBasicMaterial({
                color: 0xe6c88a,
                transparent: true,
                opacity: (1 - k) * 0.72
            });
            const pop = new THREE.Mesh(popGeo, popMat);
            pop.position.set(bx, 0.042, bz);
            pop.renderOrder = 3;
            root.add(pop);
        }
    }

    return root;
}

/**
 * Build a 3D offshore marine oil seep: thick dark crude slick, bright rainbow
 * sheen floating on water, concentric water ripples, and bubbling gas domes.
 */
export function buildMarineSeep(THREE, { frame = 0, frames = 6 }) {
    const t = (frame % frames) / frames;
    const phase = t * Math.PI * 2;
    const root = new THREE.Group();

    const tex = createOilSlickTexture(THREE, { phase, isMarine: true });
    const slickPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    slickPlane.position.y = 0.01;
    slickPlane.renderOrder = 0;
    root.add(slickPlane);

    // Subtle glossy 3D crude core pad floating at sea level
    const coreGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.025, 28, 1);
    coreGeo.scale(1.12, 1.0, 0.88);
    const coreMat = new THREE.MeshPhysicalMaterial({
        color: 0x070a10,
        roughness: 0.05,
        metalness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        iridescence: 1.0,
        iridescenceIOR: 1.55,
        iridescenceThicknessRange: [160, 620],
        transparent: true,
        opacity: 0.88
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.y = 0.02;
    core.renderOrder = 1;
    root.add(core);

    // Bubbling subsea gas/oil domes + delicate foam rings
    const bubbleSpecs = [
        { ox: -0.34, oz: -0.14, off: 0.00, maxR: 0.17 },
        { ox: 0.30, oz: -0.06, off: 0.20, maxR: 0.14 },
        { ox: -0.08, oz: 0.22, off: 0.40, maxR: 0.16 },
        { ox: 0.20, oz: 0.24, off: 0.60, maxR: 0.12 },
        { ox: 0.02, oz: -0.26, off: 0.80, maxR: 0.15 }
    ];
    const gasBubbleMat = new THREE.MeshPhysicalMaterial({
        color: 0xbfe9ff,
        emissive: new THREE.Color(0x0ea5e9),
        emissiveIntensity: 0.26,
        roughness: 0.04,
        metalness: 0.15,
        clearcoat: 1.0,
        iridescence: 1.0,
        transparent: true,
        opacity: 0.78
    });
    for (const b of bubbleSpecs) {
        const bp = (t + b.off) % 1;
        const bx = b.ox + Math.sin(phase + b.off * 8) * 0.04;
        const bz = b.oz + Math.cos(phase + b.off * 8) * 0.03;
        if (bp < 0.74) {
            const k = bp / 0.74;
            const r = 0.04 + Math.sin(k * Math.PI * 0.5) * b.maxR;
            const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), gasBubbleMat);
            dome.position.set(bx, 0.03, bz);
            dome.renderOrder = 3;
            root.add(dome);
        } else {
            const k = (bp - 0.74) / 0.26;
            const ringR = b.maxR * (0.9 + k * 1.15);
            const ringGeo = new THREE.TorusGeometry(ringR, 0.02 * (1 - k * 0.5), 6, 20);
            ringGeo.rotateX(Math.PI / 2);
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0xdcf4ff,
                transparent: true,
                opacity: (1 - k) * 0.75
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.position.set(bx, 0.038, bz);
            ring.renderOrder = 3;
            root.add(ring);
        }
    }

    return root;
}
