/** Which picture belongs to which moment of a fight or a building (DS14, DS16). Plain logic, no PIXI. */

import { EXPLOSIONS, WEAPON_EFFECTS } from "../theme/art.js";

const EXPLOSION = "fx-explosions";
/** Weapons that no design row names yet look like the common one of their kind. */
const BY_PROJECTILE = Object.freeze({ instant: "machine-gun", ballistic: "main-cannon", homing: "rocket" });

export function weaponLook(weapon) {
    if (WEAPON_EFFECTS[weapon?.id]) return WEAPON_EFFECTS[weapon.id];
    if (weapon?.trajectory === "ballistic" && weapon?.projectile?.type === "ballistic") {
        return WEAPON_EFFECTS["artillery-shell"];
    }
    return WEAPON_EFFECTS[BY_PROJECTILE[weapon?.projectile?.type] ?? "rifle"];
}

/** Shells and flashes are drawn larger than they are shown, so they stay sharp when a player zooms in. */
const SHOT = Object.freeze({ id: "fx-projectiles", scale: 0.5 });

/** True if `weapon` is a Geneva Cherenkovite catalyst sprayer (GV113 / Q87). */
export function isCherenkoviteSprayer(weapon) {
    return weapon?.id === "chem-sprayer-lance"
        || weapon?.id === "chem-sprayer-jet"
        || weapon?.seedsCrystal === true;
}

/** Organic-to-crystal bloom picture descriptor (GV113 / AB33, 4 non-gory variants). */
export function bloomPicture(variant = 1) {
    return { id: "fx-cherenkovite-bloom", animation: `organic-bloom-${version(variant, 4)}`, scale: 1, clear: 2000 };
}

/** Ground-seeding stage overlay descriptor (0..3, GV113 / AB33). */
export function groundSeedPicture(stage = 0) {
    return { id: "fx-cherenkovite-bloom", animation: "ground-seed", frame: Math.max(0, Math.min(3, Math.trunc(stage))), scale: 1 };
}

/** UN flamethrower steam-and-ash burn-off sequence descriptor (GV113 / AB33). */
export function flameBurnoffPicture() {
    return { id: "fx-cherenkovite-bloom", animation: "flame-burnoff", scale: 1, clear: 750 };
}

/**
 * `{ id, animation, frame }` of a shot under way. `frame` is null when it flickers by itself; bullets go from light to heavy.
 * `arc` is how much of the engine's height is shown: tank guns shoot almost flat.
 */
export function shotPicture(weapon) {
    if (isCherenkoviteSprayer(weapon)) {
        return { id: "fx-cherenkovite-spray", animation: weapon?.id === "chem-sprayer-jet" ? "spray-jet" : "spray-lance", scale: 0.5, frame: null, arc: 0 };
    }
    const look = weaponLook(weapon);
    switch (look.projectile) {
    case "shell": return { ...SHOT, animation: look.width > 5 ? "shell-heavy" : look.width > 4 ? "shell-main" : "shell-light", frame: null, arc: 0.2 };
    case "lob": return { ...SHOT, animation: "artillery-lob", frame: 0 };
    case "drop": return { ...SHOT, animation: "bomb", frame: 0 };
    case "rocket": return { ...SHOT, animation: look.family === "flak" ? "missile" : "rocket", frame: null, smokes: true };
    default: return { ...SHOT, animation: "tracer", frame: look.width > 2 ? 2 : look.width > 1.5 ? 1 : 0, light: true };
    }
}

/**
 * The bright trail behind a shot, so that it can be seen at every zoom (C34). Lengths and widths are px:
 * `long` and `wide` on the map, `minLong` and `minWide` on the screen. `hot` is the colour at the head, `tint`
 * that of the tail. Bullets are thin and yellow, shells thick and orange with a white head, rockets a long pale
 * tail behind a red flame, and a beam is one blue line from the gun to what it hits.
 */
export const TRAILS = Object.freeze({
    bullet: Object.freeze({ long: 50, wide: 2, minLong: 26, minWide: 2, tint: 0xffb020, hot: 0xfff3b0 }),
    shell: Object.freeze({ long: 44, wide: 4, minLong: 28, minWide: 3, tint: 0xff6a10, hot: 0xffffff }),
    rocket: Object.freeze({ long: 64, wide: 4, minLong: 36, minWide: 2.5, tint: 0xf1ece2, hot: 0xff4a1c }),
    beam: Object.freeze({ long: Infinity, wide: 3, minLong: 16, minWide: 2, tint: 0x35c8ff, hot: 0xe6fbff })
});

