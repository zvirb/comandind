import { buildBazaarHouseByPreset } from "/hd/civilian-bazaar.mjs";

export function buildBuilding(THREE, materials) {
    return buildBazaarHouseByPreset(THREE, materials, 18, 3101);
}
