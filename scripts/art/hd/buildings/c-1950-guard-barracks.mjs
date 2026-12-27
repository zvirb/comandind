/**
 * Faction C 1950s GEC Alpine Guard Barracks (GC-W05, sprite id `c-1950-guard-barracks`, 2x2 tiles).
 * Period look (1950s Swiss fortress barracks): compact two-storey modernist
 * slate-ivory concrete garrison block with alpine granite plinth, horizontal
 * steel-mullioned ribbon windows, recessed south covered muster porch on slim
 * stainless columns with double garrison doors and overhanging team-marked
 * fascia, an east-flank cantilevered rifle-range awning over wooden shooting
 * benches and paper bullseye target frames, rooftop louver unit, and a slim
 * NE steel flagpole flying a rippling team pennant.
 * Distinct layout vs UNCC Nissen Hut Camp (3x2 arched huts) and NALF Training
 * Camp (3x2 desert canvas tents). No Cherenkovite cyan glow or bare copper.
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 961, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 962, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 963, seamCount: 3, rivetDensity: 0.12 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 964, seamCount: 3, rivetDensity: 0.16 });
    const stainless = materials.createMetalMaterial("#C8D0D6", { seed: 965, roughness: 0.38, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#343B42", { seed: 966, roughness: 0.48, metalness: 0.68 });
    const timber = materials.createArmorMaterial("#7D5C3B", { seed: 967, seamCount: 2, rivetDensity: 0 });
    const paperMat = materials.createArmorMaterial("#ECE6D6", { seed: 968, seamCount: 0, rivetDensity: 0, wear: 0.18 });
    const targetRing = materials.createArmorMaterial("#353C42", { seed: 969, seamCount: 0, rivetDensity: 0, wear: 0.15 });

    const windowGlow = materials.createEmissiveMaterial("#FFE1A0", 1.15);
    const porchLampGlow = materials.createEmissiveMaterial("#FFD26E", 1.45);
    const emissiveMats = [windowGlow, porchLampGlow];
    const baseEmissiveIntensities = [1.15, 1.45];

    const root = new THREE.Group();

    // Clean alpine concrete 2x2 ground plate
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#85857E",
        curbColor: "#3D4245",
        seed: 960
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Two-Storey Modernist Alpine Concrete Garrison Block (north-west half) ---
    const blkX = -0.18;
    const blkZ = -0.22;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.96), granite);
    plinth.position.set(blkX, 0.17, blkZ);
    body.add(plinth);

    const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.06, 0.88), ivory);
    mainBlock.position.set(blkX, 0.78, blkZ);
    body.add(mainBlock);

    // Subtle mid-floor granite string course
    const midBand = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.92), granite);
    midBand.position.set(blkX, 0.76, blkZ);
    body.add(midBand);

    // Horizontal steel-mullioned ribbon windows (upper floor south & north + lower floor west)
    for (const wz of [blkZ + 0.445, blkZ - 0.445]) {
        const upperWin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.04), windowGlow);
        upperWin.position.set(blkX, 1.02, wz);
        body.add(upperWin);
        for (const mx of [-0.36, -0.12, 0.12, 0.36]) {
            const mul = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.26, 0.055), darkSteel);
            mul.position.set(blkX + mx, 1.02, wz);
            body.add(mul);
        }
    }
    const lowerWinN = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.22, 0.04), windowGlow);
    lowerWinN.position.set(blkX, 0.50, blkZ - 0.445);
    body.add(lowerWinN);

    // Flat overhanging modernist concrete roof slab with slate trim
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 1.04), slateRoof);
    roofSlab.position.set(blkX, 1.36, blkZ);
    body.add(roofSlab);

    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.98), ivoryHi);
    roofParapet.position.set(blkX, 1.44, blkZ);
    body.add(roofParapet);

    // Team-marked crisp fascia band around upper roofline (added AFTER roofSlab!)
    const roofTeamBand = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.085, 0.12), ivoryHi);
    roofTeamBand.position.set(blkX, 1.36, blkZ + 0.50);
    markTeam(roofTeamBand);
    body.add(roofTeamBand);

    // Rooftop ventilation louver box & access hatch
    const louverBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.20, 0.32), darkSteel);
    louverBox.position.set(blkX - 0.28, 1.56, blkZ - 0.08);
    body.add(louverBox);
    const roofHatch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.26), granite);
    roofHatch.position.set(blkX + 0.34, 1.50, blkZ + 0.08);
    body.add(roofHatch);

    // --- Covered South Muster Porch & Double Garrison Doors ---
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.06), darkSteel);
    doorFrame.position.set(blkX, 0.48, blkZ + 0.44);
    body.add(doorFrame);
    const doorLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.075), slateRoof);
    doorLeft.position.set(blkX - 0.10, 0.48, blkZ + 0.445);
    body.add(doorLeft);
    const doorRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.075), slateRoof);
    doorRight.position.set(blkX + 0.10, 0.48, blkZ + 0.445);
    body.add(doorRight);

    // Cantilevered porch canopy supported by slim stainless columns
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.46), slateRoof);
    porchRoof.position.set(blkX, 0.78, blkZ + 0.64);
    body.add(porchRoof);

    const porchStripe = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.09, 0.08), ivoryHi);
    porchStripe.position.set(blkX, 0.78, blkZ + 0.86);
    markTeam(porchStripe);
    body.add(porchStripe);

    for (const px of [-0.52, 0.0, 0.52]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 8), stainless);
        col.position.set(blkX + px, 0.48, blkZ + 0.80);
        body.add(col);
    }

    // Warm muster porch sconce lamps (pulse in active)
    for (const lx of [-0.30, 0.30]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), porchLampGlow);
        lamp.position.set(blkX + lx, 0.70, blkZ + 0.56);
        body.add(lamp);
    }

    // Paved south-west muster landing apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.44), granite);
    apron.position.set(blkX, 0.11, blkZ + 0.66);
    body.add(apron);

    // --- East-Flank Rifle-Range Awning, Shooting Bench & Target Frames ---
    const rangeX = 0.66;
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.38), slateRoof);
    awning.position.set(rangeX, 0.68, 0.08);
    awning.rotation.z = -0.18;
    body.add(awning);

    for (const az of [-0.52, 0.68]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 8), darkSteel);
        post.position.set(rangeX + 0.16, 0.38, az);
        body.add(post);
    }

    // Wooden shooting bench under south half of awning
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.46), timber);
    bench.position.set(rangeX - 0.02, 0.34, 0.42);
    body.add(bench);
    for (const bz of [0.24, 0.60]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.05), darkSteel);
        leg.position.set(rangeX - 0.02, 0.21, bz);
        body.add(leg);
    }

    // Two paper bullseye target frames at north end of rifle lane
    const targets = [];
    for (const tx of [rangeX - 0.10, rangeX + 0.12]) {
        const tPivot = new THREE.Group();
        tPivot.position.set(tx, 0.14, -0.50);
        body.add(tPivot);

        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), timber);
        stand.position.set(0, 0.18, 0);
        tPivot.add(stand);

        const card = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.03), paperMat);
        card.position.set(0, 0.34, 0);
        tPivot.add(card);

        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), targetRing);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.34, 0.0);
        tPivot.add(ring);

        targets.push(tPivot);
    }

    // --- Stacked Equipment Crates Along West Curb ---
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.30), timber);
    crate1.position.set(-0.78, 0.16, 0.56);
    body.add(crate1);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.24), darkSteel);
    crate2.position.set(-0.78, 0.15, 0.24);
    body.add(crate2);

    // --- NE Steel Flagpole Flying Rippling Team Pennant ---
    const poleX = 0.72;
    const poleZ = -0.78;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 1.56, 8), stainless);
    pole.position.set(poleX, 0.86, poleZ);
    body.add(pole);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(poleX, 1.52, poleZ);
    body.add(flagPivot);

    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.20, 0.03), ivoryHi);
    flag.position.set(-0.18, 0, 0);
    markTeam(flag);
    flagPivot.add(flag);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.72, 970);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [blkX, 1.49, blkZ, 0.44, false],
        [rangeX, 0.72, 0.10, 0.30, false],
        [blkX + 0.26, 0.83, blkZ + 0.62, 0.32, true],
        [-0.48, 0.16, 0.52, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 971);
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
                        const t = f / Math.max(1, total);
                        const phase = t * Math.PI * 2;
                        if (mode === "active") {
                            flagPivot.rotation.y = Math.sin(phase) * 0.22;
                            porchLampGlow.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.2;
                            for (let i = 0; i < targets.length; i++) {
                                targets[i].rotation.x = Math.sin(phase + i * Math.PI) > 0.3 ? -0.35 : 0.0;
                            }
                        } else if (mode === "idle") {
                            flagPivot.rotation.y = Math.sin(phase) * 0.10;
                            porchLampGlow.emissiveIntensity = 1.45;
                            for (const tg of targets) tg.rotation.x = 0.0;
                        } else {
                            flagPivot.rotation.y = 0;
                            for (const tg of targets) tg.rotation.x = 0.0;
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
