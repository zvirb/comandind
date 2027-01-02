/**
 * GV81 — 3D HD PBR models for PL06 (acid rain) and PL10 (great smog) moving
 * pictures beside the still pictures of GV28.
 *
 * Style & lighting match RA02 (`ra02Models.mjs`):
 *   - 50° oblique orthographic camera
 *   - Sun (-8, 12, -8), rim (8, 6, 8), ACES Filmic, PCF soft contact shadows
 *   - Zero cartoon black outlines; rich PBR roughness/metalness + CanvasTextures
 *   - Reuses `createInfantryRig` + `createMaterials` for townspeople & flare guide
 *   - 1950s story look: zero mutants, zero walking machines, zero red cross,
 *     zero blood, zero suffering children, zero green crystals.
 */

import { createInfantryRig, resetRigPose, applyWalkPose } from "/hd/infantry-rig.mjs";

const UP = [0, 1, 0];

function makeRng(seed) {
    let state = Math.imul(seed + 1, 2654435761) >>> 0;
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

function makeCanvasTexture(THREE, size, drawFn, { repeat = [1, 1], srgb = true } = {}) {
    const cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext("2d");
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    if (srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/** Generate progressive corrosion/rust painted metal CanvasTexture. */
function makeRustPaintTexture(THREE, baseHex, rustAmount, seed = 101) {
    const rng = makeRng(seed);
    return makeCanvasTexture(THREE, 256, (ctx, S) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, S, S);
        // Subtle panel sheen variation
        for (let i = 0; i < 40; i++) {
            ctx.fillStyle = `rgba(255,255,255,${rng.range(0.01, 0.04)})`;
            ctx.fillRect(rng.range(0, S), rng.range(0, S), rng.range(12, 48), rng.range(8, 32));
        }
        if (rustAmount > 0.001) {
            // Soft oxide blooming from lower sills, joints, and random pits
            const patches = Math.round(14 + rustAmount * 145);
            for (let i = 0; i < patches; i++) {
                // Bias lower band + edges early on, spreading across whole surface as rustAmount -> 1
                const edgeBias = rng.rnd() < 0.65 - rustAmount * 0.3;
                const x = rng.range(0, S);
                const y = edgeBias ? S - rng.range(0, S * (0.28 + rustAmount * 0.72)) : rng.range(0, S);
                const r = rng.range(6, 20 + rustAmount * 36);
                const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
                const darkRust = rng.rnd() < 0.45;
                if (darkRust) {
                    grad.addColorStop(0, `rgba(88, 40, 22, ${0.55 + rustAmount * 0.42})`);
                    grad.addColorStop(0.6, `rgba(128, 60, 26, ${0.38 + rustAmount * 0.35})`);
                    grad.addColorStop(1, "rgba(128, 60, 26, 0)");
                } else {
                    grad.addColorStop(0, `rgba(148, 72, 28, ${0.48 + rustAmount * 0.44})`);
                    grad.addColorStop(0.55, `rgba(176, 94, 34, ${0.32 + rustAmount * 0.34})`);
                    grad.addColorStop(1, "rgba(176, 94, 34, 0)");
                }
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
            }
            // Vertical acid drip streaks
            const drips = Math.round(rustAmount * 26);
            for (let i = 0; i < drips; i++) {
                const x = rng.range(0, S);
                const y0 = rng.range(0, S * 0.5);
                const len = rng.range(24, 96) * (0.5 + rustAmount * 0.8);
                const g = ctx.createLinearGradient(x, y0, x, y0 + len);
                g.addColorStop(0, `rgba(98, 44, 20, ${0.42 * rustAmount})`);
                g.addColorStop(1, "rgba(98, 44, 20, 0)");
                ctx.fillStyle = g;
                ctx.fillRect(x, y0, rng.range(2, 6), len);
            }
        }
    });
}

function makeGlowSprite(THREE, hexInner, hexOuter, scale, opacity = 0.78) {
    const tex = makeCanvasTexture(THREE, 128, (ctx, S) => {
        const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
        g.addColorStop(0.0, hexInner);
        g.addColorStop(0.28, hexOuter);
        g.addColorStop(0.65, "rgba(255, 190, 80, 0.14)");
        g.addColorStop(1.0, "rgba(255, 170, 50, 0.0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
    });
    const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.NormalBlending
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(scale, scale, 1);
    return sp;
}

function makeBrickTexture(THREE, seed = 404) {
    const rng = makeRng(seed);
    return makeCanvasTexture(THREE, 256, (ctx, S) => {
        // Weathered mortar bed
        ctx.fillStyle = "#a39888";
        ctx.fillRect(0, 0, S, S);
        const rows = 12;
        const cols = 6;
        const bh = S / rows;
        const bw = S / cols;
        const palette = ["#a86248", "#96543e", "#b56f52", "#8b4b38", "#ab6c50", "#945742"];
        for (let r = 0; r < rows; r++) {
            const off = (r % 2) * (bw * 0.5);
            for (let c = -1; c <= cols; c++) {
                const x = c * bw + off + 1.5;
                const y = r * bh + 1.5;
                ctx.fillStyle = rng.pick(palette);
                ctx.fillRect(x, y, bw - 3, bh - 3);
                // Subtle soot staining variation
                ctx.fillStyle = `rgba(34, 28, 20, ${rng.range(0.04, 0.18)})`;
                ctx.fillRect(x, y, bw - 3, bh - 3);
            }
        }
        // Damp lower soot wash
        const damp = ctx.createLinearGradient(0, S * 0.55, 0, S);
        damp.addColorStop(0, "rgba(28, 25, 18, 0)");
        damp.addColorStop(1, "rgba(28, 25, 18, 0.30)");
        ctx.fillStyle = damp;
        ctx.fillRect(0, S * 0.55, S, S * 0.45);
    }, { repeat: [2, 1] });
}

function makeLimestoneTexture(THREE, erosion, seed = 606) {
    const rng = makeRng(seed);
    return makeCanvasTexture(THREE, 256, (ctx, S) => {
        // Clean pale limestone drifts darker olive-grey as acid wears it
        const r = Math.round(216 - erosion * 72);
        const g = Math.round(210 - erosion * 74);
        const b = Math.round(194 - erosion * 82);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(0, 0, S, S);
        // Fine sedimentary grain
        for (let i = 0; i < 240; i++) {
            const tone = rng.rnd() < 0.5 ? 255 : 70;
            ctx.fillStyle = `rgba(${tone},${tone - 4},${tone - 10},${rng.range(0.02, 0.08)})`;
            ctx.fillRect(rng.range(0, S), rng.range(0, S), rng.range(2, 10), rng.range(1, 3));
        }
        if (erosion > 0.02) {
            // Acid runoff streaks flowing vertically down stone
            const streaks = Math.round(8 + erosion * 36);
            for (let i = 0; i < streaks; i++) {
                const x = rng.range(0, S);
                const w = rng.range(2, 10 + erosion * 8);
                const len = rng.range(45, S * (0.45 + erosion * 0.55));
                const gr = ctx.createLinearGradient(x, 0, x, len);
                gr.addColorStop(0, `rgba(68, 66, 52, ${0.22 + erosion * 0.48})`);
                gr.addColorStop(1, "rgba(68, 66, 52, 0)");
                ctx.fillStyle = gr;
                ctx.fillRect(x, 0, w, len);
            }
            // Acid pitting pores
            const pits = Math.round(erosion * 160);
            for (let i = 0; i < pits; i++) {
                ctx.fillStyle = `rgba(52, 50, 42, ${0.2 + erosion * 0.42})`;
                ctx.beginPath();
                ctx.arc(rng.range(0, S), rng.range(0, S), rng.range(0.8, 3.2), 0, Math.PI * 2);
                ctx.fill();
            }
        }
    });
}

function makeWaterTexture(THREE, { milky = 0, murky = 0, phase = 0, seed = 808 } = {}) {
    const rng = makeRng(seed);
    return makeCanvasTexture(THREE, 256, (ctx, S) => {
        // Base blends from clear teal-blue -> olive-murky (acid pond) or chalky milky-white (lime)
        const cr = Math.round(44 * (1 - murky) + 86 * murky);
        const cg = Math.round(112 * (1 - murky) + 106 * murky);
        const cb = Math.round(138 * (1 - murky) + 82 * murky);
        const mr = Math.round(cr * (1 - milky) + 232 * milky);
        const mg = Math.round(cg * (1 - milky) + 236 * milky);
        const mb = Math.round(cb * (1 - milky) + 230 * milky);
        ctx.fillStyle = `rgb(${mr},${mg},${mb})`;
        ctx.fillRect(0, 0, S, S);

        // Soft caustic/ripple bands
        for (let i = 0; i < 18; i++) {
            const x = rng.range(0, S);
            const y = (rng.range(0, S) + phase * 32) % S;
            const rx = rng.range(16, 48);
            const ry = rng.range(5, 14);
            ctx.fillStyle = milky > 0.35
                ? `rgba(255,255,252,${0.18 + milky * 0.25})`
                : `rgba(145,212,226,${0.14 * (1 - murky * 0.5)})`;
            ctx.beginPath();
            ctx.ellipse(x, y, rx, ry, rng.range(-0.2, 0.2), 0, Math.PI * 2);
            ctx.fill();
        }
        // Swirling chalk wisps when milky > 0 (clearing pulls from rim inward)
        if (milky > 0.04) {
            const wisps = Math.round(8 + milky * 22);
            for (let i = 0; i < wisps; i++) {
                const ang = rng.range(0, Math.PI * 2) + phase * 0.8;
                const rad = rng.range(0, S * 0.34 * (0.45 + 0.55 * milky));
                const cx = S * 0.5 + Math.cos(ang) * rad;
                const cy = S * 0.5 + Math.sin(ang) * rad;
                const r = rng.range(18, 48) * (0.4 + 0.6 * milky);
                const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                gr.addColorStop(0, `rgba(244,247,242,${Math.min(0.92, milky * 0.95)})`);
                gr.addColorStop(1, "rgba(244,247,242,0)");
                ctx.fillStyle = gr;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    });
}

function solid(THREE, hex, rough = 0.88, metal = 0, flat = true) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, flatShading: flat });
}

function smoothMat(THREE, hex, rough = 0.55, metal = 0.25) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, flatShading: false });
}

