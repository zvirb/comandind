/**
 * 1947-1956 Container Ship HD PBR 3D models (GA-U36, GB-U38, GC-U36).
 *
 * `a-container-ship` ("UNCC Converted Tanker") is modeled on the April 1956
 * Ideal X (T2-SE-A1 wartime tanker): long riveted battleship-grey hull, red
 * oxide boot-topping, raised flat steel spar deck supported on stanchions over
 * visible deck pipelines (deck left EMPTY with painted bay grid markings for
 * GV87 containers), midships wheelhouse bridge connected by a catwalk to the
 * aft engine room & tall raked funnel, articulated cargo derrick crane, and
 * team-coloured funnel band / bridge wing stripes / bow pennant.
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

/** Generate a canvas texture with riveted steel plating and subtle rust streaks. */
function makeHullPlateTexture(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 128);

    // Subtle horizontal plate seams & vertical weld lines
    ctx.strokeStyle = "rgba(18, 22, 28, 0.28)";
    ctx.lineWidth = 1.5;
    for (let y = 16; y < 128; y += 22) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        // Rivet row
        ctx.fillStyle = "rgba(25, 30, 36, 0.30)";
        for (let y = 12; y < 128; y += 14) {
            ctx.fillRect(x + 2, y, 2, 2);
        }
    }
    // Slight salt-spray / rust patina near lower edge
    const g = ctx.createLinearGradient(0, 80, 0, 128);
    g.addColorStop(0, "rgba(120, 62, 42, 0)");
    g.addColorStop(1, "rgba(92, 46, 30, 0.28)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 80, 256, 48);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
}

/** Generate a canvas texture for the EMPTY steel spar deck with painted box bay markings. */
function makeSparDeckTexture(THREE, deckHex, rows = 6, cols = 3) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = deckHex;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle steel plate grid
    ctx.strokeStyle = "rgba(20, 24, 28, 0.32)";
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 512; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
    }

    // Painted white & muted-amber container bay outlines (empty deck ready for GV87 boxes)
    const padX = 22;
    const padY = 26;
    const cellW = (256 - padX * 2) / cols;
    const cellH = (512 - padY * 2) / rows;
    for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
            const x = padX + col * cellW + 5;
            const y = padY + r * cellH + 5;
            const w = cellW - 10;
            const h = cellH - 10;
            ctx.strokeStyle = "rgba(232, 224, 198, 0.82)";
            ctx.lineWidth = 2.5;
            ctx.strokeRect(x, y, w, h);

            // Corner twist-lock / lashing eyes
            ctx.fillStyle = "rgba(220, 178, 72, 0.90)";
            ctx.fillRect(x - 1, y - 1, 5, 5);
            ctx.fillRect(x + w - 4, y - 1, 5, 5);
            ctx.fillRect(x - 1, y + h - 4, 5, 5);
            ctx.fillRect(x + w - 4, y + h - 4, 5, 5);

            // Diagonal cross hatching hint inside bay
            ctx.strokeStyle = "rgba(232, 224, 198, 0.22)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + w - 4, y + h - 4);
            ctx.moveTo(x + w - 4, y + 4); ctx.lineTo(x + 4, y + h - 4);
            ctx.stroke();
        }
    }

    const tex = new THREE.CanvasTexture(c);
    return tex;
}

/** Build a classic flared tanker hull profile along Z (-halfL = bow, +halfL = stern). */
function createTankerHullGeometry(THREE, length, beam, height) {
    const halfL = length / 2;
    const halfB = beam / 2;
    const shape = new THREE.Shape();
    // Bow tip (-y in 2D shape maps to -z when extruded and rotated)
    shape.moveTo(0, -halfL);
    shape.bezierCurveTo(halfB * 0.45, -halfL * 0.86, halfB * 0.92, -halfL * 0.62, halfB, -halfL * 0.36);
    shape.lineTo(halfB, halfL * 0.68);
    shape.bezierCurveTo(halfB * 0.96, halfL * 0.90, halfB * 0.56, halfL * 0.99, 0, halfL);
    shape.bezierCurveTo(-halfB * 0.56, halfL * 0.99, -halfB * 0.96, halfL * 0.90, -halfB, halfL * 0.68);
    shape.lineTo(-halfB, -halfL * 0.36);
    shape.bezierCurveTo(-halfB * 0.92, -halfL * 0.62, -halfB * 0.45, -halfL * 0.86, 0, -halfL);

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
        curveSegments: 16
    });
    // rotateX(-PI/2) maps 2D -y to +z, so follow with rotateY(PI) to keep the sharp bow at -z!
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    return geom;
}

