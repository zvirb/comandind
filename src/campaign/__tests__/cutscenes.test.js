/** @jest-environment node */
import fs from "fs";
import path from "path";
import { CAMPAIGNS_1950 } from "../campaignCatalog.js";
import { aimCamera, chooseCutsceneForm, cueAt, frameFor, planShot } from "../cutsceneTiming.js";
import { SIDE_PANELS, SIDE_VIEWS, campaignCutscenes, cutscenesAfter, cutscenesBefore, getCutscene, portraitOf } from "../cutscenes.js";
import { loadSeenCutscenes, markCutsceneSeen } from "../seenCutscenes.js";

const PUBLIC = path.resolve(__dirname, "../../../public");
const clips = new Map(JSON.parse(fs.readFileSync(path.join(PUBLIC, "assets/audio/voices/manifest.json"), "utf8"))
    .lines.map((line) => [line.id, line]));
const SIDES = CAMPAIGNS_1950.map(({ id }) => id);
const everyScene = SIDES.flatMap((id) => campaignCutscenes(id));

describe("which form a scene takes", () => {
    const big = { layout: "computer", width: 1920, height: 1080 };
    test.each([
        ["a phone", { layout: "phone", width: 390, height: 844 }, "pictures", "pictures"],
        ["a tablet, however big", { layout: "tablet", width: 1366, height: 1024, memoryGb: 8 }, "pictures", "pictures"],
        ["a computer with a small window", { ...big, width: 1024 }, "pictures", "videos"],
        ["a computer with a low window", { ...big, height: 700 }, "pictures", "videos"],
        ["a computer with little memory", { ...big, memoryGb: 4 }, "pictures", "videos"],
        ["a computer that saves data", { ...big, saveData: true }, "pictures", "videos"],
        ["a big computer", { ...big, memoryGb: 8 }, "videos", "videos"],
        ["a big computer that doesn't tell its memory", big, "videos", "videos"],
        ["a window of exactly 1280 x 720", { ...big, width: 1280, height: 720 }, "videos", "videos"]
    ])("%s", (_name, device, auto, videos) => {
        expect(chooseCutsceneForm({ ...device, mode: "auto" })).toBe(auto);
        expect(chooseCutsceneForm({ ...device, mode: "videos" })).toBe(videos);
        expect(chooseCutsceneForm({ ...device, mode: "pictures" })).toBe("pictures");
    });
});

describe("the scenes of the first war", () => {
    test("every mission has a scene before it, after a win and after a loss", () => {
        for (const campaign of SIDES) {
            for (const mission of [1, 2, 3, 4]) {
                expect(cutscenesBefore(campaign, mission, () => true)).toEqual([`${campaign}-${mission}-before`]);
                expect(cutscenesAfter(campaign, mission, "won")[0]).toBe(`${campaign}-${mission}-won`);
                expect(cutscenesAfter(campaign, mission, "lost")).toEqual([`${campaign}-${mission}-lost`]);
            }
            expect(cutscenesBefore(campaign, 1)).toEqual([`${campaign}-opening`, `${campaign}-1-before`]);
        }
        expect(cutscenesAfter("geneva", 4, "won")).toEqual(["geneva-4-won", "geneva-front-pages", "geneva-jet-stream"]);
        expect(cutscenesAfter("un", 1, "draw")).toEqual([]);
    });

    test("no side sees a panel, a front page or a part of a picture that it can't know", () => {
        for (const scene of everyScene) {
            for (const shot of scene.shots) {
                expect(SIDE_PANELS[scene.campaignId]).toContain(shot.panelId);
                if (scene.campaignId === "geneva") continue;
                if (shot.panelId === "5.4") {
                    expect(shot.pages).toHaveLength(1);
                    expect(shot.pages[0].paper).toBe(scene.campaignId === "un" ? "The London Morning Post" : "The Cairo Lantern");
                    for (const { src } of shot.picture.sources) expect(src).toMatch(/panel-5-3\./); // never the vault
                }
                const own = SIDE_VIEWS[shot.panelId]?.[scene.campaignId];
                if (!own) continue;
                for (const { view } of shot.picture.sources) expect(view.w * view.h).toBeLessThanOrEqual(0.5);
                expect(shot.place).toBe(own.place);
                expect(shot.video).toBeNull();
            }
        }
    });

    test("each side is told every panel of its table, and Geneva the whole truth", () => {
        for (const campaign of SIDES) {
            const told = new Set(campaignCutscenes(campaign).flatMap(({ shots }) => shots.map(({ panelId }) => panelId)));
            expect([...told].sort()).toEqual([...SIDE_PANELS[campaign]].sort());
        }
        expect(getCutscene("geneva-front-pages").shots[0].pages).toHaveLength(3);
    });

    test("every line has a voice, every picture a file, and no scene lasts longer than 45 seconds", () => {
        for (const scene of everyScene) {
            let seconds = 0;
            for (const { lines, picture, video } of scene.shots) {
                for (const { voiceId, turns } of lines) {
                    expect(clips.has(voiceId)).toBe(true);
                    expect(turns.length).toBeGreaterThan(0);
                }
                for (const { src } of picture.sources) expect(fs.existsSync(path.join(PUBLIC, src))).toBe(true);
                for (const src of Object.values(video ?? {})) expect(fs.existsSync(path.join(PUBLIC, src))).toBe(true);
                seconds += planShot(lines, (id) => clips.get(id).duration).duration;
            }
            expect({ id: scene.id, short: seconds <= 45, seconds }).toMatchObject({ short: true });
        }
    });
});

