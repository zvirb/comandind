/**
 * Faction C 1950s GEC Wire-Guided Missile Post (GC-W28, sprite id `c-1950-wire-guided-post`, 1x1 tiles, headroom 1.0).
 * Real-world inspiration: Nord SS.10 (1955) and Swiss/German Cobra wire-guided anti-tank missiles in an alpine cell.
 * - Clean 1x1 Gotthard-granite mounting pad with stepped slate-ivory (`#DED8C8`) concrete cell and hollow
 *   4-strip `#EDE9DD` `markTeam` roof-rim trim (never filling the whole slab).
 * - West-rear corner: chamfered dark-steel sighting hood with sloped optical blue-grey glass (`#6B93AB`)
 *   binoculars visor backed by subtle warm lamp light (dark when `unpowered`).
 * - Front-right recessed launch bay: twin short cruciform-winged SS.10/Cobra missiles (`#EDE9DD` bodies,
 *   `#4D565E` cruciform wings, copper tail wire bobbins) on short angled steel rails under a hinged
 *   dark-steel (`#32383E`) blast flap:
 *     - `unpowered`: flap hinged CLOSED over the bay, sighting lamp dark.
 *     - `idle`: flap swung OPEN, cleanly exposing both winged missiles poised on rails.
 *     - `active`: flap open; alternating missile lunges forward (`f === 2` left, `f === 4` right, guarded
 *       during `build`) with crisp orange rocket-motor flash, smoke puff, and glinting thin guidance wire.
 * - Coils and brass/copper spools of thin guidance wire stacked beside the launch apron (bare copper allowed in T3).
 * - Apex <= 0.86 inside `headroomTiles: 1.0`.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2851, seamCount: 2, rivetDensity: 0.14, wear: 0.24 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2852, seamCount: 1, rivetDensity: 0.08, wear: 0.16 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2853, seamCount: 2, rivetDensity: 0.12, wear: 0.36 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2854, seamCount: 2, rivetDensity: 0.18, wear: 0.28 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2855, roughness: 0.28, metalness: 0.80 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2856, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2857, roughness: 0.30, metalness: 0.82 });
    const copper = materials.createMetalMaterial("#B87348", { seed: 2858, roughness: 0.32, metalness: 0.80 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.14, metalness: 0.44 });

    const visorWarm = materials.createEmissiveMaterial("#FFE8AD", 1.25);
    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.5);
    const flashOuter = materials.createEmissiveMaterial("#FF8022", 2.7);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#D8D6CF",
        roughness: 0.94,
        metalness: 0.0,
        transparent: true,
        opacity: 0.68
    });

    const emissiveMats = [visorWarm];
    const baseEmissiveIntensities = [1.25];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Granite 1x1 Mounting Pad ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7C7F7D",
        curbColor: "#3A3F42",
        seed: 2850
    });
    plate.scale.set(0.94, 1.0, 0.94);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // --- 2. Low Precast Slate-Ivory Concrete Cell ---
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 0.96), granite);
    plinth.position.set(0, 0.14, 0);
    body.add(plinth);

    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.28, 0.86), ivory);
    cell.position.set(0, 0.32, 0);
    body.add(cell);

    // Recessed slate roof slab + hollow 4-strip `#EDE9DD` `markTeam` trim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.045, 0.88), slate);
    roof.position.set(0, 0.47, 0);
    body.add(roof);
    for (const side of [-1, 1]) {
        const tNS = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.036, 0.038), ivoryHi);
        tNS.position.set(0, 0.475, side * 0.44);
        markTeam(tNS);
        body.add(tNS);
        const tEW = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.84), ivoryHi);
        tEW.position.set(side * 0.41, 0.475, 0);
        markTeam(tEW);
        body.add(tEW);
    }

    // Rear service hatch
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.035), darkSteel);
    hatch.position.set(-0.14, 0.30, -0.44);
    body.add(hatch);

    // --- 3. Optical Glass Sighting Hood (West-Rear) ---
    const hood = new THREE.Group();
    hood.position.set(-0.20, 0.49, -0.14);
    body.add(hood);

    const hoodBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 6), ivory);
    hoodBase.position.set(0, 0.07, 0);
    hood.add(hoodBase);
    const hoodCap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.165, 0.09, 6), darkSteel);
    hoodCap.position.set(0, 0.17, 0);
    hood.add(hoodCap);
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.085, 0.06), opticalGlass);
    visorFrame.position.set(0, 0.15, 0.13);
    hood.add(visorFrame);
    const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.03), visorWarm);
    visorGlow.position.set(0, 0.15, 0.152);
    hood.add(visorGlow);

    // --- 4. Twin Short Winged SS.10 / Cobra Missiles Under Hinged Steel Blast Flap ---
    const bay = new THREE.Group();
    bay.position.set(0.08, 0.49, 0.12);
    bay.rotation.y = 0.20;
    body.add(bay);

    // Low dark launch well collar
    const wellFloor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.42), darkSteel);
    wellFloor.position.set(0, 0.015, 0);
    bay.add(wellFloor);
    for (const side of [-1, 1]) {
        const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.10, 0.44), granite);
        railSide.position.set(side * 0.23, 0.055, 0);
        bay.add(railSide);
    }

    const missilePivots = [];
    const missileGroups = [];
    const exhaustGroups = [];
    const wireTrails = [];

    for (let i = 0; i < 2; i++) {
        const mx = i === 0 ? -0.105 : 0.105;

        // Short angled launch rail
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.025, 0.40), stainless);
        rail.position.set(mx, 0.075, 0.02);
        rail.rotation.x = -0.34;
        bay.add(rail);

        const mPivot = new THREE.Group();
        mPivot.position.set(mx, 0.115, 0.03);
        mPivot.rotation.x = -0.34;
        bay.add(mPivot);
        missilePivots.push(mPivot);

        const mGroup = new THREE.Group();
        mPivot.add(mGroup);
        missileGroups.push(mGroup);

        // Short cylindrical SS.10 / Cobra body
        const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.26, 10), ivoryHi);
        mBody.rotation.x = Math.PI * 0.5;
        mGroup.add(mBody);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 10), slate);
        nose.rotation.x = Math.PI * 0.5;
        nose.position.set(0, 0, 0.175);
        mGroup.add(nose);
        const fuzeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.025, 10), brass);
        fuzeBand.rotation.x = Math.PI * 0.5;
        fuzeBand.position.set(0, 0, 0.115);
        mGroup.add(fuzeBand);

        // Copper guidance-wire bobbin ring at tail
        const bobbin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10), copper);
        bobbin.rotation.x = Math.PI * 0.5;
        bobbin.position.set(0, 0, -0.115);
        mGroup.add(bobbin);

        // Prominent cruciform stabilizing wings
        for (let f = 0; f < 4; f++) {
            const ang = (f * Math.PI) / 2;
            const wing = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.095, 0.12), slate);
            wing.position.set(Math.cos(ang) * 0.056, Math.sin(ang) * 0.056, -0.05);
            wing.rotation.z = ang - Math.PI * 0.5;
            mGroup.add(wing);
        }

        // Rocket motor launch flash & smoke puff (active only)
        const ex = new THREE.Group();
        ex.position.set(0, 0, -0.18);
        const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), flashCore);
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.17, 7), flashOuter);
        fCone.rotation.x = -Math.PI * 0.5;
        fCone.position.set(0, 0, -0.08);
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), smokeMat);
        puff.position.set(0, 0.02, -0.14);
        ex.add(fCore, fCone, puff);
        ex.visible = false;
        mGroup.add(ex);
        exhaustGroups.push(ex);

        // Glinting thin copper guidance wire stretching back to rail during launch
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 5), copper);
        wire.rotation.x = Math.PI * 0.5;
        wire.position.set(0, -0.02, -0.22);
        wire.visible = false;
        mGroup.add(wire);
        wireTrails.push(wire);
    }

    // Hinged dark-steel armoured blast flap (rear hinge at local z = -0.21)
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, 0.10, -0.21);
    bay.add(flapPivot);
    const flapPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.038, 0.44), darkSteel);
    flapPlate.position.set(0, 0.019, 0.22);
    flapPivot.add(flapPlate);
    for (const hx of [-0.14, 0.14]) {
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 8), stainless);
        hinge.rotation.z = Math.PI * 0.5;
        hinge.position.set(hx, 0.02, 0);
        flapPivot.add(hinge);
    }

    // --- 5. Coils & Spools of Thin Guidance Wire ---
    const addWireCoil = (cx, cy, cz, scale = 1.0) => {
        const g = new THREE.Group();
        g.position.set(cx, cy, cz);
        body.add(g);
        const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * scale, 0.065 * scale, 0.045, 10), brass);
        g.add(spool);
        for (const dy of [-0.012, 0.0, 0.012]) {
            const loop = new THREE.Mesh(new THREE.TorusGeometry(0.072 * scale, 0.010, 6, 14), copper);
            loop.rotation.x = Math.PI * 0.5;
            loop.position.set(0, dy, 0);
            g.add(loop);
        }
    };
    addWireCoil(-0.26, 0.51, 0.28, 1.05);
    addWireCoil(0.28, 0.51, -0.26, 0.90);
    // Thin guidance cable connecting hood to launch bay
    const linkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.12, 0.50, -0.02),
        new THREE.Vector3(-0.18, 0.50, 0.14),
        new THREE.Vector3(-0.08, 0.50, 0.20)
    ]);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(linkCurve, 10, 0.010, 5, false), copper));

    // --- 6. Build Scaffold, Damage Scorches & Rubble (1x1 footprint) ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.92, heightTiles * 0.92, 0.84, 2860);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.18, 0.50, 0.22, 0.17, false],
        [0.22, 0.50, -0.22, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2861);
    rubble.scale.set(0.86, 0.82, Math.min(0.86, (fullD - 0.10) / fullD));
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
                        const hideFx = mode !== "active" || (anim === "build" && t < 0.86);

                        if (mode === "unpowered") {
                            flapPivot.rotation.x = 0.0; // Closed flat protecting missiles
                            visorWarm.emissiveIntensity = 0.0;
                            for (let i = 0; i < 2; i++) {
                                missilePivots[i].visible = false;
                                missileGroups[i].position.z = 0;
                                exhaustGroups[i].visible = false;
                                wireTrails[i].visible = false;
                            }
                        } else if (mode === "active") {
                            flapPivot.rotation.x = -1.28; // Open upright blast hood
                            visorWarm.emissiveIntensity = 1.6;
                            for (let i = 0; i < 2; i++) {
                                missilePivots[i].visible = true;
                                const fireNow = !hideFx && ((f === 2 && i === 0) || (f === 4 && i === 1));
                                missileGroups[i].position.z = fireNow ? 0.16 : 0;
                                exhaustGroups[i].visible = fireNow;
                                wireTrails[i].visible = fireNow;
                            }
                        } else if (mode === "idle") {
                            flapPivot.rotation.x = -1.22; // Open ready
                            for (let i = 0; i < 2; i++) {
                                missilePivots[i].visible = true;
                                missileGroups[i].position.z = 0;
                                exhaustGroups[i].visible = false;
                                wireTrails[i].visible = false;
                            }
                        } else {
                            // damaged / critical
                            flapPivot.rotation.x = mode === "critical" ? -0.85 : -1.10;
                            for (let i = 0; i < 2; i++) {
                                missilePivots[i].visible = true;
                                missileGroups[i].position.z = 0;
                                exhaustGroups[i].visible = false;
                                wireTrails[i].visible = false;
                            }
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
