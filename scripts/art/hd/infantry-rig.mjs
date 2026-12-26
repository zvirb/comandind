/**
 * Shared articulated heroic-scale biped rig for HD infantry units.
 * Ported from local/sprite-work-2026-12-22, adding `applyPronePose` and
 * tagging shoulder pads / helmet stripe as team-coloured.
 * Facing North (-Z), +Y up, +X East, feet resting on y = 0.
 */

export function createInfantryRig(THREE, materials, options = {}) {
  const {
    uniformColor = "#D4A84B",
    vestColor = "#565D66",
    helmetColor = "#565D66",
    bootsColor = "#2B3036",
    skinColor = "#D2A17E",
    accentColor = "#3BA4E8",
    bulkScale = 1.0,
    seed = 301
  } = options;

  const uniformMat = materials.createArmorMaterial(uniformColor, { seed, seamCount: 2, rivetDensity: 0, wear: 0.7 });
  const vestMat = materials.createArmorMaterial(vestColor, { seed: seed + 1, seamCount: 2, rivetDensity: 0.4, wear: 0.8 });
  const helmetMat = materials.createArmorMaterial(helmetColor, { seed: seed + 2, seamCount: 2, rivetDensity: 0, wear: 0.5 });
  const teamMat = materials.createArmorMaterial(uniformColor, { seed: seed + 5, seamCount: 2, rivetDensity: 0.2, wear: 0.4 });
  const bootsMat = materials.createMetalMaterial(bootsColor, { seed: seed + 3, roughness: 0.75, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72, metalness: 0.05 });
  const accentMat = materials.createGlassMaterial(accentColor);

  const root = new THREE.Group();

  // Pelvis / Hips pivot (feet sit at y=0 when legs are straight)
  const hips = new THREE.Group();
  hips.position.set(0, 1.38, 0);
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.92 * bulkScale, 0.34, 0.58 * bulkScale),
    uniformMat
  );
  hips.add(pelvisMesh);

  // Utility belt
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.98 * bulkScale, 0.14, 0.64 * bulkScale),
    bootsMat
  );
  belt.position.set(0, 0.14, 0);
  hips.add(belt);

  // Torso group
  const torso = new THREE.Group();
  torso.position.set(0, 0.22, 0);
  hips.add(torso);

  const chestMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.06 * bulkScale, 1.02, 0.68 * bulkScale),
    uniformMat
  );
  chestMesh.position.set(0, 0.52, 0);
  torso.add(chestMesh);

  const vestMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.12 * bulkScale, 0.74, 0.76 * bulkScale),
    vestMat
  );
  vestMesh.position.set(0, 0.58, 0);
  torso.add(vestMesh);

  // Team-coloured shoulder pads
  for (const sx of [-1, 1]) {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.34 * bulkScale, 0.28, 0.56 * bulkScale),
      teamMat
    );
    pad.position.set(sx * 0.62 * bulkScale, 0.90, 0);
    pad.userData.team = true;
    torso.add(pad);
  }

  // Backpack mount on +Z (South / back of soldier)
  const backpackMount = new THREE.Group();
  backpackMount.position.set(0, 0.58, 0.42 * bulkScale);
  torso.add(backpackMount);

  // Head + Helmet group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.06, 0);
  torso.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
  headMesh.position.set(0, 0.28, 0);
  headGroup.add(headMesh);

  const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.12), accentMat);
  visorMesh.position.set(0, 0.32, -0.26);
  headGroup.add(visorMesh);

  const helmetMount = new THREE.Group();
  helmetMount.position.set(0, 0.42, 0);
  headGroup.add(helmetMount);

  // Default classic dome/combat helmet with team stripe
  const defaultHelmet = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.36, 0.70),
    helmetMat
  );
  defaultHelmet.position.set(0, 0.08, 0.02);
  helmetMount.add(defaultHelmet);

  const helmetStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.10, 0.72),
    teamMat
  );
  helmetStripe.position.set(0, 0.24, 0.02);
  helmetStripe.userData.team = true;
  helmetMount.add(helmetStripe);

  // Arms (pivoting at shoulders)
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.66 * bulkScale, 0.88, 0);
    torso.add(shoulder);

    const upperArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.32 * bulkScale, 0.56, 0.34 * bulkScale),
      uniformMat
    );
    upperArm.position.set(0, -0.24, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.50, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.BoxGeometry(0.28 * bulkScale, 0.48, 0.30 * bulkScale),
      uniformMat
    );
    forearm.position.set(0, -0.20, 0);
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), skinMat);
    hand.position.set(0, -0.44, 0);
    elbow.add(hand);

    const handMount = new THREE.Group();
    handMount.position.set(0, -0.46, -0.08);
    elbow.add(handMount);

    return { shoulder, elbow, handMount };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const weaponMount = rightArm.handMount;
  const leftHandMount = leftArm.handMount;

  // Legs (pivoting at hips)
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.27 * bulkScale, -0.10, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(
      new THREE.BoxGeometry(0.38 * bulkScale, 0.66, 0.42 * bulkScale),
      uniformMat
    );
    thigh.position.set(0, -0.32, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.64, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(
      new THREE.BoxGeometry(0.34 * bulkScale, 0.44, 0.38 * bulkScale),
      uniformMat
    );
    shin.position.set(0, -0.20, 0);
    knee.add(shin);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.38 * bulkScale, 0.28, 0.54 * bulkScale),
      bootsMat
    );
    boot.position.set(0, -0.50, -0.06);
    knee.add(boot);

    return { hip, knee };
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return {
    root,
    hips,
    torso,
    headGroup,
    helmetMount,
    backpackMount,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMount,
    leftHandMount,
    materials: { uniformMat, vestMat, helmetMat, teamMat, bootsMat, skinMat, accentMat }
  };
}

