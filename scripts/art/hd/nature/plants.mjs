/**
 * Trees, bushes and small ground details as seeded 3D models.
 *
 * Every plant is grown from a seed, so a climate can have as many different
 * ones as it needs: raise a count in `CATALOG` and render again. One unit of
 * the model is 16 px in the game; a tile is 3 units.
 */

/** What is rendered: sprite id -> animation -> [kind, how many, first seed]. */
export const CATALOG = {
    "n-trees-temperate": {
        oak: ["oak", 7, 110], autumn: ["autumn", 3, 200], birch: ["birch", 5, 300],
        pine: ["pine", 6, 400], poplar: ["poplar", 3, 500], bush: ["bush", 6, 600]
    },
    "n-trees-desert": {
        palm: ["palm", 7, 100], acacia: ["acacia", 7, 200], thorn: ["thornbush", 6, 300],
        dead: ["desertDead", 4, 400], scrub: ["scrub", 6, 500]
    },
    "n-trees-winter": {
        fir: ["snowFir", 10, 100], bare: ["bareTree", 7, 200], birch: ["bareBirch", 5, 300], shrub: ["snowShrub", 6, 400]
    },
    "n-trees-wetland": {
        mangrove: ["mangrove", 8, 100], palm: ["junglePalm", 8, 200], giant: ["giantTree", 8, 300], dead: ["deadTrunk", 8, 400]
    },
    "n-ground-temperate": {
        tuft: ["tuft", 10, 100], tallgrass: ["tallGrass", 6, 200], daisies: ["daisies", 5, 300], buttercups: ["buttercups", 5, 400],
        poppies: ["poppies", 4, 500], pebbles: ["pebbles", 8, 600], stones: ["stones", 6, 700], twigs: ["twigs", 5, 800],
        log: ["log", 3, 900], stump: ["stump", 3, 1000], mushrooms: ["mushrooms", 3, 1100], leaves: ["leafLitter", 5, 1200]
    },
    "n-ground-desert": {
        tuft: ["dryTuft", 10, 100], tallgrass: ["dryTallGrass", 6, 200], pebbles: ["desertPebbles", 8, 300], stones: ["desertStones", 8, 400],
        twigs: ["dryTwigs", 5, 500], succulent: ["succulent", 5, 600], blooms: ["desertBlooms", 4, 700]
    },
    "n-ground-winter": {
        tuft: ["frostTuft", 10, 100], drift: ["snowDrift", 8, 200], pebbles: ["frostPebbles", 8, 300], stones: ["frostStones", 6, 400],
        twigs: ["frostTwigs", 5, 500], log: ["snowLog", 3, 600], stump: ["snowStump", 3, 700], heather: ["heather", 4, 800]
    },
    "n-ground-wetland": {
        reeds: ["wetlandReeds", 8, 100], moss: ["mossPatch", 8, 200], roots: ["surfaceRoots", 8, 300],
        ferns: ["jungleFerns", 8, 400], vines: ["hangingVines", 8, 500], lilypads: ["lilyPads", 8, 600],
        deadlog: ["wetDeadLog", 6, 700], walkway: ["woodWalkway", 6, 800], ford: ["fordStones", 6, 900]
    }
};

/** Picture size and the point that stands on the ground, per kind of sprite. */
export const SPRITE_SHAPE = {
    trees: { size: [160, 160], anchor: [0.38, 0.58] },
    ground: { size: [64, 64], anchor: [0.45, 0.56] }
};
export const shapeOf = (id) => SPRITE_SHAPE[id.split("-")[1]];

const UP = [0, 1, 0];

