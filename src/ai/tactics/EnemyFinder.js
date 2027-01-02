/**
 * How a computer player finds the enemy without looking through the fog (AI18):
 * it remembers buildings it has seen, and sends one unit to look at the starts of
 * the map, then at ground it has never seen. When that unit does not come back,
 * the army goes to the start it was sent to: somebody there shot it.
 *
 * Units are remembered where they were last seen, for a few minutes and less and
 * less surely (AI42). Where something was and is no more, the army looks around in
 * rings that grow wider before it goes home.
 *
 * Pure deterministic module: no DOM, PIXI, clock or Math.random.
 */

/** Unseen ground is looked at in squares of this many tiles. */
const SWEEP_TILES = 24;
/** A scout that got nowhere is sent again after this long. */
const RESEND_MS = 30000;
/** How long the place of a fallen building is still worth going to: long enough for the slowest to arrive. */
const LEAD_MS = 90000;
/** A scout sees at least this far, and this much farther than it shoots, in tiles. */
const SCOUT_SIGHT_TILES = 11;
const SCOUT_MARGIN_TILES = 3;

/** How much ground a unit looks over in a while: one that sees far and drives fast. */
const scoutWorth = ({ speed, sightTiles = 1 }) => speed * sightTiles;

/**
 * Where a wave's scout goes: `{ id, x, y }` in pixels, or null if `units` has no scout, or nothing else.
 * It stops where it just sees `target`, so that the guns behind it can use their whole range.
 */
export function scoutAhead(units, target, tileSize) {
    const eyes = units.filter(({ sightTiles = 0, range = 0, speed, movementClass }) => sightTiles >= SCOUT_SIGHT_TILES
        && sightTiles - range / tileSize >= SCOUT_MARGIN_TILES && movementClass !== "air" && speed > 0);
    if (eyes.length === 0 || eyes.length === units.length) return null;
    const { id, x, y, sightTiles } = eyes.reduce((best, unit) => (scoutWorth(unit) > scoutWorth(best) ? unit : best));
    const dx = target.x - x;
    const dy = target.y - y;
    const distance = Math.hypot(dx, dy);
    const share = Math.max(0, distance - (sightTiles - 1) * tileSize) / (distance || 1);
    return { id, x: x + dx * share, y: y + dy * share };
}

/** How long a unit out of sight is remembered. Its worth as a target fades to nothing until then. */
export const UNIT_MEMORY_MS = 240000;
/** The search around a lost trail: rings this many tiles apart, this many of them. */
const RING_TILES = 5;
const RINGS = 7;
/** A place of the search that can't be reached in this long is left out. */
const SEARCH_STEP_MS = 25000;
/** A start that no scout got to in this long is somewhere for the army as well: enough for a drive across the largest map. */
const NO_NEWS_MS = 480000;
/** With one start left there is only one place where they can be. */
const NO_NEWS_ONE_START_MS = 300000;

