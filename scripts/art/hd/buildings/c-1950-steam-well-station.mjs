/**
 * Faction C 1950s GEC Steam Well Station (GC-W25, sprite id `c-1950-steam-well-station`, 3x3 tiles, headroom 2.4).
 * Real-world inspiration: Larderello geothermal power stations in Tuscany (1904-1950s), adapted in GEC alpine style.
 * Distinct silhouette vs `c-1950-mountain-station` (granite cliff + steep penstocks + tailrace) and
 * `a-1950-river-station` (5x3 concrete weir dam):
 * - Exact 3x3 alpine concrete compound pad with hollow 4-strip `#EDE9DD` `markTeam` perimeter curb trim.
 * - North: two short round waisted hyperboloid concrete cooling towers on steel raker legs over recessed
 *   cooling-water basins, puffing animated clean white steam in `idle` and fuller plumes in `active`
 *   (no steam in `unpowered`; apex <= 2.15 inside `headroomTiles: 2.4`).
 * - South-West / West yard: three geothermal borehole wellheads ("christmas tree" risers with brass gauges
 *   and bare-copper `#B87348` gate-valve handwheels — bare copper allowed in Tier 3) feeding bright silver
 *   lagged insulated pipes (`#C8D2D8`) that run in signature square rectangular expansion U-loops into the
 *   turbine hall inlet manifold.
 * - South-East: low trim slate-ivory (`#DED8C8`) turbine hall with stepped `#4D565E` slate roof, raised
 *   clerestory skylight, long warm-lit `#6B93AB` optical ribbon windows, stainless door, porcelain switchgear,
 *   and hollow `#EDE9DD` eaves fascia trim (never a whole roof slab).
 * - STRICTLY NO Tesla coils, NO lightning/arcs, NO cyan Cherenkovite crystal.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addPipeSeg(THREE, parent, a, b, radius, pipeMat, flangeMat) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    const dir = diff.clone().normalize();
    const mid = va.clone().add(vb).multiplyScalar(0.5);

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), pipeMat);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    parent.add(cyl);

    for (const end of [va, vb]) {
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.18, 8, 6), flangeMat);
        elbow.position.copy(end);
        parent.add(elbow);
    }
    if (len > 0.36) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.32, radius * 1.32, 0.04, 10), flangeMat);
        ring.position.copy(mid);
        ring.quaternion.copy(cyl.quaternion);
        parent.add(ring);
    }
}

function addSupportPost(THREE, parent, x, z, topY, mat) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.042, topY - 0.12, 0.042), mat);
    post.position.set(x, 0.12 + (topY - 0.12) * 0.5, z);
    parent.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), mat);
    cap.position.set(x, topY - 0.02, z);
    parent.add(cap);
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2501, seamCount: 2, rivetDensity: 0.10, wear: 0.22 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2502, seamCount: 1, rivetDensity: 0.06, wear: 0.16 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2503, seamCount: 2, rivetDensity: 0.08, wear: 0.34 });
    const graniteDark = materials.createArmorMaterial("#5A5E60", { seed: 2504, seamCount: 2, rivetDensity: 0.10, wear: 0.42 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2505, seamCount: 3, rivetDensity: 0.16, wear: 0.28 });
    const lagging = materials.createMetalMaterial("#C8D2D8", { seed: 2506, roughness: 0.26, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2507, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2508, roughness: 0.30, metalness: 0.82 });
    const copper = materials.createMetalMaterial("#B87348", { seed: 2509, roughness: 0.32, metalness: 0.80 });
    const porcelain = new THREE.MeshStandardMaterial({ color: "#ECEAE2", roughness: 0.26, metalness: 0.06 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.42 });
    const dialFace = new THREE.MeshStandardMaterial({ color: "#F2EFE4", roughness: 0.50, metalness: 0.05 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#3D738C", roughness: 0.22, metalness: 0.16 });
    const steamMat = new THREE.MeshStandardMaterial({
        color: "#F2F5F7",
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72
    });

    const windowWarm = materials.createEmissiveMaterial("#FFE8AD", 1.35);
    const beaconAmber = materials.createEmissiveMaterial("#F5B841", 1.55);
    const emissiveMats = [windowWarm, beaconAmber];
    const baseEmissiveIntensities = [1.35, 1.55];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Ground Plate (3x3) & Hollow 4-Strip Perimeter `markTeam` Curb ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#848884",
        curbColor: "#3D4347",
        seed: 2500
    });
    plate.scale.set(0.93, 1.0, 0.93);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const rimW = 2.64;
    const rimD = 3.74;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.045, 0.065), ivoryHi);
        curbNS.position.set(0, 0.136, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, rimD - 0.06), ivoryHi);
        curbEW.position.set(side * (rimW * 0.5), 0.136, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Two Short Round Hyperboloid Cooling Towers (North) ---
    const towerPts = [
        new THREE.Vector2(0.50, 0.0),
        new THREE.Vector2(0.45, 0.25),
        new THREE.Vector2(0.37, 0.55),
        new THREE.Vector2(0.33, 0.85),
        new THREE.Vector2(0.35, 1.08),
        new THREE.Vector2(0.40, 1.24),
        new THREE.Vector2(0.34, 1.24),
        new THREE.Vector2(0.28, 0.88),
        new THREE.Vector2(0.28, 0.0)
    ];
    const towerGeo = new THREE.LatheGeometry(towerPts, 24);
    const towerPlumes = [];

    const buildCoolingTower = (cx, cz, scale, idx) => {
        const grp = new THREE.Group();
        grp.position.set(cx, 0.12, cz);
        body.add(grp);

        // Recessed cool-water basin ring & turquoise water disk
        const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(0.58 * scale, 0.62 * scale, 0.16, 22), graniteDark);
        basinWall.position.set(0, 0.08, 0);
        grp.add(basinWall);
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.50 * scale, 0.50 * scale, 0.14, 20), waterMat);
        pool.position.set(0, 0.095, 0);
        grp.add(pool);

        // Diagonal dark-steel support struts lifting tower rim above basin air intake
        for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2;
            const x0 = Math.cos(ang) * 0.49 * scale;
            const z0 = Math.sin(ang) * 0.49 * scale;
            const x1 = Math.cos(ang) * 0.45 * scale;
            const z1 = Math.sin(ang) * 0.45 * scale;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.22, 6), darkSteel);
            leg.position.set((x0 + x1) * 0.5, 0.20, (z0 + z1) * 0.5);
            grp.add(leg);
        }

        // Waisted ivory-concrete cooling shell
        const shell = new THREE.Mesh(towerGeo, ivory);
        shell.scale.set(scale, scale * 0.96, scale);
        shell.position.set(0, 0.26, 0);
        grp.add(shell);

        // Slate top cornice ring + hollow `markTeam` waist band
        const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.385 * scale, 0.036, 8, 22), slate);
        topRim.rotation.x = Math.PI * 0.5;
        topRim.position.set(0, 0.26 + 1.22 * scale * 0.96, 0);
        grp.add(topRim);

        const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.352 * scale, 0.365 * scale, 0.08, 22, 1, true), ivoryHi);
        waistBand.position.set(0, 0.26 + 0.68 * scale * 0.96, 0);
        markTeam(waistBand);
        grp.add(waistBand);

        // Dark interior throat shadow disc
        const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.31 * scale, 0.31 * scale, 0.04, 18), darkSteel);
        throat.position.set(0, 0.26 + 1.15 * scale * 0.96, 0);
        grp.add(throat);

        // Animated rising white steam puffs (hidden in unpowered)
        const rimY = 0.26 + 1.24 * scale * 0.96;
        const puffs = [];
        for (let p = 0; p < 3; p++) {
            const puff = new THREE.Mesh(new THREE.DodecahedronGeometry((0.18 + p * 0.055) * scale, 1), steamMat);
            puff.position.set((p - 1) * 0.08 + (idx === 0 ? -0.02 : 0.03), rimY + 0.08 + p * 0.16, (p % 2 === 0 ? -0.04 : 0.05));
            grp.add(puff);
            puffs.push({ mesh: puff, baseY: rimY + 0.08, baseScale: 0.92 + p * 0.10 });
        }
        towerPlumes.push(puffs);
    };

    buildCoolingTower(-0.62, -1.04, 0.96, 0);
    buildCoolingTower(0.56, -1.16, 0.86, 1);

    // Overhead silver steam return header linking turbine hall back to the two cooling towers
    addPipeSeg(THREE, body, [0.46, 0.86, -0.06], [0.46, 0.86, -0.60], 0.070, lagging, copper);
    addPipeSeg(THREE, body, [0.46, 0.86, -0.60], [-0.40, 0.86, -0.60], 0.068, lagging, darkSteel);
    addPipeSeg(THREE, body, [0.46, 0.86, -0.60], [0.56, 0.56, -0.78], 0.060, lagging, copper);
    addPipeSeg(THREE, body, [-0.40, 0.86, -0.60], [-0.62, 0.56, -0.68], 0.060, lagging, copper);
    addSupportPost(THREE, body, -0.06, -0.60, 0.82, darkSteel);

    // --- 3. Low Trim Slate-Ivory Turbine Hall (South-East) ---
    const hallX = 0.56;
    const hallZ = 0.72;
    const hallW = 1.24;
    const hallD = 1.54;

    const dado = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.06, 0.24, hallD + 0.06), graniteDark);
    dado.position.set(hallX, 0.24, hallZ);
    body.add(dado);

    const hallWalls = new THREE.Mesh(new THREE.BoxGeometry(hallW, 0.56, hallD), ivory);
    hallWalls.position.set(hallX, 0.64, hallZ);
    body.add(hallWalls);

    // Chamfered Gotthard-granite corner pilasters
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.80, 0.11), granite);
            pil.position.set(hallX + sx * (hallW * 0.5 - 0.03), 0.52, hallZ + sz * (hallD * 0.5 - 0.03));
            body.add(pil);
        }
    }

    // Stepped `#4D565E` slate roof + raised clerestory monitor strip
    const roof = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.14, 0.09, hallD + 0.14), slate);
    roof.position.set(hallX, 0.96, hallZ);
    body.add(roof);

    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 1.06), ivory);
    monitor.position.set(hallX, 1.09, hallZ);
    body.add(monitor);
    const monitorCap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 1.14), slate);
    monitorCap.position.set(hallX, 1.20, hallZ);
    body.add(monitorCap);
    for (const side of [-1, 1]) {
        const mWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.86), windowWarm);
        mWin.position.set(hallX + side * 0.285, 1.09, hallZ);
        body.add(mWin);
    }

    // Hollow 4-strip `#EDE9DD` `markTeam` eaves fascia trim (never fill whole roof!)
    for (const side of [-1, 1]) {
        const fNS = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.16, 0.048, 0.044), ivoryHi);
        fNS.position.set(hallX, 0.97, hallZ + side * (hallD * 0.5 + 0.07));
        markTeam(fNS);
        body.add(fNS);
        const fEW = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, hallD + 0.10), ivoryHi);
        fEW.position.set(hallX + side * (hallW * 0.5 + 0.07), 0.97, hallZ);
        markTeam(fEW);
        body.add(fEW);
    }

    // Optical blue-grey glass ribbon windows backed by warm interior light
    const sWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.04), opticalGlass);
    sWinFrame.position.set(hallX + 0.14, 0.64, hallZ + hallD * 0.5 + 0.01);
    body.add(sWinFrame);
    const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.15, 0.045), windowWarm);
    sWin.position.set(hallX + 0.14, 0.64, hallZ + hallD * 0.5 + 0.016);
    body.add(sWin);

    const eWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.98), opticalGlass);
    eWinFrame.position.set(hallX + hallW * 0.5 + 0.01, 0.64, hallZ - 0.06);
    body.add(eWinFrame);
    const eWin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.90), windowWarm);
    eWin.position.set(hallX + hallW * 0.5 + 0.016, 0.64, hallZ - 0.06);
    body.add(eWin);

    // Stainless steel entry door, steps & amber bulkhead lamp on South face
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.04), lagging);
    door.position.set(hallX - 0.34, 0.38, hallZ + hallD * 0.5 + 0.02);
    body.add(door);
    const doorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), beaconAmber);
    doorLamp.position.set(hallX - 0.34, 0.64, hallZ + hallD * 0.5 + 0.05);
    body.add(doorLamp);

    // Brass steam inlet pressure-gauge box on West manifold wall
    const gaugeCab = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.32), brass);
    gaugeCab.position.set(hallX - hallW * 0.5 - 0.03, 0.58, hallZ + 0.36);
    body.add(gaugeCab);
    for (const gz of [-0.08, 0.08]) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 10), dialFace);
        dial.rotation.z = Math.PI * 0.5;
        dial.position.set(hallX - hallW * 0.5 - 0.065, 0.60, hallZ + 0.36 + gz);
        body.add(dial);
    }

    // Porcelain electrical switchgear bushings on North-East turbine apron
    for (const bz of [0.06, 0.22]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.10), darkSteel);
        pad.position.set(1.22, 0.19, bz);
        body.add(pad);
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.036, 0.22, 8), porcelain);
        ins.position.set(1.22, 0.36, bz);
        body.add(ins);
    }

    // --- 4. Three Steam Wellheads & Silver Lagged Square Expansion U-Loop Pipes ---
    const wellPuffs = [];
    const buildWellhead = (wx, wz, hasReliefPuff) => {
        const well = new THREE.Group();
        well.position.set(wx, 0.12, wz);
        body.add(well);

        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.46), graniteDark);
        curb.position.set(0, 0.045, 0);
        well.add(curb);

        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.18, 12), darkSteel);
        casing.position.set(0, 0.14, 0);
        well.add(casing);

        // Lagged stainless riser & domed borehole cap
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.38, 10), lagging);
        riser.position.set(0, 0.36, 0);
        well.add(riser);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), brass);
        cap.position.set(0, 0.56, 0);
        well.add(cap);

        // Bare-copper gate-valve handwheels (allowed in Tier 3!)
        for (const side of [-1, 1]) {
            const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), darkSteel);
            stem.rotation.z = Math.PI * 0.5;
            stem.position.set(side * 0.11, 0.38, 0);
            well.add(stem);
            const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12), copper);
            wheel.rotation.y = Math.PI * 0.5;
            wheel.position.set(side * 0.175, 0.38, 0);
            well.add(wheel);
        }

        // Small white dial pressure gauge
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.018, 8), dialFace);
        dial.rotation.x = Math.PI * 0.5;
        dial.position.set(0, 0.48, 0.085);
        well.add(dial);

        if (hasReliefPuff) {
            const wp = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), steamMat);
            wp.position.set(-0.04, 0.72, 0.0);
            wp.visible = false;
            well.add(wp);
            wellPuffs.push(wp);
        }
    };

    buildWellhead(-0.92, 0.30, true);
    buildWellhead(-0.92, 1.24, false);
    buildWellhead(-0.34, 1.32, false);

    // Signature Larderello rectangular square expansion U-loops feeding the West turbine manifold
    const inletX = hallX - hallW * 0.5 - 0.04; // -0.10
    // Pipe 1 (Wellhead 1 -> square vertical U-loop -> turbine hall)
    addPipeSeg(THREE, body, [-0.92, 0.46, 0.30], [-0.92, 0.86, 0.30], 0.056, lagging, copper);
    addPipeSeg(THREE, body, [-0.92, 0.86, 0.30], [-0.52, 0.86, 0.30], 0.056, lagging, darkSteel);
    addPipeSeg(THREE, body, [-0.52, 0.86, 0.30], [-0.52, 0.46, 0.30], 0.056, lagging, copper);
    addPipeSeg(THREE, body, [-0.52, 0.46, 0.30], [inletX, 0.46, 0.30], 0.056, lagging, darkSteel);

    // Pipe 2 (Wellhead 2 -> square vertical U-loop -> collector -> hall)
    addPipeSeg(THREE, body, [-0.92, 0.46, 1.24], [-0.92, 0.74, 1.24], 0.052, lagging, copper);
    addPipeSeg(THREE, body, [-0.92, 0.74, 1.24], [-0.92, 0.74, 0.76], 0.052, lagging, darkSteel);
    addPipeSeg(THREE, body, [-0.92, 0.74, 0.76], [-0.46, 0.74, 0.76], 0.052, lagging, copper);
    addPipeSeg(THREE, body, [-0.46, 0.74, 0.76], [-0.46, 0.42, 0.76], 0.052, lagging, darkSteel);
    addPipeSeg(THREE, body, [-0.46, 0.42, 0.76], [inletX, 0.42, 0.76], 0.052, lagging, copper);

    // Pipe 3 (Wellhead 3 -> square side loop -> hall)
    addPipeSeg(THREE, body, [-0.34, 0.44, 1.32], [-0.34, 0.64, 1.32], 0.048, lagging, copper);
    addPipeSeg(THREE, body, [-0.34, 0.64, 1.32], [-0.34, 0.64, 1.02], 0.048, lagging, darkSteel);
    addPipeSeg(THREE, body, [-0.34, 0.64, 1.02], [inletX, 0.64, 1.02], 0.048, lagging, copper);

    addSupportPost(THREE, body, -0.52, 0.30, 0.44, darkSteel);
    addSupportPost(THREE, body, -0.68, 0.76, 0.72, darkSteel);

    // --- 5. Build Scaffold, Damage Scorches & Rubble (3x3 footprint) ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 1.85, 2520);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.56, 1.25, 0.72, 0.28, false],
        [-0.58, 0.22, 0.74, 0.30, false],
        [-0.42, 0.22, -0.28, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2521);
    rubble.scale.set(0.88, 0.80, Math.min(0.86, (fullD - 0.14) / fullD));
    root.add(rubble);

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
                        const phase = t * Math.PI * 2;
                        const hideSteam = mode === "unpowered" || mode === "critical" || (anim === "build" && t < 0.86);

                        for (let ti = 0; ti < towerPlumes.length; ti++) {
                            const puffs = towerPlumes[ti];
                            for (let p = 0; p < puffs.length; p++) {
                                const item = puffs[p];
                                item.mesh.visible = !hideSteam;
                                if (!hideSteam) {
                                    const cycle = ((t + p / puffs.length + ti * 0.3) % 1.0);
                                    const boost = mode === "active" ? 1.22 : 1.0;
                                    item.mesh.position.y = item.baseY + cycle * (mode === "active" ? 0.56 : 0.38);
                                    const sc = item.baseScale * boost * (0.72 + Math.sin(cycle * Math.PI) * 0.48);
                                    item.mesh.scale.set(sc, sc * 0.9, sc);
                                }
                            }
                        }

                        for (const wp of wellPuffs) {
                            wp.visible = mode === "active" && !hideSteam && f % 2 === 0;
                            if (wp.visible) {
                                wp.position.y = 0.72 + Math.sin(phase) * 0.06;
                            }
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
