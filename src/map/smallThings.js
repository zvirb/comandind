/**
 * Fences, lamp posts, stalls and other small things that give way to vehicles and shells (M44, M102).
 * docs/gameplay/small-things.md has the rules.
 *
 * `match.smallThings` is plain data and is saved with the match: `places` holds `[type, x, y, facing, townId, look]` in
 * tiles and never changes its order, and `changed` holds only what isn't whole any more, by place. Pure logic, no PIXI
 * or DOM: ecs/SmallThingsSystem.js steps it. `SMALL_THINGS_DATA` mirrors public/assets/data/small-things.json.
 */

export const SMALL_THINGS_DATA = {
    maxTrustLossPerMinute: 4,
    items: [
        { id: "fence", label: "Garden fence", bendWeight: 2, flattenWeight: 4, debris: "wood", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-fence-wood-picket", "n-small-fence-wood-rail"], desert: ["n-small-fence-wattle-desert", "n-small-fence-wood-board"], winter: ["n-small-fence-wood-winter", "n-small-fence-wattle-winter"] } },
        { id: "fence-corner", label: "Corner of a garden fence", bendWeight: 2, flattenWeight: 4, debris: "wood", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-fence-wood-corner"], desert: ["n-small-fence-wattle-corner", "n-small-fence-wood-corner"], winter: ["n-small-fence-wood-corner", "n-small-fence-wattle-corner"] } },
        { id: "gate", label: "Garden gate", bendWeight: 2, flattenWeight: 4, debris: "wood", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-fence-wood-gate"], desert: ["n-small-fence-wattle-gate", "n-small-fence-wood-gate"], winter: ["n-small-fence-wood-gate", "n-small-fence-wattle-gate"] } },
        { id: "low-wall", label: "Low garden wall", bendWeight: 12, flattenWeight: 12, debris: "masonry", townRepairSeconds: 1350, trustCost: 1, sprites: { temperate: ["n-small-wall-stone", "n-small-wall-brick"], desert: ["n-small-wall-mud"], winter: ["n-small-wall-stone-winter"] } },
        { id: "lamp-post", label: "Lamp post", bendWeight: 2, flattenWeight: 8, debris: "metal", townRepairSeconds: 1350, trustCost: 2, sprites: { temperate: ["n-small-lamppost-green"], desert: ["n-small-lamppost-desert"], winter: ["n-small-lamppost-winter"] } },
        { id: "signpost", label: "Signpost", bendWeight: 2, flattenWeight: 6, debris: "wood", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-signpost-green"], desert: ["n-small-signpost-desert"], winter: ["n-small-signpost-winter"] } },
        { id: "telegraph-pole", label: "Telegraph pole", bendWeight: 4, flattenWeight: 10, debris: "wood", townRepairSeconds: 1800, trustCost: 2, sprites: { temperate: ["n-small-telegraph-pole-green"], desert: ["n-small-telegraph-pole-desert"], winter: ["n-small-telegraph-pole-winter"] } },
        { id: "market-stall", label: "Market stall", bendWeight: 2, flattenWeight: 5, debris: "goods", townRepairSeconds: 900, trustCost: 2, sprites: { temperate: ["n-small-stall-green"], desert: ["n-small-stall-desert"], winter: ["n-small-stall-winter"] } },
        { id: "cart", label: "Handcart", bendWeight: 2, flattenWeight: 5, debris: "wood", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-cart-green"], desert: ["n-small-cart-desert"], winter: ["n-small-cart-winter"] } },
        { id: "cafe-table", label: "Cafe table", bendWeight: 1, flattenWeight: 3, debris: "wood", townRepairSeconds: 450, trustCost: 1, sprites: { temperate: ["n-small-table-chairs-green"], desert: ["n-small-table-chairs-desert"], winter: ["n-small-table-chairs-winter"] } },
        { id: "bench", label: "Park bench", bendWeight: 2, flattenWeight: 4, debris: "wood", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-bench-green"], desert: ["n-small-bench-desert"], winter: ["n-small-bench-winter"] } },
        { id: "dustbin", label: "Dustbin", bendWeight: 1, flattenWeight: 3, debris: "metal", townRepairSeconds: 450, trustCost: 0, sprites: { temperate: ["n-small-bin-galvanized"], desert: ["n-small-bin-wire"], winter: ["n-small-bin-winter"] } },
        { id: "letter-box", label: "Letter box", bendWeight: 2, flattenWeight: 6, debris: "metal", townRepairSeconds: 1350, trustCost: 1, sprites: { temperate: ["n-small-letterbox-pillar"], desert: ["n-small-letterbox-post"], winter: ["n-small-letterbox-winter"] } },
        { id: "crate", label: "Wooden crate", bendWeight: 1, flattenWeight: 3, debris: "wood", townRepairSeconds: 450, trustCost: 0, sprites: { temperate: ["n-small-crate-green"], desert: ["n-small-crate-desert"], winter: ["n-small-crate-winter"] } },
        { id: "barrel", label: "Barrel", bendWeight: 1, flattenWeight: 4, debris: "wood", townRepairSeconds: 450, trustCost: 0, sprites: { temperate: ["n-small-barrel-wood"], desert: ["n-small-barrel-steel"], winter: ["n-small-barrel-winter"] } },
        { id: "fuel-barrel", label: "Fuel barrel", bendWeight: 1, flattenWeight: 4, debris: "metal", townRepairSeconds: 1350, trustCost: 1, sprites: { temperate: ["n-small-barrel-steel"], desert: ["n-small-barrel-steel"], winter: ["n-small-barrel-steel"] } },
        { id: "hydrant", label: "Fire hydrant", bendWeight: 2, flattenWeight: 6, debris: "metal", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-hydrant-green"], desert: ["n-small-hydrant-desert"], winter: ["n-small-hydrant-winter"] } },
        { id: "water-trough", label: "Water trough", bendWeight: 3, flattenWeight: 8, debris: "masonry", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-trough-stone"], desert: ["n-small-trough-desert"], winter: ["n-small-trough-galvanized"] } },
        { id: "washing-line", label: "Washing line", bendWeight: 1, flattenWeight: 2, debris: "wood", townRepairSeconds: 450, trustCost: 1, sprites: { temperate: ["n-small-washing-line-green"], desert: ["n-small-washing-line-desert"], winter: ["n-small-washing-line-winter"] } },
        { id: "tent", label: "Tent", bendWeight: 1, flattenWeight: 3, debris: "wood", townRepairSeconds: 900, trustCost: 2, sprites: { temperate: ["n-small-tent-green"], desert: ["n-small-tent-desert"], winter: ["n-small-tent-winter"] } },
        { id: "shed", label: "Garden shed", bendWeight: 6, flattenWeight: 10, debris: "wood", townRepairSeconds: 1800, trustCost: 2, sprites: { temperate: ["n-small-shed-green"], desert: ["n-small-shed-desert"], winter: ["n-small-shed-winter"] } },
        { id: "bicycle", label: "Parked bicycle", bendWeight: 1, flattenWeight: 2, debris: "metal", townRepairSeconds: 900, trustCost: 1, sprites: { temperate: ["n-small-bicycle-roadster"], desert: ["n-small-bicycle-carrier"], winter: ["n-small-bicycle-winter"] } }
    ]
};

const DEFS = new Map(SMALL_THINGS_DATA.items.map((item) => [item.id, item]));

export const getSmallThingDef = (type) => DEFS.get(type) ?? null;

/** Fences, gates and walls fall away from who drives through them; what stands on a post falls the way it was pushed. */
const PANELS = new Set(["fence", "gate", "low-wall"]);
/** What belongs to a fence or wall, and is drawn to meet the next piece. */
export const isFencePiece = (type) => PANELS.has(type) || type === "fence-corner";

export function createSmallThings(places = []) {
    return {
        places,
        changed: {}, // place -> { to: "bent" | "flat" | "gone", facing, atMs, mendMs }
        seen: {}, // place -> what the player saw there last, where that isn't how it is now. Not part of the match
        trust: {} // side -> { minute, lost }
    };
}

export const conditionOf = (state, place) => state.changed[place]?.to ?? "whole";

/** The picture's direction once something was pushed by (dx, dy). Panels are drawn from above, posts from the side. */
export function fallFacing(type, facing, dx, dy) {
    if (type === "fence-corner") return facing; // it breaks where it stands, and still shows which way its fence ran
    if (PANELS.has(type)) return facing % 2 === 0 ? (dy >= 0 ? 0 : 2) : (dx >= 0 ? 1 : 3);
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 0 : 2;
    return dy >= 0 ? 3 : 1;
}

/** What a vehicle of this weight makes of it: "flat", "bent" or null. */
export function conditionUnder(def, weight) {
    if (weight >= def.flattenWeight) return "flat";
    return weight >= def.bendWeight ? "bent" : null;
}

/** Something breaks, or breaks further. Returns whether it did. */
export function breakThing(state, place, to, { dx = 0, dy = 1, nowMs = 0 } = {}) {
    const [type, , , facing] = state.places[place] ?? [];
    const def = getSmallThingDef(type);
    const before = conditionOf(state, place);
    if (!def || before === "flat" || before === "gone" || before === to) return false;
    state.changed[place] = { to, facing: fallFacing(type, facing, dx, dy), atMs: nowMs, mendMs: nowMs + def.townRepairSeconds * 1000 };
    return true;
}

/** Something else stands there now, so it never comes back. */
export function removeThing(state, place) {
    if (conditionOf(state, place) === "gone") return false;
    state.changed[place] = { to: "gone" };
    return true;
}

/** Townspeople put things right again. Returns the places they mended. */
export function mendThings(state, nowMs, canMend = () => true) {
    const mended = [];
    for (const [place, change] of Object.entries(state.changed)) {
        if (change.to === "gone" || nowMs < change.mendMs || !canMend(state.places[place])) continue;
        delete state.changed[place];
        mended.push(Number(place));
    }
    return mended;
}

/** The trust a side loses for this in the town it belongs to, no more than a few points a minute. */
export function trustLostFor(state, side, type, nowMs) {
    const minute = Math.floor(nowMs / 60_000);
    const last = state.trust[side]?.minute === minute ? state.trust[side].lost : 0;
    const lost = Math.min(getSmallThingDef(type)?.trustCost ?? 0, SMALL_THINGS_DATA.maxTrustLossPerMinute - last);
    if (lost > 0) state.trust[side] = { minute, lost: last + lost };
    return Math.max(0, lost);
}
