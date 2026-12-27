/**
 * Turns written music (songs.js) into the notes to play (AU06). Plain logic,
 * no Web Audio. A seeded chooser adds drum fills, softer and harder strokes
 * and a player's small lateness, so a song is a little different every time.
 */

import { INSTRUMENTS } from "./instruments.js";

export const STEPS_PER_BAR = 16;
export const BARS_PER_PHRASE = 4;
export const PHRASE_STEPS = STEPS_PER_BAR * BARS_PER_PHRASE;

const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const STROKES = { X: 1, x: 0.78, o: 0.36 };
/** The last half bar before the music turns a corner, by drum. The first drum that a song has plays it. */
const FILLS = Object.freeze([
    { snare: "x.xxX.XX" }, { snare: "xx.xx.XX" }, { snare: "x..x..XX" }, { snare: "..xxxxXX" },
    { snare: "X.o.X.xX", kick: "..x...x." }, { snare: "X..X..X.", kick: ".xx.xx.x" }
]);

/** "Bb2" is 46. */
export function noteNumber(name) {
    const match = /^([A-G])([#b]?)(\d)$/.exec(name);
    if (!match) throw new Error(`Not a note: "${name}"`);
    return 12 * (Number(match[3]) + 1) + LETTERS[match[1]] + (match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0);
}

export const secondsPerStep = (song) => 60 / song.bpm / 4;

/** The bars of a pattern, repeated until they fill a phrase. */
function barsOf(pattern) {
    const bars = pattern.split("|").map((bar) => bar.trim());
    if (BARS_PER_PHRASE % bars.length !== 0) throw new Error(`${bars.length} bars don't fill a phrase: ${pattern}`);
    return Array.from({ length: BARS_PER_PHRASE }, (_, i) => bars[i % bars.length]);
}

/** Drum strokes of a phrase: `{ step, velocity }`. */
export function readDrums(pattern) {
    return barsOf(pattern).flatMap((bar, i) => {
        if (bar.length !== STEPS_PER_BAR) throw new Error(`A bar has ${bar.length} steps: ${bar}`);
        return [...bar].flatMap((stroke, step) => {
            if (stroke === ".") return [];
            if (!STROKES[stroke]) throw new Error(`Unknown stroke "${stroke}": ${bar}`);
            return [{ step: i * STEPS_PER_BAR + step, velocity: STROKES[stroke] }];
        });
    });
}

/** Notes of a phrase: `{ step, steps, notes, velocity }`. */
export function readNotes(pattern) {
    return barsOf(pattern).flatMap((bar, i) => {
        let at = 0;
        const events = [];
        for (const token of bar.split(/\s+/)) {
            const match = /^([^:]+):(\d+)(!?)$/.exec(token);
            if (!match) throw new Error(`Not a note with a length: "${token}"`);
            const steps = Number(match[2]);
            if (match[1] !== ".") {
                events.push({ step: i * STEPS_PER_BAR + at, steps, notes: match[1].split("+").map(noteNumber), velocity: match[3] ? 1 : 0.82 });
            }
            at += steps;
        }
        if (at !== STEPS_PER_BAR) throw new Error(`A bar has ${at} steps: ${bar}`);
        return events;
    });
}

const read = new Map();
function readPattern(instrument, pattern) {
    const key = `${instrument.drum ? "drum" : "note"} ${pattern}`;
    if (!read.has(key)) read.set(key, instrument.drum ? readDrums(pattern) : readNotes(pattern));
    return read.get(key);
}

/** The name of one rendered take of an instrument. */
export const voiceKey = (instrument, note) => `${instrument} ${note}`;

/** Every take that a song needs: `{ key, instrument, note, seconds }`. Each note is as long as the longest one played. */
export function voicesOf(song) {
    const voices = new Map();
    const need = (instrument, note, seconds) => {
        const key = voiceKey(instrument, note);
        const known = voices.get(key);
        if (!known) voices.set(key, { key, instrument, note, seconds });
        else known.seconds = Math.max(known.seconds, seconds);
    };
    for (const { play } of Object.values(song.parts)) {
        const { drum, versions } = INSTRUMENTS[play];
        if (drum) for (let version = 0; version < versions; version++) need(play, version, 1);
    }
    for (const phrase of Object.values(song.phrases)) {
        for (const [part, pattern] of Object.entries(phrase)) {
            const { play } = song.parts[part];
            if (INSTRUMENTS[play].drum) continue;
            for (const { steps, notes } of readPattern(INSTRUMENTS[play], pattern)) {
                for (const note of notes) need(play, note, steps * secondsPerStep(song));
            }
        }
    }
    return [...voices.values()];
}

/** Which drum patterns the end of a phrase gets when something new follows. */
function fillFor(song, phrase, rng) {
    const { snare, kick } = rng.pick(FILLS);
    const target = ["snare", "roll", "tomLow", "low"].find((part) => song.parts[part] && phrase[part]);
    if (!target) return null;
    return { [target]: snare, ...(kick && phrase.kick && { kick }) };
}

/**
 * The notes of phrase number `index` of a song, in order:
 * `{ part, key, step, steps, velocity }`. Steps are sixteenths from the start
 * of the phrase and may be broken numbers, because nobody plays like a ruler.
 */
export function composePhrase(song, index, rng) {
    const { order, phrases, parts, swing = 0 } = song;
    const name = order[index % order.length];
    const phrase = phrases[name];
    const next = order[(index + 1) % order.length];
    const before = index > 0 ? order[(index - 1) % order.length] : null;
    const turns = !song.once && next !== name;
    const fill = turns || (!song.once && rng.chance(0.3)) ? fillFor(song, phrase, rng) : null;
    const fillFrom = PHRASE_STEPS - 8;
    const events = [];
    const push = (part, note, step, steps, velocity) => {
        const late = Math.floor(step) % 2 === 1 ? swing : 0;
        const loose = rng.nextFloat(-0.035, 0.05);
        events.push({ part, key: voiceKey(parts[part].play, note), step: Math.max(0, step + late + loose), steps, velocity: Math.min(1, velocity * rng.nextFloat(0.9, 1.06)) });
    };
    for (const [part, pattern] of Object.entries(phrase)) {
        const instrument = INSTRUMENTS[parts[part].play];
        if (!instrument.drum) {
            for (const { step, steps, notes, velocity } of readPattern(instrument, pattern)) {
                for (const note of notes) push(part, note, step, steps, velocity);
            }
            continue;
        }
        for (const { step, velocity } of readPattern(instrument, pattern)) {
            if (fill && step >= fillFrom && (fill[part] || part === "hat")) continue;
            push(part, rng.nextInt(0, instrument.versions), step, 0, velocity);
        }
    }
    for (const [part, strokes] of Object.entries(fill ?? {})) {
        const { versions } = INSTRUMENTS[parts[part].play];
        [...strokes].forEach((stroke, i) => {
            if (stroke !== ".") push(part, rng.nextInt(0, versions), fillFrom + i, 0, STROKES[stroke]);
        });
    }
    // Something new begins with a crash, if the song has one
    if (parts.crash && !phrase.crash && before !== name && phrase.kick) push("crash", 0, 0, 0, 0.85);
    return events.sort((a, b) => a.step - b.step);
}
