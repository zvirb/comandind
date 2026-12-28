/**
 * Shared Three.js HD PBR models for CV12 1950s city main street:
 * shared 1x2 shop-and-flats street block with 10 distinct shopfront windows,
 * plus news kiosk, flower stall, department store (3x3), and 3 home types
 * (row house, flats, suburban house with garden & white picket fence).
 *
 * Zero team colour, zero red cross/crescent (chemist uses pale blue `#A6E1FA`),
 * zero invented real-world brands. Four states: `lit`, `dark`, `damaged`, `ruined`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    MEDICINE_FLAG_COLOR,
    MEDICINE_LAMP_COLOR,
    addAwning,
    addChimney,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
    addRoofVents,
    addSign,
    addStairs,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";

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

function addDisplayWindowBox(THREE, body, parts, { x, y, z, w = 0.48, h = 0.34, bgHex = "#FFF1C8", frameHex = "#3C332B" }) {
    const frameMat = new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.72, metalness: 0.14 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.06), frameMat);
    frame.position.set(x, y, z);
    body.add(frame);

    const backDark = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.04),
        new THREE.MeshStandardMaterial({ color: "#1C2126", roughness: 0.3 })
    );
    backDark.position.set(x, y, z + 0.015);
    body.add(backDark);

    const backLitMat = new THREE.MeshStandardMaterial({
        color: bgHex,
        emissive: bgHex,
        emissiveIntensity: 1.05,
        roughness: 0.25
    });
    const backLit = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.042), backLitMat);
    backLit.position.set(x, y, z + 0.025);
    markNightGlow(backLit, bgHex);
    body.add(backLit);
    parts.nightGlowMeshes.push(backLit);
    parts.emissiveMats.push(backLitMat);
    parts.baseEmissiveIntensities.push(1.05);
}

/** Shared 1x2 city street block: ground shopfront + 2 storeys of flats above. */
function buildShopBlock(THREE, body, parts, {
    signText,
    upperHex = "#8F5744",
    upperKind = "brick",
    awningColor = "#3B5949",
    accentHex = null,
    winBg = "#FFE8B8",
    floors = 3,
    seed = 1201,
    decorate
}) {
    const kit = CIVILIAN_KITS["european-brick"];
    const baseY = 0.10;
    const w = 0.90;
    const d = 1.48 * Z_DEPTH_SCALE;
    const shopH = 0.64;
    const upperH = floors === 2 ? 0.56 : 1.08;
    const h = shopH + upperH;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const upperMat = createWallMaterial(THREE, upperKind, upperHex, { seed, repeatX: 1, repeatY: 2 });
    const shopBaseMat = createWallMaterial(THREE, "plaster", "#D8CEBC", { seed: seed + 3, repeatX: 1, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C9BDA9", roughness: 0.84 });

    const ground = new THREE.Mesh(new THREE.BoxGeometry(w, shopH, d), shopBaseMat);
    ground.position.set(0, baseY + shopH * 0.5, cz);
    body.add(ground);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), upperMat);
    upper.position.set(0, baseY + shopH + upperH * 0.5, cz);
    body.add(upper);

    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.055, d + 0.05), trimMat);
    band.position.set(0, baseY + shopH, cz);
    body.add(band);

    const fz = cz + d * 0.5;
    // Upper flat windows
    const upperYs = floors === 2 ? [baseY + shopH + 0.28] : [baseY + shopH + 0.28, baseY + shopH + 0.78];
    for (const wy of upperYs) {
        for (const wx of [-0.22, 0.22]) {
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.19, height: 0.24, kit, withShutters: true });
        }
    }

    // Shopfront door, projecting awning & crisp fascia sign
    addDoor(THREE, body, parts, { x: -0.26, y: baseY + 0.20, z: fz + 0.01, width: 0.18, height: 0.30, kit, withLamp: false });
    addAwning(THREE, body, { x: 0, y: baseY + 0.48, z: fz, width: w - 0.06, depth: 0.26, kit, customColor: awningColor });
    addSign(THREE, body, { x: 0, y: baseY + 0.59, z: fz + 0.055, width: w - 0.04, height: 0.14, text: signText, kit, accentHex });

    // Distinct display window + signature 1950s prop
    addDisplayWindowBox(THREE, body, parts, { x: 0.14, y: baseY + 0.25, z: fz + 0.005, w: 0.44, h: 0.32, bgHex: winBg });
    if (decorate) decorate(THREE, body, parts, { baseY, fz, cz, topY: baseY + h, kit });

    const roof = addRoof(THREE, body, { width: w + 0.04, depth: d + 0.04, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 11 });
    roof.group.position.set(0, baseY + h, cz);

    return { w, d, h, cx: 0, cz };
}

