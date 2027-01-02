/**
 * Deterministic procedural Web Audio foley cues for War Chronicle Storyboard I,
 * Storyboard II (including both endings), and CM11 broadcast sequences (AU09).
 *
 * Pure Float32Array DSP using `src/audio/synth/dsp.js` (`RATE = 44100`) with zero
 * DOM or Web Audio globals so every cue can be verified in Node for bus routing,
 * determinism, and a peak ceiling safely below -1.0 dBFS.
 */

import { createRngFn } from "../core/seededRandom.js";
import {
    RATE, add, curve, decay, filter, finish, generate, mix, noise, oscillator,
    room, saturate, saw, shape, silence, sine, square, struck, triangle
} from "./synth/dsp.js";

export const CHRONICLE_FOLEY_PEAK_CEILING_DB = -1.0;
/** Linear ceiling: 0.78 is -2.16 dBFS, safely below DS18's -1.0 dBFS ceiling. */
const FOLEY_TARGET_PEAK = 0.78;

const burst = (seconds, seed, type, freq, q, ring, attack = 0.001) =>
    shape(filter(noise(seconds, seed), type, freq, q), (t) => decay(t, ring, attack));

const thump = (seconds, from, to, fall, ring) =>
    shape(oscillator(seconds, (t) => to + (from - to) * Math.exp(-t / fall)), (t) => decay(t, ring, 0.002));

const clickAt = (target, seed, at, amount = 0.55, freq = 2200, ring = 0.015) =>
    add(target, burst(0.05, seed, "band", freq, 1.8, ring), amount, at);

function shortwaveChannelFlip(seed) {
    const s = 1.6;
    const sweep = oscillator(s, (t) => 550 + 1850 * Math.abs(Math.sin(t * 7.2)) + 320 * Math.sin(t * 23));
    shape(sweep, (t) => (t < 1.32 ? 0.35 + 0.35 * Math.sin(t * 19) ** 2 : 0));
    const staticBed = shape(filter(noise(s, seed), "band", 1400, 0.8), (t) => (t < 1.34 ? 0.55 : decay(t - 1.34, 0.12)));
    const out = mix(s, [[sweep, 0.55], [staticBed, 0.85]]);
    clickAt(out, seed + 1, 1.34, 0.9, 1800, 0.02);
    add(out, struck(0.24, [[980, 0.7, 0.18], [1960, 0.25, 0.1]], { seed }), 0.45, 1.35);
    return out;
}

function sdrWaterfallLock(seed) {
    const s = 1.4;
    const out = shape(filter(noise(s, seed), "band", (t) => 900 + 2800 * (t / s), 1.4), (t) => (t < 1.05 ? 0.5 : decay(t - 1.05, 0.2)));
    const rng = createRngFn(seed + 3);
    for (let i = 0; i < 12; i++) {
        const at = 0.05 + i * 0.08;
        const hz = 1200 + rng() * 1900;
        add(out, shape(oscillator(0.055, hz, square), (t) => decay(t, 0.04, 0.002)), 0.16, at);
    }
    add(out, struck(0.32, [[1320, 0.8, 0.24], [1980, 0.65, 0.28]], { seed }), 0.55, 1.06);
    return out;
}

function jingle1950(seed) {
    const s = 1.5;
    const out = silence(s);
    const notes = [[0.0, 392.0], [0.22, 493.88], [0.44, 587.33], [0.68, 783.99]];
    for (const [at, hz] of notes) {
        add(out, struck(0.9, [[hz, 0.9, 0.65], [hz * 2.0, 0.3, 0.4], [hz * 3.01, 0.12, 0.22]], { attack: 0.006, seed }), 0.5, at);
        add(out, shape(oscillator(0.55, hz * 0.5, triangle), (t) => decay(t, 0.45, 0.01)), 0.2, at);
    }
    filter(out, "low", 3600, 0.7);
    return room(out, { size: 1.2, ring: 0.45, amount: 0.22, dark: 2800 });
}

