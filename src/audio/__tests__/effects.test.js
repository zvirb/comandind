import { SOUND_EFFECTS, renderEffect } from "../synth/effects.js";
import { RATE } from "../synth/dsp.js";
import { SoundMaker } from "../synth/SoundMaker.js";
import { CEILING, ceilingCurve, hallResponse } from "../synth/webAudio.js";
import { createMusicDesk } from "../music/MusicPlayer.js";
import { fakeContext } from "../../../tests/helpers/fakeAudio.js";

jest.mock("../synth/startAudioWorker.js", () => ({ startAudioWorker: jest.fn() }));

describe("sound effects", () => {
    test.each(Object.keys(SOUND_EFFECTS))("%s is a clean, short sound", (id) => {
        const channels = renderEffect(id);
        expect([1, 2]).toContain(channels.length);
        expect(channels[0].length / RATE).toBeGreaterThan(0.02);
        expect(channels[0].length / RATE).toBeLessThan(6);
        let peak = 0;
        let broken = 0;
        for (const channel of channels) for (const v of channel) {
            if (!Number.isFinite(v)) broken++;
            peak = Math.max(peak, Math.abs(v));
        }
        expect(broken).toBe(0);
        expect(peak).toBeGreaterThan(0.3);
        expect(peak).toBeLessThanOrEqual(1);
        // It ends in silence, or it would click
        expect(Math.abs(channels[0].at(-1))).toBeLessThan(0.01);
    });

    test("its versions differ, and each is always the same", () => {
        expect(renderEffect("weapon-rifle", 0)).toEqual(renderEffect("weapon-rifle", 0));
        expect(renderEffect("weapon-rifle", 0)).not.toEqual(renderEffect("weapon-rifle", 1));
    });

    test("a worker that fails to start leaves the work to this thread", async () => {
        const worker = { postMessage: jest.fn(), terminate: jest.fn() };
        const maker = new SoundMaker({ createWorker: () => worker });
        const made = maker.make([{ key: "a", effect: "ui-click-a", version: 0 }]);
        worker.onerror({ message: "blocked" });
        expect((await made).get("a")).toEqual(renderEffect("ui-click-a", 0));
        expect(worker.terminate).toHaveBeenCalled();
    });

    test("nothing leaves the game above -1 dBFS", () => {
        const curve = ceilingCurve();
        expect(Math.max(...curve)).toBeLessThanOrEqual(CEILING);
        expect(Math.min(...curve)).toBeGreaterThanOrEqual(-CEILING);
        expect(curve[1024 + 512]).toBeCloseTo(0.5, 3);
    });
});

test.each([44100, 48000, 96000])("the echo of the hall fits a sound device of %i Hz", (sampleRate) => {
    const context = fakeContext({ sampleRate });
    expect(() => createMusicDesk(context, context.destination)).not.toThrow();
    expect(hallResponse(context).length / sampleRate).toBeCloseTo(2.4, 3);
});
