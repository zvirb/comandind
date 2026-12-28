import { buildAlpineBuilding } from "/hd/civilian-alpine-buildings.mjs";

export function buildBuilding(THREE, materials) {
    return buildAlpineBuilding(THREE, materials, { kind: "farmhouse", snow: false });
}
