/** Connected pieces of the tiles where `is(i)` holds: `[{ tiles: [i], x0, y0, x1, y1 }]`. */
export function pieces(width, height, is, { diagonal = true } = {}) {
    const seen = new Uint8Array(width * height);
    const found = [];
    for (let start = 0; start < seen.length; start++) {
        if (seen[start] || !is(start)) continue;
        seen[start] = 1;
        const tiles = [start];
        let [x0, y0, x1, y1] = [width, height, 0, 0];
        for (let k = 0; k < tiles.length; k++) {
            const x = tiles[k] % width;
            const y = (tiles[k] - x) / width;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if ((dx === 0 && dy === 0) || (!diagonal && dx !== 0 && dy !== 0)) continue;
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    const n = ny * width + nx;
                    if (!seen[n] && is(n)) {
                        seen[n] = 1;
                        tiles.push(n);
                    }
                }
            }
        }
        found.push({ tiles, x0, y0, x1, y1 });
    }
    return found;
}
