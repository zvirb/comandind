/**
 * Shared Three.js HD PBR models for CV33 1950s terrace row houses (5 families,
 * dry & snow, seamless flush party walls, half-floor slope stepping, curtains,
 * chimney pots, bricked-up windows, repaired roofs, bombed wallpaper/fireplace
 * gaps) and 6 modular 1x1 backyard pieces.
 *
 * Also backs CV12 `n-1950-row-house` (`brick-terrace`, variant 0) so the row
 * house is never drawn twice.
 *
 * Period look 1947–1956: brick, plaster, grey Alpine stone, slate/clay tiles,
 * wrought iron, cast steel, painted timber. Zero team colour (`team: false`),
 * invented generic shop names only, zero real brands.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addDrainpipe,
    addLamp,
    addSign,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createGroundMaterial,
    createRoofTileMaterial,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";
import { markPaintChannel } from "/hd/civilian-house.mjs";
import { TERRACE_FAMILIES, generateTerraceHouseSpec } from "/hd/civilian-recipes.mjs";

const SNOW_HEX = "#E7EDF3";

function makeParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null
    };
}

function createSnowMat(THREE, tint = SNOW_HEX) {
    return new THREE.MeshStandardMaterial({ color: tint, roughness: 0.80, metalness: 0.02 });
}

function createWallpaperMaterial(THREE, baseHex = "#C4A8A1", seed = 7) {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle faded 1950s vertical stripes + tiny floral diamonds
    ctx.fillStyle = "rgba(255,250,240,0.22)";
    for (let x = 0; x < size; x += 8) {
        ctx.fillRect(x, 0, 3, size);
    }
    ctx.fillStyle = "rgba(92,70,58,0.16)";
    for (let y = 4; y < size; y += 12) {
        for (let x = 4; x < size; x += 12) {
            ctx.fillRect(x, y, 2, 2);
        }
    }
    // Scorch/damp vignette near bottom and outer plaster edges
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, "rgba(42,36,30,0.34)");
    grad.addColorStop(0.25, "rgba(42,36,30,0.06)");
    grad.addColorStop(0.85, "rgba(42,36,30,0.12)");
    grad.addColorStop(1, "rgba(28,24,20,0.44)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Diagonal crack hinting at bomb blast
    ctx.strokeStyle = `rgba(38,32,28,${0.32 + (seed % 3) * 0.08})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(seed % 16, 4);
    ctx.lineTo(size * 0.45, size * 0.42);
    ctx.lineTo(size * 0.68, size * 0.85);
    ctx.stroke();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0.01 });
}

function createCurtainTexture(THREE, style, lit) {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = lit ? "#FFD58E" : "#1C232B";
    ctx.fillRect(0, 0, size, size);

    const cloth = lit ? "rgba(246,238,220,0.88)" : "rgba(182,178,168,0.68)";
    const fold = lit ? "rgba(195,172,138,0.50)" : "rgba(96,94,88,0.45)";
    ctx.fillStyle = cloth;

    if (style === "cafe-curtain") {
        ctx.fillRect(0, size * 0.52, size, size * 0.48);
        ctx.fillStyle = fold;
        for (let x = 6; x < size; x += 10) ctx.fillRect(x, size * 0.52, 2, size * 0.48);
    } else if (style === "half-drawn") {
        ctx.fillRect(0, 0, size * 0.55, size);
        ctx.fillRect(size * 0.80, 0, size * 0.20, size);
        ctx.fillStyle = fold;
        for (let x = 6; x < size * 0.55; x += 9) ctx.fillRect(x, 0, 2, size);
    } else if (style === "tied-back") {
        for (const side of [0, 1]) {
            ctx.beginPath();
            const sx = side === 0 ? 0 : size;
            const dir = side === 0 ? 1 : -1;
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx + dir * size * 0.34, 0);
            ctx.lineTo(sx + dir * size * 0.16, size * 0.58);
            ctx.lineTo(sx + dir * size * 0.30, size);
            ctx.lineTo(sx, size);
            ctx.closePath();
            ctx.fill();
        }
    } else {
        // lace-pair
        ctx.fillRect(0, 0, size * 0.24, size);
        ctx.fillRect(size * 0.76, 0, size * 0.24, size);
        ctx.fillStyle = fold;
        ctx.fillRect(size * 0.08, 0, 2, size);
        ctx.fillRect(size * 0.88, 0, 2, size);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return map;
}

function addTerraceWindow(THREE, parent, stateParts, {
    x, y, z,
    width = 0.20,
    height = 0.26,
    frameColor = "#EAE4D8",
    sillColor = "#CFC6B6",
    shutterColor = "#3B5241",
    withShutters = false,
    curtainStyle = "lace-pair",
    snow = false,
    rotY = 0,
    neglected = false,
    glowColor = "#FFD38A"
}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);

    const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.72, metalness: 0.08 });
    const sillMat = new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.88 });
    const darkMap = createCurtainTexture(THREE, curtainStyle, false);
    const litMap = createCurtainTexture(THREE, curtainStyle, true);

    const darkGlassMat = new THREE.MeshStandardMaterial({ map: darkMap, roughness: 0.28, metalness: 0.18 });
    const litMat = new THREE.MeshStandardMaterial({
        map: litMap,
        color: "#FFFFFF",
        emissive: glowColor,
        emissiveMap: litMap,
        emissiveIntensity: 1.15,
        roughness: 0.22
    });
    stateParts.emissiveMats.push(litMat);
    stateParts.baseEmissiveIntensities.push(1.15);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.055, height + 0.055, 0.045), frameMat);
    g.add(frame);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.09, 0.042, 0.062), sillMat);
    lintel.position.set(0, height * 0.5 + 0.032, 0.015);
    g.add(lintel);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.09, 0.036, 0.075), sillMat);
    sill.position.set(0, -height * 0.5 - 0.025, 0.022);
    g.add(sill);

    if (snow) {
        const sCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.09, 0.026, 0.068), createSnowMat(THREE));
        sCap.position.set(0, -height * 0.5 - 0.002, 0.026);
        g.add(sCap);
    }

    const darkPane = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.018), darkGlassMat);
    darkPane.position.z = 0.020;
    g.add(darkPane);

    const litPane = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.022), litMat);
    litPane.position.z = 0.024;
    markNightGlow(litPane, glowColor);
    g.add(litPane);
    stateParts.nightGlowMeshes.push(litPane);

    // Sash meeting rail + narrow vertical glazing bar
    const barH = new THREE.Mesh(new THREE.BoxGeometry(width, 0.016, 0.030), frameMat);
    barH.position.set(0, 0.01, 0.030);
    g.add(barH);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.014, height, 0.030), frameMat);
    barV.position.z = 0.030;
    g.add(barV);

    if (withShutters) {
        const shutterMat = new THREE.MeshStandardMaterial({ color: shutterColor, roughness: 0.82, metalness: 0.04 });
        const sw = width * 0.44;
        for (const side of [-1, 1]) {
            const openS = new THREE.Mesh(new THREE.BoxGeometry(sw, height, 0.022), shutterMat);
            openS.position.set(side * (width * 0.5 + sw * 0.5 + 0.02), 0, 0.030);
            if (neglected && side > 0) openS.rotation.z = -0.14;
            markPaintChannel(openS, "trim");
            g.add(openS);
            stateParts.shuttersOpen.push(openS);

            const closedS = new THREE.Mesh(new THREE.BoxGeometry(width * 0.49, height, 0.022), shutterMat);
            closedS.position.set(side * width * 0.255, 0, 0.033);
            markPaintChannel(closedS, "trim");
            g.add(closedS);
            stateParts.shuttersClosed.push(closedS);

            const brokenS = new THREE.Mesh(new THREE.BoxGeometry(sw, height, 0.022), shutterMat);
            brokenS.position.set(side * (width * 0.5 + sw * 0.34), side > 0 ? -0.04 : 0.02, 0.038);
            brokenS.rotation.z = side > 0 ? -0.44 : 0.22;
            markPaintChannel(brokenS, "trim");
            g.add(brokenS);
            stateParts.shuttersBroken.push(brokenS);
        }
    }
    return g;
}

function addBrickedWindow(THREE, parent, { x, y, z, width = 0.20, height = 0.26, sillColor = "#CFC6B6", brickColor = "#6F4336", snow = false, seed = 11 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);

    const sillMat = new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.9 });
    const infillMat = createWallMaterial(THREE, "brick", brickColor, { seed, repeatX: 1, repeatY: 1 });

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.042, 0.058), sillMat);
    lintel.position.set(0, height * 0.5 + 0.026, 0.015);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.036, 0.072), sillMat);
    sill.position.set(0, -height * 0.5 - 0.024, 0.020);
    const infill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, height + 0.01, 0.028), infillMat);
    infill.position.z = 0.008;
    g.add(lintel, sill, infill);

    if (snow) {
        const sCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.024, 0.064), createSnowMat(THREE));
        sCap.position.set(0, -height * 0.5 - 0.002, 0.024);
        g.add(sCap);
    }
    return g;
}

function addTerraceDoor(THREE, parent, stateParts, {
    x, y, z,
    width = 0.20,
    height = 0.34,
    doorColor = "#3B5241",
    trimColor = "#EAE4D8",
    sillColor = "#B8B0A2",
    withLamp = true,
    withSteps = false,
    snow = false,
    kit
}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);

    const frameMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.76 });
    const doorMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.78, metalness: 0.06 });
    const fanMat = new THREE.MeshStandardMaterial({
        color: "#FFE2A4",
        emissive: "#FFB84D",
        emissiveIntensity: 1.0,
        roughness: 0.25
    });
    stateParts.emissiveMats.push(fanMat);
    stateParts.baseEmissiveIntensities.push(1.0);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.07, height + 0.06, 0.055), frameMat);
    g.add(frame);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.80, 0.036), doorMat);
    leaf.position.set(0, -height * 0.10, 0.024);
    markPaintChannel(leaf, "trim");
    g.add(leaf);

    // Glazed fanlight transom above door
    const fanlight = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, height * 0.16, 0.026), fanMat);
    fanlight.position.set(0, height * 0.40, 0.026);
    markNightGlow(fanlight, "#FFB84D");
    g.add(fanlight);
    stateParts.nightGlowMeshes.push(fanlight);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 5), new THREE.MeshStandardMaterial({ color: "#C9A85E", metalness: 0.75, roughness: 0.25 }));
    knob.position.set(width * 0.28, -height * 0.12, 0.048);
    g.add(knob);

    if (withSteps) {
        const stepMat = new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.90 });
        const railMat = new THREE.MeshStandardMaterial({ color: "#272B30", roughness: 0.50, metalness: 0.65 });
        for (let i = 0; i < 3; i++) {
            const st = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.048, 0.095 + (2 - i) * 0.075), stepMat);
            st.position.set(0, -height * 0.5 - 0.02 - (2 - i) * 0.048, 0.07 + (2 - i) * 0.04);
            g.add(st);
        }
        // Wrought-iron entrance railings flanking steps
        for (const sx of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.20, 0.020), railMat);
            post.position.set(sx * (width * 0.5 + 0.07), -height * 0.5 + 0.02, 0.22);
            g.add(post);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.020, 0.22), railMat);
            rail.position.set(sx * (width * 0.5 + 0.07), -height * 0.5 + 0.12, 0.13);
            rail.rotation.x = 0.26;
            g.add(rail);
        }
        if (snow) {
            const sCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.022, 0.18), createSnowMat(THREE));
            sCap.position.set(0, -height * 0.5 + 0.01, 0.10);
            g.add(sCap);
        }
    } else {
        const threshold = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.04, 0.11), new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.90 }));
        threshold.position.set(0, -height * 0.5 + 0.01, 0.06);
        g.add(threshold);
    }

    if (withLamp) {
        addLamp(THREE, parent, stateParts, {
            x,
            y: y + height * 0.5 + 0.10,
            z: z + 0.055,
            color: kit.lampColor,
            scale: 0.85
        });
    }
    return g;
}

function addTerraceChimneyPots(THREE, parent, stateParts, { x, y, z, potCount = 2, brickColor = "#754336", snow = false }) {
    const stackW = 0.14 + potCount * 0.075;
    const stackH = 0.30;
    const stackMat = new THREE.MeshStandardMaterial({ color: brickColor, roughness: 0.92 });
    const stack = new THREE.Mesh(new THREE.BoxGeometry(stackW, stackH, 0.16), stackMat);
    stack.position.set(x, y + stackH * 0.5, z);
    parent.add(stack);

    const corbel = new THREE.Mesh(new THREE.BoxGeometry(stackW + 0.04, 0.04, 0.20), new THREE.MeshStandardMaterial({ color: "#4A4540", roughness: 0.88 }));
    corbel.position.set(x, y + stackH + 0.02, z);
    parent.add(corbel);

    if (snow) {
        const sCap = new THREE.Mesh(new THREE.BoxGeometry(stackW + 0.04, 0.026, 0.19), createSnowMat(THREE));
        sCap.position.set(x, y + stackH + 0.05, z);
        parent.add(sCap);
    }

    const potMat = new THREE.MeshStandardMaterial({ color: "#A2583D", roughness: 0.82 });
    for (let i = 0; i < potCount; i++) {
        const px = x + (i - (potCount - 1) * 0.5) * 0.09;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.13, 7), potMat);
        pot.position.set(px, y + stackH + 0.10, z);
        parent.add(pot);
    }

    // Smoke puffs rising gently from the pots in `lit` state
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#D6D4CF", roughness: 1.0, transparent: true, opacity: 0.58 });
    for (let i = 0; i < 2; i++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.058, 0), smokeMat);
        const basePos = { x, y: y + stackH + 0.22, z };
        puff.position.set(basePos.x, basePos.y + i * 0.14, basePos.z);
        puff.userData.basePos = basePos;
        parent.add(puff);
        stateParts.smokePuffs.push(puff);
    }
}

function addTerraceGroundPlate(THREE, { widthTiles = 1, heightTiles = 2, leftShared, rightShared, snow = false, kit, seed = 101 }) {
    const plate = new THREE.Group();
    const depth = heightTiles * Z_DEPTH_SCALE;
    const curbMat = new THREE.MeshStandardMaterial({ color: kit.curbColor, roughness: 0.92 });
    const groundMat = createGroundMaterial(THREE, kit.groundKind, kit.groundColor, seed);
    groundMat.map.repeat.set(widthTiles, heightTiles);
    groundMat.bumpMap.repeat.set(widthTiles, heightTiles);

    const base = new THREE.Mesh(new THREE.BoxGeometry(widthTiles, 0.07, depth), curbMat);
    base.position.set(0, 0.035, 0);
    base.receiveShadow = true;
    plate.add(base);

    const insetL = leftShared ? 0 : 0.04;
    const insetR = rightShared ? 0 : 0.04;
    const topW = widthTiles - insetL - insetR;
    const topCx = (insetL - insetR) * 0.5;
    const top = new THREE.Mesh(new THREE.BoxGeometry(topW, 0.03, depth - 0.08), snow ? createSnowMat(THREE, "#E0E6ED") : groundMat);
    top.position.set(topCx, 0.085, 0);
    top.receiveShadow = true;
    plate.add(top);

    return plate;
}

function addIronBalcony(THREE, parent, { x = 0, y, z, width = 0.86, depth = 0.17, snow = false }) {
    const ironMat = new THREE.MeshStandardMaterial({ color: "#262B30", roughness: 0.52, metalness: 0.68 });
    const slabMat = new THREE.MeshStandardMaterial({ color: "#B8B0A2", roughness: 0.86 });

    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), slabMat);
    slab.position.set(x, y, z + depth * 0.5);
    parent.add(slab);

    // Underside cast-iron scroll brackets
    for (const sx of [-1, 0, 1]) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, depth * 0.72), ironMat);
        br.position.set(x + sx * (width * 0.36), y - 0.055, z + depth * 0.36);
        parent.add(br);
    }

    // Top & bottom lace railing bars + vertical balusters + diamond filigree
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.022, 0.024), ironMat);
    topRail.position.set(x, y + 0.15, z + depth - 0.015);
    parent.add(topRail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.014, 0.018), ironMat);
    midRail.position.set(x, y + 0.075, z + depth - 0.015);
    parent.add(midRail);

    const bars = 9;
    for (let i = 0; i < bars; i++) {
        const bx = x - width * 0.46 + (width * 0.92 * i) / (bars - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.14, 0.016), ironMat);
        post.position.set(bx, y + 0.08, z + depth - 0.015);
        parent.add(post);
        if (i < bars - 1) {
            const lace = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.014), ironMat);
            lace.position.set(bx + width * 0.46 / (bars - 1), y + 0.08, z + depth - 0.015);
            lace.rotation.z = Math.PI / 4;
            parent.add(lace);
        }
    }
    for (const sx of [-1, 1]) {
        const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, depth), ironMat);
        sideRail.position.set(x + sx * (width * 0.5 - 0.01), y + 0.15, z + depth * 0.5);
        parent.add(sideRail);
    }

    if (snow) {
        const sCap = new THREE.Mesh(new THREE.BoxGeometry(width, 0.024, depth * 0.85), createSnowMat(THREE));
        sCap.position.set(x, y + 0.028, z + depth * 0.46);
        parent.add(sCap);
    }
}

function addTerraceRoof(THREE, parent, {
    cx, cz, w, d, baseY,
    roofType,
    wallMat,
    roofMat,
    trimMat,
    leftShared,
    rightShared,
    deepEaves = false,
    hasHoistBeam = false,
    hasDormer = false,
    repairedRoof = false,
    snow = false,
    seed = 77
}) {
    const group = new THREE.Group();
    group.position.set(cx, baseY, cz);
    parent.add(group);

    const snowMat = createSnowMat(THREE);
    const activeRoofMat = snow ? snowMat : roofMat;
    const eaveOverL = leftShared ? 0 : (deepEaves ? 0.11 : 0.05);
    const eaveOverR = rightShared ? 0 : (deepEaves ? 0.11 : 0.05);
    const roofW = w + eaveOverL + eaveOverR;
    const roofCx = (eaveOverR - eaveOverL) * 0.5;
    const frontOver = deepEaves ? 0.16 : 0.08;

    let topY = baseY + 0.34;

    if (roofType === "gable-side") {
        const pitchH = deepEaves ? 0.44 : 0.38;
        const slopeLen = Math.hypot(d * 0.5 + frontOver, pitchH);
        const angle = Math.atan2(pitchH, d * 0.5 + frontOver);
        for (const side of [-1, 1]) {
            const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.065, slopeLen), activeRoofMat);
            slope.position.set(roofCx, pitchH * 0.5, side * (d * 0.25 + frontOver * 0.25));
            slope.rotation.x = side * angle;
            group.add(slope);
        }
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.075, 0.08), snow ? snowMat : trimMat);
        ridge.position.set(roofCx, pitchH + 0.015, 0);
        group.add(ridge);

        // Triangular gable ends on exposed outer sides only
        const gShape = new THREE.Shape();
        gShape.moveTo(-d * 0.5, 0);
        gShape.lineTo(d * 0.5, 0);
        gShape.lineTo(0, pitchH);
        gShape.closePath();
        const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.06, bevelEnabled: false });
        gGeo.rotateY(Math.PI / 2);
        if (!leftShared) {
            const gL = new THREE.Mesh(gGeo, wallMat);
            gL.position.set(-w * 0.5, 0, 0);
            markPaintChannel(gL, "wall");
            group.add(gL);
        }
        if (!rightShared) {
            const gR = new THREE.Mesh(gGeo, wallMat);
            gR.position.set(w * 0.5 - 0.06, 0, 0);
            markPaintChannel(gR, "wall");
            group.add(gR);
        }

        // Raised masonry party-wall firebreak cap along shared edges (subtle seam-less joint)
        for (const [isShared, sx] of [[leftShared, -w * 0.5], [rightShared, w * 0.5]]) {
            if (!isShared) continue;
            const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.036, pitchH * 0.55, d * 0.96), trimMat);
            parapet.position.set(sx, pitchH * 0.26, 0);
            group.add(parapet);
        }

        if (repairedRoof) {
            const patchMat = new THREE.MeshStandardMaterial({ color: snow ? "#CFD7DF" : "#7D5844", roughness: 0.82 });
            const patch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.08, slopeLen * 0.52), patchMat);
            patch.position.set(w * 0.14, pitchH * 0.48 + 0.015, d * 0.25 + frontOver * 0.20);
            patch.rotation.x = angle;
            group.add(patch);
        }
        topY = baseY + pitchH * 0.72;
    } else if (roofType === "mansard" || roofType === "hipped") {
        // Explicit axis-aligned truncated pyramid (mansard) or hipped roof — avoids
        // non-uniform scaling skew on rotated CylinderGeometry.
        const skirtH = roofType === "mansard" ? 0.30 : 0.36;
        const hw = roofW * 0.5;
        const hd = (d + 0.06) * 0.5;
        const tw = roofType === "mansard" ? hw * 0.74 : hw * 0.42;
        const td = roofType === "mansard" ? hd * 0.74 : hd * 0.06;

        const positions = new Float32Array([
            // Front (+Z)
            -hw, 0, hd,   hw, 0, hd,   tw, skirtH, td,
            -hw, 0, hd,   tw, skirtH, td,  -tw, skirtH, td,
            // Back (-Z)
            hw, 0, -hd,  -hw, 0, -hd,  -tw, skirtH, -td,
            hw, 0, -hd,  -tw, skirtH, -td,   tw, skirtH, -td,
            // Right (+X)
            hw, 0, hd,    hw, 0, -hd,   tw, skirtH, -td,
            hw, 0, hd,    tw, skirtH, -td,  tw, skirtH, td,
            // Left (-X)
            -hw, 0, -hd,  -hw, 0, hd,  -tw, skirtH, td,
            -hw, 0, -hd,  -tw, skirtH, td, -tw, skirtH, -td,
            // Top flat deck
            -tw, skirtH, td,   tw, skirtH, td,   tw, skirtH, -td,
            -tw, skirtH, td,   tw, skirtH, -td, -tw, skirtH, -td
        ]);
        const uvs = new Float32Array([
            0, 0, 1, 0, 0.85, 1, 0, 0, 0.85, 1, 0.15, 1,
            0, 0, 1, 0, 0.85, 1, 0, 0, 0.85, 1, 0.15, 1,
            0, 0, 1, 0, 0.85, 1, 0, 0, 0.85, 1, 0.15, 1,
            0, 0, 1, 0, 0.85, 1, 0, 0, 0.85, 1, 0.15, 1,
            0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1
        ]);
        const roofGeo = new THREE.BufferGeometry();
        roofGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        roofGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        roofGeo.computeVertexNormals();
        const skirt = new THREE.Mesh(roofGeo, activeRoofMat);
        skirt.position.set(roofCx, 0, 0);
        group.add(skirt);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(tw * 2 + 0.02, 0.045, td * 2 + 0.02), snow ? snowMat : trimMat);
        cap.position.set(roofCx, skirtH + 0.015, 0);
        group.add(cap);

        if (repairedRoof) {
            const patchMat = new THREE.MeshStandardMaterial({ color: snow ? "#CBD3DC" : "#7B6B5C", roughness: 0.82 });
            const patch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.04, 0.24), patchMat);
            patch.position.set(-w * 0.12, skirtH * 0.52, hd - 0.12);
            patch.rotation.x = Math.atan2(skirtH, hd - td) - Math.PI * 0.5;
            group.add(patch);
        }
        topY = baseY + skirtH + 0.04;
    } else {
        // Canal street-facing gables: stepped-gable, curved-gable, gable-street
        const pitchH = 0.46;
        const slopeLen = Math.hypot(w * 0.5 + 0.02, pitchH);
        const angle = Math.atan2(pitchH, w * 0.5 + 0.02);
        for (const side of [-1, 1]) {
            const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.065, d), activeRoofMat);
            slope.position.set(side * (w * 0.25 + 0.01), pitchH * 0.5, 0);
            slope.rotation.z = -side * angle;
            group.add(slope);
        }
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, d), snow ? snowMat : trimMat);
        ridge.position.set(0, pitchH + 0.015, 0);
        group.add(ridge);

        const frontZ = d * 0.5;
        const copingMat = snow ? snowMat : trimMat;
        if (roofType === "stepped-gable") {
            const tiers = [
                { tw: w + 0.01, th: 0.15, ty: 0.075 },
                { tw: w * 0.68, th: 0.15, ty: 0.225 },
                { tw: w * 0.36, th: 0.16, ty: 0.38 }
            ];
            for (const sz of [-1, 1]) {
                const gz = sz > 0 ? frontZ - 0.02 : -frontZ + 0.02;
                for (const t of tiers) {
                    const brick = new THREE.Mesh(new THREE.BoxGeometry(t.tw, t.th, 0.075), wallMat);
                    brick.position.set(0, t.ty, gz);
                    markPaintChannel(brick, "wall");
                    group.add(brick);
                    const cap = new THREE.Mesh(new THREE.BoxGeometry(t.tw + 0.03, 0.03, 0.095), copingMat);
                    cap.position.set(0, t.ty + t.th * 0.5 + 0.012, gz);
                    group.add(cap);
                }
            }
        } else if (roofType === "curved-gable") {
            const shape = new THREE.Shape();
            const hw = w * 0.5;
            shape.moveTo(-hw, 0);
            shape.lineTo(hw, 0);
            shape.quadraticCurveTo(hw * 0.72, pitchH * 0.55, hw * 0.24, pitchH * 0.90);
            shape.quadraticCurveTo(0, pitchH + 0.14, -hw * 0.24, pitchH * 0.90);
            shape.quadraticCurveTo(-hw * 0.72, pitchH * 0.55, -hw, 0);
            const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.075, bevelEnabled: false });
            for (const sz of [-1, 1]) {
                const fg = new THREE.Mesh(geo, wallMat);
                fg.position.set(0, 0, sz > 0 ? frontZ - 0.055 : -frontZ - 0.02);
                markPaintChannel(fg, "wall");
                group.add(fg);
            }
            if (snow) {
                const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.035, 0.09), snowMat);
                cap.position.set(0, pitchH + 0.08, frontZ - 0.02);
                group.add(cap);
            }
        } else {
            const gShape = new THREE.Shape();
            gShape.moveTo(-w * 0.5, 0);
            gShape.lineTo(w * 0.5, 0);
            gShape.lineTo(0, pitchH);
            gShape.closePath();
            const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.07, bevelEnabled: false });
            for (const sz of [-1, 1]) {
                const g = new THREE.Mesh(gGeo, wallMat);
                g.position.set(0, 0, sz > 0 ? frontZ - 0.05 : -frontZ - 0.02);
                markPaintChannel(g, "wall");
                group.add(g);
            }
        }

        // Canal house projecting timber hoisting beam & iron hook beneath gable peak
        if (hasHoistBeam) {
            const beamMat = new THREE.MeshStandardMaterial({ color: "#4D3624", roughness: 0.9 });
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.24), beamMat);
            beam.position.set(0, pitchH * 0.68, frontZ + 0.10);
            group.add(beam);
            const hook = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.022), new THREE.MeshStandardMaterial({ color: "#2D3136", metalness: 0.7, roughness: 0.45 }));
            hook.position.set(0, pitchH * 0.68 - 0.055, frontZ + 0.19);
            group.add(hook);
        }

        if (repairedRoof) {
            const patchMat = new THREE.MeshStandardMaterial({ color: snow ? "#CBD4DE" : "#7F543D", roughness: 0.80 });
            const patch = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.54, 0.08, d * 0.36), patchMat);
            patch.position.set(w * 0.24, pitchH * 0.48 + 0.02, 0.08);
            patch.rotation.z = -angle;
            group.add(patch);
        }
        topY = baseY + pitchH * 0.72;
    }

    if (hasDormer && (roofType === "mansard" || roofType === "gable-side")) {
        const dormer = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.22), wallMat);
        dormer.position.set((seed % 2 === 0 ? -1 : 1) * 0.14, 0.16, d * 0.30);
        markPaintChannel(dormer, "wall");
        group.add(dormer);
        const dCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.26), activeRoofMat);
        dCap.position.set(dormer.position.x, 0.28, d * 0.30);
        group.add(dCap);
    }

    return { topY };
}

/**
 * Standing neighbour party-wall scars with faded patterned wallpaper rectangles
 * and projecting brick chimney breasts + cast-iron fireplaces, flanking low rubble.
 * Used for both middle terrace `ruined` states and the dedicated `terrace-bombed-gap`.
 */
