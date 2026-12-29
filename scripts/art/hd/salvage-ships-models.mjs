/**
 * GV62 — Three.js HD PBR models for:
 *   - a-salvage-barge (UNCC lifting barge with big pivoting jib crane)
 *   - b-salvage-tug (NALF old salvage tug with divers, pump and cutting saws)
 *   - c-salvage-pontoon (GEC twin-hull pontoon with lifting bags and winches)
 *   - n-salvage-diver (brass helmet, weighted suit, air hose & bubbles)
 *   - n-salvage-wreck-steps (three stages of clearing a sunken hull)
 *   - n-salvage-charge-blast (underwater demolition plume & shock ring)
 *   - n-salvage-buoy (red/white channel buoy, lit & dark)
 *
 * Strictly 1947–1956 realistic style; meshes marked `userData.team = true`
 * receive the faction paint mask in `sheet.team.png`.
 */

function m(THREE, color, roughness = 0.65, metalness = 0.18) {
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

function buildWake(THREE, len, beam) {
    const g = new THREE.Group();
    const foam = new THREE.MeshStandardMaterial({
        color: "#E8F4FA", emissive: "#B2D8EB", emissiveIntensity: 0.22,
        transparent: true, opacity: 0.62, roughness: 0.5
    });
    box(THREE, g, beam * 0.10, 0.03, len * 0.52, foam, beam * 0.44, 0.015, len * 0.08, 0, -0.24, 0);
    box(THREE, g, beam * 0.10, 0.03, len * 0.52, foam, -beam * 0.44, 0.015, len * 0.08, 0, 0.24, 0);
    g.visible = false;
    return g;
}

function buildTowLine(THREE, zStart) {
    const g = new THREE.Group();
    const ropeMat = m(THREE, "#8A7652", 0.9, 0.05);
    box(THREE, g, 0.10, 0.06, 2.2, ropeMat, 0, 0.30, zStart - 1.1);
    g.visible = false;
    return g;
}

export function buildSalvageAsset(THREE, _materials, spec) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const hullMat = m(THREE, spec.body, 0.62, 0.22);
    const accentMat = m(THREE, spec.accent, 0.55, 0.28);
    const steelMat = m(THREE, "#3E464F", 0.48, 0.68);
    const rustMat = m(THREE, "#6D412C", 0.88, 0.18);
    const deckMat = m(THREE, "#7B6349", 0.82, 0.06);
    const brassMat = m(THREE, "#C89B3C", 0.36, 0.78);
    const glassMat = m(THREE, "#2B4659", 0.22, 0.44);
    const rubberMat = m(THREE, "#22262A", 0.92, 0.05);
    const bagMat = m(THREE, "#E07A2C", 0.68, 0.05);
    const teamMat = m(THREE, spec.team ? "#C9C5BA" : spec.accent, 0.55, 0.14);

    const glowAmber = new THREE.MeshStandardMaterial({
        color: "#FFD26A", emissive: "#FFA21A", emissiveIntensity: 0, roughness: 0.35
    });
    const waterMat = new THREE.MeshStandardMaterial({
        color: "#ECF7FD", emissive: "#A4D9F4", emissiveIntensity: 0.45,
        transparent: true, opacity: 0.82, roughness: 0.25
    });

    let wake = null;
    let towLine = null;
    let cranePivot = null;
    let hookGroup = null;
    let bubbles = [];
    let wreckSteps = [];
    let blastParts = null;
    let buoyLamp = null;
    let sparkMesh = null;

    const k = spec.kind;

    if (k === "salvage-barge") {
        // UNCC 4x2 lifting barge with big pivoting jib crane & counterweights
        const len = 8.4, beam = 3.5;
        box(THREE, body, beam, 0.78, len, hullMat, 0, 0.39, 0);
        // Team stripes along hull sides & deck house
        box(THREE, body, beam + 0.10, 0.22, 3.6, teamMat, 0, 0.52, -0.4, 0, 0, 0, true);
        box(THREE, body, beam * 0.86, 0.08, len * 0.90, deckMat, 0, 0.82, 0);
        // Rear wheelhouse & counterweight block
        box(THREE, body, 2.5, 1.05, 1.9, accentMat, 0, 1.34, -2.5);
        box(THREE, body, 2.56, 0.28, 0.8, glassMat, 0, 1.56, -1.75);
        box(THREE, body, 2.2, 0.20, 1.5, teamMat, 0, 1.94, -2.5, 0, 0, 0, true);
        // Big pivoting lattice jib crane
        cranePivot = new THREE.Group();
        cranePivot.position.set(0, 0.86, 0.9);
        cyl(THREE, cranePivot, 0.82, 0.96, 0.85, 12, steelMat, 0, 0.42, 0);
        box(THREE, cranePivot, 1.6, 0.90, 2.0, accentMat, 0, 1.05, -0.4, 0, 0, 0, true);
        // Twin angled jib beams
        box(THREE, cranePivot, 0.20, 0.22, 4.8, steelMat, -0.34, 2.65, 1.75, -0.58, 0, 0);
        box(THREE, cranePivot, 0.20, 0.22, 4.8, steelMat, 0.34, 2.65, 1.75, -0.58, 0, 0);
        // Cross braces
        for (let i = 0; i < 4; i++) {
            const t = i / 3;
            box(THREE, cranePivot, 0.84, 0.10, 0.10, steelMat, 0, 1.6 + t * 2.2, 0.2 + t * 2.9);
        }
        hookGroup = new THREE.Group();
        hookGroup.position.set(0, 3.8, 3.55);
        box(THREE, hookGroup, 0.08, 1.9, 0.08, steelMat, 0, -0.95, 0);
        box(THREE, hookGroup, 0.36, 0.30, 0.36, brassMat, 0, -1.95, 0);
        cranePivot.add(hookGroup);
        body.add(cranePivot);
        // Rubber side fenders
        for (const sx of [-beam * 0.52, beam * 0.52]) {
            for (const fz of [-2.8, -0.9, 1.0, 2.8]) box(THREE, body, 0.18, 0.38, 0.52, rubberMat, sx, 0.42, fz);
        }
        wake = buildWake(THREE, len, beam);
        towLine = buildTowLine(THREE, -len * 0.5);
        body.add(wake, towLine);
    } else if (k === "salvage-tug") {
        // NALF old tug with divers, pump manifold, cutting rigs & tyre fenders
        const len = 7.8, beam = 3.2;
        box(THREE, body, beam, 0.72, len, hullMat, 0, 0.36, 0);
        // Tapered bow push-knees
        box(THREE, body, beam * 0.78, 0.82, 1.2, hullMat, 0, 0.41, len * 0.48);
        for (const kx of [-0.7, 0.7]) box(THREE, body, 0.34, 0.84, 0.36, rubberMat, kx, 0.46, len * 0.54);
        // Team stripe on hull & funnel band
        box(THREE, body, beam + 0.10, 0.24, 3.0, teamMat, 0, 0.52, 0.3, 0, 0, 0, true);
        box(THREE, body, beam * 0.86, 0.08, len * 0.88, deckMat, 0, 0.76, -0.1);
        // Weathered bridge + raked tug funnel
        box(THREE, body, 2.0, 1.15, 2.2, rustMat, 0, 1.32, 0.9);
        box(THREE, body, 2.08, 0.28, 0.95, glassMat, 0, 1.60, 1.50);
        cyl(THREE, body, 0.40, 0.46, 1.55, 12, accentMat, 0, 2.05, -0.55, -0.10, 0, 0);
        cyl(THREE, body, 0.43, 0.45, 0.28, 12, teamMat, 0, 2.28, -0.58, -0.10, 0, 0, true);
        // Stern dive platform, pump manifold & brass cutting rig
        box(THREE, body, 2.5, 0.22, 1.4, steelMat, 0, 0.86, -2.9);
        cyl(THREE, body, 0.28, 0.28, 0.65, 10, brassMat, -0.75, 1.18, -2.1);
        box(THREE, body, 0.85, 0.52, 0.70, steelMat, 0.65, 1.10, -2.1);
        sparkMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), glowAmber);
        sparkMesh.position.set(0, 0.96, -3.55);
        sparkMesh.visible = false;
        body.add(sparkMesh);
        // Tyre fenders
        for (const sx of [-beam * 0.52, beam * 0.52]) {
            for (const fz of [-2.4, -0.8, 0.8, 2.4]) cyl(THREE, body, 0.24, 0.24, 0.16, 10, rubberMat, sx, 0.42, fz, 0, 0, Math.PI / 2);
        }
        wake = buildWake(THREE, len, beam);
        towLine = buildTowLine(THREE, -len * 0.5);
        body.add(wake, towLine);
    } else if (k === "salvage-pontoon") {
        // GEC twin-hull pontoon with inflatable lifting bags & winches
        const len = 8.4, beam = 3.8;
        // Twin white/steel catamaran hulls
        for (const sx of [-1.25, 1.25]) {
            box(THREE, body, 1.12, 0.72, len, hullMat, sx, 0.36, 0);
            box(THREE, body, 1.18, 0.20, 4.2, teamMat, sx, 0.54, 0, 0, 0, 0, true);
        }
        // Overhead steel gantry cross-bridge spanning the open lifting well
        for (const gz of [-2.1, 2.1]) {
            box(THREE, body, beam + 0.1, 0.30, 0.56, steelMat, 0, 1.85, gz);
            for (const sx of [-1.35, 1.35]) box(THREE, body, 0.32, 1.35, 0.34, steelMat, sx, 1.22, gz);
        }
        // Control cabin on port gantry
        box(THREE, body, 1.10, 0.78, 1.65, hullMat, -1.25, 2.38, -2.1);
        box(THREE, body, 1.16, 0.24, 0.78, glassMat, -1.25, 2.50, -1.65);
        box(THREE, body, 1.14, 0.14, 1.68, teamMat, -1.25, 2.82, -2.1, 0, 0, 0, true);
        // Orange inflatable lifting bags slung across the twin-hull well
        cranePivot = new THREE.Group();
        for (const bz of [-1.05, 0, 1.05]) {
            cyl(THREE, cranePivot, 0.34, 0.34, 1.8, 10, bagMat, 0, 0.62, bz, 0, 0, Math.PI / 2);
        }
        body.add(cranePivot);
        // Brass twin winches
        for (const wz of [-2.1, 2.1]) {
            cyl(THREE, body, 0.24, 0.24, 0.90, 10, brassMat, 0.8, 2.12, wz, 0, 0, Math.PI / 2);
        }
        wake = buildWake(THREE, len, beam);
        towLine = buildTowLine(THREE, -len * 0.5);
        body.add(wake, towLine);
    } else if (k === "diver") {
        // Hard-hat salvage diver with brass helmet, weighted boots, hose & rising bubbles
        box(THREE, body, 0.44, 0.18, 0.30, steelMat, -0.18, 0.10, 0.05);
        box(THREE, body, 0.44, 0.18, 0.30, steelMat, 0.18, 0.10, -0.05);
        cyl(THREE, body, 0.28, 0.32, 0.85, 10, hullMat, 0, 0.62, 0);
        // Weighted chest plate & brass helmet with glass viewport
        box(THREE, body, 0.56, 0.30, 0.42, accentMat, 0, 0.94, 0);
        const helm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), brassMat);
        helm.position.set(0, 1.24, 0);
        body.add(helm);
        box(THREE, body, 0.24, 0.18, 0.12, glassMat, 0, 1.24, 0.24);
        // Trailing air hose
        box(THREE, body, 0.06, 0.85, 0.06, rubberMat, -0.22, 1.50, -0.20, -0.25, 0, 0.2);
        // Rising bubbles
        for (let i = 0; i < 3; i++) {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.08 + i * 0.03, 8, 8), waterMat);
            b.position.set(0.18 * (i - 1), 1.65 + i * 0.32, 0.12);
            body.add(b);
            bubbles.push(b);
        }
    } else if (k === "wreck-steps") {
        // Three progressive clearance stages: step1 (whole wreck), step2 (cut/slings), step3 (small residual hull)
        const s1 = new THREE.Group();
        box(THREE, s1, 2.2, 0.95, 7.6, rustMat, 0, 0.35, 0, 0.05, 0, 0.22);
        cyl(THREE, s1, 0.32, 0.36, 1.3, 10, steelMat, 0, 1.15, -0.8, 0.05, 0, 0.22);
        cyl(THREE, s1, 0.06, 0.08, 2.0, 6, steelMat, 0, 1.65, 1.6, 0.05, 0, 0.22);

        const s2 = new THREE.Group();
        box(THREE, s2, 2.0, 0.72, 4.6, rustMat, 0, 0.26, -0.6, 0.02, 0, 0.12);
        for (const bz of [-1.8, 0.6]) {
            cyl(THREE, s2, 0.30, 0.30, 2.4, 10, bagMat, 0, 0.68, bz, 0, 0, Math.PI / 2);
        }

        const s3 = new THREE.Group();
        box(THREE, s3, 1.4, 0.34, 2.2, rustMat, -0.2, 0.14, 0.2, 0, 0.18, 0.05);
        cyl(THREE, s3, 0.16, 0.16, 1.2, 8, steelMat, 0.4, 0.20, -0.4, Math.PI / 2, 0.4, 0);

        wreckSteps = [s1, s2, s3];
        body.add(s1, s2, s3);
    } else if (k === "charge-blast") {
        blastParts = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.35, 24), waterMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.2, 14), waterMat);
        plume.position.y = 1.6;
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 10), waterMat);
        crown.position.y = 2.6;
        blastParts.add(ring, plume, crown);
        blastParts.userData = { ring, plume, crown };
        body.add(blastParts);
    } else if (k === "buoy") {
        // Classic red/white channel buoy with blinking amber top beacon
        cyl(THREE, body, 0.68, 0.78, 0.56, 14, m(THREE, spec.body, 0.62, 0.18), 0, 0.28, 0);
        cyl(THREE, body, 0.70, 0.72, 0.18, 14, m(THREE, spec.accent, 0.65, 0.10), 0, 0.36, 0);
        // Lattice tower frame
        for (const [sx, sz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
            box(THREE, body, 0.06, 1.35, 0.06, steelMat, sx, 1.15, sz, sz * 0.22, 0, -sx * 0.22);
        }
        cyl(THREE, body, 0.24, 0.28, 0.22, 10, steelMat, 0, 1.84, 0);
        buoyLamp = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 12), glowAmber);
        buoyLamp.position.set(0, 2.12, 0);
        body.add(buoyLamp);
    }

    const applyPose = (animation = "sailing", frame = 0, totalFrames = 4) => {
        const phase = (frame / Math.max(1, totalFrames)) * Math.PI * 2;
        body.position.set(0, 0, 0);
        body.rotation.set(0, 0, 0);

        if (wake) wake.visible = animation === "sailing" || animation === "towing";
        if (towLine) towLine.visible = animation === "towing";

        if (k === "salvage-barge" && cranePivot && hookGroup) {
            cranePivot.rotation.y = animation === "working" ? Math.sin(phase) * 0.48 : 0;
            hookGroup.position.y = animation === "working" ? 3.8 + Math.cos(phase) * 0.35 : 3.8;
        }
        if (k === "salvage-tug" && sparkMesh) {
            sparkMesh.visible = animation === "working";
            glowAmber.emissiveIntensity = animation === "working" ? 2.4 + Math.sin(phase * 2) * 0.8 : 0;
        }
        if (k === "salvage-pontoon" && cranePivot) {
            cranePivot.position.y = animation === "working" ? Math.sin(phase) * 0.28 : 0;
        }
        if (k === "diver") {
            for (let i = 0; i < bubbles.length; i++) {
                bubbles[i].position.y = 1.6 + ((i * 0.35 + frame * 0.28) % 1.1);
            }
            if (animation === "working") {
                body.rotation.x = 0.16;
            }
        }
        if (k === "wreck-steps" && wreckSteps.length === 3) {
            wreckSteps[0].visible = animation === "step1";
            wreckSteps[1].visible = animation === "step2";
            wreckSteps[2].visible = animation === "step3";
        }
        if (k === "charge-blast" && blastParts) {
            const t = (frame + 0.5) / Math.max(1, totalFrames);
            const { ring, plume, crown } = blastParts.userData;
            ring.scale.setScalar(0.6 + t * 2.2);
            plume.scale.set(0.5 + t * 0.9, 0.3 + Math.sin(t * Math.PI) * 1.15, 0.5 + t * 0.9);
            plume.position.y = plume.scale.y * 1.25;
            crown.scale.setScalar(0.4 + Math.sin(t * Math.PI) * 1.2);
            crown.position.y = 0.6 + t * 2.8;
            waterMat.opacity = Math.max(0.22, 0.92 - t * 0.55);
        }
        if (k === "buoy" && buoyLamp) {
            const isLit = animation === "lit" && frame < 2;
            glowAmber.emissiveIntensity = isLit ? 3.2 : 0.0;
            glowAmber.color.set(isLit ? "#FFE17A" : "#554422");
        }

        if (animation === "damaged") {
            body.rotation.z = 0.14;
            body.position.y = -0.10;
        } else if (animation === "sinking") {
            body.rotation.z = 0.28;
            body.rotation.x = -0.18;
            body.position.y = -0.28;
        } else if (animation === "sailing" || animation === "towing") {
            body.rotation.x = Math.sin(phase) * 0.015;
            body.rotation.z = Math.cos(phase) * 0.018;
        }
    };

    const firstAnim = Object.keys(spec.animations)[0];
    applyPose(firstAnim, 0, spec.animations[firstAnim].frames);
    return { root, applyPose };
}
