/**
 * The soundtrack as written music (AU06, DS18, Q37). Markus, 27 December 2026:
 * the original Command & Conquer soundtrack is the inspiration. That means its
 * mix of industrial, funk, rock and electronic music with a groove under it,
 * and none of its tunes: every line here was written for this game. The songs
 * carry the names of story missions and scenes.
 *
 * How to read it. A phrase is four bars of sixteen steps; a shorter pattern
 * repeats. `|` separates bars.
 * - Drums: `X` loud, `x` normal, `o` soft, `.` nothing.
 * - Notes: `E2:3` holds E2 for three steps, `D3+F3:2` is a chord, `.:4` is a
 *   rest and `!` after the length plays it louder.
 *
 * `heat` of a part is how hot the fighting must be, 0 to 1, before it joins in.
 * `echo` is how much of it goes into the hall.
 *
 * `level` of a song brings it to the loudness of its mood: about -16 LUFS for
 * the menu and building up, -15 for a fight, -14.5 for a great battle and the
 * two endings. `air` opens the top of a dark song by so many dB.
 */

/** The five notes that every side's story comes back to: "Who decides for everyone?" In D minor. */
const THEME = "D4:3 A4:5 Bb4:2 A4:2 F4:4 | G4:3 E4:3 F4:2 D4:8";
const ANSWER = "D4:3 A4:5 C5:2 Bb4:2 G4:4 | A4:3 F4:3 E4:2 D4:8";

const redRing = {
    id: "red-ring", title: "The Red Ring", mood: "menu", bpm: 88, level: 0.9, air: 5,
    parts: {
        kick: { play: "kick", level: 0.7 },
        stamp: { play: "stamp", level: 0.62, echo: 0.25 },
        relay: { play: "relay", level: 0.38, pan: 0.45, echo: 0.1 },
        snare: { play: "snare", level: 0.42, echo: 0.2 },
        hat: { play: "hat", level: 0.48, pan: -0.3 },
        bass: { play: "machineBass", level: 0.5 },
        pad: { play: "brassPad", level: 0.27, echo: 0.35 },
        horns: { play: "brass", level: 0.36, echo: 0.35 },
        choir: { play: "choir", level: 0.3, echo: 0.4 },
        voice: { play: "theremin", level: 0.2, pan: 0.15, echo: 0.55 },
        morse: { play: "morse", level: 0.05, pan: -0.6, echo: 0.3 }
    },
    phrases: {
        intro: {
            relay: "x...x...x...x.x.", stamp: "X...............",
            pad: "D3+A3:16 | D3+A3:16 | Bb2+F3:16 | A2+E3:16",
            morse: "D6:1 .:1 D6:3 .:1 D6:1 .:1 D6:3 .:5 | .:16 | D6:1 .:1 D6:1 .:3 D6:3 .:7 | .:16"
        },
        pulse: {
            relay: "x.o.x.o.x.o.x.xo", stamp: "X...............", kick: "x.....x...x.....",
            bass: "D2:2 .:1 D2:1 .:2 D2:2 .:2 F2:2 E2:2 C2:2 | D2:2 .:1 D2:1 .:2 D2:2 .:2 A1:2 C2:2 D2:2 | Bb1:2 .:1 Bb1:1 .:2 Bb1:2 .:2 D2:2 C2:2 Bb1:2 | A1:2 .:1 A1:1 .:2 A1:2 .:2 C#2:2 E2:2 A1:2",
            pad: "D3+A3:16 | D3+A3:16 | Bb2+F3:16 | A2+E3:16"
        },
        theme: {
            relay: "x.o.x.o.x.o.x.xo", stamp: "X...............", kick: "X.....x...x.....", snare: "........X.......", hat: "x.x.x.x.x.x.x.x.",
            bass: "D2:2 .:1 D2:1 .:2 D2:2 .:2 F2:2 E2:2 C2:2 | D2:2 .:1 D2:1 .:2 D2:2 .:2 A1:2 C2:2 D2:2 | Bb1:2 .:1 Bb1:1 .:2 Bb1:2 .:2 D2:2 C2:2 Bb1:2 | A1:2 .:1 A1:1 .:2 A1:2 .:2 C#2:2 E2:2 A1:2",
            horns: `${THEME.replaceAll("4:", "3:")} | Bb2:3 F3:5 G3:2 F3:2 D3:4 | C#3:6 E3:2 A2:8`,
            pad: "D2+D3:16 | D2+D3:16 | Bb2+F3:16 | A2+E3:16"
        },
        lament: {
            relay: "x...x...x...x.x.", stamp: "X...............",
            choir: "D3+F3+A3:16 | C3+E3+G3:16 | Bb2+D3+F3:16 | A2+C#3+E3:16",
            voice: `${THEME} | F4:3 D5:5 C5:2 Bb4:2 A4:4 | G4:4 F4:4 E4:8`,
            bass: "D2:16 | C2:16 | Bb1:16 | A1:16"
        },
        full: {
            relay: "x.o.x.o.x.o.x.xo", stamp: "X.......X.......", kick: "X.....x...x.....", snare: "........X......o", hat: "x.x.x.x.x.x.x.x.",
            bass: "D2:2 .:1 D2:1 .:2 D2:2 .:2 F2:2 E2:2 C2:2 | C2:2 .:1 C2:1 .:2 C2:2 .:2 E2:2 D2:2 C2:2 | Bb1:2 .:1 Bb1:1 .:2 Bb1:2 .:2 D2:2 C2:2 Bb1:2 | A1:2 .:1 A1:1 .:2 A1:2 .:2 C#2:2 E2:2 A1:2",
            choir: "D3+F3+A3:16 | C3+E3+G3:16 | Bb2+D3+F3:16 | A2+C#3+E3:16",
            horns: `${ANSWER} | F4:3 D4:3 Bb3:2 F4:8 | E4:3 C#4:3 A3:2 E4:8`
        }
    },
    order: ["intro", "pulse", "theme", "pulse", "lament", "full", "full", "lament", "theme"]
};

/**
 * Garage house (Markus, 27 December 2026): a kick on every beat, claps on two
 * and four, late sixteenths, minor ninths on organ and piano, and a round organ
 * bass that leaves the kick its place. The slapped bass guitar is only a quiet
 * answer at the end of a line.
 */
