/**
 * 1947-1956 Aircraft Carrier HD PBR 3D models (GA-U33, GB-U35, GC-U33).
 *
 * `a-aircraft-carrier` ("UNCC Fleet Carrier"): Essex SCB-27C / Midway-era
 * angled-deck fleet carrier. Long riveted battleship-grey hull, red-oxide
 * boot-topping, empty dark nonskid flight deck with painted angled landing
 * strip, bow steam-catapult track, stern arresting wires & pennant number 14,
 * square starboard island superstructure with glazed bridge, lattice radar
 * mast & team-banded funnel, port/starboard 40mm flak tubs (muzzle flashes on
 * `fire`), animated deck-edge aircraft elevator (`lift`), and holed smoking
 * deck overlay (`damaged`).
 */

function stdMat(THREE, color, { roughness = 0.62, metalness = 0.38, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive,
        emissiveIntensity,
        transparent,
        opacity
    });
}

function addTeam(mesh) {
    mesh.userData = mesh.userData || {};
    mesh.userData.team = true;
    return mesh;
}

/** Riveted battleship-grey hull texture. */
function makeHullTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "rgba(18, 22, 28, 0.28)"; ctx.lineWidth = 1.5;
    for (let y = 18; y < 128; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    for (let x = 0; x < 256; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        ctx.fillStyle = "rgba(25, 30, 36, 0.28)";
        for (let y = 10; y < 128; y += 14) ctx.fillRect(x + 2, y, 2, 2);
    }
    const g = ctx.createLinearGradient(0, 84, 0, 128);
    g.addColorStop(0, "rgba(110, 58, 38, 0)");
    g.addColorStop(1, "rgba(84, 42, 28, 0.28)");
    ctx.fillStyle = g; ctx.fillRect(0, 84, 256, 44);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
    return tex;
}

/** Empty dark nonskid flight deck texture with angled landing strip, steam catapult, wires & pennant number. */
function makeFlightDeckTex(THREE, deckHex, pennant = "14") {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 1024;
    const ctx = c.getContext("2d");
    ctx.fillStyle = deckHex; ctx.fillRect(0, 0, 512, 1024);

    // Subtle steel/planking expansion lines
    ctx.strokeStyle = "rgba(22, 26, 30, 0.35)"; ctx.lineWidth = 2;
    for (let y = 0; y < 1024; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
    for (let x = 0; x < 512; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke(); }

    // Perimeter deck safety edge stripe
    ctx.strokeStyle = "rgba(232, 224, 200, 0.65)"; ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, 472, 984);

    // Angled canted landing deck stripes (port bow -> starboard stern)
    ctx.save();
    ctx.translate(230, 560);
    ctx.rotate(-0.17);
    ctx.fillStyle = "rgba(44, 50, 56, 0.55)";
    ctx.fillRect(-125, -420, 250, 840);
    // Landing lane edge lines
    ctx.strokeStyle = "rgba(240, 236, 224, 0.88)"; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-118, -420); ctx.lineTo(-118, 420);
    ctx.moveTo(118, -420); ctx.lineTo(118, 420);
    ctx.stroke();
    // Dashed centreline
    ctx.strokeStyle = "rgba(244, 212, 96, 0.92)"; ctx.lineWidth = 8;
    ctx.setLineDash([42, 34]);
    ctx.beginPath(); ctx.moveTo(0, -390); ctx.lineTo(0, 390); ctx.stroke();
    ctx.setLineDash([]);
    // Arresting wires across stern half
    ctx.strokeStyle = "rgba(24, 28, 32, 0.90)"; ctx.lineWidth = 5;
    for (const wy of [150, 205, 260, 315]) {
        ctx.beginPath(); ctx.moveTo(-112, wy); ctx.lineTo(112, wy); ctx.stroke();
    }
    ctx.restore();

    // Forward bow steam catapult slot (two crisp rails)
    ctx.strokeStyle = "rgba(18, 20, 24, 0.92)"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(212, 36); ctx.lineTo(212, 410); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(318, 42); ctx.lineTo(318, 405); ctx.stroke();
    ctx.strokeStyle = "rgba(230, 226, 212, 0.55)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(200, 42); ctx.lineTo(200, 405); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(330, 42); ctx.lineTo(330, 405); ctx.stroke();

    // Bold fictional white pennant number at bow
    ctx.fillStyle = "rgba(244, 242, 234, 0.92)";
    ctx.font = "bold 96px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pennant, 265, 165);

    // Subtle stern foul line & parking bay crosses
    ctx.strokeStyle = "rgba(235, 230, 215, 0.42)"; ctx.lineWidth = 4;
    for (const [bx, by] of [[150, 320], [360, 360], [150, 560], [150, 760], [340, 760]]) {
        ctx.beginPath();
        ctx.moveTo(bx - 16, by); ctx.lineTo(bx + 16, by);
        ctx.moveTo(bx, by - 16); ctx.lineTo(bx, by + 16);
        ctx.stroke();
    }

    return new THREE.CanvasTexture(c);
}

/** Hull geometry oriented with sharp raked bow at -Z and transom stern at +Z. */
function createCarrierHullGeometry(THREE, length, beam, height) {
    const halfL = length / 2;
    const halfB = beam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, -halfL);
    shape.bezierCurveTo(halfB * 0.44, -halfL * 0.85, halfB * 0.94, -halfL * 0.58, halfB, -halfL * 0.28);
    shape.lineTo(halfB, halfL * 0.86);
    shape.lineTo(halfB * 0.72, halfL);
    shape.lineTo(-halfB * 0.72, halfL);
    shape.lineTo(-halfB, halfL * 0.86);
    shape.lineTo(-halfB, -halfL * 0.28);
    shape.bezierCurveTo(-halfB * 0.94, -halfL * 0.58, -halfB * 0.44, -halfL * 0.85, 0, -halfL);

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 2,
        curveSegments: 16
    });
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    return geom;
}

