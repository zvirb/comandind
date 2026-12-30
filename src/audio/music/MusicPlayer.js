/**
 * Plays the soundtrack (AU06). It chooses songs for the mood of the match,
 * hands their notes to Web Audio a little ahead of time and crosses over from
 * one song to the next on the beat (DS18): up at the next bar, down only at the
 * end of a phrase.
 */

import { createSeededRng } from "../../core/seededRandom.js";
import { createPan, hallResponse, toAudioBuffer } from "../synth/webAudio.js";
import { BARS_PER_PHRASE, PHRASE_STEPS, composePhrase, secondsPerStep, voicesOf } from "./composer.js";
import { INSTRUMENTS } from "./instruments.js";
import { songsFor } from "./songs.js";
import { log } from "../../utils/logger.js";

/** Notes are handed over this long before they sound; background tabs only wake once a second. */
const AHEAD_SECONDS = 1.6;
const LOOK_MS = 200;
/** The song after this one is made when so many phrases are left, half a minute, so that fewer songs are held in memory. */
const PHRASES_TO_LOAD = 4;
const UP_FADE = 0.12;
const DOWN_FADE = 4;
const RANK = Object.freeze({ menu: 0, calm: 0, skirmish: 1, climax: 2, victory: 3, defeat: 3 });

/** How loud a part is at some heat of the fighting: it comes in over a fifth of the scale. */
export function partLevel({ level, heat = 0 }, now) {
    return heat <= 0 ? level : level * Math.min(1, Math.max(0, (now - heat) / 0.2 + 1));
}

/**
 * What all songs go through last, the mastering. In order: nothing below what a
 * speaker can move, less of the thick low middle, a clearer top, everything
 * below 130 Hz in the middle of the room, then a gentle compressor.
 */
const TONE = Object.freeze([
    { type: "highpass", frequency: 30, Q: 0 },
    { type: "peaking", frequency: 270, Q: 0.7, gain: -3 },
    { type: "peaking", frequency: 3200, Q: 0.6, gain: 1.5 },
    { type: "highshelf", frequency: 6000, gain: 5 }
]);
const MONO_BELOW_HZ = 130;

function toneOf(context, { type, frequency, Q, gain }) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    if (Q !== undefined) node.Q.value = Q;
    if (gain !== undefined) node.gain.value = gain;
    return node;
}

/** Left and right share their lowest tones: what differs between the two sides loses its bass. */
function monoLows(context, source) {
    const gain = (value) => {
        const node = context.createGain();
        node.gain.value = value;
        return node;
    };
    const sides = context.createChannelSplitter(2);
    const [middle, side, other] = [gain(0.5), gain(0.5), gain(-0.5)];
    source.connect(sides);
    for (const channel of [0, 1]) sides.connect(middle, channel);
    sides.connect(side, 0);
    sides.connect(other, 1);
    const thin = toneOf(context, { type: "highpass", frequency: MONO_BELOW_HZ, Q: 0 });
    side.connect(thin);
    other.connect(thin);
    const flipped = gain(-1);
    thin.connect(flipped);
    const out = context.createChannelMerger(2);
    for (const channel of [0, 1]) middle.connect(out, 0, channel);
    thin.connect(out, 0, 0);
    flipped.connect(out, 0, 1);
    return out;
}

/** The echo and the mastering that all songs share. Returns where to plug songs in. */
export function createMusicDesk(context, destination) {
    const input = context.createGain();
    input.channelCount = 2;
    input.channelCountMode = "explicit";
    const hall = context.createConvolver();
    hall.normalize = false;
    hall.buffer = hallResponse(context);
    hall.connect(input);
    const toned = TONE.reduce((last, tone) => last.connect(toneOf(context, tone)), input);
    const glue = context.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.knee.value = 10;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.012;
    glue.release.value = 0.18;
    monoLows(context, toned).connect(glue);
    glue.connect(destination);
    return { dry: input, hall };
}

