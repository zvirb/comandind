/**
 * The band (AU06, DS18): drums and works machinery, bass, guitars through a
 * valve amplifier, brass, organ and a few 1950s oddities, all made from
 * arithmetic by synth/dsp.js. No recordings.
 *
 * A tuned instrument is rendered once for each note a song needs, as long as
 * that song holds it. `release` is how many seconds a note takes to stop when
 * it is let go.
 */

import {
    add, curve, decay, filter, finish, generate, midiToHz, mix, noise, oscillator, overdrive,
    pluck, room, saturate, saw, shape, silence, sine, square, struck
} from "../synth/dsp.js";

const both = (make) => [make(0), make(1)];

// ---- drums --------------------------------------------------------------------

const hiss = (seconds, seed, type, frequency, q, ring, attack = 0.0004) =>
    shape(filter(noise(seconds, seed), type, frequency, q), (t) => decay(t, ring, attack));

const drop = (seconds, from, to, fall, ring) =>
    shape(oscillator(seconds, (t) => to + (from - to) * Math.exp(-t / fall)), (t) => decay(t, ring, 0.0008));

function kick({ from = 210, to = 47, ring = 0.34, click = 0.5, drive = 2.2 }) {
    const out = mix(0.45, [
        [drop(0.45, from, to, 0.024, ring), 1.4],
        [drop(0.45, 900, 200, 0.004, 0.02), click],
        [hiss(0.45, 3, "band", 3300, 0.8, 0.012), click]
    ]);
    return [filter(saturate(out, drive), "high", 30)];
}

/** The two skins, the wires under them and the short hall of an old break. */
function snare(version, { low = 186, wires = 0.17, crack = 1, hall = 0.3 }) {
    const pitch = 1 + (version - 1) * 0.012;
    return both((side) => {
        const out = mix(0.5, [
            [drop(0.5, low * 1.7 * pitch, low * pitch, 0.012, 0.13), 0.9],
            [drop(0.5, low * 2.4, low * 1.78 * pitch, 0.01, 0.08), 0.5],
            [hiss(0.5, 11 + version * 5, "high", 1700, 0.7, wires), 0.75],
            [hiss(0.5, 12 + version * 5, "band", 4800, 0.6, 0.05), 0.9 * crack],
            [hiss(0.5, 13 + version * 5, "band", 950, 0.9, 0.05), 1 * crack]
        ]);
        saturate(out, 2.3);
        room(out, { size: 0.9 + side * 0.13, ring: hall, amount: 0.22, dark: 5200 });
        return shape(out, (t) => curve([[0, 1], [0.24, 0.9], [0.42, 0], [0.5, 0]], t));
    });
}

/** Six squares that don't fit together: the ring of thin metal. */
function sheetMetal(seconds, base, seed) {
    const out = silence(seconds);
    [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].forEach((ratio, i) => add(out, oscillator(seconds, base * ratio, square, (seed * 0.137 + i * 0.31) % 1), 0.16));
    return out;
}

function hat(version, ring) {
    const seconds = Math.max(0.09, ring * 1.3);
    const out = mix(seconds, [[filter(sheetMetal(seconds, 415 + version * 6, version), "band", 9800, 0.8), 1.6], [filter(noise(seconds, 21 + version), "high", 7600), 0.55]]);
    filter(out, "high", 6200);
    return [shape(out, (t) => decay(t, ring, 0.0008))];
}

function cymbal({ seconds, base, high, ring, bow = 0 }) {
    return both((side) => {
        const out = mix(seconds, [
            [filter(sheetMetal(seconds, base * (1 + side * 0.011), 2 + side), "high", high), 0.7],
            [filter(noise(seconds, 31 + side), "band", 6800, 0.5), 0.8]
        ]);
        shape(out, (t) => decay(t, ring, 0.002) + 0.5 * decay(t, 0.12));
        if (bow) add(out, struck(seconds, [[3120, 1, 0.5], [4710, 0.6, 0.4], [5980, 0.4, 0.3]]), bow);
        return out;
    });
}

