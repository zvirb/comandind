/**
 * The building blocks every sound of the game is made of (DS18, Q37): noise,
 * oscillators, plucked strings, struck metal, filters and distortion.
 *
 * Plain arithmetic on Float32Arrays, with no Web Audio and no DOM, so it runs
 * the same in a worker, in Node and in tests. The same seed gives the same sound.
 */

import { createRngFn } from "../../core/seededRandom.js";

export const RATE = 44100;
const TAU = Math.PI * 2;

export const midiToHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** An empty sound of `seconds`. */
export const silence = (seconds) => new Float32Array(Math.max(1, Math.round(seconds * RATE)));

/** A sound from a function of time in seconds. */
export function generate(seconds, fn) {
    const out = silence(seconds);
    for (let i = 0; i < out.length; i++) out[i] = fn(i / RATE, i);
    return out;
}

export function noise(seconds, seed) {
    const random = createRngFn(seed);
    return generate(seconds, () => random() * 2 - 1);
}

/** Falls from 1 by 60 dB in `seconds`, after `attack` seconds of rise. */
export function decay(t, seconds, attack = 0) {
    if (t < attack) return t / attack;
    return Math.exp(-6.908 * (t - attack) / seconds);
}

/** Straight lines between `[time, value]` points; the last value holds. */
export function curve(points, t) {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
        const [t1, v1] = points[i];
        if (t < t1) {
            const [t0, v0] = points[i - 1];
            return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
        }
    }
    return points[points.length - 1][1];
}

/** Multiply by an envelope, in place. */
export function shape(buffer, envelope) {
    for (let i = 0; i < buffer.length; i++) buffer[i] *= envelope(i / RATE);
    return buffer;
}

export function gain(buffer, amount) {
    for (let i = 0; i < buffer.length; i++) buffer[i] *= amount;
    return buffer;
}

/** Add `source` to `target` from `at` seconds on, in place. What doesn't fit is cut off. */
export function add(target, source, amount = 1, at = 0) {
    const offset = Math.round(at * RATE);
    const end = Math.min(source.length, target.length - offset);
    for (let i = Math.max(0, -offset); i < end; i++) target[i + offset] += source[i] * amount;
    return target;
}

/** Several sounds as one: `[sound, amount, at seconds]` each. */
export function mix(seconds, layers) {
    const out = silence(seconds);
    for (const [source, amount, at] of layers) add(out, source, amount, at);
    return out;
}

/** An oscillator whose pitch may move. `frequency` is Hz or a function of time; `wave` gets the phase from 0 to 1. */
export function oscillator(seconds, frequency, wave = sine, phase = 0) {
    const out = silence(seconds);
    const moving = typeof frequency === "function";
    let p = phase;
    for (let i = 0; i < out.length; i++) {
        const step = (moving ? frequency(i / RATE) : frequency) / RATE;
        out[i] = wave(p, step);
        p += step;
        if (p >= 1) p -= 1;
    }
    return out;
}

/** Rounds the edge of a saw or square, so high notes don't whistle (PolyBLEP). */
function edge(p, step) {
    if (p < step) {
        const x = p / step;
        return x + x - x * x - 1;
    }
    if (p > 1 - step) {
        const x = (p - 1) / step;
        return x * x + x + x + 1;
    }
    return 0;
}

export const sine = (p) => Math.sin(TAU * p);
export const saw = (p, step) => 2 * p - 1 - edge(p, step);
export const square = (p, step) => (p < 0.5 ? 1 : -1) + edge(p, step) - edge((p + 0.5) % 1, step);
export const triangle = (p) => 4 * Math.abs(p - 0.5) - 1;

