/**
 * Mines (U59, docs/gameplay/teams-and-parade.md): the second truck doesn't drive round the first wreck into the next one.
 *
 * When one of a team hits a mine, all stop and the vehicles near it back out in their own tracks. Somebody under fire who
 * is nearly through goes straight on. A team with engineers or a tank with a dozer blade then clears a lane, one vehicle
 * wide, and goes through it. The others go round the sign that stands there now (ecs/combat/MineSystem.js). Either way
 * they drive in one line, each in the tracks of the one before, so that one more mine hits one and not five. Where the
 * only way leads through a known minefield they stop before it and the player is asked: the same order again means drive
 * on. Computer players drive on at once.
 *
 * They know only where something blew up and the mines that somebody who finds mines sees.
 */

import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { isGroundVehicleTrigger, isMineClearerUnit, isMinePlowUnit } from "../combat/MineSystem.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { endStep, isStepping } from "./teamSteps.js";

/** `rules.json` has the same numbers under `mines`. */
export const MINES_DEFAULTS = Object.freeze({
    freshSeconds: 6,
    nearTiles: 8,
    backTiles: 6,
    backShare: 0.6,
    backSeconds: 15,
    aheadTiles: 5,
    fireSeconds: 5,
    clearTiles: 1.7,
    laneMostTiles: 24,
    clearSeconds: 90,
    gapTiles: 1.8,
    stuckSeconds: 2.5,
    pastTiles: 1,
    fileSeconds: 120
});

/** Ways to try for the lane, away from the straight one. */
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.57, -1.57];
const THERE_TILES = 0.6;

const at = (entity) => entity.getComponent(TransformComponent);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const ordersOf = (entity) => entity.getComponent(CommandComponent);
const far = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const isAt = (sign, { x, y }) => Math.abs(sign.x - x) < 1 && Math.abs(sign.y - y) < 1;

/** How near a point comes to the line from `a` to `b`. */
function distanceToLine(point, a, b) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const along = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return far(point, { x: a.x + dx * along, y: a.y + dy * along });
}

