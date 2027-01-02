/**
 * How a menu comes onto the screen: first the scene behind it, then its parts
 * slide in and lock, each with the sound of metal (DS17).
 *
 * Clicks and keys work from the first moment that the parts move. Before that,
 * any click or key brings them in at once. With reduced motion the menu is
 * simply there.
 */

import { prefersReducedMotion } from "../../theme/css.js";
import { EASING } from "../../theme/motion.js";
import { el } from "./controls.js";

const STYLE_ID = "menu-arrival-styles";

const CSS = `
[data-arrival="waiting"] > :not(.scene-backdrop, .arrival-prompt) { opacity: 0; pointer-events: none; }
.arrival-prompt {
    position: absolute;
    inset: auto 0 12%;
    z-index: 2;
    text-align: center;
    font: 600 1.125rem/1.3 var(--font-display);
    letter-spacing: .18em;
    text-transform: uppercase;
    color: var(--hud-ink-primary);
    text-shadow: 0 2px 8px #000, 0 0 2px #000;
    pointer-events: none;
    animation: arrival-prompt 1.2s ease-in-out infinite alternate;
}
@keyframes arrival-prompt { from { opacity: .55; } to { opacity: 1; } }
`;

/** How each kind of part moves, and the sounds at its start and when it locks (`hit`, a share of `ms`). */
export const ARRIVALS = Object.freeze({
    // A heavy plate that drops from above the screen and bounces once
    plate: {
        ms: 460,
        hit: 0.56,
        landing: "ui-menu-slam",
        frames: [
            { transform: "translateY(-70vh)", easing: EASING.in },
            { transform: "none", offset: 0.56, easing: "ease-out" },
            { transform: "translateY(-7px)", offset: 0.74, easing: "ease-in" },
            { transform: "none" }
        ]
    },
    // A panel that runs up on rails until it meets its stop
    panel: {
        ms: 380,
        hit: 0.82,
        starting: "ui-menu-rail",
        landing: "ui-menu-clamp",
        frames: [
            { transform: "translateY(70vh)", easing: EASING["in-out"] },
            { transform: "translateY(-5px)", offset: 0.82 },
            { transform: "none" }
        ]
    },
    // A part of the panel that slides in like a bolt
    bolt: {
        ms: 150,
        hit: 0.8,
        landing: "ui-menu-bolt",
        frames: [
            { transform: "translateX(-2.5rem)", opacity: 0, easing: EASING.in },
            { transform: "translateX(3px)", opacity: 1, offset: 0.8 },
            { transform: "none", opacity: 1 }
        ]
    }
});

/** How long after a part starts the next one does. */
const NEXT_MS = Object.freeze({ plate: 240, panel: 330, bolt: 65 });

/** When each part starts and which sound comes when: `[{ part, kind, at }]` and `[{ id, at }]` in ms. */
export function planArrival(parts) {
    const moves = [];
    const sounds = [];
    let at = 0;
    for (const [part, kind] of parts) {
        const { ms, hit, starting, landing } = ARRIVALS[kind];
        moves.push({ part, kind, at });
        if (starting) sounds.push({ id: starting, at });
        sounds.push({ id: landing, at: Math.round(at + ms * hit) });
        at += NEXT_MS[kind];
    }
    return { moves, sounds };
}

/** Whether menus stand still, as the game's setting or the computer says. */
export function menusStandStill(doc = document) {
    return doc.documentElement.dataset.motion === "reduced" || prefersReducedMotion(doc.defaultView);
}

const swallow = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
};

/**
 * Brings a shown screen in. `getParts` gives its `[element, kind]` pairs when
 * they start to move. They wait for `scene` (a promise) and for the sounds to be
 * made, but no longer than `patience` ms, and then `lead` ms more, so the scene
 * is seen first.
 *
 * Browsers keep a page silent until the first click or key. While that is so,
 * and if `ask` is set, the screen asks for one and waits up to `ask` ms.
 * @returns {() => void} stops it, when the screen goes away
 */
export function bringIn(root, getParts, { sound = null, scene = null, patience = 0, lead = 0, ask = 0 } = {}) {
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    if (menusStandStill(doc) || typeof root.animate !== "function") return () => {};
    if (!doc.getElementById(STYLE_ID)) doc.head.append(el("style", { id: STYLE_ID }, CSS));

    const timers = new Set();
    const after = (ms, run) => {
        const timer = setTimeout(() => {
            timers.delete(timer);
            run();
        }, ms);
        timers.add(timer);
    };
    const focused = doc.activeElement;
    let prompt = null;
    let waiting = true;

    const stopWaiting = () => {
        waiting = false;
        win.removeEventListener("keydown", onKey, true);
        root.removeEventListener("click", onClick, true);
        prompt?.remove();
        delete root.dataset.arrival;
    };
    const start = () => {
        if (!waiting) return;
        stopWaiting();
        const { moves, sounds } = planArrival(getParts());
        for (const { part, kind, at } of moves) {
            const { frames, ms } = ARRIVALS[kind];
            part.animate(frames, { duration: ms, delay: at, fill: "backwards" });
        }
        for (const { id, at } of sounds) after(at, () => sound?.play(id));
    };
    const onClick = (event) => {
        swallow(event);
        sound?.unlock();
        focused?.focus(); // the press of the mouse took it away
        start();
    };
    const onKey = (event) => {
        if (event.ctrlKey || event.altKey || event.metaKey || event.key === "Shift") return;
        swallow(event);
        start();
    };

    if (!patience && !lead) {
        start();
    } else {
        root.dataset.arrival = "waiting";
        win.addEventListener("keydown", onKey, true);
        root.addEventListener("click", onClick, true);
        if (ask && sound?.isWaitingForPlayer()) {
            prompt = el("p", { class: "arrival-prompt" }, "Click or press any key");
            root.append(prompt);
            after(ask, start);
        } else {
            let seen = false;
            const sceneIsThere = () => {
                if (seen || !waiting) return;
                seen = true;
                after(lead, start);
            };
            Promise.all([scene, sound?.buttonsMade]).then(sceneIsThere);
            after(patience, sceneIsThere);
        }
    }
    return () => {
        if (waiting) stopWaiting();
        for (const timer of timers) clearTimeout(timer);
        timers.clear();
    };
}
