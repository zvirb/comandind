/**
 * 1947-1956 Warship HD PBR 3D models (GA-U29, GA-U30, GB-U31, GB-U32, GC-U29, GC-U30).
 *
 * Every faction gets a distinct 1947-1956 hull silhouette (riveted steel, timber,
 * canvas, brass/glass, plain rockets — NO modern stealth, lasers, VLS, or drones):
 *   - `a-frigate`  ("UNCC Flak Frigate", 5x2)
 *   - `b-frigate`  ("NALF Armed Freighter", 5x2 — rusty tramp steamer, open flak crates)
 *   - `c-frigate`  ("GEC Fire-Control Frigate", 5x2 — sleek slate-ivory radar escort)
 *   - `a-cruiser`  ("UNCC Gun Cruiser", 8x3 — 2 funnels, 3 triple-gun barbettes + turret)
 *   - `b-cruiser`  ("NALF Rocket Freighter", 8x3 — open rocket holds, derricks + turret)
 *   - `c-cruiser`  ("GEC Chemical-Rocket Cruiser", 8x3 — twin 120mm barbettes, stern rack + turret)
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

/** Riveted steel hull texture with optional heavy rust streaking for NALF tramp ships. */
function makeWarshipHullTex(THREE, baseHex, { rusty = false, clean = false } = {}) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = clean ? "rgba(60, 72, 82, 0.22)" : "rgba(18, 22, 28, 0.30)";
    ctx.lineWidth = clean ? 1.0 : 1.5;
    for (let y = 18; y < 128; y += 22) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 28) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        if (!clean) {
            ctx.fillStyle = "rgba(22, 28, 34, 0.30)";
            for (let y = 10; y < 128; y += 16) ctx.fillRect(x + 2, y, 2, 2);
        }
        if (rusty) {
            ctx.fillStyle = "rgba(120, 48, 20, 0.36)";
            ctx.fillRect(x + 4, 24 + (x % 3) * 14, 7, 46);
            ctx.fillStyle = "rgba(70, 32, 16, 0.28)";
            ctx.fillRect(x + 12, 48, 5, 58);
        }
    }
    ctx.fillStyle = "#1B242C";
    for (let x = 18; x < 248; x += 32) {
        ctx.beginPath(); ctx.arc(x, 34, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    const g = ctx.createLinearGradient(0, 78, 0, 128);
    g.addColorStop(0, "rgba(80, 48, 34, 0)");
    g.addColorStop(1, rusty ? "rgba(88, 32, 16, 0.48)" : "rgba(70, 36, 24, 0.26)");
    ctx.fillStyle = g; ctx.fillRect(0, 78, 256, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
}

/** Tapered extruded 1950s hull shape (bow at -Z, stern at +Z). */
function makeHullShape(THREE, length, beam, sternHalf = 0.38, fullness = 0.96) {
    const L = length / 2;
    const W = beam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, -L);
    shape.bezierCurveTo(W * 0.65 * fullness, -L * 0.74, W, -L * 0.38, W, -L * 0.08);
    shape.lineTo(W * fullness, L * 0.78);
    shape.quadraticCurveTo(W * 0.88, L, W * sternHalf, L);
    shape.lineTo(-W * sternHalf, L);
    shape.quadraticCurveTo(-W * 0.88, L, -W * fullness, L * 0.78);
    shape.lineTo(-W, -L * 0.08);
    shape.bezierCurveTo(-W, -L * 0.38, -W * 0.65 * fullness, -L * 0.74, 0, -L);
    return shape;
}

/** Twin naval turret with recoiling barrel group & optional muzzle flash. */
function buildTwinTurret(THREE, { turretMat, darkSteel, teamMat, flashMat, scale = 1.0, elev = 0.12 }) {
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
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * scale, 0.048 * scale, 0.82 * scale, 7), darkSteel);
        b.rotation.x = Math.PI / 2 - elev;
        b.position.set(bx, Math.sin(elev) * 0.28 * scale + 0.02 * scale, -0.34 * scale);
        barrels.add(b);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 7, 6), flashMat);
        f.scale.set(0.85, 0.85, 1.85);
        f.position.set(bx, Math.sin(elev) * 0.66 * scale + 0.04 * scale, -0.82 * scale);
        f.visible = false;
        barrels.add(f);
        flashes.push(f);
    }
    g.add(barrels);
    return { group: g, barrels, flashes };
}

/** Triple heavy cruiser turret (UNCC Gun Cruiser). */
function buildTripleTurret(THREE, { turretMat, darkSteel, teamMat, flashMat, scale = 1.0 }) {
    const g = new THREE.Group();
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.86 * scale, 0.42 * scale, 1.04 * scale), turretMat);
    house.position.set(0, 0.24 * scale, 0.08 * scale);
    g.add(house);
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(0.82 * scale, 0.36 * scale, 0.28 * scale), turretMat);
    glacis.position.set(0, 0.22 * scale, -0.44 * scale);
    glacis.rotation.x = 0.42;
    g.add(glacis);
    const roofTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.72 * scale, 0.07 * scale, 0.66 * scale), teamMat));
    roofTeam.position.set(0, 0.48 * scale, 0.14 * scale);
    g.add(roofTeam);
    // Rangefinder ears
    const rf = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.06 * scale, 1.06 * scale, 8), darkSteel);
    rf.rotation.z = Math.PI / 2;
    rf.position.set(0, 0.36 * scale, 0.22 * scale);
    g.add(rf);

    const barrels = new THREE.Group();
    barrels.position.set(0, 0.26 * scale, -0.44 * scale);
    const flashes = [];
    for (const bx of [-0.24 * scale, 0, 0.24 * scale]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * scale, 0.068 * scale, 1.38 * scale, 8), darkSteel);
        b.rotation.x = Math.PI / 2 - 0.08;
        b.position.set(bx, 0.05 * scale, -0.62 * scale);
        barrels.add(b);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 7, 6), flashMat);
        f.scale.set(0.85, 0.85, 2.0);
        f.position.set(bx, 0.12 * scale, -1.42 * scale);
        f.visible = false;
        barrels.add(f);
        flashes.push(f);
    }
    g.add(barrels);
    return { group: g, barrels, flashes };
}

