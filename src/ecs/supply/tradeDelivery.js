/**
 * Goods you trade for arrive by vehicle (EC40).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Deductions happen immediately; received goods travel from the map edge by
 * rail, ship, road truck (matching EC56 commodity vehicle), or high-risk air drop
 * when cut off. Plain JSON-safe arrays on `match` persist cleanly in SaveLoad.js.
 */

import {
    findGroundWay,
    findNearestDoor,
    findNearestWaterTile,
    isPassableGroundTile,
    sampleWayAt
} from "../../game/townWays.js";

export const ENERGY_CONVERT_SEC = 15;

export const VEHICLE_FOR_GOODS = Object.freeze({
    diesel: "tanker-truck",
    fuel: "tanker-truck",
    food: "cooled-truck",
    concrete: "cargo-truck",
    steel: "cargo-truck",
    copper: "cargo-truck",
    coal: "cargo-truck",
    crystals: "cargo-truck"
});

export function selectTradeTransport(routeInfo = {}, receiveType = "concrete") {
    const info = routeInfo || {};
    if (info.hasRailToEdge) {
        return {
            mode: "train",
            vehicleType: (receiveType === "diesel" || receiveType === "fuel") ? "fuel-tank-car" : "freight-train",
            etaSec: 45,
            risk: "low"
        };
    }
    if (info.hasPort && info.hasRoadToEdge === false) {
        return {
            mode: "ship",
            vehicleType: "container-ship",
            etaSec: 55,
            risk: "medium"
        };
    }
    if (info.hasRoadToEdge === false) {
        return {
            mode: "air-drop",
            vehicleType: "air-drop-plane",
            etaSec: 65,
            risk: "high"
        };
    }
    return {
        mode: "truck",
        vehicleType: VEHICLE_FOR_GOODS[receiveType] || "cargo-truck",
        etaSec: 60,
        risk: "normal"
    };
}

function getPool(match, faction) {
    if (!match) return null;
    if (!match.resources) match.resources = {};
    if (!match.resources[faction]) match.resources[faction] = {};
    return match.resources[faction];
}

function nextSeq(match, key) {
    const n = (Number(match[key]) || 0) + 1;
    match[key] = n;
    return n;
}

/**
 * Create a physical trade delivery: `giveAmount` of `giveType` leaves stock
 * immediately, while `receiveAmount` of `receiveType` travels from `origin`
 * to `dest` and arrives after `etaSec` seconds.
 */
export function createTradeDelivery(match, {
    faction,
    baseId = null,
    giveType,
    giveAmount = 0,
    receiveType,
    receiveAmount = 0,
    origin = { x: 0, y: 0 },
    dest = { x: 64, y: 64 },
    routeInfo = {},
    tileMap = null
} = {}) {
    if (!match || !faction || !giveType || !receiveType) {
        return { ok: false, reason: "invalid-trade" };
    }
    const give = Math.max(0, Number(giveAmount) || 0);
    const recv = Math.max(0, Number(receiveAmount) || 0);
    const pool = getPool(match, faction);
    if ((Number(pool[giveType]) || 0) < give) {
        return { ok: false, reason: "insufficient_resources", required: give, have: Number(pool[giveType]) || 0 };
    }

    pool[giveType] = (Number(pool[giveType]) || 0) - give;
    const transport = selectTradeTransport(routeInfo, receiveType);
    let ox = Number(origin.x) || 0;
    let oy = Number(origin.y) || 0;
    let dx = Number(dest.x) || 0;
    let dy = Number(dest.y) || 0;
    let stayedHome = false;

    if (tileMap && transport.mode !== "air-drop") {
        if (transport.mode === "ship") {
            const safeO = findNearestWaterTile(tileMap, ox, oy);
            const safeD = findNearestWaterTile(tileMap, dx, dy);
            if (safeO) { ox = safeO.x; oy = safeO.y; }
            if (safeD) { dx = safeD.x; dy = safeD.y; }
            if (!safeO || !safeD || !findGroundWay(tileMap, safeO, safeD, { kind: "boat" })) {
                stayedHome = true;
            }
        } else {
            const towns = Array.isArray(match.neutralTowns) ? match.neutralTowns : null;
            const safeO = isPassableGroundTile(tileMap, Math.floor(ox), Math.floor(oy), { kind: "road-vehicle" })
                ? { x: ox, y: oy }
                : findNearestDoor(tileMap, ox, oy, null, towns, { kind: "road-vehicle" });
            const safeD = isPassableGroundTile(tileMap, Math.floor(dx), Math.floor(dy), { kind: "road-vehicle" })
                ? { x: dx, y: dy }
                : findNearestDoor(tileMap, dx, dy, null, towns, { kind: "road-vehicle" });
            if (safeO) { ox = safeO.x; oy = safeO.y; }
            if (safeD) { dx = safeD.x; dy = safeD.y; }
            if (!safeO || !safeD || !findGroundWay(tileMap, safeO, safeD, { kind: "road-vehicle" })) {
                stayedHome = true;
            }
        }
    }

    const id = `trade-${nextSeq(match, "_nextTradeDeliverySeq")}`;
    const delivery = {
        id,
        faction,
        baseId,
        giveType,
        giveAmount: give,
        receiveType,
        receiveAmount: recv,
        mode: transport.mode,
        vehicleType: transport.vehicleType,
        risk: transport.risk,
        origin: { x: ox, y: oy },
        dest: { x: dx, y: dy },
        x: ox,
        y: oy,
        durationSec: transport.etaSec,
        elapsedSec: 0,
        etaSec: transport.etaSec,
        status: "in-transit",
        stayedHome,
        interceptedBy: null
    };

    if (!Array.isArray(match.tradeDeliveries)) match.tradeDeliveries = [];
    match.tradeDeliveries.push(delivery);
    return { ok: true, delivery };
}

