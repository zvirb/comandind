/**
 * Shared Three.js HD PBR models for CV31 1950s bazaar street:
 * houses that share walls and stack up over narrow lanes (1x1, 1x2, 2x2,
 * 1–4 floors, 14 fronts, 9 tops, timber-beam cantilevers, roof-to-roof stairs,
 * ruined inner-wall gaps), 4 elevated over-lane covers, 8 in-lane stalls /
 * sacks / pots / handcart / cats / GV09 night lanterns, and 2 hill-lane
 * step/wall pieces.
 *
 * Historical 1940s–1950s archival photograph models (zero film sets copied):
 *   - K. A. C. Creswell Photographic Archive (AUC / Ashmolean), Cairo
 *   - G. Eric and Edith Matson Collection (Library of Congress), Cairo & Aleppo
 *   - Jacques Belin Archive & Édouard Boubat (1954), Fes el-Bali
 *
 * Zero team colour (`team: false`), zero unchecked Arabic text, zero real brands.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addDrainpipe,
    addLamp,
    addWashingLine,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";
import { BAZAAR_HOUSE_PRESETS, BAZAAR_PALETTE, generateBazaarHouseSpec } from "/hd/civilian-bazaar-recipes.mjs";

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

function addLantern(THREE, parent, stateParts, { x, y, z, color = "#FFCA6A", scale = 1 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);

    const brassMat = new THREE.MeshStandardMaterial({ color: "#8A6B36", roughness: 0.38, metalness: 0.72 });
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.05, 6), brassMat);
    cap.position.y = 0.055;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.03, 6), brassMat);
    base.position.y = -0.055;
    g.add(cap, base);

    const offMat = new THREE.MeshStandardMaterial({ color: "#58524A", roughness: 0.45 });
    const globeOff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.085, 6), offMat);
    g.add(globeOff);
    stateParts.lampsOff.push(globeOff);

    const onMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
        roughness: 0.15
    });
    stateParts.emissiveMats.push(onMat);
    stateParts.baseEmissiveIntensities.push(2.2);
    const globeOn = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.088, 6), onMat);
    markNightGlow(globeOn, color);
    g.add(globeOn);
    stateParts.lampsOn.push(globeOn);
    stateParts.nightGlowMeshes.push(globeOn);
    return g;
}

function addBazaarCat(THREE, parent, { x, y, z, coatHex = "#C27D44", sitting = false, rotY = 0 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);
    const mat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.90 });
    if (sitting) {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.065), mat);
        body.position.y = 0.042;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.052), mat);
        head.position.set(0, 0.098, 0.014);
        const earL = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.025, 4), mat);
        earL.position.set(-0.018, 0.128, 0.014);
        const earR = earL.clone();
        earR.position.x = 0.018;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.075), mat);
        tail.position.set(0.025, 0.02, -0.045);
        tail.rotation.y = 0.4;
        g.add(body, head, earL, earR, tail);
    } else {
        // Curled sleeping bazaar cat
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.042, 8), mat);
        body.position.y = 0.021;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.042), mat);
        head.position.set(0.036, 0.036, 0.022);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.02, 4), mat);
        ear.position.set(0.045, 0.06, 0.022);
        g.add(body, head, ear);
    }
    return g;
}

function createCarpetMaterial(THREE, seed = 1) {
    const size = 64;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const bases = ["#8C3B34", "#3F596E", "#A6773E", "#6F3E3A"];
    ctx.fillStyle = bases[seed % bases.length];
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#E6D8BC";
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, size - 10, size - 10);
    ctx.fillStyle = "#C9A15A";
    ctx.beginPath();
    ctx.moveTo(size / 2, 14);
    ctx.lineTo(size - 16, size / 2);
    ctx.lineTo(size / 2, size - 14);
    ctx.lineTo(16, size / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2E4052";
    ctx.fillRect(size / 2 - 7, size / 2 - 7, 14, 14);
    const map = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.94 });
}

function addMashrabiya(THREE, body, parts, { x, y, z, width = 0.42, height = 0.42, depth = 0.18 }) {
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5E4028", roughness: 0.88 });
    const latticeMat = new THREE.MeshStandardMaterial({ color: "#442C1B", roughness: 0.92 });
    const glowMat = new THREE.MeshStandardMaterial({
        color: "#FFD488",
        emissive: "#FFB84D",
        emissiveIntensity: 0.82,
        roughness: 0.30
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), woodMat);
    box.position.set(x, y, z + depth * 0.5);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, height * 0.62, 0.024), glowMat);
    screen.position.set(x, y, z + depth + 0.004);
    markNightGlow(screen, "#FFB84D");
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.022, height * 0.62, 0.034), latticeMat);
    barV.position.set(x, y, z + depth + 0.008);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.022, 0.034), latticeMat);
    barH.position.set(x, y, z + depth + 0.008);
    body.add(box, screen, barV, barH);
    for (const sx of [-0.34, 0.34]) {
        const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, depth * 0.9), woodMat);
        corbel.position.set(x + sx * width, y - height * 0.5 - 0.05, z + depth * 0.42);
        body.add(corbel);
    }
    parts.nightGlowMeshes.push(screen);
    parts.emissiveMats.push(glowMat);
    parts.baseEmissiveIntensities.push(0.82);
}

function addBazaarGroundPlate(THREE, materials, widthTiles, heightTiles, sharedSides, kit, seed) {
    const plate = new THREE.Group();
    const depth = heightTiles * Z_DEPTH_SCALE;
    const curbMat = new THREE.MeshStandardMaterial({ color: kit.curbColor, roughness: 0.92 });
    const groundMat = createWallMaterial(THREE, "stone", kit.groundColor, { seed, repeatX: widthTiles, repeatY: heightTiles });
    const base = new THREE.Mesh(new THREE.BoxGeometry(widthTiles, 0.07, depth), curbMat);
    base.position.set(0, 0.035, 0);
    base.receiveShadow = true;
    plate.add(base);
    const insetL = sharedSides.left ? 0 : 0.04;
    const insetR = sharedSides.right ? 0 : 0.04;
    const insetB = sharedSides.back ? 0 : 0.04;
    const insetF = sharedSides.front ? 0 : 0.04;
    const top = new THREE.Mesh(
        new THREE.BoxGeometry(widthTiles - insetL - insetR, 0.03, depth - insetB - insetF),
        groundMat
    );
    top.position.set((insetL - insetR) * 0.5, 0.085, (insetB - insetF) * 0.5);
    top.receiveShadow = true;
    plate.add(top);
    return plate;
}

/**
 * Standing neighbour inner party walls for ruined bazaar houses: limewashed
 * mud-brick plaster, faded ochre/cobalt dado band, recessed arched wall niches
 * (taqa), exposed cedar joist sockets, broken joists & low rubble.
 */
