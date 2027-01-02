/**
 * GV132 — 3D HD PBR procedural geometry for varied Cherenkovite crystal clumps:
 *   - 10 distinct common cyan-blue outlines
 *   - 10 distinct rich deep violet-blue outlines
 *   - 4 growth steps per clump: 0=sprout, 1=half, 2=full, 3=nearly-harvested
 *   - 3 sizes: small (0.5 tile), medium (1 tile), large (2 tiles, seam knots)
 *   - Seamless end-to-end seam crack pieces (straight, bent, forked, cross, ending)
 *   - Loose crystal splinters and crystalline pebbles
 *
 * Reuses the EXACT RA03 prism generator, procedural crystal surface maps,
 * cracked mineral ground, heaved rock chips, and GT09 colours from `resources.mjs`.
 * Strictly deterministic (zero Math.random).
 */

import {
    addHeavedRockChips,
    createCrackedGroundMesh,
    createCrystalPrismGeometry,
    createCrystalSurfaceMaps,
    makeRng
} from "./resources.mjs";

const SIN_50 = Math.sin((50 * Math.PI) / 180);

/** Create the exact RA03 crystal material trio (outer shell, luminous core, white heart). */
function createCrystalMaterials(THREE, { isRich, step, seed }) {
    const maps = createCrystalSurfaceMaps(THREE, { isRich, seed });
    const harvested = step === 3;
    const outerMat = new THREE.MeshPhysicalMaterial({
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: 0.035,
        roughnessMap: maps.roughnessMap,
        roughness: harvested ? 0.34 : (isRich ? 0.12 : 0.14),
        metalness: 0.06,
        clearcoat: harvested ? 0.45 : 1.0,
        clearcoatRoughness: harvested ? 0.22 : 0.07,
        reflectivity: 0.95,
        emissive: new THREE.Color(isRich ? 0x4c1d95 : 0x0891b2),
        emissiveIntensity: harvested ? 0.20 : (isRich ? 0.50 : 0.46),
        transparent: true,
        opacity: harvested ? 0.78 : (isRich ? 0.72 : 0.68),
        depthWrite: false
    });

    const coreMat = new THREE.MeshStandardMaterial({
        color: isRich ? 0xf3e8ff : 0xecfeff,
        emissive: new THREE.Color(isRich ? 0xc4b5fd : 0x67e8f9),
        emissiveIntensity: harvested ? 0.68 : (isRich ? 1.85 : 1.75),
        roughness: harvested ? 0.42 : 0.22,
        metalness: 0.0
    });

    const heartMat = new THREE.MeshBasicMaterial({
        color: isRich ? (harvested ? 0xc4b5fd : 0xf5f3ff) : (harvested ? 0x67e8f9 : 0xf0fdff)
    });

    return { outerMat, coreMat, heartMat };
}

/** Add a faceted crystal shard with inner glowing core & heart spine. */
function addShard(THREE, parent, mats, {
    x = 0,
    z = 0,
    y = 0,
    baseR = 0.22,
    topR = 0.17,
    height = 0.85,
    tipH = 0.30,
    shoulderBevel = 0.09,
    leanX = 0,
    leanZ = 0,
    yaw = 0,
    sides = 6,
    twist = 0,
    shardSeed = 1,
    broken = false
}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(leanZ, yaw, -leanX);

    const effHeight = Math.max(0.06, broken ? height * 0.32 : height);
    const effTipH = Math.max(0.02, broken ? tipH * 0.14 : tipH);
    const effTopR = broken ? baseR * 0.94 : topR;
    const skewX = Math.sin(shardSeed * 1.3) * 0.06 * baseR * 3;
    const skewZ = Math.cos(shardSeed * 1.7) * 0.06 * baseR * 3;

    const outerGeo = createCrystalPrismGeometry(THREE, {
        sides,
        baseR,
        topR: effTopR,
        height: effHeight,
        tipH: effTipH,
        shoulderBevel: broken ? 0.04 : shoulderBevel,
        tipSkewX: skewX,
        tipSkewZ: skewZ,
        twist: twist || Math.sin(shardSeed * 0.9) * 0.08,
        seed: shardSeed
    });
    const outer = new THREE.Mesh(outerGeo, mats.outerMat);
    outer.castShadow = true;
    outer.receiveShadow = true;
    outer.renderOrder = 3;

    const coreGeo = createCrystalPrismGeometry(THREE, {
        sides: Math.max(4, sides - 1),
        baseR: baseR * 0.50,
        topR: effTopR * 0.44,
        height: effHeight * 0.72,
        tipH: effTipH * 0.50,
        shoulderBevel: 0.05,
        tipSkewX: skewX * 0.4,
        tipSkewZ: skewZ * 0.4,
        seed: shardSeed + 19
    });
    const core = new THREE.Mesh(coreGeo, mats.coreMat);
    core.position.y = effHeight * 0.04;
    core.renderOrder = 2;

    if (!broken) {
        const heartGeo = createCrystalPrismGeometry(THREE, {
            sides: 4,
            baseR: baseR * 0.22,
            topR: effTopR * 0.15,
            height: effHeight * 0.48,
            tipH: effTipH * 0.34,
            seed: shardSeed + 41
        });
        const heart = new THREE.Mesh(heartGeo, mats.heartMat);
        heart.position.y = effHeight * 0.10;
        heart.renderOrder = 1;
        g.add(heart);
    }

    g.add(core, outer);
    parent.add(g);
    return g;
}

