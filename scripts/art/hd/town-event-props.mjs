/**
 * GV23 — Procedural 1950s town event props and people Three.js builders.
 *
 * Strictly 1947–1956 look (wood, canvas, burlap, cast iron, brass, painted steel),
 * zero team colour (`team: false`), zero real brands/slogans, zero red cross/crescent.
 * Uses `/hd/infantry-rig.mjs` for civilian people so scale matches TW07 (`ppm ~8.8`).
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function mat(THREE, color, roughness = 0.85, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addBox(THREE, parent, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function addCyl(THREE, parent, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function makeCivilian(THREE, materials, { coat = "#5A626A", accent = "#3E3A34", skin = "#D6A888", hat = "flatcap", seed = 8101 }) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: coat,
        vestColor: coat,
        helmetColor: accent,
        bootsColor: "#3A322B",
        skinColor: skin,
        accentColor: accent,
        seed
    });
    rig.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.visible = false;
            delete obj.userData.team;
        }
        if (obj.isMesh && obj.geometry?.parameters?.width === 0.44 && obj.position.z < -0.2) {
            obj.visible = false;
        }
    });
    if (rig.backpackMount) rig.backpackMount.clear();
    if (rig.headMount) {
        rig.headMount.clear();
        if (hat === "flatcap") {
            addBox(THREE, rig.headMount, 0.64, 0.16, 0.68, mat(THREE, accent, 0.9), 0, 0.08, 0.02);
            addBox(THREE, rig.headMount, 0.56, 0.05, 0.24, mat(THREE, accent, 0.9), 0, 0.01, -0.34, 0.08, 0, 0);
        } else if (hat === "fedora") {
            addCyl(THREE, rig.headMount, 0.48, 0.52, 0.05, 12, mat(THREE, accent, 0.88), 0, 0.02, 0);
            addCyl(THREE, rig.headMount, 0.28, 0.34, 0.26, 10, mat(THREE, accent, 0.88), 0, 0.16, 0);
        } else if (hat === "headscarf") {
            addBox(THREE, rig.headMount, 0.72, 0.64, 0.70, mat(THREE, accent, 0.9), 0, -0.08, 0.08);
        } else {
            addBox(THREE, rig.headMount, 0.62, 0.22, 0.64, mat(THREE, "#3E2E22", 0.92), 0, 0.08, 0.04);
        }
    }
    return rig;
}

function addStripedAwning(THREE, parent, w, d, y, c1, c2, stripes = 6) {
    const sw = w / stripes;
    const m1 = mat(THREE, c1, 0.88);
    const m2 = mat(THREE, c2, 0.88);
    for (let i = 0; i < stripes; i++) {
        addBox(THREE, parent, sw + 0.01, 0.09, d, i % 2 === 0 ? m1 : m2, -w / 2 + sw * (i + 0.5), y, 0, 0.16, 0, 0);
    }
}

export function buildTownEventAsset(THREE, materials, spec) {
    const root = new THREE.Group();
    const wood = mat(THREE, "#7A5838", 0.88);
    const darkWood = mat(THREE, "#4D3724", 0.90);
    const iron = mat(THREE, "#3A3E44", 0.55, 0.62);
    const brass = mat(THREE, "#C8A43C", 0.32, 0.78);
    const cream = mat(THREE, "#E6DEC8", 0.86);
    const red = mat(THREE, "#9E3430", 0.84);
    const blue = mat(THREE, "#3D6282", 0.84);
    const green = mat(THREE, "#4E6E46", 0.86);
    const burlap = mat(THREE, "#A8936C", 0.94);
    const stone = mat(THREE, "#7B7870", 0.92);
    const snowMat = mat(THREE, "#EAEFF2", 0.90);
    const waterMat = mat(THREE, "#4B8FB8", 0.25, 0.15);
    const sprayMat = mat(THREE, "#A6DCFA", 0.28, 0.05);

    const k = spec.kind;
    let update = () => {};

    if (k === "market-stall-produce" || k === "market-stall-awning") {
        const isProduce = k === "market-stall-produce";
        // Timber posts & counter
        for (const sx of [-1.25, 1.25]) {
            for (const sz of [-0.72, 0.72]) {
                addBox(THREE, root, 0.12, sz > 0 ? 1.85 : 2.15, 0.12, darkWood, sx, sz > 0 ? 0.92 : 1.07, sz);
            }
        }
        addBox(THREE, root, 2.6, 0.72, 1.15, wood, 0, 0.36, 0.08);
        addBox(THREE, root, 2.75, 0.09, 1.35, cream, 0, 0.76, 0.08);
        // Crates or cloth bolts on counter
        if (isProduce) {
            const colors = ["#C24432", "#D9A830", "#688C42", "#CC7832"];
            for (let i = 0; i < 4; i++) {
                const cx = -0.9 + i * 0.6;
                addBox(THREE, root, 0.50, 0.18, 0.62, darkWood, cx, 0.88, 0.12);
                const pm = mat(THREE, colors[i], 0.82);
                for (let j = 0; j < 4; j++) {
                    const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), pm);
                    s.position.set(cx + (j % 2 === 0 ? -0.11 : 0.11), 1.01, j < 2 ? -0.02 : 0.24);
                    root.add(s);
                }
            }
        } else {
            const fabrics = ["#8C3B3E", "#3B627C", "#C8A84E", "#4E785C"];
            for (let i = 0; i < 4; i++) {
                addCyl(THREE, root, 0.14, 0.14, 0.82, 8, mat(THREE, fabrics[i], 0.88), -0.9 + i * 0.6, 0.94, 0.08, Math.PI / 2, 0.15, 0);
            }
        }
        const canopy = new THREE.Group();
        addStripedAwning(THREE, canopy, 2.95, 1.95, 2.08, isProduce ? "#A83B32" : "#3E6280", "#E8E0CC", 7);
        root.add(canopy);
        update = (_a, f, t) => { canopy.rotation.x = Math.sin((f / t) * Math.PI * 2) * 0.02; };
    } else if (k === "football-goal") {
        // Two wooden crates + crossbar rope/tape
        for (const sx of [-1.25, 1.25]) {
            addBox(THREE, root, 0.62, 0.72, 0.62, wood, sx, 0.36, 0);
            addBox(THREE, root, 0.66, 0.08, 0.66, darkWood, sx, 0.74, 0);
            addBox(THREE, root, 0.09, 1.05, 0.09, darkWood, sx, 1.22, 0);
        }
        addBox(THREE, root, 2.6, 0.06, 0.06, cream, 0, 1.72, 0);
        // Leather football beside goal
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mat(THREE, "#8A5632", 0.72));
        ball.position.set(0.28, 0.18, 0.55);
        root.add(ball);
    } else if (k === "football-player") {
        const rig = makeCivilian(THREE, materials, { coat: "#9E3E38", accent: "#E4DCC8", hat: "none", seed: 8104 });
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), mat(THREE, "#8A5632", 0.72));
        ball.position.set(0.2, 0.2, -0.78);
        root.add(rig.root, ball);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            resetRigPose(rig);
            applyWalkPose(rig, f, t);
            rig.rightLeg.hip.rotation.x = Math.sin(p) * 0.65;
            ball.position.z = -0.68 - Math.abs(Math.sin(p)) * 0.55;
            ball.position.y = 0.20 + Math.abs(Math.cos(p)) * 0.24;
        };
    } else if (k === "brass-band-stand") {
        // Octagonal timber platform, iron railings, roof & bunting
        addCyl(THREE, root, 2.25, 2.32, 0.42, 8, stone, 0, 0.21, 0);
        addCyl(THREE, root, 2.15, 2.15, 0.12, 8, wood, 0, 0.48, 0);
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const px = Math.cos(a) * 1.92, pz = Math.sin(a) * 1.92;
            addCyl(THREE, root, 0.07, 0.09, 2.15, 6, iron, px, 1.56, pz);
            if (i < 6) {
                addBox(THREE, root, 1.38, 0.06, 0.06, iron, Math.cos(a + Math.PI / 8) * 1.78, 1.05, Math.sin(a + Math.PI / 8) * 1.78, 0, -(a + Math.PI / 8) + Math.PI / 2, 0);
            }
        }
        // Steps on front
        addBox(THREE, root, 1.0, 0.24, 0.5, stone, 0, 0.12, 2.28);
        // Music stands
        for (const sx of [-0.6, 0, 0.6]) {
            addCyl(THREE, root, 0.03, 0.04, 0.9, 6, iron, sx, 0.95, 0.45);
            addBox(THREE, root, 0.36, 0.26, 0.04, cream, sx, 1.4, 0.45, -0.35, 0, 0);
        }
        const roof = new THREE.Group();
        addCyl(THREE, roof, 0.18, 2.55, 1.15, 8, green, 0, 3.12, 0);
        addCyl(THREE, roof, 0.06, 0.06, 0.55, 6, brass, 0, 3.85, 0);
        const flag = addBox(THREE, roof, 0.52, 0.24, 0.04, red, 0.26, 3.96, 0);
        root.add(roof);
        update = (_a, f, t) => { flag.rotation.y = Math.sin((f / t) * Math.PI * 2) * 0.32; };
    } else if (k === "brass-musician") {
        const rig = makeCivilian(THREE, materials, { coat: "#2E425C", accent: "#C8A43C", hat: "flatcap", seed: 8106 });
        const tuba = new THREE.Group();
        addCyl(THREE, tuba, 0.28, 0.08, 0.58, 10, brass, 0, 0, -0.25, Math.PI / 2, 0, 0);
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12), brass);
        tuba.add(coil);
        tuba.position.set(0.22, 0.25, -0.18);
        rig.torso.add(tuba);
        root.add(rig.root);
        update = (_a, f, t) => {
            resetRigPose(rig);
            applyBreath(rig, f, t);
            rig.torso.rotation.y = Math.sin((f / t) * Math.PI * 2) * 0.14;
            rig.rightArm.shoulder.rotation.x = -0.9;
            rig.leftArm.shoulder.rotation.x = -0.7;
        };
    } else if (k === "mini-carousel") {
        addCyl(THREE, root, 2.05, 2.15, 0.32, 12, wood, 0, 0.16, 0);
        const spin = new THREE.Group();
        addCyl(THREE, spin, 1.92, 1.92, 0.12, 12, cream, 0, 0.36, 0);
        addCyl(THREE, spin, 0.38, 0.44, 2.25, 10, red, 0, 1.48, 0);
        // 6 painted horses & brass poles
        const hCols = ["#E8DFCE", "#8C4A32", "#4E5C68"];
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const hx = Math.cos(a) * 1.38, hz = Math.sin(a) * 1.38;
            addCyl(THREE, spin, 0.035, 0.035, 2.0, 6, brass, hx, 1.38, hz);
            const horse = addBox(THREE, spin, 0.28, 0.36, 0.68, mat(THREE, hCols[i % 3], 0.65), hx, 0.96 + (i % 2) * 0.22, hz, 0, -a + Math.PI / 2, 0);
            horse.name = `h${i}`;
        }
        // Conical red/cream roof
        addCyl(THREE, spin, 0.12, 2.25, 1.12, 12, red, 0, 2.86, 0);
        addCyl(THREE, spin, 2.26, 2.26, 0.18, 12, cream, 0, 2.32, 0);
        root.add(spin);
        update = (_a, f, t) => { spin.rotation.y = (f / Math.max(1, t)) * Math.PI * 2; };
    } else if (k === "circus-tent") {
        // Striped big-top tent with guy ropes & pennant
        const r = 2.35;
        const walls = 12;
        for (let i = 0; i < walls; i++) {
            const a = (i / walls) * Math.PI * 2;
            const m = i % 2 === 0 ? red : cream;
            const seg = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.25, 0.08), m);
            seg.position.set(Math.cos(a) * (r - 0.15), 0.62, Math.sin(a) * (r - 0.15));
            seg.rotation.y = -a + Math.PI / 2;
            root.add(seg);
        }
        // Conical striped roof wedges
        for (let i = 0; i < walls; i++) {
            const a = (i / walls) * Math.PI * 2;
            const geo = new THREE.ConeGeometry(r + 0.08, 2.05, 12, 1, false, a, (Math.PI * 2) / walls);
            const wedge = new THREE.Mesh(geo, i % 2 === 0 ? red : cream);
            wedge.position.y = 2.24;
            root.add(wedge);
        }
        // Entrance flap
        addBox(THREE, root, 0.96, 1.08, 0.25, mat(THREE, "#2B241E", 0.92), 0, 0.54, r - 0.06);
        addCyl(THREE, root, 0.06, 0.08, 0.72, 6, wood, 0, 3.55, 0);
        const pennant = addBox(THREE, root, 0.68, 0.26, 0.04, mat(THREE, "#D9A830", 0.8), 0.34, 3.74, 0);
        update = (_a, f, t) => { pennant.rotation.y = Math.sin((f / t) * Math.PI * 2) * 0.28; };
    } else if (k === "stage") {
        // Wooden speech/feast stage with lectern, back curtain, chairs & bunting
        addBox(THREE, root, 3.6, 0.52, 2.4, wood, 0, 0.26, 0);
        addBox(THREE, root, 3.68, 0.08, 2.48, darkWood, 0, 0.54, 0);
        addBox(THREE, root, 3.6, 0.52, 0.08, red, 0, 0.26, 1.24);
        // Back posts & banner
        addBox(THREE, root, 0.14, 2.1, 0.14, darkWood, -1.65, 1.55, -1.05);
        addBox(THREE, root, 0.14, 2.1, 0.14, darkWood, 1.65, 1.55, -1.05);
        addBox(THREE, root, 3.44, 0.12, 0.12, darkWood, 0, 2.55, -1.05);
        const banner = addBox(THREE, root, 3.1, 0.82, 0.06, cream, 0, 2.02, -1.05);
        addBox(THREE, root, 2.6, 0.16, 0.08, red, 0, 2.18, -1.04);
        // Lectern
        addBox(THREE, root, 0.48, 0.96, 0.42, darkWood, 0, 1.04, 0.65);
        addBox(THREE, root, 0.62, 0.1, 0.52, wood, 0, 1.54, 0.65, 0.22, 0, 0);
        // Side steps
        addBox(THREE, root, 0.72, 0.26, 0.68, darkWood, 2.1, 0.13, 0.25);
        update = (_a, f, t) => { banner.rotation.x = Math.sin((f / t) * Math.PI * 2) * 0.03; };
    } else if (k === "feast-lanterns") {
        for (const sx of [-1.45, 1.45]) {
            addCyl(THREE, root, 0.07, 0.09, 2.85, 6, darkWood, sx, 1.42, 0);
            addBox(THREE, root, 0.36, 0.08, 0.36, stone, sx, 0.04, 0);
        }
        const lanterns = [];
        const cols = ["#E89C32", "#C84B32", "#E6C84C", "#4E8CA6"];
        for (let i = 0; i < 5; i++) {
            const tx = -1.1 + i * 0.55;
            const sag = 2.68 - Math.cos(((i - 2) / 2.2) * (Math.PI / 2)) * 0.42;
            const l = new THREE.Mesh(
                new THREE.SphereGeometry(0.18, 10, 8),
                mat(THREE, cols[i % cols.length], 0.4, 0, 0xffaa44, 0.85)
            );
            l.position.set(tx, sag - 0.18, 0);
            root.add(l);
            lanterns.push(l);
            addCyl(THREE, root, 0.018, 0.018, 0.56, 4, iron, tx - 0.27, sag + 0.05, 0, 0, 0, Math.PI / 2);
        }
        addCyl(THREE, root, 0.018, 0.018, 0.56, 4, iron, 1.24, 2.55, 0, 0, 0, Math.PI / 2);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            lanterns.forEach((l, i) => {
                l.position.z = Math.sin(p + i * 0.9) * 0.07;
                l.material.emissiveIntensity = 0.65 + 0.35 * Math.sin(p + i * 1.1);
            });
        };
    } else if (k === "wedding-arch") {
        // Painted white timber arch with green foliage & pale flowers
        for (const sx of [-1.05, 1.05]) {
            addBox(THREE, root, 0.16, 1.95, 0.16, cream, sx, 0.97, 0);
            addBox(THREE, root, 0.34, 0.12, 0.34, stone, sx, 0.06, 0);
        }
        const arch = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.09, 8, 16, Math.PI), cream);
        arch.position.set(0, 1.95, 0);
        root.add(arch);
        const garland = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.16, 7, 14, Math.PI), green);
        garland.position.set(0, 1.95, 0.04);
        root.add(garland);
        for (let i = 0; i < 7; i++) {
            const a = 0.18 + (i / 6) * (Math.PI - 0.36);
            const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), mat(THREE, i % 2 === 0 ? "#F2D4DC" : "#F8F4EC", 0.72));
            fl.position.set(Math.cos(a) * 1.08, 1.95 + Math.sin(a) * 1.08, 0.16);
            root.add(fl);
        }
    } else if (k === "wedding-table") {
        addBox(THREE, root, 2.55, 0.72, 1.05, cream, 0, 0.36, 0);
        addBox(THREE, root, 2.65, 0.08, 1.15, mat(THREE, "#F4F0E8", 0.8), 0, 0.76, 0);
        // Three-tier cake + wine bottles
        addCyl(THREE, root, 0.28, 0.30, 0.22, 12, mat(THREE, "#FAF6EE", 0.7), 0, 0.90, 0);
        addCyl(THREE, root, 0.20, 0.21, 0.18, 12, mat(THREE, "#FAF6EE", 0.7), 0, 1.10, 0);
        addCyl(THREE, root, 0.12, 0.12, 0.16, 10, mat(THREE, "#F2D4DC", 0.65), 0, 1.26, 0);
        for (const sx of [-0.85, 0.85]) {
            addCyl(THREE, root, 0.05, 0.06, 0.28, 8, mat(THREE, "#2D4A34", 0.35), sx, 0.94, 0.12);
        }
        // 4 chairs tucked behind/front
        for (const sx of [-0.8, 0.8]) {
            for (const sz of [-0.72, 0.72]) {
                addBox(THREE, root, 0.44, 0.42, 0.44, darkWood, sx, 0.21, sz);
                addBox(THREE, root, 0.44, 0.48, 0.08, darkWood, sx, 0.64, sz > 0 ? sz + 0.18 : sz - 0.18);
            }
        }
    } else if (k === "funeral-hearse") {
        // 1950s black motor hearse with glass bay & floral wreaths
        const black = mat(THREE, "#22252C", 0.36, 0.38);
        const chrome = mat(THREE, "#D6DADF", 0.20, 0.88);
        const glass = mat(THREE, "#648096", 0.16, 0.52);
        addBox(THREE, root, 1.54, 0.54, 3.65, black, 0, 0.58, 0);
        addBox(THREE, root, 1.44, 0.68, 2.32, glass, 0, 1.18, 0.52);
        addBox(THREE, root, 1.48, 0.12, 2.40, black, 0, 1.56, 0.52);
        // Roof chrome rails & visible white/green floral wreath on rear deck
        for (const sx of [-0.62, 0.62]) {
            addBox(THREE, root, 0.06, 0.08, 2.24, chrome, sx, 1.65, 0.52);
        }
        addCyl(THREE, root, 0.28, 0.28, 0.08, 10, green, 0, 1.66, 0.55);
        addCyl(THREE, root, 0.16, 0.16, 0.09, 8, cream, 0, 1.67, 0.55);
        // Coffin visible inside & chrome hood ornament
        addBox(THREE, root, 0.70, 0.32, 1.48, darkWood, 0, 1.02, 0.62);
        addBox(THREE, root, 1.12, 0.34, 0.12, chrome, 0, 0.58, -1.84);
        addBox(THREE, root, 1.38, 0.12, 0.14, chrome, 0, 0.42, 1.84);
        const wheels = [];
        for (const sx of [-0.74, 0.74]) {
            for (const sz of [-1.18, 1.12]) {
                const w = addCyl(THREE, root, 0.34, 0.34, 0.22, 12, mat(THREE, "#222222", 0.92), sx, 0.34, sz, 0, 0, Math.PI / 2);
                addCyl(THREE, w, 0.18, 0.18, 0.24, 10, chrome, 0, 0, 0);
                wheels.push(w);
            }
        }
        update = (anim, f, t) => {
            if (anim === "driving") {
                const a = (f / Math.max(1, t)) * Math.PI * 2;
                wheels.forEach((w) => { w.rotation.x = a; });
            }
        };
    } else if (k === "funeral-wreath") {
        // Timber easel + ring wreath of dark leaves & white lilies
        addBox(THREE, root, 0.08, 1.38, 0.08, darkWood, -0.30, 0.68, 0, 0, 0, -0.18);
        addBox(THREE, root, 0.08, 1.38, 0.08, darkWood, 0.30, 0.68, 0, 0, 0, 0.18);
        addBox(THREE, root, 0.08, 1.32, 0.08, darkWood, 0, 0.62, 0.38, -0.45, 0, 0);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.14, 8, 16), green);
        ring.position.set(0, 0.96, -0.06);
        root.add(ring);
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), cream);
            fl.position.set(Math.cos(a) * 0.46, 0.96 + Math.sin(a) * 0.46, 0.06);
            root.add(fl);
        }
    } else if (k === "snow-figure") {
        // Three stacked snowballs, red scarf, carrot nose, black hat, stick arms
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), snowMat); b1.position.set(0, 0.54, 0);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), snowMat); b2.position.set(0, 1.32, 0);
        const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), snowMat); b3.position.set(0, 1.92, 0);
        root.add(b1, b2, b3);
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 7, 12), red);
        scarf.rotation.x = Math.PI / 2; scarf.position.set(0, 1.66, 0); root.add(scarf);
        addBox(THREE, root, 0.12, 0.38, 0.07, red, 0.24, 1.48, -0.22, 0, 0, -0.25);
        addCyl(THREE, root, 0.02, 0.07, 0.26, 8, mat(THREE, "#D97428", 0.8), 0, 1.92, -0.36, Math.PI / 2, 0, 0);
        addCyl(THREE, root, 0.38, 0.42, 0.06, 12, mat(THREE, "#222428", 0.85), 0, 2.18, 0);
        addCyl(THREE, root, 0.22, 0.24, 0.34, 10, mat(THREE, "#222428", 0.85), 0, 2.36, 0);
        addBox(THREE, root, 0.72, 0.06, 0.06, darkWood, -0.68, 1.44, 0, 0, 0, 0.28);
        addBox(THREE, root, 0.72, 0.06, 0.06, darkWood, 0.68, 1.44, 0, 0, 0, -0.28);
    } else if (k === "kite-flier") {
        const rig = makeCivilian(THREE, materials, { coat: "#4E6B84", accent: "#8C3A32", hat: "flatcap", seed: 8116 });
        root.add(rig.root);
        const kiteGroup = new THREE.Group();
        const kite = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), red);
        kite.scale.set(0.95, 1.35, 0.14);
        kite.rotation.x = -0.58;
        kiteGroup.add(kite);
        addBox(THREE, kiteGroup, 0.28, 0.16, 0.08, mat(THREE, "#E6C84C", 0.72), 0, -0.55, 0.28);
        const tail = addBox(THREE, kiteGroup, 0.12, 0.72, 0.05, cream, 0, -0.95, 0.42);
        kiteGroup.position.set(0.45, 3.55, -0.55);
        root.add(kiteGroup);
        const str = addCyl(THREE, root, 0.015, 0.015, 2.35, 4, cream, 0.28, 2.48, -0.45, -0.30, 0, -0.06);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            resetRigPose(rig);
            applyBreath(rig, f, t);
            rig.rightArm.shoulder.rotation.x = -1.1;
            kiteGroup.position.x = 0.35 + Math.sin(p) * 0.28;
            kiteGroup.rotation.z = Math.cos(p) * 0.22;
            tail.rotation.z = Math.sin(p * 2) * 0.35;
            str.rotation.z = -0.06 - Math.sin(p) * 0.08;
        };
    } else if (k === "ballot-box") {
        // Polling booth table + wooden slotted ballot box + two generic candidate poster boards
        addBox(THREE, root, 1.95, 0.78, 0.92, wood, 0, 0.39, 0);
        addBox(THREE, root, 2.04, 0.08, 1.00, cream, 0, 0.80, 0);
        // Slotted wooden ballot box
        addBox(THREE, root, 0.54, 0.52, 0.54, darkWood, 0, 1.10, 0);
        addBox(THREE, root, 0.26, 0.04, 0.08, mat(THREE, "#1A1816", 0.9), 0, 1.37, 0);
        // Generic colour-coded poster easel beside it (zero real slogans)
        addBox(THREE, root, 0.08, 1.65, 0.08, darkWood, -1.25, 0.82, -0.3);
        addBox(THREE, root, 0.08, 1.65, 0.08, darkWood, -0.75, 0.82, -0.3);
        addBox(THREE, root, 0.72, 0.82, 0.08, cream, -1.0, 1.34, -0.25);
        addBox(THREE, root, 0.30, 0.62, 0.09, blue, -1.16, 1.34, -0.24);
        addBox(THREE, root, 0.30, 0.62, 0.09, mat(THREE, "#C89A38", 0.85), -0.84, 1.34, -0.24);
    } else if (k === "bread-queue") {
        // Bread counter with loaves + two waiting civilians shifting in queue
        addBox(THREE, root, 2.25, 0.76, 0.78, wood, 0, 0.38, -0.68);
        addBox(THREE, root, 2.35, 0.08, 0.88, cream, 0, 0.78, -0.68);
        for (let i = 0; i < 4; i++) {
            addBox(THREE, root, 0.36, 0.18, 0.26, mat(THREE, "#B88446", 0.88), -0.75 + i * 0.5, 0.90, -0.68);
        }
        const p1 = makeCivilian(THREE, materials, { coat: "#5C6872", accent: "#3C3A36", hat: "flatcap", seed: 8118 });
        const p2 = makeCivilian(THREE, materials, { coat: "#7C524A", accent: "#D8D0C0", hat: "headscarf", seed: 8119 });
        p1.root.position.set(-0.55, 0, 0.55);
        p2.root.position.set(0.55, 0, 0.82);
        root.add(p1.root, p2.root);
        update = (_a, f, t) => {
            resetRigPose(p1); resetRigPose(p2);
            applyBreath(p1, f, t); applyBreath(p2, (f + 1) % t, t);
            p1.root.position.x = -0.55 + Math.sin((f / t) * Math.PI * 2) * 0.08;
        };
    } else if (k === "protester") {
        const rig = makeCivilian(THREE, materials, { coat: "#5D5852", accent: "#3D3834", hat: "flatcap", seed: 8120 });
        const sign = new THREE.Group();
        addBox(THREE, sign, 0.08, 2.0, 0.08, darkWood, 0, 0.98, 0);
        const board = new THREE.Group();
        board.position.set(0, 1.98, 0);
        board.rotation.x = -0.68;
        addBox(THREE, board, 1.28, 0.78, 0.08, cream, 0, 0, 0);
        // Generic painted stripes only (no real-world slogans or brands)
        addBox(THREE, board, 0.92, 0.16, 0.10, red, 0, 0.16, 0);
        addBox(THREE, board, 0.74, 0.11, 0.10, iron, 0, -0.14, 0);
        sign.add(board);
        sign.position.set(0.72, 0.32, -0.18);
        root.add(rig.root, sign);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            resetRigPose(rig);
            applyWalkPose(rig, f, t);
            rig.rightArm.shoulder.rotation.x = -1.35;
            sign.position.y = 0.32 + Math.abs(Math.sin(p)) * 0.18;
            sign.rotation.z = Math.sin(p) * 0.08;
        };
    } else if (k === "refugee-handcart") {
        const rig = makeCivilian(THREE, materials, { coat: "#5A554C", accent: "#7E7262", hat: "headscarf", seed: 8121 });
        rig.root.position.set(0, 0, 1.05);
        const cart = new THREE.Group();
        addBox(THREE, cart, 1.25, 0.42, 1.72, wood, 0, 0.56, -0.35);
        // Bundled quilts, suitcase & tin pot
        addBox(THREE, cart, 1.02, 0.48, 0.78, mat(THREE, "#B05D48", 0.90), -0.05, 0.96, -0.62);
        addBox(THREE, cart, 0.68, 0.40, 0.54, mat(THREE, "#C8B68C", 0.84), 0.14, 0.94, 0.10, 0.08, 0.2, 0);
        addCyl(THREE, cart, 0.20, 0.20, 0.32, 10, mat(THREE, "#AEB6BE", 0.42, 0.68), -0.34, 1.26, -0.45);
        for (const sx of [-0.52, 0.52]) {
            addBox(THREE, cart, 0.07, 0.07, 1.2, darkWood, sx, 0.62, 0.68, -0.15, 0, 0);
        }
        const wheels = [];
        for (const sx of [-0.72, 0.72]) {
            wheels.push(addCyl(THREE, cart, 0.42, 0.42, 0.12, 12, darkWood, sx, 0.42, -0.35, 0, 0, Math.PI / 2));
        }
        root.add(cart, rig.root);
        update = (_a, f, t) => {
            resetRigPose(rig);
            applyWalkPose(rig, f, t);
            rig.rightArm.shoulder.rotation.x = -0.85;
            rig.leftArm.shoulder.rotation.x = -0.85;
            wheels.forEach((w) => { w.rotation.x = (f / t) * Math.PI * 2; });
        };
    } else if (k === "white-flag") {
        addBox(THREE, root, 0.48, 0.14, 0.48, stone, 0, 0.07, 0);
        addCyl(THREE, root, 0.06, 0.08, 3.15, 8, darkWood, 0, 1.58, 0);
        const flagSegs = [];
        for (let i = 0; i < 4; i++) {
            const seg = addBox(THREE, root, 0.34, 0.86, 0.05, mat(THREE, "#F4F2EC", 0.78), 0.17 + i * 0.32, 2.66, 0);
            flagSegs.push(seg);
        }
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            flagSegs.forEach((s, i) => { s.position.z = Math.sin(p - i * 0.85) * 0.11 * (i + 0.4) * 0.45; });
        };
    } else if (k === "street-barricade") {
        // Overturned timber cart, planks, barrels & cobbles
        for (const sx of [-1.2, 1.15]) {
            addCyl(THREE, root, 0.32, 0.32, 0.86, 10, darkWood, sx, 0.43, 0.12);
        }
        addBox(THREE, root, 3.15, 0.24, 0.16, wood, 0, 0.62, -0.05, 0.12, 0.04, 0.08);
        addBox(THREE, root, 2.95, 0.24, 0.16, darkWood, -0.08, 0.96, -0.10, -0.1, -0.06, -0.09);
        addBox(THREE, root, 2.55, 0.22, 0.16, wood, 0.12, 1.24, -0.04, 0.08, 0.05, 0.12);
        // Scattered cobbles & wheel
        for (let i = 0; i < 6; i++) {
            addBox(THREE, root, 0.36, 0.24, 0.30, stone, -1.0 + i * 0.42, 0.12, 0.42 + (i % 2) * 0.18, 0.1, i * 0.4, 0);
        }
        addCyl(THREE, root, 0.42, 0.42, 0.12, 12, wood, -0.2, 0.52, 0.38, Math.PI / 2 - 0.35, 0, 0.2);
    } else if (k === "flood-boat") {
        // Wooden rowboat sitting on water ripple ring with animating oars
        const ripple = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.48, 20), waterMat);
        ripple.rotation.x = -Math.PI / 2; ripple.position.y = 0.04;
        root.add(ripple);
        const hull = new THREE.Group();
        addBox(THREE, hull, 1.18, 0.44, 2.55, wood, 0, 0.26, 0);
        addBox(THREE, hull, 0.96, 0.22, 2.05, darkWood, 0, 0.39, 0);
        // Bow & stern taper
        addCyl(THREE, hull, 0.58, 0.34, 0.44, 6, wood, 0, 0.26, -1.32);
        addCyl(THREE, hull, 0.54, 0.34, 0.44, 6, wood, 0, 0.26, 1.32);
        // Thwarts
        addBox(THREE, hull, 1.12, 0.07, 0.32, wood, 0, 0.46, -0.35);
        addBox(THREE, hull, 1.12, 0.07, 0.32, wood, 0, 0.46, 0.42);
        const oarL = addBox(THREE, hull, 1.45, 0.06, 0.12, cream, -0.95, 0.54, 0.08, 0, 0.2, 0.12);
        const oarR = addBox(THREE, hull, 1.45, 0.06, 0.12, cream, 0.95, 0.54, 0.08, 0, -0.2, -0.12);
        root.add(hull);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            oarL.rotation.y = Math.sin(p) * 0.45;
            oarR.rotation.y = -Math.sin(p) * 0.45;
            hull.position.y = Math.sin(p * 2) * 0.04;
            ripple.scale.setScalar(1 + Math.sin(p) * 0.08);
        };
    } else if (k === "sandbag-wall") {
        // 3 courses of stacked burlap sandbags in gentle arc
        for (let row = 0; row < 3; row++) {
            const count = 6 - row;
            for (let i = 0; i < count; i++) {
                const t = count === 1 ? 0 : (i / (count - 1)) - 0.5;
                const x = t * 2.55;
                const z = Math.abs(t) * 0.52;
                const bag = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.36), burlap);
                bag.position.set(x, 0.14 + row * 0.24, z);
                bag.rotation.y = -t * 0.55;
                root.add(bag);
            }
        }
    } else if (k === "broken-water-main") {
        // Trench, broken cast-iron pipe, widening puddle, animated geyser
        addBox(THREE, root, 2.75, 0.16, 1.48, darkWood, 0, 0.08, 0);
        addCyl(THREE, root, 0.22, 0.22, 1.15, 10, iron, -0.95, 0.24, 0, 0, 0, Math.PI / 2);
        addCyl(THREE, root, 0.22, 0.22, 1.15, 10, iron, 0.95, 0.24, 0, 0, 0, Math.PI / 2);
        const puddle = addCyl(THREE, root, 1.42, 1.42, 0.04, 16, waterMat, 0, 0.05, 0);
        const jets = [];
        for (let i = 0; i < 6; i++) {
            const j = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 2) * 0.06, 8, 6), sprayMat);
            root.add(j);
            jets.push(j);
        }
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            puddle.scale.setScalar(0.95 + Math.sin(p) * 0.08);
            jets.forEach((j, i) => {
                const ph = ((f / t) + i / jets.length) % 1;
                const ang = (i / jets.length) * Math.PI * 2;
                j.position.set(Math.cos(ang) * ph * 0.65, 0.28 + Math.sin(ph * Math.PI) * 1.48, Math.sin(ang) * ph * 0.65);
            });
        };
    } else if (k === "well-bucket") {
        // Stone well ring, timber posts, pitched roof, windlass & rope bucket
        addCyl(THREE, root, 0.92, 0.98, 0.72, 12, stone, 0, 0.36, 0);
        addCyl(THREE, root, 0.72, 0.72, 0.14, 12, waterMat, 0, 0.68, 0);
        for (const sx of [-0.84, 0.84]) {
            addBox(THREE, root, 0.14, 1.65, 0.14, darkWood, sx, 1.48, 0);
        }
        // Windlass axle
        const axle = addCyl(THREE, root, 0.08, 0.08, 1.72, 8, wood, 0, 1.68, 0, 0, 0, Math.PI / 2);
        // Pitched wood roof (compact so windlass & bucket remain readable)
        addBox(THREE, root, 2.08, 0.11, 0.82, wood, 0, 2.52, -0.28, 0.62, 0, 0);
        addBox(THREE, root, 2.08, 0.11, 0.82, wood, 0, 2.52, 0.28, -0.62, 0, 0);
        const rope = addCyl(THREE, root, 0.025, 0.025, 0.92, 5, burlap, 0, 1.24, 0.32);
        const bucket = addCyl(THREE, root, 0.22, 0.16, 0.34, 10, darkWood, 0, 0.98, 0.32);
        update = (_a, f, t) => {
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            const y = 0.92 + (0.5 + 0.5 * Math.sin(p)) * 0.42;
            bucket.position.y = y;
            rope.scale.y = Math.max(0.25, (1.68 - y) / 0.92);
            rope.position.y = (1.68 + y) / 2;
            axle.rotation.x = p;
        };
    }

    return { root, applyPose: update };
}
