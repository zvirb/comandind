/**
 * Component gallery, opened with `?debug=ui` (DS25). Shows every design system
 * component in every state, drawn by the same code the game uses. One section
 * alone: `?debug=ui&section=hud`. The docs site draws single sections with mountSection().
 */
import "pixi.js/unsafe-eval"; // the page forbids eval, as in src/index.js
import "../../ui/kit/kit.css";
import "./gallery.css";
import { FACTION_SKINS, UI_SCALES, applyTheme, installTheme, prefersReducedMotion } from "../../theme/index.js";
import { button, el, toggle } from "../../ui/kit/controls.js";
import * as foundations from "./foundations.js";
import * as interfaceSections from "./interfaceSections.js";
import * as hud from "./hudSection.js";
import * as screens from "./screensSection.js";
import * as world from "./worldSection.js";
import * as buildings from "./buildingsSection.js";
import * as terrain from "./terrainSection.js";
import * as effects from "./effectsSection.js";
import * as sounds from "./soundsSection.js";
import * as storyboards from "./storyboardsSection.js";
import * as characters from "./charactersSection.js";

/** Section id -> { title, row, render(view) }. The docs pages name these ids. */
export const SECTIONS = Object.freeze({
    ...foundations.sections, ...interfaceSections.sections, ...hud.sections, ...world.sections,
    ...buildings.sections, ...terrain.sections, ...effects.sections, ...sounds.sections, ...storyboards.sections, ...characters.sections, ...screens.sections
});

const VISION = { off: "Full colour", deuteranopia: "Deuteranopia", protanopia: "Protanopia", tritanopia: "Tritanopia", grey: "Greyscale" };
// Colour-vision simulation matrices (Machado et al. 2009, full severity); grey is relative luminance.
const MATRICES = {
    deuteranopia: "0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0",
    protanopia: "0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0",
    tritanopia: "1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0",
    grey: "0.213 0.715 0.072 0 0  0.213 0.715 0.072 0 0  0.213 0.715 0.072 0 0  0 0 0 1 0"
};

export function readOptions(search = window.location.search) {
    const query = new URLSearchParams(search);
    const scale = Number(query.get("scale")) || 1;
    return {
        section: SECTIONS[query.get("section")] ? query.get("section") : null,
        faction: FACTION_SKINS[query.get("faction")] ? query.get("faction") : "factionA",
        scale: UI_SCALES.includes(scale) ? scale : 1,
        vision: VISION[query.get("vision")] ? query.get("vision") : "off",
        reducedMotion: query.has("still") || prefersReducedMotion(),
        bare: query.get("bare") === "1",
        maxWidth: Infinity
    };
}

function visionFilters() {
    const holder = el("div", { "aria-hidden": "true", style: "position:absolute;width:0;height:0" });
    holder.innerHTML = `<svg width="0" height="0">${Object.entries(MATRICES).map(([id, values]) =>
        `<filter id="vision-${id}" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="${values}"/></filter>`).join("")}</svg>`;
    return holder;
}

/** Theme and fonts have to be there before anything is drawn on a canvas. */
async function prepare() {
    installTheme();
    await Promise.all([...document.fonts].map((font) => font.load())).catch(() => {});
}

/** Draw one section inside another page, such as the docs site. */
export async function mountSection(container, id, options = {}) {
    if (!SECTIONS[id]) throw new Error(`Unknown gallery section: ${id}`);
    const style = getComputedStyle(container);
    const maxWidth = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const view = { ...readOptions(""), maxWidth, ...options };
    await prepare();
    applyTheme({ faction: view.faction, scale: view.scale, reducedMotion: view.reducedMotion });
    container.classList.add("ui", "gallery");
    const body = el("div", { class: "gallery__body" });
    container.replaceChildren(body);
    return SECTIONS[id].render(body, view);
}

/** Replace the page with the gallery. */
export async function openGallery(root = document.body) {
    const view = readOptions();
    await prepare();
    document.title = "Component gallery - Command and Independent Thought";

    const main = el("main", { class: "gallery__main" });
    let stops = [];

    const render = () => {
        stops.forEach((stop) => stop());
        stops = [];
        applyTheme({ faction: view.faction, scale: view.scale, reducedMotion: view.reducedMotion });
        main.style.filter = view.vision === "off" ? "" : `url(#vision-${view.vision})`;
        const ids = view.section ? [view.section] : Object.keys(SECTIONS);
        main.replaceChildren(...ids.map((id) => {
            const { title, row, render: draw } = SECTIONS[id];
            const body = el("div", { class: "gallery__body" });
            const stop = draw(body, view);
            if (typeof stop === "function") stops.push(stop);
            return el("section", { id, class: "gallery__section" },
                view.bare ? null : el("h2", { class: "font-display-lg" }, title, el("span", { class: "ui-badge" }, row)), body);
        }));
    };

    const choice = (key, options) => {
        const buttons = options.map(([value, label]) => button({
            label, pressed: view[key] === value,
            onClick: () => {
                view[key] = value;
                buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === value)));
                render();
            }
        }));
        return el("div", { class: "gallery__choice", role: "group" }, buttons);
    };

    const bar = el("header", { class: "gallery__bar" },
        el("h1", { class: "font-heading" }, "Component gallery"),
        choice("faction", [["factionA", "UNCC"], ["factionB", "NALF"], ["factionC", "GEC"]]),
        choice("scale", UI_SCALES.map((s) => [s, `${s * 100}%`])),
        choice("vision", Object.entries(VISION)),
        toggle({ label: "Reduced motion", on: view.reducedMotion, onChange: (on) => { view.reducedMotion = on; render(); } }));

    const nav = el("nav", { class: "gallery__nav", "aria-label": "Sections" },
        Object.entries(SECTIONS).map(([id, s]) => el("a", { href: `#${id}` }, s.title)));

    root.className = `ui gallery${view.bare ? " gallery--bare" : ""}`;
    root.replaceChildren(visionFilters(), ...(view.bare ? [main] : [bar, el("div", { class: "gallery__columns" }, view.section ? null : nav, main)]));
    render();
    document.documentElement.dataset.galleryReady = "true";
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
}