function jingle2050(seed) {
    const s = 1.4;
    const out = silence(s);
    const notes = [[0.0, 523.25], [0.16, 659.25], [0.32, 783.99], [0.5, 1046.5]];
    for (const [at, hz] of notes) {
        add(out, struck(0.85, [[hz, 0.9, 0.6], [hz * 2.76, 0.2, 0.25]], { attack: 0.004, seed }), 0.48, at);
    }
    return room(out, { size: 1.4, ring: 0.5, amount: 0.25, dark: 5200 });
}

function rotaryPressSting(seed) {
    const s = 1.6;
    const out = silence(s);
    let t = 0.02;
    let step = 0.14;
    let n = 0;
    while (t < 1.32) {
        add(out, burst(0.08, seed + n, "band", 650 + (n % 3) * 180, 1.1, 0.04), 0.42, t);
        add(out, thump(0.07, 130, 55, 0.015, 0.04), 0.35, t);
        t += step;
        step = Math.max(0.055, step * 0.9);
        n++;
    }
    add(out, burst(0.18, seed + 50, "high", 2600, 0.8, 0.06), 0.65, 1.34);
    return out;
}

function teletypeSting(seed) {
    const s = 1.4;
    const out = silence(s);
    for (let i = 0; i < 11; i++) {
        clickAt(out, seed + i, 0.04 + i * 0.082, 0.6, 2600 + (i % 4) * 320, 0.012);
    }
    add(out, burst(0.14, seed + 30, "band", 1200, 1.2, 0.07), 0.45, 0.98);
    add(out, struck(0.4, [[2350, 0.85, 0.3], [4720, 0.35, 0.16]], { seed }), 0.55, 1.12);
    return out;
}

function marsaHarbourBolide(seed) {
    const s = 2.4;
    const water = shape(filter(noise(s, seed), "low", (t) => 280 + 160 * Math.sin(t * 2.2), 0.9), (t) => 0.35 + 0.12 * Math.sin(t * 1.9));
    const whistle = shape(oscillator(0.85, (t) => 1650 * Math.pow(0.28, t / 0.85)), (t) => curve([[0, 0], [0.08, 0.45], [0.78, 0.8], [0.85, 0]], t));
    const boom = mix(1.3, [
        [thump(1.3, 120, 32, 0.08, 0.95), 1.4],
        [burst(1.3, seed + 2, "low", 260, 0.8, 0.85, 0.01), 1.1]
    ]);
    const out = silence(s);
    add(out, water, 0.5, 0);
    add(out, whistle, 0.32, 0.25);
    add(out, boom, 0.95, 1.05);
    return room(out, { size: 2.2, ring: 1.0, amount: 0.26, dark: 1600 });
}

function floatingMagnetRing(seed) {
    const s = 1.8;
    const hum = oscillator(s, (t) => 112 + 3.5 * Math.sin(t * 11), triangle);
    shape(hum, (t) => curve([[0, 0], [0.2, 0.6], [1.4, 0.7], [s, 0]], t));
    const shimmer = oscillator(s, (t) => 896 + 8 * Math.sin(t * 17), sine);
    shape(shimmer, (t) => curve([[0, 0], [0.15, 0.25], [1.3, 0.32], [s, 0]], t));
    const out = mix(s, [[hum, 0.8], [shimmer, 0.35]]);
    add(out, struck(1.2, [[1792, 0.5, 0.9], [2688, 0.25, 0.55]], { attack: 0.02, seed }), 0.38, 0.3);
    return out;
}

function glassyCough(seed) {
    const s = 1.4;
    const out = shape(filter(noise(s, seed), "low", 700, 0.7), () => 0.08);
    for (const [at, f] of [[0.18, 420], [0.46, 390], [0.88, 460]]) {
        add(out, burst(0.18, seed + Math.round(at * 100), "band", f, 1.3, 0.09, 0.015), 0.78, at);
        add(out, struck(0.18, [[2420, 0.28, 0.1], [3810, 0.14, 0.07]], { seed }), 0.22, at + 0.01);
    }
    return room(out, { size: 0.8, ring: 0.25, amount: 0.16, dark: 2400 });
}

