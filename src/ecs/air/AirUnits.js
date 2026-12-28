/**
 * Full air layer: helicopters, VTOLs, helipad rearming, and off-map support
 * aircraft passes (U13, Q12).
 *
 * Pure deterministic simulation module: no DOM, PIXI, wall-clock timers, or
 * Math.random. Aircraft fly straight over ground terrain (water, cliffs, trees,
 * buildings) on `LAYERS.AIR` and can only be targeted by weapons with
 * `LAYERS.AIR` in `targets`.
 */

import { Component, TransformComponent } from "../Component.js";
import { LAYERS, canTarget } from "../combat/weapons.js";

export const AIR_STATES = Object.freeze({
    PARKED: "parked",
    FLYING: "flying",
    RETURNING_TO_PAD: "returning-to-pad",
    REARMING: "rearming",
    OFF_MAP_PASS: "off-map-pass",
    COMPLETE: "complete"
});

/** Catalog of helicopters, VTOLs, transports, bombers, and support pass planes. */
export const AIRCRAFT_SPECS = Object.freeze({
    orca: Object.freeze({
        id: "orca",
        name: "Orca VTOL Gunship",
        faction: "factionA",
        kind: "vtol",
        speed: 190,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 112,
        cargoCapacity: 0,
        payloadType: "missile"
    }),
    apache: Object.freeze({
        id: "apache",
        name: "Apache Attack Helicopter",
        faction: "factionB",
        kind: "vtol",
        speed: 180,
        maxAmmo: 8,
        rearmRatePerSec: 2.5,
        altitude: 104,
        cargoCapacity: 0,
        payloadType: "autocannon"
    }),
    chinook: Object.freeze({
        id: "chinook",
        name: "Chinook Transport Helicopter",
        faction: "factionA",
        kind: "transport",
        speed: 140,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 108,
        cargoCapacity: 5,
        payloadType: "transport"
    }),
    "scrap-gyro": Object.freeze({
        id: "scrap-gyro",
        name: "Scrap Gyro",
        faction: "factionC",
        kind: "vtol",
        speed: 165,
        maxAmmo: 4,
        rearmRatePerSec: 2,
        altitude: 96,
        cargoCapacity: 0,
        payloadType: "flak-scrap"
    }),
    bomber: Object.freeze({
        id: "bomber",
        name: "Heavy Bomber",
        faction: "factionA",
        kind: "vtol",
        speed: 150,
        maxAmmo: 3,
        rearmRatePerSec: 1.5,
        altitude: 136,
        cargoCapacity: 0,
        payloadType: "bomb"
    }),
    "a10-napalm": Object.freeze({
        id: "a10-napalm",
        name: "A-10 Napalm Strike",
        faction: "factionA",
        kind: "support-pass",
        speed: 280,
        maxAmmo: 1,
        rearmRatePerSec: 0,
        altitude: 144,
        cargoCapacity: 0,
        payloadType: "napalm"
    }),
    "c17-cargo": Object.freeze({
        id: "c17-cargo",
        name: "C-17 Cargo Plane",
        faction: "factionB",
        kind: "support-pass",
        speed: 240,
        maxAmmo: 1,
        rearmRatePerSec: 0,
        altitude: 156,
        cargoCapacity: 8,
        payloadType: "cargo-drop"
    })
});

export class HelipadComponent extends Component {
    constructor({ faction = "factionA", capacity = 1, rearmRatePerSec = 2 } = {}) {
        super();
        this.faction = faction;
        this.capacity = Math.max(1, Math.trunc(Number(capacity) || 1));
        this.rearmRatePerSec = Math.max(0.1, Number(rearmRatePerSec) || 2);
        this.dockedAircraftIds = [];
    }

    hasRoom(aircraftId = null) {
        if (aircraftId !== null && this.dockedAircraftIds.includes(aircraftId)) return true;
        return this.dockedAircraftIds.length < this.capacity;
    }

    dock(aircraftId) {
        if (this.dockedAircraftIds.includes(aircraftId)) return true;
        if (this.dockedAircraftIds.length >= this.capacity) return false;
        this.dockedAircraftIds.push(aircraftId);
        return true;
    }

    undock(aircraftId) {
        this.dockedAircraftIds = this.dockedAircraftIds.filter((id) => id !== aircraftId);
    }
}