/** NALF welded multi-tube swivel rocket rack turret. */
function buildRocketRackTurret(THREE, { hullMat, darkSteel, accentMat, teamMat, flashMat, scale = 1.0 }) {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * scale, 0.52 * scale, 0.26 * scale, 10), darkSteel);
    plinth.position.y = 0.13 * scale;
    g.add(plinth);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.92 * scale, 0.44 * scale, 0.14 * scale), hullMat);
    shield.position.set(0, 0.42 * scale, -0.32 * scale);
    g.add(shield);
    const teamBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.86 * scale, 0.16 * scale, 0.22 * scale), teamMat));
    teamBand.position.set(0, 0.52 * scale, 0.02 * scale);
    g.add(teamBand);

    const barrels = new THREE.Group();
    barrels.position.set(0, 0.54 * scale, 0.04 * scale);
    barrels.rotation.x = 0.34;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.88 * scale, 0.42 * scale, 0.92 * scale), accentMat);
    barrels.add(frame);
    const flashes = [];
    for (const ry of [-0.09 * scale, 0.11 * scale]) {
        for (const rx of [-0.28 * scale, -0.09 * scale, 0.09 * scale, 0.28 * scale]) {
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * scale, 0.062 * scale, 1.06 * scale, 7), darkSteel);
            tube.rotation.x = Math.PI / 2;
            tube.position.set(rx, ry, -0.10 * scale);
            barrels.add(tube);
            const f = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 6, 5), flashMat);
            f.scale.set(0.9, 0.9, 1.9);
            f.position.set(rx, ry, -0.78 * scale);
            f.visible = false;
            barrels.add(f);
            flashes.push(f);
        }
    }
    g.add(barrels);
    return { group: g, barrels, flashes };
}

/** GEC angular slate-ivory twin 120 mm hypergolic turret. */
function buildGecTwinCruiserTurret(THREE, { superMat, darkSteel, accentMat, teamMat, flashMat, scale = 1.0 }) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * scale, 0.52 * scale, 0.18 * scale, 8), darkSteel);
    base.position.y = 0.09 * scale;
    g.add(base);
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.76 * scale, 0.38 * scale, 0.96 * scale), superMat);
    house.position.set(0, 0.30 * scale, 0.06 * scale);
    g.add(house);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.78 * scale, 0.10 * scale, 0.28 * scale), accentMat);
    visor.position.set(0, 0.36 * scale, -0.34 * scale);
    g.add(visor);
    const roofTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.62 * scale, 0.06 * scale, 0.62 * scale), teamMat));
    roofTeam.position.set(0, 0.52 * scale, 0.10 * scale);
    g.add(roofTeam);

    const barrels = new THREE.Group();
    barrels.position.set(0, 0.30 * scale, -0.38 * scale);
    const flashes = [];
    for (const bx of [-0.18 * scale, 0.18 * scale]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * scale, 0.058 * scale, 1.32 * scale, 8), darkSteel);
        b.rotation.x = Math.PI / 2 - 0.10;
        b.position.set(bx, 0.06 * scale, -0.60 * scale);
        barrels.add(b);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.16 * scale, 7, 6), flashMat);
        f.scale.set(0.8, 0.8, 2.0);
        f.position.set(bx, 0.12 * scale, -1.36 * scale);
        f.visible = false;
        barrels.add(f);
        flashes.push(f);
    }
    g.add(barrels);
    return { group: g, barrels, flashes };
}

/** Open circular 40 mm flak tub with twin elevated AA barrels. */
function buildFlakTub(THREE, { hullMat, darkSteel, flashMat, scale = 1.0 }) {
    const g = new THREE.Group();
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.28 * scale, 0.20 * scale, 12), hullMat);
    tub.position.y = 0.10 * scale;
    g.add(tub);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scale, 0.24 * scale, 0.06 * scale, 12), darkSteel);
    inner.position.y = 0.20 * scale;
    g.add(inner);
    const flashes = [];
    for (const bx of [-0.07 * scale, 0.07 * scale]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.028 * scale, 0.56 * scale, 6), darkSteel);
        b.rotation.x = Math.PI / 4;
        b.position.set(bx, 0.38 * scale, -0.14 * scale);
        g.add(b);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.10 * scale, 6, 5), flashMat);
        f.position.set(bx, 0.62 * scale, -0.36 * scale);
        f.visible = false;
        g.add(f);
        flashes.push(f);
    }
    return { group: g, flashes };
}

/** Circular armoured barbette deck ring where independent cruiser turret sits. */
function buildBarbette(THREE, { hullMat, darkSteel, radius = 0.56, height = 0.26 }) {
    const g = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.06, height, 14), hullMat);
    cyl.position.y = height / 2;
    g.add(cyl);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.86, 0.06, 6, 16), darkSteel);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = height + 0.01;
    g.add(ring);
    return g;
}

/** Translucent animated wake/bow foam strip. */
function buildWakeGroup(THREE, L, W) {
    const g = new THREE.Group();
    const foamMat = stdMat(THREE, "#EAF6FF", { roughness: 0.35, metalness: 0.0, transparent: true, opacity: 0.72 });
    const softMat = stdMat(THREE, "#DCEEFF", { roughness: 0.42, metalness: 0.0, transparent: true, opacity: 0.48 });
    for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, Math.max(1.2, L * 0.17)), foamMat);
        bow.position.set(side * (W * 0.34), 0.05, -L * 0.36);
        bow.rotation.y = side * -0.22;
        g.add(bow);
        const stern = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, Math.max(1.3, L * 0.18)), softMat);
        stern.position.set(side * (W * 0.22), 0.04, L * 0.56);
        stern.rotation.y = side * 0.09;
        g.add(stern);
    }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.54, W * 0.24), 0.03, Math.max(0.95, L * 0.12)), softMat);
    tail.position.set(0, 0.03, L * 0.57);
    g.add(tail);
    return g;
}

function buildDeathFx(THREE, radius = 1.48, smokeY = 1.15) {
    const deathFx = new THREE.Group();
    const splash = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.12, 6, 18),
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
        p.position.set(i * 0.22 - 0.16, smokeY + i * 0.42, 0.08 * i);
        deathFx.add(p);
    }
    deathFx.visible = false;
    return deathFx;
}