function bellAndCall(seed) {
    const s = 2.4;
    const bell = struck(2.2, [[330, 0.9, 1.8], [660, 0.55, 1.2], [992, 0.3, 0.8], [1324, 0.18, 0.5]], { attack: 0.004, seed });
    const callHz = (t) => (t < 0.7 ? 293.66 : (t < 1.3 ? 329.63 : 392.0)) * (1 + 0.008 * Math.sin(t * 24));
    const horn = filter(oscillator(2.1, callHz, saw), "band", 880, 1.4);
    shape(horn, (t) => curve([[0, 0], [0.15, 0.55], [1.65, 0.5], [2.1, 0]], t));
    const out = silence(s);
    add(out, bell, 0.65, 0.04);
    add(out, bell, 0.45, 1.05);
    add(out, horn, 0.42, 0.22);
    return room(out, { size: 2.0, ring: 0.9, amount: 0.28, dark: 2400 });
}

function flashbulbsAndRelays(seed) {
    const s = 1.6;
    const out = silence(s);
    for (let i = 0; i < 14; i++) {
        clickAt(out, seed + i, 0.05 + i * 0.11, 0.32, 1650 + (i % 2) * 400, 0.01);
    }
    for (const at of [0.22, 0.74, 1.18]) {
        add(out, burst(0.16, seed + Math.round(at * 50), "high", 2800, 0.7, 0.075, 0.002), 0.75, at);
        add(out, thump(0.08, 320, 90, 0.012, 0.03), 0.4, at);
    }
    return out;
}

function glassValveSandHiss(seed) {
    const s = 1.6;
    const out = silence(s);
    add(out, thump(0.12, 680, 140, 0.008, 0.04), 0.7, 0.12);
    add(out, struck(0.45, [[2850, 0.7, 0.14], [4120, 0.45, 0.1], [5200, 0.3, 0.08]], { seed }), 0.7, 0.12);
    const sand = shape(filter(noise(1.1, seed + 4), "band", (t) => 3800 - 1200 * t, 0.75), (t) => curve([[0, 0], [0.08, 0.8], [0.85, 0.55], [1.1, 0]], t));
    add(out, sand, 0.72, 0.36);
    return out;
}

function crystalBatteryDrive(seed) {
    const s = 1.8;
    const motor = oscillator(s, (t) => 165 + 95 * (t / s), sine);
    const overtone = oscillator(s, (t) => 495 + 285 * (t / s), triangle);
    const tyre = shape(filter(noise(s, seed), "low", 420, 0.8), (t) => curve([[0, 0.08], [0.5, 0.4], [1.5, 0.42], [s, 0]], t));
    const env = (t) => curve([[0, 0], [0.25, 0.5], [1.45, 0.55], [s, 0]], t);
    return mix(s, [[shape(motor, env), 0.65], [shape(overtone, env), 0.2], [tyre, 0.55]]);
}

function telephotoAndPresses(seed) {
    const s = 1.8;
    const out = silence(s);
    clickAt(out, seed, 0.12, 0.85, 3100, 0.012);
    clickAt(out, seed + 1, 0.24, 0.7, 2400, 0.015);
    add(out, rotaryPressSting(seed + 10).slice(0, Math.round(1.3 * RATE)), 0.72, 0.48);
    return out;
}

function truceTentTelephones(seed) {
    const s = 2.0;
    const wind = shape(filter(noise(s, seed), "band", 480, 0.9), () => 0.12);
    const out = mix(s, [[wind, 0.8]]);
    const rings = [[0.28, 1180, 1420], [0.85, 1340, 1610], [1.38, 1020, 1280]];
    for (const [at, f1, f2] of rings) {
        const ring = oscillator(0.38, (t) => (Math.floor(t * 20) % 2 === 0 ? f1 : f2), triangle);
        shape(ring, (t) => curve([[0, 0], [0.01, 0.8], [0.34, 0.7], [0.38, 0]], t));
        add(out, ring, 0.52, at);
    }
    return room(out, { size: 0.7, ring: 0.2, amount: 0.14, dark: 2600 });
}

