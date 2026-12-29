/**
 * 1947-1956 Amphibious Offshore Craft HD PBR 3D models (GA-U26, GB-U27, GB-U28, GC-U25, GC-U26).
 *
 * Strictly wheeled/pontoon amphibians (NO hover skirts — nobody had those before 1959):
 *   - `a-tanker-barge`      ("UNCC Amphibious Tanker", BARC-style lighter)
 *   - `b-offshore-oil-rig`  ("NALF Landing Craft Rig", old landing craft on truck axles + 4 pipe legs)
 *   - `b-tanker-barge`      ("NALF Drum Raft", timber raft on wheels with roped oil drums + gas bottles)
 *   - `c-offshore-oil-rig`  ("GEC Pontoon Drilling Barge", twin steel pontoons + 3 lattice jack-up legs)
 *   - `c-tanker-barge`      ("GEC Pontoon Chemical Tanker", twin steel pontoons + inline pressurized spheres)
 */

function stdMat(THREE, color, { roughness = 0.62, metalness = 0.36, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({
        color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity
    });
}

function addTeam(mesh) {
    mesh.userData = mesh.userData || {};
    mesh.userData.team = true;
    return mesh;
}

/** Riveted steel / rusty hull texture. */
function makeLighterHullTex(THREE, baseHex, { rusty = false, clean = false } = {}) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = clean ? "rgba(56, 68, 76, 0.22)" : "rgba(20, 24, 18, 0.32)";
    ctx.lineWidth = clean ? 1.1 : 1.6;
    for (let y = 20; y < 128; y += 24) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        if (!clean) {
            ctx.fillStyle = "rgba(22, 26, 20, 0.34)";
            for (let y = 10; y < 128; y += 14) ctx.fillRect(x + 2, y, 2.5, 2.5);
        }
        if (rusty) {
            ctx.fillStyle = "rgba(126, 46, 20, 0.38)";
            ctx.fillRect(x + 4, 20 + (x % 3) * 14, 8, 52);
        }
    }
    const g = ctx.createLinearGradient(0, 82, 0, 128);
    g.addColorStop(0, "rgba(70, 52, 32, 0)");
    g.addColorStop(1, rusty ? "rgba(86, 34, 16, 0.45)" : "rgba(64, 44, 24, 0.30)");
    ctx.fillStyle = g; ctx.fillRect(0, 82, 256, 46);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
}

/** Giant treaded rubber amphibious wheel. */
function buildBigWheel(THREE, { tyreMat, hubMat, boltMat, radius = 0.76, width = 0.48 }) {
    const g = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tyreMat);
    tyre.rotation.z = Math.PI / 2;
    g.add(tyre);
    for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.07, 0.13), tyreMat);
        lug.position.set(0, Math.sin(a) * (radius + 0.01), Math.cos(a) * (radius + 0.01));
        lug.rotation.x = -a;
        g.add(lug);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width + 0.04, 10), hubMat);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.08, 8), boltMat);
    cap.rotation.z = Math.PI / 2;
    g.add(cap);
    return g;
}

function buildWake(THREE, L, W) {
    const wake = new THREE.Group();
    const foamMat = stdMat(THREE, "#EAF6FF", { roughness: 0.35, metalness: 0, transparent: true, opacity: 0.72 });
    const softMat = stdMat(THREE, "#DCEEFF", { roughness: 0.42, metalness: 0, transparent: true, opacity: 0.48 });
    for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.20), foamMat);
        bow.position.set(side * (W * 0.38), 0.10, -L * 0.35);
        bow.rotation.y = side * -0.24;
        wake.add(bow);
        const stern = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 1.05), softMat);
        stern.position.set(side * (W * 0.24), 0.08, L * 0.54);
        stern.rotation.y = side * 0.10;
        wake.add(stern);
    }
    wake.visible = false;
    return wake;
}

function buildDeathFx(THREE, radius = 1.70, smokeY = 1.65) {
    const deathFx = new THREE.Group();
    const splash = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.12, 6, 18),
        stdMat(THREE, "#E6F4FF", { roughness: 0.35, metalness: 0, transparent: true, opacity: 0.68 })
    );
    splash.rotation.x = Math.PI / 2;
    splash.position.y = 0.12;
    deathFx.add(splash);
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(
            new THREE.SphereGeometry(0.42 + i * 0.18, 8, 6),
            stdMat(THREE, "#2B2928", { roughness: 0.96, metalness: 0, transparent: true, opacity: 0.74 - i * 0.16 })
        );
        p.position.set(i * 0.20 - 0.16, smokeY + i * 0.44, 0.12 * i);
        deathFx.add(p);
    }
    deathFx.visible = false;
    return deathFx;
}