const HOUSE = Object.freeze({
    kick: "X...X...X...X...", snare: "....x.......x...", clap: "....X.......X...", open: "..x...x...x...x.", hat: "x.ox.xo.x.ox.xox"
});
const CONGAS = Object.freeze({ high: "...x..x....x..o. | ...x..x...ox..x.", low: ".o......x..o.... | .o......x....x.." });
const BELT_BASS = "E1:2 .:1 E2:1 .:2 E1:2 .:1 G1:1 .:1 E1:1 .:2 D2:1 E2:1 | A1:2 .:1 A1:1 .:2 A1:2 .:1 G1:1 .:1 A1:1 .:2 C2:1 A1:1 | C2:2 .:1 C2:1 .:2 C2:2 .:1 B1:1 .:1 C2:1 .:2 G1:1 A1:1 | B1:2 .:1 B1:1 .:2 B1:2 .:1 A1:1 .:1 B1:1 .:2 F#1:1 D#1:1";
const BELT_STABS = ".:3 G3+B3+D4+F#4:1 .:2 G3+B3+D4+F#4:2 .:3 G3+B3+D4+F#4:1 .:4 | .:3 G3+B3+C4+E4:1 .:2 G3+B3+C4+E4:2 .:3 G3+B3+C4+E4:1 .:4 | .:3 G3+B3+D4+E4:1 .:2 G3+B3+D4+E4:2 .:3 G3+B3+D4+E4:1 .:4 | .:3 A3+B3+D#4+F#4:1 .:2 A3+B3+D#4+F#4:2 .:3 A3+B3+D#4+G4:1 .:2 A3+B3+D#4+F#4:2";
const BELT_SLAP = ".:16 | .:13 E2:1 .:1 G2:1 | .:16 | .:11 B2:1 .:1 A2:1 .:1 F#2:1";

const concreteBelt = {
    id: "concrete-belt", title: "The Concrete Belt", mood: "calm", bpm: 122, swing: 0.27, level: 1.15,
    parts: {
        kick: { play: "kickHouse", level: 0.74 },
        snare: { play: "snareTight", level: 0.2, echo: 0.1 },
        clap: { play: "clap", level: 0.68, echo: 0.14 },
        hat: { play: "hat", level: 0.4, pan: 0.25 },
        open: { play: "hatOpen", level: 0.44, pan: 0.12 },
        shaker: { play: "shaker", level: 0.3, pan: -0.35, heat: 0.25 },
        congaHigh: { play: "congaHigh", level: 0.24, pan: -0.4, echo: 0.1 },
        congaLow: { play: "congaLow", level: 0.26, pan: -0.25, echo: 0.1 },
        anvil: { play: "anvil", level: 0.1, pan: 0.45, echo: 0.35 },
        crash: { play: "crash", level: 0.18, echo: 0.2 },
        bass: { play: "organBass", level: 0.6 },
        slap: { play: "bassPop", level: 0.14, pan: 0.1 },
        stabs: { play: "organStab", level: 0.2, pan: -0.15, echo: 0.22 },
        piano: { play: "piano", level: 0.24, pan: 0.18, echo: 0.18 },
        strings: { play: "strings", level: 0.12, echo: 0.35 },
        chop: { play: "cleanChop", level: 0.17, pan: -0.45, echo: 0.1, heat: 0.35 }
    },
    phrases: {
        yard: {
            kick: HOUSE.kick, hat: HOUSE.hat, congaHigh: CONGAS.high, congaLow: CONGAS.low, anvil: "............x...",
            strings: "G3+D4+F#4:16 | G3+C4+E4:16 | G3+D4+E4:16 | A3+D#4+F#4:16"
        },
        groove: {
            ...HOUSE, congaHigh: CONGAS.high, congaLow: CONGAS.low, shaker: "oxoxoxoxoxoxoxox",
            bass: BELT_BASS, slap: BELT_SLAP, stabs: BELT_STABS,
            chop: ".:6 E3:1 .:6 E3:1 .:2 | .:6 A3:1 .:6 A3:1 .:2 | .:6 C4:1 .:6 C4:1 .:2 | .:6 B3:1 .:6 B3:1 .:2"
        },
        keys: {
            ...HOUSE, congaHigh: CONGAS.high, congaLow: CONGAS.low, shaker: "oxoxoxoxoxoxoxox", anvil: "............x... | ................",
            bass: BELT_BASS, slap: BELT_SLAP, stabs: BELT_STABS,
            piano: "E4+G4+B4+D5:3! .:3 D4+F#4+B4:2 .:3 E4+G4+B4:3 .:2 | E4+G4+C5:3! .:3 E4+G4+B4:2 .:3 C4+E4+A4:3 .:2 | D4+G4+B4+E5:3! .:3 D4+G4+B4:2 .:3 E4+G4+C5:3 .:2 | D#4+F#4+B4:3! .:3 D#4+A4+B4:2 .:3 D#4+F#4+B4:2 A4:1 G4:1 F#4:1"
        },
        lift: {
            ...HOUSE, congaHigh: CONGAS.high, congaLow: CONGAS.low, shaker: "oxoxoxoxoxoxoxox",
            bass: "A1:2 .:1 A1:1 .:2 A1:2 .:1 C2:1 .:1 A1:1 .:2 E1:1 G1:1 | B1:2 .:1 B1:1 .:2 B1:2 .:1 D2:1 .:1 B1:1 .:2 F#1:1 A1:1 | C2:2 .:1 C2:1 .:2 C2:2 .:1 E2:1 .:1 C2:1 .:2 G1:1 B1:1 | D2:2 .:1 D2:1 .:2 D2:2 .:1 C2:1 .:1 B1:1 .:2 A1:1 F#1:1",
            piano: "C4+E4+G4+B4:2! .:1 C4+E4+G4:1 .:2 C4+E4+G4+B4:3 .:2 E4+A4+C5:2 .:3 | D4+F#4+A4:2! .:1 D4+F#4+A4:1 .:2 D4+F#4+B4:3 .:2 F#4+A4+D5:2 .:3 | E4+G4+B4:2! .:1 E4+G4+B4:1 .:2 E4+G4+C5:3 .:2 G4+B4+E5:2 .:3 | F#4+A4+C5:2! .:1 F#4+A4+C5:1 .:2 F#4+A4+D5:3 .:2 A4+D5+F#5:2 .:3",
            strings: "E4+G4+B4:16 | F#4+A4+D5:16 | G4+B4+E5:16 | A4+C5+F#5:16",
            chop: ".:6 A3:1 .:6 A3:1 .:2 | .:6 B3:1 .:6 B3:1 .:2 | .:6 C4:1 .:6 C4:1 .:2 | .:6 D4:1 .:6 D4:1 .:2"
        },
        rest: {
            clap: HOUSE.clap, hat: HOUSE.hat, congaHigh: CONGAS.high, congaLow: CONGAS.low, anvil: "X...............|................",
            bass: "E1:12 .:4 | A1:12 .:4 | C2:12 .:4 | B1:10 .:6",
            stabs: BELT_STABS, strings: "G3+D4+F#4:16 | G3+C4+E4:16 | G3+D4+E4:16 | A3+D#4+F#4:16"
        }
    },
    order: ["yard", "groove", "groove", "keys", "keys", "lift", "groove", "keys", "rest", "lift", "keys", "lift", "keys", "groove"]
};

