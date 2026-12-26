/**
 * Faction A UNCC Freight Siding (GA-B24, sprite id `a-rail-station`, 3x2 tiles).
 * 1947-1956 period look: open gravel ballast bed with timber sleepers and twin
 * cast-steel rails running straight through the middle, raised concrete loading
 * platform, riveted olive-steel gantry crane with traveling trolley & crate sling,
 * corrugated steel goods shed with team-marked fascia, and stacked wood ammo boxes.
 * Needs no power (`unpowered` keeps the calm idle look).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7D807D", { seed: 511, seamCount: 3, rivetDensity: 0.2 });
    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 512, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 513, seamCount: 2, rivetDensity: 0.55 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 514, roughness: 0.44, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 515, roughness: 0.56, metalness: 0.65 });
    const railSteel = materials.createMetalMaterial("#9FA6AE", { seed: 516, roughness: 0.34, metalness: 0.85 });
    const timber = materials.createArmorMaterial("#5E452E", { seed: 517, seamCount: 2, rivetDensity: 0.1 });
    const ballast = materials.createArmorMaterial("#63605A", { seed: 518, seamCount: 1, rivetDensity: 0.05 });
    const ammoBox = materials.createArmorMaterial("#6B6E4A", { seed: 519, seamCount: 2, rivetDensity: 0.25 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#262A2E");

    const lampAmber = materials.createEmissiveMaterial("#FFB347", 1.15);
    const emissiveMats = [lampAmber];
    const baseEmissiveIntensities = [1.15];

    const root = new THREE.Group();

    // Open low gravel/concrete ground apron (exact 3x2 tiles)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#5E5D57",
        curbColor: "#333432",
        seed: 510
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~2.828
    const trackZ = 0.54;

    // --- Straight open rail bed running across the full 3-tile width (open edges) ---
    const ballastBed = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 0.96), ballast);
    ballastBed.position.set(0, 0.06, trackZ);
    body.add(ballastBed);

    // Timber railway sleepers
    for (let x = -1.32; x <= 1.34; x += 0.24) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.80), timber);
        sleeper.position.set(x, 0.095, trackZ);
        body.add(sleeper);
    }

    // Twin cast-steel rails running edge to edge
    for (const rz of [trackZ - 0.25, trackZ + 0.25]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.055, 0.06), railSteel);
        rail.position.set(0, 0.13, rz);
        body.add(rail);
    }

    // --- Raised Concrete Loading Platform (north side, open ends for access) ---
    const platform = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.22, 1.24), concrete);
    platform.position.set(0, 0.14, -0.58);
    body.add(platform);

    // Yellow/black safety lip facing the rails
    const lip = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.04, 0.12), hazardMat);
    lip.position.set(0, 0.26, -0.02);
    body.add(lip);

    // --- Riveted Corrugated-Steel Goods Shed (NW corner) ---
    const shed = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 0.90), armorPrimary);
    shed.position.set(-0.62, 0.54, -0.68);
    body.add(shed);

    // Low pitched shed roof (two slopes)
    for (const side of [-1, 1]) {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.07, 0.52), metal);
        roof.rotation.x = side * 0.22;
        roof.position.set(-0.62, 0.90, -0.68 + side * 0.22);
        body.add(roof);
    }

    // Team-colour painted fascia stripe & roof ID patch
    const roofMark = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.26), armorHighlight);
    roofMark.position.set(-0.62, 0.97, -0.68);
    markTeam(roofMark);
    body.add(roofMark);

    // Sliding steel freight doors facing the tracks
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.07), darkSteel);
    doorFrame.position.set(-0.62, 0.46, -0.22);
    body.add(doorFrame);

    // --- Stacked Wooden Ammunition Boxes (NE corner on platform) ---
    const crateSpecs = [
        [0.42, 0.34, -0.82, 0.34, 0.18, 0.24],
        [0.80, 0.34, -0.84, 0.34, 0.18, 0.24],
        [0.60, 0.52, -0.83, 0.32, 0.18, 0.22],
        [0.44, 0.34, -0.46, 0.30, 0.16, 0.22],
        [0.78, 0.34, -0.46, 0.30, 0.16, 0.22]
    ];
    for (const [cx, cy, cz, cw, ch, cd] of crateSpecs) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), ammoBox);
        box.position.set(cx, cy, cz);
        body.add(box);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.04, cd + 0.02), darkSteel);
        strap.position.set(cx, cy + 0.02, cz);
        body.add(strap);
    }

    // Small lantern pole on platform edge
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.62, 6), darkSteel);
    pole.position.set(-1.30, 0.54, -0.10);
    body.add(pole);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lampAmber);
    lantern.position.set(-1.30, 0.88, -0.10);
    body.add(lantern);

    // --- Riveted Steel Gantry Crane straddling platform & rail siding (east side) ---
    const gx = 0.70;
    for (const [lx, lz] of [[gx - 0.52, -0.14], [gx + 0.52, -0.14], [gx - 0.52, 1.12], [gx + 0.52, 1.12]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.24, 0.11), darkSteel);
        leg.position.set(lx, 0.68, lz);
        body.add(leg);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.20), metal);
        foot.position.set(lx, 0.10, lz);
        body.add(foot);
    }
    // Cross-beams overhead bridging tracks
    for (const lx of [gx - 0.52, gx + 0.52]) {
        const span = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.38), armorPrimary);
        span.position.set(lx, 1.32, 0.49);
        body.add(span);
    }
    const girder = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 0.20), armorHighlight);
    girder.position.set(gx, 1.38, trackZ);
    markTeam(girder);
    body.add(girder);

    // Animated traveling trolley & suspended freight crate
    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(gx, 1.26, trackZ);
    body.add(trolleyGroup);

    const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.28), darkSteel);
    trolleyGroup.add(trolley);

    const hoistGroup = new THREE.Group();
    trolleyGroup.add(hoistGroup);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 6), railSteel);
    cable.position.set(0, -0.28, 0);
    hoistGroup.add(cable);

    const slingCrate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), ammoBox);
    slingCrate.position.set(0, -0.60, 0);
    hoistGroup.add(slingCrate);

    // Scaffold, damage scorches, rubble (3x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.55, 520);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.62, 0.96, -0.68, 0.42, false],
        [0.68, 0.28, -0.76, 0.34, false],
        [0.70, 1.44, trackZ, 0.30, true],
        [-0.10, 0.24, trackZ, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 521);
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
                            trolleyGroup.position.x = gx + Math.sin(phase) * 0.30;
                            hoistGroup.position.y = 0.06 + Math.cos(phase) * 0.18;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 1.8 : 1.05;
                        } else if (mode === "idle" || mode === "unpowered") {
                            // Needs no power: unpowered keeps calm idle look
                            trolleyGroup.position.x = gx;
                            hoistGroup.position.y = 0.08;
                            lampAmber.emissiveIntensity = 1.15;
                        } else {
                            trolleyGroup.position.x = gx;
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
