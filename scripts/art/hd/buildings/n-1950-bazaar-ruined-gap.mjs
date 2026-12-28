import { buildBazaarRuinedGap } from "/hd/civilian-bazaar.mjs";

export function buildBuilding(THREE, materials) {
    return buildBazaarRuinedGap(THREE, materials, { seed: 3199 });
}
