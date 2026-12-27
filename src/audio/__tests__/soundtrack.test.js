import { createSeededRng } from "../../core/seededRandom.js";
import { PHRASE_STEPS, composePhrase, voicesOf } from "../music/composer.js";
import { renderVoice } from "../music/instruments.js";
import { MusicPlayer, partLevel } from "../music/MusicPlayer.js";
import { filter } from "../synth/dsp.js";
import { MOODS, SONGS, songsFor } from "../music/songs.js";
import { fakeContext, quickMaker, settle } from "../../../tests/helpers/fakeAudio.js";

describe("the written songs", () => {
    test.each(SONGS.map((song) => [song.id, song]))("%s can be played from start to end", (_, song) => {
        const voices = new Set(voicesOf(song).map(({ key }) => key));
        const used = new Set();
        song.order.forEach((_phrase, index) => {
            const events = composePhrase(song, index, createSeededRng(3));
            expect(events.length).toBeGreaterThan(0);
            for (const { key, part, step, velocity } of events) {
                expect(voices).toContain(key);
                expect(step).toBeGreaterThanOrEqual(0);
                expect(step).toBeLessThan(PHRASE_STEPS + 1);
                expect(velocity).toBeGreaterThan(0);
                used.add(part);
            }
        });
        expect([...used].sort()).toEqual(Object.keys(song.parts).sort());
    });

    test("there is music for every mood, and more than one song for a long match", () => {
        for (const mood of MOODS) expect(songsFor(mood).length).toBeGreaterThan(0);
        expect(songsFor("calm").length).toBeGreaterThanOrEqual(4);
        expect(songsFor("skirmish").length).toBeGreaterThanOrEqual(2);
        expect(new Set(SONGS.map(({ id }) => id)).size).toBe(SONGS.length);
    });

    test("the same seed plays the same way", () => {
        const [song] = SONGS;
        expect(composePhrase(song, 2, createSeededRng(5))).toEqual(composePhrase(song, 2, createSeededRng(5)));
    });

    test("a part with heat joins in as the fighting gets hotter", () => {
        expect(partLevel({ level: 0.5 }, 0)).toBe(0.5);
        expect(partLevel({ level: 0.5, heat: 0.6 }, 0.3)).toBe(0);
        expect(partLevel({ level: 0.5, heat: 0.6 }, 0.6)).toBe(0.5);
    });
});

test("the weight of the slapped bass lies in its low tones, not in the snap", () => {
    for (const [name, most] of [["bass", 0.08], ["bassPop", 0.25]]) {
        const [sound] = renderVoice(name, 28, 0.4);
        const energy = (samples) => samples.reduce((sum, v) => sum + v * v, 0);
        const snap = filter(filter(sound.slice(), "high", 700), "high", 700);
        expect(energy(snap) / energy(sound)).toBeLessThan(most);
    }
});

describe("MusicPlayer", () => {
    let context, player;
    beforeEach(() => {
        jest.useFakeTimers();
        context = fakeContext();
        player = new MusicPlayer({ context, destination: context.destination, ...quickMaker(), seed: 4 });
    });
    afterEach(() => {
        player.destroy();
        jest.useRealTimers();
    });
    const goOn = async (seconds) => {
        for (let t = 0; t < seconds; t += 0.2) {
            context.currentTime += 0.2;
            player.look();
            await settle();
        }
    };

    test("goes up at the next bar and down only at the end of a phrase", async () => {
        player.setMood("calm");
        await settle();
        await goOn(3);
        const calm = player.deck;
        expect(calm.song.mood).toBe("calm");

        player.setMood("skirmish");
        await goOn(3);
        const fight = player.deck;
        expect(fight.song.mood).toBe("skirmish");
        const bar = calm.phraseSeconds / 4;
        expect((fight.startedAt - calm.startedAt) / bar % 1).toBeCloseTo(0, 5);

        const phraseEnd = fight.nextAt;
        player.setMood("calm");
        await goOn(1);
        expect(player.deck).toBe(fight);
        await goOn(fight.phraseSeconds);
        expect(player.deck.song.mood).toBe("calm");
        expect(player.deck.startedAt).toBeCloseTo(phraseEnd, 5);
    });

    test("goes on with another song of the mood, and forgets those it no longer needs", async () => {
        player.setMood("calm");
        await settle();
        await goOn(1);
        const played = [player.playing.id];
        for (let i = 0; i < 700 && played.length < 4; i++) {
            await goOn(1);
            if (player.playing.id !== played.at(-1)) played.push(player.playing.id);
        }
        expect(played).toHaveLength(4);
        await goOn(6);
        expect(player.ready.size).toBeLessThanOrEqual(2);
    });

    test("after the music of a victory the menu follows", async () => {
        player.setMood("victory", { after: "menu" });
        await settle();
        await goOn(2);
        expect(player.playing.mood).toBe("victory");
        await goOn(20);
        expect(player.playing.mood).toBe("menu");
    });
});
