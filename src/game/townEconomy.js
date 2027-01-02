/**
 * What towns live on: stock, work, carts and market trade (TW20).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * A town pays for everything it builds (no free buildings), sends inter-town
 * supply carts that can be robbed (lowering trust), and trades at dynamic
 * market prices while refusing distrusted sides and staying <= 10% of a side's
 * economy.
 */

import { recordTownAttack } from "./neutralTowns.js";
import {
    findGroundWay,
    findNearestDoor,
    isPassableGroundTile,
    sampleWayAt
} from "./townWays.js";

export const TOWN_STOCK_KEYS = Object.freeze(["food", "concrete", "timber", "steel", "fuel", "goods"]);
export const TOWN_BUILDING_COST = 90;
export const DISTRUST_TRADE_THRESHOLD = -10;
export const TRADE_INCOME_CAP_RATIO = 0.10;
export const CART_SPEED_TILES_PER_SEC = 2.0;

function ensureStock(mayor) {
    if (!mayor.stock || typeof mayor.stock !== "object") {
        mayor.stock = { food: 40, concrete: 30, timber: 25, steel: 10, fuel: 15, goods: 20 };
    }
    for (const k of TOWN_STOCK_KEYS) {
        if (!Number.isFinite(Number(mayor.stock[k]))) mayor.stock[k] = 0;
    }
    if (!Number.isFinite(Number(mayor.purse))) mayor.purse = 120;
    return mayor.stock;
}

export function initTownEconomy(town, mayor) {
    if (!mayor) return null;
    ensureStock(mayor);
    return mayor;
}

/** True iff `mayor` can pay both money (`purse`) and material costs (no free buildings). */
export function canTownAfford(mayor, cost = {}) {
    if (!mayor) return false;
    const stock = ensureStock(mayor);
    if (Number(cost.purse || 0) > mayor.purse) return false;
    for (const k of TOWN_STOCK_KEYS) {
        if (Number(cost[k] || 0) > stock[k]) return false;
    }
    return true;
}

/** Atomically deduct money and materials; returns false if unaffordable. */
export function spendTownStock(mayor, cost = {}) {
    if (!canTownAfford(mayor, cost)) return false;
    const stock = ensureStock(mayor);
    mayor.purse = Math.round((mayor.purse - Number(cost.purse || 0)) * 100) / 100;
    for (const k of TOWN_STOCK_KEYS) {
        if (cost[k]) stock[k] = Math.max(0, Math.round((stock[k] - Number(cost[k])) * 100) / 100);
    }
    return true;
}

/**
 * Step every town's income, upkeep, and active inter-town supply carts.
 * Tuned so a peaceful town earns ~540 coin/hour (enough for 6 buildings at 90
 * coin each — cleanly inside TW20's 4..8 buildings/hour gate).
 */
export function stepTownEconomy(match, dtSec, { tileMap = null } = {}) {
    if (!match || !Array.isArray(match.neutralTowns) || !match.civilianSide?.mayors) return;
    const dt = Math.max(0, Number(dtSec) || 0);
    if (dt === 0) return;

    for (const town of match.neutralTowns) {
        const mayor = match.civilianSide.mayors[town?.id];
        if (!mayor) continue;
        const stock = ensureStock(mayor);

        const buildings = Array.isArray(town.layout?.buildings) ? town.layout.buildings : [];
        const bCount = Math.max(1, buildings.length);
        const litBonus = town.lit === false ? 0.5 : 1.0;

        // Modest peaceful income (0.145..0.19/sec = ~5..7 buildings/hr at 90 coin)
        const coinIncome = (0.145 + Math.min(0.065, bCount * 0.004)) * litBonus * dt;
        const upkeep = 0.02 * dt;
        mayor.purse = Math.max(0, Math.round((mayor.purse + coinIncome - upkeep) * 1000) / 1000);

        // Local fields, workshops and markets replenish modest stock
        stock.food = Math.min(200, Math.round((stock.food + 0.04 * litBonus * dt) * 1000) / 1000);
        stock.concrete = Math.min(150, Math.round((stock.concrete + 0.02 * litBonus * dt) * 1000) / 1000);
        stock.timber = Math.min(150, Math.round((stock.timber + 0.02 * dt) * 1000) / 1000);
        stock.steel = Math.min(100, Math.round((stock.steel + 0.008 * litBonus * dt) * 1000) / 1000);
        stock.goods = Math.min(120, Math.round((stock.goods + 0.015 * litBonus * dt) * 1000) / 1000);
    }

    stepTownCarts(match, dt, { tileMap });
}

function refundCartCargo(match, fromTownId, cargo) {
    const fromMayor = match.civilianSide?.mayors?.[fromTownId];
    if (!fromMayor) return;
    const stock = ensureStock(fromMayor);
    for (const [k, v] of Object.entries(cargo || {})) {
        if (k === "purse") fromMayor.purse = Math.round((fromMayor.purse + Number(v)) * 100) / 100;
        else if (TOWN_STOCK_KEYS.includes(k)) stock[k] = Math.round((stock[k] + Number(v)) * 100) / 100;
    }
}