export function buildContainerShip(THREE, spec) {
    if (spec.variant === "nalf-freighter") return buildNalfFreighter(THREE, spec);
    if (spec.variant === "gec-liner") return buildGecBoxLiner(THREE, spec);
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const L = spec.hullLength || 16.0;
    const B = spec.hullBeam || 3.9;
    const halfL = L / 2;
    const halfB = B / 2;

    const plateTex = makeHullPlateTexture(THREE, spec.hullColor);
    const hullMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.58, metalness: 0.44 });
    const hullLowerMat = stdMat(THREE, spec.bootColor, { roughness: 0.72, metalness: 0.18 });
    const mainDeckMat = stdMat(THREE, spec.deckColor, { roughness: 0.74, metalness: 0.32 });
    const sparTex = makeSparDeckTexture(THREE, "#3F4852", spec.containerSlots?.rows || 6, spec.containerSlots?.cols || 3);
    const sparDeckMat = new THREE.MeshStandardMaterial({ map: sparTex, roughness: 0.68, metalness: 0.36 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.58, metalness: 0.18 });
    const darkSteel = stdMat(THREE, "#2B323A", { roughness: 0.54, metalness: 0.62 });
    const pipeMat = stdMat(THREE, "#8B939A", { roughness: 0.42, metalness: 0.72 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.36, metalness: 0.78 });
    const canvasMat = stdMat(THREE, "#CBC2AA", { roughness: 0.90, metalness: 0.04 });
    const lifeboatMat = stdMat(THREE, "#ECECE6", { roughness: 0.55, metalness: 0.12 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.45, metalness: 0.25 });
    const glassMat = stdMat(THREE, "#1C2E3C", { roughness: 0.22, metalness: 0.68 });
    const foamMat = stdMat(THREE, "#EAF6FC", { roughness: 0.85, metalness: 0.0, transparent: true, opacity: 0.82 });
    const smokeMat = stdMat(THREE, "#2A2B2E", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.78 });

    // ---- 1. Boot-topping lower hull + main riveted hull ----
    const boot = new THREE.Mesh(createTankerHullGeometry(THREE, L * 0.985, B * 0.96, 0.32), hullLowerMat);
    boot.position.y = -0.04;
    hullGroup.add(boot);

    const upperHull = new THREE.Mesh(createTankerHullGeometry(THREE, L, B, 0.88), hullMat);
    upperHull.position.y = 0.24;
    hullGroup.add(upperHull);

    // Flat top deck plating
    const topDeck = new THREE.Mesh(createTankerHullGeometry(THREE, L * 0.97, B * 0.92, 0.08), mainDeckMat);
    topDeck.position.y = 1.12;
    hullGroup.add(topDeck);

    // Raised forecastle at bow (-Z)
    const focsle = new THREE.Mesh(createTankerHullGeometry(THREE, L * 0.22, B * 0.93, 0.58), hullMat);
    focsle.position.set(0, 1.14, -halfL * 0.78);
    hullGroup.add(focsle);

    // Bow team pennant & windlass anchors
    const pennant = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.88), teamMat));
    pennant.position.set(0, 2.55, -halfL * 0.91);
    hullGroup.add(pennant);
    const jackstaff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 8), darkSteel);
    jackstaff.position.set(0, 2.24, -halfL * 0.96);
    hullGroup.add(jackstaff);

    // Hawsepipes & anchor chains
    for (const sx of [-1, 1]) {
        const winch = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.58), darkSteel);
        winch.position.set(sx * 0.52, 1.88, -halfL * 0.79);
        hullGroup.add(winch);
        const anchor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.22), darkSteel);
        anchor.position.set(sx * (halfB * 0.55), 0.78, -halfL * 0.83);
        hullGroup.add(anchor);
    }

    // Team hull sheer stripes on both flanks
    for (const sx of [-1, 1]) {
        const flankStripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.20, L * 0.46), teamMat));
        flankStripe.position.set(sx * (halfB + 0.02), 0.92, -halfL * 0.14);
        hullGroup.add(flankStripe);
    }

    // ---- 2. Tanker pipelines underneath the raised spar deck (visible wartime conversion!) ----
    for (const px of [-1.05, -0.52, 0.0, 0.52, 1.05]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, L * 0.58, 8), pipeMat);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(px, 1.28, -halfL * 0.16);
        hullGroup.add(pipe);
    }
    // Steel stanchions carrying the raised spar deck above the pipes
    for (let i = 0; i < 9; i++) {
        const z = -halfL * 0.58 + (i / 8) * (L * 0.42);
        for (const sx of [-halfB * 0.78, 0, halfB * 0.78]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), darkSteel);
            post.position.set(sx, 1.32, z);
            hullGroup.add(post);
        }
    }

    // ---- 3. EMPTY elevated flat steel spar deck for containers (marked grid!) ----
    const sparLen = L * 0.54;
    const sparWid = B * 0.88;
    const sparDeck = new THREE.Mesh(new THREE.BoxGeometry(sparWid, 0.16, sparLen), sparDeckMat);
    sparDeck.position.set(0, 1.54, -halfL * 0.16);
    hullGroup.add(sparDeck);

    // Side coaming rails around spar deck
    for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, sparLen), darkSteel);
        rail.position.set(sx * (sparWid / 2 - 0.04), 1.66, -halfL * 0.16);
        hullGroup.add(rail);
    }

    // ---- 4. Classic T2-SE-A1 Midships wheelhouse bridge ----
    const bridgeZ = -halfL * 0.14;
    const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(B * 0.78, 0.85, 1.65), superMat);
    bridgeBase.position.set(0, 2.02, bridgeZ);
    hullGroup.add(bridgeBase);

    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(B * 0.94, 0.52, 1.15), superMat);
    bridgeDeck.position.set(0, 2.70, bridgeZ);
    hullGroup.add(bridgeDeck);

    // Wheelhouse windows strip (dark glass)
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 0.22, 0.08), glassMat);
    winFront.position.set(0, 2.78, bridgeZ - 0.58);
    hullGroup.add(winFront);
    const winSideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 0.90), glassMat);
    winSideL.position.set(-B * 0.47, 2.78, bridgeZ);
    hullGroup.add(winSideL);
    const winSideR = winSideL.clone();
    winSideR.position.x = B * 0.47;
    hullGroup.add(winSideR);

    // Team-coloured bridge wing bands & canvas dodgers
    for (const sx of [-1, 1]) {
        const wingStripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.82), teamMat));
        wingStripe.position.set(sx * (B * 0.49), 2.50, bridgeZ);
        hullGroup.add(wingStripe);
        const dodger = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.52), canvasMat);
        dodger.position.set(sx * (B * 0.45), 3.04, bridgeZ);
        hullGroup.add(dodger);
    }

    // Mast, crosstrees & 1950s radar scanner
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1.85, 8), darkSteel);
    mast.position.set(0, 3.82, bridgeZ + 0.05);
    hullGroup.add(mast);
    const yardarm = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.06), darkSteel);
    yardarm.position.set(0, 4.18, bridgeZ + 0.05);
    hullGroup.add(yardarm);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.12), brassMat);
    radar.position.set(0, 4.74, bridgeZ + 0.05);
    hullGroup.add(radar);

    // Elevated steel catwalk linking midships bridge to aft superstructure
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.10, halfL * 0.62), darkSteel);
    catwalk.position.set(0, 1.98, halfL * 0.22);
    hullGroup.add(catwalk);

    // ---- 5. Aft engine-room superstructure, lifeboats & tall raked funnel ----
    const aftZ = halfL * 0.62;
    const aftHouse = new THREE.Mesh(new THREE.BoxGeometry(B * 0.84, 1.15, 2.75), superMat);
    aftHouse.position.set(0, 1.72, aftZ);
    hullGroup.add(aftHouse);

    const aftUpper = new THREE.Mesh(new THREE.BoxGeometry(B * 0.66, 0.72, 1.85), superMat);
    aftUpper.position.set(0, 2.65, aftZ + 0.08);
    hullGroup.add(aftUpper);

    // Aft cabin windows
    const aftWin = new THREE.Mesh(new THREE.BoxGeometry(B * 0.62, 0.18, 0.08), glassMat);
    aftWin.position.set(0, 2.70, aftZ - 0.84);
    hullGroup.add(aftWin);

    // Lifeboats on davits (both flanks)
    for (const sx of [-1, 1]) {
        const boat = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.68, 6, 8), lifeboatMat);
        boat.rotation.x = Math.PI / 2;
        boat.position.set(sx * (B * 0.44), 2.38, aftZ + 0.05);
        hullGroup.add(boat);
    }

    // Tall raked tanker funnel with wide team band + black soot cap
    const funnelGroup = new THREE.Group();
    funnelGroup.position.set(0, 3.05, aftZ + 0.34);
    funnelGroup.rotation.x = 0.14;
    const funnelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 1.55, 14), stdMat(THREE, "#C2C8CE", { roughness: 0.48, metalness: 0.32 }));
    funnelBody.scale.set(0.76, 1, 1.18);
    funnelBody.position.y = 0.62;
    funnelGroup.add(funnelBody);

    const funnelBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.54, 14), teamMat));
    funnelBand.scale.set(0.79, 1, 1.21);
    funnelBand.position.y = 0.72;
    funnelGroup.add(funnelBand);

    const funnelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.43, 0.34, 14), darkSteel);
    funnelCap.scale.set(0.77, 1, 1.19);
    funnelCap.position.y = 1.38;
    funnelGroup.add(funnelCap);
    hullGroup.add(funnelGroup);

    // ---- 6. Articulated deck derrick crane (swings during `load` animation!) ----
    const cranePivot = new THREE.Group();
    cranePivot.position.set(-0.95, 1.62, -halfL * 0.44);
    const cranePost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.65, 10), darkSteel);
    cranePost.position.y = 0.82;
    cranePivot.add(cranePost);
    const boomGroup = new THREE.Group();
    boomGroup.position.y = 1.15;
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.85), stdMat(THREE, "#B89036", { roughness: 0.52, metalness: 0.48 }));
    boom.position.set(0, 0.55, 1.18);
    boom.rotation.x = -0.44;
    boomGroup.add(boom);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 6), darkSteel);
    cable.position.set(0, 0.52, 2.40);
    boomGroup.add(cable);
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.10, 0.45), darkSteel);
    spreader.position.set(0, -0.06, 2.40);
    boomGroup.add(spreader);
    cranePivot.add(boomGroup);
    hullGroup.add(cranePivot);

    // Lashing crew silhouettes (visible during `load`)
    const crewGroup = new THREE.Group();
    const crewMat = stdMat(THREE, "#E07A28", { roughness: 0.72, metalness: 0.05 });
    const helmetMat = stdMat(THREE, "#F4F4EE", { roughness: 0.45, metalness: 0.1 });
    for (const [cx, cz] of [[0.85, -halfL * 0.40], [-0.72, -halfL * 0.30], [0.78, halfL * 0.08]]) {
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.34, 8), crewMat);
        torso.position.set(cx, 1.78, cz);
        crewGroup.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), helmetMat);
        head.position.set(cx, 2.02, cz);
        crewGroup.add(head);
    }
    crewGroup.visible = false;
    hullGroup.add(crewGroup);

    // ---- 7. Soft foaming bow wave & tapered twin stern wake (move) ----
    const wakeGroup = new THREE.Group();
    const softWakeMat = stdMat(THREE, "#D8EEF7", { roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.56 });
    const faintWakeMat = stdMat(THREE, "#BFE2F0", { roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34 });
    const bowWaveL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 2.5), softWakeMat);
    bowWaveL.position.set(-1.12, 0.05, -halfL * 0.72);
    bowWaveL.rotation.y = 0.42;
    wakeGroup.add(bowWaveL);
    const bowWaveR = bowWaveL.clone();
    bowWaveR.position.x = 1.12;
    bowWaveR.rotation.y = -0.42;
    wakeGroup.add(bowWaveR);

    // Centre prop wash + flared soft V-wake ribbons
    const propWash = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 2.4, 10), faintWakeMat);
    propWash.rotation.x = Math.PI / 2;
    propWash.scale.set(1.0, 1.0, 0.08);
    propWash.position.set(0, 0.04, halfL + 1.05);
    wakeGroup.add(propWash);
    for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 2.2), softWakeMat);
        rib.position.set(sx * 0.92, 0.05, halfL + 0.85);
        rib.rotation.y = sx * 0.24;
        wakeGroup.add(rib);
    }
    wakeGroup.visible = false;
    root.add(wakeGroup);

    // ---- 8. Dark smoke plume rising cleanly over aft engine room (death) ----
    const smokeGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const sMat = stdMat(THREE, "#2B2D30", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.72 - i * 0.12 });
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42 + i * 0.16, 8, 6), sMat);
        puff.position.set(0.08 * i, 3.65 + i * 0.52, aftZ + 0.22 + i * 0.18);
        smokeGroup.add(puff);
    }
    smokeGroup.visible = false;
    hullGroup.add(smokeGroup);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        cranePivot.rotation.y = 0.25;
        boomGroup.rotation.x = 0;
        crewGroup.visible = false;
        wakeGroup.visible = false;
        smokeGroup.visible = false;
        funnelGroup.rotation.x = 0.14;

        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.025;
            hullGroup.position.y = alt * 0.02;
        } else if (animation === "move") {
            wakeGroup.visible = true;
            wakeGroup.scale.set(1 + phase * 0.10, 1, 0.92 + phase * 0.18);
            hullGroup.rotation.x = -0.015;
            hullGroup.rotation.z = alt * 0.018;
        } else if (animation === "load") {
            crewGroup.visible = true;
            cranePivot.rotation.y = frame === 0 ? -0.45 : 0.72;
            boomGroup.rotation.x = frame === 0 ? -0.08 : 0.12;
        } else if (animation === "deep") {
            // Rides noticeably lower in the water when fully loaded
            hullGroup.position.y = -0.34 + alt * 0.015;
            hullGroup.rotation.z = alt * 0.014;
            wakeGroup.visible = true;
            wakeGroup.scale.set(1.12, 1, 0.72);
        } else if (animation === "drift") {
            // Engine dead: slight list, slight bow-down angle, no wake
            hullGroup.rotation.z = 0.095 + alt * 0.015;
            hullGroup.rotation.x = 0.03;
            hullGroup.position.y = -0.10;
        } else if (animation === "death") {
            smokeGroup.visible = true;
            smokeGroup.scale.setScalar(0.85 + phase * 0.45);
            hullGroup.rotation.z = 0.12 + phase * 0.34;
            hullGroup.rotation.x = 0.08 + phase * 0.22;
            hullGroup.position.y = -0.20 - phase * 0.95;
        }
    }

    return { root, applyPose };
}

