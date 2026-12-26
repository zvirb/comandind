import { TEAM_COLORS } from "../../theme/index.js";
import { button, dropdown, el, panel, slider, tabs, toggle } from "../../ui/kit/controls.js";
import { drawBuilding } from "./blockouts.js";
import { hudScreen, mock } from "./hudSection.js";
import { drawCrystals } from "./terrainArt.js";
import { art, figure } from "./helpers.js";

const [W, H] = [1280, 720];
const pick = (label, ...names) => dropdown({ label, options: names.map((n) => ({ id: n, label: n })) });
const field = (label, node) => [el("span", {}, label), node];
const heading = (text, cls = "font-display-lg") => el("h2", { class: cls }, text);

/** Dusk horizon with one silhouette per faction and a crystal ridge (DS23). */
function backdrop() {
    return art(W, H, (ctx) => {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#1b242d");
        sky.addColorStop(0.62, "#46525a");
        sky.addColorStop(0.63, "#343a33");
        sky.addColorStop(1, "#171b18");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 0.75;
        for (const [x, faction, y] of [[110, "factionA", 330], [295, "factionB", 372], [960, "factionC", 330]]) drawBuilding(ctx, x, y, "hq", 3, 3, faction, { black: true });
        ctx.globalAlpha = 1;
        for (let i = 0; i < 9; i++) drawCrystals(ctx, 90 + i * 34, 590 + (i % 3) * 18, false, 1, i + 1);
        const v = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 760);
        v.addColorStop(0, "rgba(11, 13, 16, 0.25)");
        v.addColorStop(1, "rgba(11, 13, 16, 0.85)");
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, W, H);
    }, "art world-art");
}

const screen = (...children) => el("div", { class: "mock__screen", style: `width:${W}px;height:${H}px` }, ...children);
const centred = (width, ...children) => { const p = panel(null, ...children); p.style.width = width; return p; };

const mainMenu = () => screen(backdrop(), el("div", { class: "screen", style: "background:none" }, el("div", { style: "display:grid;gap:1.5rem;justify-items:center" },
    el("div", { class: "wordmark" }, el("b", {}, "COMMAND"), el("span", {}, "& INDEPENDENT THOUGHT")),
    centred("22rem", el("div", { class: "screen__stack" }, button({ label: "Skirmish", kind: "primary", wide: true }), ...["Multiplayer", "Map editor", "Tutorial", "Settings", "Credits and licences"].map((label) => button({ label, wide: true })))))));

function playerRow(i, name, faction, team) {
    const color = TEAM_COLORS[i];
    return el("tr", {}, el("td", {}, el("span", { class: "ui-badge", style: `background:${color.base};color:var(--color-void)` }, String(i + 1))), el("td", {}, name), el("td", {}, faction), el("td", {}, team));
}

const preview = () => art(260, 180, (ctx) => {
    ctx.fillStyle = "#5A6648";
    ctx.fillRect(0, 0, 260, 180);
    for (const [x, y, s] of [[70, 60, 1], [190, 120, 2], [130, 95, 3]]) drawCrystals(ctx, x, y, s === 3, 1, s);
    for (const [i, x, y] of [[1, 30, 150], [2, 230, 30], [3, 30, 30], [4, 230, 150]]) { ctx.fillStyle = TEAM_COLORS[i - 1].base; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); ctx.fillStyle = "#0B0D10"; ctx.font = "600 13px 'IBM Plex Mono'"; ctx.fillText(i, x - 4, y + 5); }
});

