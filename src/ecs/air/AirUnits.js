/**
 * Full air layer: 1950s runway, loitering, hovering and off-map support
 * aircraft, helipad/runway rearming, and air-to-air interception/escort
 * (U13, U22, Q12).
 *
 * Pure deterministic simulation module: no DOM, PIXI, wall-clock timers, or
 * Math.random. Aircraft fly straight over ground terrain (water, cliffs, trees,
 * buildings) on `LAYERS.AIR` and can only be targeted by weapons with
 * `LAYERS.AIR` in `targets` (or by intercepting fighters).
 */

import { Component, HealthComponent, TransformComponent } from "../Component.js";
import { buildingMatchesParentRole, getEffectiveRunwayLength } from "../building/BuildingParts.js";
import { LAYERS, canTarget } from "../combat/weapons.js";
import { FuelComponent } from "../supply/fuel.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";

export const AIR_STATES = Object.freeze({
    PARKED: "parked",
    FLYING: "flying",
    LOITERING: "loitering",
    HOVERING: "hovering",
    INTERCEPTING: "intercepting",
    ESCORTING: "escorting",
    RETURNING_TO_PAD: "returning-to-pad",
    REARMING: "rearming",
    OFF_MAP_PASS: "off-map-pass",
    COMPLETE: "complete"
});

/** Aircraft that a sandstorm has nothing to ask of: they stand, land or are leaving the map. */
const IS_DOWN_OR_LANDING = new Set([
    AIR_STATES.PARKED, AIR_STATES.REARMING, AIR_STATES.RETURNING_TO_PAD, AIR_STATES.OFF_MAP_PASS, AIR_STATES.COMPLETE
]);

export const FLIGHT_MODES = Object.freeze({
    RUNWAY: "runway",
    LOITER: "loiter",
    HOVER: "hover",
    SUPPORT_PASS: "support-pass"
});

