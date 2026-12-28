import { buildFriendlyBuilding } from "/hd/civilian-friendly-buildings.mjs";

export function buildBuilding(THREE, materials) {
    return buildFriendlyBuilding(THREE, materials, { kind: "guest-house", kitId: "european-brick" });
}
