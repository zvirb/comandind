/**
 * GV131 — Shared Three.js HD PBR geometry, foliage, vehicle, and 1950s human
 * builder helpers. People are built directly on `/hd/infantry-rig.mjs` (the
 * game's exact 3D soldier & townspeople skeleton) with zero military team
 * masks and zero outlines.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

export const phaseOf = (frame, frames) => ((frame % Math.max(1, frames)) / Math.max(1, frames)) * Math.PI * 2;
export const tOf = (frame, frames) => (frame % Math.max(1, frames)) / Math.max(1, frames);

export function makeRng(seed) {
    let state = Math.imul((seed | 0) + 1, 2654435761) >>> 0;
    const rnd = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const range = (a, b) => a + rnd() * (b - a);
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    return { rnd, range, pick };
}

export function createBuilder(THREE, seed = 1310) {
    const rng = makeRng(seed);
    const { rnd, range, pick } = rng;
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const root = new THREE.Group();

    // Shared leaf-card geometry batch (matches RA02 plants.mjs / ra02Models.mjs!)
    const pos = [];
    const nor = [];
    const col = [];
    const tint = new THREE.Color();

    const tri = (a, b, c, n, hex, tone = 1) => {
        tint.set(hex).multiplyScalar(tone);
        for (const p of [a, b, c]) {
            pos.push(p.x, p.y, p.z);
            nor.push(n.x, n.y, n.z);
            col.push(tint.r, tint.g, tint.b);
        }
    };
    const leaf = (at, dir, n, len, wide, hex, tone = 1) => {
        const side = V().crossVectors(dir, n);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize().multiplyScalar(wide / 2);
        const tip = at.clone().addScaledVector(dir, len);
        const mid = at.clone().addScaledVector(dir, len * 0.45);
        tri(at, mid.clone().add(side), tip, n, hex, tone);
        tri(at, tip, mid.clone().sub(side), n, hex, tone);
    };
    const onSphere = () => {
        const y = range(-1, 1);
        const a = range(0, Math.PI * 2);
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        return V(Math.cos(a) * r, y, Math.sin(a) * r);
    };

    const solid = (hex, rough = 0.86, metal = 0.04, flat = true) => new THREE.MeshStandardMaterial({
        color: hex, roughness: rough, metalness: metal, flatShading: flat
    });
    const smooth = (hex, rough = 0.56, metal = 0.22) => new THREE.MeshStandardMaterial({
        color: hex, roughness: rough, metalness: metal, flatShading: false
    });
    const trans = (hex, opacity = 0.65, rough = 0.35, metal = 0.05) => new THREE.MeshStandardMaterial({
        color: hex, transparent: true, opacity, roughness: rough, metalness: metal, depthWrite: false
    });
    const glow = (hex, intensity = 1.4, opacity = 1.0) => new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: intensity,
        roughness: 0.3,
        metalness: 0,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity >= 0.99
    });

    const add = (geo, mat, parent = root) => {
        const m = new THREE.Mesh(geo, mat);
        parent.add(m);
        return m;
    };
    const box = (w, h, d, mat, x = 0, y = 0, z = 0, parent = root) => {
        const m = add(new THREE.BoxGeometry(w, h, d), mat, parent);
        m.position.set(x, y, z);
        return m;
    };
    const cyl = (rt, rb, h, segs, mat, x = 0, y = 0, z = 0, parent = root) => {
        const m = add(new THREE.CylinderGeometry(rt, rb, h, segs), mat, parent);
        m.position.set(x, y, z);
        return m;
    };
    const limb = (a, b, ra, rb, mat, segs = 7, parent = root) => {
        const d = b.clone().sub(a);
        const len = d.length();
        if (len < 1e-4) return null;
        const m = add(new THREE.CylinderGeometry(rb, ra, len, segs), mat, parent);
        m.position.copy(a).addScaledVector(d, 0.5);
        m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
        return m;
    };
    const lump = (r, rough, mat, squash = 0.68, detail = 1, parent = root) => {
        const g = new THREE.IcosahedronGeometry(r, detail);
        const p = g.attributes.position;
        const seen = new Map();
        for (let i = 0; i < p.count; i++) {
            const key = [p.getX(i), p.getY(i), p.getZ(i)].map((w) => w.toFixed(3)).join();
            if (!seen.has(key)) seen.set(key, 1 + range(-rough, rough));
            const k = seen.get(key);
            p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k);
        }
        g.computeVertexNormals();
        return add(g, mat, parent);
    };

    /** RA02-style multi-layered foliage clump made of individual leaf triangles. */
    const clump = (at, r, { colors, leaves = 95, size = 0.24, flat = 0.85, core = colors[0], wild = 0.58 }) => {
        const inner = lump(1, 0.14, solid(new THREE.Color(core).multiplyScalar(0.68), 0.96), 1, 1);
        inner.scale.set(r * 0.78, r * 0.78 * flat, r * 0.78);
        inner.position.copy(at);
        for (let i = 0; i < leaves; i++) {
            const n = onSphere();
            if (n.y < -0.52) n.y *= -1;
            const reach = r * range(0.76, 1.08);
            const p = at.clone().add(V(n.x * reach, n.y * reach * flat, n.z * reach));
            const dir = V(n.x + range(-1, 1), n.y * 0.4 + range(-0.8, 0.5), n.z + range(-1, 1)).normalize();
            const face = n.clone().addScaledVector(onSphere(), wild * 0.5).normalize();
            leaf(p, dir, face, size * range(0.72, 1.24), size * range(0.52, 0.84), pick(colors), range(0.82, 1.16) * (0.78 + 0.28 * n.y));
        }
    };

    /** Soft layered 3D smoke puffs (never solid black blobs). */
    const smokePuff = (x, y, z, r, hex, opacity = 0.42, parent = root) => {
        const m = add(new THREE.IcosahedronGeometry(r, 1), trans(hex, opacity, 0.98, 0), parent);
        m.position.set(x, y, z);
        m.scale.set(1.12, 0.88, 1.05);
        m.userData.noShadow = true;
        return m;
    };

    /** Layered 3D diesel/oil flame tongue pointing along `dir` (+X / -X / +Y). */
    const flame = (x, y, z, len, rad, dir = V(0, 1, 0), parent = root) => {
        const grp = new THREE.Group();
        grp.position.set(x, y, z);
        const d = dir.clone().normalize();
        grp.quaternion.setFromUnitVectors(V(0, 1, 0), d);
        const outer = add(new THREE.ConeGeometry(rad, len, 8), glow("#e85d1a", 1.35, 0.82), grp);
        outer.position.y = len * 0.48;
        outer.userData.noShadow = true;
        const mid = add(new THREE.ConeGeometry(rad * 0.68, len * 0.78, 8), glow("#f59e0b", 1.85, 0.90), grp);
        mid.position.y = len * 0.38;
        mid.userData.noShadow = true;
        const core = add(new THREE.ConeGeometry(rad * 0.38, len * 0.46, 7), glow("#fef08a", 2.25, 0.96), grp);
        core.position.y = len * 0.22;
        core.userData.noShadow = true;
        parent.add(grp);
        return grp;
    };

    /** Subtle flat translucent ripple ellipse ring on water surfaces. */
    const foamRing = (x, y, z, rx, rz, opacity = 0.65, hex = "#eee5d4", parent = root) => {
        const g = new THREE.RingGeometry(0.84, 1.0, 24);
        g.rotateX(-Math.PI / 2);
        const m = add(g, trans(hex, opacity, 0.95, 0), parent);
        m.position.set(x, y, z);
        m.scale.set(rx, 1, rz);
        m.userData.noShadow = true;
        return m;
    };

    /** Soft ground shadow/dirt disc (used only when shadow-pass is disabled on water slabs). */
    const disc = (x, y, z, rx, rz, hex, opacity = 0.85, parent = root) => {
        const g = new THREE.CircleGeometry(1, 24);
        g.rotateX(-Math.PI / 2);
        const mat = opacity < 0.99 ? trans(hex, opacity, 0.92, 0) : solid(hex, 0.95, 0);
        const m = add(g, mat, parent);
        m.position.set(x, y, z);
        m.scale.set(rx, 1, rz);
        if (opacity < 0.99) m.userData.noShadow = true;
        return m;
    };

    const finalize = () => {
        if (pos.length > 0) {
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
            g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
            const mat = new THREE.MeshStandardMaterial({
                vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide
            });
            mat.onBeforeCompile = (shader) => {
                shader.fragmentShader = shader.fragmentShader.replace(
                    "#include <normal_fragment_begin>",
                    "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;"
                );
            };
            add(g, mat);
        }
        return root;
    };

    return {
        rng, rnd, range, pick, V, root, add, box, cyl, limb, lump,
        clump, leaf, tri, onSphere, smokePuff, flame, foamRing, disc,
        solid, smooth, trans, glow, finalize
    };
}

