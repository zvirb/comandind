/**
 * Overseas supply dump readout, <3-minute shortage alert throttling, and
 * radar/big-map sea-route overlays (`UI67`, `UI05`, `EC52`).
 *
 * No DOM or PIXI imports, so all numbers and alerts are tested in Node.
 */

import { CRAFT_STATES } from "../ecs/economy/SeaRouteSystem.js";

export const LOW_SUPPLY_WARNING_MINUTES = 3;

/**
 * Summarize an overseas supply dump or beach base:
 * stocks, minutes remaining at current consumption rate, and next arriving craft.
 */
export function buildOverseasSupplyReadout({
    dumpId,
    name = "Beachhead",
    x = 0,
    y = 0,
    stocks = {},
    usePerMinute = {},
    nextCraft = null
} = {}) {
    let minMinutes = Infinity;
    let criticalResource = null;
    const perResource = {};

    const keys = new Set([...Object.keys(stocks || {}), ...Object.keys(usePerMinute || {})]);
    for (const res of keys) {
        const stock = Math.max(0, Number(stocks?.[res]) || 0);
        const rate = Math.max(0, Number(usePerMinute?.[res]) || 0);
        const minutes = rate > 0 ? stock / rate : Infinity;
        perResource[res] = {
            stock,
            usePerMinute: rate,
            minutesRemaining: Number.isFinite(minutes) ? Number(minutes.toFixed(2)) : Infinity
        };
        if (rate > 0 && minutes < minMinutes) {
            minMinutes = minutes;
            criticalResource = res;
        }
    }

    const minutesRemaining = Number.isFinite(minMinutes) ? Number(minMinutes.toFixed(2)) : Infinity;
    return {
        dumpId,
        name,
        x,
        y,
        stocks: { ...stocks },
        perResource,
        minutesRemaining,
        criticalResource,
        lowSupply: minutesRemaining < LOW_SUPPLY_WARNING_MINUTES,
        nextCraft: nextCraft
            ? {
                craftId: nextCraft.craftId ?? null,
                etaSeconds: Math.max(0, Number(nextCraft.etaSeconds) || 0),
                cargo: { ...(nextCraft.cargo || {}) }
            }
            : null
    };
}

/**
 * Emits exactly one shortage warning per `< 3 min` episode for each overseas
 * dump or base (UI05 / EC52). Resets only after stock recovers `>= 3 min`.
 */
export class SeaSupplyAlertTracker {
    constructor({ thresholdMinutes = LOW_SUPPLY_WARNING_MINUTES } = {}) {
        this.thresholdMinutes = thresholdMinutes;
        this.warnedDumpIds = new Set();
    }

    check(readout) {
        if (!readout || readout.dumpId === undefined || readout.dumpId === null) return null;
        const id = readout.dumpId;
        const mins = Number(readout.minutesRemaining);
        if (!Number.isFinite(mins) || mins >= this.thresholdMinutes) {
            this.warnedDumpIds.delete(id);
            return null;
        }
        if (this.warnedDumpIds.has(id)) return null;
        this.warnedDumpIds.add(id);
        return {
            ruleId: "low-supply",
            severity: "warn",
            title: mins > 0
                ? `${readout.name}: ${readout.criticalResource} for ${mins.toFixed(1)} more minutes`
                : `${readout.name}: no ${readout.criticalResource} left`,
            resource: readout.criticalResource,
            minutesRemaining: mins,
            jumpTo: { x: readout.x, y: readout.y },
            dumpId: id
        };
    }

    reset(dumpId = null) {
        if (dumpId === null) this.warnedDumpIds.clear();
        else this.warnedDumpIds.delete(dumpId);
    }
}

const USE_WINDOW_MS = 180000;
const SHORTEST_MS = 60000;

/**
 * How much a store uses in a minute, read from what goes missing between two looks at it. What has run out keeps the
 * rate of before, so an empty store counts as empty and not as unused.
 */
export class SupplyUse {
    constructor() {
        this.stores = new Map();
    }

