/**
 * Faction B 1950s NALF Decoy Site (GB-W15, sprite id `b-1950-decoy-site`, 3x3 tiles).
 * Real-world inspiration: WWII/1950s dummy airfields and canvas factory decoys.
 * Mimics a miniature Desert Workshop from above while revealing its deception close up:
 * - Organic 3x3 staked desert packed-earth clearing kept visible across `build` and `destroyed`
 *   (no concrete apron or industrial bollards).
 * - Exposed timber/bamboo arch pole frame with visible diagonal X-bracing and open rear/corner
 *   gaps where bare earth and poles show underneath.
 * - Painted silver-grey & tan stitched canvas roof/walls mimicking corrugated aluminium from
 *   above, with a lifted south-east flap, curled faux painted hangar-door cloth, targeted
 *   `markTeam` ridge stripe & portal tabs (never full roof fill), and external guy ropes/stakes.
 * - East side-yard props: sagging stitched-canvas dummy Wedge Raider Car on wooden crates
 *   and hollow timber-slat dummy oil drums.
 * - Canvas flaps billow & sway in `idle`/`active` with one warm decoy lantern inside (off in
 *   `unpowered`).
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createDesertDirtMaterial(THREE, seed = 2151) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#9A835D";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 30; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(196,174,132,0.18)" : "rgba(110,88,58,0.18)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 22 + rng() * 52, 14 + rng() * 34, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(218,196,154,0.22)" : "rgba(74,56,36,0.24)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createPaintedDecoyCanvasMaterial(THREE, seed = 2152) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    // Faux brushed-aluminium paint over woven canvas tan edges
    ctx.fillStyle = "#A9AFB0";
    ctx.fillRect(0, 0, size, size);

    // Painted imitation corrugation ribs (slightly crooked/hand-brushed!)
    for (let y = 0; y < size; y += 16) {
        ctx.fillStyle = "rgba(42,46,48,0.22)";
        ctx.fillRect(0, y, size, 4);
        ctx.fillStyle = "rgba(235,238,236,0.18)";
        ctx.fillRect(0, y + 4, size, 3);
    }
    // Stitched canvas panel seams & tan patch edges showing deception
    ctx.strokeStyle = "#8C764F";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, size - 6, size - 6);
    ctx.strokeStyle = "rgba(56,42,26,0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
    ctx.setLineDash([]);

    // Patch of raw unpainted desert burlap in corner
    ctx.fillStyle = "#B8A276";
    ctx.fillRect(18, 18, 42, 32);

    for (let i = 0; i < 360; i++) {
        ctx.fillStyle = rng() > 0.45 ? "rgba(162,138,94,0.15)" : "rgba(48,44,36,0.12)";
        ctx.fillRect(rng() * size, rng() * size, 4 + rng() * 12, 3 + rng() * 8);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.92,
        metalness: 0.08,
        side: THREE.DoubleSide
    });
}

function addLineBar(THREE, parent, a, b, mat, r = 0.012) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, diff.length(), 5), mat);
    seg.position.copy(va.add(vb).multiplyScalar(0.5));
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(seg);
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const wood = materials.createMetalMaterial("#C89B2E", { seed: 2158, roughness: 0.56, metalness: 0.42 });
    const hw = w * 0.45;
    const hd = d * 0.45;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.38, h - 0.10]) {
        for (const sz of [-hd, hd]) {
            const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.065, 0.065), wood);
            bx.position.set(0, hy, sz);
            g.add(bx);
        }
        for (const sx of [-hw, hw]) {
            const bz = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, hd * 2), wood);
            bz.position.set(sx, hy, 0);
            g.add(bz);
        }
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const dirtMat = createDesertDirtMaterial(THREE, 2151);
    const decoyCanvas = createPaintedDecoyCanvasMaterial(THREE, 2152);
    const burlap = materials.createArmorMaterial("#B69F72", { seed: 2153, seamCount: 2, rivetDensity: 0.02 });
    const fauxDoorMat = new THREE.MeshStandardMaterial({
        color: "#292D30",
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
    const timber = materials.createArmorMaterial("#6D5034", { seed: 2154, seamCount: 2, rivetDensity: 0.02 });
    const bamboo = materials.createArmorMaterial("#9B8654", { seed: 2155, seamCount: 1, rivetDensity: 0.0 });
    const ropeMat = materials.createArmorMaterial("#8E7B56", { seed: 2156, seamCount: 0, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2157, seamCount: 1, rivetDensity: 0.04 });
    const carCanvas = materials.createArmorMaterial("#535962", { seed: 2159, seamCount: 2, rivetDensity: 0.04 });
    const crateMat = materials.createArmorMaterial("#7D6340", { seed: 2160, seamCount: 2, rivetDensity: 0.02 });
    const drumPaint = materials.createArmorMaterial("#A57434", { seed: 2161, seamCount: 1, rivetDensity: 0.04 });
    const sandbagMat = materials.createArmorMaterial("#AC9974", { seed: 2162, seamCount: 1, rivetDensity: 0.02 });

    const lanternGlow = materials.createEmissiveMaterial("#FFB64C", 1.75);
    const emissiveMats = [lanternGlow];
    const baseEmissiveIntensities = [1.75];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // 3x3 staked desert dirt pad kept visible under build & destroyed
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.80, 0.04, 2.80), dirtMat);
    pad.position.set(0, 0.02, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Exposed Timber/Bamboo Pole Frame Mimicking Desert Workshop Shed (West/Center) ---
    const shedX = -0.34;
    const shedZ = -0.06;
    const shedW = 1.48;
    const shedD = 2.02;
    const kneeH = 0.36;
    const archR = shedW * 0.5;

    // Vertical frame posts along both sides with visible gaps at ground level
    for (const side of [-1, 1]) {
        const px = shedX + side * (shedW * 0.5);
        for (const pz of [-0.94, -0.32, 0.32, 0.94]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, kneeH + 0.24, 6), timber);
            post.position.set(px, 0.04 + (kneeH + 0.24) * 0.5, shedZ + pz);
            body.add(post);
        }
        // Horizontal wooden stringer
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, shedD), timber);
        rail.position.set(px, 0.04 + kneeH, shedZ);
        body.add(rail);
        // Diagonal bamboo X-braces visible beneath the lifted canvas!
        addLineBar(THREE, body, [px, 0.05, shedZ + 0.32], [px, 0.04 + kneeH, shedZ + 0.94], bamboo, 0.015);
        addLineBar(THREE, body, [px, 0.04 + kneeH, shedZ + 0.32], [px, 0.05, shedZ + 0.94], bamboo, 0.015);
    }

    // Exposed wooden arch ribs supporting the painted canvas shell
    const ribGeo = new THREE.TorusGeometry(archR, 0.026, 6, 18, Math.PI);
    ribGeo.scale(1.0, 0.72, 1.0);
    for (const rz of [-0.94, -0.32, 0.32, 0.94]) {
        const rib = new THREE.Mesh(ribGeo, timber);
        rib.position.set(shedX, 0.04 + kneeH, shedZ + rz);
        body.add(rib);
    }
    // Central bamboo ridge pole poking slightly out the south & north ends
    const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, shedD + 0.28, 6), bamboo);
    ridgePole.rotation.x = Math.PI * 0.5;
    ridgePole.position.set(shedX, 0.04 + kneeH + archR * 0.72, shedZ);
    body.add(ridgePole);

    // Warm decoy lantern hanging inside empty shed cavity (shows through gaps!)
    const lanternCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 5), ropeMat);
    lanternCord.position.set(shedX + 0.08, 0.04 + kneeH + 0.34, shedZ + 0.42);
    body.add(lanternCord);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), lanternGlow);
    lantern.position.set(shedX + 0.08, 0.04 + kneeH + 0.18, shedZ + 0.42);
    body.add(lantern);

    // --- 2. Painted Silver-Tan Canvas Shell Draped Over Frame (gaps & lifted SE flap) ---
    const canvasPivot = new THREE.Group();
    canvasPivot.position.set(shedX, 0.04 + kneeH, shedZ);
    body.add(canvasPivot);

    // Shortened canvas arch slightly recessed from the south/east poles so frame sticks out!
    const shellGeo = new THREE.CylinderGeometry(archR + 0.022, archR + 0.022, shedD - 0.18, 20, 1, true, Math.PI * 0.5, Math.PI * 0.88);
    shellGeo.rotateX(Math.PI * 0.5);
    shellGeo.scale(1.0, 0.72, 1.0);
    const shellMesh = new THREE.Mesh(shellGeo, decoyCanvas);
    shellMesh.position.set(0, 0, -0.06);
    canvasPivot.add(shellMesh);

    // Narrow ridge-painted team stripe & two portal tabs (NOT filling the whole canvas roof)
    const ridgeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, shedD - 0.20), teamRed);
    ridgeStripe.position.set(0, archR * 0.72 + 0.022, -0.06);
    markTeam(ridgeStripe);
    canvasPivot.add(ridgeStripe);
    for (const pz of [-0.88, 0.76]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.12), teamRed);
        tab.position.set(-0.18, archR * 0.66, pz);
        tab.rotation.z = 0.28;
        markTeam(tab);
        canvasPivot.add(tab);
    }

    // Lifted billowing south-east canvas flap exposing the pole framing beneath
    const flapPivot = new THREE.Group();
    flapPivot.position.set(archR * 0.62, 0.34, 0.38);
    canvasPivot.add(flapPivot);
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.88), burlap);
    flapMesh.position.set(0.14, -0.06, 0);
    flapMesh.rotation.z = -0.35;
    flapPivot.add(flapMesh);

    // Faux painted dark hangar-door curtain on south face (curled up slightly at bottom!)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(shedX, 0.04 + kneeH + 0.32, shedZ + shedD * 0.5 - 0.04);
    body.add(doorPivot);
    const doorCloth = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.026), fauxDoorMat);
    doorCloth.position.set(0, -0.26, 0);
    doorPivot.add(doorCloth);
    const doorHem = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.032), burlap);
    doorHem.position.set(0, -0.50, 0.01);
    doorPivot.add(doorHem);

    // --- 3. External Taut Guy Ropes & Wooden Stakes ---
    const guyPairs = [
        [[shedX - archR, 0.42, shedZ - 0.88], [-1.32, 0.04, -1.12]],
        [[shedX - archR, 0.42, shedZ + 0.02], [-1.34, 0.04, 0.0]],
        [[shedX - archR, 0.42, shedZ + 0.86], [-1.32, 0.04, 1.06]],
        [[shedX + archR, 0.42, shedZ - 0.88], [0.68, 0.04, -1.14]],
        [[shedX + archR, 0.42, shedZ + 0.86], [0.70, 0.04, 1.04]]
    ];
    for (const [topPt, stakePt] of guyPairs) {
        addLineBar(THREE, body, topPt, stakePt, ropeMat, 0.010);
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.14, 5), timber);
        stake.position.set(stakePt[0], 0.09, stakePt[2]);
        body.add(stake);
    }

    // --- 4. East Side-Yard Dummy Wedge Raider Car on Crates & Hollow Slat Drums ---
    const carX = 0.86;
    const carZ = 0.06;
    // Wooden crates propping the dummy frame up
    for (const cz of [-0.26, 0.34]) {
        const cr = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.24), crateMat);
        cr.position.set(carX, 0.12, carZ + cz);
        body.add(cr);
    }
    // Sagging stitched-canvas Wedge Raider shell with painted wheel discs
    const dummyBody = new THREE.Group();
    dummyBody.position.set(carX, 0.20, carZ);
    dummyBody.rotation.y = 0.16;
    body.add(dummyBody);
    const dHull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 1.02), carCanvas);
    dHull.position.set(0, 0.12, 0);
    dummyBody.add(dHull);
    const dNose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.46, 4), carCanvas);
    dNose.rotation.x = Math.PI * 0.5;
    dNose.rotation.y = Math.PI * 0.25;
    dNose.scale.set(1.0, 0.50, 1.0);
    dNose.position.set(0, 0.10, 0.72);
    dummyBody.add(dNose);
    // Small painted canvas team stripe across dummy bonnet
    const dStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.78), teamRed);
    dStripe.position.set(0, 0.23, 0.08);
    markTeam(dStripe);
    dummyBody.add(dStripe);
    // Flat vertical pole strut visible inside open tail
    const dStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 5), bamboo);
    dStrut.position.set(0.18, 0.16, -0.44);
    dummyBody.add(dStrut);

    // Three hollow slat/canvas dummy oil drums near SE corner
    for (const [dx, dz] of [[0.92, -0.78], [1.14, -0.72], [1.02, -0.96]]) {
        const drumShell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.26, 8, 1, true), drumPaint);
        drumShell.position.set(dx, 0.17, dz);
        body.add(drumShell);
        const drumRim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 5, 8), timber);
        drumRim.rotation.x = Math.PI * 0.5;
        drumRim.position.set(dx, 0.30, dz);
        body.add(drumRim);
    }

    // Low loose sandbag line near south entrance
    for (let i = 0; i < 4; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.14), sandbagMat);
        bag.position.set(0.56 + i * 0.21, 0.09, 1.12);
        bag.rotation.y = i % 2 === 0 ? 0.08 : -0.06;
        body.add(bag);
    }

    // Scaffold, scorches, rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.28);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.36, 0.88, -0.10, 0.34, false],
        [0.86, 0.36, 0.08, 0.24, false],
        [-0.18, 0.06, 0.58, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const ash = new THREE.Mesh(
        new THREE.CylinderGeometry(1.10, 1.22, 0.04, 14),
        new THREE.MeshStandardMaterial({ color: "#1A1715", roughness: 1.0, metalness: 0 })
    );
    ash.position.set(0, 0.04, 0);
    rubble.add(ash);
    for (const [x, y, z, sx, sy, sz, ry, mat] of [
        [-0.34, 0.10, -0.10, 1.24, 0.12, 1.48, 0.14, burlap],
        [0.72, 0.09, 0.16, 0.58, 0.10, 0.72, -0.25, carCanvas],
        [-0.64, 0.12, 0.72, 0.52, 0.08, 0.44, 0.32, timber]
    ]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        c.position.set(x, y, z);
        c.rotation.y = ry;
        rubble.add(c);
    }
    for (const [px, pz, ry] of [[-0.22, 0.18, 0.5], [0.24, -0.34, -0.7]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.45, 6), timber);
        pole.rotation.z = Math.PI * 0.47;
        pole.rotation.y = ry;
        pole.position.set(px, 0.14, pz);
        rubble.add(pole);
    }
    rubble.visible = false;
    zScaleGroup.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            flapPivot.rotation.z = 0.24 + Math.sin(phase) * 0.22;
                            doorPivot.rotation.x = -0.20 + Math.sin(phase + 0.8) * 0.14;
                            canvasPivot.rotation.z = Math.sin(phase) * 0.025;
                            lanternGlow.emissiveIntensity = 1.95 + Math.sin(phase * 2) * 0.45;
                        } else if (mode === "idle") {
                            flapPivot.rotation.z = 0.08 + Math.sin(phase) * 0.09;
                            doorPivot.rotation.x = -0.08 + Math.sin(phase) * 0.05;
                            canvasPivot.rotation.z = Math.sin(phase) * 0.012;
                            lanternGlow.emissiveIntensity = 1.75;
                        } else if (mode === "unpowered") {
                            flapPivot.rotation.z = 0.0;
                            doorPivot.rotation.x = 0.0;
                            canvasPivot.rotation.z = 0.0;
                            lanternGlow.emissiveIntensity = 0.0;
                        } else {
                            flapPivot.rotation.z = 0.18;
                            doorPivot.rotation.x = -0.14;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
