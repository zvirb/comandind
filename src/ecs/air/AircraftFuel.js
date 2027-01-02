/**
 * Fuel in aircraft (FU02, docs/gameplay/fuel-and-supply.md): how far a plane
 * may fly and still get home, when it turns back, and where it lands.
 *
 * The tank is the same FuelComponent as in vehicles and counts in tiles too;
 * `fuel.flight` holds what only aircraft need. SupplySystem calls `step` for
 * every aircraft. Two kinds of aircraft share it: units that UnitMovementSystem
 * flies (all that airfields build in a match) and AircraftComponent planes that
 * AirUnitSystem flies. Off-map support planes have no tank.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import {
    AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../Component.js";
import {
    buildingMatchesParentRole, checkAircraftEligibilityAtAirfield, footprintOfEntity, getAirfieldPadSummary, getEffectiveRunwayLength, isCivilianAirport
} from "../building/BuildingParts.js";
import { findAirfieldSpot } from "../building/unitExit.js";
import { sideOf } from "../combat/targeting.js";
import { REFUEL_COMMAND, FuelComponent } from "../supply/fuel.js";
import { AIR_STATES, AircraftComponent, HelipadComponent, getRunwayLength } from "./AirUnits.js";
import { resolveCarrierDeckSpec } from "./CarrierSystem.js";
import { canSideLandAtAirport } from "./civilianAirports.js";
import { isLandedInField } from "./fieldLanding.js";
import { FALL_CAUSES } from "./FallingAircraft.js";
import { CIRCLE_TILES, PATTERN_TILES, RUNWAY_ANSWERS, RunwayTraffic } from "./runwayTraffic.js";

export const OUT_OF_FUEL_RANGE = "out-of-fuel-range";
export const FUEL_ZONES = Object.freeze({ GREEN: "green", YELLOW: "yellow", RED: "red", BEYOND: "beyond" });

const AIRFIELD_ROLES = ["airfield"];
const CHECK_MS = 1000;
/** A plane turns back this many tiles early: it needs them to come round. */
const TURN_TILES = 1;
/** Full enough to take off again. */
const FULL = 0.999;
/** A plane this near its place, in tiles, has landed on it. */
const LANDED_TILES = 0.6;
const EPSILON = 1e-6;
/** With fuel for no more than this many tiles past its landing place, a plane doesn't wait for the runway. */
const URGENT_TILES = 4;
/** A plane this near the end of the runway, in tiles, is over it. */
const OVER_END_TILES = 1;
/** A landing on too short a strip costs this share of its health, and up to so much more the shorter it is. Mud is soft. */
const OVERRUN = Object.freeze({ least: 0.15, most: 0.45, mudShare: 0.5, tilesPerMissing: 1 / 3, tiles: 3 });
/** What a town that never met a side thinks of it (U29). */
const UNKNOWN_TRUST = 40;
/** Where planes stand on the deck of a carrier, in tiles from its middle. */
const DECK_PLACES = Object.freeze([[0, 0], [-1, 0], [1, 0], [-1.6, 0], [1.6, 0], [0, 0.5]]);
const ON_GROUND = new Set([AIR_STATES.PARKED, AIR_STATES.REARMING]);
const FIXED_WING_CIRCLES = new Set([AIR_STATES.LOITERING, AIR_STATES.HOVERING]);

const isShip = (entity) => entity?.getComponent(UnitComponent)?.unitType === "aircraft-carrier";
const isStanding = (entity) => Boolean(entity?.active) && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;

/** The landing place nearest to a point, with its distance in the same unit as the points. */
export function nearestSite(sites, { x, y }) {
    let best = null;
    let distance = Infinity;
    for (const site of sites) {
        const away = Math.hypot(site.x - x, site.y - y);
        if (away < distance || (away === distance && best && site.id < best.id)) {
            best = site;
            distance = away;
        }
    }
    return { site: best, distance };
}

/**
 * How an order to fly to `target` stands against the fuel on board.
 *
 * green: there and back to the landing place nearest to the target, with the
 * reserve on top; yellow: there and back with nothing to spare; red: only the
 * way there; beyond: not even that.
 *
 * @param {object} options
 * @param {{x:number,y:number}} options.from
 * @param {{x:number,y:number}} options.target
 * @param {number} options.fuel - what is left in the tank
 * @param {number} [options.burnPerTile] - what one tile costs
 * @param {Array<{id:number,x:number,y:number}>} options.sites - where it may land
 * @param {number} [options.reserveRatio]
 * @param {number} [options.tileSize] - px in a tile
 */
