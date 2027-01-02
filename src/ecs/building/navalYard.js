/**
 * Naval yard water exits and single-ship docking repair queues (NV04).
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { TERRAIN, DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { sideOf } from "../combat/targeting.js";
import { navalClassFor } from "../combat/shipWrecks.js";
import { getFactionResources, spendFactionResources } from "../../game/matchState.js";
import { WATERLINE_HEALTH_SHARE, getEffectiveSlipwayLength } from "./BuildingParts.js";

export const NAVAL_REPAIR_RADIUS_TILES = 4;
export const DEFAULT_NAVAL_REPAIR_SECONDS = 25;

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

/**
 * Find a clear open-water spawn point beside a naval yard for a ship of `movement.navWidth`.
 * Returns `{ x, y }` in world pixels, or `null` when every water exit tile is blocked.
 */
export function findWaterExitSpot({
    tileMap,
    nav = null,
    yardFootprint: { tx, ty, width, height },
    extraFootprints = [],
    movement = { movementClass: "naval", navWidth: 1 },
    unitType = "",
    unitDefs = null,
    entities = [],
    maxDistTiles = 3
} = {}) {
    if (!tileMap) return null;
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const shipW = Math.max(1, Math.ceil(movement?.navWidth || 1));
    const navClass = navalClassFor(unitType, movement, unitDefs);
    const isCapital = navClass === "naval-capital";
    const layer = nav ? nav.layer(navClass, shipW) : null;
    const radius = bodyRadius(movement, tileSize);

    const occupied = [];
    for (const e of entities) {
        if (!e || !e.active || e.destroyed) continue;
        const m = e.getComponent?.(MovementComponent);
        const p = e.getComponent?.(TransformComponent);
        const h = e.getComponent?.(HealthComponent);
        const sinking = e.getComponent?.("SinkingShipComponent");
        if (!m || !p || (h?.isDead && !sinking) || m.movementClass !== "naval") continue;
        occupied.push({ x: p.x, y: p.y, r: bodyRadius(m, tileSize) });
    }

    const footprints = [{ tx, ty, width, height }, ...(Array.isArray(extraFootprints) ? extraFootprints : [])];
    const minTx = Math.min(...footprints.map((f) => f.tx));
    const minTy = Math.min(...footprints.map((f) => f.ty));
    const maxTx = Math.max(...footprints.map((f) => f.tx + f.width));
    const maxTy = Math.max(...footprints.map((f) => f.ty + f.height));

    const candidates = [];
    for (let ay = minTy - maxDistTiles; ay <= maxTy + maxDistTiles - shipW; ay++) {
        for (let ax = minTx - maxDistTiles; ax <= maxTx + maxDistTiles - shipW; ax++) {
            // Skip tiles wholly inside the yard or its slipway extensions.
            const overlapsYard = footprints.some((f) => ax < f.tx + f.width && ax + shipW > f.tx && ay < f.ty + f.height && ay + shipW > f.ty);
            if (overlapsYard) continue;
            if (!tileMap.inBounds(ax, ay)) continue;

            let waterOk = true;
            for (let dy = 0; dy < shipW && waterOk; dy++) {
                for (let dx = 0; dx < shipW; dx++) {
                    const cx = ax + dx;
                    const cy = ay + dy;
                    const wBlk = typeof tileMap.getShipWreckBlock === "function" ? tileMap.getShipWreckBlock(cx, cy) : 0;
                    const wreckBlocked = isCapital ? wBlk >= 1 : wBlk === 1;
                    if (!tileMap.inBounds(cx, cy)
                        || tileMap.getTerrain(cx, cy) !== TERRAIN.WATER
                        || tileMap.getBuildingAt(cx, cy) !== 0
                        || wreckBlocked) {
                        waterOk = false;
                        break;
                    }
                }
            }
            if (!waterOk) continue;
            if (layer && !layer.fits(ax, ay)) continue;

            const x = (ax + shipW / 2) * tileSize;
            const y = (ay + shipW / 2) * tileSize;
            const blockedByShip = occupied.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + radius);
            if (blockedByShip) continue;

            const dist = Math.min(...footprints.map((f) => Math.hypot(
                Math.max(0, f.tx - (ax + shipW), ax - (f.tx + f.width)),
                Math.max(0, f.ty - (ay + shipW), ay - (f.ty + f.height))
            )));
            candidates.push({ x, y, dist, ay, ax });
        }
    }

    candidates.sort((a, b) => a.dist - b.dist || a.ay - b.ay || a.ax - b.ax);
    return candidates.length > 0 ? { x: candidates[0].x, y: candidates[0].y } : null;
}

