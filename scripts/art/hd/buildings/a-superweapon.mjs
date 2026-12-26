/**
 * Faction A Advanced Communications Center / Ion Cannon (GA-B14, sprite id `a-superweapon`, 3x3 tiles).
 * DS02 UNCC aesthetic: fortified 3x3 sandy-gold command bunker with angled corner
 * buttresses, hazard blast perimeter, south telemetry wing with cyan glass array,
 * team-colored roof plates & gimbal yoke shields, topped by a massive high-gain
 * orbital uplink parabolic dish with a pulsing cyan-white Ion Cannon emitter horn.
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

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 441, seamCount: 4, rivetDensity: 0.9 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 442, seamCount: 3, rivetDensity: 0.7 });
    const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 443, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 444, roughness: 0.36, metalness: 0.76 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 445, roughness: 0.52, metalness: 0.62 });
    const glass = materials.createGlassMaterial(pal.accent || "#3BA4E8");
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#292D32");

    const ionCyan = materials.createEmissiveMaterial("#38C8FF", 1.7);
    const ionWhite = materials.createEmissiveMaterial("#D8F8FF", 2.6);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.5);
    const strobeMats = [];
    const emissiveMats = [ionCyan, ionWhite, beaconAmber];
    const baseEmissiveIntensities = [1.7, 2.6, 1.5];

    const root = new THREE.Group();

    // Exact 3x3 concrete apron (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#65686D",
        curbColor: "#2B2E33",
        seed: 440
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.242

    // Fortified blast plinth & hazard perimeter rim
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.24, fullD * 0.84), armorDark);
    plinth.position.set(0, 0.14, 0.0);
    body.add(plinth);

    const hazardRim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.06, fullD * 0.86), hazardMat);
    hazardRim.position.set(0, 0.26, 0.0);
    body.add(hazardRim);

    // Main fortified octagonal-shouldered sandy-gold command bunker
    const core = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.78, fullD * 0.68), armorPrimary);
    core.position.set(0, 0.66, -0.06);
    body.add(core);

    // Reinforced angled corner buttresses
    for (const sx of [-1.14, 1.14]) {
        for (const sz of [-1.26, 1.14]) {
            const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.90, 0.42), armorHighlight);
            buttress.position.set(sx, 0.62, sz);
            buttress.rotation.z = sx > 0 ? 0.14 : -0.14;
            body.add(buttress);
        }
    }

    // Upper bunker deck & team-colored roof armor plates
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.14, fullD * 0.60), metal);
    deck.position.set(0, 1.08, -0.06);
    body.add(deck);

    for (const sx of [-0.76, 0.76]) {
        const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, fullD * 0.50), armorHighlight);
        roofPlate.position.set(sx, 1.18, -0.06);
        markTeam(roofPlate);
        body.add(roofPlate);
    }

    // South telemetry control wing with cyan glass window array & entrance
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 0.66), armorPrimary);
    wing.position.set(0, 0.56, 1.24);
    body.add(wing);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.18, 0.10), glass);
    visor.position.set(0, 0.68, 1.56);
    body.add(visor);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.10), darkSteel);
    door.position.set(0, 0.39, 1.56);
    body.add(door);

    const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.09, 0.56), armorHighlight);
    wingRoof.position.set(0, 0.90, 1.22);
    markTeam(wingRoof);
    body.add(wingRoof);

    // Side power capacitor banks flanking the main bunker
    for (const sx of [-1.22, 1.22]) {
        for (const sz of [-0.52, 0.34]) {
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.62, 10), darkSteel);
            cap.position.set(sx, 0.56, sz);
            body.add(cap);
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.03, 6, 12), ionCyan);
            band.rotation.x = Math.PI / 2;
            band.position.set(sx, 0.68, sz);
            body.add(band);
        }
    }

    // Heavy dish rotation turret base & team-colored gimbal yoke
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.30, 12), darkSteel);
    turretBase.position.set(0, 1.26, -0.14);
    body.add(turretBase);

    const azPivot = new THREE.Group();
    azPivot.position.set(0, 1.42, -0.14);
    body.add(azPivot);

    for (const sx of [-0.42, 0.42]) {
        const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.36), armorHighlight);
        yoke.position.set(sx, 0.24, 0.0);
        markTeam(yoke);
        azPivot.add(yoke);
    }

    // Massive orbital uplink parabolic dish (kept comfortably below headroom 3.0)
    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 0.50, 0.0);
    dishPivot.rotation.x = 0.22; // tilted slightly forward toward viewer in idle
    azPivot.add(dishPivot);

    const dishBack = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.34, 0.34, 18), metal);
    dishBack.position.set(0, 0.08, 0.0);
    dishPivot.add(dishBack);

    const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.065, 8, 24), armorHighlight);
    dishRim.rotation.x = Math.PI / 2;
    dishRim.position.set(0, 0.25, 0.0);
    dishPivot.add(dishRim);

    const dishInner = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.28, 0.22, 18), darkSteel);
    dishInner.position.set(0, 0.14, 0.0);
    dishPivot.add(dishInner);

    // Three tripod emitter struts converging at the Ion Cannon feed horn
    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.86, 6), metal);
        strut.position.set(Math.cos(a) * 0.42, 0.48, Math.sin(a) * 0.42);
        strut.rotation.z = Math.cos(a) * 0.72;
        strut.rotation.x = -Math.sin(a) * 0.72;
        dishPivot.add(strut);
    }

    // Glowing cyan-white Ion Cannon emitter feed horn & uplink beam core
    const emitterPod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.20, 10), darkSteel);
    emitterPod.position.set(0, 0.72, 0.0);
    dishPivot.add(emitterPod);

    const emitterCore = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), ionCyan);
    emitterCore.position.set(0, 0.82, 0.0);
    dishPivot.add(emitterCore);

    const uplinkBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.20, 0.56, 10), ionWhite);
    uplinkBeam.position.set(0, 1.06, 0.0);
    uplinkBeam.visible = false;
    dishPivot.add(uplinkBeam);

    // 6 perimeter dish strobes (chasing sequence when charging/firing)
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const m = materials.createEmissiveMaterial("#55D6FF", 1.3);
        strobeMats.push(m);
        emissiveMats.push(m);
        baseEmissiveIntensities.push(1.3);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), m);
        bulb.position.set(Math.cos(a) * 0.94, 0.30, Math.sin(a) * 0.94);
        dishPivot.add(bulb);
    }

    // Corner bunker warning beacons
    for (const sx of [-1.24, 1.24]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), beaconAmber);
        b.position.set(sx, 1.12, -1.32);
        body.add(b);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.75, 448);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.44, 1.72, -0.06, 0.46, false],
        [-0.72, 1.18, 0.62, 0.50, true],
        [0.14, 0.96, 1.18, 0.42, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 449);
    rubble.scale.set(0.92, 0.92, 0.90);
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
                        if (mode === "idle") {
                            azPivot.rotation.y = Math.sin(phase) * 0.35;
                            dishPivot.rotation.x = 0.22 + Math.sin(phase) * 0.08;
                            uplinkBeam.visible = false;
                            ionCyan.emissiveIntensity = 1.45 + Math.sin(phase) * 0.45;
                            for (let i = 0; i < strobeMats.length; i++) {
                                strobeMats[i].emissiveIntensity = 0.95 + Math.sin(phase + i * 0.9) * 0.35;
                            }
                        } else if (mode === "active") {
                            azPivot.rotation.y = phase;
                            dishPivot.rotation.x = 0.0; // locked skyward
                            uplinkBeam.visible = true;
                            uplinkBeam.scale.set(f % 2 === 0 ? 1.15 : 0.82, 1.0, f % 2 === 0 ? 1.15 : 0.82);
                            ionCyan.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.9;
                            ionWhite.emissiveIntensity = f % 2 === 1 ? 3.5 : 2.2;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.8;
                            for (let i = 0; i < strobeMats.length; i++) {
                                const lit = (i % 3) === (f % 3);
                                strobeMats[i].emissiveIntensity = lit ? 3.0 : 0.5;
                            }
                        } else {
                            azPivot.rotation.y = 0;
                            dishPivot.rotation.x = 0.22;
                            uplinkBeam.visible = false;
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
