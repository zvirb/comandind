/** DS04 type tokens. Fonts are self-hosted in public/assets/fonts (SIL OFL 1.1). */
export const FONT_FAMILIES = Object.freeze({
    display: "\"Barlow Condensed\", \"Bahnschrift\", \"DIN Alternate\", \"Arial Narrow\", sans-serif",
    ui: "\"IBM Plex Sans\", system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif",
    mono: "\"IBM Plex Mono\", ui-monospace, \"Cascadia Mono\", \"SFMono-Regular\", Consolas, monospace"
});

export const FONT_FILES = Object.freeze([
    ["Barlow Condensed", 600, "barlow-condensed-latin-600-normal.woff2"],
    ["Barlow Condensed", 700, "barlow-condensed-latin-700-normal.woff2"],
    ["IBM Plex Sans", 400, "ibm-plex-sans-latin-400-normal.woff2"],
    ["IBM Plex Sans", 500, "ibm-plex-sans-latin-500-normal.woff2"],
    ["IBM Plex Sans", 600, "ibm-plex-sans-latin-600-normal.woff2"],
    ["IBM Plex Mono", 500, "ibm-plex-mono-latin-500-normal.woff2"],
    ["IBM Plex Mono", 600, "ibm-plex-mono-latin-600-normal.woff2"]
]);

const type = (family, size, lineHeight, weight, tracking, upper = false) =>
    Object.freeze({ family, size, lineHeight, weight, tracking, upper });

/** Sizes in px at 100% UI scale; the CSS export turns them into rem. */
export const TYPE_SCALE = Object.freeze({
    "font-display-xl": type("display", 48, 1.05, 700, 0.06, true),
    "font-display-lg": type("display", 32, 1.1, 700, 0.05, true),
    "font-heading": type("display", 20, 1.15, 600, 0.04, true),
    "font-tab": type("display", 14, 1.1, 600, 0.06, true),
    "font-body": type("ui", 14, 1.45, 400, 0),
    "font-caption": type("ui", 12, 1.35, 500, 0.01),
    "font-micro": type("mono", 11, 1, 600, 0.04, true),
    "font-counter-lg": type("mono", 18, 1, 600, 0.02),
    "font-counter-sm": type("mono", 12, 1, 600, 0.01)
});

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 4250 -> "4,250"; with `compact`, 12800 -> "12.8k". Never "-0" or "NaN". */
export function formatCount(value, { compact = false } = {}) {
    const n = Number.isFinite(value) ? Math.trunc(value) || 0 : 0;
    if (!compact || Math.abs(n) < 10000) return whole.format(n);
    const [unit, suffix] = Math.abs(n) >= 1e6 ? [1e6, "M"] : [1e3, "k"];
    return `${Math.trunc((n / unit) * 10) / 10}${suffix}`;
}

/** 522 -> "08:42", 3725 -> "1:02:05". */
export function formatClock(seconds) {
    const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const two = (n) => String(n).padStart(2, "0");
    const hours = Math.floor(s / 3600);
    const rest = `${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
    return hours ? `${hours}:${rest}` : rest;
}

/** Queue badge: 0 and 1 show nothing, then "×2" up to "×99+". */
export function formatQueue(count) {
    if (!(count > 1)) return "";
    return count > 99 ? "×99+" : `×${Math.floor(count)}`;
}
