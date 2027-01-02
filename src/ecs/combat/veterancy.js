/**
 * Pure deterministic five-rank unit veterancy helpers and `VeterancySystem`
 * (U15 / Q27 / DS20).
 *
 * Integer/fixed-point arithmetic only (`1 XP = 1000 milli-XP`), zero DOM/PIXI
 * imports, zero `Component.js` circular imports (string component lookups),
 * and zero `Math.random()` / `Date.now()` calls.
 */

import { applyEmotionEvents } from "../emotion/emotionDefaults.js";
import { teamOfSide } from "../../game/players.js";

const NEUTRAL_FACTION = "neutral";

function entitySideOf(entity) {
    if (!entity) return null;
    const owner = entity.getComponent?.("UnitComponent") ?? entity.getComponent?.("BuildingComponent");
    const side = owner?.playerId ?? owner?.faction ?? null;
    return side && side !== NEUTRAL_FACTION ? side : null;
}

function teamKeyFor(side, worldOrMatch = null) {
    if (!side || side === NEUTRAL_FACTION) return null;
    const team = teamOfSide(worldOrMatch, side);
    if (team && team !== "none") return `team:${team}`;
    return `side:${side}`;
}

function areSidesHostile(sideA, sideB, worldOrMatch = null) {
    const keyA = teamKeyFor(sideA, worldOrMatch);
    const keyB = teamKeyFor(sideB, worldOrMatch);
    return keyA !== null && keyB !== null && keyA !== keyB;
}

const DEFAULT_RANK_TABLE = Object.freeze([
    Object.freeze({ rank: 0, costMultiplierPermille: 0, damageBonusPercent: 0, reloadSpeedupPercent: 0, maxHpBonusPercent: 0, selfHealPerSecond: 0 }),
    Object.freeze({ rank: 1, costMultiplierPermille: 1000, damageBonusPercent: 6, reloadSpeedupPercent: 4, maxHpBonusPercent: 6, selfHealPerSecond: 0 }),
    Object.freeze({ rank: 2, costMultiplierPermille: 2500, damageBonusPercent: 12, reloadSpeedupPercent: 8, maxHpBonusPercent: 12, selfHealPerSecond: 0 }),
    Object.freeze({ rank: 3, costMultiplierPermille: 4500, damageBonusPercent: 18, reloadSpeedupPercent: 12, maxHpBonusPercent: 18, selfHealPerSecond: 1 }),
    Object.freeze({ rank: 4, costMultiplierPermille: 7000, damageBonusPercent: 24, reloadSpeedupPercent: 16, maxHpBonusPercent: 24, selfHealPerSecond: 2 }),
    Object.freeze({ rank: 5, costMultiplierPermille: 10000, damageBonusPercent: 30, reloadSpeedupPercent: 20, maxHpBonusPercent: 30, selfHealPerSecond: 4 })
]);

export const DEFAULT_VETERANCY_RULES = Object.freeze({
    maxRank: 5,
    damageSharePermille: 500,
    killSharePermille: 500,
    outOfCombatDelayMs: 5000,
    ranks: DEFAULT_RANK_TABLE
});

const RESOURCE_CREDIT_VALUE = 25;

/** Merge optional `rules.json` veterancy config with canonical defaults. */
export function resolveVeterancyRules(rules = null) {
    if (!rules || typeof rules !== "object" || !Array.isArray(rules.ranks) || rules.ranks.length === 0) {
        return DEFAULT_VETERANCY_RULES;
    }
    return {
        maxRank: Math.max(1, Math.trunc(Number(rules.maxRank) || DEFAULT_VETERANCY_RULES.maxRank)),
        damageSharePermille: Math.max(0, Math.trunc(Number(rules.damageSharePermille ?? DEFAULT_VETERANCY_RULES.damageSharePermille) || 0)),
        killSharePermille: Math.max(0, Math.trunc(Number(rules.killSharePermille ?? DEFAULT_VETERANCY_RULES.killSharePermille) || 0)),
        outOfCombatDelayMs: Math.max(0, Math.trunc(Number(rules.outOfCombatDelayMs ?? DEFAULT_VETERANCY_RULES.outOfCombatDelayMs) || 0)),
        ranks: rules.ranks
    };
}

