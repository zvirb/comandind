/**
 * Lines that join two places of a network. The `lines` table in rules.json has
 * the kinds: power lines, pipelines, undersea lines and railways. A line joins
 * two buildings; an oil pipe can also start at an unpacked oil rig (`rigs`).
 *
 * A line is a row of small posts. Every post is a building of its own, so it
 * can be shot, and the line carries only while both ends and all posts stand.
 * Ordering a broken line again pays for and puts up the missing posts only.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, Component, TransformComponent } from "../Component.js";
import { canEndLine, hasBuildingCapability } from "../../data/capabilities.js";
import { PLACEMENT_REASONS, evaluateTileBuildability } from "../building/placementRules.js";
import { TERRAIN, TILE_FLAGS } from "../../map/TileMap.js";
import { sideOf } from "../combat/targeting.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { getWorldEntityPools } from "../worldPools.js";

/** From a point to the nearest place between two others. */
export const distanceToSegment = (p, a, b) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};

/** From a point to the nearest place on a path of points. */
export function distanceToPath(p, points) {
    return Math.min(...points.slice(1).map((point, i) => distanceToSegment(p, points[i], point)));
}

export const LINE_REASONS = Object.freeze({
    OK: "ok",
    SAME_END: "same-end",
    WRONG_END: "wrong-end",
    TOO_LONG: "too-long",
    SPAN: "span-too-wide",
    BLOCKED: "line-blocked",
    STANDS: "line-stands",
    TWO_RIGS: "two-rigs"
});

/** How far a post may stand from the straight line when its own tile is taken, in tiles. */
const POST_SHIFT_TILES = 3;

/** One post of a line. `from` and `to` are entity ids, the lower one first; `tiles` is where all its posts stand. */
export class LinePostComponent extends Component {
    constructor(kind = "power-line", from = 0, to = 0, index = 0, tiles = []) {
        super();
        this.kind = kind;
        this.from = from;
        this.to = to;
        this.index = index;
        this.tiles = tiles;
    }

    shiftPosition(shift) {
        this.tiles = this.tiles.map(([x, y]) => {
            const moved = shift.tile({ x, y });
            return [moved.x, moved.y];
        });
    }
}

const isAlive = (entity) => Boolean(entity?.active && !entity.destroyed);

/** Whether this is an oil rig that pumps, so that it stays where it is and a pipe can start at it. */
export const isPumpingRig = (entity, rule) => {
    const rig = isAlive(entity) && entity.getComponent(MobileMineComponent);
    return Boolean(rig && rig.unpacked && rule.rigs?.includes(rig.unitType));
};

/**
 * Every line of a faction with its posts by index, broken or not.
 * @returns {{kind: string, from: number, to: number, tiles: [number, number][], posts: Map<number, object>, stands: boolean}[]}
 */
export function linesOf(world, faction) {
    const lines = new Map();
    for (const entity of getWorldEntityPools(world)?.linePosts ?? world.entities) {
        if (!isAlive(entity)) continue;
        const post = entity.getComponent(LinePostComponent);
        const owner = entity.getComponent(BuildingComponent);
        if (!post || (owner?.playerId ?? owner?.faction) !== faction) continue;
        const key = `${post.kind}:${post.from}:${post.to}`;
        if (!lines.has(key)) {
            lines.set(key, { kind: post.kind, from: post.from, to: post.to, tiles: post.tiles, posts: new Map() });
        }
        lines.get(key).posts.set(post.index, entity);
    }
    for (const line of lines.values()) {
        const ends = [line.from, line.to].map((id) => world.getEntityById(id));
        line.stands = line.posts.size === line.tiles.length
            && ends.every((end) => isAlive(end) && sideOf(end) === faction
                && (end.getComponent(MobileMineComponent)?.unpacked ?? true));
    }
    return [...lines.values()].sort((a, b) => a.from - b.from || a.to - b.to || (a.kind < b.kind ? -1 : 1));
}

/** The pairs of building ids that standing lines of one kind join. */
export function standingLinks(world, faction, kind) {
    return linesOf(world, faction)
        .filter((line) => line.kind === kind && line.stands)
        .map(({ from, to }) => [from, to]);
}