function addMesh(parent, THREE, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
}

function addLimb(parent, THREE, a, b, ra, rb, mat, segs = 7) {
    const d = b.clone().sub(a);
    const len = d.length();
    if (len < 1e-4) return null;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, len, segs), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(...UP), d.normalize());
    parent.add(m);
    return m;
}

function stripMilitaryGear(rig) {
    rig.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.visible = false;
            delete obj.userData.team;
        }
        if (obj.isMesh && obj.geometry?.parameters?.width === 0.44 && obj.position.z < -0.2) {
            obj.visible = false; // strip visor
        }
    });
    if (rig.backpackMount) rig.backpackMount.clear();
}

function addCivilianHat(THREE, headMount, hatKind, hex) {
    headMount.clear();
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, metalness: 0.04 });
    if (hatKind === "flatcap") {
        addMesh(headMount, THREE, new THREE.BoxGeometry(0.66, 0.16, 0.72), m, 0, 0.08, 0.02);
        addMesh(headMount, THREE, new THREE.BoxGeometry(0.58, 0.05, 0.25), m, 0, 0.01, -0.35, 0.1, 0, 0);
    } else if (hatKind === "headscarf") {
        addMesh(headMount, THREE, new THREE.BoxGeometry(0.74, 0.66, 0.72), m, 0, -0.10, 0.08);
    } else {
        // Classic 1950s fedora
        addMesh(headMount, THREE, new THREE.CylinderGeometry(0.52, 0.56, 0.05, 12), m, 0, 0.02, 0);
        addMesh(headMount, THREE, new THREE.CylinderGeometry(0.30, 0.35, 0.28, 10), m, 0, 0.17, 0);
    }
}

/* ==================== 1. ACID TREE DECLINE (3-STEP CURL / BROWN / FALL) ==================== */

function buildAcidTree(THREE, animName, frameIndex, seed) {
    const rng = makeRng(seed + 11);
    const { rnd, range, pick } = rng;
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const root = new THREE.Group();

    let stage = 0; // 0=healthy, 1=curl, 2=brown, 3=fall
    let t = 0;
    if (animName === "healthy") {
        stage = 0; t = frameIndex / 3;
    } else if (animName === "step1-curl") {
        stage = 1; t = frameIndex / 3;
    } else if (animName === "step2-brown") {
        stage = 2; t = frameIndex / 3;
    } else {
        stage = 3; t = frameIndex / 5;
    }

    // Bark shifts drier & slightly acid-bleached on late stage
    const barkHex = stage >= 3 ? "#4c3e33" : stage === 2 ? "#554434" : "#5b4836";
    const barkMat = solid(THREE, barkHex, 0.94);

    // Flared roots & main curved RA02 oak trunk (fixed seed so frames stay aligned!)
    const trRng = makeRng(5011);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + trRng.range(-0.3, 0.3);
        addLimb(root, THREE, V(Math.cos(a) * 0.65, 0.02, Math.sin(a) * 0.65), V(0, 0.65, 0), 0.14, 0.22, barkMat);
    }
    const sway = animName === "healthy" ? Math.sin(t * Math.PI * 2) * 0.09 : Math.sin(frameIndex * 1.4) * 0.03;
    const trunkTop = V(sway * 0.5, 2.55, 0.06);
    addLimb(root, THREE, V(0, 0, 0), V(0.06, 1.35, 0.04), 0.30, 0.24, barkMat);
    addLimb(root, THREE, V(0.06, 1.35, 0.04), trunkTop, 0.24, 0.19, barkMat);

    const clumps = [];
    const limbCount = 5;
    for (let i = 0; i < limbCount; i++) {
        const a = (i / limbCount) * Math.PI * 2 + trRng.range(-0.22, 0.22);
        const reach = trRng.range(1.35, 2.05);
        const droop = stage === 0 ? 0 : stage === 1 ? 0.16 : stage === 2 ? 0.26 : 0.32;
        const end = V(Math.cos(a) * reach + sway, 3.35 + trRng.range(0.15, 0.95) - droop, Math.sin(a) * reach);
        const mid = trunkTop.clone().lerp(end, 0.52).add(V(trRng.range(-0.15, 0.15), 0.24, trRng.range(-0.15, 0.15)));
        addLimb(root, THREE, trunkTop, mid, 0.14, 0.10, barkMat);
        addLimb(root, THREE, mid, end, 0.10, 0.055, barkMat);
        // Fine outer twigs revealed as leaves fall
        for (let k = 0; k < 2; k++) {
            const ta = a + (k === 0 ? -0.55 : 0.55);
            const twig = end.clone().add(V(Math.cos(ta) * 0.65, trRng.range(0.12, 0.45) - droop * 0.4, Math.sin(ta) * 0.65));
            addLimb(root, THREE, end, twig, 0.055, 0.028, barkMat);
        }
        clumps.push({ center: end, r: trRng.range(1.02, 1.34) });
    }
    clumps.push({ center: V(sway, 4.35 - (stage >= 2 ? 0.2 : 0), 0), r: 1.48 });

    // Foliage colour & density & curl geometry per stage
    const healthyCols = ["#4d6a33", "#5a7a3a", "#668743", "#456030"];
    const curlCols = ["#747a36", "#8c8334", "#967a32", "#626b32"];
    const brownCols = ["#7d562c", "#6a4424", "#8e6632", "#553821"];
    const deadCols = ["#634224", "#4f341d", "#744e29", "#422b18"];

    const colors = stage === 0 ? healthyCols : stage === 1 ? curlCols : stage === 2 ? brownCols : deadCols;
    const leafKeep = stage === 0 ? 1.0 : stage === 1 ? 0.86 : stage === 2 ? 0.48 : Math.max(0, 0.42 * (1.0 - t * 1.05));
    // Hide opaque inner core spheres once foliage thins out so zero "lollipop balls" appear!
    const coreKeep = stage === 0 ? 0.80 : stage === 1 ? 0.54 : 0.0;

    // Shared kite leaf geometry batch (RA02 technique)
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
    const kite = (at, dir, n, len, wide, curlAmt, hex, tone) => {
        const side = V().crossVectors(dir, n);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize().multiplyScalar((wide * (1.0 - curlAmt * 0.45)) / 2);
        const mid = at.clone().addScaledVector(dir, len * 0.48).add(V(0, -curlAmt * len * 0.36, 0));
        const tip = at.clone().addScaledVector(dir, len * (1.0 - curlAmt * 0.22)).add(V(0, -curlAmt * len * 0.72, 0));
        tri(at, mid.clone().add(side), tip, n, hex, tone);
        tri(at, tip, mid.clone().sub(side), n, hex, tone);
    };

    const curlAmt = stage === 0 ? 0.0 : stage === 1 ? 0.48 : stage === 2 ? 0.74 : 0.88;
    const fRng = makeRng(8201);
    const onSphere = () => {
        const y = fRng.range(-1, 1);
        const a = fRng.range(0, Math.PI * 2);
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        return V(Math.cos(a) * r, y, Math.sin(a) * r);
    };

    for (const cl of clumps) {
        if (coreKeep > 0.06) {
            const coreMat = solid(THREE, new THREE.Color(fRng.pick(colors)).multiplyScalar(0.68), 0.96);
            const g = new THREE.IcosahedronGeometry(cl.r * coreKeep, 1);
            const m = addMesh(root, THREE, g, coreMat, cl.center.x, cl.center.y, cl.center.z);
            m.scale.set(1.0, 0.76, 1.0);
        }
        const total = 115;
        for (let i = 0; i < total; i++) {
            const n = onSphere();
            const keepRoll = fRng.rnd();
            const reach = cl.r * fRng.range(0.74, 1.08);
            const baseDir = V(n.x + fRng.range(-0.9, 0.9), n.y * 0.35 + fRng.range(-0.6, 0.4), n.z + fRng.range(-0.9, 0.9)).normalize();
            const lColor = fRng.pick(colors);
            const lTone = fRng.range(0.84, 1.14) * (0.78 + 0.25 * n.y);
            if (keepRoll < leafKeep) {
                const p = cl.center.clone().add(V(n.x * reach, n.y * reach * 0.80, n.z * reach));
                kite(p, baseDir, n.clone().normalize(), 0.34 * fRng.range(0.75, 1.25), 0.24 * fRng.range(0.7, 1.15), curlAmt, lColor, lTone);
            } else if (stage >= 2) {
                // Falling curled leaves drifting downward between canopy & ground
                const dropFrac = stage === 2 ? fRng.range(0.15, 0.95) : Math.min(1.0, 0.12 + t * 0.88 + fRng.range(-0.2, 0.25));
                const py = Math.max(0.05, cl.center.y * (1.0 - dropFrac) + 0.04);
                const driftX = Math.sin(dropFrac * 8.0 + i) * 0.35;
                const p = V(cl.center.x + n.x * reach * 1.15 + driftX, py, cl.center.z + n.z * reach * 1.15);
                if (py < 0.09) {
                    kite(p, V(Math.cos(i), 0.05, Math.sin(i)).normalize(), V(0, 1, 0), 0.24, 0.16, 0.3, lColor, lTone * 0.88);
                } else if (fRng.rnd() < (stage === 3 ? 0.55 : 0.28)) {
                    kite(p, V(Math.cos(i + t * 6), -0.35, Math.sin(i + t * 6)).normalize(), V(0.2, 0.9, 0.2).normalize(), 0.24, 0.15, 0.72, lColor, lTone);
                }
            }
        }
    }

    // Extra dense fallen brown leaf ring on ground in step 2 & step 3
    if (stage >= 2) {
        const litterCount = stage === 2 ? 42 : Math.round(62 + t * 88);
        for (let i = 0; i < litterCount; i++) {
            const a = range(0, Math.PI * 2);
            const r = range(0.35, 2.75) * Math.sqrt(rnd() * 0.7 + 0.3);
            const p = V(Math.cos(a) * r, 0.03 + rnd() * 0.03, Math.sin(a) * r);
            kite(p, V(Math.cos(a * 3.1), 0.04, Math.sin(a * 3.1)).normalize(), V(0, 1, 0), range(0.18, 0.30), range(0.11, 0.20), 0.2, pick(deadCols), range(0.82, 1.08));
        }
    }

    if (pos.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
        mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
                "#include <normal_fragment_begin>",
                "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;"
            );
        };
        addMesh(root, THREE, g, mat);
    }

    return root;
}

