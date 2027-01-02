/**
 * Infantry suppression and going prone under fire (C14 / DS13 / NW02 / C30).
 *
 * - Infantry hit or bracketed by sustained small-arms (`SA`) or explosive
 *   (`HE`) fire accumulate deterministic suppression points; past `threshold`
 *   they drop `prone` for a few simulation seconds, crawling at reduced speed
 *   while taking less `SA`/`HE` damage (enforced in `targeting.js` `hitOn` and
 *   `resolveProneDamage`).
 * - Direct player `Scatter` (`U24`) or sustained calm clears `prone`.
 * - Flamethrowers, chemical sprays and vehicle crushing (`U11`) ignore prone
 *   damage reduction.
 *
 * Pure deterministic ECS module: zero PIXI, DOM, wall-clock timers, or Math.random.
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { isInfantryUnit } from "../economy/CrystalHazardSystem.js";
import { System } from "../System.js";
import { isChemicalSprayerWeapon, isFlameStreamWeapon, sideOf } from "./targeting.js";
import { computeSoldierSuppression } from "./soldierTactics.js";

export const DEFAULT_SUPPRESSION_RULES = Object.freeze({
    threshold: 100,
    maxSuppression: 160,
    smallArmsHitSuppression: 40,
    smallArmsNearSuppression: 28,
    explosiveHitSuppression: 65,
    explosiveNearSuppression: 55,
    nearMissRadiusTiles: 1.5,
    proneDurationMs: 4000,
    calmDelayMs: 2500,
    decayPerSecond: 35,
    proneDamageMultiplier: 0.55,
    crawlSpeedMultiplier: 0.45
});

/** True iff `entity` is active, living, unembarked infantry able to be suppressed. */
export function isSuppressibleInfantry(entity, unitDefs = null) {
    if (!entity || !entity.active || entity.destroyed) return false;
    if (!isInfantryUnit(entity, unitDefs)) return false;
    const health = entity.getComponent?.(HealthComponent);
    if (!health || health.isDead) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit || unit.embarkedInId != null) return false;
    return true;
}

/**
 * True iff `weapon` pins infantry into cover (`SA`/`HE`/`AP`/splash).
 * Flamethrowers and chemical sprayers flush infantry rather than pinning them.
 */
export function isSuppressingWeapon(weapon) {
    if (!weapon) return false;
    if (isFlameStreamWeapon(weapon) || isChemicalSprayerWeapon(weapon)) return false;
    if (Number(weapon.suppression) > 0) return true;
    return weapon.warhead === "small-arms"
        || weapon.warhead === "high-explosive"
        || weapon.warhead === "armour-piercing"
        || Boolean(weapon.splash);
}

function isExplosiveWeapon(weapon) {
    return Boolean(weapon?.splash) || weapon?.warhead === "high-explosive";
}

/** Immediately clear prone and suppression state (e.g. on player `Scatter` or calm recovery). */
export function clearInfantryProne(entity) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return false;
    const wasProne = Boolean(unit.isProne);
    unit.isProne = false;
    unit.suppression = 0;
    unit.proneUntilMs = 0;
    unit.lastSuppressedAtMs = 0;
    return wasProne;
}

/** Movement speed multiplier for prone infantry (`0.45x` crawl pace, else `1`). */
export function getInfantrySpeedMultiplier(entity, rules = DEFAULT_SUPPRESSION_RULES) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (unit?.isProne === true) return rules.crawlSpeedMultiplier;
    return 1;
}

/**
 * Apply prone damage reduction to incoming `rawDamage`.
 * Flamethrowers, chemical sprayers and vehicle crushing bypass prone reduction completely.
 */
export function resolveProneDamage(
    target,
    rawDamage,
    { weapon = null, damageType = "normal", rules = DEFAULT_SUPPRESSION_RULES } = {}
) {
    if (!(rawDamage > 0)) return 0;
    if (
        damageType === "crush"
        || weapon?.warhead === "crush"
        || weapon?.crush === true
        || isFlameStreamWeapon(weapon)
        || isChemicalSprayerWeapon(weapon)
    ) {
        return rawDamage;
    }
    const unit = target?.getComponent?.(UnitComponent);
    if (unit?.isProne !== true) return rawDamage;
    const mult = Number.isFinite(unit.proneDamageMultiplier)
        ? unit.proneDamageMultiplier
        : rules.proneDamageMultiplier;
    return Math.max(1, Math.round(rawDamage * mult));
}

/**
 * Apply vehicle-crush damage (`U11` / `C14`), always ignoring prone reduction.
 */
export function applyCrushDamage(_vehicle, target, damage = null) {
    const health = target?.getComponent?.(HealthComponent);
    if (!health || health.isDead) return 0;
    const raw = Number.isFinite(damage) ? Math.max(0, damage) : health.maxHealth;
    const finalDmg = resolveProneDamage(target, raw, { damageType: "crush" });
    return health.takeDamage(finalDmg, "crush") ?? 0;
}

/**
 * Deterministic ECS system accumulating suppression on infantry from
 * `ProjectileSystem` impacts, dropping pinned troops `prone`, enforcing crawl
 * pace, and recovering after sustained calm or `Scatter`.
 */
