/**
 * Faction A 1950s UNCC Civil Affairs Office (GA-W25, sprite id `a-1950-civil-affairs-office`, 2x2 tiles).
 * Real-world inspiration: post-1945 UN civil affairs offices and civilian relief stations.
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Gravel/concrete courtyard pad on `zScaleGroup` (visible in `build f0` & `destroyed`).
 * - Ribbed olive corrugated-steel Nissen/Quonset hut on the north side with a bright
 *   whitewashed south gable front, recessed timber doorway, warm tungsten windows, and
 *   hollow UN pale-blue (`#6FB1E4`) team-marked gable arch trim & awning edge strip.
 * - Sloped porch awning shading two wooden waiting benches.
 * - Freestanding wooden multilingual notice board with pinned paper notices (no text/logos).
 * - Stacked twine-tied relief parcels on low wooden pallets.
 * - Flagpole flying a pale UN blue flag (`#6FB1E4`) with crisp white border (NO red cross!).
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createGravelYardMaterial(THREE, seed = 1801) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#7D7A70";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 32; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(155,150,136,0.20)" : "rgba(82,78,70,0.20)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 34, 12 + rng() * 24, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1600; i++) {
        const d = (rng() - 0.5) * 44;
        const v = Math.max(40, Math.min(220, Math.round(125 + d)));
        ctx.fillStyle = `rgba(${v},${v - 3},${v - 8},0.35)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0.04 });
}

function createCorrugatedOliveMaterial(THREE, baseHex = "#5A624B") {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = "rgba(235,235,215,0.12)";
        ctx.fillRect(x, 0, 3, size);
        ctx.fillStyle = "rgba(22,26,18,0.24)";
        ctx.fillRect(x + 4, 0, 3, size);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 1);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.42, side: THREE.DoubleSide });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 1808, roughness: 0.48, metalness: 0.55 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), steel);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.048, 0.048, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.048, 0.048);
    for (const hy of [0.28, h - 0.08]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, steel);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, steel);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const conc = materials.createArmorMaterial("#8C887E", { seed, seamCount: 1, rivetDensity: 0.0 });
    const olive = materials.createMetalMaterial("#444B38", { seed: seed + 1, roughness: 0.72, metalness: 0.40 });
    const wood = materials.createArmorMaterial("#6B5136", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
    const chunks = [
        [-0.22, 0.14, -0.34, 0.78, 0.22, 0.52, 0.18, olive],
        [0.32, 0.12, -0.18, 0.48, 0.20, 0.44, -0.26, conc],
        [-0.44, 0.09, 0.40, 0.36, 0.12, 0.30, 0.32, wood],
        [0.36, 0.09, 0.42, 0.42, 0.12, 0.28, -0.18, wood]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    const stain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.54, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: "#1A1918", roughness: 1.0, metalness: 0 })
    );
    stain.position.set(-0.08, 0.09, -0.16);
    g.add(stain);
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2 }) {
    const { markTeam } = materials;

    const gravelMat = createGravelYardMaterial(THREE, 1801);
    const hutMat = createCorrugatedOliveMaterial(THREE, "#5B644C");
    const whitewash = materials.createArmorMaterial("#E5E0D4", { seed: 1803, seamCount: 2, rivetDensity: 0.0 });
    const concrete = materials.createArmorMaterial("#8D8E86", { seed: 1804, seamCount: 2, rivetDensity: 0.08 });
    const timber = materials.createArmorMaterial("#876743", { seed: 1805, seamCount: 2, rivetDensity: 0.04 });
    const timberDark = materials.createArmorMaterial("#5D442B", { seed: 1806, seamCount: 2, rivetDensity: 0.04 });
    const darkSteel = materials.createMetalMaterial("#2E3330", { seed: 1807, roughness: 0.56, metalness: 0.65 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 1809, seamCount: 1, rivetDensity: 0.08 });
    const awningCanvas = materials.createArmorMaterial("#B8AF91", { seed: 1810, seamCount: 3, rivetDensity: 0.0 });
    const cardboard = materials.createArmorMaterial("#B38C5C", { seed: 1811, seamCount: 2, rivetDensity: 0.0 });
    const twine = materials.createArmorMaterial("#DFD4B8", { seed: 1812, seamCount: 0, rivetDensity: 0.0 });
    const paperWhite = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.90, metalness: 0.0 });
    const paperBlue = new THREE.MeshStandardMaterial({ color: "#7CB8E6", roughness: 0.88, metalness: 0.0 });
    const paperOchre = new THREE.MeshStandardMaterial({ color: "#DEC478", roughness: 0.88, metalness: 0.0 });

    const winGlow = materials.createEmissiveMaterial("#FFE09C", 1.25);
    const porchLampGlow = materials.createEmissiveMaterial("#FFD578", 1.45);
    const emissiveMats = [winGlow, porchLampGlow];
    const baseEmissiveIntensities = [1.25, 1.45];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Courtyard pad stays visible during build f0 and destroyed
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 1.86), gravelMat);
    pad.position.set(0, 0.04, 0);
    zScaleGroup.add(pad);
    const walkApron = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.03, 0.62), concrete);
    walkApron.position.set(-0.14, 0.09, 0.24);
    zScaleGroup.add(walkApron);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- Corrugated-Steel Nissen/Quonset Hut (North side, axis E-W or N-S -> N-S facing South!) ---
    const hutX = -0.16;
    const hutZ = -0.30;
    const hutR = 0.56;
    const hutLen = 0.92;
    const baseH = 0.20;

    // Concrete foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hutR * 2 + 0.08, baseH, hutLen + 0.08), concrete);
    plinth.position.set(hutX, 0.08 + baseH * 0.5, hutZ);
    body.add(plinth);

    // Half-cylinder corrugated olive Quonset shell (axis along Z, open front & rear filled by end walls)
    const archGeo = new THREE.CylinderGeometry(hutR, hutR, hutLen, 20, 1, true, -Math.PI * 0.5, Math.PI);
    archGeo.rotateX(-Math.PI * 0.5);
    const hutShell = new THREE.Mesh(archGeo, hutMat);
    hutShell.position.set(hutX, 0.08 + baseH, hutZ);
    body.add(hutShell);

    // External dark-steel structural arch hoops
    for (const rz of [-0.34, 0.0, 0.34]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(hutR + 0.015, 0.025, 6, 18, Math.PI), darkSteel);
        rib.position.set(hutX, 0.08 + baseH, hutZ + rz);
        body.add(rib);
    }
    // Small sheet-metal ridge ventilator
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), darkSteel);
    vent.position.set(hutX, 0.08 + baseH + hutR + 0.05, hutZ - 0.12);
    body.add(vent);

    // Bright whitewashed front (south) gable end wall + rear wall
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-hutR + 0.01, 0);
    for (let i = 0; i <= 18; i++) {
        const a = Math.PI - (i / 18) * Math.PI;
        gableShape.lineTo(Math.cos(a) * (hutR - 0.01), Math.sin(a) * (hutR - 0.01));
    }
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.08, bevelEnabled: false });

    const frontWall = new THREE.Mesh(gableGeo, whitewash);
    frontWall.position.set(hutX, 0.08 + baseH, hutZ + hutLen * 0.5 - 0.07);
    body.add(frontWall);
    const backWall = new THREE.Mesh(gableGeo, whitewash);
    backWall.position.set(hutX, 0.08 + baseH, hutZ - hutLen * 0.5 - 0.01);
    body.add(backWall);

    // Hollow UN pale-blue team-marked arch trim rim framing the whitewashed front gable
    const frontRim = new THREE.Mesh(new THREE.TorusGeometry(hutR + 0.022, 0.042, 7, 18, Math.PI), unBlue);
    frontRim.position.set(hutX, 0.08 + baseH, hutZ + hutLen * 0.5 + 0.01);
    markTeam(frontRim);
    body.add(frontRim);

    // Front recessed timber doorway & dual warm tungsten office windows
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.05), timberDark);
    doorFrame.position.set(hutX, 0.08 + baseH + 0.21, hutZ + hutLen * 0.5 + 0.015);
    body.add(doorFrame);
    const doorWarm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.055), winGlow);
    doorWarm.position.set(hutX, 0.08 + baseH + 0.28, hutZ + hutLen * 0.5 + 0.02);
    body.add(doorWarm);
    for (const sx of [-0.30, 0.30]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), winGlow);
        win.position.set(hutX + sx, 0.08 + baseH + 0.24, hutZ + hutLen * 0.5 + 0.015);
        body.add(win);
    }

    // --- Sloped Canvas Porch Awning & Wooden Waiting Benches ---
    const awW = 1.06;
    const awD = 0.34;
    const awGroup = new THREE.Group();
    awGroup.position.set(hutX, 0.70, hutZ + hutLen * 0.5 + awD * 0.5 - 0.02);
    awGroup.rotation.x = 0.20;
    body.add(awGroup);
    const awCloth = new THREE.Mesh(new THREE.BoxGeometry(awW, 0.035, awD), awningCanvas);
    awGroup.add(awCloth);
    // Targeted UN blue front valance strip along awning lip
    const awTrim = new THREE.Mesh(new THREE.BoxGeometry(awW + 0.02, 0.075, 0.04), unBlue);
    awTrim.position.set(0, -0.02, awD * 0.5);
    markTeam(awTrim);
    awGroup.add(awTrim);

    for (const sx of [-0.46, 0.46]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.58, 6), darkSteel);
        post.position.set(hutX + sx, 0.37, hutZ + hutLen * 0.5 + awD - 0.05);
        body.add(post);
    }

    // Porch dispatch lamp under awning
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), porchLampGlow);
    lamp.position.set(hutX, 0.64, hutZ + hutLen * 0.5 + 0.12);
    body.add(lamp);

    // Two wooden waiting benches facing the courtyard
    for (const bx of [-0.44, 0.16]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.12), timber);
        seat.position.set(bx, 0.21, 0.34);
        body.add(seat);
        for (const lx of [-0.12, 0.12]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.10), timberDark);
            leg.position.set(bx + lx, 0.14, 0.34);
            body.add(leg);
        }
    }

    // --- Freestanding Multi-Column Multilingual Notice Board (SE corner) ---
    const nbX = 0.54;
    const nbZ = 0.50;
    const nbPivot = new THREE.Group();
    nbPivot.position.set(nbX, 0.08, nbZ);
    nbPivot.rotation.y = 0.08;
    body.add(nbPivot);
    for (const sx of [-0.20, 0.20]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.04), timberDark);
        post.position.set(sx, 0.27, 0);
        nbPivot.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.04), timber);
    board.position.set(0, 0.38, 0);
    nbPivot.add(board);
    const boardCap = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.036, 0.06), unBlue);
    boardCap.position.set(0, 0.54, 0);
    markTeam(boardCap);
    nbPivot.add(boardCap);
    // 3 columns of abstract pinned multilingual paper notices (no logos/text)
    for (const [px, py, pw, ph, mat] of [
        [-0.14, 0.42, 0.10, 0.12, paperWhite],
        [-0.14, 0.30, 0.09, 0.06, paperOchre],
        [0.00, 0.40, 0.10, 0.14, paperBlue],
        [0.14, 0.43, 0.10, 0.09, paperWhite],
        [0.14, 0.31, 0.10, 0.09, paperOchre]
    ]) {
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.015), mat);
        sheet.position.set(px, py, 0.025);
        nbPivot.add(sheet);
    }

    // --- Stacked Relief Parcels Tied with Twine on Low Pallet (SW corner) ---
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.38), timberDark);
    pallet.position.set(-0.62, 0.10, 0.58);
    body.add(pallet);
    for (const [px, py, pz, sx, sy, sz, ry] of [
        [-0.72, 0.20, 0.56, 0.22, 0.16, 0.20, 0.06],
        [-0.50, 0.19, 0.60, 0.20, 0.14, 0.18, -0.10],
        [-0.64, 0.34, 0.58, 0.20, 0.14, 0.18, 0.22]
    ]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), cardboard);
        box.position.set(px, py, pz);
        box.rotation.y = ry;
        body.add(box);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.015, sy + 0.012, 0.028), twine);
        strap.position.set(px, py, pz);
        strap.rotation.y = ry;
        body.add(strap);
    }

    // --- Flagpole Flying Pale UN Blue Flag (#6FB1E4) with White Border (NO red cross!) ---
    const poleX = 0.68;
    const poleZ = -0.56;
    const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.10, 8), concrete);
    poleBase.position.set(poleX, 0.13, poleZ);
    body.add(poleBase);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 1.12, 7), darkSteel);
    pole.position.set(poleX, 0.72, poleZ);
    body.add(pole);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), whitewash);
    finial.position.set(poleX, 1.30, poleZ);
    body.add(finial);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(poleX, 1.14, poleZ);
    body.add(flagPivot);
    const flagWhiteBorder = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.02), paperWhite);
    flagWhiteBorder.position.set(-0.18, 0, 0);
    flagPivot.add(flagWhiteBorder);
    const flagField = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.026), unBlue);
    flagField.position.set(-0.18, 0, 0);
    markTeam(flagField);
    flagPivot.add(flagField);

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.18);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hutX + 0.12, 0.84, hutZ + 0.04, 0.22, false],
        [0.06, 0.12, 0.34, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1819);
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
                        if (mode === "idle") {
                            flagPivot.rotation.y = 0.28 + Math.sin(phase) * 0.12;
                            porchLampGlow.emissiveIntensity = 1.35 + Math.sin(phase) * 0.18;
                        } else if (mode === "active") {
                            flagPivot.rotation.y = 0.28 + Math.sin(phase) * 0.34;
                            porchLampGlow.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.1;
                            winGlow.emissiveIntensity = 1.45 + Math.sin(phase) * 0.35;
                        } else {
                            flagPivot.rotation.y = 0.28;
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
