/**
 * @jest-environment node
 *
 * AU09 tests: Storyboard I (28 panels), Storyboard II (19 panels + archival tape
 * + 2 endings), and 19 recurring C&C transmissions voiceover parity, 34 foley cues
 * determinism & -1.0 dBFS peak ceiling, AudioEngine bus routing, and monotonic
 * subtitle cue timelines.
 */

import fs from "fs";
import path from "path";
import { AudioEngine } from "../AudioEngine.js";
import { ChronicleAudio } from "../ChronicleAudio.js";
import {
    CHRONICLE_BY_ID,
    CHRONICLE_ENTRIES,
    activeSubtitleAt,
    buildSubtitleTimeline,
    getStoryboardPanelAudio
} from "../chronicleCatalog.js";
import {
    CHRONICLE_FOLEY_LIST,
    CHRONICLE_FOLEY_PEAK_CEILING_DB,
    renderChronicleFoley
} from "../chronicleFoley.js";
import { GameAudio } from "../GameAudio.js";
import { fakeContext, quickMaker } from "../../../tests/helpers/fakeAudio.js";

jest.mock("../synth/startAudioWorker.js", () => ({ startAudioWorker: jest.fn() }));

const REPO_ROOT = path.resolve(__dirname, "../../..");

const SB1_IDS = [
    "1.1", "1.2", "1.3", "1.4", "1.5",
    "2.1", "2.2", "2.3", "2.4",
    "3.1", "3.2", "3.3", "3.4",
    "4.1", "4.2", "4.3", "4.4", "4.5", "4.5b", "4.5c", "4.6", "4.7", "4.8",
    "5.1", "5.2", "5.3", "5.4", "5.5"
];

const SB2_IDS = [
    "1.1", "1.2", "1.3", "1.4",
    "2.1", "2.2", "2.3", "2.4", "2.5", "2.6",
    "3.1", "3.2", "3.3", "3.4", "3.5",
    "4.1", "4.2", "4.3", "4.4"
];

function peakDbOf(samples) {
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
        const a = Math.abs(samples[i]);
        if (a > peak) peak = a;
    }
    return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

describe("AU09 chronicle catalog and voice manifest parity", () => {
    test("covers all 28 Storyboard I panels, 19 Storyboard II panels, 1956-B tape, both endings, and 19 transmissions", () => {
        for (const id of SB1_IDS) {
            expect(getStoryboardPanelAudio("storyboard-1", id)).not.toBeNull();
        }
        for (const id of SB2_IDS) {
            expect(getStoryboardPanelAudio("storyboard-2", id)).not.toBeNull();
        }
        expect(getStoryboardPanelAudio("storyboard-2", "3.5-tape")?.voiceId).toBe("sb2-3-5-tape-1956");
        expect(getStoryboardPanelAudio("storyboard-2", "4.4", { branch: "2050-A" })?.id).toBe("sb2-ending-2050a");
        expect(getStoryboardPanelAudio("storyboard-2", "4.4", { branch: "2050-B" })?.id).toBe("sb2-ending-2050b");

        const txEntries = CHRONICLE_ENTRIES.filter((e) => e.group === "transmissions");
        expect(txEntries.length).toBeGreaterThanOrEqual(19);

        const localeDoc = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "public/locales/en/voices-chronicle.json"), "utf8"));
        const manifestDoc = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "public/assets/audio/voices/manifest.json"), "utf8"));
        const localeIds = new Set(localeDoc.lines.map((l) => l.id));
        const manifestById = new Map(manifestDoc.lines.map((l) => [l.id, l]));

        for (const entry of CHRONICLE_ENTRIES) {
            expect(entry.voiceBus).toBe("voice");
            expect(entry.foleyBus).toBe("ui");
            if (entry.voiceId) {
                expect(localeIds.has(entry.voiceId)).toBe(true);
                const m = manifestById.get(entry.voiceId);
                expect(m).toBeDefined();
                expect(m.peakDb).toBeLessThanOrEqual(CHRONICLE_FOLEY_PEAK_CEILING_DB);
                expect(fs.existsSync(path.join(REPO_ROOT, "public/assets/audio/voices", `${entry.voiceId}.ogg`))).toBe(true);
                expect(fs.existsSync(path.join(REPO_ROOT, "public/assets/audio/voices", `${entry.voiceId}.m4a`))).toBe(true);
            }
            for (const foleyId of entry.foleyIds) {
                expect(CHRONICLE_FOLEY_LIST.some((c) => c.id === foleyId)).toBe(true);
            }
        }
    });
});

