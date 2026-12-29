/**
 * 1947-1956 Warship HD PBR 3D models (GA-U29, GA-U30, GB-U31, GB-U32, GC-U29, GC-U30).
 *
 * `a-frigate` ("UNCC Flak Frigate"): slim riveted grey-olive escort warship
 * (5x2 tiles) with flared bow, raised forecastle, fore & aft twin-gun turrets,
 * twin open circular 40 mm flak tubs midships, tall boxy bridge with open
 * lattice radar mast and crossbar dish, single raked funnel, lifeboats/davits,
 * and team-colour markings on bow stripe, bridge fascia & turret roofs.
 */

function stdMat(THREE, color, { roughness = 0.60, metalness = 0.40, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({
        color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity
    });
}

function addTeam(mesh) {
    mesh.userData = mesh.userData || {};
    mesh.userData.team = true;
    return mesh;
}

/** Riveted grey warship steel hull texture with subtle waterline weathering. */
function makeWarshipHullTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "rgba(18, 22, 28, 0.28)"; ctx.lineWidth = 1.5;
    for (let y = 18; y < 128; y += 22) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 28) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        ctx.fillStyle = "rgba(22, 28, 34, 0.30)";
        for (let y = 10; y < 128; y += 16) ctx.fillRect(x + 2, y, 2, 2);
    }
    // Portholes near upper deck
    ctx.fillStyle = "#1B242C";
    for (let x = 18; x < 248; x += 32) {
        ctx.beginPath(); ctx.arc(x, 34, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    const g = ctx.createLinearGradient(0, 82, 0, 128);
    g.addColorStop(0, "rgba(80, 48, 34, 0)");
    g.addColorStop(1, "rgba(70, 36, 24, 0.28)");
    ctx.fillStyle = g; ctx.fillRect(0, 82, 256, 46);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
}

/** Tapered extruded 1950s escort hull shape (bow at -Z, stern at +Z). */
function makeHullShape(THREE, length, beam, sternHalf = 0.38) {
    const L = length / 2;
    const W = beam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, -L); // sharp bow point
    shape.bezierCurveTo(W * 0.65, -L * 0.72, W, -L * 0.35, W, -L * 0.08);
    shape.lineTo(W * 0.96, L * 0.78);
    shape.quadraticCurveTo(W * 0.85, L, W * sternHalf, L);
    shape.lineTo(-W * sternHalf, L);
    shape.quadraticCurveTo(-W * 0.85, L, -W * 0.96, L * 0.78);
    shape.lineTo(-W, -L * 0.08);
    shape.bezierCurveTo(-W, -L * 0.35, -W * 0.65, -L * 0.72, 0, -L);
    return shape;
}

/** Twin naval turret with recoiling barrel group & optional muzzle flash. */
function buildTwinTurret(THREE, { turretMat, darkSteel, teamMat, flashMat, scale = 1.0 }) {
    const g = new THREE.Group();
    const barbette = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.35 * scale, 0.22 * scale, 10), turretMat);
    barbette.position.y = 0.11 * scale;
    g.add(barbette);

    const house = new THREE.Mesh(new THREE.BoxGeometry(0.56 * scale, 0.30 * scale, 0.66 * scale), turretMat);
    house.position.set(0, 0.32 * scale, 0.04 * scale);
    g.add(house);

    const roofTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.46 * scale, 0.06 * scale, 0.42 * scale), teamMat));
    roofTeam.position.set(0, 0.49 * scale, 0.08 * scale);
    g.add(roofTeam);

    const barrels = new THREE.Group();
    barrels.position.set(0, 0.34 * scale, -0.26 * scale);
    const flashes = [];
    for (const bx of [-0.14 * scale, 0.14 * scale]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * scale, 0.048 * scale, 0.78 * scale, 7), darkSteel);
        b.rotation.x = Math.PI / 2 - 0.12;
        b.position.set(bx, 0.04 * scale, -0.34 * scale);
        barrels.add(b);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 7, 6), flashMat);
        f.scale.set(0.85, 0.85, 1.85);
        f.position.set(bx, 0.09 * scale, -0.82 * scale);
        f.visible = false;
        barrels.add(f);
        flashes.push(f);
    }
    g.add(barrels);
    return { group: g, barrels, flashes };
}

/** Open circular 40 mm flak tub with twin elevated AA barrels. */
function buildFlakTub(THREE, { hullMat, darkSteel, flashMat }) {
    const g = new THREE.Group();
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.20, 12), hullMat);
    tub.position.y = 0.10;
    g.add(tub);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), darkSteel);
    inner.position.y = 0.20;
    g.add(inner);
    const flashes = [];
    for (const bx of [-0.07, 0.07]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.56, 6), darkSteel);
        b.rotation.x = Math.PI / 4;
        b.position.set(bx, 0.38, -0.14);
        g.add(b);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.10, 6, 5), flashMat);
        f.position.set(bx, 0.62, -0.36);
        f.visible = false;
        g.add(f);
        flashes.push(f);
    }
    return { group: g, flashes };
}

