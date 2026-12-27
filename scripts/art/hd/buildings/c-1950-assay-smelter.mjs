/**
 * Faction C 1950s GEC Mineral Assay & Smelting Works (GC-W04, sprite id `c-1950-assay-smelter`, 4x4 tiles, Q56).
 * Period look (Basel chemical & metallurgical works, 1947-1956): clean alpine
 * slate-ivory and granite refinery featuring a NW cluster of three vertical
 * stainless fractionation columns joined by catwalks and overhead pipe racks,
 * a sealed concrete-and-stainless unloading hopper with subtle blue
 * Cherenkovite glow peeking through assay sight-glasses (GT09, never green),
 * a wide covered south ore-tipping dock visibly fitting heavy 1950s harvesters
 * and tankers, twin pressurized stainless holding tanks with open-ended
 * team-marked collar bands, and a NE glazed modernist control room overlooking
 * the bay.
 * Distinct layout vs UNCC brick smelter and NALF open-air quarry.
 * No bare copper at Tier 1.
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

export function buildBuilding(THREE, materials, { widthTiles = 4, heightTiles = 4, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1301, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1302, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1303, seamCount: 4, rivetDensity: 0.16 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1304, seamCount: 3, rivetDensity: 0.18 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 1305, roughness: 0.34, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 1306, roughness: 0.48, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1307, roughness: 0.34, metalness: 0.78 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9AE38", "#2B3137");
    const steamMat = new THREE.MeshStandardMaterial({
        color: "#DCE3E8",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.44
    });

    // Cherenkovite ALWAYS glows blue (GT09, never green)
    const cherenkovGlow = materials.createEmissiveMaterial("#1CA8FF", 1.35);
    const windowGlow = materials.createEmissiveMaterial("#FFE1A0", 1.15);
    const bayLamp = materials.createEmissiveMaterial("#FFD26E", 1.4);
    const emissiveMats = [cherenkovGlow, windowGlow, bayLamp];
    const baseEmissiveIntensities = [1.35, 1.15, 1.4];

    const root = new THREE.Group();

    // Clean alpine concrete 4x4 compound plate
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#858680",
        curbColor: "#3D4245",
        seed: 1300
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- NW Cluster of 3 Precision Vertical Stainless Fractionation Columns ---
    const colSpecs = [
        { x: -1.16, z: -0.78, r: 0.24, h: 1.98 },
        { x: -0.62, z: -0.84, r: 0.28, h: 2.26 },
        { x: -1.16, z: -0.18, r: 0.21, h: 1.68 }
    ];
    for (const cs of colSpecs) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(cs.r + 0.06, cs.r + 0.08, 0.22, 16), granite);
        base.position.set(cs.x, 0.19, cs.z);
        body.add(base);

        const col = new THREE.Mesh(new THREE.CylinderGeometry(cs.r, cs.r, cs.h, 18), stainless);
        col.position.set(cs.x, 0.28 + cs.h * 0.5, cs.z);
        body.add(col);

        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(cs.r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
            stainless
        );
        dome.position.set(cs.x, 0.28 + cs.h, cs.z);
        body.add(dome);

        // Ringed dark-steel flange bands & service catwalk rings
        for (const frac of [0.35, 0.72]) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(cs.r + 0.08, 0.032, 6, 18), darkSteel);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(cs.x, 0.28 + cs.h * frac, cs.z);
            body.add(ring);
        }

        // Open-ended team-marked collar band on tallest & front columns
        if (cs.h > 1.8) {
            const tBand = new THREE.Mesh(
                new THREE.CylinderGeometry(cs.r + 0.015, cs.r + 0.015, 0.16, 18, 1, true),
                ivoryHi
            );
            tBand.position.set(cs.x, 0.28 + cs.h * 0.54, cs.z);
            markTeam(tBand);
            body.add(tBand);
        }
    }

    // Horizontal overhead stainless pipe manifold bridge connecting columns to hopper
    const bridgePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.38, 10), brass);
    bridgePipe.rotation.z = Math.PI / 2;
    bridgePipe.position.set(-0.34, 1.32, -0.78);
    body.add(bridgePipe);

    const sideBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.72, 10), darkSteel);
    sideBridge.rotation.x = Math.PI / 2;
    sideBridge.position.set(-1.16, 1.18, -0.48);
    body.add(sideBridge);

    // Subtle steam wisps venting atop middle tall fractionation column
    const steamPuffs = [];
    for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), steamMat);
        puff.position.set(-0.62, 2.86 + i * 0.14, -0.84);
        body.add(puff);
        steamPuffs.push({ mesh: puff, bx: -0.62, by: 2.86, bz: -0.84, off: i * 0.33 });
    }

    // --- Twin Horizontal Pressurized Holding Tanks (West Apron) ---
    for (let i = 0; i < 2; i++) {
        const tz = 0.42 + i * 0.56;
        for (const sx of [-1.42, -0.78]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.26), granite);
            leg.position.set(sx, 0.21, tz);
            body.add(leg);
        }
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.92, 14), stainless);
        tank.rotation.z = Math.PI / 2;
        tank.position.set(-1.10, 0.44, tz);
        body.add(tank);

        for (const endDir of [-1, 1]) {
            const cap = new THREE.Mesh(
                new THREE.SphereGeometry(0.20, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
                stainless
            );
            cap.rotation.z = endDir > 0 ? -Math.PI / 2 : Math.PI / 2;
            cap.position.set(-1.10 + endDir * 0.46, 0.44, tz);
            body.add(cap);
        }

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.14, 14, 1, true), ivoryHi);
        band.rotation.z = Math.PI / 2;
        band.position.set(-1.10, 0.44, tz);
        markTeam(band);
        body.add(band);
    }

    // --- NE Glazed Modernist Assay Control Room ---
    const ctrlX = 1.06;
    const ctrlZ = -0.68;
    const ctrlPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 1.04), granite);
    ctrlPlinth.position.set(ctrlX, 0.19, ctrlZ);
    body.add(ctrlPlinth);

    const ctrlLower = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.68, 0.94), ivory);
    ctrlLower.position.set(ctrlX, 0.64, ctrlZ);
    body.add(ctrlLower);

    const ctrlUpper = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.54, 0.98), ivoryHi);
    ctrlUpper.position.set(ctrlX, 1.24, ctrlZ);
    body.add(ctrlUpper);

    // Panoramic glowing amber control-room ribbon windows facing south & west
    const cWinS = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.045), windowGlow);
    cWinS.position.set(ctrlX, 1.26, ctrlZ + 0.495);
    body.add(cWinS);
    for (const mx of [-0.26, 0.0, 0.26]) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.30, 0.06), darkSteel);
        mul.position.set(ctrlX + mx, 1.26, ctrlZ + 0.498);
        body.add(mul);
    }
    const cWinW = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.72), windowGlow);
    cWinW.position.set(ctrlX - 0.565, 1.26, ctrlZ);
    body.add(cWinW);

    const ctrlRoof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.10, 1.08), slateRoof);
    ctrlRoof.position.set(ctrlX, 1.56, ctrlZ);
    body.add(ctrlRoof);

    const ctrlBand = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.12), ivoryHi);
    ctrlBand.position.set(ctrlX, 1.56, ctrlZ + 0.52);
    markTeam(ctrlBand);
    body.add(ctrlBand);

    // --- Center Sealed Unloading Hopper (blue Cherenkovite assay glow!) ---
    const hopX = 0.24;
    const hopZ = -0.18;
    const hopBody = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.96, 0.76), granite);
    hopBody.position.set(hopX, 0.56, hopZ);
    body.add(hopBody);

    const hopCone = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.28, 0.34, 8), stainless);
    hopCone.position.set(hopX, 1.18, hopZ);
    body.add(hopCone);

    // Faint blue Cherenkovite glow inside sealed assay sight-glass windows & dock trough (GT09, never green)
    const hopperPool = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.14, 12), cherenkovGlow);
    hopperPool.position.set(hopX, 1.32, hopZ);
    body.add(hopperPool);
    const sightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.06), cherenkovGlow);
    sightGlass.position.set(hopX, 0.74, hopZ + 0.38);
    body.add(sightGlass);
    const chuteGlow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.36), cherenkovGlow);
    chuteGlow.position.set(0.62, 0.18, 1.18);
    body.add(chuteGlow);

    // --- Wide Covered South Ore-Tipping Dock Bay (visibly fits heavy 1950s harvesters) ---
    const bayX = 0.62;
    const bayZ = 0.84;
    const bayApron = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 1.36), granite);
    bayApron.position.set(bayX, 0.11, bayZ);
    body.add(bayApron);

    const bumperBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 0.14), hazardMat);
    bumperBar.position.set(bayX, 0.17, bayZ + 0.62);
    body.add(bumperBar);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 1.12), slateRoof);
    canopy.position.set(bayX, 1.12, bayZ - 0.10);
    body.add(canopy);

    const canopyBand = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.11, 0.12), ivoryHi);
    canopyBand.position.set(bayX, 1.12, bayZ + 0.44);
    markTeam(canopyBand);
    body.add(canopyBand);

    for (const px of [-0.86, 0.86]) {
        for (const pz of [-0.56, 0.36]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.96, 8), darkSteel);
            col.position.set(bayX + px, 0.58, bayZ + pz);
            body.add(col);
        }
    }

    // Warm overhead unloading dock lamps (pulse in active)
    for (const lx of [-0.42, 0.42]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bayLamp);
        lamp.position.set(bayX + lx, 1.02, bayZ + 0.18);
        body.add(lamp);
    }

    // Scaffold, damage scorches, rubble (4x4 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.52, 1310);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [ctrlX, 1.62, ctrlZ, 0.56, false],
        [bayX, 1.18, bayZ, 0.62, false],
        [-0.62, 1.48, -0.84, 0.46, true],
        [-1.10, 0.66, 0.72, 0.48, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1311);
    rubble.scale.set(0.92, 0.90, Math.min(0.92, (fullD - 0.12) / fullD));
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
                        for (const p of steamPuffs) {
                            if (mode === "active") {
                                p.mesh.visible = true;
                                const cycle = (t + p.off) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.12, p.by + cycle * 0.24, p.bz);
                                const sc = 0.78 + cycle * 0.52;
                                p.mesh.scale.set(sc, sc * 0.76, sc);
                            } else if (mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = (t * 0.5 + p.off) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.06, p.by + cycle * 0.12, p.bz);
                                p.mesh.scale.set(0.62, 0.52, 0.62);
                            } else {
                                p.mesh.visible = false;
                            }
                        }
                        if (mode === "active") {
                            cherenkovGlow.emissiveIntensity = 1.35 + Math.sin(t * Math.PI * 2) * 0.45;
                            bayLamp.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.1;
                        } else if (mode === "idle") {
                            cherenkovGlow.emissiveIntensity = 1.35;
                            bayLamp.emissiveIntensity = 1.4;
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
