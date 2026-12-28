import { buildFriendlyBuilding } from "/hd/civilian-friendly-buildings.mjs";

export function buildBuilding(THREE, materials) {
    return buildFriendlyBuilding(THREE, materials, { kind: "doctors-house", kitId: "european-brick" });
}
