/**
 * The common ground of the ten team behaviours (U51, docs/gameplay/teams-and-parade.md, sections 3 and 4).
 *
 * About twice a second each group looks at what its behaviours say. A situation is rolled once with the match's own
 * random numbers; a hit starts after the time that the group needs to react, a miss counts for 20 seconds. Nobody who
 * isn't in a group is looked at, and a match without groups has no state here and uses no random numbers.
 *
 * A behaviour is an object that registers itself with `world.teamworkSystem.register(behaviour)` when a match is made:
 *
 *     {
 *         id,                       // one of TEAM_BEHAVIOURS, which has its place in the order
 *         look(group),              // null, or what there is to act on: { enemies: [ids] } and, where there is no
 *                                   // enemy, { about: "what and where" }; more fields are for act(). With
 *                                   // `alongside` it doesn't keep any other behaviour from running
 *         act(group, situation),    // each time that it is thought about; may return how much it slows a move, 0 to 1
 *         end(entities, group)      // for those who stop: put back what was changed. They may be dead or away
 *     }
 *
 * `group` is `{ key, side, team, members, movers, teamwork, now, world, notes }`. `movers` don't hold position. `notes`
 * is the behaviour's own plain object for as long as it acts, which saves keep. A behaviour never changes where somebody
 * was sent or whom to attack.
 */

import { CombatComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { sideOf } from "../combat/targeting.js";
import { teamById } from "./teams.js";
import { isStepping } from "./teamSteps.js";
import {
    TEAM_BEHAVIOURS, TEAMWORK_DEFAULTS, addTeamwork, averageTeamwork, canAct, groupKeyOf, holdsPosition, levelOf, settingsOf, teamworkStateOf
} from "./teamwork.js";

/** At 15 steps a second each group thinks about twice a second. */
export const THINK_STEPS = 7;
/** Every 21st time, about every 10 seconds, what they do together adds to their teamwork. */
export const GROW_STEPS = THINK_STEPS * 21;
/** A behaviour that slows a move starts only when this much of the time that it may take is left. */
const LEAST_SPARE_MS = 1000;

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);

export class TeamworkSystem extends System {
    constructor(world, { match, rules = null } = {}) {
        super(world);
        this.priority = 2.965; // after TeamSystem knows who is in a team, before PathfindingSystem
        this.requiredComponents = [UnitComponent];
        this.match = match ?? {};
        this.rules = { ...TEAMWORK_DEFAULTS, ...rules };
        this.behaviours = []; // in the order in which they are asked
        if (world) world.teamworkSystem = this;
    }

    destroy() {
        if (this.world?.teamworkSystem === this) delete this.world.teamworkSystem;
        super.destroy();
    }

    register(behaviour) {
        const place = TEAM_BEHAVIOURS[behaviour?.id];
        if (!place) throw new Error(`unknown team behaviour: ${behaviour?.id}`);
        this.behaviours = [...this.behaviours.filter(({ id }) => id !== behaviour.id), behaviour];
        const order = Object.keys(TEAM_BEHAVIOURS);
        this.behaviours.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
        return this;
    }

    update() {
        const tick = this.world.tick ?? 0;
        const now = this.world.simTimeMs ?? 0;
        const turn = tick % THINK_STEPS;
        const groups = new Map();
        for (const entity of this.entities) {
            if (!canAct(entity, now)) continue;
            const own = groupKeyOf(entity);
            if (!own || own.slot % THINK_STEPS !== turn) continue;
            // Two sides can send a patrol to the same place
            const side = sideOf(entity);
            if (side === null) continue;
            const key = `${own.key}@${side}`;
            if (!groups.has(key)) groups.set(key, { key, slot: own.slot, side, members: [] });
            groups.get(key).members.push(entity);
        }
        const list = [...groups.values()].filter(({ members }) => members.length >= 2).sort((a, b) => (a.key < b.key ? -1 : 1));
        for (const group of list) {
            group.members.sort((a, b) => a.id - b.id);
            if (tick % GROW_STEPS === group.slot % GROW_STEPS) this.grow(group.members);
            if (this.behaviours.length > 0) this.think(group, now);
        }
        this.forgetGroups(new Set(list.map(({ key }) => key)), turn);
    }

    /** A fight or an order done together. The parade adds most (U52). */
    grow(members) {
        const fighting = members.filter((entity) => entity.getComponent(CombatComponent)?.target?.active);
        if (fighting.length >= 2) {
            for (const entity of fighting) addTeamwork(entity, this.rules.fightPoints);
            return;
        }
        const onTheWay = members.filter((entity) => entity.getComponent(CommandComponent)?.currentCommand && entity.getComponent(MovementComponent)?.isMoving);
        if (onTheWay.length >= 2) for (const entity of onTheWay) addTeamwork(entity, this.rules.orderPoints);
    }