/** One song on the desk: a channel for each part, and its notes as they come. */
export class Deck {
    constructor(context, desk, song, buffers, { seed = 1, heat = 0 } = {}) {
        Object.assign(this, { context, song, buffers });
        this.rng = createSeededRng(seed);
        this.phrase = 0; // the next one to hand over
        this.nextAt = 0; // when that one starts
        this.out = context.createGain();
        this.out.gain.value = song.level * 0.5;
        this.echo = context.createGain();
        this.echo.gain.value = song.level * 0.5;
        if (song.air) this.out.connect(toneOf(context, { type: "highshelf", frequency: 3200, gain: song.air })).connect(desk.dry);
        else this.out.connect(desk.dry);
        this.echo.connect(desk.hall);
        this.channels = Object.fromEntries(Object.entries(song.parts).map(([id, part]) => {
            const input = context.createGain();
            input.gain.value = partLevel(part, heat);
            const pan = createPan(context, part.pan);
            input.connect(pan).connect(this.out);
            if (part.echo) {
                const send = context.createGain();
                send.gain.value = part.echo;
                pan.connect(send).connect(this.echo);
            }
            return [id, input];
        }));
    }

    get phraseSeconds() {
        return PHRASE_STEPS * secondsPerStep(this.song);
    }

    start(at) {
        this.startedAt = at;
        this.nextAt = at;
    }

    get finished() {
        return this.phrase >= this.song.order.length;
    }

    nearEnd() {
        return this.song.order.length - this.phrase <= PHRASES_TO_LOAD;
    }

    /** Hand the next phrase to Web Audio. */
    schedulePhrase() {
        const step = secondsPerStep(this.song);
        for (const event of composePhrase(this.song, this.phrase, this.rng)) {
            const buffer = this.buffers.get(event.key);
            if (!buffer) continue;
            const at = this.nextAt + event.step * step;
            const source = this.context.createBufferSource();
            source.buffer = buffer;
            const stroke = this.context.createGain();
            stroke.gain.setValueAtTime(event.velocity, at);
            source.connect(stroke).connect(this.channels[event.part]);
            source.start(at);
            const { release } = INSTRUMENTS[this.song.parts[event.part].play];
            if (release) {
                const end = at + event.steps * step;
                stroke.gain.setValueAtTime(event.velocity, end);
                stroke.gain.linearRampToValueAtTime(0, end + release);
                source.stop(end + release);
            }
        }
        this.nextAt += this.phraseSeconds;
        this.phrase++;
    }

    setHeat(heat) {
        for (const [id, part] of Object.entries(this.song.parts)) {
            if (part.heat) this.channels[id].gain.setTargetAtTime(partLevel(part, heat), this.context.currentTime, 0.6);
        }
    }

    /** The first bar line at or after a moment. */
    barAfter(time) {
        const bar = this.phraseSeconds / BARS_PER_PHRASE;
        return this.startedAt + Math.ceil(Math.max(0, time - this.startedAt) / bar - 1e-6) * bar;
    }

    /** Wait until the end of the current phrase before dropping down in mood. */
    crossDownAt() {
        return this.nextAt;
    }

    /** Get quiet over `seconds` from `at` on, then go. */
    fadeOut(at, seconds) {
        this.endsAt = at + seconds;
        for (const { gain } of [this.out, this.echo]) {
            gain.setValueAtTime(gain.value, at);
            gain.linearRampToValueAtTime(0, this.endsAt);
        }
    }

    destroy() {
        this.out.disconnect();
        this.echo.disconnect();
    }
}

/** A recorded audio file on the music bus, bypassing synth mastering and hall reverb. */
export class RecordedDeck {
    constructor(context, destination, song, buffer) {
        Object.assign(this, { context, song, buffer });
        this.out = context.createGain();
        this.out.gain.value = song.level ?? 0.85;
        this.out.connect(destination);
        this.startedAt = 0;
        this.nextAt = 0;
        this.endsAt = Infinity;
        this.source = null;
    }

    start(at) {
        this.source = this.context.createBufferSource();
        this.source.buffer = this.buffer;
        this.source.connect(this.out);
        this.source.start(at);
        this.startedAt = at;
        this.nextAt = at + (this.buffer.duration || 0);
    }

