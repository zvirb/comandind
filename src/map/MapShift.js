/**
 * What moved when a map grew (LM02). A wider map, or new ground north or west
 * of the old one, gives every old tile a new number, so everything that stores a position has
 * to move along: buildings, units, orders, rally points, the camera, seen areas.
 *
 * Whatever stores a position has a `shiftPosition(shift)` method that puts its
 * own positions through the helpers below. World.shiftPosition() calls it on
 * every component and system.
 */
export class MapShift {
    constructor({ dx, dy, tileSize, oldWidth, oldHeight, width, height }) {
        /** Tiles the old ground moved by. */
        this.dx = dx;
        this.dy = dy;
        /** The same in world pixels. */
        this.x = dx * tileSize;
        this.y = dy * tileSize;
        this.tileSize = tileSize;
        this.oldWidth = oldWidth;
        this.oldHeight = oldHeight;
        this.width = width;
        this.height = height;
        this.moved = new Map();
    }

    /** Copy of `old`. The same object always gives the same copy, so whatever was shared stays shared. */
    copy(old, make) {
        if (!this.moved.has(old)) this.moved.set(old, make());
        return this.moved.get(old);
    }

    /** Move a world position. Anything without its own x and y (null, `{ targetId }`, an entity) comes back as it is. */
    point(point) {
        if (!point || typeof point.x !== "number" || typeof point.y !== "number") return point;
        return this.copy(point, () => ({ ...point, x: point.x + this.x, y: point.y + this.y }));
    }

    /** Move a list of world positions. */
    path(points) {
        return this.copy(points, () => points.map((point) => this.point(point)));
    }

    /** Move a tile position stored as x and y. */
    tile(tile) {
        return this.copy(tile, () => ({ ...tile, x: tile.x + this.dx, y: tile.y + this.dy }));
    }

    /** Re-index an array with one entry per tile, such as terrain or seen areas. New tiles get `fill`, a value or an array of the new size. */
    tiles(old, fill = 0) {
        const grown = new old.constructor(this.width * this.height);
        if (typeof fill !== "number") grown.set(fill);
        else if (fill !== 0) grown.fill(fill);
        for (let y = 0; y < this.oldHeight; y++) {
            const row = y * this.oldWidth;
            grown.set(old.subarray(row, row + this.oldWidth), this.index(row));
        }
        return grown;
    }

    /** New index of an old tile index. */
    index(old) {
        const x = old % this.oldWidth;
        const y = (old - x) / this.oldWidth;
        return (y + this.dy) * this.width + x + this.dx;
    }
}
