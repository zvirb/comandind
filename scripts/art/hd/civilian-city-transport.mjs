/**
 * Shared Three.js HD PBR models for CV14 1950s city transport:
 * car yard, petrol station (with animated `burning` state!), garage & car wash,
 * bus station, taxi rank, railway station, civil airfield (with twin-prop airliner),
 * tileable gravel runway (with windsock & night oil lamps), plus parked car, bus
 * and lorry street props.
 *
 * Zero team colour, zero real-world brands, zero red cross/crescent.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
    addSign,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";

function makeParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null,
        flames: [],
        fireSmoke: [],
        radarPivot: null
    };
}

function applyTransportState(parts, state = "lit", frameIdx = 0, totalFrames = 4) {
    const isBurning = state === "burning";
    const baseState = isBurning ? "damaged" : state;
    applyCivilianBuildingState(parts, baseState, frameIdx, totalFrames);

    for (let i = 0; i < parts.flames.length; i++) {
        const fl = parts.flames[i];
        fl.visible = isBurning;
        if (isBurning && fl.userData.basePos) {
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2 + i * 1.4;
            fl.scale.set(
                0.85 + Math.sin(phase) * 0.22,
                0.82 + Math.cos(phase * 1.3) * 0.32,
                0.85 + Math.sin(phase + 0.7) * 0.22
            );
            fl.position.y = fl.userData.basePos.y + Math.abs(Math.sin(phase)) * 0.08;
        }
    }

    for (let i = 0; i < parts.fireSmoke.length; i++) {
        const sm = parts.fireSmoke[i];
        sm.visible = isBurning;
        if (isBurning && sm.userData.basePos) {
            const cycle = ((frameIdx / Math.max(1, totalFrames)) + i / Math.max(1, parts.fireSmoke.length)) % 1;
            const bp = sm.userData.basePos;
            sm.position.set(
                bp.x + cycle * 0.22 + Math.sin(cycle * Math.PI * 2) * 0.04,
                bp.y + cycle * 0.58,
                bp.z - cycle * 0.12
            );
            sm.scale.setScalar(0.75 + cycle * 0.95);
        }
    }

    if (parts.radarPivot) {
        parts.radarPivot.rotation.y = state === "lit" ? (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2 : 0;
    }
}

function addSedan(THREE, parent, { x = 0, y = 0.10, z = 0, rotY = 0, bodyHex = "#4E6A7C", scale = 1 }) {
    const car = new THREE.Group();
    car.position.set(x, y, z);
    car.rotation.y = rotY;
    car.scale.setScalar(scale);
    parent.add(car);

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.36, metalness: 0.30 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#283947", roughness: 0.18, metalness: 0.55 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: "#D6DCE0", roughness: 0.22, metalness: 0.85 });
    const tyreMat = new THREE.MeshStandardMaterial({ color: "#222426", roughness: 0.92 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.22), bodyMat);
    chassis.position.set(0, 0.09, 0);
    car.add(chassis);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.095, 0.19), bodyMat);
    cabin.position.set(-0.02, 0.18, 0);
    car.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.20), glassMat);
    glass.position.set(-0.02, 0.175, 0);
    car.add(glass);
    for (const bx of [-0.24, 0.24]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, 0.23), chromeMat);
        bumper.position.set(bx, 0.06, 0);
        car.add(bumper);
    }
    for (const wx of [-0.14, 0.14]) {
        for (const wz of [-0.11, 0.11]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.035, 8), tyreMat);
            w.rotation.x = Math.PI / 2;
            w.position.set(wx, 0.048, wz);
            car.add(w);
        }
    }
    return car;
}

function addBus(THREE, parent, { x = 0, y = 0.10, z = 0, rotY = 0, bodyHex = "#3E6254", topHex = "#EAE2CF", scale = 1 }) {
    const bus = new THREE.Group();
    bus.position.set(x, y, z);
    bus.rotation.y = rotY;
    bus.scale.setScalar(scale);
    parent.add(bus);

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.44, metalness: 0.18 });
    const topMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.56 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#283947", roughness: 0.18, metalness: 0.5 });
    const tyreMat = new THREE.MeshStandardMaterial({ color: "#222426", roughness: 0.92 });

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.30), bodyMat);
    lower.position.set(0, 0.14, 0);
    bus.add(lower);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.16, 0.29), topMat);
    upper.position.set(0, 0.30, 0);
    bus.add(upper);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 0.305), glassMat);
    winBand.position.set(0.01, 0.28, 0);
    bus.add(winBand);

    for (const wx of [-0.28, 0.28]) {
        for (const wz of [-0.15, 0.15]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.042, 8), tyreMat);
            w.rotation.x = Math.PI / 2;
            w.position.set(wx, 0.062, wz);
            bus.add(w);
        }
    }
    return bus;
}

function addLorry(THREE, parent, { x = 0, y = 0.10, z = 0, rotY = 0, scale = 1 }) {
    const lorry = new THREE.Group();
    lorry.position.set(x, y, z);
    lorry.rotation.y = rotY;
    lorry.scale.setScalar(scale);
    parent.add(lorry);

    const cabMat = new THREE.MeshStandardMaterial({ color: "#55685D", roughness: 0.52, metalness: 0.24 });
    const canvasMat = new THREE.MeshStandardMaterial({ color: "#C2B28F", roughness: 0.92 });
    const bedMat = new THREE.MeshStandardMaterial({ color: "#5C432D", roughness: 0.90 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#283947", roughness: 0.2, metalness: 0.45 });
    const tyreMat = new THREE.MeshStandardMaterial({ color: "#222426", roughness: 0.92 });

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), cabMat);
    cab.position.set(0.28, 0.20, 0);
    lorry.add(cab);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.26), glassMat);
    wind.position.set(0.38, 0.24, 0);
    lorry.add(wind);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.30), bedMat);
    bed.position.set(-0.16, 0.12, 0);
    lorry.add(bed);
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.28), canvasMat);
    tarp.position.set(-0.16, 0.27, 0);
    lorry.add(tarp);

    for (const wx of [-0.30, 0.28]) {
        for (const wz of [-0.15, 0.15]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), tyreMat);
            w.rotation.x = Math.PI / 2;
            w.position.set(wx, 0.06, wz);
            lorry.add(w);
        }
    }
    return lorry;
}

function buildClockMaterial(THREE) {
    const size = 96;
    const c = document.createElement("canvas");
    c.width = size; c.height = size;
    const ctx = c.getContext("2d");
    const r = size / 2;
    ctx.fillStyle = "#F4EFE2"; ctx.beginPath(); ctx.arc(r, r, r - 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#2E2A25"; ctx.lineWidth = 5; ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(r, r); ctx.lineTo(r - 16, r - 10); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r, r); ctx.lineTo(r + 20, r - 14); ctx.stroke();
    const map = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.45 });
}

function buildCarYard(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "plaster", "#DDD4C2", { seed, repeatX: 1, repeatY: 1 });
    const officeW = 0.78, officeD = 0.56 * Z_DEPTH_SCALE, officeH = 0.62;
    const ox = -0.92, oz = -0.44 * Z_DEPTH_SCALE;

    const office = new THREE.Mesh(new THREE.BoxGeometry(officeW, officeH, officeD), wallMat);
    office.position.set(ox, baseY + officeH * 0.5, oz);
    body.add(office);
    addDoor(THREE, body, parts, { x: ox - 0.16, y: baseY + 0.19, z: oz + officeD * 0.5 + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: ox + 0.16, y: baseY + 0.26, z: oz + officeD * 0.5 + 0.01, width: 0.26, height: 0.22, kit, withShutters: false });
    addSign(THREE, body, { x: ox, y: baseY + 0.54, z: oz + officeD * 0.5 + 0.04, width: 0.74, height: 0.14, text: "USED CARS", kit });

    // Overhead string of colourful triangular bunting pennants
    const poleMat = new THREE.MeshStandardMaterial({ color: "#3A3E42", roughness: 0.6, metalness: 0.5 });
    for (const px of [-1.28, 1.28]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.88, 6), poleMat);
        pole.position.set(px, baseY + 0.44, 0.68 * Z_DEPTH_SCALE);
        body.add(pole);
    }
    const line = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.015, 0.015), poleMat);
    line.position.set(0, baseY + 0.82, 0.68 * Z_DEPTH_SCALE);
    body.add(line);
    const flagColors = ["#C9483E", "#E6C14C", "#4880B8", "#509E62"];
    for (let i = 0; i < 10; i++) {
        const flag = new THREE.Mesh(
            new THREE.ConeGeometry(0.06, 0.13, 3),
            new THREE.MeshStandardMaterial({ color: flagColors[i % flagColors.length], roughness: 0.8 })
        );
        flag.rotation.z = Math.PI;
        flag.position.set(-1.12 + i * 0.25, baseY + 0.75, 0.68 * Z_DEPTH_SCALE);
        body.add(flag);
    }

    // Two neat rows of colourful 1950s used sedans
    const paints = ["#4A6B82", "#9E463F", "#6B8263", "#C7A652", "#524C5C", "#B88C68"];
    for (let i = 0; i < 3; i++) {
        addSedan(THREE, body, { x: 0.05 + i * 0.54, y: baseY, z: -0.34 * Z_DEPTH_SCALE, rotY: Math.PI / 2, bodyHex: paints[i], scale: 0.92 });
        addSedan(THREE, body, { x: -0.78 + i * 0.72, y: baseY, z: 0.34 * Z_DEPTH_SCALE, rotY: -Math.PI / 2, bodyHex: paints[i + 3], scale: 0.92 });
    }

    return { w: officeW, d: officeD, h: officeH, cx: ox, cz: oz };
}

function buildPetrolStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "concrete", "#D8D4C8", { seed, repeatX: 1, repeatY: 1 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: "#EDE7D9", roughness: 0.65 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: "#B84238", roughness: 0.60 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: "#C9443A", roughness: 0.42, metalness: 0.25 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4E5459", roughness: 0.55, metalness: 0.6 });

    // Service office at back
    const offW = 1.54, offD = 0.56 * Z_DEPTH_SCALE, offH = 0.64;
    const offZ = -0.50 * Z_DEPTH_SCALE;
    const office = new THREE.Mesh(new THREE.BoxGeometry(offW, offH, offD), wallMat);
    office.position.set(0, baseY + offH * 0.5, offZ);
    body.add(office);
    addDoor(THREE, body, parts, { x: -0.44, y: baseY + 0.19, z: offZ + offD * 0.5 + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.24, y: baseY + 0.28, z: offZ + offD * 0.5 + 0.01, width: 0.46, height: 0.24, kit, withShutters: false });

    // Cantilevered forecourt canopy on two steel columns
    const canZ = 0.22 * Z_DEPTH_SCALE;
    const canY = baseY + 0.72;
    for (const cx of [-0.52, 0.52]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.08), steelMat);
        col.position.set(cx, baseY + 0.34, canZ);
        body.add(col);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.10, 0.66 * Z_DEPTH_SCALE), canopyMat);
    canopy.position.set(0, canY, canZ);
    body.add(canopy);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.06, 0.68 * Z_DEPTH_SCALE), stripeMat);
    band.position.set(0, canY + 0.05, canZ);
    body.add(band);
    addSign(THREE, body, { x: 0, y: canY + 0.02, z: canZ + 0.34 * Z_DEPTH_SCALE + 0.02, width: 0.94, height: 0.14, text: "PETROL", kit, accentHex: "#D4483B" });

    // Two classic 1950s dial petrol pumps under canopy
    for (const px of [-0.24, 0.24]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.12), pumpMat);
        pump.position.set(px, baseY + 0.17, canZ);
        body.add(pump);
        const dial = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.10, 0.135),
            new THREE.MeshStandardMaterial({ color: "#FFF4CC", emissive: "#FFD078", emissiveIntensity: 0.9 })
        );
        dial.position.set(px, baseY + 0.26, canZ);
        markNightGlow(dial, "#FFD98A");
        body.add(dial);
        parts.nightGlowMeshes.push(dial);
        parts.emissiveMats.push(dial.material);
        parts.baseEmissiveIntensities.push(0.9);
    }
    addLamp(THREE, body, parts, { x: 0, y: canY - 0.08, z: canZ, color: "#FFF0C2", scale: 1.25 });

    // Animated `burning` flames & billowing black smoke puffs (visible ONLY in `burning`)
    const flameColors = ["#FF5917", "#FF9A1F", "#FFE066"];
    for (let i = 0; i < 6; i++) {
        const flMat = new THREE.MeshStandardMaterial({
            color: flameColors[i % flameColors.length],
            emissive: flameColors[i % flameColors.length],
            emissiveIntensity: 2.6,
            roughness: 0.2
        });
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16 + (i % 2) * 0.08, 0.56 + (i % 3) * 0.18, 7), flMat);
        const bp = {
            x: -0.46 + i * 0.18,
            y: baseY + 0.36 + (i % 2) * 0.42,
            z: canZ + ((i % 3) - 1) * 0.14
        };
        fl.position.set(bp.x, bp.y, bp.z);
        fl.userData.basePos = bp;
        fl.visible = false;
        body.add(fl);
        parts.flames.push(fl);
    }
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#2A2826", roughness: 1.0, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 4; i++) {
        const sm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), smokeMat);
        const bp = { x: -0.22 + i * 0.16, y: canY + 0.32, z: canZ - 0.06 };
        sm.position.set(bp.x, bp.y, bp.z);
        sm.userData.basePos = bp;
        sm.visible = false;
        body.add(sm);
        parts.fireSmoke.push(sm);
    }

    return { w: offW, d: offD, h: offH, cx: 0, cz: offZ };
}

function buildGarage(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8B5444", { seed, repeatX: 2, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4D565E", roughness: 0.5, metalness: 0.6 });
    const mistMat = new THREE.MeshStandardMaterial({ color: "#9CD0E8", transparent: true, opacity: 0.45, roughness: 0.15 });

    const w = 1.62, d = 0.88 * Z_DEPTH_SCALE, h = 0.88, cz = -0.28 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    // Wide open lift bay
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.06), new THREE.MeshStandardMaterial({ color: "#1A1C1F", roughness: 0.85 }));
    bay.position.set(-0.34, baseY + 0.28, fz + 0.01);
    body.add(bay);
    addDoor(THREE, body, parts, { x: 0.42, y: baseY + 0.20, z: fz + 0.01, width: 0.20, height: 0.30, kit, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.72, z: fz + 0.06, width: 1.06, height: 0.15, text: "GARAGE", kit });
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);

    // Adjacent outdoor car-wash bay (gantry arch + sedan inside + water mist)
    const wz = 0.46 * Z_DEPTH_SCALE;
    for (const gx of [-0.26, 0.26]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), steelMat);
        post.position.set(0.32 + gx, baseY + 0.21, wz);
        body.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.10), new THREE.MeshStandardMaterial({ color: "#5090B8", roughness: 0.45 }));
    bar.position.set(0.32, baseY + 0.42, wz);
    body.add(bar);
    const mist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.12), mistMat);
    mist.position.set(0.32, baseY + 0.22, wz);
    body.add(mist);
    addSedan(THREE, body, { x: 0.32, y: baseY, z: wz, rotY: Math.PI / 2, bodyHex: "#4E6A7C", scale: 0.88 });

    return { w, d, h, cx: 0, cz };
}

function buildBusStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5A48", { seed, repeatX: 3, repeatY: 1 });
    const shelterMat = new THREE.MeshStandardMaterial({ color: "#B8B6AF", roughness: 0.78 });

    const w = 2.40, d = 0.76 * Z_DEPTH_SCALE, h = 0.94, cz = -0.34 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.30, height: 0.34, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.74, 0.74]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.34, z: fz + 0.01, width: 0.38, height: 0.28, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.76, z: fz + 0.06, width: 1.32, height: 0.16, text: "BUS STATION", kit });

    // Cantilevered concrete boarding shelter canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 0.42 * Z_DEPTH_SCALE), shelterMat);
    canopy.position.set(0, baseY + 0.56, fz + 0.24 * Z_DEPTH_SCALE);
    body.add(canopy);

    // Two parked 1950s city buses queued outside
    addBus(THREE, body, { x: -0.62, y: baseY, z: 0.48 * Z_DEPTH_SCALE, bodyHex: "#3E6254", scale: 0.98 });
    addBus(THREE, body, { x: 0.62, y: baseY, z: 0.48 * Z_DEPTH_SCALE, bodyHex: "#8A463B", scale: 0.98 });

    return { w, d, h, cx: 0, cz };
}

function buildTaxiRank(THREE, body, parts, kit) {
    const baseY = 0.10;
    const roofMat = new THREE.MeshStandardMaterial({ color: "#3B4A42", roughness: 0.72 });
    const postMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.6, metalness: 0.5 });

    const shelter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.26), roofMat);
    shelter.position.set(-0.28, baseY + 0.44, -0.22);
    body.add(shelter);
    for (const px of [-0.66, 0.10]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.44, 6), postMat);
        post.position.set(px, baseY + 0.22, -0.22);
        body.add(post);
    }
    addSign(THREE, body, { x: -0.28, y: baseY + 0.48, z: -0.08, width: 0.62, height: 0.11, text: "TAXIS", kit });
    addLamp(THREE, body, parts, { x: 0.66, y: baseY + 0.42, z: -0.18, color: "#FFD97A", scale: 1.05 });

    // Two cream/dark-yellow 1950s taxis queued
    addSedan(THREE, body, { x: -0.44, y: baseY, z: 0.14, bodyHex: "#D4AE46", scale: 0.94 });
    addSedan(THREE, body, { x: 0.40, y: baseY, z: 0.14, bodyHex: "#D4AE46", scale: 0.94 });

    return { w: 1.4, d: 0.6, h: 0.45, cx: 0, cz: 0 };
}

function buildRailwayStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8E4E3E", { seed, repeatX: 4, repeatY: 1 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#D4CAB8", roughness: 0.84 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#4D5459", roughness: 0.5, metalness: 0.72 });

    const w = 3.24, d = 0.96 * Z_DEPTH_SCALE, h = 1.24, cz = -0.24 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, seed: seed + 13 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    // Central gabled clock pediment
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.24), stoneMat);
    ped.position.set(0, baseY + h + 0.26, fz - 0.02);
    body.add(ped);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.035, 16), buildClockMaterial(THREE));
    clock.rotation.x = Math.PI / 2;
    clock.position.set(0, baseY + h + 0.26, fz + 0.11);
    body.add(clock);

    // Wide covered platform canopy & iron benches
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.08, 0.44 * Z_DEPTH_SCALE), new THREE.MeshStandardMaterial({ color: "#3D464E", roughness: 0.65 }));
    canopy.position.set(0, baseY + 0.62, fz + 0.24 * Z_DEPTH_SCALE);
    body.add(canopy);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.36, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-1.06, -0.58, 0.58, 1.06]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.38, z: fz + 0.01, width: 0.26, height: 0.28, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.88, z: fz + 0.01, width: 0.26, height: 0.24, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.72, z: fz + 0.42 * Z_DEPTH_SCALE, width: 1.34, height: 0.16, text: "STATION", kit });

    // Front steel rail track strip
    for (const rz of [0.68, 0.82]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.52, 0.035, 0.04), railMat);
        rail.position.set(0, baseY + 0.02, rz * Z_DEPTH_SCALE);
        body.add(rail);
    }

    return { w, d, h, cx: 0, cz };
}

function buildCivilAirfield(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#C9C6BC", { seed, repeatX: 3, repeatY: 1 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#4D7890", emissive: "#FFD98A", emissiveIntensity: 0.65, roughness: 0.15 });
    const alumMat = new THREE.MeshStandardMaterial({ color: "#D6DCE0", roughness: 0.28, metalness: 0.75 });
    const wingMat = new THREE.MeshStandardMaterial({ color: "#BFC7CC", roughness: 0.34, metalness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({ color: "#325270", roughness: 0.42 });

    // Terminal building on back-left
    const tw = 2.02, td = 0.84 * Z_DEPTH_SCALE, th = 0.86, tx = -0.68, tz = -0.68 * Z_DEPTH_SCALE;
    const term = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), concMat);
    term.position.set(tx, baseY + th * 0.5, tz);
    body.add(term);
    addSign(THREE, body, { x: tx, y: baseY + 0.68, z: tz + td * 0.5 + 0.04, width: 1.18, height: 0.16, text: "AIRFIELD", kit });
    for (const wx of [-0.62, 0, 0.62]) {
        addWindow(THREE, body, parts, { x: tx + wx, y: baseY + 0.34, z: tz + td * 0.5 + 0.01, width: 0.38, height: 0.30, kit, withShutters: false });
    }

    // Octagonal control tower on back-right
    const cx = 1.18, cz = -0.66 * Z_DEPTH_SCALE;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.48, 0.56 * Z_DEPTH_SCALE), concMat);
    shaft.position.set(cx, baseY + 0.74, cz);
    body.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.34, 0.38, 8), glassMat);
    cab.position.set(cx, baseY + 1.66, cz);
    markNightGlow(cab, "#FFE09A");
    body.add(cab);
    parts.nightGlowMeshes.push(cab);
    parts.emissiveMats.push(glassMat);
    parts.baseEmissiveIntensities.push(0.65);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 8), concMat);
    roof.position.set(cx, baseY + 1.88, cz);
    body.add(roof);

    // Small rotating tower beacon/radar
    const pivot = new THREE.Group();
    pivot.position.set(cx, baseY + 2.04, cz);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), accentMat);
    pivot.add(bar);
    body.add(pivot);
    parts.radarPivot = pivot;

    // Gleaming 1950s twin-engine propeller airliner parked on front tarmac apron
    const plane = new THREE.Group();
    plane.position.set(-0.08, baseY + 0.22, 0.44 * Z_DEPTH_SCALE);
    plane.rotation.y = 0.20;
    body.add(plane);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 2.05, 10), alumMat);
    fuse.rotation.z = Math.PI / 2;
    plane.add(fuse);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.12, 1.48, 10), accentMat);
    stripe.rotation.z = Math.PI / 2;
    stripe.scale.set(0.35, 1.0, 1.01);
    plane.add(stripe);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 2.18), wingMat);
    wings.position.set(0.14, -0.04, 0);
    plane.add(wings);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.04), accentMat);
    tail.position.set(-0.88, 0.20, 0);
    plane.add(tail);
    const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.72), wingMat);
    tailWing.position.set(-0.88, 0.02, 0);
    plane.add(tailWing);
    for (const ez of [-0.46, 0.46]) {
        const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 8), alumMat);
        nac.rotation.z = Math.PI / 2;
        nac.position.set(0.26, -0.05, ez);
        plane.add(nac);
        const prop = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.28, 0.035), new THREE.MeshStandardMaterial({ color: "#222426" }));
        prop.position.set(0.44, -0.05, ez);
        plane.add(prop);
    }

    return { w: tw, d: td, h: th, cx: tx, cz: tz };
}

function buildGravelRunway(THREE, body, parts) {
    const baseY = 0.10;
    const gravelMat = new THREE.MeshStandardMaterial({ color: "#9C9282", roughness: 0.96 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#EFECE4", roughness: 0.88 });
    const poleMat = new THREE.MeshStandardMaterial({ color: "#3A3E42", roughness: 0.6 });

    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.04, 2.38 * Z_DEPTH_SCALE), gravelMat);
    strip.position.set(0, baseY + 0.02, 0);
    body.add(strip);

    // Dashed centerline & white edge stones (joins end-to-end into ~16x3 runway)
    for (let x = -1.6; x <= 1.6; x += 0.8) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.045, 0.08), stoneMat);
        dash.position.set(x, baseY + 0.024, 0);
        body.add(dash);
    }
    for (const sz of [-1.14, 1.14]) {
        for (let x = -1.8; x <= 1.8; x += 0.6) {
            const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.12), stoneMat);
            kerb.position.set(x, baseY + 0.04, sz * Z_DEPTH_SCALE);
            body.add(kerb);
            addLamp(THREE, body, parts, { x: x + 0.28, y: baseY + 0.09, z: sz * Z_DEPTH_SCALE, color: "#FFCA66", scale: 0.85 });
        }
    }

    // Orange-and-white striped windsock on corner mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.68, 6), poleMat);
    mast.position.set(-1.72, baseY + 0.34, -1.24 * Z_DEPTH_SCALE);
    body.add(mast);
    for (let s = 0; s < 3; s++) {
        const sock = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06 - s * 0.012, 0.072 - s * 0.012, 0.12, 8),
            new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? "#E05A2B" : "#F5F2EB", roughness: 0.8 })
        );
        sock.rotation.z = Math.PI / 2;
        sock.position.set(-1.60 + s * 0.12, baseY + 0.64, -1.24 * Z_DEPTH_SCALE);
        body.add(sock);
    }

    return { w: 3.4, d: 2.0 * Z_DEPTH_SCALE, h: 0.22, cx: 0, cz: 0 };
}

const KIND_SPECS = {
    "car-yard": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 1401, build: buildCarYard },
    "petrol-station": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 1411, build: buildPetrolStation },
    "garage": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 1421, build: buildGarage },
    "bus-station": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 1431, build: buildBusStation },
    "taxi-rank": { wTiles: 2, hTiles: 1, kitId: "plain-concrete", seed: 1441, build: buildTaxiRank },
    "railway-station": { wTiles: 4, hTiles: 2, kitId: "european-brick", seed: 1451, build: buildRailwayStation },
    "civil-airfield": { wTiles: 4, hTiles: 3, kitId: "plain-concrete", seed: 1461, build: buildCivilAirfield },
    "gravel-runway": { wTiles: 4, hTiles: 3, kitId: "coastal-stone", seed: 1471, build: buildGravelRunway },
    "parked-car": {
        wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 1481,
        build: (T, b) => { addSedan(T, b, { bodyHex: "#4E6A7C", scale: 1.35 }); return { w: 0.62, d: 0.34, h: 0.26, cx: 0, cz: 0 }; }
    },
    "parked-bus": {
        wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 1485,
        build: (T, b) => { addBus(T, b, { scale: 0.92 }); return { w: 0.84, d: 0.32, h: 0.34, cx: 0, cz: 0 }; }
    },
    "parked-lorry": {
        wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 1489,
        build: (T, b) => { addLorry(T, b, { scale: 0.92 }); return { w: 0.82, d: 0.32, h: 0.34, cx: 0, cz: 0 }; }
    }
};

export function buildCityTransportBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV14 city transport kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["plain-concrete"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);

    if (kind === "garage" || kind === "bus-station" || kind === "railway-station") {
        addRearAndSideDetails(THREE, body, parts, {
            x: cx, y0: 0.10, z: cz, w, d, h, kit,
            sideWindows: spec.wTiles >= 3 ? 2 : 1,
            backDoor: true
        });
    }

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 31 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyTransportState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
