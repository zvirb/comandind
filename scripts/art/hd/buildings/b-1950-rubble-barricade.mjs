/**
 * Faction B 1950s NALF Rubble Barricade (GB-W14, sprite id `b-1950-rubble-barricade`, 1x1 tile).
 * Period look (1947-1956 rough street/desert roadblock): chest-high irregular scrap
 * barricade spanning edge-to-edge across the 1x1 tile (`x` from `-0.5` to `+0.5`) so
 * neighbouring segments join cleanly into a continuous rough barrier (completely
 * distinct from UNCC's neat poured Concrete Blast Wall). Built from stacked pale
 * desert limestone & masonry chunks, two worn black rubber lorry tyres wedged on
 * the front slope, a spoked wooden cart wheel propped upright on the east flank,
 * dry tangled thorn-bush branches woven across the crest, a rusted corrugated iron
 * sheet & scarred timber plank braced behind, a painted team-coloured metal sign
 * strip, and a fluttering cloth pennant tied to a crooked stake.
 * Zero concrete bunkers, futuristic tech, screens, or green crystals.
 */
import {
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

function createCorrugatedRustMaterial(THREE, seed = 1110) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#6E675C";
    ctx.fillRect(0, 0, size, size);

    // Vertical corrugated iron wave ribs
    for (let x = 0; x < size; x += 2) {
        const wave = Math.sin((x / size) * Math.PI * 2 * 12);
        const shade = wave > 0
            ? `rgba(210,204,194,${(wave * 0.16).toFixed(3)})`
            : `rgba(24,20,16,${(-wave * 0.28).toFixed(3)})`;
        ctx.fillStyle = shade;
        ctx.fillRect(x, 0, 2, size);
    }

    // Flaking rust streaks & blotches
    for (let i = 0; i < 65; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 8 + rng() * 26;
        const h = 14 + rng() * 58;
        ctx.fillStyle = rng() > 0.4 ? "rgba(130,66,34,0.34)" : "rgba(92,48,26,0.30)";
        ctx.fillRect(x, y, w, h);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.78,
        metalness: 0.42,
        side: THREE.DoubleSide
    });
}

function createRoadDustMaterial(THREE, seed = 1120) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#9C8968";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 32; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(186,166,128,0.18)" : "rgba(112,92,66,0.18)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 18 + rng() * 44, 8 + rng() * 22, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1200; i++) {
        const v = rng() > 0.5 ? "rgba(218,200,164,0.22)" : "rgba(70,56,40,0.20)";
        ctx.fillStyle = v;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function addRod(THREE, parent, from, to, radius, mat) {
    const start = new THREE.Vector3(from[0], from[1], from[2]);
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5), mat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
}

function createCartWheel(THREE, woodMat, ironMat, radius = 0.21) {
    const wheel = new THREE.Group();
    // Wooden felloe rim
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.020, 6, 16), woodMat);
    wheel.add(rim);
    // Rusted iron outer tyre band
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.015, 0.008, 5, 16), ironMat);
    wheel.add(band);
    // Wooden nave/hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.068, 8), woodMat);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    // 8 radial wooden spokes
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, radius * 1.92, 5), woodMat);
        spoke.rotation.z = ang;
        wheel.add(spoke);
    }
    return wheel;
}

function createLorryTyre(THREE, rubberMat, rimMat) {
    const g = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.046, 8, 16), rubberMat);
    g.add(tyre);
    // Inner dark dusty rim lip
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 6, 12), rimMat);
    g.add(lip);
    return g;
}

function createBarricadeScaffold(THREE, timberMat, ropeMat, stoneMat) {
    const scaffold = new THREE.Group();
    // Timber alignment stakes & hemp rope marking the edge-to-edge roadblock
    for (const [px, pz] of [[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]]) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.50, 6), timberMat);
        stake.position.set(px, 0.25, pz);
        scaffold.add(stake);
    }
    addRod(THREE, scaffold, [-0.45, 0.38, -0.22], [0.45, 0.38, -0.22], 0.012, ropeMat);
    addRod(THREE, scaffold, [-0.45, 0.38, 0.22], [0.45, 0.38, 0.22], 0.012, ropeMat);
    // First couple of foundation stones dumped on the line
    for (const [sx, sz, sw, sh, sd] of [[-0.22, 0.02, 0.22, 0.12, 0.16], [0.16, -0.02, 0.20, 0.11, 0.15]]) {
        const rock = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), stoneMat);
        rock.position.set(sx, 0.07, sz);
        rock.rotation.y = sx * 1.4;
        scaffold.add(rock);
    }
    return scaffold;
}

