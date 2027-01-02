/**
 * Where live crystals stand, for the routes of soldiers (U87). Crystals make them sick (EC09), so they walk round
 * a field if they can. Crystals grow onto any ground and get used up, so the terrain alone doesn't tell.
 *
 * `map.crystalMask` holds 1 on each tile with a live crystal and 2 on those around it. NavMap reads it for movement class "infantry".
 * It follows from the crystals in the world, so nothing of it is saved.
 */

/** Tiles of the same block are refreshed together: changes to one field come close to each other. */
const BLOCK_SHIFT = 4;

/** 1 on a crystal, 2 beside one, 0 elsewhere. */
function markAt(crystalTiles, tx, ty) {
    if (crystalTiles.has(ty * 65536 + tx)) return 1;
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) if (crystalTiles.has((ty + dy) * 65536 + tx + dx)) return 2;
    }
    return 0;
}

/** Bring the mask in line with `crystals` (keys are ty * 65536 + tx). Returns how many tiles changed. */
export function markCrystalGround(nav, crystals) {
    const map = nav?.map;
    if (!map) return 0;
    map.crystalMask ??= new Uint8Array(map.width * map.height);
    map.crystalTiles ??= new Set();
    const { crystalMask, crystalTiles, width, height } = map;
    const changed = [];
    for (const key of crystals.keys()) {
        if (!crystalTiles.has(key)) changed.push(key);
    }
    if (crystalTiles.size + changed.length !== crystals.size) {
        for (const key of crystalTiles) if (!crystals.has(key)) changed.push(key);
    }
    if (changed.length === 0) return 0;

    for (const key of changed) {
        if (crystals.has(key)) crystalTiles.add(key);
        else crystalTiles.delete(key);
    }
    const blocks = new Map();
    const done = new Set();
    for (const key of changed) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const tx = key % 65536 + dx;
                const ty = Math.floor(key / 65536) + dy;
                const index = ty * width + tx;
                if (tx < 0 || ty < 0 || tx >= width || ty >= height || done.has(index)) continue;
                done.add(index);
                const mark = markAt(crystalTiles, tx, ty);
                if (crystalMask[index] === mark) continue;
                crystalMask[index] = mark;
                const block = (ty >> BLOCK_SHIFT) * 4096 + (tx >> BLOCK_SHIFT);
                const box = blocks.get(block);
                if (!box) blocks.set(block, [tx, ty, tx, ty]);
                else blocks.set(block, [Math.min(box[0], tx), Math.min(box[1], ty), Math.max(box[2], tx), Math.max(box[3], ty)]);
            }
        }
    }
    for (const box of blocks.values()) nav.refreshCosts(...box, "infantry");
    return changed.length;
}
