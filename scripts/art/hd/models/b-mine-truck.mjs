import { tipper } from "../quarry-tipper.mjs";

// Long-bonnet surplus lorry with timber extensions on the ore bed.
export function buildUnit(T, materials) {
    const truck = tipper(T, materials, "B");
    const {root, cab, box, sides, paint, shade, metal, trim, tire, team} = truck;
    cab(0, -1.29, 2.06, 1.14, 1.15);
    box(root, paint, 1.47, 0.83, 1.25, 0, 1.39, -2.42);
    box(root, team, 0.56, 0.06, 1.18, 0, 1.83, -2.42);
    box(root, tire, 1.14, 0.58, 0.14, 0, 1.38, -3.02);
    for (let i=-4; i<=4; i++) box(root, trim, 0.055, 0.59, 0.06, i*0.12, 1.38, -3.11);
    box(root, metal, 2.31, 0.21, 0.25, 0, 0.87, -3.08);
    for (const s of sides) {
        box(root, shade, 0.63, 0.16, 1.68, s*1.04, 1.18, -2.02);
        box(root, materials.createEmissiveMaterial("#ffdfae", 1.5), 0.21, 0.21, 0.15, s*0.91, 1.38, -2.85);
    }
    return truck;
}
