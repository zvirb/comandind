import { buildVillageExtrasBuilding } from "/hd/civilian-village-extras.mjs";

export function buildBuilding(THREE, materials) {
    return buildVillageExtrasBuilding(THREE, materials, { kind: "tiny-post-office" });
}