export function createBombedPartyWallGap(THREE, {
    widthTiles = 1,
    heightTiles = 2,
    wallHex = "#8E5443",
    wallpaperHex = "#C4A8A1",
    floors = 2,
    floorH = 0.50,
    snow = false,
    seed = 505
} = {}) {
    const gap = new THREE.Group();
    const depth = 1.38 * Z_DEPTH_SCALE;
    const baseY = 0.10;
    const totalH = Math.min(1.42, floors * floorH * 0.88);
    const brickMat = createWallMaterial(THREE, "brick", wallHex, { seed, repeatX: 1, repeatY: 2 });
    const innerPaperMat = createWallpaperMaterial(THREE, wallpaperHex, seed);
    const breastMat = new THREE.MeshStandardMaterial({ color: "#6F4336", roughness: 0.94 });
    const grateMat = new THREE.MeshStandardMaterial({ color: "#212020", roughness: 0.65, metalness: 0.62 });
    const mantelMat = new THREE.MeshStandardMaterial({ color: "#544539", roughness: 0.88 });
    const joistMat = new THREE.MeshStandardMaterial({ color: "#4A3525", roughness: 0.94 });

    for (const side of [-1, 1]) {
        const wallX = side * 0.45;
        const hSide = side < 0 ? totalH : totalH * 0.86;
        // Standing outer party wall slab
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.085, hSide, depth), brickMat);
        wall.position.set(wallX, baseY + hSide * 0.5, -0.06 * Z_DEPTH_SCALE);
        gap.add(wall);

        // Stepped jagged blast edge cap
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, depth * 0.52), brickMat);
        cap.position.set(wallX, baseY + hSide + 0.06, -0.22 * Z_DEPTH_SCALE);
        gap.add(cap);

        if (snow) {
            const sCap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.032, depth * 0.96), createSnowMat(THREE));
            sCap.position.set(wallX, baseY + hSide + 0.016, -0.06 * Z_DEPTH_SCALE);
            gap.add(sCap);
        }

        // Inward-facing faded patterned wallpaper rectangles for each exposed floor
        const inwardX = wallX - side * 0.048;
        const roomFloors = Math.min(2, floors);
        for (let f = 0; f < roomFloors; f++) {
            const paperH = Math.min(0.42, floorH - 0.06);
            const paper = new THREE.Mesh(new THREE.BoxGeometry(0.012, paperH, depth * 0.78), innerPaperMat);
            paper.position.set(inwardX, baseY + f * floorH + paperH * 0.5 + 0.04, -0.06 * Z_DEPTH_SCALE);
            gap.add(paper);

            // Projecting brick chimney breast + blackened cast-iron fireplace grate + mantel
            const breast = new THREE.Mesh(new THREE.BoxGeometry(0.09, paperH + 0.04, 0.42), breastMat);
            breast.position.set(inwardX - side * 0.04, baseY + f * floorH + paperH * 0.5 + 0.03, -0.10 * Z_DEPTH_SCALE);
            gap.add(breast);

            const grate = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.22), grateMat);
            grate.position.set(inwardX - side * 0.088, baseY + f * floorH + 0.14, -0.10 * Z_DEPTH_SCALE);
            gap.add(grate);

            const mantel = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.30), mantelMat);
            mantel.position.set(inwardX - side * 0.072, baseY + f * floorH + 0.26, -0.10 * Z_DEPTH_SCALE);
            gap.add(mantel);
        }

        // Broken protruding floor joists
        for (let j = 0; j < 2; j++) {
            const joist = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.055), joistMat);
            joist.position.set(inwardX - side * 0.10, baseY + floorH - 0.02, -0.35 + j * 0.55);
            joist.rotation.z = side * (0.18 + j * 0.08);
            gap.add(joist);
        }
    }

    // Low cratered rubble pile filling the centre between party walls
    const innerRubble = createCivilianRubble(THREE, widthTiles, heightTiles, { kitId: "european-brick", seed: seed + 17 });
    innerRubble.visible = true;
    innerRubble.scale.set(0.76, 0.72, 0.80);
    gap.add(innerRubble);

    if (snow) {
        const drift = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.038, depth * 0.54), createSnowMat(THREE, "#DEE5EC"));
        drift.position.set(0, baseY + 0.08, 0.10);
        gap.add(drift);
    }
    return gap;
}

