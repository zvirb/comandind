/**
 * GDI Rocket Launcher (MLRS) - M270/HEMTT-inspired 6x6 wheeled missile carrier
 * Spec: specs/units/gdi-mlrs.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 31, seamCount: 4, rivetDensity: 1.2 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 32, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 33, seamCount: 4, rivetDensity: 1.0 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 34, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 35 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 36, roughness: 0.55 });
  const boreBlack = new THREE.MeshStandardMaterial({ color: "#121418", roughness: 0.9, metalness: 0.1 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.15);

  const warheadBodyMat = new THREE.MeshStandardMaterial({
    color: "#C92424",
    roughness: 0.32,
    metalness: 0.35
  });
  const warheadTipMat = new THREE.MeshStandardMaterial({
    color: "#FF3B3B",
    emissive: "#8A1414",
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.2
  });

  const tireMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const tireMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (6x6 Armored Carrier)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Lower central chassis spine (centered symmetrically in Z for minimal centroid drift)
  const chassisSpine = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 4.38), armorDark);
  chassisSpine.position.set(0, 0.44, 0.0);
  hull.add(chassisSpine);

  // Heavy front bumper + bullbar (-Z North)
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, 0.34), darkSteel);
  frontBumper.position.set(0, 0.42, -2.14);
  hull.add(frontBumper);

  const bumperSkid = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.18, 0.22), armorMid);
  bumperSkid.position.set(0, 0.34, -2.22);
  hull.add(bumperSkid);

  // Front headlights
  for (const sx of [-0.84, 0.84]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.10), headlightMat);
    lamp.position.set(sx, 0.62, -2.24);
    hull.add(lamp);
  }

  // Rear bumper, mudflaps & stabilizer outrigger housings (+Z South)
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.24, 0.28), darkSteel);
  rearBumper.position.set(0, 0.42, 2.16);
  hull.add(rearBumper);

  for (const sx of [-0.86, 0.86]) {
    const outrigger = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.26), armorMid);
    outrigger.position.set(sx, 0.46, 2.18);
    hull.add(outrigger);
  }

  // 6 Rugged Tires (3 axles x 2 sides) with rotating tread material on cols 0/1
  const tireMeshes = [];
  const axleZs = [-1.52, 0.34, 1.56];
  for (const az of axleZs) {
    // Axle beam connecting left/right hubs
    const axleBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.20, 8), darkSteel);
    axleBeam.rotation.z = Math.PI / 2;
    axleBeam.position.set(0, 0.42, az);
    hull.add(axleBeam);

    for (const side of [-1, 1]) {
      const wheelX = side * 1.16;

      // Rugged off-road tire (outer extent ±1.40m -> 2.80m total width)
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.48, 16), tireMatA);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wheelX, 0.43, az);
      hull.add(tire);
      tireMeshes.push(tire);

      // Gunmetal wheel rim & desert-gold hubcap
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.51, 12), metal);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wheelX, 0.43, az);
      hull.add(rim);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.54, 8), armorMid);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wheelX, 0.43, az);
      hull.add(hub);
    }
  }

  // Wheel-arch fender flares (kept slightly inboard of tire outer edge so all 6 tires read clearly from 50 deg)
  for (const side of [-1, 1]) {
    // Front wheel arch flare
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 1.02), armorMid);
    frontFender.position.set(side * 1.10, 0.90, -1.52);
    hull.add(frontFender);

    // Tandem rear wheel arch fender
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 2.24), armorMid);
    rearFender.position.set(side * 1.10, 0.88, 0.95);
    hull.add(rearFender);
  }

  // ==========================
  // FORWARD ARMORED CAB (-Z)
  // ==========================
  // Lower cab engine/crew compartment
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.44, 1.54), armorPrimary);
  cabLower.position.set(0, 0.78, -1.46);
  hull.add(cabLower);

  // Sloped armored nose glacis
  const cabNose = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 0.62), armorHighlight);
  cabNose.position.set(0, 0.96, -1.94);
  cabNose.rotation.x = 0.36;
  hull.add(cabNose);

  // Front armored radiator grille slats
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.26, 0.10), darkSteel);
  grille.position.set(0, 0.72, -2.23);
  hull.add(grille);

  // Upper armored cab housing
  const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 0.98), armorPrimary);
  cabUpper.position.set(0, 1.18, -1.20);
  hull.add(cabUpper);

  // Sloped armored brow + cyan-blue (#3BA4E8) split windshield
  const windshieldBack = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.34, 0.22), darkSteel);
  windshieldBack.position.set(0, 1.16, -1.66);
  windshieldBack.rotation.x = 0.42;
  hull.add(windshieldBack);

  for (const sx of [-0.44, 0.44]) {
    const glassPane = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.08), opticGlass);
    glassPane.position.set(sx, 1.17, -1.74);
    glassPane.rotation.x = 0.42;
    hull.add(glassPane);
  }

  // Side armored cab slit windows
  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.44), opticGlass);
    sideGlass.position.set(side * 1.03, 1.18, -1.32);
    hull.add(sideGlass);
  }

  // Cab roof armor plate + commander hatch + visor brow
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 0.94), armorHighlight);
  cabRoof.position.set(0, 1.40, -1.18);
  hull.add(cabRoof);

  const cabHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.08, 10), metal);
  cabHatch.position.set(0.42, 1.47, -1.14);
  hull.add(cabHatch);

  const cabSensor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.18), opticGlass);
  cabSensor.position.set(-0.52, 1.47, -1.34);
  hull.add(cabSensor);

  // Twin vertical armored exhaust stacks behind cab
  for (const sx of [-0.88, 0.88]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 8), darkSteel);
    stack.position.set(sx, 1.16, -0.64);
    hull.add(stack);
  }

  // ==========================
  // FLAT REAR TURNTABLE DECK (+Z)
  // ==========================
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.26, 2.86), armorMid);
  rearDeck.position.set(0, 0.72, 0.78);
  hull.add(rearDeck);

  // Beveled top deck plate
  const deckTop = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.08, 2.74), armorHighlight);
  deckTop.position.set(0, 0.85, 0.78);
  hull.add(deckTop);

  // Side ammo / tool stowage lockers framing the deck
  for (const side of [-1, 1]) {
    const lockerFront = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.76), armorPrimary);
    lockerFront.position.set(side * 1.02, 0.80, -0.18);
    hull.add(lockerFront);

    const lockerRear = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.68), armorPrimary);
    lockerRear.position.set(side * 1.02, 0.80, 1.84);
    hull.add(lockerRear);
  }

  // Rear deck louver panel
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.05, 0.12), darkSteel);
    slat.position.set(0, 0.90, 1.80 + i * 0.18);
    hull.add(slat);
  }

  // Turntable ring collar on rear deck (markers.turretPivot)
  const turretRingOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.92, 0.10, 20), darkSteel);
  turretRingOuter.position.set(0, 0.90, 0.78);
  hull.add(turretRingOuter);

  const turretRingInner = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.08, 16), metal);
  turretRingInner.position.set(0, 0.93, 0.78);
  hull.add(turretRingInner);

  // ==========================
  // TURRET LAYER (Rotating 12-Tube M270 Launcher Pod, centered at (0,0,0))
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Rotating turntable base plate & pedestal
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.16, 16), armorMid);
  turretBase.position.set(0, 0.08, 0);
  turret.add(turretBase);

  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 1.22), armorDark);
  pedestal.position.set(0, 0.30, 0.04);
  turret.add(pedestal);

  // Twin armored trunnion elevation arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 1.00), armorPrimary);
    arm.position.set(side * 0.84, 0.42, 0.04);
    turret.add(arm);

    const trunnionPin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 10), metal);
    trunnionPin.rotation.z = Math.PI / 2;
    trunnionPin.position.set(side * 0.88, 0.64, 0.04);
    turret.add(trunnionPin);

    // Hydraulic elevation cylinder
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.52, 8), metal);
    piston.position.set(side * 0.52, 0.48, -0.34);
    piston.rotation.x = -0.45;
    turret.add(piston);
  }

  // Outboard sensor/antenna mast on rear-left of turntable (clears pod width)
  const mastBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.18), darkSteel);
  mastBase.position.set(-1.02, 0.42, 0.42);
  turret.add(mastBase);

  const whipAntenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.82, 6), darkSteel);
  whipAntenna.position.set(-1.04, 0.88, 0.44);
  turret.add(whipAntenna);

  // Elevated 12-Tube Missile Pod Group (~1.9m wide x ~2.1m long, tilted +18 deg up)
  const podGroup = new THREE.Group();
  podGroup.position.set(0, 0.68, 0.05);
  podGroup.rotation.x = (18 * Math.PI) / 180;
  turret.add(podGroup);

  // Main armored pod body (recessed front face at z = -0.94 .. -1.04)
  const podBody = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.88, 1.94), armorPrimary);
  podBody.position.set(0, 0.06, 0.08);
  podGroup.add(podBody);

  // Top armored pod roof with twin service hatches
  const podRoof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 1.88), armorHighlight);
  podRoof.position.set(0, 0.52, 0.08);
  podGroup.add(podRoof);

  for (const sx of [-0.46, 0.46]) {
    const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 1.28), armorMid);
    roofPanel.position.set(sx, 0.57, 0.08);
    podGroup.add(roofPanel);
  }

  // Side armored cheek plates + left-side targeting optic pod
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.74, 1.78), armorMid);
    cheek.position.set(side * 0.97, 0.05, 0.08);
    podGroup.add(cheek);
  }

  const podOpticBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.36), darkSteel);
  podOpticBox.position.set(-1.05, 0.22, -0.58);
  podGroup.add(podOpticBox);

  const podOpticLens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), opticGlass);
  podOpticLens.position.set(-1.05, 0.22, -0.76);
  podGroup.add(podOpticLens);

  // Front armored shroud frame around the 4x3 tube face (kept shallow so NW light hits tubes & warheads)
  const faceBaffle = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.76, 0.08), darkSteel);
  faceBaffle.position.set(0, 0.06, -0.92);
  podGroup.add(faceBaffle);

  const shroudTop = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.14), armorHighlight);
  shroudTop.position.set(0, 0.46, -0.96);
  podGroup.add(shroudTop);

  const shroudBottom = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.14), armorMid);
  shroudBottom.position.set(0, -0.34, -0.96);
  podGroup.add(shroudBottom);

  for (const side of [-1, 1]) {
    const shroudSide = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.88, 0.14), armorPrimary);
    shroudSide.position.set(side * 0.91, 0.06, -0.96);
    podGroup.add(shroudSide);
  }

  // 4x3 Grid of 12 Dark Gunmetal Launch Tubes + Crimson/Red-Tipped Warheads
  const colXs = [-0.57, -0.19, 0.19, 0.57];
  const rowYs = [-0.20, 0.06, 0.32];

  for (const ry of rowYs) {
    for (const cx of colXs) {
      // Chunky gunmetal launch tube collar (protrudes cleanly to z = -1.04)
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.16, 12), metal);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(cx, ry, -0.96);
      podGroup.add(tube);

      // Deep dark tube interior bore
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.17, 10), boreBlack);
      bore.rotation.x = Math.PI / 2;
      bore.position.set(cx, ry, -0.965);
      podGroup.add(bore);

      // Seated crimson rocket warhead body + bright red ogive nose cone clearly visible inside mouth
      const warheadBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10), warheadBodyMat);
      warheadBody.rotation.x = Math.PI / 2;
      warheadBody.position.set(cx, ry, -0.97);
      podGroup.add(warheadBody);

      const warheadTip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.11, 10), warheadTipMat);
      warheadTip.rotation.x = -Math.PI / 2;
      warheadTip.position.set(cx, ry, -1.035);
      podGroup.add(warheadTip);

      // Rear venturi nozzle on the back of the pod
      const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.08, 10), darkSteel);
      venturi.rotation.x = Math.PI / 2;
      venturi.position.set(cx, ry, 1.07);
      podGroup.add(venturi);
    }
  }

  // Rear blast grille frame
  const rearFrame = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.76, 0.06), darkSteel);
  rearFrame.position.set(0, 0.06, 1.05);
  podGroup.add(rearFrame);

  // ==========================
  // TURRET COL 1 FIRING PLUME + REAR BACKBLAST FLARE (safely inside ±4.0m)
  // ==========================
  const flameCoreMat = materials.createEmissiveMaterial("#FFF6C2", 2.3);
  const flameMidMat = materials.createEmissiveMaterial("#FF9A1F", 1.9);
  const flameOuterMat = materials.createEmissiveMaterial("#FF4D14", 1.5);
  const rocketShellMat = new THREE.MeshStandardMaterial({ color: "#E0E4EA", roughness: 0.35, metalness: 0.65 });

  const firingFxGroup = new THREE.Group();
  firingFxGroup.visible = false;
  podGroup.add(firingFxGroup);

  // Broad front muzzle ignition flash across launcher face
  const frontFlash = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), flameCoreMat);
  frontFlash.scale.set(1.8, 1.1, 0.85);
  frontFlash.position.set(0, 0.14, -1.18);
  firingFxGroup.add(frontFlash);

  const frontPlumeHalo = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.92, 10), flameMidMat);
  frontPlumeHalo.rotation.x = Math.PI / 2;
  frontPlumeHalo.position.set(0, 0.16, -1.46);
  firingFxGroup.add(frontPlumeHalo);

  // 2 staggered rockets streaking out of the front launcher face
  const salvoTubes = [
    { x: -0.22, y: 0.30, len: 1.04 },
    { x: 0.48, y: 0.08, len: 0.88 }
  ];
  for (const s of salvoTubes) {
    const rocketBody = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.38, 8), rocketShellMat);
    rocketBody.rotation.x = Math.PI / 2;
    rocketBody.position.set(s.x, s.y, -1.24 - s.len * 0.58);
    firingFxGroup.add(rocketBody);

    const rocketNose = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.14, 8), warheadTipMat);
    rocketNose.rotation.x = -Math.PI / 2;
    rocketNose.position.set(s.x, s.y, -1.48 - s.len * 0.58);
    firingFxGroup.add(rocketNose);

    // Exhaust plume trailing from rocket tail into tube mouth
    const outerJet = new THREE.Mesh(new THREE.ConeGeometry(0.22, s.len, 8), flameOuterMat);
    outerJet.rotation.x = Math.PI / 2;
    outerJet.position.set(s.x, s.y, -1.06 - s.len * 0.34);
    firingFxGroup.add(outerJet);

    const coreJet = new THREE.Mesh(new THREE.ConeGeometry(0.12, s.len * 0.74, 8), flameCoreMat);
    coreJet.rotation.x = Math.PI / 2;
    coreJet.position.set(s.x, s.y, -1.06 - s.len * 0.26);
    firingFxGroup.add(coreJet);
  }

  // Symmetric rear venturi backblast flare (+Z behind pod, staying safely inside ±4.0m)
  const rearCore = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), flameCoreMat);
  rearCore.scale.set(1.6, 1.0, 1.05);
  rearCore.position.set(0, 0.08, 1.18);
  firingFxGroup.add(rearCore);

  const rearBlastMid = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.02, 10), flameMidMat);
  rearBlastMid.rotation.x = -Math.PI / 2;
  rearBlastMid.position.set(0, 0.08, 1.62);
  firingFxGroup.add(rearBlastMid);

  const rearBlastOuter = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.84, 10), flameOuterMat);
  rearBlastOuter.rotation.x = -Math.PI / 2;
  rearBlastOuter.position.set(0, 0.08, 1.78);
  firingFxGroup.add(rearBlastOuter);

  return {
    root,
    layers: { hull, turret },
    markers: {
      turretPivot: new THREE.Vector3(0, 0.90, 0.78),
      // Exact center of the 12-tube launcher face in turret-local coordinates
      muzzles: [new THREE.Vector3(0, 1.06, -0.93)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? tireMatA : tireMatB;
        for (const m of tireMeshes) m.material = mat;
      } else if (layerName === "turret") {
        const firing = colIdx === 1;
        firingFxGroup.visible = firing;
        podGroup.position.z = firing ? 0.09 : 0.05;
      }
    }
  };
}
