import { buildBackyardPiece } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildBackyardPiece(THREE, materials, { kind: "yard-washing", snow: true, seed: 3984 });
}
