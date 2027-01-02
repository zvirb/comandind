/**
 * Every sound effect of the game as a recipe (AU02, AU03, DS18). A recipe takes
 * a seed and gives back samples, so no recording is stored or downloaded and
 * each effect comes in several versions.
 *
 * `bus` is the mixer channel, `volume` its level there, `versions` how many
 * takes there are and `gapMs` the shortest time between two of them. When many
 * guns fire in the same instant, what `rolls` is heard one after the other.
 */

import { createRngFn } from "../../core/seededRandom.js";
import {
    RATE, add, curve, decay, filter, finish, gain, generate, mix, noise, oscillator,
    room, saturate, saw, shape, silence, square, struck, triangle
} from "./dsp.js";

const between = (random, a, b) => a + (b - a) * random();

/** Noise with one filter on it that dies away. */
function burst(seconds, seed, type, frequency, q, ring, attack = 0.0005) {
    return shape(filter(noise(seconds, seed), type, frequency, q), (t) => decay(t, ring, attack));
}

/** A low thump whose pitch falls. */
function thump(seconds, from, to, fall, ring) {
    return shape(oscillator(seconds, (t) => to + (from - to) * Math.exp(-t / fall)), (t) => decay(t, ring, 0.001));
}

// ---- weapons ----------------------------------------------------------------

/** Rifles and machine guns: a dry crack, a little body, and the case that falls. */
function smallArms(seed, { seconds = 0.2, body = 190, crack = 2600, weight = 0.6, brass = 0.05 }) {
    const random = createRngFn(seed);
    const pitch = between(random, 0.94, 1.07);
    const out = mix(seconds, [
        [burst(seconds, seed, "band", crack * pitch, 0.6, 0.055), 1.6],
        [burst(seconds, seed + 1, "high", 4200, 0.7, 0.018), 0.7],
        [burst(seconds, seed + 2, "low", 900 * pitch, 0.7, 0.11), 1.1],
        [thump(seconds, body * 2.2 * pitch, body * 0.55, 0.012, 0.09), weight]
    ]);
    saturate(out, 2.4);
    room(out, { size: 0.7, ring: 0.22, amount: 0.16, dark: 5000 });
    const ring = between(random, 4300, 5600);
    add(out, struck(0.08, [[ring, 1, 0.05], [ring * 1.47, 0.6, 0.04]], { seed }), brass, between(random, 0.07, 0.1));
    return [out];
}

/** Tank guns: the bigger, the lower, the longer, and the breech closes after it. */
function cannon(seed, { seconds, low, weight, roar, breechAt }) {
    const random = createRngFn(seed);
    const pitch = between(random, 0.93, 1.06);
    const out = mix(seconds, [
        [thump(seconds, low * 4.2 * pitch, low * pitch, 0.028, seconds * 0.75), weight],
        [burst(seconds, seed, "band", 1500 * pitch, 0.5, 0.07), 1.5],
        [burst(seconds, seed + 1, "high", 3500, 0.7, 0.02), 0.6],
        [shape(filter(noise(seconds, seed + 2), "low", (t) => 220 + roar * Math.exp(-t / 0.09)), (t) => decay(t, seconds * 0.8, 0.002)), 1.5]
    ]);
    saturate(out, 2.6, 0.1);
    room(out, { size: 1.6, ring: seconds * 0.9, amount: 0.2, dark: 1800 });
    if (breechAt) {
        const clack = mix(0.16, [
            [struck(0.16, [[620, 1, 0.09], [1340, 0.7, 0.07], [2210, 0.5, 0.05], [3170, 0.3, 0.04]], { seed }), 0.6],
            [burst(0.16, seed + 5, "band", 1900, 1, 0.03), 0.5]
        ]);
        add(out, clack, 0.09, breechAt);
        add(out, clack, 0.12, breechAt + 0.09);
    }
    return [out];
}

/** A howitzer some way behind the front: hollow, with little crack. The whistle comes with the shell. */
function howitzer(seed) {
    const [out] = cannon(seed, { seconds: 1.3, low: 38, weight: 1.7, roar: 900 });
    filter(out, "peak", 130, 1.4, 6);
    room(out, { size: 2.6, ring: 1.4, amount: 0.3, dark: 900 });
    return [out];
}

