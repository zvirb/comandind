/**
 * Faction C 1950s GEC Alpine Guard Tower (GC-W32, sprite id `c-1950-alpine-guard-tower`, 1x1 tiles).
 * Period look (1950s Swiss Alpine border observation & fortress guard tower):
 * tall slim precast slate-ivory concrete column with vertical rib buttresses,
 * cantilevered octagonal armoured cupola with narrow rangefinder slits,
 * team-marked trim collar, single 20 mm autocannon barrel, external steel
 * service ladder, compact focused arc searchlight, and twin signal flare tubes.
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
    const pal = palette || materials.PALETTES.gec;
    const { markTeam } = materials;

    const ivoryConcrete = materials.createArmorMaterial(pal.armor || "#D6D3C9", { seed: 3201, seamCount: 3, rivetDensity: 0.14 });
    const slateSteel = materials.createArmorMaterial(pal.armorHighlight || "#6F7B84", { seed: 3202, seamCount: 2, rivetDensity: 0.28 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2A3036", { seed: 3203, roughness: 0.45, metalness: 0.72 });
    const opticGlass = materials.createArmorMaterial("#223846", { seed: 3204, seamCount: 1, rivetDensity: 0.0 });
    const beamMat = new THREE.MeshBasicMaterial({
        color: "#E8F6FF",
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    const arcGlow = materials.createEmissiveMaterial("#D8F2FF", 2.0);
    const muzzleGlow = materials.createEmissiveMaterial("#FFBA48", 0.0);
    const emissiveMats = [arcGlow, muzzleGlow];
    const baseEmissiveIntensities = [2.0, 0.0];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#787C7E",
        curbColor: "#3A3F44",
        seed: 3200
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Plinth & Tall Slim Precast Concrete Column with Vertical Buttresses ---
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.22, 8), slateSteel);
    plinth.position.set(0, 0.19, 0);
    body.add(plinth);

    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 1.56, 8), ivoryConcrete);
    column.position.set(0, 1.04, 0);
    body.add(column);

    // Four vertical concrete rib buttresses
    for (const [bx, bz] of [[0, 0.24], [0, -0.24], [0.24, 0], [-0.24, 0]]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(bx === 0 ? 0.08 : 0.10, 1.48, bz === 0 ? 0.08 : 0.10), slateSteel);
        rib.position.set(bx, 1.00, bz);
        body.add(rib);
    }

    // External steel service ladder on rear face
    for (const lx of [-0.06, 0.06]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.52, 0.022), darkSteel);
        rail.position.set(lx, 1.02, -0.29);
        body.add(rail);
    }
    for (let ry = 0.32; ry <= 1.66; ry += 0.22) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.020, 0.020), darkSteel);
        rung.position.set(0, ry, -0.29);
        body.add(rung);
    }

    // --- Cantilevered Octagonal Armoured Cupola ---
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.16, 8), slateSteel);
    collar.position.set(0, 1.88, 0);
    markTeam(collar);
    body.add(collar);

    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.36, 8), ivoryConcrete);
    cupola.position.set(0, 2.14, 0);
    body.add(cupola);

    // Narrow tinted optical rangefinder slit band
    const slitBand = new THREE.Mesh(new THREE.CylinderGeometry(0.428, 0.428, 0.07, 8), opticGlass);
    slitBand.position.set(0, 2.20, 0);
    body.add(slitBand);

    // Rangefinder ears on sides of cupola
    for (const sx of [-0.42, 0.42]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.12), darkSteel);
        ear.position.set(sx, 2.20, 0.06);
        body.add(ear);
    }

    // Conical armoured cupola cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.18, 8), slateSteel);
    cap.position.set(0, 2.41, 0);
    markTeam(cap);
    body.add(cap);

    // --- Single 20 mm Autocannon Turret Ring ---
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 2.06, 0);
    body.add(gunPivot);

    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), darkSteel);
    mantlet.position.set(0, 0.0, 0.38);
    gunPivot.add(mantlet);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.46, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.0, 0.62);
    gunPivot.add(barrel);

    const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), muzzleGlow);
    muzzleFlash.rotation.x = Math.PI / 2;
    muzzleFlash.position.set(0, 0.0, 0.88);
    muzzleFlash.visible = false;
    gunPivot.add(muzzleFlash);

    // --- Compact Focused Arc Searchlight & Twin Signal Flare Tubes ---
    const lightPivot = new THREE.Group();
    lightPivot.position.set(0.12, 2.55, 0.10);
    body.add(lightPivot);

    const lampDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.18, 10), darkSteel);
    lampDrum.rotation.x = Math.PI / 2 - 0.20;
    lampDrum.position.set(0, 0.02, 0.04);
    lightPivot.add(lampDrum);

    const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10), arcGlow);
    lampLens.rotation.x = Math.PI / 2 - 0.20;
    lampLens.position.set(0, 0.04, 0.13);
    lightPivot.add(lampLens);

    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 10, 1, true), beamMat);
    beamCone.rotation.x = -Math.PI / 2 - 0.20;
    beamCone.position.set(0, -0.05, 0.54);
    lightPivot.add(beamCone);

    // Twin signal flare tubes on the left roof shoulder
    for (const fx of [-0.16, -0.10]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), darkSteel);
        tube.position.set(fx, 2.56, 0.08);
        tube.rotation.x = 0.22;
        body.add(tube);
    }

    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.5, 3210);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 2.40, 0.0, 0.22, false],
        [0.24, 2.08, 0.22, 0.22, false],
        [-0.18, 1.12, 0.18, 0.20, true],
        [0.0, 0.36, -0.20, 0.20, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3211);
    rubble.scale.set(0.88, 0.85, Math.min(0.88, (fullD - 0.1) / fullD));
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
                            lightPivot.rotation.y = Math.sin(phase) * 0.50;
                            gunPivot.rotation.y = Math.sin(phase) * 0.40;
                            beamCone.visible = true;
                            muzzleFlash.visible = f % 2 === 0;
                            arcGlow.emissiveIntensity = 2.8;
                            muzzleGlow.emissiveIntensity = f % 2 === 0 ? 2.8 : 0.0;
                        } else if (mode === "idle") {
                            lightPivot.rotation.y = Math.sin(phase) * 0.22;
                            gunPivot.rotation.y = Math.sin(phase * 0.5) * 0.14;
                            beamCone.visible = false;
                            muzzleFlash.visible = false;
                            arcGlow.emissiveIntensity = 1.9;
                            muzzleGlow.emissiveIntensity = 0.0;
                        } else {
                            lightPivot.rotation.y = 0;
                            gunPivot.rotation.y = 0;
                            beamCone.visible = false;
                            muzzleFlash.visible = false;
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
