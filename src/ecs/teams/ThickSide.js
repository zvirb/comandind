/**
 * Tanks turn their thick side to the enemy, and back away (U54, docs/gameplay/teams-and-parade.md).
 *
 * A tank of a team that stands turns its hull so that the guns which reach it do the least harm. Sent away from such a
 * gun, it drives backwards for some tiles, if that costs it less than to turn round and show its tail.
 *
 * Only tanks with a turret: who aims with the hull goes on doing that, and light vehicles are as thin in front as
 * behind. It never changes where somebody was sent or whom it shoots at.
 */

import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { DEFAULT_ACCURACY_RULES, accuracyAt } from "../combat/accuracy.js";
import { traceDirectFireObstacle } from "../combat/lineOfFire.js";
import { areSidesEnemies, hitOn, sideOf } from "../combat/targeting.js";
import { armourZone, flankArmourOf } from "../combat/turretAndFlank.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { hasHandling, hullOf } from "../../pathfinding/Handling.js";

/** `rules.json` has the same numbers under `thickSide`. */
export const THICK_SIDE_DEFAULTS = Object.freeze({
    backShare: 0.7,
    backTiles: 8,
    noticeTiles: 1,
    leastShare: 0.02,
    gainShare: 0.03,
    squareDeg: 45
});

/** A turret that turns less far than this needs the hull to aim. */
const FREE_TURRET_DEG = 180;
/** So far along its way a tank looks where it goes, in tiles. */
const LOOK_TILES = 3;
/** And it counts so many shots of each gun. */
const MOST_SHOTS = 24;
/** Who backs away goes on so many tiles out of reach, or a gun that follows would turn it round and back again. */
const CHASED_TILES = 2;
/** Cosine between the way and the gun from which on the way counts as leading away from it. */
const AWAY = -0.25;

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);

/** Whether it is a tank that has a thick side to turn. */
export function hasThickSide(entity, combatRules = null) {
    const combat = entity.getComponent(CombatComponent);
    const movement = entity.getComponent(MovementComponent);
    if (!combat || !(combat.damage > 0) || !movement || movement.movementClass === "air" || !hasHandling(movement)) return false;
    if (combat.hasTurret === false || (combat.fireArcDeg ?? 360) < FREE_TURRET_DEG) return false;
    return flankArmourOf(entity, combatRules) !== null;
}

/** The ways to the guns, as a hull could face them: each gun, the middle of each two, and the middle of all. */
function facings(guns) {
    const list = guns.map(({ x, y }) => [x, y]);
    for (let i = 0; i < guns.length; i++) {
        for (let j = i + 1; j < guns.length; j++) list.push([guns[i].x + guns[j].x, guns[i].y + guns[j].y]);
    }
    list.push(guns.reduce(([x, y], gun) => [x + gun.x * gun.harm, y + gun.y * gun.harm], [0, 0]));
    return list.map(([x, y]) => [x, y, length(x, y)]).filter(([, , far]) => far > 1e-6).map(([x, y, far]) => ({ x: x / far, y: y / far }));
}

const harmOf = (guns, armour, hull) => guns.reduce((sum, gun) => sum + gun.harm * armourZone(armour, hull.x * gun.x + hull.y * gun.y).multiplier, 0);

/**
 * Which way the hull should point, or null if it is as good as it is.
 * @param {{x: number, y: number, harm: number}[]} guns unit vectors to them, and what each does in a second from the front
 */
export function bestFacing(guns, armour, hull, { gainShare, squareDeg } = THICK_SIDE_DEFAULTS) {
    let best = null;
    let least = Infinity;
    // Of ways that cost the same, the one nearest to the worst gun
    const worst = guns.reduce((a, b) => (b.harm > a.harm ? b : a));
    for (const way of facings(guns)) {
        const harm = harmOf(guns, armour, way);
        const isSame = Math.abs(harm - least) < 1e-9;
        if (harm < least - 1e-9 || (isSame && way.x * worst.x + way.y * worst.y > best.x * worst.x + best.y * worst.y + 1e-9)) [best, least] = [way, Math.min(harm, least)];
    }
    if (!best) return null;
    const now = harmOf(guns, armour, hull);
    const isSquare = hull.x * best.x + hull.y * best.y >= Math.cos(squareDeg * Math.PI / 180);
    return now <= least * (1 + gainShare) && isSquare ? null : best;
}