export class AircraftComponent extends Component {
    constructor(aircraftId = "orca", overrides = {}) {
        super();
        const spec = AIRCRAFT_SPECS[aircraftId] || AIRCRAFT_SPECS.orca;
        this.aircraftId = spec.id;
        this.faction = overrides.faction ?? spec.faction;
        this.kind = overrides.kind ?? spec.kind;
        this.layer = LAYERS.AIR;
        this.ignoresTerrain = true;
        this.speed = Math.max(1, Number(overrides.speed ?? spec.speed));
        this.altitude = Math.max(1, Number(overrides.altitude ?? spec.altitude));
        this.maxAmmo = Math.max(0, Math.trunc(Number(overrides.maxAmmo ?? spec.maxAmmo)));
        this.ammo = overrides.ammo === undefined ? this.maxAmmo : Math.min(this.maxAmmo, Math.max(0, overrides.ammo));
        this.rearmRatePerSec = Math.max(0, Number(overrides.rearmRatePerSec ?? spec.rearmRatePerSec));
        this.cargoCapacity = spec.cargoCapacity;
        this.payloadType = spec.payloadType;

        this.state = overrides.state ?? AIR_STATES.PARKED;
        this.homePadId = overrides.homePadId ?? null;
        this.targetX = overrides.targetX ?? null;
        this.targetY = overrides.targetY ?? null;
        this.exitX = overrides.exitX ?? null;
        this.exitY = overrides.exitY ?? null;
        this.payloadDropped = false;
        this.payload = overrides.payload ?? null;
        this.passengers = [];
        this.ammoProgress = 0;
    }

    shiftPosition(shift) {
        for (const [x, y] of [["targetX", "targetY"], ["exitX", "exitY"]]) {
            if (this[x] === null) continue;
            this[x] += shift.x;
            this[y] += shift.y;
        }
    }
}

