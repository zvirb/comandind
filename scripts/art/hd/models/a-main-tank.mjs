/**
 * Golden Pilot: GDI Medium Tank (X-66 / M1-inspired)
 * Spec: specs/units/gdi-medium-tank.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 11, seamCount: 4, rivetDensity: 1.2 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 12, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 13, seamCount: 4, rivetDensity: 1.0 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 14, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 15 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 16, roughness: 0.55 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Lower tub chassis
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 4.10), armorDark);
  lowerHull.position.set(0, 0.42, 0.05);
  hull.add(lowerHull);

  // Main upper hull block
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.42, 3.85), armorPrimary);
  upperHull.position.set(0, 0.78, 0.12);
  hull.add(upperHull);

  // Sloped front glacis plate (-Z North)
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.30, 1.05), armorHighlight);
  glacis.position.set(0, 0.68, -1.78);
  glacis.rotation.x = 0.38;
  hull.add(glacis);

  // Front reinforced bumper / reactive trim
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.18, 0.28), armorMid);
  frontTrim.position.set(0, 0.46, -2.20);
  hull.add(frontTrim);

  // Front headlights
  for (const sx of [-0.76, 0.76]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.12), headlightMat);
    lamp.position.set(sx, 0.62, -2.26);
    hull.add(lamp);
  }

  // Driver periscope visor (GDI cyan accent)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.18), opticGlass);
  visor.position.set(0, 0.88, -1.42);
  hull.add(visor);

  // Raised rear engine deck & radiator louvers (+Z South)
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.16, 1.32), armorMid);
  engineDeck.position.set(0, 1.02, 1.32);
  hull.add(engineDeck);

  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.14), darkSteel);
    louver.position.set(0, 1.11, 0.90 + i * 0.26);
    hull.add(louver);
  }

  // Rear exhaust pipes & mudflaps
  for (const sx of [-0.62, 0.62]) {
    const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.22), darkSteel);
    exhaust.position.set(sx, 0.78, 2.08);
    hull.add(exhaust);
  }

  // Left and Right Track Assemblies + Armored Side Skirts
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const trackX = side * 1.36;

    // Tread belt core
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.74, 4.46), treadMatA);
    treadBelt.position.set(trackX, 0.39, 0.0);
    hull.add(treadBelt);
    treadMeshes.push(treadBelt);

    // Front & rear beveled track ends
    for (const endZ of [-2.22, 2.22]) {
      const sprocket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.64, 12),
        treadMatA
      );
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(trackX, 0.42, endZ);
      hull.add(sprocket);
      treadMeshes.push(sprocket);
    }

    // Road wheels visible beneath skirt
    for (let w = 0; w < 5; w++) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.70, 10),
        metal
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(trackX, 0.26, -1.55 + w * 0.78);
      hull.add(wheel);
    }

    // Armored desert-gold side skirt + vertical rib plates
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 4.56), armorPrimary);
    skirt.position.set(side * 1.68, 0.64, 0.0);
    hull.add(skirt);

    const skirtCap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 4.54), armorHighlight);
    skirtCap.position.set(trackX, 0.82, 0.0);
    hull.add(skirtCap);

    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.08), armorDark);
      rib.position.set(side * 1.69, 0.64, -1.6 + r * 0.80);
      hull.add(rib);
    }
  }

  // Turret ring collar on hull
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.94, 0.14, 16), darkSteel);
  turretRing.position.set(0, 1.02, -0.05);
  hull.add(turretRing);

  // ==========================
  // TURRET LAYER (centered at its own pivot (0, 0, 0))
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Main angular turret hull
  const turretBase = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.56, 2.28), armorPrimary);
  turretBase.position.set(0, 0.28, 0.18);
  turret.add(turretBase);

  // Sloped turret roof armor
  const turretRoof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 1.88), armorHighlight);
  turretRoof.position.set(0, 0.58, 0.22);
  turret.add(turretRoof);

  // Angled front turret cheeks
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.52, 0.72), armorMid);
    cheek.position.set(side * 0.52, 0.28, -0.84);
    cheek.rotation.y = side * -0.32;
    turret.add(cheek);
  }

  // Rear stowage bustle rack
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.38, 0.54), darkSteel);
  bustle.position.set(0, 0.32, 1.44);
  turret.add(bustle);

  // Commander's cupola + hatch & optic slit
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 12), armorMid);
  cupola.position.set(0.42, 0.70, 0.34);
  turret.add(cupola);

  const cupolaOptic = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.14), opticGlass);
  cupolaOptic.position.set(0.42, 0.76, 0.06);
  turret.add(cupolaOptic);

  // Loader hatch on left
  const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.10, 10), metal);
  loaderHatch.position.set(-0.44, 0.66, 0.28);
  turret.add(loaderHatch);

  // Side smoke-grenade launchers
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.40), darkSteel);
    pod.position.set(side * 0.94, 0.30, -0.34);
    turret.add(pod);
  }

  // Whip antenna mast
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.15, 6), darkSteel);
  antenna.position.set(-0.62, 1.10, 1.15);
  turret.add(antenna);

  // Recoiling 105mm Cannon Assembly
  const barrelGroup = new THREE.Group();
  turret.add(barrelGroup);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.40), metal);
  mantlet.position.set(0, 0.32, -1.08);
  barrelGroup.add(mantlet);

  const barrelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.92, 12), metal);
  barrelShaft.rotation.x = Math.PI / 2;
  barrelShaft.position.set(0, 0.32, -2.04);
  barrelGroup.add(barrelShaft);

  // Bore evacuator (fume extractor)
  const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.40, 12), darkSteel);
  evacuator.rotation.x = Math.PI / 2;
  evacuator.position.set(0, 0.32, -1.80);
  barrelGroup.add(evacuator);

  // Muzzle collar
  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.20, 12), darkSteel);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.32, -2.96);
  barrelGroup.add(muzzleBrake);

  // ==========================
  // FX LAYER (Muzzle Flash)
  // ==========================
  const fx = new THREE.Group();
  root.add(fx);

  const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.2);
  const flashOuterMat = materials.createEmissiveMaterial("#FF7A18", 1.8);

  const flashGroup = new THREE.Group();
  flashGroup.position.set(0, 0.32, -3.10);
  fx.add(flashGroup);

  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 8), flashOuterMat);
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.set(0, 0, -0.32);
  flashGroup.add(flashCone);

  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), flashCoreMat);
  flashGroup.add(flashCore);

  return {
    root,
    layers: { hull, turret, fx },
    markers: {
      turretPivot: new THREE.Vector3(0, 1.06, -0.05),
      muzzles: [new THREE.Vector3(0, 0.32, -3.08)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
        for (const m of treadMeshes) m.material = mat;
      } else if (layerName === "turret") {
        // Frame 1 = snappy recoil backwards along +Z
        barrelGroup.position.z = colIdx === 1 ? 0.44 : 0;
      } else if (layerName === "fx") {
        flashGroup.visible = colIdx === 1;
      }
    }
  };
}
