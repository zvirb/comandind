/**
 * Escorts (U47): the guards of a moving unit share out the places ahead of it, beside it and behind it, and it slows
 * down until they are there. When it stands, they make a loose ring around it.
 *
 * A guard ahead follows the way that the guarded unit has already planned, so it is ahead round bends and over bridges
 * too. Nobody's orders change: a guarded unit drives where it was sent, only slower (`MovementComponent.escortCap`).
 * All state is on the components, so saves keep it, and every computer in a match gets the same answer.
 */

import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { areSidesEnemies, isInRange, sideOf } from "../combat/targeting.js";
import { canChaseInStance, stanceOf } from "../combat/stances.js";
import { TrainComponent } from "../economy/TransportSystem.js";
import { isUnitPanicking } from "../emotion/panic.js";
import { classifyMarchRole } from "../formationMath.js";
import { collectKeepClearZones, zoneAtWorldPoint } from "../keepClearZones.js";
import { isStepping } from "../teams/teamSteps.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

/** Distances in tiles. `rules.json` has the same numbers under `escort`. */
export const ESCORT_DEFAULTS = Object.freeze({
    leadTiles: { scout: 7, tank: 4.5, gun: 3, infantry: 2.5, truck: 3 },
    aheadShare: 1 / 3,
    sideTiles: 2.25,
    behindTiles: 3,
    ringTiles: 3.5,
    slowShare: 0.5,
    maxWaitSeconds: 10,
    contactWaitSeconds: 20,
    leashTiles: 8,
    underFireSeconds: 4
});

const LOOK_STEPS = 3;
/** Who leads, best first. */
const LEADS_FIRST = { scout: 0, tank: 1, gun: 3, truck: 3, infantry: 2 };
/** How far the way of the guarded unit is looked at, in tiles. */
const TRACK_TILES = 16;
/** This near to the end of its way (tiles), the guards already make their ring there. */
const NEAR_END_TILES = 5;
/** A guard off its place gets a new way this often. */
const REROUTE_MS = 3000;
/** Bearings of the ring as [cosine, sine], 35 degrees and more to both sides of where the danger is. */
const RING = [35, -35, 75, -75, 115, -115, 150, -150, 180, 55, -55, 95, -95, 133, -133, 15, -15]
    .map((angle) => [Math.cos, Math.sin].map((of) => Math.round(of(angle * Math.PI / 180) * 4096) / 4096));

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);

/** The way ahead as straight legs from where somebody is now: where a place on it lies, and how far along somebody is. */
export class Track {
    constructor(points, tileSize, most = TRACK_TILES) {
        this.legs = [];
        this.total = 0;
        for (let i = 1; i < points.length && this.total < most * tileSize; i++) {
            const [a, b] = [points[i - 1], points[i]];
            const size = length(b.x - a.x, b.y - a.y);
            if (size < 1) continue;
            this.legs.push({ x: a.x, y: a.y, ux: (b.x - a.x) / size, uy: (b.y - a.y) / size, size, from: this.total });
            this.total += size;
        }
    }

    /** The point `s` px along and `aside` px to the right. Before the start and after the end it goes on straight. */
    point(s, aside = 0) {
        const leg = this.legs.find(({ from, size }) => s <= from + size) ?? this.legs[this.legs.length - 1];
        const along = s - leg.from;
        return { x: leg.x + leg.ux * along - leg.uy * aside, y: leg.y + leg.uy * along + leg.ux * aside };
    }

    /** How far along (`s`, below 0 behind the start) and how far off the way somebody is. */
    place({ x, y }) {
        let best = { s: 0, aside: 0, off: Infinity };
        this.legs.forEach((leg, i) => {
            const along = (x - leg.x) * leg.ux + (y - leg.y) * leg.uy;
            const inside = Math.min(leg.size, i === 0 ? along : Math.max(0, along));
            const aside = (y - leg.y) * leg.ux - (x - leg.x) * leg.uy;
            const off = length(aside, along - inside);
            if (off < best.off) best = { s: leg.from + inside, aside, off };
        });
        return best;
    }
}

