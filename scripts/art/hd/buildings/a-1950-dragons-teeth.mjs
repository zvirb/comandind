/**
 * Faction A 1950s UNCC Dragon's Teeth (GA-W33, sprite id `a-1950-dragons-teeth`, 1x1 tiles, headroom 0.5).
 * Real-world inspiration: WWII Siegfried / Westwall concrete anti-tank pyramid belts.
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Exact 1x1 flat poured-concrete foundation slab extending cleanly to tile edges so adjacent
 *   tiles join into a continuous anti-tank belt.
 * - Five staggered truncated raw-concrete pyramids (3 rear row + 2 front staggered row) with
 *   slightly weathered heights, chipped concrete base spalls, and sparse olive weed tufts.
 * - Targeted hollow UN pale-blue (#6FB1E4) edge curb markers (`markTeam`) along E/W corners.
 * - Passive obstacle: no glowing lights; crisp concrete blast scorches & broken pyramid rubble.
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

function createSlabMaterial(THREE, seed = 3201) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#7D8078";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(42,44,38,0.34)";
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    for (let i = 0; i < 600; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(218,220,214,0.14)" : "rgba(38,40,36,0.14)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0.04 });
}

function makeIsoScaffold(THREE, materials, h) {
    const g = new THREE.Group();
    const wood = materials.createArmorMaterial("#8A6E4E", { seed: 3209, seamCount: 1, rivetDensity: 0.0, wear: 0.5 });
    const hw = 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hw, hw]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.035, h, 0.035), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.028, 0.028);
    const barZ = new THREE.BoxGeometry(0.028, 0.028, hw * 2);
    for (const sz of [-hw, hw]) {
        const b = new THREE.Mesh(barX, wood);
        b.position.set(0, h - 0.06, sz);
        g.add(b);
    }
    for (const sx of [-hw, hw]) {
        const b = new THREE.Mesh(barZ, wood);
        b.position.set(sx, h - 0.06, 0);
        g.add(b);
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const conc = materials.createArmorMaterial("#80837A", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const dark = materials.createArmorMaterial("#52554E", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.7 });
    const chips = [
        [-0.22, 0.09, -0.14, 0.22, 0.12, 0.20, 0.3, conc],
        [0.18, 0.08, -0.18, 0.18, 0.10, 0.22, -0.4, dark],
        [-0.08, 0.08, 0.20, 0.24, 0.10, 0.16, 0.18, conc],
        [0.24, 0.07, 0.16, 0.16, 0.09, 0.14, -0.25, dark]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chips) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.08, ry, 0.06);
        g.add(m);
    }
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

    const slabMat = createSlabMaterial(THREE, 3201);
    const concMain = materials.createArmorMaterial("#94988F", { seed: 3202, seamCount: 1, rivetDensity: 0.0, wear: 0.56 });
    const concWear = materials.createArmorMaterial("#7E8279", { seed: 3203, seamCount: 1, rivetDensity: 0.0, wear: 0.64 });
    const weedMat = new THREE.MeshStandardMaterial({ color: "#4E5B36", roughness: 0.94, metalness: 0.0 });
    const weedLight = new THREE.MeshStandardMaterial({ color: "#687444", roughness: 0.92, metalness: 0.0 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 3204, seamCount: 0, rivetDensity: 0.0, wear: 0.20 });

    // --- 1. Exact 1x1 Flat Raw Concrete Belt Slab ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.06, heightTiles * 0.96), slabMat);
    pad.position.set(0, 0.03, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Subtle hollow UN pale-blue edge curb strips so the anti-tank belt reads by faction
    for (const sx of [-0.455, 0.455]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.036, 0.46), unBlue);
        curb.position.set(sx, 0.068, 0.0);
        markTeam(curb);
        body.add(curb);
    }

    // --- 2. Five Staggered Truncated Concrete Anti-Tank Pyramids ---
    function addTooth(tx, tz, baseR, topR, h, mat, yaw = 0) {
        const tooth = new THREE.Mesh(new THREE.CylinderGeometry(topR, baseR, h, 4), mat);
        tooth.rotation.y = Math.PI * 0.25 + yaw;
        tooth.position.set(tx, 0.06 + h * 0.5, tz);
        body.add(tooth);
        // Tiny concrete spall chip beside base for chipped-edge realism
        const chip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.045), concWear);
        chip.position.set(tx + baseR * 0.62, 0.072, tz + baseR * 0.45);
        chip.rotation.y = yaw + 0.5;
        body.add(chip);
    }

    // Rear row (3 staggered teeth)
    addTooth(-0.30, -0.22, 0.165, 0.042, 0.31, concMain, 0.02);
    addTooth(0.00, -0.23, 0.175, 0.038, 0.35, concWear, -0.02);
    addTooth(0.30, -0.22, 0.162, 0.045, 0.29, concMain, 0.03);

    // Front staggered row (2 broader teeth)
    addTooth(-0.16, 0.20, 0.188, 0.044, 0.34, concMain, -0.03);
    addTooth(0.16, 0.21, 0.182, 0.040, 0.32, concWear, 0.02);

    // --- 3. Sparse Dry Weed / Moss Tufts Between Teeth ---
    const tufts = [
        [-0.14, -0.02], [0.14, -0.03], [0.0, 0.03], [-0.34, 0.08], [0.34, 0.04], [-0.01, 0.36]
    ];
    for (let i = 0; i < tufts.length; i++) {
        const [wx, wz] = tufts[i];
        const mat = i % 2 === 0 ? weedMat : weedLight;
        for (let b = 0; b < 3; b++) {
            const ang = (b / 3) * Math.PI * 2 + i * 0.7;
            const blade = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.075, 4), mat);
            blade.position.set(wx + Math.cos(ang) * 0.025, 0.095, wz + Math.sin(ang) * 0.025);
            blade.rotation.set(Math.sin(ang) * 0.25, ang, Math.cos(ang) * 0.25);
            body.add(blade);
        }
    }

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, 0.42);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.16, 0.10, 0.20, 0.14, false],
        [0.08, 0.10, -0.10, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 3220);
    zScaleGroup.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            const effectiveAnim = anim === "unpowered" ? "idle" : anim;
            applyStandardBuildingState(
                { body, scaffold, rubble, lightScorch, heavyScorch },
                effectiveAnim,
                frameIdx,
                totalFrames
            );
        }
    };
}
