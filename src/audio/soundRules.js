/** Which sound belongs to which moment, from where it is heard, and how hot the fighting is (DS18). Plain logic, no Web Audio. */

import { dbToGain } from "./audioSettings.js";
import { weaponLook } from "../rendering/effectLooks.js";

/** The gun sound of each weapon in weapons.json. */
export const WEAPON_SOUNDS = Object.freeze({
    rifle: "weapon-rifle",
    "machine-gun": "weapon-machine-gun",
    "light-gun": "weapon-light-gun",
    "light-cannon": "weapon-light-cannon",
    "main-cannon": "weapon-main-cannon",
    "turret-gun": "weapon-main-cannon",
    "heavy-cannon": "weapon-heavy-cannon",
    "artillery-shell": "weapon-artillery",
    rocket: "weapon-rocket",
    "air-missile": "weapon-missile",
    "aa-missile": "weapon-missile",
    flak: "weapon-flak",
    bomb: "weapon-bomb",
    "special-2-gun": "weapon-precision",
    arc: "weapon-beam",
    beam: "weapon-beam"
});
const BY_PROJECTILE = Object.freeze({ instant: "weapon-machine-gun", ballistic: "weapon-main-cannon", homing: "weapon-rocket" });

/** A weapon that has no sound of its own yet sounds like the common one of its kind. */
export function weaponSound(weapon) {
    if (WEAPON_SOUNDS[weapon?.id]) return WEAPON_SOUNDS[weapon.id];
    if (weapon?.trajectory === "ballistic") {
        return weapon?.id === "rocket-salvo" ? "weapon-rocket" : "weapon-artillery";
    }
    return BY_PROJECTILE[weapon?.projectile?.type] ?? "weapon-rifle";
}

/** What a hit sounds like: as large as the explosion that is drawn for it. */
export function impactSound(weapon) {
    const { impact } = weaponLook(weapon);
    if (impact === "burst") return "explosion-air";
    return ["small", "medium", "large", "huge"].includes(impact) ? `explosion-${impact}` : "hit-bullet";
}

/** When all voices are in use, the lowest of these goes first. */
export function priorityOf(id) {
    if (/^explosion-(large|huge)|^building-(collapse|placed|sold)|^unit-|^supply-/.test(id)) return 3;
    if (/^explosion-|^weapon-(heavy|artillery|main)|^vehicle-/.test(id)) return 2;
    return id === "hit-bullet" || id === "building-hammer" || id === "crystal-gather" ? 0 : 1;
}

/** How far to the side the edge of the screen sounds, and the edge of what is heard at all, in half screens. */
const EDGE_PAN = 0.75;
export const HEARING_RANGE = 1.5;
const FAR_GAIN = dbToGain(-18);

/**
 * Where a spot of the map is heard: `{ pan, gain }`, or null when it is too far
 * away. `view` is the part of the map on the screen. Loud things (`carries`)
 * are still heard faintly from anywhere.
 */
export function hearFrom({ x, y, width, height }, spot, { carries = false } = {}) {
    const dx = (spot.x - x - width / 2) / (width / 2);
    const dy = (spot.y - y - height / 2) / (height / 2);
    const away = Math.max(Math.abs(dx), Math.abs(dy));
    if (away > HEARING_RANGE && !carries) return null;
    const out = Math.min(1, Math.max(0, (away - 1) / (HEARING_RANGE - 1)));
    return { pan: Math.min(1, Math.max(-1, dx)) * EDGE_PAN, gain: FAR_GAIN ** out };
}

/** Fighting cools to half in this time. */
const HALF_LIFE_MS = 7000;
/** When the music changes: up at `from`, back below `to` once it has stayed there for `calmMs`. */
export const MOOD_STEPS = Object.freeze([
    Object.freeze({ mood: "calm" }),
    Object.freeze({ mood: "skirmish", from: 0.25, to: 0.08, calmMs: 10000 }),
    Object.freeze({ mood: "climax", from: 0.62, to: 0.35, calmMs: 8000 })
]);

/** How hot the fighting is, 0 to 1, and which music goes with it. */
export class BattleHeat {
    constructor() {
        this.heat = 0;
        this.step = 0;
        this.coolMs = 0;
    }

    /** The hotter it is already, the less one more shot adds, so a duel counts and only a great battle comes near 1. */
    add(amount) {
        this.heat += Math.min(1, amount) * (1 - this.heat) ** 2;
    }

    update(ms) {
        this.heat *= 0.5 ** (ms / HALF_LIFE_MS);
        while (this.step < MOOD_STEPS.length - 1 && this.heat >= MOOD_STEPS[this.step + 1].from) {
            this.step++;
            this.coolMs = 0;
        }
        const { to, calmMs } = MOOD_STEPS[this.step];
        this.coolMs = this.step > 0 && this.heat < to ? this.coolMs + ms : 0;
        if (this.step > 0 && this.coolMs >= calmMs) {
            this.step--;
            this.coolMs = 0;
        }
        return this.mood;
    }

    get mood() {
        return MOOD_STEPS[this.step].mood;
    }
}