/** Many hands at once: three quick bursts and the room they stand in. */
function clap(version) {
    return both((side) => {
        const burst = (n) => hiss(0.4, 111 + version * 7 + n + side * 31, "band", 1250, 0.9, 0.022);
        const out = mix(0.4, [
            [burst(0), 0.8, 0], [burst(1), 0.9, 0.0095 + side * 0.001], [burst(2), 0.8, 0.0195],
            [hiss(0.4, 118 + version * 7 + side * 31, "band", 1400, 0.7, 0.24), 0.75, 0.028],
            [hiss(0.4, 119 + version, "high", 3800, 0.7, 0.07), 0.3, 0.028]
        ]);
        return filter(saturate(out, 1.6), "high", 480);
    });
}

/** A tall hand drum with a tight skin. */
const conga = (pitch) => [saturate(mix(0.4, [
    [drop(0.4, pitch * 1.14, pitch, 0.02, 0.26), 1.1],
    [struck(0.4, [[pitch * 1.59, 0.4, 0.09], [pitch * 2.3, 0.25, 0.05]]), 0.7],
    [hiss(0.4, 98, "band", pitch * 6, 0.8, 0.02), 0.6]
]), 1.4)];

const tom = (pitch) => [saturate(mix(0.6, [[drop(0.6, pitch * 1.9, pitch, 0.04, 0.42), 1.3], [hiss(0.6, 41, "band", pitch * 9, 0.7, 0.04), 0.7]]), 1.8)];

/** A big press or a girder that is hit: the industrial half of the drum kit. */
function anvil(version, note) {
    return both((side) => {
        const out = mix(0.9, [
            [struck(0.9, [[note, 1, 0.5], [note * 1.51, 0.8, 0.42], [note * 2.43, 0.6, 0.3], [note * 3.77, 0.45, 0.22], [note * 5.12, 0.3, 0.12]], { seed: version + side * 3 }), 0.55],
            [hiss(0.9, 51 + version, "band", 2700, 0.8, 0.03), 1]
        ]);
        saturate(out, 1.8);
        return room(out, { size: 1.8 + side * 0.2, ring: 0.8, amount: 0.25, dark: 3600 });
    });
}

function stamp() {
    return both((side) => {
        const out = mix(0.9, [
            [drop(0.9, 160, 41, 0.035, 0.5), 1.5],
            [hiss(0.9, 61, "band", 480, 0.8, 0.12), 1.7],
            [struck(0.9, [[233, 1, 0.4], [397, 0.7, 0.3], [871, 0.4, 0.2]], { seed: 4 + side }), 0.5]
        ]);
        return room(saturate(out, 2.4), { size: 2.4 + side * 0.3, ring: 1, amount: 0.3, dark: 1900 });
    });
}

const steam = () => [shape(filter(noise(0.6, 71), "band", (t) => 6800 - 4200 * t, 0.7), (t) => curve([[0, 0], [0.05, 0.9], [0.3, 0.5], [0.6, 0]], t))];
const relay = (version) => [mix(0.05, [[hiss(0.05, 81 + version, "band", 3100 + version * 320, 2, 0.007), 1.2], [struck(0.05, [[2400 + version * 210, 1, 0.02]]), 0.4]])];
const shaker = (version) => [shape(filter(noise(0.1, 91 + version), "band", 7200, 1), (t) => curve([[0, 0], [0.025, 1], [0.09, 0], [0.1, 0]], t))];

/** The goblet drum of North Africa: low in the middle of the skin, dry at the rim. */
const darbukaLow = () => [saturate(mix(0.42, [[drop(0.42, 175, 92, 0.018, 0.3), 1.2], [hiss(0.42, 95, "band", 520, 0.8, 0.04), 0.8]]), 1.5)];
const darbukaRim = (version) => [mix(0.16, [[struck(0.16, [[640 + version * 14, 1, 0.07], [1370, 0.8, 0.05], [2280, 0.5, 0.03]], { seed: version }), 0.6], [hiss(0.16, 97 + version, "band", 2900, 1, 0.025), 1.2]])];

// ---- strings ------------------------------------------------------------------

/** The amplifier's speaker: nothing below or above, and a bark in the middle. */
function speaker(buffer, { top = 4700, bark = 4 } = {}) {
    filter(buffer, "high", 78);
    filter(buffer, "peak", 120, 1, 3);
    filter(buffer, "peak", 430, 1, -4);
    filter(buffer, "peak", 2300, 0.9, bark);
    filter(buffer, "low", top, 0.9);
    return filter(buffer, "low", top * 1.15, 0.6);
}

