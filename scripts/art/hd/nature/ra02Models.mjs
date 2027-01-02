/**
 * RA02 — 3D HD PBR models for large boulders/outcrops, 1950s ruins, and
 * burnt, felled, gunfire-damaged, regrowing, and shattered trees for all
 * three climates (`temperate`, `desert`, `winter`).
 *
 * Uses the same world scale as `plants.mjs` (16 px/unit for trees so damaged
 * and living trees swap cleanly at identical pixel coordinates) and the same
 * camera/sun rig as `render-nature.mjs` / `render-hd-units.mjs`.
 *
 * All sprite IDs end in `-temperate`, `-desert`, or `-winter` so `matchArt.js`
 * bundles each set strictly with its own climate.
 */

const CLIMATES = ["temperate", "desert", "winter"];

/** Size, anchor, and pixels-per-unit per sprite category. */
export const RA02_SPRITE_SHAPE = {
    rocks: { size: [96, 88], anchor: [0.47, 0.62], ppu: 22 },
    ruins: { size: [112, 104], anchor: [0.48, 0.60], ppu: 22 },
    "tree-damage": { size: [160, 160], anchor: [0.38, 0.58], ppu: 16 },
    "tree-debris": { size: [48, 48], anchor: [0.50, 0.50], ppu: 28 }
};

/** Build catalog map: spriteId -> { category, climate, animations: { name: { frames, seed } } }. */
export const RA02_CATALOG = {};
for (const climate of CLIMATES) {
    const cOff = climate === "temperate" ? 0 : climate === "desert" ? 10000 : 20000;
    RA02_CATALOG[`n-rocks-${climate}`] = {
        category: "rocks",
        climate,
        animations: {
            boulder: { frames: 5, seed: 1100 + cOff },
            group: { frames: 4, seed: 1200 + cOff },
            outcrop: { frames: 3, seed: 1300 + cOff }
        }
    };
    RA02_CATALOG[`n-ruins-${climate}`] = {
        category: "ruins",
        climate,
        animations: {
            wall: { frames: 3, seed: 2100 + cOff },
            car: { frames: 3, seed: 2200 + cOff },
            roof: { frames: 3, seed: 2300 + cOff },
            crater: { frames: 3, seed: 2400 + cOff }
        }
    };
    RA02_CATALOG[`n-tree-damage-${climate}`] = {
        category: "tree-damage",
        climate,
        animations: {
            burnt: { frames: 4, seed: 3100 + cOff },
            felled: { frames: 4, seed: 3200 + cOff },
            "shot-up": { frames: 6, seed: 3300 + cOff },
            stripped: { frames: 6, seed: 3300 + cOff }, // identical seeds -> aligned!
            stump: { frames: 6, seed: 3300 + cOff },    // identical seeds -> aligned!
            shoots: { frames: 3, seed: 3400 + cOff },
            sprout: { frames: 3, seed: 3500 + cOff },
            young: { frames: 3, seed: 3600 + cOff }
        }
    };
    RA02_CATALOG[`n-tree-debris-${climate}`] = {
        category: "tree-debris",
        climate,
        animations: {
            branch: { frames: 6, seed: 4100 + cOff },
            leaf: { frames: 4, seed: 4200 + cOff },
            twig: { frames: 4, seed: 4300 + cOff },
            splinter: { frames: 4, seed: 4400 + cOff }
        }
    };
}

export const shapeOfRA02 = (id) => {
    const entry = RA02_CATALOG[id];
    if (!entry) throw new Error(`Unknown RA02 sprite id: ${id}`);
    return RA02_SPRITE_SHAPE[entry.category];
};

const UP = [0, 1, 0];