export function buildWarship(THREE, spec) {
    switch (spec.variant) {
    case "uncc-flak-frigate": return buildUnccFlakFrigate(THREE, spec);
    case "nalf-armed-freighter": return buildNalfArmedFreighter(THREE, spec);
    case "gec-fire-control-frigate": return buildGecFireControlFrigate(THREE, spec);
    case "uncc-gun-cruiser": return buildUnccGunCruiser(THREE, spec);
    case "nalf-rocket-freighter": return buildNalfRocketFreighter(THREE, spec);
    case "gec-chemical-rocket-cruiser": return buildGecChemicalRocketCruiser(THREE, spec);
    default: throw new Error(`Unknown warship variant: ${spec.variant}`);
    }
}

export function buildWarshipTurret(THREE, spec) {
    const root = new THREE.Group();
    const darkSteel = stdMat(THREE, "#2A3036", { roughness: 0.52, metalness: 0.64 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.44, metalness: 0.26 });
    const flashMat = stdMat(THREE, "#FFD452", { roughness: 0.20, metalness: 0.0, emissive: 0xff8c1a, emissiveIntensity: 2.2 });
    let t;
    if (spec.turret.variant === "uncc-cruiser-turret") {
        t = buildTripleTurret(THREE, {
            turretMat: stdMat(THREE, spec.superColor, { roughness: 0.54, metalness: 0.36 }),
            darkSteel, teamMat, flashMat, scale: 1.0
        });
    } else if (spec.turret.variant === "nalf-cruiser-turret") {
        t = buildRocketRackTurret(THREE, {
            hullMat: stdMat(THREE, spec.hullColor, { roughness: 0.78, metalness: 0.28 }),
            darkSteel,
            accentMat: stdMat(THREE, spec.accentColor, { roughness: 0.62, metalness: 0.32 }),
            teamMat, flashMat, scale: 1.0
        });
    } else if (spec.turret.variant === "gec-cruiser-turret") {
        t = buildGecTwinCruiserTurret(THREE, {
            superMat: stdMat(THREE, spec.superColor, { roughness: 0.44, metalness: 0.38 }),
            darkSteel,
            accentMat: stdMat(THREE, spec.accentColor, { roughness: 0.48, metalness: 0.28 }),
            teamMat, flashMat, scale: 1.0
        });
    } else {
        throw new Error(`Unknown warship turret variant: ${spec.turret.variant}`);
    }
    root.add(t.group);
    const baseZ = t.barrels.position.z;
    function applyPose(animation, frame) {
        const flashOn = animation === "fire" && frame === 0;
        for (const f of t.flashes) f.visible = flashOn;
        t.barrels.position.z = baseZ + (flashOn ? 0.14 : 0);
    }
    return { root, applyPose };
}

function buildUnccFlakFrigate(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 7.4;
    const W = spec.hullBeam || 2.35;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeWarshipHullTex(THREE, spec.hullColor || "#6C7884"), roughness: 0.58, metalness: 0.42 });
    const deckMat = stdMat(THREE, spec.deckColor || "#46505A", { roughness: 0.72, metalness: 0.24 });
    const bootMat = stdMat(THREE, spec.bootColor || "#7F3029", { roughness: 0.76, metalness: 0.18 });
    const superMat = stdMat(THREE, spec.superColor || "#9BA6AE", { roughness: 0.54, metalness: 0.32 });
    const darkSteel = stdMat(THREE, "#2B3238", { roughness: 0.52, metalness: 0.64 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.34, metalness: 0.78 });
    const boatMat = stdMat(THREE, "#E6E4DC", { roughness: 0.60, metalness: 0.10 });
    const glassMat = stdMat(THREE, "#182836", { roughness: 0.18, metalness: 0.74 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.44, metalness: 0.26 });
    const flashMat = stdMat(THREE, "#FFD452", { roughness: 0.20, metalness: 0.0, emissive: 0xff8c1a, emissiveIntensity: 2.2 });

    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.92, 0.38), { depth: 0.28, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat); lowerHull.position.y = 0.28; ship.add(lowerHull);

    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.42), { depth: 0.56, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat); mainHull.position.y = 0.80; ship.add(mainHull);

    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.90, 0.40), { depth: 0.06, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat); deck.position.y = 0.86; ship.add(deck);

    const fcGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.42, W * 0.88, 0.86), { depth: 0.24, bevelEnabled: false });
    fcGeo.rotateX(Math.PI / 2);
    const fc = new THREE.Mesh(fcGeo, superMat); fc.position.set(0, 1.06, -L * 0.16); ship.add(fc);

    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 1.35), teamMat));
        stripe.position.set(side * (W * 0.48), 0.62, -L * 0.10); ship.add(stripe);
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.78, 1.38), superMat);
    bridge.position.set(0, 1.44, -0.58); ship.add(bridge);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.10), glassMat);
    bridgeWin.position.set(0, 1.62, -1.24); ship.add(bridgeWin);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, 0.62), teamMat));
    bridgeTeam.position.set(0, 1.34, -0.58); ship.add(bridgeTeam);

    const mastGroup = new THREE.Group(); mastGroup.position.set(0, 1.82, -0.40);
    for (const mx of [-0.16, 0.16]) {
        for (const mz of [-0.14, 0.14]) {
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.42, 0.05), darkSteel);
            strut.position.set(mx * 0.78, 0.71, mz * 0.78);
            strut.rotation.z = mx < 0 ? -0.06 : 0.06; strut.rotation.x = mz < 0 ? 0.06 : -0.06;
            mastGroup.add(strut);
        }
    }
    for (const hy of [0.35, 0.75, 1.15]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.26), darkSteel);
        ring.position.y = hy; mastGroup.add(ring);
    }
    const radarDish = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.10), brassMat);
    radarDish.position.set(0, 1.48, 0); mastGroup.add(radarDish); ship.add(mastGroup);

    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.96, 10), superMat);
    funnel.scale.set(0.82, 1, 1.25); funnel.position.set(0, 1.34, 0.56); funnel.rotation.x = 0.14; ship.add(funnel);
    const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.18, 10), darkSteel);
    funnelCap.scale.set(0.82, 1, 1.25); funnelCap.position.set(0, 1.78, 0.62); funnelCap.rotation.x = 0.14; ship.add(funnelCap);
    const funnelTeam = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.20, 10), teamMat));
    funnelTeam.scale.set(0.84, 1, 1.27); funnelTeam.position.set(0, 1.42, 0.57); funnelTeam.rotation.x = 0.14; ship.add(funnelTeam);

    const aftHouse = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 1.20), superMat);
    aftHouse.position.set(0, 1.06, 1.25); ship.add(aftHouse);
    for (const side of [-1, 1]) {
        const boat = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.68, 7), boatMat);
        boat.rotation.x = Math.PI / 2; boat.position.set(side * 0.68, 1.12, 0.48); ship.add(boat);
    }

    const turretF = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.92 });
    turretF.group.position.set(0, 1.06, -2.02); ship.add(turretF.group);
    const turretA = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.88 });
    turretA.group.rotation.y = Math.PI; turretA.group.position.set(0, 0.86, 2.52); ship.add(turretA.group);
    const flakL = buildFlakTub(THREE, { hullMat: superMat, darkSteel, flashMat });
    flakL.group.position.set(-0.62, 0.88, 1.28); ship.add(flakL.group);
    const flakR = buildFlakTub(THREE, { hullMat: superMat, darkSteel, flashMat });
    flakR.group.position.set(0.62, 0.88, 1.28); ship.add(flakR.group);

    root.add(ship);
    const wake = buildWakeGroup(THREE, L, W); wake.visible = false; root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.48, 1.15); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        ship.position.set(0, 0, 0); ship.rotation.set(0, 0, 0);
        wake.visible = false; wake.scale.set(1, 1, 1); deathFx.visible = false;
        radarDish.rotation.y = phase * 0.8;
        for (const f of [...turretF.flashes, ...turretA.flashes, ...flakL.flashes, ...flakR.flashes]) f.visible = false;
        turretF.barrels.position.z = -0.26 * 0.92; turretA.barrels.position.z = -0.26 * 0.88;
        if (animation === "idle") { ship.rotation.z = alt * 0.025; ship.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.06, 1, 0.92 + phase * 0.18); ship.rotation.x = -0.02; ship.rotation.z = (frame - 1) * 0.018; }
        else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of [...turretF.flashes, ...turretA.flashes, ...flakL.flashes, ...flakR.flashes]) f.visible = flashOn;
            turretF.barrels.position.z = (-0.26 + (flashOn ? 0.08 : 0)) * 0.92;
            turretA.barrels.position.z = (-0.26 + (flashOn ? 0.08 : 0)) * 0.88;
            ship.rotation.z = flashOn ? 0.03 : 0;
        } else if (animation === "death") {
            deathFx.visible = true; ship.position.y = -0.22 - phase * 0.42;
            ship.rotation.z = 0.16 + phase * 0.28; ship.rotation.x = 0.08 + phase * 0.12;
            deathFx.scale.setScalar(0.82 + phase * 0.32);
        }
    }
    return { root, applyPose };
}