function rocketLaunch(seed, { seconds = 0.75, bright = 1 } = {}) {
    const random = createRngFn(seed);
    const pitch = between(random, 0.92, 1.08);
    const flight = filter(noise(seconds, seed), "band", (t) => pitch * bright * (700 + 2300 * Math.exp(-((t - 0.09) ** 2) / 0.02) + 500 * Math.exp(-t / 0.3)), 0.8);
    shape(flight, (t) => curve([[0, 0], [0.03, 1], [0.16, 0.85], [seconds, 0]], t) ** 1.4);
    const crackle = createRngFn(seed + 9);
    const out = mix(seconds, [
        [flight, 2.4],
        [thump(seconds, 170, 52, 0.05, 0.3), 0.9],
        [burst(seconds, seed + 3, "high", 3800, 0.7, 0.25, 0.02), 0.22],
        [shape(filter(generate(seconds, () => (crackle() < 0.012 ? crackle() * 2 - 1 : 0)), "band", 1500, 0.7), (t) => decay(t, 0.7)), 2]
    ]);
    saturate(out, 2);
    return [room(out, { size: 1.4, ring: 0.6, amount: 0.18, dark: 2600 })];
}

function flak(seed) {
    const random = createRngFn(seed);
    const pitch = between(random, 0.92, 1.1);
    const out = mix(0.32, [
        [burst(0.32, seed, "band", 1150 * pitch, 0.9, 0.09), 1.9],
        [thump(0.32, 420 * pitch, 95, 0.016, 0.16), 1.1],
        [burst(0.32, seed + 1, "high", 3000, 0.7, 0.03), 0.6]
    ]);
    saturate(out, 3);
    return [room(out, { size: 0.9, ring: 0.3, amount: 0.2, dark: 3200 })];
}

/** Geneva's guns: a relay clicks, the shot cracks high and dry, and one glass note stays in the air. */
function precisionGun(seed) {
    const random = createRngFn(seed);
    const note = between(random, 2050, 2180);
    const out = silence(0.6);
    add(out, burst(0.02, seed, "band", 3200, 2, 0.008), 0.5);
    add(out, mix(0.5, [
        [burst(0.5, seed + 1, "high", 2400, 0.8, 0.045), 1.5],
        [burst(0.5, seed + 2, "band", 900, 0.7, 0.07), 0.9],
        [thump(0.5, 520, 85, 0.012, 0.12), 0.9]
    ]), 1, 0.035);
    saturate(out, 2.2);
    add(out, struck(0.55, [[note, 1, 0.5], [note * 2.76, 0.35, 0.25], [note * 5.4, 0.12, 0.1]], { seed }), 0.1, 0.04);
    return [room(out, { size: 1.1, ring: 0.4, amount: 0.14, dark: 6000 })];
}

/** The Syndicate's beam, only in 2050: a charge that rises, then a tearing hiss. */
function beam(seed) {
    const seconds = 0.8;
    const charge = shape(filter(oscillator(seconds, (t) => 180 + 1500 * Math.min(1, t / 0.3) ** 2, saw), "low", 3400), (t) => curve([[0, 0], [0.29, 0.6], [0.32, 0], [seconds, 0]], t));
    const tear = filter(noise(seconds, seed), "band", (t) => 4200 - 2600 * Math.max(0, t - 0.3), 1.1);
    const hum = oscillator(seconds, (t) => 118 + 6 * Math.sin(t * 190), saw);
    const open = (t) => curve([[0, 0], [0.3, 0], [0.31, 1], [0.55, 0.7], [seconds, 0]], t);
    const out = mix(seconds, [[charge, 0.6], [shape(tear, open), 2], [shape(filter(hum, "low", 1900), open), 0.7]]);
    return [saturate(out, 1.8)];
}

/** A bomb on its way down: the whistle falls as it comes. */
function bombFall(seed) {
    const random = createRngFn(seed);
    const top = between(random, 1500, 1750);
    const seconds = 0.9;
    const pitch = (t) => top * Math.pow(0.42, t / seconds);
    const out = mix(seconds, [
        [oscillator(seconds, (t) => pitch(t) * (1 + 0.006 * Math.sin(t * 38))), 0.7],
        [filter(noise(seconds, seed), "band", pitch, 9), 3]
    ]);
    return [shape(out, (t) => curve([[0, 0], [0.12, 0.5], [0.8, 1], [seconds, 0]], t))];
}

