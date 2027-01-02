/**
 * Orders with several places (U84, docs/design-system/start-finish-cancel.md): what each order makes of them, and the
 * places that a unit still has before it, to show them, move one or take the last one back.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { AIComponent, CommandComponent, TransformComponent } from "../Component.js";
import { resolveTargetPoint } from "./commandQueue.js";

/** One order carries no more than this, so that one message of a match online stays small. */
export const MOST_PLACES = 64;
/** The last place this near to the first one closes the round, as for a convoy. */
export const ROUND_TILES = 3;
/** These go on until the player stops them, so nothing can wait behind them. */
export const WITHOUT_END = new Set(["guard", "patrol", "harvest"]);

const isPlace = (place) => Number.isFinite(place?.x) && Number.isFinite(place?.y);
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Plain copies of the places of an order, or undefined when it has one place only. */
export function cleanPlaces(places) {
    if (!Array.isArray(places) || places.length < 2) return undefined;
    return places.map((place) => ({ x: place?.x, y: place?.y, ...(place?.targetId ? { targetId: place.targetId } : {}) }));
}

export function placeErrors(places) {
    if (places === undefined) return [];
    if (!Array.isArray(places) || places.length > MOST_PLACES) return [`places must be a list of at most ${MOST_PLACES}`];
    return places.every(isPlace) ? [] : ["every place needs finite numeric x and y"];
}

/** Attack-move and guard go from place to place. On the way guards clear each one, and they stay at the last. */
export function stepsOf(type, { places, ...order }) {
    return places.map((place, i) => {
        const isLast = i === places.length - 1;
        const { targetId, ...spot } = place;
        return {
            type: isLast ? type : "attack",
            payload: { entityIds: order.entityIds, ...spot, ...(isLast && targetId ? { targetId } : {}), queued: i > 0 || Boolean(order.queued) }
        };
    });
}

/** Whether these places close a round: the last lies on the first, with at least one more between them. */
export const isRound = (places, tileSize) => places.length > 2 && far(places[0], places[places.length - 1]) <= ROUND_TILES * tileSize;

/** The legs of a patrol: round and round when it is closed, else there and back. */
export function patrolOf(places, tileSize) {
    const closed = isRound(places, tileSize);
    const legs = (closed ? places.slice(0, -1) : places).map(({ x, y }) => ({ x, y }));
    return { legs, isOpen: !closed };
}

const shifter = (holder, more = null) => (dx, dy) => {
    holder.x += dx;
    holder.y += dy;
    more?.();
};

/** The places of one order that waits. */
function placesOfWaiting({ command, target }, world) {
    if (Array.isArray(target?.places)) return target.places.map((place) => ({ x: place.x, y: place.y, command, shift: shifter(place) }));
    if (isPlace(target) && target.targetId === undefined) return [{ x: target.x, y: target.y, command, shift: shifter(target) }];
    const at = resolveTargetPoint({ entity: world?.getEntityById?.(target?.targetId) });
    return at ? [{ x: at.x, y: at.y, command, shift: null }] : [];
}

/** The places of what the unit does now. Those without `shift` belong to somebody that moves; `isNow` has to be ordered again. */
function placesNow(entity, orders, world) {
    const { currentCommand: command, commandTarget: target } = orders;
    if (!command) return [];
    const ai = entity.getComponent(AIComponent);
    if (command === "patrol" && ai?.patrolLegs?.length > 1) return ai.patrolLegs.map((leg) => ({ x: leg.x, y: leg.y, command, shift: shifter(leg) }));
    if (command === "convoy") {
        const convoy = world?.convoySystem?.convoyOf(entity);
        if (!convoy) return [];
        return convoy.places.slice(convoy.isLoop ? 0 : Math.max(1, convoy.index)).map((place) => ({
            x: place.x, y: place.y, command, convoy, shift: shifter(place, () => Object.assign(convoy, { tries: 0, triedMs: null }))
        }));
    }
    if (!["move", "attack", "attack-move", "guard"].includes(command)) return [];
    return placesOfWaiting({ command, target }, world).map((place) => (place.shift ? { ...place, shift: null, isNow: true } : place));
}

/** Every place that lies before a unit, from what it does now to the last order in line. */
export function placesBefore(entity, world) {
    const orders = entity?.getComponent?.(CommandComponent);
    if (!orders) return [];
    return [...placesNow(entity, orders, world), ...orders.commandQueue.flatMap((order) => placesOfWaiting(order, world))];
}

/** Whether nothing can wait behind what this unit has to do. */
export function endlessOrderOf(entity) {
    const orders = entity?.getComponent?.(CommandComponent);
    const last = orders?.commandQueue.at(-1)?.command ?? orders?.currentCommand;
    return WITHOUT_END.has(last) ? last : null;
}