/** Angled-deck overhang shape (flared bow + port-side canted landing sponson). */
function createFlightDeckGeometry(THREE, length, deckBeam) {
    const halfL = length / 2;
    const halfW = deckBeam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-halfW * 0.42, -halfL * 0.96);
    shape.lineTo(halfW * 0.42, -halfL * 0.96);
    shape.lineTo(halfW * 0.72, -halfL * 0.54);
    shape.lineTo(halfW * 0.76, halfL * 0.86);
    shape.lineTo(halfW * 0.62, halfL * 0.96);
    shape.lineTo(-halfW * 0.68, halfL * 0.96);
    // Port-side angled deck overhang!
    shape.lineTo(-halfW * 1.02, halfL * 0.22);
    shape.lineTo(-halfW * 0.96, -halfL * 0.34);
    shape.lineTo(-halfW * 0.62, -halfL * 0.68);
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    // Normalize UVs cleanly to [0..1] over the deck footprint so the painted deck texture aligns!
    const pos = geom.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) + halfW) / (halfW * 2);
        uv[i * 2 + 1] = 1 - (pos.getZ(i) + halfL) / (halfL * 2);
    }
    geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geom;
}

export function buildCarrier(THREE, spec) {
    if (spec.variant === "nalf-merchant") return buildNalfMerchantCarrier(THREE, spec);
    if (spec.variant === "gec-turboprop") return buildGecTurbopropCarrier(THREE, spec);
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const L = spec.hullLength || 14.4;
    const B = spec.hullBeam || 3.4;
    const DB = spec.deckBeam || 4.3;
    const halfL = L / 2;
    const halfB = B / 2;

    const hullTex = makeHullTex(THREE, spec.hullColor);
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.56, metalness: 0.44 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.72, metalness: 0.18 });
    const deckTex = makeFlightDeckTex(THREE, spec.deckColor, spec.pennantNumber || "14");
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.76, metalness: 0.24 });
    const darkSteel = stdMat(THREE, "#2B323A", { roughness: 0.52, metalness: 0.62 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.54, metalness: 0.24 });
    const glassMat = stdMat(THREE, "#1C2E3C", { roughness: 0.22, metalness: 0.70 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.36, metalness: 0.76 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.45, metalness: 0.25 });
    const flashMat = stdMat(THREE, "#FFE078", { roughness: 0.3, metalness: 0.0, emissive: 0xffaa22, emissiveIntensity: 2.2, transparent: true, opacity: 0.92 });
    const softWakeMat = stdMat(THREE, "#D8EEF7", { roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.56 });
    const faintWakeMat = stdMat(THREE, "#BFE2F0", { roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34 });

    // ---- 1. Boot-topping + riveted steel hull ----
    const boot = new THREE.Mesh(createCarrierHullGeometry(THREE, L * 0.985, B * 0.96, 0.30), bootMat);
    boot.position.y = -0.04;
    hullGroup.add(boot);

    const hull = new THREE.Mesh(createCarrierHullGeometry(THREE, L, B, 1.38), hullMat);
    hull.position.y = 0.22;
    hullGroup.add(hull);

    // Hangar-bay side shadow openings & hull team stripes
    for (const sx of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, L * 0.44), teamMat));
        stripe.position.set(sx * (halfB + 0.03), 1.05, 0);
        hullGroup.add(stripe);
        for (const hz of [-2.4, 0.8, 3.6]) {
            const bay = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 1.35), darkSteel);
            bay.position.set(sx * (halfB + 0.01), 0.92, hz);
            hullGroup.add(bay);
        }
    }

    // ---- 2. Empty angled-deck flight deck ----
    const flightDeck = new THREE.Mesh(createFlightDeckGeometry(THREE, L * 1.02, DB), deckMat);
    flightDeck.position.y = 1.60;
    hullGroup.add(flightDeck);

    // Bow pennant
    const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 8), darkSteel);
    jack.position.set(0, 2.08, -halfL * 0.96);
    hullGroup.add(jack);
    const pennant = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.72), teamMat));
    pennant.position.set(0, 2.38, -halfL * 0.91);
    hullGroup.add(pennant);

    // ---- 3. Animated starboard deck-edge aircraft elevator (`lift`) ----
    const elevator = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.85), stdMat(THREE, "#505963", { roughness: 0.65, metalness: 0.45 }));
    elevator.position.set(DB * 0.40, 1.69, 2.65);
    hullGroup.add(elevator);

    // ---- 4. Square starboard island superstructure, mast, radar & funnel ----
    const islandZ = -0.35;
    const islandX = DB * 0.28;
    const islandBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.05, 3.15), superMat);
    islandBase.position.set(islandX, 2.26, islandZ);
    hullGroup.add(islandBase);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 1.55), superMat);
    bridge.position.set(islandX, 3.04, islandZ - 0.55);
    hullGroup.add(bridge);

    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.20, 1.32), glassMat);
    bridgeWin.position.set(islandX, 3.14, islandZ - 0.58);
    hullGroup.add(bridgeWin);

    // Island team band
    const islandBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.20, 0.88), teamMat));
    islandBand.position.set(islandX, 2.86, islandZ - 0.55);
    hullGroup.add(islandBand);

    // Raked exhaust funnel with team band + soot cap
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 1.25, 12), stdMat(THREE, "#BFC6CC", { roughness: 0.48, metalness: 0.34 }));
    funnel.scale.set(0.75, 1, 1.25);
    funnel.rotation.x = 0.12;
    funnel.position.set(islandX, 3.25, islandZ + 0.72);
    hullGroup.add(funnel);
    const funnelBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.42, 12), teamMat));
    funnelBand.scale.set(0.78, 1, 1.28);
    funnelBand.rotation.x = 0.12;
    funnelBand.position.set(islandX, 3.38, islandZ + 0.74);
    hullGroup.add(funnelBand);
    const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.26, 12), darkSteel);
    funnelCap.scale.set(0.76, 1, 1.26);
    funnelCap.rotation.x = 0.12;
    funnelCap.position.set(islandX, 3.88, islandZ + 0.80);
    hullGroup.add(funnelCap);

    // Tripod mast + radar scanner dish
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 1.95, 8), darkSteel);
    mast.position.set(islandX, 4.18, islandZ - 0.52);
    hullGroup.add(mast);
    const yard = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.06), darkSteel);
    yard.position.set(islandX, 4.55, islandZ - 0.52);
    hullGroup.add(yard);
    const dish = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.22, 0.10), brassMat);
    dish.position.set(islandX, 5.10, islandZ - 0.52);
    hullGroup.add(dish);

    // ---- 5. Deck-edge flak tubs + muzzle flashes (`fire`) ----
    const flashGroup = new THREE.Group();
    const tubPositions = [
        [-DB * 0.44, 1.56, -4.6],
        [DB * 0.38, 1.56, -4.6],
        [-DB * 0.50, 1.56, 3.9],
        [DB * 0.42, 1.56, 4.8]
    ];
    for (const [tx, ty, tz] of tubPositions) {
        const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.26, 10), hullMat);
        tub.position.set(tx, ty, tz);
        hullGroup.add(tub);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.48, 6), darkSteel);
        barrel.rotation.x = Math.PI / 3;
        barrel.position.set(tx, ty + 0.24, tz - 0.10);
        hullGroup.add(barrel);

        const flash = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 5), flashMat);
        flash.position.set(tx, ty + 0.42, tz - 0.24);
        flashGroup.add(flash);
    }
    flashGroup.visible = false;
    hullGroup.add(flashGroup);

    // ---- 6. Holed, scorched & smoking flight deck overlay (`damaged`) ----
    const damageGroup = new THREE.Group();
    const craterRim = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.04, 0.10, 12), stdMat(THREE, "#22201E", { roughness: 0.95, metalness: 0.05 }));
    craterRim.position.set(-0.35, 1.73, -0.55);
    damageGroup.add(craterRim);
    const craterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 10), stdMat(THREE, "#100E0C", { roughness: 0.98, metalness: 0.0 }));
    craterCore.position.set(-0.35, 1.74, -0.55);
    damageGroup.add(craterCore);
    for (let i = 0; i < 4; i++) {
        const dSmoke = new THREE.Mesh(
            new THREE.SphereGeometry(0.34 + i * 0.15, 8, 6),
            stdMat(THREE, "#2B2C2E", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.72 - i * 0.13 })
        );
        dSmoke.position.set(-0.35 + i * 0.12, 2.25 + i * 0.48, -0.55 + i * 0.16);
        damageGroup.add(dSmoke);
    }
    damageGroup.visible = false;
    hullGroup.add(damageGroup);

    // ---- 7. Soft foaming bow wave + prop wash + V-wake ribbons (`move`) ----
    const wakeGroup = new THREE.Group();
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 2.4), softWakeMat);
    bowL.position.set(-1.05, 0.05, -halfL * 0.74);
    bowL.rotation.y = 0.42;
    wakeGroup.add(bowL);
    const bowR = bowL.clone();
    bowR.position.x = 1.05;
    bowR.rotation.y = -0.42;
    wakeGroup.add(bowR);
    const wash = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.18, 2.3, 10), faintWakeMat);
    wash.rotation.x = Math.PI / 2;
    wash.scale.set(1.0, 1.0, 0.08);
    wash.position.set(0, 0.04, halfL + 1.0);
    wakeGroup.add(wash);
    for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 2.1), softWakeMat);
        rib.position.set(sx * 0.90, 0.05, halfL + 0.85);
        rib.rotation.y = sx * 0.24;
        wakeGroup.add(rib);
    }
    wakeGroup.visible = false;
    root.add(wakeGroup);

    // ---- 8. Death smoke plume ----
    const deathSmoke = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.44 + i * 0.16, 8, 6),
            stdMat(THREE, "#252628", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.76 - i * 0.13 })
        );
        puff.position.set(islandX + i * 0.10, 3.65 + i * 0.50, islandZ + 0.5 + i * 0.18);
        deathSmoke.add(puff);
    }
    deathSmoke.visible = false;
    hullGroup.add(deathSmoke);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        elevator.position.y = 1.69;
        flashGroup.visible = false;
        damageGroup.visible = false;
        wakeGroup.visible = false;
        deathSmoke.visible = false;

        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.022;
            hullGroup.position.y = alt * 0.018;
        } else if (animation === "move") {
            wakeGroup.visible = true;
            wakeGroup.scale.set(1 + phase * 0.09, 1, 0.92 + phase * 0.16);
            hullGroup.rotation.x = -0.014;
            hullGroup.rotation.z = alt * 0.015;
        } else if (animation === "fire") {
            flashGroup.visible = frame === 0;
            hullGroup.rotation.z = alt * 0.018;
        } else if (animation === "lift") {
            // Frame 0 flush with flight deck, Frame 1 lowered halfway into hangar bay
            elevator.position.y = frame === 0 ? 1.69 : 0.96;
        } else if (animation === "damaged") {
            damageGroup.visible = true;
            damageGroup.scale.setScalar(0.95 + alt * 0.06);
            hullGroup.rotation.z = 0.055;
            hullGroup.position.y = -0.14;
        } else if (animation === "death") {
            deathSmoke.visible = true;
            damageGroup.visible = true;
            hullGroup.rotation.z = 0.12 + phase * 0.34;
            hullGroup.rotation.x = 0.08 + phase * 0.22;
            hullGroup.position.y = -0.22 - phase * 0.95;
        }
    }

    return { root, applyPose };
}