/** Climate material palettes aligned with DS15 terrain tokens and `plants.mjs`. */
const PAL = {
    temperate: {
        rock: ["#75736b", "#848177", "#65645c", "#928e83", "#5a5952"],
        rockDark: "#464640",
        rockLight: "#9d9a8e",
        cap: ["#4f6835", "#5c753f", "#455c2e"],
        capKind: "moss",
        soil: ["#5e4e3a", "#6c5942", "#4f4130"],
        brick: ["#844e3c", "#915844", "#724434", "#9c6850"],
        plaster: ["#aba291", "#9b9282", "#b7ae9d"],
        roofTile: ["#784334", "#693b2f", "#8a4e3d", "#5b554e"],
        wood: ["#5f4936", "#705740", "#4d3c2d"],
        splinter: ["#c8b38c", "#d4c09b", "#b69f78"],
        burntBark: ["#2b2826", "#35312e", "#221f1d", "#3f3a36"],
        ash: ["#6e6b66", "#5c5955", "#7f7c76"],
        leaf: ["#4d6a33", "#5a7a3a", "#668743", "#456030"],
        freshLeaf: ["#5f8a3c", "#6f9c46", "#537a34", "#7ca950"],
        autumnLeaf: ["#8c6a2e", "#a07a35", "#8b4f2c", "#7d6a34"],
        pine: ["#34502f", "#3f5e38", "#2d4529", "#4a6a40"],
        bark: "#5b4836",
        birchBark: "#cfcabb",
        carPaint: ["#3a4b58", "#6b3732", "#4a5344"],
        puddle: "#364442",
        snow: 0
    },
    desert: {
        rock: ["#9c7c5b", "#ad8b67", "#8a6c4e", "#bc9b75", "#785d43"],
        rockDark: "#634c37",
        rockLight: "#c8a982",
        cap: ["#c4aa82", "#b89c74", "#d0b790"],
        capKind: "sand",
        soil: ["#b0946c", "#a0845d", "#bfa47b"],
        brick: ["#a88c6b", "#9b7e5e", "#b59a78", "#8d7253"],
        plaster: ["#c6b292", "#b7a180", "#d1bfa0"],
        roofTile: ["#966f4a", "#856241", "#a67d56", "#7a6850"],
        wood: ["#7d6446", "#8c7151", "#68523a"],
        splinter: ["#d2bc93", "#dcc79f", "#c0a880"],
        burntBark: ["#342d28", "#3e3630", "#292420", "#494039"],
        ash: ["#8c8173", "#776d61", "#9b9081"],
        leaf: ["#6e7440", "#7d824b", "#5f6637", "#66783a"],
        freshLeaf: ["#7b9044", "#8a9f4f", "#6d803b"],
        autumnLeaf: ["#9a8250", "#aa925e", "#8a7345"],
        pine: ["#66783a", "#748645", "#586a32"],
        bark: "#6b5440",
        birchBark: "#8f7a62",
        carPaint: ["#7c6952", "#824d3b", "#646d66"],
        puddle: null,
        snow: 0
    },
    winter: {
        rock: ["#687079", "#78818a", "#586068", "#879099", "#4b535b"],
        rockDark: "#3a4047",
        rockLight: "#98a2ab",
        cap: ["#c9d3dc", "#bcc7d1", "#d4dde5"],
        capKind: "snow",
        soil: ["#686d72", "#5a5f64", "#777c82"],
        brick: ["#77544c", "#6a4a43", "#845f56", "#6d6664"],
        plaster: ["#9ea3a8", "#8f959b", "#adb2b7"],
        roofTile: ["#4e555c", "#5b626a", "#43494f", "#67544c"],
        wood: ["#554a42", "#63564d", "#473d36"],
        splinter: ["#bfb098", "#ccbda5", "#ae9f87"],
        burntBark: ["#272729", "#323235", "#1f1f21", "#3b3b3e"],
        ash: ["#7c8288", "#6b7076", "#8c9298"],
        leaf: ["#3e564a", "#33493f", "#4a6457", "#54655c"],
        freshLeaf: ["#587e4b", "#658d57", "#4c6e40", "#6c8c5e"],
        autumnLeaf: ["#7b705a", "#8a7e66", "#6c624e"],
        pine: ["#33493f", "#3e564a", "#2b3e36", "#344a4c"],
        bark: "#4c3d32",
        birchBark: "#b9b8b2",
        carPaint: ["#3f4c58", "#5f3938", "#4f5656"],
        puddle: null,
        snow: 0.6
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
    const range = (a, b) => a + rnd() * (b - a);
    const count = (a, b) => Math.floor(range(a, b + 0.999));
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    return { rnd, range, count, pick };
}

function createBuilder(THREE, seed) {
    const rng = makeRng(seed);
    const { rnd, range, count, pick } = rng;
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const root = new THREE.Group();

    // Shared leaf/splinter/chip geometry batch for crisp unified foliage shading
    const pos = [];
    const nor = [];
    const col = [];
    const tint = new THREE.Color();

    const tri = (a, b, c, n, hex, tone = 1) => {
        tint.set(hex).multiplyScalar(tone);
        for (const p of [a, b, c]) {
            pos.push(p.x, p.y, p.z);
            nor.push(n.x, n.y, n.z);
            col.push(tint.r, tint.g, tint.b);
        }
    };
    const leaf = (at, dir, n, len, wide, hex, tone = 1) => {
        const side = V().crossVectors(dir, n);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize().multiplyScalar(wide / 2);
        const tip = at.clone().addScaledVector(dir, len);
        const mid = at.clone().addScaledVector(dir, len * 0.45);
        tri(at, mid.clone().add(side), tip, n, hex, tone);
        tri(at, tip, mid.clone().sub(side), n, hex, tone);
    };
    const onSphere = () => {
        const y = range(-1, 1);
        const a = range(0, Math.PI * 2);
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        return V(Math.cos(a) * r, y, Math.sin(a) * r);
    };
    const solid = (hex, rough = 0.9, metal = 0, flat = true) => new THREE.MeshStandardMaterial({
        color: hex, roughness: rough, metalness: metal, flatShading: flat
    });
    const smoothMat = (hex, rough = 0.55, metal = 0.25) => new THREE.MeshStandardMaterial({
        color: hex, roughness: rough, metalness: metal, flatShading: false
    });
    const add = (geometry, material, parent = root) => {
        const mesh = new THREE.Mesh(geometry, material);
        parent.add(mesh);
        return mesh;
    };
    const limb = (a, b, ra, rb, material, segs = 7, parent = root) => {
        const d = b.clone().sub(a);
        const len = d.length();
        if (len < 1e-4) return null;
        const mesh = add(new THREE.CylinderGeometry(rb, ra, len, segs), material, parent);
        mesh.position.copy(a).addScaledVector(d, 0.5);
        mesh.quaternion.setFromUnitVectors(V(...UP), d.normalize());
        return mesh;
    };
    const bent = (a, b, ra, rb, material, bend = 0.16, parts = 4, parent = root) => {
        const off = V(range(-1, 1), range(-0.3, 0.3), range(-1, 1)).multiplyScalar(bend * a.distanceTo(b));
        let from = a.clone();
        for (let i = 1; i <= parts; i++) {
            const t = i / parts;
            const to = a.clone().lerp(b, t).addScaledVector(off, Math.sin(Math.PI * t));
            limb(from, to, ra + (rb - ra) * ((i - 1) / parts), ra + (rb - ra) * t, material, 7, parent);
            from = to;
        }
        return from;
    };
    /** Jagged broken splintered tip cap at the end of a snapped trunk or branch. */
    const splinterTip = (at, dir, radius, splinterHex, barkMat, spikes = 5, lengthMul = 1.6) => {
        const d = dir.clone().normalize();
        const ref = Math.abs(d.y) < 0.85 ? V(0, 1, 0) : V(1, 0, 0);
        const u = V().crossVectors(d, ref).normalize();
        const v = V().crossVectors(d, u).normalize();
        const woodMat = solid(splinterHex, 0.86, 0, true);
        // Pale core plug
        const plug = add(new THREE.CylinderGeometry(radius * 0.62, radius * 0.84, radius * 0.55, 6), woodMat);
        plug.position.copy(at).addScaledVector(d, radius * 0.14);
        plug.quaternion.setFromUnitVectors(V(...UP), d);
        // Individual jagged wooden spikes
        for (let i = 0; i < spikes; i++) {
            const a = (i / spikes) * Math.PI * 2 + range(-0.35, 0.35);
            const radial = range(0.25, 0.82) * radius;
            const len = radius * range(0.9, 2.2) * lengthMul;
            const base = at.clone().addScaledVector(u, Math.cos(a) * radial).addScaledVector(v, Math.sin(a) * radial);
            const spikeDir = d.clone().addScaledVector(u, Math.cos(a) * range(-0.22, 0.28)).addScaledVector(v, Math.sin(a) * range(-0.22, 0.28)).normalize();
            const cone = add(new THREE.ConeGeometry(radius * range(0.18, 0.36), len, 4), i % 3 === 0 ? barkMat : woodMat);
            cone.position.copy(base).addScaledVector(spikeDir, len * 0.42);
            cone.quaternion.setFromUnitVectors(V(...UP), spikeDir);
        }
    };
    const lump = (r, rough, material, squash = 0.68, detail = 1, parent = root) => {
        const g = new THREE.IcosahedronGeometry(r, detail);
        const p = g.attributes.position;
        const seen = new Map();
        for (let i = 0; i < p.count; i++) {
            const key = [p.getX(i), p.getY(i), p.getZ(i)].map((w) => w.toFixed(3)).join();
            if (!seen.has(key)) seen.set(key, 1 + range(-rough, rough));
            const k = seen.get(key);
            p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k);
        }
        g.computeVertexNormals();
        return add(g, material, parent);
    };
    /** Beveled strata rock mesh with flattened base, fracture planes, and optional contour-hugging snow. */
    const strataRock = (rx, ry, rz, material, { detail = 2, rough = 0.24, flatTop = 0, strata = 0.14, snowColors = null } = {}) => {
        const g = new THREE.IcosahedronGeometry(1, detail);
        const p = g.attributes.position;
        // 3 random fracture planes to carve crisp natural rock facets
        const planes = Array.from({ length: 3 }, () => ({
            n: onSphere(),
            d: range(0.58, 0.88)
        }));
        const phase = range(0, 6.28);
        const freq = range(2.8, 5.2);
        const seen = new Map();
        for (let i = 0; i < p.count; i++) {
            const ox = p.getX(i), oy = p.getY(i), oz = p.getZ(i);
            const key = [ox, oy, oz].map((w) => w.toFixed(3)).join();
            let v = seen.get(key);
            if (!v) {
                let x = ox, y = oy, z = oz;
                for (const pl of planes) {
                    const dot = x * pl.n.x + y * pl.n.y + z * pl.n.z;
                    if (dot > pl.d) {
                        const push = (dot - pl.d) * 0.72;
                        x -= pl.n.x * push;
                        y -= pl.n.y * push;
                        z -= pl.n.z * push;
                    }
                }
                const shelf = 1 + Math.sin(y * freq + phase) * strata;
                const k = (1 + range(-rough, rough)) * shelf;
                x *= k * rx;
                y *= k * ry;
                z *= k * rz;
                if (flatTop > 0 && y > ry * flatTop) y = ry * flatTop + (y - ry * flatTop) * 0.22;
                if (y < -ry * 0.35) y = -ry * 0.35 + (y + ry * 0.35) * 0.2;
                v = [x, y + ry * 0.38, z];
                seen.set(key, v);
            }
            p.setXYZ(i, v[0], v[1], v[2]);
        }
        g.computeVertexNormals();
        if (snowColors) {
            const baseCol = material.color.clone();
            const nrm = g.attributes.normal;
            const vc = new Float32Array(p.count * 3);
            const snowA = new THREE.Color(snowColors[0]);
            const snowB = new THREE.Color(snowColors[1] ?? snowColors[0]);
            const tmp = new THREE.Color();
            for (let i = 0; i < p.count; i += 3) {
                // Flat-shaded face normal average so snow settles cleanly onto upward facets
                const ny = (nrm.getY(i) + nrm.getY(i + 1) + nrm.getY(i + 2)) / 3;
                const nx = (nrm.getX(i) + nrm.getX(i + 1) + nrm.getX(i + 2)) / 3;
                const faceBias = ny - nx * 0.14; // windward upper-left snow drift bias
                const snowy = faceBias > 0.56 ? Math.min(1, (faceBias - 0.52) * 3.0) : 0;
                tmp.copy(baseCol).lerp(i % 2 === 0 ? snowA : snowB, snowy * 0.88);
                for (let k = 0; k < 3; k++) {
                    vc[(i + k) * 3] = tmp.r;
                    vc[(i + k) * 3 + 1] = tmp.g;
                    vc[(i + k) * 3 + 2] = tmp.b;
                }
            }
            g.setAttribute("color", new THREE.BufferAttribute(vc, 3));
            const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
            return add(g, mat);
        }
        return add(g, material);
    };
    const clump = (at, r, { colors, leaves = 120, size = 0.26, flat = 0.85, core = colors[0], snow = 0, wild = 0.55 }) => {
        const inner = lump(1, 0.12, solid(new THREE.Color(core).multiplyScalar(0.68), 0.96), 1, 2);
        inner.scale.set(r * 0.82, r * 0.82 * flat, r * 0.82);
        inner.position.copy(at);
        for (let i = 0; i < leaves; i++) {
            const n = onSphere();
            if (n.y < -0.5) n.y *= -1;
            const reach = r * range(0.8, 1.08);
            const p = at.clone().add(V(n.x * reach, n.y * reach * flat, n.z * reach));
            const dir = V(n.x + range(-1, 1), n.y * 0.4 + range(-0.8, 0.5), n.z + range(-1, 1)).normalize();
            const face = n.clone().addScaledVector(onSphere(), wild * 0.55).normalize();
            const white = snow > 0 && n.y > range(0.75 - snow, 0.95 - snow * 0.6);
            leaf(p, dir, face, size * range(0.7, 1.25), size * range(0.5, 0.8), white ? "#dfe8ee" : pick(colors), range(0.8, 1.15) * (0.78 + 0.26 * n.y));
        }
    };
    const scatterChips = (n, radius, hexList, size = [0.06, 0.15]) => {
        for (let i = 0; i < n; i++) {
            const a = range(0, Math.PI * 2);
            const r = radius * Math.sqrt(rnd());
            const len = range(...size);
            const p = V(Math.cos(a) * r, range(0.02, 0.05), Math.sin(a) * r * 0.9);
            leaf(p, V(Math.cos(a + range(-1, 1)), range(0.05, 0.2), Math.sin(a + range(-1, 1))).normalize(), V(0, 1, 0), len, len * range(0.32, 0.62), pick(hexList), range(0.85, 1.12));
        }
    };
    const finalize = () => {
        if (pos.length > 0) {
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
            g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
            const material = new THREE.MeshStandardMaterial({
                vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide
            });
            material.onBeforeCompile = (shader) => {
                shader.fragmentShader = shader.fragmentShader.replace(
                    "#include <normal_fragment_begin>",
                    "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;"
                );
            };
            add(g, material);
        }
        return root;
    };

    return { rng, rnd, range, count, pick, V, root, add, limb, bent, splinterTip, lump, strataRock, clump, leaf, tri, onSphere, solid, smoothMat, scatterChips, finalize };
}

/* =========================== 1. LARGE ROCKS =========================== */