// ---- hits and explosions ----------------------------------------------------

/** Sub-bass, fire that rolls away and debris that comes down after it. */
function explosion(seed, { seconds, low, body, debris, crack = 1, distance = 1 }) {
    const random = createRngFn(seed);
    const pitch = between(random, 0.9, 1.1);
    const roll = filter(noise(seconds, seed + 1), "low", (t) => 130 + body * pitch * Math.exp(-t / (seconds * 0.13)), 0.8);
    const rumble = filter(noise(seconds, seed + 2), "low", 95 * pitch, 1.1);
    const wobble = between(random, 9, 14);
    const make = (side) => {
        const out = mix(seconds, [
            [thump(seconds, low * 3.4 * pitch, low * pitch, 0.05 * distance, seconds * 0.55), 1.7],
            [burst(seconds, seed + 3 + side, "band", 1300 * pitch, 0.5, 0.09), 1.5 * crack],
            [shape(roll.slice(), (t) => decay(t, seconds * 0.85, 0.004) * (1 + 0.28 * Math.sin(t * wobble + side))), 2],
            [shape(rumble.slice(), (t) => decay(t, seconds, 0.05)), 4.5]
        ]);
        saturate(out, 2.8, 0.12);
        // Earth and splinters: many small knocks that get fewer
        const falling = createRngFn(seed + 40 + side);
        for (let i = 0; i < debris; i++) {
            const at = seconds * (0.16 + 0.72 * falling() ** 1.4);
            const knock = between(falling, 380, 2600);
            add(out, burst(0.05, seed + 100 + i + side * 50, "band", knock, 3, between(falling, 0.015, 0.05)), between(falling, 0.08, 0.34) * (1 - at / seconds), at);
        }
        return room(out, { size: 1.5 + distance + side * 0.09, ring: seconds * 0.8, amount: 0.22, dark: 1500 });
    };
    return [make(0), make(1)];
}

/** Flak in the sky: a hollow crack with no earth in it. */
function airBurst(seed) {
    const out = mix(0.7, [
        [burst(0.7, seed, "band", 700, 0.7, 0.16), 2],
        [burst(0.7, seed + 1, "high", 2600, 0.7, 0.04), 0.8],
        [thump(0.7, 260, 70, 0.03, 0.25), 1.1]
    ]);
    saturate(out, 2.2);
    return [room(out, { size: 2.2, ring: 0.9, amount: 0.3, dark: 2200 })];
}

/** A bullet that hits earth, stone or armour; one in three sings away. */
function bulletHit(seed, version) {
    const random = createRngFn(seed);
    const out = mix(0.28, [[burst(0.28, seed, "band", between(random, 900, 2100), 1.2, 0.045), 1.6], [thump(0.28, 240, 90, 0.01, 0.05), 0.5]]);
    if (version % 3 === 2) {
        const top = between(random, 2300, 3300);
        add(out, shape(oscillator(0.26, (t) => top * Math.exp(-t * 2.6) * (1 + 0.02 * Math.sin(t * 300))), (t) => decay(t, 0.24, 0.01)), 0.22, 0.015);
    } else if (version % 3 === 1) {
        add(out, struck(0.12, [[2750, 1, 0.07], [4120, 0.5, 0.05]], { seed }), 0.25);
    }
    return [out];
}

/** A building that comes down: the blast is separate, this is beams, bricks and dust. */
function collapse(seed) {
    const random = createRngFn(seed);
    const seconds = 2.6;
    const out = shape(filter(noise(seconds, seed), "low", (t) => 1500 * Math.exp(-t / 0.9) + 180), (t) => curve([[0, 0], [0.25, 1], [1.1, 0.6], [seconds, 0]], t));
    gain(out, 0.9);
    for (let i = 0; i < 46; i++) {
        const at = 0.05 + 1.9 * random() ** 1.3;
        const size = between(random, 0.04, 0.16);
        add(out, burst(size, seed + i + 1, "band", between(random, 160, 1700), 1.6, size), between(random, 0.3, 1.3) * (1 - at / seconds), at);
        if (i % 9 === 0) {
            const beamHz = between(random, 170, 420);
            add(out, struck(0.7, [[beamHz, 1, 0.5], [beamHz * 2.31, 0.6, 0.35], [beamHz * 3.87, 0.4, 0.2]], { seed: seed + i }), 0.28, at);
        }
    }
    saturate(out, 1.6);
    return [room(out, { size: 2.4, ring: 1.3, amount: 0.22, dark: 1700 })];
}