/**
 * Advance every active trade delivery along its route. Arriving deliveries
 * credit `receiveAmount` to `match.resources[faction]`.
 */
export function stepTradeDeliveries(match, dtSec, { onDeliver = null, tileMap = null } = {}) {
    if (!match || !Array.isArray(match.tradeDeliveries) || match.tradeDeliveries.length === 0) {
        return [];
    }
    const dt = Math.max(0, Number(dtSec) || 0);
    const delivered = [];
    const towns = Array.isArray(match.neutralTowns) ? match.neutralTowns : null;

    for (const d of match.tradeDeliveries) {
        if (!d || d.status !== "in-transit") continue;
        if (tileMap && d.mode !== "air-drop") {
            const isBoat = d.mode === "ship";
            const kind = isBoat ? "boat" : "road-vehicle";
            const snap = (pt) => isBoat
                ? findNearestWaterTile(tileMap, pt.x, pt.y)
                : findNearestDoor(tileMap, pt.x, pt.y, null, towns, { kind: "road-vehicle" });

            if (!isPassableGroundTile(tileMap, Math.floor(d.origin.x), Math.floor(d.origin.y), { kind })) {
                const s = snap(d.origin);
                if (s) { d.origin.x = s.x; d.origin.y = s.y; }
            }
            if (!isPassableGroundTile(tileMap, Math.floor(d.dest.x), Math.floor(d.dest.y), { kind })) {
                const s = snap(d.dest);
                if (s) { d.dest.x = s.x; d.dest.y = s.y; }
            }
            if (!isPassableGroundTile(tileMap, Math.floor(d.x), Math.floor(d.y), { kind })) {
                const s = snap({ x: d.x, y: d.y });
                if (s) { d.x = s.x; d.y = s.y; }
            }
            const way = findGroundWay(tileMap, d.origin, d.dest, { kind });
            if (!way || way.length === 0) {
                d.stayedHome = true;
                continue;
            }
            d.stayedHome = false;
            d.elapsedSec = Math.min(d.durationSec, d.elapsedSec + dt);
            d.etaSec = Math.max(0, Math.round((d.durationSec - d.elapsedSec) * 100) / 100);
            const pct = d.durationSec > 0 ? d.elapsedSec / d.durationSec : 1;
            const pos = sampleWayAt(way, pct);
            d.x = Math.round(pos.x * 100) / 100;
            d.y = Math.round(pos.y * 100) / 100;
        } else {
            d.elapsedSec = Math.min(d.durationSec, d.elapsedSec + dt);
            d.etaSec = Math.max(0, Math.round((d.durationSec - d.elapsedSec) * 100) / 100);
            const pct = d.durationSec > 0 ? d.elapsedSec / d.durationSec : 1;
            d.x = Math.round((d.origin.x + (d.dest.x - d.origin.x) * pct) * 100) / 100;
            d.y = Math.round((d.origin.y + (d.dest.y - d.origin.y) * pct) * 100) / 100;
        }

        if (d.etaSec <= 0) {
            d.status = "delivered";
            const pool = getPool(match, d.faction);
            pool[d.receiveType] = (Number(pool[d.receiveType]) || 0) + d.receiveAmount;
            if (typeof onDeliver === "function") onDeliver(d);
            delivered.push(d);
        }
    }
    return delivered;
}

