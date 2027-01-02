/**
 * Plays one story scene (CM17) in the form that suits the device: full-screen
 * videos with captions on a big computer, elsewhere pictures that the camera
 * moves over, with text that scrolls up in time with the voice. Words, voice and
 * order are the same in both. A video that is missing, fails or is slow leaves
 * its picture in place; after a slow one the rest of the scene stays pictures.
 */

import { button, el } from "./kit/controls.js";
import { aimCamera, cueAt, frameFor, planShot } from "../campaign/cutsceneTiming.js";
import { BASE_URL } from "../utils/buildInfo.js";

const STYLE_ID = "cutscene-player-styles";
const PICTURE_ASPECT = 16 / 9;
/** How long a video may take to start. */
export const VIDEO_PATIENCE_MS = 3000;
/** How long a shot waits for its picture and its voices, so that a slow line doesn't hold up the story. */
const LOAD_PATIENCE_MS = 3000;
const VIDEO_TYPES = [["webm", "video/webm; codecs=vp9"], ["mp4", "video/mp4; codecs=avc1.640028"]];

const CSS = `
.cutscene {
    position: fixed;
    inset: 0;
    z-index: 940;
    overflow: hidden;
    background: #05070a;
    color: #f4efe4;
    --cutscene-foot: calc(3.75rem + max(var(--space-2), var(--safe-bottom, 0px)));
}
.cutscene:focus { outline: none; }
.cutscene-stage { position: absolute; inset: 0; overflow: hidden; cursor: pointer; }
.cutscene-shot { position: absolute; inset: 0; opacity: 0; transition: opacity .7s linear; }
.cutscene-shot.is-shown { opacity: 1; }
.cutscene-behind { position: absolute; inset: -4rem; background: center / cover; filter: blur(28px) brightness(.4) saturate(.8); }
.cutscene-frame { position: absolute; top: 0; left: 0; overflow: hidden; }
.is-beside .cutscene-frame { left: 7vw; box-shadow: 0 0 5rem #000; }
.cutscene-plate { position: absolute; top: 0; left: 0; transform-origin: 0 0; max-width: none; will-change: transform; }
.is-dark .cutscene-plate { filter: brightness(.6) saturate(.55); }
.cutscene-dust {
    position: absolute;
    inset: -12%;
    pointer-events: none;
    opacity: .5;
    background-image:
        radial-gradient(circle at 20% 30%, #fff8 0 1px, transparent 2px),
        radial-gradient(circle at 70% 65%, #fff6 0 1.5px, transparent 3px),
        radial-gradient(circle at 45% 85%, #fff5 0 1px, transparent 2px);
    background-size: 23rem 19rem, 31rem 27rem, 17rem 23rem;
}
.cutscene-overlay { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .8; }
.cutscene-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .5s linear; }
.cutscene-video.is-playing { opacity: 1; }
.cutscene-shade {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(#05070a99, transparent 18%, transparent 44%, #05070ab3 66%, #05070af2 88%);
}
.cutscene[data-form="videos"] .cutscene-shade { background: linear-gradient(#05070a80, transparent 16%, transparent 72%, #05070acc); }
.cutscene.is-beside .cutscene-shade { background: linear-gradient(#05070a99, transparent 18%, transparent 80%, #05070af2); }

.cutscene-pages { position: absolute; inset: 9% 0 44%; display: flex; justify-content: center; align-items: center; gap: 2vw; }
.cutscene-page {
    width: min(23rem, 29vw);
    padding: 1rem 1.15rem 1.15rem;
    background: #e9e0cb linear-gradient(115deg, #fff3, transparent 40%, #7a5d2a33);
    color: #1b1712;
    box-shadow: 0 1.2rem 3rem #000b;
    transform: rotate(-1.6deg);
    font-family: Georgia, "Times New Roman", serif;
    text-align: center;
    opacity: 0;
    transition: opacity .5s linear;
}
.cutscene-page.is-shown { opacity: 1; }
.cutscene-page:nth-child(2) { transform: rotate(1.1deg); }
.cutscene-page:nth-child(3) { transform: rotate(-.5deg); }
.cutscene-page header { padding-bottom: .35rem; border-bottom: 3px double currentColor; font-size: 1.15rem; font-weight: 700; }
.cutscene-page small { display: block; margin: .25rem 0; font-size: .72rem; letter-spacing: .04em; }
.cutscene-page h3 { margin: .2rem 0 .5rem; font: 900 clamp(1.5rem, 2.7vw, 2.3rem)/1 Georgia, "Times New Roman", serif; text-transform: uppercase; }
.cutscene .cutscene-page p { margin: 0; font-size: .82rem; line-height: 1.35; text-align: left; }
.cutscene-pages[data-count="1"] .cutscene-page { width: min(30rem, 86vw); }

.cutscene-head {
    position: absolute;
    top: max(var(--space-3), var(--safe-top, 0px));
    left: max(var(--space-4), var(--safe-left, 0px));
    right: max(var(--space-4), var(--safe-right, 0px));
    pointer-events: none;
    text-shadow: 0 1px 3px #000;
}
.cutscene-steps { display: flex; gap: .25rem; margin-bottom: var(--space-2); }
.cutscene-steps i { flex: 1; height: 3px; background: #fff3; }
.cutscene-steps i b { display: block; height: 100%; width: 0; background: #f4efe4; }
.cutscene-title { margin: 0; font: 600 1.25rem/1.15 var(--font-display); letter-spacing: .04em; text-transform: uppercase; }
.cutscene .cutscene-date { margin: .15rem 0 0; font: 500 .8125rem/1.3 var(--font-mono); color: #e2d9c5; }

.cutscene-text {
    position: absolute;
    left: 50%;
    bottom: var(--cutscene-foot);
    width: min(46rem, calc(100vw - 2.5rem));
    height: 36%;
    transform: translateX(-50%);
    overflow: hidden;
    pointer-events: none;
    -webkit-mask: linear-gradient(transparent, #000 30%, #000 82%, transparent);
    mask: linear-gradient(transparent, #000 30%, #000 82%, transparent);
}
.cutscene-lines { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
.cutscene .cutscene-line {
    margin: 0;
    padding: .5rem 0;
    font: 500 clamp(1.1875rem, 1rem + .7vw, 1.875rem)/1.35 var(--font-ui);
    text-align: center;
    text-wrap: balance;
    text-shadow: 0 1px 4px #000, 0 0 12px #000;
    opacity: .38;
    transition: opacity .35s linear;
}
.cutscene .cutscene-line.is-now { opacity: 1; }
.cutscene-line b { display: block; font: 600 1rem/1.3 var(--font-display); letter-spacing: .07em; text-transform: uppercase; color: #ffd38a; }
/* Who speaks: the painting out of the character's card, without the card's frame and lettering */
.cutscene-face {
    position: absolute;
    left: max(1.5rem, calc(50% - 32.5rem));
    bottom: calc(var(--cutscene-foot) + 1.5rem);
    width: 8.5rem;
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid #ffd38a99;
    box-shadow: 0 .5rem 2rem #000c;
    pointer-events: none;
    opacity: 0;
    transition: opacity .35s linear;
}
.cutscene-face.is-shown { opacity: 1; }
.cutscene-face img { position: absolute; width: 109%; left: -4.5%; top: -11.5%; }
/* One line at a time: captions of a video, and the pages of a still picture */
.is-paged .cutscene-text { height: auto; -webkit-mask: none; mask: none; }
.is-paged .cutscene-lines { position: static; transform: none !important; }
.cutscene.is-paged .cutscene-line { display: none; }
.cutscene.is-paged .cutscene-line.is-now { display: block; }
.cutscene[data-form="videos"] .cutscene-line { padding: .4rem .9rem; background: #05070ab8; width: fit-content; margin-inline: auto; }
.cutscene.is-beside .cutscene-text { left: auto; right: 6vw; top: calc(10% + 9.5rem); bottom: 16%; height: auto; transform: none; width: min(34rem, calc(100vw - var(--frame-width) - 17vw)); }
.cutscene.is-beside.is-paged .cutscene-text { top: calc(10% + 11rem); }

.cutscene.is-upright .cutscene-stage { bottom: 46%; }
.cutscene.is-upright .cutscene-shade { bottom: 46%; background: linear-gradient(#05070ab3, transparent 30%, transparent 78%, #05070a); }
.cutscene.is-upright .cutscene-text { height: calc(46% - var(--cutscene-foot)); width: calc(100vw - 2rem); }
.cutscene.is-upright.is-paged .cutscene-text { bottom: auto; top: 57%; }
.cutscene.is-upright .cutscene-pages { inset: 22% 1rem 4%; }
.cutscene.is-upright .cutscene-pages:not([data-count="1"]) .cutscene-page { position: absolute; width: min(20rem, 82vw); }
.cutscene.is-beside .cutscene-face { left: auto; right: calc(6vw + min(17rem, (100vw - var(--frame-width) - 17vw) / 2) - 4.25rem); bottom: auto; top: 10%; }
.cutscene.is-upright .cutscene-face { width: 5.5rem; left: 1rem; bottom: calc(46% + .25rem); }
.cutscene.is-low .cutscene-face { width: 5.25rem; left: max(.75rem, var(--safe-left, 0px)); bottom: 1rem; }
.cutscene.is-low .cutscene-text { height: 38%; width: min(40rem, calc(100vw - 14rem)); }
.cutscene.is-low .cutscene-line { padding: .25rem 0; font-size: 1.0625rem; }
.cutscene.is-low .cutscene-pages { inset: 17% 0 33%; }
.cutscene.is-low .cutscene-page { padding: .5rem .75rem; }
.cutscene.is-low .cutscene-page p { display: none; }

.cutscene-bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: max(var(--space-2), var(--safe-bottom, 0px));
    display: flex;
    justify-content: center;
    gap: var(--space-2);
    padding: 0 max(var(--space-3), var(--safe-right, 0px)) 0 max(var(--space-3), var(--safe-left, 0px));
}
.cutscene-bar .ui-button { min-height: 2.75rem; min-width: 4rem; padding-inline: .75rem; }
.cutscene.is-upright .cutscene-bar .ui-button { flex: 1 1 0; min-width: 0; padding-inline: .25rem; }
.cutscene-heard { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
[data-motion="reduced"] .cutscene-shot, [data-motion="reduced"] .cutscene-line, [data-motion="reduced"] .cutscene-page, [data-motion="reduced"] .cutscene-face { transition: none; }
`;