export function createBazaarInnerWallGap(THREE, { widthTiles = 1, heightTiles = 2, wallHex = "#D8C4A4", dadoHex = "#BFA888", seed = 3199 } = {}) {
    const gap = new THREE.Group();
    const baseY = 0.10;
    const d = Math.min(heightTiles * Z_DEPTH_SCALE * 0.78, 1.85);
    const h = 1.18;
    const hw = widthTiles * 0.5 - 0.05;
    const plasterMat = createWallMaterial(THREE, "plaster", wallHex, { seed, repeatX: 1, repeatY: 2 });
    const dadoMat = new THREE.MeshStandardMaterial({ color: dadoHex, roughness: 0.94 });
    const nicheMat = new THREE.MeshStandardMaterial({ color: "#4D4238", roughness: 0.96 });
    const joistMat = new THREE.MeshStandardMaterial({ color: "#4D3522", roughness: 0.92 });

    for (const side of [-1, 1]) {
        const wx = side * hw;
        const wh = side < 0 ? h : h * 0.84;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.09, wh, d), plasterMat);
        slab.position.set(wx, baseY + wh * 0.5, 0);
        gap.add(slab);

        const inX = wx - side * 0.048;
        const dado = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.34, d * 0.90), dadoMat);
        dado.position.set(inX, baseY + 0.18, 0);
        gap.add(dado);

        // Two recessed arched wall niches (taqa)
        for (const nz of [-0.26, 0.24]) {
            const niche = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.18), nicheMat);
            niche.position.set(inX, baseY + 0.56, nz * d);
            gap.add(niche);
        }
        // Exposed broken cedar floor joists
        for (const jz of [-0.22, 0.22]) {
            const joist = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), joistMat);
            joist.position.set(inX - side * 0.09, baseY + 0.52, jz * d);
            joist.rotation.z = side * 0.18;
            gap.add(joist);
        }
    }
    const rubble = createCivilianRubble(THREE, widthTiles, heightTiles, { kitId: "coastal-stone", seed: seed + 17 });
    rubble.visible = true;
    rubble.scale.set(0.76, 0.68, 0.78);
    gap.add(rubble);
    return gap;
}

