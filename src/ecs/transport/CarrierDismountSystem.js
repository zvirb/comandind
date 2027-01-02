/**
 * Troop carriers on patrol or as an escort let their soldiers out when they are of more use outside, and pick them up
 * again (U48).
 *
 * One outing is `TransportComponent.sortie`, plain data that saves keep:
 *   stopping -> turning -> out -> recall, or `back` for a carrier with nobody armed on board.
 * Its order stays as it is meanwhile: AISystem and EscortSystem leave a carrier with a sortie alone.
 */

import { AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { findFreeGround } from "../building/unitExit.js";
import { isArtilleryAttacker } from "../combat/artillerySpotting.js";
import { isBulletWeapon } from "../combat/closedHatches.js";
import { canChaseInStance, stanceOf } from "../combat/stances.js";
import { TargetGrid } from "../combat/TargetGrid.js";
import { hitOn, isAirTarget, sideOf } from "../combat/targeting.js";
import { turnStationaryHullToward } from "../combat/turretAndFlank.js";
import { isUnitPanicking } from "../emotion/panic.js";
import { classifyMarchRole } from "../formationMath.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { TransportComponent, bodiesAround, setDown } from "./UnitTransportSystem.js";

/** Distances in tiles, times in ms. */
const LOOK_STEPS = 3;
const SEE_TILES = 9; // enemies farther away don't matter
const HIDDEN_TILES = 8; // in woods or a gun building ahead
const AT_GUN_TILES = 10;
const COVER_TILES = 4;
const DOOR_TILES = 2.5; // the ground that soldiers step on is at most this far from the ramp
const PULL_BACK_TILES = 6;
const BEHIND_WITH_UNARMED_TILES = 4;
const LOW_HEALTH = 1 / 3;
const AT_GUN_SHARE = 0.1; // a shot that takes this much of its health comes from an anti-tank weapon
const STOPPING_MS = 2500;
const TURNING_MS = 1500;
const ALL_OUT_MS = 2700; // from the first to the last soldier
const QUIET_MS = 5000;
const NO_SHOT_MS = 15000; // nobody has had a target for so long: what is in sight can't be reached
const RECALL_MS = 20000;
const PAUSE_MS = 10000; // between two outings
const TRY_AGAIN_MS = 2000;
const HIT_MS = 5000;
const STUCK_MS = 4000;
const OTHERS_WAIT_MS = 90000;
const PATROL_TILES = 14;

/** Directions as [cosine, sine], straight on first and then to both sides. */
const TURNS = [0, 30, -30, 60, -60, 90, -90].map((angle) => [Math.cos, Math.sin].map((of) => Math.round(of(angle * Math.PI / 180) * 4096) / 4096));

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);
const between = (a, b) => length(a.x - b.x, a.y - b.y);
const isAlive = (entity) => Boolean(entity?.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead);
const isArmed = (soldier) => (soldier?.getComponent(CombatComponent)?.damage ?? 0) > 0;

export class CarrierDismountSystem extends System {
    constructor(world, { tileMap = null, unitDefs = null, getNav = null } = {}) {
        super(world);
        this.priority = 2.94; // before EscortSystem and PathfindingSystem
        this.requiredComponents = [TransportComponent, TransformComponent, MovementComponent];
        this.tileMap = tileMap;
        this.unitDefs = unitDefs;
        this.getNav = getNav ?? (() => this.world?.pathfindingSystem?.nav ?? null);
        if (world) world.carrierDismountSystem = this;
    }

