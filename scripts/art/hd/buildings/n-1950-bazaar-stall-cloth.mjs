import { buildBazaarLaneProp } from "/hd/civilian-bazaar.mjs";

export function buildBuilding(THREE, materials) {
    return buildBazaarLaneProp(THREE, materials, { kind: "bazaar-stall-cloth", seed: 3278 });
}
