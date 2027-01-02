/**
 * How a seam of crystal grows in a match (EC83): on at the ends of its cracks,
 * now and then into a new side crack, and thicker once the cracks have met
 * their limit. Pure, and the same for the same seed on every computer.
 */
import { createRngFn, deriveSeed } from "../../core/seededRandom.js";

/** A crack grows at most this many tiles past its first end. */
export const SEAM_REACH = 6;
/** Crystals this many tiles apart still belong to one seam: it has gaps and loose crystals. */
const LINK = 4;
/** How often a new side crack starts instead of an old one getting longer. */
const SIDE_CRACK = 0.25;

const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const keyOf = (tx, ty) => ty * 65536 + tx;

/** The crystals of `nodes` (`[{ tx, ty }]`) that belong to the seam round `(tx, ty)`, the nearest first. */
export function seamRound(nodes, tx, ty) {
    const left = new Map(nodes.map((node) => [keyOf(node.tx, node.ty), node]));
    const found = [];
    const queue = [{ tx, ty }];
    for (let q = 0; q < queue.length; q++) {
        const at = queue[q];
        for (let dy = -LINK; dy <= LINK; dy++) {
            for (let dx = -LINK; dx <= LINK; dx++) {
                const key = keyOf(at.tx + dx, at.ty + dy);
                const node = left.get(key);
                if (!node) continue;
                left.delete(key);
                found.push(node);
                queue.push(node);
            }
        }
    }
    const way = (node) => (node.tx - tx) * (node.tx - tx) + (node.ty - ty) * (node.ty - ty);
    return found.sort((a, b) => way(a) - way(b) || a.ty - b.ty || a.tx - b.tx);
}

/**
 * The tile where the next crystal of a seam comes up.
 *
 * `seam` is `[{ tx, ty, steps }]`, `steps` being how many tiles past the first
 * end a crystal stands; `isFree(tx, ty)` says where one may grow.
 * Returns `{ tx, ty, steps }` or `null`.
 */
export function nextSeamTile(seam, { seed = 1, count = 0, isFree = () => true } = {}) {
    if (seam.length === 0) return null;
    const rng = createRngFn(deriveSeed(deriveSeed(seed, keyOf(seam[0].tx, seam[0].ty)), 8300 + count));
    const taken = new Set(seam.map(({ tx, ty }) => keyOf(tx, ty)));
    const near = (tx, ty) => AROUND.reduce((sum, [dx, dy]) => sum + (taken.has(keyOf(tx + dx, ty + dy)) ? 1 : 0), 0);
    const isSide = rng() < SIDE_CRACK;
    let best = null;
    let most = -Infinity;
    for (const { tx, ty, steps = 0 } of [...seam].sort((a, b) => a.ty - b.ty || a.tx - b.tx)) {
        if (steps >= SEAM_REACH) continue;
        const isEnd = near(tx, ty) <= 2;
        AROUND.forEach(([dx, dy], d) => {
            const x = tx + dx;
            const y = ty + dy;
            if (taken.has(keyOf(x, y)) || !isFree(x, y)) return;
            const beside = near(x, y);
            const behind = (turn) => {
                const [bx, by] = AROUND[(d + 4 + turn) % 8];
                return taken.has(keyOf(tx + bx, ty + by));
            };
            // Straight on is best, a slight bend is good, and filling a hole comes last
            let worth = rng() * 1.4 - 0.9 * (beside - 1);
            if (isEnd && !isSide) worth += 2 + (behind(0) ? 1 : 0) + (behind(1) || behind(7) ? 0.6 : 0);
            if (!isEnd && isSide && beside <= 2) worth += 2.5;
            if (worth > most) {
                most = worth;
                best = { tx: x, ty: y, steps: steps + 1 };
            }
        });
    }
    return best;
}
