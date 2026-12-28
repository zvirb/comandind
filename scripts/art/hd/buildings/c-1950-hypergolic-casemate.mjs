/**
 * Faction C 1950s GEC Heavy Hypergolic Casemate (GC-W16, sprite id `c-1950-hypergolic-casemate`, 2x2 tiles, headroom 1.8).
 * Real-world inspiration: Swiss fortress 10.5 cm Turmkanone armoured cupola emplacements.
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * Completely distinct silhouette & layout vs UNCC `a-1950-twin-gun-battery` (open-back twin-barrel barbette):
 * - Chamfered Gotthard-granite & reinforced-concrete sunken fortress glacis (2x2) with heavy steel
 *   rim bolts, south blast-deflector apron, and NW armoured crew access hatch.
 * - Recessed north propellant pit holding twin pressurized hypergolic cylinders (stainless &
 *   Tier-3 bare copper) with brass valve manifold and GT09 blue (#0E94F5) pressure sight-glass.
 * - Central low-profile domed cast-steel cupola with open-ended hollow `markTeam` waist collar,
 *   brass commander periscope hood, and prominent wide stereoscopic optical rangefinder ears.
 * - Single long high-velocity 105 mm barrel with mid-barrel fume extractor and multi-baffle muzzle
 *   brake (subtle sentry sweep in `idle`; sweeps & recoils with hypergolic orange-blue flash on
 *   firing frames of `active`; dark sight-glass & rangefinder indicator in `unpowered` and `build`).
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

function createFortressPadMaterial(THREE, seed = 2901) {
    const size = 512;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#8C908E";
    ctx.fillRect(0, 0, size, size);

    // Granite / concrete expansion joints
    ctx.strokeStyle = "rgba(44, 48, 52, 0.34)";
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, size - 40, size - 40);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 20);
    ctx.lineTo(size * 0.5, size - 20);
    ctx.moveTo(20, size * 0.5);
    ctx.lineTo(size - 20, size * 0.5);
    ctx.stroke();

    // Subtle aggregate grit
    for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(225,228,224,0.12)" : "rgba(38,42,46,0.12)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    // Painted fortress arc sector lines on south apron (no text)
    ctx.strokeStyle = "rgba(228, 224, 210, 0.52)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.52, 185, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.06 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#9FAAB2", { seed: 2909, roughness: 0.42, metalness: 0.72 });
    const hw = w * 0.43;
    const hd = d * 0.43;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.05), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.042, 0.042);
    const barZ = new THREE.BoxGeometry(0.042, 0.042, hd * 2);
    for (const hy of [0.30, h - 0.08]) {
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
    const granite = materials.createArmorMaterial("#6D7377", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const ivory = materials.createArmorMaterial("#DED8C8", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.55 });
    const steel = materials.createMetalMaterial("#3F464C", { seed: seed + 2, roughness: 0.58, metalness: 0.72 });
    const chunks = [
        [-0.36, 0.13, 0.24, 0.58, 0.18, 0.48, 0.22, granite],
        [0.42, 0.12, -0.26, 0.46, 0.16, 0.42, -0.30, ivory],
        [0.08, 0.11, -0.44, 0.40, 0.14, 0.34, 0.12, steel]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.06, ry, 0.05);
        g.add(m);
    }
    const brokenBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.92, 10), steel);
    brokenBarrel.rotation.z = Math.PI * 0.5;
    brokenBarrel.rotation.y = 0.52;
    brokenBarrel.position.set(0.08, 0.18, 0.20);
    g.add(brokenBarrel);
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

    const padMat = createFortressPadMaterial(THREE, 2901);
    const granite = materials.createArmorMaterial("#757B7F", { seed: 2902, seamCount: 2, rivetDensity: 0.18, wear: 0.36 });
    const graniteDark = materials.createArmorMaterial("#4C5256", { seed: 2903, seamCount: 2, rivetDensity: 0.14, wear: 0.40 });
    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2904, seamCount: 2, rivetDensity: 0.24, wear: 0.28 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2905, seamCount: 1, rivetDensity: 0.14, wear: 0.22 });
    const castSteel = materials.createMetalMaterial("#4E565E", { seed: 2906, roughness: 0.44, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial("#2B3136", { seed: 2907, roughness: 0.52, metalness: 0.74 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2908, roughness: 0.28, metalness: 0.84 });
    const copperPipe = materials.createMetalMaterial("#B56D3B", { seed: 2910, roughness: 0.32, metalness: 0.82 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2911, roughness: 0.32, metalness: 0.82 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.12, metalness: 0.52 });

    // GT09 blue pressure sight-glass & rangefinder indicator (NEVER green!)
    const sightBlueMat = new THREE.MeshStandardMaterial({
        color: "#2EA8FF",
        emissive: "#0E94F5",
        emissiveIntensity: 1.45,
        roughness: 0.18,
        metalness: 0.12
    });
    const flashOuterMat = new THREE.MeshStandardMaterial({
        color: "#FF9224",
        emissive: "#FF6608",
        emissiveIntensity: 2.8,
        roughness: 0.3,
        metalness: 0.0,
        transparent: true,
        opacity: 0.90
    });
    const flashCoreMat = new THREE.MeshStandardMaterial({
        color: "#A8E2FF",
        emissive: "#5CC8FF",
        emissiveIntensity: 3.6,
        roughness: 0.2,
        metalness: 0.0
    });

    const emissiveMats = [sightBlueMat, flashOuterMat, flashCoreMat];
    const baseEmissiveIntensities = [1.45, 0.0, 0.0];

    // --- 1. Exact 2x2 Sunken Fortress Apron ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.08, heightTiles * 0.96), padMat);
    pad.position.set(0, 0.04, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Chamfered octagonal Gotthard-granite sunken glacis mound
    const turretZ = -0.02;
    const glacisOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.24, 8), granite);
    glacisOuter.rotation.y = Math.PI * 0.125;
    glacisOuter.position.set(0, 0.20, turretZ);
    body.add(glacisOuter);

    const glacisTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.10, 12), graniteDark);
    glacisTop.position.set(0, 0.34, turretZ);
    body.add(glacisTop);

    // Heavy steel rim anchor bolts around concrete apron collar
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 6), darkSteel);
        bolt.position.set(Math.cos(ang) * 0.64, 0.36, turretZ + Math.sin(ang) * 0.64);
        body.add(bolt);
    }

    // Thin hollow E/W concrete edge team-colour trim strips (`markTeam`)
    for (const sx of [-0.88, 0.88]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 1.32), ivoryLight);
        trim.position.set(sx, 0.11, 0.0);
        markTeam(trim);
        body.add(trim);
    }

    // Recessed north armoured pit holding twin pressurized hypergolic propellant cylinders
    const pitBack = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 0.42), graniteDark);
    pitBack.position.set(0.08, 0.18, -0.72);
    body.add(pitBack);
    const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.06, 0.30), darkSteel);
    pitFloor.position.set(0.08, 0.28, -0.72);
    body.add(pitFloor);

    // Stainless oxidizer cylinder + Tier-3 bare copper fuel cylinder
    const cylDefs = [
        [-0.22, stainless],
        [0.14, copperPipe]
    ];
    for (const [cx, cmat] of cylDefs) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.42, 12), cmat);
        tank.rotation.z = Math.PI * 0.5;
        tank.position.set(cx + 0.06, 0.39, -0.72);
        body.add(tank);
        for (const ox of [-0.14, 0.14]) {
            const strap = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 5, 12), brass);
            strap.rotation.y = Math.PI * 0.5;
            strap.position.set(cx + 0.06 + ox, 0.39, -0.72);
            body.add(strap);
        }
    }
    // Brass manifold feed line + GT09 blue pressure sight-glass
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 8), brass);
    manifold.rotation.x = Math.PI * 0.5;
    manifold.position.set(0.02, 0.39, -0.48);
    body.add(manifold);
    const sightGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.06, 10), sightBlueMat);
    sightGlass.rotation.x = Math.PI * 0.5;
    sightGlass.position.set(0.42, 0.38, -0.66);
    body.add(sightGlass);

    // NW armoured steel crew hatch housing
    const hatchBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.30), granite);
    hatchBase.position.set(-0.68, 0.16, -0.70);
    body.add(hatchBase);
    const hatchLid = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.22), darkSteel);
    hatchLid.position.set(-0.68, 0.26, -0.70);
    body.add(hatchLid);

    // --- 2. Central Domed Cast-Steel Armoured Cupola (Swiss 10.5 cm Turmkanone) ---
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 0.38, turretZ);
    turretGroup.rotation.y = 0.56; // dynamic SE profile showing full barrel & rangefinder ears inside 2x2
    body.add(turretGroup);

    const raceRing = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.54, 0.14, 20), darkSteel);
    raceRing.position.y = 0.07;
    turretGroup.add(raceRing);

    // Cast-steel turret skirt + low-profile domed alpine slate-ivory crown
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.24, 20), castSteel);
    skirt.position.y = 0.24;
    turretGroup.add(skirt);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.50, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
        ivoryMain
    );
    dome.scale.set(1.0, 0.52, 1.08);
    dome.position.y = 0.34;
    turretGroup.add(dome);

    // Open-ended hollow `markTeam` collar band around turret waist (no solid dome fill!)
    const collarBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.505, 0.525, 0.11, 20, 1, true),
        ivoryLight
    );
    collarBand.position.y = 0.22;
    markTeam(collarBand);
    turretGroup.add(collarBand);

    // Brass commander periscope hood & top armoured vent hatch
    const cupolaHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 12), ivoryLight);
    cupolaHatch.position.set(-0.08, 0.58, -0.06);
    turretGroup.add(cupolaHatch);
    const periHood = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.14), brass);
    periHood.position.set(0.14, 0.59, -0.02);
    turretGroup.add(periHood);

    // Prominent wide stereoscopic optical rangefinder ears on BOTH cheeks
    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.26), ivoryMain);
        arm.position.set(side * 0.52, 0.30, -0.02);
        turretGroup.add(arm);

        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 12), brass);
        bezel.rotation.x = Math.PI * 0.5;
        bezel.position.set(side * 0.58, 0.30, 0.12);
        turretGroup.add(bezel);

        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.04, 12), opticalGlass);
        lens.rotation.x = Math.PI * 0.5;
        lens.position.set(side * 0.58, 0.30, 0.155);
        turretGroup.add(lens);
    }

    // Gun mantlet collar + SINGLE long high-velocity 105 mm barrel (sized inside 2x2 pad bounds)
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), darkSteel);
    mantlet.position.set(0, 0.28, 0.40);
    turretGroup.add(mantlet);

    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.28, 0.36);
    barrelGroup.rotation.x = -0.10; // slight elevation
    turretGroup.add(barrelGroup);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.054, 0.68, 12), castSteel);
    tube.rotation.x = Math.PI * 0.5;
    tube.position.z = 0.34;
    barrelGroup.add(tube);

    // Mid-barrel fume extractor bulge
    const fumeExt = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.16, 12), ivoryLight);
    fumeExt.rotation.x = Math.PI * 0.5;
    fumeExt.position.z = 0.38;
    barrelGroup.add(fumeExt);

    // Precision multi-baffle muzzle brake
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.095, 0.13), darkSteel);
    brake.position.z = 0.70;
    barrelGroup.add(brake);

    // Hypergolic orange-blue muzzle flash cone (visible ONLY on firing frames of `active`!)
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0, 0.78);
    flashGroup.visible = false;
    barrelGroup.add(flashGroup);

    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.24, 8), flashOuterMat);
    fOuter.rotation.x = Math.PI * 0.5;
    fOuter.position.z = 0.11;
    flashGroup.add(fOuter);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.14, 6), flashCoreMat);
    fCore.rotation.x = Math.PI * 0.5;
    fCore.position.z = 0.06;
    flashGroup.add(fCore);

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 0.98);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.18, 0.94, turretZ + 0.14, 0.20, false],
        [-0.44, 0.38, turretZ - 0.22, 0.18, false],
        [-0.14, 0.98, turretZ - 0.08, 0.22, true],
        [0.24, 0.14, 0.56, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2920);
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
                            turretGroup.rotation.y = 0.56 + Math.sin(phase) * 0.06;
                            barrelGroup.position.z = 0.36;
                            flashGroup.visible = false;
                            sightBlueMat.emissiveIntensity = 1.25 + Math.sin(phase) * 0.25;
                        } else if (mode === "active") {
                            turretGroup.rotation.y = 0.58 + Math.sin(phase) * 0.16;
                            const firing = f === 0 || f === 3;
                            barrelGroup.position.z = firing ? 0.26 : f === 1 || f === 4 ? 0.31 : 0.36;
                            flashGroup.visible = firing;
                            flashOuterMat.emissiveIntensity = firing ? 3.2 : 0.0;
                            flashCoreMat.emissiveIntensity = firing ? 4.0 : 0.0;
                            sightBlueMat.emissiveIntensity = firing ? 2.4 : 1.5;
                        } else if (mode === "unpowered") {
                            turretGroup.rotation.y = 0.56;
                            barrelGroup.position.z = 0.36;
                            flashGroup.visible = false;
                            sightBlueMat.emissiveIntensity = 0.0;
                        } else {
                            turretGroup.rotation.y = 0.56;
                            barrelGroup.position.z = 0.36;
                            flashGroup.visible = false;
                            sightBlueMat.emissiveIntensity = 0.2;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            if (anim === "build") {
                flashGroup.visible = false;
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                if (t < 0.86) {
                    sightBlueMat.emissiveIntensity = 0.0;
                }
            } else if (anim === "damaged" || anim === "critical" || anim === "destroyed") {
                flashGroup.visible = false;
            }
        }
    };
}