/** GB-U31: NALF Armed Freighter — rusty tramp steamer with open deck crates showing flak guns. */
function buildNalfArmedFreighter(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 7.3;
    const W = spec.hullBeam || 2.55;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeWarshipHullTex(THREE, spec.hullColor, { rusty: true }), roughness: 0.82, metalness: 0.28 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.88, metalness: 0.10 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.86, metalness: 0.14 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.78, metalness: 0.18 });
    const woodMat = stdMat(THREE, "#9A7448", { roughness: 0.92, metalness: 0.02 });
    const canvasMat = stdMat(THREE, "#C2B390", { roughness: 0.92, metalness: 0.02 });
    const darkSteel = stdMat(THREE, "#2B2826", { roughness: 0.62, metalness: 0.56 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.48, metalness: 0.22 });
    const flashMat = stdMat(THREE, "#FFD452", { roughness: 0.20, metalness: 0.0, emissive: 0xff8c1a, emissiveIntensity: 2.2 });

    // Fuller merchant tramp steamer hull
    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.94, 0.52, 1.04), { depth: 0.30, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat); lowerHull.position.y = 0.30; ship.add(lowerHull);

    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.58, 1.04), { depth: 0.64, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat); mainHull.position.y = 0.90; ship.add(mainHull);

    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.94, W * 0.88, 0.56, 1.02), { depth: 0.06, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat); deck.position.y = 0.96; ship.add(deck);

    // Side painted NALF merchant-warship banner
    for (const side of [-1, 1]) {
        const patch = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.55), teamMat));
        patch.position.set(side * (W * 0.52), 0.66, 0.45); ship.add(patch);
    }

    // Two open fold-down timber cargo crates hiding skyward flak guns (distinct Q-ship read!)
    const crateFlaps = [];
    const flakFore = buildFlakTub(THREE, { hullMat: darkSteel, darkSteel, flashMat, scale: 1.15 });
    flakFore.group.position.set(0, 0.98, -1.75); ship.add(flakFore.group);
    const flakMid = buildFlakTub(THREE, { hullMat: darkSteel, darkSteel, flashMat, scale: 1.08 });
    flakMid.group.position.set(0, 0.98, -0.35); ship.add(flakMid.group);

    for (const cz of [-1.75, -0.35]) {
        for (const side of [-1, 1]) {
            const flap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.96), woodMat);
            flap.position.set(side * 0.56, 1.16, cz);
            flap.rotation.z = side * -1.05; // fallen open outward!
            ship.add(flap);
            crateFlaps.push({ mesh: flap, side });
        }
    }

    // Cargo derrick mast & angled boom (tramp steamer silhouette)
    const derrickMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.05, 8), darkSteel);
    derrickMast.position.set(0, 1.98, -1.08); ship.add(derrickMast);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.75, 6), woodMat);
    boom.rotation.x = 0.88; boom.position.set(0.18, 1.82, -1.52); ship.add(boom);

    // Tall rusty soot-banded funnel mid-aft
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 1.48, 10), superMat);
    funnel.position.set(0, 1.86, 1.15); ship.add(funnel);
    const funnelTop = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.32, 10), darkSteel);
    funnelTop.position.set(0, 2.48, 1.15); ship.add(funnelTop);
    const funnelBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.24, 10), teamMat));
    funnelBand.position.set(0, 2.02, 1.15); ship.add(funnelBand);

    // Aft boxy merchant wheelhouse with canvas sun awning & aft flak nest
    const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.78, 1.42), superMat);
    wheelhouse.position.set(0, 1.38, 1.75); ship.add(wheelhouse);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.08, 1.56), canvasMat);
    awning.position.set(0, 1.82, 1.72); ship.add(awning);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.16, 0.56), teamMat));
    bridgeTeam.position.set(0, 1.58, 1.45); ship.add(bridgeTeam);

    const flakAft = buildFlakTub(THREE, { hullMat: woodMat, darkSteel, flashMat, scale: 1.05 });
    flakAft.group.position.set(0, 0.98, 2.86); ship.add(flakAft.group);

    // Sandbagged stern life raft
    const raft = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.52), canvasMat);
    raft.position.set(0, 1.04, 0.55); ship.add(raft);

    root.add(ship);
    const wake = buildWakeGroup(THREE, L, W); wake.visible = false; root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.52, 1.25); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        ship.position.set(0, 0, 0); ship.rotation.set(0, 0, 0);
        wake.visible = false; wake.scale.set(1, 1, 1); deathFx.visible = false;
        for (const f of [...flakFore.flashes, ...flakMid.flashes, ...flakAft.flashes]) f.visible = false;
        for (const cf of crateFlaps) cf.mesh.rotation.z = cf.side * (animation === "idle" ? -0.45 : -1.18);
        if (animation === "idle") { ship.rotation.z = alt * 0.028; ship.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.92 + phase * 0.18); ship.rotation.x = -0.02; ship.rotation.z = (frame - 1) * 0.02; }
        else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of [...flakFore.flashes, ...flakMid.flashes, ...flakAft.flashes]) f.visible = flashOn;
            ship.rotation.z = flashOn ? -0.032 : 0;
        } else if (animation === "death") {
            deathFx.visible = true; ship.position.y = -0.24 - phase * 0.44;
            ship.rotation.z = -0.18 - phase * 0.28; ship.rotation.x = 0.08 + phase * 0.12;
            deathFx.scale.setScalar(0.84 + phase * 0.30);
        }
    }
    return { root, applyPose };
}