/** Which trail a weapon's shots have, or null for what is dropped, sprayed or runs under water. */
export function trailOf(weapon) {
    if (isCherenkoviteSprayer(weapon) || /flamethrower|torpedo|petrol|flask|bomb|grenade|charge|petard/.test(weapon?.id ?? "")) return null;
    if (/rocket|bazooka/.test(weapon?.id ?? "")) return TRAILS.rocket;
    switch (weaponLook(weapon).projectile) {
    case "drop": return null;
    case "shell": case "lob": return TRAILS.shell;
    case "rocket": return TRAILS.rocket;
    case "arc": case "beam": return TRAILS.beam;
    default: return TRAILS.bullet;
    }
}

/** Of a soldier's shots one in so many has a trail: twenty of them would cover the picture with lines. */
export const TRAIL_EVERY = 3;
/** From this length of flame on, in px, a gun blows up dust below it. */
const DUST_FROM = 20;
/** A gun's flame is at least so long on the screen, in px: a soldier's, and that of anything larger. */
const MIN_FLASH = 8;
const MIN_LARGE_FLASH = 14;

/** The dust a large gun blows up below its muzzle, or null for a small one. */
export function muzzleDust(weapon, pick = 0) {
    if (isCherenkoviteSprayer(weapon) || weaponLook(weapon).flash < DUST_FROM) return null;
    const { burst: _none, clear: _clear, ...dust } = explosionPicture("small", { pick });
    return { ...dust, scale: dust.scale * 0.7, ms: 420 };
}

/** How many times larger a flash is drawn while the camera is at `zoom`, so that it can still be seen. */
export function flashGrowth(weapon, zoom = 1) {
    const { flash } = weaponLook(weapon);
    if (flash <= 0 || !(zoom > 0)) return 1;
    return Math.max(1, (flash >= 14 ? MIN_LARGE_FLASH : MIN_FLASH) / (flash * zoom));
}

/** One puff of the smoke that a rocket leaves behind. */
export function puffPicture(pick = 0) {
    return { id: "fx-projectiles", animation: `puff-${version(pick, 4)}`, scale: 0.5 };
}

/** Versions of each gun flash, the length of its flame in px of art, and how long it shows with its smoke (scripts/art/hd/fx). */
const FLASHES = Object.freeze({
    ballistic: { versions: 4, px: 22, ms: 80 }, "explosive-small": { versions: 4, px: 36, ms: 460 },
    "explosive-heavy": { versions: 4, px: 46, ms: 640 }, rocket: { versions: 3, px: 30, ms: 560 },
    flak: { versions: 3, px: 30, ms: 340 }, arc: { versions: 0, px: 26, ms: 80 }
});
const FLAME_MS = 80;

/** The flash at a gun's muzzle and its smoke, or null for bombs. `burst` is the light it throws on the ground. */
export function muzzlePicture(weapon, pick = 0) {
    if (isCherenkoviteSprayer(weapon)) {
        return { id: "fx-cherenkovite-spray", animation: weapon?.id === "chem-sprayer-jet" ? "spray-jet" : "spray-lance", scale: 1, ms: 460 };
    }
    const { family, flash } = weaponLook(weapon);
    if (flash <= 0) return null;
    const name = family === "explosive" ? (flash >= 24 ? "explosive-heavy" : "explosive-small") : family;
    const { versions, px, ms } = FLASHES[name];
    return {
        id: "fx-muzzle-flash", animation: versions ? `${name}-${version(pick, versions)}` : name, scale: flash / px, ms,
        burst: flash >= 14 ? { radius: flash, fire: FLAME_MS, pieces: 0 } : undefined
    };
}

/** Which of several versions a number stands for, from 1. */
function version(pick, versions) {
    return 1 + Math.abs(Math.trunc(pick)) % versions;
}

/** How many versions of each explosion there are, and how many px of art one radius of it takes (scripts/art/hd/fx). */
const BLASTS = Object.freeze({
    "ground-small": { versions: 4, px: 22 }, "ground-medium": { versions: 4, px: 38 },
    "fire-small": { versions: 3, px: 22 }, "fire-medium": { versions: 4, px: 38 },
    "ground-large": { versions: 4, px: 60 }, "ground-huge": { versions: 3, px: 84 },
    "air-small": { versions: 4, px: 22 }
});

