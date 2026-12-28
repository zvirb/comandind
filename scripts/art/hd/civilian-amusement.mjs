/**
 * Shared Three.js HD PBR models for CV36 1950s amusement park rides & stalls (26 sprites).
 *
 * Authentic 1947–1956 fairground look: riveted steel trusses, timber trestles,
 * striped canvas awnings, painted wood booths, warm festoon glass bulbs.
 * Rides turn slowly across `lit` frames (`facingIds: [0, 2]`); stalls get 4 straight
 * facings (`facingIds: [0, 2, 4, 6]`) with full 4-side rear/side details (`addRearAndSideDetails`).
 * Zero team colour, zero real-world brands (invented names only).
 * 2050 rusted/overgrown variants wait on QA11 per CV36 item 6.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
    addSign,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";

function makeParts() {
    return {
        body: null, rubble: null, scorch: null, cracks: null,
        smokePuffs: [], shuttersOpen: [], shuttersClosed: [], shuttersBroken: [],
        washingIntact: [], washingSlack: [], nightGlowMeshes: [],
        lampsOn: [], lampsOff: [], emissiveMats: [], baseEmissiveIntensities: [],
        flagPivot: null,
        spinGroup: null,
        swingA: null,
        swingB: null,
        moveCars: [],
        tiltGroup: null
    };
}

function mat(THREE, color, roughness = 0.72, metalness = 0.15) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addFestoonBulb(THREE, parent, parts, x, y, z, color = "#FFE49C") {
    const m = new THREE.MeshStandardMaterial({ color, emissive: "#FFB84D", emissiveIntensity: 1.8, roughness: 0.2 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), m);
    b.position.set(x, y, z);
    markNightGlow(b, color);
    parent.add(b);
    parts.nightGlowMeshes.push(b);
    parts.emissiveMats.push(m);
    parts.baseEmissiveIntensities.push(1.8);
}

function buildBigWheel(THREE, body, parts) {
    const baseY = 0.10;
    const steelMat = mat(THREE, "#7B8288", 0.52, 0.58);
    const rimMat = mat(THREE, "#C2463A", 0.58, 0.25);
    const cabColors = ["#E6D6A8", "#4A7898", "#B84C3C", "#5D865A"];

    const tilt = new THREE.Group();
    tilt.position.set(0, baseY, 0);
    body.add(tilt);
    parts.tiltGroup = tilt;

    // A-frame riveted steel legs
    for (const sz of [-0.52, 0.52]) {
        for (const sx of [-0.62, 0.62]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.20, 0.10), steelMat);
            leg.position.set(sx * 0.52, 1.05, sz * Z_DEPTH_SCALE * 0.75);
            leg.rotation.z = sx > 0 ? 0.26 : -0.26;
            tilt.add(leg);
        }
    }

    const wheel = new THREE.Group();
    wheel.position.set(0, 2.02, 0);
    const rim1 = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.06, 7, 20), rimMat);
    rim1.position.z = -0.26;
    const rim2 = rim1.clone();
    rim2.position.z = 0.26;
    wheel.add(rim1, rim2);

    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.72, 0.04), steelMat);
        spoke.rotation.z = a;
        wheel.add(spoke);
        const car = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.44), mat(THREE, cabColors[i % cabColors.length], 0.65, 0.12));
        car.position.set(Math.cos(a) * 1.36, Math.sin(a) * 1.36, 0);
        wheel.add(car);
        addFestoonBulb(THREE, wheel, parts, Math.cos(a) * 1.44, Math.sin(a) * 1.44, 0.30);
    }
    tilt.add(wheel);
    parts.spinGroup = wheel;
    return { w: 2.2, d: 1.2 * Z_DEPTH_SCALE, h: 3.1, cx: 0, cz: 0 };
}

function buildCarousel(THREE, body, parts) {
    const baseY = 0.10;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.86, 0.14, 14), mat(THREE, "#8A6242", 0.85));
    deck.position.set(0, baseY + 0.07, 0);
    body.add(deck);

    const spin = new THREE.Group();
    spin.position.set(0, baseY + 0.14, 0);
    body.add(spin);
    parts.spinGroup = spin;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.05, 10), mat(THREE, "#C8A43C", 0.38, 0.72));
    pole.position.set(0, 0.52, 0);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.52, 12), mat(THREE, "#B23E36", 0.72));
    canopy.position.set(0, 1.18, 0);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.91, 0.91, 0.12, 12), mat(THREE, "#EDE2C8", 0.76));
    stripe.position.set(0, 0.92, 0);
    spin.add(pole, canopy, stripe);

    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.82, 6), mat(THREE, "#D4AE42", 0.3, 0.8));
        rod.position.set(Math.cos(a) * 0.58, 0.44, Math.sin(a) * 0.58);
        const horse = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.34), mat(THREE, i % 2 === 0 ? "#E8E2D4" : "#8C6244", 0.72));
        horse.position.set(Math.cos(a) * 0.58, 0.34 + (i % 2) * 0.10, Math.sin(a) * 0.58);
        horse.rotation.y = -a;
        spin.add(rod, horse);
        addFestoonBulb(THREE, spin, parts, Math.cos(a) * 0.92, 0.92, Math.sin(a) * 0.92);
    }
    return { w: 1.72, d: 1.72, h: 1.45, cx: 0, cz: 0 };
}

function buildCoasterPiece(THREE, body, parts) {
    const baseY = 0.10;
    const timber = mat(THREE, "#8B6946", 0.92);
    const railMat = mat(THREE, "#5C646B", 0.5, 0.65);
    for (const tx of [-0.62, 0, 0.62]) {
        for (const tz of [-0.36, 0.36]) {
            const h = 0.68 + (tx + 0.62) * 0.42;
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), timber);
            post.position.set(tx, baseY + h * 0.5, tz * Z_DEPTH_SCALE);
            body.add(post);
        }
    }
    for (const tz of [-0.26, 0.26]) {
        const track = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.08), railMat);
        track.position.set(0, baseY + 1.02, tz * Z_DEPTH_SCALE);
        track.rotation.z = 0.28;
        body.add(track);
    }
    const car = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.46), mat(THREE, "#B23E36", 0.52, 0.25));
    car.position.set(-0.4, baseY + 1.08, 0);
    body.add(car);
    parts.moveCars.push({ mesh: car, axis: "x", base: 0, amp: 0.55, slope: 0.28, y0: baseY + 1.12 });
    return { w: 1.78, d: 0.92 * Z_DEPTH_SCALE, h: 1.38, cx: 0, cz: 0 };
}

function buildDodgems(THREE, body, parts, kit) {
    const baseY = 0.10;
    const w = 2.52, d = 1.48 * Z_DEPTH_SCALE;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), mat(THREE, "#4D5258", 0.48, 0.55));
    floor.position.set(0, baseY + 0.06, 0);
    body.add(floor);
    for (const px of [-1.14, 1.14]) {
        for (const pz of [-0.62, 0.62]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), mat(THREE, "#C8A43C", 0.5, 0.5));
            p.position.set(px, baseY + 0.48, pz * Z_DEPTH_SCALE);
            body.add(p);
        }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.12, d + 0.12), mat(THREE, "#A83B32", 0.72));
    roof.position.set(0, baseY + 0.96, 0);
    body.add(roof);
    addSign(THREE, body, { x: 0, y: baseY + 1.02, z: d * 0.5 + 0.05, width: 1.32, height: 0.14, text: "DODGEMS", kit });
    const colors = ["#4A88B2", "#D8A43C", "#5E8C54", "#C2463A"];
    for (let i = 0; i < 4; i++) {
        const car = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), mat(THREE, colors[i], 0.5));
        const bx = -0.68 + i * 0.44;
        car.position.set(bx, baseY + 0.20, 0);
        body.add(car);
        parts.moveCars.push({ mesh: car, axis: "z", base: 0, amp: 0.28, y0: baseY + 0.20, offset: i });
    }
    for (const bx of [-0.9, -0.3, 0.3, 0.9]) addFestoonBulb(THREE, body, parts, bx, baseY + 0.90, d * 0.5 + 0.06);
    return { w, d, h: 1.08, cx: 0, cz: 0 };
}

function buildSwingBoats(THREE, body, parts) {
    const baseY = 0.10;
    const frameMat = mat(THREE, "#7C5838", 0.88);
    for (const sx of [-0.68, 0.68]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.08), frameMat);
        bar.position.set(sx, baseY + 0.62, 0);
        body.add(bar);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.08), mat(THREE, "#525860", 0.5, 0.6));
    top.position.set(0, baseY + 1.22, 0);
    body.add(top);

    for (const [idx, bx] of [[-0.32], [0.32]].entries()) {
        const p = new THREE.Group();
        p.position.set(bx, baseY + 1.20, 0);
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), mat(THREE, "#44484E", 0.55));
        rod.position.y = -0.36;
        const boat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.74), mat(THREE, idx === 0 ? "#B83E34" : "#3E6B8C", 0.68));
        boat.position.y = -0.78;
        p.add(rod, boat);
        body.add(p);
        if (idx === 0) parts.swingA = p; else parts.swingB = p;
    }
    return { w: 1.56, d: 0.78 * Z_DEPTH_SCALE, h: 1.32, cx: 0, cz: 0 };
}

function buildChairSwing(THREE, body, parts) {
    const baseY = 0.10;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.48, 10), mat(THREE, "#C8A43C", 0.42, 0.68));
    col.position.set(0, baseY + 0.74, 0);
    body.add(col);
    const spin = new THREE.Group();
    spin.position.set(0, baseY + 1.48, 0);
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.36, 12), mat(THREE, "#3E6B8C", 0.65));
    dome.position.y = 0.16;
    spin.add(dome);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const chain = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.74, 0.02), mat(THREE, "#3D4045", 0.5));
        chain.position.set(Math.cos(a) * 0.74, -0.32, Math.sin(a) * 0.74);
        chain.rotation.z = -Math.cos(a) * 0.35;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), mat(THREE, i % 2 === 0 ? "#B83E34" : "#E8DFC8", 0.72));
        seat.position.set(Math.cos(a) * 0.86, -0.68, Math.sin(a) * 0.86);
        spin.add(chain, seat);
        addFestoonBulb(THREE, spin, parts, Math.cos(a) * 0.82, 0.02, Math.sin(a) * 0.82);
    }
    body.add(spin);
    parts.spinGroup = spin;
    return { w: 1.72, d: 1.72, h: 1.78, cx: 0, cz: 0 };
}

function buildGhostTrain(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const w = 2.64, d = 1.42 * Z_DEPTH_SCALE, h = 1.18;
    const wall = createWallMaterial(THREE, "timber", "#3D3238", { seed, repeatX: 3, repeatY: 1 });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
    shell.position.set(0, baseY + h * 0.5, 0);
    body.add(shell);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), mat(THREE, "#2B262C", 0.9));
    roof.position.set(0, baseY + h + 0.06, 0);
    body.add(roof);
    addDoor(THREE, body, parts, { x: -0.62, y: baseY + 0.24, z: d * 0.5 + 0.01, width: 0.42, height: 0.44, kit, doubleDoor: true, withLamp: true });
    addDoor(THREE, body, parts, { x: 0.62, y: baseY + 0.24, z: d * 0.5 + 0.01, width: 0.42, height: 0.44, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.86, z: d * 0.5 + 0.05, width: 1.72, height: 0.16, text: "HOUSE OF SHADOWS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildSlideTower(THREE, body, parts) {
    const baseY = 0.10;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.56, 10), mat(THREE, "#B84C3A", 0.72));
    tower.position.set(0, baseY + 0.78, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 10), mat(THREE, "#E6D6A8", 0.78));
    cap.position.set(0, baseY + 1.72, 0);
    const slide = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 6, 14), mat(THREE, "#8B6946", 0.85));
    slide.position.set(0, baseY + 0.72, 0);
    slide.rotation.x = Math.PI / 2 - 0.38;
    body.add(tower, cap, slide);
    addFestoonBulb(THREE, body, parts, 0, baseY + 1.92, 0);
    return { w: 0.78, d: 0.78, h: 1.88, cx: 0, cz: 0 };
}

function buildRoundabout(THREE, body, parts) {
    const baseY = 0.10;
    const spin = new THREE.Group();
    spin.position.set(0, baseY + 0.08, 0);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.40, 0.08, 12), mat(THREE, "#4A7898", 0.65));
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 6, 12), mat(THREE, "#E6D6A8", 0.5, 0.4));
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.22;
    spin.add(disc, rail);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 5), mat(THREE, "#D4AE42", 0.4, 0.6));
        post.position.set(Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.32);
        spin.add(post);
    }
    body.add(spin);
    parts.spinGroup = spin;
    return { w: 0.80, d: 0.80, h: 0.36, cx: 0, cz: 0 };
}

function buildBoatFlume(THREE, body, parts) {
    const baseY = 0.10;
    const trough = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.28, 0.92 * Z_DEPTH_SCALE), mat(THREE, "#6E5238", 0.9));
    trough.position.set(0, baseY + 0.16, 0);
    const water = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.22, 0.72 * Z_DEPTH_SCALE), mat(THREE, "#3E7A94", 0.18, 0.35));
    water.position.set(0, baseY + 0.22, 0);
    const hill = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.68, 0.68 * Z_DEPTH_SCALE), mat(THREE, "#7C5C3E", 0.92));
    hill.position.set(-0.92, baseY + 0.44, 0);
    body.add(trough, water, hill);
    const log = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.30), mat(THREE, "#9E463A", 0.68));
    log.position.set(0.5, baseY + 0.38, 0);
    body.add(log);
    parts.moveCars.push({ mesh: log, axis: "x", base: 0.45, amp: 0.65, y0: baseY + 0.38 });
    return { w: 3.48, d: 0.96 * Z_DEPTH_SCALE, h: 0.88, cx: 0, cz: 0 };
}

function buildStall(THREE, body, parts, kit, seed, { wTiles = 1, wallHex = "#8C5442", awningHex = "#B83E34", sign = "", h = 0.76, tall = false }) {
    const baseY = 0.10;
    const w = wTiles === 1 ? 0.78 : wTiles === 2 ? 1.56 : 2.52;
    const d = (tall ? 1.18 : 0.66) * Z_DEPTH_SCALE;
    const wallMat = createWallMaterial(THREE, "plaster", wallHex, { seed, repeatX: wTiles, repeatY: 1 });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, 0);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, 0);
    const fz = d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: Math.min(0.44, w * 0.34), height: 0.34, kit, withLamp: true });
    if (awningHex) {
        const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.06, 0.28), mat(THREE, awningHex, 0.86));
        awning.position.set(0, baseY + h * 0.68, fz + 0.12);
        awning.rotation.x = 0.36;
        body.add(awning);
    }
    if (sign) addSign(THREE, body, { x: 0, y: baseY + h - 0.12, z: fz + 0.06, width: Math.min(1.52, w * 0.86), height: 0.13, text: sign, kit });
    addFestoonBulb(THREE, body, parts, -w * 0.36, baseY + h + 0.04, fz + 0.06);
    addFestoonBulb(THREE, body, parts, w * 0.36, baseY + h + 0.04, fz + 0.06);
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: wTiles >= 2 ? 2 : 1 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildFairGate(THREE, body, parts, kit) {
    const baseY = 0.10;
    const pMat = mat(THREE, "#8C5442", 0.86);
    for (const px of [-0.66, 0.66]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.08, 0.24), pMat);
        p.position.set(px, baseY + 0.54, 0);
        body.add(p);
    }
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.22), mat(THREE, "#B83E34", 0.72));
    arch.position.set(0, baseY + 1.08, 0);
    body.add(arch);
    addSign(THREE, body, { x: 0, y: baseY + 1.08, z: 0.14, width: 1.32, height: 0.16, text: "LUNA GARDENS", kit });
    for (const bx of [-0.64, -0.32, 0, 0.32, 0.64]) addFestoonBulb(THREE, body, parts, bx, baseY + 1.24, 0.08);
    return { w: 1.56, d: 0.36, h: 1.22, cx: 0, cz: 0 };
}

function buildGeneratorLorry(THREE, body, parts) {
    const baseY = 0.10;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.58 * Z_DEPTH_SCALE), mat(THREE, "#3E6B5C", 0.58, 0.3));
    cab.position.set(-0.46, baseY + 0.36, 0);
    const gen = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.56 * Z_DEPTH_SCALE), mat(THREE, "#B83E34", 0.62, 0.28));
    gen.position.set(0.32, baseY + 0.34, 0);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.36, 6), mat(THREE, "#3D4248", 0.5, 0.65));
    stack.position.set(0.62, baseY + 0.72, -0.1);
    body.add(cab, gen, stack);
    addLamp(THREE, body, parts, { x: -0.78, y: baseY + 0.32, z: 0.18, color: "#FFE89C", scale: 0.7 });
    return { w: 1.62, d: 0.62 * Z_DEPTH_SCALE, h: 0.82, cx: 0, cz: 0 };
}

function buildFairFenceLamps(THREE, body, parts) {
    const baseY = 0.10;
    const fence = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.26, 0.06), mat(THREE, "#E6E0D4", 0.88));
    fence.position.set(0, baseY + 0.14, 0);
    body.add(fence);
    for (const px of [-0.74, 0, 0.74]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.92, 6), mat(THREE, "#4A4E54", 0.65));
        post.position.set(px, baseY + 0.46, 0);
        body.add(post);
    }
    for (const bx of [-0.52, -0.24, 0.24, 0.52]) addFestoonBulb(THREE, body, parts, bx, baseY + 0.88, 0);
    return { w: 1.66, d: 0.28, h: 0.96, cx: 0, cz: 0 };
}

function buildFairCaravan(THREE, body, parts, kit) {
    const baseY = 0.10;
    const w = 1.56, d = 0.64 * Z_DEPTH_SCALE, h = 0.66;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(THREE, "#D8C89C", 0.78));
    box.position.set(0, baseY + 0.44, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.10, d + 0.06), mat(THREE, "#7C3B34", 0.82));
    roof.position.set(0, baseY + 0.82, 0);
    body.add(box, roof);
    for (const wx of [-0.46, 0.46]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.10, 10), mat(THREE, "#222428", 0.9));
        wh.rotation.x = Math.PI / 2;
        wh.position.set(wx, baseY + 0.14, d * 0.5 + 0.02);
        body.add(wh);
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.34, z: d * 0.5 + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    return { w, d, h: 0.88, cx: 0, cz: 0 };
}

const KIND_SPECS = {
    "big-wheel": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 3601, build: buildBigWheel },
    "carousel": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 3602, build: buildCarousel },
    "coaster-piece": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 3603, build: buildCoasterPiece },
    "dodgems": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 3604, build: buildDodgems },
    "swing-boats": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3605, build: buildSwingBoats },
    "chair-swing": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 3606, build: buildChairSwing },
    "ghost-train": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 3607, build: buildGhostTrain },
    "slide-tower": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3608, build: buildSlideTower },
    "roundabout": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 3609, build: buildRoundabout },
    "boat-flume": { wTiles: 4, hTiles: 2, kitId: "plain-concrete", seed: 3610, build: buildBoatFlume },
    "fair-gate": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3611, build: buildFairGate },
    "ticket-office": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3612, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#D8CEBA", awningHex: "#3E6B8C", sign: "TICKETS" }) },
    "shooting-gallery": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3613, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 2, wallHex: "#8C5442", awningHex: "#B83E34", sign: "SHOOTING" }) },
    "hoopla-stall": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3614, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#C8A46C", awningHex: "#5D865A", sign: "HOOPLA" }) },
    "tin-throwing": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3615, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#A88C6C", awningHex: "#B84C3A", sign: "TINS" }) },
    "hall-of-mirrors": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3616, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 2, wallHex: "#E6DAC0", awningHex: "#C8A43C", sign: "MIRRORS", h: 1.04, tall: true }) },
    "toffee-stall": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3617, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#E8DDD0", awningHex: "#B83E34", sign: "TOFFEE" }) },
    "sausage-stall": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3618, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#D8CEBA", awningHex: "#9E463A", sign: "GRILL" }) },
    "beer-tent": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 3619, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 3, wallHex: "#E4D8C4", awningHex: "#3E6B5C", sign: "REFRESHMENTS", h: 0.94, tall: true }) },
    "dance-floor": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 3620, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 2, wallHex: "#9C7A54", awningHex: "#4A6E8C", sign: "DANCING", h: 0.34, tall: true }) },
    "fortune-teller": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 3621, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#6A4B64", awningHex: "#C8A43C", sign: "FORTUNE" }) },
    "photo-booth": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3622, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 1, wallHex: "#8C6848", awningHex: "#3A4E64", sign: "PHOTOS" }) },
    "fair-toilets": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3623, build: (T, b, p, k, s) => buildStall(T, b, p, k, s, { wTiles: 2, wallHex: "#C8C2B4", awningHex: null, sign: "TOILETS" }) },
    "generator-lorry": { wTiles: 2, hTiles: 1, kitId: "plain-concrete", seed: 3624, build: buildGeneratorLorry },
    "fair-fence-lamps": { wTiles: 2, hTiles: 1, kitId: "plain-concrete", seed: 3625, build: buildFairFenceLamps },
    "fair-caravan": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3626, build: buildFairCaravan }
};

export function buildAmusementBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV36 amusement kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);
    const { scorch, cracks } = createDamageOverlays(THREE, Math.min(w, 1.4), Math.min(d, 1.4), Math.min(h, 1.2));
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 41 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const moving = state === "lit";
        if (parts.spinGroup) {
            if (kind === "big-wheel") parts.spinGroup.rotation.z = moving ? phase * 0.25 : 0;
            else parts.spinGroup.rotation.y = moving ? phase : 0;
        }
        if (parts.swingA) parts.swingA.rotation.x = moving ? Math.sin(phase) * 0.42 : 0;
        if (parts.swingB) parts.swingB.rotation.x = moving ? -Math.sin(phase) * 0.42 : 0;
        for (const mc of parts.moveCars) {
            const p = moving ? Math.sin(phase + (mc.offset || 0)) * mc.amp : 0;
            if (mc.axis === "x") {
                mc.mesh.position.x = mc.base + p;
                mc.mesh.position.y = mc.y0 + (mc.slope ? p * mc.slope : 0);
            } else {
                mc.mesh.position.z = mc.base + p;
            }
        }
        if (parts.tiltGroup) {
            parts.tiltGroup.rotation.z = state === "damaged" ? 0.07 : 0;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