function addCapLeaves(b, pal, center, rx, topY, rz, n = 40) {
    for (let i = 0; i < n; i++) {
        const a = b.range(0, Math.PI * 2);
        const r = Math.sqrt(b.rnd());
        const px = center.x + Math.cos(a) * rx * r * 0.72;
        const pz = center.z + Math.sin(a) * rz * r * 0.72;
        const py = topY + b.range(-0.08, 0.06);
        b.leaf(b.V(px, py, pz), b.V(Math.cos(a), 0.1, Math.sin(a)).normalize(), b.V(0, 1, 0), b.range(0.16, 0.28), b.range(0.12, 0.22), b.pick(pal.cap), b.range(0.88, 1.12));
    }
}

function addBaseScree(b, pal, radius, n = 10) {
    for (let i = 0; i < n; i++) {
        const a = b.range(0, Math.PI * 2);
        const r = radius * b.range(0.65, 1.18);
        const sz = b.range(0.08, 0.22);
        const st = b.lump(sz, 0.28, b.solid(b.pick(pal.rock), 0.92), b.range(0.45, 0.7), 0);
        st.position.set(Math.cos(a) * r, sz * 0.24, Math.sin(a) * r * 0.85);
        st.rotation.y = b.range(0, 6.28);
    }
}

function buildRock(THREE, pal, anim, frame, seed) {
    const b = createBuilder(THREE, seed);
    const mainMat = b.solid(pal.rock[frame % pal.rock.length], 0.91);
    const altMat = b.solid(b.pick(pal.rock), 0.93);
    const capMat = b.solid(b.pick(pal.cap), 0.95);

    if (anim === "boulder") {
        // 5 distinct single large boulders: monolith, leaning crag, rounded erratic, split twin, stepped pyramid
        const profiles = [
            { rx: 0.95, ry: 1.38, rz: 0.82, flat: 0.55, strata: 0.16, lean: 0.08 },
            { rx: 1.15, ry: 1.08, rz: 0.95, flat: 0.0, strata: 0.11, lean: -0.22 },
            { rx: 1.24, ry: 0.88, rz: 1.04, flat: 0.0, strata: 0.08, lean: 0.06 },
            { rx: 0.88, ry: 1.25, rz: 0.85, flat: 0.65, strata: 0.20, lean: 0.18 },
            { rx: 1.12, ry: 1.18, rz: 0.96, flat: 0.42, strata: 0.22, lean: -0.10 }
        ];
        const snowColors = pal.capKind === "snow" ? pal.cap : null;
        const pf = profiles[frame % profiles.length];
        const main = b.strataRock(pf.rx, pf.ry, pf.rz, mainMat, { detail: 2, rough: 0.20, flatTop: pf.flat, strata: pf.strata, snowColors });
        main.rotation.set(b.range(-0.1, 0.1), b.range(0, 6.28), pf.lean);

        if (frame === 3) {
            // Split twin rock face with crevice
            const side = b.strataRock(0.62, 0.95, 0.66, altMat, { detail: 2, rough: 0.22, flatTop: 0.4, strata: 0.18, snowColors });
            side.position.set(0.55, 0.04, 0.18);
            side.rotation.set(0.08, b.range(0, 6.28), -0.24);
        } else {
            // Secondary shoulder buttress for natural massing
            const shoulder = b.strataRock(pf.rx * 0.56, pf.ry * 0.52, pf.rz * 0.55, altMat, { detail: 1, rough: 0.24, snowColors });
            const sa = b.range(0, Math.PI * 2);
            shoulder.position.set(Math.cos(sa) * pf.rx * 0.52, -0.02, Math.sin(sa) * pf.rz * 0.46);
        }

        // Climate cap (moss/sand drift — winter snow already hugs upward facets!)
        if (pal.capKind === "moss") {
            addCapLeaves(b, pal, b.V(-0.1, 0, -0.06), pf.rx, pf.ry * 0.95, pf.rz, 42);
        } else if (pal.capKind === "sand") {
            // Sand drift banked against rock foot
            const drift = b.lump(pf.rx * 0.92, 0.14, capMat, 0.18, 2);
            drift.position.set(0.28, 0.05, 0.34);
            drift.scale.set(1.1, 1, 0.68);
        }
        // Dark soil contact ring / base skirt & scree stones
        const base = b.lump(pf.rx * 0.88, 0.14, b.solid(b.pick(pal.capKind === "snow" ? pal.cap : pal.soil), 0.98), 0.12, 1);
        base.position.set(0, 0.02, 0);
        addBaseScree(b, pal, pf.rx * 1.15, 11);
    } else if (anim === "group") {
        // 4 distinct clusters of 3–5 leaning/interlocking boulders
        const snowColors = pal.capKind === "snow" ? pal.cap : null;
        const rockN = 3 + (frame % 3);
        const turn = frame * 1.45 + b.range(-0.2, 0.2);
        for (let i = 0; i < rockN; i++) {
            const isHero = i === 0;
            const a = turn + (i / rockN) * Math.PI * 2 + b.range(-0.35, 0.35);
            const dist = isHero ? b.range(0, 0.22) : b.range(0.55, 0.95);
            const rx = isHero ? b.range(0.76, 0.92) : b.range(0.38, 0.62);
            const ry = isHero ? b.range(0.95, 1.28) : b.range(0.45, 0.82);
            const rz = rx * b.range(0.8, 1.05);
            const rk = b.strataRock(rx, ry, rz, b.solid(b.pick(pal.rock), 0.91), { detail: isHero ? 2 : 1, rough: 0.22, flatTop: b.rnd() < 0.45 ? 0.55 : 0, snowColors });
            rk.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist * 0.82);
            rk.rotation.set(b.range(-0.18, 0.18), b.range(0, 6.28), b.range(-0.22, 0.22));
            if (pal.capKind === "moss" && (isHero || i === 1)) {
                addCapLeaves(b, pal, rk.position, rx, ry * 0.92, rz, isHero ? 28 : 16);
            }
        }
        const pad = b.lump(1.22, 0.14, b.solid(b.pick(pal.capKind === "sand" || pal.capKind === "snow" ? pal.cap : pal.soil), 0.98), 0.09, 2);
        pad.position.set(0, 0.01, 0);
        addBaseScree(b, pal, 1.32, 13);
    } else {
        // 3 distinct flat stepped outcrops (passable ground rock slabs)
        const snowColors = pal.capKind === "snow" ? pal.cap : null;
        const tiers = 2 + (frame % 2);
        for (let t = 0; t < tiers; t++) {
            const s = 1 - t * 0.28;
            const slab = b.strataRock(1.42 * s, 0.34 - t * 0.04, 1.06 * s, b.solid(b.pick(pal.rock), 0.93), {
                detail: 2, rough: 0.16, flatTop: 0.28, strata: 0.12, snowColors
            });
            slab.position.set(t * b.range(-0.32, 0.32), t * 0.18, t * b.range(-0.22, 0.22));
            slab.rotation.y = frame * 0.95 + b.range(-0.35, 0.35);
        }
        if (pal.capKind === "moss") {
            addCapLeaves(b, pal, b.V(-0.2, 0, -0.1), 1.25, 0.42, 0.9, 36);
        }
        addBaseScree(b, pal, 1.35, 9);
    }
    return b.finalize();
}

/* =========================== 2. RUINS & 1950s BURNT CAR =========================== */