const setup = () => screen(backdrop(), el("div", { class: "screen" }, centred("66rem", heading("Skirmish setup"), el("div", { class: "gallery__row", style: "flex-wrap:nowrap" },
    el("div", { style: "flex:1" }, el("table", { style: "width:100%" }, el("tr", {}, ["", "Player", "Faction", "Team"].map((t) => el("th", {}, t))),
        playerRow(0, "You", pick("Faction", "UN Containment Command"), pick("Team", "1")), playerRow(1, pick("AI level", "Hard AI"), pick("Faction", "Random"), pick("Team", "2")), playerRow(2, pick("AI level", "Normal AI"), pick("Faction", "Geneva Energetics Commission"), pick("Team", "2")), playerRow(3, pick("AI level", "Open slot"), "", ""))),
    el("div", { style: "width:20rem" }, preview(), el("div", { class: "screen__fields", style: "grid-template-columns:6rem 1fr;margin-top:1rem" },
        ...field("Map", pick("Map", "Four corners")), ...field("Win by", pick("Win by", "Destroy all buildings")), ...field("Speed", pick("Speed", "Medium"))), toggle({ label: "Superweapons", on: true }))),
el("div", { class: "screen__actions" }, button({ label: "Back" }), button({ label: "Start match", kind: "primary" })))));

const lobby = () => screen(backdrop(), el("div", { class: "screen" }, centred("60rem", heading("Lobby"),
    el("div", { class: "gallery__row gallery__row--mid", style: "margin-bottom:1rem" }, el("span", {}, "Lobby code"), el("span", { class: "font-counter-lg ui-badge", style: "font-size:1.5rem;padding:0.5rem 1rem" }, "K7QM4"), button({ label: "Copy code" })),
    el("table", { style: "width:100%" }, el("tr", {}, ["", "Player", "Faction", "Status"].map((t) => el("th", {}, t))), playerRow(0, "You (host)", pick("Faction", "UN Containment Command"), "Ready"), playerRow(1, "Guest 27", "Non-Aligned Liberation Front", "Ready"), playerRow(2, "Guest 41", "Geneva Energetics Commission", "Choosing"), playerRow(3, "Open", "", "Waiting")),
    el("p", { style: "margin-top:1rem;color:var(--hud-ink-secondary)" }, "The match can start when everyone is ready."),
    el("div", { class: "screen__actions" }, button({ label: "Leave lobby" }), button({ label: "Start match", kind: "primary", disabled: true })))));

const settings = () => screen(backdrop(), el("div", { class: "screen" }, centred("52rem", heading("Settings"),
    tabs({ label: "Settings", items: ["Controls", "Hotkeys", "Sound", "Display", "Accessibility", "Advisor"].map((l) => ({ id: l, label: l })), selected: "Accessibility" }),
    el("div", { class: "screen__fields", style: "margin-top:1.25rem" }, ...field("Interface size", pick("Interface size", "100%")), ...field("Colour vision", pick("Colour vision", "Full colour")), ...field("Health bars", pick("Health bars", "Selected and damaged")), ...field("Motion", toggle({ label: "Reduce motion" })), ...field("Contrast", toggle({ label: "Shapes on every player colour", on: true })), ...field("Camera shake", slider({ label: "Strength", value: 50 }))),
    el("div", { class: "screen__actions" }, button({ label: "Reset this page" }), button({ label: "Done", kind: "primary" })))));

const loading = () => screen(backdrop(), el("div", { class: "screen" }, el("div", { style: "width:34rem;display:grid;gap:1rem" }, heading("Four corners"), el("p", {}, "4 players, medium speed, destroy all buildings"),
    el("div", { class: "ui-gauge", style: "height:1rem;--gauge:var(--hud-accent)" }, el("i", { style: "width:64%" })), el("div", { style: "display:flex;justify-content:space-between" }, el("span", {}, "Building the map"), el("span", { class: "font-counter-sm" }, "64%")),
    el("p", { style: "color:var(--hud-ink-secondary)" }, "Tip: hold Shift while you click to give a unit several stops."))));

const pause = (view) => { const s = hudScreen(W, H, view); s.append(el("div", { class: "screen", style: "z-index:40" }, centred("20rem", heading("Paused"), el("div", { class: "screen__stack" }, button({ label: "Resume", kind: "primary", wide: true }), button({ label: "Settings", wide: true }), button({ label: "Restart", wide: true }), button({ label: "Surrender", kind: "danger", wide: true }))))); return s; };

