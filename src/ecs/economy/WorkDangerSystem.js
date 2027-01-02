/**
 * Work vehicles and danger (U31, docs/gameplay/work-vehicles.md): one that is shot at, or that has an enemy gun in
 * reach, drops its work and drives to the nearest guns, turret or base of its side. 20 seconds after the last shot it
 * goes back to work. Attacked again at the same place, it leaves that place alone for 3 minutes.
 *
 * This file decides when and where a vehicle flees, and which places are too dangerous. The systems that give it work
 * ask `isFleeing` and `isTooDangerous`. A side knows only the guns that it has seen: they are remembered in
 * `match.knownGuns`, so a saved match goes on with them.
 */

import {
    AIComponent, BuildingComponent, CombatComponent, CommandComponent, Component, HealthComponent, MovementComponent,
    TransformComponent, UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { areSidesEnemies, distanceToEdge, halfSize, hitOn, sideOf } from "../combat/targeting.js";
import { isInGroupOrder } from "../orders/groupOrders.js";
import { canChaseInStance, stanceChaseLimitPx, stanceOf } from "../combat/stances.js";
import { isUnitPanicking } from "../emotion/panic.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { canReach } from "./dockAccess.js";
import { getWorkVehicleRules, isWorkVehicle } from "./workVehicleRules.js";

const LOOK_STEPS = 3;
/** Every vehicle looks round for guns once in this many steps (a second). */
const WATCH_STEPS = 15;
/** Without a shooter, a loss of this share of its health at once was a mine. Pollution and crystal take less. */
const MINE_SHARE = 0.03;
/** An enemy unit drives on: after this long nobody knows where it is. */
const UNIT_KNOWN_MS = 30000;
/** Own guards this near come to help, and look for the shooter for a while. */
const HELP_TILES = 15;
const HELP_MS = 10000;
/** It stops this far behind the guns or the building that it flees to. */
const BEHIND_TILES = 2.5;
/** It only saw a gun and wasn't shot at: then it looks for work again this long after it is out of reach. */
const SEEN_WAIT_MS = 5000;
/** Orders that the vehicle gave itself. */
const OWN_COMMANDS = new Set(["supply", "refuel"]);
const WORKING = new Set(["harvesting", "loading", "unloading"]);
const AWAY = [0, 0.5, -0.5, 1, -1].map((angle) => [Math.cos, Math.sin].map((of) => Math.round(of(angle) * 4096) / 4096));

const length = (x, y) => Math.sqrt(x * x + y * y);
const at = (entity) => entity.getComponent(TransformComponent);

export class FlightComponent extends Component {
    constructor() {
        super();
        this.health = null; // at the last look
        this.hitBy = null; // id of the last shooter
        this.hitMs = null;
        this.untilMs = null; // while it flees
        this.goal = null;
        this.from = null; // where its work was
        this.spots = []; // where it was attacked: { x, y, at, until }
        this.obeyed = null; // the order to work somewhere that it has carried out
        this.direct = null; // the goal to which the way round the guns is too long
    }

    /** Called for every shot that hits it, see recordIncomingFire. */
    hit(shooterId, now) {
        this.hitBy = shooterId;
        this.hitMs = now;
    }

    shiftPosition(shift) {
        this.goal = shift.point(this.goal);
        this.from = shift.point(this.from);
        this.direct = null;
        this.spots = shift.path(this.spots);
    }
}

export const isFleeing = (entity) => (entity.getComponent("FlightComponent")?.untilMs ?? null) !== null;

/** Whether a vehicle had better not work at this place: it was attacked there twice, or its side knows of guns there. */
export function isTooDangerous(entity, place, now) {
    const flight = entity.getComponent("FlightComponent");
    if (!flight) return false;
    const danger = entity.world?.workDangerSystem;
    if (!danger) return false;
    return flight.spots.some((spot) => now < spot.until && length(spot.x - place.x, spot.y - place.y) <= danger.radiusPx)
        || danger.gunsAt(entity, place).length > 0;
}

/**
 * Work this much farther than the work that is too dangerous isn't worth the way: it waits at home until that is quiet.
 * Sent across the whole map instead, vehicles met more enemies than they got away from.
 */
const FARTHER_TILES = 25;
export const isWorthTheWay = (way, dangerousWay, tileSize = DEFAULT_TILE_SIZE) => way <= dangerousWay + FARTHER_TILES * tileSize;

export class WorkDangerSystem extends System {
    constructor(world, { match = null, tileMap = null, pathfinding = null, rules = null } = {}) {
        super(world);
        this.priority = 2.9; // before the vehicles decide on their work, and before PathfindingSystem
        this.requiredComponents = [TransformComponent, UnitComponent];
        this.match = match ?? {};
        this.tileMap = tileMap;
        this.pathfinding = pathfinding;
        this.rules = getWorkVehicleRules(rules);
        if (world) world.workDangerSystem = this;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && (entity.hasComponent(UnitComponent) || entity.hasComponent(BuildingComponent));
    }

    destroy() {
        if (this.world?.workDangerSystem === this) delete this.world.workDangerSystem;
        super.destroy();
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    get radiusPx() {
        return this.rules.dangerRadiusTiles * this.tileSize;
    }

    /** Everything that works without a gun and drives by itself. */
    isWorker(entity) {
        if (!entity.active || entity.destroyed || entity.deployed || entity.hasComponent(CombatComponent)) return false;
        const movement = entity.getComponent(MovementComponent);
        const unit = entity.getComponent(UnitComponent);
        if (!movement || !unit || unit.commanderless || movement.movementClass === "air" || sideOf(entity) === null) return false;
        const mine = entity.getComponent("MobileMineComponent");
        return mine ? !mine.unpacked : Boolean(unit.isBuilder || entity.hasComponent("SupplySourceComponent") || isWorkVehicle(entity));
    }

    update() {
        const tick = this.world.tick ?? 0;
        if (tick % LOOK_STEPS !== 0) return;
        const now = this.world.simTimeMs ?? 0;
        const workers = [];
        const armed = [];
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed || entity.getComponent(HealthComponent)?.isDead) continue;
            if (entity.hasComponent(CombatComponent)) armed.push(entity);
            else if (this.isWorker(entity)) workers.push(entity);
        }
        if (tick % WATCH_STEPS === 0) this.rememberGuns(new Set([...workers.map(sideOf), ...(this.world.teamSystem?.watchingSides() ?? []), ...(this.world.groupTaskSystem?.watchingSides() ?? [])]), armed, now);
        for (const entity of workers.sort((a, b) => a.id - b.id)) {
            if (!entity.hasComponent(FlightComponent)) entity.addComponent(new FlightComponent());
            this.look(entity, entity.getComponent(FlightComponent), armed, now, (tick + entity.id * LOOK_STEPS) % WATCH_STEPS === 0);
        }
    }

    // ------------------------------------------------------------ which guns a side knows of
    /** Turrets stay known until somebody sees that they are gone, units for half a minute. */
    rememberGuns(sides, armed, now) {
        const known = (this.match.knownGuns ??= {});
        for (const side of [...sides].sort()) {
            const guns = (known[side] ?? []).filter((gun) => (gun.until === null
                ? this.world.getEntityById(gun.id)?.active || !this.seesPlace(side, gun)
                : now < gun.until));
            const byId = new Map(guns.map((gun) => [gun.id, gun]));
            for (const entity of armed) {
                const owner = sideOf(entity);
                if (owner === null || !areSidesEnemies(owner, side, this.world)) continue;
                if (this.world.canSeeEntity && !this.world.canSeeEntity(side, entity)) continue;
                if (entity.getComponent(MovementComponent)?.movementClass === "air") continue; // gone before anybody gets there
                const { range } = entity.getComponent(CombatComponent);
                const { x, y } = at(entity);
                byId.set(entity.id, { id: entity.id, x, y, r: range + this.tileSize, until: entity.hasComponent(BuildingComponent) ? null : now + UNIT_KNOWN_MS });
            }
            known[side] = [...byId.values()].sort((a, b) => a.id - b.id);
        }
    }

    seesPlace(side, { x, y }) {
        return this.world.canSeeTile?.(side, Math.floor(x / this.tileSize), Math.floor(y / this.tileSize)) ?? true;
    }

    shiftPosition(shift) {
        for (const guns of Object.values(this.match.knownGuns ?? {})) for (const gun of guns) Object.assign(gun, shift.point(gun));
    }

    gunsAt(entity, { x, y }) {
        const now = this.world.simTimeMs ?? 0;
        return (this.match.knownGuns?.[sideOf(entity)] ?? []).filter((gun) => (gun.until === null || now < gun.until) && length(gun.x - x, gun.y - y) <= gun.r);
    }

    /** The guns that the way of a work vehicle goes round (PathfindingSystem), unless it starts or ends in their reach. */
    zonesFor(entity, goal) {
        const flight = entity.getComponent(FlightComponent);
        if (isInGroupOrder(entity, "scout")) return this.world.scoutSystem?.zonesFor(entity, goal) ?? [];
        const ofGroup = flight ? null : this.world.groupTaskSystem?.zonesFor(entity, goal);
        if (ofGroup?.length > 0) return ofGroup;
        // New units on the way to their team go round known guns too (U49)
        if (!flight && !entity.getComponent(UnitComponent)?.fillsTeamId) return [];
        if (flight?.direct && flight.direct.x === goal.x && flight.direct.y === goal.y) return [];
        const now = this.world.simTimeMs ?? 0;
        const here = at(entity);
        return (this.match.knownGuns?.[sideOf(entity)] ?? []).filter((gun) => (gun.until === null || now < gun.until)
            && length(gun.x - goal.x, gun.y - goal.y) > gun.r && length(gun.x - here.x, gun.y - here.y) > gun.r)
            .map(({ x, y, r }) => ({ x, y, r }));
    }

    /** A way round that is more than twice as long isn't worth it. */
    checkWay(entity, flight) {
        const movement = entity.getComponent(MovementComponent);
        if (!movement.isMoving || movement.path.length === 0 || flight.direct) return;
        const goal = { x: movement.targetX, y: movement.targetY };
        if (this.zonesFor(entity, goal).length === 0) return;
        const here = at(entity);
        let way = 0;
        let last = here;
        for (const point of movement.path.slice(movement.pathIndex)) {
            way += length(point.x - last.x, point.y - last.y);
            last = point;
        }
        if (way <= length(goal.x - here.x, goal.y - here.y) * this.rules.safeDetourMaxRatio + 4 * this.tileSize) return;
        flight.direct = goal;
        movement.setTarget(goal.x, goal.y);
    }

    // ------------------------------------------------------------ one vehicle
    look(entity, flight, armed, now, watches) {
        const health = entity.getComponent(HealthComponent);
        const unit = entity.getComponent(UnitComponent);
        const movement = entity.getComponent(MovementComponent);
        const lost = flight.health === null ? 0 : flight.health - (health?.currentHealth ?? 0);
        flight.health = health?.currentHealth ?? null;
        let isHit = flight.hitMs !== null && now - flight.hitMs <= LOOK_STEPS * 100 && lost > 0;
        const isMine = !isHit && lost > (health?.maxHealth ?? Infinity) * MINE_SHARE;

        if (flight.direct && (flight.direct.x !== movement.targetX || flight.direct.y !== movement.targetY)) flight.direct = null;
        if (unit.canMove === false || isUnitPanicking(entity, now)) return;
        if (this.isOrdered(entity, flight)) {
            if (flight.untilMs !== null) this.calmDown(entity, flight, false);
            if (watches) this.checkWay(entity, flight);
            return;
        }

        let threat = null;
        if (isHit) {
            const shooter = this.world.getEntityById(flight.hitBy);
            threat = shooter?.active && at(shooter) ? shooter : null;
            if (threat && this.standsRifles(entity, threat)) {
                threat = null;
                isHit = false;
            }
        }
        if (!threat && watches) threat = this.gunInReach(entity, armed);
        if (threat || isHit || isMine) {
            this.flee(entity, flight, threat, armed, now, isHit || isMine ? this.rules.fleeWaitSeconds * 1000 : SEEN_WAIT_MS);
            if (isHit && threat) this.callGuards(entity, threat, armed, now);
            return;
        }
        if (flight.untilMs !== null) {
            if (now < flight.untilMs) return;
            // One that doesn't look for work by itself waits until its place is safe
            if (this.returnsToPlace(entity) && flight.from && isTooDangerous(entity, flight.from, now)) flight.untilMs = now + SEEN_WAIT_MS;
            else this.calmDown(entity, flight, true);
        } else if (watches) this.checkWay(entity, flight);
    }

    /** The player's order goes first, also into danger. An order to work somewhere is done once it works there. */
    isOrdered(entity, flight) {
        const unit = entity.getComponent(UnitComponent);
        if (unit.parked || unit.autoWorkEnabled === false) return true;
        const orders = entity.getComponent(CommandComponent);
        const command = orders?.currentCommand;
        if (!command || OWN_COMMANDS.has(command)) return false;
        if (isInGroupOrder(entity)) return true; // with its convoy, also while that waits (U50)
        if (command === "harvest") {
            const target = JSON.stringify(orders.commandTarget ?? null);
            if (flight.obeyed === target) return false;
            const work = entity.getComponent("HarvesterComponent") ?? entity.getComponent("MetalTruckComponent") ?? entity.getComponent("FoodHarvesterComponent");
            if (!work || WORKING.has(work.state)) flight.obeyed = target;
            return flight.obeyed !== target;
        }
        return entity.getComponent(MovementComponent).isMoving;
    }

    /** The nearest enemy in sight that has the vehicle in reach and can hurt it. */
    gunInReach(entity, armed) {
        const side = sideOf(entity);
        const { x, y } = at(entity);
        let best = null;
        let nearest = Infinity;
        for (const enemy of armed) {
            const owner = sideOf(enemy);
            if (owner === null || !areSidesEnemies(owner, side, this.world)) continue;
            const combat = enemy.getComponent(CombatComponent);
            const far = distanceToEdge(x, y, { ...at(enemy), x: at(enemy).x, y: at(enemy).y, ...halfSize(enemy) });
            if (far > combat.range || far >= nearest || far < (combat.minRange ?? 0)) continue;
            if (this.world.canSeeEntity && !this.world.canSeeEntity(side, enemy)) continue;
            if (hitOn(combat, entity, 1, enemy) <= 0 || this.standsRifles(entity, enemy)) continue;
            best = enemy;
            nearest = far;
        }
        return best;
    }

    /** An armoured harvester works on while only rifles shoot at it, until it is down to half. */
    standsRifles(entity, enemy) {
        if (!entity.getComponent(UnitComponent).abilities?.antiRobberyArmour) return false;
        const health = entity.getComponent(HealthComponent);
        return enemy.getComponent(CombatComponent)?.weapon?.warhead === "small-arms" && health.currentHealth > health.maxHealth * this.rules.lowHealthRepairRatio;
    }

    flee(entity, flight, threat, armed, now, waitMs) {
        const movement = entity.getComponent(MovementComponent);
        const here = { x: at(entity).x, y: at(entity).y };
        const danger = threat ? { x: at(threat).x, y: at(threat).y } : here;
        const isNew = flight.untilMs === null;
        if (isNew) {
            this.noteAttack(flight, here, now);
            flight.from = here;
        }
        flight.untilMs = Math.max(flight.untilMs ?? 0, now + waitMs);
        // On its way already, or safe where it stands
        if (!isNew && movement.isMoving && flight.goal && this.isAway(flight.goal, here, danger)) return;
        const goal = this.safePlace(entity, here, danger, armed, threat !== null);
        if (!goal) {
            if (isNew) flight.untilMs = null; // cornered: it goes on working
            return;
        }
        flight.goal = goal;
        const orders = entity.getComponent(CommandComponent);
        if (OWN_COMMANDS.has(orders?.currentCommand)) orders.clearCommands();
        entity.getComponent(UnitComponent).waitReason = "too-dangerous";
        movement.setTarget(goal.x, goal.y);
    }

    noteAttack(flight, { x, y }, now) {
        const avoidMs = this.rules.avoidDangerSeconds * 1000;
        const known = flight.spots.find((spot) => length(spot.x - x, spot.y - y) <= this.radiusPx);
        flight.spots = flight.spots.filter((spot) => spot !== known && now - spot.at < 2 * avoidMs);
        flight.spots.push({ x, y, at: now, until: known ? now + avoidMs : 0 });
    }

    returnsToPlace(entity) {
        return !entity.hasComponent("SupplySourceComponent") && !isWorkVehicle(entity);
    }

    calmDown(entity, flight, goesBack) {
        flight.untilMs = null;
        flight.goal = null;
        const unit = entity.getComponent(UnitComponent);
        if (unit.waitReason === "too-dangerous") unit.waitReason = null;
        // Who has no work that it finds again by itself goes back to where it stood
        const load = entity.getComponent("SupplySourceComponent");
        if (goesBack && flight.from) {
            if (load) load.post ??= flight.from;
            else if (this.returnsToPlace(entity)) entity.getComponent(MovementComponent).setTarget(flight.from.x, flight.from.y);
        }
        flight.from = null;
    }

    // ------------------------------------------------------------ where to
    /** Farther from the danger than now, and not past it. */
    isAway(place, here, danger) {
        const [dx, dy] = [danger.x - here.x, danger.y - here.y];
        const [px, py] = [place.x - here.x, place.y - here.y];
        const far = length(px, py);
        return length(place.x - danger.x, place.y - danger.y) > length(dx, dy) && dx * px + dy * py <= 0.5 * length(dx, dy) * far;
    }

    /** Behind the nearest armed friend, turret or building of its side. A loaded one prefers a refinery. */
    safePlace(entity, here, danger, armed, hasShooter) {
        const side = sideOf(entity);
        const load = entity.getComponent("HarvesterComponent") ?? entity.getComponent("MetalTruckComponent") ?? entity.getComponent("FoodHarvesterComponent");
        const isLoaded = load?.isEmpty?.() === false;
        const now = this.world.simTimeMs ?? 0;
        let best = null;
        const homes = [];
        let hasFriends = false;
        const offer = (friend, rank) => {
            hasFriends = true;
            const { x, y } = at(friend);
            const gap = length(x - danger.x, y - danger.y) || 1;
            const size = halfSize(friend);
            const behind = Math.max(size.halfW, size.halfH) + BEHIND_TILES * this.tileSize;
            const place = { x: x + (x - danger.x) / gap * behind, y: y + (y - danger.y) / gap * behind };
            if (hasShooter && !this.isAway(place, here, danger)) return;
            const far = length(x - here.x, y - here.y);
            if (best && (rank > best.rank || (rank === best.rank && (far > best.far || (far === best.far && friend.id > best.id))))) return;
            if (isTooDangerous(entity, place, now) || !this.isOpen(entity, place)) return;
            best = { ...place, rank, far, id: friend.id };
        };
        for (const friend of armed) {
            if (sideOf(friend) !== side || friend.getComponent(MovementComponent)?.movementClass === "air" || isUnitPanicking(friend, now)) continue;
            offer(friend, 1);
        }
        for (const building of this.entities) {
            const component = building.getComponent(BuildingComponent);
            if (!component || !building.active || building.destroyed || component.constructing || component.isWall || sideOf(building) !== side) continue;
            homes.push(at(building));
            offer(building, isLoaded && component.isDropoff ? 0 : 1);
        }
        if (best) return { x: best.x, y: best.y };
        if (!hasShooter || !hasFriends) return null; // a side without a gun or a building has nowhere to flee to
        // Nobody to flee to on this side of it: away from it, in a curve towards home
        const gap = length(here.x - danger.x, here.y - danger.y);
        const [ux, uy] = gap > 0 ? [(here.x - danger.x) / gap, (here.y - danger.y) / gap] : [1, 0];
        const fromHome = ({ x, y }) => homes.reduce((least, home) => Math.min(least, length(home.x - x, home.y - y)), Infinity);
        for (const tiles of [this.rules.dangerRadiusTiles, this.rules.dangerRadiusTiles / 2]) {
            let nearest = null;
            for (const [c, s] of AWAY) {
                const place = { x: here.x + (ux * c - uy * s) * tiles * this.tileSize, y: here.y + (ux * s + uy * c) * tiles * this.tileSize };
                if (!this.isAway(place, here, danger) || !this.isOpen(entity, place)) continue;
                const far = fromHome(place);
                if (!nearest || far < nearest.far) nearest = { place, far };
            }
            if (nearest) return nearest.place;
        }
        return null;
    }

    isOpen(entity, { x, y }) {
        const { tileMap } = this;
        if (!tileMap) return true;
        const [tx, ty] = [Math.floor(x / tileMap.tileSize), Math.floor(y / tileMap.tileSize)];
        return tileMap.inBounds(tx, ty) && tileMap.isPassable(tx, ty, entity.getComponent(MovementComponent).movementClass, this.world)
            && canReach(entity, x, y, this.pathfinding?.nav);
    }

    /** Own guards nearby go for the shooter when their stance allows it, and find it by its trail as after a chase. */
    callGuards(entity, threat, armed, now) {
        const side = sideOf(entity);
        const here = at(entity);
        for (const friend of armed) {
            if (sideOf(friend) !== side) continue;
            const ai = friend.getComponent(AIComponent);
            const command = friend.getComponent(CommandComponent)?.currentCommand ?? null;
            if (!ai || ai.trailId !== null || ai.escortTargetId || friend.getComponent(CombatComponent).target?.active) continue;
            if ((command !== null && command !== "guard" && command !== "stop") || !friend.hasComponent(MovementComponent)) continue;
            if (friend.getComponent(MovementComponent).isMoving || !canChaseInStance(stanceOf(friend)) || stanceOf(friend) === "return_fire") continue;
            if (length(at(friend).x - here.x, at(friend).y - here.y) > HELP_TILES * this.tileSize) continue;
            // Not farther from its post than its stance allows
            const [dx, dy] = [at(threat).x - ai.spawnX, at(threat).y - ai.spawnY];
            const share = Math.min(1, stanceChaseLimitPx(ai, stanceOf(friend)) * 0.95 / (length(dx, dy) || 1));
            Object.assign(ai, { trailId: threat.id, trailX: ai.spawnX + dx * share, trailY: ai.spawnY + dy * share, trailUntil: now + HELP_MS, helpsAgainst: threat.id });
        }
    }
}
