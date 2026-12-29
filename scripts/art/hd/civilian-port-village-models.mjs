/**
 * CV17 — 1947-1956 realistic HD PBR models for the 8 coastal buildings
 * (fishing village, industrial port, ferry port, coastguard, small shipyard)
 * and the neutral `n-1950-ferry` car ferry. Zero real brands, zero team
 * colour, all four sides modeled cleanly (back doors, side windows, drainpipes).
 */

function stdMat(THREE, color, { roughness = 0.72, metalness = 0.16, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity });
}

function addBox(THREE, parent, w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}

function addCyl(THREE, parent, rt, rb, h, x, y, z, mat, seg = 10) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}

function addDrainpipe(THREE, parent, x, z, h, mat) {
    addCyl(THREE, parent, 0.04, 0.04, h, x, h / 2, z, mat, 6);
}

function makeClockTex(THREE) {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#F4F0E6";
    ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#2A2E34"; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = "#1E2226"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(32, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(46, 36); ctx.stroke();
    return new THREE.CanvasTexture(c);
}

function addLitWindows(THREE, parent, positions, winList, offMat, litMat) {
    for (const [w, h, d, x, y, z] of positions) {
        const m = addBox(THREE, parent, w, h, d, x, y, z, litMat);
        winList.push({ mesh: m, offMat, litMat });
    }
}

function buildStateEffects(THREE, parent, { w, d, fireOnFuel = false, fuelPos = [0, 1.5, 0] }) {
    const flames = new THREE.Group();
    const smoke = new THREE.Group();
    const fCount = fireOnFuel ? 3 : 2;
    for (let i = 0; i < fCount; i++) {
        const fx = fireOnFuel ? fuelPos[0] + (i - 1) * 0.7 : (i === 0 ? -w * 0.16 : w * 0.16);
        const fz = fireOnFuel ? fuelPos[2] + (i - 1) * 0.35 : 0;
        const fy = fireOnFuel ? fuelPos[1] : 1.0;
        const fMat = stdMat(THREE, i % 2 === 0 ? "#FF7C20" : "#FFD048", { emissive: i % 2 === 0 ? 0xff5a00 : 0xffaa00, emissiveIntensity: 2.0, transparent: true, opacity: 0.92, roughness: 0.4, metalness: 0 });
        const flame = addCyl(THREE, flames, 0.08, 0.34, 0.9 + (i % 2) * 0.35, fx, fy + 0.4, fz, fMat, 8);
        flame.rotation.z = (i - 1) * 0.12;
        const sMat = stdMat(THREE, "#2A2B2E", { transparent: true, opacity: 0.68, roughness: 0.95, metalness: 0 });
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42 + i * 0.14, 8, 6), sMat);
        puff.position.set(fx + 0.1 * i, fy + 1.15 + i * 0.42, fz);
        smoke.add(puff);
    }
    flames.visible = false;
    smoke.visible = false;
    parent.add(flames);
    parent.add(smoke);

    // Rubble mound for `ruined`
    const rubble = new THREE.Group();
    const rubMat = stdMat(THREE, "#4D463E", { roughness: 0.95, metalness: 0.05 });
    const charMat = stdMat(THREE, "#2B2622", { roughness: 0.98, metalness: 0.02 });
    const rw = Math.min(w * 0.72, 4.2);
    const rd = Math.min(d * 0.72, 2.8);
    addBox(THREE, rubble, rw, 0.22, rd, 0, 0.11, 0, charMat);
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addBox(THREE, rubble, 0.4 + (i % 2) * 0.25, 0.26 + (i % 3) * 0.12, 0.35, Math.cos(ang) * rw * 0.28, 0.22, Math.sin(ang) * rd * 0.28, i % 2 === 0 ? rubMat : charMat).rotation.y = ang;
    }
    rubble.visible = false;
    parent.add(rubble);

    return { flames, smoke, rubble };
}