/** Dispatch a supply cart carrying cargo from one town to another. */
export function dispatchTownCart(match, fromTownId, toTownId, cargo = {}, { tileMap = null } = {}) {
    if (!match || !Array.isArray(match.neutralTowns) || !match.civilianSide?.mayors) return null;
    const fromTown = match.neutralTowns.find((t) => t?.id === fromTownId);
    const toTown = match.neutralTowns.find((t) => t?.id === toTownId);
    const fromMayor = match.civilianSide.mayors[fromTownId];
    if (!fromTown || !toTown || !fromMayor || fromTownId === toTownId) return null;

    let originX = fromTown.x;
    let originY = fromTown.y;
    let destX = toTown.x;
    let destY = toTown.y;
    let dist = Math.max(1, Math.hypot(toTown.x - fromTown.x, toTown.y - fromTown.y));

    if (tileMap) {
        const fromDoor = findNearestDoor(tileMap, fromTown.x, fromTown.y, fromTown, match.neutralTowns, { kind: "road-vehicle" });
        const toDoor = findNearestDoor(tileMap, toTown.x, toTown.y, toTown, match.neutralTowns, { kind: "road-vehicle" });
        if (!fromDoor || !toDoor) return null;
        const way = findGroundWay(tileMap, fromDoor, toDoor, { kind: "road-vehicle" });
        if (!way || way.length === 0) return null;
        originX = fromDoor.x;
        originY = fromDoor.y;
        destX = toDoor.x;
        destY = toDoor.y;
        dist = Math.max(1, way.length - 1);
    }

    if (!spendTownStock(fromMayor, cargo)) return null;
    if (!Array.isArray(match.townCarts)) match.townCarts = [];
    const cart = {
        id: `cart-${match.townCarts.length + 1}-${fromTownId}-${toTownId}`,
        fromTownId,
        toTownId,
        cargo: { ...cargo },
        originX,
        originY,
        destX,
        destY,
        x: originX,
        y: originY,
        progress: 0,
        distanceTiles: Math.round(dist * 100) / 100,
        robbed: false,
        delivered: false,
        stayedHome: false
    };
    match.townCarts.push(cart);
    return cart;
}

/** Advance all active inter-town supply carts and deliver cargo on arrival. */
export function stepTownCarts(match, dtSec, { tileMap = null } = {}) {
    if (!match || !Array.isArray(match.townCarts) || match.townCarts.length === 0) return;
    const dt = Math.max(0, Number(dtSec) || 0);
    if (dt === 0) return;

    for (const cart of match.townCarts) {
        if (!cart || cart.robbed || cart.delivered || cart.stayedHome) continue;
        const fromTown = Array.isArray(match.neutralTowns) ? match.neutralTowns.find((t) => t?.id === cart.fromTownId) : null;
        const toTown = Array.isArray(match.neutralTowns) ? match.neutralTowns.find((t) => t?.id === cart.toTownId) : null;

        if (tileMap) {
            const ox = Number.isFinite(cart.originX) ? cart.originX : (fromTown?.x ?? 0);
            const oy = Number.isFinite(cart.originY) ? cart.originY : (fromTown?.y ?? 0);
            const dx = Number.isFinite(cart.destX) ? cart.destX : (toTown?.x ?? ox);
            const dy = Number.isFinite(cart.destY) ? cart.destY : (toTown?.y ?? oy);
            const fromDoor = isPassableGroundTile(tileMap, Math.floor(ox), Math.floor(oy), { kind: "road-vehicle" })
                ? { tx: Math.floor(ox), ty: Math.floor(oy), x: ox, y: oy }
                : findNearestDoor(tileMap, ox, oy, fromTown, match.neutralTowns, { kind: "road-vehicle" });
            const toDoor = isPassableGroundTile(tileMap, Math.floor(dx), Math.floor(dy), { kind: "road-vehicle" })
                ? { tx: Math.floor(dx), ty: Math.floor(dy), x: dx, y: dy }
                : findNearestDoor(tileMap, dx, dy, toTown, match.neutralTowns, { kind: "road-vehicle" });
            const way = (fromDoor && toDoor) ? findGroundWay(tileMap, fromDoor, toDoor, { kind: "road-vehicle" }) : null;
            if (!way || way.length === 0) {
                cart.stayedHome = true;
                if (fromDoor) {
                    cart.x = fromDoor.x;
                    cart.y = fromDoor.y;
                }
                refundCartCargo(match, cart.fromTownId, cart.cargo);
                continue;
            }
            cart.originX = fromDoor.x;
            cart.originY = fromDoor.y;
            cart.destX = toDoor.x;
            cart.destY = toDoor.y;
            cart.distanceTiles = Math.max(1, way.length - 1);
            cart.progress = Math.min(1, cart.progress + (CART_SPEED_TILES_PER_SEC * dt) / cart.distanceTiles);
            const pos = sampleWayAt(way, cart.progress);
            cart.x = Math.round(pos.x * 100) / 100;
            cart.y = Math.round(pos.y * 100) / 100;
        } else {
            cart.progress = Math.min(1, cart.progress + (CART_SPEED_TILES_PER_SEC * dt) / Math.max(1, cart.distanceTiles));
        }

        if (cart.progress >= 1) {
            cart.delivered = true;
            const toMayor = match.civilianSide?.mayors?.[cart.toTownId];
            if (toMayor) {
                const stock = ensureStock(toMayor);
                for (const [k, v] of Object.entries(cart.cargo || {})) {
                    if (k === "purse") toMayor.purse = Math.round((toMayor.purse + Number(v)) * 100) / 100;
                    else if (TOWN_STOCK_KEYS.includes(k)) stock[k] = Math.round((stock[k] + Number(v)) * 100) / 100;
                }
            }
        }
    }
    match.townCarts = match.townCarts.filter((c) => c && !c.delivered && !c.robbed && !c.stayedHome);
}