/** Translucent animated wake/bow foam strip. */
function buildWakeGroup(THREE, L, W) {
    const g = new THREE.Group();
    const foamMat = stdMat(THREE, "#EAF6FF", { roughness: 0.35, metalness: 0.0, transparent: true, opacity: 0.72 });
    const softMat = stdMat(THREE, "#DCEEFF", { roughness: 0.42, metalness: 0.0, transparent: true, opacity: 0.48 });
    for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 1.35), foamMat);
        bow.position.set(side * (W * 0.34), 0.05, -L * 0.36);
        bow.rotation.y = side * -0.22;
        g.add(bow);
        const stern = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 1.45), softMat);
        stern.position.set(side * (W * 0.22), 0.04, L * 0.58);
        stern.rotation.y = side * 0.09;
        g.add(stern);
    }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.03, 1.15), softMat);
    tail.position.set(0, 0.03, L * 0.60);
    g.add(tail);
    return g;
}

export function buildWarship(THREE, spec) {
    if (spec.variant === "uncc-flak-frigate") return buildUnccFlakFrigate(THREE, spec);
    throw new Error(`Unknown warship variant: ${spec.variant}`);
}

function buildUnccFlakFrigate(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 7.4;
    const W = spec.hullBeam || 2.35;

    const hullTex = makeWarshipHullTex(THREE, spec.hullColor || "#6C7884");
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.58, metalness: 0.42 });
    const deckMat = stdMat(THREE, spec.deckColor || "#46505A", { roughness: 0.72, metalness: 0.24 });
    const bootMat = stdMat(THREE, spec.bootColor || "#7F3029", { roughness: 0.76, metalness: 0.18 });
    const superMat = stdMat(THREE, spec.superColor || "#9BA6AE", { roughness: 0.54, metalness: 0.32 });
    const darkSteel = stdMat(THREE, "#2B3238", { roughness: 0.52, metalness: 0.64 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.34, metalness: 0.78 });
    const boatMat = stdMat(THREE, "#E6E4DC", { roughness: 0.60, metalness: 0.10 });
    const glassMat = stdMat(THREE, "#182836", { roughness: 0.18, metalness: 0.74 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.44, metalness: 0.26 });
    const flashMat = stdMat(THREE, "#FFD452", { roughness: 0.20, metalness: 0.0, emissive: 0xff8c1a, emissiveIntensity: 2.2 });

    // Lower hull boot-topping
    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.92, 0.38), { depth: 0.28, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat);
    lowerHull.position.y = 0.28;
    ship.add(lowerHull);

    // Main armoured hull body
    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.42), { depth: 0.56, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat);
    mainHull.position.y = 0.80;
    ship.add(mainHull);

    // Dark steel weather deck
    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.90, 0.40), { depth: 0.06, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = 0.86;
    ship.add(deck);

    // Raised forecastle step (distinct escort frigate sheer)
    const fcGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.42, W * 0.88, 0.86), { depth: 0.24, bevelEnabled: false });
    fcGeo.rotateX(Math.PI / 2);
    const fc = new THREE.Mesh(fcGeo, superMat);
    fc.position.set(0, 1.06, -L * 0.16);
    ship.add(fc);

    // Team-colour hull pennant stripes port & starboard
    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 1.35), teamMat));
        stripe.position.set(side * (W * 0.48), 0.62, -L * 0.10);
        ship.add(stripe);
    }

    // Boxy 1950s UNCC bridgehouse
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.78, 1.38), superMat);
    bridge.position.set(0, 1.44, -0.58);
    ship.add(bridge);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.10), glassMat);
    bridgeWin.position.set(0, 1.62, -1.24);
    ship.add(bridgeWin);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, 0.62), teamMat));
    bridgeTeam.position.set(0, 1.34, -0.58);
    ship.add(bridgeTeam);

    // Open lattice radar mast & crossbar radar dish (key AA frigate read!)
    const mastGroup = new THREE.Group();
    mastGroup.position.set(0, 1.82, -0.40);
    for (const mx of [-0.16, 0.16]) {
        for (const mz of [-0.14, 0.14]) {
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.42, 0.05), darkSteel);
            strut.position.set(mx * 0.78, 0.71, mz * 0.78);
            strut.rotation.z = mx < 0 ? -0.06 : 0.06;
            strut.rotation.x = mz < 0 ? 0.06 : -0.06;
            mastGroup.add(strut);
        }
    }
    for (const hy of [0.35, 0.75, 1.15]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.26), darkSteel);
        ring.position.y = hy;
        mastGroup.add(ring);
    }
    const radarDish = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.10), brassMat);
    radarDish.position.set(0, 1.48, 0);
    mastGroup.add(radarDish);
    ship.add(mastGroup);

    // Single raked funnel with black soot cap and team band
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.96, 10), superMat);
    funnel.scale.set(0.82, 1, 1.25);
    funnel.position.set(0, 1.34, 0.56);
    funnel.rotation.x = 0.14;
    ship.add(funnel);
    const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.18, 10), darkSteel);
    funnelCap.scale.set(0.82, 1, 1.25);
    funnelCap.position.set(0, 1.78, 0.62);
    funnelCap.rotation.x = 0.14;
    ship.add(funnelCap);
    const funnelTeam = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.20, 10), teamMat));
    funnelTeam.scale.set(0.84, 1, 1.27);
    funnelTeam.position.set(0, 1.42, 0.57);
    funnelTeam.rotation.x = 0.14;
    ship.add(funnelTeam);

    // Aft deckhouse + lifeboats
    const aftHouse = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 1.20), superMat);
    aftHouse.position.set(0, 1.06, 1.25);
    ship.add(aftHouse);
    for (const side of [-1, 1]) {
        const boat = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.68, 7), boatMat);
        boat.rotation.x = Math.PI / 2;
        boat.position.set(side * 0.68, 1.12, 0.48);
        ship.add(boat);
    }

    // Fore and aft twin gun turrets
    const turretF = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.92 });
    turretF.group.position.set(0, 1.06, -2.02);
    ship.add(turretF.group);

    const turretA = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.88 });
    turretA.group.rotation.y = Math.PI;
    turretA.group.position.set(0, 0.86, 2.52);
    ship.add(turretA.group);

    // Twin open circular 40 mm flak tubs midships (port & starboard)
    const flakL = buildFlakTub(THREE, { hullMat: superMat, darkSteel, flashMat });
    flakL.group.position.set(-0.62, 0.88, 1.28);
    ship.add(flakL.group);
    const flakR = buildFlakTub(THREE, { hullMat: superMat, darkSteel, flashMat });
    flakR.group.position.set(0.62, 0.88, 1.28);
    ship.add(flakR.group);

    root.add(ship);

    // Move wake/bow wave
    const wake = buildWakeGroup(THREE, L, W);
    wake.visible = false;
    root.add(wake);

    // Death smoke & splash ring
    const deathFx = new THREE.Group();
    const splash = new THREE.Mesh(
        new THREE.TorusGeometry(1.48, 0.12, 6, 18),
        stdMat(THREE, "#E6F4FF", { roughness: 0.35, metalness: 0, transparent: true, opacity: 0.68 })
    );
    splash.rotation.x = Math.PI / 2;
    splash.position.y = 0.08;
    deathFx.add(splash);
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(
            new THREE.SphereGeometry(0.38 + i * 0.18, 8, 6),
            stdMat(THREE, "#2B2D30", { roughness: 0.96, metalness: 0, transparent: true, opacity: 0.72 - i * 0.16 })
        );
        p.position.set(i * 0.20 - 0.14, 1.15 + i * 0.42, 0.08 * i);
        deathFx.add(p);
    }
    deathFx.visible = false;
    root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;

        ship.position.set(0, 0, 0);
        ship.rotation.set(0, 0, 0);
        wake.visible = false;
        wake.scale.set(1, 1, 1);
        deathFx.visible = false;
        radarDish.rotation.y = phase * 0.8;

        for (const f of [...turretF.flashes, ...turretA.flashes, ...flakL.flashes, ...flakR.flashes]) f.visible = false;
        turretF.barrels.position.z = -0.26 * 0.92;
        turretA.barrels.position.z = -0.26 * 0.88;

        if (animation === "idle") {
            ship.rotation.z = alt * 0.025;
            ship.position.y = alt * 0.03;
        } else if (animation === "move") {
            wake.visible = true;
            wake.scale.set(1 + (frame % 2) * 0.06, 1, 0.92 + phase * 0.18);
            ship.rotation.x = -0.02;
            ship.rotation.z = (frame - 1) * 0.018;
        } else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of [...turretF.flashes, ...turretA.flashes, ...flakL.flashes, ...flakR.flashes]) f.visible = flashOn;
            turretF.barrels.position.z = (-0.26 + (flashOn ? 0.08 : 0)) * 0.92;
            turretA.barrels.position.z = (-0.26 + (flashOn ? 0.08 : 0)) * 0.88;
            ship.rotation.z = flashOn ? 0.03 : 0;
        } else if (animation === "death") {
            deathFx.visible = true;
            ship.position.y = -0.22 - phase * 0.42;
            ship.rotation.z = 0.16 + phase * 0.28;
            ship.rotation.x = 0.08 + phase * 0.12;
            deathFx.scale.setScalar(0.82 + phase * 0.32);
        }
    }

    return { root, applyPose };
}