// ---- work on the ground -----------------------------------------------------

/** Building place: a hydraulic lock lets go and the weight comes down. */
function placed(seed) {
    const out = silence(0.75);
    add(out, shape(filter(noise(0.22, seed), "band", (t) => 5200 - 9000 * t, 0.9), (t) => curve([[0, 0], [0.02, 1], [0.22, 0]], t)), 0.6);
    add(out, mix(0.5, [
        [thump(0.5, 150, 44, 0.03, 0.4), 1.6],
        [burst(0.5, seed + 1, "low", 700, 0.7, 0.22), 1.1],
        [struck(0.5, [[310, 1, 0.22], [742, 0.6, 0.16], [1290, 0.4, 0.1], [2180, 0.2, 0.06]], { seed }), 0.35]
    ]), 1, 0.16);
    saturate(out, 1.7);
    return [room(out, { size: 1.4, ring: 0.5, amount: 0.2, dark: 2200 })];
}

/** One hammer blow of a building that goes up. */
function hammer(seed) {
    const random = createRngFn(seed);
    const note = between(random, 720, 980);
    const out = mix(0.34, [
        [struck(0.34, [[note, 1, 0.2], [note * 1.83, 0.8, 0.15], [note * 2.92, 0.5, 0.1], [note * 4.4, 0.3, 0.06]], { seed }), 0.5],
        [burst(0.34, seed, "band", 2400, 0.8, 0.02), 1],
        [thump(0.34, 210, 80, 0.012, 0.08), 0.8]
    ]);
    return [room(out, { size: 1.2, ring: 0.35, amount: 0.2, dark: 3500 })];
}

/** A wrench ratchet on a building under repair. */
function ratchet(seed) {
    const random = createRngFn(seed);
    const out = silence(0.42);
    for (let i = 0; i < 6; i++) {
        const note = between(random, 2300, 2700);
        add(out, mix(0.05, [[struck(0.05, [[note, 1, 0.025], [note * 1.6, 0.6, 0.018]], { seed: seed + i }), 0.6], [burst(0.05, seed + i, "band", 3300, 1.4, 0.008), 1]]), 0.6 + 0.08 * i, i * 0.055);
    }
    return [room(out, { size: 0.8, ring: 0.2, amount: 0.15 })];
}

/** Sold: bolts out, then a winch lowers it all. */
function sold(seed) {
    const winch = shape(filter(oscillator(1, (t) => 150 - 78 * t, saw), "low", 900), (t) => curve([[0, 0], [0.06, 1], [0.8, 0.8], [1, 0]], t) * (0.7 + 0.3 * square((t * 17) % 1, 0.001)));
    const out = mix(1.15, [[ratchet(seed)[0], 0.8], [winch, 0.5, 0.12], [thump(0.3, 120, 48, 0.02, 0.2), 0.8, 0.85]]);
    return [room(out, { size: 1.3, ring: 0.4, amount: 0.16, dark: 2500 })];
}

/** A builder or mine unpacks: engine off, legs down, locks in. */
function deployed(seed) {
    const seconds = 1.5;
    const pump = shape(filter(oscillator(seconds, (t) => 88 + 60 * Math.min(1, t / 0.9), saw), "low", (t) => 500 + 900 * Math.min(1, t)), (t) => curve([[0, 0], [0.1, 0.8], [1, 0.9], [1.12, 0], [seconds, 0]], t));
    const hiss = shape(filter(noise(seconds, seed), "band", 3600, 0.7), (t) => curve([[0, 0], [1.02, 0], [1.05, 1], [1.45, 0], [seconds, 0]], t));
    const out = mix(seconds, [[pump, 0.55], [hiss, 0.45], [placed(seed + 1)[0], 0.55, 0.78]]);
    return [room(out, { size: 1.5, ring: 0.5, amount: 0.15, dark: 2400 })];
}