/* ==================== 2. SPREADING RUST: VEHICLE, PIPE, PYLON ==================== */

function rustAmountOf(animName, frameIndex, total) {
    if (animName === "clean") return 0.0;
    if (animName === "rusted") return 1.0;
    return Math.min(1.0, (frameIndex + 0.35) / Math.max(1, total - 0.3));
}

function buildRustVehicle(THREE, animName, frameIndex, seed) {
    const rAmt = rustAmountOf(animName, frameIndex, 6);
    const root = new THREE.Group();
    const car = new THREE.Group();
    car.rotation.y = 0.62;
    root.add(car);

    const paintTex = makeRustPaintTexture(THREE, "#49647a", rAmt, 1201);
    const roofTex = makeRustPaintTexture(THREE, "#5a7488", Math.min(1, rAmt * 1.15), 1207);
    const bodyMat = new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.45 + rAmt * 0.48, metalness: 0.25 * (1 - rAmt * 0.7) });
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.45 + rAmt * 0.48, metalness: 0.22 * (1 - rAmt * 0.7) });
    const chromeCol = new THREE.Color("#c8ced0").lerp(new THREE.Color("#7d482b"), rAmt * 0.85);
    const chromeMat = new THREE.MeshStandardMaterial({ color: chromeCol, roughness: 0.28 + rAmt * 0.64, metalness: 0.88 - rAmt * 0.68 });
    const glassMat = smoothMat(THREE, rAmt > 0.6 ? "#4c514c" : "#344854", 0.22 + rAmt * 0.45, 0.52 * (1 - rAmt * 0.5));
    const tyreMat = smoothMat(THREE, "#222426", 0.94, 0.04);
    const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#a8aeb2").lerp(new THREE.Color("#7c4428"), rAmt * 0.9), roughness: 0.4 + rAmt * 0.5, metalness: 0.7 - rAmt * 0.5 });

    const L = 2.95, W = 1.28;
    // Rounded pontoon 1950s slab-side body
    const shape = new THREE.Shape();
    shape.moveTo(-L * 0.48, 0.22);
    shape.quadraticCurveTo(-L * 0.51, 0.58, -L * 0.40, 0.74);
    shape.lineTo(-L * 0.10, 0.78);
    shape.lineTo(L * 0.16, 0.78);
    shape.quadraticCurveTo(L * 0.46, 0.76, L * 0.51, 0.44);
    shape.quadraticCurveTo(L * 0.52, 0.24, L * 0.44, 0.22);
    shape.lineTo(-L * 0.48, 0.22);
    const extrude = new THREE.ExtrudeGeometry(shape, { depth: W - 0.12, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3 });
    extrude.translate(0, 0, -(W - 0.12) / 2);
    addMesh(car, THREE, extrude, bodyMat);

    // Classic curved cabin & windows (tucked cleanly onto pontoon beltline)
    const rShape = new THREE.Shape();
    rShape.moveTo(-0.82, 0.0);
    rShape.quadraticCurveTo(-0.08, 0.18, 0.56, 0.0);
    rShape.lineTo(0.56, -0.05);
    rShape.lineTo(-0.82, -0.05);
    const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: W * 0.78, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
    rGeo.translate(0, 0, -(W * 0.78) / 2);
    addMesh(car, THREE, rGeo, roofMat, -0.14, 1.15, 0);

    addMesh(car, THREE, new THREE.BoxGeometry(1.16, 0.38, W * 0.78), glassMat, -0.18, 0.96, 0);
    // Pillars
    for (const [px, tilt] of [[0.38, 0.24], [-0.16, 0.02], [-0.74, -0.22]]) {
        for (const sz of [-1, 1]) {
            addMesh(car, THREE, new THREE.BoxGeometry(0.075, 0.42, 0.075), bodyMat, px, 0.95, sz * W * 0.395, sz * 0.10, 0, tilt);
        }
    }

    // Chrome bumpers, grille bars & round headlamps
    addMesh(car, THREE, new THREE.CylinderGeometry(0.08, 0.08, W * 1.04, 10), chromeMat, L * 0.50, 0.30, 0, Math.PI / 2, 0, 0);
    addMesh(car, THREE, new THREE.CylinderGeometry(0.08, 0.08, W * 1.02, 10), chromeMat, -L * 0.49, 0.30, 0, Math.PI / 2, 0, 0);
    for (let g = 0; g < 3; g++) {
        addMesh(car, THREE, new THREE.BoxGeometry(0.08, 0.045, W * 0.52), chromeMat, L * 0.51, 0.45 + g * 0.08, 0);
    }
    for (const sz of [-1, 1]) {
        addMesh(car, THREE, new THREE.CylinderGeometry(0.10, 0.11, 0.12, 12), chromeMat, L * 0.49, 0.58, sz * W * 0.34, 0, 0, Math.PI / 2);
        addMesh(car, THREE, new THREE.CylinderGeometry(0.075, 0.075, 0.14, 10), glassMat, L * 0.50, 0.58, sz * W * 0.34, 0, 0, Math.PI / 2);
    }

    // Smooth photographic corrosion via CanvasTexture (zero lumpy pancake blisters!)
    if (rAmt > 0.45) {
        const rustChipMat = solid(THREE, "#7a3b1e", 0.96, 0.08);
        const chips = [
            [0.86, 0.28, 0.62],
            [-0.95, 0.28, 0.62],
            [0.52, 0.30, -0.62]
        ];
        for (const [cx, cy, cz] of chips) {
            addMesh(car, THREE, new THREE.BoxGeometry(0.18 * rAmt, 0.08, 0.03), rustChipMat, cx, cy, cz);
        }
    }

    // 4 wheels
    for (const wx of [-L * 0.30, L * 0.30]) {
        for (const wz of [-W * 0.48, W * 0.48]) {
            addMesh(car, THREE, new THREE.CylinderGeometry(0.24, 0.24, 0.16, 14), tyreMat, wx, 0.24, wz, Math.PI / 2, 0, 0);
            addMesh(car, THREE, new THREE.CylinderGeometry(0.14, 0.14, 0.19, 12), rimMat, wx, 0.24, wz, Math.PI / 2, 0, 0);
        }
    }
    return root;
}

