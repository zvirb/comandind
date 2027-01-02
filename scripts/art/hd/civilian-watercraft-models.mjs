/**
 * GV114 — Three.js HD PBR models for 8 1950s civilian watercraft:
 *   - n-1950-rowing-boat, n-1950-sailboat, n-1950-motor-yacht, n-1950-pleasure-launch
 *   - n-1950-police-boat, n-1950-fireboat
 *   - n-1950-coastal-liner, n-1950-cruise-ship
 *
 * Orientation convention: bow faces +Z (matches render-hd-service-vehicles.mjs).
 * Strictly 1947–1956 realistic look, zero team colour, zero red cross/crescent,
 * zero real brands or shipping-line liveries.
 */

function m(THREE, color, roughness = 0.72, metalness = 0.08) {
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

/** Tapered boat hull extruded cleanly along Z (bow at +len/2, stern at -len/2). */
function buildHull(THREE, len, beam, height, mat, sternRatio = 0.72, bowFlare = 1.0) {
    const shape = new THREE.Shape();
    const hb = beam * 0.5;
    const hl = len * 0.5;
    shape.moveTo(0, hl); // bow tip
    shape.quadraticCurveTo(hb * 0.92 * bowFlare, hl * 0.42, hb, hl * 0.06);
    shape.lineTo(hb * sternRatio, -hl * 0.92);
    shape.quadraticCurveTo(hb * 0.45 * sternRatio, -hl, 0, -hl);
    shape.quadraticCurveTo(-hb * 0.45 * sternRatio, -hl, -hb * sternRatio, -hl * 0.92);
    shape.lineTo(-hb, hl * 0.06);
    shape.quadraticCurveTo(-hb * 0.92 * bowFlare, hl * 0.42, 0, hl);

    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: true,
        bevelThickness: Math.min(0.05, height * 0.14),
        bevelSize: Math.min(0.04, beam * 0.04),
        bevelSegments: 2
    });
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI);
    const mesh = new THREE.Mesh(geo, mat);
    return mesh;
}

function buildWake(THREE, len, beam) {
    const g = new THREE.Group();
    const foam = new THREE.MeshStandardMaterial({
        color: "#E8F4FA",
        emissive: "#B8DCEB",
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.62,
        roughness: 0.55
    });
    // Tapered V-shaped bow spray + twin slim stern ribbons (never a blocky square)
    box(THREE, g, beam * 0.12, 0.03, len * 0.58, foam, beam * 0.42, 0.015, len * 0.10, 0, -0.26, 0);
    box(THREE, g, beam * 0.12, 0.03, len * 0.58, foam, -beam * 0.42, 0.015, len * 0.10, 0, 0.26, 0);
    box(THREE, g, beam * 0.14, 0.03, len * 0.34, foam, beam * 0.18, 0.015, -len * 0.62, 0, 0.10, 0);
    box(THREE, g, beam * 0.14, 0.03, len * 0.34, foam, -beam * 0.18, 0.015, -len * 0.62, 0, -0.10, 0);
    g.visible = false;
    return g;
}

