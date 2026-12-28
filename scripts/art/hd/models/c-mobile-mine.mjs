import { quarryChassis, miningRig } from "../quarry-parts.mjs";

// GEC precision crawler with an enclosed conveyor feeding the stern bin.
export function buildUnit(T, materials) {
    const parts = quarryChassis(T, materials, "C", true);
    const {root, box, group, drum, cab, sides, paint, shade, trim, metal, tire, yellow, team} = parts;
    const pose = miningRig(parts);
    cab(-0.73, -0.64, 1.02, 1.63);
    box(root, paint, 0.96, 1.04, 1.26, 0.68, 1.6, 0.24);
    for (let i=0; i<5; i++) box(root, shade, 0.58, 0.07, 0.095, 0.68, 2.15, -0.17 + i*0.17);
    const arm = group(root, 0.32, 1.79, -0.31);
    box(arm, shade, 0.53, 0.36, 3.76, 0, 0, -0.56);
    box(arm, paint, 0.58, 0.15, 2.93, 0, 0.23, -0.18);
    box(arm, team, 0.89, 0.58, 0.68, 0, 0, 1.11);
    for (const s of sides) {
        box(arm, trim, 0.08, 0.21, 1.34, s*0.36, 0, -1.77);
        drum(arm, metal, 0.29, 0.1, s*0.36, 0, 0);
    }
    const rotor = group(arm, 0, 0, -2.41);
    drum(rotor, tire, 0.71, 0.46, 0, 0, 0);
    drum(rotor, yellow, 0.61, 0.51, 0, 0, 0);
    drum(rotor, shade, 0.32, 0.57, 0, 0, 0);
    for (let i=0; i<8; i++) {
        const bucket = group(rotor, 0, 0, 0);
        bucket.rotation.x = i*Math.PI/4;
        box(bucket, metal, 0.74, 0.22, 0.36, 0, 0.74, 0);
        box(bucket, yellow, 0.78, 0.15, 0.09, 0, 0.89, 0.13);
    }
    return {root, applyPose(anim, i, frames) {
        const {deployed, stroke} = pose(anim, i, frames);
        arm.rotation.x = 0.38 - 0.72*deployed + 0.06*stroke;
        rotor.rotation.x = stroke*0.38;
    }};
}