function buildRustPipe(THREE, animName, frameIndex) {
    const rAmt = rustAmountOf(animName, frameIndex, 6);
    const root = new THREE.Group();
    const pipeTex = makeRustPaintTexture(THREE, "#6b7c84", rAmt, 1409);
    const flangeTex = makeRustPaintTexture(THREE, "#56636a", Math.min(1, rAmt * 1.25), 1419);
    const pipeMat = new THREE.MeshStandardMaterial({ map: pipeTex, roughness: 0.42 + rAmt * 0.52, metalness: 0.48 * (1 - rAmt * 0.72) });
    const flangeMat = new THREE.MeshStandardMaterial({ map: flangeTex, roughness: 0.48 + rAmt * 0.46, metalness: 0.52 * (1 - rAmt * 0.72) });
    const valveCol = new THREE.Color("#b43b2c").lerp(new THREE.Color("#6b321c"), rAmt * 0.85);
    const valveMat = smoothMat(THREE, valveCol, 0.55 + rAmt * 0.38, 0.22);
    const concCol = new THREE.Color("#9e9b90").lerp(new THREE.Color("#73624d"), rAmt * 0.58);
    const concMat = solid(THREE, concCol, 0.94);

    // Concrete pipe saddle cradles
    for (const cx of [-1.18, 1.18]) {
        addMesh(root, THREE, new THREE.BoxGeometry(0.46, 0.58, 0.86), concMat, cx, 0.29, 0);
        addMesh(root, THREE, new THREE.BoxGeometry(0.62, 0.16, 1.02), concMat, cx, 0.08, 0);
    }
    // Main horizontal pipe barrel
    addMesh(root, THREE, new THREE.CylinderGeometry(0.32, 0.32, 3.25, 16), pipeMat, 0, 0.82, 0, 0, 0, Math.PI / 2);
    // Vertical feeder riser on left end
    addMesh(root, THREE, new THREE.CylinderGeometry(0.24, 0.24, 1.05, 14), pipeMat, -1.42, 0.52, 0);
    addMesh(root, THREE, new THREE.SphereGeometry(0.32, 12, 10), flangeMat, -1.42, 0.82, 0);
    // Bolted flanges along run
    for (const fx of [-0.62, 0.42, 1.48]) {
        addMesh(root, THREE, new THREE.CylinderGeometry(0.43, 0.43, 0.14, 14), flangeMat, fx, 0.82, 0, 0, 0, Math.PI / 2);
        for (let b = 0; b < 6; b++) {
            const ang = (b / 6) * Math.PI * 2;
            addMesh(root, THREE, new THREE.CylinderGeometry(0.036, 0.036, 0.20, 6), flangeMat, fx, 0.82 + Math.sin(ang) * 0.37, Math.cos(ang) * 0.37, 0, 0, Math.PI / 2);
        }
    }
    // Gate valve stem & handwheel
    addMesh(root, THREE, new THREE.CylinderGeometry(0.11, 0.14, 0.44, 10), flangeMat, 0.42, 1.24, 0);
    addMesh(root, THREE, new THREE.CylinderGeometry(0.04, 0.04, 0.38, 8), flangeMat, 0.42, 1.54, 0);
    const wheel = addMesh(root, THREE, new THREE.TorusGeometry(0.28, 0.042, 8, 16), valveMat, 0.42, 1.72, 0, Math.PI / 2, 0, 0);
    for (let s = 0; s < 4; s++) {
        const sp = addMesh(root, THREE, new THREE.BoxGeometry(0.52, 0.04, 0.04), valveMat, 0.42, 1.72, 0, 0, (s / 4) * Math.PI, 0);
        sp.castShadow = true;
    }
    wheel.castShadow = true;
    // Rust drip puddle stain on ground beneath leaking middle flange
    if (rAmt > 0.25) {
        const puddle = addMesh(root, THREE, new THREE.CircleGeometry(0.28 + rAmt * 0.36, 16), solid(THREE, "#6e3418", 0.96), -0.62, 0.02, 0, -Math.PI / 2, 0, 0);
        puddle.scale.set(1.25, 0.85, 1);
    }
    return root;
}

function buildRustPylon(THREE, animName, frameIndex) {
    const rAmt = rustAmountOf(animName, frameIndex, 6);
    const root = new THREE.Group();
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

    // Bottom-to-top rust gradient so corrosion climbs up the steel lattice!
    const steelMatAt = (heightFrac) => {
        const localRust = Math.max(0, Math.min(1, rAmt * 1.45 - heightFrac * 0.55));
        const col = new THREE.Color("#909aa0").lerp(new THREE.Color("#7c3c1e"), localRust);
        return new THREE.MeshStandardMaterial({ color: col, roughness: 0.38 + localRust * 0.54, metalness: 0.72 - localRust * 0.58 });
    };
    const concMat = solid(THREE, new THREE.Color("#9c9a92").lerp(new THREE.Color("#755f49"), rAmt * 0.55), 0.95);
    const insMat = smoothMat(THREE, new THREE.Color("#e4e6df").lerp(new THREE.Color("#8f785c"), rAmt * 0.45), 0.25 + rAmt * 0.4, 0.05);

    const tiers = [
        [0.0, 0.78],
        [1.15, 0.56],
        [2.30, 0.38],
        [3.35, 0.24],
        [4.20, 0.14]
    ];
    // Concrete footings
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            addMesh(root, THREE, new THREE.BoxGeometry(0.32, 0.26, 0.32), concMat, sx * 0.78, 0.13, sz * 0.78);
        }
    }
    // 4 tapered legs + X-bracing per tier
    for (let i = 0; i < tiers.length - 1; i++) {
        const [y0, w0] = tiers[i];
        const [y1, w1] = tiers[i + 1];
        const m = steelMatAt(i / (tiers.length - 1));
        const corners = (w, y) => [V(-w, y, -w), V(w, y, -w), V(w, y, w), V(-w, y, w)];
        const c0 = corners(w0, y0);
        const c1 = corners(w1, y1);
        for (let k = 0; k < 4; k++) {
            addLimb(root, THREE, c0[k], c1[k], 0.055, 0.048, m, 6);
            // Horizontal ring bar
            addLimb(root, THREE, c1[k], c1[(k + 1) % 4], 0.036, 0.036, m, 5);
            // Diagonal X braces
            addLimb(root, THREE, c0[k], c1[(k + 1) % 4], 0.028, 0.028, m, 4);
            addLimb(root, THREE, c0[(k + 1) % 4], c1[k], 0.028, 0.028, m, 4);
        }
    }
    // Lower & upper crossarms + hanging ceramic insulators
    const armConfigs = [
        { y: 2.85, span: 1.48, hFrac: 0.68 },
        { y: 3.72, span: 1.12, hFrac: 0.88 }
    ];
    for (const { y, span, hFrac } of armConfigs) {
        const m = steelMatAt(hFrac);
        addLimb(root, THREE, V(-span, y, 0), V(span, y, 0), 0.042, 0.042, m, 6);
        addLimb(root, THREE, V(-0.32, y + 0.34, 0), V(-span, y, 0), 0.028, 0.028, m, 4);
        addLimb(root, THREE, V(0.32, y + 0.34, 0), V(span, y, 0), 0.028, 0.028, m, 4);
        for (const sx of [-1, 1]) {
            // 3 stacked porcelain disc insulators hanging below each tip
            const tx = sx * span;
            addLimb(root, THREE, V(tx, y, 0), V(tx, y - 0.34, 0), 0.018, 0.018, m, 4);
            for (let d = 0; d < 3; d++) {
                addMesh(root, THREE, new THREE.CylinderGeometry(0.085, 0.095, 0.042, 10), insMat, tx, y - 0.12 - d * 0.085, 0);
            }
        }
    }
    // Peak spire cap
    addLimb(root, THREE, V(0, 4.20, 0), V(0, 4.55, 0), 0.04, 0.016, steelMatAt(1.0), 6);
    return root;
}

/* ==================== 3. STONE FIGURE LOSING ITS FACE ==================== */

