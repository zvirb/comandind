/**
 * Faction C Flak & Coil Nest (GC-B11, sprite id `c-aa-site`, 1x1 tile).
 * DS02 Voltaic / GEC aesthetic: ivory & stone circular bastion with copper trim
 * and team-colored collar ring & dorsal turret shields, mounting a rotating
 * porcelain/copper flak turret with twin skyward-angled copper flak-coil barrels
 * flanking a pulsing electric-cyan targeting spire.
 */
import {
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 691, seamCount: 3, rivetDensity: 0.4 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 692, seamCount: 2, rivetDensity: 0.35 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 693, seamCount: 2, rivetDensity: 0.15 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 694, roughness: 0.32, metalness: 0.8 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 695, roughness: 0.52, metalness: 0.62 });

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.6);
    const arcBright = materials.createEmissiveMaterial("#C4F2FF", 2.4);
    const flakAmber = materials.createEmissiveMaterial("#FFCC44", 2.35);
    const emissiveMats = [arcCyan, arcBright, flakAmber];
    const baseEmissiveIntensities = [1.6, 2.4, 2.35];

    const root = new THREE.Group();

    // Exact 1x1 warm stone/parchment ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 690
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Circular ivory/stone armored AA bastion base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.49, 0.38, 12), ivory);
    base.position.set(0, 0.25, 0.0);
    body.add(base);

    // Copper trim flange & team-colored collar ring
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.08, 12), copper);
    trim.position.set(0, 0.44, 0.0);
    body.add(trim);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.42, 0.11, 12), copper);
    collar.position.set(0, 0.52, 0.0);
    markTeam(collar);
    body.add(collar);

    // Rotating porcelain & copper AA flak turret
    const turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.58, 0.0);
    body.add(turretPivot);

    // Low cylindrical turret drum
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.28, 10), porcelain);
    drum.position.set(0, 0.14, 0.0);
    turretPivot.add(drum);

    // Cap plate
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.09, 10), ivoryHi);
    cap.position.set(0, 0.30, 0.0);
    turretPivot.add(cap);

    // Twin dorsal team-colored cheek shields flanking the barrels
    for (const sx of [-0.26, 0.26]) {
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.42), copper);
        shield.position.set(sx, 0.24, 0.0);
        markTeam(shield);
        turretPivot.add(shield);
    }

    // Central pulsing electric-cyan targeting spire
    const spireStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.075, 0.48, 8), copper);
    spireStem.position.set(0, 0.56, -0.06);
    turretPivot.add(spireStem);

    for (const iy of [0.46, 0.62]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 10), porcelain);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, iy, -0.06);
        turretPivot.add(ring);
    }

    const spireOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), arcCyan);
    spireOrb.position.set(0, 0.84, -0.06);
    turretPivot.add(spireOrb);

    // Twin skyward-angled copper flak-coil barrels
    const gunYoke = new THREE.Group();
    gunYoke.position.set(0, 0.30, 0.04);
    gunYoke.rotation.x = -0.62; // pitched upward for anti-air fire
    turretPivot.add(gunYoke);

    const flashes = [];
    for (let i = 0; i < 2; i++) {
        const sx = i === 0 ? -0.15 : 0.15;

        const breech = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.22), darkSteel);
        breech.position.set(sx, 0, -0.04);
        gunYoke.add(breech);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.52, 8), copper);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(sx, 0, 0.26);
        gunYoke.add(barrel);

        for (const iz of [0.16, 0.30, 0.42]) {
            const ins = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.015, 6, 10), porcelain);
            ins.position.set(sx, 0, iz);
            gunYoke.add(ins);
        }

        // Alternating cyan / amber compact flak muzzle flashes
        const fMat = i === 0 ? arcBright : flakAmber;
        const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), fMat);
        flash.position.set(sx, 0, 0.58);
        flash.visible = false;
        gunYoke.add(flash);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (safe scale inside 1x1 frame)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.35, 698);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.12, 0.94, 0.02, 0.22, false],
        [-0.16, 0.64, 0.18, 0.24, true]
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
                            turretPivot.rotation.y = Math.sin(phase) * 0.28;
                            arcCyan.emissiveIntensity = 1.4 + Math.sin(phase) * 0.45;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
                        } else if (mode === "active") {
                            turretPivot.rotation.y = Math.sin(phase) * 0.48;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.5;
                            flashes[0].visible = f % 2 === 0;
                            flashes[1].visible = f % 2 === 1;
                        } else {
                            turretPivot.rotation.y = 0;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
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