/** Power chords. The strings meet inside the distortion, which is what makes them growl. Two takes, left and right. */
function guitar(midi, seconds, { muted = false, chord = [0, 7, 12], drive = 26 } = {}) {
    return both((side) => {
        const out = silence(seconds);
        chord.forEach((step, i) => {
            const cents = (side ? 4 : -3) + i * 1.5;
            const string = pluck(seconds, midiToHz(midi + step + cents / 100), {
                seed: 100 + midi * 7 + i * 13 + side * 977, ring: muted ? 0.32 : 5.5, bright: muted ? 0.28 : 0.8, pick: 0.09 + side * 0.02, soft: muted ? 3400 : 7000
            });
            add(out, string, i === 0 ? 0.5 : 0.36, 0.004 + i * (muted ? 0.0012 : 0.0035) + side * 0.004);
        });
        filter(out, "high", muted ? 95 : 130);
        filter(out, "peak", 850, 0.8, 7);
        const loud = overdrive(out, drive * (muted ? 0.8 : 1));
        if (muted) shape(loud, (t) => decay(t, 0.45, 0.001));
        return speaker(loud);
    });
}

/** One string, sung high through the same amplifier, with a hand that shakes it. */
function leadGuitar(midi, seconds) {
    const string = pluck(seconds, midiToHz(midi), { seed: 300 + midi, ring: 9, bright: 0.86, pick: 0.2, soft: 5000 });
    // The shake: read the string a little early and late
    const bent = generate(seconds, (t, i) => {
        const at = Math.max(0, i - 40 - 34 * Math.sin(t * 34) * curve([[0, 0], [0.18, 0], [0.4, 1]], t));
        const base = Math.floor(at);
        return string[base] + ((string[base + 1] ?? 0) - string[base]) * (at - base);
    });
    filter(bent, "high", 200);
    filter(bent, "peak", 1100, 0.8, 6);
    return [speaker(overdrive(bent, 22), { top: 4200, bark: 3 })];
}

/** Funk chops: two or three strings, clean, let go at once. */
function cleanChop(midi, seconds) {
    const out = silence(seconds);
    [0, 3, 7, 10].forEach((step, i) => add(out, pluck(seconds, midiToHz(midi + step), { seed: 400 + midi + i * 11, ring: 1.4, bright: 0.85, pick: 0.08 }), 0.4, i * 0.004));
    filter(out, "high", 260);
    filter(out, "peak", 1800, 0.8, 6);
    return [speaker(saturate(out, 2.2), { top: 6200, bark: 3 })];
}

/** Clean guitar with the shaking amplifier of its day. */
function tremoloGuitar(midi, seconds) {
    const out = pluck(seconds, midiToHz(midi), { seed: 500 + midi, ring: 3.6, bright: 0.72, pick: 0.17 });
    filter(out, "high", 120);
    saturate(out, 1.8);
    shape(out, (t) => 0.72 + 0.28 * Math.sin(t * Math.PI * 2 * 5.6));
    return [room(speaker(out, { top: 5200, bark: 5 }), { size: 0.8, ring: 1.3, amount: 0.3, dark: 4200 })];
}

/**
 * Bass guitar struck with the thumb; `bright` is the snap of a pulled string.
 * The snap sits where small speakers are loudest, so it is kept low and dark:
 * the weight of a note belongs to its low tones (Markus, 27 December 2026).
 */
function bassGuitar(midi, seconds, { bright = 0.26, drive = 1.6, snap = 0.07 } = {}) {
    const hz = midiToHz(midi);
    const out = mix(seconds, [
        [pluck(seconds, hz, { seed: 600 + midi, ring: 2.6, bright, pick: 0.17, soft: 2200 }), 0.6],
        [shape(oscillator(seconds, hz), (t) => decay(t, 1.8, 0.008)), 0.75],
        [hiss(seconds, 601 + midi, "band", 2000, 1.2, 0.01), snap]
    ]);
    filter(out, "high", 36);
    saturate(out, drive);
    return [filter(out, "low", 700 + bright * 2600)];
}

