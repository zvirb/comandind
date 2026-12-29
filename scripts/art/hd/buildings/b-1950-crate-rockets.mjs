/**
 * Faction B 1950s NALF Crate Rockets (GB-W29, sprite id `b-1950-crate-rockets`, 1x1 tiles, headroom 0.6).
 * Real-world inspiration: Soviet M-30 heavy rockets fired straight out of their own wooden shipping
 * crates propped up on earth banks (1940s-1950s).
 * Completely distinct silhouette vs UNCC 2x2 T66 concrete barrage battery (`a-1950-barrage-battery`):
 * - Low compacted desert earth & scrub pad with a sloped mounded earth bank propping up 4 long
 *   slatted wooden packing crates with painted-over stencil patches, held in place by timber stakes.
 * - Bulbous olive-drab heavy rocket warhead noses peeking out of the open tilted front (+Z) ends.
 * - Thin insulated firing wire snaking from the rear of the crates into a tiny sandbagged foxhole
 *   dug into the rear-east corner.
 * - Targeted NALF crimson (#B83A2D) `markTeam` trim: painted bands on crate flanks & small range flag.
 * - Active salvo frames (`f === 2 || f === 4`, guarded during `build` when `t < 0.86`): alternating
 *   twin-crate launch flash & compact smoke puff inside strict 1x1 bounds (`0 clipped cells`).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addWire(THREE, parent, a, b, mat, r = 0.009) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    if (len < 1e-4) return null;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), mat);
    mesh.position.copy(va.add(vb).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(mesh);
    return mesh;
}

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1 }) {
    const { markTeam } = materials;

    const earth = materials.createArmorMaterial("#8C7352", { seed: 2921, seamCount: 1, rivetDensity: 0.0, wear: 0.65 });
    const earthDark = materials.createArmorMaterial("#5A4832", { seed: 2922, seamCount: 1, rivetDensity: 0.0, wear: 0.72 });
    const wood = materials.createArmorMaterial("#9B7A50", { seed: 2923, seamCount: 3, rivetDensity: 0.0, wear: 0.56 });
    const woodDark = materials.createArmorMaterial("#664C30", { seed: 2924, seamCount: 2, rivetDensity: 0.0, wear: 0.62 });
    const paintedPatch = materials.createArmorMaterial("#5C6348", { seed: 2925, seamCount: 1, rivetDensity: 0.0, wear: 0.60 });
    const warheadOlive = materials.createArmorMaterial("#4D563B", { seed: 2926, seamCount: 1, rivetDensity: 0.25, wear: 0.45 });
    const wireMat = materials.createMetalMaterial("#26282B", { seed: 2927, roughness: 0.70, metalness: 0.35 });
    const sandbag = materials.createArmorMaterial("#A38E6B", { seed: 2928, seamCount: 1, rivetDensity: 0.0, wear: 0.55 });
    const crimson = materials.createArmorMaterial("#B83A2D", { seed: 2929, seamCount: 1, rivetDensity: 0.06, wear: 0.28 });

    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF7E1F", 2.8);
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#585550", roughness: 0.96, metalness: 0.0, transparent: true, opacity: 0.68 });
    const emissiveMats = [];
    const baseEmissiveIntensities = [];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8A7658",
        curbColor: "#4C4030",
        seed: 2920
    });
    plate.scale.set(0.90, 1.0, 0.90);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Earth Bank Mound Supporting the Tilted Crates ---
    const bank = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.42), earth);
    bank.position.set(-0.04, 0.16, 0.12);
    body.add(bank);

    const bankLip = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.28), earthDark);
    bankLip.position.set(-0.04, 0.13, 0.36);
    body.add(bankLip);

    // Timber cross-sleeper beam propping up the front of the crates
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.065, 0.075), woodDark);
    sleeper.position.set(-0.04, 0.26, 0.18);
    body.add(sleeper);

    // Hammered wooden stakes pinning the sleeper & earth bank
    for (const sx of [-0.34, -0.04, 0.26]) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.28, 6), woodDark);
        stake.position.set(sx, 0.20, 0.28);
        stake.rotation.z = sx * 0.15;
        body.add(stake);
    }

    // --- 2. Four Long Wooden Packing Crates Holding M-30 Heavy Rockets ---
    const crateXs = [-0.27, -0.11, 0.05, 0.21];
    const muzzleFlashes = [];
    const rocketNoses = [];

    for (let i = 0; i < 4; i++) {
        const cx = crateXs[i];
        const crateGroup = new THREE.Group();
        crateGroup.position.set(cx, 0.29, 0.06);
        crateGroup.rotation.x = -0.44; // Elevates open front (+Z) upward ~25°
        crateGroup.rotation.y = (i - 1.5) * 0.04;
        body.add(crateGroup);

        // Long slatted wooden shipping crate box
        const crateBox = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.135, 0.56), wood);
        crateGroup.add(crateBox);

        // Corner reinforcing wooden battens
        for (const bz of [-0.22, 0.0, 0.22]) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.146, 0.042), woodDark);
            band.position.set(0, 0, bz);
            crateGroup.add(band);
        }

        // Painted-over olive stencil rectangle on crate top
        const stencil = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.016, 0.16), paintedPatch);
        stencil.position.set(0, 0.072, -0.02 + (i % 2) * 0.08);
        crateGroup.add(stencil);

        // Targeted NALF crimson `markTeam` painted band wrapped around the crate
        const cBand = new THREE.Mesh(new THREE.BoxGeometry(0.150, 0.148, 0.082), crimson);
        cBand.position.set(0, 0, 0.11);
        markTeam(cBand);
        crateGroup.add(cBand);

        // Dark open front mouth + bulbous olive M-30 rocket warhead nose peeking out
        const bore = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.105, 0.028), earthDark);
        bore.position.set(0, 0, 0.275);
        crateGroup.add(bore);

        const noseGroup = new THREE.Group();
        noseGroup.position.set(0, 0, 0.295);
        const warhead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), warheadOlive);
        warhead.scale.set(0.95, 0.95, 1.38);
        noseGroup.add(warhead);
        crateGroup.add(noseGroup);
        rocketNoses.push(noseGroup);

        // Compact launch flash & smoke puff right at +Z crate mouth (hidden unless active f2/f4)
        const fx = new THREE.Group();
        fx.position.set(0, 0, 0.34);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.16, 6), flashOuter);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, 0, 0.05);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 5), flashCore);
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), smokeMat);
        puff.position.set(0, 0.03, -0.58);
        fx.add(cone, core, puff);
        fx.visible = false;
        crateGroup.add(fx);
        muzzleFlashes.push(fx);
    }

    // --- 3. Firing Wire & Shallow Sandbagged Foxhole in Rear-East Corner ---
    const holeX = 0.24;
    const holeZ = -0.36;
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.05, 8), earthDark);
    pit.position.set(holeX, 0.115, holeZ);
    body.add(pit);

    const pitBag = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.075, 0.09), sandbag);
    pitBag.position.set(holeX, 0.145, holeZ - 0.12);
    body.add(pitBag);

    // Insulated firing wire from crate rack back to foxhole
    addWire(THREE, body, [0.05, 0.15, -0.18], [0.16, 0.12, -0.26], wireMat, 0.008);
    addWire(THREE, body, [0.16, 0.12, -0.26], [holeX, 0.13, holeZ], wireMat, 0.008);

    // Small owner marker stake & crimson pennant beside foxhole
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.34, 5), woodDark);
    flagPole.position.set(-0.34, 0.26, -0.34);
    body.add(flagPole);
    const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.075, 0.018), crimson);
    flagCloth.position.set(-0.27, 0.38, -0.34);
    markTeam(flagCloth);
    body.add(flagCloth);

    // --- 4. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.88, heightTiles * 0.88, 0.62, 2930);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.08, 0.28, 0.08, 0.22, false],
        [0.06, 0.22, -0.12, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2931);
    rubble.scale.set(0.82, 0.72, Math.min(0.82, (fullD - 0.10) / fullD));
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
                        const activeOk = mode === "active" && !(anim === "build" && t < 0.86);
                        for (let i = 0; i < 4; i++) {
                            const firePair = (f === 2 && (i === 0 || i === 1)) || (f === 4 && (i === 2 || i === 3));
                            muzzleFlashes[i].visible = activeOk && firePair;
                            // Show spent crate mouths after salvo peak
                            const launched = activeOk && ((f > 2 && i < 2) || (f > 4 && i >= 2));
                            rocketNoses[i].visible = !launched;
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
