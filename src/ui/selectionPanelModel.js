/**
 * Pure model for the unit selection card and its 8-slot order grid (UI03 / DS29).
 *
 * Zero DOM or PixiJS imports so mixed selections, unit metadata extraction,
 * and every order slot rule are unit-tested directly in Node.
 */

import { BuildingComponent, CommandComponent, HealthComponent, MovementComponent, UnitComponent } from "../ecs/Component.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { describeTownPanel } from "../game/neutralTowns.js";
import { isHunter } from "../ecs/economy/HerdSystem.js";
import { canTakeDeployOrder } from "../ecs/economy/MatchEconomy.js";
import { ATTACK_KITS, FRONT_ROAD_VEHICLE_IDS, discountedKitCost } from "../ecs/economy/VehicleConversionSystem.js";
import { getSoldierAmmoModes } from "../ecs/combat/soldierTactics.js";
import { drivesItself } from "../ecs/orders/groupOrders.js";
import { canTakeTask } from "../ecs/orders/GroupTaskSystem.js";
import { canScout } from "../ecs/orders/ScoutSystem.js";
import { sicknessOf } from "../ecs/selectionMath.js";
import { formatUnitPanicStatus } from "../ecs/emotion/panic.js";
import { canLand, isLandedInField } from "../ecs/air/fieldLanding.js";
import { FuelComponent, REFUEL_COMMAND, isLowOnFuel } from "../ecs/supply/fuel.js";

/** Fixed order layout on the unit card (DS29 / UI03 / UI79). */
export const UNIT_ORDER_SLOTS = Object.freeze([
    Object.freeze({ id: "aiCommand", elementId: "order-ai-command-btn", label: "AI command", isWide: true, iconId: "radio", action: "aiCommand", title: "AI command: say what the group should do, or pick one of 24 commands that it carries out by itself" }),
    Object.freeze({ id: "attackMove", elementId: "order-attack-move-btn", label: "Attack", iconId: "attack", action: "attackMove", title: "Attack-move to a point" }),
    Object.freeze({ id: "stop", elementId: "order-stop-btn", label: "Stop", iconId: "stop", action: "stop", title: "Stop current orders" }),
    Object.freeze({ id: "guard", elementId: "order-guard-btn", label: "Guard", iconId: "guard", action: "guard", title: "Guard a spot or unit" }),
    Object.freeze({ id: "patrol", elementId: "order-patrol-btn", label: "Patrol", iconId: "move", action: "patrol", title: "Patrol back and forth to a point" }),
    Object.freeze({ id: "hold", elementId: "order-hold-btn", label: "Hold", iconId: "stop", action: "hold", title: "Hold position" }),
    Object.freeze({ id: "unpack", elementId: "unpack-btn", label: "Unpack", iconId: "deploy", action: "unpack", title: "Unpack builder or mobile mine, or pack HQ" }),
    Object.freeze({ id: "refuel", elementId: "refuel-btn", label: "Refuel", iconId: "res-diesel", action: "refuel", title: "Send selected vehicles to the nearest fuel" }),
    Object.freeze({ id: "hunt", elementId: "hunt-btn", label: "Hunt", iconId: "attack", action: "hunt", title: "Send selected armed units to the nearest wild herd" }),
    Object.freeze({ id: "airDrop", elementId: "air-drop-btn", label: "Air drop", iconId: "move", action: "airDrop", title: "A plane drops fuel where you click" }),
    Object.freeze({ id: "convoy", elementId: "order-convoy-btn", label: "Convoy", iconId: "convoy", action: "convoy", title: "Drive in a column to where you click. Shift-clicks add places, and one at the start makes a loop" }),
    Object.freeze({ id: "scout", elementId: "order-scout-btn", label: "Scout", iconId: "scout", action: "scout", title: "Look at all the ground round a click or in an area that you drag, in pairs" }),
    Object.freeze({ id: "land", elementId: "order-land-btn", label: "Land", iconId: "move", action: "land", title: "Land on the clear ground nearest to where you click, and stay there" }),
    Object.freeze({ id: "formation", elementId: "order-formation-btn", label: "Line", iconId: "move", action: "formation", title: "Drag a line on the ground where these units should stand" })
]);

function sideOfEntity(entity) {
    const owner = entity?.getComponent?.(UnitComponent) ?? entity?.getComponent?.(BuildingComponent);
    return owner ? (owner.playerId ?? owner.faction) : null;
}

/**
 * Determine which own units are selected. Per UI03, when both units and
 * buildings are selected together, the card shows the units.
 */
export function selectCardMode(selectedEntities, playerId) {
    const units = [];
    for (const entity of selectedEntities || []) {
        if (!entity || entity.destroyed || entity.active === false) continue;
        if (!entity.hasComponent?.(UnitComponent)) continue;
        if (playerId && sideOfEntity(entity) !== playerId) continue;
        units.push(entity);
    }
    if (units.length > 0) return { kind: "units", units };
    return { kind: "none", units: [] };
}