function buildNewsKiosk(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const greenMat = createWallMaterial(THREE, "timber", "#335442", { seed, repeatX: 1, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#22342A", roughness: 0.65, metalness: 0.25 });

    const w = 0.58;
    const d = 0.48 * Z_DEPTH_SCALE;
    const h = 0.54;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), greenMat);
    shell.position.set(0, baseY + h * 0.5, 0);
    body.add(shell);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.08, d + 0.14), trimMat);
    roof.position.set(0, baseY + h + 0.04, 0);
    body.add(roof);

    const fz = d * 0.5;
    addDisplayWindowBox(THREE, body, parts, { x: 0, y: baseY + 0.31, z: fz + 0.01, w: 0.44, h: 0.26, bgHex: "#FFE8B0" });
    // Colourful magazine rack along front counter
    const colors = ["#B8473D", "#E4C15A", "#4A7B9C", "#D47E3D"];
    for (let i = 0; i < 4; i++) {
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.025), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.8 }));
        mag.position.set(-0.165 + i * 0.11, baseY + 0.16, fz + 0.08);
        mag.rotation.x = -0.25;
        body.add(mag);
    }
    addSign(THREE, body, { x: 0, y: baseY + h + 0.09, z: fz + 0.06, width: 0.52, height: 0.11, text: "NEWS", kit });

    return { w, d, h, cx: 0, cz: 0 };
}

function buildFlowerStall(THREE, body, parts, kit) {
    const baseY = 0.10;
    const woodMat = new THREE.MeshStandardMaterial({ color: "#6E5238", roughness: 0.90 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: "#B85549", roughness: 0.88 });

    // Four timber corner posts supporting striped canopy
    const w = 0.68;
    const d = 0.54 * Z_DEPTH_SCALE;
    const h = 0.62;
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.04), woodMat);
            p.position.set(sx * (w * 0.44), baseY + h * 0.5, sz * (d * 0.44));
            body.add(p);
        }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.05, d + 0.10), canopyMat);
    canopy.position.set(0, baseY + h + 0.02, 0);
    canopy.rotation.x = 0.14;
    body.add(canopy);

    // Tiered flower buckets in bright garden colours
    const table = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.18, d * 0.62), woodMat);
    table.position.set(0, baseY + 0.09, -0.02);
    body.add(table);
    const blooms = ["#E8C94F", "#D95F59", "#B478C2", "#F4EFE4", "#E68A3E", "#65A35D"];
    for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.09, 7), new THREE.MeshStandardMaterial({ color: "#4E4239", roughness: 0.9 }));
            pot.position.set(-0.20 + c * 0.20, baseY + 0.22, -0.10 + r * 0.20);
            body.add(pot);
            const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 0), new THREE.MeshStandardMaterial({ color: blooms[r * 3 + c], roughness: 0.85 }));
            flower.position.set(-0.20 + c * 0.20, baseY + 0.30, -0.10 + r * 0.20);
            body.add(flower);
        }
    }
    addLamp(THREE, body, parts, { x: 0, y: baseY + h - 0.04, z: d * 0.32, color: "#FFD68A", scale: 0.9 });

    return { w, d, h, cx: 0, cz: 0 };
}

