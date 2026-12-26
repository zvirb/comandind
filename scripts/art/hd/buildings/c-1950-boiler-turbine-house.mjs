/**
 * Faction C 1950s GEC Oil-Boiler Turbine House (GC-W02, sprite id `c-1950-boiler-turbine-house`, 2x2 tiles).
 * Period look (1947-1956 Swiss thermal reserve turbine station): crisp
 * slate-ivory modernist concrete boiler hall with clerestory ribbon windows,
 * gently arched slate roof shell, twin slim painted-steel flues with faint
 * steam wisps in `idle`/`active`, exterior brass pressure manifolds and dial
 * gauges along the south wall, and a horizontal cylindrical riveted diesel
 * day-tank cradled in a curbed concrete containment bay.
 * NO Cherenkovite crystal power at Tier 1 and NO bare copper (reserved for Tiers 3-4).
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

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 941, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 942, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 943, seamCount: 3, rivetDensity: 0.12 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 944, seamCount: 3, rivetDensity: 0.16 });
    const paintedSteel = materials.createMetalMaterial("#92A0AA", { seed: 945, roughness: 0.42, metalness: 0.56 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#343B42", { seed: 946, roughness: 0.48, metalness: 0.66 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 947, roughness: 0.34, metalness: 0.78 });
    const steamMat = new THREE.MeshStandardMaterial({
        color: "#DCE3E8",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.46
    });

    const windowGlow = materials.createEmissiveMaterial("#FFE1A0", 1.15);
    const gaugeGlow = materials.createEmissiveMaterial("#FFF0C0", 1.35);
    const statusLamp = materials.createEmissiveMaterial("#FFB84D", 1.4);
    const emissiveMats = [windowGlow, gaugeGlow, statusLamp];
    const baseEmissiveIntensities = [1.15, 1.35, 1.4];

    const root = new THREE.Group();

    // Clean alpine stone 2x2 footprint plate
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#85857E",
        curbColor: "#3D4245",
        seed: 940
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Modernist Slate-Ivory Boiler & Turbine Hall (north half, east-west) ---
    const hallZ = -0.50;
    const hallPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.20, 1.12), granite);
    hallPlinth.position.set(0.0, 0.18, hallZ);
    body.add(hallPlinth);

    const hallWalls = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.80, 1.04), ivory);
    hallWalls.position.set(0.0, 0.68, hallZ);
    body.add(hallWalls);

    // Tall horizontal steel-mullioned clerestory ribbon windows (south & north)
    for (const wz of [hallZ + 0.525, hallZ - 0.525]) {
        const winStrip = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.26, 0.04), windowGlow);
        winStrip.position.set(0.06, 0.82, wz);
        body.add(winStrip);
        for (const mx of [-0.40, -0.08, 0.24, 0.56]) {
            const mul = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.06), darkSteel);
            mul.position.set(mx, 0.82, wz);
            body.add(mul);
        }
    }

    // Gently arched modernist roof shell + team-marked fascia band
    const roofBase = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.10, 1.16), slateRoof);
    roofBase.position.set(0.0, 1.12, hallZ);
    body.add(roofBase);

    const vaultGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.66, 18, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, slateRoof);
    vault.scale.set(1.0, 0.36, 1.0);
    vault.position.set(0.0, 1.16, hallZ);
    body.add(vault);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 1.18), ivoryHi);
    fascia.position.set(0.0, 1.14, hallZ);
    markTeam(fascia);
    body.add(fascia);

    // --- Twin Slim Painted-Steel Flues (west side, cleanly framed) ---
    const steamPuffs = [];
    for (const [fx, fz, idx] of [[-0.56, -0.82, 0], [-0.28, -0.82, 1]]) {
        const collarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 12), granite);
        collarBase.position.set(fx, 1.32, fz);
        body.add(collarBase);

        const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.82, 12), paintedSteel);
        flue.position.set(fx, 1.72, fz);
        body.add(flue);

        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.05, 12), darkSteel);
        ring.position.set(fx, 1.92, fz);
        body.add(ring);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.07, 12), ivoryHi);
        band.position.set(fx, 1.62, fz);
        markTeam(band);
        body.add(band);

        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), steamMat);
        puff.position.set(fx, 2.22, fz);
        body.add(puff);
        steamPuffs.push({ mesh: puff, bx: fx, by: 2.18, bz: fz, off: idx });
    }

    // Small twin-flue steel brace strut
    const flueBrace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.06), darkSteel);
    flueBrace.position.set(-0.42, 1.72, -0.82);
    body.add(flueBrace);

    // --- Exterior Brass Pressure Manifolds & Analog Dial Gauges (south wall) ---
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.18, 10), brass);
    manifold.rotation.z = Math.PI / 2;
    manifold.position.set(0.08, 0.44, hallZ + 0.60);
    body.add(manifold);

    for (const gx of [-0.30, 0.08, 0.46]) {
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.30, 8), brass);
        riser.position.set(gx, 0.34, hallZ + 0.60);
        body.add(riser);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), gaugeGlow);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(gx, 0.56, hallZ + 0.62);
        body.add(dial);
    }

    // Spinning external pressure relief turbine governor indicator on east wall
    const governorPivot = new THREE.Group();
    governorPivot.position.set(0.84, 0.54, hallZ);
    body.add(governorPivot);
    const govRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), brass);
    govRing.rotation.z = Math.PI / 2;
    governorPivot.add(govRing);
    const govBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 0.04), darkSteel);
    governorPivot.add(govBar);

    // --- Horizontal Riveted Diesel Day-Tank in Curbed Concrete Bay (SW/South apron) ---
    const tankZ = 0.68;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.10, 0.80), granite);
    curb.position.set(-0.14, 0.14, tankZ);
    body.add(curb);

    for (const sx of [-0.52, 0.24]) {
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.52), granite);
        saddle.position.set(sx, 0.28, tankZ);
        body.add(saddle);
    }

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.06, 16), paintedSteel);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-0.14, 0.52, tankZ);
    body.add(tank);

    // Tank end-caps and team-marked collar
    for (const ex of [-0.67, 0.39]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), darkSteel);
        cap.rotation.z = ex < 0 ? Math.PI / 2 : -Math.PI / 2;
        cap.scale.set(1.0, 0.38, 1.0);
        cap.position.set(ex, 0.52, tankZ);
        body.add(cap);
    }
    const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.18, 16), ivoryHi);
    tankBand.rotation.z = Math.PI / 2;
    tankBand.position.set(-0.14, 0.52, tankZ);
    markTeam(tankBand);
    body.add(tankBand);

    // Brass fuel feed pipe connecting day-tank to boiler hall manifold
    const feedPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.62, 8), brass);
    feedPipe.rotation.x = Math.PI / 2;
    feedPipe.position.set(0.08, 0.44, 0.34);
    body.add(feedPipe);

    // Small switchgear box with status lamp (SE corner)
    const switchBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.32), darkSteel);
    switchBox.position.set(0.68, 0.30, 0.72);
    body.add(switchBox);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), statusLamp);
    lamp.position.set(0.68, 0.56, 0.72);
    body.add(lamp);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.88, 950);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 1.38, hallZ, 0.44, false],
        [-0.14, 0.74, tankZ, 0.34, false],
        [-0.42, 1.94, -0.82, 0.36, true],
        [0.54, 0.52, 0.64, 0.32, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 951);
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
                        for (const p of steamPuffs) {
                            if (mode === "active") {
                                p.mesh.visible = true;
                                const cycle = (t + p.off * 0.5) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.14, p.by + cycle * 0.24, p.bz);
                                const sc = 0.78 + cycle * 0.52;
                                p.mesh.scale.set(sc, sc * 0.78, sc);
                            } else if (mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = (t * 0.5 + p.off * 0.5) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.06, p.by + cycle * 0.12, p.bz);
                                p.mesh.scale.set(0.62, 0.52, 0.62);
                            } else {
                                p.mesh.visible = false;
                            }
                        }
                        if (mode === "active") {
                            governorPivot.rotation.x = phase * 2;
                            statusLamp.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.0;
                        } else if (mode === "idle") {
                            governorPivot.rotation.x = phase;
                            statusLamp.emissiveIntensity = 1.4;
                        } else {
                            governorPivot.rotation.x = 0;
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