function teletypeClatter(seed) {
    const s = 1.8;
    const out = silence(s);
    const rng = createRngFn(seed);
    for (let t = 0.04; t < 1.38; t += 0.06 + rng() * 0.035) {
        clickAt(out, seed + Math.round(t * 100), t, 0.55, 2200 + rng() * 1400, 0.01);
    }
    add(out, thump(0.22, 160, 48, 0.02, 0.12), 0.92, 1.48);
    add(out, burst(0.1, seed + 99, "band", 750, 1.0, 0.04), 0.65, 1.48);
    return out;
}

function splinterMissileDarts(seed) {
    const s = 2.0;
    const out = silence(s);
    const whistle = oscillator(0.95, (t) => 380 + 1850 * (t / 0.95) ** 1.4, sine);
    const roar = filter(noise(0.95, seed), "band", (t) => 550 + 1400 * (t / 0.95), 0.9);
    add(out, shape(whistle, (t) => curve([[0, 0], [0.15, 0.5], [0.88, 0.85], [0.95, 0]], t)), 0.48, 0.04);
    add(out, shape(roar, (t) => curve([[0, 0], [0.1, 0.6], [0.9, 0.4], [0.95, 0]], t)), 0.62, 0.04);
    const rng = createRngFn(seed + 7);
    for (let i = 0; i < 12; i++) {
        const at = 1.02 + i * 0.065 + rng() * 0.02;
        add(out, burst(0.09, seed + 20 + i, "high", 3200 + rng() * 1200, 0.8, 0.03), 0.62, at);
        add(out, struck(0.14, [[2900 + rng() * 900, 0.4, 0.08]], { seed: seed + i }), 0.3, at);
    }
    return out;
}

function winchRocketGlassWash(seed) {
    const s = 2.4;
    const out = silence(s);
    for (let i = 0; i < 5; i++) {
        clickAt(out, seed + i, 0.08 + i * 0.14, 0.62, 1300, 0.025);
    }
    const rocket = shape(filter(noise(0.85, seed + 20), "band", (t) => 420 + 1100 * Math.exp(-t * 1.4), 0.7), (t) => curve([[0, 0], [0.08, 0.95], [0.65, 0.5], [0.85, 0]], t));
    add(out, rocket, 0.78, 0.78);
    const chimes = [[1.58, 1980], [1.72, 2360], [1.88, 2790], [2.04, 2240]];
    for (const [at, hz] of chimes) {
        add(out, struck(0.45, [[hz, 0.55, 0.32], [hz * 1.98, 0.25, 0.2]], { seed: seed + Math.round(at * 20) }), 0.34, at);
    }
    return out;
}

function fourPropsTeaRattle(seed) {
    const s = 2.0;
    const prop = generate(s, (t) =>
        (Math.sin(t * Math.PI * 2 * 52) * 0.45 + Math.sin(t * Math.PI * 2 * 54.5) * 0.35 + Math.sin(t * Math.PI * 2 * 106) * 0.2)
        * (0.55 + 0.45 * Math.sin(t * Math.PI * 2 * 14)));
    filter(prop, "low", 360, 0.9);
    const out = mix(s, [[prop, 0.72], [filter(noise(s, seed), "low", 320, 0.8), 0.22]]);
    for (let i = 0; i < 16; i++) {
        add(out, struck(0.08, [[3800 + (i % 3) * 410, 0.5, 0.04]], { seed: seed + i }), 0.24, 0.14 + i * 0.11);
    }
    return out;
}

function switchboardGridCutoff(seed) {
    const s = 1.8;
    const hum = mix(s, [
        [oscillator(s, 50, sine), 0.7],
        [oscillator(s, 100, triangle), 0.35],
        [oscillator(s, 150, saw), 0.12]
    ]);
    shape(hum, (t) => (t < 0.92 ? 0.65 : decay(t - 0.92, 0.09)));
    filter(hum, "low", 480, 0.8);
    const out = hum;
    add(out, thump(0.24, 240, 62, 0.015, 0.1), 0.95, 0.9);
    clickAt(out, seed, 0.9, 0.85, 1150, 0.03);
    return room(out, { size: 2.3, ring: 0.75, amount: 0.24, dark: 1800 });
}