/**
 * Per-naval-yard FIFO docking repair queue (one damaged ship repaired at a time per yard).
 */
export class NavalRepairQueue {
    constructor() {
        this.queues = new Map(); // yardId -> shipId[]
    }

    queueFor(yardId) {
        return this.queues.get(yardId) ?? [];
    }

    activeShipId(yardId) {
        return this.queueFor(yardId)[0] ?? null;
    }

    toJSON() {
        const queues = {};
        for (const yardId of [...this.queues.keys()].sort((a, b) => a - b)) {
            const list = this.queues.get(yardId);
            if (Array.isArray(list) && list.length > 0) {
                queues[String(yardId)] = list.map((id) => Math.trunc(id));
            }
        }
        return { queues };
    }

    restoreFromJSON(data = null) {
        this.queues.clear();
        const raw = data?.queues;
        if (!raw || typeof raw !== "object") return;
        for (const [k, v] of Object.entries(raw)) {
            const yardId = Math.trunc(Number(k));
            if (!Number.isInteger(yardId) || yardId <= 0 || !Array.isArray(v)) continue;
            const list = v.map((id) => Math.trunc(Number(id))).filter((id) => Number.isInteger(id) && id > 0);
            if (list.length > 0) this.queues.set(yardId, list);
        }
    }