/** Add a 1950s rounded pontoon-fender sedan (matching RA02 `buildBurnt1950Car`). */
export function build1950Sedan(THREE, b, {
    bodyHex = "#4E788A",
    roofHex = "#628A9C",
    rusty = false,
    seed = 501
} = {}) {
    const car = new THREE.Group();
    const L = 2.86, W = 1.24;
    const bodyMat = b.smooth(bodyHex, rusty ? 0.88 : 0.42, rusty ? 0.14 : 0.34);
    const roofMat = b.smooth(roofHex, rusty ? 0.90 : 0.38, rusty ? 0.12 : 0.36);
    const chromeMat = b.smooth(rusty ? "#754830" : "#cdd5da", rusty ? 0.82 : 0.25, rusty ? 0.28 : 0.86);
    const glassMat = b.smooth(rusty ? "#535852" : "#89b7ce", rusty ? 0.78 : 0.18, 0.38);
    const tyreMat = b.smooth("#232528", 0.94, 0.05);
    const rimMat = b.smooth(rusty ? "#6b4732" : "#cfd6da", rusty ? 0.78 : 0.35, rusty ? 0.26 : 0.75);
    const rustMat = b.solid("#7e4222", 0.93, 0.06);
    const darkRustMat = b.solid("#5a2f1a", 0.95, 0.05);

    // Lower body pontoon hull
    const shape = new THREE.Shape();
    shape.moveTo(-L * 0.48, 0.20);
    shape.quadraticCurveTo(-L * 0.51, 0.56, -L * 0.40, 0.72);
    shape.lineTo(-L * 0.12, 0.76);
    shape.lineTo(L * 0.16, 0.76);
    shape.quadraticCurveTo(L * 0.46, 0.74, L * 0.50, 0.44);
    shape.quadraticCurveTo(L * 0.52, 0.22, L * 0.44, 0.20);
    shape.lineTo(-L * 0.48, 0.20);
    const extrude = new THREE.ExtrudeGeometry(shape, {
        depth: W - 0.14, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2
    });
    extrude.translate(0, 0, -(W - 0.14) / 2);
    b.add(extrude, bodyMat, car);

    // Rounded greenhouse cabin with glass windows
    const cab = b.box(1.38, 0.42, W * 0.80, glassMat, -0.14, 0.95, 0, car);
    // Subtle roof cap
    const rShape = new THREE.Shape();
    rShape.moveTo(-0.70, 0);
    rShape.quadraticCurveTo(0, 0.15, 0.70, 0);
    rShape.lineTo(0.70, -0.04);
    rShape.lineTo(-0.70, -0.04);
    const rGeo = new THREE.ExtrudeGeometry(rShape, {
        depth: W * 0.82, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2
    });
    rGeo.translate(0, 0, -(W * 0.82) / 2);
    const roof = b.add(rGeo, roofMat, car);
    roof.position.set(-0.14, 1.18, 0);

    // Window pillars
    for (const [px, tilt] of [[0.52, 0.22], [-0.12, 0], [-0.80, -0.22]]) {
        for (const sz of [-1, 1]) {
            const p = b.box(0.08, 0.44, 0.08, roofMat, px, 0.96, sz * (W * 0.41), car);
            p.rotation.z = tilt;
        }
    }
    // Side chrome trim
    for (const sz of [-1, 1]) {
        b.box(L * 0.84, 0.05, 0.03, chromeMat, 0, 0.56, sz * (W * 0.50 + 0.01), car);
    }
    // Bumpers
    const fb = b.cyl(0.08, 0.08, W * 1.04, 10, chromeMat, L * 0.50, 0.30, 0, car);
    fb.rotation.x = Math.PI / 2;
    const rb = b.cyl(0.08, 0.08, W * 1.02, 10, chromeMat, -L * 0.49, 0.30, 0, car);
    rb.rotation.x = Math.PI / 2;
    // Headlights
    for (const sz of [-1, 1]) {
        const hl = b.cyl(0.09, 0.10, 0.12, 10, chromeMat, L * 0.49, 0.55, sz * (W * 0.34), car);
        hl.rotation.z = Math.PI / 2;
        const lens = b.cyl(0.07, 0.07, 0.04, 10, b.smooth(rusty ? "#8a8576" : "#fff5cf", 0.3, 0.1), L * 0.54, 0.55, sz * (W * 0.34), car);
        lens.rotation.z = Math.PI / 2;
    }
    // 4 wheels
    for (const [wx, wz] of [[L * 0.30, W * 0.46], [L * 0.30, -W * 0.46], [-L * 0.30, W * 0.46], [-L * 0.30, -W * 0.46]]) {
        const w = b.cyl(0.26, 0.26, 0.16, 12, tyreMat, wx, 0.26, wz, car);
        w.rotation.x = Math.PI / 2;
        const h = b.cyl(0.14, 0.14, 0.18, 10, rimMat, wx, 0.26, wz, car);
        h.rotation.x = Math.PI / 2;
    }
    // Rust patches if polluted (irregular patina along hood, roof edge, sills, arches)
    if (rusty) {
        const rr = makeRng(seed + 17);
        for (const [rx, ry, rz, sx, sz] of [
            [-0.92, 0.77, 0.24, 0.34, 0.28],
            [-0.56, 0.78, -0.22, 0.24, 0.20],
            [0.86, 0.77, -0.18, 0.32, 0.22],
            [0.72, 0.75, 0.28, 0.22, 0.16],
            [-0.45, 1.30, 0.20, 0.28, 0.18],
            [0.14, 1.30, -0.16, 0.24, 0.16],
            [0.25, 0.36, 0.56, 0.42, 0.06],
            [-0.48, 0.34, -0.56, 0.38, 0.06],
            [0.98, 0.44, 0.54, 0.24, 0.06]
        ]) {
            const patch = b.lump(0.28, 0.18, rr.rnd() < 0.5 ? rustMat : darkRustMat, 0.12, 1, car);
            patch.position.set(rx, ry, rz);
            patch.scale.set(sx * 1.9, 1, sz * 1.9);
        }
    }
    void cab;
    return car;
}