/** Cherenkovite in the scoop: little glass splinters that scrape. */
function crystal(seed) {
    const random = createRngFn(seed);
    const out = shape(filter(noise(0.5, seed), "band", 5200, 1.2), (t) => decay(t, 0.3, 0.03));
    gain(out, 0.22);
    for (let i = 0; i < 9; i++) {
        const note = 2093 * Math.pow(2, [0, 2, 3, 7, 10, 12][Math.floor(random() * 6)] / 12);
        add(out, struck(0.32, [[note, 1, 0.24], [note * 2.74, 0.4, 0.1]], { seed: seed + i }), between(random, 0.1, 0.3), random() * 0.2);
    }
    return [out];
}

/** Somebody or something under the tracks. Not graphic: a crunch and a thud. */
function crush(seed) {
    const out = mix(0.28, [[thump(0.28, 130, 50, 0.02, 0.16), 1.1], [burst(0.28, seed, "band", 700, 0.8, 0.12), 1.1]]);
    const random = createRngFn(seed);
    for (let i = 0; i < 8; i++) add(out, burst(0.02, seed + i + 1, "band", between(random, 900, 2600), 2, 0.012), 0.5, random() * 0.12);
    return [out];
}

/** Supply plane overhead: four engines that beat against each other as they pass. */
function plane(seed) {
    const seconds = 3.2;
    const near = (t) => Math.exp(-((t - 1.6) ** 2) / 0.75);
    const bend = (t) => 1.05 - 0.1 / (1 + Math.exp(-(t - 1.6) * 4));
    const engines = [74, 75.3, 76.1, 73.2].map((f) => [oscillator(seconds, (t) => f * bend(t), saw), 0.3]);
    const drone = filter(mix(seconds, engines), "low", (t) => 260 + 900 * near(t));
    const air = filter(noise(seconds, seed), "band", (t) => 500 + 700 * near(t), 0.6);
    return [shape(mix(seconds, [[drone, 1], [air, 0.35]]), near)];
}

// ---- the interface: a 1950s desk ---------------------------------------------

/** Bakelite switches: brass and heavy for the UN, light for the Front, ceramic for Geneva. */
function switchClick(seed, { note, ring, body }) {
    const down = mix(0.07, [
        [burst(0.07, seed, "band", note, 1.4, 0.006), 1.4],
        [struck(0.07, [[note * 0.62, 1, ring], [note * 1.31, 0.5, ring * 0.6]], { seed }), 0.35],
        [thump(0.07, body * 1.6, body, 0.004, 0.03), 0.7]
    ]);
    const out = silence(0.11);
    add(out, down);
    add(out, down, 0.35, 0.034); // the spring comes back
    return [out];
}

/** A punch card and the relay that reads it. */
function queued(seed) {
    const out = silence(0.18);
    add(out, mix(0.08, [[burst(0.08, seed, "band", 1700, 1, 0.022), 1.4], [thump(0.08, 260, 120, 0.006, 0.04), 1]]));
    for (const [at, amount] of [[0.07, 0.5], [0.095, 0.7]]) {
        add(out, mix(0.04, [[burst(0.04, seed + 1, "band", 3400, 2.2, 0.006), 1], [struck(0.04, [[2900, 1, 0.02]], { seed }), 0.3]]), amount, at);
    }
    return [out];
}

/** Notes of a small muted brass bell. */
function bell(notes, { ring = 0.7, gap = 0.13 } = {}) {
    const out = silence(gap * notes.length + ring);
    notes.forEach((note, i) => {
        add(out, struck(ring, [[note, 1, ring], [note * 2.76, 0.32, ring * 0.45], [note * 5.4, 0.12, ring * 0.2], [note * 0.5, 0.25, ring * 0.7]], { seed: i + 1 }), 1, i * gap);
        add(out, burst(0.02, i + 7, "band", 3000, 1, 0.006), 0.4, i * gap);
    });
    return [room(out, { size: 0.9, ring: 0.4, amount: 0.12, dark: 4500 })];
}

