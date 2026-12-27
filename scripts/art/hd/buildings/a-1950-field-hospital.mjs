/**
 * Faction A 1950s UNCC Field Hospital (GA-W24, sprite id `a-1950-field-hospital`, 3x2 tiles).
 * Period look (1947-1956 Korean-war mobile army hospital, story panel 1.3):
 * - 3x2 gravel-and-concrete compound plate with timber duckboard walkways and low sandbags.
 * - Half-round olive-grey corrugated steel triage/surgical hut along the west side,
 *   joined via olive canvas connector vestibules to TWO long pitched khaki-canvas ward tents
 *   extending eastward in an unmistakable F-shaped field-hospital silhouette.
 * - Sloped south-west canvas reception awning sheltering two wooden-poled field stretchers
 *   (one draped with a folded pale-blue blanket).
 * - Two-wheeled olive-drab army water trailer ("Water Buffalo") with brass rear tap
 *   manifold and front jockey leg parked on the south-east apron, plus plain stencilled crates.
 * - Steel flagpole at the NE corner flying a pale UN blue flag (`#6FB1E4`) with a crisp
 *   white border (rippling in idle/active, drooping in unpowered/critical).
 * - STRICTLY NO red cross anywhere (protected emblem). Team colour uses targeted arch/eave
 *   and awning-valance bands only.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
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

function createCorrugatedSteelMaterial(THREE, baseHex, seed = 2401) {
    const size = 256;
    const rng = seededRng(seed);
    const albedo = document.createElement("canvas");
    albedo.width = size;
    albedo.height = size;
    const actx = albedo.getContext("2d");

    const bump = document.createElement("canvas");
    bump.width = size;
    bump.height = size;
    const bctx = bump.getContext("2d");

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    const ribs = 20;
    const pitch = size / ribs;
    for (let y = 0; y < size; y++) {
        const wave = Math.sin((y / pitch) * Math.PI * 2);
        const lum = Math.round(wave * 30);
        actx.fillStyle = lum >= 0
            ? `rgba(255,255,255,${(lum / 255) * 0.50})`
            : `rgba(12,14,18,${(-lum / 255) * 0.65})`;
        actx.fillRect(0, y, size, 1);

        const bv = Math.max(0, Math.min(255, Math.round(128 + wave * 108)));
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(0, y, size, 1);
    }

    for (let i = 1; i < 4; i++) {
        const sy = Math.round((size / 4) * i);
        actx.fillStyle = "rgba(18,20,24,0.42)";
        actx.fillRect(0, sy, size, 2);
    }
    for (let i = 0; i < 300; i++) {
        actx.fillStyle = rng() > 0.35 ? "rgba(28,32,26,0.09)" : "rgba(110,74,48,0.10)";
        actx.fillRect(rng() * size, rng() * size, 1 + rng() * 3, 4 + rng() * 12);
    }

    const map = new THREE.CanvasTexture(albedo);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.08,
        roughness: 0.56,
        metalness: 0.50,
        side: THREE.DoubleSide
    });
}

function createWardCanvasMaterial(THREE, baseHex = "#9B9374", seed = 2402) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < size; i += 4) {
        ctx.fillStyle = i % 8 === 0 ? "rgba(255,250,235,0.05)" : "rgba(32,28,18,0.05)";
        ctx.fillRect(0, i, size, 1);
        ctx.fillRect(i, 0, 1, size);
    }
    for (const sx of [64, 128, 192]) {
        ctx.fillStyle = "rgba(36,30,20,0.28)";
        ctx.fillRect(sx, 0, 2, size);
        ctx.fillStyle = "rgba(255,250,235,0.12)";
        ctx.fillRect(sx + 2, 0, 1, size);
    }
    for (let i = 0; i < 420; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(235,226,196,0.10)" : "rgba(58,50,34,0.12)";
        ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 10, 2 + rng() * 8);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createGravelMaterial(THREE, baseHex = "#7A776D", seed = 2403) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2200; i++) {
        const s = 1 + Math.floor(rng() * 3);
        const pick = rng();
        ctx.fillStyle = pick < 0.35
            ? "rgba(44,42,38,0.26)"
            : pick < 0.72
                ? "rgba(182,178,166,0.22)"
                : "rgba(122,110,92,0.24)";
        ctx.fillRect(Math.floor(rng() * size), Math.floor(rng() * size), s, s);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 1.5);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.03 });
}

function createDuckboardMaterial(THREE, seed = 2404) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#33291E";
    ctx.fillRect(0, 0, size, size);

    const slats = 8;
    const pitch = size / slats;
    for (let i = 0; i < slats; i++) {
        const y = Math.round(i * pitch);
        const sh = Math.round((rng() - 0.5) * 18);
        ctx.fillStyle = `rgb(${128 + sh},${98 + sh},${66 + sh})`;
        ctx.fillRect(0, y + 2, size, Math.round(pitch - 3));
        ctx.fillStyle = "#2A241E";
        ctx.fillRect(14, y + Math.round(pitch * 0.5), 3, 3);
        ctx.fillRect(size - 17, y + Math.round(pitch * 0.5), 3, 3);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.05 });
}

function createUnBlueFlagTexture(THREE) {
    const w = 160;
    const h = 104;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    // Crisp white border surrounding solid pale UN blue (#6FB1E4) — NO red cross
    ctx.fillStyle = "#F2F4F6";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#6FB1E4";
    ctx.fillRect(12, 12, w - 24, h - 24);
    // Subtle woven cloth shading
    for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)";
        ctx.fillRect(0, y, w, 1);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.80,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createHutEndWallShape(THREE, radius, kneeHeight) {
    const shape = new THREE.Shape();
    shape.moveTo(-radius, 0);
    shape.lineTo(radius, 0);
    shape.lineTo(radius, kneeHeight);
    shape.absarc(0, kneeHeight, radius, 0, Math.PI, false);
    shape.lineTo(-radius, 0);
    return shape;
}

function addRope(THREE, parent, a, b, mat) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, diff.length(), 5), mat);
    seg.position.copy(va.add(vb).multiplyScalar(0.5));
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(seg);
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7D8079", { seed: 2410, seamCount: 3, rivetDensity: 0.12 });
    const corrSteel = createCorrugatedSteelMaterial(THREE, "#646E62", 2401);
    const endWallMat = materials.createArmorMaterial("#535B50", { seed: 2411, seamCount: 3, rivetDensity: 0.45 });
    const wardCanvas = createWardCanvasMaterial(THREE, "#C5BA94", 2402);
    const wardWallCanvas = createWardCanvasMaterial(THREE, "#9E936E", 2412);
    const vestibuleCanvas = createWardCanvasMaterial(THREE, "#6B6C52", 2413);
    const awningCanvas = createWardCanvasMaterial(THREE, "#D1C6A1", 2414);
    const gravelMat = createGravelMaterial(THREE, "#63625A", 2403);
    const duckMat = createDuckboardMaterial(THREE, 2404);
    const oliveTank = materials.createArmorMaterial("#5D664B", { seed: 2415, seamCount: 2, rivetDensity: 0.42 });
    const oliveCrate = materials.createArmorMaterial("#666D4E", { seed: 2416, seamCount: 2, rivetDensity: 0.08 });
    const woodMat = materials.createArmorMaterial("#755739", { seed: 2417, seamCount: 2, rivetDensity: 0.04 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2A2E33", { seed: 2418, roughness: 0.56, metalness: 0.68 });
    const poleSteel = materials.createMetalMaterial("#9FA7B0", { seed: 2419, roughness: 0.36, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#BE9D4E", { seed: 2420, roughness: 0.34, metalness: 0.80 });
    const rubber = materials.createArmorMaterial("#202226", { seed: 2421, seamCount: 0, rivetDensity: 0.02 });
    const sandbagMat = materials.createArmorMaterial("#A39272", { seed: 2422, seamCount: 1, rivetDensity: 0.02 });
    const blanketBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2423, seamCount: 1, rivetDensity: 0.0 });
    const teamHi = materials.createArmorMaterial("#7BB2DF", { seed: 2424, seamCount: 1, rivetDensity: 0.14 });
    const ropeMat = materials.createArmorMaterial("#8C7A58", { seed: 2425, seamCount: 0, rivetDensity: 0.0 });
    const unFlagMat = createUnBlueFlagTexture(THREE);
    const stretcherCloth = materials.createArmorMaterial("#EDE7D0", { seed: 2426, seamCount: 1, rivetDensity: 0.0 });
    const brickMat = materials.createArmorMaterial("#864B3C", { seed: 2427, seamCount: 2, rivetDensity: 0.04 });

    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#C8C6BE",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.40
    });

    const wardGlow = materials.createEmissiveMaterial("#F7D488", 1.15);
    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.48);
    const surgGlow = materials.createEmissiveMaterial("#E8F2F6", 1.12);
    const emissiveMats = [wardGlow, lampAmber, surgGlow];
    const baseEmissiveIntensities = [1.15, 1.48, 1.12];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#666862",
        curbColor: "#2C2E2B",
        seed: 2400
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Gravel yard infill covering compound
    const gravel = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.03, fullD - 0.24), gravelMat);
    gravel.position.set(0, 0.11, 0);
    gravel.receiveShadow = true;
    body.add(gravel);

    // Subtle concrete apron for water trailer & triage reception
    const seApron = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.035, 0.86), concrete);
    seApron.position.set(0.76, 0.115, 0.86);
    body.add(seApron);

    // --- 1. Corrugated Steel Surgical / Triage Hut (West Wing, N-S) ---
    const hutX = -0.82;
    const hutZ = -0.40;
    const hutR = 0.41;
    const hutKnee = 0.20;
    const hutLen = 1.62;
    const hutBaseY = 0.18;

    const hutPlinth = new THREE.Mesh(new THREE.BoxGeometry(hutR * 2 + 0.10, 0.08, hutLen + 0.08), concrete);
    hutPlinth.position.set(hutX, 0.14, hutZ);
    body.add(hutPlinth);

    for (const sx of [-1, 1]) {
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.06, hutKnee, hutLen), endWallMat);
        knee.position.set(hutX + sx * (hutR - 0.03), hutBaseY + hutKnee * 0.5, hutZ);
        body.add(knee);
    }

    const archGeo = new THREE.CylinderGeometry(hutR, hutR, hutLen, 20, 1, true, Math.PI / 2, Math.PI);
    const hutBarrel = new THREE.Mesh(archGeo, corrSteel);
    hutBarrel.rotation.x = Math.PI / 2;
    hutBarrel.position.set(hutX, hutBaseY + hutKnee, hutZ);
    body.add(hutBarrel);

    // Targeted team-colour arch collar bands on corrugated hut (not whole roof)
    const archBandGeo = new THREE.CylinderGeometry(hutR + 0.014, hutR + 0.014, 0.16, 20, 1, true, Math.PI / 2, Math.PI);
    for (const bz of [-0.62, 0.62]) {
        const band = new THREE.Mesh(archBandGeo, teamHi);
        band.rotation.x = Math.PI / 2;
        band.position.set(hutX, hutBaseY + hutKnee, hutZ + bz);
        markTeam(band);
        body.add(band);
    }

    // Flat riveted steel end walls
    const endShape = createHutEndWallShape(THREE, hutR - 0.015, hutKnee);
    const endGeo = new THREE.ExtrudeGeometry(endShape, { depth: 0.05, bevelEnabled: false });
    const frontWall = new THREE.Mesh(endGeo, endWallMat);
    frontWall.position.set(hutX, hutBaseY, hutZ + hutLen * 0.5 - 0.06);
    body.add(frontWall);
    const backWall = new THREE.Mesh(endGeo, endWallMat);
    backWall.position.set(hutX, hutBaseY, hutZ - hutLen * 0.5 + 0.01);
    body.add(backWall);

    // South double entry doors + bright operating-room transom windows
    const doorZ = hutZ + hutLen * 0.5;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.03), darkSteel);
    doorFrame.position.set(hutX, hutBaseY + 0.21, doorZ - 0.005);
    body.add(doorFrame);
    const doorLight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.02), surgGlow);
    doorLight.position.set(hutX, hutBaseY + 0.22, doorZ + 0.005);
    body.add(doorLight);
    for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.02), woodMat);
        leaf.position.set(hutX + side * 0.08, hutBaseY + 0.18, doorZ + 0.018);
        body.add(leaf);
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.02), surgGlow);
        sWin.position.set(hutX + side * 0.24, hutBaseY + 0.28, doorZ + 0.005);
        body.add(sWin);
    }

    // Small brick chimney collar & stovepipe near north-west ridge
    const pipeX = hutX - 0.18;
    const pipeZ = hutZ - 0.48;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), brickMat);
    collar.position.set(pipeX, hutBaseY + hutKnee + 0.35, pipeZ);
    body.add(collar);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.38, 8), darkSteel);
    pipe.position.set(pipeX, hutBaseY + hutKnee + 0.56, pipeZ);
    body.add(pipe);
    const pipeCap = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.048, 8), darkSteel);
    pipeCap.position.set(pipeX, hutBaseY + hutKnee + 0.77, pipeZ);
    body.add(pipeCap);

    const smokePuffs = [];
    const smokeBaseY = hutBaseY + hutKnee + 0.80;
    for (let p = 0; p < 2; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055 + p * 0.02, 7, 5), smokeMat);
        puff.position.set(pipeX, smokeBaseY + p * 0.11, pipeZ);
        body.add(puff);
        smokePuffs.push({ mesh: puff, idx: p });
    }

    // --- 2. Two Long Pitched Canvas Ward Tents Joined to the Steel Hut ---
    function buildWardTent(cx, cz, length, width, eaveH, ridgeH, teamTag) {
        const g = new THREE.Group();
        g.position.set(cx, 0.125, cz);
        body.add(g);

        // Low duckboard/timber floor edge
        const floor = new THREE.Mesh(new THREE.BoxGeometry(length + 0.04, 0.05, width + 0.04), woodMat);
        floor.position.set(0, 0.025, 0);
        g.add(floor);

        // Canvas side walls
        const walls = new THREE.Mesh(new THREE.BoxGeometry(length, eaveH, width), wardWallCanvas);
        walls.position.set(0, 0.05 + eaveH * 0.5, 0);
        g.add(walls);

        // Pitched canvas roof (two sloped double-sided panels + extruded gable ends)
        const halfW = width * 0.5 + 0.05;
        const rise = ridgeH - eaveH;
        const slopeLen = Math.hypot(halfW, rise);
        const slopeAng = Math.atan2(rise, halfW);

        for (const side of [-1, 1]) {
            const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 0.10, 0.032, slopeLen), wardCanvas);
            roof.position.set(0, 0.05 + eaveH + rise * 0.5, side * (halfW * 0.5));
            roof.rotation.x = side * slopeAng;
            g.add(roof);

            // Narrow team-colour eave trim strip along length (not filling whole roof)
            const trim = new THREE.Mesh(new THREE.BoxGeometry(length + 0.12, 0.042, 0.07), teamHi);
            trim.position.set(0, 0.05 + eaveH + 0.01, side * (halfW + 0.01));
            markTeam(trim);
            g.add(trim);
        }

        // Gable triangular end walls
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-width * 0.5, 0);
        gableShape.lineTo(width * 0.5, 0);
        gableShape.lineTo(0, rise);
        gableShape.closePath();
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.04, bevelEnabled: false });
        gableGeo.rotateY(Math.PI / 2);
        const gEast = new THREE.Mesh(gableGeo, wardWallCanvas);
        gEast.position.set(length * 0.5 - 0.04, 0.05 + eaveH, 0);
        g.add(gEast);
        const gWest = new THREE.Mesh(gableGeo, wardWallCanvas);
        gWest.position.set(-length * 0.5, 0.05 + eaveH, 0);
        g.add(gWest);

        // Ridge pole & team collar strip across east gable end
        const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, length + 0.18, 6), woodMat);
        ridgePole.rotation.z = Math.PI / 2;
        ridgePole.position.set(0, 0.05 + ridgeH + 0.01, 0);
        g.add(ridgePole);
        if (teamTag) {
            const gStripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, width * 0.56), teamHi);
            gStripe.position.set(length * 0.5 + 0.005, 0.05 + eaveH + 0.06, 0);
            markTeam(gStripe);
            g.add(gStripe);
        }

        // South-facing warm ward windows with rolled-up canvas flaps above
        const winCount = Math.max(2, Math.round(length / 0.44));
        for (let i = 0; i < winCount; i++) {
            const wx = -length * 0.34 + (i / Math.max(1, winCount - 1)) * (length * 0.68);
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.02), wardGlow);
            win.position.set(wx, 0.05 + eaveH * 0.56, width * 0.5 + 0.006);
            g.add(win);
            const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 7), awningCanvas);
            flap.rotation.z = Math.PI / 2;
            flap.position.set(wx, 0.05 + eaveH * 0.78, width * 0.5 + 0.028);
            g.add(flap);
        }

        // Guy ropes & wooden stakes along outer sides
        for (const side of [-1, 1]) {
            for (const rx of [-length * 0.38, length * 0.38]) {
                const stakePos = [cx + rx, 0.14, cz + side * (width * 0.5 + 0.20)];
                addRope(THREE, body, [cx + rx, 0.125 + eaveH + 0.02, cz + side * (width * 0.5 + 0.02)], stakePos, ropeMat);
                const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.10, 5), woodMat);
                stake.position.set(stakePos[0], 0.15, stakePos[2]);
                body.add(stake);
            }
        }
    }

    // Long North Ward Tent joined directly to east wall of corrugated hut
    buildWardTent(0.46, -0.78, 1.56, 0.72, 0.34, 0.70, true);
    // Second Long Central/South Ward Tent joined to east wall of corrugated hut
    buildWardTent(0.32, 0.12, 1.32, 0.68, 0.34, 0.68, true);

    // Canvas connector vestibules joining steel hut to both ward tents
    for (const vz of [-0.78, 0.12]) {
        const vest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.36), vestibuleCanvas);
        vest.position.set(-0.38, 0.35, vz);
        body.add(vest);
        const vestRoof = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.40), vestibuleCanvas);
        vestRoof.position.set(-0.38, 0.57, vz);
        body.add(vestRoof);
    }

    // --- 3. South-West Reception Awning Sheltering Two Field Stretchers ---
    const awX = -0.76;
    const awZ = 0.84;
    const awW = 0.96;
    const awD = 0.72;
    const awDeck = new THREE.Mesh(new THREE.BoxGeometry(awW + 0.08, 0.035, awD + 0.16), duckMat);
    awDeck.position.set(awX, 0.132, awZ);
    body.add(awDeck);

    // Four steel support poles
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pH = sz < 0 ? 0.56 : 0.46;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, pH, 6), poleSteel);
            post.position.set(awX + sx * (awW * 0.46), 0.14 + pH * 0.5, awZ + sz * (awD * 0.44));
            body.add(post);
        }
    }
    // Sloped canvas awning roof + narrow team valance strip along front edge
    const awRoof = new THREE.Mesh(new THREE.BoxGeometry(awW + 0.08, 0.03, awD + 0.10), awningCanvas);
    awRoof.position.set(awX, 0.64, awZ);
    awRoof.rotation.x = 0.14;
    body.add(awRoof);
    const awValance = new THREE.Mesh(new THREE.BoxGeometry(awW + 0.08, 0.065, 0.028), teamHi);
    awValance.position.set(awX, 0.575, awZ + awD * 0.5 + 0.04);
    markTeam(awValance);
    body.add(awValance);

    // Two wooden-poled field stretchers under the awning (one with folded pale-blue blanket)
    for (let s = 0; s < 2; s++) {
        const stX = awX - 0.22 + s * 0.44;
        const stZ = awZ + 0.04;
        for (const px of [-0.11, 0.11]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.62, 6), woodMat);
            pole.rotation.x = Math.PI / 2;
            pole.position.set(stX + px, 0.20, stZ);
            body.add(pole);
            for (const fz of [-0.20, 0.20]) {
                const foot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.03), woodMat);
                foot.position.set(stX + px, 0.17, stZ + fz);
                body.add(foot);
            }
        }
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.03, 0.44), stretcherCloth);
        bed.position.set(stX, 0.21, stZ);
        body.add(bed);
        if (s === 0) {
            const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.26), blanketBlue);
            blanket.position.set(stX, 0.235, stZ + 0.05);
            body.add(blanket);
        } else {
            const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.10), blanketBlue);
            pillow.position.set(stX, 0.235, stZ - 0.13);
            body.add(pillow);
        }
    }

    // Amber reception lamp mounted on front-east awning pole
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.025, 0.025), darkSteel);
    lampArm.position.set(awX + awW * 0.46 + 0.04, 0.60, awZ + awD * 0.44);
    body.add(lampArm);
    const recLamp = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), lampAmber);
    recLamp.position.set(awX + awW * 0.46 + 0.08, 0.56, awZ + awD * 0.44);
    body.add(recLamp);

    // Timber duckboard walkway joining awning across front apron toward water trailer & wards
    const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.03, 0.26), duckMat);
    mainWalk.position.set(0.18, 0.135, 0.64);
    body.add(mainWalk);

    // --- 4. Two-Wheeled Army Water Trailer ("Water Buffalo") on SE Apron ---
    const wtX = 0.78;
    const wtZ = 0.90;
    const trailer = new THREE.Group();
    trailer.position.set(wtX, 0.13, wtZ);
    trailer.rotation.y = -0.22;
    body.add(trailer);

    // Steel chassis rails & front drawbar with jockey wheel/leg
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.54), darkSteel);
    chassis.position.set(0, 0.18, 0);
    trailer.add(chassis);
    const drawbar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.34), darkSteel);
    drawbar.position.set(0, 0.18, -0.40);
    trailer.add(drawbar);
    const jockey = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), darkSteel);
    jockey.position.set(0, 0.09, -0.52);
    trailer.add(jockey);

    // Two rubber wheels & mudguards
    for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 12), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.27, 0.15, 0.02);
        trailer.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.11, 8), oliveTank);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(side * 0.27, 0.15, 0.02);
        trailer.add(hub);
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.30), darkSteel);
        fender.position.set(side * 0.27, 0.32, 0.02);
        trailer.add(fender);
    }

    // Elliptical olive-drab riveted water tank & white/blue clean-water band
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.56, 14), oliveTank);
    tank.rotation.x = Math.PI / 2;
    tank.scale.set(1.06, 1.0, 0.90);
    tank.position.set(0, 0.39, 0.02);
    trailer.add(tank);
    const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.218, 0.11, 14, 1, true), blanketBlue);
    tankBand.rotation.x = Math.PI / 2;
    tankBand.scale.set(1.06, 1.0, 0.90);
    tankBand.position.set(0, 0.39, 0.02);
    trailer.add(tankBand);
    // Top fill hatch & rear brass faucet manifold
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8), darkSteel);
    hatch.position.set(0, 0.58, 0.02);
    trailer.add(hatch);
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), brass);
    manifold.position.set(0, 0.28, 0.32);
    trailer.add(manifold);
    for (const fx of [-0.08, 0.08]) {
        const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 6), brass);
        tap.rotation.x = Math.PI / 2;
        tap.position.set(fx, 0.28, 0.36);
        trailer.add(tap);
    }

    // --- 5. Plain Olive Supply Crates & Low Sandbag Edge (NO red cross) ---
    for (const [cx, cy, cz, w, h, d, ry] of [
        [1.18, 0.20, 0.58, 0.22, 0.16, 0.18, 0.08],
        [1.16, 0.34, 0.58, 0.16, 0.12, 0.14, -0.14],
        [-1.26, 0.19, 0.36, 0.20, 0.15, 0.18, 0.12]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), oliveCrate);
        crate.position.set(cx, cy, cz);
        crate.rotation.y = ry;
        body.add(crate);
    }
    for (let i = 0; i < 4; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.11), sandbagMat);
        bag.position.set(-1.32, 0.16, 0.72 + i * 0.16);
        bag.rotation.y = i % 2 === 0 ? 0.05 : -0.04;
        body.add(bag);
    }

    // --- 6. Tall Steel Flagpole with Pale UN Blue Flag & Crisp White Border ---
    const flagX = 1.24;
    const flagZ = -1.04;
    const flagPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.10, 8), concrete);
    flagPlinth.position.set(flagX, 0.17, flagZ);
    body.add(flagPlinth);

    const poleH = 1.52;
    const flagpole = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.028, poleH, 8), poleSteel);
    flagpole.position.set(flagX, 0.22 + poleH * 0.5, flagZ);
    body.add(flagpole);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), brass);
    finial.position.set(flagX, 0.22 + poleH + 0.02, flagZ);
    body.add(finial);

    // Rectangular UN blue flag with white border flying westward (-X)
    const flagRoot = new THREE.Group();
    flagRoot.position.set(flagX - 0.02, 0.22 + poleH - 0.19, flagZ);
    body.add(flagRoot);
    const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.018), unFlagMat);
    flagMesh.position.set(-0.28, 0, 0);
    flagRoot.add(flagMesh);

    // Scaffold, damage scorches, rubble (3x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.32, 2428);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.82, 0.77, -0.35, 0.18, false],
        [0.44, 0.14, 0.68, 0.26, false],
        [0.24, 0.14, -0.28, 0.24, true],
        [0.78, 0.14, 0.90, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2429);
    rubble.scale.set(0.92, 0.88, Math.min(0.90, (fullD - 0.1) / fullD));
    root.add(rubble);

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
                        const t = f / Math.max(1, total);
                        const phase = t * Math.PI * 2;

                        for (const p of smokePuffs) {
                            if (mode === "active" || mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = ((mode === "active" ? t : t * 0.5) + p.idx * 0.5) % 1;
                                p.mesh.position.set(pipeX + cycle * 0.10, smokeBaseY + cycle * 0.22, pipeZ);
                                const sc = (mode === "active" ? 0.76 : 0.54) + cycle * 0.34;
                                p.mesh.scale.set(sc, sc * 0.75, sc);
                            } else {
                                p.mesh.visible = false;
                            }
                        }

                        if (mode === "active") {
                            flagRoot.rotation.set(0, Math.sin(phase) * 0.18, -0.03);
                            wardGlow.emissiveIntensity = 1.28 + Math.sin(phase) * 0.18;
                            surgGlow.emissiveIntensity = 1.32;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.25;
                        } else if (mode === "idle") {
                            flagRoot.rotation.set(0, Math.sin(phase) * 0.10, 0.04);
                            wardGlow.emissiveIntensity = 1.15;
                            surgGlow.emissiveIntensity = 1.12;
                            lampAmber.emissiveIntensity = 1.48;
                        } else if (mode === "unpowered") {
                            flagRoot.rotation.set(0, 0, 0.42);
                            wardGlow.emissiveIntensity = 0.0;
                            surgGlow.emissiveIntensity = 0.0;
                            lampAmber.emissiveIntensity = 0.0;
                        } else {
                            flagRoot.rotation.set(0, 0, 0.34);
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
