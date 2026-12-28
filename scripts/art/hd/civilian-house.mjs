/**
 * Procedural Three.js HD PBR civilian house builder driven by CV32 recipes.
 *
 * Uses shared parts and four-state switcher from `/hd/civilian-parts.mjs` and
 * palette/recipe rules from `/hd/civilian-recipes.mjs`.
 *
 * Paint channels (M43):
 *   - `userData.paintChannel = "wall"`  -> Red channel in `sheet.paint.png`
 *   - `userData.paintChannel = "trim"`  -> Green channel in `sheet.paint.png`
 * Never calls `markTeam()` (`team: false`).
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    MEDICINE_FLAG_COLOR,
    MEDICINE_LAMP_COLOR,
    addChimney,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoofVents,
    addStairs,
    addWashingLine,
    addWaterTank,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial
} from "/hd/civilian-parts.mjs";

/** Tag a mesh or group hierarchy with a paint channel ("wall" or "trim") for M43 tinting. */
export function markPaintChannel(obj, channel) {
    if (!obj || (channel !== "wall" && channel !== "trim")) return obj;
    const apply = (node) => {
        node.userData = node.userData || {};
        node.userData.paintChannel = channel;
    };
    if (obj.isMesh) apply(obj);
    if (typeof obj.traverse === "function") {
        obj.traverse((child) => {
            if (child.isMesh && !child.userData?.nightGlow) apply(child);
        });
    }
    return obj;
}

function makeEmptyStateParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null
    };
}

