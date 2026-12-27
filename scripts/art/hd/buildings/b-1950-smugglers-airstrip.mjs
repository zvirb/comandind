/**
 * Faction B 1950s NALF Smugglers' Airstrip (GB-W16, sprite id `b-1950-smugglers-airstrip`, 6x3 tiles).
 * Real-world inspiration: 1947-1956 desert bush airstrips.
 * - Graded rolled desert dirt 6x3 compound kept visible across `build` and `destroyed`
 *   (no paved concrete runway or industrial apron).
 * - E-W rolled dirt landing strip with subtle compacted landing wheel tracks and whitewashed
 *   stone threshold bars at both ends.
 * - Six oil-drum flare/runway lamps flanking north & south shoulders (chasing warm flare glow
 *   in `active`, steady in `idle`, extinguished in `unpowered`).
 * - Striped windsock on a slim steel pole at the NE corner (rippling & swinging in wind,
 *   apex <= 1.38 inside `headroomTiles: 1.4`).
 * - NW apron: timber aircraft servicing stand draped in perforated desert camo netting with
 *   targeted `markTeam` fascia banner strips (never full roof fill), fuel drums, and a
 *   hand-crank fuel pump.
 * - NE cargo apron: stacked smuggled wooden arms crates under half-pulled tarpaulins with
 *   subtle `markTeam` canvas stripe.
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

function createRunwayDirtMaterial(THREE, seed = 2161) {
    const w = 512;
    const h = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    // Outer scrubby desert apron ground
    ctx.fillStyle = "#8C7654";
    ctx.fillRect(0, 0, w, h);

    // Lighter graded E-W rolled dirt runway occupying south 50%
    ctx.fillStyle = "#B19A71";
    ctx.fillRect(8, h * 0.44, w - 16, h * 0.50);

    // Soft packed earth border dust
    for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(196,174,132,0.16)" : "rgba(104,82,54,0.16)";
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 18 + rng() * 48, 8 + rng() * 20, rng() * 0.3, 0, Math.PI * 2);
        ctx.fill();
    }

    // Subtle dark rubber tyre touchdown/rollout tracks along runway
    for (const ty of [h * 0.62, h * 0.76]) {
        ctx.fillStyle = "rgba(68,54,36,0.28)";
        ctx.fillRect(28, ty, w - 56, 7);
    }

    // Fine sand grit
    for (let i = 0; i < 3600; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(222,202,160,0.20)" : "rgba(68,52,32,0.22)";
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0.02 });
}

function createCamoNetMaterial(THREE, seed = 2162) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(74,64,44,0.78)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= size; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
    }
    const cols = ["#B29A6E", "#8B7850", "#6E6844", "#A08B62", "#7C6D48"];
    for (let i = 0; i < 185; i++) {
        ctx.save();
        ctx.translate(rng() * size, rng() * size);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
        const rw = 14 + rng() * 24;
        const rh = 8 + rng() * 14;
        ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
        ctx.restore();
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        alphaTest: 0.28,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const wood = materials.createMetalMaterial("#C89B2E", { seed: 2168, roughness: 0.56, metalness: 0.42 });
    const hw = w * 0.47;
    const hd = d * 0.45;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.35, h - 0.10]) {
        for (const sz of [-hd, hd]) {
            const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.07, 0.07), wood);
            bx.position.set(0, hy, sz);
            g.add(bx);
        }
        for (const sx of [-hw, hw]) {
            const bz = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, hd * 2), wood);
            bz.position.set(sx, hy, 0);
            g.add(bz);
        }
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 6, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const runwayMat = createRunwayDirtMaterial(THREE, 2161);
    const camNetMat = createCamoNetMaterial(THREE, 2162);
    const whitewash = materials.createArmorMaterial("#E5DFCE", { seed: 2163, seamCount: 0, rivetDensity: 0.0 });
    const timber = materials.createArmorMaterial("#6C4F32", { seed: 2164, seamCount: 2, rivetDensity: 0.04 });
    const crateMat = materials.createArmorMaterial("#8C724A", { seed: 2165, seamCount: 3, rivetDensity: 0.04 });
    const crateDark = materials.createArmorMaterial("#5D6044", { seed: 2166, seamCount: 2, rivetDensity: 0.04 });
    const tarpMat = materials.createArmorMaterial("#A59168", { seed: 2167, seamCount: 2, rivetDensity: 0.02 });
    const drumRust = materials.createArmorMaterial("#6D4A36", { seed: 2169, seamCount: 1, rivetDensity: 0.04 });
    const drumSlate = materials.createArmorMaterial("#485159", { seed: 2170, seamCount: 1, rivetDensity: 0.04 });
    const darkSteel = materials.createMetalMaterial("#2B2F34", { seed: 2171, roughness: 0.56, metalness: 0.70 });
    const poleSteel = materials.createMetalMaterial("#9FA7B0", { seed: 2172, roughness: 0.36, metalness: 0.78 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2173, seamCount: 1, rivetDensity: 0.04 });
    const sockOrange = materials.createArmorMaterial("#D96626", { seed: 2174, seamCount: 0, rivetDensity: 0.0 });

    const lampMats = [];
    const baseEmissiveIntensities = [];
    for (let i = 0; i < 6; i++) {
        const lm = materials.createEmissiveMaterial("#FFA538", 1.85);
        lampMats.push(lm);
        baseEmissiveIntensities.push(1.85);
    }

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Graded 6x3 rolled dirt airstrip ground pad kept visible across build & destroyed
    const pad = new THREE.Mesh(new THREE.BoxGeometry(5.80, 0.05, 2.82), runwayMat);
    pad.position.set(0, 0.025, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Whitewashed Stone Runway Threshold Bars & Centerline Dashes ---
    for (const endX of [-2.62, 2.62]) {
        for (const tz of [0.16, 0.52, 0.88]) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.14), whitewash);
            bar.position.set(endX, 0.055, tz);
            body.add(bar);
        }
    }
    for (const cx of [-1.65, -0.55, 0.55, 1.65]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.026, 0.07), whitewash);
        dash.position.set(cx, 0.052, 0.52);
        body.add(dash);
    }

    // --- 2. Six Oil-Drum Flare / Runway Lamps Flanking the Dirt Strip ---
    const drumCoords = [
        [-2.05, -0.22], [0.0, -0.22], [2.05, -0.22],
        [-2.05, 1.24], [0.0, 1.24], [2.05, 1.24]
    ];
    drumCoords.forEach(([dx, dz], idx) => {
        const drum = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10),
            idx % 2 === 0 ? drumRust : drumSlate
        );
        drum.position.set(dx, 0.17, dz);
        body.add(drum);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.014, 6, 10), darkSteel);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.set(dx, 0.29, dz);
        body.add(rim);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), lampMats[idx]);
        flame.scale.set(1.0, 1.25, 1.0);
        flame.position.set(dx, 0.34, dz);
        body.add(flame);
    });

    // --- 3. Camo-Net-Covered Timber Aircraft Servicing Stand (NW Apron) ---
    const stX = -1.58;
    const stZ = -0.84;
    const stW = 1.96;
    const stD = 0.88;
    const stH = 0.86;
    for (const sx of [-stW * 0.48, 0, stW * 0.48]) {
        for (const sz of [-stD * 0.46, stD * 0.46]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, stH, 6), timber);
            post.position.set(stX + sx, 0.05 + stH * 0.5, stZ + sz);
            body.add(post);
        }
    }
    for (const sz of [-stD * 0.46, stD * 0.46]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(stW + 0.08, 0.055, 0.055), timber);
        beam.position.set(stX, 0.05 + stH, stZ + sz);
        body.add(beam);
    }
    // Perforated desert camouflage net roof (airy & authentic)
    const netRoof = new THREE.Mesh(new THREE.BoxGeometry(stW + 0.14, 0.025, stD + 0.14), camNetMat);
    netRoof.position.set(stX, 0.07 + stH, stZ);
    netRoof.rotation.x = 0.06;
    body.add(netRoof);

    // Targeted team-colour cloth fascia banners along stand front & east eaves
    const bannerF = new THREE.Mesh(new THREE.BoxGeometry(stW * 0.62, 0.095, 0.032), teamRed);
    bannerF.position.set(stX, stH - 0.02, stZ + stD * 0.48 + 0.02);
    markTeam(bannerF);
    body.add(bannerF);
    const bannerE = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.095, stD * 0.72), teamRed);
    bannerE.position.set(stX + stW * 0.48 + 0.02, stH - 0.02, stZ);
    markTeam(bannerE);
    body.add(bannerE);

    // Inside stand: fuel drums, hand-crank pump, wooden workbench
    for (const [fx, fz, mat] of [
        [stX - 0.56, stZ - 0.12, drumSlate],
        [stX - 0.30, stZ - 0.16, drumRust],
        [stX - 0.42, stZ + 0.14, drumRust]
    ]) {
        const fd = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10), mat);
        fd.position.set(fx, 0.19, fz);
        body.add(fd);
    }
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), darkSteel);
    pump.position.set(stX + 0.08, 0.24, stZ + 0.08);
    body.add(pump);
    const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), teamRed);
    crank.rotation.z = Math.PI * 0.5;
    crank.position.set(stX + 0.18, 0.34, stZ + 0.08);
    body.add(crank);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.30), crateMat);
    bench.position.set(stX + 0.58, 0.14, stZ - 0.16);
    body.add(bench);

    // --- 4. Stacked Smuggled Foreign Arms Crates Under Tarpaulins (NE Apron) ---
    const crateSpecs = [
        [0.42, 0.19, -0.82, 0.62, 0.28, 0.36, 0.08, crateMat],
        [1.12, 0.19, -0.86, 0.56, 0.28, 0.38, -0.06, crateDark],
        [0.78, 0.19, -0.52, 0.46, 0.26, 0.28, 0.14, crateMat],
        [0.62, 0.42, -0.84, 0.48, 0.20, 0.30, -0.10, crateDark],
        [1.46, 0.17, -0.62, 0.34, 0.24, 0.30, 0.22, crateMat]
    ];
    for (const [cx, cy, cz, cw, ch, cd, ry, mat] of crateSpecs) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), mat);
        c.position.set(cx, cy, cz);
        c.rotation.y = ry;
        body.add(c);
    }
    // Half-pulled canvas tarpaulin draped across NE crate stack with narrow team stripe
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.035, 0.52), tarpMat);
    tarp.position.set(0.76, 0.535, -0.84);
    tarp.rotation.z = -0.10;
    body.add(tarp);
    const tarpStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.53), teamRed);
    tarpStripe.position.set(0.72, 0.54, -0.84);
    tarpStripe.rotation.z = -0.10;
    markTeam(tarpStripe);
    body.add(tarpStripe);

    // --- 5. Striped Orange-and-White Windsock on Pole (NE Corner, apex <= 1.34) ---
    const wsX = 2.48;
    const wsZ = -0.92;
    const wsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.08, 8), darkSteel);
    wsBase.position.set(wsX, 0.09, wsZ);
    body.add(wsBase);
    const wsPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1.18, 8), poleSteel);
    wsPole.position.set(wsX, 0.68, wsZ);
    body.add(wsPole);

    const sockPivot = new THREE.Group();
    sockPivot.position.set(wsX, 1.24, wsZ);
    body.add(sockPivot);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 12), darkSteel);
    ring.rotation.y = Math.PI * 0.5;
    ring.position.set(-0.08, 0, 0);
    sockPivot.add(ring);

    const sockRadii = [[0.088, 0.072], [0.072, 0.056], [0.056, 0.040], [0.040, 0.026]];
    for (let s = 0; s < sockRadii.length; s++) {
        const [r1, r2] = sockRadii[s];
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(r2, r1, 0.14, 10, 1, true),
            s % 2 === 0 ? sockOrange : whitewash
        );
        seg.rotation.z = Math.PI * 0.5;
        seg.position.set(-0.15 - s * 0.135, -s * 0.012, 0);
        sockPivot.add(seg);
    }

    // Scaffold, scorches, rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.18);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-1.58, 0.08, -0.78, 0.42, false],
        [0.82, 0.08, -0.76, 0.36, false],
        [0.18, 0.08, 0.54, 0.48, true],
        [-1.80, 0.08, 0.56, 0.44, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const craterMat = new THREE.MeshStandardMaterial({ color: "#191614", roughness: 1.0, metalness: 0 });
    for (const [cx, cz, cr] of [[-1.50, -0.78, 0.72], [0.68, -0.76, 0.62], [0.0, 0.52, 0.66]]) {
        const crDisc = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr * 1.12, 0.04, 12), craterMat);
        crDisc.position.set(cx, 0.055, cz);
        rubble.add(crDisc);
    }
    for (const [x, y, z, sx, sy, sz, ry, mat] of [
        [-1.52, 0.12, -0.82, 1.24, 0.12, 0.56, 0.18, timber],
        [0.74, 0.12, -0.76, 0.68, 0.14, 0.42, -0.25, crateMat],
        [2.10, 0.10, -0.86, 0.64, 0.06, 0.06, 0.42, poleSteel]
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
                    emissiveMats: lampMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            sockPivot.rotation.set(0, Math.sin(phase) * 0.24, -0.05 + Math.cos(phase) * 0.04);
                            lampMats.forEach((m, i) => {
                                const seq = (i % 3 === f % 3);
                                m.emissiveIntensity = seq ? 2.85 : 1.05;
                            });
                        } else if (mode === "idle") {
                            sockPivot.rotation.set(0, Math.sin(phase) * 0.12, 0.08);
                            lampMats.forEach((m) => {
                                m.emissiveIntensity = 1.65;
                            });
                        } else if (mode === "unpowered") {
                            sockPivot.rotation.set(0, 0, 0.58);
                            lampMats.forEach((m) => {
                                m.emissiveIntensity = 0.0;
                            });
                        } else {
                            sockPivot.rotation.set(0, 0, 0.42);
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