export class Mines {
    constructor(world, { pathfinding = null, match = {}, tileMap = null, rules = null, onAsk = null } = {}) {
        this.id = "mines";
        this.world = world;
        this.pathfinding = pathfinding;
        this.match = match;
        this.tileMap = tileMap;
        this.rules = { ...MINES_DEFAULTS, ...rules };
        this.onAsk = onAsk; // ({ side, sign, entityIds }) when a team stands before a minefield and there is no other way
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    look(group) {
        const signs = this.world.mineSystem?.signsOf(group.side) ?? [];
        if (signs.length === 0) return null;
        const { notes } = group;
        if (notes?.phase) {
            if (notes.phase === "done") return null;
            const hit = this.freshSign(group, group.members.filter(isGroundVehicleTrigger), signs);
            const sign = hit ?? signs.find((one) => isAt(one, notes));
            const isNew = hit && !(notes.phase === "back" && isAt(hit, notes) && hit.atMs === notes.atMs); // they are backing out of this one already
            return sign || notes.phase === "file" ? { about: notes.about, sign, phase: isNew ? "back" : null } : null;
        }
        const going = group.members.filter((entity) => isGroundVehicleTrigger(entity) && ordersOf(entity)?.currentCommand && !ordersOf(entity).commandTarget?.fast
            && movementOf(entity).isMoving && !isStepping(entity));
        if (going.length === 0) return null;
        const hit = this.freshSign(group, going, signs);
        if (hit) return { about: `hit ${Math.round(hit.x)},${Math.round(hit.y)}`, sign: hit, phase: "back" };
        const canClear = group.members.some(isMineClearerUnit);
        if (!canClear && !this.isPlayer(group.side)) return null;
        for (const sign of signs) {
            if (!sign.lane && going.some((entity) => !isMinePlowUnit(entity) && this.leadsThrough(entity, sign, group.side))) {
                return { about: `way ${Math.round(sign.x)},${Math.round(sign.y)}`, sign, phase: canClear ? "clear" : "wait" };
            }
        }
        return null;
    }

    /** Something has just blown up near them, and they haven't backed out of it yet. */
    freshSign(group, vehicles, signs) {
        return signs.find((sign) => group.now - sign.atMs <= this.rules.freshSeconds * 1000 && !sign.knownBy.includes(group.key)
            && vehicles.some((entity) => far(at(entity), sign) <= this.rules.nearTiles * this.tileSize)) ?? null;
    }

    isPlayer(side) {
        return this.match.players?.find(({ id }) => id === side)?.isHuman !== false;
    }

    /** Whether the next stretch of its way crosses the place. Whoever is in it already drives out. */
    leadsThrough(entity, sign, side, tiles = this.rules.aheadTiles) {
        const { path, pathIndex, pathPlanned } = movementOf(entity);
        const radius = this.world.mineSystem.radiusOf(sign, side);
        if (!pathPlanned || far(at(entity), sign) < radius) return false;
        let left = tiles * this.tileSize;
        let from = at(entity);
        for (const point of path.slice(pathIndex)) {
            const length = far(from, point);
            const share = Math.min(1, left / (length || 1));
            const to = { x: from.x + (point.x - from.x) * share, y: from.y + (point.y - from.y) * share };
            if (distanceToLine(sign, from, to) < radius - 1 - this.tileSize / 2) return true;
            left -= length;
            if (left <= 0) return false;
            from = point;
        }
        return false;
    }

    act(group, { about, sign, phase }) {
        const { notes } = group;
        if (!notes.phase || phase) { // also when one more blows up while they are at it
            Object.assign(notes, { about: notes.about ?? about, phase, x: sign.x, y: sign.y, atMs: sign.atMs, sinceMs: group.now, there: [], file: null, lane: null, clearerId: null });
            for (const entity of group.members) unitOf(entity).laneMineId = null;
            if (phase === "back") this.startBack(group, sign);
        }
        if (notes.phase === "back") this.goBack(group, sign);
        if (notes.phase === "clear") this.clearLane(group, sign);
        if (notes.phase === "file") this.goInFile(group);
        if (notes.phase === "wait" && !notes.hasAsked) {
            notes.hasAsked = true;
            this.onAsk?.({ side: group.side, sign, entityIds: group.members.map(({ id }) => id) });
        }
        for (const entity of group.members) {
            const movement = movementOf(entity);
            if (movement && movement.movementClass !== "air") movement.teamHold = notes.phase === "file" ? Boolean(notes.held?.includes(entity.id)) : !isStepping(entity) && !notes.straight?.includes(entity.id);
        }
        return 1;
    }

    // ------------------------------------------------------------ back out
    startBack(group, sign) {
        const { notes, now } = group;
        const isUnderFire = group.members.some((entity) => now - (entity.getComponent(CombatComponent)?.lastAttackedAtMs ?? -Infinity) <= this.rules.fireSeconds * 1000);
        notes.straight = [];
        const near = group.members.filter((entity) => isGroundVehicleTrigger(entity) && far(at(entity), sign) <= this.rules.nearTiles * this.tileSize);
        const ways = new Map(near.map((entity) => [entity, this.wayBack(entity, sign)]));
        // When the last ones hit it, the others have it behind them already
        const through = near.filter((entity) => this.isThrough(entity, sign, ways.get(entity)));
        const goOn = through.length * 2 > near.length ? through : [];
        for (const entity of near) {
            const points = ways.get(entity);
            if (goOn.includes(entity) || (isUnderFire && this.isNearlyThrough(entity, sign, points))) {
                notes.straight.push(entity.id);
                continue;
            }
            if (points.length === 0) continue;
            const end = points[points.length - 1];
            // It may stand beside the nearest of its tracks, and would turn a circle to get to it
            while (points.length > 1 && far(at(entity), points[0]) < this.tileSize) points.shift();
            const { x, y, rotation = 0 } = at(entity);
            const facesIt = Math.cos(rotation) * (points[0].x - x) + Math.sin(rotation) * (points[0].y - y) > 0;
            this.pathfinding.takeRoute(entity, points);
            unitOf(entity).teamStep = { x: end.x, y: end.y, untilMs: now + this.rules.backSeconds * 1000 };
            unitOf(entity).outOfReachReaction = null;
            movementOf(entity).backShare = facesIt ? 0 : this.rules.backShare;
        }
    }

    /** Over its own tracks, and if they don't lead out of the place, on from there straight away from it. */
    wayBack(entity, sign) {
        const points = [];
        const most = this.rules.backTiles * this.tileSize;
        let way = 0;
        let last = at(entity);
        for (const { x, y } of [...(unitOf(entity).trail ?? [])].reverse()) {
            const length = far(last, { x, y });
            if (way + length > most) break;
            if (length < 1) continue;
            way += length;
            points.push(last = { x, y });
        }
        const out = this.world.mineSystem.radiusOf(sign, sideOf(entity)) + this.tileSize;
        const away = far(last, sign);
        if (away < out && away > 1) {
            const end = { x: sign.x + (last.x - sign.x) / away * out, y: sign.y + (last.y - sign.y) / away * out };
            if (this.pathfinding.canDrive(movementOf(entity), last, end)) points.push(end);
        }
        return points;
    }

    /** It happened behind it, so its way back would lead into the place again. */
    isThrough(entity, sign, back) {
        const radius = this.world.mineSystem.radiusOf(sign, sideOf(entity));
        const here = at(entity);
        return far(here, sign) >= radius && back.some((point, i) => distanceToLine(sign, back[i - 1] ?? here, point) < radius);
    }

    /** In the middle of it, with less of it ahead than behind. */
    isNearlyThrough(entity, sign, back) {
        const isOut = (point) => far(point, sign) >= this.world.mineSystem.radiusOf(sign, sideOf(entity));
        if (isOut(at(entity))) return false;
        const lengthOut = (points) => {
            let way = 0;
            let last = at(entity);
            for (const point of points) {
                const length = far(last, point);
                for (let done = 0; done < length; done += this.tileSize / 4) {
                    if (isOut({ x: last.x + (point.x - last.x) * done / length, y: last.y + (point.y - last.y) * done / length })) return way + done;
                }
                way += length;
                last = point;
            }
            return isOut(last) ? way : Infinity;
        };
        const { path, pathIndex } = movementOf(entity);
        return lengthOut(path.slice(pathIndex)) < lengthOut(back);
    }

    goBack(group, sign) {
        const { notes, now } = group;
        let isBusy = false;
        for (const entity of group.members) {
            const step = unitOf(entity).teamStep;
            if (!step || notes.there.includes(entity.id)) continue;
            // Others stand where they stand, so near is good enough
            if (far(at(entity), step) <= this.tileSize || !movementOf(entity).isMoving || now >= step.untilMs) {
                notes.there.push(entity.id);
                movementOf(entity).stop();
                movementOf(entity).backShare = 0;
                step.untilMs = Infinity;
            } else isBusy = true;
        }
        if (isBusy) return;
        sign.knownBy.push(group.key);
        Object.assign(notes, { phase: group.members.some(isMineClearerUnit) ? "clear" : "file", sinceMs: now });
    }

    // ------------------------------------------------------------ on, in one line
    /** The one that stands most goes ahead, and the others drive in its tracks, until the place is behind them. */
    goInFile(group) {
        const { notes, now, side } = group;
        const vehicles = group.members.filter((entity) => isGroundVehicleTrigger(entity) && !notes.straight?.includes(entity.id));
        const goalOf = (entity) => {
            const { currentCommand, commandTarget } = ordersOf(entity) ?? {};
            return ["move", "retreat", "attack"].includes(currentCommand) && commandTarget?.targetId === undefined && Number.isFinite(commandTarget?.x) ? commandTarget : null;
        };
        let going = vehicles.filter(goalOf);
        if (!notes.file) {
            // Who has the place behind it already, or is there, drives on alone and leads nobody
            const ahead = going.filter((entity) => !isStepping(entity) && far(at(entity), goalOf(entity)) < far(notes, goalOf(entity)));
            notes.straight = [...(notes.straight ?? []), ...ahead.map(({ id }) => id)];
            going = going.filter((entity) => !ahead.includes(entity));
        }
        if (going.length === 0 || now - notes.sinceMs > this.rules.fileSeconds * 1000) {
            notes.phase = "done";
            return;
        }
        if (!notes.file) {
            const health = (entity) => (isMinePlowUnit(entity) ? 1e6 : 0) + entity.getComponent(HealthComponent).currentHealth;
            const leader = going.reduce((best, one) => (health(one) > health(best) ? one : best));
            const { x, y } = at(leader);
            for (const entity of group.members) {
                if (isStepping(entity)) endStep(entity);
                unitOf(entity).trail = []; // here it is safe: no need to go back further than this
            }
            notes.file = [leader.id, ...going.filter((one) => one !== leader).sort((a, b) => far(at(a), { x, y }) - far(at(b), { x, y }) || a.id - b.id).map(({ id }) => id)];
            Object.assign(notes, { startX: x, startY: y, isPlanned: false, gone: [leader.id], gate: null });
            movementOf(leader).setTarget(goalOf(leader).x, goalOf(leader).y);
            this.pathfinding.reroute(leader); // its old way knew nothing of the new sign
            // The others keep their goal, and wait for the way
            for (const entity of group.members) if (entity !== leader && goalOf(entity) && !notes.straight?.includes(entity.id)) movementOf(entity).setTarget(goalOf(entity).x, goalOf(entity).y);
        }
        const file = notes.file.map((id) => going.find((entity) => entity.id === id)).filter(Boolean);
        const [leader] = file;
        if (!notes.isPlanned && leader && movementOf(leader).pathPlanned) {
            const signs = this.world.mineSystem.signsOf(side);
            const through = signs.find((sign) => !sign.lane && this.leadsThrough(leader, sign, side, Infinity));
            if (through && this.isPlayer(side) && !isMinePlowUnit(leader)) {
                Object.assign(notes, { phase: "wait", x: through.x, y: through.y });
                return;
            }
            notes.isPlanned = true;
            const way = movementOf(leader).path.slice(movementOf(leader).pathIndex, -1).map(({ x, y }) => ({ x, y }));
            for (const entity of file.slice(1)) {
                const goal = goalOf(entity);
                this.pathfinding.takeRoute(entity, [{ x: notes.startX, y: notes.startY }, ...way.map((point) => ({ ...point })), { x: goal.x, y: goal.y }]);
            }
        }
        // Each waits until the one before it is some way ahead, or doesn't get on
        if (notes.isPlanned) this.letGo(notes, file, now);
        notes.held = notes.isPlanned ? file.map(({ id }) => id).filter((id) => !notes.gone.includes(id)) : group.members.map(({ id }) => id).filter((id) => id !== leader?.id && !notes.straight?.includes(id));
        const last = file[file.length - 1];
        if (notes.isPlanned && this.world.mineSystem.signsOf(side).every((sign) => file.every((entity) => this.isPast(entity, sign, side))) && last) notes.phase = "done";
    }

    letGo(notes, file, now) {
        const i = file.findIndex(({ id }) => !notes.gone.includes(id));
        if (i < 0) return;
        const before = file[i - 1];
        const isSame = before && notes.gate?.id === before.id && far(notes.gate, at(before)) < this.tileSize / 2;
        if (before && !isSame) notes.gate = { id: before.id, x: at(before).x, y: at(before).y, ms: now };
        if (!before || !movementOf(before).isMoving || far(at(file[i]), at(before)) >= this.rules.gapTiles * this.tileSize || now - notes.gate.ms > this.rules.stuckSeconds * 1000) {
            notes.gone.push(file[i].id);
            notes.gate = null;
        }
    }

    /** The place is behind it: nothing of its way comes near any more. */
    isPast(entity, sign, side) {
        const { path, pathIndex, isMoving } = movementOf(entity);
        if (!isMoving) return true;
        const near = this.world.mineSystem.radiusOf(sign, side) + this.rules.pastTiles * this.tileSize;
        const points = [at(entity), ...path.slice(pathIndex)];
        return points.every((point, i) => i === 0 ? far(point, sign) > near : distanceToLine(sign, points[i - 1], point) > near);
    }

    // ------------------------------------------------------------ the lane
    clearLane(group, sign) {
        const { notes, now } = group;
        const clearers = group.members.filter(isMineClearerUnit);
        notes.lane ??= this.laneThrough(group, sign);
        if (clearers.length === 0 || !notes.lane || now - notes.sinceMs > this.rules.clearSeconds * 1000) {
            Object.assign(notes, { phase: "file", sinceMs: now });
            return;
        }
        let clearer = clearers.find(({ id }) => id === notes.clearerId);
        if (!clearer) {
            clearer = clearers.reduce((best, one) => (isMinePlowUnit(one) - isMinePlowUnit(best) || far(at(best), sign) - far(at(one), sign)) > 0 ? one : best);
            Object.assign(notes, { clearerId: clearer.id, isInLane: false });
        }
        const { ax, ay, bx, by } = notes.lane;
        const [start, end] = [{ x: ax, y: ay }, { x: bx, y: by }];
        const mine = isMinePlowUnit(clearer) ? null : this.mineIn(group.side, start, end, at(clearer));
        unitOf(clearer).laneMineId = mine?.id ?? null;
        if (!notes.isInLane && far(at(clearer), start) <= THERE_TILES * this.tileSize) notes.isInLane = true;
        const goal = notes.isInLane ? end : start;
        const { x, y } = mine ? at(mine) : goal;
        unitOf(clearer).teamStep = { x, y, untilMs: now + this.rules.clearSeconds * 1000 };
        if (mine) return; // the mine system sends it there
        if (notes.isInLane && far(at(clearer), end) <= THERE_TILES * this.tileSize) {
            if (this.goOnWithLane(group.side, notes.lane)) return;
            sign.lane = notes.lane;
            // Signs stand close together in one minefield: the lane leads through all that it crosses
            for (const other of this.world.mineSystem.signsOf(group.side)) {
                if (!other.lane && distanceToLine(other, start, end) < this.world.mineSystem.radiusOf(other, group.side)) other.lane = { ...notes.lane };
            }
            Object.assign(notes, { phase: "file", sinceMs: now });
            return;
        }
        const movement = movementOf(clearer);
        if (movement.isMoving && movement.targetX === goal.x && movement.targetY === goal.y) return;
        if (notes.isInLane) this.pathfinding.takeRoute(clearer, [goal]);
        else movement.setTarget(goal.x, goal.y);
    }

    /** With more mines ahead of its end, or inside another sign, the lane gets longer. */
    goOnWithLane(side, lane) {
        const { ax, ay, bx, by } = lane;
        const length = far({ x: ax, y: ay }, { x: bx, y: by });
        const [x, y] = [(bx - ax) / length * this.tileSize, (by - ay) / length * this.tileSize];
        const end = { x: bx, y: by };
        if (length >= this.rules.laneMostTiles * this.tileSize ) return false;
        const isInSign = this.world.mineSystem.signsOf(side).some((sign) => !sign.lane && far(sign, end) < this.world.mineSystem.radiusOf(sign, side));
        if (!isInSign && !this.mineIn(side, end, { x: bx + 3 * x, y: by + 3 * y }, end)) return false;
        const next = { x: bx + 2 * x, y: by + 2 * y };
        if (!this.pathfinding.canDrive({ movementClass: "tracked", navWidth: 1 }, end, next)) return false;
        Object.assign(lane, { bx: next.x, by: next.y });
        return true;
    }

    /** The nearest mine that they see in the lane. */
    mineIn(side, start, end, from) {
        const { mineSystem, stealthSystem } = this.world;
        const mines = mineSystem.getActiveMines().filter((mine) => areSidesEnemies(sideOf(mine), side, this.world) && stealthSystem?.canSideSeeTarget?.(side, mine)
            && distanceToLine(at(mine), start, end) <= this.rules.clearTiles * this.tileSize);
        return mines.sort((a, b) => far(at(a), from) - far(at(b), from) || a.id - b.id)[0] ?? null;
    }

    /** From where they stand straight through the middle of the sign, or turned a little where something is in the way. */
    laneThrough(group, sign) {
        const vehicles = group.members.filter(isGroundVehicleTrigger);
        const standing = vehicles.length > 0 ? vehicles : group.members;
        const from = { x: standing.reduce((sum, one) => sum + at(one).x, 0) / standing.length, y: standing.reduce((sum, one) => sum + at(one).y, 0) / standing.length };
        const length = this.world.mineSystem.radiusOf(sign, group.side) + this.tileSize / 2;
        const way = far(from, sign) || 1;
        const [dx, dy] = [(sign.x - from.x) / way, (sign.y - from.y) / way];
        const widest = standing.reduce((best, one) => (movementOf(one).navWidth > movementOf(best).navWidth ? one : best));
        for (const turn of TURNS) {
            const [x, y] = [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
            const lane = { ax: sign.x - x * length, ay: sign.y - y * length, bx: sign.x + x * length, by: sign.y + y * length };
            if (this.pathfinding.canDrive(movementOf(widest), { x: lane.ax, y: lane.ay }, { x: lane.bx, y: lane.by })) return lane;
        }
        return null;
    }

    /** Everybody goes on with the order that they have. */
    end(entities) {
        for (const entity of entities) {
            const movement = movementOf(entity);
            if (!movement) continue;
            movement.teamHold = false;
            movement.backShare = 0;
            unitOf(entity).laneMineId = null;
            if (!isStepping(entity)) continue;
            endStep(entity);
            const { currentCommand, commandTarget } = ordersOf(entity) ?? {};
            if (["move", "retreat"].includes(currentCommand) && Number.isFinite(commandTarget?.x)) movement.setTarget(commandTarget.x, commandTarget.y);
        }
    }
}
