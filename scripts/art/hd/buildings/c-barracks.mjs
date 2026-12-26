/**
 * Faction C Barracks (GC-B05, sprite id `c-barracks`, 2x2 tiles).
 * DS02 Voltaic / GEC aesthetic: barrel-vaulted ivory & copper garrison hall
 * with transverse copper ribs, team-colored roof arch banners, north porcelain
 * insulator spire with rotating cyan scanner beacon, and a glowing southern
 * arched troop entry portal.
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

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 631, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 632, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 633, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 634, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 635, roughness: 0.34, metalness: 0.78 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 636, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const entryLight = materials.createEmissiveMaterial("#9CE8FF", 1.35);
  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.5);
  const emissiveMats = [entryLight, arcCyan];
  const baseEmissiveIntensities = [1.35, 1.5];

  const root = new THREE.Group();

  // Exact 2x2 warm stone/parchment ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 630,
    dockStrip: { width: 1.05, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main garrison base hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.72, 1.98), ivory);
  hall.position.set(0, 0.46, -0.02);
  body.add(hall);

  // Barrel-vaulted porcelain roof arch running north -> south
  const vault = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.74, 1.88, 14, 1, false, 0, Math.PI),
    porcelain
  );
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.scale.set(1.0, 1.0, 0.78);
  vault.position.set(0, 0.80, -0.02);
  body.add(vault);

  // Copper transverse vault ribs
  for (const rz of [-0.74, -0.24, 0.26, 0.72]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 6, 16, Math.PI), copper);
    rib.position.set(0, 0.80, rz);
    rib.scale.set(1.0, 0.78, 1.0);
    body.add(rib);
  }

  // Prominent team-colored flank roof banners along both sides of the vault
  for (const sx of [-0.66, 0.66]) {
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 1.56), copper);
    banner.position.set(sx, 0.90, 0.0);
    markTeam(banner);
    body.add(banner);
  }
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 1.24), copper);
  ridgeCap.position.set(0, 1.40, 0.0);
  markTeam(ridgeCap);
  body.add(ridgeCap);

  // Arched southern troop entry portal + warm/cyan lighting
  const archFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.18), ivoryHi);
  archFrame.position.set(0, 0.44, 0.98);
  body.add(archFrame);
  const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.12), darkSteel);
  doorRecess.position.set(0, 0.37, 1.03);
  body.add(doorRecess);
  const doorLight = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.10, 0.08), entryLight);
  doorLight.position.set(0, 0.66, 1.08);
  body.add(doorLight);
  const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.07, 0.16), hazardMat);
  hazardBar.position.set(0, 0.75, 1.04);
  body.add(hazardBar);

  // Flanking compact copper coils beside south portal
  for (const sx of [-0.64, 0.64]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.62, 8), stoneDark);
    post.position.set(sx, 0.42, 0.92);
    body.add(post);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 6, 10), copper);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(sx, 0.62, 0.92);
    body.add(coil);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), arcCyan);
    tip.position.set(sx, 0.78, 0.92);
    body.add(tip);
  }

  // North porcelain insulator spire + rotating copper/cyan beacon
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.48, 10), stoneDark);
  spireBase.position.set(0, 1.38, -0.58);
  body.add(spireBase);
  for (const cy of [1.58, 1.74]) {
    const ins = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.04, 6, 10), porcelain);
    ins.rotation.x = Math.PI / 2;
    ins.position.set(0, cy, -0.58);
    body.add(ins);
  }

  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(0, 1.90, -0.58);
  body.add(beaconPivot);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.12), copper);
  beaconPivot.add(arm);
  for (const sx of [-0.28, 0.28]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), arcCyan);
    lamp.position.set(sx, 0.06, 0);
    beaconPivot.add(lamp);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.85, 638);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.14, 1.44, -0.02, 0.28, false],
    [-0.36, 1.42, -0.44, 0.26, true],
    [0.0, 0.22, 0.94, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 639);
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
              beaconPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.5;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.6 : 0.95;
            } else if (mode === "active") {
              beaconPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              entryLight.emissiveIntensity = f % 2 === 0 ? 1.95 : 1.05;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.25 : 1.1;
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