/** Add a flat fallen broken shard resting on the mineral ground. */
function addFallenShard(THREE, parent, mats, { x, z, yaw, len = 0.38, radius = 0.09, shardSeed = 77 }) {
    const g = addShard(THREE, parent, mats, {
        x,
        z,
        y: radius * 0.48,
        baseR: radius,
        topR: radius * 0.42,
        height: len,
        tipH: len * 0.35,
        leanX: 0,
        leanZ: 0,
        yaw: 0,
        sides: 5,
        shardSeed
    });
    g.rotation.set(Math.PI * 0.46, yaw, Math.sin(shardSeed) * 0.25);
    return g;
}

/**
 * Return shard specifications for each of the 10 distinct common outlines.
 * Each spec has `{ x, z, baseR, topR, height, tipH, leanX, leanZ, yaw, sides, minStep, shardSeed, fallen? }`.
 */
function commonOutlineSpecs(variant) {
    const specs = [];
    const rng = makeRng(1103 + variant * 137);
    const push = (s) => specs.push({ sides: 6, minStep: 0, fallen: false, ...s });

    switch (variant) {
        case "low-cushion": {
            // Wide pillow-like mound of squat stubby hexagonal prisms hugging the ground
            for (let i = 0; i < 11; i++) {
                const a = (i / 11) * Math.PI * 2 + (rng() - 0.5) * 0.3;
                const r = i < 3 ? 0.16 + rng() * 0.12 : 0.48 + rng() * 0.36;
                push({
                    x: Math.cos(a) * r,
                    z: Math.sin(a) * r * 0.80,
                    baseR: 0.20 + rng() * 0.09,
                    topR: 0.17 + rng() * 0.07,
                    height: i < 3 ? 0.32 + rng() * 0.10 : 0.18 + rng() * 0.12,
                    tipH: 0.16 + rng() * 0.06,
                    leanX: Math.cos(a) * 0.14,
                    leanZ: Math.sin(a) * 0.14,
                    yaw: rng() * Math.PI * 2,
                    minStep: i < 5 ? 0 : 1,
                    shardSeed: 1200 + i * 17
                });
            }
            break;
        }
        case "single-prism": {
            // One massive dominant broad hexagonal monolith slab with 2 tiny base spurs
            push({ x: -0.02, z: 0.04, baseR: 0.56, topR: 0.48, height: 1.10, tipH: 0.34, leanX: -0.06, leanZ: 0.05, yaw: 0.35, minStep: 0, shardSeed: 1301 });
            push({ x: 0.46, z: 0.24, baseR: 0.19, topR: 0.14, height: 0.34, tipH: 0.14, leanX: 0.36, leanZ: 0.22, yaw: 1.1, minStep: 1, shardSeed: 1302 });
            push({ x: -0.48, z: -0.18, baseR: 0.17, topR: 0.12, height: 0.28, tipH: 0.12, leanX: -0.34, leanZ: -0.14, yaw: 2.4, minStep: 1, shardSeed: 1303 });
            push({ x: 0.18, z: -0.44, baseR: 0.14, topR: 0.10, height: 0.22, tipH: 0.10, leanX: 0.18, leanZ: -0.28, yaw: 0.9, minStep: 2, shardSeed: 1304 });
            break;
        }
        case "leaning-fan": {
            // Asymmetric swept fan of 6 broad prisms leaning strongly right (+X)
            for (let i = 0; i < 6; i++) {
                const t = i / 5;
                push({
                    x: -0.58 + t * 0.85,
                    z: (t - 0.5) * 0.38,
                    baseR: 0.22 - t * 0.03 + (i === 3 ? 0.05 : 0),
                    topR: 0.17 - t * 0.03,
                    height: 0.36 + Math.sin(t * Math.PI) * 0.62,
                    tipH: 0.22 + Math.sin(t * Math.PI) * 0.22,
                    leanX: 0.34 + t * 0.38,
                    leanZ: (t - 0.5) * 0.18,
                    yaw: i * 0.5,
                    minStep: i < 3 ? 0 : 1,
                    shardSeed: 1400 + i * 23
                });
            }
            push({ x: -0.68, z: 0.16, baseR: 0.15, topR: 0.11, height: 0.28, tipH: 0.14, leanX: 0.20, leanZ: 0.10, yaw: 0.2, minStep: 2, shardSeed: 1490 });
            break;
        }
        case "broken-cluster": {
            // Shattered cratered clump with snapped blunt stumps & fallen lying shards
            push({ x: -0.26, z: -0.10, baseR: 0.30, topR: 0.27, height: 0.44, tipH: 0.10, leanX: -0.18, leanZ: -0.10, yaw: 0.4, broken: true, minStep: 0, shardSeed: 1501 });
            push({ x: 0.18, z: -0.22, baseR: 0.26, topR: 0.22, height: 0.52, tipH: 0.18, leanX: 0.24, leanZ: -0.16, yaw: 1.7, minStep: 0, shardSeed: 1502 });
            push({ x: -0.08, z: 0.26, baseR: 0.24, topR: 0.21, height: 0.36, tipH: 0.08, leanX: -0.10, leanZ: 0.28, yaw: 2.2, broken: true, minStep: 1, shardSeed: 1503 });
            push({ x: 0.52, z: 0.22, baseR: 0.11, topR: 0.05, height: 0.56, tipH: 0.20, yaw: 0.65, fallen: true, minStep: 0, shardSeed: 1504 });
            push({ x: -0.58, z: 0.18, baseR: 0.10, topR: 0.04, height: 0.48, tipH: 0.18, yaw: -0.92, fallen: true, minStep: 1, shardSeed: 1505 });
            push({ x: 0.24, z: 0.52, baseR: 0.09, topR: 0.04, height: 0.42, tipH: 0.14, yaw: 2.35, fallen: true, minStep: 2, shardSeed: 1506 });
            push({ x: -0.34, z: -0.44, baseR: 0.16, topR: 0.12, height: 0.28, tipH: 0.12, leanX: -0.22, leanZ: -0.26, yaw: 1.2, minStep: 2, shardSeed: 1507 });
            break;
        }
        case "long-ridge": {
            // Elongated horizontal comb ridge spanning East-West across the tile
            for (let i = 0; i < 8; i++) {
                const t = (i / 7) * 2 - 1; // -1..1
                const arch = 1 - t * t * 0.58;
                push({
                    x: t * 0.96,
                    z: Math.sin(i * 1.4) * 0.12,
                    baseR: 0.20 + arch * 0.08,
                    topR: 0.14 + arch * 0.06,
                    height: 0.24 + arch * 0.52,
                    tipH: 0.16 + arch * 0.18,
                    leanX: t * 0.18,
                    leanZ: (i % 2 === 0 ? 1 : -1) * 0.16,
                    yaw: i * 0.4,
                    minStep: (i >= 2 && i <= 5) ? 0 : (i === 1 || i === 6 ? 1 : 2),
                    shardSeed: 1600 + i * 19
                });
            }
            break;
        }
        case "ring-hollow": {
            // Open ring of broad crystals surrounding a sunken dark glowing hole
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + 0.18;
                const r = 0.72 + (i % 2) * 0.09;
                push({
                    x: Math.cos(a) * r,
                    z: Math.sin(a) * r * 0.78,
                    baseR: 0.20 + (i % 2) * 0.04,
                    topR: 0.14 + (i % 2) * 0.03,
                    height: 0.38 + (i % 3) * 0.14,
                    tipH: 0.18 + (i % 2) * 0.08,
                    leanX: Math.cos(a) * 0.28,
                    leanZ: Math.sin(a) * 0.22,
                    yaw: a + 0.3,
                    minStep: i % 2 === 0 ? 0 : 1,
                    shardSeed: 1700 + i * 29
                });
            }
            break;
        }
        case "twin-horns": {
            // Two bold opposing thick curved horns forming a wide V-fork
            push({ x: -0.34, z: 0.02, baseR: 0.28, topR: 0.16, height: 1.04, tipH: 0.36, leanX: -0.52, leanZ: 0.08, yaw: 0.2, minStep: 0, shardSeed: 1801 });
            push({ x: 0.34, z: -0.02, baseR: 0.27, topR: 0.15, height: 0.98, tipH: 0.34, leanX: 0.50, leanZ: -0.06, yaw: 1.4, minStep: 0, shardSeed: 1802 });
            push({ x: -0.58, z: 0.16, baseR: 0.17, topR: 0.10, height: 0.50, tipH: 0.20, leanX: -0.68, leanZ: 0.14, yaw: 0.8, minStep: 1, shardSeed: 1803 });
            push({ x: 0.58, z: 0.12, baseR: 0.16, topR: 0.10, height: 0.46, tipH: 0.18, leanX: 0.66, leanZ: 0.12, yaw: 2.1, minStep: 1, shardSeed: 1804 });
            push({ x: 0.0, z: 0.12, baseR: 0.19, topR: 0.15, height: 0.26, tipH: 0.12, leanX: 0, leanZ: 0.06, yaw: 0.5, minStep: 2, shardSeed: 1805 });
            break;
        }
        case "stepped-shelf": {
            // Asymmetric descending stair terrace from tall left to low right
            const tiers = [
                { x: -0.64, z: -0.10, h: 1.02, r: 0.27, min: 0 },
                { x: -0.32, z: 0.14, h: 0.82, r: 0.26, min: 0 },
                { x: 0.02, z: -0.06, h: 0.60, r: 0.25, min: 1 },
                { x: 0.34, z: 0.12, h: 0.40, r: 0.24, min: 1 },
                { x: 0.66, z: -0.02, h: 0.22, r: 0.21, min: 2 },
                { x: -0.54, z: 0.36, h: 0.46, r: 0.20, min: 2 },
                { x: 0.18, z: -0.34, h: 0.34, r: 0.19, min: 2 }
            ];
            tiers.forEach((t, i) => {
                push({
                    x: t.x,
                    z: t.z,
                    baseR: t.r,
                    topR: t.r * 0.88,
                    height: t.h,
                    tipH: 0.18,
                    leanX: 0.04,
                    leanZ: 0.04,
                    yaw: i * 0.52,
                    minStep: t.min,
                    shardSeed: 1900 + i * 31
                });
            });
            break;
        }
        case "radial-starburst": {
            // Low explosive star radiating 8 long angled horizontal spikes outward
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                push({
                    x: Math.cos(a) * 0.26,
                    z: Math.sin(a) * 0.22,
                    baseR: 0.16,
                    topR: 0.075,
                    height: 0.68 + (i % 2) * 0.22,
                    tipH: 0.26,
                    leanX: Math.cos(a) * 0.78,
                    leanZ: Math.sin(a) * 0.66,
                    yaw: a,
                    sides: 5,
                    minStep: i % 2 === 0 ? 0 : 1,
                    shardSeed: 2000 + i * 17
                });
            }
            push({ x: 0, z: 0, baseR: 0.24, topR: 0.16, height: 0.34, tipH: 0.18, yaw: 0.4, minStep: 0, shardSeed: 2099 });
            break;
        }
        case "terraced-mound":
        default: {
            // Compact symmetrical dome mound with layered stubby plates
            push({ x: 0, z: 0, baseR: 0.34, topR: 0.28, height: 0.72, tipH: 0.24, yaw: 0.2, minStep: 0, shardSeed: 2100 });
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + 0.25;
                push({
                    x: Math.cos(a) * 0.40,
                    z: Math.sin(a) * 0.34,
                    baseR: 0.22,
                    topR: 0.18,
                    height: 0.46,
                    tipH: 0.18,
                    leanX: Math.cos(a) * 0.16,
                    leanZ: Math.sin(a) * 0.14,
                    yaw: a,
                    minStep: i < 3 ? 0 : 1,
                    shardSeed: 2110 + i * 13
                });
            }
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                push({
                    x: Math.cos(a) * 0.70,
                    z: Math.sin(a) * 0.56,
                    baseR: 0.17,
                    topR: 0.13,
                    height: 0.24,
                    tipH: 0.12,
                    leanX: Math.cos(a) * 0.26,
                    leanZ: Math.sin(a) * 0.20,
                    yaw: a + 0.4,
                    minStep: 2,
                    shardSeed: 2150 + i * 11
                });
            }
            break;
        }
    }
    return specs;
}

