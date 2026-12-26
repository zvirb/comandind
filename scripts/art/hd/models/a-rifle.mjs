/**
 * GDI Minigunner (Classic Rifleman Infantry)
 * Spec: specs/units/gdi-minigunner.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 64x64 (5.333m x 5.333m).
 */
import {
  createInfantryRig,
  resetRigPose,
  applyWalkPose,
  applyFirePose,
  applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorPrimary,
    vestColor: pal.metal,
    helmetColor: pal.metal,
    bootsColor: pal.darkSteel,
    skinColor: "#D2A17E",
    accentColor: pal.accent,
    bulkScale: 1.0,
    seed: 311
  });

  const { uniformMat, vestMat, helmetMat, bootsMat } = rig.materials;
  const armorMidMat = materials.createArmorMaterial(pal.armorMid, {
    seed: 312,
    seamCount: 2,
    rivetDensity: 0,
    wear: 0.75
  });
  const armorHighlightMat = materials.createArmorMaterial(pal.armorHighlight, {
    seed: 313,
    seamCount: 2,
    rivetDensity: 0,
    wear: 0.45
  });
  const armorShadowMat = materials.createArmorMaterial(pal.armorShadow, {
    seed: 314,
    seamCount: 2,
    rivetDensity: 0,
    wear: 0.85
  });
  const gunMetalMat = materials.createMetalMaterial(pal.metal, {
    seed: 315,
    roughness: 0.38,
    metalness: 0.68
  });
  const rifleSteelMat = materials.createMetalMaterial(pal.darkSteel, {
    seed: 316,
    roughness: 0.46,
    metalness: 0.55
  });
  const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.4);
  const flashOuterMat = materials.createEmissiveMaterial("#FF7A18", 1.9);

  // ==========================
  // SCULPTED COMBAT HELMET
  // ==========================
  rig.helmetMount.clear();

  const helmetGroup = new THREE.Group();
  rig.helmetMount.add(helmetGroup);

  // Lower flared PASGT rim
  const helmetRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.16, 0.76),
    helmetMat
  );
  helmetRim.position.set(0, 0.02, 0.02);
  helmetGroup.add(helmetRim);

  // Mid helmet dome
  const helmetDome = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.18, 0.68),
    helmetMat
  );
  helmetDome.position.set(0, 0.14, 0.02);
  helmetGroup.add(helmetDome);

  // Top beveled crown
  const helmetCrown = new THREE.Mesh(
    new THREE.BoxGeometry(0.50, 0.08, 0.52),
    helmetMat
  );
  helmetCrown.position.set(0, 0.25, 0.02);
  helmetGroup.add(helmetCrown);

  // Olive/tan desert helmet band for classic GDI infantry contrast
  const helmetBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.06, 0.78),
    armorMidMat
  );
  helmetBand.position.set(0, 0.05, 0.02);
  helmetGroup.add(helmetBand);

  // Front brow peak shielding the cyan visor
  const helmetBrow = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.07, 0.16),
    helmetMat
  );
  helmetBrow.position.set(0, -0.02, -0.34);
  helmetGroup.add(helmetBrow);

  // Side ear-cup guards & rear nape guard
  for (const sx of [-1, 1]) {
    const earGuard = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.20, 0.28),
      helmetMat
    );
    earGuard.position.set(sx * 0.33, -0.08, 0.08);
    helmetGroup.add(earGuard);
  }

  const napeGuard = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.18, 0.12),
    helmetMat
  );
  napeGuard.position.set(0, -0.08, 0.34);
  helmetGroup.add(napeGuard);

  // Compact comm mic/antenna stub on left side of helmet
  const commUnit = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.10, 0.12),
    rifleSteelMat
  );
  commUnit.position.set(-0.38, -0.02, 0.04);
  helmetGroup.add(commUnit);

  // ==========================
  // TACTICAL ARMOR VEST, POUCHES & BACKPACK
  // ==========================
  // Front & back ballistic armor plates on vest
  const frontPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.62, 0.12),
    vestMat
  );
  frontPlate.position.set(0, 0.60, -0.38);
  rig.torso.add(frontPlate);

  // Small GDI tan chest strap / collar trim & unit tag
  const chestTag = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.05),
    armorHighlightMat
  );
  chestTag.position.set(0.20, 0.74, -0.44);
  rig.torso.add(chestTag);

  for (const sx of [-1, 1]) {
    const chestMagPouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.12),
      armorShadowMat
    );
    chestMagPouch.position.set(sx * 0.24, 0.44, -0.44);
    rig.torso.add(chestMagPouch);
  }

  // Belt ammo pouches & canteen on hips
  for (const sx of [-1, 1]) {
    const hipPouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.22, 0.28),
      armorMidMat
    );
    hipPouch.position.set(sx * 0.50, 0.10, 0.02);
    rig.hips.add(hipPouch);
  }
  const rearPouch = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.20, 0.16),
    armorShadowMat
  );
  rearPouch.position.set(0, 0.10, 0.34);
  rig.hips.add(rearPouch);

  // Knee pads on legs
  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    const kneePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.18, 0.10),
      bootsMat
    );
    kneePad.position.set(0, -0.02, -0.20);
    leg.knee.add(kneePad);
  }

  // Compact field backpack on +Z (South/back)
  const packMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.62, 0.30),
    armorMidMat
  );
  packMain.position.set(0, 0.04, 0.08);
  rig.backpackMount.add(packMain);

  const packFlap = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.18, 0.32),
    vestMat
  );
  packFlap.position.set(0, 0.24, 0.08);
  rig.backpackMount.add(packFlap);

  const bedroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.68, 8),
    armorShadowMat
  );
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.38, 0.08);
  rig.backpackMount.add(bedroll);

  // ==========================
  // ASSAULT RIFLE (HELD FORWARD FROM weaponMount)
  // In weaponMount local space when aiming:
  //   -Y = forward toward muzzle
  //   -Z = up (carry handle / sights)
  //   +Z = down (magazine / pistol grip)
  // ==========================
  const rifleGroup = new THREE.Group();
  rifleGroup.rotation.set(0, 0, -0.06);
  rig.weaponMount.add(rifleGroup);

  // Pistol grip
  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.10, 0.14, 0.18),
    rifleSteelMat
  );
  grip.position.set(0, 0.02, 0.11);
  grip.rotation.x = -0.22;
  rifleGroup.add(grip);

  // Buttstock
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.30, 0.18),
    rifleSteelMat
  );
  stock.position.set(0, 0.22, 0.02);
  rifleGroup.add(stock);

  // Upper/Lower receiver body
  const receiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.44, 0.19),
    rifleSteelMat
  );
  receiver.position.set(0, -0.14, -0.02);
  rifleGroup.add(receiver);

  // Gunmetal ejection port / bolt plate accent
  const boltAccent = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.16, 0.08),
    gunMetalMat
  );
  boltAccent.position.set(0, -0.12, -0.03);
  rifleGroup.add(boltAccent);

  // Iconic M16-style carry handle & rear sight
  const carryHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.28, 0.10),
    rifleSteelMat
  );
  carryHandle.position.set(0, -0.14, -0.15);
  rifleGroup.add(carryHandle);

  // Curved box magazine extending downward (+Z)
  const magazine = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.13, 0.24),
    gunMetalMat
  );
  magazine.position.set(0, -0.22, 0.17);
  magazine.rotation.x = 0.18;
  rifleGroup.add(magazine);

  // Ribbed foregrip / handguard
  const handguard = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.32, 0.15),
    rifleSteelMat
  );
  handguard.position.set(0, -0.48, -0.02);
  rifleGroup.add(handguard);

  // Barrel extending forward (-Y)
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.30, 8),
    gunMetalMat
  );
  barrel.position.set(0, -0.76, -0.03);
  rifleGroup.add(barrel);

  // Front sight post
  const frontSight = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.07, 0.11),
    rifleSteelMat
  );
  frontSight.position.set(0, -0.74, -0.09);
  rifleGroup.add(frontSight);

  // Flash suppressor tip
  const muzzleBrake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.052, 0.08, 8),
    rifleSteelMat
  );
  muzzleBrake.position.set(0, -0.92, -0.03);
  rifleGroup.add(muzzleBrake);

  // ==========================
  // MUZZLE FLASH (VISIBLE ONLY ON FIRE FRAMES 8 & 9)
  // ==========================
  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.set(0, -0.96, -0.03);
  muzzleFlash.visible = false;
  rifleGroup.add(muzzleFlash);

  const flashCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    flashCoreMat
  );
  flashCore.scale.set(0.9, 1.3, 0.9);
  flashCore.position.set(0, -0.06, 0);
  muzzleFlash.add(flashCore);

  const flashSpike = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.28, 6),
    flashOuterMat
  );
  // Cone points +Y by default; flip to point forward (-Y)
  flashSpike.rotation.x = Math.PI;
  flashSpike.position.set(0, -0.15, 0);
  muzzleFlash.add(flashSpike);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.06, 0.06),
      flashOuterMat
    );
    fin.rotation.y = (i * Math.PI) / 4;
    fin.position.set(0, -0.06, 0);
    muzzleFlash.add(fin);
  }

  // ==========================
  // ANIMATION POSE HANDLER
  // ==========================
  function applyFrame(layerName, colIdx) {
    if (layerName !== "sheet") return;

    muzzleFlash.visible = false;

    if (colIdx === 0) {
      resetRigPose(rig);
    } else if (colIdx >= 1 && colIdx <= 6) {
      applyWalkPose(rig, colIdx - 1);
    } else if (colIdx >= 7 && colIdx <= 10) {
      applyFirePose(rig, colIdx - 7, "rifle");
      // Keep rifle aimed level rather than pitched upward so North fire flash stays inside margin
      rig.rightArm.shoulder.rotation.x -= 0.18;
      rig.leftArm.shoulder.rotation.x -= 0.14;
      if (colIdx === 8 || colIdx === 9) {
        muzzleFlash.visible = true;
        const pulse = colIdx === 8 ? 1.0 : 0.82;
        muzzleFlash.scale.set(pulse, pulse, pulse);
        muzzleFlash.rotation.y = colIdx === 8 ? 0.0 : 0.65;
      }
    } else if (colIdx >= 11 && colIdx <= 16) {
      applyDiePose(rig, colIdx - 11);
      // Re-center fallen body and tuck knees so all 8 directions keep >= 6px margin
      const t = Math.min(1, (colIdx - 11) / 5);
      rig.hips.position.z = 0.16 * t;
      rig.hips.rotation.x = -1.32 * t;
      rig.leftLeg.hip.rotation.x = 0.72 * t;
      rig.leftLeg.knee.rotation.x = -1.15 * t;
      rig.rightLeg.hip.rotation.x = 0.55 * t;
      rig.rightLeg.knee.rotation.x = -1.00 * t;
      rig.rightArm.shoulder.rotation.x = 0.25 + 0.20 * t;
      rig.rightArm.elbow.rotation.x = 0.70 + 0.25 * t;
    }
  }

  // Initialize default idle pose
  applyFrame("sheet", 0);

  return {
    root: rig.root,
    layers: {
      sheet: rig.root
    },
    markers: {},
    applyFrame
  };
}
