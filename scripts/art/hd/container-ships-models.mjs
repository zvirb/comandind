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