function addBazaarFrontDetails(THREE, body, parts, kit, spec, { cx, cz, w, d, h, baseY, floorH, upperFrontZ = null }) {
    const fz = cz + d * 0.5;
    const ufz = upperFrontZ !== null ? upperFrontZ : fz;
    const woodMat = new THREE.MeshStandardMaterial({ color: "#583B26", roughness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: spec.trimHex, roughness: 0.84 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: spec.lowerStoneHex, roughness: 0.92 });
    const front = spec.front;

    if (front === "studded-door") {
        addDoor(THREE, body, parts, { x: cx, y: baseY + 0.21, z: fz + 0.01, width: 0.24, height: 0.34, kit, withLamp: true });
        for (const sx of [-0.07, 0.07]) {
            const stud = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.025), new THREE.MeshStandardMaterial({ color: "#2D2A28", metalness: 0.7, roughness: 0.45 }));
            stud.position.set(cx + sx, baseY + 0.22, fz + 0.05);
            body.add(stud);
        }
    } else if (front === "arched-door") {
        addDoor(THREE, body, parts, { x: cx - w * 0.12, y: baseY + 0.20, z: fz + 0.01, width: 0.22, height: 0.32, kit, withLamp: false });
        const lunette = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10, 1, false, 0, Math.PI), stoneMat);
        lunette.rotation.z = Math.PI / 2;
        lunette.rotation.y = Math.PI / 2;
        lunette.position.set(cx - w * 0.12, baseY + 0.36, fz + 0.02);
        body.add(lunette);
        addLantern(THREE, body, parts, { x: cx + w * 0.14, y: baseY + 0.38, z: fz + 0.07, scale: 0.9 });
    } else if (front === "shop-opening") {
        const bayW = Math.min(0.62, w * 0.72);
        const recess = new THREE.Mesh(
            new THREE.BoxGeometry(bayW, 0.34, 0.04),
            new THREE.MeshStandardMaterial({ color: "#362B22", roughness: 0.95 })
        );
        recess.position.set(cx, baseY + 0.20, fz + 0.006);
        const awning = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.10, 0.032, 0.18), new THREE.MeshStandardMaterial({ color: BAZAAR_PALETTE.cloths[spec.seed % 3], roughness: 0.92 }));
        awning.position.set(cx, baseY + 0.40, fz + 0.08);
        awning.rotation.x = 0.28;
        const counter = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.12, 0.11), woodMat);
        counter.position.set(cx, baseY + 0.09, fz + 0.05);
        body.add(recess, awning, counter);
        addLantern(THREE, body, parts, { x: cx, y: baseY + 0.36, z: fz + 0.09, scale: 0.8 });
    } else if (front === "copper-workshop" || front === "baker-arch") {
        const isBaker = front === "baker-arch";
        const glowHex = isBaker ? "#FF9B42" : "#FFBC62";
        const bayMat = new THREE.MeshStandardMaterial({ color: "#2A1F18", emissive: glowHex, emissiveIntensity: 0.85, roughness: 0.6 });
        const bay = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.56, w * 0.66), 0.34, 0.045), bayMat);
        bay.position.set(cx, baseY + 0.20, fz + 0.006);
        markNightGlow(bay, glowHex);
        body.add(bay);
        parts.nightGlowMeshes.push(bay);
        parts.emissiveMats.push(bayMat);
        parts.baseEmissiveIntensities.push(0.85);
        if (!isBaker) {
            const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.015, 10), new THREE.MeshStandardMaterial({ color: "#C87D44", metalness: 0.72, roughness: 0.32 }));
            tray.rotation.x = Math.PI / 2;
            tray.position.set(cx + 0.22, baseY + 0.28, fz + 0.04);
            body.add(tray);
        } else {
            const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.14), woodMat);
            plank.position.set(cx, baseY + 0.12, fz + 0.07);
            body.add(plank);
        }
        addLantern(THREE, body, parts, { x: cx - 0.18, y: baseY + 0.39, z: fz + 0.06, scale: 0.75 });
    } else if (front === "weaver-workshop") {
        const loom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.08), woodMat);
        loom.position.set(cx - 0.08, baseY + 0.18, fz + 0.03);
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.02), createCarpetMaterial(THREE, spec.seed));
        cloth.position.set(cx + 0.18, baseY + 0.24, fz + 0.04);
        body.add(loom, cloth);
        addLantern(THREE, body, parts, { x: cx, y: baseY + 0.40, z: fz + 0.07, scale: 0.8 });
    } else if (front === "mashrabiya-bay" || front === "twin-mashrabiya") {
        addDoor(THREE, body, parts, { x: cx - 0.14, y: baseY + 0.20, z: fz + 0.01, width: 0.20, height: 0.32, kit, withLamp: true });
        if (spec.floors >= 2) {
            if (front === "twin-mashrabiya" && w >= 0.88) {
                addMashrabiya(THREE, body, parts, { x: cx - 0.22, y: baseY + floorH + 0.24, z: ufz, width: 0.34, height: 0.38, depth: 0.14 });
                addMashrabiya(THREE, body, parts, { x: cx + 0.22, y: baseY + floorH + 0.24, z: ufz, width: 0.34, height: 0.38, depth: 0.14 });
            } else {
                addMashrabiya(THREE, body, parts, { x: cx, y: baseY + floorH + 0.24, z: ufz, width: 0.42, height: 0.38, depth: 0.14 });
            }
        }
    } else if (front === "outside-stair") {
        for (let s = 0; s < 5; s++) {
            const st = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08 + s * 0.08, 0.14), stoneMat);
            st.position.set(cx - 0.26 + s * 0.13, baseY + (0.08 + s * 0.08) * 0.5, fz + 0.07);
            body.add(st);
        }
        addLantern(THREE, body, parts, { x: cx + 0.24, y: baseY + 0.42, z: fz + 0.07, scale: 0.8 });
    } else if (front === "sabil-niche") {
        addDoor(THREE, body, parts, { x: cx - 0.16, y: baseY + 0.20, z: fz + 0.01, width: 0.20, height: 0.32, kit, withLamp: false });
        const niche = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.06), new THREE.MeshStandardMaterial({ color: "#3A3128", roughness: 0.9 }));
        niche.position.set(cx + 0.18, baseY + 0.24, fz + 0.01);
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.15, 8), new THREE.MeshStandardMaterial({ color: "#B26B46", roughness: 0.88 }));
        jar.position.set(cx + 0.18, baseY + 0.18, fz + 0.04);
        body.add(niche, jar);
        addLantern(THREE, body, parts, { x: cx + 0.18, y: baseY + 0.44, z: fz + 0.06, scale: 0.75 });
    } else if (front === "arched-loggia") {
        addDoor(THREE, body, parts, { x: cx, y: baseY + 0.20, z: fz + 0.01, width: 0.24, height: 0.32, kit, withLamp: true });
        if (spec.floors >= 2) {
            for (const sx of [-0.18, 0.18]) {
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.34, 7), stoneMat);
                col.position.set(cx + sx, baseY + floorH + 0.18, ufz + 0.09);
                body.add(col);
                addWindow(THREE, body, parts, { x: cx + sx, y: baseY + floorH + 0.24, z: ufz + 0.01, width: 0.18, height: 0.22, kit, withShutters: true });
            }
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.12), trimMat);
            lintel.position.set(cx, baseY + floorH + 0.37, ufz + 0.05);
            body.add(lintel);
        }
    } else if (front === "corner-buttress") {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.18, h * 0.75, 0.18), stoneMat);
        buttress.position.set(cx - w * 0.42, baseY + h * 0.375, fz + 0.02);
        body.add(buttress);
        addDoor(THREE, body, parts, { x: cx + 0.12, y: baseY + 0.20, z: fz + 0.01, width: 0.20, height: 0.32, kit, withLamp: false });
        addLantern(THREE, body, parts, { x: cx - w * 0.42, y: baseY + 0.46, z: fz + 0.14, scale: 0.85 });
    } else if (front === "dead-end-arch") {
        addDoor(THREE, body, parts, { x: cx, y: baseY + 0.19, z: fz + 0.01, width: 0.26, height: 0.30, kit, withLamp: false });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 0.065, 0.10), woodMat);
        beam.position.set(cx, baseY + 0.37, fz + 0.03);
        body.add(beam);
        addLantern(THREE, body, parts, { x: cx, y: baseY + 0.48, z: fz + 0.06, scale: 0.85 });
    } else {
        // blind-wall: quiet plaster facade with high small ventilation slits (taqa)
        for (const sx of [-0.18, 0.18]) {
            const slit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.03), new THREE.MeshStandardMaterial({ color: "#322A24", roughness: 0.96 }));
            slit.position.set(cx + sx, baseY + h * 0.68, fz + 0.01);
            body.add(slit);
        }
    }

    // Upper-floor windows on floors 2..4 (skip where mashrabiya already filled floor 1)
    for (let f = 1; f < spec.floors; f++) {
        if (f === 1 && (front === "mashrabiya-bay" || front === "twin-mashrabiya" || front === "arched-loggia")) continue;
        const wy = baseY + f * floorH + floorH * 0.50;
        const cols = w >= 1.5 ? [-0.46, 0, 0.46] : [-0.20, 0.20];
        for (const ox of cols) {
            addWindow(THREE, body, parts, {
                x: cx + ox,
                y: wy,
                z: ufz + 0.01,
                width: 0.16,
                height: 0.19,
                kit,
                withShutters: true
            });
        }
    }
}

