/**
 * What happens to teams by itself (U49): members that die or change sides are gone from the list, and a team that may
 * fill up gets new units of the kinds that it lost.
 *
 * A new unit goes only when nobody gave it an order yet, and when it knows a way that no enemy gun covers that its side
 * has seen (`match.knownGuns`, WorkDangerSystem). Otherwise it stays where it is and tries again later. All state is in
 * the match and on the units, so saves keep it.
 */

import { AIComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { canReach } from "../economy/dockAccess.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { forgetHalf } from "./teamwork.js";
import { dropEmptyTeams, enterTeam, isAlive, teamById } from "./teams.js";

const LOOK_STEPS = 15;
/** After a way that was too dangerous it waits this long. */
const RETRY_MS = 10000;
/** This near to a comrade, in tiles, it has caught up. */
const THERE_TILES = 4;
/** When its team has gone on this far from where it drives to, in tiles, it gets a new goal. */
const MOVED_TILES = 8;

const at = (entity) => entity.getComponent(TransformComponent);
const away = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** How near the line from a to b comes to a point. */
function lineDistance(a, b, point) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const size = dx * dx + dy * dy;
    const t = size > 0 ? Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / size)) : 0;
    return away({ x: a.x + t * dx, y: a.y + t * dy }, point);
}

export class TeamSystem extends System {
    constructor(world, { match, pathfinding = null, tileMap = null } = {}) {
        super(world);
        this.priority = 2.96; // after WorkDangerSystem knows the guns, before PathfindingSystem
        this.requiredComponents = [UnitComponent, MovementComponent];
        this.match = match ?? {};
        this.pathfinding = pathfinding;
        this.tileSize = tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
        if (world) world.teamSystem = this;
    }

    destroy() {
        if (this.world?.teamSystem === this) delete this.world.teamSystem;
        super.destroy();
    }

    get teams() {
        return this.match.teams?.list ?? [];
    }

    /** Sides that need to know where enemy guns are, for WorkDangerSystem. */
    watchingSides() {
        return this.teams.filter(({ fillUp }) => fillUp).map(({ side }) => side);
    }

    /** The player gave it an order of its own: it goes nowhere by itself any more. */
    orderGiven(entity) {
        const unit = entity.getComponent(UnitComponent);
        if (unit) unit.newSinceMs = unit.fillsTeamId = null;
    }

    update() {
        if ((this.world.tick ?? 0) % LOOK_STEPS !== 0 || this.teams.length === 0) return;
        const now = this.world.simTimeMs ?? 0;
        const members = new Map(this.teams.map(({ id }) => [id, []]));
        const recruits = [];
        // Not this.entities: whoever rides in a carrier is still a member
        for (const entity of this.world.entities) {
            const unit = entity.getComponent(UnitComponent);
            if (!unit || !isAlive(entity)) continue;
            if (unit.teamId !== null && unit.teamId !== undefined) {
                // Captured, or its team is gone
                if (teamById(this.match, unit.teamId)?.side === sideOf(entity)) members.get(unit.teamId).push(entity);
                else {
                    unit.teamId = unit.fillsTeamId = null;
                    forgetHalf(unit);
                }
            }
            if (entity.active && (unit.newSinceMs ?? null) !== null) recruits.push(entity);
            else if (entity.active && (unit.fillsTeamId ?? null) !== null) recruits.push(entity);
        }
        if ([...members.values()].some((list) => list.length === 0)) dropEmptyTeams(this.world, this.match);
        recruits.sort((a, b) => a.id - b.id);
        for (const team of this.teams) this.lookForGaps(team, members.get(team.id), now);
        for (const entity of recruits) this.guide(entity, members, now);
    }

    lookForGaps(team, members, now) {
        const have = {};
        for (const entity of members) {
            const { unitType } = entity.getComponent(UnitComponent);
            have[unitType] = (have[unitType] ?? 0) + 1;
        }
        const gaps = {};
        for (const type of Object.keys(team.kinds).sort()) {
            if ((have[type] ?? 0) < team.kinds[type]) gaps[type] = team.gaps[type] ?? now;
        }
        team.gaps = gaps;
    }

    /** How many of a kind a team still lacks when everybody who is on the way has come. */
    lacks(team, type, members, recruit) {
        let lacking = team.kinds[type] ?? 0;
        for (const entity of members) if (entity.getComponent(UnitComponent).unitType === type) lacking--;
        for (const entity of this.entities) {
            const unit = entity.getComponent(UnitComponent);
            if (entity !== recruit && unit.fillsTeamId === team.id && unit.teamId !== team.id && unit.unitType === type && isAlive(entity)) lacking--;
        }
        return lacking > 0;
    }