    get finished() {
        return true;
    }

    nearEnd(now) {
        return this.nextAt - now <= 15;
    }

    schedulePhrase() {
        this.start(this.nextAt);
    }

    setHeat() {}

    barAfter(time) {
        return Math.max(this.startedAt, time);
    }

    crossDownAt(time) {
        return Math.max(this.startedAt, time);
    }

    fadeOut(at, seconds) {
        this.endsAt = at + seconds;
        this.out.gain.setValueAtTime(this.out.gain.value, at);
        this.out.gain.linearRampToValueAtTime(0, this.endsAt);
        try {
            this.source?.stop(this.endsAt + 0.05);
        } catch {
            // Source may not have started or may already have stopped
        }
    }

    destroy() {
        try {
            this.source?.stop();
        } catch {
            // Safe cleanup if source already stopped
        }
        this.source?.disconnect();
        this.out.disconnect();
    }
}

export class MusicPlayer {
    /** `make` renders jobs, see SoundMaker. `destination` is the music bus. */
    constructor({ context, destination, make, seed = 1, loadAudio = null }) {
        Object.assign(this, { context, destination, make });
        this.loadAudio = loadAudio ?? (async (src) => {
            const response = await fetch(src);
            if (!response.ok) throw new Error(`HTTP ${response.status} loading ${src}`);
            return this.context.decodeAudioData(await response.arrayBuffer());
        });
        this.desk = createMusicDesk(context, destination);
        this.rng = createSeededRng(seed);
        this.loaded = new Map(); // song id -> Promise of its buffers
        this.ready = new Map(); // song id -> buffers
        this.upNext = {}; // mood -> song
        this.mood = null;
        this.heat = 0;
        this.deck = null;
        this.leaving = []; // decks that fade out
        this.after = null; // the mood that follows a song that plays once
        this.timer = null;
    }

    /** Have a song rendered or loaded. Songs that are not due any more are forgotten. */
    load(song) {
        if (!this.loaded.has(song.id)) {
            const promise = song.src
                ? this.loadAudio(song.src).then((buffer) => {
                    if (this.loaded.has(song.id)) this.ready.set(song.id, buffer);
                    return buffer;
                })
                : this.make(voicesOf(song)).then((sounds) => {
                    const buffers = new Map([...sounds].map(([key, channels]) => [key, toAudioBuffer(this.context, channels)]));
                    if (this.loaded.has(song.id)) this.ready.set(song.id, buffers);
                    return buffers;
                });
            this.loaded.set(song.id, promise.catch((error) => {
                log.error(`The song ${song.id} could not be made:`, error);
                this.loaded.delete(song.id);
                throw error;
            }));
        }
        return this.loaded.get(song.id);
    }

    /** The song that comes next in a mood: any but the one that just played. */
    nextFor(mood) {
        if (!this.upNext[mood]) {
            const songs = songsFor(mood);
            const others = songs.filter((song) => song !== this.lastOf?.[mood]);
            this.upNext[mood] = this.rng.pick(others.length > 0 ? others : songs);
        }
        return this.upNext[mood];
    }

    /** Render what these moods will play next, one after the other. */
    prepare(moods) {
        this.wanted = moods;
        this.forget();
        for (const mood of moods) this.load(this.nextFor(mood)).catch(() => {});
    }

    forget() {
        const keep = new Set([...(this.wanted ?? []), this.mood, this.after].filter(Boolean).map((mood) => this.nextFor(mood).id));
        for (const deck of [this.deck, ...this.leaving]) if (deck) keep.add(deck.song.id);
        for (const id of [...this.loaded.keys()]) {
            if (keep.has(id)) continue;
            this.loaded.delete(id);
            this.ready.delete(id);
        }
    }

    /** `after` is the mood to go on with when the song plays only once. */
    setMood(mood, { after = null } = {}) {
        this.after = after;
        if (this.mood === mood) return;
        this.mood = mood;
        this.load(this.nextFor(mood)).catch(() => {});
        if (after) this.load(this.nextFor(after)).catch(() => {});
        this.start();
        this.look();
    }

