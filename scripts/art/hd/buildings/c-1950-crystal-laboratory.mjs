/**
 * Faction C 1950s GEC Crystal Electronics Laboratory (GC-W09, sprite id `c-1950-crystal-laboratory`, 2x2 tiles, headroom 2.2).
 * Real-world inspiration: story panel 1.5; ERMETH at ETH Zurich (1956) and Basel propellant labs.
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Crisp pale alpine terrazzo concrete apron (`build f0` & `destroyed`).
 * - White / alpine-ivory modernist laboratory hall with a wide panoramic transparent
 *   optical-glass front window brightly lit from within:
 *   - Twin ERMETH-style cabinet computers with blinking rows of tiny indicator lamps
 *     and spinning paper-tape reels (zero digital screens!).
 *   - Lab workbench with brass optical microscopes positioned over glowing GT09 blue
 *     (`#1CA8FF`) Cherenkovite crystal wafers (strictly blue, NEVER green!).
 * - Rear blast-vented reinforced Gotthard-granite chemical test cell with angled blast
 *   louvers, stainless exhaust flue, and slim copper & stainless reagent piping
 *   (Tier 3 bare copper piping permitted; zero coils, sparks, lightning, or beams).
 * - Hollow `markTeam` perimeter roof fascia trim (never a filled roof slab).
 * Distinct silhouette from UNCC `a-1950-ordnance-office` (3-storey brick + gun bed) and
 * NALF `b-1950-cave-arsenal` (rock cliff + tunnel mouth).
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

function createTerrazzoApronMaterial(THREE, seed = 2661) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#B8B6AE";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(88,90,88,0.28)";
    ctx.lineWidth = 2;
    for (let k = 64; k < size; k += 64) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k, size);
        ctx.moveTo(0, k);
        ctx.lineTo(size, k);
        ctx.stroke();
    }
    for (let i = 0; i < 1200; i++) {
        const d = (rng() - 0.5) * 32;
        const v = Math.max(120, Math.min(230, Math.round(186 + d)));
        ctx.fillStyle = `rgba(${v},${v},${v - 4},0.34)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.04 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#9FAAB2", { seed: 2668, roughness: 0.40, metalness: 0.72 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.055), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.042, 0.042, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.042, 0.042);
    for (const hy of [0.30, h - 0.08]) {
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
    const ivory = materials.createArmorMaterial("#DED8C8", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.5 });
    const granite = materials.createArmorMaterial("#6D7377", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const steel = materials.createMetalMaterial("#454D54", { seed: seed + 2, roughness: 0.55, metalness: 0.7 });
    const chunks = [
        [-0.30, 0.14, -0.26, 0.72, 0.22, 0.54, 0.16, ivory],
        [0.34, 0.13, -0.18, 0.56, 0.20, 0.44, -0.28, granite],
        [-0.24, 0.09, 0.34, 0.44, 0.12, 0.36, 0.34, steel],
        [0.32, 0.10, 0.36, 0.38, 0.14, 0.32, -0.22, ivory]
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
    const widthTiles = spec.widthTiles || 2;
    const heightTiles = spec.heightTiles || 2;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const apronMat = createTerrazzoApronMaterial(THREE, 2661);
    const ivoryWhite = materials.createArmorMaterial("#EFECE4", { seed: 2662, seamCount: 2, rivetDensity: 0.1, wear: 0.16 });
    const ivoryWall = materials.createArmorMaterial("#DED8C8", { seed: 2663, seamCount: 2, rivetDensity: 0.15, wear: 0.22 });
    const granite = materials.createArmorMaterial("#787E82", { seed: 2664, seamCount: 2, rivetDensity: 0.3, wear: 0.36 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2665, seamCount: 1, rivetDensity: 0.2, wear: 0.30 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2666, roughness: 0.24, metalness: 0.85 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2667, roughness: 0.44, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2669, roughness: 0.32, metalness: 0.82 });
    const copperPipe = materials.createMetalMaterial("#B56D3B", { seed: 2670, roughness: 0.32, metalness: 0.82 });
    const cabinetMat = materials.createArmorMaterial("#5D6770", { seed: 2671, seamCount: 1, rivetDensity: 0.2, wear: 0.22 });
    const benchMat = new THREE.MeshStandardMaterial({ color: "#D6D1C4", roughness: 0.42, metalness: 0.08 });
    const paperTape = new THREE.MeshStandardMaterial({ color: "#F5F2E8", roughness: 0.82, metalness: 0.0 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#2A4658",
        roughness: 0.12,
        metalness: 0.18,
        transparent: true,
        opacity: 0.16
    });
    const labFloorGlow = new THREE.MeshStandardMaterial({
        color: "#364552",
        emissive: "#283A4A",
        emissiveIntensity: 0.35,
        roughness: 0.65,
        metalness: 0.05
    });
    const ceilingLight = new THREE.MeshStandardMaterial({
        color: "#FFFFFF",
        emissive: "#FFF8E4",
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.0
    });
    const lampAmber = new THREE.MeshStandardMaterial({
        color: "#FFD26E",
        emissive: "#FFA824",
        emissiveIntensity: 2.6,
        roughness: 0.18,
        metalness: 0.0
    });
    // GT09 Blue Cherenkovite wafer & test cell glow (strictly blue, NEVER green!)
    const cherenkBlue = new THREE.MeshStandardMaterial({
        color: "#4EC4FF",
        emissive: "#1CA8FF",
        emissiveIntensity: 2.5,
        roughness: 0.16,
        metalness: 0.08
    });
    const cellGlow = new THREE.MeshStandardMaterial({
        color: "#229EF5",
        emissive: "#0E94F5",
        emissiveIntensity: 1.55,
        roughness: 0.22,
        metalness: 0.08
    });

    const emissiveMats = [labFloorGlow, ceilingLight, lampAmber, cherenkBlue, cellGlow];
    const baseEmissiveIntensities = new Map([
        [labFloorGlow, 0.35],
        [ceilingLight, 1.5],
        [lampAmber, 2.6],
        [cherenkBlue, 2.5],
        [cellGlow, 1.55]
    ]);

    // --- Ground Terrazzo Apron (visible in build f0 & destroyed) ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.07, heightTiles * 0.96), apronMat);
    pad.position.set(0, 0.035, 0);
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Low white entrance plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.09, 1.62), ivoryWall);
    plinth.position.set(0, 0.10, -0.04);
    body.add(plinth);

    // --- Rear Blast-Vented Chemical Test Cell (North-West / Back Bunker Alcove) ---
    const cellX = -0.32;
    const cellZ = -0.52;
    const cellW = 1.06;
    const cellD = 0.64;
    const cellH = 1.06;
    const testCell = new THREE.Mesh(new THREE.BoxGeometry(cellW, cellH, cellD), granite);
    testCell.position.set(cellX, 0.14 + cellH * 0.5, cellZ);
    body.add(testCell);

    // Armored rear louver vent & glowing GT09 blue peep window
    const cellCap = new THREE.Mesh(new THREE.BoxGeometry(cellW + 0.08, 0.10, cellD + 0.08), slate);
    cellCap.position.set(cellX, 1.24, cellZ);
    body.add(cellCap);
    for (let i = 0; i < 3; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.08), darkSteel);
        louver.position.set(cellX, 0.72 + i * 0.14, cellZ - cellD * 0.5 - 0.02);
        louver.rotation.x = 0.45;
        body.add(louver);
    }
    const cellWin = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.05), cellGlow);
    cellWin.position.set(cellX + 0.24, 0.94, cellZ + cellD * 0.5 + 0.01);
    body.add(cellWin);

    // Tall slim stainless exhaust flue + bare copper & stainless reagent pipes (Tier 3!)
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.42, 10), stainless);
    flue.position.set(cellX - 0.30, 1.48, cellZ - 0.12);
    body.add(flue);
    const flueCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), darkSteel);
    flueCap.position.set(cellX - 0.30, 1.71, cellZ - 0.12);
    body.add(flueCap);

    // Side reagent tank & colour-coded copper/stainless pipe manifold entering test cell
    const rTank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 12), ivoryWhite);
    rTank.position.set(0.56, 0.46, -0.52);
    body.add(rTank);
    const rCap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), slate);
    rCap.position.set(0.56, 0.77, -0.52);
    body.add(rCap);
    const cPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.58, 8), copperPipe);
    cPipe.rotation.z = Math.PI * 0.5;
    cPipe.position.set(0.28, 0.68, -0.52);
    body.add(cPipe);
    const sPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.58, 8), stainless);
    sPipe.rotation.z = Math.PI * 0.5;
    sPipe.position.set(0.28, 0.52, -0.52);
    body.add(sPipe);

    // --- Front Brightly Lit White Modernist Laboratory Hall (South Half) ---
    const hallZ = 0.22;
    const hallW = 1.68;
    const hallD = 0.90;
    const hallH = 0.80;

    // Subtle cool-slate interior floor & back wall so cabinets, lamps & GT09 wafers pop
    const labFloor = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.08, 0.05, hallD - 0.08), labFloorGlow);
    labFloor.position.set(0, 0.16, hallZ);
    body.add(labFloor);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, 0.08), slate);
    backWall.position.set(0, 0.16 + hallH * 0.5, hallZ - hallD * 0.5 + 0.04);
    body.add(backWall);
    // Solid white corner piers framing panoramic optical glass
    for (const sx of [-hallW * 0.5 + 0.07, hallW * 0.5 - 0.07]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.14, hallH, hallD), ivoryWhite);
        pier.position.set(sx, 0.16 + hallH * 0.5, hallZ);
        body.add(pier);
    }

    // Interior ceiling light strip (tucked cleanly under front soffit)
    const fluo = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.04, 0.16), ceilingLight);
    fluo.position.set(0, 0.91, hallZ + 0.24);
    body.add(fluo);

    // --- Interior Left: ERMETH-Style Cabinet Computer with Lamps & Paper-Tape Reels ---
    const cab1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.26), cabinetMat);
    cab1.position.set(-0.50, 0.46, hallZ + 0.14);
    body.add(cab1);
    const cab2 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.52, 0.24), cabinetMat);
    cab2.position.set(-0.14, 0.44, hallZ + 0.14);
    body.add(cab2);
    // Blinking indicator lamp rows on front cabinet faces (NO digital screens!)
    const lampMeshes = [];
    for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
            const lm = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), (r + c) % 2 === 0 ? lampAmber : cherenkBlue);
            lm.position.set(-0.58 + c * 0.085, 0.60 - r * 0.11, hallZ + 0.29);
            body.add(lm);
            lampMeshes.push(lm);
        }
    }
    // Spinning paper-tape reels mounted prominently on cab2 front face
    const reelA = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), paperTape);
    reelA.rotation.x = Math.PI * 0.5;
    reelA.position.set(-0.21, 0.58, hallZ + 0.29);
    body.add(reelA);
    const reelB = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12), paperTape);
    reelB.rotation.x = Math.PI * 0.5;
    reelB.position.set(-0.06, 0.54, hallZ + 0.29);
    body.add(reelB);

    // --- Interior Right: Lab Bench, Brass Microscopes & Glowing GT09 Blue Crystal Wafers ---
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.26, 0.34), benchMat);
    bench.position.set(0.38, 0.31, hallZ + 0.18);
    body.add(bench);
    for (const mx of [0.22, 0.52]) {
        // Prominent glowing GT09 blue Cherenkovite wafer slide on microscope stage
        const wafer = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 8), cherenkBlue);
        wafer.position.set(mx, 0.46, hallZ + 0.26);
        body.add(wafer);
        // Brass microscope stand & angled optical tube
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.05), darkSteel);
        stand.position.set(mx, 0.54, hallZ + 0.14);
        body.add(stand);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.22, 8), brass);
        tube.position.set(mx, 0.62, hallZ + 0.22);
        tube.rotation.x = 0.48;
        body.add(tube);
    }

    // --- Long Panoramic Front Optical-Glass Window + Thin Steel Mullions ---
    const glassWall = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.24, hallH - 0.08, 0.03), opticalGlass);
    glassWall.position.set(0, 0.55, hallZ + hallD * 0.5 - 0.02);
    body.add(glassWall);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.14, 0.07, 0.10), slate);
    sill.position.set(0, 0.19, hallZ + hallD * 0.5 - 0.02);
    body.add(sill);
    for (const mx of [-0.42, 0.0, 0.42]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.032, hallH - 0.06, 0.05), darkSteel);
        mullion.position.set(mx, 0.55, hallZ + hallD * 0.5 - 0.01);
        body.add(mullion);
    }

    // --- Crisp White Flat Modernist Roof Slab + Hollow Perimeter Team Fascia Trim ---
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.06, 0.08, hallD + 0.04), ivoryWhite);
    roofSlab.position.set(0, 1.00, hallZ);
    body.add(roofSlab);

    // Hollow `markTeam` perimeter trim around lab roof (NEVER fill roof slab!)
    for (const dz of [-(hallD + 0.02) * 0.5, (hallD + 0.02) * 0.5]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.10, 0.07, 0.07), ivoryWhite);
        bar.position.set(0, 1.06, hallZ + dz);
        markTeam(bar);
        body.add(bar);
    }
    for (const dx of [-(hallW + 0.04) * 0.5, (hallW + 0.04) * 0.5]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, hallD + 0.10), ivoryWhite);
        bar.position.set(dx, 1.06, hallZ);
        markTeam(bar);
        body.add(bar);
    }

    // Slim roof vent duct & copper grounding rail
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.30), stainless);
    hvac.position.set(-0.34, 1.08, hallZ - 0.08);
    body.add(hvac);
    const roofRail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 6), copperPipe);
    roofRail.rotation.z = Math.PI * 0.5;
    roofRail.position.set(0.38, 1.08, hallZ - 0.12);
    body.add(roofRail);

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.48);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.18, 1.06, hallZ + 0.02, 0.28, false],
        [cellX + 0.08, 1.32, cellZ, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2679);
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
                            cherenkBlue.emissiveIntensity = 1.9 + Math.sin(phase) * 0.25;
                            reelA.rotation.y = phase * 0.5;
                            reelB.rotation.y = -phase * 0.5;
                        } else if (mode === "active") {
                            // Computer indicator lamps blink & paper-tape reels spin; test cell blue glow brightens
                            cherenkBlue.emissiveIntensity = 2.6 + Math.sin(phase) * 0.5;
                            cellGlow.emissiveIntensity = 1.8 + Math.sin(phase) * 0.45;
                            reelA.rotation.y = phase * 2;
                            reelB.rotation.y = -phase * 2;
                            for (let i = 0; i < lampMeshes.length; i++) {
                                lampMeshes[i].visible = ((f + i) % 2 === 0);
                            }
                            return;
                        }
                        for (const lm of lampMeshes) lm.visible = true;
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