const nightTrucks = {
    id: "night-trucks", title: "Night Trucks", mood: "calm", bpm: 96, swing: 0.3, level: 1.25,
    parts: {
        kick: { play: "kick", level: 0.5 },
        brush: { play: "snare", level: 0.24, echo: 0.2 },
        ride: { play: "ride", level: 0.34, pan: 0.35 },
        rim: { play: "relay", level: 0.4, pan: -0.2, echo: 0.2 },
        shaker: { play: "shaker", level: 0.37, pan: -0.4, heat: 0.3 },
        bass: { play: "uprightBass", level: 0.72 },
        twang: { play: "tremoloGuitar", level: 0.46, pan: -0.2, echo: 0.3 },
        vibes: { play: "vibraphone", level: 0.26, pan: 0.35, echo: 0.35 },
        organ: { play: "organ", level: 0.13, pan: 0.2, echo: 0.25 },
        horns: { play: "brass", level: 0.22, echo: 0.35 },
        toms: { play: "tomLow", level: 0.45, heat: 0.4 }
    },
    phrases: {
        walk: {
            kick: "x.........x.....", ride: "x...x..xx...x..x", rim: "....x.......x...",
            bass: "A1:4 C2:4 D2:4 Eb2:4 | E2:4 D2:4 C2:4 B1:4 | A1:4 C2:4 E2:4 G2:4 | F2:4 E2:4 D2:4 G#1:4",
            vibes: ".:6 E4+G4+C5:3 .:7 | .:16 | .:6 E4+G4+B4:3 .:7 | .:10 D4+G#4:6"
        },
        twang: {
            kick: "x.....x...x.....", ride: "x...x..xx...x..x", rim: "....x.......x..x", brush: "....o..o....o...", toms: "x.....x.....x...",
            bass: "A1:4 C2:4 D2:4 Eb2:4 | E2:4 D2:4 C2:4 B1:4 | F1:4 A1:4 C2:4 A1:4 | E1:4 G#1:4 B1:4 D2:4",
            twang: "A2:3 .:1 E3:2 .:2 D3:2 C3:2 B2:2 G#2:2 | A2:8 .:8 | F2:3 .:1 C3:2 .:2 A2:2 C3:2 Eb3:2 D3:2 | E3:6 D3:2 B2:4 G#2:4"
        },
        lamps: {
            kick: "x.....x...x.....", ride: "x...x..xx...x..x", rim: "....x.......x..x", brush: "....x..o....x.oo", shaker: "x.xxx.xxx.xxx.xx",
            bass: "D2:4 F2:4 A2:4 F2:4 | A1:4 C2:4 E2:4 C2:4 | B1:4 D2:4 F2:4 D2:4 | E2:4 D2:4 B1:4 G#1:4",
            organ: "D3+F3+A3:16 | C3+E3+A3:16 | D3+F3+B3:16 | D3+E3+G#3:16",
            twang: "D3:3 A3:5 Bb3:2 A3:2 F3:4 | E3:3 C3:3 D3:2 A2:8 | F3:3 D3:3 B2:2 F3:8 | E3:3 D3:3 C3:2 B2:4 G#2:4",
            vibes: ".:16 | .:8 A4:2 C5:2 E5:4 | .:16 | .:8 G#4:2 B4:2 D5:4"
        },
        still: {
            rim: "x.......x.......", bass: "A1:12 G#1:4 | G1:12 F#1:4 | F1:12 E1:4 | E1:16",
            vibes: "A3+C4+E4:8 .:8 | G3+C4+E4:8 .:8 | F3+A3+E4:8 .:8 | E3+G#3+D4:8 .:8",
            horns: ".:8 E4:3 D#4:1 E4:4 | .:16 | .:8 C4:3 B3:1 C4:4 | B3:10 .:6",
        }
    },
    order: ["still", "walk", "walk", "twang", "lamps", "twang", "walk", "lamps", "still", "twang", "lamps", "twang"]
};

