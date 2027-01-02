/**
 * ECS system ticking Saboteur satchel charges and executing Saboteur planting
 * and NALF-exclusive Salvage Mechanic vehicle theft (U17).
 *
 * Kept separate from `specialistsAndHeroes.js` so `System.js`, `PathfindingSystem.js`,
 * and `EmotionSystem.js` can import the pure helpers without circular dependencies.
 */

import { System } from "../System.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { FuelComponent } from "../supply/fuel.js";
import { TransportComponent } from "../transport/UnitTransportSystem.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { distanceToEdge, halfSize, sideOf } from "./targeting.js";
import {
    DEFAULT_U17_RULES,
    SatchelChargeComponent,
    canHijackEnemyVehicle,
    isNalfVehicleThief,
    isSabotageableBuilding,
    isSaboteurEntity
} from "./specialistsAndHeroes.js";

export class SpecialistAndHeroSystem extends System {
    constructor(world, {
        tileSize = DEFAULT_TILE_SIZE,
        rules = null,
        onVisualChange = null,
        onSatchelPlanted = null,
        onSatchelDetonated = null,
        onVehicleHijacked = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent, HealthComponent];
        this.priority = 3.57; // right before RepairSystem (3.6)
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.rules = {
            ...DEFAULT_U17_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        this.onVisualChange = typeof onVisualChange === "function" ? onVisualChange : null;
        this.onSatchelPlanted = typeof onSatchelPlanted === "function" ? onSatchelPlanted : null;
        this.onSatchelDetonated = typeof onSatchelDetonated === "function" ? onSatchelDetonated : null;
        this.onVehicleHijacked = typeof onVehicleHijacked === "function" ? onVehicleHijacked : null;
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const dtMs = Math.max(0, Math.round(deltaTime * 1000));
        if (dtMs <= 0) return;
        const simNow = Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : 0;

        const satchelEntities = [];
        const actingEntities = [];
        for (const entity of this.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            if (entity.hasComponent?.(SatchelChargeComponent)) satchelEntities.push(entity);
            const cmd = entity.getComponent?.(CommandComponent);
            if (cmd?.currentCommand && cmd.commandTarget?.targetId) {
                const u = entity.getComponent?.(UnitComponent);
                if (u && (u.unitType === "saboteur" || u.unitType === "salvage-mechanic")) {
                    actingEntities.push(entity);
                }
            }
        }
        if (satchelEntities.length > 1) satchelEntities.sort((a, b) => a.id - b.id);
        if (actingEntities.length > 1) actingEntities.sort((a, b) => a.id - b.id);

        // A. Tick active satchel charge fuses on buildings.
        for (const entity of satchelEntities) {
            const satchel = entity.getComponent?.(SatchelChargeComponent);
            if (!satchel) continue;
            const hp = entity.getComponent(HealthComponent);
            if (!hp || hp.isDead) {
                entity.removeComponent(SatchelChargeComponent);
                this.world?.refreshEntity?.(entity);
                continue;
            }
            satchel.fuseRemainingMs = Math.max(0, satchel.fuseRemainingMs - dtMs);
            if (satchel.fuseRemainingMs > 0) continue;

            const { damage, planterId, planterSide } = satchel;
            entity.removeComponent(SatchelChargeComponent);
            this.world?.refreshEntity?.(entity);
            const applied = hp.takeDamage(damage, "demolition") || 0;
            if (hp.isDead && planterSide) hp.killedBy = planterSide;
            this.world?.emotionSystem?.recordDamage?.({
                attackerId: planterId,
                attackerSide: planterSide,
                target: entity,
                damage: applied,
                maxHealth: hp.maxHealth,
                killed: hp.isDead
            });
            this.world?.veterancySystem?.recordDamage?.({
                attackerId: planterId,
                attackerSide: planterSide,
                target: entity,
                damage: applied,
                maxHealth: hp.maxHealth,
                killed: hp.isDead
            });
            this.onSatchelDetonated?.({
                entity,
                buildingId: entity.id,
                damage: applied,
                destroyed: hp.isDead,
                planterId,
                planterSide
            });
        }

        // B. Saboteur satchel planting & C. NALF Salvage Mechanic vehicle theft.
        for (const entity of actingEntities) {
            if (!entity.active || entity.destroyed) continue;
            const cmd = entity.getComponent?.(CommandComponent);
            if (!cmd || !cmd.currentCommand) continue;
            const targetId = cmd.commandTarget?.targetId;
            if (!targetId) continue;

            if (isSaboteurEntity(entity) && ["capture", "attack", "plant_satchel"].includes(cmd.currentCommand)) {
                this._stepSaboteurPlant(entity, cmd, targetId, simNow);
                continue;
            }
            if (isNalfVehicleThief(entity) && cmd.currentCommand === "capture") {
                this._stepVehicleHijack(entity, cmd, targetId);
            }
        }
    }

    _stepSaboteurPlant(saboteur, cmd, targetId, simNow) {
        const target = this.world?.getEntityById?.(targetId);
        const movement = saboteur.getComponent?.(MovementComponent);
        if (!isSabotageableBuilding(target, saboteur, this.world)) {
            if (cmd.currentCommand !== "attack") {
                movement?.stop();
                cmd.finishCommand();
            }
            return;
        }
        const sabUnit = saboteur.getComponent(UnitComponent);
        if (target.hasComponent?.(SatchelChargeComponent) || simNow < (Number(sabUnit.nextSatchelAtMs) || 0)) {
            return;
        }
        const sPos = saboteur.getComponent(TransformComponent);
        const bPos = target.getComponent(TransformComponent);
        const reach = this.rules.satchelReachTiles * this.tileSize;
        if (distanceToEdge(sPos.x, sPos.y, { x: bPos.x, y: bPos.y, ...halfSize(target) }) > reach) {
            if (movement && !movement.isMoving) movement.setTarget(bPos.x, bPos.y);
            return;
        }

        const planterSide = sideOf(saboteur);
        target.addComponent(new SatchelChargeComponent({
            fuseRemainingMs: this.rules.satchelFuseMs,
            totalFuseMs: this.rules.satchelFuseMs,
            damage: this.rules.satchelDamage,
            planterId: saboteur.id,
            planterSide
        }));
        this.world?.refreshEntity?.(target);
        sabUnit.nextSatchelAtMs = simNow + this.rules.satchelCooldownMs;
        this.world?.stealthSystem?.notifyEntityFired?.(saboteur);
        movement?.stop();
        cmd.finishCommand();
        const combat = saboteur.getComponent?.(CombatComponent);
        if (combat) combat.target = null;

        this.onSatchelPlanted?.({
            building: target,
            buildingId: target.id,
            saboteurId: saboteur.id,
            planterSide,
            fuseMs: this.rules.satchelFuseMs
        });
    }

    _stepVehicleHijack(mechanic, cmd, targetId) {
        const target = this.world?.getEntityById?.(targetId);
        // Building capture stays with RepairSystem.runEngineerCapture.
        if (target?.hasComponent?.(BuildingComponent)) return;

        const movement = mechanic.getComponent?.(MovementComponent);
        const check = canHijackEnemyVehicle(target, mechanic, {
            world: this.world,
            maxHealthFraction: this.rules.hijackMaxHealthFraction
        });
        if (!check.ok) {
            movement?.stop();
            cmd.finishCommand();
            return;
        }

        const mPos = mechanic.getComponent(TransformComponent);
        const vPos = target.getComponent(TransformComponent);
        const reach = this.rules.hijackReachTiles * this.tileSize;
        if (distanceToEdge(mPos.x, mPos.y, { x: vPos.x, y: vPos.y, ...halfSize(target) }) > reach) {
            if (movement && (!movement.isMoving || Math.hypot((movement.targetX ?? vPos.x) - vPos.x, (movement.targetY ?? vPos.y) - vPos.y) > this.tileSize * 0.5)) {
                movement.setTarget(vPos.x, vPos.y);
            }
            return;
        }

        // Eject any embarked enemy passengers beside the vehicle.
        const transport = target.getComponent?.(TransportComponent);
        if (transport && Array.isArray(transport.passengerIds) && transport.passengerIds.length > 0) {
            for (const pid of transport.passengerIds) {
                const p = this.world?.getEntityById?.(pid);
                if (!p) continue;
                const pu = p.getComponent?.(UnitComponent);
                if (pu) pu.embarkedInId = null;
                const pt = p.getComponent?.(TransformComponent);
                if (pt) {
                    pt.x = vPos.x + this.tileSize;
                    pt.y = vPos.y;
                }
            }
            transport.passengerIds = [];
        }

        const mechUnit = mechanic.getComponent(UnitComponent);
        const targetUnit = target.getComponent(UnitComponent);
        const prevSide = sideOf(target);
        targetUnit.formerFaction = targetUnit.formerFaction || targetUnit.faction;
        targetUnit.playerId = mechUnit.playerId || mechUnit.faction;
        targetUnit.faction = mechUnit.faction;
        targetUnit.team = mechUnit.team ?? null;
        targetUnit.colorIndex = Number.isInteger(mechUnit.colorIndex) ? mechUnit.colorIndex : null;

        const targetCombat = target.getComponent?.(CombatComponent);
        if (targetCombat) {
            targetCombat.target = null;
            targetCombat.repositioning = false;
        }
        target.getComponent?.(CommandComponent)?.clearCommands?.();
        target.getComponent?.(MovementComponent)?.stop?.();

        const fuel = target.getComponent?.(FuelComponent);
        if (fuel && Number.isFinite(fuel.capacity) && fuel.capacity > 0) {
            const minFuel = fuel.capacity * this.rules.hijackMinFuelShare;
            if ((Number(fuel.amount) || 0) < minFuel) fuel.amount = minFuel;
            fuel.stranded = false;
        }

        movement?.stop();
        cmd.finishCommand();
        mechanic.active = false;
        this.world?.removeEntity?.(mechanic);
        this.world?.refreshEntity?.(target);

        this.onVisualChange?.(target);
        this.onVehicleHijacked?.({
            vehicle: target,
            vehicleId: target.id,
            previousSide: prevSide,
            side: targetUnit.playerId,
            mechanicId: mechanic.id
        });
    }
}
