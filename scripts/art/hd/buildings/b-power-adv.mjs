/**
 * Faction B Advanced Power Plant (GB-B03, sprite id `b-power-adv`, 2x3 tiles).
 * DS02 NALF aesthetic: twin-core stealth fusion reactor on a 2x3 obsidian
 * plate with dual glowing crimson-orange plasma columns inside counter-rotating
 * containment cages, swept dorsal thermal fins with team-colored chevron
 * armor panels, and dual southern cooling turbine rotors.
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
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 551, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 552, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 553, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 554, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 555, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 556, roughness: 0.52, metalness: 0.6 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");

  const coreMat = materials.createEmissiveMaterial("#FF4422", 1.55);
  const ringMat = materials.createEmissiveMaterial("#FF9922", 1.35);
  const emissiveMats = [coreMat, ringMat];
  const baseEmissiveIntensities = [1.55, 1.35];

  const root = new THREE.Group();

  // Exact 2x3 obsidian ground plate (96x144 px; Z spans +/- 2.12)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 550
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main long stealth reactor chassis spine
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.72, 3.55), armorPrimary);
  chassis.position.set(0, 0.46, 0.0);
  body.add(chassis);

  const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 3.25), armorHighlight);
  deckTrim.position.set(0, 0.86, 0.0);
  body.add(deckTrim);

  // Twin glowing plasma core columns inside counter-rotating containment cages
  const cages = [];
  for (const [cz, ch] of [[-1.18, 1.48], [0.12, 1.18]]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.34, 10), darkSteel);
    base.position.set(0, 1.06, cz);
    body.add(base);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, ch, 12), coreMat);
    core.position.set(0, 1.22 + ch * 0.5, cz);
    body.add(core);

    const cage = new THREE.Group();
    cage.position.set(0, 1.22 + ch * 0.5, cz);
    body.add(cage);
    for (const fy of [-0.32, 0, 0.32]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.09, 10), darkSteel);
      band.position.y = fy * ch;
      cage.add(band);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.075, ch + 0.06, 0.09), metal);
      rib.position.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
      rib.rotation.y = -a;
      cage.add(rib);
    }
    cages.push(cage);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 0.30, 6), armorHighlight);
    cap.position.set(0, 1.22 + ch + 0.14, cz);
    body.add(cap);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), ringMat);
    tip.position.set(0, 1.22 + ch + 0.36, cz);
    body.add(tip);
  }

  // Armored conduit bridge connecting the twin cores
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 1.15), metal);
  bridge.position.set(0, 1.56, -0.52);
  body.add(bridge);

  // Twin long swept dorsal thermal fins flanking both cores
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.30, 1.16, 3.05), armorDark);
    fin.position.set(sx * 0.72, 1.18, -0.22);
    fin.rotation.z = sx * -0.16;
    body.add(fin);

    // Prominent team-colored top chevron panels along both fins
    const finTeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 2.55), crimson);
    finTeam.position.set(sx * 0.76, 1.78, -0.16);
    finTeam.rotation.z = sx * -0.16;
    markTeam(finTeam);
    body.add(finTeam);

    const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.10), ringMat);
    ventGlow.position.set(sx * 0.68, 1.04, 1.30);
    body.add(ventGlow);
  }

  // Dual southern cooling turbine rotors side-by-side
  const rotors = [];
  for (const sx of [-0.38, 0.38]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.16, 12), metal);
    ring.position.set(sx, 0.96, 1.24);
    body.add(ring);

    const rotor = new THREE.Group();
    rotor.position.set(sx, 1.04, 1.24);
    body.add(rotor);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.10, 8), darkSteel);
    rotor.add(hub);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.10), metal);
      blade.rotation.y = (b / 3) * Math.PI * 2;
      rotor.add(blade);
    }
    rotors.push(rotor);
  }

  // South team-colored tab + maintenance hatch & hazard bar
  const frontTab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.28), crimson);
  frontTab.position.set(0, 0.96, 1.66);
  markTeam(frontTab);
  body.add(frontTab);

  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.40, 0.14), darkSteel);
  hatch.position.set(0, 0.34, 1.78);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.16), hazardMat);
  hatchBar.position.set(0, 0.58, 1.78);
  body.add(hatchBar);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 558);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.58, 1.88, -0.35, 0.30, false],
    [0.0, 2.86, -1.18, 0.32, true],
    [0.32, 1.12, 1.18, 0.30, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 559);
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
              cages[0].rotation.y = p * Math.PI * 0.25;
              cages[1].rotation.y = -p * Math.PI * 0.25;
              rotors[0].rotation.y = p * Math.PI * 0.66;
              rotors[1].rotation.y = -p * Math.PI * 0.66;
              coreMat.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.15;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              cages[0].rotation.y = p * Math.PI * 0.75;
              cages[1].rotation.y = -p * Math.PI * 0.75;
              rotors[0].rotation.y = p * Math.PI * 1.5;
              rotors[1].rotation.y = -p * Math.PI * 1.5;
              coreMat.emissiveIntensity = f % 2 === 0 ? 2.25 : 1.35;
              ringMat.emissiveIntensity = f % 2 === 0 ? 1.9 : 1.0;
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
