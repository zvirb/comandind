import { SOUND_EFFECTS } from "../../../audio/synth/effects.js";
import { ARRIVALS, bringIn, planArrival } from "../menuArrival.js";
import { VIDEO_PATIENCE_MS, sceneBackdrop } from "../sceneBackdrop.js";

const flush = () => jest.advanceTimersByTimeAsync(0);

describe("menus that lock into place", () => {
    let root;
    let part;
    let sound;

    beforeEach(() => {
        jest.useFakeTimers();
        Element.prototype.animate = jest.fn();
        document.body.innerHTML = "<div id=\"screen\"><button>Skirmish</button></div>";
        root = document.getElementById("screen");
        part = root.querySelector("button");
        part.focus();
        sound = { play: jest.fn(), unlock: jest.fn(), isWaitingForPlayer: () => false };
    });

    afterEach(() => {
        delete Element.prototype.animate;
        delete document.documentElement.dataset.motion;
        document.body.replaceChildren();
        jest.useRealTimers();
    });

    const arrive = (options) => bringIn(root, () => [[part, "panel"]], { sound, ...options });

    test("every part has sounds that exist, and they come when it locks", () => {
        for (const { starting, landing } of Object.values(ARRIVALS)) {
            for (const id of [starting, landing].filter(Boolean)) expect(SOUND_EFFECTS[id].bus).toBe("ui");
        }
        const { moves, sounds } = planArrival([["a", "plate"], ["b", "bolt"]]);
        expect(moves.map(({ at }) => at)).toEqual([0, 240]);
        expect(sounds).toEqual([{ id: "ui-menu-slam", at: 258 }, { id: "ui-menu-bolt", at: 360 }]);
    });

    test("the scene is seen first, then the menu comes in with its sounds", async () => {
        let sceneIsThere;
        arrive({ scene: new Promise((resolve) => { sceneIsThere = resolve; }), patience: 3000, lead: 900 });
        await jest.advanceTimersByTimeAsync(1000);
        expect(root.dataset.arrival).toBe("waiting");
        sceneIsThere();
        await jest.advanceTimersByTimeAsync(899);
        expect(part.animate).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(400);
        expect(part.animate).toHaveBeenCalledTimes(1);
        expect(root.dataset.arrival).toBeUndefined();
        expect(sound.play.mock.calls.flat()).toEqual(["ui-menu-rail", "ui-menu-clamp"]);
    });

    test("a slow scene holds the menu up no longer than the patience", async () => {
        arrive({ scene: new Promise(() => {}), patience: 500, lead: 250 });
        await jest.advanceTimersByTimeAsync(750);
        expect(part.animate).toHaveBeenCalledTimes(1);
    });

    test("a silent page asks for a click, which only brings the menu in", async () => {
        const chosen = jest.fn();
        part.addEventListener("click", chosen);
        sound.isWaitingForPlayer = () => true;
        arrive({ patience: 3000, lead: 900, ask: 6000 });
        await jest.advanceTimersByTimeAsync(5000);
        expect(root.textContent).toContain("Click or press any key");
        part.blur();
        part.click();
        expect(chosen).not.toHaveBeenCalled();
        expect(sound.unlock).toHaveBeenCalled();
        expect(part.animate).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(part);
        expect(root.textContent).not.toContain("Click or press");
        part.click();
        expect(chosen).toHaveBeenCalledTimes(1);
    });

    test("a key does the same, and without either the menu comes by itself", async () => {
        sound.isWaitingForPlayer = () => true;
        arrive({ patience: 3000, lead: 900, ask: 6000 });
        const key = new KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true });
        part.dispatchEvent(key);
        expect(key.defaultPrevented).toBe(true);
        expect(part.animate).toHaveBeenCalledTimes(1);
        arrive({ patience: 3000, lead: 900, ask: 6000 });
        await jest.advanceTimersByTimeAsync(6000);
        expect(part.animate).toHaveBeenCalledTimes(2);
    });

    test("leaving the screen stops what is still to come", async () => {
        arrive({})();
        await jest.advanceTimersByTimeAsync(2000);
        expect(sound.play).not.toHaveBeenCalled();
    });

    test("with reduced motion the menu is simply there", () => {
        document.documentElement.dataset.motion = "reduced";
        arrive({ patience: 3000, lead: 900, ask: 6000 });
        expect(root.dataset.arrival).toBeUndefined();
        expect(part.animate).not.toHaveBeenCalled();
    });
});

describe("the scene behind a menu", () => {
    let play;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("probably");
        jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
        play = jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.useRealTimers();
        delete document.documentElement.dataset.motion;
    });

    test("is the silent, looping video", async () => {
        const scene = sceneBackdrop("valley");
        const video = scene.querySelector("video");
        expect(video.src).toMatch(/assets\/video\/convoy\.webm$/);
        expect([video.muted, video.loop]).toEqual([true, true]);
        video.dispatchEvent(new Event("playing"));
        await scene.ready;
        await jest.advanceTimersByTimeAsync(VIDEO_PATIENCE_MS);
        expect(scene.querySelector("video.is-playing")).toBe(video);
        expect(scene.querySelector(".scene-picture")).toBeNull();
    });

    const expectPicture = (scene) => {
        expect(scene.querySelector("video")).toBeNull();
        expect(scene.querySelector(".scene-picture--crater")).not.toBeNull();
    };

    test.each([
        ["fails to load", (scene) => scene.querySelector("video").dispatchEvent(new Event("error"))],
        ["takes too long", () => jest.advanceTimersByTime(VIDEO_PATIENCE_MS)]
    ])("is the picture when the video %s", async (_, happen) => {
        const scene = sceneBackdrop("crater");
        happen(scene);
        await scene.ready;
        expectPicture(scene);
    });

    test("is the picture when the browser won't play the video, and with reduced motion", async () => {
        play.mockRejectedValue(new Error("NotAllowedError"));
        const scene = sceneBackdrop("crater");
        await flush();
        expectPicture(scene);
        document.documentElement.dataset.motion = "reduced";
        expectPicture(sceneBackdrop("crater"));
    });
});
