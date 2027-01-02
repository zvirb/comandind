/**
 * Groups that carry out a general command by themselves (LC01, docs/gameplay/ai-commands.md): "harass the enemy
 * base", "set up an ambush". The player or a model gives the command (`group_task`), this system does the rest with
 * the same orders that a player has: move, attack, guard, capture. What each command does is in `groupTasks/plays.js`.
 *
 * A group knows only what its side sees and saw. Any order of the player's own takes those units back at once
 * (`orderGiven`). All state is in `match.groupTasks`, so saves keep it, and a replay or another computer in the same
 * match comes to the same result without a model.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { executeCommand, COMMAND_TYPES } from "../../core/CommandSystem.js";
import { isArtilleryAttacker } from "../combat/artillerySpotting.js";
import { setStance, stanceOf } from "../combat/stances.js";
import { areSidesEnemies, isAirTarget, sideOf } from "../combat/targeting.js";
import { isWorkVehicle } from "../economy/workVehicleRules.js";
import { drivesItself, isAlive } from "./groupOrders.js";
import { Group } from "./groupTasks/Group.js";
import { PLAYS } from "./groupTasks/plays.js";
import { BOLDNESS, TASK_BY_ID } from "./groupTasks/taskList.js";

/** Every group thinks once a second. */
const THINK_STEPS = 15;
/** Buildings in sight are written down this often. */
const REMEMBER_STEPS = 30;
/** So many results are kept for the player and the model to read. */
const MOST_REPORTS = 12;
/** Nobody attacks these for their own sake. */
const BARRIER = /wall|fence|gate|barricade|dragons-teeth|minefield/;

const at = (entity) => entity.getComponent(TransformComponent);

export const groupTasksOf = (match) => (match ? (match.groupTasks ??= { nextId: 1, list: [], known: {}, reports: [] }) : { nextId: 1, list: [], known: {}, reports: [] });
export const canTakeTask = (entity) => drivesItself(entity) && !isWorkVehicle(entity);
export const isBarrier = (building) => Boolean(building?.isWall) || BARRIER.test(building?.buildingType ?? "");

/** What sort of thing an enemy is, for `hunt` and for reports. */
export function kindOf(entity, tileSize) {
    if (entity.hasComponent(BuildingComponent) && !entity.hasComponent("MobileMineComponent")) return "building";
    const movement = entity.getComponent(MovementComponent);
    if (isAirTarget(entity) || movement?.movementClass === "air") return "air";
    if (isWorkVehicle(entity) || entity.hasComponent("MobileMineComponent") || entity.hasComponent("SupplySourceComponent")) return "truck";
    if (movement?.movementClass === "naval") return "ship";
    if (isArtilleryAttacker(entity, tileSize)) return "artillery";
    if (movement?.movementClass === "infantry" || entity.getComponent(UnitComponent)?.unitClass === "infantry") return "infantry";
    return "tank";
}

/**
 * Carry out a `group_task` command.
 * @param {object} order - a payload from `cleanGroupTask`
 * @param {{world: World, match: object, side: string, playerId: string, entities: Entity[]}} context
 */
