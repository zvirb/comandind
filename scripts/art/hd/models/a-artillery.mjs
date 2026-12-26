/**
 * GDI Artillery (M109/M110-inspired Self-Propelled 155mm Howitzer)
 * Spec: specs/units/gdi-artillery.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, {
    seed: 61,
    seamCount: 3,
    rivetDensity: 0.9
  });
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, {
    seed: 62,
    seamCount: 4,
    rivetDensity: 1.2
  });
  const armorMid = materials.createArmorMaterial(pal.armorMid, {
    seed: 63,
    seamCount: 4,
    rivetDensity: 1.0
  });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, {
    seed: 64,
    seamCount: 2,
    rivetDensity: 0.5
  });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 65 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 66, roughness: 0.54 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (Fixed-vehicle: 4 cols -> 0,1 move, 2,3 fire)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // 1. Lower Chassis Tub (~4.2m long hull + spades to ~4.5m, ~2.9m wide across fenders)
  const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.48, 3.88), armorDark);
  lowerTub.position.set(0, 0.36, 0.14);
  hull.add(lowerTub);

  // Lower sloped front belly plate (-Z North)
  const lowerGlacis = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.28, 0.54), armorMid);
  lowerGlacis.position.set(0, 0.34, -1.78);
  lowerGlacis.rotation.x = 0.55;
  hull.add(lowerGlacis);

  // Heavy front bumper & tow shackles
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.16, 0.22), darkSteel);
  frontBumper.position.set(0, 0.44, -1.94);
  hull.add(frontBumper);

  for (const sx of [-0.62, 0.62]) {
    const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), metal);
    shackle.position.set(sx, 0.40, -2.04);
    hull.add(shackle);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.10), headlightMat);
    lamp.position.set(sx * 1.18, 0.62, -1.92);
    hull.add(lamp);
  }

  // 2. Left & Right Track Assemblies + Armored Desert-Gold Side Skirts (~2.92m total width)
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const trackX = side * 1.14;

    // Main segmented tread belt
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 3.86), treadMatA);
    treadBelt.position.set(trackX, 0.34, 0.12);
    hull.add(treadBelt);
    treadMeshes.push(treadBelt);

    // Front drive sprocket & rear idler wheel
    const frontSprocket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.30, 0.52, 12),
      treadMatA
    );
    frontSprocket.rotation.z = Math.PI / 2;
    frontSprocket.position.set(trackX, 0.38, -1.76);
    hull.add(frontSprocket);
    treadMeshes.push(frontSprocket);

    const rearIdler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.52, 12),
      treadMatA
    );
    rearIdler.rotation.z = Math.PI / 2;
    rearIdler.position.set(trackX, 0.36, 2.02);
    hull.add(rearIdler);
    treadMeshes.push(rearIdler);

    // Sprocket hub caps
    for (const hz of [-1.76, 2.02]) {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.58, 8), metal);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(trackX, 0.37, hz);
      hull.add(hub);
    }

    // 5 Road wheels per side
    for (let w = 0; w < 5; w++) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.58, 10),
        metal
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(trackX, 0.24, -1.24 + w * 0.72);
      hull.add(wheel);
    }

    // Armored side skirt & top track fender (outer width = 2 * 1.46 = 2.92m)
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 4.02), armorPrimary);
    skirt.position.set(side * 1.38, 0.56, 0.12);
    hull.add(skirt);

    const fenderDeck = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.11, 4.04), armorHighlight);
    fenderDeck.position.set(trackX, 0.73, 0.12);
    hull.add(fenderDeck);

    // Side skirt rib armor plates
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.08), armorDark);
      rib.position.set(side * 1.39, 0.56, -1.32 + r * 0.72);
      hull.add(rib);
    }
  }

  // 3. Forward Armored Deck, Engine Louvers & Driver Cab (z: -1.85 to -0.35)
  const frontDeck = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.34, 1.56), armorPrimary);
  frontDeck.position.set(0, 0.70, -1.04);
  hull.add(frontDeck);

  // Sloped upper front glacis
  const upperGlacis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 0.74), armorHighlight);
  upperGlacis.position.set(0, 0.65, -1.66);
  upperGlacis.rotation.x = 0.34;
  hull.add(upperGlacis);

  // Forward-left Armored Driver Cab with GDI cyan visor (#3BA4E8)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.42, 0.90), armorPrimary);
  cabBody.position.set(-0.46, 1.00, -1.06);
  hull.add(cabBody);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.80), armorHighlight);
  cabRoof.position.set(-0.46, 1.23, -1.04);
  hull.add(cabRoof);

  // Armored eyebrow hood over cyan visor
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.18), darkSteel);
  visorFrame.position.set(-0.46, 1.04, -1.48);
  hull.add(visorFrame);

  const driverVisor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.10, 0.14), opticGlass);
  driverVisor.position.set(-0.46, 1.03, -1.52);
  hull.add(driverVisor);

  // Driver top hatch
  const driverHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.08, 10), metal);
  driverHatch.position.set(-0.46, 1.30, -0.96);
  hull.add(driverHatch);

  // Forward-right Engine Deck & Louvers + Armored Exhaust
  const engineHousing = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 1.08), armorMid);
  engineHousing.position.set(0.46, 0.92, -1.04);
  hull.add(engineHousing);

  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.12), darkSteel);
    louver.position.set(0.46, 1.05, -1.38 + i * 0.22);
    hull.add(louver);
  }

  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.72, 8), metal);
  muffler.rotation.x = Math.PI / 2;
  muffler.position.set(0.96, 0.88, -0.98);
  hull.add(muffler);

  // 4. Open / Armored Rear Breech Fighting Compartment (z: -0.35 to +2.10)
  // Dark interior floor well (recessed low enough so recoiling breech clears cleanly)
  const compartmentFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 2.38), armorDark);
  compartmentFloor.position.set(0, 0.56, 0.90);
  hull.add(compartmentFloor);

  // Left & Right armored fighting compartment side shields
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.60, 2.34), armorPrimary);
    sideWall.position.set(side * 0.98, 1.00, 0.92);
    hull.add(sideWall);

    const wallRim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 2.36), armorHighlight);
    wallRim.position.set(side * 0.98, 1.32, 0.92);
    hull.add(wallRim);

    // Angled front casemate cheek shields
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.56), armorMid);
    cheek.position.set(side * 0.84, 0.98, -0.30);
    cheek.rotation.y = side * -0.42;
    hull.add(cheek);

    // Interior ready-ammo shell racks along rear side walls
    for (let s = 0; s < 3; s++) {
      const shellRound = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), armorMid);
      shellRound.rotation.x = Math.PI / 2;
      shellRound.position.set(side * 0.74, 0.88 + s * 0.11, 1.56);
      hull.add(shellRound);
    }
  }

  // Low rear armored tailgate lip & crew step
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.34, 0.20), armorMid);
  rearBulkhead.position.set(0, 0.86, 2.02);
  hull.add(rearBulkhead);

  // 5. Twin Rear Recoil Spades (+Z South, extending unit footprint to ~4.5m)
  for (const side of [-1, 1]) {
    const spadeGroup = new THREE.Group();
    spadeGroup.position.set(side * 0.74, 0.46, 2.12);
    hull.add(spadeGroup);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.44), metal);
    arm.position.set(0, 0.02, 0.14);
    arm.rotation.x = -0.38;
    spadeGroup.add(arm);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.14), darkSteel);
    blade.position.set(0, -0.14, 0.32);
    blade.rotation.x = 0.28;
    spadeGroup.add(blade);

    const bladeBrace = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.16), armorMid);
    bladeBrace.position.set(0, -0.02, 0.28);
    spadeGroup.add(bladeBrace);
  }

  // Whip communications antenna on rear-left wall
  const antennaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8), darkSteel);
  antennaBase.position.set(-0.98, 1.40, 1.88);
  hull.add(antennaBase);

  const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.96, 6), darkSteel);
  antennaMast.position.set(-0.98, 1.88, 1.88);
  hull.add(antennaMast);

  // 6. Gun Turntable, Trunnion Mount & Hydraulic Elevation Cradle
  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.16, 16), darkSteel);
  turntable.position.set(0, 0.74, 0.92);
  hull.add(turntable);

  for (const side of [-1, 1]) {
    const trunnion = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.62), armorMid);
    trunnion.position.set(side * 0.36, 0.98, 0.92);
    hull.add(trunnion);

    const trunnionCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10), metal);
    trunnionCap.rotation.z = Math.PI / 2;
    trunnionCap.position.set(side * 0.38, 1.04, 0.92);
    hull.add(trunnionCap);

    // Hydraulic elevation pistons angled forward to cradle
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.72, 8), metal);
    piston.position.set(side * 0.24, 0.98, 0.32);
    piston.rotation.x = 0.85;
    hull.add(piston);
  }

  // 7. Elevated 155mm Gunmetal Cannon Assembly (~27.5 deg elevation toward -Z)
  const ELEV_RAD = 27.5 * Math.PI / 180;
  const MUZZLE_LOCAL_Z = -3.22;

  const gunPivot = new THREE.Group();
  gunPivot.position.set(0, 1.04, 0.92);
  gunPivot.rotation.x = ELEV_RAD;
  hull.add(gunPivot);

  // Fixed gun cradle / slide rails
  const cradleBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 1.14), armorMid);
  cradleBody.position.set(0, -0.08, -0.24);
  gunPivot.add(cradleBody);

  const cradleShield = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.20), armorPrimary);
  cradleShield.position.set(0, 0.04, -0.76);
  gunPivot.add(cradleShield);

  // Recoiling Barrel Assembly (moves backwards along local +Z on fire cols)
  const barrelGroup = new THREE.Group();
  gunPivot.add(barrelGroup);

  // Thick breech block & breech ring
  const breechBlock = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.44), darkSteel);
  breechBlock.position.set(0, 0.06, 0.18);
  barrelGroup.add(breechBlock);

  const breechRing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.20, 12), metal);
  breechRing.rotation.x = Math.PI / 2;
  breechRing.position.set(0, 0.06, -0.10);
  barrelGroup.add(breechRing);

  // Twin upper/lower hydraulic recuperator cylinders
  for (const ry of [0.22, -0.10]) {
    const recup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.88, 8), darkSteel);
    recup.rotation.x = Math.PI / 2;
    recup.position.set(0, ry, -0.46);
    barrelGroup.add(recup);
  }

  // Heavy rear barrel jacket
  const barrelJacket = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.16, 1.12, 12), metal);
  barrelJacket.rotation.x = Math.PI / 2;
  barrelJacket.position.set(0, 0.06, -0.68);
  barrelGroup.add(barrelJacket);

  // Long tapered 155mm main gunmetal tube
  const barrelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.125, 1.84, 12), metal);
  barrelTube.rotation.x = Math.PI / 2;
  barrelTube.position.set(0, 0.06, -2.10);
  barrelGroup.add(barrelTube);

  // Mid-barrel fume extractor / collar
  const barrelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.28, 12), darkSteel);
  barrelCollar.rotation.x = Math.PI / 2;
  barrelCollar.position.set(0, 0.06, -1.60);
  barrelGroup.add(barrelCollar);

  // Slotted double-baffle Muzzle Brake
  const brakeGroup = new THREE.Group();
  brakeGroup.position.set(0, 0.06, -3.08);
  barrelGroup.add(brakeGroup);

  const brakeRearFlange = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.06), metal);
  brakeRearFlange.position.set(0, 0, 0.09);
  brakeGroup.add(brakeRearFlange);

  const brakeMidBaffle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.25, 0.06), darkSteel);
  brakeMidBaffle.position.set(0, 0, -0.01);
  brakeGroup.add(brakeMidBaffle);

  const brakeFrontFlange = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.07), metal);
  brakeFrontFlange.position.set(0, 0, -0.11);
  brakeGroup.add(brakeFrontFlange);

  const brakeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.28, 10), darkSteel);
  brakeCore.rotation.x = Math.PI / 2;
  brakeCore.position.set(0, 0, -0.01);
  brakeGroup.add(brakeCore);

  // 8. Firing Muzzle Blast (Col 2) & Smoke Puff (Col 3) attached inside gunPivot
  const flashCoreMat = materials.createEmissiveMaterial("#FFF090", 1.75);
  const flashMidMat = materials.createEmissiveMaterial("#FFB020", 1.55);
  const flashOuterMat = materials.createEmissiveMaterial("#FF6200", 1.35);
  const smokeOuterMat = new THREE.MeshStandardMaterial({
    color: "#7E7872",
    emissive: "#2C241E",
    emissiveIntensity: 0.22,
    roughness: 0.92,
    metalness: 0.04
  });
  const smokeEmberMat = materials.createEmissiveMaterial("#FF7818", 1.35);

  // Col 2: Bright orange-yellow muzzle blast anchored to recoiled muzzle (-2.64)
  const blastGroup = new THREE.Group();
  blastGroup.position.set(0, 0.06, -2.76);
  blastGroup.visible = false;
  gunPivot.add(blastGroup);

  const blastCore = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), flashCoreMat);
  blastCore.position.set(0, 0, -0.02);
  blastGroup.add(blastCore);

  const blastMid = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), flashMidMat);
  blastMid.position.set(0, 0, -0.10);
  blastGroup.add(blastMid);

  const blastForwardCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 8), flashOuterMat);
  blastForwardCone.rotation.x = -Math.PI / 2;
  blastForwardCone.position.set(0, 0, -0.26);
  blastGroup.add(blastForwardCone);

  for (const side of [-1, 1]) {
    const sideJet = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 7), flashOuterMat);
    sideJet.rotation.z = side * -Math.PI / 2;
    sideJet.rotation.y = side * 0.22;
    sideJet.position.set(side * 0.30, 0, -0.04);
    blastGroup.add(sideJet);
  }

  // Col 3: Compact grey-orange residual smoke puff anchored to half-recovered muzzle (-2.94)
  const smokeGroup = new THREE.Group();
  smokeGroup.position.set(0, 0.06, -2.96);
  smokeGroup.visible = false;
  gunPivot.add(smokeGroup);

  const smokeEmber = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), smokeEmberMat);
  smokeEmber.position.set(0, 0.02, 0.06);
  smokeGroup.add(smokeEmber);

  const smokePuffs = [
    { pos: [0, 0.05, -0.08], r: 0.20 },
    { pos: [-0.20, 0.07, 0.04], r: 0.16 },
    { pos: [0.20, 0.07, 0.04], r: 0.16 },
    { pos: [0.03, 0.14, 0.04], r: 0.15 }
  ];
  for (const p of smokePuffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(p.r, 8, 8), smokeOuterMat);
    puff.position.set(p.pos[0], p.pos[1], p.pos[2]);
    smokeGroup.add(puff);
  }

  // Compute exact world-space elevated muzzle tip marker
  const muzzleWorld = new THREE.Vector3(
    0,
    1.04 + 0.06 * Math.cos(ELEV_RAD) - MUZZLE_LOCAL_Z * Math.sin(ELEV_RAD),
    0.92 + 0.06 * Math.sin(ELEV_RAD) + MUZZLE_LOCAL_Z * Math.cos(ELEV_RAD)
  );

  return {
    root,
    layers: { hull },
    markers: {
      muzzles: [muzzleWorld]
    },
    applyFrame(layerName, colIdx) {
      if (layerName !== "hull") return;

      // Segmented tread phase animation on move cols (0, 1)
      const treadMat = colIdx === 1 ? treadMatB : treadMatA;
      for (const m of treadMeshes) m.material = treadMat;

      // Recoil & muzzle FX across cols 0..3
      if (colIdx === 2) {
        barrelGroup.position.z = 0.44;
        blastGroup.visible = true;
        smokeGroup.visible = false;
      } else if (colIdx === 3) {
        barrelGroup.position.z = 0.22;
        blastGroup.visible = false;
        smokeGroup.visible = true;
      } else {
        barrelGroup.position.z = 0;
        blastGroup.visible = false;
        smokeGroup.visible = false;
      }
    }
  };
}
