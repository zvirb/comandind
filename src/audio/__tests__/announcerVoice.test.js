/**
 * @jest-environment node
 *
 * AU05 tests: announcer alert catalog parity, DS18 section 5 4-tier priority
 * preemption, P2 queue cap (max 2), P3 drop-if-busy, per-type cooldowns,
 * ducking coordination, and zero-wait playAlertAudio fallback.
 */

import fs from "fs";
import path from "path";
import { AudioEngine } from "../AudioEngine.js";
import { AnnouncerVoice } from "../AnnouncerVoice.js";
import {
    ANNOUNCER_LINES,
    ANNOUNCER_LINE_LIST,
    ANNOUNCER_MAX_P2_QUEUE,
    ANNOUNCER_TIER_RULES,
    resolveAnnouncerId
} from "../announcerCatalog.js";
import { GameAudio } from "../GameAudio.js";
import { SOUND_EFFECTS } from "../synth/effects.js";
import { ALERT_RULES, playAlertAudio } from "../../ui/alertModel.js";
import { fakeContext, quickMaker } from "../../../tests/helpers/fakeAudio.js";

jest.mock("../synth/startAudioWorker.js", () => ({ startAudioWorker: jest.fn() }));

const REPO_ROOT = path.resolve(__dirname, "../../..");

function makeReadyAnnouncer({ nowFn = () => 0 } = {}) {
    const context = fakeContext();
    context.decodeAudioData = jest.fn(async () => ({ duration: 2.2 }));
    const howler = { ctx: context, masterGain: context.createGain(), mute: jest.fn(), volume: jest.fn() };
    const engine = new AudioEngine({ howler, storage: null });
    const announcer = new AnnouncerVoice({
        context,
        destination: howler.masterGain,
        engine,
        fetchImpl: null,
        now: nowFn,
        baseUrl: "/"
    });
    for (const line of ANNOUNCER_LINE_LIST) {
        announcer.buffers.set(line.id, { duration: 2.2 });
    }
    return { context, engine, announcer };
}

describe("AU05 announcer catalog and manifest parity", () => {
    test("covers every ALERT_RULES voiceId and every line exists in locale + manifest", () => {
        const localeDoc = JSON.parse(
            fs.readFileSync(path.join(REPO_ROOT, "public/locales/en/voices-announcer.json"), "utf8")
        );
        const manifestDoc = JSON.parse(
            fs.readFileSync(path.join(REPO_ROOT, "public/assets/audio/voices/manifest.json"), "utf8")
        );
        const localeIds = new Set(localeDoc.lines.map((l) => l.id));
        const manifestIds = new Set(manifestDoc.lines.map((l) => l.id));

        for (const [kind, rule] of Object.entries(ALERT_RULES)) {
            if (!rule.voiceId) continue;
            expect({ kind, voiceId: rule.voiceId, inCatalog: Boolean(ANNOUNCER_LINES[rule.voiceId]) })
                .toEqual({ kind, voiceId: rule.voiceId, inCatalog: true });
        }

        for (const line of ANNOUNCER_LINE_LIST) {
            expect(localeIds.has(line.id)).toBe(true);
            expect(manifestIds.has(line.id)).toBe(true);
            expect(SOUND_EFFECTS[line.fallbackSoundId]).toBeDefined();
            expect(line.cooldownMs).toBe(ANNOUNCER_TIER_RULES[line.priority].cooldownMs);
        }

        expect(resolveAnnouncerId("low-power")).toBe("announcer-low-power");
        expect(resolveAnnouncerId("announcer-base-attack")).toBe("announcer-base-attack");
        expect(resolveAnnouncerId("does-not-exist")).toBeNull();
    });

    test("joins manifest leading-slash paths cleanly with BASE_URL", async () => {
        const context = fakeContext();
        context.decodeAudioData = jest.fn(async () => ({ duration: 2.2 }));
        const fetchedUrls = [];
        const fetchImpl = jest.fn(async (url) => {
            fetchedUrls.push(url);
            if (url.endsWith("manifest.json")) {
                return {
                    ok: true,
                    json: async () => ({
                        lines: [{
                            id: "announcer-base-attack",
                            role: "announcer-hq",
                            ogg: "/assets/audio/voices/announcer-base-attack.ogg",
                            m4a: "/assets/audio/voices/announcer-base-attack.m4a"
                        }]
                    })
                };
            }
            return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
        });

        const announcer = new AnnouncerVoice({
            context,
            destination: context.createGain(),
            fetchImpl,
            baseUrl: "./",
            useOpus: true
        });
        await announcer.ensureManifest();
        await announcer.loadBuffer("announcer-base-attack");
        expect(fetchedUrls).toEqual([
            "./assets/audio/voices/manifest.json",
            "./assets/audio/voices/announcer-base-attack.ogg"
        ]);
        expect(announcer.isReady("announcer-base-attack")).toBe(true);
    });
});