/**
 * Who goes where around a moving unit: one guard ahead, two ahead and behind, more fill the sides, and about a third are
 * always ahead. Scouts lead, soldiers walk beside.
 * @param {{ id: number, role: string, place: string }[]} guards
 * @returns {Map<number, { kind: "ahead"|"side"|"behind", along: number, aside: number }>} tiles from the unit, by guard
 */
export function shareOutPlaces(guards, rules = ESCORT_DEFAULTS) {
    const places = new Map();
    const sorted = [...guards].sort((a, b) => (LEADS_FIRST[a.role] ?? 1) - (LEADS_FIRST[b.role] ?? 1) || a.id - b.id);
    const free = sorted.filter(({ place }) => place === "ahead");
    const leaders = free.splice(0, free.length <= 2 ? 1 : Math.max(1, Math.round(free.length * rules.aheadShare)));
    leaders.forEach(({ id, role }, i) => {
        const row = Math.floor((i + 1) / 2);
        places.set(id, { kind: "ahead", along: Math.max(2, (rules.leadTiles[role] ?? 4) - row), aside: (i % 2 ? 1 : -1) * row * 2 });
    });
    const behind = sorted.filter(({ place }) => place === "behind");
    if (free.length > 0 && !free.every(({ role }) => role === "infantry")) {
        const last = free.findLastIndex(({ role }) => role !== "infantry");
        behind.push(...free.splice(last, 1));
    } else if (free.length === 1) behind.push(free.pop());
    behind.forEach(({ id }, i) => places.set(id, { kind: "behind", along: -rules.behindTiles - Math.floor(i / 2) * 2, aside: behind.length === 1 ? 0 : (i % 2 ? 1 : -1) }));
    const close = [...sorted.filter(({ place }) => place === "close"), ...free];
    close.forEach(({ id }, i) => {
        const row = Math.floor(i / 2);
        const along = close.length <= 2 ? 0 : 1.5 - row * 2;
        places.set(id, { kind: "side", along, aside: (i % 2 ? 1 : -1) * rules.sideTiles });
    });
    return places;
}

export class EscortSystem extends System {
    constructor(world, { tileMap = null, rules = null } = {}) {
        super(world);
        this.priority = 2.95; // just before PathfindingSystem drives
        this.requiredComponents = [MovementComponent, TransformComponent];
        this.tileMap = tileMap;
        this.rules = { ...ESCORT_DEFAULTS, ...rules, leadTiles: { ...ESCORT_DEFAULTS.leadTiles, ...rules?.leadTiles } };
        this.guardsOf = new Map(); // unit id -> its guards, for the card
        if (world) world.escortSystem = this;
    }

    matchesEntity(entity) {
        return super.matchesEntity(entity) || (entity.hasComponent(TrainComponent) && entity.hasComponent(TransformComponent));
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world?.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    get leashPx() {
        return this.rules.leashTiles * this.tileSize;
    }

    destroy() {
        if (this.world?.escortSystem === this) delete this.world.escortSystem;
        super.destroy();
    }

    update(deltaTime) {
        if ((this.world.tick ?? 0) % LOOK_STEPS !== 0) return;
        const wards = new Map();
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const targetId = entity.getComponent(AIComponent)?.escortTargetId;
            if (Number.isInteger(targetId) && this.canGuard(entity)) {
                if (!wards.has(targetId)) wards.set(targetId, []);
                wards.get(targetId).push(entity);
            }
        }
        const seconds = LOOK_STEPS * deltaTime;
        const capped = new Set();
        this.guardsOf = wards;
        for (const id of [...wards.keys()].sort((a, b) => a - b)) {
            const ward = this.world.getEntityById(id);
            if (!ward?.active || ward.destroyed || ward.getComponent(HealthComponent)?.isDead) continue;
            this.lead(ward, wards.get(id).sort((a, b) => a.id - b.id), seconds, capped);
        }
        for (const entity of this.entities) {
            if (capped.has(entity.id)) continue;
            const movement = entity.getComponent(MovementComponent);
            if (movement) movement.escortCap = movement.escortWaitsFor = null;
            const train = entity.getComponent(TrainComponent);
            if (train) train.escortShare = 1;
        }
    }

