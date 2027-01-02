/**
 * DS07 cursor set. Two families: arrows (nothing will be ordered) and centred
 * order cursors (a click gives an order). Every glyph is drawn twice, a dark
 * halo under a light line, so it reads on snow and on shroud.
 */
import { SHARED_COLORS, SIGNAL_COLORS, STATUS_COLORS, WORLD_COLORS } from "./colors.js";

const SIZE = 32;
const INK = SIGNAL_COLORS["signal-select"];
const HALO = SHARED_COLORS["color-void"];
const ARROW = "M4 3v21l5.5-5 3.6 8 4-1.8-3.6-7.8H21z";
const CORNERS = "M6 11V6h5M21 6h5v5M26 21v5h-5M11 26H6v-5";

const glyph = (path, color = INK, { fill = false } = {}) => ({ path, color, fill });
const cursor = (label, hotspot, fallback, ...glyphs) => Object.freeze({ label, hotspot, fallback, glyphs });
const centre = [16, 16];

/** One edge-scroll arrow, turned to point `degrees` clockwise from up. */
const scroll = (degrees, fallback) => Object.freeze({
    label: `Edge scroll ${fallback.replace("-resize", "").toUpperCase()}`,
    hotspot: centre, fallback, rotate: degrees,
    glyphs: [glyph("M16 6l8 9h-5v10h-6V15H8z", INK, { fill: true })]
});

const move = SIGNAL_COLORS["signal-move"];
const attack = SIGNAL_COLORS["signal-attack"];
const amber = STATUS_COLORS["status-power-warn"];

export const CURSORS = Object.freeze({
    default: cursor("Nothing to order here", [4, 3], "default", glyph(ARROW, INK, { fill: true })),
    select: cursor("Click selects this", centre, "pointer", glyph(CORNERS), glyph("M16 14v4M14 16h4")),
    move: cursor("Go here", centre, "move", glyph("M16 5v7M16 20v7M5 16h7M20 16h7", move), glyph("M13 8l3-3 3 3M13 24l3 3 3-3M8 13l-3 3 3 3M24 13l3 3-3 3", move)),
    attack: cursor("Attack this", centre, "crosshair", glyph("M16 8a8 8 0 1 0 .01 0z", attack), glyph("M16 3v8M16 21v8M3 16h8M21 16h8", attack)),
    "attack-move": cursor("Go here and fight on the way", centre, "crosshair", glyph("M16 8a8 8 0 1 0 .01 0z", attack), glyph("M16 21v-9M12.5 15l3.5-3.5 3.5 3.5", attack)),
    guard: cursor("Guard this", centre, "cell", glyph("M16 5l9 3.5V15c0 6-4 10-9 12-5-2-9-6-9-12V8.5z"), glyph("M16 12v8M12 16h8")),
    waypoint: cursor("Add a stop to the route", centre, "copy", glyph("M16 5l8 8-8 8-8-8z", move), glyph("M24 22v6M21 25h6", move)),
    convoy: cursor("Drive here in a column", centre, "copy", glyph("M5 20h5v5H5zM13.5 13.5h5v5h-5z", move, { fill: true }), glyph("M21 11l6-6M21.5 5H27v5.5", move)),
    scout: cursor("Look at this ground", centre, "zoom-in", glyph("M4 16c5-8 19-8 24 0-5 8-19 8-24 0z", move), glyph("M16 13a3 3 0 1 0 .01 0z", move, { fill: true })),
    rally: cursor("Set the rally point", [10, 27], "copy", glyph("M10 27V5h14l-4 5 4 5H10", move)),
    harvest: cursor("Harvest this field", centre, "grab", glyph("M16 5l6 6-3 15h-6l-3-15z", WORLD_COLORS["resource-standard"]), glyph("M10 11h12", WORLD_COLORS["resource-standard"])),
    enter: cursor("Go inside", centre, "alias", glyph(CORNERS, move), glyph("M16 9v12M11.5 16.5L16 21l4.5-4.5", move)),
    capture: cursor("Capture this building", [9, 27], "alias", glyph("M9 27V5M9 5h15l-3.5 5.5L24 16H9", amber)),
    repair: cursor("Repair this", centre, "cell", glyph("M16 8v16M8 16h16", STATUS_COLORS["status-hp-high"]), glyph("M16 4a12 12 0 1 0 .01 0z", STATUS_COLORS["status-hp-high"])),
    sell: cursor("Sell this building", centre, "not-allowed", glyph("M5 15L16 5l11 10M8 13v14h16V13", amber), glyph("M16 23v-8M12.5 18L16 14.5l3.5 3.5", amber)),
    deploy: cursor("Deploy here", centre, "cell", glyph(CORNERS, move), glyph("M12 12h8v8h-8z", move, { fill: true })),
    target: cursor("Fire the superweapon here", centre, "crosshair", glyph("M16 4a12 12 0 1 0 .01 0z", attack), glyph("M16 11a5 5 0 1 0 .01 0z", attack), glyph("M16 1v5M16 26v5M1 16h5M26 16h5", attack)),
    blocked: cursor("Not possible here", centre, "not-allowed", glyph("M16 6a10 10 0 1 0 .01 0z", attack), glyph("M9 9l14 14", attack)),
    pan: cursor("Dragging the map", centre, "grabbing", glyph("M16 4v24M4 16h24"), glyph("M16 11a5 5 0 1 0 .01 0z", INK, { fill: true })),
    "scroll-n": scroll(0, "n-resize"),
    "scroll-ne": scroll(45, "ne-resize"),
    "scroll-e": scroll(90, "e-resize"),
    "scroll-se": scroll(135, "se-resize"),
    "scroll-s": scroll(180, "s-resize"),
    "scroll-sw": scroll(225, "sw-resize"),
    "scroll-w": scroll(270, "w-resize"),
    "scroll-nw": scroll(315, "nw-resize")
});

export function cursorSvg(id) {
    const spec = CURSORS[id];
    if (!spec) throw new Error(`Unknown cursor: ${id}`);
    const halo = spec.glyphs.map((g) => `<path d="${g.path}" stroke="${HALO}" stroke-width="5" fill="${g.fill ? HALO : "none"}"/>`);
    const line = spec.glyphs.map((g) => `<path d="${g.path}" stroke="${g.fill ? HALO : g.color}" stroke-width="${g.fill ? 1 : 2}" fill="${g.fill ? g.color : "none"}"/>`);
    const turn = spec.rotate ? ` transform="rotate(${spec.rotate} 16 16)"` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><g stroke-linejoin="round" stroke-linecap="round"${turn}>${halo.join("")}${line.join("")}</g></svg>`;
}

const CSS_CACHE = new Map();

/** CSS `cursor` value, built once per id and cached, with the browser's own nearest cursor as fallback. */
export function cursorCss(id) {
    const spec = CURSORS[id];
    if (!spec) throw new Error(`Unknown cursor: ${id}`);
    let cached = CSS_CACHE.get(id);
    if (!cached) {
        cached = `url("data:image/svg+xml,${encodeURIComponent(cursorSvg(id))}") ${spec.hotspot.join(" ")}, ${spec.fallback}`;
        CSS_CACHE.set(id, cached);
    }
    return cached;
}
