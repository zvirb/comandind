/**
 * Faction B Gun Turret (GB-B10, sprite id `b-turret`, 1x1 tile).
 * DS02 NALF aesthetic: low-profile octagonal obsidian-charcoal armored
 * pillbox mounting a heavy rotating angled single-barrel anti-tank cannon
 * with team-colored turret roof & skirt plates and a crimson laser sight lens.
 */
import {
  createGroundPlate,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 581, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 582, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 583, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 584, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 585, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 586, roughness: 0.52, metalness: 0.6 });

  const flashMat = materials.createEmissiveMaterial("#FFAA33", 2.4);
  const laserMat = materials.createEmissiveMaterial("#FF3322", 1.55);
  const emissiveMats = [flashMat, laserMat];
  const baseEmissiveIntensities = [2.4, 1.55];

  const root = new THREE.Group();

  // Exact 1x1 obsidian ground plate (48x48 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 580
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Low-profile octagonal armored pillbox bunker
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.44, 8), armorPrimary);
  base.rotation.y = Math.PI / 8;
  base.position.set(0, 0.28, 0.0);
  body.add(base);

  const ringCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.45, 0.10, 8), crimson);
  ringCollar.rotation.y = Math.PI / 8;
  ringCollar.position.set(0, 0.50, 0.0);
  markTeam(ringCollar);
  body.add(ringCollar);

  // Rotating faceted anti-tank turret head
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 0.56, 0.0);
  body.add(turretPivot);

  const turretHull = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.38, 6), armorDark);
  turretHull.position.set(0, 0.19, -0.04);
  turretPivot.add(turretHull);

  const turretRoof = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.48), crimson);
  turretRoof.position.set(0, 0.40, -0.04);
  markTeam(turretRoof);
  turretPivot.add(turretRoof);

  // Heavy angled single anti-tank cannon barrel (kept compact inside 1x1 frame)
  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.22), armorHighlight);
  mantlet.position.set(0, 0.22, 0.24);
  turretPivot.add(mantlet);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.52, 8), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.22, 0.46);
  turretPivot.add(barrel);

  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), darkSteel);
  brake.position.set(0, 0.22, 0.68);
  turretPivot.add(brake);

  // Laser sight optic lens
  const laser = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), laserMat);
  laser.position.set(0.16, 0.26, 0.32);
  turretPivot.add(laser);

  // Compact active muzzle flash
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), flashMat);
  flash.position.set(0, 0.22, 0.80);
  flash.visible = false;
  turretPivot.add(flash);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.05, 588);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.12, 1.02, 0.02, 0.22, false],
    [-0.16, 0.62, 0.20, 0.24, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 589);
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
              turretPivot.rotation.y = Math.sin((f / Math.max(1, total)) * Math.PI * 2) * 0.30;
              flash.visible = false;
              barrel.position.z = 0.46;
            } else if (mode === "active") {
              turretPivot.rotation.y = Math.sin((f / Math.max(1, total)) * Math.PI * 2) * 0.50;
              flash.visible = f % 2 === 1;
              barrel.position.z = f % 2 === 1 ? 0.38 : 0.46;
              laserMat.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.9;
            } else {
              turretPivot.rotation.y = 0;
              flash.visible = false;
              barrel.position.z = 0.46;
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