/** Generate a weathered rusty freighter hull texture with bolted patch plates and heavy streaking. */
function makeRustyHullTexture(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 128);

    // Horizontal strakes and vertical riveted joints
    ctx.strokeStyle = "rgba(22, 16, 14, 0.38)";
    ctx.lineWidth = 1.6;
    for (let y = 14; y < 128; y += 20) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 28) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
        ctx.fillStyle = "rgba(26, 18, 14, 0.35)";
        for (let y = 10; y < 128; y += 12) ctx.fillRect(x + 2, y, 2, 2);
    }
    // Bolted mismatched repair patches
    const patches = [[18, 28, 34, 22, "#4F4640"], [96, 52, 42, 24, "#7B442E"], [182, 24, 30, 26, "#5C5852"], [144, 72, 36, 20, "#6E3A24"]];
    for (const [px, py, pw, ph, col] of patches) {
        ctx.fillStyle = col;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = "rgba(20, 14, 12, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px, py, pw, ph);
    }
    // Heavy rust streaks bleeding down from scuppers
    for (let i = 0; i < 12; i++) {
        const sx = (i * 23 + 7) % 256;
        const g = ctx.createLinearGradient(sx, 12, sx, 118);
        g.addColorStop(0, "rgba(138, 62, 28, 0.45)");
        g.addColorStop(1, "rgba(88, 38, 18, 0.05)");
        ctx.fillStyle = g;
        ctx.fillRect(sx, 12, 5 + (i % 3) * 3, 90);
    }
    const gBot = ctx.createLinearGradient(0, 74, 0, 128);
    gBot.addColorStop(0, "rgba(102, 44, 22, 0)");
    gBot.addColorStop(1, "rgba(74, 30, 16, 0.52)");
    ctx.fillStyle = gBot;
    ctx.fillRect(0, 74, 256, 54);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
}

