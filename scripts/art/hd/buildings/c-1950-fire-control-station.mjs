/**
 * Faction C 1950s GEC Optical & Radar Fire-Control Station (GC-W08, sprite id `c-1950-fire-control-station`, 2x2 tiles).
 * Real-world inspiration: Contraves and Oerlikon fire-control radar stations, 1952.
 * Completely distinct from UNCC's open-mesh chain radar & NALF's radarless wire listening post.
 * - Clean 2x2 Gotthard-granite alpine pad with chamfered slate-ivory concrete instrument bunker,
 *   horizontal warm/optical observation slits, precision steel door with brass dial placard,
 *   and hollow 4-strip perimeter team-marked parapet trim.
 * - Side enamelled gun-computer vent cabinet with louvered grille, brass dials, and a glowing
 *   GT09 blue Cherenkovite indicator tube (`#0E94F5`, NEVER green).
 * - Center-north stainless pedestal carrying a spinning Oerlikon circular parabolic fire-control
 *   dish (concave lathe bowl, brass rim, rear ribs, tripod feed horn, counterweight box;
 *   apex <= 2.22 inside `headroomTiles: 2.4`).
 * - Twin rotating stereoscopic optical roof directors on the SW & SE roof corners.
 * STRICTLY NO bare copper (reserved for Tiers 3-4), NO modern screens.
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
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2901, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2902, seamCount: 2, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2903, seamCount: 4, rivetDensity: 0.12 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2904, seamCount: 3, rivetDensity: 0.16 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2905, roughness: 0.32, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2906, roughness: 0.46, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2907, roughness: 0.34, metalness: 0.80 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.15,
        metalness: 0.46
    });

    const winGlow = materials.createEmissiveMaterial("#FFE1A4", 1.18);
    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.65);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.50);
    const emissiveMats = [winGlow, sightBlue, beaconRed];
    const baseEmissiveIntensities = [1.18, 1.65, 1.50];

    const root = new THREE.Group();

    // Clean 2x2 alpine Gotthard-granite pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#868A86",
        curbColor: "#3D4347",
        seed: 2900
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Concrete Instrument Bunker (Chamfered Slate-Ivory) ---
    const bX = -0.10;
    const bZ = -0.02;
    const bW = 1.44;
    const bD = 1.72;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.08, 0.22, bD + 0.08), granite);
    plinth.position.set(bX, 0.17, bZ);
    body.add(plinth);

    const walls = new THREE.Mesh(new THREE.BoxGeometry(bW, 0.64, bD), ivory);
    walls.position.set(bX, 0.58, bZ);
    body.add(walls);

    // Chamfered granite corner pilasters
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.66, 0.14), granite);
            pil.position.set(bX + sx * (bW * 0.5 - 0.03), 0.58, bZ + sz * (bD * 0.5 - 0.03));
            pil.rotation.y = Math.PI * 0.25;
            body.add(pil);
        }
    }

    // Precision south doorway + brass dial placard
    const doorZ = bZ + bD * 0.5 + 0.014;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.54, 0.05), darkSteel);
    door.position.set(bX - 0.36, 0.44, doorZ);
    body.add(door);
    const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.10), ivoryHi);
    doorLintel.position.set(bX - 0.36, 0.74, doorZ + 0.02);
    body.add(doorLintel);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.03, 12), brass);
    dial.rotation.x = Math.PI * 0.5;
    dial.position.set(bX - 0.10, 0.56, doorZ + 0.02);
    body.add(dial);

    // Horizontal observation slit windows on south & west walls
    const sSlit = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.16, 0.04), winGlow);
    sSlit.position.set(bX + 0.28, 0.58, doorZ);
    body.add(sSlit);
    const sMullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.06), darkSteel);
    sMullion.position.set(bX + 0.28, 0.58, doorZ + 0.01);
    body.add(sMullion);

    const wSlit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.78), opticalGlass);
    wSlit.position.set(bX - bW * 0.5 - 0.012, 0.58, bZ);
    body.add(wSlit);
    for (const mz of [-0.22, 0.22]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.035), darkSteel);
        m.position.set(bX - bW * 0.5 - 0.014, 0.58, bZ + mz);
        body.add(m);
    }

    // Flat slate roof slab & hollow 4-strip perimeter team-marked parapet trim
    const roofY = 0.90;
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.10, 0.09, bD + 0.10), slateRoof);
    roofSlab.position.set(bX, roofY + 0.045, bZ);
    body.add(roofSlab);
    for (const side of [-1, 1]) {
        const pNS = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.10, 0.09), ivoryHi);
        pNS.position.set(bX, roofY + 0.10, bZ + side * (bD * 0.5 + 0.03));
        markTeam(pNS);
        body.add(pNS);
        const pEW = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, bD + 0.06), ivoryHi);
        pEW.position.set(bX + side * (bW * 0.5 + 0.03), roofY + 0.10, bZ);
        markTeam(pEW);
        body.add(pEW);
    }

    // --- Side Gun-Computer Vent Cabinet with GT09 Blue Indicator ---
    const cabX = 0.76;
    const cabZ = 0.04;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.88), ivoryHi);
    cab.position.set(cabX, 0.34, cabZ);
    body.add(cab);
    const cabTop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.92), slateRoof);
    cabTop.position.set(cabX, 0.65, cabZ);
    body.add(cabTop);
    const ventGrille = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.42), darkSteel);
    ventGrille.position.set(cabX + 0.165, 0.34, cabZ + 0.14);
    body.add(ventGrille);
    // Subtle GT09 blue Cherenkovite analog-computer sight-glass strip (NEVER green!)
    const sightStrip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.30, 10), sightBlue);
    sightStrip.position.set(cabX + 0.14, 0.36, cabZ - 0.24);
    body.add(sightStrip);
    const sightCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), brass);
    sightCap.position.set(cabX + 0.14, 0.52, cabZ - 0.24);
    body.add(sightCap);
    // Stainless conduit into bunker east wall
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 8), stainless);
    conduit.rotation.z = Math.PI * 0.5;
    conduit.position.set(0.64, 0.40, cabZ);
    body.add(conduit);

    // --- Center-North Spinning Oerlikon Parabolic Fire-Control Dish ---
    const dishBaseZ = bZ - 0.28;
    const pedDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.20, 12), granite);
    pedDrum.position.set(bX, roofY + 0.18, dishBaseZ);
    body.add(pedDrum);
    const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.18, 16), stainless);
    pedCollar.position.set(bX, roofY + 0.36, dishBaseZ);
    body.add(pedCollar);
    const pedBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.04, 16), brass);
    pedBrass.position.set(bX, roofY + 0.46, dishBaseZ);
    body.add(pedBrass);

    const dishGroup = new THREE.Group();
    dishGroup.position.set(bX, roofY + 0.48, dishBaseZ);
    body.add(dishGroup);

    // Azimuth yoke & counterweight box
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.26), darkSteel);
    yoke.position.set(0, 0.12, -0.02);
    dishGroup.add(yoke);
    const counterWt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.20), ivoryHi);
    counterWt.position.set(0, 0.16, -0.22);
    dishGroup.add(counterWt);

    // Tilted parabolic concave circular dish (Contraves / Oerlikon 1952)
    const dishTilt = new THREE.Group();
    dishTilt.position.set(0, 0.34, 0.06);
    dishTilt.rotation.x = -0.46;
    dishGroup.add(dishTilt);

    const bowlPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.14, 0.015),
        new THREE.Vector2(0.28, 0.065),
        new THREE.Vector2(0.40, 0.14),
        new THREE.Vector2(0.48, 0.22)
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 24);
    bowlGeo.rotateX(Math.PI * 0.5);
    const bowlMat = ivoryHi.clone();
    bowlMat.side = THREE.DoubleSide;
    const bowl = new THREE.Mesh(bowlGeo, bowlMat);
    dishTilt.add(bowl);

    // Brass rim ring around the parabolic dish mouth
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.026, 8, 24), brass);
    rim.position.set(0, 0, 0.22);
    dishTilt.add(rim);

    // Dark rear backing hub & radial stiffener ribs
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12), darkSteel);
    hub.rotation.x = Math.PI * 0.5;
    hub.position.set(0, 0, -0.05);
    dishTilt.add(hub);
    for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.68, 0.03), darkSteel);
        rib.rotation.z = (i * Math.PI) * 0.25;
        rib.position.set(0, 0, -0.01);
        dishTilt.add(rib);
    }

    // Three slender feed-horn tripod struts meeting at brass-rimmed dipole feed horn
    const upVec = new THREE.Vector3(0, 1, 0);
    const hornTip = new THREE.Vector3(0, 0, 0.44);
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
        const basePt = new THREE.Vector3(Math.cos(ang) * 0.38, Math.sin(ang) * 0.38, 0.16);
        const diff = hornTip.clone().sub(basePt);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, diff.length(), 6), darkSteel);
        strut.position.copy(basePt.clone().add(hornTip).multiplyScalar(0.5));
        strut.quaternion.setFromUnitVectors(upVec, diff.normalize());
        dishTilt.add(strut);
    }
    const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.10, 12), darkSteel);
    feedHorn.rotation.x = Math.PI * 0.5;
    feedHorn.position.set(0, 0, 0.46);
    dishTilt.add(feedHorn);
    const feedCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.035, 12), brass);
    feedCap.rotation.x = Math.PI * 0.5;
    feedCap.position.set(0, 0, 0.41);
    dishTilt.add(feedCap);

    // Small red obstruction beacon on dark-steel whip rising from counterweight box (apex <= 2.22 inside headroom 2.4)
    const beaconWhip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.56, 6), darkSteel);
    beaconWhip.position.set(0, 0.54, -0.22);
    dishGroup.add(beaconWhip);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), beaconRed);
    beacon.position.set(0, 0.84, -0.22);
    dishGroup.add(beacon);

    // --- Twin Stereoscopic Optical Roof Directors (SW & SE Corners) ---
    const directors = [];
    for (const dx of [-0.46, 0.46]) {
        const dBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 12), granite);
        dBase.position.set(bX + dx, roofY + 0.16, bZ + 0.54);
        body.add(dBase);
        const dirHead = new THREE.Group();
        dirHead.position.set(bX + dx, roofY + 0.28, bZ + 0.54);
        body.add(dirHead);
        const dBody = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.12, 10), ivoryHi);
        dirHead.add(dBody);
        const crossTube = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.46, 10), stainless);
        crossTube.rotation.z = Math.PI * 0.5;
        crossTube.position.set(0, 0.04, 0.04);
        dirHead.add(crossTube);
        for (const side of [-1, 1]) {
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 10), brass);
            cap.rotation.z = Math.PI * 0.5;
            cap.position.set(side * 0.22, 0.04, 0.04);
            dirHead.add(cap);
            const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 10), opticalGlass);
            lens.rotation.x = Math.PI * 0.5;
            lens.position.set(side * 0.18, 0.04, 0.08);
            dirHead.add(lens);
        }
        directors.push(dirHead);
    }

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.2, 2908);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [bX - 0.30, roofY + 0.14, bZ + 0.24, 0.34, false],
        [cabX, 0.68, cabZ, 0.28, false],
        [bX + 0.26, roofY + 0.16, bZ - 0.32, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2909);
    rubble.scale.set(0.90, 0.88, Math.min(0.88, (fullD - 0.08) / fullD));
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
                            dishGroup.rotation.y = phase;
                            for (const d of directors) d.rotation.y = Math.sin(phase) * 0.72;
                            sightBlue.emissiveIntensity = 1.65 + 0.55 * Math.sin(phase);
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.72;
                        } else if (mode === "idle") {
                            dishGroup.rotation.y = -0.45;
                            for (const d of directors) d.rotation.y = -0.25;
                            sightBlue.emissiveIntensity = 1.65;
                            beaconRed.emissiveIntensity = 1.50;
                        } else {
                            dishGroup.rotation.y = -0.45;
                            for (const d of directors) d.rotation.y = -0.25;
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