/** No: two dull knocks. Never a harsh buzz. */
function blocked(seed) {
    const knock = mix(0.12, [[thump(0.12, 190, 140, 0.01, 0.09), 1.3], [burst(0.12, seed, "low", 600, 0.8, 0.04), 0.7]]);
    const out = silence(0.26);
    add(out, knock);
    add(out, knock, 0.85, 0.11);
    return [out];
}

/** The dynamo runs down and a bell warns, softly. */
function lowPower() {
    const seconds = 1.5;
    const pitch = (t) => 330 * Math.pow(0.3, t / seconds);
    const dynamo = mix(seconds, [[filter(oscillator(seconds, pitch, saw), "low", (t) => 1500 - 800 * t), 0.4], [oscillator(seconds, (t) => pitch(t) * 3), 0.12]]);
    shape(dynamo, (t) => curve([[0, 0], [0.05, 1], [1.1, 0.6], [seconds, 0]], t) * (0.85 + 0.15 * Math.sin(t * 60)));
    return [mix(seconds, [[dynamo, 1], [bell([466, 466], { ring: 0.5, gap: 0.28 })[0], 0.4, 0.15]])];
}

/** One sweep of the radar: a warm tone with its echo. */
function radarPing() {
    const ping = shape(mix(1, [[oscillator(1, 880), 1], [oscillator(1, 1760), 0.12], [oscillator(1, 883.5), 0.4]]), (t) => decay(t, 0.55, 0.008));
    const out = silence(1.3);
    for (const [at, amount] of [[0, 1], [0.22, 0.32], [0.44, 0.11]]) add(out, ping, amount, at);
    return [filter(out, "low", 3200)];
}

/** Base under attack: a hand-cranked siren gets going, twice. */
function alarm() {
    const seconds = 1.9;
    const wail = (t) => 300 + 330 * curve([[0, 0], [0.5, 1], [0.85, 0.35], [1.3, 1], [seconds, 0.1]], t);
    const horn = mix(seconds, [[oscillator(seconds, wail, saw), 0.5], [oscillator(seconds, (t) => wail(t) * 1.334, saw), 0.35]]);
    filter(horn, "band", 950, 0.7);
    shape(horn, (t) => curve([[0, 0], [0.12, 1], [1.45, 1], [seconds, 0]], t));
    return [room(saturate(gain(horn, 2), 1.6), { size: 2, ring: 0.8, amount: 0.2, dark: 2600 })];
}

/** An order goes out over the field radio: the key clicks and a short tone. */
function radioTone(seed, notes) {
    const out = silence(0.05 + notes.length * 0.055 + 0.06);
    add(out, shape(filter(noise(out.length / RATE, seed), "band", 2100, 0.9), (t) => curve([[0, 1], [0.05, 0.25], [0.16, 0.12], [0.2, 0]], t)), 0.35);
    notes.forEach((note, i) => add(out, shape(oscillator(0.055, note, triangle), (t) => curve([[0, 0], [0.004, 1], [0.04, 0.8], [0.055, 0]], t)), 0.6, 0.03 + i * 0.055));
    return [filter(filter(out, "high", 380), "low", 3300)];
}

// ---- menus that lock into place ---------------------------------------------

/** The tones of a steel plate: no simple chord, and the high ones die first. */
const plateTones = (low, ring) => [[1, 1], [2.31, 0.8], [3.87, 0.6], [5.93, 0.5], [8.71, 0.32], [12.4, 0.2]]
    .map(([times, amount], i) => [low * times, amount, ring / (1 + i * 0.45)]);

/** A heavy steel plate drops onto its frame, bounces once and rings. */
function plateSlam(seed) {
    const out = silence(1.7);
    const hit = mix(1.5, [
        [struck(1.5, plateTones(128, 1.3), { seed }), 0.55],
        [thump(0.5, 130, 42, 0.03, 0.35), 1.7],
        [burst(0.2, seed, "band", 1900, 0.7, 0.04), 1.3]
    ]);
    add(out, hit);
    add(out, hit, 0.22, 0.13);
    saturate(out, 1.7);
    return [room(out, { size: 2, ring: 1.1, amount: 0.22, dark: 3200 })];
}