/** Map numeric rank to the legacy `UnitComponent.veterancy` tier label. */
export function veterancyTierLabel(rank = 0) {
    const clean = Math.trunc(Number(rank) || 0);
    if (clean >= 5) return "elite";
    if (clean >= 1) return "veteran";
    return "rookie";
}

/** DS11 text glyphs for Ranks 1–5 (`›`, `››`, `›››`, `★›`, `★`). */
export function formatRankGlyphs(rank = 0) {
    const clean = Math.max(0, Math.trunc(Number(rank) || 0));
    if (clean >= 5) return "★";
    if (clean === 4) return "★›";
    if (clean >= 1) return "›".repeat(clean);
    return "";
}

/**
 * Credit-equivalent value of an entity used for XP awards and rank thresholds.
 * Returns `0` for animals, resource nodes, rubble, wrecks, and neutral civilians.
 */
export function entityVeterancyValue(entity) {
    if (!entity) return 0;
    if (
        entity.hasComponent?.("AnimalComponent")
        || entity.hasComponent?.("ResourceNodeComponent")
        || entity.getComponent?.("RubbleComponent")
        || entity.getComponent?.("WreckComponent")
    ) {
        return 0;
    }
    const owner = entity.getComponent?.("UnitComponent") ?? entity.getComponent?.("BuildingComponent");
    if (!owner) return 0;

    if (Number(owner.cost) > 0) {
        return Math.trunc(Number(owner.cost));
    }
    if (owner.costs && typeof owner.costs === "object") {
        let sum = 0;
        for (const amount of Object.values(owner.costs)) {
            if (Number(amount) > 0) sum += Number(amount) * RESOURCE_CREDIT_VALUE;
        }
        if (sum > 0) return Math.trunc(sum);
    }
    if (owner.faction === NEUTRAL_FACTION) return 0;
    return Math.max(1, Math.trunc(owner.baseMaxHealth || entity.getComponent?.("HealthComponent")?.maxHealth || 100));
}

/** Whether an entity is a living, owned non-animal unit eligible to earn XP. */
export function canUnitGainVeterancy(entity) {
    return Boolean(
        entity
        && entity.active
        && !entity.destroyed
        && entity.hasComponent?.("UnitComponent")
        && !entity.hasComponent?.("AnimalComponent")
        && entitySideOf(entity) !== null
    );
}

function findRankEntry(rank, r) {
    const clean = Math.max(0, Math.min(r.maxRank, Math.trunc(Number(rank) || 0)));
    for (let i = 0; i < r.ranks.length; i++) {
        if (Math.trunc(Number(r.ranks[i].rank) || 0) === clean) return r.ranks[i];
    }
    return DEFAULT_RANK_TABLE[Math.min(DEFAULT_RANK_TABLE.length - 1, clean)] ?? DEFAULT_RANK_TABLE[0];
}

/** Milli-XP threshold required for a unit of `ownCost` to reach `rank`. */
export function rankThresholdMilliXp(ownCost, rank, rules = DEFAULT_VETERANCY_RULES) {
    const r = resolveVeterancyRules(rules);
    const cleanRank = Math.max(0, Math.min(r.maxRank, Math.trunc(Number(rank) || 0)));
    if (cleanRank <= 0) return 0;
    const cost = Math.max(0, Math.trunc(Number(ownCost) || 0));
    if (cost <= 0) return Infinity;
    const entry = findRankEntry(cleanRank, r);
    return cost * Math.max(0, Math.trunc(Number(entry.costMultiplierPermille) || 0));
}

/** Highest rank (`0..maxRank`) earned by `xpMilli` for a unit of `ownCost`. */
export function computeRankForMilliXp(xpMilli, ownCost, rules = DEFAULT_VETERANCY_RULES) {
    const r = resolveVeterancyRules(rules);
    const xp = Math.max(0, Math.trunc(Number(xpMilli) || 0));
    let rank = 0;
    for (let candidate = 1; candidate <= r.maxRank; candidate++) {
        if (xp >= rankThresholdMilliXp(ownCost, candidate, r)) {
            rank = candidate;
        } else {
            break;
        }
    }
    return rank;
}

/**
 * Deterministic milli-XP earned from hitting and/or killing a target.
 * Ceiling integer division on the damage share guarantees multi-hit solo kills
 * never lose XP to rounding shortfall.
 */
