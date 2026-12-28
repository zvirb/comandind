import { buildFriendlyBuilding } from "/hd/civilian-friendly-buildings.mjs";

export function buildBuilding(THREE, materials) {
    return buildFriendlyBuilding(THREE, materials, { kind: "guides-hut", kitId: "european-brick" });
}
