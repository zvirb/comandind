/**
 * Ship combat rules (NV07, Q13):
 * - Multi-turret ships aim independently at distinct threats (e.g. AA turret
 *   tracks aircraft while deck turret tracks a surface ship).
 * - Long-range cruisers require a spotter beyond their own sight and cannot
 *   hit targets inside their minimum range.
 * - Destroyed ships sink over `DEFAULT_SINK_SECONDS` before deactivating.
 *
 * Pure deterministic ECS module: no DOM or PixiJS imports.
 */

import {
    CombatComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import {
    areEnemies,
    canReach,
    distanceToEdge,
    halfSize,
    hitOn,
    targetCost
} from "./targeting.js";

import {
    pickSinkingStyle,
    sinkDurationForShip
} from "./shipWrecks.js";

export const DEFAULT_SINK_SECONDS = 3.5;

/** Independent turrets mounted on a multi-turret vessel (NV07). */
export class ShipTurretComponent extends Component {
    constructor(turrets = []) {
        super();
        this.turrets = Array.isArray(turrets)
            ? turrets.map((t, i) => ({
                id: t.id ?? `turret-${i}`,
                offsetX: Number(t.offsetX) || 0,
                offsetY: Number(t.offsetY) || 0,
                facing: Number(t.facing) || 0,
                weapon: t.weapon ?? null,
                canAttackGround: t.canAttackGround !== false,
                canAttackAir: Boolean(t.canAttackAir),
                range: Number(t.range) || 0,
                minRange: Number(t.minRange) || 0,
                targetId: t.targetId ?? null,
                cooldown: Number(t.cooldown) || 0
            }))
            : [];
    }

    toJSON() {
        return {
            turrets: this.turrets.map((t) => ({ ...t }))
        };
    }

    static fromJSON(data = {}) {
        return new ShipTurretComponent(data.turrets || []);
    }
}

/** Tracks the multi-second sinking animation/timer of a destroyed ship (NV07 / NV13). */
export class SinkingShipComponent extends Component {
    constructor({
        durationSeconds = DEFAULT_SINK_SECONDS,
        elapsedSeconds = 0,
        complete = false,
        sinkStyle = "sink-bow",
        scuttled = false,
        lastDamageType = null,
        initialRotation = null,
        shipType = null,
        faction = null,
        wreckSpawned = false
    } = {}) {
        super();
        this.durationSeconds = Math.max(0.05, Number(durationSeconds) || DEFAULT_SINK_SECONDS);
        this.elapsedSeconds = Math.max(0, Number(elapsedSeconds) || 0);
        this.complete = Boolean(complete);
        this.sinkStyle = sinkStyle || "sink-bow";
        this.scuttled = Boolean(scuttled);
        this.lastDamageType = lastDamageType ?? null;
        this.initialRotation = Number.isFinite(initialRotation) ? initialRotation : null;
        this.shipType = shipType ?? null;
        this.faction = faction ?? null;
        this.wreckSpawned = Boolean(wreckSpawned);
    }

    progress() {
        return Math.min(1, this.elapsedSeconds / Math.max(0.05, this.durationSeconds));
    }

    toJSON() {
        return {
            durationSeconds: this.durationSeconds,
            elapsedSeconds: this.elapsedSeconds,
            complete: this.complete,
            sinkStyle: this.sinkStyle,
            scuttled: this.scuttled,
            lastDamageType: this.lastDamageType,
            initialRotation: this.initialRotation,
            shipType: this.shipType,
            faction: this.faction,
            wreckSpawned: this.wreckSpawned
        };
    }

    static fromJSON(data = {}) {
        return new SinkingShipComponent(data);
    }
}

/** True iff `entity` moves on the naval layer. */
export function isNavalEntity(entity) {
    return entity?.getComponent?.(MovementComponent)?.movementClass === "naval";
}

/**
 * Evaluate whether a ship may engage `target`, enforcing allegiance, C09
 * air/ground layer rules, minimum/maximum range, and spotter requirements
 * for long-range naval bombardment (e.g. cruisers).
 */
export function canShipEngageTarget({
    attacker,
    target,
    tileSize = 48,
    isSpotted = true,
    ownSightTiles = null
} = {}) {
    if (!attacker?.active || !target?.active) return { ok: false, reason: "inactive", damage: 0 };
    if (!areEnemies(attacker, target)) return { ok: false, reason: "not_enemy", damage: 0 };

    const combat = attacker.getComponent?.(CombatComponent);
    const aPos = attacker.getComponent?.(TransformComponent);
    const tPos = target.getComponent?.(TransformComponent);
    const tHealth = target.getComponent?.(HealthComponent);
    if (!combat || !aPos || !tPos || !tHealth || tHealth.isDead) {
        return { ok: false, reason: "no_weapon", damage: 0 };
    }

    if (!canReach(combat, target)) return { ok: false, reason: "cannot_hit_layer", damage: 0 };

    const dist = distanceToEdge(aPos.x, aPos.y, { x: tPos.x, y: tPos.y, ...halfSize(target) });
    if (dist < (combat.minRange || 0)) return { ok: false, reason: "too_close", damage: 0 };
    if (dist > (combat.range || 0)) return { ok: false, reason: "out_of_range", damage: 0 };

    if (ownSightTiles !== null && Number.isFinite(ownSightTiles) && dist > ownSightTiles * tileSize && !isSpotted) {
        return { ok: false, reason: "needs_spotter", damage: 0 };
    }

    const damage = hitOn(combat, target);
    if (damage <= 0) return { ok: false, reason: "no_damage", damage: 0 };
    return { ok: true, reason: "ok", damage };
}

/**
 * Aim each turret on a multi-turret vessel independently, preferring distinct
 * valid threats when multiple enemies are in range (e.g. AA turret locks
 * aircraft while deck turret tracks a surface ship).
 */
export function aimShipTurrets(shipEntity, candidates = []) {
    const turretComp = shipEntity?.getComponent?.(ShipTurretComponent);
    const shipPos = shipEntity?.getComponent?.(TransformComponent);
    if (!turretComp || !shipPos) return [];

    const claimed = new Set();
    const results = [];

    for (const turret of turretComp.turrets) {
        const tx = shipPos.x + turret.offsetX;
        const ty = shipPos.y + turret.offsetY;
        const fakeCombat = {
            weapon: turret.weapon,
            damage: turret.weapon?.damage ?? 0,
            range: turret.range,
            minRange: turret.minRange,
            canAttackGround: turret.canAttackGround,
            canAttackAir: turret.canAttackAir
        };

        let best = null;
        let bestScore = Infinity;

        for (const candidate of candidates) {
            if (!candidate?.active || candidate === shipEntity) continue;
            if (!areEnemies(shipEntity, candidate)) continue;
            const health = candidate.getComponent?.(HealthComponent);
            const cPos = candidate.getComponent?.(TransformComponent);
            if (!health || health.isDead || !cPos) continue;
            if (!canReach(fakeCombat, candidate)) continue;

            const dist = distanceToEdge(tx, ty, { x: cPos.x, y: cPos.y, ...halfSize(candidate) });
            if (dist < turret.minRange || dist > turret.range) continue;

            const dmg = hitOn(fakeCombat, candidate);
            if (dmg <= 0) continue;

            // Prefer unclaimed targets so turrets spread fire across threats.
            const claimPenalty = claimed.has(candidate.id) ? 1000 : 0;
            const baseCost = candidate.getComponent?.(CombatComponent)
                ? targetCost(shipEntity, candidate, dist)
                : dist / Math.max(1, dmg);
            const score = claimPenalty + (Number.isFinite(baseCost) ? baseCost : dist / Math.max(1, dmg));
            if (score < bestScore) {
                bestScore = score;
                best = { candidate, cPos };
            }
        }

        if (best) {
            claimed.add(best.candidate.id);
            turret.targetId = best.candidate.id;
            turret.facing = Math.atan2(best.cPos.y - ty, best.cPos.x - tx);
        } else {
            turret.targetId = null;
        }
        results.push({ turretId: turret.id, targetId: turret.targetId, facing: turret.facing });
    }

    return results;
}

/**
 * ECS system advancing multi-turret aiming and multi-second sinking timers
 * for destroyed ships.
 */
export class NavalCombatSystem extends System {
    constructor(world, { sinkSeconds = null, useSizeDuration = false, unitDefs = null, seed = 1 } = {}) {
        super(world);
        // Run before ShipWreckSystem (3.56) and UnitDeathSystem (3.6) so sinking ships stay active until sunk.
        this.priority = 3.55;
        this.sinkSeconds = sinkSeconds === null ? DEFAULT_SINK_SECONDS : sinkSeconds;
        this.useSizeDuration = Boolean(useSizeDuration) || sinkSeconds === null;
        this._explicitSinkSeconds = sinkSeconds !== null;
        this.unitDefs = unitDefs;
        this.seed = seed;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && (
            entity.hasComponent(ShipTurretComponent)
            || entity.hasComponent(SinkingShipComponent)
            || (entity.hasComponent(HealthComponent) && isNavalEntity(entity))
        );
    }

    update(deltaTime) {
        if (deltaTime <= 0) return;
        const allActive = [...this.world.entities].filter((e) => e.active);

        for (const entity of [...this.entities]) {
            if (!entity.active) continue;
            const health = entity.getComponent(HealthComponent);
            let sinking = entity.getComponent(SinkingShipComponent);

            if (health?.isDead && !sinking && isNavalEntity(entity)) {
                const unit = entity.getComponent(UnitComponent);
                const pos = entity.getComponent(TransformComponent);
                const shipType = unit?.unitType || "gunboat";
                const duration = this._explicitSinkSeconds
                    ? this.sinkSeconds
                    : sinkDurationForShip(shipType, this.unitDefs);
                const lastDmg = health.lastDamageType ?? null;
                const sinkStyle = pickSinkingStyle({
                    unitType: shipType,
                    lastDamageType: lastDmg,
                    scuttled: false,
                    seed: (Math.abs(Math.trunc(Number(this.seed) || 1)) + Math.abs(entity.id) * 131 + Math.round((this.world?.simTimeMs ?? 0) / 100)) || 1
                });
                sinking = new SinkingShipComponent({
                    durationSeconds: duration,
                    sinkStyle,
                    scuttled: false,
                    lastDamageType: lastDmg,
                    initialRotation: pos?.rotation ?? 0,
                    shipType,
                    faction: unit?.faction ?? null
                });
                entity.addComponent(sinking);
                entity.getComponent(MovementComponent)?.stop();
                if (unit) unit.canMove = false;
                this.world.refreshEntity?.(entity);
            }

            if (sinking) {
                sinking.elapsedSeconds += deltaTime;
                if (sinking.elapsedSeconds >= sinking.durationSeconds) {
                    sinking.elapsedSeconds = sinking.durationSeconds;
                    sinking.complete = true;
                    entity.active = false;
                }
                continue;
            }

            const turretComp = entity.getComponent(ShipTurretComponent);
            if (turretComp) {
                for (const turret of turretComp.turrets) {
                    if (turret.cooldown > 0) turret.cooldown = Math.max(0, turret.cooldown - deltaTime);
                }
                aimShipTurrets(entity, allActive);
            }
        }
    }
}
