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
import { AnimalComponent, HarvesterComponent } from "../ResourceComponents.js";
import { AIR_STATES, AircraftComponent } from "../air/AirUnits.js";
import { TargetGrid } from "../combat/TargetGrid.js";
import { sideOf } from "../combat/targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { executeCommand } from "../../core/CommandSystem.js";
import { EmotionComponent } from "./EmotionComponent.js";
import {
    DEFAULT_EMOTION_RULES,
    applyEmotionEvents,
    canUnitPanic,
    computePanicLine,
    doesUnitFeel,
    isCouncilTentBuildingType,
    stepEmotionState
} from "./emotionDefaults.js";
import { choosePanicDestination, snapshotCurrentOrder } from "./panic.js";
import { hasFriendlyWallCommanderAura } from "../combat/specialistsAndHeroes.js";

/**
 * Simulates per-unit fear, anger, pride, loyalty, and panic deterministically
 * (EM02, EM04, EM05).
 *
 * Combat systems call `recordDamage(...)` during combat/projectile/volatility
 * resolution; queued events are expanded and applied once at end of turn sorted
 * by unit id so entity storage order never perturbs the simulation state.
 * Each unit thinks every `stepMs` (500 ms), staggered by its id, using
 * `TargetGrid` friend/enemy lookups (never an O(n^2) entity loop).
 */
