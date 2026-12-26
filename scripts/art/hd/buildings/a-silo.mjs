/**
 * Faction A Cherenkovite Silo (GA-B15, sprite id `a-silo`, 2x2 tiles).
 * DS02 UNCC aesthetic: exact 2x2 concrete apron with hazard perimeter rim
 * supporting twin fortified sandy-gold circular containment vats with glowing
 * green Cherenkovite sight-ports, connecting steel transfer catwalk, manifold pipes,
 * and team-colored collar bands & catwalk roof plates.
 */
import {
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 461, seamCount: 3, rivetDensity: 0.8 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 462, seamCount: 2, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 463, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 464, roughness: 0.40, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 465, roughness: 0.54, metalness: 0.60 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#292D32");

    const tibGreen = materials.createEmissiveMaterial("#48FF78", 1.75);
    const tibBright = materials.createEmissiveMaterial("#A6FFC0", 2.5);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.45);
    const emissiveMats = [tibGreen, tibBright, beaconAmber];
    const baseEmissiveIntensities = [1.75, 2.5, 1.45];

    const root = new THREE.Group();

    // Exact 2x2 concrete apron (96x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#65686D",
        curbColor: "#2B2E33",
        seed: 460
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Armored plinth & hazard perimeter rim
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 2.28), armorDark);
    plinth.position.set(0, 0.10, 0.0);
    body.add(plinth);

    const hazardRim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.05, 2.34), hazardMat);
    hazardRim.position.set(0, 0.20, 0.0);
    body.add(hazardRim);

    // Twin fortified sandy-gold circular Cherenkovite containment vats
    const gaugeBars = [];
    for (const sx of [-0.46, 0.46]) {
        const vatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.22, 16), darkSteel);
        vatBase.position.set(sx, 0.30, 0.0);
        body.add(vatBase);

        const vatWall = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.72, 16), armorPrimary);
        vatWall.position.set(sx, 0.76, 0.0);
        body.add(vatWall);

        // Team-colored armored collar band around each vat
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.415, 0.16, 16), armorHighlight);
        collar.position.set(sx, 0.96, 0.0);
        markTeam(collar);
        body.add(collar);

        // Heavy upper rim ring
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 8, 18), metal);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(sx, 1.12, 0.0);
        body.add(rim);

        // Recessed glowing green Cherenkovite crystal storage sight-port
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.10, 16), tibGreen);
        core.position.set(sx, 1.10, 0.0);
        body.add(core);

        // Faceted glowing crystal shard cluster inside the vat opening
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), tibBright);
        shard.position.set(sx, 1.22, 0.0);
        shard.scale.set(0.8, 1.1, 0.8);
        body.add(shard);

        // Vertical front sight-glass level gauge bar facing south (+Z)
        const gaugeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.08), darkSteel);
        gaugeFrame.position.set(sx, 0.68, 0.40);
        body.add(gaugeFrame);

        const gaugeFill = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.06), tibGreen);
        gaugeFill.position.set(sx, 0.64, 0.42);
        body.add(gaugeFill);
        gaugeBars.push(gaugeFill);
    }

    // Central steel transfer catwalk bridging both vats
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.68), metal);
    catwalk.position.set(0, 1.06, -0.06);
    body.add(catwalk);

    const catwalkShield = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.60), armorHighlight);
    catwalkShield.position.set(0, 1.16, -0.06);
    markTeam(catwalkShield);
    body.add(catwalkShield);

    // Steel transfer manifold pipes on north & south flanks
    for (const sz of [-0.66, 0.66]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.22, 10), metal);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(0, 0.42, sz);
        body.add(pipe);
        for (const sx of [-0.46, 0.46]) {
            const valve = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.22), darkSteel);
            valve.position.set(sx, 0.42, sz);
            body.add(valve);
        }
    }

    // Amber safety beacon atop central transfer hub
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), beaconAmber);
    beacon.position.set(0, 1.32, -0.06);
    body.add(beacon);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.45, 468);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.42, 1.18, 0.06, 0.34, false],
        [-0.44, 0.92, 0.26, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 469);
    rubble.scale.set(0.90, 0.90, 0.90);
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
                            tibGreen.emissiveIntensity = 1.35 + Math.sin(phase) * 0.4;
                            tibBright.emissiveIntensity = 1.9 + Math.sin(phase) * 0.4;
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.35;
                            gaugeBars[0].scale.y = 0.85;
                            gaugeBars[1].scale.y = 0.85;
                        } else if (mode === "active") {
                            tibGreen.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.7;
                            tibBright.emissiveIntensity = f % 2 === 1 ? 3.4 : 2.1;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.85;
                            gaugeBars[0].scale.y = 0.65 + (f / Math.max(1, total - 1)) * 0.45;
                            gaugeBars[1].scale.y = 1.10 - (f / Math.max(1, total - 1)) * 0.35;
                        } else {
                            gaugeBars[0].scale.y = 0.6;
                            gaugeBars[1].scale.y = 0.6;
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
