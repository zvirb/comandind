/**
 * GDI Engineer (gdi-engineer) — HD 64x64 8-direction infantry model.
 * Facing North (-Z), +Y up, +X East, feet resting at y = 0.
 * Unarmed utility specialist: bright yellow hard hat, light-grey/cyan utility vest
 * over tan fatigues, bulky yellow/grey tech repair backpack with diagnostic antenna,
 * silver wrench in right hand, boxy tool case in left hand, cyan-white spark on work.
 */

import {
  createInfantryRig,
  resetRigPose,
  applyWalkPose,
  applyFirePose,
  applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec) {
  const pal = spec?.palette || materials.PALETTES.gdi;

  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorPrimary || "#D4A84B",
    vestColor: "#B0B7C2",
    helmetColor: "#F5D242",
    bootsColor: pal.darkSteel || "#2B3036",
    skinColor: "#D2A17E",
    accentColor: pal.accent || "#3BA4E8",
    bulkScale: 1.0,
    seed: 341
  });

  // Custom Engineer materials
  const hardHatMat = materials.createArmorMaterial("#F5D242", {
    seed: 345,
    roughness: 0.30,
    metalness: 0.10,
    seamCount: 2,
    rivetDensity: 0,
    wear: 0.2
  });
  const hardHatHighlightMat = materials.createArmorMaterial("#FFE86B", {
    seed: 346,
    roughness: 0.26,
    metalness: 0.12,
    seamCount: 1,
    rivetDensity: 0,
    wear: 0.1
  });
  const cyanTrimMat = materials.createArmorMaterial("#3BA4E8", {
    seed: 347,
    roughness: 0.36,
    metalness: 0.22,
    seamCount: 1,
    rivetDensity: 0,
    wear: 0.18
  });
  const silverToolMat = materials.createMetalMaterial("#D0D8E2", {
    seed: 348,
    roughness: 0.24,
    metalness: 0.85
  });
  const darkMetalMat = materials.createMetalMaterial("#454B54", {
    seed: 349,
    roughness: 0.45,
    metalness: 0.65
  });
  const cyanGlowMat = materials.createEmissiveMaterial("#3BA4E8", 1.35);
  const sparkOuterMat = materials.createEmissiveMaterial("#7DF9FF", 2.5);
  const sparkCoreMat = materials.createEmissiveMaterial("#E8FFFF", 3.3);

  // 1. Bright High-Visibility Yellow Hard Hat with Brim (replaces default combat helmet)
  while (rig.helmetMount.children.length > 0) {
    rig.helmetMount.remove(rig.helmetMount.children[0]);
  }
  const hardHat = new THREE.Group();
  rig.helmetMount.add(hardHat);

  // Full-perimeter flared safety brim
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.47, 0.065, 12),
    hardHatMat
  );
  brim.position.set(0, -0.015, 0.0);
  hardHat.add(brim);

  // Extended front visor bill (pointing North -Z for clear facing read)
  const frontBill = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.06, 0.24),
    hardHatMat
  );
  frontBill.position.set(0, -0.02, -0.39);
  hardHat.add(frontBill);

  // Rounded high-vis dome
  const domeLower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.37, 0.27, 12),
    hardHatMat
  );
  domeLower.position.set(0, 0.14, 0.01);
  hardHat.add(domeLower);

  const domeCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 0.09, 12),
    hardHatHighlightMat
  );
  domeCrown.position.set(0, 0.30, 0.01);
  hardHat.add(domeCrown);

  // Iconic top safety ridge running North-South
  const topRidge = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.08, 0.58),
    hardHatHighlightMat
  );
  topRidge.position.set(0, 0.295, 0.01);
  hardHat.add(topRidge);

  // Cyan brow headlamp / GDI diagnostic unit
  const headlampHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.11, 0.10),
    darkMetalMat
  );
  headlampHousing.position.set(0, 0.11, -0.35);
  hardHat.add(headlampHousing);

  const headlampLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.07, 0.04),
    cyanGlowMat
  );
  headlampLens.position.set(0, 0.11, -0.395);
  hardHat.add(headlampLens);

  // 2. Utility Vest Cyan Trim, Straps & Belt Pouches
  for (const sx of [-1, 1]) {
    const chestStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.75, 0.06),
      cyanTrimMat
    );
    chestStrap.position.set(sx * 0.28, 0.58, -0.38);
    rig.torso.add(chestStrap);

    const backStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.74, 0.06),
      cyanTrimMat
    );
    backStrap.position.set(sx * 0.28, 0.58, 0.38);
    rig.torso.add(backStrap);

    const beltPouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.24),
      darkMetalMat
    );
    beltPouch.position.set(sx * 0.52, 0.12, -0.06);
    rig.hips.add(beltPouch);
  }

  const frontTrimBand = new THREE.Mesh(
    new THREE.BoxGeometry(1.14, 0.14, 0.80),
    cyanTrimMat
  );
  frontTrimBand.position.set(0, 0.36, 0);
  rig.torso.add(frontTrimBand);

  const chestBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.14, 0.05),
    cyanGlowMat
  );
  chestBadge.position.set(-0.28, 0.74, -0.40);
  rig.torso.add(chestBadge);

  // 3. Bulky Yellow / Grey Tech Repair Backpack with Small Diagnostic Antenna
  const backpack = new THREE.Group();
  rig.backpackMount.add(backpack);

  const packFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.86, 0.44),
    rig.materials.vestMat
  );
  packFrame.position.set(0, 0.04, 0.18);
  backpack.add(packFrame);

  // Prominent yellow upper hazard casing
  const packYellowTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.42, 0.48),
    hardHatMat
  );
  packYellowTop.position.set(0, 0.27, 0.19);
  backpack.add(packYellowTop);

  // Lower dark steel battery/diagnostic block
  const packBattery = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.32, 0.46),
    darkMetalMat
  );
  packBattery.position.set(0, -0.20, 0.19);
  backpack.add(packBattery);

  // Cyan diagnostic indicator strips on backpack rear
  for (const sx of [-1, 1]) {
    const cellStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.40, 0.05),
      cyanGlowMat
    );
    cellStrip.position.set(sx * 0.23, 0.02, 0.425);
    backpack.add(cellStrip);
  }

  // Cable spool on left flank of backpack
  const cableSpool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10),
    silverToolMat
  );
  cableSpool.rotation.z = Math.PI / 2;
  cableSpool.position.set(-0.48, 0.02, 0.18);
  backpack.add(cableSpool);

  // Small diagnostic antenna on upper-right of backpack
  const antennaBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8),
    darkMetalMat
  );
  antennaBase.position.set(0.31, 0.50, 0.22);
  backpack.add(antennaBase);

  const antennaMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.035, 0.42, 6),
    silverToolMat
  );
  antennaMast.position.set(0.31, 0.73, 0.22);
  backpack.add(antennaMast);

  const antennaTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    cyanGlowMat
  );
  antennaTip.position.set(0.31, 0.95, 0.22);
  backpack.add(antennaTip);

  // 4. Silver Wrench / Diagnostic Tool in Right Hand + Welding/Diagnostic Spark
  const wrenchGroup = new THREE.Group();
  wrenchGroup.rotation.set(0.35, 0, 0);
  rig.weaponMount.add(wrenchGroup);

  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.13, 0.22),
    darkMetalMat
  );
  grip.position.set(0, 0, -0.06);
  wrenchGroup.add(grip);

  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.11, 0.62),
    silverToolMat
  );
  shaft.position.set(0, 0.02, -0.39);
  wrenchGroup.add(shaft);

  const diagCollar = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.15, 0.14),
    cyanGlowMat
  );
  diagCollar.position.set(0, 0.02, -0.50);
  wrenchGroup.add(diagCollar);

  // Open spanner / wrench jaw at tip
  const jawBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.13, 0.15),
    silverToolMat
  );
  jawBase.position.set(0, 0.02, -0.72);
  wrenchGroup.add(jawBase);

  for (const sx of [-1, 1]) {
    const prong = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.13, 0.17),
      silverToolMat
    );
    prong.position.set(sx * 0.115, 0.02, -0.85);
    wrenchGroup.add(prong);
  }

  // Bright cyan-white welding/diagnostic spark (#7DF9FF) at wrench tip (hidden unless fire)
  const sparkGroup = new THREE.Group();
  sparkGroup.position.set(0, 0.02, -0.92);
  sparkGroup.visible = false;
  wrenchGroup.add(sparkGroup);

  const sparkCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    sparkCoreMat
  );
  sparkGroup.add(sparkCore);

  const sparkRayX = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.09, 0.09),
    sparkOuterMat
  );
  sparkGroup.add(sparkRayX);

  const sparkRayY = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.68, 0.09),
    sparkOuterMat
  );
  sparkGroup.add(sparkRayY);

  const sparkRayZ = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.09, 0.68),
    sparkOuterMat
  );
  sparkGroup.add(sparkRayZ);

  const sparkDiagA = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.075, 0.075),
    sparkOuterMat
  );
  sparkDiagA.rotation.z = Math.PI / 4;
  sparkGroup.add(sparkDiagA);

  const sparkDiagB = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.075, 0.075),
    sparkOuterMat
  );
  sparkDiagB.rotation.z = -Math.PI / 4;
  sparkGroup.add(sparkDiagB);

  // 5. Boxy Tool Case in Left Hand
  const toolCaseGroup = new THREE.Group();
  toolCaseGroup.position.set(-0.08, -0.05, 0.04);
  rig.leftHandMount.add(toolCaseGroup);

  const caseHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.08, 0.26),
    darkMetalMat
  );
  caseHandle.position.set(0, 0.0, 0);
  toolCaseGroup.add(caseHandle);

  const caseBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.42, 0.58),
    rig.materials.vestMat
  );
  caseBody.position.set(0, -0.25, 0);
  toolCaseGroup.add(caseBody);

  // Bright yellow tool case upper lid + dark edge bumper + silver latches + cyan stripe
  const caseLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.13, 0.60),
    hardHatMat
  );
  caseLid.position.set(0, -0.10, 0);
  toolCaseGroup.add(caseLid);

  const caseBaseBump = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.08, 0.60),
    darkMetalMat
  );
  caseBaseBump.position.set(0, -0.43, 0);
  toolCaseGroup.add(caseBaseBump);

  for (const sz of [-1, 1]) {
    const latch = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.09, 0.09),
      silverToolMat
    );
    latch.position.set(0, -0.15, sz * 0.17);
    toolCaseGroup.add(latch);
  }

  const caseStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.345, 0.09, 0.30),
    cyanTrimMat
  );
  caseStripe.position.set(0, -0.28, 0);
  toolCaseGroup.add(caseStripe);

  function applyEngineerCarryPose(armPitchOffset = 0) {
    // Hold tool case naturally at the left side, clear of torso and readable in silhouette
    rig.leftArm.shoulder.rotation.set(0.10 + armPitchOffset, 0.06, -0.28);
    rig.leftArm.elbow.rotation.set(0.22, 0, 0);
    // Hold silver wrench forward-up in right hand so C-jaw pops clearly
    rig.rightArm.shoulder.rotation.set(0.72 - armPitchOffset * 0.6, -0.10, 0.16);
    rig.rightArm.elbow.rotation.set(0.50, 0, 0);
    toolCaseGroup.rotation.set(-0.20, 0, 0.24);
  }

  function applyFrame(layerName, colIdx) {
    if (layerName !== "sheet") return;

    sparkGroup.visible = false;
    wrenchGroup.rotation.set(0.35, 0, 0);
    toolCaseGroup.rotation.set(0, 0, 0);

    if (colIdx === 0) {
      resetRigPose(rig);
      applyEngineerCarryPose(0);
    } else if (colIdx >= 1 && colIdx <= 6) {
      const step = colIdx - 1;
      applyWalkPose(rig, step);
      const stride = Math.sin((step / 6) * Math.PI * 2);
      applyEngineerCarryPose(-stride * 0.26);
    } else if (colIdx >= 7 && colIdx <= 10) {
      const step = colIdx - 7;
      applyFirePose(rig, step, "work");
      // Rest tool case beside left knee while kneeling to work
      rig.leftArm.shoulder.rotation.set(0.45, 0.10, -0.30);
      rig.leftArm.elbow.rotation.set(0.18, 0, 0);
      toolCaseGroup.rotation.set(-0.55, 0, 0.24);

      // Reach right arm slightly forward so wrench & spark are cleanly visible in front
      const bob = step % 2 === 1 ? 0.18 : 0.0;
      rig.rightArm.shoulder.rotation.set(1.25 - bob * 1.1, 0.12, 0.08);
      rig.rightArm.elbow.rotation.set(0.22, 0, 0);
      wrenchGroup.rotation.set(-0.32 - bob * 0.4, 0, 0);

      sparkGroup.visible = true;
      const pulse = [0.85, 1.25, 0.95, 1.35][step] ?? 1.0;
      sparkGroup.scale.set(pulse, pulse, pulse);
      sparkGroup.rotation.set(step * 0.7, step * 0.5, step * 0.9);
    } else if (colIdx >= 11 && colIdx <= 16) {
      const step = colIdx - 11;
      const t = Math.min(1, step / 5);
      applyDiePose(rig, step);
      // Center fallen engineer tightly over origin with knees tucked under torso so all 8 directions have >=6px margin
      rig.hips.position.set(0, 1.38 - t * 0.80, 0.62 * t);
      rig.hips.rotation.set(-t * 1.24, 0.04 * t, 0.04 * t);
      rig.torso.rotation.set(-0.08 * t, 0, 0);
      rig.leftLeg.hip.rotation.set(1.35 * t, 0, 0.06 * t);
      rig.leftLeg.knee.rotation.set(-1.95 * t, 0, 0);
      rig.rightLeg.hip.rotation.set(1.20 * t, 0, -0.06 * t);
      rig.rightLeg.knee.rotation.set(-1.85 * t, 0, 0);
      rig.leftArm.shoulder.rotation.set(0.35 + t * 0.85, 0.28 * t, 0.14 * t);
      rig.leftArm.elbow.rotation.set(0.45 + t * 0.70, 0, 0);
      rig.rightArm.shoulder.rotation.set(0.45 + t * 0.75, -0.22 * t, -0.14 * t);
      rig.rightArm.elbow.rotation.set(0.45 + t * 0.70, 0, 0);
      wrenchGroup.rotation.set(0.05, 0, 0);
      toolCaseGroup.rotation.set(-0.25, 0, 0.05);
    }
  }

  applyFrame("sheet", 0);

  return {
    root: rig.root,
    layers: { sheet: rig.root },
    applyFrame
  };
}
