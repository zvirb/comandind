/**
 * Faction C Advanced Power Plant / Crystal Reactor (GC-B03, sprite id `c-power-adv`, 2x3 tiles).
 * DS02 Voltaic / GEC aesthetic: elongated ivory & copper containment terrace
 * cradling a large vivid-green Cherenkovite crystal reactor sphere encircled by
 * counter-rotating copper induction rings, flanked by porcelain electric-cyan
 * arc pylons. Leaks glowing green crystal splatter shards on critical & destroyed states.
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
  const pal = palette || materials.PALETTES.voltaic;
  const { markTeam } = materials;

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 651, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 652, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 653, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 654, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 655, roughness: 0.32, metalness: 0.8 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 656, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const tibGlow = materials.createEmissiveMaterial("#39FF14", 1.5);
  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.5);
  const emissiveMats = [tibGlow, arcCyan];
  const baseEmissiveIntensities = [1.5, 1.5];

  const root = new THREE.Group();

  // Exact 2x3 warm stone/parchment ground plate (96x144 px; Z spans +/- 2.12)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 650
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Elongated stepped ivory containment terrace
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.56, 3.62), ivory);
  base.position.set(0, 0.36, 0.0);
  body.add(base);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 3.25), ivoryHi);
  upperDeck.position.set(0, 0.74, 0.0);
  body.add(upperDeck);

  // Prominent team-colored side terrace banners
  for (const sx of [-0.66, 0.66]) {
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 2.75), copper);
    banner.position.set(sx, 0.90, 0.0);
    markTeam(banner);
    body.add(banner);
  }
  const southTab = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.30), copper);
  southTab.position.set(0, 0.90, 1.50);
  markTeam(southTab);
  body.add(southTab);

  // Central green Cherenkovite Crystal Reactor Sphere in copper cradle
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 0.42, 10), darkSteel);
  cradle.position.set(0, 1.06, -0.08);
  body.add(cradle);

  const crystalSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), tibGlow);
  crystalSphere.position.set(0, 1.76, -0.08);
  body.add(crystalSphere);

  // Equatorial porcelain insulator belt around crystal reactor
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 6, 18), porcelain);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 1.76, -0.08);
  body.add(belt);

  // Copper crown & cyan finial orb
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.28, 10), copper);
  crown.position.set(0, 2.40, -0.08);
  body.add(crown);
  const apexOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), arcCyan);
  apexOrb.position.set(0, 2.66, -0.08);
  body.add(apexOrb);

  // Counter-rotating copper induction rings encircling crystal sphere
  const ringPivotA = new THREE.Group();
  ringPivotA.position.set(0, 1.76, -0.08);
  body.add(ringPivotA);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.065, 6, 20), copper);
  ringA.rotation.x = 0.56;
  ringPivotA.add(ringA);
  const nodeA = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), arcCyan);
  nodeA.position.set(0.84, 0, 0);
  ringPivotA.add(nodeA);

  const ringPivotB = new THREE.Group();
  ringPivotB.position.set(0, 1.76, -0.08);
  body.add(ringPivotB);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 6, 20), copper);
  ringB.rotation.z = 0.68;
  ringPivotB.add(ringB);
  const nodeB = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), tibGlow);
  nodeB.position.set(0, 0.76, 0);
  ringPivotB.add(nodeB);

  // Twin tall porcelain arc pylons (north & south) along 2x3 axis
  for (const pz of [-1.42, 1.12]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.28, 1.05, 8), stoneDark);
    pylon.position.set(0, 1.32, pz);
    body.add(pylon);
    for (const cy of [1.28, 1.54, 1.76]) {
      const ins = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.04, 6, 12), porcelain);
      ins.rotation.x = Math.PI / 2;
      ins.position.set(0, cy, pz);
      body.add(ins);
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), arcCyan);
    tip.position.set(0, 1.96, pz);
    body.add(tip);
  }

  // South maintenance hatch & hazard bar
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.14), darkSteel);
  hatch.position.set(0, 0.30, 1.82);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.16), hazardMat);
  hatchBar.position.set(0, 0.50, 1.82);
  body.add(hatchBar);

  // Crystal leak splatter shards (visible on critical & destroyed states!)
  const critLeak = new THREE.Group();
  for (const [lx, ly, lz, r, h] of [
    [-0.45, 0.96, 0.65, 0.16, 0.42],
    [0.52, 0.96, 0.38, 0.14, 0.36],
    [0.12, 0.96, -0.78, 0.15, 0.40]
  ]) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), tibGlow);
    s.position.set(lx, ly + h * 0.3, lz);
    s.rotation.set(lx * 0.8, 0, lz * 0.5);
    critLeak.add(s);
  }
  critLeak.visible = false;
  body.add(critLeak);

  // Scaffold, damage scorches, rubble (with leaked Cherenkovite crystal cluster!)
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 658);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.42, 1.02, 0.62, 0.30, false],
    [0.0, 2.48, -0.08, 0.32, true],
    [0.36, 0.98, -0.75, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 659);
  for (const [lx, lz, r, h, rx, rz] of [
    [0.0, 0.0, 0.28, 0.72, 0.15, -0.1],
    [-0.52, 0.68, 0.20, 0.56, -0.25, 0.3],
    [0.48, -0.58, 0.22, 0.62, 0.2, -0.25],
    [0.36, 0.92, 0.18, 0.48, 0.35, 0.2],
    [-0.44, -0.82, 0.19, 0.52, -0.3, -0.15]
  ]) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), tibGlow);
    s.position.set(lx, 0.18 + h * 0.32, lz);
    s.rotation.set(rx, 0, rz);
    rubble.add(s);
  }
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
            critLeak.visible = mode === "critical";
            if (mode === "idle") {
              const p = f / Math.max(1, total);
              ringPivotA.rotation.y = p * Math.PI * 0.5;
              ringPivotB.rotation.y = -p * Math.PI * 0.5;
              tibGlow.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.15;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.6 : 1.05;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              ringPivotA.rotation.y = p * Math.PI * 1.5;
              ringPivotB.rotation.y = -p * Math.PI * 1.5;
              tibGlow.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.25;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.3 : 1.2;
            } else if (mode === "critical") {
              tibGlow.emissiveIntensity = 1.65;
            } else if (mode === "destroyed") {
              tibGlow.emissiveIntensity = 1.4;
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