function threeClocks0400(seed) {
    const s = 2.0;
    const out = silence(s);
    const offsets = [[0.0, 2100], [0.09, 2650], [0.19, 1780]];
    for (let beat = 0; beat < 4; beat++) {
        for (let k = 0; k < offsets.length; k++) {
            const [off, hz] = offsets[k];
            const drift = beat * 0.015 * k;
            clickAt(out, seed + beat * 5 + k, 0.08 + beat * 0.45 + off - drift, 0.55, hz, 0.014);
        }
    }
    add(out, struck(0.45, [[1480, 0.6, 0.38]], { seed }), 0.38, 1.55);
    return out;
}

function twelveTowersPrinter(seed) {
    const s = 2.2;
    const out = silence(s);
    for (let i = 0; i < 12; i++) {
        const base = 110 + i * 27.5;
        const detune = (i - 5.5) * 3.8;
        add(out, shape(oscillator(s, (t) => base + detune * (t / s) ** 1.3, sine), (t) => curve([[0, 0], [0.25, 0.6], [1.9, 0.55], [s, 0]], t)), 0.14, 0);
    }
    for (let i = 0; i < 18; i++) {
        clickAt(out, seed + i, 0.1 + i * 0.11, 0.4, 3400, 0.008);
    }
    return saturate(out, 1.4);
}

function stationOneShutterShell(seed) {
    const s = 2.2;
    const rumble = shape(filter(noise(1.4, seed), "low", 190, 0.9), (t) => curve([[0, 0], [0.2, 0.85], [1.1, 0.7], [1.4, 0]], t));
    const whistle = oscillator(0.95, (t) => 1720 * Math.pow(0.32, t / 0.95), sine);
    const out = silence(s);
    add(out, rumble, 0.85, 0);
    add(out, thump(1.2, 95, 36, 0.15, 0.8), 0.7, 0.1);
    add(out, shape(whistle, (t) => curve([[0, 0], [0.1, 0.5], [0.85, 0.9], [0.95, 0]], t)), 0.5, 1.15);
    return out;
}

function stratosphericWindChime(seed) {
    const s = 4.0;
    const wind = shape(filter(noise(s, seed), "band", (t) => 360 + 180 * Math.sin(t * 0.9), 0.9), (t) => curve([[0, 0], [0.6, 0.42], [3.2, 0.36], [s, 0]], t));
    const chime = struck(2.6, [[1760, 0.7, 2.1], [2637, 0.4, 1.6], [3520, 0.18, 1.1]], { attack: 0.02, seed });
    const out = silence(s);
    add(out, wind, 0.58, 0);
    add(out, chime, 0.42, 1.35);
    return room(out, { size: 2.8, ring: 1.4, amount: 0.32, dark: 4500 });
}

function baselBrickTin(seed) {
    const s = 1.6;
    const brick = shape(filter(noise(0.65, seed), "band", (t) => 850 - 300 * t, 0.9), (t) => curve([[0, 0], [0.08, 0.85], [0.5, 0.6], [0.65, 0]], t));
    const tin = struck(0.55, [[620, 0.65, 0.25], [1410, 0.45, 0.18], [2390, 0.25, 0.12]], { seed: seed + 5 });
    const out = silence(s);
    add(out, brick, 0.78, 0.12);
    add(out, tin, 0.62, 0.9);
    add(out, burst(0.24, seed + 8, "high", 2900, 1.2, 0.09), 0.45, 0.92);
    return out;
}

function region41SwitchFan(seed) {
    const s = 1.8;
    const out = silence(s);
    clickAt(out, seed, 0.18, 0.85, 2200, 0.015);
    const fan = generate(1.5, (t) => Math.sin(Math.PI * 2 * (85 * t - 21 * t * t)) * (0.4 + 0.6 * Math.sin(Math.PI * 2 * (7.5 * t - 1.9 * t * t))) * decay(t, 1.35));
    filter(fan, "low", 460, 0.8);
    add(out, fan, 0.75, 0.22);
    return out;
}

