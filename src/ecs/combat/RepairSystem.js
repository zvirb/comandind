/**
 * Repairs (C08, Q46): a button on each building, engineers beside a building,
 * repair bays for vehicles, and recovery vehicles that mend in the field (U55). Numbers are in `repair` of rules.json.
 *
 * The button and the bay cost a share of the materials in the recipe, from the stock of the base
 * at that spot, and wait while something is missing. An engineer works for free,
 * but slowly.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { atBase, baseAt } from "../../game/baseStocks.js";
import { getFactionResources, spendFactionResources } from "../../game/matchState.js";
import { isCapturableBuilding, isEngineerEntity } from "../../game/winConditions.js";
import { BuildingFireComponent, DEFAULT_FIRE_RULES, extinguishEntity } from "./BuildingFireSystem.js";
import { distanceToEdge, halfSize, sideOf } from "./targeting.js";

/** What a bay can lift. Soldiers, planes and ships are mended elsewhere. */
const VEHICLES = ["tracked", "wheeled"];
export const REPAIR_STATES = Object.freeze({ WORKING: "working", WAITING: "waiting" });

/** The parts of a recipe that a repair uses again: materials, no food, fuel or energy. */
const materialsOf = (costs, paidIn) => Object.entries(costs || {}).filter(([type, amount]) => amount > 0 && paidIn.includes(type));

/** What mending the missing health costs: `{ resource: amount }`, rounded up, for the player to read. */
export function repairCost(entity, { costShare, paidIn }) {
    const { costs } = entity.getComponent(BuildingComponent) ?? entity.getComponent(UnitComponent);
    const missing = 1 - entity.getComponent(HealthComponent).getHealthPercentage();
    return Object.fromEntries(materialsOf(costs, paidIn)
        .map(([type, amount]) => [type, Math.ceil(amount * costShare * missing - 1e-9)])
        .filter(([, amount]) => amount > 0));
}

export class RepairSystem extends System {
    constructor(world, { match, rules, tileSize = 48, onCapture = null, onEvent = null }) {
        super(world);
        this.requiredComponents = [TransformComponent, HealthComponent];
        this.priority = 3.6; // after shots landed, before BuildingDamageSystem looks at the health
        Object.assign(this, { match, rules, tileSize, onCapture, onEvent });
        this.states = new Map(); // what is being mended in this step, for the picture
        this.missingByEntity = new Map(); // entity -> first missing resource when WAITING
    }

    matchesEntity(entity) {
        return super.matchesEntity(entity) && (entity.hasComponent(BuildingComponent) || entity.hasComponent(UnitComponent));
    }

    onEntityRemoved(entity) {
        this.states.delete(entity);
        this.missingByEntity.delete(entity);
    }

    /** Whether something can be mended now. A building that goes up or is being sold can't. */
    isDamaged(entity) {
        const health = entity.getComponent(HealthComponent);
        const onFire = Boolean(entity.getComponent?.(BuildingFireComponent)?.onFire);
        return entity.active && !health.isDead && (health.currentHealth < health.maxHealth || onFire) && !entity.getComponent(BuildingComponent)?.constructing;
    }

    update(deltaTime) {
        this.states.clear();
        this.missingByEntity.clear();
        const inOrder = [...this.entities].filter(({ active }) => active).sort((a, b) => a.id - b.id);
        const damaged = inOrder.filter((entity) => this.isDamaged(entity));
        const { bays, engineers, buildingSeconds } = this.rules;
        const extinguishRate = this.world?.buildingFireSystem?.rules?.extinguishPerSecond?.repair
            ?? DEFAULT_FIRE_RULES.extinguishPerSecond.repair;
        for (const entity of inOrder) {
            const building = entity.getComponent(BuildingComponent);
            if (building?.repairing) {
                const fire = entity.getComponent?.(BuildingFireComponent);
                if (fire?.onFire) {
                    // C20: repair button puts the fire out FIRST, then repairs structural health.
                    extinguishEntity(entity, extinguishRate * deltaTime, { source: "repair" });
                    this.states.set(entity, REPAIR_STATES.WORKING);
                } else if (this.isDamaged(entity)) {
                    this.mend(entity, deltaTime / buildingSeconds, true);
                } else if (!building.constructing) {
                    building.repairing = false;
                }
            }
            const unit = entity.getComponent(UnitComponent);
            const entityIsEngineer = Boolean(unit && (unit.isEngineer ?? (engineers.includes(unit.unitType) || isEngineerEntity(entity))));
            if (entityIsEngineer) {
                if (this.runEngineerCapture(entity)) continue;
            }
            if (damaged.length === 0) continue;
            if (building?.buildingType === "airfield-hangar" && !building.constructing && building.powered !== false) {
                // One plane at a time, the oldest that stands in it, and nothing for free (B21)
                const plane = damaged.find((other) => other.getComponent(UnitComponent)?.shelteredInId === entity.id && this.isDamaged(other));
                if (plane) this.mend(plane, deltaTime / this.rules.vehicleSeconds, true);
                continue;
            }
            const guest = building && !building.constructing && building.powered !== false && this.world.aircraftFuel?.toMendOn(entity, damaged);
            if (guest) {
                this.mend(guest, deltaTime / this.rules.vehicleSeconds, true);
                continue;
            }
            if (building && (building.isRepairBay ?? bays.includes(building.buildingType)) && !building.constructing && building.powered !== false) {
                this.runBay(entity, sideOf(entity) ?? building.faction, damaged, deltaTime);
            } else if (entityIsEngineer) {
                this.runEngineer(entity, damaged, deltaTime);
            } else if (unit && this.world.padWorkSystem?.mechanicOf(entity)) { // a mechanic by helicopter (U38)
                this.runFieldRepair(entity, this.world.padWorkSystem.mechanicOf(entity), damaged, deltaTime);
            } else if (unit?.abilities?.fieldVehicleRepair) {
                this.runFieldRepair(entity, unit.abilities.fieldVehicleRepair, damaged, deltaTime);
            }
        }
    }

