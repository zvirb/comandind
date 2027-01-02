/**
 * The five picture sets made by `npm run atlas` (P06): the full-size drawings
 * (Ultra) and four smaller copies for weaker computers. A match loads one set.
 * No PIXI or canvas here, so the packer and the game share it.
 */

/**
 * How large each set keeps a picture, as a share of its width and height.
 * `sharp` is for pictures drawn with two picture pixels per screen pixel
 * (`density` 2, nearly all units); `plain` for the rest, which have one and
 * would blur first (buildings, shared art, the largest units).
 */
export const PICTURE_SETS = Object.freeze([
    Object.freeze({ id: "ultra", name: "Ultra", sharp: 1, plain: 1 }),
    Object.freeze({ id: "high", name: "High", sharp: 0.75, plain: 1 }),
    Object.freeze({ id: "medium", name: "Medium", sharp: 0.5, plain: 0.75 }),
    Object.freeze({ id: "low", name: "Low", sharp: 0.375, plain: 0.5 }),
    Object.freeze({ id: "very-low", name: "Very low", sharp: 0.25, plain: 0.375 })
]);

export const FULL_PICTURE_SET = "ultra";

/** Sets that keep only every second picture of a soldier's run (the game copes with fewer). */
const THIN_RUN_SETS = new Set(["low", "very-low"]);

/** The set with this id, or null. */
export function pictureSet(id) {
    return PICTURE_SETS.find((set) => set.id === id) ?? null;
}

/** The set id to use for a wish that may be missing or misspelt: Ultra unless a known set is named. */
export function resolvePictureSet(id) {
    const wish = typeof id === "string" ? id.trim().toLowerCase().replace(/[\s_]+/g, "-") : "";
    return pictureSet(wish)?.id ?? FULL_PICTURE_SET;
}

/** Folder of a set below the atlas folder: Ultra stays at the top, as before the sets. */
export function pictureSetFolder(id) {
    return id === FULL_PICTURE_SET ? "" : id;
}

/**
 * Share of the full width and height that a set keeps of one sprite, from its sprite.json `density`.
 * The build menu's thumbnails (`cameos`) are drawn by the page, not the match, and stay full size.
 */
export function pictureScale(setId, density = 1, group = "") {
    const set = pictureSet(setId);
    if (!set) throw new Error(`Unknown picture set '${setId}'`);
    if (group === "cameos") return 1;
    return density >= 2 ? set.sharp : set.plain;
}

/**
 * Which pictures of an animation a set keeps: every one, or every second one
 * of a soldier's run (`move` with 12 or more pictures, an even number).
 * @returns {number} step between kept pictures, 1 or 2
 */
export function pictureStep(setId, group, animation, frames) {
    if (!THIN_RUN_SETS.has(setId)) return 1;
    return group === "units" && animation === "move" && frames >= 12 && frames % 2 === 0 ? 2 : 1;
}

/**
 * The sets to try, best first, when `id` is missing (a site that leaves some out
 * to stay within its size limit): `id`, then the nearest ones, a smaller one
 * before a larger one at the same distance, as a weak computer needs it more.
 */
export function pictureSetFallbacks(id) {
    const at = Math.max(0, PICTURE_SETS.findIndex((set) => set.id === resolvePictureSet(id)));
    return PICTURE_SETS.map((set, index) => ({ set, index }))
        .sort((a, b) => Math.abs(a.index - at) - Math.abs(b.index - at) || b.index - a.index)
        .map(({ set }) => set.id);
}

/**
 * Which sets a site of at most `budget` bytes can hold: always the full-size
 * one, then the smaller ones from the smallest up while they fit.
 * @param {Object<string, number>} sizes bytes of each set
 * @param {number} budget bytes for all sets together
 * @returns {string[]} set ids, in PICTURE_SETS order
 */
export function pictureSetsThatFit(sizes, budget) {
    const kept = new Set([FULL_PICTURE_SET]);
    let used = sizes[FULL_PICTURE_SET] ?? 0;
    for (const { id } of [...PICTURE_SETS].reverse()) {
        if (kept.has(id) || !(id in sizes)) continue;
        if (used + sizes[id] > budget) break;
        kept.add(id);
        used += sizes[id];
    }
    return PICTURE_SETS.map(({ id }) => id).filter((id) => kept.has(id));
}
