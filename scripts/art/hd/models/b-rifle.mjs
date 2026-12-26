/**
 * Nod Chem-Warrior (Heavy Hazmat Cherenkovite Sprayer Infantry)
 * Spec: specs/units/nod-chem-warrior.spec.json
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

  const rig = createInfantryRig(THREE, materials, {
    uniformColor: pal.armorPrimary || "#34363C",
    vestColor: pal.armorMid || "#24262B",
    helmetColor: pal.armorPrimary || "#34363C",
    bootsColor: pal.darkSteel || "#1C1E22",
    skinColor: "#1E2025", // Sealed rubberized hazmat suit (no exposed skin)
    accentColor: "#39FF14",
    bulkScale: 1.12,
    seed: 512
  });

  // Materials for Nod Chem-Warrior landmarks
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight || "#5A5E68", {
    seed: 513,
    seamCount: 2,
    rivetDensity: 0.4,
    wear: 0.5
  });
  const armorMid = materials.createArmorMaterial(pal.armorMid || "#24262B", {
    seed: 514,
    seamCount: 2,
    rivetDensity: 0.5,
    wear: 0.6
  });
  const darkRubber = materials.createMetalMaterial(pal.darkSteel || "#1C1E22", {
    seed: 515,
    roughness: 0.72,
    metalness: 0.22
  });
  const silverCage = materials.createMetalMaterial(pal.metal || "#9EA4AE", {
    seed: 516,
    roughness: 0.34,
    metalness: 0.72
  });
  const crimsonTrim = materials.createArmorMaterial(pal.crimsonPrimary || "#C92424", {
    seed: 517,
    seamCount: 2,
    rivetDensity: 0.3,
    roughness: 0.40,
    metalness: 0.28
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight || "#F04848", {
    seed: 518,
    seamCount: 2,
    rivetDensity: 0.2,
    roughness: 0.36,
    metalness: 0.26
  });

  const cherenkoviteGlow = materials.createEmissiveMaterial("#18FF14", 1.12);
  const cherenkoviteCore = materials.createEmissiveMaterial("#55FF33", 1.35);
  const nozzleGlowIdle = materials.createEmissiveMaterial("#18FF14", 0.85);
  const nozzleGlowFire = materials.createEmissiveMaterial("#2CFF1A", 1.55);

  const sprayCoreMat = new THREE.MeshStandardMaterial({
    color: "#48FF28",
    emissive: "#28FF14",
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92
  });
  const sprayMidMat = new THREE.MeshStandardMaterial({
    color: "#18F010",
    emissive: "#14D90C",
    emissiveIntensity: 1.15,
    roughness: 0.35,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72
  });
  const sprayMistMat = new THREE.MeshStandardMaterial({
    color: "#22E814",
    emissive: "#14C80A",
    emissiveIntensity: 0.95,
    roughness: 0.45,
    metalness: 0.0,
    transparent: true,
    opacity: 0.48
  });

  // =========================================================
  // 1. SEALED HAZMAT TORSO, CRIMSON SHOULDER TRIM & HARNESS
  // =========================================================
  // High armored hazmat neck collar
  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.48, 0.18, 10),
    armorHighlight
  );
  collarRing.position.set(0, 1.04, 0.02);
  rig.torso.add(collarRing);

  // Chest pressure regulator & glowing Cherenkovite gauge
  const chestPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.48, 0.14),
    armorHighlight
  );
  chestPlate.position.set(0, 0.64, -0.44);
  rig.torso.add(chestPlate);

  const chestGaugeBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 0.10, 0.08, 10),
    silverCage
  );
  chestGaugeBezel.rotation.x = Math.PI / 2;
  chestGaugeBezel.position.set(-0.14, 0.68, -0.51);
  rig.torso.add(chestGaugeBezel);

  const chestGaugeGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.09, 10),
    cherenkoviteGlow
  );
  chestGaugeGlow.rotation.x = Math.PI / 2;
  chestGaugeGlow.position.set(-0.14, 0.68, -0.52);
  rig.torso.add(chestGaugeGlow);

  // Unmistakable Nod Crimson Shoulder Trim plates over the bulky shoulder pads
  for (const sx of [-1, 1]) {
    const trimCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.10, 0.64),
      crimsonTrim
    );
    trimCap.position.set(sx * 0.70, 1.04, 0);
    trimCap.rotation.z = -sx * 0.14;
    rig.torso.add(trimCap);

    const trimEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.18, 0.56),
      crimsonHighlight
    );
    trimEdge.position.set(sx * 0.87, 0.94, 0);
    rig.torso.add(trimEdge);

    // Armored forearm chemical cuffs
    const arm = sx < 0 ? rig.leftArm : rig.rightArm;
    const cuff = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.16, 0.38),
      armorHighlight
    );
    cuff.position.set(0, -0.32, 0);
    arm.elbow.add(cuff);
  }

  // Heavy kneepads for armored hazmat silhouette
  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    const kneePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.20, 0.18),
      armorHighlight
    );
    kneePad.position.set(0, -0.02, -0.20);
    leg.knee.add(kneePad);
  }

  // =========================================================
  // 2. HOODED GAS-MASK HELMET, GOGGLES & RESPIRATOR CANISTER
  // =========================================================
  // Replace default dome helmet with hooded hazmat cowl
  while (rig.helmetMount.children.length > 0) {
    rig.helmetMount.remove(rig.helmetMount.children[0]);
  }

  // Outer padded hazmat hood dome & side cowl flaps
  const hoodCrown = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.42, 0.78),
    rig.materials.helmetMat
  );
  hoodCrown.position.set(0, 0.08, 0.04);
  rig.helmetMount.add(hoodCrown);

  const hoodBevelTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.60, 0.12, 0.64),
    armorHighlight
  );
  hoodBevelTop.position.set(0, 0.30, 0.04);
  rig.helmetMount.add(hoodBevelTop);

  // Crimson Nod crest stripe along top of hood
  const hoodCrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.68),
    crimsonTrim
  );
  hoodCrest.position.set(0, 0.36, 0.02);
  rig.helmetMount.add(hoodCrest);

  // Flared side hood cheeks framing the gas mask
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.56, 0.64),
      armorMid
    );
    cheek.position.set(sx * 0.34, -0.14, 0.06);
    rig.helmetMount.add(cheek);
  }

  // Hood back drape
  const hoodBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.58, 0.18),
    armorMid
  );
  hoodBack.position.set(0, -0.14, 0.36);
  rig.helmetMount.add(hoodBack);

  // Twin glowing neon-green gas-mask goggles on front of face (-Z)
  for (const sx of [-1, 1]) {
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.12, 10),
      silverCage
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx * 0.14, 0.33, -0.27);
    rig.headGroup.add(bezel);

    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.135, 10),
      cherenkoviteGlow
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx * 0.14, 0.33, -0.28);
    rig.headGroup.add(lens);
  }

  // Gas-mask snout & respirator canister
  const maskSnout = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.24, 0.24),
    darkRubber
  );
  maskSnout.position.set(0, 0.15, -0.32);
  maskSnout.rotation.x = 0.22;
  rig.headGroup.add(maskSnout);

  const canisterBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.20, 10),
    silverCage
  );
  canisterBody.rotation.x = Math.PI / 2 + 0.20;
  canisterBody.position.set(0, 0.08, -0.44);
  rig.headGroup.add(canisterBody);

  const canisterBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.126, 0.126, 0.05, 10),
    cherenkoviteGlow
  );
  canisterBand.rotation.x = Math.PI / 2 + 0.20;
  canisterBand.position.set(0, 0.08, -0.45);
  rig.headGroup.add(canisterBand);

  // =========================================================
  // 3. TWIN GLOWING CHERENKOVITE BACKPACK CANISTERS IN SILVER CAGES
  // =========================================================
  const backpackFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.88, 0.34),
    armorMid
  );
  backpackFrame.position.set(0, 0.06, 0.14);
  rig.backpackMount.add(backpackFrame);

  // Crimson top hazard plate on backpack
  const backpackTopCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.12, 0.36),
    crimsonTrim
  );
  backpackTopCap.position.set(0, 0.52, 0.16);
  rig.backpackMount.add(backpackTopCap);

  // Twin vertical glowing neon-green canisters inside silver protective cages
  for (const sx of [-1, 1]) {
    const cx = sx * 0.27;
    const cy = 0.10;
    const cz = 0.30;

    // Glowing Cherenkovite liquid glass cylinder
    const tankGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.78, 12),
      cherenkoviteGlow
    );
    tankGlass.position.set(cx, cy, cz);
    rig.backpackMount.add(tankGlass);

    // Brighter inner Cherenkovite core
    const tankCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.72, 8),
      cherenkoviteCore
    );
    tankCore.position.set(cx, cy, cz);
    rig.backpackMount.add(tankCore);

    // Silver top & bottom end caps
    for (const ey of [-0.41, 0.41]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.175, 0.175, 0.10, 12),
        silverCage
      );
      cap.position.set(cx, cy + ey, cz);
      rig.backpackMount.add(cap);
    }

    // Silver protective rings around canister
    for (const ry of [-0.14, 0.14]) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.172, 0.172, 0.045, 12, 1, true),
        silverCage
      );
      ring.position.set(cx, cy + ry, cz);
      rig.backpackMount.add(ring);
    }

    // 3 vertical silver cage bars around outer perimeter
    for (const ang of [-Math.PI * 0.35, 0, Math.PI * 0.35]) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.84, 0.036),
        silverCage
      );
      bar.position.set(
        cx + Math.sin(ang) * 0.165,
        cy,
        cz + Math.cos(ang) * 0.165
      );
      rig.backpackMount.add(bar);
    }

    // Top pressure valve dome (crimson tip)
    const valve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.10, 8),
      crimsonHighlight
    );
    valve.position.set(cx, cy + 0.50, cz);
    rig.backpackMount.add(valve);
  }

  // Chemical feed hose running from right backpack canister toward right hip
  const hoseUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.58, 8),
    darkRubber
  );
  hoseUpper.position.set(0.46, -0.18, 0.22);
  hoseUpper.rotation.z = -0.35;
  hoseUpper.rotation.x = 0.45;
  rig.backpackMount.add(hoseUpper);

  // =========================================================
  // 4. HEAVY CHEMICAL SPRAYER GUN (Attached to weaponMount)
  // =========================================================
  // In handMount local space when firing: -Y points forward (-Z world), -Z points UP (+Y world).
  const gunGroup = new THREE.Group();
  rig.weaponMount.add(gunGroup);

  // Main dark-steel & charcoal receiver body (compact heavy sprayer)
  const receiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.56, 0.24),
    armorMid
  );
  receiver.position.set(0, -0.16, -0.05);
  gunGroup.add(receiver);

  // Crimson Nod side trim on receiver
  const gunStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.36, 0.08),
    crimsonTrim
  );
  gunStripe.position.set(0, -0.16, -0.05);
  gunGroup.add(gunStripe);

  // Top carry handle / sight rail (local -Z is UP)
  const carryRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.10, 0.38, 0.09),
    armorHighlight
  );
  carryRail.position.set(0, -0.15, -0.20);
  gunGroup.add(carryRail);

  // Rear stock & feed coupling
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, 0.20),
    darkRubber
  );
  stock.position.set(0, 0.16, -0.02);
  gunGroup.add(stock);

  // Under-slung glowing Cherenkovite chemical reservoir canister on gun
  const gunTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.30, 10),
    cherenkoviteGlow
  );
  gunTank.position.set(0, -0.22, 0.10);
  gunGroup.add(gunTank);

  const gunTankGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.08, 10),
    silverCage
  );
  gunTankGuard.position.set(0, -0.10, 0.10);
  gunGroup.add(gunTankGuard);

  // Heavy silver sprayer barrel extending forward along local -Y
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.072, 0.26, 10),
    silverCage
  );
  barrel.position.set(0, -0.52, -0.05);
  gunGroup.add(barrel);

  // Flared chemical sprayer nozzle bell
  const nozzleBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.065, 0.15, 12),
    silverCage
  );
  nozzleBell.position.set(0, -0.68, -0.05);
  gunGroup.add(nozzleBell);

  // Glowing neon-green nozzle tip ring
  const nozzleTipRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.04, 12),
    nozzleGlowIdle
  );
  nozzleTipRing.position.set(0, -0.76, -0.05);
  gunGroup.add(nozzleTipRing);

  // =========================================================
  // 5. TOXIC NEON-GREEN CHERENKOVITE SPRAY CONE (fire cols 8, 9)
  // =========================================================
  // Anchored right at the nozzle tip (local y = -0.77, z = -0.05), kept compact inside 64x64 bounds.
  const sprayJetGroup = new THREE.Group();
  sprayJetGroup.position.set(0, -0.77, -0.05);
  sprayJetGroup.visible = false;
  gunGroup.add(sprayJetGroup);

  // Col 8: concentrated bright high-pressure Cherenkovite stream (~0.48m long)
  const jetInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.42, 10, 1, true),
    sprayCoreMat
  );
  jetInner.rotation.x = Math.PI; // Tip at nozzle (y=0), wide base along -Y
  jetInner.position.set(0, -0.21, 0);
  sprayJetGroup.add(jetInner);

  const jetOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.48, 12, 1, true),
    sprayMidMat
  );
  jetOuter.rotation.x = Math.PI;
  jetOuter.position.set(0, -0.24, 0);
  sprayJetGroup.add(jetOuter);

  const jetDroplets = [
    [0.05, -0.35, -0.03, 0.08],
    [-0.07, -0.40, 0.04, 0.09],
    [0.02, -0.46, -0.02, 0.07]
  ];
  for (const [dx, dy, dz, r] of jetDroplets) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), sprayCoreMat);
    puff.position.set(dx, dy, dz);
    sprayJetGroup.add(puff);
  }

  // Col 9: wider billowing toxic Cherenkovite spray cloud (~0.52m long, safely inside 64x64)
  const sprayCloudGroup = new THREE.Group();
  sprayCloudGroup.position.set(0, -0.77, -0.05);
  sprayCloudGroup.visible = false;
  gunGroup.add(sprayCloudGroup);

  const cloudCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.19, 0.46, 10, 1, true),
    sprayCoreMat
  );
  cloudCore.rotation.x = Math.PI;
  cloudCore.position.set(0, -0.23, 0);
  sprayCloudGroup.add(cloudCore);

  const cloudOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.50, 12, 1, true),
    sprayMistMat
  );
  cloudOuter.rotation.x = Math.PI;
  cloudOuter.position.set(0, -0.25, 0);
  sprayCloudGroup.add(cloudOuter);

  const cloudPuffs = [
    [0.10, -0.36, -0.04, 0.11],
    [-0.12, -0.40, 0.05, 0.11],
    [0.03, -0.45, 0.03, 0.10],
    [-0.06, -0.46, -0.05, 0.09],
    [0.10, -0.44, 0.04, 0.09]
  ];
  for (const [dx, dy, dz, r] of cloudPuffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), sprayMidMat);
    puff.position.set(dx, dy, dz);
    sprayCloudGroup.add(puff);
  }

  // =========================================================
  // 6. FRAME POSE & SPRAY DISPATCH (cols 0..16)
  // =========================================================
  function applyFrame(layerName, colIdx) {
    if (layerName !== "sheet") return;

    sprayJetGroup.visible = false;
    sprayCloudGroup.visible = false;
    nozzleTipRing.material = nozzleGlowIdle;

    if (colIdx === 0) {
      resetRigPose(rig);
    } else if (colIdx >= 1 && colIdx <= 6) {
      applyWalkPose(rig, colIdx - 1);
    } else if (colIdx >= 7 && colIdx <= 10) {
      applyFirePose(rig, colIdx - 7, "heavy");
      if (colIdx === 8) {
        sprayJetGroup.visible = true;
        nozzleTipRing.material = nozzleGlowFire;
      } else if (colIdx === 9) {
        sprayCloudGroup.visible = true;
        nozzleTipRing.material = nozzleGlowFire;
      }
    } else if (colIdx >= 11 && colIdx <= 16) {
      applyDiePose(rig, colIdx - 11);
      // Center fallen body over tile origin so South/SW die frames stay well inside 64x64 borders
      const t = Math.min(1, (colIdx - 11) / 5);
      rig.hips.position.z += 0.90 * t;
    }
  }

  // Keep death/prone frames clear of the 2px density-2 bottom contour margin
  rig.root.position.y = 0.22;

  return {
    root: rig.root,
    layers: { sheet: rig.root },
    markers: {
      muzzles: [new THREE.Vector3(0.40, 2.25, -1.25)]
    },
    applyFrame
  };
}
