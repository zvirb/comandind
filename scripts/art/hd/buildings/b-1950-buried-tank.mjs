/**
 * Faction B 1950s NALF Buried Tank (GB-W32, sprite id `b-1950-buried-tank`, 2x2 tiles, headroom 0.8).
 * Real-world inspiration: dug-in tank turrets on buried bunker pits (Italy & Germany 1944-1945).
 * Built inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) in true isotropic tile units (`|x|,|z|<=0.92`, apex<=0.92).
 * - Organic desert earth & stone revetment bank (no concrete pad or hazard bollards).
 * - Faint buried tank hull outline just showing through the earth: front glacis edge, fender corners,
 *   driver hatch bulge, and dark rear engine-deck grille louvers.
 * - Curved arc of stacked burlap sandbags wrapping the forward `+Z` brow around the turret pit.
 * - Patched salvaged cast-steel/riveted turret (`olive-drab` with mismatched sand-painted welded patch,
 *   commander cupola, and spare steel track-link strips bolted across the cheeks as extra armour).
 * - Long 1950s cannon barrel with muzzle brake aimed `+Z` (recoiling with muzzle flash on active f2/f4,
 *   guarded during `build` when `t < 0.86`).
 * - Perforated alpha-tested camo net draped across the rear `-Z` bustle and open ammo crate pit.
 * - Targeted NALF crimson (`#B83A2D`) `markTeam` turret bustle band & small rear corner pennant.
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createDesertBankMaterial(THREE, seed = 2321) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#947B56";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rng() > 0.45 ? "rgba(74,58,36,0.28)" : "rgba(186,162,122,0.22)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 34, 10 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(216,192,150,0.22)" : "rgba(62,48,30,0.28)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createCamoNetMaterial(THREE, seed = 2322) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    const colors = ["#968558", "#746B43", "#5F593A", "#A89668"];
    for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x += 8) {
            if (rng() > 0.34) {
                ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
                ctx.fillRect(x, y, 7, 7);
            }
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.94,
        metalness: 0.02
    });
}

function makeTimberScaffold(THREE, materials, h = 0.78) {
    const g = new THREE.Group();
    const wood = materials.createArmorMaterial("#9B7948", { seed: 2328, seamCount: 2, rivetDensity: 0.0 });
    const hw = 0.80;
    const hd = 0.80;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.24, h - 0.08]) {
        for (const sz of [-hd, hd]) {
            const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.048, 0.048), wood);
            bx.position.set(0, hy, sz);
            g.add(bx);
        }
        for (const sx of [-hw, hw]) {
            const bz = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, hd * 2), wood);
            bz.position.set(sx, hy, 0);
            g.add(bz);
        }
    }
    return g;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const dirtMat = createDesertBankMaterial(THREE, 2321);
    const soilDark = materials.createArmorMaterial("#5C4A33", { seed: 2323, seamCount: 1, rivetDensity: 0.0, wear: 0.72 });
    const stoneMat = materials.createArmorMaterial("#7D715B", { seed: 2324, seamCount: 2, rivetDensity: 0.0, wear: 0.62 });
    const sandbagMat = materials.createArmorMaterial("#B29E78", { seed: 2325, seamCount: 1, rivetDensity: 0.0, wear: 0.56 });
    const hullOlive = materials.createArmorMaterial("#4D5640", { seed: 2326, seamCount: 2, rivetDensity: 0.25, wear: 0.58 });
    const turretOlive = materials.createArmorMaterial("#586147", { seed: 2327, seamCount: 2, rivetDensity: 0.30, wear: 0.50 });
    const patchSand = materials.createArmorMaterial("#9B8660", { seed: 2329, seamCount: 1, rivetDensity: 0.38, wear: 0.52 });
    const steelDark = materials.createMetalMaterial("#2C3036", { seed: 2330, roughness: 0.54, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#3C4244", { seed: 2331, roughness: 0.46, metalness: 0.68 });
    const trackRust = materials.createMetalMaterial("#5A4234", { seed: 2332, roughness: 0.74, metalness: 0.48 });
    const crateWood = materials.createArmorMaterial("#8C6B44", { seed: 2333, seamCount: 2, rivetDensity: 0.0 });
    const camoMat = createCamoNetMaterial(THREE, 2322);
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83A2D", { seed: 2334, seamCount: 1, rivetDensity: 0.08 });

    const flashCore = materials.createEmissiveMaterial("#FFF0AE", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF6F16", 2.9);
    const emissiveMats = [flashCore, flashOuter];
    const baseEmissiveIntensities = [3.6, 2.9];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Organic desert mound base kept visible under build & destroyed
    const moundBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.90, 0.09, 16), dirtMat);
    moundBase.position.set(0, 0.045, 0);
    moundBase.receiveShadow = true;
    zScaleGroup.add(moundBase);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Earth Revetment Bank & Faint Buried Tank Hull Outline ---
    const embankment = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, 0.24, 14), dirtMat);
    embankment.position.set(0, 0.16, -0.06);
    embankment.scale.set(1.04, 1.0, 0.94);
    body.add(embankment);

    // Faint buried tank hull top just peeking out of the earth
    const hullDeck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.98), hullOlive);
    hullDeck.position.set(0, 0.26, -0.06);
    body.add(hullDeck);

    // Angled buried front glacis nose peeking out toward +Z
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.28), hullOlive);
    glacis.position.set(0, 0.22, 0.44);
    glacis.rotation.x = 0.40;
    body.add(glacis);

    // Left/right fender ridges & buried driver hatch bulge
    for (const sx of [-0.42, 0.42]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.78), soilDark);
        fender.position.set(sx, 0.26, -0.04);
        body.add(fender);
    }
    const driverHatch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.14), steelDark);
    driverHatch.position.set(-0.20, 0.305, 0.28);
    body.add(driverHatch);

    // Rear engine-deck grille louvers peeking out behind turret
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.22), steelDark);
    grille.position.set(0, 0.312, -0.40);
    body.add(grille);

    // Scatter of earthen boulders around perimeter rim
    for (const [rx, rz, rs] of [[-0.72, 0.24, 0.09], [0.74, 0.16, 0.085], [-0.66, -0.46, 0.10], [0.68, -0.42, 0.09]]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), stoneMat);
        rock.scale.set(1.2, 0.65, 1.0);
        rock.position.set(rx, 0.12, rz);
        body.add(rock);
    }

    // --- 2. Curved Forward Arc of Stacked Sandbags Wrapping the Pit Brow ---
    for (let i = -3; i <= 3; i++) {
        const ang = i * 0.28;
        const bx = Math.sin(ang) * 0.66;
        const bz = 0.02 + Math.cos(ang) * 0.62;
        for (let row = 0; row < 2; row++) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.085, 0.12), sandbagMat);
            bag.position.set(bx + (row === 1 ? 0.04 : 0), 0.16 + row * 0.075, bz);
            bag.rotation.y = ang + (i % 2) * 0.06;
            body.add(bag);
        }
    }

    // --- 3. Turret Pivot (Patched Cast-Steel Turret, Spare Tracks & Long 1950s Gun) ---
    const turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.32, -0.04);
    body.add(turretPivot);

    // Turret base ring
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.06, 14), steelDark);
    ring.position.set(0, 0.03, 0);
    turretPivot.add(ring);

    // Sloped cast-steel main turret body
    const turretCore = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.56), turretOlive);
    turretCore.position.set(0, 0.19, -0.04);
    turretPivot.add(turretCore);

    const turretCheekL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.42), turretOlive);
    turretCheekL.position.set(-0.27, 0.18, 0.00);
    turretCheekL.rotation.y = 0.24;
    turretPivot.add(turretCheekL);
    const turretCheekR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.42), turretOlive);
    turretCheekR.position.set(0.27, 0.18, 0.00);
    turretCheekR.rotation.y = -0.24;
    turretPivot.add(turretCheekR);

    // Mismatched sand-painted welded patch plate on right turret roof/side
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.24), patchSand);
    patch.position.set(0.14, 0.335, -0.02);
    turretPivot.add(patch);

    // Turret bustle overhang at rear (-Z) + targeted NALF crimson `markTeam` band on exposed turret flanks
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.20, 0.22), turretOlive);
    bustle.position.set(0, 0.18, -0.35);
    turretPivot.add(bustle);

    const teamBand = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.070, 0.14), teamRed);
    teamBand.position.set(0, 0.25, -0.04);
    markTeam(teamBand);
    turretPivot.add(teamBand);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.075), teamRed);
    roofStripe.position.set(0, 0.336, -0.22);
    markTeam(roofStripe);
    turretPivot.add(roofStripe);

    // Commander's cupola & hatch ring on turret roof
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.11, 10), steelDark);
    cupola.position.set(-0.12, 0.37, -0.06);
    turretPivot.add(cupola);
    const hatchLid = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 10), turretOlive);
    hatchLid.position.set(-0.12, 0.43, -0.06);
    turretPivot.add(hatchLid);

    // Spare rusty steel track-link strips bolted across turret cheeks as extra brow armour
    for (const sx of [-0.26, 0.26]) {
        const trackStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.055), trackRust);
        trackStrip.position.set(sx, 0.20, 0.25);
        trackStrip.rotation.y = sx > 0 ? -0.22 : 0.22;
        turretPivot.add(trackStrip);
        for (const barY of [-0.04, 0.0, 0.04]) {
            const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.018, 0.068), steelDark);
            cleat.position.set(0, barY, 0);
            trackStrip.add(cleat);
        }
    }

    // Gun mantlet & recoiling long 1950s high-velocity cannon barrel aimed +Z (stays inside |z|<=0.90)
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.16), steelDark);
    mantlet.position.set(0, 0.20, 0.26);
    turretPivot.add(mantlet);

    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.20, 0.30);
    turretPivot.add(barrelGroup);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.56, 10), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.28);
    barrelGroup.add(barrel);

    // Bore evacuator / fume extractor bulge + slotted muzzle brake
    const evac = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.12, 10), steelDark);
    evac.rotation.x = Math.PI / 2;
    evac.position.set(0, 0, 0.32);
    barrelGroup.add(evac);

    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.072, 0.085), steelDark);
    brake.position.set(0, 0, 0.56);
    barrelGroup.add(brake);

    // Active cannon muzzle flash (hidden unless active f2 / f4)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.position.set(0, 0, 0.62);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), flashOuter);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0, 0.10);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), flashCore);
    muzzleFlash.add(cone, core);
    muzzleFlash.visible = false;
    barrelGroup.add(muzzleFlash);

    // --- 4. Perforated Camouflage Net Draped Over Rear Bustle & Ammo Pit ---
    for (const px of [-0.52, 0.52]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.52, 6), crateWood);
        pole.position.set(px, 0.34, -0.62);
        pole.rotation.z = px > 0 ? -0.10 : 0.10;
        body.add(pole);
    }
    const netGeo = new THREE.PlaneGeometry(1.16, 0.62, 6, 4);
    const netPos = netGeo.attributes.position;
    for (let i = 0; i < netPos.count; i++) {
        const x = netPos.getX(i);
        const y = netPos.getY(i);
        // Gentle droop between turret bustle and rear poles
        netPos.setZ(i, Math.cos(x * 2.2) * 0.04 - Math.sin((y + 0.31) * 3.0) * 0.05);
    }
    netGeo.computeVertexNormals();
    const camoNet = new THREE.Mesh(netGeo, camoMat);
    camoNet.position.set(0, 0.50, -0.44);
    camoNet.rotation.x = -Math.PI / 2 + 0.36;
    body.add(camoNet);

    // Stacked wooden shell crates tucked under rear-east edge
    for (const [cx, cy, cz, ry] of [[0.46, 0.25, -0.42, 0.22], [0.56, 0.25, -0.26, -0.14], [0.49, 0.35, -0.35, 0.08]]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.14), crateWood);
        crate.position.set(cx, cy, cz);
        crate.rotation.y = ry;
        body.add(crate);
    }

    // Small rear-west owner range pennant
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.56, 5), steelDark);
    flagPole.position.set(-0.62, 0.42, -0.36);
    body.add(flagPole);
    const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.11, 0.02), teamRed);
    flagCloth.position.set(-0.52, 0.64, -0.36);
    markTeam(flagCloth);
    body.add(flagCloth);

    // Timber scaffold, damage scorch & destroyed turret wreckage
    const scaffold = makeTimberScaffold(THREE, materials, 0.78);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.14, 0.36, 0.08, 0.24, false],
        [0.10, 0.32, -0.16, 0.30, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const charMat = new THREE.MeshStandardMaterial({ color: "#1C1815", roughness: 1.0, metalness: 0.0 });
    const pitChar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.08, 12), charMat);
    pitChar.position.set(0, 0.11, -0.02);
    rubble.add(pitChar);
    const blownTurret = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.24, 0.50), trackRust);
    blownTurret.position.set(0.14, 0.22, 0.08);
    blownTurret.rotation.set(0.18, 0.48, -0.28);
    rubble.add(blownTurret);
    const bentBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.54, 8), steelDark);
    bentBarrel.position.set(-0.22, 0.18, 0.24);
    bentBarrel.rotation.set(Math.PI / 2 - 0.16, 0.0, 0.62);
    rubble.add(bentBarrel);
    rubble.visible = false;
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
                        const t = total > 0 ? f / total : 0;
                        const activeOk = mode === "active" && !(anim === "build" && t < 0.86);
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "idle") {
                            turretPivot.rotation.y = Math.sin(phase) * 0.12;
                            barrelGroup.position.z = 0.30;
                            muzzleFlash.visible = false;
                        } else if (activeOk) {
                            turretPivot.rotation.y = Math.sin(phase) * 0.06;
                            const fire = f === 2 || f === 4;
                            barrelGroup.position.z = fire ? 0.22 : 0.30;
                            muzzleFlash.visible = fire;
                        } else {
                            turretPivot.rotation.y = 0.0;
                            barrelGroup.position.z = 0.30;
                            muzzleFlash.visible = false;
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
