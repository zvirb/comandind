/**
 * Ship fuel, harbour refuelling, low-fuel return/warning, empty-tank drifting,
 * and ship towing rules (NV18, Q13).
 *
 * Pure deterministic ECS module: no DOM or PixiJS imports.
 */

import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { FuelComponent, LOW_FUEL } from "./fuel.js";
import { takeBaseFuel } from "./SupplySystem.js";

export const SHIP_DRIFT_SPEED_FACTOR = 0.1;
export const SHIP_LOW_FUEL = LOW_FUEL;
export const SHIP_REFUEL_BUILDINGS = Object.freeze(["naval-yard", "pier", "towed-harbour"]);

/** True iff `entity` is an active, completed harbour that can refuel ships. */
export function isShipRefuelHarbour(entity) {
    if (!entity?.active) return false;
    const building = entity.getComponent?.(BuildingComponent);
    if (!building || building.constructing) return false;
    const health = entity.getComponent?.(HealthComponent);
    if (health?.isDead) return false;
    return SHIP_REFUEL_BUILDINGS.includes(building.buildingType);
}

/**
 * Refuel a ship at a friendly naval yard, pier, or towed harbour out of that
 * base's diesel stock. When the base stock is empty, fills for free at 0.25x
 * speed so no fleet is stranded permanently.
 */
export function refuelShipAtHarbour({
    ship,
    harbour,
    match,
    rules = null,
    deltaTime = 1,
    fillSeconds = 12
} = {}) {
    if (!ship?.active || !isShipRefuelHarbour(harbour) || deltaTime <= 0) {
        return { refueled: 0, freeEmergency: false };
    }
    const fuel = ship.getComponent?.(FuelComponent);
    const unit = ship.getComponent?.(UnitComponent);
    const building = harbour.getComponent?.(BuildingComponent);
    if (!fuel || !unit || !building) return { refueled: 0, freeEmergency: false };

    const faction = unit.playerId ?? unit.faction;
    const harbourSide = building.playerId ?? building.faction;
    if (faction !== harbourSide) return { refueled: 0, freeEmergency: false };

    const missing = fuel.capacity - fuel.amount;
    if (missing <= 0) return { refueled: 0, freeEmergency: false };

    const emergencyShare = Number.isFinite(rules?.emergencyShare) ? rules.emergencyShare : 0.25;
    const fuelResource = rules?.fuel?.[unit.faction] ?? "diesel";
    const wantTiles = Math.min(missing, (fuel.capacity * deltaTime) / Math.max(0.5, fillSeconds));
    const perTile = fuel.tank / Math.max(1, fuel.capacity);
    const wantResource = wantTiles * perTile;

    const paid = match ? takeBaseFuel(match, faction, fuelResource, Math.max(1e-6, wantResource), harbour) : false;
    if (paid) {
        fuel.amount = Math.min(fuel.capacity, fuel.amount + wantTiles);
        fuel.supplied = true;
        fuel.stranded = false;
        return { refueled: wantTiles, freeEmergency: false };
    }

    const freeTiles = wantTiles * emergencyShare;
    fuel.amount = Math.min(fuel.capacity, fuel.amount + freeTiles);
    fuel.supplied = true;
    fuel.stranded = false;
    return { refueled: freeTiles, freeEmergency: true };
}

function findNearestHarbour(ship, harbours) {
    const pos = ship.getComponent?.(TransformComponent);
    const unit = ship.getComponent?.(UnitComponent);
    if (!pos || !unit) return null;
    const side = unit.playerId ?? unit.faction;
    let best = null;
    let bestDist = Infinity;
    for (const h of harbours || []) {
        if (!isShipRefuelHarbour(h)) continue;
        const b = h.getComponent(BuildingComponent);
        if ((b.playerId ?? b.faction) !== side) continue;
        const hPos = h.getComponent(TransformComponent);
        if (!hPos) continue;
        const dist = Math.hypot(hPos.x - pos.x, hPos.y - pos.y);
        if (dist < bestDist) {
            bestDist = dist;
            best = h;
        }
    }
    return best;
}

