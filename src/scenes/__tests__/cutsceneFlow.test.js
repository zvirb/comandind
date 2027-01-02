/** @jest-environment jsdom */
/** Story scenes around the missions of a campaign (CM18). */
import { DEFAULT_TRANSITIONS, SCENES, SceneManager } from "../../core/SceneManager.js";
import { loadSeenCutscenes, markCutsceneSeen } from "../../campaign/seenCutscenes.js";
import { CutsceneScene, cutsceneFormFor } from "../CutsceneScene.js";
import { CampaignScene, ResultsScene } from "../menuScenes.js";

jest.mock("../../mapgen/generateInBackground.js", () => ({ generateInBackground: jest.fn() }));

const launch = (campaignId, missionNumber, mode = "start") => ({ campaign: { campaignId, missionNumber, mode } });
const press = (key) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const title = () => document.querySelector(".cutscene-title")?.textContent ?? null;

function createManager() {
    const entered = [];
    const manager = new SceneManager({ transitions: DEFAULT_TRANSITIONS });
    for (const name of [SCENES.MENU, SCENES.CAMPAIGN, SCENES.LOADING, SCENES.GAME]) {
        manager.register(name, () => ({ enter: (params) => entered.push([name, params]), exit() {} }));
    }
    manager.register(SCENES.CUTSCENE, (m) => new CutsceneScene(m, {}));
    manager.register(SCENES.RESULTS, (m) => new ResultsScene(m, {}));
    return { manager, entered };
}

let manager;
let entered;
beforeEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
    ({ manager, entered } = createManager());
});
afterEach(async () => { await manager.exitCurrent(); });

test("a campaign starts with its opening and the scene before the mission, and one key skips each", async () => {
    await manager.change(SCENES.CAMPAIGN);
    new CampaignScene(manager, {}).startMission(launch("un", 1));
    await settle();
    expect(title()).toBe("The night it fell");
    press("Escape");
    await settle();
    expect(title()).toBe("The red ring");
    press("Escape");
    await settle();
    expect(document.querySelector(".cutscene")).toBeNull();
    expect(entered.at(-1)).toEqual([SCENES.LOADING, launch("un", 1)]);
    expect([...loadSeenCutscenes()]).toEqual(["un-opening", "un-1-before"]);
});

test("a campaign that is started again leaves the opening out", async () => {
    markCutsceneSeen("un-opening");
    await manager.change(SCENES.CAMPAIGN);
    new CampaignScene(manager, {}).startMission(launch("un", 1));
    await settle();
    expect(title()).toBe("The red ring");
});

test.each(["won", "lost"])("a mission that is %s tells what came of it, then shows its results once", async (outcome) => {
    await manager.change(SCENES.GAME);
    const result = { outcome, ...launch("front", 2), stats: null };
    await manager.change(SCENES.RESULTS, result);
    await settle();
    expect(manager.currentName).toBe(SCENES.CUTSCENE);
    expect([...loadSeenCutscenes()]).toEqual([`front-2-${outcome}`]);
    press("Escape");
    await settle();
    expect(manager.currentName).toBe(SCENES.RESULTS);
    expect(manager.current.screen).not.toBeNull();
});

test("a skirmish goes straight to its results", async () => {
    await manager.change(SCENES.GAME);
    await manager.change(SCENES.RESULTS, { outcome: "won" });
    await settle();
    expect(manager.currentName).toBe(SCENES.RESULTS);
});

test("the main menu plays a seen scene again and comes back", async () => {
    await manager.change(SCENES.MENU);
    await manager.change(SCENES.CUTSCENE, { ids: ["geneva-jet-stream"] });
    expect(document.querySelector(".cutscene")).not.toBeNull();
    press("Escape");
    await settle();
    expect(entered.at(-1)[0]).toBe(SCENES.MENU);
});

test("the setting, the window and the device decide the form", () => {
    const win = (innerWidth, innerHeight, more = {}) => ({
        innerWidth, innerHeight, navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", ...more }, matchMedia: () => ({ matches: false })
    });
    const settings = (cutscenes) => ({ display: { cutscenes } });
    expect(cutsceneFormFor(settings("auto"), win(1920, 1080, { deviceMemory: 8 }))).toBe("videos");
    expect(cutsceneFormFor(settings("auto"), win(1920, 1080, { deviceMemory: 4 }))).toBe("pictures");
    expect(cutsceneFormFor(settings("pictures"), win(1920, 1080, { deviceMemory: 8 }))).toBe("pictures");
});
