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
    "status-credits": "#F2C94C"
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
    "resource-standard": "#4CB8FF",
    "resource-standard-edge": "#C4E8FF",
    "resource-rich": "#7B61FF",
    "resource-rich-edge": "#CFC6FF",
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
    crystal: "#4CB8FF",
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
    winter: Object.freeze({ ground: "#9FA8B0", earth: "#86919B", road: "#7C858D", cliff: "#5E6770", water: "#3F5A6B" }),
    wetland: Object.freeze({ ground: "#4A5D3A", earth: "#504431", road: "#5C5546", cliff: "#4B4E44", water: "#4A432E" })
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

const DEUTERANOPIA_TEAMS = Object.freeze([
    team("Cobalt Blue", "#3B82F6", "#60A5FA", "#1D4ED8", "#5FA0FF", "circle"),
    team("Bright Amber", "#F59E0B", "#FBBF24", "#B45309", "#FFC13B", "diamond"),
    team("Pale Gold", "#EAB308", "#FDE047", "#A16207", "#F2CE3C", "triangle"),
    team("Sky Cyan", "#38BDF8", "#7DD3FC", "#0284C7", "#5AC8FA", "square"),
    team("Soft Violet", "#A78BFA", "#C4B5FD", "#6D28D9", "#B79CFF", "hexagon"),
    team("Burnt Ochre", "#D97706", "#F59E0B", "#92400E", "#E68D24", "chevron"),
    team("Warm Pearl", "#E2E8F0", "#F8FAFC", "#94A3B8", "#E5ECF4", "cross"),
    team("Deep Slate", "#94A3B8", "#CBD5E1", "#475569", "#AEBAC9", "ring")
]);

const PROTANOPIA_TEAMS = Object.freeze([
    team("Signal Blue", "#2F80ED", "#56A0FF", "#1A4D9C", "#56A0FF", "circle"),
    team("Golden Sand", "#E5B22A", "#F6CE55", "#9B730F", "#F2C641", "diamond"),
    team("Ice Cyan", "#22D3EE", "#67E8F9", "#0E7490", "#45DDF5", "triangle"),
    team("Bright Lilac", "#A88BFF", "#C5B2FF", "#6B4FBB", "#B69DFF", "square"),
    team("Tawny Bronze", "#C98A2E", "#E6AE55", "#865712", "#D99E42", "hexagon"),
    team("Warm Cream", "#E9DFC8", "#F7F1E3", "#A49B86", "#EFE6D2", "chevron"),
    team("Steel Sky", "#7CA6D6", "#A7C6EA", "#4B6F99", "#92B6DF", "cross"),
    team("Silver Fog", "#A8B5C2", "#CFD8E1", "#6D7985", "#BCC8D4", "ring")
]);

const TRITANOPIA_TEAMS = Object.freeze([
    team("Crimson Red", "#E5484D", "#F47377", "#991B1B", "#F25D61", "circle"),
    team("Teal Green", "#14B8A6", "#5EEAD4", "#0F766E", "#2ED1BE", "diamond"),
    team("Coral Rose", "#FB7185", "#FDA4AF", "#BE123C", "#FF8598", "triangle"),
    team("Mint Jade", "#34D399", "#6EE7B7", "#047857", "#4EE0AA", "square"),
    team("Warm Salmon", "#F97316", "#FDBA74", "#C2410C", "#FB8B3C", "hexagon"),
    team("Seafoam Aqua", "#2DD4BF", "#99F6E4", "#0D9488", "#5BE3D0", "chevron"),
    team("Blush Pink", "#F472B6", "#F9A8D4", "#BE185D", "#F68AC2", "cross"),
    team("Cool Mist", "#CBD5E1", "#F1F5F9", "#64748B", "#DAE3EC", "ring")
]);

