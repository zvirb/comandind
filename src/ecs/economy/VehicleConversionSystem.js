/**
 * Front regular cars, vans and pickups: road travel, civilian cover,
 * town commandeering, embarked window/bed fire and workshop/field Attack Kit
 * conversions (AB31).
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { System } from "../System.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { TransportComponent, boardPassenger } from "../transport/UnitTransportSystem.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { addFactionResource, getFactionResources } from "../../game/matchState.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { STANCES, normalizeStance } from "../combat/stances.js";
import { damageAgainst } from "../combat/damage.js";

export const DEFAULT_CONVERSION_RULES = Object.freeze({
    workshopSeconds: 8,
    mechanicSeconds: 12,
    workshopRadiusTiles: 2.5,
    mechanicRadiusTiles: 1.5,
    scrapDiscountShare: 0.5,
    roadSpeedBonus: 0.35,
    commandeerTrustPenalty: 10,
    bailoutDistanceTiles: 2.0,
    raidLeaderAuraRadiusTiles: 6.0,
    raidLeaderSpeedMultiplier: 1.15,
    raidLeaderReloadMultiplier: 0.85
});

export const ATTACK_KITS = Object.freeze({
    "twin-gun-raider-car": Object.freeze({
        id: "twin-gun-raider-car",
        chassis: "road-car",
        name: "Twin-Gun Raider Car",
        tier: 1,
        weapon: "kit-twin-gun",
        keepsSeats: 2,
        costs: Object.freeze({ steel: 6, "dirty-energy": 1 })
    }),
    "recoilless-ambush-car": Object.freeze({
        id: "recoilless-ambush-car",
        chassis: "road-car",
        name: "Recoilless Ambush Car",
        tier: 2,
        weapon: "kit-recoilless-57",
        keepsSeats: 0,
        costs: Object.freeze({ steel: 10, copper: 4, diesel: 2 })
    }),
    "clockwork-charge-car": Object.freeze({
        id: "clockwork-charge-car",
        chassis: "road-car",
        name: "Clockwork Charge Car",
        tier: 2,
        weapon: "kit-clockwork-charge",
        keepsSeats: 0,
        requiresTech: "saboteur",
        isClockworkCharge: true,
        costs: Object.freeze({ steel: 8, copper: 4, diesel: 4 })
    }),
    "shutter-gun-ambush-van": Object.freeze({
        id: "shutter-gun-ambush-van",
        chassis: "panel-van",
        name: "Shutter-Gun Ambush Van",
        tier: 1,
        weapon: "kit-shutter-hmg",
        keepsSeats: 2,
        shutterDisguise: true,
        costs: Object.freeze({ steel: 8, "dirty-energy": 1 })
    }),
    "mine-drum-trap-van": Object.freeze({
        id: "mine-drum-trap-van",
        chassis: "panel-van",
        name: "Mine & Drum-Trap Van",
        tier: 2,
        weapon: null,
        keepsSeats: 0,
        isMineLayer: true,
        trapCapacity: 6,
        costs: Object.freeze({ steel: 10, copper: 4, diesel: 2 })
    }),
    "concealed-crate-rocket-van": Object.freeze({
        id: "concealed-crate-rocket-van",
        chassis: "panel-van",
        name: "Concealed Crate-Rocket Van",
        tier: 2,
        weapon: "kit-crate-rocket",
        keepsSeats: 0,
        salvoSize: 4,
        costs: Object.freeze({ steel: 12, copper: 6, diesel: 4 })
    }),
    "heavy-mg-technical": Object.freeze({
        id: "heavy-mg-technical",
        chassis: "pickup-truck",
        name: "Heavy MG Technical",
        tier: 1,
        weapon: "kit-dshk-technical",
        keepsSeats: 2,
        costs: Object.freeze({ steel: 8, "dirty-energy": 1 })
    }),
    "recoilless-at-gun-truck": Object.freeze({
        id: "recoilless-at-gun-truck",
        chassis: "pickup-truck",
        name: "Recoilless AT Gun Truck",
        tier: 2,
        weapon: "kit-recoilless-106",
        keepsSeats: 0,
        costs: Object.freeze({ steel: 12, copper: 6, diesel: 2 })
    }),
    "shoot-and-scoot-mortar-truck": Object.freeze({
        id: "shoot-and-scoot-mortar-truck",
        chassis: "pickup-truck",
        name: "Shoot-and-Scoot Mortar Truck",
        tier: 2,
        weapon: "kit-scoot-mortar",
        keepsSeats: 0,
        ammoModes: Object.freeze(["he", "smoke", "flare"]),
        costs: Object.freeze({ steel: 12, copper: 6, diesel: 3 })
    })
});

export const WORKSHOP_BUILDING_TYPES = Object.freeze(new Set([
    "factory",
    "desert-workshop",
    "repair",
    "scrapyard",
    "breakers-yard"
]));

const CIVILIAN_BODY_TO_UNIT = Object.freeze({
    saloon: "road-car",
    taxi: "road-car",
    car: "road-car",
    "road-car": "road-car",
    van: "panel-van",
    "panel-van": "panel-van",
    delivery: "panel-van",
    pickup: "pickup-truck",
    lorry: "pickup-truck",
    truck: "pickup-truck",
    "pickup-truck": "pickup-truck"
});

export const FRONT_ROAD_VEHICLE_IDS = Object.freeze(new Set([
    "road-car",
    "panel-van",
    "pickup-truck"
]));

/** True if `entity` is an unmodified unarmed civilian-bodied Front vehicle. */
export function isUnmodifiedCivilianVehicle(entity) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit || !FRONT_ROAD_VEHICLE_IDS.has(unit.unitType)) return false;
    return !unit.attackKitId;
}

