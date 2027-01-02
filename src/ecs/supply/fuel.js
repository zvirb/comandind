/**
 * Fuel in a vehicle, and anything that can give it: the two components of the
 * supply rules (docs/gameplay/fuel-and-supply.md). SupplySystem does the work.
 *
 * Plain JSON fields, so SaveLoad.js keeps them as they are.
 */

import { Component } from "../Component.js";

/** The order that sends a vehicle to the nearest supply. */
export const REFUEL_COMMAND = "refuel";
/** Below this share of a full tank a vehicle is low, and goes for more by itself when it has nothing to do. */
export const LOW_FUEL = 0.25;
/** An empty vehicle beside a supply drives off again from this share on, not at the first drop. */
export const RESTART_FUEL = 0.2;

/** What AircraftFuel.js keeps about a tank that flies. */
const createFlight = (waitBurnPerSec, reserveRatio) => ({
    waitBurnPerSec,
    reserveRatio,
    bingo: 0, // with this much left it has to turn back
    isRisky: false, // sent so far that the reserve is part of the way home
    isDown: false, // on the ground, where it burns nothing and fills up
    isDiverted: false, // on its way to another airfield than its own
    x: null, // where it was in the last step
    y: null,
    siteId: null, // the nearest place that it can land on
    siteX: null,
    siteY: null,
    home: null, // its own airfield, while that can take it
    goalId: null, // the airfield it is landing on, and the place there
    spotX: null,
    spotY: null,
    isShort: false, // that place is an emergency: its runway is too short for it (U37)
    waitId: null, // the airfield whose runway it waits for, in the air or on the ground, and since when
    waitKind: null, // `start` or `land`
    waitSince: 0,
    runwayId: null, // the airfield whose runway it has to itself, and until when
    runwayUntil: 0,
    endX: null, // the end of the runway that it comes in over; null once it is past it
    endY: null,
    wayX: null, // where it turns in towards a helipad, over the side that is free (B22)
    wayY: null,
    leaveX: null, // and where it is on its own way again after it left
    leaveY: null,
    isRolling: false, // it is past that end and on its way to its place
    orbit: null, // which of the eight points round the airfield it circles to
    deckPlace: null, // where it stands on a carrier
    toldShort: false, // its owner knows that it can't take off
    tab: { fromStockpile: true, buffer: 0, crystalBuffer: 0, fillSeconds: 8 } // what the base has paid in advance
});

/** The tank (or battery) of a vehicle. It counts in tiles: a full tank drives `capacity` tiles. */
export class FuelComponent extends Component {
    /**
     * @param {object} [fuel] - `fuel` of a unit in units.json
     * @param {number} [fuel.range] - tiles on a full tank
     * @param {number} [fuel.shots] - shots on a full tank, when it does not drive; left out for unarmed vehicles
     * @param {number} [fuel.tank] - diesel (or energy) it takes to fill it
     * @param {string|null} [fuel.flightMode] - of an aircraft: `runway`, `loiter` or `hover`
     * @param {number} [fuel.loiterBurnPerSec] - tiles' worth of fuel a second while it circles
     * @param {number} [fuel.hoverBurnPerSec] - the same while it hovers
     * @param {number} [fuel.reserveRatio] - share on top of the way home that an aircraft keeps
     */
    constructor({
        range = 200, shots = 0, tank = 1, burnScale = 1, flightMode = null, loiterBurnPerSec = 1, hoverBurnPerSec = loiterBurnPerSec, reserveRatio = 0.1
    } = {}) {
        super();
        this.capacity = range;
        this.amount = range;
        this.shotCost = shots > 0 ? range / shots : 0;
        this.tank = tank;
        this.burnScale = burnScale; // < 1 for more efficient engines or synthetic fuel upgrades
        this.dopedAmount = 0; // EC30: portion of tank filled with crystal-doped diesel
        this.dopedRangeMultiplier = 1; // EC30: range stretch factor for dopedAmount
        this.onCrystalBattery = false; // AB19: silent zero-diesel crystal battery drive
        this.stranded = false; // empty: it neither drives nor shoots
        this.drifting = false; // an empty ship: it crawls on and can still shoot (navalFuel.js)
        this.supplied = false; // took on fuel in the last step
        this.warned = false; // its owner knows that it is low
        this.heldTarget = null; // where it was going when it ran empty
        this.returnTo = null; // where it goes back to after a trip of its own
        this.driveOrder = null; // where it was last sent, so it asks for a route only once
        this.nextCheck = 0;
        this.flight = flightMode === null ? null : createFlight(flightMode === "hover" ? hoverBurnPerSec : loiterBurnPerSec, reserveRatio);
    }