/** True iff `weapon` can hit air-layer units (`Q12`). */
export function canWeaponHitAircraft(weapon) {
    if (!weapon || !Array.isArray(weapon.targets)) return false;
    return canTarget(weapon, LAYERS.AIR);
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
 * Deterministic air-layer simulator handling straight-line terrain-ignoring
 * flight, automatic helipad rearming, and single-pass support aircraft.
 */
export class AirUnitSystem {
    constructor(world, { onPayloadDrop = () => {}, onPassComplete = () => {}, arrivalDist = 8 } = {}) {
        this.world = world;
        this.onPayloadDrop = onPayloadDrop;
        this.onPassComplete = onPassComplete;
        this.arrivalDist = Math.max(1, Number(arrivalDist) || 8);
    }

    _iterEntities() {
        return this.world?.entities ? Array.from(this.world.entities) : [];
    }

    _findEntity(id) {
        if (id === null || id === undefined) return null;
        for (const e of this._iterEntities()) {
            if (e.id === id && e.active && !e.destroyed) return e;
        }
        return null;
    }

    _findAvailablePad(aircraftEntity, ac) {
        const preferred = this._findEntity(ac.homePadId);
        const preferredPad = preferred?.getComponent(HelipadComponent);
        if (preferredPad && preferredPad.faction === ac.faction && preferredPad.hasRoom(aircraftEntity.id)) {
            return preferred;
        }
        const t = aircraftEntity.getComponent(TransformComponent);
        let best = null;
        let bestDist = Infinity;
        for (const e of this._iterEntities()) {
            if (!e.active || e.destroyed) continue;
            const pad = e.getComponent(HelipadComponent);
            const pt = e.getComponent(TransformComponent);
            if (!pad || !pt || pad.faction !== ac.faction || !pad.hasRoom(aircraftEntity.id)) continue;
            const d = Math.hypot(pt.x - t.x, pt.y - t.y);
            if (d < bestDist || (d === bestDist && (!best || e.id < best.id))) {
                bestDist = d;
                best = e;
            }
        }
        return best;
    }

    /** Order a helicopter/VTOL to fly directly to `(x, y)` over any terrain. */
    orderMove(entity, x, y) {
        const ac = entity?.getComponent(AircraftComponent);
        if (!ac || ac.kind === "support-pass") return false;
        const oldPad = this._findEntity(ac.homePadId);
        oldPad?.getComponent(HelipadComponent)?.undock(entity.id);
        ac.targetX = x;
        ac.targetY = y;
        ac.state = AIR_STATES.FLYING;
        return true;
    }

    /** Consume one round of ammo; auto-routes to helipad when empty. */
    fireWeapon(entity) {
        const ac = entity?.getComponent(AircraftComponent);
        if (!ac || ac.maxAmmo <= 0 || ac.ammo <= 0) return false;
        ac.ammo--;
        if (ac.ammo === 0 && ac.kind === "vtol") {
            ac.state = AIR_STATES.RETURNING_TO_PAD;
        }
        return true;
    }

    /** Spawn and launch an off-map support pass (A-10 napalm or C-17 cargo). */
    launchSupportPass({
        aircraftId = "a10-napalm",
        faction = "factionA",
        entryX = 0,
        entryY = 0,
        targetX = 500,
        targetY = 500,
        exitX = 1000,
        exitY = 1000,
        payload = null
    } = {}) {
        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent(entryX, entryY));
        const ac = new AircraftComponent(aircraftId, {
            faction,
            kind: "support-pass",
            state: AIR_STATES.OFF_MAP_PASS,
            targetX,
            targetY,
            exitX,
            exitY,
            payload
        });
        entity.addComponent(ac);
        return entity;
    }

    /** Advance all air units and helipad rearming by `dtSec` simulation seconds. */
    update(dtSec) {
        const stepSec = Math.max(0, Number(dtSec) || 0);
        if (stepSec <= 0) return;

        for (const entity of this._iterEntities()) {
            if (!entity.active || entity.destroyed) continue;
            const ac = entity.getComponent(AircraftComponent);
            const t = entity.getComponent(TransformComponent);
            if (!ac || !t) continue;

            const stepDist = ac.speed * stepSec;

            if (ac.state === AIR_STATES.FLYING && ac.targetX !== null && ac.targetY !== null) {
                const arrived = moveToward(t, ac.targetX, ac.targetY, stepDist);
                if (arrived) {
                    ac.targetX = null;
                    ac.targetY = null;
                }
            } else if (ac.state === AIR_STATES.RETURNING_TO_PAD) {
                const padEntity = this._findAvailablePad(entity, ac);
                if (!padEntity) {
                    // No friendly helipad available yet; hover safely.
                    continue;
                }
                ac.homePadId = padEntity.id;
                const pt = padEntity.getComponent(TransformComponent);
                const pad = padEntity.getComponent(HelipadComponent);
                const arrived = moveToward(t, pt.x, pt.y, stepDist);
                if (arrived && pad.dock(entity.id)) {
                    ac.state = AIR_STATES.REARMING;
                    ac.targetX = null;
                    ac.targetY = null;
                }
            } else if (ac.state === AIR_STATES.REARMING) {
                const padEntity = this._findEntity(ac.homePadId);
                const pad = padEntity?.getComponent(HelipadComponent);
                if (!pad || pad.faction !== ac.faction) {
                    ac.state = AIR_STATES.RETURNING_TO_PAD;
                    continue;
                }
                const rate = Math.max(ac.rearmRatePerSec, pad.rearmRatePerSec);
                ac.ammoProgress += rate * stepSec;
                const gained = Math.floor(ac.ammoProgress);
                if (gained > 0) {
                    ac.ammo = Math.min(ac.maxAmmo, ac.ammo + gained);
                    ac.ammoProgress -= gained;
                }
                if (ac.ammo >= ac.maxAmmo) {
                    ac.ammo = ac.maxAmmo;
                    ac.ammoProgress = 0;
                    ac.state = AIR_STATES.PARKED;
                }
            } else if (ac.state === AIR_STATES.OFF_MAP_PASS) {
                if (!ac.payloadDropped && ac.targetX !== null && ac.targetY !== null) {
                    const reachedTarget = moveToward(t, ac.targetX, ac.targetY, stepDist);
                    if (reachedTarget) {
                        ac.payloadDropped = true;
                        ac.ammo = 0;
                        this.onPayloadDrop({
                            entity,
                            aircraft: ac,
                            x: t.x,
                            y: t.y,
                            payload: ac.payload,
                            payloadType: ac.payloadType
                        });
                    }
                } else if (ac.exitX !== null && ac.exitY !== null) {
                    const exited = moveToward(t, ac.exitX, ac.exitY, stepDist);
                    if (exited) {
                        ac.state = AIR_STATES.COMPLETE;
                        this.onPassComplete({ entity, aircraft: ac });
                    }
                }
            }
        }
    }
}
