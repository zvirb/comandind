/**
 * Opens a way through the woods to the crystal fields that they close in, so that
 * every field can be driven to (M93). Water and rock stay as they are: a field
 * behind those is reached by ship or by bridge.
 */
import { tileKind } from "./TileIds.js";

const CLOSED_KINDS = new Set(["water", "rock", "tree"]);

/** The open ground that lies most beside a tile, so that a cleared one doesn't stand out. */
export function groundBeside(terrain, x, y) {
    for (let r = 1; r <= 4; r++) {
        const counts = new Map();
        for (let ny = y - r; ny <= y + r; ny++) {
            for (let nx = x - r; nx <= x + r; nx++) {
                const tile = terrain[ny]?.[nx];
                const kind = tileKind(tile);
                if (kind !== "sand" && kind !== "dirt") continue;
                const at = counts.get(kind) ?? { tile, count: 0 };
                at.count++;
                counts.set(kind, at);
            }
        }
        if (counts.size > 0) return [...counts.values()].sort((a, b) => b.count - a.count)[0].tile;
    }
    return "sand-1";
}

/**
 * Cuts the trees on the shortest way, three tiles wide, from each of `fields`
 * to open ground that joins one of `starts`. Returns the fields that stay apart.
 */
export function openWaysThroughWoods(terrain, fields, starts) {
    const height = terrain.length;
    const width = terrain[0].length;
    const kinds = terrain.map((row) => row.map(tileKind));
    /** Room for three by three tiles that are not water or rock, nor trees unless they may go. */
    const fits = (x, y, woods) => {
        if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
        for (let ny = y - 1; ny <= y + 1; ny++) {
            for (let nx = x - 1; nx <= x + 1; nx++) {
                const kind = kinds[ny][nx];
                if (CLOSED_KINDS.has(kind) && !(woods && kind === "tree")) return false;
            }
        }
        return true;
    };
    const walk = (from, woods, until = () => false) => {
        const back = new Int32Array(width * height).fill(-1);
        const queue = [];
        for (const { x, y } of from) {
            const i = y * width + x;
            if (x < 0 || y < 0 || x >= width || y >= height || back[i] >= 0) continue;
            back[i] = i;
            queue.push(i);
        }
        for (let q = 0; q < queue.length; q++) {
            const i = queue[q];
            if (until(i)) return { back, end: i };
            const x = i % width;
            const y = (i - x) / width;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const j = (y + dy) * width + x + dx;
                if (!fits(x + dx, y + dy, woods) || back[j] >= 0) continue;
                back[j] = i;
                queue.push(j);
            }
        }
        return { back, end: -1 };
    };
    let reached = walk(starts, false).back;
    return fields.filter((tiles) => {
        if (tiles.some(({ x, y }) => reached[y * width + x] >= 0)) return false;
        const { back, end } = walk(tiles, true, (i) => reached[i] >= 0);
        if (end < 0) return true;
        for (let i = end; ; i = back[i]) {
            const x = i % width;
            const y = (i - x) / width;
            for (let ny = y - 1; ny <= y + 1; ny++) {
                for (let nx = x - 1; nx <= x + 1; nx++) {
                    if (kinds[ny]?.[nx] !== "tree") continue;
                    terrain[ny][nx] = groundBeside(terrain, nx, ny);
                    kinds[ny][nx] = "sand";
                }
            }
            if (back[i] === i) break;
        }
        reached = walk(starts, false).back;
        return false;
    });
}