export class InfantrySuppressionSystem extends System {
    constructor(world, {
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        rules = null,
        projectileSystem = null
    } = {}) {
        super(world);
        this.requiredComponents = [UnitComponent, HealthComponent, TransformComponent];
        this.priority = 3.52;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.rules = {
            ...DEFAULT_SUPPRESSION_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        this._elapsedMs = 0;
        this._projectileSystem = null;
        this._installedSpeedFn = null;
        this._boundHandleImpact = (impact) => this.handleImpact(impact);

        if (this.world) {
            this.world.suppressionSystem = this;
            if (typeof this.world.getSpeedMultiplier !== "function") {
                this._installedSpeedFn = (entity) => this.getSpeedMultiplier(entity);
                this.world.getSpeedMultiplier = this._installedSpeedFn;
            }
        }

        const targetProj = projectileSystem
            ?? world?.systems?.find((s) => typeof s?.addImpactListener === "function")
            ?? null;
        if (targetProj) this.attachProjectileSystem(targetProj);
    }

    get nowMs() {
        return Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : this._elapsedMs;
    }

    getSpeedMultiplier(entity) {
        return getInfantrySpeedMultiplier(entity, this.rules);
    }

    attachProjectileSystem(projectileSystem) {
        if (this._projectileSystem === projectileSystem) return;
        this.detachProjectileSystem();
        if (projectileSystem && typeof projectileSystem.addImpactListener === "function") {
            projectileSystem.addImpactListener(this._boundHandleImpact);
            this._projectileSystem = projectileSystem;
        }
    }

    detachProjectileSystem() {
        if (this._projectileSystem && typeof this._projectileSystem.removeImpactListener === "function") {
            this._projectileSystem.removeImpactListener(this._boundHandleImpact);
        }
        this._projectileSystem = null;
    }

    /** Add suppression points to a soldier and drop them prone once threshold is reached. */
    addSuppression(entity, amount, nowMs = this.nowMs) {
        if (!isSuppressibleInfantry(entity, this.unitDefs)) return false;
        const pts = Number(amount);
        if (!Number.isFinite(pts) || pts <= 0) return false;
        const unit = entity.getComponent(UnitComponent);
        unit.suppression = Math.min(this.rules.maxSuppression, (unit.suppression || 0) + pts);
        unit.lastSuppressedAtMs = nowMs;
        if (unit.suppression >= this.rules.threshold) {
            unit.isProne = true;
            unit.proneDamageMultiplier = this.rules.proneDamageMultiplier;
            unit.proneUntilMs = Math.max(unit.proneUntilMs || 0, nowMs + this.rules.proneDurationMs);
            return true;
        }
        return false;
    }

    /** Handle a resolved `ProjectileSystem` impact event. */
    handleImpact(impact) {
        if (!impact || !isSuppressingWeapon(impact.weapon)) return;
        const weapon = impact.weapon;
        const explosive = isExplosiveWeapon(weapon);
        const now = this.nowMs;
        const directHitIds = new Set();
        const explicitSupp = Number(weapon.suppression);
        const soldierSupp = computeSoldierSuppression(impact.attacker, weapon, now, { world: this.world });
        const hitAmount = explicitSupp > 0
            ? explicitSupp
            : (soldierSupp ? soldierSupp.hitSuppression : (explosive ? this.rules.explosiveHitSuppression : this.rules.smallArmsHitSuppression));
        const nearAmount = explicitSupp > 0
            ? Math.max(1, Math.round(explicitSupp * 0.7))
            : (soldierSupp ? soldierSupp.nearSuppression : (explosive ? this.rules.explosiveNearSuppression : this.rules.smallArmsNearSuppression));

        const hits = Array.isArray(impact.hits) ? impact.hits : [];
        for (const hit of hits) {
            const target = hit?.target;
            if (!target) continue;
            directHitIds.add(target.id);
            this.addSuppression(target, hitAmount, now);
        }

        if (!Number.isFinite(impact.x) || !Number.isFinite(impact.y)) return;
        const nearRadiusPx = Math.max(
            (Number(weapon?.splash?.radius) || 0) * this.tileSize,
            this.rules.nearMissRadiusTiles * this.tileSize
        );
        const nearSq = nearRadiusPx * nearRadiusPx;
        const attackerSide = impact.attackerSide ?? null;

        for (const entity of this.entities) {
            // How far away it is comes first: that rules out nearly everybody
            const pos = entity?.getComponent(TransformComponent);
            if (!pos) continue;
            const dx = pos.x - impact.x;
            const dy = pos.y - impact.y;
            if (!(dx * dx + dy * dy <= nearSq + 1e-6)) continue;
            if (!isSuppressibleInfantry(entity, this.unitDefs)) continue;
            if (directHitIds.has(entity.id)) continue;
            if (impact.attackerId != null && entity.id === impact.attackerId) continue;
            if (!explosive && attackerSide && sideOf(entity) === attackerSide) continue;
            this.addSuppression(entity, nearAmount, now);
        }
    }

    update(deltaTime) {
        if (this.destroyed || !Number.isFinite(deltaTime) || deltaTime <= 0) return;
        this._elapsedMs += Math.round(deltaTime * 1000);
        const now = this.nowMs;

        for (const entity of this.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const unit = entity.getComponent(UnitComponent);
            if (!unit || (!(unit.suppression > 0) && !unit.isProne)) continue;
            const health = entity.getComponent(HealthComponent);
            if (!health || health.isDead || unit.embarkedInId != null) continue;

            const calmForMs = now - (unit.lastSuppressedAtMs || 0);
            if (calmForMs >= this.rules.calmDelayMs) {
                unit.suppression = Math.max(0, (unit.suppression || 0) - this.rules.decayPerSecond * deltaTime);
                if (unit.isProne && now >= (unit.proneUntilMs || 0)) {
                    clearInfantryProne(entity);
                }
            }
        }
    }

    destroy() {
        this.detachProjectileSystem();
        if (this.world) {
            if (this.world.suppressionSystem === this) {
                delete this.world.suppressionSystem;
            }
            if (this._installedSpeedFn && this.world.getSpeedMultiplier === this._installedSpeedFn) {
                delete this.world.getSpeedMultiplier;
            }
        }
        this._installedSpeedFn = null;
        super.destroy();
    }
}