/** Generate a planked timber deck texture laid over holds, with chalked bay outlines & chain lashings. */
function makePlankedDeckTexture(THREE, deckHex, rows = 6, cols = 3) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = deckHex;
    ctx.fillRect(0, 0, 256, 512);

    // Individual weathered timber planks running fore-aft
    const plankW = 8;
    for (let x = 0; x < 256; x += plankW) {
        const shade = ((x * 37) % 21) - 10;
        ctx.fillStyle = shade > 0 ? `rgba(195,168,128,${shade * 0.016})` : `rgba(38,24,14,${-shade * 0.022})`;
        ctx.fillRect(x, 0, plankW - 1, 512);
        ctx.strokeStyle = "rgba(32, 20, 12, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
    }
    // Cross butt-joints & weathered tar lines
    ctx.strokeStyle = "rgba(36, 22, 12, 0.36)";
    for (let y = 0; y < 512; y += 26) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    // Faded chalk & yellow-ochre deck cargo bay outlines
    const padX = 20;
    const padY = 24;
    const cellW = (256 - padX * 2) / cols;
    const cellH = (512 - padY * 2) / rows;
    for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
            const x = padX + col * cellW + 5;
            const y = padY + r * cellH + 5;
            const w = cellW - 10;
            const h = cellH - 10;
            ctx.strokeStyle = "rgba(232, 214, 174, 0.72)";
            ctx.lineWidth = 2.2;
            ctx.setLineDash([8, 4]);
            ctx.strokeRect(x, y, w, h);
            ctx.setLineDash([]);

            // Iron lashing D-rings & timber dunnage bars
            ctx.fillStyle = "rgba(74, 52, 34, 0.9)";
            ctx.fillRect(x + 4, y + 8, w - 8, 4);
            ctx.fillRect(x + 4, y + h - 12, w - 8, 4);
            ctx.fillStyle = "rgba(204, 134, 48, 0.85)";
            ctx.fillRect(x - 1, y - 1, 5, 5);
            ctx.fillRect(x + w - 4, y - 1, 5, 5);
            ctx.fillRect(x - 1, y + h - 4, 5, 5);
            ctx.fillRect(x + w - 4, y + h - 4, 5, 5);
        }
    }
    return new THREE.CanvasTexture(c);
}

/** Fuller, bluff-bowed tramp freighter hull profile (-Z = bow, +Z = stern). */
function createFreighterHullGeometry(THREE, length, beam, height) {
    const halfL = length / 2;
    const halfB = beam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, -halfL);
    shape.bezierCurveTo(halfB * 0.62, -halfL * 0.90, halfB * 0.98, -halfL * 0.68, halfB, -halfL * 0.42);
    shape.lineTo(halfB, halfL * 0.72);
    shape.bezierCurveTo(halfB * 0.96, halfL * 0.92, halfB * 0.62, halfL * 0.99, 0, halfL);
    shape.bezierCurveTo(-halfB * 0.62, halfL * 0.99, -halfB * 0.96, halfL * 0.92, -halfB, halfL * 0.72);
    shape.lineTo(-halfB, -halfL * 0.42);
    shape.bezierCurveTo(-halfB * 0.98, -halfL * 0.68, -halfB * 0.62, -halfL * 0.90, 0, -halfL);

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
        curveSegments: 14
    });
    // rotateX(-PI/2) maps 2D -y to +z, so rotateY(PI) keeps sharp bow at -z
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    return geom;
}

/**
 * `b-container-ship` ("NALF Deck-Cargo Freighter"):
 * Stretched rusty tramp freighter with cut-down stub masts, planked timber deck
 * laid over raised cargo hold coamings, rusted chain lashings, patched aft
 * deckhouse with corrugated awnings, twin stumpy funnels, and a heavy salvage
 * derrick boom.
 */