/**
 * Build a complete CV33 1950s terrace house (`1x2` footprint, flush party walls,
 * curtains, chimney pots, doors, wear, bricked-up window / repaired roof, slope
 * stepping, bombed-gap ruin state, snow).
 */
export function buildTerraceHouse(THREE, _materials, {
    familyId = "brick-terrace",
    variantIndex = 0,
    seed = 101,
    snow = false,
    role,
    defect,
    slopeStep = 0,
    paintWallHex,
    paintTrimHex,
    roofHex,
    doorSide,
    curtainStyle,
    chimneyPotCount,
    neglected,
    shopSign
} = {}) {
    const family = TERRACE_FAMILIES[familyId] || TERRACE_FAMILIES["brick-terrace"];
    const overrides = { variantIndex, snow, slopeStep };
    if (role !== undefined) overrides.role = role;
    if (defect !== undefined) overrides.defect = defect;
    if (paintWallHex !== undefined) overrides.paintWallHex = paintWallHex;
    if (paintTrimHex !== undefined) overrides.paintTrimHex = paintTrimHex;
    if (roofHex !== undefined) overrides.roofHex = roofHex;
    if (doorSide !== undefined) overrides.doorSide = doorSide;
    if (curtainStyle !== undefined) overrides.curtainStyle = curtainStyle;
    if (chimneyPotCount !== undefined) overrides.chimneyPotCount = chimneyPotCount;
    if (neglected !== undefined) overrides.neglected = neglected;
    if (shopSign !== undefined) overrides.shopSign = shopSign;

    const spec = generateTerraceHouseSpec(family.id, seed, overrides);
    const kit = CIVILIAN_KITS["european-brick"];

    const root = new THREE.Group();
    const parts = makeParts();

    const leftShared = spec.role === "middle" || spec.role === "end-right";
    const rightShared = spec.role === "middle" || spec.role === "end-left";

    const plate = addTerraceGroundPlate(THREE, {
        widthTiles: 1,
        heightTiles: 2,
        leftShared,
        rightShared,
        snow: spec.snow,
        kit,
        seed: spec.seed
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const leftX = leftShared ? -0.50 : -0.45;
    const rightX = rightShared ? 0.50 : 0.45;
    const w = Number((rightX - leftX).toFixed(4));
    const cx = Number(((leftX + rightX) * 0.5).toFixed(4));
    const d = 1.40 * Z_DEPTH_SCALE;
    const cz = -0.06 * Z_DEPTH_SCALE;

    const floorH = spec.floorH;
    const h = spec.floors * floorH;
    // Half-floor slope stepping while keeping plinth anchored solidly to ground plate
    const stepLift = (spec.slopeStep || 0) * floorH * 0.5;
    const plateTopY = 0.10;
    const baseY = plateTopY + stepLift;

    const wallMat = createWallMaterial(THREE, spec.wallKind, spec.paintWallHex, {
        seed: spec.seed,
        repeatX: 1,
        repeatY: Math.max(1, spec.floors)
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#D6CFC0", roughness: 0.82 });
    const plinthH = Math.max(0.11, stepLift + 0.12);
    const plinthMat = createWallMaterial(THREE, "stone", "#9E9689", {
        seed: spec.seed + 3,
        repeatX: 1,
        repeatY: Math.max(1, Math.round(plinthH * 2))
    });
    const roofMat = createRoofTileMaterial(THREE, spec.roofHex, spec.seed + 5);

    // Masonry foundation plinth extended all the way down to plateTopY on slopes
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, plinthH, d + 0.02), plinthMat);
    plinth.position.set(cx, plateTopY + plinthH * 0.5 - 0.01, cz);
    body.add(plinth);

    // Crisp stone coping lip separating retaining plinth from house wall on slopes
    if (stepLift > 0.01) {
        const coping = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d + 0.05), trimMat);
        coping.position.set(cx, baseY + 0.01, cz);
        body.add(coping);
    }

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(cx, baseY + h * 0.5, cz);
    markPaintChannel(shell, "wall");
    body.add(shell);

    // Subtle string courses between floors
    for (let f = 1; f < spec.floors; f++) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w, 0.032, d + 0.026), trimMat);
        band.position.set(cx, baseY + f * floorH, cz);
        body.add(band);
    }

    // Neglected soot/damp grime wash along lower masonry & eaves
    if (spec.neglected || spec.wear >= 0.58) {
        const grimeMat = new THREE.MeshStandardMaterial({
            color: "#3A332C",
            transparent: true,
            opacity: 0.16,
            roughness: 1.0
        });
        const grimeLow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.22, d + 0.012), grimeMat);
        grimeLow.position.set(cx, baseY + 0.16, cz);
        const grimeTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.12, d + 0.012), grimeMat);
        grimeTop.position.set(cx, baseY + h - 0.08, cz);
        body.add(grimeLow, grimeTop);
    }

    const frontZ = cz + d * 0.5;
    const backZ = cz - d * 0.5;
    const doorX = cx + (spec.doorSide === "left" ? -0.22 : 0.22);
    const winX = cx + (spec.doorSide === "left" ? 0.20 : -0.20);

    // Ground floor: corner shopfront OR residential door + curtained window
    if (spec.role === "corner-shop") {
        addAwning(THREE, body, {
            x: cx,
            y: baseY + 0.44,
            z: frontZ,
            width: w - 0.06,
            depth: 0.22,
            kit,
            customColor: spec.awningColor
        });
        addSign(THREE, body, {
            x: cx,
            y: baseY + 0.52,
            z: frontZ + 0.04,
            width: w - 0.08,
            height: 0.12,
            text: spec.shopSign,
            kit
        });
        addTerraceDoor(THREE, body, parts, {
            x: doorX,
            y: baseY + 0.21,
            z: frontZ + 0.01,
            width: 0.18,
            height: 0.30,
            doorColor: spec.paintTrimHex,
            withLamp: true,
            withSteps: false,
            snow: spec.snow,
            kit
        });
        // Wide shop showcase window
        const showGlass = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.26, 0.024),
            new THREE.MeshStandardMaterial({ color: "#FFE3A4", emissive: "#FFB84D", emissiveIntensity: 0.95, roughness: 0.2 })
        );
        showGlass.position.set(winX, baseY + 0.24, frontZ + 0.025);
        markNightGlow(showGlass, "#FFB84D");
        body.add(showGlass);
        parts.nightGlowMeshes.push(showGlass);
        parts.emissiveMats.push(showGlass.material);
        parts.baseEmissiveIntensities.push(0.95);
    } else {
        addTerraceDoor(THREE, body, parts, {
            x: doorX,
            y: baseY + 0.22 + (spec.hasFrontSteps ? 0.06 : 0),
            z: frontZ + 0.01,
            width: 0.19,
            height: 0.32,
            doorColor: spec.paintTrimHex,
            withLamp: true,
            withSteps: spec.hasFrontSteps,
            snow: spec.snow,
            kit
        });
        addTerraceWindow(THREE, body, parts, {
            x: winX,
            y: baseY + 0.28 + (spec.hasFrontSteps ? 0.04 : 0),
            z: frontZ + 0.01,
            width: 0.22,
            height: 0.24,
            shutterColor: spec.paintTrimHex,
            withShutters: spec.hasShutters,
            curtainStyle: spec.curtainStyle,
            snow: spec.snow,
            neglected: spec.neglected
        });
    }

    // Upper floor front windows (with optional bricked-up window defect on floor 1)
    let brickedPlaced = false;
    for (let f = 1; f < spec.floors; f++) {
        const wy = baseY + f * floorH + floorH * 0.52;
        for (const ox of [-0.21, 0.21]) {
            if (spec.defect === "bricked-window" && !brickedPlaced && f === 1 && ox > 0) {
                addBrickedWindow(THREE, body, {
                    x: cx + ox,
                    y: wy,
                    z: frontZ + 0.01,
                    width: 0.19,
                    height: Math.min(0.24, floorH * 0.54),
                    brickColor: "#6B4135",
                    snow: spec.snow,
                    seed: spec.seed + 19
                });
                brickedPlaced = true;
            } else {
                addTerraceWindow(THREE, body, parts, {
                    x: cx + ox,
                    y: wy,
                    z: frontZ + 0.01,
                    width: 0.19,
                    height: Math.min(0.24, floorH * 0.54),
                    shutterColor: spec.paintTrimHex,
                    withShutters: spec.hasShutters,
                    curtainStyle: spec.curtainStyle,
                    snow: spec.snow,
                    neglected: spec.neglected
                });
            }
        }
        // Wrought-iron lace balconies for `balcony-terrace`
        if (spec.hasBalcony && (f === 1 || f === 2)) {
            addIronBalcony(THREE, body, {
                x: cx,
                y: baseY + f * floorH + 0.03,
                z: frontZ,
                width: w - 0.10,
                depth: 0.16,
                snow: spec.snow
            });
        }
    }

    // Rear elevation (-Z): back scullery door, rear curtained windows, drainpipe (CV34)
    const backGrp = new THREE.Group();
    backGrp.rotation.y = Math.PI;
    backGrp.position.set(cx, 0, backZ - 0.01);
    body.add(backGrp);
    addTerraceDoor(THREE, backGrp, parts, {
        x: -0.18,
        y: baseY + 0.21,
        z: 0,
        width: 0.18,
        height: 0.30,
        doorColor: "#4A3A2E",
        withLamp: false,
        snow: spec.snow,
        kit
    });
    for (let f = 1; f < spec.floors; f++) {
        addTerraceWindow(THREE, backGrp, parts, {
            x: 0.16,
            y: baseY + f * floorH + floorH * 0.52,
            z: 0,
            width: 0.20,
            height: Math.min(0.22, floorH * 0.52),
            withShutters: false,
            curtainStyle: spec.curtainStyle,
            snow: spec.snow
        });
    }
    // Corner cast-iron drainpipes on rear/front exposed edges
    addDrainpipe(THREE, body, { x: leftX + 0.03, y0: plateTopY, z: backZ - 0.025, height: stepLift + h });
    if (!rightShared) {
        addDrainpipe(THREE, body, { x: rightX - 0.03, y0: plateTopY, z: frontZ + 0.025, height: stepLift + h });
    }
    if (!leftShared) {
        addDrainpipe(THREE, body, { x: leftX + 0.03, y0: plateTopY, z: frontZ + 0.025, height: stepLift + h });
    }

    // Exposed outer gable side windows (`end-left`, `end-right`, `corner-shop`)
    for (const [isShared, side] of [[leftShared, -1], [rightShared, 1]]) {
        if (isShared) continue;
        const sideX = side < 0 ? leftX : rightX;
        for (let f = 0; f < Math.min(2, spec.floors); f++) {
            for (const sz of [-0.36, 0.32]) {
                addTerraceWindow(THREE, body, parts, {
                    x: sideX + side * 0.01,
                    y: baseY + f * floorH + floorH * 0.54,
                    z: cz + sz * Z_DEPTH_SCALE * 0.65,
                    width: 0.18,
                    height: 0.20,
                    withShutters: false,
                    curtainStyle: spec.curtainStyle,
                    snow: spec.snow,
                    rotY: side * Math.PI / 2
                });
            }
        }
    }

    // Roof + chimney stack with 1..3 terracotta chimney pots
    const { topY } = addTerraceRoof(THREE, body, {
        cx, cz, w, d,
        baseY: baseY + h,
        roofType: spec.roof,
        wallMat,
        roofMat,
        trimMat,
        leftShared,
        rightShared,
        deepEaves: spec.hasDeepEaves,
        hasHoistBeam: spec.hasHoistBeam,
        hasDormer: spec.hasDormer,
        repairedRoof: spec.defect === "repaired-roof",
        snow: spec.snow,
        seed: spec.seed
    });

    const chimX = cx + (spec.chimneySide === "left" ? -0.22 : 0.22);
    addTerraceChimneyPots(THREE, body, parts, {
        x: chimX,
        y: topY - 0.05,
        z: cz - d * 0.22,
        potCount: spec.chimneyPotCount,
        brickColor: spec.familyId === "alpine-terrace" ? "#6C6A65" : "#784436",
        snow: spec.snow
    });

    // Alpine timber eaves brackets along front
    if (spec.hasDeepEaves) {
        const woodMat = new THREE.MeshStandardMaterial({ color: "#563D28", roughness: 0.90 });
        for (const bx of [-0.32, 0, 0.32]) {
            const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.16), woodMat);
            bracket.position.set(cx + bx, baseY + h - 0.05, frontZ + 0.07);
            body.add(bracket);
        }
    }

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, baseY, cz);
    cracks.position.set(cx, baseY, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    // Ruined state: shared-wall houses show bombed gap with wallpaper & fireplaces
    if (leftShared || rightShared) {
        const bombed = createBombedPartyWallGap(THREE, {
            widthTiles: 1,
            heightTiles: 2,
            wallHex: spec.paintWallHex,
            wallpaperHex: spec.wallpaperColor,
            floors: spec.floors,
            floorH,
            snow: spec.snow,
            seed: spec.seed + 37
        });
        bombed.visible = false;
        root.add(bombed);
        parts.rubble = bombed;
    } else {
        const rubble = createCivilianRubble(THREE, 1, 2, { kitId: kit.id, seed: spec.seed + 37 });
        root.add(rubble);
        parts.rubble = rubble;
    }

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, spec, applyPose };
}

