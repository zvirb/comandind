/**
 * Faction A 1950s UNCC Ordnance Design Office (GA-W09, sprite id `a-1950-ordnance-office`, 3x3 tiles, headroom 2.0).
 * Real-world inspiration: post-war armament research establishments (1947-1956).
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Concrete & packed gravel proving-yard pad (`build f0` & `destroyed`).
 * - Three-storey red-brown brick office block on the north-west quadrant with limestone
 *   belt courses, flat tar-and-gravel roof, parapet coping, skylight, brick chimneys,
 *   rooftop anemometer/aerial mast, and hollow UN pale-blue (`#6FB1E4`) `markTeam` parapet trim.
 * - Tall steel-mullioned drawing-hall windows glowing warmly with drafting-table tungsten light.
 * - Front-south recessed timber/steel entrance canopy, concrete steps, and yard sandbag backstop.
 * - South-east outdoor gun-barrel test bed: reinforced concrete recoil plinth, steel cradle
 *   rails, heavy cast-steel test barrel recoiling in `active`, overhead gantry beam, and brass
 *   instrumentation control booth with glowing warning lamp.
 * Distinct silhouette from NALF `cave-arsenal` (rock-cut arch & camouflaged yard) and GEC
 * `crystal-laboratory` (alpine slate-ivory glass lab). NO red cross, NO digital screens.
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

function createBrickMaterial(THREE, seed = 2601) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    // Mortar base
    ctx.fillStyle = "#B8AE9D";
    ctx.fillRect(0, 0, size, size);
    const rows = 16;
    const cols = 8;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
            const tint = Math.round((rng() - 0.5) * 28);
            const rr = Math.max(95, Math.min(205, 162 + tint));
            const gg = Math.max(58, Math.min(130, 88 + Math.round(tint * 0.6)));
            const bb = Math.max(44, Math.min(105, 68 + Math.round(tint * 0.5)));
            ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
            ctx.fillRect(c * cw + offset + 1.5, r * rh + 1.5, cw - 3, rh - 3);
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.04 });
}

function createYardPadMaterial(THREE, seed = 2602) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#7B7870";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 42; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(155,150,136,0.20)" : "rgba(76,74,68,0.22)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 18 + rng() * 38, 12 + rng() * 28, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.strokeStyle = "rgba(52,50,46,0.35)";
    ctx.lineWidth = 2;
    for (let k = 64; k < size; k += 64) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k, size);
        ctx.moveTo(0, k);
        ctx.lineTo(size, k);
        ctx.stroke();
    }
    for (let i = 0; i < 1600; i++) {
        const d = (rng() - 0.5) * 38;
        const v = Math.max(45, Math.min(210, Math.round(122 + d)));
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.32)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0.04 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 2608, roughness: 0.48, metalness: 0.55 });
    const hw = w * 0.45;
    const hd = d * 0.45;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.05, 0.05, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.05, 0.05);
    for (const hy of [0.32, h * 0.55, h - 0.08]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, steel);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, steel);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const brick = materials.createArmorMaterial("#874C3A", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const conc = materials.createArmorMaterial("#8A867C", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const steel = materials.createMetalMaterial("#3A4046", { seed: seed + 2, roughness: 0.65, metalness: 0.65 });
    const chunks = [
        [-0.48, 0.16, -0.46, 0.94, 0.28, 0.66, 0.18, brick],
        [0.42, 0.14, -0.22, 0.64, 0.22, 0.54, -0.26, conc],
        [-0.62, 0.11, 0.48, 0.52, 0.16, 0.42, 0.30, brick],
        [0.54, 0.12, 0.58, 0.72, 0.18, 0.32, -0.14, steel],
        [0.06, 0.10, 0.18, 0.48, 0.14, 0.44, 0.42, conc]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.06, ry, 0.08);
        g.add(m);
    }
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

    const yardMat = createYardPadMaterial(THREE, 2602);
    const brickMat = createBrickMaterial(THREE, 2601);
    const limestone = materials.createArmorMaterial("#CFC7B4", { seed: 2603, seamCount: 2, rivetDensity: 0.0, wear: 0.32 });
    const concrete = materials.createArmorMaterial("#8F8C82", { seed: 2604, seamCount: 2, rivetDensity: 0.0, wear: 0.44 });
    const tarRoof = materials.createArmorMaterial("#3C3D3B", { seed: 2605, seamCount: 2, rivetDensity: 0.0, wear: 0.56 });
    const olive = materials.createArmorMaterial("#5D6649", { seed: 2606, seamCount: 2, rivetDensity: 0.4, wear: 0.44 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2607, seamCount: 1, rivetDensity: 0.05, wear: 0.22 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 2609, roughness: 0.50, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#474E54", { seed: 2610, roughness: 0.42, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#BF9C4E", { seed: 2611, roughness: 0.35, metalness: 0.80 });
    const sandbag = materials.createArmorMaterial("#AA9A76", { seed: 2612, seamCount: 1, rivetDensity: 0.0, wear: 0.50 });
    const timber = materials.createArmorMaterial("#7D5836", { seed: 2613, seamCount: 1, rivetDensity: 0.0, wear: 0.46 });
    const windowGlow = new THREE.MeshStandardMaterial({
        color: "#FFF1C8",
        emissive: "#FFD685",
        emissiveIntensity: 1.05,
        roughness: 0.22,
        metalness: 0.14
    });
    const warnLampGlow = new THREE.MeshStandardMaterial({
        color: "#FFCA5E",
        emissive: "#FFA21E",
        emissiveIntensity: 1.15,
        roughness: 0.24,
        metalness: 0.08
    });
    const testFlashMat = materials.createEmissiveMaterial("#FFF0B8", 2.4);

    const emissiveMats = [windowGlow, warnLampGlow];
    const baseEmissiveIntensities = new Map([
        [windowGlow, 1.05],
        [warnLampGlow, 1.15]
    ]);

    // --- Ground Courtyard Pad (visible in build f0 & destroyed) ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.08, heightTiles * 0.96), yardMat);
    pad.position.set(0, 0.04, 0);
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Subtle perimeter concrete curb around proving yard
    for (const sz of [-1.42, 1.42]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.08, 0.08), concrete);
        curb.position.set(0, 0.09, sz);
        body.add(curb);
    }

    // --- Three-Storey Red-Brown Brick Office Block (North-West Quadrant) ---
    const offX = -0.34;
    const offZ = -0.58;
    const offW = 1.98;
    const offD = 1.18;
    const offH = 1.38; // 3 storeys inside headroom 2.0

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(offW + 0.08, 0.12, offD + 0.08), limestone);
    plinth.position.set(offX, 0.14, offZ);
    body.add(plinth);

    const brickMass = new THREE.Mesh(new THREE.BoxGeometry(offW, offH, offD), brickMat);
    brickMass.position.set(offX, 0.20 + offH * 0.5, offZ);
    body.add(brickMass);

    // Limestone horizontal belt courses between storeys
    for (const by of [0.64, 1.08, 1.56]) {
        const belt = new THREE.Mesh(new THREE.BoxGeometry(offW + 0.06, 0.06, offD + 0.06), limestone);
        belt.position.set(offX, by, offZ);
        body.add(belt);
    }

    // Flat tar-and-gravel roof recessed inside parapet
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(offW - 0.12, 0.06, offD - 0.12), tarRoof);
    roofSlab.position.set(offX, 1.60, offZ);
    body.add(roofSlab);

    // Parapet walls + hollow UN pale-blue team trim band (NOT a filled roof slab!)
    for (const dz of [-offD * 0.5 + 0.05, offD * 0.5 - 0.05]) {
        const par = new THREE.Mesh(new THREE.BoxGeometry(offW + 0.04, 0.12, 0.10), limestone);
        par.position.set(offX, 1.66, offZ + dz);
        body.add(par);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(offW + 0.06, 0.065, 0.12), unBlue);
        trim.position.set(offX, 1.72, offZ + dz);
        markTeam(trim);
        body.add(trim);
    }
    for (const dx of [-offW * 0.5 + 0.05, offW * 0.5 - 0.05]) {
        const par = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, offD), limestone);
        par.position.set(offX + dx, 1.66, offZ);
        body.add(par);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.065, offD), unBlue);
        trim.position.set(offX + dx, 1.72, offZ);
        markTeam(trim);
        body.add(trim);
    }

    // Rooftop skylight monitor, twin brick chimneys & spinning wind/radio aerial
    const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.44), darkSteel);
    skylight.position.set(offX - 0.36, 1.69, offZ);
    body.add(skylight);
    const skyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.36), windowGlow);
    skyGlass.position.set(offX - 0.36, 1.77, offZ);
    body.add(skyGlass);
    for (const sx of [0.36, 0.72]) {
        const stack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), brickMat);
        stack.position.set(offX + sx, 1.72, offZ - 0.34);
        body.add(stack);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.22), concrete);
        cap.position.set(offX + sx, 1.85, offZ - 0.34);
        body.add(cap);
    }
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.34, 6), darkSteel);
    mastPole.position.set(offX + 0.56, 1.78, offZ + 0.28);
    body.add(mastPole);
    const mastSpin = new THREE.Group();
    mastSpin.position.set(offX + 0.56, 1.94, offZ + 0.28);
    body.add(mastSpin);
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.03), brass);
    mastSpin.add(crossArm);
    for (const sx of [-0.20, 0.20]) {
        const cup = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), unBlue);
        cup.position.set(sx, 0, 0);
        markTeam(cup);
        mastSpin.add(cup);
    }

    // --- Tall Steel-Mullioned Drawing-Hall Windows (South & East Faces) ---
    // West bay: 3 storeys of crisp office windows; East bay: tall double-height drafting hall!
    for (let fl = 0; fl < 3; fl++) {
        const wy = 0.42 + fl * 0.44;
        for (const wx of [-0.74, -0.34]) {
            const pane = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.04), windowGlow);
            pane.position.set(offX + wx, wy, offZ + offD * 0.5 + 0.005);
            body.add(pane);
            const sill = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.06), limestone);
            sill.position.set(offX + wx, wy - 0.13, offZ + offD * 0.5 + 0.01);
            body.add(sill);
        }
    }
    // Tall drawing-hall windows spanning floors 2 & 3 on east half of south & east facades
    for (const wx of [0.16, 0.62]) {
        const tallPane = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.04), windowGlow);
        tallPane.position.set(offX + wx, 1.08, offZ + offD * 0.5 + 0.005);
        body.add(tallPane);
        const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.74, 0.06), darkSteel);
        mullionV.position.set(offX + wx, 1.08, offZ + offD * 0.5 + 0.012);
        body.add(mullionV);
        const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.06), darkSteel);
        mullionH.position.set(offX + wx, 1.08, offZ + offD * 0.5 + 0.012);
        body.add(mullionH);
    }
    // East gable wall tall drawing-hall bay
    for (const wz of [-0.26, 0.26]) {
        const ePane = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.34), windowGlow);
        ePane.position.set(offX + offW * 0.5 + 0.005, 1.08, offZ + wz);
        body.add(ePane);
        const mV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.035), darkSteel);
        mV.position.set(offX + offW * 0.5 + 0.012, 1.08, offZ + wz);
        body.add(mV);
    }
    // Rear north windows (dimmed variety)
    for (const wx of [-0.62, 0.0, 0.62]) {
        const nPane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.04), windowGlow);
        nPane.position.set(offX + wx, 1.24, offZ - offD * 0.5 - 0.005);
        body.add(nPane);
    }

    // Recessed entrance doorway, canopy hood & steps on south-east face of office block
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.05), timber);
    door.position.set(offX + 0.38, 0.38, offZ + offD * 0.5 + 0.01);
    body.add(door);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.28), olive);
    canopy.position.set(offX + 0.38, 0.58, offZ + offD * 0.5 + 0.14);
    body.add(canopy);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.22), limestone);
    steps.position.set(offX + 0.38, 0.12, offZ + offD * 0.5 + 0.12);
    body.add(steps);

    // --- South Yard: Outdoor Heavy Gun-Barrel Test Bed & Sandbag Firing Butt ---
    const bedZ = 0.78;
    const bedPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.18, 0.84), concrete);
    bedPlinth.position.set(-0.22, 0.17, bedZ);
    body.add(bedPlinth);
    // Steel cradle rails along recoil bed
    for (const sz of [-0.22, 0.22]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.08), darkSteel);
        rail.position.set(-0.22, 0.30, bedZ + sz);
        body.add(rail);
    }
    // Recoil carriage & heavy cast-steel test gun barrel (points east toward sandbag butt!)
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(-0.22, 0.52, bedZ);
    body.add(barrelGroup);
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.44), olive);
    cradle.position.set(-0.24, -0.06, 0);
    barrelGroup.add(cradle);
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.26), gunSteel);
    breech.position.set(-0.56, 0.02, 0);
    barrelGroup.add(breech);
    const gunTube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.095, 1.38, 12), gunSteel);
    gunTube.rotation.z = Math.PI * 0.5;
    gunTube.position.set(0.18, 0.04, 0);
    barrelGroup.add(gunTube);
    const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.14, 10), darkSteel);
    muzzleRing.rotation.z = Math.PI * 0.5;
    muzzleRing.position.set(0.84, 0.04, 0);
    barrelGroup.add(muzzleRing);
    const brassCollar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 6, 12), brass);
    brassCollar.rotation.y = Math.PI * 0.5;
    brassCollar.position.set(-0.28, 0.04, 0);
    barrelGroup.add(brassCollar);

    // Subtle warm muzzle flash puff visible briefly during `active`
    const testFlash = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), testFlashMat);
    testFlash.position.set(0.96, 0.04, 0);
    testFlash.visible = false;
    barrelGroup.add(testFlash);

    // Overhead steel A-frame test gantry over the recoil bed
    for (const gx of [-0.66, 0.18]) {
        for (const sz of [-0.36, 0.36]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.72, 0.065), darkSteel);
            post.position.set(gx, 0.58, bedZ + sz);
            body.add(post);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.80), olive);
        beam.position.set(gx, 0.94, bedZ);
        body.add(beam);
    }
    // Heavy cast-steel test barrel exposed cleanly in front of north-offset gantry rail
    const hoistBeam = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.065, 0.07), unBlue);
    hoistBeam.position.set(-0.24, 0.94, bedZ - 0.34);
    markTeam(hoistBeam);
    body.add(hoistBeam);

    // Timber & sandbag firing butt / test stop at east end of yard
    const buttX = 1.04;
    const buttBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.86), sandbag);
    buttBase.position.set(buttX, 0.42, bedZ);
    body.add(buttBase);
    const buttPlate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.68), darkSteel);
    buttPlate.position.set(buttX - 0.25, 0.42, bedZ);
    body.add(buttPlate);
    for (const sz of [-0.34, 0.34]) {
        const timberPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.76, 0.09), timber);
        timberPost.position.set(buttX + 0.20, 0.46, bedZ + sz);
        body.add(timberPost);
    }

    // Small instrumentation booth & amber warning lamp on east yard flank
    const booth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.64, 0.58), olive);
    booth.position.set(1.04, 0.40, -0.36);
    body.add(booth);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.64), darkSteel);
    boothRoof.position.set(1.04, 0.74, -0.36);
    body.add(boothRoof);
    const boothWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.32), windowGlow);
    boothWin.position.set(0.75, 0.48, -0.36);
    body.add(boothWin);
    const warnLamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), warnLampGlow);
    warnLamp.position.set(1.04, 0.84, -0.36);
    body.add(warnLamp);

    // Timber crate stack beside booth
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), timber);
    crate.position.set(0.96, 0.20, 0.14);
    body.add(crate);

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.56);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [offX - 0.34, 1.82, offZ + 0.02, 0.32, false],
        [offX + 0.42, 1.66, offZ + 0.18, 0.28, true],
        [-0.22, 0.34, bedZ, 0.30, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2619);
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
                        testFlash.visible = false;
                        barrelGroup.position.x = -0.22;
                        if (mode === "idle") {
                            mastSpin.rotation.y = phase;
                            warnLampGlow.emissiveIntensity = 0.85 + Math.sin(phase) * 0.25;
                        } else if (mode === "active") {
                            mastSpin.rotation.y = phase * 2;
                            warnLampGlow.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.9;
                            windowGlow.emissiveIntensity = 1.35 + Math.sin(phase) * 0.22;
                            // Periodic proof-test barrel recoil pulse
                            if (f === 0) {
                                barrelGroup.position.x = -0.34;
                                testFlash.visible = true;
                            } else if (f === 1) {
                                barrelGroup.position.x = -0.28;
                            }
                        } else {
                            mastSpin.rotation.y = 0;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
