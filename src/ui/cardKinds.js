/**
 * The one table of what stands on the card of each kind of building, and of the
 * icons in the strip that open those cards (docs/design-system/click-for-options.md).
 *
 * `capability` is what a building must be able to do, `makes` what its card
 * offers, `action` the name of its key in core/keyMap.js. The headquarters has two
 * pages, so it has two icons. A job that adds a producer adds a line here and a
 * key there, and gets its card and its icon.
 */

import { hasBuildingCapability } from "../data/capabilities.js";

export const CARD_KINDS = Object.freeze([
    { id: "base", label: "Buildings", action: "cardBase", capability: "headquarters", makes: "building", page: "buildings" },
    { id: "defence", label: "Defences", action: "cardDefence", capability: "headquarters", makes: "building", page: "defences" },
    { id: "infantry", label: "Infantry", action: "cardInfantry", capability: "build-infantry", makes: "unit" },
    { id: "vehicles", label: "Vehicles", action: "cardVehicles", capability: "build-vehicles", makes: "unit" },
    { id: "air", label: "Aircraft", action: "cardAir", capability: "build-air", makes: "unit" },
    { id: "ships", label: "Ships", action: "cardShips", capability: "build-naval", makes: "unit", onlyWithYard: true }
].map(Object.freeze));

/** Guns and walls have a page of their own. */
export function isDefence(def, buildingDefs) {
    return Boolean(def?.weapon || def?.weapons?.length || hasBuildingCapability(def?.id, "wall", buildingDefs));
}

/** The page of the headquarters that offers this building type. */
export const pageOf = (def, buildingDefs) => (isDefence(def, buildingDefs) ? "defences" : "buildings");