/** Backward-compatible fallback catalog (U13). Prefer `units.json` entries via `resolveAircraftSpec`. */
export const AIRCRAFT_SPECS = Object.freeze({
    air: Object.freeze({
        id: "air",
        name: "Attack Aircraft",
        faction: "factionA",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 190,
        turnRateDegPerSec: 120,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 120,
        minRunwayLength: 4,
        loiterRadius: 0,
        cargoCapacity: 0,
        payloadType: "rocket",
        canInterceptAir: true,
        interceptRange: 260,
        airWeaponDamage: 35,
        airWeaponCooldown: 0.9,
        carrierCapable: true
    }),
    orca: Object.freeze({
        id: "orca",
        name: "Orca VTOL Gunship",
        faction: "factionA",
        kind: "vtol",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 190,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 112,
        minRunwayLength: 0,
        cargoCapacity: 0,
        payloadType: "missile"
    }),
    apache: Object.freeze({
        id: "apache",
        name: "Apache Attack Helicopter",
        faction: "factionB",
        kind: "vtol",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 180,
        maxAmmo: 8,
        rearmRatePerSec: 2.5,
        altitude: 104,
        minRunwayLength: 0,
        cargoCapacity: 0,
        payloadType: "autocannon"
    }),
    chinook: Object.freeze({
        id: "chinook",
        name: "Chinook Transport Helicopter",
        faction: "factionA",
        kind: "transport",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 140,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 108,
        minRunwayLength: 0,
        cargoCapacity: 5,
        payloadType: "transport"
    }),
    "scrap-gyro": Object.freeze({
        id: "scrap-gyro",
        name: "Scrap Gyro",
        faction: "factionC",
        kind: "vtol",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 165,
        maxAmmo: 4,
        rearmRatePerSec: 2,
        altitude: 96,
        minRunwayLength: 0,
        cargoCapacity: 0,
        payloadType: "flak-scrap"
    }),
    bomber: Object.freeze({
        id: "bomber",
        name: "Heavy Bomber",
        faction: "factionA",
        kind: "vtol",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 150,
        turnRateDegPerSec: 55,
        maxAmmo: 3,
        rearmRatePerSec: 1.5,
        altitude: 136,
        minRunwayLength: 6,
        cargoCapacity: 0,
        payloadType: "bomb",
        carrierCapable: false
    }),
    "a10-napalm": Object.freeze({
        id: "a10-napalm",
        name: "A-10 Napalm Strike",
        faction: "factionA",
        kind: "support-pass",
        flightMode: FLIGHT_MODES.SUPPORT_PASS,
        speed: 280,
        maxAmmo: 1,
        rearmRatePerSec: 0,
        altitude: 144,
        minRunwayLength: 0,
        cargoCapacity: 0,
        payloadType: "napalm"
    }),
    "c17-cargo": Object.freeze({
        id: "c17-cargo",
        name: "C-17 Cargo Plane",
        faction: "factionB",
        kind: "support-pass",
        flightMode: FLIGHT_MODES.SUPPORT_PASS,
        speed: 240,
        maxAmmo: 1,
        rearmRatePerSec: 0,
        altitude: 156,
        minRunwayLength: 0,
        cargoCapacity: 8,
        payloadType: "cargo-drop"
    }),
    // 1950s air-wing presets (U22, NV11)
    "spotter-plane": Object.freeze({
        id: "spotter-plane",
        name: "Spotter Plane",
        faction: "factionA",
        kind: "loiter",
        flightMode: FLIGHT_MODES.LOITER,
        speed: 145,
        turnRateDegPerSec: 95,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 124,
        minRunwayLength: 3,
        loiterRadius: 72,
        cargoCapacity: 0,
        payloadType: "spotter",
        carrierCapable: true
    }),
    "armed-trainer": Object.freeze({
        id: "armed-trainer",
        name: "Armed Trainer",
        faction: "factionB",
        kind: "loiter",
        flightMode: FLIGHT_MODES.LOITER,
        speed: 155,
        turnRateDegPerSec: 110,
        maxAmmo: 4,
        rearmRatePerSec: 2,
        altitude: 116,
        minRunwayLength: 2,
        loiterRadius: 68,
        cargoCapacity: 0,
        payloadType: "rocket",
        canInterceptAir: true,
        interceptRange: 190,
        airWeaponDamage: 18,
        airWeaponCooldown: 1.0,
        carrierCapable: true
    }),
    "ground-attack-plane": Object.freeze({
        id: "ground-attack-plane",
        name: "Ground Attack Plane",
        faction: "factionA",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 165,
        turnRateDegPerSec: 90,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 110,
        minRunwayLength: 4,
        payloadType: "napalm",
        carrierCapable: true
    }),
    "jet-fighter": Object.freeze({
        id: "jet-fighter",
        name: "Straight-Wing Jet Fighter",
        faction: "factionA",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 220,
        turnRateDegPerSec: 135,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 132,
        minRunwayLength: 4,
        payloadType: "cannon",
        canInterceptAir: true,
        interceptRange: 280,
        airWeaponDamage: 35,
        airWeaponCooldown: 0.85,
        carrierCapable: true
    }),
    "swept-wing-jet": Object.freeze({
        id: "swept-wing-jet",
        name: "Swept-Wing Jet",
        faction: "factionB",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 245,
        turnRateDegPerSec: 140,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 138,
        minRunwayLength: 4,
        payloadType: "cannon",
        canInterceptAir: true,
        interceptRange: 300,
        airWeaponDamage: 42,
        airWeaponCooldown: 0.8,
        carrierCapable: false
    }),
    "heavy-bomber": Object.freeze({
        id: "heavy-bomber",
        name: "Four-Engine Bomber",
        faction: "factionA",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 140,
        turnRateDegPerSec: 50,
        maxAmmo: 4,
        rearmRatePerSec: 1.5,
        altitude: 152,
        minRunwayLength: 6,
        payloadType: "bomb",
        carrierCapable: false
    }),
    "four-engine-bomber": Object.freeze({
        id: "four-engine-bomber",
        name: "Four-Engine Bomber",
        faction: "factionA",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 140,
        turnRateDegPerSec: 50,
        maxAmmo: 4,
        rearmRatePerSec: 1.5,
        altitude: 152,
        minRunwayLength: 6,
        payloadType: "bomb",
        carrierCapable: false
    }),
    "turboprop-strike": Object.freeze({
        id: "turboprop-strike",
        name: "Turboprop Strike Plane",
        faction: "factionC",
        kind: "runway",
        flightMode: FLIGHT_MODES.RUNWAY,
        speed: 175,
        turnRateDegPerSec: 100,
        maxAmmo: 6,
        rearmRatePerSec: 2,
        altitude: 120,
        minRunwayLength: 3,
        payloadType: "rocket",
        canInterceptAir: true,
        interceptRange: 240,
        airWeaponDamage: 28,
        airWeaponCooldown: 0.95,
        carrierCapable: true
    }),
    "transport-helicopter": Object.freeze({
        id: "transport-helicopter",
        name: "Tandem-Rotor Helicopter",
        faction: "factionA",
        kind: "hover",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 135,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 102,
        minRunwayLength: 0,
        cargoCapacity: 6,
        payloadType: "transport",
        carrierCapable: true
    }),
    "tandem-helicopter": Object.freeze({
        id: "tandem-helicopter",
        name: "Tandem-Rotor Helicopter",
        faction: "factionA",
        kind: "hover",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 135,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 102,
        minRunwayLength: 0,
        cargoCapacity: 6,
        payloadType: "transport",
        carrierCapable: true
    }),
    "mountain-helicopter": Object.freeze({
        id: "mountain-helicopter",
        name: "Light Mountain Helicopter",
        faction: "factionC",
        kind: "hover",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 145,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 106,
        minRunwayLength: 0,
        cargoCapacity: 4,
        payloadType: "transport",
        carrierCapable: true
    }),
    "four-rotor-lifter": Object.freeze({
        id: "four-rotor-lifter",
        name: "Four-Rotor Lifter",
        faction: "factionC",
        kind: "hover",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 120,
        maxAmmo: 0,
        rearmRatePerSec: 0,
        altitude: 108,
        minRunwayLength: 0,
        cargoCapacity: 8,
        payloadType: "lift",
        carrierCapable: false
    }),
    "helium-airship": Object.freeze({
        id: "helium-airship",
        name: "Rigid Helium Airship Bomber",
        faction: "factionC",
        kind: "hover",
        flightMode: FLIGHT_MODES.HOVER,
        speed: 95,
        maxAmmo: 5,
        rearmRatePerSec: 1.5,
        altitude: 168,
        minRunwayLength: 0,
        payloadType: "bomb",
        carrierCapable: false
    })
});

