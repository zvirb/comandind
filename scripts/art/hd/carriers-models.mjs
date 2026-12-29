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