test("speakers have the portrait of their age, and nameless ones have none", () => {
    expect(portraitOf("Child", 1947)).toMatch(/child-age9\.png$/);
    expect(portraitOf("Child from the Roof", 1951)).toMatch(/child-age12\.png$/);
    expect(portraitOf("Child from the Roof, now 18", 1956)).toMatch(/child-age18\.png$/);
    expect(portraitOf("Dr. Viktor Senn", 1950)).toMatch(/senn-commissioner\.png$/);
    expect(portraitOf("Colonel Hollis", 1950)).toMatch(/hollis\.png$/);
    expect(portraitOf("UN Delegate", 1948)).toBeNull();
    expect(portraitOf(null, 1948)).toBeNull();
    const faces = everyScene.flatMap(({ shots }) => shots.flatMap(({ lines }) => lines.flatMap(({ turns }) => turns.map(({ portrait }) => portrait))));
    for (const src of new Set(faces.filter(Boolean))) expect(fs.existsSync(path.join(PUBLIC, src))).toBe(true);
});

describe("timing", () => {
    const lines = [
        { voiceId: "a", turns: [{ speaker: null, text: "One line of the narrator." }] },
        { voiceId: "b", turns: [{ speaker: "Child", text: "It's morning." }, { speaker: "Fisherman", text: "No. Look at the compass." }] }
    ];

    test("the text of a line stands exactly as long as its voice", () => {
        const { clips: heard, cues, duration } = planShot(lines, (id) => ({ a: 2, b: 3 })[id]);
        expect(heard[0].end - heard[0].start).toBeCloseTo(2);
        expect(heard[1].end - heard[1].start).toBeCloseTo(3);
        expect(cues[0]).toMatchObject({ start: heard[0].start, end: heard[0].end, spoken: true });
        expect(cues[1].start).toBe(heard[1].start);
        expect(cues[2].end).toBeCloseTo(heard[1].end);
        expect(duration).toBeGreaterThan(heard[1].end);
        expect(cueAt(cues, 0).index).toBe(-1);
        expect(cueAt(cues, (cues[2].start + cues[2].end) / 2)).toEqual({ index: 2, progress: expect.closeTo(0.5) });
    });

    test("without sound the lines last as long as it takes to read them", () => {
        const { clips: heard, cues } = planShot(lines);
        expect(heard).toEqual([]);
        expect(cues.every(({ start, end, spoken }) => end - start > 1.59 && !spoken)).toBe(true);
    });
});

describe("camera", () => {
    test.each([[1280, 720], [390, 456], [844, 390], [1024, 1366]])("fills %i x %i and never shows more than the side's own part", (width, height) => {
        for (const { shots } of everyScene) {
            for (const { picture: { sources, pan } } of shots) {
                for (const { view } of sources) {
                    const frame = frameFor(view, 16 / 9, width, height);
                    for (const progress of [0, 0.3, 1]) {
                        for (const still of [false, true]) {
                            const box = aimCamera({ view, pan, aspect: 16 / 9, ...frame, progress, still });
                            expect(box.left + view.x * box.width).toBeLessThanOrEqual(0.5);
                            expect(box.top + view.y * box.height).toBeLessThanOrEqual(0.5);
                            expect(box.left + (view.x + view.w) * box.width).toBeGreaterThanOrEqual(frame.width - 0.5);
                            expect(box.top + (view.y + view.h) * box.height).toBeGreaterThanOrEqual(frame.height - 0.5);
                        }
                    }
                }
            }
        }
    });
});

test("seen scenes are kept, and broken storage counts as none", () => {
    const store = new Map();
    const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    markCutsceneSeen("un-opening", storage);
    markCutsceneSeen("un-opening", storage);
    expect([...loadSeenCutscenes(storage)]).toEqual(["un-opening"]);
    expect(loadSeenCutscenes({ getItem: () => "{" }).size).toBe(0);
    expect(loadSeenCutscenes(null).size).toBe(0);
});
