/**
 * The ground of a crystal seam (M94): dead, broken earth along the cracks, torn
 * edges that catch the light, and a glow that sits deep down where the crack is
 * widest, near the crystals. Painted pixel by pixel for a part of the map.
 *
 * Pure: no DOM, PIXI or Math.random; neighbouring parts fit without a seam.
 */

const { min, max, floor, sqrt } = Math;

/** How far the broken earth reaches from a crack, in tiles. */
const BED_TILES = 1.25;
/** The bed is worked out for blocks of this many pixels and softened between them. */
const BLOCK = 6;
/** How far the pale ash round a spore tree reaches, in tiles. */
const ASH_TILES = 2.6;
/** Rows of pixels painted in one step. */
const ROWS = 160;
/** Half the width of the widest crack, and how far its torn edges reach, in pixels of a 48 pixel tile. */
const WIDEST = 5.2;
const LIP = 5;
/** Stones in a full tile of broken earth. */
const STONES = 22;

const EARTH = {
    temperate: { dead: [92, 84, 62], bed: [52, 45, 36], stone: [120, 112, 98] },
    desert: { dead: [140, 112, 78], bed: [86, 64, 44], stone: [176, 148, 112] },
    winter: { dead: [150, 152, 156], bed: [66, 68, 74], stone: [150, 154, 162] },
    wetland: { dead: [78, 78, 56], bed: [44, 42, 34], stone: [108, 106, 92] }
};
const LIGHT = [
    { deep: [10, 74, 96], mid: [34, 158, 190], bright: [186, 246, 255] },
    { deep: [48, 30, 110], mid: [118, 84, 220], bright: [226, 210, 255] }
];