function addRecipeRoof(THREE, parent, { width, depth, baseY, kit, roofType, wallMat, roofMat, trimMat }) {
    const group = new THREE.Group();
    group.position.y = baseY;
    parent.add(group);

    if (roofType === "gable-side") {
        // Ridge left-to-right; sloped roof faces the street
        const pitchH = Math.min(0.46, depth * 0.42);
        const overhang = 0.08;
        const slopeLen = Math.hypot(depth * 0.5 + overhang, pitchH);
        const angle = Math.atan2(pitchH, depth * 0.5 + overhang);
        for (const side of [-1, 1]) {
            const slope = new THREE.Mesh(new THREE.BoxGeometry(width + overhang * 2, 0.07, slopeLen), roofMat);
            slope.position.set(0, pitchH * 0.5, side * (depth * 0.25 + overhang * 0.25));
            slope.rotation.x = side * angle;
            group.add(slope);
        }
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(width + overhang * 2 + 0.02, 0.08, 0.09), trimMat);
        ridge.position.set(0, pitchH + 0.01, 0);
        group.add(ridge);

        const gShape = new THREE.Shape();
        gShape.moveTo(-depth * 0.5, 0);
        gShape.lineTo(depth * 0.5, 0);
        gShape.lineTo(0, pitchH);
        gShape.closePath();
        const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.06, bevelEnabled: false });
        gGeo.rotateY(Math.PI / 2);
        for (const side of [-1, 1]) {
            const gable = new THREE.Mesh(gGeo, wallMat);
            gable.position.set(side > 0 ? width * 0.5 - 0.06 : -width * 0.5, 0, 0);
            markPaintChannel(gable, "wall");
            group.add(gable);
        }
        return { topY: baseY + pitchH * 0.72, isFlat: false };
    }

    if (roofType === "gable-street" || roofType === "stepped-gable" || roofType === "curved-gable") {
        // Ridge front-to-back; decorative gable faces the street/camera (+Z)
        const pitchH = Math.min(0.48, width * 0.54);
        const overhang = 0.06;
        const slopeLen = Math.hypot(width * 0.5 + overhang, pitchH);
        const angle = Math.atan2(pitchH, width * 0.5 + overhang);
        for (const side of [-1, 1]) {
            const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.07, depth + overhang * 1.4), roofMat);
            slope.position.set(side * (width * 0.25 + overhang * 0.25), pitchH * 0.5, 0);
            slope.rotation.z = -side * angle;
            group.add(slope);
        }
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, depth + overhang * 1.4), trimMat);
        ridge.position.set(0, pitchH + 0.01, 0);
        group.add(ridge);

        const frontZ = depth * 0.5;
        if (roofType === "stepped-gable") {
            const tiers = [
                { w: width + 0.04, h: 0.16, y: 0.08 },
                { w: width * 0.68, h: 0.16, y: 0.24 },
                { w: width * 0.36, h: 0.18, y: 0.40 }
            ];
            for (const side of [-1, 1]) {
                const gz = side > 0 ? frontZ + 0.01 : -frontZ - 0.01;
                for (const t of tiers) {
                    const brick = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, 0.08), wallMat);
                    brick.position.set(0, t.y, gz);
                    markPaintChannel(brick, "wall");
                    group.add(brick);
                    const cap = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.04, 0.03, 0.10), trimMat);
                    cap.position.set(0, t.y + t.h * 0.5 + 0.01, gz);
                    group.add(cap);
                }
            }
        } else if (roofType === "curved-gable") {
            const shape = new THREE.Shape();
            const hw = width * 0.5 + 0.02;
            shape.moveTo(-hw, 0);
            shape.lineTo(hw, 0);
            shape.quadraticCurveTo(hw * 0.72, pitchH * 0.55, hw * 0.26, pitchH * 0.92);
            shape.quadraticCurveTo(0, pitchH + 0.18, -hw * 0.26, pitchH * 0.92);
            shape.quadraticCurveTo(-hw * 0.72, pitchH * 0.55, -hw, 0);
            const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
            for (const side of [-1, 1]) {
                const fg = new THREE.Mesh(geo, wallMat);
                fg.position.set(0, 0, side > 0 ? frontZ - 0.03 : -frontZ - 0.05);
                markPaintChannel(fg, "wall");
                group.add(fg);
            }
        } else {
            const gShape = new THREE.Shape();
            gShape.moveTo(-width * 0.5, 0);
            gShape.lineTo(width * 0.5, 0);
            gShape.lineTo(0, pitchH);
            gShape.closePath();
            const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.07, bevelEnabled: false });
            for (const side of [-1, 1]) {
                const g = new THREE.Mesh(gGeo, wallMat);
                g.position.set(0, 0, side > 0 ? frontZ - 0.04 : -frontZ - 0.03);
                markPaintChannel(g, "wall");
                group.add(g);
            }
        }
        return { topY: baseY + pitchH * 0.75, isFlat: false };
    }

    if (roofType === "hipped") {
        const pitchH = Math.min(0.42, Math.min(width, depth) * 0.52);
        const pyramid = new THREE.Mesh(new THREE.ConeGeometry(Math.max(width, depth) * 0.74, pitchH, 4), roofMat);
        pyramid.rotation.y = Math.PI / 4;
        pyramid.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
        pyramid.position.set(0, pitchH * 0.5, 0);
        group.add(pyramid);
        return { topY: baseY + pitchH * 0.65, isFlat: false };
    }

    if (roofType === "mansard") {
        const skirtH = 0.28;
        const skirt = new THREE.Mesh(
            new THREE.CylinderGeometry(Math.max(width, depth) * 0.54, Math.max(width, depth) * 0.72, skirtH, 4),
            roofMat
        );
        skirt.rotation.y = Math.PI / 4;
        skirt.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
        skirt.position.set(0, skirtH * 0.5, 0);
        group.add(skirt);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.06, depth * 0.74), trimMat);
        cap.position.set(0, skirtH + 0.02, 0);
        group.add(cap);
        return { topY: baseY + skirtH + 0.04, isFlat: true };
    }

    // flat-edge or dome base
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 0.06, depth - 0.06), roofMat);
    deck.position.y = 0.03;
    group.add(deck);

    const pH = 0.14;
    const pT = 0.07;
    for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, pH, pT), wallMat);
        p.position.set(0, pH * 0.5, sz * (depth * 0.5 - pT * 0.4));
        markPaintChannel(p, "wall");
        group.add(p);
    }
    for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, depth + 0.03), wallMat);
        p.position.set(sx * (width * 0.5 - pT * 0.4), pH * 0.5, 0);
        markPaintChannel(p, "wall");
        group.add(p);
    }

    if (kit.id === "coastal-stone") {
        const beamMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.92 });
        for (let i = 0; i < 4; i++) {
            const x = -width * 0.36 + (width * 0.72 * i) / 3;
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.12), beamMat);
            beam.position.set(x, -0.04, depth * 0.5 + 0.02);
            group.add(beam);
        }
    }

    if (roofType === "dome") {
        const r = Math.min(width, depth) * 0.34;
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            wallMat
        );
        dome.position.set(0, 0.06, -0.04);
        markPaintChannel(dome, "wall");
        group.add(dome);
        const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.14, 6), trimMat);
        finial.position.set(0, r + 0.11, -0.04);
        group.add(finial);
    }

    return { topY: baseY + 0.07, isFlat: true };
}

/**
 * Build a complete procedural HD civilian house from a CV32 recipe spec.
 */