/** The free tile nearest to a point, or null. Ties go to the top left. */
function freeTileNear(ground, px, py, taken) {
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    let best = null;
    for (let ty = cy - POST_SHIFT_TILES; ty <= cy + POST_SHIFT_TILES; ty++) {
        for (let tx = cx - POST_SHIFT_TILES; tx <= cx + POST_SHIFT_TILES; tx++) {
            const distance = Math.hypot(tx + 0.5 - px, ty + 0.5 - py);
            if (distance > POST_SHIFT_TILES || (best && distance >= best.distance)) continue;
            if (taken.has(`${tx},${ty}`) || !ground.free(tx, ty)) continue;
            best = { tx, ty, distance };
        }
    }
    return best;
}

/** Points between two anchors, evenly spread so that neighbours are about `every` tiles apart. */
function between(p, q, every) {
    const steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / every));
    return Array.from({ length: steps - 1 }, (_, i) => {
        const t = (i + 1) / steps;
        return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    });
}

/** Steps to the eight tiles around one, straight ones first. */
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
/** A tile without ground for a post costs this much more, so that a route only bridges what it must. */
const BRIDGE_COST = 2;

/**
 * The shortest way round what is in between: tiles from one point to another,
 * where stretches without ground for a post stay under `maxSpan`.
 * @returns {{x: number, y: number}[]} points in the middle of tiles where a post can stand, or an empty list
 */
function route(ground, p, q, rule, maxTiles) {
    const [sx, sy, gx, gy] = [p.x, p.y, q.x, q.y].map(Math.floor);
    const gapSteps = Math.max(1, Math.ceil(rule.maxSpan));
    const estimate = (x, y) => Math.hypot(gx - x, gy - y);
    // Every tile can be reached with a longer or shorter gap behind it, and a shorter gap may be worth a longer way
    const best = new Map();
    const heap = new Heap();
    heap.push({ x: sx, y: sy, gap: 0, cost: 0, length: 0, rank: estimate(sx, sy), from: null });
    while (heap.size > 0) {
        const at = heap.pop();
        if (at.x === gx && at.y === gy) {
            const points = [];
            for (let step = at.from; step?.from; step = step.from) {
                if (step.gap === 0) points.push({ x: step.x + 0.5, y: step.y + 0.5 });
            }
            return points.reverse();
        }
        const known = best.get(`${at.x},${at.y}`);
        if (known !== undefined && known <= at.gap) continue;
        best.set(`${at.x},${at.y}`, at.gap);
        for (const [dx, dy] of STEPS) {
            const [x, y] = [at.x + dx, at.y + dy];
            const step = dx && dy ? Math.SQRT2 : 1;
            const length = at.length + step;
            if (length + estimate(x, y) > maxTiles || ground.walled(x, y)) continue;
            const isGoal = x === gx && y === gy;
            const gap = ground.free(x, y) ? 0 : at.gap + step;
            if (gap >= gapSteps && !isGoal) continue;
            const cost = at.cost + step * (gap > 0 ? BRIDGE_COST : 1);
            heap.push({ x, y, gap, cost, length, rank: cost + estimate(x, y), from: at });
        }
    }
    return [];
}

/** A binary heap by `rank`; between equal ranks the older entry comes first, so that routes never depend on chance. */
class Heap {
    constructor() {
        this.items = [];
        this.count = 0;
    }

    get size() {
        return this.items.length;
    }

    less(i, j) {
        const [a, b] = [this.items[i], this.items[j]];
        return a.rank < b.rank || (a.rank === b.rank && a.order < b.order);
    }

    swap(i, j) {
        [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
    }

    push(item) {
        item.order = this.count++;
        this.items.push(item);
        for (let i = this.items.length - 1; i > 0;) {
            const up = (i - 1) >> 1;
            if (!this.less(i, up)) break;
            this.swap(i, up);
            i = up;
        }
    }

    pop() {
        const top = this.items[0];
        const last = this.items.pop();
        if (this.items.length > 0) {
            this.items[0] = last;
            for (let i = 0; ;) {
                let next = i;
                for (const child of [2 * i + 1, 2 * i + 2]) {
                    if (child < this.items.length && this.less(child, next)) next = child;
                }
                if (next === i) break;
                this.swap(i, next);
                i = next;
            }
        }
        return top;
    }
}

/** Whether a straight stretch, in tiles, runs over a tile that `hits` names. */
export function crosses(p, q, hits) {
    const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * 3));
    for (let i = 0; i <= steps; i++) {
        if (hits(Math.floor(p.x + (q.x - p.x) * i / steps), Math.floor(p.y + (q.y - p.y) * i / steps))) return true;
    }
    return false;
}

