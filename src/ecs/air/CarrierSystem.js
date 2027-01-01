/**
 * NV11 — Aircraft carriers: planes start, land, refuel, rearm and slowly
 * repair at sea. Data-driven from `units.json` (`abilities.aircraftCapacity`
 * and `abilities.allowedAircraft`, including `factionOverrides`) so 2050
 * carriers reuse the exact same simulation code.
 *
 * Pure deterministic simulation module: no DOM, PIXI, wall-clock timers, or
 * Math.random.
 */

import { Component, HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { SinkingShipComponent } from "../combat/navalCombat.js";
import { FuelComponent } from "../supply/fuel.js";
import {
    AIR_STATES,
    AircraftComponent,
    HelipadComponent,
    getRunwayLength
} from "./AirUnits.js";

const DEFAULT_CARRIER_SPEC = Object.freeze({
    capacity: 4,
    allowedAircraft: Object.freeze(["jet-fighter", "ground-attack-plane", "spotter-plane", "transport-helicopter", "tandem-helicopter", "air"])
});

/**
 * Resolve carrier capacity & allowed aircraft list from `units.json`.
 */
export function resolveCarrierDeckSpec(unitId = "aircraft-carrier", faction = "factionA", unitDefs = null) {
    const def = unitDefs?.[unitId] || null;
    if (!def) {
        return {
            capacity: DEFAULT_CARRIER_SPEC.capacity,
            allowedAircraft: [...DEFAULT_CARRIER_SPEC.allowedAircraft]
        };
    }
    const baseAb = def.abilities || {};
    const fovAb = faction ? (def.factionOverrides?.[faction]?.abilities || {}) : {};
    const capacity = Math.max(
        1,
        Math.trunc(Number(fovAb.aircraftCapacity ?? baseAb.aircraftCapacity ?? DEFAULT_CARRIER_SPEC.capacity))
    );
    const allowedRaw = fovAb.allowedAircraft ?? baseAb.allowedAircraft ?? DEFAULT_CARRIER_SPEC.allowedAircraft;
    return {
        capacity,
        allowedAircraft: Array.isArray(allowedRaw) ? [...allowedRaw] : [...DEFAULT_CARRIER_SPEC.allowedAircraft]
    };
}

export class CarrierDeckComponent extends Component {
    constructor({
        faction = "factionA",
        unitType = "aircraft-carrier",
        capacity = 6,
        allowedAircraft = null,
        opDurationSec = 1.2,
        rearmRatePerSec = 2,
        repairRatePerSec = 4,
        refuelRatePerSec = 15,
        unitDefs = null
    } = {}) {
        super();
        const spec = unitDefs ? resolveCarrierDeckSpec(unitType, faction, unitDefs) : null;
        this.faction = faction;
        this.unitType = unitType;
        this.capacity = Math.max(1, Math.trunc(Number(spec?.capacity ?? capacity)));
        this.allowedAircraft = Array.isArray(allowedAircraft)
            ? [...allowedAircraft]
            : (spec ? [...spec.allowedAircraft] : [...DEFAULT_CARRIER_SPEC.allowedAircraft]);
        this.embarkedAircraftIds = [];
        this.assignedAircraftIds = [];
        this.launchQueue = [];
        this.landQueue = [];
        this.activeOp = null; // { kind: "launch" | "land", aircraftId, remainingSec, targetX, targetY }
        this.deckOperational = true;
        this.lockedHeading = null;
        this.opDurationSec = Math.max(0.1, Number(opDurationSec) || 1.2);
        this.rearmRatePerSec = Math.max(0, Number(rearmRatePerSec) || 2);
        this.repairRatePerSec = Math.max(0, Number(repairRatePerSec) || 4);
        this.refuelRatePerSec = Math.max(0, Number(refuelRatePerSec) || 15);
        this.sinkingProcessed = false;
    }

    hasRoom(aircraftId = null) {
        if (aircraftId !== null && this.assignedAircraftIds.includes(aircraftId)) return true;
        return this.assignedAircraftIds.length < this.capacity;
    }

    allows(aircraftId) {
        return this.allowedAircraft.includes(aircraftId);
    }
}

/**
 * Selection-panel summary showing planes aboard, assigned, free places and deck state.
 */
export function getCarrierDeckSummary(carrierEntity, _world = null) {
    const deck = carrierEntity?.getComponent?.(CarrierDeckComponent);
    if (!deck) return null;
    const occupied = deck.embarkedAircraftIds.length;
    const assigned = deck.assignedAircraftIds.length;
    return {
        capacity: deck.capacity,
        occupied,
        assigned,
        free: Math.max(0, deck.capacity - assigned),
        deckOperational: Boolean(deck.deckOperational),
        embarkedIds: [...deck.embarkedAircraftIds],
        assignedIds: [...deck.assignedAircraftIds],
        activeOp: deck.activeOp ? { ...deck.activeOp } : null
    };
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    if (hp && hp.isDead) return false;
    return true;
}

function isCarrierSinkingOrDead(carrierEntity) {
    if (!carrierEntity || !carrierEntity.active || carrierEntity.destroyed) return true;
    const hp = carrierEntity.getComponent?.(HealthComponent);
    if (hp && (hp.isDead || hp.currentHealth <= 0)) return true;
    if (carrierEntity.hasComponent?.(SinkingShipComponent)) return true;
    return false;
}

function moveToward(transform, targetX, targetY, step) {
    const dx = targetX - transform.x;
    const dy = targetY - transform.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= step || dist === 0) {
        transform.x = targetX;
        transform.y = targetY;
        return true;
    }
    transform.x += (dx / dist) * step;
    transform.y += (dy / dist) * step;
    transform.rotation = Math.atan2(dy, dx);
    return false;
}