    think(group, now) {
        const { match, world } = this;
        const teamId = group.members[0].getComponent(UnitComponent).teamId ?? null;
        Object.assign(group, {
            team: teamId === null ? null : teamById(match, teamId), movers: group.members.filter((entity) => !holdsPosition(entity)),
            teamwork: averageTeamwork(group.members), now, world
        });
        const settings = group.settings = settingsOf(match, group.side, group.team);
        const state = match.teamwork?.groups[group.key] ?? { slot: group.slot % THINK_STEPS, rolls: {}, acting: {}, notes: {}, move: null };
        const spare = group.spareMs = this.spareTime(group, state);
        const next = new Map();
        let main = null;
        let slows = 0;
        for (const behaviour of this.behaviours) {
            const kind = TEAM_BEHAVIOURS[behaviour.id];
            if (settings.off.includes(behaviour.id) || (kind.isCareful && settings.pace === "fast")) continue;
            if (kind.moves && group.movers.length === 0) continue;
            if (kind.place !== null && main !== null && !kind.goesWith?.includes(main)) continue;
            group.notes = state.notes[behaviour.id] ?? null;
            const situation = this.known(group, behaviour.look(group));
            if (!situation || !this.works(group, state, behaviour.id, situation)) continue;
            const isOn = Boolean(state.acting[behaviour.id]);
            const takesPlace = kind.place !== null && !situation.alongside;
            if (takesPlace && !kind.takesItsTime && spare <= (isOn ? 0 : LEAST_SPARE_MS)) continue;
            if (takesPlace) main ??= behaviour.id;
            next.set(behaviour.id, [behaviour, situation]);
        }
        // First those who stop put everything back, then the others begin
        const ids = group.members.map(({ id }) => id);
        for (const id of Object.keys(state.acting).sort()) {
            const gone = next.has(id) ? state.acting[id].filter((member) => !ids.includes(member)) : state.acting[id];
            if (gone.length > 0) this.stop(id, gone, group);
            if (!next.has(id)) {
                delete state.acting[id];
                delete state.notes[id];
            }
        }
        for (const [id, [behaviour, situation]] of next) {
            state.acting[id] = ids;
            group.notes = state.notes[id] ??= {};
            const share = behaviour.act(group, situation);
            if (TEAM_BEHAVIOURS[id].place !== null && !situation.alongside) slows = Math.min(1, Math.max(slows, share ?? 1));
        }
        if (state.move) state.move[main !== null ? "lateMs" : "goneMs"] += Math.round(this.thinkMs * (main !== null ? slows : 1));
        if (state.move && main !== null) state.move.goneMs += Math.round(this.thinkMs * (1 - slows));
        this.keep(group.key, state, now);
    }

    get thinkMs() {
        return THINK_STEPS * 1000 / 15;
    }

    /** They act only on enemies that their side sees or that just hit one of them. */
    known(group, situation) {
        if (!situation) return null;
        const enemies = (situation.enemies ?? []).filter((id) => {
            const enemy = this.world.getEntityById(id);
            return enemy?.active && (!this.world.canSeeEntity || this.world.canSeeEntity(group.side, enemy) || group.members.some((entity) => this.wasHitBy(entity, id, group.now)));
        }).sort((a, b) => a - b);
        return enemies.length > 0 || situation.about ? { ...situation, enemies } : null;
    }

    wasHitBy(entity, id, now) {
        const combat = entity.getComponent(CombatComponent);
        return combat?.lastAttackerId === id && now - combat.lastAttackedAtMs <= this.rules.hitSeconds * 1000;
    }

    /** Rolled once for each situation. It is the same one while one of its enemies is still there, or what it is about. */
    works(group, state, id, { enemies, about = null }) {
        const { now } = group;
        let roll = state.rolls[id];
        const isSame = roll && now < roll.untilMs && (roll.about !== null ? roll.about === about : roll.enemies.some((enemy) => enemies.includes(enemy)));
        if (!isSame) {
            const { chance, reactMs } = levelOf(group.teamwork, this.rules);
            const isHit = this.world.nextRandom() < chance;
            roll = state.rolls[id] = { about, enemies: [], isHit, fromMs: now + reactMs, untilMs: now + this.rules.missSeconds * 1000 };
        }
        // Those who come along later belong to it. Something that worked isn't rolled again while it goes on
        for (const enemy of enemies) if (!roll.enemies.includes(enemy)) roll.enemies.push(enemy);
        if (roll.isHit) roll.untilMs = now + this.rules.missSeconds * 1000;
        return roll.isHit && now >= roll.fromMs;
    }

