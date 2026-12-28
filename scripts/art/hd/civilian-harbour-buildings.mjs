/**
 * Shared Three.js HD PBR models for CV05 1950s small coastal fishing harbour
 * (Marsa Zarqa and the western night harbour, panels 1.1 and 3.3).
 *
 * Uses the `coastal-stone` kit from `/hd/civilian-parts.mjs` (`team: false`,
 * `nightMask: true`, 4 states: `lit`, `dark`, `damaged`, `ruined`).
 *
 * Period look 1947–1956: weathered stone, tarred timber, cast-iron bollards,
 * corrugated steel, glass oil lamps. Zero team colour, no brands, no red cross.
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
        flagPivot: null,
        beamPivot: null
    };
}

function applyHarbourState(parts, state = "lit", frameIdx = 0, totalFrames = 4) {
    applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    if (parts.beamPivot) {
        const isLit = state === "lit";
        parts.beamPivot.visible = isLit;
        if (isLit) {
            parts.beamPivot.rotation.y = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        }
    }
}

function buildQuay(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#B2A48C", { seed, repeatX: 2, repeatY: 1 });
    const pilingMat = new THREE.MeshStandardMaterial({ color: "#3A2D22", roughness: 0.94 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.52, metalness: 0.72 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#C2AA7B", roughness: 0.94 });
    const crateMat = new THREE.MeshStandardMaterial({ color: "#8B6E4A", roughness: 0.88 });

    const w = 1.92;
    const d = 0.86 * Z_DEPTH_SCALE;
    const h = 0.22;

    // Flat stone sea-wall quay deck joining seamlessly along a shore
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    deck.position.set(0, baseY + h * 0.5, 0);
    body.add(deck);

    // Tarred timber fender pilings along the seaward front face
    const fz = d * 0.5;
    for (const px of [-0.76, -0.26, 0.26, 0.76]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.34, 8), pilingMat);
        piling.position.set(px, baseY + 0.14, fz + 0.04);
        body.add(piling);
    }

    // Cast-iron mooring bollards
    for (const bx of [-0.60, 0.60]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.058, 0.16, 8), ironMat);
        bollard.position.set(bx, baseY + h + 0.08, fz - 0.12);
        body.add(bollard);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 8), ironMat);
        cap.position.set(bx, baseY + h + 0.16, fz - 0.12);
        body.add(cap);
    }

    // Coiled mooring rope & stacked wooden fish crates
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), ropeMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.26, baseY + h + 0.03, fz - 0.22);
    body.add(coil);

    for (let i = 0; i < 2; i++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.18), crateMat);
        crate.position.set(0.18 + i * 0.20, baseY + h + 0.08, -0.14);
        body.add(crate);
    }

    // Tall iron harbour lantern post
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.66, 6), ironMat);
    post.position.set(-0.78, baseY + h + 0.33, -0.22);
    body.add(post);
    addLamp(THREE, body, parts, { x: -0.78, y: baseY + h + 0.66, z: -0.20, color: "#FFD280", scale: 1.2 });

    return { w, d, h, cx: 0, cz: 0 };
}

function buildBoatShed(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C5B59A", { seed, repeatX: 2, repeatY: 1 });
    const timberMat = createWallMaterial(THREE, "timber", "#684F38", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const steelRoofMat = new THREE.MeshStandardMaterial({ color: "#6E7370", roughness: 0.60, metalness: 0.42 });
    const skiffMat = new THREE.MeshStandardMaterial({ color: "#8F6A46", roughness: 0.86 });

    const w = 1.56;
    const d = 1.22 * Z_DEPTH_SCALE;
    const h = 0.88;
    const cz = -0.12 * Z_DEPTH_SCALE;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), stoneMat);
    lower.position.set(0, baseY + 0.18, cz);
    body.add(lower);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.36, d), timberMat);
    upper.position.set(0, baseY + 0.36 + (h - 0.36) * 0.5, cz);
    body.add(upper);

    // Corrugated pitched steel roof
    const pitchH = 0.36;
    const slopeLen = Math.hypot(d * 0.5 + 0.10, pitchH);
    const angle = Math.atan2(pitchH, d * 0.5 + 0.10);
    for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.06, slopeLen), steelRoofMat);
        slope.position.set(0, baseY + h + pitchH * 0.5, cz + side * (d * 0.25 + 0.03));
        slope.rotation.x = side * angle;
        body.add(slope);
    }

    const fz = cz + d * 0.5;
    // Wide boat slipway double doors
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.64, 0.06), new THREE.MeshStandardMaterial({ color: "#2D251E", roughness: 0.85 }));
    bay.position.set(-0.14, baseY + 0.32, fz + 0.01);
    body.add(bay);
    const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.64, 0.07), new THREE.MeshStandardMaterial({ color: "#8E7E67", roughness: 0.8 }));
    doorSeam.position.set(-0.14, baseY + 0.32, fz + 0.02);
    body.add(doorSeam);

    addLamp(THREE, body, parts, { x: -0.14, y: baseY + 0.72, z: fz + 0.08, color: "#FFD180" });
    addWindow(THREE, body, parts, { x: 0.52, y: baseY + 0.46, z: fz + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });

    // Overturned wooden skiff & oars resting on front apron
    const skiff = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.28), skiffMat);
    skiff.position.set(0.24, baseY + 0.08, 0.56 * Z_DEPTH_SCALE);
    body.add(skiff);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: "#4E3A26", roughness: 0.9 }));
    keel.position.set(0.24, baseY + 0.16, 0.56 * Z_DEPTH_SCALE);
    body.add(keel);

    return { w, d, h, cx: 0, cz };
}

function buildNetLoft(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C9B99F", { seed, repeatX: 1, repeatY: 1 });
    const timberMat = createWallMaterial(THREE, "timber", "#70543B", { seed: seed + 3, repeatX: 1, repeatY: 1 });
    const netMat = new THREE.MeshStandardMaterial({ color: "#4D5D5A", roughness: 0.94 });
    const floatMat = new THREE.MeshStandardMaterial({ color: "#C89D66", roughness: 0.88 });

    const w = 0.74;
    const d = 0.64 * Z_DEPTH_SCALE;
    const h = 0.88;
    const cz = -0.06 * Z_DEPTH_SCALE;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), stoneMat);
    lower.position.set(0, baseY + 0.21, cz);
    body.add(lower);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.46, d + 0.04), timberMat);
    upper.position.set(0, baseY + 0.42 + 0.23, cz);
    body.add(upper);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.14, y: baseY + 0.20, z: fz + 0.01, width: 0.19, height: 0.30, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.08, y: baseY + 0.64, z: fz + 0.03, width: 0.22, height: 0.22, kit, withShutters: true });

    // Draped fishing net + cork floats drying on front rack
    const net = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.03), netMat);
    net.position.set(0.18, baseY + 0.20, fz + 0.14);
    body.add(net);
    for (let i = 0; i < 4; i++) {
        const cork = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), floatMat);
        cork.position.set(0.02 + i * 0.11, baseY + 0.34, fz + 0.15);
        body.add(cork);
    }

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);

    return { w, d, h, cx: 0, cz };
}

function buildCustomsHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "plaster", "#DFD2B8", { seed, repeatX: 2, repeatY: 1 });
    const stoneMat = createWallMaterial(THREE, "stone", "#B8A586", { seed: seed + 4, repeatX: 2, repeatY: 1 });
    const steelPlateMat = new THREE.MeshStandardMaterial({ color: "#4D5459", roughness: 0.56, metalness: 0.62 });

    const w = 1.56;
    const d = 0.84 * Z_DEPTH_SCALE;
    const h = 1.06;
    const cz = -0.34 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), stoneMat);
    plinth.position.set(0, baseY + 0.07, cz);
    body.add(plinth);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.26, height: 0.36, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.32, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.78, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.60, z: fz + 0.06, width: 0.92, height: 0.16, text: "CUSTOMS", kit });

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 11 });
    roof.group.position.set(0, baseY + h, cz);

    // Flat steel-decked WEIGHBRIDGE platform in the front lane (truck can stand on it)
    const wbZ = 0.42 * Z_DEPTH_SCALE;
    const wbDeck = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.06, 0.68 * Z_DEPTH_SCALE), steelPlateMat);
    wbDeck.position.set(0, baseY + 0.03, wbZ);
    body.add(wbDeck);
    // Yellow/ochre steel kerb strips framing the weighbridge
    const kerbMat = new THREE.MeshStandardMaterial({ color: "#9C8454", roughness: 0.80 });
    for (const sz of [-1, 1]) {
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 0.06), kerbMat);
        kerb.position.set(0, baseY + 0.04, wbZ + sz * (0.34 * Z_DEPTH_SCALE));
        body.add(kerb);
    }
    // Small cast-iron weighbridge scale dial box beside the platform
    const dialBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.16), steelPlateMat);
    dialBox.position.set(0.68, baseY + 0.17, wbZ - 0.36);
    body.add(dialBox);

    return { w, d, h, cx: 0, cz };
}

function buildWarehouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#B9A98E", { seed, repeatX: 3, repeatY: 2 });
    const steelRoofMat = new THREE.MeshStandardMaterial({ color: "#686C6A", roughness: 0.62, metalness: 0.40 });
    const crateMat = new THREE.MeshStandardMaterial({ color: "#8B6E4A", roughness: 0.88 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: "#6A4B31", roughness: 0.90 });

    const w = 2.40;
    const d = 1.24 * Z_DEPTH_SCALE;
    const h = 1.18;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    // Corrugated steel pitched roof
    const pitchH = 0.38;
    const slopeLen = Math.hypot(d * 0.5 + 0.10, pitchH);
    const angle = Math.atan2(pitchH, d * 0.5 + 0.10);
    for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.06, slopeLen), steelRoofMat);
        slope.position.set(0, baseY + h + pitchH * 0.5, cz + side * (d * 0.25 + 0.03));
        slope.rotation.x = side * angle;
        body.add(slope);
    }

    const fz = cz + d * 0.5;
    // Raised loading dock platform across the front
    const dock = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, 0.34), stoneMat);
    dock.position.set(0, baseY + 0.07, fz + 0.16);
    body.add(dock);

    // Two sliding timber cargo doors + upper loft door with hoist beam
    for (const dx of [-0.62, 0.58]) {
        addDoor(THREE, body, parts, { x: dx, y: baseY + 0.36, z: fz + 0.01, width: 0.44, height: 0.48, kit, doubleDoor: true, withLamp: true });
    }
    const loftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.05), new THREE.MeshStandardMaterial({ color: "#58402C", roughness: 0.88 }));
    loftDoor.position.set(0, baseY + 0.84, fz + 0.02);
    body.add(loftDoor);
    const hoist = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.34), new THREE.MeshStandardMaterial({ color: "#3A3631", roughness: 0.7 }));
    hoist.position.set(0, baseY + 1.06, fz + 0.16);
    body.add(hoist);

    addSign(THREE, body, { x: 0, y: baseY + 0.58, z: fz + 0.06, width: 1.24, height: 0.16, text: "HARBOUR STORE", kit });

    // Cargo crates & barrels stacked on the loading dock
    for (let i = 0; i < 2; i++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.20), crateMat);
        crate.position.set(-0.18 + i * 0.22, baseY + 0.23, fz + 0.18);
        body.add(crate);
    }
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.19, 8), barrelMat);
    barrel.position.set(0.96, baseY + 0.235, fz + 0.18);
    body.add(barrel);

    return { w, d, h, cx: 0, cz };
}

function buildLighthouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const whiteMat = createWallMaterial(THREE, "plaster", "#ECE7DC", { seed, repeatX: 2, repeatY: 3 });
    const redBandMat = new THREE.MeshStandardMaterial({ color: "#9C3B31", roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.52, metalness: 0.68 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#3F464D", roughness: 0.58, metalness: 0.45 });

    // Octagonal stone footing
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.34, 8), new THREE.MeshStandardMaterial({ color: "#9E927E", roughness: 0.92 }));
    base.position.set(0, baseY + 0.17, 0);
    body.add(base);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: 0.34, width: 0.18, height: 0.28, kit, withLamp: true });

    // Tapered cylindrical tower with classic red coastal stripe
    const lowerCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.98, 14), whiteMat);
    lowerCyl.position.set(0, baseY + 0.83, 0);
    body.add(lowerCyl);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.245, 0.34, 14), redBandMat);
    band.position.set(0, baseY + 1.49, 0);
    body.add(band);
    const upperCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.225, 0.42, 14), whiteMat);
    upperCyl.position.set(0, baseY + 1.87, 0);
    body.add(upperCyl);

    // Iron gallery platform & railing
    const galY = baseY + 2.08;
    const gal = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.08, 14), ironMat);
    gal.position.set(0, galY, 0);
    body.add(gal);

    // Glass lantern room with glowing beacon core
    const lampMat = new THREE.MeshStandardMaterial({
        color: "#FFF1B8",
        emissive: "#FFD066",
        emissiveIntensity: 2.5,
        roughness: 0.1
    });
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.30, 10), lampMat);
    lantern.position.set(0, galY + 0.19, 0);
    markNightGlow(lantern, "#FFD97A");
    body.add(lantern);
    parts.nightGlowMeshes.push(lantern);
    parts.lampsOn.push(lantern);
    parts.emissiveMats.push(lampMat);
    parts.baseEmissiveIntensities.push(2.5);

    // Animated rotating light beam cone (cycles 90° per `lit` frame!)
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, galY + 0.19, 0);
    const beamMat = new THREE.MeshStandardMaterial({
        color: "#FFF4C4",
        emissive: "#FFD970",
        emissiveIntensity: 1.8,
        transparent: true,
        opacity: 0.42,
        roughness: 0.1
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 8), beamMat);
    beam.rotation.z = -Math.PI / 2;
    beam.position.set(0.32, 0, 0);
    beamPivot.add(beam);
    body.add(beamPivot);
    parts.beamPivot = beamPivot;

    // Lantern cap dome & finial
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, galY + 0.34, 0);
    body.add(dome);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.18, 6), ironMat);
    finial.position.set(0, galY + 0.58, 0);
    body.add(finial);

    return { w: 0.64, d: 0.64 * Z_DEPTH_SCALE, h: 1.80, cx: 0, cz: 0 };
}

function buildFishingBoat(THREE, parent, parts, { x, y, z, rotY = 0, hullHex = "#5D4B3B", trimHex = "#B8AE9A" }) {
    const boat = new THREE.Group();
    boat.position.set(x, y, z);
    boat.rotation.y = rotY;
    parent.add(boat);

    const hullMat = new THREE.MeshStandardMaterial({ color: hullHex, roughness: 0.86 });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.82 });
    const mastMat = new THREE.MeshStandardMaterial({ color: "#4E3A26", roughness: 0.90 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.28), hullMat);
    hull.position.set(0, 0.07, 0);
    boat.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.24, 4), hullMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.position.set(0.46, 0.08, 0);
    boat.add(bow);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.19), trimMat);
    cabin.position.set(-0.14, 0.21, 0);
    boat.add(cabin);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.56, 6), mastMat);
    mast.position.set(0.14, 0.36, 0);
    boat.add(mast);

    addLamp(THREE, boat, parts, { x: -0.02, y: 0.30, z: 0.10, color: "#FFD280", scale: 0.95 });
}

function buildFishingBoats(THREE, body, parts) {
    const baseY = 0.10;
    const waterMat = new THREE.MeshStandardMaterial({ color: "#214658", roughness: 0.22, metalness: 0.18 });
    const pilingMat = new THREE.MeshStandardMaterial({ color: "#3A2D22", roughness: 0.94 });

    const w = 1.92;
    const d = 0.88 * Z_DEPTH_SCALE;
    const water = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), waterMat);
    water.position.set(0, baseY + 0.03, 0);
    body.add(water);

    // Mooring pilings
    for (const px of [-0.82, 0.0, 0.82]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.38, 7), pilingMat);
        piling.position.set(px, baseY + 0.19, -0.34 * Z_DEPTH_SCALE);
        body.add(piling);
    }

    buildFishingBoat(THREE, body, parts, { x: -0.44, y: baseY + 0.06, z: 0.04, rotY: 0.08, hullHex: "#5B4837", trimHex: "#DDD5C4" });
    buildFishingBoat(THREE, body, parts, { x: 0.44, y: baseY + 0.06, z: -0.04, rotY: -0.10, hullHex: "#4A5C63", trimHex: "#D2CAB8" });

    return { w, d, h: 0.35, cx: 0, cz: 0 };
}

const KIND_SPECS = {
    "quay": { wTiles: 2, hTiles: 1, seed: 1501, build: buildQuay },
    "boat-shed": { wTiles: 2, hTiles: 2, seed: 1511, build: buildBoatShed },
    "net-loft": { wTiles: 1, hTiles: 1, seed: 1521, build: buildNetLoft },
    "customs-house": { wTiles: 2, hTiles: 2, seed: 1531, build: buildCustomsHouse },
    "warehouse": { wTiles: 3, hTiles: 2, seed: 1541, build: buildWarehouse },
    "lighthouse": { wTiles: 1, hTiles: 1, seed: 1551, build: buildLighthouse },
    "fishing-boats": { wTiles: 2, hTiles: 1, seed: 1561, build: buildFishingBoats }
};

export function buildHarbourBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV05 harbour building kind: ${kind}`);
    const kit = CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);

    if (kind !== "quay" && kind !== "lighthouse" && kind !== "fishing-boats") {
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

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 23 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyHarbourState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