function buildNalfFreighter(THREE, spec) {
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const L = spec.hullLength || 16.0;
    const B = spec.hullBeam || 4.0;
    const halfL = L / 2;
    const halfB = B / 2;

    const hullTex = makeRustyHullTexture(THREE, spec.hullColor);
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.78, metalness: 0.36 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.86, metalness: 0.14 });
    const steelDeckMat = stdMat(THREE, "#443A34", { roughness: 0.82, metalness: 0.34 });
    const plankTex = makePlankedDeckTexture(THREE, spec.deckColor, spec.containerSlots?.rows || 6, spec.containerSlots?.cols || 3);
    const plankDeckMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.88, metalness: 0.06 });
    const superMat = stdMat(THREE, spec.superColor, { roughness: 0.76, metalness: 0.16 });
    const corrugatedMat = stdMat(THREE, "#6D6A62", { roughness: 0.72, metalness: 0.44 });
    const rustSteel = stdMat(THREE, "#3F2D24", { roughness: 0.82, metalness: 0.48 });
    const chainMat = stdMat(THREE, "#5A4434", { roughness: 0.74, metalness: 0.65 });
    const timberMat = stdMat(THREE, "#7B5B3A", { roughness: 0.90, metalness: 0.02 });
    const canvasMat = stdMat(THREE, "#9E9176", { roughness: 0.94, metalness: 0.02 });
    const glassMat = stdMat(THREE, "#222E34", { roughness: 0.28, metalness: 0.58 });
    const teamMat = stdMat(THREE, 0xe0522c, { roughness: 0.52, metalness: 0.20 });

    // ---- 1. Bluff rusty freighter hull + dark red-brown boot ----
    const boot = new THREE.Mesh(createFreighterHullGeometry(THREE, L * 0.985, B * 0.96, 0.34), bootMat);
    boot.position.y = -0.05;
    hullGroup.add(boot);

    const upperHull = new THREE.Mesh(createFreighterHullGeometry(THREE, L, B, 0.92), hullMat);
    upperHull.position.y = 0.24;
    hullGroup.add(upperHull);

    const mainDeck = new THREE.Mesh(createFreighterHullGeometry(THREE, L * 0.96, B * 0.92, 0.08), steelDeckMat);
    mainDeck.position.y = 1.16;
    hullGroup.add(mainDeck);

    // Tall bluff forecastle with patched bulwarks
    const focsle = new THREE.Mesh(createFreighterHullGeometry(THREE, L * 0.20, B * 0.93, 0.62), hullMat);
    focsle.position.set(0, 1.18, -halfL * 0.80);
    hullGroup.add(focsle);

    // Bow jackstaff & team pennant
    const jackstaff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.18, 8), rustSteel);
    jackstaff.position.set(0, 2.34, -halfL * 0.95);
    hullGroup.add(jackstaff);
    const pennant = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.92), teamMat));
    pennant.position.set(0, 2.66, -halfL * 0.89);
    hullGroup.add(pennant);

    // Tyre fenders hung along both rusty flanks (improvised dock protection)
    for (const sx of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, L * 0.44), teamMat));
        stripe.position.set(sx * (halfB + 0.02), 0.96, -halfL * 0.14);
        hullGroup.add(stripe);
        for (const zOff of [-halfL * 0.45, -halfL * 0.15, halfL * 0.18, halfL * 0.46]) {
            const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 10), rustSteel);
            tyre.rotation.y = Math.PI / 2;
            tyre.position.set(sx * (halfB + 0.05), 0.64, zOff);
            hullGroup.add(tyre);
        }
    }

    // ---- 2. Raised cargo hold coamings + EMPTY planked timber cargo deck ----
    const deckLen = L * 0.59;
    const deckWid = B * 0.90;
    const coaming = new THREE.Mesh(new THREE.BoxGeometry(deckWid * 0.94, 0.34, deckLen * 0.96), rustSteel);
    coaming.position.set(0, 1.38, -halfL * 0.14);
    hullGroup.add(coaming);

    const plankDeck = new THREE.Mesh(new THREE.BoxGeometry(deckWid, 0.16, deckLen), plankDeckMat);
    plankDeck.position.set(0, 1.56, -halfL * 0.14);
    hullGroup.add(plankDeck);

    // Heavy timber side curbs & rusted chain lashings anchored along both rails
    for (const sx of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, deckLen), timberMat);
        curb.position.set(sx * (deckWid / 2 - 0.06), 1.70, -halfL * 0.14);
        hullGroup.add(curb);
        for (let i = 0; i < 6; i++) {
            const cz = -halfL * 0.56 + i * (deckLen / 5.5);
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, 0.14), rustSteel);
            post.position.set(sx * (deckWid / 2 + 0.01), 1.66, cz);
            hullGroup.add(post);
            // Diagonal chain lashing stub across deck edge
            const chain = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.72), chainMat);
            chain.position.set(sx * (deckWid / 2 - 0.28), 1.66, cz + 0.24);
            chain.rotation.y = sx * 0.52;
            hullGroup.add(chain);
        }
    }

    // ---- 3. Cut-down stub masts fore & midships (distinct silhouette!) ----
    const foreMast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 2.05, 8), rustSteel);
    foreMast.position.set(0, 2.72, -halfL * 0.74);
    hullGroup.add(foreMast);
    const foreCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 8), timberMat);
    foreCap.position.set(0, 3.74, -halfL * 0.74);
    hullGroup.add(foreCap);
    const foreCross = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.08), rustSteel);
    foreCross.position.set(0, 3.30, -halfL * 0.74);
    hullGroup.add(foreCross);

    // Midships cut-down twin goalposts flanking empty cargo deck
    for (const sx of [-1, 1]) {
        const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.15, 8), rustSteel);
        gp.position.set(sx * (deckWid * 0.48), 2.52, halfL * 0.18);
        hullGroup.add(gp);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(deckWid * 1.02, 0.14, 0.14), rustSteel);
    crossBeam.position.set(0, 3.44, halfL * 0.18);
    hullGroup.add(crossBeam);

    // ---- 4. Crooked patched aft superstructure, corrugated awning & TWIN stumpy funnels ----
    const aftZ = halfL * 0.56;
    const aftBase = new THREE.Mesh(new THREE.BoxGeometry(B * 0.88, 1.18, 3.35), superMat);
    aftBase.position.set(0, 1.78, aftZ);
    hullGroup.add(aftBase);

    const bridgeBox = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 0.78, 2.05), superMat);
    bridgeBox.position.set(0, 2.74, aftZ - 0.34);
    hullGroup.add(bridgeBox);

    // Corrugated steel awning roof over aft bridge wings
    const awning = new THREE.Mesh(new THREE.BoxGeometry(B * 0.94, 0.10, 1.55), corrugatedMat);
    awning.position.set(0, 3.18, aftZ - 0.34);
    hullGroup.add(awning);

    // Bridge windows & canvas dodgers
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(B * 0.68, 0.22, 0.08), glassMat);
    winFront.position.set(0, 2.86, aftZ - 1.38);
    hullGroup.add(winFront);
    for (const sx of [-1, 1]) {
        const wingBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 1.25), teamMat));
        wingBand.position.set(sx * (B * 0.45), 2.58, aftZ - 0.34);
        hullGroup.add(wingBand);
        const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.72), canvasMat);
        tarp.position.set(sx * (B * 0.41), 3.04, aftZ - 0.34);
        hullGroup.add(tarp);
    }

    // Old dented wooden lifeboats hung on iron davits
    for (const sx of [-1, 1]) {
        const boat = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.64, 6, 8), stdMat(THREE, "#8B7D6B", { roughness: 0.84, metalness: 0.06 }));
        boat.rotation.x = Math.PI / 2;
        boat.position.set(sx * (B * 0.46), 2.38, aftZ + 0.56);
        hullGroup.add(boat);
    }

    // Aft stub mast with crooked radar dish
    const aftMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.65, 8), rustSteel);
    aftMast.position.set(0, 3.92, aftZ - 0.48);
    hullGroup.add(aftMast);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.12), rustSteel);
    radar.position.set(0, 4.74, aftZ - 0.48);
    hullGroup.add(radar);

    // TWIN stumpy side-by-side soot-stained funnels (unmistakably NOT the UNCC tanker!)
    const funnelGroup = new THREE.Group();
    funnelGroup.position.set(0, 2.98, aftZ + 0.72);
    for (const fx of [-0.58, 0.58]) {
        const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.28, 12), stdMat(THREE, "#5A534E", { roughness: 0.78, metalness: 0.38 }));
        fBody.position.set(fx, 0.56, 0);
        fBody.rotation.x = 0.08;
        funnelGroup.add(fBody);
        const fBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.42, 12), teamMat));
        fBand.position.set(fx, 0.66, 0.01);
        fBand.rotation.x = 0.08;
        funnelGroup.add(fBand);
        const fCap = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.33, 0.24, 12), stdMat(THREE, "#221E1C", { roughness: 0.88, metalness: 0.28 }));
        fCap.position.set(fx, 1.18, 0.05);
        fCap.rotation.x = 0.08;
        funnelGroup.add(fCap);
    }
    hullGroup.add(funnelGroup);

    // ---- 5. Patched harbour boom derrick crane (`load` animation) ----
    const cranePivot = new THREE.Group();
    cranePivot.position.set(0.95, 1.64, -halfL * 0.42);
    const cranePost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.72, 10), rustSteel);
    cranePost.position.y = 0.86;
    cranePivot.add(cranePost);
    const boomGroup = new THREE.Group();
    boomGroup.position.y = 1.20;
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.95), stdMat(THREE, "#A85628", { roughness: 0.74, metalness: 0.34 }));
    boom.position.set(0, 0.54, 1.22);
    boom.rotation.x = -0.42;
    boomGroup.add(boom);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.28, 6), chainMat);
    cable.position.set(0, 0.50, 2.48);
    boomGroup.add(cable);
    const hookBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.10, 0.40), chainMat);
    hookBar.position.set(0, -0.08, 2.48);
    boomGroup.add(hookBar);
    cranePivot.add(boomGroup);
    hullGroup.add(cranePivot);

    // Lashing crew silhouettes (`load` animation)
    const crewGroup = new THREE.Group();
    const crewMat = stdMat(THREE, "#9E3B24", { roughness: 0.82, metalness: 0.04 });
    const capMat = stdMat(THREE, "#C8B89A", { roughness: 0.72, metalness: 0.05 });
    for (const [cx, cz] of [[-0.86, -halfL * 0.38], [0.76, -halfL * 0.24], [-0.74, halfL * 0.04]]) {
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.34, 8), crewMat);
        torso.position.set(cx, 1.80, cz);
        crewGroup.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), capMat);
        head.position.set(cx, 2.04, cz);
        crewGroup.add(head);
    }
    crewGroup.visible = false;
    hullGroup.add(crewGroup);

    // ---- 6. Soft foaming bow wave & twin stern wake (`move`) ----
    const wakeGroup = new THREE.Group();
    const softWakeMat = stdMat(THREE, "#D8EEF7", { roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.56 });
    const faintWakeMat = stdMat(THREE, "#BFE2F0", { roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34 });
    const bowWaveL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 2.4), softWakeMat);
    bowWaveL.position.set(-1.16, 0.05, -halfL * 0.72);
    bowWaveL.rotation.y = 0.44;
    wakeGroup.add(bowWaveL);
    const bowWaveR = bowWaveL.clone();
    bowWaveR.position.x = 1.16;
    bowWaveR.rotation.y = -0.44;
    wakeGroup.add(bowWaveR);
    const propWash = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 1.16, 2.2, 10), faintWakeMat);
    propWash.rotation.x = Math.PI / 2;
    propWash.scale.set(1.0, 1.0, 0.08);
    propWash.position.set(0, 0.04, halfL + 0.96);
    wakeGroup.add(propWash);
    for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 2.1), softWakeMat);
        rib.position.set(sx * 0.92, 0.05, halfL + 0.80);
        rib.rotation.y = sx * 0.24;
        wakeGroup.add(rib);
    }
    wakeGroup.visible = false;
    root.add(wakeGroup);

    // ---- 7. Faint funnel wisp (`drift`) + dark death smoke plume (`death`) ----
    const driftWisp = new THREE.Group();
    for (let i = 0; i < 2; i++) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.28 + i * 0.14, 7, 6), stdMat(THREE, "#8B8A84", { roughness: 0.95, metalness: 0, transparent: true, opacity: 0.38 - i * 0.12 }));
        w.position.set(0.58 + i * 0.18, 4.42 + i * 0.40, aftZ + 0.76 + i * 0.20);
        driftWisp.add(w);
    }
    driftWisp.visible = false;
    hullGroup.add(driftWisp);

    const smokeGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const sMat = stdMat(THREE, "#2B2826", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.74 - i * 0.12 });
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.44 + i * 0.16, 8, 6), sMat);
        puff.position.set(-0.08 * i, 3.60 + i * 0.50, aftZ + 0.48 + i * 0.16);
        smokeGroup.add(puff);
    }
    smokeGroup.visible = false;
    hullGroup.add(smokeGroup);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        cranePivot.rotation.y = -0.32;
        boomGroup.rotation.x = 0;
        crewGroup.visible = false;
        wakeGroup.visible = false;
        driftWisp.visible = false;
        smokeGroup.visible = false;

        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.028;
            hullGroup.position.y = alt * 0.02;
        } else if (animation === "move") {
            wakeGroup.visible = true;
            wakeGroup.scale.set(1 + phase * 0.10, 1, 0.92 + phase * 0.16);
            hullGroup.rotation.x = -0.015;
            hullGroup.rotation.z = alt * 0.020;
        } else if (animation === "load") {
            crewGroup.visible = true;
            cranePivot.rotation.y = frame === 0 ? 0.52 : -0.68;
            boomGroup.rotation.x = frame === 0 ? -0.08 : 0.14;
        } else if (animation === "deep") {
            hullGroup.position.y = -0.36 + alt * 0.015;
            hullGroup.rotation.z = alt * 0.014;
            wakeGroup.visible = true;
            wakeGroup.scale.set(1.12, 1, 0.72);
        } else if (animation === "drift") {
            driftWisp.visible = true;
            hullGroup.rotation.z = -0.105 + alt * 0.016;
            hullGroup.rotation.x = 0.035;
            hullGroup.position.y = -0.10;
        } else if (animation === "death") {
            smokeGroup.visible = true;
            smokeGroup.scale.setScalar(0.85 + phase * 0.44);
            hullGroup.rotation.z = -0.12 - phase * 0.34;
            hullGroup.rotation.x = 0.08 + phase * 0.22;
            hullGroup.position.y = -0.20 - phase * 0.92;
        }
    }

    return { root, applyPose };
}