export function buildPlant(THREE, kind, seed) {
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
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const root = new THREE.Group();

    // ---- one mesh for all the loose leaves, blades and petals ----
    const pos = [];
    const nor = [];
    const col = [];
    const tint = new THREE.Color();
    /** Triangle with one normal for all corners, so a leaf is lit by the round shape it belongs to. */
    const tri = (a, b, c, n, hex, tone = 1) => {
        tint.set(hex).multiplyScalar(tone);
        for (const p of [a, b, c]) {
            pos.push(p.x, p.y, p.z);
            nor.push(n.x, n.y, n.z);
            col.push(tint.r, tint.g, tint.b);
        }
    };
    /** A leaf: a kite of `len` by `wide` at `at`, along `dir`, facing about `n`. */
    const leaf = (at, dir, n, len, wide, hex, tone) => {
        const side = V().crossVectors(dir, n).normalize().multiplyScalar(wide / 2);
        const tip = at.clone().addScaledVector(dir, len);
        const mid = at.clone().addScaledVector(dir, len * 0.45);
        tri(at, mid.clone().add(side), tip, n, hex, tone);
        tri(at, tip, mid.clone().sub(side), n, hex, tone);
    };
    const onSphere = () => {
        const y = range(-1, 1);
        const a = range(0, Math.PI * 2);
        const r = Math.sqrt(1 - y * y);
        return V(Math.cos(a) * r, y, Math.sin(a) * r);
    };
    const solid = (hex, rough = 0.95) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0, flatShading: true });
    const add = (geometry, material) => {
        const mesh = new THREE.Mesh(geometry, material);
        root.add(mesh);
        return mesh;
    };

    /** A tapered branch between two points. */
    const limb = (a, b, ra, rb, material) => {
        const d = b.clone().sub(a);
        const mesh = add(new THREE.CylinderGeometry(rb, ra, d.length(), 7), material);
        mesh.position.copy(a).addScaledVector(d, 0.5);
        mesh.quaternion.setFromUnitVectors(V(...UP), d.normalize());
        return mesh;
    };
    /** A branch that bends: returns where it ends. */
    const bent = (a, b, ra, rb, material, bend = 0.2, parts = 4) => {
        const off = V(range(-1, 1), range(-0.3, 0.3), range(-1, 1)).multiplyScalar(bend * a.distanceTo(b));
        let from = a;
        for (let i = 1; i <= parts; i++) {
            const t = i / parts;
            const to = a.clone().lerp(b, t).addScaledVector(off, Math.sin(Math.PI * t));
            limb(from, to, ra + (rb - ra) * ((i - 1) / parts), ra + (rb - ra) * t, material);
            from = to;
        }
        return from;
    };
    /** A lump of rock or bark: a ball whose corners are pushed about. */
    const lump = (r, rough, material, squash = 0.65, detail = 1) => {
        const g = new THREE.IcosahedronGeometry(r, detail);
        const p = g.attributes.position;
        const seen = new Map();
        for (let i = 0; i < p.count; i++) {
            const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
            if (!seen.has(key)) seen.set(key, 1 + range(-rough, rough));
            const k = seen.get(key);
            p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k);
        }
        g.computeVertexNormals();
        return add(g, material);
    };

    /**
     * A clump of leaves: a dark core, so that no sky shows through, and leaves
     * on it. `snow` whitens what faces up.
     */
    const clump = (at, r, { colors, leaves = 150, size = 0.3, flat = 1, core = colors[0], snow = 0, wild = 0.55 }) => {
        const inner = lump(1, 0.12, solid(new THREE.Color(core).multiplyScalar(0.7)), 1, 2);
        inner.scale.set(r * 0.84, r * 0.84 * flat, r * 0.84);
        inner.position.copy(at);
        for (let i = 0; i < leaves; i++) {
            const n = onSphere();
            if (n.y < -0.55) n.y *= -1;
            const reach = r * range(0.82, 1.08);
            const p = at.clone().add(V(n.x * reach, n.y * reach * flat, n.z * reach));
            const dir = V(n.x + range(-1, 1), n.y * 0.4 + range(-0.8, 0.5), n.z + range(-1, 1)).normalize();
            const face = n.clone().addScaledVector(onSphere(), wild * 0.6).normalize();
            const white = snow > 0 && n.y > range(0.75 - snow, 0.95 - snow * 0.6);
            leaf(p, dir, face, size * range(0.7, 1.3), size * range(0.5, 0.8), white ? "#dfe8ee" : pick(colors), range(0.8, 1.18) * (0.78 + 0.26 * n.y));
        }
    };

    /** Crown of clumps on real branches. */
    const broadleaf = ({ height, spread, clumps, radius, bark, trunk = 0.24, flat = 0.82, ...look }) => {
        const wood = solid(bark);
        const lean = V(range(-0.35, 0.35), 0, range(-0.3, 0.3));
        const fork = V(lean.x * 0.5, height * range(0.36, 0.46), lean.z * 0.5);
        bent(V(0, 0, 0), fork, trunk * 1.35, trunk * 0.9, wood, 0.08);
        const start = range(0, Math.PI * 2);
        for (let i = 0; i < clumps; i++) {
            const a = start + (i / clumps) * Math.PI * 2 + range(-0.35, 0.35);
            const out = i === 0 ? 0.15 * spread : spread * range(0.55, 1);
            const r = radius * range(0.72, 1.12) * (i === 0 ? 1.15 : 1);
            const at = V(lean.x + Math.cos(a) * out, height * (i === 0 ? range(0.86, 0.95) : range(0.58, 0.84)), lean.z + Math.sin(a) * out);
            bent(fork, at, trunk * 0.6, trunk * 0.2, wood, 0.12, 3);
            clump(at, r, { flat, ...look });
        }
    };

    /** Bare branches that fork again and again. */
    const fork = (from, dir, length, r, depth, material, spread = 0.75, tips = null) => {
        const to = from.clone().addScaledVector(dir, length);
        const end = bent(from, to, r, r * 0.62, material, 0.1, 3);
        if (depth === 0) {
            tips?.push(end);
            return;
        }
        const n = count(2, 3);
        const turn = range(0, Math.PI * 2);
        for (let i = 0; i < n; i++) {
            const a = turn + (i / n) * Math.PI * 2 + range(-0.4, 0.4);
            const next = dir.clone().add(V(Math.cos(a) * spread, range(-0.05, 0.35), Math.sin(a) * spread)).normalize();
            fork(end, next, length * range(0.62, 0.82), r * 0.6, depth - 1, material, spread, tips);
        }
    };

    /** Rings of hanging needle branches around a trunk. */
    const conifer = ({ height, base, rings, colors, bark, snow = 0, droop = 0.45 }) => {
        limb(V(0, 0, 0), V(0, height * 0.94, 0), 0.2, 0.05, solid(bark));
        const core = add(new THREE.ConeGeometry(base * 0.62, height * 0.74, 9), solid(new THREE.Color(colors[0]).multiplyScalar(0.6)));
        core.position.y = height * 0.5;
        for (let k = 0; k < rings; k++) {
            const t = k / (rings - 1);
            const y = height * (0.2 + 0.76 * t);
            const r = base * (1 - t * 0.93) * range(0.88, 1.1);
            const n = Math.max(5, Math.round(17 * (1 - t * 0.65)));
            const turn = range(0, Math.PI);
            for (let i = 0; i < n; i++) {
                const a = turn + (i / n) * Math.PI * 2 + range(-0.13, 0.13);
                const out = V(Math.cos(a), 0, Math.sin(a));
                const reach = r * range(0.75, 1.12);
                for (let s = 0; s < 5; s++) {
                    const f = 0.25 + s * 0.18;
                    const at = V(out.x * reach * f, y - reach * f * f * droop, out.z * reach * f);
                    for (const w of [-1, 0, 1]) {
                        const dir = V(out.x - out.z * w * 0.75, -droop * f, out.z + out.x * w * 0.75).normalize();
                        const nrm = V(out.x * 0.75, 0.8, out.z * 0.75).normalize();
                        const white = snow > 0 && rnd() < snow * (0.45 + 0.5 * f);
                        leaf(at, dir, nrm, r * 0.3 + 0.12, 0.17 + r * 0.08, white ? pick(["#e3ebf0", "#cfdbe3"]) : pick(colors), range(0.75, 1.15) * (0.72 + 0.4 * f));
                    }
                }
            }
        }
    };

    /** Grass: thin blades from one spot. */
    const blades = (at, n, height, colors, { spread = 0.18, bend = 0.45, wide = 0.07, head = null } = {}) => {
        const wind = V(0.35, 0, 0.12);
        for (let i = 0; i < n; i++) {
            const a = range(0, Math.PI * 2);
            const from = at.clone().add(V(Math.cos(a) * spread * rnd(), 0, Math.sin(a) * spread * rnd()));
            const dir = V(Math.cos(a) * bend * rnd(), 1, Math.sin(a) * bend * rnd()).addScaledVector(wind, rnd()).normalize();
            const h = height * range(0.6, 1.1);
            const n0 = V(Math.cos(a) * 0.4 - 0.3, 0.8, Math.sin(a) * 0.4 + 0.2).normalize();
            leaf(from, dir, n0.clone().cross(dir).normalize().lerp(n0, 0.4).normalize(), h, wide, pick(colors), range(0.8, 1.2));
            if (head && rnd() < 0.55) leaf(from.clone().addScaledVector(dir, h * 0.8), dir, n0, h * 0.35, wide * 1.7, head, range(0.9, 1.15));
        }
    };
    /** A few things strewn about one spot, close together or loose. */
    const strew = (n, radius, put) => {
        for (let i = 0; i < n; i++) {
            const a = range(0, Math.PI * 2);
            const r = radius * Math.sqrt(rnd());
            put(V(Math.cos(a) * r, 0, Math.sin(a) * r * 0.9), i);
        }
    };
    const flowers = (petals, heart, green) => {
        strew(count(5, 11), 1, (at) => {
            blades(at, 3, 0.3, green, { spread: 0.12 });
            const top = at.clone().setY(range(0.25, 0.4));
            const petal = pick(petals);
            for (let k = 0; k < 5; k++) {
                const a = (k / 5) * Math.PI * 2;
                leaf(top, V(Math.cos(a), 0.15, Math.sin(a)).normalize(), V(-0.2, 1, 0).normalize(), 0.11, 0.1, petal);
            }
            leaf(top.clone().add(V(-0.04, 0.03, 0)), V(1, 0, 0), V(0, 1, 0), 0.08, 0.08, heart);
        });
    };
    const rocks = (n, radius, sizes, colors, { cap = null } = {}) => {
        strew(n, radius, (at) => {
            const r = range(...sizes);
            const stone = lump(r, 0.24, solid(pick(colors)), range(0.5, 0.75), r > 0.3 ? 1 : 0);
            stone.position.copy(at).setY(r * 0.18);
            stone.rotation.y = range(0, 6);
            if (cap && r > 0.12) {
                const snow = lump(r * 0.8, 0.14, solid(cap), 0.3, 1);
                snow.position.copy(at).setY(r * 0.52);
            }
        });
    };
    const sticks = (n, colors, thick = 0.035) => {
        strew(n, 0.7, (at) => {
            const a = range(0, Math.PI);
            const l = range(0.35, 0.95);
            const wood = solid(pick(colors));
            const from = at.clone().setY(0.05);
            const to = from.clone().add(V(Math.cos(a) * l, 0.03, Math.sin(a) * l));
            bent(from, to, thick, thick * 0.5, wood, 0.12, 3);
            if (rnd() < 0.7) limb(from.clone().lerp(to, 0.55), to.clone().add(V(range(-0.3, 0.3), 0.08, range(-0.3, 0.3))), thick * 0.6, thick * 0.3, wood);
        });
    };
    const fallenLog = (bark, cut, moss) => {
        const a = range(-0.6, 0.6) + (rnd() < 0.5 ? 0 : 1.2);
        const l = range(0.8, 1.15);
        const r = range(0.17, 0.24);
        const d = V(Math.cos(a) * l, 0, Math.sin(a) * l);
        limb(d.clone().negate().setY(r), d.clone().setY(r), r, r * 0.8, solid(bark));
        limb(d.clone().setY(r), d.clone().multiplyScalar(1.02).setY(r), r * 0.72, r * 0.72, solid(cut));
        limb(d.clone().multiplyScalar(range(-0.3, 0.4)).setY(r), V(range(-0.5, 0.5), 0.6, range(-0.4, 0.4)), 0.06, 0.03, solid(bark));
        for (let i = 0; i < 46; i++) {
            const p = d.clone().multiplyScalar(range(-0.95, 0.7)).setY(r * 1.93).add(V(range(-0.1, 0.1), 0, range(-0.1, 0.1)));
            leaf(p, V(range(-1, 1), 0, range(-1, 1)).normalize(), V(0, 1, 0), 0.16, 0.12, pick(moss), range(0.8, 1.15));
        }
    };
    const treeStump = (bark, cut, top) => {
        const r = range(0.28, 0.4);
        const h = range(0.3, 0.5);
        limb(V(0, 0, 0), V(0, h, 0), r * 1.25, r, solid(bark));
        limb(V(0, h, 0), V(0, h + 0.03, 0), r * 0.88, r * 0.86, solid(top ?? cut));
        if (!top) limb(V(0, h + 0.03, 0), V(0, h + 0.04, 0), r * 0.42, r * 0.4, solid(new THREE.Color(cut).multiplyScalar(0.75)));
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + range(-0.4, 0.4);
            limb(V(0, 0.12, 0), V(Math.cos(a) * r * 2, 0.01, Math.sin(a) * r * 2), 0.11, 0.03, solid(bark));
        }
    };

    const GREEN = ["#4d6a33", "#5a7a3a", "#668743", "#456030"];
    const GRASS = ["#75884d", "#839557", "#687c45", "#8f9c60"];
    const STRAW = ["#b8a26b", "#a8925c", "#c6b27c", "#948050"];
    const FROST = ["#a9b1a4", "#c3cbc8", "#8f978a", "#d5dde0"];
    const GREY = ["#7c7b73", "#8d8b82", "#6b6a64", "#99968a"];

    const KINDS = {
        oak: () => broadleaf({
            height: range(3.9, 5.2), spread: range(1.05, 1.5), clumps: count(5, 8), radius: range(0.95, 1.2), bark: "#5b4836", trunk: range(0.24, 0.33),
            colors: pick([GREEN, ["#53672f", "#627838", "#6f8442", "#495c2a"], ["#3f6038", "#4c7043", "#58804c", "#375432"]]), leaves: 230, size: 0.27
        }),
        autumn: () => broadleaf({
            height: range(3.8, 4.8), spread: range(0.9, 1.25), clumps: count(5, 7), radius: range(0.85, 1.05), bark: "#544335", trunk: 0.24,
            colors: pick([["#8c6a2e", "#a07a35", "#7d6a34", "#b08a42"], ["#8b4f2c", "#9e6034", "#77492a", "#a9713d"]]), leaves: 220, size: 0.26
        }),
        birch: () => {
            const n = count(1, 3);
            for (let i = 0; i < n; i++) {
                const h = range(3.9, 5.1) * (i ? 0.85 : 1);
                const foot = V(i * 0.35 - (n - 1) * 0.17, 0, range(-0.2, 0.2));
                const top = foot.clone().add(V((i - (n - 1) / 2) * range(0.8, 1.1) + range(-0.2, 0.2), h, range(-0.3, 0.3)));
                bent(foot, top, 0.13, 0.05, solid("#cfcabb"), 0.05, 6);
                for (let k = 0; k < 6; k++) limb(foot.clone().lerp(top, 0.06 + k * 0.07), foot.clone().lerp(top, 0.075 + k * 0.07), 0.137, 0.135, solid("#3a3833"));
                for (let k = 0; k < 4; k++) {
                    const at = foot.clone().lerp(top, 0.52 + k * 0.15).add(V(range(-0.4, 0.4), 0, range(-0.4, 0.4)));
                    clump(at, range(0.55, 0.78) * (1.12 - k * 0.12), { colors: ["#7b8c42", "#8b9c4f", "#6c7d3a", "#99a65c"], leaves: 130, size: 0.2, wild: 0.9 });
                }
            }
        },
        pine: () => conifer({ height: range(4.6, 6.4), base: range(1.15, 1.55), rings: count(8, 11), colors: pick([["#34502f", "#3f5e38", "#2d4529", "#4a6a40"], ["#36513f", "#42604a", "#2c4434", "#4d6c54"]]), bark: "#58412f" }),
        poplar: () => {
            const h = range(5, 6);
            limb(V(0, 0, 0), V(0, h * 0.8, 0), 0.2, 0.06, solid("#6a5a45"));
            for (let k = 0; k < 7; k++) clump(V(range(-0.12, 0.12), h * (0.22 + k * 0.115), range(-0.12, 0.12)), 0.66 - Math.abs(k - 2.4) * 0.075, { colors: ["#55702f", "#64803a", "#718c45"], leaves: 120, size: 0.22, flat: 1.25 });
        },
        bush: () => {
            const colors = pick([GREEN, ["#5c6b35", "#6b7a40", "#78874b"], ["#486036", "#557042", "#637f4d"]]);
            const n = count(3, 6);
            strew(n, range(0.6, 1), (at) => clump(at.setY(range(0.3, 0.5)), range(0.45, 0.72), { colors, leaves: 110, size: 0.2 }));
            if (rnd() < 0.5) strew(9, 0.95, (at) => leaf(at.setY(range(0.7, 1)), V(1, 0, 0), V(0, 1, 0), 0.11, 0.11, pick(["#b9576a", "#d8cdb8", "#8c3a3a"])));
        },

        palm: () => {
            const trunks = pick([1, 1, 2, 2, 3]);
            for (let i = 0; i < trunks; i++) {
                const h = range(3.6, 5.4) * (i ? 0.8 : 1);
                const a = range(0, 6.28);
                const top = V(Math.cos(a) * range(0.3, 1), h, Math.sin(a) * range(0.2, 0.7));
                const crown = bent(V(i * 0.3, 0, i * 0.12), top, 0.2, 0.12, solid(pick(["#7d6446", "#8a7050"])), 0.1, 9);
                const fronds = count(11, 15);
                const colors = pick([["#66783a", "#748645", "#586a32"], ["#6f7c45", "#7e8a50", "#5f6c3a"]]);
                for (let k = 0; k < fronds; k++) {
                    const b = (k / fronds) * Math.PI * 2 + range(-0.2, 0.2);
                    const out = V(Math.cos(b), 0, Math.sin(b));
                    const l = range(1.3, 1.8);
                    const lift = range(0.15, 0.75);
                    const dry = rnd() < 0.12;
                    for (let s = 0; s < 11; s++) {
                        const t = s / 11;
                        const at = crown.clone().addScaledVector(out, l * t).add(V(0, lift * l * t - l * t * t * 1.05, 0));
                        for (const w of [-1, 1]) {
                            const dir = V(out.x * 0.75 - out.z * w, -0.35 - t * 0.5, out.z * 0.75 + out.x * w).normalize();
                            leaf(at, dir, V(out.x * 0.3 - out.z * w * 0.3, 0.9, out.z * 0.3 + out.x * w * 0.3).normalize(), 0.5 * (1 - t * 0.55), 0.13, dry ? "#9a8250" : pick(colors), range(0.8, 1.15));
                        }
                    }
                }
                lump(0.17, 0.2, solid("#8a5a2c"), 1).position.copy(crown);
            }
        },
        acacia: () => {
            const wood = solid(pick(["#5f4a37", "#6b5440"]));
            const h = range(2.9, 4.1);
            const mid = bent(V(0, 0, 0), V(range(-0.3, 0.3), h * 0.4, range(-0.2, 0.2)), 0.22, 0.16, wood, 0.12);
            const n = count(4, 7);
            const colors = pick([["#6e7440", "#7d824b", "#5f6637"], ["#66703f", "#758049", "#586236"]]);
            const turn = range(0, 6);
            for (let i = 0; i < n; i++) {
                const a = turn + (i / n) * Math.PI * 2 + range(-0.3, 0.3);
                const at = V(mid.x + Math.cos(a) * range(0.9, 1.75), h * range(0.9, 1.04), mid.z + Math.sin(a) * range(0.8, 1.4));
                bent(mid, at, 0.12, 0.04, wood, 0.15, 4);
                clump(at, range(0.7, 1), { colors, leaves: 150, size: 0.18, flat: 0.3, wild: 0.8 });
            }
        },
        thornbush: () => {
            const wood = solid(pick(["#75604a", "#83705a"]));
            const tips = [];
            for (let i = 0; i < count(4, 6); i++) {
                const a = range(0, 6.28);
                fork(V(0, 0, 0), V(Math.cos(a) * 0.8, range(0.6, 1), Math.sin(a) * 0.8).normalize(), range(0.4, 0.6), 0.05, 2, wood, 0.9, tips);
            }
            for (const t of tips) for (let k = 0; k < 7; k++) leaf(t.clone().addScaledVector(onSphere(), 0.17), onSphere(), V(-0.3, 0.9, 0.1).normalize(), 0.15, 0.1, pick(["#7f8450", "#8f9160", "#6d7244"]), range(0.8, 1.2));
        },
        desertDead: () => fork(V(0, 0, 0), V(range(-0.25, 0.25), 1, range(-0.2, 0.2)).normalize(), range(1.1, 1.5), 0.2, 3, solid(pick(["#a08d74", "#8d7a64"])), 0.8),
        scrub: () => {
            const colors = pick([["#808353", "#8f9163", "#70744a"], ["#8b8355", "#9b9266", "#7a7248"], ["#75805a", "#85906a", "#66714e"]]);
            strew(count(2, 5), 0.85, (at) => clump(at.setY(0.25), range(0.35, 0.62), { colors, leaves: 90, size: 0.18, flat: 0.75, wild: 1 }));
            strew(3, 1, (at) => blades(at, 9, 0.6, STRAW));
        },

        snowFir: () => conifer({ height: range(4.2, 6.6), base: range(1.1, 1.6), rings: count(8, 11), colors: pick([["#33493f", "#3e564a", "#2b3e36"], ["#344a4c", "#40595b", "#2b3f41"]]), bark: "#4c3d32", snow: range(0.35, 0.75) }),
        bareTree: () => {
            const tips = [];
            fork(V(0, 0, 0), V(range(-0.15, 0.15), 1, range(-0.15, 0.15)).normalize(), range(1.3, 1.7), 0.22, 4, solid(pick(["#5a4d44", "#665850", "#4d4642"])), 0.62, tips);
            for (const t of tips) if (rnd() < 0.6) leaf(t, onSphere(), V(0, 1, 0), 0.16, 0.12, "#dde6ec");
        },
        bareBirch: () => {
            for (let i = 0; i < count(1, 3); i++) fork(V(i * 0.35, 0, range(-0.2, 0.2)), V((i - 0.5) * 0.25, 1, range(-0.1, 0.1)).normalize(), range(1.5, 1.9), 0.13, 3, solid("#b9b8b2"), 0.42);
        },
        snowShrub: () => {
            const colors = pick([["#54655c", "#62756a", "#485850"], ["#6a6656", "#7a7564", "#5b584b"]]);
            strew(count(2, 5), 0.8, (at) => clump(at.setY(0.3), range(0.42, 0.7), { colors, leaves: 110, size: 0.2, snow: range(0.3, 0.6) }));
        },

        tuft: () => strew(count(1, 4), 0.75, (at) => blades(at, count(9, 16), range(0.35, 0.6), GRASS)),
        tallGrass: () => strew(count(3, 5), 0.8, (at) => blades(at, 15, range(0.7, 1), GRASS, { head: "#a59a68", spread: 0.25 })),
        daisies: () => flowers(["#cfccbd", "#c4c0ae"], "#b89a45", GRASS),
        buttercups: () => flowers(["#b9a04c", "#c4ac58"], "#9a7c33", GRASS),
        poppies: () => flowers(["#9c4a3b", "#8c4436"], "#33302a", GRASS),
        pebbles: () => rocks(count(5, 11), 0.95, [0.05, 0.14], GREY),
        stones: () => { rocks(count(1, 3), 0.6, [0.26, 0.48], GREY); rocks(5, 1, [0.05, 0.12], GREY); strew(2, 0.7, (at) => blades(at, 9, 0.4, GRASS)); },
        twigs: () => sticks(count(3, 5), ["#5d4a38", "#6b5743"]),
        log: () => fallenLog("#5e4a38", "#a08a66", GREEN),
        stump: () => treeStump("#5e4a38", "#a89069"),
        mushrooms: () => strew(count(6, 10), 0.6, (at) => {
            const h = range(0.1, 0.2);
            limb(at, at.clone().setY(h), 0.03, 0.03, solid("#c9c0a8"));
            const hat = lump(range(0.08, 0.13), 0.05, solid(pick(["#a0714c", "#b08a62"])), 0.6);
            hat.position.copy(at).setY(h);
        }),
        leafLitter: () => strew(count(22, 38), 1, (at) => leaf(at.setY(0.03), V(range(-1, 1), 0.1, range(-1, 1)).normalize(), V(-0.1, 1, 0).normalize(), 0.16, 0.12, pick(["#84683c", "#94713f", "#75603c", "#7d5434"]), range(0.85, 1.15))),

        dryTuft: () => strew(count(1, 4), 0.75, (at) => blades(at, count(9, 16), range(0.35, 0.6), STRAW)),
        dryTallGrass: () => strew(count(3, 5), 0.8, (at) => blades(at, 15, range(0.65, 0.95), STRAW, { head: "#d0bf90", spread: 0.25 })),
        desertPebbles: () => rocks(count(5, 11), 0.95, [0.05, 0.14], ["#94795a", "#a68b69", "#7f664c", "#b39d7c"]),
        desertStones: () => { rocks(count(1, 3), 0.6, [0.26, 0.5], ["#93765a", "#a5866a", "#836750"]); rocks(5, 1, [0.05, 0.12], ["#94795a", "#a68b69"]); },
        dryTwigs: () => sticks(count(3, 5), ["#8c765a", "#a08a6c"]),
        succulent: () => strew(count(1, 3), 0.6, (at) => {
            for (let i = 0; i < 16; i++) {
                const a = (i / 16) * Math.PI * 4;
                leaf(at.clone().setY(0.03), V(Math.cos(a), 0.45 + i * 0.05, Math.sin(a)).normalize(), V(Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4).normalize(), 0.42, 0.13, pick(["#7b8a66", "#6c7b59", "#8a9772"]));
            }
        }),
        desertBlooms: () => flowers(["#a9647a", "#b9804a", "#c0ad78"], "#7d5a30", STRAW),

        frostTuft: () => strew(count(1, 4), 0.75, (at) => blades(at, count(8, 14), range(0.35, 0.6), FROST)),
        snowDrift: () => strew(count(2, 4), 0.5, (at) => {
            const m = lump(range(0.4, 0.75), 0.1, new THREE.MeshStandardMaterial({ color: "#c3ccd4", roughness: 1 }), 0.16, 3);
            m.position.copy(at);
            m.scale.set(range(1, 1.6), 1, range(0.6, 0.9));
            m.rotation.y = -0.35;
        }),
        frostPebbles: () => rocks(count(5, 11), 0.95, [0.05, 0.14], ["#6d757d", "#7d868e", "#5d656c"]),
        frostStones: () => { rocks(count(1, 3), 0.6, [0.26, 0.46], ["#69727a", "#7a838b"], { cap: "#d3dce2" }); rocks(5, 1, [0.05, 0.11], ["#69727a"]); },
        frostTwigs: () => sticks(count(3, 5), ["#564c46", "#655a53"]),
        snowLog: () => fallenLog("#5a4f47", "#94866f", ["#d5dee4", "#c5d0d8"]),
        snowStump: () => treeStump("#5a4f47", "#94866f", "#d3dce2"),
        heather: () => strew(count(2, 4), 0.7, (at) => blades(at, 14, 0.42, ["#7c6872", "#6a5f64", "#8b7a80"], { head: "#a88f9b", spread: 0.25 })),

        // ---- GV26 Wetland & jungle trees (kept compact inside 160x160 frame, 0 clipped border pixels) ----
        mangrove: () => {
            const bark = solid(pick(["#4d4031", "#574837", "#43382b"]));
            const rootCount = count(6, 9);
            const stemH = range(2.3, 3.0);
            const rootBaseY = 0.04;
            const hubY = range(0.85, 1.2);
            const hub = V(range(-0.18, 0.18), hubY, range(-0.16, 0.16));
            // Arched stilt/prop roots splaying into mud
            for (let i = 0; i < rootCount; i++) {
                const a = (i / rootCount) * Math.PI * 2 + range(-0.22, 0.22);
                const reach = range(0.75, 1.25);
                const knee = V(Math.cos(a) * reach * 0.52, range(0.55, 0.85), Math.sin(a) * reach * 0.46);
                const foot = V(Math.cos(a) * reach, rootBaseY, Math.sin(a) * reach * 0.85);
                limb(hub, knee, 0.1, 0.075, bark);
                limb(knee, foot, 0.075, 0.04, bark);
            }
            const top = V(hub.x + range(-0.28, 0.28), stemH, hub.z + range(-0.22, 0.22));
            bent(hub, top, 0.2, 0.13, bark, 0.14, 4);
            const leafCols = pick([
                ["#3d5730", "#49663a", "#567444", "#324927"],
                ["#435931", "#4f683a", "#5d7746", "#374b29"]
            ]);
            const clumps = count(5, 7);
            for (let i = 0; i < clumps; i++) {
                const a = (i / clumps) * Math.PI * 2 + range(-0.35, 0.35);
                const out = i === 0 ? 0.18 : range(0.65, 1.15);
                const at = V(top.x + Math.cos(a) * out, top.y + (i === 0 ? 0.55 : range(0.05, 0.45)), top.z + Math.sin(a) * out * 0.85);
                bent(top, at, 0.1, 0.04, bark, 0.12, 3);
                clump(at, range(0.62, 0.88), { colors: leafCols, leaves: 140, size: 0.23, flat: 0.68, wild: 0.7 });
            }
        },
        junglePalm: () => {
            const trunks = pick([1, 1, 2]);
            for (let i = 0; i < trunks; i++) {
                const h = range(3.0, 4.0) * (i ? 0.82 : 1);
                const a = range(0, Math.PI * 2);
                const lean = range(0.3, 0.85);
                const foot = V(i * 0.28 - (trunks - 1) * 0.14, 0, range(-0.14, 0.14));
                const top = foot.clone().add(V(Math.cos(a) * lean, h, Math.sin(a) * lean * 0.65));
                const bark = solid(pick(["#5c4a35", "#69553d", "#51402d"]));
                const crown = bent(foot, top, 0.19, 0.11, bark, 0.12, 8);
                // Subtle ring ridges
                for (let r = 1; r <= 6; r++) {
                    const p = foot.clone().lerp(top, r / 7);
                    limb(p.clone().setY(p.y - 0.04), p.clone().setY(p.y + 0.04), 0.175 - r * 0.01, 0.175 - r * 0.01, solid("#463827"));
                }
                const fronds = count(10, 14);
                const cols = pick([
                    ["#48692f", "#567838", "#3d5a28", "#628543"],
                    ["#4e6c34", "#5c7a3d", "#425d2c"]
                ]);
                for (let k = 0; k < fronds; k++) {
                    const b = (k / fronds) * Math.PI * 2 + range(-0.2, 0.2);
                    const out = V(Math.cos(b), 0, Math.sin(b));
                    const l = range(1.15, 1.5);
                    const lift = range(0.22, 0.68);
                    const dry = rnd() < 0.1;
                    for (let s = 0; s < 10; s++) {
                        const t = s / 10;
                        const at = crown.clone().addScaledVector(out, l * t).add(V(0, lift * l * t - l * t * t * 0.98, 0));
                        for (const w of [-1, 1]) {
                            const dir = V(out.x * 0.72 - out.z * w, -0.35 - t * 0.55, out.z * 0.72 + out.x * w).normalize();
                            leaf(at, dir, V(out.x * 0.25, 0.92, out.z * 0.25).normalize(), 0.44 * (1 - t * 0.5), 0.13, dry ? "#7a6842" : pick(cols), range(0.8, 1.15));
                        }
                    }
                }
                lump(0.15, 0.2, solid("#664829"), 1).position.copy(crown);
            }
        },
        giantTree: () => {
            const bark = solid(pick(["#4a3c2e", "#554434", "#3f3428"]));
            const h = range(3.5, 4.3);
            const lean = V(range(-0.22, 0.22), 0, range(-0.18, 0.18));
            const forkPt = V(lean.x * 0.5, h * 0.45, lean.z * 0.5);
            // Wide buttressed base flares
            bent(V(0, 0, 0), forkPt, 0.36, 0.25, bark, 0.06, 4);
            for (let i = 0; i < count(4, 6); i++) {
                const a = (i / 5) * Math.PI * 2 + range(-0.25, 0.25);
                limb(V(Math.cos(a) * 0.16, range(0.75, 1.15), Math.sin(a) * 0.16), V(Math.cos(a) * range(0.75, 1.1), 0.02, Math.sin(a) * range(0.65, 0.95)), 0.14, 0.07, bark);
            }
            const cols = pick([
                ["#334d28", "#3f5d32", "#4c6b3d", "#2a4021"],
                ["#38522d", "#446237", "#527142", "#2e4424"]
            ]);
            const clumps = count(6, 8);
            const start = range(0, Math.PI * 2);
            for (let i = 0; i < clumps; i++) {
                const a = start + (i / clumps) * Math.PI * 2 + range(-0.28, 0.28);
                const out = i === 0 ? 0.15 : range(0.72, 1.18);
                const at = V(lean.x + Math.cos(a) * out, h * (i === 0 ? 0.92 : range(0.64, 0.86)), lean.z + Math.sin(a) * out * 0.85);
                bent(forkPt, at, 0.16, 0.06, bark, 0.12, 3);
                clump(at, range(0.7, 0.96) * (i === 0 ? 1.1 : 1), { colors: cols, leaves: 165, size: 0.24, flat: 0.62, wild: 0.65 });
                // Hanging moss/vine curtain tendrils from outer boughs
                if (i > 0 && rnd() < 0.7) {
                    const dropN = count(2, 4);
                    for (let d = 0; d < dropN; d++) {
                        const vx = at.x + range(-0.35, 0.35);
                        const vz = at.z + range(-0.35, 0.35);
                        const vl = range(0.75, 1.45);
                        const vTop = V(vx, at.y - 0.18, vz);
                        const vBot = V(vx + range(-0.08, 0.08), Math.max(0.35, at.y - vl), vz + range(-0.08, 0.08));
                        limb(vTop, vBot, 0.03, 0.015, solid(pick(["#4f6339", "#5c6f42"])));
                    }
                }
            }
        },
        deadTrunk: () => {
            const bark = solid(pick(["#5c5144", "#4e453b", "#665a4c"]));
            const moss = ["#4c6137", "#5a6e41", "#3f522e"];
            const h = range(2.0, 3.2);
            const baseR = range(0.28, 0.38);
            const top = V(range(-0.45, 0.45), h, range(-0.3, 0.3));
            const crown = bent(V(0, 0, 0), top, baseR, baseR * 0.55, bark, 0.14, 5);
            // Flared rotting roots
            for (let i = 0; i < count(4, 6); i++) {
                const a = (i / 5) * Math.PI * 2 + range(-0.35, 0.35);
                limb(V(0, 0.28, 0), V(Math.cos(a) * range(0.55, 0.92), 0.02, Math.sin(a) * range(0.5, 0.85)), 0.11, 0.04, bark);
            }
            // Broken limbs
            for (let i = 0; i < count(2, 4); i++) {
                const a = range(0, Math.PI * 2);
                const from = V(0, 0, 0).lerp(crown, range(0.42, 0.88));
                const to = from.clone().add(V(Math.cos(a) * range(0.55, 1.05), range(0.15, 0.65), Math.sin(a) * range(0.45, 0.85)));
                bent(from, to, 0.1, 0.035, bark, 0.15, 3);
            }
            // Wet moss tufts along trunk and crown
            for (let i = 0; i < 24; i++) {
                const p = V(0, 0, 0).lerp(crown, range(0.12, 0.96)).add(V(range(-0.18, 0.18), 0, range(-0.18, 0.18)));
                leaf(p, V(range(-1, 1), 0.3, range(-1, 1)).normalize(), V(-0.2, 1, 0.2).normalize(), 0.16, 0.12, pick(moss), range(0.8, 1.15));
            }
        },

        // ---- GV26 Wetland & jungle ground / water details (kept inside 64x64 frame) ----
        wetlandReeds: () => {
            const reedCols = ["#526b36", "#5e7840", "#475e2f", "#6a8249"];
            strew(count(2, 4), 0.55, (at) => {
                const stalks = count(7, 11);
                for (let i = 0; i < stalks; i++) {
                    const a = range(0, Math.PI * 2);
                    const from = at.clone().add(V(Math.cos(a) * 0.14 * rnd(), 0, Math.sin(a) * 0.14 * rnd()));
                    const h = range(0.58, 0.96);
                    const tilt = V(Math.cos(a) * range(0.08, 0.24), h, Math.sin(a) * range(0.08, 0.24));
                    const top = from.clone().add(tilt);
                    limb(from, top, 0.025, 0.014, solid(pick(reedCols)));
                    if (i % 3 === 0) {
                        // Cattail head
                        const headBot = from.clone().lerp(top, 0.72);
                        const headTop = from.clone().lerp(top, 0.95);
                        limb(headBot, headTop, 0.048, 0.042, solid("#5a3b26"));
                    }
                }
            });
        },
        mossPatch: () => {
            const cols = ["#496134", "#556f3d", "#3d532b", "#617a46"];
            strew(count(4, 7), 0.52, (at) => {
                const m = lump(range(0.22, 0.38), 0.18, solid(pick(cols)), 0.24, 1);
                m.position.copy(at).setY(0.04);
                m.scale.set(range(0.9, 1.35), 1, range(0.75, 1.15));
            });
        },
        surfaceRoots: () => {
            const bark = solid(pick(["#4f4030", "#5b4a38", "#443729"]));
            const n = count(3, 5);
            for (let i = 0; i < n; i++) {
                const a = (i / n) * Math.PI * 2 + range(-0.4, 0.4);
                const from = V(Math.cos(a) * 0.1, 0.14, Math.sin(a) * 0.1);
                const to = V(Math.cos(a) * range(0.58, 0.85), 0.02, Math.sin(a) * range(0.52, 0.78));
                bent(from, to, 0.095, 0.04, bark, 0.22, 4);
                // Cypress knee protruding upward
                if (rnd() < 0.65) {
                    const kAt = from.clone().lerp(to, range(0.35, 0.65));
                    limb(kAt, kAt.clone().add(V(range(-0.04, 0.04), range(0.18, 0.34), range(-0.04, 0.04))), 0.065, 0.028, bark);
                }
            }
        },
        jungleFerns: () => {
            const cols = ["#40602c", "#4d7035", "#5a7e40", "#355124"];
            strew(count(1, 2), 0.25, (at) => {
                const fronds = count(6, 9);
                for (let i = 0; i < fronds; i++) {
                    const a = (i / fronds) * Math.PI * 2 + range(-0.22, 0.22);
                    const out = V(Math.cos(a), 0, Math.sin(a));
                    const l = range(0.6, 0.92);
                    for (let s = 0; s < 5; s++) {
                        const t = (s + 0.5) / 5;
                        const p = at.clone().addScaledVector(out, l * t).add(V(0, Math.sin(t * Math.PI) * 0.32 + 0.06, 0));
                        for (const w of [-1, 1]) {
                            const dir = V(out.x * 0.45 - out.z * w, -0.15, out.z * 0.45 + out.x * w).normalize();
                            leaf(p, dir, V(0, 1, 0), 0.22 * (1 - t * 0.45), 0.095, pick(cols), range(0.85, 1.15));
                        }
                    }
                }
            });
        },
        hangingVines: () => {
            const vineMat = solid(pick(["#455832", "#51663c", "#3b4b2a"]));
            const leafCols = ["#4a6833", "#597840", "#3f592b"];
            for (let i = 0; i < count(2, 4); i++) {
                const a = range(0, Math.PI);
                const len = range(0.52, 0.85);
                const off = V(range(-0.18, 0.18), 0, range(-0.18, 0.18));
                const from = off.clone().add(V(-Math.cos(a) * len, 0.06, -Math.sin(a) * len));
                const to = off.clone().add(V(Math.cos(a) * len, 0.05, Math.sin(a) * len));
                bent(from, to, 0.036, 0.028, vineMat, 0.32, 5);
                for (let k = 0; k < 6; k++) {
                    const p = from.clone().lerp(to, range(0.1, 0.9)).add(V(0, 0.04, 0));
                    leaf(p, V(range(-1, 1), 0.15, range(-1, 1)).normalize(), V(0, 1, 0), 0.16, 0.11, pick(leafCols), range(0.85, 1.15));
                }
            }
        },
        lilyPads: () => {
            const padCols = ["#476335", "#52703d", "#3d562e", "#5b7945"];
            strew(count(3, 6), 0.62, (at) => {
                const r = range(0.16, 0.28);
                const notch = range(0, Math.PI * 2);
                const segs = 10;
                const center = at.clone().setY(0.03);
                const c = pick(padCols);
                for (let s = 0; s < segs; s++) {
                    const a0 = notch + 0.35 + (s / segs) * (Math.PI * 2 - 0.7);
                    const a1 = notch + 0.35 + ((s + 1) / segs) * (Math.PI * 2 - 0.7);
                    const p0 = center.clone().add(V(Math.cos(a0) * r, 0, Math.sin(a0) * r));
                    const p1 = center.clone().add(V(Math.cos(a1) * r, 0, Math.sin(a1) * r));
                    tri(center, p0, p1, V(0, 1, 0), c, range(0.9, 1.08));
                }
                if (rnd() < 0.35) {
                    const flowerTop = center.clone().add(V(range(-0.04, 0.04), 0.06, range(-0.04, 0.04)));
                    for (let k = 0; k < 5; k++) {
                        const ka = (k / 5) * Math.PI * 2;
                        leaf(flowerTop, V(Math.cos(ka), 0.35, Math.sin(ka)).normalize(), V(0, 1, 0), 0.1, 0.06, pick(["#ddd8c8", "#cfa8b0"]));
                    }
                }
            });
        },
        wetDeadLog: () => fallenLog("#4b3d2e", "#76654f", ["#455f31", "#54703c", "#3a5129"]),
        woodWalkway: () => {
            const plankCols = ["#6b573e", "#5e4c36", "#756046", "#544431"];
            const railMat = solid("#4a3b2a");
            const planks = count(4, 6);
            const angle = (rnd() < 0.5 ? 0 : Math.PI / 2) + range(-0.06, 0.06);
            const grp = new THREE.Group();
            grp.rotation.y = angle;
            for (const side of [-0.36, 0.36]) {
                const beam = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.09), railMat);
                beam.position.set(0, 0.06, side);
                grp.add(beam);
            }
            for (let i = 0; i < planks; i++) {
                const x = -0.5 + (i / Math.max(1, planks - 1)) * 1.0;
                const slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.92), solid(pick(plankCols)));
                slat.position.set(x, 0.12 + range(-0.01, 0.01), range(-0.02, 0.02));
                slat.rotation.y = range(-0.03, 0.03);
                grp.add(slat);
            }
            root.add(grp);
        },
        fordStones: () => {
            rocks(count(4, 7), 0.62, [0.14, 0.28], ["#6c6454", "#7b7260", "#5e5749", "#837a66"]);
            rocks(5, 0.72, [0.05, 0.11], ["#645b4c", "#746a58"]);
        }
    };
    if (!KINDS[kind]) throw new Error(`Unknown plant: ${kind}`);
    KINDS[kind]();

    if (pos.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        // Both sides are drawn, but lit alike: the back of a leaf must not turn its normal round
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
        material.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;");
        };
        add(g, material);
    }
    return root;
}