function buildWallRuin(THREE, b, pal, frame) {
    const brickMats = pal.brick.map((hex) => b.solid(hex, 0.93));
    const plasterMat = b.solid(b.pick(pal.plaster), 0.92);
    const mortarMat = b.solid(pal.rockDark, 0.97);
    const rebarMat = b.solid("#4a362c", 0.72, 0.55);
    const capMat = b.solid(b.pick(pal.cap), 0.95);

    const placeWallSegment = (ox, oz, len, height, thick, rotY, windowHole = false, jaggedSide = 1) => {
        const g = new THREE.Group();
        g.position.set(ox, 0, oz);
        g.rotation.y = rotY;
        b.root.add(g);

        // Low foundation plinth
        const plinth = b.add(new THREE.BoxGeometry(len + 0.14, 0.22, thick + 0.14), mortarMat, g);
        plinth.position.set(0, 0.11, 0);

        const rows = Math.round(height / 0.24);
        const cols = Math.round(len / 0.32);
        const bh = height / rows;
        const bw = len / cols;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const u = (c + 0.5) / cols - 0.5;
                const v = (r + 0.5) / rows;
                // Carve realistic jagged stepped break across the top/side
                const breakLimit = 0.92 - (jaggedSide > 0 ? Math.max(0, u + 0.35) * 0.78 : Math.max(0, 0.35 - u) * 0.78) + b.range(-0.14, 0.14);
                if (v > breakLimit) continue;
                // Optional window cutout with sill
                if (windowHole && Math.abs(u) < 0.22 && v > 0.36 && v < 0.78) continue;
                const mat = (b.rnd() < 0.55 || v > breakLimit - 0.22) ? b.pick(brickMats) : plasterMat;
                const bx = u * len;
                const by = 0.22 + r * bh + bh * 0.5;
                const bz = b.range(-0.025, 0.025);
                const brick = b.add(new THREE.BoxGeometry(bw * 0.96, bh * 0.94, thick * b.range(0.92, 1.04)), mat, g);
                brick.position.set(bx, by, bz);
                // Top jagged brick gets bent rebar stub
                if (v > breakLimit - 0.18 && b.rnd() < 0.32) {
                    const rod = b.add(new THREE.CylinderGeometry(0.024, 0.026, b.range(0.28, 0.55), 5), rebarMat, g);
                    rod.position.set(bx + b.range(-0.05, 0.05), by + bh * 0.75, bz);
                    rod.rotation.set(b.range(-0.5, 0.5), 0, b.range(-0.6, 0.6));
                }
            }
        }
        if (windowHole) {
            const sill = b.add(new THREE.BoxGeometry(len * 0.5, 0.11, thick + 0.12), b.solid(pal.rockLight, 0.9), g);
            sill.position.set(0, 0.22 + height * 0.34, 0);
        }
        if (pal.capKind === "snow") {
            const sc = b.add(new THREE.BoxGeometry(len * 0.55, 0.10, thick + 0.05), capMat, g);
            sc.position.set(-len * 0.18 * jaggedSide, 0.22 + height * 0.72, 0);
        }
    };

    if (frame === 0) {
        // L-corner ruined brick wall with window opening
        placeWallSegment(-0.22, -0.35, 2.05, 1.55, 0.34, 0.22, true, 1);
        placeWallSegment(-1.05, 0.42, 1.48, 1.28, 0.32, Math.PI / 2 + 0.22, false, -1);
    } else if (frame === 1) {
        // Long breached facade wall with exposed end buttress & pipe
        placeWallSegment(0.0, 0.0, 2.38, 1.48, 0.36, -0.18, false, 1);
        const buttress = b.add(new THREE.BoxGeometry(0.42, 1.12, 0.62), plasterMat);
        buttress.position.set(-0.92, 0.56, 0.28);
        buttress.rotation.y = -0.18;
        b.limb(b.V(0.45, 0.38, 0.2), b.V(0.88, 0.52, 0.55), 0.06, 0.055, rebarMat, 8);
    } else {
        // Broken arched doorway ruin
        placeWallSegment(-0.68, -0.06, 0.92, 1.62, 0.36, 0.12, false, 1);
        placeWallSegment(0.68, 0.10, 0.92, 1.28, 0.36, 0.12, false, -1);
        const lintel = b.add(new THREE.BoxGeometry(1.18, 0.22, 0.44), b.solid(pal.rockLight, 0.9));
        lintel.position.set(-0.08, 1.38, 0.02);
        lintel.rotation.set(0.04, 0.12, -0.22);
    }

    // Scattered fallen bricks & rubble around foot
    for (let i = 0; i < 16; i++) {
        const a = b.range(0, Math.PI * 2);
        const r = b.range(0.28, 1.32);
        const isChunk = b.rnd() < 0.35;
        const m = isChunk
            ? b.lump(b.range(0.14, 0.26), 0.26, plasterMat, 0.6, 0)
            : b.add(new THREE.BoxGeometry(b.range(0.16, 0.28), b.range(0.08, 0.14), b.range(0.11, 0.18)), b.pick(brickMats));
        m.position.set(Math.cos(a) * r, 0.08, Math.sin(a) * r * 0.78);
        m.rotation.set(b.range(-0.4, 0.4), b.range(0, 6.28), b.range(-0.3, 0.3));
    }
    if (pal.capKind === "moss") addCapLeaves(b, pal, b.V(-0.3, 0, 0.2), 1.0, 0.24, 0.7, 22);
}

/** Authentic 1950s rounded pontoon-fender burnt-out car (sedan / coupe / wagon). */
function buildBurnt1950Car(THREE, b, pal, frame) {
    const car = new THREE.Group();
    const yaws = [0.58, -0.74, 2.38];
    const tilts = [0.06, -0.09, 0.04];
    car.rotation.set(frame === 1 ? -0.05 : 0.03, yaws[frame % 3], tilts[frame % 3]);
    b.root.add(car);

    const paintHex = pal.carPaint[frame % pal.carPaint.length];
    const charredHex = "#34302d";
    const ashRoofHex = "#544c46";
    const rustHex = "#74442e";
    const bodyMat = b.smoothMat(paintHex, 0.78, 0.22);
    const scorchedMat = b.smoothMat(charredHex, 0.92, 0.10);
    const roofMat = b.smoothMat(ashRoofHex, 0.86, 0.16);
    const rustMat = b.smoothMat(rustHex, 0.88, 0.16);
    const chromeMat = b.smoothMat("#a0a3a0", 0.38, 0.78);
    const tyreMat = b.smoothMat("#262422", 0.95, 0.05);
    const rimMat = b.smoothMat("#6b645c", 0.58, 0.60);
    const seatMat = b.solid("#47362b", 0.96);

    const isWagon = frame === 2;
    const isCoupe = frame === 1;
    const L = isWagon ? 3.05 : 2.86;
    const W = 1.24;

    // Chassis pan / underbody (sits slightly low on deflated tyres)
    const pan = b.add(new THREE.BoxGeometry(L * 0.92, 0.18, W * 0.88), scorchedMat, car);
    pan.position.set(0, 0.25, 0);

    // Side pontoon body extruded profile (classic rounded 1950s slab-side fenders!)
    const shape = new THREE.Shape();
    shape.moveTo(-L * 0.48, 0.22);
    shape.quadraticCurveTo(-L * 0.51, 0.56, -L * 0.40, 0.72); // rounded 1950s trunk
    shape.lineTo(-L * 0.12, 0.76);
    shape.lineTo(L * 0.16, 0.76);
    shape.quadraticCurveTo(L * 0.46, 0.74, L * 0.50, 0.44);   // curved pontoon hood nose
    shape.quadraticCurveTo(L * 0.52, 0.24, L * 0.44, 0.22);
    shape.lineTo(-L * 0.48, 0.22);

    const extrude = new THREE.ExtrudeGeometry(shape, {
        depth: W - 0.14, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3
    });
    extrude.translate(0, 0, -(W - 0.14) / 2);
    const hull = b.add(extrude, bodyMat, car);
    hull.castShadow = hull.receiveShadow = true;

    // Scorched blistered hood panel (popped slightly ajar on wagon)
    const hood = b.add(new THREE.BoxGeometry(L * 0.31, 0.08, W * 0.76), frame === 2 ? rustMat : roofMat, car);
    hood.position.set(L * 0.29, 0.76, 0);
    if (frame === 2) {
        hood.position.y = 0.88;
        hood.rotation.z = 0.28;
        // Dark engine block inside open bay
        const eng = b.add(new THREE.BoxGeometry(0.46, 0.24, 0.42), scorchedMat, car);
        eng.position.set(L * 0.27, 0.68, 0);
    }

    // Hollow burnt cabin interior (visible through missing shattered glass)
    const rearSeat = b.add(new THREE.BoxGeometry(0.32, 0.28, W * 0.74), seatMat, car);
    rearSeat.position.set(-0.42, 0.62, 0);
    const frontSeat = b.add(new THREE.BoxGeometry(0.28, 0.26, W * 0.72), seatMat, car);
    frontSeat.position.set(0.08, 0.60, 0);
    // Steering wheel & dash bar
    const wheelRing = b.add(new THREE.TorusGeometry(0.10, 0.02, 6, 12), chromeMat, car);
    wheelRing.position.set(0.34, 0.82, 0.24);
    wheelRing.rotation.y = Math.PI / 2 - 0.3;

    // Classic rounded 1950s roof + pillars (no glass — burnt out!)
    const roofX0 = isWagon ? -L * 0.42 : isCoupe ? -L * 0.26 : -L * 0.30;
    const roofX1 = L * 0.14;
    const roofLen = roofX1 - roofX0;
    const roofMid = (roofX0 + roofX1) * 0.5;
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-roofLen * 0.5, 0);
    roofShape.quadraticCurveTo(0, 0.16, roofLen * 0.5, 0);
    roofShape.lineTo(roofLen * 0.5, -0.05);
    roofShape.lineTo(-roofLen * 0.5, -0.05);
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: W * 0.78, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2
    });
    roofGeo.translate(0, 0, -(W * 0.78) / 2);
    const roof = b.add(roofGeo, roofMat, car);
    roof.position.set(roofMid, 1.18, 0);
    if (frame === 1) roof.rotation.z = -0.04; // dented roof
    // Blistered rust/soot burn patches blended flush into the curved 1950s roof crown
    const burnSpot = b.lump(0.32, 0.16, rustMat, 0.16, 2, car);
    burnSpot.position.set(roofMid - 0.14, 1.29, 0.08);
    burnSpot.scale.set(1.55, 1.0, 0.92);
    const sootSpot = b.lump(0.24, 0.16, scorchedMat, 0.14, 2, car);
    sootSpot.position.set(roofMid + 0.16, 1.295, -0.08);
    sootSpot.scale.set(1.25, 1.0, 0.85);

    // Roof pillars (A, B, C) leaving hollow windows all around
    const pillarXs = isWagon
        ? [[roofX1, 0.26, 0.14], [-0.08, 0.0, 0.04], [-0.62, 0.0, 0.04], [roofX0 + 0.04, -0.08, -0.06]]
        : [[roofX1, 0.28, 0.18], [-0.14, 0.0, 0.03], [roofX0 + 0.02, -0.18, -0.16]];
    for (const [px, dx, tilt] of pillarXs) {
        for (const sz of [-1, 1]) {
            const pil = b.add(new THREE.BoxGeometry(0.07, 0.48, 0.07), rustMat, car);
            pil.position.set(px + dx * 0.42, 0.96, sz * (W * 0.41));
            pil.rotation.z = tilt;
            pil.rotation.x = sz * 0.14;
        }
    }
    // Split windshield center bar
    const divider = b.add(new THREE.BoxGeometry(0.05, 0.46, 0.05), chromeMat, car);
    divider.position.set(roofX1 + 0.11, 0.96, 0);
    divider.rotation.z = 0.28;

    // Ajar front door on coupe variant for storytelling
    if (isCoupe) {
        const door = b.add(new THREE.BoxGeometry(0.68, 0.44, 0.08), bodyMat, car);
        door.position.set(0.18, 0.56, W * 0.58);
        door.rotation.y = -0.52;
    }

    // Rounded chrome bumpers front & rear (slightly askew from blast)
    const fBumper = b.add(new THREE.CylinderGeometry(0.08, 0.08, W * 1.02, 10), chromeMat, car);
    fBumper.position.set(L * 0.50, 0.30, 0);
    fBumper.rotation.x = Math.PI / 2;
    fBumper.rotation.z = frame === 0 ? 0.12 : -0.06;
    const rBumper = b.add(new THREE.CylinderGeometry(0.08, 0.08, W * 1.00, 10), chromeMat, car);
    rBumper.position.set(-L * 0.49, 0.30, 0);
    rBumper.rotation.x = Math.PI / 2;
    rBumper.rotation.z = -0.08;

    // 1950s horizontal chrome grille ribs + round headlight bezels
    for (let g = 0; g < 3; g++) {
        const bar = b.add(new THREE.BoxGeometry(0.08, 0.04, W * 0.52), chromeMat, car);
        bar.position.set(L * 0.51, 0.44 + g * 0.075, 0);
    }
    for (const sz of [-1, 1]) {
        const hl = b.add(new THREE.CylinderGeometry(0.10, 0.11, 0.14, 12), chromeMat, car);
        hl.position.set(L * 0.49, 0.57, sz * (W * 0.34));
        hl.rotation.z = Math.PI / 2;
        const cavity = b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10), scorchedMat, car);
        cavity.position.set(L * 0.54, 0.57, sz * (W * 0.34));
        cavity.rotation.z = Math.PI / 2;
    }

    // 4 steel rims & deflated burnt tyres
    const wheelCoords = [[L * 0.30, W * 0.46], [L * 0.30, -W * 0.46], [-L * 0.30, W * 0.46], [-L * 0.30, -W * 0.46]];
    for (let wi = 0; wi < wheelCoords.length; wi++) {
        const [wx, wz] = wheelCoords[wi];
        const tyre = b.add(new THREE.TorusGeometry(0.20, 0.085, 8, 16), tyreMat, car);
        tyre.position.set(wx, 0.20, wz);
        tyre.scale.set(1.06, 0.82, 1.0); // deflated flat-spot!
        const hub = b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.10, 12), rimMat, car);
        hub.position.set(wx, 0.20, wz);
        hub.rotation.x = Math.PI / 2;
    }

    // Rust & soot streaks on panels
    const rustPatch = b.add(new THREE.BoxGeometry(0.75, 0.09, W * 0.62), rustMat, car);
    rustPatch.position.set(-L * 0.32, 0.72, 0.08);
    if (pal.capKind === "snow") {
        const sc = b.lump(0.56, 0.12, b.solid(b.pick(pal.cap), 0.96), 0.08, 2, car);
        sc.position.set(roofMid - 0.05, 1.305, -0.02);
        sc.scale.set(roofLen * 0.82, 1.0, 0.72);
    }
    // Scorched ground ash/soot halo & glass chips around wreck
    b.scatterChips(14, 1.48, [charredHex, "#696662", "#7c888c", rustHex], [0.08, 0.18]);
}

