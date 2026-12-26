/**
 * Nod Recon Bike
 * Spec: specs/units/nod-recon-bike.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;

  // Faction materials (Nod obsidian, crimson, brushed silver, glowing red optics)
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 3, rivetDensity: 0.9 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.6 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 3, rivetDensity: 0.8 });
  const armorShadow = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 2, rivetDensity: 0.4 });

  const crimsonPrimary = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 51, seamCount: 3, rivetDensity: 0.7, roughness: 0.48 });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, { seed: 52, seamCount: 2, rivetDensity: 0.4, roughness: 0.44 });
  const crimsonShadow = materials.createArmorMaterial(pal.crimsonShadow, { seed: 53, seamCount: 2, rivetDensity: 0.4 });

  const metal = materials.createMetalMaterial(pal.metal, { seed: 61, roughness: 0.34, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 62, roughness: 0.55, metalness: 0.48 });

  const visorGlow = materials.createEmissiveMaterial(pal.accent, 1.9);
  const headlightMat = materials.createEmissiveMaterial("#FFE8B0", 1.5);
  const tailLightMat = materials.createEmissiveMaterial(pal.accent, 1.2);

  // Tire tread materials with 90-deg UV rotation so tread bars wrap around wheel circumference
  function makeWheelTreadMat(phaseOffset) {
    const mat = materials.createTreadMaterial(phaseOffset, "#2D323A");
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
  const hull = new THREE.Group();
  root.add(hull);

  // Inner animated group so hull.rotation (direction facing) stays untouched
  const bikeGroup = new THREE.Group();
  hull.add(bikeGroup);

  const tireMeshes = [];

  // Helper to build a rugged knobby wheel centered at (0, radius, zPos)
  function buildWheel(radius, width, zPos) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, radius, zPos);

    // Main tire carcass
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 18),
      treadMatA
    );
    tire.rotation.z = Math.PI / 2;
    wheelGroup.add(tire);
    tireMeshes.push(tire);

    // Subtle chamfered tire shoulders for silhouette depth
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.88, radius * 0.96, 0.06, 16),
        darkSteel
      );
      shoulder.rotation.z = Math.PI / 2;
      shoulder.position.x = side * (width * 0.5 + 0.01);
      wheelGroup.add(shoulder);
    }

    // Crimson rim ring & brushed silver hub
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.60, radius * 0.60, width + 0.05, 14),
      crimsonShadow
    );
    rim.rotation.z = Math.PI / 2;
    wheelGroup.add(rim);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width + 0.09, 12),
      metal
    );
    hub.rotation.z = Math.PI / 2;
    wheelGroup.add(hub);

    const axleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, width + 0.14, 8),
      darkSteel
    );
    axleCap.rotation.z = Math.PI / 2;
    wheelGroup.add(axleCap);

    bikeGroup.add(wheelGroup);
    return wheelGroup;
  }

  // ==========================
  // 1. FRONT & REAR TIRES
  // ==========================
  buildWheel(0.42, 0.36, -1.16); // Front knobby tire
  buildWheel(0.45, 0.46, 1.10);  // Wide rear drive tire

  // ==========================
  // 2. SUSPENSION FORKS, SWINGARM & EXHAUSTS
  // ==========================
  // Twin brushed silver front telescopic forks
  for (const side of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.96, 8), metal);
    fork.position.set(side * 0.24, 0.74, -0.96);
    fork.rotation.x = 0.42;
    bikeGroup.add(fork);

    const forkBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.34, 8), darkSteel);
    forkBoot.position.set(side * 0.24, 0.54, -1.08);
    forkBoot.rotation.x = 0.42;
    bikeGroup.add(forkBoot);
  }

  // Front mudguard / fender over front tire
  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.08, 0.48), armorPrimary);
  frontFender.position.set(0, 0.87, -1.18);
  frontFender.rotation.x = 0.22;
  bikeGroup.add(frontFender);

  // Rear swingarm struts & angled coil shocks
  for (const side of [-1, 1]) {
    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.98), metal);
    swingarm.position.set(side * 0.29, 0.44, 0.66);
    bikeGroup.add(swingarm);

    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.52, 8), crimsonPrimary);
    shock.position.set(side * 0.27, 0.68, 0.76);
    shock.rotation.x = -0.62;
    bikeGroup.add(shock);
  }

  // Twin swept brushed-silver exhaust pipes with glowing inner tips on fire
  const exhaustGlowMeshes = [];
  for (const side of [-1, 1]) {
    const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.62, 8), darkSteel);
    headerPipe.rotation.x = Math.PI / 2 - 0.14;
    headerPipe.position.set(side * 0.30, 0.36, 0.28);
    bikeGroup.add(headerPipe);

    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.82, 10), metal);
    muffler.rotation.x = Math.PI / 2 - 0.22;
    muffler.position.set(side * 0.33, 0.52, 0.98);
    bikeGroup.add(muffler);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), darkSteel);
    tip.rotation.x = Math.PI / 2 - 0.22;
    tip.position.set(side * 0.33, 0.61, 1.38);
    bikeGroup.add(tip);

    const exhaustGlow = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.32, 8),
      materials.createEmissiveMaterial("#FF6618", 1.8)
    );
    exhaustGlow.rotation.x = Math.PI / 2 - 0.22;
    exhaustGlow.position.set(side * 0.33, 0.64, 1.54);
    exhaustGlow.visible = false;
    bikeGroup.add(exhaustGlow);
    exhaustGlowMeshes.push(exhaustGlow);
  }

  // ==========================
  // 3. CHASSIS, ENGINE & NOD CRIMSON/OBSIDIAN FAIRING
  // ==========================
  // Lower skid plate / armored belly pan
  const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 1.44), armorShadow);
  bellyPan.position.set(0, 0.28, -0.02);
  bikeGroup.add(bellyPan);

  // Exposed armored engine block + silver cooling fins
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.88), armorMid);
  engineBlock.position.set(0, 0.54, 0.06);
  bikeGroup.add(engineBlock);

  for (const side of [-1, 1]) {
    const crankCover = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), metal);
    crankCover.rotation.z = Math.PI / 2;
    crankCover.position.set(side * 0.30, 0.46, 0.06);
    bikeGroup.add(crankCover);
  }

  // Central spine frame & sculpted fuel tank (crimson top, obsidian flanks)
  const tankCore = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.86), armorPrimary);
  tankCore.position.set(0, 0.90, -0.32);
  bikeGroup.add(tankCore);

  const tankCrimson = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.78), crimsonPrimary);
  tankCrimson.position.set(0, 1.07, -0.34);
  bikeGroup.add(tankCrimson);

  // Angular Nod Front Fairing (wedge nose + crimson hood + obsidian side cowls)
  const noseWedge = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.78), crimsonPrimary);
  noseWedge.position.set(0, 0.92, -0.98);
  noseWedge.rotation.x = 0.34;
  bikeGroup.add(noseWedge);

  const noseCrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.68), crimsonHighlight);
  noseCrest.position.set(0, 1.04, -0.96);
  noseCrest.rotation.x = 0.34;
  bikeGroup.add(noseCrest);

  // Sharp forward beak tip
  const beakTip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.32), armorPrimary);
  beakTip.position.set(0, 0.78, -1.38);
  beakTip.rotation.x = 0.25;
  bikeGroup.add(beakTip);

  // Headlight + glowing red Nod optic slit on front fairing
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.10), headlightMat);
  headlight.position.set(0, 0.82, -1.50);
  bikeGroup.add(headlight);

  const fairingOptic = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.10), visorGlow);
  fairingOptic.position.set(0, 0.98, -1.32);
  bikeGroup.add(fairingOptic);

  // Obsidian side fairing cowls & intake vents
  for (const side of [-1, 1]) {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.88), armorPrimary);
    cowl.position.set(side * 0.32, 0.82, -0.78);
    cowl.rotation.y = side * -0.14;
    bikeGroup.add(cowl);

    const cowlTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.66), crimsonPrimary);
    cowlTrim.position.set(side * 0.40, 0.88, -0.76);
    cowlTrim.rotation.y = side * -0.14;
    bikeGroup.add(cowlTrim);
  }

  // Handlebars + dark handguards
  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.94, 8), metal);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.12, -0.66);
  bikeGroup.add(handlebar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.18, 8), darkSteel);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.44, 1.12, -0.64);
    bikeGroup.add(grip);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14), armorMid);
    handguard.position.set(side * 0.46, 1.13, -0.72);
    bikeGroup.add(handguard);
  }

  // Rear seat & angled tail cowl
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.70), armorShadow);
  saddle.position.set(0, 0.92, 0.28);
  bikeGroup.add(saddle);

  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.72), armorPrimary);
  tailCowl.position.set(0, 0.90, 0.92);
  tailCowl.rotation.x = -0.14;
  bikeGroup.add(tailCowl);

  const tailCrimson = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.66), crimsonPrimary);
  tailCrimson.position.set(0, 0.99, 0.94);
  tailCrimson.rotation.x = -0.14;
  bikeGroup.add(tailCrimson);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.08), tailLightMat);
  tailLight.position.set(0, 0.88, 1.28);
  bikeGroup.add(tailLight);

  // ==========================
  // 4. TWIN SIDE-MOUNTED ROCKET TUBES
  // ==========================
  const rocketPodX = 0.54;
  const rocketPodY = 0.78;
  const rocketTipZ = -1.60;

  for (const side of [-1, 1]) {
    // Mounting pylon connecting pod to front fairing
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.36), metal);
    pylon.position.set(side * 0.40, rocketPodY, -0.86);
    bikeGroup.add(pylon);

    // Armored pod shroud
    const podBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.84), armorPrimary);
    podBox.position.set(side * rocketPodX, rocketPodY, -0.96);
    bikeGroup.add(podBox);

    const podStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.74), crimsonPrimary);
    podStripe.position.set(side * (rocketPodX + 0.12), rocketPodY + 0.02, -0.96);
    bikeGroup.add(podStripe);

    // Brushed silver launch tube extending forward
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.92, 12), metal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(side * rocketPodX, rocketPodY, -1.12);
    bikeGroup.add(tube);

    // Dark recessed muzzle collar at front tip
    const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.12, 12), darkSteel);
    muzzleRing.rotation.x = Math.PI / 2;
    muzzleRing.position.set(side * rocketPodX, rocketPodY, rocketTipZ + 0.04);
    bikeGroup.add(muzzleRing);

    // Rear venturi nozzle on rocket tube
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.14, 10), darkSteel);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(side * rocketPodX, rocketPodY, -0.50);
    bikeGroup.add(venturi);
  }

  // ==========================
  // 5. HUNCHED NOD RIDER (DARK ARMOR, CRIMSON PAULDRONS, GLOWING VISOR)
  // ==========================
  const riderGroup = new THREE.Group();
  bikeGroup.add(riderGroup);

  // Legs & Armored Boots straddling tank/engine
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.48), armorMid);
    thigh.position.set(side * 0.28, 0.86, 0.04);
    thigh.rotation.x = 0.48;
    thigh.rotation.y = side * -0.18;
    riderGroup.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.18, 0.16), armorHighlight);
    kneePad.position.set(side * 0.32, 0.72, -0.16);
    riderGroup.add(kneePad);

    const shinBoot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.18), armorShadow);
    shinBoot.position.set(side * 0.30, 0.50, -0.04);
    shinBoot.rotation.x = -0.32;
    riderGroup.add(shinBoot);
  }

  // Hunched armored torso leaning aggressively forward
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.05, 0.20);
  torsoGroup.rotation.x = 0.52;
  riderGroup.add(torsoGroup);

  const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.34), armorPrimary);
  chestArmor.position.set(0, 0.26, 0);
  torsoGroup.add(chestArmor);

  const spinePlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.10), armorHighlight);
  spinePlate.position.set(0, 0.26, 0.18);
  torsoGroup.add(spinePlate);

  const crimsonChestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.08), crimsonPrimary);
  crimsonChestTrim.position.set(0, 0.28, 0.21);
  torsoGroup.add(crimsonChestTrim);

  // Crimson shoulder pauldrons
  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.30), crimsonPrimary);
    pauldron.position.set(side * 0.32, 0.44, -0.02);
    pauldron.rotation.z = side * -0.20;
    torsoGroup.add(pauldron);

    const pauldronTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.26), crimsonHighlight);
    pauldronTrim.position.set(side * 0.33, 0.54, -0.02);
    pauldronTrim.rotation.z = side * -0.20;
    torsoGroup.add(pauldronTrim);
  }

  // Arms reaching forward to handlebar grips
  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.36), armorMid);
    upperArm.position.set(side * 0.36, 1.24, -0.18);
    upperArm.rotation.x = 0.38;
    upperArm.rotation.y = side * -0.18;
    riderGroup.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.36), armorHighlight);
    forearm.position.set(side * 0.42, 1.14, -0.46);
    forearm.rotation.x = 0.16;
    forearm.rotation.y = side * -0.12;
    riderGroup.add(forearm);
  }

  // Helmet & Glowing Red Visor (#FF3322)
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 1.58, -0.16);
  helmetGroup.rotation.x = 0.16;
  riderGroup.add(helmetGroup);

  const helmetShell = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.38), armorPrimary);
  helmetGroup.add(helmetShell);

  const helmetDome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), armorHighlight);
  helmetDome.scale.set(0.95, 0.85, 1.08);
  helmetDome.position.set(0, 0.07, 0);
  helmetGroup.add(helmetDome);

  const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.36), crimsonPrimary);
  helmetCrest.position.set(0, 0.18, 0.01);
  helmetGroup.add(helmetCrest);

  // Wrap-around glowing crimson visor for strong front, 3/4, and side readability
  const visorFront = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.10), visorGlow);
  visorFront.position.set(0, -0.01, -0.17);
  helmetGroup.add(visorFront);

  const visorSides = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.09, 0.24), visorGlow);
  visorSides.position.set(0, -0.01, -0.07);
  helmetGroup.add(visorSides);

  // ==========================
  // 6. ROCKET MUZZLE FLARE & FADING PLUME FX (for fire cols 2 & 3)
  // ==========================
  const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.2);
  const flashOuterMat = materials.createEmissiveMaterial("#FF4A10", 1.65);
  const emberMat = materials.createEmissiveMaterial("#E05A28", 1.1);
  const smokeMat = materials.createArmorMaterial("#6E737D", { seed: 77, seamCount: 1, rivetDensity: 0, wear: 0.3, roughness: 0.95, metalness: 0.0 });

  const flarePeakGroup = new THREE.Group();
  const flareFadeGroup = new THREE.Group();
  flarePeakGroup.visible = false;
  flareFadeGroup.visible = false;
  bikeGroup.add(flarePeakGroup);
  bikeGroup.add(flareFadeGroup);

  for (const side of [-1, 1]) {
    const px = side * rocketPodX;

    // Col 2: Bright rocket ignition cone & tight rear venturi flash
    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 8), flashOuterMat);
    flameOuter.rotation.x = -Math.PI / 2;
    flameOuter.position.set(px, rocketPodY, rocketTipZ - 0.26);
    flarePeakGroup.add(flameOuter);

    const flameCore = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), flashCoreMat);
    flameCore.position.set(px, rocketPodY, rocketTipZ - 0.05);
    flarePeakGroup.add(flameCore);

    const backBlast = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 8), flashOuterMat);
    backBlast.rotation.x = Math.PI / 2;
    backBlast.position.set(px, rocketPodY, -0.40);
    flarePeakGroup.add(backBlast);

    // Col 3: Attached fading muzzle ember & compact smoke plume at tube tips
    const fadeCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), emberMat);
    fadeCone.rotation.x = -Math.PI / 2;
    fadeCone.position.set(px, rocketPodY, rocketTipZ - 0.12);
    flareFadeGroup.add(fadeCone);

    const smokeWisp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), smokeMat);
    smokeWisp.scale.set(0.9, 0.9, 1.35);
    smokeWisp.position.set(px, rocketPodY + 0.03, rocketTipZ - 0.08);
    flareFadeGroup.add(smokeWisp);

    const smokeRear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), smokeMat);
    smokeRear.position.set(px, rocketPodY + 0.02, -0.42);
    flareFadeGroup.add(smokeRear);
  }

  return {
    root,
    layers: { hull },
    markers: {
      muzzles: [new THREE.Vector3(0, rocketPodY, rocketTipZ)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName !== "hull") return;

      // Reset frame state
      bikeGroup.position.set(0, 0, 0);
      bikeGroup.rotation.set(0, 0, 0);
      riderGroup.rotation.set(0, 0, 0);
      flarePeakGroup.visible = false;
      flareFadeGroup.visible = false;
      for (const eg of exhaustGlowMeshes) eg.visible = false;

      // Col 0 & 1: Drive tire tread rotation phase shift
      const tireMat = colIdx === 1 ? treadMatB : treadMatA;
      for (const m of tireMeshes) m.material = tireMat;

      if (colIdx === 1) {
        // Subtle drive suspension bounce
        bikeGroup.position.y = 0.025;
        riderGroup.rotation.x = 0.02;
      } else if (colIdx === 2) {
        // Fire col 2: Peak rocket muzzle flare, chassis kickback & exhaust glow
        bikeGroup.position.z = 0.11;
        bikeGroup.rotation.x = 0.045;
        riderGroup.rotation.x = -0.04;
        flarePeakGroup.visible = true;
        for (const eg of exhaustGlowMeshes) {
          eg.visible = true;
          eg.scale.set(1, 1, 1);
        }
      } else if (colIdx === 3) {
        // Fire col 3: Fading flare/smoke & recovering kickback
        bikeGroup.position.z = 0.045;
        bikeGroup.rotation.x = 0.018;
        riderGroup.rotation.x = -0.015;
        flareFadeGroup.visible = true;
        for (const eg of exhaustGlowMeshes) {
          eg.visible = true;
          eg.scale.set(0.7, 0.55, 0.7);
        }
      }
    }
  };
}