function addBazaarTop(THREE, body, parts, kit, spec, { cx, cz, w, d, roofY, wallMat, roofMat }) {
    const parapetMat = new THREE.MeshStandardMaterial({ color: spec.wallHex, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5C4028", roughness: 0.90 });
    const clayMat = new THREE.MeshStandardMaterial({ color: "#B26B46", roughness: 0.88 });

    // Quiet flat mud/lime roof parapet + cedar rain spouts (mizab)
    for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.06), parapetMat);
        p.position.set(cx, roofY + 0.06, cz + sz * (d * 0.5 - 0.03));
        body.add(p);
    }
    for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, d), parapetMat);
        p.position.set(cx + sx * (w * 0.5 - 0.03), roofY + 0.06, cz);
        body.add(p);
    }
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.16), woodMat);
    spout.position.set(cx + w * 0.25, roofY + 0.03, cz + d * 0.5 + 0.05);
    body.add(spout);

    // Stacked setback upper room (riwaq/manzara) on larger houses
    let topBaseY = roofY;
    if (spec.setbackUpperBox || spec.top === "roof-room" || spec.top === "roof-bridge-stair") {
        const rw = w * 0.62;
        const rd = d * 0.56;
        const rh = 0.42;
        const rx = cx + (spec.doorSide === "left" ? -w * 0.14 : w * 0.14);
        const rz = cz - d * 0.14;
        const box = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), wallMat);
        box.position.set(rx, roofY + rh * 0.5, rz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.04, 0.05, rd + 0.04), roofMat);
        cap.position.set(rx, roofY + rh + 0.025, rz);
        body.add(box, cap);
        addWindow(THREE, body, parts, { x: rx, y: roofY + rh * 0.52, z: rz + rd * 0.5 + 0.01, width: 0.16, height: 0.18, kit, withShutters: true });
        if (spec.top === "roof-bridge-stair") {
            const stairX = rx > cx ? cx - w * 0.24 : cx + w * 0.24;
            for (let i = 0; i < 4; i++) {
                const st = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08 + i * 0.09, 0.13), roofMat);
                st.position.set(stairX, roofY + (0.08 + i * 0.09) * 0.5, cz + 0.16 - i * 0.13);
                body.add(st);
            }
        }
        topBaseY = roofY + rh + 0.04;
    }

    if (spec.top === "low-dome") {
        const r = Math.min(w, d) * 0.30;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.04, 0.09, 8), parapetMat);
        drum.position.set(cx, topBaseY + 0.045, cz - 0.04);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), parapetMat);
        dome.position.set(cx, topBaseY + 0.08, cz - 0.04);
        body.add(drum, dome);
    } else if (spec.top === "washing-lines") {
        addWashingLine(THREE, body, parts, { x: cx, y: topBaseY, z: cz + 0.10, span: Math.min(0.56, w * 0.72) });
    } else if (spec.top === "pigeon-loft") {
        const loft = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.20, 0.42, 8), clayMat);
        loft.position.set(cx + w * 0.16, topBaseY + 0.21, cz - d * 0.12);
        const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 8), parapetMat);
        topCone.position.set(cx + w * 0.16, topBaseY + 0.50, cz - d * 0.12);
        body.add(loft, topCone);
    } else if (spec.top === "water-jars") {
        for (const [ox, oz] of [[-0.16, 0.06], [0.02, -0.06], [0.18, 0.08]]) {
            const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.042, 0.18, 8), clayMat);
            jar.position.set(cx + ox, topBaseY + 0.09, cz + oz);
            body.add(jar);
        }
    } else if (spec.top === "wind-scoop") {
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.44, 0.22), parapetMat);
        shaft.position.set(cx, topBaseY + 0.22, cz - 0.08);
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.28), woodMat);
        hood.position.set(cx, topBaseY + 0.45, cz - 0.04);
        hood.rotation.x = 0.34;
        body.add(shaft, hood);
    } else if (spec.top === "pergola-trellis") {
        const pw = Math.min(0.68, w * 0.78);
        const pd = Math.min(0.56, d * 0.62);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.30, 0.035), woodMat);
                post.position.set(cx + sx * pw * 0.44, topBaseY + 0.15, cz + sz * pd * 0.44);
                body.add(post);
            }
        }
        for (let i = 0; i < 5; i++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.024, 0.055), woodMat);
            slat.position.set(cx, topBaseY + 0.30, cz - pd * 0.40 + i * (pd * 0.20));
            body.add(slat);
        }
    }
}

