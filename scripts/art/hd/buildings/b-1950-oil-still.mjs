/**
 * Faction B 1950s NALF Oil Still (GB-W20, sprite id `b-1950-oil-still`, 3x3 tiles, headroom 2.0).
 * Real-world inspiration: 1950s desert bush refineries (improvised welded drum stills).
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * Completely distinct layout & lower sprawling silhouette vs UNCC `a-1950-oil-refinery`:
 * - Compacted desert gravel & oil-stained timber-sleeper pad with low sandbag fire berm.
 * - Three mismatched welded tanks of different sizes/shapes: squat wide crude drum tank (NE),
 *   horizontal salvage boiler tank on masonry cradles over a firebox grate (NW), and smaller
 *   elevated distillate drum on braced steel legs with clustered 55-gallon oil drums (SW).
 * - Single home-made welded fractionating column (centre, subtle tilt, mismatched drum bands)
 *   braced by 3 diagonal steel guy wires anchored to ground stakes (`quaternion.setFromUnitVectors`).
 * - Open water-filled serpentine condenser cooling trough with hand-wheel valves (South-centre).
 * - Corrugated-tin lean-to control shed (SE) with patched tarpaulin awning, brass pressure
 *   gauge board, and hollow NALF crimson (#B83A2D) fascia/trim strips (`markTeam`).
 * - Active: flickering orange firebox glow, rising cooling-trough vapour puffs, gauge lamp.
 * Zero digital screens, zero modern smooth composites, zero green crystal glow.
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

function createBushYardMaterial(THREE, seed = 2831) {
    const size = 512;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    // Warm sun-baked desert gravel dirt
    ctx.fillStyle = "#9C8462";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 4200; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const v = rng();
        ctx.fillStyle = v > 0.65
            ? "rgba(218,196,158,0.22)"
            : v > 0.3
                ? "rgba(110,86,58,0.22)"
                : "rgba(58,46,34,0.20)";
        ctx.fillRect(x, y, 2 + (rng() > 0.7 ? 2 : 0), 2);
    }

    // Dark oil seepage patches under tanks & still
    const spills = [
        [size * 0.25, size * 0.26, 66],
        [size * 0.72, size * 0.28, 72],
        [size * 0.50, size * 0.48, 52],
        [size * 0.24, size * 0.72, 48]
    ];
    for (const [cx, cy, r] of spills) {
        const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
        g.addColorStop(0, "rgba(26,22,18,0.52)");
        g.addColorStop(1, "rgba(26,22,18,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Subtle wheel ruts along south yard entry
    ctx.strokeStyle = "rgba(74,58,38,0.34)";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(150, size);
    ctx.lineTo(220, size * 0.68);
    ctx.moveTo(220, size);
    ctx.lineTo(290, size * 0.68);
    ctx.stroke();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const timber = materials.createArmorMaterial("#7A5E3E", { seed: 2839, seamCount: 1, rivetDensity: 0.0, wear: 0.55 });
    const hw = w * 0.43;
    const hd = d * 0.43;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), timber);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.05, 0.05);
    const barZ = new THREE.BoxGeometry(0.05, 0.05, hd * 2);
    for (const hy of [0.35, h - 0.14]) {
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, timber);
            b.position.set(0, hy, sz);
            g.add(b);
        }
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, timber);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const rust = materials.createMetalMaterial("#6A422E", { seed, roughness: 0.80, metalness: 0.44 });
    const sand = materials.createArmorMaterial("#9B8462", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const tin = materials.createMetalMaterial("#7E8482", { seed: seed + 2, roughness: 0.62, metalness: 0.60 });
    const pieces = [
        [0.64, 0.13, -0.48, 0.72, 0.16, 0.68, 0.30, rust],
        [-0.58, 0.14, -0.52, 0.78, 0.18, 0.44, -0.22, sand],
        [0.72, 0.12, 0.52, 0.64, 0.10, 0.52, -0.40, tin],
        [-0.64, 0.12, 0.52, 0.48, 0.14, 0.42, 0.18, rust]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of pieces) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.08, ry, 0.06);
        g.add(m);
    }
    const bentPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.15, 9), rust);
    bentPipe.rotation.z = Math.PI * 0.5;
    bentPipe.rotation.y = -0.38;
    bentPipe.position.set(0.02, 0.19, 0.02);
    g.add(bentPipe);
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 3;
    const heightTiles = spec.heightTiles || 3;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const yardMat = createBushYardMaterial(THREE, 2831);
    const rustMain = materials.createMetalMaterial("#7A4930", { seed: 2832, roughness: 0.74, metalness: 0.48 });
    const rustDark = materials.createMetalMaterial("#523426", { seed: 2833, roughness: 0.80, metalness: 0.44 });
    const primerGrey = materials.createArmorMaterial("#80827A", { seed: 2834, seamCount: 2, rivetDensity: 0.25, wear: 0.52 });
    const oliveScrap = materials.createArmorMaterial("#63664C", { seed: 2835, seamCount: 2, rivetDensity: 0.30, wear: 0.50 });
    const tinSheet = materials.createMetalMaterial("#8A908C", { seed: 2836, roughness: 0.54, metalness: 0.66 });
    const darkIron = materials.createMetalMaterial("#2B2C2E", { seed: 2837, roughness: 0.58, metalness: 0.72 });
    const sandbagMat = materials.createArmorMaterial("#B09972", { seed: 2838, seamCount: 0, rivetDensity: 0.0, wear: 0.48 });
    const timberMat = materials.createArmorMaterial("#6F5236", { seed: 2840, seamCount: 1, rivetDensity: 0.0, wear: 0.56 });
    const tarpMat = materials.createArmorMaterial("#8D825D", { seed: 2841, seamCount: 1, rivetDensity: 0.0, wear: 0.45 });
    const masonryMat = materials.createArmorMaterial("#8A6E56", { seed: 2842, seamCount: 2, rivetDensity: 0.0, wear: 0.50 });
    const brassMat = materials.createMetalMaterial("#BA964E", { seed: 2843, roughness: 0.34, metalness: 0.80 });
    const crimson = materials.createArmorMaterial("#B83A2D", { seed: 2844, seamCount: 1, rivetDensity: 0.05, wear: 0.24 });
    const waterMat = new THREE.MeshStandardMaterial({
        color: "#3F646B",
        roughness: 0.16,
        metalness: 0.30
    });

    const fireboxMat = new THREE.MeshStandardMaterial({
        color: "#FF8828",
        emissive: "#FF5A0A",
        emissiveIntensity: 1.8,
        roughness: 0.4,
        metalness: 0.0
    });
    const lampMat = new THREE.MeshStandardMaterial({
        color: "#FFEAB0",
        emissive: "#FFB838",
        emissiveIntensity: 1.25,
        roughness: 0.25,
        metalness: 0.0
    });
    const vapourMat = new THREE.MeshStandardMaterial({
        color: "#E8E2D8",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.46
    });

    const emissiveMats = [fireboxMat, lampMat];
    const baseEmissiveIntensities = [1.8, 1.25];

    // Helper for angled guy wires & pipes (NO lookAt inside zScaleGroup!)
    function addLink(parent, a, b, r, mat, segs = 6) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segs), mat);
        m.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        parent.add(m);
        return m;
    }

    // --- 1. Compacted Desert Gravel Pad & Low Sandbag Fire Berm ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.06, heightTiles * 0.96), yardMat);
    pad.position.set(0, 0.03, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Timber sleepers under tank walkways
    for (let i = 0; i < 4; i++) {
        const slp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.44), timberMat);
        slp.position.set(-0.26 + i * 0.20, 0.08, 1.18);
        body.add(slp);
    }

    // Low loose sandbag fire berm along north & west edges
    const bagGeo = new THREE.BoxGeometry(0.26, 0.10, 0.15);
    for (let i = 0; i < 6; i++) {
        const bx = -1.16 + i * 0.24;
        const b1 = new THREE.Mesh(bagGeo, sandbagMat);
        b1.position.set(bx, 0.10, -1.26 + (i % 2) * 0.03);
        b1.rotation.y = (i % 2 === 0 ? 0.06 : -0.05);
        body.add(b1);
        if (i < 4) {
            const b2 = new THREE.Mesh(bagGeo, sandbagMat);
            b2.position.set(bx + 0.09, 0.18, -1.26);
            body.add(b2);
        }
    }
    for (let i = 0; i < 4; i++) {
        const bz = -1.04 + i * 0.26;
        const bw = new THREE.Mesh(bagGeo, sandbagMat);
        bw.rotation.y = Math.PI * 0.5 + (i % 2 ? 0.04 : -0.04);
        bw.position.set(-1.30, 0.10, bz);
        body.add(bw);
    }

    // --- 2. NE: Squat Wide Rusted/Patched Welded Crude Tank ---
    const ctX = 0.74;
    const ctZ = -0.60;
    const ctR = 0.50;
    const ctH = 0.44;
    const crudeTank = new THREE.Mesh(new THREE.CylinderGeometry(ctR, ctR, ctH, 18), rustMain);
    crudeTank.position.set(ctX, 0.06 + ctH * 0.5, ctZ);
    body.add(crudeTank);
    const crudeLid = new THREE.Mesh(new THREE.CylinderGeometry(ctR + 0.015, ctR + 0.015, 0.05, 18), primerGrey);
    crudeLid.position.set(ctX, 0.06 + ctH + 0.02, ctZ);
    body.add(crudeLid);
    // Welded steel patch plate on tank flank
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.04), oliveScrap);
    patch.position.set(ctX + 0.24, 0.26, ctZ + 0.44);
    patch.rotation.y = 0.52;
    body.add(patch);
    // Hollow NALF crimson stripe band (open-ended cylinder!)
    const crudeBand = new THREE.Mesh(
        new THREE.CylinderGeometry(ctR + 0.012, ctR + 0.012, 0.13, 18, 1, true),
        crimson
    );
    crudeBand.position.set(ctX, 0.06 + ctH - 0.11, ctZ);
    markTeam(crudeBand);
    body.add(crudeBand);

    // --- 3. NW: Horizontal Salvage Boiler Tank on Masonry Cradles + Firebox ---
    const blX = -0.62;
    const blZ = -0.68;
    for (const dx of [-0.36, 0.36]) {
        const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.52), masonryMat);
        cradle.position.set(blX + dx, 0.20, blZ);
        body.add(cradle);
    }
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.06, 14), rustDark);
    boiler.rotation.z = Math.PI * 0.5;
    boiler.position.set(blX, 0.54, blZ);
    body.add(boiler);
    // Salvaged steel boiler band patches
    const bPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.28, 14, 1, true), primerGrey);
    bPatch.rotation.z = Math.PI * 0.5;
    bPatch.position.set(blX + 0.22, 0.54, blZ);
    body.add(bPatch);
    // Firebox masonry hearth + glowing grate beneath boiler
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.36), masonryMat);
    hearth.position.set(blX, 0.18, blZ);
    body.add(hearth);
    const fireboxGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.05), fireboxMat);
    fireboxGlow.position.set(blX, 0.16, blZ + 0.18);
    body.add(fireboxGlow);
    // Grate bars across firebox mouth
    for (const gx of [-0.10, 0.0, 0.10]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.06), darkIron);
        bar.position.set(blX + gx, 0.16, blZ + 0.195);
        body.add(bar);
    }
    // Stubby bent boiler exhaust stack
    const bStack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.58, 8), darkIron);
    bStack.position.set(blX - 0.38, 0.96, blZ - 0.08);
    body.add(bStack);

    // --- 4. SW: Smaller Elevated Distillate Drum on Braced Legs + 55-gal Oil Drums ---
    const dtX = -0.84;
    const dtZ = 0.58;
    const legH = 0.42;
    for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, legH, 0.045), darkIron);
        leg.position.set(dtX + lx, 0.06 + legH * 0.5, dtZ + lz);
        body.add(leg);
    }
    const distTank = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.48, 14), oliveScrap);
    distTank.position.set(dtX, 0.06 + legH + 0.24, dtZ);
    body.add(distTank);
    const distCap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 14), rustMain);
    distCap.position.set(dtX, 0.06 + legH + 0.49, dtZ);
    body.add(distCap);
    // Clustered mismatched 55-gallon oil drums near distillate rack
    const drumSpecs = [
        [dtX - 0.12, dtZ + 0.42, rustMain],
        [dtX + 0.12, dtZ + 0.46, oliveScrap],
        [dtX + 0.30, dtZ + 0.34, primerGrey],
        [dtX - 0.34, dtZ + 0.26, rustDark]
    ];
    for (const [dx, dz, dmat] of drumSpecs) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.24, 10), dmat);
        drum.position.set(dx, 0.18, dz);
        body.add(drum);
    }

    // --- 5. Centre: Single Home-Made Welded Fractionating Column + 3 Guy Wires ---
    const colX = 0.0;
    const colZ = -0.10;
    const colGroup = new THREE.Group();
    colGroup.position.set(colX, 0.06, colZ);
    colGroup.rotation.z = 0.032; // slight hand-built bush-refinery character
    body.add(colGroup);

    const colPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.12, 10), masonryMat);
    colPlinth.position.y = 0.06;
    colGroup.add(colPlinth);

    // Stacked mismatched welded drum rings (max height ~1.58, well inside headroom 2.0)
    const sectionMats = [rustDark, primerGrey, rustMain, oliveScrap, rustMain];
    for (let i = 0; i < sectionMats.length; i++) {
        const sec = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.172, 0.27, 12), sectionMats[i]);
        sec.position.y = 0.25 + i * 0.265;
        colGroup.add(sec);
        const weld = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.014, 4, 12), darkIron);
        weld.rotation.x = Math.PI * 0.5;
        weld.position.y = 0.12 + i * 0.265;
        colGroup.add(weld);
    }
    // Hollow crimson identification band on mid-upper column
    const colBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.180, 0.180, 0.16, 12, 1, true),
        crimson
    );
    colBand.position.y = 1.06;
    markTeam(colBand);
    colGroup.add(colBand);

    // Conical tin rain cap
    const colCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 10), tinSheet);
    colCap.position.y = 1.56;
    colGroup.add(colCap);

    // 3 diagonal steel guy wires anchored to hammered ground stakes (quaternion.setFromUnitVectors!)
    const collarWorld = [colX - 0.04, 1.32, colZ];
    const stakes = [
        [-0.08, 0.06, -1.16],
        [1.18, 0.06, 0.08],
        [-1.12, 0.06, 0.16]
    ];
    for (const sp of stakes) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.20, 6), darkIron);
        stake.position.set(sp[0], 0.14, sp[2]);
        body.add(stake);
        addLink(body, collarWorld, [sp[0], 0.18, sp[2]], 0.012, darkIron, 5);
    }

    // Overhead welded connecting pipes linking boiler, column, crude tank, trough & distillate drum
    addLink(body, [blX + 0.44, 0.62, blZ], [colX - 0.14, 0.72, colZ - 0.08], 0.036, rustMain, 8);
    addLink(body, [colX + 0.16, 0.56, colZ - 0.06], [ctX - 0.44, 0.36, ctZ + 0.04], 0.034, darkIron, 8);
    addLink(body, [colX + 0.02, 1.24, colZ + 0.14], [0.06, 0.34, 0.56], 0.028, primerGrey, 8);
    addLink(body, [-0.30, 0.24, 0.68], [dtX + 0.22, 0.56, dtZ], 0.028, rustMain, 8);

    // --- 6. South-Centre: Open Serpentine Cooling Trough & Valves ---
    const trX = 0.04;
    const trZ = 0.68;
    const troughBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.46), masonryMat);
    troughBase.position.set(trX, 0.18, trZ);
    body.add(troughBase);
    const troughWater = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.34), waterMat);
    troughWater.position.set(trX, 0.295, trZ);
    body.add(troughWater);
    // Serpentine condenser pipe zig-zag inside water trough + brass hand-wheels
    for (let i = 0; i < 3; i++) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.66, 8), rustDark);
        pipe.rotation.z = Math.PI * 0.5;
        pipe.position.set(trX, 0.31, trZ - 0.10 + i * 0.10);
        body.add(pipe);
    }
    for (const vx of [-0.26, 0.26]) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), darkIron);
        stem.position.set(trX + vx, 0.36, trZ + 0.18);
        body.add(stem);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 5, 10), brassMat);
        wheel.rotation.x = Math.PI * 0.5;
        wheel.position.set(trX + vx, 0.42, trZ + 0.18);
        body.add(wheel);
    }

    // Animated cooling-trough vapour puffs (`active`)
    const vapourPuffs = [];
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.068 + i * 0.022, 7, 6), vapourMat);
        p.position.set(trX, 0.42 + i * 0.14, trZ);
        p.visible = false;
        body.add(p);
        vapourPuffs.push(p);
    }

    // --- 7. SE: Corrugated-Tin Lean-To Control Shed & Tarpaulin Awning ---
    const shX = 0.88;
    const shZ = 0.66;
    const shW = 0.88;
    const shH = 0.52;
    const shD = 0.74;

    const shed = new THREE.Mesh(new THREE.BoxGeometry(shW, shH, shD), tinSheet);
    shed.position.set(shX, 0.06 + shH * 0.5, shZ);
    body.add(shed);

    // Slanted corrugated-tin lean-to roof (neutral, NOT team-filled!)
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.12, 0.055, shD + 0.12), rustMain);
    sRoof.position.set(shX, 0.06 + shH + 0.05, shZ);
    sRoof.rotation.z = -0.14;
    body.add(sRoof);

    // Hollow NALF crimson roof-eave fascia strips (`markTeam`, visible above roof lip)
    const fSouth = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.14, 0.075, 0.055), crimson);
    fSouth.position.set(shX, 0.06 + shH + 0.06, shZ + shD * 0.5 + 0.07);
    fSouth.rotation.z = -0.14;
    markTeam(fSouth);
    body.add(fSouth);
    const fEast = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, shD + 0.14), crimson);
    fEast.position.set(shX + shW * 0.5 + 0.07, 0.06 + shH - 0.01, shZ);
    markTeam(fEast);
    body.add(fEast);

    // Shed door, pressure gauge board & warm bulkhead lamp
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.04), timberMat);
    door.position.set(shX - 0.14, 0.24, shZ + shD * 0.5 + 0.012);
    body.add(door);
    const gaugeBoard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.04), darkIron);
    gaugeBoard.position.set(shX + 0.20, 0.34, shZ + shD * 0.5 + 0.015);
    body.add(gaugeBoard);
    for (const dx of [0.13, 0.27]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), brassMat);
        dial.rotation.x = Math.PI * 0.5;
        dial.position.set(shX + dx, 0.34, shZ + shD * 0.5 + 0.04);
        body.add(dial);
    }
    const gaugeLamp = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), lampMat);
    gaugeLamp.position.set(shX + 0.20, 0.48, shZ + shD * 0.5 + 0.06);
    body.add(gaugeLamp);

    // Patched canvas tarpaulin awning overhanging south doorway on 2 timber posts
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.34), tarpMat);
    tarp.position.set(shX - 0.10, 0.46, shZ + shD * 0.5 + 0.17);
    tarp.rotation.x = 0.18;
    body.add(tarp);
    for (const px of [-0.34, 0.14]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.38, 6), timberMat);
        post.position.set(shX + px, 0.24, shZ + shD * 0.5 + 0.30);
        body.add(post);
    }

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.56);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [ctX - 0.12, 0.54, ctZ + 0.08, 0.26, false],
        [shX - 0.12, 0.67, shZ + 0.02, 0.20, false],
        [blX + 0.04, 0.80, blZ, 0.24, true],
        [0.08, 0.10, 0.22, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2850);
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
                            fireboxMat.emissiveIntensity = 0.72 + Math.sin(phase) * 0.15;
                            lampMat.emissiveIntensity = 1.1;
                            for (const p of vapourPuffs) p.visible = false;
                        } else if (mode === "active") {
                            fireboxMat.emissiveIntensity = 2.0 + (f % 2) * 1.1 + Math.sin(phase) * 0.3;
                            lampMat.emissiveIntensity = 1.6 + (f % 2) * 0.4;
                            for (let i = 0; i < vapourPuffs.length; i++) {
                                const p = vapourPuffs[i];
                                const t = ((f / Math.max(1, total)) + i / vapourPuffs.length) % 1;
                                p.visible = true;
                                p.position.set(
                                    trX + (i - 1) * 0.16 + Math.sin(t * Math.PI) * 0.08,
                                    0.38 + t * 0.46,
                                    trZ
                                );
                                p.scale.setScalar(0.65 + t * 0.8);
                            }
                        } else {
                            fireboxMat.emissiveIntensity = mode === "unpowered" ? 0.0 : 0.35;
                            lampMat.emissiveIntensity = mode === "unpowered" ? 0.0 : 0.25;
                            for (const p of vapourPuffs) p.visible = false;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            if (anim === "build") {
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                if (t < 0.86) {
                    fireboxMat.emissiveIntensity = 0.0;
                    lampMat.emissiveIntensity = 0.0;
                    for (const p of vapourPuffs) p.visible = false;
                }
            }
        }
    };
}