function buildStoneFigure(THREE, animName, frameIndex) {
    let e = 0.0;
    if (animName === "stage0-clean") e = 0.0;
    else if (animName === "stage1-pitted") e = 0.34;
    else if (animName === "stage2-worn") e = 0.68;
    else if (animName === "stage3-eroded") e = 1.0;
    else e = frameIndex / 5;

    const root = new THREE.Group();
    const stoneTex = makeLimestoneTexture(THREE, e, 1601);
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.78 + e * 0.18, metalness: 0.02 });
    const darkStoneMat = solid(THREE, new THREE.Color("#b4ae9f").lerp(new THREE.Color("#686355"), e), 0.92);

    // Tiered civic stone plinth
    addMesh(root, THREE, new THREE.BoxGeometry(1.16, 0.24, 1.08), darkStoneMat, 0, 0.12, 0);
    addMesh(root, THREE, new THREE.BoxGeometry(0.92, 0.78, 0.86), stoneMat, 0, 0.62, 0);
    addMesh(root, THREE, new THREE.BoxGeometry(1.04, 0.14, 0.98), darkStoneMat, 0, 1.06, 0);

    // Classical draped stone figure standing facing slightly toward camera (+Z!)
    const fig = new THREE.Group();
    fig.position.set(0, 1.13, 0);
    fig.rotation.y = 0.24;
    root.add(fig);

    // Flowing robe lower skirt & torso
    const skirtScale = 1.0 - e * 0.05;
    addMesh(fig, THREE, new THREE.CylinderGeometry(0.28 * skirtScale, 0.38, 1.02, 12), stoneMat, 0, 0.51, 0);
    // Vertical drapery folds that wear smooth with acid rain
    if (e < 0.85) {
        const fScale = 1.0 - e * 1.1;
        for (let i = -2; i <= 2; i++) {
            addMesh(fig, THREE, new THREE.BoxGeometry(0.06, 0.92, 0.08 * fScale), stoneMat, i * 0.10, 0.48, 0.28);
        }
    }
    // Shoulders & chest cloak
    addMesh(fig, THREE, new THREE.BoxGeometry(0.68 - e * 0.08, 0.68, 0.38), stoneMat, 0, 1.24, 0);
    addMesh(fig, THREE, new THREE.SphereGeometry(0.20 - e * 0.02, 10, 8), stoneMat, -0.34, 1.46, 0);
    addMesh(fig, THREE, new THREE.SphereGeometry(0.20 - e * 0.02, 10, 8), stoneMat, 0.34, 1.46, 0);
    // Folded stone arms
    addMesh(fig, THREE, new THREE.CylinderGeometry(0.10, 0.09, 0.46, 8), stoneMat, 0.0, 1.18, 0.22, 0, 0, Math.PI / 2);

    // Neck & head — hero focal point losing its carved face!
    addMesh(fig, THREE, new THREE.CylinderGeometry(0.12, 0.15, 0.22, 10), stoneMat, 0, 1.66, 0);
    const head = new THREE.Group();
    head.position.set(0, 2.02, 0.02);
    fig.add(head);

    // Oval carved cranium slightly softening & rounding as e -> 1
    const cranium = addMesh(head, THREE, new THREE.SphereGeometry(0.32, 16, 14), stoneMat, 0, 0.02, 0);
    cranium.scale.set(0.92 + e * 0.06, 1.12 - e * 0.06, 0.96);

    // Sculpted features — prominently sized so losing its face pops clearly at game zoom!
    const fVis = Math.max(0, 1.0 - e * 1.15);
    if (fVis > 0.05) {
        // Carved hair crown
        addMesh(head, THREE, new THREE.SphereGeometry(0.335, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), stoneMat, 0, 0.05, -0.02);
        // Prominent brow ridge
        addMesh(head, THREE, new THREE.BoxGeometry(0.34, 0.072 * fVis, 0.12 * fVis), stoneMat, 0, 0.11, 0.28 * (0.72 + 0.28 * fVis));
        // Nose bridge (classic statue cue: disappears first!)
        const noseH = 0.20 * fVis;
        const noseD = 0.16 * fVis;
        addMesh(head, THREE, new THREE.BoxGeometry(0.085, noseH, noseD), stoneMat, 0, 0.0, 0.295 * (0.78 + 0.22 * fVis), -0.18, 0, 0);
        // Carved dark eye sockets (fade soft & shallow as stone wears flat)
        const eyeMat = solid(THREE, new THREE.Color("#524d42").lerp(new THREE.Color("#8a8577"), e), 0.96);
        for (const sx of [-1, 1]) {
            const eye = addMesh(head, THREE, new THREE.SphereGeometry(0.055 * (0.55 + 0.45 * fVis), 8, 6), eyeMat, sx * 0.115, 0.05, 0.275);
            eye.scale.set(1.2, 0.72, 0.45);
        }
        // Cheekbones & chin line
        addMesh(head, THREE, new THREE.BoxGeometry(0.30 * fVis, 0.055 * fVis, 0.095 * fVis), stoneMat, 0, -0.13, 0.27);
        addMesh(head, THREE, new THREE.SphereGeometry(0.105 * fVis, 8, 6), stoneMat, 0, -0.25, 0.19);
    }
    return root;
}

/* ==================== 4. POND WITH FISH TURNING UP & WHITE WATER CLEARING ==================== */

function addPondBasin(THREE, root, seed = 2001) {
    const rng = makeRng(seed);
    // Grassy/muddy earth rim surrounding pond
    const bankMat = solid(THREE, "#5d6840", 0.94);
    const mudMat = solid(THREE, "#6b5f48", 0.96);
    const rim = addMesh(root, THREE, new THREE.CylinderGeometry(2.38, 2.52, 0.22, 24), bankMat, 0, 0.06, 0);
    rim.scale.set(1.16, 1.0, 0.84);
    const inner = addMesh(root, THREE, new THREE.CylinderGeometry(1.98, 1.88, 0.24, 24), mudMat, 0, 0.075, 0);
    inner.scale.set(1.16, 1.0, 0.84);

    // Flat shoreline stones
    const stoneCols = ["#7d7b74", "#6e6d66", "#8c897f"];
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + rng.range(-0.18, 0.18);
        const rx = Math.cos(a) * 2.28 * rng.range(0.94, 1.08);
        const rz = Math.sin(a) * 1.66 * rng.range(0.94, 1.08);
        const st = addMesh(root, THREE, new THREE.IcosahedronGeometry(rng.range(0.14, 0.24), 1), solid(THREE, rng.pick(stoneCols), 0.92), rx, 0.16, rz);
        st.scale.set(1.25, 0.5, 0.95);
    }
    // Small corner reeds
    const reedMat = solid(THREE, "#4d6634", 0.92);
    const headMat = solid(THREE, "#5e3c24", 0.94);
    for (const [bx, bz] of [[-2.05, -0.82], [-1.85, -1.05], [1.98, -0.78]]) {
        for (let r = 0; r < 3; r++) {
            const x = bx + rng.range(-0.14, 0.14);
            const z = bz + rng.range(-0.14, 0.14);
            const h = rng.range(0.58, 0.96);
            addMesh(root, THREE, new THREE.CylinderGeometry(0.018, 0.024, h, 5), reedMat, x, 0.14 + h * 0.5, z, rng.range(-0.14, 0.14), 0, rng.range(-0.14, 0.14));
            if (r === 0) addMesh(root, THREE, new THREE.CylinderGeometry(0.042, 0.042, 0.18, 6), headMat, x, 0.14 + h * 0.85, z);
        }
    }
}

function addFish(THREE, root, { x, y, z, yaw = 0, roll = 0, scale = 1.0, bellyUp = 0 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(0, yaw, roll);
    g.scale.setScalar(scale);
    // Dark olive-slate back, pale silver belly — NO blood!
    const backCol = new THREE.Color("#3b525c").lerp(new THREE.Color("#a8b2b4"), bellyUp * 0.45);
    const bellyCol = new THREE.Color("#cfd6d8");
    const body = addMesh(g, THREE, new THREE.SphereGeometry(0.14, 10, 8), smoothMat(THREE, backCol, 0.35, 0.35), 0, 0.02, 0);
    body.scale.set(2.1, 0.72, 0.65);
    const belly = addMesh(g, THREE, new THREE.SphereGeometry(0.132, 10, 8), smoothMat(THREE, bellyCol, 0.28, 0.45), 0, -0.025, 0);
    belly.scale.set(1.98, 0.60, 0.60);
    // Tail fin
    addMesh(g, THREE, new THREE.ConeGeometry(0.095, 0.18, 4), smoothMat(THREE, "#647a80", 0.45, 0.2), -0.30, 0, 0, 0, 0, -Math.PI / 2);
    // Small dorsal fin
    addMesh(g, THREE, new THREE.ConeGeometry(0.048, 0.10, 4), smoothMat(THREE, "#546b72", 0.5, 0.15), 0.02, 0.11, 0);
    root.add(g);
}

function buildFishPond(THREE, animName, frameIndex) {
    const root = new THREE.Group();
    addPondBasin(THREE, root, 2101);

    let murky = 0.0;
    let rollBase = 0.0;
    let phase = frameIndex / 6;
    if (animName === "clean") {
        murky = 0.0; rollBase = 0.0;
    } else if (animName === "turn-up") {
        const t = frameIndex / 5;
        murky = 0.2 + 0.7 * t;
        rollBase = t;
    } else {
        murky = 0.9; rollBase = 1.0; phase = frameIndex / 4;
    }

    const wTex = makeWaterTexture(THREE, { milky: 0, murky, phase, seed: 2111 });
    const wMat = new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.22 + murky * 0.25, metalness: 0.12, transparent: true, opacity: animName === "clean" ? 0.86 : 0.92 });
    const bed = addMesh(root, THREE, new THREE.CylinderGeometry(1.90, 1.84, 0.04, 24), solid(THREE, "#2c4046", 0.95), 0, 0.17, 0);
    bed.scale.set(1.16, 1.0, 0.84);
    const surf = addMesh(root, THREE, new THREE.CylinderGeometry(1.94, 1.94, 0.04, 24), wMat, 0, 0.22, 0);
    surf.scale.set(1.16, 1.0, 0.84);

    // 5 fish: darting underwater in clean, rolling sideways/belly-up & surfacing in turn-up/dead-surface
    const slots = [
        [-0.95, -0.35, 0.2, 1.05],
        [-0.15, 0.52, -0.45, 0.95],
        [0.78, -0.22, 2.3, 1.1],
        [0.42, 0.42, 1.6, 0.88],
        [-0.65, 0.28, -1.2, 0.92]
    ];
    for (let i = 0; i < slots.length; i++) {
        const [bx, bz, byaw, sc] = slots[i];
        const ang = phase * Math.PI * 2 + i * 1.2;
        const swimOff = animName === "clean" ? 0.26 : 0.06 * (1 - rollBase * 0.7);
        const fx = bx + Math.cos(ang) * swimOff;
        const fz = bz + Math.sin(ang) * swimOff * 0.72;
        const localTurn = Math.max(0, Math.min(1, rollBase * 1.3 - i * 0.08));
        const fy = 0.20 + localTurn * 0.085 + (localTurn >= 0.8 ? Math.sin(ang) * 0.012 : 0);
        const roll = localTurn * (Math.PI * 0.86);
        addFish(THREE, root, { x: fx, y: fy, z: fz, yaw: byaw + (animName === "clean" ? Math.sin(ang) * 0.35 : 0), roll, scale: sc, bellyUp: localTurn });

        // Gentle concentric ripple rings as fish rise to surface
        if (localTurn > 0.28) {
            const rr = 0.28 + ((phase + i * 0.25) % 1.0) * 0.24;
            const ring = addMesh(root, THREE, new THREE.TorusGeometry(rr, 0.016, 4, 20), new THREE.MeshBasicMaterial({ color: "#dbe5e0", transparent: true, opacity: 0.42 * (1 - ((phase + i * 0.25) % 1.0)) }), fx, 0.25, fz, Math.PI / 2, 0, 0);
            ring.castShadow = false;
        }
    }
    return root;
}

