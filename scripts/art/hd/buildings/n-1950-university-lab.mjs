import { buildCapturableBuilding } from "/hd/civilian-capturable.mjs";

export function buildBuilding(THREE, materials) {
    return buildCapturableBuilding(THREE, materials, { kind: "university-lab" });
}
