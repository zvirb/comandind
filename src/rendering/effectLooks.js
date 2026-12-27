/** Which picture belongs to which moment of a fight or a building (DS14, DS16). Plain logic, no PIXI. */

import { EXPLOSIONS, WEAPON_EFFECTS } from "../theme/art.js";

const EXPLOSION = "fx-explosions";
/** Weapons that no design row names yet look like the common one of their kind. */
const BY_PROJECTILE = Object.freeze({ instant: "machine-gun", ballistic: "main-cannon", homing: "rocket" });

export function weaponLook(weapon) {
    return WEAPON_EFFECTS[weapon?.id] ?? WEAPON_EFFECTS[BY_PROJECTILE[weapon?.projectile?.type] ?? "rifle"];
}

/** `{ id, animation, frame }` of a shot under way. Frames of tracers and shells go from light to heavy. */
export function shotPicture(weapon) {
    const look = weaponLook(weapon);
    const id = "fx-projectiles";
    switch (look.projectile) {
    case "shell": return { id, animation: "explosive-shell", frame: look.width > 5 ? 2 : look.width > 4 ? 1 : 0 };
    case "lob": return { id, animation: "artillery-lob", frame: 0 };
    case "drop": return { id, animation: "bomb", frame: 0 };
    case "rocket": return { id, animation: "rocket-trail", frame: null };
    default: return { id, animation: "ballistic-tracer", frame: look.width > 2 ? 2 : look.width > 1.5 ? 1 : 0 };
    }
}

/** The muzzle flash, or null for bombs. */
export function muzzlePicture(weapon) {
    const { family, flash } = weaponLook(weapon);
    if (flash <= 0) return null;
    const animation = family === "explosive" ? (flash >= 24 ? "explosive-heavy" : "explosive-small") : family;
    return { id: "fx-muzzle-flash", animation };
}

/**
 * An explosion of a DS16 size: the picture and its scale. "huge" was never
 * drawn, so it is the large one at the size the design gives it.
 */
export function explosionPicture(size) {
    if (size === "huge") return { id: EXPLOSION, animation: "ground-large", scale: EXPLOSIONS.huge.radius / EXPLOSIONS.large.radius, clear: EXPLOSIONS.huge.clear };
    return { id: EXPLOSION, animation: `ground-${size}`, scale: 1, clear: EXPLOSIONS[size].clear };
}

/** What a hit looks like. Bullets only spark, which is not drawn apart: the small explosion at under half size. */
export function impactPicture(weapon) {
    const { impact } = weaponLook(weapon);
    if (impact === "burst") return { id: EXPLOSION, animation: "air-small", scale: 1, clear: EXPLOSIONS.small.clear };
    if (Object.hasOwn(EXPLOSIONS, impact)) return explosionPicture(impact);
    return { ...explosionPicture("small"), scale: 0.45, clear: 250, minor: true };
}

/** Which frames of its sheet a building shows. `frame` is null when the animation runs by itself. */
export function buildingPicture({ constructing, constructionProgress = 0, damageState, powered }, buildFrames = 8) {
    if (constructing) {
        return { animation: "build", frame: Math.min(buildFrames - 1, Math.floor(constructionProgress * buildFrames)) };
    }
    if (damageState === "damaged" || damageState === "critical") return { animation: damageState, frame: null };
    return { animation: powered === false ? "unpowered" : "idle", frame: null };
}

function hash(a, b) {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Spots spread over a building, always the same ones for the same building: offsets from its middle, in px. */
export function spotsOn(seed, count, width, height) {
    return Array.from({ length: count }, (_, i) => ({
        x: ((i + 0.2 + hash(seed, i) * 0.6) / count - 0.5) * width * 0.75,
        y: (hash(seed, i + 50) - 0.65) * height * 0.6
    }));
}

/** Smoke and fire on a hurt building (DS14): thin smoke when damaged, two or more fires when critical. */
export function damageEffects(seed, { constructing, damageState }, width, height, tileSize) {
    if (constructing || (damageState !== "damaged" && damageState !== "critical")) return [];
    const longest = Math.max(width, height) / tileSize;
    const scale = Math.min(1.8, Math.max(0.7, longest * 0.4));
    if (damageState === "damaged") {
        return spotsOn(seed, longest >= 4 ? 2 : 1, width, height).map((spot) => ({ ...spot, id: "fx-damage-smoke", animation: "thin", scale }));
    }
    return spotsOn(seed, longest >= 4 ? 4 : longest >= 3 ? 3 : 2, width, height).flatMap((spot, i) => [
        { ...spot, y: spot.y - 14 * scale, id: "fx-damage-smoke", animation: "heavy", scale },
        { ...spot, id: "fx-fire", animation: i % 2 === 0 ? "large" : "small", scale }
    ]);
}

/** Explosions of a building that falls (DS14): a huge one has others after it. */
export function collapseBlasts(seed, size, width, height, tileSize) {
    if (size !== "huge") return [{ x: 0, y: 0, delay: 0, size }];
    const longest = Math.max(width, height) / tileSize;
    return [
        { x: 0, y: -height * 0.1, delay: 0, size },
        ...spotsOn(seed, longest >= 5 ? 5 : 2, width, height).map((spot, i) => ({ ...spot, delay: 120 + i * 130, size: "large" }))
    ];
}
