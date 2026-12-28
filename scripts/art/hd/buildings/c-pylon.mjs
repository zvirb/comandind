/**
 * Faction C GEC Alpine Lattice Mast (GC-B23, sprite id `c-pylon`, 1x1 tile, headroom 1.8).
 * 1950s look: A slim tapered steel A-frame mountain transmission mast.
 * - Precision Swiss tapered steel A-frame lattice mast (two narrow braced
 *   upright legs splayed along X) on a chamfered pale alpine granite footing.
 * - No bare copper (Tier 1), no Tesla coils, no arcs.
 * - Enamel team-marked identification collar plate at upper waist for clarity.
 * - Double-channel steel cross-arm with white glazed-ceramic disc suspension
 *   insulators terminating at (+/-0.17, 0.42, 0) -> exact (+/-8 px, -14 px)
 *   where lineArt.js attaches the two overhead power wires.
 * - Standard DS14 building states via applyStandardBuildingState.
 */
import {
    Z_DEPTH_SCALE,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const granite = materials.createArmorMaterial("#9B9FA3", { seed: 2341, seamCount: 1, rivetDensity: 0.04, wear: 0.28 });
    const concrete = materials.createArmorMaterial("#CFD1CA", { seed: 2342, seamCount: 2, rivetDensity: 0.06, wear: 0.20 });
    const steelMain = materials.createMetalMaterial("#B6C0C8", { seed: 2343, roughness: 0.34, metalness: 0.76 });
    const steelSlate = materials.createMetalMaterial("#5E6873", { seed: 2344, roughness: 0.46, metalness: 0.72 });
    const porcelain = materials.createArmorMaterial("#F2F4F6", { seed: 2345, seamCount: 0, rivetDensity: 0, wear: 0.08 });
    const teamEnamel = materials.createArmorMaterial(pal.accent || "#D4A024", { seed: 2346, seamCount: 1, rivetDensity: 0.08, wear: 0.14 });
    const beaconMat = materials.createEmissiveMaterial("#FFB840", 1.2);

    const UP = new THREE.Vector3(0, 1, 0);
    function makeStrut(parent, a, b, radius, mat) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Compact chamfered pale alpine granite footing so cross-arm stands clear above it
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.48 * Z_DEPTH_SCALE), granite);
    apron.position.set(0, 0.02, 0);
    body.add(apron);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.34 * Z_DEPTH_SCALE), concrete);
    pad.position.set(0, 0.045, 0);
    body.add(pad);

    // Two stepped concrete anchor plinths for the A-frame legs
    const baseX = 0.165;
    const topX = 0.026;
    const topY = 1.44;
    const legHalfZ = 0.052 * Z_DEPTH_SCALE;

    for (const sx of [-1, 1]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, legHalfZ * 2 + 0.06), concrete);
        plinth.position.set(sx * (baseX - 0.005), 0.09, 0);
        body.add(plinth);
    }

    const legX = (y) => baseX + (topX - baseX) * Math.min(1, Math.max(0, (y - 0.10) / (topY - 0.10)));

    // Slim Swiss tapered steel A-frame lattice mast (front + back chords per leg, cross-laced)
    const levels = [0.12, 0.36, 0.62, 0.88, 1.16, 1.42];
    for (let i = 0; i < levels.length - 1; i++) {
        const y0 = levels[i];
        const y1 = levels[i + 1];
        const x0 = legX(y0);
        const x1 = legX(y1);
        const z0 = legHalfZ * (1 - i * 0.10);
        const z1 = legHalfZ * (1 - (i + 1) * 0.10);
        const chordR = i < 2 ? 0.018 : 0.014;

        // Main left & right A-frame chords (front & rear faces)
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                makeStrut(body, [sx * x0, y0, sz * z0], [sx * x1, y1, sz * z1], chordR, steelMain);
            }
            // Side lattice tie + diagonal inside each A-frame leg
            makeStrut(body, [sx * x0, y0, -z0], [sx * x0, y0, z0], 0.010, steelSlate);
            makeStrut(body, [sx * x0, y0, -z0], [sx * x1, y1, z1], 0.009, steelSlate);
            makeStrut(body, [sx * x0, y0, z0], [sx * x1, y1, -z1], 0.009, steelSlate);
        }

        // Front & rear horizontal portal tie and crisp X-bracing spanning between the two legs
        for (const sz of [-1, 1]) {
            makeStrut(body, [-x0, y0, sz * z0], [x0, y0, sz * z0], 0.011, steelSlate);
            makeStrut(body, [-x0, y0, sz * z0], [x1, y1, sz * z1], 0.009, steelSlate);
            makeStrut(body, [x0, y0, sz * z0], [-x1, y1, sz * z1], 0.009, steelSlate);
        }
    }

    // Tapered steel apex yoke + needle finial & amber aviation warning lamp
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 0.09), steelMain);
    yoke.position.set(0, topY, 0);
    body.add(yoke);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.14, 8), steelSlate);
    finial.position.set(0, topY + 0.08, 0);
    body.add(finial);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), beaconMat);
    beacon.position.set(0, topY + 0.155, 0);
    body.add(beacon);

    // Enamel team-marked identification collar plate strapped cleanly across upper bay
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.10), teamEnamel);
    plateMesh.position.set(0, 0.90, 0);
    markTeam(plateMesh);
    body.add(plateMesh);

    // Double-channel steel cross-arm at y = 0.60 with diagonal braces
    const armY = 0.60;
    const armGroup = new THREE.Group();
    armGroup.position.set(0, armY, 0);
    body.add(armGroup);

    const armFront = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.044, 0.028), steelMain);
    armFront.position.set(0, 0, 0.028);
    armGroup.add(armFront);
    const armRear = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.044, 0.028), steelMain);
    armRear.position.set(0, 0, -0.028);
    armGroup.add(armRear);
    const armCap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.018, 0.080), steelSlate);
    armCap.position.set(0, 0.022, 0);
    armGroup.add(armCap);

    for (const sx of [-1, 1]) {
        const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.052, 0.084), steelSlate);
        endCap.position.set(sx * 0.22, 0, 0);
        armGroup.add(endCap);

        // Angled knee brace up from A-frame leg
        makeStrut(armGroup, [sx * legX(0.45), -0.15, 0], [sx * 0.18, -0.02, 0], 0.011, steelSlate);

        // White glazed-ceramic suspension disc insulators terminating at (+/-0.17, 0.42, 0) -> (+/-8 px, -14 px)
        const insX = sx * 0.17;
        makeStrut(armGroup, [insX, -0.02, 0], [insX, -0.18, 0], 0.009, steelSlate);
        for (const dy of [-0.06, -0.105, -0.148]) {
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.038, 0.021, 10), porcelain);
            disc.position.set(insX, dy, 0);
            armGroup.add(disc);
        }
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), steelSlate);
        pin.position.set(insX, -0.18, 0);
        armGroup.add(pin);
    }

    // Standard DS14 building states
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.90, 2348);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.08, 0.075, 0.09, 0.11, false],
        [-0.09, 0.075, -0.07, 0.13, true],
        [0.06, 0.075, -0.09, 0.10, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2349);
    rubble.scale.set(0.84, 0.72, Math.min(0.84, (fullD - 0.1) / fullD));
    root.add(rubble);

    const emissiveMats = [beaconMat];
    const baseEmissiveIntensities = [1.2];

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
                    animateMotion(mode, f) {
                        if (mode === "active") {
                            beaconMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 0.75;
                        } else if (mode === "idle") {
                            beaconMat.emissiveIntensity = 1.2;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            armGroup.rotation.z = anim === "critical" ? -0.14 : anim === "damaged" ? -0.04 : 0;
        }
    };
}
