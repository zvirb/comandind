import { System } from "../System.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { AnimalComponent } from "../ResourceComponents.js";
import { TargetGrid } from "../combat/TargetGrid.js";
import { sideOf } from "../combat/targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { EmotionComponent } from "./EmotionComponent.js";
import {
    DEFAULT_EMOTION_RULES,
    applyEmotionEvents,
    doesUnitFeel,
    stepEmotionState
} from "./emotionRules.js";

/**
 * Simulates per-unit fear, anger, pride, and loyalty deterministically (EM02).
 *
 * Combat systems call `recordDamage(...)` during combat/projectile/volatility
 * resolution; queued events are expanded and applied once at end of turn sorted
 * by unit id so entity storage order never perturbs the simulation state.
 * Each unit thinks every `stepMs` (500 ms), staggered by its id, using
 * `TargetGrid` friend/enemy lookups (never an O(n^2) entity loop).
 */
export class EmotionSystem extends System {
    constructor(world, { rules = DEFAULT_EMOTION_RULES, tileSize = DEFAULT_TILE_SIZE } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent, UnitComponent, HealthComponent, EmotionComponent];
        this.priority = 5;
        this.rules = rules && rules.bounds ? rules : DEFAULT_EMOTION_RULES;
        this.tileSize = tileSize;
        this.pendingEvents = new Map(); // entityId -> event[]
        this.pendingDeaths = []; // { deadId, side, x, y }
        if (world) world.emotionSystem = this;
    }

    /** Queue a hit, kill, or friend-death event to be resolved at the end of this step. */
    recordDamage({ attackerId = null, attackerSide = null, target, damage = 0, maxHealth = 0, killed = false } = {}) {
        if (!target || damage <= 0) return;

        if (!killed && target.hasComponent?.(EmotionComponent)) {
            const targetMax = Math.round(maxHealth || target.getComponent(HealthComponent)?.maxHealth || 1);
            this._pushEvent(target.id, {
                type: "hit",
                damage: Math.round(damage),
                maxHealth: Math.max(1, targetMax)
            });
        }

        if (killed && Number.isInteger(attackerId) && attackerSide !== null) {
            const targetSide = sideOf(target);
            if (targetSide !== null && targetSide !== attackerSide && !target.hasComponent?.(AnimalComponent)) {
                this._pushEvent(attackerId, { type: "own_kill" });
            }
        }

        if (killed && target.hasComponent?.(UnitComponent)) {
            const deadSide = sideOf(target);
            const tr = target.getComponent(TransformComponent);
            if (deadSide !== null && tr) {
                this.pendingDeaths.push({ deadId: target.id, side: deadSide, x: tr.x, y: tr.y });
            }
        }
    }

    _pushEvent(entityId, event) {
        let list = this.pendingEvents.get(entityId);
        if (!list) {
            list = [];
            this.pendingEvents.set(entityId, list);
        }
        list.push(event);
    }

    _applyState(emotion, next) {
        emotion.fear = next.fear;
        emotion.anger = next.anger;
        emotion.pride = next.pride;
        emotion.loyalty = next.loyalty;
        emotion.rank = next.rank;
        emotion.nervePercent = next.nervePercent;
    }

    update() {
        super.update();
        if (this.destroyed || !this.world) return;

        const simNow = Math.trunc(this.world.simTimeMs ?? 0);
        const r = this.rules;
        const stepMs = r.stepMs ?? 500;
        const tileSize = this.tileSize || DEFAULT_TILE_SIZE;
        const friendDiesPx = r.events.friendDiesRadiusTiles * tileSize;
        const outnumberedPx = r.step.outnumberedRadiusTiles * tileSize;
        const calmFriendsPx = r.step.calmFriendsRadiusTiles * tileSize;
        const enemyNearPx = r.step.enemyNearRadiusTiles * tileSize;
        const queryPx = Math.max(outnumberedPx, calmFriendsPx, enemyNearPx);
        const maxCalmCount = r.step.calmFriendsMaxCount;
        const shakenFear = r.thresholds.shakenFear;

        const feeling = [];
        let needsGrid = this.pendingDeaths.length > 0;
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            if (!doesUnitFeel(entity, r)) continue;
            const emotion = entity.getComponent(EmotionComponent);
            if (!emotion) continue;
            feeling.push(entity);
            if (!needsGrid && simNow >= emotion.nextThinkTimeMs) {
                needsGrid = true;
            }
        }

        const grid = needsGrid ? new TargetGrid(this.world.entities) : null;

        if (grid && this.pendingDeaths.length > 0) {
            for (let i = 0; i < this.pendingDeaths.length; i++) {
                const death = this.pendingDeaths[i];
                grid.forEachFriend(death.side, death.x, death.y, friendDiesPx, (target) => {
                    const other = target.entity;
                    if (other.id === death.deadId || !other.active || other.destroyed) return;
                    const otherEmotion = other.getComponent(EmotionComponent);
                    if (!otherEmotion || otherEmotion.inTransport) return;
                    if (!doesUnitFeel(other, r)) return;
                    this._pushEvent(other.id, { type: "friend_died" });
                });
            }
        }

        feeling.sort((a, b) => a.id - b.id);

        for (let i = 0; i < feeling.length; i++) {
            const entity = feeling[i];
            const emotion = entity.getComponent(EmotionComponent);
            const events = this.pendingEvents.get(entity.id);
            if (events && events.length > 0) {
                this._applyState(emotion, applyEmotionEvents(emotion, events, r));
            }

            if (simNow >= emotion.nextThinkTimeMs) {
                emotion.nextThinkTimeMs += stepMs;
                if (simNow - emotion.nextThinkTimeMs > stepMs) {
                    emotion.nextThinkTimeMs = simNow + stepMs;
                }

                if (emotion.inTransport && r.eligibility.pauseInTransport) {
                    continue;
                }

                const tr = entity.getComponent(TransformComponent);
                const selfHealth = entity.getComponent(HealthComponent);
                const side = sideOf(entity);
                let friendHealth = Math.max(0, Math.trunc(selfHealth?.currentHealth ?? 0));
                let enemyHealth = 0;
                let calmFriends = 0;
                let enemiesNear = false;

                if (grid && tr && side !== null) {
                    grid.forEachFriend(side, tr.x, tr.y, queryPx, (target, distance) => {
                        const other = target.entity;
                        if (other.id === entity.id || !other.active) return;
                        if (distance <= outnumberedPx) {
                            const h = other.getComponent(HealthComponent);
                            if (h && !h.isDead) friendHealth += Math.max(0, Math.trunc(h.currentHealth));
                        }
                        if (calmFriends < maxCalmCount && distance <= calmFriendsPx) {
                            const oe = other.getComponent(EmotionComponent);
                            if (oe && !oe.inTransport && oe.panickingUntilMs <= simNow && oe.fear < shakenFear) {
                                calmFriends++;
                            }
                        }
                    });

                    grid.forEachEnemy(side, tr.x, tr.y, queryPx, (target, distance) => {
                        const other = target.entity;
                        if (!other.active) return;
                        if (distance <= enemyNearPx) enemiesNear = true;
                        if (distance <= outnumberedPx) {
                            const h = other.getComponent(HealthComponent);
                            if (h && !h.isDead) enemyHealth += Math.max(0, Math.trunc(h.currentHealth));
                        }
                    });
                }

                this._applyState(emotion, stepEmotionState(emotion, {
                    enemyHealth,
                    friendHealth,
                    calmFriends,
                    enemiesNear,
                    inTransport: emotion.inTransport
                }, r));
            }
        }

        this.pendingEvents.clear();
        this.pendingDeaths.length = 0;
    }

    destroy() {
        if (this.world?.emotionSystem === this) {
            this.world.emotionSystem = null;
        }
        this.pendingEvents.clear();
        this.pendingDeaths.length = 0;
        super.destroy();
    }
}