    level() {
        return this.amount / this.capacity;
    }

    burn(tiles) {
        if (this.onCrystalBattery || !(tiles > 0)) return;
        this.dopedAmount = Math.min(Math.max(0, this.dopedAmount || 0), Math.max(0, this.amount));
        if (this.dopedAmount > 0 && (this.dopedRangeMultiplier || 1) > 1) {
            const dopedBurnScale = this.burnScale / this.dopedRangeMultiplier;
            const maxTilesOnDoped = dopedBurnScale > 0 ? this.dopedAmount / dopedBurnScale : Infinity;
            if (tiles <= maxTilesOnDoped) {
                const used = tiles * dopedBurnScale;
                this.dopedAmount = Math.max(0, this.dopedAmount - used);
                this.amount = Math.max(0, this.amount - used);
            } else {
                const usedDoped = this.dopedAmount;
                const remTiles = tiles - maxTilesOnDoped;
                const usedPlain = remTiles * this.burnScale;
                this.dopedAmount = 0;
                this.amount = Math.max(0, this.amount - usedDoped - usedPlain);
            }
            if (this.dopedAmount <= 1e-9) this.dopedAmount = 0;
        } else {
            this.dopedAmount = 0;
            this.amount = Math.max(0, this.amount - tiles * this.burnScale);
        }
    }

    burnShot() {
        this.burn(this.shotCost);
    }

    shiftPosition(shift) {
        this.heldTarget = shift.point(this.heldTarget);
        this.returnTo = shift.point(this.returnTo);
        this.driveOrder = shift.point(this.driveOrder);
        for (const [x, y] of this.flight ? [["x", "y"], ["siteX", "siteY"], ["spotX", "spotY"], ["endX", "endY"]] : []) {
            if ((this.flight[x] ?? null) === null) continue;
            this.flight[x] += shift.x;
            this.flight[y] += shift.y;
        }
    }
}

/**
 * Refuels the vehicles of its side that are near it. Put it on whatever should
 * do that: base buildings, supply trucks, dropped crates, the wagons of a train.
 */
export class SupplySourceComponent extends Component {
    /**
     * @param {object} [options]
     * @param {boolean} [options.fromStockpile] - a base building: it gives from its side's stockpile and has no stock
     * @param {number} [options.stock] - diesel (or energy) on board
     * @param {number} [options.capacity] - most it holds; a source that is a vehicle fills up at the base
     * @param {number} [options.radius] - tiles from its edge
     * @param {number} [options.fillSeconds] - time an empty vehicle takes to fill up here
     * @param {string|null} [options.faction] - its side, when it is neither a unit nor a building
     * @param {number|null} [options.expiresAt] - simulation time in ms at which it is gone
     */
    constructor({
        fromStockpile = false, stock = 0, capacity = stock, radius = 3, fillSeconds = 10, faction = null, expiresAt = null
    } = {}) {
        super();
        this.fromStockpile = fromStockpile;
        this.stock = stock;
        this.capacity = capacity;
        this.radius = radius;
        this.fillSeconds = fillSeconds;
        this.faction = faction;
        this.expiresAt = expiresAt;
        this.buffer = 0; // part of a unit already taken from the stockpile
        this.crystalBuffer = 0; // EC30: fractional crystal already taken from stockpile
        this.dopedStock = 0; // EC30: portion of mobile stock carrying crystal-doped diesel
        this.dopedRangeMultiplier = 1; // EC30: range stretch factor for dopedStock
        this.post = null; // where a supply truck waits between jobs
    }

    hasFuel() {
        return this.fromStockpile || this.stock > 0;
    }

    shiftPosition(shift) {
        this.post = shift.point(this.post);
    }
}

/** An aircraft is low a little before it has to turn back: this many times the fuel for the way home. */
export const NEAR_BINGO = 1.25;

/** Whether the player is warned: a vehicle below a quarter, an aircraft close to the point at which it turns back. */
export function isLowOnFuel(fuel) {
    if (!fuel.flight) return fuel.level() < LOW_FUEL;
    const { isDown, bingo, siteId } = fuel.flight;
    if (isDown) return false;
    return siteId === null ? fuel.level() < LOW_FUEL : fuel.amount <= bingo * NEAR_BINGO;
}

/** False for a vehicle that ran empty. Everything without a tank or on crystal battery always runs. */
export function hasPower(entity) {
    const fuel = entity.getComponent(FuelComponent);
    return !fuel || fuel.onCrystalBattery || !fuel.stranded;
}