    /** Play this very song, which must have been loaded, and go on in its mood. */
    request(song) {
        this.upNext[song.mood] = song;
        this.setMood(song.mood);
    }

    setHeat(heat) {
        if (Math.abs(heat - this.heat) < 0.04) return;
        this.heat = heat;
        this.deck?.setHeat(heat);
    }

    get playing() {
        return this.deck?.song ?? null;
    }

    start() {
        this.timer ??= setInterval(() => this.look(), LOOK_MS);
    }

    /** Quiet, until a mood is set again. */
    stop() {
        this.mood = null;
        this.after = null;
        if (!this.deck) return;
        this.deck.fadeOut(this.context.currentTime, 1);
        this.leaving.push(this.deck);
        this.deck = null;
    }

    /** Put a song on, at a moment. */
    play(song, at) {
        const deck = song.src
            ? new RecordedDeck(this.context, this.destination, song, this.ready.get(song.id))
            : new Deck(this.context, this.desk, song, this.ready.get(song.id), { seed: this.rng.nextUint32(), heat: this.heat });
        deck.start(at);
        deck.mood = song.mood;
        this.deck = deck;
        this.lastOf = { ...this.lastOf, [song.mood]: song };
        delete this.upNext[song.mood];
        this.forget();
    }

    /** Called a few times a second: hand over notes, change songs, clear up. */
    look() {
        const now = this.context.currentTime;
        const hadLeaving = this.leaving.length;
        this.leaving = this.leaving.filter((deck) => {
            if (deck.endsAt > now) return true;
            deck.destroy();
            return false;
        });
        if (this.leaving.length < hadLeaving) this.forget();
        const { deck } = this;
        if (!deck) {
            const song = this.mood && this.nextFor(this.mood);
            if (song && this.ready.has(song.id)) {
                this.play(song, now + 0.1);
                if (!this.deck.song.src) this.deck.schedulePhrase();
            }
            return;
        }
        if (deck.mood !== this.mood && this.crossOver(deck, now)) return;
        if (!deck.song.once && deck.mood === this.mood && deck.nearEnd(now)) {
            this.load(this.nextFor(this.mood)).catch(() => {});
        }
        while (deck.nextAt < now + AHEAD_SECONDS && this.deck === deck) {
            if (!deck.finished) deck.schedulePhrase();
            else if (deck.song.once) return this.endOnce(deck, now);
            else if (this.ready.has(this.nextFor(this.mood).id) && deck.mood === this.mood) {
                // The next song starts where this one ends, whose last notes ring on
                deck.endsAt = deck.nextAt + 4;
                this.leaving.push(deck);
                this.play(this.nextFor(this.mood), deck.nextAt);
                if (!this.deck.song.src) this.deck.schedulePhrase();
            } else deck.schedulePhrase(); // not ready yet: round again
        }
    }

    endOnce(deck, now) {
        if (now < deck.nextAt) return;
        deck.endsAt = now + 4; // its last notes ring on
        this.leaving.push(deck);
        this.deck = null;
        this.mood = this.after;
        this.after = null;
    }

    /** @returns {boolean} whether another song has taken over */
    crossOver(deck, now) {
        const song = this.nextFor(this.mood);
        if (!this.ready.has(song.id)) return false;
        const up = RANK[this.mood] > RANK[deck.mood];
        const at = up ? deck.barAfter(now + 0.15) : deck.crossDownAt(now + 0.15);
        if (at > now + AHEAD_SECONDS) return false; // up to a bar or a phrase later
        deck.fadeOut(at, up ? UP_FADE : DOWN_FADE);
        this.leaving.push(deck);
        this.play(song, at);
        if (!this.deck.song.src) this.deck.schedulePhrase();
        return true;
    }

    destroy() {
        clearInterval(this.timer);
        this.timer = null;
        for (const deck of [this.deck, ...this.leaving]) deck?.destroy();
        this.deck = null;
        this.leaving = [];
        this.loaded.clear();
        this.ready.clear();
    }
}
