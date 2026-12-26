/**
 * Faction A Communications Center / Radar (GA-B07, sprite id `a-radar`, 2x2 tiles).
 * DS02 UNCC aesthetic: armored sandy-gold comms bunker topped by a large
 * rotating parabolic radar dish with cyan uplink focal beam, secondary A-10
 * uplink whip antenna mast, and team-colored roof armor plates.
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
  const pal = palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 481, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 482, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 483, seamCount: 3, rivetDensity: 0.8 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 484, seamCount: 2, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 485, roughness: 0.44, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 486, roughness: 0.56, metalness: 0.55 });
  const dishWhite = materials.createArmorMaterial("#D8DDE3", { seed: 487, seamCount: 2, rivetDensity: 0.25 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");
  const opticGlass = materials.createGlassMaterial(pal.accent || "#3BA4E8");

  const uplinkGlow = materials.createEmissiveMaterial("#5CC8FF", 1.5);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [uplinkGlow, beaconMat];
  const baseEmissiveIntensities = [1.5, 1.35];

  const root = new THREE.Group();

  // Exact 2x2 concrete ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 480
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Armored communications bunker base
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.92, 1.98), armorPrimary);
  hall.position.set(0, 0.56, 0.0);
  body.add(hall);

  // Upper stepped parapet + team-colored roof armor decks
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.20, 1.82), armorMid);
  parapet.position.set(0, 1.10, 0.0);
  body.add(parapet);

  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 1.56), armorHighlight);
  roofDeck.position.set(0, 1.24, 0.0);
  markTeam(roofDeck);
  body.add(roofDeck);

  // Corner reinforced buttress pillars
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-0.90, 0.90]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.96, 0.22), armorDark);
      pil.position.set(sx, 0.58, sz);
      body.add(pil);
    }
  }

  // Central rotating parabolic radar dish turntable
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.42, 10), darkSteel);
  pedestal.position.set(-0.08, 1.48, -0.06);
  body.add(pedestal);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(-0.08, 1.72, -0.06);
  body.add(dishPivot);

  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.22), metal);
  yoke.position.set(0, 0.12, 0);
  dishPivot.add(yoke);

  const dishTilt = new THREE.Group();
  dishTilt.position.set(0, 0.32, 0.02);
  dishTilt.rotation.x = -0.68;
  dishPivot.add(dishTilt);

  // Wide angled parabolic dish cup + metal outer rim
  const dishCup = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.24, 0.28, 16), dishWhite);
  dishTilt.add(dishCup);
  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.05, 6, 18), metal);
  dishRim.rotation.x = Math.PI / 2;
  dishRim.position.y = 0.14;
  dishTilt.add(dishRim);

  // Feedhorn mast + glowing cyan uplink receiver tip
  const feedArm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.62, 6), metal);
  feedArm.position.set(0, 0.42, 0);
  dishTilt.add(feedArm);
  const feedTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), uplinkGlow);
  feedTip.position.set(0, 0.74, 0);
  dishTilt.add(feedTip);

  // Secondary A-10 uplink whip antenna mast (NE corner)
  const mastBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.36), armorDark);
  mastBase.position.set(0.54, 1.40, -0.64);
  body.add(mastBase);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 1.24, 6), metal);
  mast.position.set(0.54, 2.12, -0.64);
  body.add(mast);
  const mastBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), beaconMat);
  mastBeacon.position.set(0.54, 2.76, -0.64);
  body.add(mastBeacon);

  // South observation window, access door & hazard stripe
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.12), darkSteel);
  door.position.set(-0.22, 0.40, 1.04);
  body.add(door);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.14), hazardMat);
  stripe.position.set(-0.22, 0.72, 1.04);
  body.add(stripe);
  const windowSlit = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.10), opticGlass);
  windowSlit.position.set(0.42, 0.64, 1.02);
  body.add(windowSlit);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 488);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.18, 1.34, 0.46, 0.30, false],
    [-0.22, 1.54, -0.18, 0.32, true],
    [0.48, 1.58, -0.62, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 489);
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
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.5 - 0.2;
              uplinkGlow.emissiveIntensity = f % 2 === 0 ? 1.55 : 0.9;
            } else if (mode === "active") {
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              uplinkGlow.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.1;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 2.0 : 0.85;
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
