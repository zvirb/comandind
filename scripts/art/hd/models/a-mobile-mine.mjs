import { quarryChassis, miningRig } from "../quarry-parts.mjs";

// UNCC steam shovel. Folding lattice jib with a cable-operated dipper.
export function buildUnit(T, materials) {
    const parts = quarryChassis(T, materials, "A", true);
    const {root, box, group, drum, cab, sides, paint, shade, tire, team, metal, yellow} = parts;
    const pose = miningRig(parts);
    cab(-0.67, -0.37, 1.24, 2.09);
    box(root, paint, 1.07, 1.01, 1.95, 0.51, 1.6, -0.1);
    for (let i = 0; i < 9; i++) {
        box(root, shade, 0.05, 0.68, 0.065, 1.06, 1.63, -0.89 + i*0.19);
    }
    box(root, tire, 0.24, 1.24, 0.24, 0.65, 2.32, 0.45);
    box(root, metal, 0.37, 0.19, 0.37, 0.65, 2.96, 0.45);
    box(root, team, 1.16, 0.08, 0.38, 0.55, 2.16, 0.01);
    const jib = group(root, 0.34, 1.36, -0.93);
    for (const s of sides) {
        for (const h of sides) box(jib, yellow, 0.095, 0.1, 2.42, s*0.33, h*0.24, -1.21);
        for (let i=0; i<5; i++) {
            const brace = box(jib, shade, 0.08, 0.09, 0.69, s*0.33, 0, -0.24-i*0.48);
            brace.rotation.x = (i%2 ? 1 : -1)*0.79;
        }
    }
    drum(jib, metal, 0.22, 0.88, 0, 0, -2.36);
    const dipper = group(jib, 0, 0, -2.36);
    box(dipper, metal, 0.27, 1.52, 0.26, 0, -0.73, 0);
    for (const s of sides) box(dipper, tire, 0.045, 1.42, 0.045, s*0.3, -0.71, 0);
    box(dipper, yellow, 1.24, 0.64, 0.18, 0, -1.48, -0.21);
    box(dipper, metal, 1.24, 0.13, 0.67, 0, -1.74, 0.07);
    for (const s of sides) box(dipper, yellow, 0.12, 0.64, 0.62, s*0.57, -1.48, 0.06);
    for (let i=-2; i<=2; i++) box(dipper, shade, 0.13, 0.14, 0.27, i*0.23, -1.74, 0.46);
    return {root, applyPose(anim, i, frames) {
        const {deployed, stroke} = pose(anim, i, frames);
        jib.rotation.x = 0.82 - 0.56*deployed + 0.31*stroke;
        dipper.rotation.x = -jib.rotation.x - 0.54*(1-deployed) - 0.43*stroke;
    }};
}