/**
 * Return shard specifications for each of the 10 distinct rich violet-blue outlines.
 */
function richOutlineSpecs(variant) {
    const specs = [];
    const push = (s) => specs.push({ sides: 5, minStep: 0, fallen: false, ...s });

    switch (variant) {
        case "lone-spire": {
            // Single monumental razor-sharp needle spire soaring straight up
            push({ x: 0, z: 0.02, baseR: 0.28, topR: 0.12, height: 1.98, tipH: 0.72, leanX: 0.02, leanZ: -0.02, yaw: 0.3, sides: 6, minStep: 0, shardSeed: 3101 });
            push({ x: -0.28, z: 0.14, baseR: 0.11, topR: 0.05, height: 0.58, tipH: 0.24, leanX: -0.22, leanZ: 0.14, yaw: 1.1, minStep: 1, shardSeed: 3102 });
            push({ x: 0.26, z: -0.10, baseR: 0.10, topR: 0.05, height: 0.52, tipH: 0.22, leanX: 0.24, leanZ: -0.10, yaw: 2.3, minStep: 1, shardSeed: 3103 });
            break;
        }
        case "toothed-wall": {
            // Serrated linear palisade wall of sharp vertical blades along East-West axis
            const heights = [0.68, 1.12, 1.62, 1.24, 1.74, 1.06, 0.74];
            heights.forEach((h, i) => {
                const t = (i / (heights.length - 1)) * 2 - 1;
                push({
                    x: t * 0.96,
                    z: (i % 2 === 0 ? 0.05 : -0.05),
                    baseR: 0.16,
                    topR: 0.07,
                    height: h,
                    tipH: h * 0.34,
                    leanX: t * 0.08,
                    leanZ: (i % 2 === 0 ? 0.05 : -0.05),
                    yaw: i * 0.6,
                    minStep: (i >= 2 && i <= 4) ? 0 : (i === 1 || i === 5 ? 1 : 2),
                    shardSeed: 3200 + i * 21
                });
            });
            break;
        }
        case "cathedral-cluster": {
            // Gothic asymmetric nave cluster with soaring peak + stepped flanking pinnacles
            const parts = [
                { x: -0.12, z: -0.04, h: 1.92, r: 0.24, lx: 0.02, min: 0 },
                { x: 0.26, z: 0.06, h: 1.54, r: 0.19, lx: 0.08, min: 0 },
                { x: -0.46, z: 0.10, h: 1.26, r: 0.17, lx: -0.12, min: 1 },
                { x: 0.56, z: -0.08, h: 0.98, r: 0.15, lx: 0.18, min: 1 },
                { x: -0.22, z: 0.34, h: 0.86, r: 0.14, lx: -0.06, min: 1 },
                { x: 0.12, z: -0.34, h: 1.12, r: 0.15, lx: 0.06, min: 2 },
                { x: -0.70, z: -0.04, h: 0.64, r: 0.13, lx: -0.24, min: 2 }
            ];
            parts.forEach((p, i) => {
                push({
                    x: p.x, z: p.z, baseR: p.r, topR: p.r * 0.44, height: p.h, tipH: p.h * 0.36,
                    leanX: p.lx, leanZ: p.z * 0.18, yaw: i * 0.7, sides: i < 2 ? 6 : 5, minStep: p.min,
                    shardSeed: 3300 + i * 29
                });
            });
            break;
        }
        case "spiral-crown": {
            // Twisted helical vortex ring of tall spires spiraling upward
            for (let i = 0; i < 9; i++) {
                const t = i / 8;
                const a = t * Math.PI * 1.95;
                const r = 0.66 - t * 0.34;
                const h = 0.54 + t * 1.28;
                push({
                    x: Math.cos(a) * r,
                    z: Math.sin(a) * r * 0.82,
                    baseR: 0.13 + t * 0.04,
                    topR: 0.06 + t * 0.02,
                    height: h,
                    tipH: h * 0.34,
                    leanX: -Math.sin(a) * 0.24,
                    leanZ: Math.cos(a) * 0.20,
                    twist: 0.35,
                    yaw: a,
                    minStep: i >= 5 ? 0 : (i >= 2 ? 1 : 2),
                    shardSeed: 3400 + i * 17
                });
            }
            break;
        }
        case "split-geode": {
            // Cracked open V-cleft geode with two soaring opposing walls flanking a glowing core
            for (const side of [-1, 1]) {
                for (let i = 0; i < 4; i++) {
                    const h = 1.48 - i * 0.22;
                    push({
                        x: side * (0.34 + i * 0.12),
                        z: (i - 1.5) * 0.24,
                        baseR: 0.18 - i * 0.015,
                        topR: 0.08,
                        height: h,
                        tipH: h * 0.36,
                        leanX: side * (0.34 + i * 0.08),
                        leanZ: (i - 1.5) * 0.12,
                        yaw: i * 0.8 + (side > 0 ? 0.5 : 0),
                        minStep: i < 2 ? 0 : 1,
                        shardSeed: 3500 + (side > 0 ? 50 : 0) + i * 19
                    });
                }
            }
            break;
        }
        case "leaning-obelisk": {
            // Single massive sharply canted obelisk blade with rear counterweight root spurs
            push({ x: -0.24, z: 0.06, baseR: 0.30, topR: 0.15, height: 1.94, tipH: 0.66, leanX: 0.52, leanZ: -0.10, yaw: 0.55, sides: 6, minStep: 0, shardSeed: 3601 });
            push({ x: -0.44, z: -0.14, baseR: 0.16, topR: 0.08, height: 0.78, tipH: 0.32, leanX: -0.28, leanZ: -0.22, yaw: 1.4, minStep: 1, shardSeed: 3602 });
            push({ x: -0.32, z: 0.28, baseR: 0.15, topR: 0.07, height: 0.62, tipH: 0.26, leanX: -0.22, leanZ: 0.30, yaw: 2.2, minStep: 1, shardSeed: 3603 });
            push({ x: 0.42, z: 0.16, baseR: 0.12, topR: 0.06, height: 0.42, tipH: 0.18, leanX: 0.44, leanZ: 0.12, yaw: 0.9, minStep: 2, shardSeed: 3604 });
            break;
        }
        case "fortified-ring": {
            // Circular bastion ring of tall outward-angled guard spires around a glowing core
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                const h = i % 2 === 0 ? 1.38 : 0.98;
                push({
                    x: Math.cos(a) * 0.62,
                    z: Math.sin(a) * 0.52,
                    baseR: i % 2 === 0 ? 0.17 : 0.13,
                    topR: 0.075,
                    height: h,
                    tipH: h * 0.35,
                    leanX: Math.cos(a) * 0.20,
                    leanZ: Math.sin(a) * 0.16,
                    yaw: a,
                    minStep: i % 2 === 0 ? 0 : 1,
                    shardSeed: 3700 + i * 23
                });
            }
            break;
        }
        case "jagged-crest": {
            // Sweeping crescent shark-fin wave rising from low left to towering right crest
            for (let i = 0; i < 7; i++) {
                const t = i / 6;
                const ang = -0.8 + t * 1.65;
                const h = 0.42 + Math.pow(t, 1.35) * 1.44;
                push({
                    x: Math.sin(ang) * 0.88,
                    z: -Math.cos(ang) * 0.34 + 0.26,
                    baseR: 0.13 + t * 0.08,
                    topR: 0.06 + t * 0.02,
                    height: h,
                    tipH: h * 0.38,
                    leanX: 0.22 + t * 0.18,
                    leanZ: -0.06,
                    yaw: i * 0.45,
                    minStep: i >= 4 ? 0 : (i >= 2 ? 1 : 2),
                    shardSeed: 3800 + i * 19
                });
            }
            break;
        }
        case "stepped-monolith": {
            // Brutalist clustered vertical monolith pillars in crisp hexagonal steps
            const cols = [
                { x: 0.0, z: 0.0, h: 1.80, r: 0.25, min: 0 },
                { x: -0.34, z: -0.08, h: 1.36, r: 0.22, min: 0 },
                { x: 0.34, z: 0.08, h: 1.10, r: 0.21, min: 1 },
                { x: -0.18, z: 0.30, h: 0.82, r: 0.19, min: 1 },
                { x: 0.18, z: -0.30, h: 0.94, r: 0.18, min: 2 },
                { x: 0.56, z: -0.14, h: 0.58, r: 0.16, min: 2 }
            ];
            cols.forEach((c, i) => {
                push({
                    x: c.x, z: c.z, baseR: c.r, topR: c.r * 0.82, height: c.h, tipH: 0.26,
                    leanX: 0, leanZ: 0, yaw: 0.26 * i, sides: 6, shoulderBevel: 0.14, minStep: c.min,
                    shardSeed: 3900 + i * 31
                });
            });
            break;
        }
        case "starburst-monolith":
        default: {
            // Tall central obelisk bursting razor lances outward in 3D
            push({ x: 0, z: 0, baseR: 0.22, topR: 0.10, height: 1.76, tipH: 0.58, yaw: 0.3, sides: 6, minStep: 0, shardSeed: 4000 });
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + 0.2;
                push({
                    x: Math.cos(a) * 0.16,
                    z: Math.sin(a) * 0.14,
                    baseR: 0.115,
                    topR: 0.045,
                    height: 1.12 + (i % 2) * 0.28,
                    tipH: 0.36,
                    leanX: Math.cos(a) * 0.62,
                    leanZ: Math.sin(a) * 0.52,
                    yaw: a,
                    minStep: i % 2 === 0 ? 0 : 1,
                    shardSeed: 4010 + i * 17
                });
            }
            break;
        }
    }
    return specs;
}