export class EnemyFinder {
    /** @param {{x: number, y: number}[]} starts - starting places of the map in tiles, which every player knows */
    constructor({ starts = [], tileSize = 48, typeOf = (id) => id } = {}) {
        this.typeOf = typeOf; // building id -> the kind that attack values are given for
        this.starts = starts.map(({ x, y }) => ({ x, y }));
        this.tileSize = tileSize;
        this.buildings = new Map(); // id -> the last snapshot
        this.units = new Map(); // id -> the last snapshot, with `seenAtMs`
        this.leads = []; // where something stood: more of them may be near
        this.search = null; // { x, y, step, sinceMs }: the rings around the last lead that are being looked at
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
        for (const thing of [...this.buildings.values(), ...this.units.values(), ...this.leads, ...(this.search ? [this.search] : [])]) {
            thing.x += shift.dx * this.tileSize;
            thing.y += shift.dy * this.tileSize;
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
            const { id, itemId, x, y, health, maxHealth, strength = 1, range = 0, canAttack = false, isFlying = false } = target;
            if (isFlying) continue; // long gone by the time anyone gets there
            inSight.add(id);
            const seen = { id, itemId, x, y, health, maxHealth, strength, range, canAttack };
            if (target.isBuilding) this.buildings.set(id, { ...seen, type: this.typeOf(itemId), isBuilding: true });
            else this.units.set(id, { ...seen, seenAtMs: simTimeMs });
        }
        const isGone = ({ id, x, y }) => !inSight.has(id) && isVisible(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
        for (const known of [this.buildings, this.units]) {
            for (const [id, thing] of known) {
                if (!isGone(thing)) continue; // else it looks at the place, and nothing is there
                known.delete(id);
                const { x, y } = thing;
                this.leads.push({ id: `near-${id}`, type: "unit", x, y, health: 1, maxHealth: 1, untilMs: simTimeMs + LEAD_MS });
            }
        }
        for (const [id, { seenAtMs }] of this.units) if (simTimeMs - seenAtMs >= UNIT_MEMORY_MS) this.units.delete(id);
        this.leads = this.leads.filter(({ untilMs }) => simTimeMs < untilMs);
    }

    /** Armed enemies this side knows of, in sight or remembered: units as well as guns. */
    fighters() {
        return [...this.units.values(), ...this.buildings.values()].filter(({ canAttack }) => canAttack);
    }

    /** Where the enemy is likely to come from, in pixels, or null: a building of theirs, or a start still to be looked at. */
    enemyPlace() {
        const [building] = this.buildings.values();
        if (building) return { x: building.x, y: building.y };
        const start = this.suspect ?? this.sentTo;
        return start && { x: (start.x + 0.5) * this.tileSize, y: (start.y + 0.5) * this.tileSize };
    }

    /**
     * The next place to look at around the last lead, or null once every ring was looked at.
     * @param {(tx: number, ty: number) => boolean} isVisible
     * @param {(tx: number, ty: number) => boolean} canStand - whether the army can get there
     */
    searchPlace(isVisible, canStand, simTimeMs, bounds = null) {
        const lead = this.leads[this.leads.length - 1];
        if (!this.search && lead) this.search = { x: lead.x, y: lead.y, step: 0, sinceMs: simTimeMs };
        const { search, tileSize } = this;
        if (!search) return null;
        if (simTimeMs - search.sinceMs >= SEARCH_STEP_MS) {
            search.step++;
            search.sinceMs = simTimeMs;
        }
        for (let first = 0, ring = 0; ring <= RINGS; ring++) {
            const places = Math.max(1, ring * 6);
            for (; search.step < first + places; search.step++, search.sinceMs = simTimeMs) {
                const angle = ((search.step - first) / places) * 2 * Math.PI;
                let tx = Math.floor(search.x / tileSize + Math.cos(angle) * ring * RING_TILES);
                let ty = Math.floor(search.y / tileSize + Math.sin(angle) * ring * RING_TILES);
                if (bounds) {
                    tx = Math.max(1, Math.min(bounds.width - 2, tx));
                    ty = Math.max(1, Math.min(bounds.height - 2, ty));
                }
                if (!canStand(tx, ty)) {
                    const sx0 = Math.floor(search.x / tileSize);
                    const sy0 = Math.floor(search.y / tileSize);
                    const steps = Math.max(Math.abs(tx - sx0), Math.abs(ty - sy0));
                    let snapped = null;
                    for (let k = steps - 1; k >= 1; k--) {
                        const nx = Math.round(sx0 + ((tx - sx0) * k) / steps);
                        const ny = Math.round(sy0 + ((ty - sy0) * k) / steps);
                        if (canStand(nx, ny) && !isVisible(nx, ny)) {
                            snapped = [nx, ny];
                            break;
                        }
                    }
                    if (!snapped) continue;
                    [tx, ty] = snapped;
                } else if (isVisible(tx, ty)) {
                    continue;
                }
                return { id: `search-${tx},${ty}`, type: "unit", x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize, health: 1, maxHealth: 1 };
            }
            first += places;
        }
        const { x: sx, y: sy } = search;
        this.search = null;
        this.leads = this.leads.filter((l) => Math.hypot(l.x - sx, l.y - sy) > RING_TILES * tileSize);
        return this.leads.length > 0 ? this.searchPlace(isVisible, canStand, simTimeMs, bounds) : null;
    }

    /**
     * Everything worth an attack: what is in sight, what is remembered, and without any building the start
     * that no scout came back from. Only without all of those the places where something stood.
     */
    targets(seenTargets, isExplored = () => true, simTimeMs = 0) {
        const seen = new Set(seenTargets.map(({ id }) => id));
        const inSight = seenTargets.map((target) => (target.isBuilding ? { ...target, type: this.typeOf(target.itemId) } : target));
        const remembered = (things) => [...things.values()].filter(({ id }) => !seen.has(id)).sort((a, b) => a.id - b.id);
        const known = [
            ...inSight,
            ...remembered(this.buildings),
            ...remembered(this.units).map((unit) => ({ ...unit, type: unit.itemId, certainty: 1 - (simTimeMs - unit.seenAtMs) / UNIT_MEMORY_MS }))
        ];
        const { suspect, tileSize } = this;
        if (suspect && !isExplored(suspect.x, suspect.y) && !known.some(({ isBuilding }) => isBuilding)) {
            const x = (suspect.x + 0.5) * tileSize;
            const y = (suspect.y + 0.5) * tileSize;
            known.push({ id: `start-${suspect.x},${suspect.y}`, type: "hq", x, y, health: 1, maxHealth: 1, isBuilding: true });
        }
        if (known.length === 0) return [...this.leads];
        this.search = null;
        return known;
    }

    /**
     * The scout while nobody knows where the enemy is and it drives to one of the
     * starts: that is worth nearly a whole tank. Who only sweeps the rest of the
     * map turns back in time like everybody else.
     */
    get committedScoutId() {
        const isToStart = this.starts.some(({ x, y }) => x === this.sentTo?.x && y === this.sentTo?.y);
        return this.buildings.size === 0 && isToStart ? this.scoutId : null;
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
        const patienceMs = this.starts.filter(({ x, y }) => !isExplored(x, y)).length === 1 ? NO_NEWS_ONE_START_MS : NO_NEWS_MS;
        if (isStart && ((this.scoutId !== null && isLost(this.scoutId)) || simTimeMs - this.firstSentAtMs >= patienceMs)) {
            this.suspect = { ...goal };
        }
        const scout = units.find(({ id }) => id === this.scoutId)
            ?? units.reduce((best, unit) => (scoutWorth(unit) > scoutWorth(best) ? unit : best));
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