const twelveTowers = {
    id: "twelve-towers", title: "Twelve Towers", mood: "calm", bpm: 108, level: 1.32, air: 5,
    parts: {
        kick: { play: "kick", level: 0.76 },
        snare: { play: "snareTight", level: 0.38, echo: 0.15 },
        hat: { play: "hat", level: 0.37, pan: 0.2 },
        open: { play: "hatOpen", level: 0.27, pan: 0.2 },
        relay: { play: "relay", level: 0.3, pan: -0.5, echo: 0.2 },
        pulse: { play: "pulse", level: 0.27, pan: 0.3, echo: 0.3 },
        pulseLow: { play: "pulse", level: 0.24, pan: -0.35, echo: 0.2 },
        bass: { play: "machineBass", level: 0.5 },
        glass: { play: "glass", level: 0.2, pan: 0.1, echo: 0.5 },
        strings: { play: "strings", level: 0.21, echo: 0.35 },
        voice: { play: "theremin", level: 0.15, echo: 0.5 },
        steam: { play: "steam", level: 0.12, pan: 0.5, echo: 0.2, heat: 0.3 },
        toms: { play: "tomHigh", level: 0.4, pan: -0.2, heat: 0.35 }
    },
    phrases: {
        wake: {
            relay: "x.xx.x.xx.xx.x.x", kick: "X...x...x...x...",
            pulse: "F#4:1 .:1 C#5:1 F#4:1 .:1 A4:1 .:1 C#5:1 F#4:1 .:1 B4:1 A4:1 .:1 E4:1 .:1 C#4:1",
            glass: "C#6:4 .:12 | .:8 A5:4 .:4 | F#5:4 .:12 | .:8 G#5:4 .:4"
        },
        current: {
            relay: "x.xx.x.xx.xx.x.x", kick: "X...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", steam: "............x...", toms: "......x..x....x.",
            pulse: "F#4:1 .:1 C#5:1 F#4:1 .:1 A4:1 .:1 C#5:1 F#4:1 .:1 B4:1 A4:1 .:1 E4:1 .:1 C#4:1 | F#4:1 .:1 C#5:1 F#4:1 .:1 A4:1 .:1 C#5:1 F#4:1 .:1 B4:1 A4:1 .:1 E4:1 .:1 C#4:1 | D4:1 .:1 A4:1 D4:1 .:1 F#4:1 .:1 A4:1 D4:1 .:1 B4:1 A4:1 .:1 F#4:1 .:1 E4:1 | E4:1 .:1 B4:1 E4:1 .:1 G#4:1 .:1 B4:1 E4:1 .:1 C#5:1 B4:1 .:1 G#4:1 .:1 E4:1",
            bass: "F#1:1 .:1 F#1:1 F#2:1 .:2 F#1:1 .:1 F#1:1 .:1 E1:1 F#1:1 .:2 A1:1 .:1 | F#1:1 .:1 F#1:1 F#2:1 .:2 F#1:1 .:1 F#1:1 .:1 E1:1 F#1:1 .:2 C#2:1 .:1 | D1:1 .:1 D1:1 D2:1 .:2 D1:1 .:1 D1:1 .:1 C#1:1 D1:1 .:2 A1:1 .:1 | E1:1 .:1 E1:1 E2:1 .:2 E1:1 .:1 E1:1 .:1 D1:1 E1:1 .:2 G#1:1 .:1"
        },
        light: {
            relay: "x.xx.x.xx.xx.x.x", kick: "X...x...x...x..x", snare: "....X.......X..o", hat: "..x...x...x...x.", open: "..x...x...x...x.", steam: "............x...", toms: "......x..x....x.",
            pulse: "F#4:1 .:1 C#5:1 F#4:1 .:1 A4:1 .:1 C#5:1 F#4:1 .:1 B4:1 A4:1 .:1 E4:1 .:1 C#4:1 | E4:1 .:1 C#5:1 E4:1 .:1 A4:1 .:1 C#5:1 E4:1 .:1 B4:1 A4:1 .:1 E4:1 .:1 C#4:1 | D4:1 .:1 A4:1 D4:1 .:1 F#4:1 .:1 A4:1 D4:1 .:1 B4:1 A4:1 .:1 F#4:1 .:1 E4:1 | E4:1 .:1 B4:1 E4:1 .:1 G#4:1 .:1 B4:1 E4:1 .:1 C#5:1 B4:1 .:1 G#4:1 .:1 E4:1",
            bass: "F#1:1 .:1 F#1:1 F#2:1 .:2 F#1:1 .:1 F#1:1 .:1 E1:1 F#1:1 .:2 A1:1 .:1 | A1:1 .:1 A1:1 A2:1 .:2 A1:1 .:1 A1:1 .:1 G#1:1 A1:1 .:2 E1:1 .:1 | D1:1 .:1 D1:1 D2:1 .:2 D1:1 .:1 D1:1 .:1 C#1:1 D1:1 .:2 A1:1 .:1 | E1:1 .:1 E1:1 E2:1 .:2 E1:1 .:1 E1:1 .:1 D1:1 E1:1 .:2 G#1:1 .:1",
            strings: "F#3+A3+C#4:16 | E3+A3+C#4:16 | D3+F#3+A3:16 | E3+G#3+B3:16",
            voice: "F#4:3 C#5:5 D5:2 C#5:2 A4:4 | B4:3 G#4:3 A4:2 E4:8 | F#4:3 A4:5 B4:2 A4:2 F#4:4 | G#4:6 A4:2 B4:8"
        },
        switchboard: {
            relay: "xxxxx.xxxxx.xxxx", kick: "X...............",
            pulseLow: "F#3:1 .:2 F#3:1 .:2 F#3:1 .:3 F#3:1 .:2 E3:1 .:2 | F#3:1 .:2 F#3:1 .:2 F#3:1 .:3 F#3:1 .:2 A3:1 .:2 | D3:1 .:2 D3:1 .:2 D3:1 .:3 D3:1 .:2 C#3:1 .:2 | C#3:1 .:2 C#3:1 .:2 C#3:1 .:3 C#3:1 .:2 E#3:1 .:2",
            strings: "F#3+A3+C#4:16 | F#3+A3+C#4:16 | D3+F#3+B3:16 | C#3+E#3+B3:16",
            glass: ".:4 C#6:2 A5:2 F#5:8 | .:16 | .:4 B5:2 A5:2 F#5:8 | .:4 G#5:4 E#5:8"
        }
    },
    order: ["wake", "current", "current", "light", "switchboard", "current", "light", "light", "switchboard", "wake", "current", "light"]
};

const longLens = {
    id: "long-lens", title: "Long Lens", mood: "calm", bpm: 100, swing: 0.1, level: 1.2,
    parts: {
        kick: { play: "kick", level: 0.6 },
        low: { play: "darbukaLow", level: 0.55, echo: 0.15 },
        rim: { play: "darbukaRim", level: 0.36, pan: 0.3, echo: 0.15 },
        shaker: { play: "shaker", level: 0.37, pan: -0.35 },
        snare: { play: "snareTight", level: 0.4, echo: 0.15, heat: 0.3 },
        bass: { play: "bass", level: 0.48 },
        twang: { play: "tremoloGuitar", level: 0.42, pan: -0.25, echo: 0.35 },
        strings: { play: "strings", level: 0.19, echo: 0.4 },
        choir: { play: "choir", level: 0.22, echo: 0.5 },
        organ: { play: "organ", level: 0.12, pan: 0.3, echo: 0.2 },
        guitar: { play: "guitarMuted", level: 0.3, heat: 0.4 }
    },
    phrases: {
        dunes: {
            low: "X.....x...x.....", rim: "...x....x....x.x", shaker: "x.x.x.x.x.x.x.x.",
            strings: "D3+A3:16 | D3+A3:16 | Eb3+Bb3:16 | D3+A3:16",
            twang: ".:16 | D3:2 Eb3:2 F#3:4 Eb3:2 D3:6 | .:16 | A2:2 C3:2 D3:4 C3:2 A2:6"
        },
        road: {
            kick: "X.....x...x.....", low: "X.....x...x...x.", rim: "...xo...x..ox.xo", shaker: "xoxoxoxoxoxoxoxo", snare: "....x.......x..o",
            bass: "D2:3 D2:3 A1:2 .:2 D2:2 Eb2:2 C2:2 | D2:3 D2:3 A1:2 .:2 F#2:2 Eb2:2 D2:2 | Eb2:3 Eb2:3 Bb1:2 .:2 Eb2:2 G2:2 F2:2 | D2:3 D2:3 A1:2 .:2 C2:2 Bb1:2 A1:2",
            guitar: "D2:1 .:2 D2:1 .:2 D2:1 .:3 D2:1 .:1 D2:1 .:3"
        },
        caravan: {
            kick: "X.....x...x.....", low: "X.....x...x...x.", rim: "...xo...x..ox.xo", shaker: "xoxoxoxoxoxoxoxo", snare: "....x.......x..o",
            bass: "D2:3 D2:3 A1:2 .:2 D2:2 Eb2:2 C2:2 | D2:3 D2:3 A1:2 .:2 F#2:2 Eb2:2 D2:2 | G1:3 G1:3 D2:2 .:2 G1:2 Bb1:2 A1:2 | D2:3 D2:3 A1:2 .:2 C2:2 Bb1:2 A1:2",
            twang: "A3:3 G3:1 F#3:2 G3:2 A3:4 Bb3:2 A3:2 | G3:2 F#3:2 Eb3:4 D3:8 | Bb3:3 A3:1 G3:2 A3:2 Bb3:4 C4:2 Bb3:2 | A3:2 G3:2 F#3:2 Eb3:2 D3:8",
            organ: "D3+F#3+A3:14 .:2 | Eb3+G3+Bb3:6 D3+F#3+A3:10 | G3+Bb3+D4:14 .:2 | Eb3+G3+C4:6 D3+F#3+A3:10",
            guitar: "D2:1 .:2 D2:1 .:2 D2:1 .:3 D2:1 .:1 D2:1 .:3"
        },
        prayer: {
            low: "X...............", rim: "............x.x.", shaker: "x...x...x...x...",
            choir: "D3+A3:16 | D3+F#3+A3:16 | Eb3+G3+Bb3:16 | D3+F#3+A3:16",
            twang: "D3:3 A3:5 Bb3:2 A3:2 F#3:4 | G3:3 Eb3:3 F#3:2 D3:8 | .:16 | .:16"
        }
    },
    order: ["dunes", "road", "caravan", "road", "caravan", "prayer", "dunes", "road", "caravan", "caravan", "prayer"]
};