function buildCollapsedRoof(THREE, b, pal, frame) {
    const wallMat = b.solid(b.pick(pal.plaster), 0.93);
    const brickMat = b.solid(b.pick(pal.brick), 0.93);
    const tileMats = pal.roofTile.map((hex) => b.solid(hex, 0.91));
    const woodMat = b.solid(b.pick(pal.wood), 0.92);
    const splinterHex = b.pick(pal.splinter);
    const capMat = b.solid(b.pick(pal.cap), 0.95);

    const rot = (frame - 1) * 0.45 + b.range(-0.1, 0.1);
    const grp = new THREE.Group();
    grp.rotation.y = rot;
    b.root.add(grp);

    // Crushed corner foundation walls holding slumped roof halves
    for (const [cx, cz, w, d, h] of [
        [-0.95, -0.78, 0.95, 0.28, 0.65],
        [-1.28, -0.35, 0.28, 0.92, 0.58],
        [0.98, 0.62, 0.82, 0.28, 0.46]
    ]) {
        const wl = b.add(new THREE.BoxGeometry(w, h, d), b.rnd() < 0.5 ? wallMat : brickMat, grp);
        wl.position.set(cx, h * 0.5, cz);
    }

    // Two slumped pitched roof slabs angled inward where the ridge gave way
    const slabL = b.add(new THREE.BoxGeometry(2.55, 0.14, 1.38), b.pick(tileMats), grp);
    slabL.position.set(-0.08, 0.52, -0.38);
    slabL.rotation.set(0.46 + (frame === 1 ? 0.1 : 0), 0.04, -0.14);

    const slabR = b.add(new THREE.BoxGeometry(2.12, 0.13, 1.18), b.pick(tileMats), grp);
    slabR.position.set(0.18, 0.36, 0.48);
    slabR.rotation.set(-0.38, -0.06, 0.18);

    // Ribbed roof tile courses on top for crisp 3D depth
    for (let s = 0; s < 5; s++) {
        const rid = b.add(new THREE.BoxGeometry(2.48, 0.06, 0.12), b.pick(tileMats), slabL);
        rid.position.set(0, 0.09, -0.5 + s * 0.25);
    }

    // Exposed snapped wooden rafters & ridge beam jutting out
    for (let i = 0; i < 6; i++) {
        const rx = -1.0 + i * 0.42;
        const from = b.V(rx, 0.22, -0.95);
        const to = b.V(rx + b.range(-0.14, 0.14), b.range(0.85, 1.25), b.range(-0.22, 0.35));
        b.limb(from, to, 0.065, 0.055, woodMat, 6, grp);
        if (i % 2 === 0) {
            const p = b.V(rx + 0.08, 0.96, 0.02);
            const tip = p.clone().add(b.V(b.range(-0.25, 0.25), b.range(0.1, 0.3), b.range(0.4, 0.75)));
            b.limb(p, tip, 0.055, 0.04, woodMat, 5, grp);
            const sp = b.add(new THREE.ConeGeometry(0.05, 0.22, 4), b.solid(splinterHex, 0.88), grp);
            sp.position.copy(tip);
        }
    }
    // Fallen brick chimney stump on frames 0 and 2
    if (frame !== 1) {
        const chim = b.add(new THREE.BoxGeometry(0.48, 0.88, 0.44), brickMat, grp);
        chim.position.set(0.68, 0.38, -0.25);
        chim.rotation.set(0.28, 0.15, -0.62);
    }
    if (pal.capKind === "snow") {
        const sc = b.lump(0.75, 0.15, capMat, 0.22, 1, grp);
        sc.position.set(-0.35, 0.86, -0.36);
        sc.scale.set(1.5, 0.7, 0.9);
    }
    // Scattered broken shingles/tiles around edge
    for (let i = 0; i < 14; i++) {
        const a = b.range(0, Math.PI * 2);
        const r = b.range(0.7, 1.55);
        const sh = b.add(new THREE.BoxGeometry(b.range(0.18, 0.32), 0.05, b.range(0.14, 0.24)), b.pick(tileMats), grp);
        sh.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.82);
        sh.rotation.set(b.range(-0.2, 0.2), b.range(0, 6.28), b.range(-0.2, 0.2));
    }
}

