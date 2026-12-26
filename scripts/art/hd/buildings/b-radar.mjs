/**
 * Faction B Communications Center / Radar (GB-B07, sprite id `b-radar`, 2x2 tiles).
 * DS02 NALF aesthetic: faceted obsidian stealth comms plinth with flanking
 * team-colored chevron armor strips, rotating angular twin-panel V-shaped
 * stealth radar array with glowing crimson focal node, and rear sensor fin.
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

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 561, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 562, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 563, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 564, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 565, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 566, roughness: 0.52, metalness: 0.6 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");

  const scannerGlow = materials.createEmissiveMaterial("#FF3322", 1.55);
  const accentGlow = materials.createEmissiveMaterial("#FF8833", 1.35);
  const emissiveMats = [scannerGlow, accentGlow];
  const baseEmissiveIntensities = [1.55, 1.35];

  const root = new THREE.Group();

  // Exact 2x2 obsidian ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 560
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Faceted octagonal obsidian stealth comms plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.98, 0.78, 8), armorPrimary);
  plinth.rotation.y = Math.PI / 8;
  plinth.position.set(0, 0.48, 0.0);
  body.add(plinth);

  const capDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.84, 0.18, 8), armorHighlight);
  capDeck.rotation.y = Math.PI / 8;
  capDeck.position.set(0, 0.94, 0.0);
  body.add(capDeck);

  // Flanking team-colored chevron armor strips along both flanks
  for (const sx of [-0.64, 0.64]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 1.28), crimson);
    strip.position.set(sx, 1.06, 0.0);
    markTeam(strip);
    body.add(strip);
  }
  const frontTab = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.28), crimson);
  frontTab.position.set(0, 1.06, 0.62);
  markTeam(frontTab);
  body.add(frontTab);

  // Beveled central rotating radar pedestal
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.56, 6), armorDark);
  pedestal.position.set(0, 1.32, -0.06);
  body.add(pedestal);

  // Rotating angular twin-panel V-shaped stealth radar array
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 1.66, -0.06);
  body.add(dishPivot);

  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.30, 0.26), metal);
  dishPivot.add(hub);

  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.48, 0.08), metal);
    panel.position.set(sx * 0.38, 0.24, -0.10);
    panel.rotation.y = sx * -0.44;
    panel.rotation.x = -0.32;
    dishPivot.add(panel);

    const panelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.10), crimson);
    panelTrim.position.set(sx * 0.38, 0.40, -0.14);
    panelTrim.rotation.y = sx * -0.44;
    panelTrim.rotation.x = -0.32;
    markTeam(panelTrim);
    dishPivot.add(panelTrim);
  }

  // Forward scanner boom + glowing crimson focal node (unmasked emissive)
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.58), darkSteel);
  boom.position.set(0, 0.24, 0.28);
  dishPivot.add(boom);
  const focalNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), scannerGlow);
  focalNode.position.set(0, 0.26, 0.60);
  dishPivot.add(focalNode);

  // Secondary rear stealth sensor blade fin
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.42), armorDark);
  fin.position.set(-0.56, 1.44, -0.64);
  body.add(fin);
  const finTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), accentGlow);
  finTip.position.set(-0.56, 2.08, -0.64);
  body.add(finTip);

  // South access hatch & hazard bar
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.14), darkSteel);
  hatch.position.set(0, 0.30, 0.96);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.16), hazardMat);
  hatchBar.position.set(0, 0.54, 0.96);
  body.add(hatchBar);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 568);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.24, 1.08, 0.36, 0.28, false],
    [-0.22, 1.38, -0.22, 0.30, true],
    [-0.52, 1.62, -0.62, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 569);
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
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.5;
              scannerGlow.emissiveIntensity = f % 2 === 0 ? 1.65 : 0.95;
            } else if (mode === "active") {
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              scannerGlow.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.05;
              accentGlow.emissiveIntensity = f % 2 === 0 ? 2.0 : 0.85;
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
