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

/** The stances on the card of armed units, with their key in core/keyMap.js. What they do: ecs/combat/stances.js. */
export const STANCE_WORDS = Object.freeze({
    aggressive: { label: "Aggressive", action: "stanceAggressive", text: "Aggressive: they go after every enemy they notice, and stay where the fight ends." },
    guard: { label: "Guard", action: "stanceGuard", text: "On guard: they fight whoever comes near their place, and leave the rest alone." },
    return_fire: { label: "Return fire", action: "stanceReturnFire", text: "Return fire: they shoot only at those who shot at them." },
    hold: { label: "Hold", action: "hold", text: "Holding position until the next order." },
    hold_fire: { label: "Hold fire", action: "holdFire", text: "Holding fire: they stay quiet until you tell them to shoot." }
});

/** Where the guards of a moving unit drive, on the escort's card (U47). What they do: ecs/orders/EscortSystem.js. */
export const ESCORT_WORDS = Object.freeze({
    ahead: { label: "Ahead", text: "Ahead: they share out, and about a third of them drive in front." },
    close: { label: "Close by", text: "Close by: they stay at its sides." },
    behind: { label: "Behind", text: "Behind: they follow it." }
});

/** What a troop carrier does on patrol and as an escort (U48). What it means: ecs/transport/CarrierDismountSystem.js. */
export const CARRIER_WORDS = Object.freeze({
    auto: { label: "Unload when needed", text: "On patrol or as an escort, its armed soldiers get out when they are of more use outside, and get back in afterwards." },
    stay: { label: "Stay inside", text: "Nobody gets out until you say so." }
});