/** Crisp Swiss-engineered slate-grey hull texture with clean ivory sheer strake & portholes. */
function makeGecLinerHullTexture(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 128);

    // Clean ivory upper sheer band (no rust or patches!)
    ctx.fillStyle = "#E8E4D8";
    ctx.fillRect(0, 0, 256, 20);
    ctx.fillStyle = "#2C5E72";
    ctx.fillRect(0, 20, 256, 7);

    // Neat riveted horizontal plate seams
    ctx.strokeStyle = "rgba(22, 28, 34, 0.24)";
    ctx.lineWidth = 1.2;
    for (let y = 44; y < 128; y += 26) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let x = 0; x < 256; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, 128); ctx.stroke();
    }
    // Evenly spaced brass portholes along ivory band
    for (let x = 16; x < 256; x += 28) {
        ctx.fillStyle = "#B8974A";
        ctx.beginPath(); ctx.arc(x, 10, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1D3242";
        ctx.beginPath(); ctx.arc(x, 10, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
}

/** Clean numbered steel container-bay deck texture for GEC Box Liner. */
function makeGecDeckTexture(THREE, deckHex, rows = 6, cols = 3) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = deckHex;
    ctx.fillRect(0, 0, 256, 512);

    ctx.strokeStyle = "rgba(218, 224, 228, 0.16)";
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    for (let x = 0; x < 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }

    const padX = 22;
    const padY = 26;
    const cellW = (256 - padX * 2) / cols;
    const cellH = (512 - padY * 2) / rows;
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
            const x = padX + col * cellW + 5;
            const y = padY + r * cellH + 5;
            const w = cellW - 10;
            const h = cellH - 10;
            ctx.strokeStyle = "rgba(232, 236, 232, 0.88)";
            ctx.lineWidth = 2.2;
            ctx.strokeRect(x, y, w, h);
            ctx.fillStyle = "rgba(182, 214, 226, 0.58)";
            ctx.fillText(`${r + 1}${String.fromCharCode(65 + col)}`, x + w / 2, y + h / 2);
            // Crisp cyan-brass corner sockets
            ctx.fillStyle = "#C8A44E";
            ctx.fillRect(x - 1, y - 1, 5, 5);
            ctx.fillRect(x + w - 4, y - 1, 5, 5);
            ctx.fillRect(x - 1, y + h - 4, 5, 5);
            ctx.fillRect(x + w - 4, y + h - 4, 5, 5);
        }
    }
    return new THREE.CanvasTexture(c);
}