/**
 * Evaluate a ship's fuel state each step:
 * - applies Geneva / faction efficiency multiplier to `fuel.burnScale`
 * - below 25%: idle ships return home automatically; ships on orders warn once
 * - at 0 fuel: drifts slowly at 0.1x speed and stays able to shoot (never hard-locks)
 */
export function stepNavalFuel({
    ship,
    harbours = [],
    rules = null
} = {}) {
    if (!ship?.active) return { action: "none", speedMultiplier: 1 };
    const fuel = ship.getComponent?.(FuelComponent);
    const unit = ship.getComponent?.(UnitComponent);
    const cmd = ship.getComponent?.(CommandComponent);
    if (!fuel || !unit) return { action: "none", speedMultiplier: 1 };

    const efficiency = rules?.fuelEfficiency?.[unit.faction] ?? 1;
    fuel.burnScale = 1 / Math.max(0.1, efficiency);

    if (fuel.amount <= 0) {
        fuel.amount = 0;
        fuel.stranded = false; // ships drift at 0.1x instead of standing still
        fuel.drifting = true;
        unit.canMove = true;
        return { action: "drifting", speedMultiplier: SHIP_DRIFT_SPEED_FACTOR, canShoot: true };
    }

    fuel.drifting = false;
    if (fuel.level() < SHIP_LOW_FUEL) {
        const hasOrders = Boolean(cmd?.currentCommand);
        if (hasOrders) {
            if (!fuel.warned) {
                fuel.warned = true;
                return { action: "warn_low_fuel", speedMultiplier: 1 };
            }
            return { action: "low_fuel", speedMultiplier: 1 };
        }
        const targetHarbour = findNearestHarbour(ship, harbours);
        return { action: "return_home", targetHarbour, speedMultiplier: 1 };
    }

    fuel.warned = false;
    return { action: "ok", speedMultiplier: 1 };
}

/**
 * Allow a friendly ship with fuel to tow a dry/drifting friendly ship.
 */
export function towStrandedShip({
    tug,
    ship,
    targetX = null,
    targetY = null,
    deltaTime = 1,
    towSpeedPx = 45,
    maxAttachDistPx = 144
} = {}) {
    if (!tug?.active || !ship?.active || tug === ship) {
        return { towing: false, reason: "invalid_ships" };
    }
    const tugUnit = tug.getComponent?.(UnitComponent);
    const shipUnit = ship.getComponent?.(UnitComponent);
    const tugFuel = tug.getComponent?.(FuelComponent);
    const tugPos = tug.getComponent?.(TransformComponent);
    const shipPos = ship.getComponent?.(TransformComponent);
    if (!tugUnit || !shipUnit || !tugPos || !shipPos) {
        return { towing: false, reason: "missing_components" };
    }
    if ((tugUnit.playerId ?? tugUnit.faction) !== (shipUnit.playerId ?? shipUnit.faction)) {
        return { towing: false, reason: "not_friendly" };
    }
    if (tugFuel && tugFuel.amount <= 0) {
        return { towing: false, reason: "tug_empty" };
    }
    const dist = Math.hypot(shipPos.x - tugPos.x, shipPos.y - tugPos.y);
    if (dist > maxAttachDistPx) {
        return { towing: false, reason: "too_far" };
    }

    const destX = Number.isFinite(targetX) ? targetX : tugPos.x;
    const destY = Number.isFinite(targetY) ? targetY : tugPos.y;
    const dx = destX - shipPos.x;
    const dy = destY - shipPos.y;
    const d = Math.hypot(dx, dy);
    const step = towSpeedPx * Math.max(0, deltaTime);
    if (d <= step || d === 0) {
        shipPos.x = destX;
        shipPos.y = destY;
    } else {
        shipPos.x += (dx / d) * step;
        shipPos.y += (dy / d) * step;
    }
    ship.getComponent?.(MovementComponent)?.stop();
    return { towing: true, x: shipPos.x, y: shipPos.y };
}
