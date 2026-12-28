/**
 * Faction B 1950s NALF Wind Charger (GB-W25, sprite id `b-1950-wind-charger`, 1x1 tiles, headroom 1.8).
 * Real-world inspiration: 1930s-1950s farm wind chargers (Wincharger) before grid lines arrived.
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Compact 1x1 desert gravel & timber-stake pad with a weathered wooden crate of lead-acid
 *   batteries half-draped under a canvas sheet and a warm dynamo charge indicator bulb.
 * - Thin guyed tubular iron mast braced by 3 diagonal steel guy wires anchored to hammered stakes
 *   (`quaternion.setFromUnitVectors`, no `lookAt` inside `zScaleGroup`).
 * - Swivelling top bracket holding a salvaged lorry dynamo, sheet-metal tail vane with targeted
 *   NALF crimson (#B83A2D) stripe (`markTeam`), and a 3-bladed carved wooden propeller.
 * - Idle: gentle blade spin & soft charge glow; Active: brisk spin, slight wind-vane yaw, bright
 *   charge lamp; Unpowered/Critical: stopped blades & dark lamp.
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createGravelPadMaterial(THREE, seed = 3251) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#9C8462";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 800; i++) {
        const v = rng();
        ctx.fillStyle = v > 0.6 ? "rgba(218,196,158,0.22)" : "rgba(74,56,38,0.22)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function makeIsoScaffold(THREE, materials, h) {
    const g = new THREE.Group();
    const wood = materials.createArmorMaterial("#7C5E3D", { seed: 3259, seamCount: 1, rivetDensity: 0.0, wear: 0.55 });
    const hw = 0.40;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hw, hw]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.032, h, 0.032), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.026, 0.026);
    const barZ = new THREE.BoxGeometry(0.026, 0.026, hw * 2);
    for (const hy of [0.36, h - 0.06]) {
        for (const sz of [-hw, hw]) {
            const b = new THREE.Mesh(barX, wood);
            b.position.set(0, hy, sz);
            g.add(b);
        }
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, wood);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const wood = materials.createArmorMaterial("#7A5838", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const iron = materials.createMetalMaterial("#3C3836", { seed: seed + 1, roughness: 0.65, metalness: 0.65 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.72, 6), iron);
    pole.rotation.z = Math.PI * 0.5;
    pole.rotation.y = 0.42;
    pole.position.set(0.02, 0.08, 0.04);
    g.add(pole);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.22), wood);
    crate.position.set(-0.14, 0.11, 0.16);
    crate.rotation.set(0.08, -0.35, 0.10);
    g.add(crate);
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 1;
    const heightTiles = spec.heightTiles || 1;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const padMat = createGravelPadMaterial(THREE, 3251);
    const ironMat = materials.createMetalMaterial("#3A3836", { seed: 3252, roughness: 0.60, metalness: 0.72 });
    const rustMat = materials.createMetalMaterial("#744832", { seed: 3253, roughness: 0.74, metalness: 0.46 });
    const woodPropMat = materials.createArmorMaterial("#A87A4A", { seed: 3254, seamCount: 1, rivetDensity: 0.0, wear: 0.34 });
    const crateMat = materials.createArmorMaterial("#7D5D3B", { seed: 3255, seamCount: 1, rivetDensity: 0.0, wear: 0.52 });
    const tarpMat = materials.createArmorMaterial("#9A8E6B", { seed: 3256, seamCount: 0, rivetDensity: 0.0, wear: 0.45 });
    const tinMat = materials.createMetalMaterial("#8A908A", { seed: 3257, roughness: 0.52, metalness: 0.64 });
    const brassMat = materials.createMetalMaterial("#BA964E", { seed: 3258, roughness: 0.34, metalness: 0.80 });
    const crimson = materials.createArmorMaterial("#B83A2D", { seed: 3260, seamCount: 0, rivetDensity: 0.0, wear: 0.24 });

    const chargeLampMat = new THREE.MeshStandardMaterial({
        color: "#FFE8A4",
        emissive: "#FFB830",
        emissiveIntensity: 1.0,
        roughness: 0.25,
        metalness: 0.0
    });

    const emissiveMats = [chargeLampMat];
    const baseEmissiveIntensities = [1.0];

    function addLink(parent, a, b, r, mat) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), mat);
        m.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        parent.add(m);
    }

    // --- 1. Compact 1x1 Desert Gravel Pad ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.94, 0.05, heightTiles * 0.94), padMat);
    pad.position.set(0, 0.025, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 2. Thin Guyed Tubular Iron Mast ---
    const mastH = 1.06;
    const footBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.08, 8), rustMat);
    footBlock.position.set(0, 0.09, -0.02);
    body.add(footBlock);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.036, mastH, 8), ironMat);
    mast.position.set(0, 0.06 + mastH * 0.5, -0.02);
    body.add(mast);

    // Open-ended crimson mast collar band (`markTeam`)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.12, 8, 1, true), crimson);
    collar.position.set(0, 0.72, -0.02);
    markTeam(collar);
    body.add(collar);

    // 3 diagonal steel guy wires anchored to hammered stakes
    const guyTop = [0, 0.80, -0.02];
    const anchors = [
        [0, -0.38],
        [-0.36, 0.28],
        [0.36, 0.26]
    ];
    for (const [ax, az] of anchors) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.12, 5), rustMat);
        stake.position.set(ax, 0.09, az);
        body.add(stake);
        addLink(body, guyTop, [ax, 0.12, az], 0.006, ironMat);
    }

    // --- 3. Swivelling Top Bracket: Lorry Dynamo, Tail Vane & 3-Bladed Wooden Prop ---
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.08 + mastH, -0.02);
    headPivot.rotation.y = 0.52;
    body.add(headPivot);

    const dynamo = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.26, 10), rustMat);
    dynamo.rotation.x = Math.PI * 0.5;
    dynamo.position.set(0, 0.02, 0.02);
    headPivot.add(dynamo);
    const brushCap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 8), brassMat);
    brushCap.rotation.x = Math.PI * 0.5;
    brushCap.position.set(0, 0.02, -0.11);
    headPivot.add(brushCap);

    // Tail boom & sheet-metal vane with crimson stripe (`markTeam`)
    const tailArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), ironMat);
    tailArm.rotation.x = Math.PI * 0.5;
    tailArm.position.set(0, 0.02, -0.22);
    headPivot.add(tailArm);

    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.18, 0.22), tinMat);
    vane.position.set(0, 0.06, -0.34);
    headPivot.add(vane);
    const vaneStripe = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.065, 0.20), crimson);
    vaneStripe.position.set(0, 0.08, -0.34);
    markTeam(vaneStripe);
    headPivot.add(vaneStripe);

    // 3-bladed carved wooden propeller (bladeR = 0.28 -> max tip ~1.42, cleanly inside headroom 1.8!)
    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, 0.02, 0.18);
    headPivot.add(rotorGroup);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.06, 8), ironMat);
    hub.rotation.x = Math.PI * 0.5;
    rotorGroup.add(hub);
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const bladePivot = new THREE.Group();
        bladePivot.rotation.z = ang;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.28, 0.016), woodPropMat);
        blade.position.y = 0.15;
        blade.rotation.y = 0.18;
        bladePivot.add(blade);
        rotorGroup.add(bladePivot);
    }

    // --- 4. Wooden Battery Crate Under Canvas Sheet & Charge Bulb ---
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), crateMat);
    crate.position.set(0.18, 0.14, 0.22);
    body.add(crate);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.26), tarpMat);
    sheet.position.set(0.14, 0.235, 0.22);
    sheet.rotation.z = 0.12;
    body.add(sheet);
    const crateBand = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.045, 0.25), crimson);
    crateBand.position.set(0.18, 0.14, 0.22);
    markTeam(crateBand);
    body.add(crateBand);

    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), ironMat);
    lampPost.position.set(0.31, 0.28, 0.24);
    body.add(lampPost);
    const chargeBulb = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), chargeLampMat);
    chargeBulb.position.set(0.31, 0.36, 0.24);
    body.add(chargeBulb);

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, 1.12);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.14, 0.25, 0.22, 0.12, false],
        [-0.08, 0.09, 0.04, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 3270);
    zScaleGroup.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "idle") {
                            rotorGroup.rotation.z = phase;
                            headPivot.rotation.y = 0.52;
                            chargeLampMat.emissiveIntensity = 0.9;
                        } else if (mode === "active") {
                            rotorGroup.rotation.z = phase * 2.0;
                            headPivot.rotation.y = 0.52 + Math.sin(phase) * 0.18;
                            chargeLampMat.emissiveIntensity = 1.6 + (f % 2) * 0.9;
                        } else {
                            rotorGroup.rotation.z = 0.35;
                            headPivot.rotation.y = 0.52;
                            chargeLampMat.emissiveIntensity = 0.0;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            if (anim === "build") {
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                if (t < 0.86) chargeLampMat.emissiveIntensity = 0.0;
            }
        }
    };
}
