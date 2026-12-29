import { buildBazaarHillSteps } from "/hd/civilian-bazaar.mjs";

export function buildBuilding(THREE, materials) {
    return buildBazaarHillSteps(THREE, materials, { kind: "bazaar-hill-steps", seed: 3290 });
}