/**
 * Build one varied Cherenkovite crystal clump.
 * @param {object} THREE
 * @param {{ isRich?: boolean, variant?: string, step?: number, sizeId?: "small"|"medium"|"large" }} opts
 */
export function buildCrystalClump(THREE, { isRich = false, variant, step = 2, sizeId = "medium" } = {}) {
    const clampedStep = Math.max(0, Math.min(3, step | 0));
    const root = new THREE.Group();
    const specs = isRich ? richOutlineSpecs(variant) : commonOutlineSpecs(variant);
    const seedBase = specs[0]?.shardSeed ?? (isRich ? 911 : 419);

    // Map 4 GV132 steps to RA03 ground fissure intensity:
    //   0=sprout -> subtle emerging crack (stage 3)
    //   1=half   -> growing crack (stage 7)
    //   2=full   -> full glowing fissure (stage 11)
    //   3=nearly-harvested -> wide scarred ground, dimmer fissure (stage 5)
    const groundStageMap = [3, 7, 11, 5];
    const ground = createCrackedGroundMesh(THREE, {
        isRich,
        stage: groundStageMap[clampedStep],
        seed: seedBase
    });
    if (clampedStep === 3) ground.material.opacity = 0.72;
    root.add(ground);

    addHeavedRockChips(THREE, root, {
        count: clampedStep === 0 ? 4 : (clampedStep === 1 ? 7 : 10),
        radius: (isRich ? 0.62 : 0.74) * (clampedStep === 0 ? 0.55 : 1.0),
        scaleBase: clampedStep === 3 ? 0.11 : (0.075 + (clampedStep === 2 ? 0.05 : 0.025)),
        isRich,
        seed: seedBase + 77
    });

    const mats = createCrystalMaterials(THREE, { isRich, step: clampedStep, seed: seedBase + 33 });

    for (const s of specs) {
        if (clampedStep === 0 && s.minStep > 0) continue;
        if (clampedStep === 1 && s.minStep > 1) continue;

        if (clampedStep === 3) {
            // Nearly harvested: truncated dull stumps + broken lying shard chips
            if (s.fallen) {
                addFallenShard(THREE, root, mats, {
                    x: s.x, z: s.z, yaw: s.yaw, len: s.height * 0.65, radius: s.baseR * 0.85, shardSeed: s.shardSeed
                });
                continue;
            }
            addShard(THREE, root, mats, {
                ...s,
                height: Math.max(0.10, s.height * 0.24),
                tipH: 0.04,
                broken: true
            });
            continue;
        }

        const heightScale = clampedStep === 0 ? 0.36 : (clampedStep === 1 ? 0.66 : 1.0);
        const radialScale = clampedStep === 0 ? 0.62 : (clampedStep === 1 ? 0.84 : 1.0);
        const posScale = clampedStep === 0 ? 0.68 : (clampedStep === 1 ? 0.88 : 1.0);

        if (s.fallen) {
            addFallenShard(THREE, root, mats, {
                x: s.x * posScale,
                z: s.z * posScale,
                yaw: s.yaw,
                len: s.height * heightScale,
                radius: s.baseR * radialScale,
                shardSeed: s.shardSeed
            });
        } else {
            addShard(THREE, root, mats, {
                ...s,
                x: s.x * posScale,
                z: s.z * posScale,
                baseR: s.baseR * radialScale,
                topR: s.topR * radialScale,
                height: s.height * heightScale,
                tipH: s.tipH * heightScale
            });
        }
    }

    // Add 2 extra loose fallen chips when nearly harvested so the stump field reads mined out!
    if (clampedStep === 3) {
        addFallenShard(THREE, root, mats, { x: 0.56, z: 0.28, yaw: 0.72, len: 0.34, radius: 0.075, shardSeed: seedBase + 201 });
        addFallenShard(THREE, root, mats, { x: -0.52, z: -0.26, yaw: -1.14, len: 0.30, radius: 0.068, shardSeed: seedBase + 202 });
    }

    // Apply physical size tier scaling inside its cell frame:
    //   small (0.5 tile inside 48x48), medium (1 tile inside 64x64), large (2 tiles inside 128x128)
    if (sizeId === "small") {
        root.scale.set(0.62, 0.60, 0.62);
    } else if (sizeId === "large") {
        root.scale.set(1.90, 1.56, 1.88);
    } else {
        root.scale.set(1.0, 1.0, 1.0);
    }

    return root;
}

