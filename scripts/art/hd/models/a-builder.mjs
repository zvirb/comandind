/**
 * Shared Mobile Construction Vehicle (MCV)
 * Spec: specs/units/shared-mcv.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 128x128 (10.667m x 10.667m).
 *
 * Layers:
 *   - hull (32 dirs x 2 cols): Massive 8-wheeled armored construction rig (~6.3m L x ~3.84m W)
 *   - deploy (1 dir x 8 cols): Isometric SE (-135 deg) 8-frame mechanical unfolding sequence
 */

function createHazardMaterial(THREE, stripeA = "#E4B429", stripeB = "#1D2026") {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = stripeB;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = stripeA;
  const step = 32;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + step * 0.5, 0);
    ctx.lineTo(i + step * 0.5 - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle grime wear
  ctx.fillStyle = "rgba(18, 20, 24, 0.14)";
  for (let y = 0; y < size; y += 8) {
    ctx.fillRect(0, y, size, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.62,
    metalness: 0.25
  });
}

function createConcretePadMaterial(THREE) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#6B6F73";
  ctx.fillRect(0, 0, size, size);

  // Subtle slab joints
  ctx.fillStyle = "rgba(25, 28, 32, 0.35)";
  ctx.fillRect(0, 62, size, 3);
  ctx.fillRect(62, 0, 3, size);

  ctx.fillStyle = "rgba(220, 224, 228, 0.14)";
  ctx.fillRect(0, 65, size, 1);
  ctx.fillRect(65, 0, 1, size);

  // Gritty speckles
  for (let i = 0; i < 400; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(40,42,46,0.22)" : "rgba(180,184,188,0.16)";
    ctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.88,
    metalness: 0.08
  });
}

function createPaletteBundle(THREE, materials, pal, seedOffset = 0) {
  return {
    armorPrimary: materials.createArmorMaterial(pal.armorPrimary, { seed: 61 + seedOffset, seamCount: 4, rivetDensity: 1.2 }),
    armorHighlight: materials.createArmorMaterial(pal.armorHighlight, { seed: 62 + seedOffset, seamCount: 3, rivetDensity: 0.9 }),
    armorMid: materials.createArmorMaterial(pal.armorMid, { seed: 63 + seedOffset, seamCount: 4, rivetDensity: 1.1 }),
    armorDark: materials.createArmorMaterial(pal.armorShadow, { seed: 64 + seedOffset, seamCount: 3, rivetDensity: 0.6 }),
    metal: materials.createMetalMaterial(pal.metal, { seed: 65 + seedOffset }),
    rimSteel: materials.createMetalMaterial("#7C8490", { seed: 67 + seedOffset, roughness: 0.38, metalness: 0.72 }),
    darkSteel: materials.createMetalMaterial(pal.darkSteel, { seed: 66 + seedOffset, roughness: 0.56 }),
    opticGlass: new THREE.MeshStandardMaterial({
      color: pal.accent,
      emissive: pal.accent,
      emissiveIntensity: 0.30,
      roughness: 0.16,
      metalness: 0.42
    }),
    headlightMat: materials.createEmissiveMaterial("#FFF1B8", 1.15),
    taillightMat: materials.createEmissiveMaterial("#FF3B22", 1.0),
    beaconMat: materials.createEmissiveMaterial("#FFA822", 1.4),
    hazardMat: createHazardMaterial(THREE),
    concreteMat: createConcretePadMaterial(THREE),
    treadMatA: materials.createTreadMaterial(0.0, pal.darkSteel),
    treadMatB: materials.createTreadMaterial(0.5, pal.darkSteel)
  };
}

/**
 * Builds one heavy off-road MCV wheel assembly centered at (0, 0, 0) inside its group.
 * Radius = 0.62m, width = 0.56m.
 */
