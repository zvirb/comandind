/**
 * Cherenkovite Harvester (shared-harvester)
 * Spec: specs/units/shared-harvester.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 128x128 (10.667m x 10.667m).
 *
 * Layers:
 *  - hull (cols 0..5):
 *      0,1: move (alternating knobby tire tread phase & wheel lug rotation)
 *      2..5: harvest (front rotary Cherenkovite scoop spinning, side intake jaws oscillating, green Cherenkovite sparks)
 *  - cargo (cols 0..3):
 *      0..3: glowing green (#39FF14) Cherenkovite crystal load stepping from compact starter cluster to overflowing mound
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.shared;

  // Hull materials
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 4, rivetDensity: 1.1 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 4, rivetDensity: 1.0 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 3, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 45 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 46, roughness: 0.58, metalness: 0.55 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);
  const beaconMat = materials.createEmissiveMaterial("#FF9F1A", 1.25);
  const tailLightMat = materials.createEmissiveMaterial("#E83820", 0.95);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  // Cherenkovite crystal & dust materials (balanced emissive so ACES tone mapping preserves vivid #39FF14 green)
  const tibCoreMat = new THREE.MeshStandardMaterial({
    color: "#148C10",
    emissive: "#22D814",
    emissiveIntensity: 0.48,
    roughness: 0.35,
    metalness: 0.15,
    flatShading: true
  });
  const tibCrystalMat = new THREE.MeshStandardMaterial({
    color: "#2BE816",
    emissive: pal.cherenkoviteGreen,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.12,
    flatShading: true
  });
  const tibBrightMat = new THREE.MeshStandardMaterial({
    color: "#6AFF3B",
    emissive: pal.cherenkoviteGreen,
    emissiveIntensity: 0.95,
    roughness: 0.18,
    metalness: 0.08,
    flatShading: true
  });
  const tibBedMat = new THREE.MeshStandardMaterial({
    color: "#144A14",
    emissive: "#1BB514",
    emissiveIntensity: 0.28,
    roughness: 0.78,
    metalness: 0.05,
    flatShading: true
  });

  const root = new THREE.Group();

  // ==========================================================
  // HULL LAYER
  // ==========================================================
  const hull = new THREE.Group();
  root.add(hull);

  // --- Lower Chassis Frame & Undercarriage ---
  const chassisCore = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.44, 4.55), darkSteel);
  chassisCore.position.set(0, 0.56, 0.35);
  hull.add(chassisCore);

  // Axles & differential housings across 3 wheel stations
  const axleZs = [-1.22, 0.58, 2.02];
  for (const az of axleZs) {
    const axleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.86, 10), darkSteel);
    axleBar.rotation.z = Math.PI / 2;
    axleBar.position.set(0, 0.56, az);
    hull.add(axleBar);

    const diff = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.40), metal);
    diff.position.set(0, 0.54, az);
    hull.add(diff);
  }

  // --- 6 Oversized Knobby Industrial Tires ---
  const tireMeshes = [];
  const wheelHubGroups = [];
  for (const side of [-1, 1]) {
    const wx = side * 1.50;
    for (const wz of axleZs) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(wx, 0.60, wz);
      hull.add(wheelGroup);
      wheelHubGroups.push(wheelGroup);

      // Oversized knobby tire
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.60, 0.62, 16), treadMatA);
      tire.rotation.z = Math.PI / 2;
      wheelGroup.add(tire);
      tireMeshes.push(tire);

      // Deep steel rim dish
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.65, 12), darkSteel);
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);

      // Gunmetal hub collar
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.68, 8), metal);
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);

      // Hexagonal axle lug cap (rotates visibly during move frames)
      const lugCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 6), armorMid);
      lugCap.rotation.z = Math.PI / 2;
      wheelGroup.add(lugCap);
    }

    // Front flared armored wheel fender
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 1.38), armorMid);
    frontFender.position.set(wx, 1.28, -1.24);
    hull.add(frontFender);

    // Side utility tank / hydraulic reservoir between front & mid wheels
    const sideTank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.84), metal);
    sideTank.position.set(side * 1.38, 0.72, -0.32);
    hull.add(sideTank);

    const tankStrap = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.46, 0.12), darkSteel);
    tankStrap.position.set(side * 1.38, 0.72, -0.32);
    hull.add(tankStrap);
  }

  // --- Armored Forward Engine Hood & Cab (-Z North) ---
  // Heavy front bumper + twin tow hooks
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.30, 0.36), darkSteel);
  frontBumper.position.set(0, 0.72, -1.94);
  hull.add(frontBumper);
  for (const side of [-1, 1]) {
    const towHook = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), metal);
    towHook.position.set(side * 0.56, 0.72, -2.14);
    hull.add(towHook);
  }

  // Armored engine nose block
  const hoodLower = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.56, 0.88), armorPrimary);
  hoodLower.position.set(0, 1.04, -1.52);
  hull.add(hoodLower);

  // Sloped top hood armor plate
  const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.84), armorHighlight);
  hoodTop.position.set(0, 1.34, -1.50);
  hoodTop.rotation.x = 0.18;
  hull.add(hoodTop);

  // Armored radiator grille & slats
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.12), darkSteel);
  grilleFrame.position.set(0, 1.04, -1.94);
  hull.add(grilleFrame);

  for (let g = -2; g <= 2; g++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 0.15), metal);
    slat.position.set(g * 0.24, 1.04, -1.95);
    hull.add(slat);
  }

  // Twin front headlights
  for (const side of [-1, 1]) {
    const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.14), darkSteel);
    lampHousing.position.set(side * 0.88, 1.06, -1.94);
    hull.add(lampHousing);

    const lampLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), headlightMat);
    lampLens.position.set(side * 0.88, 1.06, -2.00);
    hull.add(lampLens);
  }

  // Main armored cab cabin
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.82, 0.96), armorPrimary);
  cabBody.position.set(0, 1.62, -0.78);
  hull.add(cabBody);

  // Cab roof armor plate, inspection vent hatch & twin side mirrors
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.14, 0.90), armorHighlight);
  cabRoof.position.set(0, 2.06, -0.76);
  hull.add(cabRoof);

  const roofHatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.44), armorMid);
  roofHatch.position.set(0.0, 2.15, -0.68);
  hull.add(roofHatch);

  for (const [bx, bz] of [[-0.22, -0.16], [0.22, -0.16], [-0.22, 0.16], [0.22, 0.16]]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 6), metal);
    bolt.position.set(bx, 2.19, -0.68 + bz);
    hull.add(bolt);
  }

  for (const side of [-1, 1]) {
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), darkSteel);
    mirrorArm.position.set(side * 1.22, 1.80, -1.16);
    hull.add(mirrorArm);
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.10), metal);
    mirrorPod.position.set(side * 1.32, 1.76, -1.16);
    hull.add(mirrorPod);
  }

  // Sun-visor armor brow above windshield
  const visorBrow = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.12, 0.28), armorHighlight);
  visorBrow.position.set(0, 1.92, -1.26);
  visorBrow.rotation.x = 0.20;
  hull.add(visorBrow);

  // Cyan-blue (#3BA4E8) armored windshield + center divider
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.36, 0.14), opticGlass);
  windshield.position.set(0, 1.68, -1.23);
  windshield.rotation.x = -0.18;
  hull.add(windshield);

  const windshieldMullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.40, 0.18), darkSteel);
  windshieldMullion.position.set(0, 1.68, -1.25);
  windshieldMullion.rotation.x = -0.18;
  hull.add(windshieldMullion);

  // Side cab armored window slits & door trim
  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.28, 0.52), opticGlass);
    sideGlass.position.set(side * 1.12, 1.70, -0.82);
    hull.add(sideGlass);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.72), armorMid);
    doorPanel.position.set(side * 1.12, 1.38, -0.78);
    hull.add(doorPanel);
  }

  // Twin roof hazard beacons
  for (const side of [-1, 1]) {
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.09, 10), darkSteel);
    beaconBase.position.set(side * 0.72, 2.16, -0.80);
    hull.add(beaconBase);

    const beaconDome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 10), beaconMat);
    beaconDome.position.set(side * 0.72, 2.25, -0.80);
    hull.add(beaconDome);
  }

  // Comms whip antenna on cab roof
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.75, 6), darkSteel);
  antenna.position.set(-0.92, 2.42, -0.44);
  hull.add(antenna);

  // Hydraulic manifold box behind cab
  const hydroBox = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.42, 0.22), darkSteel);
  hydroBox.position.set(0, 1.48, -0.26);
  hull.add(hydroBox);
  for (const hx of [-0.42, -0.14, 0.14, 0.42]) {
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.10, 6), metal);
    port.position.set(hx, 1.72, -0.26);
    hull.add(port);
  }

  // Dual vertical exhaust stacks behind cab
  for (const side of [-1, 1]) {
    const stackPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 1.12, 8), darkSteel);
    stackPipe.position.set(side * 1.16, 1.68, -0.28);
    hull.add(stackPipe);

    const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 8), metal);
    heatShield.position.set(side * 1.16, 1.56, -0.28);
    hull.add(heatShield);
  }

  // --- Articulated Front Rotary Cherenkovite Scoop & Side Intake Jaws (-Z) ---
  const scoopRig = new THREE.Group();
  hull.add(scoopRig);

  // Central sloped intake conveyor throat leading under the nose
  const intakeChute = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 1.05), darkSteel);
  intakeChute.position.set(0, 0.52, -2.24);
  intakeChute.rotation.x = 0.24;
  scoopRig.add(intakeChute);

  const chuteRails = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.18, 0.88), metal);
  chuteRails.position.set(0, 0.64, -2.18);
  chuteRails.rotation.x = 0.24;
  scoopRig.add(chuteRails);

  // Twin hydraulic boom arms + lift cylinders
  for (const side of [-1, 1]) {
    const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 1.18), armorMid);
    boomArm.position.set(side * 1.16, 0.56, -2.28);
    boomArm.rotation.x = 0.16;
    scoopRig.add(boomArm);

    const cylBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.68, 8), darkSteel);
    cylBarrel.rotation.x = Math.PI / 2 - 0.36;
    cylBarrel.position.set(side * 1.06, 0.88, -2.02);
    scoopRig.add(cylBarrel);

    const cylPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.56, 8), metal);
    cylPiston.rotation.x = Math.PI / 2 - 0.36;
    cylPiston.position.set(side * 1.06, 0.72, -2.30);
    scoopRig.add(cylPiston);
  }

  // Rotating front Cherenkovite scoop drum
  const drumPivot = new THREE.Group();
  drumPivot.position.set(0, 0.44, -2.74);
  scoopRig.add(drumPivot);

  const drumCore = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 2.08, 12), darkSteel);
  drumCore.rotation.z = Math.PI / 2;
  drumPivot.add(drumCore);

  // End flanges on rotary drum
  for (const side of [-1, 1]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.10, 12), metal);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(side * 1.02, 0, 0);
    drumPivot.add(flange);
  }

  // 6 radial scoop blades + teeth around the rotary drum
  for (let b = 0; b < 6; b++) {
    const theta = (b / 6) * Math.PI * 2;
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.x = theta;
    drumPivot.add(bladeHolder);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.08), metal);
    blade.position.set(0, 0.30, 0.04);
    blade.rotation.x = 0.42;
    bladeHolder.add(blade);

    const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.05, 0.06), armorHighlight);
    bladeTip.position.set(0, 0.37, 0.07);
    bladeTip.rotation.x = 0.42;
    bladeHolder.add(bladeTip);
  }

  // Oscillating side intake jaws flanking the rotary scoop
  const leftJaw = new THREE.Group();
  leftJaw.position.set(-1.14, 0.46, -2.48);
  scoopRig.add(leftJaw);

  const rightJaw = new THREE.Group();
  rightJaw.position.set(1.14, 0.46, -2.48);
  scoopRig.add(rightJaw);

  for (const [side, jawGrp] of [[-1, leftJaw], [1, rightJaw]]) {
    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.86), armorPrimary);
    jawPlate.position.set(side * 0.10, 0, -0.26);
    jawPlate.rotation.y = side * 0.22;
    jawGrp.add(jawPlate);

    const jawTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.88), armorHighlight);
    jawTrim.position.set(side * 0.10, 0.20, -0.26);
    jawTrim.rotation.y = side * 0.22;
    jawGrp.add(jawTrim);

    const jawTooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.32), metal);
    jawTooth.position.set(side * 0.02, -0.04, -0.68);
    jawTooth.rotation.y = side * 0.35;
    jawGrp.add(jawTooth);
  }

  // Subtle green Cherenkovite dust & crystal spark clusters at scoop (harvest cols 2..5)
  const sparkFrames = [];
  const sparkLayouts = [
    [[-0.55, 0.46, -2.92, 0.10], [0.40, 0.64, -2.86, 0.08], [-0.10, 0.78, -2.72, 0.09], [0.76, 0.42, -2.90, 0.07]],
    [[-0.78, 0.62, -2.88, 0.09], [0.18, 0.82, -2.82, 0.10], [-0.28, 0.44, -2.96, 0.08], [0.62, 0.72, -2.70, 0.08]],
    [[-0.36, 0.76, -2.84, 0.10], [0.54, 0.48, -2.95, 0.09], [-0.82, 0.44, -2.86, 0.08], [0.06, 0.64, -2.92, 0.07]],
    [[-0.62, 0.70, -2.74, 0.08], [0.32, 0.78, -2.88, 0.09], [-0.14, 0.50, -2.95, 0.10], [0.80, 0.58, -2.80, 0.08]]
  ];
  for (let s = 0; s < sparkLayouts.length; s++) {
    const sGroup = new THREE.Group();
    sGroup.visible = false;
    scoopRig.add(sGroup);
    for (let k = 0; k < sparkLayouts[s].length; k++) {
      const [sx, sy, sz, sr] = sparkLayouts[s][k];
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(sr, 0),
        k % 2 === 0 ? tibBrightMat : tibCrystalMat
      );
      spark.position.set(sx, sy, sz);
      spark.rotation.set(s * 0.7 + k, k * 0.9, s * 0.4);
      sGroup.add(spark);
    }
    sparkFrames.push(sGroup);
  }

  // --- Wide Sloped Open-Top Rear Dump Hopper (+Z South) ---
  const hopperGroup = new THREE.Group();
  hull.add(hopperGroup);

  // Hopper basin floor (lined in darkSteel with steel wear ribs)
  const hopperFloor = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.18, 2.86), darkSteel);
  hopperFloor.position.set(0, 0.94, 1.30);
  hopperGroup.add(hopperFloor);

  for (const rx of [-0.66, 0, 0.66]) {
    const wearRib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 2.54), metal);
    wearRib.position.set(rx, 1.04, 1.32);
    hopperGroup.add(wearRib);
  }

  // Left & right flared sloped hopper side walls
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.84, 2.94), armorPrimary);
    sideWall.position.set(side * 1.24, 1.34, 1.30);
    sideWall.rotation.z = side * -0.22;
    hopperGroup.add(sideWall);

    // Inner dark liner on side wall
    const innerLiner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 2.74), darkSteel);
    innerLiner.position.set(side * 1.12, 1.34, 1.30);
    innerLiner.rotation.z = side * -0.22;
    hopperGroup.add(innerLiner);

    // Wide beveled top rim rail
    const topRim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 2.98), armorHighlight);
    topRim.position.set(side * 1.34, 1.72, 1.30);
    hopperGroup.add(topRim);

    // 4 heavy vertical structural ribs + bolted lower gusset brackets on outer hopper wall
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.16), armorMid);
      rib.position.set(side * 1.36, 1.32, 0.15 + r * 0.76);
      rib.rotation.z = side * -0.22;
      hopperGroup.add(rib);

      const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.24), darkSteel);
      gusset.position.set(side * 1.29, 0.98, 0.15 + r * 0.76);
      hopperGroup.add(gusset);
    }
  }

  // Front hopper bulkhead + iconic overhead cab-guard rock canopy
  const frontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.92, 0.24), armorPrimary);
  frontBulkhead.position.set(0, 1.40, -0.08);
  hopperGroup.add(frontBulkhead);

  const cabCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.14, 0.70), armorHighlight);
  cabCanopy.position.set(0, 1.94, -0.34);
  cabCanopy.rotation.x = 0.12;
  hopperGroup.add(cabCanopy);

  // Sloped rear dump chute / tailgate (low enough to expose cargo cleanly from South)
  const rearTailgate = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.56, 0.24), armorMid);
  rearTailgate.position.set(0, 1.24, 2.74);
  rearTailgate.rotation.x = 0.42;
  hopperGroup.add(rearTailgate);

  const tailgateLip = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.14, 0.22), armorHighlight);
  tailgateLip.position.set(0, 1.46, 2.84);
  hopperGroup.add(tailgateLip);

  // Rear heavy bumper & tail-lights
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.26, 0.30), darkSteel);
  rearBumper.position.set(0, 0.74, 2.74);
  hull.add(rearBumper);

  for (const side of [-1, 1]) {
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), tailLightMat);
    tailLamp.position.set(side * 0.96, 0.78, 2.89);
    hull.add(tailLamp);
  }

  // ==========================================================
  // CARGO LAYER (Cherenkovite Crystal Load seated inside Hopper)
  // ==========================================================
  const cargo = new THREE.Group();
  root.add(cargo);

  // Helper to build a sharp faceted hexagonal Cherenkovite crystal spire
  function createCrystalSpire(radius, height, mat, tiltX = 0, tiltZ = 0, yaw = 0) {
    const grp = new THREE.Group();
    const shaftH = height * 0.62;
    const tipH = height * 0.38;

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, shaftH, 6), mat);
    shaft.position.y = shaftH * 0.5;
    grp.add(shaft);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.82, tipH, 6), mat);
    tip.position.y = shaftH + tipH * 0.5;
    grp.add(tip);

    grp.rotation.set(tiltX, yaw, tiltZ);
    return grp;
  }

  // Helper to build angular faceted ore chunks (no round ball silhouette)
  function createOreChunk(sx, sy, sz, mat, rotY = 0) {
    const chunk = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mat);
    chunk.scale.set(sx, sy, sz);
    chunk.rotation.set(0.18, rotY, -0.14);
    return chunk;
  }

  const cargoStages = [];

  // Stage 0: Minimal starter crystal cluster (must be clearly visible & non-empty across all 32 dirs!)
  const stage0 = new THREE.Group();
  cargo.add(stage0);
  cargoStages.push(stage0);

  const bed0 = createOreChunk(1.05, 0.35, 1.15, tibBedMat, 0.4);
  bed0.position.set(0, 1.12, 1.38);
  stage0.add(bed0);

  const s0Specs = [
    [0.00, 1.12, 1.38, 0.16, 0.56, 0.10, 0.08, tibBrightMat],
    [-0.24, 1.10, 1.50, 0.13, 0.46, -0.16, 0.24, tibCrystalMat],
    [0.24, 1.10, 1.26, 0.13, 0.44, 0.18, -0.22, tibCrystalMat],
    [-0.14, 1.10, 1.14, 0.11, 0.38, -0.20, 0.12, tibCoreMat],
    [0.16, 1.10, 1.58, 0.12, 0.42, 0.18, -0.16, tibBrightMat]
  ];
  for (const [cx, cy, cz, cr, ch, tx, tz, mat] of s0Specs) {
    const sp = createCrystalSpire(cr, ch, mat, tx, tz);
    sp.position.set(cx, cy, cz);
    stage0.add(sp);
  }

  // Stage 1: Quarter-to-half fill crystal cluster
  const stage1 = new THREE.Group();
  cargo.add(stage1);
  cargoStages.push(stage1);

  for (const [ox, oy, oz, sx, sy, sz, ry] of [
    [-0.28, 1.16, 1.18, 0.95, 0.40, 1.05, 0.2],
    [0.26, 1.16, 1.56, 0.95, 0.42, 1.05, -0.3]
  ]) {
    const ch = createOreChunk(sx, sy, sz, tibBedMat, ry);
    ch.position.set(ox, oy, oz);
    stage1.add(ch);
  }

  const s1Specs = [
    [0.00, 1.18, 1.36, 0.19, 0.66, 0.06, -0.06, tibBrightMat],
    [-0.36, 1.16, 1.16, 0.16, 0.56, -0.18, 0.22, tibCrystalMat],
    [0.36, 1.16, 1.58, 0.16, 0.54, 0.20, -0.20, tibCrystalMat],
    [-0.30, 1.15, 1.68, 0.15, 0.50, 0.18, 0.24, tibCoreMat],
    [0.34, 1.15, 1.06, 0.15, 0.52, -0.18, -0.22, tibBrightMat],
    [0.02, 1.14, 0.90, 0.14, 0.46, -0.22, 0.08, tibCrystalMat],
    [-0.04, 1.14, 1.84, 0.14, 0.46, 0.24, -0.10, tibCrystalMat],
    [-0.56, 1.12, 1.40, 0.13, 0.42, 0.04, 0.30, tibCoreMat],
    [0.54, 1.12, 1.34, 0.13, 0.44, -0.06, -0.30, tibCrystalMat]
  ];
  for (const [cx, cy, cz, cr, ch, tx, tz, mat] of s1Specs) {
    const sp = createCrystalSpire(cr, ch, mat, tx, tz);
    sp.position.set(cx, cy, cz);
    stage1.add(sp);
  }

  // Stage 2: Three-quarter fill dense Cherenkovite formation
  const stage2 = new THREE.Group();
  cargo.add(stage2);
  cargoStages.push(stage2);

  for (const [ox, oy, oz, sx, sy, sz, ry, mat] of [
    [-0.34, 1.22, 1.06, 1.05, 0.48, 1.15, 0.15, tibBedMat],
    [0.34, 1.22, 1.12, 1.05, 0.48, 1.15, -0.25, tibBedMat],
    [-0.30, 1.22, 1.72, 1.02, 0.46, 1.10, 0.45, tibBedMat],
    [0.30, 1.22, 1.74, 1.02, 0.46, 1.10, -0.35, tibBedMat],
    [0.00, 1.34, 1.38, 1.15, 0.52, 1.45, 0.10, tibCoreMat]
  ]) {
    const ch = createOreChunk(sx, sy, sz, mat, ry);
    ch.position.set(ox, oy, oz);
    stage2.add(ch);
  }

  const s2Specs = [
    [0.00, 1.32, 1.36, 0.22, 0.76, 0.06, 0.04, tibBrightMat],
    [-0.44, 1.26, 1.02, 0.17, 0.62, -0.18, 0.24, tibCrystalMat],
    [0.44, 1.26, 1.66, 0.17, 0.62, 0.20, -0.22, tibBrightMat],
    [-0.48, 1.24, 1.72, 0.16, 0.56, 0.22, 0.24, tibCrystalMat],
    [0.46, 1.24, 0.98, 0.16, 0.56, -0.20, -0.22, tibCoreMat],
    [0.04, 1.24, 0.78, 0.16, 0.52, -0.22, 0.10, tibCrystalMat],
    [-0.04, 1.22, 1.98, 0.16, 0.52, 0.26, -0.08, tibBrightMat],
    [-0.72, 1.18, 1.36, 0.15, 0.50, 0.06, 0.30, tibCrystalMat],
    [0.72, 1.18, 1.38, 0.15, 0.50, -0.06, -0.30, tibCoreMat],
    [-0.24, 1.30, 1.44, 0.17, 0.66, 0.12, 0.16, tibBrightMat],
    [0.26, 1.30, 1.26, 0.17, 0.64, -0.12, -0.16, tibCrystalMat]
  ];
  for (const [cx, cy, cz, cr, ch, tx, tz, mat] of s2Specs) {
    const sp = createCrystalSpire(cr, ch, mat, tx, tz);
    sp.position.set(cx, cy, cz);
    stage2.add(sp);
  }

  // Stage 3: Full / overflowing angular Cherenkovite crystal mound (kept clear of cab canopy)
  const stage3 = new THREE.Group();
  cargo.add(stage3);
  cargoStages.push(stage3);

  for (const [ox, oy, oz, sx, sy, sz, ry, mat] of [
    [-0.42, 1.26, 1.02, 1.12, 0.54, 1.18, 0.20, tibBedMat],
    [0.42, 1.26, 1.04, 1.12, 0.54, 1.18, -0.22, tibBedMat],
    [-0.40, 1.26, 1.82, 1.10, 0.52, 1.16, 0.42, tibBedMat],
    [0.40, 1.26, 1.84, 1.10, 0.52, 1.16, -0.38, tibBedMat],
    [-0.28, 1.40, 1.24, 1.05, 0.58, 1.24, 0.30, tibCoreMat],
    [0.28, 1.40, 1.62, 1.05, 0.58, 1.24, -0.28, tibCoreMat],
    [0.00, 1.48, 1.42, 1.00, 0.62, 1.20, 0.08, tibCrystalMat]
  ]) {
    const ch = createOreChunk(sx, sy, sz, mat, ry);
    ch.position.set(ox, oy, oz);
    stage3.add(ch);
  }

  const s3Specs = [
    // Tall central crystal cluster
    [0.00, 1.48, 1.42, 0.24, 0.88, 0.04, -0.05, tibBrightMat],
    [-0.28, 1.44, 1.20, 0.19, 0.78, -0.14, 0.16, tibCrystalMat],
    [0.28, 1.44, 1.62, 0.19, 0.76, 0.16, -0.14, tibBrightMat],
    [-0.24, 1.42, 1.72, 0.18, 0.72, 0.20, 0.14, tibCrystalMat],
    [0.26, 1.42, 1.12, 0.18, 0.72, -0.16, -0.16, tibBrightMat],
    // Peripheral angular spires aligned within hopper walls (z >= 0.72 avoids overlapping cab canopy)
    [-0.62, 1.34, 0.96, 0.17, 0.62, -0.18, 0.26, tibCrystalMat],
    [0.62, 1.34, 1.86, 0.17, 0.62, 0.24, -0.24, tibCrystalMat],
    [-0.62, 1.32, 1.88, 0.16, 0.60, 0.24, 0.26, tibCoreMat],
    [0.62, 1.32, 0.94, 0.17, 0.62, -0.18, -0.26, tibBrightMat],
    [0.00, 1.34, 0.76, 0.17, 0.56, -0.20, 0.04, tibCrystalMat],
    [0.02, 1.32, 2.14, 0.18, 0.60, 0.28, -0.06, tibBrightMat],
    [-0.84, 1.28, 1.42, 0.16, 0.54, 0.02, 0.34, tibCrystalMat],
    [0.84, 1.28, 1.40, 0.16, 0.54, -0.02, -0.34, tibBrightMat],
    [-0.44, 1.30, 2.10, 0.15, 0.50, 0.28, 0.20, tibCoreMat],
    [0.44, 1.30, 0.74, 0.15, 0.48, -0.18, -0.20, tibCrystalMat]
  ];
  for (const [cx, cy, cz, cr, ch, tx, tz, mat] of s3Specs) {
    const sp = createCrystalSpire(cr, ch, mat, tx, tz);
    sp.position.set(cx, cy, cz);
    stage3.add(sp);
  }

  return {
    root,
    layers: { hull, cargo },
    markers: {
      muzzles: [new THREE.Vector3(0, 0.46, -2.92)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        // Tire tread phase alternates on odd cols (move frame 1, harvest frames 3 & 5)
        const mat = colIdx % 2 === 1 ? treadMatB : treadMatA;
        for (const m of tireMeshes) m.material = mat;
        for (const wg of wheelHubGroups) {
          wg.rotation.x = (colIdx % 2) * 0.42;
        }

        const isHarvest = colIdx >= 2;
        if (isHarvest) {
          const hStep = colIdx - 2; // 0..3
          // Rotary scoop drum spins 90 degrees per frame
          drumPivot.rotation.x = hStep * (Math.PI / 2);
          // Side intake jaws oscillate in/out
          const jawSwing = Math.sin((hStep / 4) * Math.PI * 2) * 0.18;
          leftJaw.rotation.y = jawSwing;
          rightJaw.rotation.y = -jawSwing;
          // Green Cherenkovite dust sparks around scoop
          for (let i = 0; i < sparkFrames.length; i++) {
            sparkFrames[i].visible = (i === hStep);
          }
        } else {
          drumPivot.rotation.x = 0;
          leftJaw.rotation.y = 0;
          rightJaw.rotation.y = 0;
          for (const sg of sparkFrames) sg.visible = false;
        }
      } else if (layerName === "cargo") {
        const stageIdx = Math.max(0, Math.min(cargoStages.length - 1, colIdx));
        for (let i = 0; i < cargoStages.length; i++) {
          cargoStages[i].visible = (i === stageIdx);
        }
      }
    }
  };
}
