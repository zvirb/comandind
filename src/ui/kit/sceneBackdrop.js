/**
 * Scene behind a full-screen menu: a silent video, or its painted picture where
 * the video doesn't play, takes too long, or isn't wanted (reduced motion, or a
 * browser set to save data). Both fill the window at any shape; the lights of
 * the picture stay on the same spot of it.
 *
 * "crater": the night the Blueglass fell beside Marsa Zarqa (storyboard 1.1).
 * "valley": a night convoy with Blueglass above a harbour; its picture is the
 * coal plant and Geneva's tower in the Alps.
 */

import { el } from "./controls.js";
import { menusStandStill } from "./menuArrival.js";

const STYLE_ID = "scene-backdrop-styles";
const VIDEOS = Object.freeze({ crater: "crater", valley: "convoy" });
/** How long the video may take to start before the picture takes its place. */
export const VIDEO_PATIENCE_MS = 3000;

const CSS = `
.scene-backdrop {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    display: grid;
    place-items: center;
    container-type: size;
}
.scene-backdrop::after {
    content: "";
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at center, #10171c55, transparent 55%, #060b1299);
}
.scene-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity var(--duration-slow) var(--ease-out);
}
.scene-video.is-playing { opacity: 1; }
.scene-picture {
    position: absolute;
    width: max(100cqw, 177.78cqh);
    aspect-ratio: 16 / 9;
    background: center / cover;
}
.scene-picture--crater { background-image: url("./assets/title-crater.webp"); }
.scene-picture--valley { background-image: url("./assets/title-valley.webp"); }
.scene-picture::after {
    content: "";
    position: absolute;
    inset: 0;
    animation: blueglass-pulse 6s ease-in-out infinite alternate;
}
.scene-picture--crater::after { background: radial-gradient(ellipse 20% 30% at 67% 42%, #4cd8ff4d, transparent); }
.scene-picture--valley::after { background: radial-gradient(ellipse 16% 18% at 10% 76%, #4cb8ff70, transparent); }
.scene-beam {
    position: absolute;
    top: 16%;
    right: 10.8%;
    width: 32%;
    height: 16%;
    transform-origin: right center;
    background: linear-gradient(90deg, transparent, #c9edff52);
    clip-path: polygon(0 0, 100% 49%, 100% 51%, 0 100%);
    animation: valley-sweep 19s ease-in-out infinite alternate;
}
@keyframes blueglass-pulse { from { opacity: .12; } to { opacity: .85; } }
@keyframes valley-sweep { from { transform: rotate(-12deg); } to { transform: rotate(17deg); } }
[data-motion="reduced"] .scene-picture::after, [data-motion="reduced"] .scene-beam { animation: none; }
@media (prefers-reduced-motion: reduce) {
    .scene-picture::after, .scene-beam { animation: none; }
}
`;

const warmed = new Map(); // scene -> a video that loads before its screen opens

/** The video of a scene in a format this browser plays, or null where the picture is better. */
function createVideo(scene, doc) {
    if (menusStandStill(doc) || doc.defaultView.navigator.connection?.saveData) return null;
    const video = doc.createElement("video");
    const format = [["webm", 'video/webm; codecs="vp9"'], ["mp4", 'video/mp4; codecs="avc1.640028"']]
        .find(([, type]) => video.canPlayType(type));
    if (!format) return null;
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: "auto", className: "scene-video" });
    video.src = `./assets/video/${VIDEOS[scene]}.${format[0]}`;
    return video;
}

/** Start to load the video of a scene that is likely to come next. */
export function warmScene(scene, doc = document) {
    if (!warmed.has(scene)) warmed.set(scene, createVideo(scene, doc));
}

/**
 * @param {"crater"|"valley"} scene
 * @returns {HTMLElement} with `ready`, a promise kept once the video runs or the picture is in its place
 */
export function sceneBackdrop(scene, doc = document) {
    if (!doc.getElementById(STYLE_ID)) {
        const style = doc.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        doc.head.appendChild(style);
    }
    const root = el("div", { class: "scene-backdrop", "aria-hidden": "true" });
    const showPicture = () => root.replaceChildren(
        el("div", { class: `scene-picture scene-picture--${scene}` },
            scene === "valley" ? el("div", { class: "scene-beam" }) : null));

    // The setting may have changed since the video was warmed
    const video = (!menusStandStill(doc) && warmed.get(scene)) || createVideo(scene, doc);
    warmed.delete(scene);
    if (!video) {
        showPicture();
        root.ready = Promise.resolve();
        return root;
    }
    root.append(video);
    root.ready = new Promise((resolve) => {
        let settled = false;
        const settle = (plays) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (plays) {
                video.classList.add("is-playing");
            } else {
                video.removeAttribute("src");
                video.load(); // ends the download
                showPicture();
            }
            resolve();
        };
        const timer = setTimeout(() => settle(false), VIDEO_PATIENCE_MS);
        video.addEventListener("playing", () => settle(true), { once: true });
        video.addEventListener("error", () => settle(false), { once: true });
        // A video only plays inside the page, and the screen is put there after this returns
        queueMicrotask(() => {
            if (video.error) settle(false);
            else video.play().catch(() => settle(false));
        });
    });
    return root;
}