/** Rob an in-transit town cart: steals cargo and lowers trust in the robbing side. */
export function robTownCart(match, cartId, robberSide) {
    if (!match || !Array.isArray(match.townCarts)) return { ok: false, reason: "no_cart" };
    const cart = match.townCarts.find((c) => c && c.id === cartId && !c.robbed && !c.delivered);
    if (!cart) return { ok: false, reason: "no_cart" };
    cart.robbed = true;
    const stolen = { ...cart.cargo };
    const pool = match.resources?.[robberSide];
    if (pool) {
        for (const [k, v] of Object.entries(stolen)) {
            if (k in pool) pool[k] = Math.round((Number(pool[k] || 0) + Number(v)) * 100) / 100;
        }
    }
    recordTownAttack(match, cart.fromTownId, robberSide, 35);
    match.townCarts = match.townCarts.filter((c) => c && !c.delivered && !c.robbed);
    return { ok: true, stolen };
}

/**
 * Quote a market exchange rate at a town based on scarcity (dynamic price).
 * Returns `{ ok: false, reason }` if the town distrusts `viewerSide` or lacks stock.
 */
export function quoteTownTrade(town, mayor, giveType, giveAmount, receiveType, { viewerSide = null } = {}) {
    if (!town || !mayor) return { ok: false, reason: "unknown_town" };
    const trust = viewerSide ? Number(town.trust?.[viewerSide] || 0) : 0;
    if (trust < DISTRUST_TRADE_THRESHOLD) {
        return { ok: false, reason: "distrusted" };
    }
    const amt = Math.max(0, Number(giveAmount) || 0);
    if (amt <= 0) return { ok: false, reason: "invalid_amount" };

    const stock = ensureStock(mayor);
    const available = Number(stock[receiveType] || 0);
    if (available <= 0) return { ok: false, reason: "empty_stock" };

    // Dynamic price: scarce receiveType costs more; abundant receiveType gives better rate
    const scarcity = available < 15 ? 0.5 : available > 60 ? 1.0 : 0.75;
    const receiveAmount = Math.min(available, Math.round(amt * scarcity * 100) / 100);
    return { ok: true, giveType, giveAmount: amt, receiveType, receiveAmount, rate: scarcity };
}

/**
 * Execute a market trade with a town, enforcing distrust refusal, stock limits,
 * and the TW20 cap (`<= 10%` of a side's total income).
 */
export function tradeWithTown(match, townId, sideId, giveType, giveAmount, receiveType, { sideTotalIncome = Infinity } = {}) {
    const town = Array.isArray(match?.neutralTowns) ? match.neutralTowns.find((t) => t?.id === townId) : null;
    const mayor = match?.civilianSide?.mayors?.[townId];
    const quote = quoteTownTrade(town, mayor, giveType, giveAmount, receiveType, { viewerSide: sideId });
    if (!quote.ok) return quote;

    const pool = match?.resources?.[sideId];
    if (!pool || Number(pool[giveType] || 0) < quote.giveAmount) {
        return { ok: false, reason: "insufficient_resources" };
    }

    // Cap cumulative trade income at 10% of the side's own economy when tracked
    if (Number.isFinite(sideTotalIncome)) {
        if (!match.townTradeEarned) match.townTradeEarned = {};
        const earned = Number(match.townTradeEarned[sideId] || 0);
        if (earned + quote.receiveAmount > sideTotalIncome * TRADE_INCOME_CAP_RATIO) {
            return { ok: false, reason: "trade_cap_reached" };
        }
        match.townTradeEarned[sideId] = Math.round((earned + quote.receiveAmount) * 100) / 100;
    }

    const stock = ensureStock(mayor);
    pool[giveType] = Math.round((Number(pool[giveType]) - quote.giveAmount) * 100) / 100;
    pool[receiveType] = Math.round((Number(pool[receiveType] || 0) + quote.receiveAmount) * 100) / 100;
    stock[giveType] = Math.round((Number(stock[giveType] || 0) + quote.giveAmount) * 100) / 100;
    stock[receiveType] = Math.max(0, Math.round((Number(stock[receiveType] || 0) - quote.receiveAmount) * 100) / 100);

    return { ok: true, ...quote };
}