/** True if `entity` counts as a combat unit for F8 `selectArmy()`. */
export function countsAsArmyUnit(entity) {
    if (!isUnmodifiedCivilianVehicle(entity)) return true;
    const transport = entity.getComponent?.(TransportComponent);
    return Boolean(transport && transport.passengerIds.length > 0);
}

/**
 * Road/bridge speed bonus multiplier for Front civilian-bodied vehicles (`+35%` on roads/bridges).
 */
export function getRoadSpeedBonusMultiplier(entity, tileMap) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit || !FRONT_ROAD_VEHICLE_IDS.has(unit.unitType) || !tileMap) return 1;
    const pos = entity.getComponent?.(TransformComponent);
    if (!pos) return 1;
    const ts = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const tx = Math.floor(pos.x / ts);
    const ty = Math.floor(pos.y / ts);
    if (!tileMap.inBounds?.(tx, ty)) return 1;
    const terrain = tileMap.getTerrain(tx, ty);
    if (terrain === TERRAIN.ROAD || terrain === TERRAIN.BRIDGE) {
        return 1 + DEFAULT_CONVERSION_RULES.roadSpeedBonus;
    }
    return 1;
}

/**
 * Compute Attack Kit recipe after applying up to 50% `steel`/`copper` discount
 * from `EC10` wreck scrap credits.
 */
export function discountedKitCost(kit, availableScrap = 0, rules = DEFAULT_CONVERSION_RULES) {
    const cost = { ...(kit?.costs || {}) };
    let remaining = Math.max(0, Math.floor(Number(availableScrap) || 0));
    let scrapUsed = 0;
    for (const res of ["steel", "copper"]) {
        const base = Number(cost[res]) || 0;
        if (base <= 0 || remaining <= 0) continue;
        const maxSave = Math.floor(base * rules.scrapDiscountShare);
        const save = Math.min(maxSave, remaining);
        if (save > 0) {
            cost[res] = base - save;
            remaining -= save;
            scrapUsed += save;
        }
    }
    return { cost, scrapUsed };
}

/**
 * Resolve town commandeering profile for `soldier` (Wadi Runner commandeers instantaneously
 * from slightly farther away with half the neutral-town trust penalty).
 */
export function getCommandeerProfile(soldier, rules = DEFAULT_CONVERSION_RULES) {
    const unit = soldier?.getComponent?.(UnitComponent);
    const fast = Boolean(unit?.abilities?.fastCommandeer === true || unit?.unitType === "wadi-runner");
    if (fast) {
        return {
            durationMs: 0,
            reachTiles: 2.2,
            trustPenalty: Math.floor(rules.commandeerTrustPenalty * 0.5)
        };
    }
    return {
        durationMs: 1500,
        reachTiles: 1.2,
        trustPenalty: rules.commandeerTrustPenalty
    };
}