const GREY_TEAMS = Object.freeze([
    team("Pure White", "#F1F5F9", "#FFFFFF", "#B8C2CC", "#F8FAFC", "circle"),
    team("Light Silver", "#CBD5E1", "#E2E8F0", "#8E99A6", "#D9E1EA", "diamond"),
    team("Pale Ash", "#B0BAC5", "#CDD5DE", "#77818C", "#C0CAD4", "triangle"),
    team("Mid Grey", "#96A0AB", "#B4BDC7", "#616B75", "#A5AFB9", "square"),
    team("Cool Stone", "#808993", "#9EA7B1", "#505760", "#8E97A1", "hexagon"),
    team("Pewter", "#707882", "#8E96A0", "#454B53", "#7F8791", "chevron"),
    team("Bright Chalk", "#E2E8F0", "#F8FAFC", "#A1AAB4", "#EDF2F7", "cross"),
    team("Iron Dust", "#A1AAB4", "#BFC7D0", "#6A737D", "#B0B9C2", "ring")
]);

/** DS22 colour-vision palettes. Swaps tokens directly — never a whole-screen CSS filter. */
export const COLOR_VISION_PALETTES = Object.freeze({
    off: Object.freeze({
        teams: TEAM_COLORS,
        status: STATUS_COLORS,
        signal: SIGNAL_COLORS,
        resources: RESOURCE_COLORS
    }),
    deuteranopia: Object.freeze({
        teams: DEUTERANOPIA_TEAMS,
        status: Object.freeze({
            "status-hp-high": "#38BDF8",
            "status-hp-mid": "#FACC15",
            "status-hp-low": "#F97316",
            "status-hp-track": "#121519",
            "status-power-ok": "#38BDF8",
            "status-power-warn": "#FACC15",
            "status-power-low": "#F97316",
            "status-credits": "#FDE047"
        }),
        signal: Object.freeze({
            "signal-vet-pip": "#FDE047",
            "signal-learned-glow": "#7DD3FC",
            "signal-select": "#F8FAFC",
            "signal-move": "#38BDF8",
            "signal-attack": "#F97316",
            "signal-ally": "#7DD3FC",
            "signal-waypoint": "#CBD5E1",
            "signal-place-ok": "rgba(56, 189, 248, 0.38)",
            "signal-place-bad": "rgba(249, 115, 22, 0.44)"
        }),
        resources: Object.freeze({
            ...RESOURCE_COLORS,
            food: "#FACC15",
            diesel: "#F59E0B",
            copper: "#E5A93C",
            "dirty-energy": "#F97316",
            "clean-energy": "#38BDF8",
            smog: "#A78BFA"
        })
    }),
    protanopia: Object.freeze({
        teams: PROTANOPIA_TEAMS,
        status: Object.freeze({
            "status-hp-high": "#22D3EE",
            "status-hp-mid": "#F5D042",
            "status-hp-low": "#D97706",
            "status-hp-track": "#121519",
            "status-power-ok": "#22D3EE",
            "status-power-warn": "#F5D042",
            "status-power-low": "#D97706",
            "status-credits": "#FDE047"
        }),
        signal: Object.freeze({
            "signal-vet-pip": "#FDE047",
            "signal-learned-glow": "#67E8F9",
            "signal-select": "#F8FAFC",
            "signal-move": "#22D3EE",
            "signal-attack": "#F59E0B",
            "signal-ally": "#A88BFF",
            "signal-waypoint": "#CBD5E1",
            "signal-place-ok": "rgba(34, 211, 238, 0.38)",
            "signal-place-bad": "rgba(245, 158, 11, 0.44)"
        }),
        resources: Object.freeze({
            ...RESOURCE_COLORS,
            food: "#F5D042",
            diesel: "#E5A11A",
            copper: "#A88BFF",
            "dirty-energy": "#D97706",
            "clean-energy": "#22D3EE",
            smog: "#C4B5FD"
        })
    }),
    tritanopia: Object.freeze({
        teams: TRITANOPIA_TEAMS,
        status: Object.freeze({
            "status-hp-high": "#2DD4BF",
            "status-hp-mid": "#F9A8D4",
            "status-hp-low": "#EF4444",
            "status-hp-track": "#121519",
            "status-power-ok": "#2DD4BF",
            "status-power-warn": "#FB923C",
            "status-power-low": "#EF4444",
            "status-credits": "#FBCFE8"
        }),
        signal: Object.freeze({
            "signal-vet-pip": "#FBCFE8",
            "signal-learned-glow": "#5EEAD4",
            "signal-select": "#F8FAFC",
            "signal-move": "#2DD4BF",
            "signal-attack": "#EF4444",
            "signal-ally": "#99F6E4",
            "signal-waypoint": "#E2E8F0",
            "signal-place-ok": "rgba(45, 212, 191, 0.38)",
            "signal-place-bad": "rgba(239, 68, 68, 0.44)"
        }),
        resources: Object.freeze({
            ...RESOURCE_COLORS,
            food: "#F472B6",
            crystal: "#2DD4BF",
            helium: "#99F6E4",
            "dirty-energy": "#EF4444",
            "clean-energy": "#2DD4BF",
            smog: "#FB7185"
        })
    }),
    grey: Object.freeze({
        teams: GREY_TEAMS,
        status: Object.freeze({
            "status-hp-high": "#F1F5F9",
            "status-hp-mid": "#B0BAC5",
            "status-hp-low": "#7E8894",
            "status-hp-track": "#121519",
            "status-power-ok": "#F1F5F9",
            "status-power-warn": "#B0BAC5",
            "status-power-low": "#858F9B",
            "status-credits": "#E2E8F0"
        }),
        signal: Object.freeze({
            "signal-vet-pip": "#FFFFFF",
            "signal-learned-glow": "#E2E8F0",
            "signal-select": "#FFFFFF",
            "signal-move": "#E2E8F0",
            "signal-attack": "#A1AAB4",
            "signal-ally": "#CBD5E1",
            "signal-waypoint": "#CBD5E1",
            "signal-place-ok": "rgba(241, 245, 249, 0.38)",
            "signal-place-bad": "rgba(113, 121, 130, 0.5)"
        }),
        resources: Object.freeze({
            food: "#F8FAFC",
            concrete: "#94A3B8",
            steel: "#CBD5E1",
            diesel: "#B0BAC5",
            copper: "#8E99A6",
            crystal: "#E2E8F0",
            plastics: "#A1AAB4",
            helium: "#F1F5F9",
            "dirty-energy": "#858F9B",
            "clean-energy": "#F1F5F9",
            smog: "#C0CAD4"
        })
    })
});

