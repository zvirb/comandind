/**
 * Buried mines & minefields: lay, detect, trigger, clear and friendly avoidance (AB05).
 *
 *   - NALF Saboteur lays single hidden mines (`LAY_MINE`); the 1x1 `minefield`
 *     building holds 3 buried charges.
 *   - Buried mines stay hidden from enemies without a mine detector
 *     (`StealthSystem`: UNCC `field-engineer` & `breaching-tank`, GEC
 *     `survey-engineer` & `rangefinder-car`).
 *   - Detonates ONLY under enemy ground vehicles (never infantry, aircraft,
 *     naval units, own/allied units, or a `breaching-tank` clearing with its
 *     dozer blade).
 *   - `breaching-tank` plows mines safely within 1.4 tiles; `field-engineer` and
 *     `survey-engineer` disarm detected mines safely without detonation.
 *   - Own/allied ground units route around friendly mines automatically; enemy
 *     ground units route around enemy mines only once detected by a detector.
 *   - A blast is a warning to the whole side (U59): a sign stands there, its
 *     vehicles go round the place unless that is more than twice as long, and a
 *     lane that engineers have cleared leads through it. The sign goes once
 *     somebody who finds mines has looked and there are none left.
 *
 * Pure deterministic ECS logic: no DOM, PIXI, Math.random, or structuredClone.
 */

import { System } from "../System.js";
import {
    BuildingComponent,
    CommandComponent,
    Component,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { applyExplosionGroundMark } from "../../map/shelledAndBurntGround.js";
import { areSidesEnemies, sideOf } from "./targeting.js";

export const DEFAULT_MINE_RULES = Object.freeze({
    saboteurLayCooldownMs: 12000,
    saboteurLayReachTiles: 0.85,
    singleMineDamage: 140,
    singleMineBlastRadiusTiles: 0.85,
    singleMineTriggerRadiusTiles: 0.65,
    singleMineHealth: 45,
    minefieldCharges: 3,
    minefieldDamage: 140,
    minefieldBlastRadiusTiles: 1.0,
    minefieldTriggerRadiusTiles: 0.75,
    minefieldHealth: 90,
    retriggerCooldownMs: 400,
    disarmReachTiles: 1.35,
    disarmRequiredMs: 1500,
    autoDisarmScanTiles: 2.5,
    breachingClearRadiusTiles: 1.4,
    avoidRadiusTiles: 1.15,
    signRadiusTiles: 2.5,
    signGrowsTiles: 1.25, // for each other sign within fieldTiles, up to signMostTiles
    signMostTiles: 5.5,
    fieldTiles: 7,
    signsApartTiles: 1.5,
    signDetourTiles: 20, // a way round this much longer is always fine
    signLookTiles: 1, // this near to the sign somebody who finds mines has seen all around it
    laneTiles: 1.6
});

const NONE = Object.freeze([]);
/** A sign is looked at once a second. */
const SIGN_STEPS = 15;
const TRAIL_STEP_TILES = 0.75;
const TRAIL_GAP_TILES = 3;
const TRAIL_MOST = 10;

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return !hp || !hp.isDead;
}

/**
 * Plain JSON-serialisable mine state attached to single mines and `minefield` buildings.
 */
