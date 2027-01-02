/**
 * What is drawn of wheel tracks (M105). One pass leaves its marks as before. Where many pass, the marks get fainter and
 * the ground below them is worn pale and smooth, so that a way used all day is a trodden track and never black.
 * Plain logic on the pieces of `tracksAndTrails.js`, in pixels of the map, so that chunks side by side agree.
 */

const CELL = 16; // px; a place where marks lie on each other
const STEP = 24; // px between two marks of one pass
const WEAR_FROM = 1.3; // passes
const WEAR_FULL = 6;
const PATCH_CELL = 24;
const PASS_CELL = 48;
const ONE_PASS_MS = 4000; // marks this close in time at one place come from one vehicle or a column
const MOST_MARKS = 8; // of one pass in a cell
const FOOT_WEIGHT = 0.25;

/** How far round a chunk marks must be known for its own ones to come out right, and how far they reach into it. */
export const TRACK_MARGIN_PX = 104;
export const TRACK_REACH_PX = 44;

const cellKey = (x, y, size) => Math.floor(y / size) * 1048576 + Math.floor(x / size);
const ease = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };

/** How worn a place is, 0 to 1, after so many passes. */
export const wearOf = (passes) => ease((passes - WEAR_FROM) / (WEAR_FULL - WEAR_FROM));

/**
 * @param {object[]} pieces marks with `x`, `y`, `kind`, `surface`, `alphaFactor`, oldest first
 * @returns {{ marks: { piece: object, strength: number }[], patches: { x: number, y: number, wear: number, snow: boolean }[] }}
 */
export function planTracks(pieces) {
    const load = new Map();
    for (const p of pieces) {
        const key = cellKey(p.x, p.y, CELL);
        load.set(key, (load.get(key) ?? 0) + p.alphaFactor * (p.kind === "footprints" ? FOOT_WEIGHT : 1));
    }
    const wearAt = (x, y) => {
        let sum = 0;
        for (let dy = -CELL; dy <= CELL; dy += CELL) for (let dx = -CELL; dx <= CELL; dx += CELL) sum += load.get(cellKey(x + dx, y + dy, CELL)) ?? 0;
        return wearOf(sum / (CELL * 3 / STEP));
    };
    // Whole passes are kept, the newest two at each place. Single marks picked out of many would be a row of dashes
    const byTime = pieces.map((_, i) => i).sort((a, b) => pieces[b].timeMs - pieces[a].timeMs || b - a);
    const passes = new Map();
    const strengths = new Float32Array(pieces.length);
    const worn = new Map();
    for (const i of byTime) {
        const piece = pieces[i];
        const wear = wearAt(piece.x, piece.y);
        const foot = piece.kind === "footprints";
        if (wear > 0 && !foot) {
            const key = cellKey(piece.x, piece.y, PATCH_CELL);
            const at = worn.get(key) ?? { x: 0, y: 0, wear: 0, snow: 0, n: 0 };
            at.x += piece.x; at.y += piece.y; at.wear += wear; at.snow += piece.surface === "snow" ? 1 : 0; at.n++;
            worn.set(key, at);
        }
        const key = cellKey(piece.x, piece.y, PASS_CELL) * 2 + (foot ? 1 : 0);
        const seen = passes.get(key) ?? { pass: 0, last: piece.timeMs, marks: 0 };
        if (seen.last - piece.timeMs > ONE_PASS_MS) { seen.pass++; seen.marks = 0; }
        seen.last = piece.timeMs;
        seen.marks++;
        passes.set(key, seen);
        if (foot) strengths[i] = seen.pass < 3 ? 1 : 0;
        else if (seen.pass < 2 && seen.marks <= MOST_MARKS) strengths[i] = (1 - 0.8 * wear) * (seen.pass === 0 ? 1 : 0.55);
    }
    const marks = [];
    pieces.forEach((piece, i) => { if (strengths[i] > 0) marks.push({ piece, strength: strengths[i] }); });
    const patches = [...worn.values()].map(({ x, y, wear, snow, n }) => ({ x: x / n, y: y / n, wear: wear / n, snow: snow * 2 > n }));
    return { marks, patches };
}

/** A soft round patch of worn ground, `size` px wide. `variant` gives it another edge. */
export function paintWornPatch([r, g, b], size, variant = 0) {
    const pixels = new Uint8ClampedArray(size * size * 4);
    const roll = (x, y) => {
        let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(variant + 1, 1442695041);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    };
    const noise = (x, y, cell) => {
        const ix = Math.floor(x / cell), iy = Math.floor(y / cell);
        const u = ease(x / cell - ix), v = ease(y / cell - iy);
        const top = roll(ix, iy) + (roll(ix + 1, iy) - roll(ix, iy)) * u;
        const low = roll(ix, iy + 1) + (roll(ix + 1, iy + 1) - roll(ix, iy + 1)) * u;
        return top + (low - top) * v;
    };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
            const clod = noise(x, y, 7) * 0.6 + noise(x + 31, y + 17, 3) * 0.4;
            const alpha = ease((1 - d) * 1.7) * ease((1 - d) * 2.2 + (clod - 0.42) * 1.5);
            const light = (clod - 0.5) * 26;
            const p = (y * size + x) * 4;
            pixels[p] = r + light; pixels[p + 1] = g + light; pixels[p + 2] = b + light; pixels[p + 3] = alpha * 255;
        }
    }
    return pixels;
}
