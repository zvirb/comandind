import {
    BIOME_COLORS, CURSORS, FACTION_SKINS, ICONS, RADIUS, SHADOW, SIGNAL_COLORS, SPACE, STATUS_COLORS, TEAM_COLORS,
    TYPE_SCALE, WORLD_COLORS, contrast, cursorCss, cursorSvg
} from "../../theme/index.js";
import { el, icon } from "../../ui/kit/controls.js";
import { figure, row } from "./helpers.js";

const swatch = (name, css) => el("div", { class: "gallery__swatch" }, el("i", { style: `background:${css}` }), el("code", {}, name));
const swatches = (colors) => el("div", { class: "gallery__swatches" }, Object.entries(colors).map(([n, c]) => swatch(n, c)));

const SAMPLES = {
    "font-display-xl": "Victory", "font-display-lg": "Skirmish setup", "font-heading": "Main battle tank", "font-tab": "Base  Def  Inf  Veh  Air",
    "font-body": "Your harvester is under attack near the north field.", "font-caption": "Strong against light armour. Weak against aircraft.",
    "font-micro": "Q  F2  T3", "font-counter-lg": "12,800  +140 / -90  08:42", "font-counter-sm": "450/450  ×3  68%"
};

function colours(body, { faction }) {
    const skin = FACTION_SKINS[faction];
    body.append(
        el("h3", { class: "font-heading" }, "Faction skin"), swatches(skin),
        el("p", {}, `Primary text on panels ${contrast(skin["hud-ink-primary"], skin["hud-surface-elevated"]).toFixed(1)}:1, secondary ${contrast(skin["hud-ink-secondary"], skin["hud-surface-elevated"]).toFixed(1)}:1.`),
        el("h3", { class: "font-heading" }, "Teams"),
        el("div", { class: "gallery__swatches" }, TEAM_COLORS.map((t, i) => swatch(`${i + 1} ${t.name} (${t.shape})`, `linear-gradient(90deg, ${t.lit} 33%, ${t.base} 33% 66%, ${t.shadow} 66%)`))),
        el("h3", { class: "font-heading" }, "Status and signals"), swatches({ ...STATUS_COLORS, ...SIGNAL_COLORS, ...WORLD_COLORS }),
        el("h3", { class: "font-heading" }, "Biomes"),
        ...Object.entries(BIOME_COLORS).map(([biome, colors]) => el("div", { class: "gallery__row gallery__row--mid" }, el("span", { class: "gallery__label" }, biome), swatches(colors)))
    );
}

function type(body) {
    body.append(el("div", { class: "ui-panel" }, Object.keys(TYPE_SCALE).map((name) =>
        el("div", { class: "gallery__row gallery__row--mid", style: "margin:0.5rem 0" }, el("code", { class: "gallery__label", style: "min-width:9rem" }, name), el("span", { class: name, style: "white-space:pre" }, SAMPLES[name])))));
}

function spacing(body) {
    body.append(row(
        ...Object.entries(SPACE).map(([n, px]) => figure(el("div", { style: `width:${px}px;height:2.5rem;background:var(--hud-accent)` }), `space-${n} (${px})`))),
    row(...Object.entries(RADIUS).map(([n, v]) => figure(el("div", { style: `width:4rem;height:4rem;background:var(--hud-surface-elevated);border:2px solid var(--hud-bezel-trim);border-radius:${v}` }), `radius-${n}`)),
        ...Object.keys(SHADOW).map((n) => figure(el("div", { style: `width:4rem;height:4rem;margin:0 0.5rem;background:var(--hud-tab-active-bg);box-shadow:var(--shadow-${n})` }), `shadow-${n}`))));
}

function icons(body) {
    body.append(el("div", { class: "ui-panel" }, el("div", { class: "gallery__row" }, Object.keys(ICONS).map((id) => {
        const sizes = [16, 20, 24, 32].map((px) => {
            const node = icon(id);
            node.style.cssText = `width:${px}px;height:${px}px`;
            return node;
        });
        return figure(el("div", { class: "gallery__row gallery__row--mid", style: "gap:0.5rem;width:9rem" }, sizes), id);
    }))));
}

function cursors(body) {
    const grounds = ["#5A6648", "#9FA8B0", "#0B0D10"];
    body.append(el("p", {}, "Point at a tile to try its cursor. Each one is shown on temperate grass, snow and shroud."),
        el("div", { class: "gallery__row" }, Object.entries(CURSORS).map(([id, spec]) => {
            const strip = el("div", { style: `display:flex;cursor:${cursorCss(id).replace(/"/g, "'")}` }, grounds.map((g) => {
                const cell = el("div", { style: `padding:0.5rem;background:${g}` });
                cell.innerHTML = cursorSvg(id);
                cell.firstElementChild.style.cssText = "width:32px;height:32px";
                return cell;
            }));
            return el("figure", { style: "width:9.5rem" }, strip, el("figcaption", {}, el("b", {}, id), ` ${spec.label}`));
        })));
}

export const sections = {
    colours: { title: "Colours", row: "DS03", render: colours },
    type: { title: "Type", row: "DS04", render: type },
    spacing: { title: "Spacing", row: "DS05", render: spacing },
    icons: { title: "Icons", row: "DS06", render: icons },
    cursors: { title: "Cursors", row: "DS07", render: cursors }
};