/** GC-U29: GEC Fire-Control Frigate — sleek slate-ivory escort with radar-predicted twin 35 mm AA. */
function buildGecFireControlFrigate(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 7.5;
    const W = spec.hullBeam || 2.22;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeWarshipHullTex(THREE, spec.hullColor, { clean: true }), roughness: 0.46, metalness: 0.38 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.62, metalness: 0.28 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.56, metalness: 0.30 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.42, metalness: 0.34 });
    const darkSteel = stdMat(THREE, "#2B343B", { roughness: 0.46, metalness: 0.68 });
    const glassMat = stdMat(THREE, "#102838", { roughness: 0.14, metalness: 0.80 });
    const accentMat = stdMat(THREE, spec.accentColor, { roughness: 0.42, metalness: 0.32 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.40, metalness: 0.28 });
    const flashMat = stdMat(THREE, "#7BE0FF", { roughness: 0.18, metalness: 0.0, emissive: 0x33b5e5, emissiveIntensity: 2.0 });

    // Slim sharp clipper hull
    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.90, 0.34, 0.92), { depth: 0.26, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat); lowerHull.position.y = 0.26; ship.add(lowerHull);

    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.36, 0.92), { depth: 0.56, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat); mainHull.position.y = 0.80; ship.add(mainHull);

    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.95, W * 0.86, 0.34, 0.92), { depth: 0.05, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat); deck.position.y = 0.85; ship.add(deck);

    // Team-colour sleek hull stripe
    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 2.25), teamMat));
        stripe.position.set(side * (W * 0.45), 0.62, -0.35); ship.add(stripe);
    }

    // Streamlined stepped slate-ivory superstructure
    const superLow = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.44, 2.35), superMat);
    superLow.position.set(0, 1.07, 0.12); ship.add(superLow);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.54, 1.06), superMat);
    bridge.position.set(0, 1.54, -0.45); ship.add(bridge);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.14), glassMat);
    bridgeWin.position.set(0, 1.66, -0.94); ship.add(bridgeWin);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.14, 0.56), teamMat));
    bridgeTeam.position.set(0, 1.38, -0.45); ship.add(bridgeTeam);

    // Distinct 1950s radar director dome & rotating parabolic dish
    const directorGroup = new THREE.Group();
    directorGroup.position.set(0, 1.82, -0.38);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.46, 10), darkSteel);
    pedestal.position.y = 0.23; directorGroup.add(pedestal);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 0.12, 12), accentMat);
    dish.rotation.x = Math.PI / 2 - 0.32; dish.position.set(0, 0.60, -0.06); directorGroup.add(dish);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.32, 6), darkSteel);
    horn.rotation.x = Math.PI / 2 - 0.32; horn.position.set(0, 0.68, -0.22); directorGroup.add(horn);
    ship.add(directorGroup);

    // Twin sleek raked exhaust stacks
    for (const side of [-0.24, 0.24]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.88, 10), superMat);
        stack.position.set(side, 1.48, 0.65); stack.rotation.x = 0.26; ship.add(stack);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 10), darkSteel);
        cap.position.set(side, 1.86, 0.75); cap.rotation.x = 0.26; ship.add(cap);
    }

    // Bow anti-ship autocannon turret
    const bowTurret = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.78, elev: 0.06 });
    bowTurret.group.position.set(0, 0.86, -2.18); ship.add(bowTurret.group);

    // Elevated radar-predicted twin 35 mm skyward AA mounts
    const aaFore = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.68, elev: 0.62 });
    aaFore.group.position.set(0, 1.28, -1.05); ship.add(aaFore.group);
    const aaAft = buildTwinTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.76, elev: 0.58 });
    aaAft.group.rotation.y = Math.PI; aaAft.group.position.set(0, 1.28, 1.85); ship.add(aaAft.group);

    root.add(ship);
    const wake = buildWakeGroup(THREE, L, W); wake.visible = false; root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.44, 1.12); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        ship.position.set(0, 0, 0); ship.rotation.set(0, 0, 0);
        wake.visible = false; wake.scale.set(1, 1, 1); deathFx.visible = false;
        directorGroup.rotation.y = phase * 1.1;
        for (const f of [...bowTurret.flashes, ...aaFore.flashes, ...aaAft.flashes]) f.visible = false;
        if (animation === "idle") { ship.rotation.z = alt * 0.022; ship.position.y = alt * 0.025; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.06, 1, 0.94 + phase * 0.20); ship.rotation.x = -0.025; ship.rotation.z = (frame - 1) * 0.015; }
        else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of [...bowTurret.flashes, ...aaFore.flashes, ...aaAft.flashes]) f.visible = flashOn;
            ship.rotation.z = flashOn ? 0.025 : 0;
        } else if (animation === "death") {
            deathFx.visible = true; ship.position.y = -0.22 - phase * 0.42;
            ship.rotation.z = 0.16 + phase * 0.28; ship.rotation.x = 0.06 + phase * 0.10;
            deathFx.scale.setScalar(0.82 + phase * 0.30);
        }
    }
    return { root, applyPose };
}

