/**
 * GV106 — Procedural 1947–1956 HD PBR models for 5 town transit, haulage and
 * rural vehicles:
 *   - n-svc-tram (16 facings, warm window & headlamp glow in `lit` only)
 *   - n-town-veh-donkey-cart (8 facings)
 *   - n-build-settler-cart (8 facings)
 *   - n-svc-timber-cart (8 facings)
 *   - n-svc-town-fuel-tanker (8 facings)
 *
 * Zero team colour (`team: false`), zero red cross/crescent, zero real brands.
 */

function mat(THREE, color, roughness = 0.62, metalness = 0.22, emissive = 0x000000, emissiveIntensity = 0) {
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

function addWheel(THREE, parent, x, y, z, r, w, wheels, rimColor = "#C2C8CC") {
    const tire = addCyl(THREE, parent, r, r, w, 12, mat(THREE, "#222428", 0.92, 0.05), x, y, z, 0, 0, Math.PI / 2);
    addCyl(THREE, tire, r * 0.44, r * 0.44, w + 0.03, 8, mat(THREE, rimColor, 0.35, 0.72), 0, 0, 0);
    wheels.push(tire);
    return tire;
}

function addSpokedCartWheel(THREE, parent, x, y, z, r, w, woodMat, ironMat, wheels) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 6, 14), ironMat);
    rim.rotation.y = Math.PI / 2;
    grp.add(rim);
    addCyl(THREE, grp, 0.08, 0.08, w + 0.04, 8, woodMat, 0, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
        addBox(THREE, grp, 0.035, r * 1.9, 0.04, woodMat, 0, 0, 0, (i / 4) * Math.PI, 0, 0);
    }
    parent.add(grp);
    wheels.push(grp);
    return grp;
}