function buildShellCrater(THREE, b, pal, frame) {
    const outerR = b.range(1.45, 1.68);
    const radSegs = 28;
    const radialRings = 8;
    const geo = new THREE.BufferGeometry();
    const verts = [];
    const colors = [];
    const indices = [];
    const rimCol = new THREE.Color(b.pick(pal.soil));
    const darkCol = new THREE.Color("#29221d");
    const capCol = new THREE.Color(b.pick(pal.cap));
    const tmp = new THREE.Color();
    const wobblePh = b.range(0, 6.28);

    // Center vertex
    verts.push(0, -0.22, 0);
    colors.push(darkCol.r, darkCol.g, darkCol.b);
    for (let ri = 1; ri <= radialRings; ri++) {
        const rn = ri / radialRings;
        for (let ai = 0; ai < radSegs; ai++) {
            const ang = (ai / radSegs) * Math.PI * 2;
            const w = 1 + Math.sin(ang * 3 + wobblePh) * 0.09 + Math.cos(ang * 5 - wobblePh) * 0.06;
            const rad = outerR * rn * w;
            let y;
            if (rn > 0.62) {
                const t = (rn - 0.62) / 0.38;
                y = Math.sin(t * Math.PI) * 0.28 + b.range(-0.025, 0.025) * (1 - t);
                tmp.copy(rimCol).lerp(pal.capKind === "snow" ? capCol : rimCol, t * 0.52);
            } else {
                const t = rn / 0.62;
                y = -0.26 * (1 - t * t) + 0.04 + b.range(-0.02, 0.02);
                tmp.copy(darkCol).lerp(rimCol, t * t * 0.85);
            }
            verts.push(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
            colors.push(tmp.r, tmp.g, tmp.b);
        }
    }
    // Center fan
    for (let ai = 0; ai < radSegs; ai++) {
        indices.push(0, 1 + ((ai + 1) % radSegs), 1 + ai);
    }
    // Rings
    for (let ri = 1; ri < radialRings; ri++) {
        const r0 = 1 + (ri - 1) * radSegs;
        const r1 = 1 + ri * radSegs;
        for (let ai = 0; ai < radSegs; ai++) {
            const next = (ai + 1) % radSegs;
            indices.push(r0 + ai, r0 + next, r1 + next);
            indices.push(r0 + ai, r1 + next, r1 + ai);
        }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    b.add(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));

    // Optional rainwater puddle at bottom of temperate crater
    if (pal.puddle && frame === 0) {
        const pud = b.add(new THREE.CircleGeometry(outerR * 0.34, 16), b.smoothMat(pal.puddle, 0.14, 0.35));
        pud.rotation.x = -Math.PI / 2;
        pud.position.y = -0.05;
    }

    // Rubble chunks, broken bricks, twisted rebar & scorched splinters around lip
    const brickMat = b.solid(b.pick(pal.brick), 0.94);
    const rockMat = b.solid(b.pick(pal.rock), 0.93);
    const rebarMat = b.solid("#47352c", 0.72, 0.55);
    for (let i = 0; i < 12; i++) {
        const a = b.range(0, Math.PI * 2);
        const r = outerR * b.range(0.32, 0.88);
        const chunk = i % 3 === 0
            ? b.add(new THREE.BoxGeometry(b.range(0.16, 0.30), b.range(0.08, 0.16), b.range(0.12, 0.24)), brickMat)
            : b.lump(b.range(0.10, 0.22), 0.28, rockMat, 0.6, 0);
        const ry = r > outerR * 0.6 ? 0.20 : -0.02;
        chunk.position.set(Math.cos(a) * r, ry + 0.05, Math.sin(a) * r);
        chunk.rotation.set(b.range(-0.5, 0.5), b.range(0, 6.28), b.range(-0.4, 0.4));
    }
    for (let i = 0; i < 3; i++) {
        const a = b.range(0, Math.PI * 2);
        const from = b.V(Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55);
        const to = from.clone().add(b.V(Math.cos(a + 0.4) * 0.55, b.range(0.18, 0.38), Math.sin(a + 0.4) * 0.55));
        b.limb(from, to, 0.025, 0.022, rebarMat, 5);
    }
}

function buildRuin(THREE, pal, anim, frame, seed) {
    const b = createBuilder(THREE, seed);
    if (anim === "wall") buildWallRuin(THREE, b, pal, frame);
    else if (anim === "car") buildBurnt1950Car(THREE, b, pal, frame);
    else if (anim === "roof") buildCollapsedRoof(THREE, b, pal, frame);
    else buildShellCrater(THREE, b, pal, frame);
    return b.finalize();
}

/* =================== 3. TREE DAMAGE & REGROWTH (160x160, aligned with n-trees-*) =================== */

/** Shared recursive bare branch fork matching `plants.mjs`. */
function forkLimbs(b, from, dir, length, r, depth, material, spread = 0.72, tips = null, brokenProb = 0, splinterHex = null) {
    const snapped = brokenProb > 0 && depth <= 1 && b.rnd() < brokenProb;
    const actualLen = snapped ? length * b.range(0.45, 0.78) : length;
    const to = from.clone().addScaledVector(dir, actualLen);
    const end = b.bent(from, to, r, r * (snapped ? 0.85 : 0.62), material, 0.1, 3);
    if (snapped && splinterHex) {
        b.splinterTip(end, dir, r * 0.8, splinterHex, material, 3, 1.3);
        return;
    }
    if (depth === 0) {
        tips?.push(end);
        return;
    }
    const n = b.count(2, 3);
    const turn = b.range(0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2 + b.range(-0.4, 0.4);
        const next = dir.clone().add(b.V(Math.cos(a) * spread, b.range(-0.05, 0.32), Math.sin(a) * spread)).normalize();
        forkLimbs(b, end, next, length * b.range(0.62, 0.8), r * 0.6, depth - 1, material, spread, tips, brokenProb, splinterHex);
    }
}

/**
 * Generates an aligned tree skeleton shared verbatim by `shot-up`, `stripped`,
 * and `stump` for frame `index` so all three damage states occupy the exact
 * same trunk base, root flare, and silhouette coordinates!
 */
function buildAlignedTree(THREE, climate, pal, index, mode, seed) {
    const b = createBuilder(THREE, seed);
    const speciesList = climate === "temperate"
        ? ["oak", "oak", "birch", "pine", "autumn", "poplar"]
        : climate === "desert"
            ? ["palm", "acacia", "acacia", "palm", "dead", "acacia"]
            : ["fir", "fir", "bare", "birch", "fir", "bare"];
    const sp = speciesList[index % speciesList.length];

    const barkHex = sp === "birch" ? pal.birchBark : pal.bark;
    const barkMat = b.solid(barkHex, 0.94);
    const splinterHex = b.pick(pal.splinter);
    const isConifer = sp === "pine" || sp === "fir";
    const isPalm = sp === "palm";

    const height = isConifer ? b.range(4.4, 5.6) : isPalm ? b.range(3.8, 4.9) : sp === "poplar" ? b.range(4.7, 5.4) : b.range(3.6, 4.6);
    const trunkR = isConifer ? 0.21 : isPalm ? 0.19 : sp === "birch" ? 0.15 : b.range(0.25, 0.32);
    const leanX = b.range(-0.28, 0.28);
    const leanZ = b.range(-0.22, 0.22);
    const forkPt = b.V(leanX * 0.5, height * (isConifer ? 0.45 : isPalm ? 0.85 : 0.40), leanZ * 0.5);

    // Identical root flare across all 3 states!
    const rootN = 5;
    const rootOff = b.range(0, 6.28);
    for (let i = 0; i < rootN; i++) {
        const a = rootOff + (i / rootN) * Math.PI * 2 + b.range(-0.25, 0.25);
        b.limb(b.V(0, 0.26, 0), b.V(Math.cos(a) * trunkR * 2.5, 0.02, Math.sin(a) * trunkR * 2.2), trunkR * 0.45, trunkR * 0.14, barkMat, 5);
    }

    // ---- STUMP STATE ----
    if (mode === "stump") {
        const stumpH = b.range(0.58, 0.98);
        const top = b.V(leanX * 0.14, stumpH, leanZ * 0.14);
        b.bent(b.V(0, 0, 0), top, trunkR * 1.32, trunkR * 1.04, barkMat, 0.05, 2);
        b.splinterTip(top, b.V(leanX * 0.15, 1, leanZ * 0.15), trunkR * 1.02, splinterHex, barkMat, 7, 1.5);
        // Scattered bark/wood splinters from the blast
        b.scatterChips(14, 1.15, [splinterHex, barkHex], [0.10, 0.28]);
        return b.finalize();
    }

    // ---- SHOT-UP & STRIPPED share identical trunk and primary limbs ----
    const topEnd = b.bent(b.V(0, 0, 0), forkPt, trunkR * 1.32, trunkR * 0.85, barkMat, 0.08, 4);
    if (isConifer) {
        const spireTop = b.V(leanX * 0.8, height * (mode === "stripped" ? 0.72 : 0.90), leanZ * 0.8);
        b.limb(topEnd, spireTop, trunkR * 0.82, mode === "stripped" ? 0.11 : 0.06, barkMat, 7);
        if (mode === "stripped") b.splinterTip(spireTop, b.V(0, 1, 0), 0.11, splinterHex, barkMat, 4, 1.8);

        const rings = 7;
        for (let k = 0; k < rings; k++) {
            const t = k / (rings - 1);
            const y = height * (0.24 + t * 0.60);
            const r = 1.25 * (1 - t * 0.78);
            const bn = Math.max(3, Math.round(6 * (1 - t * 0.4)));
            for (let i = 0; i < bn; i++) {
                const a = (i / bn) * Math.PI * 2 + k * 0.7 + b.range(-0.2, 0.2);
                const out = b.V(Math.cos(a), 0, Math.sin(a));
                const base = b.V(leanX * t * 0.5, y, leanZ * t * 0.5);
                if (mode === "stripped") {
                    // Snapped jagged limb stubs
                    const stubLen = r * b.range(0.32, 0.68);
                    const end = base.clone().addScaledVector(out, stubLen).add(b.V(0, -stubLen * 0.22, 0));
                    b.limb(base, end, 0.075, 0.045, barkMat, 5);
                    if (b.rnd() < 0.75) b.splinterTip(end, out, 0.048, splinterHex, barkMat, 3, 1.5);
                } else {
                    // Shot-up: sparse clumps + hanging broken branches!
                    const isHanging = (i + k) % 3 === 0;
                    const reach = r * b.range(0.65, 1.0);
                    const tip = isHanging
                        ? base.clone().addScaledVector(out, reach * 0.42).add(b.V(0, -b.range(0.5, 0.85), 0))
                        : base.clone().addScaledVector(out, reach).add(b.V(0, -reach * 0.26, 0));
                    b.limb(base, tip, 0.065, 0.03, barkMat, 5);
                    if (isHanging) b.splinterTip(base.clone().addScaledVector(out, 0.15), out, 0.055, splinterHex, barkMat, 2, 1.2);
                    if (!isHanging && b.rnd() < 0.68) {
                        b.clump(tip, b.range(0.36, 0.52), { colors: pal.pine, leaves: 48, size: 0.20, flat: 0.65, snow: pal.snow * 0.6 });
                    }
                }
            }
        }
    } else if (isPalm) {
        if (mode === "stripped") {
            b.splinterTip(topEnd, b.V(leanX, 1, leanZ), trunkR * 0.9, splinterHex, barkMat, 6, 1.7);
            for (let k = 0; k < 5; k++) {
                const a = (k / 5) * Math.PI * 2 + 0.3;
                const stub = topEnd.clone().add(b.V(Math.cos(a) * 0.52, b.range(-0.4, 0.1), Math.sin(a) * 0.45));
                b.limb(topEnd, stub, 0.065, 0.035, barkMat, 5);
            }
        } else {
            // Shot-up palm with tattered/hanging fronds
            for (let k = 0; k < 9; k++) {
                const a = (k / 9) * Math.PI * 2 + b.range(-0.2, 0.2);
                const out = b.V(Math.cos(a), 0, Math.sin(a));
                const broken = k % 2 === 0;
                const l = broken ? b.range(0.65, 0.95) : b.range(1.1, 1.55);
                for (let s = 0; s < 7; s++) {
                    const t = s / 7;
                    const drop = broken ? t * t * 1.45 : t * t * 0.95;
                    const at = topEnd.clone().addScaledVector(out, l * t).add(b.V(0, (broken ? 0.08 : 0.42) * l * t - drop, 0));
                    for (const w of [-1, 1]) {
                        b.leaf(at, b.V(out.x * 0.6 - out.z * w, -0.45 - t * 0.4, out.z * 0.6 + out.x * w).normalize(), b.V(0, 1, 0), 0.38 * (1 - t * 0.4), 0.11, broken ? "#9a8250" : b.pick(pal.pine));
                    }
                }
            }
        }
    } else {
        // Broadleaf / birch / acacia / poplar / bare
        const limbN = 5 + (index % 2);
        const startA = b.range(0, Math.PI * 2);
        const leafCols = sp === "autumn" ? pal.autumnLeaf : pal.leaf;
        for (let i = 0; i < limbN; i++) {
            const a = startA + (i / limbN) * Math.PI * 2 + b.range(-0.28, 0.28);
            const out = i === 0 ? 0.22 : b.range(0.95, 1.45);
            const tgt = b.V(leanX + Math.cos(a) * out, height * (i === 0 ? 0.86 : b.range(0.62, 0.82)), leanZ + Math.sin(a) * out * 0.88);
            if (mode === "stripped") {
                const shortTgt = topEnd.clone().lerp(tgt, b.range(0.55, 0.84));
                const end = b.bent(topEnd, shortTgt, trunkR * 0.56, trunkR * 0.24, barkMat, 0.12, 3);
                b.splinterTip(end, shortTgt.clone().sub(topEnd), trunkR * 0.26, splinterHex, barkMat, 4, 1.6);
                // Side snapped sub-limb
                const mid = topEnd.clone().lerp(end, 0.55);
                const subDir = b.V(Math.cos(a + 0.8), b.range(0.2, 0.7), Math.sin(a + 0.8)).normalize();
                const subEnd = mid.clone().addScaledVector(subDir, b.range(0.45, 0.85));
                b.limb(mid, subEnd, trunkR * 0.24, trunkR * 0.11, barkMat, 5);
                b.splinterTip(subEnd, subDir, trunkR * 0.12, splinterHex, barkMat, 3, 1.4);
            } else {
                const isTorn = i % 2 === 1;
                if (isTorn) {
                    // Broken hanging branch hinged halfway out!
                    const mid = topEnd.clone().lerp(tgt, 0.52);
                    b.bent(topEnd, mid, trunkR * 0.54, trunkR * 0.30, barkMat, 0.10, 2);
                    b.splinterTip(mid, tgt.clone().sub(topEnd), trunkR * 0.24, splinterHex, barkMat, 3, 1.3);
                    const drop = mid.clone().add(b.V(Math.cos(a) * 0.38, -b.range(0.85, 1.35), Math.sin(a) * 0.35));
                    b.limb(mid, drop, trunkR * 0.24, trunkR * 0.11, barkMat, 5);
                    if (sp !== "bare" && sp !== "dead") {
                        b.clump(drop.clone().lerp(mid, 0.22), b.range(0.42, 0.58), { colors: leafCols, leaves: 62, size: 0.22, flat: 0.78, snow: pal.snow * 0.4 });
                    }
                } else {
                    const end = b.bent(topEnd, tgt, trunkR * 0.54, trunkR * 0.20, barkMat, 0.12, 3);
                    if (sp !== "bare" && sp !== "dead") {
                        b.clump(end, b.range(0.56, 0.76), { colors: leafCols, leaves: 88, size: 0.23, flat: 0.72, snow: pal.snow * 0.5 });
                    }
                }
            }
        }
    }

    // Scattered bark & wood splinters under shot-up / stripped trees
    b.scatterChips(mode === "stripped" ? 12 : 8, 1.25, [splinterHex, barkHex], [0.09, 0.24]);
    return b.finalize();
}

function buildBurntTree(THREE, pal, frame, seed) {
    const b = createBuilder(THREE, seed);
    const charMat = b.solid(b.pick(pal.burntBark), 0.98);
    const ashMat = b.solid(b.pick(pal.ash), 0.99);
    const emberMat = b.solid("#7c3a1e", 0.85);
    const h = b.range(3.5, 4.8);
    const baseR = b.range(0.24, 0.34);

    // Flared charred root buttresses
    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + b.range(-0.3, 0.3);
        b.limb(b.V(0, 0.28, 0), b.V(Math.cos(a) * baseR * 2.5, 0.02, Math.sin(a) * baseR * 2.2), baseR * 0.48, baseR * 0.12, charMat, 5);
    }
    if (frame % 2 === 1) {
        // Burnt conifer snag with scorched stubs
        const top = b.V(b.range(-0.3, 0.3), h, b.range(-0.25, 0.25));
        const end = b.bent(b.V(0, 0, 0), top, baseR, 0.08, charMat, 0.09, 5);
        b.splinterTip(end, b.V(0, 1, 0), 0.08, pal.ash[0], charMat, 3, 1.4);
        for (let k = 0; k < 7; k++) {
            const t = 0.22 + (k / 6) * 0.65;
            const at = b.V(0, 0, 0).lerp(top, t);
            const stubs = b.count(2, 4);
            for (let i = 0; i < stubs; i++) {
                const a = b.range(0, 6.28);
                const l = b.range(0.45, 1.15) * (1.15 - t * 0.7);
                b.bent(at, at.clone().add(b.V(Math.cos(a) * l, -l * 0.25, Math.sin(a) * l)), 0.07, 0.02, k % 2 === 0 ? charMat : ashMat, 0.12, 2);
            }
        }
    } else {
        forkLimbs(b, b.V(0, 0, 0), b.V(b.range(-0.15, 0.15), 1, b.range(-0.15, 0.15)).normalize(), h * 0.36, baseR, 3, charMat, 0.72, null, 0.45, pal.ash[1]);
    }
    // Faint warm ember cleft at trunk crack
    const crack = b.add(new THREE.BoxGeometry(0.08, 0.48, 0.12), emberMat);
    crack.position.set(-0.08, 0.65, 0.14);
    // Soot / ash ring on ground
    const ashPatch = b.lump(0.88, 0.18, ashMat, 0.08, 1);
    ashPatch.position.set(0, 0.015, 0);
    b.scatterChips(10, 1.25, [...pal.burntBark, ...pal.ash], [0.08, 0.22]);
    return b.finalize();
}

