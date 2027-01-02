/**
 * Shield each other (U53, docs/gameplay/teams-and-parade.md): whoever stands an attack best goes in front.
 *
 * Against the enemy that is worst for the team, members count by what one of its shots is worth in lost material. Those
 * it hardly hurts stand between it and the others. While a unit has a comrade's vehicle of at least its own size in
 * front of it, flat shots do half the damage (ProjectileSystem). Against shells in an arc they spread out instead.
 *
 * Nobody goes more than three tiles from where they stood, and places change once in ten seconds at most. On the way
 * somewhere nobody leaves the way: those who belong behind slow down until the others are ahead.
 */

import {
    AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent
} from "../Component.js";
import { soldierTargetDamageMultiplier } from "../combat/soldierTactics.js";
import { areSidesEnemies, canWeaponHitGround, hitOn, sideOf } from "../combat/targeting.js";
import { TRAJECTORIES, weaponTrajectory } from "../combat/weapons.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { endStep, keepStepping, stepTo } from "./teamSteps.js";

/** Distances in tiles. `rules.json` has the same numbers under `shield`. */
export const SHIELD_DEFAULTS = Object.freeze({
    mostStepTiles: 3,
    changeSeconds: 10,
    noticeTiles: 3,
    frontShare: 0.5,
    behindShare: 0.55,
    gapTiles: 0.5,
    spreadTiles: 2,
    slowShare: 0.5,
    coverShare: 0.5,
    coverTiles: 3.5,
    fightSeconds: 3
});

/** Enemies further away than this many don't change the picture any more. */
const MOST_ENEMIES = 12;
/** Not worth a step below this, in tiles. */
const LEAST_STEP_TILES = 0.35;

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const widthOf = (entity) => movementOf(entity)?.navWidth ?? 1;
const isSoldier = (entity) => movementOf(entity)?.movementClass === "infantry";
const isOnGround = (entity) => movementOf(entity)?.movementClass !== "air";
const worth = (entity) => {
    const health = entity.getComponent(HealthComponent);
    return health.maxHealth > 0 ? (entity.getComponent(UnitComponent)?.cost || health.maxHealth) / health.maxHealth : 1;
};

const lyingShare = (entity) => (isSoldier(entity) && entity.getComponent(UnitComponent).isProne ? entity.getComponent(UnitComponent).proneDamageMultiplier || 0.6 : 1);

export const shootsInAnArc = (entity) => weaponTrajectory(entity.getComponent(CombatComponent)?.weapon, entity.getComponent(UnitComponent)?.unitType ?? null) === TRAJECTORIES.BALLISTIC;

const ARMOURED = new Set(["light", "heavy"]);
const isArmoured = (entity) => ARMOURED.has(entity.getComponent(HealthComponent)?.armorType) && !entity.hasComponent(BuildingComponent);
const killsTanks = (entity) => (entity.getComponent(CombatComponent)?.weapon?.versus?.heavy ?? 0) >= 1;
/** Armed against what drives and walks, and made to stand in the line: no trucks, engineers, anti-aircraft and long-range guns. */
const fightsOnTheGround = (entity) => {
    const combat = entity.getComponent(CombatComponent);
    return Boolean(combat) && combat.damage > 0 && canWeaponHitGround(combat) && !shootsInAnArc(entity);
};

const isOnTheWay = (entity) => movementOf(entity).isMoving && !entity.getComponent(UnitComponent).teamStep && entity.getComponent(CommandComponent)?.currentCommand === "move";

/** What one shot of the enemy from the front costs a team when it hits this member. Which way it faces and whether it lies down doesn't count: that changes all the time. */
export const harmTo = (enemy, member) => hitOn(enemy.getComponent(CombatComponent), member) * soldierTargetDamageMultiplier(enemy, member) * worth(member) / lyingShare(member);

/** What an enemy does to the whole team in a second. */
export function dangerOf(enemy, members) {
    const { attackSpeed } = enemy.getComponent(CombatComponent);
    return members.reduce((sum, member) => sum + harmTo(enemy, member), 0) * (attackSpeed > 0 ? attackSpeed : 1);
}