export class MinefieldComponent extends Component {
    constructor({
        kind = "minefield",
        chargesRemaining = kind === "single-mine" ? 1 : DEFAULT_MINE_RULES.minefieldCharges,
        maxCharges = kind === "single-mine" ? 1 : DEFAULT_MINE_RULES.minefieldCharges,
        blastDamage = DEFAULT_MINE_RULES.minefieldDamage,
        blastRadiusTiles = kind === "single-mine"
            ? DEFAULT_MINE_RULES.singleMineBlastRadiusTiles
            : DEFAULT_MINE_RULES.minefieldBlastRadiusTiles,
        triggerRadiusTiles = kind === "single-mine"
            ? DEFAULT_MINE_RULES.singleMineTriggerRadiusTiles
            : DEFAULT_MINE_RULES.minefieldTriggerRadiusTiles,
        lastTriggeredAtMs = -10000,
        disarmProgressMs = 0,
        disarmRequiredMs = DEFAULT_MINE_RULES.disarmRequiredMs
    } = {}) {
        super();
        this.kind = kind === "single-mine" ? "single-mine" : "minefield";
        this.maxCharges = Math.max(1, Math.round(Number(maxCharges) || 1));
        this.chargesRemaining = Math.max(0, Math.min(this.maxCharges, Math.round(Number(chargesRemaining) || 0)));
        this.blastDamage = Math.max(1, Math.round(Number(blastDamage) || DEFAULT_MINE_RULES.minefieldDamage));
        this.blastRadiusTiles = Number(blastRadiusTiles) > 0
            ? Number(blastRadiusTiles)
            : DEFAULT_MINE_RULES.minefieldBlastRadiusTiles;
        this.triggerRadiusTiles = Number(triggerRadiusTiles) > 0
            ? Number(triggerRadiusTiles)
            : DEFAULT_MINE_RULES.minefieldTriggerRadiusTiles;
        this.lastTriggeredAtMs = Number.isFinite(lastTriggeredAtMs) ? lastTriggeredAtMs : -10000;
        this.disarmProgressMs = Math.max(0, Math.round(Number(disarmProgressMs) || 0));
        this.disarmRequiredMs = Math.max(1, Math.round(Number(disarmRequiredMs) || DEFAULT_MINE_RULES.disarmRequiredMs));
    }
}

/** True if `entity` is an active, completed, armed buried mine or minefield. */
export function isMineEntity(entity) {
    if (!isEntityAlive(entity)) return false;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b || b.buildingType !== "minefield" || b.constructing || b.selling) return false;
    const mc = entity.getComponent?.(MinefieldComponent);
    return !mc || mc.chargesRemaining > 0;
}

/** True if `entity` is a ground vehicle that triggers buried anti-vehicle mines. */
export function isGroundVehicleTrigger(entity) {
    if (!isEntityAlive(entity)) return false;
    const u = entity.getComponent?.(UnitComponent);
    if (!u) return false;
    if (u.embarkedInId !== null && u.embarkedInId !== undefined) return false;
    const mv = entity.getComponent?.(MovementComponent);
    const mc = mv?.movementClass ?? null;
    if (mc === "air" || mc === "naval" || mc === "infantry") return false;
    if (u.unitClass === "air" || u.unitClass === "infantry") return false;
    return u.unitClass === "vehicle" || mc === "wheeled" || mc === "tracked" || mc === "amphibious";
}

/** True if `entity` can safely disarm or plow buried enemy mines. */
export function isMineClearerUnit(entity) {
    if (!isEntityAlive(entity)) return false;
    const u = entity.getComponent?.(UnitComponent);
    if (!u) return false;
    if (u.embarkedInId !== null && u.embarkedInId !== undefined) return false;
    return (
        u.unitType === "field-engineer"
        || u.unitType === "survey-engineer"
        || u.unitType === "breaching-tank"
        || u.abilities?.clearsMines === true
        || u.abilities?.dozerBladeClearsMines === true
    );
}

/** True if `entity` uses a dozer blade to plow mines on contact without taking damage. */
export function isMinePlowUnit(entity) {
    if (!isEntityAlive(entity)) return false;
    const u = entity.getComponent?.(UnitComponent);
    if (!u) return false;
    if (u.embarkedInId !== null && u.embarkedInId !== undefined) return false;
    return u.unitType === "breaching-tank" || u.abilities?.dozerBladeClearsMines === true;
}

/** True if `entity` is a NALF Saboteur eligible to lay single road mines. */
export function isMineLayerSaboteur(entity) {
    if (!isEntityAlive(entity)) return false;
    const u = entity.getComponent?.(UnitComponent);
    if (!u) return false;
    if (u.embarkedInId !== null && u.embarkedInId !== undefined) return false;
    return u.unitType === "saboteur" || u.abilities?.laysRoadMines === true;
}

