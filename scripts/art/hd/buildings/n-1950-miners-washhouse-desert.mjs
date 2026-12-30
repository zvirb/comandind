import { buildTownMiningBuilding } from "/hd/civilian-town-mining-rail.mjs";

export function buildBuilding(THREE, materials) {
    return buildTownMiningBuilding(THREE, materials, { id: "n-1950-miners-washhouse-desert" });
}