export function buildOffshoreCraft(THREE, spec) {
    switch (spec.variant) {
    case "uncc-amphibious-tanker": return buildUnccAmphibiousTanker(THREE, spec);
    case "nalf-landing-craft-rig": return buildNalfLandingCraftRig(THREE, spec);
    case "nalf-drum-raft": return buildNalfDrumRaft(THREE, spec);
    case "gec-pontoon-drilling-barge": return buildGecPontoonDrillingBarge(THREE, spec);
    case "gec-pontoon-chemical-tanker": return buildGecPontoonChemicalTanker(THREE, spec);
    default: throw new Error(`Unknown offshore craft variant: ${spec.variant}`);
    }
}

function buildUnccAmphibiousTanker(THREE, spec) {
    const root = new THREE.Group();
    const craft = new THREE.Group();
    const L = spec.hullLength || 5.8;
    const W = spec.hullBeam || 3.1;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeLighterHullTex(THREE, spec.hullColor || "#636B5E"), roughness: 0.66, metalness: 0.34 });
    const lowerMat = stdMat(THREE, spec.hullLowerColor || "#484F45", { roughness: 0.76, metalness: 0.24 });
    const deckMat = stdMat(THREE, spec.deckColor || "#50564D", { roughness: 0.74, metalness: 0.22 });
    const tankMat = stdMat(THREE, spec.tankColor || "#8A8F86", { roughness: 0.50, metalness: 0.46 });
    const sphereMat = stdMat(THREE, spec.sphereColor || "#D6DCE0", { roughness: 0.38, metalness: 0.32 });
    const canvasMat = stdMat(THREE, "#B8A984", { roughness: 0.90, metalness: 0.02 });
    const darkSteel = stdMat(THREE, "#2B302C", { roughness: 0.58, metalness: 0.60 });
    const tyreMat = stdMat(THREE, "#1E2020", { roughness: 0.94, metalness: 0.05 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.34, metalness: 0.78 });
    const glassMat = stdMat(THREE, "#1A2E38", { roughness: 0.18, metalness: 0.72 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.44, metalness: 0.26 });

    const oilEmptyMat = stdMat(THREE, "#3E4A4E", { roughness: 0.30, metalness: 0.20 });
    const oilFullMat = stdMat(THREE, "#D98A2B", { roughness: 0.28, metalness: 0.10, emissive: 0xc26e12, emissiveIntensity: 0.65 });
    const heEmptyMat = stdMat(THREE, "#4A545C", { roughness: 0.30, metalness: 0.20 });
    const heFullMat = stdMat(THREE, "#5ED6F0", { roughness: 0.25, metalness: 0.08, emissive: 0x30a8c8, emissiveIntensity: 0.85 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.92, L * 0.82), hullMat);
    hull.position.set(0, 0.92, 0.10); craft.add(hull);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.34, L * 0.76), lowerMat);
    belly.position.set(0, 0.36, 0.10); craft.add(belly);

    const prow = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.92, 1.05), hullMat);
    prow.position.set(0, 0.98, -L * 0.43); prow.rotation.x = 0.28; craft.add(prow);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.12, 0.85), darkSteel);
    ramp.position.set(0, 1.24, -L * 0.50); ramp.rotation.x = 1.18; craft.add(ramp);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.08, L * 0.80), deckMat);
    deck.position.set(0, 1.40, 0.12); craft.add(deck);

    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 1.95), teamMat));
        stripe.position.set(side * (W * 0.43), 1.08, -0.35); craft.add(stripe);
    }

    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.25, 1.35]) {
            const w = buildBigWheel(THREE, { tyreMat, hubMat: hullMat, boltMat: brassMat });
            w.position.set(side * (W * 0.47), 0.78, wz); craft.add(w); wheels.push(w);
        }
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 3.85), lowerMat);
        fender.position.set(side * (W * 0.46), 1.50, 0.05); craft.add(fender);
    }

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 1.15), hullMat);
    cab.position.set(0, 1.74, -1.68); craft.add(cab);
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 0.08), glassMat);
    cabWin.position.set(0, 1.88, -2.24); craft.add(cabWin);
    for (const px of [-0.66, 0.66]) {
        for (const pz of [-2.18, -1.16]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), darkSteel);
            post.position.set(px, 2.28, pz); craft.add(post);
        }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.10, 1.28), canvasMat);
    canopy.position.set(0, 2.58, -1.68); craft.add(canopy);
    const cabTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.46), teamMat));
    cabTeam.position.set(0, 2.66, -1.68); craft.add(cabTeam);

    const oilGauges = [];
    for (const tx of [-0.62, 0.62]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.95, 14), tankMat);
        tank.rotation.x = Math.PI / 2; tank.position.set(tx, 1.92, -0.05); craft.add(tank);
        for (const endZ of [-1.02, 0.92]) {
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), tankMat);
            cap.scale.set(1, 1, 0.45); cap.position.set(tx, 1.92, endZ); craft.add(cap);
        }
        for (const sz of [-0.55, 0.45]) {
            const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.12, 14), darkSteel);
            strap.rotation.x = Math.PI / 2; strap.position.set(tx, 1.92, sz); craft.add(strap);
        }
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.92), oilFullMat);
        gauge.position.set(tx, 2.40, -0.05); craft.add(gauge); oilGauges.push(gauge);
    }

    const heGauges = [];
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 1.38), darkSteel);
    cradle.position.set(0, 1.54, 1.88); craft.add(cradle);
    for (const [sx, sz] of [[-0.56, 1.56], [0.56, 1.56], [-0.56, 2.20], [0.56, 2.20]]) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), sphereMat);
        sp.position.set(sx, 2.02, sz); craft.add(sp);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.16, 8), brassMat);
        valve.position.set(sx, 2.48, sz); craft.add(valve);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 6, 14), heFullMat);
        band.rotation.x = Math.PI / 2; band.position.set(sx, 2.02, sz); craft.add(band); heGauges.push(band);
    }

    const hoseArm = new THREE.Group(); hoseArm.position.set(W * 0.42, 1.65, -0.15);
    const armPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 8), brassMat);
    armPipe.rotation.z = Math.PI / 2; armPipe.position.set(0.55, 0.08, 0); hoseArm.add(armPipe);
    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), darkSteel);
    nozzle.position.set(1.12, -0.06, 0); hoseArm.add(nozzle);
    hoseArm.visible = false; craft.add(hoseArm);

    root.add(craft);
    const wake = buildWake(THREE, L, W); root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.70, 1.65); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        craft.position.set(0, 0, 0); craft.rotation.set(0, 0, 0);
        wake.visible = false; hoseArm.visible = false; deathFx.visible = false;
        for (const w of wheels) w.rotation.x = 0;
        const isFull = !(animation === "idle" && frame === 0) && !(animation === "unload" && frame === 1);
        for (const g of oilGauges) g.material = isFull ? oilFullMat : oilEmptyMat;
        for (const h of heGauges) h.material = isFull ? heFullMat : heEmptyMat;
        if (animation === "idle") { craft.rotation.z = alt * 0.02; craft.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.94 + phase * 0.16); craft.rotation.x = -0.02; for (const w of wheels) w.rotation.x = frame * 0.75; }
        else if (animation === "load") { hoseArm.visible = true; hoseArm.rotation.z = frame === 0 ? 0.14 : -0.04; }
        else if (animation === "unload") { hoseArm.visible = true; hoseArm.rotation.z = frame === 0 ? -0.06 : 0.16; }
        else if (animation === "death") { deathFx.visible = true; craft.position.y = -0.25 - phase * 0.35; craft.rotation.z = 0.14 + phase * 0.24; craft.rotation.x = 0.06 + phase * 0.10; deathFx.scale.setScalar(0.84 + phase * 0.28); }
    }
    return { root, applyPose };
}