    /** Guards that drive or walk themselves. Aircraft fly their escort in AirUnitSystem. */
    canGuard(entity) {
        const command = entity.getComponent(CommandComponent);
        return !entity.hasComponent("AircraftComponent")
            && !entity.deployed
            && canChaseInStance(stanceOf(entity))
            && (!command?.currentCommand || command.currentCommand === "guard")
            && !isUnitPanicking(entity, this.world.simTimeMs ?? 0);
    }

    speedOf(entity) {
        const movement = entity.getComponent(MovementComponent);
        return movement.speed * (this.world.getSpeedMultiplier?.(entity, movement, at(entity)) ?? 1);
    }

    /** Where the unit goes from here, or null while it stands. */
    trackOf(ward) {
        const here = at(ward);
        const train = ward.getComponent(TrainComponent);
        const aircraft = ward.getComponent("AircraftComponent");
        if (train || aircraft) {
            const angle = train ? train.travelAngle : aircraft.heading ?? 0;
            if (train ? !train.moving : !(aircraft.speed > 0)) return null;
            const ahead = TRACK_TILES * this.tileSize;
            return new Track([here, { x: here.x + Math.round(Math.cos(angle) * ahead), y: here.y + Math.round(Math.sin(angle) * ahead) }], this.tileSize);
        }
        const movement = ward.getComponent(MovementComponent);
        if (!movement?.isMoving || movement.path.length === 0) return null;
        const track = new Track([here, ...movement.path.slice(movement.pathIndex)], this.tileSize);
        return track.legs.length > 0 ? track : null;
    }

    /** A troop carrier that is busy with its soldiers (U48) keeps its place on the list, and drives as CarrierDismountSystem says. */
    hasSoldiersOut(entity) {
        return Boolean(entity.getComponent("TransportComponent")?.sortie);
    }

    isFighting(entity) {
        return this.hasSoldiersOut(entity) || Boolean(entity.getComponent(CombatComponent)?.target?.active) || entity.getComponent(AIComponent).behaviorType === "attack";
    }

