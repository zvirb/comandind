/**
 * Laying a line between two buildings by hand: which building it starts at,
 * the suggested path, and the tiles the player drags it through or puts posts
 * on. Pure state; BaseControls feeds it the mouse and draws the plan.
 */

/** How near, in tiles, the pointer must be to a post or to the path to take hold of it. */
export const GRAB_TILES = 1.2;

const distanceToSegment = (p, a, b) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};

/** From a point to the nearest place on a path of points. */
export function distanceToPath(p, points) {
    return Math.min(...points.slice(1).map((point, i) => distanceToSegment(p, points[i], point)));
}

export class LineTool {
    /** @param {(order: object) => object} plan - BaseBuildingSystem.planLine for the player */
    constructor(kind, plan) {
        this.kind = kind;
        this.planFor = plan;
        this.manual = false;
        this.fromId = null;
        this.toId = null;
        this.via = []; // tiles from the first building to the second
        this.held = null; // index in `via` of the tile being dragged
        this.plan = null;
    }

    get order() {
        const { kind, fromId, toId, via, manual } = this;
        return { kind, fromId, toId, via, manual };
    }

    refresh() {
        this.plan = this.toId === null ? null : this.planFor(this.order);
        return this.plan;
    }

    /** Put every post by hand, or let the game suggest them. Starts the path again. */
    setManual(manual) {
        this.manual = manual;
        this.via = [];
        this.toId = null;
        this.refresh();
    }

    /**
     * The mouse goes down on a building that can end this line (or null), at a point in tiles.
     * @returns {boolean} whether it did something
     */
    press(buildingId, point) {
        if (this.toId === null) {
            if (this.fromId === null || buildingId === this.fromId) {
                this.fromId = buildingId;
                this.via = [];
                return buildingId !== null;
            }
            if (buildingId !== null) {
                this.toId = buildingId;
                this.refresh();
                return true;
            }
            if (!this.manual) return false;
            this.via.push([Math.floor(point.x), Math.floor(point.y)]);
            return true;
        }
        this.held = this.grab(point);
        return this.held !== null;
    }

    /** Take hold of the path near a point: the pinned tile there, or a new one in the right place of the order. */
    grab(point) {
        const near = this.via.findIndex(([tx, ty]) => Math.hypot(tx + 0.5 - point.x, ty + 0.5 - point.y) <= GRAB_TILES);
        if (near >= 0) return near;
        // The plan's points run from the older building to the younger one
        const points = this.fromId < this.toId ? this.plan.points : [...this.plan.points].reverse();
        let best = null;
        for (let i = 1; i < points.length; i++) {
            const distance = distanceToSegment(point, points[i - 1], points[i]);
            if (distance <= GRAB_TILES && (!best || distance < best.distance)) best = { segment: i, distance };
        }
        if (!best) return null;
        // Pinned tiles before that stretch of the path stay before the new one
        const passed = points.slice(0, best.segment);
        const index = this.via.filter(([tx, ty]) => {
            const at = points.reduce((nearest, p, i) => {
                const d = Math.hypot(p.x - tx - 0.5, p.y - ty - 0.5);
                return d < nearest.d ? { i, d } : nearest;
            }, { i: 0, d: Infinity }).i;
            return at < passed.length;
        }).length;
        this.via.splice(index, 0, [Math.floor(point.x), Math.floor(point.y)]);
        this.refresh();
        return index;
    }

    /** The mouse moved. Returns whether the path changed. */
    drag(point) {
        if (this.held === null) return false;
        const tile = [Math.floor(point.x), Math.floor(point.y)];
        const [tx, ty] = this.via[this.held];
        if (tile[0] === tx && tile[1] === ty) return false;
        this.via[this.held] = tile;
        this.refresh();
        return true;
    }

    release() {
        this.held = null;
    }

    /** One step back: the last hand-set tile, then the second building, then the first. Returns false when nothing is left. */
    undo() {
        if (this.via.length > 0) this.via.pop();
        else if (this.toId !== null) this.toId = null;
        else if (this.fromId !== null) this.fromId = null;
        else return false;
        this.refresh();
        return true;
    }

    /** The map grew: move what was picked with it. */
    shiftPosition(shift) {
        this.via = this.via.map(([x, y]) => {
            const moved = shift.tile({ x, y });
            return [moved.x, moved.y];
        });
        this.refresh();
    }
}