function buildDepartmentStore(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D6CBB8", { seed, repeatX: 3, repeatY: 2 });
    const brassMat = new THREE.MeshStandardMaterial({ color: "#A88D52", roughness: 0.42, metalness: 0.60 });

    const w = 2.34;
    const d = 1.82 * Z_DEPTH_SCALE;
    const h = 2.02; // Grand 3-storey emporium
    const cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    // Projecting brass/iron entrance marquee
    addAwning(THREE, body, { x: 0, y: baseY + 0.62, z: fz, width: 1.12, depth: 0.36, kit, customColor: "#3D474F" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.28, z: fz + 0.01, width: 0.42, height: 0.46, kit, doubleDoor: true, withLamp: true });

    // Wide lit ground showcase windows flanking marquee
    for (const wx of [-0.72, 0.72]) {
        addDisplayWindowBox(THREE, body, parts, { x: wx, y: baseY + 0.32, z: fz + 0.005, w: 0.68, h: 0.44, bgHex: "#FFE8B8", frameHex: "#7A653A" });
    }
    // Upper tall department store windows (2 floors)
    for (const wy of [baseY + 1.02, baseY + 1.56]) {
        for (const wx of [-0.82, -0.28, 0.28, 0.82]) {
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.34, height: 0.34, kit, glowColor: "#FFDF9E", withShutters: false });
        }
    }
    // Brass cornice band & fascia sign
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.10, d + 0.12), brassMat);
    cornice.position.set(0, baseY + h - 0.04, cz);
    body.add(cornice);
    addSign(THREE, body, { x: 0, y: baseY + 0.74, z: fz + 0.10, width: 1.48, height: 0.18, text: "GRAND EMPORIUM", kit, accentHex: "#C9A85E" });

    // Glazed atrium skylight on roof
    const sky = new THREE.Mesh(
        new THREE.BoxGeometry(1.14, 0.20, 0.66 * Z_DEPTH_SCALE),
        new THREE.MeshStandardMaterial({ color: "#FFE3A8", emissive: "#FFB84D", emissiveIntensity: 0.7, roughness: 0.2 })
    );
    sky.position.set(0, baseY + h + 0.10, cz);
    markNightGlow(sky, "#FFD485");
    body.add(sky);
    parts.nightGlowMeshes.push(sky);
    parts.emissiveMats.push(sky.material);
    parts.baseEmissiveIntensities.push(0.7);

    return { w, d, h, cx: 0, cz };
}

function buildRowHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5240", { seed, repeatX: 1, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#CFC6B6", roughness: 0.84 });

    const w = 0.88;
    const d = 1.42 * Z_DEPTH_SCALE;
    const h = 1.18;
    const cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: -0.22, y: baseY, z: fz + 0.04, width: 0.28, steps: 2, color: "#9C9488" });
    addDoor(THREE, body, parts, { x: -0.22, y: baseY + 0.25, z: fz + 0.01, width: 0.18, height: 0.30, kit, withLamp: true });

    // Projecting ground bay window
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.14), trimMat);
    bay.position.set(0.18, baseY + 0.28, fz + 0.06);
    body.add(bay);
    addWindow(THREE, body, parts, { x: 0.18, y: baseY + 0.30, z: fz + 0.125, width: 0.24, height: 0.26, kit, withShutters: false });

    for (const wx of [-0.20, 0.20]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.82, z: fz + 0.01, width: 0.18, height: 0.24, kit, withShutters: true });
    }

    const roof = addRoof(THREE, body, { width: w + 0.04, depth: d + 0.04, baseY: baseY + h, kit, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.24, y: roof.topY - 0.10, z: cz - 0.24, height: 0.32, kit });

    return { w, d, h, cx: 0, cz };
}

