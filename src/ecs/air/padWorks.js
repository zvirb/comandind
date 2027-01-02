/**
 * What the helicopters at a helipad do by themselves (U38, docs/gameplay/helicopters-by-themselves.md).
 * Kept apart from PadWorkSystem without systems, because orders and cards ask too.
 */

import { BuildingComponent } from "../Component.js";
import { canonicalBuildingRole } from "../building/BuildingParts.js";
import { isHelipad, ownerOfPad } from "../building/helipads.js";

export const PAD_WORKS = Object.freeze({
    FREIGHT: "freight", // crates of what another base lacks
    SQUADS: "squads", // new soldiers to the rally point
    WOUNDED: "wounded", // badly wounded soldiers out of the fight
    MECHANIC: "mechanic", // a mechanic to a vehicle that stands broken
    FUEL: "fuel" // a crate of fuel to vehicles that ran dry
});

/** What the player can choose: one work, what the building beside it is for, or none. */
export const PAD_CHOICES = Object.freeze(["auto", ...Object.values(PAD_WORKS), "none"]);

const WORK_OF_ROLE = Object.freeze({
    hq: PAD_WORKS.FREIGHT,
    barracks: PAD_WORKS.SQUADS,
    "field-hospital": PAD_WORKS.WOUNDED,
    repair: PAD_WORKS.MECHANIC,
    "supply-depot": PAD_WORKS.FUEL
});

export const padChoiceOf = (pad) => pad?.getComponent(BuildingComponent)?.padWork?.work ?? "auto";

/** The work of a pad now, or null. */
export function workOfPad(world, pad, buildingDefs) {
    if (!isHelipad(pad, buildingDefs)) return null;
    const choice = padChoiceOf(pad);
    if (choice === "none") return null;
    if (choice !== "auto") return choice;
    const owner = ownerOfPad(world, pad);
    return (owner && WORK_OF_ROLE[canonicalBuildingRole(owner, buildingDefs)]) ?? null;
}

/** The player's choice for a pad: its work, and the depot of the base that its crates always go to, or null for the one that needs them most. */
export function setPadWork(pad, { work, toId = null }) {
    pad.getComponent(BuildingComponent).padWork = { work, toId };
}
