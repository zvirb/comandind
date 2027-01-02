/**
 * Sea routes: landing craft that supply a beach, pier or base across the water (EC74).
 *
 * Pure deterministic simulation module (no DOM, PIXI, or wall-clock dependencies).
 * Reuses EC68 `lineOrders.js` keys/targets (`keep`, `leaveAtLeast`, `mode`, `stopped`)
 * so sea routes integrate seamlessly with railway/road line orders and saves/replays.
 */

import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { leadThem } from "../orders/groupOrders.js";
import { System } from "../System.js";
import { driveTo } from "./haulage.js";
import { lineKey, lineOrder } from "../../game/lineOrders.js";
import { workLightSpeedMultiplier } from "../../game/baseLights.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

export const UNLOAD_KINDS = Object.freeze({
    BEACH: "beach",
    PIER: "pier",
    TOWED_HARBOUR: "towed_harbour"
});

export const CRAFT_STATES = Object.freeze({
    LOADING: "loading",
    CONVOY_WAIT: "convoy_wait",
    SAILING_TO: "sailing_to",
    WAITING_UNDER_FIRE: "waiting_under_fire",
    UNLOADING: "unloading",
    RETURNING: "returning"
});

export const DEFAULT_SEA_ROUTE_RULES = Object.freeze({
    craftCapacity: 24,
    beachUnloadSeconds: 30,
    pierUnloadSeconds: 10,
    towedHarbourUnloadSeconds: 10,
    crateFloatSeconds: 120,
    dangerAvoidRadiusTiles: 6
});

const DEFAULT_SHIP_SPEED_TILES_PER_SEC = 0.82;
const DEFAULT_DOCK_RADIUS_PX = 72;
const DEFAULT_CRATE_PICKUP_RADIUS_PX = 96;
const DEFAULT_HOLD_OFF_RANGE_PX = 240;
/** So long ships go round the place where one was sunk. */
const DANGER_MS = 300000;

function cloneJson(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizePos(pt) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
    return { x: Number(pt.x), y: Number(pt.y) };
}

function isAliveActive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    return !entity.getComponent?.(HealthComponent)?.isDead;
}

/** Merge `rules.seaRoute` overrides onto defaults. */
export function resolveSeaRouteRules(rules = null) {
    const raw = rules?.seaRoute;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_SEA_ROUTE_RULES };
    return {
        craftCapacity: Math.max(1, Math.trunc(Number(raw.craftCapacity) || DEFAULT_SEA_ROUTE_RULES.craftCapacity)),
        beachUnloadSeconds: Math.max(1, Number(raw.beachUnloadSeconds) || DEFAULT_SEA_ROUTE_RULES.beachUnloadSeconds),
        pierUnloadSeconds: Math.max(1, Number(raw.pierUnloadSeconds) || DEFAULT_SEA_ROUTE_RULES.pierUnloadSeconds),
        towedHarbourUnloadSeconds: Math.max(1, Number(raw.towedHarbourUnloadSeconds) || DEFAULT_SEA_ROUTE_RULES.towedHarbourUnloadSeconds),
        crateFloatSeconds: Math.max(1, Number(raw.crateFloatSeconds) || DEFAULT_SEA_ROUTE_RULES.crateFloatSeconds),
        dangerAvoidRadiusTiles: Math.max(1, Number(raw.dangerAvoidRadiusTiles) || DEFAULT_SEA_ROUTE_RULES.dangerAvoidRadiusTiles)
    };
}

export function unloadDurationForKind(unloadKind, rules = DEFAULT_SEA_ROUTE_RULES) {
    if (unloadKind === UNLOAD_KINDS.PIER) return rules.pierUnloadSeconds;
    if (unloadKind === UNLOAD_KINDS.TOWED_HARBOUR) return rules.towedHarbourUnloadSeconds;
    return rules.beachUnloadSeconds;
}