/**
 * Draw a seamless crystal-filled ground crack texture spanning exact tile sockets.
 * At `ppu = 16`, `64x64` px covers `4.0 x 4.0` world units horizontally (`x in [-2, +2]`),
 * and under 50° oblique projection `z in [-2/sin50, +2/sin50]` vertically.
 * Exact 48 px tile boundaries sit at:
 *   x = ±1.500 world units (±24 px)
 *   z = ±1.500 / sin(50°) = ±1.958 world units (±24 px)
 * Each open socket extends to ±28 px (4 px overlap across neighbors!) and feathers
 * cleanly to alpha 0 before ±32 px so `?debug=roster` has 0 clipped cells.
 */
function createSeamGroundTexture(THREE, { sockets, seed = 500 }) {
    const size = 256;
    const rng = makeRng(seed);
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    // Coordinate mapping: canvas pixel 0..256 corresponds to plane world coords [-2..2] x [-2/sin50..2/sin50]
    // Tile socket ±24px = ±24/32 * 128 = ±96px from center; overlap tip ±28px = ±112px (16px clear margin!).
    const dirVec = {
        n: [0, -110],
        s: [0, 110],
        e: [110, 0],
        w: [-110, 0]
    };

    // Soft radial mineral knot at center (only where >=2 arms meet or ending begins)
    const knotR = sockets.length >= 3 ? 44 : 30;
    const knot = ctx.createRadialGradient(cx, cy, 2, cx, cy, knotR);
    knot.addColorStop(0.0, "rgba(18, 48, 60, 0.88)");
    knot.addColorStop(0.55, "rgba(14, 38, 48, 0.52)");
    knot.addColorStop(1.0, "rgba(14, 38, 48, 0)");
    ctx.fillStyle = knot;
    ctx.beginPath();
    ctx.arc(cx, cy, knotR, 0, Math.PI * 2);
    ctx.fill();

    // Draw each socket arm with deterministic mid-wobble that locks back to dead-center at the socket!
    const drawArm = (dx, dy, pass) => {
        const len = Math.hypot(dx, dy);
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const wobAmp = 9.0;
        const pts = [];
        const steps = 8;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            // Force exact 0 offset at start (knot) and past 0.72 (socket crossing ±96px .. ±110px!)
            const env = t < 0.72 ? Math.sin((t / 0.72) * Math.PI) : 0;
            const offset = env * Math.sin(t * Math.PI * 2.2 + seed * 0.13) * wobAmp;
            pts.push([cx + dx * t + nx * offset, cy + dy * t + ny * offset]);
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);

        if (pass === "soil") {
            ctx.strokeStyle = "rgba(18, 42, 52, 0.82)";
            ctx.lineWidth = 34;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
        } else if (pass === "fissure") {
            ctx.strokeStyle = "rgba(6, 10, 16, 0.94)";
            ctx.lineWidth = 14;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
        } else if (pass === "glow") {
            ctx.strokeStyle = "rgba(34, 211, 238, 0.72)";
            ctx.lineWidth = 7;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
        } else if (pass === "core") {
            ctx.strokeStyle = "rgba(224, 252, 255, 0.92)";
            ctx.lineWidth = 2.6;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
        }
        ctx.stroke();
    };

    for (const pass of ["soil", "fissure", "glow", "core"]) {
        for (const s of sockets) {
            const [dx, dy] = dirVec[s];
            drawArm(dx, dy, pass);
        }
    }

    // For endings (1 socket), add a tapering jagged hairline tail past the knot into empty ground
    if (sockets.length === 1) {
        const [dx, dy] = dirVec[sockets[0]];
        const tx = -dx * 0.50;
        const ty = -dy * 0.50;
        ctx.strokeStyle = "rgba(6, 10, 16, 0.88)";
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + tx * 0.55 + (rng() - 0.5) * 14, cy + ty * 0.55 + (rng() - 0.5) * 14);
        ctx.lineTo(cx + tx, cy + ty);
        ctx.stroke();

        ctx.strokeStyle = "rgba(103, 232, 249, 0.58)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + tx * 0.52, cy + ty * 0.52);
        ctx.stroke();
    }

    // Soft circular fade mask keeping the outer 12 px strictly alpha 0 (zero edge clips!)
    ctx.globalCompositeOperation = "destination-in";
    const mask = ctx.createRadialGradient(cx, cy, size * 0.34, cx, cy, size * 0.48);
    mask.addColorStop(0.0, "rgba(255,255,255,1)");
    mask.addColorStop(0.75, "rgba(255,255,255,1)");
    mask.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Build a seamless tile-aligned crystal seam crack piece (`straight-*`, `bent-*`, `forked-*`, `cross`, `end-*`).
 */
