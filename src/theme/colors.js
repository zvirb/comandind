/** DS03 colour tokens. The only place UI and world colours are written down. */
export const SHARED_COLORS = Object.freeze({
    "color-void": "#0B0D10",
    "color-scrim": "rgba(11, 13, 16, 0.72)",
    "color-ink-inverse": "#101318",
    "color-shadow-drop": "rgba(8, 10, 14, 0.55)"
});

/** HUD skin per faction (Q51): the same slots, three sets of values. */
export const FACTION_SKINS = Object.freeze({
    factionA: Object.freeze({
        "hud-surface": "#1F2420",
        "hud-surface-elevated": "#2C332D",
        "hud-surface-sunken": "#151916",
        "hud-border": "#525C50",
        "hud-bezel-trim": "#C59B38",
        "hud-accent": "#E89D24",
        "hud-accent-hover": "#F5B447",
        "hud-tab-active-bg": "#394238",
        "hud-ink-primary": "#F2EFE6",
        "hud-ink-secondary": "#B7B8AA",
        "hud-ink-muted": "#84897B"
    }),
    factionB: Object.freeze({
        "hud-surface": "#1A1F26",
        "hud-surface-elevated": "#262E38",
        "hud-surface-sunken": "#12161B",
        "hud-border": "#4A5666",
        "hud-bezel-trim": "#A9B8C8",
        "hud-accent": "#D94B3D",
        "hud-accent-hover": "#E8685B",
        "hud-tab-active-bg": "#313B49",
        "hud-ink-primary": "#EFF3F8",
        "hud-ink-secondary": "#A7B4C4",
        "hud-ink-muted": "#778596"
    }),
    factionC: Object.freeze({
        "hud-surface": "#1B2229",
        "hud-surface-elevated": "#27313B",
        "hud-surface-sunken": "#13181E",
        "hud-border": "#4C5A68",
        "hud-bezel-trim": "#C87643",
        "hud-accent": "#38BDF8",
        "hud-accent-hover": "#67D0FA",
        "hud-tab-active-bg": "#2E3D4B",
        "hud-ink-primary": "#F5F2E8",
        "hud-ink-secondary": "#B1BAC4",
        "hud-ink-muted": "#7D8996"
    })
});

const team = (name, base, lit, shadow, minimap, shape) => Object.freeze({ name, base, lit, shadow, minimap, shape });

/** Player slots 1-8 in order, then neutral. `shape` is the colour-blind cue on the minimap (DS22). */
export const TEAM_COLORS = Object.freeze([
    team("Signal Blue", "#2E86DE", "#5DA6F0", "#1B5291", "#4DA3FF", "circle"),
    team("Vermilion Red", "#D6453A", "#EA6D63", "#8F2720", "#F05A4F", "diamond"),
    team("Safety Amber", "#E6A817", "#F5C64D", "#9E6E08", "#FFC42E", "triangle"),
    team("Teal Cyan", "#14A6A0", "#46CCC6", "#0B6B67", "#2AD1C9", "square"),
    team("Royal Plum", "#9B59B6", "#BD82D4", "#633178", "#B777D1", "hexagon"),
    team("Burnt Orange", "#E67322", "#F59852", "#9E480D", "#FF8C3B", "chevron"),
    team("Rose Magenta", "#D45087", "#E87CA8", "#8C2C55", "#F06CA3", "cross"),
    team("Pale Sage", "#A9B89E", "#CBD6C2", "#6D7A63", "#C7D6BC", "ring")
]);
export const NEUTRAL_COLOR = team("Neutral Concrete", "#8A929A", "#AEB6BE", "#565D64", "#9AA2AA", "dot");

