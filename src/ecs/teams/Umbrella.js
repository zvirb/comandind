/**
 * Umbrella (U56, docs/gameplay/teams-and-parade.md): the team's anti-aircraft guns spread out over the whole team.
 *
 * Once an enemy aircraft is seen near, or heard, each gun drives to where it covers the most that no other one covers,
 * and the most valuable members get a second gun. Whoever is still uncovered closes up under the nearest gun, and when
 * bombs are falling they scatter instead. After a quiet while all go back to their places.
 *
 * On the way somewhere nobody leaves the way: guns keep a place along the column (`MovementComponent.teamBack`), all the
 * time and beside everything else that the team does.
 *
 * A member is covered when the gun reaches an aircraft that attacks it: the gun's range less the range of the aircraft.
 */

import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { areSidesEnemies, canWeaponHitAir, hitOn, isAirTarget, sideOf } from "../combat/targeting.js";
import { remainingDistance } from "../../pathfinding/MarchOrder.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { endStep, isStepping, keepStepping, spreadOut, stepTo } from "./teamSteps.js";

/** Distances in tiles. `rules.json` has the same numbers under `umbrella`. */
export const UMBRELLA_DEFAULTS = Object.freeze({
    seenTiles: 40,
    heardTiles: 20,
    leastCoverTiles: 4,
    usualReachTiles: 4.5,
    mostGunTiles: 30,
    mostCloseTiles: 6,
    spreadTiles: 2.5,
    changeSeconds: 4,
    quietSeconds: 15,
    valuableShare: 0.3,
    secondShare: 0.5,
    attackerShare: 0.5,
    passSeconds: 5,
    slowShare: 0.75
});

/** Places looked at for each gun: one beside each member, or beside this many of a large team. */
const MOST_PLACES = 24;
/** A new place has to cover this much more of the team's worth. */
const LEAST_GAIN = 0.05;
/** What a tile of driving counts against a place, as a share of the team's worth. */
const DRIVE_COST = 0.002;
/** This near to its old place somebody is back. */
const HOME_TILES = 0.5;
/** They stop waiting for somebody who finds no way back after this long. */
const HOME_MS = 40000;
/** Places round a spot that is taken, nearest first: distances in tiles and eight directions. */
const RINGS = [1, 1.6, 2.3];
const WAYS = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.707, 0.707], [-0.707, -0.707], [0.707, -0.707], [-0.707, 0.707]];

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);
const far = (a, b) => length(a.x - b.x, a.y - b.y);
const combatOf = (entity) => entity.getComponent(CombatComponent);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const ordersOf = (entity) => entity.getComponent(CommandComponent);
const widthOf = (entity) => movementOf(entity).navWidth ?? 1;
const costOf = (entity) => entity.getComponent(UnitComponent).cost || entity.getComponent(HealthComponent).maxHealth;

/** Made against aircraft. Soldiers with rockets can hit them too, but they are needed elsewhere, so they stay. */
export function isFlak(entity) {
    const combat = combatOf(entity);
    return Boolean(combat?.weapon) && canWeaponHitAir(combat) && ((combat.weapon.versus?.aircraft ?? 0) > 1 || !combat.weapon.targets?.includes("ground"));
}

const isMarching = (entity) => movementOf(entity).isMoving && !isStepping(entity) && Boolean(ordersOf(entity)?.currentCommand);

/** What the guns at `spots` cover: everybody's worth once, and for the valuable ones a part of it again by a second gun. */
export function coverOf(spots, members, secondShare = UMBRELLA_DEFAULTS.secondShare) {
    let sum = 0;
    for (const { x, y, worth, isValuable } of members) {
        let guns = 0;
        for (const spot of spots) {
            if ((spot.x - x) ** 2 + (spot.y - y) ** 2 > spot.cover * spot.cover) continue;
            guns++;
            if (guns === 2 || !isValuable) break;
        }
        if (guns > 0) sum += worth;
        if (guns > 1 && isValuable) sum += worth * secondShare;
    }
    return sum;
}