const dustAndSmoke = {
    id: "dust-and-smoke", title: "Dust and Smoke", mood: "skirmish", bpm: 118, level: 0.82,
    parts: {
        kick: { play: "kickHard", level: 0.8 },
        snare: { play: "snare", level: 0.66, echo: 0.1 },
        hat: { play: "hat", level: 0.41, pan: 0.25 },
        crash: { play: "crash", level: 0.3, echo: 0.1 },
        low: { play: "darbukaLow", level: 0.5, pan: -0.2, echo: 0.1 },
        rim: { play: "darbukaRim", level: 0.34, pan: 0.35, echo: 0.1 },
        bass: { play: "bass", level: 0.44 },
        chug: { play: "guitarMuted", level: 0.5 },
        guitar: { play: "guitar", level: 0.4, echo: 0.08 },
        lead: { play: "leadGuitar", level: 0.24, pan: -0.1, echo: 0.3 },
        horns: { play: "brass", level: 0.3, echo: 0.2, heat: 0.3 },
        organ: { play: "organ", level: 0.16, pan: 0.25, echo: 0.15 }
    },
    phrases: {
        raid: {
            kick: "X..x..x.X..x....", snare: "....X..o....X.o.", hat: "x.x.x.x.x.x.x.x.", low: "x..x..x...x..x..", rim: "..x..x..xx..x.xx",
            bass: "E1:3 E1:3 E1:2 F1:2 .:1 E1:3 D1:2 | E1:3 E1:3 E1:2 G#1:2 .:1 F1:3 E1:2",
            chug: "E2:1 E2:1 .:1 E2:1 E2:1 .:1 E2:1 E2:1 .:3 E2:1 E2:1 .:3 | E2:1 E2:1 .:1 E2:1 E2:1 .:1 E2:1 E2:1 .:3 .:5",
            guitar: ".:8 F2:2 .:4 D2:2 | .:8 G#2:3 F2:3 E2:2"
        },
        ambush: {
            kick: "X..x..x.X..x....", snare: "....X..o....X.o.", hat: "x.x.x.x.x.x.x.x.", low: "x..x..x...x..x..", rim: "..x..x..xx..x.xx",
            bass: "E1:3 E1:3 E1:2 F1:2 .:1 E1:3 D1:2 | E1:3 E1:3 E1:2 G#1:2 .:1 F1:3 E1:2 | A1:3 A1:3 A1:2 C2:2 .:1 B1:3 A1:2 | F1:3 F1:3 F1:2 G1:2 .:1 G#1:3 B1:2",
            chug: "E2:1 E2:1 .:1 E2:1 E2:1 .:1 E2:1 E2:1 .:3 E2:1 E2:1 .:3 | E2:1 E2:1 .:1 E2:1 E2:1 .:1 E2:1 E2:1 .:3 .:5 | A2:1 A2:1 .:1 A2:1 A2:1 .:1 A2:1 A2:1 .:3 A2:1 A2:1 .:3 | F2:1 F2:1 .:1 F2:1 F2:1 .:1 F2:1 F2:1 .:8",
            guitar: ".:8 F2:2 .:4 D2:2 | .:8 G#2:3 F2:3 E2:2 | .:8 C3:2 .:4 G2:2 | .:8 G2:3 G#2:3 B2:2",
            lead: "E4:3 B4:5 C5:2 B4:2 G#4:4 | A4:3 F4:3 G#4:2 E4:8 | C5:3 B4:1 A4:2 B4:2 C5:4 D5:2 E5:2 | F5:4 E5:4 D5:2 C5:2 B4:4",
            horns: "E3+B3:2! .:14 | .:16 | A3+E4:2! .:14 | F3+C4:2! .:6 G3+D4:3 G#3+D#4:3 B3+F#4:2"
        },
        halt: {
            kick: "X...............", low: "x..x..x...x..x..", rim: "..x..x..xx..x.xx", hat: "x...x...x...x...",
            bass: "E1:10 .:6 | F1:10 .:6 | G1:10 .:6 | F1:10 .:6",
            organ: "E3+G#3+B3:12 .:4 | F3+A3+C4:12 .:4 | G3+B3+D4:12 .:4 | F3+A3+C4:12 .:4",
            guitar: "E2:8! .:8 | F2:8 .:8 | G2:8 .:8 | F2:4 .:4 F2:2 .:2 G#2:2 .:2"
        },
        breakout: {
            kick: "X.x...x.X.x...x.", snare: "....X.......X..x", hat: "xxxxxxxxxxxxxxxx", low: "x..x..x...x..x..",
            bass: "E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 | G1:2 G1:2 G1:2 G1:2 G1:2 G1:2 G1:2 G1:2 | A1:2 A1:2 A1:2 A1:2 C2:2 C2:2 C2:2 C2:2 | F1:2 F1:2 F1:2 F1:2 B1:2 B1:2 G#1:2 G#1:2",
            guitar: "E2:6! E2:2 E2:8 | G2:6 G2:2 G2:8 | A2:8 C3:8 | F2:8 B2:4 G#2:4",
            horns: "E3+B3:6! E3+B3:2 E3+B3:4 .:4 | G3+D4:6 G3+D4:2 G3+D4:4 .:4 | A3+E4:8 C4+G4:8 | F3+C4:8 B3+F#4:8",
            organ: "E4+B4:16 | D4+B4:16 | E4+A4:8 E4+C5:8 | F4+A4:8 D#4+B4:8"
        }
    },
    order: ["raid", "ambush", "raid", "breakout", "halt", "raid", "ambush", "breakout", "ambush", "halt", "breakout"]
};

