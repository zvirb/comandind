/**
 * Faction A 1950s UNCC Cherenkovite Works (GA-W04, sprite id `a-1950-ore-works`, 4x4 tiles).
 * Period look (1947-1956 Ruhr and Sheffield steelworks): heavy brick-and-steel
 * smelter hall with amber furnace windows, three tall riveted steel crushing
 * towers connected by catwalks, tall brick furnace chimney with animated smoke
 * puffs, inclined covered corrugated-steel conveyor, and a wide south steel
 * tipping dock (visibly fits harvesters and metal dump trucks) with a
 * blue-glowing Cherenkovite ore chute/hopper (GT09, never green).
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const brick = materials.createArmorMaterial("#854B3C", { seed: 961, seamCount: 5, rivetDensity: 0.08 });
    const concrete = materials.createArmorMaterial("#7A7D78", { seed: 962, seamCount: 3, rivetDensity: 0.16 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 963, seamCount: 2, rivetDensity: 0.45 });
    const slate = materials.createArmorMaterial("#454A4F", { seed: 964, seamCount: 3, rivetDensity: 0.22 });
    const oliveSteel = materials.createMetalMaterial("#565E4D", { seed: 965, roughness: 0.50, metalness: 0.64 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 966, roughness: 0.56, metalness: 0.66 });
    const galvSteel = materials.createMetalMaterial("#8B939A", { seed: 967, roughness: 0.42, metalness: 0.68 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#4C4A46",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.48
    });

    // Cherenkovite ALWAYS glows blue (GT09, never green)
    const cherenkovGlow = materials.createEmissiveMaterial("#1CA8FF", 1.25);
    const cherenkovCrystal = materials.createEmissiveMaterial("#3BBFFF", 1.15);
    const furnaceGlow = materials.createEmissiveMaterial("#FF9A36", 1.4);
    const dockLamp = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const emissiveMats = [cherenkovGlow, cherenkovCrystal, furnaceGlow, dockLamp];
    const baseEmissiveIntensities = [1.25, 1.15, 1.4, 1.35];

    const root = new THREE.Group();

    // Heavy 4x4 concrete steelworks apron (exact footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#5E605D",
        curbColor: "#2B2D2A",
        seed: 960
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~5.66

    // --- Three Tall Riveted Crushing Towers (north-west line) ---
    for (let i = 0; i < 3; i++) {
        const tx = -1.26 + i * 0.72;
        const tz = -1.48;
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.62), concrete);
        ped.position.set(tx, 0.25, tz);
        body.add(ped);

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.30, 1.66, 12), oliveSteel);
        tower.position.set(tx, 1.24, tz);
        body.add(tower);

        // Team-marked upper collar ring on each crushing tower
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.14, 12), bunkerHi);
        band.position.set(tx, 1.82, tz);
        markTeam(band);
        body.add(band);

        // Conical riveted hood cap
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.32, 12), darkSteel);
        cap.position.set(tx, 2.22, tz);
        body.add(cap);

        // Blue Cherenkovite inspection sight slot facing south
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.08), cherenkovGlow);
        slot.position.set(tx, 1.26, tz + 0.27);
        body.add(slot);
    }

    // Overhead steel catwalk linking the three crushing towers
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 0.32), darkSteel);
    catwalk.position.set(-0.54, 1.68, -1.16);
    body.add(catwalk);

    // --- Heavy Brick-and-Steel Smelter Hall (east side) ---
    const hallX = 1.06;
    const hallZ = -0.32;
    const hallPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.28, 2.86), concrete);
    hallPlinth.position.set(hallX, 0.22, hallZ);
    body.add(hallPlinth);

    const hallWalls = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.30, 2.74), brick);
    hallWalls.position.set(hallX, 1.00, hallZ);
    body.add(hallWalls);

    // Tall industrial steel-mullioned furnace windows along east and south facades
    for (const wz of [-1.22, -0.62, -0.02, 0.58]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.32), furnaceGlow);
        win.position.set(hallX + 0.68, 0.96, wz);
        body.add(win);
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.64, 0.04), darkSteel);
        mul.position.set(hallX + 0.68, 0.96, wz);
        body.add(mul);
    }
    const southWin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.05), furnaceGlow);
    southWin.position.set(hallX, 0.98, hallZ + 1.37);
    body.add(southWin);

    // Smelter roof slab + team-marked parapet fascia + louver monitor
    const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 2.84), slate);
    hallRoof.position.set(hallX, 1.72, hallZ);
    body.add(hallRoof);

    const hallFascia = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 2.86), bunkerHi);
    hallFascia.position.set(hallX, 1.76, hallZ);
    markTeam(hallFascia);
    body.add(hallFascia);

    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 1.76), oliveSteel);
    monitor.position.set(hallX, 1.94, hallZ);
    body.add(monitor);

    // --- Tall Riveted Brick Furnace Chimney (NE corner) ---
    const chX = 1.24;
    const chZ = -1.96;
    const chBase = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.48, 0.70), concrete);
    chBase.position.set(chX, 0.32, chZ);
    body.add(chBase);

    const chShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 2.18, 14), brick);
    chShaft.position.set(chX, 1.62, chZ);
    body.add(chShaft);

    const chBand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.14, 14), bunkerHi);
    chBand.position.set(chX, 2.28, chZ);
    markTeam(chBand);
    body.add(chBand);

    const chRim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.12, 14), darkSteel);
    chRim.position.set(chX, 2.72, chZ);
    body.add(chRim);

    const smokePuffs = [];
    for (let p = 0; p < 2; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16 + p * 0.06, 8, 6), smokeMat);
        puff.position.set(chX, 2.94 + p * 0.22, chZ);
        body.add(puff);
        smokePuffs.push({ mesh: puff, bx: chX, by: 2.88, bz: chZ, idx: p });
    }

    // --- Inclined Covered Corrugated-Steel Ore Conveyor (dock hopper -> crushing towers) ---
    const convGroup = new THREE.Group();
    convGroup.position.set(-1.12, 1.00, 0.02);
    convGroup.rotation.x = 0.40;
    body.add(convGroup);

    const convTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 2.86), galvSteel);
    convGroup.add(convTunnel);
    const convStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 2.86), bunkerHi);
    convStripe.position.set(0, 0.06, 0);
    markTeam(convStripe);
    convGroup.add(convStripe);

    for (const tz of [-0.52, 0.56]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.34, tz < 0 ? 1.18 : 0.76, 0.14), darkSteel);
        leg.position.set(-1.12, tz < 0 ? 0.64 : 0.44, tz);
        body.add(leg);
    }

    // --- Wide South Tipping Dock (visibly fits harvesters & metal dump trucks) ---
    const dockX = -0.58;
    const dockZ = 1.62;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.06, 2.04), slate);
    apron.position.set(dockX, 0.11, dockZ);
    body.add(apron);

    const hazStrip = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.065, 0.22), hazardMat);
    hazStrip.position.set(dockX, 0.12, dockZ + 0.88);
    body.add(hazStrip);

    // Concrete tipping curbs flanking the wide drive-in lane
    for (const cx of [dockX - 1.14, dockX + 1.14]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 1.88), concrete);
        curb.position.set(cx, 0.22, dockZ - 0.06);
        body.add(curb);
    }

    // Recessed unloading hopper pit filled with blue-glowing Cherenkovite ore lumps
    const hopperFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.96), darkSteel);
    hopperFrame.position.set(dockX, 0.18, dockZ - 0.42);
    body.add(hopperFrame);

    const oreBed = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.72), cherenkovGlow);
    oreBed.position.set(dockX, 0.26, dockZ - 0.42);
    body.add(oreBed);

    // Scattered crystalline blue Cherenkovite chunks inside the tipping hopper
    const oreGroup = new THREE.Group();
    oreGroup.position.set(dockX, 0.34, dockZ - 0.42);
    body.add(oreGroup);
    for (const [ox, oz, s] of [
        [-0.48, 0.08, 0.16],
        [-0.14, -0.10, 0.20],
        [0.20, 0.10, 0.18],
        [0.52, -0.06, 0.15]
    ]) {
        const crystal = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), cherenkovCrystal);
        crystal.scale.set(1.1, 0.75, 0.95);
        crystal.position.set(ox, 0.04, oz);
        oreGroup.add(crystal);
    }

    // Overhead steel tipping bay portal & warning lamps
    for (const px of [dockX - 1.10, dockX + 1.10]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.18, 0.18), darkSteel);
        col.position.set(px, 0.68, dockZ - 0.08);
        body.add(col);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), dockLamp);
        lamp.position.set(px, 1.12, dockZ + 0.04);
        body.add(lamp);
    }
    const portalBeam = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.20, 0.24), oliveSteel);
    portalBeam.position.set(dockX, 1.30, dockZ - 0.08);
    body.add(portalBeam);
    const portalStripe = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.07, 0.26), bunkerHi);
    portalStripe.position.set(dockX, 1.34, dockZ - 0.08);
    markTeam(portalStripe);
    body.add(portalStripe);

    // Subtle secondary blue-glowing Cherenkovite slurry vat beside the smelter
    const vat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.66, 12), darkSteel);
    vat.position.set(1.16, 0.44, 1.62);
    body.add(vat);
    const vatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 12), cherenkovGlow);
    vatTop.position.set(1.16, 0.78, 1.62);
    body.add(vatTop);

    // Scaffold, damage scorches, rubble (4x4 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.5, 970);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hallX, 1.84, hallZ, 0.62, false],
        [-0.54, 2.18, -1.48, 0.56, false],
        [dockX, 1.38, dockZ - 0.08, 0.56, true],
        [chX, 2.56, chZ, 0.52, true]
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
                        for (const p of smokePuffs) {
                            if (mode === "active") {
                                p.mesh.visible = true;
                                const cycle = (t + p.idx * 0.5) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.24, p.by + cycle * 0.36, p.bz - cycle * 0.08);
                                const sc = 0.85 + cycle * 0.52;
                                p.mesh.scale.set(sc, sc * 0.78, sc);
                            } else if (mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = (t * 0.5 + p.idx * 0.5) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.10, p.by + cycle * 0.18, p.bz);
                                p.mesh.scale.set(0.65, 0.56, 0.65);
                            } else {
                                p.mesh.visible = false;
                            }
                        }
                        if (mode === "active") {
                            cherenkovGlow.emissiveIntensity = 1.4 + Math.sin(phase) * 0.25;
                            furnaceGlow.emissiveIntensity = 1.65 + Math.cos(phase) * 0.35;
                            dockLamp.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.05;
                            oreGroup.position.y = 0.34 + Math.sin(phase) * 0.03;
                        } else if (mode === "idle") {
                            cherenkovGlow.emissiveIntensity = 1.15;
                            furnaceGlow.emissiveIntensity = 1.25;
                            dockLamp.emissiveIntensity = 1.35;
                            oreGroup.position.y = 0.34;
                        } else {
                            oreGroup.position.y = 0.34;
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
