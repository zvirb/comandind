/**
 * GDI Mammoth Tank (Heavy Twin-Cannon Quad-Tread Tank)
 * Spec: specs/units/gdi-mammoth-tank.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 128x128 (10.667m x 10.667m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 4, rivetDensity: 1.3 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.9 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 4, rivetDensity: 1.1 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 3, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 45 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 46, roughness: 0.58 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);
  const missileTipMat = materials.createMetalMaterial("#B83B28", { seed: 47, roughness: 0.45 });

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (Quad-Tread Articulated Chassis)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Lower central hull tub
  const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.56, 5.24), armorDark);
  lowerTub.position.set(0, 0.44, 0.0);
  hull.add(lowerTub);

  // Upper broad desert-gold superstructure
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.48, 4.84), armorPrimary);
  upperHull.position.set(0, 0.88, 0.04);
  hull.add(upperHull);

  // Articulated central waist sponson wings bridging front/rear pods
  const waistDeck = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.34, 1.30), armorMid);
  waistDeck.position.set(0, 0.82, 0.0);
  hull.add(waistDeck);

  // Waist armored hatch/vent grilles on left & right
  for (const sx of [-1.66, 1.66]) {
    const waistVent = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.82), darkSteel);
    waistVent.position.set(sx, 1.01, 0.0);
    hull.add(waistVent);
  }

  // Heavy sloped front glacis plate (-Z North)
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.80, 0.32, 1.32), armorHighlight);
  glacis.position.set(0, 0.78, -2.42);
  glacis.rotation.x = 0.40;
  hull.add(glacis);

  // Front reinforced bumper / reactive armor bar
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.24, 0.36), armorMid);
  frontBumper.position.set(0, 0.46, -2.90);
  hull.add(frontBumper);

  // Front tow shackles
  for (const sx of [-0.94, 0.94]) {
    const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.24), darkSteel);
    shackle.position.set(sx, 0.44, -3.12);
    hull.add(shackle);
  }

  // Front headlights
  for (const sx of [-1.14, 1.14]) {
    const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.16), darkSteel);
    lampHousing.position.set(sx, 0.70, -2.92);
    hull.add(lampHousing);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.08), headlightMat);
    lamp.position.set(sx, 0.70, -2.99);
    hull.add(lamp);
  }

  // Driver's armored slit & cyan optic visor
  const driverHood = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.16, 0.36), armorMid);
  driverHood.position.set(0, 1.04, -2.10);
  hull.add(driverHood);

  const driverVisor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.16), opticGlass);
  driverVisor.position.set(0, 1.03, -2.25);
  hull.add(driverVisor);

  // Raised rear engine deck (+Z South)
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.20, 1.66), armorMid);
  engineDeck.position.set(0, 1.14, 1.72);
  hull.add(engineDeck);

  // Dual recessed engine radiator louver banks
  for (const sx of [-0.70, 0.70]) {
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.17), darkSteel);
      louver.position.set(sx, 1.25, 1.20 + i * 0.30);
      hull.add(louver);
    }
  }

  // Heavy twin rear exhaust mufflers & rear armor plate
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.44, 0.28), armorDark);
  rearPlate.position.set(0, 0.68, 2.68);
  hull.add(rearPlate);

  for (const sx of [-0.94, 0.94]) {
    const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.26, 0.36), darkSteel);
    exhaust.position.set(sx, 0.94, 2.72);
    hull.add(exhaust);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), metal);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.98, 2.92);
    hull.add(pipe);
  }

  // 4 Articulated Quad-Tread Track Pods (Front-Left, Front-Right, Rear-Left, Rear-Right)
  const treadMeshes = [];
  const podZCenters = [-1.92, 1.92]; // Leaves clear 1.36m articulated waist gap between front & rear pods

  for (const side of [-1, 1]) {
    const trackX = side * 2.12;

    for (const podZ of podZCenters) {
      // Heavy articulated suspension strut connecting pod to central hull tub
      const axleBeam = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 1.04), darkSteel);
      axleBeam.position.set(side * 1.54, 0.44, podZ);
      hull.add(axleBeam);

      const strutCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 1.24), armorMid);
      strutCap.position.set(side * 1.54, 0.68, podZ);
      hull.add(strutCap);

      // Core track belt
      const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.72, 1.88), treadMatA);
      treadBelt.position.set(trackX, 0.40, podZ);
      hull.add(treadBelt);
      treadMeshes.push(treadBelt);

      // Front & rear beveled track sprockets/rollers
      for (const endOffset of [-0.96, 0.96]) {
        const sprocket = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, 1.06, 12),
          treadMatA
        );
        sprocket.rotation.z = Math.PI / 2;
        sprocket.position.set(trackX, 0.42, podZ + endOffset);
        hull.add(sprocket);
        treadMeshes.push(sprocket);
      }

      // Exposed upper sloped tread noses on both ends of each pod
      for (const endDir of [-1, 1]) {
        const noseTread = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.24, 0.72), treadMatA);
        noseTread.position.set(trackX, 0.64, podZ + endDir * 0.84);
        noseTread.rotation.x = endDir * -0.40;
        hull.add(noseTread);
        treadMeshes.push(noseTread);
      }

      // 3 Heavy Road Wheels visible below armored skirt
      for (let w = -1; w <= 1; w++) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.25, 1.14, 10),
          metal
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(trackX, 0.26, podZ + w * 0.64);
        hull.add(wheel);

        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.12, 1.18, 8),
          armorDark
        );
        hub.rotation.z = Math.PI / 2;
        hub.position.set(trackX, 0.26, podZ + w * 0.64);
        hull.add(hub);
      }

      // Shorter armored pod top fender cap so front & rear dark tread ramps stay clearly exposed
      const fenderTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 1.16), armorPrimary);
      fenderTop.position.set(trackX, 0.84, podZ);
      hull.add(fenderTop);

      const fenderBevel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.04), armorHighlight);
      fenderBevel.position.set(trackX, 0.93, podZ);
      hull.add(fenderBevel);

      // Outer armored side skirt + vertical rib armor plates
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 1.76), armorPrimary);
      skirt.position.set(side * 2.68, 0.66, podZ);
      hull.add(skirt);

      for (let r = -1; r <= 1; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.11), armorDark);
        rib.position.set(side * 2.69, 0.66, podZ + r * 0.58);
        hull.add(rib);
      }
    }
  }

  // Heavy Turret Ring Collar on Hull
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.32, 0.16, 18), darkSteel);
  turretRing.position.set(0, 1.16, -0.04);
  hull.add(turretRing);

  // ==========================
  // TURRET LAYER (Centered at (0, 0, 0) in turret space)
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Wide boxy heavy turret core
  const turretMain = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.66, 2.86), armorPrimary);
  turretMain.position.set(0, 0.34, 0.16);
  turret.add(turretMain);

  // Sloped upper turret roof plate
  const turretRoof = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.16, 2.34), armorHighlight);
  turretRoof.position.set(0, 0.72, 0.20);
  turret.add(turretRoof);

  // Angled heavy front turret cheeks flanking twin mantlet
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.60, 0.88), armorMid);
    cheek.position.set(side * 0.82, 0.34, -1.08);
    cheek.rotation.y = side * -0.34;
    turret.add(cheek);
  }

  // Rear heavy bustle / ammo compartment
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.48, 0.76), armorMid);
  bustle.position.set(0, 0.38, 1.68);
  turret.add(bustle);

  const bustleRack = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.34), darkSteel);
  bustleRack.position.set(0, 0.42, 2.10);
  turret.add(bustleRack);

  // Commander's armored cupola & cyan periscope visor (Right)
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.22, 12), armorMid);
  cupola.position.set(0.60, 0.86, 0.48);
  turret.add(cupola);

  const cupolaOptic = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.16), opticGlass);
  cupolaOptic.position.set(0.60, 0.92, 0.16);
  turret.add(cupolaOptic);

  // Gunner/Loader hatch (Left)
  const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.12, 12), metal);
  loaderHatch.position.set(-0.60, 0.82, 0.42);
  turret.add(loaderHatch);

  // Low-profile armored laser rangefinder sight housing
  const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.36), armorMid);
  sightBox.position.set(0, 0.84, -0.52);
  turret.add(sightBox);

  const sightLens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.10), opticGlass);
  sightLens.position.set(0, 0.84, -0.69);
  turret.add(sightLens);

  // Dual rear radio antennas
  for (const sx of [-0.90, 0.90]) {
    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.14, 8), darkSteel);
    antBase.position.set(sx, 0.68, 1.72);
    turret.add(antBase);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.84, 6), darkSteel);
    antenna.position.set(sx, 1.10, 1.72);
    turret.add(antenna);
  }

  // Side Tusk SAM Missile Pods on Left & Right Turret Flanks (distinct dark gunmetal housings)
  for (const side of [-1, 1]) {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 1.62, 0.44, 0.12);
    podGroup.rotation.x = 0.16; // Slight upward launcher pitch
    turret.add(podGroup);

    // Mounting trunnion bracket attaching pod to turret flank
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.30, 0.78), metal);
    bracket.position.set(side * -0.28, -0.02, 0.0);
    podGroup.add(bracket);

    // Main dark gunmetal SAM pod casing (contrasts crisply with desert-gold turret)
    const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.50, 1.52), metal);
    podGroup.add(podBody);

    // Armored outer cheek plate on pod flank
    const podCheek = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.38, 1.32), armorMid);
    podCheek.position.set(side * 0.30, 0.0, 0.0);
    podGroup.add(podCheek);

    const podTopRib = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 1.38), darkSteel);
    podTopRib.position.set(0, 0.27, 0.0);
    podGroup.add(podTopRib);

    // Front launch face & 2x2 quad missile tubes
    const frontFace = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.10), darkSteel);
    frontFace.position.set(0, 0, -0.76);
    podGroup.add(frontFace);

    for (const mx of [-0.13, 0.13]) {
      for (const my of [-0.11, 0.11]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), darkSteel);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(mx, my, -0.79);
        podGroup.add(tube);

        const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.10, 8), missileTipMat);
        warhead.rotation.x = -Math.PI / 2;
        warhead.position.set(mx, my, -0.84);
        podGroup.add(warhead);
      }
    }

    // Rear exhaust plate on SAM pod
    const podRear = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.38, 0.10), darkSteel);
    podRear.position.set(0, 0, 0.76);
    podGroup.add(podRear);
  }

  // Twin Parallel 120mm Cannon Assembly (Recoils cleanly on turret col 1)
  const barrelGroup = new THREE.Group();
  turret.add(barrelGroup);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.46, 0.54), metal);
  mantlet.position.set(0, 0.38, -1.30);
  barrelGroup.add(mantlet);

  const barrelOffsetsX = [-0.40, 0.40];
  const barrelY = 0.38;
  const muzzleZ = -3.94;

  for (const bx of barrelOffsetsX) {
    // Reinforced barrel collar at mantlet
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.36, 12), darkSteel);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(bx, barrelY, -1.62);
    barrelGroup.add(collar);

    // Main 120mm cannon shaft (longer, heavier gauge)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.38, 12), metal);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(bx, barrelY, -2.64);
    barrelGroup.add(shaft);

    // Bulky bore evacuator (fume extractor)
    const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.48, 12), darkSteel);
    evacuator.rotation.x = Math.PI / 2;
    evacuator.position.set(bx, barrelY, -2.38);
    barrelGroup.add(evacuator);

    // Heavy slotted muzzle brake
    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.25, 0.28), darkSteel);
    muzzleBrake.position.set(bx, barrelY, -3.82);
    barrelGroup.add(muzzleBrake);
  }

  // ==========================
  // FX LAYER (Dual Muzzle Flash Bursts)
  // ==========================
  const fx = new THREE.Group();
  root.add(fx);

  const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.3);
  const flashOuterMat = materials.createEmissiveMaterial("#FF7A18", 1.9);

  const dualFlashGroup = new THREE.Group();
  fx.add(dualFlashGroup);

  for (const bx of barrelOffsetsX) {
    const burst = new THREE.Group();
    burst.position.set(bx, barrelY, muzzleZ - 0.08);
    dualFlashGroup.add(burst);

    const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 8), flashCoreMat);
    burst.add(flashCore);

    const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.74, 8), flashOuterMat);
    flashCone.rotation.x = -Math.PI / 2;
    flashCone.position.set(0, 0, -0.35);
    burst.add(flashCone);

    // Slotted muzzle brake side gas vents
    for (const side of [-1, 1]) {
      const sideJet = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), flashOuterMat);
      sideJet.rotation.z = side * (Math.PI / 2);
      sideJet.position.set(side * 0.20, 0, 0.06);
      burst.add(sideJet);
    }
  }

  return {
    root,
    layers: { hull, turret, fx },
    markers: {
      turretPivot: new THREE.Vector3(0, 1.18, -0.04),
      muzzles: [
        new THREE.Vector3(0, barrelY, muzzleZ),
        new THREE.Vector3(barrelOffsetsX[0], barrelY, muzzleZ),
        new THREE.Vector3(barrelOffsetsX[1], barrelY, muzzleZ)
      ]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
        for (const m of treadMeshes) m.material = mat;
      } else if (layerName === "turret") {
        // Frame 1 = snappy twin-barrel recoil backwards along +Z
        barrelGroup.position.z = colIdx === 1 ? 0.48 : 0;
      } else if (layerName === "fx") {
        dualFlashGroup.visible = colIdx === 1;
      }
    }
  };
}