function buildFlats(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#94614E", { seed, repeatX: 2, repeatY: 3 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: "#B8B4AA", roughness: 0.88 });

    const w = 1.66;
    const d = 1.38 * Z_DEPTH_SCALE;
    const h = 2.18; // 4 compact residential floors
    const cz = -0.08 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addAwning(THREE, body, { x: 0, y: baseY + 0.44, z: fz, width: 0.58, depth: 0.22, kit, customColor: "#485058" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.21, z: fz + 0.01, width: 0.26, height: 0.34, kit, doubleDoor: true, withLamp: true });

    for (let fl = 0; fl < 4; fl++) {
        const wy = baseY + 0.28 + fl * 0.52;
        for (const wx of [-0.52, 0, 0.52]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.24, height: 0.26, kit, withShutters: false });
        }
        // Small inset concrete balconies on upper 3 floors
        if (fl > 0) {
            for (const bx of [-0.52, 0.52]) {
                const slab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.14), concreteMat);
                slab.position.set(bx, wy - 0.14, fz + 0.07);
                body.add(slab);
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.025), new THREE.MeshStandardMaterial({ color: "#34383C", roughness: 0.65 }));
                rail.position.set(bx, wy - 0.07, fz + 0.13);
                body.add(rail);
            }
        }
    }

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);
    addRoofVents(THREE, body, { x: 0, y: roof.topY, z: cz, kit: CIVILIAN_KITS["plain-concrete"], count: 3 });

    return { w, d, h, cx: 0, cz };
}

function buildSuburbanHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#9B624E", { seed, repeatX: 2, repeatY: 1 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: "#5F7A4A", roughness: 0.96 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: "#EFEBE0", roughness: 0.84 });
    const leafMat = new THREE.MeshStandardMaterial({ color: "#4D6D3D", roughness: 0.90 });

    // Front green garden lawn base
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.04, 1.88 * Z_DEPTH_SCALE), lawnMat);
    lawn.position.set(0, baseY + 0.02, 0);
    body.add(lawn);

    const w = 1.24;
    const d = 0.92 * Z_DEPTH_SCALE;
    const h = 0.86;
    const cz = -0.26 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + 0.04 + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.18, y: baseY + 0.24, z: fz + 0.01, width: 0.19, height: 0.30, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.26, y: baseY + 0.34, z: fz + 0.01, width: 0.26, height: 0.24, kit, withShutters: true });
    for (const wx of [-0.28, 0.28]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.68, z: fz + 0.01, width: 0.19, height: 0.20, kit, withShutters: true });
    }

    const roof = addRoof(THREE, body, { width: w + 0.12, depth: d + 0.12, baseY: baseY + 0.04 + h, kit, seed: seed + 13 });
    roof.group.position.set(0, baseY + 0.04 + h, cz);
    addChimney(THREE, body, parts, { x: 0.34, y: roof.topY - 0.12, z: cz - 0.16, height: 0.30, kit });

    // Small garden hedge/bush & tree
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), leafMat);
    bush.position.set(0.56, baseY + 0.16, 0.42 * Z_DEPTH_SCALE);
    body.add(bush);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.24, 6), new THREE.MeshStandardMaterial({ color: "#58402C", roughness: 0.92 }));
    trunk.position.set(-0.62, baseY + 0.14, 0.36 * Z_DEPTH_SCALE);
    body.add(trunk);
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), leafMat);
    canopy.position.set(-0.62, baseY + 0.38, 0.36 * Z_DEPTH_SCALE);
    body.add(canopy);

    // Classic white picket fence across the front garden edge
    const fLineZ = 0.86 * Z_DEPTH_SCALE;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.025, 0.025), fenceMat);
    rail.position.set(0, baseY + 0.13, fLineZ);
    body.add(rail);
    for (let px = -0.84; px <= 0.84; px += 0.14) {
        if (Math.abs(px + 0.18) < 0.14) continue; // Gate opening at path
        const picket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.025), fenceMat);
        picket.position.set(px, baseY + 0.11, fLineZ);
        body.add(picket);
    }

    return { w, d, h, cx: 0, cz };
}

