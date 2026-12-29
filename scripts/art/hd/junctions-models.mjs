/**
 * GT10 — Three.js HD PBR models for the five capturable map junctions (GM07):
 *   - n-junction-rail (signal box, switch levers, converging tracks, loading ramp)
 *   - n-junction-port (concrete quay, twin harbour rail cranes, freight shed, bollards)
 *   - n-junction-dam (arched concrete hydroelectric dam, spillway water gates, turbine house)
 *   - n-junction-oil-terminal (twin storage tanks, manifold pipes, loading gantry, pump house)
 *   - n-junction-radio-station (brick transmitter hall, tall lattice mast, aviation beacon)
 *
 * Each junction includes a team-masked capture flag (`userData.team = true`)
 * so neutral renders plain stone/steel and captured shows the owner's banner.
 */

function m(THREE, color, roughness = 0.78, metalness = 0.14) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(THREE, p, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, team = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    if (team) mesh.userData.team = true;
    p.add(mesh);
    return mesh;
}

function cyl(THREE, p, rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, team = false) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    if (team) mesh.userData.team = true;
    p.add(mesh);
    return mesh;
}

function addCaptureFlag(THREE, parent, x, y, z, steelMat, flagMat, h = 3.2) {
    cyl(THREE, parent, 0.08, 0.12, h, 8, steelMat, x, y + h * 0.5, z);
    const pivot = new THREE.Group();
    pivot.position.set(x, y + h - 0.55, z);
    box(THREE, pivot, 1.55, 0.85, 0.08, flagMat, 0.78, 0, 0, 0, 0, 0, true);
    parent.add(pivot);
    return pivot;
}