/** Sleek sharp-prowed Swiss cargo liner hull profile (-Z = bow, +Z = stern). */
function createLinerHullGeometry(THREE, length, beam, height) {
    const halfL = length / 2;
    const halfB = beam / 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, -halfL);
    shape.bezierCurveTo(halfB * 0.34, -halfL * 0.84, halfB * 0.84, -halfL * 0.56, halfB, -halfL * 0.28);
    shape.lineTo(halfB, halfL * 0.78);
    shape.bezierCurveTo(halfB * 0.90, halfL * 0.95, halfB * 0.52, halfL, 0, halfL);
    shape.bezierCurveTo(-halfB * 0.52, halfL, -halfB * 0.90, halfL * 0.95, -halfB, halfL * 0.78);
    shape.lineTo(-halfB, -halfL * 0.28);
    shape.bezierCurveTo(-halfB * 0.84, -halfL * 0.56, -halfB * 0.34, -halfL * 0.84, 0, -halfL);

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
        curveSegments: 18
    });
    geom.rotateX(-Math.PI / 2);
    geom.rotateY(Math.PI);
    return geom;
}

/**
 * `c-container-ship` ("GEC Box Liner"):
 * Trim slate-ivory Swiss cargo liner with sleek raked bow, clean empty steel
 * container deck with raised vertical guide rails & numbered cell bays,
 * streamlined stepped ivory aft superstructure with wide glazed bridge,
 * one slim raked funnel, and a precision electric travelling gantry crane.
 */