describe("AU09 procedural Web Audio foley synthesis", () => {
    test("all 34 foley cues are deterministic, audible, finite, routed to ui bus, and <= -1.0 dBFS", () => {
        expect(CHRONICLE_FOLEY_LIST.length).toBe(34);
        for (const cue of CHRONICLE_FOLEY_LIST) {
            const a = renderChronicleFoley(cue.id, 42);
            const b = renderChronicleFoley(cue.id, 42);
            expect(a.bus).toBe("ui");
            expect(a.samples.length).toBe(b.samples.length);
            expect(a.samples[Math.floor(a.samples.length / 3)]).toBe(b.samples[Math.floor(b.samples.length / 3)]);

            let peak = 0;
            for (let i = 0; i < a.samples.length; i++) {
                expect(Number.isFinite(a.samples[i])).toBe(true);
                peak = Math.max(peak, Math.abs(a.samples[i]));
            }
            expect(peak).toBeGreaterThan(0.05);
            expect(peakDbOf(a.samples)).toBeLessThanOrEqual(CHRONICLE_FOLEY_PEAK_CEILING_DB);
        }
    });
});

describe("AU09 subtitle cue timelines and mixer bus routing", () => {
    test("builds monotonic non-overlapping subtitle timestamps covering every turn and silent panel", () => {
        for (const entry of CHRONICLE_ENTRIES) {
            const timeline = buildSubtitleTimeline(entry, entry.defaultDurationSec);
            expect(timeline.length).toBeGreaterThanOrEqual(1);
            let prevEnd = 0;
            for (const cue of timeline) {
                expect(cue.startSec).toBeGreaterThanOrEqual(prevEnd);
                expect(cue.endSec).toBeGreaterThan(cue.startSec);
                expect(cue.endSec).toBeLessThanOrEqual(entry.defaultDurationSec + 0.001);
                expect(cue.speaker.trim().length).toBeGreaterThan(0);
                expect(cue.text.trim().length).toBeGreaterThan(0);
                prevEnd = cue.endSec;
            }
            expect(timeline[timeline.length - 1].endSec).toBeCloseTo(entry.defaultDurationSec, 2);

            const mid = activeSubtitleAt(timeline, (timeline[0].startSec + timeline[0].endSec) / 2);
            expect(mid.index).toBe(0);
            const last = timeline[timeline.length - 1];
            expect(activeSubtitleAt(timeline, last.endSec + 1).index).toBe(last.index);
        }
    });

    test("routes voiceovers to voice bus and foley to ui bus, with ducking and volume isolation", async () => {
        const context = fakeContext();
        const howler = { ctx: context, masterGain: context.createGain(), mute: jest.fn(), volume: jest.fn() };
        const engine = new AudioEngine({ howler, storage: null });
        const subtitles = [];
        const chronicle = new ChronicleAudio({
            context,
            destination: howler.masterGain,
            engine,
            fetchImpl: null,
            onSubtitle: (cue) => subtitles.push(cue)
        });

        expect(engine.getBusOf("voice-chronicle")).toBe("voice");
        expect(engine.getBusOf("ui-chronicle-foley")).toBe("ui");

        engine.setVolume("voice", 0.5);
        engine.setVolume("ui", 0.2);
        const voiceLevel = chronicle.voiceGain.gain.value;
        const foleyLevel = chronicle.foleyGain.gain.value;
        expect(voiceLevel).toBeGreaterThan(foleyLevel);

        try {
            chronicle.voiceBuffers.set("sb1-1-1", { duration: 3.1 });
            expect(await chronicle.playEntry("sb1-1-1", { includeFoley: true })).toBe(true);
            expect(engine.ducking.voiceActive).toBe(true);
            expect(chronicle.getState().foleyCount).toBe(1);
            expect(subtitles.filter(Boolean)[0].speaker).toBe("Child");

            // Changing ui bus volume must not move voiceGain
            const voiceBefore = chronicle.voiceGain.gain.value;
            engine.setVolume("ui", 0.9);
            expect(chronicle.voiceGain.gain.value).toBe(voiceBefore);

            chronicle.stop();
            expect(engine.ducking.voiceActive).toBe(false);
            expect(chronicle.getState().foleyCount).toBe(0);
        } finally {
            chronicle.destroy();
        }
    });

    test("GameAudio creates ChronicleAudio cleanly and coordinates ducking with AnnouncerVoice", async () => {
        const context = fakeContext();
        const howler = { ctx: context, masterGain: context.createGain(), mute: jest.fn(), volume: jest.fn() };
        const audio = new GameAudio({ howler, maker: quickMaker(), storage: null, now: () => 0, seed: 1 });
        await audio.start({ addEventListener: jest.fn(), removeEventListener: jest.fn() });
        expect(audio.chronicle).toBeInstanceOf(ChronicleAudio);
        expect(audio.engine.getBusOf("voice-chronicle")).toBe("voice");
        expect(audio.engine.getBusOf("ui-chronicle-foley")).toBe("ui");
        expect(CHRONICLE_BY_ID["sb1-5-3"].voiceId).toBeNull();
        expect(CHRONICLE_BY_ID["sb1-5-3"].foleyIds).toEqual(["foley-stratospheric-wind-chime"]);
        audio.destroy();
    });
});