export function buildJunctionAsset(THREE, _materials, spec) {
    const root = new THREE.Group();
    const intact = new THREE.Group();
    const ruin = new THREE.Group();
    root.add(intact, ruin);

    const concMat = m(THREE, "#8B8F8E", 0.90, 0.06);
    const darkConc = m(THREE, "#5D6160", 0.92, 0.08);
    const brickMat = m(THREE, "#8B5040", 0.86, 0.04);
    const steelMat = m(THREE, "#3B444E", 0.48, 0.70);
    const craneMat = m(THREE, "#385A78", 0.50, 0.52);
    const slateMat = m(THREE, "#464D54", 0.82, 0.08);
    const gravelMat = m(THREE, "#776E60", 0.94, 0.02);
    const woodMat = m(THREE, "#755537", 0.88, 0.04);
    const tankMat = m(THREE, "#C8C6BC", 0.52, 0.36);
    const pipeMat = m(THREE, "#B27A2C", 0.48, 0.55);
    const glassMat = m(THREE, "#3D627A", 0.25, 0.38);
    const flagMat = m(THREE, "#D8D4C8", 0.72, 0.04);
    const waterMat = m(THREE, "#2F6680", 0.22, 0.18);
    const foamMat = new THREE.MeshStandardMaterial({
        color: "#E8F6FC", emissive: "#9FD8F0", emissiveIntensity: 0.35, transparent: true, opacity: 0.82, roughness: 0.35
    });
    const glowMat = new THREE.MeshStandardMaterial({
        color: "#FFD268", emissive: "#FF9E1A", emissiveIntensity: 0, roughness: 0.35
    });
    const beaconRed = new THREE.MeshStandardMaterial({
        color: "#FF6B5C", emissive: "#E62E24", emissiveIntensity: 0, roughness: 0.30
    });
    const scorchMat = m(THREE, "#2A2422", 0.96, 0.04);

    let flagPivot = null;
    const animated = {};
    const k = spec.kind;

    if (k === "rail") {
        // 4x3 rail junction: gravel yard, converging twin tracks, timber sleepers, brick signal box, loading ramp
        box(THREE, intact, 10.6, 0.36, 7.6, gravelMat, 0, 0.18, 0);
        // Main track & diverging siding
        for (const tz of [-1.8, 0.0]) {
            box(THREE, intact, 10.2, 0.08, 0.14, steelMat, 0, 0.40, tz - 0.34);
            box(THREE, intact, 10.2, 0.08, 0.14, steelMat, 0, 0.40, tz + 0.34);
            for (let sx = -4.6; sx <= 4.6; sx += 0.92) {
                box(THREE, intact, 0.18, 0.06, 1.05, woodMat, sx, 0.38, tz);
            }
        }
        // Converging switch rails
        box(THREE, intact, 4.4, 0.09, 0.14, steelMat, 0, 0.41, -0.9, 0, 0.40, 0);
        // Raised concrete loading ramp
        box(THREE, intact, 4.8, 0.56, 2.0, concMat, -2.0, 0.62, 2.0);
        // Two-storey brick signal box
        box(THREE, intact, 2.4, 2.1, 1.8, brickMat, 2.4, 1.38, 1.7);
        box(THREE, intact, 2.52, 0.52, 1.92, glassMat, 2.4, 2.08, 1.7);
        box(THREE, intact, 2.7, 0.24, 2.1, slateMat, 2.4, 2.52, 1.7);
        // Signal semaphore gantry
        box(THREE, intact, 0.22, 2.8, 0.22, steelMat, -1.2, 1.76, -3.0);
        box(THREE, intact, 1.1, 0.22, 0.10, beaconRed, -0.65, 2.85, -3.0);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), glowMat);
        lamp.position.set(-1.2, 3.22, -3.0);
        intact.add(lamp);
        animated.lamp = lamp;
        flagPivot = addCaptureFlag(THREE, intact, 4.2, 0.36, 2.2, steelMat, flagMat, 3.5);
        // Ruin
        box(THREE, ruin, 10.4, 0.30, 7.4, scorchMat, 0, 0.15, 0);
        box(THREE, ruin, 2.6, 0.85, 2.0, brickMat, 2.3, 0.55, 1.6, 0.1, 0.2, 0.1);
        box(THREE, ruin, 3.2, 0.45, 1.6, darkConc, -2.0, 0.42, 1.8);
    } else if (k === "port") {
        // 5x3 port junction: water basin, heavy concrete quay, freight shed, bollards, twin harbour rail cranes
        box(THREE, intact, 12.6, 0.22, 3.2, waterMat, 0, 0.11, 2.4);
        box(THREE, intact, 12.6, 0.72, 4.8, concMat, 0, 0.36, -1.4);
        // Mooring bollards along quay lip
        for (const bx of [-5.0, -2.5, 0, 2.5, 5.0]) {
            cyl(THREE, intact, 0.16, 0.20, 0.46, 8, steelMat, bx, 0.94, 0.72);
        }
        // Freight shed
        box(THREE, intact, 5.4, 2.0, 2.6, brickMat, -2.6, 1.72, -2.2);
        box(THREE, intact, 5.7, 0.26, 2.9, slateMat, -2.6, 2.82, -2.2);
        box(THREE, intact, 1.5, 1.3, 0.12, steelMat, -2.6, 1.36, -0.88);
        // Twin harbour rail cranes
        const cranes = [];
        for (const cx of [1.8, 4.3]) {
            const c = new THREE.Group();
            c.position.set(cx, 0.72, -0.6);
            // Portal legs
            for (const lx of [-0.65, 0.65]) {
                for (const lz of [-0.65, 0.65]) box(THREE, c, 0.20, 1.85, 0.20, craneMat, lx, 0.92, lz);
            }
            const head = new THREE.Group();
            head.position.set(0, 1.95, 0);
            box(THREE, head, 1.45, 0.95, 1.45, craneMat, 0, 0.45, 0);
            box(THREE, head, 0.26, 0.26, 4.4, steelMat, 0, 1.65, 1.65, -0.45, 0, 0);
            c.add(head);
            cranes.push(head);
            intact.add(c);
        }
        animated.cranes = cranes;
        flagPivot = addCaptureFlag(THREE, intact, -5.6, 0.72, -0.8, steelMat, flagMat, 3.8);
        // Ruin
        box(THREE, ruin, 12.6, 0.22, 3.2, waterMat, 0, 0.11, 2.4);
        box(THREE, ruin, 12.4, 0.56, 4.6, scorchMat, 0, 0.28, -1.4);
        box(THREE, ruin, 4.8, 0.80, 2.2, brickMat, -2.5, 0.82, -2.1, 0.08, -0.1, 0.08);
    } else if (k === "dam") {
        // 5x2 hydroelectric dam: heavy concrete crest wall, buttresses, spillway water chutes, turbine house
        box(THREE, intact, 12.2, 0.26, 5.2, waterMat, 0, 0.13, 0.4);
        // Main concrete dam body
        box(THREE, intact, 12.0, 2.85, 1.95, concMat, 0, 1.42, -0.65);
        // Roadway crest & railings
        box(THREE, intact, 12.2, 0.28, 2.25, darkConc, 0, 2.92, -0.65);
        // Buttresses and spillway foam chutes
        const spills = [];
        for (const sx of [-4.2, -1.4, 1.4, 4.2]) {
            box(THREE, intact, 0.65, 2.5, 1.45, darkConc, sx, 1.25, 0.65);
        }
        for (const fx of [-2.8, 0, 2.8]) {
            const sp = box(THREE, intact, 1.85, 2.45, 0.30, foamMat, fx, 1.32, 0.55, 0.34, 0, 0);
            spills.push(sp);
        }
        animated.spills = spills;
        // Side turbine house
        box(THREE, intact, 2.8, 2.2, 2.2, brickMat, 4.8, 2.0, -1.2);
        box(THREE, intact, 3.0, 0.24, 2.4, slateMat, 4.8, 3.2, -1.2);
        flagPivot = addCaptureFlag(THREE, intact, -4.6, 3.06, -0.65, steelMat, flagMat, 3.0);
        // Ruin
        box(THREE, ruin, 12.2, 0.26, 5.2, waterMat, 0, 0.13, 0.4);
        box(THREE, ruin, 4.4, 1.9, 1.8, darkConc, -3.8, 0.95, -0.65);
        box(THREE, ruin, 4.4, 1.9, 1.8, darkConc, 3.8, 0.95, -0.65);
        box(THREE, ruin, 4.2, 0.4, 2.4, foamMat, 0, 0.30, 0.3);
    } else if (k === "oil-terminal") {
        // 4x3 oil terminal: concrete pad, twin cylindrical storage tanks, brass manifold pipes, loading gantry, pump house
        box(THREE, intact, 10.6, 0.40, 7.6, concMat, 0, 0.20, 0);
        // Twin storage tanks
        for (const tx of [-2.6, 0.9]) {
            cyl(THREE, intact, 1.65, 1.65, 2.45, 18, tankMat, tx, 1.62, -1.1);
            cyl(THREE, intact, 1.72, 1.72, 0.18, 18, steelMat, tx, 2.88, -1.1);
            cyl(THREE, intact, 1.68, 1.68, 0.22, 18, pipeMat, tx, 1.95, -1.1);
        }
        // Overhead manifold pipe connecting tanks to gantry
        cyl(THREE, intact, 0.18, 0.18, 6.2, 10, pipeMat, -0.2, 1.45, 1.0, 0, 0, Math.PI / 2);
        cyl(THREE, intact, 0.18, 0.18, 2.6, 10, pipeMat, 2.8, 1.45, 0.2, Math.PI / 2, 0, 0);
        // Loading gantry canopy + pump house
        box(THREE, intact, 4.2, 0.20, 1.8, steelMat, -1.6, 2.15, 2.0);
        for (const gx of [-3.3, 0.1]) box(THREE, intact, 0.18, 1.75, 0.18, steelMat, gx, 1.28, 2.0);
        box(THREE, intact, 2.2, 1.45, 1.9, brickMat, 3.3, 1.12, 1.8);
        box(THREE, intact, 2.4, 0.20, 2.1, slateMat, 3.3, 1.92, 1.8);
        const wLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), glowMat);
        wLight.position.set(3.3, 2.16, 1.8);
        intact.add(wLight);
        animated.lamp = wLight;
        flagPivot = addCaptureFlag(THREE, intact, -4.4, 0.40, 2.4, steelMat, flagMat, 3.6);
        // Ruin
        box(THREE, ruin, 10.6, 0.36, 7.6, scorchMat, 0, 0.18, 0);
        cyl(THREE, ruin, 1.5, 1.65, 0.85, 14, scorchMat, -2.5, 0.72, -1.1, 0.12, 0, 0.14);
        cyl(THREE, ruin, 1.4, 1.6, 0.70, 14, darkConc, 0.9, 0.65, -1.0, -0.1, 0, -0.12);
    } else if (k === "radio-station") {
        // 3x3 radio station: brick transmitter hall, tall lattice radio mast, guy cables, blinking red aviation beacon
        box(THREE, intact, 8.2, 0.38, 8.0, gravelMat, 0, 0.19, 0);
        box(THREE, intact, 4.2, 1.85, 2.8, brickMat, -1.2, 1.30, 1.6);
        box(THREE, intact, 4.5, 0.24, 3.1, slateMat, -1.2, 2.32, 1.6);
        box(THREE, intact, 3.2, 0.45, 0.14, glassMat, -1.2, 1.42, 3.01);
        // Tall tapered lattice steel radio mast
        const mx = 1.6, mz = -1.2;
        for (const [sx, sz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
            box(THREE, intact, 0.14, 5.8, 0.14, steelMat, mx + sx * 0.6, 3.2, mz + sz * 0.6, sz * 0.16, 0, -sx * 0.16);
        }
        for (const hy of [1.4, 2.8, 4.2, 5.4]) {
            const s = 1.15 - hy * 0.13;
            box(THREE, intact, s, 0.10, s, steelMat, mx, hy, mz);
        }
        // Dish / cross-dipole top
        cyl(THREE, intact, 0.06, 0.10, 1.4, 8, steelMat, mx, 6.45, mz);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), beaconRed);
        beacon.position.set(mx, 7.18, mz);
        intact.add(beacon);
        animated.beacon = beacon;
        flagPivot = addCaptureFlag(THREE, intact, -3.2, 0.38, -2.0, steelMat, flagMat, 3.6);
        // Ruin
        box(THREE, ruin, 8.2, 0.32, 8.0, scorchMat, 0, 0.16, 0);
        box(THREE, ruin, 3.8, 0.85, 2.5, brickMat, -1.1, 0.62, 1.5, 0.08, 0.1, 0.06);
        box(THREE, ruin, 0.30, 0.30, 4.6, steelMat, 1.2, 0.45, -0.4, 0, 0.5, 0);
    }

    const applyPose = (animation = "idle", frame = 0, totalFrames = 4) => {
        const phase = (frame / Math.max(1, totalFrames)) * Math.PI * 2;
        const isRuined = animation === "ruined";
        const isActive = animation === "active";
        intact.visible = !isRuined;
        ruin.visible = isRuined;

        if (flagPivot) {
            flagPivot.rotation.y = Math.sin(phase) * (isActive ? 0.32 : 0.14);
        }
        if (animated.cranes) {
            for (let i = 0; i < animated.cranes.length; i++) {
                animated.cranes[i].rotation.y = isActive ? Math.sin(phase + i * 1.4) * 0.45 : 0;
            }
        }
        if (animated.spills) {
            for (let i = 0; i < animated.spills.length; i++) {
                animated.spills[i].visible = isActive || animation === "idle";
                animated.spills[i].position.y = 1.32 + (isActive ? Math.sin(phase * 2 + i) * 0.08 : 0);
            }
        }
        glowMat.emissiveIntensity = isActive ? 2.4 : 0.8;
        beaconRed.emissiveIntensity = (isActive && frame % 2 === 0) || (animation === "idle" && frame === 0) ? 3.0 : 0.2;

        if (animation === "damaged") {
            intact.rotation.z = 0.025;
        } else {
            intact.rotation.z = 0;
        }
    };

    applyPose("idle", 0, 4);
    return { root, applyPose };
}