export function buildBazaarHouse(THREE, materials, options = {}) {
    const spec = generateBazaarHouseSpec(options.seed || 3101, options);
    const kit = CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(addBazaarGroundPlate(THREE, materials, spec.widthTiles, spec.heightTiles, spec.sharedSides, kit, spec.seed));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const insetL = spec.sharedSides.left ? 0 : 0.05;
    const insetR = spec.sharedSides.right ? 0 : 0.05;
    const insetB = spec.sharedSides.back ? 0 : 0.05;
    const insetF = spec.sharedSides.front ? 0 : 0.05;
    const fullD = spec.heightTiles * Z_DEPTH_SCALE;
    const w = Number((spec.widthTiles - insetL - insetR).toFixed(4));
    const d = Number((fullD - insetB - insetF).toFixed(4));
    const cx = Number(((insetL - insetR) * 0.5).toFixed(4));
    const cz = Number(((insetB - insetF) * 0.5).toFixed(4));

    const floorH = spec.floorH;
    const h = spec.floors * floorH;
    const plateTopY = 0.10;
    const lift = (spec.hillStep || 0) * floorH * 0.5;
    const baseY = plateTopY + lift;

    const lowerMat = createWallMaterial(THREE, "stone", spec.lowerStoneHex, { seed: spec.seed, repeatX: spec.widthTiles, repeatY: 1 });
    const upperMat = createWallMaterial(THREE, "plaster", spec.wallHex, { seed: spec.seed + 5, repeatX: spec.widthTiles, repeatY: spec.floors });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#B8A484", roughness: 0.92 });

    // Retaining stone foundation plinth on hills
    if (lift > 0.01) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, lift + 0.04, d), lowerMat);
        plinth.position.set(cx, plateTopY + lift * 0.5, cz);
        body.add(plinth);
    }

    // Half-tile cantilevered upper floor projecting over the recessed lane arcade
    // on cedar beams (stays strictly inside the tile frame on all 4 facings).
    const hasJet = Boolean(spec.cantileverOverLane && spec.floors >= 2);
    const jetD = hasJet ? 0.28 : 0;
    const baseD = hasJet ? Math.max(0.55, d - jetD) : d;
    const baseCz = hasJet ? cz - jetD * 0.5 : cz;

    // Dressed stone ground floor + limewashed upper storeys
    const gfH = Math.min(h, floorH + 0.04);
    const gf = new THREE.Mesh(new THREE.BoxGeometry(w, gfH, baseD), lowerMat);
    gf.position.set(cx, baseY + gfH * 0.5, baseCz);
    body.add(gf);

    if (h > gfH) {
        const upH = h - gfH;
        const up = new THREE.Mesh(new THREE.BoxGeometry(w, upH, d), upperMat);
        up.position.set(cx, baseY + gfH + upH * 0.5, cz);
        body.add(up);
    }

    if (hasJet) {
        const beamMat = new THREE.MeshStandardMaterial({ color: "#4D3522", roughness: 0.92 });
        const beamCount = Math.max(3, Math.round(w * 3.5));
        for (let i = 0; i < beamCount; i++) {
            const bx = cx - w * 0.38 + (w * 0.76 * i) / (beamCount - 1);
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, jetD + 0.10), beamMat);
            beam.position.set(bx, baseY + gfH - 0.02, baseCz + baseD * 0.5 + jetD * 0.45);
            body.add(beam);
        }
    }

    addBazaarFrontDetails(THREE, body, parts, kit, spec, { cx, cz: baseCz, w, d: baseD, h, baseY, floorH, upperFrontZ: cz + d * 0.5 });

    // Rear elevation (-Z) & exposed outer sides (CV34)
    if (!spec.sharedSides.back) {
        const backGrp = new THREE.Group();
        backGrp.rotation.y = Math.PI;
        backGrp.position.set(cx, 0, cz - d * 0.5 - 0.01);
        body.add(backGrp);
        addDoor(THREE, backGrp, parts, { x: 0, y: baseY + 0.20, z: 0, width: 0.20, height: 0.30, kit, withLamp: false });
        if (spec.floors >= 2) {
            addWindow(THREE, backGrp, parts, { x: 0, y: baseY + floorH + 0.24, z: 0, width: 0.18, height: 0.20, kit, withShutters: true });
        }
        addDrainpipe(THREE, body, { x: cx - w * 0.42, y0: plateTopY, z: cz - d * 0.5 - 0.025, height: lift + h });
    }
    for (const [isShared, side] of [[spec.sharedSides.left, -1], [spec.sharedSides.right, 1]]) {
        if (isShared) continue;
        addWindow(THREE, body, parts, {
            x: cx + side * (w * 0.5 + 0.01),
            y: baseY + Math.min(h - 0.22, floorH + 0.22),
            z: cz,
            width: 0.18,
            height: 0.20,
            kit,
            withShutters: false,
            rotY: side * Math.PI / 2
        });
        addDrainpipe(THREE, body, { x: cx + side * (w * 0.46), y0: plateTopY, z: cz + d * 0.5 + 0.02, height: lift + h });
    }

    addBazaarTop(THREE, body, parts, kit, spec, { cx, cz, w, d, roofY: baseY + h, wallMat: upperMat, roofMat });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, baseY, cz);
    cracks.position.set(cx, baseY, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    // Ruined state leaves neighbours' inner plastered walls & niches exposed
    if (spec.sharedSides.left || spec.sharedSides.right) {
        const gap = createBazaarInnerWallGap(THREE, {
            widthTiles: spec.widthTiles,
            heightTiles: spec.heightTiles,
            wallHex: spec.wallHex,
            dadoHex: spec.dadoHex,
            seed: spec.seed + 37
        });
        gap.visible = false;
        root.add(gap);
        parts.rubble = gap;
    } else {
        const rubble = createCivilianRubble(THREE, spec.widthTiles, spec.heightTiles, { kitId: kit.id, seed: spec.seed + 37 });
        root.add(rubble);
        parts.rubble = rubble;
    }

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, spec, applyPose };
}