/** GA-U30: UNCC Gun Cruiser (8x3) — 2 funnels, tall bridge, 3 triple-gun barbettes (separate turret sprite). */
function buildUnccGunCruiser(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 11.4;
    const W = spec.hullBeam || 3.28;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeWarshipHullTex(THREE, spec.hullColor), roughness: 0.58, metalness: 0.44 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.72, metalness: 0.24 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.76, metalness: 0.18 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.52, metalness: 0.34 });
    const darkSteel = stdMat(THREE, "#262D34", { roughness: 0.52, metalness: 0.64 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.34, metalness: 0.78 });
    const glassMat = stdMat(THREE, "#182836", { roughness: 0.18, metalness: 0.74 });
    const boatMat = stdMat(THREE, "#E6E4DC", { roughness: 0.60, metalness: 0.10 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.44, metalness: 0.26 });
    const flashMat = stdMat(THREE, "#FFD452", { roughness: 0.20, metalness: 0.0, emissive: 0xff8c1a, emissiveIntensity: 2.2 });

    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.93, 0.40), { depth: 0.34, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat); lowerHull.position.y = 0.34; ship.add(lowerHull);

    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.44), { depth: 0.66, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat); mainHull.position.y = 0.96; ship.add(mainHull);

    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.90, 0.42), { depth: 0.06, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat); deck.position.y = 1.02; ship.add(deck);

    // Broadside team stripe
    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 2.25), teamMat));
        stripe.position.set(side * (W * 0.48), 0.72, -0.55); ship.add(stripe);
    }

    // Tall armoured cruiser bridge + rangefinder wings + lattice radar mast
    const citadel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 3.85), superMat);
    citadel.position.set(0, 1.30, 0.15); ship.add(citadel);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.96, 1.56), superMat);
    bridge.position.set(0, 1.98, -1.05); ship.add(bridge);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.12), glassMat);
    bridgeWin.position.set(0, 2.22, -1.80); ship.add(bridgeWin);
    const rfWing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 0.24), darkSteel);
    rfWing.position.set(0, 2.42, -1.25); ship.add(rfWing);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.20, 0.80), teamMat));
    bridgeTeam.position.set(0, 1.84, -1.05); ship.add(bridgeTeam);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.65, 6), darkSteel);
    mast.position.set(0, 3.12, -0.82); ship.add(mast);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.10), brassMat);
    radar.position.set(0, 3.68, -0.82); ship.add(radar);

    // Two raked armoured cruiser funnels
    for (const fz of [0.15, 1.38]) {
        const fun = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 1.32, 10), superMat);
        fun.scale.set(0.85, 1, 1.32); fun.position.set(0, 2.08, fz); fun.rotation.x = 0.16; ship.add(fun);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.20, 10), darkSteel);
        cap.scale.set(0.85, 1, 1.32); cap.position.set(0, 2.66, fz + 0.09); cap.rotation.x = 0.16; ship.add(cap);
        const band = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.22, 10), teamMat));
        band.scale.set(0.87, 1, 1.34); band.position.set(0, 2.22, fz + 0.02); band.rotation.x = 0.16; ship.add(band);
    }

    // Side lifeboats & midship flak tubs
    const flashes = [];
    for (const side of [-1, 1]) {
        const boat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 7), boatMat);
        boat.rotation.x = Math.PI / 2; boat.position.set(side * 1.12, 1.48, 0.72); ship.add(boat);
        const flak = buildFlakTub(THREE, { hullMat: superMat, darkSteel, flashMat, scale: 0.92 });
        flak.group.position.set(side * 1.06, 1.56, -0.35); ship.add(flak.group);
        flashes.push(...flak.flashes);
    }

    // 3 armoured barbette rings (2 superfiring fore + 1 aft)
    const barbettePositions = [[0, 1.02, -3.72], [0, 1.34, -2.55], [0, 1.02, 3.65]];
    const turretMounts = new THREE.Group();
    for (let i = 0; i < barbettePositions.length; i++) {
        const [bx, by, bz] = barbettePositions[i];
        const b = buildBarbette(THREE, { hullMat: superMat, darkSteel, radius: 0.62, height: i === 1 ? 0.34 : 0.24 });
        b.position.set(bx, i === 1 ? 1.02 : 1.02, bz); ship.add(b);

        const mt = buildTripleTurret(THREE, { turretMat: superMat, darkSteel, teamMat, flashMat, scale: 0.92 });
        mt.group.position.set(bx, i === 1 ? 1.36 : 1.26, bz);
        if (i === 2) mt.group.rotation.y = Math.PI;
        turretMounts.add(mt.group);
        flashes.push(...mt.flashes);
    }
    turretMounts.visible = false; // Shown for cameo shot, hidden on hull sheet so <id>-turret draws independently
    ship.add(turretMounts);

    root.add(ship);
    const wake = buildWakeGroup(THREE, L, W); wake.visible = false; root.add(wake);
    const deathFx = buildDeathFx(THREE, 2.05, 1.35); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        ship.position.set(0, 0, 0); ship.rotation.set(0, 0, 0);
        wake.visible = false; wake.scale.set(1, 1, 1); deathFx.visible = false;
        radar.rotation.y = phase * 0.8;
        for (const f of flashes) f.visible = false;
        if (animation === "idle") { ship.rotation.z = alt * 0.018; ship.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.92 + phase * 0.14); ship.rotation.x = -0.015; }
        else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of flashes) f.visible = flashOn;
            ship.rotation.z = flashOn ? 0.025 : 0;
        } else if (animation === "death") {
            deathFx.visible = true; ship.position.y = -0.28 - phase * 0.48;
            ship.rotation.z = 0.14 + phase * 0.24; ship.rotation.x = 0.06 + phase * 0.10;
            deathFx.scale.setScalar(0.84 + phase * 0.28);
        }
    }
    return { root, applyPose, setTurretsVisible: (v) => { turretMounts.visible = Boolean(v); } };
}