const url = (path) => `${BASE_URL.endsWith("/") ? BASE_URL : `${BASE_URL}/`}${path}`;
const within = (ms, promise, otherwise = null) => {
    let timer;
    return Promise.race([
        promise,
        new Promise((resolve) => { timer = setTimeout(resolve, ms, otherwise); })
    ]).finally(() => clearTimeout(timer));
};

/** Nobody hears anything: the lines last as long as it takes to read them. */
const SILENCE = Object.freeze({ audible: () => false, seconds: async () => null, play() {}, stop() {}, foley() {}, release() {} });

/** Load an image, or the next of its sources where one is missing. Resolves to the source that loaded, or null. */
function loadPicture(image, sources) {
    return new Promise((resolve) => {
        const attempt = (index) => {
            if (index >= sources.length) return resolve(null);
            image.onload = () => resolve(sources[index]);
            image.onerror = () => attempt(index + 1);
            image.src = url(sources[index].src);
        };
        attempt(0);
    });
}

export class CutscenePlayer {
    /**
     * @param {object} scene from campaign/cutscenes.js
     * @param {"videos"|"pictures"} options.form
     * @param {boolean} options.still reduced motion: the picture stands still and the text turns page by page
     * @param {boolean} options.captions text of lines that are heard; what nobody can hear is always written
     * @param {object} options.voice `{ audible, seconds, play, stop, foley, release }`
     * @param {(reason: "ended"|"skipped") => void} options.onDone
     */
    constructor(scene, {
        form = "pictures", still = false, captions = true, voice = SILENCE,
        onCaptions = () => {}, onDone = () => {}, doc = document
    } = {}) {
        Object.assign(this, { scene, still, captions, voice, onCaptions, onDone, doc });
        this.form = form;
        this.index = -1;
        this.time = 0;
        this.plan = null; // null while a shot loads
        this.paused = false;
        this.done = false;
        this.clip = null;
        this.layers = new Set();
        this.turn = 0; // counts the shots that were started, so that a late load can't touch a newer one
        this.frameRequest = null;
        this.lastFrame = null;
        this.frameSize = null;
        this.build();
    }