export function buildBazaarHouseByPreset(THREE, materials, presetIndex, seed = 3101) {
    return buildBazaarHouse(THREE, materials, { presetIndex, seed: seed + presetIndex * 19 });
}

export function buildBazaarRuinedGap(THREE, _materials, { seed = 3199 } = {}) {
    const root = new THREE.Group();
    const parts = makeParts();
    const gap = createBazaarInnerWallGap(THREE, { widthTiles: 1, heightTiles: 2, wallHex: "#D8C4A4", dadoHex: "#9EB0B2", seed });
    const body = new THREE.Group();
    body.add(gap);
    root.add(body);
    parts.body = body;
    parts.rubble = createCivilianRubble(THREE, 1, 2, { kitId: "coastal-stone", seed: seed + 9 });
    root.add(parts.rubble);
    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        gap.visible = true;
        parts.rubble.visible = state === "ruined";
        applyCivilianBuildingState(parts, state === "ruined" ? "damaged" : state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}

/**
 * Elevated over-lane layer (Requirement 3): zero opaque ground plate so people
 * walking underneath in the narrow lane remain clearly visible!
 */
export function buildBazaarOverLane(THREE, _materials, { kind = "bazaar-over-arch", seed = 3201 } = {}) {
    const root = new THREE.Group();
    const parts = makeParts();
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const stoneMat = createWallMaterial(THREE, "stone", "#CCB999", { seed, repeatX: 1, repeatY: 1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5C4028", roughness: 0.90 });
    const spanW = 0.96;
    const clearY = 0.72; // clear pedestrian headroom underneath

    if (kind === "bazaar-over-arch") {
        // Flying dressed-limestone transverse arch + hanging night lantern
        for (const sx of [-0.42, 0.42]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.12, clearY + 0.24, 0.24), stoneMat);
            pier.position.set(sx, (clearY + 0.24) * 0.5, 0);
            body.add(pier);
        }
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.085, 6, 12, Math.PI), stoneMat);
        arch.position.set(0, clearY - 0.06, 0);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.14, 0.26), stoneMat);
        cap.position.set(0, clearY + 0.34, 0);
        body.add(arch, cap);
        addLantern(THREE, body, parts, { x: 0, y: clearY + 0.12, z: 0.05, scale: 0.95 });
    } else if (kind === "bazaar-over-bridge-room") {
        // Sabbat room bridging the lane on heavy cedar joists
        for (const bx of [-0.34, 0, 0.34]) {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.62 * Z_DEPTH_SCALE), woodMat);
            beam.position.set(bx, clearY, 0);
            body.add(beam);
        }
        const room = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.46, 0.58 * Z_DEPTH_SCALE), createWallMaterial(THREE, "plaster", "#E0D1B8", { seed, repeatX: 1, repeatY: 1 }));
        room.position.set(0, clearY + 0.26, 0);
        body.add(room);
        addMashrabiya(THREE, body, parts, { x: 0, y: clearY + 0.25, z: 0.29 * Z_DEPTH_SCALE, width: 0.32, height: 0.26, depth: 0.12 });
        addLantern(THREE, body, parts, { x: 0, y: clearY - 0.09, z: 0.14, scale: 0.9 });
    } else if (kind === "bazaar-over-lattice") {
        // Cedar-and-reed slat lattice roof casting sharp stripes of light into the lane
        for (let i = 0; i < 6; i++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.036, 0.075), woodMat);
            slat.position.set(0, clearY + 0.20, (-0.36 + i * 0.144) * Z_DEPTH_SCALE);
            body.add(slat);
        }
        for (const sx of [-0.40, 0.40]) {
            const runner = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.84 * Z_DEPTH_SCALE), woodMat);
            runner.position.set(sx, clearY + 0.17, 0);
            body.add(runner);
        }
        addLantern(THREE, body, parts, { x: 0, y: clearY + 0.04, z: 0, scale: 0.9 });
    } else {
        // Draped house-to-house shade cloths in faded red, blue & ochre
        const colors = BAZAAR_PALETTE.cloths;
        const intact = new THREE.Group();
        for (let i = 0; i < 3; i++) {
            const mat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.92, side: THREE.DoubleSide });
            const cloth = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.96, 0.025, 0.24 * Z_DEPTH_SCALE), mat);
            cloth.position.set(0, clearY + 0.20 - (i % 2) * 0.04, (-0.28 + i * 0.28) * Z_DEPTH_SCALE);
            cloth.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.07;
            intact.add(cloth);
        }
        body.add(intact);
        parts.washingIntact.push(intact);

        const slack = new THREE.Group();
        const torn = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.62, 0.025, 0.18 * Z_DEPTH_SCALE), new THREE.MeshStandardMaterial({ color: colors[0], roughness: 0.95 }));
        torn.position.set(-0.14, clearY + 0.08, 0);
        torn.rotation.z = -0.34;
        slack.add(torn);
        body.add(slack);
        parts.washingSlack.push(slack);
    }

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: "coastal-stone", seed: seed + 17 });
    rubble.scale.set(0.65, 0.55, 0.65);
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}

/**
 * In-lane bazaar stalls, sacks, pots, merchant handcart, cats & night lanterns (Requirement 4).
 */
