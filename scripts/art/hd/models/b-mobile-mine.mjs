import { quarryChassis, miningRig } from "../quarry-parts.mjs";

// NALF flatbed carrying a salvaged compressor and a pair of folding drill masts.
export function buildUnit(T, materials) {
    const parts = quarryChassis(T, materials, "B", false);
    const {root, box, group, drum, cab, sides, paint, shade, trim, metal, tire, yellow, team} = parts;
    const pose = miningRig(parts);
    cab(0, -1.66, 2.1, 1.27, 1.14);
    box(root, paint, 1.44, 0.73, 0.93, 0, 1.41, -2.58);
    box(root, metal, 2.35, 0.18, 0.21, 0, 0.78, -3.05);
    for (let i=-3; i<=3; i++) box(root, tire, 0.09, 0.41, 0.08, i*0.16, 1.39, -3.05);
    box(root, trim, 2.62, 0.19, 3.46, 0, 1.2, 0.56);
    drum(root, paint, 0.48, 1.97, 0, 1.8, -0.17);
    for (const s of sides) drum(root, metal, 0.51, 0.12, s*0.68, 1.8, -0.17);
    const masts = sides.map(s => {
        const mast = group(root, s*0.64, 1.93, 0.72);
        box(mast, yellow, 0.32, 0.32, 2.27, 0, 0, 1.03);
        box(mast, metal, 0.19, 0.18, 2.36, 0, -0.23, 1.03);
        box(mast, team, 0.53, 0.53, 0.6, 0, 0, 0.48);
        for (let i=0; i<5; i++) box(mast, shade, 0.36, 0.36, 0.07, 0, 0, 1+i*0.23);
        const rod = group(mast, 0, 0, 2.16);
        box(rod, metal, 0.14, 0.14, 0.81, 0, 0, 0.33);
        box(rod, tire, 0.24, 0.24, 0.16, 0, 0, 0.72);
        return {mast, rod};
    });
    // The discharge belt passes between the drill heads into the rear hopper.
    box(root, tire, 0.56, 0.14, 1.21, 0, 1.87, 0.74).rotation.x = -0.39;
    return {root, applyPose(anim, i, frames) {
        const {deployed, stroke} = pose(anim, i, frames);
        for (const [index, {mast, rod}] of masts.entries()) {
            mast.position.z = 0.72 + 1.78*deployed;
            mast.rotation.x = -0.12 + deployed*1.61;
            rod.position.z = 2.16 - deployed*(1.06 + 0.22*(index ? 1-stroke : stroke));
        }
    }};
}