function buildWhiteWaterPond(THREE, animName, frameIndex) {
    const root = new THREE.Group();
    addPondBasin(THREE, root, 2201);

    let milky = 1.0;
    let phase = frameIndex / 4;
    if (animName === "milky") {
        milky = 0.96;
    } else if (animName === "clearing") {
        const t = frameIndex / 7;
        milky = Math.max(0.06, 0.96 * (1 - t));
        phase = frameIndex / 8;
    } else {
        milky = 0.0;
    }

    const bed = addMesh(root, THREE, new THREE.CylinderGeometry(1.90, 1.84, 0.04, 24), solid(THREE, "#2c4c58", 0.92), 0, 0.17, 0);
    bed.scale.set(1.16, 1.0, 0.84);
    const wTex = makeWaterTexture(THREE, { milky, murky: 0, phase, seed: 2221 });
    const wMat = new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.18 + milky * 0.65, metalness: 0.10 * (1 - milky * 0.7), transparent: true, opacity: 0.88 + milky * 0.10 });
    const surf = addMesh(root, THREE, new THREE.CylinderGeometry(1.94, 1.94, 0.04, 24), wMat, 0, 0.22, 0);
    surf.scale.set(1.16, 1.0, 0.84);

    // Soft chalk-white swirling suspension baked smoothly as feathered decal planes (ZERO flat grey shadow discs!)
    if (milky > 0.08) {
        const wispTex = makeCanvasTexture(THREE, 256, (ctx, S) => {
            ctx.clearRect(0, 0, S, S);
            const pRng = makeRng(2299 + Math.round(phase * 10));
            const clouds = Math.round(7 + milky * 16);
            for (let i = 0; i < clouds; i++) {
                const ang = pRng.range(0, Math.PI * 2) + phase * 1.1;
                const dist = pRng.range(0, S * 0.28 * (0.4 + 0.6 * milky));
                const cx = S * 0.5 + Math.cos(ang) * dist;
                const cy = S * 0.5 + Math.sin(ang) * dist;
                const r = pRng.range(S * 0.14, S * 0.30) * (0.45 + 0.55 * milky);
                const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                g.addColorStop(0, `rgba(244,247,242,${Math.min(0.86, milky * 0.85)})`);
                g.addColorStop(0.55, `rgba(226,236,232,${Math.min(0.52, milky * 0.52)})`);
                g.addColorStop(1, "rgba(226,236,232,0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fill();
            }
        });
        const decalMat = new THREE.MeshBasicMaterial({ map: wispTex, transparent: true, depthWrite: false, opacity: Math.min(0.92, milky * 0.96) });
        const decal = addMesh(root, THREE, new THREE.CircleGeometry(1.90, 28), decalMat, 0, 0.245, 0, -Math.PI / 2, 0, 0);
        decal.scale.set(1.14, 0.82, 1.0);
        decal.castShadow = false;
        decal.receiveShadow = false;
    }

    // Healthy dark fish emerge once milky water drops below 0.35
    if (milky < 0.38) {
        const slots = [[-0.82, -0.18, 0.1], [0.22, 0.44, -0.5], [0.76, -0.26, 2.5], [-0.15, -0.45, 0.8]];
        for (let i = 0; i < slots.length; i++) {
            const [bx, bz, yaw] = slots[i];
            const ang = phase * Math.PI * 2 + i * 1.4;
            addFish(THREE, root, { x: bx + Math.cos(ang) * 0.20, y: 0.20, z: bz + Math.sin(ang) * 0.14, yaw: yaw + Math.sin(ang) * 0.25, scale: 0.92, bellyUp: 0 });
        }
    }
    return root;
}

/* ==================== 5. LIME-SPREADING TRUCK (8 CLOCKWISE FACINGS) ==================== */

function buildLimeTruck(THREE, animName, frameIndex) {
    const root = new THREE.Group();
    const isSpread = animName === "spread";
    const t = frameIndex / 6;

    const bodyMat = smoothMat(THREE, "#5d7369", 0.52, 0.24); // 1950s municipal council sage-slate
    const creamMat = smoothMat(THREE, "#dfd8c6", 0.64, 0.10);
    const steelMat = smoothMat(THREE, "#50565c", 0.48, 0.62);
    const chromeMat = smoothMat(THREE, "#c8cfd2", 0.26, 0.85);
    const glassMat = smoothMat(THREE, "#2f4452", 0.20, 0.60);
    const tyreMat = smoothMat(THREE, "#222428", 0.94, 0.04);
    const limeMat = solid(THREE, "#eef0ea", 0.96, 0.0);

    // Chassis facing North (-Z) matching unit convention so clockwise rotation matches game facings!
    const bounce = isSpread ? Math.sin(t * Math.PI * 4) * 0.025 : 0;
    const body = new THREE.Group();
    body.position.y = bounce;
    root.add(body);

    const len = 3.85, wid = 1.56;
    for (const wz of [-1.22, 0.96]) {
        for (const wx of [-wid * 0.49, wid * 0.49]) {
            const w = addMesh(body, THREE, new THREE.CylinderGeometry(0.36, 0.36, 0.20, 14), tyreMat, wx, 0.36, wz, 0, 0, Math.PI / 2);
            w.rotation.x = isSpread ? -t * Math.PI * 2 : 0;
            addMesh(body, THREE, new THREE.CylinderGeometry(0.18, 0.18, 0.23, 10), chromeMat, wx, 0.36, wz, 0, 0, Math.PI / 2);
        }
    }
    // Chassis frame + chrome bumper
    addMesh(body, THREE, new THREE.BoxGeometry(wid * 0.92, 0.22, len * 0.94), steelMat, 0, 0.46, 0);
    addMesh(body, THREE, new THREE.BoxGeometry(wid + 0.08, 0.14, 0.16), chromeMat, 0, 0.42, -len * 0.50);

    // Classic 1950s rounded hood & cab (North = -Z)
    addMesh(body, THREE, new THREE.BoxGeometry(wid - 0.14, 0.62, 0.92), bodyMat, 0, 0.84, -1.36);
    addMesh(body, THREE, new THREE.BoxGeometry(wid * 0.56, 0.30, 0.10), chromeMat, 0, 0.78, -1.84);
    for (const sx of [-1, 1]) {
        addMesh(body, THREE, new THREE.CylinderGeometry(0.11, 0.12, 0.12, 12), chromeMat, sx * 0.52, 0.82, -1.80, Math.PI / 2, 0, 0);
    }
    addMesh(body, THREE, new THREE.BoxGeometry(wid, 1.02, 1.02), bodyMat, 0, 1.18, -0.56);
    addMesh(body, THREE, new THREE.BoxGeometry(wid - 0.08, 0.14, 0.98), creamMat, 0, 1.72, -0.56);
    addMesh(body, THREE, new THREE.BoxGeometry(wid - 0.16, 0.38, 0.12), glassMat, 0, 1.38, -1.04);

    // Sloped municipal lime hopper bed (+Z rear)
    addMesh(body, THREE, new THREE.BoxGeometry(wid, 0.72, 2.02), creamMat, 0, 0.98, 0.84);
    addMesh(body, THREE, new THREE.BoxGeometry(wid + 0.04, 0.14, 2.06), bodyMat, 0, 0.68, 0.84);
    // Heaped chalk-white agricultural lime powder inside hopper
    const mound = addMesh(body, THREE, new THREE.SphereGeometry(0.76, 14, 10), limeMat, 0, 1.28, 0.82);
    mound.scale.set(0.90, 0.52 - (isSpread ? 0.04 * Math.sin(t * Math.PI * 2) : 0), 1.18);

    // Rear spinner spreader disc & discharge chute
    addMesh(body, THREE, new THREE.CylinderGeometry(0.24, 0.16, 0.28, 10), steelMat, 0, 0.62, 1.88);
    const spinner = addMesh(body, THREE, new THREE.CylinderGeometry(0.32, 0.32, 0.06, 10), steelMat, 0, 0.44, 1.98);
    spinner.rotation.y = isSpread ? t * Math.PI * 2 : 0;

    // Animated chalky white lime dust plume billowing cleanly behind the truck (+Z) within frame margin
    if (isSpread) {
        const rng = makeRng(3101 + frameIndex * 19);
        for (let i = 0; i < 12; i++) {
            const frac = i / 11;
            const spreadW = 0.22 + frac * 1.05;
            const px = (rng.rnd() - 0.5) * 2.0 * spreadW;
            const pz = 2.02 + frac * 0.92;
            const py = Math.max(0.10, 0.44 - frac * 0.24 + rng.range(-0.06, 0.10));
            const r = 0.16 + frac * 0.22;
            const pMat = new THREE.MeshBasicMaterial({
                color: "#f2f4ef",
                transparent: true,
                opacity: 0.48 * (1 - frac * 0.78),
                depthWrite: false
            });
            const puff = addMesh(root, THREE, new THREE.SphereGeometry(r, 8, 6), pMat, px, py, pz);
            puff.scale.set(1.15, 0.50, 1.05);
            puff.castShadow = false;
        }
    }
    return root;
}