export function computeCombatAwardMilliXp(
    { targetValue = 0, damage = 0, maxHealth = 0, killed = false } = {},
    rules = DEFAULT_VETERANCY_RULES
) {
    const r = resolveVeterancyRules(rules);
    const val = Math.max(0, Math.trunc(Number(targetValue) || 0));
    if (val <= 0) return 0;
    const maxHp = Math.max(1, Math.trunc(Number(maxHealth) || 1));
    const clampedDmg = Math.min(maxHp, Math.max(0, Math.trunc(Number(damage) || 0)));
    const damageMilli = clampedDmg > 0 && r.damageSharePermille > 0
        ? Math.trunc((val * r.damageSharePermille * clampedDmg + maxHp - 1) / maxHp)
        : 0;
    const killMilli = killed && r.killSharePermille > 0
        ? val * r.killSharePermille
        : 0;
    return damageMilli + killMilli;
}

/** Read a unit's current veterancy rank clamped to `0..maxRank`. */
export function getEntityVeterancyRank(entity, rules = DEFAULT_VETERANCY_RULES) {
    const unit = entity?.getComponent?.("UnitComponent");
    if (!unit) return 0;
    const r = resolveVeterancyRules(rules);
    const raw = Number.isInteger(unit.rank) && unit.rank > 0
        ? unit.rank
        : (entity?.getComponent?.("EmotionComponent")?.rank ?? unit.rank ?? 0);
    return Math.max(0, Math.min(r.maxRank, Math.trunc(Number(raw) || 0)));
}

/** Stat bonus descriptor and integer permilles for a veterancy rank. */
export function getRankModifiers(rank = 0, rules = DEFAULT_VETERANCY_RULES) {
    const r = resolveVeterancyRules(rules);
    const cleanRank = Math.max(0, Math.min(r.maxRank, Math.trunc(Number(rank) || 0)));
    const entry = findRankEntry(cleanRank, r);
    const damageBonusPercent = Math.max(0, Math.trunc(Number(entry.damageBonusPercent) || 0));
    const reloadSpeedupPercent = Math.max(0, Math.trunc(Number(entry.reloadSpeedupPercent) || 0));
    const maxHpBonusPercent = Math.max(0, Math.trunc(Number(entry.maxHpBonusPercent) || 0));
    const selfHealPerSecond = Math.max(0, Math.trunc(Number(entry.selfHealPerSecond) || 0));
    return {
        rank: cleanRank,
        damageBonusPercent,
        reloadSpeedupPercent,
        maxHpBonusPercent,
        selfHealPerSecond,
        damagePermille: 1000 + damageBonusPercent * 10,
        rofPermille: 1000 + reloadSpeedupPercent * 10,
        maxHpPermille: 1000 + maxHpBonusPercent * 10
    };
}

/** Single entry point returning combat modifiers for any entity (neutral for buildings/rank 0). */
export function getUnitCombatModifiers(entity, rules = DEFAULT_VETERANCY_RULES) {
    return getRankModifiers(getEntityVeterancyRank(entity, rules), rules);
}

/**
 * Set a unit's veterancy rank, rescale `HealthComponent.maxHealth` from
 * `baseMaxHealth` without compounding, and keep `EmotionComponent` synced.
 */