/**
 * Commandeer an unoccupied parked or abandoned civilian town vehicle (TW05 / AB31).
 */
export function commandeerTownVehicle({
    soldier,
    parkedVehicle,
    town = null,
    world = null,
    onSpawnVehicle = null
} = {}) {
    const unit = soldier?.getComponent?.(UnitComponent);
    const side = sideOf(soldier);
    if (!unit || !side || !parkedVehicle) return { ok: false, reason: "invalid_args" };
    if (parkedVehicle.emergency === true || parkedVehicle.kind === "ambulance" || parkedVehicle.kind === "fire-engine") {
        return { ok: false, reason: "emergency_vehicle_protected" };
    }
    if (parkedVehicle.occupied) return { ok: false, reason: "vehicle_occupied" };

    const unitType = CIVILIAN_BODY_TO_UNIT[parkedVehicle.kind ?? parkedVehicle.body];
    if (!unitType) return { ok: false, reason: "not_commandeer_able" };

    const profile = getCommandeerProfile(soldier);
    const isFree = Boolean(
        town?.abandoned === true
        || town?.protectedBy === side
        || (Number(town?.trust?.[side]) || 0) >= 50
    );
    const trustDelta = isFree ? 0 : -profile.trustPenalty;
    if (town && trustDelta !== 0) {
        town.trust ??= {};
        town.trust[side] = Math.max(-100, (Number(town.trust[side]) || 0) + trustDelta);
    }

    parkedVehicle.occupied = true;
    const x = parkedVehicle.x ?? soldier.getComponent(TransformComponent)?.x ?? 0;
    const y = parkedVehicle.y ?? soldier.getComponent(TransformComponent)?.y ?? 0;
    const spawned = onSpawnVehicle?.({ unitType, x, y, faction: unit.faction, playerId: side }) ?? null;
    if (spawned) {
        const t = spawned.getComponent?.(TransportComponent);
        if (t && world) {
            const boarded = boardPassenger(world, spawned, soldier);
            if (!boarded.ok && !t.passengerIds.includes(soldier.id)) {
                t.passengerIds.push(soldier.id);
                unit.embarkedInId = spawned.id;
                soldier.active = false;
                world.refreshEntity?.(soldier);
            }
        } else if (t && !t.passengerIds.includes(soldier.id)) {
            const tPos = spawned.getComponent?.(TransformComponent);
            const sPos = soldier.getComponent?.(TransformComponent);
            if (tPos && sPos) {
                sPos.x = tPos.x;
                sPos.y = tPos.y;
            }
            t.passengerIds.push(soldier.id);
            unit.embarkedInId = spawned.id;
            soldier.active = false;
        }
    }
    return {
        ok: true,
        unitType,
        trustDelta,
        durationMs: profile.durationMs,
        fastCommandeer: profile.durationMs === 0,
        vehicle: spawned
    };
}

/**
 * Deterministic ECS system for Front vehicle Attack Kit conversions,
 * embarked passenger window/bed fire, Clockwork Charge Car driver bailout,
 * trap laying, rocket salvo reloads, and Raid Leader aura bonuses.
 *
 * Active refit timers live on `UnitComponent.conversionJob` so `SaveLoad.js`
 * persists mid-refit progress automatically without changing the save format.
 */