export function buildBazaarLaneProp(THREE, materials, { kind = "bazaar-stall-spice", seed = 3250 } = {}) {
    const kit = CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, 1, 1, { kitId: kit.id, seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const woodMat = new THREE.MeshStandardMaterial({ color: "#68482E", roughness: 0.90 });
    const brassMat = new THREE.MeshStandardMaterial({ color: "#C89548", roughness: 0.34, metalness: 0.72 });
    const copperMat = new THREE.MeshStandardMaterial({ color: "#C06B3E", roughness: 0.36, metalness: 0.72 });
    const clayMat = new THREE.MeshStandardMaterial({ color: "#B26B46", roughness: 0.88 });
    const sackMat = new THREE.MeshStandardMaterial({ color: "#B59C76", roughness: 0.94 });

    if (kind === "bazaar-stall-carpet") {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 0.06), woodMat);
        rack.position.set(0, baseY + 0.29, -0.22 * Z_DEPTH_SCALE);
        body.add(rack);
        for (let i = 0; i < 3; i++) {
            const rug = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.03), createCarpetMaterial(THREE, seed + i));
            rug.position.set(-0.24 + i * 0.24, baseY + 0.29, -0.18 * Z_DEPTH_SCALE);
            body.add(rug);
        }
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.46, 8), createCarpetMaterial(THREE, seed + 5));
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0, baseY + 0.06, 0.06 * Z_DEPTH_SCALE);
        body.add(roll);
        addLantern(THREE, body, parts, { x: 0.28, y: baseY + 0.56, z: -0.06, scale: 0.85 });
    } else if (kind === "bazaar-stall-spice") {
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.40 * Z_DEPTH_SCALE), woodMat);
        table.position.set(0, baseY + 0.09, -0.08 * Z_DEPTH_SCALE);
        const shade = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.035, 0.48 * Z_DEPTH_SCALE), new THREE.MeshStandardMaterial({ color: "#C49A58", roughness: 0.92 }));
        shade.position.set(0, baseY + 0.54, -0.06 * Z_DEPTH_SCALE);
        shade.rotation.x = 0.22;
        body.add(table, shade);
        const spiceColors = ["#E0A62C", "#A8362B", "#B86E2E", "#5C7842"];
        for (let i = 0; i < 4; i++) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.11, 8), new THREE.MeshStandardMaterial({ color: spiceColors[i], roughness: 0.96 }));
            cone.position.set(-0.26 + i * 0.175, baseY + 0.23, -0.08 * Z_DEPTH_SCALE);
            body.add(cone);
        }
        addLantern(THREE, body, parts, { x: 0, y: baseY + 0.46, z: 0.16, scale: 0.85 });
    } else if (kind === "bazaar-stall-copper") {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.20, 0.36 * Z_DEPTH_SCALE), woodMat);
        bench.position.set(0, baseY + 0.10, -0.10 * Z_DEPTH_SCALE);
        body.add(bench);
        for (let i = 0; i < 4; i++) {
            const vessel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 0.18, 9), i % 2 === 0 ? copperMat : brassMat);
            vessel.position.set(-0.26 + i * 0.17, baseY + 0.29, -0.10 * Z_DEPTH_SCALE);
            body.add(vessel);
        }
        const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 12), brassMat);
        tray.rotation.x = Math.PI / 2;
        tray.position.set(0, baseY + 0.42, -0.24 * Z_DEPTH_SCALE);
        body.add(tray);
        addLantern(THREE, body, parts, { x: -0.28, y: baseY + 0.48, z: 0.04, scale: 0.85 });
    } else if (kind === "bazaar-stall-lamp") {
        // Hanging rack of glowing perforated brass & coloured glass lanterns (GV09!)
        for (const sx of [-0.34, 0.34]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), woodMat);
            post.position.set(sx, baseY + 0.28, -0.12 * Z_DEPTH_SCALE);
            body.add(post);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.04), woodMat);
        bar.position.set(0, baseY + 0.56, -0.12 * Z_DEPTH_SCALE);
        body.add(bar);
        const lampColors = ["#FFD068", "#F2A25A", "#9AD8F0", "#E87A62"];
        for (let i = 0; i < 4; i++) {
            addLantern(THREE, body, parts, { x: -0.24 + i * 0.16, y: baseY + 0.44, z: -0.10 * Z_DEPTH_SCALE, color: lampColors[i], scale: 0.9 });
        }
    } else if (kind === "bazaar-stall-cloth") {
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.42 * Z_DEPTH_SCALE), woodMat);
        table.position.set(0, baseY + 0.11, -0.06 * Z_DEPTH_SCALE);
        body.add(table);
        const boltColors = ["#4B687D", "#9E4B3E", "#C49A58", "#E5D8C4"];
        for (let i = 0; i < 4; i++) {
            const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.10, 0.34 * Z_DEPTH_SCALE), new THREE.MeshStandardMaterial({ color: boltColors[i], roughness: 0.90 }));
            bolt.position.set(-0.26 + i * 0.175, baseY + 0.27, -0.06 * Z_DEPTH_SCALE);
            body.add(bolt);
        }
        addLantern(THREE, body, parts, { x: 0.26, y: baseY + 0.48, z: 0.12, scale: 0.85 });
    } else if (kind === "bazaar-stall-fruit") {
        const shade = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.035, 0.46 * Z_DEPTH_SCALE), new THREE.MeshStandardMaterial({ color: "#9E8458", roughness: 0.94 }));
        shade.position.set(0, baseY + 0.54, -0.06 * Z_DEPTH_SCALE);
        shade.rotation.x = 0.22;
        body.add(shade);
        const fruits = ["#E67E26", "#9E2E2B", "#628E3A", "#C99A3A"];
        for (let i = 0; i < 4; i++) {
            const crate = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.22 * Z_DEPTH_SCALE), woodMat);
            crate.position.set(-0.27 + i * 0.18, baseY + 0.07, -0.04 * Z_DEPTH_SCALE);
            const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), new THREE.MeshStandardMaterial({ color: fruits[i], roughness: 0.84 }));
            mound.position.set(-0.27 + i * 0.18, baseY + 0.16, -0.04 * Z_DEPTH_SCALE);
            body.add(crate, mound);
        }
        addLantern(THREE, body, parts, { x: -0.26, y: baseY + 0.46, z: 0.14, scale: 0.85 });
    } else if (kind === "bazaar-lane-sacks-pots") {
        // Sacks, clay water jars (zir), two lounging bazaar cats & wall lantern
        for (const [sx, sz, sH] of [[-0.22, -0.10, 0.22], [-0.04, -0.16, 0.26], [-0.14, 0.12, 0.18]]) {
            const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, sH, 8), sackMat);
            sack.position.set(sx, baseY + sH * 0.5, sz * Z_DEPTH_SCALE);
            body.add(sack);
        }
        for (const [jx, jz, jH] of [[0.20, -0.12, 0.28], [0.28, 0.10, 0.22]]) {
            const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.048, jH, 8), clayMat);
            jar.position.set(jx, baseY + jH * 0.5, jz * Z_DEPTH_SCALE);
            body.add(jar);
        }
        // Two cats: ginger curled on sack + tuxedo sitting alert
        addBazaarCat(THREE, body, { x: -0.04, y: baseY + 0.26, z: -0.16 * Z_DEPTH_SCALE, coatHex: "#C27D44", sitting: false });
        addBazaarCat(THREE, body, { x: 0.06, y: baseY, z: 0.22 * Z_DEPTH_SCALE, coatHex: "#2B2D30", sitting: true, rotY: -0.4 });
        // Iron lantern post
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.62, 6), new THREE.MeshStandardMaterial({ color: "#2D3136", metalness: 0.7, roughness: 0.45 }));
        post.position.set(-0.34, baseY + 0.31, -0.26 * Z_DEPTH_SCALE);
        body.add(post);
        addLantern(THREE, body, parts, { x: -0.34, y: baseY + 0.64, z: -0.26 * Z_DEPTH_SCALE, scale: 0.95 });
    } else {
        // Two-wheeled spoked merchant handcart (karro) + cat + lantern
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.38 * Z_DEPTH_SCALE), woodMat);
        bed.position.set(-0.04, baseY + 0.20, 0);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.04), woodMat);
        rail.position.set(-0.04, baseY + 0.29, -0.17 * Z_DEPTH_SCALE);
        const railF = rail.clone();
        railF.position.z = 0.17 * Z_DEPTH_SCALE;
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.035), woodMat);
        shaft.position.set(0.34, baseY + 0.20, -0.10 * Z_DEPTH_SCALE);
        const shaftR = shaft.clone();
        shaftR.position.z = 0.10 * Z_DEPTH_SCALE;
        body.add(bed, rail, railF, shaft, shaftR);
        for (const wz of [-0.21, 0.21]) {
            const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 6, 12), woodMat);
            wheel.position.set(-0.04, baseY + 0.18, wz * Z_DEPTH_SCALE);
            body.add(wheel);
        }
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.22 * Z_DEPTH_SCALE), sackMat);
        cargo.position.set(-0.14, baseY + 0.32, 0);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.20, 8), copperMat);
        pot.position.set(0.10, baseY + 0.32, -0.04);
        body.add(cargo, pot);
        addBazaarCat(THREE, body, { x: -0.14, y: baseY + 0.41, z: 0.02, coatHex: "#8C7D6B", sitting: false });
        addLantern(THREE, body, parts, { x: 0.22, y: baseY + 0.38, z: 0.16 * Z_DEPTH_SCALE, scale: 0.8 });
    }

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: kit.id, seed: seed + 19 });
    rubble.scale.set(0.7, 0.65, 0.7);
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}

