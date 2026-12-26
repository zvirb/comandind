/**
 * Faction A Power Plant (GA-B02, sprite id `a-power`, 2x2 tiles).
 * DS02 UNCC aesthetic: heavy armored turbine block with twin tall cooling
 * stacks, rotating intake turbine fan, amber/cyan capacitor core bank, and
 * team-colored upper roof deck.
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

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 431, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 432, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 433, seamCount: 3, rivetDensity: 0.8 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 434, seamCount: 2, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 435, roughness: 0.44, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 436, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");

  const coreMat = materials.createEmissiveMaterial("#5CC8FF", 1.35);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [coreMat, beaconMat];
  const baseEmissiveIntensities = [1.35, 1.35];

  const root = new THREE.Group();

  // Exact 2x2 ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 430
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main turbine hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.92, 1.92), armorPrimary);
  hall.position.set(-0.04, 0.56, 0.08);
  body.add(hall);

  // Team-colored upper roof deck
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 1.12), armorHighlight);
  roof.position.set(-0.04, 1.08, 0.34);
  markTeam(roof);
  body.add(roof);

  // North armored manifold block holding twin cooling/exhaust stacks
  const stackBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.18, 0.86), armorMid);
  stackBase.position.set(0, 0.69, -0.68);
  body.add(stackBase);

  for (const sx of [-0.42, 0.42]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.55, 12), armorDark);
    stack.position.set(sx, 1.95, -0.72);
    body.add(stack);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.14, 12), metal);
    collar.position.set(sx, 2.38, -0.72);
    body.add(collar);

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12), hazardMat);
    lip.position.set(sx, 2.66, -0.72);
    body.add(lip);

    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), beaconMat);
    glow.position.set(sx, 2.71, -0.72);
    body.add(glow);
  }

  // Front-left rotating cooling intake turbine
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.24, 12), darkSteel);
  housing.position.set(-0.32, 1.18, 0.36);
  body.add(housing);

  const rotor = new THREE.Group();
  rotor.position.set(-0.32, 1.28, 0.36);
  body.add(rotor);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 8), metal);
  rotor.add(hub);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.11), metal);
    blade.rotation.y = (b / 4) * Math.PI;
    rotor.add(blade);
  }

  // South-east glowing capacitor core bank
  const capFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.88), darkSteel);
  capFrame.position.set(0.44, 1.24, 0.38);
  body.add(capFrame);
  for (const cz of [0.14, 0.38, 0.62]) {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.38, 10), coreMat);
    coil.position.set(0.44, 1.40, cz);
    body.add(coil);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), metal);
    cap.position.set(0.44, 1.60, cz);
    body.add(cap);
  }

  // South maintenance door & warning stripe
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.12), darkSteel);
  door.position.set(-0.22, 0.40, 1.06);
  body.add(door);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.14), hazardMat);
  stripe.position.set(-0.22, 0.72, 1.06);
  body.add(stripe);

  // Side coolant pipe run
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 1.42, 8), metal);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(0.78, 0.62, 0.08);
  body.add(pipe);

  // Scaffold, damage scorches, and rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.15, 438);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.12, 1.18, 0.42, 0.28, false],
    [-0.42, 1.28, -0.68, 0.30, true],
    [0.44, 1.50, 0.36, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 439);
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
              rotor.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.5;
              coreMat.emissiveIntensity = f % 2 === 0 ? 1.45 : 1.05;
            } else if (mode === "active") {
              rotor.rotation.y = (f / Math.max(1, total)) * Math.PI;
              coreMat.emissiveIntensity = f % 2 === 0 ? 1.9 : 1.3;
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
