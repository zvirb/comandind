/**
 * 1947-1956 Amphibious Offshore Craft HD PBR 3D models (GA-U26, GB-U27, GB-U28, GC-U25, GC-U26).
 *
 * `a-tanker-barge` ("UNCC Amphibious Tanker"): 1952 BARC-style giant riveted
 * olive-grey steel amphibious lighter on four man-high treaded rubber wheels
 * (NO hover skirts!), bow ramp, forward open-sided steel wheelhouse with canvas
 * sun canopy, two riveted horizontal crude-oil pressure tanks midships with
 * visible empty/full brass-glass sight gauges, rear steel cradle carrying 4
 * spherical pressurized helium bottles, and an articulated side hose manifold.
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

/** Riveted olive-drab steel lighter texture with welded seams & rust wash. */
function makeLighterHullTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "rgba(20, 24, 18, 0.32)"; ctx.lineWidth = 1.6;
    for (let y = 20; y < 128; y += 24) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        ctx.fillStyle = "rgba(22, 26, 20, 0.34)";
        for (let y = 10; y < 128; y += 14) ctx.fillRect(x + 2, y, 2.5, 2.5);
    }
    const g = ctx.createLinearGradient(0, 82, 0, 128);
    g.addColorStop(0, "rgba(70, 52, 32, 0)");
    g.addColorStop(1, "rgba(64, 44, 24, 0.32)");
    ctx.fillStyle = g; ctx.fillRect(0, 82, 256, 46);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
}

/** Giant 1952 BARC-style man-high treaded rubber amphibious wheel. */
function buildBigWheel(THREE, { tyreMat, hubMat, boltMat }) {
    const g = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.48, 16), tyreMat);
    tyre.rotation.z = Math.PI / 2;
    g.add(tyre);
    // Heavy lug treads around perimeter
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const lug = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.08, 0.14), tyreMat);
        lug.position.set(0, Math.sin(a) * 0.77, Math.cos(a) * 0.77);
        lug.rotation.x = -a;
        g.add(lug);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.52, 10), hubMat);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 8), boltMat);
    cap.rotation.z = Math.PI / 2;
    g.add(cap);
    return g;
}

export function buildOffshoreCraft(THREE, spec) {
    if (spec.variant === "uncc-amphibious-tanker") return buildUnccAmphibiousTanker(THREE, spec);
    throw new Error(`Unknown offshore craft variant: ${spec.variant}`);
}