export class ThickSide {
    /** `eyes` is the ShieldEachOther of the match: it knows the armed enemies in sight. */
    constructor(world, { eyes, tileMap = null, rules = null, combatRules = null, hitSeconds = 5 } = {}) {
        this.id = "armour";
        this.world = world;
        this.eyes = eyes;
        this.tileMap = tileMap;
        this.rules = { ...THICK_SIDE_DEFAULTS, ...rules };
        this.combatRules = combatRules;
        this.hitMs = hitSeconds * 1000;
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    look(group) {
        const tanks = group.members.filter((entity) => hasThickSide(entity, this.combatRules));
        if (tanks.length === 0) return null;
        const enemies = new Set(this.eyes.enemiesNear(group, tanks));
        // A gun that nobody saw has given itself away with its shot
        for (const entity of tanks) {
            const { lastAttackerId, lastAttackedAtMs } = entity.getComponent(CombatComponent);
            if (!Number.isInteger(lastAttackerId) || group.now - lastAttackedAtMs > this.hitMs) continue;
            const enemy = this.world.getEntityById(lastAttackerId);
            if (enemy?.active && enemy.hasComponent(CombatComponent) && areSidesEnemies(sideOf(enemy), group.side, this.world)) enemies.add(enemy);
        }
        const threats = new Map(tanks.map((entity) => [entity, this.gunsOn(entity, enemies, entity.getComponent(MovementComponent).backShare > 0 ? CHASED_TILES : 0)]));
        const ids = new Set([...threats.values()].flatMap((guns) => guns.map(({ id }) => id)));
        return ids.size > 0 ? { enemies: [...ids], threats } : null;
    }

    /** The guns that reach a tank and hurt it, as seen from there. */
    gunsOn(entity, enemies, moreTiles = 0) {
        const here = at(entity);
        const { maxHealth } = entity.getComponent(HealthComponent);
        const guns = [];
        for (const enemy of enemies) {
            const combat = enemy.getComponent(CombatComponent);
            const there = at(enemy);
            const [dx, dy] = [there.x - here.x, there.y - here.y];
            const far = length(dx, dy);
            const reach = combat.range + (this.rules.noticeTiles + moreTiles) * this.tileSize;
            if (far < 1 || far > reach || enemy.getComponent(MovementComponent)?.movementClass === "air") continue;
            const hit = hitOn(combat, entity);
            if (hit < maxHealth * this.rules.leastShare) continue;
            const perSecond = combat.attackSpeed > 0 ? combat.attackSpeed : 1;
            guns.push({ id: enemy.id, enemy, x: dx / far, y: dy / far, hit, harm: hit * perSecond, perSecond, reach });
        }
        return guns.sort((a, b) => a.id - b.id);
    }

    act(group, { threats }) {
        const { notes } = group;
        notes.from ??= {};
        for (const entity of group.members) {
            const guns = threats.get(entity) ?? [];
            const movement = entity.getComponent(MovementComponent);
            if (!movement) continue;
            if (guns.length === 0) {
                movement.backShare = 0;
                delete notes.from[entity.id];
            } else if (movement.isMoving) this.drive(entity, movement, guns, group);
            else {
                movement.backShare = 0;
                delete notes.from[entity.id];
                if (!movement.braking) this.turn(entity, movement, guns);
            }
        }
    }

    end(entities) {
        for (const entity of entities) {
            const movement = entity.getComponent(MovementComponent);
            if (movement) movement.backShare = 0;
        }
    }

    turn(entity, movement, guns) {
        const { hullX, hullY } = hullOf(movement, at(entity));
        const best = bestFacing(guns, flankArmourOf(entity, this.combatRules), { x: hullX, y: hullY }, this.rules);
        if (!best) return;
        movement.arrivalHeading = null; // it would turn it back to where the group looked when it arrived
        movement.aimX = best.x;
        movement.aimY = best.y;
    }

    /** On the way: backwards, if it leads away from the guns and costs less that way. */
    drive(entity, movement, guns, { now, notes }) {
        const here = at(entity);
        const from = notes.from[entity.id];
        const way = this.wayOf(entity, movement);
        const sum = guns.reduce(({ x, y }, gun) => ({ x: x + gun.x * gun.harm, y: y + gun.y * gun.harm }), { x: 0, y: 0 });
        const isAway = way && way.x * sum.x + way.y * sum.y < AWAY * length(sum.x, sum.y);
        if (!isAway || ["convoy", "scout"].includes(entity.getComponent(CommandComponent)?.currentCommand)) {
            movement.backShare = 0;
            delete notes.from[entity.id];
            return;
        }
        if (from) {
            if (movement.backShare > 0 && length(here.x - from.x, here.y - from.y) >= this.rules.backTiles * this.tileSize) movement.backShare = 0;
            return; // decided once for each way back
        }
        notes.from[entity.id] = { x: Math.round(here.x), y: Math.round(here.y) };
        if (this.isBetterBackwards(entity, movement, guns, way, now)) movement.backShare = this.rules.backShare;
    }

    /** The points of its route, and where it leads in the next tiles, as a unit vector. */
    wayOf(entity, { path, pathIndex, targetX, targetY }) {
        const here = at(entity);
        const points = path.length > 0 ? path.slice(pathIndex) : [{ x: targetX, y: targetY }];
        let last = here;
        let gone = 0;
        let ahead = null;
        for (const point of points) {
            gone += length(point.x - last.x, point.y - last.y);
            last = point;
            if (gone >= LOOK_TILES * this.tileSize) {
                ahead = point;
                break;
            }
        }
        ahead ??= last;
        const far = length(ahead.x - here.x, ahead.y - here.y);
        return far < 1 ? null : { x: (ahead.x - here.x) / far, y: (ahead.y - here.y) / far, points };
    }

    /** What the guns will do to it until it is out of their reach or sight, forwards against backwards. */
    isBetterBackwards(entity, movement, guns, way, now) {
        const armour = flankArmourOf(entity, this.combatRules);
        const { hullX, hullY } = hullOf(movement, at(entity));
        const { backShare, backTiles } = this.rules;
        const speed = Math.max(1, movement.speed);
        const tail = { x: -way.x, y: -way.y };
        const most = backTiles * this.tileSize;
        const turnSeconds = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y))) * 180 / Math.PI / movement.turnRate;
        const hull = { x: hullX, y: hullY };
        const turn = (from, to) => ({ seconds: turnSeconds(from, to), speed: 0, hull: half(from, to) });
        const forwards = [turn(hull, way), { seconds: Infinity, speed, hull: way }];
        const backwards = [turn(hull, tail), { seconds: most / (speed * backShare), speed: speed * backShare, hull: tail }, turn(tail, way), { seconds: Infinity, speed, hull: way }];
        const harmBy = (drive) => guns.reduce((sum, gun) => sum + this.harmOnTheWay(gun, drive, armour, way.points, at(entity), now), 0);
        return harmBy(backwards) < harmBy(forwards);
    }

    /** The harm of each shot that a gun still gets off, where the tank will be then. */
    harmOnTheWay({ enemy, hit, perSecond, reach }, drive, armour, points, here, now) {
        const combat = enemy.getComponent(CombatComponent);
        const gun = at(enemy);
        const accuracy = { ...DEFAULT_ACCURACY_RULES, ...this.combatRules };
        let harm = 0;
        let time = Math.max(0, 1 / perSecond - (now - (combat.lastAttackTime || -Infinity)) / 1000);
        for (let shot = 0; shot < MOST_SHOTS; shot++, time += 1 / perSecond) {
            let left = time;
            let gone = 0;
            let part = drive[0];
            for (part of drive) {
                gone += Math.min(left, part.seconds) * part.speed;
                if (left <= part.seconds) break;
                left -= part.seconds;
            }
            const { x, y, isThere } = pointAfter(gone, points, here);
            const far = length(gun.x - x, gun.y - y);
            if (far > reach || this.isCovered(enemy, gun, x, y)) break;
            const cos = far < 1 ? 1 : (part.hull.x * (gun.x - x) + part.hull.y * (gun.y - y)) / far;
            harm += hit * armourZone(armour, cos).multiplier * accuracyAt(far, { combat, tileSize: this.tileSize, rules: accuracy }) * (part.speed > 0 ? accuracy.targetMoveAccuracy : 1);
            if (isThere) break; // from here on both ways are the same
        }
        return harm;
    }

    isCovered(enemy, gun, x, y) {
        return this.tileMap !== null && traceDirectFireObstacle({
            startX: gun.x, startY: gun.y, endX: x, endY: y, attacker: enemy, tileMap: this.tileMap, world: this.world, checkWoods: false, tileSize: this.tileSize
        }) !== null;
    }
}

/** Halfway through a turn. */
function half(from, to) {
    const [x, y] = [from.x + to.x, from.y + to.y];
    const size = length(x, y);
    return size < 1e-6 ? { x: -from.y, y: from.x } : { x: x / size, y: y / size };
}

function pointAfter(gone, points, here) {
    let last = here;
    for (const point of points) {
        const leg = length(point.x - last.x, point.y - last.y);
        if (gone < leg) return { x: last.x + (point.x - last.x) * gone / leg, y: last.y + (point.y - last.y) * gone / leg, isThere: false };
        gone -= leg;
        last = point;
    }
    return { x: last.x, y: last.y, isThere: true };
}