const hash = (x, y, k) => {
    let h = Math.imul(x + 374761393 + k * 1013, 668265263) ^ Math.imul(y + 1274126177, 461845907);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Soft noise from 0 to 1. */
const noise = (x, y, k) => {
    const ix = floor(x);
    const iy = floor(y);
    let fx = x - ix;
    let fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const top = hash(ix, iy, k) * (1 - fx) + hash(ix + 1, iy, k) * fx;
    const low = hash(ix, iy + 1, k) * (1 - fx) + hash(ix + 1, iy + 1, k) * fx;
    return top * (1 - fy) + low * fy;
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => {
    const t = clamp01(v);
    return t * t * (3 - 2 * t);
};

/**
 * Paint `rect` (`{ x0, y0, width, height }` in tiles). `seams` are
 * `[{ points: [{ x, y, width }], isRich }]` as `cracksFrom` gives them. Round
 * the feet of spore trees (`trees`, `[{ x, y }]`) the earth is pale ash, so that
 * the dark tree stands out. Returns
 * `{ pixels, width, height }` with plain (not premultiplied) alpha, or null.
 */
export function renderSeamGround(job) {
    const steps = seamGroundSteps(job);
    for (;;) {
        const { done, value } = steps.next();
        if (done) return value;
    }
}

/** The same in steps of a few milliseconds each, so that no single picture of the game has to wait for all of it. */
export function* seamGroundSteps({ rect, tileSize = 48, seams, trees = [], biome = "temperate" }) {
    const width = rect.width * tileSize;
    const height = rect.height * tileSize;
    const unit = tileSize / 48;
    const ox = rect.x0 * tileSize;
    const oy = rect.y0 * tileSize;
    const earth = EARTH[biome] ?? EARTH.temperate;

    // How near the next crack is, in blocks with one more on each side
    const reach = BED_TILES * tileSize;
    const bw = Math.ceil(width / BLOCK) + 3;
    const bh = Math.ceil(height / BLOCK) + 3;
    const near = new Float32Array(bw * bh);
    const eachPart = (visit) => {
        for (const { points, isRich } of seams) {
            for (let i = 0; i + 1 < points.length; i++) {
                const a = points[i];
                const b = points[i + 1];
                visit(a.x * tileSize - ox, a.y * tileSize - oy, a.width, b.x * tileSize - ox, b.y * tileSize - oy, b.width, isRich ? 1 : 0);
            }
        }
    };
    let any = false;
    eachPart((ax, ay, aw, bx, by, bwid) => {
        const size = reach * (0.45 + 0.55 * max(aw, bwid));
        const x0 = max(0, floor((min(ax, bx) - size) / BLOCK) + 1);
        const x1 = min(bw - 1, floor((max(ax, bx) + size) / BLOCK) + 2);
        const y0 = max(0, floor((min(ay, by) - size) / BLOCK) + 1);
        const y1 = min(bh - 1, floor((max(ay, by) + size) / BLOCK) + 2);
        if (x0 > x1 || y0 > y1) return;
        any = true;
        const vx = bx - ax;
        const vy = by - ay;
        const vv = vx * vx + vy * vy || 1;
        for (let v = y0; v <= y1; v++) {
            const py = (v - 1) * BLOCK - ay;
            for (let u = x0; u <= x1; u++) {
                const px = (u - 1) * BLOCK - ax;
                const t = clamp01((px * vx + py * vy) / vv);
                const dx = px - vx * t;
                const dy = py - vy * t;
                const here = 1 - sqrt(dx * dx + dy * dy) / size;
                if (here > near[v * bw + u]) near[v * bw + u] = here;
            }
        }
    });
    if (!any) return null;
    yield;

    const pixels = new Uint8ClampedArray(width * height * 4);
    const bedAt = (x, y) => {
        const u = x / BLOCK + 1;
        const v = y / BLOCK + 1;
        const iu = floor(u);
        const iv = floor(v);
        const k = iv * bw + iu;
        const fu = u - iu;
        const fv = v - iv;
        return (near[k] * (1 - fu) + near[k + 1] * fu) * (1 - fv) + (near[k + bw] * (1 - fu) + near[k + bw + 1] * fu) * fv;
    };
    /** Lay a colour over what is painted so far. */
    const lay = (i, r, g, b, alpha) => {
        if (alpha <= 0) return;
        const under = pixels[i + 3] / 255;
        const out = alpha + under * (1 - alpha);
        pixels[i] = (r * alpha + pixels[i] * under * (1 - alpha)) / out;
        pixels[i + 1] = (g * alpha + pixels[i + 1] * under * (1 - alpha)) / out;
        pixels[i + 2] = (b * alpha + pixels[i + 2] * under * (1 - alpha)) / out;
        pixels[i + 3] = out * 255;
    };

    // Dead ground outside, broken earth inside, both with a ragged edge
    for (let y = 0; y < height; y++) {
        if (y % ROWS === ROWS - 1) yield;
        const wy = (y + oy) / unit;
        for (let x = 0; x < width; x++) {
            const bed = bedAt(x, y);
            if (bed <= 0) continue;
            const wx = (x + ox) / unit;
            const broad = noise(wx / 23, wy / 23, 1);
            const fine = noise(wx / 5.5, wy / 5.5, 2);
            const grain = noise(wx / 1.9, wy / 1.9, 3);
            const edge = bed + (broad - 0.5) * 0.55 + (fine - 0.5) * 0.3;
            const dead = smooth((edge - 0.12) / 0.4) * 0.5 * smooth(bed * 5);
            const torn = smooth((edge - 0.5) / 0.3) * 0.72;
            if (dead <= 0.01) continue;
            const i = (y * width + x) * 4;
            // Clods: the light comes from the upper left
            const relief = (fine - noise((wx + 1.6) / 5.5, (wy + 1.6) / 5.5, 2)) * 1.5 + (grain - 0.5) * 0.3;
            const tone = 1 + relief * 0.55;
            let ash = 0;
            for (const tree of trees) {
                // The crown stands up the screen from the foot
                const ax = (x + ox) / tileSize - tree.x;
                const ay = ((y + oy) / tileSize - tree.y + 0.7) * 1.15;
                const here = 1 - sqrt(ax * ax + ay * ay) / ASH_TILES + (broad - 0.5) * 0.3;
                if (here > ash) ash = here;
            }
            ash = smooth(ash * 1.9) * 0.62;
            lay(i, earth.dead[0] * tone, earth.dead[1] * tone, earth.dead[2] * tone, dead);
            if (torn <= 0.01) continue;
            const mix = (k) => (earth.bed[k] * (1 - ash) + earth.stone[k] * ash) * (1 + relief * (1 - ash * 0.5));
            lay(i, mix(0), mix(1), mix(2), torn);
        }
    }

    yield;

    // Stones, each with its shadow
    const cell = tileSize / 5;
    for (let cy = floor((oy - 8) / cell); cy * cell < oy + height + 8; cy++) {
        for (let cx = floor((ox - 8) / cell); cx * cell < ox + width + 8; cx++) {
            const sx = (cx + hash(cx, cy, 11)) * cell - ox;
            const sy = (cy + hash(cx, cy, 12)) * cell - oy;
            const bed = bedAt(max(0, min(width - 1, sx)), max(0, min(height - 1, sy)));
            if (bed < 0.3 || hash(cx, cy, 13) > STONES / 25 * smooth((bed - 0.2) / 0.5)) continue;
            const size = (0.8 + 4.4 * hash(cx, cy, 14) ** 4) * unit;
            const flat = 0.55 + hash(cx, cy, 15) * 0.4;
            const tone = 0.55 + hash(cx, cy, 16) * 0.5;
            const isShard = hash(cx, cy, 18) < 0.12 * bed;
            const [r, g, b] = isShard ? LIGHT[0].mid : earth.stone;
            const turn = hash(cx, cy, 17) * 2 - 1;
            const cos = sqrt(1 - turn * turn);
            const spread = Math.ceil(size * 1.5 + 2);
            for (let y = max(0, floor(sy) - spread); y <= min(height - 1, sy + spread); y++) {
                for (let x = max(0, floor(sx) - spread); x <= min(width - 1, sx + spread); x++) {
                    const i = (y * width + x) * 4;
                    const u = (x - sx) / size;
                    const v = (y - sy) / size / flat;
                    const along = u * cos + v * turn;
                    const across = (v * cos - u * turn) * 1.3;
                    // Eight flat sides, each in a light of its own
                    const box = max(Math.abs(along), Math.abs(across));
                    const cut = (Math.abs(along) + Math.abs(across)) * 0.74;
                    const away = max(box, cut);
                    if (away > 1) {
                        const su = u - 0.5;
                        const sv = v - 0.55;
                        lay(i, 12, 10, 9, clamp01((1.3 - su * su - sv * sv) * 1.1) * 0.42);
                        continue;
                    }
                    const side = cut > box ? 0.06 : -0.04;
                    const light = tone * (1.05 - (u + v) * 0.34 + side) + (away < 0.45 ? 0.08 : 0);
                    lay(i, r * light, g * light, b * light, clamp01((1 - away) * size * 1.4) * 0.95);
                }
            }
        }
    }

    yield;

    // The crack itself: how deep each pixel lies, and which way its wall faces
    const depth = new Float32Array(width * height).fill(-99);
    const facing = new Float32Array(width * height);
    const wide = new Float32Array(width * height);
    const rich = new Uint8Array(width * height);
    eachPart((ax, ay, aw, bx, by, bwid, isRich) => {
        const size = (WIDEST + LIP + 2) * unit;
        const x0 = max(0, floor(min(ax, bx) - size));
        const x1 = min(width - 1, max(ax, bx) + size);
        const y0 = max(0, floor(min(ay, by) - size));
        const y1 = min(height - 1, max(ay, by) + size);
        const vx = bx - ax;
        const vy = by - ay;
        const vv = vx * vx + vy * vy || 1;
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const px = x - ax;
                const py = y - ay;
                const t = clamp01((px * vx + py * vy) / vv);
                const dx = px - vx * t;
                const dy = py - vy * t;
                const d = sqrt(dx * dx + dy * dy);
                if (d > size) continue;
                const w = aw + (bwid - aw) * t;
                const ragged = noise((x + ox) / unit / 4.2, (y + oy) / unit / 4.2, 5) * 0.9 + noise((x + ox) / unit / 1.7, (y + oy) / unit / 1.7, 6) * 0.35;
                const half = WIDEST * unit * w * (0.35 + ragged);
                const here = half - d;
                const i = y * width + x;
                if (here <= depth[i]) continue;
                depth[i] = here;
                facing[i] = d > 0.01 ? -(dx + dy) / d * 0.707 : 0;
                wide[i] = half;
                rich[i] = isRich;
            }
        }
    });
    yield;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const k = y * width + x;
            const deep = depth[k];
            if (deep < -LIP * unit) continue;
            const i = k * 4;
            const strong = clamp01(wide[k] / (2.2 * unit));
            if (deep < 0) {
                // The lip is raised: bright on the side of the light, dark on the other
                const lip = (1 + deep / (LIP * unit)) * strong;
                if (facing[k] > 0) lay(i, 190, 178, 154, facing[k] * lip * 0.4);
                else lay(i, 14, 11, 9, (0.25 - facing[k] * 0.45) * lip);
            }
            const inside = clamp01(deep + 0.6);
            if (inside <= 0) continue;
            const down = clamp01(deep / (3.6 * unit));
            // The far wall catches some light, the near one none
            const wall = max(0, -facing[k]) * (1 - down) * 46;
            lay(i, 20 + wall, 17 + wall * 0.9, 15 + wall * 0.75, inside * 0.92);
            const along = noise((x + ox) / unit / 17, (y + oy) / unit / 17, 7);
            const glow = smooth((down - 0.16) * 1.5) * smooth((along - 0.22) * 2.1);
            if (glow <= 0) continue;
            const { deep: dark, mid, bright } = LIGHT[rich[k]];
            lay(i, mid[0] * glow + dark[0] * (1 - glow), mid[1] * glow + dark[1] * (1 - glow), mid[2] * glow + dark[2] * (1 - glow), min(1, glow * 1.3));
            const core = smooth((down - 0.72) * 3) * glow;
            if (core > 0) lay(i, ...bright, core * 0.6);
        }
    }
    return { pixels, width, height };
}