export class EmotionSystem extends System {
    constructor(world, { rules = DEFAULT_EMOTION_RULES, tileSize = DEFAULT_TILE_SIZE, tileMap = null, matchState = null } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent, UnitComponent, HealthComponent, EmotionComponent];
        this.priority = 5;
        this.rules = rules && rules.bounds ? rules : DEFAULT_EMOTION_RULES;
        this.tileSize = tileSize;
        this.tileMap = tileMap;
        this.matchState = matchState;
        this.nextFoodCheckTimeMs = this.rules.loyalty?.zeroFoodIntervalMs ?? 10000;
        this.missionWonFactions = new Set();
        this.pendingEvents = new Map(); // entityId -> event[]
        this.pendingDeaths = []; // { deadId, side, x, y }
        if (world) world.emotionSystem = this;
    }

    /** Queue a hit, kill, friendly-fire, or friend-death event to be resolved at the end of this step. */
    recordDamage({ attackerId = null, attackerSide = null, target, damage = 0, maxHealth = 0, killed = false } = {}) {
        if (!target || damage <= 0) return;
        if (!killed) this.world.guardFatigue?.recordHit(target);

        if (!killed && target.hasComponent?.(EmotionComponent)) {
            const targetEmotion = target.getComponent(EmotionComponent);
            targetEmotion.repairLoyaltyEligible = true;
            targetEmotion.repairLoyaltyAwarded = false;
            const targetMax = Math.round(maxHealth || target.getComponent(HealthComponent)?.maxHealth || 1);
            this._pushEvent(target.id, {
                type: "hit",
                damage: Math.round(damage),
                maxHealth: Math.max(1, targetMax)
            });
            const targetSide = sideOf(target);
            if (attackerSide !== null && targetSide !== null && attackerSide === targetSide && attackerId !== target.id) {
                this._pushEvent(target.id, { type: "friendly_fire" });
            }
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

    /** Queue a repaired loyalty boost once per damaged/repaired episode (EM05). */
    recordRepaired(entity) {
        if (!entity?.hasComponent?.(EmotionComponent)) return false;
        const em = entity.getComponent(EmotionComponent);
        if (em.repairLoyaltyAwarded) return false;
        if (em.repairLoyaltyEligible) {
            em.repairLoyaltyEligible = false;
            em.repairLoyaltyAwarded = true;
            this._pushEvent(entity.id, { type: "repaired" });
            return true;
        }
        const hp = entity.getComponent(HealthComponent);
        if (hp && hp.currentHealth >= hp.maxHealth) {
            em.repairLoyaltyAwarded = true;
            this._pushEvent(entity.id, { type: "repaired" });
            return true;
        }
        return false;
    }

    /** Queue mission-won loyalty boost for every active feeling unit of `winningFaction` (EM05). */
    recordMissionWon(winningFaction) {
        if (!winningFaction || this.missionWonFactions.has(winningFaction)) return 0;
        this.missionWonFactions.add(winningFaction);
        let count = 0;
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            if (sideOf(entity) !== winningFaction) continue;
            if (!doesUnitFeel(entity, this.rules)) continue;
            this._pushEvent(entity.id, { type: "mission_won" });
            count++;
        }
        return count;
    }

    /** Queue HQ-lost loyalty penalty for every active feeling unit of `faction` (EM05). */
    recordHeadquartersLost(faction) {
        if (!faction) return 0;
        let count = 0;
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            if (sideOf(entity) !== faction) continue;
            if (!doesUnitFeel(entity, this.rules)) continue;
            this._pushEvent(entity.id, { type: "hq_lost" });
            count++;
        }
        return count;
    }

    /** Queue a veterancy rank-up boost (+loyalty and +resting pride per rank, EM03/U15). */
    recordRankGained(entity, ranks = 1) {
        const cleanRanks = Math.max(1, Math.trunc(Number(ranks) || 0));
        if (!entity?.hasComponent?.(EmotionComponent) || cleanRanks <= 0) return false;
        this._pushEvent(entity.id, { type: "rank_gained", ranks: cleanRanks });
        return true;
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

    _findPathfindingSystem() {
        for (const sys of this.world?.systems || []) {
            if (sys && typeof sys.calculateGroupMovement === "function") return sys;
        }
        return null;
    }

    _findAirUnitSystem() {
        for (const sys of this.world?.systems || []) {
            if (sys && typeof sys.orderMove === "function" && typeof sys.fireWeapon === "function") return sys;
        }
        return null;
    }

    _resolveTileMap() {
        if (this.tileMap) return this.tileMap;
        if (this.world?.tileMap) return this.world.tileMap;
        for (const sys of this.world?.systems || []) {
            if (sys?.tileMap && typeof sys.tileMap.isPassable === "function") return sys.tileMap;
        }
        return null;
    }

    _collectCouncilTents(rules) {
        if (!(rules.councilTent?.radiusTiles > 0)) return null;
        let tentsBySide = null;
        for (const other of this.world.entities) {
            if (!other || !other.active || other.destroyed) continue;
            const b = other.getComponent(BuildingComponent);
            const bt = other.getComponent(TransformComponent);
            if (!b || !bt || b.constructing || b.selling) continue;
            const bh = other.getComponent(HealthComponent);
            if (bh && (bh.isDead || bh.currentHealth <= 0)) continue;
            if (!isCouncilTentBuildingType(b.buildingType, rules)) continue;
            const bSide = b.playerId ?? b.faction;
            if (!bSide) continue;
            if (!tentsBySide) tentsBySide = new Map();
            let list = tentsBySide.get(bSide);
            if (!list) {
                list = [];
                tentsBySide.set(bSide, list);
            }
            list.push({ x: bt.x, y: bt.y });
        }
        return tentsBySide;
    }

    _isNearCouncilTent(side, tr, tentsBySide, radiusPx) {
        if (!tentsBySide || side === null || !tr || radiusPx <= 0) return false;
        const tents = tentsBySide.get(side);
        if (!tents) return false;
        for (let j = 0; j < tents.length; j++) {
            if (Math.hypot(tr.x - tents[j].x, tr.y - tents[j].y) <= radiusPx) {
                return true;
            }
        }
        return false;
    }

    _recoverFromPanic(entity, emotion, simNow, r) {
        emotion.panickingUntilMs = 0;
        emotion.cornered = false;
        emotion.coverTarget = null;
        emotion.fear = Math.min(emotion.fear, r.panic.recoveryFear);
        emotion.panicCooldownUntilMs = simNow + r.panic.cooldownMs;

        const orderToRun = emotion.savedOrder;
        emotion.savedOrder = null;
        if (orderToRun) {
            const pathfindingSystem = this._findPathfindingSystem();
            executeCommand(
                {
                    type: orderToRun.type,
                    tick: this.world.tick ?? 0,
                    playerId: sideOf(entity) ?? "",
                    seq: 0,
                    payload: orderToRun.payload
                },
                { world: this.world, pathfindingSystem }
            );
            const ac = entity.getComponent(AircraftComponent);
            if (ac && ac.kind !== "support-pass") {
                const p = orderToRun.payload || {};
                let tx = Number.isFinite(p.x) ? p.x : null;
                let ty = Number.isFinite(p.y) ? p.y : null;
                if (tx === null && p.targetId !== undefined) {
                    const targetEntity = this.world.getEntityById(p.targetId);
                    const tt = targetEntity?.getComponent?.(TransformComponent);
                    if (tt) {
                        tx = tt.x;
                        ty = tt.y;
                    }
                }
                if (tx !== null && ty !== null && (orderToRun.type === "move" || orderToRun.type === "attack")) {
                    this._findAirUnitSystem()?.orderMove(entity, tx, ty);
                }
            }
            return;
        }

        const harvester = entity.getComponent(HarvesterComponent);
        const movement = entity.getComponent(MovementComponent);
        if (harvester) {
            harvester.state = harvester.currentLoad > 0 ? "returning" : "seeking";
            movement?.stop();
            return;
        }
        if (movement) movement.stop();
    }

    update() {
        super.update();
        if (this.destroyed || !this.world) return;

        const simNow = Math.trunc(this.world.simTimeMs ?? 0);
        const r = this.rules;
        const stepMs = r.stepMs ?? 500;
        const tileSize = this.tileSize || DEFAULT_TILE_SIZE;
        const tileMap = this._resolveTileMap();
        const friendDiesPx = r.events.friendDiesRadiusTiles * tileSize;
        const friendPanicsPx = r.events.friendPanicsRadiusTiles * tileSize;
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

        feeling.sort((a, b) => a.id - b.id);

        // 1. Check panic recovery (time limit, reached cover, or aircraft docked).
        for (let i = 0; i < feeling.length; i++) {
            const entity = feeling[i];
            const emotion = entity.getComponent(EmotionComponent);
            if (emotion.panickingUntilMs <= 0) continue;

            const tr = entity.getComponent(TransformComponent);
            const movement = entity.getComponent(MovementComponent);
            const ac = entity.getComponent(AircraftComponent);
            let recovered = simNow >= emotion.panickingUntilMs;

            if (!recovered && ac && ac.kind !== "support-pass") {
                recovered = ac.state === AIR_STATES.REARMING || ac.state === AIR_STATES.PARKED;
            } else if (!recovered && !emotion.cornered && emotion.coverTarget && tr) {
                const arriveDist = Math.max(24, (movement?.arrivalDistance ?? 16) + tileSize * 0.5);
                if (Math.hypot(tr.x - emotion.coverTarget.x, tr.y - emotion.coverTarget.y) <= arriveDist) {
                    recovered = true;
                }
            }

            if (recovered) {
                this._recoverFromPanic(entity, emotion, simNow, r);
            } else if (!emotion.cornered && emotion.coverTarget && movement && !movement.isMoving) {
                movement.setTarget(emotion.coverTarget.x, emotion.coverTarget.y);
            }
        }

        let grid = needsGrid ? new TargetGrid(this.world.entities) : null;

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

        // 1b. Periodic zero-food loyalty check per faction (EM05).
        const zeroFoodIntervalMs = r.loyalty?.zeroFoodIntervalMs ?? 10000;
        if (this.matchState?.resources && simNow >= this.nextFoodCheckTimeMs) {
            this.nextFoodCheckTimeMs += zeroFoodIntervalMs;
            if (simNow >= this.nextFoodCheckTimeMs) {
                this.nextFoodCheckTimeMs = simNow + zeroFoodIntervalMs;
            }
            const starvingFactions = new Set();
            const factionKeys = Object.keys(this.matchState.resources).sort();
            for (let i = 0; i < factionKeys.length; i++) {
                const faction = factionKeys[i];
                const food = Math.trunc(Number(this.matchState.resources[faction]?.food ?? 1));
                if (food <= 0) starvingFactions.add(faction);
            }
            if (starvingFactions.size > 0) {
                for (let i = 0; i < feeling.length; i++) {
                    const entity = feeling[i];
                    const side = sideOf(entity);
                    if (side !== null && starvingFactions.has(side)) {
                        this._pushEvent(entity.id, { type: "zero_food" });
                    }
                }
            }
        }

        // 1c. Periodic near-HQ loyalty check (EM05), building HQ map lazily.
        const nearHqIntervalMs = r.loyalty?.nearHqIntervalMs ?? 10000;
        const nearHqRadiusPx = (r.loyalty?.nearHqRadiusTiles ?? 8) * tileSize;
        let hqsByFaction = null;
        for (let i = 0; i < feeling.length; i++) {
            const entity = feeling[i];
            const emotion = entity.getComponent(EmotionComponent);
            if (simNow < emotion.nextHqLoyaltyTimeMs) continue;
            emotion.nextHqLoyaltyTimeMs += nearHqIntervalMs;
            if (simNow >= emotion.nextHqLoyaltyTimeMs) {
                emotion.nextHqLoyaltyTimeMs = simNow + nearHqIntervalMs;
            }
            if (emotion.inTransport) continue;
            const side = sideOf(entity);
            const tr = entity.getComponent(TransformComponent);
            if (side === null || !tr) continue;
            if (hqsByFaction === null) {
                hqsByFaction = new Map();
                for (const other of this.world.entities) {
                    if (!other || !other.active || other.destroyed) continue;
                    const b = other.getComponent(BuildingComponent);
                    const bt = other.getComponent(TransformComponent);
                    if (!b || !bt || b.constructing || b.selling) continue;
                    if (!b.isHeadquarters && b.buildingType !== "hq") continue;
                    const bSide = b.playerId ?? b.faction;
                    if (!bSide) continue;
                    let list = hqsByFaction.get(bSide);
                    if (!list) {
                        list = [];
                        hqsByFaction.set(bSide, list);
                    }
                    list.push({ x: bt.x, y: bt.y });
                }
            }
            const hqs = hqsByFaction.get(side);
            if (!hqs) continue;
            for (let j = 0; j < hqs.length; j++) {
                if (Math.hypot(tr.x - hqs[j].x, tr.y - hqs[j].y) <= nearHqRadiusPx) {
                    this._pushEvent(entity.id, { type: "near_hq" });
                    break;
                }
            }
        }

        // 2. Apply queued events and 0.5 s ambient feeling updates.
        const councilTentRadiusPx = (r.councilTent?.radiusTiles ?? 0) * tileSize;
        const councilTentsBySide = feeling.length > 0 && councilTentRadiusPx > 0
            ? this._collectCouncilTents(r)
            : null;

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

                const nearCouncilTent = this._isNearCouncilTent(side, tr, councilTentsBySide, councilTentRadiusPx);
                const nearWallCommander = hasFriendlyWallCommanderAura(entity, this.world, tileSize);
                this._applyState(emotion, stepEmotionState(emotion, {
                    enemyHealth,
                    friendHealth,
                    calmFriends,
                    enemiesNear,
                    inTransport: emotion.inTransport,
                    nearCouncilTent,
                    nearWallCommander
                }, r));
            }
        }

        // 3. Trigger panic for eligible units above their loyalty panic line.
        const newlyPanicked = [];
        for (let i = 0; i < feeling.length; i++) {
            const entity = feeling[i];
            const emotion = entity.getComponent(EmotionComponent);
            if (emotion.panickingUntilMs > simNow) continue;
            if (simNow < emotion.panicCooldownUntilMs) continue;
            if (emotion.inTransport) continue;
            if (emotion.fear <= computePanicLine(emotion.loyalty, r)) continue; // what is near it can only raise the line
            const nearCouncilTent = this._isNearCouncilTent(
                sideOf(entity),
                entity.getComponent(TransformComponent),
                councilTentsBySide,
                councilTentRadiusPx
            );
            const nearWallCommander = hasFriendlyWallCommanderAura(entity, this.world, tileSize);
            if (emotion.fear <= computePanicLine(emotion.loyalty, r, { nearCouncilTent, nearWallCommander })) continue;
            if (!canUnitPanic(entity, r)) continue;

            const ac = entity.getComponent(AircraftComponent);
            if (ac && ac.kind === "support-pass") continue;

            if (!grid) grid = new TargetGrid(this.world.entities);
            if (!emotion.savedOrder) {
                emotion.savedOrder = snapshotCurrentOrder(entity);
            }

            const dest = choosePanicDestination(entity, {
                world: this.world,
                grid,
                tileMap,
                rules: r,
                tileSize,
                simNow
            });
            if (dest.ignore) continue;

            emotion.panickingUntilMs = simNow + r.panic.maxDurationMs;

            if (dest.aircraft && ac) {
                ac.state = AIR_STATES.RETURNING_TO_PAD;
                ac.targetX = null;
                ac.targetY = null;
                emotion.cornered = false;
                emotion.coverTarget = null;
            } else if (dest.cornered) {
                emotion.cornered = true;
                emotion.coverTarget = null;
                entity.getComponent(MovementComponent)?.stop();
            } else {
                emotion.cornered = false;
                emotion.coverTarget = { x: dest.x, y: dest.y };
                const combat = entity.getComponent(CombatComponent);
                if (combat) combat.target = null;
                entity.getComponent(CommandComponent)?.clearCommands();
                entity.getComponent(MovementComponent)?.setTarget(dest.x, dest.y);
            }

            const tr = entity.getComponent(TransformComponent);
            const side = sideOf(entity);
            if (tr && side !== null) {
                newlyPanicked.push({ id: entity.id, side, x: tr.x, y: tr.y });
            }
        }

        // 4. Newly panicked units frighten friends within 4 tiles once.
        if (newlyPanicked.length > 0 && grid) {
            for (let i = 0; i < newlyPanicked.length; i++) {
                const panicked = newlyPanicked[i];
                grid.forEachFriend(panicked.side, panicked.x, panicked.y, friendPanicsPx, (target) => {
                    const other = target.entity;
                    if (other.id === panicked.id || !other.active || other.destroyed) return;
                    const otherEmotion = other.getComponent(EmotionComponent);
                    if (!otherEmotion || otherEmotion.inTransport) return;
                    if (!doesUnitFeel(other, r)) return;
                    this._applyState(otherEmotion, applyEmotionEvents(otherEmotion, [{ type: "friend_panicked" }], r));
                });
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