function buildFelledTree(THREE, climate, pal, frame, seed) {
    const b = createBuilder(THREE, seed);
    const isBirch = frame === 2 && climate !== "desert";
    const barkHex = isBirch ? pal.birchBark : pal.bark;
    const barkMat = b.solid(barkHex, 0.93);
    const cutMat = b.solid(b.pick(pal.splinter), 0.85);
    const r = b.range(0.22, 0.30);

    // Remaining cut/broken stump at anchor (0, 0, 0)
    const stumpTop = b.V(0, b.range(0.32, 0.50), 0);
    b.limb(b.V(0, 0, 0), stumpTop, r * 1.26, r, barkMat, 7);
    b.splinterTip(stumpTop, b.V(0, 1, 0), r * 0.92, b.pick(pal.splinter), barkMat, 4, 1.1);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + b.range(-0.3, 0.3);
        b.limb(b.V(0, 0.14, 0), b.V(Math.cos(a) * r * 2.2, 0.01, Math.sin(a) * r * 2.0), 0.09, 0.03, barkMat, 5);
    }

    // Felled trunk lying across ground toward open corner of 160x160 frame
    const dirAngles = [0.35, -0.42, 0.82, -0.15];
    const ang = dirAngles[frame % 4];
    const len = b.range(2.65, 3.35);
    const start = b.V(Math.cos(ang) * 0.42, r * 0.95, Math.sin(ang) * 0.35);
    const end = start.clone().add(b.V(Math.cos(ang) * len, -r * 0.15, Math.sin(ang) * len * 0.72));
    b.bent(start, end, r * 0.96, r * 0.38, barkMat, 0.06, 5);
    // Pale exposed cut face facing stump
    const face = b.limb(start, start.clone().add(b.V(-Math.cos(ang) * 0.08, 0, -Math.sin(ang) * 0.06)), r * 0.86, r * 0.86, cutMat, 7);
    void face;

    // Broken side limbs + thinned resting crown foliage near top end
    const leafCols = frame === 1 ? pal.pine : pal.leaf;
    for (let i = 0; i < 5; i++) {
        const t = 0.42 + (i / 4) * 0.56;
        const p = start.clone().lerp(end, t);
        const sideA = ang + (i % 2 === 0 ? 1.15 : -1.15) + b.range(-0.3, 0.3);
        const tip = p.clone().add(b.V(Math.cos(sideA) * b.range(0.6, 1.05), b.range(0.28, 0.72), Math.sin(sideA) * b.range(0.45, 0.85)));
        b.limb(p, tip, r * 0.32, 0.04, barkMat, 5);
        if (i >= 1) {
            b.clump(tip, b.range(0.48, 0.72), { colors: leafCols, leaves: 75, size: 0.21, flat: 0.62, snow: pal.snow * 0.5 });
        }
    }
    b.scatterChips(10, 0.95, [b.pick(pal.splinter), barkHex], [0.07, 0.18]);
    return b.finalize();
}

