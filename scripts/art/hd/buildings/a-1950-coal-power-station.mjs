/**
 * Faction A 1950s UNCC Coal Power Station (GA-W02, sprite id `a-1950-coal-power-station`, 2x2 tiles).
 * Period look (1947-1956 town brick coal power station): weathered red-brown
 * brick boiler house with industrial steel-mullioned windows glowing warm amber,
 * two stubby riveted brick-and-steel chimneys with rising coal-smoke puffs in
 * `idle`/`active`, a concrete coal bunker filled with a heaped coal pile, an
 * inclined covered corrugated-steel coal conveyor climbing to the roof hopper,
 * and a compact yard transformer with ceramic insulators.
 * Zero futuristic tech or green crystals.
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const brick = materials.createArmorMaterial("#8C4F3E", { seed: 901, seamCount: 5, rivetDensity: 0.08 });
    const concrete = materials.createArmorMaterial("#787A75", { seed: 902, seamCount: 3, rivetDensity: 0.16 });
    const slate = materials.createArmorMaterial("#484D52", { seed: 903, seamCount: 3, rivetDensity: 0.22 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 904, seamCount: 2, rivetDensity: 0.45 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 905, roughness: 0.56, metalness: 0.65 });
    const oliveSteel = materials.createMetalMaterial("#565E4D", { seed: 906, roughness: 0.52, metalness: 0.62 });
    const galvSteel = materials.createMetalMaterial("#8A9299", { seed: 907, roughness: 0.44, metalness: 0.68 });
    const coalMat = new THREE.MeshStandardMaterial({ color: "#1C1E22", roughness: 0.96, metalness: 0.08 });
    const porcelain = materials.createArmorMaterial("#D8DFE4", { seed: 908, seamCount: 1, rivetDensity: 0.05 });
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#4A4844",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.48
    });

    const fireboxGlow = materials.createEmissiveMaterial("#FF9A36", 1.35);
    const windowGlow = materials.createEmissiveMaterial("#F5CF82", 1.05);
    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const emissiveMats = [fireboxGlow, windowGlow, lampAmber];
    const baseEmissiveIntensities = [1.35, 1.05, 1.35];

    const root = new THREE.Group();

    // Heavy 2x2 concrete power-yard plate (exact footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#5E605D",
        curbColor: "#2B2D2A",
        seed: 900
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Main Brick Boiler House (occupying NE / centre-east mass) ---
    const houseX = 0.24;
    const houseZ = -0.34;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.24, 1.66), concrete);
    plinth.position.set(houseX, 0.20, houseZ);
    body.add(plinth);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.92, 1.58), brick);
    hall.position.set(houseX, 0.78, houseZ);
    body.add(hall);

    // Tall industrial steel-mullioned windows (south & east sides)
    for (const wx of [-0.14, 0.24, 0.62]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.05), windowGlow);
        win.position.set(wx, 0.78, houseZ + 0.79);
        body.add(win);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.50, 0.07), darkSteel);
        bar.position.set(wx, 0.78, houseZ + 0.79);
        body.add(bar);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.07), darkSteel);
        cross.position.set(wx, 0.78, houseZ + 0.79);
        body.add(cross);
    }
    for (const wz of [-0.82, -0.34, 0.14]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.26), fireboxGlow);
        win.position.set(houseX + 0.62, 0.76, wz);
        body.add(win);
    }

    // Concrete parapet cap & team-marked fascia band
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 1.68), slate);
    roofSlab.position.set(houseX, 1.28, houseZ);
    body.add(roofSlab);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 1.70), bunkerHi);
    fascia.position.set(houseX, 1.32, houseZ);
    markTeam(fascia);
    body.add(fascia);

    // Raised clerestory louver monitor on boiler house roof
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.96), oliveSteel);
    monitor.position.set(houseX, 1.48, houseZ + 0.12);
    body.add(monitor);
    const monitorCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.07, 1.04), darkSteel);
    monitorCap.position.set(houseX, 1.63, houseZ + 0.12);
    body.add(monitorCap);

    // --- Two Stubby Riveted Brick-and-Steel Chimneys (north roof) ---
    const smokePuffs = [];
    for (const [cx, cz, seedOff] of [[-0.08, -0.86, 0], [0.50, -0.86, 1]]) {
        const basePed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.42), concrete);
        basePed.position.set(cx, 1.44, cz);
        body.add(basePed);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.20, 0.96, 12), brick);
        shaft.position.set(cx, 1.98, cz);
        body.add(shaft);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.09, 12), bunkerHi);
        band.position.set(cx, 2.24, cz);
        markTeam(band);
        body.add(band);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.10, 12), darkSteel);
        rim.position.set(cx, 2.48, cz);
        body.add(rim);

        // Two rising coal-smoke puffs per chimney (animated in idle/active)
        for (let p = 0; p < 2; p++) {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(0.13 + p * 0.05, 8, 6), smokeMat);
            puff.position.set(cx, 2.66 + p * 0.18, cz);
            body.add(puff);
            smokePuffs.push({ mesh: puff, bx: cx, by: 2.62, bz: cz, idx: p, off: seedOff });
        }
    }

    // --- Concrete Coal Bunker & Heaped Dark Coal Pile (SW apron) ---
    const bx = -0.58;
    const bz = 0.66;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.08), concrete);
    backWall.position.set(bx, 0.25, bz - 0.36);
    body.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.72), concrete);
    leftWall.position.set(bx - 0.32, 0.25, bz);
    body.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.72), concrete);
    rightWall.position.set(bx + 0.32, 0.25, bz);
    body.add(rightWall);

    // Lumpy coal heap inside bunker
    for (const [ox, oy, oz, r] of [
        [0.0, 0.22, -0.04, 0.32],
        [-0.14, 0.18, 0.14, 0.22],
        [0.14, 0.18, 0.12, 0.24],
        [0.0, 0.32, -0.08, 0.20]
    ]) {
        const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), coalMat);
        lump.scale.set(1.0, 0.72, 1.0);
        lump.position.set(bx + ox, oy, bz + oz);
        body.add(lump);
    }

    // --- Inclined Covered Corrugated-Steel Coal Conveyor ---
    const convGroup = new THREE.Group();
    convGroup.position.set(-0.52, 0.76, -0.10);
    convGroup.rotation.x = 0.62;
    body.add(convGroup);

    const convTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 1.48), galvSteel);
    convGroup.add(convTunnel);
    const convStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 1.48), bunkerHi);
    convStripe.position.set(0, 0.04, 0);
    markTeam(convStripe);
    convGroup.add(convStripe);

    // Conveyor support trestle leg
    const trestle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.76, 0.10), darkSteel);
    trestle.position.set(-0.52, 0.46, -0.04);
    body.add(trestle);

    // Roof coal receiving hopper box
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.44), darkSteel);
    hopper.position.set(-0.34, 1.38, -0.58);
    body.add(hopper);

    // --- Compact SE Yard Transformer & Ceramic Insulator Bushings ---
    const txBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.40, 0.40), oliveSteel);
    txBox.position.set(0.56, 0.28, 0.88);
    body.add(txBox);
    for (const ix of [0.44, 0.56, 0.68]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.24, 8), porcelain);
        ins.position.set(ix, 0.58, 0.88);
        body.add(ins);
    }

    // Small amber yard inspection lamp near conveyor loading boot
    const yardLamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lampAmber);
    yardLamp.position.set(-0.18, 0.62, 0.56);
    body.add(yardLamp);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.0, 910);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [houseX, 1.66, houseZ, 0.44, false],
        [-0.48, 0.88, -0.10, 0.34, false],
        [0.50, 2.38, -0.86, 0.38, true],
        [0.32, 0.42, 0.84, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 911);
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
                                const cycle = (t + p.idx * 0.5 + p.off * 0.25) % 1;
                                p.mesh.position.set(
                                    p.bx + cycle * 0.22,
                                    p.by + cycle * 0.42,
                                    p.bz - cycle * 0.08
                                );
                                const sc = 0.85 + cycle * 0.55;
                                p.mesh.scale.set(sc, sc * 0.82, sc);
                            } else if (mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = (t * 0.5 + p.idx * 0.5 + p.off * 0.25) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.10, p.by + cycle * 0.22, p.bz);
                                const sc = 0.62 + cycle * 0.30;
                                p.mesh.scale.set(sc, sc * 0.78, sc);
                            } else {
                                p.mesh.visible = false;
                            }
                        }
                        if (mode === "active") {
                            fireboxGlow.emissiveIntensity = 1.65 + Math.sin(phase) * 0.35;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 1.9 : 1.1;
                        } else if (mode === "idle") {
                            fireboxGlow.emissiveIntensity = 1.2;
                            lampAmber.emissiveIntensity = 1.35;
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