/** Add a styled hat matching `townspeople-rig.mjs` onto a rig's helmetMount. */
function setPersonHat(THREE, headMount, hat, accent = "#4E463C", helmetColor = "#565D66") {
    headMount.clear();
    const mk = (c, r = 0.88, m = 0.04) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    if (hat === "soldier") {
        // Classic 1950s M1-style rounded steel pot helmet (no team stripe!)
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), mk(helmetColor, 0.56, 0.25));
        dome.position.set(0, 0.04, 0.02);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.06, 12), mk(helmetColor, 0.58, 0.24));
        rim.position.set(0, 0.03, 0.02);
        headMount.add(dome, rim);
    } else if (hat === "cap" || hat === "flatcap") {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.70), mk(accent));
        crown.position.set(0, 0.08, 0.02);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.24), mk(accent));
        brim.position.set(0, 0.01, -0.34);
        brim.rotation.x = 0.08;
        headMount.add(crown, brim);
    } else if (hat === "fedora") {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.55, 0.05, 12), mk(accent));
        brim.position.set(0, 0.02, 0);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.35, 0.29, 10), mk(accent));
        crown.position.set(0, 0.17, 0);
        headMount.add(brim, crown);
    } else if (hat === "cloche") {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.37, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), mk(accent));
        dome.position.set(0, 0.06, 0);
        headMount.add(dome);
    } else if (hat === "headscarf") {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.62, 0.70), mk(accent));
        drape.position.set(0, -0.08, 0.08);
        headMount.add(drape);
    } else {
        const hair = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.66), mk("#3E2E22", 0.92));
        hair.position.set(0, 0.08, 0.04);
        headMount.add(hair);
    }
}

