import { buildBazaarLaneProp } from "/hd/civilian-bazaar.mjs";

export function buildBuilding(THREE, materials) {
    return buildBazaarLaneProp(THREE, materials, { kind: "bazaar-lane-sacks-pots", seed: 3292 });
}
