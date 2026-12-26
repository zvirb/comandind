/**
 * Per-factory production queues with staged EC04 recipe spending (B04).
 *
 * Each producer queue holds up to 5 items (`MAX_QUEUE_PER_FACTORY = 5`).
 * Extra finished factories of the same type accelerate production speed
 * (`1 + (count - 1) * EXTRA_FACTORY_BONUS`). Costs are deducted incrementally
 * via `StockpileSpending`; missing resources pause the active item cleanly
 * and name the shortage; cancelling refunds all already-paid resources.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import {
    advanceStagedBuild,
    cancelStagedBuild,
    createStagedBuild
} from "../economy/StockpileSpending.js";

export const MAX_QUEUE_PER_FACTORY = 5;
export const EXTRA_FACTORY_BONUS = 0.5;

const PAY_FROM_TOTAL = (match, entry, pay) => pay(match);

/** Production speed multiplier for `factoryCount` finished producer buildings. */
export function productionSpeedMultiplier(factoryCount, bonusPerExtra = EXTRA_FACTORY_BONUS) {
    const count = Math.max(0, Math.trunc(Number(factoryCount) || 0));
    if (count === 0) return 0;
    return 1 + (count - 1) * Math.max(0, Number(bonusPerExtra) || 0);
}

/** Count finished, active buildings matching `producerType` owned by `faction`. */
export function countActiveFactories(entities, faction, producerType) {
    let count = 0;
    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const building = entity.getComponent("BuildingComponent");
        if (
            building &&
            building.faction === faction &&
            building.buildingType === producerType &&
            !building.constructing
        ) {
            count++;
        }
    }
    return count;
}

export class ProductionQueue {
    constructor({
        faction,
        producerType,
        maxLength = MAX_QUEUE_PER_FACTORY,
        speedPerExtraFactory = EXTRA_FACTORY_BONUS
    } = {}) {
        this.faction = faction;
        this.producerType = producerType;
        this.maxLength = Math.max(1, Math.trunc(Number(maxLength) || MAX_QUEUE_PER_FACTORY));
        this.speedPerExtraFactory = Math.max(0, Number(speedPerExtraFactory) || 0);
        this.items = [];
        this.nextEntrySeq = 1;
        this.lastSpeedMultiplier = 0;
    }

    get length() {
        return this.items.length;
    }

    get isFull() {
        return this.items.length >= this.maxLength;
    }

    /** Enqueue a unit or building recipe (up to `maxLength`, default 5). */
    enqueue({
        itemId,
        category = "unit",
        cost = {},
        costs = null,
        buildTimeMs = 5000,
        totalSteps = null,
        payer = null
    }) {
        if (!itemId) {
            return { ok: false, reason: "invalid-item", entry: null };
        }
        if (this.isFull) {
            return { ok: false, reason: "queue-full", entry: null };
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
            payer, // the building whose base pays, see baseStocks.js
            progressMs: 0,
            build,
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
     * right-click behavior) and refund all already-paid resources.
     */
    cancel(match, itemIdOrIndex, payFrom = PAY_FROM_TOTAL) {
        let idx = -1;
        if (typeof itemIdOrIndex === "number" && Number.isInteger(itemIdOrIndex)) {
            if (itemIdOrIndex >= 0 && itemIdOrIndex < this.items.length) {
                idx = itemIdOrIndex;
            }
        } else {
            for (let i = this.items.length - 1; i >= 0; i--) {
                if (this.items[i].itemId === itemIdOrIndex) {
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
     * Advance queued production by `dtMs` scaled by active `factoryCount`.
     * `payFrom(match, entry, pay)` calls `pay` with the stock that pays for an entry.
     */
    update(dtMs, match, factoryCount = 1, payFrom = PAY_FROM_TOTAL) {
        const speedMultiplier = productionSpeedMultiplier(factoryCount, this.speedPerExtraFactory);
        this.lastSpeedMultiplier = speedMultiplier;
        const completed = [];

        if (this.items.length === 0 || speedMultiplier <= 0 || dtMs <= 0) {
            return { completed, paused: null, active: this.items[0] || null, speedMultiplier };
        }

        let remainingEffectiveMs = dtMs * speedMultiplier;
        let pausedEntry = null;

        while (this.items.length > 0 && remainingEffectiveMs > 0) {
            const entry = this.items[0];
            const stepDurationMs = entry.buildTimeMs / entry.build.totalSteps;

            // Pay for each step threshold before progressing past it
            let blocked = false;
            while (!entry.build.completed) {
                const nextThresholdMs = entry.build.completedSteps * stepDurationMs;
                if (entry.progressMs + remainingEffectiveMs + 1e-6 < nextThresholdMs) {
                    entry.progressMs += remainingEffectiveMs;
                    remainingEffectiveMs = 0;
                    break;
                }

                const stepResult = payFrom(match, entry, (stock) => advanceStagedBuild(stock, entry.build));
                if (stepResult.status === "paused") {
                    entry.paused = true;
                    entry.missingResource = stepResult.missingResource;
                    entry.missingLabel = stepResult.missingLabel;
                    entry.pausedMessage = stepResult.pausedMessage;
                    entry.progressMs = Math.max(entry.progressMs, nextThresholdMs);
                    pausedEntry = entry;
                    blocked = true;
                    break;
                }

                entry.paused = false;
                entry.missingResource = null;
                entry.missingLabel = null;
                entry.pausedMessage = null;
            }

            if (blocked) break;

            if (entry.build.completed) {
                const finishRemain = Math.max(0, entry.buildTimeMs - entry.progressMs);
                if (remainingEffectiveMs + 1e-6 >= finishRemain) {
                    remainingEffectiveMs = Math.max(0, remainingEffectiveMs - finishRemain);
                    entry.progressMs = entry.buildTimeMs;
                    this.items.shift();
                    completed.push(entry);
                } else {
                    entry.progressMs += remainingEffectiveMs;
                    remainingEffectiveMs = 0;
                }
            }
        }

        return {
            completed,
            paused: pausedEntry,
            active: this.items[0] || null,
            speedMultiplier
        };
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

    /** UI-ready status snapshot for sidebars and build buttons. */
    getStatus() {
        const active = this.items[0] || null;
        return {
            faction: this.faction,
            producerType: this.producerType,
            maxLength: this.maxLength,
            count: this.items.length,
            isFull: this.isFull,
            speedMultiplier: this.lastSpeedMultiplier,
            active: active
                ? {
                    itemId: active.itemId,
                    category: active.category,
                    progress: Math.min(1, active.progressMs / active.buildTimeMs),
                    paused: active.paused,
                    missingResource: active.missingResource,
                    missingLabel: active.missingLabel,
                    pausedMessage: active.pausedMessage
                }
                : null,
            items: this.items.map((e) => ({
                id: e.id,
                itemId: e.itemId,
                category: e.category,
                progress: Math.min(1, e.progressMs / e.buildTimeMs),
                paused: e.paused,
                missingResource: e.missingResource,
                pausedMessage: e.pausedMessage
            }))
        };
    }
}
