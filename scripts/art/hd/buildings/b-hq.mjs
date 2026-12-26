/**
 * Faction B Construction Yard / HQ (GB-B01, sprite id `b-hq`, 5x5 tiles).
 * DS02 NALF aesthetic: sleek charcoal/obsidian swept-wedge fortress yard
 * with faceted central command spire, twin oblique crimson-trimmed prow
 * bastions flanking a wide recessed southern deployment bay (fits 3x MCV),
 * rotating sensor vane, and sweeping angular gantry crane.
 */
import {
  createGroundPlate,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 501, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 502, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 503, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 504, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 505, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 506, roughness: 0.52, metalness: 0.6 });

  const redGlow = materials.createEmissiveMaterial("#FF3322", 1.45);
  const weldGlow = materials.createEmissiveMaterial("#FFAA44", 2.0);
  const emissiveMats = [redGlow, weldGlow];
  const baseEmissiveIntensities = [1.45, 2.0];

  const root = new THREE.Group();

  // Exact 5x5 obsidian ground plate (240x240 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 500,
    dockStrip: { width: 2.6, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Swept north fabrication spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, 2.35), armorPrimary);
  spine.position.set(0, 0.78, -1.75);
  body.add(spine);

  const spineCap = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.18, 1.75), armorHighlight);
  spineCap.position.set(0, 1.52, -1.75);
  body.add(spineCap);

  // Central faceted pyramid command spire (distinct NALF silhouette!)
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.58, 1.35, 4), armorDark);
  spireBase.rotation.y = Math.PI / 4;
  spireBase.position.set(0, 2.18, -1.72);
  body.add(spireBase);

  const spireBand = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.32, 0.28, 4), crimson);
  spireBand.rotation.y = Math.PI / 4;
  spireBand.position.set(0, 2.52, -1.72);
  markTeam(spireBand);
  body.add(spireBand);

  const spireCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.86, 0.56, 4), armorHighlight);
  spireCap.rotation.y = Math.PI / 4;
  spireCap.position.set(0, 3.04, -1.72);
  body.add(spireCap);

  // Rotating sensor vane atop central spire
  const vanePivot = new THREE.Group();
  vanePivot.position.set(0, 3.45, -1.72);
  body.add(vanePivot);
  const vaneBar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 0.16), metal);
  vanePivot.add(vaneBar);
  for (const sx of [-0.66, 0.66]) {
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), redGlow);
    tip.position.set(sx, 0.04, 0);
    vanePivot.add(tip);
  }

  // Twin oblique swept-wedge side bastions framing the southern deployment bay
  for (const sx of [-1, 1]) {
    const bastion = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.18, 3.25), armorPrimary);
    bastion.position.set(sx * 1.66, 0.70, 0.78);
    body.add(bastion);

    // Angled outer prow fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.05, 1.65), armorHighlight);
    fin.position.set(sx * 2.08, 0.78, -0.35);
    fin.rotation.y = sx * -0.18;
    body.add(fin);

    // Large team-colored crimson wedge roof stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 2.75), crimson);
    stripe.position.set(sx * 1.66, 1.36, 0.72);
    markTeam(stripe);
    body.add(stripe);

    // Southern glowing crimson bay guide slit
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 1.45), redGlow);
    slit.position.set(sx * 1.18, 0.72, 1.45);
    body.add(slit);
  }

  // Recessed central deployment bay (fits 3x MCV)
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 3.25), darkSteel);
  bayFloor.position.set(0, 0.14, 1.08);
  body.add(bayFloor);

  // Sweeping angular gantry crane arm over the deployment bay
  const cranePivot = new THREE.Group();
  cranePivot.position.set(-1.35, 1.52, -0.22);
  body.add(cranePivot);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.24, 0.34), darkSteel);
  arm.position.set(1.25, 0.12, 0.65);
  arm.rotation.y = -0.35;
  cranePivot.add(arm);
  const armTrim = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.08, 0.38), crimson);
  armTrim.position.set(1.15, 0.24, 0.62);
  armTrim.rotation.y = -0.35;
  markTeam(armTrim);
  cranePivot.add(armTrim);
  const welder = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), weldGlow);
  welder.position.set(1.95, -0.32, 0.92);
  welder.visible = false;
  cranePivot.add(welder);

  // Twin side rear exhaust vents
  for (const sx of [-1.55, 1.55]) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.92, 6), darkSteel);
    vent.position.set(sx, 1.92, -1.95);
    body.add(vent);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.75, 508);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-1.15, 1.62, -1.62, 0.48, false],
    [1.15, 1.62, -1.35, 0.42, false],
    [0.0, 2.78, -1.55, 0.46, true],
    [-1.66, 1.46, 0.85, 0.42, true],
    [0.0, 0.22, 1.25, 0.58, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 509);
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
              vanePivot.rotation.y = (f / Math.max(1, total)) * Math.PI;
              cranePivot.rotation.y = 0;
              welder.visible = false;
              redGlow.emissiveIntensity = f % 2 === 0 ? 1.55 : 0.9;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              vanePivot.rotation.y = p * Math.PI * 2;
              cranePivot.rotation.y = Math.sin(p * Math.PI * 2) * 0.28;
              welder.visible = f % 2 === 1;
              redGlow.emissiveIntensity = f % 2 === 0 ? 2.0 : 1.1;
            } else {
              cranePivot.rotation.y = 0;
              welder.visible = false;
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