export function orderGroupTask(order, { world, match, side, playerId, entities }) {
    const system = world.groupTaskSystem;
    if (!system) return { ok: false, affectedIds: [], reason: "no_group_tasks" };
    if (order.task === "none") {
        const freed = entities.filter((entity) => system.taskOf(entity));
        for (const entity of freed) system.orderGiven(entity);
        if (freed.length > 0) system.order(COMMAND_TYPES.STOP, { entityIds: freed.map(({ id }) => id) }, side);
        return { ok: freed.length > 0, affectedIds: freed.map(({ id }) => id) };
    }
    const units = entities.filter(canTakeTask).sort((a, b) => a.id - b.id);
    const ids = units.map(({ id }) => id);
    const reason = units.length === 0 ? "nobody_can" : system.whyNot(order, units, side);
    if (reason) return { ok: false, affectedIds: [], reason };
    const state = groupTasksOf(match);
    const { task, bold, until, x, y, targetId = null, kind = null, by = "player" } = order;
    const now = world.simTimeMs ?? 0;
    const place = Number.isFinite(x) ? { x, y } : null;
    // The same command for the same units goes on where it is: a model that looks again must not start it anew
    const same = state.list.find((old) => old.side === side && old.task === task && old.targetId === targetId && old.kind === kind
        && old.ids.length === ids.length && old.ids.every((id) => ids.includes(id))
        && (old.place === null ? place === null : place !== null && Math.abs(old.place.x - x) + Math.abs(old.place.y - y) <= 3 * system.map.tileSize));
    if (same) {
        Object.assign(same, { bold, until, by, untilMs: endMs(until, now) });
        return { ok: true, affectedIds: ids, taskId: same.id };
    }
    for (const entity of units) system.orderGiven(entity);
    const healthAtStart = units.reduce((sum, entity) => sum + (entity.getComponent(HealthComponent)?.currentHealth ?? 0), 0);
    const entry = {
        id: state.nextId++, side, playerId, task, bold, until, by, ids, place, targetId, kind,
        startedMs: now, untilMs: endMs(until, now), phase: "start", phaseMs: now, healthAtStart,
        size: ids.length, home: null, avoids: false, say: "start", sayWith: null, orders: {}, stances: {}, data: {}
    };
    entry.home = system.homeOf(side, units);
    state.list.push(entry);
    return { ok: true, affectedIds: ids, taskId: entry.id };
}

const endMs = (until, now) => (typeof until === "number" ? now + until * 60000 : null);

export class GroupTaskSystem extends System {
    constructor(world, { match = null, tileMap = null } = {}) {
        super(world);
        this.priority = 2.85; // before the systems that carry its orders out, and before PathfindingSystem
        this.requiredComponents = [TransformComponent];
        this.match = match ?? {};
        this.tileMap = tileMap;
        this.isOrdering = false;
        this.sights = new Map(); // what each side sees in this step
        this.sightsTick = -1;
        if (world) world.groupTaskSystem = this;
    }

    destroy() {
        if (this.world?.groupTaskSystem === this) delete this.world.groupTaskSystem;
        super.destroy();
    }

    get map() {
        return this.tileMap ?? this.world.tileMap;
    }

    get tasks() {
        return this.match.groupTasks?.list ?? [];
    }

    // ------------------------------------------------------------ orders

    /** Give an order as if the player had: same rules, same systems. */
    order(type, payload, side) {
        const context = this.world.orderQueueSystem?.context ?? { world: this.world, match: this.match, pathfindingSystem: this.world.pathfindingSystem };
        const wasOrdering = this.isOrdering;
        this.isOrdering = true;
        const result = executeCommand({ type, tick: this.world.tick ?? 0, playerId: side, seq: 0, payload: { ...payload, queued: false } }, { ...context, world: this.world, enforceOwnership: false });
        this.isOrdering = wasOrdering;
        return result;
    }

    /** The player gave this unit an order of its own: it belongs to the player again. */
    orderGiven(entity) {
        if (this.isOrdering) return;
        const task = this.taskOf(entity);
        if (!task) return;
        this.release(task, entity);
        task.size--;
        task.healthAtStart -= entity.getComponent(HealthComponent)?.currentHealth ?? 0; // it isn't lost
        if (task.ids.length === 0) task.isOver = true;
    }

    release(task, entity) {
        task.ids = task.ids.filter((id) => id !== entity.id);
        const stance = task.stances[entity.id];
        const orders = entity.getComponent(CommandComponent);
        if (stance && orders) setStance(orders, stance);
        delete task.stances[entity.id];
        delete task.orders[entity.id];
    }

    setStance(task, entity, stance) {
        if (stanceOf(entity) === stance) return;
        task.stances[entity.id] ??= stanceOf(entity);
        this.order(COMMAND_TYPES.STANCE, { entityIds: [entity.id], stance }, task.side);
    }

    taskOf(entity) {
        return entity ? this.tasks.find(({ ids }) => ids.includes(entity.id)) ?? null : null;
    }