export function fuelZoneAt({ from, target, fuel, burnPerTile = 1, sites = [], reserveRatio = 0.1, tileSize = 48 }) {
    const out = (Math.hypot(target.x - from.x, target.y - from.y) / tileSize) * burnPerTile;
    const { site, distance } = nearestSite(sites, target);
    const back = (distance / tileSize) * burnPerTile;
    const needs = { green: (out + back) * (1 + reserveRatio), yellow: out + back, red: out };
    const zone = [FUEL_ZONES.GREEN, FUEL_ZONES.YELLOW, FUEL_ZONES.RED].find((id) => needs[id] <= fuel + EPSILON) ?? FUEL_ZONES.BEYOND;
    return { zone, needs, site };
}

/** How far from `origin` along a unit vector `from` can go and then reach `end`, flying at most `length`. All px. */
function wayAndBack(origin, dx, dy, from, end, length) {
    // |p - from| + |p - end| = length on the line p = origin + t * (dx, dy), squared twice: a quadratic in t
    const [ax, ay, bx, by] = [origin.x - from.x, origin.y - from.y, origin.x - end.x, origin.y - end.y];
    if (!(length > 0) || Math.hypot(ax, ay) + Math.hypot(bx, by) > length) return 0;
    const k = length * length - (ax * ax + ay * ay) + (bx * bx + by * by);
    const m = 2 * (dx * (ax - bx) + dy * (ay - by));
    const a = 4 * length * length - m * m;
    const b = 8 * length * length * (bx * dx + by * dy) + 2 * k * m;
    const c = 4 * length * length * (bx * bx + by * by) - k * k;
    return a > 0 ? (Math.sqrt(Math.max(0, b * b - 4 * a * c)) - b) / (2 * a) : 0;
}

/**
 * How far from `origin`, in px, all these aircraft can be sent at an angle: where
 * `fuelZoneAt` changes from green, from yellow and from red. The tightest one counts.
 *
 * Over its landing place these are circles. Away from it they reach farther on
 * the side of the landing place, because the way back is shorter there.
 *
 * @param {object[]} tanks - of AircraftFuel.tankOf, or the same fields of fuelZoneAt
 * @param {{x:number,y:number}} origin
 * @param {number} angle - radians
 * @returns {{green:number, yellow:number, red:number}} 0 where not even the origin is in reach
 */
export function fuelReachAt(tanks, origin, angle) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const reach = { green: Infinity, yellow: Infinity, red: Infinity };
    for (const { from, fuel, burnPerTile = 1, sites = [], reserveRatio = 0.1, tileSize = 48 } of tanks) {
        const length = (fuel / burnPerTile) * tileSize;
        let green = 0;
        let yellow = 0;
        for (const site of sites) {
            green = Math.max(green, wayAndBack(origin, dx, dy, from, site, length / (1 + reserveRatio)));
            yellow = Math.max(yellow, wayAndBack(origin, dx, dy, from, site, length));
        }
        reach.green = Math.min(reach.green, green);
        reach.yellow = Math.min(reach.yellow, yellow);
        reach.red = Math.min(reach.red, wayAndBack(origin, dx, dy, from, from, 2 * length));
    }
    return reach;
}

export class AircraftFuel {
    /**
     * @param {SupplySystem} supply - fills the tanks out of the stock of the airfield's base
     * @param {object} [options]
     * @param {Map} [options.buildingDefs]
     * @param {Map} [options.unitDefs]
     */
    constructor(supply, { buildingDefs = null, unitDefs = null } = {}) {
        this.supply = supply;
        this.world = supply.world;
        this.tileSize = supply.tileSize;
        this.buildingDefs = buildingDefs;
        this.unitDefs = unitDefs;
        this.runways = new RunwayTraffic(this.world, {
            buildingDefs, unitDefs, tileSize: this.tileSize, aircraft: () => this.aircraft()
        });
    }

    /** Every unit that flies and has a tank. */
    aircraft() {
        return [...this.supply.entities].filter((entity) => entity.hasComponent(UnitComponent) && entity.getComponent(FuelComponent)?.flight);
    }

    // ------------------------------------------------------------ where it may land
    /** Every place this aircraft can land on now: `{ id, x, y, entity }`. */
    sitesFor(entity) {
        const ac = entity.getComponent(AircraftComponent);
        const side = sideOf(entity) ?? ac?.faction;
        const sites = [];
        for (const place of this.world.entities) {
            if (!isStanding(place) || place === entity) continue;
            const at = place.getComponent(TransformComponent);
            if (!at || place.getComponent(BuildingComponent)?.constructing) continue;
            if (ac ? this.takesPlane(place, entity, ac) : this.takesUnit(place, entity, side)) {
                sites.push({ id: place.id, x: at.x, y: at.y, entity: place });
            }
        }
        return sites;
    }

