import { HealthComponent, TransformComponent } from "../Component.js";
import { distanceToEdge, halfSize } from "./targeting.js";

const CELL = 256; // pixels; a little over five tiles

const cellOf = (value) => Math.floor(value / CELL);
const keyOf = (cx, cy) => cy * 65536 + cx;

/**
 * Everything that can be damaged, sorted into squares of the map, so looking
 * for a target reads only the squares in range instead of every entity.
 *
 * Built once per combat step: nothing moves while the combat system runs.
 */
export class TargetGrid {
    constructor(entities) {
        this.cells = new Map();
        this.size = 0;
        this.largestHalf = 0; // a building's edge can be in range when its centre is not
        for (const entity of entities) {
            if (!entity.active || !entity.hasComponent(HealthComponent)) continue;
            const transform = entity.getComponent(TransformComponent);
            if (!transform) continue;
            const { x, y } = transform;
            const key = keyOf(cellOf(x), cellOf(y));
            const target = { entity, x, y, order: this.size++, ...halfSize(entity) };
            this.largestHalf = Math.max(this.largestHalf, target.halfW, target.halfH);
            const cell = this.cells.get(key);
            if (cell) cell.push(target);
            else this.cells.set(key, [target]);
        }
    }

    /**
     * The entity within `range` of a point with the lowest cost, or null. On a
     * tie the newest one wins.
     *
     * @param {(entity: Entity, distance: number) => number} costOf - Infinity
     *   rules an entity out; by default the nearest one wins
     */
    best(x, y, range, costOf = (entity, distance) => distance) {
        let best = null;
        let bestCost = Infinity;
        const look = (cell) => {
            for (const target of cell) {
                if (!target.entity.active) continue;
                const distance = distanceToEdge(x, y, target);
                if (distance > range) continue;
                const cost = costOf(target.entity, distance);
                if (cost === Infinity || cost > bestCost) continue;
                if (cost === bestCost && target.order < best.order) continue;
                best = target;
                bestCost = cost;
            }
        };

        const reach = range + this.largestHalf;
        const x0 = cellOf(x - reach);
        const x1 = cellOf(x + reach);
        const y0 = cellOf(y - reach);
        const y1 = cellOf(y + reach);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > this.cells.size) {
            for (const cell of this.cells.values()) look(cell);
        } else {
            for (let cy = y0; cy <= y1; cy++) {
                for (let cx = x0; cx <= x1; cx++) {
                    const cell = this.cells.get(keyOf(cx, cy));
                    if (cell) look(cell);
                }
            }
        }
        return best ? best.entity : null;
    }
}