function buildHeavyWheel(THREE, mats, treadMeshes) {
  const wheelGroup = new THREE.Group();

  // Heavy rubber tire
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.56, 18), mats.treadMatA);
  tire.rotation.z = Math.PI / 2;
  wheelGroup.add(tire);
  treadMeshes.push(tire);

  // 10 deep off-road tread lugs around circumference so wheel spin reads clearly at 1x
  const lugCount = 10;
  for (let k = 0; k < lugCount; k++) {
    const ang = (k / lugCount) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.09, 0.12), mats.darkSteel);
    lug.position.set(0, Math.cos(ang) * 0.60, Math.sin(ang) * 0.60);
    lug.rotation.x = -ang;
    wheelGroup.add(lug);
  }

  // Heavy industrial wheel rim ring, recessed dish, lug-bolt ring & planetary hub
  const rimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.58, 14), mats.rimSteel);
  rimRing.rotation.z = Math.PI / 2;
  wheelGroup.add(rimRing);

  const rimDish = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.60, 14), mats.darkSteel);
  rimDish.rotation.z = Math.PI / 2;
  wheelGroup.add(rimDish);

  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2;
    const lugBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.63, 6), mats.rimSteel);
    lugBolt.rotation.z = Math.PI / 2;
    lugBolt.position.set(0, Math.cos(ba) * 0.21, Math.sin(ba) * 0.21);
    wheelGroup.add(lugBolt);
  }

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.64, 10), mats.armorHighlight);
  hub.rotation.z = Math.PI / 2;
  wheelGroup.add(hub);

  return wheelGroup;
}

/**
 * Builds the MCV wheeled chassis + cab + rear gantry assembly.
 * Used for both `hull` (static 32-dir) and as the animated rig base for `deploy`.
 */
