/**
 * Faction C Signal Mast / Radar (GC-B07, sprite id `c-radar`, 2x2 tiles).
 * DS02 Voltaic / GEC aesthetic: octagonal ivory & porcelain base pavilion
 * anchored by flying buttresses supporting a tall burnished-copper signal
 * mast spire encircled by a rotating telemetry ring with electric-cyan
 * transceiver orbs.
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

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 661, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 662, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 663, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 664, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 665, roughness: 0.32, metalness: 0.8 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 666, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.55);
  const arcBright = materials.createEmissiveMaterial("#C4F2FF", 2.1);
  const emissiveMats = [arcCyan, arcBright];
  const baseEmissiveIntensities = [1.55, 2.1];

  const root = new THREE.Group();

  // Exact 2x2 warm stone/parchment ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 660
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Octagonal ivory base pavilion
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.98, 0.62, 8), ivory);
  base.rotation.y = Math.PI / 8;
  base.position.set(0, 0.40, 0.0);
  body.add(base);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.20, 8), ivoryHi);
  deck.rotation.y = Math.PI / 8;
  deck.position.set(0, 0.78, 0.0);
  body.add(deck);

  // Team-colored roof collar & flanking banners
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.80, 0.14, 8), copper);
  collar.rotation.y = Math.PI / 8;
  collar.position.set(0, 0.90, 0.0);
  markTeam(collar);
  body.add(collar);

  for (const sx of [-0.66, 0.66]) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.84), copper);
    tab.position.set(sx, 0.62, 0.0);
    markTeam(tab);
    body.add(tab);
  }

  // Four diagonal flying buttress struts anchoring the mast
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.18), stoneDark);
    strut.position.set(Math.cos(a) * 0.46, 1.24, Math.sin(a) * 0.46);
    strut.rotation.z = -Math.cos(a) * 0.42;
    strut.rotation.x = Math.sin(a) * 0.42;
    body.add(strut);
  }

  // Tall burnished-copper & porcelain Signal Mast Spire
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.28, 1.88, 10), copper);
  mast.position.set(0, 1.82, 0.0);
  body.add(mast);

  // Three stacked glazed porcelain insulator discs
  for (const [iy, ir] of [[1.42, 0.34], [1.86, 0.28], [2.26, 0.22]]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(ir, ir * 1.05, 0.10, 12), porcelain);
    disc.position.set(0, iy, 0.0);
    body.add(disc);
  }

  // Apex electric-cyan Tesla transceiver orb
  const apexOrb = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), arcBright);
  apexOrb.position.set(0, 2.86, 0.0);
  body.add(apexOrb);

  // Rotating tilted copper telemetry ring + 3 glowing cyan receiver orbs
  const ringPivot = new THREE.Group();
  ringPivot.position.set(0, 1.94, 0.0);
  body.add(ringPivot);

  const telemRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 6, 20), copper);
  telemRing.rotation.x = 1.28;
  ringPivot.add(telemRing);

  const rxOrbs = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ox = Math.cos(a) * 0.68;
    const oy = Math.sin(a) * 0.68 * Math.cos(1.28);
    const oz = Math.sin(a) * 0.68 * Math.sin(1.28);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), arcCyan);
    orb.position.set(ox, oy, oz);
    ringPivot.add(orb);
    rxOrbs.push(orb);
  }

  // South access hatch & hazard bar
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.14), darkSteel);
  hatch.position.set(0, 0.28, 0.96);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.16), hazardMat);
  hatchBar.position.set(0, 0.48, 0.96);
  body.add(hatchBar);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 668);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.32, 0.98, 0.42, 0.28, false],
    [-0.22, 1.48, -0.22, 0.28, true],
    [0.0, 2.18, 0.08, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 669);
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
              ringPivot.rotation.y = p * Math.PI * 0.5;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.05;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.3;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              ringPivot.rotation.y = p * Math.PI * 2;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.2;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.9 : 1.4;
              for (let i = 0; i < rxOrbs.length; i++) {
                rxOrbs[i].scale.setScalar((f + i) % 2 === 0 ? 1.35 : 0.85);
              }
            } else {
              for (const orb of rxOrbs) orb.scale.setScalar(1.0);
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