/**
 * The ground a kind of line stands on, with the answers kept for as long as one plan is made.
 * Tracks and pipes lie on it, so other buildings than the two ends are in their way; wires hang over them.
 * Friendly perimeter walls do not block friendly ground corridors, and ground-corridor posts
 * (`blocksGround: false`, e.g. rail/pipe) may stand on ramps and bridges (B38).
 */
function groundOf(tileMap, rule, ends, reusablePostIds, isHeld, { world = null, faction = null, buildingDefs = null } = {}) {
    const seen = new Map();
    const isReusable = (building) => reusablePostIds !== null && reusablePostIds.has(building);
    const isFriendlyWall = (buildingId) => {
        if (!world || !faction || !buildingId) return false;
        const entity = world.getEntityById(buildingId);
        const b = entity?.getComponent(BuildingComponent);
        if (!b || !entity.active || entity.destroyed) return false;
        if ((b.playerId ?? b.faction) !== faction) return false;
        return hasBuildingCapability(b.buildingType, "wall", buildingDefs);
    };
    const isCorridorPost = Boolean(buildingDefs?.get?.(rule.post)?.blocksGround === false);
    const check = rule.ground === "water"
        ? (tx, ty) => {
            if (!tileMap.inBounds(tx, ty) || tileMap.getTerrain(tx, ty) !== TERRAIN.WATER) return false;
            const building = tileMap.getBuildingAt(tx, ty);
            return building === 0 || isReusable(building);
        }
        : (tx, ty) => {
            const res = evaluateTileBuildability(tileMap, tx, ty);
            if (res.free) return true;
            if (reusablePostIds !== null
                && res.reason === PLACEMENT_REASONS.OCCUPIED_BUILDING
                && isReusable(tileMap.getBuildingAt(tx, ty))) {
                return true;
            }
            if (isCorridorPost
                && res.reason === PLACEMENT_REASONS.BLOCKED_TERRAIN
                && tileMap.inBounds(tx, ty)
                && !tileMap.hasFlag(tx, ty, TILE_FLAGS.IMPASSABLE | TILE_FLAGS.UNBUILDABLE)
                && tileMap.getBuildingAt(tx, ty) === 0
                && !tileMap.isReserved(tx, ty)) {
                const terrain = tileMap.getTerrain(tx, ty);
                if (terrain === TERRAIN.BRIDGE || tileMap.hasFlag(tx, ty, TILE_FLAGS.RAMP)) {
                    return true;
                }
            }
            return false;
        };
    return {
        walled(tx, ty) {
            const building = rule.carries && tileMap.inBounds(tx, ty) ? tileMap.getBuildingAt(tx, ty) : 0;
            if (building === 0 || ends.includes(building) || isReusable(building)) return false;
            if (isFriendlyWall(building)) return false;
            return true;
        },
        free(tx, ty) {
            const key = ty * 65536 + tx;
            if (!seen.has(key)) seen.set(key, check(tx, ty) && !isHeld(tx, ty));
            return seen.get(key);
        }
    };
}

/** From a list of points, those that a post is needed on: about `every` apart, at both sides of each gap, and round corners. */
function thin(points, start, end, every, walled) {
    const kept = [];
    let last = start;
    points.forEach((point, i) => {
        const next = points[i + 1];
        const isEdge = next && Math.hypot(next.x - point.x, next.y - point.y) > 1.5;
        const afterGap = i > 0 && Math.hypot(points[i - 1].x - point.x, points[i - 1].y - point.y) > 1.5;
        const isCorner = crosses(last, next ?? end, walled);
        if (!isEdge && !afterGap && !isCorner && Math.hypot(point.x - last.x, point.y - last.y) < every - 0.5) return;
        kept.push(point);
        last = point;
    });
    return kept;
}

