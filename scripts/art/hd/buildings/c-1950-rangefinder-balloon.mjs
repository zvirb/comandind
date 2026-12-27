/**
 * Faction C 1950s GEC Tethered Rangefinder Balloon (GC-W13, sprite id `c-1950-rangefinder-balloon`, 1x1 tiles).
 * Real-world inspiration: 1950s artillery survey kytoon balloons.
 * - Compact 1x1 Gotthard-granite mooring pad with hollow 4-strip perimeter `markTeam` curb trim,
 *   dark-steel & slate-ivory motorized cable winch drum, brass gear housing, analog dial gauge,
 *   and two strapped stainless helium cylinders.
 * - Taut steel tether cable rising smoothly to a streamlined silver-doped aerodynamic kytoon
 *   balloon (aligned largely along Z with a slight oblique angle so |x| <= 0.39 inside the narrow
 *   64x189 frame — strictly 0 clipped cells!).
 * - Triple stabilizing tail fins carrying crisp `markTeam` trim bands, underslung slate-ivory
 *   optical spotter gondola with twin optical blue-grey camera lenses (`#6B93AB`), spinning
 *   3-cup brass anemometer wind sensor, and red airway beacon.
 * - STRICTLY NO bare copper (reserved for Tiers 3-4) and NO modern digital screens.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addWire(THREE, parent, a, b, mat, r = 0.008) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, diff.length(), 5), mat);
    seg.position.copy(va.add(vb).multiplyScalar(0.5));
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(seg);
}

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 3131, seamCount: 2, rivetDensity: 0.10 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 3132, seamCount: 1, rivetDensity: 0.08 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 3133, seamCount: 2, rivetDensity: 0.10 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 3134, seamCount: 2, rivetDensity: 0.12 });
    const silverFabric = materials.createMetalMaterial("#C8D2D8", { seed: 3135, roughness: 0.34, metalness: 0.52 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3136, roughness: 0.28, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 3137, roughness: 0.50, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3138, roughness: 0.32, metalness: 0.80 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.14,
        metalness: 0.48
    });
    const dialFace = new THREE.MeshStandardMaterial({
        color: "#F0ECE0",
        roughness: 0.55,
        metalness: 0.05
    });

    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.75);
    const padAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const emissiveMats = [beaconRed, padAmber];
    const baseEmissiveIntensities = [1.75, 1.35];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#858985",
        curbColor: "#3D4347",
        seed: 3130
    });
    plate.scale.set(0.92, 1.0, 0.92);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Hollow 4-Strip Perimeter Team-Marked Curb Trim (1x1 mooring pad) ---
    const cW = 0.78;
    const cD = 1.08;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(cW + 0.06, 0.08, 0.06), granite);
        curbNS.position.set(0, 0.12, side * (cD * 0.5));
        body.add(curbNS);
        const trimNS = new THREE.Mesh(new THREE.BoxGeometry(cW + 0.06, 0.04, 0.045), ivoryHi);
        trimNS.position.set(0, 0.18, side * (cD * 0.5));
        markTeam(trimNS);
        body.add(trimNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, cD), granite);
        curbEW.position.set(side * (cW * 0.5), 0.12, 0);
        body.add(curbEW);
        const trimEW = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, cD - 0.04), ivoryHi);
        trimEW.position.set(side * (cW * 0.5), 0.18, 0);
        markTeam(trimEW);
        body.add(trimEW);
    }

    // --- 2. Compact Motorized Cable Winch, Brass Gearbox & Helium Bottles ---
    const winchBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.44), darkSteel);
    winchBase.position.set(-0.04, 0.16, 0.06);
    body.add(winchBase);

    for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.22), slate);
        frame.position.set(-0.04 + side * 0.16, 0.30, 0.04);
        body.add(frame);
    }
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.26, 12), stainless);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(-0.04, 0.31, 0.04);
    body.add(winchDrum);

    const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.16), brass);
    gearBox.position.set(0.19, 0.28, 0.04);
    body.add(gearBox);
    // Tiny analog cable-tension dial
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 10), dialFace);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(-0.04, 0.27, 0.27);
    body.add(dial);
    const padLamp = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), padAmber);
    padLamp.position.set(-0.22, 0.26, 0.24);
    body.add(padLamp);

    // Two strapped stainless helium supply cylinders on north side of winch pad
    for (const cx of [-0.14, 0.02]) {
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.42, 10), stainless);
        bottle.position.set(cx, 0.32, -0.32);
        body.add(bottle);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), brass);
        cap.position.set(cx, 0.53, -0.32);
        body.add(cap);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.14), darkSteel);
    strap.position.set(-0.06, 0.32, -0.32);
    body.add(strap);

    // Winch fairlead A-frame guide post
    const fairlead = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.36, 6), darkSteel);
    fairlead.position.set(0, 0.38, -0.02);
    body.add(fairlead);

    // --- 3. Floating Silver Aerodynamic Kytoon Balloon + Gondola + Tether ---
    const anchorTop = [0, 0.54, -0.02];
    const balloonGroup = new THREE.Group();
    const baseBalloonY = 2.42;
    balloonGroup.position.set(0, baseBalloonY, -0.10);
    body.add(balloonGroup);

    // Dynamic tether cable linking winch fairlead to balloon bridle
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 1.0, 5), darkSteel);
    body.add(cable);

    const updateCable = () => {
        const va = new THREE.Vector3(anchorTop[0], anchorTop[1], anchorTop[2]);
        const vb = new THREE.Vector3(
            balloonGroup.position.x,
            balloonGroup.position.y - 0.36,
            balloonGroup.position.z + 0.04
        );
        const diff = vb.clone().sub(va);
        cable.scale.set(1, diff.length(), 1);
        cable.position.copy(va.add(vb).multiplyScalar(0.5));
        cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    };
    updateCable();

    // Slightly angled elongated aerodynamic kytoon envelope (kept narrow inside |x| <= 0.38!)
    const envGroup = new THREE.Group();
    envGroup.rotation.y = 0.24;
    envGroup.rotation.x = -0.12;
    balloonGroup.add(envGroup);

    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.30, 20, 14), silverFabric);
    hull.scale.set(0.92, 0.94, 2.08);
    envGroup.add(hull);

    // Subtle longitudinal seam ribs & nose cone cap
    const seamBand = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.014, 6, 18), slate);
    seamBand.scale.set(0.94, 0.96, 1.0);
    seamBand.position.set(0, 0, -0.12);
    envGroup.add(seamBand);
    const teamRing = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.022, 8, 18), ivoryHi);
    teamRing.scale.set(0.94, 0.96, 1.0);
    teamRing.position.set(0, 0, 0.14);
    markTeam(teamRing);
    envGroup.add(teamRing);

    const noseCap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 10), brass);
    noseCap.rotation.x = -Math.PI / 2;
    noseCap.position.set(0, 0, -0.62);
    envGroup.add(noseCap);

    // Triple stabilizing tail fins (top vertical + twin swept lower lateral fins with team trim)
    const topFin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.26, 0.36), slate);
    topFin.position.set(0, 0.22, 0.44);
    envGroup.add(topFin);
    const topFinStripe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.08, 0.24), ivoryHi);
    topFinStripe.position.set(0, 0.30, 0.44);
    markTeam(topFinStripe);
    envGroup.add(topFinStripe);

    for (const side of [-1, 1]) {
        const latFin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.030, 0.32), slate);
        latFin.position.set(side * 0.21, -0.10, 0.44);
        latFin.rotation.z = side * -0.46;
        envGroup.add(latFin);
        const fStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.042, 0.12), ivoryHi);
        fStripe.position.set(side * 0.24, -0.12, 0.48);
        fStripe.rotation.z = side * -0.46;
        markTeam(fStripe);
        envGroup.add(fStripe);
    }

    // Airway warning beacon atop dorsal tail fin
    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), beaconRed);
    topBeacon.position.set(0, 0.38, 0.50);
    envGroup.add(topBeacon);

    // Underslung GEC optical spotter gondola & 4 thin rigging wires
    const gondola = new THREE.Group();
    gondola.position.set(0, -0.42, 0.0);
    balloonGroup.add(gondola);

    for (const sx of [-0.10, 0.10]) {
        for (const sz of [-0.12, 0.12]) {
            addWire(THREE, balloonGroup, [sx * 1.4, -0.22, sz * 1.4], [sx, -0.35, sz], darkSteel, 0.006);
        }
    }
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.28), ivory);
    gondola.add(gBody);
    const gBand = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.045, 0.29), darkSteel);
    gBand.position.set(0, -0.04, 0);
    gondola.add(gBand);
    // Twin stereoscopic optical-glass camera lenses
    for (const side of [-1, 1]) {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 10), brass);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 0.052, 0.01, -0.15);
        gondola.add(bezel);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.058, 10), opticalGlass);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.052, 0.01, -0.155);
        gondola.add(lens);
    }

    // Spinning 3-cup brass wind-sensor anemometer hanging below gondola
    const anemMast = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.13, 6), darkSteel);
    anemMast.position.set(0, -0.12, 0.08);
    gondola.add(anemMast);
    const anemSpin = new THREE.Group();
    anemSpin.position.set(0, -0.19, 0.08);
    gondola.add(anemSpin);
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.012), brass);
        arm.rotation.y = ang;
        arm.position.set(Math.cos(ang) * 0.055, 0, -Math.sin(ang) * 0.055);
        anemSpin.add(arm);
        const cup = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), brass);
        cup.position.set(Math.cos(ang) * 0.105, 0, -Math.sin(ang) * 0.105);
        anemSpin.add(cup);
    }

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 2.25, 3139);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.08, 0.22, 0.04, 0.18, false],
        [0.08, 0.14, -0.14, 0.20, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3140);
    rubble.scale.set(0.84, 0.80, Math.min(0.84, (fullD - 0.10) / fullD));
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
                            balloonGroup.position.set(Math.sin(phase) * 0.04, baseBalloonY + Math.cos(phase * 2) * 0.08, -0.10);
                            anemSpin.rotation.y = phase * 2.0;
                            winchDrum.rotation.x = phase * 0.5;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.8 : 0.85;
                            padAmber.emissiveIntensity = 1.65;
                        } else if (mode === "idle") {
                            balloonGroup.position.set(Math.sin(phase) * 0.025, baseBalloonY + Math.sin(phase) * 0.05, -0.10);
                            anemSpin.rotation.y = phase;
                            winchDrum.rotation.x = 0;
                            beaconRed.emissiveIntensity = 1.75;
                            padAmber.emissiveIntensity = 1.35;
                        } else if (mode === "unpowered") {
                            balloonGroup.position.set(0, baseBalloonY - 0.36, -0.06);
                            anemSpin.rotation.y = 0;
                            beaconRed.emissiveIntensity = 0.0;
                            padAmber.emissiveIntensity = 0.0;
                        } else {
                            balloonGroup.position.set(0.02, baseBalloonY - 0.14, -0.08);
                            anemSpin.rotation.y = 0;
                        }
                        updateCable();
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