/**
 * Extract display metadata for one selected unit: name, health, fuel, rank,
 * and morale/feeling text.
 */
export function describeSelectedUnit(entity, { unitDefs = null, simTimeMs = 0 } = {}) {
    const unit = entity?.getComponent?.(UnitComponent);
    const unitType = unit?.unitType || "unit";
    const def = unitDefs?.get ? unitDefs.get(unitType) : null;
    const name = def?.name || unitType;

    const health = entity?.getComponent?.(HealthComponent);
    const hpRaw = health?.getHealthPercentage ? health.getHealthPercentage() : 1;
    const hpPct = Math.max(0, Math.min(100, Math.round(hpRaw * 100)));
    const hpState = hpPct > 60 ? "ok" : hpPct > 25 ? "warn" : "low";

    const fuel = entity?.getComponent?.(FuelComponent);
    let fuelPct = null;
    if (fuel) {
        if (typeof fuel.level === "function" && Number(fuel.capacity) > 0) {
            fuelPct = Math.max(0, Math.min(100, Math.round(fuel.level() * 100)));
        } else if (Number(fuel.capacity) > 0) {
            fuelPct = Math.max(0, Math.min(100, Math.round((Number(fuel.amount ?? 0) / Number(fuel.capacity)) * 100)));
        }
    }

    // An aircraft turns back by itself: say when that is near, and when it is on its way
    let fuelNote = "";
    if (fuel?.flight && !fuel.flight.isDown && !isLandedInField(entity)) {
        if (entity.getComponent(CommandComponent)?.currentCommand === REFUEL_COMMAND) fuelNote = "Going back for fuel";
        else if (isLowOnFuel(fuel)) fuelNote = "Low fuel: turns back soon";
    }

    const rank = Math.max(0, Number(unit?.rank ?? unit?.veterancy ?? 0) | 0);
    const feeling = formatUnitPanicStatus(entity, simTimeMs) || "";
    let sickNote = "";
    if (sicknessOf(health) > 0) {
        sickNote = `Crystal sickness: ${unit?.faction === "factionA" ? "a doctor or a field hospital cures it" : "it wears off near your headquarters"}`;
    }

    return {
        id: entity?.id ?? null,
        unitType,
        name,
        hpPct,
        hpState,
        fuelPct,
        fuelNote,
        rank,
        feeling,
        sickNote
    };
}

/**
 * Evaluate the 13 fixed order slots for the current unit selection.
 * Unsupported orders return `supported: false` so their grid slot stays empty.
 */
export function evaluateUnitOrders(units = [], { supply = null, playerId = null, keyMap = null } = {}) {
    const list = Array.isArray(units) ? units : [];
    const hasAny = list.length > 0;
    const hasArmed = list.some(isHunter);
    const canUnpack = list.some(canTakeDeployOrder);
    const hasFuel = list.some((entity) => Boolean(entity?.hasComponent?.(FuelComponent)));
    const canFuel = Boolean(supply) && hasFuel;
    const airDropInfo = canFuel && playerId && typeof supply.airDropStatus === "function"
        ? supply.airDropStatus(playerId)
        : { base: null, waitMs: 0 };
    const waitSec = Math.max(0, Math.ceil((airDropInfo?.waitMs || 0) / 1000));

    return UNIT_ORDER_SLOTS.map((slot) => {
        let supported = false;
        let disabled = false;
        // The title has the key in full; the small button has no room for it
        let label = keyMap?.hint ? keyMap.hint(slot.label, slot.action).replace("Shift+", "⇧") : slot.label;
        const title = keyMap?.hint ? keyMap.hint(slot.title, slot.action) : slot.title;
        let opacity = "1";

        switch (slot.id) {
        case "attackMove":
        case "guard":
        case "hold":
        case "hunt":
            supported = hasArmed;
            break;
        case "patrol":
            supported = hasAny && list.some((e) => !e?.getComponent?.(MobileMineComponent)?.unpacked && (e?.hasComponent?.(MovementComponent) || !e?.hasComponent?.(BuildingComponent)));
            break;
        case "stop":
            supported = hasAny;
            break;
        case "convoy":
            supported = list.some(drivesItself);
            break;
        case "scout":
            supported = list.some(canScout);
            break;
        case "aiCommand":
            supported = list.some(canTakeTask);
            break;
        case "land":
            supported = list.some(canLand);
            break;
        case "formation":
            supported = list.filter((e) => e?.hasComponent?.(MovementComponent)).length > 1;
            break;
        case "unpack":
            supported = canUnpack;
            break;
        case "refuel":
            supported = canFuel;
            break;
        case "airDrop":
            supported = canFuel;
            if (supported) {
                if (waitSec > 0) {
                    label = `Air drop ${Math.floor(waitSec / 60)}:${String(waitSec % 60).padStart(2, "0")}`;
                    opacity = "0.55";
                } else if (!airDropInfo?.base) {
                    opacity = "0.55";
                }
            }
            break;
        default:
            supported = false;
        }

        return {
            ...slot,
            supported,
            disabled,
            label,
            title,
            opacity,
            airDropWaitSec: slot.id === "airDrop" ? waitSec : 0,
            airDropReady: slot.id === "airDrop" ? Boolean(airDropInfo?.base && waitSec === 0) : true
        };
    });
}

