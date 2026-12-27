import { toAudioBuffer, createPan } from "./synth/webAudio.js";

/**
 * A sound with several takes, played straight from memory. It has the part of
 * Howler's Howl that AudioEngine uses; a Howl itself would fetch its file,
 * which the page's security policy forbids for sounds made in the browser.
 */
export class TakesSound {
    constructor(context, destination, takes, { random = Math.random } = {}) {
        Object.assign(this, { context, destination, random });
        this.takes = takes.map((channels) => toAudioBuffer(context, channels));
        this.level = 1;
        this.last = -1;
        this.nextId = 1;
        this.playing = new Map(); // id -> { source, gain, pan }
        this.onEnd = new Map();
    }

    play() {
        // Never the same take twice in a row
        const others = this.takes.length > 1 ? this.takes.map((_, i) => i).filter((i) => i !== this.last) : [0];
        this.last = others[Math.floor(this.random() * others.length)];
        const id = this.nextId++;
        const source = this.context.createBufferSource();
        source.buffer = this.takes[this.last];
        source.playbackRate.value = this.takes.length > 1 ? 0.97 + this.random() * 0.06 : 1;
        const gain = this.context.createGain();
        gain.gain.value = this.level;
        const pan = createPan(this.context);
        source.connect(gain).connect(pan).connect(this.destination);
        source.onended = () => this.finish(id);
        source.start();
        this.playing.set(id, { source, gain, pan });
        return id;
    }

    finish(id) {
        const voice = this.playing.get(id);
        if (!voice) return;
        this.playing.delete(id);
        voice.pan.disconnect();
        const done = this.onEnd.get(id);
        this.onEnd.delete(id);
        done?.(id);
    }

    /** Without an id for all that plays and all that comes. */
    volume(level, id) {
        if (id === undefined) this.level = level;
        for (const [key, { gain }] of this.playing) if (id === undefined || id === key) gain.gain.value = level;
    }

    stereo(pan, id) {
        const node = this.playing.get(id)?.pan;
        if (node?.pan) node.pan.value = pan;
    }

    once(event, callback, id) {
        if (event === "end" && this.playing.has(id)) this.onEnd.set(id, callback);
    }

    stop(id) {
        for (const [key, { source, gain }] of [...this.playing]) {
            if (id !== undefined && id !== key) continue;
            // A few milliseconds to silence, so that it doesn't click
            gain.gain.setTargetAtTime(0, this.context.currentTime, 0.008);
            source.stop(this.context.currentTime + 0.05);
        }
    }

    unload() {
        this.stop();
        this.takes = [];
    }
}