let activeColorVisionMode = "off";

/** Return the currently active DS22 colour-vision mode. */
export function getColorVisionMode() {
    return activeColorVisionMode;
}

/** Switch the active DS22 colour-vision mode (unknown values fall back to `"off"`). */
export function setColorVisionMode(mode) {
    activeColorVisionMode = Object.prototype.hasOwnProperty.call(COLOR_VISION_PALETTES, mode) ? mode : "off";
    return activeColorVisionMode;
}

/** Active (or requested) 8-slot team palette. */
export function getTeamColors(mode = activeColorVisionMode) {
    return (COLOR_VISION_PALETTES[mode] || COLOR_VISION_PALETTES.off).teams;
}

/** Active (or requested) status colour tokens. */
export function getStatusColors(mode = activeColorVisionMode) {
    return (COLOR_VISION_PALETTES[mode] || COLOR_VISION_PALETTES.off).status;
}

/** Active (or requested) signal colour tokens. */
export function getSignalColors(mode = activeColorVisionMode) {
    return (COLOR_VISION_PALETTES[mode] || COLOR_VISION_PALETTES.off).signal;
}

/** Active (or requested) resource colour tokens. */
export function getResourceColors(mode = activeColorVisionMode) {
    return (COLOR_VISION_PALETTES[mode] || COLOR_VISION_PALETTES.off).resources;
}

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
