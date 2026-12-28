/**
 * Faction C 1950s GEC Telephone Observation Post (GC-W26, sprite id `c-1950-observation-post`, 1x1 tiles, headroom 1.2).
 * Real-world inspiration: artillery observation posts of the Swiss fortress troops (1947-1956).
 * - Compact 1x1 Gotthard-granite plinth with hollow 4-strip perimeter `markTeam` curb trim and
 *   a small steel rear access hatch.
 * - Domed slate-ivory concrete cell with a recessed narrow all-round observation slit framed in
 *   dark steel, interior dark void, and an olive-canvas camouflage flap rolled neatly above the
 *   front slit (slightly unrolled in `unpowered` to shield the optics).
 * - Rotating twin periscope turret hood atop the dome with brass bezels and `#6B93AB` optical
 *   lenses (slow pan in `idle`, wider active scan in `active`, static in `unpowered`).
 * - Two slim creosoted-timber telephone poles at the rear corner carrying porcelain pin insulators
 *   and taut overhead telephone wires (`quaternion.setFromUnitVectors`).
 * - Strictly NO bare copper (reserved for Tiers 3-4), NO Cherenkovite cyan glow, and NO gun.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addWire(THREE, parent, a, b, mat, r = 0.008) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    if (len < 1e-4) return null;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), mat);
    seg.position.copy(va.add(vb).multiplyScalar(0.5));
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(seg);
    return seg;
}

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 3261, seamCount: 2, rivetDensity: 0.08 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 3262, seamCount: 1, rivetDensity: 0.06 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 3263, seamCount: 2, rivetDensity: 0.08 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 3264, seamCount: 2, rivetDensity: 0.12 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3265, roughness: 0.30, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 3266, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3267, roughness: 0.32, metalness: 0.80 });
    const timber = materials.createArmorMaterial("#5A4632", { seed: 3268, seamCount: 2, rivetDensity: 0.04 });
    const camoCanvas = materials.createArmorMaterial("#6E7454", { seed: 3269, seamCount: 1, rivetDensity: 0.02 });
    const porcelain = new THREE.MeshStandardMaterial({ color: "#E6E4DC", roughness: 0.28, metalness: 0.06 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.14, metalness: 0.48 });
    const slitDark = new THREE.MeshStandardMaterial({ color: "#14181D", roughness: 0.92, metalness: 0.10 });

    const lampAmber = materials.createEmissiveMaterial("#F5B841", 1.25);
    const emissiveMats = [lampAmber];
    const baseEmissiveIntensities = [1.25];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#858985",
        curbColor: "#3D4347",
        seed: 3260
    });
    plate.scale.set(0.92, 1.0, 0.92);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Gotthard Granite Plinth & Hollow 4-Strip Perimeter `markTeam` Curb Trim ---
    const plinthW = 0.76;
    const plinthD = 1.00;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(plinthW, 0.14, plinthD), granite);
    plinth.position.set(-0.02, 0.14, 0.02);
    body.add(plinth);

    const curbY = 0.22;
    const cW = 0.78;
    const cD = 1.02;
    for (const side of [-1, 1]) {
        const trimNS = new THREE.Mesh(new THREE.BoxGeometry(cW + 0.04, 0.036, 0.045), ivoryHi);
        trimNS.position.set(-0.02, curbY, 0.02 + side * (cD * 0.5));
        markTeam(trimNS);
        body.add(trimNS);

        const trimEW = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.036, cD - 0.04), ivoryHi);
        trimEW.position.set(-0.02 + side * (cW * 0.5), curbY, 0.02);
        markTeam(trimEW);
        body.add(trimEW);
    }

    // Small rear access hatch & stone entry step
    const rearStep = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), granite);
    rearStep.position.set(-0.04, 0.11, -0.52);
    body.add(rearStep);

    // --- 2. Domed Slate-Ivory Concrete Cell with Narrow All-Round Observation Slit ---
    const cellX = -0.02;
    const cellZ = 0.06;

    // Lower bunker drum
    const lowerDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.22, 16), ivory);
    lowerDrum.position.set(cellX, 0.32, cellZ);
    body.add(lowerDrum);

    // Hollow team-marked waist collar (open-ended cylinder!)
    const waistBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.335, 0.345, 0.055, 16, 1, true),
        ivoryHi
    );
    waistBand.position.set(cellX, 0.295, cellZ);
    markTeam(waistBand);
    body.add(waistBand);

    // Dark recessed interior behind the continuous narrow 360-degree observation slit
    const slitCore = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.095, 16), slitDark);
    slitCore.position.set(cellX, 0.465, cellZ);
    body.add(slitCore);

    // Four slim dark-steel vertical mullions dividing the slit around the perimeter
    for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 + 0.25;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.10, 0.036), darkSteel);
        mullion.position.set(
            cellX + Math.sin(ang) * 0.278,
            0.465,
            cellZ + Math.cos(ang) * 0.278
        );
        mullion.rotation.y = ang;
        body.add(mullion);
    }

    // Steel slit sill & lintel visor rings
    const sillRing = new THREE.Mesh(new THREE.CylinderGeometry(0.312, 0.316, 0.028, 16), slate);
    sillRing.position.set(cellX, 0.422, cellZ);
    body.add(sillRing);

    const lintelRing = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.320, 0.042, 16), slate);
    lintelRing.position.set(cellX, 0.525, cellZ);
    body.add(lintelRing);

    // Domed slate-ivory concrete roof cap
    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.298, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        ivoryHi
    );
    dome.scale.set(1.0, 0.72, 1.0);
    dome.position.set(cellX, 0.535, cellZ);
    body.add(dome);

    // Recessed steel hatch frame on rear lower drum
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.19, 0.04), darkSteel);
    doorFrame.position.set(cellX, 0.30, cellZ - 0.31);
    body.add(doorFrame);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.045), slate);
    doorPanel.position.set(cellX, 0.30, cellZ - 0.32);
    body.add(doorPanel);

    // Rolled olive-canvas camouflage flap mounted over the front observation slit
    const flapGroup = new THREE.Group();
    flapGroup.position.set(cellX, 0.545, cellZ + 0.318);
    body.add(flapGroup);

    const flapRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.30, 10), camoCanvas);
    flapRoll.rotation.z = Math.PI / 2;
    flapGroup.add(flapRoll);

    const flapDrop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.085, 0.018), camoCanvas);
    flapDrop.position.set(0, -0.045, 0.012);
    flapGroup.add(flapDrop);

    for (const sx of [-0.09, 0.09]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.075), darkSteel);
        strap.position.set(sx, 0.005, 0.0);
        flapGroup.add(strap);
    }

    // Tiny amber status indicator lamp tucked beside the rear hatch
    const lampCap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.032), lampAmber);
    lampCap.position.set(cellX + 0.11, 0.39, cellZ - 0.30);
    body.add(lampCap);

    // --- 3. Twin Rotating Periscope Hoods on Top of the Dome ---
    const periscopeTurret = new THREE.Group();
    periscopeTurret.position.set(cellX, 0.75, cellZ);
    body.add(periscopeTurret);

    const periBase = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.07, 12), slate);
    periscopeTurret.add(periBase);

    const periRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.125, 0.032, 12, 1, true),
        ivoryHi
    );
    periRing.position.set(0, 0.02, 0);
    markTeam(periRing);
    periscopeTurret.add(periRing);

    for (const sx of [-0.052, 0.052]) {
        // Vertical periscope stalk
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.18, 10), stainless);
        stalk.position.set(sx, 0.11, 0);
        periscopeTurret.add(stalk);

        // Angled optical hood box
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.088), slate);
        hood.position.set(sx, 0.21, 0.012);
        periscopeTurret.add(hood);

        // Brass lens bezel facing forward (+Z)
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.029, 0.024, 10), brass);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(sx, 0.21, 0.058);
        periscopeTurret.add(bezel);

        // Blue-grey optical objective lens
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 10), opticalGlass);
        lens.position.set(sx, 0.21, 0.071);
        periscopeTurret.add(lens);
    }

    // --- 4. Field Telephone Junction Box & Two Thin Posts with Taut Wire ---
    const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.07), darkSteel);
    jBox.position.set(0.28, 0.26, -0.26);
    body.add(jBox);

    const poleA = [0.30, 0.90, -0.34];
    const poleB = [-0.28, 0.78, -0.44];
    for (const [px, topY, pz] of [poleA, poleB]) {
        const h = topY - 0.10;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, h, 8), timber);
        pole.position.set(px, 0.10 + h * 0.5, pz);
        body.add(pole);

        // Crossarm + twin porcelain pin insulators
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.024), timber);
        arm.position.set(px, topY - 0.05, pz);
        body.add(arm);

        for (const ix of [-0.048, 0.048]) {
            const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.032, 6), porcelain);
            ins.position.set(px + ix, topY - 0.025, pz);
            body.add(ins);
        }
    }

    // Taut dual telephone wires between poles and down into bunker junction box
    for (const ix of [-0.042, 0.042]) {
        addWire(
            THREE,
            body,
            [poleA[0] + ix, poleA[1] - 0.015, poleA[2]],
            [poleB[0] + ix, poleB[1] - 0.015, poleB[2]],
            darkSteel,
            0.007
        );
    }
    addWire(THREE, body, [poleA[0], poleA[1] - 0.02, poleA[2]], [0.28, 0.31, -0.26], darkSteel, 0.008);

    // Compact brass cable reel resting on plinth edge beside pole A
    const reelDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10), brass);
    reelDrum.rotation.z = Math.PI / 2;
    reelDrum.position.set(0.31, 0.27, 0.18);
    body.add(reelDrum);
    for (const sx of [-0.034, 0.034]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 10), darkSteel);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(0.31 + sx, 0.27, 0.18);
        body.add(flange);
    }

    // --- 5. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 1.02, 3270);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.08, 0.36, 0.22, 0.19, false],
        [0.10, 0.26, -0.18, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3271);
    rubble.scale.set(0.84, 0.80, Math.min(0.84, (fullD - 0.10) / fullD));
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
                        const phase = total > 0 ? f / total : 0;
                        if (mode === "unpowered") {
                            periscopeTurret.rotation.y = 0.0;
                            flapDrop.scale.y = 1.65;
                            flapDrop.position.y = -0.075;
                        } else if (mode === "active") {
                            periscopeTurret.rotation.y = Math.sin(phase * Math.PI * 2) * 0.85;
                            flapDrop.scale.y = 0.65;
                            flapDrop.position.y = -0.032;
                        } else if (mode === "idle") {
                            periscopeTurret.rotation.y = Math.sin(phase * Math.PI * 2) * 0.32;
                            flapDrop.scale.y = 0.85;
                            flapDrop.position.y = -0.04;
                        } else {
                            periscopeTurret.rotation.y = 0.0;
                            flapDrop.scale.y = 1.0;
                            flapDrop.position.y = -0.045;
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
