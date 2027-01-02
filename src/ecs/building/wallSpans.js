/**
 * A stretch of wall from one post to the next (B06, B35, docs/gameplay/walls-and-gates.md): the two ends and every plain
 * section between them, in one go. Pure planning, which the preview and the order share, so what shows is what gets built.
 */

import { WALL_DIRECTIONS } from "../../data/wallShapes.js";

export const MAX_WALL_SPAN_TILES = 8;

export const WALL_REASONS = Object.freeze({
    OK: "ok",
    NOT_STRAIGHT: "Walls run straight or slanted at 45 degrees.",
    TOO_LONG: "Too far for one stretch of wall. Put a corner, gate or gun in between.",
    NO_START: "The end of that wall is gone.",
    NOTHING_TO_BUILD: "The wall is already there.",
    BLOCKED: "blocked"
});

/** The tiles of a footprint. */
function* tilesOf({ tx, ty, width = 1, height = 1 }) {
    for (let y = ty; y < ty + height; y++) for (let x = tx; x < tx + width; x++) yield { tx: x, ty: y };
}

/**
 * The straight or 45 degree way from a piece to a tile, without both ends, or null if there is none.
 * A gate only lets a wall out at its two ends; of a big gun the nearest tile counts.
 *
 * @returns {{tx: number, ty: number}[] | null}
 */
export function wayBetween(piece, target) {
    let best = null;
    for (const from of tilesOf(piece)) {
        const dx = target.tx - from.tx;
        const dy = target.ty - from.ty;
        if (dx === 0 && dy === 0) return null;
        if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) continue;
        if (piece.kind === "gate" && (piece.width >= piece.height ? dy !== 0 : dx !== 0)) continue;
        const steps = Math.max(Math.abs(dx), Math.abs(dy));
        if (best && steps - 1 >= best.length) continue;
        best = Array.from({ length: steps - 1 }, (_, i) => ({ tx: from.tx + Math.sign(dx) * (i + 1), ty: from.ty + Math.sign(dy) * (i + 1) }));
    }
    return best;
}

/** The tile nearest to where the pointer is that a wall from `piece` can reach: on one of the eight ways, and not too far. */
export function snapToWay(piece, tx, ty, maxTiles = MAX_WALL_SPAN_TILES) {
    const inside = [...tilesOf(piece)].some((tile) => tile.tx === tx && tile.ty === ty);
    if (inside) return { tx, ty };
    let best = null;
    for (const from of tilesOf(piece)) {
        for (const { dx, dy } of WALL_DIRECTIONS) {
            if (piece.kind === "gate" && (piece.width >= piece.height ? dy !== 0 : dx !== 0)) continue;
            const along = ((tx - from.tx) * dx + (ty - from.ty) * dy) / (dx * dx + dy * dy);
            const steps = Math.min(maxTiles + 1, Math.max(1, Math.round(along)));
            const spot = { tx: from.tx + dx * steps, ty: from.ty + dy * steps };
            if ([...tilesOf(piece)].some((tile) => tile.tx === spot.tx && tile.ty === spot.ty)) continue;
            const away = Math.hypot(spot.tx - tx, spot.ty - ty);
            if (!best || away < best.away - 1e-9) best = { ...spot, away };
        }
    }
    return best ? { tx: best.tx, ty: best.ty } : { tx, ty };
}

/**
 * The one post that a new piece of wall joins by itself: the nearest in reach with a clear way. With two at the same
 * distance there is none, because the game doesn't guess. None either where the piece already touches a wall.
 *
 * @param {(tiles: {tx: number, ty: number}[]) => boolean} isClear
 */
export function closestPost(grid, family, target, { maxTiles = MAX_WALL_SPAN_TILES, isClear = () => true } = {}) {
    if (grid.maskAt(family, target.tx, target.ty) !== 0) return null;
    const reach = [...grid.pieces()].filter((piece) => grid.isPost(piece, family))
        .map((piece) => ({ piece, way: wayBetween(piece, target) }))
        .filter(({ way }) => way && way.length <= maxTiles)
        .sort((a, b) => a.way.length - b.way.length || a.piece.ty - b.piece.ty || a.piece.tx - b.piece.tx);
    const clear = [];
    for (const candidate of reach) {
        if (clear.length > 0 && candidate.way.length > clear[0].way.length) break;
        if (isClear(candidate.way)) clear.push(candidate);
    }
    return clear.length === 1 ? clear[0].piece : null;
}

/**
 * @param {object} options
 * @param {import("./wallLinks.js").WallGrid} options.grid
 * @param {string} options.family
 * @param {{tx: number, ty: number}} options.target the new end
 * @param {object|null} [options.from] the piece it starts from
 * @param {(tx: number, ty: number, index: number) => {valid: boolean}} options.check whether a piece may stand there
 * @returns {{valid: boolean, reason: string, pieces: {tx: number, ty: number, role: "section"|"post", isNew: boolean, check: object|null}[], length: number}}
 */
export function planWallSpan({ grid, family, target, from = null, check, maxTiles = MAX_WALL_SPAN_TILES }) {
    const way = from ? wayBetween(from, target) : [];
    if (!way) {
        return { valid: false, reason: WALL_REASONS.NOT_STRAIGHT, length: 0, pieces: [{ ...target, role: "post", isNew: true, check: check(target.tx, target.ty, 0) }] };
    }
    const places = [...way.map((tile) => ({ ...tile, role: "section" })), { ...target, role: "post" }];
    const pieces = places.map((place, index) => {
        const standing = grid.at(place.tx, place.ty);
        const isOwn = standing && (place.role === "post" ? standing.kind === "gun" || standing.family === family : standing.kind === "wall" && standing.family === family);
        return { tx: place.tx, ty: place.ty, role: place.role, isNew: !isOwn, check: isOwn ? null : check(place.tx, place.ty, index) };
    });
    const result = { pieces, length: way.length };
    if (way.length > maxTiles) return { ...result, valid: false, reason: WALL_REASONS.TOO_LONG };
    const bad = pieces.find((piece) => piece.check && !piece.check.valid);
    if (bad) return { ...result, valid: false, reason: bad.check.message ?? bad.check.reason };
    if (!pieces.some(({ isNew }) => isNew)) return { ...result, valid: false, reason: WALL_REASONS.NOTHING_TO_BUILD };
    return { ...result, valid: true, reason: WALL_REASONS.OK };
}