/**
 * An explosion of a DS16 size: the picture, its scale and what flies out of it.
 * `kind` is "ground" for earth thrown up, "fire" for something that burns and
 * "air" for flak; the large ones have both fire and earth. `pick` chooses the version.
 */
export function explosionPicture(size, { kind = "ground", pick = 0 } = {}) {
    const { radius, clear, fire, debris } = EXPLOSIONS[size];
    const name = size === "large" || size === "huge" ? `ground-${size}` : `${kind}-${size}`;
    const { versions, px } = BLASTS[name];
    return {
        id: EXPLOSION, animation: `${name}-${version(pick, versions)}`, scale: radius / px, clear,
        burst: { radius, fire, pieces: kind === "air" ? 0 : debris }
    };
}

/** What a hit looks like: shells and rockets burst on what they hit, lobbed shells and bombs in the soil. Bullets kick up a little dust. */
export function impactPicture(weapon, pick = 0) {
    if (isCherenkoviteSprayer(weapon)) {
        return { id: "fx-cherenkovite-bloom", animation: "ground-seed", scale: 0.9, clear: 520, minor: true };
    }
    const { impact, projectile } = weaponLook(weapon);
    if (impact === "burst") return explosionPicture("small", { kind: "air", pick });
    const kind = projectile === "lob" || projectile === "drop" ? "ground" : "fire";
    if (Object.hasOwn(EXPLOSIONS, impact)) return explosionPicture(impact, { kind, pick });
    const { burst: _none, ...dust } = explosionPicture("small", { pick });
    return { ...dust, scale: dust.scale * 0.45, clear: 250, minor: true };
}

/**
 * Which frames of its sheet a building shows. `frame` is null when the animation runs by itself.
 * `blend` (0-1) is how far a rising building is from this stage to the next.
 */
export function buildingPicture({ constructing, constructionProgress = 0, damageState, powered, working = false }, buildFrames = 8) {
    if (constructing) {
        const at = Math.min(1, Math.max(0, constructionProgress)) * buildFrames;
        const frame = Math.min(buildFrames - 1, Math.floor(at));
        return { animation: "build", frame, blend: at - frame };
    }
    if (damageState === "damaged" || damageState === "critical") return { animation: damageState, frame: null };
    if (powered === false) return { animation: "unpowered", frame: null };
    return { animation: working ? "active" : "idle", frame: null };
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
    const pick = (i, versions) => version(Math.trunc(hash(seed, i + 90) * versions) + i, versions);
    if (damageState === "damaged") {
        return spotsOn(seed, longest >= 4 ? 2 : 1, width, height)
            .map((spot, i) => ({ ...spot, id: "fx-damage-smoke", animation: `thin-${pick(i, 3)}`, scale }));
    }
    return spotsOn(seed, longest >= 4 ? 4 : longest >= 3 ? 3 : 2, width, height).flatMap((spot, i) => [
        { ...spot, y: spot.y - 14 * scale, id: "fx-damage-smoke", animation: `heavy-${pick(i, 4)}`, scale },
        { ...spot, id: "fx-fire", animation: i % 2 === 0 ? `large-${pick(i, 4)}` : `small-${pick(i, 3)}`, scale }
    ]);
}

/** A piece thrown out of an explosion, `age` ms after it: where it is from the middle, in px, or null once it is gone (DS16). */
export function pieceAt(seed, i, age, { radius, clear }) {
    const life = clear * (0.45 + hash(seed, i) * 0.35);
    if (age < 0 || age >= life) return null;
    const angle = hash(seed, i + 100) * Math.PI * 2;
    const reach = radius * (0.7 + hash(seed, i + 200) * 0.9);
    const part = age / life;
    // One high arc, then a short hop where it lands
    const hop = part < 0.72 ? { part: part / 0.72, height: 1 } : { part: (part - 0.72) / 0.28, height: 0.16 };
    const height = radius * (0.7 + hash(seed, i + 300) * 0.8) * hop.height * 4 * hop.part * (1 - hop.part);
    return {
        x: Math.cos(angle) * reach * part,
        y: Math.sin(angle) * reach * part * Math.SQRT1_2 - height,
        size: 1.5 + hash(seed, i + 400) * Math.min(3, radius / 16),
        rotation: hash(seed, i + 500) * 6 + part * 14,
        hot: part < 0.4 && hash(seed, i + 600) < 0.5
    };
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
