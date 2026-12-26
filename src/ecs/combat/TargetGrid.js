import { HealthComponent, TransformComponent } from "../Component.js";
import { distanceToEdge, halfSize, sideOf } from "./targeting.js";

const CELL = 256; // pixels; a little over five tiles

const cellOf = (value) => Math.floor(value / CELL);
const keyOf = (cx, cy) => cy * 65536 + cx;

/**
 * Everything that belongs to a faction and can be damaged, sorted by faction and
 * then into squares of the map, so looking for a target reads only the enemies
 * in the squares in range instead of every entity.
 *
 * Built once per step: nothing moves while the system that uses it runs.
 */
export class TargetGrid {
    constructor(entities) {
        this.sides = new Map(); // faction -> squares of the map -> targets
        this.size = 0;
        this.largestHalf = 0; // a building's edge can be in range when its centre is not
        for (const entity of entities) {
            if (!entity.active || !entity.hasComponent(HealthComponent)) continue;
            const transform = entity.getComponent(TransformComponent);
            const side = sideOf(entity);
            if (!transform || side === null) continue;
            const { x, y } = transform;
            const target = { entity, x, y, order: this.size++, ...halfSize(entity) };
            this.largestHalf = Math.max(this.largestHalf, target.halfW, target.halfH);
            if (!this.sides.has(side)) this.sides.set(side, new Map());
            const cells = this.sides.get(side);
            const key = keyOf(cellOf(x), cellOf(y));
            const cell = cells.get(key);
            if (cell) cell.push(target);
            else cells.set(key, [target]);
        }
    }

    /**
     * The enemy of `side` within `range` of a point with the lowest cost, or
     * null. On a tie the newest one wins.
     *
     * @param {(entity: Entity, distance: number) => number} costOf - Infinity
     *   rules an entity out; by default the nearest one wins
     */
    bestEnemy(side, x, y, range, costOf = (entity, distance) => distance) {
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
        for (const [other, cells] of this.sides) {
            if (side === null || other === side) continue;
            if ((x1 - x0 + 1) * (y1 - y0 + 1) > cells.size) {
                for (const cell of cells.values()) look(cell);
                continue;
            }
            for (let cy = y0; cy <= y1; cy++) {
                for (let cx = x0; cx <= x1; cx++) {
                    const cell = cells.get(keyOf(cx, cy));
                    if (cell) look(cell);
                }
            }
        }
        return best ? best.entity : null;
    }
}
