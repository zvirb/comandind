/**
 * Faction C Power Plant (GC-B02, sprite id `c-power`, 2x2 tiles).
 * DS02 Voltaic / GEC aesthetic: iconic burnished copper & porcelain dynamo
 * sphere mounted on a stepped ivory plinth, encircled by counter-rotating
 * induction rings with glowing electric-cyan arc pulses and four corner
 * ceramic insulator pylons.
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
  const pal = palette || materials.PALETTES.voltaic;
  const { markTeam } = materials;

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 611, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 612, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 613, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 614, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 615, roughness: 0.32, metalness: 0.8 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 616, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.55);
  const arcBright = materials.createEmissiveMaterial("#B5EEFF", 2.0);
  const emissiveMats = [arcCyan, arcBright];
  const baseEmissiveIntensities = [1.55, 2.0];

  const root = new THREE.Group();

  // Exact 2x2 warm stone/parchment ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 610
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Stepped octagonal ivory plinth
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.02, 0.44, 8), ivory);
  basePlinth.rotation.y = Math.PI / 8;
  basePlinth.position.set(0, 0.30, 0.0);
  body.add(basePlinth);

  const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.24, 8), ivoryHi);
  upperPlinth.rotation.y = Math.PI / 8;
  upperPlinth.position.set(0, 0.62, 0.0);
  body.add(upperPlinth);

  // Prominent team-colored base collar & flanking armor panels
  const teamCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 0.14, 8), copper);
  teamCollar.rotation.y = Math.PI / 8;
  teamCollar.position.set(0, 0.72, 0.0);
  markTeam(teamCollar);
  body.add(teamCollar);

  for (const sx of [-0.66, 0.66]) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.78), copper);
    tab.position.set(sx, 0.56, 0.0);
    markTeam(tab);
    body.add(tab);
  }

  // Central pedestal cradle
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.34, 10), darkSteel);
  cradle.position.set(0, 0.90, -0.06);
  body.add(cradle);

  // Iconic porcelain & copper Dynamo Sphere
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 14), porcelain);
  sphere.position.set(0, 1.54, -0.06);
  body.add(sphere);

  // Glowing electric-cyan equatorial band around dynamo sphere
  const eqBand = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 18), arcCyan);
  eqBand.rotation.x = Math.PI / 2;
  eqBand.position.set(0, 1.54, -0.06);
  body.add(eqBand);

  // Copper polar cap & glowing cyan spire terminal
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, 0.24, 10), copper);
  cap.position.set(0, 2.08, -0.06);
  body.add(cap);
  const apexOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), arcBright);
  apexOrb.position.set(0, 2.30, -0.06);
  body.add(apexOrb);

  // Counter-rotating copper induction rings encircling the dynamo sphere
  const ringPivotA = new THREE.Group();
  ringPivotA.position.set(0, 1.54, -0.06);
  body.add(ringPivotA);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 6, 20), copper);
  ringA.rotation.x = 0.52;
  ringPivotA.add(ringA);
  const nodeA = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), arcBright);
  nodeA.position.set(0.76, 0, 0);
  ringPivotA.add(nodeA);

  const ringPivotB = new THREE.Group();
  ringPivotB.position.set(0, 1.54, -0.06);
  body.add(ringPivotB);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 6, 20), copper);
  ringB.rotation.z = 0.72;
  ringPivotB.add(ringB);
  const nodeB = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), arcCyan);
  nodeB.position.set(0, 0.68, 0);
  ringPivotB.add(nodeB);

  // Four corner porcelain ceramic insulator pylons
  for (const sx of [-0.68, 0.68]) {
    for (const sz of [-0.88, 0.78]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.88, 8), stoneDark);
      pylon.position.set(sx, 0.64, sz);
      body.add(pylon);
      for (const cy of [0.84, 1.00]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 10), porcelain);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, cy, sz);
        body.add(ring);
      }
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), arcCyan);
      tip.position.set(sx, 1.14, sz);
      body.add(tip);
    }
  }

  // South maintenance hatch & hazard bar
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.12), darkSteel);
  hatch.position.set(0, 0.26, 0.96);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.14), hazardMat);
  hatchBar.position.set(0, 0.44, 0.96);
  body.add(hatchBar);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 618);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.45, 1.88, 0.08, 0.26, false],
    [0.0, 2.22, -0.06, 0.30, true],
    [0.42, 0.82, 0.46, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 619);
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
              ringPivotA.rotation.y = p * Math.PI * 0.5;
              ringPivotB.rotation.y = -p * Math.PI * 0.5;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.15;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.3;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              ringPivotA.rotation.y = p * Math.PI * 1.5;
              ringPivotB.rotation.y = -p * Math.PI * 1.5;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.35;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.4;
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
