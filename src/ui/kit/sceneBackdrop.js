/**
 * Painted scene behind a full-screen menu. Both pictures fill the window at any
 * shape; their lights stay on the same spot of the picture and hold still with
 * reduced motion.
 *
 * "crater": the night the Blueglass fell beside Marsa Zarqa (storyboard 1.1).
 * "valley": the coal plant and Geneva's tower in the Alps.
 */

import { el } from "./controls.js";

const STYLE_ID = "scene-backdrop-styles";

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
.scene-picture {
    position: absolute;
    width: max(100cqw, 177.78cqh);
    aspect-ratio: 16 / 9;
    background: center / cover;
}
.scene-picture--crater { background-image: url("./assets/title-crater.webp"); }
.scene-picture--valley { background-image: url("./assets/title-valley.png"); }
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

/** @param {"crater"|"valley"} scene */
export function sceneBackdrop(scene, doc = document) {
    if (!doc.getElementById(STYLE_ID)) {
        const style = doc.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        doc.head.appendChild(style);
    }
    return el("div", { class: "scene-backdrop", "aria-hidden": "true" },
        el("div", { class: `scene-picture scene-picture--${scene}` },
            scene === "valley" ? el("div", { class: "scene-beam" }) : null));
}