    /** One new unit: find it a team, look at the way once that is planned, and bring it there. */
    guide(entity, members, now) {
        const unit = entity.getComponent(UnitComponent);
        const movement = entity.getComponent(MovementComponent);
        if (unit.fillsTeamId === null || unit.fillsTeamId === undefined) {
            if (now < (unit.fillAgainMs ?? 0)) return;
            const side = sideOf(entity);
            const team = this.teams.find((one) => one.fillUp && one.side === side && one.gaps[unit.unitType] !== undefined
                && unit.newSinceMs >= one.gaps[unit.unitType] && this.lacks(one, unit.unitType, members.get(one.id) ?? [], entity));
            const goal = team && this.nearest(entity, members.get(team.id));
            if (!goal || this.isCovered(side, goal, goal) || !canReach(entity, goal.x, goal.y, this.pathfinding?.nav ?? null)) return;
            unit.fillsTeamId = team.id;
            if (away(at(entity), goal) > THERE_TILES * this.tileSize) this.send(entity, goal);
            return;
        }
        const team = teamById(this.match, unit.fillsTeamId);
        const comrades = members.get(unit.fillsTeamId)?.filter((other) => other !== entity) ?? [];
        const isMember = unit.teamId === unit.fillsTeamId;
        const goal = this.nearest(entity, comrades);
        if (!team || !goal || (!isMember && !team.fillUp)) {
            this.giveUp(entity, now);
            return;
        }
        if (!isMember) {
            const here = at(entity);
            const isNear = away(here, goal) <= THERE_TILES * this.tileSize;
            const way = this.wayOf(movement, here);
            if (!isNear && !way) { // not planned yet; whoever stands by now found none
                if (!movement.isMoving) this.giveUp(entity, now);
                return;
            }
            if (!isNear && way.some((point, i) => i > 0 && this.isCovered(team.side, way[i - 1], point))) {
                this.giveUp(entity, now);
                return;
            }
            if (!this.lacks(team, unit.unitType, members.get(team.id), entity)) { // somebody else was quicker
                this.giveUp(entity, now);
                return;
            }
            const teamId = team.id;
            enterTeam(this.match, team, entity, false);
            unit.fillsTeamId = teamId;
            members.get(teamId).push(entity);
        }
        if (away(at(entity), goal) <= THERE_TILES * this.tileSize) {
            unit.fillsTeamId = null;
            if (movement.isMoving) this.halt(entity);
        } else if (!movement.isMoving || away({ x: movement.targetX, y: movement.targetY }, goal) > MOVED_TILES * this.tileSize) {
            this.send(entity, goal);
        }
    }

    /** The place of the nearest comrade who is out in the open and has caught up himself. */
    nearest(entity, comrades = []) {
        const here = at(entity);
        let best = null;
        for (const other of comrades) {
            if (!other.active || (other.getComponent(UnitComponent).fillsTeamId ?? null) !== null) continue;
            if (!best || away(at(other), here) < away(best, here)) best = at(other);
        }
        return best && { x: best.x, y: best.y };
    }

    wayOf(movement, here) {
        if (!movement.isMoving) return null;
        if (movement.movementClass === "air") return [here, { x: movement.targetX, y: movement.targetY }];
        return movement.path.length > 0 ? [here, ...movement.path.slice(movement.pathIndex)] : null;
    }

    /** Whether a gun that the side knows of reaches the line from a to b. */
    isCovered(side, a, b) {
        const now = this.world.simTimeMs ?? 0;
        return (this.match.knownGuns?.[side] ?? []).some((gun) => (gun.until === null || now < gun.until) && lineDistance(a, b, gun) <= gun.r);
    }

    send(entity, { x, y }) {
        const ai = entity.getComponent(AIComponent);
        if (ai) ai.isOnOrders = true;
        entity.getComponent(MovementComponent).setTarget(x, y);
        entity.getComponent(CommandComponent)?.issueCommand("move", { x, y });
    }

    halt(entity) {
        entity.getComponent(MovementComponent).stop();
        entity.getComponent(CommandComponent)?.clearCommands();
        const ai = entity.getComponent(AIComponent);
        if (ai) {
            ai.isOnOrders = false;
            ai.setPost?.(at(entity));
        }
    }

    giveUp(entity, now) {
        const unit = entity.getComponent(UnitComponent);
        if (entity.getComponent(MovementComponent).isMoving) this.halt(entity);
        unit.fillsTeamId = null;
        unit.fillAgainMs = now + RETRY_MS;
    }

    // ------------------------------------------------------------ for the state hash
    hasActiveState() {
        return this.teams.length > 0;
    }

    hash() {
        return this.teams.map(({ id, side, number, name, shape, fillUp, kinds, gaps, pace = "careful", off = [] }) => [
            id, side, number ?? 0, name, shape ?? "", fillUp ? 1 : 0, `${pace}.${off.join(".")}`, ...[kinds, gaps].map((list) => Object.keys(list).sort().map((key) => `${key}=${Math.trunc(list[key])}`).join("+"))
        ].join(",")).join("/");
    }
}