export class VehicleConversionSystem extends System {
    constructor(world, {
        match = null,
        tileMap = null,
        tileSize = DEFAULT_TILE_SIZE,
        weapons = null,
        wreckSalvage = null,
        rules = null,
        hasTech = null,
        onSpawnBailout = null,
        onDropTrap = null,
        onDetonate = null
    } = {}) {
        super(world);
        this.requiredComponents = [UnitComponent, TransformComponent];
        this.priority = 3.68;
        this.match = match;
        this.tileMap = tileMap;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.weapons = weapons;
        this.wreckSalvage = wreckSalvage;
        this.rules = {
            ...DEFAULT_CONVERSION_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        this.hasTech = typeof hasTech === "function" ? hasTech : () => true;
        this.onSpawnBailout = typeof onSpawnBailout === "function" ? onSpawnBailout : null;
        this.onDropTrap = typeof onDropTrap === "function" ? onDropTrap : null;
        this.onDetonate = typeof onDetonate === "function" ? onDetonate : null;

        this.droppedTraps = []; // { x, y, kind, side }
        this._elapsedMs = 0;
        this._prevGetSpeedMultiplier = null;
        this._wrappedSpeedFn = false;

        if (world) {
            world.vehicleConversionSystem = this;
            if (!world.dayNight) {
                this._prevGetSpeedMultiplier = typeof world.getSpeedMultiplier === "function"
                    ? world.getSpeedMultiplier
                    : null;
                const prev = this._prevGetSpeedMultiplier;
                world.getSpeedMultiplier = (entity, movement, transform) => (
                    (prev ? prev(entity, movement, transform) : 1)
                    * this.getVehicleSpeedMultiplier(entity, this.tileMap ?? this.world?.tileMap)
                );
                this._wrappedSpeedFn = true;
            }
        }
    }

    get nowMs() {
        return Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : this._elapsedMs;
    }

    destroy() {
        if (this.world) {
            if (this.world.vehicleConversionSystem === this) {
                delete this.world.vehicleConversionSystem;
            }
            if (this._wrappedSpeedFn) {
                if (this._prevGetSpeedMultiplier) {
                    this.world.getSpeedMultiplier = this._prevGetSpeedMultiplier;
                } else {
                    delete this.world.getSpeedMultiplier;
                }
            }
        }
        super.destroy();
    }

    _lookupWeapon(weaponId) {
        if (!weaponId || !this.weapons) return null;
        if (this.weapons instanceof Map) return this.weapons.get(weaponId) ?? null;
        return this.weapons[weaponId] ?? null;
    }

    _dist(a, b) {
        const pa = a?.getComponent?.(TransformComponent);
        const pb = b?.getComponent?.(TransformComponent);
        if (!pa || !pb) return Infinity;
        return Math.hypot(pa.x - pb.x, pa.y - pb.y);
    }

    /** Locate a friendly workshop (preferred, 8 s) or Salvage Mechanic (12 s) in range of `vehicle`. */
    findConverterForVehicle(vehicle) {
        const side = sideOf(vehicle);
        if (!side || !this.world?.entities) return { workshop: null, mechanic: null };
        const workshopRange = this.rules.workshopRadiusTiles * this.tileSize;
        const mechanicRange = this.rules.mechanicRadiusTiles * this.tileSize;
        let workshop = null;
        let mechanic = null;
        const sorted = [...this.world.entities].sort((a, b) => a.id - b.id);
        for (const entity of sorted) {
            if (!entity?.active || entity.destroyed || entity.id === vehicle.id) continue;
            if (sideOf(entity) !== side) continue;
            const b = entity.getComponent?.(BuildingComponent);
            if (b && WORKSHOP_BUILDING_TYPES.has(b.buildingType)) {
                if (this._dist(vehicle, entity) <= workshopRange) {
                    workshop = entity;
                    break;
                }
            }
            if (!mechanic) {
                const mu = entity.getComponent?.(UnitComponent);
                if (mu?.unitType === "salvage-mechanic" && this._dist(vehicle, entity) <= mechanicRange) {
                    mechanic = entity;
                }
            }
        }
        return { workshop, mechanic };
    }

    /** Combined road/bridge speed bonus and Raid Leader aura speed multiplier. */
    getVehicleSpeedMultiplier(entity, tileMap = null) {
        const map = tileMap ?? this.tileMap ?? this.world?.tileMap;
        return getRoadSpeedBonusMultiplier(entity, map) * this.getRaidLeaderAuraMultipliers(entity).speed;
    }

    startConversion(vehicle, kitId, { workshop = null, mechanic = null } = {}) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        const kit = ATTACK_KITS[kitId];
        const side = sideOf(vehicle);
        if (!unit || !kit || !side) return { ok: false, reason: "invalid_kit" };
        if (unit.unitType !== kit.chassis) return { ok: false, reason: "wrong_chassis" };
        if (unit.attackKitId) return { ok: false, reason: "already_converted" };
        if (unit.conversionJob) return { ok: false, reason: "already_converting" };
        if (kit.requiresTech && !this.hasTech(side, kit.requiresTech)) {
            return { ok: false, reason: "missing_tech" };
        }

        let resolvedWorkshop = workshop;
        let resolvedMechanic = mechanic;
        if (!resolvedWorkshop && !resolvedMechanic) {
            const found = this.findConverterForVehicle(vehicle);
            resolvedWorkshop = found.workshop;
            resolvedMechanic = found.mechanic;
        }

        let durationSec = 0;
        if (resolvedWorkshop) {
            const b = resolvedWorkshop.getComponent?.(BuildingComponent);
            const validWorkshop = b && WORKSHOP_BUILDING_TYPES.has(b.buildingType) && sideOf(resolvedWorkshop) === side;
            if (!validWorkshop || this._dist(vehicle, resolvedWorkshop) > this.rules.workshopRadiusTiles * this.tileSize) {
                return { ok: false, reason: "workshop_out_of_range" };
            }
            durationSec = this.rules.workshopSeconds;
        } else if (resolvedMechanic) {
            const mu = resolvedMechanic.getComponent?.(UnitComponent);
            if (mu?.unitType !== "salvage-mechanic" || sideOf(resolvedMechanic) !== side
                || this._dist(vehicle, resolvedMechanic) > this.rules.mechanicRadiusTiles * this.tileSize) {
                return { ok: false, reason: "mechanic_out_of_range" };
            }
            durationSec = this.rules.mechanicSeconds;
        } else {
            return { ok: false, reason: "no_converter" };
        }

        const scrapAvail = this.wreckSalvage?.getScrapCredits?.(side) ?? 0;
        const { cost, scrapUsed } = discountedKitCost(kit, scrapAvail, this.rules);
        if (this.match) {
            const stock = getFactionResources(this.match, side);
            for (const [res, amt] of Object.entries(cost)) {
                if ((Number(stock?.[res]) || 0) < amt) return { ok: false, reason: "insufficient_resources" };
            }
            for (const [res, amt] of Object.entries(cost)) {
                addFactionResource(this.match, side, res, -amt);
            }
        }
        if (scrapUsed > 0) this.wreckSalvage?.consumeScrapCredits?.(side, scrapUsed);

        unit.conversionJob = {
            kitId,
            remainingMs: durationSec * 1000,
            durationMs: durationSec * 1000,
            mechanicId: resolvedMechanic?.id ?? null
        };
        return { ok: true, kitId, durationSec, cost, scrapUsed };
    }