/** A panel runs along steel rails: rollers rattle over the joints while it scrapes. */
function railSlide(seed) {
    const seconds = 0.42;
    const random = createRngFn(seed);
    const scrape = filter(noise(seconds, seed), "band", (t) => 900 + 3200 * t, 2.2);
    shape(scrape, (t) => curve([[0, 0], [0.05, 0.7], [0.27, 1], [0.33, 0], [seconds, 0]], t) * (0.7 + 0.3 * Math.sin(t * 410)));
    const out = mix(seconds, [[scrape, 1.6]]);
    for (let i = 0; i < 8; i++) {
        const note = between(random, 640, 900);
        add(out, struck(0.06, [[note, 1, 0.04], [note * 2.6, 0.6, 0.025]], { seed: seed + i }), 0.3, 0.02 + i * 0.037);
    }
    return [room(out, { size: 1.2, ring: 0.4, amount: 0.18, dark: 3600 })];
}

/** The panel meets its stop and the clamps close. */
function clamp(seed) {
    const out = silence(0.9);
    add(out, mix(0.8, [
        [struck(0.8, plateTones(235, 0.55), { seed }), 0.55],
        [thump(0.3, 170, 60, 0.02, 0.2), 1.3],
        [burst(0.1, seed, "band", 2300, 0.8, 0.025), 1.1]
    ]));
    add(out, struck(0.3, plateTones(610, 0.16), { seed: seed + 1 }), 0.35, 0.075);
    saturate(out, 1.5);
    return [room(out, { size: 1.5, ring: 0.6, amount: 0.2, dark: 3600 })];
}

/** A steel bolt shoots home: a short clack, each take a little higher or lower. */
function boltHome(seed) {
    const random = createRngFn(seed);
    const note = between(random, 430, 560);
    const out = silence(0.28);
    add(out, mix(0.25, [
        [struck(0.25, plateTones(note, 0.14), { seed }), 0.5],
        [burst(0.05, seed, "band", 2900, 1.1, 0.01), 1.1],
        [thump(0.1, 260, 110, 0.01, 0.06), 0.8]
    ]));
    return [room(out, { size: 1, ring: 0.25, amount: 0.16, dark: 4200 })];
}

/** An upgrade is done: a short figure on muted brass. */
function fanfare(notes) {
    const out = silence(1.3);
    notes.forEach(([note, at, length]) => {
        const tone = mix(length, [0.997, 1, 1.004].map((detune) => [oscillator(length, note * detune, saw), 0.35]));
        filter(tone, "low", (t) => note * (1.6 + 4 * curve([[0, 0], [0.05, 1], [length, 0.35]], t)), 0.9);
        add(out, shape(tone, (t) => curve([[0, 0], [0.025, 1], [length * 0.7, 0.75], [length, 0]], t)), 1, at);
    });
    return [room(out, { size: 1.6, ring: 0.8, amount: 0.2, dark: 3500 })];
}

const effects = (volume, versions, make, extra = {}) => Object.freeze({ bus: "effects", volume, versions, make, ...extra });
const weapon = (volume, versions, make) => effects(volume, versions, make, { rolls: true });
const ui = (volume, make, extra = {}) => Object.freeze({ bus: "ui", volume, versions: 1, make, ...extra });

