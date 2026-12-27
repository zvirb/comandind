/**
 * Faction B 1950s NALF Fast Harvester (GB-V02, sprite id `b-1950-harvester`, like `harvester`).
 * Period look (1947-1956 desert trucks & farm combine loaders):
 * - Completely distinct silhouette vs UNCC broad-shouldered tracked mining crawler:
 *   low, sleek six-wheeled desert truck with rounded 1950s teardrop engine nose,
 *   open side cooling louvers, spare jerrycan & exhaust stack, and crimson/terracotta
 *   targeted team-marked cab trim & door stripes.
 * - Light front agricultural loader / rotary gathering tine reel (`-Z`) with GT09
 *   pale-blue Cherenkovite dust sparks across 4 harvest frames.
 * - Rear slatted dump bed draped with a weathered canvas tarpaulin (`cargo` layer
 *   cols 0..3): tarp bulges upward progressively as vivid GT09 blue (#0E94F5/#1CA8FF/
 *   #4CB8FF, rich #7B61FF accent) light and crystal tips leak out beneath the hem edges!
 *   Strictly ZERO green anywhere.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandMain = materials.createArmorMaterial("#B89F72", { seed: 1741, seamCount: 3, rivetDensity: 0.45, wear: 0.50 });
    const sandLight = materials.createArmorMaterial("#CBB489", { seed: 1742, seamCount: 2, rivetDensity: 0.30, wear: 0.42 });
    const sandDark = materials.createArmorMaterial("#8C734B", { seed: 1743, seamCount: 2, rivetDensity: 0.40, wear: 0.56 });
    const tarpMat = materials.createArmorMaterial("#7D7452", { seed: 1744, seamCount: 3, rivetDensity: 0.0, wear: 0.62 });
    const tarpHi = materials.createArmorMaterial("#938862", { seed: 1745, seamCount: 2, rivetDensity: 0.0, wear: 0.55 });
    const timber = materials.createArmorMaterial("#735334", { seed: 1746, seamCount: 3, rivetDensity: 0.08, wear: 0.58 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2A", { seed: 1747, seamCount: 1, rivetDensity: 0.12, wear: 0.38 });
    const darkSteel = materials.createMetalMaterial("#2C2E30", { seed: 1748, roughness: 0.60, metalness: 0.62 });
    const ironMid = materials.createMetalMaterial("#56534C", { seed: 1749, roughness: 0.52, metalness: 0.66 });
    const ropeMat = materials.createArmorMaterial("#BFA775", { seed: 1750, seamCount: 1, rivetDensity: 0.0 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#344C5C", roughness: 0.18, metalness: 0.50 });

    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.5);
    const taillightMat = materials.createEmissiveMaterial("#E03824", 1.05);
    const beaconAmber = materials.createEmissiveMaterial("#FFB038", 1.35);

    const treadMatA = materials.createTreadMaterial(0.0, "#242423");
    const treadMatB = materials.createTreadMaterial(0.5, "#242423");

    // GT09 Blue Cherenkovite materials (strictly blue, NEVER green!)
    const cherenkLow = new THREE.MeshStandardMaterial({
        color: "#0E74C8",
        emissive: "#0E94F5",
        emissiveIntensity: 0.68,
        roughness: 0.28,
        metalness: 0.10
    });
    const cherenkMid = new THREE.MeshStandardMaterial({
        color: "#1CA8FF",
        emissive: "#1CA8FF",
        emissiveIntensity: 1.10,
        roughness: 0.22,
        metalness: 0.10,
        flatShading: true
    });
    const cherenkBright = new THREE.MeshStandardMaterial({
        color: "#7AD2FF",
        emissive: "#4CB8FF",
        emissiveIntensity: 1.50,
        roughness: 0.16,
        metalness: 0.08,
        flatShading: true
    });
    const cherenkRich = new THREE.MeshStandardMaterial({
        color: "#6B5CE7",
        emissive: "#7B61FF",
        emissiveIntensity: 1.12,
        roughness: 0.20,
        metalness: 0.12,
        flatShading: true
    });

    const root = new THREE.Group();

    // ==========================================================
    // HULL LAYER (low 6-wheel desert truck + teardrop nose + farm reel)
    // ==========================================================
    const hull = new THREE.Group();
    root.add(hull);

    // Narrow low-slung desert chassis rail frame
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.34, 4.44), darkSteel);
    chassis.position.set(0, 0.56, 0.12);
    hull.add(chassis);

    // 6 Oversized knobby desert balloon tyres across 3 axles
    const axleZs = [-1.28, 0.56, 1.88];
    const tireMeshes = [];
    const wheelGroups = [];
    for (const az of axleZs) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.52, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.48, az);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * 1.24, 0.50, az);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.46, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            tireMeshes.push(tire);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.49, 10), sandDark);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.54, 6), ironMid);
            hub.rotation.z = Math.PI / 2;
            wg.add(hub);
        }
    }

    // Flared curved fenders over front & rear wheels
    for (const side of [-1, 1]) {
        const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 1.18), sandMain);
        fFender.position.set(side * 1.24, 1.06, -1.28);
        hull.add(fFender);
        const rFender = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 2.38), sandDark);
        rFender.position.set(side * 1.24, 1.04, 1.22);
        hull.add(rFender);
    }

    // --- Streamlined 1950s Teardrop Engine Nose & Open Side Cooling Louvers (-Z) ---
    const hoodMain = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 1.38), sandMain);
    hoodMain.position.set(0, 1.04, -1.28);
    hull.add(hoodMain);

    // Tapered rounded teardrop nose cap projecting smoothly forward
    const noseSphere = new THREE.Mesh(new THREE.SphereGeometry(0.70, 14, 10), sandLight);
    noseSphere.scale.set(1.0, 0.44, 1.18);
    noseSphere.position.set(0, 1.08, -1.84);
    hull.add(noseSphere);

    const grilleBand = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.14), darkSteel);
    grilleBand.position.set(0, 0.90, -2.42);
    hull.add(grilleBand);
    for (const gy of [0.84, 0.90, 0.96]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.025, 0.16), sandLight);
        slat.position.set(0, gy, -2.44);
        hull.add(slat);
    }

    // Open side cooling louvers cut visually along both engine bonnet flanks
    for (const side of [-1, 1]) {
        const louverRecess = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.88), darkSteel);
        louverRecess.position.set(side * 0.71, 1.06, -1.28);
        hull.add(louverRecess);
        for (let i = 0; i < 6; i++) {
            const vane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.09), sandLight);
            vane.position.set(side * 0.73, 1.06, -1.62 + i * 0.135);
            vane.rotation.y = side * 0.28;
            hull.add(vane);
        }

        // Round fender-mounted headlamps
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.22, 10), sandDark);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 0.98, 1.08, -1.82);
        hull.add(pod);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 10), headlampMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.98, 1.08, -1.94);
        hull.add(lens);
    }

    // --- Low Rounded 1950s Desert Truck Cab ---
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.62, 1.12), sandMain);
    cabBody.position.set(0, 1.48, -0.34);
    hull.add(cabBody);

    // Split angled windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.26, 0.08), glassMat);
    windshield.position.set(0, 1.56, -0.90);
    windshield.rotation.x = 0.16;
    hull.add(windshield);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.10), sandDark);
    pillar.position.set(0, 1.56, -0.91);
    hull.add(pillar);

    // Rounded cab roof + hollow crimson team trim edge strips (never whole roof!)
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.10, 1.06), sandLight);
    cabRoof.position.set(0, 1.82, -0.32);
    hull.add(cabRoof);
    for (const sz of [-1, 1]) {
        const edgeX = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.12), crimson);
        edgeX.position.set(0, 1.88, -0.32 + sz * 0.48);
        markTeam(edgeX);
        hull.add(edgeX);
    }
    for (const sx of [-1, 1]) {
        const edgeZ = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.84), crimson);
        edgeZ.position.set(sx * 0.80, 1.88, -0.32);
        markTeam(edgeZ);
        hull.add(edgeZ);

        // Targeted side door stripe
        const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.84), crimson);
        doorStripe.position.set(sx * 0.90, 1.38, -0.34);
        markTeam(doorStripe);
        hull.add(doorStripe);
    }

    // Small amber beacon + spare diesel exhaust pipe behind cab
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), beaconAmber);
    beacon.position.set(0.42, 1.94, -0.26);
    hull.add(beacon);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.92, 8), darkSteel);
    exhaust.position.set(-0.96, 1.50, 0.24);
    hull.add(exhaust);

    // Side jerrycan strapped to starboard running step
    const jerry = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.28), sandDark);
    jerry.position.set(1.06, 0.88, -0.34);
    hull.add(jerry);

    // --- Rear Wooden & Steel Slatted Dump Bed Base (tarpaulin & blue glow live in cargo) ---
    const bedZ = 1.38;
    const bedW = 2.08;
    const bedLen = 2.18;
    const bedFloorY = 1.06;

    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.12, bedLen), darkSteel);
    bedFloor.position.set(0, bedFloorY, bedZ);
    hull.add(bedFloor);

    // Low slatted timber side stake rails (allowing blue glow right over the bed rim!)
    for (const side of [-1, 1]) {
        const railLow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, bedLen), timber);
        railLow.position.set(side * (bedW * 0.5 - 0.06), bedFloorY + 0.16, bedZ);
        hull.add(railLow);
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, bedLen), timber);
        railTop.position.set(side * (bedW * 0.5 - 0.06), bedFloorY + 0.38, bedZ);
        hull.add(railTop);
        for (const sz of [0.42, 1.06, 1.70, 2.34]) {
            const stake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.08), ironMid);
            stake.position.set(side * (bedW * 0.5 - 0.06), bedFloorY + 0.26, sz);
            hull.add(stake);
        }
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.36, 0.12), timber);
    tailgate.position.set(0, bedFloorY + 0.24, bedZ + bedLen * 0.5 - 0.06);
    hull.add(tailgate);
    const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.20, 0.08, 0.04), crimson);
    tailStripe.position.set(0, bedFloorY + 0.30, bedZ + bedLen * 0.5 + 0.02);
    markTeam(tailStripe);
    hull.add(tailStripe);
    for (const sx of [-0.78, 0.78]) {
        const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.06), taillightMat);
        tLamp.position.set(sx, bedFloorY + 0.12, bedZ + bedLen * 0.5 + 0.02);
        hull.add(tLamp);
    }

    // --- Light Front Agricultural Loader & Rotary Gathering Reel (-Z) ---
    const loaderPivot = new THREE.Group();
    loaderPivot.position.set(0, 0.62, -1.96);
    hull.add(loaderPivot);

    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.96), sandDark);
        arm.position.set(side * 0.98, -0.06, -0.44);
        arm.rotation.x = 0.20;
        loaderPivot.add(arm);
    }

    // Thin curved gathering apron plate
    const pan = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 0.54), ironMid);
    pan.position.set(0, -0.26, -0.78);
    pan.rotation.x = 0.16;
    loaderPivot.add(pan);

    // Lightweight rotating farm-combine tine reel
    const reelPivot = new THREE.Group();
    reelPivot.position.set(0, -0.02, -0.84);
    loaderPivot.add(reelPivot);

    const reelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.98, 8), darkSteel);
    reelShaft.rotation.z = Math.PI / 2;
    reelPivot.add(reelShaft);
    for (const sx of [-0.90, 0, 0.90]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 10), sandLight);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx, 0, 0);
        reelPivot.add(wheel);
    }
    for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2;
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.045, 0.045), ironMid);
        slat.position.set(0, Math.sin(ang) * 0.24, Math.cos(ang) * 0.24);
        reelPivot.add(slat);
    }

    // GT09 pale-blue Cherenkovite crystal dust sparks around tine reel during harvest
    const sparkFrames = [];
    const sparkLayouts = [
        [[-0.64, -0.10, -0.98, 0.11], [0.36, 0.12, -0.94, 0.10], [-0.10, 0.18, -0.86, 0.09], [0.74, -0.12, -0.96, 0.08]],
        [[-0.78, 0.04, -0.94, 0.10], [0.16, 0.20, -0.90, 0.11], [-0.26, -0.16, -1.04, 0.09], [0.60, 0.12, -0.84, 0.08]],
        [[-0.40, 0.16, -0.92, 0.11], [0.52, -0.12, -1.02, 0.09], [-0.74, -0.16, -0.92, 0.08], [0.06, 0.04, -1.00, 0.09]],
        [[-0.58, 0.08, -0.86, 0.09], [0.30, 0.14, -0.94, 0.10], [-0.12, -0.12, -1.04, 0.11], [0.74, -0.02, -0.88, 0.08]]
    ];
    for (let s = 0; s < sparkLayouts.length; s++) {
        const sGroup = new THREE.Group();
        sGroup.visible = false;
        loaderPivot.add(sGroup);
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
    // CARGO LAYER (tarpaulin draped over bin with blue glow leaking under edge!)
    // ==========================================================
    const cargo = new THREE.Group();
    root.add(cargo);

    const cargoStages = [];
    const buildTarpStage = (bulgeH, tarpLift, glowMat, showEdgeCrystals, crystalCount) => {
        const st = new THREE.Group();
        cargo.add(st);
        cargoStages.push(st);

        // Vivid GT09 blue glow slab sitting directly underneath the tarpaulin hem edge
        const glowPad = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.14, 0.12 + tarpLift * 0.65, bedLen - 0.14), glowMat);
        glowPad.position.set(0, bedFloorY + 0.44 + tarpLift * 0.30, bedZ);
        st.add(glowPad);

        // Bright edge-leak strips wrapping all sides right under the draped tarp lip
        for (const side of [-1, 1]) {
            const leak = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, bedLen - 0.18), glowMat);
            leak.position.set(side * (bedW * 0.5 - 0.04), bedFloorY + 0.47 + tarpLift * 0.32, bedZ);
            st.add(leak);
        }
        const leakRear = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.16, 0.10, 0.10), glowMat);
        leakRear.position.set(0, bedFloorY + 0.47 + tarpLift * 0.32, bedZ + bedLen * 0.5 - 0.04);
        st.add(leakRear);

        if (showEdgeCrystals) {
            for (let c = 0; c < crystalCount; c++) {
                const side = c % 2 === 0 ? -1 : 1;
                const cz = bedZ - 0.68 + (c / Math.max(1, crystalCount - 1)) * 1.48;
                const tip = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.11, 0),
                    c % 3 === 0 ? cherenkBright : (c % 3 === 1 ? cherenkMid : cherenkRich)
                );
                tip.position.set(side * (bedW * 0.5 + 0.02), bedFloorY + 0.49 + tarpLift * 0.38, cz);
                tip.rotation.set(0.4, c * 0.7, 0.3);
                st.add(tip);
            }
        }

        // Weathered canvas tarpaulin arched across hoop ribs & lifted over growing load
        const tarpBaseY = bedFloorY + 0.52 + tarpLift * 0.68;
        const tarpGeo = new THREE.CylinderGeometry(bedW * 0.54, bedW * 0.54, bedLen + 0.06, 16, 1, false, -Math.PI * 0.5, Math.PI);
        tarpGeo.rotateX(-Math.PI * 0.5);
        tarpGeo.scale(1.0, bulgeH, 1.0);
        const tarpMesh = new THREE.Mesh(tarpGeo, tarpMat);
        tarpMesh.position.set(0, tarpBaseY, bedZ);
        st.add(tarpMesh);

        // Lighter canvas tie-down straps / seams arched over the tarp
        for (const sz of [-0.62, 0, 0.62]) {
            const strap = new THREE.Mesh(
                new THREE.TorusGeometry(bedW * 0.545, 0.03, 6, 14, Math.PI),
                ropeMat
            );
            strap.scale.set(1.0, bulgeH, 1.0);
            strap.position.set(0, tarpBaseY, bedZ + sz);
            st.add(strap);
        }
        // Subtle highlighted center fold crease along tarp ridge
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, bedLen - 0.16), tarpHi);
        ridge.position.set(0, tarpBaseY + bedW * 0.54 * bulgeH, bedZ);
        st.add(ridge);
    };

    buildTarpStage(0.16, 0.00, cherenkLow, false, 0);
    buildTarpStage(0.28, 0.08, cherenkMid, true, 2);
    buildTarpStage(0.42, 0.16, cherenkBright, true, 4);
    buildTarpStage(0.56, 0.24, cherenkBright, true, 6);

    return {
        root,
        layers: { hull, cargo },
        markers: {
            muzzles: [new THREE.Vector3(0, 0.54, -2.96)]
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 1 ? treadMatB : treadMatA;
                for (const m of tireMeshes) m.material = mat;
                for (const wg of wheelGroups) {
                    wg.rotation.x = (colIdx % 2) * 0.45;
                }

                const isHarvest = colIdx >= 2;
                if (isHarvest) {
                    const hStep = colIdx - 2;
                    reelPivot.rotation.x = hStep * (Math.PI / 2);
                    loaderPivot.rotation.x = Math.sin((hStep / 4) * Math.PI * 2) * 0.07 - 0.04;
                    for (let i = 0; i < sparkFrames.length; i++) {
                        sparkFrames[i].visible = (i === hStep);
                    }
                } else {
                    reelPivot.rotation.x = 0;
                    loaderPivot.rotation.x = 0;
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