/** Patched rusty grain-ship hull texture. */
function makeGrainHullTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "rgba(24, 16, 14, 0.38)"; ctx.lineWidth = 1.6;
    for (let y = 16; y < 128; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    for (let x = 0; x < 256; x += 28) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        ctx.fillStyle = "rgba(26, 18, 14, 0.32)";
        for (let y = 10; y < 128; y += 14) ctx.fillRect(x + 2, y, 2, 2);
    }
    const patches = [[24, 24, 38, 22, "#4B443E"], [104, 48, 40, 26, "#7B442D"], [192, 22, 32, 24, "#5E5852"], [148, 72, 34, 20, "#6E3A24"]];
    for (const [px, py, pw, ph, col] of patches) {
        ctx.fillStyle = col; ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = "rgba(18, 12, 10, 0.52)"; ctx.strokeRect(px, py, pw, ph);
    }
    for (let i = 0; i < 10; i++) {
        const sx = (i * 27 + 9) % 256;
        const g = ctx.createLinearGradient(sx, 12, sx, 118);
        g.addColorStop(0, "rgba(130, 58, 28, 0.42)");
        g.addColorStop(1, "rgba(84, 36, 18, 0.04)");
        ctx.fillStyle = g; ctx.fillRect(sx, 12, 5 + (i % 3) * 3, 90);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
    return tex;
}

