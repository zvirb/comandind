/**
 * RA10 — Diseased, leafless Cherenkovite spore trees as seeded 3D PBR models.
 *
 * Three climate sets (`n-spore-tree-temperate`, `n-spore-tree-desert`,
 * `n-spore-tree-winter`), each with 4 distinct leaning/gnarled silhouettes:
 *   - temperate: dead gnarled oaks & twisted olives on grass
 *   - desert:    sun-bleached dead acacias in sand
 *   - winter:    bare frosted birches with peeling pale bark in snow
 *
 * Zero leaves, zero green, zero round blobs/flowers/fruit.
 * Camera/sun/scale match `render-nature.mjs` & vehicles: 1 unit = 16 px (1 tile = 3 units).
 */

export const SPORE_TREE_SIZE = [160, 160];
export const SPORE_TREE_ANCHOR = [0.42, 0.62];

export const SPORE_TREE_IDLE_FRAMES = 4;
export const SPORE_TREE_IDLE_FPS = 4;
export const SPORE_TREE_VENT_FRAMES = 6;
export const SPORE_TREE_VENT_FPS = 6;

export const SPORE_TREE_VARIANTS = 4;

/**
 * spriteId -> array of 4 variant descriptors.
 * `seed` gives deterministic geometry; `archetype` picks distinct silhouettes.
 */
export const SPORE_TREE_CATALOG = {
    "n-spore-tree-temperate": [
        { name: "v0", archetype: "oak-lean", seed: 1101 },
        { name: "v1", archetype: "olive-twin", seed: 1202 },
        { name: "v2", archetype: "oak-hunch", seed: 1303 },
        { name: "v3", archetype: "oak-splinter", seed: 1404 }
    ],
    "n-spore-tree-desert": [
        { name: "v0", archetype: "acacia-wide", seed: 2101 },
        { name: "v1", archetype: "acacia-twin", seed: 2202 },
        { name: "v2", archetype: "acacia-tall", seed: 2303 },
        { name: "v3", archetype: "acacia-snag", seed: 2404 }
    ],
    "n-spore-tree-winter": [
        { name: "v0", archetype: "birch-lean", seed: 3101 },
        { name: "v1", archetype: "birch-twin", seed: 3202 },
        { name: "v2", archetype: "birch-bowed", seed: 3303 },
        { name: "v3", archetype: "birch-clump", seed: 3404 }
    ]
};

/** Build sprite.json animation table for a spore tree sheet. */
export function buildSporeTreeAnimations() {
    const animations = {};
    for (let v = 0; v < SPORE_TREE_VARIANTS; v++) {
        animations[`v${v}-idle`] = { frames: SPORE_TREE_IDLE_FRAMES, fps: SPORE_TREE_IDLE_FPS, loop: true };
        animations[`v${v}-vent`] = { frames: SPORE_TREE_VENT_FRAMES, fps: SPORE_TREE_VENT_FPS, loop: true };
    }
    return animations;
}

const CLIMATE_PALETTES = {
    temperate: {
        bark: ["#595149", "#4a433b", "#6b635a", "#3e3730"],
        innerWood: "#2d2520",
        peelOuter: "#6a6157",
        peelInner: "#7d6854",
        rot: "#171412",
        mound: ["#4a3f34", "#3d342b", "#574a3c"],
        twigs: ["#4b433a", "#5f554b", "#39332c"],
        frost: 0,
        birchBands: false
    },
    desert: {
        bark: ["#7a6b5a", "#665848", "#8f806e", "#54473a"],
        innerWood: "#3b3025",
        peelOuter: "#94846f",
        peelInner: "#a8957b",
        rot: "#1e1914",
        mound: ["#8f7a5c", "#7e6a4e", "#a18b6a"],
        twigs: ["#7a6a56", "#8f7f69", "#5c4f40"],
        frost: 0,
        birchBands: false
    },
    winter: {
        bark: ["#b8b3aa", "#a6a097", "#c6c1b7", "#8e887f"],
        innerWood: "#342e2b",
        peelOuter: "#cfc9be",
        peelInner: "#7c6b5d",
        rot: "#16161a",
        mound: ["#505259", "#40434a", "#6a6d75"],
        twigs: ["#5a544f", "#736c66", "#45413e"],
        frost: 0.72,
        birchBands: true
    }
};

function makeRng(seed) {
    let state = Math.imul(seed + 1, 2654435761) >>> 0;
    const rnd = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
        rnd,
        range: (a, b) => a + rnd() * (b - a),
        int: (a, b) => Math.floor(a + rnd() * (b - a + 0.999)),
        pick: (arr) => arr[Math.floor(rnd() * arr.length)]
    };
}

