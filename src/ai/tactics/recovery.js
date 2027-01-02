/**
 * How a computer player's hurt units get out of a fight and are mended (AI60).
 *
 * - `coverPlace`: a wounded unit gets behind its comrades instead of running home alone.
 * - `refugePlace`: where the wounded at home go, behind the headquarters.
 * - `RepairQueue`: between attacks hurt vehicles go to the repair bay, a few at a time.
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

/** Comrades this near cover a wounded unit, if there are so many: it gets behind them, this far. */
const COVER_REACH_TILES = 14;
const COVER_LEAST = 2;
const BEHIND_TILES = 4;
/** The refuge is this far behind the headquarters, or nearer where the land doesn't allow it. */
const REFUGE_TILES = [7, 5, 4];
/** Vehicles with less than this share of their health go to a repair bay, so many at a time and for so long at most. */
const REPAIR_BELOW = 0.7;
const REPAIRED_FROM = 0.95;
const MOST_IN_REPAIR = 4;
const REPAIR_MS = 90000;
/** One that wasn't mended in that time, for want of steel for example, fights on so long before it tries again. */
const REPAIR_AGAIN_MS = 120000;
/** What a repair bay can mend. */
const MENDED_CLASSES = ["tracked", "wheeled"];

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middleOf = (list) => ({
    x: list.reduce((sum, { x }) => sum + x, 0) / list.length,
    y: list.reduce((sum, { y }) => sum + y, 0) / list.length
});
/** From `place` so far on, away from `other`. */
const awayFrom = (place, other, length) => {
    const way = Math.max(1, distance(place, other));
    return { x: place.x + ((place.x - other.x) / way) * length, y: place.y + ((place.y - other.y) / way) * length };
};
const isOpen = ({ x, y }, tileMap) => tileMap.isPassable(Math.floor(x / tileMap.tileSize), Math.floor(y / tileMap.tileSize), "tracked");

/**
 * Behind the comrades around a wounded unit, seen from the enemies near it, or null when it is on its own.
 * `wounded` holds the ids of those who are getting out of the fire themselves.
 */
export function coverPlace(unit, { units, enemyUnits, wounded, tileMap }) {
    const { tileSize } = tileMap;
    const isNear = (other) => distance(unit, other) <= COVER_REACH_TILES * tileSize;
    const enemies = enemyUnits.filter((enemy) => enemy.canAttack !== false && isNear(enemy));
    if (enemies.length === 0) return null;
    const comrades = units.filter((other) => other.id !== unit.id && !other.panicking && !wounded.has(other.id) && isNear(other));
    if (comrades.length < COVER_LEAST) return null;
    const behind = awayFrom(middleOf(comrades), middleOf(enemies), BEHIND_TILES * tileSize);
    // Whole steps, or the order would change with every step of the others
    const step = 2 * tileSize;
    const place = { x: (Math.floor(behind.x / step) + 0.5) * step, y: (Math.floor(behind.y / step) + 0.5) * step };
    return isOpen(place, tileMap) ? place : null;
}

/** Behind the headquarters, seen from where the army gathers and the enemy comes from. */
export function refugePlace(headquarters, rallyPoint, tileMap) {
    const places = REFUGE_TILES.map((tiles) => awayFrom(headquarters, rallyPoint, tiles * tileMap.tileSize));
    return places.find((place) => isOpen(place, tileMap)) ?? { x: headquarters.x, y: headquarters.y };
}

/** Which vehicles are on their way to the repair bay or in it. */
export class RepairQueue {
    constructor() {
        this.sinceById = new Map();
    }

    /**
     * `units` are those at hand, `mayGo(id)` those of them that aren't needed elsewhere. Returns `sent`, who goes
     * to the `bay` now, and `away`, everyone who is there or on the way.
     */
    update({ units, bay, mayGo, simTimeMs }) {
        const unitById = new Map(units.map((unit) => [unit.id, unit]));
        for (const [id, sinceMs] of this.sinceById) {
            const unit = unitById.get(id);
            const isMended = unit && unit.health >= unit.maxHealth * REPAIRED_FROM;
            if (!bay || !unit || isMended || simTimeMs - sinceMs >= REPAIR_MS + REPAIR_AGAIN_MS) this.sinceById.delete(id);
        }
        const isAway = (id) => simTimeMs - (this.sinceById.get(id) ?? -Infinity) < REPAIR_MS;
        const places = bay ? Math.max(0, MOST_IN_REPAIR - [...this.sinceById.keys()].filter(isAway).length) : 0;
        const sent = units
            .filter(({ id, health, maxHealth, movementClass }) => !this.sinceById.has(id)
                && MENDED_CLASSES.includes(movementClass) && health < maxHealth * REPAIR_BELOW && mayGo(id))
            .sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth || a.id - b.id)
            .slice(0, places)
            .map(({ id }) => id);
        for (const id of sent) this.sinceById.set(id, simTimeMs);
        return { sent, away: new Set([...this.sinceById.keys()].filter(isAway)) };
    }
}
