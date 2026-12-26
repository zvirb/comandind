/**
 * Faction A 1950s UNCC Concrete Blast Wall (GA-W14, sprite id `a-1950-blast-wall`, 1x1 tile).
 * Period look (1947-1956 Cold-War containment cordon): heavy stepped grey poured-concrete
 * blast wall segment spanning the full 1x1 tile width (x from -0.5 to +0.5) so adjacent
 * segments join seamlessly. Features a broad sloped outer batter face, thick vertical
 * parapet crest, recessed bolted steel end-joint flanges, riveted steel buttress ribs,
 * painted pale-blue/white UN hazard chevron band, stencilled cordon plate, team-coloured
 * upper parapet identification stripe, and a riveted sliding steel blast-gate leaf on a
 * recessed horizontal track seam (slides open in `active` with flashing amber corner
 * marker lamp; lamp dark in `unpowered`). Spalled concrete scorches and bent exposed rebar
 * appear in `damaged`/`critical`. Zero futuristic tech, screens, or green crystals.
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

function createStencilPlateMaterial(THREE) {
    const w = 128;
    const h = 64;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#7D817B";
    ctx.fillRect(0, 0, w, h);

    // Subtle concrete border frame
    ctx.strokeStyle = "#3E423E";
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Period painted stencilled cordon bars & code
    ctx.fillStyle = "#1E2226";
    ctx.fillRect(14, 16, 44, 6);
    ctx.fillRect(14, 28, 30, 5);
    ctx.font = "bold 28px monospace";
    ctx.fillStyle = "#1C2024";
    ctx.fillText("C4", 72, 42);

    // Rivets at corners
    ctx.fillStyle = "#2A2E33";
    for (const [rx, ry] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.84,
        metalness: 0.14
    });
}

function createWallProfileShape(THREE) {
    // Side cross-section in (Z, Y) extruded along X from -0.5 to +0.5
    const shape = new THREE.Shape();
    shape.moveTo(-0.34, 0.0);
    shape.lineTo(0.36, 0.0);   // broad outer south toe
    shape.lineTo(0.36, 0.14);  // front footing step
    shape.lineTo(0.20, 0.56);  // sloped outer batter face
    shape.lineTo(0.18, 0.74);  // thick vertical parapet top
    shape.lineTo(-0.18, 0.74); // parapet crown
    shape.lineTo(-0.20, 0.54); // rear upper lip
    shape.lineTo(-0.34, 0.14); // rear batter
    shape.closePath();
    return shape;
}

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#9CA098", { seed: 1081, seamCount: 3, rivetDensity: 0.16 });
    const concreteDark = materials.createArmorMaterial("#6E726C", { seed: 1082, seamCount: 2, rivetDensity: 0.14 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1083, seamCount: 2, rivetDensity: 0.42 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2A2F34", { seed: 1084, roughness: 0.50, metalness: 0.68 });
    const gateSteel = materials.createMetalMaterial("#929AA2", { seed: 1085, roughness: 0.36, metalness: 0.72 });
    const rustRebar = materials.createMetalMaterial("#8A5038", { seed: 1086, roughness: 0.72, metalness: 0.48 });
    const unHazardMat = createHazardStripeMaterial(THREE, "#7EC2F8", "#F4F6F8");
    const stencilMat = createStencilPlateMaterial(THREE);

    const lampAmber = materials.createEmissiveMaterial("#FFB830", 1.75);
    const gateSlotGlow = materials.createEmissiveMaterial("#FFD070", 1.35);
    const emissiveMats = [lampAmber, gateSlotGlow];
    const baseEmissiveIntensities = [1.75, 1.35];

    const root = new THREE.Group();

    // Exact 1x1 concrete cordon foundation pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#636661",
        curbColor: "#2C2E2B",
        seed: 1080
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Heavy Stepped Grey Concrete Cordon Segment (full 1x1 X-span: -0.50 to +0.50) ---
    const profileShape = createWallProfileShape(THREE);
    const wallGeo = new THREE.ExtrudeGeometry(profileShape, { depth: 1.0, bevelEnabled: false });
    // Map extrusion X->Z depth, shape X->Z, shape Y->Y by rotating -90 deg around Y
    wallGeo.translate(0, 0, -0.5);
    wallGeo.rotateY(-Math.PI / 2);
    const mainWall = new THREE.Mesh(wallGeo, concrete);
    mainWall.position.set(0, 0.12, 0.0);
    body.add(mainWall);

    // Lower poured-concrete footing apron across full tile width
    const footing = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.10, 0.80), concreteDark);
    footing.position.set(0, 0.16, 0.02);
    body.add(footing);

    // Heavy flat top parapet cap slab joining edge-to-edge
    const parapetCap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.40), concreteDark);
    parapetCap.position.set(0, 0.86, 0.0);
    body.add(parapetCap);

    // --- Team-Coloured UNCC Identification Stripe / Painted Upper Bevel Plate ---
    const teamCrown = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.065, 0.18), bunkerHi);
    teamCrown.position.set(0, 0.89, 0.11);
    markTeam(teamCrown);
    body.add(teamCrown);

    const teamFront = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.11, 0.05), bunkerHi);
    teamFront.position.set(0, 0.77, 0.205);
    markTeam(teamFront);
    body.add(teamFront);

    // --- Painted Blue/White UN Hazard Chevron Band along Lower Batter Skirt ---
    const unBand = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.11, 0.045), unHazardMat);
    unBand.position.set(0, 0.28, 0.372);
    unBand.rotation.x = -0.38;
    body.add(unBand);

    // --- Recessed Bolted Steel End-Joint Flanges (left x = -0.49, right x = +0.49) ---
    for (const sx of [-1, 1]) {
        const flange = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.62, 0.46), darkSteel);
        flange.position.set(sx * 0.484, 0.50, 0.02);
        body.add(flange);

        for (const [by, bz] of [[0.32, 0.18], [0.52, 0.18], [0.70, 0.14], [0.52, -0.14]]) {
            const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.038, 0.038), gateSteel);
            bolt.position.set(sx * 0.488, by, bz);
            body.add(bolt);
        }
    }

    // --- Bolted Steel Buttress Ribs flanking the front batter face ---
    for (const bx of [-0.30, 0.30]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.44, 0.12), darkSteel);
        rib.position.set(bx, 0.41, 0.285);
        rib.rotation.x = -0.36;
        body.add(rib);

        const capBolt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.14), gateSteel);
        capBolt.position.set(bx, 0.22, 0.355);
        body.add(capBolt);
    }

    // --- Stencilled Cordon Numbering Plate (left front face) ---
    const stencilPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.025), stencilMat);
    stencilPlate.position.set(-0.28, 0.56, 0.268);
    stencilPlate.rotation.x = -0.36;
    body.add(stencilPlate);

    // --- Riveted Sliding Steel Blast-Gate Track Seam & Moving Gate Leaf ---
    // Upper & lower horizontal guide rails across the front batter face
    for (const [ry, rz] of [[0.58, 0.255], [0.34, 0.348]]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.038, 0.05), darkSteel);
        rail.position.set(0, ry, rz);
        body.add(rail);
    }

    // Dark recessed interior service/gate slot behind the sliding leaf
    const slotBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.23, 0.03), darkSteel);
    slotBack.position.set(0, 0.46, 0.295);
    slotBack.rotation.x = -0.36;
    body.add(slotBack);

    const slotInnerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.17, 0.022), gateSlotGlow);
    slotInnerGlow.position.set(0, 0.46, 0.305);
    slotInnerGlow.rotation.x = -0.36;
    body.add(slotInnerGlow);

    // Animated riveted sliding steel blast-gate leaf (slides sideways on track in `active`)
    const gateLeaf = new THREE.Group();
    gateLeaf.position.set(0, 0.46, 0.332);
    gateLeaf.rotation.x = -0.36;
    body.add(gateLeaf);

    const leafPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.045), gateSteel);
    gateLeaf.add(leafPanel);
    for (const rx of [-0.10, 0.10]) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.054), darkSteel);
        seam.position.set(rx, 0, 0);
        gateLeaf.add(seam);
    }
    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.072), darkSteel);
    handleBar.position.set(0.06, -0.02, 0.01);
    gateLeaf.add(handleBar);

    // --- Amber Corner Marker Lamp (right parapet bracket) ---
    const lampBracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.06), darkSteel);
    lampBracket.position.set(0.36, 0.93, 0.14);
    body.add(lampBracket);

    const markerLamp = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), lampAmber);
    markerLamp.position.set(0.36, 0.99, 0.14);
    body.add(markerLamp);

    // --- Exposed Bent Rebar Group (visible in `damaged` & `critical`) ---
    const rebarLight = new THREE.Group();
    for (const [rx, ry, rz, rotX, rotZ] of [
        [-0.14, 0.90, 0.14, 0.4, 0.3],
        [0.08, 0.88, 0.12, -0.3, -0.5]
    ]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), rustRebar);
        rod.position.set(rx, ry, rz);
        rod.rotation.set(rotX, 0, rotZ);
        rebarLight.add(rod);
    }
    rebarLight.visible = false;
    body.add(rebarLight);

    const rebarHeavy = new THREE.Group();
    for (const [rx, ry, rz, rotX, rotZ] of [
        [0.24, 0.66, 0.25, 0.8, 0.4],
        [0.18, 0.56, 0.29, 1.1, -0.3],
        [-0.32, 0.90, 0.08, -0.5, 0.6],
        [-0.04, 0.48, 0.34, 0.9, -0.2]
    ]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 6), rustRebar);
        rod.position.set(rx, ry, rz);
        rod.rotation.set(rotX, 0, rotZ);
        rebarHeavy.add(rod);
    }
    rebarHeavy.visible = false;
    body.add(rebarHeavy);

    // Scaffold, flush-seated spall scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.88, 1087);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.06, 0.88, 0.08, 0.18, false],
        [0.20, 0.50, 0.28, 0.16, false],
        [-0.24, 0.88, 0.02, 0.20, true],
        [0.16, 0.34, 0.36, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1088);
    rubble.scale.set(0.88, 0.88, Math.min(0.88, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            rebarLight.visible = false;
            rebarHeavy.visible = false;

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
                            const slide = Math.sin((f / Math.max(1, total - 1)) * Math.PI);
                            gateLeaf.position.x = slide * 0.18;
                            slotInnerGlow.visible = true;
                            gateSlotGlow.emissiveIntensity = 1.05 + Math.sin(phase) * 0.2;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.9;
                        } else if (mode === "idle") {
                            gateLeaf.position.x = 0;
                            slotInnerGlow.visible = false;
                            gateSlotGlow.emissiveIntensity = 0.0;
                            lampAmber.emissiveIntensity = 1.45;
                        } else if (mode === "unpowered") {
                            gateLeaf.position.x = 0;
                            slotInnerGlow.visible = false;
                            gateSlotGlow.emissiveIntensity = 0.0;
                            lampAmber.emissiveIntensity = 0.0;
                        } else {
                            gateLeaf.position.x = mode === "critical" ? 0.05 : 0;
                            slotInnerGlow.visible = false;
                            gateSlotGlow.emissiveIntensity = 0.0;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );

            if (anim === "damaged") {
                rebarLight.visible = true;
            } else if (anim === "critical") {
                rebarLight.visible = true;
                rebarHeavy.visible = true;
            }
        }
    };
}