/**
 * Intercept an in-transit trade delivery: cancels delivery and drops its cargo
 * as collectible crates on `match.droppedCrates`.
 */
export function interceptTradeDelivery(match, deliveryId, attackerSide = null) {
    if (!match || !Array.isArray(match.tradeDeliveries)) {
        return { ok: false, reason: "not-found" };
    }
    const d = match.tradeDeliveries.find((entry) => entry && entry.id === deliveryId);
    if (!d || d.status !== "in-transit") {
        return { ok: false, reason: "not-in-transit" };
    }
    d.status = "intercepted";
    d.interceptedBy = attackerSide;

    if (!Array.isArray(match.droppedCrates)) match.droppedCrates = [];
    const crate = {
        id: `crate-${nextSeq(match, "_nextCrateSeq")}`,
        x: d.x,
        y: d.y,
        resourceType: d.receiveType,
        amount: d.receiveAmount,
        fromDeliveryId: d.id,
        interceptedBy: attackerSide
    };
    match.droppedCrates.push(crate);
    return { ok: true, delivery: d, crate };
}

/**
 * Panel summary of in-transit trade deliveries for a faction (or all factions).
 */
export function getPendingTradeSummary(match, faction = null) {
    const list = Array.isArray(match?.tradeDeliveries) ? match.tradeDeliveries : [];
    const pending = [];
    for (const d of list) {
        if (!d || d.status !== "in-transit") continue;
        if (faction && d.faction !== faction) continue;
        pending.push({
            id: d.id,
            faction: d.faction,
            receiveType: d.receiveType,
            receiveAmount: d.receiveAmount,
            mode: d.mode,
            vehicleType: d.vehicleType,
            risk: d.risk,
            etaSec: d.etaSec,
            progress: d.durationSec > 0 ? Math.round((d.elapsedSec / d.durationSec) * 1000) / 1000 : 1
        });
    }
    return { pending, totalPending: pending.length };
}

/**
 * Queue a timed power-plant energy conversion (never instantaneous).
 */
export function queueEnergyConversion(match, {
    faction,
    baseId = null,
    fromMode = "dirty",
    toMode = "clean",
    amount = 10,
    durationSec = ENERGY_CONVERT_SEC
} = {}) {
    if (!match || !faction) return { ok: false, reason: "invalid-conversion" };
    if (!Array.isArray(match.energyConversions)) match.energyConversions = [];
    const job = {
        id: `conv-${nextSeq(match, "_nextEnergyConvSeq")}`,
        faction,
        baseId,
        fromMode,
        toMode,
        amount: Math.max(1, Number(amount) || 1),
        durationSec: Math.max(1, Number(durationSec) || ENERGY_CONVERT_SEC),
        remainingSec: Math.max(1, Number(durationSec) || ENERGY_CONVERT_SEC),
        status: "running"
    };
    match.energyConversions.push(job);
    return { ok: true, job };
}

export function stepEnergyConversions(match, dtSec, { onComplete = null } = {}) {
    if (!match || !Array.isArray(match.energyConversions) || match.energyConversions.length === 0) {
        return [];
    }
    const dt = Math.max(0, Number(dtSec) || 0);
    const done = [];
    for (const job of match.energyConversions) {
        if (!job || job.status !== "running") continue;
        job.remainingSec = Math.max(0, Math.round((job.remainingSec - dt) * 100) / 100);
        if (job.remainingSec <= 0) {
            job.status = "completed";
            if (typeof onComplete === "function") onComplete(job);
            done.push(job);
        }
    }
    return done;
}