export class MineSystem extends System {
    constructor(world, {
        match = {},
        tileMap = null,
        tileSize = tileMap?.tileSize ?? DEFAULT_TILE_SIZE,
        rules = null,
        onMineLaid = null,
        onMineDetonated = null,
        onMineCleared = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent];
        this.priority = 3.55; // before SpecialistAndHeroSystem (3.57) and RepairSystem (3.6)
        this.match = match;
        this.tileMap = tileMap;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.rules = {
            ...DEFAULT_MINE_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        this.onMineLaid = typeof onMineLaid === "function" ? onMineLaid : null;
        this.onMineDetonated = typeof onMineDetonated === "function" ? onMineDetonated : null;
        this.onMineCleared = typeof onMineCleared === "function" ? onMineCleared : null;

        this._mines = new Set();
        this._mineLayers = new Set();
        this._mineClearers = new Set();

        if (world) world.mineSystem = this;
    }

    destroy() {
        if (this.world?.mineSystem === this) delete this.world.mineSystem;
        this._mines.clear();
        this._mineLayers.clear();
        this._mineClearers.clear();
        super.destroy();
    }

    onEntityAdded(entity) {
        this._trackEntity(entity);
    }

    onEntityRemoved(entity) {
        this._mines.delete(entity);
        this._mineLayers.delete(entity);
        this._mineClearers.delete(entity);
    }

    _trackEntity(entity) {
        if (!entity) return;
        const b = entity.getComponent?.(BuildingComponent);
        if (b && b.buildingType === "minefield") {
            this._mines.add(entity);
            if (!b.constructing) this._ensureMineComponent(entity);
        }
        const u = entity.getComponent?.(UnitComponent);
        if (u) {
            if (isMineLayerSaboteur(entity)) this._mineLayers.add(entity);
            if (isMineClearerUnit(entity)) this._mineClearers.add(entity);
        }
    }

    _ensureMineComponent(entity) {
        let mc = entity.getComponent?.(MinefieldComponent);
        if (mc) return mc;
        mc = new MinefieldComponent({
            kind: "minefield",
            chargesRemaining: this.rules.minefieldCharges,
            maxCharges: this.rules.minefieldCharges,
            blastDamage: this.rules.minefieldDamage,
            blastRadiusTiles: this.rules.minefieldBlastRadiusTiles,
            triggerRadiusTiles: this.rules.minefieldTriggerRadiusTiles,
            disarmRequiredMs: this.rules.disarmRequiredMs
        });
        entity.addComponent(mc);
        this.world?.refreshEntity?.(entity);
        const pos = entity.getComponent?.(TransformComponent);
        if (pos) {
            this.world?.pathfindingSystem?.invalidatePathsNear?.(
                pos.x,
                pos.y,
                (this.rules.avoidRadiusTiles + 0.5) * this.tileSize
            );
        }
        return mc;
    }

    getActiveMines() {
        const out = [];
        for (const entity of this._mines) {
            if (isMineEntity(entity)) out.push(entity);
        }
        return out;
    }

    /** Check whether a world position is a valid tile for laying a single mine. */
    canLayMineAt(x, y) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, reason: "invalid_position" };
        const ts = this.tileSize;
        const tx = Math.floor(x / ts);
        const ty = Math.floor(y / ts);
        if (this.tileMap) {
            if (tx < 0 || ty < 0 || tx >= this.tileMap.width || ty >= this.tileMap.height) {
                return { ok: false, reason: "out_of_bounds" };
            }
            if (!this.tileMap.isPassable(tx, ty, "wheeled") && !this.tileMap.isPassable(tx, ty, "infantry")) {
                return { ok: false, reason: "impassable_tile" };
            }
        }
        const cx = (tx + 0.5) * ts;
        const cy = (ty + 0.5) * ts;
        for (const mine of this._mines) {
            if (!isMineEntity(mine)) continue;
            const mp = mine.getComponent?.(TransformComponent);
            if (!mp) continue;
            if (Math.floor(mp.x / ts) === tx && Math.floor(mp.y / ts) === ty) {
                return { ok: false, reason: "mine_already_present" };
            }
        }
        return { ok: true, tx, ty, x: cx, y: cy };
    }

    /** Spawn a buried mine entity at `(x, y)` (aligned to tile center when laying). */
    spawnMineEntity({
        x,
        y,
        faction,
        playerId = faction,
        team = null,
        colorIndex = null,
        kind = "single-mine"
    }) {
        if (!this.world) return null;
        const isSingle = kind === "single-mine";
        const ts = this.tileSize;
        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        const b = new BuildingComponent("minefield", faction, 0, playerId, team, colorIndex);
        b.blocksGround = false;
        b.constructing = false;
        b.footprintWidth = ts;
        b.footprintHeight = ts;
        entity.addComponent(b);
        entity.addComponent(new HealthComponent(
            isSingle ? this.rules.singleMineHealth : this.rules.minefieldHealth,
            "none"
        ));
        entity.addComponent(new SelectableComponent(1));
        entity.addComponent(new MinefieldComponent({
            kind: isSingle ? "single-mine" : "minefield",
            chargesRemaining: isSingle ? 1 : this.rules.minefieldCharges,
            maxCharges: isSingle ? 1 : this.rules.minefieldCharges,
            blastDamage: isSingle ? this.rules.singleMineDamage : this.rules.minefieldDamage,
            blastRadiusTiles: isSingle
                ? this.rules.singleMineBlastRadiusTiles
                : this.rules.minefieldBlastRadiusTiles,
            triggerRadiusTiles: isSingle
                ? this.rules.singleMineTriggerRadiusTiles
                : this.rules.minefieldTriggerRadiusTiles,
            disarmRequiredMs: this.rules.disarmRequiredMs
        }));
        this.world.refreshEntity(entity);
        this.world.stealthSystem?.invalidateCache?.();
        this.world.pathfindingSystem?.invalidatePathsNear?.(
            x,
            y,
            (this.rules.avoidRadiusTiles + 0.5) * ts
        );
        this.onMineLaid?.({
            entity,
            mineId: entity.id,
            x,
            y,
            faction,
            playerId,
            kind: isSingle ? "single-mine" : "minefield"
        });
        return entity;
    }

    /** Immediately lay a single mine if `saboteur` is ready and in reach of `targetPos`. */
    laySingleMine(saboteur, targetPos = null) {
        if (!isMineLayerSaboteur(saboteur)) return { ok: false, reason: "not_mine_layer" };
        const simNow = Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : 0;
        const unit = saboteur.getComponent(UnitComponent);
        if (simNow < (Number(unit.nextMineAtMs) || 0)) {
            return { ok: false, reason: "cooldown" };
        }
        const sPos = saboteur.getComponent(TransformComponent);
        if (!sPos) return { ok: false, reason: "no_position" };
        const goalX = Number.isFinite(targetPos?.x) ? targetPos.x : sPos.x;
        const goalY = Number.isFinite(targetPos?.y) ? targetPos.y : sPos.y;
        const check = this.canLayMineAt(goalX, goalY);
        if (!check.ok) return check;
        if (Math.hypot(sPos.x - check.x, sPos.y - check.y) > this.rules.saboteurLayReachTiles * this.tileSize) {
            return { ok: false, reason: "out_of_reach", x: check.x, y: check.y };
        }
        const entity = this.spawnMineEntity({
            x: check.x,
            y: check.y,
            faction: unit.faction,
            playerId: unit.playerId || unit.faction,
            team: unit.team ?? null,
            colorIndex: Number.isInteger(unit.colorIndex) ? unit.colorIndex : null,
            kind: "single-mine"
        });
        if (!entity) return { ok: false, reason: "spawn_failed" };
        unit.nextMineAtMs = simNow + this.rules.saboteurLayCooldownMs;
        return { ok: true, mine: entity, x: check.x, y: check.y };
    }

    // ------------------------------------------------------------ what a side knows (U59)
    /** The signs of a side: { x, y, atMs, lane, knownBy }, in world pixels. `knownBy` are the teams
     * that have backed out of it, and `lane` is a cleared way through, { ax, ay, bx, by }. */
    signsOf(side) {
        return this.match.mineSigns?.[side] ?? NONE;
    }

    /** How far around a sign they stay away. More blasts near each other mean a field, with more of it between them. */
    radiusOf(sign, side) {
        const near = this.signsOf(side).filter((other) => other !== sign && (other.x - sign.x) ** 2 + (other.y - sign.y) ** 2 <= (this.rules.fieldTiles * this.tileSize) ** 2).length;
        return Math.min(this.rules.signMostTiles, this.rules.signRadiusTiles + near * this.rules.signGrowsTiles) * this.tileSize;
    }

    putSign(side, { x, y }) {
        const signs = ((this.match.mineSigns ??= {})[side] ??= []);
        const near = signs.find((sign) => (sign.x - x) ** 2 + (sign.y - y) ** 2 < (this.rules.signsApartTiles * this.tileSize) ** 2);
        const atMs = this.world?.simTimeMs ?? 0;
        if (near) Object.assign(near, { atMs, lane: null, knownBy: [] }); // the lane wasn't clear after all
        else signs.push({ x, y, atMs, lane: null, knownBy: [] });
        this.world?.pathfindingSystem?.invalidatePathsNear?.(x, y, this.rules.signMostTiles * this.tileSize);
    }

    /** What is left to go round: all of it, or what lies on both sides of its lane. */
    zonesOf(sign, side) {
        const r = this.radiusOf(sign, side);
        const { lane } = sign;
        if (!lane) return [{ x: sign.x, y: sign.y, r }];
        const [dx, dy] = [lane.bx - lane.ax, lane.by - lane.ay];
        const length = Math.sqrt(dx * dx + dy * dy) || 1;
        const half = this.rules.laneTiles / 2 * this.tileSize;
        const [nx, ny] = [-dy / length, dx / length];
        const aside = (lane.ax - sign.x) * nx + (lane.ay - sign.y) * ny; // the lane may belong to the sign beside this one
        return [[aside + half, r], [-r, aside - half]].filter(([from, to]) => to > from)
            .map(([from, to]) => ({ x: sign.x + nx * (from + to) / 2, y: sign.y + ny * (from + to) / 2, r: (to - from) / 2 }));
    }

    /** A sign goes once somebody who finds mines stands there and sees none any more. */
    stepSigns() {
        const { mineSigns } = this.match;
        if (!mineSigns) return;
        for (const side of Object.keys(mineSigns).sort()) {
            const lookers = [...this._mineClearers].filter((entity) => isMineClearerUnit(entity) && sideOf(entity) === side).map((entity) => entity.getComponent(TransformComponent));
            if (lookers.length === 0) continue;
            mineSigns[side] = mineSigns[side].filter((sign) => {
                const isNear = (place, px) => (place.x - sign.x) ** 2 + (place.y - sign.y) ** 2 <= px * px;
                if (!lookers.some((place) => isNear(place, this.rules.signLookTiles * this.tileSize))) return true;
                return this.getActiveMines().some((mine) => areSidesEnemies(sideOf(mine), side, this.world) && isNear(mine.getComponent(TransformComponent), this.radiusOf(sign, side))
                    && this.world.stealthSystem?.canSideSeeTarget?.(side, mine));
            });
            if (mineSigns[side].length === 0) delete mineSigns[side];
        }
        if (Object.keys(mineSigns).length === 0) delete this.match.mineSigns;
    }

    /** Where a vehicle drove, so that it can back out in its own tracks. */
    leaveTrail(entity, { x, y }) {
        const unit = entity.getComponent(UnitComponent);
        const last = unit.trail?.[unit.trail.length - 1];
        const far = last ? Math.sqrt((last.x - x) ** 2 + (last.y - y) ** 2) / this.tileSize : Infinity;
        if (entity.getComponent(MovementComponent)?.backShare > 0) { // on its way back it takes up what it left
            if (far < TRAIL_STEP_TILES) unit.trail.pop();
            return;
        }
        if (far < TRAIL_STEP_TILES) return;
        if (far > TRAIL_GAP_TILES) unit.trail = []; // it was carried there
        unit.trail.push({ x, y });
        if (unit.trail.length > TRAIL_MOST) unit.trail.shift();
    }

    hasActiveState() {
        return Boolean(this.match.mineSigns);
    }

    hash() {
        const { mineSigns } = this.match;
        return Object.keys(mineSigns).sort().map((side) => `${side}=${mineSigns[side].map(({ x, y, atMs, lane }) => [x, y, atMs, ...(lane ? [lane.ax, lane.ay, lane.bx, lane.by] : [])].map(Math.round).join(",")).join("+")}`).join("|");
    }

    /** The map has grown. */
    shiftPosition(shift) {
        for (const sign of Object.values(this.match.mineSigns ?? {}).flat()) {
            Object.assign(sign, shift.point(sign));
            if (!sign.lane) continue;
            const [a, b] = [shift.point({ x: sign.lane.ax, y: sign.lane.ay }), shift.point({ x: sign.lane.bx, y: sign.lane.by })];
            sign.lane = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
        }
    }

    /**
     * Route-planner avoid zones for a ground unit.
     *   - Own/allied mines are always avoided (except by a saboteur laying there).
     *   - Enemy mines are avoided ONLY once detected by `viewerSide` (except by
     *     a mine clearer ordered to clear that exact mine).
     */
    getAvoidZonesForEntity(entity) {
        if ((this._mines.size === 0 && !this.match.mineSigns) || !entity || !isEntityAlive(entity)) return [];
        const unit = entity.getComponent?.(UnitComponent);
        const mv = entity.getComponent?.(MovementComponent);
        if (!unit || !mv) return [];
        if (mv.movementClass === "air" || mv.movementClass === "naval") return [];
        const unitSide = sideOf(entity);
        if (!unitSide) return [];
        const cmd = entity.getComponent?.(CommandComponent);
        const orderedClearId = cmd?.currentCommand === "clear_mine" ? cmd.commandTarget?.targetId : null;
        const isLayingOrder = cmd?.currentCommand === "lay_mine";
        const isPlow = isMinePlowUnit(entity);
        const radiusPx = this.rules.avoidRadiusTiles * this.tileSize;
        const until = (Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : 0) + 60000;

        const out = [];
        for (const mine of this._mines) {
            if (!isMineEntity(mine)) continue;
            const mp = mine.getComponent?.(TransformComponent);
            if (!mp) continue;
            const mineSide = sideOf(mine);
            const enemy = areSidesEnemies(mineSide, unitSide, this.world);
            if (!enemy) {
                if (isLayingOrder) continue;
                out.push({ x: mp.x, y: mp.y, r: radiusPx, until });
                continue;
            }
            if (isPlow) continue;
            if (orderedClearId === mine.id) continue;
            if (this.world?.stealthSystem?.canSideSeeTarget?.(unitSide, mine)) {
                out.push({ x: mp.x, y: mp.y, r: radiusPx, until });
            }
        }
        // Round a known minefield, unless that is more than twice as long
        const signs = isPlow || !isGroundVehicleTrigger(entity) ? NONE : this.signsOf(unitSide);
        if (signs.length > 0) {
            const at = entity.getComponent(TransformComponent);
            const way = Math.sqrt(((mv.targetX ?? at.x) - at.x) ** 2 + ((mv.targetY ?? at.y) - at.y) ** 2);
            const detour = Math.max(way, this.rules.signDetourTiles * this.tileSize);
            for (const sign of signs) for (const zone of this.zonesOf(sign, unitSide)) out.push({ ...zone, until, detour });
        }
        return out;
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        if (this.match.mineSigns && (this.world.tick ?? 0) % SIGN_STEPS === 0) this.stepSigns();
        if (this._mines.size === 0 && this._mineLayers.size === 0) return;

        const dtMs = Math.max(0, Math.round(deltaTime * 1000));
        const simNow = Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : 0;

        // 1. Step saboteurs with queued lay_mine orders.
        for (const sab of this._mineLayers) {
            if (!isMineLayerSaboteur(sab)) continue;
            const cmd = sab.getComponent?.(CommandComponent);
            if (cmd?.currentCommand !== "lay_mine") continue;
            const target = cmd.commandTarget;
            const res = this.laySingleMine(sab, target);
            if (res.ok) {
                sab.getComponent?.(MovementComponent)?.stop?.();
                cmd.finishCommand();
            } else if (res.reason === "out_of_reach") {
                const mv = sab.getComponent?.(MovementComponent);
                if (mv && (!mv.isMoving || Math.hypot((mv.targetX ?? res.x) - res.x, (mv.targetY ?? res.y) - res.y) > this.tileSize * 0.25)) {
                    mv.setTarget(res.x, res.y);
                }
            } else if (res.reason !== "cooldown") {
                sab.getComponent?.(MovementComponent)?.stop?.();
                cmd.finishCommand();
            }
        }

        if (this._mines.size === 0) return;

        // 2. Collect active completed mines (auto-hydrating placed minefield buildings).
        const activeMines = [];
        for (const mine of this._mines) {
            if (!mine || !mine.active || mine.destroyed) continue;
            const b = mine.getComponent?.(BuildingComponent);
            if (!b || b.buildingType !== "minefield" || b.constructing || b.selling) continue;
            const mc = this._ensureMineComponent(mine);
            if (mc.chargesRemaining <= 0) continue;
            activeMines.push(mine);
        }
        if (activeMines.length === 0) return;
        if (activeMines.length > 1) activeMines.sort((a, b) => a.id - b.id);

        // 3. Step mine clearing (dozer plow + field/survey engineers).
        for (const clearer of this._mineClearers) {
            if (!isMineClearerUnit(clearer)) continue;
            if (isMinePlowUnit(clearer)) {
                this._stepBreachingPlow(clearer, activeMines);
            } else {
                this._stepEngineerDisarm(clearer, activeMines, dtMs);
            }
        }

        // 4. Detonate remaining armed mines under enemy ground vehicles.
        const survivingMines = activeMines.filter((m) => isMineEntity(m));
        if (survivingMines.length === 0 || !this.world?.entities) return;

        for (const entity of this.world.entities) {
            if (!isGroundVehicleTrigger(entity)) continue;
            const ePos = entity.getComponent?.(TransformComponent);
            if (!ePos) continue;
            this.leaveTrail(entity, ePos);
            if (isMinePlowUnit(entity)) continue;
            const eSide = sideOf(entity);
            if (!eSide) continue;

            for (const mine of survivingMines) {
                if (!isMineEntity(mine)) continue;
                const mineSide = sideOf(mine);
                if (!areSidesEnemies(mineSide, eSide, this.world)) continue;
                const mc = mine.getComponent(MinefieldComponent);
                if (simNow - mc.lastTriggeredAtMs < this.rules.retriggerCooldownMs) continue;
                const mPos = mine.getComponent(TransformComponent);
                if (!mPos) continue;
                const triggerPx = mc.triggerRadiusTiles * this.tileSize;
                if (Math.hypot(ePos.x - mPos.x, ePos.y - mPos.y) <= triggerPx) {
                    this._detonateMine(mine, mc, mPos, entity, simNow);
                }
            }
        }
    }

    _stepBreachingPlow(tank, activeMines) {
        const tPos = tank.getComponent?.(TransformComponent);
        if (!tPos) return;
        const tankSide = sideOf(tank);
        const plowPx = this.rules.breachingClearRadiusTiles * this.tileSize;
        const cmd = tank.getComponent?.(CommandComponent);
        const targetId = cmd?.currentCommand === "clear_mine" ? cmd.commandTarget?.targetId : null;

        for (const mine of activeMines) {
            if (!isMineEntity(mine)) continue;
            if (!areSidesEnemies(sideOf(mine), tankSide, this.world)) continue;
            const mPos = mine.getComponent?.(TransformComponent);
            if (!mPos) continue;
            if (Math.hypot(tPos.x - mPos.x, tPos.y - mPos.y) <= plowPx) {
                this._removeClearedMine(mine, tank, "plow");
                if (targetId === mine.id) {
                    tank.getComponent?.(MovementComponent)?.stop?.();
                    cmd.finishCommand();
                }
            }
        }
    }

    _stepEngineerDisarm(engineer, activeMines, dtMs) {
        const ePos = engineer.getComponent?.(TransformComponent);
        if (!ePos) return;
        const engSide = sideOf(engineer);
        const cmd = engineer.getComponent?.(CommandComponent);
        const mv = engineer.getComponent?.(MovementComponent);
        const explicitId = (cmd && (cmd.currentCommand === "clear_mine" || cmd.currentCommand === "capture"))
            ? cmd.commandTarget?.targetId
            : this.laneMineOf(engineer);

        let target = null;
        if (explicitId) {
            const candidate = this.world?.getEntityById?.(explicitId);
            if (isMineEntity(candidate) && areSidesEnemies(sideOf(candidate), engSide, this.world)) {
                target = candidate;
            } else if (cmd?.currentCommand === "clear_mine") {
                mv?.stop?.();
                cmd.finishCommand();
                return;
            }
        } else if (!cmd?.currentCommand) {
            // Idle/guarding engineer auto-disarms a nearby detected enemy mine.
            const scanPx = this.rules.autoDisarmScanTiles * this.tileSize;
            let bestDist = scanPx;
            for (const mine of activeMines) {
                if (!isMineEntity(mine)) continue;
                if (!areSidesEnemies(sideOf(mine), engSide, this.world)) continue;
                if (!this.world?.stealthSystem?.canSideSeeTarget?.(engSide, mine)) continue;
                const mp = mine.getComponent?.(TransformComponent);
                if (!mp) continue;
                const d = Math.hypot(ePos.x - mp.x, ePos.y - mp.y);
                if (d <= bestDist) {
                    bestDist = d;
                    target = mine;
                }
            }
        }
        if (!target) return;

        const mPos = target.getComponent(TransformComponent);
        const dist = Math.hypot(ePos.x - mPos.x, ePos.y - mPos.y);
        const reachPx = this.rules.disarmReachTiles * this.tileSize;
        if (dist > reachPx) {
            if (mv && (!mv.isMoving || Math.hypot((mv.targetX ?? mPos.x) - mPos.x, (mv.targetY ?? mPos.y) - mPos.y) > this.tileSize * 0.4)) {
                mv.setTarget(mPos.x, mPos.y);
            }
            return;
        }

        mv?.stop?.();
        const mc = target.getComponent(MinefieldComponent);
        mc.disarmProgressMs += dtMs;
        if (mc.disarmProgressMs >= mc.disarmRequiredMs) {
            this._removeClearedMine(target, engineer, "disarm");
            if (cmd?.commandTarget?.targetId === target.id) cmd.finishCommand();
        }
    }

    /** The mine that an engineer clears for its team's lane (U59), which is none of its orders. */
    laneMineOf(engineer) {
        return engineer.getComponent(UnitComponent).laneMineId ?? null;
    }

    _removeClearedMine(mine, clearer, method) {
        const mPos = mine.getComponent?.(TransformComponent);
        const mineId = mine.id;
        mine.active = false;
        this._mines.delete(mine);
        this.world?.removeEntity?.(mine);
        this.world?.stealthSystem?.invalidateCache?.();
        this.onMineCleared?.({
            mineId,
            clearerId: clearer?.id ?? null,
            side: sideOf(clearer),
            method,
            x: mPos?.x ?? 0,
            y: mPos?.y ?? 0
        });
    }

    _detonateMine(mine, mc, mPos, triggerEntity, simNow) {
        const mineSide = sideOf(mine);
        mc.lastTriggeredAtMs = simNow;
        mc.chargesRemaining = Math.max(0, mc.chargesRemaining - 1);
        const blastPx = mc.blastRadiusTiles * this.tileSize;

        if (this.world?.tileMap?.ground) {
            applyExplosionGroundMark(this.world.tileMap, mPos.x, mPos.y, {
                damage: mc.blastDamage,
                radiusTiles: mc.blastRadiusTiles,
                tileSize: this.tileSize,
                world: this.world
            });
        }

        let hitCount = 0;
        for (const victim of this.world.entities) {
            if (!isGroundVehicleTrigger(victim)) continue;
            if (isMinePlowUnit(victim)) continue;
            if (!areSidesEnemies(mineSide, sideOf(victim), this.world)) continue;
            const vp = victim.getComponent?.(TransformComponent);
            const vh = victim.getComponent?.(HealthComponent);
            if (!vp || !vh || vh.isDead) continue;
            const d = Math.hypot(vp.x - mPos.x, vp.y - mPos.y);
            if (d > blastPx) continue;
            const falloff = victim.id === triggerEntity.id ? 1 : Math.max(0.35, 1 - (d / blastPx) * 0.65);
            const dmg = Math.max(1, Math.round(mc.blastDamage * falloff));
            const applied = vh.takeDamage(dmg, "armour-piercing") ?? 0;
            if (vh.isDead && mineSide) vh.killedBy = mineSide;
            this.world?.emotionSystem?.recordDamage?.({
                attackerId: mine.id,
                attackerSide: mineSide,
                target: victim,
                damage: applied,
                maxHealth: vh.maxHealth,
                killed: vh.isDead
            });
            this.world?.veterancySystem?.recordDamage?.({
                attackerId: mine.id,
                attackerSide: mineSide,
                target: victim,
                damage: applied,
                maxHealth: vh.maxHealth,
                killed: vh.isDead
            });
            hitCount++;
        }

        const mineHp = mine.getComponent?.(HealthComponent);
        if (mc.chargesRemaining <= 0) {
            mine.active = false;
            this._mines.delete(mine);
            this.world?.removeEntity?.(mine);
            this.world?.stealthSystem?.invalidateCache?.();
        } else if (mineHp && !mineHp.isDead) {
            mineHp.currentHealth = Math.max(1, Math.round((mineHp.maxHealth * mc.chargesRemaining) / mc.maxCharges));
        }

        const hitSide = sideOf(triggerEntity);
        if (hitSide) this.putSign(hitSide, mPos);
        this.onMineDetonated?.({
            mineId: mine.id,
            mineSide,
            triggerId: triggerEntity.id,
            chargesRemaining: mc.chargesRemaining,
            hits: hitCount,
            x: mPos.x,
            y: mPos.y
        });
    }
}
