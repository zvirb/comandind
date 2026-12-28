/**
 * How a computer player finds the enemy without looking through the fog (AI18):
 * it remembers buildings it has seen, and sends one unit to look at the starts of
 * the map, then at ground it has never seen. When that unit does not come back,
 * the army goes to the start it was sent to: somebody there shot it.
 *
 * Pure deterministic module: no DOM, PIXI, clock or Math.random.
 */

/** Unseen ground is looked at in squares of this many tiles. */
const SWEEP_TILES = 24;
/** A scout that got nowhere is sent again after this long. */
const RESEND_MS = 30000;
/** How long the place of a fallen building is still worth going to: long enough for the slowest to arrive. */
const LEAD_MS = 90000;
/** A start that no scout got to in this long is somewhere for the army as well: enough for a drive across the largest map. */
const NO_NEWS_MS = 480000;

export class EnemyFinder {
    /** @param {{x: number, y: number}[]} starts - starting places of the map in tiles, which every player knows */
    constructor({ starts = [], tileSize = 48, typeOf = (id) => id } = {}) {
        this.typeOf = typeOf; // building id -> the kind that attack values are given for
        this.starts = starts.map(({ x, y }) => ({ x, y }));
        this.tileSize = tileSize;
        this.buildings = new Map(); // id -> the last snapshot
        this.leads = []; // where buildings stood: more of the base may be near
        this.scoutId = null;
        this.sentTo = null;
        this.sentAtMs = -Infinity;
        this.firstSentAtMs = 0; // when the first unit left for `sentTo`
        this.suspect = null; // the start that no scout came back from, in tiles
    }

    /** The map grew: everything lies `shift` further. */
    shiftPosition(shift) {
        const move = (tile) => { tile.x += shift.dx; tile.y += shift.dy; };
        this.starts.forEach(move);
        if (this.suspect) move(this.suspect);
        for (const building of [...this.buildings.values(), ...this.leads]) {
            building.x += shift.dx * this.tileSize;
            building.y += shift.dy * this.tileSize;
        }
        this.sentTo = null;
    }

    /**
     * @param {object[]} seenTargets - enemies in sight now
     * @param {(tx: number, ty: number) => boolean} isVisible
     */
    remember(seenTargets, isVisible, simTimeMs = 0) {
        const inSight = new Set();
        for (const target of seenTargets) {
            if (!target.isBuilding) continue;
            inSight.add(target.id);
            const { id, itemId, x, y, health, maxHealth } = target;
            this.buildings.set(id, { id, itemId, type: this.typeOf(itemId), x, y, health, maxHealth, isBuilding: true });
        }
        for (const [id, { x, y }] of this.buildings) {
            // Looking at the place, and it is gone
            if (inSight.has(id) || !isVisible(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize))) continue;
            this.buildings.delete(id);
            this.leads.push({ id: `near-${id}`, type: "unit", x, y, health: 1, maxHealth: 1, untilMs: simTimeMs + LEAD_MS });
        }
        this.leads = this.leads.filter(({ untilMs }) => simTimeMs < untilMs);
    }

    /**
     * Everything worth an attack: what is in sight, buildings remembered, and without any building the start
     * that no scout came back from. Only without all of those the places where buildings stood.
     */
    targets(seenTargets, isExplored = () => true) {
        const seen = new Set(seenTargets.map(({ id }) => id));
        const inSight = seenTargets.map((target) => (target.isBuilding ? { ...target, type: this.typeOf(target.itemId) } : target));
        const known = [...inSight, ...[...this.buildings.values()].filter(({ id }) => !seen.has(id)).sort((a, b) => a.id - b.id)];
        const { suspect, tileSize } = this;
        if (suspect && !isExplored(suspect.x, suspect.y) && !known.some(({ isBuilding }) => isBuilding)) {
            const x = (suspect.x + 0.5) * tileSize;
            const y = (suspect.y + 0.5) * tileSize;
            known.push({ id: `start-${suspect.x},${suspect.y}`, type: "hq", x, y, health: 1, maxHealth: 1 });
        }
        return known.length > 0 ? known : [...this.leads];
    }

    /** The nearest place to look at next, in tiles: other starts first, then unseen squares. */
    nextPlace(from, isExplored, { width, height }) {
        const nearest = (places) => places.reduce((best, place) => {
            const distance = Math.hypot(place.x - from.x, place.y - from.y);
            return !best || distance < best.distance ? { ...place, distance } : best;
        }, null);
        const start = nearest(this.starts.filter(({ x, y }) => !isExplored(x, y)));
        if (start) return start;
        const squares = [];
        for (let y = SWEEP_TILES / 2; y < height; y += SWEEP_TILES) {
            for (let x = SWEEP_TILES / 2; x < width; x += SWEEP_TILES) if (!isExplored(x, y)) squares.push({ x, y });
        }
        return nearest(squares);
    }

    /** `{ id, x, y }` in pixels to send a scout there now, or null. */
    scout({ units, simTimeMs, isExplored, size, isLost = () => false }) {
        if (this.buildings.size > 0 || units.length === 0) {
            this.scoutId = null;
            return null;
        }
        const goal = this.sentTo;
        const isStart = goal && !isExplored(goal.x, goal.y) && this.starts.some(({ x, y }) => x === goal.x && y === goal.y);
        if (isStart && ((this.scoutId !== null && isLost(this.scoutId)) || simTimeMs - this.firstSentAtMs >= NO_NEWS_MS)) {
            this.suspect = { ...goal };
        }
        const scout = units.find(({ id }) => id === this.scoutId)
            ?? units.reduce((best, unit) => (unit.speed > best.speed ? unit : best));
        const isNew = scout.id !== this.scoutId;
        const arrived = !this.sentTo || isExplored(this.sentTo.x, this.sentTo.y);
        if (!isNew && !arrived && simTimeMs - this.sentAtMs < RESEND_MS) return null;
        const place = this.nextPlace({ x: scout.x / this.tileSize, y: scout.y / this.tileSize }, isExplored, size);
        if (!place) return null;
        this.scoutId = scout.id;
        if (this.sentTo?.x !== place.x || this.sentTo?.y !== place.y) this.firstSentAtMs = simTimeMs;
        this.sentTo = { x: place.x, y: place.y };
        this.sentAtMs = simTimeMs;
        return { id: scout.id, x: (place.x + 0.5) * this.tileSize, y: (place.y + 0.5) * this.tileSize };
    }
}
