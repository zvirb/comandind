/** Turns the tokens into CSS custom properties, so DOM and PixiJS read one source (DS24). */
import {
    COLOR_VISION_PALETTES,
    FACTION_SKINS,
    RESOURCE_COLORS,
    SHARED_COLORS,
    SIGNAL_COLORS,
    STATUS_COLORS,
    WORLD_COLORS,
    setColorVisionMode
} from "./colors.js";
import { FONT_FAMILIES, FONT_FILES, TYPE_SCALE } from "./typography.js";
import { SPACE, RADIUS, BORDER, SHADOW, LAYER, UI_SCALES } from "./layout.js";
import { DURATION, EASING, PULSE } from "./motion.js";
import { BASE_URL } from "../utils/buildInfo.js";

const ROOT_PX = 16;
const rem = (px) => `${px / ROOT_PX}rem`;
const block = (selector, vars) =>
    `${selector} {\n${Object.entries(vars).map(([name, value]) => `  --${name}: ${value};`).join("\n")}\n}`;
const prefixed = (prefix, tokens, map = (v) => v) =>
    Object.fromEntries(Object.entries(tokens).map(([name, value]) => [`${prefix}-${name}`, map(value)]));

function typeClass([name, t]) {
    const numeric = t.family === "mono"
        ? "\n  font-variant-numeric: tabular-nums lining-nums slashed-zero;" : "";
    return `.${name} {\n  font: ${t.weight} ${rem(t.size)}/${t.lineHeight} var(--font-${t.family});\n  letter-spacing: ${t.tracking}em;`
        + `\n  text-transform: ${t.upper ? "uppercase" : "none"};${numeric}\n}`;
}

/** The whole theme as one stylesheet. `assetBase` is where public/assets is served from. */
export function themeCss({ assetBase = `${BASE_URL}assets` } = {}) {
    const fonts = FONT_FILES.map(([family, weight, file]) =>
        `@font-face {\n  font-family: "${family}";\n  font-weight: ${weight};\n  font-display: swap;\n  src: url("${assetBase}/fonts/${file}") format("woff2");\n}`);
    const shared = {
        ...SHARED_COLORS, ...STATUS_COLORS, ...SIGNAL_COLORS, ...WORLD_COLORS,
        "safe-top": "env(safe-area-inset-top, 0px)",
        "safe-right": "env(safe-area-inset-right, 0px)",
        "safe-bottom": "env(safe-area-inset-bottom, 0px)",
        "safe-left": "env(safe-area-inset-left, 0px)",
        ...prefixed("resource", RESOURCE_COLORS),
        ...prefixed("font", FONT_FAMILIES),
        ...prefixed("space", SPACE, rem),
        ...prefixed("radius", RADIUS),
        ...prefixed("border", BORDER),
        ...prefixed("shadow", SHADOW),
        ...prefixed("layer", LAYER),
        ...prefixed("duration", DURATION, (ms) => `${ms}ms`),
        ...prefixed("ease", EASING),
        ...prefixed("pulse", PULSE, (ms) => `${ms}ms`)
    };
    const [defaultFaction] = Object.keys(FACTION_SKINS);
    const still = Object.fromEntries(Object.keys(DURATION).map((name) => [`duration-${name}`, "0ms"]));
    const visionBlocks = Object.entries(COLOR_VISION_PALETTES)
        .filter(([mode]) => mode !== "off")
        .map(([mode, pal]) => block(`[data-color-vision="${mode}"]`, {
            ...pal.status,
            ...pal.signal,
            ...prefixed("resource", pal.resources)
        }));
    return [
        ...fonts,
        block(":root", { ...shared, ...FACTION_SKINS[defaultFaction] }),
        ...Object.entries(FACTION_SKINS).map(([id, skin]) => block(`[data-faction="${id}"]`, skin)),
        ...visionBlocks,
        block("[data-motion=\"reduced\"]", still),
        ...Object.entries(TYPE_SCALE).map(typeClass)
    ].join("\n\n") + "\n";
}

/** Add the theme stylesheet to a page once. */
export function installTheme(doc = document, options) {
    let style = doc.getElementById("theme-tokens");
    if (!style) {
        style = doc.createElement("style");
        style.id = "theme-tokens";
        style.textContent = themeCss(options);
        doc.head.appendChild(style);
    }
    return style;
}

/** Whether the operating system asks for less motion. */
export function prefersReducedMotion(win = window) {
    return Boolean(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/** Switch faction skin, UI scale, motion, or colour-vision palette; anything left out keeps its value. */
export function applyTheme({ faction, scale, reducedMotion, colorVision } = {}, root = document.documentElement) {
    if (faction !== undefined) {
        if (!FACTION_SKINS[faction]) throw new Error(`Unknown faction skin: ${faction}`);
        root.dataset.faction = faction;
    }
    if (scale !== undefined) {
        if (!UI_SCALES.includes(scale)) throw new Error(`UI scale must be one of ${UI_SCALES.join(", ")}`);
        root.style.fontSize = `${ROOT_PX * scale}px`;
    }
    if (reducedMotion !== undefined) root.dataset.motion = reducedMotion ? "reduced" : "full";
    if (colorVision !== undefined) {
        const mode = setColorVisionMode(colorVision);
        root.dataset.colorVision = mode;
    }
}