    look(id, goods, nowMs) {
        const store = this.stores.get(id) ?? { since: nowMs, goods: null, taken: [], rates: {} };
        this.stores.set(id, store);
        for (const [res, before] of Object.entries(store.goods ?? {})) {
            const used = before - (goods[res] ?? 0);
            if (used > 0) store.taken.push({ atMs: nowMs, res, used });
        }
        store.goods = { ...goods };
        store.taken = store.taken.filter(({ atMs }) => nowMs - atMs < USE_WINDOW_MS);
        const minutes = Math.min(USE_WINDOW_MS, Math.max(SHORTEST_MS, nowMs - store.since)) / 60000;
        const rates = {};
        for (const { res, used } of store.taken) rates[res] = (rates[res] ?? 0) + used / minutes;
        for (const [res, rate] of Object.entries(store.rates)) if (!rates[res] && !(goods[res] > 0)) rates[res] = rate;
        store.rates = rates;
        return rates;
    }

    forget(isThere) {
        for (const id of [...this.stores.keys()]) if (!isThere(id)) this.stores.delete(id);
    }
}

/** Draws sea routes on the radar or the big map: dots for the way, a mark for each craft, a cross where it is cut. */
export function drawSeaRoutes(ctx, overlays, place) {
    ctx.save();
    for (const { fromPos, toPos, dashPattern, broken, cutPosition, craftMarks } of overlays) {
        const from = place(fromPos.x, fromPos.y);
        const to = place(toPos.x, toPos.y);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = broken ? "#E8A33D" : "#8FD3E8";
        ctx.setLineDash(dashPattern);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const { x, y, loaded } of craftMarks) {
            const at = place(x, y);
            ctx.beginPath();
            ctx.moveTo(at.x, at.y - 4);
            ctx.lineTo(at.x + 4, at.y);
            ctx.lineTo(at.x, at.y + 4);
            ctx.lineTo(at.x - 4, at.y);
            ctx.closePath();
            ctx.strokeStyle = "#F2EFE6";
            ctx.stroke();
            if (!loaded) continue;
            ctx.fillStyle = "#F2EFE6";
            ctx.fill();
        }
        if (!broken) continue;
        const cut = place(cutPosition.x, cutPosition.y);
        ctx.strokeStyle = "#E8A33D";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cut.x - 5, cut.y - 5);
        ctx.lineTo(cut.x + 5, cut.y + 5);
        ctx.moveTo(cut.x + 5, cut.y - 5);
        ctx.lineTo(cut.x - 5, cut.y + 5);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * Radar and big-map descriptor for a sea route (UI67).
 * Uses dotted line patterns, craft markers, and non-colour-only broken-route
 * markers (`broken`, `symbol: "✕"`, `cutPosition`, `reason`).
 */
export function describeSeaRouteOverlay(route, craftPositions = new Map()) {
    if (!route || !route.fromPos || !route.toPos) return null;

    let broken = false;
    let reason = null;
    if (route.destinationLost) {
        broken = true;
        reason = "Destination lost";
    } else if (route.status === "no_craft" || (route.craftIds || []).length === 0) {
        broken = true;
        reason = "No craft left";
    } else if (route.waitingUnderFire) {
        broken = true;
        reason = "Beach under fire";
    }

    const mid = {
        x: (route.fromPos.x + route.toPos.x) / 2,
        y: (route.fromPos.y + route.toPos.y) / 2
    };
    const cutPosition = broken
        ? (route.dangerZones?.length > 0
            ? { x: route.dangerZones[0].x, y: route.dangerZones[0].y }
            : mid)
        : null;

    const craftMarks = [];
    for (const cid of route.craftIds || []) {
        const pos = craftPositions instanceof Map ? craftPositions.get(cid) : craftPositions?.[cid];
        const st = route.craftState?.[cid];
        craftMarks.push({
            craftId: cid,
            x: pos?.x ?? route.fromPos.x,
            y: pos?.y ?? route.fromPos.y,
            shape: "diamond",
            symbol: "▲",
            state: st?.state ?? CRAFT_STATES.LOADING,
            loaded: (st?.cargoTotal ?? 0) > 0
        });
    }

    return {
        routeId: route.id,
        fromPos: { ...route.fromPos },
        toPos: { ...route.toPos },
        lineStyle: broken ? "broken-dotted" : "dotted",
        dashPattern: broken ? [4, 10] : [3, 6],
        broken,
        symbol: broken ? "✕" : "···",
        reason,
        cutPosition,
        craftMarks
    };
}