    /**
     * Move an engineer with a `capture` command up to a capturable building
     * (empty, capturable neutral, or enemy) and take ownership on arrival
     * (U12 / GM28 Do #4 / Q47). Consumes the engineer.
     */
    runEngineerCapture(engineer) {
        if (!isEngineerEntity(engineer)) return false;
        const cmd = engineer.getComponent(CommandComponent);
        if (!cmd || cmd.currentCommand !== "capture") return false;
        const targetId = cmd.commandTarget?.targetId;
        const target = targetId ? this.world?.getEntityById?.(targetId) : null;
        if (target?.hasComponent?.(UnitComponent)) return false;
        const movement = engineer.getComponent(MovementComponent);
        if (!isCapturableBuilding(target, engineer)) {
            movement?.stop();
            cmd.finishCommand();
            return false;
        }
        const { x, y } = engineer.getComponent(TransformComponent);
        const reach = Math.max(1.2, this.rules?.engineerReach ?? 1.35) * this.tileSize;
        const bPos = this.placeOf(target);
        const dist = distanceToEdge(x, y, { ...bPos, ...halfSize(target) });
        if (dist > reach) {
            if (movement && !movement.isMoving) {
                movement.setTarget(bPos.x, bPos.y);
            }
            return true;
        }

        const engUnit = engineer.getComponent(UnitComponent);
        const bComp = target.getComponent(BuildingComponent);
        const wasEmpty = Boolean(bComp.empty);
        const prevSide = wasEmpty ? (bComp.formerSide || null) : (bComp.playerId || bComp.faction || null);
        bComp.playerId = engUnit.playerId || engUnit.faction;
        bComp.faction = engUnit.faction;
        bComp.team = engUnit.team ?? null;
        bComp.colorIndex = Number.isInteger(engUnit.colorIndex) ? engUnit.colorIndex : null;
        bComp.empty = false;
        bComp.formerSide = null;
        bComp.powered = true;
        bComp.repairing = false;
        bComp.selling = false;
        const combat = target.getComponent?.(CombatComponent);
        if (combat) {
            combat.target = null;
            combat.repositioning = false;
        }
        if (typeof this.world?.refreshEntity === "function") {
            this.world.refreshEntity(target);
        }
        movement?.stop();
        cmd.finishCommand();
        engineer.active = false;
        if (typeof this.world?.removeEntity === "function") {
            this.world.removeEntity(engineer);
        }
        const payload = {
            type: "building-captured",
            buildingId: target.id,
            buildingType: bComp.buildingType,
            side: bComp.playerId,
            faction: bComp.faction,
            previousSide: prevSide,
            wasEmpty,
            engineerId: engineer.id,
            entity: target
        };
        if (typeof this.onCapture === "function") this.onCapture(payload);
        if (typeof this.onEvent === "function") this.onEvent(payload);
        return true;
    }

    /** One vehicle at a time, the oldest first. */
    runBay(bay, faction, damaged, deltaTime) {
        const { x, y } = bay.getComponent(TransformComponent);
        const reach = this.rules.bayReach * this.tileSize;
        const vehicle = damaged.find((entity) => {
            if (sideOf(entity) !== faction || this.states.has(entity) || !this.isDamaged(entity)) return false;
            if (!VEHICLES.includes(entity.getComponent(MovementComponent)?.movementClass)) return false;
            const at = entity.getComponent(TransformComponent);
            return distanceToEdge(at.x, at.y, { x, y, ...halfSize(bay) }) <= reach;
        });
        if (vehicle) this.mend(vehicle, deltaTime / this.rules.vehicleSeconds, true);
    }

