import { BUILD_TABS, DURATION, EASING, buildingMotion } from "../../theme/index.js";
import { button, dropdown, el, panel, slider, tabs, toggle } from "../../ui/kit/controls.js";
import { cameo } from "../../ui/kit/cameo.js";
import { cameoArt } from "./cameoArt.js";
import { figure, row } from "./helpers.js";

const line = (label, ...nodes) => el("div", { class: "gallery__row gallery__row--mid" }, el("span", { class: "gallery__label" }, label), ...nodes);

function controls(body) {
    const states = [[undefined, "Normal"], ["hover", "Hover"], ["pressed", "Pressed"], ["focus", "Focus"]];
    const kinds = [["primary", "Start match"], ["secondary", "Settings"], ["danger", "Surrender"]];
    const open = dropdown({ label: "Map size", options: [{ id: "s", label: "2 players" }, { id: "m", label: "4 players" }, { id: "l", label: "8 players" }], selected: "m" });
    body.append(panel("Buttons",
        el("table", {}, el("tr", {}, el("th", {}, ""), states.map(([, n]) => el("th", {}, n)), el("th", {}, "Disabled")),
            kinds.map(([kind, label]) => el("tr", {}, el("th", {}, kind),
                states.map(([state]) => el("td", {}, button({ label, kind, state }))), el("td", {}, button({ label, kind, disabled: true }))))),
        line("icon", ...["repair", "sell", "power", "deploy"].map((id) => button({ label: id, iconId: id, iconOnly: true })), button({ label: "Repair mode", iconId: "repair", iconOnly: true, pressed: true })),
        line("icon + label", button({ label: "Deploy", iconId: "deploy" }), button({ label: "Repair on", iconId: "repair", pressed: true }))),
    row(panel("Tabs", el("div", { style: "width:14rem" }, tabs({ label: "Build", items: BUILD_TABS.map((t) => ({ ...t, ready: t.id === "infantry" })), selected: "vehicle" }))),
        panel("Toggles", el("div", { class: "screen__stack" }, toggle({ label: "Superweapons", on: true }), toggle({ label: "Edge scroll" }), toggle({ label: "Not available", disabled: true }))),
        panel("Sliders", el("div", { style: "width:16rem" }, slider({ label: "Music", value: 70 }), slider({ label: "Scroll speed", value: 100, min: 50, max: 200, step: 10 }), slider({ label: "Voices (muted)", value: 0, disabled: true }))),
        panel("Dropdown", el("div", { class: "screen__stack", style: "min-height:9.5rem;align-content:start" }, open, dropdown({ label: "Locked", options: [{ id: "x", label: "Not available" }], disabled: true })))));
    open.querySelector("button").click();
}

const TILES = [
    ["Available", { hotkey: "Q" }],
    ["Pointed at", { hotkey: "Q", hover: true }],
    ["In production", { hotkey: "Q", progress: 0.45, queue: 3 }],
    ["On hold", { hotkey: "Q", progress: 0.45, held: true }],
    ["Ready", { hotkey: "Q", ready: true }],
    ["Too expensive", { hotkey: "Q", credits: 200 }],
    ["Locked", { unlocked: false, needs: "radar" }],
    ["Low power", { hotkey: "Q", lowPower: true }],
    ["Slow production", { hotkey: "Q", progress: 0.45, lowPower: true }]
];

const RECIPE_SAMPLE = { food: 6, concrete: 8, steel: 26, diesel: 18, copper: 14, crystal: 3 };
const RECIPE_TILES = [
    ["All in stock", { stock: { food: 20, concrete: 20, steel: 40, diesel: 25, copper: 20, crystal: 10 }, otherStock: {} }],
    ["Some missing", { stock: { food: 6, concrete: 8, steel: 0, diesel: 18, copper: 4, crystal: 3 }, otherStock: { steel: 238 } }],
    ["All missing", { stock: { food: 0, concrete: 0, steel: 0, diesel: 0, copper: 0, crystal: 0 }, otherStock: { steel: 238 } }]
];

function cameos(body, { faction }) {
    for (const [size, width] of [["In the sidebar, 1280 wide", 4.3125], ["Twice the size", 8.625]]) {
        body.append(el("h3", { class: "font-heading" }, size), el("div", { class: "gallery__row", style: `--cameo-width:${width}rem` },
            TILES.map(([label, item]) => figure(cameo({ name: "Main battle tank", cost: 900, drawArt: cameoArt("main-tank", faction), ...item }), label))));
    }
    body.append(el("h3", { class: "font-heading" }, "Multi-resource recipes (UI54)"),
        el("div", { class: "gallery__row", style: "--cameo-width:7.25rem;align-items:start" },
            RECIPE_TILES.map(([label, item]) => figure(cameo({ name: "Main battle tank", cost: RECIPE_SAMPLE, showName: true, drawArt: cameoArt("main-tank", faction), ...item }), label))));
}

function motion(body, { reducedMotion }) {
    const tracks = [];
    const track = (name, ms, ease) => {
        const dot = el("i", { style: `transition:left ${reducedMotion ? 0 : ms}ms ${ease}` });
        const node = el("div", { class: "motion-track" }, dot);
        tracks.push(node);
        const entry = line(name, node, el("code", {}, `${ms} ms`));
        entry.classList.add("motion-row");
        return entry;
    };
    const world = [[1, 1], [2, 2], [3, 3]].map(([w, h]) => ({ w, h, ...buildingMotion(w, h) }));
    body.append(panel("Interface times", ...Object.entries(DURATION).map(([n, ms]) => track(n, ms, EASING.out))),
        panel("Easing, slowed to one second", ...Object.entries(EASING).map(([n, ease]) => track(n, 1000, ease))),
        panel("Building raise and sell", el("table", {}, el("tr", {}, ["Footprint", "Raise", "Sell"].map((t) => el("th", {}, t))),
            world.map((b) => el("tr", {}, el("td", {}, `${b.w} × ${b.h}`), el("td", {}, `${b.raise} ms`), el("td", {}, `${b.sell} ms`))))));
    const timer = setInterval(() => tracks.forEach((t) => t.classList.toggle("is-on")), 1500);
    return () => clearInterval(timer);
}

export const sections = {
    controls: { title: "Controls", row: "DS08", render: controls },
    cameos: { title: "Build tiles", row: "DS10", render: cameos },
    motion: { title: "Motion", row: "DS17", render: motion }
};