    /** A pad or runway for an AircraftComponent plane; its own carrier counts, CarrierSystem finds another. */
    takesPlane(place, entity, ac) {
        if (ac.homeCarrierId !== null) return place.id === ac.homeCarrierId;
        const pad = place.getComponent(HelipadComponent);
        return Boolean(pad) && pad.faction === ac.faction && pad.hasRoom(entity.id)
            && getRunwayLength(place, this.world, this.buildingDefs) >= ac.minRunwayLength;
    }

    /** An airfield, a carrier or a town's airport for a unit: with enough runway, and a free place unless the plane is at home there. */
    takesUnit(place, entity, side) {
        if (isShip(place)) return sideOf(place) === side && this.hasDeckFor(place, entity);
        if (!place.hasComponent(BuildingComponent)) return false;
        if (isCivilianAirport(place)) return this.isWelcomeAt(place, side) && this.hasRunwayAndPlace(place, entity);
        if (sideOf(place) !== side) return false;
        if (!buildingMatchesParentRole(place, AIRFIELD_ROLES, this.buildingDefs)) return false;
        return this.hasRunwayAndPlace(place, entity);
    }

    hasRunwayAndPlace(place, entity) {
        const unit = entity.getComponent(UnitComponent);
        const def = this.unitDefs?.get(unit.unitType);
        const check = checkAircraftEligibilityAtAirfield(this.world, place, def && { id: unit.unitType, ...def }, unit.faction, this.buildingDefs, this.tileSize);
        return check.ok || (check.noFreePad && unit.parkedAirfieldId === place.id);
    }

    /** A carrier with a free place on deck for this kind of aircraft (NV11). */
    hasDeckFor(ship, entity) {
        const { faction } = ship.getComponent(UnitComponent);
        this.decks ??= new Map();
        if (!this.decks.has(faction)) {
            this.decks.set(faction, resolveCarrierDeckSpec("aircraft-carrier", faction, { "aircraft-carrier": this.unitDefs?.get("aircraft-carrier") }));
        }
        const { capacity, allowedAircraft } = this.decks.get(faction);
        if (!allowedAircraft.includes(entity.getComponent(UnitComponent).unitType)) return false;
        return this.deckPlaceOf(ship, entity) < capacity;
    }

    /** The first place on deck that no other aircraft has. */
    deckPlaceOf(ship, entity) {
        const taken = new Set(this.aircraft()
            .filter((other) => other !== entity && other.active && other.getComponent(UnitComponent).parkedAirfieldId === ship.id)
            .map((other) => other.getComponent(FuelComponent).flight.deckPlace));
        const own = entity.getComponent(FuelComponent).flight.deckPlace;
        if (entity.getComponent(UnitComponent).parkedAirfieldId === ship.id && Number.isInteger(own) && !taken.has(own)) return own;
        let place = 0;
        while (taken.has(place)) place++;
        return place;
    }

    deckSpot(ship, entity) {
        const { flight } = entity.getComponent(FuelComponent);
        flight.deckPlace = this.deckPlaceOf(ship, entity);
        const { x, y, rotation } = ship.getComponent(TransformComponent);
        const [ahead, aside] = DECK_PLACES[flight.deckPlace % DECK_PLACES.length].map((tiles) => tiles * this.tileSize);
        return { x: x + ahead * Math.cos(rotation) - aside * Math.sin(rotation), y: y + ahead * Math.sin(rotation) + aside * Math.cos(rotation) };
    }

    /** Whether the town lets a side use its airport, as it trusts it (U29). */
    isWelcomeAt(airport, side) {
        const { townId = null } = airport.getComponent(BuildingComponent);
        const town = (this.supply.match?.neutralTowns ?? []).find(({ id }) => id === townId);
        return canSideLandAtAirport({ trust: { [side]: UNKNOWN_TRUST, ...town?.trust } }, side).allowed;
    }

    /** With no better place left: every own airfield that still has any runway at all. */
    shortSitesFor(entity) {
        const side = sideOf(entity);
        const sites = [];
        for (const place of this.world.entities) {
            if (!isStanding(place) || sideOf(place) !== side || place.getComponent(BuildingComponent)?.constructing) continue;
            if (!place.hasComponent(BuildingComponent) || !buildingMatchesParentRole(place, AIRFIELD_ROLES, this.buildingDefs)) continue;
            if (getEffectiveRunwayLength(this.world, place, this.buildingDefs, this.tileSize).lengthTiles <= 0) continue;
            const { x, y } = place.getComponent(TransformComponent);
            sites.push({ id: place.id, x, y, entity: place });
        }
        return sites;
    }