/**
 * Pure summary for selecting a neutral town building (`townId`) in the UI (GM05).
 * Returns null if the entity is not part of a neutral town.
 */
export function describeSelectedTown(entity, match, viewerSide = null) {
    const building = entity?.getComponent?.(BuildingComponent);
    if (!building?.townId || !Array.isArray(match?.neutralTowns)) return null;
    const town = match.neutralTowns.find((t) => t && t.id === building.townId);
    if (!town) return null;
    return describeTownPanel(town, { viewerSide });
}

/**
 * Pure model for Front civilian-bodied vehicle Attack Kit options (`AB31`).
 * Returns compatible Attack Kits for a homogeneous unmodified selection,
 * active refit progress, or installed kit / mortar ammo mode metadata.
 */
export function evaluateVehicleKitOptions(units = [], {
    converterAvailable = true,
    hasTech = () => true,
    scrapCredits = 0
} = {}) {
    const list = Array.isArray(units) ? units : [];
    if (list.length === 0) return null;

    const unitComps = list.map((e) => e?.getComponent?.(UnitComponent)).filter(Boolean);
    if (unitComps.length !== list.length) return null;

    const chassis = unitComps[0].unitType;
    if (unitComps.every((u) => u.unitType === chassis)) {
        const ammoModes = getSoldierAmmoModes(list[0]);
        if (ammoModes.length > 0) {
            return {
                mode: "converted",
                chassis,
                kitId: "rifle-grenade",
                kitName: "Spigot Rifle-Grenade",
                ammoModes,
                activeAmmoMode: unitComps[0].ammoMode ?? ammoModes[0],
                kits: []
            };
        }
    }
    if (!FRONT_ROAD_VEHICLE_IDS.has(chassis)) return null;
    if (!unitComps.every((u) => u.unitType === chassis)) return null;

    // Show active conversion progress if any selected vehicle is currently refitting.
    const converting = unitComps.find((u) => u.conversionJob);
    if (converting) {
        const job = converting.conversionJob;
        const kit = ATTACK_KITS[job.kitId];
        return {
            mode: "converting",
            chassis,
            kitId: job.kitId,
            kitName: kit?.name ?? job.kitId,
            remainingSec: Math.max(0, Math.ceil((Number(job.remainingMs) || 0) / 1000)),
            kits: []
        };
    }

    // If all selected vehicles already carry an Attack Kit, surface kit badge (+ mortar ammo pills).
    if (unitComps.every((u) => Boolean(u.attackKitId))) {
        const kitId = unitComps[0].attackKitId;
        const kit = ATTACK_KITS[kitId];
        const sameKit = unitComps.every((u) => u.attackKitId === kitId);
        return {
            mode: "converted",
            chassis,
            kitId: sameKit ? kitId : null,
            kitName: sameKit ? (kit?.name ?? kitId) : "Mixed Attack Kits",
            ammoModes: sameKit && Array.isArray(kit?.ammoModes) ? [...kit.ammoModes] : [],
            activeAmmoMode: sameKit ? (unitComps[0].ammoMode ?? null) : null,
            kits: []
        };
    }

    // Unmodified chassis selection: expose compatible Attack Kits.
    if (unitComps.some((u) => Boolean(u.attackKitId))) return null;
    const kits = Object.values(ATTACK_KITS)
        .filter((k) => k.chassis === chassis)
        .map((k) => {
            const techOk = !k.requiresTech || Boolean(hasTech(k.requiresTech));
            const { cost, scrapUsed } = discountedKitCost(k, scrapCredits);
            return {
                id: k.id,
                name: k.name,
                tier: k.tier,
                keepsSeats: k.keepsSeats,
                cost,
                scrapUsed,
                disabled: !converterAvailable || !techOk,
                disabledReason: !techOk
                    ? `Requires ${k.requiresTech}`
                    : (!converterAvailable ? "Move near a Desert Workshop or Salvage Mechanic" : undefined)
            };
        });

    return {
        mode: "options",
        chassis,
        converterAvailable: Boolean(converterAvailable),
        kits
    };
}
