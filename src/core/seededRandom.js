/**
 * Deterministic seeded random number generator (E02).
 *
 * Uses Mulberry32 (32-bit unsigned integer state) so every simulation, AI, and
 * map-generation roll is reproducible from a single match seed. Pure module:
 * no DOM, PIXI, or Math.random calls.
 */

export const DEFAULT_RNG_SEED = 1;

let nonDetCounter = 0;

/** Normalize any seed value to an unsigned 32-bit integer. */
export function normalizeRngSeed(seed = DEFAULT_RNG_SEED) {
    if (typeof seed === "number" && Number.isFinite(seed)) {
        return (Math.trunc(seed) >>> 0);
    }
    if (typeof seed === "string" && seed.length > 0) {
        let hash = 2166136261;
        for (let i = 0; i < seed.length; i++) {
            hash ^= seed.charCodeAt(i);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
        return hash >>> 0;
    }
    return DEFAULT_RNG_SEED;
}

/** Deterministically derive a child uint32 seed from a parent seed and salt. */
export function deriveSeed(baseSeed, salt) {
    const a = normalizeRngSeed(baseSeed);
    const b = normalizeRngSeed(salt);
    let h = (a ^ Math.imul(b, 0x9e3779b1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Generate a fresh seed for New Game setup ONLY (outside simulation ticks).
 * Uses Web Crypto when available and never touches Math.random().
 */
export function generateFreshSeed() {
    nonDetCounter = (nonDetCounter + 1) >>> 0;
    const cryptoObj = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
        const buf = new Uint32Array(1);
        cryptoObj.getRandomValues(buf);
        return (buf[0] % 900000) + 100000;
    }
    const mixed = deriveSeed(Date.now(), nonDetCounter);
    return (mixed % 900000) + 100000;
}

/**
 * Deterministic Mulberry32 PRNG instance with save/restore state support.
 */
export class SeededRNG {
    constructor(seed = DEFAULT_RNG_SEED) {
        this.seed = normalizeRngSeed(seed);
        this.state = this.seed;
    }

    /** Next unsigned 32-bit integer. */
    nextUint32() {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0);
    }

    /** Next floating-point value in `[0, 1)`. */
    next() {
        return this.nextUint32() / 4294967296;
    }

    /** Next integer in `[min, max)`. */
    nextInt(min, max) {
        const lo = Math.ceil(min);
        const hi = Math.floor(max);
        if (hi <= lo) return lo;
        return lo + Math.floor(this.next() * (hi - lo));
    }

    /** Next float in `[min, max)`. */
    nextFloat(min = 0, max = 1) {
        return min + this.next() * (max - min);
    }

    /** True with probability `p` in `[0, 1]`. */
    chance(probability) {
        return this.next() < probability;
    }

    /** Pick a deterministic element from a non-empty array. */
    pick(items) {
        if (!Array.isArray(items) || items.length === 0) return undefined;
        return items[Math.floor(this.next() * items.length)];
    }

    /** Return a Fisher-Yates shuffled copy of `items`. */
    shuffle(items) {
        const copy = items.slice();
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(this.next() * (i + 1));
            const tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
        }
        return copy;
    }

    /** Snapshot internal 32-bit state for save/load. */
    getState() {
        return this.state >>> 0;
    }

    /** Restore internal 32-bit state from save/load. */
    setState(state) {
        this.state = (Math.trunc(Number(state)) >>> 0);
    }

    /** Derive an independent child generator without advancing this stream. */
    fork(salt) {
        return new SeededRNG(deriveSeed(this.state, salt));
    }
}

/** Create a SeededRNG instance. */
export function createSeededRng(seed = DEFAULT_RNG_SEED) {
    return new SeededRNG(seed);
}

/** Create a callable `() => number` drop-in replacement for Math.random. */
export function createRngFn(seed = DEFAULT_RNG_SEED) {
    const rng = new SeededRNG(seed);
    return () => rng.next();
}
