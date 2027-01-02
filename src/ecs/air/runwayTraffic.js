/**
 * Who may use a runway, and when (U37, docs/gameplay/runways.md).
 *
 * One aircraft at a time starts or lands on a runway; a second runway with its
 * tower takes another one. The rest wait on the ground or circle. Whoever needs
 * no runway, as a helicopter, never waits. AircraftFuel asks for every aircraft
 * that it flies home or lets go.
 *
 * All that it knows stands in `fuel.flight` of each aircraft, so it is saved
 * and hashed with them. Deterministic: no wall-clock timers or Math.random().
 */

import { BuildingComponent, UnitComponent } from "../Component.js";
import { getEffectiveRunwayLength, requiredRunwayLengthForUnit } from "../building/BuildingParts.js";
import { FuelComponent } from "../supply/fuel.js";
import { workLightSpeedMultiplier } from "../../game/baseLights.js";

export const RUNWAY_ANSWERS = Object.freeze({ GO: "go", WAIT: "wait", SHORT: "short" });
/** From this far away, in tiles, a plane asks for the runway, and this far out it circles until it gets it. */
export const PATTERN_TILES = 7;
export const CIRCLE_TILES = 5;
/** A plane in the air keeps the runway this long at most, if it never gets down. */
const APPROACH_MS = 20000;
/** Without lamps, landings in the dark take this many times as long. */
export const DARK_LANDING_FACTOR = 2.5;
/** How often it is decided who is next. */
const DECIDE_TICKS = 5;

/** Seconds that a start or landing takes up the runway: light planes 2.3, jets 3.8, the big bombers 4.5. */
export const runwaySecondsFor = (requiredTiles) => 1.5 + requiredTiles / 8;

/** Landings before starts, and then who waited longest. */
function isBefore(a, b) {
    if (a.kind !== b.kind) return a.kind === "land";
    return a.since !== b.since ? a.since < b.since : a.id < b.id;
}

export class RunwayTraffic {
    constructor(world, { buildingDefs = null, unitDefs = null, tileSize = 48, aircraft = () => [] } = {}) {
        Object.assign(this, { world, buildingDefs, unitDefs, tileSize, aircraft });
    }

    /** Tiles of runway that an aircraft needs: 0 for helicopters and airships. */
    needOf(entity) {
        const unit = entity.getComponent(UnitComponent);
        const def = unit && this.unitDefs?.get(unit.unitType);
        return def ? requiredRunwayLengthForUnit({ id: unit.unitType, ...def }, unit.faction) : 0;
    }

    /** The runway of an airfield. A carrier's deck takes one aircraft at a time too, whatever its length. */
    runwayOf(field) {
        if (!field.hasComponent(BuildingComponent)) return { lengthTiles: Infinity, simultaneousRunways: 1 };
        return getEffectiveRunwayLength(this.world, field, this.buildingDefs, this.tileSize);
    }

    /** How long a landing keeps the runway, longer in the dark without lamps (B12). */
    landingSeconds(field, need) {
        const isDark = workLightSpeedMultiplier(this.world, null, field, { tileSize: this.tileSize }) < 1;
        return runwaySecondsFor(need) * (isDark ? DARK_LANDING_FACTOR : 1);
    }

    /**
     * Ask for the runway of `field`, again in every step until the answer is `go`.
     *
     * @param {object} options
     * @param {"start"|"land"} options.kind
     * @param {number} options.need - tiles of runway
     * @param {boolean} [options.isUrgent] - it falls if it waits any longer
     * @param {boolean} [options.isShortOk] - an emergency landing, on whatever there is
     */
    ask(entity, field, { kind, need, isUrgent = false, isShortOk = false }) {
        const { flight } = entity.getComponent(FuelComponent);
        const now = this.world.simTimeMs;
        if (flight.runwayId === field.id && now < flight.runwayUntil && flight.waitKind === kind) return RUNWAY_ANSWERS.GO;
        if (flight.waitId !== field.id || flight.waitKind !== kind) {
            flight.waitId = field.id;
            flight.waitKind = kind;
            flight.waitSince = now;
        }
        if (this.world.tick % DECIDE_TICKS !== 0 && !isUrgent) return RUNWAY_ANSWERS.WAIT;
        const runway = this.runwayOf(field);
        if (runway.lengthTiles < need && !isShortOk) {
            flight.waitId = null;
            return RUNWAY_ANSWERS.SHORT;
        }
        // Nobody falls out of the sky because he waited: he comes down beside the one before him
        if (!isUrgent && this.ahead(entity, field, kind, now) >= runway.simultaneousRunways) return RUNWAY_ANSWERS.WAIT;
        flight.waitId = null;
        flight.runwayId = field.id;
        flight.runwayUntil = now + (kind === "land" ? APPROACH_MS : runwaySecondsFor(need) * 1000);
        return RUNWAY_ANSWERS.GO;
    }

    /** How many are on the runway or come before this one. */
    ahead(entity, field, kind, now) {
        const me = { kind, since: entity.getComponent(FuelComponent).flight.waitSince, id: entity.id };
        let count = 0;
        for (const other of this.aircraft()) {
            if (other === entity || !other.active) continue;
            const { flight } = other.getComponent(FuelComponent);
            if (flight.runwayId === field.id && now < flight.runwayUntil) count++;
            else if (flight.waitId === field.id && isBefore({ kind: flight.waitKind, since: flight.waitSince, id: other.id }, me)) count++;
        }
        return count;
    }

    /** It is down and rolls off: the runway is free again a little later. */
    touchDown(entity, field, need) {
        const { flight } = entity.getComponent(FuelComponent);
        if (flight.runwayId !== field.id) return;
        flight.runwayUntil = this.world.simTimeMs + this.landingSeconds(field, need) * 1000;
    }

    /** It neither waits for a runway nor comes in over one any more. */
    forget(flight) {
        flight.waitId = null;
        flight.endX = flight.endY = flight.orbit = null;
        flight.isRolling = false;
    }
}
