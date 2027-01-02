/** @jest-environment jsdom */
import { jest } from "@jest/globals";
import { CutscenePlayer, VIDEO_PATIENCE_MS } from "../CutscenePlayer.js";

const WHOLE = { x: 0, y: 0, w: 1, h: 1 };
const shot = (name, more = {}) => ({
    panelId: name, date: "1950", place: "Cairo", alt: name, pages: null, dark: false, foleyId: null, video: null,
    picture: { sources: [{ src: `${name}.webp`, view: WHOLE }, { src: `${name}.svg`, view: WHOLE }], overlay: null, pan: [0.4, 0.6] },
    lines: [
        { voiceId: `${name}-1`, turns: [{ speaker: null, text: `First words of ${name}.` }] },
        { voiceId: `${name}-2`, turns: [{ speaker: "Child", text: `Last words of ${name}.` }] }
    ],
    ...more
});
const FILM = { webm: "film.webm", mp4: "film.mp4" };

let player;
let videos;
let missing;
let playResult;
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const press = (key, target = document.body) => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const shownLine = () => player.root.querySelector(".cutscene-line.is-now")?.textContent ?? null;

function createVoice() {
    return {
        audible: () => true, seconds: jest.fn(async () => 2), play: jest.fn(), stop: jest.fn(), foley: jest.fn(), release: jest.fn()
    };
}

async function start(shots, options = {}) {
    const onDone = jest.fn();
    player = new CutscenePlayer({ id: "test", title: "Test", shots }, { onDone, ...options });
    const opened = player.show();
    await settle();
    return { onDone, opened };
}