export function buildTownTransitVehicle(THREE, _materials, spec) {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);
    const wheels = [];
    const litOnlyMeshes = [];
    const k = spec.kind;

    const body = mat(THREE, spec.body, 0.50, 0.24);
    const accent = mat(THREE, spec.accent, 0.56, 0.20);
    const glassDark = mat(THREE, "#2B3C48", 0.22, 0.58);
    const windowLit = mat(THREE, "#FFCE68", 0.20, 0.05, 0xffaa28, 1.9);
    const lampLit = mat(THREE, "#FFE28A", 0.18, 0.05, 0xffc040, 2.2);
    const dark = mat(THREE, "#282C32", 0.72, 0.42);
    const steel = mat(THREE, "#5A626A", 0.42, 0.72);
    const brass = mat(THREE, "#C8A048", 0.34, 0.78);
    const wood = mat(THREE, "#8A6640", 0.88, 0.04);
    const darkWood = mat(THREE, "#543B24", 0.92, 0.04);
    const cutWood = mat(THREE, "#D6B88C", 0.90, 0.02);

    let animParts = {};

    if (k === "tram") {
        // 1950s electric city streetcar: cream & crimson-maroon, bow ends, clerestory vents, diamond pantograph
        const len = 4.95, wid = 1.56;
        // Twin steel bogies
        for (const bz of [-1.42, 1.42]) {
            addBox(THREE, chassis, 1.16, 0.22, 0.92, dark, 0, 0.30, bz);
            for (const wx of [-0.56, 0.56]) {
                addWheel(THREE, chassis, wx, 0.24, bz - 0.30, 0.24, 0.12, wheels, "#7A828A");
                addWheel(THREE, chassis, wx, 0.24, bz + 0.30, 0.24, 0.12, wheels, "#7A828A");
            }
        }
        // Lower crimson-maroon skirt + rounded bow ends
        addBox(THREE, chassis, wid, 0.62, len - 0.48, accent, 0, 0.72, 0);
        for (const ez of [-(len - 0.48) / 2, (len - 0.48) / 2]) {
            addCyl(THREE, chassis, wid * 0.49, wid * 0.49, 0.62, 12, accent, 0, 0.72, ez);
        }
        // Cream window belt + roof
        addBox(THREE, chassis, wid - 0.04, 0.58, len - 0.52, body, 0, 1.32, 0);
        for (const ez of [-(len - 0.52) / 2, (len - 0.52) / 2]) {
            addCyl(THREE, chassis, (wid - 0.04) * 0.49, (wid - 0.04) * 0.49, 0.58, 12, body, 0, 1.32, ez);
        }
        // Dark window band (default) + warm glowing window overlay (`lit` only)
        addBox(THREE, chassis, wid - 0.01, 0.40, len - 0.72, glassDark, 0, 1.34, 0);
        for (const ez of [-(len - 0.68) / 2, (len - 0.68) / 2]) {
            addCyl(THREE, chassis, (wid - 0.01) * 0.49, (wid - 0.01) * 0.49, 0.40, 12, glassDark, 0, 1.34, ez);
        }
        const litWinGroup = new THREE.Group();
        for (const wz of [-1.52, -0.92, -0.30, 0.30, 0.92, 1.52]) {
            addBox(THREE, litWinGroup, wid + 0.02, 0.32, 0.44, windowLit, 0, 1.34, wz);
        }
        // Front & rear brass headlamp rings + glowing lenses in `lit`
        for (const ez of [-len * 0.5 + 0.02, len * 0.5 - 0.02]) {
            addCyl(THREE, chassis, 0.14, 0.14, 0.08, 10, brass, 0, 0.76, ez, Math.PI / 2, 0, 0);
            addCyl(THREE, litWinGroup, 0.11, 0.11, 0.11, 10, lampLit, 0, 0.76, ez, Math.PI / 2, 0, 0);
        }
        chassis.add(litWinGroup);
        litOnlyMeshes.push(litWinGroup);

        // Cream clerestory roof & vents
        addBox(THREE, chassis, wid - 0.06, 0.16, len - 0.44, body, 0, 1.68, 0);
        for (const ez of [-(len - 0.44) / 2, (len - 0.44) / 2]) {
            addCyl(THREE, chassis, (wid - 0.06) * 0.49, (wid - 0.06) * 0.49, 0.16, 12, body, 0, 1.68, ez);
        }
        addBox(THREE, chassis, 0.78, 0.14, 3.10, mat(THREE, "#6D6860", 0.72, 0.2), 0, 1.82, 0);

        // Rooftop diamond pantograph
        const panto = new THREE.Group();
        panto.position.set(0, 1.88, -0.35);
        addBox(THREE, panto, 0.58, 0.08, 0.58, steel, 0, 0.04, 0);
        addBox(THREE, panto, 0.05, 0.56, 0.05, steel, -0.20, 0.26, 0.18, -0.58, 0, 0);
        addBox(THREE, panto, 0.05, 0.56, 0.05, steel, 0.20, 0.26, 0.18, -0.58, 0, 0);
        addBox(THREE, panto, 0.05, 0.56, 0.05, steel, -0.20, 0.26, -0.18, 0.58, 0, 0);
        addBox(THREE, panto, 0.05, 0.56, 0.05, steel, 0.20, 0.26, -0.18, 0.58, 0, 0);
        addBox(THREE, panto, 0.88, 0.045, 0.06, steel, 0, 0.50, 0);
        chassis.add(panto);
        animParts = { panto };
    } else if (k === "donkey-cart") {
        // Two-wheeled wooden slat cart pulled by a small grey-brown donkey with long ears
        const donkeyMat = mat(THREE, spec.accent, 0.92, 0.02);
        const hoofMat = mat(THREE, "#2B2622", 0.9, 0.05);
        const sackMat = mat(THREE, "#B8A074", 0.94, 0.02);
        const jarMat = mat(THREE, "#B86642", 0.84, 0.04);

        addSpokedCartWheel(THREE, chassis, -0.68, 0.36, 0.62, 0.36, 0.08, wood, dark, wheels);
        addSpokedCartWheel(THREE, chassis, 0.68, 0.36, 0.62, 0.36, 0.08, wood, dark, wheels);
        // Cart bed & slat sides
        addBox(THREE, chassis, 1.24, 0.12, 1.56, wood, 0, 0.44, 0.62);
        for (const sx of [-0.60, 0.60]) {
            addBox(THREE, chassis, 0.07, 0.38, 1.54, wood, sx, 0.66, 0.62);
            // Harness shafts forward to donkey
            addBox(THREE, chassis, 0.05, 0.06, 1.25, darkWood, sx * 0.62, 0.56, -0.62);
        }
        addBox(THREE, chassis, 1.26, 0.36, 0.07, wood, 0, 0.65, 1.38);
        // Burlap sacks & terracotta water jars
        addBox(THREE, chassis, 0.56, 0.28, 0.66, sackMat, -0.24, 0.64, 0.38, 0, 0.1, 0);
        addBox(THREE, chassis, 0.52, 0.24, 0.58, sackMat, 0.26, 0.62, 0.72, 0, -0.15, 0);
        addCyl(THREE, chassis, 0.13, 0.17, 0.36, 10, jarMat, -0.24, 0.68, 1.00);
        addCyl(THREE, chassis, 0.10, 0.14, 0.30, 10, jarMat, 0.28, 0.66, 0.22);

        // Donkey figure
        const donkey = new THREE.Group();
        addBox(THREE, donkey, 0.48, 0.44, 0.96, donkeyMat, 0, 0.68, -0.88);
        for (const lx of [-0.16, 0.16]) {
            for (const lz of [-0.52, -1.24]) {
                addBox(THREE, donkey, 0.10, 0.46, 0.10, donkeyMat, lx, 0.26, lz);
                addBox(THREE, donkey, 0.11, 0.07, 0.11, hoofMat, lx, 0.04, lz);
            }
        }
        // Neck, head & long ears
        addBox(THREE, donkey, 0.22, 0.42, 0.26, donkeyMat, 0, 0.98, -1.34, 0.45, 0, 0);
        addBox(THREE, donkey, 0.22, 0.20, 0.38, donkeyMat, 0, 1.12, -1.56, 0.22, 0, 0);
        addBox(THREE, donkey, 0.06, 0.28, 0.08, donkeyMat, -0.09, 1.32, -1.44, -0.18, 0, 0.15);
        addBox(THREE, donkey, 0.06, 0.28, 0.08, donkeyMat, 0.09, 1.32, -1.44, -0.18, 0, -0.15);
        chassis.add(donkey);
        animParts = { bob: donkey };
    } else if (k === "settler-cart") {
        // Arched weathered-canvas covered wooden wagon pulled by a draft horse
        const horseMat = mat(THREE, "#6B452C", 0.90, 0.02);
        const maneMat = mat(THREE, "#2B201A", 0.95, 0.02);
        const canvasMat = mat(THREE, spec.body, 0.94, 0.02);

        addSpokedCartWheel(THREE, chassis, -0.82, 0.46, 1.24, 0.46, 0.10, darkWood, dark, wheels);
        addSpokedCartWheel(THREE, chassis, 0.82, 0.46, 1.24, 0.46, 0.10, darkWood, dark, wheels);
        addSpokedCartWheel(THREE, chassis, -0.78, 0.38, -0.06, 0.38, 0.09, darkWood, dark, wheels);
        addSpokedCartWheel(THREE, chassis, 0.78, 0.38, -0.06, 0.38, 0.09, darkWood, dark, wheels);
        // Wooden wagon box
        addBox(THREE, chassis, 1.48, 0.50, 2.38, accent, 0, 0.74, 0.62);
        // Arched weathered canvas hoop canopy
        const canopy = addCyl(THREE, chassis, 0.76, 0.76, 2.32, 12, canvasMat, 0, 1.00, 0.62, Math.PI / 2, 0, 0,);
        canopy.scale.set(1.0, 1.0, 0.92);
        // Rear dark interior recess + wooden chest & rolled bundles
        addBox(THREE, chassis, 1.24, 0.68, 0.14, darkWood, 0, 1.22, 1.72);
        addBox(THREE, chassis, 0.62, 0.34, 0.42, wood, -0.26, 0.98, 1.68);
        addCyl(THREE, chassis, 0.14, 0.14, 0.56, 8, mat(THREE, "#7B4E3C", 0.92), 0.34, 0.98, 1.68, 0, 0, Math.PI / 2);

        // Shafts & draft horse
        for (const sx of [-0.40, 0.40]) {
            addBox(THREE, chassis, 0.06, 0.07, 1.32, darkWood, sx, 0.68, -1.04);
        }
        const horse = new THREE.Group();
        addBox(THREE, horse, 0.62, 0.64, 1.34, horseMat, 0, 0.90, -1.34);
        for (const lx of [-0.20, 0.20]) {
            for (const lz of [-0.88, -1.80]) {
                addBox(THREE, horse, 0.13, 0.60, 0.13, horseMat, lx, 0.32, lz);
            }
        }
        addBox(THREE, horse, 0.28, 0.58, 0.34, horseMat, 0, 1.32, -1.88, 0.42, 0, 0);
        addBox(THREE, horse, 0.26, 0.26, 0.46, horseMat, 0, 1.48, -2.14, 0.22, 0, 0);
        addBox(THREE, horse, 0.10, 0.46, 0.10, maneMat, 0, 1.42, -1.78, 0.42, 0, 0);
        chassis.add(horse);
        animParts = { bob: horse };
    } else if (k === "timber-cart") {
        // Heavy 1950s flatbed timber lorry with iron stanchions & chained felled tree trunks
        const len = 4.55, wid = 1.68;
        for (const wz of [-1.42, 0.68, 1.56]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.40, wz, 0.40, 0.20, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.40, wz, 0.40, 0.20, wheels);
        }
        addBox(THREE, chassis, wid, 0.30, len, dark, 0, 0.50, 0);
        addBox(THREE, chassis, wid, 1.06, 1.34, body, 0, 1.06, -1.42);
        addBox(THREE, chassis, wid - 0.16, 0.42, 0.14, glassDark, 0, 1.30, -2.06);
        addBox(THREE, chassis, wid + 0.08, 0.14, 0.16, steel, 0, 0.46, -len * 0.5 - 0.06);
        // Timber flatbed & iron side stanchions
        addBox(THREE, chassis, wid + 0.02, 0.14, 3.05, darkWood, 0, 0.72, 0.78);
        for (const sx of [-0.78, 0.78]) {
            for (const sz of [-0.42, 0.76, 1.94]) {
                addBox(THREE, chassis, 0.07, 1.08, 0.07, steel, sx, 1.24, sz);
            }
        }
        // Pyramid stack of 5 felled logs with pale cut ends
        const logPos = [
            [-0.44, 1.00], [0.00, 1.00], [0.44, 1.00],
            [-0.22, 1.38], [0.22, 1.38]
        ];
        for (const [lx, ly] of logPos) {
            addCyl(THREE, chassis, 0.21, 0.22, 2.98, 10, accent, lx, ly, 0.80, Math.PI / 2, 0, 0);
            addCyl(THREE, chassis, 0.20, 0.20, 0.04, 10, cutWood, lx, ly, 2.29, Math.PI / 2, 0, 0);
            addCyl(THREE, chassis, 0.20, 0.20, 0.04, 10, cutWood, lx, ly, -0.69, Math.PI / 2, 0, 0);
        }
        // Iron binder chains across the load
        for (const cz of [0.18, 1.36]) {
            addBox(THREE, chassis, 1.56, 0.06, 0.07, dark, 0, 1.56, cz);
            for (const sx of [-0.76, 0.76]) {
                addBox(THREE, chassis, 0.06, 0.78, 0.07, dark, sx, 1.18, cz);
            }
        }
    } else if (k === "town-fuel-tanker") {
        // Civilian town heating-oil tanker: deep blue-grey cab, cream cylindrical tank, slate band, hose reel
        const len = 4.25, wid = 1.66;
        for (const wz of [-1.32, 1.24]) {
            addWheel(THREE, chassis, -wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
            addWheel(THREE, chassis, wid * 0.48, 0.38, wz, 0.38, 0.20, wheels);
        }
        addBox(THREE, chassis, wid, 0.30, len, dark, 0, 0.48, 0);
        addBox(THREE, chassis, wid, 1.08, 1.38, body, 0, 1.02, -1.24);
        addBox(THREE, chassis, wid - 0.16, 0.44, 0.14, glassDark, 0, 1.28, -1.90);
        addBox(THREE, chassis, wid + 0.08, 0.14, 0.16, steel, 0, 0.44, -len * 0.5 - 0.06);
        // Cream cylindrical heating-oil tank + slate belly band
        addCyl(THREE, chassis, 0.70, 0.70, 2.52, 14, accent, 0, 1.26, 0.72, Math.PI / 2, 0, 0);
        addCyl(THREE, chassis, 0.725, 0.725, 0.72, 14, body, 0, 1.26, 0.72, Math.PI / 2, 0, 0);
        // Twin brass filler caps on top
        for (const fz of [0.16, 1.28]) {
            addCyl(THREE, chassis, 0.15, 0.16, 0.12, 8, brass, 0, 1.98, fz);
        }
        // Rear hose cabinet & swinging delivery hose (`working`)
        addBox(THREE, chassis, 1.18, 0.58, 0.28, body, 0, 0.86, 2.02);
        const hose = new THREE.Group();
        hose.position.set(0, 0.90, 2.16);
        addCyl(THREE, hose, 0.16, 0.16, 0.18, 10, dark, 0, 0, 0, Math.PI / 2, 0, 0);
        addCyl(THREE, hose, 0.045, 0.045, 0.58, 8, dark, 0.20, -0.22, 0.06, 0, 0, 0.42);
        addCyl(THREE, hose, 0.055, 0.055, 0.16, 8, brass, 0.34, -0.48, 0.06, 0, 0, 0.42);
        chassis.add(hose);
        animParts = { hose };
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
        for (const g of litOnlyMeshes) g.visible = anim === "lit";

        if (animParts.hose) animParts.hose.rotation.z = anim === "working" ? s * 0.35 : 0;
        if (animParts.bob) animParts.bob.position.y = anim === "driving" || anim === "working" ? Math.abs(Math.sin(phase * 2)) * 0.06 : 0;
        if (animParts.panto) animParts.panto.position.y = anim === "driving" || anim === "lit" ? 1.88 + Math.sin(phase) * 0.025 : 1.88;

        if (anim === "driving" || anim === "lit") {
            chassis.position.y = anim === "driving" ? Math.abs(Math.sin(phase * 2)) * 0.035 : 0;
            if (anim === "driving") {
                for (const w of wheels) w.rotation.x = -phase;
            }
        } else if (anim === "crashed") {
            chassis.rotation.z = 0.18;
            chassis.rotation.x = 0.07;
            chassis.position.y = -0.08;
        } else if (anim === "burnt") {
            chassis.rotation.z = -0.10;
            chassis.position.y = -0.10;
        }
    };

    applyPose("parked", 0, 4);
    return { root, applyPose };
}
