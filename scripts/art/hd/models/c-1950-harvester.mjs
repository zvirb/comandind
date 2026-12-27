/**
 * Faction C 1950s GEC Sealed-Drum Harvester (GC-V02, sprite id `c-1950-harvester`, like `harvester`).
 * Real-world inspiration: Basel rotary kiln feeders and sealed chemical haulers (1947-1956):
 * - Narrow high-clearance raised-track alpine chemical tender (Q54, no legs) in slate-ivory
 *   over a Gotthard-granite lower tub (animated tread belt toggle on `move`).
 * - Forward glazed alpine operator cab with optical blue-grey glass, dark steel mullions,
 *   brass pressure gauges, headlamps, and hollow `markTeam` perimeter roof trim & flank stripe.
 * - Front counter-rotating stainless-and-brass enclosed rotary mineral jaws (`hull` cols 2..5
 *   counter-rotate jaws and pulse 4-frame GT09 blue Cherenkovite crystal sparks — NEVER green!).
 * - Rear twin pressurized horizontal stainless-and-brass rotary drums (`cargo` cols 0..3):
 *   armored side sight-windows and rear end-cap bulls-eyes brighten progressively from dim
 *   empty (`col 0`) to brilliant GT09 pale-blue / violet-blue full (`col 3`).
 * - Strictly NO bare copper (Tier 2).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2501, seamCount: 3, rivetDensity: 0.65, wear: 0.28 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2502, seamCount: 2, rivetDensity: 0.45, wear: 0.22 });
    const granite = materials.createArmorMaterial("#666C70", { seed: 2503, seamCount: 2, rivetDensity: 0.6, wear: 0.38 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2504, seamCount: 2, rivetDensity: 0.5, wear: 0.32 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2505, roughness: 0.26, metalness: 0.84 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2506, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2507, roughness: 0.32, metalness: 0.82 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.52 });
    const dialFace = new THREE.MeshStandardMaterial({ color: "#EAE4D3", roughness: 0.50, metalness: 0.0 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.55);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.4);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.0);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");

    // GT09 Blue Cherenkovite materials (strictly blue, NEVER green!)
    const sightOff = new THREE.MeshStandardMaterial({
        color: "#223442",
        emissive: "#0A3A66",
        emissiveIntensity: 0.15,
        roughness: 0.22,
        metalness: 0.28
    });
    const sightLow = new THREE.MeshStandardMaterial({
        color: "#0E74C8",
        emissive: "#0E94F5",
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.14
    });
    const sightMid = new THREE.MeshStandardMaterial({
        color: "#1CA8FF",
        emissive: "#1CA8FF",
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.10
    });
    const sightFull = new THREE.MeshStandardMaterial({
        color: "#8AD8FF",
        emissive: "#4CB8FF",
        emissiveIntensity: 1.85,
        roughness: 0.14,
        metalness: 0.08
    });
    const sightRich = new THREE.MeshStandardMaterial({
        color: "#6B5CE7",
        emissive: "#7B61FF",
        emissiveIntensity: 1.40,
        roughness: 0.16,
        metalness: 0.10
    });

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Narrow High-Clearance Raised Tracks (Q54, no legs!) ---
    const treadMeshes = [];
    for (const side of [-1, 1]) {
        const tx = side * 1.06;
        const tw = 0.30;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.11, 4.34), treadMatA);
        upper.position.set(tx, 0.88, 0.08);
        hull.add(upper);
        treadMeshes.push(upper);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.11, 3.74), treadMatA);
        lower.position.set(tx, 0.055, 0.08);
        hull.add(lower);
        treadMeshes.push(lower);

        for (const endZ of [-1, 1]) {
            const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, tw, 12), treadMatA);
            sprocket.rotation.z = Math.PI / 2;
            sprocket.position.set(tx, 0.47, 0.08 + endZ * 2.02);
            hull.add(sprocket);
            treadMeshes.push(sprocket);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, tw + 0.05, 8), granite);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(tx, 0.47, 0.08 + endZ * 2.02);
            hull.add(hub);
        }

        for (let i = -2; i <= 2; i++) {
            const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, tw + 0.02, 10), darkSteel);
            rw.rotation.z = Math.PI / 2;
            rw.position.set(tx, 0.30, 0.08 + i * 0.72);
            hull.add(rw);
        }

        // High-clearance raised suspension struts & rail
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 4.18), granite);
        beam.position.set(side * 1.00, 1.00, 0.08);
        hull.add(beam);

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 3.86), ivoryMain);
        skirt.position.set(side * 1.12, 1.14, 0.08);
        hull.add(skirt);

        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 1.48), ivoryHi);
        flankStripe.position.set(side * 1.19, 1.15, -0.34);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // --- High-Clearance Narrow Tender Chassis (Gotthard Granite) ---
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.48, 4.46), granite);
    tub.position.set(0, 0.88, 0.08);
    hull.add(tub);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 4.52), ivoryMain);
    deck.position.set(0, 1.18, 0.08);
    hull.add(deck);

    // Front headlamps & rear taillights
    for (const sx of [-0.72, 0.72]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, 1.14, -2.18);
        hull.add(lamp);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), taillightMat);
        tail.position.set(sx, 1.12, 2.34);
        hull.add(tail);
    }

    // --- Forward Glazed Alpine Operator Cab (-Z North) ---
    const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.48, 1.24), ivoryMain);
    cabBase.position.set(0, 1.48, -1.24);
    hull.add(cabBase);
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.46, 1.12), opticalGlass);
    cabGlass.position.set(0, 1.92, -1.20);
    hull.add(cabGlass);

    for (const sx of [-0.74, 0.0, 0.74]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.50, 0.09), darkSteel);
        post.position.set(sx, 1.92, -1.76);
        hull.add(post);
    }
    for (const sx of [-0.74, 0.74]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.50, 0.09), darkSteel);
        post.position.set(sx, 1.92, -0.64);
        hull.add(post);
    }

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.11, 1.28), slateRoof);
    cabRoof.position.set(0, 2.20, -1.20);
    hull.add(cabRoof);

    // Hollow perimeter team trim frame around cab roof (never a filled slab)
    for (const sz of [-1.79, -0.61]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.075, 0.11), ivoryHi);
        bar.position.set(0, 2.27, sz);
        markTeam(bar);
        hull.add(bar);
    }
    for (const sx of [-0.77, 0.77]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 1.24), ivoryHi);
        bar.position.set(sx, 2.27, -1.20);
        markTeam(bar);
        hull.add(bar);
    }

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.18, 10), beaconAmber);
    beacon.position.set(0.52, 2.34, -1.04);
    hull.add(beacon);

    // --- Overhead Stainless Feed Manifold & Rear Drum Cradle ---
    const feedDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.18, 10), stainless);
    feedDuct.rotation.x = Math.PI * 0.5;
    feedDuct.position.set(0, 1.48, -0.18);
    hull.add(feedDuct);
    for (const side of [-1, 1]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 8), stainless);
        pipe.position.set(side * 0.48, 1.48, -0.34);
        pipe.rotation.z = side * 0.58;
        hull.add(pipe);
        // Brass pressure gauge on side of drum cradle
        const gaugeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), brass);
        gaugeRim.rotation.z = Math.PI / 2;
        gaugeRim.position.set(side * 0.96, 1.48, -0.30);
        hull.add(gaugeRim);
        const gaugeFace = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10), dialFace);
        gaugeFace.rotation.z = Math.PI / 2;
        gaugeFace.position.set(side * 0.96, 1.48, -0.30);
        hull.add(gaugeFace);
    }

    // --- Front Counter-Rotating Stainless & Brass Rotary Mineral Jaws (-Z) ---
    const jawHoodPivot = new THREE.Group();
    jawHoodPivot.position.set(0, 0.90, -2.06);
    hull.add(jawHoodPivot);

    const hoodCap = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 0.84), ivoryMain);
    hoodCap.position.set(0, 0.24, -0.44);
    jawHoodPivot.add(hoodCap);
    for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.92), slateRoof);
        cheek.position.set(side * 0.86, -0.02, -0.46);
        jawHoodPivot.add(cheek);
        const brassBearing = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 10), brass);
        brassBearing.position.set(side * 0.44, 0.28, -0.58);
        jawHoodPivot.add(brassBearing);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.62), darkSteel);
        arm.position.set(side * 0.72, 0.0, -0.14);
        jawHoodPivot.add(arm);
    }

    // Counter-rotating mineral jaw drums
    const leftJaw = new THREE.Group();
    leftJaw.position.set(-0.44, -0.14, -0.68);
    jawHoodPivot.add(leftJaw);
    const rightJaw = new THREE.Group();
    rightJaw.position.set(0.44, -0.14, -0.68);
    jawHoodPivot.add(rightJaw);

    for (const jg of [leftJaw, rightJaw]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 10), stainless);
        jg.add(drum);
        for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI * 2;
            const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.12), brass);
            tooth.position.set(Math.cos(ang) * 0.30, 0, Math.sin(ang) * 0.30);
            tooth.rotation.y = -ang;
            jg.add(tooth);
        }
    }

    // 4-frame GT09 blue crystal spark clusters inside jaw mouth (NEVER green!)
    const sparkFrames = [];
    for (let f = 0; f < 4; f++) {
        const sg = new THREE.Group();
        sg.position.set(0, -0.22, -0.98);
        sg.visible = false;
        jawHoodPivot.add(sg);
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.20 + (f % 2) * 0.06, 0), sightFull);
        sg.add(core);
        for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2 + f * 0.72;
            const shard = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.10, 0),
                k % 2 === 0 ? sightMid : sightRich
            );
            shard.position.set(Math.cos(ang) * 0.36, Math.sin(ang) * 0.14, -0.06 - (k % 2) * 0.12);
            sg.add(shard);
        }
        sparkFrames.push(sg);
    }

    // Rear cradle saddle & hollow team arch framing the twin rotary drums
    for (const sz of [0.16, 1.98]) {
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.28, 0.18), granite);
        saddle.position.set(0, 1.38, sz);
        hull.add(saddle);
    }
    const rearArch = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.10, 0.12), ivoryHi);
    rearArch.position.set(0, 2.26, 1.98);
    markTeam(rearArch);
    hull.add(rearArch);
    for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.90, 0.12), slateRoof);
        post.position.set(side * 0.92, 1.82, 1.98);
        hull.add(post);
    }

    // ==========================================================
    // CARGO LAYER — Twin Pressurized Stainless-and-Brass Rotary Drums (stages 0..3)
    // ==========================================================
    const cargo = new THREE.Group();
    root.add(cargo);

    const cargoStages = [];
    function buildDrumStage(stageIdx, windowMat, endMat, bandMat, showRichGlow) {
        const st = new THREE.Group();
        st.visible = stageIdx === 2;
        cargo.add(st);
        cargoStages.push(st);

        const drumZ = 1.06;
        const drumLen = 2.08;
        const drumR = 0.44;
        const drumY = 1.76;

        for (const side of [-1, 1]) {
            const dx = side * 0.50;

            // Main horizontal pressurized stainless cylinder
            const body = new THREE.Mesh(new THREE.CylinderGeometry(drumR, drumR, drumLen, 16), stainless);
            body.rotation.x = Math.PI * 0.5;
            body.position.set(dx, drumY, drumZ);
            st.add(body);

            // Domed front/rear end caps
            for (const ez of [-1, 1]) {
                const cap = new THREE.Mesh(
                    new THREE.SphereGeometry(drumR, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
                    slateRoof
                );
                cap.rotation.x = ez === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
                cap.position.set(dx, drumY, drumZ + ez * (drumLen * 0.5));
                st.add(cap);
            }

            // Heavy bolted brass flange hoops along drum barrel
            for (const rz of [-0.90, -0.30, 0.30, 0.90]) {
                const hoop = new THREE.Mesh(new THREE.TorusGeometry(drumR + 0.025, 0.042, 6, 16), brass);
                hoop.position.set(dx, drumY, drumZ + rz);
                st.add(hoop);
            }

            // Armored top & outer longitudinal sight-glass windows glowing GT09 blue!
            const sideSlot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 1.38), windowMat);
            sideSlot.position.set(dx + side * (drumR + 0.01), drumY + 0.06, drumZ);
            st.add(sideSlot);
            const topSlot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 1.36), bandMat);
            topSlot.position.set(dx, drumY + drumR + 0.01, drumZ);
            st.add(topSlot);

            // Brass window bezel rails around outer sight slot
            for (const dy of [-0.14, 0.14]) {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 1.46), darkSteel);
                rail.position.set(dx + side * (drumR + 0.01), drumY + 0.06 + dy, drumZ);
                st.add(rail);
            }

            // Rear end-cap armored bulls-eye sight-glass
            const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.036, 6, 14), brass);
            bezel.position.set(dx, drumY, drumZ + drumLen * 0.5 + 0.38);
            st.add(bezel);
            const bullsEye = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12), endMat);
            bullsEye.rotation.x = Math.PI * 0.5;
            bullsEye.position.set(dx, drumY, drumZ + drumLen * 0.5 + 0.37);
            st.add(bullsEye);
        }

        // Cross-manifold pipe joining twin pressurized drums
        const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.06, 8), stainless);
        manifold.rotation.z = Math.PI * 0.5;
        manifold.position.set(0, drumY + 0.34, drumZ - 0.52);
        st.add(manifold);
        const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 10), brass);
        valveWheel.rotation.x = Math.PI * 0.5;
        valveWheel.position.set(0, drumY + 0.48, drumZ - 0.52);
        st.add(valveWheel);

        // High-stage violet-blue Cherenkovite core accent behind top valve
        if (showRichGlow) {
            const corePip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), sightRich);
            corePip.position.set(0, drumY + 0.34, drumZ + 0.52);
            st.add(corePip);
        }
    }

    buildDrumStage(0, sightOff, sightOff, sightOff, false);
    buildDrumStage(1, sightLow, sightLow, sightOff, false);
    buildDrumStage(2, sightMid, sightMid, sightLow, false);
    buildDrumStage(3, sightFull, sightFull, sightFull, true);

    return {
        root,
        layers: { hull, cargo },
        markers: { muzzles: [] },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 1 ? treadMatB : treadMatA;
                for (const m of treadMeshes) m.material = mat;

                const isHarvest = colIdx >= 2;
                if (isHarvest) {
                    const hStep = colIdx - 2; // 0..3
                    leftJaw.rotation.y = hStep * (Math.PI / 2);
                    rightJaw.rotation.y = -hStep * (Math.PI / 2);
                    jawHoodPivot.rotation.x = Math.sin((hStep / 4) * Math.PI * 2) * 0.06 - 0.04;
                    for (let i = 0; i < sparkFrames.length; i++) {
                        sparkFrames[i].visible = (i === hStep);
                    }
                } else {
                    leftJaw.rotation.y = 0;
                    rightJaw.rotation.y = 0;
                    jawHoodPivot.rotation.x = 0;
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