/** Double bass, plucked with the finger. */
const uprightBass = (midi, seconds) => [filter(mix(seconds, [
    [pluck(seconds, midiToHz(midi), { seed: 700 + midi, ring: 1.3, bright: 0.12, pick: 0.24, soft: 1400 }), 1],
    [shape(oscillator(seconds, midiToHz(midi)), (t) => decay(t, 0.9, 0.012)), 0.5],
    [hiss(seconds, 701, "band", 900, 1, 0.02), 0.2]
]), "low", 1800)];

/** A valve oscillator with a filter that closes: the machine's own bass. */
function machineBass(midi, seconds) {
    const hz = midiToHz(midi);
    const out = mix(seconds, [[oscillator(seconds, hz, saw), 0.5], [oscillator(seconds, hz * 1.006, saw), 0.4], [oscillator(seconds, hz / 2, square), 0.32]]);
    filter(out, "low", (t) => 160 + Math.min(1800, hz * 22) * Math.exp(-t / 0.11), 2.6);
    return [saturate(shape(out, (t) => curve([[0, 0], [0.004, 1], [0.3, 0.75], [4, 0.6]], t)), 2)];
}

/**
 * The bass of a garage house record: an organ's low pipes, round and even, with
 * a small knock at the front. The second and third tone carry the line on
 * speakers too small for the first.
 */
function organBass(midi, seconds) {
    const hz = midiToHz(midi);
    const out = silence(seconds);
    for (const [ratio, amount] of [[1, 0.8], [2, 0.42], [3, 0.2], [4, 0.07]]) add(out, oscillator(seconds, hz * ratio), amount);
    shape(out, (t) => curve([[0, 0], [0.005, 1], [0.12, 0.72], [2, 0.55]], t));
    add(out, shape(oscillator(seconds, hz * 6), (t) => decay(t, 0.05, 0.001)), 0.16);
    return [filter(filter(saturate(out, 1.3), "low", 1100), "high", 32)];
}

// ---- brass, keys and voices ---------------------------------------------------

/** Trombones and horns: the lips open the sound as they blow harder. */
function brass(midi, seconds, { rise = 0.045, open = 6, hold = 0.5 } = {}) {
    const hz = midiToHz(midi);
    return both((side) => {
        const out = silence(seconds);
        for (const [cents, amount] of [[-7, 0.3], [0, 0.36], [6, 0.3]]) {
            const bend = 1 + (cents + (side ? 3 : -2)) / 1731;
            add(out, oscillator(seconds, (t) => hz * bend * (1 - 0.02 * Math.exp(-t / 0.02)) * (1 + 0.0035 * Math.sin(t * 32) * Math.min(1, t)), saw, side * 0.37), amount);
        }
        filter(out, "low", (t) => hz * (1 + open * curve([[0, 0.1], [rise, 1], [0.35, hold], [6, hold * 0.8]], t)), 0.9);
        filter(out, "peak", 1300, 1.1, 4);
        shape(out, (t) => curve([[0, 0], [rise * 0.7, 1], [0.3, 0.8], [6, 0.7]], t));
        return saturate(out, 1.6);
    });
}

/** The low end of the brass, held long and far away. */
const brassPad = (midi, seconds) => brass(midi, seconds, { rise: 0.7, open: 2.4, hold: 0.9 });

/** Tone wheels, a turning horn and an amplifier that is a little too small. */
function organ(midi, seconds) {
    const hz = midiToHz(midi);
    return both((side) => {
        const out = silence(seconds);
        for (const [ratio, amount] of [[0.5, 0.4], [1, 0.5], [1.5, 0.3], [2, 0.32], [3, 0.16], [4, 0.12]]) {
            add(out, oscillator(seconds, (t) => hz * ratio * (1 + 0.0022 * Math.sin(t * 41 + side * 2.4)), sine, ratio * 0.21), amount);
        }
        add(out, hiss(seconds, 801, "band", 2400, 1, 0.01), 0.25);
        shape(out, (t) => Math.min(1, t / 0.006) * (0.88 + 0.12 * Math.sin(t * 41 + side * 3.1)));
        return saturate(out, 1.9, 0.1);
    });
}

/** The same organ hit short, for chords between the beats: a woody knock, then the pipes. */
function organStab(midi, seconds) {
    const hz = midiToHz(midi);
    return both((side) => {
        const out = silence(seconds);
        for (const [ratio, amount, ring] of [[1, 0.6, 1.1], [2, 0.36, 0.7], [3, 0.34, 0.22], [4, 0.14, 0.4], [6, 0.1, 0.09]]) {
            add(out, shape(oscillator(seconds, hz * ratio * (1 + side * 0.0012), sine, ratio * 0.17 + side * 0.09), (t) => decay(t, ring, 0.002)), amount);
        }
        return saturate(out, 1.5, 0.08);
    });
}

