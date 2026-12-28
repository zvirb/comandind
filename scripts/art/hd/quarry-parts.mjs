// Shared 1950s industrial vehicle fittings. Local forward is -Z, ground is y=0.
export function quarryChassis(T, materials, faction, tracked) {
    const root = new T.Group();
    const colors = {
        A: ["#767b51", "#454c36", "#cad5cf"],
        B: ["#b6582b", "#65422a", "#d6a359"],
        C: ["#d7d6c1", "#415564", "#86a5ad"]
    }[faction];
    const armor = (color, seed) => materials.createArmorMaterial(color, {
        seed, seamCount: 3, rivetDensity: 0.85, wear: faction === "B" ? 0.62 : 0.34
    });
    const [paint, shade, trim] = colors.map((c, i) => armor(c, 322 + i));
    const team = armor("#b5c7cf", 327);
    const metal = armor("#53585a", 328);
    const yellow = armor("#edab32", 329);
    const tire = new T.MeshStandardMaterial({color: "#252428", roughness: 0.93});
    const glass = new T.MeshStandardMaterial({color: "#264457", metalness: 0.45, roughness: 0.16});
    const lamp = materials.createEmissiveMaterial("#ffdc8a", 1.8);
    const beacon = materials.createEmissiveMaterial("#ff7c09", 1.7);
    function place(parent, obj, x, y, z) {
        parent.add(obj);
        obj.position.set(x, y, z);
        return obj;
    }
    function mesh(parent, geometry, mat, x, y, z) {
        const part = place(parent, new T.Mesh(geometry, mat), x, y, z);
        if (mat === team) materials.markTeam(part);
        return part;
    }
    const group = (parent, ...pos) => place(parent, new T.Group(), ...pos);
    const box = (parent, mat, w, h, d, ...pos) => mesh(parent, new T.BoxGeometry(w, h, d), mat, ...pos);
    function drum(parent, mat, radius, width, x, y, z) {
        const part = mesh(parent, new T.CylinderGeometry(radius, radius, width, 16), mat, x, y, z);
        part.rotation.z = Math.PI / 2;
        return part;
    }
    const sides = [-1, 1];
    const rollers = [];
    box(root, shade, 1.94, 0.43, 4.38, 0, 0.79, 0);
    for (const s of sides) {
        const x = s * 1.06;
        if (tracked) {
            box(root, tire, 0.62, 0.87, 3.48, x, 0.49, 0);
            for (let i = -8; i <= 8; i++) {
                for (const y of [0.08, 0.92]) box(root, metal, 0.67, 0.12, 0.14, x, y, i * 0.216);
            }
            box(root, paint, 0.7, 0.18, 3.86, x, 1.01, 0);
        }
        for (const z of tracked ? [-1.7, -0.85, 0, 0.85, 1.7] : [-1.72, 0.77, 1.84]) {
            const wheel = group(root, x, tracked ? 0.49 : 0.56, z);
            rollers.push(wheel);
            drum(wheel, tire, tracked ? 0.45 : 0.56, 0.6, 0, 0, 0);
            drum(wheel, metal, 0.35, 0.63, 0, 0, 0);
            drum(wheel, shade, 0.25, 0.67, 0, 0, 0);
            box(wheel, trim, 0.045, 0.11, 0.28, s * 0.34, 0, 0);
        }
    }
    function cab(x, z, w, d, height = 1.05) {
        const base = group(root, x, height, z);
        box(base, paint, w, 0.72, d, 0, 0.36, 0);
        box(base, glass, w - 0.06, 0.64, d - 0.06, 0, 1.02, 0);
        box(base, team, w + 0.09, 0.14, d + 0.12, 0, 1.38, 0);
        box(base, paint, w * 0.73, 0.07, d * 0.72, 0, 1.48, 0);
        box(base, trim, 0.055, 0.64, 0.055, 0, 1, -d / 2);
        for (const s of sides) {
            for (const e of sides) box(base, paint, 0.09, 0.69, 0.09, s*(w/2-0.04), 1, e*(d/2-0.04));
            box(base, team, 0.04, 0.25, d, s*w/2, 0.46, 0);
            box(base, lamp, 0.19, 0.16, 0.1, s*w*0.36, 0.27, -d/2);
            box(base, beacon, 0.14, 0.13, 0.14, s*w*0.36, 1.51, -d*0.34);
        }
    }
    function ore(parent, length) {
        const heap = group(parent, 0, 0, 0);
        const rock = new T.DodecahedronGeometry(0.35);
        for (let i = 0; i < 20; i++) {
            const x = (i%4 - 1.5)*0.46;
            const chunk = mesh(heap, rock, [metal, shade, trim][i%3], x, 0.55-Math.abs(x)*0.41, (Math.floor(i/4)-2)*length/6);
            chunk.rotation.set(i*1.2, i*0.8, i);
        }
        return heap;
    }
    function move(anim, frame) {
        for (const wheel of rollers) wheel.rotation.x = anim === "move" ? -frame*0.65 : 0;
    }
    return {root, box, group, drum, cab, ore, sides, paint, shade, trim, tire, metal, yellow, team, move};
}

export function miningRig(parts) {
    const {root, group, box, sides, metal, shade, team, yellow, ore} = parts;
    const legs = [];
    for (const s of sides) {
        for (const z of [-1.42, 1.42]) {
            const jack = group(root, s*1.19, 1.18, z);
            box(jack, yellow, 0.35, 0.64, 0.35, 0, -0.19, 0);
            box(jack, metal, 0.2, 0.5, 0.2, 0, -0.65, 0);
            box(jack, shade, 0.54, 0.15, 0.54, 0, -0.91, 0);
            legs.push({jack, s});
        }
    }
    const bin = group(root, 0, 1.15, 1.52);
    box(bin, shade, 2.24, 0.2, 1.36, 0, 0.1, 0);
    for (const s of sides) {
        box(bin, metal, 0.13, 0.85, 1.4, s*1.1, 0.4, 0);
        box(bin, team, 2.23, 0.68, 0.11, 0, 0.36, s*0.65);
    }
    const heap = ore(bin, 1.2);
    return (anim, i, frames) => {
        parts.move(anim, i);
        const working = ["dig", "harvest", "spent"].includes(anim);
        const deployed = anim === "deploy" ? i/(frames-1) : Number(working);
        for (const {jack, s} of legs) {
            jack.position.x = s*(1.12 + deployed*0.58);
            jack.position.y = 1.95 - deployed*0.97;
        }
        heap.visible = anim === "harvest" && i > 0;
        heap.position.y = i*0.29;
        return {deployed, stroke: anim === "dig" || anim === "harvest" ? i/(frames-1) : 0};
    };
}