/** Hill-lane rising limestone steps & low retaining cheek walls (half-floor rise). */
export function buildBazaarHillSteps(THREE, materials, { kind = "bazaar-hill-steps", seed = 3290 } = {}) {
    const kit = CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, 1, 1, { kitId: kit.id, seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CBB898", { seed, repeatX: 1, repeatY: 1 });

    if (kind === "bazaar-hill-steps") {
        // 4 broad limestone steps climbing half a floor (0.23 world units)
        for (let i = 0; i < 4; i++) {
            const sh = 0.058 * (i + 1);
            const sd = (0.92 - i * 0.22) * Z_DEPTH_SCALE;
            const step = new THREE.Mesh(new THREE.BoxGeometry(0.76, sh, sd), stoneMat);
            step.position.set(0, baseY + sh * 0.5, -0.46 * Z_DEPTH_SCALE + sd * 0.5);
            body.add(step);
        }
        // Low flanking cheek walls
        for (const sx of [-0.43, 0.43]) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.94 * Z_DEPTH_SCALE), stoneMat);
            wall.position.set(sx, baseY + 0.17, 0);
            body.add(wall);
        }
    } else {
        // Low stepped stone terrace parapet wall + iron wall lantern
        const low = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.24), stoneMat);
        low.position.set(0, baseY + 0.18, -0.18 * Z_DEPTH_SCALE);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.05, 0.28), new THREE.MeshStandardMaterial({ color: "#DFD1B8", roughness: 0.88 }));
        cap.position.set(0, baseY + 0.38, -0.18 * Z_DEPTH_SCALE);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.28), stoneMat);
        pier.position.set(-0.36, baseY + 0.26, -0.18 * Z_DEPTH_SCALE);
        body.add(low, cap, pier);
        addLantern(THREE, body, parts, { x: -0.36, y: baseY + 0.60, z: -0.18 * Z_DEPTH_SCALE, scale: 0.95 });
    }

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: kit.id, seed: seed + 13 });
    rubble.scale.set(0.65, 0.6, 0.65);
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}

export { BAZAAR_HOUSE_PRESETS };