/**
 * Plan the posts of a line between two buildings, or from an oil rig to one.
 *
 * Without `via` the line runs straight, or takes the shortest way round where a
 * straight one can't stand. Every tile in `via` pins one post, so the player can
 * drag the path anywhere, and with `manual` those are the only posts. Where a
 * post finds no ground, the line spans the gap, up to `maxSpan` tiles: that
 * carries it over cliffs, woods and water.
 *
 * @param {object} rule - an entry of `rules.lines`
 * @param {number} [options.length] - factor on the longest line, from upgrades
 * @param {[number, number][]} [options.via] - tiles, in order from `a` to `b`
 * @param {(tx: number, ty: number) => boolean} [options.isHeld] - does a unit that won't leave stand there?
 * @returns {{ok: boolean, reason: string, from?: number, to?: number, tiles?: [number, number][], posts?: object[],
 *   costs?: object, points: {x: number, y: number}[]}} `points` is the whole path in tiles, also of a refused line, so that it can be drawn
 */
export function planLine({ world, tileMap, kind, rule, a, b, faction, via = [], manual = false, length = 1, buildingDefs = null, isHeld = () => false }) {
    const { tileSize } = tileMap;
    const middle = (end) => {
        const { x, y } = end.getComponent(TransformComponent);
        return { x: x / tileSize, y: y / tileSize };
    };
    const anchorOf = (end, toward = null) => {
        const m = middle(end);
        const bldg = end.getComponent(BuildingComponent);
        if (kind === "railway" && bldg?.buildingType === "container-quay") {
            const fw = (bldg.footprintWidth || 8 * tileSize) / tileSize;
            const fh = (bldg.footprintHeight || 5 * tileSize) / tileSize;
            const f = Number.isInteger(bldg.coastalFacing) ? bldg.coastalFacing : 2;
            if (f === 0 || f === 2) {
                const landDirY = f === 2 ? -1 : 1;
                const spurY = m.y + landDirY * (fh / 2 - 0.8);
                const dirX = toward && toward.x < m.x ? -1 : 1;
                return { x: m.x + dirX * (fw / 2 - 0.5), y: spurY };
            }
            const landDirX = f === 1 ? -1 : 1;
            const spurX = m.x + landDirX * (fw / 2 - 0.8);
            const dirY = toward && toward.y < m.y ? -1 : 1;
            return { x: spurX, y: m.y + dirY * (fh / 2 - 0.5) };
        }
        return m;
    };
    const fail = (reason, points = []) => ({ ok: false, reason, points });
    if (!a || !b || a.id === b.id) return fail(LINE_REASONS.SAME_END);
    if ([a, b].every((end) => isPumpingRig(end, rule))) return fail(LINE_REASONS.TWO_RIGS);
    for (const end of [a, b]) {
        if (isPumpingRig(end, rule) && sideOf(end) === faction) continue;
        const building = isAlive(end) && end.getComponent(BuildingComponent);
        if (!building || (building.playerId ?? building.faction) !== faction || building.constructing || !canEndLine(building, rule.ends, buildingDefs, building.faction)) {
            return fail(LINE_REASONS.WRONG_END);
        }
    }

    const from = Math.min(a.id, b.id);
    const to = Math.max(a.id, b.id);
    const old = linesOf(world, faction).find((line) => line.kind === kind && line.from === from && line.to === to);
    if (old?.stands) return fail(LINE_REASONS.STANDS);

    const rerouting = Boolean(old && via.length > 0);
    const reusablePostIds = rerouting ? new Set(Array.from(old.posts.values(), (entity) => entity.id)) : null;
    const ground = groundOf(tileMap, rule, [a.id, b.id], reusablePostIds, isHeld, { world, faction, buildingDefs });
    const maxTiles = rule.maxTiles * length;
    const taken = new Set();
    const claim = (point) => {
        const tile = freeTileNear(ground, point.x, point.y, taken);
        if (tile) taken.add(`${tile.tx},${tile.ty}`);
        return tile;
    };
    /** The posts between two anchors: straight if they can stand like that, else the way round. */
    const stretch = (p, q) => {
        const before = new Set(taken);
        const straight = between(p, q, rule.postEvery).map(claim).filter(Boolean);
        const chain = [p, ...straight.map(({ tx, ty }) => ({ x: tx + 0.5, y: ty + 0.5 })), q];
        if (chain.every((point, i) => i === 0 || (Math.hypot(point.x - chain[i - 1].x, point.y - chain[i - 1].y) <= rule.maxSpan
            && !crosses(chain[i - 1], point, ground.walled)))) return straight;
        const round = route(ground, p, q, rule, maxTiles);
        if (round.length === 0) return straight;
        taken.clear();
        for (const key of before) taken.add(key);
        return thin(round, p, q, rule.postEvery, ground.walled).map(claim).filter(Boolean);
    };
    let tiles;
    let missing; // indexes of the posts to put up
    const reusedPosts = [];
    const retiredPosts = [];
    if (old && !rerouting) {
        // Mend it along its own path
        tiles = old.tiles.map(([tx, ty]) => [tx, ty]);
        missing = tiles.map((_, index) => index).filter((index) => !old.posts.has(index));
        for (const index of missing) {
            const [tx, ty] = tiles[index];
            const tile = claim({ x: tx + 0.5, y: ty + 0.5 });
            if (!tile) return fail(LINE_REASONS.BLOCKED);
            tiles[index] = [tile.tx, tile.ty];
        }
    } else {
        const pins = via.map(([tx, ty]) => ({ x: tx + 0.5, y: ty + 0.5, pinned: true }));
        const anchors = [anchorOf(a, pins[0] ?? middle(b)), ...pins, anchorOf(b, pins[pins.length - 1] ?? middle(a))];
        tiles = [];
        for (let i = 1; i < anchors.length; i++) {
            const [p, q] = [anchors[i - 1], anchors[i]];
            if (!manual) tiles.push(...stretch(p, q));
            if (i < anchors.length - 1) tiles.push(claim(q));
        }
        // Every line has a post, or an enemy could not cut it
        if (!tiles.some(Boolean)) tiles = [claim({ x: (anchors[0].x + anchors[1].x) / 2, y: (anchors[0].y + anchors[1].y) / 2 })];
        tiles = tiles.filter(Boolean).map(({ tx, ty }) => [tx, ty]);
        if (a.id > b.id) tiles.reverse();
        if (rerouting) {
            const existingByTile = new Map();
            for (const [oldIndex, entity] of old.posts.entries()) {
                const coord = old.tiles[oldIndex];
                if (coord) existingByTile.set(`${coord[0]},${coord[1]}`, entity);
            }
            const keptIds = new Set();
            missing = [];
            tiles.forEach(([tx, ty], index) => {
                const reused = existingByTile.get(`${tx},${ty}`);
                if (reused && !keptIds.has(reused.id)) {
                    keptIds.add(reused.id);
                    reusedPosts.push({ entity: reused, index });
                } else {
                    missing.push(index);
                }
            });
            for (const entity of old.posts.values()) {
                if (!keptIds.has(entity.id)) retiredPosts.push(entity);
            }
        } else {
            missing = tiles.map((_, index) => index);
        }
    }

    const [first, last] = a.id < b.id ? [a, b] : [b, a];
    const firstHint = tiles.length > 0 ? { x: tiles[0][0] + 0.5, y: tiles[0][1] + 0.5 } : middle(last);
    const lastHint = tiles.length > 0 ? { x: tiles[tiles.length - 1][0] + 0.5, y: tiles[tiles.length - 1][1] + 0.5 } : middle(first);
    const points = [anchorOf(first, firstHint), ...tiles.map(([tx, ty]) => ({ x: tx + 0.5, y: ty + 0.5 })), anchorOf(last, lastHint)];
    const spans = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y));
    if (spans.reduce((sum, span) => sum + span, 0) > maxTiles) return fail(LINE_REASONS.TOO_LONG, points);
    if (tiles.length === 0) return fail(LINE_REASONS.BLOCKED, points);
    if (spans.some((span) => span > rule.maxSpan)) return fail(manual ? LINE_REASONS.SPAN : LINE_REASONS.BLOCKED, points);

    if (points.some((point, i) => i > 0 && crosses(points[i - 1], point, ground.walled))) return fail(LINE_REASONS.BLOCKED, points);

    const costs = Object.fromEntries(Object.entries(rule.costPerPost).map(([id, amount]) => [id, amount * missing.length]));
    return {
        ok: true, reason: LINE_REASONS.OK, from, to, tiles, costs, points,
        posts: missing.map((index) => ({ index, tx: tiles[index][0], ty: tiles[index][1] })),
        reusedPosts,
        retiredPosts
    };
}