/** Whether `shield` stands so that a flat shot from a place at `target` has to pass it. */
export function standsBefore(shield, from, target, { tileSize = DEFAULT_TILE_SIZE, reachTiles = SHIELD_DEFAULTS.coverTiles } = {}) {
    if (shield === target || isSoldier(shield) || !isOnGround(shield) || widthOf(shield) < widthOf(target)) return false;
    const there = at(target);
    const [dx, dy] = [from.x - there.x, from.y - there.y];
    const far = length(dx, dy);
    if (far < 1) return false;
    const [ox, oy] = [at(shield).x - there.x, at(shield).y - there.y];
    const along = (ox * dx + oy * dy) / far;
    return along > 0 && along < Math.min(far, reachTiles * tileSize) && Math.abs(ox * dy - oy * dx) / far <= (widthOf(shield) / 2 + 0.15) * tileSize;
}

/** The part of a flat shot that arrives: half behind a comrade's vehicle, for those whose team shields each other now. */
export function shieldedShare(world, shot, target, tileSize = DEFAULT_TILE_SIZE) {
    const ids = target.getComponent(UnitComponent)?.shieldedBy;
    if (!ids || shot.trajectory === TRAJECTORIES.BALLISTIC || !isOnGround(target) || !Number.isFinite(shot.startX)) return 1;
    const from = { x: shot.startX, y: shot.startY };
    const rules = { ...SHIELD_DEFAULTS, ...world.shieldRules };
    const isBehind = ids.some((id) => {
        const shield = world.getEntityById(id);
        return shield?.active && standsBefore(shield, from, target, { tileSize, reachTiles: rules.coverTiles });
    });
    return isBehind ? rules.coverShare : 1;
}

