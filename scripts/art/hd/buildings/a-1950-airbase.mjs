/**
 * Faction A 1950s UNCC Concrete Airbase (GA-W16, sprite id `a-1950-airbase`, 6x3 tiles, headroom 2.0).
 * Real-world inspiration: heavy RAF and USAF concrete airbases of the early 1950s.
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Heavy poured-concrete 6x3 apron & E-W runway (`build f0` & `destroyed`) with expansion
 *   joints, rubber touchdown marks, painted white threshold bars, centreline dashes,
 *   and stencil numerals `09` / `27`, flanked by 8 chasing runway edge lamps.
 * - NW apron: olive corrugated-steel arched bowstring hangar with curved ribs, sliding
 *   hangar doors, warm interior glow, and hollow UN pale-blue (`#6FB1E4`) arch trim.
 * - North-center: square red-brown brick RAF/USAF control tower with wrap-around glazed
 *   observation cab, catwalk rail, hollow UN blue parapet trim, and rotating beacon.
 * - NE apron: aviation fuel stand (cradled avgas tank, hose rack, parked yellow-olive
 *   fuel bowser truck) and a striped windsock pole.
 * Distinct silhouette from NALF `b-1950-smugglers-airstrip` (dirt strip, oil drums, camo net).
 * NO red cross, NO digital screens.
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

function createRunwayConcreteMaterial(THREE, seed = 2701) {
    const w = 1024;
    const h = 512;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    // North apron concrete
    ctx.fillStyle = "#7D7B73";
    ctx.fillRect(0, 0, w, h);

    // Slightly lighter E-W main runway slab across south half
    const ryTop = Math.round(h * 0.44);
    const ryH = Math.round(h * 0.49);
    ctx.fillStyle = "#8C8A81";
    ctx.fillRect(16, ryTop, w - 32, ryH);

    // Subtle concrete slab joints across apron & runway
    ctx.strokeStyle = "rgba(48,46,42,0.34)";
    ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }

    // Weathering variation
    for (let i = 0; i < 65; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(170,168,158,0.14)" : "rgba(58,56,52,0.15)";
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 24 + rng() * 64, 12 + rng() * 28, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Dark rubber tyre touchdown marks
    for (const dx of [220, 740]) {
        ctx.fillStyle = "rgba(38,38,36,0.32)";
        ctx.fillRect(dx, ryTop + ryH * 0.34, 96, 12);
        ctx.fillRect(dx, ryTop + ryH * 0.58, 96, 12);
    }

    // White runway edge borders
    ctx.fillStyle = "#E6E3D8";
    ctx.fillRect(28, ryTop + 10, w - 56, 7);
    ctx.fillRect(28, ryTop + ryH - 17, w - 56, 7);

    // Piano-key threshold bars (west & east ends)
    for (let i = 0; i < 6; i++) {
        const by = ryTop + 28 + i * 32;
        ctx.fillRect(38, by, 54, 16);
        ctx.fillRect(w - 92, by, 54, 16);
    }

    // Painted centreline dashes
    const cy = ryTop + ryH * 0.5;
    for (let x = 225; x < w - 245; x += 68) {
        ctx.fillRect(x, cy - 6, 40, 12);
    }

    // Stencil runway numerals `09` (west) and `27` (east) rotated along runway axis
    ctx.fillStyle = "#EDEAE0";
    ctx.font = "bold 74px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(152, cy);
    ctx.rotate(Math.PI * 0.5);
    ctx.fillText("09", 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(w - 152, cy);
    ctx.rotate(-Math.PI * 0.5);
    ctx.fillText("27", 0, 0);
    ctx.restore();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0.04 });
}

function createCorrugatedOliveMaterial(THREE) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#5B634A";
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = "rgba(230,228,210,0.12)";
        ctx.fillRect(x, 0, 3, size);
        ctx.fillStyle = "rgba(20,24,18,0.24)";
        ctx.fillRect(x + 4, 0, 3, size);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 1);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.44, side: THREE.DoubleSide });
}

function createBrickMaterial(THREE, seed = 2702) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#B8AE9D";
    ctx.fillRect(0, 0, size, size);
    for (let r = 0; r < 10; r++) {
        const off = (r % 2) * 10;
        for (let c = -1; c <= 7; c++) {
            const d = Math.round((rng() - 0.5) * 24);
            ctx.fillStyle = `rgb(${156 + d},${86 + Math.round(d * 0.6)},${66 + Math.round(d * 0.5)})`;
            ctx.fillRect(c * 20 + off + 1, r * 12.8 + 1, 18, 10.8);
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.04 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 2708, roughness: 0.48, metalness: 0.55 });
    const hw = w * 0.46;
    const hd = d * 0.44;
    for (const sx of [-hw, 0, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.05, 0.05);
    const barZ = new THREE.BoxGeometry(0.05, 0.05, hd * 2);
    for (const hy of [0.32, h - 0.10]) {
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
    const conc = materials.createArmorMaterial("#8A877D", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const olive = materials.createMetalMaterial("#454C39", { seed: seed + 1, roughness: 0.72, metalness: 0.42 });
    const brick = materials.createArmorMaterial("#8E503E", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const chunks = [
        [-1.65, 0.16, -0.56, 1.35, 0.24, 0.76, 0.14, olive],
        [0.05, 0.15, -0.58, 0.68, 0.26, 0.58, -0.22, brick],
        [1.72, 0.13, -0.52, 0.88, 0.20, 0.46, 0.26, conc],
        [-0.42, 0.09, 0.42, 0.74, 0.12, 0.42, -0.16, conc],
        [0.98, 0.10, 0.48, 0.58, 0.14, 0.36, 0.32, olive]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.05, ry, 0.06);
        g.add(m);
    }
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 6;
    const heightTiles = spec.heightTiles || 3;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const runwayMat = createRunwayConcreteMaterial(THREE, 2701);
    const corrOlive = createCorrugatedOliveMaterial(THREE);
    const brickMat = createBrickMaterial(THREE, 2702);
    const concrete = materials.createArmorMaterial("#939087", { seed: 2703, seamCount: 2, rivetDensity: 0.0, wear: 0.40 });
    const olive = materials.createArmorMaterial("#5D6649", { seed: 2704, seamCount: 2, rivetDensity: 0.35, wear: 0.44 });
    const oliveDark = materials.createArmorMaterial("#414734", { seed: 2705, seamCount: 2, rivetDensity: 0.35, wear: 0.54 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2706, seamCount: 1, rivetDensity: 0.05, wear: 0.22 });
    const fuelYellow = materials.createArmorMaterial("#D3A32C", { seed: 2707, seamCount: 1, rivetDensity: 0.1, wear: 0.40 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 2709, roughness: 0.50, metalness: 0.72 });
    const cabGlass = new THREE.MeshStandardMaterial({ color: "#3D5E70", roughness: 0.18, metalness: 0.48 });
    const sockOrange = new THREE.MeshStandardMaterial({ color: "#E05B2B", roughness: 0.76, metalness: 0.0 });
    const sockWhite = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.80, metalness: 0.0 });
    const hangarDark = new THREE.MeshStandardMaterial({ color: "#1B1E1A", roughness: 0.95, metalness: 0.0 });
    const hangarLamp = new THREE.MeshStandardMaterial({
        color: "#FFE8B0",
        emissive: "#FFC45A",
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.0
    });
    const beaconGreen = new THREE.MeshStandardMaterial({
        color: "#80F09A",
        emissive: "#3AD86A",
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.0
    });
    const beaconAmber = new THREE.MeshStandardMaterial({
        color: "#FFD060",
        emissive: "#FFA21E",
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.0
    });

    const runwayLampMats = [];
    const emissiveMats = [hangarLamp, beaconGreen, beaconAmber];
    const baseEmissiveIntensities = new Map([
        [hangarLamp, 1.5],
        [beaconGreen, 1.8],
        [beaconAmber, 1.8]
    ]);

    // --- Heavy 6x3 Poured Concrete Runway & Taxiway Apron ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.97, 0.08, heightTiles * 0.95), runwayMat);
    pad.position.set(0, 0.04, 0);
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 8 Runway Edge Approach Lamps ---
    for (let i = 0; i < 4; i++) {
        const lx = -2.25 + i * 1.50;
        for (const lz of [-0.06, 1.32]) {
            const lm = new THREE.MeshStandardMaterial({
                color: "#FFE6A0",
                emissive: "#FFA828",
                emissiveIntensity: 1.1,
                roughness: 0.2,
                metalness: 0.0
            });
            runwayLampMats.push(lm);
            emissiveMats.push(lm);
            baseEmissiveIntensities.set(lm, 1.1);

            const base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), darkSteel);
            base.position.set(lx, 0.10, lz);
            body.add(base);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), lm);
            bulb.position.set(lx, 0.15, lz);
            body.add(bulb);
        }
    }

    // --- NW Apron: Olive Corrugated-Steel Arched Bowstring Hangar ---
    const hanX = -1.62;
    const hanZ = -0.68;
    const hanW = 2.02;
    const hanD = 1.12;
    const hanR = 0.56;

    // Low concrete stem walls
    for (const dx of [-hanW * 0.5 + 0.07, hanW * 0.5 - 0.07]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, hanD), concrete);
        wall.position.set(hanX + dx, 0.29, hanZ);
        body.add(wall);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hanW, 0.72, 0.12), oliveDark);
    backWall.position.set(hanX, 0.44, hanZ - hanD * 0.5 + 0.06);
    body.add(backWall);

    // Curved arched corrugated barrel roof oriented with opening facing south (+Z)
    const archGeo = new THREE.CylinderGeometry(hanR, hanR, hanW, 18, 1, true, 0, Math.PI);
    archGeo.rotateZ(Math.PI * 0.5);
    const archRoof = new THREE.Mesh(archGeo, corrOlive);
    archRoof.position.set(hanX, 0.46, hanZ);
    archRoof.scale.set(1.0, 0.96, hanD / (hanR * 2));
    body.add(archRoof);

    // External steel arch ribs + hollow UN pale-blue end-fascia arch trim
    for (const rx of [-0.98, -0.34, 0.34, 0.98]) {
        const isEnd = Math.abs(rx) > 0.9;
        const rib = new THREE.Mesh(
            new THREE.TorusGeometry(hanR + 0.015, isEnd ? 0.048 : 0.032, 6, 18, Math.PI),
            isEnd ? unBlue : oliveDark
        );
        rib.rotation.y = Math.PI * 0.5;
        rib.position.set(hanX + rx, 0.46, hanZ);
        rib.scale.set(hanD / (hanR * 2), 0.96, 1.0);
        if (isEnd) markTeam(rib);
        body.add(rib);
    }

    // Dark recessed hangar bay opening & partially open sliding steel doors
    const bayBack = new THREE.Mesh(new THREE.BoxGeometry(hanW - 0.32, 0.58, 0.08), hangarDark);
    bayBack.position.set(hanX, 0.37, hanZ + 0.18);
    body.add(bayBack);
    const interiorGlow = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.06), hangarLamp);
    interiorGlow.position.set(hanX, 0.62, hanZ + 0.24);
    body.add(interiorGlow);
    for (const sx of [-0.68, 0.68]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.60, 0.06), olive);
        door.position.set(hanX + sx, 0.38, hanZ + hanD * 0.5 - 0.04);
        body.add(door);
    }

    // --- North-Center: Square Brick & Concrete RAF/USAF Control Tower ---
    const towX = 0.06;
    const towZ = -0.74;
    const towBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.76), brickMat);
    towBase.position.set(towX, 0.44, towZ);
    body.add(towBase);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.84), concrete);
    belt.position.set(towX, 0.82, towZ);
    body.add(belt);
    // Catwalk gallery & hollow UN pale-blue team trim band around cab roof
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 0.72), cabGlass);
    cab.position.set(towX, 1.03, towZ);
    body.add(cab);
    for (const mx of [-0.36, 0.0, 0.36]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.74), darkSteel);
        p.position.set(towX + mx, 1.03, towZ);
        body.add(p);
    }
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.86), concrete);
    cabRoof.position.set(towX, 1.24, towZ);
    body.add(cabRoof);
    // Hollow UN blue parapet trim frame on tower roof
    for (const dz of [-0.40, 0.40]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.07), unBlue);
        bar.position.set(towX, 1.30, towZ + dz);
        markTeam(bar);
        body.add(bar);
    }
    for (const dx of [-0.40, 0.40]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.88), unBlue);
        bar.position.set(towX + dx, 1.30, towZ);
        markTeam(bar);
        body.add(bar);
    }
    // Rotating dual-color airport beacon bar + aerial whip
    const beaconSpin = new THREE.Group();
    beaconSpin.position.set(towX, 1.39, towZ);
    body.add(beaconSpin);
    const bBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.07), darkSteel);
    beaconSpin.add(bBar);
    const bGreen = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), beaconGreen);
    bGreen.position.set(-0.12, 0, 0);
    beaconSpin.add(bGreen);
    const bAmber = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), beaconAmber);
    bAmber.position.set(0.12, 0, 0);
    beaconSpin.add(bAmber);

    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.34, 6), darkSteel);
    whip.position.set(towX + 0.28, 1.44, towZ - 0.28);
    body.add(whip);

    // --- NE Apron: Aviation Fuel Stand, Avgas Tank, Bowser Truck & Windsock ---
    const tankX = 1.44;
    const tankZ = -0.82;
    for (const dx of [-0.36, 0.36]) {
        const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.50), concrete);
        cradle.position.set(tankX + dx, 0.22, tankZ);
        body.add(cradle);
    }
    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.02, 14), fuelYellow);
    fuelTank.rotation.z = Math.PI * 0.5;
    fuelTank.position.set(tankX, 0.48, tankZ);
    body.add(fuelTank);
    for (const dx of [-0.30, 0.30]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.025, 6, 14), darkSteel);
        band.rotation.y = Math.PI * 0.5;
        band.position.set(tankX + dx, 0.48, tankZ);
        body.add(band);
    }
    // Hose rack beside fuel tank
    const hosePost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.14), darkSteel);
    hosePost.position.set(tankX - 0.68, 0.29, tankZ + 0.22);
    body.add(hosePost);

    // Parked 1950s aviation fuel bowser truck facing west
    const bowserX = 1.72;
    const bowserZ = -0.28;
    const bChassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.36), darkSteel);
    bChassis.position.set(bowserX, 0.18, bowserZ);
    body.add(bChassis);
    const bCab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.34), olive);
    bCab.position.set(bowserX - 0.30, 0.36, bowserZ);
    body.add(bCab);
    const bCabTrim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.05, 0.36), unBlue);
    bCabTrim.position.set(bowserX - 0.30, 0.51, bowserZ);
    markTeam(bCabTrim);
    body.add(bCabTrim);
    const bBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.56, 12), fuelYellow);
    bBarrel.rotation.z = Math.PI * 0.5;
    bBarrel.position.set(bowserX + 0.16, 0.38, bowserZ);
    body.add(bBarrel);

    // Striped windsock on slim NE steel pole (inside headroom 2.0)
    const sockX = 2.48;
    const sockZ = -0.78;
    const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 1.06, 6), darkSteel);
    sockPole.position.set(sockX, 0.61, sockZ);
    body.add(sockPole);
    const sockPivot = new THREE.Group();
    sockPivot.position.set(sockX, 1.12, sockZ);
    body.add(sockPivot);
    for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.068 - i * 0.01, 0.076 - i * 0.01, 0.11, 8),
            i % 2 === 0 ? sockOrange : sockWhite
        );
        seg.rotation.z = Math.PI * 0.5;
        seg.position.set(-0.08 - i * 0.11, -i * 0.02, 0);
        sockPivot.add(seg);
    }

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.24);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hanX + 0.18, 1.02, hanZ, 0.36, false],
        [0.42, 0.14, 0.56, 0.38, true],
        [towX, 1.32, towZ, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2719);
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
                            beaconSpin.rotation.y = phase;
                            sockPivot.rotation.y = 0.3 + Math.sin(phase) * 0.16;
                            for (const lm of runwayLampMats) lm.emissiveIntensity = 0.9;
                        } else if (mode === "active") {
                            beaconSpin.rotation.y = phase * 2;
                            sockPivot.rotation.y = 0.3 + Math.sin(phase) * 0.34;
                            for (let i = 0; i < runwayLampMats.length; i++) {
                                const col = Math.floor(i / 2);
                                runwayLampMats[i].emissiveIntensity = (col === (f % 4)) ? 2.8 : 0.7;
                            }
                        } else {
                            beaconSpin.rotation.y = 0;
                            sockPivot.rotation.y = 0.3;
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