    build() {
        const { doc, scene } = this;
        if (!doc.getElementById(STYLE_ID)) {
            const style = doc.createElement("style");
            style.id = STYLE_ID;
            style.textContent = CSS;
            doc.head.appendChild(style);
        }
        this.stage = el("div", { class: "cutscene-stage", onclick: () => this.togglePause() });
        this.steps = scene.shots.map(() => el("b"));
        this.dateEl = el("p", { class: "cutscene-date" });
        this.linesEl = el("div", { class: "cutscene-lines" });
        this.textEl = el("div", { class: "cutscene-text", "aria-hidden": "true" }, this.linesEl);
        this.heard = el("p", { class: "cutscene-heard", "aria-live": "polite" });
        this.backBtn = button({ label: "Back", onClick: () => this.back() });
        this.pauseBtn = button({ label: "Pause", onClick: () => this.togglePause() });
        this.nextBtn = button({ label: "Next", onClick: () => this.next() });
        this.captionsBtn = button({ label: "Text", pressed: this.captions, onClick: () => this.toggleCaptions() });
        this.skipBtn = button({ label: "Skip", kind: "primary", onClick: () => this.finish("skipped") });
        for (const [node, key] of [[this.backBtn, "←"], [this.pauseBtn, "Space"], [this.nextBtn, "→"], [this.captionsBtn, "C"], [this.skipBtn, "Esc"]]) {
            node.title = `${node.textContent} (${key})`;
        }
        this.faceEl = el("div", { class: "cutscene-face", "aria-hidden": "true" });
        this.faces = new Map();
        this.root = el("section", { class: "ui cutscene", tabindex: "-1", "aria-label": `Story: ${scene.title}` },
            this.stage,
            el("div", { class: "cutscene-shade" }),
            el("header", { class: "cutscene-head" },
                el("div", { class: "cutscene-steps", "aria-hidden": "true" }, this.steps.map((bar) => el("i", {}, bar))),
                el("h2", { class: "cutscene-title" }, scene.title),
                this.dateEl),
            this.textEl,
            this.faceEl,
            this.heard,
            el("nav", { class: "cutscene-bar", "aria-label": "Story controls" },
                this.backBtn, this.pauseBtn, this.nextBtn, this.captionsBtn, this.skipBtn));
        this.onKey = (event) => this.handleKey(event);
        this.onVisibility = () => {
            if (this.doc.hidden) this.setPaused(true);
        };
    }

