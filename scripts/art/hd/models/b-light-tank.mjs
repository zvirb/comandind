/**
 * Nod Light Tank (M2 Bradley-inspired light reconnaissance/assault tank)
 * Spec: specs/units/nod-light-tank.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.7 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 4, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 2, rivetDensity: 0.4 });

  const crimsonPrimary = materials.createArmorMaterial(pal.crimsonPrimary, {
    seed: 45,
    seamCount: 2,
    rivetDensity: 0.3,
    wear: 0.5,
    roughness: 0.48,
    metalness: 0.22
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, {
    seed: 46,
    seamCount: 2,
    rivetDensity: 0.2,
    wear: 0.4,
    roughness: 0.44,
    metalness: 0.20
  });

  const metal = materials.createMetalMaterial(pal.metal, { seed: 47, roughness: 0.34, metalness: 0.70 });
  const gunmetal = materials.createMetalMaterial("#7A828D", { seed: 48, roughness: 0.36, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 49, roughness: 0.56, metalness: 0.45 });

  const opticGlow = materials.createEmissiveMaterial(pal.accent, 1.05);
  const headlightMat = materials.createEmissiveMaterial("#FFE8B0", 1.1);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Lower armored tub (narrower & lower-profile than GDI Medium Tank)
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.38, 3.68), armorDark);
  lowerHull.position.set(0, 0.34, 0.02);
  hull.add(lowerHull);

  // Main upper chassis body
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.32, 3.16), armorPrimary);
  upperHull.position.set(0, 0.62, 0.08);
  hull.add(upperHull);

  // Beveled upper armor deck
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.10, 2.04), armorHighlight);
  upperDeck.position.set(0, 0.80, 0.30);
  hull.add(upperDeck);

  // Steep Bradley-style sloped front glacis (-Z North)
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 1.16), armorHighlight);
  glacis.position.set(0, 0.59, -1.56);
  glacis.rotation.x = 0.42;
  hull.add(glacis);

  // Lower chin wedge angled inward
  const lowerChin = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.22, 0.60), armorMid);
  lowerChin.position.set(0, 0.31, -1.90);
  lowerChin.rotation.x = -0.46;
  hull.add(lowerChin);

  // Nod crimson trim stripes along front glacis flanks & front fenders
  for (const side of [-1, 1]) {
    const glacisStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 1.06), crimsonPrimary);
    glacisStripe.position.set(side * 0.56, 0.64, -1.58);
    glacisStripe.rotation.x = 0.42;
    hull.add(glacisStripe);

    const fenderTipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.42), crimsonHighlight);
    fenderTipStripe.position.set(side * 1.10, 0.72, -1.66);
    hull.add(fenderTipStripe);

    // Front fender headlight pods
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.10), headlightMat);
    lamp.position.set(side * 0.96, 0.56, -2.02);
    hull.add(lamp);

    // Front tow shackles in brushed silver
    const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.14), metal);
    shackle.position.set(side * 0.54, 0.28, -2.10);
    hull.add(shackle);
  }

  // Driver periscope hood & red optic slit (front-left)
  const driverHood = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.28), armorMid);
  driverHood.position.set(-0.34, 0.80, -1.16);
  hull.add(driverHood);

  const driverVisor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.09), opticGlow);
  driverVisor.position.set(-0.34, 0.81, -1.29);
  hull.add(driverVisor);

  // Rear engine deck & dual louvered radiator vents (+Z South)
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.12, 1.06), armorMid);
  engineDeck.position.set(0, 0.82, 1.24);
  hull.add(engineDeck);

  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.05, 0.11), darkSteel);
    louver.position.set(0, 0.89, 0.88 + i * 0.23);
    hull.add(louver);
  }

  // Rear twin exhausts & crimson tail markers
  for (const side of [-1, 1]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 8), metal);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 0.48, 0.66, 1.78);
    hull.add(exhaust);

    const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.10), crimsonPrimary);
    rearTrim.position.set(side * 0.64, 0.56, 1.72);
    hull.add(rearTrim);
  }

  // Track Assemblies (sleek exposed road wheels + half-height upper fenders)
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const trackX = side * 1.10;

    // Main tread belt
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.60, 3.84), treadMatA);
    treadBelt.position.set(trackX, 0.33, 0.0);
    hull.add(treadBelt);
    treadMeshes.push(treadBelt);

    // Front & rear sprockets
    for (const endZ of [-1.92, 1.92]) {
      const sprocket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.50, 12),
        treadMatA
      );
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(trackX, 0.36, endZ);
      hull.add(sprocket);
      treadMeshes.push(sprocket);
    }

    // 5 visible road wheels with brushed silver hubs protruding slightly
    for (let w = 0; w < 5; w++) {
      const wheelZ = -1.36 + w * 0.68;
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.58, 10),
        darkSteel
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(trackX, 0.22, wheelZ);
      hull.add(wheel);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.10, 0.62, 8),
        metal
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.set(trackX, 0.22, wheelZ);
      hull.add(hub);
    }

    // Sleek upper track fender & narrow half-skirt (leaves lower tracks/wheels visible)
    const fenderTop = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.10, 4.06), armorHighlight);
    fenderTop.position.set(trackX, 0.67, 0.0);
    hull.add(fenderTop);

    const upperSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 3.86), armorPrimary);
    upperSkirt.position.set(side * 1.36, 0.58, 0.0);
    hull.add(upperSkirt);

    // Skirt armor panel ribs + crimson flank trim accent
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.07), armorMid);
      rib.position.set(side * 1.37, 0.58, -1.24 + r * 0.82);
      hull.add(rib);
    }

    const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 1.00), crimsonPrimary);
    flankStripe.position.set(side * 1.37, 0.60, -1.14);
    hull.add(flankStripe);
  }

  // Low-profile turret ring collar on hull (shifted slightly rearward so glacis reads clearly)
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.10, 16), darkSteel);
  turretRing.position.set(0, 0.82, 0.12);
  hull.add(turretRing);

  // ==========================
  // TURRET LAYER (centered at its own pivot (0, 0, 0))
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Compact angular Bradley-inspired turret body
  const turretBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.40, 1.58), armorPrimary);
  turretBase.position.set(0, 0.20, 0.14);
  turret.add(turretBase);

  // Sloped turret roof armor
  const turretRoof = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 1.30), armorHighlight);
  turretRoof.position.set(0, 0.43, 0.16);
  turret.add(turretRoof);

  // Angled front turret cheeks + crisp Nod crimson cheek stripes
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.64), armorMid);
    cheek.position.set(side * 0.45, 0.20, -0.62);
    cheek.rotation.y = side * -0.36;
    turret.add(cheek);

    // Side cheek crimson stripe
    const cheekSideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.84), crimsonPrimary);
    cheekSideStripe.position.set(side * 0.69, 0.22, -0.20);
    cheekSideStripe.rotation.y = side * -0.14;
    turret.add(cheekSideStripe);

    // Top-angled crimson cheek stripe (reads cleanly from 50-deg camera)
    const cheekTopStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.60), crimsonPrimary);
    cheekTopStripe.position.set(side * 0.45, 0.39, -0.50);
    cheekTopStripe.rotation.y = side * -0.36;
    cheekTopStripe.rotation.x = 0.18;
    turret.add(cheekTopStripe);

    // Compact twin-tube smoke grenade launcher pods
    const smokePod = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.30), darkSteel);
    smokePod.position.set(side * 0.73, 0.24, -0.16);
    turret.add(smokePod);
  }

  // Gunner's armored sight box & red optic visor (#FF3322) on front-right roof
  const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.30), armorMid);
  sightBox.position.set(0.34, 0.50, -0.34);
  turret.add(sightBox);

  const opticVisor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.10), opticGlow);
  opticVisor.position.set(0.34, 0.51, -0.47);
  turret.add(opticVisor);

  // Commander cupola + hatch on rear-left
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.15, 12), armorMid);
  cupola.position.set(-0.28, 0.53, 0.24);
  turret.add(cupola);

  const cupolaRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), metal);
  cupolaRim.position.set(-0.28, 0.61, 0.24);
  turret.add(cupolaRim);

  const cupolaHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 10), darkSteel);
  cupolaHatch.position.set(-0.28, 0.64, 0.24);
  turret.add(cupolaHatch);

  // Secondary loader hatch on rear-right
  const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.08, 10), darkSteel);
  loaderHatch.position.set(0.30, 0.51, 0.34);
  turret.add(loaderHatch);

  // Compact rear stowage bustle + crimson ID bar
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.36), darkSteel);
  bustle.position.set(0, 0.22, 1.06);
  turret.add(bustle);

  const bustleTrim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.06), crimsonPrimary);
  bustleTrim.position.set(0, 0.26, 1.24);
  turret.add(bustleTrim);

  // Whip antenna mast
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.95, 6), metal);
  antenna.position.set(-0.48, 0.88, 0.98);
  turret.add(antenna);

  // Recoiling 75mm Gunmetal Cannon Assembly
  const barrelGroup = new THREE.Group();
  turret.add(barrelGroup);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.34), armorMid);
  mantlet.position.set(0, 0.22, -0.82);
  barrelGroup.add(mantlet);

  const mantletCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.26, 12), metal);
  mantletCollar.rotation.x = Math.PI / 2;
  mantletCollar.position.set(0, 0.22, -1.04);
  barrelGroup.add(mantletCollar);

  const barrelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.090, 1.56, 12), gunmetal);
  barrelShaft.rotation.x = Math.PI / 2;
  barrelShaft.position.set(0, 0.22, -1.68);
  barrelGroup.add(barrelShaft);

  // Slotted 75mm muzzle brake
  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.096, 0.18, 12), darkSteel);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.22, -2.42);
  barrelGroup.add(muzzleBrake);

  const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 12), metal);
  muzzleRing.rotation.x = Math.PI / 2;
  muzzleRing.position.set(0, 0.22, -2.51);
  barrelGroup.add(muzzleRing);

  // ==========================
  // FX LAYER (Muzzle Flash)
  // ==========================
  const fx = new THREE.Group();
  root.add(fx);

  const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.3);
  const flashMidMat = materials.createEmissiveMaterial("#FF9A28", 1.95);
  const flashOuterMat = materials.createEmissiveMaterial("#FF5514", 1.75);

  const flashGroup = new THREE.Group();
  flashGroup.position.set(0, 0.22, -2.54);
  fx.add(flashGroup);

  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.60, 8), flashOuterMat);
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.set(0, 0, -0.28);
  flashGroup.add(flashCone);

  const flashInnerCone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.40, 8), flashMidMat);
  flashInnerCone.rotation.x = -Math.PI / 2;
  flashInnerCone.position.set(0, 0, -0.18);
  flashGroup.add(flashInnerCone);

  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), flashCoreMat);
  flashGroup.add(flashCore);

  // Subtle cross-star blast fins for crisp 1x readability
  const finH = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.12), flashMidMat);
  finH.position.set(0, 0, -0.06);
  flashGroup.add(finH);

  const finV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.12), flashMidMat);
  finV.position.set(0, 0, -0.06);
  flashGroup.add(finV);

  return {
    root,
    layers: { hull, turret, fx },
    markers: {
      turretPivot: new THREE.Vector3(0, 0.84, 0.12),
      muzzles: [new THREE.Vector3(0, 0.22, -2.52)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
        for (const m of treadMeshes) m.material = mat;
      } else if (layerName === "turret") {
        // Frame 1 = crisp recoil backwards along +Z
        barrelGroup.position.z = colIdx === 1 ? 0.36 : 0;
      } else if (layerName === "fx") {
        flashGroup.visible = colIdx === 1;
      }
    }
  };
}
