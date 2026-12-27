/**
 * Faction C 1950s GEC Crystal Ring Power Station (GC-W03, sprite id `c-1950-crystal-ring-station`, 2x3 tiles).
 * Real-world inspiration: Swiss power stations and research reactors of the 1950s (story panel 4.6).
 * Completely distinct from UNCC concrete Calder Hall cooling tower & NALF locomotive boiler.
 * - Clean alpine slate-ivory modernist turbine hall (north half) with ribbon optical/warm
 *   windows, hollow perimeter team-marked parapet trim, and a slim cylindrical stainless
 *   and concrete cooling stack (apex <= 2.34 inside `headroomTiles: 2.6`).
 * - South-centre courtyard holding a waist-high heavy brushed-steel Cherenkovite containment
 *   ring pierced by eight small glowing cyan-blue inspection windows (`#0E94F5`, GT09 —
 *   NEVER green; off in `unpowered`, subtle circling pulse in `active`).
 * - White enamel switchgear cabinets with brass dials and noticeably thin dark-steel cables.
 * STRICTLY NO sparks, NO coils, and NO bare copper (reserved for Tiers 3-4).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2601, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDEAE2", { seed: 2602, seamCount: 2, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2603, seamCount: 4, rivetDensity: 0.14 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 2604, seamCount: 3, rivetDensity: 0.18 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2605, roughness: 0.36, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2606, roughness: 0.48, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2607, roughness: 0.34, metalness: 0.80 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.16,
        metalness: 0.42
    });

    const winGlow = materials.createEmissiveMaterial("#FFE1A4", 1.12);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.35);
    // Individual window materials so current pulse circles cleanly around the ring in `active`
    const ringWindowMats = [];
    for (let i = 0; i < 8; i++) {
        ringWindowMats.push(materials.createEmissiveMaterial("#0E94F5", 1.75));
    }
    const emissiveMats = [winGlow, beaconRed, ...ringWindowMats];
    const baseEmissiveIntensities = [1.12, 1.35, ...ringWindowMats.map(() => 1.75)];

    const root = new THREE.Group();

    // Clean alpine granite-concrete 2x3 compound plate
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#858884",
        curbColor: "#3D4347",
        seed: 2600
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- North Half: Clean Alpine Slate-Ivory Modernist Turbine Hall ---
    const hallZ = -0.68;
    const hallW = 1.66;
    const hallD = 0.96;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.10, 0.22, hallD + 0.10), granite);
    plinth.position.set(0, 0.17, hallZ);
    body.add(plinth);

    const hallWalls = new THREE.Mesh(new THREE.BoxGeometry(hallW, 0.96, hallD), ivory);
    hallWalls.position.set(0, 0.74, hallZ);
    body.add(hallWalls);

    // Tall horizontal ribbon windows facing south courtyard & flanks
    const ribbonS = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.24, 0.30, 0.05), winGlow);
    ribbonS.position.set(0, 0.84, hallZ + hallD * 0.5 + 0.01);
    body.add(ribbonS);
    for (const mx of [-0.42, 0.0, 0.42]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.33, 0.07), darkSteel);
        mullion.position.set(mx, 0.84, hallZ + hallD * 0.5 + 0.012);
        body.add(mullion);
    }
    for (const side of [-1, 1]) {
        const rSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, hallD - 0.26), opticalGlass);
        rSide.position.set(side * (hallW * 0.5 + 0.01), 0.84, hallZ);
        body.add(rSide);
    }

    // Flat slate roof & hollow perimeter team-marked parapet trim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.12, 0.10, hallD + 0.12), slateRoof);
    roof.position.set(0, 1.27, hallZ);
    body.add(roof);
    for (const side of [-1, 1]) {
        const pNS = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.16, 0.09, 0.09), ivoryHi);
        pNS.position.set(0, 1.33, hallZ + side * (hallD * 0.5 + 0.035));
        markTeam(pNS);
        body.add(pNS);
        const pEW = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, hallD + 0.06), ivoryHi);
        pEW.position.set(side * (hallW * 0.5 + 0.035), 1.33, hallZ);
        markTeam(pEW);
        body.add(pEW);
    }

    // Slim cylindrical stainless & concrete cooling stack (apex y ≈ 2.28 inside headroom 2.6!)
    const stackX = 0.48;
    const stackZ = -0.84;
    const stackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.42, 16), granite);
    stackBase.position.set(stackX, 1.48, stackZ);
    body.add(stackBase);
    const stackShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.58, 16), stainless);
    stackShaft.position.set(stackX, 1.94, stackZ);
    body.add(stackShaft);
    const stackCap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.06, 16), darkSteel);
    stackCap.position.set(stackX, 2.24, stackZ);
    body.add(stackCap);
    const stackBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), beaconRed);
    stackBeacon.position.set(stackX, 2.31, stackZ);
    body.add(stackBeacon);

    // Compact glazed rooftop skylight monitor on west roof half
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.46), ivoryHi);
    monitor.position.set(-0.34, 1.38, hallZ + 0.04);
    body.add(monitor);
    const monGlass = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.36), opticalGlass);
    monGlass.position.set(-0.34, 1.46, hallZ + 0.04);
    body.add(monGlass);

    // --- South-Centre Courtyard: Waist-High Steel Cherenkovite Containment Ring ---
    // STRICTLY NO sparks, NO coils, NO bare copper!
    const ringZ = 0.44;
    const ringPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.74, 0.12, 24), granite);
    ringPlinth.position.set(0, 0.12, ringZ);
    body.add(ringPlinth);

    // Subtle open-ended team-marked collar ring beneath the steel torus
    const plinthBand = new THREE.Mesh(new THREE.CylinderGeometry(0.71, 0.725, 0.07, 24, 1, true), ivoryHi);
    plinthBand.position.set(0, 0.14, ringZ);
    markTeam(plinthBand);
    body.add(plinthBand);

    // Waist-high heavy brushed-steel ring casing
    const steelRing = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.145, 14, 32), stainless);
    steelRing.rotation.x = Math.PI / 2;
    steelRing.position.set(0, 0.36, ringZ);
    body.add(steelRing);

    // Six dark-steel radial mounting clamps anchoring the containment ring
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.30, 0.34), darkSteel);
        clamp.position.set(Math.cos(ang) * 0.50, 0.30, ringZ + Math.sin(ang) * 0.50);
        clamp.rotation.y = -ang + Math.PI / 2;
        body.add(clamp);
    }

    // Eight small glowing cyan-blue Cherenkovite inspection windows embedded cleanly around ring top/outer rim
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const rWin = 0.50;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.12), ringWindowMats[i]);
        win.position.set(Math.cos(ang) * rWin, 0.49, ringZ + Math.sin(ang) * rWin);
        win.rotation.y = -ang;
        body.add(win);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.15), brass);
        bezel.position.set(Math.cos(ang) * rWin, 0.47, ringZ + Math.sin(ang) * rWin);
        bezel.rotation.y = -ang;
        body.add(bezel);
    }

    // Clean recessed alpine courtyard disc inside the ring
    const innerPad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20), slateRoof);
    innerPad.position.set(0, 0.18, ringZ);
    body.add(innerPad);

    // --- White Enamel Switchgear Cabinets & Noticeably Thin Power Cables ---
    for (const sx of [-0.66, 0.66]) {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.32), ivoryHi);
        cab.position.set(sx, 0.28, 1.06);
        body.add(cab);
        const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.05, 0.34), slateRoof);
        topCap.position.set(sx, 0.51, 1.06);
        body.add(topCap);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 8), brass);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(sx, 0.38, 1.23);
        body.add(dial);

        // Noticeably thin dark-steel cable from switchgear cabinet straight to containment ring
        const cabCable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 6), darkSteel);
        cabCable.rotation.x = Math.PI / 2;
        cabCable.rotation.z = sx < 0 ? 0.56 : -0.56;
        cabCable.position.set(sx * 0.68, 0.22, 0.80);
        body.add(cabCable);

        // Noticeably thin dark-steel feed cable running from containment ring into turbine hall
        const hallCable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 6), darkSteel);
        hallCable.rotation.x = Math.PI / 2;
        hallCable.position.set(sx * 0.42, 0.26, -0.06);
        body.add(hallCable);
    }

    // Scaffold, damage scorches, rubble (2x3 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.4, 2610);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.24, 1.38, hallZ, 0.46, false],
        [stackX, 1.88, stackZ, 0.32, false],
        [0.0, 0.52, ringZ, 0.48, true],
        [-0.64, 0.52, 1.02, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2611);
    rubble.scale.set(0.90, 0.88, Math.min(0.90, (fullD - 0.1) / fullD));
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
                            for (let i = 0; i < ringWindowMats.length; i++) {
                                const wave = Math.sin(phase * 2 - (i / 8) * Math.PI * 2);
                                ringWindowMats[i].emissiveIntensity = 1.65 + wave * 0.85;
                            }
                            beaconRed.emissiveIntensity = 1.55 + Math.sin(phase) * 0.35;
                        } else if (mode === "idle") {
                            for (let i = 0; i < ringWindowMats.length; i++) {
                                const wave = Math.sin(phase - (i / 8) * Math.PI * 2);
                                ringWindowMats[i].emissiveIntensity = 1.25 + wave * 0.30;
                            }
                            beaconRed.emissiveIntensity = 1.2;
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