export class ShieldEachOther {
    constructor(world, { tileMap = null, pathfinding = null, rules = null } = {}) {
        this.id = "shield";
        this.world = world;
        this.tileMap = tileMap;
        this.pathfinding = pathfinding;
        this.rules = { ...SHIELD_DEFAULTS, ...rules };
        this.armed = { tick: -1, list: [] };
        world.shieldRules = this.rules;
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    /** Everybody with a weapon against something on the ground, once a step. */
    armedNow() {
        const tick = this.world.tick ?? 0;
        if (this.armed.tick !== tick) {
            const list = [];
            for (const entity of this.world.entities) {
                if (!entity.active || !entity.hasComponent(CombatComponent) || !entity.hasComponent(TransformComponent) || sideOf(entity) === null) continue;
                const building = entity.getComponent(BuildingComponent);
                if (building && (building.constructing || building.powered === false || building.holdFire || building.crewEmpty)) continue;
                list.push(entity);
            }
            this.armed = { tick, list };
        }
        return this.armed.list;
    }

    /** Enemies in sight that reach the team soon, the nearest first. */
    enemiesNear(group, members) {
        const near = [];
        const sides = new Map();
        const centre = middle(members.map(at));
        const wide = Math.max(...members.map((entity) => length(at(entity).x - centre.x, at(entity).y - centre.y)));
        for (const enemy of this.armedNow()) {
            const side = sideOf(enemy);
            if (!sides.has(side)) sides.set(side, areSidesEnemies(side, group.side, this.world));
            if (!sides.get(side)) continue;
            const { x, y } = at(enemy);
            const { range } = enemy.getComponent(CombatComponent);
            const far = length(x - centre.x, y - centre.y) - wide;
            if (far > range + this.rules.noticeTiles * this.tileSize) continue;
            if (this.world.canSeeEntity && !this.world.canSeeEntity(group.side, enemy)) continue;
            near.push({ enemy, far });
        }
        return near.sort((a, b) => a.far - b.far || a.enemy.id - b.enemy.id).slice(0, MOST_ENEMIES).map(({ enemy }) => enemy);
    }

    look(group) {
        // In a convoy, while scouting and as a guard without an enemy everybody has a place already
        const members = group.members.filter((entity) => isOnGround(entity) && entity.hasComponent(HealthComponent) && !entity.getComponent(UnitComponent)?.teamTurn && !["convoy", "scout"].includes(entity.getComponent(CommandComponent)?.currentCommand)
            && !(entity.getComponent(AIComponent)?.escortTargetId && !entity.getComponent(CombatComponent)?.target?.active));
        if (members.length < 2) return null;
        let worst = null;
        let most = 0;
        const enemies = this.enemiesNear(group, members);
        for (const enemy of enemies) {
            const danger = dangerOf(enemy, members);
            if (danger > most) [worst, most] = [enemy, danger];
        }
        if (!worst) return null;
        const isArc = shootsInAnArc(worst);
        // A tank killer in the hands of soldiers is beaten by soldiers: there it counts what a hit costs
        const byWorth = isSoldier(worst);
        const harm = new Map(members.map((member) => [member.id, harmTo(worst, member) / (byWorth ? 1 : worth(member) * member.getComponent(HealthComponent).maxHealth)]));
        const top = Math.max(...harm.values());
        let front = members.filter(({ id }) => harm.get(id) <= top * this.rules.frontShare);
        let behind = members.filter(({ id }) => harm.get(id) >= top * this.rules.behindShare);
        if (!byWorth && killsTanks(worst)) {
            // Against tanks everybody fights who can. Only those who can't stand behind the tanks
            behind = members.filter((entity) => !fightsOnTheGround(entity));
            front = members.filter((entity) => !behind.includes(entity) && !isSoldier(entity));
        }
        if (!isArc && (front.length === 0 || behind.length === 0)) return null;
        return { enemies: enemies.map(({ id }) => id), worst, hasArmour: enemies.some(isArmoured), isArc, front, behind, members };
    }

    act(group, { worst, hasArmour, isArc, front, behind, members }) {
        const { now, notes } = group;
        const movers = new Set(group.movers);
        if (front.some((entity) => entity.getComponent(CombatComponent)?.target?.active)) notes.foughtMs = now;
        const isFought = notes.foughtMs !== undefined && now - notes.foughtMs < this.rules.fightSeconds * 1000;
        const isLate = (notes.changedMs ?? null) === null || now - notes.changedMs >= this.rules.changeSeconds * 1000;
        let stepping = 0;
        for (const entity of members) {
            const unit = entity.getComponent(UnitComponent);
            unit.shieldedBy = isArc ? null : members.filter((other) => other !== entity && !isSoldier(other) && widthOf(other) >= widthOf(entity)).map(({ id }) => id);
            // While those in front fight, the others stay behind them, unless they were sent against somebody
            const stays = isFought && !isArc && movers.has(entity) && !isOnTheWay(entity) && behind.includes(entity) && this.isSafe(entity, at(worst), front) && this.staysBehind(entity, worst, hasArmour);
            if (stays && !entity.getComponent(UnitComponent).teamStep && !isLate) stepTo(entity, at(entity), now);
            if (keepStepping(entity, now, this.tileSize, stays)) stepping++;
            if (!movers.has(entity)) endStep(entity);
        }
        const marching = members.filter((entity) => movementOf(entity).isMoving && !entity.getComponent(UnitComponent).teamStep && entity.getComponent(CommandComponent)?.currentCommand);
        const isSentOn = marching.some(isOnTheWay); // and shoots on the way
        if (isSentOn || (!isFought && marching.length * 2 > members.length)) {
            notes.homes = null;
            return isArc ? 0 : this.march(marching, worst, front, behind);
        }
        for (const entity of members) movementOf(entity).teamCap = null;

        const danger = at(worst);
        const kind = isArc ? "arc" : "flat";
        if (!notes.homes) Object.assign(notes, { homes: {}, changedMs: null });
        for (const entity of members) notes.homes[entity.id] ??= { x: at(entity).x, y: at(entity).y };
        if ((!isLate && !notes.isPassing) || stepping > 0) return isFought ? 0 : 1;
        const places = isArc ? this.spread(members, notes.homes) : this.placesFor(danger, worst, front, behind, notes.homes, hasArmour, !notes.isPassing);
        let moved = false;
        for (const [entity, place] of places) {
            if (!movers.has(entity) || !this.isFree(entity, place)) continue;
            if (length(place.x - at(entity).x, place.y - at(entity).y) < LEAST_STEP_TILES * this.tileSize) continue;
            stepTo(entity, place, now);
            moved = true;
        }
        // Once the vehicles are past them, the soldiers close in behind: the second half of the same change
        notes.isPassing = Boolean(places.hasToWait) && moved;
        if (moved) Object.assign(notes, { changedMs: now, kind });
        return isFought ? 0 : 1;
    }

    /** Whether a vehicle stands between it and the danger. */
    isSafe(entity, danger, walls) {
        return walls.some((wall) => standsBefore(wall, danger, entity, { tileSize: this.tileSize, reachTiles: this.rules.coverTiles }));
    }

    /**
     * Whether somebody waits behind the others and doesn't run up to the enemy: not with an order
     * against somebody, not with a tank killer when there are tanks, and not
     * when it reaches further than the enemy.
     */
    staysBehind(entity, worst, hasArmour) {
        if (entity.getComponent(CommandComponent)?.commandTarget?.targetId) return false;
        const reach = (one) => one.getComponent(CombatComponent)?.range ?? 0;
        return !(hasArmour && killsTanks(entity)) && reach(entity) <= reach(worst);
    }

    end(entities) {
        for (const entity of entities) {
            endStep(entity);
            entity.getComponent(UnitComponent).shieldedBy = null;
            if (movementOf(entity)) movementOf(entity).teamCap = null;
        }
    }

    /** On the way: who belongs behind lets the others go ahead, if that is where the danger is. Returns how much it slows them. */
    march(marching, worst, front, behind) {
        const centre = middle(marching.map(at));
        const goal = middle(marching.map(movementOf).map(({ targetX, targetY }) => ({ x: targetX, y: targetY })));
        const [gx, gy] = [goal.x - centre.x, goal.y - centre.y];
        const [dx, dy] = [at(worst).x - centre.x, at(worst).y - centre.y];
        const far = length(gx, gy);
        const isAhead = far > this.tileSize && (gx * dx + gy * dy) > 0.5 * far * length(dx, dy);
        const along = (entity) => ((at(entity).x - centre.x) * gx + (at(entity).y - centre.y) * gy) / far;
        const leaders = front.filter((entity) => marching.includes(entity)).map(along);
        let held = 0;
        for (const entity of marching) {
            const movement = movementOf(entity);
            const isHeld = isAhead && leaders.length > 0 && behind.includes(entity)
                && along(entity) > Math.max(...leaders) - (this.rules.gapTiles + 1) * this.tileSize;
            movement.teamCap = isHeld ? movement.speed * this.rules.slowShare : null;
            if (isHeld) held++;
        }
        return held > 0 ? 1 - this.rules.slowShare : 0;
    }

    /** Where everybody should stand against one enemy, for those who don't stand well yet. */
    placesFor(danger, worst, front, behind, homes, hasArmour, waits = false) {
        let hasToWait = false;
        const { tileSize, rules } = this;
        const all = [...front, ...behind];
        const centre = middle(all.map(({ id }) => homes[id]));
        const far = length(danger.x - centre.x, danger.y - centre.y);
        const places = new Map();
        if (far < tileSize) return places;
        const [ux, uy] = [(danger.x - centre.x) / far, (danger.y - centre.y) / far];
        const alongOf = ({ x, y }) => (x - centre.x) * ux + (y - centre.y) * uy;
        const asideOf = ({ x, y }) => (y - centre.y) * ux - (x - centre.x) * uy;
        const point = (along, aside) => ({ x: centre.x + ux * along - uy * aside, y: centre.y + uy * along + ux * aside });
        const inOrder = (list) => [...list].sort((a, b) => asideOf(at(a)) - asideOf(at(b)) || a.id - b.id);
        const walls = inOrder(front.filter((entity) => !isSoldier(entity)));
        const scouts = inOrder(front.filter(isSoldier));
        const reachOf = (entity) => (entity.getComponent(CombatComponent)?.range ?? Infinity);
        const enemyReach = reachOf(worst);
        const blast = worst.getComponent(CombatComponent).weapon?.splash?.radius ?? 0; // flames lick round a tank
        const isFar = (entity) => length(at(entity).x - danger.x, at(entity).y - danger.y) > enemyReach + tileSize;
        const open = inOrder(behind.filter((entity) => !this.isSafe(entity, danger, walls) && !(isFar(entity) && shootsInAnArc(entity)) && !(fightsOnTheGround(entity) && reachOf(entity) > enemyReach))); // whoever reaches further keeps shooting

        // Vehicles go in front of those who stand in the open, no further than it takes
        const line = Math.max(0, ...open.map((entity) => alongOf(at(entity))));
        for (const wall of walls) {
            if (open.length === 0 || killsTanks(worst)) break; // no step towards a gun that kills tanks
            if (reachOf(wall) > enemyReach + tileSize) continue; // it can hit them where they can't hit it
            const needed = line + (widthOf(wall) / 2 + rules.gapTiles) * tileSize;
            if (alongOf(at(wall)) < needed) places.set(wall, this.within(homes[wall.id], point(needed, asideOf(homes[wall.id]))));
        }
        // Soldiers ahead and to both sides of the vehicles that they keep anti-tank teams from
        scouts.forEach((entity, i) => {
            const lead = Math.max(...behind.map((other) => alongOf(at(other))));
            if (alongOf(at(entity)) >= lead - tileSize) return;
            const side = asideOf(homes[entity.id]) + (i * 2 < scouts.length ? -1 : 1) * tileSize;
            places.set(entity, this.within(homes[entity.id], point(lead, side)));
        });
        // The others behind one of the vehicles. Until it has driven past them they only leave its lane
        const taken = walls.map(() => []);
        open.forEach((entity, i) => {
            const fits = walls.map((wall, k) => k).filter((k) => widthOf(walls[k]) >= widthOf(entity));
            if (fits.length === 0) return;
            const k = fits[Math.min(fits.length - 1, Math.floor(i * fits.length / open.length))];
            const wall = walls[k];
            const before = places.get(wall) ?? at(wall);
            // As the enemy sees the vehicle: how far behind it, and how far beside that line
            const [wx, wy] = [danger.x - before.x, danger.y - before.y];
            const w = length(wx, wy);
            if (w < 1) return;
            const [ox, oy] = [at(entity).x - before.x, at(entity).y - before.y];
            const aside = (oy * wx - ox * wy) / w / tileSize;
            const behindIt = (back, side) => ({ x: before.x + (-wx * back - wy * side) / w * tileSize, y: before.y + (-wy * back + wx * side) / w * tileSize });
            const half = (widthOf(wall) + widthOf(entity)) / 2;
            const own = -(ox * wx + oy * wy) / w / tileSize;
            const wallNow = -((at(wall).x - before.x) * wx + (at(wall).y - before.y) * wy) / w / tileSize;
            let place;
            if (waits && places.has(wall) && wallNow > own - half) {
                hasToWait = true;
                if (Math.abs(aside) > half) return;
                place = behindIt(own, (aside < 0 ? -1 : 1) * (half + 0.2));
            } else {
                const room = widthOf(entity) + 0.2;
                let back = Math.max(own, half + rules.gapTiles + blast);
                for (const other of taken[k].sort((a, b) => a - b)) if (Math.abs(other - back) < room) back = other + room;
                taken[k].push(back);
                const most = Math.max(0.3, (widthOf(wall) - widthOf(entity)) * 0.3);
                place = behindIt(Math.min(back, rules.coverTiles - 0.3), Math.max(-most, Math.min(most, aside)));
            }
            place = this.within(homes[entity.id], place);
            // Whoever shoots now must still reach it from there, unless it is to wait behind
            const target = entity.getComponent(CombatComponent)?.target;
            if (target?.active && !this.staysBehind(entity, worst, hasArmour) && length(at(target).x - place.x, at(target).y - place.y) > reachOf(entity)) return;
            places.set(entity, place);
        });
        places.hasToWait = hasToWait;
        return places;
    }

    /** Apart from each other, so that one shell doesn't hit them all. */
    spread(members, homes) {
        const least = this.rules.spreadTiles * this.tileSize;
        const spots = members.map((entity) => ({ x: at(entity).x, y: at(entity).y }));
        for (let round = 0; round < 6; round++) {
            for (let i = 0; i < spots.length; i++) {
                for (let j = i + 1; j < spots.length; j++) {
                    let [dx, dy] = [spots[j].x - spots[i].x, spots[j].y - spots[i].y];
                    let far = length(dx, dy);
                    if (far >= least) continue;
                    if (far < 1) [dx, dy, far] = [1, (i + j) % 2 ? 1 : -1, Math.SQRT2];
                    const push = (least - Math.min(far, least)) / 2 / far;
                    spots[i] = { x: spots[i].x - dx * push, y: spots[i].y - dy * push };
                    spots[j] = { x: spots[j].x + dx * push, y: spots[j].y + dy * push };
                }
            }
        }
        return new Map(members.map((entity, i) => [entity, this.within(homes[entity.id], spots[i])]));
    }

    /** At most three tiles from where somebody stood. */
    within(home, { x, y }) {
        const most = this.rules.mostStepTiles * this.tileSize;
        const far = length(x - home.x, y - home.y);
        const share = far > most ? most / far : 1;
        return { x: Math.round(home.x + (x - home.x) * share), y: Math.round(home.y + (y - home.y) * share) };
    }

    isFree(entity, place) {
        const { movementClass, navWidth } = movementOf(entity);
        const paths = this.pathfinding;
        return !paths?.nav || paths.canDrive({ movementClass, navWidth }, at(entity), place);
    }
}

function middle(points) {
    const sum = points.reduce((all, { x, y }) => ({ x: all.x + x, y: all.y + y }), { x: 0, y: 0 });
    return { x: sum.x / points.length, y: sum.y / points.length };
}