export function buildCivilianWatercraft(THREE, _materials, spec) {
    const root = new THREE.Group();
    const ship = new THREE.Group();
    root.add(ship);

    const bodyMat = m(THREE, spec.body, 0.52, 0.14);
    const accentMat = m(THREE, spec.accent, 0.58, 0.12);
    const teakMat = m(THREE, "#9A744B", 0.78, 0.04);
    const darkWood = m(THREE, "#4D321F", 0.80, 0.04);
    const brassMat = m(THREE, "#CFA844", 0.34, 0.78);
    const steelMat = m(THREE, "#3F4852", 0.45, 0.68);
    const glassMat = m(THREE, "#2B4659", 0.24, 0.42);
    const redBoot = m(THREE, "#7B2822", 0.68, 0.12);
    const lifeboatMat = m(THREE, "#E86E2C", 0.55, 0.08);
    const funnelBlue = m(THREE, "#234970", 0.48, 0.18);
    const funnelBand = m(THREE, "#E0B446", 0.46, 0.22);
    const canvasMat = m(THREE, "#EFEAD9", 0.88, 0.02);
    const darkHull = m(THREE, "#1C242C", 0.52, 0.20);
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#525860", transparent: true, opacity: 0.58, roughness: 0.95 });

    const glowWarm = new THREE.MeshStandardMaterial({
        color: "#FFB833", emissive: "#FF8C00", emissiveIntensity: 0, roughness: 0.35
    });
    const glowBlue = new THREE.MeshStandardMaterial({
        color: "#8ED8FF", emissive: "#3FA9F5", emissiveIntensity: 0, roughness: 0.30
    });
    const glowRed = new THREE.MeshStandardMaterial({
        color: "#FF8A7A", emissive: "#E63B2E", emissiveIntensity: 0, roughness: 0.30
    });
    const waterJetMat = new THREE.MeshStandardMaterial({
        color: "#EBF8FF", emissive: "#A7DCF8", emissiveIntensity: 0.55, transparent: true, opacity: 0.86, roughness: 0.25
    });

    const oars = [];
    let raisedSail = null;
    let furledSail = null;
    let wake = null;
    const waterJets = [];
    const lightMeshes = [];
    const smokePuffs = [];
    const beaconMesh = [];

    const k = spec.kind;

    if (k === "rowing-boat") {
        const len = 2.1, beam = 0.92;
        ship.add(buildHull(THREE, len, beam, 0.28, bodyMat, 0.78));
        // Inner dark recess + wooden thwarts
        box(THREE, ship, beam * 0.68, 0.08, len * 0.68, darkWood, 0, 0.19, -0.04);
        for (const tz of [-0.45, 0.05, 0.45]) {
            box(THREE, ship, beam * 0.76, 0.05, 0.18, teakMat, 0, 0.26, tz);
        }
        // Pair of oars
        for (const sx of [-1, 1]) {
            const p = new THREE.Group();
            p.position.set(sx * 0.44, 0.30, 0.02);
            box(THREE, p, 0.86, 0.04, 0.05, teakMat, sx * 0.36, 0, 0);
            box(THREE, p, 0.28, 0.03, 0.12, accentMat, sx * 0.72, 0, 0);
            ship.add(p);
            oars.push(p);
        }
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "sailboat") {
        const len = 3.2, beam = 1.24;
        ship.add(buildHull(THREE, len, beam, 0.38, bodyMat, 0.68));
        // Timber rubbing strake & cockpit well
        box(THREE, ship, beam * 0.62, 0.08, len * 0.38, teakMat, 0, 0.37, -0.42);
        box(THREE, ship, beam * 0.50, 0.18, 0.92, bodyMat, 0, 0.46, 0.22);
        // Mast + boom
        cyl(THREE, ship, 0.04, 0.055, 2.72, 8, accentMat, 0, 1.72, 0.18);
        box(THREE, ship, 0.05, 0.06, 1.65, accentMat, 0, 0.96, -0.62);

        // Furled sail bundle on boom (moored)
        furledSail = new THREE.Group();
        cyl(THREE, furledSail, 0.08, 0.08, 1.56, 8, canvasMat, 0, 1.04, -0.62, Math.PI / 2, 0, 0);
        ship.add(furledSail);

        // Raised triangular sloop mainsail + jib (sailing/lit)
        raisedSail = new THREE.Group();
        const mainGeo = new THREE.BufferGeometry();
        mainGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
            0, 1.00, 0.16,  0, 2.98, 0.16,  0.22, 1.00, -1.42
        ]), 3));
        mainGeo.computeVertexNormals();
        const mainMesh = new THREE.Mesh(mainGeo, new THREE.MeshStandardMaterial({ color: "#F6F2E8", side: THREE.DoubleSide, roughness: 0.85 }));
        const jibGeo = new THREE.BufferGeometry();
        jibGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
            0, 2.74, 0.20,  0.14, 0.62, 1.48,  0, 0.96, 0.24
        ]), 3));
        jibGeo.computeVertexNormals();
        const jibMesh = new THREE.Mesh(jibGeo, new THREE.MeshStandardMaterial({ color: "#F2EDE0", side: THREE.DoubleSide, roughness: 0.85 }));
        raisedSail.add(mainMesh, jibMesh);
        raisedSail.visible = false;
        ship.add(raisedSail);

        // Masthead navigation lamp
        const mastLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), glowWarm);
        mastLamp.position.set(0, 3.12, 0.18);
        ship.add(mastLamp);
        lightMeshes.push(mastLamp);

        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "motor-yacht") {
        const len = 3.7, beam = 1.34;
        ship.add(buildHull(THREE, len, beam, 0.42, bodyMat, 0.80));
        // Cream foredeck & curved cabin cruiser superstructure
        box(THREE, ship, beam * 0.78, 0.08, len * 0.80, teakMat, 0, 0.42, -0.04);
        box(THREE, ship, beam * 0.70, 0.46, 1.46, accentMat, 0, 0.66, 0.16);
        // Dark mahogany wheelhouse visor + wrap-around windows
        box(THREE, ship, beam * 0.68, 0.20, 1.02, glassMat, 0, 0.76, 0.42);
        box(THREE, ship, beam * 0.74, 0.10, 1.24, accentMat, 0, 0.92, 0.14);
        // Brass bow rail & stern pennant pole
        cyl(THREE, ship, 0.025, 0.03, 0.42, 6, brassMat, 0, 0.62, -1.62);
        // Cabin night glow strip
        const winGlow = box(THREE, ship, beam * 0.72, 0.16, 0.88, glowWarm, 0, 0.74, 0.28);
        lightMeshes.push(winGlow);
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "pleasure-launch") {
        const len = 3.5, beam = 1.40;
        ship.add(buildHull(THREE, len, beam, 0.36, bodyMat, 0.82));
        // Blue waterline band & teak seating deck
        box(THREE, ship, beam * 0.86, 0.10, len * 0.78, accentMat, 0, 0.20, -0.04);
        box(THREE, ship, beam * 0.76, 0.08, len * 0.72, teakMat, 0, 0.37, -0.08);
        // Striped open canopy supported on 6 brass stanchions
        for (const sx of [-0.46, 0.46]) {
            for (const sz of [-0.96, 0, 0.84]) {
                cyl(THREE, ship, 0.028, 0.028, 0.62, 6, brassMat, sx, 0.68, sz);
            }
        }
        box(THREE, ship, 1.12, 0.10, 2.04, accentMat, 0, 1.00, -0.06);
        box(THREE, ship, 1.02, 0.12, 1.92, canvasMat, 0, 1.04, -0.06);
        // Forward helmsman windshield + warm lantern under canopy
        box(THREE, ship, 0.76, 0.24, 0.08, glassMat, 0, 0.56, 0.92);
        const lantern = box(THREE, ship, 0.28, 0.14, 0.80, glowWarm, 0, 0.90, -0.06);
        lightMeshes.push(lantern);
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "police-boat") {
        const len = 4.1, beam = 1.42;
        ship.add(buildHull(THREE, len, beam, 0.46, bodyMat, 0.84));
        // High-contrast white sheer stripe
        box(THREE, ship, beam * 0.88, 0.11, len * 0.76, accentMat, 0, 0.38, -0.06);
        // White wheelhouse cabin with dark blue roof trim
        box(THREE, ship, 0.94, 0.58, 1.46, accentMat, 0, 0.72, 0.20);
        box(THREE, ship, 0.98, 0.22, 0.78, glassMat, 0, 0.84, 0.56);
        box(THREE, ship, 1.02, 0.09, 1.54, bodyMat, 0, 1.04, 0.20);
        // Cabin searchlight + rotating blue deck beacon
        cyl(THREE, ship, 0.09, 0.09, 0.16, 10, steelMat, 0, 1.18, 0.68, Math.PI / 2, 0, 0);
        const bGlow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), glowBlue);
        bGlow.position.set(0, 1.24, -0.10);
        ship.add(bGlow);
        beaconMesh.push(bGlow);
        lightMeshes.push(bGlow);
        // Radio whip mast
        cyl(THREE, ship, 0.02, 0.03, 0.76, 6, steelMat, -0.32, 1.40, -0.34);
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "fireboat") {
        const len = 5.4, beam = 1.92;
        ship.add(buildHull(THREE, len, beam, 0.56, bodyMat, 0.86));
        // Black rubber fendering strake & white pilothouse
        box(THREE, ship, beam * 0.94, 0.12, len * 0.80, darkHull, 0, 0.44, -0.06);
        box(THREE, ship, 1.28, 0.74, 1.72, canvasMat, 0, 0.90, 0.26);
        box(THREE, ship, 1.32, 0.26, 0.96, glassMat, 0, 1.06, 0.64);
        box(THREE, ship, 1.38, 0.10, 1.84, bodyMat, 0, 1.32, 0.26);
        // Brass hose funnel & masthead flashing red beacon
        cyl(THREE, ship, 0.22, 0.26, 0.78, 12, brassMat, 0, 1.38, -1.02);
        const fLamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), glowRed);
        fLamp.position.set(0, 1.56, 0.26);
        ship.add(fLamp);
        beaconMesh.push(fLamp);
        lightMeshes.push(fLamp);
        // Twin brass water monitors (bow + upper deck tower)
        for (const [mx, my, mz] of [[0, 0.78, 1.92], [-0.42, 1.42, 0.92], [0.42, 1.42, 0.92]]) {
            cyl(THREE, ship, 0.08, 0.10, 0.30, 8, brassMat, mx, my, mz);
            cyl(THREE, ship, 0.05, 0.07, 0.42, 8, brassMat, mx, my + 0.14, mz + 0.18, Math.PI / 2.6, 0, 0);
        }
        // Active water-jet plumes (visible during sailing/lit)
        for (const [jx, jy, jz, rotY] of [
            [0, 1.08, 2.75, 0],
            [-0.78, 1.56, 1.72, -0.34],
            [0.78, 1.56, 1.72, 0.34]
        ]) {
            const jet = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.85, 8), waterJetMat);
            jet.position.set(jx, jy, jz);
            jet.rotation.x = Math.PI / 2.3;
            jet.rotation.z = rotY;
            jet.visible = false;
            ship.add(jet);
            waterJets.push(jet);
        }
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "coastal-liner") {
        const len = 10.6, beam = 2.86;
        // Classic black hull with red boot-topping + white superstructure
        ship.add(buildHull(THREE, len, beam, 0.34, redBoot, 0.80));
        const upper = buildHull(THREE, len * 0.99, beam * 0.98, 0.76, darkHull, 0.80);
        upper.position.y = 0.32;
        ship.add(upper);
        // Stepped white passenger decks
        box(THREE, ship, beam * 0.84, 0.64, len * 0.66, accentMat, 0, 1.38, -0.20);
        box(THREE, ship, beam * 0.72, 0.56, len * 0.48, accentMat, 0, 1.98, -0.10);
        // Bridge front & dark teak promenade railings
        box(THREE, ship, beam * 0.78, 0.24, 0.92, glassMat, 0, 2.04, 1.94);
        // Single raked blue/gold funnel
        const funnel = new THREE.Group();
        funnel.position.set(0, 2.66, -0.52);
        funnel.rotation.x = -0.12;
        cyl(THREE, funnel, 0.44, 0.52, 1.38, 14, funnelBlue, 0, 0, 0);
        cyl(THREE, funnel, 0.46, 0.48, 0.24, 14, funnelBand, 0, 0.34, 0);
        cyl(THREE, funnel, 0.45, 0.45, 0.20, 14, darkHull, 0, 0.64, 0);
        ship.add(funnel);
        // Orange/white lifeboats on both sides
        for (const sx of [-1.24, 1.24]) {
            for (const lz of [-1.6, -0.2, 1.2]) {
                box(THREE, ship, 0.26, 0.20, 0.84, lifeboatMat, sx, 2.02, lz);
            }
        }
        // Lit porthole strips along both sides
        for (const sx of [-1, 1]) {
            const pStrip = box(THREE, ship, 0.14, 0.18, len * 0.56, glowWarm, sx * beam * 0.445, 1.48, -0.18);
            lightMeshes.push(pStrip);
            const pStrip2 = box(THREE, ship, 0.14, 0.16, len * 0.40, glowWarm, sx * beam * 0.385, 2.04, -0.10);
            lightMeshes.push(pStrip2);
        }
        // Funnel smoke puffs
        for (let i = 0; i < 3; i++) {
            const sp = new THREE.Mesh(new THREE.SphereGeometry(0.28 + i * 0.12, 8, 8), smokeMat);
            sp.position.set(0, 3.45 + i * 0.32, -0.78 - i * 0.52);
            sp.visible = false;
            ship.add(sp);
            smokePuffs.push(sp);
        }
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    } else if (k === "cruise-ship") {
        // Grand 1950s twin-funnel ocean cruise liner (10x3 tiles, unmistakable from warships)
        const len = 16.4, beam = 4.10;
        ship.add(buildHull(THREE, len, beam, 0.44, redBoot, 0.82));
        const whiteHull = buildHull(THREE, len * 0.99, beam * 0.98, 1.02, bodyMat, 0.82);
        whiteHull.position.y = 0.42;
        ship.add(whiteHull);
        // Navy sheer ribbon separating hull & stepped promenade decks
        box(THREE, ship, beam * 0.92, 0.18, len * 0.78, accentMat, 0, 1.44, -0.18);

        // Three grand stepped white superstructure decks + warm teak pool deck
        box(THREE, ship, beam * 0.86, 0.78, len * 0.72, bodyMat, 0, 1.88, -0.26);
        box(THREE, ship, beam * 0.76, 0.70, len * 0.58, bodyMat, 0, 2.60, -0.22);
        box(THREE, ship, beam * 0.64, 0.58, len * 0.40, bodyMat, 0, 3.24, 0.12);
        // Curved panoramic bridge wings
        box(THREE, ship, beam * 0.86, 0.32, 0.82, glassMat, 0, 3.26, 2.94);
        // Blue-teal stern swimming pool on aft sun deck
        box(THREE, ship, 1.65, 0.08, 2.10, m(THREE, "#47A8C8", 0.22, 0.18), 0, 2.98, -3.96);

        // Twin iconic raked cruise funnels (ocean blue & brass band, never naval grey)
        for (const fz of [1.20, -1.65]) {
            const funnel = new THREE.Group();
            funnel.position.set(0, 4.18, fz);
            funnel.rotation.x = -0.14;
            cyl(THREE, funnel, 0.58, 0.72, 1.84, 16, funnelBlue, 0, 0, 0);
            cyl(THREE, funnel, 0.61, 0.64, 0.30, 16, funnelBand, 0, 0.42, 0);
            cyl(THREE, funnel, 0.59, 0.59, 0.22, 16, accentMat, 0, 0.86, 0);
            ship.add(funnel);
        }

        // Twin rows of orange-and-white lifeboats along both boat decks
        for (const sx of [-1.84, 1.84]) {
            for (const lz of [-4.2, -2.8, -1.4, 0, 1.4, 2.8]) {
                box(THREE, ship, 0.34, 0.24, 0.98, lifeboatMat, sx, 2.52, lz);
            }
        }

        // Warm lit porthole & promenade glow rows (proud of deck sides for clear night read)
        for (const sx of [-1, 1]) {
            const g1 = box(THREE, ship, 0.18, 0.26, len * 0.64, glowWarm, sx * beam * 0.455, 1.90, -0.26);
            const g2 = box(THREE, ship, 0.18, 0.24, len * 0.50, glowWarm, sx * beam * 0.405, 2.62, -0.22);
            const g3 = box(THREE, ship, 0.18, 0.22, len * 0.32, glowWarm, sx * beam * 0.345, 3.26, 0.12);
            lightMeshes.push(g1, g2, g3);
        }
        // Mast + funnel smoke puffs
        cyl(THREE, ship, 0.04, 0.07, 1.45, 8, bodyMat, 0, 4.18, 3.45);
        for (let i = 0; i < 4; i++) {
            const sp = new THREE.Mesh(new THREE.SphereGeometry(0.36 + i * 0.14, 8, 8), smokeMat);
            sp.position.set(0, 5.20 + i * 0.36, 0.92 - i * 0.68);
            sp.visible = false;
            ship.add(sp);
            smokePuffs.push(sp);
        }
        wake = buildWake(THREE, len, beam);
        ship.add(wake);
    }

    const applyPose = (animation = "moored", frame = 0, totalFrames = 4) => {
        const phase = (frame / Math.max(1, totalFrames)) * Math.PI * 2;
        ship.position.set(0, 0, 0);
        ship.rotation.set(0, 0, 0);

        const isMoving = animation === "sailing" || animation === "lit";
        const isLit = animation === "lit";

        // Reset dynamic props
        if (wake) wake.visible = isMoving;
        if (raisedSail) raisedSail.visible = isMoving;
        if (furledSail) furledSail.visible = !isMoving;
        for (const j of waterJets) {
            j.visible = isMoving;
            if (isMoving) {
                const s = 0.88 + 0.18 * Math.sin(phase * 2);
                j.scale.set(1, s, 1);
            }
        }
        for (let i = 0; i < oars.length; i++) {
            const sx = i === 0 ? -1 : 1;
            oars[i].rotation.y = isMoving ? sx * Math.sin(phase) * 0.34 : 0;
        }
        for (const sp of smokePuffs) {
            sp.visible = isMoving;
            if (isMoving) {
                sp.scale.setScalar(0.85 + 0.25 * Math.sin(phase + sp.position.z));
            }
        }

        // Lights / beacons
        glowWarm.emissiveIntensity = isLit ? 1.85 : 0.0;
        glowBlue.emissiveIntensity = isLit ? 2.6 + Math.sin(phase) * 0.9 : (isMoving ? 1.8 : 0.0);
        glowRed.emissiveIntensity = isLit ? 2.6 + Math.cos(phase) * 0.9 : (isMoving ? 1.8 : 0.0);
        for (const lm of lightMeshes) {
            lm.visible = isLit || lm === beaconMesh[0] || k === "sailboat" || k === "police-boat" || k === "fireboat";
        }

        // Gentle pitch/roll underway
        if (isMoving) {
            ship.rotation.x = Math.sin(phase) * 0.018;
            ship.rotation.z = Math.cos(phase) * 0.022;
        }

        if (animation === "damaged") {
            ship.rotation.z = 0.14;
            ship.position.y = -0.08;
        } else if (animation === "sinking") {
            ship.rotation.z = 0.28;
            ship.rotation.x = -0.18;
            ship.position.y = -0.26;
        }
    };

    applyPose("moored", 0, 1);
    return { root, applyPose };
}