function makeDustTexture(THREE, mode = "wisp") {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);
    if (mode === "wisp") {
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.48);
        g.addColorStop(0, "rgba(210, 240, 255, 0.92)");
        g.addColorStop(0.28, "rgba(130, 206, 250, 0.66)");
        g.addColorStop(0.62, "rgba(96, 178, 228, 0.32)");
        g.addColorStop(1, "rgba(86, 160, 212, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, size * 0.48, size * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, size * 0.42);
        g.addColorStop(0, "rgba(235, 250, 255, 1.0)");
        g.addColorStop(0.42, "rgba(110, 206, 255, 0.72)");
        g.addColorStop(1, "rgba(80, 175, 240, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
}

/**
 * Build one diseased spore tree frame.
 * Returns `{ body, glow, dust, shadowMeshes }` groups so the renderer can
 * shoot separate color, emissive glow, translucent wind-dust, and shadow passes.
 */
export function buildSporeTree(THREE, climate, variantIndex, animation = "idle", frame = 0, totalFrames = 4) {
    const spriteId = `n-spore-tree-${climate}`;
    const list = SPORE_TREE_CATALOG[spriteId];
    if (!list) throw new Error(`Unknown spore tree climate: ${climate}`);
    const spec = list[variantIndex % list.length];
    const pal = CLIMATE_PALETTES[climate];
    const rng = makeRng(spec.seed);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    const isVent = animation === "vent";
    const tNorm = totalFrames > 0 ? frame / totalFrames : 0;

    // Vein glow pulse & vent opening curves
    let veinPulse;
    let openAmt;
    if (isVent) {
        const ventCurve = [0.45, 0.78, 1.0, 0.95, 0.72, 0.48];
        const vFactor = ventCurve[frame % ventCurve.length];
        veinPulse = 1.05 + vFactor * 0.85;
        openAmt = 0.45 + vFactor * 0.55;
    } else {
        const idleCurve = [0.42, 0.74, 1.0, 0.64];
        veinPulse = 0.48 + idleCurve[frame % idleCurve.length] * 0.62;
        openAmt = 0.12 + veinPulse * 0.16;
    }

    const body = new THREE.Group();
    const glow = new THREE.Group();
    const dust = new THREE.Group();
    const shadowMeshes = [];

    const tmpColor = new THREE.Color();
    const barkColors = pal.bark.map((h) => new THREE.Color(h));
    const rotColor = new THREE.Color(pal.rot);
    const innerColor = new THREE.Color(pal.innerWood);
    const frostColor = new THREE.Color("#d9e4ec");
    const lenticelColor = new THREE.Color("#2b2928");
    const darkCrackColor = new THREE.Color("#141211");

    const barkMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.93,
        metalness: 0.0,
        flatShading: false
    });
    const peelMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.0,
        side: THREE.DoubleSide
    });
    const solidMat = (hex, rough = 0.94, doubleSide = false) =>
        new THREE.MeshStandardMaterial({
            color: hex,
            roughness: rough,
            metalness: 0.0,
            side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
        });

    // Cherenkovite pale blue vein material (never green!)
    const veinCoreColor = new THREE.Color(0x38c8ff).lerp(new THREE.Color(0xe6f8ff), Math.min(1, veinPulse * 0.36));
    const veinMat = new THREE.MeshBasicMaterial({
        color: veinCoreColor.clone().multiplyScalar(0.85 + 0.55 * veinPulse)
    });
    const veinGlowMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x28b6ff).lerp(new THREE.Color(0x9ee6ff), Math.min(1, veinPulse * 0.38)),
        transparent: true,
        opacity: Math.min(1, 0.52 + 0.44 * veinPulse)
    });

    const addBody = (geom, mat = barkMat, castShadow = true) => {
        const m = new THREE.Mesh(geom, mat);
        m.castShadow = castShadow;
        m.receiveShadow = true;
        body.add(m);
        if (castShadow) shadowMeshes.push(m);
        return m;
    };

    const addGlow = (geom, mat = veinGlowMat) => {
        const m = new THREE.Mesh(geom, mat);
        glow.add(m);
        return m;
    };

    /** Continuous fluted, twisted, vertex-colored branch/trunk loft. */
    const loftLimb = (pts, radii, {
        radialSegs = 10,
        lengthSegs = Math.max(8, (pts.length - 1) * 5),
        ridges = 4,
        ridgeAmp = 0.14,
        twist = 1.1,
        rotBase = 0,
        crackAngle = null,
        crackDepth = 0.35,
        crackWidth = 0.32,
        frostAmt = pal.frost,
        barkTone = 1.0,
        brokenTip = false,
        castShadow = true
    } = {}) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const rSample = (t) => {
            const x = t * (radii.length - 1);
            const i0 = Math.min(radii.length - 1, Math.floor(x));
            const i1 = Math.min(radii.length - 1, i0 + 1);
            const f = x - i0;
            return radii[i0] * (1 - f) + radii[i1] * f;
        };

        const frames = curve.computeFrenetFrames(lengthSegs, false);
        const positions = [];
        const colors = [];
        const indices = [];

        const baseCol = rng.pick(barkColors);
        const secCol = rng.pick(barkColors);
        const barkPhase = rng.range(0, Math.PI * 2);

        const stride = radialSegs + 1;
        const crackPoints = [];

        for (let i = 0; i <= lengthSegs; i++) {
            const t = i / lengthSegs;
            const c = curve.getPoint(t);
            const N = frames.normals[i];
            const B = frames.binormals[i];
            const baseR = Math.max(0.008, rSample(t));
            const localCrack = crackAngle !== null ? crackAngle + Math.sin(t * 5.2 + barkPhase) * 0.25 : null;

            for (let j = 0; j <= radialSegs; j++) {
                const u = j / radialSegs;
                const a = u * Math.PI * 2;
                const rWave = Math.sin(a * ridges + t * twist * Math.PI * 2 + barkPhase);
                const rWave2 = Math.cos(a * (ridges * 2 + 1) - t * 3.1 + barkPhase * 0.7);
                let r = baseR * (1 + rWave * ridgeAmp + rWave2 * ridgeAmp * 0.42);

                // Root flare near t = 0 for trunk
                if (rotBase > 0 && t < 0.25) {
                    const f = 1 - t / 0.25;
                    r *= 1 + f * f * 0.26 * (0.65 + 0.35 * Math.cos(a * 5 + barkPhase));
                }

                // Broken splintered tip jaggedness
                let yShift = 0;
                if (brokenTip && i === lengthSegs) {
                    r *= 0.28 + 0.55 * Math.abs(Math.sin(a * 2.5 + barkPhase));
                    yShift = Math.sin(a * 3 + barkPhase) * baseR * 1.4;
                }

                // Longitudinal split crack
                let inCrack = 0;
                if (localCrack !== null && t > 0.05 && t < 0.92) {
                    let da = Math.abs(Math.atan2(Math.sin(a - localCrack), Math.cos(a - localCrack)));
                    if (da < crackWidth) {
                        const env = Math.sin(Math.PI * ((t - 0.05) / 0.87));
                        inCrack = (1 - da / crackWidth) * Math.min(1, env * 1.45);
                        r *= 1 - crackDepth * inCrack;
                    }
                }

                const radialDir = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
                const px = c.x + radialDir.x * r + (yShift ? frames.tangents[i].x * yShift : 0);
                const py = c.y + radialDir.y * r + (yShift ? frames.tangents[i].y * yShift : 0);
                const pz = c.z + radialDir.z * r + (yShift ? frames.tangents[i].z * yShift : 0);
                positions.push(px, py, pz);

                // Bark colour variation (never green!)
                const nMix = 0.5 + 0.5 * Math.sin(a * 2.3 + t * 9.0 + barkPhase);
                tmpColor.copy(baseCol).lerp(secCol, nMix).multiplyScalar(barkTone * (0.9 + 0.16 * rWave));

                // Horizontal birch lenticel scars
                if (pal.birchBands) {
                    const bandNoise = Math.sin(t * 48 + barkPhase * 1.7 + Math.sin(a * 2) * 1.1);
                    if (bandNoise > 0.72 && Math.cos(a * 0.5 + t * 5) > -0.2) {
                        tmpColor.lerp(lenticelColor, 0.78);
                    }
                }

                // Dark rot climbing from base
                if (rotBase > 0 && t < 0.42) {
                    const rf = Math.max(0, 1 - t / 0.42) * rotBase;
                    const patch = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(a * 3.1 + t * 6.0 + barkPhase));
                    tmpColor.lerp(rotColor, Math.min(0.92, rf * patch));
                }

                // Inner dark crack rot
                if (inCrack > 0.15) {
                    tmpColor.lerp(darkCrackColor, Math.min(0.95, inCrack * 0.95));
                }

                // Frost on upward-facing surfaces in winter
                if (frostAmt > 0) {
                    const up = Math.max(0, radialDir.y);
                    const sunSide = Math.max(0, -radialDir.x * 0.45 - radialDir.z * 0.35 + 0.25);
                    const frost = Math.max(0, (up * 0.85 + sunSide * 0.25 - 0.24) * frostAmt * (0.7 + 0.4 * rWave2));
                    if (frost > 0.02) {
                        tmpColor.lerp(frostColor, Math.min(0.84, frost));
                    }
                }

                colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
            }

            if (localCrack !== null && t > 0.08 && t < 0.88) {
                const radialDir = N.clone().multiplyScalar(Math.cos(localCrack)).addScaledVector(B, Math.sin(localCrack)).normalize();
                const vr = baseR * (1 - crackDepth * 0.58) + 0.015;
                crackPoints.push(c.clone().addScaledVector(radialDir, vr));
            }
        }

        for (let i = 0; i < lengthSegs; i++) {
            for (let j = 0; j < radialSegs; j++) {
                const a = i * stride + j;
                const b = a + stride;
                const c = b + 1;
                const d = a + 1;
                indices.push(a, b, d, b, c, d);
            }
        }

        // End cap if not splintered
        if (!brokenTip) {
            const topCenterIdx = positions.length / 3;
            const cTop = curve.getPoint(1);
            positions.push(cTop.x, cTop.y, cTop.z);
            colors.push(innerColor.r, innerColor.g, innerColor.b);
            const ring = lengthSegs * stride;
            for (let j = 0; j < radialSegs; j++) {
                indices.push(ring + j, topCenterIdx, ring + j + 1);
            }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        addBody(geom, barkMat, castShadow);

        return { curve, rSample, frames, crackPoints };
    };

    /** Thin glowing Cherenkovite vein filament tucked inside a crack. */
    const addVeinAlong = (points, radius = 0.022, glowScale = 1.9) => {
        if (points.length < 2) return;
        const c = new THREE.CatmullRomCurve3(points);
        const coreGeom = new THREE.TubeGeometry(c, Math.max(8, points.length * 2), radius, 5, false);
        addBody(coreGeom, veinMat, false);
        const glowGeom = new THREE.TubeGeometry(c, Math.max(8, points.length * 2), radius * glowScale, 5, false);
        addGlow(glowGeom, veinGlowMat);
    };

    /** Jagged secondary crack vein branching across bark. */
    const addCrackVeinOnLimb = (limbInfo, tStart, tEnd, angleBase, radius = 0.022) => {
        const steps = 6;
        const pts = [];
        for (let i = 0; i <= steps; i++) {
            const f = i / steps;
            const t = tStart + (tEnd - tStart) * f;
            const c = limbInfo.curve.getPoint(t);
            const idx = Math.min(limbInfo.frames.normals.length - 1, Math.round(t * (limbInfo.frames.normals.length - 1)));
            const N = limbInfo.frames.normals[idx];
            const B = limbInfo.frames.binormals[idx];
            const ang = angleBase + Math.sin(f * Math.PI * 2.5 + rng.range(0, 1)) * 0.22;
            const dir = N.clone().multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang)).normalize();
            const r = limbInfo.rSample(t) * 1.02;
            pts.push(c.clone().addScaledVector(dir, r));
        }
        addVeinAlong(pts, radius, 1.85);
    };

    /** Peeling bark flap curled outward from the trunk. */
    const addPeelFlap = (limbInfo, tStart, angle, width = 0.22, len = 0.55) => {
        const idx = Math.min(limbInfo.frames.normals.length - 1, Math.round(tStart * (limbInfo.frames.normals.length - 1)));
        const c = limbInfo.curve.getPoint(tStart);
        const N = limbInfo.frames.normals[idx];
        const B = limbInfo.frames.binormals[idx];
        const T = limbInfo.frames.tangents[idx];
        const radial = N.clone().multiplyScalar(Math.cos(angle)).addScaledVector(B, Math.sin(angle)).normalize();
        const side = T.clone().cross(radial).normalize();
        const rBase = limbInfo.rSample(tStart) * 0.96;

        const segs = 5;
        const positions = [];
        const colors = [];
        const indices = [];
        const outer = new THREE.Color(pal.peelOuter);
        const inner = new THREE.Color(pal.peelInner);

        for (let i = 0; i <= segs; i++) {
            const f = i / segs;
            const curlOut = f * f * (0.14 + rng.range(0.06, 0.14));
            const curlDown = -len * f * (1 - 0.15 * f);
            const w = width * (1 - 0.45 * f);
            const base = c.clone()
                .addScaledVector(radial, rBase + curlOut)
                .addScaledVector(T, curlDown);
            const left = base.clone().addScaledVector(side, -w * 0.5);
            const right = base.clone().addScaledVector(side, w * 0.5);
            const col = outer.clone().lerp(inner, f * 0.55);
            if (pal.frost > 0) col.lerp(frostColor, Math.max(0, radial.y) * pal.frost * 0.45);
            positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
            colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
        }
        for (let i = 0; i < segs; i++) {
            const a = i * 2;
            indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        addBody(geom, peelMat, true);
    };

    /** Swollen diseased burl / lump or open sunken canker sore on trunk/limb. */
    const addDiseaseSore = (limbInfo, t, angle, size = 0.22, open = true) => {
        const idx = Math.min(limbInfo.frames.normals.length - 1, Math.round(t * (limbInfo.frames.normals.length - 1)));
        const c = limbInfo.curve.getPoint(t);
        const N = limbInfo.frames.normals[idx];
        const B = limbInfo.frames.binormals[idx];
        const T = limbInfo.frames.tangents[idx];
        const radial = N.clone().multiplyScalar(Math.cos(angle)).addScaledVector(B, Math.sin(angle)).normalize();
        const r = limbInfo.rSample(t);
        const pos = c.clone().addScaledVector(radial, r * 0.84);

        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), radial);
        const g = new THREE.IcosahedronGeometry(size, 1);
        const p = g.attributes.position;
        const cArr = [];
        const base = rng.pick(barkColors);
        for (let i = 0; i < p.count; i++) {
            let x = p.getX(i) * (0.85 + 0.22 * Math.sin(i * 3.1));
            let y = p.getY(i) * 0.56;
            let z = p.getZ(i) * (1.28 + 0.16 * Math.cos(i * 2.3));
            // Push center in to form a dark sunken open sore
            const distXZ = Math.hypot(x / size, z / (size * 1.25));
            const tc = base.clone();
            if (open && y > 0 && distXZ < 0.65) {
                y *= 0.2;
                tc.lerp(rotColor, 0.88);
            } else if (distXZ > 0.72) {
                tc.lerp(innerColor, 0.45);
            }
            p.setXYZ(i, x, y, z);
            cArr.push(tc.r, tc.g, tc.b);
        }
        g.setAttribute("color", new THREE.Float32BufferAttribute(cArr, 3));
        g.computeVertexNormals();
        const m = addBody(g, barkMat, true);
        m.position.copy(pos);
        m.quaternion.copy(q);

        if (open) {
            const slit = new THREE.BoxGeometry(size * 0.22, size * 0.18, size * 1.15);
            const sm = addBody(slit, veinMat, false);
            sm.position.copy(c).addScaledVector(radial, r * 0.99);
            sm.quaternion.setFromUnitVectors(V(0, 0, 1), T);
            const gm = addGlow(new THREE.BoxGeometry(size * 0.45, size * 0.24, size * 1.25), veinGlowMat);
            gm.position.copy(sm.position);
            gm.quaternion.copy(sm.quaternion);
        }
    };

    const ventOrigins = [];

    /**
     * Small half-open woody spore growth / split vent (NO round blobs!).
     * Two angled jagged bark-lip shells flanking a dark throat & glowing cyan slit.
     */
    const addSporeGrowth = (limbInfo, t, angle, scale = 1.0) => {
        const idx = Math.min(limbInfo.frames.normals.length - 1, Math.round(t * (limbInfo.frames.normals.length - 1)));
        const c = limbInfo.curve.getPoint(t);
        const N = limbInfo.frames.normals[idx];
        const B = limbInfo.frames.binormals[idx];
        const T = limbInfo.frames.tangents[idx];
        const radial = N.clone().multiplyScalar(Math.cos(angle)).addScaledVector(B, Math.sin(angle)).normalize();
        const side = T.clone().cross(radial).normalize();
        const upDir = radial.clone().cross(side).normalize();
        const r = limbInfo.rSample(t);
        const base = c.clone().addScaledVector(radial, r * 0.90);

        const rotM = new THREE.Matrix4().makeBasis(side, radial, upDir);
        const qBase = new THREE.Quaternion().setFromRotationMatrix(rotM);

        const lipColor = new THREE.Color(pal.bark[0]).lerp(new THREE.Color("#2b3640"), 0.5);
        const lipMat = solidMat(lipColor, 0.88);
        const throatMat = solidMat(pal.rot, 0.95);

        // Two tilted jagged beak/lip halves that split open during venting
        const s = scale * 1.28;
        for (const sgn of [-1, 1]) {
            const lipGeom = new THREE.ConeGeometry(0.115 * s, 0.36 * s, 5);
            lipGeom.scale(0.55, 1.0, 1.38);
            const lip = addBody(lipGeom, lipMat, true);
            const spread = (0.045 + openAmt * 0.105) * s * sgn;
            const tilt = new THREE.Quaternion().setFromAxisAngle(upDir, sgn * (0.28 + openAmt * 0.45));
            lip.position.copy(base)
                .addScaledVector(radial, 0.08 * s)
                .addScaledVector(side, spread);
            lip.quaternion.copy(tilt).multiply(qBase);
        }

        // Dark recessed throat wedge
        const throat = addBody(new THREE.BoxGeometry(0.095 * (0.45 + openAmt) * s, 0.15 * s, 0.27 * s), throatMat, false);
        throat.position.copy(base).addScaledVector(radial, 0.06 * s);
        throat.quaternion.copy(qBase);

        // Pale blue crystalline spore core sliver inside the split
        const coreGeom = new THREE.OctahedronGeometry(0.082 * s, 0);
        coreGeom.scale(0.5 + openAmt * 0.6, 1.2, 1.5);
        const core = addBody(coreGeom, veinMat, false);
        core.position.copy(base).addScaledVector(radial, (0.09 + openAmt * 0.06) * s);
        core.quaternion.copy(qBase);

        const glowCoreGeom = new THREE.OctahedronGeometry(0.14 * s, 0);
        glowCoreGeom.scale(0.7 + openAmt * 0.85, 1.35, 1.65);
        const glowCore = addGlow(glowCoreGeom, veinGlowMat);
        glowCore.position.copy(core.position);
        glowCore.quaternion.copy(qBase);

        ventOrigins.push({
            pos: base.clone().addScaledVector(radial, 0.16 * s),
            dir: radial.clone()
        });
    };

    /** Recursive bare twisted branches ending in thin broken twigs. */
    const addTwigFork = (from, dir, len, r, depth, { spread = 0.72, twistAmt = 0.18, flatBias = 0 } = {}) => {
        const upLift = flatBias > 0 ? Math.max(-0.08, dir.y * (1 - flatBias * 0.65) + 0.04) : dir.y;
        const dNorm = V(dir.x, upLift, dir.z).normalize();
        const mid = from.clone()
            .addScaledVector(dNorm, len * 0.52)
            .add(V(rng.range(-1, 1), rng.range(-0.18, 0.26), rng.range(-1, 1)).multiplyScalar(len * twistAmt));
        const end = from.clone()
            .addScaledVector(dNorm, len)
            .add(V(rng.range(-1, 1), rng.range(-0.22, 0.24), rng.range(-1, 1)).multiplyScalar(len * twistAmt * 0.9));

        const info = loftLimb(
            [from, mid, end],
            [r, r * 0.74, r * (depth === 0 ? 0.36 : 0.56)],
            {
                radialSegs: depth >= 2 ? 7 : 5,
                lengthSegs: depth >= 2 ? 7 : 4,
                ridges: 3,
                ridgeAmp: depth >= 2 ? 0.12 : 0.07,
                twist: rng.range(-0.6, 0.6),
                brokenTip: depth === 0,
                barkTone: rng.range(0.86, 1.06),
                castShadow: true
            }
        );

        // Occasional thin glowing vein creeping onto heavy lower branch
        if (depth >= 2 && rng.rnd() < 0.7) {
            addCrackVeinOnLimb(info, 0.05, 0.62, rng.range(0, Math.PI * 2), Math.max(0.014, r * 0.19));
        }
        // Occasional small spore growth on thick primary branch
        if (depth >= 2 && ventOrigins.length < 4 && rng.rnd() < 0.55) {
            addSporeGrowth(info, rng.range(0.22, 0.52), rng.range(-1.4, 1.4), rng.range(0.75, 0.95));
        }

        if (depth === 0) {
            // 1-2 fine snapped side-splinters so silhouette feels authentically skeletal
            if (rng.rnd() < 0.65) {
                const sa = rng.range(0, Math.PI * 2);
                const sd = dNorm.clone().add(V(Math.cos(sa) * 0.8, rng.range(0.05, 0.45), Math.sin(sa) * 0.8)).normalize();
                const sFrom = mid.clone().lerp(end, rng.range(0.15, 0.7));
                const sTo = sFrom.clone().addScaledVector(sd, len * rng.range(0.45, 0.78));
                loftLimb([sFrom, sTo], [Math.max(0.018, r * 0.48), 0.011], {
                    radialSegs: 4,
                    lengthSegs: 3,
                    ridges: 2,
                    ridgeAmp: 0.04,
                    brokenTip: true,
                    barkTone: 0.92
                });
            }
            return;
        }

        const kids = depth >= 2 ? rng.int(2, 3) : 2;
        const turn = rng.range(0, Math.PI * 2);
        for (let i = 0; i < kids; i++) {
            const a = turn + (i / kids) * Math.PI * 2 + rng.range(-0.42, 0.42);
            const nextDir = dNorm.clone()
                .add(V(Math.cos(a) * spread, flatBias > 0 ? rng.range(-0.08, 0.14) : rng.range(-0.05, 0.34), Math.sin(a) * spread))
                .normalize();
            const isBrokenStub = depth === 1 && i === kids - 1 && rng.rnd() < 0.32;
            const childLen = len * rng.range(isBrokenStub ? 0.38 : 0.62, isBrokenStub ? 0.56 : 0.86);
            addTwigFork(end, nextDir, childLen, r * 0.56, isBrokenStub ? 0 : depth - 1, { spread: spread * 1.05, twistAmt, flatBias });
        }
    };

    /** Heavy splayed roots lifting cracked mounds + irregular ground rot & curled bark/twigs. */
    const addRootsAndGroundDebris = (rootCount, baseRadius, moundScale = 1.0) => {
        // Subtle irregular black-rot root stain tucked directly under the root flare (never a hard flat disc)
        for (let ri = 0; ri < 4; ri++) {
            const ra = (ri / 4) * Math.PI * 2 + rng.range(-0.35, 0.35);
            const rDist = baseRadius * rng.range(0.3, 0.85);
            const stainG = new THREE.IcosahedronGeometry(baseRadius * rng.range(0.85, 1.25), 1);
            stainG.scale(rng.range(1.1, 1.5), 0.1, rng.range(0.85, 1.25));
            const stain = addBody(stainG, solidMat(pal.rot, 1.0), false);
            stain.position.set(Math.cos(ra) * rDist, 0.015, Math.sin(ra) * rDist);
            stain.rotation.y = ra;
        }

        const startA = rng.range(0, Math.PI * 2);
        for (let i = 0; i < rootCount; i++) {
            const a = startA + (i / rootCount) * Math.PI * 2 + rng.range(-0.28, 0.28);
            const outX = Math.cos(a);
            const outZ = Math.sin(a);
            const reach = baseRadius * rng.range(3.0, 4.4);
            const archH = rng.range(0.18, 0.34);

            const rPts = [
                V(outX * baseRadius * 0.45, rng.range(0.32, 0.56), outZ * baseRadius * 0.45),
                V(outX * reach * 0.42, archH, outZ * reach * 0.42),
                V(outX * reach * 0.78, 0.08, outZ * reach * 0.78),
                V(outX * reach, -0.02, outZ * reach)
            ];
            const rootInfo = loftLimb(rPts, [baseRadius * 0.44, baseRadius * 0.28, baseRadius * 0.16, 0.03], {
                radialSegs: 6,
                lengthSegs: 8,
                ridges: 3,
                ridgeAmp: 0.15,
                rotBase: 0.82,
                barkTone: 0.9,
                castShadow: true
            });

            // Glowing crack running down major roots
            if (i < 4 && rng.rnd() < 0.8) {
                addCrackVeinOnLimb(rootInfo, 0.06, 0.76, Math.PI * 0.22, 0.024);
            }

            // Lifted/cracked soil mound shoved up beside the root
            const moundG = new THREE.IcosahedronGeometry(0.22 * moundScale * rng.range(0.8, 1.2), 1);
            moundG.scale(rng.range(1.1, 1.55), rng.range(0.26, 0.42), rng.range(0.85, 1.25));
            const moundCol = new THREE.Color(rng.pick(pal.mound));
            const mp = moundG.attributes.position;
            const mc = [];
            for (let k = 0; k < mp.count; k++) {
                const vx = mp.getX(k);
                const vy = mp.getY(k);
                const vz = mp.getZ(k);
                mp.setXYZ(k, vx * (1 + rng.range(-0.18, 0.18)), vy, vz * (1 + rng.range(-0.18, 0.18)));
                const c = moundCol.clone().multiplyScalar(vy > 0.02 ? 1.05 : 0.74);
                if (pal.frost > 0 && vy > 0.03) c.lerp(frostColor, pal.frost * 0.55);
                mc.push(c.r, c.g, c.b);
            }
            moundG.setAttribute("color", new THREE.Float32BufferAttribute(mc, 3));
            moundG.computeVertexNormals();
            const mound = addBody(moundG, barkMat, true);
            mound.position.set(outX * reach * 0.48, 0.04, outZ * reach * 0.48);
            mound.rotation.y = a + rng.range(-0.4, 0.4);
        }

        // Fallen tapered curled bark splinters close to the root zone
        const barkStrips = rng.int(4, 6);
        for (let i = 0; i < barkStrips; i++) {
            const a = rng.range(0, Math.PI * 2);
            const dist = rng.range(0.55, 1.25);
            const len = rng.range(0.24, 0.48);
            const ang = rng.range(0, Math.PI * 2);
            const f = V(Math.cos(a) * dist, 0.03, Math.sin(a) * dist);
            const m = f.clone().add(V(Math.cos(ang) * len * 0.5, rng.range(0.03, 0.07), Math.sin(ang) * len * 0.5));
            const t = f.clone().add(V(Math.cos(ang) * len, 0.02, Math.sin(ang) * len));
            loftLimb([f, m, t], [0.026, 0.052, 0.014], {
                radialSegs: 4,
                lengthSegs: 3,
                ridges: 2,
                ridgeAmp: 0.14,
                brokenTip: true,
                barkTone: rng.range(0.75, 1.0),
                castShadow: false
            });
        }

        // Fallen broken dead twigs strewn around root ring
        const twigCount = rng.int(5, 8);
        for (let i = 0; i < twigCount; i++) {
            const a = rng.range(0, Math.PI * 2);
            const dist = rng.range(0.55, 1.55);
            const ang = rng.range(0, Math.PI * 2);
            const l = rng.range(0.28, 0.68);
            const f = V(Math.cos(a) * dist, 0.035, Math.sin(a) * dist);
            const t = f.clone().add(V(Math.cos(ang) * l, 0.03, Math.sin(ang) * l));
            const m = f.clone().lerp(t, 0.5).add(V(0, rng.range(0.02, 0.06), 0));
            loftLimb([f, m, t], [0.032, 0.022, 0.011], {
                radialSegs: 4,
                lengthSegs: 3,
                ridges: 2,
                ridgeAmp: 0.05,
                brokenTip: true,
                barkTone: rng.range(0.78, 1.0),
                castShadow: false
            });
        }
    };

    /**
     * Build one leaning crooked main trunk with cracks, veins, peeling flaps,
     * swollen cankers, spore growths, and recursive bare forked branches.
     */
    const buildTrunkAndCrown = ({
        basePos = V(0, 0, 0),
        leanX,
        leanZ,
        height,
        baseR,
        topR,
        crackAngle,
        boughs,
        growthCount = 3,
        addRoots = true,
        flatBias = 0,
        spread = 0.78
    }) => {
        if (addRoots) addRootsAndGroundDebris(rng.int(5, 6), baseR, Math.min(1.25, baseR / 0.28));

        const pts = [
            basePos.clone().add(V(0, -0.04, 0)),
            basePos.clone().add(V(leanX * 0.25 + rng.range(-0.14, 0.14), height * 0.28, leanZ * 0.22 + rng.range(-0.12, 0.12))),
            basePos.clone().add(V(leanX * 0.62 + rng.range(-0.16, 0.16), height * 0.62, leanZ * 0.58 + rng.range(-0.14, 0.14))),
            basePos.clone().add(V(leanX, height, leanZ))
        ];
        const info = loftLimb(pts, [baseR * 1.18, baseR * 0.88, baseR * 0.64, topR], {
            radialSegs: 11,
            lengthSegs: 16,
            ridges: 5,
            ridgeAmp: 0.15,
            twist: rng.range(0.65, 1.25),
            rotBase: 0.92,
            crackAngle,
            crackDepth: 0.36,
            crackWidth: 0.38,
            brokenTip: true,
            castShadow: true
        });

        // Glowing Cherenkovite veins inside main crack + secondary cracks
        if (info.crackPoints.length >= 2) {
            addVeinAlong(info.crackPoints, 0.038, 2.35);
        }
        addCrackVeinOnLimb(info, 0.12, 0.78, crackAngle + Math.PI * 0.55, 0.028);
        addCrackVeinOnLimb(info, 0.08, 0.56, crackAngle - Math.PI * 0.65, 0.026);
        addCrackVeinOnLimb(info, 0.18, 0.66, crackAngle + 0.18, 0.022);

        // Peeling bark flaps curling away from the trunk
        const flapCount = rng.int(4, 6);
        for (let i = 0; i < flapCount; i++) {
            addPeelFlap(info, rng.range(0.22, 0.78), rng.range(0, Math.PI * 2), rng.range(0.14, 0.24), rng.range(0.38, 0.68));
        }

        // Swollen lumps and open canker sores on the trunk
        addDiseaseSore(info, rng.range(0.24, 0.42), crackAngle + 0.55, baseR * 0.72, true);
        addDiseaseSore(info, rng.range(0.52, 0.72), crackAngle - 0.95, baseR * 0.62, rng.rnd() < 0.6);

        // Half-open spore growths positioned on front/upper-facing angles so clearly visible
        for (let i = 0; i < growthCount; i++) {
            const gt = 0.28 + (i / Math.max(1, growthCount)) * 0.48;
            const ga = crackAngle + (i - 1) * 1.15 + rng.range(-0.3, 0.3);
            addSporeGrowth(info, gt, ga, rng.range(0.9, 1.15));
        }

        // Bare twisted branching crown
        for (const b of boughs) {
            const from = info.curve.getPoint(b.t);
            const dir = V(b.dx, b.dy, b.dz).normalize();
            addTwigFork(from, dir, b.len, b.r ?? info.rSample(b.t) * 0.72, b.depth ?? 2, {
                spread: b.spread ?? spread,
                twistAmt: b.twist ?? 0.2,
                flatBias
            });
        }
    };

    // ---- 12 distinct diseased, leafless silhouettes ----
    switch (spec.archetype) {
        // TEMPERATE: dead gnarled oaks & twisted olives
        case "oak-lean":
            buildTrunkAndCrown({
                leanX: 0.72, leanZ: 0.25, height: 2.85, baseR: 0.36, topR: 0.14,
                crackAngle: 1.2,
                boughs: [
                    { t: 0.64, dx: -1.15, dy: 0.72, dz: 0.32, len: 1.55, depth: 2 },
                    { t: 0.76, dx: 0.95, dy: 0.85, dz: -0.58, len: 1.52, depth: 2 },
                    { t: 0.86, dx: 0.28, dy: 1.05, dz: 0.88, len: 1.38, depth: 2 },
                    { t: 0.96, dx: 0.42, dy: 1.15, dz: -0.18, len: 1.15, depth: 2 },
                    { t: 0.52, dx: -0.92, dy: 0.28, dz: -0.82, len: 1.15, depth: 1 }
                ]
            });
            break;
        case "olive-twin":
            buildTrunkAndCrown({
                leanX: -0.45, leanZ: 0.22, height: 2.25, baseR: 0.38, topR: 0.15,
                crackAngle: 1.8,
                boughs: [
                    { t: 0.62, dx: -1.15, dy: 0.86, dz: -0.35, len: 1.58, r: 0.22, depth: 2 },
                    { t: 0.66, dx: 1.12, dy: 0.78, dz: 0.42, len: 1.62, r: 0.21, depth: 2 },
                    { t: 0.86, dx: -0.22, dy: 1.02, dz: 0.92, len: 1.35, depth: 2 },
                    { t: 0.92, dx: 0.35, dy: 1.12, dz: -0.78, len: 1.25, depth: 2 }
                ]
            });
            break;
        case "oak-hunch":
            buildTrunkAndCrown({
                leanX: 0.92, leanZ: -0.18, height: 2.55, baseR: 0.37, topR: 0.13,
                crackAngle: 0.95,
                boughs: [
                    { t: 0.55, dx: 1.32, dy: 0.25, dz: 0.52, len: 1.58, r: 0.2, depth: 2 },
                    { t: 0.72, dx: -0.95, dy: 0.88, dz: -0.55, len: 1.48, depth: 2 },
                    { t: 0.84, dx: 0.82, dy: 0.98, dz: -0.68, len: 1.32, depth: 2 },
                    { t: 0.96, dx: -0.15, dy: 1.12, dz: 0.72, len: 1.28, depth: 2 }
                ]
            });
            break;
        case "oak-splinter":
            buildTrunkAndCrown({
                leanX: -0.62, leanZ: -0.15, height: 3.25, baseR: 0.34, topR: 0.11,
                crackAngle: 1.5,
                boughs: [
                    { t: 0.58, dx: 1.12, dy: 0.65, dz: 0.48, len: 1.48, depth: 2 },
                    { t: 0.68, dx: -1.18, dy: 0.72, dz: -0.35, len: 1.42, depth: 2 },
                    { t: 0.82, dx: 0.35, dy: 1.05, dz: -0.95, len: 1.25, depth: 2 },
                    { t: 0.92, dx: -0.52, dy: 1.15, dz: 0.55, len: 1.08, depth: 1 },
                    { t: 0.98, dx: 0.12, dy: 1.2, dz: 0.08, len: 0.65, depth: 1 }
                ]
            });
            break;

        // DESERT: sun-bleached dead acacias (broad skeletal umbrella forks, zero leaves)
        case "acacia-wide":
            buildTrunkAndCrown({
                leanX: 0.58, leanZ: 0.18, height: 2.35, baseR: 0.27, topR: 0.12,
                crackAngle: 1.35, flatBias: 0.68, spread: 0.86,
                boughs: [
                    { t: 0.72, dx: -1.35, dy: 0.52, dz: 0.38, len: 1.68, r: 0.16, depth: 2 },
                    { t: 0.78, dx: 1.32, dy: 0.48, dz: -0.45, len: 1.65, r: 0.15, depth: 2 },
                    { t: 0.86, dx: 0.32, dy: 0.56, dz: 1.22, len: 1.52, r: 0.14, depth: 2 },
                    { t: 0.92, dx: -0.35, dy: 0.58, dz: -1.18, len: 1.45, r: 0.14, depth: 2 }
                ]
            });
            break;
        case "acacia-twin":
            buildTrunkAndCrown({
                leanX: -0.46, leanZ: 0.22, height: 2.15, baseR: 0.28, topR: 0.11,
                crackAngle: 1.75, flatBias: 0.62, spread: 0.78,
                boughs: [
                    { t: 0.54, dx: 1.28, dy: 0.68, dz: 0.35, len: 1.56, r: 0.17, depth: 2 },
                    { t: 0.68, dx: -1.02, dy: 0.62, dz: -0.48, len: 1.38, r: 0.16, depth: 2 },
                    { t: 0.88, dx: -0.14, dy: 0.55, dz: 1.12, len: 1.28, depth: 2 },
                    { t: 0.94, dx: 0.42, dy: 0.62, dz: -0.92, len: 1.22, depth: 1 }
                ]
            });
            break;
        case "acacia-tall":
            buildTrunkAndCrown({
                leanX: 0.42, leanZ: -0.22, height: 2.95, baseR: 0.25, topR: 0.1,
                crackAngle: 1.15, flatBias: 0.72, spread: 0.82,
                boughs: [
                    { t: 0.76, dx: -1.18, dy: 0.45, dz: -0.32, len: 1.48, depth: 2 },
                    { t: 0.84, dx: 1.22, dy: 0.42, dz: 0.48, len: 1.46, depth: 2 },
                    { t: 0.92, dx: 0.15, dy: 0.52, dz: -1.12, len: 1.32, depth: 2 },
                    { t: 0.96, dx: -0.22, dy: 0.56, dz: 0.92, len: 1.18, depth: 1 }
                ]
            });
            break;
        case "acacia-snag":
            buildTrunkAndCrown({
                leanX: -0.52, leanZ: -0.14, height: 1.98, baseR: 0.3, topR: 0.13,
                crackAngle: 1.45, flatBias: 0.58, spread: 0.78,
                boughs: [
                    { t: 0.6, dx: -1.08, dy: 0.46, dz: 0.52, len: 1.36, r: 0.16, depth: 2 },
                    { t: 0.75, dx: 1.18, dy: 0.54, dz: -0.42, len: 1.5, r: 0.15, depth: 2 },
                    { t: 0.92, dx: 0.25, dy: 0.72, dz: -0.88, len: 1.18, depth: 2 }
                ]
            });
            break;

        // WINTER: bare frosted birch (peeling pale bark, dark lenticels, frost crust)
        case "birch-lean":
            buildTrunkAndCrown({
                leanX: 0.66, leanZ: 0.22, height: 3.15, baseR: 0.25, topR: 0.08,
                crackAngle: 1.3, spread: 0.64,
                boughs: [
                    { t: 0.52, dx: -0.95, dy: 0.86, dz: 0.35, len: 1.35, depth: 2 },
                    { t: 0.64, dx: 0.92, dy: 0.82, dz: -0.42, len: 1.32, depth: 2 },
                    { t: 0.78, dx: -0.58, dy: 0.98, dz: -0.68, len: 1.18, depth: 2 },
                    { t: 0.88, dx: 0.42, dy: 1.05, dz: 0.68, len: 1.05, depth: 1 },
                    { t: 0.96, dx: 0.18, dy: 1.18, dz: -0.15, len: 0.82, depth: 1 }
                ]
            });
            break;
        case "birch-twin":
            buildTrunkAndCrown({
                basePos: V(-0.18, 0, -0.05),
                leanX: -0.68, leanZ: 0.2, height: 2.95, baseR: 0.22, topR: 0.08,
                crackAngle: 1.6, spread: 0.62, growthCount: 2,
                boughs: [
                    { t: 0.58, dx: -1.02, dy: 0.86, dz: -0.25, len: 1.32, depth: 2 },
                    { t: 0.76, dx: 0.52, dy: 0.98, dz: 0.75, len: 1.12, depth: 2 },
                    { t: 0.92, dx: -0.28, dy: 1.12, dz: -0.48, len: 0.95, depth: 1 }
                ]
            });
            buildTrunkAndCrown({
                basePos: V(0.22, 0, 0.08),
                leanX: 0.78, leanZ: -0.18, height: 2.65, baseR: 0.19, topR: 0.07,
                crackAngle: 1.0, spread: 0.6, growthCount: 2, addRoots: false,
                boughs: [
                    { t: 0.56, dx: 1.05, dy: 0.82, dz: 0.35, len: 1.25, depth: 2 },
                    { t: 0.78, dx: -0.45, dy: 0.98, dz: -0.68, len: 1.08, depth: 1 },
                    { t: 0.94, dx: 0.32, dy: 1.1, dz: -0.28, len: 0.88, depth: 1 }
                ]
            });
            break;
        case "birch-bowed":
            buildTrunkAndCrown({
                leanX: 1.05, leanZ: 0.16, height: 2.85, baseR: 0.24, topR: 0.08,
                crackAngle: 1.15, spread: 0.65,
                boughs: [
                    { t: 0.48, dx: -0.88, dy: 0.92, dz: -0.42, len: 1.32, depth: 2 },
                    { t: 0.66, dx: 0.98, dy: 0.68, dz: 0.52, len: 1.28, depth: 2 },
                    { t: 0.8, dx: 0.62, dy: 0.82, dz: -0.68, len: 1.15, depth: 2 },
                    { t: 0.94, dx: 0.35, dy: 0.42, dz: 0.42, len: 0.92, depth: 1 }
                ]
            });
            break;
        case "birch-clump":
            buildTrunkAndCrown({
                basePos: V(0, 0, 0),
                leanX: -0.35, leanZ: -0.15, height: 3.18, baseR: 0.21, topR: 0.07,
                crackAngle: 1.4, spread: 0.58, growthCount: 2,
                boughs: [
                    { t: 0.6, dx: -0.92, dy: 0.92, dz: 0.35, len: 1.22, depth: 2 },
                    { t: 0.8, dx: 0.68, dy: 0.96, dz: -0.55, len: 1.08, depth: 2 },
                    { t: 0.95, dx: -0.18, dy: 1.15, dz: 0.32, len: 0.82, depth: 1 }
                ]
            });
            buildTrunkAndCrown({
                basePos: V(0.32, 0, 0.14),
                leanX: 0.72, leanZ: 0.22, height: 2.38, baseR: 0.16, topR: 0.06,
                crackAngle: 0.85, spread: 0.55, growthCount: 1, addRoots: false,
                boughs: [
                    { t: 0.62, dx: 0.95, dy: 0.84, dz: 0.28, len: 1.05, depth: 1 },
                    { t: 0.88, dx: -0.35, dy: 1.05, dz: -0.45, len: 0.92, depth: 1 }
                ]
            });
            buildTrunkAndCrown({
                basePos: V(-0.28, 0, 0.18),
                leanX: -0.78, leanZ: 0.25, height: 2.12, baseR: 0.15, topR: 0.06,
                crackAngle: 2.0, spread: 0.55, growthCount: 1, addRoots: false,
                boughs: [
                    { t: 0.62, dx: -0.88, dy: 0.88, dz: 0.32, len: 0.95, depth: 1 },
                    { t: 0.9, dx: 0.25, dy: 1.08, dz: -0.42, len: 0.82, depth: 1 }
                ]
            });
            break;
    }

    // ---- Venting pale dust wisps drifting with the wind (+X, slight +Z/+Y) ----
    if (isVent && ventOrigins.length > 0) {
        const wispTex = makeDustTexture(THREE, "wisp");
        const speckTex = makeDustTexture(THREE, "speck");
        const wind = V(1.0, 0.22, 0.2).normalize();

        for (let vi = 0; vi < ventOrigins.length; vi++) {
            const origin = ventOrigins[vi];
            // Soft drifting pale-cyan dust wisps expanding and fading downwind
            for (let p = 0; p < 6; p++) {
                const life = (tNorm + p * 0.17 + vi * 0.13) % 1.0;
                const dist = 0.2 + life * 2.55;
                const sway = Math.sin(life * Math.PI * 2 + p * 1.7 + vi) * 0.2;
                const alpha = Math.sin(life * Math.PI) * 0.88 * (1 - life * 0.25);
                const mat = new THREE.SpriteMaterial({
                    map: wispTex,
                    color: 0x8ad6ff,
                    transparent: true,
                    opacity: Math.max(0, alpha),
                    depthWrite: false
                });
                const sp = new THREE.Sprite(mat);
                sp.position.copy(origin.pos)
                    .addScaledVector(wind, dist)
                    .add(V(0, life * 0.42 + sway * 0.55, sway));
                const sx = (0.55 + life * 1.25) * (0.9 + 0.18 * (p % 2));
                const sy = 0.3 + life * 0.62;
                sp.scale.set(sx, sy, 1);
                dust.add(sp);
            }
            // Fine drifting spore dust specks
            for (let s = 0; s < 8; s++) {
                const life = (tNorm + s * 0.13 + vi * 0.29) % 1.0;
                const dist = 0.16 + life * 2.9;
                const alpha = Math.sin(life * Math.PI) * 0.96;
                const mat = new THREE.SpriteMaterial({
                    map: speckTex,
                    color: 0xbde9ff,
                    transparent: true,
                    opacity: Math.max(0, alpha),
                    depthWrite: false
                });
                const sp = new THREE.Sprite(mat);
                sp.position.copy(origin.pos)
                    .addScaledVector(wind, dist)
                    .add(V(0, Math.sin(s * 2.9 + life * 5) * 0.34 + life * 0.32, Math.cos(s * 3.1 + life * 4) * 0.4));
                const sz = 0.12 + (1 - life * 0.45) * 0.095;
                sp.scale.set(sz, sz, 1);
                dust.add(sp);
            }
        }
    }

    return { body, glow, dust, shadowMeshes };
}