const brokenFlag = {
    id: "broken-flag", title: "Broken Flag", mood: "skirmish", bpm: 116, level: 0.82,
    parts: {
        kick: { play: "kickHard", level: 0.84 },
        snare: { play: "snare", level: 0.66, echo: 0.12 },
        roll: { play: "snareTight", level: 0.36, pan: 0.15, echo: 0.15 },
        hat: { play: "hat", level: 0.37, pan: -0.25 },
        crash: { play: "crash", level: 0.3, echo: 0.1 },
        anvil: { play: "anvil", level: 0.34, pan: 0.35, echo: 0.25 },
        anvilLow: { play: "anvilLow", level: 0.36, pan: -0.35, echo: 0.25 },
        stamp: { play: "stamp", level: 0.5, echo: 0.15 },
        steam: { play: "steam", level: 0.16, pan: 0.5, echo: 0.1 },
        bass: { play: "machineBass", level: 0.46 },
        chug: { play: "guitarMuted", level: 0.54 },
        guitar: { play: "guitar", level: 0.42, echo: 0.08 },
        horns: { play: "brass", level: 0.36, echo: 0.25 },
        choir: { play: "choir", level: 0.24, echo: 0.35, heat: 0.35 }
    },
    phrases: {
        works: {
            stamp: "X.......x.......", anvil: "....x.....x.....", anvilLow: "..............x.", steam: "............x...", kick: "X...X...X...X...", hat: "..x...x...x...x.",
            bass: "D1:1 D1:1 D2:1 D1:1 .:1 D1:1 D1:1 .:1 D1:1 D1:1 D2:1 D1:1 F1:2 E1:1 C1:1",
            chug: "D2:1 .:2 D2:1 .:2 D2:1 .:1 D2:1 .:2 D2:1 .:4"
        },
        march: {
            stamp: "X...............", anvil: "....x.....x.....", kick: "X...X..xX...X...", snare: "....X.......X...", roll: "x.xxx.xxx.xxxxxx", hat: "..x...x...x...x.",
            bass: "D1:1 D1:1 D2:1 D1:1 .:1 D1:1 D1:1 .:1 D1:1 D1:1 D2:1 D1:1 F1:2 E1:1 C1:1 | D1:1 D1:1 D2:1 D1:1 .:1 D1:1 D1:1 .:1 Ab1:2 G1:2 F1:2 C1:2",
            chug: "D2:1 D2:1 .:1 D2:1 .:1 D2:1 D2:1 .:1 D2:1 D2:1 .:1 D2:1 .:4 | D2:1 D2:1 .:1 D2:1 .:1 D2:1 D2:1 .:1 .:8",
            guitar: ".:12 F2:2 E2:1 C2:1 | .:8 Ab2:2 G2:2 F2:2 C2:2"
        },
        column: {
            stamp: "X.......x.......", anvil: "....x.....x...x.", kick: "X...X..xX...X.x.", snare: "....X..o....X..o", roll: "x.xxx.xxx.xxxxxx", hat: "x.x.x.x.x.x.x.x.",
            bass: "D1:2 D1:2 D1:2 D1:2 D1:2 D1:2 D1:2 D1:2 | Bb1:2 Bb1:2 Bb1:2 Bb1:2 Bb1:2 Bb1:2 A1:2 A1:2 | G1:2 G1:2 G1:2 G1:2 G1:2 G1:2 G1:2 G1:2 | A1:2 A1:2 A1:2 A1:2 C#2:2 C#2:2 E1:2 E1:2",
            guitar: "D2:6! D2:2 D2:6 C2:2 | Bb2:6 Bb2:2 Bb2:4 A2:4 | G2:6 G2:2 G2:8 | A2:8 C#3:4 E2:4",
            horns: `${THEME} | Bb3:3 G4:5 F4:2 Eb4:2 D4:4 | C#4:4 E4:4 A4:8`,
            choir: "D3+F3+A3:16 | D3+F3+Bb3:16 | D3+G3+Bb3:16 | C#3+E3+A3:16"
        },
        silence: {
            stamp: "X...............", anvilLow: "........x.......", steam: "............x...", roll: "o.ooo.ooo.oooooo",
            horns: "D3:16 | F3:8 E3:8 | G3:16 | A3:8 C#3:8",
            bass: "D1:16 | D1:16 | G1:16 | A1:16"
        }
    },
    order: ["works", "march", "march", "column", "works", "march", "column", "silence", "march", "column", "column"]
};