export class Umbrella {
    constructor(world, { tileMap = null, pathfinding = null, rules = null } = {}) {
        this.id = "umbrella";
        this.world = world;
        this.tileMap = tileMap;
        this.pathfinding = pathfinding;
        this.rules = { ...UMBRELLA_DEFAULTS, ...rules };
        this.flying = { tick: -1, list: [] };
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    /** Every aircraft in the air, once a step. */
    flyingNow() {
        const tick = this.world.tick ?? 0;
        if (this.flying.tick !== tick) {
            const list = [...this.world.entities].filter((entity) => entity.active && !entity.getComponent(HealthComponent)?.isDead && entity.hasComponent(TransformComponent) && isAirTarget(entity) && sideOf(entity) !== null);
            this.flying = { tick, list: list.sort((a, b) => a.id - b.id) };
        }
        return this.flying.list;
    }

    look(group) {
        // In a convoy, while scouting and as a guard everybody has a place already
        const members = group.members.filter((entity) => entity.hasComponent(MovementComponent) && movementOf(entity).movementClass !== "air" && movementOf(entity).movementClass !== "naval"
            && entity.hasComponent(HealthComponent) && !["convoy", "scout"].includes(ordersOf(entity)?.currentCommand) && !entity.getComponent(AIComponent)?.escortTargetId);
        if (members.length < 2) return null;
        const flak = members.filter(isFlak);
        const { seen, isHeard } = this.aircraftNear(group, members);
        const isBombed = this.areBombsFalling(group, members, seen);
        const isNear = seen.length > 0 || isHeard;
        const notes = group.notes;
        const isBusy = Boolean(notes?.airMs !== undefined || notes?.homeMs !== undefined) && Object.keys(notes.homes).length > 0;
        const situation = { enemies: seen.map(({ id }) => id), about: "aircraft", seen, isNear, isBombed, members, flak };
        if (isNear && (flak.length > 0 || isBombed || isBusy)) return situation;
        if (isBusy) return situation; // until everybody is back in place
        if (flak.length === 0 || !members.some(isMarching)) return null;
        return { ...situation, about: "march", alongside: true };
    }

    /** What their side sees near them, and whether they hear an engine without seeing it. */
    aircraftNear(group, members) {
        const list = this.flyingNow();
        const seen = [];
        let isHeard = false;
        if (list.length === 0) return { seen, isHeard };
        const [seenPx, heardPx] = [this.rules.seenTiles * this.tileSize, this.rules.heardTiles * this.tileSize];
        for (const aircraft of list) {
            if (!areSidesEnemies(sideOf(aircraft), group.side, this.world)) continue;
            const near = Math.min(...members.map((entity) => far(at(entity), at(aircraft))));
            if (near > seenPx) continue;
            if (!this.world.canSeeEntity || this.world.canSeeEntity(group.side, aircraft)) seen.push(aircraft);
            else if (near <= heardPx) isHeard = true;
        }
        return { seen, isHeard };
    }

    /** One of them was just hit from the air, or an aircraft with bombs or rockets has one of them in its reach. */
    areBombsFalling(group, members, seen) {
        return seen.some((aircraft) => {
            if (!combatOf(aircraft)?.weapon?.splash) return false;
            return this.attacks(aircraft, members) || members.some((entity) => this.world.teamworkSystem?.wasHitBy(entity, aircraft.id, group.now));
        });
    }

    /** Whether an aircraft has a member in its sights and in its reach. */
    attacks(aircraft, members) {
        const combat = combatOf(aircraft);
        return Boolean(combat?.target) && members.includes(combat.target) && far(at(aircraft), at(combat.target)) <= combat.range;
    }

    act(group, { seen, isNear, isBombed, alongside = false, members, flak }) {
        const { now, notes } = group;
        const movers = new Set(group.movers);
        notes.homes ??= {};
        const marching = members.filter(isMarching);
        const isOnTheWay = marching.length * 2 > members.length;
        if (!isOnTheWay) for (const entity of members) movementOf(entity).teamBack = movementOf(entity).teamCap = null;
        if (alongside) {
            if (isOnTheWay) this.keepPlaces(marching, flak);
            return 0;
        }
        if (isNear) {
            notes.airMs = now;
            delete notes.homeMs;
            this.shareTargets(flak, seen);
        }
        if (isOnTheWay) {
            notes.homes = {};
            this.keepPlaces(marching, flak);
            return isNear ? this.march(marching, flak) : 0;
        }
        const canStep = (entity) => movers.has(entity) && !isMarching(entity) && !(ordersOf(entity)?.commandTarget?.targetId);
        for (const entity of members) {
            if (!canStep(entity)) endStep(entity);
            else keepStepping(entity, now, this.tileSize, notes.homeMs === undefined);
        }
        if (!isNear && (notes.homeMs !== undefined || now - notes.airMs >= this.rules.quietSeconds * 1000)) return this.goHome(members, canStep, notes, now);

        const isChange = isBombed && !notes.isBombed;
        if (!isNear || (!isChange && notes.changedMs !== undefined && now - notes.changedMs < this.rules.changeSeconds * 1000)) return 1;
        Object.assign(notes, { changedMs: now, isBombed });
        const reach = Math.max(0, ...seen.map((aircraft) => combatOf(aircraft)?.range ?? 0)) || this.rules.usualReachTiles * this.tileSize;
        const home = (entity) => notes.homes[entity.id] ?? { x: Math.round(at(entity).x), y: Math.round(at(entity).y) };
        const placeOf = (entity) => entity.getComponent(UnitComponent).teamStep ?? at(entity);
        const go = (entity, place) => {
            // Everybody's, because those who drive push others aside
            for (const other of members) if (canStep(other)) notes.homes[other.id] ??= home(other);
            stepTo(entity, place, now);
        };
        const guns = this.placeGuns(members, flak, reach, { canStep, home, placeOf, attackers: seen.filter((aircraft) => this.attacks(aircraft, members)) });
        for (const { entity, place } of guns) if (place) go(entity, place);
        const others = members.filter((entity) => !flak.includes(entity));
        if (isBombed) this.scatter(members, others, { canStep, home, placeOf, go });
        else this.closeUp(others, guns, { canStep, home, placeOf, go });
        return 1;
    }

    /** How far from it a gun covers somebody against aircraft that shoot from `reach`. */
    coverRange(entity, reach) {
        return Math.max(combatOf(entity).range - reach, this.rules.leastCoverTiles * this.tileSize);
    }

    /** One gun after the other takes the place that adds most, until nothing gets better. */
    placeGuns(members, flak, reach, { canStep, home, placeOf, attackers }) {
        const { rules, tileSize } = this;
        const byCost = [...members].sort((a, b) => costOf(b) - costOf(a) || a.id - b.id);
        const valuable = new Set(byCost.slice(0, Math.ceil(members.length * rules.valuableShare)));
        const listed = members.map((entity) => ({ ...xy(placeOf(entity)), entity, worth: costOf(entity), isValuable: valuable.has(entity) }));
        const isGun = new Set(flak);
        // The guns go to the others, not to each other
        const wards = listed.filter(({ entity }) => !isGun.has(entity));
        if (wards.length === 0) return flak.map((entity) => ({ ...xy(placeOf(entity)), cover: this.coverRange(entity, reach), range: combatOf(entity).range, entity, place: null }));
        const total = wards.reduce((sum, { worth }) => sum + worth, 0);
        const spots = flak.map((entity) => ({ ...xy(placeOf(entity)), cover: this.coverRange(entity, reach), range: combatOf(entity).range, entity, place: null }));
        const fixed = members.filter((entity) => !isGun.has(entity) && canWeaponHitAir(combatOf(entity))).map((entity) => ({ ...xy(at(entity)), cover: this.coverRange(entity, reach), range: combatOf(entity).range }));
        const every = Math.max(1, wards.length / MOST_PLACES);
        const choices = [];
        for (let i = 0; i < wards.length; i += every) choices.push(wards[Math.floor(i)]);
        const most = rules.mostGunTiles * tileSize;
        for (let round = 0, isBetter = true; round < 3 && isBetter; round++) {
            isBetter = false;
            for (const spot of spots) {
                if (!canStep(spot.entity)) continue;
                const rest = [...spots.filter((other) => other !== spot), ...fixed];
                const from = at(spot.entity);
                // An aircraft that attacks already has to be in range of somebody
                const open = attackers.filter((aircraft) => !rest.some((other) => far(other, at(aircraft)) < other.range));
                const value = (place) => coverOf([...rest, { ...place, cover: spot.cover }], wards, rules.secondShare) / total - far(from, place) / tileSize * DRIVE_COST
                    + open.filter((aircraft) => far(place, at(aircraft)) < spot.range - tileSize).length * rules.attackerShare;
                let [best, bestValue] = [null, value(spot) + LEAST_GAIN];
                for (const ward of choices) {
                    if (far(home(spot.entity), ward) > most) continue;
                    const worth = value(ward);
                    if (worth > bestValue) [best, bestValue] = [ward, worth];
                }
                const place = best && this.freeBeside(spot.entity, best, listed, spots, home(spot.entity), most);
                if (!place) continue;
                Object.assign(spot, place, { place });
                isBetter = true;
            }
        }
        return spots;
    }

    /** The nearest free spot to a place, as the unit can get there, or null. */
    freeBeside(entity, { x, y }, listed, spots, home, most) {
        const isFree = (place) => far(place, home) <= most + this.tileSize && this.canGo(entity, place)
            && ![...listed, ...spots].some((other) => other.entity !== entity && far(other, place) < ((widthOf(other.entity) + widthOf(entity)) / 2 + 0.1) * this.tileSize);
        for (const ring of RINGS) {
            const way = (ring + (widthOf(entity) - 1) / 2) * this.tileSize;
            for (const [dx, dy] of WAYS) {
                const place = { x: Math.round(x + dx * way), y: Math.round(y + dy * way) };
                if (isFree(place)) return place;
            }
        }
        return null;
    }

    /** Whoever no gun covers comes nearer to one, not further than it takes. */
    closeUp(others, guns, { canStep, home, placeOf, go }) {
        if (guns.length === 0) return;
        const most = this.rules.mostCloseTiles * this.tileSize;
        for (const entity of others) {
            const here = placeOf(entity);
            if (!canStep(entity) || combatOf(entity)?.target?.active || guns.some((gun) => far(gun, here) <= gun.cover)) continue;
            const gun = guns.reduce((a, b) => (far(b, here) - b.cover < far(a, here) - a.cover ? b : a));
            const way = far(gun, here) - gun.cover + this.tileSize * 0.5;
            const place = { x: Math.round(here.x + (gun.x - here.x) / far(gun, here) * way), y: Math.round(here.y + (gun.y - here.y) / far(gun, here) * way) };
            if (far(place, home(entity)) <= most && this.canGo(entity, place)) go(entity, place);
        }
    }

    /** Apart from each other, so that one bomb doesn't hit them all. The guns stay and shoot. */
    scatter(members, others, { canStep, home, placeOf, go }) {
        const spots = spreadOut(members.map(placeOf), this.rules.spreadTiles * this.tileSize);
        members.forEach((entity, i) => {
            if (!others.includes(entity) || !canStep(entity) || far(spots[i], placeOf(entity)) < this.tileSize * 0.35) return;
            const place = { x: Math.round(spots[i].x), y: Math.round(spots[i].y) };
            if (far(place, home(entity)) <= this.rules.mostCloseTiles * this.tileSize && this.canGo(entity, place)) go(entity, place);
        });
    }

    goHome(members, canStep, notes, now) {
        if (notes.homeMs === undefined) {
            notes.homeMs = now;
            delete notes.airMs;
            members.forEach(endStep); // those who stayed where they were put
        }
        for (const entity of members) {
            const home = notes.homes[entity.id];
            if (!home || isStepping(entity)) continue;
            if (canStep(entity) && far(at(entity), home) > HOME_TILES * this.tileSize) stepTo(entity, home, now);
            else delete notes.homes[entity.id];
        }
        if (!members.some(isStepping) || now - notes.homeMs >= HOME_MS) notes.homes = {};
        return 1;
    }

    /** Each gun takes another aircraft, or the same one if the others can't bring it down while it passes. */
    shareTargets(flak, seen) {
        const need = new Map(seen.map((aircraft) => [aircraft, aircraft.getComponent(HealthComponent)?.currentHealth ?? 0]));
        for (const gun of flak) {
            const combat = combatOf(gun);
            if (ordersOf(gun)?.commandTarget?.targetId) continue;
            const inReach = seen.filter((aircraft) => far(at(gun), at(aircraft)) <= combat.range && hitOn(combat, aircraft) > 0);
            if (inReach.length === 0) continue;
            const open = inReach.filter((aircraft) => need.get(aircraft) > 0);
            const list = open.length > 0 ? open : inReach;
            const target = list.includes(combat.target) ? combat.target : list.reduce((a, b) => (far(at(gun), at(b)) < far(at(gun), at(a)) ? b : a));
            need.set(target, need.get(target) - hitOn(combat, target) * (combat.attackSpeed > 0 ? combat.attackSpeed : 1) * this.rules.passSeconds);
            combat.target = target;
        }
    }

    /** On the way the guns have places at even distances along the group, which MarchOrder keeps. */
    keepPlaces(marching, flak) {
        const list = marching.map((entity) => ({ entity, left: remainingDistance(movementOf(entity), at(entity)) }));
        const mean = list.reduce((sum, { left }) => sum + left, 0) / list.length;
        const byWay = list.sort((a, b) => a.left - b.left || a.entity.id - b.entity.id);
        const guns = byWay.filter(({ entity }) => flak.includes(entity));
        const others = byWay.filter(({ entity }) => !flak.includes(entity));
        guns.forEach(({ entity }, i) => {
            movementOf(entity).teamBack = others.length > 0 ? Math.round(placeAmong(others, i, guns.length).left - mean) : null;
        });
    }

    /** With aircraft near everybody drives at their own pace: guns too far ahead wait, and the others for guns that are behind. */
    march(marching, flak) {
        const guns = flak.filter((entity) => marching.includes(entity));
        const others = marching.filter((entity) => !flak.includes(entity));
        for (const entity of marching) movementOf(entity).teamCap = null;
        if (guns.length === 0 || others.length === 0) return 0;
        const centre = middle(marching.map(at));
        const goal = middle(marching.map(movementOf).map(({ targetX, targetY }) => ({ x: targetX, y: targetY })));
        const way = far(goal, centre);
        if (way < this.tileSize) return 0;
        const along = (entity) => ((at(entity).x - centre.x) * (goal.x - centre.x) + (at(entity).y - centre.y) * (goal.y - centre.y)) / way;
        const places = others.map(along).sort((a, b) => b - a);
        const near = 1.5 * this.tileSize;
        const offs = guns.sort((a, b) => along(b) - along(a) || a.id - b.id).map((gun, i) => along(gun) - placeAmong(places, i, guns.length));
        const isBehind = offs.some((off) => off < -near);
        const pace = Math.min(...others.map((entity) => movementOf(entity).speed)) * (isBehind ? this.rules.slowShare : 1);
        guns.forEach((gun, i) => {
            if (offs[i] >= -near) movementOf(gun).teamCap = pace * (offs[i] > near ? this.rules.slowShare : 1);
        });
        if (!isBehind) return 0;
        for (const entity of others) movementOf(entity).teamCap = pace;
        return 1 - this.rules.slowShare;
    }

    end(entities) {
        for (const entity of entities) {
            endStep(entity);
            const movement = movementOf(entity);
            if (movement) movement.teamBack = movement.teamCap = null;
        }
    }

    canGo(entity, place) {
        const { movementClass, navWidth } = movementOf(entity);
        const paths = this.pathfinding;
        return !paths?.nav || paths.canDrive({ movementClass, navWidth }, at(entity), place);
    }
}

/** The one of a row beside whom gun `i` of `count` belongs. */
const placeAmong = (row, i, count) => row[Math.min(row.length - 1, Math.floor((i + 0.5) * row.length / count))];
const xy = ({ x, y }) => ({ x, y });

function middle(points) {
    const sum = points.reduce((all, { x, y }) => ({ x: all.x + x, y: all.y + y }), { x: 0, y: 0 });
    return { x: sum.x / points.length, y: sum.y / points.length };
}