    step(world, {
        tileMap = null,
        match = null,
        rules = null,
        unitDefs = null,
        buildingDefs = null,
        dt = 0,
        repairRadiusTiles = NAVAL_REPAIR_RADIUS_TILES
    } = {}) {
        if (!world || dt <= 0) return [];
        const tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE;
        const repairRules = rules?.repair ?? {};
        const fullSeconds = Number(repairRules.vehicleSeconds) > 0
            ? Number(repairRules.vehicleSeconds)
            : DEFAULT_NAVAL_REPAIR_SECONDS;
        const costShare = Number.isFinite(repairRules.costShare) ? repairRules.costShare : 0.5;
        const paidIn = Array.isArray(repairRules.paidIn) && repairRules.paidIn.length > 0
            ? repairRules.paidIn
            : ["steel"];

        const yards = [];
        const ships = [];
        for (const entity of world.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const h = entity.getComponent?.(HealthComponent);
            const pos = entity.getComponent?.(TransformComponent);
            if (!pos || h?.isDead) continue;
            const b = entity.getComponent?.(BuildingComponent);
            if (b && b.buildingType === "naval-yard" && !b.constructing && !b.selling) {
                yards.push({ entity, b, pos });
                continue;
            }
            const u = entity.getComponent?.(UnitComponent);
            const m = entity.getComponent?.(MovementComponent);
            if (u && m?.movementClass === "naval" && h && h.currentHealth < h.maxHealth) {
                ships.push({ entity, u, h, pos });
            }
        }
        yards.sort((a, b) => a.entity.id - b.entity.id);
        ships.sort((a, b) => a.entity.id - b.entity.id);

        const repaired = [];
        const aliveYardIds = new Set(yards.map((y) => y.entity.id));
        for (const id of [...this.queues.keys()]) {
            if (!aliveYardIds.has(id)) this.queues.delete(id);
        }

        for (const { entity: yard, b, pos: yPos } of yards) {
            const yardSide = sideOf(yard);
            const halfW = ((b.footprintWidth || tileSize * 6) / 2);
            const halfH = ((b.footprintHeight || tileSize * 4) / 2);
            const maxReach = repairRadiusTiles * tileSize;

            const queue = (this.queues.get(yard.id) ?? []).filter((shipId) => {
                const s = world.getEntityById(shipId);
                if (!s || !s.active || s.destroyed) return false;
                const sh = s.getComponent?.(HealthComponent);
                const sp = s.getComponent?.(TransformComponent);
                if (!sh || sh.isDead || sh.currentHealth >= sh.maxHealth || !sp) return false;
                if (sideOf(s) !== yardSide) return false;
                const dx = Math.max(0, Math.abs(sp.x - yPos.x) - halfW);
                const dy = Math.max(0, Math.abs(sp.y - yPos.y) - halfH);
                return Math.hypot(dx, dy) <= maxReach;
            });

            // Enqueue newly arrived damaged friendly ships in deterministic id order.
            for (const { entity: ship, pos: sp } of ships) {
                if (sideOf(ship) !== yardSide || queue.includes(ship.id)) continue;
                const dx = Math.max(0, Math.abs(sp.x - yPos.x) - halfW);
                const dy = Math.max(0, Math.abs(sp.y - yPos.y) - halfH);
                if (Math.hypot(dx, dy) <= maxReach) {
                    queue.push(ship.id);
                }
            }
            this.queues.set(yard.id, queue);

            if (queue.length === 0) continue;
            const portSummary = getEffectiveSlipwayLength(world, yard, buildingDefs, tileSize);
            const berths = 1 + (portSummary.extraRepairBerths || 0);
            const repairMult = portSummary.repairSpeedMultiplier || 1;
            const hasDryDock = Boolean(portSummary.hasDryDock);
            let activeCount = 0;

            for (let qi = 0; qi < queue.length && activeCount < berths; qi++) {
                const ship = world.getEntityById(queue[qi]);
                const sh = ship?.getComponent?.(HealthComponent);
                const su = ship?.getComponent?.(UnitComponent);
                if (!ship || !sh || !su) continue;
                // Below-waterline breaches (<50% HP) require an attached dry-dock (B20/NV12).
                if (sh.maxHealth > 0 && sh.currentHealth / sh.maxHealth < WATERLINE_HEALTH_SHARE && !hasDryDock) {
                    b.needsDryDockForBelowWaterline = true;
                    continue;
                }
                activeCount++;

                const maxStepHp = (sh.maxHealth / fullSeconds) * repairMult * dt;
                const neededHp = Math.min(maxStepHp, sh.maxHealth - sh.currentHealth);
                const hpFraction = neededHp / sh.maxHealth;

                if (match) {
                    const def = lookupDef(unitDefs, su.unitType);
                    const costs = {};
                    let canPay = true;
                    const pool = getFactionResources(match, yardSide);
                    for (const resId of paidIn) {
                        const baseAmt = Number(def?.costs?.[resId]) || 0;
                        const charge = baseAmt * costShare * hpFraction;
                        if (charge > 0) {
                            if ((pool[resId] || 0) < charge) {
                                canPay = false;
                                break;
                            }
                            costs[resId] = charge;
                        }
                    }
                    if (!canPay) continue;
                    if (Object.keys(costs).length > 0) {
                        spendFactionResources(match, yardSide, costs);
                    }
                }

                const healed = sh.heal(neededHp);
                if (healed > 0) {
                    repaired.push({ yardId: yard.id, shipId: ship.id, healed });
                }
            }
            if (activeCount === 0 && !hasDryDock && queue.length > 0) {
                b.needsDryDockForBelowWaterline = true;
            } else {
                b.needsDryDockForBelowWaterline = false;
            }
            this.queues.set(yard.id, queue.filter((shipId) => {
                const s = world.getEntityById(shipId);
                const sh = s?.getComponent?.(HealthComponent);
                return Boolean(sh && !sh.isDead && sh.currentHealth < sh.maxHealth);
            }));
        }

        return repaired;
    }
}