export function buildCrystalSeamPiece(THREE, { piece = "straight-ew", sockets = ["e", "w"], variant = 0 } = {}) {
    const seed = 7000 + piece.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 0) + variant * 97;
    const rng = makeRng(seed);
    const root = new THREE.Group();

    const planeW = 4.0;
    const planeD = 4.0 / SIN_50;
    const tex = createSeamGroundTexture(THREE, { sockets, seed });
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(planeW, planeD).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    ground.position.y = 0.01;
    ground.renderOrder = 0;
    root.add(ground);

    const mats = createCrystalMaterials(THREE, { isRich: false, step: 2, seed: seed + 19 });
    const unitVec = {
        n: [0, -1 / SIN_50],
        s: [0, 1 / SIN_50],
        e: [1, 0],
        w: [-1, 0]
    };

    // Place small interlocking crystal teeth along each open arm up to exact tile edge (1.50 world units)
    for (const s of sockets) {
        const [ux, uz] = unitVec[s];
        const px = -uz * SIN_50;
        const pz = ux / SIN_50;
        const count = 4;
        for (let i = 1; i <= count; i++) {
            const dist = (i / (count + 0.35)) * 1.62;
            const side = (i % 2 === 0 ? 1 : -1) * (0.09 + rng() * 0.11);
            addShard(THREE, root, mats, {
                x: ux * dist + px * side,
                z: uz * dist + pz * side * 0.72,
                baseR: 0.095 + rng() * 0.04,
                topR: 0.055 + rng() * 0.025,
                height: 0.22 + (1 - dist / 1.8) * 0.20 + rng() * 0.08,
                tipH: 0.12 + rng() * 0.06,
                leanX: px * (i % 2 === 0 ? 0.24 : -0.24) + ux * 0.08,
                leanZ: pz * (i % 2 === 0 ? 0.18 : -0.18) + uz * 0.08,
                yaw: rng() * Math.PI * 2,
                sides: 5,
                shardSeed: seed + i * 29 + s.charCodeAt(0)
            });
        }
    }

    // Center crystal knot (stronger at forks & crosses, delicate emerging tip at endings)
    if (sockets.length >= 3) {
        addShard(THREE, root, mats, {
            x: 0, z: 0, baseR: 0.19, topR: 0.12, height: 0.48, tipH: 0.20,
            leanX: 0.06, leanZ: -0.05, yaw: variant * 0.9, sides: 6, shardSeed: seed + 301
        });
        addShard(THREE, root, mats, {
            x: 0.14, z: 0.08, baseR: 0.12, topR: 0.07, height: 0.30, tipH: 0.14,
            leanX: 0.24, leanZ: 0.14, yaw: 1.5, sides: 5, shardSeed: seed + 302
        });
    } else if (sockets.length === 2) {
        addShard(THREE, root, mats, {
            x: (rng() - 0.5) * 0.12, z: (rng() - 0.5) * 0.12,
            baseR: 0.14, topR: 0.09, height: 0.34, tipH: 0.16,
            leanX: (rng() - 0.5) * 0.24, leanZ: (rng() - 0.5) * 0.20,
            yaw: rng() * Math.PI * 2, sides: 6, shardSeed: seed + 303
        });
    } else {
        // Ending bud
        addShard(THREE, root, mats, {
            x: 0, z: 0, baseR: 0.12, topR: 0.07, height: 0.24, tipH: 0.12,
            yaw: 0.4, sides: 5, shardSeed: seed + 304
        });
    }

    addHeavedRockChips(THREE, root, {
        count: sockets.length + 2,
        radius: 0.55,
        scaleBase: 0.06,
        isRich: false,
        seed: seed + 400
    });

    return root;
}