    /** How much longer their move may still take, in ms: a quarter of the whole at most. Infinity while they stand. */
    spareTime(group, state) {
        let leftMs = null;
        for (const entity of group.members) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement?.isMoving || !(movement.speed > 0) || isStepping(entity) || !entity.getComponent(CommandComponent)?.currentCommand) continue;
            let last = at(entity);
            let way = 0;
            const points = movement.path.length > 0 ? movement.path.slice(movement.pathIndex) : [{ x: movement.targetX, y: movement.targetY }];
            for (const point of points) {
                way += length(point.x - last.x, point.y - last.y);
                last = point;
            }
            leftMs = Math.max(leftMs ?? 0, Math.round(way / movement.speed * 1000));
        }
        const isActing = Object.keys(state.acting).some((id) => TEAM_BEHAVIOURS[id].place !== null);
        if (leftMs !== null) state.move = { goneMs: 0, lateMs: 0, ...state.move, leftMs };
        else if (!isActing) state.move = null; // whoever stands because of a behaviour is still on the way
        if (!state.move) return Infinity;
        return (state.move.goneMs + state.move.leftMs) * this.rules.slowerShare - state.move.lateMs;
    }

    /** Only groups that have something to remember are in the match. */
    keep(key, state, now) {
        for (const id of Object.keys(state.rolls)) if (now >= state.rolls[id].untilMs) delete state.rolls[id];
        const isEmpty = !state.move && Object.keys(state.rolls).length === 0 && Object.keys(state.acting).length === 0;
        if (!isEmpty) teamworkStateOf(this.match).groups[key] = state;
        else if (this.match.teamwork) delete this.match.teamwork.groups[key];
    }

    forgetGroups(here, turn) {
        const groups = this.match.teamwork?.groups ?? {};
        for (const key of Object.keys(groups).sort()) {
            if (groups[key].slot !== turn || here.has(key)) continue;
            this.stopAll(groups[key], null);
            delete groups[key];
        }
    }

    stop(id, memberIds, group) {
        const entities = memberIds.map((member) => this.world.getEntityById(member)).filter((entity) => entity && !entity.destroyed);
        this.behaviours.find((behaviour) => behaviour.id === id)?.end?.(entities, group);
    }

    stopAll(state, group) {
        for (const id of Object.keys(state.acting).sort()) this.stop(id, state.acting[id], group);
        state.acting = {};
        state.notes = {};
    }

    /** The player's order wins: whatever they are doing by themselves ends before it is carried out. */
    orderGiven(entity) {
        const groups = this.match.teamwork?.groups;
        const own = groups && groupKeyOf(entity);
        const state = own && groups[`${own.key}@${sideOf(entity)}`];
        if (!state) return;
        this.stopAll(state, null);
        state.move = null;
    }

    /** The same place again while they cover their retreat (U62) or wait before a minefield (U59): then everybody just drives. */
    isSameOrderAgain(entities, { x, y }) {
        const groups = this.match.teamwork?.groups ?? {};
        const going = entities.filter((entity) => {
            const own = groupKeyOf(entity);
            const state = own && groups[`${own.key}@${sideOf(entity)}`];
            return (state?.rolls.retreat || state?.notes.mines?.phase === "wait") && Number.isFinite(entity.getComponent(CommandComponent)?.commandTarget?.x);
        });
        if (going.length === 0) return false;
        // Each was sent to a place of its own, around the one that was clicked
        const mean = (axis) => going.reduce((sum, entity) => sum + entity.getComponent(CommandComponent).commandTarget[axis], 0) / going.length;
        return length(mean("x") - x, mean("y") - y) <= this.rules.sameTiles * (this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE);
    }

    /** The map has grown: whoever is on a step for its team begins anew. */
    shiftPosition(shift = null) {
        const groups = this.match.teamwork?.groups ?? {};
        for (const key of Object.keys(groups).sort()) this.stopAll(groups[key], null);
        for (const places of Object.values(this.match.teamwork?.dangers ?? {})) for (const place of Object.values(places)) if (shift) Object.assign(place, shift.point(place));
        if (shift && this.match.teamwork?.beenTo) delete this.match.teamwork.beenTo; // its squares lie elsewhere now
    }

    /** What a unit does by itself as part of a team now, for the small icon over it (UI57). */
    actionOf(entity) {
        const own = groupKeyOf(entity);
        const acting = own && this.match.teamwork?.groups[`${own.key}@${sideOf(entity)}`]?.acting;
        return acting ? this.behaviours.find(({ id }) => acting[id]?.includes(entity.id))?.id ?? null : null;
    }

    // ------------------------------------------------------------ for the state hash
    hasActiveState() {
        const { groups = {}, sides = {}, dangers = {}, beenTo = {} } = this.match.teamwork ?? {};
        return [groups, sides, dangers, beenTo].some((one) => Object.keys(one).length > 0);
    }

    hash() {
        const { groups, sides, dangers = {}, beenTo = {} } = this.match.teamwork;
        const list = (object, of) => Object.keys(object).sort().map((key) => `${key}=${of(object[key])}`).join("+");
        return [
            list(groups, ({ rolls, acting, notes, move }) => [
                list(rolls, ({ about, enemies, isHit, fromMs, untilMs }) => [about ?? "", enemies.join("."), isHit ? 1 : 0, Math.trunc(fromMs), Math.trunc(untilMs)].join(",")),
                list(acting, (ids) => ids.join(".")), list(notes, JSON.stringify), move ? `${move.goneMs},${move.lateMs},${move.leftMs}` : ""
            ].join("/")),
            list(sides, ({ pace, off }) => `${pace}.${off.join(".")}`),
            ...(Object.keys(dangers).length > 0 ? [list(dangers, (places) => list(places, ({ x, y, reach, ms }) => `${x},${y},${reach},${Math.trunc(ms)}`))] : []),
            ...(Object.keys(beenTo).length > 0 ? [list(beenTo, (places) => list(places, Math.trunc))] : [])
        ].join("|");
    }
}