/** Every sound effect by id. */
export const SOUND_EFFECTS = Object.freeze({
    "weapon-rifle": weapon(0.34, 4, (seed) => smallArms(seed, {})),
    "weapon-machine-gun": weapon(0.4, 4, (seed) => smallArms(seed, { seconds: 0.22, body: 150, crack: 2000, weight: 0.9, brass: 0.08 })),
    "weapon-light-gun": weapon(0.46, 4, (seed) => smallArms(seed, { seconds: 0.26, body: 115, crack: 1500, weight: 1.2, brass: 0.06 })),
    "weapon-light-cannon": weapon(0.58, 3, (seed) => cannon(seed, { seconds: 0.5, low: 66, weight: 1.1, roar: 2400, breechAt: 0.27 })),
    "weapon-main-cannon": weapon(0.72, 4, (seed) => cannon(seed, { seconds: 0.75, low: 50, weight: 1.4, roar: 1900, breechAt: 0.42 })),
    "weapon-heavy-cannon": weapon(0.85, 3, (seed) => cannon(seed, { seconds: 1.05, low: 38, weight: 1.8, roar: 1500, breechAt: 0.6 })),
    "weapon-artillery": weapon(0.8, 3, howitzer),
    "weapon-rocket": weapon(0.55, 3, (seed) => rocketLaunch(seed)),
    "weapon-missile": weapon(0.46, 3, (seed) => rocketLaunch(seed, { seconds: 0.55, bright: 1.5 })),
    "weapon-flak": weapon(0.5, 3, flak),
    "weapon-bomb": weapon(0.4, 2, bombFall),
    "weapon-precision": weapon(0.6, 3, precisionGun),
    "weapon-beam": weapon(0.5, 2, beam),
    "hit-bullet": weapon(0.2, 6, bulletHit),
    "vehicle-wrecked": effects(0.45, 2, crush),
    "explosion-small": weapon(0.55, 4, (seed) => explosion(seed, { seconds: 0.6, low: 58, body: 3000, debris: 5 })),
    "explosion-medium": weapon(0.72, 4, (seed) => explosion(seed, { seconds: 1.1, low: 46, body: 2600, debris: 11, distance: 1.3 })),
    "explosion-large": weapon(0.88, 3, (seed) => explosion(seed, { seconds: 1.9, low: 36, body: 2200, debris: 20, distance: 1.8 })),
    "explosion-huge": weapon(1, 2, (seed) => explosion(seed, { seconds: 3.2, low: 29, body: 2000, debris: 34, crack: 0.9, distance: 2.6 })),
    "explosion-air": weapon(0.5, 3, airBurst),
    "building-collapse": effects(0.7, 2, collapse),
    "building-placed": effects(0.75, 2, placed),
    "building-hammer": effects(0.28, 4, hammer, { gapMs: 110 }),
    "building-repair": effects(0.24, 3, ratchet, { gapMs: 300 }),
    "building-sold": effects(0.55, 1, sold),
    "unit-deploy": effects(0.55, 1, deployed),
    "crystal-gather": effects(0.12, 4, crystal, { gapMs: 260 }),
    "supply-plane": effects(0.6, 1, plane),
    "ui-click-a": ui(0.55, (seed) => switchClick(seed, { note: 1500, ring: 0.035, body: 170 })),
    "ui-click-b": ui(0.5, (seed) => switchClick(seed, { note: 2900, ring: 0.016, body: 300 })),
    "ui-click-c": ui(0.45, (seed) => switchClick(seed, { note: 4300, ring: 0.045, body: 480 })),
    "ui-menu-slam": ui(0.6, plateSlam),
    "ui-menu-rail": ui(0.5, railSlide),
    "ui-menu-clamp": ui(0.45, clamp),
    "ui-menu-bolt": ui(0.45, boltHome, { versions: 5, gapMs: 40 }),
    "ui-queued": ui(0.6, queued),
    "ui-ready": ui(0.5, () => bell([587, 880])),
    "ui-upgrade": ui(0.55, () => fanfare([[294, 0, 0.16], [440, 0.14, 0.16], [587, 0.28, 0.85]])),
    "ui-blocked": ui(0.7, blocked, { gapMs: 250 }),
    "ui-low-power": ui(0.6, lowPower, { gapMs: 20000 }),
    "ui-radar": ui(0.5, radarPing, { gapMs: 800 }),
    "ui-alarm": ui(0.6, alarm, { gapMs: 15000 }),
    "ui-select": ui(0.4, (seed) => radioTone(seed, [988]), { gapMs: 60 }),
    "ui-order": ui(0.42, (seed) => radioTone(seed, [784, 1047]), { gapMs: 60 }),
    "ui-attack": ui(0.45, (seed) => radioTone(seed, [740, 554, 740]), { gapMs: 60 })
});

/** One take of an effect: its channels, one or two. */
export function renderEffect(id, version = 0) {
    const effect = SOUND_EFFECTS[id];
    if (!effect) throw new Error(`Unknown sound effect: ${id}`);
    return finish(effect.make(id.length * 7919 + id.charCodeAt(id.length - 1) * 131 + version * 1009 + 1, version));
}

