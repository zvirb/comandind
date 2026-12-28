import { tipper } from "../quarry-tipper.mjs";

// Swiss cab-over tractor, articulated drawbar and steel tipping tub.
export function buildUnit(T, materials) {
    const truck = tipper(T, materials, "C");
    const {root, box, drum, cab, sides, paint, shade, team, metal} = truck;
    cab(0, -1.94, 2.37, 1.68, 1.12);
    drum(root, metal, 0.35, 1.24, 0, 1.15, -0.78);
    box(root, shade, 2.54, 0.26, 0.28, 0, 0.94, -2.83);
    for (let i=0; i<4; i++) box(root, shade, 1.27, 0.061, 0.09, 0, 1.31+i*0.12, -2.79);
    for (const s of sides) {
        box(root, paint, 0.67, 0.19, 1.03, s*1.04, 1.16, -2.23);
        box(root, team, 0.38, 0.07, 1.55, s*0.67, 2.66, -1.95);
        box(root, metal, 0.17, 0.31, 0.13, s*1.32, 2.19, -2.55);
    }
    return truck;
}