/** GB-U27: NALF Landing Craft Rig — old landing craft on bolted truck axles + 4 jack-up pipes & folding derrick. */
function buildNalfLandingCraftRig(THREE, spec) {
    const root = new THREE.Group();
    const craft = new THREE.Group();
    const L = spec.hullLength || 6.0;
    const W = spec.hullBeam || 3.3;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeLighterHullTex(THREE, spec.hullColor, { rusty: true }), roughness: 0.84, metalness: 0.26 });
    const lowerMat = stdMat(THREE, spec.hullLowerColor, { roughness: 0.86, metalness: 0.20 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.92, metalness: 0.04 });
    const steelMat = stdMat(THREE, spec.steelColor, { roughness: 0.74, metalness: 0.44 });
    const accentMat = stdMat(THREE, spec.accentColor, { roughness: 0.62, metalness: 0.24 });
    const tyreMat = stdMat(THREE, "#1C1D1D", { roughness: 0.94, metalness: 0.04 });
    const canvasMat = stdMat(THREE, "#C2B18C", { roughness: 0.92, metalness: 0.02 });
    const darkSteel = stdMat(THREE, "#2B2826", { roughness: 0.62, metalness: 0.56 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.48, metalness: 0.22 });
    const flareMat = stdMat(THREE, "#FF9A2E", { roughness: 0.20, metalness: 0, emissive: 0xff6600, emissiveIntensity: 2.2 });

    // Open-well wartime steel landing craft hull
    const base = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.78, L * 0.84), hullMat);
    base.position.set(0, 0.80, 0.05); craft.add(base);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.70, 0.10, L * 0.76), deckMat);
    floor.position.set(0, 1.22, 0.08); craft.add(floor);
    // Raised gunwales around hold
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, L * 0.82), hullMat);
        wall.position.set(side * (W * 0.36), 1.48, 0.05); craft.add(wall);
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.90), teamMat));
        stripe.position.set(side * (W * 0.42), 1.02, 0.10); craft.add(stripe);
    }
    // Iconic hinged flat landing-craft bow ramp (-Z)
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(W * 0.68, 0.14, 1.05), darkSteel);
    ramp.position.set(0, 1.38, -L * 0.44); ramp.rotation.x = 1.26; craft.add(ramp);

    // Bolted truck axles & 6 rugged rubber wheels
    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.55, 0.0, 1.55]) {
            const w = buildBigWheel(THREE, { tyreMat, hubMat: lowerMat, boltMat: darkSteel, radius: 0.56, width: 0.38 });
            w.position.set(side * (W * 0.46), 0.56, wz); craft.add(w); wheels.push(w);
        }
    }

    // Aft boxy wheelhouse with canvas roof
    const house = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.84, 1.15), steelMat);
    house.position.set(0, 1.66, 1.92); craft.add(house);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 1.28), canvasMat);
    awning.position.set(0, 2.12, 1.92); craft.add(awning);
    const houseTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 0.50), teamMat));
    houseTeam.position.set(0, 1.92, 1.92); craft.add(houseTeam);

    // 4 steel corner pipe jack-up legs (extend downward during deploy/pump/harvest!)
    const pipeLegs = [];
    for (const sx of [-W * 0.38, W * 0.38]) {
        for (const sz of [-L * 0.32, L * 0.32]) {
            const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.92, 8), accentMat);
            sleeve.position.set(sx, 1.38, sz); craft.add(sleeve);
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.45, 8), darkSteel);
            leg.position.set(sx, 1.45, sz); craft.add(leg);
            pipeLegs.push(leg);
        }
    }

    // Folding drilling mast/derrick hinged on deck
    const derrickPivot = new THREE.Group();
    derrickPivot.position.set(0, 1.28, -0.35);
    for (const sx of [-0.42, 0.42]) {
        for (const sz of [-0.36, 0.36]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.15, 0.08), accentMat);
            post.position.set(sx * 0.72, 1.56, sz * 0.72);
            post.rotation.z = sx < 0 ? -0.10 : 0.10;
            post.rotation.x = sz < 0 ? 0.08 : -0.08;
            derrickPivot.add(post);
        }
    }
    for (const hy of [0.85, 1.75, 2.55]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.68 - hy * 0.10, 0.07, 0.58 - hy * 0.08), darkSteel);
        ring.position.y = hy; derrickPivot.add(ring);
    }
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.46), steelMat);
    crown.position.y = 3.16; derrickPivot.add(crown);
    const drillRod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.85, 8), darkSteel);
    drillRod.position.y = 1.45; derrickPivot.add(drillRod);
    craft.add(derrickPivot);

    // Side gas flare stack
    const flarePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.55, 7), darkSteel);
    flarePipe.position.set(W * 0.30, 1.98, 1.05); craft.add(flarePipe);
    const flareFlame = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 6), flareMat);
    flareFlame.scale.set(0.85, 1.45, 0.85); flareFlame.position.set(W * 0.30, 2.90, 1.05);
    flareFlame.visible = false; craft.add(flareFlame);

    // Small rusty helium separator tank
    const sep = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), steelMat);
    sep.position.set(-W * 0.22, 1.62, 0.95); craft.add(sep);

    root.add(craft);
    const wake = buildWake(THREE, L, W); root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.85, 1.75); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        craft.position.set(0, 0, 0); craft.rotation.set(0, 0, 0);
        wake.visible = false; deathFx.visible = false; flareFlame.visible = false;
        for (const w of wheels) w.rotation.x = 0;
        derrickPivot.rotation.x = -Math.PI * 0.48; // folded flat when travelling
        for (const leg of pipeLegs) leg.position.y = 1.45;
        drillRod.position.y = 1.45;

        if (animation === "move") {
            wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.94 + phase * 0.14);
            for (const w of wheels) w.rotation.x = frame * 0.8;
        } else if (animation === "deploy") {
            derrickPivot.rotation.x = -Math.PI * 0.48 * (1 - phase);
            for (const leg of pipeLegs) leg.position.y = 1.45 - phase * 0.85;
            craft.position.y = phase * 0.48;
        } else if (animation === "pump" || animation === "harvest" || animation === "fire") {
            derrickPivot.rotation.x = 0;
            for (const leg of pipeLegs) leg.position.y = 0.60;
            craft.position.y = 0.48;
            drillRod.position.y = 1.25 + (frame % 2) * 0.36;
            flareFlame.visible = true;
            flareFlame.scale.setScalar(0.85 + (frame % 2) * 0.25);
        } else if (animation === "death") {
            deathFx.visible = true; craft.position.y = -0.25 - phase * 0.40;
            craft.rotation.z = -0.14 - phase * 0.22; deathFx.scale.setScalar(0.84 + phase * 0.28);
        }
    }
    return { root, applyPose };
}

