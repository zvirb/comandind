/**
 * Faction C 1950s GEC Central Assay Institute (GC-W01, sprite id `c-1950-assay-institute`, 5x5 tiles).
 * Period look (1947-1956 ETH Zurich and Geneva scientific institutes):
 * modernist alpine granite-and-ivory circular central rotunda pavilion flanked
 * by two sweeping curved laboratory wings with tall steel-mullioned ribbon
 * windows, rooftop optical rangefinder observatory dome (rotates smoothly in
 * `idle`/`active`), wide south precision crane bay (gantry trolley traverses in
 * `active`, visibly fits heavy 1950s vehicles), and an east-flank diesel
 * generator room with silencer drum and cylindrical brick-and-steel stack.
 * NO Cherenkovite crystal core at Tier 1 and NO bare copper (reserved for Tiers 3-4).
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

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 861, seamCount: 3, rivetDensity: 0.16 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 862, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 863, seamCount: 4, rivetDensity: 0.14 });
    const slateRoof = materials.createArmorMaterial("#4E565D", { seed: 864, seamCount: 3, rivetDensity: 0.18 });
    const stainless = materials.createMetalMaterial("#CED6DC", { seed: 865, roughness: 0.46, metalness: 0.48 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#343B42", { seed: 866, roughness: 0.48, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 867, roughness: 0.36, metalness: 0.78 });
    const alpineBrick = materials.createArmorMaterial("#8C6755", { seed: 868, seamCount: 4, rivetDensity: 0.08 });
    const timber = materials.createArmorMaterial("#7A6144", { seed: 869, seamCount: 2, rivetDensity: 0.08 });
    const glassMat = new THREE.MeshStandardMaterial({
        color: "#9EC2D8",
        roughness: 0.16,
        metalness: 0.35,
        transparent: true,
        opacity: 0.72
    });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9AE38", "#2B3137");

    const labWarm = materials.createEmissiveMaterial("#FFE1A0", 1.15);
    const craneLamp = materials.createEmissiveMaterial("#FFCC66", 1.35);
    const domeBeacon = materials.createEmissiveMaterial("#FF4B3E", 1.75);
    const emissiveMats = [labWarm, craneLamp, domeBeacon];
    const baseEmissiveIntensities = [1.15, 1.35, 1.75];

    const root = new THREE.Group();

    // Clean alpine stone compound apron (exact 5x5 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#85857E",
        curbColor: "#3D4245",
        seed: 860
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Formal circular granite courtyard plinth centred beneath the rotunda & wings
    const courtyard = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.30, 0.06, 28), granite);
    courtyard.position.set(0, 0.09, -0.36);
    body.add(courtyard);

    // Subtle team-marked courtyard compass medallion (distinct from UNCC & NALF)
    const emblemRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.62, 24), ivoryHi);
    emblemRing.rotation.x = -Math.PI / 2;
    emblemRing.position.set(0, 0.125, 0.56);
    markTeam(emblemRing);
    body.add(emblemRing);

    // --- Sweeping Curved Modernist Laboratory Wings (West & East arcs) ---
    function addCurvedLabWing(side) {
        const wingCount = 5;
        const arcRadius = 1.62;
        const centerZ = -0.36;
        const startAngle = side < 0 ? Math.PI * 0.72 : Math.PI * 0.28;
        const endAngle = side < 0 ? Math.PI * 1.18 : -Math.PI * 0.18;

        for (let i = 0; i < wingCount; i++) {
            const t = i / (wingCount - 1);
            const ang = startAngle + (endAngle - startAngle) * t;
            const wx = Math.cos(ang) * arcRadius;
            const wz = centerZ - Math.sin(ang) * (arcRadius * 0.86);

            const seg = new THREE.Group();
            seg.position.set(wx, 0.10, wz);
            seg.rotation.y = Math.atan2(wx, wz - centerZ) + Math.PI / 2;

            // Alpine granite foundation plinth
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.72), granite);
            plinth.position.set(0, 0.13, 0);
            seg.add(plinth);

            // Ivory modernist concrete laboratory wall
            const wall = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.76, 0.68), ivory);
            wall.position.set(0, 0.64, 0);
            seg.add(wall);

            // Tall steel-mullioned ribbon windows (both exterior and courtyard faces)
            for (const fz of [-0.345, 0.345]) {
                const winGlow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.04), labWarm);
                winGlow.position.set(0, 0.68, fz);
                seg.add(winGlow);
                const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.06), darkSteel);
                mullion.position.set(0, 0.68, fz);
                seg.add(mullion);
            }

            // Cantilevered slate-ivory flat modernist roof slab
            const roof = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.82), slateRoof);
            roof.position.set(0, 1.06, 0);
            seg.add(roof);

            // Team-marked crisp cornice band on outer roofline
            const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.84), ivoryHi);
            trim.position.set(0, 1.12, 0);
            markTeam(trim);
            seg.add(trim);

            body.add(seg);
        }
    }
    addCurvedLabWing(-1);
    addCurvedLabWing(1);

    // --- Central Circular Rotunda Pavilion (north-centre) ---
    const rotZ = -1.24;
    const rotBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.38, 24), granite);
    rotBase.position.set(0, 0.28, rotZ);
    body.add(rotBase);

    const rotDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.12, 1.14, 24), ivory);
    rotDrum.position.set(0, 1.02, rotZ);
    body.add(rotDrum);

    // Ring of tall vertical steel-mullioned clerestory windows around the rotunda
    for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const winG = new THREE.Group();
        winG.position.set(Math.sin(a) * 1.10, 1.04, rotZ + Math.cos(a) * 1.10);
        winG.rotation.y = a;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.06), labWarm);
        winG.add(pane);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.58, 0.08), darkSteel);
        winG.add(frame);
        body.add(winG);
    }

    // Stepped modernist roof collar + team-coloured fascia ring
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.20, 1.16, 0.14, 24), slateRoof);
    collar.position.set(0, 1.64, rotZ);
    body.add(collar);

    const collarBand = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.10, 24), ivoryHi);
    collarBand.position.set(0, 1.72, rotZ);
    markTeam(collarBand);
    body.add(collarBand);

    // Rotunda parapet base supporting observatory dome
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.90, 0.34, 24), granite);
    domeBase.position.set(0, 1.92, rotZ);
    body.add(domeBase);

    // --- Rooftop Optical Rangefinder Observatory Dome (rotates in idle/active) ---
    const domePivot = new THREE.Group();
    domePivot.position.set(0, 2.08, rotZ);
    body.add(domePivot);

    const domeShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.84, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        stainless
    );
    domePivot.add(domeShell);

    // Crisp structural steel meridian ribs across dome
    for (let r = 0; r < 6; r++) {
        const rib = new THREE.Mesh(
            new THREE.TorusGeometry(0.845, 0.032, 6, 20, Math.PI),
            darkSteel
        );
        rib.rotation.y = (r / 6) * Math.PI;
        domePivot.add(rib);
    }

    // Recessed shutter aperture & dark viewing slit
    const slitHousing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.68, 0.56), darkSteel);
    slitHousing.position.set(0, 0.34, 0.56);
    domePivot.add(slitHousing);

    // Twin stereoscopic brass-rimmed optical rangefinder lenses
    for (const lx of [-0.11, 0.11]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.34, 12), brass);
        tube.rotation.x = Math.PI / 2 - 0.18;
        tube.position.set(lx, 0.38, 0.88);
        domePivot.add(tube);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), glassMat);
        lens.rotation.x = Math.PI / 2 - 0.18;
        lens.position.set(lx, 0.41, 1.04);
        domePivot.add(lens);
    }

    // Classic mechanical anemometer / beacon mast on dome apex
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.34, 6), darkSteel);
    spire.position.set(0, 0.96, 0);
    domePivot.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), domeBeacon);
    beacon.position.set(0, 1.14, 0);
    domePivot.add(beacon);

    // --- East Courtyard Flank: Diesel Generator Room, Silencer Drum & Brick Stack ---
    const genRoom = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 1.24), granite);
    genRoom.position.set(1.76, 0.44, 1.18);
    body.add(genRoom);
    const genRoof = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.10, 1.32), slateRoof);
    genRoof.position.set(1.76, 0.84, 1.18);
    body.add(genRoof);
    const genLouvers = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.78), darkSteel);
    genLouvers.position.set(1.29, 0.48, 1.18);
    body.add(genLouvers);

    // Horizontal riveted steel exhaust silencer drum
    const silencer = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 12), darkSteel);
    silencer.rotation.x = Math.PI / 2;
    silencer.position.set(1.76, 1.04, 1.18);
    body.add(silencer);

    // Cylindrical alpine brick-and-steel diesel exhaust stack
    const stackBrick = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.56, 14), alpineBrick);
    stackBrick.position.set(1.88, 1.62, 0.78);
    body.add(stackBrick);
    const stackCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 14), darkSteel);
    stackCollar.position.set(1.88, 2.38, 0.78);
    body.add(stackCollar);
    const stackBand = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.10, 14), ivoryHi);
    stackBand.position.set(1.88, 2.12, 0.78);
    markTeam(stackBand);
    body.add(stackBand);

    // --- West Courtyard Flank: Glazed Assay Sample Pavilion & Crated Apparatus ---
    const westApron = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 1.36), granite);
    westApron.position.set(-1.74, 0.12, 1.34);
    body.add(westApron);
    for (const [cx, cy, cz, cw, ch, cd, mat] of [
        [-1.82, 0.29, 1.08, 0.42, 0.28, 0.34, timber],
        [-1.82, 0.29, 1.52, 0.36, 0.28, 0.36, ivory],
        [-1.56, 0.25, 1.72, 0.32, 0.20, 0.28, timber]
    ]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), mat);
        c.position.set(cx, cy, cz);
        body.add(c);
    }

    // --- Wide South Precision Crane Bay (visibly fits heavy 1950s vehicles) ---
    const bayX = -0.10;
    const bayZ = 1.98;
    const bayApron = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.05, 2.14), slateRoof);
    bayApron.position.set(bayX, 0.10, bayZ - 0.12);
    body.add(bayApron);

    const bayThreshold = new THREE.Mesh(new THREE.BoxGeometry(2.30, 0.055, 0.22), hazardMat);
    bayThreshold.position.set(bayX, 0.11, bayZ + 0.86);
    body.add(bayThreshold);

    // Crisp modernist concrete gantry portals (wide 2.08 tile opening)
    for (const px of [bayX - 1.12, bayX + 1.12]) {
        const southCol = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.48, 0.22), ivory);
        southCol.position.set(px, 0.82, bayZ + 0.68);
        body.add(southCol);
        const northCol = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.48, 0.22), ivory);
        northCol.position.set(px, 0.82, bayZ - 0.72);
        body.add(northCol);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 1.62), darkSteel);
        rail.position.set(px, 1.56, bayZ - 0.02);
        body.add(rail);
        // Warning bay lamp
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), craneLamp);
        lamp.position.set(px, 1.24, bayZ + 0.82);
        body.add(lamp);
    }

    // Precision stainless gantry bridge & travelling hoist trolley
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.20, 0.28), stainless);
    bridge.position.set(bayX, 1.68, bayZ + 0.14);
    body.add(bridge);
    const bridgeStripe = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.07, 0.30), ivoryHi);
    bridgeStripe.position.set(bayX, 1.72, bayZ + 0.14);
    markTeam(bridgeStripe);
    body.add(bridgeStripe);

    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(bayX, 1.50, bayZ + 0.14);
    body.add(trolleyGroup);
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.32), darkSteel);
    trolleyGroup.add(trolley);

    const hoistGroup = new THREE.Group();
    trolleyGroup.add(hoistGroup);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 6), stainless);
    cable.position.set(0, -0.28, 0);
    hoistGroup.add(cable);
    const instrumentCrate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.36), timber);
    instrumentCrate.position.set(0, -0.60, 0);
    hoistGroup.add(instrumentCrate);
    const crateBrass = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.38), brass);
    crateBrass.position.set(0, -0.60, 0);
    hoistGroup.add(crateBrass);

    // Scaffold, damage scorches, rubble (exact 5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.8, 870);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 2.95, rotZ, 0.64, false],
        [1.46, 1.24, -0.62, 0.54, false],
        [bayX, 1.78, bayZ + 0.14, 0.62, true],
        [-1.42, 1.24, -0.58, 0.56, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 871);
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
                        if (mode === "idle") {
                            domePivot.rotation.y = Math.sin(phase) * 0.42;
                            trolleyGroup.position.x = bayX;
                            hoistGroup.position.y = 0.08;
                            domeBeacon.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.6;
                        } else if (mode === "active") {
                            domePivot.rotation.y = phase * 0.5 + 0.25;
                            trolleyGroup.position.x = bayX + Math.sin(phase) * 0.64;
                            hoistGroup.position.y = 0.04 + Math.cos(phase) * 0.18;
                            domeBeacon.emissiveIntensity = f % 2 === 0 ? 3.0 : 0.8;
                            craneLamp.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.1;
                        } else {
                            domePivot.rotation.y = 0;
                            trolleyGroup.position.x = bayX;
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
