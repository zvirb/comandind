/**
 * TW21 — The mayor gives orders: shelter, leave, return, curfew, all hands.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Never orders civilians to fight and never commands any player's soldiers.
 */

export const QUIET_RETURN_SEC = 300; // 5 quiet minutes before evacuees return
export const TRANSPORT_MODES = Object.freeze(["train", "bus", "car", "cart", "foot"]);

export const MAYOR_ORDER_DEFS = Object.freeze({
    shelter: { id: "shelter", label: "Take shelter", signal: "siren", priority: 100, servicePriority: "rescue", slowsArmyFactor: 1.0 },
    leave: { id: "leave", label: "Evacuate town", signal: "bell", priority: 95, servicePriority: "evacuation", slowsArmyFactor: 1.0 },
    return: { id: "return", label: "Return home", signal: "bell", priority: 40, servicePriority: "rebuild", slowsArmyFactor: 1.0 },
    curfew: { id: "curfew", label: "Night curfew", signal: "flag", priority: 70, servicePriority: "watch", slowsArmyFactor: 1.0 },
    "all-hands-harvest": { id: "all-hands-harvest", label: "All hands: harvest", signal: "bell", priority: 50, servicePriority: "food", slowsArmyFactor: 1.0 },
    "all-hands-buckets": { id: "all-hands-buckets", label: "All hands: fire buckets (WL06)", signal: "bell", priority: 85, servicePriority: "fire", slowsArmyFactor: 1.0 },
    "all-hands-sandbags": { id: "all-hands-sandbags", label: "All hands: sandbags", signal: "bell", priority: 75, servicePriority: "flood", slowsArmyFactor: 1.0 },
    "all-hands-rubble": { id: "all-hands-rubble", label: "All hands: clear rubble (C24)", signal: "bell", priority: 55, servicePriority: "repair", slowsArmyFactor: 1.0 },
    "all-hands-snow": { id: "all-hands-snow", label: "All hands: clear snow", signal: "bell", priority: 50, servicePriority: "roads", slowsArmyFactor: 1.0 },
    "close-gates": { id: "close-gates", label: "Close gates", signal: "flag", priority: 80, servicePriority: "security", slowsArmyFactor: 0.7 },
    strike: { id: "strike", label: "Strike", signal: "crowd-at-hall", priority: 60, servicePriority: "minimal", slowsArmyFactor: 0.9 },
    protest: { id: "protest", label: "Protest at town hall", signal: "crowd-at-hall", priority: 65, servicePriority: "minimal", slowsArmyFactor: 0.85 }
});

export function initMayorOrdersState(options = {}) {
    return {
        townId: options.townId || "town-1",
        population: Number.isFinite(options.population) ? options.population : 120,
        evacuatedCount: 0,
        quietSec: 0,
        dangerActive: false,
        affectsCombat: false,
        commandsPlayerSoldiers: false,
        activeOrders: [],
        evacuations: [],
        servicePriority: "normal",
        gatesClosedAgainstSide: null,
        events: []
    };
}

/**
 * Issue a mayor order (never combat, never commands player soldiers).
 */
export function issueMayorOrder(state, orderId, options = {}) {
    if (orderId === "fight" || orderId === "attack" || options.targetPlayerSoldiers) {
        return { ok: false, reason: "Mayor never orders civilians to fight or commands player soldiers" };
    }
    const def = MAYOR_ORDER_DEFS[orderId];
    if (!def) return { ok: false, reason: `Unknown mayor order: ${orderId}` };

    const existingIdx = state.activeOrders.findIndex((o) => o.id === orderId);
    const entry = {
        id: def.id,
        label: def.label,
        signal: def.signal,
        priority: def.priority,
        servicePriority: def.servicePriority,
        cause: options.cause || "unspecified",
        targetSide: options.targetSide || null,
        remainingSec: Number.isFinite(options.durationSec) ? options.durationSec : null,
        active: true
    };
    if (existingIdx >= 0) state.activeOrders[existingIdx] = entry;
    else state.activeOrders.push(entry);

    if (orderId === "close-gates") {
        state.gatesClosedAgainstSide = options.targetSide || "unknown";
    }

    recomputeEffectiveState(state);
    state.events.push({ type: "order-issued", orderId: def.id, signal: def.signal, cause: entry.cause });
    return { ok: true, order: entry, signal: def.signal };
}

export function endMayorOrder(state, orderId) {
    const idx = state.activeOrders.findIndex((o) => o.id === orderId);
    if (idx < 0) return { ok: false };
    state.activeOrders.splice(idx, 1);
    if (orderId === "close-gates") {
        state.gatesClosedAgainstSide = null;
    }
    recomputeEffectiveState(state);
    state.events.push({ type: "order-ended", orderId });
    return { ok: true };
}