export function buildPortVillageBuilding(THREE, spec) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const winList = [];

    const timber = stdMat(THREE, "#7B5B3E", { roughness: 0.88, metalness: 0.04 });
    const darkTimber = stdMat(THREE, "#4E3A28", { roughness: 0.90, metalness: 0.04 });
    const clapboard = stdMat(THREE, "#9A8F7C", { roughness: 0.86, metalness: 0.05 });
    const rustIron = stdMat(THREE, "#6E5042", { roughness: 0.78, metalness: 0.38 });
    const slateRoof = stdMat(THREE, "#444C56", { roughness: 0.82, metalness: 0.12 });
    const brick = stdMat(THREE, "#8B4E3C", { roughness: 0.88, metalness: 0.04 });
    const concrete = stdMat(THREE, "#989A96", { roughness: 0.84, metalness: 0.08 });
    const whitewash = stdMat(THREE, "#DED9CE", { roughness: 0.82, metalness: 0.04 });
    const steel = stdMat(THREE, "#5A626B", { roughness: 0.56, metalness: 0.52 });
    const darkSteel = stdMat(THREE, "#2C3238", { roughness: 0.52, metalness: 0.62 });
    const silverTank = stdMat(THREE, "#B8BFC6", { roughness: 0.42, metalness: 0.64 });
    const craneGrey = stdMat(THREE, "#747D84", { roughness: 0.54, metalness: 0.48 });
    const netMat = stdMat(THREE, "#6D6A54", { roughness: 0.96, metalness: 0.0 });
    const winOff = stdMat(THREE, "#26323C", { roughness: 0.25, metalness: 0.6 });
    const winLit = stdMat(THREE, "#FFCA66", { emissive: 0xffaa22, emissiveIntensity: 1.5, roughness: 0.35, metalness: 0.1 });
    const doorMat = stdMat(THREE, "#4A3628", { roughness: 0.85, metalness: 0.08 });
    const redBoot = stdMat(THREE, "#7A3028", { roughness: 0.72, metalness: 0.18 });
    const waterBase = stdMat(THREE, "#2C566E", { roughness: 0.35, metalness: 0.28, transparent: true, opacity: 0.78 });

    let fireOnFuel = false;
    let fuelPos = [0, 1.5, 0];

    if (spec.kind.startsWith("stilt")) {
        // Wooden pilings over coastal water + clapboard house (3 distinct variants)
        addBox(THREE, body, 1.65, 0.06, 1.65, 0, 0.03, 0, waterBase);
        for (const [px, pz] of [[-0.52, -0.52], [0.52, -0.52], [-0.52, 0.52], [0.52, 0.52]]) {
            addCyl(THREE, body, 0.06, 0.07, 0.58, px, 0.29, pz, darkTimber, 6);
        }
        addBox(THREE, body, 1.38, 0.09, 1.38, 0, 0.56, 0, timber);
        const hCol = spec.kind === "stilt-a" ? clapboard : spec.kind === "stilt-b" ? whitewash : stdMat(THREE, "#7C8A82", { roughness: 0.86, metalness: 0.05 });
        const rCol = spec.kind === "stilt-b" ? rustIron : slateRoof;
        addBox(THREE, body, 0.96, 0.78, 0.92, 0, 0.99, -0.05, hCol);
        // Sloped gable roof
        const r1 = addBox(THREE, body, 1.12, 0.08, 0.62, 0, 1.48, -0.25, rCol); r1.rotation.x = 0.48;
        const r2 = addBox(THREE, body, 1.12, 0.08, 0.62, 0, 1.48, 0.15, rCol); r2.rotation.x = -0.48;
        // Front & back doors + drainpipe
        addBox(THREE, body, 0.24, 0.44, 0.04, -0.18, 0.82, 0.42, doorMat);
        addBox(THREE, body, 0.22, 0.42, 0.04, 0.16, 0.82, -0.52, doorMat);
        addDrainpipe(THREE, body, 0.48, 0.40, 1.35, darkSteel);
        addLitWindows(THREE, body, [
            [0.24, 0.22, 0.04, 0.22, 1.05, 0.42],
            [0.04, 0.22, 0.24, 0.49, 1.05, -0.05],
            [0.04, 0.22, 0.24, -0.49, 1.05, -0.05]
        ], winList, winOff, winLit);
        if (spec.kind === "stilt-b") {
            addBox(THREE, body, 0.34, 0.20, 0.28, -0.42, 0.70, 0.48, darkTimber); // lobster traps
        } else if (spec.kind === "stilt-c") {
            addBox(THREE, body, 0.52, 0.36, 0.06, 0.32, 0.78, 0.56, netMat); // fish drying rack
        } else {
            addBox(THREE, body, 0.42, 0.28, 0.05, 0.42, 0.74, 0.52, netMat); // hung fishing net
        }
    } else if (spec.kind === "smokehouse") {
        // 2x2 brick/timber smokehouse, walkways, fish drying racks, slipway
        addBox(THREE, body, 3.0, 0.12, 2.8, 0, 0.06, 0, timber);
        addBox(THREE, body, 1.55, 1.25, 1.45, -0.45, 0.74, -0.25, brick);
        const r = addBox(THREE, body, 1.72, 0.10, 1.62, -0.45, 1.46, -0.25, slateRoof); r.rotation.z = 0.12;
        addCyl(THREE, body, 0.16, 0.22, 1.25, -0.85, 1.98, -0.58, brick, 8);
        addDrainpipe(THREE, body, 0.32, 0.46, 1.38, darkSteel);
        // Back door + side windows
        addBox(THREE, body, 0.34, 0.58, 0.05, -0.45, 0.42, -0.99, doorMat);
        addLitWindows(THREE, body, [
            [0.36, 0.28, 0.05, -0.45, 0.88, 0.49],
            [0.05, 0.26, 0.36, 0.34, 0.88, -0.25]
        ], winList, winOff, winLit);
        // Drying racks & small wooden slipway
        for (const rz of [-0.55, 0.15]) {
            addBox(THREE, body, 0.92, 0.56, 0.07, 0.88, 0.42, rz, netMat);
            addBox(THREE, body, 0.08, 0.68, 0.08, 0.46, 0.42, rz, darkTimber);
            addBox(THREE, body, 0.08, 0.68, 0.08, 1.30, 0.42, rz, darkTimber);
        }
        const slip = addBox(THREE, body, 0.95, 0.08, 1.15, 0.82, 0.10, 1.05, darkTimber); slip.rotation.x = 0.12;
    } else if (spec.kind === "industrial-port") {
        // 8x4 long concrete quay, 2 rail cranes, grain elevator, fuel tanks (burning in damaged/critical!), freight sheds, moored cargo ship
        fireOnFuel = true;
        fuelPos = [-1.45, 1.85, -0.75];
        addBox(THREE, body, 11.4, 0.46, 3.6, 0, 0.23, -1.0, concrete);
        addBox(THREE, body, 11.4, 0.08, 2.5, 0, 0.04, 1.95, waterBase);
        // Rail tracks along quay edge
        for (const rz of [0.22, 0.56]) addBox(THREE, body, 10.6, 0.05, 0.08, 0, 0.49, rz, darkSteel);
        // Two rail-mounted turning harbour cranes
        for (const cx of [-2.4, 2.1]) {
            addBox(THREE, body, 0.72, 0.62, 0.62, cx, 0.80, 0.39, craneGrey);
            addBox(THREE, body, 0.48, 0.52, 0.52, cx, 1.36, 0.39, steel);
            const jib = addBox(THREE, body, 0.14, 0.14, 2.1, cx, 2.15, 1.12, craneGrey); jib.rotation.x = -0.62;
            addCyl(THREE, body, 0.02, 0.02, 1.35, cx, 1.85, 1.88, darkSteel, 6);
        }
        // Concrete cylindrical grain elevator (4 silos + headhouse)
        for (let i = 0; i < 4; i++) {
            addCyl(THREE, body, 0.46, 0.46, 2.65, 2.85 + i * 0.72, 1.78, -1.55, concrete, 12);
        }
        addBox(THREE, body, 2.7, 0.52, 0.78, 3.92, 3.30, -1.55, concrete);
        // Silver fuel storage tanks (burn on critical/damaged!)
        addCyl(THREE, body, 0.78, 0.78, 1.42, -1.65, 1.16, -1.45, silverTank, 14);
        addCyl(THREE, body, 0.64, 0.64, 1.28, -3.35, 1.08, -1.45, silverTank, 14);
        // Freight sheds + back doors + side windows
        addBox(THREE, body, 3.4, 1.12, 1.38, 0.25, 1.02, -1.65, rustIron);
        addBox(THREE, body, 3.55, 0.12, 1.52, 0.25, 1.62, -1.65, slateRoof);
        addBox(THREE, body, 0.55, 0.65, 0.06, -0.65, 0.78, -2.35, doorMat);
        addBox(THREE, body, 0.55, 0.65, 0.06, 0.95, 0.78, -2.35, doorMat);
        addLitWindows(THREE, body, [
            [0.48, 0.24, 0.06, 0.25, 1.25, -0.95],
            [0.48, 0.24, 0.06, -0.95, 1.25, -0.95],
            [0.48, 0.24, 0.06, 0.25, 1.25, -2.35]
        ], winList, winOff, winLit);
        // Moored tramp cargo ship alongside quay
        addBox(THREE, body, 6.2, 0.26, 1.38, -0.45, 0.13, 1.95, redBoot);
        addBox(THREE, body, 6.2, 0.56, 1.42, -0.45, 0.48, 1.95, stdMat(THREE, "#444A52", { roughness: 0.62, metalness: 0.4 }));
        addBox(THREE, body, 1.35, 0.72, 1.12, -1.85, 1.08, 1.95, whitewash);
        addCyl(THREE, body, 0.22, 0.26, 0.85, -2.15, 1.72, 1.95, rustIron, 10);
    } else if (spec.kind === "ferry-port") {
        // 5x4 ferry ramp, waiting hall with clock, marked car lanes, ticket office, fenders
        addBox(THREE, body, 7.2, 0.42, 3.6, 0, 0.21, -0.9, concrete);
        addBox(THREE, body, 7.2, 0.08, 2.2, 0, 0.04, 1.85, waterBase);
        // Car lanes painted stripes
        const laneMat = stdMat(THREE, "#E6E0CE", { roughness: 0.82, metalness: 0.0 });
        for (const lx of [-2.4, -1.5, -0.6]) addBox(THREE, body, 0.08, 0.03, 2.6, lx, 0.44, -0.75, laneMat);
        // Waiting hall with prominent clock
        addBox(THREE, body, 2.9, 1.25, 1.75, 1.45, 1.02, -1.15, brick);
        addBox(THREE, body, 3.1, 0.14, 1.95, 1.45, 1.70, -1.15, slateRoof);
        // Clock tower gable + dial
        addBox(THREE, body, 0.88, 0.95, 0.72, 1.45, 2.15, -0.65, whitewash);
        const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), new THREE.MeshBasicMaterial({ map: makeClockTex(THREE) }));
        clockFace.position.set(1.45, 2.18, -0.27);
        body.add(clockFace);
        // Ticket booth
        addBox(THREE, body, 0.92, 0.88, 0.82, -2.55, 0.86, -1.75, whitewash);
        addBox(THREE, body, 1.08, 0.10, 0.98, -2.55, 1.34, -1.75, slateRoof);
        // Steel vehicle loading ramp + gantry + timber fenders
        const ramp = addBox(THREE, body, 1.75, 0.12, 1.95, -1.45, 0.34, 1.32, steel); ramp.rotation.x = 0.12;
        for (const sx of [-2.35, -0.55]) {
            addBox(THREE, body, 0.22, 1.95, 0.22, sx, 1.15, 0.95, darkSteel);
            addCyl(THREE, body, 0.16, 0.16, 1.15, sx, 0.56, 2.05, darkTimber, 8);
        }
        addBox(THREE, body, 2.05, 0.22, 0.26, -1.45, 2.06, 0.95, darkSteel);
        addBox(THREE, body, 0.42, 0.62, 0.06, 1.45, 0.74, -2.05, doorMat);
        addDrainpipe(THREE, body, 2.88, -0.32, 1.65, darkSteel);
        addLitWindows(THREE, body, [
            [0.56, 0.36, 0.06, 0.85, 1.08, -0.26],
            [0.56, 0.36, 0.06, 2.05, 1.08, -0.26],
            [0.56, 0.36, 0.06, 1.45, 1.08, -2.05]
        ], winList, winOff, winLit);
    } else if (spec.kind === "coastguard") {
        // 2x2 whitewashed lookout station + glazed cupola + signal mast + lifeboat ramp
        addBox(THREE, body, 2.85, 0.26, 2.55, 0, 0.13, -0.1, concrete);
        addBox(THREE, body, 1.65, 1.12, 1.42, -0.25, 0.82, -0.35, whitewash);
        addBox(THREE, body, 0.95, 0.82, 0.95, -0.25, 1.78, -0.35, whitewash);
        addBox(THREE, body, 1.02, 0.34, 1.02, -0.25, 2.00, -0.35, winLit);
        addBox(THREE, body, 1.18, 0.14, 1.18, -0.25, 2.24, -0.35, redBoot);
        addCyl(THREE, body, 0.04, 0.06, 1.45, -0.25, 2.98, -0.35, darkSteel, 6);
        // Lifeboat launch ramp
        const ramp = addBox(THREE, body, 0.86, 0.10, 1.18, 0.72, 0.16, 0.82, concrete); ramp.rotation.x = 0.16;
        addBox(THREE, body, 0.36, 0.56, 0.05, -0.25, 0.55, -1.08, doorMat);
        addDrainpipe(THREE, body, 0.56, 0.34, 1.38, darkSteel);
        addLitWindows(THREE, body, [
            [0.36, 0.26, 0.05, -0.25, 0.96, 0.38],
            [0.05, 0.26, 0.36, -1.09, 0.96, -0.35]
        ], winList, winOff, winLit);
    } else if (spec.kind === "small-shipyard") {
        // 3x2 riveted steel boat hall + slipway cradle + jib crane + timber stacks
        addBox(THREE, body, 4.35, 0.28, 2.65, 0, 0.14, -0.1, concrete);
        addBox(THREE, body, 2.25, 1.48, 1.72, -0.78, 1.02, -0.25, steel);
        addBox(THREE, body, 2.42, 0.14, 1.88, -0.78, 1.82, -0.25, rustIron);
        // Large boat-hall doorway + back door
        addBox(THREE, body, 1.05, 1.02, 0.06, -0.78, 0.80, 0.62, darkSteel);
        addBox(THREE, body, 0.42, 0.62, 0.06, -0.78, 0.60, -1.12, doorMat);
        addDrainpipe(THREE, body, 0.34, 0.58, 1.72, darkSteel);
        // Inclined slipway cradle
        const slip = addBox(THREE, body, 1.15, 0.12, 1.95, 1.15, 0.20, 0.32, darkTimber); slip.rotation.x = 0.14;
        // Dockside jib crane
        addCyl(THREE, body, 0.10, 0.13, 1.65, 0.52, 1.08, 0.72, craneGrey, 8);
        const jib = addBox(THREE, body, 0.10, 0.10, 1.55, 0.52, 1.92, 1.25, craneGrey); jib.rotation.x = -0.46;
        // Stacked planks & hull plates
        addBox(THREE, body, 0.72, 0.22, 0.46, 1.38, 0.38, -0.82, timber);
        addLitWindows(THREE, body, [
            [0.36, 0.24, 0.06, -1.35, 1.35, -1.12],
            [0.36, 0.24, 0.06, -0.25, 1.35, -1.12],
            [0.06, 0.26, 0.46, -1.92, 1.25, -0.25]
        ], winList, winOff, winLit);
    }

    const fx = buildStateEffects(THREE, root, { w: spec.width * 1.4, d: spec.height * 1.4, fireOnFuel, fuelPos });

    function applyState(state, frame = 0) {
        body.visible = state !== "ruined";
        body.rotation.set(0, 0, 0);
        fx.rubble.visible = state === "ruined";
        fx.flames.visible = state === "damaged" || state === "critical";
        fx.smoke.visible = state === "damaged" || state === "critical";
        if (fx.flames.visible) fx.flames.scale.setScalar(state === "critical" ? 1.18 : 0.72);
        const lit = state === "lit";
        for (const w of winList) w.mesh.material = lit ? w.litMat : w.offMat;
        if (state === "damaged") body.rotation.z = 0.03;
        if (state === "critical") body.rotation.z = 0.06;
        if (lit && winList.length > 0 && frame % 2 === 1) {
            winList[0].mesh.material = winLit;
        }
    }

    return { root, applyState };
}

