/**
 * CV41 — Shared Three.js HD PBR builders for 9 1950s civilian waterfront buildings:
 *   - n-1950-marina (4x3: timber pontoons, finger jetties, yacht club pavilion)
 *   - n-1950-marine-fire-police-pier (3x2: brick boathouse, twin arched water bays, hose tower, radio mast)
 *   - n-1950-cruise-terminal (6x3: art-deco passenger pier hall, covered gangways, baggage shed, taxi rank)
 * across green, desert and alpine (snow) regional variants.
 *
 * Strictly 1947–1956 realistic architecture, zero team colour (`team: false`),
 * invented generic names only, zero red cross / red crescent, all 4 sides modelled.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addSign,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial
} from "/hd/civilian-parts.mjs";
import { WATERFRONT_BY_ID } from "/hd/civilian-waterfront-catalog.mjs";

function makeParts() {
    return {
        body: null, rubble: null, scorch: null, cracks: null,
        smokePuffs: [], shuttersOpen: [], shuttersClosed: [], shuttersBroken: [],
        washingIntact: [], washingSlack: [], nightGlowMeshes: [],
        lampsOn: [], lampsOff: [], emissiveMats: [], baseEmissiveIntensities: [], flagPivot: null
    };
}

function m(THREE, color, roughness = 0.86, metalness = 0.06) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(THREE, p, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function cyl(THREE, p, rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function addLampPost(THREE, parent, parts, x, y, z, ironMat, glowMat) {
    cyl(THREE, parent, 0.025, 0.035, 0.42, 6, ironMat, x, y + 0.21, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowMat);
    bulb.position.set(x, y + 0.44, z);
    parent.add(bulb);
    parts.lampsOn.push(bulb);
    parts.nightGlowMeshes.push(bulb);
}

function addSnowCap(THREE, parent, w, d, x, y, z, snowMat) {
    box(THREE, parent, w * 0.96, 0.08, d * 0.96, snowMat, x, y + 0.04, z);
}

export function buildWaterfrontBuilding(THREE, materials, { id }) {
    const spec = WATERFRONT_BY_ID[id];
    if (!spec) throw new Error(`Unknown CV41 building: ${id}`);

    const isDesert = spec.climate === "desert";
    const isAlpine = spec.climate === "alpine";
    const kit = isDesert
        ? CIVILIAN_KITS["coastal-stone"]
        : isAlpine
            ? (CIVILIAN_KITS["alpine-timber"] || CIVILIAN_KITS["european-brick"])
            : CIVILIAN_KITS["european-brick"];

    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, spec.width, spec.height, {
        kitId: kit.id,
        seed: spec.id.length * 23 + (isAlpine ? 7 : isDesert ? 3 : 0)
    }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;

    const brickHex = isDesert ? "#D8C6A2" : isAlpine ? "#A59E92" : "#8F4E40";
    const wallMat = createWallMaterial(THREE, isDesert ? "stone" : isAlpine ? "stone" : "brick", brickHex, {
        seed: 4101,
        repeatX: 2,
        repeatY: 1
    });
    const decoMat = m(THREE, isDesert ? "#EDE2C8" : isAlpine ? "#D8D6CE" : "#DDD6C5", 0.80, 0.04);
    const stoneTrim = m(THREE, isDesert ? "#C2AE88" : "#969690", 0.88, 0.05);
    const concMat = m(THREE, isDesert ? "#C5B494" : "#888C8C", 0.90, 0.04);
    const deckWood = m(THREE, isAlpine ? "#6E563F" : "#856241", 0.90, 0.02);
    const darkWood = m(THREE, "#483525", 0.92, 0.02);
    const ironMat = m(THREE, "#373F47", 0.48, 0.68);
    const brassMat = m(THREE, "#C29B3C", 0.38, 0.72);
    const waterMat = m(THREE, isAlpine ? "#2D5368" : isDesert ? "#2E6F82" : "#2D5D72", 0.22, 0.18);
    const awningMat = m(THREE, isDesert ? "#3B6E8C" : isAlpine ? "#2E5448" : "#2C587A", 0.84, 0.02);
    const roofSlate = m(THREE, isDesert ? "#B89A72" : isAlpine ? "#4C535A" : "#444B52", 0.82, 0.08);
    const snowMat = m(THREE, "#EEF4F8", 0.88, 0.02);
    const fireBayMat = m(THREE, "#8B2D24", 0.62, 0.12);
    const policeBayMat = m(THREE, "#243E63", 0.58, 0.16);
    const glassMat = m(THREE, "#7BA4B8", 0.28, 0.32);
    const glowMat = new THREE.MeshStandardMaterial({
        color: "#FFE29A",
        emissive: "#FFB84D",
        emissiveIntensity: 1.6,
        roughness: 0.4
    });
    parts.emissiveMats.push(glowMat);
    parts.baseEmissiveIntensities.push(1.6);

    const k = spec.kind;
    let pennantPivot = null;

    if (k === "marina") {
        // 4x3: stone shore apron (rear), shallow harbour water basin (front), timber main pontoon + 3 finger jetties + yacht club pavilion
        const waterD = 1.68 * Z_DEPTH_SCALE;
        box(THREE, body, 3.68, 0.10, waterD, waterMat, 0, baseY + 0.03, 0.52 * Z_DEPTH_SCALE);
        // Stone quay wall separating pavilion apron from basin
        box(THREE, body, 3.72, 0.22, 0.24 * Z_DEPTH_SCALE, concMat, 0, baseY + 0.11, -0.32 * Z_DEPTH_SCALE);
        if (isAlpine) addSnowCap(THREE, body, 3.60, 0.20 * Z_DEPTH_SCALE, 0, baseY + 0.22, -0.32 * Z_DEPTH_SCALE, snowMat);

        // Timber main walkway along the quay and central pontoon running out into the basin
        box(THREE, body, 3.20, 0.08, 0.22 * Z_DEPTH_SCALE, deckWood, 0, baseY + 0.18, -0.10 * Z_DEPTH_SCALE);
        box(THREE, body, 0.28, 0.08, 1.38 * Z_DEPTH_SCALE, deckWood, 0, baseY + 0.16, 0.56 * Z_DEPTH_SCALE);

        // Finger jetties branching left & right
        for (const fz of [0.18, 0.64, 1.08]) {
            box(THREE, body, 1.32, 0.07, 0.14 * Z_DEPTH_SCALE, deckWood, -0.72, baseY + 0.15, fz * Z_DEPTH_SCALE);
            box(THREE, body, 1.32, 0.07, 0.14 * Z_DEPTH_SCALE, deckWood, 0.72, baseY + 0.15, fz * Z_DEPTH_SCALE);
            for (const px of [-1.32, -0.18, 0.18, 1.32]) {
                cyl(THREE, body, 0.045, 0.05, 0.34, 6, darkWood, px, baseY + 0.18, fz * Z_DEPTH_SCALE);
            }
        }
        // Small brass mooring bollards along main quay
        for (const bx of [-1.45, -0.82, 0.82, 1.45]) {
            cyl(THREE, body, 0.045, 0.06, 0.14, 8, ironMat, bx, baseY + 0.26, -0.26 * Z_DEPTH_SCALE);
        }

        // Yacht club pavilion on the rear stone apron
        const pw = 1.96, pd = 0.78 * Z_DEPTH_SCALE, ph = 0.86;
        const pz = -0.86 * Z_DEPTH_SCALE;
        box(THREE, body, pw, ph, pd, decoMat, -0.45, baseY + ph * 0.5, pz);
        addRoof(THREE, body, { width: pw + 0.10, depth: pd + 0.10, baseY: baseY + ph, kit, seed: 4111 }).group.position.set(-0.45, baseY + ph, pz);
        if (isAlpine) addSnowCap(THREE, body, pw + 0.08, pd + 0.08, -0.45, baseY + ph + 0.34, pz, snowMat);
        // Veranda awning facing the marina basin
        box(THREE, body, pw + 0.02, 0.06, 0.34 * Z_DEPTH_SCALE, awningMat, -0.45, baseY + 0.54, pz + pd * 0.5 + 0.14 * Z_DEPTH_SCALE, 0.16, 0, 0);
        for (const cx of [-1.30, -0.72, -0.18, 0.40]) {
            box(THREE, body, 0.05, 0.52, 0.05, darkWood, cx, baseY + 0.26, pz + pd * 0.5 + 0.26 * Z_DEPTH_SCALE);
        }
        const fz = pz + pd * 0.5 + 0.01;
        addDoor(THREE, body, parts, { x: -0.45, y: baseY + 0.22, z: fz, width: 0.30, height: 0.40, kit, withLamp: true });
        for (const wx of [-1.02, 0.12]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz, width: 0.34, height: 0.28, kit, withShutters: true });
        }
        addSign(THREE, body, { x: -0.45, y: baseY + ph - 0.12, z: fz + 0.02, width: 1.24, height: 0.15, text: "YACHT CLUB", kit });
        addRearAndSideDetails(THREE, body, parts, { x: -0.45, y0: baseY, z: pz, w: pw, d: pd, h: ph, kit, sideWindows: 1, backDoor: true });

        // Flagpole / harbour pennant mast beside the club
        cyl(THREE, body, 0.028, 0.042, 1.38, 8, decoMat, 1.18, baseY + 0.69, pz + 0.10);
        const fPivot = new THREE.Group();
        fPivot.position.set(1.18, baseY + 1.24, pz + 0.10);
        box(THREE, fPivot, 0.38, 0.16, 0.025, awningMat, 0.19, 0, 0);
        body.add(fPivot);
        pennantPivot = fPivot;

        // Fuel/chandlery shed opposite the club
        box(THREE, body, 0.72, 0.52, 0.56 * Z_DEPTH_SCALE, wallMat, 1.28, baseY + 0.26, pz - 0.04);
        box(THREE, body, 0.78, 0.08, 0.62 * Z_DEPTH_SCALE, isAlpine ? snowMat : roofSlate, 1.28, baseY + 0.56, pz - 0.04);
        addRearAndSideDetails(THREE, body, parts, { x: 1.28, y0: baseY, z: pz - 0.04, w: 0.72, d: 0.56 * Z_DEPTH_SCALE, h: 0.52, kit, sideWindows: 1, backDoor: false });

        addLampPost(THREE, body, parts, -1.52, baseY + 0.16, -0.06 * Z_DEPTH_SCALE, ironMat, glowMat);
        addLampPost(THREE, body, parts, 0, baseY + 0.16, 1.18 * Z_DEPTH_SCALE, ironMat, glowMat);
        addLampPost(THREE, body, parts, 1.52, baseY + 0.16, -0.06 * Z_DEPTH_SCALE, ironMat, glowMat);
    } else if (k === "marine-fire-police-pier") {
        // 3x2: brick boathouse with twin arched water bays (red fireboat bay + blue police bay), hose tower, radio mast
        // Front water slip apron
        box(THREE, body, 2.74, 0.09, 0.80 * Z_DEPTH_SCALE, waterMat, 0, baseY + 0.03, 0.52 * Z_DEPTH_SCALE);
        // Stone side piers cradling the water bays
        for (const sx of [-1.22, 0, 1.22]) {
            box(THREE, body, 0.28, 0.22, 0.86 * Z_DEPTH_SCALE, concMat, sx, baseY + 0.11, 0.48 * Z_DEPTH_SCALE);
        }

        // Main brick boathouse
        const bw = 2.18, bd = 0.92 * Z_DEPTH_SCALE, bh = 1.04;
        const bz = -0.34 * Z_DEPTH_SCALE;
        box(THREE, body, bw, bh, bd, wallMat, -0.14, baseY + bh * 0.5, bz);
        addRoof(THREE, body, { width: bw + 0.10, depth: bd + 0.10, baseY: baseY + bh, kit, seed: 4127 }).group.position.set(-0.14, baseY + bh, bz);
        if (isAlpine) addSnowCap(THREE, body, bw + 0.08, bd + 0.08, -0.14, baseY + bh + 0.34, bz, snowMat);

        const fz = bz + bd * 0.5 + 0.01;
        // Twin boat bays: fireboat (left, deep red) and police launch (right, navy blue)
        box(THREE, body, 0.78, 0.72, 0.08, fireBayMat, -0.62, baseY + 0.36, fz);
        box(THREE, body, 0.86, 0.10, 0.12, stoneTrim, -0.62, baseY + 0.75, fz);
        box(THREE, body, 0.78, 0.72, 0.08, policeBayMat, 0.42, baseY + 0.36, fz);
        box(THREE, body, 0.86, 0.10, 0.12, stoneTrim, 0.42, baseY + 0.75, fz);
        // Dark doorway recesses inside each bay suggesting boats enter directly
        box(THREE, body, 0.62, 0.54, 0.06, m(THREE, "#182026", 0.95), -0.62, baseY + 0.27, fz + 0.02);
        box(THREE, body, 0.62, 0.54, 0.06, m(THREE, "#182026", 0.95), 0.42, baseY + 0.27, fz + 0.02);
        // Roll-up steel shutter ribs visible at top of bays
        for (const bx of [-0.62, 0.42]) {
            box(THREE, body, 0.64, 0.10, 0.07, ironMat, bx, baseY + 0.60, fz + 0.03);
        }
        addSign(THREE, body, { x: -0.10, y: baseY + bh - 0.12, z: fz + 0.03, width: 1.72, height: 0.16, text: "FIRE & POLICE", kit: { ...kit, signBg: "#24313D", signFg: "#F5F2E8" } });
        addRearAndSideDetails(THREE, body, parts, { x: -0.14, y0: baseY, z: bz, w: bw, d: bd, h: bh, kit, sideWindows: 1, backDoor: true });

        // Tall brick hose drying tower on the right corner
        const tx = 1.06, tz = -0.38 * Z_DEPTH_SCALE, th = 1.92;
        box(THREE, body, 0.56, th, 0.56 * Z_DEPTH_SCALE, wallMat, tx, baseY + th * 0.5, tz);
        box(THREE, body, 0.64, 0.10, 0.64 * Z_DEPTH_SCALE, stoneTrim, tx, baseY + th, tz);
        box(THREE, body, 0.58, 0.12, 0.58 * Z_DEPTH_SCALE, isAlpine ? snowMat : roofSlate, tx, baseY + th + 0.10, tz);
        // Narrow tall hose-tower window louvers
        addWindow(THREE, body, parts, { x: tx, y: baseY + 1.38, z: tz + 0.28 * Z_DEPTH_SCALE + 0.01, width: 0.18, height: 0.36, kit, withShutters: false });
        // Radio mast on top of the tower
        cyl(THREE, body, 0.018, 0.032, 0.62, 6, ironMat, tx, baseY + th + 0.44, tz);
        box(THREE, body, 0.24, 0.025, 0.025, ironMat, tx, baseY + th + 0.64, tz);
        // Brass warning bell mounted near front pier
        cyl(THREE, body, 0.04, 0.075, 0.12, 8, brassMat, -1.22, baseY + 0.42, 0.18 * Z_DEPTH_SCALE);

        addLampPost(THREE, body, parts, -1.22, baseY + 0.22, 0.78 * Z_DEPTH_SCALE, ironMat, glowMat);
        addLampPost(THREE, body, parts, 1.22, baseY + 0.22, 0.78 * Z_DEPTH_SCALE, ironMat, glowMat);
        addLampPost(THREE, body, parts, 0, baseY + 0.22, 0.78 * Z_DEPTH_SCALE, ironMat, glowMat);
    } else if (k === "cruise-terminal") {
        // 6x3: deep-water concrete quay (front), art-deco passenger pier hall (centre), baggage shed (left), taxi rank canopy (right)
        // Deep-water berth edge & stone quay apron
        box(THREE, body, 5.56, 0.20, 0.72 * Z_DEPTH_SCALE, waterMat, 0, baseY + 0.04, 0.92 * Z_DEPTH_SCALE);
        box(THREE, body, 5.58, 0.28, 1.88 * Z_DEPTH_SCALE, concMat, 0, baseY + 0.12, -0.34 * Z_DEPTH_SCALE);
        if (isAlpine) addSnowCap(THREE, body, 5.44, 0.34 * Z_DEPTH_SCALE, 0, baseY + 0.26, 0.46 * Z_DEPTH_SCALE, snowMat);

        // Heavy mooring bollards along the cruise quay
        for (const bx of [-2.40, -1.60, -0.80, 0, 0.80, 1.60, 2.40]) {
            cyl(THREE, body, 0.055, 0.075, 0.18, 8, ironMat, bx, baseY + 0.32, 0.52 * Z_DEPTH_SCALE);
        }

        // Main 1950s art-deco passenger pier hall (centre)
        const hw = 2.94, hd = 1.06 * Z_DEPTH_SCALE, hh = 1.38;
        const hz = -0.38 * Z_DEPTH_SCALE;
        box(THREE, body, hw, hh, hd, decoMat, 0, baseY + 0.26 + hh * 0.5, hz);
        // Stepped art-deco parapet crown & clock tower
        box(THREE, body, hw + 0.12, 0.14, hd + 0.12, stoneTrim, 0, baseY + 0.26 + hh + 0.06, hz);
        box(THREE, body, 1.36, 0.46, 0.76 * Z_DEPTH_SCALE, decoMat, 0, baseY + 0.26 + hh + 0.32, hz);
        box(THREE, body, 1.44, 0.10, 0.84 * Z_DEPTH_SCALE, isAlpine ? snowMat : awningMat, 0, baseY + 0.26 + hh + 0.58, hz);
        if (isAlpine) addSnowCap(THREE, body, hw + 0.06, hd + 0.06, 0, baseY + 0.26 + hh + 0.13, hz, snowMat);

        // Illuminated circular terminal clock face on front of crown
        cyl(THREE, body, 0.16, 0.16, 0.06, 12, glowMat, 0, baseY + 0.26 + hh + 0.34, hz + 0.39 * Z_DEPTH_SCALE, Math.PI / 2, 0, 0);
        parts.lampsOn.push(body.children[body.children.length - 1]);
        parts.nightGlowMeshes.push(body.children[body.children.length - 1]);

        const hfz = hz + hd * 0.5 + 0.01;
        // Tall glazed passenger hall windows & double entrance doors
        for (const wx of [-1.06, -0.58, 0.58, 1.06]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.26 + 0.78, z: hfz, width: 0.32, height: 0.64, kit, withShutters: false });
        }
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.26 + 0.26, z: hfz, width: 0.48, height: 0.50, kit, withLamp: true });
        addSign(THREE, body, { x: 0, y: baseY + 0.26 + hh - 0.10, z: hfz + 0.03, width: 2.18, height: 0.18, text: "PASSENGER TERMINAL", kit: { ...kit, signBg: "#1F354D", signFg: "#F5ECD8" } });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY + 0.26, z: hz, w: hw, d: hd, h: hh, kit, sideWindows: 2, backDoor: true });

        // Twin covered gangways extending from hall toward the deep-water berth
        for (const gx of [-0.94, 0.94]) {
            box(THREE, body, 0.38, 0.30, 0.62 * Z_DEPTH_SCALE, glassMat, gx, baseY + 0.50, 0.38 * Z_DEPTH_SCALE);
            box(THREE, body, 0.42, 0.06, 0.66 * Z_DEPTH_SCALE, isAlpine ? snowMat : awningMat, gx, baseY + 0.68, 0.38 * Z_DEPTH_SCALE);
            box(THREE, body, 0.06, 0.34, 0.06, ironMat, gx - 0.16, baseY + 0.34, 0.62 * Z_DEPTH_SCALE);
            box(THREE, body, 0.06, 0.34, 0.06, ironMat, gx + 0.16, baseY + 0.34, 0.62 * Z_DEPTH_SCALE);
        }

        // Baggage shed (left wing)
        const sw = 1.12, sd = 0.88 * Z_DEPTH_SCALE, sh = 0.78;
        box(THREE, body, sw, sh, sd, wallMat, -2.14, baseY + 0.26 + sh * 0.5, hz);
        box(THREE, body, sw + 0.08, 0.10, sd + 0.08, isAlpine ? snowMat : roofSlate, -2.14, baseY + 0.26 + sh + 0.04, hz);
        box(THREE, body, 0.54, 0.46, 0.05, darkWood, -2.14, baseY + 0.26 + 0.23, hz + sd * 0.5 + 0.01);
        addRearAndSideDetails(THREE, body, parts, { x: -2.14, y0: baseY + 0.26, z: hz, w: sw, d: sd, h: sh, kit, sideWindows: 1, backDoor: true });

        // Taxi rank canopy (right wing)
        box(THREE, body, 1.16, 0.08, 0.82 * Z_DEPTH_SCALE, isAlpine ? snowMat : awningMat, 2.16, baseY + 0.26 + 0.62, hz + 0.04);
        for (const px of [1.66, 2.16, 2.66]) {
            for (const pz of [hz - 0.30 * Z_DEPTH_SCALE, hz + 0.36 * Z_DEPTH_SCALE]) {
                box(THREE, body, 0.06, 0.62, 0.06, ironMat, px, baseY + 0.26 + 0.31, pz);
            }
        }
        // Small parked 1950s taxi silhouette under canopy (zero real brand)
        box(THREE, body, 0.48, 0.16, 0.22 * Z_DEPTH_SCALE, m(THREE, "#D6A832", 0.48, 0.28), 2.10, baseY + 0.38, hz + 0.06);
        box(THREE, body, 0.24, 0.12, 0.20 * Z_DEPTH_SCALE, m(THREE, "#34414E", 0.34, 0.40), 2.08, baseY + 0.50, hz + 0.06);

        // Tall quay flagpole
        cyl(THREE, body, 0.03, 0.048, 1.62, 8, decoMat, 2.52, baseY + 0.26 + 0.81, 0.36 * Z_DEPTH_SCALE);
        const fPivot = new THREE.Group();
        fPivot.position.set(2.52, baseY + 0.26 + 1.48, 0.36 * Z_DEPTH_SCALE);
        box(THREE, fPivot, 0.42, 0.18, 0.025, awningMat, 0.21, 0, 0);
        body.add(fPivot);
        pennantPivot = fPivot;

        for (const lx of [-2.44, -1.24, 0, 1.24, 2.44]) {
            addLampPost(THREE, body, parts, lx, baseY + 0.26, 0.46 * Z_DEPTH_SCALE, ironMat, glowMat);
        }
    }

    const overlays = createDamageOverlays(THREE, spec.width * 0.5, spec.height * 0.5 * Z_DEPTH_SCALE, 0.90);
    overlays.scorch.position.set(0, baseY + 0.04, 0);
    overlays.cracks.position.set(0, baseY + 0.04, 0);
    body.add(overlays.scorch, overlays.cracks);
    parts.scorch = overlays.scorch;
    parts.cracks = overlays.cracks;

    const rubble = createCivilianRubble(THREE, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 37 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        if (pennantPivot) {
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            pennantPivot.rotation.y = state === "ruined" ? 0 : Math.sin(phase) * 0.18;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