    show() {
        this.doc.body.appendChild(this.root);
        this.doc.addEventListener("keydown", this.onKey, true);
        this.doc.addEventListener("visibilitychange", this.onVisibility);
        this.root.focus({ preventScroll: true });
        this.resize();
        const frame = (now) => {
            this.frameRequest = requestAnimationFrame(frame);
            const elapsed = this.lastFrame === null ? 0 : (now - this.lastFrame) / 1000;
            this.lastFrame = now;
            this.tick(Math.min(elapsed, 0.25));
        };
        this.frameRequest = requestAnimationFrame(frame);
        return this.open(0);
    }

    get shot() {
        return this.scene.shots[this.index];
    }

    handleKey(event) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        const onButton = event.target?.closest?.(".cutscene-bar button");
        const act = {
            Escape: () => this.finish("skipped"),
            ArrowLeft: () => this.back(),
            ArrowRight: () => this.next(),
            c: () => this.toggleCaptions(),
            C: () => this.toggleCaptions(),
            // On a button these two press that button
            " ": onButton ? null : () => this.togglePause(),
            Enter: onButton ? null : () => this.next()
        }[event.key];
        if (!act) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) act();
    }

    /** Start a shot. Its picture shows as soon as it is there; the words wait for the voices, but not for long. */
    async open(index) {
        const turn = ++this.turn;
        this.hush();
        this.index = index;
        this.time = 0;
        this.plan = null;
        const { shot } = this;
        const layer = this.createLayer(shot);
        this.layer = layer;
        this.layers.add(layer);
        this.stage.append(layer.root);
        this.dateEl.textContent = [shot.date, shot.place].filter(Boolean).join(" · ");
        this.linesEl.replaceChildren();
        this.steps.forEach((bar, i) => { bar.style.width = i < index ? "100%" : "0"; });

        const picture = loadPicture(layer.image, shot.picture.sources);
        const wantsVideo = this.form === "videos" && shot.video;
        const video = wantsVideo ? this.startVideo(layer, shot.video) : Promise.resolve(null);
        const audible = this.voice.audible();
        const clips = audible ? shot.lines.map(({ voiceId }) => this.voice.seconds(voiceId).then((length) => [voiceId, length])) : [];
        const [source, lengths, started] = await Promise.all([
            within(LOAD_PATIENCE_MS, picture),
            within(LOAD_PATIENCE_MS, Promise.all(clips), []),
            video
        ]);
        picture.then((late) => {
            if (!late || layer.gone) return;
            layer.source = late;
            layer.behind.style.backgroundImage = `url("${layer.image.src}")`;
            if (this.layer === layer) this.draw();
        });
        if (turn !== this.turn || this.done) return;
        layer.source = source;
        if (wantsVideo && !started) this.form = "pictures"; // one wait is enough
        layer.playsVideo = Boolean(started);

        const length = new Map(lengths);
        this.plan = planShot(shot.lines, (id) => length.get(id) ?? null);
        this.lineEls = this.plan.cues.map(({ speaker, text }) =>
            el("p", { class: "cutscene-line" }, speaker ? el("b", {}, speaker) : null, text));
        this.linesEl.replaceChildren(...this.lineEls);
        this.cue = null;
        this.loadFaces(shot);
        this.resize();
        layer.root.classList.add("is-shown");
        // The one before fades under it
        setTimeout(() => {
            for (const old of this.layers) if (old !== this.layer) this.drop(old);
        }, 800);
        if (shot.foleyId && audible) this.voice.foley(shot.foleyId);
        this.sync();
        this.warmNext();
    }

    createLayer(shot) {
        const image = el("img", { class: "cutscene-plate", alt: shot.alt, draggable: "false" });
        const dust = el("div", { class: "cutscene-dust" });
        const overlay = shot.picture.overlay
            ? el("img", { class: "cutscene-overlay", alt: "", src: url(shot.picture.overlay) })
            : null;
        const behind = el("div", { class: "cutscene-behind" });
        const frame = el("div", { class: "cutscene-frame" }, image, dust, overlay);
        const pages = shot.pages?.map(({ paper, place, headline, text }) => el("article", { class: "cutscene-page" },
            el("header", {}, paper), el("small", {}, `${place}, 9 May 1956`), el("h3", {}, headline), el("p", {}, text)));
        const root = el("div", { class: `cutscene-shot${shot.dark ? " is-dark" : ""}` }, behind, frame,
            pages ? el("div", { class: "cutscene-pages", "data-count": String(pages.length) }, pages) : null);
        return { root, image, dust, overlay, behind, frame, pages, source: null, video: null, playsVideo: false, gone: false };
    }

    /** True once the video runs, false when it can't or takes too long; then its download has ended too. */
    startVideo(layer, files) {
        const video = this.doc.createElement("video");
        const format = VIDEO_TYPES.find(([, type]) => video.canPlayType(type));
        if (!format) return Promise.resolve(false);
        Object.assign(video, { muted: true, loop: true, playsInline: true, preload: "auto", className: "cutscene-video" });
        video.src = url(files[format[0]]);
        layer.video = video;
        layer.root.append(video);
        const playing = new Promise((resolve) => {
            video.addEventListener("playing", () => resolve(true), { once: true });
            video.addEventListener("error", () => resolve(false), { once: true });
            video.play()?.catch(() => resolve(false));
        });
        return within(VIDEO_PATIENCE_MS, playing, false).then((plays) => {
            if (!plays || layer.gone) {
                this.unloadVideo(layer);
                return false;
            }
            video.classList.add("is-playing");
            if (this.paused) video.pause();
            return true;
        });
    }

    unloadVideo(layer) {
        if (!layer.video) return;
        layer.video.pause();
        layer.video.removeAttribute("src");
        layer.video.load(); // ends the download and gives the frames back
        layer.video.remove();
        layer.video = null;
    }

    /** The portraits of everybody who speaks in this shot; those of the shot before go. A missing file leaves no gap. */
    loadFaces(shot) {
        const wanted = new Set(shot.lines.flatMap(({ turns }) => turns.map(({ portrait }) => portrait)).filter(Boolean));
        for (const [path, image] of this.faces) {
            if (wanted.has(path)) continue;
            image.removeAttribute("src");
            this.faces.delete(path);
        }
        for (const path of wanted) {
            if (this.faces.has(path)) continue;
            const image = el("img", { alt: "", draggable: "false" });
            this.faces.set(path, image);
            image.onload = () => {
                image.isReady = true;
                if (this.faces.get(path) === image) this.showText();
            };
            image.src = url(path);
        }
    }

    /** The next picture and its voices, so that the scene doesn't stop between two shots. */
    warmNext() {
        const next = this.scene.shots[this.index + 1];
        if (!next) return;
        this.warm = this.doc.createElement("img");
        loadPicture(this.warm, next.picture.sources);
        if (this.voice.audible()) next.lines.forEach(({ voiceId }) => this.voice.seconds(voiceId));
    }

    tick(seconds) {
        if (!this.plan || this.paused || this.done) return;
        this.time += seconds;
        if (this.time >= this.plan.duration) {
            this.next();
            return;
        }
        this.sync();
    }

    /** Put voice, text and picture where `time` says. */
    sync() {
        const { plan, time } = this;
        const clip = plan.clips.find(({ start, end }) => time >= start && time < end) ?? null;
        if (clip !== this.clip && !this.paused) {
            // The one before ends by itself: its last breath may be a moment behind the clock
            if (clip) this.voice.play(clip.voiceId, time - clip.start);
            this.clip = clip;
        }
        const { index, progress } = cueAt(plan.cues, time);
        if (index !== this.cue) {
            this.cue = index;
            this.lineEls.forEach((node, i) => node.classList.toggle("is-now", i === index));
            this.showText();
            // What the voice says needn't be read out a second time
            const cue = plan.cues[index];
            this.heard.textContent = cue && !cue.spoken ? [cue.speaker, cue.text].filter(Boolean).join(": ") : "";
            this.layer.pages?.forEach((page, i) => page.classList.toggle("is-shown", i <= Math.max(0, index)));
        }
        this.steps[this.index].style.width = `${100 * time / plan.duration}%`;
        if (!this.still && index >= 0 && this.form === "pictures") {
            const line = this.lineEls[index];
            const reading = line.offsetTop + line.offsetHeight * progress;
            this.linesEl.style.transform = `translateY(${(this.textEl.clientHeight * 0.58 - reading).toFixed(1)}px)`;
        } else if (!this.still && index < 0) {
            this.linesEl.style.transform = `translateY(${this.textEl.clientHeight * 0.58}px)`;
        }
        this.draw();
    }

    draw() {
        const { layer, still, frameSize } = this;
        if (!layer?.source || !frameSize) return;
        const progress = this.plan ? this.time / this.plan.duration : 0;
        const box = aimCamera({
            view: layer.source.view, pan: this.shot.picture.pan, aspect: PICTURE_ASPECT,
            width: frameSize.width, height: frameSize.height, progress, still
        });
        layer.image.style.width = `${frameSize.width / layer.source.view.w * 1.2}px`;
        layer.image.style.height = "auto";
        const scale = box.width / (frameSize.width / layer.source.view.w * 1.2);
        layer.image.style.transform = `translate(${box.left.toFixed(2)}px, ${box.top.toFixed(2)}px) scale(${scale.toFixed(5)})`;
        // Nearer things pass faster
        const way = still ? 0 : (progress - 0.5) * (this.shot.picture.pan[1] > this.shot.picture.pan[0] ? -1 : 1);
        layer.dust.style.transform = `translate(${(way * 9).toFixed(2)}%, ${(way * -4).toFixed(2)}%)`;
        if (layer.overlay) layer.overlay.style.transform = `translate(${(way * 1.6).toFixed(2)}%, 0) scale(1.02)`;
    }

    showText() {
        const cue = this.plan?.cues[Math.max(0, this.cue)];
        this.textEl.style.visibility = this.captions || (cue && !cue.spoken) ? "" : "hidden";
        const face = this.faces.get(this.plan?.cues[this.cue]?.portrait);
        const shown = Boolean(face?.isReady) && this.textEl.style.visibility === "";
        this.faceEl.classList.toggle("is-shown", shown);
        if (shown && this.faceEl.firstChild !== face) this.faceEl.replaceChildren(face);
    }

    resize() {
        const { root, layer } = this;
        if (!layer) return;
        const width = root.clientWidth || this.doc.defaultView.innerWidth;
        const height = root.clientHeight || this.doc.defaultView.innerHeight;
        const videos = layer.playsVideo;
        root.dataset.form = videos ? "videos" : "pictures";
        const upright = height > width && !videos;
        root.classList.toggle("is-upright", upright);
        root.classList.toggle("is-low", !upright && height < 520);
        root.classList.toggle("is-paged", this.still || videos);
        const stageHeight = upright ? this.stage.clientHeight || height * 0.54 : height;
        const view = (layer.source ?? this.shot.picture.sources[0]).view;
        const { beside, ...size } = frameFor(view, PICTURE_ASPECT, width, stageHeight);
        this.frameSize = size;
        root.classList.toggle("is-beside", beside);
        layer.root.classList.toggle("is-beside", beside);
        root.style.setProperty("--frame-width", `${size.width}px`);
        layer.frame.style.width = `${size.width}px`;
        layer.frame.style.height = `${size.height}px`;
        if (this.plan) this.sync();
        else this.draw();
    }

    back() {
        // Back to the start of this shot first, like any player
        this.open(this.time > 3 || this.index === 0 ? this.index : this.index - 1);
    }

    next() {
        if (this.index + 1 < this.scene.shots.length) this.open(this.index + 1);
        else this.finish("ended");
    }

    togglePause() {
        this.setPaused(!this.paused);
    }

    setPaused(paused) {
        if (this.paused === paused || this.done) return;
        this.paused = paused;
        this.pauseBtn.textContent = paused ? "Play" : "Pause";
        const { video } = this.layer ?? {};
        if (paused) {
            this.hush();
            video?.pause();
        } else {
            video?.play()?.catch(() => {});
            if (this.plan) this.sync();
        }
    }

    toggleCaptions() {
        this.captions = !this.captions;
        this.captionsBtn.setAttribute("aria-pressed", String(this.captions));
        this.showText();
        this.onCaptions(this.captions);
    }

    hush() {
        this.voice.stop();
        this.clip = null;
    }

    finish(reason) {
        if (this.done) return;
        this.done = true;
        this.hush();
        this.onDone(reason);
    }

    drop(layer) {
        layer.gone = true;
        this.layers.delete(layer);
        this.unloadVideo(layer);
        layer.image.onload = layer.image.onerror = null;
        layer.image.removeAttribute("src");
        layer.behind.style.backgroundImage = "";
        layer.root.remove();
    }

    /** Ends the scene and gives back pictures, videos and voices. */
    destroy() {
        this.done = true;
        this.turn++;
        cancelAnimationFrame(this.frameRequest);
        this.doc.removeEventListener("keydown", this.onKey, true);
        this.doc.removeEventListener("visibilitychange", this.onVisibility);
        this.voice.stop();
        this.voice.release();
        this.warm?.removeAttribute("src");
        this.warm = null;
        for (const layer of this.layers) this.drop(layer);
        this.layer = null;
        for (const image of this.faces.values()) image.removeAttribute("src");
        this.faces.clear();
        this.root.remove();
    }
}
