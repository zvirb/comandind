/** PixiJS side of the theme: number colours and text styles (DS24). */
import { SHARED_COLORS, STATUS_COLORS, SIGNAL_COLORS, WORLD_COLORS, toPixi } from "./colors.js";
import { FONT_FAMILIES, TYPE_SCALE } from "./typography.js";

/** Every world and status token as `{ color, alpha }`, e.g. PIXI_COLORS["signal-move"].color. */
export const PIXI_COLORS = Object.freeze(Object.fromEntries(
    Object.entries({ ...SHARED_COLORS, ...STATUS_COLORS, ...SIGNAL_COLORS, ...WORLD_COLORS })
        .map(([name, css]) => [name, Object.freeze(toPixi(css))])
));

/**
 * Options for `new PIXI.Text` / `PIXI.TextStyle`. Text over terrain gets the
 * 2px dark halo DS04 asks for; pass `halo: false` on a plate.
 */
export function pixiTextStyle(name, { fill = SIGNAL_COLORS["signal-select"], halo = true } = {}) {
    const t = TYPE_SCALE[name];
    if (!t) throw new Error(`Unknown type token: ${name}`);
    return {
        fontFamily: FONT_FAMILIES[t.family],
        fontSize: t.size,
        fontWeight: String(t.weight),
        letterSpacing: t.size * t.tracking,
        fill,
        ...(halo ? { stroke: SHARED_COLORS["color-void"], strokeThickness: 2, lineJoin: "round" } : {})
    };
}