export function resetRigPose(rig) {
  rig.hips.position.set(0, 1.38, 0);
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);

  rig.leftLeg.hip.rotation.set(0, 0, 0);
  rig.leftLeg.knee.rotation.set(0, 0, 0);
  rig.rightLeg.hip.rotation.set(0, 0, 0);
  rig.rightLeg.knee.rotation.set(0, 0, 0);

  // Default alert ready stance
  rig.rightArm.shoulder.rotation.set(0.65, 0.15, -0.10);
  rig.rightArm.elbow.rotation.set(0.55, 0, 0);
  rig.leftArm.shoulder.rotation.set(0.60, -0.35, 0.10);
  rig.leftArm.elbow.rotation.set(0.65, 0, 0);
}

export function applyWalkPose(rig, stepIdx, totalFrames = 4) {
  resetRigPose(rig);
  const phase = (stepIdx / totalFrames) * Math.PI * 2;
  const stride = Math.sin(phase);
  const lift = Math.abs(Math.cos(phase));

  rig.hips.position.y = 1.34 + lift * 0.12;
  rig.torso.rotation.y = stride * 0.16;
  rig.torso.rotation.x = 0.08;

  rig.leftLeg.hip.rotation.x = stride * 0.65;
  rig.leftLeg.knee.rotation.x = -Math.max(0, stride) * 0.55;
  rig.rightLeg.hip.rotation.x = -stride * 0.65;
  rig.rightLeg.knee.rotation.x = -Math.max(0, -stride) * 0.55;

  rig.leftArm.shoulder.rotation.x = 0.55 - stride * 0.35;
  rig.rightArm.shoulder.rotation.x = 0.62 + stride * 0.25;
}

export function applyPronePose(rig, stepIdx = 0) {
  resetRigPose(rig);
  const shift = stepIdx % 2 === 1 ? 0.12 : 0;
  rig.hips.position.set(0, 0.42, 0.28);
  rig.hips.rotation.set(-1.32, 0, 0);
  rig.torso.rotation.set(0.18, 0, 0);
  rig.headGroup.rotation.set(1.05, 0, 0);

  rig.leftLeg.hip.rotation.set(0.15 + shift, 0, 0.16);
  rig.leftLeg.knee.rotation.set(-0.22 - shift, 0, 0);
  rig.rightLeg.hip.rotation.set(0.15 - shift, 0, -0.16);
  rig.rightLeg.knee.rotation.set(-0.22 + shift, 0, 0);

  rig.rightArm.shoulder.rotation.set(1.85, 0.12, -0.08);
  rig.rightArm.elbow.rotation.set(0.35, 0, 0);
  rig.leftArm.shoulder.rotation.set(1.80, -0.28, 0.08);
  rig.leftArm.elbow.rotation.set(0.45, 0, 0);
}

