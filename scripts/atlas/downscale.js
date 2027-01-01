/**
 * Smaller copies of one frame for the picture sets (P06). Pure: no canvas, so it
 * can be unit tested directly.
 */

/**
 * For each output position along one axis, the source pixels it covers and how
 * much of each: the output pixel `o` spans source [o / scale, (o + 1) / scale).
 */
function coverage(sourceLength, from, to, scale) {
    const span = 1 / scale;
    const out = [];
    for (let o = from; o < to; o++) {
        const start = o * span;
        const end = Math.min(start + span, sourceLength);
        const taps = [];
        for (let s = Math.floor(start); s < end; s++) {
            const weight = Math.min(s + 1, end) - Math.max(s, start);
            if (weight > 1e-9) taps.push(s, weight / span);
        }
        out.push(taps);
    }
    return out;
}

/** Width or height of a copy: every source pixel keeps a place, so nothing at the edge is cut off. */
export function scaledLength(length, scale) {
    return Math.max(1, Math.ceil(length * scale - 1e-9));
}

/**
 * Shrink RGBA pixels by `scale` (0 < scale <= 1) with area averaging in
 * premultiplied alpha: each output pixel is the average of the source area it
 * covers, so colour from transparent pixels never darken an edge. The copy is
 * scaled from its top left corner; area past the source's edge counts as
 * transparent, so a picture lands at exactly `scale` times its position.
 *
 * With `within`, the part of the source that has a drawing (see trimBounds),
 * only the part of the copy that it reaches is made: most of a frame is empty.
 *
 * @param {Uint8ClampedArray|Uint8Array} data source RGBA, not premultiplied
 * @param {{x: number, y: number, width: number, height: number}} [within]
 * @returns {{data: Uint8ClampedArray, width: number, height: number, x: number, y: number, fullWidth: number, fullHeight: number}}
 *     `width` x `height` pixels that lie at `x`, `y` of the whole `fullWidth` x `fullHeight` copy
 */
export function downscaleRGBA(data, width, height, scale, within = { x: 0, y: 0, width, height }) {
    if (!(scale > 0 && scale <= 1)) throw new Error(`scale must be above 0 and at most 1, not ${scale}`);
    const fullWidth = scaledLength(width, scale);
    const fullHeight = scaledLength(height, scale);
    const x0 = Math.floor(within.x * scale);
    const y0 = Math.floor(within.y * scale);
    const outWidth = Math.min(fullWidth, Math.ceil((within.x + within.width) * scale - 1e-9)) - x0;
    const outHeight = Math.min(fullHeight, Math.ceil((within.y + within.height) * scale - 1e-9)) - y0;

    const columns = coverage(width, x0, x0 + outWidth, scale);
    const rows = coverage(height, y0, y0 + outHeight, scale);
    const yFrom = rows[0][0];
    const yTo = rows[outHeight - 1][rows[outHeight - 1].length - 2] + 1;

    // Across: premultiplied sums for the source rows that are used
    const across = new Float32Array(outWidth * (yTo - yFrom) * 4);
    for (let y = yFrom; y < yTo; y++) {
        const rowIn = y * width * 4;
        const rowOut = (y - yFrom) * outWidth * 4;
        for (let ox = 0; ox < outWidth; ox++) {
            const taps = columns[ox];
            let r = 0, g = 0, b = 0, a = 0;
            for (let t = 0; t < taps.length; t += 2) {
                const i = rowIn + taps[t] * 4;
                const alpha = data[i + 3] * taps[t + 1];
                if (alpha === 0) continue;
                r += data[i] * alpha;
                g += data[i + 1] * alpha;
                b += data[i + 2] * alpha;
                a += alpha;
            }
            const o = rowOut + ox * 4;
            across[o] = r;
            across[o + 1] = g;
            across[o + 2] = b;
            across[o + 3] = a;
        }
    }

    // Down, then back to straight alpha
    const out = new Uint8ClampedArray(outWidth * outHeight * 4);
    for (let oy = 0; oy < outHeight; oy++) {
        const taps = rows[oy];
        for (let ox = 0; ox < outWidth; ox++) {
            let r = 0, g = 0, b = 0, a = 0;
            for (let t = 0; t < taps.length; t += 2) {
                const i = ((taps[t] - yFrom) * outWidth + ox) * 4;
                const weight = taps[t + 1];
                r += across[i] * weight;
                g += across[i + 1] * weight;
                b += across[i + 2] * weight;
                a += across[i + 3] * weight;
            }
            const alpha = Math.round(a);
            if (alpha === 0) continue;
            const o = (oy * outWidth + ox) * 4;
            out[o] = Math.round(r / a);
            out[o + 1] = Math.round(g / a);
            out[o + 2] = Math.round(b / a);
            out[o + 3] = alpha;
        }
    }
    return { data: out, width: outWidth, height: outHeight, x: x0, y: y0, fullWidth, fullHeight };
}
