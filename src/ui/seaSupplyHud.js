/**
 * Overseas supply dump readout, <3-minute shortage alert throttling, and
 * radar/big-map sea-route overlays (`UI67`, `UI05`, `EC52`).
 *
 * Pure module: zero DOM or PIXI imports so all numbers and alerts are tested
 * deterministically in Node.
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
            title: `${readout.name}: low supply (${mins.toFixed(1)} min)`,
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