/** Planked wooden flight deck laid over grain-ship holds (straight deck, NOT angled!). */
function makePlankFlightDeckTex(THREE, deckHex, pennant = "07") {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 1024;
    const ctx = c.getContext("2d");
    ctx.fillStyle = deckHex; ctx.fillRect(0, 0, 512, 1024);

    // Individual weathered wooden planks running fore-aft
    for (let x = 0; x < 512; x += 14) {
        const shade = ((x * 29) % 21) - 10;
        ctx.fillStyle = shade > 0 ? `rgba(205,176,134,${shade * 0.015})` : `rgba(40,26,16,${-shade * 0.022})`;
        ctx.fillRect(x, 0, 13, 1024);
        ctx.strokeStyle = "rgba(30, 18, 10, 0.42)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke();
    }
    // Cross plank seams
    ctx.strokeStyle = "rgba(32, 20, 12, 0.34)"; ctx.lineWidth = 2;
    for (let y = 0; y < 1024; y += 52) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }

    // Faded straight centreline (merchant escort carrier style, 1940s/50s conversion)
    ctx.strokeStyle = "rgba(232, 224, 196, 0.78)"; ctx.lineWidth = 8;
    ctx.setLineDash([48, 38]);
    ctx.beginPath(); ctx.moveTo(232, 60); ctx.lineTo(232, 960); ctx.stroke();
    ctx.setLineDash([]);

    // Simple side edge stripes
    ctx.strokeStyle = "rgba(224, 198, 140, 0.56)"; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(28, 32); ctx.lineTo(28, 992);
    ctx.moveTo(484, 32); ctx.lineTo(484, 992);
    ctx.stroke();

    // Arresting wires across stern
    ctx.strokeStyle = "rgba(26, 20, 18, 0.88)"; ctx.lineWidth = 6;
    for (const wy of [660, 725, 790, 855]) {
        ctx.beginPath(); ctx.moveTo(44, wy); ctx.lineTo(468, wy); ctx.stroke();
    }

    // Stencilled number at bow
    ctx.fillStyle = "rgba(238, 228, 200, 0.85)";
    ctx.font = "bold 92px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pennant, 232, 165);

    // Painted trainer parking circles (4 spots)
    ctx.strokeStyle = "rgba(232, 212, 152, 0.55)"; ctx.lineWidth = 4;
    for (const [bx, by] of [[156, 330], [322, 460], [156, 610], [296, 760]]) {
        ctx.beginPath(); ctx.arc(bx, by, 26, 0, Math.PI * 2); ctx.stroke();
    }
    return new THREE.CanvasTexture(c);
}

/** Straight rectangular plank flight deck overhanging the converted grain ship. */
function createStraightDeckGeometry(THREE, length, deckBeam) {
    const halfL = length / 2;
    const halfW = deckBeam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-halfW * 0.72, -halfL * 0.94);
    shape.lineTo(halfW * 0.72, -halfL * 0.94);
    shape.lineTo(halfW * 0.88, -halfL * 0.68);
    shape.lineTo(halfW * 0.88, halfL * 0.88);
    shape.lineTo(halfW * 0.78, halfL * 0.96);
    shape.lineTo(-halfW * 0.78, halfL * 0.96);
    shape.lineTo(-halfW * 0.88, halfL * 0.88);
    shape.lineTo(-halfW * 0.88, -halfL * 0.68);
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    const pos = geom.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) + halfW) / (halfW * 2);
        uv[i * 2 + 1] = 1 - (pos.getZ(i) + halfL) / (halfL * 2);
    }
    geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geom;
}

/**
 * `b-aircraft-carrier` ("NALF Merchant Carrier"):
 * Old riveted grain ship with patched rust plating, visible girder stanchions
 * carrying a straight planked wooden flight deck, heavy rope safety nets,
 * tiny starboard side bridge shack with crooked stovepipe funnel, sandbagged
 * light flak tubs, cable lift, and splintered smoking damaged deck.
 */
