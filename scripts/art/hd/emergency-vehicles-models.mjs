/**
 * GV43 — Procedural 1947–1956 ambulances, police, and rescue vehicles.
 *
 * Strictly NO red cross and NO red crescent — health vehicles use white/cream
 * with pale-blue band & lamp (`#7CC4E8` / `#A6E1FA`).
 * Zero team colour (`team: false`), zero real brands or badges.
 */

function mat(THREE, color, roughness = 0.56, metalness = 0.25, emissive = 0x000000, emissiveIntensity = 0) {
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
    addCyl(THREE, tire, r * 0.44, r * 0.44, w + 0.03, 8, mat(THREE, "#C8CCD0", 0.32, 0.75), 0, 0, 0);
    wheels.push(tire);
    return tire;
}

export function buildEmergencyVehicle(THREE, _materials, spec) {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);
    const wheels = [];
    const k = spec.kind;

    const body = mat(THREE, spec.body, 0.46, 0.24);
    const accent = mat(THREE, spec.accent, 0.50, 0.20);
    const paleBlueGlow = mat(THREE, "#A6E1FA", 0.22, 0.10, 0x5fb8ee, 0.25);
    const glass = mat(THREE, "#4D6D84", 0.16, 0.55);
    const chrome = mat(THREE, "#D6DADF", 0.20, 0.88);
    const dark = mat(THREE, "#26292F", 0.74, 0.34);
    const wood = mat(THREE, "#8A623C", 0.88, 0.04);

    let lampMesh = null;
    let rearDoorL = null;
    let rearDoorR = null;
    let stretcher = null;

    const addStretcher = (zBase) => {
        const g = new THREE.Group();
        addBox(THREE, g, 0.62, 0.10, 1.38, chrome, 0, 0.52, 0);
        addBox(THREE, g, 0.56, 0.12, 1.24, accent, 0, 0.62, 0);
        addBox(THREE, g, 0.46, 0.12, 0.26, mat(THREE, "#F8F6F0", 0.8), 0, 0.66, -0.44);
        g.position.set(0, 0, zBase);
        g.visible = false;
        chassis.add(g);
        stretcher = g;
    };

    const addRearDoors = (w, h, z, y) => {
        rearDoorL = new THREE.Group();
        rearDoorL.position.set(-w / 2, y, z);
        addBox(THREE, rearDoorL, w / 2 - 0.02, h, 0.08, body, w / 4, 0, 0);
        rearDoorR = new THREE.Group();
        rearDoorR.position.set(w / 2, y, z);
        addBox(THREE, rearDoorR, w / 2 - 0.02, h, 0.08, body, -w / 4, 0, 0);
        chassis.add(rearDoorL, rearDoorR);
    };

    if (k === "ambulance-van" || k === "ambulance-estate" || k === "ambulance-rough" || k === "mobile-clinic") {
        const isRough = k === "ambulance-rough";
        const isClinic = k === "mobile-clinic";
        const isEstate = k === "ambulance-estate";
        const len = isClinic ? 4.35 : isRough ? 3.55 : isEstate ? 3.32 : 3.05;
        const wid = isClinic ? 1.66 : isRough ? 1.62 : 1.46;
        const wr = isRough ? 0.44 : isClinic ? 0.38 : 0.31;
        const bodyY = isRough ? 0.72 : 0.56;
        for (const wz of [-len * 0.32, len * 0.30]) {
            addWheel(THREE, chassis, -wid * 0.48, wr, wz, wr, isRough ? 0.22 : 0.16, wheels);
            addWheel(THREE, chassis, wid * 0.48, wr, wz, wr, isRough ? 0.22 : 0.16, wheels);
        }
        addBox(THREE, chassis, wid, 0.52, len, body, 0, bodyY, 0);
        // Pale-blue side identification stripe (ZERO red cross/crescent!)
        addBox(THREE, chassis, wid + 0.03, 0.18, len - 0.18, accent, 0, bodyY + 0.18, 0);
        const topH = isEstate ? 0.58 : isClinic ? 0.98 : 0.88;
        addBox(THREE, chassis, wid - 0.08, topH, isEstate ? len * 0.72 : len - 0.20, body, 0, bodyY + 0.26 + topH / 2, isEstate ? 0.32 : 0.08);
        addBox(THREE, chassis, wid - 0.14, 0.36, isClinic ? len - 0.45 : 0.18, glass, 0, bodyY + 0.58, isClinic ? -0.04 : -len * 0.38);
        addBox(THREE, chassis, wid + 0.08, 0.12, 0.14, chrome, 0, wr + 0.06, -len * 0.5 - 0.05);
        lampMesh = addCyl(THREE, chassis, 0.11, 0.13, 0.18, 10, paleBlueGlow, 0, bodyY + 0.26 + topH + 0.09, -len * 0.24);
        addRearDoors(wid - 0.14, topH - 0.08, len / 2 - 0.04, bodyY + 0.26 + topH / 2);
        addStretcher(len / 2 + 0.32);
    } else if (k === "doctor-car") {
        for (const wz of [-0.95, 0.95]) {
            addWheel(THREE, chassis, -0.68, 0.30, wz, 0.30, 0.16, wheels);
            addWheel(THREE, chassis, 0.68, 0.30, wz, 0.30, 0.16, wheels);
        }
        addBox(THREE, chassis, 1.38, 0.54, 2.85, body, 0, 0.54, 0);
        addBox(THREE, chassis, 1.41, 0.14, 2.55, accent, 0, 0.68, 0);
        addBox(THREE, chassis, 1.24, 0.48, 1.36, body, 0, 1.02, 0.06);
        addBox(THREE, chassis, 1.28, 0.30, 0.92, glass, 0, 1.04, 0.06);
        addBox(THREE, chassis, 1.46, 0.10, 0.14, chrome, 0, 0.34, -1.48);
        lampMesh = addCyl(THREE, chassis, 0.10, 0.11, 0.16, 10, paleBlueGlow, 0, 1.34, -0.05);
        addStretcher(1.55);
    } else if (k === "police-car") {
        for (const wz of [-0.98, 0.98]) {
            addWheel(THREE, chassis, -0.70, 0.31, wz, 0.31, 0.16, wheels);
            addWheel(THREE, chassis, 0.70, 0.31, wz, 0.31, 0.16, wheels);
        }
        addBox(THREE, chassis, 1.42, 0.54, 2.98, body, 0, 0.55, 0);
        addBox(THREE, chassis, 1.28, 0.48, 1.42, accent, 0, 1.04, 0.05);
        addBox(THREE, chassis, 1.32, 0.30, 0.96, glass, 0, 1.06, 0.05);
        // Detailed fender mirrors, antenna, twin chrome bumpers & blue roof lamp
        addBox(THREE, chassis, 1.50, 0.12, 0.14, chrome, 0, 0.36, -1.54);
        addBox(THREE, chassis, 1.50, 0.12, 0.14, chrome, 0, 0.36, 1.54);
        addCyl(THREE, chassis, 0.015, 0.02, 0.85, 5, chrome, -0.58, 1.24, 1.05);
        lampMesh = addCyl(THREE, chassis, 0.11, 0.12, 0.18, 10, paleBlueGlow, 0, 1.38, -0.05);
        addRearDoors(1.1, 0.44, 1.44, 0.82);
    } else if (k === "police-motorcycle") {
        addWheel(THREE, chassis, 0, 0.32, -0.72, 0.32, 0.12, wheels);
        addWheel(THREE, chassis, 0, 0.32, 0.72, 0.32, 0.12, wheels);
        addBox(THREE, chassis, 0.36, 0.48, 1.48, body, 0, 0.56, 0);
        addBox(THREE, chassis, 0.46, 0.48, 0.08, glass, 0, 1.02, -0.44, -0.25, 0, 0);
        // White saddlebags
        addBox(THREE, chassis, 0.68, 0.32, 0.52, accent, 0, 0.62, 0.62);
        lampMesh = addCyl(THREE, chassis, 0.08, 0.08, 0.14, 8, paleBlueGlow, 0, 0.88, -0.68, Math.PI / 2, 0, 0);
    } else if (k === "prisoner-van") {
        for (const wz of [-1.22, 1.12]) {
            addWheel(THREE, chassis, -0.78, 0.38, wz, 0.38, 0.20, wheels);
            addWheel(THREE, chassis, 0.78, 0.38, wz, 0.38, 0.20, wheels);
        }
        addBox(THREE, chassis, 1.62, 0.52, 3.68, body, 0, 0.58, 0);
        addBox(THREE, chassis, 1.56, 1.04, 2.52, body, 0, 1.32, 0.42);
        addBox(THREE, chassis, 1.46, 0.42, 0.16, glass, 0, 1.24, -1.52);
        // Barred high windows
        addBox(THREE, chassis, 1.60, 0.22, 1.82, accent, 0, 1.48, 0.48);
        addBox(THREE, chassis, 1.68, 0.12, 0.16, chrome, 0, 0.42, -1.88);
        lampMesh = addCyl(THREE, chassis, 0.10, 0.12, 0.16, 10, paleBlueGlow, 0, 1.92, -0.95);
        addRearDoors(1.42, 0.96, 1.68, 1.28);
    } else if (k === "horse-patrol") {
        addBox(THREE, chassis, 0.62, 0.74, 1.62, body, 0, 0.92, 0);
        addBox(THREE, chassis, 0.30, 0.64, 0.34, body, 0, 1.38, -0.78, 0.45, 0, 0);
        for (const sx of [-0.22, 0.22]) {
            for (const sz of [-0.56, 0.56]) {
                addBox(THREE, chassis, 0.14, 0.68, 0.14, body, sx, 0.34, sz);
            }
        }
        // Mounted constable in navy coat & peaked cap
        addBox(THREE, chassis, 0.44, 0.58, 0.32, accent, 0, 1.54, 0.08);
        addBox(THREE, chassis, 0.28, 0.28, 0.28, mat(THREE, "#D6A888", 0.8), 0, 1.96, 0.08);
        addCyl(THREE, chassis, 0.22, 0.18, 0.14, 10, accent, 0, 2.12, 0.08);
    } else if (k === "police-bicycle") {
        addWheel(THREE, chassis, 0, 0.34, -0.68, 0.34, 0.06, wheels);
        addWheel(THREE, chassis, 0, 0.34, 0.68, 0.34, 0.06, wheels);
        addBox(THREE, chassis, 0.08, 0.56, 1.32, body, 0, 0.62, 0);
        addBox(THREE, chassis, 0.56, 0.06, 0.08, accent, 0, 0.96, -0.52);
        lampMesh = addCyl(THREE, chassis, 0.07, 0.07, 0.12, 8, paleBlueGlow, 0, 0.86, -0.64, Math.PI / 2, 0, 0);
    } else if (k === "harbour-launch") {
        addBox(THREE, chassis, 1.48, 0.52, 3.85, body, 0, 0.32, 0);
        addCyl(THREE, chassis, 0.72, 0.48, 0.52, 6, body, 0, 0.32, -1.98);
        addBox(THREE, chassis, 1.24, 0.76, 1.62, accent, 0, 0.94, 0.15);
        addBox(THREE, chassis, 1.28, 0.32, 1.05, glass, 0, 1.02, -0.05);
        lampMesh = addCyl(THREE, chassis, 0.11, 0.12, 0.18, 10, paleBlueGlow, 0, 1.42, 0.15);
    } else if (k === "rescue-truck") {
        for (const wz of [-1.24, 1.16]) {
            addWheel(THREE, chassis, -0.78, 0.40, wz, 0.40, 0.22, wheels);
            addWheel(THREE, chassis, 0.78, 0.40, wz, 0.40, 0.22, wheels);
        }
        addBox(THREE, chassis, 1.64, 1.08, 3.85, body, 0, 0.94, 0);
        addBox(THREE, chassis, 1.48, 0.42, 0.16, glass, 0, 1.22, -1.65);
        // Front winch drum + roof equipment rack + pale-blue beacon
        addCyl(THREE, chassis, 0.18, 0.18, 0.68, 10, accent, 0, 0.48, -2.05, 0, 0, Math.PI / 2);
        addBox(THREE, chassis, 1.42, 0.18, 2.15, accent, 0, 1.62, 0.48);
        lampMesh = addCyl(THREE, chassis, 0.11, 0.13, 0.18, 10, paleBlueGlow, 0, 1.62, -1.25);
        addRearDoors(1.48, 0.92, 1.92, 0.96);
        addStretcher(2.15);
    } else if (k === "mountain-sledge") {
        // Curved wooden alpine rescue sledge with pale-blue blanket roll & tow poles
        for (const sx of [-0.48, 0.48]) {
            addBox(THREE, chassis, 0.10, 0.10, 2.15, dark, sx, 0.08, 0);
            addBox(THREE, chassis, 0.06, 0.06, 1.15, wood, sx, 0.28, -1.28, 0.14, 0, 0);
        }
        addBox(THREE, chassis, 1.06, 0.16, 1.88, body, 0, 0.26, 0);
        addBox(THREE, chassis, 0.78, 0.22, 1.42, accent, 0, 0.44, 0.08);
        addBox(THREE, chassis, 0.56, 0.16, 0.30, mat(THREE, "#F8F6F0", 0.8), 0, 0.50, -0.52);
    } else if (k === "lifeboat") {
        addBox(THREE, chassis, 1.62, 0.64, 4.08, body, 0, 0.38, 0);
        addCyl(THREE, chassis, 0.80, 0.52, 0.64, 6, body, 0, 0.38, -2.08);
        addCyl(THREE, chassis, 0.76, 0.50, 0.64, 6, body, 0, 0.38, 2.08);
        addBox(THREE, chassis, 1.18, 0.72, 1.42, accent, 0, 1.02, 0.25);
        addBox(THREE, chassis, 1.22, 0.28, 0.85, glass, 0, 1.08, 0.05);
        lampMesh = addCyl(THREE, chassis, 0.11, 0.12, 0.18, 10, paleBlueGlow, 0, 1.48, 0.25);
        addStretcher(0.4);
    }

    const origMats = [];
    chassis.traverse((o) => { if (o.isMesh) origMats.push([o, o.material]); });
    const burntMat = mat(THREE, "#22201E", 1.0, 0.05);

    const applyPose = (anim = "parked", frameIdx = 0, totalFrames = 2) => {
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        chassis.position.set(0, 0, 0);
        chassis.rotation.set(0, 0, 0);
        for (const [m, orig] of origMats) m.material = anim === "burnt" ? burntMat : orig;

        if (lampMesh) lampMesh.material.emissiveIntensity = anim === "lamp-on" ? (frameIdx % 2 === 0 ? 1.8 : 0.4) : 0.15;
        if (rearDoorL) rearDoorL.rotation.y = anim === "doors-open" || anim === "stretcher" ? -1.4 : 0;
        if (rearDoorR) rearDoorR.rotation.y = anim === "doors-open" || anim === "stretcher" ? 1.4 : 0;
        if (stretcher) {
            stretcher.visible = anim === "stretcher";
            if (anim === "stretcher") stretcher.position.z = (k === "lifeboat" ? 0.3 : 1.72) + (frameIdx % 2 === 0 ? -0.35 : 0.35);
        }

        if (anim === "driving") {
            chassis.position.y = Math.abs(Math.sin(phase)) * 0.04;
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

    applyPose("parked", 0, 2);
    return { root, applyPose };
}