    /** Apply an Attack Kit immediately to `vehicle`. */
    applyKit(vehicle, kitId) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        const kit = ATTACK_KITS[kitId];
        if (!unit || !kit) return false;
        unit.attackKitId = kitId;
        unit.attackKitName = kit.name;
        unit.conversionJob = null;

        const transport = vehicle.getComponent?.(TransportComponent);
        if (transport) {
            transport.capacity = kit.keepsSeats;
        }

        if (kit.salvoSize) {
            unit.rocketSalvoRemaining = kit.salvoSize;
            unit.rocketSalvoMax = kit.salvoSize;
        }
        if (kit.trapCapacity) {
            unit.trapsRemaining = kit.trapCapacity;
        }
        if (Array.isArray(kit.ammoModes) && kit.ammoModes.length > 0) {
            unit.ammoMode = kit.ammoModes[0];
        }

        if (kit.weapon) {
            const w = this._lookupWeapon(kit.weapon);
            const damage = w?.damage ?? 20;
            const range = (w?.range ?? 4) * this.tileSize;
            const cooldown = (w?.reload ?? 1) * 1000;
            const existing = vehicle.getComponent?.(CombatComponent);
            if (existing) {
                existing.damage = damage;
                existing.range = range;
                existing.attackCooldown = cooldown;
                existing.weapon = w ? { ...w, id: kit.weapon } : null;
            } else {
                const c = new CombatComponent(damage, range, cooldown);
                if (w) c.weapon = { ...w, id: kit.weapon };
                vehicle.addComponent(c);
            }
            this.world?.refreshEntity?.(vehicle);
        }