/** Default 1950s air specs keyed by unit id, used when units.json provides partial overrides. */
const DEFAULT_SPEC = Object.freeze({
    id: "air",
    name: "Aircraft",
    faction: "factionA",
    kind: "runway",
    flightMode: FLIGHT_MODES.RUNWAY,
    speed: 180,
    turnRateDegPerSec: 110,
    maxAmmo: 4,
    rearmRatePerSec: 2,
    altitude: 120,
    minRunwayLength: 0,
    loiterRadius: 72,
    cargoCapacity: 0,
    payloadType: "rocket",
    canInterceptAir: false,
    interceptRange: 0,
    airWeaponDamage: 0,
    airWeaponCooldown: 1,
    carrierCapable: false
});

/**
 * Resolve an aircraft specification from `units.json` (with `factionOverrides`
 * and `aircraft` sub-object) falling back to `AIRCRAFT_SPECS` for legacy ids.
 */
export function resolveAircraftSpec(aircraftId, faction = null, unitDefs = null) {
    const legacy = AIRCRAFT_SPECS[aircraftId] || null;
    const def = unitDefs?.[aircraftId] || null;
    if (!def) {
        return { ...DEFAULT_SPEC, ...(legacy || { id: aircraftId }) };
    }
    const fov = faction ? def.factionOverrides?.[faction] : null;
    const ac = def.aircraft || {};
    const fovAc = fov?.aircraft || {};
    const flightMode = fovAc.flightMode ?? fov?.flightMode ?? ac.flightMode ?? def.flightMode ?? legacy?.flightMode ?? FLIGHT_MODES.RUNWAY;
    const rawSpeed = fov?.speed ?? def.speed;
    // units.json stores speed in tiles-ish scale (~40-55); map cleanly if not already overridden
    const speed = rawSpeed !== undefined ? Math.max(1, Number(rawSpeed) * (rawSpeed <= 80 ? 4 : 1)) : (legacy?.speed ?? DEFAULT_SPEC.speed);
    return {
        ...DEFAULT_SPEC,
        ...(legacy || {}),
        id: aircraftId,
        name: fov?.name ?? def.name ?? legacy?.name ?? aircraftId,
        faction: faction ?? def.factions?.[0] ?? legacy?.faction ?? "factionA",
        kind: fovAc.kind ?? ac.kind ?? legacy?.kind ?? (flightMode === FLIGHT_MODES.SUPPORT_PASS ? "support-pass" : flightMode),
        flightMode,
        speed,
        turnRateDegPerSec: fovAc.turnRateDegPerSec ?? ac.turnRateDegPerSec ?? fov?.turnRate ?? def.turnRate ?? legacy?.turnRateDegPerSec ?? DEFAULT_SPEC.turnRateDegPerSec,
        altitude: fovAc.altitude ?? ac.altitude ?? legacy?.altitude ?? DEFAULT_SPEC.altitude,
        maxAmmo: fovAc.maxAmmo ?? ac.maxAmmo ?? legacy?.maxAmmo ?? DEFAULT_SPEC.maxAmmo,
        rearmRatePerSec: fovAc.rearmRatePerSec ?? ac.rearmRatePerSec ?? legacy?.rearmRatePerSec ?? DEFAULT_SPEC.rearmRatePerSec,
        minRunwayLength: fovAc.minRunwayLength ?? ac.minRunwayLength ?? legacy?.minRunwayLength ?? DEFAULT_SPEC.minRunwayLength,
        loiterRadius: fovAc.loiterRadius ?? ac.loiterRadius ?? legacy?.loiterRadius ?? DEFAULT_SPEC.loiterRadius,
        cargoCapacity: fovAc.cargoCapacity ?? ac.cargoCapacity ?? def.transport?.capacity ?? legacy?.cargoCapacity ?? 0,
        payloadType: fovAc.payloadType ?? ac.payloadType ?? legacy?.payloadType ?? "rocket",
        canInterceptAir: Boolean(fovAc.canInterceptAir ?? ac.canInterceptAir ?? legacy?.canInterceptAir ?? false),
        interceptRange: fovAc.interceptRange ?? ac.interceptRange ?? legacy?.interceptRange ?? 0,
        airWeaponDamage: fovAc.airWeaponDamage ?? ac.airWeaponDamage ?? legacy?.airWeaponDamage ?? 0,
        airWeaponCooldown: fovAc.airWeaponCooldown ?? ac.airWeaponCooldown ?? legacy?.airWeaponCooldown ?? 1,
        carrierCapable: Boolean(fovAc.carrierCapable ?? ac.carrierCapable ?? legacy?.carrierCapable ?? false),
        fuel: flightMode === FLIGHT_MODES.SUPPORT_PASS || !(fov?.fuel ?? def.fuel) ? null : { ...(fov?.fuel ?? def.fuel), flightMode }
    };
}

/**
 * Single authoritative lookup for an airfield's runway length in tiles (U22).
 * With `buildingDefs` an airfield built from parts has the longest whole stretch
 * of its runway (U37); a deck or pad has the length that it was given.
 */
