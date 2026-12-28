import { buildBackyardPiece } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildBackyardPiece(THREE, materials, { kind: "yard-washing", snow: false, seed: 3934 });
}