    lead(ward, guards, seconds, capped) {
        const { tileSize, rules } = this;
        const now = this.world.simTimeMs ?? 0;
        const track = this.trackOf(ward);
        const movement = ward.getComponent(MovementComponent);
        const train = ward.getComponent(TrainComponent);
        const places = shareOutPlaces(guards
            .filter((guard) => !this.isGivenUp(guard))
            .map((guard) => ({ id: guard.id, role: classifyMarchRole(guard, tileSize), place: guard.getComponent(AIComponent).escortPlace })), rules);
        const flies = ward.hasComponent("AircraftComponent") || movement?.movementClass === "air";
        // Behind an aircraft a guard would only fall back: it goes to the side
        if (flies) [...places.values()].filter(({ kind }) => kind === "behind").forEach((place, i) => Object.assign(place, { kind: "side", along: -Math.floor(i / 2) * 2, aside: (i % 2 ? 1 : -1) * rules.sideTiles }));
        const isShotAt = this.isShotAt(ward, now);
        if (!track || (track.total < NEAR_END_TILES * tileSize && !train)) {
            const centre = track ? track.point(track.total) : at(ward);
            this.makeRing(ward, centre, track, guards);
            return;
        }

        const isPatient = !isShotAt && movement?.slowsForGuards !== false
            && !flies && !isUnitPanicking(ward, now);
        const own = train ? (train.ownPace ?? 0) * tileSize : movement ? this.speedOf(ward) : ward.getComponent("AircraftComponent")?.speed ?? 0;
        let pace = own;
        let waitsFor = null;
        const helps = this.whereToHelp(ward, guards, track);
        for (const guard of guards) {
            const ai = guard.getComponent(AIComponent);
            const place = places.get(guard.id) ?? { kind: "behind", along: -rules.behindTiles, aside: 0 };
            const { s, off } = track.place(at(guard));
            if (helps !== null && !this.isGivenUp(guard)) Object.assign(place, { kind: "help", along: helps });
            const station = Math.min(place.along * tileSize, track.total);
            ai.setPost(track.point(station, place.aside * tileSize));
            const wasLost = this.isGivenUp(guard);
            const isFar = length(at(guard).x - at(ward).x, at(guard).y - at(ward).y) > (rules.leashTiles + 4) * tileSize;
            if (this.isFighting(guard) && !isFar) {
                this.fight(guard);
                const wait = this.paceInContact(ward, guard, track, seconds);
                if (wait < 1 && own * wait <= pace) [pace, waitsFor] = [own * wait, guard.id];
                continue;
            }
            const behindPlace = station - s;
            const isThere = place.kind === "ahead" ? s >= station * 0.6 : behindPlace <= 3 * tileSize && off <= 6 * tileSize;
            // One that was given up stays at the back until the next stop, or the unit would wait for it again and again
            if (isThere && !wasLost) ai.escortLate = ai.escortContact = 0;
            // The wait counts while it is far away or gets no nearer
            else if (isFar || ai.escortGap === null || ai.escortGap - behindPlace < 0.1 * this.speedOf(guard) * seconds) ai.escortLate = Math.min(rules.maxWaitSeconds, ai.escortLate + seconds);
            ai.escortGap = behindPlace;
            if (!isThere && !wasLost) {
                if (own * rules.slowShare < pace) [pace, waitsFor] = [own * rules.slowShare, guard.id];
            } else if (isThere && this.speedOf(guard) < pace) {
                [pace, waitsFor] = [this.speedOf(guard), guard.id];
            }
            this.sendAlong(guard, ward, track, place, { s, off, isThere }, isPatient ? pace : own, now);
        }
        if (movement) {
            movement.escortCap = isPatient && pace < own ? pace : null;
            movement.escortWaitsFor = movement.escortCap === null ? null : waitsFor;
            capped.add(ward.id);
        } else if (train) {
            train.escortShare = isPatient && pace < own ? pace / own : 1;
            capped.add(ward.id);
        }
        const real = isPatient ? pace : own;
        for (const guard of guards) {
            const ai = guard.getComponent(AIComponent);
            if (ai.escortWay === null) continue;
            const place = places.get(guard.id) ?? { along: -rules.behindTiles };
            const early = track.place(at(guard)).s - Math.min(place.along * tileSize, track.total);
            const wheels = guard.getComponent(MovementComponent);
            // Too far on it lets the others catch up, in its place it keeps their pace, else it drives as fast as it can
            if (early > 3 * tileSize) wheels.escortCap = 0;
            else if (early > tileSize) wheels.escortCap = real * 0.5;
            else if (early > -0.5 * tileSize) wheels.escortCap = real;
            else wheels.escortCap = null;
            capped.add(guard.id);
        }
    }

    /** How many tiles ahead a guard fights an enemy on the way: the others close up to it. Null without a fight. */
    whereToHelp(ward, guards, track) {
        const ahead = guards
            .filter((guard) => this.isFighting(guard) && guard.getComponent(CombatComponent)?.target?.active)
            .map((guard) => track.place(at(guard)).s / this.tileSize)
            .filter((s) => s > 1 && s < this.rules.leashTiles);
        return ahead.length > 0 ? Math.max(...ahead) : null;
    }

    /** Nobody waits longer for a guard that is stuck, far away or lost. */
    isGivenUp(guard) {
        return guard.getComponent(AIComponent).escortLate >= this.rules.maxWaitSeconds;
    }

    /** It leaves its place for the fight, and stands once it can hit: it doesn't chase. */
    fight(guard) {
        const ai = guard.getComponent(AIComponent);
        const movement = guard.getComponent(MovementComponent);
        const combat = guard.getComponent(CombatComponent);
        if (this.hasSoldiersOut(guard)) {
            ai.escortWay = null;
            return;
        }
        if (movement.isMoving && !isStepping(guard) && (ai.escortWay !== null || (combat?.target?.active && !combat.repositioning && isInRange(guard, combat.target, this.tileMap)))) movement.stop();
        ai.escortWay = null;
    }

