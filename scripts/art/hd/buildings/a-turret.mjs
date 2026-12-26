/**
 * Faction A Guard Tower (GA-B10, sprite id `a-turret`, 1x1 tile).
 * DS02 UNCC aesthetic: elevated fortified sandy-gold armored watchtower on
 * four angled steel stanchions topped by a swivel twin-autocannon gunhouse
 * with cyan targeting visor, team-colored roof plate, and muzzle flashes.
 */
import {
  createGroundPlate,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
  const pal = palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 401, seamCount: 3, rivetDensity: 0.9 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 402, seamCount: 2, rivetDensity: 0.7 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 403, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 404, roughness: 0.42, metalness: 0.7 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 405, roughness: 0.55, metalness: 0.58 });
  const opticGlass = materials.createGlassMaterial(pal.accent || "#3BA4E8");

  const flashMat = materials.createEmissiveMaterial("#FFE066", 2.4);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [flashMat, beaconMat];
  const baseEmissiveIntensities = [2.4, 1.35];

  const root = new THREE.Group();

  // Exact 1x1 concrete ground plate (48x48 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 400
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Armored concrete footing plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.06), armorDark);
  plinth.position.set(0, 0.18, 0.0);
  body.add(plinth);

  // Four angled dark-steel stanchion legs
  for (const sx of [-0.30, 0.30]) {
    for (const sz of [-0.34, 0.34]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), darkSteel);
      leg.position.set(sx, 0.62, sz);
      leg.rotation.z = sx > 0 ? 0.14 : -0.14;
      leg.rotation.x = sz > 0 ? -0.14 : 0.14;
      body.add(leg);
    }
  }

  // Central elevator/ammo core shaft
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.84, 0.44), armorDark);
  core.position.set(0, 0.58, 0.0);
  body.add(core);

  // Elevated armored platform deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.92), metal);
  deck.position.set(0, 1.04, 0.0);
  body.add(deck);

  // Rotating twin-autocannon gunhouse turret
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 1.14, 0.0);
  body.add(turretPivot);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.72), armorPrimary);
  cab.position.set(0, 0.22, 0.0);
  turretPivot.add(cab);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.12, 0.62), armorHighlight);
  roof.position.set(0, 0.48, -0.02);
  markTeam(roof);
  turretPivot.add(roof);

  // Targeting visor slit on front (+Z face toward south viewer)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.08), opticGlass);
  visor.position.set(0, 0.30, 0.36);
  turretPivot.add(visor);

  // Twin autocannon barrels + active muzzle flashes (kept tight inside 1x1 frame)
  const flashes = [];
  for (const bx of [-0.15, 0.15]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.065, 0.42, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.18, 0.44);
    turretPivot.add(barrel);

    const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
    flash.position.set(bx, 0.18, 0.68);
    flash.visible = false;
    turretPivot.add(flash);
    flashes.push(flash);
  }

  // Rooftop warning beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), beaconMat);
  beacon.position.set(-0.20, 0.58, -0.18);
  turretPivot.add(beacon);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.55, 408);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.14, 1.66, 0.04, 0.22, false],
    [-0.18, 1.24, 0.22, 0.24, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 409);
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
              turretPivot.rotation.y = Math.sin((f / Math.max(1, total)) * Math.PI * 2) * 0.28;
              flashes[0].visible = false;
              flashes[1].visible = false;
            } else if (mode === "active") {
              turretPivot.rotation.y = Math.sin((f / Math.max(1, total)) * Math.PI * 2) * 0.55;
              flashes[0].visible = f % 2 === 0;
              flashes[1].visible = f % 2 === 1;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 2.0 : 0.85;
            } else {
              turretPivot.rotation.y = 0;
              flashes[0].visible = false;
              flashes[1].visible = false;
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
