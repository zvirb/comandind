/**
 * Pure helpers for reading the manifest written by `npm run atlas`
 * (scripts/atlas/buildAtlases.js). No PIXI, so they can be unit tested.
 */
import { BASE_URL } from "../utils/buildInfo.js";

export const ATLAS_BASE_PATH = `${BASE_URL}assets/atlases`;
export const ATLAS_MANIFEST_VERSION = 1;

/**
 * Nearest drawn facing for a heading.
 * @param {number} rotation radians as used by TransformComponent: 0 is right, clockwise on screen
 * @param {number} facings how many directions the sprite has (0 is up, clockwise)
 */
export function facingForRotation(rotation, facings) {
    if (facings <= 1 || !Number.isFinite(rotation)) return 0;
    const turns = (rotation + Math.PI / 2) / (Math.PI * 2);
    return ((Math.round(turns * facings) % facings) + facings) % facings;
}

/** The heading in the middle of a facing, the other way round. */
export function headingOfFacing(facing, facings) {
    return facing / facings * Math.PI * 2 - Math.PI / 2;
}

/** The requested animation, or idle, or whatever the sprite has. */
export function resolveAnimation(sprite, name) {
    const { animations } = sprite;
    if (Object.hasOwn(animations, name)) return name;
    return Object.hasOwn(animations, "idle") ? "idle" : Object.keys(animations)[0];
}

/** Every frame index a sprite uses, base and team mask, without repeats. */
export function spriteFrameIndexes(sprite) {
    const used = new Set();
    for (const { frames, team = [] } of Object.values(sprite.animations)) {
        for (const list of [...frames, ...team]) list.forEach((index) => used.add(index));
    }
    return [...used];
}

/** Indexes of the atlas pages a sprite needs. */
export function spritePages(manifest, sprite) {
    return [...new Set(spriteFrameIndexes(sprite).map((index) => manifest.frames[index][0]))];
}

/**
 * Indexes of the atlas pages a sprite needs for a subset of facing indices
 * (0..sprite.facings-1). Used by CV34 so matches load only the facings their towns use.
 */
export function spritePagesForFacings(manifest, sprite, facings) {
    if (!facings || facings.length === 0) return spritePages(manifest, sprite);
    const wanted = new Set(facings);
    const used = new Set();
    for (const { frames, team = [] } of Object.values(sprite.animations)) {
        for (const f of wanted) {
            if (frames[f]) frames[f].forEach((index) => used.add(index));
            if (team[f]) team[f].forEach((index) => used.add(index));
        }
    }
    return [...new Set([...used].map((index) => manifest.frames[index][0]))];
}
