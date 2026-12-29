/**
 * GV46 — Procedural 1947–1956 service vehicles (airport, town works, supply & buses).
 * Zero team colour (`team: false`), zero red cross/crescent, zero real brands/badges.
 */

function mat(THREE, color, roughness = 0.6, metalness = 0.28, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addBox(THREE, parent, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function addCyl(THREE, parent, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function addWheel(THREE, parent, x, y, z, r, w, wheels) {
    const tire = addCyl(THREE, parent, r, r, w, 12, mat(THREE, "#222428", 0.92, 0.05), x, y, z, 0, 0, Math.PI / 2);
    addCyl(THREE, tire, r * 0.44, r * 0.44, w + 0.03, 8, mat(THREE, "#C2C8CC", 0.35, 0.72), 0, 0, 0);
    wheels.push(tire);
    return tire;
}

export function buildServiceVehicle(THREE, _materials, spec) {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);
    const wheels = [];
    const k = spec.kind;

    const body = mat(THREE, spec.body, 0.48, 0.28);
    const accent = mat(THREE, spec.accent, 0.56, 0.25);
    const glass = mat(THREE, "#547288", 0.18, 0.56);
    const chrome = mat(THREE, "#D2D6DA", 0.24, 0.85);
    const dark = mat(THREE, "#2B2E34", 0.74, 0.35);
    const wood = mat(THREE, "#8A6640", 0.88, 0.04);
    const cream = mat(THREE, "#ECE8DC", 0.82, 0.08);
    const amber = mat(THREE, "#F5B82E", 0.3, 0.1, 0xffaa22, 0.9);
    const blueLamp = mat(THREE, "#64B4EC", 0.25, 0.1, 0x3b8ce8, 0.9);

    let animParts = {};

    const addTruckCab = (len = 3.8, wid = 1.62) => {
        for (const wz of [-len * 0.32, len * 0.30]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
        }
        addBox(THREE, chassis, wid, 0.30, len, dark, 0, 0.48, 0);
        addBox(THREE, chassis, wid, 1.08, 1.42, body, 0, 1.02, -len * 0.28);
        addBox(THREE, chassis, wid - 0.16, 0.44, 0.14, glass, 0, 1.28, -len * 0.28 - 0.70);
        addBox(THREE, chassis, wid + 0.08, 0.14, 0.16, chrome, 0, 0.44, -len * 0.5 - 0.06);
        return { len, wid };
    };

    const addVanBody = (len = 3.05, wid = 1.44, stripeColor = null) => {
        for (const wz of [-0.98, 0.98]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.32, wz, 0.32, 0.16, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.32, wz, 0.32, 0.16, wheels);
        }
        addBox(THREE, chassis, wid, 0.54, len, body, 0, 0.56, 0);
        addBox(THREE, chassis, wid - 0.08, 0.86, len - 0.24, body, 0, 1.22, 0.08);
        addBox(THREE, chassis, wid - 0.14, 0.38, 0.18, glass, 0, 1.28, -len * 0.42);
        addBox(THREE, chassis, wid + 0.08, 0.12, 0.14, chrome, 0, 0.36, -len * 0.5 - 0.05);
        if (stripeColor) {
            addBox(THREE, chassis, wid + 0.02, 0.16, len - 0.5, mat(THREE, stripeColor, 0.5), 0, 0.86, 0.12);
        }
    };

    if (k === "fuel-lorry") {
        addTruckCab(3.9, 1.64);
        addCyl(THREE, chassis, 0.72, 0.72, 2.38, 12, body, 0, 1.24, 0.68, Math.PI / 2, 0, 0);
        addBox(THREE, chassis, 1.56, 0.12, 1.9, accent, 0, 1.98, 0.68);
        const beacon = addCyl(THREE, chassis, 0.11, 0.12, 0.18, 8, amber, 0, 1.66, -1.05);
        animParts = { beacon };
    } else if (k === "stairs") {
        addWheel(THREE, chassis, -0.78, 0.32, -1.15, 0.32, 0.16, wheels);
        addWheel(THREE, chassis, 0.78, 0.32, -1.15, 0.32, 0.16, wheels);
        addWheel(THREE, chassis, -0.78, 0.32, 1.25, 0.32, 0.16, wheels);
        addWheel(THREE, chassis, 0.78, 0.32, 1.25, 0.32, 0.16, wheels);
        addBox(THREE, chassis, 1.62, 0.34, 3.6, dark, 0, 0.46, 0);
        addBox(THREE, chassis, 1.38, 0.52, 0.92, body, 0, 0.88, -1.18);
        const stairGroup = new THREE.Group();
        for (let i = 0; i < 6; i++) {
            addBox(THREE, stairGroup, 1.26, 0.14, 0.38, accent, 0, 0.72 + i * 0.28, 1.2 - i * 0.38);
        }
        addBox(THREE, stairGroup, 1.34, 0.12, 0.88, body, 0, 2.38, -1.02);
        chassis.add(stairGroup);
        animParts = { stairGroup };
    } else if (k === "luggage-cart") {
        for (const wz of [-0.95, 0.95]) {
            addWheel(THREE, chassis, -0.68, 0.26, wz, 0.26, 0.14, wheels);
            addWheel(THREE, chassis, 0.68, 0.26, wz, 0.26, 0.14, wheels);
        }
        addBox(THREE, chassis, 1.48, 0.18, 2.48, body, 0, 0.42, 0);
        addBox(THREE, chassis, 1.48, 0.92, 0.10, dark, 0, 0.94, -1.18);
        addBox(THREE, chassis, 1.48, 0.92, 0.10, dark, 0, 0.94, 1.18);
        // Stacked suitcases
        const bag1 = addBox(THREE, chassis, 0.64, 0.36, 0.88, accent, -0.26, 0.68, -0.25);
        addBox(THREE, chassis, 0.52, 0.32, 0.72, mat(THREE, "#7A4236", 0.8), 0.30, 0.66, 0.35, 0, 0.2, 0);
        addBox(THREE, chassis, 0.58, 0.28, 0.66, mat(THREE, "#485E72", 0.8), -0.18, 1.02, -0.20, 0, -0.15, 0);
        animParts = { shake: bag1 };
    } else if (k === "tug") {
        addWheel(THREE, chassis, -0.66, 0.34, -0.82, 0.34, 0.22, wheels);
        addWheel(THREE, chassis, 0.66, 0.34, -0.82, 0.34, 0.22, wheels);
        addWheel(THREE, chassis, -0.68, 0.40, 0.82, 0.40, 0.26, wheels);
        addWheel(THREE, chassis, 0.68, 0.40, 0.82, 0.40, 0.26, wheels);
        addBox(THREE, chassis, 1.38, 0.66, 2.38, body, 0, 0.68, 0);
        addBox(THREE, chassis, 1.24, 0.68, 1.02, glass, 0, 1.34, 0.18);
        addBox(THREE, chassis, 1.32, 0.12, 1.10, dark, 0, 1.72, 0.18);
        const beacon = addCyl(THREE, chassis, 0.10, 0.12, 0.16, 8, amber, 0, 1.86, 0.18);
        animParts = { beacon };
    } else if (k === "fire-tender") {
        addTruckCab(4.1, 1.68);
        addBox(THREE, chassis, 1.68, 1.06, 2.52, body, 0, 1.06, 0.68);
        addBox(THREE, chassis, 1.72, 0.16, 2.48, accent, 0, 1.04, 0.68);
        const monitor = new THREE.Group();
        monitor.position.set(0, 1.64, 0.15);
        addCyl(THREE, monitor, 0.14, 0.18, 0.28, 8, chrome, 0, 0.14, 0);
        addCyl(THREE, monitor, 0.06, 0.08, 0.72, 8, chrome, 0, 0.26, -0.32, Math.PI / 2 - 0.2, 0, 0);
        chassis.add(monitor);
        const beacon = addCyl(THREE, chassis, 0.11, 0.12, 0.18, 8, amber, 0, 1.66, -1.15);
        animParts = { swivel: monitor, beacon };
    } else if (k === "follow-me-car") {
        for (const wz of [-0.95, 0.95]) {
            addWheel(THREE, chassis, -0.68, 0.30, wz, 0.30, 0.16, wheels);
            addWheel(THREE, chassis, 0.68, 0.30, wz, 0.30, 0.16, wheels);
        }
        addBox(THREE, chassis, 1.38, 0.54, 2.85, body, 0, 0.54, 0);
        // Chequered band
        for (let i = 0; i < 6; i++) {
            addBox(THREE, chassis, 1.42, 0.16, 0.42, i % 2 === 0 ? accent : cream, 0, 0.64, -1.05 + i * 0.42);
        }
        addBox(THREE, chassis, 1.24, 0.48, 1.36, body, 0, 1.02, 0.06);
        addBox(THREE, chassis, 1.28, 0.30, 0.92, glass, 0, 1.04, 0.06);
        const sign = addBox(THREE, chassis, 0.92, 0.32, 0.12, amber, 0, 1.44, 0.06);
        animParts = { beacon: sign };
    } else if (k === "dust-cart") {
        addTruckCab(3.9, 1.62);
        const hopper = new THREE.Group();
        hopper.position.set(0, 0.64, 1.72);
        addBox(THREE, hopper, 1.60, 1.12, 2.38, body, 0, 0.56, -1.08);
        addBox(THREE, hopper, 1.56, 0.16, 2.32, accent, 0, 1.16, -1.08);
        chassis.add(hopper);
        animParts = { tilt: hopper };
    } else if (k === "sweeper") {
        for (const wz of [-0.95, 0.95]) {
            addWheel(THREE, chassis, -0.72, 0.32, wz, 0.32, 0.18, wheels);
            addWheel(THREE, chassis, 0.72, 0.32, wz, 0.32, 0.18, wheels);
        }
        addBox(THREE, chassis, 1.46, 0.92, 2.55, body, 0, 0.82, 0.12);
        addBox(THREE, chassis, 1.32, 0.42, 0.16, glass, 0, 1.08, -1.05);
        const brush = addCyl(THREE, chassis, 0.42, 0.42, 0.16, 12, accent, 0, 0.16, -1.32);
        animParts = { spinY: brush };
    } else if (k === "water-cart") {
        addTruckCab(3.9, 1.62);
        addCyl(THREE, chassis, 0.68, 0.68, 2.32, 12, body, 0, 1.22, 0.68, Math.PI / 2, 0, 0);
        const spray = addBox(THREE, chassis, 1.88, 0.14, 0.48, mat(THREE, "#9BD4F2", 0.3, 0.1), 0, 0.28, 2.08);
        animParts = { pulse: spray };
    } else if (k === "tower-wagon") {
        addTruckCab(3.9, 1.62);
        addBox(THREE, chassis, 1.62, 0.42, 2.35, body, 0, 0.78, 0.68);
        const platform = new THREE.Group();
        addCyl(THREE, platform, 0.14, 0.18, 1.5, 8, dark, 0, 1.65, 0.68);
        addBox(THREE, platform, 1.32, 0.14, 1.32, accent, 0, 2.42, 0.68);
        addBox(THREE, platform, 1.32, 0.48, 0.08, dark, 0, 2.72, 0.04);
        addBox(THREE, platform, 1.32, 0.48, 0.08, dark, 0, 2.72, 1.32);
        chassis.add(platform);
        animParts = { lift: platform };
    } else if (k === "roller") {
        // Classic 1950s steam/diesel road roller
        addCyl(THREE, chassis, 0.62, 0.62, 1.32, 14, dark, 0, 0.62, -1.25, 0, 0, Math.PI / 2);
        addCyl(THREE, chassis, 0.56, 0.56, 0.42, 14, dark, -0.78, 0.56, 1.05, 0, 0, Math.PI / 2);
        addCyl(THREE, chassis, 0.56, 0.56, 0.42, 14, dark, 0.78, 0.56, 1.05, 0, 0, Math.PI / 2);
        addBox(THREE, chassis, 1.34, 0.88, 2.38, body, 0, 1.02, 0.12);
        addCyl(THREE, chassis, 0.12, 0.14, 0.78, 8, dark, 0, 1.82, -0.82);
        addBox(THREE, chassis, 1.52, 0.12, 1.48, accent, 0, 2.02, 0.92);
        for (const sx of [-0.66, 0.66]) {
            addCyl(THREE, chassis, 0.04, 0.04, 0.72, 6, dark, sx, 1.66, 1.42);
            addCyl(THREE, chassis, 0.04, 0.04, 0.72, 6, dark, sx, 1.66, 0.42);
        }
    } else if (k === "snow-plough") {
        addTruckCab(3.9, 1.64);
        addBox(THREE, chassis, 1.62, 0.66, 2.35, body, 0, 0.92, 0.68);
        const blade = addBox(THREE, chassis, 2.18, 0.62, 0.24, accent, 0, 0.44, -2.18, 0, 0.18, 0);
        const beacon = addCyl(THREE, chassis, 0.11, 0.12, 0.18, 8, amber, 0, 1.66, -1.05);
        animParts = { liftSmall: blade, beacon };
    } else if (k === "telephone-van" || k === "gas-van" || k === "post-van") {
        addVanBody(3.05, 1.44, spec.accent);
        if (k === "telephone-van") {
            const ladder = addBox(THREE, chassis, 0.56, 0.12, 2.48, wood, 0, 1.72, 0.08);
            animParts = { ladder };
        } else if (k === "gas-van") {
            addCyl(THREE, chassis, 0.16, 0.16, 0.95, 8, accent, -0.35, 1.76, 0.15, Math.PI / 2, 0, 0);
            addCyl(THREE, chassis, 0.16, 0.16, 0.95, 8, accent, 0.35, 1.76, 0.15, Math.PI / 2, 0, 0);
        }
    } else if (k === "milk-float") {
        for (const wz of [-0.95, 0.95]) {
            addWheel(THREE, chassis, -0.68, 0.30, wz, 0.30, 0.15, wheels);
            addWheel(THREE, chassis, 0.68, 0.30, wz, 0.30, 0.15, wheels);
        }
        addBox(THREE, chassis, 1.38, 1.08, 1.05, body, 0, 0.88, -0.82);
        addBox(THREE, chassis, 1.24, 0.42, 0.14, glass, 0, 1.18, -1.32);
        addBox(THREE, chassis, 1.38, 0.36, 1.85, accent, 0, 0.56, 0.56);
        // Milk bottle crates
        for (const sx of [-0.34, 0.34]) {
            for (const sz of [0.12, 0.92]) {
                addBox(THREE, chassis, 0.52, 0.36, 0.56, cream, sx, 0.92, sz);
            }
        }
    } else if (k === "coal-lorry") {
        addTruckCab(3.9, 1.62);
        const bed = new THREE.Group();
        bed.position.set(0, 0.64, 1.68);
        addBox(THREE, bed, 1.62, 0.64, 2.38, body, 0, 0.32, -1.0);
        // Heaped coal
        addBox(THREE, bed, 1.38, 0.42, 1.98, accent, 0, 0.72, -1.0);
        chassis.add(bed);
        animParts = { tilt: bed };
    } else if (k === "livestock-lorry") {
        addTruckCab(3.9, 1.62);
        addBox(THREE, chassis, 1.64, 0.62, 2.42, accent, 0, 0.92, 0.68);
        // Slatted timber cattle pen rails
        for (let h = 1.34; h <= 1.78; h += 0.22) {
            addBox(THREE, chassis, 0.08, 0.09, 2.42, accent, -0.78, h, 0.68);
            addBox(THREE, chassis, 0.08, 0.09, 2.42, accent, 0.78, h, 0.68);
        }
        addBox(THREE, chassis, 1.64, 0.10, 2.42, wood, 0, 1.92, 0.68);
    } else if (k === "school-bus" || k === "coach" || k === "library-bus") {
        const len = 4.42, wid = 1.64;
        for (const wz of [-len * 0.32, len * 0.30]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
        }
        addBox(THREE, chassis, wid, 1.34, len, body, 0, 1.04, 0);
        addBox(THREE, chassis, wid - 0.10, 0.18, len - 0.12, k === "school-bus" ? body : accent, 0, 1.78, 0);
        addBox(THREE, chassis, wid + 0.04, 0.46, len - 0.42, glass, 0, 1.36, -0.05);
        addBox(THREE, chassis, wid + 0.08, 0.14, 0.16, chrome, 0, 0.44, -len * 0.5 - 0.06);
        if (k === "school-bus") {
            addBox(THREE, chassis, wid + 0.06, 0.12, len - 0.16, accent, 0, 0.92, 0);
        } else if (k === "library-bus") {
            addBox(THREE, chassis, wid + 0.06, 0.16, len - 0.38, accent, 0, 0.88, 0);
        }
    } else if (k === "hearse") {
        for (const wz of [-1.18, 1.12]) {
            addWheel(THREE, chassis, -0.74, 0.34, wz, 0.34, 0.20, wheels);
            addWheel(THREE, chassis, 0.74, 0.34, wz, 0.34, 0.20, wheels);
        }
        addBox(THREE, chassis, 1.54, 0.54, 3.65, body, 0, 0.58, 0);
        addBox(THREE, chassis, 1.44, 0.68, 2.32, glass, 0, 1.18, 0.52);
        addBox(THREE, chassis, 1.48, 0.12, 2.40, body, 0, 1.56, 0.52);
        for (const sx of [-0.62, 0.62]) {
            addBox(THREE, chassis, 0.06, 0.08, 2.24, chrome, sx, 1.65, 0.52);
        }
        addCyl(THREE, chassis, 0.28, 0.28, 0.08, 10, mat(THREE, "#4E6E46", 0.8), 0, 1.66, 0.55);
        addCyl(THREE, chassis, 0.16, 0.16, 0.09, 8, cream, 0, 1.67, 0.55);
        addBox(THREE, chassis, 1.12, 0.34, 0.12, chrome, 0, 0.58, -1.84);
    } else if (k === "radio-van") {
        addVanBody(3.05, 1.44, spec.accent);
        const dish = new THREE.Group();
        dish.position.set(0, 1.72, 0.25);
        addCyl(THREE, dish, 0.06, 0.08, 0.52, 6, dark, 0, 0.26, 0);
        addCyl(THREE, dish, 0.48, 0.08, 0.16, 12, chrome, 0, 0.58, -0.1, Math.PI / 2 - 0.5, 0, 0);
        chassis.add(dish);
        animParts = { swivel: dish, beacon: addCyl(THREE, chassis, 0.08, 0.09, 0.14, 8, blueLamp, 0, 1.74, -0.82) };
    } else if (k === "airport-bus") {
        // Wide-body 1950s tarmac passenger bus (no airline badges)
        const len = 4.42, wid = 1.68;
        for (const wz of [-len * 0.32, len * 0.30]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
        }
        addBox(THREE, chassis, wid, 1.32, len, body, 0, 1.04, 0);
        addBox(THREE, chassis, wid + 0.06, 0.24, len - 0.10, accent, 0, 0.84, 0);
        addBox(THREE, chassis, wid - 0.08, 0.16, len - 0.10, accent, 0, 1.76, 0);
        addBox(THREE, chassis, wid + 0.04, 0.46, len - 0.38, glass, 0, 1.34, -0.04);
        addBox(THREE, chassis, wid + 0.08, 0.14, 0.16, chrome, 0, 0.44, -len * 0.5 - 0.06);
        // Roof luggage rack
        for (const sx of [-0.62, 0.62]) {
            addBox(THREE, chassis, 0.06, 0.12, 2.25, chrome, sx, 1.88, 0.35);
        }
        for (const sz of [-0.72, 0.35, 1.42]) {
            addBox(THREE, chassis, 1.28, 0.06, 0.06, chrome, 0, 1.86, sz);
        }
        const beacon = addCyl(THREE, chassis, 0.11, 0.12, 0.16, 8, amber, 0, 1.92, -1.55);
        animParts = { beacon };
    } else if (k === "water-van") {
        // Town water works van with twin roof pipes & brass valve box
        addVanBody(3.05, 1.44, spec.accent);
        const ironPipe = mat(THREE, "#48525A", 0.55, 0.65);
        const brass = mat(THREE, "#C8A048", 0.34, 0.78);
        for (const px of [-0.30, 0.30]) {
            addCyl(THREE, chassis, 0.095, 0.095, 2.42, 10, ironPipe, px, 1.76, 0.06, Math.PI / 2, 0, 0);
        }
        addBox(THREE, chassis, 1.02, 0.08, 0.08, dark, 0, 1.66, -0.68);
        addBox(THREE, chassis, 1.02, 0.08, 0.08, dark, 0, 1.66, 0.80);
        addBox(THREE, chassis, 0.48, 0.28, 0.14, brass, 0, 1.02, 1.48);
    } else if (k === "ice-cart") {
        // Compact insulated ice delivery truck with pale-cyan ice blocks in open rear bay
        for (const wz of [-0.92, 0.94]) {
            addWheel(THREE, chassis, -0.68, 0.30, wz, 0.30, 0.15, wheels);
            addWheel(THREE, chassis, 0.68, 0.30, wz, 0.30, 0.15, wheels);
        }
        addBox(THREE, chassis, 1.38, 0.32, 2.86, dark, 0, 0.46, 0);
        addBox(THREE, chassis, 1.38, 1.02, 1.02, body, 0, 0.96, -0.90);
        addBox(THREE, chassis, 1.24, 0.38, 0.14, glass, 0, 1.22, -1.36);
        addBox(THREE, chassis, 1.38, 0.22, 1.74, accent, 0, 0.72, 0.56);
        // Side timber rails + rear open bed (no lid so glistening pale-cyan ice blocks read clearly)
        for (const sx of [-0.66, 0.66]) {
            addBox(THREE, chassis, 0.08, 0.34, 1.72, accent, sx, 0.96, 0.56);
        }
        addBox(THREE, chassis, 1.38, 0.34, 0.08, accent, 0, 0.96, 1.39);
        const iceMat = new THREE.MeshStandardMaterial({ color: "#C6ECFA", roughness: 0.18, metalness: 0.10, emissive: 0x3b6e84, emissiveIntensity: 0.22 });
        const iceGroup = new THREE.Group();
        for (const ix of [-0.28, 0.28]) {
            for (const iz of [0.16, 0.86]) {
                addBox(THREE, iceGroup, 0.48, 0.48, 0.56, iceMat, ix, 1.12, iz);
            }
        }
        chassis.add(iceGroup);
        animParts = { shake: iceGroup };
    } else if (k === "bread-van") {
        // Bakery van with rounded cream roof cap & slatted wooden crate rack
        addVanBody(3.05, 1.44, spec.accent);
        addCyl(THREE, chassis, 0.68, 0.68, 2.66, 10, cream, 0, 1.62, 0.08, Math.PI / 2, 0, 0).scale.set(1, 1, 0.18);
        for (const sx of [-0.56, 0.56]) {
            addBox(THREE, chassis, 0.06, 0.12, 2.02, wood, sx, 1.78, 0.08);
        }
        for (const sz of [-0.62, 0.08, 0.78]) {
            addBox(THREE, chassis, 0.96, 0.18, 0.52, wood, 0, 1.82, sz);
        }
    } else if (k === "beer-cart") {
        // Brewery flatbed dray carrying 6 strapped oak barrels
        addTruckCab(3.85, 1.62);
        addBox(THREE, chassis, 1.66, 0.16, 2.38, accent, 0, 0.72, 0.68);
        // Low stake sides
        for (const sx of [-0.80, 0.80]) {
            addBox(THREE, chassis, 0.07, 0.26, 2.36, accent, sx, 0.92, 0.68);
        }
        const hoopMat = mat(THREE, "#2A2C30", 0.5, 0.65);
        for (const bx of [-0.38, 0.38]) {
            for (const bz of [-0.08, 0.66, 1.40]) {
                addCyl(THREE, chassis, 0.27, 0.27, 0.62, 10, wood, bx, 1.08, bz, 0, 0, Math.PI / 2);
                for (const hx of [-0.20, 0.20]) {
                    addCyl(THREE, chassis, 0.28, 0.28, 0.05, 10, hoopMat, bx + hx, 1.08, bz, 0, 0, Math.PI / 2);
                }
            }
        }
    } else if (k === "newspaper-van") {
        // Press delivery van with roof rack & tied cream newspaper bundles
        addVanBody(3.05, 1.44, spec.accent);
        const twine = mat(THREE, "#8B6C42", 0.9);
        for (const sz of [-0.55, 0.12, 0.78]) {
            addBox(THREE, chassis, 0.92, 0.16, 0.52, cream, 0, 1.76, sz);
            addBox(THREE, chassis, 0.94, 0.04, 0.06, twine, 0, 1.76, sz);
        }
        addBox(THREE, chassis, 1.12, 0.24, 0.30, cream, 0, 0.82, 1.48);
    } else if (k === "removal-lorry") {
        // Tall Luton cab-over pantechnicon box with hinged rear loading ramp
        addTruckCab(4.1, 1.66);
        // Main tall furniture box extending forward over the cab roof
        addBox(THREE, chassis, 1.72, 1.48, 2.72, body, 0, 1.38, 0.68);
        addBox(THREE, chassis, 1.72, 0.68, 1.18, body, 0, 1.78, -1.16);
        // Cream side fascia stripes
        addBox(THREE, chassis, 1.76, 0.26, 2.48, accent, 0, 1.42, 0.68);
        addBox(THREE, chassis, 1.76, 0.18, 0.98, accent, 0, 1.78, -1.16);
        // Hinged rear loading ramp (lowers in `working`)
        const ramp = new THREE.Group();
        ramp.position.set(0, 0.64, 2.04);
        addBox(THREE, ramp, 1.56, 1.18, 0.08, wood, 0, 0.59, 0.04);
        addBox(THREE, ramp, 1.60, 0.08, 0.10, dark, 0, 1.18, 0.04);
        chassis.add(ramp);
        animParts = { ramp };
    }

    const origMats = [];
    chassis.traverse((o) => { if (o.isMesh) origMats.push([o, o.material]); });
    const burntMat = mat(THREE, "#22201E", 1.0, 0.05);

    const applyPose = (anim = "parked", frameIdx = 0, totalFrames = 4) => {
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const s = Math.sin(phase);
        chassis.position.set(0, 0, 0);
        chassis.rotation.set(0, 0, 0);
        for (const [m, orig] of origMats) m.material = anim === "burnt" ? burntMat : orig;

        if (animParts.swivel) animParts.swivel.rotation.y = anim === "working" ? phase : 0;
        if (animParts.spinY) animParts.spinY.rotation.y = anim === "working" || anim === "driving" ? phase * 2 : 0;
        if (animParts.tilt) animParts.tilt.rotation.x = anim === "working" ? -0.18 - Math.abs(s) * 0.22 : 0;
        if (animParts.lift) animParts.lift.position.y = anim === "working" ? 0.35 + Math.abs(s) * 0.38 : 0;
        if (animParts.liftSmall) animParts.liftSmall.position.y = anim === "working" ? 0.44 + Math.abs(s) * 0.18 : 0.44;
        if (animParts.stairGroup) animParts.stairGroup.position.y = anim === "working" ? 0.12 + Math.abs(s) * 0.16 : 0;
        if (animParts.pulse) animParts.pulse.visible = anim === "working";
        if (animParts.shake) animParts.shake.position.x = anim === "working" ? Math.sin(phase * 2) * 0.05 : 0;
        if (animParts.ramp) animParts.ramp.rotation.x = anim === "working" ? 0.95 + Math.abs(s) * 0.25 : 0;
        if (animParts.beacon && animParts.beacon.material?.emissiveIntensity !== undefined) {
            animParts.beacon.material.emissiveIntensity = anim === "working" || anim === "driving" ? 0.5 + Math.abs(s) * 1.1 : 0.15;
        }

        if (anim === "driving") {
            chassis.position.y = Math.abs(Math.sin(phase * 2)) * 0.04;
            for (const w of wheels) w.rotation.x = -phase;
        } else if (anim === "crashed") {
            chassis.rotation.z = 0.20;
            chassis.rotation.x = 0.08;
            chassis.position.y = -0.08;
        } else if (anim === "burnt") {
            chassis.rotation.z = -0.10;
            chassis.position.y = -0.10;
        }
    };

    applyPose("parked", 0, 4);
    return { root, applyPose };
}
