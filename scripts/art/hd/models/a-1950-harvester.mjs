/**
 * Faction A 1950s UNCC Armoured Harvester (GA-V02, sprite id `a-1950-harvester`, like `harvester`).
 * Story panel 2.2 / 1947-1956 mining crawlers with tank armour:
 * - Broad-shouldered tracked crawler with wide dual treads, heavy riveted olive-drab
 *   armoured side track skirts, and sloped upper shoulder bevels.
 * - Low armoured forward cab with recessed slit visors, twin vertical exhaust stacks,
 *   whip aerial, and UN pale-blue team-marked cab trim band & flank stripes.
 * - Heavy articulated front toothed mining scoop with rotating toothed breaker bar and
 *   GT09 pale-blue Cherenkovite crystal dust sparks during `harvest`.
 * - Twin side-by-side heavy lidded steel rear ore bins (`cargo` layer cols 0..3):
 *   hinged blast lids crack open progressively as vivid GT09 blue (#0E94F5/#1CA8FF/#4CB8FF,
 *   rich violet-blue #7B61FF accent) Cherenkovite glow & crystals leak at the seams — NEVER green!
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const oliveMain = materials.createArmorMaterial("#63694D", { seed: 1701, seamCount: 4, rivetDensity: 1.0, wear: 0.48 });
    const oliveLight = materials.createArmorMaterial("#767D5D", { seed: 1702, seamCount: 3, rivetDensity: 0.8, wear: 0.40 });
    const oliveDark = materials.createArmorMaterial("#464B37", { seed: 1703, seamCount: 3, rivetDensity: 0.7, wear: 0.56 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1704, seamCount: 1, rivetDensity: 0.2, wear: 0.28 });
    const steelMid = materials.createMetalMaterial("#565D56", { seed: 1705, roughness: 0.48, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#282D31", { seed: 1706, roughness: 0.58, metalness: 0.70 });
    const binSteel = materials.createArmorMaterial("#4B514B", { seed: 1707, seamCount: 3, rivetDensity: 0.9, wear: 0.54 });
    const hazardYellow = materials.createArmorMaterial("#CFA02E", { seed: 1708, seamCount: 2, rivetDensity: 0.1, wear: 0.52 });
    const visorGlass = new THREE.MeshStandardMaterial({ color: "#365061", roughness: 0.18, metalness: 0.55 });

    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.4);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    // GT09 Blue Cherenkovite materials (strictly blue, NEVER green!)
    const cherenkSeamLow = new THREE.MeshStandardMaterial({
        color: "#0E74C8",
        emissive: "#0E94F5",
        emissiveIntensity: 0.65,
        roughness: 0.30,
        metalness: 0.10
    });
    const cherenkMid = new THREE.MeshStandardMaterial({
        color: "#1CA8FF",
        emissive: "#1CA8FF",
        emissiveIntensity: 1.05,
        roughness: 0.22,
        metalness: 0.10,
        flatShading: true
    });
    const cherenkBright = new THREE.MeshStandardMaterial({
        color: "#7AD2FF",
        emissive: "#4CB8FF",
        emissiveIntensity: 1.45,
        roughness: 0.16,
        metalness: 0.08,
        flatShading: true
    });
    const cherenkRich = new THREE.MeshStandardMaterial({
        color: "#6B5CE7",
        emissive: "#7B61FF",
        emissiveIntensity: 1.10,
        roughness: 0.20,
        metalness: 0.12,
        flatShading: true
    });

    const root = new THREE.Group();

    // ==========================================================
    // HULL LAYER
    // ==========================================================
    const hull = new THREE.Group();
    root.add(hull);

    // --- Broad Dual Tracks & Thick Broad-Shouldered Side Armour Skirts ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.38;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 4.46), treadMatA);
        upper.position.set(tx, 0.94, 0.12);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 3.84), treadMatA);
        lower.position.set(tx, 0.08, 0.12);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.62, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.51, 0.12 + endZ * 2.12);
            hull.add(sprocket);
            treadMeshes.push(sprocket);
        }

        // 6 heavy road wheels visible under the lower skirt lip
        for (let i = 0; i < 6; i++) {
            const wz = -1.48 + i * 0.64;
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.52, 10), oliveDark);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.36, wz);
            hull.add(rw);
        }

        // Thick riveted side armour skirt plate (signature mining-tank flank)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 4.38), oliveMain);
        skirt.position.set(side * 1.72, 0.72, 0.12);
        hull.add(skirt);

        // Angled broad-shouldered upper fender bevel
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 4.72), oliveLight);
        shoulder.position.set(side * 1.44, 1.12, 0.12);
        shoulder.rotation.z = side * -0.14;
        hull.add(shoulder);

        // Targeted UN pale-blue team stripe along outer shoulder flank
        const flankTeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 1.46), unBlue);
        flankTeam.position.set(side * 1.85, 0.80, -0.82);
        markTeam(flankTeam);
        hull.add(flankTeam);

        // Rear mudguard & hazard strip corner
        const mudRear = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.30, 0.10), hazardYellow);
        mudRear.position.set(tx, 0.90, 2.52);
        mudRear.rotation.x = -0.32;
        hull.add(mudRear);
    }

    // --- Core Heavy Lower Hull Chassis ---
    const chassisCore = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.72, 4.62), oliveDark);
    chassisCore.position.set(0, 0.68, 0.12);
    hull.add(chassisCore);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.36, 4.44), oliveMain);
    upperDeck.position.set(0, 1.14, 0.10);
    hull.add(upperDeck);

    // Sloped armoured front glacis (-Z) with tow shackles & hooded twin headlamps
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.30, 1.06), oliveLight);
    glacis.position.set(0, 1.04, -1.98);
    glacis.rotation.x = 0.48;
    hull.add(glacis);

    for (const sx of [-0.94, 0.94]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.22), oliveDark);
        bezel.position.set(sx, 1.24, -2.02);
        hull.add(bezel);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.24, -2.04);
        hull.add(lamp);
    }

    // --- Broad-Shouldered Armoured Forward Cab ---
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.68, 1.54), oliveMain);
    cabBody.position.set(0, 1.62, -1.04);
    hull.add(cabBody);

    // Sloped cheek plates flanking cab front
    for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.64, 1.38), oliveDark);
        cheek.position.set(side * 1.16, 1.58, -1.04);
        cheek.rotation.z = side * -0.18;
        hull.add(cheek);
    }

    // Recessed armoured slit visors with dark steel framing bars
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.26, 0.12), darkSteel);
    visorFrame.position.set(0, 1.72, -1.80);
    hull.add(visorFrame);
    for (const vx of [-0.50, 0.0, 0.50]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.06), visorGlass);
        pane.position.set(vx, 1.72, -1.84);
        hull.add(pane);
    }

    // Cab roof slab + hollow UN pale-blue team-marked perimeter collar trim (never full slab)
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.12, 1.44), oliveLight);
    cabRoof.position.set(0, 2.00, -1.04);
    hull.add(cabRoof);
    for (const sz of [-1, 1]) {
        const trimX = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.09, 0.14), unBlue);
        trimX.position.set(0, 2.07, -1.04 + sz * 0.66);
        markTeam(trimX);
        hull.add(trimX);
    }
    for (const sx of [-1, 1]) {
        const trimZ = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.18), unBlue);
        trimZ.position.set(sx * 0.97, 2.07, -1.04);
        markTeam(trimZ);
        hull.add(trimZ);
    }

    // Commander hatch, amber mining beacon & whip aerial on cab roof
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.12, 10), oliveDark);
    hatch.position.set(-0.36, 2.10, -1.04);
    hull.add(hatch);
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.08, 8), darkSteel);
    beaconBase.position.set(0.56, 2.09, -0.82);
    hull.add(beaconBase);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), beaconAmber);
    beacon.position.set(0.56, 2.18, -0.82);
    hull.add(beacon);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.024, 0.72, 6), darkSteel);
    aerial.position.set(0.76, 2.38, -0.62);
    aerial.rotation.x = 0.22;
    hull.add(aerial);

    // Twin vertical armoured exhaust stacks behind cab
    for (const side of [-1, 1]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 1.06, 8), darkSteel);
        pipe.position.set(side * 1.24, 1.72, -0.14);
        hull.add(pipe);
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.56, 8), steelMid);
        shield.position.set(side * 1.24, 1.62, -0.14);
        hull.add(shield);
    }

    // --- Rear Twin-Bin Steel Hopper Housing Base (lids & blue crystal glow live in cargo layer) ---
    const binBaseY = 1.32;
    const binZ = 1.32;
    const binLen = 2.48;
    const binH = 0.66;
    const binW = 1.14;

    // Outer thick riveted containment cradle around twin bins
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.58, binH, 0.20), binSteel);
    backWall.position.set(0, binBaseY + binH * 0.5, binZ + binLen * 0.5 - 0.10);
    hull.add(backWall);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(2.58, binH, 0.20), binSteel);
    frontWall.position.set(0, binBaseY + binH * 0.5, binZ - binLen * 0.5 + 0.10);
    hull.add(frontWall);
    const centerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.18, binH, binLen), darkSteel);
    centerSpine.position.set(0, binBaseY + binH * 0.5, binZ);
    hull.add(centerSpine);

    for (const side of [-1, 1]) {
        const outerWall = new THREE.Mesh(new THREE.BoxGeometry(0.20, binH, binLen), binSteel);
        outerWall.position.set(side * 1.22, binBaseY + binH * 0.5, binZ);
        hull.add(outerWall);

        // External vertical armour stiffener ribs on bin walls
        for (const rz of [0.56, 1.32, 2.08]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, binH + 0.04, 0.12), oliveDark);
            rib.position.set(side * 1.34, binBaseY + binH * 0.5, rz);
            hull.add(rib);
        }

        // Tail lamps on rear bulkhead
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), taillightMat);
        tail.position.set(side * 0.90, 1.48, binZ + binLen * 0.5 + 0.02);
        hull.add(tail);
    }

    // Rear heavy tow bumper
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.24, 0.26), darkSteel);
    rearBumper.position.set(0, 0.86, 2.58);
    hull.add(rearBumper);

    // --- Heavy Front Toothed Scoop & Breaker Bar (-Z) ---
    const scoopPivot = new THREE.Group();
    scoopPivot.position.set(0, 0.62, -2.06);
    hull.add(scoopPivot);

    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.06), oliveDark);
        arm.position.set(side * 1.16, -0.06, -0.34);
        arm.rotation.x = 0.22;
        scoopPivot.add(arm);

        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.64, 8), darkSteel);
        cyl.rotation.x = Math.PI / 2 - 0.36;
        cyl.position.set(side * 1.08, 0.26, -0.18);
        scoopPivot.add(cyl);

        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.48, 8), steelMid);
        rod.rotation.x = Math.PI / 2 - 0.36;
        rod.position.set(side * 1.08, 0.12, -0.44);
        scoopPivot.add(rod);
    }

    // Wide cast-steel armoured mining scoop shell
    const scoopFloor = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 0.84), darkSteel);
    scoopFloor.position.set(0, -0.32, -0.62);
    scoopFloor.rotation.x = 0.16;
    scoopPivot.add(scoopFloor);
    const scoopLip = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.10, 0.22), hazardYellow);
    scoopLip.position.set(0, -0.22, -0.96);
    scoopPivot.add(scoopLip);

    for (const side of [-1, 1]) {
        const jawCheek = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.88), oliveMain);
        jawCheek.position.set(side * 1.14, -0.10, -0.58);
        scoopPivot.add(jawCheek);
    }

    // 7 chunky steel excavator teeth jutting forward
    for (let i = 0; i < 7; i++) {
        const tx = -0.96 + i * 0.32;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.38, 4), steelMid);
        tooth.rotation.x = -Math.PI / 2;
        tooth.rotation.z = Math.PI / 4;
        tooth.position.set(tx, -0.34, -1.10);
        scoopPivot.add(tooth);
    }

    // Rotating internal toothed breaker drum
    const breakerPivot = new THREE.Group();
    breakerPivot.position.set(0, -0.02, -0.62);
    scoopPivot.add(breakerPivot);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.12, 10), darkSteel);
    shaft.rotation.z = Math.PI / 2;
    breakerPivot.add(shaft);
    for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.10, 0.08), steelMid);
        bar.position.set(0, Math.sin(ang) * 0.21, Math.cos(ang) * 0.21);
        bar.rotation.x = ang;
        breakerPivot.add(bar);
    }

    // GT09 pale-blue Cherenkovite crystal dust sparks around scoop during harvest cols 2..5
    const sparkFrames = [];
    const sparkLayouts = [
        [[-0.72, -0.18, -1.04, 0.12], [0.42, 0.08, -0.98, 0.10], [-0.14, 0.18, -0.84, 0.10], [0.80, -0.22, -1.00, 0.08]],
        [[-0.86, 0.02, -0.98, 0.10], [0.16, 0.22, -0.92, 0.12], [-0.30, -0.20, -1.08, 0.09], [0.68, 0.10, -0.82, 0.09]],
        [[-0.44, 0.16, -0.94, 0.12], [0.58, -0.16, -1.06, 0.10], [-0.88, -0.18, -0.96, 0.09], [0.06, 0.06, -1.02, 0.08]],
        [[-0.64, 0.10, -0.84, 0.09], [0.36, 0.16, -0.98, 0.11], [-0.12, -0.14, -1.08, 0.12], [0.82, -0.02, -0.90, 0.09]]
    ];
    for (let s = 0; s < sparkLayouts.length; s++) {
        const sGroup = new THREE.Group();
        sGroup.visible = false;
        scoopPivot.add(sGroup);
        for (let k = 0; k < sparkLayouts[s].length; k++) {
            const [sx, sy, sz, sr] = sparkLayouts[s][k];
            const mat = k % 3 === 0 ? cherenkBright : (k % 3 === 1 ? cherenkMid : cherenkRich);
            const sp = new THREE.Mesh(new THREE.OctahedronGeometry(sr, 0), mat);
            sp.position.set(sx, sy, sz);
            sp.rotation.set(s * 0.7 + k, k * 0.9, s * 0.4);
            sGroup.add(sp);
        }
        sparkFrames.push(sGroup);
    }

    // ==========================================================
    // CARGO LAYER (twin lidded bins cracking open with GT09 blue glow)
    // ==========================================================
    const cargo = new THREE.Group();
    root.add(cargo);

    const cargoStages = [];
    const buildBinStage = (lidAngle, glowMat, showCrystals, crystalCount) => {
        const st = new THREE.Group();
        cargo.add(st);
        cargoStages.push(st);

        for (const side of [-1, 1]) {
            const bx = side * 0.62;

            // Blue glowing inner bed & seam glow strip leaking directly beneath the hinged steel lid
            const glowBed = new THREE.Mesh(new THREE.BoxGeometry(binW - 0.14, 0.14, binLen - 0.34), glowMat);
            glowBed.position.set(bx, binBaseY + binH - 0.03, binZ);
            st.add(glowBed);

            // Narrow outer luminous seam strips reading clearly from the 50-deg camera
            const seamOuter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, binLen - 0.36), glowMat);
            seamOuter.position.set(bx + side * (binW * 0.5 - 0.06), binBaseY + binH + 0.02, binZ);
            st.add(seamOuter);
            const seamRear = new THREE.Mesh(new THREE.BoxGeometry(binW - 0.16, 0.08, 0.08), glowMat);
            seamRear.position.set(bx, binBaseY + binH + 0.02, binZ + binLen * 0.5 - 0.16);
            st.add(seamRear);

            if (showCrystals) {
                for (let c = 0; c < crystalCount; c++) {
                    const cz = binZ - 0.78 + (c / Math.max(1, crystalCount - 1)) * 1.56;
                    const cx = bx + (c % 2 === 0 ? -0.14 : 0.18) * side;
                    const ch = 0.24 + (c % 3) * 0.10;
                    const spire = new THREE.Mesh(
                        new THREE.ConeGeometry(0.14, ch, 5),
                        c % 3 === 0 ? cherenkBright : (c % 3 === 1 ? cherenkMid : cherenkRich)
                    );
                    spire.position.set(cx, binBaseY + binH + ch * 0.32, cz);
                    spire.rotation.set((c % 2 === 0 ? 1 : -1) * 0.18, c * 0.8, side * 0.16);
                    st.add(spire);
                }
            }

            // Heavy hinged riveted steel lid mounted along the center spine edge
            const lidPivot = new THREE.Group();
            lidPivot.position.set(side * 0.08, binBaseY + binH + 0.03, binZ);
            lidPivot.rotation.z = side * lidAngle; // opens upward away from outer rim!
            st.add(lidPivot);

            const lidPlate = new THREE.Mesh(new THREE.BoxGeometry(binW - 0.04, 0.12, binLen - 0.12), oliveMain);
            lidPlate.position.set(side * ((binW - 0.04) * 0.5), 0.06, 0);
            lidPivot.add(lidPlate);

            // Riveted lid cross ribs + latch handle bar
            for (const rz of [-0.72, 0, 0.72]) {
                const rib = new THREE.Mesh(new THREE.BoxGeometry(binW - 0.10, 0.05, 0.10), oliveDark);
                rib.position.set(side * ((binW - 0.04) * 0.5), 0.135, rz);
                lidPivot.add(rib);
            }
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 0.62), darkSteel);
            handle.position.set(side * (binW - 0.22), 0.14, 0);
            lidPivot.add(handle);
        }
    };

    // Stage 0: Lids shut tight, faint GT09 blue glow at seams
    buildBinStage(0.02, cherenkSeamLow, false, 0);
    // Stage 1: Lids cracked slightly, brighter blue glow + small crystal glint
    buildBinStage(0.18, cherenkMid, true, 2);
    // Stage 2: Lids raised ~18 deg, vivid pale-blue seam glow & crystals (default idle/move/fire)
    buildBinStage(0.32, cherenkBright, true, 4);
    // Stage 3: Lids propped wide, brimming pale-blue + violet-blue Cherenkovite load
    buildBinStage(0.48, cherenkBright, true, 6);

    return {
        root,
        layers: { hull, cargo },
        markers: {
            muzzles: [new THREE.Vector3(0, 0.56, -3.10)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 1 ? treadMatB : treadMatA;
                for (const m of treadMeshes) m.material = mat;

                const isHarvest = colIdx >= 2;
                if (isHarvest) {
                    const hStep = colIdx - 2; // 0..3
                    breakerPivot.rotation.x = hStep * (Math.PI / 2);
                    scoopPivot.rotation.x = Math.sin((hStep / 4) * Math.PI * 2) * 0.08 - 0.05;
                    for (let i = 0; i < sparkFrames.length; i++) {
                        sparkFrames[i].visible = (i === hStep);
                    }
                } else {
                    breakerPivot.rotation.x = 0;
                    scoopPivot.rotation.x = 0;
                    for (const sg of sparkFrames) sg.visible = false;
                }
            } else if (layerName === "cargo") {
                const stageIdx = Math.max(0, Math.min(cargoStages.length - 1, colIdx));
                for (let i = 0; i < cargoStages.length; i++) {
                    cargoStages[i].visible = (i === stageIdx);
                }
            }
        }
    };
}