export function buildCivilianHouse(THREE, materials, spec) {
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeEmptyStateParts();

    const widthTiles = spec.widthTiles || 1;
    const heightTiles = spec.depthTiles || 1;
    const plate = createCivilianGroundPlate(THREE, materials, widthTiles, heightTiles, {
        kitId: kit.id,
        seed: spec.seed
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const massing = spec.massing || "full";
    const w = widthTiles * (massing === "narrow" ? 0.60 : 0.78);
    const d = heightTiles * (massing === "narrow" ? 0.66 : 0.76) * Z_DEPTH_SCALE;
    const floorH = spec.kitId === "coastal-stone" ? 0.48 : 0.50;
    const h = spec.floors * floorH;
    const baseY = 0.10;

    // Neutral light-valued walls so the 2-channel paint mask multiplies cleanly (M43)
    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[0], {
        seed: spec.seed,
        repeatX: 1,
        repeatY: Math.max(1, spec.floors)
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: kit.trimColor, roughness: 0.86, metalness: 0.05 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92, metalness: 0.03 });
    const roofMat = new THREE.MeshStandardMaterial({
        color: kit.roofColor,
        roughness: kit.roofStyle === "composite" ? 0.56 : 0.88,
        metalness: kit.roofStyle === "composite" ? 0.18 : 0.04
    });

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, 0);
    markPaintChannel(shell, "wall");
    body.add(shell);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.10, d + 0.04), plinthMat);
    plinth.position.set(0, baseY + 0.05, 0);
    body.add(plinth);

    // Subtle floor string courses for multi-storey houses
    for (let f = 1; f < spec.floors; f++) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.035, d + 0.04), trimMat);
        band.position.set(0, baseY + f * floorH, 0);
        body.add(band);
    }

    // Subtle age/wear stain patches proportional to spec.wear
    if (spec.wear > 0.25) {
        const stainMat = new THREE.MeshStandardMaterial({
            color: "#363029",
            transparent: true,
            opacity: Math.min(0.45, (spec.wear - 0.2) * 0.55),
            roughness: 1.0
        });
        const grime = new THREE.Mesh(new THREE.BoxGeometry(w + 0.015, 0.16, d + 0.015), stainMat);
        grime.position.set(0, baseY + 0.14, 0);
        body.add(grime);
    }

    const frontZ = d * 0.5;
    const doorX = spec.doorSide === "left" ? -0.17 : 0.17;
    const winX = -doorX;

    // Ground floor door + adjacent window
    const doorGroup = addDoor(THREE, body, parts, {
        x: doorX,
        y: baseY + 0.19,
        z: frontZ + 0.01,
        width: 0.17,
        height: 0.28,
        kit,
        withLamp: !spec.fixedParts?.policeLamp && !spec.fixedParts?.doctorDoor
    });
    markPaintChannel(doorGroup, "trim");

    const gfWin = addWindow(THREE, body, parts, {
        x: winX,
        y: baseY + 0.27,
        z: frontZ + 0.01,
        width: 0.19,
        height: 0.21,
        kit,
        withShutters: spec.hasShutters
    });
    markPaintChannel(gfWin, "trim");

    // Front treatment variations
    if (spec.front === "steps") {
        addStairs(THREE, body, { x: doorX, y: baseY, z: frontZ + 0.01, width: 0.30, steps: 3, color: kit.trimColor });
    } else if (spec.front === "shop") {
        const shopAwning = new THREE.Mesh(
            new THREE.BoxGeometry(w - 0.04, 0.036, 0.24),
            new THREE.MeshStandardMaterial({ color: kit.awningColors[0], roughness: 0.85 })
        );
        shopAwning.position.set(0, baseY + 0.42, frontZ + 0.10);
        shopAwning.rotation.x = 0.32;
        markPaintChannel(shopAwning, "trim");
        body.add(shopAwning);
    } else if (spec.front === "bay-window" && spec.floors >= 2) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.14), wallMat);
        bay.position.set(winX, baseY + 0.27, frontZ + 0.07);
        markPaintChannel(bay, "wall");
        body.add(bay);
        const bayCap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.17), roofMat);
        bayCap.position.set(winX, baseY + 0.47, frontZ + 0.08);
        body.add(bayCap);
    } else if (spec.front === "balcony" && spec.floors >= 2) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.04, 0.16), trimMat);
        slab.position.set(0, baseY + floorH + 0.02, frontZ + 0.08);
        body.add(slab);
        const rail = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.70, 0.10, 0.025),
            new THREE.MeshStandardMaterial({ color: "#33383E", roughness: 0.6, metalness: 0.5 })
        );
        rail.position.set(0, baseY + floorH + 0.09, frontZ + 0.14);
        markPaintChannel(rail, "trim");
        body.add(rail);
    }

    // Upper-floor windows
    for (let f = 1; f < spec.floors; f++) {
        const wy = baseY + f * floorH + 0.26;
        for (const wx of [-0.18, 0.18]) {
            const ug = addWindow(THREE, body, parts, {
                x: wx,
                y: wy,
                z: frontZ + 0.01,
                width: 0.17,
                height: 0.20,
                kit,
                withShutters: spec.hasShutters
            });
            markPaintChannel(ug, "trim");
        }
        const sg = addWindow(THREE, body, parts, {
            x: w * 0.5 + 0.01,
            y: wy,
            z: 0,
            width: 0.18,
            height: 0.20,
            kit,
            withShutters: false,
            rotY: Math.PI / 2
        });
        markPaintChannel(sg, "trim");
    }

    // Optional explicit gameplay-readable fixedParts (NEVER random)
    if (spec.fixedParts?.policeLamp) {
        addLamp(THREE, body, parts, {
            x: doorX,
            y: baseY + 0.42,
            z: frontZ + 0.05,
            color: "#69B4F5",
            scale: 1.35
        });
    }
    if (spec.fixedParts?.doctorDoor) {
        const marker = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.12, 0.025),
            new THREE.MeshStandardMaterial({ color: MEDICINE_FLAG_COLOR, roughness: 0.65 })
        );
        marker.position.set(doorX + (doorX < 0 ? -0.14 : 0.14), baseY + 0.34, frontZ + 0.05);
        body.add(marker);
        addLamp(THREE, body, parts, {
            x: doorX,
            y: baseY + 0.42,
            z: frontZ + 0.05,
            color: MEDICINE_LAMP_COLOR,
            scale: 1.35
        });
    }

    // Roof & extras
    const { topY, isFlat } = addRecipeRoof(THREE, body, {
        width: w,
        depth: d,
        baseY: baseY + h,
        kit,
        roofType: spec.roof,
        wallMat,
        roofMat,
        trimMat
    });

    if (spec.chimneySide && spec.chimneySide !== "none") {
        const cx = spec.chimneySide === "left" ? -w * 0.30 : w * 0.30;
        addChimney(THREE, body, parts, { x: cx, y: topY - 0.04, z: -d * 0.22, height: 0.28, kit });
    }

    if (spec.roofExtra === "water-tank" && isFlat) {
        addWaterTank(THREE, body, { x: 0.18, y: topY, z: -0.14, kit });
    } else if (spec.roofExtra === "washing-line" && isFlat && spec.roof !== "dome") {
        addWashingLine(THREE, body, parts, { x: 0.06, y: topY, z: 0.08, span: 0.40 });
    } else if (spec.roofExtra === "vents") {
        addRoofVents(THREE, body, { x: 0.16, y: topY, z: 0.12, kit, count: 1 });
    } else if (spec.roofExtra === "dormer" && !isFlat && spec.roof !== "stepped-gable" && spec.roof !== "curved-gable") {
        const dormer = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.22), wallMat);
        dormer.position.set(0, baseY + h + 0.18, d * 0.22);
        markPaintChannel(dormer, "wall");
        body.add(dormer);
        const dCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.26), roofMat);
        dCap.position.set(0, baseY + h + 0.30, d * 0.22);
        body.add(dCap);
    }

    // Optional coastal rooftop terrace room / stair-head box for varied silhouettes
    if (massing === "terrace-left" || massing === "terrace-right") {
        const tx = massing === "terrace-left" ? -w * 0.22 : w * 0.22;
        const turret = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.34, d * 0.46), wallMat);
        turret.position.set(tx, baseY + h + 0.18, -d * 0.18);
        markPaintChannel(turret, "wall");
        body.add(turret);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.05, d * 0.50), trimMat);
        cap.position.set(tx, baseY + h + 0.36, -d * 0.18);
        body.add(cap);
    }

    // CV34: full 4-side rear/side details (back door, side windows, corner drainpipes)
    addRearAndSideDetails(THREE, body, parts, {
        x: 0,
        y0: baseY,
        z: 0,
        w,
        d,
        h,
        kit,
        sideWindows: spec.floors >= 2 ? 2 : 1,
        backDoor: true
    });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch);
    body.add(cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, widthTiles, heightTiles, {
        kitId: kit.id,
        seed: (spec.seed || 1) + 37
    });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);

    return { root, parts, spec, applyPose };
}