export const STATUS_COLORS = Object.freeze({
    "status-hp-high": "#2ECC71",
    "status-hp-mid": "#F1C40F",
    "status-hp-low": "#E74C3C",
    "status-hp-track": "#121519",
    "status-power-ok": "#22C55E",
    "status-power-warn": "#F59E0B",
    "status-power-low": "#EF4444",
    "status-credits": "#F2C94C",
    "status-upkeep-warn": "#F59E0B",
    "status-upkeep-heavy": "#EF4444"
});

export const SIGNAL_COLORS = Object.freeze({
    "signal-vet-pip": "#FFD166",
    "signal-learned-glow": "#67E8F9",
    "signal-select": "#F8FAFC",
    "signal-move": "#34D399",
    "signal-attack": "#F87171",
    "signal-ally": "#2AD1C9",
    "signal-waypoint": "#CBD5E1",
    "signal-place-ok": "rgba(46, 204, 113, 0.38)",
    "signal-place-bad": "rgba(231, 76, 60, 0.44)"
});

export const WORLD_COLORS = Object.freeze({
    "resource-standard": "#2EE6B8",
    "resource-standard-edge": "#9CFCE6",
    "resource-rich": "#FFAE2B",
    "resource-rich-edge": "#FFE08A",
    "fog-shroud": "#0B0D10",
    "fog-dim": "rgba(14, 18, 24, 0.52)"
});

/** DS27 resource, energy and smog tokens (colour-blind-safe against dark HUD surfaces). */
export const RESOURCE_COLORS = Object.freeze({
    food: "#EAB308",
    concrete: "#94A3B8",
    steel: "#6E9BB8",
    diesel: "#D97706",
    copper: "#D97B4F",
    crystal: "#2EE6B8",
    plastics: "#C084FC",
    helium: "#67E8F9",
    "dirty-energy": "#E67322",
    "clean-energy": "#22C55E",
    smog: "#38BDF8"
});

/** Terrain anchors per biome (DS03 section 5, DS15). */
export const BIOME_COLORS = Object.freeze({
    temperate: Object.freeze({ ground: "#5A6648", earth: "#6A5E4B", road: "#5C6268", cliff: "#55524A", water: "#33505A" }),
    desert: Object.freeze({ ground: "#9A8562", earth: "#866E51", road: "#A6967A", cliff: "#74604A", water: "#3E6468" }),
    winter: Object.freeze({ ground: "#9FA8B0", earth: "#86919B", road: "#7C858D", cliff: "#5E6770", water: "#3F5A6B" })
});

/** Weapon effect families (DS16): the colour says what kind of weapon it is. */
export const EFFECT_COLORS = Object.freeze({
    ballistic: Object.freeze({ core: "#FFF3C4", mid: "#FFC247", edge: "#D9771E" }),
    explosive: Object.freeze({ core: "#FFE9B0", mid: "#FF9A3C", edge: "#B8401C" }),
    rocket: Object.freeze({ core: "#FFFFFF", mid: "#FFB070", edge: "#C9CDD1" }),
    flak: Object.freeze({ core: "#FFFFFF", mid: "#D6DCE2", edge: "#6B737C" }),
    arc: Object.freeze({ core: "#FFFFFF", mid: "#7DD3FC", edge: "#2F7FD6" }),
    smoke: Object.freeze({ core: "#8B8F93", mid: "#5F6468", edge: "#3B3F43" })
});

/** Parse "#RRGGBB" or "rgba(r, g, b, a)" to `{ color: 0xRRGGBB, alpha }` for PixiJS. */
export function toPixi(css) {
    const hex = /^#([0-9a-f]{6})$/i.exec(css);
    if (hex) return { color: parseInt(hex[1], 16), alpha: 1 };
    const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(css);
    if (!rgba) throw new Error(`Not a theme colour: ${css}`);
    const [r, g, b] = rgba.slice(1, 4).map(Number);
    return { color: (r << 16) | (g << 8) | b, alpha: Number(rgba[4]) };
}

function luminance(css) {
    const { color } = toPixi(css);
    const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two opaque theme colours (DS22). */
export function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}
