/**
 * Faction C GEC Goods Terminal (GC-B24, sprite id `c-rail-station`, 3x2 tiles).
 * 1947-1956 period look: open gravel ballast bed with sleepers & twin steel
 * rails running straight through the middle, pale tiled platform under a thin
 * curved concrete shell barrel-vault roof (`rotateZ(Math.PI / 2)` only),
 * porcelain columns, neat insulated freight crates, and an overhead copper/brass
 * electric hoist traveling along the under-vault rail in `active`.
 * Needs no power (`unpowered` keeps the calm idle look).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DCD5C3", { seed: 711, seamCount: 3, rivetDensity: 0.25 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#EAEFF2", { seed: 712, seamCount: 2, rivetDensity: 0.08 });
    const tileDeck = materials.createArmorMaterial("#CFC9BA", { seed: 713, seamCount: 4, rivetDensity: 0.1 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 714, roughness: 0.34, metalness: 0.80 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3A424A", { seed: 715, roughness: 0.50, metalness: 0.65 });
    const railSteel = materials.createMetalMaterial("#9FA7B0", { seed: 716, roughness: 0.34, metalness: 0.86 });
    const ballast = materials.createArmorMaterial("#6D6D6A", { seed: 717, seamCount: 1, rivetDensity: 0.05 });
    const timber = materials.createArmorMaterial("#7D6344", { seed: 718, seamCount: 2, rivetDensity: 0.1 });
    const glassMat = new THREE.MeshStandardMaterial({
        color: "#A4C4D8",
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: 0.72
    });

    const lampWarm = materials.createEmissiveMaterial("#FFE2A0", 1.15);
    const emissiveMats = [lampWarm];
    const baseEmissiveIntensities = [1.15];

    const root = new THREE.Group();

    // Clean pale stone apron (exact 3x2 tiles)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7A7973",
        curbColor: "#3F4140",
        seed: 710
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;
    const trackZ = 0.54;

    // --- Straight open rail bed running edge to edge along X ---
    const ballastBed = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 0.96), ballast);
    ballastBed.position.set(0, 0.06, trackZ);
    body.add(ballastBed);

    for (let x = -1.32; x <= 1.34; x += 0.24) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.80), timber);
        sleeper.position.set(x, 0.095, trackZ);
        body.add(sleeper);
    }

    for (const rz of [trackZ - 0.25, trackZ + 0.25]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.055, 0.06), railSteel);
        rail.position.set(0, 0.13, rz);
        body.add(rail);
    }

    // --- Pale Tiled Concrete Loading Platform (north side) ---
    const platform = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.22, 1.24), tileDeck);
    platform.position.set(0, 0.14, -0.58);
    body.add(platform);

    // Team-coloured platform fascia edge strip facing the tracks
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.06, 0.08), ivory);
    fascia.position.set(0, 0.22, 0.04);
    markTeam(fascia);
    body.add(fascia);

    // --- Porcelain Columns supporting the Thin Curved Concrete Shell Roof ---
    for (const cx of [-1.24, -0.40, 0.44, 1.24]) {
        for (const cz of [-1.10, -0.10]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.82, 10), porcelain);
            col.position.set(cx, 0.66, cz);
            body.add(col);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), copper);
            cap.position.set(cx, 1.04, cz);
            body.add(cap);
        }
    }

    // --- Small Glazed Station Office Booth (center-back) ---
    const office = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.64, 0.56), ivory);
    office.position.set(-0.74, 0.56, -0.82);
    body.add(office);
    const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.06), glassMat);
    windowStrip.position.set(-0.74, 0.64, -0.53);
    body.add(windowStrip);

    // --- Thin Curved 1950s Concrete Shell Barrel-Vault Roof ---
    // `rotateZ(Math.PI / 2)` alone aligns the half-cylinder along X with arch facing +Y
    const vaultGeo = new THREE.CylinderGeometry(0.68, 0.68, 2.86, 20, 1, true, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vaultMat = ivory.clone();
    vaultMat.side = THREE.DoubleSide;
    const vault = new THREE.Mesh(vaultGeo, vaultMat);
    vault.scale.set(1.0, 0.62, 1.0);
    vault.position.set(0, 1.04, -0.58);
    body.add(vault);

    // Team-marked structural arch ribs across the concrete shell
    for (const rx of [-1.24, -0.40, 0.44, 1.24]) {
        const ribGeo = new THREE.TorusGeometry(0.69, 0.045, 6, 20, Math.PI);
        const rib = new THREE.Mesh(ribGeo, ivory);
        rib.rotation.y = Math.PI / 2;
        rib.scale.set(1.0, 0.62, 1.0);
        rib.position.set(rx, 1.04, -0.58);
        if (rx === -0.40 || rx === 0.44) markTeam(rib);
        body.add(rib);
    }

    // --- Neat Insulated Porcelain & Timber Freight Crates (east platform) ---
    const crateSpecs = [
        [0.40, 0.34, -0.80, 0.30, 0.20, 0.26, timber],
        [0.76, 0.34, -0.80, 0.30, 0.20, 0.26, porcelain],
        [0.58, 0.54, -0.80, 0.28, 0.18, 0.24, timber],
        [1.04, 0.34, -0.52, 0.26, 0.20, 0.26, porcelain]
    ];
    for (const [cx, cy, cz, cw, ch, cd, mat] of crateSpecs) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), mat);
        box.position.set(cx, cy, cz);
        body.add(box);
        const band = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.04, cd + 0.02), copper);
        band.position.set(cx, cy + 0.03, cz);
        body.add(band);
    }

    // Vintage brass/enamel platform lamp on west corner
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lampWarm);
    lamp.position.set(-1.30, 0.94, -0.10);
    body.add(lamp);

    // --- Copper/Brass Overhead Electric Hoist Monorail (extending south over rail bed) ---
    const monoRail = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.08, 0.09), copper);
    monoRail.position.set(0.18, 1.00, 0.42);
    body.add(monoRail);
    // Outrigger brackets supporting the monorail from the concrete shell edge
    for (const bx of [-0.56, 0.18, 0.92]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.62), darkSteel);
        arm.position.set(bx, 1.04, 0.14);
        body.add(arm);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.94, 8), porcelain);
        foot.position.set(bx, 0.54, 0.98);
        body.add(foot);
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.62), darkSteel);
        tie.position.set(bx, 1.00, 0.70);
        body.add(tie);
    }

    // Traveling copper hoist trolley + hanging porcelain/timber crate
    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(0.20, 0.92, 0.42);
    body.add(trolleyGroup);

    const hoistBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.20), copper);
    trolleyGroup.add(hoistBody);

    const hoistGroup = new THREE.Group();
    trolleyGroup.add(hoistGroup);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6), railSteel);
    cable.position.set(0, -0.21, 0);
    hoistGroup.add(cable);

    const crateLoad = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.24), porcelain);
    crateLoad.position.set(0, -0.46, 0);
    hoistGroup.add(crateLoad);

    const loadBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.26), copper);
    loadBand.position.set(0, -0.46, 0);
    hoistGroup.add(loadBand);

    // Scaffold, damage scorches, rubble (3x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.56, 720);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.40, 1.48, -0.58, 0.44, false],
        [0.64, 0.44, -0.78, 0.34, false],
        [0.44, 1.48, -0.58, 0.36, true],
        [0.10, 0.24, trackZ, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 721);
    rubble.scale.set(0.92, 0.90, Math.min(0.90, (fullD - 0.1) / fullD));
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
                            trolleyGroup.position.x = 0.18 + Math.sin(phase) * 0.52;
                            hoistGroup.position.y = 0.04 + Math.cos(phase) * 0.14;
                            lampWarm.emissiveIntensity = f % 2 === 0 ? 1.8 : 1.05;
                        } else if (mode === "idle" || mode === "unpowered") {
                            trolleyGroup.position.x = 0.18;
                            hoistGroup.position.y = 0.08;
                            lampWarm.emissiveIntensity = 1.15;
                        } else {
                            trolleyGroup.position.x = 0.18;
                            hoistGroup.position.y = 0.0;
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
