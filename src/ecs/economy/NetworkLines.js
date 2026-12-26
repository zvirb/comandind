/**
 * Lines that join two places of a network: high voltage lines between
 * substations today, other kinds from the `lines` table in rules.json.
 *
 * A line is a row of small posts. Every post is a building of its own, so it
 * can be shot, and the line carries only while both ends and all posts stand.
 * Ordering a broken line again pays for and puts up the missing posts only.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, Component, TransformComponent } from "../Component.js";
import { evaluateTileBuildability } from "../building/placementRules.js";

export const LINE_REASONS = Object.freeze({
    OK: "ok",
    SAME_END: "same-end",
    WRONG_END: "wrong-end",
    TOO_LONG: "too-long",
    SPAN: "span-too-wide",
    BLOCKED: "line-blocked",
    STANDS: "line-stands"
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

/**
 * Every line of a faction with its posts by index, broken or not.
 * @returns {{kind: string, from: number, to: number, tiles: [number, number][], posts: Map<number, object>, stands: boolean}[]}
 */
export function linesOf(world, faction) {
    const lines = new Map();
    for (const entity of world.entities) {
        if (!isAlive(entity)) continue;
        const post = entity.getComponent(LinePostComponent);
        if (!post || entity.getComponent(BuildingComponent)?.faction !== faction) continue;
        const key = `${post.kind}:${post.from}:${post.to}`;
        if (!lines.has(key)) {
            lines.set(key, { kind: post.kind, from: post.from, to: post.to, tiles: post.tiles, posts: new Map() });
        }
        lines.get(key).posts.set(post.index, entity);
    }
    for (const line of lines.values()) {
        const ends = [line.from, line.to].map((id) => world.getEntityById(id));
        line.stands = line.posts.size === line.tiles.length
            && ends.every((end) => isAlive(end) && end.getComponent(BuildingComponent)?.faction === faction);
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
function freeTileNear(tileMap, px, py, taken) {
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    let best = null;
    for (let ty = cy - POST_SHIFT_TILES; ty <= cy + POST_SHIFT_TILES; ty++) {
        for (let tx = cx - POST_SHIFT_TILES; tx <= cx + POST_SHIFT_TILES; tx++) {
            const distance = Math.hypot(tx + 0.5 - px, ty + 0.5 - py);
            if (distance > POST_SHIFT_TILES || (best && distance >= best.distance)) continue;
            if (taken.has(`${tx},${ty}`) || !evaluateTileBuildability(tileMap, tx, ty).free) continue;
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

/** How far the suggested path may bend away from the straight line, in tiles, and in which steps. */
const MAX_DETOUR_TILES = 24;
const DETOUR_STEP_TILES = 3;

/**
 * planLine, and when the straight line meets a gap that is too wide, the
 * smallest bend to either side that gets round it. `via` is then the bend.
 */
export function suggestLine(options) {
    const plan = planLine(options);
    if (plan.ok || plan.reason !== LINE_REASONS.BLOCKED || options.manual || options.via?.length > 0) return plan;
    const { tileSize } = options.tileMap;
    const [p, q] = [options.a, options.b].map((end) => end.getComponent(TransformComponent));
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    const [nx, ny] = [-(q.y - p.y) / length, (q.x - p.x) / length];
    for (let offset = DETOUR_STEP_TILES; offset <= MAX_DETOUR_TILES; offset += DETOUR_STEP_TILES) {
        for (const side of [offset, -offset]) {
            const via = [[
                Math.floor((p.x + q.x) / 2 / tileSize + nx * side),
                Math.floor((p.y + q.y) / 2 / tileSize + ny * side)
            ]];
            const bent = planLine({ ...options, via });
            if (bent.ok) return { ...bent, via };
        }
    }
    return plan;
}

/**
 * Plan the posts of a line between two buildings.
 *
 * Without `via` the line runs straight. Every tile in `via` pins one post, so
 * the player can drag the path anywhere, and with `manual` those are the only
 * posts. Where a post finds no ground, the line spans the gap, up to `maxSpan`
 * tiles: that carries it over cliffs, woods and water.
 *
 * @param {object} rule - an entry of `rules.lines`
 * @param {[number, number][]} [options.via] - tiles, in order from `a` to `b`
 * @returns {{ok: boolean, reason: string, from?: number, to?: number, tiles?: [number, number][], posts?: object[],
 *   costs?: object, points: {x: number, y: number}[]}} `points` is the whole path in tiles, also of a refused line, so that it can be drawn
 */
export function planLine({ world, tileMap, kind, rule, a, b, faction, via = [], manual = false }) {
    const { tileSize } = tileMap;
    const middle = (end) => {
        const { x, y } = end.getComponent(TransformComponent);
        return { x: x / tileSize, y: y / tileSize };
    };
    const fail = (reason, points = []) => ({ ok: false, reason, points });
    if (!a || !b || a.id === b.id) return fail(LINE_REASONS.SAME_END);
    for (const end of [a, b]) {
        const building = isAlive(end) && end.getComponent(BuildingComponent);
        if (!building || building.faction !== faction || building.constructing || !rule.ends.includes(building.buildingType)) {
            return fail(LINE_REASONS.WRONG_END);
        }
    }

    const from = Math.min(a.id, b.id);
    const to = Math.max(a.id, b.id);
    const old = linesOf(world, faction).find((line) => line.kind === kind && line.from === from && line.to === to);
    if (old?.stands) return fail(LINE_REASONS.STANDS);

    const taken = new Set();
    const claim = (point) => {
        const tile = freeTileNear(tileMap, point.x, point.y, taken);
        if (tile) taken.add(`${tile.tx},${tile.ty}`);
        return tile;
    };
    let tiles;
    let missing; // indexes of the posts to put up
    if (old) {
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
        const anchors = [middle(a), ...pins, middle(b)];
        const wanted = [];
        for (let i = 1; i < anchors.length; i++) {
            if (!manual) wanted.push(...between(anchors[i - 1], anchors[i], rule.postEvery));
            if (i < anchors.length - 1) wanted.push(anchors[i]);
        }
        // Every line has a post, or an enemy could not cut it
        if (wanted.length === 0) wanted.push(...between(anchors[0], anchors[1], Math.hypot(anchors[1].x - anchors[0].x, anchors[1].y - anchors[0].y) / 2 || 1));
        tiles = wanted.map(claim).filter(Boolean).map(({ tx, ty }) => [tx, ty]);
        if (a.id > b.id) tiles.reverse();
        missing = tiles.map((_, index) => index);
    }

    const [first, last] = a.id < b.id ? [a, b] : [b, a];
    const points = [middle(first), ...tiles.map(([tx, ty]) => ({ x: tx + 0.5, y: ty + 0.5 })), middle(last)];
    const spans = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y));
    if (spans.reduce((sum, span) => sum + span, 0) > rule.maxTiles) return fail(LINE_REASONS.TOO_LONG, points);
    if (tiles.length === 0) return fail(LINE_REASONS.BLOCKED, points);
    if (spans.some((span) => span > rule.maxSpan)) return fail(manual ? LINE_REASONS.SPAN : LINE_REASONS.BLOCKED, points);

    const costs = Object.fromEntries(Object.entries(rule.costPerPost).map(([id, amount]) => [id, amount * missing.length]));
    return {
        ok: true, reason: LINE_REASONS.OK, from, to, tiles, costs, points,
        posts: missing.map((index) => ({ index, tx: tiles[index][0], ty: tiles[index][1] }))
    };
}
