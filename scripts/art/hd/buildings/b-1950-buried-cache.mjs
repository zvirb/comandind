/**
 * Faction B 1950s NALF Buried Cache (GB-W17, sprite id `b-1950-buried-cache`, 2x2 tiles).
 * Real-world inspiration: 1947-1956 desert smugglers' buried supply dumps.
 * Completely distinct from UNCC's half-buried concrete vault dome.
 * - Dusty 2x2 packed-earth desert pad kept very low-profile (apex <= 0.56 inside `headroomTiles: 0.6`).
 * - Excavated rectangular desert trench framed by rough timber shoring planks and heaped
 *   sandy spoil berms along the outer edges.
 * - Neat rows of sealed steel Cherenkovite drums inside the trench with faint GT09 blue
 *   seal rings/bungs at the lids (`#0E94F5`, NEVER green; off in `unpowered`).
 * - Half-pulled patched canvas tarpaulin draped asymmetrically over the north-west half
 *   with taut tie-down ropes, wooden stakes, and a bold team-marked stripe band, leaving
 *   the south-east drums and glowing blue lids clearly visible.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const trenchFloorMat = materials.createArmorMaterial("#3C3123", { seed: 3201, seamCount: 2, rivetDensity: 0.02 });
    const spoilLight = materials.createArmorMaterial("#A58F68", { seed: 3202, seamCount: 2, rivetDensity: 0.02 });
    const spoilDark = materials.createArmorMaterial("#8A7451", { seed: 3203, seamCount: 2, rivetDensity: 0.02 });
    const timber = materials.createArmorMaterial("#6D5034", { seed: 3204, seamCount: 3, rivetDensity: 0.04 });
    const canvasTan = materials.createArmorMaterial("#B09A70", { seed: 3205, seamCount: 2, rivetDensity: 0.04 });
    const drumSlate = materials.createArmorMaterial("#48535B", { seed: 3206, seamCount: 1, rivetDensity: 0.06 });
    const drumOlive = materials.createArmorMaterial("#535942", { seed: 3207, seamCount: 1, rivetDensity: 0.06 });
    const drumRust = materials.createArmorMaterial("#6B4B39", { seed: 3208, seamCount: 1, rivetDensity: 0.06 });
    const darkSteel = materials.createMetalMaterial("#2B2F34", { seed: 3209, roughness: 0.56, metalness: 0.70 });
    const ropeMat = materials.createArmorMaterial("#8B7652", { seed: 3210, seamCount: 0, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 3211, seamCount: 1, rivetDensity: 0.06 });

    const lidBlue = materials.createEmissiveMaterial("#0E94F5", 1.35);
    const emissiveMats = [lidBlue];
    const baseEmissiveIntensities = [1.35];

    const upVec = new THREE.Vector3(0, 1, 0);
    const addRope = (parent, a, b) => {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const diff = vb.clone().sub(va);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, diff.length(), 6), ropeMat);
        seg.position.copy(va.add(vb).multiplyScalar(0.5));
        seg.quaternion.setFromUnitVectors(upVec, diff.normalize());
        parent.add(seg);
    };

    const root = new THREE.Group();

    // Dusty 2x2 packed-earth desert pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#9A845E",
        curbColor: "#504230",
        seed: 3200
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Excavated Trench & Timber Shoring Walls ---
    const trW = 1.24;
    const trD = 1.68;

    const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(trW, 0.04, trD), trenchFloorMat);
    pitFloor.position.set(0, 0.075, 0);
    body.add(pitFloor);

    // Timber shoring planks lining all 4 inner walls
    for (const side of [-1, 1]) {
        const nsPlank = new THREE.Mesh(new THREE.BoxGeometry(trW + 0.06, 0.24, 0.06), timber);
        nsPlank.position.set(0, 0.19, side * (trD * 0.5));
        body.add(nsPlank);
        const ewPlank = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, trD), timber);
        ewPlank.position.set(side * (trW * 0.5), 0.19, 0);
        body.add(ewPlank);
    }
    // Corner & mid shoring posts
    for (const px of [-trW * 0.5, trW * 0.5]) {
        for (const pz of [-trD * 0.5, 0, trD * 0.5]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.30, 0.09), timber);
            post.position.set(px, 0.22, pz);
            body.add(post);
        }
    }

    // Heaped sandy spoil berms along outer trench edges
    const spoilSpecs = [
        [-0.78, -0.58, 0.36, 0.22, 0.62, spoilLight],
        [-0.76, 0.48, 0.34, 0.20, 0.66, spoilDark],
        [0.78, -0.50, 0.34, 0.21, 0.64, spoilDark],
        [0.78, 0.52, 0.32, 0.19, 0.58, spoilLight],
        [0.0, -1.04, 0.92, 0.22, 0.36, spoilLight],
        [-0.18, 1.04, 0.72, 0.17, 0.32, spoilDark]
    ];
    for (const [bx, bz, sx, sy, sz, mat] of spoilSpecs) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.50, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
        mound.scale.set(sx * 1.4, sy * 1.2, sz * 1.3);
        mound.position.set(bx, 0.06, bz);
        body.add(mound);
    }

    // --- Rows of Sealed Steel Cherenkovite Drums (3x4 array, faint GT09 blue at lids) ---
    const drumMats = [drumSlate, drumOlive, drumRust];
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
            const dx = -0.34 + c * 0.34;
            const dz = -0.54 + r * 0.36;
            const dMat = drumMats[(r + c) % drumMats.length];

            const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.28, 14), dMat);
            drum.position.set(dx, 0.22, dz);
            body.add(drum);

            // Top rim flange
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.014, 6, 14), darkSteel);
            rim.rotation.x = Math.PI * 0.5;
            rim.position.set(dx, 0.36, dz);
            body.add(rim);

            // Faint GT09 blue seal ring / bung glow (NEVER green!)
            const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 6, 14), lidBlue);
            sealRing.rotation.x = Math.PI * 0.5;
            sealRing.position.set(dx, 0.365, dz);
            body.add(sealRing);
            const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 8), darkSteel);
            bung.position.set(dx + 0.04, 0.37, dz - 0.03);
            body.add(bung);
        }
    }

    // --- Half-Pulled Patched Canvas Tarpaulin Draped Over NW Half ---
    const tarpGroup = new THREE.Group();
    tarpGroup.position.set(-0.20, 0.40, -0.34);
    tarpGroup.rotation.y = 0.24;
    tarpGroup.rotation.x = 0.05;
    tarpGroup.rotation.z = -0.05;
    body.add(tarpGroup);

    const tarpMain = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.04, 1.02), canvasTan);
    tarpGroup.add(tarpMain);

    // Rolled pulled-back edge lip revealing the SE drums
    const rolledEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.06, 10), canvasTan);
    rolledEdge.rotation.z = Math.PI * 0.5;
    rolledEdge.position.set(0, 0.02, 0.50);
    tarpGroup.add(rolledEdge);

    // Bold team-marked stripe band across canvas tarpaulin
    const teamBand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.048, 1.03), teamRed);
    teamBand.position.set(-0.14, 0.004, 0);
    markTeam(teamBand);
    tarpGroup.add(teamBand);

    // Taut corner tie-down ropes & wooden stakes
    const stakePts = [
        [[-0.70, 0.38, -0.72], [-0.88, 0.14, -1.04]],
        [[0.22, 0.36, -0.84], [0.46, 0.14, -1.16]],
        [[-0.64, 0.36, 0.14], [-0.88, 0.14, 0.28]]
    ];
    for (const [topPt, stakePt] of stakePts) {
        addRope(body, topPt, stakePt);
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.14, 6), timber);
        stake.position.set(stakePt[0], 0.11, stakePt[2]);
        body.add(stake);
    }

    // Desert supply crates & shovel handle leaning against SE berm
    for (const [cx, cy, cz, cw, ch, cd, ry] of [
        [0.54, 0.16, 1.06, 0.32, 0.18, 0.24, -0.22],
        [0.56, 0.29, 1.06, 0.20, 0.11, 0.18, 0.14]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), timber);
        crate.position.set(cx, cy, cz);
        crate.rotation.y = ry;
        body.add(crate);
    }
    const spareRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.44, 10), canvasTan);
    spareRoll.rotation.z = Math.PI * 0.5;
    spareRoll.rotation.y = -0.35;
    spareRoll.position.set(-0.56, 0.16, 1.02);
    body.add(spareRoll);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.56, 3212);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.24, 0.46, -0.26, 0.32, false],
        [0.24, 0.40, 0.36, 0.28, false],
        [0.02, 0.44, 0.12, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3213);
    rubble.scale.set(0.88, 0.72, Math.min(0.86, (fullD - 0.1) / fullD));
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
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            lidBlue.emissiveIntensity = 1.35 + 0.65 * Math.sin(phase);
                        } else if (mode === "idle") {
                            lidBlue.emissiveIntensity = 1.35;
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