/* ==================== 6. PEOPLE FEELING ALONG A WALL (PL10) ==================== */

function makeTownWalker(THREE, materials, { coat, hat, hatHex, seed }) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: coat,
        vestColor: coat,
        helmetColor: hatHex,
        bootsColor: "#2d2823",
        skinColor: "#d6a888",
        accentColor: hatHex,
        bulkScale: 0.94,
        seed
    });
    stripMilitaryGear(rig);
    addCivilianHat(THREE, rig.helmetMount, hat, hatHex);
    return rig;
}

function buildWallWalkers(THREE, materials, animName, frameIndex) {
    const root = new THREE.Group();
    const phase = (frameIndex / 8) * Math.PI * 2;

    // 1950s weathered brick garden/street wall running along X axis behind walkers
    const brickTex = makeBrickTexture(THREE, 4111);
    const wallMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.92, metalness: 0.02 });
    const stoneCapMat = solid(THREE, "#8e887a", 0.94);

    addMesh(root, THREE, new THREE.BoxGeometry(4.85, 1.98, 0.42), wallMat, 0, 0.99, -0.58);
    // Stone coping cap & damp plinth
    addMesh(root, THREE, new THREE.BoxGeometry(4.95, 0.14, 0.54), stoneCapMat, 0, 2.02, -0.58);
    addMesh(root, THREE, new THREE.BoxGeometry(4.92, 0.24, 0.50), stoneCapMat, 0, 0.12, -0.58);
    // Wall piers for 1950s architectural rhythm
    for (const px of [-2.22, 0.0, 2.22]) {
        addMesh(root, THREE, new THREE.BoxGeometry(0.46, 2.12, 0.56), wallMat, px, 1.06, -0.58);
        addMesh(root, THREE, new THREE.BoxGeometry(0.56, 0.14, 0.64), stoneCapMat, px, 2.14, -0.58);
    }
    // Small warm cast-iron bracket lantern on center pier
    addMesh(root, THREE, new THREE.BoxGeometry(0.10, 0.10, 0.28), solid(THREE, "#2c2f32", 0.6, 0.6), 0, 1.92, -0.22);
    const glowMat = new THREE.MeshStandardMaterial({ color: "#ffdfa0", emissive: 0xffaa38, emissiveIntensity: 2.0, roughness: 0.2 });
    addMesh(root, THREE, new THREE.SphereGeometry(0.11, 10, 8), glowMat, 0, 1.84, -0.10);

    // Subtle paved footpath strip along wall
    addMesh(root, THREE, new THREE.BoxGeometry(5.10, 0.06, 1.55), solid(THREE, "#5d5a52", 0.95), 0, 0.03, 0.08);

    // Three adult 1950s townspeople walking slowly East (+X), feeling the brick wall with left arm!
    const people = [
        { x: -1.42, coat: "#7d7260", hat: "flatcap", hatHex: "#4d443b", seed: 4201, offset: 0.0 },
        { x: -0.05, coat: "#9c6d58", hat: "headscarf", hatHex: "#c2a27d", seed: 4202, offset: 2.1 },
        { x: 1.32, coat: "#687b88", hat: "fedora", hatHex: "#484f56", seed: 4203, offset: 4.2 }
    ];
    for (const p of people) {
        const rig = makeTownWalker(THREE, materials, p);
        resetRigPose(rig);
        applyWalkPose(rig, phase + p.offset);
        // Gentle restrained shuffling stride in thick pea-soup fog
        if (rig.leftLeg) rig.leftLeg.hip.rotation.x *= 0.45;
        if (rig.rightLeg) rig.rightLeg.hip.rotation.x *= 0.45;
        // Scale down to authentic game-scale proportion beside the 1.98 m wall (~1.54 units tall!)
        rig.root.scale.setScalar(0.55);
        // Facing +X (East along wall: rig faces -Z natively, so rotate -PI/2 around Y)
        rig.root.rotation.y = -Math.PI / 2;
        const stepShift = Math.sin(phase + p.offset) * 0.05;
        rig.root.position.set(p.x + stepShift, 0.06, 0.14);
        // Reach left arm forward & up against the brick wall behind them (-Z) to feel their way!
        if (rig.leftArm) {
            rig.leftArm.shoulder.rotation.x = -1.25;
            rig.leftArm.shoulder.rotation.z = 0.62;
        }
        // Subtle leaning forward toward wall & cautious head tilt
        if (rig.torso) rig.torso.rotation.x = 0.14;
        if (rig.headGroup) rig.headGroup.rotation.y = 0.28 + Math.sin(phase + p.offset) * 0.08;
        root.add(rig.root);
    }
    return root;
}

/* ==================== 7. MAN WITH FLARE WALKING BEFORE 1950s BUS (PL10) ==================== */

