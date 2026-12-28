import { buildFriendlyBuilding } from "/hd/civilian-friendly-buildings.mjs";

export function buildBuilding(THREE, materials) {
    return buildFriendlyBuilding(THREE, materials, { kind: "repair-yard", kitId: "european-brick" });
}
