/**
 * Faction A 1950s UNCC Garrison Blockhouse (GA-W28, sprite id `a-1950-garrison-blockhouse`, 2x2 tiles, headroom 1.4).
 * Real-world inspiration: frontier blockhouses and large two-storey British concrete pillboxes.
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Exact 2x2 poured-concrete compound apron with corner drainage/curb edging.
 * - Square two-storey raw concrete blockhouse with slightly overhanging upper storey, dark recessed
 *   horizontal firing slits on all four sides (both storeys), and a heavy riveted steel rear door.
 * - Sandbagged parapet roof with olive ammo crate, twin steel vent pipes, hollow UN pale-blue
 *   (#6FB1E4) upper cornice perimeter trim (`markTeam`), and a stencilled white block number ("06").
 * - Active: alternating muzzle flashes inside the firing slits (hidden in build/idle/unpowered/damaged/critical/destroyed).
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

function createApronMaterial(THREE, seed = 3151) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#7D8079";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(38,40,36,0.34)";
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 10);
    ctx.lineTo(size * 0.5, size - 10);
    ctx.moveTo(10, size * 0.5);
    ctx.lineTo(size - 10, size * 0.5);
    ctx.stroke();

    for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(220,222,216,0.12)" : "rgba(36,38,34,0.14)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.05 });
}

function createStencilNumberMaterial(THREE, text = "06") {
    const w = 128;
    const h = 96;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#8C9087";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(238,240,234,0.90)";
    ctx.font = "bold 62px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w * 0.5, h * 0.54);

    // Subtle weathering over stencil
    ctx.fillStyle = "rgba(110,114,104,0.22)";
    ctx.fillRect(0, 42, w, 4);
    ctx.fillRect(0, 62, w, 2);

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.04 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#9FA5AA", { seed: 3159, roughness: 0.44, metalness: 0.70 });
    const hw = w * 0.43;
    const hd = d * 0.43;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.055), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.044, 0.044);
    const barZ = new THREE.BoxGeometry(0.044, 0.044, hd * 2);
    for (const hy of [0.36, h - 0.08]) {
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, steel);
            b.position.set(0, hy, sz);
            g.add(b);
        }
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, steel);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const conc = materials.createArmorMaterial("#7A7D76", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const dark = materials.createArmorMaterial("#484B45", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.7 });
    const steel = materials.createMetalMaterial("#3A3F42", { seed: seed + 2, roughness: 0.60, metalness: 0.68 });
    const chunks = [
        [-0.36, 0.14, 0.24, 0.62, 0.20, 0.54, 0.18, conc],
        [0.40, 0.13, -0.26, 0.52, 0.18, 0.48, -0.24, conc],
        [0.08, 0.12, 0.36, 0.48, 0.16, 0.34, 0.32, dark],
        [-0.22, 0.18, -0.34, 0.44, 0.14, 0.32, -0.15, steel]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.06, ry, 0.05);
        g.add(m);
    }
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 2;
    const heightTiles = spec.heightTiles || 2;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const apronMat = createApronMaterial(THREE, 3151);
    const stencilMat = createStencilNumberMaterial(THREE, "06");
    const concMain = materials.createArmorMaterial("#8C9087", { seed: 3152, seamCount: 3, rivetDensity: 0.08, wear: 0.44 });
    const concDark = materials.createArmorMaterial("#63675E", { seed: 3153, seamCount: 2, rivetDensity: 0.06, wear: 0.50 });
    const slitDark = new THREE.MeshStandardMaterial({ color: "#141614", roughness: 0.96, metalness: 0.05 });
    const steelMat = materials.createMetalMaterial("#3A4044", { seed: 3154, roughness: 0.48, metalness: 0.72 });
    const oliveMat = materials.createArmorMaterial("#5D644B", { seed: 3155, seamCount: 2, rivetDensity: 0.25, wear: 0.40 });
    const sandbagMat = materials.createArmorMaterial("#B09F7C", { seed: 3156, seamCount: 0, rivetDensity: 0.0, wear: 0.46 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 3157, seamCount: 1, rivetDensity: 0.05, wear: 0.16 });
    const flashMat = new THREE.MeshStandardMaterial({
        color: "#FFE28A",
        emissive: "#FF961A",
        emissiveIntensity: 3.0,
        roughness: 0.2,
        metalness: 0.0
    });

    const emissiveMats = [flashMat];
    const baseEmissiveIntensities = [0.0];

    // --- 1. Exact 2x2 Poured-Concrete Compound Apron ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.08, heightTiles * 0.96), apronMat);
    pad.position.set(0, 0.04, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 2. Square Two-Storey Raw Concrete Blockhouse ---
    const lW = 1.18;
    const lH = 0.50;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(lW + 0.14, 0.10, lW + 0.14), concDark);
    plinth.position.set(0, 0.13, 0);
    body.add(plinth);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(lW, lH, lW), concMain);
    lower.position.set(0, 0.18 + lH * 0.5, 0);
    body.add(lower);

    // Stepped slight overhang for upper storey (classic frontier blockhouse!)
    const uW = 1.28;
    const uH = 0.44;
    const beltSlab = new THREE.Mesh(new THREE.BoxGeometry(uW + 0.04, 0.07, uW + 0.04), concDark);
    beltSlab.position.set(0, 0.18 + lH + 0.035, 0);
    body.add(beltSlab);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(uW, uH, uW), concMain);
    upper.position.set(0, 0.18 + lH + 0.07 + uH * 0.5, 0);
    body.add(upper);

    // Neutral raw-concrete flat roof deck (never team-filled!)
    const roofY = 0.18 + lH + 0.07 + uH;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(uW + 0.06, 0.07, uW + 0.06), concDark);
    roof.position.set(0, roofY + 0.035, 0);
    body.add(roof);

    // Hollow UN pale-blue (#6FB1E4) cornice perimeter trim (`markTeam`, 4 thin bars!)
    const trimY = roofY + 0.085;
    const tW = uW + 0.08;
    const barT = 0.068;
    const barH = 0.078;
    for (const sz of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(tW, barH, barT), unBlue);
        b.position.set(0, trimY, sz * (tW * 0.5 - barT * 0.5));
        markTeam(b);
        body.add(b);
    }
    for (const sx of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(barT, barH, tW - barT * 2), unBlue);
        b.position.set(sx * (tW * 0.5 - barT * 0.5), trimY, 0);
        markTeam(b);
        body.add(b);
    }

    // Stencilled white blockhouse number "06" on south face
    const numPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.02), stencilMat);
    numPlaque.position.set(-0.34, 0.44, lW * 0.5 + 0.008);
    body.add(numPlaque);

    // Heavy riveted steel rear door on north face + concrete hood & step
    const rearDoor = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.40, 0.05), steelMat);
    rearDoor.position.set(0, 0.38, -lW * 0.5 - 0.015);
    body.add(rearDoor);
    const doorHood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.22), concDark);
    doorHood.position.set(0, 0.60, -lW * 0.5 - 0.10);
    body.add(doorHood);

    // Corner lower concrete defensive cheek buttresses
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const butt = new THREE.Mesh(new THREE.BoxGeometry(0.14, lH, 0.14), concDark);
            butt.position.set(sx * (lW * 0.5 - 0.02), 0.18 + lH * 0.5, sz * (lW * 0.5 - 0.02));
            body.add(butt);
        }
    }

    // --- 3. Recessed Horizontal Firing Slits on All 4 Sides (Both Storeys) + Muzzle Flashes ---
    const flashes = [];
    function addSlit(x, y, z, rotY, slitW = 0.44) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.rotation.y = rotY;
        body.add(g);

        const recess = new THREE.Mesh(new THREE.BoxGeometry(slitW, 0.095, 0.05), slitDark);
        g.add(recess);
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(slitW + 0.08, 0.04, 0.08), concDark);
        lintel.position.set(0, 0.06, 0.015);
        g.add(lintel);

        const flash = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 6), flashMat);
        flash.rotation.x = Math.PI * 0.5;
        flash.position.set((flashes.length % 2 === 0 ? -0.10 : 0.10), 0, 0.12);
        flash.visible = false;
        g.add(flash);
        flashes.push(flash);
    }

    // Lower storey slits (skip north center where rear door sits)
    addSlit(0.24, 0.46, lW * 0.5 + 0.006, 0, 0.34);
    addSlit(lW * 0.5 + 0.006, 0.46, 0, Math.PI * 0.5, 0.48);
    addSlit(-lW * 0.5 - 0.006, 0.46, 0, -Math.PI * 0.5, 0.48);
    // Upper storey slits on all 4 sides
    const upperSlitY = 0.18 + lH + 0.07 + 0.24;
    addSlit(0, upperSlitY, uW * 0.5 + 0.006, 0, 0.68);
    addSlit(0, upperSlitY, -uW * 0.5 - 0.006, Math.PI, 0.68);
    addSlit(uW * 0.5 + 0.006, upperSlitY, 0, Math.PI * 0.5, 0.68);
    addSlit(-uW * 0.5 - 0.006, upperSlitY, 0, -Math.PI * 0.5, 0.68);

    // --- 4. Sandbagged Roof Parapet, Ammo Crate & Twin Vent Pipes ---
    const bagGeo = new THREE.BoxGeometry(0.22, 0.095, 0.14);
    const bagR = uW * 0.5 - 0.10;
    for (let i = -2; i <= 2; i++) {
        const p = i * 0.22;
        for (const sz of [-1, 1]) {
            const bag = new THREE.Mesh(bagGeo, sandbagMat);
            bag.position.set(p, trimY + 0.055, sz * bagR);
            bag.rotation.y = (i % 2 === 0 ? 0.05 : -0.05);
            body.add(bag);
        }
        if (Math.abs(i) < 2) {
            for (const sx of [-1, 1]) {
                const bag = new THREE.Mesh(bagGeo, sandbagMat);
                bag.rotation.y = Math.PI * 0.5 + (i % 2 === 0 ? 0.04 : -0.04);
                bag.position.set(sx * bagR, trimY + 0.055, p);
                body.add(bag);
            }
        }
    }
    // Roof olive ammo crate & twin steel air vents (max height ~1.36, cleanly inside headroom 1.4!)
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.24), oliveMat);
    crate.position.set(-0.18, roofY + 0.16, -0.04);
    body.add(crate);
    for (const vx of [0.22, 0.36]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.24, 8), steelMat);
        pipe.position.set(vx, roofY + 0.19, -0.18);
        body.add(pipe);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.05, 8), steelMat);
        cap.position.set(vx, roofY + 0.32, -0.18);
        body.add(cap);
    }

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.32);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.14, roofY + 0.09, 0.16, 0.24, false],
        [-0.26, roofY + 0.09, -0.18, 0.22, true],
        [0.52, 0.14, 0.72, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 3170);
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
                    animateMotion(mode, f) {
                        const isActive = mode === "active";
                        for (let i = 0; i < flashes.length; i++) {
                            flashes[i].visible = isActive && ((f + i) % 3 === 0);
                        }
                        flashMat.emissiveIntensity = isActive ? 3.2 : 0.0;
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            if (anim !== "active") {
                for (const fl of flashes) fl.visible = false;
                flashMat.emissiveIntensity = 0.0;
            }
        }
    };
}