function buildFlareBus(THREE, materials, animName, frameIndex) {
    const root = new THREE.Group();
    const phase = (frameIndex / 8) * Math.PI * 2;
    const bounce = Math.abs(Math.sin(phase * 2)) * 0.028;

    // Facing East (+X) so iconic double-deck silhouette & guide flare read cleanly across frame!
    const bus = new THREE.Group();
    bus.position.set(-0.98, bounce, 0);
    bus.rotation.y = -Math.PI / 2; // nose faces +X (-Z rotated -90 deg = +X)
    root.add(bus);

    const redMat = smoothMat(THREE, "#b93830", 0.44, 0.22);      // Brighter classic 1950s London crimson
    const roofTrimMat = smoothMat(THREE, "#dcd3be", 0.54, 0.10);
    const roofCapMat = smoothMat(THREE, "#a8332c", 0.48, 0.18);
    const creamMat = smoothMat(THREE, "#eae2ce", 0.56, 0.08);
    const darkMat = smoothMat(THREE, "#262a2e", 0.78, 0.35);
    const chromeMat = smoothMat(THREE, "#c4cacd", 0.28, 0.78);
    const glassWarm = new THREE.MeshStandardMaterial({ color: "#4e564e", emissive: 0xdca046, emissiveIntensity: 0.42, roughness: 0.25 });
    const lampMat = new THREE.MeshStandardMaterial({ color: "#ffe7a0", emissive: 0xffc048, emissiveIntensity: 1.85, roughness: 0.15 });

    const wid = 1.62;
    const len = 4.35;
    // 4 wheels spinning gently
    for (const wz of [-1.42, 1.32]) {
        for (const wx of [-wid * 0.48, wid * 0.48]) {
            const wh = addMesh(bus, THREE, new THREE.CylinderGeometry(0.38, 0.38, 0.22, 14), darkMat, wx, 0.38, wz, 0, 0, Math.PI / 2);
            wh.rotation.x = -phase;
            addMesh(bus, THREE, new THREE.CylinderGeometry(0.18, 0.18, 0.25, 10), chromeMat, wx, 0.38, wz, 0, 0, Math.PI / 2);
        }
    }
    // Lower deck red hull + rounded classic front bonnet/radiator nose
    addMesh(bus, THREE, new THREE.BoxGeometry(wid, 1.18, len), redMat, 0, 1.00, 0);
    addMesh(bus, THREE, new THREE.BoxGeometry(wid * 0.56, 0.76, 0.62), redMat, -wid * 0.20, 0.80, -len * 0.50 - 0.16);
    addMesh(bus, THREE, new THREE.BoxGeometry(wid * 0.44, 0.54, 0.08), chromeMat, -wid * 0.20, 0.78, -len * 0.50 - 0.48);
    addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.06, 0.14, 0.14), chromeMat, 0, 0.44, -len * 0.50 - 0.46);
    // Warm dim headlamps
    for (const sx of [-0.54, 0.54]) {
        addMesh(bus, THREE, new THREE.CylinderGeometry(0.12, 0.12, 0.10, 12), lampMat, sx, 0.78, -len * 0.50 - 0.42, Math.PI / 2, 0, 0);
    }

    // Cream waist stripe
    addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.04, 0.18, len + 0.02), creamMat, 0, 1.54, 0);

    // Lower deck window band (dimly lit warm interior)
    addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.02, 0.52, len - 0.46), glassWarm, 0, 1.32, 0.08);
    // Upper deck body, cream cornice trim, curved ribbed roof crown & warm upper windows
    addMesh(bus, THREE, new THREE.BoxGeometry(wid - 0.02, 1.10, len - 0.12), redMat, 0, 2.18, 0.04);
    addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.01, 0.50, len - 0.44), glassWarm, 0, 2.22, 0.06);
    addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.03, 0.10, len - 0.08), roofTrimMat, 0, 2.74, 0.04);
    // Classic rounded double-deck roof crown built safely with ExtrudeGeometry (zero Euler shark fin!)
    const bRoofShape = new THREE.Shape();
    bRoofShape.moveTo(-wid * 0.48, 0.0);
    bRoofShape.quadraticCurveTo(0.0, 0.28, wid * 0.48, 0.0);
    bRoofShape.lineTo(wid * 0.48, -0.06);
    bRoofShape.lineTo(-wid * 0.48, -0.06);
    const bRoofGeo = new THREE.ExtrudeGeometry(bRoofShape, {
        depth: len - 0.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2
    });
    bRoofGeo.translate(0, 0, -(len - 0.18) / 2);
    addMesh(bus, THREE, bRoofGeo, roofCapMat, 0, 2.80, 0.04);
    // Roof hatch vents for 1950s authenticity
    addMesh(bus, THREE, new THREE.BoxGeometry(0.46, 0.07, 0.58), roofTrimMat, 0, 2.98, 0.35);
    addMesh(bus, THREE, new THREE.BoxGeometry(0.46, 0.07, 0.58), roofTrimMat, 0, 2.98, -0.85);
    // Classic window pillars along both decks
    for (const pz of [-1.45, -0.72, 0.0, 0.72, 1.45]) {
        addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.05, 0.54, 0.08), redMat, 0, 1.32, pz);
        addMesh(bus, THREE, new THREE.BoxGeometry(wid + 0.04, 0.52, 0.08), redMat, 0, 2.22, pz);
    }
    // Front route blind plate (cream box, no trademarked logos!)
    addMesh(bus, THREE, new THREE.BoxGeometry(0.92, 0.24, 0.08), creamMat, 0, 1.72, -len * 0.50 - 0.02);

    // Guide man walking calmly ahead (+X = +2.55) holding a glowing amber-red flare!
    const guide = makeTownWalker(THREE, materials, { coat: "#786c58", hat: "flatcap", hatHex: "#494136", seed: 4401 });
    resetRigPose(guide);
    applyWalkPose(guide, phase);
    if (guide.leftLeg) guide.leftLeg.hip.rotation.x *= 0.45;
    if (guide.rightLeg) guide.rightLeg.hip.rotation.x *= 0.45;
    guide.root.scale.setScalar(0.56);
    guide.root.rotation.y = -Math.PI / 2;
    guide.root.position.set(2.55 + Math.sin(phase) * 0.04, 0.02, 0.08);
    // Raised right arm carrying burning flare forward & slightly upward
    if (guide.rightArm) {
        guide.rightArm.shoulder.rotation.x = -1.65;
        guide.rightArm.shoulder.rotation.z = -0.18;
    }
    root.add(guide.root);

    // Burning road flare torch held at guide's raised hand
    const fx = 2.91 + Math.sin(phase) * 0.04;
    const fy = 1.24 + Math.sin(phase * 2) * 0.03;
    const fz = -0.12;
    addMesh(root, THREE, new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), solid(THREE, "#7a2c24", 0.72), fx, fy - 0.14, fz, 0, 0, -0.35);
    // Soft radial-gradient billboard flare bloom (ZERO hard concentric spheres!)
    const flicker = 0.92 + Math.sin(phase * 3) * 0.12;
    addMesh(root, THREE, new THREE.SphereGeometry(0.085 * flicker, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffe79e" }), fx + 0.06, fy + 0.06, fz);
    const flareSprite = makeGlowSprite(THREE, "rgba(255, 224, 130, 0.95)", "rgba(255, 92, 28, 0.56)", 1.38 * flicker, 0.85);
    flareSprite.position.set(fx + 0.06, fy + 0.08, fz);
    root.add(flareSprite);

    // Local warm flare point light illuminating guide & bus grille!
    const flareLight = new THREE.PointLight(0xff8838, 6.5 * flicker, 6.2);
    flareLight.position.set(fx + 0.1, fy + 0.18, fz);
    root.add(flareLight);

    // Soft rising flare smoke wisps
    for (let s = 0; s < 4; s++) {
        const sp = ((frameIndex + s * 2) % 8) / 7;
        const smMat = new THREE.MeshBasicMaterial({ color: "#c2a888", transparent: true, opacity: 0.28 * (1 - sp), depthWrite: false });
        const puff = addMesh(root, THREE, new THREE.SphereGeometry(0.08 + sp * 0.18, 8, 6), smMat, fx + 0.06 - sp * 0.42, fy + 0.24 + sp * 0.68, fz + Math.sin(sp * 5 + s) * 0.08);
        puff.castShadow = false;
    }

    return root;
}

/* ==================== 8. 1950s CAST-IRON STREETLAMP (PL10) ==================== */

function buildStreetlamp(THREE, animName, frameIndex) {
    const root = new THREE.Group();
    const phase = (frameIndex / 4) * Math.PI * 2;
    const ironMat = smoothMat(THREE, "#3e4648", 0.48, 0.65);
    const brassMat = smoothMat(THREE, "#c8a448", 0.32, 0.80);
    const pulse = 0.92 + 0.08 * Math.sin(phase);

    // Stepped octagonal base plinth & fluted post
    addMesh(root, THREE, new THREE.CylinderGeometry(0.28, 0.36, 0.26, 8), ironMat, 0, 0.13, 0);
    addMesh(root, THREE, new THREE.CylinderGeometry(0.18, 0.26, 0.68, 8), ironMat, 0, 0.60, 0);
    addMesh(root, THREE, new THREE.CylinderGeometry(0.09, 0.13, 2.38, 10), ironMat, 0, 2.10, 0);
    // Ornamental collar & ladder crossbar
    addMesh(root, THREE, new THREE.TorusGeometry(0.14, 0.032, 6, 12), ironMat, 0, 3.12, 0, Math.PI / 2, 0, 0);
    addMesh(root, THREE, new THREE.BoxGeometry(0.72, 0.045, 0.045), ironMat, 0, 3.04, 0);

    // Hexagonal classic lantern housing
    const glassMat = new THREE.MeshStandardMaterial({ color: "#ffe59e", emissive: 0xffb838, emissiveIntensity: 2.1 * pulse, roughness: 0.15 });
    addMesh(root, THREE, new THREE.CylinderGeometry(0.26, 0.16, 0.44, 6), glassMat, 0, 3.48, 0);
    // Roof cap & brass finial
    addMesh(root, THREE, new THREE.ConeGeometry(0.34, 0.24, 6), ironMat, 0, 3.82, 0);
    addMesh(root, THREE, new THREE.SphereGeometry(0.06, 8, 6), brassMat, 0, 3.96, 0);
    // Thin corner mullions around lantern glass
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addLimb(root, THREE, new THREE.Vector3(Math.cos(a) * 0.16, 3.26, Math.sin(a) * 0.16), new THREE.Vector3(Math.cos(a) * 0.26, 3.70, Math.sin(a) * 0.26), 0.016, 0.016, ironMat, 4);
    }

    // Soft feathered radial-gradient billboard bloom (ZERO hard step rings!)
    const lampSprite = makeGlowSprite(THREE, "rgba(255, 236, 165, 0.88)", "rgba(242, 186, 68, 0.42)", 2.25 * pulse, 0.80);
    lampSprite.position.set(0, 3.48, 0);
    root.add(lampSprite);

    const pLight = new THREE.PointLight(0xffb848, 4.2 * pulse, 5.5);
    pLight.position.set(0, 3.48, 0);
    root.add(pLight);
    return root;
}

export function buildGV81Model(THREE, materials, spriteId, animName, frameIndex, seed) {
    switch (spriteId) {
        case "n-acid-tree-decline": return buildAcidTree(THREE, animName, frameIndex, seed);
        case "n-acid-rust-vehicle": return buildRustVehicle(THREE, animName, frameIndex, seed);
        case "n-acid-rust-pipe": return buildRustPipe(THREE, animName, frameIndex);
        case "n-acid-rust-pylon": return buildRustPylon(THREE, animName, frameIndex);
        case "n-acid-stone-figure": return buildStoneFigure(THREE, animName, frameIndex);
        case "n-acid-fish-pond": return buildFishPond(THREE, animName, frameIndex);
        case "n-acid-white-water": return buildWhiteWaterPond(THREE, animName, frameIndex);
        case "n-acid-lime-truck": return buildLimeTruck(THREE, animName, frameIndex);
        case "n-smog-wall-walkers": return buildWallWalkers(THREE, materials, animName, frameIndex);
        case "n-smog-flare-bus": return buildFlareBus(THREE, materials, animName, frameIndex);
        case "n-smog-streetlamp": return buildStreetlamp(THREE, animName, frameIndex);
        default: throw new Error(`Unknown GV81 3D sprite id: ${spriteId}`);
    }
}