/** Coefficients of the usual two-pole filters (R. Bristow-Johnson's cookbook). */
function coefficients(type, frequency, q, db) {
    const w = TAU * Math.min(RATE * 0.49, Math.max(10, frequency)) / RATE;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0, b1, b2, a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
    switch (type) {
    case "low":
        [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
        break;
    case "high":
        [b0, b1, b2] = [(1 + cos) / 2, -1 - cos, (1 + cos) / 2];
        break;
    case "band":
        [b0, b1, b2] = [alpha, 0, -alpha];
        break;
    case "peak": {
        const a = Math.pow(10, db / 40);
        [b0, b1, b2, a0, a2] = [1 + alpha * a, a1, 1 - alpha * a, 1 + alpha / a, 1 - alpha / a];
        break;
    }
    default:
        throw new Error(`Unknown filter: ${type}`);
    }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** How many samples a moving filter keeps its setting. */
const FILTER_STEP = 32;

/** Filter in place: "low", "high", "band" or "peak" (with `db`). `frequency` is Hz or a function of time. */
export function filter(buffer, type, frequency, q = Math.SQRT1_2, db = 0) {
    const moving = typeof frequency === "function";
    let [b0, b1, b2, a1, a2] = coefficients(type, moving ? frequency(0) : frequency, q, db);
    let z1 = 0;
    let z2 = 0;
    for (let i = 0; i < buffer.length; i++) {
        if (moving && i % FILTER_STEP === 0) [b0, b1, b2, a1, a2] = coefficients(type, frequency(i / RATE), q, db);
        const x = buffer[i];
        const y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b2 * x - a2 * y;
        buffer[i] = y;
    }
    return buffer;
}

/** Soft clipping in place. `bias` makes it lopsided, as in a valve amplifier. */
export function saturate(buffer, drive, bias = 0) {
    const rest = Math.tanh(bias);
    const level = 1 / Math.tanh(Math.max(1, drive));
    for (let i = 0; i < buffer.length; i++) buffer[i] = (Math.tanh(buffer[i] * drive + bias) - rest) * level;
    return buffer;
}

/** Hard distortion at four times the rate, so that what it adds above hearing doesn't fold back as a whistle. */
export function overdrive(buffer, drive, bias = 0.15) {
    const wide = new Float32Array(buffer.length * 4);
    for (let i = 0; i < buffer.length; i++) {
        const next = buffer[i + 1] ?? 0;
        for (let k = 0; k < 4; k++) wide[i * 4 + k] = buffer[i] + (next - buffer[i]) * k / 4;
    }
    saturate(wide, drive, bias);
    // At this rate a filter set to a quarter of a frequency works at that frequency
    filter(wide, "low", 16000 / 4, 0.54);
    filter(wide, "low", 16000 / 4, 1.31);
    const out = new Float32Array(buffer.length);
    for (let i = 0; i < out.length; i++) out[i] = wide[i * 4];
    return out;
}

/**
 * A plucked string (Karplus and Strong): a burst of noise runs round a loop as
 * long as the string and loses its highs on the way. `ring` is how long it takes
 * to die away, `bright` (0 to 1) how much of the highs stays, `pick` where along
 * the string it is struck.
 */
export function pluck(seconds, frequency, { seed = 1, ring = 4, bright = 0.5, pick = 0.13, soft = 6000 } = {}) {
    const out = silence(seconds);
    const period = RATE / frequency;
    const burst = noise((Math.ceil(period) + 1) / RATE, seed);
    filter(burst, "low", soft);
    const comb = Math.max(1, Math.round(period * pick));
    const struck = burst.map((v, i) => v - burst[(i - comb + burst.length) % burst.length]);
    const mean = struck.reduce((sum, v) => sum + v, 0) / struck.length;
    const size = Math.ceil(period) + 4;
    const line = new Float32Array(size);
    const loss = Math.pow(10, -3 / (frequency * ring));
    const damp = 0.5 * (1 - bright); // how much of the neighbour is mixed in
    const delay = period - damp;
    let last = 0;
    for (let i = 0; i < out.length; i++) {
        const from = i - delay;
        const base = Math.floor(from);
        const part = from - base;
        const a = base >= 0 ? line[base % size] : 0;
        const b = base + 1 >= 0 ? line[(base + 1) % size] : 0;
        const back = a + (b - a) * part;
        const value = (back * (1 - damp) + last * damp) * loss + (i < struck.length ? struck[i] - mean : 0);
        last = back;
        line[i % size] = value;
        out[i] = value;
    }
    return out;
}

/** Struck metal or glass: `[frequency, amount, seconds to die away]` for each tone it rings with. */
export function struck(seconds, tones, { attack = 0.0005, seed = 1 } = {}) {
    const random = createRngFn(seed);
    const out = silence(seconds);
    for (const [frequency, amount, ring] of tones) {
        const phase = random();
        add(out, shape(oscillator(seconds, frequency, sine, phase), (t) => decay(t, ring, attack)), amount);
    }
    return out;
}

/** The sound of a small room or hall around a sound, in place: four echoes that feed each other. */
export function room(buffer, { size = 1, ring = 0.5, amount = 0.25, dark = 3500 } = {}) {
    const lengths = [0.0297, 0.0371, 0.0411, 0.0437].map((s) => Math.round(s * size * RATE));
    const lines = lengths.map((n) => new Float32Array(n));
    const backs = lengths.map((n) => Math.pow(10, -3 * n / RATE / ring));
    const smooth = Math.exp(-TAU * dark / RATE);
    const held = [0, 0, 0, 0];
    for (let i = 0; i < buffer.length; i++) {
        const outs = lines.map((line, k) => (held[k] = line[i % lengths[k]] * (1 - smooth) + held[k] * smooth));
        const half = (outs[0] + outs[1] + outs[2] + outs[3]) / 2;
        for (let k = 0; k < 4; k++) lines[k][i % lengths[k]] = buffer[i] + (outs[k] - half) * backs[k];
        buffer[i] += half * amount * 2;
    }
    return buffer;
}

export function peakOf(...channels) {
    let peak = 0;
    for (const channel of channels) for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]));
    return peak;
}

/** Bring all channels to one peak level, and let the end fade so that nothing clicks. */
export function finish(channels, level = 0.9, fade = 0.008) {
    const peak = peakOf(...channels);
    for (const channel of channels) {
        if (peak > 0) gain(channel, level / peak);
        const n = Math.min(channel.length, Math.round(fade * RATE));
        for (let i = 0; i < n; i++) channel[channel.length - 1 - i] *= i / n;
    }
    return channels;
}
