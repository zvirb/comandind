/**
 * Faction A Sandbag Wall (GA-B12, sprite id `a-wall`, 1x1 tile).
 * DS02 UNCC aesthetic: exact 1x1 concrete/gravel pad supporting a classic
 * stacked khaki sandbag fortification breastwork with 3 staggered courses of
 * beveled sandbags, dark-steel stakes, crest barbed-wire coils, and flanking
 * armored firing-port bollards with team-colored shields.
 */
import {
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const bagA = materials.createArmorMaterial("#B8A57E", { seed: 421, seamCount: 1, rivetDensity: 0.0 });
    const bagB = materials.createArmorMaterial("#A5916B", { seed: 422, seamCount: 1, rivetDensity: 0.0 });
    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 423, seamCount: 2, rivetDensity: 0.6 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 424, seamCount: 2, rivetDensity: 0.5 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 425, roughness: 0.56, metalness: 0.58 });
    const wireMat = materials.createMetalMaterial("#6A7078", { seed: 426, roughness: 0.45, metalness: 0.72 });

    const markerAmber = materials.createEmissiveMaterial("#FFA822", 1.5);
    const emissiveMats = [markerAmber];
    const baseEmissiveIntensities = [1.5];

    const root = new THREE.Group();

    // Exact 1x1 concrete/gravel ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6A64",
        curbColor: "#333432",
        seed: 420
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Low concrete curb foundation under the sandbag breastwork
    const footing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.10, 0.56), darkSteel);
    footing.position.set(0, 0.08, 0.0);
    body.add(footing);

    // 3 staggered courses of plump rounded khaki sandbags spanning X inside ±0.46
    const addBag = (bx, by, bz, w, mat) => {
        const geo = new THREE.SphereGeometry(0.5, 10, 6);
        geo.scale(w, 0.19, 0.24);
        const bag = new THREE.Mesh(geo, mat);
        bag.position.set(bx, by, bz);
        body.add(bag);
    };

    // Course 1 (bottom double-wide row)
    for (const bz of [-0.14, 0.14]) {
        for (let i = 0; i < 3; i++) {
            addBag(-0.26 + i * 0.26, 0.19, bz, 0.29, (i + (bz > 0 ? 1 : 0)) % 2 === 0 ? bagA : bagB);
        }
    }
    // Course 2 (middle staggered double row)
    for (const bz of [-0.11, 0.11]) {
        for (let i = 0; i < 2; i++) {
            addBag(-0.14 + i * 0.28, 0.34, bz, 0.31, i % 2 === 0 ? bagB : bagA);
        }
        addBag(-0.34, 0.34, bz, 0.18, bagA);
        addBag(0.34, 0.34, bz, 0.18, bagB);
    }
    // Course 3 (top breastwork cap row)
    for (let i = 0; i < 3; i++) {
        addBag(-0.24 + i * 0.24, 0.48, 0.0, 0.28, i % 2 === 0 ? bagA : bagB);
    }

    // Dark-steel reinforcement stakes flanking the sandbag wall
    for (const sx of [-0.28, 0.0, 0.28]) {
        for (const sz of [-0.26, 0.26]) {
            const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.50, 6), darkSteel);
            stake.position.set(sx, 0.30, sz);
            body.add(stake);
        }
    }

    // Coiled concertina / barbed-wire loops along the crest
    for (const wx of [-0.24, -0.08, 0.08, 0.24]) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.014, 5, 10), wireMat);
        coil.position.set(wx, 0.62, 0.0);
        coil.rotation.y = Math.PI / 2;
        coil.rotation.x = 0.25;
        body.add(coil);
    }

    // Flanking sandy-gold armored firing-port corner bollards with team shields
    for (const sx of [-0.40, 0.40]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.52), armorPrimary);
        bollard.position.set(sx, 0.32, 0.0);
        body.add(bollard);

        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.44), armorHighlight);
        shield.position.set(sx, 0.56, 0.0);
        markTeam(shield);
        body.add(shield);
    }

    // Subtle amber warning marker LED on right bollard
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), markerAmber);
    marker.position.set(0.40, 0.66, 0.14);
    body.add(marker);

    // Scaffold, damage scorches, rubble (safe scale inside 1x1 frame)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.85, 428);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.08, 0.52, 0.10, 0.22, false],
        [-0.18, 0.38, 0.18, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 409);
    rubble.scale.set(0.86, 0.92, 0.88);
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
                            markerAmber.emissiveIntensity = 1.1 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            markerAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.7;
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