/**
 * Create a 1950s human (soldier or townspeople civilian) built directly on the
 * game's `createInfantryRig`, with team masks stripped and optional mask,
 * handkerchief, skirt, or hand props. Feet sit at `y = 0`.
 */
export function buildPerson(THREE, materials, {
    coat = "#5B644A",
    vest = null,
    hatColor = "#485139",
    boots = "#2E2B26",
    skin = "#D4A682",
    hat = "soldier", // "soldier" | "fedora" | "flatcap" | "cap" | "cloche" | "headscarf" | "none"
    skirt = false,
    mask = false,
    handkerchief = false,
    scale = 1.0,
    seed = 711
} = {}) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: coat,
        vestColor: vest || coat,
        helmetColor: hatColor,
        bootsColor: boots,
        skinColor: skin,
        accentColor: "#2e2c28",
        bulkScale: 0.94,
        seed
    });
    // Strip team plates and sci-fi visor so everyone matches 1950s soldiers/civilians
    rig.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.visible = false;
            delete obj.userData.team;
        }
        if (obj.isMesh && obj.geometry?.parameters?.width === 0.44 && obj.position.z < -0.2) {
            obj.visible = false;
        }
    });
    rig.backpackMount.clear();
    setPersonHat(THREE, rig.helmetMount, hat, hatColor, hatColor);

    if (skirt) {
        const sk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.44, 0.62, 0.90, 10),
            new THREE.MeshStandardMaterial({ color: coat, roughness: 0.9, metalness: 0.02 })
        );
        sk.position.set(0, -0.34, 0);
        rig.hips.add(sk);
    }
    if (mask) {
        const m = new THREE.Mesh(
            new THREE.BoxGeometry(0.44, 0.22, 0.16),
            new THREE.MeshStandardMaterial({ color: "#ebe6da", roughness: 0.92 })
        );
        m.position.set(0, 0.15, -0.26);
        rig.headGroup.add(m);
    }
    if (handkerchief) {
        const h = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.26, 0.22),
            new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.9 })
        );
        h.position.set(0.08, -0.38, -0.14);
        rig.rightArm.elbow.add(h);
    }

    rig.root.scale.setScalar(scale);
    resetRigPose(rig);
    return rig;
}

