/**
 * Production queues with staged EC04 recipe spending (B04).
 *
 * A building makes one thing at a time (Markus, 27 Dec 2026). A queue holds the
 * orders of all of a faction's buildings of one type, and each building has its
 * own line in it, as long as the player likes. A second building works
 * beside the first, on its own line; it doesn't make the first one faster.
 * Costs are deducted incrementally via `StockpileSpending`; missing resources
 * pause the item cleanly and name the shortage, without holding up the other
 * buildings; cancelling refunds all already-paid resources.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import {
    advanceStagedBuild,
    cancelStagedBuild,
    createStagedBuild
} from "../economy/StockpileSpending.js";

const PAY_FROM_TOTAL = (match, entry, pay) => pay(match);

/**
 * A saved match has its queues as plain data. Every queue of every side becomes
 * a ProductionQueue again here, when the match is loaded, before anything reads one.
 */
export function restoreProductionQueues(match) {
    const revive = (saved) => (!saved || saved instanceof ProductionQueue ? saved : Object.assign(new ProductionQueue(), saved));
    for (const yard of Object.values(match?.construction ?? {})) {
        if (!yard) continue;
        if (yard.queue) yard.queue = revive(yard.queue);
        for (const [capability, queue] of Object.entries(yard.unitQueues ?? {})) yard.unitQueues[capability] = revive(queue);
    }
    return match;
}

/** Ids of the finished, active buildings of `producerType` owned by `faction`, oldest first. */
export function activeProducers(entities, faction, producerType) {
    const ids = [];
    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const building = entity.getComponent("BuildingComponent");
        if (
            building &&
            (building.playerId ?? building.faction) === faction &&
            building.buildingType === producerType &&
            !building.constructing
        ) {
            ids.push(entity.id);
        }
    }
    return ids.sort((a, b) => a - b);
}

export class ProductionQueue {
    constructor({
        faction,
        producerType
    } = {}) {
        this.faction = faction;
        this.producerType = producerType;
        this.items = [];
        this.nextEntrySeq = 1;
    }

    get length() {
        return this.items.length;
    }

    /** Put a unit or building recipe in the line of the building `payer`. */
    enqueue({
        itemId,
        category = "unit",
        cost = {},
        costs = null,
        buildTimeMs = 5000,
        totalSteps = null,
        payer = null,
        payerX = null,
        payerY = null
    }) {
        if (!itemId) {
            return { ok: false, reason: "invalid-item", entry: null };
        }

        const duration = Math.max(1, Math.trunc(Number(buildTimeMs) || 5000));
        const steps = totalSteps !== null
            ? Math.max(1, Math.trunc(Number(totalSteps) || 1))
            : Math.max(1, Math.round(duration / 1000));
        const id = `${this.faction}:${this.producerType}:${this.nextEntrySeq++}`;
        const build = createStagedBuild({
            id,
            faction: this.faction,
            cost: costs !== null ? costs : cost,
            totalSteps: steps
        });

        const entry = {
            id,
            itemId,
            category,
            buildTimeMs: duration,
            payer, // the building that makes it, whose base also pays (see baseStocks.js)
            payerX: Number.isFinite(payerX) ? payerX : null,
            payerY: Number.isFinite(payerY) ? payerY : null,
            progressMs: 0,
            build,
            waitingForExit: false,
            paused: false,
            missingResource: null,
            missingLabel: null,
            pausedMessage: null
        };
        this.items.push(entry);
        return { ok: true, entry, position: this.items.length - 1 };
    }

    /**
     * Cancel an entry by queue index or last matching `itemId` (classic RTS
     * right-click behavior) and refund all already-paid resources. `line`
     * limits the search by `itemId` to the entries of one building.
     */
    cancel(match, itemIdOrIndex, payFrom = PAY_FROM_TOTAL, line = this.items) {
        let idx = -1;
        if (typeof itemIdOrIndex === "number" && Number.isInteger(itemIdOrIndex)) {
            if (itemIdOrIndex >= 0 && itemIdOrIndex < this.items.length) {
                idx = itemIdOrIndex;
            }
        } else {
            for (let i = this.items.length - 1; i >= 0; i--) {
                if (this.items[i].itemId === itemIdOrIndex && line.includes(this.items[i])) {
                    idx = i;
                    break;
                }
            }
        }
        if (idx < 0) {
            return { ok: false, reason: "not-found", entry: null, refunded: null };
        }
        const [entry] = this.items.splice(idx, 1);
        const refunded = match ? payFrom(match, entry, (stock) => cancelStagedBuild(stock, entry.build)) : null;
        return { ok: true, entry, refunded };
    }