/** A bright house piano: hard hammers, two strings a hair apart. */
function piano(midi, seconds) {
    const hz = midiToHz(midi);
    return both((side) => {
        const tones = [];
        for (let n = 1; n <= 9 && hz * n < 9000; n++) {
            const stretch = n * Math.sqrt(1 + 0.0005 * n * n);
            const amount = 1 / Math.pow(n, 0.95);
            const ring = 2.4 / Math.pow(n, 0.75);
            tones.push([hz * stretch, amount, ring], [hz * stretch * (1.0009 + side * 0.0006), amount * 0.6, ring * 0.8]);
        }
        const out = mix(seconds, [[struck(seconds, tones, { attack: 0.0015, seed: midi + side * 41 }), 0.4], [hiss(seconds, 860 + midi, "band", 2100, 0.9, 0.018), 0.22]]);
        filter(out, "peak", 2600, 0.8, 4);
        return saturate(out, 1.5);
    });
}

function strings(midi, seconds) {
    const hz = midiToHz(midi);
    return both((side) => {
        const out = silence(seconds);
        [-11, -5, 2, 8, 13].forEach((cents, i) => {
            const own = 1 + (cents + side * 2.5) / 1731;
            add(out, oscillator(seconds, (t) => hz * own * (1 + 0.004 * Math.sin(t * (30 + i * 1.7) + i + side)), saw, (i * 0.23 + side * 0.4) % 1), 0.2);
        });
        filter(out, "low", 2600);
        filter(out, "peak", 950, 1, 2);
        return shape(out, (t) => curve([[0, 0], [0.22, 1], [8, 0.9]], t));
    });
}

/** A men's choir on "oh": a row of throats through the shape of a mouth. */
function choir(midi, seconds) {
    const hz = midiToHz(midi);
    return both((side) => {
        const throats = silence(seconds);
        [-14, -6, 1, 7, 15].forEach((cents, i) => {
            const own = 1 + (cents + side * 3) / 1731;
            add(throats, oscillator(seconds, (t) => hz * own * (1 + 0.006 * Math.sin(t * (27 + i * 2.3) + i * 1.3 + side)), saw, (i * 0.19 + side * 0.3) % 1), 0.2);
        });
        add(throats, noise(seconds, 820 + side), 0.03);
        const out = mix(seconds, [[430, 5, 1.4], [760, 6, 0.8], [2500, 7, 0.16]].map(([formant, q, amount]) => [filter(throats.slice(), "band", formant, q), amount]));
        return shape(out, (t) => curve([[0, 0], [0.3, 1], [8, 0.95]], t));
    });
}

/** The theremin: the crystal's own voice in the first war. */
function theremin(midi, seconds) {
    const hz = midiToHz(midi);
    const out = oscillator(seconds, (t) => hz * (1 - 0.06 * Math.exp(-t / 0.07)) * (1 + 0.013 * Math.sin(t * 36) * curve([[0, 0], [0.15, 0.2], [0.6, 1]], t)),
        (p) => Math.sin(p * Math.PI * 2) + 0.28 * Math.sin(p * Math.PI * 4) + 0.09 * Math.sin(p * Math.PI * 6));
    return [shape(out, (t) => curve([[0, 0], [0.09, 1], [8, 1]], t))];
}

/** Vibraphone, with its fans turning. */
function vibraphone(midi, seconds) {
    const hz = midiToHz(midi);
    return both((side) => shape(struck(seconds, [[hz, 1, 2.6], [hz * 3.98, 0.22, 0.7], [hz * 9.9, 0.05, 0.12]], { attack: 0.002 }), (t) => 0.75 + 0.25 * Math.sin(t * 34 + side * 1.6)));
}

/** Blueglass that rings when a current runs through it. */
const glass = (midi, seconds) => [struck(seconds, [[midiToHz(midi), 1, 1.5], [midiToHz(midi) * 2.76, 0.35, 0.7], [midiToHz(midi) * 5.4, 0.16, 0.3], [midiToHz(midi) * 1.004, 0.5, 1.2]], { attack: 0.002, seed: midi })];