function resultsChart() {
    return art(560, 150, (ctx) => {
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        for (let y = 10; y < 150; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(560, y); ctx.stroke(); }
        [[0, [10, 22, 35, 52, 60, 82, 110, 128]], [1, [12, 28, 44, 50, 58, 52, 34, 6]]].forEach(([team, values]) => {
            ctx.strokeStyle = TEAM_COLORS[team].base;
            ctx.lineWidth = 3;
            ctx.setLineDash(team ? [8, 5] : []);
            ctx.beginPath();
            values.forEach((v, i) => (i ? ctx.lineTo(i * 80, 145 - v) : ctx.moveTo(0, 145 - v)));
            ctx.stroke();
        });
    });
}

const results = () => screen(backdrop(), el("div", { class: "screen" }, centred("52rem", el("h2", { class: "font-display-xl", style: "color:var(--hud-accent)" }, "Victory"), el("p", { class: "font-counter-sm" }, "Four corners, 24:16"),
    el("table", { style: "width:100%;margin:1rem 0" }, el("tr", {}, ["", "Player", "Built", "Lost", "Destroyed", "Crystal"].map((t) => el("th", {}, t))),
        [["You", "64", "31", "48", "38,400"], ["Hard AI", "57", "57", "31", "29,150"]].map((r, i) => el("tr", {}, el("td", {}, el("span", { class: "ui-badge", style: `background:${TEAM_COLORS[i].base};color:var(--color-void)` }, String(i + 1))), r.map((v, k) => el("td", { class: k ? "font-counter-sm" : "" }, v))))),
    el("p", { class: "font-caption" }, "Army value over the match. You solid, Hard AI dashed."), resultsChart(),
    el("div", { class: "screen__actions" }, button({ label: "Main menu" }), button({ label: "Play again", kind: "primary" })))));

/** Which screen leads where. Boxes are [name, x, y]. */
const FLOW = {
    boxes: [["Main menu", 20, 130], ["Skirmish setup", 230, 40], ["Lobby", 230, 130], ["Settings", 230, 220], ["Loading", 440, 85], ["Match", 650, 85], ["Paused", 650, 220], ["Results", 860, 85]],
    lines: ["M160 145 H195 V65 H230", "M160 155 H230", "M160 165 H195 V245 H230", "M370 65 H405 V105 H440", "M370 155 H405 V115 H440", "M580 110 H650", "M790 110 H860", "M710 135 V220", "M730 220 V135", "M650 245 H370", "M930 85 V15 H90 V130"],
    notes: [["Leave match or Main menu", 510, 10], ["Esc", 752, 180], ["Settings also opens from Paused", 510, 262]]
};

function flow() {
    const holder = el("div", { class: "flow" });
    holder.innerHTML = "<svg viewBox=\"0 0 1020 285\" role=\"img\" aria-label=\"Screen flow\"><defs><marker id=\"arrow\" viewBox=\"0 0 8 8\" refX=\"7\" refY=\"4\" markerWidth=\"8\" markerHeight=\"8\" orient=\"auto-start-reverse\"><path d=\"M0 0L8 4L0 8z\" style=\"fill:var(--hud-ink-secondary);stroke:none\"/></marker></defs>"
        + FLOW.lines.map((d) => `<path d="${d}" marker-end="url(#arrow)"/>`).join("")
        + FLOW.boxes.map(([name, x, y]) => `<rect x="${x}" y="${y}" width="140" height="50" rx="2"/><text x="${x + 70}" y="${y + 30}">${name.toUpperCase()}</text>`).join("")
        + FLOW.notes.map(([text, x, y]) => `<text class="note" x="${x}" y="${y}">${text}</text>`).join("") + "</svg>";
    return holder;
}

function screens(body, view) {
    body.append(flow(), ...[["Main menu", mainMenu], ["Skirmish setup", setup], ["Lobby", lobby], ["Settings", settings], ["Loading", loading], ["Paused", pause], ["Results", results]]
        .map(([name, make]) => figure(mock(make(view), W, H, Math.min(960, view.maxWidth)), name)));
}

export const sections = { screens: { title: "Screens", row: "DS21", render: screens } };