const KIND_SPECS = {
    "laundromat": {
        wTiles: 1, hTiles: 2, seed: 1201,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "LAUNDROMAT", upperHex: "#9EA6A8", upperKind: "plaster", awningColor: "#3B6A82", winBg: "#E3F2FA", seed: 1201,
            decorate: (T2, body, _p, { baseY, fz }) => {
                // Three unmistakable round washing machine portholes in window
                const bodyMat = new T2.MeshStandardMaterial({ color: "#E8ECEE", roughness: 0.35, metalness: 0.2 });
                const rimMat = new T2.MeshStandardMaterial({ color: "#586670", roughness: 0.3, metalness: 0.7 });
                const glassMat = new T2.MeshStandardMaterial({ color: "#7CB9D6", emissive: "#5CA6C8", emissiveIntensity: 0.8 });
                for (let i = 0; i < 3; i++) {
                    const mx = 0.0 + i * 0.135;
                    const mach = new T2.Mesh(new T2.BoxGeometry(0.11, 0.16, 0.03), bodyMat);
                    mach.position.set(mx, baseY + 0.20, fz + 0.048);
                    body.add(mach);
                    const ring = new T2.Mesh(new T2.CylinderGeometry(0.042, 0.042, 0.02, 10), rimMat);
                    ring.rotation.x = Math.PI / 2;
                    ring.position.set(mx, baseY + 0.21, fz + 0.062);
                    body.add(ring);
                    const port = new T2.Mesh(new T2.CylinderGeometry(0.030, 0.030, 0.025, 10), glassMat);
                    port.rotation.x = Math.PI / 2;
                    port.position.set(mx, baseY + 0.21, fz + 0.065);
                    body.add(port);
                }
            }
        })
    },
    "pet-shop": {
        wTiles: 1, hTiles: 2, seed: 1202,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "PET SHOP", upperHex: "#8F5A46", awningColor: "#466E44", winBg: "#FFF0C2", seed: 1202,
            decorate: (T2, body, _p, { baseY, fz }) => {
                // Two brass birdcages + bright green/red parrot in lit window
                const brassMat = new T2.MeshStandardMaterial({ color: "#C9A85E", roughness: 0.35, metalness: 0.72 });
                const parrotMat = new T2.MeshStandardMaterial({ color: "#3FB84B", emissive: "#1E7828", emissiveIntensity: 0.4 });
                for (const cx of [0.04, 0.24]) {
                    const cage = new T2.Mesh(new T2.CylinderGeometry(0.055, 0.055, 0.14, 8), brassMat);
                    cage.position.set(cx, baseY + 0.27, fz + 0.055);
                    body.add(cage);
                }
                const parrot = new T2.Mesh(new T2.SphereGeometry(0.032, 6, 5), parrotMat);
                parrot.position.set(0.14, baseY + 0.22, fz + 0.06);
                body.add(parrot);
            }
        })
    },
    "grocer": {
        wTiles: 1, hTiles: 2, seed: 1203,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "GROCER", upperHex: "#9A674C", awningColor: "#3A5F3D", seed: 1203,
            decorate: (T2, body, _p, { baseY, fz }) => {
                const woodMat = new T2.MeshStandardMaterial({ color: "#7B5B3A", roughness: 0.9 });
                const fruitColors = ["#D97C32", "#C9443A", "#689F48"];
                for (let i = 0; i < 3; i++) {
                    const crate = new T2.Mesh(new T2.BoxGeometry(0.12, 0.09, 0.10), woodMat);
                    crate.position.set(-0.02 + i * 0.15, baseY + 0.05, fz + 0.12);
                    body.add(crate);
                    const pile = new T2.Mesh(new T2.BoxGeometry(0.10, 0.04, 0.08), new T2.MeshStandardMaterial({ color: fruitColors[i], roughness: 0.8 }));
                    pile.position.set(-0.02 + i * 0.15, baseY + 0.10, fz + 0.12);
                    body.add(pile);
                }
            }
        })
    },
    "butcher": {
        wTiles: 1, hTiles: 2, seed: 1204,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "BUTCHER", upperHex: "#874F40", awningColor: "#7A2D2A", winBg: "#FFF5EB", seed: 1204,
            decorate: (T2, body, _p, { baseY, fz }) => {
                // Row of hanging sausages in bright butcher window
                const sausageMat = new T2.MeshStandardMaterial({ color: "#A84232", roughness: 0.65 });
                for (let i = 0; i < 4; i++) {
                    const link = new T2.Mesh(new T2.CylinderGeometry(0.018, 0.018, 0.15, 6), sausageMat);
                    link.position.set(0.0 + i * 0.09, baseY + 0.28, fz + 0.058);
                    body.add(link);
                }
            }
        })
    },
    "baker": {
        wTiles: 1, hTiles: 2, seed: 1205,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "BAKER", upperHex: "#A47254", awningColor: "#8A5E3B", seed: 1205,
            decorate: (T2, body, parts, { baseY, fz, cz, topY, kit }) => {
                const loafMat = new T2.MeshStandardMaterial({ color: "#C98C44", roughness: 0.82 });
                for (let i = 0; i < 3; i++) {
                    const loaf = new T2.Mesh(new T2.BoxGeometry(0.08, 0.05, 0.05), loafMat);
                    loaf.position.set(0.02 + i * 0.11, baseY + 0.19, fz + 0.06);
                    body.add(loaf);
                }
                addChimney(T2, body, parts, { x: -0.24, y: topY - 0.04, z: cz - 0.30, height: 0.28, kit });
            }
        })
    },
    "barber": {
        wTiles: 1, hTiles: 2, seed: 1206,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "BARBER", upperHex: "#8C6350", awningColor: "#2C4C70", seed: 1206,
            decorate: (T2, body, _p, { baseY, fz }) => {
                // Iconic red-and-white striped barber pole beside door
                const poleX = -0.39;
                for (let s = 0; s < 5; s++) {
                    const seg = new T2.Mesh(
                        new T2.CylinderGeometry(0.032, 0.032, 0.055, 8),
                        new T2.MeshStandardMaterial({ color: s % 2 === 0 ? "#D13830" : "#F5F2EB", roughness: 0.35 })
                    );
                    seg.position.set(poleX, baseY + 0.18 + s * 0.052, fz + 0.08);
                    body.add(seg);
                }
            }
        })
    },
    "chemist": {
        wTiles: 1, hTiles: 2, seed: 1207,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "CHEMIST", upperHex: "#9DA4A0", upperKind: "plaster", awningColor: MEDICINE_FLAG_COLOR, accentHex: MEDICINE_FLAG_COLOR, winBg: "#E6F6FF", seed: 1207,
            decorate: (T2, body, parts, { baseY, fz }) => {
                // Pale-blue medicine lamp (never red cross!) + coloured apothecary bottles
                addLamp(T2, body, parts, { x: -0.26, y: baseY + 0.44, z: fz + 0.09, color: MEDICINE_LAMP_COLOR, scale: 1.3 });
                const jarColors = ["#7CC4E8", "#D9A441", "#78B890"];
                for (let i = 0; i < 3; i++) {
                    const jar = new T2.Mesh(new T2.CylinderGeometry(0.03, 0.034, 0.12, 7), new T2.MeshStandardMaterial({ color: jarColors[i], roughness: 0.25 }));
                    jar.position.set(0.02 + i * 0.11, baseY + 0.21, fz + 0.06);
                    body.add(jar);
                }
            }
        })
    },
    "clothes-shop": {
        wTiles: 1, hTiles: 2, seed: 1228,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "TAILOR", upperHex: "#876A58", awningColor: "#3D465E", seed: 1228,
            decorate: (T2, body, _p, { baseY, fz }) => {
                // Two dressed display mannequins in warm lit window
                const coatColors = ["#4A586E", "#8A464C"];
                for (let i = 0; i < 2; i++) {
                    const mx = 0.05 + i * 0.18;
                    const torso = new T2.Mesh(new T2.BoxGeometry(0.075, 0.15, 0.035), new T2.MeshStandardMaterial({ color: coatColors[i], roughness: 0.78 }));
                    torso.position.set(mx, baseY + 0.22, fz + 0.058);
                    body.add(torso);
                    const head = new T2.Mesh(new T2.SphereGeometry(0.028, 6, 5), new T2.MeshStandardMaterial({ color: "#DFCEB4", roughness: 0.7 }));
                    head.position.set(mx, baseY + 0.32, fz + 0.058);
                    body.add(head);
                }
            }
        })
    },
    "toy-shop": {
        wTiles: 1, hTiles: 2, seed: 1209,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "TOY SHOP", upperHex: "#9C7856", awningColor: "#B0463E", seed: 1209,
            decorate: (T2, body, _p, { baseY, fz }) => {
                const colors = ["#D94B43", "#E8C346", "#4680C2"];
                for (let i = 0; i < 3; i++) {
                    const block = new T2.Mesh(new T2.BoxGeometry(0.085, 0.085, 0.05), new T2.MeshStandardMaterial({ color: colors[i], roughness: 0.6 }));
                    block.position.set(0.02 + i * 0.11, baseY + 0.20 + (i === 1 ? 0.06 : 0), fz + 0.06);
                    body.add(block);
                }
            }
        })
    },
    "restaurant": {
        wTiles: 1, hTiles: 2, seed: 1210,
        build: (T, b, p) => buildShopBlock(T, b, p, {
            signText: "CAFE BISTRO", upperHex: "#9B6D52", awningColor: "#6E2B32", winBg: "#FFCF7E", seed: 1210,
            decorate: (T2, body, _p, { baseY, fz }) => {
                // Two small sidewalk bistro tables with white cloths
                const clothMat = new T2.MeshStandardMaterial({ color: "#F2ECE0", roughness: 0.9 });
                for (const tx of [0.02, 0.28]) {
                    const top = new T2.Mesh(new T2.CylinderGeometry(0.075, 0.075, 0.025, 8), clothMat);
                    top.position.set(tx, baseY + 0.14, fz + 0.14);
                    body.add(top);
                    const leg = new T2.Mesh(new T2.CylinderGeometry(0.015, 0.018, 0.13, 6), new T2.MeshStandardMaterial({ color: "#2D3136", roughness: 0.6 }));
                    leg.position.set(tx, baseY + 0.065, fz + 0.14);
                    body.add(leg);
                }
            }
        })
    },
    "news-kiosk": { wTiles: 1, hTiles: 1, seed: 1211, build: buildNewsKiosk },
    "flower-stall": { wTiles: 1, hTiles: 1, seed: 1212, build: buildFlowerStall },
    "department-store": { wTiles: 3, hTiles: 3, seed: 1213, build: buildDepartmentStore },
    "row-house": { wTiles: 1, hTiles: 2, seed: 1214, build: buildRowHouse },
    "flats": { wTiles: 2, hTiles: 2, seed: 1215, build: buildFlats },
    "suburban-house": { wTiles: 2, hTiles: 2, seed: 1216, build: buildSuburbanHouse }
};

export function buildMainStreetBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV12 main street building kind: ${kind}`);
    const kit = CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);

    if (kind !== "news-kiosk" && kind !== "flower-stall") {
        addRearAndSideDetails(THREE, body, parts, {
            x: cx, y0: 0.10, z: cz, w, d, h, kit,
            sideWindows: spec.wTiles >= 2 ? 2 : 1,
            backDoor: true
        });
    }

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 37 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