/** Whether these units have an order that has not started, or a convoy a place that it has not set out for. */
export function canTakeBack(entity, world) {
    const orders = entity?.getComponent?.(CommandComponent);
    if (!orders) return false;
    if (orders.commandQueue.length > 0) return true;
    const convoy = orders.currentCommand === "convoy" ? world?.convoySystem?.convoyOf(entity) : null;
    return Boolean(convoy && !convoy.isLoop && convoy.index < convoy.places.length - 1);
}

/** Take the last order in line from each of them, also from one that is further on than the others. Returns their ids. */
export function takeBackLast(entities, world) {
    const able = entities.filter((entity) => canTakeBack(entity, world));
    const convoys = new Set();
    for (const entity of able) {
        const { commandQueue } = entity.getComponent(CommandComponent);
        if (commandQueue.length > 0) commandQueue.pop();
        else convoys.add(world.convoySystem.convoyOf(entity));
    }
    for (const convoy of convoys) convoy.places.pop();
    return able.map(({ id }) => id);
}

/**
 * Move the place that has `fromEnd` others after it, so that it is still the same one when the units went on meanwhile.
 * @param {(entity: Entity, order: {type: string, payload: object}) => void} again - gives the order that runs now once more
 */
export function movePlace(entities, { fromEnd, dx, dy }, world, again) {
    const ids = [];
    const convoys = new Set();
    for (const entity of entities) {
        const place = placesBefore(entity, world).at(-1 - fromEnd);
        if (!place || (!place.shift && !place.isNow)) continue;
        ids.push(entity.id);
        if (place.isNow) again(entity, { type: place.command === "attack-move" ? "attack" : place.command, payload: { x: place.x + dx, y: place.y + dy } });
        else if (!place.convoy || !convoys.has(place.convoy)) place.shift(dx, dy);
        if (place.convoy) convoys.add(place.convoy);
    }
    return ids;
}

/** The colour of a way by its orders; all others are green like a move. */
const KINDS = { attack: "attack", "attack-move": "attack", guard: "guard" };

/**
 * The ways to show for picked units: one for all with the same orders, through the middle of their places.
 * A plain move has none until something waits behind it. `convoy` is set for those of a convoy.
 *
 * @returns {Array<{kind: "move"|"attack"|"guard", from: {x, y}, next: number, places: Array<{x, y, fromEnd, canMove}>,
 *     isRound: boolean, isPatrol: boolean, ids: number[]}>}
 */
export function waysOf(entities, world) {
    const groups = new Map();
    for (const entity of entities) {
        const orders = entity?.active ? entity.getComponent(CommandComponent) : null;
        if (!orders?.currentCommand && !orders?.commandQueue.length) continue;
        if (orders.currentCommand === "convoy") continue; // a way for all of them: GroupOrderOverlay draws it
        const ai = entity.getComponent(AIComponent);
        const isPatrol = orders.currentCommand === "patrol" && ai?.patrolLegs?.length > 1;
        const places = placesBefore(entity, world);
        const at = entity.getComponent(TransformComponent);
        const isOnWay = ["attack", "attack-move", "guard"].includes(orders.currentCommand)
            && places[0]?.isNow && far(at, places[0]) > ROUND_TILES * (world?.tileMap?.tileSize ?? 48);
        if (places.length === 0 || (!isPatrol && !isOnWay && orders.commandQueue.length === 0)) continue;
        // Places of a patrol are the same for all that got it, those of a group's move only near each other
        const key = `${places.map(({ command }) => command).join()}${isPatrol ? JSON.stringify(ai.patrolLegs) : ""}`;
        if (!groups.has(key)) groups.set(key, { members: [], isPatrol, next: isPatrol ? ai.patrolIndex : 0, isRound: isPatrol && !ai.patrolIsOpen && ai.patrolLegs.length > 2 });
        groups.get(key).members.push({ id: entity.id, at, places });
    }
    return [...groups.values()].map(({ members, ...way }) => {
        const middle = (of) => ({ x: members.reduce((sum, one) => sum + of(one).x, 0) / members.length, y: members.reduce((sum, one) => sum + of(one).y, 0) / members.length });
        const all = members[0].places;
        const isAttack = all.some(({ command }) => KINDS[command] === "attack");
        return {
            ...way,
            kind: isAttack ? "attack" : all.some(({ command }) => command === "guard") ? "guard" : "move",
            from: middle(({ at }) => at),
            places: all.map(({ shift, isNow }, i) => ({ ...middle(({ places }) => places[i]), fromEnd: all.length - 1 - i, canMove: Boolean(shift || isNow) })),
            ids: members.map(({ id }) => id)
        };
    });
}
