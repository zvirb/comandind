/**
 * Faction B NALF Timber Halt (GB-B24, sprite id `b-rail-station`, 3x2 tiles).
 * 1947-1956 period look: open ballast track bed with wooden sleepers & twin
 * cast-steel rails running straight through the middle, timber plank loading
 * platform, tin-roofed shed with team-marked roof banner, hand-cranked steel
 * jib crane swinging an oil drum sling in `active`, and stacked 55-gallon oil drums.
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
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const timber = materials.createArmorMaterial("#6D5136", { seed: 611, seamCount: 4, rivetDensity: 0.12 });
    const plankDark = materials.createArmorMaterial("#4C3824", { seed: 612, seamCount: 3, rivetDensity: 0.08 });
    const tinRoof = materials.createMetalMaterial("#5A5D62", { seed: 613, roughness: 0.62, metalness: 0.58 });
    const shedWall = materials.createArmorMaterial(pal.armorPrimary || "#34373D", { seed: 614, seamCount: 3, rivetDensity: 0.45 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 615, seamCount: 2, rivetDensity: 0.3 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#24272B", { seed: 616, roughness: 0.58, metalness: 0.65 });
    const railSteel = materials.createMetalMaterial("#9BA2AA", { seed: 617, roughness: 0.36, metalness: 0.85 });
    const ballast = materials.createArmorMaterial("#685A4A", { seed: 618, seamCount: 1, rivetDensity: 0.05 });
    const drumRed = materials.createMetalMaterial("#8A3A28", { seed: 619, roughness: 0.55, metalness: 0.5 });
    const drumAmber = materials.createMetalMaterial("#A86E2A", { seed: 620, roughness: 0.52, metalness: 0.5 });

    const lampWarm = materials.createEmissiveMaterial("#FFA640", 1.15);
    const emissiveMats = [lampWarm];
    const baseEmissiveIntensities = [1.15];

    const root = new THREE.Group();

    // Open dusty dirt/gravel ground apron (exact 3x2 tiles)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#5C5246",
        curbColor: "#2C2722",
        seed: 610
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;
    const trackZ = 0.54;

    // --- Straight open rail bed running across the full 3-tile width ---
    const ballastBed = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 0.96), ballast);
    ballastBed.position.set(0, 0.06, trackZ);
    body.add(ballastBed);

    for (let x = -1.32; x <= 1.34; x += 0.24) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.82), plankDark);
        sleeper.position.set(x, 0.095, trackZ);
        body.add(sleeper);
    }

    for (const rz of [trackZ - 0.25, trackZ + 0.25]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.055, 0.06), railSteel);
        rail.position.set(0, 0.13, rz);
        body.add(rail);
    }

    // --- Timber Plank Loading Platform (north side) ---
    // Heavy timber support pilings
    for (const px of [-1.26, -0.42, 0.42, 1.26]) {
        for (const pz of [-1.14, -0.06]) {
            const pile = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.12), plankDark);
            pile.position.set(px, 0.13, pz);
            body.add(pile);
        }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.08, 1.24), timber);
    deck.position.set(0, 0.24, -0.58);
    body.add(deck);
    // Plank seam ribs across deck
    for (let z = -1.10; z <= -0.06; z += 0.20) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.015, 0.03), plankDark);
        seam.position.set(0, 0.285, z);
        body.add(seam);
    }

    // --- Tin-Roofed Goods Shed (east side, mirroring UNCC layout) ---
    const shed = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.60, 0.88), shedWall);
    shed.position.set(0.68, 0.58, -0.68);
    body.add(shed);

    // Corrugated lean-to tin roof sloping south toward tracks
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 1.06), tinRoof);
    roof.rotation.x = 0.16;
    roof.position.set(0.68, 0.92, -0.64);
    body.add(roof);

    // Team-marked canvas banner & roof stripe
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.30), teamAccent);
    banner.rotation.x = 0.16;
    banner.position.set(0.68, 0.97, -0.64);
    markTeam(banner);
    body.add(banner);

    // Open dark doorway
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.06), darkSteel);
    door.position.set(0.68, 0.49, -0.23);
    body.add(door);

    // --- Stacked 55-Gallon Oil Drums (NW corner of platform) ---
    const drumSpecs = [
        [-1.08, -0.82, drumRed],
        [-0.84, -0.86, drumAmber],
        [-0.96, -0.58, drumRed],
        [-1.18, -0.54, darkSteel],
        [-0.72, -0.60, drumAmber],
        [-0.96, -0.82, drumAmber, 0.36]
    ];
    for (const [dx, dz, mat, dyOff = 0] of drumSpecs) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 10), mat);
        drum.position.set(dx, 0.44 + dyOff, dz);
        body.add(drum);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 6, 10), darkSteel);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(dx, 0.59 + dyOff, dz);
        body.add(rim);
    }

    // Oil lantern post beside shed
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.58, 6), plankDark);
    post.position.set(1.30, 0.57, -0.10);
    body.add(post);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lampWarm);
    lantern.position.set(1.30, 0.89, -0.10);
    body.add(lantern);

    // --- Hand-Cranked Steel Jib Crane (west side overlooking rails) ---
    const cx = -0.34;
    const cz = -0.18;
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.24, 8), darkSteel);
    craneBase.position.set(cx, 0.39, cz);
    body.add(craneBase);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(cx, 0.52, cz);
    body.add(cranePivot);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.96, 8), darkSteel);
    mast.position.set(0, 0.46, 0);
    cranePivot.add(mast);

    // Hand crank wheel & team housing cap
    const crankBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), teamAccent);
    crankBox.position.set(0, 0.34, 0);
    markTeam(crankBox);
    cranePivot.add(crankBox);

    // Angled steel jib boom reaching over rail bed
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, 1.18), tinRoof);
    boom.rotation.x = -0.34;
    boom.position.set(0, 0.96, 0.46);
    cranePivot.add(boom);

    // Diagonal brace strut
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.72), darkSteel);
    brace.rotation.x = -0.68;
    brace.position.set(0, 0.66, 0.26);
    cranePivot.add(brace);

    // Hanging cable + oil drum sling (moves up/down in active)
    const slingGroup = new THREE.Group();
    slingGroup.position.set(0, 1.12, 0.96);
    cranePivot.add(slingGroup);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.54, 6), railSteel);
    cable.position.set(0, -0.27, 0);
    slingGroup.add(cable);

    const slungDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), drumAmber);
    slungDrum.rotation.z = Math.PI / 2;
    slungDrum.position.set(0, -0.56, 0);
    slingGroup.add(slungDrum);

    // Scaffold, damage scorches, rubble (3x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.48, 622);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.68, 0.98, -0.64, 0.44, false],
        [-0.92, 0.44, -0.66, 0.34, false],
        [-0.34, 1.24, 0.12, 0.28, true],
        [0.10, 0.24, trackZ, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 623);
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
                            cranePivot.rotation.y = Math.sin(phase) * 0.42;
                            slingGroup.position.y = 1.12 + Math.cos(phase) * 0.14;
                            lampWarm.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.05;
                        } else if (mode === "idle" || mode === "unpowered") {
                            cranePivot.rotation.y = 0.08;
                            slingGroup.position.y = 1.14;
                            lampWarm.emissiveIntensity = 1.15;
                        } else {
                            cranePivot.rotation.y = 0;
                            slingGroup.position.y = 1.08;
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
