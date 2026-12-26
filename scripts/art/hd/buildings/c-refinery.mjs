/**
 * Faction C Cherenkovite Refinery (GC-B04, sprite id `c-refinery`, 4x4 tiles).
 * DS02 Voltaic / GEC aesthetic: domed ivory crystal-resonance distillation
 * hall with copper ribs, twin glass condenser towers with glowing green
 * Cherenkovite chambers, rotating copper induction agitator vat, overhead copper
 * energy-transfer conduit, and a wide recessed southern harvester docking pad
 * (visibly fits 1.5x harvester) with dump grate and hazard guide rails.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 4, heightTiles = 4, palette }) {
  const pal = palette || materials.PALETTES.voltaic;
  const { markTeam } = materials;

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 621, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 622, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 623, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 624, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 625, roughness: 0.34, metalness: 0.78 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 626, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const tibGlow = materials.createEmissiveMaterial("#39FF14", 1.35);
  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.45);
  const emissiveMats = [tibGlow, arcCyan];
  const baseEmissiveIntensities = [1.35, 1.45];

  const root = new THREE.Group();

  // Exact 4x4 warm stone/parchment ground plate (192x192 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 620,
    dockStrip: { width: 2.3, offsetX: 0.38 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // --- North-East Main Ivory Distillation Hall + Copper-Ribbed Dome ---
  const hall = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.18, 2.32), ivory);
  hall.position.set(0.46, 0.68, -1.16);
  body.add(hall);

  const hallDeck = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.16, 2.18), ivoryHi);
  hallDeck.position.set(0.46, 1.34, -1.16);
  body.add(hallDeck);

  // Prominent team-colored roof banner plate on main hall
  const hallBanner = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.12, 1.64), copper);
  hallBanner.position.set(0.46, 1.46, -1.16);
  markTeam(hallBanner);
  body.add(hallBanner);

  // Domed distillation chamber atop NE hall
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.86, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    porcelain
  );
  dome.position.set(0.56, 1.50, -1.26);
  body.add(dome);
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.055, 6, 16, Math.PI), copper);
    rib.position.set(0.56, 1.50, -1.26);
    rib.rotation.y = (i / 3) * Math.PI;
    body.add(rib);
  }

  // Rotating copper resonance collar encircling the dome base
  const coilPivot = new THREE.Group();
  coilPivot.position.set(0.56, 1.62, -1.26);
  body.add(coilPivot);
  const coilRing = new THREE.Mesh(new THREE.TorusGeometry(1.00, 0.055, 6, 18), copper);
  coilRing.rotation.x = Math.PI / 2;
  coilPivot.add(coilRing);
  const coilNodeA = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), arcCyan);
  coilNodeA.position.set(1.00, 0, 0);
  coilPivot.add(coilNodeA);
  const coilNodeB = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), arcCyan);
  coilNodeB.position.set(-1.00, 0, 0);
  coilPivot.add(coilNodeB);

  // --- Twin North-West Copper-Ribbed Glass Condenser Towers with green Cherenkovite ---
  for (const [sx, sz] of [[-1.12, -1.62], [-1.12, -0.58]]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.56, 10), stoneDark);
    base.position.set(sx, 0.38, sz);
    body.add(base);

    // Tall glowing green Cherenkovite glass condenser column
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 1.72, 12), tibGlow);
    core.position.set(sx, 1.50, sz);
    body.add(core);

    // Copper condenser cage rings
    for (const cy of [1.02, 1.50, 1.98]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 6, 14), copper);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx, cy, sz);
      body.add(ring);
    }

    // Porcelain domed cap + team-colored collar band
    const capCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.22, 12), copper);
    capCollar.position.set(sx, 2.44, sz);
    markTeam(capCollar);
    body.add(capCollar);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.40, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), porcelain);
    cap.position.set(sx, 2.54, sz);
    body.add(cap);
  }

  // Overhead copper energy-transfer conduit linking towers to dome
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.20, 0.34), copper);
  bridge.position.set(-0.56, 2.02, -1.10);
  body.add(bridge);

  // --- West Porcelain Induction & Ore Receiving Wing ---
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.96, 2.15), ivory);
  wing.position.set(-1.12, 0.58, 1.15);
  body.add(wing);
  const wingBanner = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.14, 1.76), copper);
  wingBanner.position.set(-1.12, 1.14, 1.15);
  markTeam(wingBanner);
  body.add(wingBanner);

  // Overhead copper transfer chute carrying glowing green Cherenkovite crystals
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 1.56), copper);
  chute.position.set(-0.34, 1.08, 0.28);
  chute.rotation.x = 0.22;
  body.add(chute);
  const oreChunk = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), tibGlow);
  oreChunk.position.set(-0.34, 1.24, 0.58);
  body.add(oreChunk);

  // --- Wide South-East Harvester Docking Bay (fits 1.5x harvester) ---
  const bayPad = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.08, 2.34), darkSteel);
  bayPad.position.set(0.38, 0.14, 1.22);
  body.add(bayPad);

  for (const sx of [-0.66, 1.42]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 2.24), hazardMat);
    rail.position.set(sx, 0.26, 1.22);
    body.add(rail);
  }

  // Bay dump grate
  const grate = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 0.92), stoneDark);
  grate.position.set(0.38, 0.19, 0.54);
  body.add(grate);
  for (let g = -2; g <= 2; g++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.88), copper);
    bar.position.set(0.38 + g * 0.28, 0.20, 0.54);
    body.add(bar);
  }

  // Flanking dock arc beacons
  for (const [bx, by, bz] of [[-0.66, 0.48, 2.24], [1.42, 0.48, 2.24], [1.42, 1.72, -0.18]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), arcCyan);
    b.position.set(bx, by, bz);
    body.add(b);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 628);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.24, 1.54, -1.06, 0.46, false],
    [-1.12, 1.22, 1.15, 0.34, false],
    [-1.12, 2.86, -1.55, 0.40, true],
    [0.56, 2.26, -1.26, 0.42, true],
    [0.38, 0.22, 1.25, 0.52, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 629);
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
              coilPivot.rotation.y = p * Math.PI * 0.5;
              oreChunk.position.z = 0.58 - p * 0.42;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.55 : 1.0;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              coilPivot.rotation.y = p * Math.PI * 2;
              oreChunk.position.z = 0.88 - p * 0.94;
              tibGlow.emissiveIntensity = f % 2 === 0 ? 1.75 : 1.15;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.25 : 1.2;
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