function createBarricadeRubble(THREE, materials, seed = 1150) {
    const rubble = new THREE.Group();
    const rng = mulberry32(seed);

    const ashMat = new THREE.MeshStandardMaterial({ color: "#211D19", roughness: 1.0, metalness: 0.0 });
    const stoneChar = materials.createArmorMaterial("#7E7360", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const rubberChar = new THREE.MeshStandardMaterial({ color: "#1C1D1F", roughness: 0.96, metalness: 0.02 });
    const rustChar = materials.createMetalMaterial("#563A2C", { seed: seed + 2, roughness: 0.85, metalness: 0.4 });
    const woodChar = materials.createArmorMaterial("#483726", { seed: seed + 3, seamCount: 1, rivetDensity: 0.0 });

    // Low blackened dust stain
    const stain = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.02, 11), ashMat);
    stain.scale.set(1.12, 1.0, 0.72);
    stain.position.set(0, 0.045, 0.0);
    rubble.add(stain);

    // Collapsed pale masonry chunks scattered low edge-to-edge
    for (let i = 0; i < 11; i++) {
        const w = 0.12 + rng() * 0.14;
        const h = 0.06 + rng() * 0.08;
        const d = 0.10 + rng() * 0.12;
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), stoneChar);
        stone.scale.set(w / 0.14, h / 0.14, d / 0.14);
        stone.position.set(-0.42 + (i / 10) * 0.84 + (rng() - 0.5) * 0.06, 0.06 + h * 0.3, (rng() - 0.5) * 0.38);
        stone.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6);
        rubble.add(stone);
    }

    // Fallen flat tyre & splintered sheet
    const flatTyre = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.040, 7, 14), rubberChar);
    flatTyre.rotation.x = Math.PI * 0.46;
    flatTyre.position.set(-0.22, 0.08, 0.10);
    rubble.add(flatTyre);

    const bentSheet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.24), rustChar);
    bentSheet.position.set(0.12, 0.09, -0.04);
    bentSheet.rotation.set(0.18, 0.35, -0.14);
    rubble.add(bentSheet);

    // Half-buried splintered cart wheel rim
    const brokenWheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 5, 10, Math.PI * 1.4), woodChar);
    brokenWheel.rotation.x = Math.PI * 0.42;
    brokenWheel.position.set(0.30, 0.10, 0.14);
    rubble.add(brokenWheel);

    rubble.visible = false;
    return rubble;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const dustMat = createRoadDustMaterial(THREE, 1120);
    const stonePale = materials.createArmorMaterial("#C4B596", { seed: 1121, seamCount: 2, rivetDensity: 0.02, roughness: 0.94, metalness: 0.02 });
    const stoneWarm = materials.createArmorMaterial("#AA9675", { seed: 1122, seamCount: 1, rivetDensity: 0.02, roughness: 0.95, metalness: 0.02 });
    const brickMat = materials.createArmorMaterial("#8C624A", { seed: 1123, seamCount: 2, rivetDensity: 0.02, roughness: 0.94, metalness: 0.02 });
    const tyreRubber = new THREE.MeshStandardMaterial({ color: "#232528", roughness: 0.93, metalness: 0.04 });
    const rustRim = materials.createMetalMaterial("#5E483B", { seed: 1124, roughness: 0.78, metalness: 0.42 });
    const rustSheetMat = createCorrugatedRustMaterial(THREE, 1110);
    const woodMat = materials.createArmorMaterial("#7A5936", { seed: 1125, seamCount: 2, rivetDensity: 0.04, roughness: 0.90, metalness: 0.04 });
    const twigMat = new THREE.MeshStandardMaterial({ color: "#523E27", roughness: 0.96, metalness: 0.02 });
    const thornTuftMat = new THREE.MeshStandardMaterial({ color: "#68623F", roughness: 0.95, metalness: 0.0 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9C8356", roughness: 0.96, metalness: 0.02 });
    const teamSignMat = materials.createArmorMaterial(pal.accent || "#C92424", { seed: 1126, seamCount: 1, rivetDensity: 0.14 });
    const teamClothMat = new THREE.MeshStandardMaterial({
        color: pal.accent || "#C92424",
        roughness: 0.90,
        metalness: 0.02,
        side: THREE.DoubleSide
    });

    const root = new THREE.Group();

    // --- Dusty Edge-to-Edge Earth Roadbed (joins seamlessly horizontally across X: -0.5..+0.5) ---
    const baseStrip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.62), dustMat);
    baseStrip.position.set(0, 0.025, 0.02);
    baseStrip.receiveShadow = true;
    root.add(baseStrip);

    // Subtle organic shoulder dirt mounds flanking front/back edges (stay within X: ±0.50)
    const rng = mulberry32(1127);
    for (let i = 0; i < 6; i++) {
        const px = -0.40 + (i / 5) * 0.80;
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + rng() * 0.03, 0), stoneWarm);
        m.scale.set(1.5, 0.35, 1.1);
        m.position.set(px, 0.04, (i % 2 === 0 ? 0.28 : -0.26) + (rng() - 0.5) * 0.05);
        m.rotation.y = rng() * Math.PI;
        root.add(m);
    }

    const body = new THREE.Group();
    root.add(body);

    // --- Stacked Pale Desert Stones & Masonry Chunks (edge-to-edge X: -0.50..+0.50) ---
    // End-cap anchor blocks placed precisely at x = ±0.43..±0.50 so adjacent barricades join cleanly
    const stoneSpecs = [
        // Base course (spans seamlessly -0.50 to +0.50)
        [-0.43, 0.14, 0.00, 0.18, 0.22, 0.28, 0.08, stonePale],
        [-0.24, 0.15, -0.02, 0.24, 0.24, 0.30, -0.06, stoneWarm],
        [0.00, 0.15, 0.02, 0.28, 0.25, 0.32, 0.04, stonePale],
        [0.24, 0.14, -0.01, 0.24, 0.22, 0.28, -0.10, stoneWarm],
        [0.43, 0.14, 0.00, 0.18, 0.22, 0.28, -0.06, stonePale],
        // Upper irregular masonry & broken brick course
        [-0.36, 0.32, -0.01, 0.22, 0.18, 0.22, 0.16, stoneWarm],
        [-0.14, 0.34, 0.02, 0.24, 0.20, 0.24, -0.14, stonePale],
        [0.09, 0.33, -0.02, 0.22, 0.18, 0.22, 0.20, brickMat],
        [0.28, 0.30, -0.04, 0.20, 0.16, 0.20, -0.18, stonePale],
        // Rough cap chunks for chest-high craggy crest
        [-0.20, 0.44, -0.01, 0.15, 0.12, 0.15, 0.32, stonePale],
        [-0.02, 0.45, -0.02, 0.18, 0.13, 0.16, -0.22, stoneWarm],
        [0.16, 0.42, -0.03, 0.14, 0.12, 0.14, 0.40, stonePale],
        // Extra low loose front masonry stones
        [-0.04, 0.10, 0.22, 0.16, 0.12, 0.13, 0.24, brickMat],
        [0.08, 0.09, 0.24, 0.12, 0.10, 0.11, -0.35, stonePale]
    ];
    for (const [x, y, z, w, h, d, ry, mat] of stoneSpecs) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        block.position.set(x, y, z);
        block.rotation.set((rng() - 0.5) * 0.12, ry, (rng() - 0.5) * 0.10);
        body.add(block);
    }

    // --- Rusted Corrugated Iron Sheet & Timber Plank Braced Behind ---
    const rustSheet = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.024), rustSheetMat);
    rustSheet.position.set(-0.08, 0.34, -0.18);
    rustSheet.rotation.set(0.20, 0.06, -0.05);
    body.add(rustSheet);

    // Timber bracing stakes behind corrugated sheet
    for (const bx of [-0.28, 0.12]) {
        addRod(THREE, body, [bx, 0.04, -0.30], [bx, 0.48, -0.16], 0.020, woodMat);
    }

    // Heavy scarred wooden plank leaning diagonally across west-center crest
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.035), woodMat);
    plank.position.set(-0.14, 0.39, 0.10);
    plank.rotation.set(-0.28, 0.08, 0.14);
    body.add(plank);

    // --- Two Worn Black Rubber Lorry Tyres Wedged on the Front Slope ---
    const tyre1 = createLorryTyre(THREE, tyreRubber, rustRim);
    tyre1.position.set(-0.26, 0.19, 0.18);
    tyre1.rotation.set(-0.42, 0.24, 0.10);
    body.add(tyre1);

    const tyre2 = createLorryTyre(THREE, tyreRubber, rustRim);
    tyre2.position.set(0.22, 0.20, 0.17);
    tyre2.rotation.set(-0.34, -0.30, -0.12);
    body.add(tyre2);

    // --- Spoked Wooden Cart Wheel Propped Upright on East Flank ---
    const cartWheel = createCartWheel(THREE, woodMat, rustRim, 0.19);
    cartWheel.position.set(0.35, 0.29, 0.06);
    cartWheel.rotation.set(-0.24, -0.44, 0.14);
    body.add(cartWheel);

    // --- Painted Team-Coloured Metal Sign Strip (crisp at 50% zoom) ---
    const signPlate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.028), teamSignMat);
    signPlate.position.set(-0.02, 0.34, 0.175);
    signPlate.rotation.set(-0.22, 0.04, 0.06);
    markTeam(signPlate);
    body.add(signPlate);

    // --- Dry Tangled Thorn-Bush Branches Woven Across the Crest ---
    const crestSway = new THREE.Group();
    crestSway.position.set(0, 0.48, -0.02);
    body.add(crestSway);

    const branchPairs = [
        [[-0.46, -0.02, 0.02], [-0.12, 0.11, -0.04]],
        [[-0.36, 0.08, -0.03], [0.02, 0.02, 0.06]],
        [[-0.18, 0.01, 0.05], [0.18, 0.13, -0.05]],
        [[-0.04, 0.10, -0.04], [0.34, 0.02, 0.04]],
        [[0.08, 0.03, 0.05], [0.46, 0.12, -0.02]],
        [[-0.40, 0.04, -0.05], [-0.20, 0.15, 0.04]],
        [[0.18, 0.08, 0.02], [0.42, 0.00, 0.06]]
    ];
    for (const [a, b] of branchPairs) {
        addRod(THREE, crestSway, a, b, 0.011, twigMat);
    }
    for (const [tx, ty, tz] of [
        [-0.32, 0.08, 0.01],
        [-0.08, 0.10, -0.02],
        [0.14, 0.09, 0.01],
        [0.32, 0.07, -0.01]
    ]) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.052, 0), thornTuftMat);
        tuft.scale.set(1.45, 0.62, 0.95);
        tuft.position.set(tx, ty, tz);
        tuft.rotation.y = tx * 3.0;
        crestSway.add(tuft);
    }

    // --- Tied Team-Coloured Cloth Pennant on Crooked Stake ---
    const stakeX = -0.34;
    const stakeZ = -0.02;
    addRod(THREE, body, [stakeX, 0.36, stakeZ], [stakeX - 0.04, 0.72, stakeZ], 0.015, woodMat);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(stakeX - 0.03, 0.65, stakeZ);
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0.08);
    flagShape.lineTo(0.28, 0.01);
    flagShape.lineTo(0, -0.07);
    flagShape.closePath();
    const flagMesh = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), teamClothMat);
    markTeam(flagMesh);
    flagPivot.add(flagMesh);
    body.add(flagPivot);

    // --- Period Timber Scaffold, Damage Scorches, & Collapsed Barricade Rubble ---
    const scaffold = createBarricadeScaffold(THREE, woodMat, ropeMat, stonePale);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.14, 0.28, 0.12, 0.13, false],
        [0.16, 0.30, -0.10, 0.12, false],
        [0.02, 0.22, 0.14, 0.14, true],
        [-0.24, 0.24, -0.10, 0.13, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createBarricadeRubble(THREE, materials, 1150);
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
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        // Reset pose defaults
                        cartWheel.rotation.set(-0.24, -0.44, 0.14);
                        crestSway.rotation.set(0, 0, 0);
                        rustSheet.rotation.set(0.20, 0.06, -0.05);

                        if (mode === "active") {
                            flagPivot.rotation.y = 0.22 + Math.sin(phase) * 0.28;
                            crestSway.rotation.z = Math.sin(phase) * 0.035;
                        } else if (mode === "idle") {
                            flagPivot.rotation.y = 0.12 + Math.sin(phase) * 0.14;
                            crestSway.rotation.z = Math.sin(phase) * 0.015;
                        } else if (mode === "critical") {
                            flagPivot.rotation.set(0.18, 0.06, -0.35);
                            cartWheel.rotation.set(-0.56, -0.60, 0.42);
                            rustSheet.rotation.set(0.46, 0.12, -0.22);
                            body.scale.y = 0.84;
                        } else {
                            // unpowered: passive barrier stays fully intact
                            flagPivot.rotation.y = 0.10;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            if (anim === "damaged") {
                cartWheel.rotation.set(-0.36, -0.50, 0.28);
                rustSheet.rotation.set(0.32, 0.08, -0.14);
            }
        }
    };
}