/** Pose helper covering common GV131 animations on `createInfantryRig`. */
export function posePerson(rig, mode, phase = 0, { frame = 0, frames = 4 } = {}) {
    resetRigPose(rig);
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    switch (mode) {
        case "walk":
            applyWalkPose(rig, frame, frames);
            rig.torso.rotation.x = 0.08;
            break;
        case "walk-stoop":
            applyWalkPose(rig, frame, frames);
            rig.torso.rotation.x = 0.24;
            rig.headGroup.rotation.x = 0.12;
            break;
        case "cough":
            applyBreath(rig, tOf(frame, frames));
            rig.torso.rotation.x = 0.28 + Math.abs(s) * 0.08;
            rig.headGroup.rotation.x = 0.22 + Math.abs(s) * 0.10;
            rig.rightArm.shoulder.rotation.set(-1.35, 0.25, -0.15);
            rig.rightArm.elbow.rotation.set(-1.25, 0, 0);
            rig.leftArm.shoulder.rotation.set(-0.22, -0.15, 0.1);
            rig.leftArm.elbow.rotation.set(-0.35, 0, 0);
            break;
        case "stand":
            applyBreath(rig, tOf(frame, frames));
            rig.leftArm.shoulder.rotation.set(-0.18, 0, 0.12);
            rig.leftArm.elbow.rotation.set(-0.22, 0, 0);
            rig.rightArm.shoulder.rotation.set(-0.18, 0, -0.12);
            rig.rightArm.elbow.rotation.set(-0.22, 0, 0);
            break;
        case "stand-hunched":
            applyBreath(rig, tOf(frame, frames));
            rig.torso.rotation.x = 0.18;
            rig.headGroup.rotation.x = 0.14;
            rig.leftArm.shoulder.rotation.set(-0.15, 0, 0.12);
            rig.rightArm.shoulder.rotation.set(-0.15, 0, -0.12);
            break;
        case "wall-brace":
            applyBreath(rig, tOf(frame, frames));
            rig.torso.rotation.x = 0.16;
            rig.rightArm.shoulder.rotation.set(-1.25, -0.35, -0.42);
            rig.rightArm.elbow.rotation.set(-0.25, 0, 0);
            rig.leftArm.shoulder.rotation.set(-0.15, 0, 0.14);
            break;
        case "wave-right":
            applyBreath(rig, tOf(frame, frames));
            rig.rightArm.shoulder.rotation.set(-2.65, 0, 0.45 + s * 0.35);
            rig.rightArm.elbow.rotation.set(-0.18, 0, 0);
            rig.leftArm.shoulder.rotation.set(-0.22, 0, 0.15);
            break;
        case "wave-lantern":
            applyBreath(rig, tOf(frame, frames));
            rig.leftArm.shoulder.rotation.set(-2.15 + s * 0.14, 0, -0.30);
            rig.leftArm.elbow.rotation.set(-0.35, 0, 0);
            rig.rightArm.shoulder.rotation.set(-0.25, 0, -0.14);
            break;
        case "surrender-idle":
            applyBreath(rig, tOf(frame, frames));
            rig.leftArm.shoulder.rotation.set(-2.65, 0, -0.22 + s * 0.08);
            rig.leftArm.elbow.rotation.set(-0.35, 0, 0);
            rig.rightArm.shoulder.rotation.set(-2.65, 0, 0.22 - s * 0.08);
            rig.rightArm.elbow.rotation.set(-0.35, 0, 0);
            break;
        case "surrender-walk":
            applyWalkPose(rig, frame, frames);
            rig.leftArm.shoulder.rotation.set(-2.65, 0, -0.22 + s * 0.08);
            rig.leftArm.elbow.rotation.set(-0.35, 0, 0);
            rig.rightArm.shoulder.rotation.set(-2.65, 0, 0.22 - s * 0.08);
            rig.rightArm.elbow.rotation.set(-0.35, 0, 0);
            break;
        case "pass-bucket":
            rig.torso.rotation.y = s * 0.28;
            rig.leftArm.shoulder.rotation.set(-0.95, 0.22, 0.18 + s * 0.18);
            rig.leftArm.elbow.rotation.set(-0.35, 0, 0);
            rig.rightArm.shoulder.rotation.set(-0.95, -0.22, -0.18 + s * 0.18);
            rig.rightArm.elbow.rotation.set(-0.35, 0, 0);
            break;
        case "wrench":
            rig.torso.rotation.x = 0.22;
            rig.leftArm.shoulder.rotation.set(-1.15, -0.12, 0.15);
            rig.leftArm.elbow.rotation.set(-0.35, 0, 0);
            rig.rightArm.shoulder.rotation.set(-1.25 - s * 0.45, 0.1, -0.15);
            rig.rightArm.elbow.rotation.set(-0.45, 0, 0);
            break;
        case "crouch-work":
            rig.hips.position.y = 0.88;
            rig.torso.rotation.x = 0.48;
            rig.leftLeg.hip.rotation.x = -0.95;
            rig.leftLeg.knee.rotation.x = 1.25;
            rig.rightLeg.hip.rotation.x = -0.78;
            rig.rightLeg.knee.rotation.x = 1.15;
            rig.leftArm.shoulder.rotation.set(-0.95 - s * 0.25, 0, 0.12);
            rig.rightArm.shoulder.rotation.set(-0.95 + c * 0.2, 0, -0.12);
            break;
        case "inspect":
            applyBreath(rig, tOf(frame, frames));
            rig.rightArm.shoulder.rotation.set(-1.05, 0.18, -0.14);
            rig.rightArm.elbow.rotation.set(-0.72, 0, 0);
            rig.leftArm.shoulder.rotation.set(-0.14, 0, 0.22);
            rig.leftArm.elbow.rotation.set(-0.12, 0, 0);
            break;
        case "rake":
            rig.torso.rotation.x = 0.26;
            rig.leftArm.shoulder.rotation.set(-0.85, 0.15, 0.15);
            rig.rightArm.shoulder.rotation.set(-0.95 + s * 0.25, -0.15, -0.15);
            break;
        default:
            applyBreath(rig, tOf(frame, frames));
            break;
    }
}

