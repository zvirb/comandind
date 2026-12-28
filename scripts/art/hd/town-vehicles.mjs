/**
 * TW07 — Procedural 1947–1956 civilian vehicles & fire brigade vehicles.
 * Realistic rounded period proportions, steel/spoked wheels, bumpers, canvas/wood
 * beds, brass bell + wooden/steel ladder on fire engine, draft horse + cart.
 * Zero real-world brands, zero team colour (`team: false`).
 */

function makeMat(THREE, color, roughness = 0.65, metalness = 0.25) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addWheel(THREE, parent, x, y, z, r = 0.34, w = 0.16, wheelsOut) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), makeMat(THREE, "#222428", 0.92, 0.05));
    tire.rotation.z = Math.PI / 2;
    tire.position.set(x, y, z);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, w + 0.03, 8), makeMat(THREE, "#B8BFC4", 0.38, 0.65));
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x, y, z);
    parent.add(tire, hub);
    wheelsOut.push(tire);
}

export function buildTownVehicle(THREE, _materials, spec) {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);
    const wheels = [];
    const k = spec.kind;
    const baseHex = k === "fire-engine" ? "#A62E2A" : k === "fire-hand-pump" ? "#9C342E" : (spec.body || "#5A7080");
    const bodyMat = makeMat(THREE, baseHex, 0.48, 0.28);
    const glassMat = makeMat(THREE, "#344654", 0.20, 0.60);
    const chromeMat = makeMat(THREE, "#C8D0D4", 0.32, 0.78);
    const darkMat = makeMat(THREE, "#2A2D32", 0.72, 0.35);
    const woodMat = makeMat(THREE, "#8A6844", 0.90, 0.04);

    let ladderPivot = null;
    let pumpBeam = null;

    if (k === "bicycle") {
        addWheel(THREE, chassis, 0, 0.34, -0.68, 0.34, 0.06, wheels);
        addWheel(THREE, chassis, 0, 0.34, 0.68, 0.34, 0.06, wheels);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 1.32), bodyMat);
        frame.position.set(0, 0.62, 0);
        const bars = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.08), chromeMat);
        bars.position.set(0, 0.96, -0.52);
        chassis.add(frame, bars);
    } else if (k === "motor-scooter") {
        addWheel(THREE, chassis, 0, 0.24, -0.62, 0.24, 0.12, wheels);
        addWheel(THREE, chassis, 0, 0.24, 0.62, 0.24, 0.12, wheels);
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 1.48), bodyMat);
        body.position.set(0, 0.48, 0.06);
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.78, 0.14), bodyMat);
        shield.position.set(0, 0.74, -0.52);
        chassis.add(body, shield);
    } else if (k === "horse-cart") {
        addWheel(THREE, chassis, -0.78, 0.42, 0.45, 0.42, 0.12, wheels);
        addWheel(THREE, chassis, 0.78, 0.42, 0.45, 0.42, 0.12, wheels);
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.44, 1.92), woodMat);
        bed.position.set(0, 0.64, 0.45);
        const horse = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 1.38), makeMat(THREE, "#6E4A32", 0.92, 0.02));
        horse.position.set(0, 0.88, -1.05);
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.36), makeMat(THREE, "#6E4A32", 0.92, 0.02));
        neck.position.set(0, 1.32, -1.62);
        neck.rotation.x = 0.42;
        chassis.add(bed, horse, neck);
    } else if (k === "tractor") {
        addWheel(THREE, chassis, -0.82, 0.56, 0.58, 0.56, 0.28, wheels);
        addWheel(THREE, chassis, 0.82, 0.56, 0.58, 0.56, 0.28, wheels);
        addWheel(THREE, chassis, -0.66, 0.30, -0.82, 0.30, 0.18, wheels);
        addWheel(THREE, chassis, 0.66, 0.30, -0.82, 0.30, 0.18, wheels);
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 1.65), bodyMat);
        hood.position.set(0, 0.82, -0.25);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.36, 0.56), darkMat);
        seat.position.set(0, 1.24, 0.58);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.78, 8), darkMat);
        stack.position.set(0.28, 1.48, -0.55);
        chassis.add(hood, seat, stack);
    } else if (k === "fire-hand-pump") {
        addWheel(THREE, chassis, -0.72, 0.36, 0.15, 0.36, 0.12, wheels);
        addWheel(THREE, chassis, 0.72, 0.36, 0.15, 0.36, 0.12, wheels);
        const tank = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.58, 1.56), bodyMat);
        tank.position.set(0, 0.62, 0.15);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.72, 10), makeMat(THREE, "#C8A43C", 0.35, 0.75));
        barrel.position.set(0, 1.12, 0.15);
        pumpBeam = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.10), woodMat);
        pumpBeam.position.set(0, 1.32, 0.15);
        chassis.add(tank, barrel, pumpBeam);
    } else if (k === "bus" || k === "farm-truck" || k === "tow-truck" || k === "fire-engine") {
        const len = k === "bus" ? 4.4 : 3.9;
        const wid = 1.62;
        for (const wz of [-len * 0.32, len * 0.30]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
        }
        if (k === "bus") {
            const shell = new THREE.Mesh(new THREE.BoxGeometry(wid, 1.36, len), bodyMat);
            shell.position.set(0, 1.04, 0);
            const roof = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.10, 0.18, len - 0.12), makeMat(THREE, "#E6E0D2", 0.7));
            roof.position.set(0, 1.78, 0);
            const winBand = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.04, 0.46, len - 0.38), glassMat);
            winBand.position.set(0, 1.36, -0.05);
            chassis.add(shell, roof, winBand);
        } else {
            const cab = new THREE.Mesh(new THREE.BoxGeometry(wid, 1.12, 1.48), bodyMat);
            cab.position.set(0, 0.96, -len * 0.28);
            const wind = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.18, 0.44, 0.12), glassMat);
            wind.position.set(0, 1.24, -len * 0.28 - 0.72);
            chassis.add(cab, wind);
            const bed = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.56, 2.28), k === "farm-truck" ? woodMat : bodyMat);
            bed.position.set(0, 0.72, len * 0.18);
            chassis.add(bed);
            if (k === "fire-engine") {
                const bell = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.22, 8), makeMat(THREE, "#D4AE42", 0.28, 0.85));
                bell.position.set(0, 1.66, -len * 0.28 - 0.15);
                ladderPivot = new THREE.Group();
                ladderPivot.position.set(0, 1.18, len * 0.42);
                const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 2.95), makeMat(THREE, "#B89862", 0.82));
                ladder.position.set(0, 0.12, -1.35);
                ladderPivot.add(ladder);
                chassis.add(bell, ladderPivot);
            } else if (k === "tow-truck") {
                const boom = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.15), makeMat(THREE, "#3B3F46", 0.55, 0.65));
                boom.position.set(0, 1.48, len * 0.24);
                boom.rotation.x = 0.52;
                chassis.add(boom);
            }
        }
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.08, 0.14, 0.16), chromeMat);
        bumper.position.set(0, 0.44, -len * 0.5 - 0.06);
        chassis.add(bumper);
    } else {
        // Sedans, taxi, wedding-car, police-car, delivery-van
        const isVan = k === "delivery-van";
        const len = isVan ? 3.0 : 2.85;
        const wid = 1.38;
        for (const wz of [-0.95, 0.95]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.30, wz, 0.30, 0.16, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.30, wz, 0.30, 0.16, wheels);
        }
        const lower = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.54, len), bodyMat);
        lower.position.set(0, 0.54, 0);
        const upper = new THREE.Mesh(
            new THREE.BoxGeometry(wid - 0.14, isVan ? 0.84 : 0.48, isVan ? len - 0.32 : 1.36),
            isVan ? bodyMat : k === "police-car" ? makeMat(THREE, "#E8E8EC", 0.45, 0.2) : bodyMat
        );
        upper.position.set(0, isVan ? 1.18 : 1.02, isVan ? 0.08 : 0.06);
        const wind = new THREE.Mesh(
            new THREE.BoxGeometry(wid - 0.10, isVan ? 0.36 : 0.30, isVan ? 0.42 : 0.92),
            glassMat
        );
        wind.position.set(0, isVan ? 1.24 : 1.04, isVan ? -1.16 : 0.06);
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.08, 0.10, 0.14), chromeMat);
        bumper.position.set(0, 0.34, -len * 0.5 - 0.05);
        chassis.add(lower, upper, wind, bumper);

        if (k === "taxi") {
            const sign = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.18), makeMat(THREE, "#FFE27A", 0.4));
            sign.position.set(0, 1.32, -0.05);
            chassis.add(sign);
        } else if (k === "police-car") {
            const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.16, 8), new THREE.MeshStandardMaterial({ color: "#4D94E8", emissive: "#3B82F6", emissiveIntensity: 1.4 }));
            lamp.position.set(0, 1.34, -0.05);
            chassis.add(lamp);
        } else if (k === "wedding-car") {
            const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 1.15), makeMat(THREE, "#F4DCE0", 0.7));
            ribbon.position.set(0, 0.84, -0.82);
            chassis.add(ribbon);
        }
    }

    const origMats = [];
    chassis.traverse((o) => { if (o.isMesh) origMats.push([o, o.material]); });
    const burntMat = makeMat(THREE, "#22201E", 1.0, 0.05);

    const applyPose = (anim = "parked", frameIdx = 0, totalFrames = 4) => {
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        chassis.position.set(0, 0, 0);
        chassis.rotation.set(0, 0, 0);
        for (const [m, orig] of origMats) m.material = anim === "burnt" ? burntMat : orig;
        if (ladderPivot) ladderPivot.rotation.x = anim === "ladder-up" ? 0.45 + Math.sin(phase) * 0.14 : 0;
        if (pumpBeam) pumpBeam.rotation.z = anim === "pumping" ? Math.sin(phase) * 0.34 : 0;

        if (anim === "driving") {
            chassis.position.y = Math.abs(Math.sin(phase * 2)) * 0.04;
            for (const w of wheels) w.rotation.x = -phase;
        } else if (anim === "crashed") {
            chassis.rotation.z = 0.22;
            chassis.rotation.x = 0.10;
            chassis.position.y = -0.08;
        } else if (anim === "burnt") {
            chassis.rotation.z = -0.10;
            chassis.position.y = -0.10;
        }
    };

    applyPose("parked", 0, 4);
    return { root, applyPose };
}
