/**
 * Faction C 1950s GEC Pressurized Reagent Silo (GC-W15, sprite id `c-1950-reagent-silo`, 2x2 tiles).
 * Real-world inspiration: 1950s spherical chemical pressure tanks (Hortonspheres).
 * Completely distinct from UNCC's buried concrete vault dome & NALF's tarpaulin-draped trench.
 * - Clean 2x2 Gotthard-granite curbed containment basin with recessed dark floor and
 *   hollow 4-strip perimeter team-marked curb trim.
 * - Four brushed stainless/ivory spherical steel-and-brass Hortonspheres on braced
 *   dark-steel tubular legs with equatorial brass flange rings, top pressure-relief valves,
 *   and glowing GT09 blue Cherenkovite level sight-glasses (`#0E94F5`, NEVER green).
 * - Central elevated stainless steel catwalk, pressurized transfer pipe manifold with
 *   brass valve wheels, and red warning beacon mounted cleanly on a stem
 *   (apex <= 1.56 inside `headroomTiles: 1.8`).
 * STRICTLY NO bare copper (reserved for Tiers 3-4), NO modern screens.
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

    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 3251, seamCount: 2, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 3252, seamCount: 3, rivetDensity: 0.12 });
    const basinDark = materials.createArmorMaterial("#4F5559", { seed: 3253, seamCount: 2, rivetDensity: 0.10 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3254, roughness: 0.30, metalness: 0.74 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 3255, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3256, roughness: 0.32, metalness: 0.82 });

    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.65);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.48);
    const emissiveMats = [sightBlue, beaconRed];
    const baseEmissiveIntensities = [1.65, 1.48];

    const root = new THREE.Group();

    // Clean 2x2 alpine Gotthard-granite pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#868A86",
        curbColor: "#3D4347",
        seed: 3250
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Curbed Concrete Containment Basin & Hollow 4-Strip Team Trim ---
    const bW = 1.66;
    const bD = 2.08;
    const basinFloor = new THREE.Mesh(new THREE.BoxGeometry(bW, 0.04, bD), basinDark);
    basinFloor.position.set(0, 0.08, 0);
    body.add(basinFloor);

    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.18, 0.12), granite);
        curbNS.position.set(0, 0.14, side * (bD * 0.5 + 0.04));
        body.add(curbNS);
        const trimNS = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.16, 0.06, 0.08), ivoryHi);
        trimNS.position.set(0, 0.25, side * (bD * 0.5 + 0.04));
        markTeam(trimNS);
        body.add(trimNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, bD + 0.04), granite);
        curbEW.position.set(side * (bW * 0.5 + 0.04), 0.14, 0);
        body.add(curbEW);
        const trimEW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, bD + 0.02), ivoryHi);
        trimEW.position.set(side * (bW * 0.5 + 0.04), 0.25, 0);
        markTeam(trimEW);
        body.add(trimEW);
    }

    // --- Four Spherical Steel-and-Brass Hortonspheres (2x2 Cluster) ---
    const positions = [
        [-0.41, -0.49],
        [0.41, -0.49],
        [-0.41, 0.49],
        [0.41, 0.49]
    ];
    const sphereR = 0.31;
    const sphereY = 0.68;

    for (const [sx, sz] of positions) {
        const tank = new THREE.Group();
        tank.position.set(sx, 0, sz);
        body.add(tank);

        // Four braced dark-steel tubular legs seated inside basin
        for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) * 0.5 + Math.PI * 0.25;
            const lx = Math.cos(ang) * (sphereR * 0.86);
            const lz = Math.sin(ang) * (sphereR * 0.86);
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.60, 8), darkSteel);
            leg.position.set(lx, 0.38, lz);
            tank.add(leg);
            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.09), granite);
            foot.position.set(lx, 0.105, lz);
            tank.add(foot);
        }
        // Horizontal tubular cross-tie collar linking legs
        const tieRing = new THREE.Mesh(new THREE.TorusGeometry(sphereR * 0.86, 0.015, 6, 4), darkSteel);
        tieRing.rotation.x = Math.PI * 0.5;
        tieRing.rotation.z = Math.PI * 0.25;
        tieRing.position.set(0, 0.28, 0);
        tank.add(tieRing);

        // Brushed stainless spherical pressure vessel
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(sphereR, 22, 16), stainless);
        sphere.position.set(0, sphereY, 0);
        tank.add(sphere);

        // Equatorial brass flange ring
        const flange = new THREE.Mesh(new THREE.TorusGeometry(sphereR + 0.008, 0.022, 8, 24), brass);
        flange.rotation.x = Math.PI * 0.5;
        flange.position.set(0, sphereY, 0);
        tank.add(flange);

        // Top pressure-relief valve dome & brass dial cap
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.14, 10), darkSteel);
        neck.position.set(0, sphereY + sphereR + 0.04, 0);
        tank.add(neck);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.042, 10), brass);
        cap.position.set(0, sphereY + sphereR + 0.12, 0);
        tank.add(cap);

        // South-facing GT09 blue Cherenkovite level sight-glass tube (NEVER green!)
        const sgZ = sphereR - 0.02;
        const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.22, 10), sightBlue);
        sg.position.set(0, sphereY + 0.04, sgZ);
        tank.add(sg);
        const sgTop = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.032, 10), brass);
        sgTop.position.set(0, sphereY + 0.16, sgZ);
        tank.add(sgTop);
        const sgBot = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.032, 10), brass);
        sgBot.position.set(0, sphereY - 0.08, sgZ);
        tank.add(sgBot);
    }

    // --- Central Elevated Stainless Catwalk & Manifold Standpipe ---
    const hubStand = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.72, 12), darkSteel);
    hubStand.position.set(0, 0.44, 0);
    body.add(hubStand);
    const hubCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), brass);
    hubCollar.position.set(0, 0.76, 0);
    body.add(hubCollar);

    // Horizontal transfer pipes linking all 4 spheres into central manifold
    for (const [sx, sz] of positions) {
        const len = Math.hypot(sx, sz);
        const ang = Math.atan2(sx, sz);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 8), stainless);
        pipe.rotation.x = Math.PI * 0.5;
        pipe.rotation.z = -ang;
        pipe.position.set(sx * 0.5, 0.76, sz * 0.5);
        body.add(pipe);
    }

    // Subtle elevated catwalk spine spanning N-S and E-W
    const walkEW = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.14), stainless);
    walkEW.position.set(0, 1.00, 0);
    body.add(walkEW);
    const walkNS = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.12), stainless);
    walkNS.position.set(0, 1.00, 0);
    body.add(walkNS);

    // Central brass manifold handwheel & red warning beacon on slender mounted stem
    const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 14), brass);
    valveWheel.rotation.x = Math.PI * 0.5;
    valveWheel.position.set(0, 1.14, 0);
    body.add(valveWheel);

    const bStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 8), darkSteel);
    bStem.position.set(0, 1.18, 0);
    body.add(bStem);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 8), beaconRed);
    beacon.position.set(0, 1.48, 0);
    body.add(beacon);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.48, 3257);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.41, 0.96, -0.49, 0.30, false],
        [0.41, 0.96, 0.49, 0.28, false],
        [0.0, 0.98, -0.10, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3258);
    rubble.scale.set(0.90, 0.88, Math.min(0.88, (fullD - 0.08) / fullD));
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
                            sightBlue.emissiveIntensity = 1.65 + 0.65 * Math.sin(phase);
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.72;
                        } else if (mode === "idle") {
                            sightBlue.emissiveIntensity = 1.65;
                            beaconRed.emissiveIntensity = 1.48;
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