    /**
     * What each of the `producers` (building ids, oldest first) has in its own
     * line: `Map(id -> entries)`. The orders of a building that is gone, and
     * those given to none, wait at the end of the oldest one's line.
     */
    linesOf(producers) {
        const lines = new Map(producers.map((id) => [id, []]));
        if (lines.size === 0) return lines;
        for (const entry of this.items) lines.get(entry.payer)?.push(entry);
        lines.get(producers[0]).push(...this.items.filter(({ payer }) => !lines.has(payer)));
        return lines;
    }

    /** The building with the shortest line, the oldest on a tie, or null. */
    freeProducer(producers) {
        let best = null;
        let shortest = Infinity;
        for (const [id, line] of this.linesOf(producers)) {
            if (line.length < shortest) [best, shortest] = [id, line.length];
        }
        return best;
    }

    /**
     * Advance production by `dtMs` in each of the `producers`: every building
     * makes the first item in its own line, and only that one.
     * `payFrom(match, entry, pay)` calls `pay` with the stock that pays for an entry.
     * `options.speedOf(producerId, line)` scales (or pauses at `0`) that producer.
     * `options.canComplete(entry, producerId)` holds the finished item at 100% when false.
     */
    update(dtMs, match, producers, payFrom = PAY_FROM_TOTAL, options = {}) {
        const completed = [];
        if (dtMs <= 0) return { completed };
        const { speedOf = null, canComplete = null } = options || {};
        for (const [producerId, line] of this.linesOf(producers).entries()) {
            const speed = typeof speedOf === "function" ? speedOf(producerId, line) : 1;
            if (speed <= 0) continue;
            completed.push(...this.advanceLine(line, dtMs * speed, match, payFrom, canComplete, producerId));
        }
        if (completed.length > 0) this.items = this.items.filter((entry) => !completed.includes(entry));
        return { completed };
    }

    /** @returns {object[]} the entries of this line that were finished */
    advanceLine(line, dtMs, match, payFrom, canComplete = null, producerId = null) {
        const completed = [];
        let remainingMs = dtMs;
        while (line.length > 0 && remainingMs > 0) {
            const entry = line[0];
            const stepDurationMs = entry.buildTimeMs / entry.build.totalSteps;

            // Pay for each step threshold before progressing past it
            let blocked = false;
            while (!entry.build.completed) {
                const nextThresholdMs = entry.build.completedSteps * stepDurationMs;
                if (entry.progressMs + remainingMs + 1e-6 < nextThresholdMs) {
                    entry.progressMs += remainingMs;
                    remainingMs = 0;
                    break;
                }

                const stepResult = payFrom(match, entry, (stock) => advanceStagedBuild(stock, entry.build));
                if (stepResult.status === "paused") {
                    entry.paused = true;
                    entry.missingResource = stepResult.missingResource;
                    entry.missingLabel = stepResult.missingLabel;
                    entry.pausedMessage = stepResult.pausedMessage;
                    entry.progressMs = Math.max(entry.progressMs, nextThresholdMs);
                    blocked = true;
                    break;
                }

                entry.paused = false;
                entry.waitingForExit = false;
                entry.missingResource = null;
                entry.missingLabel = null;
                entry.pausedMessage = null;
            }

            if (blocked) break;

            if (entry.build.completed) {
                const finishRemain = Math.max(0, entry.buildTimeMs - entry.progressMs);
                if (remainingMs + 1e-6 >= finishRemain) {
                    if (typeof canComplete === "function" && !canComplete(entry, producerId)) {
                        entry.progressMs = entry.buildTimeMs;
                        entry.waitingForExit = true;
                        entry.paused = true;
                        entry.pausedMessage = "Exit blocked";
                        break;
                    }
                    remainingMs = Math.max(0, remainingMs - finishRemain);
                    entry.progressMs = entry.buildTimeMs;
                    entry.waitingForExit = false;
                    entry.paused = false;
                    entry.pausedMessage = null;
                    line.shift();
                    completed.push(entry);
                } else {
                    entry.progressMs += remainingMs;
                    remainingMs = 0;
                }
            }
        }

        return completed;
    }

    /** Refund and clear all queued items. */
    clear(match) {
        const refundedAll = [];
        while (this.items.length > 0) {
            const entry = this.items.shift();
            if (match) refundedAll.push(cancelStagedBuild(match, entry.build));
        }
        return refundedAll;
    }
}
