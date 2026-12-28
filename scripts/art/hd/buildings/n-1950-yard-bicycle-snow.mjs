import { buildBackyardPiece } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildBackyardPiece(THREE, materials, { kind: "yard-bicycle", snow: true, seed: 4005 });
}