/**
 * Dedicated standalone bombed-gap lot (`n-1950-terrace-bombed-gap`): shows the
 * standing neighbour party-wall scars with wallpaper and fireplaces in all states.
 */
export function buildTerraceBombedGap(THREE, _materials, { snow = false, seed = 3309 } = {}) {
    const kit = CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(addTerraceGroundPlate(THREE, {
        widthTiles: 1,
        heightTiles: 2,
        leftShared: true,
        rightShared: true,
        snow,
        kit,
        seed
    }));

    const gap = createBombedPartyWallGap(THREE, {
        widthTiles: 1,
        heightTiles: 2,
        wallHex: "#8C5644",
        wallpaperHex: "#C2ACA0",
        floors: 2,
        floorH: 0.50,
        snow,
        seed
    });
    const body = new THREE.Group();
    body.add(gap);
    root.add(body);
    parts.body = body;
    parts.rubble = createCivilianRubble(THREE, 1, 2, { kitId: kit.id, seed: seed + 11 });
    root.add(parts.rubble);

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        if (state === "ruined") {
            gap.visible = true;
            parts.rubble.visible = true;
        } else {
            gap.visible = true;
            parts.rubble.visible = false;
        }
        applyCivilianBuildingState(parts, state === "ruined" ? "damaged" : state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}

/* -------------------------------------------------------------------------- */
/* Backyards as modular 1x1 pieces (6): wall, shed, washing line,             */
/* coal bunker, vegetables, bicycle                                           */
/* -------------------------------------------------------------------------- */

export const BACKYARD_PIECE_KINDS = Object.freeze([
    "yard-wall",
    "yard-shed",
    "yard-washing",
    "yard-coal-bunker",
    "yard-vegetables",
    "yard-bicycle"
]);

export function buildBackyardPiece(THREE, _materials, { kind = "yard-wall", snow = false, seed = 3350 } = {}) {
    const kit = CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, _materials, 1, 1, { kitId: kit.id, seed }));
    if (snow) {
        const sPlate = new THREE.Mesh(
            new THREE.BoxGeometry(0.90, 0.03, 0.90 * Z_DEPTH_SCALE),
            createSnowMat(THREE, "#E0E6ED")
        );
        sPlate.position.set(0, 0.105, 0);
        root.add(sPlate);
    }

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const snowMat = createSnowMat(THREE);

    const brickMat = createWallMaterial(THREE, "brick", "#865445", { seed, repeatX: 1, repeatY: 1 });
    const stoneCapMat = new THREE.MeshStandardMaterial({ color: "#B8B0A0", roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5E432C", roughness: 0.92 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#5E656B", roughness: 0.62, metalness: 0.45 });

    if (kind === "yard-wall") {
        // Low brick boundary walls framing back + sides with a wooden yard gate
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.09), brickMat);
        back.position.set(0, baseY + 0.22, -0.34 * Z_DEPTH_SCALE);
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.40, 0.72 * Z_DEPTH_SCALE), brickMat);
        sideL.position.set(-0.415, baseY + 0.20, 0);
        const sideR = sideL.clone();
        sideR.position.x = 0.415;
        const capBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.12), snow ? snowMat : stoneCapMat);
        capBack.position.set(0, baseY + 0.46, -0.34 * Z_DEPTH_SCALE);
        const gate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.03), woodMat);
        gate.position.set(0, baseY + 0.18, 0.34 * Z_DEPTH_SCALE);
        body.add(back, sideL, sideR, capBack, gate);
        for (const sx of [-0.20, 0.20]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.10), brickMat);
            post.position.set(sx, baseY + 0.22, 0.34 * Z_DEPTH_SCALE);
            body.add(post);
        }
    } else if (kind === "yard-shed") {
        const walls = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.44 * Z_DEPTH_SCALE), woodMat);
        walls.position.set(-0.08, baseY + 0.23, -0.06 * Z_DEPTH_SCALE);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.045, 0.54 * Z_DEPTH_SCALE), snow ? snowMat : ironMat);
        roof.position.set(-0.08, baseY + 0.48, -0.06 * Z_DEPTH_SCALE);
        roof.rotation.x = 0.18;
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.03), new THREE.MeshStandardMaterial({ color: "#3E5242", roughness: 0.85 }));
        door.position.set(-0.08, baseY + 0.17, 0.16 * Z_DEPTH_SCALE);
        const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.24, 9), new THREE.MeshStandardMaterial({ color: "#4D565C", roughness: 0.65, metalness: 0.4 }));
        butt.position.set(0.28, baseY + 0.12, -0.08 * Z_DEPTH_SCALE);
        body.add(walls, roof, door, butt);
        addLamp(THREE, body, parts, { x: -0.08, y: baseY + 0.40, z: 0.20 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.7 });
    } else if (kind === "yard-washing") {
        const poleMat = new THREE.MeshStandardMaterial({ color: "#584432", roughness: 0.90 });
        for (const sx of [-0.34, 0.34]) {
            const pole = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.56, 0.035), poleMat);
            pole.position.set(sx, baseY + 0.28, 0);
            body.add(pole);
        }
        const intact = new THREE.Group();
        const rope = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.015, 0.015), new THREE.MeshStandardMaterial({ color: "#CFC5B2", roughness: 0.9 }));
        rope.position.set(0, baseY + 0.50, 0);
        intact.add(rope);
        const cloths = ["#EBE7DD", "#7B93A3", "#B58D78", "#DCD6C6"];
        for (let i = 0; i < 4; i++) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(0.11, i % 2 === 0 ? 0.18 : 0.14, 0.018), new THREE.MeshStandardMaterial({ color: cloths[i], roughness: 0.92 }));
            c.position.set(-0.22 + i * 0.15, baseY + 0.40, 0);
            intact.add(c);
        }
        body.add(intact);
        parts.washingIntact.push(intact);

        const slack = new THREE.Group();
        const sRope = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.015, 0.015), new THREE.MeshStandardMaterial({ color: "#CFC5B2", roughness: 0.9 }));
        sRope.position.set(-0.04, baseY + 0.34, 0);
        sRope.rotation.z = -0.36;
        slack.add(sRope);
        body.add(slack);
        parts.washingSlack.push(slack);
    } else if (kind === "yard-coal-bunker") {
        // Sloped coal bunker + coal heap + galvanised dustbin
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.34 * Z_DEPTH_SCALE), brickMat);
        box.position.set(-0.14, baseY + 0.13, -0.06 * Z_DEPTH_SCALE);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.38 * Z_DEPTH_SCALE), snow ? snowMat : new THREE.MeshStandardMaterial({ color: "#2D2A28", roughness: 0.92 }));
        lid.position.set(-0.14, baseY + 0.28, -0.06 * Z_DEPTH_SCALE);
        lid.rotation.x = 0.24;
        const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), new THREE.MeshStandardMaterial({ color: "#1A1B1D", roughness: 0.9 }));
        coal.position.set(-0.10, baseY + 0.08, 0.22 * Z_DEPTH_SCALE);
        const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.24, 10), new THREE.MeshStandardMaterial({ color: "#7B8288", roughness: 0.48, metalness: 0.58 }));
        bin.position.set(0.24, baseY + 0.12, -0.02 * Z_DEPTH_SCALE);
        const binLid = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 10), snow ? snowMat : new THREE.MeshStandardMaterial({ color: "#686F75", roughness: 0.45, metalness: 0.6 }));
        binLid.position.set(0.24, baseY + 0.25, -0.02 * Z_DEPTH_SCALE);
        body.add(box, lid, coal, bin, binLid);
    } else if (kind === "yard-vegetables") {
        // Two dug kitchen-garden beds + bean canes + wooden edging
        const soilMat = new THREE.MeshStandardMaterial({ color: snow ? "#D8DEE5" : "#4E3A2A", roughness: 0.98 });
        const leafMat = new THREE.MeshStandardMaterial({ color: snow ? "#96A598" : "#4B7238", roughness: 0.88 });
        for (const bx of [-0.20, 0.20]) {
            const bed = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.07, 0.72 * Z_DEPTH_SCALE), soilMat);
            bed.position.set(bx, baseY + 0.035, 0);
            body.add(bed);
            for (let r = 0; r < 3; r++) {
                const cab = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 0), leafMat);
                cab.position.set(bx, baseY + 0.10, -0.22 * Z_DEPTH_SCALE + r * 0.22 * Z_DEPTH_SCALE);
                body.add(cab);
            }
        }
        const caneMat = new THREE.MeshStandardMaterial({ color: "#8C724A", roughness: 0.9 });
        for (const sz of [-0.20, 0.0, 0.20]) {
            const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.42, 5), caneMat);
            cane.position.set(-0.20, baseY + 0.22, sz * Z_DEPTH_SCALE);
            cane.rotation.z = 0.18;
            body.add(cane);
        }
    } else {
        // yard-bicycle: 1950s black roadster bicycle leaning against low brick wall
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.09), brickMat);
        wall.position.set(0, baseY + 0.17, -0.26 * Z_DEPTH_SCALE);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.035, 0.12), snow ? snowMat : stoneCapMat);
        cap.position.set(0, baseY + 0.355, -0.26 * Z_DEPTH_SCALE);
        body.add(wall, cap);

        const bike = new THREE.Group();
        bike.position.set(0, baseY + 0.14, -0.09 * Z_DEPTH_SCALE);
        bike.rotation.x = -0.18;
        const frameMat = new THREE.MeshStandardMaterial({ color: "#1C1F22", roughness: 0.42, metalness: 0.65 });
        const tireMat = new THREE.MeshStandardMaterial({ color: "#262626", roughness: 0.9 });
        for (const wx of [-0.19, 0.19]) {
            const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 14), tireMat);
            wheel.position.set(wx, 0, 0);
            bike.add(wheel);
        }
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.022), frameMat);
        topBar.position.set(0, 0.10, 0);
        const seatTube = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.20, 0.022), frameMat);
        seatTube.position.set(-0.08, 0.07, 0);
        seatTube.rotation.z = 0.22;
        const fork = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.022), frameMat);
        fork.position.set(0.15, 0.09, 0);
        fork.rotation.z = 0.18;
        const bars = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.18), new THREE.MeshStandardMaterial({ color: "#B8BEC4", metalness: 0.8, roughness: 0.25 }));
        bars.position.set(0.13, 0.20, 0);
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.055), new THREE.MeshStandardMaterial({ color: "#4E301C", roughness: 0.75 }));
        saddle.position.set(-0.10, 0.18, 0);
        bike.add(topBar, seatTube, fork, bars, saddle);
        body.add(bike);
    }

    const { scorch, cracks } = createDamageOverlays(THREE, 0.72, 0.72, 0.42);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: kit.id, seed: seed + 29 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
