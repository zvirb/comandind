/**
 * Deterministic shared blackboard memory for AI opponents (AI01).
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

function cloneValue(value) {
    if (value === null || value === undefined) return value;
    if (typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(cloneValue);
    const out = {};
    for (const key of Object.keys(value)) {
        out[key] = cloneValue(value[key]);
    }
    return out;
}

export class Blackboard {
    constructor(initial = {}) {
        this.data = new Map();
        if (initial && typeof initial === "object") {
            for (const [key, value] of Object.entries(initial)) {
                this.data.set(key, value);
            }
        }
    }

    get(key, fallback = undefined) {
        return this.data.has(key) ? this.data.get(key) : fallback;
    }

    set(key, value) {
        this.data.set(key, value);
        return value;
    }

    has(key) {
        return this.data.has(key);
    }

    delete(key) {
        return this.data.delete(key);
    }

    increment(key, delta = 1) {
        const next = (Number(this.get(key, 0)) || 0) + Number(delta || 0);
        this.data.set(key, next);
        return next;
    }

    keys() {
        return Array.from(this.data.keys()).sort();
    }

    clear() {
        this.data.clear();
    }

    /** Plain JSON-safe snapshot sorted by key for deterministic save/load & debugging. */
    snapshot() {
        const out = {};
        for (const key of this.keys()) {
            out[key] = cloneValue(this.data.get(key));
        }
        return out;
    }
}