function recomputeEffectiveState(state) {
    if (state.activeOrders.length === 0) {
        state.servicePriority = "normal";
        return;
    }
    const top = [...state.activeOrders].sort((a, b) => b.priority - a.priority)[0];
    state.servicePriority = top.servicePriority;
}

/**
 * Compute army slowdown multiplier from barriers/closed gates (never stops an army).
 */
export function getBarrierSpeedFactor(state, sideId) {
    let factor = 1.0;
    for (const o of state.activeOrders) {
        const def = MAYOR_ORDER_DEFS[o.id];
        if (!def) continue;
        if (o.targetSide && sideId && o.targetSide !== sideId) continue;
        factor = Math.min(factor, def.slowsArmyFactor);
    }
    return { speedFactor: Math.max(0.5, factor), neverStopsArmy: true };
}

/**
 * Plan evacuation batches across available transport (`train`, `bus`, `car`, `cart`, `foot`)
 * choosing the safest neighbor town that has room (handling full neighbors cleanly).
 */
export function orderEvacuation(state, neighbors = [], fleet = {}, cause = "shelling") {
    issueMayorOrder(state, "leave", { cause });
    const sortedNeighbors = [...neighbors]
        .filter((n) => n && !n.underAttack)
        .sort((a, b) => (a.dangerScore || 0) - (b.dangerScore || 0));

    let remaining = Math.max(0, state.population - state.evacuatedCount);
    const batches = [];
    const capacityByMode = {
        train: (Number(fleet.trains) || 0) * 80,
        bus: (Number(fleet.buses) || 0) * 35,
        car: (Number(fleet.cars) || 0) * 5,
        cart: (Number(fleet.carts) || 0) * 8,
        foot: Number.POSITIVE_INFINITY
    };

    const fullTownIds = [];
    for (const town of sortedNeighbors) {
        if (remaining <= 0) break;
        const room = Math.max(0, (Number(town.capacity) || 0) - (Number(town.currentPeople) || 0));
        if (room <= 0) {
            fullTownIds.push(town.id);
            continue;
        }
        let toSend = Math.min(remaining, room);
        town.currentPeople = (Number(town.currentPeople) || 0) + toSend;
        remaining -= toSend;

        for (const mode of TRANSPORT_MODES) {
            if (toSend <= 0) break;
            const take = Math.min(toSend, capacityByMode[mode]);
            if (take > 0) {
                if (Number.isFinite(capacityByMode[mode])) capacityByMode[mode] -= take;
                batches.push({ toTownId: town.id, mode, people: take, routeSafety: "safest" });
                toSend -= take;
            }
        }
    }

    const moved = batches.reduce((acc, b) => acc + b.people, 0);
    state.evacuatedCount += moved;
    state.evacuations.push(...batches);
    state.events.push({ type: "evacuation-planned", moved, remaining, fullTownIds });
    return {
        moved,
        remainingInShelter: remaining,
        fullTownIds,
        batches
    };
}

/**
 * Step timers; automatically ends evacuation and triggers `return` after 5 quiet minutes.
 */
export function stepMayorOrders(state, dtSec, context = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (context.dangerActive !== undefined) state.dangerActive = Boolean(context.dangerActive);

    if (state.dangerActive) {
        state.quietSec = 0;
    } else {
        state.quietSec += dt;
    }

    // Expire timed orders
    const ended = [];
    state.activeOrders = state.activeOrders.filter((o) => {
        if (o.remainingSec === null) return true;
        o.remainingSec -= dt;
        if (o.remainingSec <= 0) {
            ended.push(o.id);
            if (o.id === "close-gates") state.gatesClosedAgainstSide = null;
            return false;
        }
        return true;
    });

    // Return home after 5 quiet minutes
    let returned = 0;
    if (state.evacuatedCount > 0 && state.quietSec >= QUIET_RETURN_SEC && !state.dangerActive) {
        returned = state.evacuatedCount;
        state.evacuatedCount = 0;
        endMayorOrder(state, "leave");
        issueMayorOrder(state, "return", { cause: "five-quiet-minutes", durationSec: 60 });
        state.events.push({ type: "evacuees-returned", count: returned });
    }

    recomputeEffectiveState(state);
    return { ended, returned, servicePriority: state.servicePriority };
}

export function serializeMayorOrders(state) {
    return JSON.stringify(state);
}

export function deserializeMayorOrders(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        activeOrders: (parsed.activeOrders || []).map((o) => ({ ...o })),
        evacuations: (parsed.evacuations || []).map((e) => ({ ...e })),
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