/** Station One's current: a short step of a square wave, dull or open. */
function pulse(midi, seconds) {
    const hz = midiToHz(midi);
    const out = oscillator(seconds, hz, (p) => (p < 0.32 ? 0.7 : -0.33));
    filter(out, "low", (t) => 500 + 2600 * Math.exp(-t / 0.07), 1.8);
    return [shape(out, (t) => decay(t, 0.55, 0.003))];
}

/** Morse from somebody else's radio. */
const morse = (midi, seconds) => [filter(mix(seconds, [[oscillator(seconds, midiToHz(midi)), 1], [noise(seconds, 840), 0.07]]), "band", midiToHz(midi), 1.4)];

const drum = (versions, make) => Object.freeze({ drum: true, versions, make });
const tuned = (release, make) => Object.freeze({ release, make });

/** `level` of a part is set in the songs; here every take has the same peak. */
export const INSTRUMENTS = Object.freeze({
    kick: drum(1, () => kick({})),
    kickHard: drum(1, () => kick({ from: 260, to: 52, ring: 0.24, click: 0.9, drive: 3.2 })),
    kickHouse: drum(1, () => kick({ from: 230, to: 51, ring: 0.36, click: 0.32, drive: 1.7 })),
    snare: drum(3, (v) => snare(v, {})),
    snareTight: drum(3, (v) => snare(v, { low: 232, wires: 0.11, crack: 1.2, hall: 0.2 })),
    clap: drum(3, clap),
    hat: drum(3, (v) => hat(v, 0.05)),
    hatOpen: drum(1, () => hat(1, 0.34)),
    ride: drum(1, () => cymbal({ seconds: 1.1, base: 520, high: 5200, ring: 0.9, bow: 0.28 })),
    crash: drum(1, () => cymbal({ seconds: 2.4, base: 330, high: 3600, ring: 2.1 })),
    tomHigh: drum(1, () => tom(152)),
    tomLow: drum(1, () => tom(84)),
    anvil: drum(2, (v) => anvil(v, 610)),
    anvilLow: drum(1, () => anvil(3, 287)),
    stamp: drum(1, stamp),
    steam: drum(1, steam),
    relay: drum(3, relay),
    shaker: drum(2, shaker),
    darbukaLow: drum(1, darbukaLow),
    darbukaRim: drum(3, darbukaRim),
    congaHigh: drum(1, () => conga(318)),
    congaLow: drum(1, () => conga(214)),
    guitar: tuned(0.06, (midi, s) => guitar(midi, s)),
    guitarMuted: tuned(0.03, (midi, s) => guitar(midi, s, { muted: true })),
    leadGuitar: tuned(0.1, leadGuitar),
    cleanChop: tuned(0.03, cleanChop),
    tremoloGuitar: tuned(0.3, tremoloGuitar),
    bass: tuned(0.04, (midi, s) => bassGuitar(midi, s)),
    bassPop: tuned(0.03, (midi, s) => bassGuitar(midi, s, { bright: 0.6, drive: 1.9, snap: 0.3 })),
    uprightBass: tuned(0.08, uprightBass),
    organBass: tuned(0.04, organBass),
    machineBass: tuned(0.03, machineBass),
    brass: tuned(0.09, (midi, s) => brass(midi, s)),
    brassPad: tuned(0.7, brassPad),
    organ: tuned(0.05, organ),
    organStab: tuned(0.05, organStab),
    piano: tuned(0.12, piano),
    strings: tuned(0.35, strings),
    choir: tuned(0.6, choir),
    theremin: tuned(0.2, theremin),
    vibraphone: tuned(0.5, vibraphone),
    glass: tuned(0.6, glass),
    pulse: tuned(0.03, pulse),
    morse: tuned(0.008, morse)
});

/** One take: `note` is a MIDI number for tuned instruments and the version for drums. */
export function renderVoice(name, note, seconds = 1) {
    const instrument = INSTRUMENTS[name];
    if (!instrument) throw new Error(`Unknown instrument: ${name}`);
    const channels = instrument.drum ? instrument.make(note) : instrument.make(note, seconds + instrument.release);
    return finish(channels, 0.8, instrument.drum ? 0.02 : 0.004);
}

