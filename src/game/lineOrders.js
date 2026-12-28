/**
 * What the player told a transport line: `match.lineOrders[faction][key]`.
 * A line without an order works by itself (Markus, 27 Dec 2026: "By itself,
 * and you can override it").
 */

import { attachUniqueFactionAliases, resolveSideId } from "./players.js";

/** "forward" runs from the older building of the line to the younger one. */
export const LINE_MODES = Object.freeze(["auto", "forward", "back", "off"]);

const AUTO = Object.freeze({ mode: "auto", stopped: Object.freeze([]) });

export const lineKey = ({ kind, from, to }) => `${kind}:${from}:${to}`;

export function lineOrder(match, faction, line) {
    const side = resolveSideId(match, faction);
    return match.lineOrders?.[side]?.[lineKey(line)] ?? AUTO;
}

export function setLineOrder(match, faction, line, { mode, stopped = [] }) {
    const side = resolveSideId(match, faction);
    if (!match.lineOrders) {
        match.lineOrders = {};
        if (match.players) attachUniqueFactionAliases(match.lineOrders, match.players);
    }
    if (!match.lineOrders[side]) match.lineOrders[side] = {};
    match.lineOrders[side][lineKey(line)] = { mode, stopped: [...stopped] };
}

/**
 * How much of one material a line should move from base `a` to base `b`; below
 * zero it goes the other way. A base first gets what it is building with, and
 * what is spare on both sides is evened out. A base never gives away what its
 * own building needs.
 *
 * @param {{a: number, b: number}} stock
 * @param {{a: number, b: number}} need - still to be paid for the buildings ordered at each base
 * @returns {{amount: number, urgent: boolean}}
 */
export function planFlow(stock, need, mode = "auto") {
    const spare = { a: Math.max(0, stock.a - need.a), b: Math.max(0, stock.b - need.b) };
    const short = { a: Math.max(0, need.a - stock.a), b: Math.max(0, need.b - stock.b) };
    if (mode === "off") return { amount: 0, urgent: false };
    if (mode === "forward") return { amount: spare.a, urgent: short.b > 0 };
    if (mode === "back") return { amount: -spare.b, urgent: short.a > 0 };
    if (short.b > 0 && spare.a > 0) return { amount: Math.min(short.b, spare.a), urgent: true };
    if (short.a > 0 && spare.b > 0) return { amount: -Math.min(short.a, spare.b), urgent: true };
    return { amount: (spare.a - spare.b) / 2, urgent: false };
}
