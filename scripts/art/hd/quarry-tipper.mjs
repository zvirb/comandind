import { quarryChassis } from "./quarry-parts.mjs";

// Rear hinge stays fixed while the ram raises the front of the bed.
export function tipper(T, materials, faction) {
    const alpine = faction === "C";
    const parts = quarryChassis(T, materials, faction, alpine);
    const {root, group, box, drum, ore, sides, paint, shade, trim, tire, metal, team, yellow} = parts;
    const hinge = group(root, 0, 1.23, 2.32);
    const bed = group(hinge, 0, 0, -1.36);
    box(bed, metal, 2.32, 0.16, 2.72, 0, 0.03, 0);
    const gate = group(bed, 0, 0.98, 1.33);
    box(gate, paint, 2.36, 0.95, 0.13, 0, -0.46, 0);
    box(gate, team, 2.35, 0.21, 0.16, 0, -0.54, 0);
    box(bed, shade, 2.34, 1.18, 0.11, 0, 0.57, -1.31);
    const heap = ore(bed, 2.68);
    for (const s of sides) {
        const x = s*1.16;
        if (alpine) {
            box(bed, paint, 0.15, 1.04, 2.73, x, 0.55, 0).rotation.z = -s*0.13;
            box(bed, team, 0.13, 0.29, 2.66, s*1.26, 0.64, 0);
            box(bed, shade, 0.24, 0.11, 2.84, s*1.24, 1.09, 0);
        } else {
            for (let j=0; j<4; j++) {
                box(bed, j%2 ? trim : shade, 0.12, 0.22, 2.71, x, 0.22+j*0.26, 0);
            }
        }
        for (const z of [-1.23, -0.43, 0.43, 1.23]) {
            box(bed, alpine ? metal : paint, 0.14, 1.13, 0.13, s*1.25, 0.55, z);
        }
        drum(root, yellow, 0.14, 0.21, x, 1.18, 2.27);
        box(root, metal, 0.11, 1.49, 0.11, s*0.94, 1.99, -0.61);
        box(root, tire, 0.17, 0.1, 0.17, s*0.94, 2.75, -0.61);
    }
    return {...parts, applyPose(anim, i, frames) {
        parts.move(anim, i);
        const t = frames > 1 ? i/(frames-1) : 0;
        const lift = anim === "unload" ? t : 0;
        hinge.rotation.x = lift*0.76;
        gate.rotation.x = -lift*1.31;
        const fill = anim === "load" ? t : anim === "unload" ? 1-t : 0;
        heap.visible = fill > 0;
        heap.position.set(0, 0.06 + 0.78*fill, lift*0.61);
    }};
}