function buildMcvChassis(THREE, mats, coreGlowMat, options = {}) {
  const isDeploy = Boolean(options.isDeploy);
  const rig = new THREE.Group();
  const treadMeshes = [];
  const wheelGroups = [];
  const axleZPositions = [-2.28, -0.78, 0.78, 2.28];

  // --------------------------
  // 1. UNDERCARRIAGE & 8 HUGE WHEELS
  // --------------------------
  const wheelAssembly = new THREE.Group();
  rig.add(wheelAssembly);

  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.44, 5.76), mats.darkSteel);
  lowerChassis.position.set(0, 0.62, 0.0);
  wheelAssembly.add(lowerChassis);

  for (const az of axleZPositions) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.06, 10), mats.darkSteel);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.62, az);
    wheelAssembly.add(axle);

    for (const side of [-1, 1]) {
      const wGroup = buildHeavyWheel(THREE, mats, treadMeshes);
      wGroup.position.set(side * 1.60, 0.62, az);
      wheelAssembly.add(wGroup);
      wheelGroups.push(wGroup);
    }
  }

  // --------------------------
  // 2. LOWER HULL TUB & FRONT/REAR BUMPERS
  // --------------------------
  const bodyGroup = new THREE.Group();
  rig.add(bodyGroup);

  const mainTub = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.56, 5.92), mats.armorDark);
  mainTub.position.set(0, 1.00, 0.0);
  bodyGroup.add(mainTub);

  // Heavy flared wheel-well fenders / mudguards spanning the 4 wheel pairs
  for (const side of [-1, 1]) {
    const fenderDeck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 5.88), mats.armorMid);
    fenderDeck.position.set(side * 1.56, 1.32, 0.0);
    bodyGroup.add(fenderDeck);

    // Mudguard end lips
    for (const endZ of [-2.92, 2.92]) {
      const mudFlap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.44, 0.10), mats.darkSteel);
      mudFlap.position.set(side * 1.58, 1.06, endZ);
      bodyGroup.add(mudFlap);
    }
  }

  // Heavy front industrial bullbar / skid bumper (-Z North)
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.30, 0.34), mats.darkSteel);
  frontBumper.position.set(0, 0.86, -3.02);
  bodyGroup.add(frontBumper);

  // Twin bolted front tow shackles (visible at 3x builder resolution)
  for (const side of [-1, 1]) {
    const shackleMount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.12), mats.metal);
    shackleMount.position.set(side * 0.54, 0.86, -3.19);
    bodyGroup.add(shackleMount);
    const shackleRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10), mats.rimSteel);
    shackleRing.position.set(side * 0.54, 0.78, -3.22);
    shackleRing.rotation.y = Math.PI / 2;
    bodyGroup.add(shackleRing);
  }

  for (const side of [-1, 1]) {
    const hazardCorner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.36), mats.hazardMat);
    hazardCorner.position.set(side * 1.32, 0.87, -3.03);
    bodyGroup.add(hazardCorner);

    // Front headlights
    const lampFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.12), mats.darkSteel);
    lampFrame.position.set(side * 1.02, 1.18, -2.98);
    bodyGroup.add(lampFrame);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), mats.headlightMat);
    lamp.position.set(side * 1.02, 1.18, -3.03);
    bodyGroup.add(lamp);
  }

  // Front radiator grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.38, 0.12), mats.darkSteel);
  grille.position.set(0, 1.18, -2.97);
  bodyGroup.add(grille);

  for (let g = -3; g <= 3; g++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.14), mats.metal);
    slat.position.set(g * 0.19, 1.18, -2.98);
    bodyGroup.add(slat);
  }

  // Rear heavy bumper & taillights (+Z South)
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.28, 0.28), mats.darkSteel);
  rearBumper.position.set(0, 0.88, 3.00);
  bodyGroup.add(rearBumper);

  for (const side of [-1, 1]) {
    const rearHazard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.26, 0.30), mats.hazardMat);
    rearHazard.position.set(side * 1.28, 0.89, 3.01);
    bodyGroup.add(rearHazard);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.10), mats.taillightMat);
    tail.position.set(side * 1.04, 1.16, 2.98);
    bodyGroup.add(tail);
  }

  // --------------------------
  // 3. ARMORED COMMAND CAB (-Z FRONT)
  // --------------------------
  const cabGroup = new THREE.Group();
  bodyGroup.add(cabGroup);

  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.56, 1.84), mats.armorPrimary);
  cabLower.position.set(0, 1.56, -2.02);
  cabGroup.add(cabLower);

  // Sloped armored nose glacis
  const cabNose = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.34, 0.64), mats.armorHighlight);
  cabNose.position.set(0, 1.38, -2.76);
  cabNose.rotation.x = 0.42;
  cabGroup.add(cabNose);

  // Upper cab housing & beveled roof
  const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.48, 1.54), mats.armorPrimary);
  cabUpper.position.set(0, 1.98, -1.92);
  cabGroup.add(cabUpper);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.16, 1.32), mats.armorHighlight);
  cabRoof.position.set(0, 2.26, -1.90);
  cabGroup.add(cabRoof);

  // Armored brow visor above twin windshields
  const browVisor = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.12, 0.32), mats.armorMid);
  browVisor.position.set(0, 2.06, -2.72);
  browVisor.rotation.x = 0.14;
  cabGroup.add(browVisor);

  // Twin armored cab windshields (#3BA4E8) separated by heavy center pillar
  for (const side of [-1, 1]) {
    const glassFrame = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.40, 0.14), mats.darkSteel);
    glassFrame.position.set(side * 0.68, 1.82, -2.70);
    glassFrame.rotation.x = -0.18;
    cabGroup.add(glassFrame);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.30, 0.16), mats.opticGlass);
    windshield.position.set(side * 0.68, 1.82, -2.71);
    windshield.rotation.x = -0.18;
    cabGroup.add(windshield);

    // Side cab observation window
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.66), mats.opticGlass);
    sideWin.position.set(side * 1.39, 1.86, -2.02);
    cabGroup.add(sideWin);

    // Side cab door louver / step plate
    const cabSideArmor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 1.32), mats.armorMid);
    cabSideArmor.position.set(side * 1.44, 1.56, -2.00);
    cabGroup.add(cabSideArmor);

    // Roof amber beacons
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.08, 8), mats.darkSteel);
    beaconBase.position.set(side * 0.88, 2.36, -2.22);
    cabGroup.add(beaconBase);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.12, 8), mats.beaconMat);
    beacon.position.set(side * 0.88, 2.44, -2.22);
    cabGroup.add(beacon);

    // Vertical armored exhaust stacks behind cab
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.02, 10), mats.metal);
    exhaust.position.set(side * 1.34, 1.94, -0.98);
    cabGroup.add(exhaust);

    const exhaustGuard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.54, 0.28), mats.darkSteel);
    exhaustGuard.position.set(side * 1.34, 1.82, -0.98);
    cabGroup.add(exhaustGuard);
  }

  // Cab roof HVAC / comms unit, bolted inspection hatch, grab rails & whip antenna
  const roofUnit = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 0.62), mats.metal);
  roofUnit.position.set(0, 2.38, -1.62);
  cabGroup.add(roofUnit);

  for (const gx of [-0.36, 0, 0.36]) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.44), mats.darkSteel);
    louver.position.set(gx, 2.47, -1.62);
    cabGroup.add(louver);
  }

  const roofHatch = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.42), mats.armorMid);
  roofHatch.position.set(0.68, 2.36, -1.78);
  cabGroup.add(roofHatch);

  for (const [bx, bz] of [[-0.2, -0.14], [0.2, -0.14], [-0.2, 0.14], [0.2, 0.14]]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), mats.rimSteel);
    bolt.position.set(0.68 + bx, 2.39, -1.78 + bz);
    cabGroup.add(bolt);
  }

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.92, 6), mats.rimSteel);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * 1.12, 2.42, -1.86);
    cabGroup.add(rail);
    for (const pz of [-2.26, -1.46]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 6), mats.darkSteel);
      post.position.set(side * 1.12, 2.36, pz);
      cabGroup.add(post);
    }
  }

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.72, 6), mats.darkSteel);
  antenna.position.set(-0.96, 2.66, -1.42);
  cabGroup.add(antenna);

  // --------------------------
  // 4. HINGING SIDE ARMOR PLATES & FOLDED OUTRIGGERS
  // --------------------------
  const sideWings = [];
  const outriggers = [];

  for (const side of [-1, 1]) {
    // Wing pivots along outer deck edge (x = side * 1.46, y = 1.32)
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 1.46, 1.32, 0.92);
    bodyGroup.add(wingPivot);
    sideWings.push({ pivot: wingPivot, side });

    const wingWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.74, 3.64), mats.armorPrimary);
    wingWall.position.set(0, 0.38, 0);
    wingPivot.add(wingWall);

    const wingCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 3.68), mats.armorHighlight);
    wingCap.position.set(0, 0.76, 0);
    wingPivot.add(wingCap);

    // Ribbed armor braces on wing exterior
    for (let r = -1; r <= 1; r++) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 0.18), mats.armorMid);
      brace.position.set(0, 0.38, r * 1.15);
      wingPivot.add(brace);
    }

    // 2 Hydraulic Outriggers per side (front-mid and rear)
    for (const oz of [-1.42, 1.56]) {
      const outGroup = new THREE.Group();
      outGroup.position.set(side * 1.46, 1.06, oz);
      bodyGroup.add(outGroup);

      const armBeam = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.34), mats.metal);
      armBeam.position.set(-side * 0.42, 0, 0); // retracted inward when t=0
      outGroup.add(armBeam);

      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 8), mats.darkSteel);
      piston.position.set(side * 0.16, -0.14, 0);
      outGroup.add(piston);

      const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.54), mats.hazardMat);
      footPad.position.set(side * 0.16, -0.34, 0);
      outGroup.add(footPad);

      outriggers.push({ group: outGroup, armBeam, piston, footPad, side, oz });
    }
  }

  // --------------------------
  // 5. FLATBED DECK, POWER CORE & REAR GENERATOR BLOCK
  // --------------------------
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.18, 3.84), mats.darkSteel);
  deck.position.set(0, 1.32, 1.00);
  bodyGroup.add(deck);

  // Treadplate walkway ribs along flatbed sides
  for (const side of [-1, 1]) {
    for (let z = -0.60; z <= 2.40; z += 0.38) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.10), mats.metal);
      rib.position.set(side * 1.04, 1.42, z);
      bodyGroup.add(rib);
    }
  }

  // Central Power Core Housing (revealed during deploy)
  const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.24, 16), mats.metal);
  coreBase.position.set(0, 1.48, 0.22);
  bodyGroup.add(coreBase);

  const coreVessel = new THREE.Group();
  coreVessel.position.set(0, 1.62, 0.22);
  bodyGroup.add(coreVessel);

  const coreGlowingSphere = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.68, 16), coreGlowMat);
  coreGlowingSphere.position.set(0, 0.20, 0);
  coreVessel.add(coreGlowingSphere);

  const coreCageRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.12, 16), mats.darkSteel);
  coreCageRing.position.set(0, 0.48, 0);
  coreVessel.add(coreCageRing);

  const coreDomeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.64, 0.22, 16), mats.armorMid);
  coreDomeCap.position.set(0, 0.62, 0);
  coreVessel.add(coreDomeCap);

  // Armored clamshell doors covering the core when folded
  const coreCovers = [];
  for (const side of [-1, 1]) {
    const coverPivot = new THREE.Group();
    coverPivot.position.set(side * 0.78, 1.88, 0.22);
    bodyGroup.add(coverPivot);

    const coverPlate = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.26, 1.44), mats.armorPrimary);
    coverPlate.position.set(-side * 0.36, 0.14, 0);
    coverPivot.add(coverPlate);

    coreCovers.push({ pivot: coverPivot, side });
  }

  // Heavy Rear Generator & Crane Turntable Block (+Z South, balances front cab for <3px centroid drift!)
  const rearBlock = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.86, 1.24), mats.armorMid);
  rearBlock.position.set(0, 1.78, 2.26);
  bodyGroup.add(rearBlock);

  const rearTop = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.18, 1.08), mats.armorHighlight);
  rearTop.position.set(0, 2.26, 2.26);
  bodyGroup.add(rearTop);

  // Rear cooling radiator louvers
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.14), mats.darkSteel);
      louver.position.set(side * 0.66, 1.62 + i * 0.20, 2.90);
      bodyGroup.add(louver);
    }
  }

  // --------------------------
  // 6. HEAVY GANTRY CRANE TOWER & FOLDING BOOM
  // --------------------------
  // Crane turntable pedestal at rear centerline (z = +1.96, y = 2.28)
  const craneTurntable = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.20, 14), mats.darkSteel);
  craneTurntable.position.set(0, 2.38, 1.96);
  bodyGroup.add(craneTurntable);

  // Main Tower Mast Pivot (at z = +1.96, y = 2.48).
  // When folded (hull): rotation.x = +Math.PI/2 -> boom points forward along -Z horizontally!
  // Let's check: local +Y points up when rotation.x = 0.
  // If rotation.x = -Math.PI/2, local +Y rotates toward -Z (North, over the flatbed)!
  const craneTowerPivot = new THREE.Group();
  craneTowerPivot.position.set(0, 2.48, 1.96);
  craneTowerPivot.rotation.x = -Math.PI / 2;
  bodyGroup.add(craneTowerPivot);

  // Twin parallel lower crane mast girders (length 2.1m along local +Y)
  for (const side of [-1, 1]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.15, 0.36), mats.armorPrimary);
    girder.position.set(side * 0.46, 1.05, 0);
    craneTowerPivot.add(girder);

    const girderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.90, 0.16), mats.armorHighlight);
    girderTrim.position.set(side * 0.46, 1.05, -0.14);
    craneTowerPivot.add(girderTrim);

    // Hydraulic lift cylinder attached to mast
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.24, 8), mats.metal);
    cyl.position.set(side * 0.68, 0.72, 0.26);
    cyl.rotation.x = 0.18;
    craneTowerPivot.add(cyl);
  }

  // Cross-braces & cable winch drum on lower mast
  for (const cy of [0.55, 1.25, 1.92]) {
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.18, 0.28), mats.darkSteel);
    crossBar.position.set(0, cy, 0);
    craneTowerPivot.add(crossBar);
  }

  const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.78, 12), mats.metal);
  winchDrum.rotation.z = Math.PI / 2;
  winchDrum.position.set(0, 0.38, 0.24);
  craneTowerPivot.add(winchDrum);

  // Hydraulic manifold block + hose stubs on lower crane mast
  const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.22), mats.darkSteel);
  manifold.position.set(0, 0.88, 0.18);
  craneTowerPivot.add(manifold);
  for (const hx of [-0.18, 0, 0.18]) {
    const fitting = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 6), mats.rimSteel);
    fitting.rotation.x = Math.PI / 2;
    fitting.position.set(hx, 0.88, 0.30);
    craneTowerPivot.add(fitting);
  }

  // Articulated Upper Jib Boom Pivot (at local y = 2.08 of tower mast)
  // When folded (hull): rotation.x = 0 -> continues along -Z over the cab/core.
  // When deployed: tower stands vertical (tower.rotation.x ~ 0), jib unfolds forward (-Z) to jib.rotation.x ~ -Math.PI * 0.42!
  const jibPivot = new THREE.Group();
  jibPivot.position.set(0, 2.08, 0);
  jibPivot.rotation.x = 0.04;
  craneTowerPivot.add(jibPivot);

  const jibBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.65, 0.28), mats.armorMid);
  jibBase.position.set(0, 0.82, 0);
  jibPivot.add(jibBase);

  const jibStripes = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.31), mats.hazardMat);
  jibStripes.position.set(0, 1.38, 0);
  jibPivot.add(jibStripes);

  const jibTipHead = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.40), mats.darkSteel);
  jibTipHead.position.set(0, 1.72, 0);
  jibPivot.add(jibTipHead);

  // Suspended Crane Cable + Hook Block (only drops down during deploy!)
  const hookRig = new THREE.Group();
  hookRig.position.set(0, 1.72, 0);
  jibPivot.add(hookRig);

  const cableMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6), mats.darkSteel);
  cableMesh.position.set(0, -0.5, 0);
  hookRig.add(cableMesh);

  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), mats.hazardMat);
  hookBlock.position.set(0, -1.04, 0);
  hookRig.add(hookBlock);

  const hookClaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.26), mats.rimSteel);
  hookClaw.position.set(0, -1.26, 0);
  hookRig.add(hookClaw);

  const weldSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreGlowMat);
  weldSpark.position.set(0, -1.42, 0);
  weldSpark.visible = false;
  hookRig.add(weldSpark);

  // --------------------------
  // 7. DEPLOY-ONLY CONSTRUCTION YARD EXPANSION MODULES
  // --------------------------
  let yardParts = null;
  if (isDeploy) {
    yardParts = {};

    // Expanding concrete/steel foundation pad at y = 0
    const padGroup = new THREE.Group();
    rig.add(padGroup);
    yardParts.padGroup = padGroup;

    const concreteSlab = new THREE.Mesh(new THREE.BoxGeometry(5.10, 0.16, 5.75), mats.concreteMat);
    concreteSlab.position.set(0, 0.08, 0.02);
    padGroup.add(concreteSlab);

    const steelTrim = new THREE.Mesh(new THREE.BoxGeometry(5.36, 0.12, 6.00), mats.darkSteel);
    steelTrim.position.set(0, 0.06, 0.02);
    padGroup.add(steelTrim);

    // Hazard-striped assembly bay perimeter rails
    for (const side of [-1, 1]) {
      const bayRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 4.60), mats.hazardMat);
      bayRail.position.set(side * 2.48, 0.22, 0.05);
      padGroup.add(bayRail);
    }
    for (const endZ of [-2.82, 2.86]) {
      const endRail = new THREE.Mesh(new THREE.BoxGeometry(4.80, 0.20, 0.24), mats.hazardMat);
      endRail.position.set(0, 0.20, endZ);
      padGroup.add(endRail);
    }

    // 4 Corner Steel Anchor Bollards
    for (const sx of [-2.52, 2.52]) {
      for (const sz of [-2.82, 2.86]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.42), mats.armorMid);
        bollard.position.set(sx, 0.34, sz);
        padGroup.add(bollard);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.34), mats.beaconMat);
        cap.position.set(sx, 0.66, sz);
        padGroup.add(cap);
      }
    }

    // Glowing cyan floor power conduits leading from core to bay wings
    const conduits = new THREE.Group();
    rig.add(conduits);
    yardParts.conduits = conduits;

    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.18), coreGlowMat);
      strip.position.set(side * 1.45, 0.20, 0.22);
      conduits.add(strip);
    }
    const frontConduit = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 1.55), coreGlowMat);
    frontConduit.position.set(0, 0.20, -1.02);
    conduits.add(frontConduit);

    // Side Control Kiosk & Generator Bay modules that rise on unfolded side wings
    const sideModules = new THREE.Group();
    rig.add(sideModules);
    yardParts.sideModules = sideModules;

    // Left-wing command/control terminal box with cyan screens
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.92, 1.48), mats.armorPrimary);
    kiosk.position.set(-2.08, 0.62, -0.35);
    sideModules.add(kiosk);

    const kioskScreen = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.88), mats.opticGlass);
    kioskScreen.position.set(-1.66, 0.84, -0.35);
    sideModules.add(kioskScreen);

    // Right-wing auxiliary generator & twin fuel/coolant canisters
    const genBox = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 1.65), mats.metal);
    genBox.position.set(2.08, 0.55, 0.20);
    sideModules.add(genBox);

    for (const cz of [-0.28, 0.36]) {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.82, 10), mats.armorHighlight);
      canister.position.set(2.12, 0.74, cz);
      sideModules.add(canister);
    }
  }

  return {
    rig,
    wheelAssembly,
    bodyGroup,
    treadMeshes,
    wheelGroups,
    sideWings,
    outriggers,
    coreVessel,
    coreCovers,
    craneTowerPivot,
    jibPivot,
    hookRig,
    cableMesh,
    hookBlock,
    hookClaw,
    weldSpark,
    yardParts
  };
}

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.shared;

  const hullMats = createPaletteBundle(THREE, materials, pal, 0);
  const hullCoreMat = materials.createEmissiveMaterial(pal.accent, 0.35);

  const deployMats = createPaletteBundle(THREE, materials, pal, 100);
  const deployCoreMat = materials.createEmissiveMaterial(pal.accent, 0.35);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (32 dirs x 2 cols)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  const hullRig = buildMcvChassis(THREE, hullMats, hullCoreMat, { isDeploy: false });
  // Keep hook tucked tightly inside folded boom for hull
  hullRig.hookRig.visible = false;
  hull.add(hullRig.rig);

  // ==========================
  // DEPLOY LAYER (1 row x 8 cols, fixed isometric SE facing)
  // ==========================
  const deploy = new THREE.Group();
  root.add(deploy);

  const deployOrientation = new THREE.Group();
  // Classic C&C isometric SE facing (direction index 12 of 32)
  deployOrientation.rotation.y = -(12 / 32) * Math.PI * 2;
  deploy.add(deployOrientation);

  const deployRig = buildMcvChassis(THREE, deployMats, deployCoreMat, { isDeploy: true });
  deployOrientation.add(deployRig.rig);

  function setDeployFrame(colIdx) {
    // 8-frame mechanical unfolding sequence (cols 0..7)
    // Frame timings:
    // 0: Compact MCV on wheels
    // 1..2: Outriggers extend & lock down; side hull armor plates begin hinging outward; wheels retract
    // 3..5: Foundation pad expands; gantry crane tower rises & unfolds; central power core lights up cyan
    // 6..7: Deployed mini Construction Yard base footprint with raised gantry arm, hazard stripes & glowing core

    const f = Math.max(0, Math.min(7, colIdx));

    // 1. Chassis settles down onto ground as wheels retract (frames 1..3)
    const settleT = Math.min(1, Math.max(0, f / 2.5));
    deployRig.bodyGroup.position.y = -0.34 * settleT;
    deployRig.wheelAssembly.position.y = 0.24 * Math.min(1, Math.max(0, (f - 1) / 2));
    deployRig.wheelAssembly.visible = f < 4;

    // 2. Hydraulic Outriggers extend (frames 1..2+)
    const outExtend = Math.min(1, Math.max(0, f / 2));
    const outDrop = Math.min(1, Math.max(0, (f - 0.5) / 1.5));
    for (const o of deployRig.outriggers) {
      o.group.position.x = o.side * (1.46 + 0.86 * outExtend);
      o.armBeam.position.x = -o.side * (0.42 - 0.14 * outExtend);
      o.piston.position.y = -0.14 - 0.34 * outDrop;
      o.footPad.position.y = -0.34 - 0.44 * outDrop;
      // Hide tucked outriggers once concrete foundation pad covers perimeter
      o.group.visible = f <= 5;
    }

    // 3. Side hull armor plates hinge outward (frames 1..4)
    const wingT = Math.min(1, Math.max(0, f / 3));
    for (const w of deployRig.sideWings) {
      // Hinge outward around bottom edge: side -1 rotates +Z, side +1 rotates -Z
      w.pivot.rotation.z = -w.side * (wingT * Math.PI * 0.48);
    }

    // 4. Core clamshell covers open (frames 2..4) and power core rises & glows (frames 3..7)
    const coverT = Math.min(1, Math.max(0, (f - 1) / 2.5));
    for (const c of deployRig.coreCovers) {
      c.pivot.rotation.z = -c.side * (coverT * Math.PI * 0.65);
    }
    const coreRise = Math.min(1, Math.max(0, (f - 2) / 3));
    deployRig.coreVessel.position.y = 1.62 + 0.58 * coreRise;

    const glowLevels = [0.25, 0.35, 0.55, 1.15, 1.55, 1.85, 2.20, 2.35];
    deployCoreMat.emissiveIntensity = glowLevels[f];

    // 5. Foundation pad expands (frames 3..6)
    const padT = Math.min(1, Math.max(0, (f - 2) / 3));
    deployRig.yardParts.padGroup.visible = f >= 3;
    deployRig.yardParts.padGroup.scale.set(0.55 + 0.45 * padT, 0.3 + 0.7 * padT, 0.60 + 0.40 * padT);

    deployRig.yardParts.conduits.visible = f >= 4;
    deployRig.yardParts.sideModules.visible = f >= 5;
    const modT = Math.min(1, Math.max(0, (f - 4) / 2));
    deployRig.yardParts.sideModules.position.y = -0.42 * (1 - modT);

    // 6. Gantry crane tower rises (frames 3..5) and jib unfolds forward (frames 4..7)
    // Folded: tower = -PI/2 (pointing forward along -Z), jib = +0.04
    // Deployed: tower = +0.06 (nearly upright), jib unfolds out over central assembly bay
    const towerT = Math.min(1, Math.max(0, (f - 2) / 3));
    deployRig.craneTowerPivot.rotation.x = (-Math.PI / 2) * (1 - towerT) + 0.06 * towerT;

    // Slight turntable swing in frame 6 while welding, then locks centered in frame 7
    const turretAngles = [0, 0, 0, 0, 0.04, -0.10, -0.22, 0.0];
    deployRig.craneTowerPivot.rotation.y = turretAngles[f];

    const jibAngles = [0.04, 0.04, 0.04, 0.04, -0.45, -1.02, -1.46, -1.36];
    deployRig.jibPivot.rotation.x = jibAngles[f];

    // Slight boom extension in final deployed frames so crane overhangs the core cleanly
    const jibStretch = f >= 5 ? (f === 5 ? 1.06 : 1.18) : 1.0;
    deployRig.jibPivot.scale.y = jibStretch;

    // Suspended crane hook drops straight down under jib tip in frames 5..7
    deployRig.hookRig.visible = f >= 5;
    deployRig.weldSpark.visible = f === 6;
    if (f >= 5) {
      // Keep hook vertical in world space and unstretched by jib scale
      const parentPitch = deployRig.craneTowerPivot.rotation.x + deployRig.jibPivot.rotation.x;
      deployRig.hookRig.rotation.x = -parentPitch;
      deployRig.hookRig.scale.y = 1 / jibStretch;
      const dropScale = f === 5 ? 0.50 : f === 6 ? 1.05 : 0.85;
      deployRig.cableMesh.scale.y = dropScale;
      deployRig.cableMesh.position.y = -0.5 * dropScale;
      deployRig.hookBlock.position.y = -1.04 * dropScale;
      deployRig.hookClaw.position.y = -1.26 * dropScale;
      deployRig.weldSpark.position.y = -1.44 * dropScale;
    }
  }

  return {
    root,
    layers: { hull, deploy },
    markers: {},
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? hullMats.treadMatA : hullMats.treadMatB;
        for (const m of hullRig.treadMeshes) m.material = mat;
        // Subtle wheel rotation step between frame 0 and 1
        const spin = colIdx % 2 === 1 ? Math.PI / 10 : 0;
        for (const wg of hullRig.wheelGroups) {
          wg.rotation.x = spin;
        }
      } else if (layerName === "deploy") {
        setDeployFrame(colIdx);
      }
    }
  };
}