/** Create a plain JSON sea route sharing EC68's `lineKey({ kind: "sea", ... })`. */
export function createSeaRoute({
    id = null,
    side = "factionA",
    fromId,
    toId,
    fromPos,
    toPos,
    unloadKind = UNLOAD_KINDS.BEACH,
    craftIds = [],
    escortIds = [],
    convoyMode = false
} = {}) {
    const key = lineKey({ kind: "sea", from: fromId, to: toId });
    const cleanCraft = [...new Set((craftIds || []).filter((cid) => Number.isInteger(cid) && cid > 0))].sort((a, b) => a - b);
    const cleanEscorts = [...new Set((escortIds || []).filter((eid) => Number.isInteger(eid) && eid > 0))].sort((a, b) => a - b);
    const craftState = {};
    for (const cid of cleanCraft) {
        craftState[cid] = {
            state: CRAFT_STATES.LOADING,
            cargo: {},
            cargoTotal: 0,
            unloadElapsed: 0,
            returningWithCargo: false
        };
    }

    return {
        id: typeof id === "string" && id.length > 0 ? id : key,
        key,
        kind: "sea",
        side,
        fromId,
        toId,
        fromPos: normalizePos(fromPos),
        toPos: normalizePos(toPos),
        unloadKind: Object.values(UNLOAD_KINDS).includes(unloadKind) ? unloadKind : UNLOAD_KINDS.BEACH,
        craftIds: cleanCraft,
        escortIds: cleanEscorts,
        convoyMode: Boolean(convoyMode),
        craftState,
        dangerZones: [],
        waitingUnderFire: false,
        beachUnderFire: false,
        destinationLost: false,
        status: cleanCraft.length > 0 ? "active" : "no_craft",
        totalShipped: 0
    };
}

/**
 * Pick a mixed cargo load up to `capacity` goods:
 * - Build shortages are filled first.
 * - Remaining space fills keep-ready deficits minus `inTransit`, respecting
 *   `leaveAtLeast` giver reserves and `stopped` resources, never exceeding `keep`.
 */
export function selectMixedSeaCargo(route, order, giverStocks = {}, receiverStocks = {}, inTransit = {}, capacity = 24, {
    buildShortages = []
} = {}) {
    if (!order || order.mode === "off") return {};
    const stopped = new Set(Array.isArray(order.stopped) ? order.stopped : []);
    const targets = order.targets && typeof order.targets === "object" ? order.targets : {};
    const cap = Math.max(0, Math.trunc(Number(capacity) || 0));
    const cargo = {};
    let remaining = cap;

    const buildSet = new Set(Array.isArray(buildShortages) ? buildShortages : []);
    const keys = Object.keys(targets).sort((a, b) => {
        const aBuild = buildSet.has(a) ? 0 : 1;
        const bBuild = buildSet.has(b) ? 0 : 1;
        if (aBuild !== bBuild) return aBuild - bBuild;
        return a.localeCompare(b);
    });

    for (const resource of keys) {
        if (remaining <= 0) break;
        if (stopped.has(resource)) continue;
        const target = targets[resource];
        if (!target || target.to === "a") continue;

        const keep = target.keep === Infinity ? Infinity : Math.max(0, Number(target.keep) || 0);
        const reserve = Math.max(0, Number(target.leaveAtLeast) || 0);
        const current = Math.max(0, Number(receiverStocks[resource]) || 0);
        const flying = Math.max(0, Number(inTransit[resource]) || 0);
        const available = Math.max(0, Math.floor((Number(giverStocks[resource]) || 0) - reserve));

        const deficit = keep === Infinity ? available : Math.max(0, Math.floor(keep - current - flying));
        const take = Math.min(remaining, deficit, available);
        if (take > 0) {
            cargo[resource] = take;
            remaining -= take;
        }
    }

    return cargo;
}

