/**
 * CV35 — Shared Three.js HD PBR builders for all 108 modular pieces for parks,
 * playgrounds, avenues, street trees, plots, paddocks, small places, and 2050
 * variants (`civilian-parks-catalog.mjs`).
 *
 * Strictly realistic 1947–1956 look (and `white-composite` for the 8 `n-2050-*`
 * variants), zero team colour (`team: false`), invented generic names on signs
 * only, zero red cross / red crescent, all 4 sides modelled via
 * `addRearAndSideDetails` on walled buildings.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addLamp,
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
import { PARKS_AND_PLOTS_BY_ID } from "/hd/civilian-parks-catalog.mjs";

function makeParts() {
    return {
        body: null, rubble: null, scorch: null, cracks: null,
        smokePuffs: [], shuttersOpen: [], shuttersClosed: [], shuttersBroken: [],
        washingIntact: [], washingSlack: [], nightGlowMeshes: [],
        lampsOn: [], lampsOff: [], emissiveMats: [], baseEmissiveIntensities: [], flagPivot: null
    };
}

function mat(THREE, color, roughness = 0.88, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function box(THREE, p, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function cyl(THREE, p, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function blob(THREE, p, rx, ry, rz, m, x = 0, y = 0, z = 0, rotY = 0) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), m);
    mesh.scale.set(rx, ry, rz);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    p.add(mesh);
    return mesh;
}

function makeKit(spec) {
    if (spec.era === "2050") return CIVILIAN_KITS["white-composite"];
    if (spec.climate === "desert") return CIVILIAN_KITS["coastal-stone"];
    if (spec.climate === "winter") return CIVILIAN_KITS["plain-concrete"];
    return CIVILIAN_KITS["european-brick"];
}

function makeGroundSlab(THREE, w, h, color) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, 0.10, h * Z_DEPTH_SCALE), mat(THREE, color, 0.96, 0.01));
    g.position.set(0, 0.05, 0);
    return g;
}

function buildSwings(THREE, parent, cx, cy, cz, scale, is2050, animatedList) {
    const frameMat = mat(THREE, is2050 ? "#CFD8DF" : "#444C54", 0.45, 0.65);
    const seatMat = mat(THREE, is2050 ? "#3E7BA6" : "#7A5838", 0.80);
    const ropeMat = mat(THREE, "#6C7074", 0.6, 0.5);
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.scale.setScalar(scale);
    // A-frame legs
    for (const sx of [-0.34, 0.34]) {
        box(THREE, g, 0.05, 0.82, 0.05, frameMat, sx, 0.38, -0.18, 0.24, 0, 0);
        box(THREE, g, 0.05, 0.82, 0.05, frameMat, sx, 0.38, 0.18, -0.24, 0, 0);
    }
    box(THREE, g, 0.78, 0.06, 0.06, frameMat, 0, 0.76, 0);
    // Two swinging seats
    for (const [i, sx] of [[-0.14, 0], [0.14, 1]].map(([v, idx]) => [idx, v])) {
        const pivot = new THREE.Group();
        pivot.position.set(sx, 0.76, 0);
        box(THREE, pivot, 0.02, 0.48, 0.02, ropeMat, -0.05, -0.24, 0);
        box(THREE, pivot, 0.02, 0.48, 0.02, ropeMat, 0.05, -0.24, 0);
        box(THREE, pivot, 0.16, 0.04, 0.12, seatMat, 0, -0.49, 0);
        // Tiny child torso on first swing
        if (i === 0) {
            box(THREE, pivot, 0.09, 0.15, 0.08, mat(THREE, "#B24C3C", 0.85), 0, -0.40, 0);
            blob(THREE, pivot, 0.05, 0.05, 0.05, mat(THREE, "#DFB492", 0.85), 0, -0.28, 0);
        }
        g.add(pivot);
        animatedList.push({ type: "swing", obj: pivot, phaseOff: i * 1.4 });
    }
    parent.add(g);
}

function buildSeesaw(THREE, parent, cx, cy, cz, scale, is2050, animatedList) {
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.scale.setScalar(scale);
    cyl(THREE, g, 0.07, 0.10, 0.24, 6, mat(THREE, is2050 ? "#CFD8DF" : "#444C54", 0.5, 0.6), 0, 0.12, 0);
    const plank = new THREE.Group();
    plank.position.set(0, 0.24, 0);
    box(THREE, plank, 0.82, 0.05, 0.14, mat(THREE, is2050 ? "#4C86A8" : "#A66A36", 0.82), 0, 0, 0);
    for (const sx of [-0.32, 0.32]) {
        box(THREE, plank, 0.03, 0.10, 0.10, mat(THREE, "#383D42", 0.5, 0.6), sx * 0.72, 0.06, 0);
    }
    g.add(plank);
    animatedList.push({ type: "seesaw", obj: plank, phaseOff: 0 });
    parent.add(g);
}

function buildMerryGoRound(THREE, parent, cx, cy, cz, scale, is2050, animatedList) {
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.scale.setScalar(scale);
    const spin = new THREE.Group();
    cyl(THREE, spin, 0.38, 0.38, 0.06, 12, mat(THREE, is2050 ? "#DCE4EA" : "#8F4A3C", 0.70, 0.25), 0, 0.08, 0);
    cyl(THREE, spin, 0.05, 0.07, 0.28, 6, mat(THREE, "#444B52", 0.5, 0.6), 0, 0.20, 0);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        box(THREE, spin, 0.035, 0.26, 0.035, mat(THREE, is2050 ? "#3E7BA6" : "#C9A13A", 0.45, 0.55), Math.cos(a) * 0.30, 0.22, Math.sin(a) * 0.30);
        if (i === 0) box(THREE, spin, 0.30, 0.035, 0.035, mat(THREE, is2050 ? "#3E7BA6" : "#C9A13A", 0.45, 0.55), 0.15, 0.34, 0);
    }
    g.add(spin);
    animatedList.push({ type: "spin", obj: spin, phaseOff: 0 });
    parent.add(g);
}

function buildSlide(THREE, parent, cx, cy, cz, scale, is2050) {
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.scale.setScalar(scale);
    const steel = mat(THREE, is2050 ? "#CFD8DF" : "#A6B0B8", 0.32, 0.75);
    const frame = mat(THREE, is2050 ? "#3E7BA6" : "#44545E", 0.55, 0.55);
    box(THREE, g, 0.18, 0.72, 0.22, frame, -0.22, 0.36, 0);
    box(THREE, g, 0.66, 0.05, 0.20, steel, 0.10, 0.36, 0, 0, 0, -0.78);
    parent.add(g);
}

function buildStreetTree(THREE, parent, spec, parts, animList) {
    const szScale = spec.sizeCode === "sm" ? 0.66 : spec.sizeCode === "lg" ? 1.06 : 0.86;
    const isDesert = spec.climate === "desert";
    const isWinter = spec.climate === "winter";
    const is2050 = spec.era === "2050";

    // Earth square kerb / iron guard around base
    const kerbMat = mat(THREE, is2050 ? "#CFD6DC" : "#787670", 0.88);
    box(THREE, parent, 0.56, 0.08, 0.56 * Z_DEPTH_SCALE, kerbMat, 0, 0.14, 0);
    box(THREE, parent, 0.44, 0.09, 0.44 * Z_DEPTH_SCALE, mat(THREE, isDesert ? "#B89A6C" : "#564838", 0.96), 0, 0.145, 0);

    // Optional circular wrap-around trunk bench on large avenue trees
    if (spec.hasBench) {
        cyl(THREE, parent, 0.34, 0.34, 0.12, 8, mat(THREE, "#7C5B3C", 0.88), 0, 0.22, 0);
    }

    // Iron guard bars on sm/md trees
    if (!spec.hasBench) {
        const iron = mat(THREE, is2050 ? "#8A9AA6" : "#34393E", 0.50, 0.68);
        for (const sx of [-0.17, 0.17]) {
            for (const sz of [-0.17, 0.17]) {
                box(THREE, parent, 0.03, 0.42, 0.03, iron, sx, 0.32, sz * Z_DEPTH_SCALE);
            }
        }
    }

    const trunkH = 0.88 * szScale;
    const treeFull = new THREE.Group();
    const treeBare = new THREE.Group();
    const trunkMat = mat(THREE, spec.species === "birch" ? "#D6CFC0" : "#54402E", 0.92);
    cyl(THREE, treeFull, 0.07 * szScale, 0.11 * szScale, trunkH, 7, trunkMat, 0, 0.14 + trunkH * 0.5, 0);
    cyl(THREE, treeBare, 0.07 * szScale, 0.11 * szScale, trunkH * 0.95, 7, trunkMat, 0, 0.14 + trunkH * 0.48, 0);
    // Bare twig branches for `dark` state
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        box(THREE, treeBare, 0.38 * szScale, 0.035, 0.035, trunkMat,
            Math.cos(a) * 0.16 * szScale, 0.14 + trunkH * 0.86, Math.sin(a) * 0.16 * szScale, 0, -a, 0.62);
    }

    const colorMap = {
        plane: ["#52783C", "#689046"],
        linden: ["#5A823A", "#729B48"],
        oak: ["#3E6630", "#527C3C"],
        chestnut: ["#486F34", "#5F8642"],
        "date-palm": ["#668246", "#7D9652"],
        olive: ["#748266", "#8C9878"],
        jacaranda: ["#765E9C", "#9278B8"],
        tamarisk: ["#7C8A58", "#949E6A"],
        spruce: ["#2C4C36", "#E6EEF2"],
        birch: ["#6E634C", "#E8EFF2"],
        "bare-elm": ["#5A5248", "#E6ECF0"],
        pine: ["#284430", "#E4ECF0"]
    };
    const [c1, c2] = colorMap[spec.species] || colorMap.plane;
    const m1 = mat(THREE, c1, 0.90);
    const m2 = mat(THREE, c2, 0.88);

    if (spec.species === "date-palm") {
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            box(THREE, treeFull, 0.42 * szScale, 0.05, 0.12 * szScale, i % 2 === 0 ? m1 : m2,
                Math.cos(a) * 0.20 * szScale, 0.14 + trunkH + 0.02, Math.sin(a) * 0.20 * szScale, 0, -a, -0.34);
        }
    } else if (spec.species === "spruce" || spec.species === "pine") {
        for (let i = 0; i < 3; i++) {
            const y = 0.14 + trunkH * 0.52 + i * 0.28 * szScale;
            cyl(THREE, treeFull, 0.04, (0.42 - i * 0.10) * szScale, 0.36 * szScale, 7, m1, 0, y, 0);
            if (isWinter) cyl(THREE, treeFull, 0.03, (0.32 - i * 0.08) * szScale, 0.10 * szScale, 7, m2, 0, y + 0.14 * szScale, 0);
        }
    } else if (spec.species === "bare-elm") {
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            box(THREE, treeFull, 0.44 * szScale, 0.04, 0.04, trunkMat,
                Math.cos(a) * 0.18 * szScale, 0.14 + trunkH * 0.88, Math.sin(a) * 0.18 * szScale, 0, -a, 0.58);
        }
        blob(THREE, treeFull, 0.26 * szScale, 0.10 * szScale, 0.26 * szScale, m2, 0, 0.14 + trunkH, 0);
    } else {
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            const d = i === 0 ? 0 : 0.18 * szScale;
            const s = (i === 0 ? 0.32 : 0.22) * szScale;
            blob(THREE, treeFull, s, s * 0.84, s, i % 2 === 0 ? m1 : m2, Math.cos(a) * d, 0.14 + trunkH + (i === 0 ? 0.12 : 0.02) * szScale, Math.sin(a) * d, a);
        }
    }

    treeBare.visible = false;
    parent.add(treeFull, treeBare);
    animList.push({ type: "sway", obj: treeFull, phaseOff: spec.species.length * 0.7 });
    return { treeFull, treeBare };
}

function buildBoundary(THREE, parent, style, shape, kit) {
    const halfX = 0.5;
    const halfZ = 0.5 * Z_DEPTH_SCALE;
    const wood = mat(THREE, "#7C5C3E", 0.90);
    const darkWood = mat(THREE, "#4D3724", 0.92);
    const iron = mat(THREE, "#4E565E", 0.52, 0.65);
    const hedge = mat(THREE, "#3F6B36", 0.92);
    const stone = mat(THREE, "#7E7B73", 0.94);

    const drawArm = (len, ox, oz, rotY, isGate = false) => {
        const g = new THREE.Group();
        g.position.set(ox, 0.10, oz);
        g.rotation.y = rotY;
        if (style === "post-rail") {
            box(THREE, g, len, 0.07, 0.06, wood, 0, 0.22, 0);
            box(THREE, g, len, 0.07, 0.06, wood, 0, 0.44, 0);
            box(THREE, g, 0.09, 0.54, 0.09, darkWood, -len * 0.42, 0.27, 0);
            box(THREE, g, 0.09, 0.54, 0.09, darkWood, len * 0.42, 0.27, 0);
            if (isGate) box(THREE, g, len * 0.56, 0.36, 0.05, wood, 0, 0.30, 0.06, 0, 0.55, 0);
        } else if (style === "wire") {
            for (const py of [0.16, 0.34, 0.52]) box(THREE, g, len, 0.025, 0.025, iron, 0, py, 0);
            for (const px of [-len * 0.44, 0, len * 0.44]) cyl(THREE, g, 0.03, 0.035, 0.58, 6, iron, px, 0.29, 0);
            if (isGate) box(THREE, g, len * 0.52, 0.42, 0.04, iron, 0, 0.30, 0.06, 0, 0.65, 0);
        } else if (style === "hedge") {
            box(THREE, g, len, 0.52, 0.28, hedge, 0, 0.26, 0);
            if (isGate) box(THREE, g, 0.08, 0.56, 0.32, darkWood, 0, 0.28, 0);
        } else {
            box(THREE, g, len, 0.46, 0.22, stone, 0, 0.23, 0);
            if (isGate) box(THREE, g, len * 0.48, 0.42, 0.06, darkWood, 0, 0.26, 0.04, 0, 0.50, 0);
        }
        parent.add(g);
    };

    if (shape === "corner") {
        drawArm(halfX, halfX * 0.5, 0, 0);
        drawArm(halfZ, 0, halfZ * 0.5, -Math.PI / 2);
        box(THREE, parent, 0.18, 0.56, 0.18, style === "drystone" ? stone : style === "hedge" ? hedge : darkWood, 0, 0.38, 0);
    } else if (shape === "gate") {
        drawArm(1.0, 0, 0, 0, true);
    } else {
        drawArm(1.0, 0, 0, 0, false);
    }
    return kit;
}

export function buildParkOrPlotBuilding(THREE, materials, { id }) {
    const spec = PARKS_AND_PLOTS_BY_ID[id];
    if (!spec) throw new Error(`Unknown CV35 piece: ${id}`);
    const kit = makeKit(spec);
    const is2050 = spec.era === "2050";
    const root = new THREE.Group();
    const parts = makeParts();
    const animList = [];
    let treeSwap = null;

    // Ground base (joinable pieces span full edge-to-edge tile without border gap)
    if (spec.joinable) {
        const bg = spec.climate === "desert" ? "#B8A482" : spec.climate === "winter" ? "#CFD6DC" : "#6F8258";
        root.add(makeGroundSlab(THREE, spec.width, spec.height, bg));
    } else {
        root.add(createCivilianGroundPlate(THREE, materials, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 13 }));
    }

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const k = spec.kind;

    const stoneMat = mat(THREE, is2050 ? "#E0E6EA" : spec.climate === "desert" ? "#D2BE9A" : "#9E9A90", 0.88);
    const brickMat = createWallMaterial(THREE, is2050 ? "concrete" : "brick", is2050 ? "#DFE5E9" : "#8D5242", { seed: 3501, repeatX: 1, repeatY: 1 });
    const woodMat = mat(THREE, "#7C5B3C", 0.90);
    const darkWood = mat(THREE, "#4D3724", 0.92);
    const ironMat = mat(THREE, "#3E454C", 0.50, 0.65);
    const waterMat = mat(THREE, "#4B92BA", 0.20, 0.16);
    const iceMat = mat(THREE, "#C8E4F2", 0.18, 0.22);
    const grassMat = mat(THREE, spec.climate === "winter" ? "#CFD8DC" : "#5F7E44", 0.94);
    const sandMat = mat(THREE, "#D6C08A", 0.96);
    const snowMat = mat(THREE, "#ECF2F5", 0.90);
    const glassMat = mat(THREE, "#9AC8DC", 0.22, 0.20);
    const roofKit = is2050 ? CIVILIAN_KITS["white-composite"] : kit;

    if (k === "playground-composite") {
        box(THREE, body, 1.82, 0.04, 1.82 * Z_DEPTH_SCALE, sandMat, 0, baseY + 0.02, 0);
        buildSwings(THREE, body, -0.45, baseY + 0.04, -0.35 * Z_DEPTH_SCALE, 0.95, is2050, animList);
        buildSlide(THREE, body, 0.45, baseY + 0.04, -0.32 * Z_DEPTH_SCALE, 0.92, is2050);
        buildSeesaw(THREE, body, -0.42, baseY + 0.04, 0.36 * Z_DEPTH_SCALE, 0.95, is2050, animList);
        buildMerryGoRound(THREE, body, 0.42, baseY + 0.04, 0.36 * Z_DEPTH_SCALE, 0.92, is2050, animList);
    } else if (k === "swings") {
        buildSwings(THREE, body, 0, baseY, 0, 1.0, is2050, animList);
    } else if (k === "slide") {
        buildSlide(THREE, body, 0, baseY, 0, 1.05, is2050);
    } else if (k === "seesaw") {
        buildSeesaw(THREE, body, 0, baseY, 0, 1.0, is2050, animList);
    } else if (k === "sandpit") {
        box(THREE, body, 0.78, 0.14, 0.78 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.07, 0);
        box(THREE, body, 0.64, 0.10, 0.64 * Z_DEPTH_SCALE, sandMat, 0, baseY + 0.11, 0);
        cyl(THREE, body, 0.06, 0.05, 0.11, 7, mat(THREE, "#C84C36", 0.6), 0.14, baseY + 0.20, 0.08);
    } else if (k === "climbing-frame") {
        for (const sx of [-0.28, 0, 0.28]) {
            for (const sz of [-0.24, 0.24]) box(THREE, body, 0.04, 0.66, 0.04, ironMat, sx, baseY + 0.33, sz * Z_DEPTH_SCALE);
        }
        for (const hy of [0.28, 0.50, 0.66]) {
            box(THREE, body, 0.60, 0.04, 0.04, ironMat, 0, baseY + hy, -0.24 * Z_DEPTH_SCALE);
            box(THREE, body, 0.60, 0.04, 0.04, ironMat, 0, baseY + hy, 0.24 * Z_DEPTH_SCALE);
            box(THREE, body, 0.04, 0.04, 0.50 * Z_DEPTH_SCALE, ironMat, -0.28, baseY + hy, 0);
            box(THREE, body, 0.04, 0.04, 0.50 * Z_DEPTH_SCALE, ironMat, 0.28, baseY + hy, 0);
        }
    } else if (k === "merry-go-round") {
        buildMerryGoRound(THREE, body, 0, baseY, 0, 1.05, is2050, animList);
    } else if (k === "hopscotch") {
        box(THREE, body, 0.86, 0.03, 0.86 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.015, 0);
        const chalk = mat(THREE, "#F4F6F0", 0.96);
        for (let i = -2; i <= 2; i++) box(THREE, body, i === 0 ? 0.36 : 0.18, 0.04, 0.14 * Z_DEPTH_SCALE, chalk, 0, baseY + 0.02, i * 0.14 * Z_DEPTH_SCALE);
    } else if (k === "path-straight" || k === "garden-path") {
        box(THREE, body, 1.0, 0.035, (k === "garden-path" ? 0.44 : 0.62) * Z_DEPTH_SCALE, is2050 ? stoneMat : mat(THREE, "#C2B69C", 0.94), 0, baseY + 0.018, 0);
    } else if (k === "path-curve") {
        const pm = mat(THREE, "#C2B69C", 0.94);
        box(THREE, body, 0.78, 0.035, 0.54 * Z_DEPTH_SCALE, pm, 0.11, baseY + 0.018, 0);
        box(THREE, body, 0.54, 0.035, 0.78 * Z_DEPTH_SCALE, pm, 0, baseY + 0.018, 0.11 * Z_DEPTH_SCALE);
    } else if (k === "flower-bed") {
        box(THREE, body, 0.84, 0.08, 0.68 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.04, 0);
        box(THREE, body, 0.72, 0.09, 0.56 * Z_DEPTH_SCALE, mat(THREE, "#5A4A36", 0.96), 0, baseY + 0.05, 0);
        const fCols = spec.variant === "autumn" ? ["#C87228", "#D8A634", "#983E2E"]
            : spec.variant === "winter" ? ["#E8EFF2", "#9AB0B8", "#DCE6EC"]
            : ["#D84C54", "#E8C842", "#6E98E0"];
        for (let i = 0; i < 6; i++) blob(THREE, body, 0.09, 0.08, 0.09, mat(THREE, fCols[i % 3], 0.84), -0.24 + (i % 3) * 0.24, baseY + 0.14, (i < 3 ? -0.14 : 0.14) * Z_DEPTH_SCALE);
    } else if (k === "pond-ducks" || k === "pond-icerink") {
        const isIce = k === "pond-icerink";
        cyl(THREE, body, 0.84, 0.88, 0.08, 16, stoneMat, 0, baseY + 0.04, 0);
        cyl(THREE, body, 0.74, 0.74, 0.09, 16, isIce ? iceMat : waterMat, 0, baseY + 0.045, 0);
        if (!isIce) {
            // Small arched wooden footbridge + animated duck dots
            box(THREE, body, 0.82, 0.08, 0.24 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.22, -0.04 * Z_DEPTH_SCALE);
            for (const dx of [-0.36, 0.36]) box(THREE, body, 0.12, 0.20, 0.26 * Z_DEPTH_SCALE, darkWood, dx, baseY + 0.14, -0.04 * Z_DEPTH_SCALE);
            for (let i = 0; i < 3; i++) {
                const duck = blob(THREE, body, 0.06, 0.045, 0.08, mat(THREE, "#F2EFE8", 0.75), -0.28 + i * 0.24, baseY + 0.12, 0.32 * Z_DEPTH_SCALE);
                animList.push({ type: "duck", obj: duck, phaseOff: i * 1.6 });
            }
        } else {
            // Snow rim & park bench on ice-rink bank
            box(THREE, body, 0.56, 0.12, 0.18 * Z_DEPTH_SCALE, snowMat, -0.52, baseY + 0.10, 0.62 * Z_DEPTH_SCALE);
        }
    } else if (k === "fountain") {
        cyl(THREE, body, 0.40, 0.42, 0.14, 12, stoneMat, 0, baseY + 0.07, 0);
        cyl(THREE, body, 0.32, 0.32, 0.15, 12, waterMat, 0, baseY + 0.075, 0);
        cyl(THREE, body, 0.12, 0.16, 0.38, 10, stoneMat, 0, baseY + 0.28, 0);
        const jet = cyl(THREE, body, 0.04, 0.08, 0.36, 8, mat(THREE, "#B4E4FA", 0.2), 0, baseY + 0.62, 0);
        animList.push({ type: "jet", obj: jet, phaseOff: 0 });
    } else if (k === "bandstand") {
        cyl(THREE, body, 0.76, 0.80, 0.24, 8, stoneMat, 0, baseY + 0.12, 0);
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            cyl(THREE, body, 0.035, 0.035, 0.78, 6, ironMat, Math.cos(a) * 0.64, baseY + 0.62, Math.sin(a) * 0.64);
        }
        cyl(THREE, body, 0.08, 0.88, 0.54, 8, mat(THREE, "#4D6D62", 0.62, 0.32), 0, baseY + 1.24, 0);
    } else if (k === "statue") {
        box(THREE, body, 0.44, 0.42, 0.44 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.21, 0);
        cyl(THREE, body, 0.09, 0.13, 0.54, 8, mat(THREE, "#4A5A52", 0.45, 0.58), 0, baseY + 0.68, 0);
    } else if (k === "drinking-tap") {
        cyl(THREE, body, 0.10, 0.14, 0.42, 8, stoneMat, 0, baseY + 0.21, 0);
        cyl(THREE, body, 0.14, 0.10, 0.08, 8, ironMat, 0, baseY + 0.42, 0);
    } else if (k === "tea-kiosk" || k === "keepers-hut" || k === "public-toilet") {
        const w = 0.72, d = 0.64 * Z_DEPTH_SCALE, h = 0.68;
        box(THREE, body, w, h, d, k === "public-toilet" ? stoneMat : brickMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: roofKit, seed: 3511 });
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: d * 0.5 + 0.01, width: 0.22, height: 0.36, kit: roofKit, withLamp: true });
        if (k === "tea-kiosk") addSign(THREE, body, { x: 0, y: baseY + h - 0.10, z: d * 0.5 + 0.02, width: 0.58, height: 0.13, text: "PARK TEA", kit: roofKit });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit: roofKit, sideWindows: 1, backDoor: true });
    } else if (k === "chess-table") {
        box(THREE, body, 0.40, 0.32, 0.40 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.16, 0);
        box(THREE, body, 0.30, 0.04, 0.30 * Z_DEPTH_SCALE, mat(THREE, "#2B2D30", 0.7), 0, baseY + 0.34, 0);
        for (const sx of [-0.30, 0.30]) box(THREE, body, 0.14, 0.20, 0.32 * Z_DEPTH_SCALE, stoneMat, sx, baseY + 0.10, 0);
    } else if (k === "boat-hire-hut") {
        const w = 1.48, d = 0.70 * Z_DEPTH_SCALE, h = 0.68;
        box(THREE, body, w, h, d, woodMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: roofKit, seed: 3521 });
        addDoor(THREE, body, parts, { x: -0.30, y: baseY + 0.20, z: d * 0.5 + 0.01, width: 0.26, height: 0.38, kit: roofKit, withLamp: true });
        addSign(THREE, body, { x: 0.24, y: baseY + h - 0.12, z: d * 0.5 + 0.02, width: 0.68, height: 0.14, text: "BOATS", kit: roofKit });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit: roofKit, sideWindows: 1, backDoor: true });
    } else if (k === "gate-railings") {
        for (const sx of [-0.94, -0.32, 0.32, 0.94]) box(THREE, body, 0.14, 0.88, 0.14, stoneMat, sx, baseY + 0.44, 0);
        box(THREE, body, 2.0, 0.06, 0.06, ironMat, 0, baseY + 0.72, 0);
        box(THREE, body, 2.0, 0.06, 0.06, ironMat, 0, baseY + 0.22, 0);
        for (let i = -8; i <= 8; i++) box(THREE, body, 0.03, 0.56, 0.03, ironMat, i * 0.11, baseY + 0.48, 0);
    } else if (k === "palm-water-channel") {
        box(THREE, body, 1.82, 0.06, 1.82 * Z_DEPTH_SCALE, mat(THREE, "#D6C4A2", 0.92), 0, baseY + 0.03, 0);
        box(THREE, body, 0.44, 0.08, 1.82 * Z_DEPTH_SCALE, waterMat, 0, baseY + 0.05, 0);
        for (const sx of [-0.58, 0.58]) {
            for (const sz of [-0.52, 0.52]) {
                cyl(THREE, body, 0.06, 0.09, 0.95, 6, darkWood, sx, baseY + 0.48, sz * Z_DEPTH_SCALE);
                for (let f = 0; f < 5; f++) {
                    const a = (f / 5) * Math.PI * 2;
                    box(THREE, body, 0.46, 0.04, 0.12, mat(THREE, "#668246", 0.88), sx + Math.cos(a) * 0.22, baseY + 0.96, sz * Z_DEPTH_SCALE + Math.sin(a) * 0.22, 0, -a, -0.30);
                }
            }
        }
    } else if (k === "shaded-arcade") {
        const w = 1.72, d = 0.72 * Z_DEPTH_SCALE, h = 0.82;
        box(THREE, body, w, 0.12, d, stoneMat, 0, baseY + h, 0);
        box(THREE, body, w, h, 0.12, stoneMat, 0, baseY + h * 0.5, -d * 0.42);
        for (const px of [-0.74, -0.24, 0.24, 0.74]) box(THREE, body, 0.12, h, 0.12, stoneMat, px, baseY + h * 0.5, d * 0.42);
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d: 0.18, h, kit: roofKit, sideWindows: 1, backDoor: false });
    } else if (k === "bench-snow") {
        box(THREE, body, 0.66, 0.08, 0.22 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.20, 0);
        box(THREE, body, 0.66, 0.18, 0.06, woodMat, 0, baseY + 0.34, -0.10 * Z_DEPTH_SCALE);
        box(THREE, body, 0.66, 0.05, 0.20 * Z_DEPTH_SCALE, snowMat, 0, baseY + 0.26, 0.02);
    } else if (k === "street-tree") {
        treeSwap = buildStreetTree(THREE, body, spec, parts, animList);
    } else if (k === "boundary") {
        buildBoundary(THREE, body, spec.variant, spec.shape, kit);
    } else if (k === "stable" || k === "paddock-shelter") {
        const w = 1.72, d = 0.76 * Z_DEPTH_SCALE, h = 0.74;
        box(THREE, body, w, h, d, woodMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: 3533 });
        if (k === "stable") {
            addDoor(THREE, body, parts, { x: -0.40, y: baseY + 0.22, z: d * 0.5 + 0.01, width: 0.28, height: 0.40, kit, withLamp: true });
            addDoor(THREE, body, parts, { x: 0.40, y: baseY + 0.22, z: d * 0.5 + 0.01, width: 0.28, height: 0.40, kit, withLamp: false });
        } else {
            box(THREE, body, w * 0.82, h * 0.74, 0.08, mat(THREE, "#28221C", 0.96), 0, baseY + h * 0.37, d * 0.5 + 0.01);
        }
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "trough") {
        box(THREE, body, 0.68, 0.26, 0.34 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.13, 0);
        box(THREE, body, 0.56, 0.08, 0.22 * Z_DEPTH_SCALE, waterMat, 0, baseY + 0.24, 0);
    } else if (k === "hay-rack") {
        box(THREE, body, 0.62, 0.38, 0.34 * Z_DEPTH_SCALE, darkWood, 0, baseY + 0.20, 0);
        box(THREE, body, 0.52, 0.22, 0.26 * Z_DEPTH_SCALE, mat(THREE, "#C8A64E", 0.92), 0, baseY + 0.30, 0);
    } else if (k === "jumps") {
        for (const sx of [-0.36, 0.36]) box(THREE, body, 0.08, 0.44, 0.08, mat(THREE, "#ECE8DC", 0.85), sx, baseY + 0.22, 0);
        box(THREE, body, 0.76, 0.08, 0.06, mat(THREE, "#A84232", 0.8), 0, baseY + 0.32, 0);
        box(THREE, body, 0.76, 0.08, 0.06, mat(THREE, "#ECE8DC", 0.8), 0, baseY + 0.18, 0);
    } else if (k === "chicken-run") {
        box(THREE, body, 0.34, 0.38, 0.42 * Z_DEPTH_SCALE, woodMat, -0.22, baseY + 0.19, 0);
        box(THREE, body, 0.42, 0.28, 0.48 * Z_DEPTH_SCALE, mat(THREE, "#7B8288", 0.6, 0.4), 0.18, baseY + 0.14, 0);
    } else if (k === "dog-kennel") {
        box(THREE, body, 0.42, 0.36, 0.48 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.18, 0);
        box(THREE, body, 0.16, 0.22, 0.06, mat(THREE, "#1E1A16", 0.96), 0, baseY + 0.11, 0.24 * Z_DEPTH_SCALE);
    } else if (k === "beehives") {
        for (const sx of [-0.22, 0.22]) {
            box(THREE, body, 0.28, 0.38, 0.28 * Z_DEPTH_SCALE, mat(THREE, "#E6DEC8", 0.86), sx, baseY + 0.19, 0);
            box(THREE, body, 0.32, 0.06, 0.32 * Z_DEPTH_SCALE, mat(THREE, "#6E665A", 0.8), sx, baseY + 0.40, 0);
        }
    } else if (k === "greenhouse") {
        const w = 1.66, d = 0.76 * Z_DEPTH_SCALE, h = 0.62;
        box(THREE, body, w, 0.18, d, is2050 ? stoneMat : brickMat, 0, baseY + 0.09, 0);
        box(THREE, body, w - 0.04, h - 0.16, d - 0.04, glassMat, 0, baseY + 0.18 + (h - 0.16) * 0.5, 0);
        addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit: roofKit, seed: 3541 });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h: 0.44, kit: roofKit, sideWindows: 1, backDoor: true });
    } else if (k === "vegetable-rows") {
        for (let r = -1; r <= 1; r++) {
            box(THREE, body, 0.82, 0.08, 0.16 * Z_DEPTH_SCALE, mat(THREE, "#5A4A36", 0.96), 0, baseY + 0.04, r * 0.24 * Z_DEPTH_SCALE);
            for (let c = -1; c <= 1; c++) blob(THREE, body, 0.09, 0.07, 0.09, mat(THREE, "#528238", 0.88), c * 0.24, baseY + 0.11, r * 0.24 * Z_DEPTH_SCALE);
        }
    } else if (k === "garden-shed") {
        const w = 0.62, d = 0.56 * Z_DEPTH_SCALE, h = 0.58;
        box(THREE, body, w, h, d, woodMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: 3547 });
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: d * 0.5 + 0.01, width: 0.22, height: 0.36, kit, withLamp: false });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1, backDoor: false });
    } else if (k === "private-garage") {
        const w = 0.78, d = 1.48 * Z_DEPTH_SCALE, h = 0.66;
        box(THREE, body, w, h, d * 0.64, brickMat, 0, baseY + h * 0.5, -d * 0.16);
        addRoof(THREE, body, { width: w + 0.06, depth: d * 0.66, baseY: baseY + h, kit, seed: 3551 });
        box(THREE, body, 0.56, 0.44, 0.06, mat(THREE, "#E6DFCB", 0.82), 0, baseY + 0.22, d * 0.16 + 0.01);
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -d * 0.16, w, d: d * 0.64, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "washing-line") {
        for (const sx of [-0.34, 0.34]) cyl(THREE, body, 0.03, 0.035, 0.62, 6, darkWood, sx, baseY + 0.31, 0);
        box(THREE, body, 0.68, 0.02, 0.02, ironMat, 0, baseY + 0.58, 0);
        for (let i = 0; i < 3; i++) box(THREE, body, 0.14, 0.22, 0.03, mat(THREE, i === 1 ? "#5882A8" : "#ECE8DC", 0.9), -0.20 + i * 0.20, baseY + 0.46, 0);
    } else if (k === "paddling-pool") {
        cyl(THREE, body, 0.38, 0.40, 0.12, 12, mat(THREE, "#DCE4EA", 0.8), 0, baseY + 0.06, 0);
        cyl(THREE, body, 0.32, 0.32, 0.13, 12, waterMat, 0, baseY + 0.065, 0);
    } else if (k === "allotments") {
        for (let qx = -1; qx <= 1; qx += 2) {
            for (let qz = -1; qz <= 1; qz += 2) {
                box(THREE, body, 0.78, 0.06, 0.78 * Z_DEPTH_SCALE, mat(THREE, "#5A4A36", 0.96), qx * 0.45, baseY + 0.03, qz * 0.45 * Z_DEPTH_SCALE);
                box(THREE, body, 0.62, 0.09, 0.18 * Z_DEPTH_SCALE, mat(THREE, "#528038", 0.9), qx * 0.45, baseY + 0.08, (qz * 0.45 - 0.16) * Z_DEPTH_SCALE);
                box(THREE, body, 0.62, 0.09, 0.18 * Z_DEPTH_SCALE, mat(THREE, "#B8A042", 0.9), qx * 0.45, baseY + 0.08, (qz * 0.45 + 0.16) * Z_DEPTH_SCALE);
            }
        }
        box(THREE, body, 0.34, 0.38, 0.30 * Z_DEPTH_SCALE, woodMat, -0.45, baseY + 0.19, -0.45 * Z_DEPTH_SCALE);
    } else if (k === "football-field") {
        box(THREE, body, 3.82, 0.03, 1.82 * Z_DEPTH_SCALE, mat(THREE, "#4D7838", 0.95), 0, baseY + 0.015, 0);
        const line = mat(THREE, "#F0F2EC", 0.9);
        box(THREE, body, 0.05, 0.04, 1.66 * Z_DEPTH_SCALE, line, 0, baseY + 0.02, 0);
        for (const gx of [-1.72, 1.72]) {
            box(THREE, body, 0.16, 0.36, 0.56 * Z_DEPTH_SCALE, mat(THREE, "#ECEFE8", 0.7), gx, baseY + 0.18, 0);
        }
    } else if (k === "tennis-court") {
        box(THREE, body, 2.74, 0.03, 1.72 * Z_DEPTH_SCALE, mat(THREE, "#9A5240", 0.92), 0, baseY + 0.015, 0);
        box(THREE, body, 0.04, 0.22, 1.48 * Z_DEPTH_SCALE, mat(THREE, "#EFEFE8", 0.8), 0, baseY + 0.12, 0);
    } else if (k === "bowls-green") {
        box(THREE, body, 1.78, 0.04, 1.78 * Z_DEPTH_SCALE, mat(THREE, "#4C7D3E", 0.94), 0, baseY + 0.02, 0);
        box(THREE, body, 0.44, 0.36, 0.30 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.18, -0.72 * Z_DEPTH_SCALE);
    } else if (k === "bus-stop") {
        box(THREE, body, 0.74, 0.08, 0.44 * Z_DEPTH_SCALE, mat(THREE, is2050 ? "#CFD8E0" : "#44545E", 0.55, 0.45), 0, baseY + 0.62, 0);
        box(THREE, body, 0.70, 0.58, 0.06, is2050 ? glassMat : mat(THREE, "#7C888E", 0.8), 0, baseY + 0.31, -0.18 * Z_DEPTH_SCALE);
        box(THREE, body, 0.54, 0.08, 0.16 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.20, -0.06 * Z_DEPTH_SCALE);
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w: 0.70, d: 0.12, h: 0.58, kit: roofKit, sideWindows: 1, backDoor: false });
    } else if (k === "taxi-rank") {
        box(THREE, body, 1.74, 0.04, 0.66 * Z_DEPTH_SCALE, mat(THREE, "#64686C", 0.92), 0, baseY + 0.02, 0);
        cyl(THREE, body, 0.04, 0.04, 0.72, 6, ironMat, -0.74, baseY + 0.36, 0.16 * Z_DEPTH_SCALE);
        box(THREE, body, 0.36, 0.16, 0.06, mat(THREE, "#D6A832", 0.75), -0.74, baseY + 0.68, 0.16 * Z_DEPTH_SCALE);
    } else if (k === "war-memorial") {
        box(THREE, body, 0.68, 0.14, 0.68 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.07, 0);
        box(THREE, body, 0.38, 0.26, 0.38 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.27, 0);
        cyl(THREE, body, 0.04, 0.14, 0.88, 4, mat(THREE, "#CFCAC0", 0.82), 0, baseY + 0.84, 0);
    } else if (k === "market-pitch") {
        box(THREE, body, 1.68, 0.04, 0.74 * Z_DEPTH_SCALE, mat(THREE, "#9A9284", 0.94), 0, baseY + 0.02, 0);
        for (const sx of [-0.46, 0.46]) {
            box(THREE, body, 0.62, 0.32, 0.42 * Z_DEPTH_SCALE, woodMat, sx, baseY + 0.16, 0);
            box(THREE, body, 0.68, 0.06, 0.56 * Z_DEPTH_SCALE, mat(THREE, sx < 0 ? "#A84232" : "#3E6888", 0.84), sx, baseY + 0.66, 0, 0.14, 0, 0);
        }
    } else if (k === "lake-jetty") {
        box(THREE, body, 1.84, 0.10, 0.58 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.16, 0);
        for (const px of [-0.72, 0, 0.72]) {
            for (const pz of [-0.22, 0.22]) cyl(THREE, body, 0.055, 0.06, 0.34, 6, darkWood, px, baseY + 0.12, pz * Z_DEPTH_SCALE);
        }
    }

    const overlays = createDamageOverlays(THREE, spec.width * 0.5, spec.height * 0.5 * Z_DEPTH_SCALE, 0.8);
    overlays.scorch.position.set(0, baseY, 0);
    overlays.cracks.position.set(0, baseY, 0);
    body.add(overlays.scorch, overlays.cracks);
    parts.scorch = overlays.scorch;
    parts.cracks = overlays.cracks;

    const rubble = createCivilianRubble(THREE, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 17 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        if (treeSwap) {
            treeSwap.treeFull.visible = state === "lit" || state === "damaged";
            treeSwap.treeBare.visible = state === "dark";
        }
        for (const a of animList) {
            if (state !== "lit") {
                if (a.type === "swing") a.obj.rotation.x = 0;
                if (a.type === "seesaw") a.obj.rotation.z = 0;
                if (a.type === "sway") a.obj.rotation.z = state === "damaged" ? -0.16 : 0;
                continue;
            }
            if (a.type === "swing") a.obj.rotation.x = Math.sin(phase + a.phaseOff) * 0.52;
            if (a.type === "seesaw") a.obj.rotation.z = Math.sin(phase) * 0.24;
            if (a.type === "spin") a.obj.rotation.y = phase;
            if (a.type === "sway") a.obj.rotation.z = Math.sin(phase + a.phaseOff) * 0.08;
            if (a.type === "duck") a.obj.position.x = -0.28 + Math.sin(phase + a.phaseOff) * 0.22;
            if (a.type === "jet") a.obj.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(phase));
        }
    };

    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