function coughingGeneratorSpark(seed) {
    const s = 1.8;
    const out = silence(s);
    const beats = [0.08, 0.34, 0.56, 0.88, 1.22];
    for (let i = 0; i < beats.length; i++) {
        add(out, thump(0.16, 125, 42, 0.02, 0.11), 0.65, beats[i]);
        add(out, burst(0.11, seed + i, "band", 480, 1.0, 0.06), 0.4, beats[i]);
    }
    for (const at of [0.74, 1.04, 1.48]) {
        add(out, burst(0.08, seed + Math.round(at * 40), "high", 4200, 0.9, 0.025), 0.85, at);
    }
    return out;
}

function freighterLampRain(seed) {
    const s = 2.0;
    const rain = shape(filter(noise(s, seed), "high", 1700, 0.6), () => 0.26);
    const out = mix(s, [[rain, 0.75]]);
    for (const at of [0.35, 1.15]) {
        const creak = oscillator(0.32, (t) => 520 + 210 * Math.sin(t * 9), saw);
        filter(creak, "band", 740, 2.2);
        shape(creak, (t) => curve([[0, 0], [0.06, 0.6], [0.24, 0.5], [0.32, 0]], t));
        add(out, creak, 0.45, at);
    }
    return out;
}

function catapultVtolSwell(seed) {
    const s = 2.2;
    const swell = shape(filter(noise(s, seed), "low", (t) => 220 + 180 * Math.sin(t * 1.8), 0.9), () => 0.48);
    const cat = shape(filter(noise(0.9, seed + 2), "band", (t) => 600 + 1600 * (t / 0.9), 1.0), (t) => curve([[0, 0], [0.1, 0.9], [0.75, 0.55], [0.9, 0]], t));
    const vtol = shape(oscillator(1.3, (t) => 240 + 480 * (t / 1.3), saw), (t) => curve([[0, 0], [0.25, 0.4], [1.1, 0.5], [1.3, 0]], t));
    filter(vtol, "low", 2100, 0.8);
    const out = mix(s, [[swell, 0.65]]);
    add(out, cat, 0.65, 0.45);
    add(out, vtol, 0.36, 0.65);
    return out;
}

function deadLatticePulse(seed) {
    const s = 2.0;
    const pulse = shape(oscillator(1.25, (t) => 45 + 68 * (t / 1.25) ** 1.3, sine), (t) => curve([[0, 0], [0.2, 0.85], [1.0, 0.95], [1.25, 0]], t));
    const out = silence(s);
    add(out, pulse, 0.85, 0.05);
    for (let i = 0; i < 6; i++) {
        add(out, burst(0.08, seed + i, "high", 2900 + i * 320, 1.1, 0.03), 0.42, 1.08 + i * 0.09);
    }
    add(out, struck(0.55, [[1480, 0.65, 0.42], [2960, 0.2, 0.24]], { seed }), 0.48, 1.42);
    return out;
}

function cargoJetParachutes(seed) {
    const s = 2.0;
    const jet = shape(filter(noise(s, seed), "low", (t) => 380 + 450 * Math.sin(Math.PI * t / s), 0.7), (t) => curve([[0, 0.1], [0.7, 0.9], [1.4, 0.65], [s, 0.1]], t));
    const out = mix(s, [[jet, 0.78]]);
    for (const at of [0.82, 1.16, 1.48]) {
        add(out, burst(0.14, seed + Math.round(at * 30), "band", 1100, 0.8, 0.05, 0.002), 0.82, at);
        add(out, thump(0.12, 190, 60, 0.015, 0.06), 0.55, at);
    }
    return out;
}