/** Build neutral 1950s coastal car ferry (`n-1950-ferry`): white deck, single tall funnel, hinged bow ramp door. */
export function buildCarFerry(THREE) {
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const navyHull = stdMat(THREE, "#344A60", { roughness: 0.56, metalness: 0.36 });
    const bootRed = stdMat(THREE, "#8A2E26", { roughness: 0.72, metalness: 0.16 });
    const whiteDeck = stdMat(THREE, "#EAE7DF", { roughness: 0.54, metalness: 0.14 });
    const darkSteel = stdMat(THREE, "#2B3138", { roughness: 0.52, metalness: 0.62 });
    const funnelAmber = stdMat(THREE, "#C89B3C", { roughness: 0.48, metalness: 0.24 });
    const glassMat = stdMat(THREE, "#1C303E", { roughness: 0.22, metalness: 0.68 });
    const wakeMat = stdMat(THREE, "#D8EEF7", { transparent: true, opacity: 0.56, roughness: 0.9, metalness: 0 });
    const smokeMat = stdMat(THREE, "#2A2B2E", { transparent: true, opacity: 0.72, roughness: 0.95, metalness: 0 });

    const L = 7.4, B = 2.6;
    addBox(THREE, hullGroup, B * 0.95, 0.24, L * 0.94, 0, 0.08, 0, bootRed);
    addBox(THREE, hullGroup, B, 0.68, L * 0.96, 0, 0.54, 0, navyHull);
    // White passenger deckhouse & glazed saloon windows
    addBox(THREE, hullGroup, B * 0.92, 0.78, L * 0.74, 0, 1.24, 0.22, whiteDeck);
    addBox(THREE, hullGroup, B * 0.94, 0.20, L * 0.62, 0, 1.32, 0.22, glassMat);
    // Bridge wheelhouse
    addBox(THREE, hullGroup, B * 0.68, 0.52, 1.45, 0, 1.88, -0.65, whiteDeck);
    addBox(THREE, hullGroup, B * 0.70, 0.18, 0.85, 0, 1.96, -0.95, glassMat);
    // Single tall raked funnel (neutral ochre/black cap, no team colour)
    const funnel = addCyl(THREE, hullGroup, 0.28, 0.34, 1.22, 0, 2.24, 0.85, funnelAmber, 12);
    funnel.scale.set(0.75, 1, 1.22); funnel.rotation.x = 0.14;
    const fCap = addCyl(THREE, hullGroup, 0.27, 0.29, 0.26, 0, 2.86, 0.93, darkSteel, 12);
    fCap.scale.set(0.76, 1, 1.24); fCap.rotation.x = 0.14;

    // Hinged bow vehicle loading door (-Z)
    const bowDoorPivot = new THREE.Group();
    bowDoorPivot.position.set(0, 0.42, -L * 0.49);
    const bowDoor = addBox(THREE, bowDoorPivot, B * 0.62, 0.95, 0.14, 0, 0.48, -0.05, darkSteel);
    bowDoorPivot.add(bowDoor);
    hullGroup.add(bowDoorPivot);

    // Soft wake
    const wake = new THREE.Group();
    const wL = addBox(THREE, wake, 0.22, 0.05, 1.8, -0.78, 0.05, -L * 0.44, wakeMat); wL.rotation.y = 0.40;
    const wR = addBox(THREE, wake, 0.22, 0.05, 1.8, 0.78, 0.05, -L * 0.44, wakeMat); wR.rotation.y = -0.40;
    const wash = addCyl(THREE, wake, 0.52, 0.88, 1.9, 0, 0.04, L * 0.58, wakeMat, 10);
    wash.rotation.x = Math.PI / 2; wash.scale.set(1, 1, 0.08);
    wake.visible = false;
    root.add(wake);

    const deathSmoke = new THREE.Group();
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.38 + i * 0.15, 8, 6), smokeMat);
        p.position.set(i * 0.1, 2.9 + i * 0.45, 0.8 + i * 0.2);
        deathSmoke.add(p);
    }
    deathSmoke.visible = false;
    hullGroup.add(deathSmoke);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        bowDoorPivot.rotation.x = 0;
        wake.visible = false;
        deathSmoke.visible = false;
        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.025;
        } else if (animation === "move") {
            wake.visible = true;
            wake.scale.set(1 + phase * 0.08, 1, 0.94 + phase * 0.14);
        } else if (animation === "ramp") {
            // Bow door lowers flat onto the ferry ramp on frame 1
            bowDoorPivot.rotation.x = frame === 0 ? -0.45 : -1.52;
        } else if (animation === "death") {
            deathSmoke.visible = true;
            hullGroup.rotation.z = 0.16 + phase * 0.36;
            hullGroup.rotation.x = 0.08 + phase * 0.24;
            hullGroup.position.y = -0.2 - phase * 0.8;
        }
    }

    return { root, applyPose };
}
