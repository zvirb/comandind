/** Re-centre the original meshes without moving their animation pivots. The engine
 * and wagon share a 22 px/m gauge. Only the length of the cargo deck varies. */
export function trainCar(THREE, materials, body, centerZ, length, part) {
    const root = new THREE.Group();
    const half = (part === "engine" ? 1.45 : 1.40) * 24 / 22;
    body.position.z = -centerZ;
    const deck = new THREE.Group();
    deck.scale.z = (2 * half - 0.16) / length;
    deck.add(body);
    root.add(deck);

    // Oily running boards, rusted journal boxes and short draw heads. The game
    // draws the articulated link between the heads, including around bends.
    const grime = materials.createArmorMaterial("#463932", { seed: 103, wear: 0.76, seamCount: 2 });
    const steel = materials.createArmorMaterial("#24272a", { seed: 104, wear: 0.55 });
    const block = (mat, x, y, z, w, h, d) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z);
        root.add(mesh);
    };
    for (const end of [-1, 1]) {
        block(steel, 0, 0.30, end * half, 0.21, 0.17, 0.32);
        for (const side of [-1, 1]) {
            const z = end * 0.95 * 24 / 22;
            block(steel, side * 0.57, 0.39, z, 0.14, 0.15, 0.75);
            block(grime, side * 0.64, 0.33, z, 0.11, 0.20, 0.24);
        }
    }
    return root;
}
