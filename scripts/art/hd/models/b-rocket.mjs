/**
 * Nod Flamethrower (Heavy Anti-Infantry / Fireproof Trooper)
 * Spec: specs/units/nod-flamethrower.spec.json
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
  const pal = spec.palette || materials.PALETTES.nod;

  // Bulky sealed crimson/charcoal fireproof asbestos trooper rig
  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.crimsonPrimary,
    vestColor: pal.armorPrimary,
    helmetColor: pal.crimsonPrimary,
    bootsColor: pal.darkSteel,
    skinColor: pal.armorMid, // Sealed charcoal fireproof hood/gloves (no exposed skin)
    accentColor: pal.accent,
    bulkScale: 1.12,
    seed: 701
  });

  // Dedicated materials for high-contrast 1x readability
  const crimsonSuit = materials.createArmorMaterial(pal.crimsonPrimary, {
    seed: 711,
    seamCount: 2,
    rivetDensity: 0.3,
    roughness: 0.50,
    metalness: 0.18
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, {
    seed: 712,
    seamCount: 2,
    rivetDensity: 0.2,
    roughness: 0.42,
    metalness: 0.22
  });
  const crimsonShadow = materials.createArmorMaterial(pal.crimsonShadow, {
    seed: 713,
    seamCount: 2,
    rivetDensity: 0.2,
    roughness: 0.60,
    metalness: 0.15
  });
  const charcoalArmor = materials.createArmorMaterial(pal.armorPrimary, {
    seed: 714,
    seamCount: 3,
    rivetDensity: 0.5,
    roughness: 0.58,
    metalness: 0.24
  });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, {
    seed: 715,
    roughness: 0.48,
    metalness: 0.62
  });
  const silverMetal = materials.createMetalMaterial(pal.metal, {
    seed: 716,
    roughness: 0.34,
    metalness: 0.72
  });

  const visorGlowMat = materials.createEmissiveMaterial(pal.accent, 1.35);
  const pilotGlowMat = materials.createEmissiveMaterial("#FF5511", 1.5);
  const flameCoreMat = materials.createEmissiveMaterial("#FFF099", 2.4);
  const flameMidMat = materials.createEmissiveMaterial("#FF8C1A", 2.0);
  const flameOuterMat = materials.createEmissiveMaterial("#FF3B08", 1.7);

  // ==========================
  // FIREPROOF SUIT & ARMOR TRIM
  // ==========================
  // Crimson shoulder plate caps & collar heat-shield so top-down read is unmistakably Nod crimson
  const neckCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.42, 0.16, 10),
    crimsonShadow
  );
  neckCollar.position.set(0, 1.04, 0);
  rig.torso.add(neckCollar);

  for (const sx of [-1, 1]) {
    const shoulderPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.12, 0.58),
      crimsonHighlight
    );
    shoulderPlate.position.set(sx * 0.69, 1.05, 0);
    rig.torso.add(shoulderPlate);

    // Forearm insulated gauntlets
    const armRef = sx < 0 ? rig.leftArm : rig.rightArm;
    const gauntlet = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.24, 0.37),
      darkSteel
    );
    gauntlet.position.set(0, -0.28, 0);
    armRef.elbow.add(gauntlet);

    // Reinforced knee pads on legs
    const legRef = sx < 0 ? rig.leftLeg : rig.rightLeg;
    const kneePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.18, 0.16),
      charcoalArmor
    );
    kneePad.position.set(0, -0.02, -0.22);
    legRef.knee.add(kneePad);
  }

  // Front charcoal/silver chest harness buckle & crimson heat-bib
  const chestBib = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.52, 0.12),
    crimsonSuit
  );
  chestBib.position.set(0, 0.62, -0.44);
  rig.torso.add(chestBib);

  const chestBuckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.30, 0.18, 0.14),
    silverMetal
  );
  chestBuckle.position.set(0, 0.64, -0.46);
  rig.torso.add(chestBuckle);

  // ==========================
  // MASKED FULL-FACE HELMET & GLOWING VISOR
  // ==========================
  rig.helmetMount.clear();

  // Hooded crimson asbestos helmet shell
  const helmetMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.44, 0.74),
    crimsonHighlight
  );
  helmetMain.position.set(0, 0.04, 0.02);
  rig.helmetMount.add(helmetMain);

  // Armored charcoal top crest & rear neck flap
  const helmetCrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.68),
    charcoalArmor
  );
  helmetCrest.position.set(0, 0.28, 0.02);
  rig.helmetMount.add(helmetCrest);

  const neckFlap = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.24, 0.16),
    crimsonShadow
  );
  neckFlap.position.set(0, -0.18, 0.30);
  rig.helmetMount.add(neckFlap);

  // Side cheek armor & respirator ear canisters
  for (const sx of [-1, 1]) {
    const earPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8),
      silverMetal
    );
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(sx * 0.37, -0.02, 0.0);
    rig.helmetMount.add(earPod);
  }

  // Dark steel visor bezel & glowing red panoramic visor
  const visorBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.22, 0.14),
    darkSteel
  );
  visorBezel.position.set(0, -0.08, -0.32);
  rig.helmetMount.add(visorBezel);

  const glowingVisor = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.14, 0.12),
    visorGlowMat
  );
  glowingVisor.position.set(0, -0.08, -0.35);
  rig.helmetMount.add(glowingVisor);

  // Full-face respirator snout & twin filter cartridges
  const maskSnout = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.22, 0.22),
    darkSteel
  );
  maskSnout.position.set(0, -0.26, -0.28);
  rig.helmetMount.add(maskSnout);

  for (const sx of [-1, 1]) {
    const filterDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.12, 8),
      silverMetal
    );
    filterDrum.rotation.x = Math.PI / 2;
    filterDrum.position.set(sx * 0.16, -0.28, -0.36);
    rig.helmetMount.add(filterDrum);
  }

  // ==========================
  // TWIN PROMINENT SILVER/CRIMSON BACKPACK FUEL TANKS
  // ==========================
  // Mounting frame on rig.backpackMount (z = +0.47 on torso)
  const packFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.80, 0.18),
    darkSteel
  );
  packFrame.position.set(0, 0.06, 0.02);
  rig.backpackMount.add(packFrame);

  for (const sx of [-1, 1]) {
    const tx = sx * 0.27;
    const tz = 0.20;

    // Crimson pressurized fuel cylinder core
    const tankBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.195, 0.72, 12),
      crimsonSuit
    );
    tankBody.position.set(tx, 0.10, tz);
    rig.backpackMount.add(tankBody);

    // Brushed silver upper hemispherical shoulder & neck collar
    const tankTopCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      silverMetal
    );
    tankTopCap.position.set(tx, 0.46, tz);
    rig.backpackMount.add(tankTopCap);

    // Top pressure valve cap & crimson dial ring
    const valveNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.105, 0.12, 10),
      silverMetal
    );
    valveNeck.position.set(tx, 0.67, tz);
    rig.backpackMount.add(valveNeck);

    const pressureCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.10, 0.10, 0.05, 10),
      crimsonHighlight
    );
    pressureCap.position.set(tx, 0.73, tz);
    rig.backpackMount.add(pressureCap);

    // Silver middle clamp band & bottom cap
    const midBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.208, 0.208, 0.09, 12),
      silverMetal
    );
    midBand.position.set(tx, 0.12, tz);
    rig.backpackMount.add(midBand);

    const bottomCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.202, 0.18, 0.12, 12),
      silverMetal
    );
    bottomCap.position.set(tx, -0.28, tz);
    rig.backpackMount.add(bottomCap);
  }

  // Central silver manifold bridge & pressure gauge between twin tanks
  const manifoldBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.16),
    silverMetal
  );
  manifoldBridge.position.set(0, 0.44, 0.20);
  rig.backpackMount.add(manifoldBridge);

  const gaugeFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10),
    visorGlowMat
  );
  gaugeFace.rotation.x = Math.PI / 2;
  gaugeFace.position.set(0, 0.44, 0.28);
  rig.backpackMount.add(gaugeFace);

  // ==========================
  // FLEXIBLE FUEL HOSE (Right Tank -> Under Right Arm -> Weapon)
  // ==========================
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 0.34, 0.68),
    new THREE.Vector3(0.56, 0.20, 0.56),
    new THREE.Vector3(0.68, 0.16, 0.20),
    new THREE.Vector3(0.64, 0.22, -0.20),
    new THREE.Vector3(0.46, 0.34, -0.54)
  ]);
  const hoseMesh = new THREE.Mesh(
    new THREE.TubeGeometry(hoseCurve, 18, 0.065, 8, false),
    darkSteel
  );
  rig.torso.add(hoseMesh);

  // Silver ribbed hose couplings for readability
  for (const t of [0.16, 0.45, 0.72, 0.92]) {
    const pt = hoseCurve.getPoint(t);
    const tan = hoseCurve.getTangent(t);
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.06, 8),
      silverMetal
    );
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.normalize());
    rig.torso.add(ring);
  }

  // ==========================
  // HEAVY SILVER/BLACK FLAMETHROWER (Held Two-Handed)
  // ==========================
  // Note: in rightArm.handMount, -Y points forward toward North (-Z) when shoulder+elbow pitch ~1.57 rad.
  const flamer = new THREE.Group();
  // Tuck receiver under forearm (+Y) & inward toward chest center (-X) for two-handed grip
  flamer.position.set(-0.10, 0.12, 0.0);
  flamer.rotation.set(0.28, 0, -0.34);
  rig.weaponMount.add(flamer);

  // Rear grip & dark steel receiver block
  const rearGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.20, 0.16),
    darkSteel
  );
  rearGrip.position.set(0, 0.02, 0.05);
  flamer.add(rearGrip);

  const receiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.36, 0.25),
    darkSteel
  );
  receiver.position.set(0, -0.15, 0.0);
  flamer.add(receiver);

  // Brushed silver side plates & hose connector spigot on right side
  const sidePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.26, 0.16),
    silverMetal
  );
  sidePlate.position.set(0, -0.15, 0.0);
  flamer.add(sidePlate);

  const hoseSpigot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.14, 8),
    silverMetal
  );
  hoseSpigot.rotation.z = Math.PI / 2;
  hoseSpigot.position.set(0.14, -0.02, 0.02);
  flamer.add(hoseSpigot);

  // Left-side angled foregrip bar for left hand support
  const foregrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.10, 0.10),
    darkSteel
  );
  foregrip.position.set(-0.18, -0.30, -0.02);
  flamer.add(foregrip);

  // Underslung crimson pressurized igniter / reserve fuel canister
  const underCanister = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.28, 10),
    crimsonSuit
  );
  underCanister.position.set(0, -0.32, 0.14);
  flamer.add(underCanister);

  // Heavy brushed-silver perforated heat shroud & dark cooling bands
  const heatShroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.125, 0.36, 10),
    silverMetal
  );
  heatShroud.position.set(0, -0.49, 0.0);
  flamer.add(heatShroud);

  for (const bandY of [-0.37, -0.49, -0.61]) {
    const shroudRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.132, 0.045, 10),
      darkSteel
    );
    shroudRing.position.set(0, bandY, 0.0);
    flamer.add(shroudRing);
  }

  // Flared brushed-silver flamethrower nozzle bell
  const nozzleBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.14, 0.15, 10),
    silverMetal
  );
  nozzleBell.position.set(0, -0.73, 0.0);
  flamer.add(nozzleBell);

  // Igniter pilot bracket + glowing orange pilot flame tip
  const pilotBracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.18, 0.08),
    darkSteel
  );
  pilotBracket.position.set(0, -0.75, 0.11);
  flamer.add(pilotBracket);

  const pilotLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 8, 8),
    pilotGlowMat
  );
  pilotLight.position.set(0, -0.84, 0.08);
  flamer.add(pilotLight);

  // ==========================
  // FLAME JET CONE (Fire Cols 7, 8, 9, 10 — Safely inside 64x64)
  // ==========================
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0, -0.83, 0.0);
  flameGroup.visible = false;
  flamer.add(flameGroup);

  // Along flamer local -Y is forward; ConeGeometry tip at +Y (nozzle), wide base forward (-Y)
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.34, 10),
    flameCoreMat
  );
  flameCore.position.set(0, -0.16, 0);
  flameGroup.add(flameCore);

  // Mid orange flame envelope
  const flameMid = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.44, 10),
    flameMidMat
  );
  flameMid.position.set(0, -0.21, 0);
  flameGroup.add(flameMid);

  // Outer billowing crimson-orange flame puffs (kept <= 0.48m from nozzle for >= 6px margin)
  const puffA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), flameOuterMat);
  puffA.position.set(0.04, -0.30, -0.02);
  flameGroup.add(puffA);

  const puffB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), flameMidMat);
  puffB.position.set(-0.05, -0.38, 0.02);
  flameGroup.add(puffB);

  const puffC = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), flameOuterMat);
  puffC.position.set(0.02, -0.39, -0.01);
  flameGroup.add(puffC);

  // ==========================
  // POSE DISPATCHER
  // ==========================
  function applyFrame(layerName, colIdx) {
    if (layerName !== "sheet") return;

    // Reset flamer orientation & hide flame jet by default
    flamer.position.set(-0.10, 0.12, 0.0);
    flamer.rotation.set(0.28, 0, -0.34);
    flameGroup.visible = false;
    flameGroup.scale.set(1, 1, 1);
    flameGroup.rotation.set(0, 0, 0);
    pilotLight.scale.set(1, 1, 1);

    if (colIdx === 0) {
      // Idle
      resetRigPose(rig);
      // Bring both hands cleanly together onto the heavy flamethrower
      rig.leftArm.shoulder.rotation.z = 0.28;
      rig.rightArm.shoulder.rotation.z = -0.22;
    } else if (colIdx >= 1 && colIdx <= 6) {
      // Walk (6 frames)
      applyWalkPose(rig, colIdx - 1);
      rig.leftArm.shoulder.rotation.z = 0.26;
      rig.rightArm.shoulder.rotation.z = -0.20;
    } else if (colIdx >= 7 && colIdx <= 10) {
      // Fire (4 frames, "heavy" stance)
      const fireStep = colIdx - 7;
      applyFirePose(rig, fireStep, "heavy");
      rig.leftArm.shoulder.rotation.z = 0.28;
      rig.rightArm.shoulder.rotation.z = -0.18;
      flamer.rotation.set(0.02, 0, -0.26);
      pilotLight.scale.set(1.35, 1.35, 1.35);

      flameGroup.visible = true;
      if (fireStep === 0) {
        // Col 7: ignition muzzle burst
        flameGroup.scale.set(0.70, 0.45, 0.70);
        puffB.visible = false;
        puffC.visible = false;
      } else if (fireStep === 1) {
        // Col 8: full roaring flame jet (Phase A)
        flameGroup.scale.set(0.95, 0.80, 0.95);
        flameGroup.rotation.y = 0.15;
        puffB.visible = true;
        puffC.visible = true;
      } else if (fireStep === 2) {
        // Col 9: full roaring flame jet (Phase B, flickering billow)
        flameGroup.scale.set(1.04, 0.86, 1.04);
        flameGroup.rotation.y = -0.35;
        puffB.visible = true;
        puffC.visible = true;
      } else {
        // Col 10: flame afterburn / taper
        flameGroup.scale.set(0.75, 0.55, 0.75);
        puffB.visible = true;
        puffC.visible = false;
      }
    } else if (colIdx >= 11 && colIdx <= 16) {
      // Die (6 frames)
      const dieStep = colIdx - 11;
      applyDiePose(rig, dieStep);
      const t = Math.min(1, dieStep / 5);
      // Re-center fallen torso+backpack inside 64x64 bounds with >= 6px margin across all 8 directions
      rig.hips.position.z += 0.65 * t;
      rig.hips.position.y += 0.22 * t;
      // Tuck weapon close to body as trooper collapses so barrel stays above ground & inside bounds
      flamer.rotation.set(0.28 - 0.85 * t, 0.35 * t, -0.34 - 0.55 * t);
    }
  }

  return {
    root: rig.root,
    layers: { sheet: rig.root },
    applyFrame
  };
}
