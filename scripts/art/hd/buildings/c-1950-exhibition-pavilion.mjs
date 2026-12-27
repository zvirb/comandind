/**
 * Faction C 1950s GEC Exhibition Pavilion (GC-W23, sprite id `c-1950-exhibition-pavilion`, 2x2 tiles).
 * Real-world inspiration: 1950s Swiss trade-fair and electricity exhibition pavilions.
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * Layout (distinct vs UNCC corrugated Quonset hut & NALF mud-brick laundry lean-to):
 * - Dressed Gotthard-granite & alpine slate-ivory plaza terrace on `zScaleGroup`
 *   (visible in `build f0` & `destroyed`).
 * - Modernist glass-fronted pavilion with a thin sweeping curved concrete shell roof
 *   and hollow team-marked fascia rim strips (never whole roof slab).
 * - Translucent optical blue-grey glass storefront revealing a warmly lit 1950s model
 *   electric kitchen inside (white-enamel cooker with hotplate rings, fridge, counter
 *   cabinets, and warm pendant lamps pulsing gently in `active`, dark in `unpowered`).
 * - Clean geometric enamel display signboards (no real brand names or text) and a neat
 *   round stone-curbed flower bed with greenery & red/yellow blossoms in the forecourt.
 * Tier-1 GEC rules: alpine slate-ivory, Gotthard granite, slate roof, stainless, dark
 * steel, brass accents, optical blue-grey glass. NO bare copper and NO digital screens!
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#B89A58", { seed: 1888, roughness: 0.44, metalness: 0.62 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.058, h, 0.058), steel);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.045, 0.045, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.045, 0.045);
    for (const hy of [0.28, h - 0.08]) {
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
    const granite = materials.createArmorMaterial("#5D6366", { seed, seamCount: 1, rivetDensity: 0.0 });
    const ivory = materials.createArmorMaterial("#B2ADA0", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const slate = materials.createMetalMaterial("#3C444B", { seed: seed + 2, roughness: 0.68, metalness: 0.42 });
    const glass = new THREE.MeshStandardMaterial({ color: "#527285", roughness: 0.25, metalness: 0.40 });
    const chunks = [
        [-0.08, 0.14, -0.26, 0.92, 0.18, 0.64, 0.12, ivory],
        [-0.36, 0.11, -0.06, 0.46, 0.14, 0.34, -0.24, slate],
        [0.44, 0.10, 0.38, 0.42, 0.12, 0.38, 0.28, granite],
        [0.12, 0.09, 0.22, 0.32, 0.05, 0.24, -0.18, glass]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    const stain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.54, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: "#1A1C1E", roughness: 1.0, metalness: 0 })
    );
    stain.position.set(-0.04, 0.09, -0.08);
    g.add(stain);
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    // Tier-1 GEC palette — strictly NO bare copper!
    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1881, seamCount: 3, rivetDensity: 0.08 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1882, seamCount: 2, rivetDensity: 0.05 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1883, seamCount: 3, rivetDensity: 0.08 });
    const graniteDark = materials.createArmorMaterial("#545B5F", { seed: 1884, seamCount: 2, rivetDensity: 0.08 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1885, seamCount: 2, rivetDensity: 0.08 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 1886, roughness: 0.34, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 1887, roughness: 0.48, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1889, roughness: 0.34, metalness: 0.78 });
    const enamelWhite = new THREE.MeshStandardMaterial({ color: "#F2F0EA", roughness: 0.24, metalness: 0.14 });
    const enamelBlue = new THREE.MeshStandardMaterial({ color: "#4E82A8", roughness: 0.28, metalness: 0.18 });
    const enamelGold = new THREE.MeshStandardMaterial({ color: "#CFA848", roughness: 0.30, metalness: 0.22 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.14,
        metalness: 0.26,
        transparent: true,
        opacity: 0.24
    });
    const soilMat = new THREE.MeshStandardMaterial({ color: "#4A3A2E", roughness: 0.96, metalness: 0.0 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: "#538B4A", roughness: 0.84, metalness: 0.0 });
    const flowerRed = new THREE.MeshStandardMaterial({ color: "#DE4D40", roughness: 0.68, metalness: 0.0 });
    const flowerYellow = new THREE.MeshStandardMaterial({ color: "#F2CC4B", roughness: 0.68, metalness: 0.0 });

    const kitchenGlow = materials.createEmissiveMaterial("#FFD978", 1.85);
    const pendantGlow = materials.createEmissiveMaterial("#FFF0B0", 2.15);
    const signLamp = materials.createEmissiveMaterial("#FFE09C", 1.35);
    const emissiveMats = [kitchenGlow, pendantGlow, signLamp];
    const baseEmissiveIntensities = [1.85, 2.15, 1.35];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Clean Gotthard-granite & alpine ivory terrace plaza on zScaleGroup
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 1.86), granite);
    pad.position.set(0, 0.04, 0);
    zScaleGroup.add(pad);
    const innerTile = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.025, 1.64), ivory);
    innerTile.position.set(0, 0.09, 0);
    zScaleGroup.add(innerTile);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- Modernist 1950s Glass-Fronted Exhibition Pavilion ---
    const pavX = -0.06;
    const pavZ = -0.26;
    const pavW = 1.38;
    const pavD = 0.86;
    const floorY = 0.14;
    const colH = 0.78;

    // Raised stepped ivory showroom floor plinth
    const floorPlinth = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.10, 0.06, pavD + 0.12), ivoryHi);
    floorPlinth.position.set(pavX, 0.11, pavZ);
    body.add(floorPlinth);

    // Back wall (alpine ivory with warm interior lit panel) + slim side steel mullions
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(pavW, colH, 0.10), ivory);
    backWall.position.set(pavX, floorY + colH * 0.5, pavZ - pavD * 0.5 + 0.05);
    body.add(backWall);
    const backGlowWall = new THREE.Mesh(new THREE.BoxGeometry(pavW - 0.14, colH - 0.16, 0.03), kitchenGlow);
    backGlowWall.position.set(pavX, floorY + colH * 0.50, pavZ - pavD * 0.5 + 0.115);
    body.add(backGlowWall);
    // Warm lit showroom floor bounce strip
    const floorGlow = new THREE.Mesh(new THREE.BoxGeometry(pavW - 0.14, 0.02, pavD - 0.18), kitchenGlow);
    floorGlow.position.set(pavX, floorY + 0.012, pavZ + 0.02);
    body.add(floorGlow);

    // Slender stainless corner & front storefront mullions
    for (const mx of [-0.66, -0.22, 0.22, 0.66]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, colH, 0.035), stainless);
        mullion.position.set(pavX + mx, floorY + colH * 0.5, pavZ + pavD * 0.5 - 0.02);
        body.add(mullion);
    }
    for (const side of [-1, 1]) {
        const rearCol = new THREE.Mesh(new THREE.BoxGeometry(0.045, colH, 0.045), stainless);
        rearCol.position.set(pavX + side * (pavW * 0.5 - 0.02), floorY + colH * 0.5, pavZ - pavD * 0.5 + 0.05);
        body.add(rearCol);
    }

    // --- Lit 1950s Model Electric Kitchen Inside the Glass Pavilion ---
    const kz = pavZ + 0.04;
    // White-enamel kitchen counter & base cabinets
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.26), enamelWhite);
    cabinet.position.set(pavX - 0.24, floorY + 0.14, kz);
    body.add(cabinet);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.28), stainless);
    counterTop.position.set(pavX - 0.24, floorY + 0.295, kz);
    body.add(counterTop);
    // Electric cooker (4 dark hotplates + oven door trim)
    const cooker = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.28), enamelWhite);
    cooker.position.set(pavX + 0.22, floorY + 0.15, kz + 0.02);
    body.add(cooker);
    for (const [hx, hz] of [[-0.06, -0.05], [0.06, -0.05], [-0.06, 0.05], [0.06, 0.05]]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.015, 8), darkSteel);
        plate.position.set(pavX + 0.22 + hx, floorY + 0.31, kz + 0.02 + hz);
        body.add(plate);
    }
    const ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.025), darkSteel);
    ovenDoor.position.set(pavX + 0.22, floorY + 0.14, kz + 0.165);
    body.add(ovenDoor);
    // 1950s rounded enamel refrigerator on east wall inside
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.24), enamelWhite);
    fridge.position.set(pavX + 0.50, floorY + 0.23, kz - 0.02);
    body.add(fridge);
    const fridgeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.10, 0.03), brass);
    fridgeHandle.position.set(pavX + 0.44, floorY + 0.29, kz + 0.11);
    body.add(fridgeHandle);

    // Two warm hanging pendant exhibition lamps inside
    for (const lx of [-0.28, 0.22]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.20, 6), darkSteel);
        cord.position.set(pavX + lx, floorY + colH - 0.11, pavZ + 0.18);
        body.add(cord);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 7), pendantGlow);
        bulb.position.set(pavX + lx, floorY + colH - 0.22, pavZ + 0.18);
        body.add(bulb);
    }

    // Translucent optical blue-grey glass storefront panels (placed after interior so kitchen reads!)
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(pavW - 0.04, colH - 0.04, 0.025), opticalGlass);
    frontGlass.position.set(pavX, floorY + colH * 0.5, pavZ + pavD * 0.5 - 0.02);
    body.add(frontGlass);
    for (const side of [-1, 1]) {
        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.025, colH - 0.04, pavD - 0.10), opticalGlass);
        sideGlass.position.set(pavX + side * (pavW * 0.5 - 0.02), floorY + colH * 0.5, pavZ);
        body.add(sideGlass);
    }

    // --- Thin Sweeping Curved Concrete Shell Roof (smooth ivory shell + subtle slate ridge rib) ---
    const roofW = pavW + 0.28;
    const roofD = pavD + 0.16;
    const segs = 16;
    const shellGroup = new THREE.Group();
    shellGroup.position.set(pavX, floorY + colH + 0.02, pavZ - 0.02);
    body.add(shellGroup);

    // Smooth curved concrete shell roof (uniform alpine slate-ivory, no zebra stripes!)
    for (let i = 0; i < segs; i++) {
        const t0 = i / segs - 0.5;
        const t1 = (i + 1) / segs - 0.5;
        const tm = (t0 + t1) * 0.5;
        const y0 = Math.cos(t0 * Math.PI * 0.96) * 0.22 + (t0 + 0.5) * 0.06;
        const y1 = Math.cos(t1 * Math.PI * 0.96) * 0.22 + (t1 + 0.5) * 0.06;
        const dz = roofD / segs;
        const dy = y1 - y0;
        const segLen = Math.hypot(dz, dy) + 0.015;
        const pitch = -Math.atan2(dy, dz);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.055, segLen), ivoryHi);
        strip.position.set(0, (y0 + y1) * 0.5, tm * roofD);
        strip.rotation.x = pitch;
        shellGroup.add(strip);
    }
    // Single thin slate transverse crown joint & slender longitudinal stiffening rib for architectural crispness
    const crownJoint = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.01, 0.02, 0.045), slateRoof);
    crownJoint.position.set(0, 0.255, 0.02);
    shellGroup.add(crownJoint);
    for (const rx of [-0.46, 0.46]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, roofD - 0.14), slateRoof);
        rib.position.set(rx, 0.21, 0.0);
        shellGroup.add(rib);
    }

    // Hollow team-marked perimeter edge fascia strips along front & rear roof lips (never whole slab)
    for (const sz of [-1, 1]) {
        const lipY = Math.cos(sz * 0.5 * Math.PI * 0.96) * 0.22 + (sz > 0 ? 0.06 : 0.0);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.02, 0.065, 0.07), ivoryHi);
        lip.position.set(0, lipY + 0.01, sz * (roofD * 0.5));
        markTeam(lip);
        shellGroup.add(lip);
    }
    for (const side of [-1, 1]) {
        const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, roofD * 0.44), ivoryHi);
        sideBeam.position.set(side * (roofW * 0.5), 0.22, 0.0);
        markTeam(sideBeam);
        shellGroup.add(sideBeam);
    }

    // Slender rooftop brass finial spire (apex ~1.40 < headroom 1.6)
    const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.08, 8), brass);
    finialBase.position.set(pavX + 0.48, floorY + colH + 0.30, pavZ + 0.04);
    body.add(finialBase);
    const finialPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.22, 6), stainless);
    finialPole.position.set(pavX + 0.48, floorY + colH + 0.44, pavZ + 0.04);
    body.add(finialPole);
    const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), signLamp);
    finialOrb.position.set(pavX + 0.48, floorY + colH + 0.56, pavZ + 0.04);
    body.add(finialOrb);

    // --- Clean Geometric Enamel Display Signboard (NO real brands/text, SW forecourt) ---
    const signGrp = new THREE.Group();
    signGrp.position.set(-0.56, 0.10, 0.54);
    signGrp.rotation.y = 0.22;
    body.add(signGrp);
    for (const sx of [-0.14, 0.14]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.44, 6), stainless);
        post.position.set(sx, 0.22, 0);
        signGrp.add(post);
    }
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.04), brass);
    signFrame.position.set(0, 0.34, 0);
    signGrp.add(signFrame);
    const signFace = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.048), enamelBlue);
    signFace.position.set(0, 0.34, 0);
    signGrp.add(signFace);
    // Abstract geometric emblem bars (no real logo/brand text)
    const barA = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.056), enamelWhite);
    barA.position.set(-0.04, 0.39, 0);
    signGrp.add(barA);
    const barB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.056, 10), enamelGold);
    barB.rotation.x = Math.PI * 0.5;
    barB.position.set(0.08, 0.31, 0);
    signGrp.add(barB);

    // --- Round Stone-Curbed Flower Bed with Greenery & Blossoms (SE forecourt) ---
    const fbX = 0.48;
    const fbZ = 0.48;
    const curbOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.10, 16), graniteDark);
    curbOuter.position.set(fbX, 0.15, fbZ);
    body.add(curbOuter);
    const soilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 16), soilMat);
    soilDisc.position.set(fbX, 0.155, fbZ);
    body.add(soilDisc);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), foliageMat);
        bush.position.set(fbX + Math.cos(a) * 0.11, 0.24, fbZ + Math.sin(a) * 0.11);
        body.add(bush);
        const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), i % 2 === 0 ? flowerRed : flowerYellow);
        blossom.position.set(fbX + Math.cos(a) * 0.13, 0.31, fbZ + Math.sin(a) * 0.13);
        body.add(blossom);
    }
    const centerShrub = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), foliageMat);
    centerShrub.position.set(fbX, 0.27, fbZ);
    body.add(centerShrub);

    // Two slim brass-capped entrance bollards
    for (const bx of [-0.26, 0.14]) {
        const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.20, 8), darkSteel);
        bol.position.set(bx, 0.20, 0.42);
        body.add(bol);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 5), brass);
        cap.position.set(bx, 0.30, 0.42);
        body.add(cap);
    }

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.32);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [pavX + 0.14, floorY + colH + 0.28, pavZ + 0.06, 0.22, false],
        [0.08, 0.12, 0.38, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1899);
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
                            pendantGlow.emissiveIntensity = 1.65 + Math.sin(phase) * 0.20;
                            signLamp.emissiveIntensity = 1.15 + Math.cos(phase) * 0.22;
                        } else if (mode === "active") {
                            pendantGlow.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.4;
                            kitchenGlow.emissiveIntensity = 1.75 + Math.sin(phase) * 0.40;
                            signLamp.emissiveIntensity = f % 2 === 1 ? 2.5 : 1.0;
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