const hourFour = {
    id: "hour-four", title: "Hour Four", mood: "climax", bpm: 128, level: 0.77,
    parts: {
        kick: { play: "kickHard", level: 0.8 },
        snare: { play: "snare", level: 0.7, echo: 0.12 },
        hat: { play: "hat", level: 0.41, pan: 0.25 },
        ride: { play: "ride", level: 0.34, pan: 0.3 },
        crash: { play: "crash", level: 0.32, echo: 0.1 },
        tomLow: { play: "tomLow", level: 0.55, pan: -0.25, echo: 0.1 },
        tomHigh: { play: "tomHigh", level: 0.5, pan: 0.25, echo: 0.1 },
        anvil: { play: "anvil", level: 0.3, pan: -0.35, echo: 0.2 },
        bass: { play: "bass", level: 0.42 },
        chug: { play: "guitarMuted", level: 0.52 },
        guitar: { play: "guitar", level: 0.42, echo: 0.08 },
        lead: { play: "leadGuitar", level: 0.24, pan: 0.1, echo: 0.3 },
        horns: { play: "brass", level: 0.4, echo: 0.25 },
        strings: { play: "strings", level: 0.24, echo: 0.25 },
        choir: { play: "choir", level: 0.28, echo: 0.35 }
    },
    phrases: {
        clock: {
            anvil: "x...x...x...x...", tomLow: "X..x..x.x..x..x.", tomHigh: "..x..x...xx..x.x", kick: "X.......X.......",
            strings: "E3+G3+B3:16 | E3+G3+C4:16 | E3+A3+C4:16 | D#3+F#3+B3:16",
            bass: "E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 | C1:2 C1:2 C1:2 C1:2 C1:2 C1:2 C1:2 C1:2 | A1:2 A1:2 A1:2 A1:2 A1:2 A1:2 A1:2 A1:2 | B1:2 B1:2 B1:2 B1:2 B1:2 B1:2 B1:2 B1:2"
        },
        guns: {
            kick: "X.xxX.x.X.xxX.x.", snare: "....X.......X..o", hat: "x.x.x.x.x.x.x.x.",
            bass: "E1:1 E1:1 E1:1 E1:1 E1:2 G1:2 E1:1 E1:1 E1:1 E1:1 A1:2 G1:2 | E1:1 E1:1 E1:1 E1:1 E1:2 G1:2 Bb1:2 A1:2 G1:2 D1:2",
            chug: "E2:1 E2:1 E2:1 E2:1 .:4 E2:1 E2:1 E2:1 E2:1 .:4 | E2:1 E2:1 E2:1 E2:1 .:12",
            guitar: ".:4 E2:2! G2:2 .:4 A2:2 G2:2 | .:4 E2:2! G2:2 Bb2:2 A2:2 G2:2 D2:2"
        },
        charge: {
            kick: "X.xxX.x.X.xxX.x.", snare: "....X.......X..o", ride: "x.x.x.x.x.x.x.x.", anvil: "x.......x.......",
            bass: "E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 E1:2 | C2:2 C2:2 C2:2 C2:2 C2:2 C2:2 B1:2 B1:2 | A1:2 A1:2 A1:2 A1:2 A1:2 A1:2 A1:2 A1:2 | B1:2 B1:2 B1:2 B1:2 D#2:2 D#2:2 F#1:2 F#1:2",
            guitar: "E2:6! E2:2 E2:8 | C3:6 C3:2 C3:4 B2:4 | A2:6 A2:2 A2:8 | B2:8 D#3:4 F#2:4",
            horns: "E4:3! B4:5 C5:2 B4:2 G4:4 | A4:3 F#4:3 G4:2 E4:8 | C5:3 A4:5 B4:2 C5:2 E5:4 | D#5:4 B4:4 F#4:8",
            choir: "E3+G3+B3:16 | E3+G3+C4:16 | E3+A3+C4:16 | D#3+F#3+B3:16"
        },
        siege: {
            kick: "X.......X.......", snare: "........X.......", tomLow: "X..x..x.x..x..x.", tomHigh: "..x..x...xx..x.x", crash: "x...............",
            guitar: "E2:16! | F2:16 | G2:16 | F#2:8 B2:8",
            bass: "E1:16 | F1:16 | G1:16 | F#1:8 B1:8",
            lead: "B4:8 C5:2 B4:2 A4:4 | A4:8 C5:8 | B4:3 D5:5 E5:2 D5:2 B4:4 | C#5:8 D#5:8",
            strings: "E3+G3+B3:16 | F3+A3+C4:16 | G3+B3+D4:16 | F#3+A#3+C#4:8 F#3+B3+D#4:8"
        }
    },
    order: ["clock", "guns", "guns", "charge", "guns", "siege", "charge", "clock", "guns", "charge", "siege", "charge"]
};

const blueMorning = {
    id: "blue-morning", title: "Blue Morning", mood: "climax", bpm: 132, level: 0.93, air: 2,
    parts: {
        kick: { play: "kickHard", level: 0.82 },
        snare: { play: "snareTight", level: 0.66, echo: 0.12 },
        hat: { play: "hat", level: 0.41, pan: 0.2 },
        open: { play: "hatOpen", level: 0.31, pan: 0.2 },
        crash: { play: "crash", level: 0.3, echo: 0.1 },
        stamp: { play: "stamp", level: 0.5, echo: 0.2 },
        relay: { play: "relay", level: 0.26, pan: -0.5, echo: 0.1 },
        pulse: { play: "pulse", level: 0.28, pan: 0.35, echo: 0.25 },
        bass: { play: "machineBass", level: 0.5 },
        guitar: { play: "guitar", level: 0.4, echo: 0.08 },
        chug: { play: "guitarMuted", level: 0.48 },
        horns: { play: "brass", level: 0.38, echo: 0.25 },
        choir: { play: "choir", level: 0.32, echo: 0.4 },
        voice: { play: "theremin", level: 0.17, echo: 0.5 },
        glass: { play: "glass", level: 0.16, pan: -0.15, echo: 0.5 }
    },
    phrases: {
        towers: {
            kick: "X...X...X...X...", hat: "..x...x...x...x.", relay: "xxxxxxxxxxxxxxxx", stamp: "X...............",
            pulse: "C4:1 G4:1 C5:1 G4:1 Eb4:1 G4:1 Bb4:1 G4:1 C4:1 G4:1 C5:1 G4:1 D4:1 G4:1 B4:1 G4:1",
            bass: "C2:1 .:1 C2:1 C1:1 .:1 C2:1 .:1 C1:1 C2:1 .:1 C2:1 C1:1 .:1 Eb2:1 D2:1 B1:1"
        },
        overload: {
            kick: "X...X...X...X.x.", snare: "....X.......X..o", hat: "xxxxxxxxxxxxxxxx", open: "..x...x...x...x.", relay: "xxxxxxxxxxxxxxxx",
            pulse: "C4:1 G4:1 C5:1 G4:1 Eb4:1 G4:1 Bb4:1 G4:1 C4:1 G4:1 C5:1 G4:1 D4:1 G4:1 B4:1 G4:1",
            bass: "C2:1 .:1 C2:1 C1:1 .:1 C2:1 .:1 C1:1 C2:1 .:1 C2:1 C1:1 .:1 Eb2:1 D2:1 B1:1 | Ab1:1 .:1 Ab1:1 Ab1:1 .:1 Ab1:1 .:1 Ab1:1 G1:1 .:1 G1:1 G1:1 .:1 G1:1 Bb1:1 B1:1",
            chug: "C2:1 .:1 C2:1 C2:1 .:1 C2:1 .:1 C2:1 C2:1 .:1 C2:1 C2:1 .:4 | Ab2:1 .:1 Ab2:1 Ab2:1 .:1 Ab2:1 .:1 Ab2:1 G2:1 .:1 G2:1 G2:1 .:4",
            guitar: ".:12 Eb2:2 D2:2 | .:12 Bb2:2 B2:2",
            horns: "C4+G4:2! .:4 C4+G4:1 .:9 | Ab3+Eb4:2! .:6 G3+D4:2 .:6"
        },
        dome: {
            kick: "X...X...X...X.x.", snare: "....X.......X..o", hat: "x.x.x.x.x.x.x.x.", stamp: "X.......X.......",
            bass: "C1:2 C1:2 C1:2 C1:2 C1:2 C1:2 C1:2 C1:2 | Ab1:2 Ab1:2 Ab1:2 Ab1:2 Ab1:2 Ab1:2 Ab1:2 Ab1:2 | F1:2 F1:2 F1:2 F1:2 F1:2 F1:2 F1:2 F1:2 | G1:2 G1:2 G1:2 G1:2 B1:2 B1:2 D1:2 D1:2",
            guitar: "C2:6! C2:2 C2:8 | Ab2:6 Ab2:2 Ab2:8 | F2:6 F2:2 F2:8 | G2:8 B2:4 D2:4",
            choir: "C3+Eb3+G3:16 | C3+Eb3+Ab3:16 | C3+F3+Ab3:16 | B2+D3+G3:16",
            horns: "C4:3! G4:5 Ab4:2 G4:2 Eb4:4 | F4:3 D4:3 Eb4:2 C4:8 | Ab4:3 F4:5 G4:2 Ab4:2 C5:4 | B4:4 G4:4 D4:8",
            pulse: "C4:1 G4:1 C5:1 G4:1 Eb4:1 G4:1 C5:1 G4:1 C4:1 G4:1 C5:1 G4:1 Eb4:1 G4:1 C5:1 G4:1 | C4:1 Ab4:1 C5:1 Ab4:1 Eb4:1 Ab4:1 C5:1 Ab4:1 C4:1 Ab4:1 C5:1 Ab4:1 Eb4:1 Ab4:1 C5:1 Ab4:1 | C4:1 Ab4:1 C5:1 Ab4:1 F4:1 Ab4:1 C5:1 Ab4:1 C4:1 Ab4:1 C5:1 Ab4:1 F4:1 Ab4:1 C5:1 Ab4:1 | D4:1 G4:1 B4:1 G4:1 D4:1 G4:1 B4:1 G4:1 D4:1 G4:1 B4:1 G4:1 D4:1 G4:1 B4:1 G4:1"
        },
        sky: {
            stamp: "X...............", relay: "x...x...x...x...",
            choir: "C3+Eb3+G3:16 | Ab2+C3+Eb3:16 | F2+C3+Ab3:16 | G2+B2+F3:16",
            voice: "C5:3 G5:5 Ab5:2 G5:2 Eb5:4 | F5:3 D5:3 Eb5:2 C5:8 | Ab4:4 C5:4 F5:8 | D5:8 B4:8",
            glass: "G6:2 .:6 Eb6:2 .:6 | .:4 C6:2 .:10 | .:8 Ab5:2 .:6 | G5:2 .:2 B5:2 .:2 D6:2 .:6",
            bass: "C1:16 | Ab1:16 | F1:16 | G1:16"
        }
    },
    order: ["towers", "overload", "overload", "dome", "sky", "towers", "overload", "dome", "dome", "sky", "overload", "dome"]
};

