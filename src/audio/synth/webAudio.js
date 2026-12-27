/** The few steps from samples to Web Audio that effects and music share. */

import { createRngFn } from "../../core/seededRandom.js";
import { RATE } from "./dsp.js";

export function toAudioBuffer(context, channels, rate = RATE) {
    const buffer = context.createBuffer(channels.length, channels[0].length, rate);
    channels.forEach((channel, i) => buffer.copyToChannel(channel, i));
    return buffer;
}

/** A stereo pan node, or a plain gain where the browser has none. */
export function createPan(context, pan = 0) {
    if (typeof context.createStereoPanner !== "function") return context.createGain();
    const node = context.createStereoPanner();
    node.pan.value = pan;
    return node;
}

/**
 * The echo of a large factory hall, for a ConvolverNode. Made at the rate of the
 * sound device, often 48 kHz: a ConvolverNode throws on any other, unlike a
 * buffer that is played.
 */
export function hallResponse(context, { seconds = 2.4, dark = 0.62 } = {}) {
    const rate = context.sampleRate;
    const channels = [0, 1].map((side) => {
        const random = createRngFn(9000 + side);
        const out = new Float32Array(Math.round(seconds * rate));
        const start = Math.round(0.018 * rate);
        let held = 0;
        for (let i = start; i < out.length; i++) {
            const t = (i - start) / rate;
            // The longer it rings, the duller it gets
            const smooth = Math.min(0.94, dark + t * 0.16) ** (RATE / rate);
            held = held * smooth + (random() * 2 - 1) * (1 - smooth);
            out[i] = held * Math.exp(-6.908 * t / seconds);
        }
        let energy = 0;
        for (const v of out) energy += v * v;
        const level = 1 / Math.sqrt(energy);
        return out.map((v) => v * level);
    });
    return toAudioBuffer(context, channels, rate);
}

/** DS18: nothing leaves the game above -1 dBFS. A fast compressor, then a curve that is straight up to the ceiling's knee. */
export function createLimiter(context) {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 3;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    // The browser's compressor turns itself up; this takes that back
    const trim = context.createGain();
    trim.gain.value = Math.pow(10, -2.5 / 20);
    const ceiling = context.createWaveShaper();
    ceiling.curve = ceilingCurve();
    limiter.connect(trim).connect(ceiling);
    return { input: limiter, output: ceiling };
}

export const CEILING = Math.pow(10, -1 / 20);

export function ceilingCurve(points = 2049) {
    const knee = 0.7;
    return Float32Array.from({ length: points }, (_, i) => {
        const x = (i / (points - 1)) * 2 - 1;
        const loud = Math.abs(x);
        if (loud <= knee) return x;
        return Math.sign(x) * (knee + (CEILING - knee) * Math.tanh((loud - knee) / (CEILING - knee)));
    });
}
