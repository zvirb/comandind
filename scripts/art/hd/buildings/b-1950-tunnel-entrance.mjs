/**
 * Faction B 1950s NALF Tunnel Entrance (GB-W12, sprite id `b-1950-tunnel-entrance`, 1x1 tiles).
 * Real-world inspiration: Indochina tunnel networks, 1947-1956.
 * - Organic 1x1 sandy desert earth & stone clearing (no concrete slab or bollards),
 *   strictly bounded inside |x|<=0.42, |z|<=0.42 (isotropic under Z_DEPTH_SCALE), apex<=0.50.
 * - Dry-laid limestone desert wellhead on the NW side with dark shaft, low rustic timber
 *   crossbar windlass, coiled hemp rope, small wooden bucket on the rim, and a narrow
 *   `markTeam` cloth marker rag tied to one post (targeted marker, never slab fill).
 * - Timber-framed wooden plank trapdoor on the SE side over a recessed ladder shaft,
 *   half-covered with earth clods and dry desert brushwood bundles. Cracked slightly ajar
 *   in `idle`; lifts open wider in `active` revealing warm subterranean lantern glow
 *   (shut & dark in `unpowered`).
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

function createSandyPatchMaterial(THREE, seed = 2121) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#9E8762";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(210,186,144,0.28)" : "rgba(80,62,40,0.26)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function makeIsoScaffold(THREE, materials, h) {
    const g = new THREE.Group();
    const wood = materials.createMetalMaterial("#C89B2E", { seed: 2129, roughness: 0.56, metalness: 0.42 });
    const hw = 0.36;
    const hd = 0.36;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.045), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.18, h - 0.05]) {
        for (const sz of [-hd, hd]) {
            const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.036, 0.036), wood);
            bx.position.set(0, hy, sz);
            g.add(bx);
        }
        for (const sx of [-hw, hw]) {
            const bz = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, hd * 2), wood);
            bz.position.set(sx, hy, 0);
            g.add(bz);
        }
    }
    return g;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const dirtMat = createSandyPatchMaterial(THREE, 2121);
    const stoneLight = materials.createArmorMaterial("#A5987F", { seed: 2122, seamCount: 1, rivetDensity: 0.0 });
    const stoneDark = materials.createArmorMaterial("#7D715B", { seed: 2123, seamCount: 1, rivetDensity: 0.0 });
    const shaftDark = new THREE.MeshStandardMaterial({ color: "#14110E", roughness: 1.0, metalness: 0.0 });
    const timber = materials.createArmorMaterial("#6C4F32", { seed: 2124, seamCount: 2, rivetDensity: 0.03 });
    const plankMat = materials.createArmorMaterial("#7A5B3A", { seed: 2125, seamCount: 3, rivetDensity: 0.05 });
    const brushMat = materials.createArmorMaterial("#5D603C", { seed: 2126, seamCount: 1, rivetDensity: 0.0 });
    const dryBrush = materials.createArmorMaterial("#8C7A4A", { seed: 2127, seamCount: 1, rivetDensity: 0.0 });
    const ropeMat = materials.createArmorMaterial("#9B865F", { seed: 2128, seamCount: 0, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2130, seamCount: 1, rivetDensity: 0.04 });

    const tunnelGlow = materials.createEmissiveMaterial("#FFA940", 1.55);
    const emissiveMats = [tunnelGlow];
    const baseEmissiveIntensities = [1.55];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Organic sandy earth clearing kept visible across build & destroyed
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.43, 0.04, 14), dirtMat);
    pad.position.set(0, 0.02, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Dry-Laid Limestone Desert Wellhead (NW side) ---
    const wx = -0.15;
    const wz = -0.13;
    const wellRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.052, 7, 12), stoneLight);
    wellRim.rotation.x = Math.PI * 0.5;
    wellRim.position.set(wx, 0.085, wz);
    body.add(wellRim);
    const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.20, 0.09, 12), stoneDark);
    wellBase.position.set(wx, 0.05, wz);
    body.add(wellBase);
    const wellShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.095, 10), shaftDark);
    wellShaft.position.set(wx, 0.058, wz);
    body.add(wellShaft);

    // Rustic twin timber posts + crossbar windlass + rope + bucket + team cloth rag
    for (const sx of [-0.15, 0.15]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 6), timber);
        post.position.set(wx + sx, 0.24, wz);
        body.add(post);
    }
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 6), timber);
    crossbar.rotation.z = Math.PI * 0.5;
    crossbar.position.set(wx, 0.40, wz);
    body.add(crossbar);

    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 8), ropeMat);
    coil.rotation.z = Math.PI * 0.5;
    coil.position.set(wx, 0.40, wz);
    body.add(coil);

    const dropRope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 5), ropeMat);
    dropRope.position.set(wx, 0.27, wz);
    body.add(dropRope);

    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.075, 8), plankMat);
    bucket.position.set(wx + 0.15, 0.14, wz + 0.11);
    body.add(bucket);

    // Targeted team-colour cloth marker rag tied to the east well post
    const markerRag = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.018), teamRed);
    markerRag.position.set(wx + 0.19, 0.35, wz);
    markerRag.rotation.z = -0.18;
    markTeam(markerRag);
    body.add(markerRag);

    // --- 2. Timber-Framed Wooden Trapdoor Half-Covered in Earth & Brush (SE side) ---
    const tx = 0.13;
    const tz = 0.15;

    // Low heaped dirt collar framing the hatch
    for (const [bx, bz, sx, sy, sz] of [
        [tx + 0.14, tz + 0.04, 0.18, 0.09, 0.28],
        [tx - 0.14, tz + 0.11, 0.16, 0.08, 0.18],
        [tx + 0.02, tz + 0.18, 0.26, 0.08, 0.16]
    ]) {
        const clod = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), dirtMat);
        clod.scale.set(sx * 1.4, sy * 1.3, sz * 1.4);
        clod.position.set(bx, 0.03, bz);
        body.add(clod);
    }

    // Timber collar box around dark subterranean shaft
    const frameW = 0.30;
    const frameD = 0.26;
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.05, 0.04, frameD - 0.05), shaftDark);
    cavity.position.set(tx, 0.055, tz);
    body.add(cavity);

    // Warm subterranean lantern glow visible when trapdoor lifts in `active`
    const shaftLight = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.09, 0.025, frameD - 0.09), tunnelGlow);
    shaftLight.position.set(tx, 0.072, tz);
    body.add(shaftLight);

    // Ladder top rung hint
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.018), timber);
    rung.position.set(tx, 0.075, tz - 0.04);
    body.add(rung);

    for (const side of [-1, 1]) {
        const railNS = new THREE.Mesh(new THREE.BoxGeometry(frameW, 0.055, 0.035), timber);
        railNS.position.set(tx, 0.068, tz + side * (frameD * 0.5 - 0.015));
        body.add(railNS);
        const railEW = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, frameD), timber);
        railEW.position.set(tx + side * (frameW * 0.5 - 0.015), 0.068, tz);
        body.add(railEW);
    }

    // Hinged wooden plank trapdoor (back hinge at north edge) with earth & brushwood disguise
    const doorPivot = new THREE.Group();
    doorPivot.position.set(tx, 0.095, tz - frameD * 0.5 + 0.02);
    body.add(doorPivot);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.03, 0.026, frameD - 0.03), plankMat);
    doorPanel.position.set(0, 0.013, frameD * 0.5 - 0.02);
    doorPivot.add(doorPanel);

    // Subtle dark hinge battens & iron handle bar
    for (const bz of [0.05, 0.16]) {
        const batten = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.05, 0.018, 0.028), timber);
        batten.position.set(0, 0.03, bz);
        doorPivot.add(batten);
    }
    // Earth clods & desert brushwood tufts resting on half of trapdoor
    const tuftPositions = [
        [-0.06, 0.038, 0.08, 0.065, brushMat],
        [0.04, 0.038, 0.05, 0.055, dryBrush],
        [0.07, 0.036, 0.14, 0.048, brushMat]
    ];
    for (const [bx, by, bz, r, mat] of tuftPositions) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat);
        tuft.scale.set(1.2, 0.45, 0.9);
        tuft.position.set(bx, by, bz);
        doorPivot.add(tuft);
    }
    // Small painted team strip on the underside/rim edge of the trapdoor
    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.06, 0.028, 0.036), teamRed);
    doorTrim.position.set(0, 0.013, frameD - 0.04);
    markTeam(doorTrim);
    doorPivot.add(doorTrim);

    // Extra desert scrub brush concealing the outer rim
    for (const [bx, bz, r, mat] of [
        [0.31, -0.14, 0.065, brushMat],
        [-0.31, 0.16, 0.060, dryBrush],
        [0.29, 0.02, 0.050, dryBrush]
    ]) {
        const scrub = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat);
        scrub.scale.set(1.1, 0.55, 1.0);
        scrub.position.set(bx, 0.055, bz);
        body.add(scrub);
    }

    // Scaffold, scorches, rubble
    const scaffold = makeIsoScaffold(THREE, materials, 0.46);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.10, 0.06, 0.10, 0.14, false],
        [-0.14, 0.06, -0.10, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const ash = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.03, 12),
        new THREE.MeshStandardMaterial({ color: "#1A1715", roughness: 1.0, metalness: 0 })
    );
    ash.position.set(0, 0.035, 0);
    rubble.add(ash);
    for (const [x, y, z, sx, sy, sz, ry, mat] of [
        [-0.14, 0.07, -0.12, 0.20, 0.08, 0.18, 0.2, stoneDark],
        [0.12, 0.065, 0.14, 0.22, 0.05, 0.16, -0.3, timber],
        [0.02, 0.06, 0.02, 0.14, 0.04, 0.12, 0.5, plankMat]
    ]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        c.position.set(x, y, z);
        c.rotation.y = ry;
        rubble.add(c);
    }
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
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            doorPivot.rotation.x = -0.95 - Math.sin(phase) * 0.08;
                            markerRag.rotation.z = -0.10 + Math.sin(phase) * 0.14;
                            shaftLight.visible = true;
                            tunnelGlow.emissiveIntensity = 1.65 + Math.sin(phase) * 0.35;
                        } else if (mode === "idle") {
                            doorPivot.rotation.x = -0.22;
                            markerRag.rotation.z = -0.18 + Math.sin(phase) * 0.06;
                            shaftLight.visible = false;
                        } else if (mode === "unpowered") {
                            doorPivot.rotation.x = 0.0;
                            markerRag.rotation.z = -0.36;
                            shaftLight.visible = false;
                            tunnelGlow.emissiveIntensity = 0.0;
                        } else {
                            doorPivot.rotation.x = mode === "critical" ? -0.45 : -0.15;
                            shaftLight.visible = false;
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