/** GB-U28: NALF Drum Raft — flat timber-and-steel raft on wheels stacked with roped oil drums + gas bottles. */
function buildNalfDrumRaft(THREE, spec) {
    const root = new THREE.Group();
    const craft = new THREE.Group();
    const L = spec.hullLength || 5.6;
    const W = spec.hullBeam || 3.05;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeLighterHullTex(THREE, spec.hullColor, { rusty: true }), roughness: 0.86, metalness: 0.20 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.94, metalness: 0.02 });
    const drumMat = stdMat(THREE, spec.drumColor, { roughness: 0.72, metalness: 0.34 });
    const bottleMat = stdMat(THREE, spec.bottleColor, { roughness: 0.56, metalness: 0.40 });
    const ropeMat = stdMat(THREE, "#C2A97A", { roughness: 0.94, metalness: 0.02 });
    const canvasMat = stdMat(THREE, "#C5B48E", { roughness: 0.92, metalness: 0.02 });
    const darkSteel = stdMat(THREE, "#2B2826", { roughness: 0.62, metalness: 0.56 });
    const tyreMat = stdMat(THREE, "#1C1D1D", { roughness: 0.94, metalness: 0.04 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.48, metalness: 0.22 });
    const brassMat = stdMat(THREE, "#B89444", { roughness: 0.38, metalness: 0.76 });

    // Flat twin steel float pontoons under a timber plank deck
    for (const side of [-1, 1]) {
        const floatP = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.54, L * 0.92), hullMat);
        floatP.position.set(side * (W * 0.30), 0.58, 0); craft.add(floatP);
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.86, 10), hullMat);
        bow.rotation.z = Math.PI / 2; bow.position.set(side * (W * 0.30), 0.58, -L * 0.46); craft.add(bow);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.16, L * 0.88), deckMat);
    deck.position.set(0, 0.94, 0); craft.add(deck);

    // Painted timber side rails with team strips
    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 2.05), teamMat));
        stripe.position.set(side * (W * 0.45), 0.72, -0.15); craft.add(stripe);
    }

    // 4 heavy bolted truck wheels outside floats
    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.20, 1.25]) {
            const w = buildBigWheel(THREE, { tyreMat, hubMat: hullMat, boltMat: darkSteel, radius: 0.62, width: 0.40 });
            w.position.set(side * (W * 0.48), 0.62, wz); craft.add(w); wheels.push(w);
        }
    }

    // Forward canvas-roofed wooden helm shack
    const helm = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.95), deckMat);
    helm.position.set(0, 1.38, -1.62); craft.add(helm);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.10, 1.08), canvasMat);
    roof.position.set(0, 1.78, -1.62); craft.add(roof);
    const roofTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.42), teamMat));
    roofTeam.position.set(0, 1.86, -1.62); craft.add(roofTeam);

    // Stacked rows of roped 55-gallon oil drums (visible full vs empty toggle!)
    const drums = [];
    for (const dx of [-0.68, 0.0, 0.68]) {
        for (const dz of [-0.45, 0.30, 1.05]) {
            const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.78, 10), drumMat);
            drum.position.set(dx, 1.40, dz); craft.add(drum); drums.push(drum);
        }
    }
    // Rope lashings across drums
    for (const rz of [-0.45, 0.30, 1.05]) {
        const rope = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.08), ropeMat);
        rope.position.set(0, 1.62, rz); craft.add(rope);
    }

    // Side rack of green pressurized helium gas bottles
    const bottles = [];
    for (const bz of [-0.55, -0.15, 0.25, 0.65]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.78, 8), bottleMat);
        b.position.set(-W * 0.35, 1.42, bz); craft.add(b); bottles.push(b);
    }

    // Stern outboard diesel motor
    const motorBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.56), darkSteel);
    motorBox.position.set(0, 1.18, L * 0.46); craft.add(motorBox);
    const propShaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.14), darkSteel);
    propShaft.position.set(0, 0.64, L * 0.50); craft.add(propShaft);

    // Side transfer hose for load/unload
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.10, 7), brassMat);
    hose.rotation.z = Math.PI / 2; hose.position.set(W * 0.52, 1.38, 0.15);
    hose.visible = false; craft.add(hose);

    root.add(craft);
    const wake = buildWake(THREE, L, W); root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.68, 1.55); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        craft.position.set(0, 0, 0); craft.rotation.set(0, 0, 0);
        wake.visible = false; hose.visible = false; deathFx.visible = false;
        for (const w of wheels) w.rotation.x = 0;
        const showTopCargo = !(animation === "idle" && frame === 0) && !(animation === "unload" && frame === 1);
        for (let i = 0; i < drums.length; i++) drums[i].visible = showTopCargo || i < 3;
        if (animation === "idle") { craft.rotation.z = alt * 0.024; craft.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.94 + phase * 0.15); for (const w of wheels) w.rotation.x = frame * 0.78; }
        else if (animation === "load" || animation === "unload") { hose.visible = true; }
        else if (animation === "death") { deathFx.visible = true; craft.position.y = -0.25 - phase * 0.35; craft.rotation.z = -0.15 - phase * 0.24; deathFx.scale.setScalar(0.84 + phase * 0.28); }
    }
    return { root, applyPose };
}

