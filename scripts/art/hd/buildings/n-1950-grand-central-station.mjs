import { buildMajorCityTradeBuilding } from "/hd/civilian-major-city-trade.mjs";

export function buildBuilding(THREE, materials) {
    return buildMajorCityTradeBuilding(THREE, materials, { kind: "grand-central-station" });
}