describe("AU05 DS18 4-tier priority scheduler", () => {
    test("P0 interrupts P1, P2, and P3 immediately, engages alert ducking, and enforces 15s cooldown", () => {
        let now = 1000;
        const { context, engine, announcer } = makeReadyAnnouncer({ nowFn: () => now });

        for (const lowerId of ["announcer-low-power", "announcer-unit-ready", "announcer-rally-set"]) {
            announcer.stopAll();
            announcer.resetCooldowns();
            expect(announcer.play(lowerId)).toBe(true);
            const firstSrc = context.sources[context.sources.length - 1];
            expect(firstSrc.stop).not.toHaveBeenCalled();

            expect(announcer.play("announcer-base-attack")).toBe(true);
            expect(firstSrc.stop).toHaveBeenCalled();
            expect(announcer.getState().current.id).toBe("announcer-base-attack");
            expect(engine.ducking).toEqual({ voiceActive: true, alertActive: true });

            // Finish P0 clip -> ducking clears
            const p0Src = context.sources[context.sources.length - 1];
            p0Src.onended();
            expect(engine.ducking).toEqual({ voiceActive: false, alertActive: false });
        }

        // 15 s cooldown for same P0 type
        now = 1000 + 14999;
        expect(announcer.play("announcer-base-attack")).toBe(false);
        now = 1000 + 15000;
        expect(announcer.play("announcer-base-attack")).toBe(true);
    });

    test("P1 interrupts P2/P3, queues ahead of P2 behind P0, ducks world -3dB, and enforces 20s cooldown", () => {
        let now = 0;
        const { context, engine, announcer } = makeReadyAnnouncer({ nowFn: () => now });

        // P1 interrupts P2
        expect(announcer.play("announcer-construction-complete")).toBe(true);
        const p2Src = context.sources[0];
        expect(announcer.play("announcer-low-power")).toBe(true);
        expect(p2Src.stop).toHaveBeenCalled();
        expect(announcer.getState().current.id).toBe("announcer-low-power");
        expect(engine.ducking).toEqual({ voiceActive: true, alertActive: false });
        const effectsNormal = engine.getEffectiveGain("effects");
        const voiceActiveEffects = effectsNormal;
        engine.setDucking({ voiceActive: false, alertActive: false });
        const unduckedEffects = engine.getEffectiveGain("effects");
        expect(voiceActiveEffects).toBeLessThan(unduckedEffects);
        engine.setDucking({ voiceActive: true, alertActive: false });

        // Finish P1, test 20s cooldown
        context.sources[1].onended();
        now = 19999;
        expect(announcer.play("announcer-low-power")).toBe(false);
        now = 20000;
        expect(announcer.play("announcer-low-power")).toBe(true);
        context.sources[2].onended();

        // P1 queues behind P0 ahead of P2
        now = 50000;
        expect(announcer.play("announcer-base-attack")).toBe(true);
        expect(announcer.play("announcer-unit-ready")).toBe(true);
        expect(announcer.play("announcer-enemy-spotted")).toBe(true);
        expect(announcer.getState().queue.map((q) => q.id)).toEqual([
            "announcer-enemy-spotted",
            "announcer-unit-ready"
        ]);
    });

    test("P2 queues up to 2 behind active line, drops overflow, plays sequentially, and enforces 5s cooldown", () => {
        let now = 0;
        const { context, announcer } = makeReadyAnnouncer({ nowFn: () => now });

        expect(announcer.play("announcer-construction-complete")).toBe(true);
        expect(announcer.play("announcer-unit-ready")).toBe(true);
        expect(announcer.play("announcer-upgrade-complete")).toBe(true);
        expect(ANNOUNCER_MAX_P2_QUEUE).toBe(2);
        // 3rd queued P2 must drop
        expect(announcer.play("announcer-unit-ready", { ignoreCooldown: true })).toBe(false);
        expect(announcer.getState().queue.map((q) => q.id)).toEqual([
            "announcer-unit-ready",
            "announcer-upgrade-complete"
        ]);

        // Sequential playback onended
        context.sources[0].onended();
        expect(announcer.getState().current.id).toBe("announcer-unit-ready");
        context.sources[1].onended();
        expect(announcer.getState().current.id).toBe("announcer-upgrade-complete");
        context.sources[2].onended();
        expect(announcer.getState().current).toBeNull();

        // 5 s cooldown for same P2 cue
        now = 4999;
        expect(announcer.play("announcer-construction-complete")).toBe(false);
        now = 5000;
        expect(announcer.play("announcer-construction-complete")).toBe(true);
    });

    test("P3 drops immediately when busy and enforces 4s cooldown when idle", () => {
        let now = 0;
        const { context, announcer } = makeReadyAnnouncer({ nowFn: () => now });

        // Busy -> drops without setting cooldown
        expect(announcer.play("announcer-low-power")).toBe(true);
        expect(announcer.play("announcer-insufficient-funds")).toBe(false);
        expect(announcer.getState().queue).toHaveLength(0);

        // Idle -> speaks immediately since drop did not burn cooldown
        context.sources[0].onended();
        expect(announcer.play("announcer-insufficient-funds")).toBe(true);
        context.sources[1].onended();

        // 4 s cooldown
        now = 3999;
        expect(announcer.play("announcer-insufficient-funds")).toBe(false);
        now = 4000;
        expect(announcer.play("announcer-insufficient-funds")).toBe(true);
    });
});