/** Two short endings, played once. Longer than a phrase of music, so the last bar only rings. */
const victory = {
    id: "victory", title: "The Front Page", mood: "victory", bpm: 112, level: 0.62, once: true,
    parts: {
        roll: { play: "snareTight", level: 0.45, echo: 0.2 }, kick: { play: "kickHard", level: 0.7 }, crash: { play: "crash", level: 0.4, echo: 0.2 }, stamp: { play: "stamp", level: 0.5, echo: 0.3 },
        horns: { play: "brass", level: 0.5, echo: 0.35 }, low: { play: "brass", level: 0.36, echo: 0.3 }, choir: { play: "choir", level: 0.3, echo: 0.4 }, bass: { play: "bass", level: 0.42 }
    },
    phrases: {
        end: {
            roll: "x.xxx.xxx.xxxxxx | x.xxx.xxxxxxxxxx | ................ | ................", kick: "X...X...X...X... | X...X...X.x.X.x. | X............... | ................", crash: "X............... | ................ | X............... | ................", stamp: "................ | ................ | X............... | ................",
            horns: "D4:3! A4:5 B4:2 A4:2 F#4:4 | G4:3 A4:3 B4:2 C#5:8 | D5+A4+F#4:16! | .:16",
            low: "D3+A3:8 B2+F#3:8 | G2+D3:8 A2+E3:8 | D2+D3+A3:16! | .:16",
            choir: ".:16 | .:16 | D3+F#3+A3:16 | .:16",
            bass: "D2:8 B1:8 | G1:8 A1:8 | D1:16 | .:16"
        }
    },
    order: ["end"]
};

const defeat = {
    id: "defeat", title: "Lights Out", mood: "defeat", bpm: 76, level: 1.03, air: 3, once: true,
    parts: {
        stamp: { play: "stamp", level: 0.6, echo: 0.4 }, horns: { play: "brass", level: 0.4, echo: 0.5 }, pad: { play: "brassPad", level: 0.34, echo: 0.4 }, voice: { play: "theremin", level: 0.16, echo: 0.6 },
        bass: { play: "machineBass", level: 0.4 }, relay: { play: "relay", level: 0.3, pan: 0.4, echo: 0.3 }
    },
    phrases: {
        end: {
            stamp: "X............... | X............... | ................ | ................", relay: "................ | x...x...x.....x. | ................ | ................",
            horns: "D4:3 A3:5 Bb3:2 A3:2 F3:4 | E3:3 F3:3 E3:2 D3:8 | .:16 | .:16",
            pad: "D2+A2:16 | Bb1+F2:8 D2+A2:8 | .:16 | .:16",
            voice: ".:16 | .:8 A4:4 G#4:4 | .:16 | .:16",
            bass: "D1:16 | Bb1:8 D1:8 | .:16 | .:16"
        }
    },
    order: ["end"]
};

import { RECORDED_TRACKS } from "./recordedTracks.js";

export const WRITTEN_SONGS = Object.freeze([
    redRing, concreteBelt, nightTrucks, twelveTowers, longLens, dustAndSmoke, brokenFlag, hourFour, blueMorning, victory, defeat
]);

export { RECORDED_TRACKS };

export const SONGS = Object.freeze([...WRITTEN_SONGS, ...RECORDED_TRACKS]);

export const MOODS = Object.freeze(["menu", "calm", "skirmish", "climax", "victory", "defeat"]);

export const songById = (id) => SONGS.find((song) => song.id === id);
export const songsFor = (mood) => SONGS.filter((song) => song.mood === mood);