/** GC-U25: GEC Pontoon Drilling Barge — twin welded steel pontoons, 3 lattice jack-up legs, helium dome & derrick. */
function buildGecPontoonDrillingBarge(THREE, spec) {
    const root = new THREE.Group();
    const craft = new THREE.Group();
    const L = spec.hullLength || 5.9;
    const W = spec.hullBeam || 3.4;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeLighterHullTex(THREE, spec.hullColor, { clean: true }), roughness: 0.44, metalness: 0.38 });
    const lowerMat = stdMat(THREE, spec.hullLowerColor, { roughness: 0.56, metalness: 0.32 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.62, metalness: 0.26 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.40, metalness: 0.34 });
    const accentMat = stdMat(THREE, spec.accentColor, { roughness: 0.44, metalness: 0.32 });
    const darkSteel = stdMat(THREE, "#283038", { roughness: 0.48, metalness: 0.66 });
    const tyreMat = stdMat(THREE, "#1C2022", { roughness: 0.92, metalness: 0.05 });
    const glassMat = stdMat(THREE, "#102838", { roughness: 0.14, metalness: 0.80 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.40, metalness: 0.28 });
    const flareMat = stdMat(THREE, "#7BE0FF", { roughness: 0.18, metalness: 0, emissive: 0x33b5e5, emissiveIntensity: 2.2 });

    // Twin welded steel catamaran pontoons
    for (const side of [-1, 1]) {
        const pt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, L * 0.90), hullMat);
        pt.position.set(side * (W * 0.34), 0.74, 0); craft.add(pt);
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.92, 10), lowerMat);
        nose.rotation.z = Math.PI / 2; nose.position.set(side * (W * 0.34), 0.74, -L * 0.45); craft.add(nose);
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 2.25), teamMat));
        stripe.position.set(side * (W * 0.48), 0.86, -0.10); craft.add(stripe);
    }

    // Compact slate-ivory drilling deck spanning pontoons
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.22, L * 0.78), deckMat);
    deck.position.set(0, 1.18, 0.06); craft.add(deck);

    // 4 heavy amphibious wheels mounted between/along pontoons
    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.25, 1.30]) {
            const w = buildBigWheel(THREE, { tyreMat, hubMat: lowerMat, boltMat: accentMat, radius: 0.62, width: 0.36 });
            w.position.set(side * (W * 0.48), 0.62, wz); craft.add(w); wheels.push(w);
        }
    }

    // Compact control cabin + spherical helium separator dome
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.64, 1.05), superMat);
    cab.position.set(0, 1.60, 1.55); craft.add(cab);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.10), glassMat);
    win.position.set(0, 1.74, 1.02); craft.add(win);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), superMat);
    dome.position.set(-0.78, 1.68, 0.55); craft.add(dome);
    const domeBand = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 16), accentMat);
    domeBand.rotation.x = Math.PI / 2; domeBand.position.set(-0.78, 1.68, 0.55); craft.add(domeBand);

    // 3 triangular jack-up lattice legs (1 fore, 2 aft)
    const latticeLegs = [];
    for (const [lx, lz] of [[0, -2.02], [-1.25, 1.72], [1.25, 1.72]]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.68, 3), accentMat);
        collar.position.set(lx, 1.48, lz); craft.add(collar);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.65, 3), darkSteel);
        leg.position.set(lx, 1.55, lz); craft.add(leg);
        latticeLegs.push(leg);
    }

    // Precision folding slate-ivory derrick
    const derrickPivot = new THREE.Group();
    derrickPivot.position.set(0.20, 1.28, -0.35);
    for (const sx of [-0.36, 0.36]) {
        for (const sz of [-0.32, 0.32]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.05, 0.07), superMat);
            p.position.set(sx * 0.72, 1.52, sz * 0.72);
            p.rotation.z = sx < 0 ? -0.10 : 0.10;
            p.rotation.x = sz < 0 ? 0.08 : -0.08;
            derrickPivot.add(p);
        }
    }
    const drillRod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.75, 8), accentMat);
    drillRod.position.y = 1.42; derrickPivot.add(drillRod);
    const flare = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), flareMat);
    flare.position.set(0.85, 2.25, 0.65); flare.visible = false; craft.add(flare);
    craft.add(derrickPivot);

    root.add(craft);
    const wake = buildWake(THREE, L, W); root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.85, 1.72); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        craft.position.set(0, 0, 0); craft.rotation.set(0, 0, 0);
        wake.visible = false; deathFx.visible = false; flare.visible = false;
        for (const w of wheels) w.rotation.x = 0;
        derrickPivot.rotation.x = -Math.PI * 0.48;
        for (const leg of latticeLegs) leg.position.y = 1.55;
        drillRod.position.y = 1.42;

        if (animation === "move") {
            wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.94 + phase * 0.14);
            for (const w of wheels) w.rotation.x = frame * 0.8;
        } else if (animation === "deploy") {
            derrickPivot.rotation.x = -Math.PI * 0.48 * (1 - phase);
            for (const leg of latticeLegs) leg.position.y = 1.55 - phase * 0.88;
            craft.position.y = phase * 0.50;
        } else if (animation === "pump" || animation === "harvest" || animation === "fire") {
            derrickPivot.rotation.x = 0;
            for (const leg of latticeLegs) leg.position.y = 0.67;
            craft.position.y = 0.50;
            drillRod.position.y = 1.24 + (frame % 2) * 0.34;
            flare.visible = true; flare.scale.setScalar(0.85 + (frame % 2) * 0.25);
        } else if (animation === "death") {
            deathFx.visible = true; craft.position.y = -0.25 - phase * 0.40;
            craft.rotation.z = 0.14 + phase * 0.22; deathFx.scale.setScalar(0.84 + phase * 0.28);
        }
    }
    return { root, applyPose };
}