    /** The share of its speed for a unit whose guard fights: it stops out of reach of the enemy, but not for ever. */
    paceInContact(ward, guard, track, seconds) {
        const ai = guard.getComponent(AIComponent);
        ai.escortContact += seconds;
        const isOut = this.hasSoldiersOut(guard);
        if (ai.escortContact > this.rules.contactWaitSeconds * (isOut ? 4 : 1)) return 1;
        // It stays behind a carrier that has its soldiers out
        if (isOut && track.place(at(guard)).s < 4 * this.tileSize) return 0;
        const enemy = guard.getComponent(CombatComponent)?.target ?? this.world.getEntityById(ai.trailId ?? 0);
        const there = enemy?.active ? at(enemy) : null;
        if (!there) return this.rules.slowShare;
        // Past the enemy, or with it behind, it is safest to drive on
        const further = track.point(Math.min(track.total, 3 * this.tileSize));
        const far = length(there.x - at(ward).x, there.y - at(ward).y);
        if (length(there.x - further.x, there.y - further.y) >= far) return 1;
        const reach = (enemy.getComponent(CombatComponent)?.range ?? 0) + 4 * this.tileSize;
        return far <= reach ? 0 : this.rules.slowShare;
    }

    /** A unit that was hit a moment ago is never held back. */
    isShotAt(ward, now) {
        const movement = ward.getComponent(MovementComponent);
        const health = ward.getComponent(HealthComponent)?.currentHealth;
        if (!movement || health === undefined) return false;
        if (movement.escortHealth !== null && health < movement.escortHealth) movement.escortHitMs = now;
        movement.escortHealth = health;
        return movement.escortHitMs !== null && now - movement.escortHitMs < this.rules.underFireSeconds * 1000;
    }

    /** Give a guard its way: along the one that the guarded unit has planned, beside it or past it where there is room. */
    sendAlong(guard, ward, track, place, { s, off, isThere }, pace, now) {
        const { tileSize } = this;
        const ai = guard.getComponent(AIComponent);
        const movement = guard.getComponent(MovementComponent);
        const end = ward.getComponent(MovementComponent)?.targetX;
        const way = `${place.kind}:${place.aside}:${Number.isFinite(end) ? `${end},${ward.getComponent(MovementComponent).targetY}` : ward.id}`;
        const isOnWay = ai.escortWay === way && movement.isMoving;
        const needsWay = ward.hasComponent(TrainComponent) || ward.hasComponent("AircraftComponent") || !isThere || off > (Math.abs(place.aside) + 3) * tileSize;
        if (isOnWay && (!needsWay || now - ai.escortWayMs < REROUTE_MS)) return;
        if (!isOnWay && ai.escortWay === way && now - ai.escortWayMs < REROUTE_MS) return;
        ai.escortWay = way;
        ai.escortWayMs = now;
        const points = this.wayAlong(guard, ward, track, place, s, pace);
        const paths = this.world.pathfindingSystem;
        if (points && paths) paths.takeRoute(guard, points);
        else {
            const goal = track.point(Math.max(tileSize, Math.min((place.along + 3) * tileSize, track.total)));
            if (length(goal.x - at(guard).x, goal.y - at(guard).y) > tileSize) movement.setTarget(goal.x, goal.y);
        }
    }

    wayAlong(guard, ward, track, place, s, pace) {
        const { tileSize } = this;
        const movement = guard.getComponent(MovementComponent);
        const { movementClass, navWidth } = movement;
        const paths = this.world.pathfindingSystem;
        const isClear = (from, to) => movementClass === "air" || !paths?.nav || paths.canDrive({ movementClass, navWidth }, from, to);
        const wide = (navWidth + (ward.getComponent(MovementComponent)?.navWidth ?? 1)) / 2 + 0.5;
        const here = at(guard);
        const mine = track.place(here);
        const passes = (place.kind === "ahead" || place.kind === "help") && s < wide * tileSize;
        // To get ahead it goes past on the side where it is, or the other one, and turns in where it will be well clear
        const share = Math.min(0.85, pace / Math.max(1, this.speedOf(guard)));
        const turnsIn = Math.max(wide * tileSize, ((wide + 1) * tileSize - s * share) / (1 - share));
        const sides = passes ? (mine.aside < 0 ? [-wide, wide] : [wide, -wide]) : [place.aside];
        for (const side of sides) {
            const points = [];
            let from = here;
            let isBlocked = false;
            const start = Math.max(s, place.kind === "behind" ? 0 : -2 * tileSize);
            for (let along = start + 1.5 * tileSize; along < track.total; along += 1.5 * tileSize) {
                const aside = passes && along > turnsIn ? place.aside : side;
                const point = [aside, aside / 2, 0].map((share) => track.point(along, share * tileSize)).find((spot) => isClear(from, spot));
                if (!point) {
                    isBlocked = points.length < 2;
                    break;
                }
                points.push(point);
                from = point;
            }
            if (!isBlocked && points.length > 0) return points;
        }
        return null;
    }

