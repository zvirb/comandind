/**
 * Faction A Advanced Power Plant (GA-B03, sprite id `a-power-adv`, 2x3 tiles).
 * DS02 UNCC aesthetic: heavy armored double-bay clean-fusion turbine hall with
 * three tall cooling/exhaust stacks, twin rotating intake turbines, a glowing
 * cyan capacitor core bank, and team-colored upper roof decks.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 3, palette }) {
  const pal = palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 471, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 472, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 473, seamCount: 3, rivetDensity: 0.8 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 474, seamCount: 2, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 475, roughness: 0.44, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 476, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");

  const coreMat = materials.createEmissiveMaterial("#5CC8FF", 1.45);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [coreMat, beaconMat];
  const baseEmissiveIntensities = [1.45, 1.35];

  const root = new THREE.Group();

  // Exact 2x3 ground plate (96x144 px; Z spans +/- 2.12 in world space)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 470
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Double-bay armored turbine hall spanning north -> south
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.96, 3.45), armorPrimary);
  hall.position.set(0, 0.58, 0.0);
  body.add(hall);

  // Prominent team-colored upper roof decks
  const roofSouth = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 1.45), armorHighlight);
  roofSouth.position.set(0, 1.12, 0.92);
  markTeam(roofSouth);
  body.add(roofSouth);

  const roofMid = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 0.85), armorHighlight);
  roofMid.position.set(0, 1.12, -0.32);
  markTeam(roofMid);
  body.add(roofMid);

  // North armored manifold block holding 3 taller cooling/heat-exchanger stacks
  const stackBase = new THREE.Mesh(new THREE.BoxGeometry(1.54, 1.24, 1.18), armorMid);
  stackBase.position.set(0, 0.72, -1.24);
  body.add(stackBase);

  const stackPositions = [
    [-0.46, -1.42, 1.88, 0.25],
    [0.46, -1.42, 1.88, 0.25],
    [0.0, -0.92, 1.56, 0.22]
  ];
  for (const [sx, sz, sh, sr] of stackPositions) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.82, sr * 1.08, sh, 12), armorDark);
    stack.position.set(sx, 1.32 + sh * 0.5, sz);
    body.add(stack);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.98, sr * 0.98, 0.14, 12), metal);
    collar.position.set(sx, 1.32 + sh * 0.65, sz);
    body.add(collar);

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.90, sr * 0.90, 0.12, 12), hazardMat);
    lip.position.set(sx, 1.32 + sh - 0.08, sz);
    body.add(lip);

    const glow = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.66, sr * 0.66, 0.08, 10), beaconMat);
    glow.position.set(sx, 1.32 + sh + 0.01, sz);
    body.add(glow);
  }

  // Twin rotating cooling intake turbines across middle deck
  const rotors = [];
  for (const tz of [-0.28, 0.52]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.22, 12), darkSteel);
    housing.position.set(-0.34, 1.24, tz);
    body.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(-0.34, 1.33, tz);
    body.add(rotor);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8), metal);
    rotor.add(hub);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 0.10), metal);
      blade.rotation.y = (b / 4) * Math.PI;
      rotor.add(blade);
    }
    rotors.push(rotor);
  }

  // East glowing clean-fusion capacitor core bank (4 cyan coils)
  const capFrame = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.48, 1.72), darkSteel);
  capFrame.position.set(0.42, 1.28, 0.38);
  body.add(capFrame);
  for (const cz of [-0.26, 0.16, 0.58, 1.00]) {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 10), coreMat);
    coil.position.set(0.42, 1.46, cz);
    body.add(coil);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), metal);
    cap.position.set(0.42, 1.68, cz);
    body.add(cap);
  }

  // Side armored coolant pipe run
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 2.85, 8), metal);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(0.82, 0.64, 0.0);
  body.add(pipe);

  // South maintenance blast door & warning stripe
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 0.14), darkSteel);
  door.position.set(-0.18, 0.40, 1.74);
  body.add(door);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.16), hazardMat);
  stripe.position.set(-0.18, 0.74, 1.74);
  body.add(stripe);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.45, 478);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.14, 1.24, 0.85, 0.30, false],
    [-0.46, 1.40, -1.42, 0.34, true],
    [0.42, 1.56, 0.42, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 479);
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
            if (mode === "idle") {
              const p = f / Math.max(1, total);
              rotors[0].rotation.y = p * Math.PI * 0.5;
              rotors[1].rotation.y = -p * Math.PI * 0.5;
              coreMat.emissiveIntensity = f % 2 === 0 ? 1.55 : 1.05;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              rotors[0].rotation.y = p * Math.PI * 1.5;
              rotors[1].rotation.y = -p * Math.PI * 1.5;
              coreMat.emissiveIntensity = f % 2 === 0 ? 2.15 : 1.25;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 0.9;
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