/**
 * Deterministic floating-airfield system managing embarked aircraft,
 * one-at-a-time launch/landing with straight sailing, <50% HP deck closure,
 * at-sea rearm/refuel/repair, and sinking diversions/crashes.
 */
export class CarrierSystem {
    constructor(world, {
        unitDefs = null,
        airUnitSystem = null,
        onRefused = () => {},
        onAircraftLost = () => {},
        onAircraftDiverted = () => {}
    } = {}) {
        this.world = world;
        this.priority = 3.45;
        this.enabled = true;
        this.destroyed = false;
        this.entities = new Set();
        this.requiredComponents = [];
        this.unitDefs = unitDefs;
        this.airUnitSystem = airUnitSystem;
        this.onRefused = onRefused;
        this.onAircraftLost = onAircraftLost;
        this.onAircraftDiverted = onAircraftDiverted;
    }

    matchesEntity() { return false; }
    addEntity(e) { this.entities.add(e); }
    removeEntity(e) { this.entities.delete(e); }
    shiftPosition() {}
    destroy() { this.destroyed = true; this.entities.clear(); }

    _iterEntities() {
        return this.world?.entities ? Array.from(this.world.entities).sort((a, b) => a.id - b.id) : [];
    }

    _findEntity(id, allowDead = false) {
        if (id === null || id === undefined) return null;
        for (const e of this._iterEntities()) {
            if (e.id === id && (allowDead || isEntityAlive(e))) return e;
        }
        return null;
    }

    _detachFromOldHome(aircraftEntity, ac) {
        if (ac.homePadId !== null && ac.homePadId !== undefined) {
            const oldPad = this._findEntity(ac.homePadId, true);
            oldPad?.getComponent?.(HelipadComponent)?.undock(aircraftEntity.id);
        }
        if (ac.homeCarrierId !== null && ac.homeCarrierId !== undefined) {
            const oldCarrier = this._findEntity(ac.homeCarrierId, true);
            const oldDeck = oldCarrier?.getComponent?.(CarrierDeckComponent);
            if (oldDeck) {
                oldDeck.assignedAircraftIds = oldDeck.assignedAircraftIds.filter((id) => id !== aircraftEntity.id);
                oldDeck.embarkedAircraftIds = oldDeck.embarkedAircraftIds.filter((id) => id !== aircraftEntity.id);
                oldDeck.launchQueue = oldDeck.launchQueue.filter((q) => q.aircraftId !== aircraftEntity.id);
                oldDeck.landQueue = oldDeck.landQueue.filter((id) => id !== aircraftEntity.id);
                if (oldDeck.activeOp?.aircraftId === aircraftEntity.id) {
                    oldDeck.activeOp = null;
                    oldDeck.lockedHeading = null;
                }
            }
        }
    }