    /** A loose ring around a unit that stands, most of it towards the danger, with its way ahead left free. */
    makeRing(ward, centre, track, guards) {
        const { tileSize, rules } = this;
        const [bx, by] = this.dangerFrom(ward, centre, track);
        const wide = (ward.getComponent(MovementComponent)?.navWidth ?? 1) / 2;
        const radius = Math.max(rules.ringTiles + wide, guards.length * 0.4) * tileSize;
        const taken = [];
        let zones = null;
        const isKeptClear = ({ x, y }) => this.tileMap && zoneAtWorldPoint(zones ??= collectKeepClearZones({ world: this.world, tileMap: this.tileMap }), this.tileMap, x, y, tileSize / 2);
        for (const guard of guards) {
            const ai = guard.getComponent(AIComponent);
            const movement = guard.getComponent(MovementComponent);
            ai.escortLate = ai.escortContact = 0;
            if (this.isFighting(guard)) {
                this.fight(guard);
                continue;
            }
            const [, x, y] = ai.escortWay?.startsWith("ring:") ? ai.escortWay.split(":").map(Number) : [];
            if (x !== undefined && length(x - centre.x, y - centre.y) <= 2 * tileSize) {
                taken.push({ x: ai.spawnX, y: ai.spawnY });
                continue;
            }
            const spot = RING
                .map(([c, d]) => ({ x: centre.x + (bx * c - by * d) * radius, y: centre.y + (bx * d + by * c) * radius }))
                .find((place) => taken.every((other) => length(other.x - place.x, other.y - place.y) >= (movement.navWidth + 0.4) * tileSize)
                    && this.isFreeGround(movement, centre, place) && !isKeptClear(place));
            ai.escortWay = `ring:${centre.x}:${centre.y}`;
            const post = spot ?? { x: at(guard).x, y: at(guard).y };
            taken.push(post);
            ai.setPost(post);
            if (length(post.x - at(guard).x, post.y - at(guard).y) > tileSize / 2) movement.setTarget(post.x, post.y);
            else if (movement.isMoving) movement.stop();
        }
    }

    isFreeGround({ movementClass, navWidth }, centre, place) {
        const paths = this.world.pathfindingSystem;
        const { tileMap } = this;
        if (!tileMap || movementClass === "air" || !paths?.nav) return true;
        const [tx, ty] = [Math.floor(place.x / tileMap.tileSize), Math.floor(place.y / tileMap.tileSize)];
        return tileMap.inBounds(tx, ty)
            && paths.canDrive({ movementClass, navWidth }, place, place)
            && paths.canDrive({ movementClass, navWidth }, centre, place);
    }

    /** Towards the nearest enemy in sight, else the way it goes or looks. */
    dangerFrom(ward, centre, track) {
        const side = sideOf(ward);
        let best = null;
        let bestFar = 20 * this.tileSize;
        for (const entity of this.entities) {
            if (!entity.active || !entity.hasComponent(CombatComponent) || !entity.hasComponent(UnitComponent)) continue;
            if (!areSidesEnemies(side, sideOf(entity), this.world)) continue;
            const far = length(at(entity).x - centre.x, at(entity).y - centre.y);
            if (far >= bestFar || far < 1 || (this.world.canSeeEntity && !this.world.canSeeEntity(side, entity))) continue;
            best = [(at(entity).x - centre.x) / far, (at(entity).y - centre.y) / far];
            bestFar = far;
        }
        if (best) return best;
        if (track) {
            const { ux, uy } = track.legs[track.legs.length - 1];
            return [ux, uy];
        }
        const { rotation } = at(ward);
        return [Math.round(Math.cos(rotation) * 4096) / 4096, Math.round(Math.sin(rotation) * 4096) / 4096];
    }
}
