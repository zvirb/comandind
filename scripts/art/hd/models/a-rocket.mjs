/**
 * GDI Rocket Soldier - Heavy Anti-Tank Infantry
 * Spec: specs/units/gdi-rocket-soldier.spec.json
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

  // Olive-drab helmet material (distinct anti-tank trooper landmark vs tan uniform & gunmetal vest)
  const oliveHelmetColor = "#586A34";
  const gunmetalVestColor = "#3A4048";

  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorPrimary,
    vestColor: gunmetalVestColor,
    helmetColor: oliveHelmetColor,
    bootsColor: pal.darkSteel,
    skinColor: "#D2A17E",
    accentColor: pal.accent,
    bulkScale: 1.06,
    seed: 411
  });

  const launcherSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 412, roughness: 0.46, metalness: 0.65 });
  const launcherGunmetal = materials.createMetalMaterial(pal.metal, { seed: 413, roughness: 0.38, metalness: 0.68 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 414, seamCount: 2, rivetDensity: 0, wear: 0.4 });
  const oliveMat = materials.createArmorMaterial(oliveHelmetColor, { seed: 415, seamCount: 2, rivetDensity: 0, wear: 0.5 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const boreBlack = new THREE.MeshStandardMaterial({ color: "#101216", roughness: 0.92, metalness: 0.1 });
  const warheadRed = new THREE.MeshStandardMaterial({
    color: "#C92424",
    emissive: "#551010",
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.25
  });

  // Emissive materials for launch flash & backblast (tuned to stay vivid orange under ACES tone mapping)
  const flashCoreMat = materials.createEmissiveMaterial("#FFD24A", 1.35);
  const flashOrangeMat = materials.createEmissiveMaterial("#FF4D00", 1.25);
  const backblastCoreMat = materials.createEmissiveMaterial("#FF5A08", 1.20);
  const backblastSmokeMat = new THREE.MeshStandardMaterial({
    color: "#E05212",
    emissive: "#B83404",
    emissiveIntensity: 0.75,
    roughness: 0.85,
    metalness: 0.0
  });

  // ---------------------------------------------------
  // 1. Tactical Olive Helmet & Targeting Visor Upgrade
  // ---------------------------------------------------
  rig.helmetMount.clear();

  const helmetDome = new THREE.Mesh(
    new THREE.BoxGeometry(0.70, 0.36, 0.72),
    oliveMat
  );
  helmetDome.position.set(0, 0.08, 0.02);
  rig.helmetMount.add(helmetDome);

  const helmetCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.12, 0.56),
    oliveMat
  );
  helmetCap.position.set(0, 0.28, 0.02);
  rig.helmetMount.add(helmetCap);

  const helmetRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.10, 0.76),
    oliveMat
  );
  helmetRim.position.set(0, -0.06, 0.02);
  rig.helmetMount.add(helmetRim);

  // Rear neck guard
  const neckGuard = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.20, 0.14),
    oliveMat
  );
  neckGuard.position.set(0, -0.14, 0.32);
  rig.helmetMount.add(neckGuard);

  // Right-side targeting comms / eyepiece mount
  const commsPod = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.20, 0.26),
    launcherSteel
  );
  commsPod.position.set(0.38, -0.02, -0.02);
  rig.helmetMount.add(commsPod);

  const targetingLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.10, 0.12),
    opticGlass
  );
  targetingLens.position.set(0.24, -0.10, -0.34);
  rig.helmetMount.add(targetingLens);

  // ---------------------------------------------------
  // 2. Chest Tactical Webbing & Pouches
  // ---------------------------------------------------
  const chestStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.96, 0.80 * 1.06),
    launcherSteel
  );
  chestStrap.position.set(0.16, 0.56, 0);
  chestStrap.rotation.z = 0.28;
  rig.torso.add(chestStrap);

  for (const sx of [-0.30, 0.30]) {
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.28, 0.16),
      oliveMat
    );
    pouch.position.set(sx, 0.36, -0.44);
    rig.torso.add(pouch);
  }

  // ---------------------------------------------------
  // 3. Spare Rocket Tube Pack on Back (+Z)
  // ---------------------------------------------------
  const packRack = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.70, 0.22),
    launcherSteel
  );
  packRack.position.set(0, 0.04, 0.06);
  rig.backpackMount.add(packRack);

  for (const sx of [-0.20, 0.20]) {
    const spareTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.86, 10),
      oliveMat
    );
    spareTube.position.set(sx, 0.10, 0.16);
    rig.backpackMount.add(spareTube);

    const spareBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10),
      armorHighlight
    );
    spareBand.position.set(sx, 0.34, 0.16);
    rig.backpackMount.add(spareBand);

    const spareWarhead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.12, 0.14, 10),
      warheadRed
    );
    spareWarhead.position.set(sx, 0.56, 0.16);
    rig.backpackMount.add(spareWarhead);

    const spareCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.10, 10),
      launcherSteel
    );
    spareCap.position.set(sx, -0.32, 0.16);
    rig.backpackMount.add(spareCap);
  }

  // ---------------------------------------------------
  // 4. Bulky Shoulder-Mounted Tubular Rocket Launcher
  // ---------------------------------------------------
  const launcherPivot = new THREE.Group();
  const baseLauncherPos = new THREE.Vector3(0.68, 1.18, -0.12);
  launcherPivot.position.copy(baseLauncherPos);
  rig.torso.add(launcherPivot);

  // Main gunmetal launch tube (~1.66m total length including shroud and flared bell)
  const mainTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1.38, 12),
    launcherGunmetal
  );
  mainTube.rotation.x = Math.PI / 2;
  mainTube.position.set(0, 0, 0);
  launcherPivot.add(mainTube);

  // Heavy dark steel muzzle shroud (-Z front)
  const muzzleShroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.21, 0.26, 12),
    launcherSteel
  );
  muzzleShroud.rotation.x = Math.PI / 2;
  muzzleShroud.position.set(0, 0, -0.69);
  launcherPivot.add(muzzleShroud);

  // Dark muzzle bore cavity
  const muzzleBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12),
    boreBlack
  );
  muzzleBore.rotation.x = Math.PI / 2;
  muzzleBore.position.set(0, 0, -0.80);
  launcherPivot.add(muzzleBore);

  // Loaded rocket warhead nose peeking inside muzzle bore
  const loadedRocket = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.22, 10),
    warheadRed
  );
  loadedRocket.rotation.x = -Math.PI / 2;
  loadedRocket.position.set(0, 0, -0.75);
  launcherPivot.add(loadedRocket);

  // High-contrast GDI yellow target band + cyan guidance band
  const frontYellowBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.194, 0.194, 0.15, 12),
    armorHighlight
  );
  frontYellowBand.rotation.x = Math.PI / 2;
  frontYellowBand.position.set(0, 0, -0.45);
  launcherPivot.add(frontYellowBand);

  const cyanGuidanceBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.192, 0.192, 0.11, 12),
    opticGlass
  );
  cyanGuidanceBand.rotation.x = Math.PI / 2;
  cyanGuidanceBand.position.set(0, 0, -0.20);
  launcherPivot.add(cyanGuidanceBand);

  const rearClampCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.205, 0.16, 12),
    launcherSteel
  );
  rearClampCollar.rotation.x = Math.PI / 2;
  rearClampCollar.position.set(0, 0, 0.28);
  launcherPivot.add(rearClampCollar);

  const rearYellowStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.192, 0.192, 0.10, 12),
    armorHighlight
  );
  rearYellowStripe.rotation.x = Math.PI / 2;
  rearYellowStripe.position.set(0, 0, 0.45);
  launcherPivot.add(rearYellowStripe);

  // Flared rear exhaust venturi bell (+Z)
  const exhaustBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.265, 0.26, 12),
    launcherSteel
  );
  exhaustBell.rotation.x = Math.PI / 2;
  exhaustBell.position.set(0, 0, 0.72);
  launcherPivot.add(exhaustBell);

  const exhaustRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.275, 0.06, 12),
    launcherGunmetal
  );
  exhaustRim.rotation.x = Math.PI / 2;
  exhaustRim.position.set(0, 0, 0.84);
  launcherPivot.add(exhaustRim);

  const exhaustBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12),
    boreBlack
  );
  exhaustBore.rotation.x = Math.PI / 2;
  exhaustBore.position.set(0, 0, 0.84);
  launcherPivot.add(exhaustBore);

  // Side targeting sight box (facing inward toward trooper's helmet)
  const sightHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.20, 0.30),
    launcherSteel
  );
  sightHousing.position.set(-0.20, 0.06, -0.32);
  launcherPivot.add(sightHousing);

  const sightLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.12, 0.06),
    opticGlass
  );
  sightLens.position.set(-0.20, 0.07, -0.47);
  launcherPivot.add(sightLens);

  // Underside pistol grip + forward handgrip
  const rearGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.24, 0.14),
    launcherSteel
  );
  rearGrip.position.set(0, -0.23, -0.22);
  rearGrip.rotation.x = 0.2;
  launcherPivot.add(rearGrip);

  const frontGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.24, 0.13),
    launcherSteel
  );
  frontGrip.position.set(0, -0.23, -0.50);
  launcherPivot.add(frontGrip);

  // ---------------------------------------------------
  // 5. Launch Muzzle Flash & Rear Backblast FX
  // ---------------------------------------------------
  const fxGroup = new THREE.Group();
  fxGroup.visible = false;
  launcherPivot.add(fxGroup);

  // Front flash (-Z)
  const frontFlashOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 0.68, 10),
    flashOrangeMat
  );
  frontFlashOuter.rotation.x = -Math.PI / 2;
  frontFlashOuter.position.set(0, 0, -1.14);
  fxGroup.add(frontFlashOuter);

  const frontFlashCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.20, 0.46, 8),
    flashCoreMat
  );
  frontFlashCore.rotation.x = -Math.PI / 2;
  frontFlashCore.position.set(0, 0, -1.02);
  fxGroup.add(frontFlashCore);

  const frontFlareBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.24, 1),
    flashCoreMat
  );
  frontFlareBall.position.set(0, 0, -0.90);
  fxGroup.add(frontFlareBall);

  // Rear backblast puff (+Z, bold bright orange & compact inside 64x64)
  const backblastCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 0.58, 10),
    flashOrangeMat
  );
  backblastCone.rotation.x = Math.PI / 2;
  backblastCone.position.set(0, 0, 1.14);
  fxGroup.add(backblastCone);

  const backblastCoreBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.28, 1),
    backblastCoreMat
  );
  backblastCoreBall.position.set(0, 0.04, 1.10);
  fxGroup.add(backblastCoreBall);

  const backblastPuffA = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.26, 1),
    flashOrangeMat
  );
  backblastPuffA.position.set(0.14, 0.12, 1.32);
  fxGroup.add(backblastPuffA);

  const backblastPuffB = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.25, 1),
    backblastSmokeMat
  );
  backblastPuffB.position.set(-0.14, -0.06, 1.30);
  fxGroup.add(backblastPuffB);

  const backblastPuffC = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.22, 1),
    backblastCoreMat
  );
  backblastPuffC.position.set(0.02, 0.16, 1.24);
  fxGroup.add(backblastPuffC);

  function resetLauncherState() {
    launcherPivot.position.copy(baseLauncherPos);
    launcherPivot.rotation.set(0, 0, 0);
    loadedRocket.visible = true;
    fxGroup.visible = false;
    fxGroup.scale.set(1, 1, 1);
  }

  function poseHandsOnShoulderLauncher(walkStride = 0) {
    // Right hand raised to forward grip, left hand across chest supporting launcher
    rig.rightArm.shoulder.rotation.set(0.80 + walkStride * 0.06, 0.04, -0.04);
    rig.rightArm.elbow.rotation.set(1.80, 0, 0);
    rig.leftArm.shoulder.rotation.set(1.15 - walkStride * 0.08, -0.68, 0.12);
    rig.leftArm.elbow.rotation.set(1.05, 0, 0);
  }

  function applyFrame(layerName, colIdx) {
    if (layerName !== "sheet") return;
    resetLauncherState();

    if (colIdx === 0) {
      // Idle
      resetRigPose(rig);
      poseHandsOnShoulderLauncher(0);
    } else if (colIdx >= 1 && colIdx <= 6) {
      // Walk cycle (6 frames)
      const stepIdx = colIdx - 1;
      applyWalkPose(rig, stepIdx);
      const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
      poseHandsOnShoulderLauncher(stride);
      launcherPivot.rotation.x = stride * 0.04;
    } else if (colIdx >= 7 && colIdx <= 10) {
      // Fire sequence (4 frames, launcher crouch + launch flash & backblast on cols 8, 9)
      const stepIdx = colIdx - 7;
      applyFirePose(rig, stepIdx, "launcher");

      // Keep launcher aimed straight ahead while torso braces/kicks
      launcherPivot.rotation.x = -rig.torso.rotation.x * 0.85;
      const recoil = stepIdx === 1 ? 0.12 : stepIdx === 2 ? 0.06 : 0;
      launcherPivot.position.z = baseLauncherPos.z + recoil;
      loadedRocket.visible = stepIdx === 0;

      if (stepIdx === 1 || stepIdx === 2) {
        fxGroup.visible = true;
        const fxScale = stepIdx === 1 ? 1.0 : 0.88;
        fxGroup.scale.set(fxScale, fxScale, fxScale);
      }
    } else if (colIdx >= 11 && colIdx <= 16) {
      // Death collapse (6 frames) - keep collapsed body centered inside 64x64 with >= 6px margin
      const stepIdx = colIdx - 11;
      applyDiePose(rig, stepIdx);
      const t = Math.min(1, stepIdx / 5);
      // Re-center fallen body around origin so head/helmet and boots keep >= 6px margin in all 8 dirs
      rig.hips.position.set(0, 1.38 - t * 1.04, 0.34 * t);
      rig.leftLeg.hip.rotation.set(1.05 * t, 0, 0.12 * t);
      rig.leftLeg.knee.rotation.set(-1.80 * t, 0, 0);
      rig.rightLeg.hip.rotation.set(0.95 * t, 0, -0.14 * t);
      rig.rightLeg.knee.rotation.set(-1.70 * t, 0, 0);

      launcherPivot.position.set(
        baseLauncherPos.x + 0.12 * t,
        baseLauncherPos.y - 0.36 * t,
        baseLauncherPos.z + 0.30 * t
      );
      launcherPivot.rotation.set(1.38 * t, 0.10 * t, -0.20 * t);
    }
  }

  return {
    root: rig.root,
    layers: { sheet: rig.root },
    markers: {
      muzzles: [new THREE.Vector3(0.64, 2.74, -0.88)]
    },
    applyFrame
  };
}
