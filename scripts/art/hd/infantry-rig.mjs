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

  const rig = {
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
  root.userData.rig = rig; // the renderer moves it for poses that every soldier shares
  return rig;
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

/** Hip joint to knee, and knee to the sole of the boot. */
const LEG = 0.64;
/** How far below the middle of the hips the legs hang. */
const HIP_DROP = 0.10;
/** Where a foot lands in front of the hips and where it leaves the ground behind them. */
const STEP = Object.freeze({ front: 0.50, back: 0.75, onGround: 0.38 });
/**
 * How far a soldier runs in one cycle of `applyWalkPose` (a left and a right step). A foot on the ground moves
 * back as fast as the body moves forward, so at this distance per cycle it stays where it stands.
 * The game times the steps by it: `STRIDE_PX` in src/rendering/infantryMotion.js.
 */
export const STRIDE = (STEP.front + STEP.back) / STEP.onGround;

const smooth = (t) => t * t * (3 - 2 * t);

/** Bend hip and knee so that the sole is `forward` of the hip joint and `down` below it. */
function placeFoot(leg, forward, down) {
  const reach = Math.min(LEG * 2 - 0.002, Math.hypot(forward, down));
  const bend = Math.PI - Math.acos((2 * LEG * LEG - reach * reach) / (2 * LEG * LEG));
  leg.hip.rotation.set(Math.atan2(forward, down) + bend / 2, 0, 0);
  leg.knee.rotation.set(-bend, 0, 0);
}

/**
 * One moment of the run: `stepIdx / totalFrames` is the share of the cycle, and both may be fractions.
 * The left foot is furthest forward at a quarter, the right one at three quarters.
 */
export function applyWalkPose(rig, stepIdx, totalFrames = 6) {
  resetRigPose(rig);
  const phase = stepIdx / totalFrames;
  const stride = Math.sin(phase * Math.PI * 2);
  // Lowest while one foot carries the body, highest while both are in the air
  const sinceLanding = ((phase - 0.25) * 2 % 1 + 1) % 1;
  const height = 1.27 - 0.06 * Math.cos((sinceLanding - STEP.onGround) * Math.PI * 2);
  rig.hips.position.y = height;
  rig.hips.rotation.y = -stride * 0.10;
  rig.torso.rotation.set(-0.14, stride * 0.20, 0);
  rig.headGroup.rotation.set(0.10, -stride * 0.10, 0);

  for (const [leg, landing] of [[rig.leftLeg, 0.25], [rig.rightLeg, 0.75]]) {
    const at = ((phase - landing) % 1 + 1) % 1;
    let forward;
    let lift = 0;
    if (at < STEP.onGround) {
      forward = STEP.front - (STEP.front + STEP.back) * (at / STEP.onGround);
    } else {
      const swing = (at - STEP.onGround) / (1 - STEP.onGround);
      forward = -STEP.back + (STEP.front + STEP.back) * smooth(swing);
      // The heel comes up behind first, then the knee carries the foot through
      lift = 0.62 * Math.sin(Math.PI * swing ** 0.75);
    }
    placeFoot(leg, forward, height - HIP_DROP - lift);
  }

  rig.leftArm.shoulder.rotation.x = 0.70 - stride * 0.20;
  rig.rightArm.shoulder.rotation.x = 0.76 - stride * 0.14;
}

/** Breathing, on top of any standing pose: the body sinks a little and the feet stay where they are. */
export function applyBreath(rig, share) {
  const out = (1 - Math.cos(share * Math.PI * 2)) / 2;
  const height = rig.hips.position.y - 0.05 * out;
  rig.hips.position.y = height;
  rig.torso.rotation.x -= 0.03 * out;
  rig.headGroup.rotation.x += 0.03 * out;
  placeFoot(rig.leftLeg, 0, height - HIP_DROP);
  placeFoot(rig.rightLeg, 0, height - HIP_DROP);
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

/** `stepIdx` 0 is the shot itself; the recoil is gone at 1, and fractions lie in between. */
export function applyFirePose(rig, stepIdx, style = "rifle") {
  resetRigPose(rig);
  const recoil = Math.max(0, 1 - stepIdx);
  if (style === "rifle" || style === "heavy") {
    const kick = 0.03 + 0.13 * recoil;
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
    const kick = 0.02 + 0.16 * recoil;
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

export function applyDiePose(rig, stepIdx, totalFrames = 6) {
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