describe("AU05 GameAudio + playAlertAudio zero-wait fallback", () => {
    test("falls back to synth tone before decode and switches to announcer voice once ready", async () => {
        const context = fakeContext();
        const howler = { ctx: context, masterGain: context.createGain(), mute: jest.fn(), volume: jest.fn() };
        const audio = new GameAudio({ howler, maker: quickMaker(), storage: null, now: () => 0, seed: 1 });
        const stubTarget = { addEventListener: jest.fn(), removeEventListener: jest.fn() };
        await audio.start(stubTarget);

        const alertResult = {
            playSound: true,
            soundId: "ui-alarm",
            voiceId: "announcer-base-attack",
            alert: { priority: 0 }
        };

        // Before buffer is decoded: falls back immediately to alarm tone
        expect(audio.hasSound("announcer-base-attack")).toBe(false);
        jest.spyOn(audio, "alarm");
        playAlertAudio(audio, alertResult);
        expect(audio.alarm).toHaveBeenCalledWith("ui-alarm");

        // Once decoded: plays announcer voice clip directly on voice bus
        audio.announcer.buffers.set("announcer-base-attack", { duration: 2.34 });
        expect(audio.hasSound("announcer-base-attack")).toBe(true);
        expect(audio.hasVoice("low-power")).toBe(false);
        audio.announcer.buffers.set("announcer-low-power", { duration: 2.48 });
        expect(audio.hasVoice("low-power")).toBe(true);

        audio.alarm.mockClear();
        expect(playAlertAudio(audio, alertResult)).toBe(true);
        expect(audio.alarm).not.toHaveBeenCalled();
        expect(audio.announcer.getState().current.id).toBe("announcer-base-attack");

        audio.destroy();
    });
});
