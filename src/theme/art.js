/** Art numbers shared by the sprite rows and the game (DS11, DS13, DS14, DS15, DS16). */
export const TILE = 48;

/** Selection ring, health bar and overlay sizes per size class, in px at 1.0x zoom (DS11). */
/** How strongly the selection ring and its dark edge show, from 0 to 1. */
export const RING_ALPHA = 0.9;
export const RING_HALO_ALPHA = 0.75;

/** A nearly full bar says little, so it steps back; anything less shows at full strength. */
export const barAlpha = (fraction) => (fraction >= 0.95 ? 0.85 : 1);

export const SIZE_CLASSES = Object.freeze({
    infantry: Object.freeze({ rx: 12, ry: 7, stroke: 1.25, barWidth: 14, barHeight: 2, barOffset: 26 }),
    light: Object.freeze({ rx: 27, ry: 17, stroke: 1.25, barWidth: 22, barHeight: 3, barOffset: 28 }),
    medium: Object.freeze({ rx: 34, ry: 21, stroke: 1.25, barWidth: 28, barHeight: 3, barOffset: 34 }),
    heavy: Object.freeze({ rx: 44, ry: 27, stroke: 1.25, barWidth: 36, barHeight: 3, barOffset: 44 }),
    air: Object.freeze({ rx: 24, ry: 15, stroke: 1.25, barWidth: 26, barHeight: 3, barOffset: 34 }),
    bomber: Object.freeze({ rx: 34, ry: 21, stroke: 1.25, barWidth: 36, barHeight: 3, barOffset: 44 })
});

/** Health colour token for a 0-1 health fraction (DS03). */
export function healthToken(fraction) {
    if (fraction > 0.6) return "status-hp-high";
    return fraction > 0.25 ? "status-hp-mid" : "status-hp-low";
}

const FRAME_MARGIN = 8;

/**
 * Sprite frame for a building footprint in tiles (DS14). The ground plate fills
 * the footprint exactly; the space above it is head room for height.
 */
export function buildingFrame(width, height, headroomTiles = Math.max(width, height) * 0.5 + 0.5) {
    const w = width * TILE + 2 * FRAME_MARGIN;
    const h = Math.round((height + headroomTiles) * TILE) + 2 * FRAME_MARGIN;
    const centreY = h - FRAME_MARGIN - (height * TILE) / 2;
    return { size: [w, h], anchor: [0.5, Number((centreY / h).toFixed(4))] };
}

/** Which damage look a building shows at a 0-1 health fraction (DS14). */
export function damageState(fraction) {
    if (fraction <= 0) return "destroyed";
    if (fraction <= 0.25) return "critical";
    return fraction <= 0.6 ? "damaged" : "intact";
}

/**
 * Corner index for the 16-tile ground and shroud sets (DS15). Each argument is
 * true when that corner of the drawn tile lies on the upper material.
 */
export function cornerTile(topLeft, topRight, bottomRight, bottomLeft) {
    return (topLeft ? 1 : 0) | (topRight ? 2 : 0) | (bottomRight ? 4 : 0) | (bottomLeft ? 8 : 0);
}

/** Explosion sizes in px and ms at Medium speed (DS16). `clear` is when the view is open again. */
export const EXPLOSIONS = Object.freeze({
    small: Object.freeze({ radius: 12, flash: 60, fire: 220, clear: 500, debris: 3 }),
    medium: Object.freeze({ radius: 24, flash: 80, fire: 360, clear: 900, debris: 6 }),
    large: Object.freeze({ radius: 44, flash: 100, fire: 560, clear: 1400, debris: 10 }),
    huge: Object.freeze({ radius: 84, flash: 140, fire: 900, clear: 2200, debris: 18 })
});

/** Weapon archetype (DS20) to effect family and look (DS16). Length, width and muzzle flash are px. */
export const WEAPON_EFFECTS = Object.freeze({
    rifle: Object.freeze({ family: "ballistic", projectile: "tracer", length: 8, width: 1.5, flash: 6, impact: "spark" }),
    "machine-gun": Object.freeze({ family: "ballistic", projectile: "tracer", length: 10, width: 2, flash: 8, impact: "spark" }),
    "light-gun": Object.freeze({ family: "ballistic", projectile: "tracer", length: 14, width: 3, flash: 10, impact: "spark" }),
    "light-cannon": Object.freeze({ family: "explosive", projectile: "shell", length: 7, width: 3.5, flash: 14, impact: "small" }),
    "main-cannon": Object.freeze({ family: "explosive", projectile: "shell", length: 9, width: 5, flash: 20, impact: "small" }),
    "turret-gun": Object.freeze({ family: "explosive", projectile: "shell", length: 9, width: 5, flash: 20, impact: "small" }),
    "heavy-cannon": Object.freeze({ family: "explosive", projectile: "shell", length: 13, width: 7, flash: 28, impact: "medium" }),
    "artillery-shell": Object.freeze({ family: "explosive", projectile: "lob", length: 10, width: 6, flash: 26, impact: "medium" }),
    rocket: Object.freeze({ family: "rocket", projectile: "rocket", flash: 12, impact: "small" }),
    "air-missile": Object.freeze({ family: "rocket", projectile: "rocket", flash: 12, impact: "medium" }),
    bomb: Object.freeze({ family: "explosive", projectile: "drop", flash: 0, impact: "large" }),
    flak: Object.freeze({ family: "flak", projectile: "burst", length: 4, width: 4, flash: 14, impact: "burst" }),
    "aa-missile": Object.freeze({ family: "flak", projectile: "rocket", flash: 12, impact: "burst" }),
    arc: Object.freeze({ family: "arc", projectile: "arc", flash: 10, impact: "arc" }),
    beam: Object.freeze({ family: "arc", projectile: "beam", flash: 12, impact: "arc" })
});