function mach20AsteroidCatalyst(seed) {
    const s = 3.0;
    const reentry = shape(filter(noise(1.9, seed), "band", (t) => 300 + 2600 * (t / 1.9) ** 1.5, 0.85), (t) => curve([[0, 0.05], [1.5, 0.95], [1.88, 1.0], [1.9, 0]], t));
    const harmonic = shape(oscillator(1.9, (t) => 120 + 620 * (t / 1.9) ** 1.6, triangle), (t) => curve([[0, 0], [1.2, 0.45], [1.88, 0.8], [1.9, 0]], t));
    const clap = mix(1.1, [
        [thump(1.1, 160, 30, 0.05, 0.75), 1.2],
        [burst(1.1, seed + 5, "low", 480, 0.7, 0.65, 0.002), 1.0],
        [burst(0.8, seed + 6, "high", 3600, 0.7, 0.28, 0.002), 0.55]
    ]);
    const out = silence(s);
    add(out, reentry, 0.72, 0);
    add(out, harmonic, 0.45, 0);
    add(out, clap, 0.95, 1.86);
    return room(out, { size: 2.5, ring: 1.1, amount: 0.26, dark: 1800 });
}

function tapeReel1956b(seed) {
    const s = 1.8;
    const whir = oscillator(1.4, (t) => 180 + 340 * Math.min(1, t / 0.45) - 180 * Math.max(0, (t - 1.05) / 0.35), triangle);
    const tapeNoise = filter(noise(1.4, seed), "band", 2200, 0.9);
    const env = (t) => curve([[0, 0], [0.2, 0.5], [1.15, 0.5], [1.4, 0]], t);
    const out = mix(s, [[shape(whir, env), 0.5], [shape(tapeNoise, env), 0.25]]);
    clickAt(out, seed + 1, 1.42, 0.7, 1750, 0.02);
    add(out, struck(0.24, [[1650, 0.75, 0.16]], { seed }), 0.45, 1.52);
    return out;
}

function steelLocker2050b(seed) {
    const s = 1.5;
    const out = silence(s);
    add(out, thump(0.28, 220, 48, 0.015, 0.16), 0.95, 0.28);
    add(out, burst(0.22, seed, "band", 720, 0.9, 0.11, 0.002), 0.78, 0.28);
    add(out, struck(0.38, [[410, 0.55, 0.24], [890, 0.35, 0.16], [1560, 0.22, 0.1]], { seed }), 0.52, 0.29);
    clickAt(out, seed + 3, 0.86, 0.82, 1650, 0.02);
    clickAt(out, seed + 4, 1.02, 0.76, 1320, 0.025);
    return room(out, { size: 1.5, ring: 0.45, amount: 0.22, dark: 2200 });
}

const makeCue = (id, title, durationSec, era, make) => Object.freeze({
    id,
    title,
    durationSec,
    era,
    bus: "ui",
    make
});