function buildUnccAmphibiousTanker(THREE, spec) {
    const root = new THREE.Group();
    const craft = new THREE.Group();
    const L = spec.hullLength || 5.8;
    const W = spec.hullBeam || 3.1;

    const hullTex = makeLighterHullTex(THREE, spec.hullColor || "#636B5E");
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.66, metalness: 0.34 });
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

    // Sight-gauge liquid indicator materials (empty = pale glass, full = glowing amber/cyan)
    const oilEmptyMat = stdMat(THREE, "#3E4A4E", { roughness: 0.30, metalness: 0.20 });
    const oilFullMat = stdMat(THREE, "#D98A2B", { roughness: 0.28, metalness: 0.10, emissive: 0xc26e12, emissiveIntensity: 0.65 });
    const heEmptyMat = stdMat(THREE, "#4A545C", { roughness: 0.30, metalness: 0.20 });
    const heFullMat = stdMat(THREE, "#5ED6F0", { roughness: 0.25, metalness: 0.08, emissive: 0x30a8c8, emissiveIntensity: 0.85 });

    // Tapered BARC lighter hull body (bow at -Z, stern at +Z)
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.92, L * 0.82), hullMat);
    hull.position.set(0, 0.92, 0.10);
    craft.add(hull);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.34, L * 0.76), lowerMat);
    belly.position.set(0, 0.36, 0.10);
    craft.add(belly);

    // Sloped boat prow & bow ramp (-Z)
    const prow = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.92, 1.05), hullMat);
    prow.position.set(0, 0.98, -L * 0.43);
    prow.rotation.x = 0.28;
    craft.add(prow);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.12, 0.85), darkSteel);
    ramp.position.set(0, 1.24, -L * 0.50);
    ramp.rotation.x = 1.18;
    craft.add(ramp);

    // Non-slip steel cargo deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.08, L * 0.80), deckMat);
    deck.position.set(0, 1.40, 0.12);
    craft.add(deck);

    // Team-colour hull stripes port & starboard
    for (const side of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 1.95), teamMat));
        stripe.position.set(side * (W * 0.43), 1.08, -0.35);
        craft.add(stripe);
    }

    // Four man-high treaded rubber wheels (2 per side, outside hull sponsons)
    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.25, 1.35]) {
            const w = buildBigWheel(THREE, { tyreMat, hubMat: hullMat, boltMat: brassMat });
            w.position.set(side * (W * 0.47), 0.78, wz);
            craft.add(w);
            wheels.push(w);
        }
        // Heavy mudguard/fender lip above wheels
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 3.85), lowerMat);
        fender.position.set(side * (W * 0.46), 1.50, 0.05);
        craft.add(fender);
    }

    // Forward open-sided boxy wheelhouse with canvas sun-canopy roof
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 1.15), hullMat);
    cab.position.set(0, 1.74, -1.68);
    craft.add(cab);
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 0.08), glassMat);
    cabWin.position.set(0, 1.88, -2.24);
    craft.add(cabWin);
    for (const px of [-0.66, 0.66]) {
        for (const pz of [-2.18, -1.16]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), darkSteel);
            post.position.set(px, 2.28, pz);
            craft.add(post);
        }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.10, 1.28), canvasMat);
    canopy.position.set(0, 2.58, -1.68);
    craft.add(canopy);
    const cabTeam = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.46), teamMat));
    cabTeam.position.set(0, 2.66, -1.68);
    craft.add(cabTeam);

    // Two large riveted horizontal crude-oil pressure tanks midships + sight gauges
    const oilGauges = [];
    for (const tx of [-0.62, 0.62]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.95, 14), tankMat);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(tx, 1.92, -0.05);
        craft.add(tank);
        for (const endZ of [-1.02, 0.92]) {
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), tankMat);
            cap.scale.set(1, 1, 0.45);
            cap.position.set(tx, 1.92, endZ);
            craft.add(cap);
        }
        // Riveted saddle straps
        for (const sz of [-0.55, 0.45]) {
            const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.12, 14), darkSteel);
            strap.rotation.x = Math.PI / 2;
            strap.position.set(tx, 1.92, sz);
            craft.add(strap);
        }
        // Visible brass/glass sight gauge tube on tank crown
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.92), oilFullMat);
        gauge.position.set(tx, 2.40, -0.05);
        craft.add(gauge);
        oilGauges.push(gauge);
    }

    // Rear cradle with 4 spherical pressurized helium bottles + level indicator ring
    const heGauges = [];
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 1.38), darkSteel);
    cradle.position.set(0, 1.54, 1.88);
    craft.add(cradle);
    for (const [sx, sz] of [[-0.56, 1.56], [0.56, 1.56], [-0.56, 2.20], [0.56, 2.20]]) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), sphereMat);
        sp.position.set(sx, 2.02, sz);
        craft.add(sp);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.16, 8), brassMat);
        valve.position.set(sx, 2.48, sz);
        craft.add(valve);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 6, 14), heFullMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(sx, 2.02, sz);
        craft.add(band);
        heGauges.push(band);
    }

    // Articulated side hose/manifold arm for `load` / `unload`
    const hoseArm = new THREE.Group();
    hoseArm.position.set(W * 0.42, 1.65, -0.15);
    const armPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 8), brassMat);
    armPipe.rotation.z = Math.PI / 2;
    armPipe.position.set(0.55, 0.08, 0);
    hoseArm.add(armPipe);
    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), darkSteel);
    nozzle.position.set(1.12, -0.06, 0);
    hoseArm.add(nozzle);
    hoseArm.visible = false;
    craft.add(hoseArm);

    root.add(craft);

    // Move bow wave / wake foam
    const wake = new THREE.Group();
    const foamMat = stdMat(THREE, "#EAF6FF", { roughness: 0.35, metalness: 0, transparent: true, opacity: 0.72 });
    const softMat = stdMat(THREE, "#DCEEFF", { roughness: 0.42, metalness: 0, transparent: true, opacity: 0.48 });
    for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.25), foamMat);
        bow.position.set(side * (W * 0.38), 0.10, -L * 0.36);
        bow.rotation.y = side * -0.24;
        wake.add(bow);
        const stern = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 1.10), softMat);
        stern.position.set(side * (W * 0.24), 0.08, L * 0.56);
        stern.rotation.y = side * 0.10;
        wake.add(stern);
    }
    wake.visible = false;
    root.add(wake);

    // Death smoke & splash ring
    const deathFx = new THREE.Group();
    const splash = new THREE.Mesh(
        new THREE.TorusGeometry(1.70, 0.12, 6, 18),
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
        p.position.set(i * 0.20 - 0.16, 1.65 + i * 0.44, 0.12 * i);
        deathFx.add(p);
    }
    deathFx.visible = false;
    root.add(deathFx);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;

        craft.position.set(0, 0, 0);
        craft.rotation.set(0, 0, 0);
        wake.visible = false;
        hoseArm.visible = false;
        deathFx.visible = false;
        for (const w of wheels) w.rotation.x = 0;

        // Default full vs empty gauge presentation
        const isFull = !(animation === "idle" && frame === 0) && !(animation === "unload" && frame === 1);
        for (const g of oilGauges) g.material = isFull ? oilFullMat : oilEmptyMat;
        for (const h of heGauges) h.material = isFull ? heFullMat : heEmptyMat;

        if (animation === "idle") {
            craft.rotation.z = alt * 0.02;
            craft.position.y = alt * 0.03;
        } else if (animation === "move") {
            wake.visible = true;
            wake.scale.set(1 + (frame % 2) * 0.05, 1, 0.94 + phase * 0.16);
            craft.rotation.x = -0.02;
            for (const w of wheels) w.rotation.x = frame * 0.75;
        } else if (animation === "load") {
            hoseArm.visible = true;
            hoseArm.rotation.z = frame === 0 ? 0.14 : -0.04;
        } else if (animation === "unload") {
            hoseArm.visible = true;
            hoseArm.rotation.z = frame === 0 ? -0.06 : 0.16;
        } else if (animation === "death") {
            deathFx.visible = true;
            craft.position.y = -0.25 - phase * 0.35;
            craft.rotation.z = 0.14 + phase * 0.24;
            craft.rotation.x = 0.06 + phase * 0.10;
            deathFx.scale.setScalar(0.84 + phase * 0.28);
        }
    }

    return { root, applyPose };
}
