/**
 * Nod Apache Attack Helicopter (nod-apache)
 * Spec: specs/units/nod-apache.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 128x128 (10.667m x 10.667m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;

  // Nod obsidian armor & trim materials
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, {
    seed: 61,
    seamCount: 3,
    rivetDensity: 0.7,
    roughness: 0.48,
    metalness: 0.34
  });
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, {
    seed: 62,
    seamCount: 4,
    rivetDensity: 0.9,
    roughness: 0.56,
    metalness: 0.28
  });
  const armorMid = materials.createArmorMaterial(pal.armorMid, {
    seed: 63,
    seamCount: 4,
    rivetDensity: 0.8,
    roughness: 0.62,
    metalness: 0.24
  });
  const armorShadow = materials.createArmorMaterial(pal.armorShadow, {
    seed: 64,
    seamCount: 2,
    rivetDensity: 0.3,
    roughness: 0.70,
    metalness: 0.18
  });

  const metal = materials.createMetalMaterial(pal.metal, {
    seed: 65,
    roughness: 0.36,
    metalness: 0.72
  });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, {
    seed: 66,
    roughness: 0.52,
    metalness: 0.50
  });
  const gunmetal = materials.createMetalMaterial("#4A505A", {
    seed: 67,
    roughness: 0.42,
    metalness: 0.64
  });

  const crimsonPrimary = materials.createArmorMaterial(pal.crimsonPrimary, {
    seed: 68,
    seamCount: 2,
    rivetDensity: 0.3,
    roughness: 0.44,
    metalness: 0.25
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, {
    seed: 69,
    seamCount: 2,
    rivetDensity: 0,
    roughness: 0.38,
    metalness: 0.30
  });
  const crimsonShadow = materials.createArmorMaterial(pal.crimsonShadow, {
    seed: 70,
    seamCount: 2,
    rivetDensity: 0,
    roughness: 0.54,
    metalness: 0.24
  });

  // Glowing Nod red canopy glass & FLIR targeting optics
  const canopyGlass = new THREE.MeshStandardMaterial({
    color: "#B81C18",
    emissive: pal.accent || "#FF3322",
    emissiveIntensity: 0.42,
    roughness: 0.14,
    metalness: 0.48
  });
  const opticGlow = materials.createEmissiveMaterial(pal.accent || "#FF3322", 1.85);
  const exhaustCoreMat = materials.createEmissiveMaterial("#D94A1E", 1.15);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (32 dirs x 3 cols)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  const BASE_HOVER_Y = 0.62;
  const MAST_WORLD_Y = 1.75; // Top hub alignment height for separate rotor layer
  const MAST_LOCAL_TOP_Y = MAST_WORLD_Y - BASE_HOVER_Y; // 1.13m above airframe origin

  // Airframe centered so main rotor mast sits at (x=0, z=0)
  const airframe = new THREE.Group();
  airframe.position.set(0, BASE_HOVER_Y, 0);
  hull.add(airframe);

  // --- 1. Core Armored Fuselage & Forward Nose ---
  // Central armored fuselage tub
  const centerFuse = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 2.25), armorPrimary);
  centerFuse.position.set(0, 0.24, -0.18);
  airframe.add(centerFuse);

  // Dorsal transmission doghouse & avionics spine (highlight bevel)
  const dorsalSpine = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 1.95), armorHighlight);
  dorsalSpine.position.set(0, 0.60, 0.05);
  airframe.add(dorsalSpine);

  const doghouseFairing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.96), armorMid);
  doghouseFairing.position.set(0, 0.68, 0.04);
  airframe.add(doghouseFairing);

  // Belly armor pan
  const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 2.40), armorShadow);
  bellyPan.position.set(0, -0.06, -0.40);
  airframe.add(bellyPan);

  // Forward tapered nose block (-Z)
  const noseBlock = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 1.08), armorPrimary);
  noseBlock.position.set(0, 0.20, -1.68);
  noseBlock.rotation.x = 0.14;
  airframe.add(noseBlock);

  const noseGlacis = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.24, 0.72), armorHighlight);
  noseGlacis.position.set(0, 0.26, -2.18);
  noseGlacis.rotation.x = 0.28;
  airframe.add(noseGlacis);

  // Classic Apache cheek avionics sponsons along lower forward flanks
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 1.56), armorMid);
    cheek.position.set(side * 0.48, 0.12, -0.92);
    cheek.rotation.z = side * -0.18;
    cheek.rotation.y = side * 0.08;
    airframe.add(cheek);

    const cheekTop = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 1.38), armorHighlight);
    cheekTop.position.set(side * 0.46, 0.29, -0.92);
    cheekTop.rotation.y = side * 0.08;
    airframe.add(cheekTop);

    // Nod crimson cheek accent stripe
    const cheekStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.98), crimsonPrimary);
    cheekStripe.position.set(side * 0.59, 0.16, -0.96);
    cheekStripe.rotation.y = side * 0.08;
    airframe.add(cheekStripe);
  }

  // --- 2. Tandem Stepped Cockpit Canopy (Glowing Red #FF3322) ---
  // Rear Pilot Station (elevated)
  const rearCanopyBase = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.88), darkSteel);
  rearCanopyBase.position.set(0, 0.52, -0.82);
  airframe.add(rearCanopyBase);

  const rearCanopyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.30, 0.76), canopyGlass);
  rearCanopyGlass.position.set(0, 0.67, -0.82);
  rearCanopyGlass.rotation.x = 0.12;
  airframe.add(rearCanopyGlass);

  // Front Gunner / CPG Station (stepped forward & lower)
  const frontCanopyBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.84), darkSteel);
  frontCanopyBase.position.set(0, 0.40, -1.56);
  frontCanopyBase.rotation.x = 0.18;
  airframe.add(frontCanopyBase);

  const frontCanopyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.72), canopyGlass);
  frontCanopyGlass.position.set(0, 0.53, -1.56);
  frontCanopyGlass.rotation.x = 0.24;
  airframe.add(frontCanopyGlass);

  // Canopy framing ribs (dark steel & brushed silver) for crisp silhouette at 1x
  const canopyRoofSpine = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 1.54), darkSteel);
  canopyRoofSpine.position.set(0, 0.74, -1.18);
  canopyRoofSpine.rotation.x = 0.20;
  airframe.add(canopyRoofSpine);

  const tandemBulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.10), metal);
  tandemBulkhead.position.set(0, 0.63, -1.18);
  tandemBulkhead.rotation.x = 0.14;
  airframe.add(tandemBulkhead);

  const rearCanopyBow = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.32, 0.09), darkSteel);
  rearCanopyBow.position.set(0, 0.69, -0.48);
  airframe.add(rearCanopyBow);

  const frontCanopyBow = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.25, 0.08), darkSteel);
  frontCanopyBow.position.set(0, 0.49, -1.86);
  frontCanopyBow.rotation.x = 0.28;
  airframe.add(frontCanopyBow);

  // --- 3. Nose TADS/PNVS FLIR Sensor Turret ---
  const flirMount = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.36), armorMid);
  flirMount.position.set(0, 0.16, -2.44);
  airframe.add(flirMount);

  const pnvsTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 10), darkSteel);
  pnvsTurret.position.set(0, 0.34, -2.42);
  airframe.add(pnvsTurret);

  const pnvsOptic = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), opticGlow);
  pnvsOptic.position.set(0, 0.34, -2.52);
  airframe.add(pnvsOptic);

  const tadsPod = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.30, 10), darkSteel);
  tadsPod.rotation.z = Math.PI / 2;
  tadsPod.position.set(0, 0.12, -2.56);
  airframe.add(tadsPod);

  for (const sx of [-0.08, 0.08]) {
    const tadsLens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8), opticGlow);
    tadsLens.rotation.x = Math.PI / 2;
    tadsLens.position.set(sx, 0.12, -2.67);
    airframe.add(tadsLens);
  }

  // --- 4. Chin-Mounted 30mm Chaingun ---
  const gunTurretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.14, 10), darkSteel);
  gunTurretBase.position.set(0, -0.14, -1.78);
  airframe.add(gunTurretBase);

  const gunReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 0.44), darkSteel);
  gunReceiver.position.set(0, -0.24, -1.88);
  airframe.add(gunReceiver);

  const gunShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.32, 8), gunmetal);
  gunShroud.rotation.x = Math.PI / 2;
  gunShroud.position.set(0, -0.24, -2.20);
  airframe.add(gunShroud);

  const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.56, 8), metal);
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0, -0.24, -2.46);
  airframe.add(gunBarrel);

  const gunMuzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.10, 8), darkSteel);
  gunMuzzle.rotation.x = Math.PI / 2;
  gunMuzzle.position.set(0, -0.24, -2.74);
  airframe.add(gunMuzzle);

  // --- 5. Twin Outboard Turbine Engine Pods ---
  for (const side of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(side * 0.64, 0.46, 0.14);
    airframe.add(pod);

    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.38, 1.72), armorPrimary);
    pod.add(nacelle);

    const nacelleTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 1.56), armorHighlight);
    nacelleTop.position.set(0, 0.21, 0);
    pod.add(nacelleTop);

    // Nod crimson flash along outboard nacelle flank
    const nacelleStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 1.18), crimsonPrimary);
    nacelleStripe.position.set(side * 0.20, 0.04, 0.06);
    pod.add(nacelleStripe);

    // Front intake cowl & dark turbine throat
    const intakeCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.22, 12), metal);
    intakeCowl.rotation.x = Math.PI / 2;
    intakeCowl.position.set(0, 0.02, -0.92);
    pod.add(intakeCowl);

    const intakeHole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), armorShadow);
    intakeHole.rotation.x = Math.PI / 2;
    intakeHole.position.set(0, 0.02, -0.98);
    pod.add(intakeHole);

    // Rear angled "Black Hole" IR-suppressor exhaust duct
    const exhaustShroud = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.42), darkSteel);
    exhaustShroud.position.set(side * 0.05, 0.02, 0.96);
    exhaustShroud.rotation.y = side * 0.22;
    pod.add(exhaustShroud);

    const exhaustNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), metal);
    exhaustNozzle.rotation.x = Math.PI / 2;
    exhaustNozzle.rotation.z = side * -0.22;
    exhaustNozzle.position.set(side * 0.08, 0.02, 1.14);
    pod.add(exhaustNozzle);

    const exhaustGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8), exhaustCoreMat);
    exhaustGlow.rotation.x = Math.PI / 2;
    exhaustGlow.position.set(side * 0.09, 0.02, 1.20);
    pod.add(exhaustGlow);
  }

  // --- 6. Stub Wings (~3.6m span), Rocket Pods & Hellfire Missile Racks ---
  for (const side of [-1, 1]) {
    // Swept stub wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.12, 0.84), armorPrimary);
    wing.position.set(side * 1.10, 0.18, -0.18);
    wing.rotation.y = side * 0.10;
    wing.rotation.z = side * -0.04;
    airframe.add(wing);

    const wingTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.62), armorHighlight);
    wingTop.position.set(side * 1.10, 0.25, -0.16);
    wingTop.rotation.y = side * 0.10;
    wingTop.rotation.z = side * -0.04;
    airframe.add(wingTop);

    const wingLeading = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.10, 0.14), darkSteel);
    wingLeading.position.set(side * 1.10, 0.18, -0.58);
    wingLeading.rotation.y = side * 0.10;
    wingLeading.rotation.z = side * -0.04;
    airframe.add(wingLeading);

    // Bold Nod crimson tactical wing stripe
    const wingCrimson = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.66), crimsonPrimary);
    wingCrimson.position.set(side * 1.38, 0.255, -0.14);
    wingCrimson.rotation.y = side * 0.10;
    wingCrimson.rotation.z = side * -0.04;
    airframe.add(wingCrimson);

    const wingCrimsonEdge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.64), crimsonHighlight);
    wingCrimsonEdge.position.set(side * 1.54, 0.258, -0.13);
    wingCrimsonEdge.rotation.y = side * 0.10;
    wingCrimsonEdge.rotation.z = side * -0.04;
    airframe.add(wingCrimsonEdge);

    // Wingtip ECM / Nav Sensor Pod (defines ~3.68m wingspan)
    const tipPod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 8), darkSteel);
    tipPod.rotation.x = Math.PI / 2;
    tipPod.position.set(side * 1.80, 0.16, -0.14);
    airframe.add(tipPod);

    const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), opticGlow);
    tipBeacon.position.set(side * 1.80, 0.16, -0.50);
    airframe.add(tipBeacon);

    // Inboard Underwing Pylon + 19-Tube Rocket Pod
    const inPylon = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.46), darkSteel);
    inPylon.position.set(side * 0.96, 0.03, -0.22);
    airframe.add(inPylon);

    const rocketPod = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.98, 12), gunmetal);
    rocketPod.rotation.x = Math.PI / 2;
    rocketPod.position.set(side * 0.96, -0.12, -0.28);
    airframe.add(rocketPod);

    const rocketBand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 12), crimsonPrimary);
    rocketBand.rotation.x = Math.PI / 2;
    rocketBand.position.set(side * 0.96, -0.12, -0.58);
    airframe.add(rocketBand);

    const rocketFace = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 10), armorShadow);
    rocketFace.rotation.x = Math.PI / 2;
    rocketFace.position.set(side * 0.96, -0.12, -0.77);
    airframe.add(rocketFace);

    // Outboard Underwing Pylon + Twin Anti-Armor Missiles
    const outPylon = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.44), darkSteel);
    outPylon.position.set(side * 1.44, 0.02, -0.18);
    airframe.add(outPylon);

    const rackBeam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.56), darkSteel);
    rackBeam.position.set(side * 1.44, -0.09, -0.20);
    airframe.add(rackBeam);

    for (const mx of [-0.09, 0.09]) {
      const missile = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.92, 8), armorMid);
      missile.rotation.x = Math.PI / 2;
      missile.position.set(side * 1.44 + mx, -0.17, -0.26);
      airframe.add(missile);

      const mBand = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.12, 8), crimsonPrimary);
      mBand.rotation.x = Math.PI / 2;
      mBand.position.set(side * 1.44 + mx, -0.17, -0.52);
      airframe.add(mBand);

      const mSeeker = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), opticGlow);
      mSeeker.position.set(side * 1.44 + mx, -0.17, -0.73);
      airframe.add(mSeeker);
    }
  }

  // --- 7. Landing Skids (Tubular Struts + Armored Skids) ---
  for (const side of [-1, 1]) {
    const skidX = side * 0.62;
    const skidY = -0.36;

    // Main horizontal skid runner
    const skidRunner = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.92, 8), darkSteel);
    skidRunner.rotation.x = Math.PI / 2;
    skidRunner.position.set(skidX, skidY, -0.36);
    airframe.add(skidRunner);

    // Upturned front skid toe
    const skidToe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.30, 8), metal);
    skidToe.rotation.x = Math.PI / 2 + 0.55;
    skidToe.position.set(skidX, skidY + 0.07, -1.40);
    airframe.add(skidToe);

    // Fore & aft diagonal brushed-silver support struts
    for (const sz of [-0.95, 0.25]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.44, 8), metal);
      strut.position.set(side * 0.46, -0.19, sz);
      strut.rotation.z = side * 0.72;
      airframe.add(strut);
    }
  }

  // --- 8. Main Rotor Mast & Swashplate (Centered at x=0, z=0) ---
  const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.16, 12), armorMid);
  mastBase.position.set(0, 0.78, 0);
  airframe.add(mastBase);

  const mastShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.36, 12), metal);
  mastShaft.position.set(0, 0.96, 0);
  airframe.add(mastShaft);

  const swashplate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 14), darkSteel);
  swashplate.position.set(0, 0.96, 0);
  airframe.add(swashplate);

  // Mast top cap right at MAST_LOCAL_TOP_Y (1.13m -> world 1.75m)
  const mastCap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.08, 12), darkSteel);
  mastCap.position.set(0, MAST_LOCAL_TOP_Y - 0.02, 0);
  airframe.add(mastCap);

  // --- 9. Tail Boom, Horizontal Stabilator, Crimson Tail Fin & Tail Rotor ---
  const tailBoomFore = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.40, 1.05), armorPrimary);
  tailBoomFore.position.set(0, 0.32, 1.32);
  tailBoomFore.rotation.x = -0.04;
  airframe.add(tailBoomFore);

  const tailBoomAft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 1.28), armorPrimary);
  tailBoomAft.position.set(0, 0.37, 2.38);
  tailBoomAft.rotation.x = -0.05;
  airframe.add(tailBoomAft);

  const tailSpine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 2.08), armorHighlight);
  tailSpine.position.set(0, 0.54, 1.90);
  tailSpine.rotation.x = -0.045;
  airframe.add(tailSpine);

  // Nod crimson identification band around mid tail boom
  const tailBoomBand = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.30, 0.28), crimsonPrimary);
  tailBoomBand.position.set(0, 0.37, 2.18);
  tailBoomBand.rotation.x = -0.05;
  airframe.add(tailBoomBand);

  // Low-mounted horizontal stabilator near tail base
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 0.42), armorMid);
  hStab.position.set(0, 0.34, 2.86);
  airframe.add(hStab);

  const hStabLeading = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.10), armorHighlight);
  hStabLeading.position.set(0, 0.34, 2.66);
  airframe.add(hStabLeading);

  for (const side of [-1, 1]) {
    const hTip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.088, 0.42), crimsonPrimary);
    hTip.position.set(side * 0.72, 0.34, 2.86);
    airframe.add(hTip);
  }

  // Swept vertical tail fin with bold Nod crimson upper flash
  const vFinLower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.56), armorPrimary);
  vFinLower.position.set(0, 0.68, 2.86);
  vFinLower.rotation.x = -0.32;
  airframe.add(vFinLower);

  const vFinLeading = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.76, 0.14), armorHighlight);
  vFinLeading.position.set(0, 0.80, 2.66);
  vFinLeading.rotation.x = -0.32;
  airframe.add(vFinLeading);

  const vFinCrimson = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.36, 0.48), crimsonPrimary);
  vFinCrimson.position.set(0, 1.04, 3.00);
  vFinCrimson.rotation.x = -0.32;
  airframe.add(vFinCrimson);

  const vFinTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.40), crimsonHighlight);
  vFinTip.position.set(0, 1.20, 3.06);
  vFinTip.rotation.x = -0.32;
  airframe.add(vFinTip);

  // Port-side (-X) 4-blade Apache X-tail rotor
  const tailRotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.20, 10), metal);
  tailRotorHub.rotation.z = Math.PI / 2;
  tailRotorHub.position.set(-0.16, 0.94, 2.98);
  airframe.add(tailRotorHub);

  const tailRotorCap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), crimsonPrimary);
  tailRotorCap.position.set(-0.26, 0.94, 2.98);
  airframe.add(tailRotorCap);

  const tailRotorAngles = [0.25, 1.32, Math.PI + 0.25, Math.PI + 1.32];
  for (const ang of tailRotorAngles) {
    const trBladeGroup = new THREE.Group();
    trBladeGroup.position.set(-0.22, 0.94, 2.98);
    trBladeGroup.rotation.x = ang;
    airframe.add(trBladeGroup);

    const trBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.08), gunmetal);
    trBlade.position.set(0, 0.21, 0);
    trBladeGroup.add(trBlade);

    const trTip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.09, 0.084), crimsonPrimary);
    trTip.position.set(0, 0.39, 0);
    trBladeGroup.add(trTip);
  }

  // ==========================
  // ROTOR LAYER (1 row x 4 cols)
  // ==========================
  const rotor = new THREE.Group();
  root.add(rotor);

  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, MAST_WORLD_Y, 0);
  rotor.add(rotorGroup);

  // Central rotor hub & Nod armored cap
  const rotorHubBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 16), darkSteel);
  rotorHubBase.position.y = 0.0;
  rotorGroup.add(rotorHubBase);

  const rotorHubTop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.10, 14), metal);
  rotorHubTop.position.y = 0.08;
  rotorGroup.add(rotorHubTop);

  const rotorMastCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.06, 12), crimsonPrimary);
  rotorMastCap.position.y = 0.14;
  rotorGroup.add(rotorMastCap);

  // Subtle translucent motion-blur disc & outer ring (combined alpha stays < 80 so contour pass never outlines blur)
  const blurDiscMat = new THREE.MeshBasicMaterial({
    color: "#525A66",
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const blurRingMat = new THREE.MeshBasicMaterial({
    color: "#7C8694",
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const blurArcMat = new THREE.MeshBasicMaterial({
    color: "#9AA4B2",
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const rotorWashDisc = new THREE.Mesh(new THREE.RingGeometry(0.32, 2.70, 48), blurDiscMat);
  rotorWashDisc.rotation.x = -Math.PI / 2;
  rotorWashDisc.position.y = 0.02;
  rotorGroup.add(rotorWashDisc);

  const rotorTipRing = new THREE.Mesh(new THREE.RingGeometry(2.70, 3.16, 48), blurRingMat);
  rotorTipRing.rotation.x = -Math.PI / 2;
  rotorTipRing.position.y = 0.022;
  rotorGroup.add(rotorTipRing);

  // 4 Gunmetal Main Rotor Blades (tip radius 3.18m <= 3.35m) + trailing motion-blur arcs
  const BLADE_TIP_R = 3.18;
  for (let b = 0; b < 4; b++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = (b * Math.PI) / 2;
    rotorGroup.add(bladePivot);

    // Pitch grip / cuff
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.36), darkSteel);
    grip.position.set(0, 0.02, -0.34);
    bladePivot.add(grip);

    // Main gunmetal airfoil blade extending along -Z
    const bladeLen = BLADE_TIP_R - 0.44;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, bladeLen), gunmetal);
    blade.position.set(0, 0.03, -(0.44 + bladeLen * 0.5));
    bladePivot.add(blade);

    // Leading-edge highlight spar
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, bladeLen), metal);
    spar.position.set(-0.09, 0.032, -(0.44 + bladeLen * 0.5));
    bladePivot.add(spar);

    // Crisp Nod crimson blade-tip warning band
    const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.046, 0.26), crimsonPrimary);
    tipBand.position.set(0, 0.032, -(BLADE_TIP_R - 0.13));
    bladePivot.add(tipBand);

    // Trailing motion-blur sector behind each blade (stops inside tip ring so alphas don't stack above contour threshold)
    const arc = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 2.70, 16, 1, Math.PI / 2 - 0.42, 0.40),
      blurArcMat
    );
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = 0.025;
    bladePivot.add(arc);
  }

  return {
    root,
    layers: { hull, rotor },
    markers: {
      // Chin chaingun muzzle tip at baseline hover_0
      muzzles: [new THREE.Vector3(0, BASE_HOVER_Y - 0.24, -2.76)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        if (colIdx === 0) {
          // hover_0: baseline hover
          airframe.position.y = BASE_HOVER_Y;
          airframe.rotation.x = 0.0;
        } else if (colIdx === 1) {
          // hover_1: subtle bob (+0.07m)
          airframe.position.y = BASE_HOVER_Y + 0.07;
          airframe.rotation.x = 0.012;
        } else {
          // bank_thrust: slight forward pitch (-0.08 rad)
          airframe.position.y = BASE_HOVER_Y;
          airframe.rotation.x = -0.08;
        }
      } else if (layerName === "rotor") {
        rotorGroup.rotation.y = colIdx * (Math.PI / 8);
      }
    }
  };
}
