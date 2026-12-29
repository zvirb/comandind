import { buildBackyardPiece } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildBackyardPiece(THREE, materials, { kind: "yard-coal-bunker", snow: false, seed: 3941 });
}
