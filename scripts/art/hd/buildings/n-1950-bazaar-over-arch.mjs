import { buildBazaarOverLane } from "/hd/civilian-bazaar.mjs";

export function buildBuilding(THREE, materials) {
    return buildBazaarOverLane(THREE, materials, { kind: "bazaar-over-arch", seed: 3201 });
}