    destroy() {
        if (this.world?.carrierDismountSystem === this) delete this.world.carrierDismountSystem;
        super.destroy();
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world?.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    get map() {
        return this.tileMap ?? this.world?.tileMap ?? null;
    }

    /** Landing craft, ships and helicopters have rules of their own. */
    static isCarrier(entity) {
        const movementClass = entity?.getComponent(MovementComponent)?.movementClass;
        return Boolean(entity?.hasComponent(TransportComponent)) && !entity.hasComponent("AircraftComponent")
            && movementClass !== undefined && movementClass !== "naval" && movementClass !== "air";
    }

    update(deltaTime) {
        const now = this.world.simTimeMs ?? 0;
        const isLook = (this.world.tick ?? 0) % LOOK_STEPS === 0;
        const carriers = [];
        for (const entity of this.entities) {
            if (!isAlive(entity)) continue;
            const { sortie, passengerIds, lateIds } = entity.getComponent(TransportComponent);
            if ((sortie || (isLook && (passengerIds.length > 0 || lateIds.length > 0))) && CarrierDismountSystem.isCarrier(entity)) carriers.push(entity);
        }
        if (carriers.length === 0) return;
        carriers.sort((a, b) => a.id - b.id);
        this.grid = null;
        this.fires = null;
        this.guarded = null;
        for (const carrier of carriers) {
            const transport = carrier.getComponent(TransportComponent);
            if (transport.sortie?.phase === "turning") this.turn(carrier, transport, now, deltaTime);
            if (!isLook) continue;
            transport.lateIds = transport.lateIds.filter((id) => this.comesTo(carrier, this.world.getEntityById(id)));
            if (transport.sortie) this.goOn(carrier, transport, now);
            else this.look(carrier, transport, now);
        }
    }

    // ------------------------------------------------------------ whether to let them out
    /** What a carrier does for its order, or null: only on patrol and as an escort does it act by itself. */
    dutyOf(carrier) {
        const ai = carrier.getComponent(AIComponent);
        const command = carrier.getComponent(CommandComponent)?.currentCommand ?? null;
        if (!ai || (command !== null && command !== "patrol" && command !== "guard")) return null;
        if (Array.isArray(ai.patrolLegs) && ai.patrolLegs.length >= 2 && command !== "guard") return "patrol";
        return Number.isInteger(ai.escortTargetId) ? "escort" : null;
    }

    isGuarded(carrier) {
        if (!this.guarded) {
            this.guarded = new Set();
            for (const entity of this.world.entities) {
                const id = entity.active ? entity.getComponent(AIComponent)?.escortTargetId : null;
                if (Number.isInteger(id)) this.guarded.add(id);
            }
        }
        return this.guarded.has(carrier.id);
    }

    look(carrier, transport, now) {
        const movement = carrier.getComponent(MovementComponent);
        const health = carrier.getComponent(HealthComponent);
        if (health) {
            if (transport.seenHealth !== null && health.currentHealth < transport.seenHealth) transport.hitMs = now;
            transport.seenHealth = health.currentHealth;
        }
        if (transport.letOut !== "auto" || transport.passengerIds.length === 0 || now < transport.nextSortieMs) return;
        const duty = this.dutyOf(carrier);
        if (!duty || !canChaseInStance(stanceOf(carrier)) || isUnitPanicking(carrier, now)) return;
        const here = at(carrier);
        if (!transport.stoodAt || between(here, transport.stoodAt) > this.tileSize / 2) transport.stoodAt = { x: here.x, y: here.y, ms: now };
        const enemies = this.enemiesAround(carrier, AT_GUN_TILES);
        if (enemies.length === 0 || this.isGuarded(carrier)) return;
        const armed = transport.passengerIds.map((id) => this.world.getEntityById(id)).filter(isArmed);
        const why = this.reasonToGetOut(carrier, transport, armed, enemies, now);
        if (!why) return;
        const threat = why.enemy;
        const sortie = {
            phase: "stopping", why: why.reason, sinceMs: now, startedMs: now, threatId: threat.id, threat: { x: at(threat).x, y: at(threat).y },
            goal: null, waiting: [], outIds: [], doorMs: now, seenMs: now, shotMs: now, wallId: why.reason === "blocked" ? threat.id : null
        };
        if (armed.length === 0) {
            sortie.phase = "back";
            transport.sortie = sortie;
            this.pullBack(carrier, sortie, PULL_BACK_TILES);
            this.callForHelp(carrier, threat, now);
            return;
        }
        if (!this.groundBehind(carrier, armed[0], sortie.threat)) {
            transport.nextSortieMs = now + TRY_AGAIN_MS;
            return;
        }
        sortie.waiting = armed.map(({ id }) => id);
        transport.sortie = sortie;
        const cover = this.coverFrom(carrier, sortie.threat);
        if (cover) {
            sortie.goal = cover;
            movement.setTarget(cover.x, cover.y);
        } else {
            movement.stop();
            sortie.phase = "turning";
        }
    }

    /** Enemies in sight that fight on the ground, nearest first. */
    enemiesAround(carrier, tiles) {
        const side = sideOf(carrier);
        const { x, y } = at(carrier);
        this.grid ??= new TargetGrid(this.world.entities);
        const found = [];
        this.grid.bestEnemy(side, x, y, tiles * this.tileSize, (enemy, distance) => {
            if (isAlive(enemy) && !isAirTarget(enemy) && (this.world.canSeeEntity?.(side, enemy) ?? true)) found.push({ enemy, distance });
            return Infinity;
        });
        return found.sort((a, b) => a.distance - b.distance || a.enemy.id - b.enemy.id);
    }

    isAimingAt(enemy, carrier, now) {
        if (enemy.getComponent(CombatComponent)?.target === carrier) return true;
        return (carrier.getComponent(CombatComponent)?.provokedBy ?? []).some(({ id, untilMs }) => id === enemy.id && untilMs - 10000 > now);
    }

    isAntiTankGun(enemy, carrier) {
        const combat = enemy.getComponent(CombatComponent);
        if (!combat || isBulletWeapon(combat.weapon)) return false;
        return hitOn(combat, carrier, 1, enemy) >= AT_GUN_SHARE * (carrier.getComponent(HealthComponent)?.maxHealth ?? Infinity);
    }

    /** Why the soldiers are of more use outside: `{ reason, enemy }`, or null. */
    reasonToGetOut(carrier, transport, armed, enemies, now) {
        const { tileSize } = this;
        // Artillery far behind the front is for somebody else
        const near = enemies.filter(({ enemy, distance }) => !(isArtilleryAttacker(enemy, tileSize) && distance > SEE_TILES * tileSize / 2));
        const fighters = near.filter(({ enemy }) => enemy.hasComponent(CombatComponent) || enemy.hasComponent(UnitComponent));
        if (fighters.length === 0) return this.blockedBy(carrier, transport, armed, near, now);
        const aiming = fighters.filter(({ enemy }) => this.isAimingAt(enemy, carrier, now));
        const gun = aiming.find(({ enemy }) => this.isAntiTankGun(enemy, carrier));
        if (gun) return { reason: "anti-tank", enemy: gun.enemy };
        const health = carrier.getComponent(HealthComponent);
        if (aiming.length > 0 && health && health.currentHealth <= health.maxHealth * LOW_HEALTH && transport.hitMs !== null && now - transport.hitMs < HIT_MS) {
            return { reason: "damaged", enemy: aiming[0].enemy };
        }
        if (armed.length === 0) return aiming.length > 0 ? { reason: "unarmed", enemy: aiming[0].enemy } : null;
        // Through firing slits everybody can shoot from inside, and rifles don't get through
        const canStayClosed = Boolean(this.defOf(carrier)?.firingSlits)
            && fighters.every(({ enemy }) => !enemy.hasComponent(CombatComponent) || isBulletWeapon(enemy.getComponent(CombatComponent).weapon));
        const isOneScout = fighters.length === 1 && classifyMarchRole(fighters[0].enemy, tileSize) === "scout";
        for (const { enemy, distance } of canStayClosed ? [] : fighters) {
            const reach = Math.max(0, ...armed.map((soldier) => soldier.getComponent(CombatComponent)).filter((combat) => hitOn(combat, enemy) > 0).map(({ range }) => range));
            if (reach === 0) continue;
            if (distance <= (isOneScout ? reach / 2 : reach)) return { reason: "contact", enemy };
            if (distance <= HIDDEN_TILES * tileSize && this.isHidden(enemy) && this.isAhead(carrier, enemy)) return { reason: "hidden", enemy };
        }
        return this.blockedBy(carrier, transport, armed, near, now);
    }

    defOf(entity) {
        const type = entity.getComponent(UnitComponent)?.unitType;
        return (this.unitDefs instanceof Map ? this.unitDefs.get(type) : this.unitDefs?.[type]) ?? null;
    }

    /** Somebody in the woods, or a gun in a building or a trench. */
    isHidden(enemy) {
        if (enemy.hasComponent(BuildingComponent)) return enemy.hasComponent(CombatComponent);
        return this.terrainAt(at(enemy)) === TERRAIN.TREES;
    }

    terrainAt({ x, y }) {
        const { map } = this;
        const [tx, ty] = [Math.floor(x / this.tileSize), Math.floor(y / this.tileSize)];
        return map?.inBounds(tx, ty) ? map.getTerrain(tx, ty) : null;
    }

    isAhead(carrier, enemy) {
        const movement = carrier.getComponent(MovementComponent);
        const next = movement.path?.[movement.pathIndex] ?? (movement.isMoving ? { x: movement.targetX, y: movement.targetY } : null);
        const here = at(carrier);
        const front = next && between(next, here) > 1 ? { x: next.x - here.x, y: next.y - here.y } : this.frontOf(carrier);
        return front.x * (at(enemy).x - here.x) + front.y * (at(enemy).y - here.y) > 0;
    }

    /** It hasn't got on for some seconds, and an enemy's wall or building is in front that the soldiers can pull down. */
    blockedBy(carrier, transport, armed, near, now) {
        if (now - (transport.stoodAt?.ms ?? now) < STUCK_MS || this.dutyOf(carrier) !== "patrol") return null;
        const blocker = near.find(({ enemy, distance }) => distance <= 2.5 * this.tileSize && enemy.hasComponent(BuildingComponent)
            && armed.some((soldier) => hitOn(soldier.getComponent(CombatComponent), enemy) > 0) && this.isAhead(carrier, enemy));
        return blocker ? { reason: "blocked", enemy: blocker.enemy } : null;
    }

    // ------------------------------------------------------------ where
    frontOf(entity) {
        const { rotation } = at(entity);
        return { x: Math.round(Math.cos(rotation) * 4096) / 4096, y: Math.round(Math.sin(rotation) * 4096) / 4096 };
    }

    canDrive(movement, from, to) {
        const paths = this.world.pathfindingSystem;
        if (paths?.nav) return paths.canDrive(movement, from, to);
        const { map } = this;
        return !map || (map.inBounds(Math.floor(to.x / this.tileSize), Math.floor(to.y / this.tileSize))
            && map.isPassable(Math.floor(to.x / this.tileSize), Math.floor(to.y / this.tileSize), movement.movementClass));
    }

    /** Fire or gas at a place, where nobody is sent. */
    isDeadly({ x, y }) {
        const { tileSize } = this;
        for (const cloud of this.world.superweaponSystem?.activeClouds ?? []) {
            if (length(cloud.x - x, cloud.y - y) <= cloud.radiusPx + tileSize) return true;
        }
        if (!this.fires) {
            this.fires = [];
            for (const entity of this.world.entities) {
                if (!entity.active) continue;
                const oil = entity.getComponent("OilFireComponent");
                if (oil) this.fires.push({ ...pointOf(entity), r: (oil.radius + 0.5) * tileSize });
                else if (entity.getComponent("BuildingFireComponent")?.onFire) this.fires.push({ ...pointOf(entity), r: 2 * tileSize });
            }
        }
        return this.fires.some((fire) => length(fire.x - x, fire.y - y) <= fire.r);
    }

    /** The nearest place within reach that has woods, rock or a building between it and the enemy. Null to stay here. */
    coverFrom(carrier, threat) {
        const { tileSize, map } = this;
        if (!map) return null;
        const here = at(carrier);
        const movement = carrier.getComponent(MovementComponent);
        const isCovered = (spot) => {
            const far = between(threat, spot) || 1;
            return [1.2, 2.2].some((step) => {
                const x = spot.x + (threat.x - spot.x) / far * step * tileSize;
                const y = spot.y + (threat.y - spot.y) / far * step * tileSize;
                const [tx, ty] = [Math.floor(x / tileSize), Math.floor(y / tileSize)];
                if (far < (step + 1) * tileSize || !map.inBounds(tx, ty)) return false;
                const terrain = map.getTerrain(tx, ty);
                return terrain === TERRAIN.TREES || terrain === TERRAIN.CLIFF || Boolean(map.getBuildingAt?.(tx, ty));
            });
        };
        if (isCovered(here)) return null;
        let best = null;
        for (let dy = -COVER_TILES; dy <= COVER_TILES; dy++) {
            for (let dx = -COVER_TILES; dx <= COVER_TILES; dx++) {
                const spot = { x: here.x + dx * tileSize, y: here.y + dy * tileSize };
                const way = length(dx, dy);
                if (way === 0 || way > COVER_TILES || (best && way >= best.way)) continue;
                if (between(spot, threat) < between(here, threat) - tileSize) continue;
                if (!isCovered(spot) || !this.canDrive(movement, here, spot) || this.isDeadly(spot)) continue;
                best = { way, spot };
            }
        }
        return best?.spot ?? null;
    }

    /** Free ground at the ramp for a soldier to step on, or null. */
    groundBehind(carrier, soldier, threat, taken = bodiesAround(this.world, carrier, this.tileSize)) {
        const { tileSize } = this;
        const here = at(carrier);
        const movement = carrier.getComponent(MovementComponent);
        // Once it has turned to the enemy, the ramp is on the other side
        const far = between(threat, here) || 1;
        const front = { x: (threat.x - here.x) / far, y: (threat.y - here.y) / far };
        const own = bodyRadius(movement, tileSize);
        const ramp = { x: here.x - front.x * (own + tileSize * 0.6), y: here.y - front.y * (own + tileSize * 0.6) };
        const all = [...taken, { x: here.x, y: here.y, r: own * 0.9 }];
        const nav = this.getNav();
        const walk = soldier.getComponent(MovementComponent);
        const spot = nav && walk ? findFreeGround({ nav, movement: walk, x: ramp.x, y: ramp.y, taken: all }) : ramp;
        return spot && between(spot, ramp) <= DOOR_TILES * tileSize && !this.isDeadly(spot) ? spot : null;
    }

    pullBack(carrier, sortie, tiles) {
        const { tileSize } = this;
        const here = at(carrier);
        const movement = carrier.getComponent(MovementComponent);
        const far = between(sortie.threat, here) || 1;
        const [ax, ay] = [(here.x - sortie.threat.x) / far, (here.y - sortie.threat.y) / far];
        for (let way = tiles; way >= 1.5; way -= 1.5) {
            for (const [c, s] of TURNS) {
                const spot = { x: here.x + (ax * c - ay * s) * way * tileSize, y: here.y + (ax * s + ay * c) * way * tileSize };
                if (!this.canDrive(movement, here, spot) || this.isDeadly(spot)) continue;
                sortie.goal = spot;
                movement.setTarget(spot.x, spot.y);
                return true;
            }
        }
        return false;
    }

    callForHelp(carrier, threat, now) {
        const danger = this.world.workDangerSystem;
        if (!danger) return;
        const armed = [...this.world.entities].filter((entity) => isAlive(entity) && entity.hasComponent(CombatComponent)).sort((a, b) => a.id - b.id);
        danger.callGuards(carrier, threat, armed, now);
    }

    // ------------------------------------------------------------ an outing, step by step
    enter(sortie, phase, now) {
        sortie.phase = phase;
        sortie.sinceMs = now;
    }

    turn(carrier, transport, now, deltaTime) {
        const { sortie } = transport;
        const here = at(carrier);
        const front = this.frontOf(carrier);
        const far = between(sortie.threat, here) || 1;
        const isTurned = (front.x * (sortie.threat.x - here.x) + front.y * (sortie.threat.y - here.y)) / far > 0.94;
        if (isTurned || now - sortie.sinceMs >= TURNING_MS) {
            this.enter(sortie, "out", now);
            sortie.doorMs = now;
            return;
        }
        turnStationaryHullToward(carrier.getComponent(MovementComponent), here, Math.atan2(sortie.threat.y - here.y, sortie.threat.x - here.x), deltaTime);
    }

    goOn(carrier, transport, now) {
        const { sortie } = transport;
        const movement = carrier.getComponent(MovementComponent);
        if (!this.dutyOf(carrier)) {
            this.end(transport, now);
            return;
        }
        this.haveOthersWait(carrier, sortie, now);
        sortie.outIds = sortie.outIds.filter((id) => this.isStillOut(carrier, sortie, this.world.getEntityById(id)));
        const enemies = this.enemiesAround(carrier, SEE_TILES).filter(({ enemy }) => enemy.hasComponent(CombatComponent) || enemy.id === sortie.wallId);
        const threat = this.world.getEntityById(sortie.threatId);
        if (!isAlive(threat) && enemies.length > 0) sortie.threatId = enemies[0].enemy.id;
        if (isAlive(threat) && enemies.some(({ enemy }) => enemy === threat)) sortie.threat = pointOf(threat);
        const soldiers = sortie.outIds.map((id) => this.world.getEntityById(id));
        const isShooting = [carrier, ...soldiers].some((entity) => entity.getComponent(CombatComponent)?.target?.active);
        if (isShooting) sortie.shotMs = now;
        if (isShooting || enemies.length > 0) sortie.seenMs = now;

        if (sortie.phase === "stopping") {
            if (movement.isMoving && now - sortie.sinceMs < STOPPING_MS) return;
            movement.stop();
            this.enter(sortie, "turning", now);
        } else if (sortie.phase === "back") {
            if (now - sortie.seenMs >= QUIET_MS || now - sortie.startedMs >= 2 * RECALL_MS) this.end(transport, now);
            else if (!movement.isMoving && enemies.some(({ enemy }) => this.isAimingAt(enemy, carrier, now))) this.pullBack(carrier, sortie, PULL_BACK_TILES);
        } else if (sortie.phase === "out") {
            this.openDoor(carrier, transport, now);
            if (sortie.waiting.length > 0) return;
            if (sortie.outIds.length === 0) {
                // All of them fell: whoever is still on board gets away from here
                this.enter(sortie, "back", now);
                sortie.startedMs = now;
                this.pullBack(carrier, sortie, PULL_BACK_TILES);
                return;
            }
            if (transport.letOut === "stay" || now - sortie.seenMs >= QUIET_MS || now - sortie.shotMs >= NO_SHOT_MS) this.recall(carrier, sortie, now);
            else this.keepBehind(carrier, transport, sortie, enemies, now);
        } else if (sortie.phase === "recall") {
            // Attacked on the way back in: whoever is still outside fights on
            if (transport.letOut !== "stay" && isShooting && now - sortie.sinceMs > 1000 && soldiers.some((soldier) => soldier.getComponent(CombatComponent)?.target?.active) && enemies.length > 0 && now - sortie.startedMs < OTHERS_WAIT_MS) {
                for (const soldier of soldiers) {
                    soldier.getComponent(CommandComponent)?.clearCommands();
                    this.standAt(soldier, pointOf(soldier));
                }
                this.enter(sortie, "out", now);
                sortie.shotMs = now;
                movement.stop();
            } else if (soldiers.length === 0 || now - sortie.sinceMs >= RECALL_MS) {
                transport.lateIds.push(...sortie.outIds);
                this.end(transport, now);
                movement.stop();
            }
        }
    }

    openDoor(carrier, transport, now) {
        const { sortie } = transport;
        const taken = sortie.waiting.length > 0 && now >= sortie.doorMs ? bodiesAround(this.world, carrier, this.tileSize) : null;
        const pause = Math.min(500, ALL_OUT_MS / (sortie.waiting.length + sortie.outIds.length || 1));
        while (sortie.waiting.length > 0 && now >= sortie.doorMs) {
            sortie.doorMs += pause;
            const soldier = this.world.getEntityById(sortie.waiting.shift());
            if (!soldier || !transport.passengerIds.includes(soldier.id)) continue;
            const spot = this.groundBehind(carrier, soldier, sortie.threat, taken);
            if (!spot) continue; // it keeps its seat
            transport.passengerIds = transport.passengerIds.filter((id) => id !== soldier.id);
            setDown(this.world, soldier, spot);
            taken.push({ ...spot, r: bodyRadius(soldier.getComponent(MovementComponent), this.tileSize) });
            this.spread(carrier, soldier, sortie, spot);
            sortie.outIds.push(soldier.id);
        }
    }

    /** To the left and the right of the carrier in turn, a little ahead of it. */
    spread(carrier, soldier, sortie, spot) {
        const { tileSize } = this;
        const here = at(carrier);
        const far = between(sortie.threat, here) || 1;
        const front = { x: (sortie.threat.x - here.x) / far, y: (sortie.threat.y - here.y) / far };
        const i = sortie.outIds.length;
        const aside = (i % 2 ? 1 : -1) * (1.3 + Math.floor(i / 2) * 1.1) * tileSize;
        const movement = soldier.getComponent(MovementComponent);
        const place = [1, 0].map((ahead) => ({ x: here.x + front.x * ahead * tileSize - front.y * aside, y: here.y + front.y * ahead * tileSize + front.x * aside }))
            .find((point) => this.canDrive(movement, point, point) && !this.isDeadly(point)) ?? spot;
        soldier.getComponent(CommandComponent)?.clearCommands();
        this.standAt(soldier, place);
        movement.setTarget(place.x, place.y);
        if (sortie.wallId !== null && hitOn(soldier.getComponent(CombatComponent), this.world.getEntityById(sortie.wallId)) > 0) {
            soldier.getComponent(CommandComponent)?.issueCommand("attack", { targetId: sortie.wallId });
        }
    }

    standAt(soldier, place) {
        const ai = soldier.getComponent(AIComponent);
        if (!ai) return;
        Object.assign(ai, { behaviorType: "guard", isOnOrders: false, trailId: null, escortTargetId: null, patrolLegs: null });
        ai.setPost(place);
    }

    /** With unarmed people on board it keeps well behind, and from an anti-tank weapon it drives away. */
    keepBehind(carrier, transport, sortie, enemies, now) {
        const movement = carrier.getComponent(MovementComponent);
        if (movement.isMoving) return;
        const gun = enemies.find(({ enemy }) => this.isAntiTankGun(enemy, carrier) && this.isAimingAt(enemy, carrier, now));
        if (gun) {
            const reach = gun.enemy.getComponent(CombatComponent).range + 1.5 * this.tileSize - gun.distance;
            if (reach > 0) {
                sortie.threat = pointOf(gun.enemy);
                this.pullBack(carrier, sortie, Math.max(1.5, reach / this.tileSize));
            }
        } else if (transport.passengerIds.length > 0 && !sortie.keepsBack) {
            sortie.keepsBack = true;
            this.pullBack(carrier, sortie, BEHIND_WITH_UNARMED_TILES);
        }
    }

    recall(carrier, sortie, now) {
        this.enter(sortie, "recall", now);
        const soldiers = sortie.outIds.map((id) => this.world.getEntityById(id)).filter(Boolean);
        for (const soldier of soldiers) {
            const ai = soldier.getComponent(AIComponent);
            if (ai) Object.assign(ai, { behaviorType: "guard", isOnOrders: true, trailId: null });
            soldier.getComponent(CommandComponent)?.issueCommand("load_transport", { targetId: carrier.id });
            soldier.getComponent(MovementComponent)?.setTarget(at(carrier).x, at(carrier).y);
        }
        if (soldiers.length === 0) return;
        // It meets them half way when they are far off
        const middle = {
            x: soldiers.reduce((sum, soldier) => sum + at(soldier).x, 0) / soldiers.length,
            y: soldiers.reduce((sum, soldier) => sum + at(soldier).y, 0) / soldiers.length
        };
        const far = between(middle, at(carrier));
        const movement = carrier.getComponent(MovementComponent);
        if (far > 3 * this.tileSize && !this.isDeadly(middle)) {
            const share = 1 - 1.5 * this.tileSize / far;
            const meet = { x: at(carrier).x + (middle.x - at(carrier).x) * share, y: at(carrier).y + (middle.y - at(carrier).y) * share };
            if (this.canDrive(movement, meet, meet)) movement.setTarget(meet.x, meet.y);
        }
    }

    /** One that was let out and has no other order since. */
    isStillOut(carrier, sortie, soldier) {
        if (!isAlive(soldier) || sideOf(soldier) !== sideOf(carrier) || (soldier.getComponent(UnitComponent).embarkedInId ?? null) !== null) return false;
        const command = soldier.getComponent(CommandComponent);
        if (!command?.currentCommand) return true;
        const targetId = command.commandTarget?.targetId;
        return (command.currentCommand === "load_transport" && targetId === carrier.id)
            || (command.currentCommand === "attack" && sortie.wallId !== null && targetId === sortie.wallId);
    }

    comesTo(carrier, soldier) {
        if (!isAlive(soldier) || (soldier.getComponent(UnitComponent).embarkedInId ?? null) !== null) return false;
        const command = soldier.getComponent(CommandComponent);
        return command?.currentCommand === "load_transport" && command.commandTarget?.targetId === carrier.id;
    }

    end(transport, now) {
        transport.sortie = null;
        transport.stoodAt = null;
        transport.nextSortieMs = now + PAUSE_MS;
    }

    /** The others of its patrol stand until its soldiers are back in. */
    haveOthersWait(carrier, sortie, now) {
        const legs = carrier.getComponent(AIComponent).patrolLegs;
        if (!legs || sortie.phase === "back" || now - sortie.startedMs > OTHERS_WAIT_MS) return;
        const last = legs[legs.length - 1];
        for (const entity of this.world.entities) {
            if (entity === carrier || !entity.active) continue;
            const ai = entity.getComponent(AIComponent);
            const end = ai?.patrolLegs?.[ai.patrolLegs.length - 1];
            if (!end || end.x !== last.x || end.y !== last.y || sideOf(entity) !== sideOf(carrier)) continue;
            if (between(at(entity), at(carrier)) <= PATROL_TILES * this.tileSize) ai.patrolWaitUntil = now + 500;
        }
    }

    // ------------------------------------------------------------ what ends it
    /** An order of the player, or soldiers let out by hand: nobody is called back any more. */
    orderGiven(entity) {
        const transport = entity.getComponent(TransportComponent);
        if (!transport) {
            for (const carrier of this.entities) {
                const own = carrier.getComponent(TransportComponent);
                own.lateIds = own.lateIds.filter((id) => id !== entity.id);
                if (own.sortie) own.sortie.outIds = own.sortie.outIds.filter((id) => id !== entity.id);
            }
            return;
        }
        for (const id of [...(transport.sortie?.outIds ?? []), ...transport.lateIds]) {
            const soldier = this.world.getEntityById(id);
            if (!this.comesTo(entity, soldier)) continue;
            soldier.getComponent(CommandComponent).clearCommands();
            soldier.getComponent(MovementComponent)?.stop();
            this.standAt(soldier, pointOf(soldier));
        }
        transport.lateIds = [];
        if (transport.sortie) this.end(transport, this.world.simTimeMs ?? 0);
    }

    /** Without their carrier the soldiers outside go on with its order on foot. */
    carrierLost(carrier) {
        const transport = carrier.getComponent(TransportComponent);
        const ids = [...new Set([...(transport?.sortie?.outIds ?? []), ...(transport?.lateIds ?? [])])];
        if (ids.length === 0) return;
        const ai = carrier.getComponent(AIComponent);
        const duty = this.dutyOf(carrier);
        transport.sortie = null;
        transport.lateIds = [];
        for (const id of ids) {
            const soldier = this.world.getEntityById(id);
            const own = soldier?.getComponent(AIComponent);
            const command = soldier?.getComponent(CommandComponent);
            if (!isAlive(soldier) || !own || !command) continue;
            if (command.currentCommand && !(command.currentCommand === "load_transport" && command.commandTarget?.targetId === carrier.id)) continue;
            this.standAt(soldier, pointOf(soldier));
            if (duty === "patrol") {
                Object.assign(own, { behaviorType: "patrol", patrolLegs: ai.patrolLegs.map((leg) => ({ ...leg })), patrolIndex: ai.patrolIndex, patrolDirection: ai.patrolDirection, patrolIsOpen: ai.patrolIsOpen });
                command.issueCommand("patrol", { ...ai.patrolLegs[ai.patrolIndex] });
            } else if (duty === "escort") {
                own.escortTargetId = ai.escortTargetId;
                command.issueCommand("guard", { targetId: ai.escortTargetId });
            } else command.clearCommands();
        }
    }
}

function pointOf(entity) {
    const { x, y } = at(entity);
    return { x, y };
}