export function setEntityVeterancyRank(
    entity,
    nextRank,
    { rules = DEFAULT_VETERANCY_RULES, emotionSystem = null, grantThresholdXp = false } = {}
) {
    const unit = entity?.getComponent?.("UnitComponent");
    if (!unit) return false;
    const r = resolveVeterancyRules(rules);
    const prevRank = getEntityVeterancyRank(entity, r);
    const cleanRank = Math.max(0, Math.min(r.maxRank, Math.trunc(Number(nextRank) || 0)));

    unit.rank = cleanRank;
    unit.veterancy = veterancyTierLabel(cleanRank);

    if (grantThresholdXp) {
        if (cleanRank === 0) {
            unit.xpMilli = 0;
        } else {
            const threshold = rankThresholdMilliXp(entityVeterancyValue(entity), cleanRank, r);
            if (Number.isFinite(threshold)) {
                unit.xpMilli = cleanRank < prevRank ? threshold : Math.max(unit.xpMilli || 0, threshold);
            }
        }
        unit.experience = Math.trunc((unit.xpMilli || 0) / 1000);
    }

    const health = entity.getComponent?.("HealthComponent");
    if (health) {
        if (!(unit.baseMaxHealth > 0)) {
            unit.baseMaxHealth = health.maxHealth;
        }
        const mod = getRankModifiers(cleanRank, r);
        const newMax = Math.max(1, Math.trunc((unit.baseMaxHealth * mod.maxHpPermille + 500) / 1000));
        const delta = newMax - health.maxHealth;
        health.maxHealth = newMax;
        if (!health.isDead) {
            if (delta > 0) {
                health.currentHealth = Math.min(newMax, health.currentHealth + delta);
            } else if (health.currentHealth > newMax) {
                health.currentHealth = newMax;
            }
        }
    }

    const em = entity.getComponent?.("EmotionComponent");
    if (em) {
        if (cleanRank > prevRank) {
            const ranksGained = cleanRank - prevRank;
            if (emotionSystem && typeof emotionSystem.recordRankGained === "function") {
                emotionSystem.recordRankGained(entity, ranksGained);
            } else {
                const nextEm = applyEmotionEvents(
                    em,
                    [{ type: "rank_gained", ranks: ranksGained }],
                    emotionSystem?.rules
                );
                em.fear = nextEm.fear;
                em.anger = nextEm.anger;
                em.pride = nextEm.pride;
                em.loyalty = nextEm.loyalty;
                em.rank = nextEm.rank;
                em.nervePercent = nextEm.nervePercent;
            }
        } else {
            em.rank = cleanRank;
        }
    }

    return true;
}

/** Add deterministic milli-XP to an eligible unit and promote if it crossed a threshold. */
export function awardEntityMilliXp(
    entity,
    milliXp,
    { rules = DEFAULT_VETERANCY_RULES, emotionSystem = null } = {}
) {
    const r = resolveVeterancyRules(rules);
    const rankBefore = getEntityVeterancyRank(entity, r);
    const gain = Math.trunc(Number(milliXp) || 0);
    if (!canUnitGainVeterancy(entity) || gain <= 0) {
        return { rankBefore, rankAfter: rankBefore, promoted: false };
    }
    const unit = entity.getComponent("UnitComponent");
    unit.xpMilli = Math.max(0, Math.trunc(Number(unit.xpMilli) || 0)) + gain;
    unit.experience = Math.trunc(unit.xpMilli / 1000);

    const ownCost = entityVeterancyValue(entity);
    const nextRank = computeRankForMilliXp(unit.xpMilli, ownCost, r);
    if (nextRank > rankBefore) {
        setEntityVeterancyRank(entity, nextRank, { rules: r, emotionSystem });
        return { rankBefore, rankAfter: nextRank, promoted: true };
    }
    return { rankBefore, rankAfter: rankBefore, promoted: false };
}

/**
 * Deterministic ECS system that batches combat XP awards (sorted by attacker
 * entity id) and performs out-of-combat self-repair for Rank 3–5 units.
 *
 * Implements the `System` interface directly with string component names so
 * `Component.js` / `turretAndFlank.js` never encounter circular imports.
 */
export class VeterancySystem {
    constructor(world, { rules = DEFAULT_VETERANCY_RULES } = {}) {
        this.world = world;
        this.entities = new Set();
        this.entityReferences = new WeakSet();
        this.requiredComponents = ["UnitComponent", "HealthComponent"];
        this.priority = 4.8;
        this.destroyed = false;
        this.rules = resolveVeterancyRules(rules);
        this.pendingAwards = new Map(); // attackerId -> total milli-XP
        if (world) world.veterancySystem = this;
    }

    shiftPosition() {}

    matchesEntity(entity) {
        return this.requiredComponents.every((componentName) => entity.hasComponent(componentName));
    }

    addEntity(entity) {
        if (this.destroyed || !entity || !entity.isValid?.()) return;
        if (this.matchesEntity(entity)) {
            this.entities.add(entity);
            this.entityReferences.add(entity);
            this.onEntityAdded(entity);
        }
    }

    removeEntity(entity) {
        if (this.entities.has(entity)) {
            this.entities.delete(entity);
            this.onEntityRemoved(entity);
        }
    }

