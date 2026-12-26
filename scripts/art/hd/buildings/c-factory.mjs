/**
 * Faction C Vehicle Factory (GC-B06, sprite id `c-factory`, 5x5 tiles).
 * DS02 Voltaic / GEC aesthetic: vaulted Art-Deco ivory & copper-ribbed
 * porcelain assembly hall opening South (+Z) with a massive bay visibly
 * sized for 3x MCV & heavy tanks, twin porcelain arc pylons flanking the
 * exit apron, overhead sliding copper inductive crane, and animated cyan
 * arc weld flashes.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
  const pal = palette || materials.PALETTES.voltaic;
  const { markTeam } = materials;

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 641, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 642, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 643, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 644, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 645, roughness: 0.32, metalness: 0.8 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 646, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.5);
  const arcBright = materials.createEmissiveMaterial("#C4F2FF", 2.2);
  const emissiveMats = [arcCyan, arcBright];
  const baseEmissiveIntensities = [1.5, 2.2];

  const root = new THREE.Group();

  // Exact 5x5 warm stone/parchment ground plate (240x240 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 640,
    dockStrip: { width: 3.3, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // North rear bulkhead hall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.32, 1.72, 2.35), ivory);
  backWall.position.set(0, 0.96, -1.72);
  body.add(backWall);

  // Twin side Art-Deco assembly wings flanking the wide southern bay
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.62, 3.12), ivoryHi);
    wing.position.set(sx * 1.72, 0.92, 0.82);
    body.add(wing);

    // Prominent team-colored side wing roof banners
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 2.66), copper);
    banner.position.set(sx * 1.72, 1.80, 0.72);
    markTeam(banner);
    body.add(banner);

    // Side copper buttress ribs
    for (const rz of [-1.75, -0.45, 0.85]) {
      const butt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 0.28), stoneDark);
      butt.position.set(sx * 2.24, 0.84, rz);
      body.add(butt);
    }

    // Twin tall porcelain arc pylons flanking the southern exit apron
    const pylonBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.15, 10), stoneDark);
    pylonBase.position.set(sx * 1.74, 2.22, 2.02);
    body.add(pylonBase);
    for (const cy of [2.15, 2.42, 2.68]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 12), copper);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(sx * 1.74, cy, 2.02);
      body.add(coil);
    }
    const pylonOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), arcCyan);
    pylonOrb.position.set(sx * 1.74, 2.94, 2.02);
    body.add(pylonOrb);
  }

  // Grand Barrel-Vaulted Porcelain Roof spanning the assembly hall
  const vault = new THREE.Mesh(
    new THREE.CylinderGeometry(1.76, 1.76, 4.18, 16, 1, false, 0, Math.PI),
    porcelain
  );
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.scale.set(1.0, 1.0, 0.62);
  vault.position.set(0, 1.74, -0.68);
  body.add(vault);

  // Massive copper arch ribs spanning the vaulted roof
  for (const rz of [-2.35, -1.25, -0.15, 0.95]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.80, 0.095, 6, 20, Math.PI), copper);
    rib.position.set(0, 1.74, rz);
    rib.scale.set(1.0, 0.62, 1.0);
    body.add(rib);
  }

  // Team-colored flank crest strips along the vault shoulders
  for (const sx of [-1.22, 1.22]) {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 3.65), copper);
    crest.position.set(sx, 2.38, -0.68);
    markTeam(crest);
    body.add(crest);
  }

  // Front bay overhead hazard lintel + glowing portal strip
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.34, 0.44), ivoryHi);
  lintel.position.set(0, 1.84, 1.38);
  body.add(lintel);
  const lintelHazard = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.16, 0.48), hazardMat);
  lintelHazard.position.set(0, 1.62, 1.40);
  body.add(lintelHazard);
  const portalStrip = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.10, 0.14), arcCyan);
  portalStrip.position.set(0, 1.50, 1.60);
  body.add(portalStrip);

  // Wide recessed southern bay floor & guide rails (3.0 tiles wide for 3x MCV / heavy tank)
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.08, 4.10), darkSteel);
  bayFloor.position.set(0, 0.14, 0.88);
  body.add(bayFloor);

  for (const rx of [-0.94, 0.94]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 3.68), hazardMat);
    rail.position.set(rx, 0.19, 1.02);
    body.add(rail);
  }

  // Animated retractable inductive bay shutter
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(2.66, 1.24, 0.14), darkSteel);
  shutter.position.set(0, 0.96, 1.12);
  body.add(shutter);

  // Overhead sliding copper inductive crane beam
  const crane = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.56), copper);
  crane.position.set(0, 2.08, 1.65);
  body.add(crane);

  // Animated electric-cyan arc weld flash inside hangar mouth
  const weldFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), arcBright);
  weldFlash.position.set(0, 0.78, 1.58);
  weldFlash.visible = false;
  body.add(weldFlash);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.75, 648);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.55, 2.86, -1.25, 0.52, false],
    [1.15, 2.48, -0.15, 0.44, false],
    [0.0, 2.86, -0.15, 0.56, true],
    [-1.72, 1.92, 0.82, 0.42, true],
    [0.0, 0.22, 1.85, 0.62, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 649);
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
              shutter.position.y = 1.24; // half-open welcoming hangar
              crane.position.x = 0;
              weldFlash.visible = false;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.55 : 1.0;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              shutter.position.y = 1.52; // wide open for rollout
              crane.position.x = Math.sin(p * Math.PI * 2) * 0.92;
              weldFlash.visible = f % 2 === 1;
              weldFlash.position.x = Math.cos(p * Math.PI * 2) * 0.58;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.2;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.8 : 1.4;
            } else {
              shutter.position.y = 0.96;
              weldFlash.visible = false;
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
