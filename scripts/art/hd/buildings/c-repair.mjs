/**
 * Faction C Repair Bay (GC-B08, sprite id `c-repair`, 5x5 tiles per Q56).
 * DS02 Voltaic / GEC aesthetic: exact 5x5 warm stone apron (`240x240 px`) with
 * a massive open central copper-ringed electromagnetic repair & reclamation pad
 * sized for a 4-tile MCV/builder, recessed copper induction rails, glowing cyan
 * repair cross emblem, vaulted porcelain & copper control pavilion on the west
 * flank, overhead copper gantry bridge, and twin articulated arc-welding arms.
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

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 751, seamCount: 3, rivetDensity: 0.4 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 752, seamCount: 3, rivetDensity: 0.34 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 753, seamCount: 2, rivetDensity: 0.14 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 754, roughness: 0.30, metalness: 0.82 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 755, roughness: 0.52, metalness: 0.62 });
    const platformMat = materials.createArmorMaterial("#484B50", { seed: 756, seamCount: 3, rivetDensity: 0.15 });
    const glass = materials.createGlassMaterial(pal.accent || "#38BDF8");
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.85);
    const arcWhite = materials.createEmissiveMaterial("#D2F6FF", 3.1);
    const emissiveMats = [arcCyan, arcWhite];
    const baseEmissiveIntensities = [1.85, 3.1];

    const root = new THREE.Group();

    // Exact 5x5 warm stone/parchment apron (240x240 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 750
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~7.071

    // --- Open central copper-ringed electromagnetic repair & reclamation pad ---
    const padX = 0.44;
    const padZ = 0.28;
    const padW = 3.16;
    const padD = 4.92;

    const padDeck = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.14, padD), platformMat);
    padDeck.position.set(padX, 0.09, padZ);
    body.add(padDeck);

    // Hazard perimeter curbs framing east, south & north edges
    const hazSouth = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.10, 0.22), hazardMat);
    hazSouth.position.set(padX, 0.16, padZ + padD * 0.5 + 0.08);
    body.add(hazSouth);

    const hazNorth = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.10, 0.22), hazardMat);
    hazNorth.position.set(padX, 0.16, padZ - padD * 0.5 - 0.08);
    body.add(hazNorth);

    const hazEast = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, padD), hazardMat);
    hazEast.position.set(padX + padW * 0.5 + 0.08, 0.16, padZ);
    body.add(hazEast);

    // Recessed burnished-copper induction rails along the pad
    for (const rx of [-0.94, 0.94]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, padD - 0.72), copper);
        rail.position.set(padX + rx, 0.175, padZ);
        body.add(rail);
    }

    // Copper electromagnetic ring + glowing electric-cyan repair cross emblem
    const emRing = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.06, 8, 28), copper);
    emRing.rotation.x = Math.PI / 2;
    emRing.position.set(padX, 0.175, padZ);
    body.add(emRing);

    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.30), arcCyan);
    crossH.position.set(padX, 0.172, padZ);
    body.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.035, 1.32), arcCyan);
    crossV.position.set(padX, 0.172, padZ);
    body.add(crossV);

    // Team-colored bumper shields on east flank of the pad
    for (const sz of [-1.42, 1.42]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 1.32), copper);
        trim.position.set(padX + padW * 0.5 + 0.18, 0.16, padZ + sz);
        markTeam(trim);
        body.add(trim);
    }

    // --- North-west flank: Vaulted porcelain & copper control pavilion ---
    const shopX = -1.66;
    const shopZ = -0.30;

    const shopPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.20, fullD * 0.76), ivory);
    shopPlinth.position.set(shopX, 0.12, shopZ);
    body.add(shopPlinth);

    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.86, fullD * 0.68), ivoryHi);
    shopBody.position.set(shopX, 0.62, shopZ);
    body.add(shopBody);

    // Barrel-vaulted porcelain roof aligned cleanly along Z via geometry rotation
    const vaultGeo = new THREE.CylinderGeometry(0.54, 0.54, fullD * 0.64, 16, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.rotateY(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, porcelain);
    vault.position.set(shopX, 1.04, shopZ);
    body.add(vault);

    // Copper arch ribs across the vaulted roof
    for (const rz of [-1.85, -0.62, 0.62, 1.85]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.042, 6, 18, Math.PI), copper);
        rib.position.set(shopX, 1.04, shopZ + rz);
        body.add(rib);
    }

    // Team-colored roof side banners flanking the vault
    for (const sx of [-0.46, 0.46]) {
        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, fullD * 0.58), copper);
        banner.position.set(shopX + sx, 1.12, shopZ);
        markTeam(banner);
        body.add(banner);
    }

    // East-facing recessed bay door & glass telemetry strip
    const toolDoor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.62, 1.46), darkSteel);
    toolDoor.position.set(shopX + 0.54, 0.50, shopZ + 0.42);
    body.add(toolDoor);

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.60), hazardMat);
    doorHeader.position.set(shopX + 0.54, 0.86, shopZ + 0.42);
    body.add(doorHeader);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 1.62), glass);
    visor.position.set(shopX + 0.54, 0.82, shopZ - 1.18);
    body.add(visor);

    // Domed porcelain control cupola atop NW pavilion end
    const domeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.14, 12), copper);
    domeCollar.position.set(shopX - 0.04, 1.56, -1.68);
    markTeam(domeCollar);
    body.add(domeCollar);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), porcelain);
    dome.position.set(shopX - 0.04, 1.62, -1.68);
    body.add(dome);

    // --- Overhead burnished-copper resonance gantry bridge ---
    const gantryZ = -0.82;
    const eastLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.02, 0.48), copper);
    eastLeg.position.set(padX + padW * 0.5 + 0.14, 1.08, gantryZ);
    body.add(eastLeg);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.30, 0.52), copper);
    beam.position.set(0.18, 2.08, gantryZ);
    body.add(beam);

    const archShield = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.18, 0.58), copper);
    archShield.position.set(0.38, 2.24, gantryZ);
    markTeam(archShield);
    body.add(archShield);

    // Twin articulated copper arc-welding pylons reaching over the pad
    const armPivots = [];
    const sparkMeshes = [];
    for (let i = 0; i < 2; i++) {
        const ax = -0.34 + i * 1.44;
        const pivot = new THREE.Group();
        pivot.position.set(ax, 1.92, gantryZ + 0.16);
        body.add(pivot);

        const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 10), darkSteel);
        pivot.add(joint);

        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.24), porcelain);
        boom.position.set(0, -0.22, 0.58);
        boom.rotation.x = 0.28;
        pivot.add(boom);

        const ins = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12), copper);
        ins.position.set(0, -0.22, 0.58);
        pivot.add(ins);

        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.24, 8), copper);
        head.position.set(0, -0.46, 1.12);
        pivot.add(head);

        const nozzleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), arcCyan);
        nozzleGlow.position.set(0, -0.58, 1.12);
        pivot.add(nozzleGlow);

        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), arcWhite);
        spark.position.set(0, -0.74, 1.12);
        spark.visible = false;
        pivot.add(spark);

        armPivots.push(pivot);
        sparkMeshes.push(spark);
    }

    // Corner cyan arc-beacon bollards
    for (const [bx, bz] of [[2.16, 2.94], [2.16, -2.56], [-2.12, 2.94], [-1.70, -2.30]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.58, 8), copper);
        post.position.set(bx, 0.36, bz);
        body.add(post);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), arcCyan);
        beacon.position.set(bx, 0.72, bz);
        body.add(beacon);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 758);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-1.56, 1.56, 0.22, 0.62, false],
        [0.42, 0.28, 0.56, 0.78, true],
        [0.36, 2.34, -0.76, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 459);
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
                            armPivots[0].rotation.y = Math.sin(phase) * 0.18;
                            armPivots[1].rotation.y = -Math.sin(phase) * 0.18;
                            sparkMeshes[0].visible = false;
                            sparkMeshes[1].visible = false;
                            arcCyan.emissiveIntensity = 1.3 + Math.sin(phase) * 0.4;
                        } else if (mode === "active") {
                            armPivots[0].rotation.y = Math.sin(phase) * 0.34;
                            armPivots[1].rotation.y = -Math.sin(phase + 0.8) * 0.34;
                            sparkMeshes[0].visible = f % 2 === 0;
                            sparkMeshes[1].visible = f % 2 === 1;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.7;
                            arcWhite.emissiveIntensity = 3.6;
                        } else {
                            armPivots[0].rotation.y = 0;
                            armPivots[1].rotation.y = 0;
                            sparkMeshes[0].visible = false;
                            sparkMeshes[1].visible = false;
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