    whyNot({ task, targetId }, units, side) {
        const { tileSize } = this.map;
        const target = targetId ? this.world.getEntityById(targetId) : null;
        if (targetId && !(target?.active && isAlive(target))) return "target_gone";
        const isEnemy = target && areSidesEnemies(side, sideOf(target), this.world);
        const needs = TASK_BY_ID.get(task).needs;
        if (target && needs.includes("ward") && sideOf(target) !== side) return "not_your_unit";
        if (target && needs.includes("target") && task !== "capture" && !isEnemy) return "not_an_enemy";
        if (target && isEnemy && this.world.canSeeEntity && !this.world.canSeeEntity(side, target) && !this.knownBuildings(side).some(({ id }) => id === targetId)) return "not_in_sight";
        if (task === "capture" && !units.some((entity) => Group.isEngineer(entity))) return "no_engineers";
        if (task === "air_cover" && !units.some((entity) => Group.hitsAir(entity))) return "no_air_guns";
        if (task === "siege" && !units.some((entity) => entity.getComponent(CombatComponent)?.range >= 3 * tileSize)) return "nobody_can_fight";
        if (TASK_BY_ID.get(task).fights && !units.some((entity) => entity.hasComponent(CombatComponent))) return "nobody_can_fight";
        return null;
    }

    // ------------------------------------------------------------ what a side knows

    /** Every enemy in sight, one list for each side and step. */
    sightOf(side) {
        const tick = this.world.tick ?? 0;
        if (tick !== this.sightsTick) this.sights.clear();
        this.sightsTick = tick;
        if (this.sights.has(side)) return this.sights.get(side);
        const { tileSize } = this.map;
        const list = [];
        for (const entity of this.entities) {
            const owner = sideOf(entity);
            if (owner === null || !entity.active || !isAlive(entity) || !areSidesEnemies(owner, side, this.world)) continue;
            if (this.world.canSeeEntity && !this.world.canSeeEntity(side, entity)) continue;
            const combat = entity.getComponent(CombatComponent);
            const building = entity.getComponent(BuildingComponent);
            const { x, y } = at(entity);
            list.push({
                id: entity.id, entity, x, y, kind: kindOf(entity, tileSize), type: building?.buildingType ?? entity.getComponent(UnitComponent)?.unitType ?? "unit",
                isBarrier: isBarrier(building), isMobile: !building, health: entity.getComponent(HealthComponent)?.currentHealth ?? 1,
                dps: combat ? combat.damage * combat.attackSpeed : 0, range: combat?.damage > 0 ? combat.range : 0, combat: combat?.damage > 0 ? combat : null
            });
        }
        list.sort((a, b) => a.id - b.id);
        this.sights.set(side, list);
        return list;
    }

    knownBuildings(side) {
        return this.match.groupTasks?.known[side] ?? [];
    }

    sees(side, { x, y }) {
        const { tileSize } = this.map;
        return this.world.canSeeTile?.(side, Math.floor(x / tileSize), Math.floor(y / tileSize)) ?? true;
    }

    /** Enemy buildings that a side has seen stay known until it sees that they are gone. */
    remember() {
        const sides = new Set();
        for (const entity of this.entities) if (entity.active && sideOf(entity) !== null) sides.add(sideOf(entity));
        for (const side of [...sides].sort()) {
            const seen = this.sightOf(side).filter(({ isMobile, isBarrier: isWall }) => !isMobile && !isWall);
            const old = this.knownBuildings(side);
            if (seen.length === 0 && old.length === 0) continue;
            const known = new Map();
            for (const entry of old) if (this.world.getEntityById(entry.id)?.active || !this.sees(side, entry)) known.set(entry.id, entry);
            for (const { id, type, x, y, range } of seen) known.set(id, { id, type, x, y, range });
            groupTasksOf(this.match).known[side] = [...known.values()].sort((a, b) => a.id - b.id);
        }
    }

    /** Known enemy guns with their reach, and the side's own buildings. */
    gunsOf(side) {
        const now = this.world.simTimeMs ?? 0;
        return (this.match.knownGuns?.[side] ?? []).filter(({ until }) => until === null || now < until);
    }

    ownOf(side) {
        return [...this.entities].filter((entity) => entity.active && isAlive(entity) && sideOf(entity) === side).sort((a, b) => a.id - b.id);
    }

    baseOf(side) {
        return this.ownOf(side).filter((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return building && !isBarrier(building) && !entity.hasComponent("MobileMineComponent") && !/pylon|rail|pipe|cable/.test(building.buildingType);
        });
    }