/** Total in-transit goods per resource across all craft sailing toward the destination. */
export function computeRouteInTransit(route) {
    const totals = {};
    for (const cid of route?.craftIds || []) {
        const st = route.craftState?.[cid];
        if (!st || st.returningWithCargo) continue;
        if (st.state === CRAFT_STATES.CONVOY_WAIT
            || st.state === CRAFT_STATES.SAILING_TO
            || st.state === CRAFT_STATES.WAITING_UNDER_FIRE
            || st.state === CRAFT_STATES.UNLOADING) {
            for (const [res, amt] of Object.entries(st.cargo || {})) {
                if (amt > 0) totals[res] = (totals[res] || 0) + amt;
            }
        }
    }
    return totals;
}

/**
 * Deflect a direct sailing leg around known sunk-ship danger zones when an
 * alternate water path exists.
 */
export function computeSafeSeaWaypoint(from, to, dangerZones = [], avoidRadiusPx = DEFAULT_SEA_ROUTE_RULES.dangerAvoidRadiusTiles * DEFAULT_TILE_SIZE) {
    if (!from || !to || !Array.isArray(dangerZones) || dangerZones.length === 0) return to;
    const vx = to.x - from.x;
    const vy = to.y - from.y;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 1) return to;

    for (const zone of dangerZones) {
        if (!zone || !Number.isFinite(zone.x) || !Number.isFinite(zone.y)) continue;
        const r = Number.isFinite(zone.radiusPx) ? zone.radiusPx : avoidRadiusPx;
        const wx = zone.x - from.x;
        const wy = zone.y - from.y;
        const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
        const px = from.x + vx * t;
        const py = from.y + vy * t;
        const dist = Math.hypot(zone.x - px, zone.y - py);
        if (dist < r) {
            const len = Math.sqrt(lenSq);
            const nx = -vy / len;
            const ny = vx / len;
            const sign = (wx * nx + wy * ny) >= 0 ? -1 : 1;
            return { x: zone.x + nx * sign * (r * 1.25), y: zone.y + ny * sign * (r * 1.25) };
        }
    }
    return to;
}

/**
 * Deterministic throughput estimate (goods per minute) for the EC74 gate table.
 */
export function estimateSeaRouteThroughput({
    distanceTiles,
    craftCount = 1,
    unloadKind = UNLOAD_KINDS.BEACH,
    speedTilesPerSec = DEFAULT_SHIP_SPEED_TILES_PER_SEC,
    rules = DEFAULT_SEA_ROUTE_RULES
} = {}) {
    const dist = Math.max(1, Number(distanceTiles) || 120);
    const count = Math.max(0, Math.trunc(Number(craftCount) || 0));
    const speed = Math.max(0.1, Number(speedTilesPerSec) || DEFAULT_SHIP_SPEED_TILES_PER_SEC);
    const unloadSec = unloadDurationForKind(unloadKind, rules);
    const roundTripSec = (2 * dist) / speed + unloadSec;
    const perCraftPerMin = (rules.craftCapacity * 60) / roundTripSec;
    return {
        distanceTiles: dist,
        craftCount: count,
        unloadKind,
        roundTripSeconds: Number(roundTripSec.toFixed(1)),
        goodsPerMinutePerCraft: Number(perCraftPerMin.toFixed(2)),
        totalGoodsPerMinute: Number((perCraftPerMin * count).toFixed(2))
    };
}

function sumCargo(cargo) {
    let total = 0;
    for (const val of Object.values(cargo || {})) total += Math.max(0, Number(val) || 0);
    return total;
}

/** Omit empty `seaRoutes` so legacy matches without routes keep identical save shape. */
export function serializeSeaRoutes(match) {
    if (!match || !Array.isArray(match.seaRoutes) || match.seaRoutes.length === 0) return undefined;
    return cloneJson(match.seaRoutes);
}

export function restoreSeaRoutes(match, saved) {
    if (!match) return [];
    if (Array.isArray(saved) && saved.length > 0) {
        match.seaRoutes = cloneJson(saved);
        return match.seaRoutes;
    }
    return [];
}

/** Omit empty `floatingCrates` so legacy matches keep identical save shape. */
export function serializeFloatingCrates(match) {
    if (!match || !Array.isArray(match.floatingCrates) || match.floatingCrates.length === 0) return undefined;
    return cloneJson(match.floatingCrates);
}