function buildNalfMerchantCarrier(THREE, spec) {
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const L = spec.hullLength || 14.2;
    const B = spec.hullBeam || 3.7;
    const DB = spec.deckBeam || 4.1;
    const halfL = L / 2;
    const halfB = B / 2;

    const hullTex = makeGrainHullTex(THREE, spec.hullColor);
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.78, metalness: 0.36 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.86, metalness: 0.14 });
    const deckTex = makePlankFlightDeckTex(THREE, spec.deckColor, spec.pennantNumber || "07");
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.88, metalness: 0.08 });
    const rustSteel = stdMat(THREE, "#3F2E24", { roughness: 0.82, metalness: 0.48 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.76, metalness: 0.16 });
    const ropeMat = stdMat(THREE, "#9A835E", { roughness: 0.96, metalness: 0.02 });
    const sandbagMat = stdMat(THREE, "#A89876", { roughness: 0.94, metalness: 0.02 });
    const glassMat = stdMat(THREE, "#222E34", { roughness: 0.28, metalness: 0.56 });
    const teamMat = stdMat(THREE, 0xe0522c, { roughness: 0.52, metalness: 0.20 });
    const flashMat = stdMat(THREE, "#FFE078", { roughness: 0.3, metalness: 0.0, emissive: 0xffaa22, emissiveIntensity: 2.2, transparent: true, opacity: 0.92 });
    const softWakeMat = stdMat(THREE, "#D8EEF7", { roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.56 });
    const faintWakeMat = stdMat(THREE, "#BFE2F0", { roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34 });

    // ---- 1. Fuller merchant grain-ship hull + dark boot ----
    const boot = new THREE.Mesh(createCarrierHullGeometry(THREE, L * 0.985, B * 0.96, 0.30), bootMat);
    boot.position.y = -0.04;
    hullGroup.add(boot);

    const hull = new THREE.Mesh(createCarrierHullGeometry(THREE, L, B, 1.18), hullMat);
    hull.position.y = 0.20;
    hullGroup.add(hull);

    // Visible steel girder stanchions supporting the improvised plank deck above hull!
    for (let i = 0; i < 8; i++) {
        const gz = -halfL * 0.68 + i * (L * 0.095);
        for (const sx of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), rustSteel);
            post.position.set(sx * (halfB * 0.88), 1.48, gz);
            hullGroup.add(post);
        }
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 1.25), teamMat));
        if (i === 2 || i === 5) {
            stripe.position.set(halfB + 0.02, 0.94, gz);
            hullGroup.add(stripe);
            const stripeL = stripe.clone();
            stripeL.position.x = -(halfB + 0.02);
            hullGroup.add(stripeL);
        }
    }

    // ---- 2. Straight planked wooden flight deck + rope safety nets along sides ----
    const flightDeck = new THREE.Mesh(createStraightDeckGeometry(THREE, L * 0.98, DB), deckMat);
    flightDeck.position.y = 1.66;
    hullGroup.add(flightDeck);

    // Rope/hemp safety net outriggers along port & starboard edges
    for (const sx of [-1, 1]) {
        const netRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, L * 0.72), ropeMat);
        netRail.position.set(sx * (DB * 0.48), 1.62, 0.1);
        netRail.rotation.z = sx * 0.18;
        hullGroup.add(netRail);
        for (let i = 0; i < 6; i++) {
            const nz = -halfL * 0.56 + i * (L * 0.112);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.08), rustSteel);
            arm.position.set(sx * (DB * 0.46), 1.62, nz);
            hullGroup.add(arm);
        }
    }

    // Bow pennant
    const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 8), rustSteel);
    jack.position.set(0, 2.12, -halfL * 0.95);
    hullGroup.add(jack);
    const pennant = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.72), teamMat));
    pennant.position.set(0, 2.42, -halfL * 0.90);
    hullGroup.add(pennant);

    // ---- 3. Timber/steel cable aircraft lift (`lift` animation) ----
    const elevator = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.56), stdMat(THREE, "#6E5840", { roughness: 0.84, metalness: 0.20 }));
    elevator.position.set(-0.08, 1.75, 2.15);
    hullGroup.add(elevator);

    // ---- 4. TINY starboard side bridge shack + crooked stovepipe funnel ----
    const shackZ = -0.85;
    const shackX = DB * 0.34;
    const shack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 1.85), superMat);
    shack.position.set(shackX, 2.24, shackZ);
    hullGroup.add(shack);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 1.35), rustSteel);
    roof.position.set(shackX, 2.74, shackZ - 0.15);
    hullGroup.add(roof);

    const shackWin = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.18, 0.76), glassMat);
    shackWin.position.set(shackX, 2.52, shackZ - 0.32);
    hullGroup.add(shackWin);

    const shackBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.20, 0.95), teamMat));
    shackBand.position.set(shackX, 2.16, shackZ - 0.12);
    hullGroup.add(shackBand);

    // Crooked stovepipe funnel bolted behind the tiny bridge shack
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.35, 10), stdMat(THREE, "#4E4642", { roughness: 0.80, metalness: 0.44 }));
    pipe.position.set(shackX, 3.04, shackZ + 0.62);
    pipe.rotation.x = 0.08;
    hullGroup.add(pipe);
    const pipeBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.21, 0.32, 10), teamMat));
    pipeBand.position.set(shackX, 3.16, shackZ + 0.63);
    pipeBand.rotation.x = 0.08;
    hullGroup.add(pipeBand);

    // Stub pole mast with crossbar
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.48, 8), rustSteel);
    mast.position.set(shackX, 3.44, shackZ - 0.34);
    hullGroup.add(mast);
    const yard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.06), rustSteel);
    yard.position.set(shackX, 3.84, shackZ - 0.34);
    hullGroup.add(yard);

    // ---- 5. Sandbagged flak tubs + muzzle flashes (`fire`) ----
    const flashGroup = new THREE.Group();
    const tubPositions = [
        [-DB * 0.44, 1.62, -4.4],
        [DB * 0.42, 1.62, -4.4],
        [-DB * 0.44, 1.62, 4.4],
        [DB * 0.42, 1.62, 4.4]
    ];
    for (const [tx, ty, tz] of tubPositions) {
        const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.26, 9), sandbagMat);
        tub.position.set(tx, ty, tz);
        hullGroup.add(tub);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.46, 6), rustSteel);
        barrel.rotation.x = Math.PI / 3;
        barrel.position.set(tx, ty + 0.24, tz - 0.10);
        hullGroup.add(barrel);
        const flash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), flashMat);
        flash.position.set(tx, ty + 0.42, tz - 0.24);
        flashGroup.add(flash);
    }
    flashGroup.visible = false;
    hullGroup.add(flashGroup);

    // ---- 6. Splintered holed wooden deck & smoke (`damaged`) ----
    const damageGroup = new THREE.Group();
    const holeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.98, 0.10, 11), stdMat(THREE, "#2B201A", { roughness: 0.95, metalness: 0.04 }));
    holeRim.position.set(-0.28, 1.79, -0.45);
    damageGroup.add(holeRim);
    const holeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.12, 9), stdMat(THREE, "#0E0C0A", { roughness: 0.98, metalness: 0.0 }));
    holeCore.position.set(-0.28, 1.80, -0.45);
    damageGroup.add(holeCore);
    for (let i = 0; i < 4; i++) {
        const dSmoke = new THREE.Mesh(
            new THREE.SphereGeometry(0.32 + i * 0.14, 8, 6),
            stdMat(THREE, "#2D2927", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.72 - i * 0.13 })
        );
        dSmoke.position.set(-0.28 + i * 0.10, 2.28 + i * 0.46, -0.45 + i * 0.14);
        damageGroup.add(dSmoke);
    }
    damageGroup.visible = false;
    hullGroup.add(damageGroup);

    // ---- 7. Soft foaming bow wave + prop wash + V-wake (`move`) ----
    const wakeGroup = new THREE.Group();
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 2.3), softWakeMat);
    bowL.position.set(-1.08, 0.05, -halfL * 0.74);
    bowL.rotation.y = 0.42;
    wakeGroup.add(bowL);
    const bowR = bowL.clone();
    bowR.position.x = 1.08;
    bowR.rotation.y = -0.42;
    wakeGroup.add(bowR);
    const wash = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 1.16, 2.2, 10), faintWakeMat);
    wash.rotation.x = Math.PI / 2;
    wash.scale.set(1.0, 1.0, 0.08);
    wash.position.set(0, 0.04, halfL + 0.96);
    wakeGroup.add(wash);
    for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 2.0), softWakeMat);
        rib.position.set(sx * 0.88, 0.05, halfL + 0.82);
        rib.rotation.y = sx * 0.24;
        wakeGroup.add(rib);
    }
    wakeGroup.visible = false;
    root.add(wakeGroup);

    const deathSmoke = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.42 + i * 0.15, 8, 6),
            stdMat(THREE, "#252321", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.76 - i * 0.13 })
        );
        puff.position.set(shackX + i * 0.08, 3.45 + i * 0.48, shackZ + 0.3 + i * 0.16);
        deathSmoke.add(puff);
    }
    deathSmoke.visible = false;
    hullGroup.add(deathSmoke);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        elevator.position.y = 1.75;
        flashGroup.visible = false;
        damageGroup.visible = false;
        wakeGroup.visible = false;
        deathSmoke.visible = false;

        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.025;
            hullGroup.position.y = alt * 0.018;
        } else if (animation === "move") {
            wakeGroup.visible = true;
            wakeGroup.scale.set(1 + phase * 0.09, 1, 0.92 + phase * 0.16);
            hullGroup.rotation.x = -0.015;
            hullGroup.rotation.z = alt * 0.018;
        } else if (animation === "fire") {
            flashGroup.visible = frame === 0;
            hullGroup.rotation.z = alt * 0.020;
        } else if (animation === "lift") {
            elevator.position.y = frame === 0 ? 1.75 : 1.02;
        } else if (animation === "damaged") {
            damageGroup.visible = true;
            damageGroup.scale.setScalar(0.95 + alt * 0.06);
            hullGroup.rotation.z = -0.055;
            hullGroup.position.y = -0.14;
        } else if (animation === "death") {
            deathSmoke.visible = true;
            damageGroup.visible = true;
            hullGroup.rotation.z = -0.12 - phase * 0.34;
            hullGroup.rotation.x = 0.08 + phase * 0.22;
            hullGroup.position.y = -0.22 - phase * 0.92;
        }
    }

    return { root, applyPose };
}