    /** A recovery vehicle that stands still mends one vehicle beside it at a time, for the same materials as a bay. */
    runFieldRepair(helper, { radiusTiles, healPerSecond, paysAt = null }, damaged, deltaTime) {
        if (helper.getComponent(MovementComponent)?.isMoving) return;
        const { x, y } = helper.getComponent(TransformComponent);
        const reach = radiusTiles * this.tileSize;
        const vehicle = damaged.find((entity) => {
            if (entity === helper || sideOf(entity) !== sideOf(helper) || this.states.has(entity) || !this.isDamaged(entity)) return false;
            if (!VEHICLES.includes(entity.getComponent(MovementComponent)?.movementClass) || entity.getComponent(MovementComponent).isMoving) return false;
            const at = entity.getComponent(TransformComponent);
            return (at.x - x) ** 2 + (at.y - y) ** 2 <= reach * reach;
        });
        if (vehicle) this.mend(vehicle, deltaTime * healPerSecond / vehicle.getComponent(HealthComponent).maxHealth, true, paysAt);
    }

    /** An engineer who stands still mends the nearest damaged building of their side. */
    runEngineer(engineer, damaged, deltaTime) {
        if (engineer.getComponent(MovementComponent)?.isMoving) return;
        const { x, y } = engineer.getComponent(TransformComponent);
        const faction = sideOf(engineer) ?? engineer.getComponent(UnitComponent).faction;
        let best = null;
        let nearest = this.rules.engineerReach * this.tileSize;
        for (const entity of damaged) {
            if (!entity.hasComponent(BuildingComponent) || sideOf(entity) !== faction || !this.isDamaged(entity)) continue;
            const distance = distanceToEdge(x, y, { ...this.placeOf(entity), ...halfSize(entity) });
            if (distance <= nearest && !(best && distance === nearest)) {
                best = entity;
                nearest = distance;
            }
        }
        if (best) this.mend(best, deltaTime / this.rules.engineerSeconds, false);
    }

    placeOf(entity) {
        const { x, y } = entity.getComponent(TransformComponent);
        return { x, y };
    }

    /** Give back a share of the full health, and pay for it in whole units as they come due, from the base nearest to it or to `paysAt`. */
    mend(entity, share, paid, paysAt = null) {
        const health = entity.getComponent(HealthComponent);
        const wasDamaged = health.currentHealth < health.maxHealth;
        const amount = Math.min(health.maxHealth - health.currentHealth, health.maxHealth * share);
        if (paid && !this.pay(entity, amount / health.maxHealth, paysAt)) {
            if (!this.states.has(entity)) this.states.set(entity, REPAIR_STATES.WAITING);
            return;
        }
        health.heal(amount);
        if (wasDamaged && amount > 0 && entity.hasComponent(UnitComponent)) {
            const em = entity.getComponent("EmotionComponent");
            if (em?.repairLoyaltyEligible || health.currentHealth >= health.maxHealth) {
                this.world?.emotionSystem?.recordRepaired?.(entity);
            }
        }
        this.states.set(entity, REPAIR_STATES.WORKING);
    }

    /** What is owed below one unit stays with the building or unit until its next repair. */
    pay(entity, part, paysAt = null) {
        const owner = entity.getComponent(BuildingComponent) ?? entity.getComponent(UnitComponent);
        const owed = { ...owner.repairOwed };
        const due = {};
        for (const [type, cost] of materialsOf(owner.costs, this.rules.paidIn)) {
            const total = (owed[type] || 0) + cost * this.rules.costShare * part;
            const whole = Math.floor(total + 1e-9);
            if (whole > 0) due[type] = whole;
            owed[type] = Math.max(0, total - whole);
        }
        if (Object.keys(due).length > 0) {
            const { x, y } = paysAt ?? this.placeOf(entity);
            const faction = sideOf(entity) ?? owner.faction;
            const base = baseAt(this.match, faction, x, y);
            const settled = atBase(this.match, faction, base,
                (stock) => spendFactionResources(stock, faction, due));
            if (!settled) {
                const goods = base?.goods ?? getFactionResources(this.match, faction) ?? {};
                const missing = Object.entries(due).find(([type, need]) => (goods[type] || 0) < need)?.[0]
                    ?? Object.keys(due)[0];
                this.missingByEntity.set(entity, missing);
                return false;
            }
        }
        this.missingByEntity.delete(entity);
        owner.repairOwed = owed;
        return true;
    }
}
