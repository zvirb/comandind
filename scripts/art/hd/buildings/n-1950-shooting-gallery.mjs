import { buildAmusementBuilding } from "/hd/civilian-amusement.mjs";

export function buildBuilding(THREE, materials) {
    return buildAmusementBuilding(THREE, materials, { kind: "shooting-gallery" });
}