    // ------------------------------------------------------------ orders
    /** What `fuelZoneAt` and `fuelReachAt` need to know about an aircraft, or null for anything without a tank for flying. */
    tankOf(entity, sites = null) {
        const fuel = entity?.getComponent(FuelComponent);
        if (!fuel?.flight) return null;
        return {
            from: entity.getComponent(TransformComponent), fuel: fuel.amount, burnPerTile: fuel.burnScale,
            sites: sites ?? this.sitesFor(entity), reserveRatio: fuel.flight.reserveRatio, tileSize: this.tileSize
        };
    }

    /** What an order to fly to (x, y) means for an aircraft, or null for anything without a tank for flying. */
    check(entity, x, y, tank = this.tankOf(entity)) {
        if (!tank) return null;
        const { sites } = tank;
        const result = fuelZoneAt({ ...tank, target: { x, y } });
        // With no place left to land on there is no way back to save fuel for
        const isOk = result.zone === FUEL_ZONES.GREEN || result.zone === FUEL_ZONES.YELLOW
            || (sites.length === 0 && result.zone === FUEL_ZONES.RED);
        return { ...result, ok: isOk, isRisky: isOk && result.zone !== FUEL_ZONES.GREEN, reason: isOk ? null : OUT_OF_FUEL_RANGE };
    }

    /** Check an order and take it: a risky one may use up the reserve. */
    accept(entity, x, y) {
        const result = this.check(entity, x, y);
        if (result?.ok) entity.getComponent(FuelComponent).flight.isRisky = result.isRisky;
        return result;
    }