function buildRegrowth(THREE, climate, pal, anim, frame, seed) {
    const b = createBuilder(THREE, seed);
    if (anim === "shoots") {
        // Stump with fresh green shoots sprouting around rim
        const barkMat = b.solid(pal.bark, 0.93);
        const cutMat = b.solid(b.pick(pal.splinter), 0.88);
        const r = b.range(0.32, 0.42);
        const h = b.range(0.42, 0.62);
        b.limb(b.V(0, 0, 0), b.V(0, h, 0), r * 1.28, r, barkMat, 8);
        b.limb(b.V(0, h, 0), b.V(0, h + 0.04, 0), r * 0.88, r * 0.86, cutMat, 8);
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + b.range(-0.3, 0.3);
            b.limb(b.V(0, 0.15, 0), b.V(Math.cos(a) * r * 2.2, 0.01, Math.sin(a) * r * 2.0), 0.11, 0.03, barkMat, 5);
        }
        const shootN = 4 + frame;
        const shootMat = b.solid("#5a6c3b", 0.86);
        for (let i = 0; i < shootN; i++) {
            const a = (i / shootN) * Math.PI * 2 + b.range(-0.25, 0.25);
            const from = b.V(Math.cos(a) * r * 0.72, h * b.range(0.55, 0.95), Math.sin(a) * r * 0.72);
            const tip = from.clone().add(b.V(Math.cos(a) * b.range(0.32, 0.68), b.range(0.68, 1.32), Math.sin(a) * b.range(0.28, 0.58)));
            b.bent(from, tip, 0.045, 0.018, shootMat, 0.18, 3);
            b.clump(tip, b.range(0.28, 0.42), { colors: pal.freshLeaf, leaves: 46, size: 0.17, flat: 0.85, snow: pal.snow * 0.2 });
        }
    } else if (anim === "sprout") {
        // Burnt blackened trunk sprouting bright fresh leaves
        const charMat = b.solid(b.pick(pal.burntBark), 0.97);
        const h = b.range(2.2, 3.1);
        const top = b.V(b.range(-0.25, 0.25), h, b.range(-0.18, 0.18));
        const end = b.bent(b.V(0, 0, 0), top, 0.26, 0.12, charMat, 0.12, 4);
        b.splinterTip(end, b.V(0, 1, 0), 0.12, pal.ash[0], charMat, 3, 1.2);
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + b.range(-0.3, 0.3);
            b.limb(b.V(0, 0.22, 0), b.V(Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.54), 0.09, 0.03, charMat, 5);
        }
        const tufts = 3 + frame;
        for (let i = 0; i < tufts; i++) {
            const t = 0.28 + (i / tufts) * 0.60;
            const at = b.V(0, 0, 0).lerp(top, t);
            const a = i * 2.1 + b.range(-0.3, 0.3);
            const tip = at.clone().add(b.V(Math.cos(a) * b.range(0.45, 0.82), b.range(0.22, 0.58), Math.sin(a) * b.range(0.38, 0.68)));
            b.bent(at, tip, 0.04, 0.018, b.solid("#586839", 0.88), 0.14, 2);
            b.clump(tip, b.range(0.32, 0.48), { colors: pal.freshLeaf, leaves: 58, size: 0.18, flat: 0.82 });
        }
    } else {
        // Young slender sapling tree matching each climate (~55% of adult height)
        const barkHex = (frame === 1 && climate !== "desert") ? pal.birchBark : pal.bark;
        const barkMat = b.solid(barkHex, 0.90);
        if (climate === "winter" && frame === 0) {
            const h = b.range(2.6, 3.2);
            b.limb(b.V(0, 0, 0), b.V(0, h, 0), 0.12, 0.03, barkMat, 6);
            for (let k = 0; k < 5; k++) {
                const t = k / 4;
                const y = h * (0.28 + t * 0.64);
                const r = 0.88 * (1 - t * 0.72);
                for (let i = 0; i < 6; i++) {
                    const a = (i / 6) * Math.PI * 2 + k * 0.55;
                    const tip = b.V(Math.cos(a) * r, y - 0.12, Math.sin(a) * r);
                    b.clump(tip, 0.28 + (1 - t) * 0.12, { colors: pal.freshLeaf, leaves: 42, size: 0.16, flat: 0.55, snow: 0.35 });
                }
            }
        } else {
            const h = b.range(2.3, 2.95);
            const fork = b.V(b.range(-0.18, 0.18), h * 0.44, b.range(-0.12, 0.12));
            b.bent(b.V(0, 0, 0), fork, 0.14, 0.08, barkMat, 0.10, 4);
            const clumpN = 3 + frame % 2;
            for (let i = 0; i < clumpN; i++) {
                const a = (i / clumpN) * Math.PI * 2 + b.range(-0.3, 0.3);
                const out = i === 0 ? 0.12 : b.range(0.45, 0.72);
                const tip = b.V(fork.x + Math.cos(a) * out, h * (i === 0 ? 0.92 : b.range(0.68, 0.84)), fork.z + Math.sin(a) * out * 0.85);
                b.bent(fork, tip, 0.055, 0.022, barkMat, 0.12, 2);
                b.clump(tip, b.range(0.46, 0.64), { colors: pal.freshLeaf, leaves: 88, size: 0.19, flat: 0.85, snow: pal.snow * 0.25 });
            }
        }
    }
    return b.finalize();
}

/* =================== 4. LOOSE BRANCHES & FLYING DEBRIS (48x48) =================== */

function buildDebris(THREE, pal, anim, frame, seed) {
    const b = createBuilder(THREE, seed);
    const barkMat = b.solid(pal.bark, 0.92);
    const splinterMat = b.solid(b.pick(pal.splinter), 0.84);

    if (anim === "branch") {
        // 6 distinct loose torn-off branches lying flat on ground
        const a = (frame / 6) * Math.PI + b.range(-0.25, 0.25);
        const half = b.range(0.42, 0.56);
        const from = b.V(-Math.cos(a) * half, 0.06, -Math.sin(a) * half * 0.8);
        const to = b.V(Math.cos(a) * half, 0.05, Math.sin(a) * half * 0.8);
        b.bent(from, to, 0.065, 0.026, barkMat, 0.16, 4);
        b.splinterTip(from, from.clone().sub(to), 0.065, b.pick(pal.splinter), barkMat, 3, 1.3);
        const forks = 1 + (frame % 3);
        for (let i = 0; i < forks; i++) {
            const p = from.clone().lerp(to, 0.35 + i * 0.22);
            const sa = a + (i % 2 === 0 ? 0.95 : -0.95);
            const tip = p.clone().add(b.V(Math.cos(sa) * 0.32, 0.07, Math.sin(sa) * 0.28));
            b.limb(p, tip, 0.032, 0.014, barkMat, 5);
            // Sparse remaining leaves/needles
            for (let k = 0; k < 5; k++) {
                b.leaf(tip.clone().add(b.V(b.range(-0.08, 0.08), 0.03, b.range(-0.08, 0.08))), b.V(Math.cos(sa + b.range(-1, 1)), 0.15, Math.sin(sa + b.range(-1, 1))).normalize(), b.V(0, 1, 0), 0.18, 0.10, b.pick(pal.leaf));
            }
        }
    } else if (anim === "leaf") {
        // Small flying leaves / sprigs for burst particles
        const n = 2 + (frame % 3);
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + frame * 0.8;
            const r = i === 0 ? 0 : b.range(0.18, 0.30);
            b.leaf(b.V(Math.cos(a) * r, b.range(0.02, 0.12), Math.sin(a) * r), b.V(Math.cos(a + 1.1), b.range(-0.2, 0.4), Math.sin(a + 1.1)).normalize(), b.V(b.range(-0.3, 0.3), 0.9, b.range(-0.3, 0.3)).normalize(), b.range(0.24, 0.36), b.range(0.14, 0.22), b.pick(pal.leaf));
        }
    } else if (anim === "twig") {
        const a = frame * 0.75 + 0.3;
        const from = b.V(-Math.cos(a) * 0.34, 0.06, -Math.sin(a) * 0.28);
        const to = b.V(Math.cos(a) * 0.34, 0.10, Math.sin(a) * 0.28);
        b.bent(from, to, 0.032, 0.018, barkMat, 0.15, 3);
        b.limb(from.clone().lerp(to, 0.52), to.clone().add(b.V(0.12, 0.12, -0.14)), 0.022, 0.012, barkMat, 5);
    } else {
        // Pale flying wood splinters & bark chips
        const n = 2 + (frame % 2);
        for (let i = 0; i < n; i++) {
            const a = frame * 0.9 + i * 2.1;
            const sp = b.add(new THREE.ConeGeometry(b.range(0.04, 0.07), b.range(0.32, 0.48), 4), i % 2 === 0 ? splinterMat : barkMat);
            sp.position.set(b.range(-0.14, 0.14), 0.08 + i * 0.05, b.range(-0.12, 0.12));
            sp.rotation.set(Math.PI / 2 + b.range(-0.35, 0.35), b.range(-0.3, 0.3), a);
        }
    }
    return b.finalize();
}

export function buildRA02Model(THREE, spriteId, animName, frameIndex, seed) {
    const entry = RA02_CATALOG[spriteId];
    if (!entry) throw new Error(`Unknown RA02 sprite id: ${spriteId}`);
    const pal = PAL[entry.climate];
    switch (entry.category) {
        case "rocks": return buildRock(THREE, pal, animName, frameIndex, seed);
        case "ruins": return buildRuin(THREE, pal, animName, frameIndex, seed);
        case "tree-damage":
            if (animName === "burnt") return buildBurntTree(THREE, pal, frameIndex, seed);
            if (animName === "felled") return buildFelledTree(THREE, entry.climate, pal, frameIndex, seed);
            if (animName === "shot-up" || animName === "stripped" || animName === "stump") {
                return buildAlignedTree(THREE, entry.climate, pal, frameIndex, animName, seed);
            }
            return buildRegrowth(THREE, entry.climate, pal, animName, frameIndex, seed);
        case "tree-debris": return buildDebris(THREE, pal, animName, frameIndex, seed);
        default: throw new Error(`Unknown category: ${entry.category}`);
    }
}