/** Crisp Swiss-engineered slate-ivory carrier hull texture (no rust or patches). */
function makeGecCarrierHullTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#EDE9DD"; ctx.fillRect(0, 0, 256, 18);
    ctx.fillStyle = "#2C5E72"; ctx.fillRect(0, 18, 256, 6);
    ctx.strokeStyle = "rgba(22, 28, 34, 0.22)"; ctx.lineWidth = 1.2;
    for (let y = 42; y < 128; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    for (let x = 0; x < 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, 128); ctx.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
    return tex;
}

/** Clean slate-steel flight deck with Swiss precision markings for 4 turboprop strike planes. */
function makeGecFlightDeckTex(THREE, deckHex, pennant = "03") {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 1024;
    const ctx = c.getContext("2d");
    ctx.fillStyle = deckHex; ctx.fillRect(0, 0, 512, 1024);

    // Subtle steel expansion plate grid
    ctx.strokeStyle = "rgba(218, 224, 230, 0.14)"; ctx.lineWidth = 1.5;
    for (let y = 0; y < 1024; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
    for (let x = 0; x < 512; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke(); }

    // Crisp ivory perimeter line
    ctx.strokeStyle = "rgba(242, 240, 232, 0.85)"; ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, 464, 976);

    // Clean straight-tapered recovery strip (slight offset away from starboard island)
    ctx.fillStyle = "rgba(42, 50, 58, 0.72)";
    ctx.fillRect(112, 48, 250, 928);
    ctx.strokeStyle = "rgba(242, 240, 232, 0.90)"; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(116, 48); ctx.lineTo(116, 976);
    ctx.moveTo(358, 48); ctx.lineTo(358, 976);
    ctx.stroke();

    // Precision cyan-teal dashed centreline
    ctx.strokeStyle = "rgba(116, 206, 212, 0.92)"; ctx.lineWidth = 7;
    ctx.setLineDash([36, 28]);
    ctx.beginPath(); ctx.moveTo(237, 68); ctx.lineTo(237, 956); ctx.stroke();
    ctx.setLineDash([]);

    // Arresting wires
    ctx.strokeStyle = "rgba(18, 24, 28, 0.92)"; ctx.lineWidth = 5;
    for (const wy of [650, 710, 770, 830]) {
        ctx.beginPath(); ctx.moveTo(124, wy); ctx.lineTo(350, wy); ctx.stroke();
    }

    // Swiss pennant number
    ctx.fillStyle = "rgba(242, 240, 232, 0.94)";
    ctx.font = "bold 92px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pennant, 237, 168);

    // 4 neat turboprop parking squares
    ctx.strokeStyle = "rgba(200, 164, 78, 0.72)"; ctx.lineWidth = 4;
    for (const [bx, by] of [[168, 340], [308, 460], [168, 600], [300, 750]]) {
        ctx.strokeRect(bx - 24, by - 24, 48, 48);
    }
    return new THREE.CanvasTexture(c);
}