    /** Check whether `carrierEntity` can accept `aircraftEntity`. */
    canAcceptAircraft(carrierEntity, aircraftEntity) {
        const deck = carrierEntity?.getComponent?.(CarrierDeckComponent);
        const ac = aircraftEntity?.getComponent?.(AircraftComponent);
        if (!deck || !ac || isCarrierSinkingOrDead(carrierEntity)) {
            return { ok: false, reason: "no-carrier" };
        }
        if (deck.faction !== ac.faction) {
            return { ok: false, reason: "wrong-faction" };
        }
        if (!deck.deckOperational) {
            return { ok: false, reason: "deck-damaged" };
        }
        if (!deck.allows(ac.aircraftId)) {
            return { ok: false, reason: "too-big-or-fast" };
        }
        if (!deck.hasRoom(aircraftEntity.id)) {
            return { ok: false, reason: "deck-full" };
        }
        return { ok: true, reason: null };
    }

    /** Order a plane from an airfield (or another carrier) to base on `carrierEntity`. */
    orderAssignToCarrier(aircraftEntity, carrierEntity) {
        const check = this.canAcceptAircraft(carrierEntity, aircraftEntity);
        if (!check.ok) {
            this.onRefused({ carrier: carrierEntity, aircraft: aircraftEntity, reason: check.reason });
            return check;
        }
        const deck = carrierEntity.getComponent(CarrierDeckComponent);
        const ac = aircraftEntity.getComponent(AircraftComponent);
        const ct = carrierEntity.getComponent(TransformComponent);
        const at = aircraftEntity.getComponent(TransformComponent);
        if (!ct || !at) return { ok: false, reason: "missing-transform" };

        this._detachFromOldHome(aircraftEntity, ac);
        ac.homeCarrierId = carrierEntity.id;
        ac.homePadId = null;
        if (!deck.assignedAircraftIds.includes(aircraftEntity.id)) {
            deck.assignedAircraftIds.push(aircraftEntity.id);
        }
        ac.targetX = ct.x;
        ac.targetY = ct.y;
        ac.state = AIR_STATES.RETURNING_TO_PAD;
        return { ok: true, reason: null };
    }

    /** Move a carrier-based aircraft back to a land airfield. */
    orderAssignToAirfield(aircraftEntity, airfieldEntity) {
        const ac = aircraftEntity?.getComponent?.(AircraftComponent);
        const pad = airfieldEntity?.getComponent?.(HelipadComponent);
        const pt = airfieldEntity?.getComponent?.(TransformComponent);
        if (!ac || !pad || !pt || pad.faction !== ac.faction) {
            return { ok: false, reason: "invalid-airfield" };
        }
        if (ac.minRunwayLength > 0 && getRunwayLength(airfieldEntity, this.world) < ac.minRunwayLength) {
            return { ok: false, reason: "runway-too-short" };
        }
        if (!pad.hasRoom(aircraftEntity.id)) {
            return { ok: false, reason: "airfield-full" };
        }
        this._detachFromOldHome(aircraftEntity, ac);
        ac.homeCarrierId = null;
        ac.homePadId = airfieldEntity.id;
        ac.targetX = pt.x;
        ac.targetY = pt.y;
        ac.state = AIR_STATES.RETURNING_TO_PAD;
        return { ok: true, reason: null };
    }