/** GB-U32: NALF Rocket Freighter (8x3) — long rusty cargo ship with open holds full of rocket racks. */
function buildNalfRocketFreighter(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 11.2;
    const W = spec.hullBeam || 3.45;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeWarshipHullTex(THREE, spec.hullColor, { rusty: true }), roughness: 0.84, metalness: 0.26 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.88, metalness: 0.10 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.86, metalness: 0.14 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.78, metalness: 0.18 });
    const accentMat = stdMat(THREE, spec.accentColor, { roughness: 0.62, metalness: 0.28 });
    const woodMat = stdMat(THREE, "#9A7448", { roughness: 0.92, metalness: 0.02 });
    const darkSteel = stdMat(THREE, "#2B2826", { roughness: 0.62, metalness: 0.56 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.48, metalness: 0.22 });
    const flashMat = stdMat(THREE, "#FFD452", { roughness: 0.20, metalness: 0.0, emissive: 0xff8c1a, emissiveIntensity: 2.2 });

    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.94, 0.58, 1.05), { depth: 0.36, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat); lowerHull.position.y = 0.36; ship.add(lowerHull);

    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.62, 1.05), { depth: 0.74, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat); mainHull.position.y = 1.06; ship.add(mainHull);

    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.95, W * 0.90, 0.60, 1.04), { depth: 0.06, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat); deck.position.y = 1.12; ship.add(deck);

    for (const side of [-1, 1]) {
        const patch = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 2.45), teamMat));
        patch.position.set(side * (W * 0.52), 0.76, -0.35); ship.add(patch);
    }

    // Two wide open cargo holds showing angled rows of unguided rocket tubes inside!
    const holdFlashes = [];
    for (const hz of [-2.45, -0.15]) {
        const coaming = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.28, 1.95), darkSteel);
        coaming.position.set(0, 1.24, hz); ship.add(coaming);
        const holdWell = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 1.65), stdMat(THREE, "#1A1918", { roughness: 0.95, metalness: 0.1 }));
        holdWell.position.set(0, 1.34, hz); ship.add(holdWell);
        // Folded open steel hatch covers on left & right
        for (const side of [-1, 1]) {
            const lid = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 1.72), woodMat);
            lid.position.set(side * 1.22, 1.34, hz);
            lid.rotation.z = side * 0.95; ship.add(lid);
        }
        // Rows of rocket tubes peeking upward out of open hold
        for (const rx of [-0.65, -0.22, 0.22, 0.65]) {
            for (const rz of [-0.42, 0.26]) {
                const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.78, 7), accentMat);
                tube.rotation.x = 0.28; tube.position.set(rx, 1.50, hz + rz); ship.add(tube);
                const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.20, 7), superMat);
                nose.rotation.x = 0.28; nose.position.set(rx, 1.92, hz + rz - 0.12); ship.add(nose);
                const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), flashMat);
                f.position.set(rx, 2.15, hz + rz - 0.18); f.visible = false; ship.add(f);
                holdFlashes.push(f);
            }
        }
    }

    // Heavy twin cargo derricks between holds
    for (const side of [-0.88, 0.88]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.25, 8), darkSteel);
        post.position.set(side, 2.18, -1.30); ship.add(post);
    }
    const bridgeBar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.12, 0.14), darkSteel);
    bridgeBar.position.set(0, 3.16, -1.30); ship.add(bridgeBar);

    // Aft boxy freighter superstructure & smoking funnel
    const aftHouse = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.05, 1.95), superMat);
    aftHouse.position.set(0, 1.65, 2.25); ship.add(aftHouse);
    const aftTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.22, 0.78), teamMat));
    aftTeam.position.set(0, 1.88, 2.15); ship.add(aftTeam);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.62, 10), superMat);
    funnel.position.set(0, 2.45, 2.55); ship.add(funnel);
    const funnelTop = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.34, 10), darkSteel);
    funnelTop.position.set(0, 3.12, 2.55); ship.add(funnelTop);

    // Independent rocket-rack turret rings (bow & stern)
    const turretMounts = new THREE.Group();
    for (const [tz, rot] of [[-4.10, 0], [4.05, Math.PI]]) {
        const b = buildBarbette(THREE, { hullMat: darkSteel, darkSteel, radius: 0.56, height: 0.22 });
        b.position.set(0, 1.12, tz); ship.add(b);
        const mt = buildRocketRackTurret(THREE, { hullMat, darkSteel, accentMat, teamMat, flashMat, scale: 0.94 });
        mt.group.position.set(0, 1.32, tz); mt.group.rotation.y = rot;
        turretMounts.add(mt.group);
        holdFlashes.push(...mt.flashes);
    }
    turretMounts.visible = false;
    ship.add(turretMounts);

    root.add(ship);
    const wake = buildWakeGroup(THREE, L, W); wake.visible = false; root.add(wake);
    const deathFx = buildDeathFx(THREE, 2.08, 1.40); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        ship.position.set(0, 0, 0); ship.rotation.set(0, 0, 0);
        wake.visible = false; wake.scale.set(1, 1, 1); deathFx.visible = false;
        for (const f of holdFlashes) f.visible = false;
        if (animation === "idle") { ship.rotation.z = alt * 0.02; ship.position.y = alt * 0.03; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.92 + phase * 0.14); ship.rotation.x = -0.015; }
        else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of holdFlashes) f.visible = flashOn;
            ship.rotation.z = flashOn ? -0.028 : 0;
        } else if (animation === "death") {
            deathFx.visible = true; ship.position.y = -0.28 - phase * 0.48;
            ship.rotation.z = -0.15 - phase * 0.25; ship.rotation.x = 0.08 + phase * 0.12;
            deathFx.scale.setScalar(0.84 + phase * 0.28);
        }
    }
    return { root, applyPose, setTurretsVisible: (v) => { turretMounts.visible = Boolean(v); } };
}