/** Trim tapered steel flight deck (shorter and cleaner than Essex/grain-ship). */
function createGecDeckGeometry(THREE, length, deckBeam) {
    const halfL = length / 2;
    const halfW = deckBeam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-halfW * 0.56, -halfL * 0.95);
    shape.lineTo(halfW * 0.56, -halfL * 0.95);
    shape.lineTo(halfW * 0.80, -halfL * 0.62);
    shape.lineTo(halfW * 0.82, halfL * 0.84);
    shape.lineTo(halfW * 0.68, halfL * 0.96);
    shape.lineTo(-halfW * 0.74, halfL * 0.96);
    shape.lineTo(-halfW * 0.86, halfL * 0.82);
    shape.lineTo(-halfW * 0.86, -halfL * 0.58);
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    const pos = geom.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) + halfW) / (halfW * 2);
        uv[i * 2 + 1] = 1 - (pos.getZ(i) + halfL) / (halfL * 2);
    }
    geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geom;
}

/**
 * `c-aircraft-carrier` ("GEC Turboprop Carrier"):
 * Short, trim slate-ivory Swiss carrier with clean steel flight deck, sleek
 * glazed starboard control room, single slim raked funnel, brass lattice radar
 * mast, flush steel lift, and enclosed twin-flak turrets.
 */
