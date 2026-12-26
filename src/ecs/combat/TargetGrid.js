import { HealthComponent, TransformComponent } from "../Component.js";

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
        for (const entity of entities) {
            if (!entity.active || !entity.hasComponent(HealthComponent)) continue;
            const transform = entity.getComponent(TransformComponent);
            if (!transform) continue;
            const { x, y } = transform;
            const key = keyOf(cellOf(x), cellOf(y));
            const target = { entity, x, y, order: this.size++ };
            const cell = this.cells.get(key);
            if (cell) cell.push(target);
            else this.cells.set(key, [target]);
        }
    }

    /** The nearest entity within `range` of a point, or null. On a tie the newest one wins. */
    nearest(x, y, range, except = null) {
        let best = null;
        let bestDistance = range;
        const look = (cell) => {
            for (const target of cell) {
                if (target.entity === except || !target.entity.active) continue;
                const dx = target.x - x;
                const dy = target.y - y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance > bestDistance) continue;
                if (best && distance === bestDistance && target.order < best.order) continue;
                best = target;
                bestDistance = distance;
            }
        };

        const x0 = cellOf(x - range);
        const x1 = cellOf(x + range);
        const y0 = cellOf(y - range);
        const y1 = cellOf(y + range);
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