export function restoreFloatingCrates(match, saved) {
    if (!match) return [];
    if (Array.isArray(saved) && saved.length > 0) {
        match.floatingCrates = cloneJson(saved);
        return match.floatingCrates;
    }
    return [];
}

/**
 * Pure deterministic ECS system executing `match.seaRoutes` and `match.floatingCrates`.
 */
export class SeaRouteSystem extends System {
    constructor(world, {
        match = null,
        rules = null,
        tileSize = DEFAULT_TILE_SIZE,
        getStocks = null,
        addStock = null,
        removeStock = null,
        getBuildShortages = null,
        isDestinationAlive = null,
        isUnderFire = null,
        isReleased = null,
        onWarning = null,
        dockRadiusPx = DEFAULT_DOCK_RADIUS_PX,
        cratePickupRadiusPx = DEFAULT_CRATE_PICKUP_RADIUS_PX,
        holdOffRangePx = DEFAULT_HOLD_OFF_RANGE_PX
    } = {}) {
        super(world);
        this.priority = 2.9;
        this.led = new Set();
        this.match = match;
        this.rules = resolveSeaRouteRules(rules);
        this.tileSize = tileSize;
        this.getStocks = typeof getStocks === "function" ? getStocks : null;
        this.addStock = typeof addStock === "function" ? addStock : null;
        this.removeStock = typeof removeStock === "function" ? removeStock : null;
        this.getBuildShortages = typeof getBuildShortages === "function" ? getBuildShortages : null;
        this.isDestinationAlive = typeof isDestinationAlive === "function" ? isDestinationAlive : null;
        this.isUnderFire = isUnderFire; // (route) whether enemies can fire at who unloads
        this.isReleased = isReleased; // (ship) whether the player has given it another order
        this.onWarning = typeof onWarning === "function" ? onWarning : null;
        this.dockRadiusPx = dockRadiusPx;
        this.cratePickupRadiusPx = cratePickupRadiusPx;
        this.holdOffRangePx = holdOffRangePx;
        if (world) world.seaRouteSystem = this;
    }

    get routes() {
        if (!this.match) return [];
        if (!Array.isArray(this.match.seaRoutes)) this.match.seaRoutes = [];
        return this.match.seaRoutes;
    }

    get crates() {
        if (!this.match) return [];
        if (!Array.isArray(this.match.floatingCrates)) this.match.floatingCrates = [];
        return this.match.floatingCrates;
    }

    /** The map has grown to the north or west. */
    shiftPosition(shift) {
        for (const route of this.match?.seaRoutes ?? []) {
            route.fromPos = shift.point(route.fromPos);
            route.toPos = shift.point(route.toPos);
            route.dangerZones = route.dangerZones.map((zone) => shift.point(zone));
        }
        if (this.match?.floatingCrates) this.match.floatingCrates = this.match.floatingCrates.map((crate) => shift.point(crate));
    }

    hasActiveState() {
        return Boolean(this.match?.seaRoutes?.length || this.match?.floatingCrates?.length);
    }

    hash() {
        return JSON.stringify([this.match.seaRoutes ?? [], this.match.floatingCrates ?? []]);
    }

    addRoute(route) {
        if (!this.match || !route) return null;
        const list = this.routes;
        const idx = list.findIndex((r) => r.id === route.id);
        if (idx >= 0) list[idx] = route;
        else list.push(route);
        return route;
    }

    defaultDestinationAlive(id) {
        const entity = this.world?.getEntityById?.(id);
        if (!entity) return false;
        if (!isAliveActive(entity)) return false;
        return Boolean(entity.getComponent?.(BuildingComponent) || entity.getComponent?.(TransformComponent));
    }

    spawnFloatingCrate(x, y, cargo) {
        const total = sumCargo(cargo);
        if (total <= 0) return null;
        const crate = {
            id: `crate_${Math.trunc(this.world?.simTimeMs ?? 0)}_${this.crates.length + 1}`,
            x,
            y,
            cargo: cloneJson(cargo),
            ttlSeconds: this.rules.crateFloatSeconds
        };
        this.crates.push(crate);
        return crate;
    }