/**
 * Build loose scattered crystal splinters (8 variants) or crystalline pebbles (8 variants).
 */
export function buildCrystalScatterPiece(THREE, { kind = "splinters", variant = 0 } = {}) {
    const isRich = variant >= 6; // last 2 variants carry rich violet-blue accents
    const seed = (kind === "pebbles" ? 9200 : 8400) + variant * 73;
    const rng = makeRng(seed);
    const root = new THREE.Group();
    const mats = createCrystalMaterials(THREE, { isRich, step: 2, seed: seed + 17 });
    const rockMat = new THREE.MeshStandardMaterial({
        color: isRich ? 0x4b455a : 0x565c5e,
        roughness: 0.88,
        metalness: 0.06
    });

    if (kind === "splinters") {
        const count = 2 + (variant % 3);
        for (let i = 0; i < count; i++) {
            const a = rng() * Math.PI * 2;
            const r = i === 0 ? 0.10 : 0.28 + rng() * 0.34;
            addFallenShard(THREE, root, mats, {
                x: Math.cos(a) * r,
                z: Math.sin(a) * r * 0.82,
                yaw: rng() * Math.PI * 2,
                len: 0.36 + rng() * 0.38,
                radius: 0.065 + rng() * 0.04,
                shardSeed: seed + i * 19
            });
        }
    } else {
        const count = 3 + (variant % 4);
        for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.55;
            const r = 0.18 + rng() * 0.44;
            const s = 0.08 + rng() * 0.07;
            const geo = new THREE.DodecahedronGeometry(s, 0);
            geo.scale(1.15 + rng() * 0.5, 0.55 + rng() * 0.35, 0.85 + rng() * 0.4);
            const isCrystalPebble = i % 2 === 0;
            const mesh = new THREE.Mesh(geo, isCrystalPebble ? mats.outerMat : rockMat);
            mesh.position.set(Math.cos(a) * r, s * 0.35, Math.sin(a) * r * 0.82);
            mesh.rotation.set(rng() * 0.6, rng() * Math.PI * 2, rng() * 0.6);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            root.add(mesh);
        }
    }
    return root;
}