function buildGecTurbopropCarrier(THREE, spec) {
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const L = spec.hullLength || 13.6;
    const B = spec.hullBeam || 3.3;
    const DB = spec.deckBeam || 4.1;
    const halfL = L / 2;
    const halfB = B / 2;

    const hullTex = makeGecCarrierHullTex(THREE, spec.hullColor);
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.44, metalness: 0.38 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.62, metalness: 0.16 });
    const deckTex = makeGecFlightDeckTex(THREE, spec.deckColor, spec.pennantNumber || "03");
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.56, metalness: 0.32 });
    const ivoryMat = stdMat(THREE, spec.superColor, { roughness: 0.42, metalness: 0.14 });
    const slateTrim = stdMat(THREE, "#2B3742", { roughness: 0.46, metalness: 0.56 });
    const railMat = stdMat(THREE, "#9AA6B2", { roughness: 0.36, metalness: 0.68 });
    const brassMat = stdMat(THREE, "#C8A44E", { roughness: 0.32, metalness: 0.80 });
    const glassMat = stdMat(THREE, "#183446", { roughness: 0.16, metalness: 0.78 });
    const teamMat = stdMat(THREE, 0x0f766e, { roughness: 0.42, metalness: 0.22 });
    const flashMat = stdMat(THREE, "#FFE078", { roughness: 0.3, metalness: 0.0, emissive: 0xffaa22, emissiveIntensity: 2.2, transparent: true, opacity: 0.92 });
    const softWakeMat = stdMat(THREE, "#D8EEF7", { roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.56 });
    const faintWakeMat = stdMat(THREE, "#BFE2F0", { roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34 });

    // ---- 1. Trim slate-ivory hull + boot ----
    const boot = new THREE.Mesh(createCarrierHullGeometry(THREE, L * 0.985, B * 0.96, 0.28), bootMat);
    boot.position.y = -0.04;
    hullGroup.add(boot);

    const hull = new THREE.Mesh(createCarrierHullGeometry(THREE, L, B, 1.32), hullMat);
    hull.position.y = 0.20;
    hullGroup.add(hull);

    // Neat hangar-deck shutters & team sheer stripes
    for (const sx of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, L * 0.42), teamMat));
        stripe.position.set(sx * (halfB + 0.02), 1.00, 0);
        hullGroup.add(stripe);
        for (const hz of [-2.2, 1.4]) {
            const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.45), slateTrim);
            shutter.position.set(sx * (halfB + 0.01), 0.90, hz);
            hullGroup.add(shutter);
        }
    }

    // ---- 2. Clean steel flight deck ----
    const flightDeck = new THREE.Mesh(createGecDeckGeometry(THREE, L * 1.01, DB), deckMat);
    flightDeck.position.y = 1.54;
    hullGroup.add(flightDeck);

    // Bow pennant
    const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 8), railMat);
    jack.position.set(0, 2.02, -halfL * 0.94);
    hullGroup.add(jack);
    const pennant = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.72), teamMat));
    pennant.position.set(0, 2.34, -halfL * 0.89);
    hullGroup.add(pennant);

    // ---- 3. Flush steel centre-aft aircraft elevator (`lift`) ----
    const elevator = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 1.62), stdMat(THREE, "#566370", { roughness: 0.48, metalness: 0.52 }));
    elevator.position.set(-0.08, 1.63, 2.18);
    hullGroup.add(elevator);

    // ---- 4. Sleek glazed starboard control room, radar mast & slim funnel ----
    const ctrlZ = -0.35;
    const ctrlX = DB * 0.28;
    const ctrlBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 2.85), ivoryMat);
    ctrlBase.position.set(ctrlX, 2.14, ctrlZ);
    hullGroup.add(ctrlBase);

    // Wide panoramic glazed observation / flight-control cabin
    const ctrlCab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.56, 1.48), ivoryMat);
    ctrlCab.position.set(ctrlX, 2.88, ctrlZ - 0.52);
    hullGroup.add(ctrlCab);
    const ctrlGlass = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.28, 1.24), glassMat);
    ctrlGlass.position.set(ctrlX, 2.94, ctrlZ - 0.54);
    hullGroup.add(ctrlGlass);
    const ctrlTrim = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 1.52), brassMat);
    ctrlTrim.position.set(ctrlX, 3.18, ctrlZ - 0.52);
    hullGroup.add(ctrlTrim);

    const ctrlBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 1.15), teamMat));
    ctrlBand.position.set(ctrlX, 2.50, ctrlZ - 0.50);
    hullGroup.add(ctrlBand);

    // Single slim raked ivory funnel
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.38, 14), ivoryMat);
    funnel.scale.set(0.66, 1, 1.30);
    funnel.rotation.x = 0.16;
    funnel.position.set(ctrlX, 3.14, ctrlZ + 0.72);
    hullGroup.add(funnel);
    const funnelBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.36, 14), teamMat));
    funnelBand.scale.set(0.69, 1, 1.33);
    funnelBand.rotation.x = 0.16;
    funnelBand.position.set(ctrlX, 3.28, ctrlZ + 0.74);
    hullGroup.add(funnelBand);
    const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.22, 14), slateTrim);
    funnelCap.scale.set(0.67, 1, 1.31);
    funnelCap.rotation.x = 0.16;
    funnelCap.position.set(ctrlX, 3.80, ctrlZ + 0.82);
    hullGroup.add(funnelCap);

    // Tall precision lattice radar mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 2.02, 8), railMat);
    mast.position.set(ctrlX, 4.18, ctrlZ - 0.48);
    hullGroup.add(mast);
    const mastCross = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.06), railMat);
    mastCross.position.set(ctrlX, 4.58, ctrlZ - 0.48);
    hullGroup.add(mastCross);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.10), brassMat);
    radar.position.set(ctrlX, 5.14, ctrlZ - 0.48);
    hullGroup.add(radar);

    // ---- 5. Enclosed twin-flak turrets (`fire`) ----
    const flashGroup = new THREE.Group();
    const tubPositions = [
        [-DB * 0.42, 1.54, -4.1],
        [DB * 0.38, 1.54, -4.1],
        [-DB * 0.44, 1.54, 4.0],
        [DB * 0.40, 1.54, 4.0]
    ];
    for (const [tx, ty, tz] of tubPositions) {
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.28, 10), ivoryMat);
        dome.position.set(tx, ty, tz);
        hullGroup.add(dome);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.48, 6), slateTrim);
        barrel.rotation.x = Math.PI / 3;
        barrel.position.set(tx, ty + 0.22, tz - 0.10);
        hullGroup.add(barrel);
        const flash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), flashMat);
        flash.position.set(tx, ty + 0.40, tz - 0.24);
        flashGroup.add(flash);
    }
    flashGroup.visible = false;
    hullGroup.add(flashGroup);

    // ---- 6. Damaged deck crater & smoke (`damaged`) ----
    const damageGroup = new THREE.Group();
    const holeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.94, 0.10, 12), stdMat(THREE, "#222426", { roughness: 0.94, metalness: 0.06 }));
    holeRim.position.set(-0.30, 1.67, -0.50);
    damageGroup.add(holeRim);
    const holeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.12, 10), stdMat(THREE, "#101214", { roughness: 0.98, metalness: 0.0 }));
    holeCore.position.set(-0.30, 1.68, -0.50);
    damageGroup.add(holeCore);
    for (let i = 0; i < 4; i++) {
        const dSmoke = new THREE.Mesh(
            new THREE.SphereGeometry(0.32 + i * 0.14, 8, 6),
            stdMat(THREE, "#2C2E30", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.72 - i * 0.13 })
        );
        dSmoke.position.set(-0.30 + i * 0.10, 2.20 + i * 0.46, -0.50 + i * 0.14);
        damageGroup.add(dSmoke);
    }
    damageGroup.visible = false;
    hullGroup.add(damageGroup);

    // ---- 7. Soft foaming wake (`move`) ----
    const wakeGroup = new THREE.Group();
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 2.3), softWakeMat);
    bowL.position.set(-1.02, 0.05, -halfL * 0.74);
    bowL.rotation.y = 0.40;
    wakeGroup.add(bowL);
    const bowR = bowL.clone();
    bowR.position.x = 1.02;
    bowR.rotation.y = -0.40;
    wakeGroup.add(bowR);
    const wash = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.12, 2.2, 10), faintWakeMat);
    wash.rotation.x = Math.PI / 2;
    wash.scale.set(1.0, 1.0, 0.08);
    wash.position.set(0, 0.04, halfL + 0.94);
    wakeGroup.add(wash);
    for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 2.0), softWakeMat);
        rib.position.set(sx * 0.84, 0.05, halfL + 0.80);
        rib.rotation.y = sx * 0.22;
        wakeGroup.add(rib);
    }
    wakeGroup.visible = false;
    root.add(wakeGroup);

    const deathSmoke = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.42 + i * 0.15, 8, 6),
            stdMat(THREE, "#252628", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.76 - i * 0.13 })
        );
        puff.position.set(ctrlX + i * 0.08, 3.60 + i * 0.48, ctrlZ + 0.4 + i * 0.16);
        deathSmoke.add(puff);
    }
    deathSmoke.visible = false;
    hullGroup.add(deathSmoke);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        elevator.position.y = 1.63;
        flashGroup.visible = false;
        damageGroup.visible = false;
        wakeGroup.visible = false;
        deathSmoke.visible = false;

        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.020;
            hullGroup.position.y = alt * 0.016;
        } else if (animation === "move") {
            wakeGroup.visible = true;
            wakeGroup.scale.set(1 + phase * 0.09, 1, 0.92 + phase * 0.15);
            hullGroup.rotation.x = -0.014;
            hullGroup.rotation.z = alt * 0.014;
        } else if (animation === "fire") {
            flashGroup.visible = frame === 0;
            hullGroup.rotation.z = alt * 0.016;
        } else if (animation === "lift") {
            elevator.position.y = frame === 0 ? 1.63 : 0.92;
        } else if (animation === "damaged") {
            damageGroup.visible = true;
            damageGroup.scale.setScalar(0.95 + alt * 0.06);
            hullGroup.rotation.z = 0.050;
            hullGroup.position.y = -0.13;
        } else if (animation === "death") {
            deathSmoke.visible = true;
            damageGroup.visible = true;
            hullGroup.rotation.z = 0.12 + phase * 0.32;
            hullGroup.rotation.x = 0.08 + phase * 0.20;
            hullGroup.position.y = -0.20 - phase * 0.90;
        }
    }

    return { root, applyPose };
}
