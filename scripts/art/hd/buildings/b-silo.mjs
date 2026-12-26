/**
 * Faction B Cherenkovite Silo (GB-B15, sprite id `b-silo`, 2x2 tiles).
 * DS02 NALF aesthetic: exact 2x2 lightened slate/obsidian armored apron with
 * an octagonal Cherenkovite containment silo bunker featuring twin recessed
 * emerald-green glowing Cherenkovite sight-ports, front level gauge bars, angled
 * stealth transfer pipes, crimson beacon, and team-colored collar bands & fins.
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
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 661, seamCount: 3, rivetDensity: 0.7 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 662, seamCount: 3, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 663, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 664, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 665, roughness: 0.40, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 666, roughness: 0.54, metalness: 0.62 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const tibGreen = materials.createEmissiveMaterial("#38EE70", 1.75);
    const tibBright = materials.createEmissiveMaterial("#9EFFBA", 2.5);
    const beaconRed = materials.createEmissiveMaterial("#FF3322", 1.55);
    const emissiveMats = [tibGreen, tibBright, beaconRed];
    const baseEmissiveIntensities = [1.75, 2.5, 1.55];

    const root = new THREE.Group();

    // Exact 2x2 obsidian/slate concrete apron (96x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 660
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

    // Armored octagonal containment silo housing
    const bunkerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.94, 0.52, 8), armorPrimary);
    bunkerBase.rotation.y = Math.PI / 8;
    bunkerBase.position.set(0, 0.48, 0.0);
    body.add(bunkerBase);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.88, 0.14, 8), crimson);
    collar.rotation.y = Math.PI / 8;
    collar.position.set(0, 0.74, 0.0);
    markTeam(collar);
    body.add(collar);

    const upperCap = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.24, 8), armorHighlight);
    upperCap.rotation.y = Math.PI / 8;
    upperCap.position.set(0, 0.92, 0.0);
    body.add(upperCap);

    // Twin recessed emerald-green glowing Cherenkovite containment sight-ports
    const gaugeBars = [];
    for (const sx of [-0.30, 0.30]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.10, 8), darkSteel);
        rim.position.set(sx, 1.04, 0.0);
        body.add(rim);

        const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.10, 8), tibGreen);
        glow.position.set(sx, 1.05, 0.0);
        body.add(glow);

        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), tibBright);
        shard.position.set(sx, 1.16, 0.0);
        shard.scale.set(0.78, 1.15, 0.78);
        body.add(shard);

        // Front level gauge bar facing south (+Z)
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.10), darkSteel);
        frame.position.set(sx, 0.56, 0.84);
        body.add(frame);

        const fill = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.08), tibGreen);
        fill.position.set(sx, 0.52, 0.87);
        body.add(fill);
        gaugeBars.push(fill);
    }

    // Team-colored stealth stabilizer fin plates flanking north/south & sides
    for (const sz of [-0.52, 0.52]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.18), crimson);
        fin.position.set(0, 1.08, sz);
        markTeam(fin);
        body.add(fin);
    }

    // Angled stealth transfer pipes flanking east & west sides
    for (const sx of [-0.78, 0.78]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.16, 8), metal);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(sx, 0.42, 0.0);
        body.add(pipe);
        for (const sz of [-0.50, 0.50]) {
            const valve = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.20), darkSteel);
            valve.position.set(sx, 0.42, sz);
            body.add(valve);
        }
    }

    // Central crimson status beacon mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.28, 6), darkSteel);
    mast.position.set(0, 1.18, -0.26);
    body.add(mast);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), beaconRed);
    beacon.position.set(0, 1.34, -0.26);
    body.add(beacon);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.45, 668);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.32, 1.12, 0.06, 0.34, false],
        [-0.36, 0.88, 0.28, 0.38, true]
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
                            beaconRed.emissiveIntensity = 1.2 + Math.sin(phase) * 0.4;
                            gaugeBars[0].scale.y = 0.85;
                            gaugeBars[1].scale.y = 0.85;
                        } else if (mode === "active") {
                            tibGreen.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.7;
                            tibBright.emissiveIntensity = f % 2 === 1 ? 3.4 : 2.1;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.5 : 0.85;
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