export function getRunwayLength(airfieldEntity, world = null, buildingDefs = null) {
    if (!airfieldEntity) return 0;
    if (buildingDefs && buildingMatchesParentRole(airfieldEntity, ["airfield"], buildingDefs)) {
        return getEffectiveRunwayLength(world, airfieldEntity, buildingDefs, world?.tileMap?.tileSize).lengthTiles;
    }
    const pad = airfieldEntity.getComponent?.(HelipadComponent) || airfieldEntity.getComponent?.("HelipadComponent");
    if (pad && typeof pad.runwayLength === "number" && Number.isFinite(pad.runwayLength)) {
        return Math.max(0, pad.runwayLength);
    }
    const b = airfieldEntity.getComponent?.("BuildingComponent");
    if (b) {
        if (typeof b.runwayLength === "number" && Number.isFinite(b.runwayLength)) {
            return Math.max(0, b.runwayLength);
        }
        const w = Number(b.width || b.footprintW || 0);
        const h = Number(b.height || b.footprintH || 0);
        if (w > 0 || h > 0) return Math.max(w, h);
    }
    return 0;
}

export class HelipadComponent extends Component {
    constructor({ faction = "factionA", capacity = 1, rearmRatePerSec = 2, runwayLength = 0 } = {}) {
        super();
        this.faction = faction;
        this.capacity = Math.max(1, Math.trunc(Number(capacity) || 1));
        this.rearmRatePerSec = Math.max(0.1, Number(rearmRatePerSec) || 2);
        this.runwayLength = Math.max(0, Number(runwayLength) || 0);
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
    constructor(aircraftId = "orca", overrides = {}, unitDefs = null) {
        super();
        const spec = resolveAircraftSpec(aircraftId, overrides.faction ?? null, unitDefs);
        this.aircraftId = spec.id;
        this.faction = overrides.faction ?? spec.faction;
        this.kind = overrides.kind ?? spec.kind;
        this.flightMode = overrides.flightMode ?? spec.flightMode ?? FLIGHT_MODES.RUNWAY;
        this.layer = LAYERS.AIR;
        this.ignoresTerrain = true;
        this.speed = Math.max(1, Number(overrides.speed ?? spec.speed));
        this.turnRateDegPerSec = Math.max(1, Number(overrides.turnRateDegPerSec ?? spec.turnRateDegPerSec ?? 120));
        this.altitude = Math.max(1, Number(overrides.altitude ?? spec.altitude));
        this.maxAmmo = Math.max(0, Math.trunc(Number(overrides.maxAmmo ?? spec.maxAmmo)));
        this.ammo = overrides.ammo === undefined ? this.maxAmmo : Math.min(this.maxAmmo, Math.max(0, overrides.ammo));
        this.rearmRatePerSec = Math.max(0, Number(overrides.rearmRatePerSec ?? spec.rearmRatePerSec));
        this.minRunwayLength = Math.max(0, Number(overrides.minRunwayLength ?? spec.minRunwayLength ?? 0));
        this.loiterRadius = Math.max(0, Number(overrides.loiterRadius ?? spec.loiterRadius ?? 72));
        this.cargoCapacity = spec.cargoCapacity;
        this.payloadType = spec.payloadType;

        this.canInterceptAir = Boolean(overrides.canInterceptAir ?? spec.canInterceptAir ?? false);
        this.interceptRange = Math.max(0, Number(overrides.interceptRange ?? spec.interceptRange ?? 0));
        this.airWeaponDamage = Math.max(0, Number(overrides.airWeaponDamage ?? spec.airWeaponDamage ?? 0));
        this.airWeaponCooldown = Math.max(0.05, Number(overrides.airWeaponCooldown ?? spec.airWeaponCooldown ?? 1));
        this.carrierCapable = Boolean(overrides.carrierCapable ?? spec.carrierCapable ?? false);

        this.state = overrides.state ?? AIR_STATES.PARKED;
        this.homePadId = overrides.homePadId ?? null;
        this.homeCarrierId = overrides.homeCarrierId ?? null;
        this.fuel = overrides.fuel !== undefined ? Number(overrides.fuel) : null;
        this.maxFuel = overrides.maxFuel !== undefined ? Number(overrides.maxFuel) : null;
        this.targetX = overrides.targetX ?? null;
        this.targetY = overrides.targetY ?? null;
        this.exitX = overrides.exitX ?? null;
        this.exitY = overrides.exitY ?? null;
        this.loiterCenterX = overrides.loiterCenterX ?? null;
        this.loiterCenterY = overrides.loiterCenterY ?? null;
        this.loiterAngle = Number(overrides.loiterAngle ?? 0);
        this.heading = Number(overrides.heading ?? 0);
        this.interceptTargetId = overrides.interceptTargetId ?? null;
        this.escortTargetId = overrides.escortTargetId ?? null;
        this.airWeaponTimer = Number(overrides.airWeaponTimer ?? 0);
        this.passHealth = overrides.passHealth !== undefined ? Number(overrides.passHealth) : null;
        this.payloadDropped = Boolean(overrides.payloadDropped ?? false);
        this.payload = overrides.payload ?? null;
        this.passengers = Array.isArray(overrides.passengers) ? [...overrides.passengers] : [];
        this.ammoProgress = Number(overrides.ammoProgress ?? 0);
    }

    shiftPosition(shift) {
        for (const [x, y] of [["targetX", "targetY"], ["exitX", "exitY"], ["loiterCenterX", "loiterCenterY"]]) {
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

function normalizeAngle(rad) {
    let a = rad;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

const ESCORT_AHEAD_PX = 144;

function moveToward(transform, targetX, targetY, step, ac = null) {
    const dx = targetX - transform.x;
    const dy = targetY - transform.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= step || dist === 0) {
        transform.x = targetX;
        transform.y = targetY;
        return true;
    }
    const desired = Math.atan2(dy, dx);
    if (ac && ac.flightMode === FLIGHT_MODES.RUNWAY && ac.turnRateDegPerSec > 0 && ac.heading !== undefined) {
        // Soft banking turn toward target while preserving exact arrival guarantees
        const diff = normalizeAngle(desired - ac.heading);
        const maxTurn = (ac.turnRateDegPerSec * Math.PI) / 180 * Math.max(0.016, step / Math.max(1, ac.speed));
        if (Math.abs(diff) <= maxTurn || dist < step * 2.5) {
            ac.heading = desired;
        } else {
            ac.heading = normalizeAngle(ac.heading + Math.sign(diff) * maxTurn);
        }
    } else if (ac) {
        ac.heading = desired;
    }
    transform.x += (dx / dist) * step;
    transform.y += (dy / dist) * step;
    transform.rotation = ac?.heading ?? desired;
    return false;
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const h = entity.getComponent?.(HealthComponent);
    if (h && h.isDead) return false;
    return true;
}

const NOOP_CB = () => {};

/**
 * Deterministic air-layer simulator handling `units.json`-driven `runway`,
 * `loiter`, `hover` and `support-pass` aircraft, runway-length checks,
 * helipad/airfield rearming, and air-to-air interception/escort.
 */
export class AirUnitSystem {
    constructor(world, {
        unitDefs = null,
        buildingDefs = null,
        onPayloadDrop = NOOP_CB,
        onPassComplete = NOOP_CB,
        onAirIntercept = NOOP_CB,
        onFuelCheck = NOOP_CB,
        arrivalDist = 8
    } = {}) {
        this.world = world;
        this.priority = 3.4;
        this.enabled = true;
        this.destroyed = false;
        this.entities = new Set();
        this.requiredComponents = [];
        this.unitDefs = unitDefs;
        this.buildingDefs = buildingDefs;
        this.onPayloadDrop = onPayloadDrop;
        this.onPassComplete = onPassComplete;
        this.onAirIntercept = onAirIntercept;
        this.onFuelCheck = onFuelCheck;
        this.arrivalDist = Math.max(1, Number(arrivalDist) || 8);
    }

    matchesEntity() { return false; }
    addEntity(e) { this.entities.add(e); }
    removeEntity(e) { this.entities.delete(e); }
    shiftPosition() {}
    destroy() { this.destroyed = true; this.entities.clear(); }

    _iterEntities() {
        return this.world?.entities ? Array.from(this.world.entities).sort((a, b) => a.id - b.id) : [];
    }

    _findEntity(id) {
        if (id === null || id === undefined) return null;
        for (const e of this._iterEntities()) {
            if (e.id === id && isEntityAlive(e)) return e;
        }
        return null;
    }

    _canLandOnPad(padEntity, ac) {
        const pad = padEntity?.getComponent?.(HelipadComponent);
        if (!pad || pad.faction !== ac.faction) return false;
        if (ac.minRunwayLength > 0) {
            const len = getRunwayLength(padEntity, this.world, this.buildingDefs);
            if (len < ac.minRunwayLength) return false;
        }
        return true;
    }

    _findAvailablePad(aircraftEntity, ac) {
        const preferred = this._findEntity(ac.homePadId);
        const preferredPad = preferred?.getComponent?.(HelipadComponent);
        if (preferredPad && this._canLandOnPad(preferred, ac) && preferredPad.hasRoom(aircraftEntity.id)) {
            return preferred;
        }
        const t = aircraftEntity.getComponent(TransformComponent);
        let best = null;
        let bestDist = Infinity;
        for (const e of this._iterEntities()) {
            if (!isEntityAlive(e)) continue;
            const pad = e.getComponent(HelipadComponent);
            const pt = e.getComponent(TransformComponent);
            if (!pad || !pt || !this._canLandOnPad(e, ac) || !pad.hasRoom(aircraftEntity.id)) continue;
            const d = Math.hypot(pt.x - t.x, pt.y - t.y);
            if (d < bestDist || (d === bestDist && (!best || e.id < best.id))) {
                bestDist = d;
                best = e;
            }
        }
        return best;
    }

    /** Whether the weather keeps every aircraft on the ground (M15). */
    isGrounded() {
        return this.world?.getWeather?.().effects.grounded === true;
    }

    /** In a sandstorm whoever is in the air turns back, if there is a place to land. */
    turnBack(entity, ac) {
        if (ac.kind === "support-pass" || IS_DOWN_OR_LANDING.has(ac.state)) return;
        if (ac.homeCarrierId == null && !this._findAvailablePad(entity, ac)) return;
        ac.interceptTargetId = null;
        ac.escortTargetId = null;
        ac.state = AIR_STATES.RETURNING_TO_PAD;
    }

    /** Whether it gets to (x, y) and back (FU02). The answer, with its zone, goes to `onFuelCheck`. */
    hasFuelFor(entity, x, y) {
        const answer = this.world?.aircraftFuel?.accept(entity, x, y);
        if (!answer) return true;
        if (!answer.ok || answer.isRisky) this.onFuelCheck({ entity, ...answer });
        return answer.ok;
    }

    /** Order an aircraft to fly directly to `(x, y)` over any terrain. */
    orderMove(entity, x, y) {
        const ac = entity?.getComponent(AircraftComponent);
        if (!ac || ac.kind === "support-pass") return false;
        if (this.isGrounded() || !this.hasFuelFor(entity, x, y)) return false;
        const oldPad = this._findEntity(ac.homePadId);
        oldPad?.getComponent(HelipadComponent)?.undock(entity.id);
        ac.interceptTargetId = null;
        ac.escortTargetId = null;
        if (ac.flightMode === FLIGHT_MODES.LOITER) {
            ac.loiterCenterX = x;
            ac.loiterCenterY = y;
        }
        ac.targetX = x;
        ac.targetY = y;
        ac.state = AIR_STATES.FLYING;
        return true;
    }

    /** Order a loitering aircraft (Spotter Plane, Armed Trainer) to orbit `(x, y)`. */
    orderLoiter(entity, x, y, radius = null) {
        const ac = entity?.getComponent(AircraftComponent);
        if (!ac || ac.kind === "support-pass") return false;
        if (this.isGrounded() || !this.hasFuelFor(entity, x, y)) return false;
        const oldPad = this._findEntity(ac.homePadId);
        oldPad?.getComponent(HelipadComponent)?.undock(entity.id);
        ac.interceptTargetId = null;
        ac.escortTargetId = null;
        ac.loiterCenterX = x;
        ac.loiterCenterY = y;
        if (radius !== null && Number.isFinite(radius) && radius > 0) {
            ac.loiterRadius = radius;
        }
        ac.targetX = x + Math.cos(ac.loiterAngle) * ac.loiterRadius;
        ac.targetY = y + Math.sin(ac.loiterAngle) * ac.loiterRadius;
        ac.state = AIR_STATES.FLYING;
        return true;
    }

    /** Order a fighter to intercept and destroy an enemy airborne entity. */
    orderIntercept(fighterEntity, targetAirEntity) {
        const ac = fighterEntity?.getComponent(AircraftComponent);
        const tac = targetAirEntity?.getComponent(AircraftComponent);
        if (!ac || !tac || ac.faction === tac.faction || !ac.canInterceptAir) return false;
        if (this.isGrounded() || !this.hasFuelFor(fighterEntity, targetAirEntity.getComponent(TransformComponent).x, targetAirEntity.getComponent(TransformComponent).y)) return false;
        const oldPad = this._findEntity(ac.homePadId);
        oldPad?.getComponent(HelipadComponent)?.undock(fighterEntity.id);
        ac.escortTargetId = null;
        ac.interceptTargetId = targetAirEntity.id;
        ac.state = AIR_STATES.INTERCEPTING;
        return true;
    }

    /** Order a fighter to escort a friendly bomber, spotter or transport. */
    orderEscort(fighterEntity, friendlyAirEntity) {
        const ac = fighterEntity?.getComponent(AircraftComponent);
        const fac = friendlyAirEntity?.getComponent(AircraftComponent);
        if (!ac || !fac || ac.faction !== fac.faction || fighterEntity.id === friendlyAirEntity.id) return false;
        if (this.isGrounded() || !this.hasFuelFor(fighterEntity, friendlyAirEntity.getComponent(TransformComponent).x, friendlyAirEntity.getComponent(TransformComponent).y)) return false;
        const oldPad = this._findEntity(ac.homePadId);
        oldPad?.getComponent(HelipadComponent)?.undock(fighterEntity.id);
        ac.interceptTargetId = null;
        ac.escortTargetId = friendlyAirEntity.id;
        ac.state = AIR_STATES.ESCORTING;
        return true;
    }

    /** Consume one round of ammo; auto-routes to airfield/helipad when empty. */
    fireWeapon(entity) {
        const ac = entity?.getComponent(AircraftComponent);
        if (!ac || ac.maxAmmo <= 0 || ac.ammo <= 0) return false;
        ac.ammo--;
        if (ac.ammo === 0 && (ac.kind === "vtol" || ac.flightMode === FLIGHT_MODES.RUNWAY || ac.flightMode === FLIGHT_MODES.HOVER || ac.flightMode === FLIGHT_MODES.LOITER)) {
            ac.interceptTargetId = null;
            ac.escortTargetId = null;
            ac.state = AIR_STATES.RETURNING_TO_PAD;
        }
        return true;
    }

    /** Spawn and launch an off-map support pass (A-10 napalm, C-17 cargo, atomic bomber). */
    launchSupportPass({
        aircraftId = "a10-napalm",
        faction = "factionA",
        entryX = 0,
        entryY = 0,
        targetX = 500,
        targetY = 500,
        exitX = 1000,
        exitY = 1000,
        payload = null,
        passHealth = 100
    } = {}) {
        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent(entryX, entryY));
        const ac = new AircraftComponent(aircraftId, {
            faction,
            kind: "support-pass",
            flightMode: FLIGHT_MODES.SUPPORT_PASS,
            state: AIR_STATES.OFF_MAP_PASS,
            targetX,
            targetY,
            exitX,
            exitY,
            payload,
            passHealth
        }, this.unitDefs);
        entity.addComponent(ac);
        return entity;
    }

    _findHostileAirTarget(fighterEntity, fighterTransform, fighterAc) {
        if (!fighterAc.canInterceptAir || fighterAc.interceptRange <= 0) return null;
        let best = null;
        let bestDist = fighterAc.interceptRange;
        for (const e of this._iterEntities()) {
            if (e.id === fighterEntity.id || !isEntityAlive(e)) continue;
            const oac = e.getComponent(AircraftComponent);
            const ot = e.getComponent(TransformComponent);
            if (!oac || !ot || oac.faction === fighterAc.faction) continue;
            if (oac.state === AIR_STATES.PARKED || oac.state === AIR_STATES.REARMING || oac.state === AIR_STATES.COMPLETE) continue;
            const d = Math.hypot(ot.x - fighterTransform.x, ot.y - fighterTransform.y);
            if (d <= bestDist) {
                bestDist = d;
                best = e;
            }
        }
        return best;
    }

    _engageAirTarget(fighterEntity, fighterAc, targetEntity, targetAc) {
        if (fighterAc.airWeaponTimer > 0 || fighterAc.ammo <= 0 || fighterAc.airWeaponDamage <= 0) return;
        fighterAc.airWeaponTimer = fighterAc.airWeaponCooldown;
        this.fireWeapon(fighterEntity);
        const damage = fighterAc.airWeaponDamage;
        const targetHp = targetEntity.getComponent?.(HealthComponent);
        let destroyed = false;
        if (targetHp) {
            targetHp.takeDamage(damage);
            if (targetHp.currentHealth <= 0 || targetHp.isDead) {
                targetHp.isDead = true;
                targetHp.killedBy = fighterAc.faction;
                targetEntity.active = false;
                destroyed = true;
            }
        } else if (typeof targetAc.passHealth === "number") {
            targetAc.passHealth -= damage;
            if (targetAc.passHealth <= 0) {
                targetAc.passHealth = 0;
                this.world.fallingAircraft?.start(targetEntity, { shotBy: fighterAc.faction });
                targetAc.state = AIR_STATES.COMPLETE;
                targetEntity.active = false;
                destroyed = true;
            }
        }
        this.onAirIntercept({
            fighter: fighterEntity,
            target: targetEntity,
            damage,
            destroyed
        });
        if (destroyed) {
            fighterAc.interceptTargetId = null;
            if (fighterAc.state === AIR_STATES.INTERCEPTING && fighterAc.ammo > 0) {
                fighterAc.state = fighterAc.flightMode === FLIGHT_MODES.LOITER ? AIR_STATES.LOITERING : AIR_STATES.FLYING;
            }
        }
    }

    /** Advance all air units, loiter orbits, hover mooring, interception, and rearming. */
    update(dtSec) {
        const stepSec = Math.max(0, Number(dtSec) || 0);
        if (stepSec <= 0) return;
        const grounded = this.isGrounded();
        const wings = new Map(); // guarded aircraft id -> escorts that have their place

        for (const entity of this._iterEntities()) {
            if (!isEntityAlive(entity)) continue;
            const ac = entity.getComponent(AircraftComponent);
            const t = entity.getComponent(TransformComponent);
            if (!ac || !t) continue;
            const fuel = entity.getComponent(FuelComponent);
            if (fuel?.stranded) continue; // out of fuel in the air: FU03

            if (ac.airWeaponTimer > 0) {
                ac.airWeaponTimer = Math.max(0, ac.airWeaponTimer - stepSec);
            }
            const stepDist = ac.speed * stepSec;
            if (grounded) this.turnBack(entity, ac);

            // Automatic air-to-air intercept acquisition while airborne
            if (ac.canInterceptAir && ac.ammo > 0 && ac.state !== AIR_STATES.PARKED && ac.state !== AIR_STATES.REARMING && ac.state !== AIR_STATES.RETURNING_TO_PAD && ac.state !== AIR_STATES.INTERCEPTING) {
                const hostile = this._findHostileAirTarget(entity, t, ac);
                if (hostile && ac.state !== AIR_STATES.ESCORTING) {
                    ac.interceptTargetId = hostile.id;
                    ac.state = AIR_STATES.INTERCEPTING;
                } else if (hostile && ac.state === AIR_STATES.ESCORTING) {
                    // Escort fires defensively without abandoning its ward
                    const ht = hostile.getComponent(TransformComponent);
                    if (Math.hypot(ht.x - t.x, ht.y - t.y) <= Math.max(64, ac.interceptRange * 0.65)) {
                        this._engageAirTarget(entity, ac, hostile, hostile.getComponent(AircraftComponent));
                    }
                }
            }

            if (ac.state === AIR_STATES.INTERCEPTING) {
                const target = this._findEntity(ac.interceptTargetId);
                const tac = target?.getComponent(AircraftComponent);
                const tt = target?.getComponent(TransformComponent);
                if (!target || !tac || !tt || tac.state === AIR_STATES.COMPLETE || tac.state === AIR_STATES.PARKED) {
                    ac.interceptTargetId = null;
                    ac.state = ac.ammo > 0 ? (ac.flightMode === FLIGHT_MODES.LOITER ? AIR_STATES.LOITERING : AIR_STATES.FLYING) : AIR_STATES.RETURNING_TO_PAD;
                    continue;
                }
                moveToward(t, tt.x, tt.y, stepDist, ac);
                const dist = Math.hypot(tt.x - t.x, tt.y - t.y);
                if (dist <= Math.max(72, ac.interceptRange * 0.55)) {
                    this._engageAirTarget(entity, ac, target, tac);
                }
            } else if (ac.state === AIR_STATES.ESCORTING) {
                const ward = this._findEntity(ac.escortTargetId);
                const wt = ward?.getComponent(TransformComponent);
                if (!ward || !wt) {
                    ac.escortTargetId = null;
                    ac.state = AIR_STATES.FLYING;
                    continue;
                }
                // The first flies ahead, the others to both sides (U47)
                const isUnderWay = ward.getComponent(AircraftComponent)?.targetX != null;
                const mates = wings.get(ward.id) ?? 0;
                wings.set(ward.id, mates + 1);
                const row = Math.floor((mates + 1) / 2);
                const [along, aside] = mates === 0 ? [isUnderWay ? ESCORT_AHEAD_PX : 48, 0] : [-row * 48, (mates % 2 ? 1 : -1) * (48 + row * 48)];
                const heading = ward.getComponent(AircraftComponent)?.heading ?? wt.rotation ?? 0;
                const [ux, uy] = [Math.cos(heading), Math.sin(heading)];
                moveToward(t, wt.x + ux * along - uy * aside, wt.y + uy * along + ux * aside, stepDist, ac);
            } else if (ac.state === AIR_STATES.FLYING && ac.targetX !== null && ac.targetY !== null) {
                const arrived = moveToward(t, ac.targetX, ac.targetY, stepDist, ac);
                if (arrived) {
                    ac.targetX = null;
                    ac.targetY = null;
                    if (ac.flightMode === FLIGHT_MODES.LOITER) {
                        if (ac.loiterCenterX === null) { ac.loiterCenterX = t.x; ac.loiterCenterY = t.y; }
                        ac.state = AIR_STATES.LOITERING;
                    } else if (ac.flightMode === FLIGHT_MODES.HOVER) {
                        ac.state = AIR_STATES.HOVERING;
                    }
                }
            } else if (ac.state === AIR_STATES.LOITERING) {
                const cx = ac.loiterCenterX ?? t.x;
                const cy = ac.loiterCenterY ?? t.y;
                const r = Math.max(16, ac.loiterRadius || 72);
                const angularSpeed = ac.speed / r;
                ac.loiterAngle = normalizeAngle(ac.loiterAngle + angularSpeed * stepSec);
                t.x = cx + Math.cos(ac.loiterAngle) * r;
                t.y = cy + Math.sin(ac.loiterAngle) * r;
                ac.heading = normalizeAngle(ac.loiterAngle + Math.PI / 2);
                t.rotation = ac.heading;
            } else if (ac.state === AIR_STATES.HOVERING) {
                // Stationary hover holding altitude until ordered or recalled
            } else if (ac.state === AIR_STATES.RETURNING_TO_PAD) {
                if (ac.homeCarrierId !== null && ac.homeCarrierId !== undefined) {
                    // Managed dynamically by CarrierSystem so plane tracks moving carrier
                    continue;
                }
                const padEntity = this._findAvailablePad(entity, ac);
                if (!padEntity) {
                    // No friendly pad with sufficient runway length available yet; hold airborne.
                    continue;
                }
                ac.homePadId = padEntity.id;
                const pt = padEntity.getComponent(TransformComponent);
                const pad = padEntity.getComponent(HelipadComponent);
                const arrived = moveToward(t, pt.x, pt.y, stepDist, ac);
                if (arrived && pad.dock(entity.id)) {
                    ac.state = AIR_STATES.REARMING;
                    ac.targetX = null;
                    ac.targetY = null;
                }
            } else if (ac.state === AIR_STATES.REARMING) {
                const padEntity = this._findEntity(ac.homePadId);
                const pad = padEntity?.getComponent(HelipadComponent);
                if (!pad || !this._canLandOnPad(padEntity, ac)) {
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
                    if (!fuel || fuel.level() >= 0.999) ac.state = AIR_STATES.PARKED;
                }
            } else if (ac.state === AIR_STATES.OFF_MAP_PASS) {
                // Support passes launched by another AirUnitSystem (e.g. SupplySystem's
                // air-drop plane) are owned and advanced by that system so payloads
                // drop through its callback rather than this global no-op instance.
                if (ac.managedBySuperweapon) continue;
                if (this.onPayloadDrop === NOOP_CB && this.onPassComplete === NOOP_CB) continue;
                if (!ac.payloadDropped && ac.targetX !== null && ac.targetY !== null) {
                    const reachedTarget = moveToward(t, ac.targetX, ac.targetY, stepDist, ac);
                    if (reachedTarget) {
                        ac.payloadDropped = true;
                        ac.ammo = 0;
                        const map = this.world?.tileMap;
                        if (map?.ground) {
                            const ts = map.tileSize || 48;
                            if (ac.payloadType === "napalm" || ac.payload?.strike === "napalm") {
                                const cos = Math.cos(ac.heading || 0);
                                const sin = Math.sin(ac.heading || 0);
                                const stepPx = 1.1 * ts;
                                for (let k = -2; k <= 2; k++) {
                                    applyFireGroundMark(map, t.x + cos * stepPx * k, t.y + sin * stepPx * k, {
                                        radiusTiles: 1.9,
                                        intensity: 200,
                                        tileSize: ts,
                                        world: this.world
                                    });
                                }
                            } else if (ac.payloadType === "atomic" || ac.payload?.superweapon) {
                                applyExplosionGroundMark(map, t.x, t.y, {
                                    isSuperweapon: true,
                                    radiusTiles: ac.payload?.radiusTiles ?? 6.5,
                                    tileSize: ts,
                                    world: this.world
                                });
                            }
                        }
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
                    const exited = moveToward(t, ac.exitX, ac.exitY, stepDist, ac);
                    if (exited) {
                        ac.state = AIR_STATES.COMPLETE;
                        this.onPassComplete({ entity, aircraft: ac });
                    }
                }
            }
        }
    }
}