    onEntityAdded() {}

    onEntityRemoved() {}

    /** Record combat damage/kill for delayed end-of-step XP promotion and combat timestamps. */
    recordDamage({ attackerId = null, attackerSide = null, target = null, damage = 0, maxHealth = 0, killed = false } = {}) {
        const simNow = this.world?.simTimeMs ?? 0;
        if (damage > 0 && target?.hasComponent?.("UnitComponent")) {
            target.getComponent("UnitComponent").lastCombatMs = simNow;
        }
        if (Number.isInteger(attackerId) && damage > 0) {
            const attacker = this.world?.getEntityById?.(attackerId);
            if (attacker?.hasComponent?.("UnitComponent")) {
                attacker.getComponent("UnitComponent").lastCombatMs = simNow;
            }
        }
        if (!Number.isInteger(attackerId) || attackerSide === null || !target || (damage <= 0 && !killed)) {
            return;
        }
        const targetSide = entitySideOf(target);
        if (!areSidesHostile(attackerSide, targetSide, this.world) || target.hasComponent?.("AnimalComponent")) {
            return;
        }
        const targetValue = entityVeterancyValue(target);
        if (targetValue <= 0) return;

        const targetMaxHp = maxHealth || target.getComponent?.("HealthComponent")?.maxHealth || 1;
        const award = computeCombatAwardMilliXp(
            { targetValue, damage, maxHealth: targetMaxHp, killed },
            this.rules
        );
        if (award <= 0) return;
        this.pendingAwards.set(attackerId, (this.pendingAwards.get(attackerId) || 0) + award);
    }

    /** Apply all queued XP awards in ascending entity id order. */
    flushAwards() {
        if (this.pendingAwards.size === 0) return;
        const ids = Array.from(this.pendingAwards.keys()).sort((a, b) => a - b);
        const queued = this.pendingAwards;
        this.pendingAwards = new Map();
        const emotionSystem = this.world?.emotionSystem ?? null;
        for (let i = 0; i < ids.length; i++) {
            const id = ids[i];
            const entity = this.world?.getEntityById?.(id);
            if (!entity) continue;
            awardEntityMilliXp(entity, queued.get(id), { rules: this.rules, emotionSystem });
        }
    }

    update(deltaTime = 0) {
        if (this.destroyed) return;
        const invalidEntities = [];
        for (const entity of this.entities) {
            if (!entity || !entity.isValid?.()) invalidEntities.push(entity);
        }
        for (const entity of invalidEntities) {
            this.removeEntity(entity);
        }

        this.flushAwards();

        const dtMs = Math.max(0, Math.round((Number(deltaTime) || 0) * 1000));
        if (dtMs <= 0) return;

        const simNow = this.world?.simTimeMs ?? 0;
        const delayMs = this.rules.outOfCombatDelayMs;
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const unit = entity.getComponent("UnitComponent");
            const health = entity.getComponent("HealthComponent");
            if (!unit || !health || health.isDead) continue;

            const rank = getEntityVeterancyRank(entity, this.rules);
            const mod = getRankModifiers(rank, this.rules);
            if (mod.selfHealPerSecond <= 0 || unit.inCrystalHazard || health.currentHealth >= health.maxHealth) {
                if (unit.selfHealCarryMilli) unit.selfHealCarryMilli = 0;
                continue;
            }
            const lastCombatMs = Number.isFinite(unit.lastCombatMs) ? unit.lastCombatMs : -Infinity;
            if (simNow - lastCombatMs < delayMs) {
                unit.selfHealCarryMilli = 0;
                continue;
            }
            unit.selfHealCarryMilli = Math.max(0, Math.trunc(Number(unit.selfHealCarryMilli) || 0))
                + mod.selfHealPerSecond * dtMs;
            const wholeHeal = Math.trunc(unit.selfHealCarryMilli / 1000);
            if (wholeHeal > 0) {
                unit.selfHealCarryMilli -= wholeHeal * 1000;
                health.heal(wholeHeal);
                if (health.currentHealth >= health.maxHealth) {
                    unit.selfHealCarryMilli = 0;
                }
            }
        }
    }

    destroy() {
        this.pendingAwards.clear();
        this.entities.clear();
        this.destroyed = true;
    }
}