export function applyFirePose(rig, stepIdx, style = "rifle") {
  resetRigPose(rig);
  if (style === "rifle" || style === "heavy") {
    const kick = stepIdx === 0 ? 0.16 : 0.03;
    rig.hips.position.y = 1.30;
    rig.torso.rotation.x = 0.10 - kick * 0.8;
    rig.leftLeg.hip.rotation.x = 0.32;
    rig.rightLeg.hip.rotation.x = -0.28;
    rig.rightLeg.knee.rotation.x = -0.35;
    rig.rightArm.shoulder.rotation.set(1.15 + kick, 0.18, -0.05);
    rig.rightArm.elbow.rotation.set(0.45, 0, 0);
    rig.leftArm.shoulder.rotation.set(1.10 + kick, -0.42, 0.08);
    rig.leftArm.elbow.rotation.set(0.55, 0, 0);
  } else if (style === "launcher") {
    const kick = stepIdx === 0 ? 0.18 : 0.02;
    rig.hips.position.y = 1.12;
    rig.torso.rotation.x = 0.14 - kick;
    rig.leftLeg.hip.rotation.x = 0.65;
    rig.leftLeg.knee.rotation.x = -0.75;
    rig.rightLeg.hip.rotation.x = -0.35;
    rig.rightLeg.knee.rotation.x = -0.85;
    rig.rightArm.shoulder.rotation.set(1.45, 0.05, 0);
    rig.rightArm.elbow.rotation.set(0.85, 0, 0);
    rig.leftArm.shoulder.rotation.set(1.35, -0.45, 0.1);
    rig.leftArm.elbow.rotation.set(0.75, 0, 0);
  } else if (style === "work") {
    const bob = stepIdx % 2 === 0 ? 0.18 : 0.0;
    rig.hips.position.y = 1.05;
    rig.torso.rotation.x = 0.38 + bob;
    rig.leftLeg.hip.rotation.x = 0.72;
    rig.leftLeg.knee.rotation.x = -0.80;
    rig.rightLeg.hip.rotation.x = -0.35;
    rig.rightLeg.knee.rotation.x = -0.90;
    rig.rightArm.shoulder.rotation.set(1.15 - bob * 1.4, 0.15, 0);
    rig.rightArm.elbow.rotation.set(0.35, 0, 0);
    rig.leftArm.shoulder.rotation.set(0.95, -0.25, 0.1);
  }
}

export function applyDiePose(rig, stepIdx, totalFrames = 3) {
  resetRigPose(rig);
  const t = Math.min(1, (stepIdx + 1) / totalFrames);
  rig.hips.position.set(0, 1.38 - t * 1.04, -0.45 * t);
  rig.hips.rotation.set(-t * 1.42, 0.25 * t, 0.22 * t);
  rig.torso.rotation.set(-0.15 * t, 0, 0);
  rig.headGroup.rotation.set(0.25 * t, 0, 0);

  rig.leftLeg.hip.rotation.set(0.45 * t, 0, 0.12 * t);
  rig.leftLeg.knee.rotation.set(-0.65 * t, 0, 0);
  rig.rightLeg.hip.rotation.set(0.25 * t, 0, -0.14 * t);
  rig.rightLeg.knee.rotation.set(-0.55 * t, 0, 0);

  rig.leftArm.shoulder.rotation.set(0.3 + t * 0.9, -0.2, 0.45 * t);
  rig.rightArm.shoulder.rotation.set(0.4 + t * 0.7, 0.2, -0.40 * t);
}