        if (!kit.shutterDisguise) {
            this.world?.stealthSystem?.notifyDisguiseBroken?.(vehicle);
        }
        return true;
    }

    /** Switch ammo mode (`"he" | "smoke" | "flare"`) on a Shoot-and-Scoot Mortar Truck. */
    setMortarAmmoMode(vehicle, mode) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        if (!unit || unit.attackKitId !== "shoot-and-scoot-mortar-truck") return false;
        const allowed = ATTACK_KITS["shoot-and-scoot-mortar-truck"].ammoModes;
        if (!allowed.includes(mode)) return false;
        unit.ammoMode = mode;
        return true;
    }

    /**
     * Trigger Clockwork Charge Car driver bailout (`2` tiles before target) and detonation.
     */
    triggerClockworkCharge(vehicle, targetX, targetY) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        const pos = vehicle?.getComponent?.(TransformComponent);
        if (!unit || !pos || unit.attackKitId !== "clockwork-charge-car" || !vehicle.active) return null;

        const dist = Math.hypot(targetX - pos.x, targetY - pos.y);
        if (dist > this.rules.bailoutDistanceTiles * this.tileSize + 1e-3) return null;

        const side = sideOf(vehicle);
        const driver = this.onSpawnBailout?.({
            unitType: "militia-fighter",
            x: pos.x,
            y: pos.y,
            faction: unit.faction,
            playerId: side
        }) ?? { unitType: "militia-fighter", x: pos.x, y: pos.y, faction: unit.faction, playerId: side };

        const w = this._lookupWeapon("kit-clockwork-charge");
        const blast = { x: targetX, y: targetY, weapon: w ? { ...w, id: "kit-clockwork-charge" } : { id: "kit-clockwork-charge", damage: 240 } };
        this.onDetonate?.(blast);

        const hp = vehicle.getComponent?.(HealthComponent);
        if (hp) hp.takeDamage(hp.currentHealth);
        vehicle.active = false;
        return { driver, blast };
    }

    /** Lay a mine or fuel-drum trap from a Mine & Drum-Trap Van. */
    dropTrap(vehicle, kind = "mine") {
        const unit = vehicle?.getComponent?.(UnitComponent);
        const pos = vehicle?.getComponent?.(TransformComponent);
        if (!unit || !pos || unit.attackKitId !== "mine-drum-trap-van") return null;
        if ((Number(unit.trapsRemaining) || 0) <= 0) return null;
        unit.trapsRemaining -= 1;
        const trap = { x: pos.x, y: pos.y, kind, side: sideOf(vehicle) };
        this.droppedTraps.push(trap);
        this.onDropTrap?.(trap);
        return trap;
    }

    /** Reload a Concealed Crate-Rocket Van beside a workshop or supply truck. */
    reloadRocketSalvo(vehicle, source) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        if (!unit || unit.attackKitId !== "concealed-crate-rocket-van") return false;
        if (!source || sideOf(source) !== sideOf(vehicle)) return false;
        if (this._dist(vehicle, source) > this.rules.workshopRadiusTiles * this.tileSize) return false;
        unit.rocketSalvoRemaining = unit.rocketSalvoMax ?? ATTACK_KITS["concealed-crate-rocket-van"].salvoSize;
        return true;
    }

    /** Raid Leader (`GB-V22`) speed and reload aura for converted Attack Kit vehicles. */
    getRaidLeaderAuraMultipliers(vehicle) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        if (!unit?.attackKitId) return { speed: 1, reload: 1 };
        const side = sideOf(vehicle);
        const radiusPx = this.rules.raidLeaderAuraRadiusTiles * this.tileSize;
        for (const entity of this.entities) {
            if (!entity?.active || entity.destroyed) continue;
            const other = entity.getComponent(UnitComponent);
            if (other?.unitType === "raid-leader" && sideOf(entity) === side && this._dist(vehicle, entity) <= radiusPx) {
                return {
                    speed: this.rules.raidLeaderSpeedMultiplier,
                    reload: this.rules.raidLeaderReloadMultiplier
                };
            }
        }
        return { speed: 1, reload: 1 };
    }

    /**
     * Embarked infantry fire from windows/beds of Front civilian-bodied vehicles
     * (U25) unless the vehicle is on `hold_fire` (U24). Firing breaks `U14` disguise.
     */
    stepEmbarkedPassengerFire() {
        if (!this.world?.entities) return 0;
        const now = this.nowMs;
        let shots = 0;

        let enemiesCache = null;
        const getCandidates = () => {
            if (!enemiesCache) {
                enemiesCache = [...this.world.entities]
                    .filter((e) => e?.active && !e.destroyed && e.getComponent?.(HealthComponent) && !e.getComponent(HealthComponent).isDead && e.getComponent?.(TransformComponent))
                    .sort((a, b) => a.id - b.id);
            }
            return enemiesCache;
        };

        for (const vehicle of this.entities) {
            if (!vehicle?.active || vehicle.destroyed) continue;
            const unit = vehicle.getComponent(UnitComponent);
            if (!FRONT_ROAD_VEHICLE_IDS.has(unit?.unitType)) continue;
            const transport = vehicle.getComponent(TransportComponent);
            if (!transport || transport.passengerIds.length === 0) continue;

            const cmd = vehicle.getComponent(CommandComponent);
            const stance = normalizeStance(cmd?.stance ?? unit.stance);
            if (stance === STANCES.HOLD_FIRE) continue;

            const vPos = vehicle.getComponent(TransformComponent);
            const vSide = sideOf(vehicle);
            if (!vPos || !vSide) continue;

            for (const pid of transport.passengerIds) {
                const passenger = this.world.getEntityById?.(pid);
                if (!passenger || passenger.destroyed) continue;
                const pCombat = passenger.getComponent?.(CombatComponent);
                if (!pCombat) continue;
                const cooldownMs = Number(pCombat.attackCooldown) || 1000;
                const lastShot = Number.isFinite(pCombat.lastAttackTime) ? pCombat.lastAttackTime : -Infinity;
                if (now - lastShot < cooldownMs) continue;

                const rangePx = Number(pCombat.range) > 0 ? Number(pCombat.range) : 4 * this.tileSize;
                let target = null;
                let bestDist = Infinity;
                for (const cand of getCandidates()) {
                    if (cand.id === vehicle.id || cand.id === passenger.id) continue;
                    const cSide = sideOf(cand);
                    if (!cSide || !areSidesEnemies(vSide, cSide, this.world)) continue;
                    const cPos = cand.getComponent(TransformComponent);
                    const d = Math.hypot(cPos.x - vPos.x, cPos.y - vPos.y);
                    if (d <= rangePx && d < bestDist) {
                        bestDist = d;
                        target = cand;
                    }
                }
                if (!target) continue;

                const tHealth = target.getComponent(HealthComponent);
                const armour = tHealth.armour ?? "none";
                const dmg = pCombat.weapon?.versus && armour in pCombat.weapon.versus
                    ? damageAgainst(pCombat.weapon, armour)
                    : Math.max(0, Math.round(Number(pCombat.damage) || 0));
                if (dmg > 0) tHealth.takeDamage(dmg);
                pCombat.lastAttackTime = now;
                this.world?.stealthSystem?.notifyPassengerFired?.(passenger);
                this.world?.stealthSystem?.notifyDisguiseBroken?.(vehicle);
                shots += 1;
            }
        }
        return shots;
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const dtMs = Math.round(deltaTime * 1000);
        if (dtMs <= 0) return;
        this._elapsedMs += dtMs;

        for (const vehicle of [...this.entities]) {
            if (!vehicle?.active || vehicle.destroyed) continue;
            const unit = vehicle.getComponent(UnitComponent);
            const job = unit?.conversionJob;
            if (!job) continue;
            job.remainingMs -= dtMs;
            if (job.remainingMs <= 0) {
                this.applyKit(vehicle, job.kitId);
            }
        }

        this.stepEmbarkedPassengerFire();
    }
}