    // ------------------------------------------------------------ every step
    step(entity, fuel, deltaTime, now) {
        const { flight } = fuel;
        const ac = entity.getComponent(AircraftComponent);
        if (!ac && flight.isDown) this.rideAlong(entity, flight);
        const { x, y } = entity.getComponent(TransformComponent);
        // Built a moment ago, on the ground, perhaps with an order already
        if (flight.x === null && !ac && this.isOver(entity, this.fieldOf(entity), x, y)) flight.isDown = true;
        const moved = flight.x === null ? 0 : Math.hypot(x - flight.x, y - flight.y) / this.tileSize;
        flight.x = x;
        flight.y = y;
        fuel.supplied = false;

        if (fuel.stranded) {
            if (this.world.fallingAircraft) {
                this.flameOut(entity);
                return;
            }
            // Without the falls of C27 whoever reaches it can fill it up
            if (ac) return;
            this.supply.refuel(entity, fuel, deltaTime);
            this.supply.standOrGo(entity, fuel);
            return;
        }
        // Others may push it aside on the ground
        if (moved > 0 && (ac || entity.getComponent(MovementComponent).isMoving)) flight.isDown = false;
        const isCheck = now >= fuel.nextCheck;
        if (isCheck) {
            fuel.nextCheck = now + CHECK_MS;
            this.look(entity, fuel, ac);
        }
        if (!ac && flight.isDown && this.waitsToStart(entity, flight)) {
            const velocity = entity.getComponent(VelocityComponent);
            if (velocity) velocity.vx = velocity.vy = 0;
            this.fillUp(entity, fuel, ac, deltaTime);
            return;
        }
        if (isCheck || ac || flight.goalId !== null) {
            const wasDown = flight.isDown;
            flight.isDown = ac ? ON_GROUND.has(ac.state) : this.hasLanded(entity, flight);
            if (!ac && flight.isDown && !wasDown) this.touchDown(entity, fuel);
        }
        if (flight.isDown) {
            this.fillUp(entity, fuel, ac, deltaTime);
            return;
        }

        if (isLandedInField(entity)) return; // engines idle while soldiers get in or out (U23)
        this.burn(entity, fuel, ac, moved, deltaTime);
        if (fuel.amount <= 0) {
            if (this.world.fallingAircraft) {
                this.flameOut(entity);
            } else if (ac) {
                fuel.stranded = true;
                this.supply.report("fuel:empty", entity);
            } else {
                this.supply.standOrGo(entity, fuel);
            }
            return;
        }
        flight.bingo = this.bingoOf(fuel);
        if (!this.isGoingHome(entity, ac)) {
            flight.goalId = null;
            if (!ac) this.runways.forget(flight);
            if (isCheck && !ac && this.isIdleOverHome(entity, flight)) {
                entity.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND); // it comes down like all the others
            } else if (flight.siteId !== null && fuel.amount <= flight.bingo) this.turnHome(entity, fuel, ac);
        } else if (!ac && (isCheck || flight.goalId !== null)) {
            this.flyHome(entity, fuel);
        }
    }

    /** The engines stop and it falls (FU03). FallingAircraftSystem takes it over in the same step. */
    flameOut(entity) {
        this.supply.report("fuel:flameout", entity);
        const health = entity.getComponent(HealthComponent);
        if (health) {
            health.killedBy = null;
            health.currentHealth = 0;
            health.isDead = true;
            return;
        }
        this.world.fallingAircraft.start(entity, { cause: FALL_CAUSES.NO_FUEL });
        entity.active = false;
    }

    /** On the way by distance; in the air over one place by time. */
    burn(entity, fuel, ac, moved, deltaTime) {
        const { flight } = fuel;
        const isWaiting = ac
            ? FIXED_WING_CIRCLES.has(ac.state) || moved === 0
            : !entity.getComponent(MovementComponent).isMoving;
        fuel.burn(isWaiting ? flight.waitBurnPerSec * deltaTime : moved);
    }

    /** Once a second: the nearest place to land, and its own if that still takes it. Without one in reach, a strip that is too short. */
    look(entity, fuel, ac) {
        const { flight } = fuel;
        const sites = this.sitesFor(entity);
        const at = entity.getComponent(TransformComponent);
        let { site, distance } = nearestSite(sites, at);
        flight.isShort = false;
        if (!ac && !flight.isDown && (!site || (distance / this.tileSize) * fuel.burnScale > fuel.amount)) {
            const short = nearestSite(this.shortSitesFor(entity), at);
            if (short.site && short.distance < distance) {
                [site, distance] = [short.site, short.distance];
                flight.isShort = true;
                sites.push(site);
            }
        }
        flight.siteId = site?.id ?? null;
        flight.siteX = site?.x ?? null;
        flight.siteY = site?.y ?? null;
        const homeId = ac ? ac.homeCarrierId ?? ac.homePadId : entity.getComponent(UnitComponent).parkedAirfieldId ?? null;
        flight.home = !flight.isShort && sites.some(({ id }) => id === homeId) ? homeId : null;
        if (flight.goalId !== null && !sites.some(({ id }) => id === flight.goalId)) flight.goalId = null;
    }

    /** The fuel at which it has to turn back: the way to the nearest landing place, and the reserve. */
    bingoOf({ flight, burnScale }) {
        if (flight.siteId === null) return 0;
        const tiles = Math.hypot(flight.siteX - flight.x, flight.siteY - flight.y) / this.tileSize;
        return (tiles * (flight.isRisky ? 1 : 1 + flight.reserveRatio) + TURN_TILES) * burnScale;
    }

    isGoingHome(entity, ac) {
        return ac ? ac.state === AIR_STATES.RETURNING_TO_PAD : entity.getComponent(CommandComponent)?.currentCommand === REFUEL_COMMAND;
    }

    turnHome(entity, fuel, ac) {
        const { flight } = fuel;
        if (!fuel.warned) this.supply.report("fuel:bingo", entity);
        fuel.warned = true;
        if (ac) {
            ac.interceptTargetId = ac.escortTargetId = ac.targetX = ac.targetY = null;
            ac.state = AIR_STATES.RETURNING_TO_PAD;
            const goal = ac.homeCarrierId === null && this.chooseGoal(entity, fuel);
            if (goal) flight.goalId = ac.homePadId = goal.id;
            return;
        }
        const combat = entity.getComponent(CombatComponent);
        if (combat) combat.target = null;
        entity.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND);
        flight.goalId = null;
        this.flyHome(entity, fuel);
    }

    /**
     * Its own airfield if the fuel lasts that far, else another one of its side,
     * else a carrier, else a town's airport, each time the nearest.
     */
    chooseGoal(entity, fuel) {
        const { flight } = fuel;
        if (flight.isShort) return this.world.getEntityById(flight.siteId);
        const home = flight.home !== null && this.world.getEntityById(flight.home);
        if (home) {
            const at = home.getComponent(TransformComponent);
            const needed = (Math.hypot(at.x - flight.x, at.y - flight.y) / this.tileSize) * fuel.burnScale;
            if (needed <= fuel.amount + EPSILON) return home;
        }
        const reach = ((fuel.amount + EPSILON) / fuel.burnScale) * this.tileSize;
        const inReach = this.sitesFor(entity).filter((site) => Math.hypot(site.x - flight.x, site.y - flight.y) <= reach);
        for (const isKind of [({ entity: place }) => !isShip(place) && !isCivilianAirport(place), ({ entity: place }) => isShip(place)]) {
            const { site } = nearestSite(inReach.filter(isKind), flight);
            if (site) return site.entity;
        }
        return this.world.getEntityById(flight.siteId);
    }

    /** A unit on its way to a place on an airfield. It looks for another one when that is lost or full. */
    flyHome(entity, fuel) {
        const { flight } = fuel;
        const movement = entity.getComponent(MovementComponent);
        if (flight.goalId === null) {
            if (flight.siteId === null) { // nowhere to land: back to waiting for orders
                entity.getComponent(CommandComponent).clearCommands();
                movement.stop();
                this.supply.report("fuel:no_supply", entity);
                return;
            }
            const goal = this.chooseGoal(entity, fuel);
            const spot = goal && this.spotOn(goal, entity);
            if (!spot) return; // every place is taken at the moment: it circles and looks again
            const unit = entity.getComponent(UnitComponent);
            flight.goalId = goal.id;
            flight.isDiverted = unit.parkedAirfieldId !== null && unit.parkedAirfieldId !== undefined && unit.parkedAirfieldId !== goal.id;
            unit.parkedAirfieldId = goal.id; // keeps the place for it
            [flight.spotX, flight.spotY] = [spot.x, spot.y];
            this.runways.forget(flight);
        }
        const field = this.world.getEntityById(flight.goalId);
        if (isShip(field)) {
            const spot = this.deckSpot(field, entity);
            [flight.spotX, flight.spotY] = [spot.x, spot.y];
        }
        if (!this.comesIn(entity, fuel, field, movement)) return;
        if (movement.targetX !== flight.spotX || movement.targetY !== flight.spotY || !movement.isMoving) {
            movement.setTarget(flight.spotX, flight.spotY);
        }
    }

    /** Whether it may go to its place now. Else it circles, or is on its way to the end of the runway. */
    comesIn(entity, fuel, field, movement) {
        const { flight } = fuel;
        const need = this.runways.needOf(entity);
        if (need === 0 || flight.isRolling) return true;
        const middle = field.getComponent(TransformComponent);
        const away = Math.hypot(middle.x - flight.x, middle.y - flight.y) / this.tileSize;
        if (away > PATTERN_TILES && (flight.endX ?? null) === null) {
            flight.orbit = null;
            return true; // still on its way there
        }
        const isUrgent = fuel.amount <= (Math.hypot(flight.spotX - flight.x, flight.spotY - flight.y) / this.tileSize + URGENT_TILES) * fuel.burnScale;
        const answer = this.runways.ask(entity, field, { kind: "land", need, isUrgent, isShortOk: flight.isShort });
        if (answer === RUNWAY_ANSWERS.SHORT) {
            flight.goalId = flight.home = null;
            fuel.nextCheck = 0; // the runway was hit as it came in: it looks for another one
            return false;
        }
        if (answer === RUNWAY_ANSWERS.WAIT) {
            flight.endX = flight.endY = null;
            this.circle(flight, middle, movement);
            return false;
        }
        flight.orbit = null;
        if ((flight.endX ?? null) === null) {
            const { westX, eastX, centerlineY } = this.runways.runwayOf(field);
            if (isUrgent || westX === undefined) {
                if (!flight.isShort) {
                    flight.isRolling = true;
                    return true;
                }
            }
            const isFromWest = Math.abs(westX - flight.x) <= Math.abs(eastX - flight.x);
            [flight.endX, flight.endY] = [isFromWest ? westX : eastX, centerlineY];
            if (flight.isShort) this.overrunFrom(entity, field, flight, need, isFromWest ? 1 : -1, isFromWest ? eastX : westX);
        }
        if (Math.hypot(flight.endX - flight.x, flight.endY - flight.y) <= OVER_END_TILES * this.tileSize) {
            flight.isRolling = true;
            return true;
        }
        if (movement.targetX !== flight.endX || movement.targetY !== flight.endY || !movement.isMoving) movement.setTarget(flight.endX, flight.endY);
        return false;
    }

    /** Round the airfield, from one of eight points to the next. */
    circle(flight, middle, movement) {
        const pointAt = (i) => [CIRCLE_TILES * this.tileSize * Math.cos((i * Math.PI) / 4), CIRCLE_TILES * this.tileSize * Math.sin((i * Math.PI) / 4)];
        const clamp = (value, tiles) => (tiles ? Math.min(Math.max(value, this.tileSize), (tiles - 1) * this.tileSize) : value);
        const { width, height } = this.supply.tileMap ?? {};
        const placeOf = (i) => {
            const [dx, dy] = pointAt(i);
            return [clamp(middle.x + dx, width), clamp(middle.y + dy, height)];
        };
        if ((flight.orbit ?? null) === null) {
            flight.orbit = (Math.round(Math.atan2(flight.y - middle.y, flight.x - middle.x) / (Math.PI / 4)) + 9) % 8;
        }
        let [x, y] = placeOf(flight.orbit);
        if (Math.hypot(x - flight.x, y - flight.y) <= OVER_END_TILES * this.tileSize) {
            flight.orbit = (flight.orbit + 1) % 8;
            [x, y] = placeOf(flight.orbit);
        }
        if (movement.targetX !== x || movement.targetY !== y || !movement.isMoving) movement.setTarget(x, y);
    }

    /** Too short a strip: it comes to rest behind the far end of it, as far as there is open ground. */
    overrunFrom(entity, field, flight, need, direction, farX) {
        const { lengthTiles } = this.runways.runwayOf(field);
        const wanted = Math.min(OVERRUN.tiles, Math.ceil((need - lengthTiles) * OVERRUN.tilesPerMissing));
        const { tileMap } = this.supply;
        const ty = Math.floor(flight.endY / this.tileSize);
        const edge = Math.round(farX / this.tileSize) - (direction < 0 ? 1 : 0); // the first tile behind it, going east or west
        let tiles = 0;
        while (tiles < wanted && (!tileMap || tileMap.isBuildable(edge + tiles * direction, ty))) tiles++;
        flight.spotX = farX + direction * (tiles - 0.5) * this.tileSize;
        flight.spotY = flight.endY;
    }

    /** It is on the ground: the runway is free a little later, and too short a strip has its price. */
    touchDown(entity, { flight }) {
        const field = this.world.getEntityById(flight.goalId);
        const need = this.runways.needOf(entity);
        if (!field || need === 0) return;
        this.runways.touchDown(entity, field, need);
        this.runways.forget(flight);
        flight.toldShort = false;
        if (!flight.isShort) return;
        flight.isShort = false;
        const { lengthTiles, isMud } = this.runways.runwayOf(field);
        const health = entity.getComponent(HealthComponent);
        if (lengthTiles >= need || !health) return;
        const share = (OVERRUN.least + OVERRUN.most * ((need - lengthTiles) / need)) * (isMud ? OVERRUN.mudShare : 1);
        health.takeDamage(health.maxHealth * share);
        this.supply.report("runway:overrun", entity);
    }

    /** Whether it stands on the ground with an order to go, and has to wait for the runway. */
    waitsToStart(entity, flight) {
        const { isMoving } = entity.getComponent(MovementComponent);
        const field = this.fieldOf(entity);
        const need = this.runways.needOf(entity);
        if (!isMoving || this.isGoingHome(entity, null) || need === 0 || !isStanding(field)) {
            if (flight.waitKind === "start") flight.waitId = null;
            return false;
        }
        const answer = this.runways.ask(entity, field, { kind: "start", need });
        if (answer === RUNWAY_ANSWERS.GO) flight.toldShort = false;
        if (answer === RUNWAY_ANSWERS.SHORT && !flight.toldShort) {
            flight.toldShort = true;
            this.supply.report("runway:short", entity);
        }
        return answer !== RUNWAY_ANSWERS.GO;
    }

    fieldOf(entity) {
        const { parkedAirfieldId = null } = entity.getComponent(UnitComponent) ?? {};
        return parkedAirfieldId === null ? null : this.world.getEntityById(parkedAirfieldId);
    }

    /** What stands on the deck of a carrier goes where the ship goes. */
    rideAlong(entity, flight) {
        const ship = this.fieldOf(entity);
        if (!isShip(ship) || !isStanding(ship) || entity.getComponent(MovementComponent).isMoving) return;
        const spot = this.deckSpot(ship, entity);
        Object.assign(entity.getComponent(TransformComponent), { x: spot.x, y: spot.y, rotation: ship.getComponent(TransformComponent).rotation });
        ({ x: flight.x, y: flight.y } = entity.getComponent(TransformComponent));
    }

    /** It was sent to its own airfield and has nothing more to do. */
    isIdleOverHome(entity, flight) {
        const field = this.fieldOf(entity);
        return flight.home !== null && flight.home === field?.id && !entity.getComponent(MovementComponent).isMoving
            && !entity.getComponent(CombatComponent)?.target && this.isOver(entity, field, flight.x, flight.y);
    }

    spotOn(airfield, entity) {
        if (isShip(airfield)) return this.deckSpot(airfield, entity);
        const building = footprintOfEntity(airfield, this.buildingDefs, this.tileSize);
        const { padFootprints } = getAirfieldPadSummary(this.world, airfield, this.buildingDefs);
        // What flies over it is not in the way, but the places of those that are about to land are taken
        const inTheAir = this.aircraft().filter((other) => !other.getComponent(FuelComponent).flight.isDown);
        const entities = [...this.world.entities].filter((other) => other !== entity && !inTheAir.includes(other));
        const promised = inTheAir.filter((other) => other !== entity && other.active)
            .map((other) => other.getComponent(FuelComponent).flight)
            .filter(({ goalId }) => goalId === airfield.id)
            .map(({ spotX, spotY }) => ({ x: spotX, y: spotY }));
        return findAirfieldSpot({ building, tileSize: this.tileSize, entities, extraFootprints: padFootprints, promised });
    }

    /** Whether a unit stands on its airfield, or on a hangar or pad that belongs to it. */
    hasLanded(entity, flight) {
        const field = this.fieldOf(entity);
        if (!isStanding(field)) return false;
        const { isMoving } = entity.getComponent(MovementComponent);
        // It stays down where it is, also behind a strip that it ran off or on a ship under way
        if (flight.isDown && !isMoving) return true;
        const { x, y } = flight;
        if (flight.goalId === field.id) {
            return Math.hypot(x - flight.spotX, y - flight.spotY) <= LANDED_TILES * this.tileSize;
        }
        // What needs no runway comes down where it stands
        return !isMoving && this.runways.needOf(entity) === 0 && this.isOver(entity, field, x, y);
    }

    isOver(entity, field, x, y) {
        if (!isStanding(field)) return false;
        if (isShip(field)) {
            const ship = field.getComponent(TransformComponent);
            return Math.hypot(ship.x - x, ship.y - y) <= 2 * this.tileSize;
        }
        if (!field.hasComponent(BuildingComponent)) return false;
        const { padFootprints } = getAirfieldPadSummary(this.world, field, this.buildingDefs);
        return [footprintOfEntity(field, this.buildingDefs, this.tileSize), ...padFootprints].some(({ tx, ty, width, height }) => (
            x >= tx * this.tileSize && x <= (tx + width) * this.tileSize && y >= ty * this.tileSize && y <= (ty + height) * this.tileSize));
    }

    /** On the ground: diesel out of the stock of the base the airfield belongs to. */
    fillUp(entity, fuel, ac, deltaTime) {
        const { flight } = fuel;
        if (ac && ac.homeCarrierId !== null) return; // CarrierSystem fills it
        const id = ac ? ac.homePadId : entity.getComponent(UnitComponent).parkedAirfieldId;
        const place = id === null ? null : this.world.getEntityById(id);
        if (!place) return;
        if (!ac && this.isGoingHome(entity, ac)) {
            const movement = entity.getComponent(MovementComponent);
            if (movement.isMoving) {
                movement.stop();
                const velocity = entity.getComponent(VelocityComponent);
                if (velocity) velocity.vx = velocity.vy = 0;
            }
            if (fuel.level() >= FULL) {
                entity.getComponent(CommandComponent).clearCommands();
                // It waits here now. Patrols and escorts go on with what they did
                const ai = entity.getComponent(AIComponent);
                if (ai && !ai.patrolLegs && !ai.escortTargetId) ai.setPost(entity.getComponent(TransformComponent));
            }
        }
        if (fuel.level() >= FULL) {
            fuel.warned = flight.isRisky = flight.isDiverted = false;
            flight.goalId = null;
            return;
        }
        const building = place.getComponent(BuildingComponent);
        if (building?.constructing) return;
        // Without power the pumps are worked by hand: a plane has nowhere else to go for fuel
        const seconds = building?.powered === false ? deltaTime * this.supply.rules.emergencyShare : deltaTime;
        // A town's pumps give half as much a second as those of an airfield (U29)
        flight.tab.fillSeconds = this.supply.rules.fillSeconds * (isCivilianAirport(place) ? 2 : 1);
        this.supply.fillFrom(entity, fuel, { supply: flight.tab, faction: sideOf(entity) ?? ac.faction, entity: place }, seconds);
    }
}