    /** Asks for a route only when it goes somewhere else than before. */
    sail(ship, movement, { x, y }) {
        if (!movement) return;
        // The way round a danger shifts a little with every step, so it counts in whole squares of 2 tiles
        const grid = 2 * this.tileSize;
        const isEnd = this.routes.some(({ craftIds, fromPos, toPos }) => craftIds.includes(ship.id)
            && [fromPos, toPos].some((end) => end?.x === x && end.y === y));
        const at = (value) => isEnd ? value : Math.round(value / grid) * grid;
        driveTo(ship, movement, at(x), at(y), this.world.simTimeMs ?? 0);
    }

    /** It does something else now. What it carries goes overboard where it is, for whoever passes. */
    letGo(route, ship) {
        const state = route.craftState[ship.id];
        const at = ship.getComponent(TransformComponent);
        if (state?.cargoTotal > 0) this.spawnFloatingCrate(at.x, at.y, state.cargo);
        route.craftIds = route.craftIds.filter((id) => id !== ship.id);
        delete route.craftState[ship.id];
        ship.ledBy = null;
        if (route.craftIds.length === 0) this.match.seaRoutes = this.match.seaRoutes.filter((other) => other !== route);
    }

    update(deltaTime = 1 / 15) {
        if (this.destroyed || !this.world || !this.match || deltaTime <= 0) return;

        // Tick floating crates: any ship nearby fishes them out; expired crates sink.
        this.stepFloatingCrates(deltaTime);

        const routes = [...this.routes].sort((a, b) => String(a.id).localeCompare(String(b.id)));
        const avoidRadiusPx = this.rules.dangerAvoidRadiusTiles * this.tileSize;

        this.led = leadThem("sea-route", this.led, routes.flatMap(({ craftIds }) => craftIds)
            .map((id) => this.world.getEntityById?.(id)).filter(isAliveActive));

        for (const route of routes) {
            const liveCraft = [];
            const newlySunk = [];
            for (const cid of route.craftIds) {
                const ship = this.world.getEntityById?.(cid);
                const st = route.craftState[cid];
                if (isAliveActive(ship)) {
                    liveCraft.push(ship);
                } else if (st && st.cargoTotal > 0) {
                    newlySunk.push({ cid, ship, st });
                }
            }

            // Record danger zone & drop floating crates for any loaded craft sunk this tick.
            for (const { cid, ship, st } of newlySunk) {
                const pos = ship?.getComponent?.(TransformComponent) || route.toPos || route.fromPos || { x: 0, y: 0 };
                route.dangerZones.push({
                    x: pos.x,
                    y: pos.y,
                    radiusPx: avoidRadiusPx,
                    createdAtMs: Math.trunc(this.world.simTimeMs ?? 0)
                });
                this.spawnFloatingCrate(pos.x, pos.y, st.cargo);
                st.cargo = {};
                st.cargoTotal = 0;
                route.craftIds = route.craftIds.filter((id) => id !== cid);
                delete route.craftState[cid];
            }
            if (this.isReleased) {
                for (const ship of liveCraft.filter((each) => this.isReleased(each))) {
                    liveCraft.splice(liveCraft.indexOf(ship), 1);
                    this.letGo(route, ship);
                }
            }
            if (this.isUnderFire) route.beachUnderFire = this.isUnderFire(route);
            const now = Math.trunc(this.world.simTimeMs ?? 0);
            route.dangerZones = route.dangerZones.filter(({ createdAtMs = now }) => now - createdAtMs < DANGER_MS);

            // Drop any dead empty craft from active list.
            route.craftIds = route.craftIds.filter((cid) => isAliveActive(this.world.getEntityById?.(cid)));

            if (liveCraft.length === 0) {
                route.status = "no_craft";
                continue;
            }
            route.status = "active";

            const destAlive = this.isDestinationAlive
                ? this.isDestinationAlive(route.toId, route)
                : this.defaultDestinationAlive(route.toId);
            if (!destAlive) {
                route.destinationLost = true;
                for (const ship of liveCraft) {
                    const st = route.craftState[ship.id];
                    if (st && st.state !== CRAFT_STATES.LOADING && st.state !== CRAFT_STATES.RETURNING) {
                        st.state = CRAFT_STATES.RETURNING;
                        st.returningWithCargo = st.cargoTotal > 0;
                    }
                }
            }

            const order = lineOrder(this.match, route.side, { kind: "sea", from: route.fromId, to: route.toId });
            const unloadSec = unloadDurationForKind(route.unloadKind, this.rules);
            const waitingConvoy = route.convoyMode && liveCraft.some((s) => route.craftState[s.id]?.state === CRAFT_STATES.LOADING);

            let anyWaitingUnderFire = false;

            for (const ship of liveCraft) {
                const st = route.craftState[ship.id] || (route.craftState[ship.id] = {
                    state: CRAFT_STATES.LOADING,
                    cargo: {},
                    cargoTotal: 0,
                    unloadElapsed: 0,
                    returningWithCargo: false
                });
                const pos = ship.getComponent?.(TransformComponent);
                const move = ship.getComponent?.(MovementComponent);
                if (!pos) continue;

                switch (st.state) {
                case CRAFT_STATES.LOADING: {
                    if (route.destinationLost || order.mode === "off") break;
                    const distHome = route.fromPos ? Math.hypot(route.fromPos.x - pos.x, route.fromPos.y - pos.y) : 0;
                    if (distHome > this.dockRadiusPx) {
                        this.sail(ship, move, route.fromPos);
                        break;
                    }
                    const giverStocks = this.getStocks ? (this.getStocks(route.fromId, route.side) || {}) : {};
                    const receiverStocks = this.getStocks ? (this.getStocks(route.toId, route.side) || {}) : {};
                    const inTransit = computeRouteInTransit(route);
                    const shortages = this.getBuildShortages ? this.getBuildShortages(route.toId, route.side) : [];
                    const cargo = selectMixedSeaCargo(route, order, giverStocks, receiverStocks, inTransit, this.rules.craftCapacity, { buildShortages: shortages });
                    const total = sumCargo(cargo);
                    if (total > 0) {
                        if (this.removeStock) {
                            for (const [res, amt] of Object.entries(cargo)) {
                                this.removeStock(route.fromId, route.side, res, amt);
                            }
                        }
                        st.cargo = cargo;
                        st.cargoTotal = total;
                        st.unloadElapsed = 0;
                        st.returningWithCargo = false;
                        st.state = route.convoyMode ? CRAFT_STATES.CONVOY_WAIT : CRAFT_STATES.SAILING_TO;
                    }
                    break;
                }
                case CRAFT_STATES.CONVOY_WAIT: {
                    if (!waitingConvoy) {
                        st.state = CRAFT_STATES.SAILING_TO;
                    }
                    break;
                }
                case CRAFT_STATES.SAILING_TO: {
                    if (!route.toPos) break;
                    const dist = Math.hypot(route.toPos.x - pos.x, route.toPos.y - pos.y);
                    if (route.beachUnderFire && dist <= this.holdOffRangePx) {
                        st.state = CRAFT_STATES.WAITING_UNDER_FIRE;
                        anyWaitingUnderFire = true;
                        move?.stop();
                        if (!route.waitingUnderFire) {
                            this.onWarning?.({ route, kind: "beach_under_fire", message: "Sea route waiting: landing beach is under fire." });
                        }
                        break;
                    }
                    const wp = computeSafeSeaWaypoint(pos, route.toPos, route.dangerZones, avoidRadiusPx);
                    this.sail(ship, move, wp);
                    if (dist <= this.dockRadiusPx) {
                        st.state = CRAFT_STATES.UNLOADING;
                        st.unloadElapsed = 0;
                    }
                    break;
                }
                case CRAFT_STATES.WAITING_UNDER_FIRE: {
                    if (!route.beachUnderFire) {
                        st.state = CRAFT_STATES.SAILING_TO;
                    } else {
                        anyWaitingUnderFire = true;
                        move?.stop();
                    }
                    break;
                }
                case CRAFT_STATES.UNLOADING: {
                    const destEntity = route.toId ? this.world.getEntityById?.(route.toId) : null;
                    const loadMult = workLightSpeedMultiplier(this.world, this.match, destEntity ?? route.toPos, {
                        tileSize: this.tileSize
                    });
                    st.unloadElapsed += deltaTime * loadMult;
                    if (st.unloadElapsed >= unloadSec) {
                        if (this.addStock) {
                            for (const [res, amt] of Object.entries(st.cargo)) {
                                this.addStock(route.toId, route.side, res, amt);
                            }
                        }
                        route.totalShipped += st.cargoTotal;
                        st.cargo = {};
                        st.cargoTotal = 0;
                        st.unloadElapsed = 0;
                        st.returningWithCargo = false;
                        st.state = CRAFT_STATES.RETURNING;
                    }
                    break;
                }
                case CRAFT_STATES.RETURNING: {
                    if (!route.fromPos) {
                        st.state = CRAFT_STATES.LOADING;
                        break;
                    }
                    const wp = computeSafeSeaWaypoint(pos, route.fromPos, route.dangerZones, avoidRadiusPx);
                    this.sail(ship, move, wp);
                    const dist = Math.hypot(route.fromPos.x - pos.x, route.fromPos.y - pos.y);
                    if (dist <= this.dockRadiusPx) {
                        if (st.returningWithCargo && st.cargoTotal > 0) {
                            if (this.addStock) {
                                for (const [res, amt] of Object.entries(st.cargo)) {
                                    this.addStock(route.fromId, route.side, res, amt);
                                }
                            }
                            st.cargo = {};
                            st.cargoTotal = 0;
                            st.returningWithCargo = false;
                        }
                        st.state = CRAFT_STATES.LOADING;
                    }
                    break;
                }
                default:
                    break;
                }
            }

            route.waitingUnderFire = anyWaitingUnderFire;

            // Keep escort warships positioned along the convoy leader.
            if (route.escortIds.length > 0 && liveCraft.length > 0) {
                const leadPos = liveCraft[0].getComponent?.(TransformComponent);
                if (leadPos) {
                    for (let i = 0; i < route.escortIds.length; i++) {
                        const escort = this.world.getEntityById?.(route.escortIds[i]);
                        if (!isAliveActive(escort)) continue;
                        escort.getComponent?.(MovementComponent)?.setTarget(leadPos.x + (i + 1) * 48, leadPos.y + 48);
                    }
                }
            }
        }
    }

    stepFloatingCrates(deltaTime) {
        if (!Array.isArray(this.match?.floatingCrates) || this.match.floatingCrates.length === 0) return;
        const surviving = [];
        const ships = [...this.world.entities].filter((e) => isAliveActive(e) && e.getComponent?.(MovementComponent)?.movementClass === "naval");

        for (const crate of this.match.floatingCrates) {
            crate.ttlSeconds -= deltaTime;
            if (crate.ttlSeconds <= 0) continue;

            const picker = ships.find((s) => {
                const sp = s.getComponent?.(TransformComponent);
                return sp && Math.hypot(sp.x - crate.x, sp.y - crate.y) <= this.cratePickupRadiusPx;
            });
            if (picker) {
                if (this.addStock) {
                    const side = picker.getComponent?.(UnitComponent)?.playerId ?? picker.getComponent?.(UnitComponent)?.faction ?? null;
                    for (const [res, amt] of Object.entries(crate.cargo || {})) {
                        this.addStock("salvage", side, res, amt, picker);
                    }
                }
                continue;
            }
            surviving.push(crate);
        }
        this.match.floatingCrates = surviving;
    }
}