/** GC-U26: GEC Pontoon Chemical Tanker — twin welded pontoons + inline pressurized slate-ivory spheres. */
function buildGecPontoonChemicalTanker(THREE, spec) {
    const root = new THREE.Group();
    const craft = new THREE.Group();
    const L = spec.hullLength || 5.9;
    const W = spec.hullBeam || 3.15;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeLighterHullTex(THREE, spec.hullColor, { clean: true }), roughness: 0.44, metalness: 0.38 });
    const lowerMat = stdMat(THREE, spec.hullLowerColor, { roughness: 0.56, metalness: 0.32 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.62, metalness: 0.26 });
    const sphereMat = stdMat(THREE, spec.sphereColor, { roughness: 0.34, metalness: 0.36 });
    const accentMat = stdMat(THREE, spec.accentColor, { roughness: 0.46, metalness: 0.28 });
    const darkSteel = stdMat(THREE, "#283038", { roughness: 0.48, metalness: 0.66 });
    const tyreMat = stdMat(THREE, "#1C2022", { roughness: 0.92, metalness: 0.05 });
    const glassMat = stdMat(THREE, "#102838", { roughness: 0.14, metalness: 0.80 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.34, metalness: 0.78 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.40, metalness: 0.28 });

    const gaugeEmptyMat = stdMat(THREE, "#465058", { roughness: 0.30, metalness: 0.20 });
    const gaugeFullMat = stdMat(THREE, "#5ED6F0", { roughness: 0.25, metalness: 0.08, emissive: 0x30a8c8, emissiveIntensity: 0.85 });

    // Twin sleek slate-ivory steel pontoons
    for (const side of [-1, 1]) {
        const pt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.70, L * 0.92), hullMat);
        pt.position.set(side * (W * 0.34), 0.72, 0); craft.add(pt);
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.84, 10), lowerMat);
        nose.rotation.z = Math.PI / 2; nose.position.set(side * (W * 0.34), 0.72, -L * 0.46); craft.add(nose);
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 2.25), teamMat));
        stripe.position.set(side * (W * 0.47), 0.84, -0.15); craft.add(stripe);
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.80, 0.18, L * 0.82), deckMat);
    deck.position.set(0, 1.12, 0.05); craft.add(deck);

    // 4 heavy amphibious wheels
    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.30, 1.30]) {
            const w = buildBigWheel(THREE, { tyreMat, hubMat: lowerMat, boltMat: brassMat, radius: 0.62, width: 0.36 });
            w.position.set(side * (W * 0.47), 0.62, wz); craft.add(w); wheels.push(w);
        }
    }

    // Inline row of 3 large pressurized slate-ivory spheres with hazard/level rings
    const rings = [];
    for (const sz of [-1.52, -0.15, 1.22]) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.66, 14, 12), sphereMat);
        sp.position.set(0, 1.76, sz); craft.add(sp);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.06, 6, 16), gaugeFullMat);
        ring.rotation.x = Math.PI / 2; ring.position.set(0, 1.76, sz); craft.add(ring); rings.push(ring);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.18, 8), accentMat);
        valve.position.set(0, 2.46, sz); craft.add(valve);
    }

    // Compact aft diesel bridge
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.78, 0.92), hullMat);
    bridge.position.set(0, 1.56, 2.24); craft.add(bridge);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.10), glassMat);
    win.position.set(0, 1.78, 1.76); craft.add(win);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.16, 0.44), teamMat));
    bridgeTeam.position.set(0, 1.88, 2.24); craft.add(bridgeTeam);

    // Side manifold transfer arm
    const hoseArm = new THREE.Group(); hoseArm.position.set(W * 0.42, 1.48, -0.15);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 8), brassMat);
    pipe.rotation.z = Math.PI / 2; pipe.position.set(0.55, 0.08, 0); hoseArm.add(pipe);
    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), darkSteel);
    nozzle.position.set(1.12, -0.06, 0); hoseArm.add(nozzle);
    hoseArm.visible = false; craft.add(hoseArm);

    root.add(craft);
    const wake = buildWake(THREE, L, W); root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.70, 1.65); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        craft.position.set(0, 0, 0); craft.rotation.set(0, 0, 0);
        wake.visible = false; hoseArm.visible = false; deathFx.visible = false;
        for (const w of wheels) w.rotation.x = 0;
        const isFull = !(animation === "idle" && frame === 0) && !(animation === "unload" && frame === 1);
        for (const r of rings) r.material = isFull ? gaugeFullMat : gaugeEmptyMat;
        if (animation === "idle") { craft.rotation.z = alt * 0.018; craft.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.94 + phase * 0.16); for (const w of wheels) w.rotation.x = frame * 0.78; }
        else if (animation === "load") { hoseArm.visible = true; hoseArm.rotation.z = frame === 0 ? 0.12 : -0.04; }
        else if (animation === "unload") { hoseArm.visible = true; hoseArm.rotation.z = frame === 0 ? -0.06 : 0.14; }
        else if (animation === "death") { deathFx.visible = true; craft.position.y = -0.25 - phase * 0.35; craft.rotation.z = 0.14 + phase * 0.24; deathFx.scale.setScalar(0.84 + phase * 0.28); }
    }
    return { root, applyPose };
}
