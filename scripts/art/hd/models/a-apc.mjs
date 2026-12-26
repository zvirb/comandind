/**
 * GDI APC (M113-inspired Tracked Armored Personnel Carrier)
 * Spec: specs/units/gdi-apc.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 4, rivetDensity: 1.2 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.9 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 4, rivetDensity: 1.0 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 2, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 45 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 46, roughness: 0.55 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.15);
  const tailLightMat = materials.createEmissiveMaterial("#D93B2B", 0.75);
  const stowageTarpMat = materials.createArmorMaterial("#7A7052", { seed: 47, seamCount: 2, rivetDensity: 0, wear: 1.3 });

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Lower armored belly tub
  const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.50, 3.86), armorDark);
  lowerTub.position.set(0, 0.42, 0.08);
  hull.add(lowerTub);

  // Sloped lower front belly plate (-Z)
  const lowerBellyNose = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.62), armorDark);
  lowerBellyNose.position.set(0, 0.40, -1.90);
  lowerBellyNose.rotation.x = -0.52;
  hull.add(lowerBellyNose);

  // Main upper hull core (tall boxy M113 troop compartment)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.52, 3.06), armorPrimary);
  mainBody.position.set(0, 0.92, 0.48);
  hull.add(mainBody);

  // Slightly inward-sloped upper side armor flanks for crisp NW bevel highlights
  for (const side of [-1, 1]) {
    const upperFlank = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.44, 2.98), armorMid);
    upperFlank.position.set(side * 1.14, 1.24, 0.48);
    upperFlank.rotation.z = side * 0.24;
    hull.add(upperFlank);

    // Lower side sponson armor wall
    const sponsonWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 4.02), armorMid);
    sponsonWall.position.set(side * 1.16, 0.74, -0.02);
    hull.add(sponsonWall);
  }

  // Forward engine & driver compartment box (lower profile than rear troop deck)
  const forwardDeck = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.56, 1.12), armorPrimary);
  forwardDeck.position.set(0, 0.92, -1.26);
  hull.add(forwardDeck);

  // Upper troop compartment roof deck (tall boxy rear roof)
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.28, 2.96), armorHighlight);
  roofDeck.position.set(0, 1.34, 0.48);
  hull.add(roofDeck);

  // Forward sloped roof transition between driver deck and tall troop roof
  const roofStepBevel = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 0.44), armorHighlight);
  roofStepBevel.position.set(0, 1.26, -1.04);
  roofStepBevel.rotation.x = 0.42;
  hull.add(roofStepBevel);

  // Iconic M113 angled front glacis nose plate (-Z North)
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.24, 1.06), armorHighlight);
  glacis.position.set(0, 0.86, -1.78);
  glacis.rotation.x = 0.56;
  hull.add(glacis);

  // Upper nose deck cap
  const noseCap = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.14, 0.48), armorPrimary);
  noseCap.position.set(0, 1.14, -1.24);
  hull.add(noseCap);

  // Front folding trim vane (M113 wave-breaker) + hinge brackets
  const trimVane = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.22, 0.10), armorMid);
  trimVane.position.set(0, 0.72, -2.20);
  trimVane.rotation.x = -0.30;
  hull.add(trimVane);

  const trimVaneLip = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.12), armorHighlight);
  trimVaneLip.position.set(0, 0.81, -2.18);
  trimVaneLip.rotation.x = -0.30;
  hull.add(trimVaneLip);

  for (const sx of [-0.72, 0.72]) {
    const vaneBracket = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.22), darkSteel);
    vaneBracket.position.set(sx, 0.68, -2.12);
    hull.add(vaneBracket);
  }

  // Twin front headlights with protective brush guards
  for (const sx of [-0.78, 0.78]) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.16), darkSteel);
    guard.position.set(sx, 0.88, -2.02);
    hull.add(guard);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.10), headlightMat);
    lamp.position.set(sx, 0.88, -2.07);
    hull.add(lamp);
  }

  // Front-left driver hatch & cyan driver periscope (#3BA4E8)
  const driverHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.08, 12), armorMid);
  driverHatch.position.set(-0.52, 1.24, -1.24);
  hull.add(driverHatch);

  const periscopeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.14, 0.22), darkSteel);
  periscopeHousing.position.set(-0.52, 1.28, -1.48);
  hull.add(periscopeHousing);

  const driverPeriscope = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.14), opticGlass);
  driverPeriscope.position.set(-0.52, 1.30, -1.54);
  hull.add(driverPeriscope);

  // Front-right armored engine intake grille + side exhaust muffler
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.62), metal);
  grilleFrame.position.set(0.50, 1.22, -1.32);
  hull.add(grilleFrame);

  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.08), darkSteel);
    slat.position.set(0.50, 1.26, -1.52 + i * 0.13);
    hull.add(slat);
  }

  const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.84, 8), darkSteel);
  exhaustPipe.rotation.x = Math.PI / 2;
  exhaustPipe.position.set(1.06, 1.26, -0.82);
  hull.add(exhaustPipe);

  // Roof landmarks: forward-center cupola ring collar + rear armored troop hatches
  const cupolaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.10, 16), darkSteel);
  cupolaRing.position.set(0, 1.50, -0.35);
  hull.add(cupolaRing);

  const cupolaCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.06, 16), metal);
  cupolaCollar.position.set(0, 1.53, -0.35);
  hull.add(cupolaCollar);

  // Rear large armored troop cargo hatch
  const cargoCoaming = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.08, 1.18), armorMid);
  cargoCoaming.position.set(0, 1.50, 0.88);
  hull.add(cargoCoaming);

  const cargoHatch = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.07, 1.04), armorPrimary);
  cargoHatch.position.set(0, 1.54, 0.88);
  hull.add(cargoHatch);

  // Hatch hinge straps & grab handle
  for (const hx of [-0.36, 0.36]) {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.22), metal);
    hinge.position.set(hx, 1.55, 0.34);
    hull.add(hinge);
  }
  const hatchHandle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), darkSteel);
  hatchHandle.position.set(0, 1.59, 1.30);
  hull.add(hatchHandle);

  // Roof corner lifting eyes & crew periscope blocks
  for (const sx of [-0.84, 0.84]) {
    for (const sz of [-0.82, 1.74]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), metal);
      eye.position.set(sx, 1.50, sz);
      hull.add(eye);
    }
  }

  // Rear-left radio antenna mount + short whip mast
  const antennaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.14, 8), darkSteel);
  antennaBase.position.set(-0.88, 1.54, 1.52);
  hull.add(antennaBase);

  const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.72, 6), darkSteel);
  antennaMast.position.set(-0.88, 1.92, 1.52);
  hull.add(antennaMast);

  // Rear Ramp Door Seam (+Z South)
  const rearRamp = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.92, 0.14), armorMid);
  rearRamp.position.set(0, 0.86, 1.98);
  rearRamp.rotation.x = -0.10;
  hull.add(rearRamp);

  // Dark recessed ramp door perimeter seam
  const rampSeamTop = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.06, 0.16), darkSteel);
  rampSeamTop.position.set(0, 1.32, 1.94);
  hull.add(rampSeamTop);

  for (const sx of [-0.84, 0.84]) {
    const rampSeamSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.16), darkSteel);
    rampSeamSide.position.set(sx, 0.86, 1.98);
    rampSeamSide.rotation.x = -0.10;
    hull.add(rampSeamSide);

    // Heavy rear bumper blocks & tail lights
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.18), darkSteel);
    bumper.position.set(sx * 1.18, 0.68, 2.04);
    hull.add(bumper);

    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.08), tailLightMat);
    tailLamp.position.set(sx * 1.16, 1.14, 2.04);
    hull.add(tailLamp);
  }

  // Inset personnel door seam inside the rear ramp
  const innerDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.06), armorPrimary);
  innerDoor.position.set(-0.28, 0.84, 2.04);
  innerDoor.rotation.x = -0.10;
  hull.add(innerDoor);

  const innerDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 0.04), darkSteel);
  innerDoorFrame.position.set(-0.28, 0.84, 2.02);
  innerDoorFrame.rotation.x = -0.10;
  hull.add(innerDoorFrame);

  const doorLatch = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.08), metal);
  doorLatch.position.set(-0.02, 0.86, 2.07);
  hull.add(doorLatch);

  // Side Stowage Rails & Equipment
  for (const side of [-1, 1]) {
    // Upper horizontal stowage rail bar + standoffs
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.38), darkSteel);
    rail.position.set(side * 1.32, 1.18, 0.56);
    hull.add(rail);

    for (const rz of [-0.45, 0.56, 1.56]) {
      const standoff = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.07), metal);
      standoff.position.set(side * 1.26, 1.18, rz);
      hull.add(standoff);
    }

    // Lower armored fender / track guard above tracks
    const fenderCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 4.24), armorHighlight);
    fenderCap.position.set(side * 1.14, 0.74, 0.0);
    hull.add(fenderCap);

    const fenderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 4.26), armorPrimary);
    fenderTrim.position.set(side * 1.40, 0.68, 0.0);
    hull.add(fenderTrim);

    // Side fender support ribs
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.08), armorDark);
      rib.position.set(side * 1.41, 0.68, -1.52 + r * 0.76);
      hull.add(rib);
    }
  }

  // Left-side stowage: rolled tarp + twin jerry cans
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.96, 10), stowageTarpMat);
  bedroll.rotation.x = Math.PI / 2;
  bedroll.position.set(-1.31, 1.08, 0.18);
  hull.add(bedroll);

  for (const jz of [0.98, 1.30]) {
    const jerryCan = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.22), armorDark);
    jerryCan.position.set(-1.31, 1.04, jz);
    hull.add(jerryCan);
  }

  // Right-side stowage: spare track shoe rack + armored tool box
  const toolBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.82), metal);
  toolBox.position.set(1.31, 1.04, 0.24);
  hull.add(toolBox);

  for (let t = 0; t < 3; t++) {
    const spareShoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.18), darkSteel);
    spareShoe.position.set(1.31, 1.04, 0.94 + t * 0.24);
    hull.add(spareShoe);
  }

  // ==========================
  // TRACKS & ROAD WHEELS (cols 0,1 animate tread phase)
  // ==========================
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const trackX = side * 1.14;

    // Lower & upper track belt core (tucked slightly inside road wheel hubs so wheels read cleanly)
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 3.74), treadMatA);
    treadBelt.position.set(trackX, 0.30, 0.0);
    hull.add(treadBelt);
    treadMeshes.push(treadBelt);

    // Front upward-angled track run (-Z)
    const frontTrackRun = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.62), treadMatA);
    frontTrackRun.position.set(trackX, 0.38, -1.86);
    frontTrackRun.rotation.x = -0.34;
    hull.add(frontTrackRun);
    treadMeshes.push(frontTrackRun);

    // Rear upward-angled track run (+Z)
    const rearTrackRun = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.58), treadMatA);
    rearTrackRun.position.set(trackX, 0.36, 1.84);
    rearTrackRun.rotation.x = 0.32;
    hull.add(rearTrackRun);
    treadMeshes.push(rearTrackRun);

    // Front drive sprocket & rear idler wheel
    const frontSprocket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.50, 12),
      treadMatA
    );
    frontSprocket.rotation.z = Math.PI / 2;
    frontSprocket.position.set(trackX, 0.44, -2.02);
    hull.add(frontSprocket);
    treadMeshes.push(frontSprocket);

    const rearIdler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.50, 12),
      treadMatA
    );
    rearIdler.rotation.z = Math.PI / 2;
    rearIdler.position.set(trackX, 0.42, 2.00);
    hull.add(rearIdler);
    treadMeshes.push(rearIdler);

    // Sprocket & idler metallic hub caps
    const frontHub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.54, 10), metal);
    frontHub.rotation.z = Math.PI / 2;
    frontHub.position.set(trackX, 0.44, -2.02);
    hull.add(frontHub);

    const rearHub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.54, 10), metal);
    rearHub.rotation.z = Math.PI / 2;
    rearHub.position.set(trackX, 0.42, 2.00);
    hull.add(rearHub);

    // 5 clearly visible M113 road wheels per side
    for (let w = 0; w < 5; w++) {
      const wz = -1.44 + w * 0.72;
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.52, 12), darkSteel);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(trackX, 0.24, wz);
      hull.add(tire);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 10), armorMid);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(trackX, 0.24, wz);
      hull.add(hub);
    }
  }

  // ==========================
  // TURRET LAYER (centered at its own pivot (0, 0, 0))
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Compact armored commander cupola
  const cupolaBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.18, 12), armorMid);
  cupolaBody.position.set(0, 0.09, 0);
  turret.add(cupolaBody);

  const cupolaTopRim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.06, 12), armorHighlight);
  cupolaTopRim.position.set(0, 0.20, 0);
  turret.add(cupolaTopRim);

  // Cupola cyan vision optic block (-Z)
  const cupolaOpticFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), darkSteel);
  cupolaOpticFrame.position.set(0, 0.14, -0.32);
  turret.add(cupolaOpticFrame);

  const cupolaOptic = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), opticGlass);
  cupolaOptic.position.set(0, 0.14, -0.35);
  turret.add(cupolaOptic);

  // Hinged armored commander hatch cover on rear of cupola
  const cupolaHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10), armorPrimary);
  cupolaHatch.position.set(0, 0.28, 0.20);
  cupolaHatch.rotation.x = -0.85;
  turret.add(cupolaHatch);

  // Pintle mount pedestal
  const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 8), darkSteel);
  pintle.position.set(0, 0.26, -0.22);
  turret.add(pintle);

  // Recoiling .50cal Machine Gun + Gun Shield Assembly
  const gunAssembly = new THREE.Group();
  turret.add(gunAssembly);

  // Angled armored gun shield
  const gunShieldMain = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.06), armorPrimary);
  gunShieldMain.position.set(0, 0.36, -0.34);
  gunShieldMain.rotation.x = 0.18;
  gunAssembly.add(gunShieldMain);

  const gunShieldTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.08), armorHighlight);
  gunShieldTop.position.set(0, 0.52, -0.31);
  gunShieldTop.rotation.x = 0.18;
  gunAssembly.add(gunShieldTop);

  // .50cal M2 receiver & spade grips
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.44), darkSteel);
  receiver.position.set(0, 0.36, -0.26);
  gunAssembly.add(receiver);

  // Side-mounted .50cal ammo box
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.24), armorDark);
  ammoBox.position.set(-0.15, 0.34, -0.24);
  gunAssembly.add(ammoBox);

  // Perforated barrel cooling shroud
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.32, 10), metal);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, 0.37, -0.62);
  gunAssembly.add(shroud);

  // Heavy .50cal barrel
  const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.58, 10), metal);
  mgBarrel.rotation.x = Math.PI / 2;
  mgBarrel.position.set(0, 0.37, -0.96);
  gunAssembly.add(mgBarrel);

  // Muzzle tip / flash hider
  const muzzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.10, 10), darkSteel);
  muzzleTip.rotation.x = Math.PI / 2;
  muzzleTip.position.set(0, 0.37, -1.24);
  gunAssembly.add(muzzleTip);

  // Crisp Muzzle Flash Spark (visible ONLY on turret col 1)
  const flashCoreMat = materials.createEmissiveMaterial("#FFF9C8", 2.8);
  const flashOuterMat = materials.createEmissiveMaterial("#FF8E1C", 2.2);

  const flashGroup = new THREE.Group();
  flashGroup.position.set(0, 0.37, -1.16);
  flashGroup.visible = false;
  turret.add(flashGroup);

  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 8), flashCoreMat);
  flashGroup.add(flashCore);

  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.48, 8), flashOuterMat);
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.set(0, 0, -0.22);
  flashGroup.add(flashCone);

  const flashSpikeH = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 6), flashOuterMat);
  flashSpikeH.rotation.z = Math.PI / 2;
  flashSpikeH.position.set(-0.13, 0, -0.02);
  flashGroup.add(flashSpikeH);

  const flashSpikeH2 = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 6), flashOuterMat);
  flashSpikeH2.rotation.z = -Math.PI / 2;
  flashSpikeH2.position.set(0.13, 0, -0.02);
  flashGroup.add(flashSpikeH2);

  const flashSpikeV = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 6), flashOuterMat);
  flashSpikeV.position.set(0, 0.11, -0.02);
  flashGroup.add(flashSpikeV);

  return {
    root,
    layers: { hull, turret },
    markers: {
      turretPivot: new THREE.Vector3(0, 1.50, -0.35),
      muzzles: [new THREE.Vector3(0, 0.37, -1.28)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
        for (const m of treadMeshes) m.material = mat;
      } else if (layerName === "turret") {
        const isFiring = colIdx === 1;
        gunAssembly.position.z = isFiring ? 0.14 : 0;
        flashGroup.visible = isFiring;
      }
    }
  };
}
