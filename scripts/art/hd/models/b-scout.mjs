/**
 * Nod Buggy (Fast desert assault dune buggy with exposed roll cage & pintle MG)
 * Spec: specs/units/nod-buggy.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;

  // Faction materials (Nod obsidian, crimson, brushed silver, glowing red optics)
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, {
    seed: 71,
    seamCount: 3,
    rivetDensity: 0.9
  });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, {
    seed: 72,
    seamCount: 3,
    rivetDensity: 0.6
  });
  const armorMid = materials.createArmorMaterial(pal.armorMid, {
    seed: 73,
    seamCount: 3,
    rivetDensity: 0.8
  });
  const armorShadow = materials.createArmorMaterial(pal.armorShadow, {
    seed: 74,
    seamCount: 2,
    rivetDensity: 0.4
  });

  const crimsonPrimary = materials.createArmorMaterial(pal.crimsonPrimary, {
    seed: 75,
    seamCount: 2,
    rivetDensity: 0.4,
    wear: 0.5,
    roughness: 0.46,
    metalness: 0.22
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, {
    seed: 76,
    seamCount: 2,
    rivetDensity: 0.2,
    wear: 0.4,
    roughness: 0.42,
    metalness: 0.20
  });
  const crimsonShadow = materials.createArmorMaterial(pal.crimsonShadow, {
    seed: 77,
    seamCount: 2,
    rivetDensity: 0.3
  });

  const metal = materials.createMetalMaterial(pal.metal, {
    seed: 78,
    roughness: 0.34,
    metalness: 0.72
  });
  const gunmetal = materials.createMetalMaterial("#646B75", {
    seed: 79,
    roughness: 0.38,
    metalness: 0.66
  });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, {
    seed: 80,
    roughness: 0.56,
    metalness: 0.46
  });

  const opticGlow = materials.createEmissiveMaterial(pal.accent, 1.85);
  const headlightMat = materials.createEmissiveMaterial("#FFE8B0", 1.35);
  const tailLightMat = materials.createEmissiveMaterial(pal.accent, 1.25);

  // Tire tread materials with 90-deg UV rotation so knobby lugs wrap around wheel circumference
  function makeWheelTreadMat(phaseOffset) {
    const mat = materials.createTreadMaterial(phaseOffset, "#252930");
    for (const tex of [mat.map, mat.bumpMap]) {
      if (!tex) continue;
      tex.center.set(0.5, 0.5);
      tex.rotation = Math.PI / 2;
      tex.repeat.set(1, 2);
      tex.needsUpdate = true;
    }
    return mat;
  }

  const treadMatA = makeWheelTreadMat(0.0);
  const treadMatB = makeWheelTreadMat(0.5);

  const root = new THREE.Group();

  // Helper to place a cylindrical tubular steel bar between two 3D points
  const UP_VEC = new THREE.Vector3(0, 1, 0);
  function addTube(parent, p1, p2, radius, mat, radialSegs = 8) {
    const start = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const end = new THREE.Vector3(p2[0], p2[1], p2[2]);
    const delta = end.clone().sub(start);
    const len = delta.length();
    if (len < 0.001) return null;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, radialSegs),
      mat
    );
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP_VEC, delta.normalize());
    parent.add(mesh);
    return mesh;
  }

  // ==========================
  // HULL LAYER
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Inner group for subtle drive bounce without affecting hull.rotation
  const buggyGroup = new THREE.Group();
  hull.add(buggyGroup);

  // 1. FOUR WIDE OFF-ROAD KNOBBY TIRES + EXPOSED SUSPENSION ARMS
  const tireMeshes = [];

  function buildOffroadWheel(xPos, zPos, radius, width, isRear) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(xPos, radius, zPos);

    // Main knobby tire carcass
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 18),
      treadMatA
    );
    tire.rotation.z = Math.PI / 2;
    wheelGroup.add(tire);
    tireMeshes.push(tire);

    // Chamfered sidewall shoulders for bold silhouette
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.87, radius * 0.96, 0.055, 16),
        darkSteel
      );
      shoulder.rotation.z = Math.PI / 2;
      shoulder.position.x = side * (width * 0.5 + 0.008);
      wheelGroup.add(shoulder);
    }

    // Crimson beadlock rim + brushed silver wheel hub
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.045, 14),
      crimsonShadow
    );
    rim.rotation.z = Math.PI / 2;
    wheelGroup.add(rim);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.40, radius * 0.40, width + 0.08, 12),
      metal
    );
    hub.rotation.z = Math.PI / 2;
    wheelGroup.add(hub);

    const axleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, width + 0.12, 8),
      darkSteel
    );
    axleCap.rotation.z = Math.PI / 2;
    wheelGroup.add(axleCap);

    buggyGroup.add(wheelGroup);

    // Exposed suspension A-arms & angled crimson coilover shock struts
    const sx = Math.sign(xPos);
    const innerX = sx * 0.36;
    const outerX = sx * (Math.abs(xPos) - width * 0.36);

    addTube(
      buggyGroup,
      [innerX, 0.34, zPos - 0.14],
      [outerX, radius - 0.04, zPos],
      0.042,
      metal
    );
    addTube(
      buggyGroup,
      [innerX, 0.34, zPos + 0.14],
      [outerX, radius - 0.04, zPos],
      0.042,
      metal
    );
    // Upper control link
    addTube(
      buggyGroup,
      [innerX, 0.54, zPos],
      [outerX, radius + 0.08, zPos],
      0.036,
      darkSteel
    );
    // Angled crimson coilover shock
    addTube(
      buggyGroup,
      [sx * 0.44, isRear ? 0.88 : 0.80, zPos + (isRear ? -0.06 : 0.05)],
      [outerX - sx * 0.06, radius + 0.04, zPos],
      0.052,
      crimsonPrimary
    );
  }

  // Front wheels (slightly narrower & nimble)
  buildOffroadWheel(-0.84, -1.20, 0.39, 0.34, false);
  buildOffroadWheel(0.84, -1.20, 0.39, 0.34, false);
  // Rear drive wheels (wider, muscular off-road stance)
  buildOffroadWheel(-0.88, 1.16, 0.45, 0.42, true);
  buildOffroadWheel(0.88, 1.16, 0.45, 0.42, true);

  // 2. LOWER TUBULAR CHASSIS, SKID PLATE & SIDE ROCKER SILLS
  const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 2.74), armorShadow);
  bellyPan.position.set(0, 0.29, -0.02);
  buggyGroup.add(bellyPan);

  const frontSkid = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.58), metal);
  frontSkid.position.set(0, 0.36, -1.48);
  frontSkid.rotation.x = 0.46;
  buggyGroup.add(frontSkid);

  // Cabin floor tub
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 1.38), armorMid);
  cabinFloor.position.set(0, 0.42, 0.02);
  buggyGroup.add(cabinFloor);

  // Armored side rocker sills + crimson accent stripe
  for (const side of [-1, 1]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 1.48), armorPrimary);
    sill.position.set(side * 0.56, 0.50, 0.02);
    buggyGroup.add(sill);

    const sillStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 1.30), crimsonPrimary);
    sillStripe.position.set(side * 0.65, 0.52, 0.02);
    buggyGroup.add(sillStripe);
  }

  // 3. SLOPED OBSIDIAN & NOD CRIMSON FRONT HOOD, FENDERS & BULL-BAR
  // Main sloped hood wedge
  const hoodCore = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 1.18), armorPrimary);
  hoodCore.position.set(0, 0.64, -1.04);
  hoodCore.rotation.x = 0.28;
  buggyGroup.add(hoodCore);

  // Central raised Nod crimson hood cowl & bright highlight crest
  const hoodCrimson = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 1.06), crimsonPrimary);
  hoodCrimson.position.set(0, 0.77, -1.02);
  hoodCrimson.rotation.x = 0.28;
  buggyGroup.add(hoodCrimson);

  const hoodCrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.88), crimsonHighlight);
  hoodCrest.position.set(0, 0.83, -1.04);
  hoodCrest.rotation.x = 0.28;
  buggyGroup.add(hoodCrest);

  // Forward armored nose grille & glowing red Nod optic slit
  const noseBeak = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.18, 0.30), armorMid);
  noseBeak.position.set(0, 0.52, -1.58);
  noseBeak.rotation.x = 0.22;
  buggyGroup.add(noseBeak);

  const noseOptic = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.08), opticGlow);
  noseOptic.position.set(0, 0.62, -1.62);
  buggyGroup.add(noseOptic);

  // High-clearance angular front & rear mudguard fenders (keep tires exposed!)
  for (const side of [-1, 1]) {
    // Front fender flare
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.66), armorPrimary);
    frontFender.position.set(side * 0.76, 0.85, -1.16);
    frontFender.rotation.x = 0.14;
    buggyGroup.add(frontFender);

    const frontFenderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.42), crimsonPrimary);
    frontFenderTrim.position.set(side * 0.74, 0.88, -1.14);
    frontFenderTrim.rotation.x = 0.14;
    buggyGroup.add(frontFenderTrim);

    // Rear fender flare
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.76), armorPrimary);
    rearFender.position.set(side * 0.82, 0.97, 1.12);
    rearFender.rotation.x = -0.14;
    buggyGroup.add(rearFender);

    const rearFenderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.50), crimsonPrimary);
    rearFenderTrim.position.set(side * 0.80, 1.00, 1.12);
    rearFenderTrim.rotation.x = -0.14;
    buggyGroup.add(rearFenderTrim);

    // Front headlights mounted behind bull-bar
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.10), headlightMat);
    lamp.position.set(side * 0.34, 0.60, -1.66);
    buggyGroup.add(lamp);
  }

  // Brushed-silver tubular front bull-bar bumper
  addTube(buggyGroup, [-0.52, 0.46, -1.78], [0.52, 0.46, -1.78], 0.042, metal);
  addTube(buggyGroup, [-0.36, 0.68, -1.76], [0.36, 0.68, -1.76], 0.036, metal);
  for (const side of [-1, 1]) {
    addTube(buggyGroup, [side * 0.52, 0.46, -1.78], [side * 0.36, 0.68, -1.76], 0.036, metal);
    addTube(buggyGroup, [side * 0.46, 0.44, -1.76], [side * 0.42, 0.50, -1.48], 0.038, darkSteel);
  }

  // 4. OPEN-CABIN BUCKET SEAT, STEERING CONSOLE & NOD DRIVER WITH RED VISOR
  // Dashboard cowl & steering wheel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.22, 0.24), armorMid);
  dash.position.set(0, 0.72, -0.50);
  buggyGroup.add(dash);

  const steerColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.30, 8), darkSteel);
  steerColumn.rotation.x = -0.78;
  steerColumn.position.set(-0.18, 0.80, -0.38);
  buggyGroup.add(steerColumn);

  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12), darkSteel);
  steerWheel.rotation.x = 0.65;
  steerWheel.position.set(-0.18, 0.88, -0.28);
  buggyGroup.add(steerWheel);

  // Driver armored bucket seat
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.50, 0.14), armorShadow);
  seatBack.position.set(-0.14, 0.78, 0.26);
  seatBack.rotation.x = -0.18;
  buggyGroup.add(seatBack);

  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), armorShadow);
  seatCushion.position.set(-0.14, 0.52, 0.06);
  buggyGroup.add(seatCushion);

  // Driver torso, shoulders & hands on wheel
  const driverTorso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.24), armorPrimary);
  driverTorso.position.set(-0.14, 0.78, 0.12);
  driverTorso.rotation.x = 0.16;
  buggyGroup.add(driverTorso);

  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.20), crimsonPrimary);
    pauldron.position.set(-0.14 + side * 0.21, 0.92, 0.10);
    buggyGroup.add(pauldron);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.34), armorMid);
    arm.position.set(-0.16 + side * 0.16, 0.88, -0.10);
    arm.rotation.y = side * 0.24;
    buggyGroup.add(arm);
  }

  // Driver helmet & bright glowing red visor (#FF3322) — clearly visible through front A-pillars
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(-0.14, 1.08, -0.02);
  buggyGroup.add(helmetGroup);

  const helmetBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.30), armorHighlight);
  helmetGroup.add(helmetBase);

  const helmetDome = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), armorPrimary);
  helmetDome.scale.set(0.95, 0.85, 1.05);
  helmetDome.position.set(0, 0.05, 0);
  helmetGroup.add(helmetDome);

  const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.28), crimsonHighlight);
  helmetCrest.position.set(0, 0.14, 0);
  helmetGroup.add(helmetCrest);

  // Wrap-around glowing crimson visor for clear 360-degree readability inside roll cage
  const driverVisorFront = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.09, 0.09), opticGlow);
  driverVisorFront.position.set(0, -0.01, -0.14);
  helmetGroup.add(driverVisorFront);

  const driverVisorSides = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.08, 0.19), opticGlow);
  driverVisorSides.position.set(0, -0.01, -0.05);
  helmetGroup.add(driverVisorSides);

  // Passenger-side comms/ammo rack inside open cabin
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.28, 0.40), armorMid);
  ammoBox.position.set(0.26, 0.62, 0.04);
  buggyGroup.add(ammoBox);

  const ammoStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.34), crimsonPrimary);
  ammoStripe.position.set(0.26, 0.77, 0.04);
  buggyGroup.add(ammoStripe);

  // 5. EXPOSED BRUSHED-SILVER (#9EA4AE) TUBULAR STEEL ROLL CAGE
  const cageRadius = 0.044;
  for (const side of [-1, 1]) {
    const sx = side * 0.53;
    const roofX = side * 0.44;

    // A-pillar from hood cowl up to roof front corner
    addTube(buggyGroup, [sx, 0.72, -0.56], [roofX, 1.34, -0.26], cageRadius, metal);
    // B-pillar behind seats up to roof rear corner
    addTube(buggyGroup, [sx, 0.56, 0.48], [roofX, 1.34, 0.46], cageRadius, metal);
    // Roof side rail
    addTube(buggyGroup, [roofX, 1.34, -0.26], [roofX, 1.34, 0.46], cageRadius, metal);
    // Lower side intrusion bar
    addTube(buggyGroup, [sx, 0.60, -0.52], [sx, 0.56, 0.48], cageRadius * 0.9, metal);
    // Rear engine bay diagonal down-brace (C-pillar)
    addTube(buggyGroup, [roofX, 1.34, 0.46], [side * 0.48, 0.78, 1.48], cageRadius, metal);
    // Rear frame rail around engine
    addTube(buggyGroup, [sx, 0.56, 0.48], [side * 0.48, 0.78, 1.48], cageRadius * 0.9, metal);
  }

  // Roof crossbars + central pintle turret mounting plate (shifted slightly aft so driver visor reads clearly)
  addTube(buggyGroup, [-0.44, 1.34, -0.26], [0.44, 1.34, -0.26], cageRadius, metal);
  addTube(buggyGroup, [-0.44, 1.34, 0.46], [0.44, 1.34, 0.46], cageRadius, metal);
  addTube(buggyGroup, [-0.44, 1.34, 0.18], [0.44, 1.34, 0.18], cageRadius, metal);

  const roofMountPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.48), darkSteel);
  roofMountPlate.position.set(0, 1.35, 0.18);
  buggyGroup.add(roofMountPlate);

  const turretRingCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.25, 0.07, 14),
    metal
  );
  turretRingCollar.position.set(0, 1.39, 0.18);
  buggyGroup.add(turretRingCollar);

  // Rear whip antenna on right C-pillar
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.95, 6), metal);
  antenna.position.set(0.46, 1.28, 1.32);
  antenna.rotation.x = -0.14;
  buggyGroup.add(antenna);

  // 6. REAR EXPOSED ENGINE BLOCK, FUEL CELL & TWIN EXHAUSTS (+Z South)
  const engineCradle = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 1.06), armorDarkFallback(armorShadow));
  engineCradle.position.set(0, 0.48, 0.98);
  buggyGroup.add(engineCradle);

  function armorDarkFallback(mat) {
    return mat;
  }

  // Main exposed V-engine block + brushed silver cylinder heads & intake blower
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.36, 0.72), darkSteel);
  engineBlock.position.set(0, 0.74, 0.94);
  buggyGroup.add(engineBlock);

  for (const side of [-1, 1]) {
    const cylHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.58), metal);
    cylHead.position.set(side * 0.26, 0.86, 0.94);
    cylHead.rotation.z = side * -0.34;
    buggyGroup.add(cylHead);
  }

  // Supercharger / intake scoop on top of engine
  const intakeScoop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.38), armorHighlight);
  intakeScoop.position.set(0, 1.00, 0.88);
  buggyGroup.add(intakeScoop);

  const intakeVent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.10), crimsonPrimary);
  intakeVent.position.set(0, 1.01, 0.68);
  buggyGroup.add(intakeVent);

  // Rear radiator grille & crimson fuel cell bumper bar
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.14), darkSteel);
  radiator.position.set(0, 0.74, 1.44);
  buggyGroup.add(radiator);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.14, 0.16), armorPrimary);
  rearBumper.position.set(0, 0.56, 1.56);
  buggyGroup.add(rearBumper);

  const rearCrimsonBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.08), crimsonPrimary);
  rearCrimsonBar.position.set(0, 0.58, 1.65);
  buggyGroup.add(rearCrimsonBar);

  // Twin swept-up brushed-silver exhaust pipes + tail lights
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.64, 8), metal);
    pipe.rotation.x = Math.PI / 2 - 0.32;
    pipe.position.set(side * 0.32, 0.96, 1.38);
    buggyGroup.add(pipe);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.10, 8), darkSteel);
    tip.rotation.x = Math.PI / 2 - 0.32;
    tip.position.set(side * 0.32, 1.06, 1.68);
    buggyGroup.add(tip);

    const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), tailLightMat);
    tailLight.position.set(side * 0.36, 0.66, 1.58);
    buggyGroup.add(tailLight);
  }

  // ==========================
  // TURRET LAYER (centered at its own pivot (0, 0, 0))
  // Mounted on roof roll-cage ring at (0, 1.40, 0.18)
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Pintle swivel base ring, post & U-cradle
  const swivelBase = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.07, 12), armorHighlight);
  swivelBase.position.set(0, 0.035, 0);
  turret.add(swivelBase);

  const pintlePost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 10), metal);
  pintlePost.position.set(0, 0.12, 0);
  turret.add(pintlePost);

  const swivelYoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.26), metal);
  swivelYoke.position.set(0, 0.22, 0);
  turret.add(swivelYoke);

  // Angled armored pintle gun shield (high-contrast obsidian + crimson chevron so turret pops 360 deg)
  const gunShieldCenter = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.09), armorHighlight);
  gunShieldCenter.position.set(0, 0.30, -0.25);
  gunShieldCenter.rotation.x = 0.22;
  turret.add(gunShieldCenter);

  const gunShieldInner = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.28, 0.10), armorPrimary);
  gunShieldInner.position.set(0, 0.28, -0.26);
  gunShieldInner.rotation.x = 0.22;
  turret.add(gunShieldInner);

  const gunShieldTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.10), crimsonHighlight);
  gunShieldTopTrim.position.set(0, 0.46, -0.21);
  gunShieldTopTrim.rotation.x = 0.22;
  turret.add(gunShieldTopTrim);

  for (const side of [-1, 1]) {
    const shieldWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.09), armorMid);
    shieldWing.position.set(side * 0.37, 0.29, -0.18);
    shieldWing.rotation.y = side * -0.56;
    shieldWing.rotation.x = 0.18;
    turret.add(shieldWing);

    const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.10), crimsonPrimary);
    wingTrim.position.set(side * 0.37, 0.44, -0.15);
    wingTrim.rotation.y = side * -0.56;
    wingTrim.rotation.x = 0.18;
    turret.add(wingTrim);
  }

  // Recoiling Light Machine Gun assembly
  const gunGroup = new THREE.Group();
  turret.add(gunGroup);

  // MG receiver housing
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.60), darkSteel);
  receiver.position.set(0, 0.30, -0.10);
  gunGroup.add(receiver);

  // Top optic/iron sight rail
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 0.44), metal);
  topRail.position.set(0, 0.42, -0.12);
  gunGroup.add(topRail);

  // Rear spade grips
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6), metal);
    grip.position.set(side * 0.08, 0.29, 0.24);
    grip.rotation.x = 0.28;
    gunGroup.add(grip);
  }

  // Side-mounted circular ammo drum (bright crimson body + brushed silver hub)
  const ammoDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 14), crimsonHighlight);
  ammoDrum.rotation.z = Math.PI / 2;
  ammoDrum.position.set(-0.20, 0.28, -0.06);
  gunGroup.add(ammoDrum);

  const ammoDrumHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 10), metal);
  ammoDrumHub.rotation.z = Math.PI / 2;
  ammoDrumHub.position.set(-0.20, 0.28, -0.06);
  gunGroup.add(ammoDrumHub);

  // Perforated barrel shroud + heavy MG barrel + flash suppressor
  const barrelShroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.078, 0.38, 10),
    metal
  );
  barrelShroud.rotation.x = Math.PI / 2;
  barrelShroud.position.set(0, 0.30, -0.54);
  gunGroup.add(barrelShroud);

  const mgBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.052, 0.66, 10),
    gunmetal
  );
  mgBarrel.rotation.x = Math.PI / 2;
  mgBarrel.position.set(0, 0.30, -0.88);
  gunGroup.add(mgBarrel);

  const muzzleBrake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.060, 0.052, 0.14, 10),
    metal
  );
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.30, -1.22);
  gunGroup.add(muzzleBrake);

  // Muzzle Flash Spark on turret col 1 (no separate fx layer in spec)
  const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.4);
  const flashMidMat = materials.createEmissiveMaterial("#FF9A28", 2.0);
  const flashOuterMat = materials.createEmissiveMaterial("#FF5514", 1.8);

  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.set(0, 0.30, -1.31);
  muzzleFlashGroup.visible = false;
  turret.add(muzzleFlashGroup);

  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 8), flashOuterMat);
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.set(0, 0, -0.26);
  muzzleFlashGroup.add(flashCone);

  const flashInner = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.36, 8), flashMidMat);
  flashInner.rotation.x = -Math.PI / 2;
  flashInner.position.set(0, 0, -0.15);
  muzzleFlashGroup.add(flashInner);

  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), flashCoreMat);
  muzzleFlashGroup.add(flashCore);

  // Cross-star spark fins for crisp 1x readability
  const sparkH = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.055, 0.10), flashMidMat);
  sparkH.position.set(0, 0, -0.05);
  muzzleFlashGroup.add(sparkH);

  const sparkV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.40, 0.10), flashMidMat);
  sparkV.position.set(0, 0, -0.05);
  muzzleFlashGroup.add(sparkV);

  return {
    root,
    layers: { hull, turret },
    markers: {
      turretPivot: new THREE.Vector3(0, 1.40, 0.18),
      muzzles: [new THREE.Vector3(0, 0.30, -1.29)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const tireMat = colIdx % 2 === 1 ? treadMatB : treadMatA;
        for (const m of tireMeshes) m.material = tireMat;
        // Subtle off-road suspension bounce on move frame 1
        buggyGroup.position.y = colIdx % 2 === 1 ? 0.025 : 0;
      } else if (layerName === "turret") {
        const isFire = colIdx === 1;
        // Crisp MG recoil backwards along +Z + muzzle flash spark on col 1
        gunGroup.position.z = isFire ? 0.18 : 0;
        muzzleFlashGroup.visible = isFire;
      }
    }
  };
}
