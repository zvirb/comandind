/**
 * Faction A graphics: UNCC Amphibious Drilling Barge (GA-U25, sprite id `a-offshore-oil-rig`, 2x size).
 * 1950s look (BARC / LARC-LX 1952 lineage — NO hover skirts!):
 * - Giant riveted steel amphibious lighter hull with raked bluff bow, push-knees,
 *   and four man-high lugged tires rotating on `move`.
 * - Rear naval-grey wheelhouse bridge with armored windows, exhaust funnel, radar mast,
 *   life-buoy ring, and team-marked roof panel.
 * - Four corner jack-up steel lattice legs in safety-yellow jackhouses: raised when
 *   travelling, lowered solidly onto seabed footpads across `deploy` as the hull lifts.
 * - Folding center-deck steel lattice derrick mast: stowed forward in `idle`/`move`,
 *   raises one-way across `deploy` to upright drilling position (`0 clipped cells`).
 * - Cantilever bow-port flare boom with an animated emissive gas flare during `pump`/`harvest`.
 * - Starboard wellhead helium separator dome with brass valves and deck crude tank with
 *   rising empty/full glass sight-level gauge.
 * - Low-opacity stern wake foam (`<= 0.30`) on `move`; unarmed (`muzzles: []`).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    // Lifted UNCC naval-steel + olive accent palette (shaded flanks stay readable)
    const hullMain = materials.createArmorMaterial("#66747D", { seed: 2501, seamCount: 3, rivetDensity: 0.78, wear: 0.42 });
    const hullLight = materials.createArmorMaterial("#7D8C96", { seed: 2502, seamCount: 2, rivetDensity: 0.56, wear: 0.32 });
    const hullDark = materials.createArmorMaterial("#465159", { seed: 2503, seamCount: 2, rivetDensity: 0.50, wear: 0.48 });
    const oliveDeck = materials.createArmorMaterial("#6B7554", { seed: 2504, seamCount: 2, rivetDensity: 0.40, wear: 0.40 });
    const unBlue = materials.createArmorMaterial("#78A6D2", { seed: 2505, seamCount: 1, rivetDensity: 0.14, wear: 0.22 });
    const steelLight = materials.createMetalMaterial("#AEBAC2", { seed: 2506, roughness: 0.34, metalness: 0.76 });
    const darkSteel = materials.createMetalMaterial("#30363C", { seed: 2507, roughness: 0.56, metalness: 0.70 });
    const yellow = materials.createArmorMaterial("#E2AE28", { seed: 2508, seamCount: 1, rivetDensity: 0.16, wear: 0.28 });
    const brass = materials.createMetalMaterial("#C09F54", { seed: 2509, roughness: 0.30, metalness: 0.82 });
    const tireMat = materials.createArmorMaterial("#25282C", { seed: 2510, seamCount: 0, rivetDensity: 0, wear: 0.54 });
    const buoyOrange = materials.createArmorMaterial("#D9582C", { seed: 2511, seamCount: 0, rivetDensity: 0, wear: 0.24 });
    const glass = materials.createGlassMaterial("#6CA0BC");
    const lampMat = materials.createEmissiveMaterial("#FFF0BE", 1.5);
    const oilGlow = materials.createEmissiveMaterial("#E8A824", 1.25);
    const flareOuter = new THREE.MeshBasicMaterial({
        color: "#FF6A14",
        transparent: true,
        opacity: 0.28,
        depthWrite: false
    });
    const flareCore = materials.createEmissiveMaterial("#FF3D08", 1.35);

    // Subtle low-opacity wake foam (<= 0.30 so postprocess draws no cartoon outline)
    const wakeMat = new THREE.MeshBasicMaterial({
        color: "#DCE8F0",
        transparent: true,
        opacity: 0.24,
        depthWrite: false
    });

    const UP = new THREE.Vector3(0, 1, 0);
    function makeTube(parent, a, b, radius, mat, segs = 6) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    const root = new THREE.Group();
    const hullGrp = new THREE.Group();
    root.add(hullGrp);

    // --- 1. Giant Riveted BARC Amphibious Steel Lighter Hull ---
    const bilge = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 3.64), hullDark);
    bilge.position.set(0, 0.54, 0.08);
    hullGrp.add(bilge);

    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.46, 3.92), hullMain);
    mainHull.position.set(0, 0.88, 0.06);
    hullGrp.add(mainHull);

    const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.12, 3.74), oliveDeck);
    deckPlate.position.set(0, 1.14, 0.06);
    hullGrp.add(deckPlate);

    // Raked bluff amphibious bow plate (-Z) + twin heavy steel push-knees
    const bowRake = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.56, 0.72), hullLight);
    bowRake.position.set(0, 0.78, -2.02);
    bowRake.rotation.x = 0.58;
    hullGrp.add(bowRake);
    const bowLip = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.14, 0.18), yellow);
    bowLip.position.set(0, 1.06, -2.26);
    hullGrp.add(bowLip);
    for (const kx of [-0.62, 0.62]) {
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.60, 0.18), darkSteel);
        knee.position.set(kx, 0.82, -2.26);
        hullGrp.add(knee);
    }

    // Raised side coaming gunwales & crisp UN team flank stripes
    for (const side of [-1, 1]) {
        const coam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 3.64), hullLight);
        coam.position.set(side * 1.10, 1.19, 0.06);
        hullGrp.add(coam);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 1.98), unBlue);
        stripe.position.set(side * 1.15, 0.90, 0.04);
        markTeam(stripe);
        hullGrp.add(stripe);
    }

    // Stern wake foam strip (only visible on `move`)
    const wakeGrp = new THREE.Group();
    wakeGrp.visible = false;
    root.add(wakeGrp);
    for (const sx of [-0.72, 0.0, 0.72]) {
        const streak = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.95), wakeMat);
        streak.position.set(sx, 0.03, 2.52 + (sx === 0 ? 0.18 : 0.0));
        wakeGrp.add(streak);
    }

    // --- 2. Four Man-High Amphibious BARC Wheels (NO hover skirts!) ---
    const wheels = [];
    for (const side of [-1, 1]) {
        for (const wz of [-1.22, 1.24]) {
            const wGrp = new THREE.Group();
            wGrp.position.set(side * 1.24, 0.62, wz);
            hullGrp.add(wGrp);
            wheels.push(wGrp);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.60, 0.42, 16), tireMat);
            tire.rotation.z = Math.PI / 2;
            wGrp.add(tire);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.45, 10), hullMain);
            rim.rotation.z = Math.PI / 2;
            wGrp.add(rim);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.49, 8), yellow);
            hub.rotation.z = Math.PI / 2;
            wGrp.add(hub);
            const treadBar = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.10, 0.40), darkSteel);
            wGrp.add(treadBar);
        }
    }

    // --- 3. Four Corner Jack-Up Steel Lattice Legs ---
    const legs = [];
    for (const side of [-1, 1]) {
        for (const lz of [-1.72, 1.72]) {
            // Fixed safety-yellow jackhouse collar bolted onto hull corner
            const jh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.48), yellow);
            jh.position.set(side * 1.12, 1.14, lz);
            hullGrp.add(jh);

            // Sliding steel lattice jack-up leg column
            const leg = new THREE.Group();
            leg.position.set(side * 1.12, 1.14, lz);
            hullGrp.add(leg);

            const h = 1.68;
            for (const cx of [-0.14, 0.14]) {
                for (const cz of [-0.14, 0.14]) {
                    makeTube(leg, [cx, -0.32, cz], [cx, h - 0.32, cz], 0.038, steelLight);
                }
            }
            for (const cy of [-0.10, 0.40, 0.90, 1.32]) {
                makeTube(leg, [-0.14, cy, -0.14], [0.14, cy, -0.14], 0.024, darkSteel);
                makeTube(leg, [0.14, cy, -0.14], [0.14, cy, 0.14], 0.024, darkSteel);
                makeTube(leg, [0.14, cy, 0.14], [-0.14, cy, 0.14], 0.024, darkSteel);
                makeTube(leg, [-0.14, cy, 0.14], [-0.14, cy, -0.14], 0.024, darkSteel);
            }
            const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.14, 10), darkSteel);
            foot.position.y = -0.38;
            leg.add(foot);
            legs.push(leg);
        }
    }

    // --- 4. Rear Naval-Grey Wheelhouse Bridge ---
    const bridge = new THREE.Group();
    bridge.position.set(0, 1.20, 1.36);
    hullGrp.add(bridge);

    const brBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.92), hullMain);
    brBase.position.y = 0.28;
    bridge.add(brBase);
    const brGlass = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.80), glass);
    brGlass.position.set(0, 0.68, -0.02);
    bridge.add(brGlass);
    const brRoof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.98), hullLight);
    brRoof.position.y = 0.88;
    bridge.add(brRoof);
    const brTeam = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 0.64), unBlue);
    brTeam.position.set(0, 0.96, 0.02);
    markTeam(brTeam);
    bridge.add(brTeam);

    // Exhaust funnel & small radar lattice mast
    const funnel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, 0.28), darkSteel);
    funnel.position.set(0.46, 1.20, 0.22);
    bridge.add(funnel);
    const mast = makeTube(bridge, [-0.42, 0.92, 0.16], [-0.42, 1.62, 0.16], 0.032, steelLight);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.09), steelLight);
    radar.position.set(-0.42, 1.64, 0.16);
    bridge.add(radar);
    if (mast) {
        const navLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), lampMat);
        navLamp.position.set(-0.42, 1.76, 0.16);
        bridge.add(navLamp);
    }

    // Orange life-ring buoy on bridge face
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 12), buoyOrange);
    buoy.position.set(-0.46, 0.34, -0.48);
    bridge.add(buoy);

    // --- 5. Folding Center-Deck Steel Lattice Drilling Derrick ---
    const mastPivot = new THREE.Group();
    mastPivot.position.set(0.0, 1.24, 0.42);
    hullGrp.add(mastPivot);

    const mBays = [
        { y: 0.0, hw: 0.46, hd: 0.42 },
        { y: 0.60, hw: 0.39, hd: 0.36 },
        { y: 1.20, hw: 0.32, hd: 0.29 },
        { y: 1.80, hw: 0.25, hd: 0.22 },
        { y: 2.30, hw: 0.19, hd: 0.17 }
    ];
    const mPts = (b) => [
        [-b.hw, b.y, -b.hd],
        [b.hw, b.y, -b.hd],
        [b.hw, b.y, b.hd],
        [-b.hw, b.y, b.hd]
    ];
    for (let i = 0; i < mBays.length; i++) {
        const p = mPts(mBays[i]);
        const rMat = i === mBays.length - 1 ? yellow : hullMain;
        for (let c = 0; c < 4; c++) {
            makeTube(mastPivot, p[c], p[(c + 1) % 4], 0.036, rMat);
        }
        if (i < mBays.length - 1) {
            const q = mPts(mBays[i + 1]);
            for (let c = 0; c < 4; c++) {
                makeTube(mastPivot, p[c], q[c], 0.046, steelLight);
            }
            const ev = i % 2 === 0;
            makeTube(mastPivot, ev ? p[0] : p[1], ev ? q[1] : q[0], 0.028, hullMain);
            makeTube(mastPivot, ev ? p[1] : p[2], ev ? q[2] : q[1], 0.028, hullMain);
            makeTube(mastPivot, ev ? p[2] : p[3], ev ? q[3] : q[2], 0.028, hullMain);
            makeTube(mastPivot, ev ? p[3] : p[0], ev ? q[0] : q[3], 0.028, hullMain);
        }
    }
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.42), yellow);
    crown.position.set(0, 2.38, 0);
    mastPivot.add(crown);
    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10), darkSteel);
    sheave.rotation.z = Math.PI / 2;
    sheave.position.set(0, 2.50, 0);
    mastPivot.add(sheave);
    makeTube(mastPivot, [0, 2.34, 0], [0, 0.18, 0], 0.024, darkSteel);

    // --- 6. Wellhead Helium Separator Dome (Starboard) & Crude Tank (Port) ---
    const domeGrp = new THREE.Group();
    domeGrp.position.set(0.68, 1.20, -0.78);
    hullGrp.add(domeGrp);
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.40, 0.24, 14), darkSteel);
    domeBase.position.y = 0.12;
    domeGrp.add(domeBase);
    const domeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), steelLight);
    domeSphere.position.y = 0.42;
    domeGrp.add(domeSphere);
    const domeBand = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.032, 6, 16), yellow);
    domeBand.rotation.x = Math.PI / 2;
    domeBand.position.y = 0.42;
    domeGrp.add(domeBand);
    const domeValve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 8), brass);
    domeValve.position.y = 0.80;
    domeGrp.add(domeValve);

    const tankGrp = new THREE.Group();
    tankGrp.position.set(-0.68, 1.48, -0.78);
    hullGrp.add(tankGrp);
    const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 1.06, 12), hullLight);
    tankCyl.rotation.x = Math.PI / 2;
    tankGrp.add(tankCyl);
    const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.26, 12, 1, true), unBlue);
    tankBand.rotation.x = Math.PI / 2;
    markTeam(tankBand);
    tankGrp.add(tankBand);
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.10), oilGlow);
    gBar.position.set(-0.34, 0.0, 0.0);
    tankGrp.add(gBar);

    // --- 7. Cantilever Flare Boom & Animated Gas Flare (Bow-Port) ---
    const flareBoom = new THREE.Group();
    flareBoom.position.set(-0.78, 1.24, -1.58);
    hullGrp.add(flareBoom);
    makeTube(flareBoom, [0, 0, 0], [-0.46, 1.38, -0.74], 0.044, darkSteel);
    makeTube(flareBoom, [0.16, 0, 0], [-0.42, 1.34, -0.70], 0.028, steelLight);
    const flareTip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.18, 8), brass);
    flareTip.position.set(-0.46, 1.44, -0.74);
    flareBoom.add(flareTip);

    const flareGrp = new THREE.Group();
    flareGrp.position.set(-0.46, 1.54, -0.74);
    flareGrp.visible = false;
    flareBoom.add(flareGrp);
    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.62, 8), flareOuter);
    flameOuter.position.y = 0.28;
    flareGrp.add(flameOuter);
    const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.38, 6), flareCore);
    flameCore.position.y = 0.18;
    flareGrp.add(flameCore);

    return {
        root,
        muzzles: [],
        applyPose(anim, frameIdx, totalFrames) {
            const working = anim === "pump" || anim === "harvest";
            let deployT = 0.0;
            if (anim === "deploy") {
                deployT = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1.0;
            } else if (working) {
                deployT = 1.0;
            }

            // Jack-up hull lift & leg drop into seabed
            hullGrp.position.y = deployT * 0.26;
            for (const leg of legs) {
                leg.position.y = 1.06 - deployT * 1.02;
            }

            // Rotate giant BARC tires on move & show low-opacity wake foam
            for (const w of wheels) {
                w.rotation.x = anim === "move" ? -frameIdx * 0.55 : 0.0;
            }
            wakeGrp.visible = anim === "move";

            // One-way folding derrick mast: stowed forward when travelling
            mastPivot.rotation.x = -1.44 * (1.0 - deployT);

            // Flare boom active & flickering flame during pump / harvest
            flareGrp.visible = working;
            if (working) {
                const s = 0.85 + 0.35 * (frameIdx % 2);
                flareGrp.scale.set(s, s * 1.15, s);
            }

            // Rising oil sight-level bar
            let fill = 0.25;
            if (anim === "deploy") fill = 0.25 + deployT * 0.18;
            else if (anim === "pump") fill = 0.48 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.36;
            else if (anim === "harvest") fill = 0.56 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.42;
            gBar.scale.y = fill;
            gBar.position.y = -0.18 + fill * 0.20;
        }
    };
}
