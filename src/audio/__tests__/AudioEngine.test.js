/**
 * Tests for AU01: Howler audio engine, DS18 buses, ducking, persistence, and voice cap.
 */

import { AudioEngine } from "../AudioEngine.js";
import {
    AUDIO_BUSES,
    AUDIO_STORAGE_KEY,
    DEFAULT_BUS_VOLUMES,
    MAX_WORLD_SFX_VOICES,
    computeEffectiveBusGain,
    dbToGain,
    loadAudioSettings
} from "../audioSettings.js";

function createMockStorage() {
    const data = new Map();
    return {
        getItem: (k) => (data.has(k) ? data.get(k) : null),
        setItem: (k, v) => data.set(k, String(v)),
        data
    };
}

function createMockHowler() {
    return {
        ctx: { state: "suspended", resume: jest.fn(() => Promise.resolve()) },
        mute: jest.fn(),
        volume: jest.fn()
    };
}

function createMockHowl(initialOpts = {}) {
    let nextId = 1;
    return {
        opts: initialOpts,
        volume: jest.fn(),
        play: jest.fn(() => nextId++),
        stop: jest.fn(),
        stereo: jest.fn(),
        unload: jest.fn()
    };
}

describe("audioSettings (AU01, DS18)", () => {
    test("defines all 5 buses with DS18 default levels", () => {
        expect(AUDIO_BUSES).toEqual(["master", "music", "effects", "voice", "ui"]);
        expect(DEFAULT_BUS_VOLUMES.master).toBe(0.8);
        expect(DEFAULT_BUS_VOLUMES.voice).toBe(1.0);
        expect(DEFAULT_BUS_VOLUMES.effects).toBeCloseTo(dbToGain(-3), 2);
        expect(DEFAULT_BUS_VOLUMES.ui).toBeCloseTo(dbToGain(-6), 2);
        expect(DEFAULT_BUS_VOLUMES.music).toBeCloseTo(dbToGain(-12), 2);
    });

    test("applies DS18 ducking to music and effects while never ducking UI", () => {
        const volumes = { master: 1, music: 1, effects: 1, voice: 1, ui: 1 };
        expect(computeEffectiveBusGain("music", volumes, false, { voiceActive: true })).toBeCloseTo(dbToGain(-6), 3);
        expect(computeEffectiveBusGain("effects", volumes, false, { voiceActive: true })).toBeCloseTo(dbToGain(-3), 3);
        expect(computeEffectiveBusGain("effects", volumes, false, { alertActive: true })).toBeCloseTo(dbToGain(-4), 3);
        expect(computeEffectiveBusGain("ui", volumes, false, { voiceActive: true, alertActive: true })).toBe(1);
        expect(computeEffectiveBusGain("music", volumes, true, {})).toBe(0);
    });

    test("recovers cleanly from corrupt storage JSON", () => {
        const storage = createMockStorage();
        storage.setItem(AUDIO_STORAGE_KEY, "{broken-json");
        const loaded = loadAudioSettings(storage);
        expect(loaded.volumes).toEqual(DEFAULT_BUS_VOLUMES);
        expect(loaded.muted).toBe(false);
    });
});

describe("AudioEngine (AU01)", () => {
    test("syncs bus volumes, mute toggle, ducking, and persists settings", () => {
        const storage = createMockStorage();
        const howler = createMockHowler();
        const engine = new AudioEngine({
            howler,
            createHowl: createMockHowl,
            storage
        });

        const musicSound = engine.register("bgm", { bus: "music", src: ["bgm.ogg"], loop: true });
        const uiSound = engine.register("click", { bus: "ui", src: ["click.ogg"] });

        engine.setVolume("music", 0.5);
        expect(engine.getVolume("music")).toBe(0.5);
        expect(musicSound.howl.volume).toHaveBeenLastCalledWith(0.8 * 0.5);

        engine.setDucking({ voiceActive: true });
        expect(musicSound.howl.volume).toHaveBeenLastCalledWith(0.8 * 0.5 * dbToGain(-6));
        expect(uiSound.howl.volume).toHaveBeenLastCalledWith(0.8 * DEFAULT_BUS_VOLUMES.ui);

        engine.setMuted(true);
        expect(howler.mute).toHaveBeenLastCalledWith(true);
        expect(musicSound.howl.volume).toHaveBeenLastCalledWith(0);

        // Reloading from storage restores saved volume and mute state.
        const reloaded = new AudioEngine({ howler: createMockHowler(), createHowl: createMockHowl, storage });
        expect(reloaded.getVolume("music")).toBe(0.5);
        expect(reloaded.isMuted()).toBe(true);

        engine.destroy();
        expect(musicSound.howl.unload).toHaveBeenCalledTimes(1);
    });

    test("caps simultaneous world SFX voices at MAX_WORLD_SFX_VOICES (24)", () => {
        const engine = new AudioEngine({
            howler: createMockHowler(),
            createHowl: createMockHowl,
            storage: createMockStorage()
        });
        const sfx = engine.register("cannon", { bus: "effects", src: ["cannon.ogg"] });

        for (let i = 0; i < MAX_WORLD_SFX_VOICES + 2; i++) {
            engine.play("cannon", { pan: i % 2 === 0 ? -0.5 : 0.5 });
        }
        expect(sfx.howl.stop).toHaveBeenCalledTimes(2);
        expect(sfx.howl.stop).toHaveBeenNthCalledWith(1, 1);
        expect(sfx.howl.stop).toHaveBeenNthCalledWith(2, 2);
        expect(engine.activeEffectInstances).toHaveLength(MAX_WORLD_SFX_VOICES);
        engine.destroy();
    });

    test("unlocks suspended audio context and rejects invalid buses", () => {
        const howler = createMockHowler();
        const engine = new AudioEngine({ howler, createHowl: createMockHowl, storage: createMockStorage() });
        expect(engine.unlock()).toBe(true);
        expect(howler.ctx.resume).toHaveBeenCalledTimes(1);
        expect(() => engine.setVolume("bogus", 0.5)).toThrow(/Unknown audio bus/i);
        expect(() => engine.register("bad", { bus: "master" })).toThrow(/must use bus/i);
        engine.destroy();
    });
});