    /** Queue one embarked plane to launch toward `(targetX, targetY)`. */
    orderLaunch(carrierEntity, aircraftEntity, targetX, targetY) {
        const deck = carrierEntity?.getComponent?.(CarrierDeckComponent);
        const ac = aircraftEntity?.getComponent?.(AircraftComponent);
        if (!deck || !ac || isCarrierSinkingOrDead(carrierEntity)) {
            return { ok: false, reason: "no-carrier" };
        }
        if (!deck.deckOperational) {
            this.onRefused({ carrier: carrierEntity, aircraft: aircraftEntity, reason: "deck-damaged" });
            return { ok: false, reason: "deck-damaged" };
        }
        if (!deck.embarkedAircraftIds.includes(aircraftEntity.id)) {
            return { ok: false, reason: "not-embarked" };
        }
        if (deck.launchQueue.some((q) => q.aircraftId === aircraftEntity.id) || deck.activeOp?.aircraftId === aircraftEntity.id) {
            return { ok: false, reason: "already-queued" };
        }
        deck.launchQueue.push({ aircraftId: aircraftEntity.id, targetX, targetY });
        return { ok: true, reason: null };
    }

    _handleCarrierSinking(carrierEntity, deck) {
        deck.sinkingProcessed = true;
        deck.deckOperational = false;
        deck.activeOp = null;
        deck.lockedHeading = null;
        deck.launchQueue = [];
        deck.landQueue = [];

        const embarkedSet = new Set(deck.embarkedAircraftIds);
        // Planes parked aboard are lost with the ship
        for (const aid of deck.embarkedAircraftIds) {
            const plane = this._findEntity(aid, true);
            if (plane) {
                const hp = plane.getComponent?.(HealthComponent);
                if (hp) { hp.currentHealth = 0; hp.isDead = true; }
                plane.active = false;
                this.onAircraftLost({ carrier: carrierEntity, aircraft: plane, reason: "sunk-with-carrier" });
            }
        }
        deck.embarkedAircraftIds = [];

        // Airborne planes divert to nearest friendly operational carrier or airfield in fuel range, or crash
        for (const aid of deck.assignedAircraftIds) {
            if (embarkedSet.has(aid)) continue;
            const plane = this._findEntity(aid);
            if (!plane) continue;
            const ac = plane.getComponent(AircraftComponent);
            const pt = plane.getComponent(TransformComponent);
            if (!ac || !pt) continue;

            ac.homeCarrierId = null;
            const tank = plane.getComponent(FuelComponent);
            const maxRange = tank
                ? (tank.amount / tank.burnScale) * (this.world.tileMap?.tileSize ?? 48)
                : ac.fuel !== null && Number.isFinite(ac.fuel) ? Math.max(0, ac.fuel) * Math.max(1, ac.speed) : Infinity;

            let bestCarrier = null;
            let bestAirfield = null;
            let bestDist = Infinity;

            for (const cand of this._iterEntities()) {
                if (cand.id === carrierEntity.id || !isEntityAlive(cand)) continue;
                const ct = cand.getComponent(TransformComponent);
                if (!ct) continue;
                const d = Math.hypot(ct.x - pt.x, ct.y - pt.y);
                if (d > maxRange) continue;

                const cDeck = cand.getComponent(CarrierDeckComponent);
                if (cDeck && !isCarrierSinkingOrDead(cand) && this.canAcceptAircraft(cand, plane).ok) {
                    if (d < bestDist || (d === bestDist && (!bestCarrier && !bestAirfield))) {
                        bestDist = d;
                        bestCarrier = cand;
                        bestAirfield = null;
                    }
                    continue;
                }
                const pad = cand.getComponent(HelipadComponent);
                if (pad && pad.faction === ac.faction && pad.hasRoom(plane.id)) {
                    if (ac.minRunwayLength > 0 && getRunwayLength(cand, this.world) < ac.minRunwayLength) continue;
                    if (d < bestDist) {
                        bestDist = d;
                        bestAirfield = cand;
                        bestCarrier = null;
                    }
                }
            }

            if (bestCarrier) {
                this.orderAssignToCarrier(plane, bestCarrier);
                this.onAircraftDiverted({ fromCarrier: carrierEntity, to: bestCarrier, aircraft: plane, kind: "carrier" });
            } else if (bestAirfield) {
                this.orderAssignToAirfield(plane, bestAirfield);
                this.onAircraftDiverted({ fromCarrier: carrierEntity, to: bestAirfield, aircraft: plane, kind: "airfield" });
            } else {
                // Out of range / no free deck -> crash
                if (ac.fuel !== null) ac.fuel = 0;
                const hp = plane.getComponent?.(HealthComponent);
                if (hp) { hp.currentHealth = 0; hp.isDead = true; }
                plane.active = false;
                this.onAircraftLost({ carrier: carrierEntity, aircraft: plane, reason: "divert-out-of-fuel" });
            }
        }
        deck.assignedAircraftIds = [];
    }

