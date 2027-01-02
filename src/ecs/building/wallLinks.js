/**
 * Which pieces of wall on the map belong together (B06, docs/gameplay/walls-and-gates.md).
 *
 * A wall joins its own kind, the gate of that kind, and the guns that may stand in a wall, all of the same side. Nothing
 * of this is saved: it follows from what stands where, so a gap shot into a wall turns the pieces beside it into ends.
 */

import { wallMask, wallShapeIndex, isStraightWall } from "../../data/wallShapes.js";
import { extractFriendlyBuildingFootprints } from "./placementRules.js";

const wallCache = new WeakMap(); // definitions -> Map of `id:faction` -> what it is in a wall

function lookUp(id, faction, buildingDefs) {
    const def = buildingDefs.get(id);
    if (!def) return null;
    const { wallFamily, isGate, wallAnchor } = def.effects ?? {};
    if (isGate && wallFamily) return { kind: "gate", family: wallFamily };
    if (wallAnchor) return { kind: "gun", family: null };
    if (wallFamily) return { kind: "wall", family: wallFamily };
    if (id !== "wall") return null;
    // The plain wall stands in for the faction's own one
    for (const own of buildingDefs.values()) {
        if (own.covers === "wall" && own.factions?.includes(faction) && own.effects?.wallFamily) return { kind: "wall", family: own.effects.wallFamily };
    }
    return { kind: "wall", family: "wall" };
}

/** `{ kind: "wall" | "gate" | "gun", family }` of a building type, or null for one that has nothing to do with walls. */
export function wallPieceOf(id, faction, buildingDefs) {
    if (!buildingDefs?.get) return null;
    if (!wallCache.has(buildingDefs)) wallCache.set(buildingDefs, new Map());
    const known = wallCache.get(buildingDefs);
    const key = `${id}:${faction}`;
    if (!known.has(key)) known.set(key, lookUp(id, faction, buildingDefs));
    return known.get(key);
}

const keyOf = (tx, ty) => `${tx},${ty}`;

/** Everything of one side that a wall can join, by tile. */
export class WallGrid {
    constructor() {
        this.tiles = new Map();
    }

    /** @param {{kind: string, family: string|null, tx: number, ty: number, width?: number, height?: number}} piece */
    add(piece) {
        const { tx, ty, width = 1, height = 1 } = piece;
        for (let y = ty; y < ty + height; y++) {
            for (let x = tx; x < tx + width; x++) this.tiles.set(keyOf(x, y), { width: 1, height: 1, ...piece });
        }
    }

    at(tx, ty) {
        return this.tiles.get(keyOf(tx, ty)) ?? null;
    }

    /** Whether a wall of `family` can leave the piece on `tx, ty` towards `dx, dy`. A gate only joins at its two ends. */
    joins(family, tx, ty, dx, dy) {
        const piece = this.at(tx, ty);
        if (!piece) return false;
        if (piece.kind === "gun") return true;
        if (piece.family !== family) return false;
        if (piece.kind !== "gate") return true;
        return piece.width >= piece.height ? dy === 0 : dx === 0;
    }

    /** The links of a wall of `family` on `tx, ty`, whether it stands there yet or not. */
    maskAt(family, tx, ty) {
        return wallMask((dx, dy) => this.joins(family, tx + dx, ty + dy, dx, dy));
    }

    shapeAt(family, tx, ty) {
        return wallShapeIndex(this.maskAt(family, tx, ty));
    }

    /** A gate, a gun, or a wall with a post: what the next stretch of wall can start from. */
    isPost(piece, family) {
        if (!piece) return false;
        if (piece.kind === "gun") return true;
        if (piece.family !== family) return false;
        return piece.kind === "gate" || !isStraightWall(this.maskAt(family, piece.tx, piece.ty));
    }

    *pieces() {
        const seen = new Set();
        for (const piece of this.tiles.values()) {
            const key = keyOf(piece.tx, piece.ty);
            if (seen.has(key)) continue;
            seen.add(key);
            yield piece;
        }
    }
}

/** The grid of one side. `entities` may leave out what the player doesn't know of. */
export function wallGridOf(entities, { side, faction = side, buildingDefs, tileSize }) {
    const grid = new WallGrid();
    for (const { id, buildingType, tx, ty, width, height } of extractFriendlyBuildingFootprints(entities, side, tileSize, buildingDefs)) {
        const piece = wallPieceOf(buildingType, faction, buildingDefs);
        if (piece) grid.add({ ...piece, id, tx, ty, width, height });
    }
    return grid;
}