function buildGecBoxLiner(THREE, spec) {
    const root = new THREE.Group();
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const L = spec.hullLength || 16.0;
    const B = spec.hullBeam || 3.85;
    const halfL = L / 2;
    const halfB = B / 2;

    const hullTex = makeGecLinerHullTexture(THREE, spec.hullColor);
    const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.44, metalness: 0.38 });
    const bootMat = stdMat(THREE, spec.bootColor, { roughness: 0.62, metalness: 0.16 });
    const mainDeckMat = stdMat(THREE, spec.deckColor, { roughness: 0.56, metalness: 0.34 });
    const bayTex = makeGecDeckTexture(THREE, "#37414B", spec.containerSlots?.rows || 6, spec.containerSlots?.cols || 3);
    const bayDeckMat = new THREE.MeshStandardMaterial({ map: bayTex, roughness: 0.52, metalness: 0.38 });
    const ivoryMat = stdMat(THREE, spec.superColor, { roughness: 0.42, metalness: 0.14 });
    const slateTrim = stdMat(THREE, "#2B3742", { roughness: 0.46, metalness: 0.56 });
    const railMat = stdMat(THREE, "#9AA6B2", { roughness: 0.36, metalness: 0.68 });
    const brassMat = stdMat(THREE, "#C8A44E", { roughness: 0.32, metalness: 0.80 });
    const glassMat = stdMat(THREE, "#183446", { roughness: 0.16, metalness: 0.78 });
    const teamMat = stdMat(THREE, 0x0f766e, { roughness: 0.42, metalness: 0.22 });
    const lifeboatMat = stdMat(THREE, "#F2F0E8", { roughness: 0.42, metalness: 0.10 });

    // ---- 1. Sleek raked slate-ivory hull ----
    const boot = new THREE.Mesh(createLinerHullGeometry(THREE, L * 0.985, B * 0.96, 0.30), bootMat);
    boot.position.y = -0.04;
    hullGroup.add(boot);

    const upperHull = new THREE.Mesh(createLinerHullGeometry(THREE, L, B, 0.96), hullMat);
    upperHull.position.y = 0.22;
    hullGroup.add(upperHull);

    const topDeck = new THREE.Mesh(createLinerHullGeometry(THREE, L * 0.97, B * 0.93, 0.08), mainDeckMat);
    topDeck.position.y = 1.18;
    hullGroup.add(topDeck);

    // Swept low ivory forecastle at bow (-Z)
    const focsle = new THREE.Mesh(createLinerHullGeometry(THREE, L * 0.20, B * 0.88, 0.46), ivoryMat);
    focsle.position.set(0, 1.22, -halfL * 0.79);
    hullGroup.add(focsle);

    // Bow mast & team pennant
    const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.12, 8), railMat);
    jack.position.set(0, 2.18, -halfL * 0.93);
    hullGroup.add(jack);
    const pennant = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.84), teamMat));
    pennant.position.set(0, 2.52, -halfL * 0.87);
    hullGroup.add(pennant);

    // Crisp team sheer stripes along both flanks
    for (const sx of [-1, 1]) {
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, L * 0.48), teamMat));
        stripe.position.set(sx * (halfB + 0.02), 1.00, -halfL * 0.12);
        hullGroup.add(stripe);
    }

    // ---- 2. Clean steel EMPTY container deck + raised guide rails ----
    const deckLen = L * 0.57;
    const deckWid = B * 0.86;
    const bayDeck = new THREE.Mesh(new THREE.BoxGeometry(deckWid, 0.14, deckLen), bayDeckMat);
    bayDeck.position.set(0, 1.30, -halfL * 0.15);
    hullGroup.add(bayDeck);

    // Longitudinal travelling crane rails on port & starboard deck edges
    for (const sx of [-1, 1]) {
        const craneRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, deckLen + 0.4), railMat);
        craneRail.position.set(sx * (deckWid / 2 + 0.06), 1.38, -halfL * 0.15);
        hullGroup.add(craneRail);
        const coaming = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, deckLen), slateTrim);
        coaming.position.set(sx * (deckWid / 2 - 0.06), 1.44, -halfL * 0.15);
        hullGroup.add(coaming);
    }

    // Distinct vertical corner cell-guide posts (empty guides waiting for GV87 boxes!)
    for (let i = 0; i <= 6; i++) {
        const gz = -halfL * 0.55 + i * (deckLen / 6);
        for (const sx of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.09), railMat);
            post.position.set(sx * (deckWid * 0.44), 1.66, gz);
            hullGroup.add(post);
        }
    }

    // ---- 3. Streamlined stepped ivory aft superstructure & glazed bridge ----
    const aftZ = halfL * 0.60;
    const aftLower = new THREE.Mesh(new THREE.BoxGeometry(B * 0.84, 0.96, 3.15), ivoryMat);
    aftLower.position.set(0, 1.68, aftZ);
    hullGroup.add(aftLower);

    const aftMid = new THREE.Mesh(new THREE.BoxGeometry(B * 0.72, 0.72, 2.25), ivoryMat);
    aftMid.position.set(0, 2.52, aftZ - 0.12);
    hullGroup.add(aftMid);

    // Wide streamlined wrap-around glazed bridge
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(B * 0.90, 0.56, 1.25), ivoryMat);
    bridge.position.set(0, 3.16, aftZ - 0.58);
    hullGroup.add(bridge);
    const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(B * 0.92, 0.24, 0.88), glassMat);
    bridgeGlass.position.set(0, 3.22, aftZ - 0.74);
    hullGroup.add(bridgeGlass);

    // Brass trim rail & team wing bands
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(B * 0.92, 0.06, 1.28), brassMat);
    roofTrim.position.set(0, 3.46, aftZ - 0.58);
    hullGroup.add(roofTrim);
    for (const sx of [-1, 1]) {
        const wingBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.96), teamMat));
        wingBand.position.set(sx * (B * 0.46), 2.94, aftZ - 0.58);
        hullGroup.add(wingBand);
        const boat = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.62, 6, 8), lifeboatMat);
        boat.rotation.x = Math.PI / 2;
        boat.position.set(sx * (B * 0.44), 2.28, aftZ + 0.58);
        hullGroup.add(boat);
    }

    // Crisp radar mast with brass scanner
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 1.65, 8), railMat);
    mast.position.set(0, 4.28, aftZ - 0.54);
    hullGroup.add(mast);
    const dish = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.10), brassMat);
    dish.position.set(0, 5.02, aftZ - 0.54);
    hullGroup.add(dish);

    // ONE slim raked ivory funnel with team band & neat dark cap
    const funnel = new THREE.Group();
    funnel.position.set(0, 2.98, aftZ + 0.68);
    funnel.rotation.x = 0.18;
    const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.72, 14), ivoryMat);
    fBody.scale.set(0.68, 1, 1.32);
    fBody.position.y = 0.80;
    funnel.add(fBody);
    const fBand = addTeam(new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.48, 14), teamMat));
    fBand.scale.set(0.71, 1, 1.35);
    fBand.position.y = 0.96;
    funnel.add(fBand);
    const fCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.28, 14), slateTrim);
    fCap.scale.set(0.69, 1, 1.33);
    fCap.position.y = 1.62;
    funnel.add(fCap);
    hullGroup.add(funnel);

    // ---- 4. Precision electric travelling gantry crane on deck rails (`load` animation) ----
    const gantry = new THREE.Group();
    gantry.position.set(0, 1.48, -halfL * 0.28);
    for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.05, 0.24), ivoryMat);
        leg.position.set(sx * (deckWid / 2 + 0.06), 1.02, 0);
        gantry.add(leg);
        const accent = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.36, 0.26), teamMat));
        accent.position.set(sx * (deckWid / 2 + 0.06), 1.35, 0);
        gantry.add(accent);
    }
    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(deckWid + 0.46, 0.26, 0.34), ivoryMat);
    bridgeBeam.position.set(0, 2.10, 0);
    gantry.add(bridgeBeam);
    const trolley = new THREE.Group();
    trolley.position.set(0, 1.94, 0);
    const hoist = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.42), slateTrim);
    trolley.add(hoist);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 6), slateTrim);
    cable.position.y = -0.46;
    trolley.add(cable);
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.46), brassMat);
    spreader.position.y = -0.94;
    trolley.add(spreader);
    gantry.add(trolley);
    hullGroup.add(gantry);

    // ---- 5. Soft bow wave & twin stern wake (`move`) ----
    const wakeGroup = new THREE.Group();
    const softWakeMat = stdMat(THREE, "#D8EEF7", { roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.56 });
    const faintWakeMat = stdMat(THREE, "#BFE2F0", { roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34 });
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 2.5), softWakeMat);
    bowL.position.set(-1.06, 0.05, -halfL * 0.72);
    bowL.rotation.y = 0.40;
    wakeGroup.add(bowL);
    const bowR = bowL.clone();
    bowR.position.x = 1.06;
    bowR.rotation.y = -0.40;
    wakeGroup.add(bowR);
    const wash = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 1.08, 2.3, 10), faintWakeMat);
    wash.rotation.x = Math.PI / 2;
    wash.scale.set(1.0, 1.0, 0.08);
    wash.position.set(0, 0.04, halfL + 1.02);
    wakeGroup.add(wash);
    for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 2.2), softWakeMat);
        rib.position.set(sx * 0.86, 0.05, halfL + 0.82);
        rib.rotation.y = sx * 0.22;
        wakeGroup.add(rib);
    }
    wakeGroup.visible = false;
    root.add(wakeGroup);

    const smokeGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.42 + i * 0.15, 8, 6),
            stdMat(THREE, "#2B2D30", { roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.72 - i * 0.12 })
        );
        puff.position.set(0.08 * i, 3.85 + i * 0.48, aftZ + 0.56 + i * 0.16);
        smokeGroup.add(puff);
    }
    smokeGroup.visible = false;
    hullGroup.add(smokeGroup);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        hullGroup.position.set(0, 0, 0);
        hullGroup.rotation.set(0, 0, 0);
        gantry.position.z = -halfL * 0.28;
        trolley.position.x = 0;
        wakeGroup.visible = false;
        smokeGroup.visible = false;

        if (animation === "idle") {
            hullGroup.rotation.z = alt * 0.020;
            hullGroup.position.y = alt * 0.018;
        } else if (animation === "move") {
            wakeGroup.visible = true;
            wakeGroup.scale.set(1 + phase * 0.10, 1, 0.92 + phase * 0.16);
            hullGroup.rotation.x = -0.014;
            hullGroup.rotation.z = alt * 0.015;
        } else if (animation === "load") {
            gantry.position.z = frame === 0 ? -halfL * 0.36 : -halfL * 0.08;
            trolley.position.x = frame === 0 ? -0.78 : 0.78;
        } else if (animation === "deep") {
            hullGroup.position.y = -0.34 + alt * 0.014;
            hullGroup.rotation.z = alt * 0.012;
            wakeGroup.visible = true;
            wakeGroup.scale.set(1.10, 1, 0.72);
        } else if (animation === "drift") {
            hullGroup.rotation.z = 0.088 + alt * 0.014;
            hullGroup.rotation.x = 0.028;
            hullGroup.position.y = -0.08;
        } else if (animation === "death") {
            smokeGroup.visible = true;
            smokeGroup.scale.setScalar(0.85 + phase * 0.44);
            hullGroup.rotation.z = 0.12 + phase * 0.32;
            hullGroup.rotation.x = 0.08 + phase * 0.20;
            hullGroup.position.y = -0.20 - phase * 0.90;
        }
    }

    return { root, applyPose };
}
