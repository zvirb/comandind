/**
 * Faction B 1950s NALF Torpedo Boathouse (GB-W31, sprite id `b-1950-torpedo-boathouse`, 2x3 tiles, 4 shore facings).
 * Real-world inspiration: hidden shore torpedo batteries (Oscarsborg, Norway 1940) disguised as fishermen's boathouses.
 * Built in true isotropic tile units inside `facingPivot` under `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`)
 * following `b-1950-jetty.mjs` so all 4 cardinal shore directions (0=water S, 1=water E, 2=water N, 3=water W)
 * align cleanly on 2x3 / 3x2 grid tiles.
 * - Land side (Z in [-1.42, -0.10]): irregular desert stone & sandy earth embankment with crates, coiled rope,
 *   oil drums, and weathered rear timber walkway.
 * - Water side (Z in [-0.10, +1.42]): NO solid water plane (live sea renders beneath!). Crooked tarred timber
 *   pilings with diagonal X-bracing supporting twin open greased launch rail walkways.
 * - Weathered plank boathouse straddling shore and piles, patched rusty corrugated-tin gable roof, hung
 *   fishing nets with cork/glass floats on the side walls, targeted NALF crimson (#B83A2D) `markTeam` gable
 *   fascia bargeboards and small harbour pennant.
 * - Twin water-side timber doors swing open in `active`, revealing two straight-running dark-steel/brass-head
 *   torpedoes sliding forward down the greased rails on f2/f4 (guarded during `build` when `t < 0.86`).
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

function createSandbankMaterial(THREE, seed = 2311) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#9A825C";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(180,156,114,0.22)" : "rgba(102,82,52,0.24)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 34, 10 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1400; i++) {
        const d = (rng() - 0.5) * 42;
        ctx.fillStyle = `rgba(${154 + Math.round(d)},${130 + Math.round(d)},${92 + Math.round(d)},0.34)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createPlankWallMaterial(THREE, baseHex = "#7A6248", seed = 2312) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#2E2318";
    ctx.fillRect(0, 0, size, size);
    const num = parseInt(baseHex.replace("#", ""), 16);
    const planks = 14;
    const pitch = size / planks;
    for (let i = 0; i < planks; i++) {
        const x = Math.round(i * pitch);
        const shade = Math.round((rng() - 0.5) * 30);
        const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + shade));
        const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + shade));
        const b = Math.max(0, Math.min(255, (num & 255) + shade));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x + 2, 0, Math.round(pitch - 3), size);
        ctx.fillStyle = "rgba(255,238,200,0.10)";
        ctx.fillRect(x + 2, 0, 2, size);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0.04 });
}

function createCorrugatedTinMaterial(THREE, baseHex = "#868276", seed = 2313) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = "rgba(255,250,235,0.14)";
        ctx.fillRect(x, 0, 3, size);
        ctx.fillStyle = "rgba(36,28,20,0.22)";
        ctx.fillRect(x + 4, 0, 3, size);
    }
    for (let i = 0; i < 18; i++) {
        ctx.fillStyle = rng() > 0.4 ? "rgba(132,68,36,0.36)" : "rgba(86,52,28,0.28)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 12 + rng() * 24, 6 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.74, metalness: 0.40 });
}

function createFishingNetMaterial(THREE, seed = 2314) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "#8C7D5C";
    ctx.lineWidth = 3;
    for (let i = -size; i < size * 2; i += 14) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i + size, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
    }
    // Weathered knots
    ctx.fillStyle = "#5F523B";
    for (let i = 0; i < 24; i++) {
        ctx.fillRect(rng() * size, rng() * size, 5, 5);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.40,
        side: THREE.DoubleSide,
        roughness: 0.94,
        metalness: 0.02
    });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const timber = materials.createArmorMaterial("#9B7948", { seed: 2318, seamCount: 2, rivetDensity: 0.0 });
    const hw = w * 0.42;
    const hd = d * 0.43;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.075, h, 0.075), timber);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    const barZ = new THREE.BoxGeometry(0.055, 0.055, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.055, 0.055);
    for (const hy of [0.30, h - 0.10]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, timber);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, timber);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const burntWood = materials.createArmorMaterial("#463526", { seed, seamCount: 2, rivetDensity: 0.0 });
    const tin = materials.createMetalMaterial("#5A4E44", { seed: seed + 1, roughness: 0.78, metalness: 0.35 });
    const stone = materials.createArmorMaterial("#6B5A44", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
    const chunks = [
        [-0.22, 0.14, -0.78, 0.76, 0.22, 0.70, 0.18, stone],
        [0.24, 0.16, -0.18, 0.84, 0.18, 0.68, -0.22, tin],
        [-0.14, 0.12, 0.42, 0.78, 0.12, 0.56, 0.26, burntWood],
        [0.08, 0.10, 0.98, 0.64, 0.10, 0.42, -0.16, burntWood]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    // Broken piling stubs on open water side
    for (const [x, y, z, rx, rz] of [[-0.56, 0.16, 1.08, 0.22, 0.18], [0.54, 0.15, 0.92, -0.18, -0.22]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.46, 7), burntWood);
        p.position.set(x, y, z);
        p.rotation.set(rx, 0.2, rz);
        g.add(p);
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandMat = createSandbankMaterial(THREE, 2311);
    const plankMat = createPlankWallMaterial(THREE, "#7D654A", 2312);
    const plankDeck = createPlankWallMaterial(THREE, "#896A46", 2315);
    const tinMat = createCorrugatedTinMaterial(THREE, "#6E6C64", 2313);
    const tinRust = createCorrugatedTinMaterial(THREE, "#8C5D3E", 2316);
    const netMat = createFishingNetMaterial(THREE, 2314);
    const rockMat = materials.createArmorMaterial("#7A6A50", { seed: 2317, seamCount: 2, rivetDensity: 0.0 });
    const tarPile = materials.createArmorMaterial("#3B2E22", { seed: 2319, seamCount: 2, rivetDensity: 0.04 });
    const timberDark = materials.createArmorMaterial("#523C28", { seed: 2320, seamCount: 2, rivetDensity: 0.0 });
    const steelDark = materials.createMetalMaterial("#2E3438", { seed: 2321, roughness: 0.50, metalness: 0.72 });
    const brassHead = materials.createMetalMaterial("#B5934D", { seed: 2322, roughness: 0.36, metalness: 0.76 });
    const floatGlass = new THREE.MeshStandardMaterial({ color: "#6E928A", roughness: 0.34, metalness: 0.16 });
    const floatCork = materials.createArmorMaterial("#B88F5A", { seed: 2323, seamCount: 0, rivetDensity: 0.0 });
    const crateMat = materials.createArmorMaterial("#8F6E45", { seed: 2324, seamCount: 2, rivetDensity: 0.0 });
    const drumMat = materials.createMetalMaterial("#6D4A36", { seed: 2325, roughness: 0.68, metalness: 0.42 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2A", { seed: 2326, seamCount: 1, rivetDensity: 0.05 });

    const lanternGlow = materials.createEmissiveMaterial("#FFB64C", 1.25);
    const emissiveMats = [lanternGlow];
    const baseEmissiveIntensities = [1.25];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    const deckY = 0.22;

    // --- 1. Shore Embankment (Z in [-1.38, -0.10]; NO solid water plane on Z > -0.10!) ---
    const shore = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.18, 1.28), sandMat);
    shore.position.set(0, 0.09, -0.74);
    shore.receiveShadow = true;
    body.add(shore);

    for (const [rx, rz, rs] of [[-0.68, -0.18, 0.13], [0.68, -0.22, 0.14], [-0.42, -1.26, 0.12], [0.46, -1.28, 0.12]]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
        rock.scale.set(1.2, 0.72, 1.0);
        rock.position.set(rx, 0.14, rz);
        body.add(rock);
    }

    // Rear shore props: fuel drum, supply crate, sleeper path
    const walk = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.48), plankDeck);
    walk.position.set(0, 0.20, -1.06);
    body.add(walk);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.22), crateMat);
    crate.position.set(-0.62, 0.27, -0.98);
    crate.rotation.y = 0.22;
    body.add(crate);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.24, 10), drumMat);
    drum.position.set(0.60, 0.30, -1.04);
    body.add(drum);

    // --- 2. Open Tarred Timber Pilings & Cross-Bracing Over Water (Z > -0.10) ---
    for (const px of [-0.66, 0.66]) {
        for (const pz of [0.10, 0.62, 1.18]) {
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.34, 7), tarPile);
            pile.position.set(px, 0.11, pz);
            pile.rotation.z = px > 0 ? -0.05 : 0.05;
            body.add(pile);
        }
    }
    for (const px of [-0.26, 0.26]) {
        for (const pz of [0.62, 1.18]) {
            const midPile = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.30, 7), tarPile);
            midPile.position.set(px, 0.09, pz);
            body.add(midPile);
        }
    }

    // Timber cross-beams & plank deck apron supporting the torpedo launch rails
    const deckBack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 1.48), plankDeck);
    deckBack.position.set(0, deckY, -0.12);
    deckBack.receiveShadow = true;
    body.add(deckBack);

    // Twin open seaward launch piers leaving a water gap between them at the far +Z end!
    for (const rx of [-0.36, 0.36]) {
        const railDeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.72), plankDeck);
        railDeck.position.set(rx, deckY, 0.94);
        body.add(railDeck);

        // Twin greased dark-steel launch rails per torpedo lane
        for (const off of [-0.075, 0.075]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.045, 1.16), steelDark);
            rail.position.set(rx + off, deckY + 0.05, 0.72);
            body.add(rail);
        }
    }

    // --- 3. Weathered Plank Fisherman's Boathouse Straddling Shore & Piles ---
    const houseZ = -0.18;
    const houseLen = 1.24;
    const wallH = 0.56;

    // Side & rear weathered plank walls (open interior void toward +Z)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.28, wallH, 0.12), plankMat);
    backWall.position.set(0, deckY + wallH * 0.5, houseZ - houseLen * 0.5 + 0.06);
    body.add(backWall);

    for (const sx of [-0.58, 0.58]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, houseLen), plankMat);
        sideWall.position.set(sx, deckY + wallH * 0.5, houseZ);
        body.add(sideWall);
    }

    // Dark recessed interior shadow box behind doors so open mouth reads deep
    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(1.04, wallH - 0.06, 0.78), timberDark);
    innerBack.position.set(0, deckY + (wallH - 0.06) * 0.5, houseZ - 0.12);
    body.add(innerBack);

    // Front lintel header above twin torpedo launch doors
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.11, 0.14), plankMat);
    lintel.position.set(0, deckY + wallH - 0.03, houseZ + houseLen * 0.5 - 0.05);
    body.add(lintel);

    // Hung fishing nets & glass/cork floats along both side walls
    for (const sx of [-0.66, 0.66]) {
        const net = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.42), netMat);
        net.position.set(sx, deckY + 0.30, houseZ + 0.06);
        net.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        body.add(net);
        for (let i = 0; i < 4; i++) {
            const fl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), i % 2 === 0 ? floatGlass : floatCork);
            fl.position.set(sx + (sx > 0 ? 0.025 : -0.025), deckY + 0.47 - (i % 2) * 0.05, houseZ - 0.28 + i * 0.22);
            body.add(fl);
        }
    }

    // --- 4. Patched Rusty Corrugated-Tin Gable Roof & Targeted `markTeam` Trim ---
    const slopeGeo = new THREE.BoxGeometry(0.90, 0.06, 1.44);
    const slopeL = new THREE.Mesh(slopeGeo, tinMat);
    slopeL.position.set(-0.37, deckY + wallH + 0.16, houseZ);
    slopeL.rotation.z = 0.42;
    body.add(slopeL);

    const slopeR = new THREE.Mesh(slopeGeo, tinMat);
    slopeR.position.set(0.37, deckY + wallH + 0.16, houseZ);
    slopeR.rotation.z = -0.42;
    body.add(slopeR);

    // Patched rusty tin replacement sheet overlapping east roof slope
    const rustPatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.56), tinRust);
    rustPatch.position.set(0.34, deckY + wallH + 0.20, houseZ + 0.24);
    rustPatch.rotation.z = -0.42;
    body.add(rustPatch);

    // Wooden gable triangles front & back
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-0.64, 0);
    gableShape.lineTo(0.64, 0);
    gableShape.lineTo(0, 0.32);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: houseLen, bevelEnabled: false });
    const gable = new THREE.Mesh(gableGeo, timberDark);
    gable.position.set(0, deckY + wallH, houseZ - houseLen * 0.5);
    body.add(gable);

    // Ridge beam (apex <= 1.20!)
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 1.48), steelDark);
    ridge.position.set(0, deckY + wallH + 0.34, houseZ);
    body.add(ridge);

    // Targeted NALF crimson `markTeam` trim: gable fascia bargeboards + small corner harbour flag
    for (const sz of [houseZ + 0.72, houseZ - 0.72]) {
        const bL = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.068, 0.045), teamRed);
        bL.position.set(-0.37, deckY + wallH + 0.16, sz);
        bL.rotation.z = 0.42;
        markTeam(bL);
        body.add(bL);

        const bR = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.068, 0.045), teamRed);
        bR.position.set(0.37, deckY + wallH + 0.16, sz);
        bR.rotation.z = -0.42;
        markTeam(bR);
        body.add(bR);
    }

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.56, 5), tarPile);
    flagPole.position.set(-0.62, deckY + 0.28, 1.18);
    body.add(flagPole);
    const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.02), teamRed);
    flagCloth.position.set(-0.50, deckY + 0.50, 1.18);
    markTeam(flagCloth);
    body.add(flagCloth);

    // Warm oil harbour lantern hanging beside the seaward right post
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 6), tarPile);
    lPost.position.set(0.62, deckY + 0.17, 1.18);
    body.add(lPost);
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), lanternGlow);
    lantern.position.set(0.62, deckY + 0.37, 1.18);
    body.add(lantern);

    // --- 5. Hinged Water-Side Barn Doors & Two Straight-Running Torpedoes on Greased Rails ---
    const doorPivotL = new THREE.Group();
    doorPivotL.position.set(-0.54, deckY + 0.25, houseZ + houseLen * 0.5 - 0.04);
    body.add(doorPivotL);
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.46, 0.055), plankMat);
    doorL.position.set(0.25, 0, 0);
    doorPivotL.add(doorL);

    const doorPivotR = new THREE.Group();
    doorPivotR.position.set(0.54, deckY + 0.25, houseZ + houseLen * 0.5 - 0.04);
    body.add(doorPivotR);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.46, 0.055), plankMat);
    doorR.position.set(-0.25, 0, 0);
    doorPivotR.add(doorR);

    const torpedoes = [];
    for (const rx of [-0.36, 0.36]) {
        const tg = new THREE.Group();
        tg.position.set(rx, deckY + 0.145, 0.36);
        body.add(tg);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.84, 10), steelDark);
        tube.rotation.x = Math.PI / 2;
        tg.add(tube);
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.086, 9, 6), brassHead);
        nose.scale.set(1.0, 1.0, 1.38);
        nose.position.set(0, 0, 0.42);
        tg.add(nose);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.035), steelDark);
        tail.position.set(0, 0, -0.42);
        tg.add(tail);
        torpedoes.push(tg);
    }

    // Isotropic scaffold, damage scorches & rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.16);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.22, deckY + wallH + 0.26, houseZ + 0.08, 0.22, false],
        [0.18, deckY + wallH + 0.22, houseZ - 0.16, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2319);
    facingPivot.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames, facing = 0) {
            facingPivot.rotation.y = (facing || 0) * (Math.PI / 2);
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
                        const t = total > 0 ? f / total : 0;
                        const activeOk = mode === "active" && !(anim === "build" && t < 0.86);
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (activeOk) {
                            doorPivotL.rotation.y = -1.38;
                            doorPivotR.rotation.y = 1.38;
                            torpedoes[0].position.z = f === 2 ? 0.94 : (f === 3 ? 1.00 : 0.72);
                            torpedoes[1].position.z = f === 4 ? 0.94 : (f === 5 ? 1.00 : 0.72);
                            torpedoes[0].visible = true;
                            torpedoes[1].visible = true;
                            lanternGlow.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.0;
                        } else {
                            doorPivotL.rotation.y = mode === "idle" ? -0.22 : 0.0;
                            doorPivotR.rotation.y = mode === "idle" ? 0.22 : 0.0;
                            torpedoes[0].position.z = 0.24;
                            torpedoes[1].position.z = 0.24;
                            torpedoes[0].visible = false;
                            torpedoes[1].visible = false;
                            lanternGlow.emissiveIntensity = mode === "idle" ? 1.15 + Math.sin(phase) * 0.22 : 0.2;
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