    update(dtSec) {
        const stepSec = Math.max(0, Number(dtSec) || 0);
        if (stepSec <= 0) return;

        for (const carrier of this._iterEntities()) {
            const deck = carrier.getComponent?.(CarrierDeckComponent);
            if (!deck) continue;
            if (deck.sinkingProcessed) continue;

            if (isCarrierSinkingOrDead(carrier)) {
                this._handleCarrierSinking(carrier, deck);
                continue;
            }

            const ct = carrier.getComponent(TransformComponent);
            const chp = carrier.getComponent(HealthComponent);
            if (!ct) continue;

            // Half-health deck closure rule (reopens once repaired >= 50%)
            if (chp && chp.maxHealth > 0) {
                deck.deckOperational = chp.currentHealth >= chp.maxHealth * 0.5;
            } else {
                deck.deckOperational = true;
            }

            // 1. Advance active launch/landing op & keep carrier sailing straight
            if (deck.activeOp) {
                if (deck.lockedHeading !== null) {
                    ct.rotation = deck.lockedHeading;
                    const mv = carrier.getComponent?.(MovementComponent);
                    if (mv && mv.isMoving) {
                        // Lock turn rate while launching/recovering so carrier sails straight
                        mv.targetRotation = deck.lockedHeading;
                    }
                }
                deck.activeOp.remainingSec -= stepSec;
                if (deck.activeOp.remainingSec <= 0) {
                    const op = deck.activeOp;
                    deck.activeOp = null;
                    const plane = this._findEntity(op.aircraftId);
                    const ac = plane?.getComponent?.(AircraftComponent);
                    const pt = plane?.getComponent?.(TransformComponent);
                    if (plane && ac && pt) {
                        if (op.kind === "launch") {
                            deck.embarkedAircraftIds = deck.embarkedAircraftIds.filter((id) => id !== plane.id);
                            pt.x = ct.x;
                            pt.y = ct.y;
                            ac.targetX = op.targetX;
                            ac.targetY = op.targetY;
                            ac.state = AIR_STATES.FLYING;
                        } else if (op.kind === "land") {
                            if (!deck.embarkedAircraftIds.includes(plane.id)) {
                                deck.embarkedAircraftIds.push(plane.id);
                            }
                            pt.x = ct.x;
                            pt.y = ct.y;
                            ac.targetX = null;
                            ac.targetY = null;
                            ac.state = AIR_STATES.REARMING;
                        }
                    }
                    if (!deck.launchQueue.length && !deck.landQueue.length) {
                        deck.lockedHeading = null;
                    }
                }
            }

            // 2. Steer airborne planes homed to this carrier when returning
            for (const aid of [...deck.assignedAircraftIds]) {
                if (deck.embarkedAircraftIds.includes(aid)) continue;
                if (deck.activeOp?.aircraftId === aid) continue;
                const plane = this._findEntity(aid);
                if (!plane) {
                    deck.assignedAircraftIds = deck.assignedAircraftIds.filter((id) => id !== aid);
                    deck.landQueue = deck.landQueue.filter((id) => id !== aid);
                    continue;
                }
                const ac = plane.getComponent(AircraftComponent);
                const pt = plane.getComponent(TransformComponent);
                if (!ac || !pt) continue;
                if (ac.homeCarrierId !== carrier.id) continue;

                // Burn flight fuel while airborne if tracked
                if (ac.fuel !== null && ac.state !== AIR_STATES.PARKED && ac.state !== AIR_STATES.REARMING) {
                    ac.fuel = Math.max(0, ac.fuel - stepSec);
                }

                if (ac.state === AIR_STATES.RETURNING_TO_PAD) {
                    const arrived = moveToward(pt, ct.x, ct.y, ac.speed * stepSec);
                    if (arrived && !deck.landQueue.includes(aid)) {
                        deck.landQueue.push(aid);
                    }
                }
            }

            // 3. Start next launch or landing op (strictly 1 at a time!) if deck is operational
            if (!deck.activeOp && deck.deckOperational) {
                if (deck.landQueue.length > 0) {
                    const nextId = deck.landQueue.shift();
                    deck.lockedHeading = ct.rotation;
                    deck.activeOp = {
                        kind: "land",
                        aircraftId: nextId,
                        remainingSec: deck.opDurationSec,
                        targetX: null,
                        targetY: null
                    };
                } else if (deck.launchQueue.length > 0 && this.world.getWeather?.().effects.grounded !== true) {
                    const req = deck.launchQueue.shift();
                    deck.lockedHeading = ct.rotation;
                    deck.activeOp = {
                        kind: "launch",
                        aircraftId: req.aircraftId,
                        remainingSec: deck.opDurationSec,
                        targetX: req.targetX,
                        targetY: req.targetY
                    };
                }
            }

            // 4. Sync, rearm, refuel & slowly repair parked planes aboard
            for (const aid of [...deck.embarkedAircraftIds]) {
                const plane = this._findEntity(aid);
                if (!plane) {
                    deck.embarkedAircraftIds = deck.embarkedAircraftIds.filter((id) => id !== aid);
                    deck.assignedAircraftIds = deck.assignedAircraftIds.filter((id) => id !== aid);
                    continue;
                }
                const ac = plane.getComponent(AircraftComponent);
                const pt = plane.getComponent(TransformComponent);
                if (pt) { pt.x = ct.x; pt.y = ct.y; }
                if (ac) {
                    if (ac.ammo < ac.maxAmmo) {
                        const rate = Math.max(ac.rearmRatePerSec, deck.rearmRatePerSec);
                        ac.ammoProgress = (ac.ammoProgress || 0) + rate * stepSec;
                        const gained = Math.floor(ac.ammoProgress);
                        if (gained > 0) {
                            ac.ammo = Math.min(ac.maxAmmo, ac.ammo + gained);
                            ac.ammoProgress -= gained;
                        }
                    }
                    if (ac.fuel !== null && ac.maxFuel !== null && ac.fuel < ac.maxFuel) {
                        ac.fuel = Math.min(ac.maxFuel, ac.fuel + deck.refuelRatePerSec * stepSec);
                    }
                    const fComp = plane.getComponent?.(FuelComponent);
                    if (fComp && typeof fComp.amount === "number" && typeof fComp.capacity === "number") {
                        fComp.amount = Math.min(fComp.capacity, fComp.amount + deck.refuelRatePerSec * stepSec);
                    }
                    const php = plane.getComponent?.(HealthComponent);
                    if (php && !php.isDead && php.currentHealth < php.maxHealth) {
                        php.currentHealth = Math.min(php.maxHealth, php.currentHealth + deck.repairRatePerSec * stepSec);
                    }
                    if (ac.state === AIR_STATES.REARMING && ac.ammo >= ac.maxAmmo) {
                        ac.ammoProgress = 0;
                        ac.state = AIR_STATES.PARKED;
                    }
                }
            }
        }
    }
}