/** GC-U30: GEC Chemical-Rocket Cruiser (8x3) — sleek high-speed hull, twin 120mm barbettes, stern chemical rockets. */
function buildGecChemicalRocketCruiser(THREE, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    const L = spec.hullLength || 11.6;
    const W = spec.hullBeam || 3.05;

    const hullMat = new THREE.MeshStandardMaterial({ map: makeWarshipHullTex(THREE, spec.hullColor, { clean: true }), roughness: 0.44, metalness: 0.40 });
    const deckMat = stdMat(THREE, spec.deckColor, { roughness: 0.60, metalness: 0.28 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.56, metalness: 0.30 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.40, metalness: 0.36 });
    const accentMat = stdMat(THREE, spec.accentColor, { roughness: 0.44, metalness: 0.28 });
    const hazardMat = stdMat(THREE, "#E6B800", { roughness: 0.50, metalness: 0.18 });
    const darkSteel = stdMat(THREE, "#283038", { roughness: 0.46, metalness: 0.68 });
    const glassMat = stdMat(THREE, "#102838", { roughness: 0.14, metalness: 0.80 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.40, metalness: 0.28 });
    const flashMat = stdMat(THREE, "#9EF2FF", { roughness: 0.18, metalness: 0.0, emissive: 0x36c2e8, emissiveIntensity: 2.1 });

    // Long razor-slim high-speed cruiser hull
    const lowerGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.96, W * 0.90, 0.34, 0.92), { depth: 0.32, bevelEnabled: false });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerGeo, bootMat); lowerHull.position.y = 0.32; ship.add(lowerHull);

    const hullGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L, W, 0.36, 0.92), { depth: 0.62, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    hullGeo.rotateX(Math.PI / 2);
    const mainHull = new THREE.Mesh(hullGeo, hullMat); mainHull.position.y = 0.90; ship.add(mainHull);

    const deckGeo = new THREE.ExtrudeGeometry(makeHullShape(THREE, L * 0.95, W * 0.86, 0.34, 0.92), { depth: 0.05, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckMat); deck.position.y = 0.95; ship.add(deck);

    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 3.20), teamMat));
        stripe.position.set(side * (W * 0.45), 0.68, -0.50); ship.add(stripe);
    }

    // Low streamlined superstructure & fire-control radar tower
    const hullSuper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 3.55), superMat);
    hullSuper.position.set(0, 1.20, -0.25); ship.add(hullSuper);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.68, 1.38), superMat);
    bridge.position.set(0, 1.76, -0.95); ship.add(bridge);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.12), glassMat);
    win.position.set(0, 1.92, -1.62); ship.add(win);
    const bridgeTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.16, 0.72), teamMat));
    bridgeTeam.position.set(0, 1.56, -0.95); ship.add(bridgeTeam);

    const radarTower = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.92, 10), darkSteel);
    radarTower.position.set(0, 2.52, -0.78); ship.add(radarTower);
    const radarDish = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.12, 12), stdMat(THREE, "#2980B9", { roughness: 0.42, metalness: 0.34 }));
    radarDish.rotation.x = Math.PI / 2 - 0.28; radarDish.position.set(0, 3.04, -0.84); ship.add(radarDish);

    // Sleek twin raked funnels
    for (const side of [-0.30, 0.30]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.06, 10), superMat);
        stack.position.set(side, 1.76, 0.55); stack.rotation.x = 0.26; ship.add(stack);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 10), darkSteel);
        cap.position.set(side, 2.22, 0.67); cap.rotation.x = 0.26; ship.add(cap);
    }

    // Stern angled rack of cylindrical volatile chemical rockets with hazard bands (iconic silhouette!)
    const rocketFlashes = [];
    const rack = new THREE.Group();
    rack.position.set(0, 1.24, 3.15);
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 2.05), darkSteel);
    rack.add(cradle);
    for (const rx of [-0.56, 0, 0.56]) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 2.25, 10), accentMat);
        body.rotation.x = 0.92; body.position.set(rx, 0.68, -0.05); rack.add(body);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.22, 10), hazardMat);
        band.rotation.x = 0.92; band.position.set(rx, 0.88, -0.32); rack.add(band);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 10), superMat);
        cone.rotation.x = -Math.PI / 2 + 0.92; cone.position.set(rx, 1.48, -1.04); rack.add(cone);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), flashMat);
        f.position.set(rx, 0.05, 0.92); f.visible = false; rack.add(f);
        rocketFlashes.push(f);
    }
    ship.add(rack);

    // 2 superfiring fore twin-120mm barbettes (+ mounted turrets for cameo)
    const turretMounts = new THREE.Group();
    for (const [tz, hy] of [[-3.85, 0.95], [-2.55, 1.28]]) {
        const b = buildBarbette(THREE, { hullMat: superMat, darkSteel, radius: 0.58, height: hy - 0.72 });
        b.position.set(0, 0.95, tz); ship.add(b);
        const mt = buildGecTwinCruiserTurret(THREE, { superMat, darkSteel, accentMat, teamMat, flashMat, scale: 0.94 });
        mt.group.position.set(0, hy, tz);
        turretMounts.add(mt.group);
        rocketFlashes.push(...mt.flashes);
    }
    turretMounts.visible = false;
    ship.add(turretMounts);

    root.add(ship);
    const wake = buildWakeGroup(THREE, L, W); wake.visible = false; root.add(wake);
    const deathFx = buildDeathFx(THREE, 1.98, 1.32); root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        ship.position.set(0, 0, 0); ship.rotation.set(0, 0, 0);
        wake.visible = false; wake.scale.set(1, 1, 1); deathFx.visible = false;
        radarDish.rotation.y = phase * 1.1;
        for (const f of rocketFlashes) f.visible = false;
        if (animation === "idle") { ship.rotation.z = alt * 0.016; ship.position.y = alt * 0.025; }
        else if (animation === "move") { wake.visible = true; wake.scale.set(1 + (frame % 2) * 0.06, 1, 0.94 + phase * 0.16); ship.rotation.x = -0.02; }
        else if (animation === "fire") {
            const flashOn = frame === 0;
            for (const f of rocketFlashes) f.visible = flashOn;
            ship.rotation.z = flashOn ? 0.022 : 0;
        } else if (animation === "death") {
            deathFx.visible = true; ship.position.y = -0.26 - phase * 0.46;
            ship.rotation.z = 0.14 + phase * 0.24; ship.rotation.x = 0.06 + phase * 0.10;
            deathFx.scale.setScalar(0.84 + phase * 0.28);
        }
    }
    return { root, applyPose, setTurretsVisible: (v) => { turretMounts.visible = Boolean(v); } };
}