/** Add a small 3D leather suitcase. */
export function addSuitcase(THREE, b, parent, hex = "#6E4A30", x = 0, y = 0.34, z = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    b.box(0.86, 0.62, 0.28, b.solid(hex, 0.78, 0.08), 0, 0, 0, g);
    b.box(0.32, 0.10, 0.08, b.solid("#3d291a", 0.72, 0.2), 0, 0.34, 0, g);
    for (const sx of [-0.28, 0.28]) {
        b.box(0.06, 0.64, 0.30, b.solid("#3f2d1f", 0.78, 0.15), sx, 0, 0, g);
    }
    b.box(0.08, 0.07, 0.05, b.smooth("#d2b05a", 0.3, 0.78), 0, 0.22, -0.15, g);
    parent.add(g);
    return g;
}

/** Add a warm glowing 1950s hurricane lantern. */
export function addLantern(THREE, b, parent, x = 0, y = 0, z = 0, glowHex = "#fde047") {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    b.cyl(0.14, 0.18, 0.10, 8, b.smooth("#3a3e42", 0.5, 0.55), 0, 0.05, 0, g);
    b.cyl(0.12, 0.12, 0.24, 8, b.glow(glowHex, 2.0, 0.96), 0, 0.22, 0, g);
    b.cyl(0.10, 0.16, 0.10, 8, b.smooth("#3a3e42", 0.5, 0.55), 0, 0.38, 0, g);
    const halo = b.add(new THREE.SphereGeometry(0.45, 10, 8), b.glow(glowHex, 1.5, 0.22), g);
    halo.position.y = 0.22;
    halo.userData.noShadow = true;
    parent.add(g);
    return g;
}