    /** Where a beaten group goes: to the headquarters, else the nearest own building, else where it began. */
    homeOf(side, units) {
        const centre = Group.middle(units.map(at));
        const base = this.baseOf(side);
        const hq = base.find((entity) => entity.getComponent(BuildingComponent).buildingType === "hq");
        const near = hq ?? base.map((entity) => ({ entity, off: Group.far(at(entity), centre) })).sort((a, b) => a.off - b.off || a.entity.id - b.entity.id)[0]?.entity;
        const { x, y } = near ? at(near) : centre;
        return { x, y };
    }

    watchingSides() {
        return this.tasks.map(({ side }) => side);
    }

    // ------------------------------------------------------------ every step

    update() {
        const tick = this.world.tick ?? 0;
        if (!this.map) return;
        if (tick % REMEMBER_STEPS === 0) this.remember();
        if (this.tasks.length === 0) return;
        for (const task of [...this.tasks]) if (!task.isOver && (tick + task.id) % THINK_STEPS === 0) this.think(task);
        this.match.groupTasks.list = this.tasks.filter(({ isOver }) => !isOver);
    }

    think(task) {
        const alive = task.ids.map((id) => this.world.getEntityById(id)).filter((entity) => entity?.active && isAlive(entity));
        if (alive.length < task.ids.length) {
            const ids = new Set(alive.map(({ id }) => id));
            for (const id of task.ids) if (!ids.has(id)) { delete task.orders[id]; delete task.stances[id]; }
            task.ids = [...ids];
        }
        if (alive.length === 0) {
            this.end(task, "all_lost");
            return;
        }
        // Who sits in another unit, looks for fuel or runs in panic takes part again afterwards
        const units = alive.filter((entity) => (entity.getComponent(UnitComponent)?.embarkedInId ?? null) === null && entity.getComponent(CommandComponent)?.currentCommand !== "refuel" && drivesItself(entity));
        if (units.length === 0) return;
        const now = this.world.simTimeMs ?? 0;
        const group = new Group(this, task, units, now);
        if (task.untilMs !== null && now >= task.untilMs) {
            this.end(task, "time_over", group);
            return;
        }
        const { stayShare } = BOLDNESS[task.bold];
        if (task.phase !== "home" && group.share < stayShare && TASK_BY_ID.get(task.task).fights) group.phase("home");
        if (task.phase === "home") group.goHome();
        else PLAYS[task.task](group);
    }

    end(task, result, group = null) {
        task.isOver = true;
        const reports = groupTasksOf(this.match).reports;
        reports.push({ id: task.id, side: task.side, task: task.task, result, with: task.sayWith, left: task.ids.length, size: task.size, atMs: this.world.simTimeMs ?? 0 });
        if (reports.length > MOST_REPORTS) reports.shift();
        const moving = (group?.units ?? []).filter((entity) => entity.getComponent(MovementComponent).isMoving);
        for (const id of [...task.ids]) this.release(task, this.world.getEntityById(id));
        if (moving.length > 0) this.order(COMMAND_TYPES.STOP, { entityIds: moving.map(({ id }) => id) }, task.side);
    }

    // ------------------------------------------------------------ for the way, the map, and the state hash

    /** The known guns that their way goes round (PathfindingSystem), while they don't want a fight. */
    zonesFor(entity, goal) {
        const task = this.taskOf(entity);
        if (!task?.avoids) return [];
        return this.gunsOf(task.side).filter((gun) => Group.far(gun, goal) > gun.r && Group.far(gun, at(entity)) > gun.r).map(({ x, y, r }) => ({ x, y, r }));
    }

    shiftPosition(shift) {
        const state = this.match.groupTasks;
        if (!state) return;
        for (const list of Object.values(state.known)) for (const entry of list) Object.assign(entry, shift.point(entry));
        for (const task of state.list) {
            task.home = shift.point(task.home);
            if (task.place) task.place = shift.point(task.place);
            task.orders = {}; // they are given again on the new map
            task.data = {};
            task.phase = task.phase === "home" ? "home" : "start";
        }
    }

    hasActiveState() {
        return this.tasks.length > 0;
    }

    hash() {
        return this.tasks.map(({ id, task, phase, ids, bold, orders }) => [id, task, phase, bold, ids.map((unit) => `${unit}${orders[unit]?.key ?? ""}`).join("+")].join(",")).join("/");
    }
}
