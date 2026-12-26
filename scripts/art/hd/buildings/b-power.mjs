/**
 * Faction B Power Plant (GB-B02, sprite id `b-power`, 2x2 tiles).
 * DS02 NALF aesthetic: angular obsidian stealth reactor housing with
 * glowing crimson-orange plasma core cylinder, twin swept thermal fins
 * with team-colored chevron armor panels, and a rotating southern cooling
 * turbine rotor.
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
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 511, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 512, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 513, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 514, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 515, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 516, roughness: 0.52, metalness: 0.6 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");

  const coreMat = materials.createEmissiveMaterial("#FF4422", 1.55);
  const ringMat = materials.createEmissiveMaterial("#FF9922", 1.35);
  const emissiveMats = [coreMat, ringMat];
  const baseEmissiveIntensities = [1.55, 1.35];

  const root = new THREE.Group();

  // Exact 2x2 obsidian ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 510
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Octagonal angular reactor plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.64, 8), armorPrimary);
  plinth.rotation.y = Math.PI / 8;
  plinth.position.set(0, 0.40, 0.04);
  body.add(plinth);

  const plinthRim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.14, 8), armorHighlight);
  plinthRim.rotation.y = Math.PI / 8;
  plinthRim.position.set(0, 0.76, 0.04);
  body.add(plinthRim);

  // Rear armored conduit spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 0.56), armorDark);
  spine.position.set(0, 0.58, -0.78);
  body.add(spine);

  // Central glowing plasma core column (distinct NALF reactor silhouette)
  const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.34, 10), darkSteel);
  coreBase.position.set(0, 0.98, -0.22);
  body.add(coreBase);

  const coreCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.18, 12), coreMat);
  coreCylinder.position.set(0, 1.66, -0.22);
  body.add(coreCylinder);

  // Containment ribs / cage bands around core
  const cageGroup = new THREE.Group();
  cageGroup.position.set(0, 1.66, -0.22);
  body.add(cageGroup);
  for (const ry of [-0.36, 0.0, 0.36]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.10, 10), darkSteel);
    band.position.y = ry;
    cageGroup.add(band);
  }
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.10), metal);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    rib.position.set(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36);
    rib.rotation.y = -a;
    cageGroup.add(rib);
  }

  // Faceted stealth crown cap atop core
  const coreCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.44, 0.34, 6), armorHighlight);
  coreCap.position.set(0, 2.38, -0.22);
  body.add(coreCap);
  const beaconTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), ringMat);
  beaconTip.position.set(0, 2.62, -0.22);
  body.add(beaconTip);

  // Twin sloped stealth thermal fins flanking the plasma core
  for (const sx of [-1, 1]) {
    const finBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.22, 1.56), armorPrimary);
    finBody.position.set(sx * 0.68, 1.18, -0.02);
    finBody.rotation.z = sx * -0.18;
    body.add(finBody);

    const finEdge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.34, 1.06), armorDark);
    finEdge.position.set(sx * 0.80, 1.28, -0.34);
    finEdge.rotation.z = sx * -0.20;
    body.add(finEdge);

    // Prominent team-colored top chevron strip along each thermal fin
    const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 1.28), crimson);
    finStripe.position.set(sx * 0.72, 1.78, 0.04);
    finStripe.rotation.z = sx * -0.18;
    markTeam(finStripe);
    body.add(finStripe);

    // Slanted thermal radiator vent glow facing south
    const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.10), ringMat);
    ventGlow.position.set(sx * 0.64, 1.02, 0.74);
    body.add(ventGlow);
  }

  // Southern angled cooling deck + rotating exhaust fan turbine
  const southDeck = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.88), armorDark);
  southDeck.position.set(0, 0.64, 0.56);
  body.add(southDeck);

  const fanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.16, 12), metal);
  fanRing.position.set(0, 0.82, 0.56);
  body.add(fanRing);

  const rotor = new THREE.Group();
  rotor.position.set(0, 0.89, 0.56);
  body.add(rotor);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 8), darkSteel);
  rotor.add(hub);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.04, 0.12), metal);
    blade.rotation.y = (b / 3) * Math.PI * 2;
    rotor.add(blade);
  }

  // South access hatch & hazard stripe
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.12), darkSteel);
  hatch.position.set(0, 0.30, 1.02);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.14), hazardMat);
  hatchBar.position.set(0, 0.52, 1.02);
  body.add(hatchBar);

  // Small south team plate
  const frontTab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.24), crimson);
  frontTab.position.set(0, 0.82, 0.94);
  markTeam(frontTab);
  body.add(frontTab);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 518);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.58, 1.88, 0.12, 0.28, false],
    [0.0, 2.48, -0.22, 0.30, true],
    [0.48, 0.94, 0.48, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 519);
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
              rotor.rotation.y = p * Math.PI * 0.66;
              cageGroup.rotation.y = p * Math.PI * 0.25;
              coreMat.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.15;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              rotor.rotation.y = p * Math.PI * 1.33;
              cageGroup.rotation.y = p * Math.PI * 0.5;
              coreMat.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.35;
              ringMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.0;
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