beforeEach(() => {
    jest.useFakeTimers();
    videos = [];
    missing = new Set();
    playResult = () => new Promise(() => {});
    jest.spyOn(window.HTMLImageElement.prototype, "src", "set").mockImplementation(function setSrc(value) {
        this.setAttribute("src", value);
        Promise.resolve().then(() => (missing.has(value.split("/").pop()) ? this.onerror?.() : this.onload?.()));
    });
    jest.spyOn(window.HTMLMediaElement.prototype, "canPlayType").mockReturnValue("probably");
    jest.spyOn(window.HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    jest.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    jest.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(function play() {
        videos.push(this);
        return playResult(this);
    });
});

afterEach(() => {
    player?.destroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
});

test("pictures never ask for a video", async () => {
    await start([shot("one", { video: FILM })]);
    expect(player.root.dataset.form).toBe("pictures");
    expect(player.root.querySelector("video")).toBeNull();
    expect(videos).toHaveLength(0);
});

test("a video plays full screen with the same words as captions", async () => {
    playResult = (video) => {
        Promise.resolve().then(() => video.dispatchEvent(new Event("playing")));
        return Promise.resolve();
    };
    await start([shot("one", { video: FILM })], { form: "videos", voice: createVoice() });
    expect(player.root.dataset.form).toBe("videos");
    expect(videos[0].getAttribute("src")).toMatch(/film\.webm$/);
    player.tick(1);
    expect(shownLine()).toBe("First words of one.");
});

test.each([
    ["a missing video", (video) => video.dispatchEvent(new Event("error"))],
    ["a refused video", null]
])("%s leaves the picture, without a wait", async (_name, fail) => {
    playResult = (video) => {
        if (!fail) return Promise.reject(new Error("no"));
        Promise.resolve().then(() => fail(video));
        return Promise.resolve();
    };
    await start([shot("one", { video: FILM })], { form: "videos" });
    expect(player.root.dataset.form).toBe("pictures");
    expect(player.root.querySelector("video")).toBeNull();
    expect(player.plan).not.toBeNull();
});

test("a video that hasn't started after three seconds ends its download, and the scene goes on in pictures", async () => {
    const { opened } = await start([shot("one", { video: FILM }), shot("two", { video: FILM })], { form: "videos" });
    expect(player.plan).toBeNull();
    jest.advanceTimersByTime(VIDEO_PATIENCE_MS);
    await opened;
    expect(player.root.dataset.form).toBe("pictures");
    expect(videos[0].hasAttribute("src")).toBe(false);
    player.next();
    await settle();
    expect(videos).toHaveLength(1);
});

test("a missing painting gives way to the drawing", async () => {
    missing.add("one.webp");
    await start([shot("one")]);
    expect(player.layer.image.getAttribute("src")).toMatch(/one\.svg$/);
});

test("each line shows while its voice speaks", async () => {
    const voice = createVoice();
    await start([shot("one")], { voice });
    const [first, second] = player.plan.clips;
    expect(voice.play).not.toHaveBeenCalled();
    player.tick(first.start + 0.1);
    expect(voice.play).toHaveBeenLastCalledWith("one-1", expect.closeTo(0.1));
    expect(shownLine()).toBe("First words of one.");
    player.tick(second.start - first.start);
    expect(voice.play).toHaveBeenLastCalledWith("one-2", expect.closeTo(0.1));
    expect(shownLine()).toBe("ChildLast words of one.");
    expect(voice.play).toHaveBeenCalledTimes(2);
});

test("pause holds voice, text and clock, and play goes on inside the line", async () => {
    const voice = createVoice();
    await start([shot("one")], { voice });
    player.tick(1.5);
    press(" ");
    const { time } = player;
    player.tick(5);
    expect(player.time).toBe(time);
    expect(voice.stop).toHaveBeenCalled();
    press(" ");
    expect(voice.play).toHaveBeenLastCalledWith("one-1", expect.closeTo(0.6));
});

test("next, back and the end of a shot move through the scene", async () => {
    const { onDone } = await start([shot("one"), shot("two")]);
    press("ArrowRight");
    await settle();
    expect(player.index).toBe(1);
    press("ArrowLeft");
    await settle();
    expect(player.index).toBe(0);
    player.tick(100);
    await settle();
    expect(player.index).toBe(1);
    player.tick(100);
    expect(onDone).toHaveBeenCalledWith("ended");
});

test("one key skips at any moment, also while a scene still loads", async () => {
    const first = await start([shot("one")]);
    player.tick(1);
    press("Escape");
    press("Escape");
    expect(first.onDone.mock.calls).toEqual([["skipped"]]);
    player.destroy();

    const second = await start([shot("one", { video: FILM })], { form: "videos" });
    expect(player.plan).toBeNull();
    press("Escape");
    expect(second.onDone).toHaveBeenCalledWith("skipped");
});

test("text can go where a voice is heard, and stays where nobody hears one", async () => {
    const onCaptions = jest.fn();
    await start([shot("one")], { voice: createVoice(), onCaptions });
    player.tick(1.5);
    press("c");
    expect(player.textEl.style.visibility).toBe("hidden");
    expect(onCaptions).toHaveBeenCalledWith(false);
    player.destroy();

    await start([shot("one")], { captions: false });
    player.tick(1.5);
    expect(player.textEl.style.visibility).toBe("");
});

test("reduced motion holds the picture and turns the text page by page", async () => {
    await start([shot("one")], { still: true });
    player.tick(1.5);
    const before = player.layer.image.style.transform;
    expect(player.root.classList.contains("is-paged")).toBe(true);
    player.tick(3);
    expect(player.layer.image.style.transform).toBe(before);
    expect(player.linesEl.style.transform).toBe("");
});

test("the portrait of who speaks stands beside the text, and a missing one leaves no gap", async () => {
    missing.add("lost.png");
    const talk = (speaker, portrait, text) => ({ voiceId: text, turns: [{ speaker, portrait, text }] });
    await start([shot("one", { lines: [talk(null, null, "Nobody."), talk("Child", "child.png", "Morning."), talk("Sentry", "lost.png", "Halt.")] })]);
    const shown = () => (player.faceEl.classList.contains("is-shown") ? player.faceEl.firstChild.getAttribute("src").split("/").pop() : null);
    const at = (index) => {
        player.tick(player.plan.cues[index].start + 0.1 - player.time);
        return shown();
    };
    expect([at(0), at(1), at(2)]).toEqual([null, "child.png", null]);
    const faces = [...player.faces.values()];
    player.destroy();
    expect(faces.every((image) => !image.hasAttribute("src"))).toBe(true);
});

test("the end gives back pictures, videos and voices", async () => {
    const voice = createVoice();
    await start([shot("one"), shot("two")], { voice });
    const { image } = player.layer;
    player.next(); // the first shot is still fading
    await settle();
    player.destroy();
    expect(image.hasAttribute("src")).toBe(false);
    expect(voice.release).toHaveBeenCalled();
    expect(player.layers.size).toBe(0);
    expect(document.querySelector(".cutscene")).toBeNull();
    press("Escape"); // nobody listens any more
});
