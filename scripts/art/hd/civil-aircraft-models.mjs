/**
 * GV42 — Procedural 1947–1956 civil aircraft HD PBR models (13 types).
 * Realistic proportions, silver aluminium, riveted nacelles, struts, glass
 * canopies, spinning props/rotors, retractable landing gear, open doors,
 * warm cabin windows & nav lights in `lit`.
 *
 * ZERO team colour (`team: false`), ZERO red cross / red crescent
 * (medical aircraft use pale blue `#7CC4E8`), ZERO real airlines or makers.
 */

function mat(THREE, color, roughness = 0.42, metalness = 0.52, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addBox(THREE, p, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function addCyl(THREE, p, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function addProp(THREE, p, x, y, z, r, darkMat, props) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    addBox(THREE, g, r * 2, r * 0.16, 0.05, darkMat);
    addBox(THREE, g, r * 0.16, r * 2, 0.05, darkMat);
    p.add(g);
    props.push(g);
    return g;
}

function addRotor(THREE, p, x, y, z, r, darkMat, rotors, blades = 2) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    addCyl(THREE, g, 0.12, 0.14, 0.18, 8, darkMat, 0, -0.04, 0);
    for (let i = 0; i < blades; i++) {
        addBox(THREE, g, r * 2, 0.045, 0.16, darkMat, 0, 0.04, 0, 0, (i / blades) * Math.PI, 0);
    }
    p.add(g);
    rotors.push(g);
    return g;
}

function addWheelGear(THREE, gearGrp, x, y, z, r, darkMat) {
    addCyl(THREE, gearGrp, 0.045, 0.045, 0.42, 6, darkMat, x, y + 0.21, z);
    addCyl(THREE, gearGrp, r, r, 0.10, 10, darkMat, x, y, z, 0, 0, Math.PI / 2);
}

function addNavLights(THREE, litGrp, spanX, y, z) {
    const amber = mat(THREE, "#FFCE68", 0.2, 0.1, 0xffaa28, 1.9);
    const blue = mat(THREE, "#7CC4E8", 0.2, 0.1, 0x3b9ee8, 1.8);
    addBox(THREE, litGrp, 0.16, 0.12, 0.16, amber, -spanX, y, z);
    addBox(THREE, litGrp, 0.16, 0.12, 0.16, blue, spanX, y, z);
}

export function buildCivilAircraft(THREE, _materials, spec) {
    const root = new THREE.Group();
    const airframe = new THREE.Group();
    root.add(airframe);
    const gearGrp = new THREE.Group();
    airframe.add(gearGrp);
    const doorGrp = new THREE.Group();
    airframe.add(doorGrp);
    const litGrp = new THREE.Group();
    airframe.add(litGrp);
    const flyingFxGrp = new THREE.Group();
    airframe.add(flyingFxGrp);

    const props = [];
    const rotors = [];

    const body = mat(THREE, spec.body, 0.34, 0.62);
    const accent = mat(THREE, spec.accent, 0.46, 0.36);
    const glass = mat(THREE, "#2B3C4A", 0.18, 0.65);
    const dark = mat(THREE, "#262A30", 0.72, 0.40);
    const steel = mat(THREE, "#7C848C", 0.38, 0.72);
    const cream = mat(THREE, "#EEE9DC", 0.85, 0.08);
    const winLit = mat(THREE, "#FFD06A", 0.20, 0.05, 0xffaa28, 2.0);
    const sprayMat = mat(THREE, "#E6E8DE", 0.90, 0.02);
    const k = spec.kind;

    if (k === "passenger-jet") {
        // Early 1952 jet airliner: silver fuselage, swept wings, 4 wing-root intakes, round windows
        addCyl(THREE, airframe, 0.46, 0.50, 5.8, 14, body, 0, 1.05, 0, Math.PI / 2, 0, 0);
        addCyl(THREE, airframe, 0.14, 0.46, 1.2, 12, body, 0, 1.05, -3.5, Math.PI / 2, 0, 0);
        addCyl(THREE, airframe, 0.50, 0.12, 1.35, 12, body, 0, 1.05, 3.55, Math.PI / 2, 0, 0);
        addBox(THREE, airframe, 1.04, 0.18, 5.4, accent, 0, 1.05, 0);
        // Swept wings + 4 embedded wing-root jet intakes
        addBox(THREE, airframe, 3.4, 0.12, 1.32, body, -1.78, 0.92, 0.18, 0, 0.28, 0);
        addBox(THREE, airframe, 3.4, 0.12, 1.32, body, 1.78, 0.92, 0.18, 0, -0.28, 0);
        for (const ex of [-0.72, -1.18, 0.72, 1.18]) {
            addCyl(THREE, airframe, 0.16, 0.18, 1.12, 10, steel, ex, 0.92, -0.05, Math.PI / 2, 0, 0);
        }
        // Tail fin & horizontal stabilizers
        addBox(THREE, airframe, 0.12, 1.38, 1.12, accent, 0, 1.72, 3.15, -0.28, 0, 0);
        addBox(THREE, airframe, 2.35, 0.10, 0.72, body, 0, 1.22, 3.25);
        addBox(THREE, airframe, 0.56, 0.22, 0.34, glass, 0, 1.32, -2.75);
        // Warm glowing passenger windows in `lit`
        for (const wz of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) {
            addBox(THREE, litGrp, 1.04, 0.16, 0.22, winLit, 0, 1.14, wz);
        }
        addNavLights(THREE, litGrp, 3.45, 0.96, 0.65);
        // Open passenger door & mobile step in `doors-open`
        addBox(THREE, doorGrp, 0.10, 0.56, 0.38, winLit, -0.52, 1.08, -1.92);
        addBox(THREE, doorGrp, 0.54, 0.52, 0.34, steel, -0.82, 0.42, -1.92, 0, 0, 0.55);
        addWheelGear(THREE, gearGrp, 0, 0.30, -2.55, 0.16, dark);
        addWheelGear(THREE, gearGrp, -1.10, 0.30, 0.25, 0.19, dark);
        addWheelGear(THREE, gearGrp, 1.10, 0.30, 0.25, 0.19, dark);
    } else if (k === "prop-airliner") {
        // 4-engine silver propeller airliner (DC-6 style)
        addCyl(THREE, airframe, 0.48, 0.48, 5.6, 14, body, 0, 1.08, 0, Math.PI / 2, 0, 0);
        addCyl(THREE, airframe, 0.18, 0.48, 0.95, 12, body, 0, 1.08, -3.25, Math.PI / 2, 0, 0);
        addCyl(THREE, airframe, 0.48, 0.12, 1.35, 12, body, 0, 1.08, 3.45, Math.PI / 2, 0, 0);
        addBox(THREE, airframe, 1.00, 0.18, 5.2, accent, 0, 1.08, 0);
        addBox(THREE, airframe, 7.6, 0.13, 1.24, body, 0, 0.94, -0.15);
        for (const ex of [-2.35, -1.15, 1.15, 2.35]) {
            addCyl(THREE, airframe, 0.18, 0.20, 1.15, 10, steel, ex, 0.96, -0.45, Math.PI / 2, 0, 0);
            addProp(THREE, airframe, ex, 0.96, -1.06, 0.52, dark, props);
        }
        addBox(THREE, airframe, 0.12, 1.48, 1.05, accent, 0, 1.78, 3.25);
        addBox(THREE, airframe, 2.65, 0.10, 0.68, body, 0, 1.18, 3.30);
        addBox(THREE, airframe, 0.56, 0.22, 0.34, glass, 0, 1.34, -2.65);
        for (const wz of [-1.6, -1.0, -0.4, 0.2, 0.8, 1.4, 2.0]) {
            addBox(THREE, litGrp, 1.02, 0.16, 0.22, winLit, 0, 1.16, wz);
        }
        addNavLights(THREE, litGrp, 3.78, 0.98, -0.15);
        addBox(THREE, doorGrp, 0.10, 0.56, 0.36, winLit, -0.50, 1.08, 1.85);
        addWheelGear(THREE, gearGrp, 0, 0.30, -2.45, 0.16, dark);
        addWheelGear(THREE, gearGrp, -1.15, 0.30, -0.05, 0.20, dark);
        addWheelGear(THREE, gearGrp, 1.15, 0.30, -0.05, 0.20, dark);
    } else if (k === "small-airliner" || k === "mail-cargo") {
        // 2-engine tailwheel airliner / cargo plane (DC-3 style)
        addCyl(THREE, airframe, 0.42, 0.42, 4.4, 12, body, 0, 0.98, 0, Math.PI / 2, 0, 0);
        addCyl(THREE, airframe, 0.16, 0.42, 0.80, 10, body, 0, 0.98, -2.58, Math.PI / 2, 0, 0);
        addCyl(THREE, airframe, 0.42, 0.10, 1.15, 10, body, 0, 0.98, 2.75, Math.PI / 2, 0, 0);
        addBox(THREE, airframe, 0.88, 0.16, 4.2, accent, 0, 0.98, 0);
        addBox(THREE, airframe, 5.8, 0.11, 1.06, body, 0, 0.84, -0.15);
        for (const ex of [-1.25, 1.25]) {
            addCyl(THREE, airframe, 0.18, 0.19, 1.02, 10, steel, ex, 0.86, -0.35, Math.PI / 2, 0, 0);
            addProp(THREE, airframe, ex, 0.86, -0.90, 0.48, dark, props);
        }
        addBox(THREE, airframe, 0.10, 1.15, 0.86, accent, 0, 1.54, 2.55);
        addBox(THREE, airframe, 2.05, 0.09, 0.56, body, 0, 1.06, 2.60);
        addBox(THREE, airframe, 0.48, 0.20, 0.30, glass, 0, 1.20, -2.05);
        for (const wz of [-1.1, -0.4, 0.3, 1.0, 1.7]) {
            addBox(THREE, litGrp, 0.90, 0.14, 0.20, winLit, 0, 1.08, wz);
        }
        addNavLights(THREE, litGrp, 2.88, 0.88, -0.15);
        // Wide cargo/passenger door in `doors-open`
        const dw = k === "mail-cargo" ? 0.84 : 0.40;
        addBox(THREE, doorGrp, 0.10, 0.52, dw, winLit, -0.44, 0.98, 1.25);
        addBox(THREE, doorGrp, 0.42, 0.08, dw, accent, -0.68, 0.72, 1.25);
        addWheelGear(THREE, gearGrp, -1.05, 0.26, -0.10, 0.18, dark);
        addWheelGear(THREE, gearGrp, 1.05, 0.26, -0.10, 0.18, dark);
        addWheelGear(THREE, gearGrp, 0, 0.24, 2.35, 0.10, dark);
    } else if (k === "flying-boat") {
        // 4-engine stepped-hull flying boat with high wing & tip floats
        addBox(THREE, airframe, 1.05, 0.88, 5.8, body, 0, 0.74, 0);
        addBox(THREE, airframe, 1.12, 0.24, 5.9, accent, 0, 0.44, 0);
        addCyl(THREE, airframe, 0.18, 0.52, 0.95, 10, body, 0, 0.76, -3.35, Math.PI / 2, 0, 0);
        addBox(THREE, airframe, 7.6, 0.14, 1.22, body, 0, 1.38, -0.10);
        // Wingtip floats
        for (const fx of [-3.35, 3.35]) {
            addBox(THREE, airframe, 0.10, 0.56, 0.10, steel, fx, 1.06, -0.10);
            addCyl(THREE, airframe, 0.16, 0.16, 1.12, 8, body, fx, 0.72, -0.10, Math.PI / 2, 0, 0);
        }
        for (const ex of [-2.25, -1.10, 1.10, 2.25]) {
            addCyl(THREE, airframe, 0.18, 0.20, 1.10, 10, steel, ex, 1.40, -0.40, Math.PI / 2, 0, 0);
            addProp(THREE, airframe, ex, 1.40, -0.98, 0.50, dark, props);
        }
        addBox(THREE, airframe, 0.14, 1.52, 1.08, accent, 0, 1.88, 2.85);
        addBox(THREE, airframe, 2.55, 0.10, 0.68, body, 0, 1.34, 2.88);
        addBox(THREE, airframe, 0.62, 0.22, 0.34, glass, 0, 1.24, -2.35);
        for (const wz of [-1.2, -0.5, 0.2, 0.9, 1.6]) {
            addBox(THREE, litGrp, 1.08, 0.16, 0.22, winLit, 0, 0.92, wz);
        }
        addNavLights(THREE, litGrp, 3.78, 1.42, -0.10);
        addBox(THREE, doorGrp, 0.10, 0.54, 0.44, winLit, -0.54, 0.88, 1.55);
    } else if (k === "crop-duster") {
        // Yellow biplane with struts & under-wing spray mist in `flying`
        addCyl(THREE, airframe, 0.30, 0.20, 3.4, 10, body, 0, 0.82, 0, Math.PI / 2, 0, 0);
        addBox(THREE, airframe, 4.4, 0.08, 0.72, body, 0, 0.72, -0.22);
        addBox(THREE, airframe, 4.4, 0.08, 0.72, body, 0, 1.36, -0.32);
        for (const sx of [-1.45, 1.45]) {
            addBox(THREE, airframe, 0.06, 0.64, 0.06, dark, sx, 1.04, -0.26);
        }
        addProp(THREE, airframe, 0, 0.82, -1.75, 0.58, dark, props);
        addBox(THREE, airframe, 0.08, 0.78, 0.62, accent, 0, 1.20, 1.56);
        addBox(THREE, airframe, 1.55, 0.07, 0.42, body, 0, 0.88, 1.58);
        // Spray bar + dust mist cloud in `flying`
        addBox(THREE, airframe, 3.8, 0.04, 0.04, steel, 0, 0.64, 0.04);
        for (const mx of [-1.4, -0.6, 0.6, 1.4]) {
            addCyl(THREE, flyingFxGrp, 0.18, 0.26, 0.92, 6, sprayMat, mx, 0.62, 0.78, Math.PI / 2, 0, 0);
        }
        addNavLights(THREE, litGrp, 2.20, 1.38, -0.32);
        addWheelGear(THREE, gearGrp, -0.64, 0.24, -0.45, 0.18, dark);
        addWheelGear(THREE, gearGrp, 0.64, 0.24, -0.45, 0.18, dark);
    } else if (k === "sports-plane" || k === "air-ambulance" || k === "banner-plane") {
        // High-wing light utility/club plane; ambulance uses white + pale blue `#7CC4E8` (ZERO red cross/crescent!)
        const fLen = k === "air-ambulance" ? 3.8 : 3.2;
        const wSpan = k === "air-ambulance" ? 5.0 : 4.4;
        addBox(THREE, airframe, 0.66, 0.68, fLen, body, 0, 0.86, 0);
        addBox(THREE, airframe, 0.70, 0.16, fLen + 0.02, accent, 0, 0.82, 0);
        addBox(THREE, airframe, wSpan, 0.09, 0.82, body, 0, 1.24, -0.18);
        addProp(THREE, airframe, 0, 0.86, -fLen * 0.5 - 0.08, 0.52, dark, props);
        addBox(THREE, airframe, 0.09, 0.86, 0.66, accent, 0, 1.30, fLen * 0.45);
        addBox(THREE, airframe, 1.65, 0.08, 0.44, body, 0, 0.98, fLen * 0.45);
        addBox(THREE, airframe, 0.54, 0.26, 0.28, glass, 0, 1.04, -fLen * 0.34);
        if (k === "air-ambulance") {
            // Pale blue beacon on roof (NO red cross/crescent!)
            const blueLamp = mat(THREE, "#7CC4E8", 0.22, 0.1, 0x3b9ee8, 1.8);
            addCyl(THREE, airframe, 0.11, 0.12, 0.16, 8, blueLamp, 0, 1.38, -0.25);
            addBox(THREE, doorGrp, 0.08, 0.48, 0.56, winLit, -0.35, 0.86, 0.28);
            addBox(THREE, doorGrp, 0.58, 0.08, 0.26, cream, -0.78, 0.52, 0.28);
        }
        if (k === "banner-plane") {
            // Tow cable + neutral cream cloth banner shown behind tail in `flying`
            addCyl(THREE, flyingFxGrp, 0.015, 0.015, 1.15, 4, dark, 0, 0.90, 2.25, Math.PI / 2, 0, 0);
            addBox(THREE, flyingFxGrp, 0.06, 0.54, 1.65, cream, 0, 0.90, 3.65);
            addBox(THREE, flyingFxGrp, 0.08, 0.12, 1.65, accent, 0, 1.12, 3.65);
        }
        addNavLights(THREE, litGrp, wSpan * 0.5, 1.26, -0.18);
        addWheelGear(THREE, gearGrp, -0.62, 0.22, -0.32, 0.16, dark);
        addWheelGear(THREE, gearGrp, 0.62, 0.22, -0.32, 0.16, dark);
    } else if (k === "rescue-heli" || k === "city-heli") {
        // Bell 47 style bubble helicopter: rescue uses white + pale blue `#7CC4E8` + skid stretchers (ZERO red cross/crescent!)
        const isRescue = k === "rescue-heli";
        addBox(THREE, airframe, 0.86, 0.78, 1.15, body, 0, 0.92, -0.45);
        addBox(THREE, airframe, 0.88, 0.64, 0.74, glass, 0, 0.96, -0.96);
        addBox(THREE, airframe, 0.90, 0.16, 1.16, accent, 0, 0.72, -0.45);
        // Open lattice tail boom
        addBox(THREE, airframe, 0.16, 0.16, 2.75, body, 0, 0.96, 1.48);
        addBox(THREE, airframe, 0.08, 0.62, 0.26, accent, 0, 1.18, 2.78);
        // Skids (always visible)
        for (const sx of [-0.62, 0.62]) {
            addCyl(THREE, airframe, 0.045, 0.045, 2.15, 6, steel, sx, 0.28, -0.45, Math.PI / 2, 0, 0);
            addBox(THREE, airframe, 0.06, 0.42, 0.06, steel, sx, 0.48, -0.82);
            addBox(THREE, airframe, 0.06, 0.42, 0.06, steel, sx, 0.48, -0.05);
            if (isRescue) {
                // External stretcher pods on skids (pale blue blanket, NO red cross)
                addBox(THREE, airframe, 0.34, 0.14, 1.28, cream, sx * 1.18, 0.42, -0.42);
                addBox(THREE, airframe, 0.36, 0.08, 0.92, accent, sx * 1.18, 0.49, -0.42);
            }
        }
        addRotor(THREE, airframe, 0, 1.56, -0.45, 2.25, dark, rotors, 2);
        const tailRotor = addRotor(THREE, airframe, 0.16, 1.16, 2.78, 0.45, dark, rotors, 2);
        tailRotor.rotation.z = Math.PI / 2;
        if (!isRescue) {
            // Searchlight under nose for city/traffic heli
            addCyl(THREE, litGrp, 0.12, 0.12, 0.18, 8, winLit, 0, 0.56, -1.05, Math.PI / 2, 0, 0);
        } else {
            addCyl(THREE, litGrp, 0.10, 0.10, 0.16, 8, accent, 0, 1.38, -0.45);
        }
        addBox(THREE, doorGrp, 0.08, 0.48, 0.44, winLit, -0.46, 0.92, -0.35);
    } else if (k === "weather-balloon") {
        // Cream meteorological balloon with dangling radiosonde instrument box
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12), body);
        sphere.position.set(0, 1.85, 0);
        airframe.add(sphere);
        addCyl(THREE, airframe, 0.02, 0.02, 0.72, 4, dark, 0, 0.68, 0);
        addBox(THREE, airframe, 0.34, 0.28, 0.34, accent, 0, 0.28, 0);
        addCyl(THREE, litGrp, 0.08, 0.08, 0.10, 6, winLit, 0, 0.46, 0);
    } else if (k === "small-airship") {
        // Silver-cream non-rigid advertising blimp with tail fins & slung gondola
        const hull = new THREE.Mesh(new THREE.SphereGeometry(1.0, 18, 12), body);
        hull.scale.set(1.02, 0.96, 2.75);
        hull.position.set(0, 1.55, 0);
        airframe.add(hull);
        addBox(THREE, airframe, 2.06, 0.24, 2.6, accent, 0, 1.55, -0.2);
        // Cruciform tail fins
        addBox(THREE, airframe, 2.15, 0.08, 1.05, accent, 0, 1.55, 2.15);
        addBox(THREE, airframe, 0.08, 2.05, 1.05, accent, 0, 1.55, 2.15);
        // Slung gondola cabin
        addBox(THREE, airframe, 0.56, 0.46, 1.38, accent, 0, 0.48, -0.35);
        addBox(THREE, airframe, 0.58, 0.20, 0.88, glass, 0, 0.54, -0.45);
        addBox(THREE, litGrp, 0.60, 0.18, 0.82, winLit, 0, 0.54, -0.45);
        addNavLights(THREE, litGrp, 1.06, 1.55, 2.15);
    }

    const origMats = [];
    airframe.traverse((o) => { if (o.isMesh) origMats.push([o, o.material]); });
    const burntMat = mat(THREE, "#242220", 0.98, 0.08);
    const dmgMat = mat(THREE, "#4B4642", 0.85, 0.18);

    const applyPose = (anim = "parked", frameIdx = 0, totalFrames = 4) => {
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        airframe.position.set(0, 0, 0);
        airframe.rotation.set(0, 0, 0);
        for (const [m, orig] of origMats) {
            m.material = anim === "wreck" ? burntMat : anim === "damaged" ? dmgMat : orig;
        }
        gearGrp.visible = anim !== "flying" && anim !== "wreck";
        doorGrp.visible = anim === "doors-open";
        litGrp.visible = anim === "lit" || anim === "flying";
        flyingFxGrp.visible = anim === "flying";

        const spin = anim === "flying" || anim === "rolling";
        for (const pr of props) pr.rotation.z = spin ? phase * 2.5 : 0.4;
        for (const rt of rotors) rt.rotation.y = spin ? phase * 2.5 : 0.2;

        if (anim === "flying") {
            airframe.position.y = 0.22 + Math.sin(phase) * 0.06;
        } else if (anim === "rolling") {
            airframe.position.y = Math.abs(Math.sin(phase * 2)) * 0.03;
        } else if (anim === "damaged") {
            airframe.rotation.z = 0.10;
            airframe.position.y = -0.05;
        } else if (anim === "wreck") {
            airframe.rotation.z = 0.22;
            airframe.rotation.x = 0.12;
            airframe.position.y = -0.22;
        }
    };

    applyPose("parked", 0, 4);
    return { root, applyPose };
}