export const CHRONICLE_FOLEY_LIST = Object.freeze([
    makeCue("foley-shortwave-channel-flip", "Shortwave channel-flip sweep", 1.6, "1950", shortwaveChannelFlip),
    makeCue("foley-sdr-waterfall-lock", "SDR waterfall uplink lock", 1.4, "2050", sdrWaterfallLock),
    makeCue("foley-jingle-1950", "1950s radio sponsor sting", 1.5, "1950", jingle1950),
    makeCue("foley-jingle-2050", "2050 Alpine Living chime sting", 1.4, "2050", jingle2050),
    makeCue("foley-rotary-press-sting", "Rotary press headline sting", 1.6, "1950", rotaryPressSting),
    makeCue("foley-teletype-sting", "Teletype headline sting", 1.4, "1950", teletypeSting),
    makeCue("foley-marsa-harbour-bolide", "Marsa Zarqa harbour & bolide boom", 2.4, "1950", marsaHarbourBolide),
    makeCue("foley-floating-magnet-ring", "Spinning floating magnet ring", 1.8, "1950", floatingMagnetRing),
    makeCue("foley-glassy-cough", "Glassy cough in field tent", 1.4, "1950", glassyCough),
    makeCue("foley-bell-and-call", "Church bell & call to prayer", 2.4, "1950", bellAndCall),
    makeCue("foley-flashbulbs-and-relays", "Press flashbulbs & relay clicks", 1.6, "1950", flashbulbsAndRelays),
    makeCue("foley-glass-valve-sand-hiss", "Glass valve pop & sand bucket hiss", 1.6, "1950", glassValveSandHiss),
    makeCue("foley-crystal-battery-drive", "Quiet crystal-battery drive", 1.8, "1950", crystalBatteryDrive),
    makeCue("foley-telephoto-and-presses", "Telephoto shutter & rotary presses", 1.8, "1950", telephotoAndPresses),
    makeCue("foley-truce-tent-telephones", "Truce-tent three-language telephones", 2.0, "1950", truceTentTelephones),
    makeCue("foley-teletype-clatter", "Teletype clatter & stamp thud", 1.8, "1950", teletypeClatter),
    makeCue("foley-splinter-missile-darts", "Splinter missile & dart cracks", 2.0, "1950", splinterMissileDarts),
    makeCue("foley-winch-rocket-glass-wash", "Hand winch, rocket & glass wash", 2.4, "1950", winchRocketGlassWash),
    makeCue("foley-four-props-tea-rattle", "Four propellers & rattling tea glass", 2.0, "1950", fourPropsTeaRattle),
    makeCue("foley-switchboard-grid-cutoff", "Switchboard handle drop & grid cutoff", 1.8, "1950", switchboardGridCutoff),
    makeCue("foley-three-clocks-0400", "Three out-of-sync 04:00 clocks", 2.0, "1950", threeClocks0400),
    makeCue("foley-twelve-towers-printer", "Twelve-tower turbine bend & printer", 2.2, "1950", twelveTowersPrinter),
    makeCue("foley-station-one-shutter-shell", "Station One shutter & shell whistle", 2.2, "1950", stationOneShutterShell),
    makeCue("foley-stratospheric-wind-chime", "4s stratospheric wind & crystal chime", 4.0, "1950", stratosphericWindChime),
    makeCue("foley-basel-brick-tin", "Basel loose brick & powder-tin scrape", 1.6, "1950", baselBrickTin),
    makeCue("foley-region41-switch-fan", "Region 41 switch-off & fan spin-down", 1.8, "2050", region41SwitchFan),
    makeCue("foley-coughing-generator-spark", "Coughing generator & bypass spark", 1.8, "2050", coughingGeneratorSpark),
    makeCue("foley-freighter-lamp-rain", "Swinging freighter lamp & rain on steel", 2.0, "2050", freighterLampRain),
    makeCue("foley-catapult-vtol-swell", "Carrier catapult/VTOL over strait swell", 2.2, "2050", catapultVtolSwell),
    makeCue("foley-dead-lattice-pulse", "Dead-Lattice sub-bass catalyst pulse", 2.0, "2050", deadLatticePulse),
    makeCue("foley-cargo-jet-parachutes", "Cargo-jet roar & parachute snaps", 2.0, "2050", cargoJetParachutes),
    makeCue("foley-mach20-asteroid-catalyst", "Mach-20 asteroid & catalyst shockwave", 3.0, "2050", mach20AsteroidCatalyst),
    makeCue("foley-tape-reel-1956b", "1956-B magnetic tape-reel spin", 1.8, "2050", tapeReel1956b),
    makeCue("foley-steel-locker-2050b", "2050-B steel locker close", 1.5, "2050", steelLocker2050b)
]);

export const CHRONICLE_FOLEY_CUES = Object.freeze(
    Object.fromEntries(CHRONICLE_FOLEY_LIST.map((cue) => [cue.id, cue]))
);

/** Render one chronicle foley cue deterministically as a mono Float32Array below -1.0 dBFS. */
export function renderChronicleFoley(id, seed = 1) {
    const spec = CHRONICLE_FOLEY_CUES[id];
    if (!spec) throw new Error(`Unknown chronicle foley cue: ${id}`);
    const raw = spec.make(seed);
    const [out] = finish([raw], FOLEY_TARGET_PEAK, 0.012);
    return {
        id: spec.id,
        title: spec.title,
        bus: spec.bus,
        sampleRate: RATE,
        durationSec: Number((out.length / RATE).toFixed(2)),
        samples: out
    };
}
